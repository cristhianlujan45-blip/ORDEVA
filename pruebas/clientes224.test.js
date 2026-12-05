// 👥 ORDEVA 2.0.24 · Clientes de la libreta y «¿quién queda debiendo?» (pedido del dueño, 4-dic):
//  «Dame la opción de ver las personas que ya me están debiendo cuando voy a anotar en una mesa que van a quedar debiendo,
//   ver la lista de las personas, eliminar personas, crear personas en la libreta, un mejor manejo de los clientes.»
//  1. La libreta tiene «👥 Mis clientes»: los que deben (libreta y cuentas de mesa) y los que están al día; no salen
//     empleados ni proveedores.
//  2. «➕ Nuevo cliente» con nombre y celular; si ya existe no se repite.
//  3. «✏️» cambia nombre y celular; el nombre nuevo queda también en sus cuentas de mesa (la deuda no cambia).
//  4. «🗑» a quien todavía debe: no se deja (la plata no se esconde).
//  5. «🗑» a quien está al día: sale de la lista sin borrar sus apuntes; «♻️ Devolver» lo trae; si le fían otra vez vuelve solo.
//  6. Un cliente creado a mano sin apuntes se quita del todo.
//  7. Cuenta de mesa → «Queda debiendo»: salen los que ya deben con cuánto; escribir filtra; tocar uno pone su nombre;
//     volver a «Efectivo» lo esconde.
//  8. Venta rápida → «Quedó debiendo»: también sale la lista.
//  9. Nombres con signos raros no rompen la pantalla.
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
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      window.speakVoice = () => {};
      const ahora = new Date().toISOString();
      data.products = [{ id: 'ag', name: 'Aguardiente', price: 20000 }];
      data.libreta = { movs: [
        { id: 'a', tipo: 'debe', persona: 'Rosa', monto: 40000, fecha: ahora },
        { id: 'b', tipo: 'debe', persona: 'Pedro', monto: 10000, fecha: ahora },
        { id: 'c', tipo: 'abono', persona: 'Pedro', monto: 10000, fecha: ahora },
        { id: 'd', tipo: 'emp', persona: 'Juancho', monto: 50000, fecha: ahora },
        { id: 'e', tipo: 'pdeb', persona: 'Postobón', monto: 80000, fecha: ahora } ] };
      data.history.push({ id: 'h1', table: 2, date: ahora, total: 30000, debt: 30000, items: [], payments: [{ note: 'Camila', amount: 30000, method: 'debe' }] });
      saveData(); libretaAbrir(); libretaPestana('clientes'); });
    await p.waitForTimeout(400);
    const ventana = async (si, valor) => { const k = valor !== undefined ? 'prompt' : 'confirm';
      await p.waitForSelector('#' + k + 'Overlay.show', { timeout: 4000 });
      if(valor !== undefined) await p.fill('#promptInput', valor);
      await p.click('#' + k + (si ? 'OkBtn' : 'CancelBtn')); await p.waitForTimeout(300); };
    const lista = () => p.evaluate(() => [...document.querySelectorAll('#lbClientes .lb-cli')].map(f => f.dataset.n + '|' + f.querySelector('small').textContent));
    // 1
    const l1 = await lista();
    chk('1. «Mis clientes»: Rosa y Camila deben (primero), Pedro al día; sin empleados ni proveedores', l1.length === 3 && /^Rosa\|.*debe \$\s?40\.000/.test(l1[0]) && /^Camila\|.*debe \$\s?30\.000/.test(l1[1]) && /^Pedro\|.*al día/.test(l1[2]), l1);
    const dl = await p.evaluate(() => { document.querySelector('.lb-b[data-t="debe"]').click(); const v = [...document.querySelectorAll('#lbPersonasList option')].map(o => o.value); document.getElementById('lbFormNo').click(); return v; });
    chk('1. «Alguien me debe» sugiere solo clientes (no Juancho ni Postobón)', dl.includes('Rosa') && dl.includes('Pedro') && !dl.includes('Juancho') && !dl.includes('Postobón'), dl);
    // 2
    await p.click('#lbCliNuevo'); await ventana(true, 'luisa'); await ventana(true, '300 123 4567');
    const c2 = await p.evaluate(() => ({ cl: data.libreta.clientes, tel: data.libreta.tel }));
    const l2 = await lista();
    chk('2. «Nuevo cliente» guarda a Luisa con su celular y sale «al día · 📞»', c2.cl && c2.cl.luisa && c2.cl.luisa.n === 'Luisa' && c2.tel.luisa === '3001234567' && l2.some(x => /^Luisa\|.*al día.*📞 300 123 4567/.test(x)), { c2, l2 });
    await p.click('#lbCliNuevo'); await ventana(true, 'LUISA');
    const l2b = await lista(), pr2 = await p.evaluate(() => !!document.querySelector('#promptOverlay.show'));
    chk('2. Crear «LUISA» otra vez no la repite (ni pide celular)', l2b.filter(x => /^Luisa\|/.test(x)).length === 1 && !pr2, { l2b, pr2 });
    // 3
    await p.evaluate(() => document.querySelector('[data-cliedit="luisa"]').click()); await ventana(true, 'Luisa Gómez'); await ventana(true, '');
    const c3 = await p.evaluate(() => ({ cl: Object.keys(data.libreta.clientes), tel: data.libreta.tel }));
    chk('3. Editar: «Luisa Gómez» sin celular (se mueve la ficha y se quita el número)', c3.cl.includes('luisa gomez') && !c3.cl.includes('luisa') && !c3.tel.luisa && !c3.tel['luisa gomez'], c3);
    await p.evaluate(() => document.querySelector('[data-cliedit="camila"]').click()); await ventana(true, 'Camila Ruiz'); await ventana(true, '3109998888');
    const c3b = await p.evaluate(() => ({ nota: data.history.find(h => h.id === 'h1').payments[0].note, s: libretaSaldo('Camila Ruiz'), viejo: libretaSaldo('Camila'), deudores: libretaDeudores() }));
    chk('3. Editar a Camila → «Camila Ruiz»: su cuenta de mesa queda a ese nombre y sigue debiendo $30.000', c3b.nota === 'Camila Ruiz' && c3b.s === 30000 && c3b.viejo === 0 && c3b.deudores.some(x => x.quien === 'Camila Ruiz' && x.debe === 30000), c3b);
    // 4
    await p.evaluate(() => document.querySelector('[data-cliquitar="rosa"]').click());
    await p.waitForSelector('#confirmOverlay.show', { timeout: 4000 });
    const m4 = await p.evaluate(() => document.getElementById('confirmTitle').textContent + ' · ' + document.getElementById('confirmMessage').textContent);
    await ventana(true);
    const c4 = await p.evaluate(() => ({ oc: data.libreta.ocultos || {}, s: libretaSaldo('Rosa') }));
    chk('4. Quitar a Rosa (debe $40.000): no se deja y lo explica', /todavía te debe/.test(m4) && !c4.oc.rosa && c4.s === 40000 && (await lista()).some(x => /^Rosa\|/.test(x)), { m4, c4 });
    // 5
    const movs0 = await p.evaluate(() => data.libreta.movs.length);
    await p.evaluate(() => document.querySelector('[data-cliquitar="pedro"]').click()); await ventana(true);
    const c5 = await p.evaluate(() => ({ oc: Object.keys(data.libreta.ocultos || {}), movs: data.libreta.movs.length, quit: (document.querySelector('.lb-quit summary') || {}).textContent || '' }));
    const l5 = await lista();
    chk('5. Quitar a Pedro (al día): sale de la lista, sus apuntes se quedan y aparece en «♻️ Quitados»', c5.oc.includes('pedro') && c5.movs === movs0 && !l5.some(x => /^Pedro\|/.test(x)) && /Quitados \(1\)/.test(c5.quit), { c5, l5 });
    await p.evaluate(() => document.querySelector('[data-clidevolver="pedro"]').click()); await p.waitForTimeout(200);
    chk('5. «♻️ Devolver» lo trae otra vez', (await lista()).some(x => /^Pedro\|/.test(x)) && !(await p.evaluate(() => Object.keys(data.libreta.ocultos || {}).length)));
    await p.evaluate(() => document.querySelector('[data-cliquitar="pedro"]').click()); await ventana(true);
    await p.evaluate(() => window.libretaEntender('Pedro me debe 5 mil', true));
    await p.evaluate(() => libretaPintar());
    chk('5. Si le fían otra vez, vuelve solo a la lista (y debe $5.000)', (await lista()).some(x => /^Pedro\|.*debe \$\s?5\.000/.test(x)) && !(await p.evaluate(() => (data.libreta.ocultos || {}).pedro)));
    // 6
    await p.evaluate(() => document.querySelector('[data-cliquitar="luisa gomez"]').click()); await ventana(true);
    const c6 = await p.evaluate(() => ({ cl: Object.keys(data.libreta.clientes || {}), oc: Object.keys(data.libreta.ocultos || {}) }));
    chk('6. Luisa Gómez (creada a mano, sin apuntes) se quita del todo', !c6.cl.includes('luisa gomez') && !c6.oc.includes('luisa gomez') && !(await lista()).some(x => /^Luisa/.test(x)), c6);
    // 7
    await p.evaluate(() => { document.getElementById('libretaOverlay').classList.remove('show');
      data.tables[3] = { items: [{ productId: 'ag', name: 'Aguardiente', price: 20000, qty: 1, personId: null, history: [] }], people: [], payments: [] }; saveData(); renderMesas(); openTableModal(3); });
    await p.waitForTimeout(600);
    await p.evaluate(() => { const c = document.querySelector('#overlay .pay-card[data-scope="table"]'); if(c && c.classList.contains('cs-plegado')) document.getElementById('csAbono').click(); }); await p.waitForTimeout(150);
    await p.evaluate(() => document.getElementById('paymentNote').scrollIntoView({ block: 'start' }));
    const ph0 = await p.evaluate(() => document.getElementById('paymentNote').placeholder);
    await p.evaluate(() => document.querySelector('.pay-methods[data-sel="paymentMethod"] [data-v="debe"]').click()); await p.waitForTimeout(200);
    const s7 = await p.evaluate(() => { const bx = document.querySelector('#paymentNote + .lb-sel'); return { ver: !!bx && !bx.hidden && bx.offsetParent !== null, t: bx ? bx.querySelector('.lb-sel-t').textContent : '', chips: bx ? [...bx.querySelectorAll('[data-selq]')].map(c => c.textContent) : [], ph: document.getElementById('paymentNote').placeholder }; });
    chk('7. «Queda debiendo» en la mesa muestra a los que ya deben, con cuánto, primero el que más debe', s7.ver && /Ya te deben 3 personas/.test(s7.t) && /^Rosa.*debe \$\s?40\.000/.test(s7.chips[0]) && s7.chips.some(c => /Camila Ruiz.*30\.000/.test(c)) && /Escribe o elige/.test(s7.ph), s7);
    await p.fill('#paymentNote', 'cam'); await p.waitForTimeout(150);
    const s7b = await p.evaluate(() => [...document.querySelectorAll('#paymentNote + .lb-sel [data-selq]')].map(c => c.dataset.selq));
    chk('7. Escribir «cam» deja solo a Camila Ruiz', s7b.length === 1 && s7b[0] === 'Camila Ruiz', s7b);
    await p.click('#paymentNote + .lb-sel [data-selq="Camila Ruiz"]'); await p.waitForTimeout(150);
    const s7c = await p.evaluate(() => ({ v: document.getElementById('paymentNote').value, info: (document.querySelector('#paymentNote + .lb-sel .lb-sel-info') || {}).textContent || '' }));
    chk('7. Tocar a Camila Ruiz pone su nombre y avisa cuánto ya debe', s7c.v === 'Camila Ruiz' && /ya debe \$\s?30\.000/.test(s7c.info), s7c);
    await p.fill('#paymentNote', 'Mariana'); await p.waitForTimeout(150);
    const s7d = await p.evaluate(() => (document.querySelector('#paymentNote + .lb-sel .lb-sel-nada') || {}).textContent || '');
    chk('7. Un nombre que no existe dice que es nueva', /Mariana.*es nueva/.test(s7d), s7d);
    await p.fill('#paymentNote', 'Camila Ruiz');
    await p.click('#addPaymentBtn'); await p.waitForTimeout(500);
    const s7e = await p.evaluate(() => ({ pay: (data.tables[3] || { payments: [] }).payments.slice(-1)[0], bx: (document.querySelector('#paymentNote + .lb-sel') || { hidden: true }).hidden }));
    chk('7. Al registrar el fiado queda a nombre de Camila Ruiz y la lista se esconde (vuelve a «Efectivo»)', s7e.pay && s7e.pay.note === 'Camila Ruiz' && s7e.pay.method === 'debe' && s7e.bx, s7e);
    await p.evaluate(() => document.querySelector('.pay-methods[data-sel="paymentMethod"] [data-v="debe"]').click()); await p.waitForTimeout(150);
    await p.evaluate(() => document.querySelector('.pay-methods[data-sel="paymentMethod"] [data-v="efectivo"]').click()); await p.waitForTimeout(150);
    const s7f = await p.evaluate(() => ({ bx: document.querySelector('#paymentNote + .lb-sel').hidden, ph: document.getElementById('paymentNote').placeholder }));
    chk('7. Volver a «Efectivo» esconde la lista y deja el texto de siempre', s7f.bx && s7f.ph === ph0, { s7f, ph0 });
    // 8
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); document.getElementById('quickSaleOverlay').classList.add('show');
      const m = document.getElementById('qsMethod'); m.value = 'debe'; m.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(200);
    const s8 = await p.evaluate(() => { const bx = document.querySelector('#qsDebeName + .lb-sel'); return bx && !bx.hidden ? [...bx.querySelectorAll('[data-selq]')].map(c => c.dataset.selq) : null; });
    chk('8. Venta rápida «Quedó debiendo» también muestra la lista', s8 && s8.includes('Rosa') && s8.includes('Camila Ruiz'), s8);
    await p.evaluate(() => { const m = document.getElementById('qsMethod'); m.value = 'efectivo'; m.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('quickSaleOverlay').classList.remove('show'); });
    // 8a. Pago de una persona de la mesa → «Queda debiendo»
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.tables[5] = { items: [{ productId: 'ag', name: 'Aguardiente', price: 20000, qty: 1, personId: 'pp', history: [] }], people: [{ id: 'pp', name: 'Toño' }], payments: [] }; saveData(); currentTable = 5; openPersonModal('pp'); });
    await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('.pay-methods[data-sel="personPaymentMethod"] [data-v="debe"]').click()); await p.waitForTimeout(200);
    const s8a = await p.evaluate(() => { const bx = document.querySelector('#personPaymentNote + .lb-sel'); return bx && !bx.hidden ? [...bx.querySelectorAll('[data-selq]')].map(c => c.dataset.selq) : null; });
    chk('8a. Pago de una persona → «Queda debiendo» también muestra la lista', s8a && s8a[0] === 'Rosa', s8a);
    await p.evaluate(() => { document.querySelector('.pay-methods[data-sel="personPaymentMethod"] [data-v="efectivo"]').click(); try{ closePersonModal(); }catch(e){} document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    // 8b. El «Cobrar» de la mesa → «📝 Queda debiendo (fiado)»
    await p.evaluate(() => { data.tables[4] = { items: [{ productId: 'ag', name: 'Aguardiente', price: 20000, qty: 1, personId: null, history: [] }], people: [], payments: [] }; saveData(); renderMesas(); openTableModal(4); });
    await p.waitForTimeout(600);
    await p.evaluate(() => { const b = [document.getElementById('vsCobrarBtn'), document.getElementById('chargeBtn')].find(x => x && x.offsetParent); b.click(); }); await p.waitForTimeout(600);
    await p.click('.pz-pago-ov .pz-fiado'); await p.waitForTimeout(200);
    const s8b = await p.evaluate(() => { const bx = document.querySelector('.pz-pago-ov .pz-deudor + .lb-sel'); return bx && !bx.hidden ? [...bx.querySelectorAll('[data-selq]')].map(c => c.textContent) : null; });
    chk('8b. «Cobrar» → «Queda debiendo (fiado)» muestra a los que ya deben, con cuánto', s8b && /^Rosa.*40\.000/.test(s8b[0]) && s8b.some(c => /Camila Ruiz/.test(c)), s8b);
    await p.click('.pz-pago-ov .lb-sel [data-selq="Rosa"]'); await p.waitForTimeout(150);
    await p.click('.pz-pago-ov .pz-fiado-ok'); await p.waitForTimeout(800);
    if(await p.evaluate(() => !!document.querySelector('#confirmOverlay.show'))) await ventana(true);
    const s8c = await p.evaluate(() => ({ h: (data.history.find(h => h.table === 4) || {}).person, s: libretaSaldo('Rosa') }));
    chk('8b. Tocar a Rosa y «Guardar fiado»: la cuenta queda a su nombre y ahora debe $60.000', s8c.h === 'Rosa' && s8c.s === 60000, s8c);
    // 9
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); libretaAbrir(); libretaPestana('clientes'); });
    await p.click('#lbCliNuevo'); await ventana(true, '<img src=x onerror=window.__xss=1>Ana'); await ventana(true, '');
    const s9 = await p.evaluate(() => ({ xss: !!window.__xss, img: document.querySelectorAll('#lbClientes img').length, n: [...document.querySelectorAll('#lbClientes .lb-cli')].some(f => /Ana$/.test(f.dataset.n)) }));
    chk('9. Un nombre con signos raros se muestra como texto (no rompe nada)', !s9.xss && s9.img === 0 && s9.n, s9);
    // Muchos clientes: la libreta sigue abriendo rápido
    const t10 = await p.evaluate(() => { const ahora = new Date().toISOString();
      for(let i = 0; i < 300; i++) data.libreta.movs.push({ id: 'm' + i, tipo: 'debe', persona: 'Cliente ' + i, monto: 1000 + i, fecha: ahora });
      const t = performance.now(); libretaPintar(); return { ms: Math.round(performance.now() - t), filas: document.querySelectorAll('#lbClientes .lb-cli').length, bus: !document.getElementById('lbBuscarCli').hidden }; });
    chk('10. Con 300 clientes la libreta se pinta en menos de 1,5 s y sale el buscador', t10.ms < 1500 && t10.filas >= 300 && t10.bus, t10);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
