// 🗂️ ORDEVA 2.0.25 · Libreta ordenada («se ve todo muy acumulado, organiza los menús», 5-dic, con capturas del celular):
//  1. Arriba: micrófono, ejemplos plegados, 2 botones grandes (Alguien me debe · Me pagaron) y 4 fichas pequeñas.
//  2. Pestañas Me deben · Clientes · Pagos · Últimos: se ve una sola lista; los números de las pestañas.
//  3. La fila de quien debe: el nombre usa más de la mitad del ancho (antes una columna angosta, una palabra por línea)
//     y no dice «cuenta de cuenta».
//  1b. (2.0.26) El micrófono y los ejemplos de voz salen solo en modo fácil.
//  4. Con letra grande (130 %) nada se sale del ancho de la ventana.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 900) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 360, height: 780 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.speakVoice = () => {};
      const a = new Date().toISOString(), ay = new Date(Date.now() - 864e5).toISOString();
      data.history.push({ id: 'h1', table: 2, date: ay, total: 157100, debt: 157100, items: [], payments: [{ note: 'Javier', amount: 157100, method: 'debe' }] });
      data.libreta = { movs: [{ id: 'x', tipo: 'debe', persona: 'Cristian Lorenzo', monto: 35300, fecha: a }, { id: 'y', tipo: 'emp', persona: 'Pepe', monto: 50000, fecha: a }] };
      saveData(); libretaAbrir(); });
    await p.waitForTimeout(500);
    const vis = sel => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null).length, sel);
    // 1
    const r1 = await p.evaluate(() => { const g = [...document.querySelectorAll('#libretaOverlay .lb-btns .lb-b')].map(x => x.dataset.t), c = [...document.querySelectorAll('#libretaOverlay .lb-chips button')].map(x => x.dataset.t || x.id), d = document.querySelector('#libretaOverlay .lb-ej details');
      return { g, c, plegado: d && !d.open, tabsY: Math.round(document.querySelector('.lb-tabs').getBoundingClientRect().top) }; });
    chk('1. Dos botones grandes y cuatro fichas (empleado, proveedor, le debo, calculadora)', r1.g.join() === 'debe,abono' && r1.c.join() === 'emp,prov,pdeb,lbCalcAbrir', r1);
    chk('1. Las pestañas se ven sin bajar (en un celular de 780 px de alto)', r1.tabsY > 0 && r1.tabsY < 620, r1.tabsY);
    const r1b = await p.evaluate(() => { const v = () => ({ mic: !!document.getElementById('lbMic').offsetParent, ej: !!document.querySelector('#libretaOverlay .lb-ej').offsetParent });
      const sin = v(); data.easyMode = true; libretaPintar(); const con = v(); data.easyMode = false; libretaPintar(); return { sin, con }; });
    chk('1. El micrófono y los ejemplos de voz salen solo en modo fácil', !r1b.sin.mic && !r1b.sin.ej && r1b.con.mic && r1b.con.ej, r1b);
    // 2
    const r2 = await p.evaluate(() => ({ deben: document.getElementById('lbTabDeben').textContent, cli: document.getElementById('lbTabCli').textContent }));
    chk('2. Las pestañas dicen cuántos deben (2) y cuántos clientes (2)', r2.deben === '2' && r2.cli === '2', r2);
    chk('2. En «Me deben» solo se ve esa lista', await vis('#lbDeben') === 1 && await vis('#lbClientes') === 0 && await vis('#lbEmp') === 0 && await vis('#lbMovs') === 0);
    await p.click('.lb-tabs [data-tab="pagos"]'); await p.waitForTimeout(150);
    chk('2. «Pagos» muestra empleados y proveedores (y no la de los que deben)', await vis('#lbEmp') === 1 && await vis('#lbDebo') === 1 && await vis('#lbProv') === 1 && await vis('#lbDeben') === 0);
    await p.click('.lb-tabs [data-tab="ultimos"]'); await p.waitForTimeout(150);
    chk('2. «Últimos» muestra los apuntes', await vis('#lbMovs') === 1 && await vis('#lbEmp') === 0);
    await p.click('.lb-tabs [data-tab="clientes"]'); await p.waitForTimeout(150);
    chk('2. «Clientes» muestra la lista de clientes y «Nuevo cliente»', await vis('#lbClientes') === 1 && await vis('#lbCliNuevo') === 1);
    await p.click('.lb-tabs [data-tab="deben"]'); await p.waitForTimeout(150);
    // 3
    const r3 = await p.evaluate(() => [...document.querySelectorAll('#lbDeben .lb-deudor')].map(f => { const n = f.querySelector('.lb-d-n').getBoundingClientRect(), w = f.getBoundingClientRect();
      return { p: f.dataset.persona, ancho: Math.round(n.width), fila: Math.round(w.width), lineas: Math.round(n.height / 20), txt: f.innerText }; }));
    chk('3. El nombre de quien debe ocupa más de la mitad de la fila y no se parte en muchas líneas (máximo 2)', r3.length === 2 && r3.every(x => x.ancho > x.fila / 2 && x.lineas <= 2), r3);
    chk('3. Dice «🍽️ 1 cuenta» (no «cuenta de cuenta»)', r3.some(x => /1 cuenta\b/.test(x.txt)) && !r3.some(x => /cuenta de (cuenta|mesa)/.test(x.txt)), r3.map(x => x.txt));
    // 4
    const r4 = await p.evaluate(() => { document.documentElement.style.zoom = '1.3'; const m = document.querySelector('#libretaOverlay .lb-modal');
      const fuera = [...m.querySelectorAll('button, .lb-deudor, .lb-tabs')].filter(e => e.offsetParent && e.getBoundingClientRect().right > m.getBoundingClientRect().right + 1).map(e => e.className || e.id);
      document.documentElement.style.zoom = ''; return fuera; });
    chk('4. Con letra grande nada se sale de la ventana', r4.length === 0, r4);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
