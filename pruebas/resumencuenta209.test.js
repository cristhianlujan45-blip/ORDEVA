// 🧾 ORDEVA 2.0.9 · La cuenta sin abonos no repite el mismo valor 4 veces (Total, Consumo, Saldo pendiente y Cobrar).
//  1. Sin abonos ni deuda: se ven el Total y «Cobrar $…»; Consumo / Pagado / Saldo pendiente se esconden (repetían el Total).
//  2. Con un abono: vuelven Consumo, Pagado y Saldo pendiente (ahí sí dicen algo distinto).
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
    await p.fill('#authBiz', 'Bar Resumen'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const vis = () => p.evaluate(() => { const ve = id => { const el = document.getElementById(id); const r = el && el.closest('.total-row'); return !!(r && r.offsetParent && getComputedStyle(r).display !== 'none'); };
      return { consumo: ve('modalConsumo'), pagado: ve('modalPagado'), saldo: ve('modalTotal'), total: !!(document.getElementById('mesaTotalV') && document.getElementById('mesaTotalV').offsetParent), cobrar: document.getElementById('chargeBtn').textContent, saldoTxt: document.getElementById('modalTotal').textContent }; });
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.tables[4].items = [{ productId: 'x', name: 'Aguila', price: 3500, qty: 3, personId: null, history: [] }]; saveData(); openTableModal(4); });
    await p.waitForTimeout(500);
    let v = await vis();
    chk('1. Sin abonos: Total y Cobrar se ven; Consumo, Pagado y Saldo pendiente no (repetían el Total)', v.total && /10\.500/.test(v.cobrar) && !v.consumo && !v.pagado && !v.saldo && /10\.500/.test(v.saldoTxt), v);
    await p.evaluate(() => { data.tables[4].payments = [{ note: 'Abono', amount: 5000, method: 'efectivo', at: Date.now() }]; saveData(); renderModalItems(); });
    await p.waitForTimeout(300);
    v = await vis();
    chk('2. Con un abono vuelven Consumo, Pagado y Saldo pendiente ($5.500)', v.consumo && v.pagado && v.saldo && /5\.500/.test(v.saldoTxt), v);
    await p.evaluate(() => { document.getElementById('overlay').classList.remove('show'); currentTable = null; data.tables[4].name = 'Don Pedro'; saveData(); renderMesas(); });
    await p.waitForTimeout(400);
    const alt = await p.evaluate(() => { const ts = [...document.querySelectorAll('#tableGrid > .ticket')]; const h = i => Math.round(ts[i].getBoundingClientRect().height); return { libreSola: h(0), libreJunto: h(2), ocupada: h(3) }; });
    chk('3. La mesa libre al lado de la ocupada mide lo mismo que las otras libres (no se estira)', alt.libreJunto === alt.libreSola && alt.ocupada > alt.libreJunto, alt);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
