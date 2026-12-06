// 🔎 ORDEVA 2.0.30 · Buscador de productos de la libreta («no me deja añadir los productos y no me los busca bien», 5-dic):
//  1. Palabras en cualquier orden, sin tildes y con una letra mal («aguila cerveza», «agila», «hamburgesa»).
//  2. Productos sin precio fijo salen («precio libre») y al tocarlos preguntan el precio; se guarda con ese precio.
//  3. Precio guardado como texto «2.500» se lee $2.500.
//  4. Tocar con el dedo agrega a la lista, limpia la búsqueda y la ficha dice «✓ 1»; tocar otra vez suma 2.
//  5. Desde «Alguien me debe» tocar un producto pasa a «➕ Sumarle» con ese producto.
'use strict';
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 900) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ ...devices['Pixel 5'] });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.speakVoice = () => {};
      for(let i = 0; i < 50; i++) data.products.push({ id: 'z' + i, name: 'Relleno ' + i, price: 1000 + i, categoryId: null });
      data.products.push({ id: 'ag', name: 'Cerveza Águila', size: '330 ml', price: 3500, stock: 12, categoryId: null });
      data.products.push({ id: 'ham', name: 'Hamburguesa especial', price: 0, categoryId: null });
      data.products.push({ id: 'em', name: 'Empanada', price: '2.500', categoryId: null });
      data.libreta = { movs: [] }; saveData(); libretaAbrir(); libretaSumar('Rosa'); });
    await p.waitForTimeout(300);
    const busca = async q => { await p.fill('#lbSumBuscar', ''); await p.type('#lbSumBuscar', q, { delay: 10 }); await p.waitForTimeout(80);
      return p.evaluate(() => [...document.querySelectorAll('#lbSumProds [data-sumprod]')].map(x => x.dataset.sumprod)); };
    const r1 = { orden: await busca('aguila cerveza'), tilde: await busca('AGUILA'), letra: await busca('agila'), ham: await busca('hamburgesa') };
    chk('1. «aguila cerveza», «AGUILA» y «agila» encuentran la Cerveza Águila', r1.orden[0] === 'ag' && r1.tilde.includes('ag') && r1.letra.includes('ag'), r1);
    chk('1. «hamburgesa» (mal escrito) encuentra la Hamburguesa', r1.ham[0] === 'ham', r1);
    const r3 = await busca('empanada');
    chk('3. «Empanada» con precio «2.500» dice $2.500', r3[0] === 'em' && /\$\s?2\.500/.test(await p.textContent('#lbSumProds [data-sumprod="em"]')), await p.textContent('#lbSumProds'));
    await busca('agila'); await p.tap('#lbSumProds [data-sumprod="ag"]'); await p.waitForTimeout(200);
    const r4 = await p.evaluate(() => ({ lin: document.getElementById('lbSumLineas').innerText, q: document.getElementById('lbSumBuscar').value, ya: (document.querySelector('#lbSumProds [data-sumprod="ag"] .lb-ya') || {}).textContent }));
    chk('4. Tocar agrega a la lista, limpia la búsqueda y la ficha dice «✓ 1»', /Cerveza Águila/.test(r4.lin) && r4.q === '' && /1/.test(r4.ya || ''), r4);
    await p.tap('#lbSumProds [data-sumprod="ag"]'); await p.waitForTimeout(200);
    chk('4. Tocar otra vez suma 2', await p.evaluate(() => /\$7\.000/.test(document.getElementById('lbSumTotal').textContent)), await p.textContent('#lbSumTotal'));
    await busca('hamburguesa'); await p.tap('#lbSumProds [data-sumprod="ham"]'); await p.waitForTimeout(300);
    chk('2. Precio libre pregunta cuánto vale', await p.evaluate(() => !!document.querySelector('#promptOverlay.show')));
    await p.fill('#promptOverlay input', '12 mil'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    chk('2. Queda en la lista con $12.000 (total $19.000)', await p.evaluate(() => /\$19\.000/.test(document.getElementById('lbSumTotal').textContent)), await p.textContent('#lbSumTotal'));
    await p.tap('#lbSumSi'); await p.waitForTimeout(600);
    const g = await p.evaluate(() => { const h = data.history.slice(-1)[0]; return { tot: h.total, it: h.items.map(i => i.name + ':' + i.qty + ':' + i.price), st: data.products.find(x => x.id === 'ag').stock }; });
    chk('2. Se guarda la venta fiada con los 3 productos y descuenta el inventario', g.tot === 19000 && g.it.includes('Hamburguesa especial:1:12000') && g.st === 10, g);
    // 5
    await p.evaluate(() => { libretaAbrir(); }); await p.waitForTimeout(200);
    await p.tap('#libretaOverlay .lb-btns .lb-debe'); await p.waitForTimeout(200); await p.fill('#lbPersona', 'Pedro');
    await p.type('#lbFormBuscar', 'aguila cerveza'); await p.waitForTimeout(100);
    await p.tap('#lbFormProdL [data-formprod="ag"]'); await p.waitForTimeout(300);
    chk('5. Desde «Alguien me debe» pasa a Sumarle con el producto', await p.evaluate(() => document.getElementById('lbSumQuien').value === 'Pedro' && /Cerveza Águila/.test(document.getElementById('lbSumLineas').innerText)));
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
