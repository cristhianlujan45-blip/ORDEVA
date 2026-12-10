// 💜 2.0.36 · Registrar los pagos es OPCIONAL y el globo morado se puede ocultar.
//  1. De entrada el globo NO sale aunque haya pagos sin registrar (no estorba).
//  2. En el panel 💜 Pagos → «⚙️ Opciones de registrar» se prende el globo; sale en UNA sola línea.
//  3. La ✕ del globo lo oculta y queda guardado (globo=false).
//  4. Con una ventana abierta el globo no tapa nada (se esconde).
//  5. De entrada, al llegar un pago SÍ pregunta en qué cuenta (como antes).
//  6. Si apago «preguntarme», el pago llega, queda en el historial y NO sale la ventana.
//  7. Desde el historial, «Registrar» igual abre la ventana para registrarlo a mano.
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
    await p.fill('#authBiz', 'Bar Opcional'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn'); await p.waitForTimeout(1500);
    await p.evaluate(() => {
      document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.pagos = data.pagos || {}; data.pagos.on = true; saveData();
      window.ventoHablar = () => {};
    });
    const llega = (id, txt) => p.evaluate(([id, txt]) => { window.__and.cola.push({ id, txt, t: Date.now(), voz: false }); window.ventoAvisosNativos(); }, [id, txt]);
    const cerrar = () => p.evaluate(() => document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')));
    const abierta = id => p.evaluate(id => { const o = document.getElementById(id); return !!o && o.classList.contains('show'); }, id);
    const badgeVisible = () => p.evaluate(() => { const b = document.getElementById('pagoBadge'); return !!b && getComputedStyle(b).display !== 'none' && b.offsetHeight > 0; });
    const refrescar = () => p.evaluate(() => window.pagosBadgeActualizar && window.pagosBadgeActualizar());

    // 5. Por defecto, al llegar un pago pregunta (como antes)
    await llega('o1:1:-1', 'Nequi | Nequi | PEDRO RUIZ te envió $7.000');
    await p.waitForTimeout(300);
    chk('5. Por defecto, al llegar un pago sale la ventana para registrarlo', await abierta('pagoOv'));
    await cerrar(); await refrescar();

    // 1. Globo apagado por defecto
    chk('1. De entrada el globo no sale aunque haya un pago sin registrar', !(await badgeVisible()) && await p.evaluate(() => window.pagosSinAsignar()) === 1);

    // 2. Prenderlo desde el panel
    await p.evaluate(() => window.pagosAbrirPanel()); await p.waitForTimeout(300);
    await p.click('#pagosPanelOv .pp-opc summary');
    chk('2. El panel tiene las opciones (las dos casillas)', await p.evaluate(() => document.querySelectorAll('#pagosPanelOv [data-ppopc]').length === 2));
    chk('2. «Preguntarme» viene marcado y «globo» desmarcado', await p.evaluate(() => document.querySelector('[data-ppopc="preguntar"]').checked && !document.querySelector('[data-ppopc="globo"]').checked));
    await p.check('#pagosPanelOv [data-ppopc="globo"]');
    chk('2. Marcar la casilla guarda globo=true', await p.evaluate(() => data.pagos.globo === true));
    chk('4. Con el panel abierto, el globo no tapa nada', !(await badgeVisible()));
    await cerrar(); await refrescar();
    chk('2. Al cerrar, el globo sale', await badgeVisible());
    const alto = await p.evaluate(() => document.getElementById('pagoBadge').getBoundingClientRect().height);
    chk('2. El globo va en una sola línea (no se parte)', alto < 60, alto);
    chk('2. Dice «1 sin registrar · $7.000»', await p.evaluate(() => /1 sin registrar · \$7\.000/.test(document.querySelector('#pagoBadge .pb-ir').textContent)));

    // 3. La ✕ lo oculta y se guarda
    await p.click('#pagoBadge .pb-x'); await p.waitForTimeout(200);
    chk('3. La ✕ oculta el globo', !(await badgeVisible()));
    chk('3. Queda guardado (globo=false) y no vuelve al refrescar', await p.evaluate(() => data.pagos.globo === false) && (await refrescar(), !(await badgeVisible())));

    // 6. Apagar «preguntarme»: el pago llega al historial sin ventana
    await p.evaluate(() => window.pagosAbrirPanel()); await p.waitForTimeout(300);
    await p.click('#pagosPanelOv .pp-opc summary');
    await p.uncheck('#pagosPanelOv [data-ppopc="preguntar"]');
    chk('6. Desmarcar guarda preguntar=false', await p.evaluate(() => data.pagos.preguntar === false));
    await cerrar();
    await llega('o2:1:-2', 'Nequi | Nequi | LUZ DIAZ te envió $3.000');
    await p.waitForTimeout(400);
    chk('6. Llega un pago y NO sale la ventana obligatoria', !(await abierta('pagoOv')));
    chk('6. El pago quedó guardado en el historial', await p.evaluate(() => (data.pagos.lista || []).some(x => x.monto === 3000)));

    // 7. Desde el historial se puede registrar a mano
    await p.evaluate(() => window.pagosAbrirPanel()); await p.waitForTimeout(300);
    const nReg = await p.evaluate(() => document.querySelectorAll('#pagosPanelOv [data-reg]').length);
    chk('7. El historial muestra los 2 pagos con «Registrar»', nReg === 2, nReg);
    await p.click('#pagosPanelOv [data-reg]'); await p.waitForTimeout(300);
    chk('7. «Registrar» abre la ventana aunque «preguntarme» esté apagado', await abierta('pagoOv'));

    chk('Sin errores de página', !errs.length, errs);
  }catch(e){ mal++; console.log('❌ Se cayó: ' + (e && e.stack || e)); }
  await b.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
