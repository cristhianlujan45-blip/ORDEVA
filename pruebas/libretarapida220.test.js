// ⚡ ORDEVA 2.0.20 · Auditoría (4-dic): con un negocio grande (6.000 ventas, 240 fiadas a 60 clientes, 800 apuntes en la
// libreta) abrir «Mi libreta» tardaba ~2 s en un PC (varias veces más en el celular) y Contabilidad también se demoraba.
//  1. Abre rápido (menos de 400 ms en el PC de pruebas).
//  2. Los saldos siguen exactos: cada cliente debe lo de sus cuentas fiadas + lo anotado − lo que abonó.
//  3. Anotar un fiado nuevo cambia el saldo al instante (lo guardado en memoria no se queda viejo).
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 600) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    const r = await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      const d = n => new Date(Date.now() - n * 3600000).toISOString(), esperado = {};
      const suma = (n, v) => { esperado[n] = (esperado[n] || 0) + v; };
      data.history = [];
      for(let i = 0; i < 6000; i++){ const fiado = i % 25 === 0, n = 'Cliente ' + (i % 60);
        data.history.push({ id: 'h' + i, date: d(i * 0.3), table: (i % 20) + 1, items: [{ id: 'x', name: 'X', price: 3000, qty: 2 }], total: 6000, payments: [{ method: fiado ? 'debe' : 'efectivo', amount: 6000, note: fiado ? n : '' }], debt: fiado ? 6000 : 0, person: fiado ? n : '' });
        if(fiado) suma(n, 6000); }
      data.libreta = { movs: [] };
      for(let i = 0; i < 800; i++){ const n = 'Cliente ' + (i % 60), t = i % 3 ? 'debe' : 'abono';
        data.libreta.movs.push({ id: 'm' + i, tipo: t, persona: n, monto: 1000, fecha: d(i * 2) }); suma(n, t === 'debe' ? 1000 : -1000); }
      saveData();
      const a = performance.now(); libretaAbrir(); const ms = Math.round(performance.now() - a);
      const mal = Object.keys(esperado).filter(n => libretaSaldo(n) !== esperado[n]).map(n => [n, libretaSaldo(n), esperado[n]]);
      const antes = libretaSaldo('Cliente 7'); window.libretaEntender('Cliente 7 me debe 4 mil', true);
      return { ms, mal, nuevo: libretaSaldo('Cliente 7') - antes };
    });
    chk('1. «Mi libreta» abre rápido con un negocio grande (' + r.ms + ' ms)', r.ms < 400, r.ms);
    chk('2. Los saldos de los 60 clientes siguen exactos', r.mal.length === 0, r.mal.slice(0, 5));
    chk('3. Un fiado nuevo cambia el saldo al instante (+$4.000)', r.nuevo === 4000, r.nuevo);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
