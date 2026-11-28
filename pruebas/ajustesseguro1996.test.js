// 🧾 ORDEVA 1.99.96 · Ajustes delicados que se guardaban solos al salir de la casilla.
//  1. «Siguiente factura» vacía o con letras YA NO vuelve la numeración a 1 (repetía números de factura): queda igual.
//  2. Bajar la numeración (de 120 a 5) pregunta primero; con «No» queda en 120. Subirla (a 130) se guarda directo.
//  3. Cambiar el número de Nequi pregunta primero; con «No» queda el de antes. Con «Sí» se cambia.
//  4. Borrar el número de Nequi también pregunta. Poner el primero (no había ninguno) se guarda directo.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 500) : '')); } };
  try{
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-hola', '0'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ url: '', key: '', off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(2000);
    await p.evaluate(() => { const s = document.getElementById('authType'); if(s){ s.value = 'agropecuaria'; s.dispatchEvent(new Event('change')); } });
    await p.fill('#authBiz', 'Agro Ajustes'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 4000 }).catch(() => {});
    await p.waitForTimeout(500);
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); window.ventoFactura.poner(120); data.nequiNumber = ''; saveData(); });
    const salir = (id, val) => p.evaluate(([id, val]) => { const i = document.getElementById(id); i.value = val; i.dispatchEvent(new Event('blur')); }, [id, val]);
    const pregunta = () => p.evaluate(() => document.getElementById('confirmOverlay').classList.contains('show'));
    const nFact = () => p.evaluate(() => window.ventoFactura.equipo().n);
    // ===== 1 =====
    await salir('invoiceNextNoInput', ''); await p.waitForTimeout(250);
    let v = { n: await nFact(), campo: await p.evaluate(() => document.getElementById('invoiceNextNoInput').value) };
    chk('1. Casilla de factura vacía: la numeración sigue en 120 (no vuelve a 1)', v.n === 120 && v.campo === '120', v);
    await salir('invoiceNextNoInput', 'abc'); await p.waitForTimeout(250);
    chk('1. Con letras tampoco cambia', await nFact() === 120 && !(await pregunta()));
    // ===== 2 =====
    await salir('invoiceNextNoInput', '5'); await p.waitForTimeout(300);
    chk('2. Bajar de 120 a 5 pregunta primero', await pregunta());
    await p.click('#confirmCancelBtn'); await p.waitForTimeout(250);
    v = { n: await nFact(), campo: await p.evaluate(() => document.getElementById('invoiceNextNoInput').value) };
    chk('2. Con «No» queda en 120', v.n === 120 && v.campo === '120', v);
    await salir('invoiceNextNoInput', '130'); await p.waitForTimeout(250);
    chk('2. Subirla a 130 se guarda directo', !(await pregunta()) && await nFact() === 130);
    // ===== 4 (primero) =====
    await salir('nequiNumberInput', '300 123 4567'); await p.waitForTimeout(250);
    chk('4. Poner el primer número de Nequi se guarda directo', !(await pregunta()) && await p.evaluate(() => data.nequiNumber === '3001234567'));
    // ===== 3 =====
    await salir('nequiNumberInput', '3119998877'); await p.waitForTimeout(300);
    chk('3. Cambiar el número de Nequi pregunta primero', await pregunta());
    await p.click('#confirmCancelBtn'); await p.waitForTimeout(250);
    v = await p.evaluate(() => ({ n: data.nequiNumber, campo: document.getElementById('nequiNumberInput').value }));
    chk('3. Con «No» queda el de antes', v.n === '3001234567' && v.campo === '3001234567', v);
    await salir('nequiNumberInput', '3119998877'); await p.waitForTimeout(300);
    await p.click('#confirmOkBtn'); await p.waitForTimeout(250);
    chk('3. Con «Sí» se cambia', await p.evaluate(() => data.nequiNumber === '3119998877'));
    // ===== 4 =====
    await salir('nequiNumberInput', ''); await p.waitForTimeout(300);
    chk('4. Borrar el número de Nequi pregunta', await pregunta());
    await p.click('#confirmCancelBtn'); await p.waitForTimeout(250);
    chk('4. Con «No» el número sigue ahí', await p.evaluate(() => data.nequiNumber === '3119998877'));
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close();
  console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
