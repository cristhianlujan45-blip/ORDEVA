#!/usr/bin/env python3
"""ORDEVA · Copia los datos del proyecto VIEJO de Supabase al NUEVO por la API de administración (database/query).

Se usa cuando la base vieja está bloqueada por el plan (exceed_egress_quota) y no deja conectarse directo, pero la API
de administración sí responde. En el viejo SOLO LEE (select). En el nuevo inserta con «on conflict do nothing», así
que se puede correr varias veces sin duplicar. Copia public.* y auth.users / auth.identities (usuarios con su misma
contraseña). Al final ajusta los contadores (secuencias) y compara cuántas filas hay en cada lado.

Variables: VIEJO_REF, VIEJO_TOKEN, NUEVO_REF, NUEVO_TOKEN.
"""
import json, os, sys, time, urllib.request, urllib.error

API = 'https://api.supabase.com/v1/projects/%s/database/query'
V = (os.environ['VIEJO_REF'], os.environ['VIEJO_TOKEN'])
N = (os.environ['NUEVO_REF'], os.environ['NUEVO_TOKEN'])
LIMITE_BYTES = 1_500_000   # cada envío al nuevo, como mucho ~1,5 MB


def q(p, sql, intentos=4):
    ref, tok = p
    body = json.dumps({'query': sql}).encode()
    for i in range(intentos):
        req = urllib.request.Request(API % ref, data=body, method='POST',
                                     headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json',
                                              'User-Agent': 'ordeva-mudanza'})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read() or b'[]')
        except urllib.error.HTTPError as e:
            msg = e.read().decode('utf-8', 'replace')[:600]
            if e.code in (429, 500, 502, 503, 504) and i < intentos - 1:
                time.sleep(3 * (i + 1)); continue
            raise RuntimeError('HTTP %s: %s' % (e.code, msg))
        except (urllib.error.URLError, TimeoutError) as e:
            if i < intentos - 1: time.sleep(3 * (i + 1)); continue
            raise
    return []


def lit(s):
    return "'" + s.replace("'", "''") + "'"


def tablas():
    filas = q(V, """select n.nspname s, c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
                    where c.relkind = 'r' and n.nspname = 'public' order by c.relname""")
    lista = [('auth', 'users'), ('auth', 'identities')] + [(f['s'], f['t']) for f in filas]
    return lista


def columnas(p, s, t):
    filas = q(p, """select a.attname c from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n
                    on n.oid = c.relnamespace where n.nspname = %s and c.relname = %s and a.attnum > 0
                    and not a.attisdropped and a.attgenerated = '' order by a.attnum""" % (lit(s), lit(t)))
    return [f['c'] for f in filas]


def contar(p, s, t):
    try:
        return int(q(p, 'select count(*)::bigint n from %s.%s' % (s, '"%s"' % t))[0]['n'])
    except Exception:
        return None


def copiar(s, t):
    cv = columnas(V, s, t); cn = columnas(N, s, t)
    if not cn:
        print('  ⚠️  %s.%s no existe en el nuevo: se salta' % (s, t)); return 0
    cols = [c for c in cn if c in cv]
    if not cols:
        return 0
    lista_cols = ', '.join('"%s"' % c for c in cols)
    tabla = '%s."%s"' % (s, t)
    total = contar(V, s, t) or 0
    if not total:
        return 0
    hechas, offset = 0, 0
    try:
        tam_tabla = int(q(V, "select pg_total_relation_size('%s.\"%s\"')::bigint b" % (s, t))[0]['b'])
    except Exception:
        tam_tabla = 0
    prom = max(200, tam_tabla // max(1, total))
    pagina = max(1, min(500, 3_000_000 // prom))   # ~3 MB por lectura
    while offset < total:
        # Lee del viejo una página (como JSON), bajando el tamaño si la respuesta es muy grande.
        filas = q(V, 'select coalesce(json_agg(x), \'[]\') j from (select %s from %s order by ctid limit %d offset %d) x'
                  % (lista_cols, tabla, pagina, offset))
        lote = filas[0]['j'] if filas else []
        if isinstance(lote, str):
            lote = json.loads(lote)
        if not lote:
            break
        # Lo manda al nuevo en partes de ~1,5 MB.
        parte, tam = [], 0
        def enviar(parte):
            j = json.dumps(parte, ensure_ascii=False)
            sql = ('set session_replication_role = replica; insert into %s (%s) overriding system value select %s from '
                   'json_populate_recordset(null::%s, %s::json) on conflict do nothing;') % (tabla, lista_cols, lista_cols, tabla, lit(j))
            for intento in range(3):
                try:
                    q(N, sql); return
                except RuntimeError as e:
                    m = str(e).lower()
                    if 'session_replication_role' in m and 'set session_replication_role = replica; ' in sql:
                        sql = sql.replace('set session_replication_role = replica; ', '')
                    elif 'overriding' in m and ' overriding system value' in sql:
                        sql = sql.replace(' overriding system value', '')
                    else:
                        raise
        for fila in lote:
            b = len(json.dumps(fila, ensure_ascii=False))
            if parte and tam + b > LIMITE_BYTES:
                enviar(parte); parte, tam = [], 0
            parte.append(fila); tam += b
        if parte:
            enviar(parte)
        hechas += len(lote); offset += len(lote)
        # Páginas con filas grandes (respaldos completos del negocio): más pequeñas.
    return hechas


def secuencias():
    filas = q(N, """select format('select setval(%L, greatest(coalesce((select max(%I) from %I.%I), 0), 1));',
                     pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname), a.attname, n.nspname, c.relname) s
                    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                    where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
                    and pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) is not null""")
    for f in filas:
        q(N, f['s'])
    print('Contadores (secuencias) ajustados: %d' % len(filas))


def main():
    lista = tablas()
    print('Tablas a copiar: %d' % len(lista))
    pendientes, malas = list(lista), []
    for vuelta in range(3):   # si una tabla falla por el orden (llaves foráneas), se reintenta después de las demás
        siguen = []
        for s, t in pendientes:
            try:
                n = copiar(s, t)
                print('  ✅ %s.%s: %d filas' % (s, t, n))
            except Exception as e:
                siguen.append((s, t))
                print('  ❌ (vuelta %d) %s.%s: %s' % (vuelta + 1, s, t, str(e)[:400]))
        pendientes = siguen
        if not pendientes:
            break
    malas = ['%s.%s' % x for x in pendientes]
    try:
        secuencias()
    except Exception as e:
        print('⚠️  secuencias: %s' % str(e)[:300])
    print('\n== Comparación (viejo → nuevo)')
    faltan = []
    for s, t in lista:
        a, b = contar(V, s, t), contar(N, s, t)
        marca = '✅' if a is not None and b is not None and b >= a else '⚠️ '
        if marca != '✅':
            faltan.append('%s.%s' % (s, t))
        print('  %s %s.%s: %s → %s' % (marca, s, t, a, b))
    if malas or faltan:
        print('\nCon problemas: %s' % ', '.join(sorted(set(malas + faltan))))
        sys.exit(1)
    print('\nTodo copiado.')


if __name__ == '__main__':
    main()
