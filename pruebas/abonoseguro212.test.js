// 💵 ORDEVA 2.0.12 · Borrar un abono ya registrado tampoco es de un toque (igual que quitar productos, 2.0.8).
//  1. El dueño: la ✕ de un abono pide confirmar; «Cancelar» no borra; «Sí, borrar» borra y queda en la auditoría.
//  2. Un abono de hace menos de 2 min (se acaba de equivocar): solo confirma, también el mesero.
//  3. El mesero con un abono viejo: pide la clave del dueño; sin clave puesta no puede.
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
    await p.fill('#authBiz', 'Bar Abonos'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const abrir = pagos => p.evaluate(pg => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.tables[2].items = [{ productId: 'x', name: 'Aguila', price: 3500, qty: 4, personId: null, history: [] }]; data.tables[2].payments = pg; saveData(); openTableModal(2);
      document.querySelector('#paymentsContainer .li-remove[data-idx="0"]').click(); }, pagos);
    const n = () => p.evaluate(() => (data.tables[2].payments || []).length);
    const vent = () => p.evaluate(() => { const o = document.getElementById('vfOv'); return !!(o && o.classList.contains('show') && o.querySelector('#vaSi')); });
    const viejo = [{ note: 'Abono', amount: 5000, method: 'efectivo', at: Date.now() - 600000 }];
    await abrir(viejo); await p.waitForTimeout(300);
    const v1 = await vent(); await p.click('#vaNo'); await p.waitForTimeout(200);
    chk('1. Dueño: la ✕ del abono pide confirmar y «Cancelar» no lo borra', v1 && (await n()) === 1, { v1 });
    await abrir(viejo); await p.waitForTimeout(300); await p.click('#vaSi'); await p.waitForTimeout(300);
    const au = await p.evaluate(() => (data.auditoria || []).filter(x => x.accion === 'abono borrado').length);
    chk('1. «Sí, borrar» lo borra y queda en la auditoría', (await n()) === 0 && au === 1, { au });
    await p.evaluate(() => { window.__jefe = window.ventoRoles.esJefe; window.ventoRoles.esJefe = () => false; });
    await abrir([{ note: 'Abono', amount: 5000, method: 'efectivo', at: Date.now() - 30000 }]); await p.waitForTimeout(300);
    const v2 = await vent(); await p.click('#vaSi'); await p.waitForTimeout(300);
    chk('2. Mesero con un abono de hace 30 s: solo confirma (sin clave)', v2 && (await n()) === 0 && !(await p.isVisible('#vfOv.show #vfClave')), { v2 });
    await abrir(viejo); await p.waitForTimeout(400);
    chk('3. Mesero, abono viejo y sin clave puesta: no puede borrarlo', !(await vent()) && (await n()) === 1);
    await p.evaluate(async () => { window.ventoRoles.esJefe = window.__jefe; await window.ventoVentaFix.ponerClave('2468'); window.ventoRoles.esJefe = () => false; });
    await abrir(viejo); await p.waitForTimeout(300); await p.click('#vaSi');
    await p.waitForSelector('#vfOv.show #vfClave', { timeout: 4000 }); await p.fill('#vfClave', '2468'); await p.click('#vfSi'); await p.waitForTimeout(1800);
    chk('3. Mesero con la clave del dueño: sí lo borra', (await n()) === 0);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
