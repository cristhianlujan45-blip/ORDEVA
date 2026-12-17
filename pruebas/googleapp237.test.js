// 🟢 2.0.37 · «Continuar con Google» dentro de la app de Android (Google no deja entrar dentro de la app).
//  1. En la app de Android, Google vuelve a «vento://abrir?nubegoogle=1&gs=…» (la app lo abre otra vez en ORDEVA).
//  2. En el navegador, vuelve a la misma página de ORDEVA (como antes) con su marca.
//  3. Al volver con la marca correcta, se abre la sesión de esa cuenta de Google (correo y nombre de Google).
//  4. Un enlace falso (marca que este equipo no pidió) NO abre ninguna sesión.
//  5. La marca es de un solo uso: repetir el mismo enlace no entra.
//  6. La dirección queda limpia (el permiso no queda a la vista).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';

(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
  // Supabase de mentiras: guarda lo que se le pidió (no sale nada a internet).
  const falso = (android) => {
    try{ localStorage.setItem('vento-hola', '0'); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento_nube_cfg', JSON.stringify({ url: 'https://prueba.supabase.co', key: 'sb_publishable_prueba' })); }catch(e){}
    const anota = (k, v) => { const l = JSON.parse(localStorage.getItem(k) || '[]'); l.push(v); localStorage.setItem(k, JSON.stringify(l)); };
    const auth = {
      signInWithOAuth: o => { anota('__oauth', o); return Promise.resolve({ data: {}, error: null }); },
      setSession: o => { anota('__set', o); return Promise.resolve({ data: { user: { email: 'dueno@gmail.com', user_metadata: { full_name: 'Ana Dueña' } }, session: {} }, error: null }); },
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe(){} } } }),
      signOut: () => Promise.resolve({ error: null })
    };
    const q = { select(){ return q; }, eq(){ return q; }, order(){ return q; }, limit(){ return q; }, maybeSingle(){ return Promise.resolve({ data: null, error: null }); }, then(r){ return Promise.resolve({ data: [], error: null }).then(r); } };
    window.supabase = { createClient: () => ({ auth, rpc: () => Promise.resolve({ data: [], error: null }), from: () => q, channel: () => ({ on(){ return this; }, subscribe(){ return this; } }), removeChannel(){} }) };
    if(android) window.VentoAndroid = { notificar: () => true };
  };
  const nuevo = async (android) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(falso, android);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(1500);
    return p;
  };
  const leer = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), k);
  try{
    // ---- App de Android ----
    let p = await nuevo(true);
    await p.evaluate(() => window.ventoNube.conGoogle());
    let o = (await leer(p, '__oauth')).pop() || {};
    const vuelta = (o.options || {}).redirectTo || '';
    chk('1. En la app de Android, Google vuelve a vento://abrir con su marca', /^vento:\/\/abrir\?nubegoogle=1&gs=[0-9a-f]{32}$/.test(vuelta), vuelta);
    chk('1. Pide elegir la cuenta de Google', o.provider === 'google' && o.options.queryParams && o.options.queryParams.prompt === 'select_account', o);
    const gs = vuelta.split('gs=')[1];

    // La app abre «vento://abrir?nubegoogle=1&gs=…#access_token=…» como la página de ORDEVA con eso mismo.
    const enlace = BASE + '/index.html?nubegoogle=1&gs=' + gs + '#access_token=AAA&refresh_token=BBB&token_type=bearer';
    await p.goto(enlace); await p.waitForTimeout(2500);
    let set = await leer(p, '__set');
    chk('3. Con la marca correcta se abre la sesión de Google', set.length === 1 && set[0].access_token === 'AAA' && set[0].refresh_token === 'BBB', set);
    chk('3. Queda el correo de Google en la cuenta', await p.evaluate(() => { try{ return JSON.stringify(localStorage).includes('dueno@gmail.com'); }catch(e){ return false; } }));
    chk('6. La dirección queda limpia (sin el permiso)', !/access_token|nubegoogle/.test(p.url()), p.url());

    // Repetir el mismo enlace: la marca ya se gastó
    await p.goto(enlace); await p.waitForTimeout(2000);
    set = await leer(p, '__set');
    chk('5. Repetir el mismo enlace no entra (marca de un solo uso)', set.length === 1, set.length);

    // Enlace falso: marca que este equipo no pidió
    await p.evaluate(() => window.ventoNube.conGoogle());
    await p.goto(BASE + '/index.html?nubegoogle=1&gs=' + 'f'.repeat(32) + '#access_token=MALO&refresh_token=X'); await p.waitForTimeout(2000);
    set = await leer(p, '__set');
    chk('4. Un enlace falso no abre ninguna sesión', !set.some(x => x.access_token === 'MALO'), set);
    await p.goto(BASE + '/index.html?nubegoogle=1#access_token=MALO2&refresh_token=X'); await p.waitForTimeout(2000);
    set = await leer(p, '__set');
    chk('4. Sin marca tampoco entra', !set.some(x => x.access_token === 'MALO2'), set);
    await p.context().close();

    // ---- Navegador ----
    p = await nuevo(false);
    await p.evaluate(() => window.ventoNube.conGoogle());
    o = (await leer(p, '__oauth')).pop() || {};
    const v2 = (o.options || {}).redirectTo || '';
    chk('2. En el navegador vuelve a la página de ORDEVA con su marca', v2.startsWith(BASE + '/?nubegoogle=1&gs=') && /gs=[0-9a-f]{32}$/.test(v2), v2);
    await p.context().close();

    chk('Sin errores de página', !errs.length, errs);
  }catch(e){ mal++; console.log('❌ Se cayó: ' + (e && e.stack || e)); }
  await b.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
