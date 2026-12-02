// 🎤 ORDEVA 2.0.6 · El micrófono dentro de la cuenta (antes el botón flotante tapaba «SALDO PENDIENTE $24.50…»).
//  1. Con la cuenta abierta, el micrófono queda en la casilla «Buscar producto…», al lado del lector de códigos.
//  2. Del mismo tamaño y sin tapar el lector.  3. El flotante se esconde.  4. Hace lo mismo que el flotante.
//  5. Al cerrar la cuenta vuelve el flotante.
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
    await p.fill('#authBiz', 'Bar Voz'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const v = await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.tables[1].items = [{ productId: 'b', name: 'Melaza', price: 3500, qty: 7, personId: null, history: [] }]; saveData();
      let clics = 0; document.getElementById('voiceFab').addEventListener('click', e => { clics++; e.stopImmediatePropagation(); }, true);
      window.__clicsFab = () => clics; openTableModal(1); return true; });
    await p.waitForTimeout(700);
    const a = await p.evaluate(() => { const vm = document.getElementById('vozMesaBtn'), sc = document.getElementById('scanSellBtn'), w = document.getElementById('voiceFabWrap');
      const r = vm.getBoundingClientRect(), s = sc.getBoundingClientRect(), caja = vm.closest('.product-search-wrap').getBoundingClientRect();
      return { visible: !vm.hidden && r.width > 30, dentro: r.left >= caja.left && r.right <= caja.right && r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1,
        noTapaLector: r.right <= s.left + 1, tam: [Math.round(r.width), Math.round(r.height)], fab: getComputedStyle(w).display }; });
    chk('1. Con la cuenta abierta, el micrófono está dentro de «Buscar producto…»', a.visible && a.dentro, a);
    chk('2. No tapa el lector de códigos y mide 44×44 (tamaño cómodo para el dedo)', a.noTapaLector && a.tam[0] === 44 && a.tam[1] === 44, a);
    chk('3. El micrófono flotante se esconde (ya no tapa el saldo)', a.fab === 'none', a);
    await p.click('#vozMesaBtn');
    chk('4. Tocar el micrófono de la casilla hace lo mismo que el flotante', await p.evaluate(() => window.__clicsFab()) === 1);
    await p.evaluate(() => document.getElementById('closeModalBtn').click()); await p.waitForTimeout(300);
    const c = await p.evaluate(() => ({ fab: getComputedStyle(document.getElementById('voiceFabWrap')).display, vm: document.getElementById('vozMesaBtn').hidden }));
    chk('5. Al cerrar la cuenta vuelve el micrófono flotante', c.fab !== 'none' && c.vm, c);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
