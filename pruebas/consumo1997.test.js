// 📶 ORDEVA 1.99.97 · Cuántas veces le pregunta la app a la nube estando quieta (contra el «Supabase local» REAL).
// Caso real (28/11): con 2 celulares la app hacía ~25.500 consultas por hora (versión del negocio cada 1-3 s, canales
// cada 2,5 s, la conexión de pagos reconectando cada 3 s sin fin) y Supabase bloqueó el proyecto por pasarse del plan
// gratis («exceed_egress_quota»). Revisa, con un celular en la cuenta y quieto 60 s:
//  1. La versión del negocio (datos_negocio) se pregunta como mucho 7 veces en 60 s (antes 60).
//  2. Lo que agrega OTRO celular igual llega enseguida (el aviso al instante sigue funcionando).
//  3. Si la conexión de pagos al instante se cae seguido, la espera crece (3 s, 6 s, 12 s… hasta 5 min).
//  4. El total de consultas del celular quieto en 60 s es bajo (≤ 40; antes 108).
//  5. Al volver a abrir la app (Android la cierra por memoria), NO baja todo el negocio (~870 KB en el del dueño): baja
//     solo los cambios desde la copia guardada en el celular, y lo que hizo el otro celular mientras tanto sí está.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const { spawnSync } = require('child_process');
function hayPostgres(){ if(process.env.VENTO_PG_URL || fs.existsSync('/usr/lib/postgresql')) return true; return spawnSync('bash', ['-c', 'command -v psql || command -v pg_ctl'], { stdio: 'ignore' }).status === 0; }
if(!process.env.VENTO_LOGS) for(const k of ['log', 'warn', 'error']){ const orig = console[k].bind(console); console[k] = (...a) => { if(typeof a[0] === 'string' && a[0].startsWith('{"t":"')) return; orig(...a); }; }

(async () => {
  if(!hayPostgres()){ console.log('RESULTADO 0 bien 0 mal (sin PostgreSQL: se omitió)'); process.exit(0); }
  const { iniciar, enrutar } = require('./servidor/supabase-local');
  const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); } };
  const sb = await iniciar(); const b = await chromium.launch();
  try{ await pruebas(); } catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs.join(' | '));
  await b.close().catch(() => {}); await sb.cerrar().catch(() => {});
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);

  async function pruebas(){
    const esperar = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms || 10000 }).then(() => true, () => false);
    async function celular(nombre){
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.route('**/*', rt => { const u = new URL(rt.request().url()); return (u.hostname === 'localhost' || u.hostname === '127.0.0.1') ? rt.continue() : rt.abort(); });
      await enrutar(ctx, sb);
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(nombre + ': ' + e.message));
      const pedidos = []; p.on('request', r => { const u = r.url(); if(/\/(rest|realtime|functions|auth)\/v1\//.test(u)) pedidos.push({ t: Date.now(), m: r.method(), u: u.replace(/^https?:\/\/[^/]+/, '').split('?')[0], q: (u.split('?')[1] || '') }); });
      await p.goto(BASE + '/index.html');
      await p.waitForSelector('#authOverlay:not([hidden])', { timeout: 15000 });
      await p.waitForFunction(() => window.ventoNube && window.ventoNube.crearCuenta, null, { timeout: 15000 });
      return { ctx, p, pedidos };
    }
    const cerrarTodo = p => p.evaluate(() => { localStorage.setItem('cm-tutorial-seen', '1'); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    async function crear(p, biz, email, pass){ await p.fill('#authBiz', biz); await p.fill('#authUser', email); await p.fill('#authPass', pass); await p.click('#authBtn'); }
    const A = await celular('A');
    await crear(A.p, 'Agro Consumo', 'consumo@agro.co', 'clave123');
    await esperar(A.p, () => document.getElementById('authOverlay').hidden, null, 15000); await A.p.click('#onbSaltar', { timeout: 4000 }).catch(() => {}); await cerrarTodo(A.p);
    await esperar(A.p, () => !!window.ventoNube.negocio(), null, 10000);
    const B = await celular('B');
    await crear(B.p, 'Otro', 'consumo@agro.co', 'clave123');
    await esperar(B.p, () => document.getElementById('authOverlay').hidden, null, 15000); await cerrarTodo(B.p);
    await A.p.waitForTimeout(15000);   // que todo arranque (primeras bajadas, canales, registro del equipo)

    // ===== 1 y 4: A quieto 60 s =====
    const desde = Date.now();
    await A.p.waitForTimeout(60000);
    const L = A.pedidos.filter(x => x.t >= desde && x.m !== 'OPTIONS');
    const por = {}; L.forEach(x => { por[x.u] = (por[x.u] || 0) + 1; });
    const version = por['/rest/v1/datos_negocio'] || 0;
    console.log('   (en 60 s: ' + L.length + ' consultas · ' + JSON.stringify(por) + ')');
    chk('1. La versión del negocio se preguntó ≤ 7 veces en 60 s (antes 60)', version <= 7, por);
    chk('4. En total, el celular quieto hizo ≤ 40 consultas en 60 s (antes 108)', L.length <= 40, { total: L.length, por });

    // ===== 2. Lo de B igual le llega a A enseguida =====
    await B.p.evaluate(() => { data.products.push({ id: 'p-cal', name: 'Cal agrícola', price: 9000, categoryId: null }); saveData(); });
    const t0 = Date.now();
    const llego = await esperar(A.p, () => data.products.some(x => x.name === 'Cal agrícola'), null, 25000);
    chk('2. Lo que agrega B le llega a A (aviso al instante): en ' + Math.round((Date.now() - t0) / 1000) + ' s', llego && Date.now() - t0 < 12000);

    // ===== 3. Espera creciente de la conexión de pagos al instante =====
    const esperas = await A.p.evaluate(() => { const f = window.ventoPagosAvisoVivoEspera; if(!f) return null; const e = window.ventoPagos.estado(); const antes = e.avisoVivoFallas;
      const r = [1, 2, 3, 4, 9, 30].map(n => { e.avisoVivoFallas = n; return f(); }); e.avisoVivoFallas = antes; return r; });
    chk('3. Si la conexión de pagos se cae seguido, la espera crece: 3 s, 6 s, 12 s, 24 s… hasta 5 min', JSON.stringify(esperas) === JSON.stringify([3000, 6000, 12000, 24000, 300000, 300000]), esperas);

    // ===== 5. Volver a abrir la app no baja todo el negocio =====
    await A.p.waitForTimeout(3000);
    await B.p.evaluate(() => { data.products.push({ id: 'p-urea', name: 'Urea', price: 120000, categoryId: null }); saveData(); });
    await B.p.waitForTimeout(4000);                                   // que B lo suba
    const antesRec = A.pedidos.length;
    await A.p.reload();
    await esperar(A.p, () => typeof data !== 'undefined' && data && window.ventoNube && !!window.ventoNube.negocio(), null, 20000);
    const vio = await esperar(A.p, () => data.products.some(x => x.name === 'Urea'), null, 25000);
    const recarga = A.pedidos.slice(antesRec).filter(x => x.u === '/rest/v1/datos_negocio' && x.m === 'GET');
    const completas = recarga.filter(x => /select=datos/.test(decodeURIComponent(x.q)));
    console.log('   (al volver a abrir: ' + recarga.length + ' consultas de la versión, ' + completas.length + ' bajadas completas)');
    chk('5. Al volver a abrir, A tiene lo que B agregó mientras tanto (Urea)', vio);
    chk('5. … y NO bajó todo el negocio otra vez (solo los cambios)', completas.length === 0, recarga.map(x => decodeURIComponent(x.q)).slice(0, 6));
  }
})();
