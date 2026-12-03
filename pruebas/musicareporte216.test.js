// 📡 ORDEVA 2.0.16 · «No conecta ni por código, ni por vincular, ni por el cast» y el celular no decía POR QUÉ.
// Ahora cada paso que falla al conectar el TV o Google se reporta a la nube (tipo «musica»), con los últimos pasos del
// registro del TV y SIN nombres (lo que va entre «» se quita) ni el código del TV.
//  1. Código del TV que YouTube no reconoce: queda reportado, con los pasos y sin el código.
//  2. Google devuelve un error al volver: queda reportado.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 600) : '')); } };
  const b = await chromium.launch();
  try{
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const alTV = [];
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if(/\/functions\/v1\/vento-ia\/lounge\//.test(u)){
        alTV.push({ u, body: r.request().postData() || '' });
        if(/pairing\/get_screen/.test(u)) return r.fulfill({ status: 404, contentType: 'text/html', body: 'Not Found' });
        if(/pairing\/get_lounge_token_batch/.test(u)) return r.fulfill({ status: 200, contentType: 'text/plain', body: '{"screens":[{"screenId":"pantalla1","loungeToken":"tokTV","expiration":0}]}' });
        // bc/bind: el TV contesta como YouTube (sesión «c», «S» y que no está sonando nada)
        if(/bc\/bind/.test(u)) return r.fulfill({ status: 200, contentType: 'text/plain', body: '[[0,["c","SID1","",8]],[1,["S","GS1"]],[2,["onStateChange",{"state":"0","currentTime":"0"}]]]' });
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
    await p.evaluate(() => { window.__musica = []; const o = window.ventoError; window.ventoError = (t, m, d, h) => { window.__musica.push({ t, m, d, h }); return o ? o(t, m, d, h) : true; }; });
    await p.evaluate(() => document.querySelector('[data-view="musica"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => { const d = document.getElementById('tvOptCodigo'); if(d) d.open = true; document.getElementById('lngCode').value = '123 456 789 012'; document.getElementById('lngGo').click(); });
    await p.waitForFunction(() => window.__musica.some(x => x.t === 'musica'), null, { timeout: 15000 }).catch(() => {});
    const r1 = await p.evaluate(() => window.__musica.filter(x => x.t === 'musica'));
    const txt1 = JSON.stringify(r1);
    chk('1. Código del TV que no sirve: queda reportado (tipo «musica») con los pasos', r1.length > 0 && r1.some(x => x.d && x.d.pila && /código del TV/.test(x.d.pila)), r1);
    chk('1. … sin el código del TV ni nombres', !/123 ?456 ?789 ?012|123456789012/.test(txt1) && !/«[^…»]+»/.test(txt1), txt1.slice(0, 400));
    // 2. Google vuelve con error
    await p.evaluate(() => { window.__musica.length = 0; localStorage.setItem('vito_yt_vuelta', JSON.stringify({ nonce: 'abc', cid: 'x', at: Date.now() })); });
    await p.goto(BASE + '/index.html?error=access_denied&state=vento-yt.abc'); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__musica = []; const o = window.ventoError; window.ventoError = (t, m, d, h) => { window.__musica.push({ t, m, d, h }); return o ? o(t, m, d, h) : true; }; });
    await p.waitForTimeout(4500); const r2 = await p.evaluate(() => (window.__musica || []).filter(x => x.t === 'musica' && /Google/.test(x.m)).map(x => x.m));
    chk('2. Google devuelve un error: queda reportado', r2.length > 0, r2);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
