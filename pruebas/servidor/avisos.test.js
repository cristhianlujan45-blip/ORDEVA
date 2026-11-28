// Pruebas del SERVIDOR: avisos de pago reenviados por un celular autorizado (POST /aviso/{token}) contra PostgreSQL REAL.
//  • Dos pagos IGUALES seguidos (mismo valor, misma persona) que la app Vento manda con su ID → DOS pagos (antes el
//    segundo se tomaba como repetido durante 2 minutos y los demás celulares no se enteraban).
//  • El mismo aviso (mismo ID) reenviado otra vez → uno solo.
//  • MacroDroid (texto plano, sin ID) → como antes: la misma notificación en 2 minutos cuenta una vez.
// Corre solo:   node pruebas/servidor/avisos.test.js
'use strict';
const { iniciar } = require('./supabase-local');
let ok = 0, mal = 0;
const chk = (n, c, x) => { if (c) { ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 600) : '')); } };
for (const k of ['log', 'warn', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"t":"')) return; o(...a); }; }

async function pruebas(sb) {
  const F = sb.url + '/functions/v1/vento-pagos';
  const cab = (tok) => ({ apikey: sb.anonKey, 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) });
  const rpc = async (fn, args, tok) => { const r = await fetch(sb.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: cab(tok), body: JSON.stringify(args || {}) }); return r.json().catch(() => null); };
  const aviso = async (tok, cuerpo) => { const r = await fetch(F + '/aviso/' + tok, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: cuerpo }); return { st: r.status, j: await r.json().catch(() => ({})) }; };
  const pagos = async (neg) => sb.sql("select monto::int monto, estado, metodo from pagos where negocio_id = $1 and proveedor = 'dispositivo' order by creado_en", [neg]);

  const dueno = await sb.usuario('dueno@avisos.co');
  const NEG = await rpc('crear_negocio', { p_nombre: 'Bar Avisos', p_datos: {} }, dueno.token);
  const dev = await rpc('registrar_dispositivo', { p_negocio: NEG, p_nombre: 'Caja' }, dueno.token);
  chk('Celular autorizado con token', dev && typeof dev.token === 'string' && dev.token.length >= 20, dev);
  const TXT = 'DaviPlata | ¡Le llegó plata! | JUAN PEREZ le pasó $200 a su DaviPlata';

  // 1. App Vento: dos pagos iguales seguidos, cada uno con su ID
  let r1 = await aviso(dev.token, JSON.stringify({ text: TXT, id: 'and-k1:1000:55' }));
  let r2 = await aviso(dev.token, JSON.stringify({ text: TXT, id: 'and-k1:2000:55' }));
  chk('1. Primer pago de $200 por DaviPlata → pago aprobado', r1.st === 200 && r1.j.ok && r1.j.pago && r1.j.monto === 200, r1.j);
  chk('1. Segundo pago IGUAL (otro ID) → otro pago, no «duplicado»', r2.st === 200 && r2.j.ok && r2.j.pago && r2.j.pago !== r1.j.pago && !r2.j.duplicado, r2.j);
  // 2. El mismo aviso reenviado (mismo ID) → uno solo
  const r3 = await aviso(dev.token, JSON.stringify({ text: TXT, id: 'and-k1:2000:55' }));
  chk('2. El mismo aviso otra vez (mismo ID) → duplicado, no cuenta', r3.st === 200 && r3.j.duplicado === true, r3.j);
  // 2b. 1.99.80: la respuesta trae su CORS (la página la puede leer): antes no, la página creía que había fallado y lo
  // mandaba otra vez cada pocos segundos durante 30 min.
  { const rc = await fetch(F + '/aviso/' + dev.token, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'http://localhost:8765' }, body: JSON.stringify({ text: TXT, id: 'and-k1:2000:55' }) });
    chk('2b. /aviso responde con Access-Control-Allow-Origin para la página de ORDEVA', rc.headers.get('access-control-allow-origin') === 'http://localhost:8765', [...rc.headers.entries()]);
    const ro = await fetch(F + '/aviso/' + dev.token, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://otro-sitio.example' }, body: JSON.stringify({ text: TXT, id: 'and-k1:2000:55' }) });
    chk('2c. … y no para un sitio ajeno', !ro.headers.get('access-control-allow-origin'), [...ro.headers.entries()]); }
  let l = await pagos(NEG);
  chk('2. Quedan exactamente 2 pagos de $200 aprobados por DaviPlata', l.length === 2 && l.every((x) => x.monto === 200 && x.estado === 'aprobado' && /DAVIPLATA/i.test(x.metodo)), l);

  // 2d. 1.99.97: el MISMO aviso con la fecha y hora del banco que vuelve a llegar con OTRO ID (el celular lo releyó) es el
  // mismo pago: no se cuenta ni se anuncia otra vez (caso real: 27 veces en 3 días en el Samsung del dueño).
  { const BRE = 'Nequi | Nequi | Nequi: Tu negocio TIENDA VITO recibio $8.100 de ANA RUIZ el 27/11/2026 a las 8:11 a.m. a través de Bre-B - Vende mas con Nequi Negocios.';
    const antes = (await pagos(NEG)).length;
    const b1 = await aviso(dev.token, JSON.stringify({ text: BRE, id: 'and-k9:1764248000000:77' }));
    const b2 = await aviso(dev.token, JSON.stringify({ text: BRE, id: 'and-k9:1764248380000:77' }));          // releído 6 min después
    const b3 = await aviso(dev.token, JSON.stringify({ text: BRE, id: 'R:and-k9:1764252561000:77' }));        // y desde la reserva
    chk('2d. Aviso con fecha y hora del banco → un pago de $8.100', b1.j.ok && b1.j.pago && b1.j.monto === 8100, b1.j);
    chk('2d. El mismo aviso releído con OTRO ID (6 min y 76 min después) → duplicado, no otro pago', b2.j.duplicado === true && b3.j.duplicado === true, [b2.j, b3.j]);
    const b4 = await aviso(dev.token, JSON.stringify({ text: BRE.replace('a las 8:11', 'a las 8:17'), id: 'and-k9:1764248420000:78' }));
    chk('2d. Otro pago igual pero a OTRA hora del banco (8:17) → sí es otro pago', b4.j.ok && b4.j.pago && b4.j.pago !== b1.j.pago && !b4.j.duplicado, b4.j);
    chk('2d. Quedan exactamente 2 pagos nuevos (8:11 y 8:17)', (await pagos(NEG)).length === antes + 2); }

  // 3. MacroDroid (texto plano sin ID): la misma notificación en 2 minutos cuenta una vez (como antes)
  const TXT2 = 'Nequi | Nequi | ANA GOMEZ te envió $15.000';
  const m1 = await aviso(dev.token, TXT2), m2 = await aviso(dev.token, TXT2);
  chk('3. MacroDroid: el aviso cuenta y el repetido en 2 minutos no', m1.j.ok && m1.j.pago && m1.j.monto === 15000 && m2.j.duplicado === true, [m1.j, m2.j]);
  // 4. JSON de MacroDroid {app,titulo,texto} sigue sirviendo
  const m3 = await aviso(dev.token, JSON.stringify({ app: 'Nequi', titulo: 'Nequi', texto: 'PEDRO te envió $7.500' }));
  chk('4. JSON {app, titulo, texto} sigue sirviendo', m3.j.ok && m3.j.monto === 7500, m3.j);
  // 5. Lo que no es plata recibida no crea pagos; token falso → 401
  const m4 = await aviso(dev.token, JSON.stringify({ text: 'Nequi | Nequi | Tu código es 123456', id: 'and-x' }));
  chk('5. Un código no es un pago', m4.j.ok && m4.j.ignorado && !m4.j.pago, m4.j);
  const m5 = await aviso('x'.repeat(40), JSON.stringify({ text: TXT, id: 'and-z' }));
  chk('5. Token que no es de un celular autorizado → 401', m5.st === 401, m5);
  // 6. La lectura del servidor es la misma de la app: DaviPlata habla de «usted»
  const A = await import(require('url').pathToFileURL(require('path').resolve(__dirname, '..', '..', 'supabase', 'functions', 'vento-pagos', 'avisos.ts')).href);
  const casos = [
    ['DaviPlata | ¡Le llegó plata! | JUAN PEREZ le pasó $200 a su DaviPlata', 200, 'DAVIPLATA', 'Juan Perez'],
    ['DaviPlata | DaviPlata | Recibió $25.000 de MARIA LOPEZ', 25000, 'DAVIPLATA', 'Maria Lopez'],
    ['Nequi | Nequi | ANA GOMEZ te envió $15.000', 15000, 'NEQUI', 'Ana Gomez'],
    ['Bancolombia | Bancolombia | Ha recibido una transferencia por $1.500.000', 1500000, 'BANCOLOMBIA', ''],
  ];
  for (const [t, m, met, de] of casos) { const a = A.leerAviso(t); chk('6. «' + t.split('|')[2].trim() + '» → ' + m + ' ' + met + (de ? ' de ' + de : ''), a && a.monto === m && a.metodo === met && a.de === de && a.confianza === 'app', a); }
  chk('6. Publicidad del banco («¿Te llegó la prima?…», «Te prestamos hasta $5.000.000») no es un pago',
    A.leerAviso('Nequi | Nequi | ¿Te llegó la prima? Guárdala en un colchón') === null && A.leerAviso('DaviPlata | DaviPlata | Te prestamos hasta $5.000.000, ¡le llegó la oportunidad!') === null);
  chk('6. «Recibiste COP 45.000 de ANA RUIZ» → 45000', (A.leerAviso('Bancolombia | Bancolombia | Recibiste COP 45.000 de ANA RUIZ') || {}).monto === 45000, A.leerAviso('Bancolombia | Bancolombia | Recibiste COP 45.000 de ANA RUIZ'));
  // 7. Bre-B (de otros bancos por la llave) y Nequi con «¿…?»
  const casos7 = [
    ['DaviPlata | DaviPlata | Llegaron $50.000 a tu llave @juan', 50000, 'DAVIPLATA'],
    ['Nequi | ¡Te llegó plata por Bre-B! | MARIA LOPEZ te envió $35.000', 35000, 'NEQUI'],
    ['DaviPlata | DaviPlata | Recibió $80.000 a través de Bre-B de CARLOS RUIZ', 80000, 'DAVIPLATA'],
    ['Nequi | Nequi | ¡Te llegó plata! ANA RUIZ te envió $20.000. ¿La guardas en un bolsillo?', 20000, 'NEQUI'],
    ['Nequi | Nequi | PEDRO GOMEZ te mandó $9.000', 9000, 'NEQUI'],
  ];
  for (const [t, m, met] of casos7) { const a = A.leerAviso(t); chk('7. «' + t.split('|').slice(1).join('|').trim() + '» → ' + m, a && a.monto === m && a.metodo === met && a.confianza === 'app', a); }
  // 7b. 1.55.1: una transferencia de Bancolombia a Nequi llega como «Recarga desde Bancolombia»
  for (const [t, m] of [['Nequi | Nequi | Recarga desde Bancolombia por $9.000,00', 9000], ['Nequi | Recarga realizada | Recargaste $9.000 desde Bancolombia', 9000], ['Nequi | Nequi | ¡Listo! Recibiste una recarga de $20.000', 20000], ['Nequi | Recarga realizada | Recarga exitosa por $1.950,00', 1950], ['Nequi | Nequi | Recargamos $1.950 a tu Nequi', 1950], ['Nequi | Nequi | Tu Nequi fue recargado con $1.950', 1950]]) {
    const a = A.leerAviso(t); chk('7b. «' + t.split('|').slice(1).join('|').trim() + '» → ' + m + ' por Nequi', a && a.monto === m && a.metodo === 'NEQUI' && a.de === '' && a.confianza === 'app', a);
  }
  chk('7b. La recarga de un celular, una fallida o «Recarga tu Nequi…» no son pagos',
    ['Nequi | Nequi | Recargaste $5.000 a tu celular 3001234567 desde Bancolombia', 'Nequi | Nequi | Recarga fallida desde Bancolombia por $9.000', 'Nequi | Nequi | Recarga tu Nequi desde Bancolombia y gana $5.000', 'Nequi | Nequi | Recarga Claro por $10.000 desde Bancolombia'].every((t) => A.leerAviso(t) === null));
  chk('7. Solicitudes y rechazos no son pagos («te pidió», «solicitud», «rechazada»)', A.leerAviso('Nequi | Nequi | JUAN PEREZ te pidió $20.000') === null && A.leerAviso('Nequi | Nequi | Recibiste una solicitud de plata de $15.000') === null && A.leerAviso('Nequi | Nequi | Tu transferencia Bre-B de $10.000 fue rechazada') === null);
  chk('6. «Usted envió $5.000» (plata que SALE) no es un pago', A.leerAviso('DaviPlata | DaviPlata | Usted envió $5.000 a PEDRO') === null);
  // 8. Lo que entendió la app del celular (pista): su valor manda; «falso» siempre gana; una pista mala no cuenta
  const P1 = A.conPista(A.leerAviso('Nequi | Nequi | Movimiento recibido $ 50 000'), { monto: 50000, app: 'Nequi', de: 'Ana', nivel: 'app' }, 'Nequi | Nequi | Movimiento recibido $ 50 000');
  chk('8. «$ 50 000» con la pista de la app → 50000 por Nequi', P1 && P1.monto === 50000 && P1.metodo === 'NEQUI' && P1.de === 'Ana' && P1.confianza === 'app', P1);
  const P2 = A.conPista(A.leerAviso('SMS | 3001234567 | Te enviaron $20.000'), { monto: 20000, app: 'Nequi', nivel: 'app' }, 'SMS | 3001234567 | Te enviaron $20.000');
  chk('8. SMS desde un celular: sigue FALSO aunque la app diga confiable', P2 && P2.confianza === 'falso', P2);
  const P3 = A.conPista(A.leerAviso('Nequi | Nequi | ANA te envió $9.000'), { monto: 9000, nivel: 'falso' }, 'Nequi | Nequi | ANA te envió $9.000');
  chk('8. Si la app dice falso → falso', P3 && P3.confianza === 'falso', P3);
  const base8 = A.leerAviso('Nequi | Nequi | ANA te envió $9.000');
  chk('8. Una pista sin valor o con un valor raro no cambia nada', JSON.stringify(A.conPista(base8, { monto: 0 }, '')) === JSON.stringify(base8) && JSON.stringify(A.conPista(base8, { monto: '9.5' }, '')) === JSON.stringify(base8) && A.conPista(null, null, 'x') === null);
  l = await pagos(NEG);
  chk('Total: 6 pagos (2 de $200, 2 de $8.100 a distinta hora del banco, $15.000 y $7.500)', l.length === 6, l);
}

(async () => {
  let sb = null;
  try { sb = await iniciar({ env: {} }); await pruebas(sb); }
  catch (e) { mal++; console.log('❌ Error inesperado → ' + (e && e.stack || e)); }
  finally { if (sb) await sb.cerrar().catch(() => {}); }
  console.log('RESULTADO', ok, 'bien', mal, 'mal');
  process.exit(mal ? 1 : 0);
})();
