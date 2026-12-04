// 📒 ORDEVA 2.0.18 · «Mejórame el sistema de fiados» (4-dic).
//  1. El cuadro «Nombre / ¿Cuánta plata?» ya no sale abierto solo (antes salía siempre, sin título, y «Guardar» sin tocar
//     un botón lo anotaba como un PAGO).
//  2. Cada persona dice desde cuándo debe (el fiado más viejo sin pagar), en rojo si pasa de 30 días, y arriba un aviso
//     con cuántos deben hace más de 30 días.
//  3. «💬 Cobrar por WhatsApp»: pide el celular la primera vez, lo guarda y abre su chat con lo que debe y el detalle.
//  4. «💵 Abonó una parte»: abre el cuadro del pago con su nombre puesto.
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
      window.__abiertos = []; window.open = u => { window.__abiertos.push(String(u)); return null; };
      const d = n => new Date(Date.now() - n * 86400000).toISOString();
      data.businessName = 'Tienda Prueba';
      data.libreta = { movs: [
        { id: 'a', tipo: 'debe', persona: 'Rosa', monto: 45000, fecha: d(40) },
        { id: 'b', tipo: 'abono', persona: 'Rosa', monto: 10000, fecha: d(20), metodo: 'efectivo' },
        { id: 'c', tipo: 'debe', persona: 'Juan', monto: 12000, fecha: d(50) },
        { id: 'c2', tipo: 'abono', persona: 'Juan', monto: 12000, fecha: d(45), metodo: 'efectivo' },
        { id: 'c3', tipo: 'debe', persona: 'Juan', monto: 7000, fecha: d(3) },
        { id: 'e', tipo: 'debe', persona: 'Camila', monto: 8000, fecha: d(0) } ] };
      saveData(); libretaAbrir(); });
    await p.waitForTimeout(500);
    // 1
    const f1 = await p.evaluate(() => getComputedStyle(document.getElementById('lbForm')).display);
    chk('1. Al abrir la libreta el cuadro «Nombre / ¿Cuánta plata?» está cerrado', f1 === 'none', f1);
    // 2
    const e2 = await p.evaluate(() => { const t = n => { const f = document.querySelector('.lb-deudor[data-persona="' + n + '"] .lb-edad'); return f ? { t: f.textContent, rojo: f.classList.contains('lb-edad-30') } : null; };
      return { rosa: t('Rosa'), juan: t('Juan'), camila: t('Camila'), aviso: document.getElementById('lbViejos').hidden ? '' : document.getElementById('lbViejos').textContent }; });
    chk('2. Rosa: «debe hace 40 días», en rojo (su abono no alcanzó a tapar el fiado de hace 40 días)', e2.rosa && /hace 40 días/.test(e2.rosa.t) && e2.rosa.rojo, e2);
    chk('2. Juan pagó lo viejo: cuenta desde su fiado nuevo («hace 3 días», sin rojo)', e2.juan && /hace 3 días/.test(e2.juan.t) && !e2.juan.rojo, e2);
    chk('2. Camila: «fió hoy»', e2.camila && /fió hoy/.test(e2.camila.t), e2);
    chk('2. Aviso arriba: 1 persona debe hace más de 30 días ($35.000)', /1 persona debe hace más de 30 días: \$\s?35\.000/.test(e2.aviso), e2.aviso);
    // 3
    await p.evaluate(() => document.querySelector('.lb-deudor[data-persona="Rosa"]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-cobrar="Rosa"]').click()); await p.waitForTimeout(500);
    const hayPrompt = await p.evaluate(() => !!document.querySelector('.overlay.show input'));
    await p.evaluate(() => { const i = [...document.querySelectorAll('.overlay.show input')].pop(); i.value = '300 123 4567'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.evaluate(() => { const o = [...document.querySelectorAll('.overlay.show')].pop(); const b = o.querySelector('#confirmOkBtn, .btn-primary, button.btn-primary'); b.click(); });
    await p.waitForTimeout(500);
    const u3 = await p.evaluate(() => window.__abiertos.slice());
    const m3 = u3[0] ? decodeURIComponent(u3[0].split('text=')[1] || '') : '';
    chk('3. «Cobrar por WhatsApp» pide el celular y abre SU chat (con el 57)', hayPrompt && /^https:\/\/wa\.me\/573001234567\?/.test(u3[0] || ''), u3);
    chk('3. El mensaje trae el saludo del negocio, lo que debe y el detalle', /Hola Rosa/.test(m3) && /Tienda Prueba/.test(m3) && /\$\s?35\.000/.test(m3) && /abonaste \$\s?10\.000/.test(m3), m3);
    await p.evaluate(() => { window.__abiertos.length = 0; document.querySelector('[data-cobrar="Rosa"]').click(); }); await p.waitForTimeout(400);
    const u3b = await p.evaluate(() => ({ u: window.__abiertos.slice(), prompt: !!document.querySelector('.overlay.show input:not(#lbPersona):not(#lbMonto):not(#lbBuscarDeben):not(#lbBuscarCli)') }));
    chk('3. La segunda vez ya no pregunta el celular (quedó guardado)', !u3b.prompt && /wa\.me\/573001234567/.test(u3b.u[0] || ''), u3b);
    // 4
    await p.evaluate(() => document.querySelector('[data-abono="Rosa"]').click()); await p.waitForTimeout(300);
    const f4 = await p.evaluate(() => ({ abierto: !document.getElementById('lbForm').hidden, t: document.getElementById('lbFormT').textContent, n: document.getElementById('lbPersona').value }));
    chk('4. «Abonó una parte» abre el cuadro del pago con su nombre', f4.abierto && /pagó/.test(f4.t) && f4.n === 'Rosa', f4);
    await p.evaluate(() => { document.getElementById('lbMonto').value = '5000'; document.getElementById('lbFormSi').click(); }); await p.waitForTimeout(300);
    const s4 = await p.evaluate(() => libretaSaldo('Rosa'));
    chk('4. Abona $5.000: Rosa queda debiendo $30.000', s4 === 30000, s4);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
