// 🔑 ORDEVA 2.0.14 · Si alguien del equipo intentó quitar algo y no pudo porque el dueño no ha puesto su clave, al jefe
// le sale un aviso con un botón para ponerla (una vez por cada intento nuevo del día).
//  1. Jefe sin clave y un intento hoy: sale el aviso («1 vez») con lo que pasó.
//  2. «Después» lo cierra y no vuelve a salir por el mismo intento.
//  3. Un intento nuevo: vuelve a salir («2 veces»).
//  4. «Poner mi clave» lleva a Ajustes → Negocio, al campo de la clave.
//  5. El mesero no ve el aviso; con la clave puesta tampoco sale.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 400) : '')); } };
  try{
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-hola', '0'); localStorage.setItem('vento_vista_sencilla', '0'); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(2000);
    await p.evaluate(() => { const s = document.getElementById('authType'); if(s){ s.value = 'bar'; s.dispatchEvent(new Event('change')); } });
    await p.fill('#authBiz', 'Bar Aviso'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const intento = () => p.evaluate(() => window.ventoAuditar('intento de quitar sin clave', 'Mesa 2: 1 Aguila', [2]));
    const aviso = () => p.evaluate(() => { const o = document.getElementById('vfOv'); return !!(o && o.classList.contains('show') && o.querySelector('#vqIntSi')); });
    const espera = (ms) => p.waitForFunction(() => { const o = document.getElementById('vfOv'); return !!(o && o.classList.contains('show') && o.querySelector('#vqIntSi')); }, null, { timeout: ms }).then(() => true, () => false);
    await intento();
    const a1 = await espera(7000); const t1 = await p.evaluate(() => (document.getElementById('vqIntTxt') || {}).textContent || '');
    chk('1. Jefe sin clave y un intento hoy: sale el aviso («1 vez»)', a1 && /1 vez/.test(t1) && /Mesa 2: 1 Aguila/.test(await p.evaluate(() => document.getElementById('vfOv').textContent)), t1);
    await p.click('#vqIntNo'); await p.waitForTimeout(6500);
    chk('2. «Después» lo cierra y no vuelve a salir por el mismo intento', !(await aviso()));
    await intento();
    const a3 = await espera(7000); const t3 = await p.evaluate(() => (document.getElementById('vqIntTxt') || {}).textContent || '');
    chk('3. Un intento nuevo: vuelve a salir («2 veces»)', a3 && /2 veces/.test(t3), t3);
    await p.click('#vqIntSi'); await p.waitForTimeout(800);
    chk('4. «Poner mi clave» lleva a Ajustes → Negocio, al campo de la clave', await p.isVisible('#claveAutIn'));
    await p.click('nav button[data-view="mesas"]').catch(() => {});
    await p.evaluate(() => { window.__jefe = window.ventoRoles.esJefe; window.ventoRoles.esJefe = () => false; });
    await intento();
    chk('5. El mesero no ve el aviso', !(await espera(6500)));
    await p.evaluate(async () => { window.ventoRoles.esJefe = window.__jefe; await window.ventoVentaFix.ponerClave('2468'); });
    await intento();
    chk('5. Con la clave puesta tampoco sale', !(await espera(6500)));
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
