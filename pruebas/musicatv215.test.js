// 📺 ORDEVA 2.0.15 · «La gente pone la música por el QR pero no suena; el TV no se conecta» (3-dic).
// Causa encontrada: con «🎶 Equipo que pone la música» apuntando a OTRO equipo (un celular apagado), el celular donde el dueño
// conecta el TV no le manda nada: las canciones del QR se van al equipo apagado y el TV queda mudo.
//  1. Conectar el TV (con su código) en un equipo que NO era el de la música: este equipo pasa a ser el de la música.
//  2. Una canción del QR que llega después va al TV (se le manda a YouTube del TV), no al equipo viejo.
//  3. Si este equipo ya era el de la música, conectar el TV no cambia nada.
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
        if(/pairing\/get_screen/.test(u)) return r.fulfill({ status: 200, contentType: 'text/plain', body: '{"screen":{"screenId":"pantalla1","loungeToken":"tokTV","expiration":0,"name":"Chromecast sala"}}' });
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
    // La música estaba elegida en OTRO equipo (un celular que hoy está apagado).
    await p.evaluate(() => { data.musicaEquipo = { id: 'equipo-apagado', nombre: 'Celular viejo', at: Date.now() - 86400000 }; saveData(); });
    await p.waitForTimeout(3500);
    const antes = await p.evaluate(() => ({ otro: (window.vitoMod.mqOtro ? window.vitoMod.mqOtro() : true) }));
    chk('0. (preparación) la música está en otro equipo', antes.otro === true, antes);
    // 1. Conectar el TV con su código en ESTE equipo
    await p.evaluate(() => document.querySelector('[data-view="musica"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => { const d = document.getElementById('tvOptCodigo'); if(d) d.open = true; document.getElementById('lngCode').value = '123 456 789 012'; document.getElementById('lngGo').click(); });
    await p.waitForFunction(() => { try{ return JSON.parse(localStorage.getItem('vito_ytlounge') || '{}').screenId === 'pantalla1'; }catch(e){ return false; } }, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const d1 = await p.evaluate(() => ({ eq: data.musicaEquipo, yo: codigoEquipo(), on: lngOn() }));
    chk('1. Conectar el TV en este equipo: este equipo pasa a ser el de la música', d1.on && d1.eq && d1.eq.id === d1.yo, d1);
    // 2. Canción del QR con su video
    alTV.length = 0;
    await p.evaluate(() => { if(!data.tables[3]) data.tables[3] = { items: [], payments: [] }; saveData(); window.vitoCanalPrueba.procesar(JSON.stringify({ t: 'cancion', v: 2, id: 'qr-c1', mesa: 3, s: 'Diomedes Díaz - La Plata', vid: 'abc123def45', at: Date.now() })); });
    const llego = await p.waitForFunction(() => true, null, { timeout: 100 }).then(async () => {
      for(let i = 0; i < 30; i++){ if(alTV.some(x => /abc123def45/.test(x.body) || /abc123def45/.test(x.u))) return true; await p.evaluate(() => { try{ lng.pausaHasta = 0; lngSync(true); }catch(e){} }); await p.waitForTimeout(700); }
      return false;
    });
    const c2 = await p.evaluate(() => (JSON.parse(localStorage.getItem('vito_cola') || '[]')).filter(x => /La Plata/.test(x.song || '')).map(x => ({ st: x.status, vid: x.vid, lng: !!x.lng, enviada: !!x.enviada })));
    chk('2. La canción del QR se le manda al YouTube del TV (no al equipo apagado)', llego && !c2.some(x => x.enviada), { llego, c2, llamadas: alTV.map(x => x.u.replace(/^.*lounge\//, '').slice(0, 40)) });
    // 3. Ya era el de la música: no cambia
    const t3 = await p.evaluate(() => { const a = JSON.stringify(data.musicaEquipo); lngReloj0('TV «Otra»'); return a === JSON.stringify(data.musicaEquipo); });
    chk('3. Si este equipo ya era el de la música, conectar otro TV no lo cambia', t3);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + (e && e.stack || e)); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
