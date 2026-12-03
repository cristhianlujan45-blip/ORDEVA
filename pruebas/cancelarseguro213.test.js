// ✕ ORDEVA 2.0.13 · Cancelar un pedido que YA entró a la cuenta le quita esos productos a la mesa: con la misma puerta que
// quitar productos (2.0.8).
//  1. Un pedido que entró hace menos de 2 min: el mesero lo cancela sin clave (se equivocó al momento).
//  2. El mesero con un pedido viejo y sin clave puesta: no puede cancelarlo (y queda el intento en la auditoría).
//  3. Con la clave del dueño sí; queda en la auditoría y en «quitados hoy» con su valor.
//  4. En la pantalla de cocina, el botón ✕ del mesero también pide la clave.
//  5. Un pedido que no estaba en la cuenta (sin aceptar) se rechaza sin clave.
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
    await p.fill('#authBiz', 'Bar Cancela'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    await p.evaluate(() => { data.products.push({ id: 'ag', name: 'Aguila', price: 3500, stock: 50 }); saveData(); });
    const nuevo = (viejo) => p.evaluate(v => {
      document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      const r = applyVoiceItems(2, [{ productText: 'Aguila', qty: 3 }], 'add');
      const x = window.vitoPedidos.registrarAplicado(2, r.added, 'mesero');
      if(v){ x.hist[0].at -= 600000; x.recibidoEn -= 600000; x.at -= 600000; }
      window.vitoPedidos.guardar(); return x.id;
    }, viejo);
    const qty = () => p.evaluate(() => (data.tables[2].items || []).reduce((s, i) => s + (/aguila/i.test(i.name) ? i.qty : 0), 0));
    const est = id => p.evaluate(i => (window.vitoPedidos.lista().find(x => x.id === i) || {}).estado, id);
    const cancelar = id => p.evaluate(async i => { const x = window.vitoPedidos.lista().find(y => y.id === i); if(!(await window.ventoQuitar.pedirCancelar(x))) return false; window.vitoPedidos.cambiar(i, 'cancelado'); return true; }, id);
    await p.evaluate(() => { window.__jefe = window.ventoRoles.esJefe; window.ventoRoles.esJefe = () => false; });
    let id = await nuevo(false); let q0 = await qty();
    const r1 = await cancelar(id);
    chk('1. Mesero: pedido de hace segundos se cancela sin clave y se descuenta', r1 && (await est(id)) === 'cancelado' && (await qty()) === q0 - 3, { r1, q0 });
    id = await nuevo(true); q0 = await qty();
    const r2 = await cancelar(id);
    const intento = await p.evaluate(() => (data.auditoria || []).some(x => x.accion === 'intento de cancelar pedido sin clave'));
    chk('2. Mesero, pedido viejo, sin clave puesta: no se cancela ni se descuenta', !r2 && (await est(id)) === 'recibido' && (await qty()) === q0 && intento, { r2, intento });
    await p.evaluate(async () => { window.ventoRoles.esJefe = window.__jefe; await window.ventoVentaFix.ponerClave('2468'); window.ventoRoles.esJefe = () => false; });
    const pr = cancelar(id);
    await p.waitForSelector('#vfOv.show #vfClave', { timeout: 4000 }); await p.fill('#vfClave', '1111'); await p.click('#vfSi'); await p.waitForTimeout(1500);
    const malaSigue = (await est(id)) === 'recibido';
    await p.fill('#vfClave', '2468'); await p.click('#vfSi'); const r3 = await pr; await p.waitForTimeout(300);
    const qh = await p.evaluate(() => window.ventoQuitar.quitadosHoy().filter(x => x.motivo === 'cancelado'));
    chk('3. Clave mala no cancela; la buena sí y se descuenta', malaSigue && r3 && (await est(id)) === 'cancelado' && (await qty()) === q0 - 3, { malaSigue, r3 });
    chk('3. Queda en «quitados hoy» con su valor y la 🔑', qh.length === 1 && qh[0].valor === 10500 && qh[0].como === 'clave', qh);
    // 4. Pantalla de cocina
    id = await nuevo(true); q0 = await qty();
    const hayBtn = await p.evaluate(i => { try{ renderCocina(); }catch(e){} return !!document.querySelector('#kdsTickets [data-pid="' + i + '"] [data-e="cancelado"]'); }, id);
    if(hayBtn){
      await p.evaluate(i => document.querySelector('#kdsTickets [data-pid="' + i + '"] [data-e="cancelado"]').click(), id);
      await p.waitForTimeout(300); await p.click('#confirmOverlay.show #confirmOkBtn', { timeout: 3000 }).catch(() => {});
      const pideClave = await p.waitForSelector('#vfOv.show #vfClave', { timeout: 4000 }).then(() => true).catch(() => false);
      if(pideClave){ await p.click('#vfNo'); await p.waitForTimeout(300); }
      chk('4. Cocina: el ✕ del mesero en un pedido viejo pide la clave; sin ella no cancela', pideClave && (await est(id)) === 'recibido' && (await qty()) === q0, { pideClave });
    } else chk('4. Cocina: hay botón ✕ en el pedido', false);
    // 5. Pedido sin aceptar
    const pend = await p.evaluate(() => { const x = { id: 'pz1', mesa: 3, items: [{ name: 'Aguila', qty: 1, ok: true }], estado: 'nuevo', aplicado: false, hist: [{ e: 'nuevo', at: Date.now() - 900000 }], at: Date.now() - 900000 }; window.vitoPedidos.lista().push(x); return x.id; });
    const r5 = await cancelar(pend);
    chk('5. Pedido sin aceptar (no estaba en la cuenta): se rechaza sin clave', r5 && (await est(pend)) === 'cancelado', { r5 });
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
