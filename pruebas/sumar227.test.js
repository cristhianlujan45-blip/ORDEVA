// ➕ ORDEVA 2.0.27 · «Sumarle» a una persona desde la libreta (pedido del dueño, 5-dic):
//  «Déjame sumarle a una persona en una cuenta, si pide por aparte y no está en una mesa, y añadirle más sumas.»
//  1. En «Me deben», al abrir a Rosa sale «➕ Sumarle»: abre la ventana con su nombre y lo que ya debe.
//  2. Tocar productos los suma (− / +), un valor suelto «2000+3000» se suma, ✕ quita una línea; el total se ve.
//  3. Guardar: los productos quedan como venta fiada a Rosa («📒 Pedido aparte», con factura y bajando el inventario) y el
//     valor suelto como «Me debe» en la libreta. Su saldo sube lo que se sumó.
//  4. Esa cuenta sale en sus cuentas y se puede pagar sola.
//  5. «Alguien me debe» acepta «5000+3000».  6. En «Clientes», ➕ abre la ventana con ese cliente.
//  7. Con tope de fiado: pregunta y «No» no guarda nada.  8. Sin nombre no guarda.
//  9. (2.0.28) La libreta habla solo en modo fácil.  10. (2.0.28) «Alguien me debe» trae los productos del inventario.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 900) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.speakVoice = () => {};
      data.products = [{ id: 'cv', name: 'Cerveza', price: 3000, stock: 10 }, { id: 'em', name: 'Empanada', price: 2500 }];
      data.history = [];
      data.libreta = { movs: [{ id: 'a', tipo: 'debe', persona: 'Rosa', monto: 40000, fecha: new Date().toISOString() }] };
      saveData(); libretaAbrir(); libretaPestana('deben'); });
    await p.waitForTimeout(400);
    const ventana = async (si, valor) => { const k = valor !== undefined ? 'prompt' : 'confirm';
      await p.waitForSelector('#' + k + 'Overlay.show', { timeout: 4000 });
      if(valor !== undefined) await p.fill('#promptInput', valor);
      await p.click('#' + k + (si ? 'OkBtn' : 'CancelBtn')); await p.waitForTimeout(300); };
    // 1
    await p.click('.lb-deudor[data-persona="Rosa"]'); await p.waitForTimeout(200);
    await p.click('[data-sumar="Rosa"]'); await p.waitForTimeout(250);
    const r1 = await p.evaluate(() => ({ ver: document.getElementById('lbSumarOverlay').classList.contains('show'), q: document.getElementById('lbSumQuien').value, ya: document.getElementById('lbSumYa').textContent, prods: [...document.querySelectorAll('[data-sumprod]')].map(x => x.textContent) }));
    chk('1. «➕ Sumarle» abre la ventana con Rosa, lo que ya debe y los productos', r1.ver && r1.q === 'Rosa' && /ya debe \$\s?40\.000/.test(r1.ya) && r1.prods.length === 2, r1);
    // 2
    await p.click('[data-sumprod="cv"]'); await p.click('[data-sumprod="cv"]'); await p.click('[data-sumprod="em"]'); await p.waitForTimeout(100);
    await p.click('[data-sumq="0"][data-d="1"]');
    await p.fill('#lbSumValor', '2000+3000'); await p.fill('#lbSumNota', 'cigarrillos'); await p.click('#lbSumAgregar'); await p.waitForTimeout(100);
    const r2 = await p.evaluate(() => ({ tot: document.getElementById('lbSumTotal').textContent, lineas: [...document.querySelectorAll('.lb-sum-l')].map(x => x.innerText.replace(/\s+/g, ' ')), boton: document.getElementById('lbSumSi').textContent }));
    chk('2. 3 cervezas + 1 empanada + «2000+3000 cigarrillos» = $16.500', /16\.500/.test(r2.tot) && r2.lineas.length === 3 && /Sumar \$\s?16\.500/.test(r2.boton), r2);
    await p.click('[data-sumx="1"]'); await p.waitForTimeout(100);
    const r2b = await p.evaluate(() => document.getElementById('lbSumTotal').textContent);
    chk('2. ✕ quita la empanada: $14.000', /14\.000/.test(r2b), r2b);
    // 3
    await p.click('#lbSumSi'); await p.waitForTimeout(500);
    const r3 = await p.evaluate(() => { const h = data.history[0] || {}; return { cerrada: !document.getElementById('lbSumarOverlay').classList.contains('show'), mesa: h.tableName, person: h.person, debt: h.debt, items: (h.items || []).map(i => i.name + 'x' + i.qty), fac: h.invoiceNo || '', stock: data.products[0].stock,
      mov: data.libreta.movs.filter(m => m.tipo === 'debe').map(m => m.persona + ':' + m.monto + ':' + m.nota), saldo: libretaSaldo('Rosa') }; });
    chk('3. Los productos quedan como venta fiada a Rosa («📒 Pedido aparte», con factura) y baja el inventario (10 → 7)', r3.cerrada && r3.mesa === '📒 Pedido aparte' && r3.person === 'Rosa' && r3.debt === 9000 && r3.items.join() === 'Cervezax3' && /\S/.test(r3.fac) && r3.stock === 7, r3);
    chk('3. El valor suelto queda en la libreta («Me debe» $5.000 · cigarrillos) y Rosa ahora debe $54.000', r3.mov.includes('Rosa:5000:cigarrillos') && r3.saldo === 54000, r3);
    // 4
    await p.click('.lb-deudor[data-persona="Rosa"]'); await p.waitForTimeout(200);
    const r4 = await p.evaluate(() => [...document.querySelectorAll('.lb-cta')].map(x => x.innerText.replace(/\s+/g, ' ')));
    chk('4. La cuenta aparte sale en sus cuentas que debe', r4.some(x => /9\.000/.test(x)), r4);
    const hid = await p.evaluate(() => data.history[0].id);
    await p.click('[data-pagacta="' + hid + '"][data-metodo="efectivo"]'); await ventana(true);
    chk('4. «Pagó esta» salda solo esa cuenta: Rosa queda debiendo $45.000', await p.evaluate(() => libretaSaldo('Rosa') === 45000 && data.history[0].debt === 0));
    // 5
    await p.evaluate(() => { document.querySelector('.lb-b[data-t="debe"]').click(); document.getElementById('lbPersona').value = 'Pedro'; document.getElementById('lbMonto').value = '5000+3.000'; document.getElementById('lbFormSi').click(); });
    await p.waitForTimeout(300);
    chk('5. «Alguien me debe» con «5000+3.000» anota $8.000 a Pedro', await p.evaluate(() => libretaSaldo('Pedro') === 8000));
    // 6
    await p.evaluate(() => libretaPestana('clientes'));
    await p.click('#lbClientes [data-clifiar="Pedro"]'); await p.waitForTimeout(250);
    const r6 = await p.evaluate(() => ({ ver: document.getElementById('lbSumarOverlay').classList.contains('show'), q: document.getElementById('lbSumQuien').value, lineas: document.querySelectorAll('.lb-sum-l').length }));
    chk('6. En «Clientes», ➕ abre la ventana con Pedro (vacía)', r6.ver && r6.q === 'Pedro' && r6.lineas === 0, r6);
    await p.click('#lbSumNo');
    // 7
    await p.evaluate(() => { data.libreta.topes = { rosa: 50000 }; libretaSumar('Rosa'); });
    await p.fill('#lbSumValor', '10000'); await p.click('#lbSumAgregar'); await p.click('#lbSumSi');
    await ventana(false);
    chk('7. Rosa pasaría su tope: pregunta y «No» no guarda nada', await p.evaluate(() => libretaSaldo('Rosa') === 45000 && document.getElementById('lbSumarOverlay').classList.contains('show')));
    await p.click('#lbSumNo');
    // 8
    await p.evaluate(() => libretaSumar(''));
    await p.fill('#lbSumValor', '1000'); await p.click('#lbSumAgregar'); await p.click('#lbSumSi'); await p.waitForTimeout(200);
    chk('8. Sin nombre no se guarda (y la ventana sigue abierta)', await p.evaluate(() => document.getElementById('lbSumarOverlay').classList.contains('show') && !data.libreta.movs.some(m => m.monto === 1000)));
    // 9 (2.0.28): sin modo fácil la libreta no habla; con modo fácil sí
    const r9 = await p.evaluate(() => { const dichos = []; window.speakVoice = t => dichos.push(t);
      const pagar = () => { document.querySelector('.lb-b[data-t="abono"]').click(); document.getElementById('lbPersona').value = 'Rosa'; document.getElementById('lbMonto').value = '1000'; document.getElementById('lbFormSi').click(); };
      data.easyMode = false; pagar(); const sin = dichos.length;
      data.easyMode = true; pagar(); const con = dichos.length - sin; data.easyMode = false; window.speakVoice = () => {};
      return { sin, con, saldo: libretaSaldo('Rosa') }; });
    chk('9. Sin modo fácil no habla al anotar; con modo fácil sí', r9.sin === 0 && r9.con === 1 && r9.saldo === 43000, r9);
    // 10 (2.0.28): «Alguien me debe» muestra los productos del inventario; tocar uno pasa a «Sumarle»
    await p.evaluate(() => { document.querySelectorAll('#lbSumarOverlay.show').forEach(o => o.classList.remove('show')); libretaPestana('deben'); });
    await p.click('.lb-b[data-t="debe"]'); await p.waitForTimeout(150);
    const r10 = await p.evaluate(() => ({ ver: !document.getElementById('lbFormProds').hidden, chips: [...document.querySelectorAll('#lbFormProdL [data-formprod]')].map(x => x.innerText.replace(/\s+/g, ' ')) }));
    chk('10. «Alguien me debe» muestra los productos del inventario (con lo que queda)', r10.ver && r10.chips.length === 2 && /^Cerveza.*quedan 7/.test(r10.chips[0]), r10);
    await p.fill('#lbPersona', 'Lucho'); await p.fill('#lbMonto', '2000');
    await p.click('#lbFormProdL [data-formprod="cv"]'); await p.waitForTimeout(200);
    const r10b = await p.evaluate(() => ({ ver: document.getElementById('lbSumarOverlay').classList.contains('show'), q: document.getElementById('lbSumQuien').value, tot: document.getElementById('lbSumTotal').textContent, n: document.querySelectorAll('.lb-sum-l').length }));
    chk('10. Tocar «Cerveza» abre «Sumarle» con Lucho, la cerveza y los $2.000 escritos ($5.000)', r10b.ver && r10b.q === 'Lucho' && /5\.000/.test(r10b.tot) && r10b.n === 2, r10b);
    await p.click('#lbSumSi'); await p.waitForTimeout(500);
    chk('10. Al guardar, Lucho debe $5.000 y queda una cerveza menos (7 → 6)', await p.evaluate(() => libretaSaldo('Lucho') === 5000 && data.products[0].stock === 6));
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
