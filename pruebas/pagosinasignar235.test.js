// 💜 2.0.35 · Aviso visible de pagos SIN ASIGNAR + asignar con un toque (seguro: NO cambia el cruce automático).
//  1. Llega un pago que no se pega a ninguna mesa → aparece el globo «💜 1 pago sin asignar · $…».
//  2. El globo dice cuántos y cuánto; tocarlo abre el panel «Pagos de hoy».
//  3. Al registrar el pago en una cuenta, el globo desaparece (0 sin asignar).
//  4. Dos pagos sin asignar → el globo dice «2 pagos sin asignar» y suma los dos.
//  5. No inventa: el cruce automático no cambió (window.pagosSinAsignar refleja lo real).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';

(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => {
      try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ url: '', key: '', off: true })); }catch(e){}
      const A = window.__and = { on: true, permiso: true, cola: [] };
      window.VentoAndroid = {
        pagosAvisos: v => { A.on = !!v; }, pagosAvisosEstado: () => JSON.stringify({ on: A.on, permiso: A.permiso }),
        pagosAvisosTomar: () => { const s = JSON.stringify(A.cola); A.cola = []; return s; },
        notificar: () => true, pagosNotif: () => {},
      };
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(1500);
    await p.fill('#authBiz', 'Bar Globo'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn'); await p.waitForTimeout(1500);
    await p.evaluate(() => {
      document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.pagos = data.pagos || {}; data.pagos.on = true; data.pagos.globo = true; saveData();   // 2.0.36: el globo viene apagado; aquí se prende
      window.ventoHablar = () => {};
    });
    // No hay mesas que deban ese valor → el pago queda sin asignar.
    const llega = (id, txt) => p.evaluate(([id, txt]) => { window.__and.cola.push({ id, txt, t: Date.now(), voz: false }); window.ventoAvisosNativos(); }, [id, txt]);
    const cerrar = () => p.evaluate(() => document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')));
    const badge = () => p.evaluate(() => { const b = document.getElementById('pagoBadge'); return b ? b.textContent : null; });

    await llega('g1:1:-1', 'Nequi | Nequi | PEDRO RUIZ te envió $7.000');
    await cerrar();
    await p.evaluate(() => window.pagosBadgeActualizar && window.pagosBadgeActualizar());
    chk('5. El pago quedó sin asignar (no se lo inventó a ninguna mesa)', await p.evaluate(() => window.pagosSinAsignar()) === 1);
    let t = await badge();
    chk('1. Aparece el globo de pagos sin asignar', !!t, t);
    chk('2. Dice cuántos y cuánto («1 sin registrar · $7.000»)', /💜 1 sin registrar/.test(t) && /\$7\.000/.test(t), t);

    // Tocar el globo abre el panel «Pagos de hoy»
    await p.click('#pagoBadge .pb-ir');
    await p.waitForTimeout(300);
    chk('2. Tocar el globo abre el panel de pagos', await p.evaluate(() => { const o = document.getElementById('pagosPanelOv'); return !!o && o.classList.contains('show'); }));
    await cerrar();

    // Segundo pago sin asignar → el globo suma
    await llega('g2:1:-2', 'Nequi | Nequi | LUZ DIAZ te envió $3.000');
    await cerrar();
    await p.evaluate(() => window.pagosBadgeActualizar && window.pagosBadgeActualizar());
    t = await badge();
    chk('4. Dos pagos sin asignar → «2 sin registrar · $10.000»', /💜 2 sin registrar/.test(t) && /\$10\.000/.test(t), t);

    // Registrar uno en una cuenta → el globo baja; registrar el otro → desaparece
    await p.evaluate(() => { data.tables = data.tables || {}; data.tables[1] = { items: [], people: [] }; if((data.tableCount || 0) < 1) data.tableCount = 1; saveData();
      const l = (data.pagos.lista || []).filter(x => !x.aplicado); window.pagoRegistrar(l[0], 1); });
    await p.evaluate(() => window.pagosBadgeActualizar && window.pagosBadgeActualizar());
    chk('3. Al registrar uno, el globo baja a 1', /💜 1 sin registrar/.test(await badge() || ''), await badge());
    await p.evaluate(() => { const l = (data.pagos.lista || []).filter(x => !x.aplicado); window.pagoRegistrar(l[0], 1); window.pagosBadgeActualizar && window.pagosBadgeActualizar(); });
    chk('3. Al registrar el último, el globo desaparece', (await badge()) === null && await p.evaluate(() => window.pagosSinAsignar()) === 0);

    chk('Sin errores de página', !errs.length, errs);
  }catch(e){ mal++; console.log('❌ Se cayó: ' + (e && e.stack || e)); }
  await b.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
