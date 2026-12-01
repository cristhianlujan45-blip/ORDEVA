#!/usr/bin/env python3
"""ORDEVA · Vigía diario del consumo de datos de la nube (Supabase plan gratis: 5 GB de salida al mes).

Supabase no da por API los bytes de salida, y sus registros no traen el tamaño de cada respuesta. Así que se estima
con lo que sí se puede medir de las últimas 24 h:
  • cuántas consultas hubo (cada una cuesta ~1,2 KB entre encabezados y respuesta pequeña), y
  • cuántas veces se bajó un negocio COMPLETO (select=datos), por el tamaño real de los negocios.
Se proyecta al mes (×30) y se compara con 5 GB. Si pasa del 60 % sale «aviso», y del 85 % «urgente».
Escribe el resultado en $GITHUB_OUTPUT (nivel, texto) para que el flujo abra un aviso que le llega al dueño por correo.
Solo lee. Variables: REF, TOKEN.
"""
import json, os, datetime, urllib.request, urllib.parse

REF, TOKEN = os.environ['REF'], os.environ['TOKEN']
CUOTA_GB = float(os.environ.get('CUOTA_GB', '5'))
KB_POR_CONSULTA = 1.2


def api(ruta, params=None, cuerpo=None):
    url = 'https://api.supabase.com/v1/projects/%s%s' % (REF, ruta)
    if params:
        url += '?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
                                 method='POST' if cuerpo is not None else 'GET',
                                 headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json', 'User-Agent': 'ordeva-vigia'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or b'null')


ahora = datetime.datetime.utcnow().replace(microsecond=0)
desde = ahora - datetime.timedelta(hours=23, minutes=55)
rango = {'iso_timestamp_start': desde.isoformat() + 'Z', 'iso_timestamp_end': ahora.isoformat() + 'Z'}


def logs(sql):
    r = api('/analytics/endpoints/logs', dict(rango, sql=sql)) or {}
    return r.get('result') or []


total = logs("select count() n from logs where source = 'edge_logs'")
total = int(total[0]['n']) if total else 0
completas = logs("select count() n from logs where source = 'edge_logs' and log_attributes['request.path'] like '%/datos_negocio' "
                 "and log_attributes['request.search'] like '%select=datos%'")
completas = int(completas[0]['n']) if completas else 0
funciones = logs("select count() n from logs where source = 'function_edge_logs'")
funciones = int(funciones[0]['n']) if funciones else 0
top = logs("select log_attributes['request.path'] ruta, count() n from logs where source = 'edge_logs' group by ruta order by n desc limit 6")
tam = api('/database/query', cuerpo={'query': 'select coalesce(avg(octet_length(datos::text)), 0)::bigint b from datos_negocio'}) or [{'b': 0}]
kb_negocio = int(tam[0]['b']) / 1024

mb_dia = (total * KB_POR_CONSULTA + funciones * KB_POR_CONSULTA + completas * kb_negocio) / 1024
gb_mes = mb_dia * 30 / 1024
pct = 100 * gb_mes / CUOTA_GB
nivel = 'urgente' if pct >= 85 else 'aviso' if pct >= 60 else 'bien'

lineas = [
    'Consultas en 24 h: %d (más %d a funciones)' % (total, funciones),
    'Bajadas del negocio completo: %d (de ~%d KB cada una)' % (completas, kb_negocio),
    'Estimado: %.0f MB al día → %.2f GB al mes de %.0f GB gratis (%.0f %%)' % (mb_dia, gb_mes, CUOTA_GB, pct),
    'Lo más pedido: ' + ', '.join('%s (%s)' % (t.get('ruta'), t.get('n')) for t in top),
]
print('\n'.join(lineas)); print('Nivel: ' + nivel)
salida = os.environ.get('GITHUB_OUTPUT')
if salida:
    with open(salida, 'a') as f:
        f.write('nivel=%s\npct=%.0f\n' % (nivel, pct))
        f.write('texto<<FIN\n%s\nFIN\n' % '\n'.join(lineas))
