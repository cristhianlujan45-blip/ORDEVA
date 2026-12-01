// 🚚 ORDEVA 2.0.0 · La nube se mudó a un proyecto nuevo de Supabase (el viejo quedó bloqueado por el plan gratis).
//  1. Un celular que tenía guardada a mano la dirección VIEJA la olvida y usa la nueva de nube/config.js.
//  2. Una dirección guardada que NO es la vieja (otro proyecto propio) se respeta.
//  3. El aviso de nube bloqueada («exceed_egress_quota…», en inglés) sale en español y tranquiliza.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 400) : '')); } };
  async function abrir(guardada){
    const ctx = await b.newContext();
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(g => { try{ localStorage.setItem('cm-tutorial-seen', '1'); if(g) localStorage.setItem('vento_nube_cfg', JSON.stringify(g)); }catch(e){} }, guardada);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForFunction(() => !!window.ventoNube, null, { timeout: 15000 });
    return { ctx, p };
  }
  try{
    let { ctx, p } = await abrir({ url: 'https://tdxcrvuuefpthvrkokuh.supabase.co', key: 'x'.repeat(60) });
    let v = await p.evaluate(() => ({ url: window.ventoNube.config().url, def: window.VENTO_NUBE_DEFAULT.url, guardada: localStorage.getItem('vento_nube_cfg') }));
    chk('1. Con la dirección vieja guardada, usa la nueva de nube/config.js', v.url === v.def && !/tdxcrvuuefpthvrkokuh/.test(v.url), v);
    chk('1. … y la vieja se borró del celular', !v.guardada || !/tdxcrvuuefpthvrkokuh/.test(v.guardada), v);
    await ctx.close();
    ({ ctx, p } = await abrir({ url: 'https://otroproyecto1234.supabase.co', key: 'y'.repeat(60) }));
    v = await p.evaluate(() => window.ventoNube.config().url);
    chk('2. Otra dirección guardada (no la vieja) se respeta', v === 'https://otroproyecto1234.supabase.co', v);
    v = await p.evaluate(() => window.ventoNube.msgError ? window.ventoNube.msgError({ message: 'Service for this project is restricted due to the following violations: exceed_egress_quota. The project owner must upgrade their plan or remove spend caps to restore service.' }) : null);
    if(v !== null) chk('3. El aviso de nube bloqueada sale en español', /en pausa/.test(v) && !/restricted/.test(v), v);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
