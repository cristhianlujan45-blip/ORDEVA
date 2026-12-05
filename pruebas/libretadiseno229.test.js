// 🎨 ORDEVA 2.0.29 · Libreta rediseñada («que no sea amontonada, bien organizado todo», 5-dic):
//  1. Arriba, grande: «Te deben $X» con cuántas personas; tocarlo lleva a «Me deben». Sin deudas dice «Nadie te debe».
//  2. Los 2 botones grandes llevan color lleno (rojo / verde) aunque esté el tema ORDEVA; las 4 fichas sin caja.
//  3. Las listas no van dentro de otra caja y en «Me deben» no se repite el título.
//  4. Clientes: cada fila tiene solo ➕ y ⋯; ⋯ muestra «Editar» y «Quitar», y se vuelve a esconder.
//  5. A 360 px nada se sale del ancho.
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
    const r0 = await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.speakVoice = () => {};
      data.libreta = { movs: [] }; saveData(); libretaAbrir();
      return { tot: document.getElementById('lbResTot').textContent, sub: document.getElementById('lbResSub').textContent }; });
    chk('1. Sin deudas el resumen dice «Nadie te debe»', r0.tot === 'Nadie te debe' && /pagado/.test(r0.sub), r0);
    const r1 = await p.evaluate(() => { const a = new Date().toISOString(), viejo = new Date(Date.now() - 40 * 864e5).toISOString();
      data.libreta = { movs: [{ id: 'x', tipo: 'debe', persona: 'Rosa', monto: 35300, fecha: a }, { id: 'y', tipo: 'debe', persona: 'Pedro Gómez', monto: 20000, fecha: viejo }] };
      saveData(); libretaPintar(); libretaPestana('clientes');
      const r = document.getElementById('lbResumen'); r.click();
      return { tot: document.getElementById('lbResTot').textContent, sub: document.getElementById('lbResSub').textContent, tab: document.querySelector('.lb-modal').dataset.tab, grande: parseFloat(getComputedStyle(document.getElementById('lbResTot')).fontSize) }; });
    chk('1. El resumen dice «Te deben $55.300», 2 personas y 1 de hace más de 30 días', /55\.300/.test(r1.tot) && /2 personas/.test(r1.sub) && /1 hace más de 30 días/.test(r1.sub), r1);
    chk('1. El total es lo más grande (≥ 24 px) y tocarlo lleva a «Me deben»', r1.grande >= 24 && r1.tab === 'deben', r1);
    const r2 = await p.evaluate(() => { document.body.classList.add('o2'); const c = s => getComputedStyle(document.querySelector(s));
      const o = { debe: c('#libretaOverlay .lb-btns .lb-debe').backgroundColor, abono: c('#libretaOverlay .lb-btns .lb-abono').backgroundColor, txt: c('#libretaOverlay .lb-btns .lb-debe').color, chip: c('#libretaOverlay .lb-chips .lb-emp').backgroundColor, chipB: c('#libretaOverlay .lb-chips .lb-emp').borderTopWidth };
      document.body.classList.remove('o2'); return o; });
    chk('2. Con el tema ORDEVA: «Alguien me debe» rojo, «Me pagaron» verde, letra blanca', r2.debe === 'rgb(192, 57, 43)' && r2.abono === 'rgb(30, 132, 73)' && r2.txt === 'rgb(255, 255, 255)', r2);
    chk('2. Las 4 fichas van sin caja (sin fondo ni borde)', r2.chip === 'rgba(0, 0, 0, 0)' && r2.chipB === '0px', r2);
    const r3 = await p.evaluate(() => { const s = document.querySelector('.lb-sec[data-tab="deben"]'), c = getComputedStyle(s), t = s.querySelector('.lb-sec-t');
      return { bg: c.backgroundColor, borde: c.borderTopWidth, titulo: t ? t.offsetParent !== null : false, idTot: !!document.getElementById('lbTotDeben') }; });
    chk('3. «Me deben» sin caja alrededor y sin título repetido (el dato sigue existiendo)', r3.bg === 'rgba(0, 0, 0, 0)' && r3.borde === '0px' && !r3.titulo && r3.idTot, r3);
    await p.evaluate(() => libretaPestana('clientes')); await p.waitForTimeout(100);
    const r4 = await p.evaluate(() => { const f = document.querySelector('#lbClientes .lb-cli'), btns = [...f.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.textContent.trim()), m = f.nextElementSibling;
      const antes = !m.hidden; f.querySelector('[data-climenu]').click();
      const f2 = document.querySelector('#lbClientes .lb-cli'), m2 = f2.nextElementSibling, vis = [...m2.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.textContent.trim());
      f2.querySelector('[data-climenu]').click(); const m3 = document.querySelector('#lbClientes .lb-cli').nextElementSibling;
      return { btns, antes, vis, despues: !m3.hidden }; });
    chk('4. Cada cliente muestra solo ➕ y ⋯', r4.btns.join('|') === '➕|⋯' && !r4.antes, r4);
    chk('4. ⋯ muestra «Editar» y «Quitar» y se vuelve a esconder', r4.vis.length === 2 && /Editar/.test(r4.vis[0]) && /Quitar/.test(r4.vis[1]) && !r4.despues, r4);
    const r5 = await p.evaluate(() => { const out = []; for(const t of ['deben', 'clientes', 'pagos', 'ultimos']){ libretaPestana(t); const m = document.querySelector('#libretaOverlay .lb-modal'), R = m.getBoundingClientRect().right;
      [...m.querySelectorAll('*')].filter(e => e.offsetParent && e.getBoundingClientRect().right > R + 1).forEach(e => out.push(t + ':' + (e.className || e.tagName))); } return out; });
    chk('5. A 360 px nada se sale del ancho en ninguna pestaña', r5.length === 0, r5);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
