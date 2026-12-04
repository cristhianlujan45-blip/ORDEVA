// 🚦 ORDEVA 2.0.19 · Tope de fiado por persona (sigue «Mejórame el sistema de fiados», 4-dic).
//  1. En la libreta, «🚦 Ponerle tope» guarda lo máximo que se le fía y la fila lo muestra.
//  2. Un fiado que pasa el tope (botón «Alguien me debe») pregunta antes: «No» no lo anota; «Sí» lo anota y la fila dice
//     «pasó su tope» en rojo.
//  3. Por voz se anota y se avisa que se pasó.
//  4. Venta rápida fiada a esa persona: pregunta; «No» no registra la venta.
//  5. Sin tope, nada cambia (no pregunta).
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 700) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      window.speakVoice = () => {};
      data.products = [{ id: 'ag', name: 'Aguardiente', price: 20000 }];
      data.libreta = { movs: [{ id: 'a', tipo: 'debe', persona: 'Rosa', monto: 40000, fecha: new Date().toISOString() }] };
      saveData(); libretaAbrir(); });
    await p.waitForTimeout(400);
    const ventana = async (si, valor) => { const k = valor !== undefined ? 'prompt' : 'confirm';
      await p.waitForSelector('#' + k + 'Overlay.show', { timeout: 4000 });
      if(valor !== undefined) await p.fill('#promptInput', valor);
      await p.click('#' + k + (si ? 'OkBtn' : 'CancelBtn')); await p.waitForTimeout(300); };
    // 1
    await p.evaluate(() => document.querySelector('.lb-deudor[data-persona="Rosa"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('[data-tope="Rosa"]').click());
    await ventana(true, '50000');
    const t1 = await p.evaluate(() => ({ tope: data.libreta.topes, fila: (document.querySelector('.lb-deudor[data-persona="Rosa"] .lb-tope') || {}).textContent || '' }));
    chk('1. «Ponerle tope» guarda $50.000 y la fila lo muestra', t1.tope && t1.tope.rosa === 50000 && /tope \$\s?50\.000/.test(t1.fila), t1);
    // 2
    const fiar = async (n) => { await p.evaluate(n => { document.querySelector('.lb-b[data-t="debe"]').click(); document.getElementById('lbPersona').value = 'Rosa'; document.getElementById('lbMonto').value = String(n); document.getElementById('lbFormSi').click(); }, n); await p.waitForTimeout(300); };
    await fiar(20000);
    const msg = await p.evaluate(() => document.querySelector('#confirmOverlay.show') ? document.getElementById('confirmMessage').textContent : '');
    await ventana(false);
    const s2a = await p.evaluate(() => libretaSaldo('Rosa'));
    chk('2. Fiar $20.000 más (quedaría en $60.000) pregunta y «No» no lo anota', /tope de fiado es \$\s?50\.000.*Ya debe \$\s?40\.000.*\$\s?60\.000/.test(msg) && s2a === 40000, { msg, s2a });
    await fiar(20000); await ventana(true);
    const s2b = await p.evaluate(() => ({ s: libretaSaldo('Rosa'), fila: (document.querySelector('.lb-deudor[data-persona="Rosa"] .lb-tope-pasa') || {}).textContent || '' }));
    chk('2. «Sí, fiarle igual» lo anota y la fila dice «pasó su tope» en rojo', s2b.s === 60000 && /pasó su tope/.test(s2b.fila), s2b);
    // 3
    const r3 = await p.evaluate(() => window.libretaEntender('Rosa me debe 5 mil', true).texto);
    chk('3. Por voz: se anota y avisa que se pasó del tope', /se pasó de su tope de \$\s?50\.000/.test(r3) && /En total te debe \$\s?65\.000/.test(r3), r3);
    // 4
    await p.evaluate(() => { document.getElementById('libretaOverlay').classList.remove('show'); document.getElementById('quickSaleOverlay').classList.add('show');
      try{ quickSaleCart = []; }catch(e){}
      document.getElementById('qsProductId').value = 'ag'; document.getElementById('qsQty').value = 1; document.getElementById('qsAddBtn').click();
      const m = document.getElementById('qsMethod'); m.value = 'debe'; m.dispatchEvent(new Event('change', { bubbles: true }));
      const n = document.getElementById('qsDebeName'); n.hidden = false; n.value = 'Rosa'; });
    const h0 = await p.evaluate(() => data.history.length);
    await p.click('#qsChargeBtn'); await ventana(true);
    const msg4 = await p.evaluate(() => document.querySelector('#confirmOverlay.show') ? document.getElementById('confirmTitle').textContent : '');
    await ventana(false);
    const h1 = await p.evaluate(() => data.history.length);
    chk('4. Venta rápida fiada a Rosa: pregunta por el tope y «No» no registra la venta', /Rosa se pasa de su tope/.test(msg4) && h1 === h0, { msg4, h0, h1 });
    // 5
    await p.evaluate(() => { const n = document.getElementById('qsDebeName'); n.value = 'Pedro'; });
    await p.click('#qsChargeBtn'); await ventana(true); await p.waitForTimeout(300);
    const h2 = await p.evaluate(() => ({ n: data.history.length, otra: !!document.querySelector('#confirmOverlay.show') }));
    chk('5. Sin tope (Pedro): no pregunta nada más y la venta queda fiada', h2.n === h0 + 1 && !h2.otra, h2);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
