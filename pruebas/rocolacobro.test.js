// 💰 ORDEVA 2.0.40 · Rocola cobrada (opcional): cobrar las canciones del QR.
//  A. En el local: apagado, todo sigue gratis. Encendido: la carta lleva el precio, cada canción del QR queda «💰 Por
//     confirmar pago» (no suena), el valor lo pone el local (no el celular), con ✅ entra y la «de primera» pasa adelante,
//     sin unirse a la de otra mesa, y apagar «Revisar» no suelta las que esperan pago; apagar el cobro sí.
//  B. En el QR del cliente: con cb en la carta se ve el precio, «de primera» con dedicatoria y el Nequi; la canción sale
//     con pg y el aviso dice cuánto transferir. Sin cb, no se ve nada de cobro.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const mock = require('./ntfymock.js')();
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x ? ' → ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); } };
  // YouTube simulado: el id sale del texto buscado; lo que dice «mix» dura 1 hora.
  const google = r => { const u = new URL(r.request().url()); const q = u.searchParams.get('q') || '';
    if(/search/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: { videoId: ('v_' + q.replace(/\W+/g, '') + 'xxxxxxxxxxx').slice(0, 11) }, snippet: { title: q, channelTitle: 'Art' } }] }) });
    const ids = (u.searchParams.get('id') || '').split(','); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: ids.map(id => ({ id, status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' }, contentDetails: { duration: /mix/i.test(id) ? 'PT1H2M' : 'PT3M20S' }, snippet: { title: id } })) }) }); };
  const PUENTE = () => ({ info: () => '{}', vozIniciar(){}, vozParar(){}, vozCancelar(){}, hablar(){}, callar(){}, guardarArchivo(){}, fondo: () => true, fondoActivar(){}, ajustesBateria(){}, notificar(){ return true; }, avisosEstado: () => '{"prendidos":true}' });
  try{ await prueba(); }catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs.join(' | '));
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); await b.close(); process.exit(mal ? 1 : 0);

  async function prueba(){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.route('**/*', async r => { if(await mock.handler(r)) return; const u = new URL(r.request().url());
      if(u.hostname === 'localhost') return r.continue();
      if(u.hostname === 'www.googleapis.com') return google(r);
      return r.abort(); });
    await ctx.addInitScript(P => {
      try{ const c = JSON.parse(localStorage.getItem('vito_yt') || '{}'); c.key = 'AIzaClaveDelNegocio00000000000000000'; localStorage.setItem('vito_yt', JSON.stringify(c)); }catch(e){}
      window.__dichos = [];
      window.VentoAndroid = Object.assign(eval('(' + P + ')')(), { parlantes: () => '[]', parlanteDecir: f => { window.__dichos.push(f); return true; }, parlanteEstado: () => JSON.stringify({ nombre: 'JBL', conectado: true, tipos: 'musica' }) });
      if(!sessionStorage.getItem('ini')){ sessionStorage.setItem('ini', 1); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vito_auto_play', JSON.stringify({ on: true })); }
      window.__yt = { calls: [] };
      window.YT = { Player: function(el, o){
        const me = this, ev = (o && o.events) || {}; me.st = -1; me.t = 0;
        const cambia = s => { me.st = s; setTimeout(() => ev.onStateChange && ev.onStateChange({ data: s, target: me }), 40); };
        me.loadVideoById = a => { window.__yt.calls.push({ el, a: 'load', v: typeof a === 'object' ? a.videoId : a }); cambia(1); };
        me.cueVideoById = v => { window.__yt.calls.push({ el, a: 'cue', v }); cambia(5); };
        me.stopVideo = () => { me.st = 5; }; me.playVideo = () => cambia(1); me.pauseVideo = () => cambia(2);
        me.mute = () => {}; me.unMute = () => {}; me.setVolume = () => {}; me.getVolume = () => 100; me.isMuted = () => false;
        me.getPlayerState = () => me.st; me.getCurrentTime = () => 10; me.getDuration = () => 200; me.getVideoData = () => ({}); me.destroy = () => {};
        setTimeout(() => ev.onReady && ev.onReady({ target: me }), 60);
      } };
    }, String(PUENTE));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(2000);
    await p.fill('#authBiz', 'Bar'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn'); await p.waitForTimeout(1500);
    await p.click('#onbSaltar').catch(() => {});
    await p.evaluate(() => {
      document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); for(let i = 1; i <= 6; i++) data.tables[i] = data.tables[i] || { items: [], people: [] }; saveData();
      document.querySelector('nav button[data-view="musica"]')?.click();
      // Lo que se le contesta a cada cliente (por el canal de estados)
      window.__resp = []; const f = window.fetch;
      window.fetch = (u, o) => { try{ if(/canal\.vento\.local\/.*e$/.test(String(u))){ const j = JSON.parse(o.body); if(j && j.t === 'estado') window.__resp.push(j); } }catch(e){} return f(u, o); };
    });
    const esperar = (fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms || 15000, polling: 300 }).then(() => true, () => false);
    const pedir = (mesa, s, rid) => p.evaluate(([m, x, r]) => window.vitoMod.agregarCancion ? window.vitoMod.agregarCancion(m, x, r) : null, [mesa, s, rid]);
    const resp = rid => p.evaluate(r => window.__resp.filter(x => x.id === r).map(x => x.e + ':' + (x.n || '')), rid);
    const tieneAgregar = await p.evaluate(() => !!(window.vitoMod && window.vitoMod.agregarCancion));
    chk('(la página expone agregarCancion para la prueba)', tieneAgregar);

    // ===== A0. Cobro apagado: gratis como siempre =====
    await pedir(6, 'Cancion que ya suena', 'c-r0-mesa6');
    await esperar(() => window.__yt.calls.some(c => c.el === 'ytPlayer' && c.a === 'load'));
    await pedir(1, 'Gratis uno', 'c-g1-mesa1');
    await p.waitForTimeout(300);
    const g = await p.evaluate(() => window.vitoMusica.cola().find(x => /Gratis uno/i.test(x.song)));
    chk('A0. Con el cobro apagado la canción entra sin pago y sin «por aprobar»', g && !g.pago && !g.revisar, g);

    // ===== A1. Encender el cobro: la carta lleva el precio =====
    const carta = await p.evaluate(async () => {
      window.__cartas = []; const f = window.fetch;
      window.fetch = (u, o) => { try{ const b = o && o.body; if(typeof b === 'string' && /"cl":/.test(b)) window.__cartas.push(b); }catch(e){} return f(u, o); };
      document.querySelectorAll('.settings-group').forEach(g => g.hidden = false);
      const t = document.getElementById('musicaCobroToggle'); t.checked = true; t.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 1500));
      return { cobro: data.musicaCobro, precios: !document.getElementById('musicaCobroPrecios').hidden, c: document.getElementById('musicaPrecioIn').value, p: document.getElementById('musicaPrecioPrimeraIn').value, cartas: window.__cartas.slice(-1)[0] || '' };
    });
    chk('A1. El interruptor enciende el cobro y muestra los precios (1.000 y 3.000 por defecto)', carta.cobro === true && carta.precios && carta.c === '1000' && carta.p === '3000', carta);
    chk('A1. La carta que ve el QR trae el precio (cb)', /"cb":\{"c":1000,"p":3000\}/.test(carta.cartas), carta.cartas.slice(0, 200));

    // ===== A2. Normal y de primera: quedan por confirmar pago, el valor lo pone el local =====
    await p.evaluate(() => { window.vitoMod.agregarCancion(1, 'Normal pagada', 'c-n1-mesa1', { pg: { pr: 0, m: 1 } }); window.vitoMod.agregarCancion(2, 'Primera pagada', 'c-p2-mesa2', { pg: { pr: 1, d: 'Para <b>Ana</b> con cariño' } }); });
    await p.waitForTimeout(500);
    const a2 = await p.evaluate(() => { const c = window.vitoMusica.cola(); return { n: c.find(x => /Normal pagada/.test(x.song)), pr: c.find(x => /Primera pagada/.test(x.song)) }; });
    chk('A2. La normal queda «por confirmar pago» por $1.000 (aunque el celular dijera otro valor) y sin video', a2.n && a2.n.revisar && a2.n.pago && a2.n.pago.m === 1000 && !a2.n.vid, a2.n);
    chk('A2. La de primera queda por $3.000 con la dedicatoria limpia', a2.pr && a2.pr.revisar && a2.pr.pago.m === 3000 && a2.pr.pago.pr === 1 && a2.pr.pago.d === 'Para b Ana /b con cariño', a2.pr && a2.pr.pago);
    chk('A2. Al cliente le dice cuánto pagar', (await resp('c-p2-mesa2')).some(x => /Esperando tu pago de \$3\.000/.test(x)), await resp('c-p2-mesa2'));
    await p.evaluate(() => window.vitoMod.renderMusica());
    const lista = await p.evaluate(() => document.getElementById('mzList').textContent);
    chk('A2. En Música se ve «💰 Por confirmar pago $3.000 · ⭐ de primera» y la dedicatoria', /Por confirmar pago \$3\.000 · ⭐ de primera/.test(lista) && /💌 Para b Ana/.test(lista), lista.slice(0, 400));

    // ===== A3. Con cobro, la misma canción de otra mesa no se une =====
    await p.evaluate(() => window.vitoMod.agregarCancion(3, 'Normal pagada', 'c-n3-mesa3', { pg: { pr: 0 } }));
    await p.waitForTimeout(300);
    const a3 = await p.evaluate(() => window.vitoMusica.cola().filter(x => /Normal pagada/.test(x.song) && x.status !== 'cancelled').length);
    chk('A3. Con cobro, cada mesa paga la suya: la misma canción de otra mesa no se une', a3 === 2, a3);

    // ===== A4. Apagar «Revisar» no suelta las que esperan pago =====
    await p.evaluate(() => { const t = document.getElementById('musicaRevisarToggle'); t.checked = true; t.dispatchEvent(new Event('change')); t.checked = false; t.dispatchEvent(new Event('change')); });
    await p.waitForTimeout(300);
    const a4 = await p.evaluate(() => window.vitoMusica.cola().filter(x => x.pago && x.revisar && !x.done).length);
    chk('A4. Apagar «Revisar las canciones del QR» no deja sonar las que esperan pago', a4 === 3, a4);

    // ===== A5. ✅ confirma el pago: la de primera pasa adelante =====
    await p.evaluate(() => { const c = window.vitoMusica.cola().find(x => /Primera pagada/.test(x.song)); window.vitoMod.mzAprobar(c.id); });
    await p.waitForTimeout(1500);
    const a5 = await p.evaluate(() => { const c = window.vitoMusica.cola(), x = c.find(y => /Primera pagada/.test(y.song)); const o = window.vitoMod.ordenJusto(c).filter(y => !y.revisar); return { x, primera: o[0] && o[0].song }; });
    chk('A5. Con ✅ el pago queda confirmado y la de primera va de primera en la cola', a5.x && !a5.x.revisar && a5.x.pago.ok > 0 && a5.x.primero > 0 && /Primera pagada/.test(a5.primera || ''), a5);

    // ===== A6. Apagar el cobro: las que esperaban pago entran gratis =====
    await p.evaluate(() => { const t = document.getElementById('musicaCobroToggle'); t.checked = false; t.dispatchEvent(new Event('change')); });
    await p.waitForTimeout(500);
    const a6 = await p.evaluate(() => ({ quedan: window.vitoMusica.cola().filter(x => x.revisar && !x.done).length, cb: data.musicaCobro }));
    chk('A6. Al apagar el cobro, las que esperaban el pago entran a la cola', a6.quedan === 0 && a6.cb === false, a6);
    await p.evaluate(() => window.vitoMod.agregarCancion(4, 'Otra gratis', 'c-o4-mesa4'));
    await p.waitForTimeout(300);
    chk('A6. …y las nuevas vuelven a ser gratis', await p.evaluate(() => { const x = window.vitoMusica.cola().find(y => /Otra gratis/.test(y.song)); return !!x && !x.pago && !x.revisar; }));
    await ctx.close();

    // ===== B. El QR del cliente =====
    const TOP = 'PRUEBAqrCOBRO1', URL0 = BASE + '/pedido.html?mesa=4&c=' + TOP + '&v=PRUEBAcuentaV1&nq=3001234567&nqn=Tienda%20Vito';
    const abrirQR = async (cb) => {
      const c2 = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, locale: 'es-CO' });
      const pub = [];
      await c2.route('**/*', r => { const u = r.request().url();
        if(/rpc\/canal_leer/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        if(/rpc\/canal_publicar/.test(u)){ try{ pub.push(JSON.parse(r.request().postData() || '{}')); }catch(e){} return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: String(pub.length), time: 1 }) }); }
        if(/vento-ia\/yt\/buscar/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
        if(/canal\.vento\.local/.test(u)){ try{ pub.push({ p_cuerpo: r.request().postData() || '' }); }catch(e){} return r.fulfill({ status: 200, body: '{}' }); }
        return new URL(u).hostname === 'localhost' ? r.continue() : r.abort(); });
      await c2.addInitScript(([t, cb]) => { localStorage.setItem('cat_' + t, JSON.stringify(Object.assign({ t: Date.now(), mz: 1, cl: 10, p: [['Aguila', 3400, 'Cervezas']] }, cb ? { cb } : {}))); }, [TOP, cb]);
      const q = await c2.newPage(); q.on('pageerror', e => errs.push('QR: ' + e.message));
      await q.goto(URL0, { waitUntil: 'load' }); await q.waitForTimeout(800); await q.click('#tc'); await q.waitForTimeout(300);
      return { c2, q, pub };
    };
    let { c2, q, pub } = await abrirQR({ c: 1000, p: 3000 });
    const b1 = await q.evaluate(() => ({ vis: !document.getElementById('cobroBox').hidden, txt: document.getElementById('cobroBox').textContent }));
    chk('B1. Con cobro, el QR muestra el precio, «de primera» y el Nequi', b1.vis && /\$\s?1\.000/.test(b1.txt) && /\$\s?3\.000/.test(b1.txt) && /3001234567/.test(b1.txt), b1);
    await q.check('#cobroPrimera'); await q.waitForTimeout(100);
    chk('B2. «De primera» abre la dedicatoria', await q.evaluate(() => !document.getElementById('cobroDed').hidden));
    await q.fill('#cobroDed', 'Para la mesa del fondo'); await q.fill('#s', 'Diomedes Diaz - Sin medir distancias');
    await q.click('#b'); await q.waitForTimeout(600);
    if(await q.evaluate(() => !!document.getElementById('s').value)){ await q.click('#b'); }   // (el primer toque puede mostrar las versiones)
    await q.waitForTimeout(1200);
    const env = pub.map(x => x.p_cuerpo || '').find(x => /"t":"cancion"/.test(x)) || '';
    let j = null; try{ j = JSON.parse(env); }catch(e){}
    chk('B3. La canción sale con pg (de primera y la dedicatoria)', j && j.pg && j.pg.pr === 1 && j.pg.d === 'Para la mesa del fondo', env.slice(0, 300));
    const m3 = await q.evaluate(() => document.getElementById('m').textContent);
    chk('B3. El aviso dice cuánto y a dónde transferir', /transfiere \$\s?3\.000 a Nequi 3001234567/.test(m3), m3);
    await c2.close();
    ({ c2, q, pub } = await abrirQR(null));
    chk('B4. Sin cobro en la carta, el QR no muestra nada de cobro', await q.evaluate(() => document.getElementById('cobroBox').hidden));
    await c2.close();
  }
})();
