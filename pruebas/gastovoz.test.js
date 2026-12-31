// 🎙️ Registrar gastos hablando («Laya, gasté 20 mil en hielo») y gastos + pagos sin asignar en el resumen del cierre.
//  1. La frase propone el gasto (valor, concepto, categoría, medio) y NO guarda nada hasta confirmar.
//  2. Al confirmar queda en Contabilidad; confirmar dos veces no lo repite.
//  3. Formas de decir la plata: «20 mil», «$35.000», «1.5 millones», «8000».
//  4. Las preguntas («¿cuánto gasté en hielo?») y las cuentas de mesa («pagó 20 mil la mesa 4») no crean gastos.
//  5. El equipo (no dueño ni administrador) no puede registrar gastos así.
//  6. El resumen del cierre de caja dice los gastos del turno.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';

(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 700) : '')); } };
  try{
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ url: '', key: '' })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(1200);
    await p.fill('#authBiz', 'Bar Laya'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn'); await p.waitForTimeout(1500);
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});

    const R = q => p.evaluate(q => { const r = window.Laya.responder(q); window.__r = r; return r ? { text: r.text, actions: r.actions || [] } : null; }, q);
    const gastos = () => p.evaluate(() => (data.contab || []).filter(g => g.tipo === 'gasto').map(g => ({ monto: g.monto, cat: g.cat, metodo: g.metodo, nota: g.nota })));

    let v = await R('laya gasté 20 mil en hielo');
    chk('1. «gasté 20 mil en hielo»: propone $20.000 en hielo y pide confirmar', !!v && /20\.000/.test(v.text) && /hielo/i.test(v.text) && v.actions.length === 1, v);
    chk('1. … sin guardar nada todavía', (await gastos()).length === 0);
    const dos = await p.evaluate(() => { const a = window.__r.actions[0]; return [window.Laya.ejecutar(a), window.Laya.ejecutar(a)]; });
    let g = await gastos();
    chk('2. al confirmar queda el gasto en efectivo; confirmar dos veces no lo repite', g.length === 1 && g[0].monto === 20000 && g[0].metodo === 'efectivo' && /hielo/i.test(g[0].nota), { g, dos });

    const casos = [['anota un gasto de $35.000 de transporte', 35000, 'transporte', 'efectivo'], ['pagué 1.5 millones de arriendo por transferencia', 1500000, 'arriendo', 'transferencia'], ['registra gasto de 8000 en servilletas por nequi', 8000, 'otros', 'nequi']];
    for(const [frase, monto, cat, metodo] of casos){
      await R(frase);
      await p.evaluate(() => { const r = window.__r; if(r && r.actions && r.actions[0]) window.Laya.ejecutar(r.actions[0]); });
      g = await gastos();
      chk('3. «' + frase + '» → ' + monto + ' · ' + cat + ' · ' + metodo, g[0] && g[0].monto === monto && g[0].cat === cat && g[0].metodo === metodo, g[0]);
    }

    const n = (await gastos()).length;
    for(const q of ['cuánto gasté en hielo', 'qué gasto subió este mes', 'la mesa 4 pagó 20 mil', 'pagué 20 mil de la mesa 4']){
      v = await R(q);
      chk('4. «' + q + '» no propone un gasto', !v || !(v.actions || []).some(a => a.op === 'gasto'), v);
    }
    chk('4. … y no se guardó nada más', (await gastos()).length === n);

    await p.evaluate(() => { window.__j = window.ventoRoles.esJefe; window.ventoRoles.esJefe = () => false; });
    v = await R('gasté 5 mil en hielo');
    chk('5. el equipo no registra gastos', !!v && /administrador/i.test(v.text) && !v.actions.length, v);
    await p.evaluate(() => { window.ventoRoles.esJefe = window.__j; });

    const t = await p.evaluate(() => { const c = { id: 'c1', date: new Date(Date.now() + 1000).toISOString(), from: new Date(Date.now() - 36e5).toISOString(), totalSold: 0, ticketCount: 0 }; return window.ventoResumenDia.texto(c); });
    chk('6. el resumen del cierre dice los gastos del turno ($1.563.000)', /Gastos anotados: \$\s?1\.563\.000/.test(t), t);

    chk('Sin errores de página', !errs.length, errs);
  }catch(e){ mal++; console.log('❌ excepción: ' + e.message); }
  await b.close(); console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
