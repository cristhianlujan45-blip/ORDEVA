// 👆 2.0.33 · Entrar al PANEL de administrador (admin.html) con la huella del equipo (WebAuthn, lector de prueba de Chromium).
//  1. Al entrar con la contraseña, ofrece «👆 Activar» y se activa (sin guardar la contraseña).
//  2. Al recargar (la sesión sigue viva), NO entra solo: muestra el candado con «👆 Entrar con huella» y entra con ella.
//  3. Si el equipo NO verifica a la persona (huella que no es), no entra.
//  4. El candado 🔒 bloquea conservando la sesión; con la huella se vuelve a entrar.
//  5. «Entrar con otra cuenta» cierra la sesión de verdad (y pide la contraseña, sin botón de huella).
//  6. En «⚙️ Configurar la app» se puede Quitar; al recargar ya no pide la huella (entra solo).
//  7. En ningún momento se guarda la contraseña.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs'), path = require('path');

(async () => {
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : '')); } };
  const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
  const SB = (/url:\s*'([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'nube', 'config.js'), 'utf8')) || [])[1];
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const b = await chromium.launch();
  try{ await pruebas(); }catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs);
  await b.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);

  async function pruebas(){
    const esperar = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms || 8000, polling: 120 }).then(() => true, () => false);
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    // El servidor de ORDEVA (Edge Function): la cuenta admin@… es administradora; lo demás, 200 vacío para no bloquear.
    await ctx.route('**/*', r => {
      const req = r.request(), u = new URL(req.url());
      if(u.hostname === 'localhost' || u.hostname === '127.0.0.1') return r.continue();
      const m = /^\/functions\/v1\/vento-suscripciones\/admin\/(\w+)$/.exec(u.pathname);
      if(u.origin === SB && m){
        if(req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
        const auth = req.headers()['authorization'];
        if(auth !== 'Bearer TOK-ADMIN') return r.fulfill({ status: 401, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: false, error: 'sin_sesion', mensaje: 'Entra.' }) });
        const j = m[1] === 'yo' ? { ok: true, admin: true, id: 'adm-1', email: 'admin@vento.co' }
          : m[1] === 'resumen' ? { ok: true, resumen: { soporte_abiertos: 0, recientes: [], por_vencer: [], vencidos: [] } }
          : { ok: true };
        return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(j) });
      }
      return r.abort();
    });
    // supabase-js FALSO: guarda la sesión en localStorage (como persistSession de verdad) para que aguante al recargar.
    await ctx.addInitScript(() => {
      const KEY = 'vento-admin-nube';
      const leer = () => { try{ return JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){ return null; } };
      window.supabase = { createClient: (url, key, opts) => { window.__sb = { url, key, opts }; return { auth: {
        signInWithPassword: async ({ email, password }) => { if(password !== 'clave123') return { data: {}, error: { message: 'Invalid login credentials' } };
          const ses = { access_token: /^admin@/.test(email) ? 'TOK-ADMIN' : 'TOK-OTRO', user: { email } };
          try{ localStorage.setItem(KEY, JSON.stringify(ses)); }catch(e){} return { data: { session: ses, user: ses.user }, error: null }; },
        getSession: async () => ({ data: { session: leer() } }),
        signOut: async o => { window.__signOut = o || {}; try{ localStorage.removeItem(KEY); }catch(e){} return { error: null }; },
        onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; } } }; } };
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('admin: ' + e.message));
    const dlg = { v: true }; p.on('dialog', d => dlg.v ? d.accept() : d.dismiss());
    await p.goto(BASE + '/admin.html');

    // Lector de huella de prueba (WebAuthn)
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

    // ---- Entrar con contraseña ----
    await esperar(p, () => !document.getElementById('lock').hidden, null, 10000);
    chk('Al abrir pide el correo y la contraseña (sin botón de huella)', await p.evaluate(() => !document.getElementById('lock').hidden && document.getElementById('lkHuellaBox').hidden));
    await p.fill('#lkCorreo', 'admin@vento.co'); await p.fill('#lkClave', 'clave123'); await p.click('#lkGo');
    chk('Entra al panel con la contraseña', await esperar(p, () => document.getElementById('lock').hidden, null, 10000));

    // 1. Ofrece activar la huella (banner con botón)
    chk('1. Ofrece «👆 Activar» la huella', await esperar(p, () => !!document.getElementById('hOfrecerSi')));
    await p.click('#hOfrecerSi');
    chk('1. Se activa para admin@vento.co en este equipo', await esperar(p, () => window.ventoAdminHuella.activa('admin@vento.co')));
    chk('1. NO guarda la contraseña con la huella', await p.evaluate(() => !/clave123/.test(localStorage.getItem('vento-admin-huella') || '')));

    // 2. Recargar: no entra solo, pide la huella y entra con ella
    await p.reload();
    chk('2. Al recargar muestra el candado con «👆 Entrar con huella» (no entra solo)', await esperar(p, () => { const lk = document.getElementById('lock'), bx = document.getElementById('lkHuellaBox'); return lk && !lk.hidden && bx && !bx.hidden && !document.getElementById('lkHuella').hidden; }));
    chk('2. El panel NO se ve todavía (está tras el candado)', await p.evaluate(() => !document.getElementById('lock').hidden));
    await p.click('#lkHuella');
    chk('2. Con la huella entra, sin escribir la contraseña', await esperar(p, () => document.getElementById('lock').hidden, null, 10000));

    // 3. Huella que no es: no entra
    await p.reload();
    await esperar(p, () => { const bx = document.getElementById('lkHuellaBox'); return bx && !bx.hidden; });
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
    await p.click('#lkHuella'); await p.waitForTimeout(1500);
    chk('3. Si el equipo no verifica la huella, NO entra', await p.evaluate(() => !document.getElementById('lock').hidden));
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
    await p.click('#lkHuella');
    chk('3. Con la huella correcta sí entra', await esperar(p, () => document.getElementById('lock').hidden, null, 10000));

    // 4. El candado 🔒 bloquea conservando la sesión
    await p.click('#salir');
    chk('4. 🔒 bloquea: aparece «👆 Entrar con huella» (la sesión sigue)', await esperar(p, () => { const bx = document.getElementById('lkHuellaBox'); return !document.getElementById('lock').hidden && bx && !bx.hidden; }));
    chk('4. Bloquear NO cerró la sesión', await p.evaluate(() => !!localStorage.getItem('vento-admin-nube') && !window.__signOut));
    await p.click('#lkHuella');
    chk('4. Con la huella se vuelve a entrar', await esperar(p, () => document.getElementById('lock').hidden, null, 10000));

    // 5. «Entrar con otra cuenta» cierra la sesión de verdad
    await p.click('#salir'); await esperar(p, () => !document.getElementById('lkOtra').hidden);
    await p.click('#lkOtra');
    chk('5. «Entrar con otra cuenta» cierra la sesión (scope local) y pide la contraseña', await esperar(p, () => !document.getElementById('lock').hidden && document.getElementById('lkHuellaBox').hidden) && await p.evaluate(() => window.__signOut && window.__signOut.scope === 'local' && !localStorage.getItem('vento-admin-nube')));

    // 6. Entrar otra vez, Quitar desde Configurar, recargar → entra solo
    await p.fill('#lkCorreo', 'admin@vento.co'); await p.fill('#lkClave', 'clave123'); await p.click('#lkGo');
    await esperar(p, () => document.getElementById('lock').hidden, null, 10000);
    const bn = await esperar(p, () => !!document.getElementById('hOfrecerSi'), null, 4000); if(bn) await p.evaluate(() => { const b = document.getElementById('hOfrecerBanner'); if(b) b.remove(); });
    await p.click('#tabs [data-t="app"]');
    chk('6. En «⚙️ Configurar la app» dice que la huella está activada', await esperar(p, () => /Activada/.test(document.getElementById('cfgHuellaTxt').textContent) && document.getElementById('cfgHuellaBtn').textContent === 'Quitar'));
    dlg.v = true; // aceptar el «¿Quitar?»
    await p.click('#cfgHuellaBtn');
    chk('6. «Quitar» apaga la huella en este equipo', await esperar(p, () => !window.ventoAdminHuella.activa('admin@vento.co')));
    await p.reload();
    chk('6. Al recargar ya NO pide la huella: entra solo', await esperar(p, () => document.getElementById('lock').hidden, null, 10000));

    // 7. Nunca se guardó la contraseña en ningún lado conocido
    chk('7. La contraseña no quedó guardada en la huella', await p.evaluate(() => !/clave123/.test((localStorage.getItem('vento-admin-huella') || '') + (localStorage.getItem('vento-admin-nube') || ''))));

    await ctx.close();
  }
})();
