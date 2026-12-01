#!/usr/bin/env python3
"""ORDEVA · Deja el proyecto NUEVO de Supabase con la misma «Data API» y los mismos permisos que el VIEJO.

Los proyectos nuevos de Supabase vienen sin exponer el esquema public (PostgREST: «pg_pgrst_no_exposed_schemas»,
error PGRST002) y, a veces, sin dar permisos a anon / authenticated en las tablas nuevas. Este script:
  1. Copia la configuración de la Data API (esquemas expuestos, search_path extra, máximo de filas) del viejo al nuevo.
  2. Compara los permisos (GRANT) de anon, authenticated y service_role en tablas, secuencias y funciones de public,
     y da en el nuevo los que tiene el viejo y le faltan. No quita ningún permiso.
  3. Le pide a PostgREST que recargue y prueba que responde.
En el viejo solo lee. Variables: VIEJO_REF, VIEJO_TOKEN, NUEVO_REF, NUEVO_TOKEN.
"""
import json, os, sys, time, urllib.request, urllib.error

V = (os.environ['VIEJO_REF'], os.environ['VIEJO_TOKEN'])
N = (os.environ['NUEVO_REF'], os.environ['NUEVO_TOKEN'])
ROLES = ('anon', 'authenticated', 'service_role')


def api(p, metodo, ruta, cuerpo=None):
    ref, tok = p
    data = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request('https://api.supabase.com/v1/projects/%s%s' % (ref, ruta), data=data, method=metodo,
                                 headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json', 'User-Agent': 'ordeva-mudanza'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            t = r.read()
            return json.loads(t) if t else None
    except urllib.error.HTTPError as e:
        raise RuntimeError('HTTP %s %s: %s' % (e.code, ruta, e.read().decode('utf-8', 'replace')[:500]))


def q(p, sql):
    return api(p, 'POST', '/database/query', {'query': sql}) or []


def lit(s):
    return "'" + s.replace("'", "''") + "'"


# 1. Data API
cv = api(V, 'GET', '/postgrest'); cn = api(N, 'GET', '/postgrest')
print('Data API vieja: %s' % json.dumps({k: cv.get(k) for k in ('db_schema', 'db_extra_search_path', 'max_rows')}))
print('Data API nueva (antes): %s' % json.dumps({k: cn.get(k) for k in ('db_schema', 'db_extra_search_path', 'max_rows')}))
cambio = {k: cv[k] for k in ('db_schema', 'db_extra_search_path', 'max_rows') if cv.get(k) is not None and cv.get(k) != cn.get(k)}
if cambio:
    api(N, 'PATCH', '/postgrest', cambio)
    print('✅ Data API del nuevo igual a la del viejo: %s' % json.dumps(cambio))
else:
    print('Data API ya estaba igual.')

# 2. Permisos
roles_sql = ', '.join(lit(r) for r in ROLES)
SQL_TABLAS = """select table_name t, grantee r, string_agg(privilege_type, ',' order by privilege_type) p
  from information_schema.role_table_grants where table_schema = 'public' and grantee in (%s) group by 1, 2""" % roles_sql
SQL_SEQ = """select c.relname t, r.rolname r, string_agg(distinct x.privilege_type, ',') p
  from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join lateral aclexplode(c.relacl) x
  join pg_roles r on r.oid = x.grantee where n.nspname = 'public' and c.relkind = 'S' and r.rolname in (%s) group by 1, 2""" % roles_sql
SQL_FN = """select p.oid::regprocedure::text f, r.rolname r from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
  join pg_roles r on r.oid = x.grantee where n.nspname = 'public' and x.privilege_type = 'EXECUTE' and r.rolname in (%s)""" % roles_sql


def mapa(filas, clave):
    m = {}
    for f in filas:
        m[(f[clave], f['r'])] = set((f.get('p') or 'EXECUTE').split(','))
    return m


sentencias = []
tv, tn = mapa(q(V, SQL_TABLAS), 't'), mapa(q(N, SQL_TABLAS), 't')
existen_t = {f['t'] for f in q(N, "select tablename t from pg_tables where schemaname = 'public' union select viewname from pg_views where schemaname = 'public'")}
for (t, r), privs in sorted(tv.items()):
    if t not in existen_t:
        continue
    falta = privs - tn.get((t, r), set())
    if falta:
        sentencias.append('grant %s on public."%s" to %s;' % (', '.join(sorted(falta)), t, r))
sv, sn = mapa(q(V, SQL_SEQ), 't'), mapa(q(N, SQL_SEQ), 't')
for (t, r), privs in sorted(sv.items()):
    falta = {p for p in privs - sn.get((t, r), set()) if p in ('USAGE', 'SELECT', 'UPDATE')}
    if falta:
        sentencias.append('grant %s on sequence public."%s" to %s;' % (', '.join(sorted(falta)), t, r))
fv = {(f['f'], f['r']) for f in q(V, SQL_FN)}
fn = {(f['f'], f['r']) for f in q(N, SQL_FN)}
existen_f = {f['f'] for f in q(N, "select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'")}
for f, r in sorted(fv - fn):
    if f in existen_f:
        sentencias.append('grant execute on function %s to %s;' % (f, r))
# Al revés, solo para avisar: permisos que el nuevo da y el viejo no (no se quitan).
extra_f = sorted((f, r) for f, r in (fn - fv) if r in ('anon',))
print('Permisos que faltaban en el nuevo: %d' % len(sentencias))
for i in range(0, len(sentencias), 60):
    q(N, '\n'.join(sentencias[i:i + 60]))
if sentencias:
    print('✅ Permisos dados (ejemplos): ' + ' | '.join(sentencias[:5]))
if extra_f:
    print('ℹ️  Funciones que el nuevo deja usar a anon y el viejo no (no se tocan): %d' % len(extra_f))

# 3. Recargar y probar
q(N, "notify pgrst, 'reload schema'; notify pgrst, 'reload config';")
cn2 = api(N, 'GET', '/postgrest')
print('Data API nueva (después): %s' % json.dumps({k: cn2.get(k) for k in ('db_schema', 'db_extra_search_path', 'max_rows')}))
tv2, tn2 = mapa(q(V, SQL_TABLAS), 't'), mapa(q(N, SQL_TABLAS), 't')
faltan = [(t, r) for (t, r), p in tv2.items() if t in existen_t and p - tn2.get((t, r), set())]
print('Permisos de tablas que aún faltan: %d' % len(faltan))
sys.exit(1 if faltan else 0)
