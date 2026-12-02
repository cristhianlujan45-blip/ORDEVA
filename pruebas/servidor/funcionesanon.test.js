// Pruebas del SERVIDOR (2.0.1): funciones que reciben el número de un negocio quedan cerradas a quien no ha entrado
// (anon), por capas: ya respondían «sin_permiso» por dentro. Contra PostgreSQL REAL.
//  1. Sin sesión: reservas_avisos_lista y reservas_ical_links_ver ni siquiera se pueden llamar (permiso denegado).
//  2. El dueño del negocio sí puede (como antes).
//  3. Las públicas a propósito siguen abiertas sin sesión (canal_leer, reservas_publico_info).
//  4. 2.0.5: ninguna función queda sin search_path fijo.
// Corre solo:   node pruebas/servidor/funcionesanon.test.js
'use strict';
const { iniciar } = require('./supabase-local');
let ok = 0, mal = 0;
const chk = (n, c, x) => { if (c) { ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 400) : '')); } };
if (!process.env.VENTO_LOGS) for (const k of ['log', 'warn', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"t":"')) return; o(...a); }; }
(async () => {
  const sb = await iniciar();
  try {
    const cab = tok => ({ apikey: sb.anonKey, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || sb.anonKey) });
    const rpc = async (fn, args, tok) => { const r = await fetch(sb.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: cab(tok), body: JSON.stringify(args || {}) }); return { st: r.status, j: await r.json().catch(() => null) }; };
    const dueno = await sb.usuario('dueno@hotel-anon.co');
    const N = (await rpc('crear_negocio', { p_nombre: 'Hotel Anon', p_datos: {} }, dueno.token)).j;
    const a1 = await rpc('reservas_avisos_lista', { p_negocio: N }, null);
    const a2 = await rpc('reservas_ical_links_ver', { p_negocio: N }, null);
    const denegado = r => r.st >= 400 && /permission denied|42501/i.test(JSON.stringify(r.j));
    chk('1. Sin sesión: reservas_avisos_lista y reservas_ical_links_ver → permiso denegado', denegado(a1) && denegado(a2), { a1, a2 });
    const d1 = await rpc('reservas_avisos_lista', { p_negocio: N }, dueno.token);
    const d2 = await rpc('reservas_ical_links_ver', { p_negocio: N }, dueno.token);
    chk('2. El dueño sí puede (como antes)', d1.st === 200 && d2.st === 200, { d1, d2 });
    const p1 = await rpc('canal_leer', { p_canales: ['prueba1234'], p_desde: 0 }, null);
    chk('3. canal_leer (QR, música) sigue abierta sin sesión', p1.st === 200, p1);
    const sinRuta = await sb.sql("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang where n.nspname = 'public' and l.lanname in ('plpgsql', 'sql') and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))");
    chk('4. Ninguna función de ORDEVA queda sin search_path fijo (asesor de seguridad de Supabase)', sinRuta.length === 0, sinRuta.map(x => x.proname));
  } catch (e) { mal++; console.log('❌ excepción: ' + (e && e.stack || e)); }
  await sb.cerrar().catch(() => {});
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
