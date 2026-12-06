// 🔎 ORDEVA 2.0.31 · «Cuando escribo una letra ya deben aparecer los productos que empiezan con esa letra» (captura del dueño, 6-dic)
//  1. Con «a» salen solo productos con una palabra que empieza por «a», primero los que empiezan así; con «ma» igual.
//  2. Las filas de productos no se montan una sobre otra; «Lo que se le suma» se esconde vacío; el total y los botones se ven sin bajar.
//  3. (auditoría) «Primeros pasos» ya no corta el último paso (chocaba con el estilo de la lista de pagos Nequi).
//  4. (auditoría) El buscador de la Caja POS no queda cortado («Buscar proc») en un celular.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 900) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 375, height: 780 }, hasTouch: true, isMobile: true });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    const r3 = await p.evaluate(async () => { await enterApp('test', null); await new Promise(r => setTimeout(r, 600)); const l = document.querySelector('.pp-card .pp-lista');
      return l ? { sh: l.scrollHeight, ch: l.clientHeight } : null; });
    chk('3. «Primeros pasos» muestra todos los pasos sin cortar', r3 && r3.sh <= r3.ch + 1, r3);
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.speakVoice = () => {};
      [['Agua con gas', 2500, 23], ['Aguardiente Amarillo de Manzanares 750ml', 70000, 4], ['Gaseosa Manzana', 2500, 5], ['Bandeja paisa', 18000, null], ['Coca-Cola 400', 3000, 10]].forEach((x, i) => data.products.push({ id: 'r' + i, name: x[0], price: x[1], stock: x[2], categoryId: null }));
      data.libreta = { movs: [] }; saveData(); libretaAbrir(); libretaSumar('Fabian'); });
    await p.waitForTimeout(300);
    const vacio = await p.evaluate(() => !document.getElementById('lbSumLista').offsetParent);
    chk('2. «Lo que se le suma» no se ve mientras está vacío', vacio);
    await p.type('#lbSumBuscar', 'a'); await p.waitForTimeout(120);
    const r1 = await p.evaluate(() => [...document.querySelectorAll('#lbSumProds [data-sumprod] b')].map(x => x.textContent));
    const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    chk('1. Con «a» todos tienen una palabra que empieza por «a» (no salen Gaseosa, Bandeja ni Coca-Cola)', r1.length >= 3 && r1.every(n => norm(n).split(/[^a-z0-9]+/).some(w => w.startsWith('a'))) && !r1.some(n => /Gaseosa|Bandeja|Coca/.test(n)), r1);
    chk('1. Primero los que empiezan por «a»', /^a/i.test(r1[0]) && /^a/i.test(r1[1]), r1);
    await p.fill('#lbSumBuscar', ''); await p.type('#lbSumBuscar', 'ma'); await p.waitForTimeout(120);
    const rma = await p.evaluate(() => [...document.querySelectorAll('#lbSumProds [data-sumprod] b')].map(x => x.textContent));
    chk('1. Con «ma» salen Aguardiente Amarillo de Manzanares y Gaseosa Manzana', rma.some(n => /Manzanares/.test(n)) && rma.some(n => /Gaseosa Manzana/.test(n)) && !rma.some(n => /Agua con gas/.test(n)), rma);
    await p.fill('#lbSumBuscar', ''); await p.type('#lbSumBuscar', 'a'); await p.waitForTimeout(120);
    const r2 = await p.evaluate(() => { const f = [...document.querySelectorAll('#lbSumProds [data-sumprod]')].map(e => e.getBoundingClientRect()); const enc = [];
      for(let i = 1; i < f.length; i++) if(f[i].top < f[i - 1].bottom - 1) enc.push(i);
      const t = f.map((r, i) => { const e = document.querySelectorAll('#lbSumProds [data-sumprod]')[i]; return e.scrollHeight - e.clientHeight; });
      return { enc, desborde: t.filter(x => x > 1).length }; });
    chk('2. Las filas de productos no se montan y su texto cabe', r2.enc.length === 0 && r2.desborde === 0, r2);
    await p.tap('#lbSumProds [data-sumprod="r0"]'); await p.waitForTimeout(250);
    const r2b = await p.evaluate(() => { const si = document.getElementById('lbSumSi').getBoundingClientRect(); return { lista: !!document.getElementById('lbSumLista').offsetParent, si: si.bottom <= innerHeight, txt: document.getElementById('lbSumSi').textContent }; });
    chk('2. Al agregar aparece «Lo que se le suma» y el botón «Sumar $2.500» se ve sin bajar', r2b.lista && r2b.si && /2\.500/.test(r2b.txt), r2b);
    // 4
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    await p.getByText('Caja POS', { exact: true }).last().click(); await p.waitForTimeout(600);
    const r4 = await p.evaluate(() => { const i = document.querySelector('.pz-q'); if(!i || !i.offsetParent) return { no: true }; const c = document.createElement('canvas').getContext('2d'); const cs = getComputedStyle(i); c.font = cs.fontSize + ' ' + cs.fontFamily;
      return { ph: i.placeholder, cabe: c.measureText(i.placeholder).width <= i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 2 }; });
    chk('4. El texto del buscador de la Caja POS cabe completo', r4.no || r4.cabe, r4);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
