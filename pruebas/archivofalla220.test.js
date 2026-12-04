// 🧩 ORDEVA 2.0.20 · Auditoría (4-dic): un archivo de la app que no llega al abrir dejaba la app a medias
// («mesiEl is not defined», «refreshProdCategorySelect is not defined», 3-dic, celular del negocio, 15 min después de
// publicar 2.0.18). Ahora:
//  1. Si app/04f no llega la primera vez, la página se vuelve a abrir sola y queda completa.
//  2. Queda reportado («No cargó …», tipo red).
//  3. Si el archivo sigue sin llegar, NO se queda recargando sin parar (una vez cada 2 minutos).
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0;
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 600) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    let bloquear = 1, pedidos = 0, cargas = 0;
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if(/app\/04f-pedidos-escritos-categorias\.js/.test(u)){ pedidos++; if(bloquear > 0){ bloquear--; return r.abort('connectionreset'); } }
      if(/\/index\.html/.test(u) && r.request().resourceType() === 'document') cargas++;
      return new URL(u).hostname === 'localhost' ? r.continue() : r.abort();
    });
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage();
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(4000);
    const r1 = await p.evaluate(() => ({ f: typeof refreshProdCategorySelect, rep: (window.ventoErrores && window.ventoErrores.pendientes ? window.ventoErrores.pendientes() : []).filter(x => /No cargó/.test(x.mensaje)).map(x => x.mensaje) }));
    chk('1. 04f no llegó la primera vez: la página se volvió a abrir y quedó completa', cargas >= 2 && pedidos >= 2 && r1.f === 'function', { cargas, pedidos, r1 });
    // 3. Sigue sin llegar: no se queda recargando sin parar
    bloquear = 100; cargas = 0;
    await p.evaluate(() => { try{ sessionStorage.removeItem('vento_recarga_archivo'); }catch(e){} });
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(7000);
    chk('3. Si el archivo sigue sin llegar, recarga UNA sola vez (no sin parar)', cargas === 2, { cargas });
    const rep = await p.evaluate(() => (window.ventoErrores && window.ventoErrores.pendientes ? window.ventoErrores.pendientes() : []).filter(x => /No cargó 04f/.test(x.mensaje)).map(x => x.tipo + ' ' + x.mensaje));
    chk('2. Queda reportado: «No cargó 04f-…js al abrir» (tipo red)', rep.some(x => /^red No cargó 04f-pedidos-escritos-categorias\.js al abrir/.test(x)), rep);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
