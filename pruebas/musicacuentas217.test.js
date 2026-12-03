// 💎 ORDEVA 2.0.17 · «Que se conecte con cualquiera de mis cuentas Premium por el código del TV, que quede conectado y
// que se manden las canciones» (3-dic).
//  1. «Conectar con Google» deja ELEGIR la cuenta (antes Google entraba solo con la que estuviera abierta y no dejaba cambiarla).
//  2. El TV pasa un comercial (la cuenta del TV no es Premium): ORDEVA avisa cómo cambiar a una cuenta Premium en el TV.
//  3. Cerrar y volver a abrir ORDEVA: el TV sigue conectado (sin volver a poner el código) y la canción del QR le llega.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 600) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const alTV = [], aGoogle = []; let estadoTV = '1081', pareos = 0;
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if(/accounts\.google\.com\/gsi/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
      if(/accounts\.google\.com/.test(u)){ aGoogle.push(u); return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>google</p>' }); }
      if(/\/functions\/v1\/vento-ia\/lounge\//.test(u)){
        alTV.push({ u, body: r.request().postData() || '' });
        if(/pairing\/get_screen/.test(u)){ pareos++; return r.fulfill({ status: 200, contentType: 'text/plain', body: '{"screen":{"screenId":"pantalla1","loungeToken":"tokTV","expiration":0,"name":"TV sala"}}' }); }
        if(/pairing\/get_lounge_token_batch/.test(u)) return r.fulfill({ status: 200, contentType: 'text/plain', body: '{"screens":[{"screenId":"pantalla1","loungeToken":"tokTV","expiration":0}]}' });
        if(/bc\/bind/.test(u)) return r.fulfill({ status: 200, contentType: 'text/plain', body: '[[0,["c","SID1","",8]],[1,["S","GS1"]],[2,["onStateChange",{"state":"' + estadoTV + '","currentTime":"3"}]]]' });
        return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
      }
      if(/vento-ia\/yt\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: { videoId: 'abc123def45' }, snippet: { title: 'Diomedes Díaz - La Plata', channelTitle: 'Diomedes Díaz' }, contentDetails: { duration: 'PT3M50S' }, duracion: 230 }] }) });
      return new URL(u).hostname === 'localhost' ? r.continue() : r.abort();
    });
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-guia-tour', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    await p.waitForTimeout(400);
    // 1. Google deja elegir la cuenta
    await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('vito_yt') || '{}'); c.cid = '123-abc.apps.googleusercontent.com'; localStorage.setItem('vito_yt', JSON.stringify(c)); window.vitoMod.yConectar(false); });
    await p.waitForTimeout(1500);
    const g = aGoogle[0] || '';
    chk('1. «Conectar con Google» abre Google pidiendo ELEGIR la cuenta', /prompt=select_account/.test(g), g.slice(0, 300));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    await p.waitForTimeout(400);
    // 2. TV con una cuenta sin Premium: pasa un comercial
    await p.evaluate(() => { localStorage.removeItem('vito_tv_comercial'); document.querySelector('[data-view="musica"]').click(); });
    await p.waitForTimeout(800);
    await p.evaluate(() => { const d = document.getElementById('tvOptCodigo'); if(d) d.open = true; document.getElementById('lngCode').value = '123 456 789 012'; document.getElementById('lngGo').click(); });
    await p.evaluate(() => { window.__toasts = []; const o = window.showToast; window.showToast = function(m){ window.__toasts.push(String(m)); return o.apply(this, arguments); }; });
    await p.waitForFunction(() => window.__toasts.some(m => /no es Premium/.test(m)), null, { timeout: 15000 }).catch(() => {});
    const t2 = await p.evaluate(() => window.__toasts.some(m => /no es Premium/.test(m) && /Cambiar de cuenta/.test(m)) ? true : { toasts: window.__toasts, log: (lng.log || []).slice(-8) });
    chk('2. El TV pasa un comercial: ORDEVA avisa que esa cuenta del TV no es Premium y cómo cambiarla', t2 === true, t2);
    // 3. Cerrar y volver a abrir: sigue conectado y le llega la canción
    estadoTV = '0';
    const antesPareos = pareos;
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(900);
    await p.evaluate(async () => { await enterApp('test', null); document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); });
    await p.waitForTimeout(2500);
    alTV.length = 0;
    const sigue = await p.evaluate(() => lngOn());
    await p.evaluate(() => { if(!data.tables[3]) data.tables[3] = { items: [], payments: [] }; saveData(); window.vitoCanalPrueba.procesar(JSON.stringify({ t: 'cancion', v: 2, id: 'qr-c9', mesa: 3, s: 'Diomedes Díaz - La Plata', vid: 'abc123def45', at: Date.now() })); });
    let llego = false;
    for(let i = 0; i < 30 && !llego; i++){ llego = alTV.some(x => /abc123def45/.test(x.body) || /abc123def45/.test(x.u)); if(!llego){ await p.evaluate(() => { try{ lng.pausaHasta = 0; lngSync(true); }catch(e){} }); await p.waitForTimeout(700); } }
    chk('3. Al volver a abrir ORDEVA el TV sigue conectado (sin poner el código otra vez) y la canción le llega', sigue && llego && pareos === antesPareos, { sigue, llego, pareos, antesPareos });
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
