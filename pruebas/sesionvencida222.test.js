// 2.0.22 · «Estoy abriendo ORDEVA y se queda bloqueada» (computador, 04/12 1:11 p. m.): la nube rechazó renovar la sesión
// (/auth/v1/token → 400) y desde ahí todo salía «sin permiso» (401). Se simula: sesión guardada con el acceso vencido y una
// llave de renovación que la nube ya no acepta. ORDEVA debe abrir igual (con lo guardado en el equipo), seguir respondiendo
// y pedir entrar otra vez, sin quedarse trabada ni insistir sin fin a la nube.
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const { spawnSync } = require('child_process');
function hayPostgres(){ if(process.env.VENTO_PG_URL || fs.existsSync('/usr/lib/postgresql')) return true; return spawnSync('bash', ['-c', 'command -v psql || command -v pg_ctl'], { stdio: 'ignore' }).status === 0; }
if(!process.env.VENTO_LOGS) for(const k of ['log', 'warn', 'error']){ const orig = console[k].bind(console); console[k] = (...a) => { if(typeof a[0] === 'string' && a[0].startsWith('{"t":"')) return; orig(...a); }; }

(async () => {
  if(!hayPostgres()){ console.log('RESULTADO 0 bien 0 mal (sin PostgreSQL: se omitió)'); process.exit(0); }
  const { iniciar, enrutar } = require('./servidor/supabase-local');
  const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
  let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700) : '')); } };
  const sb = await iniciar(); const b = await chromium.launch();
  try{ await pruebas(); } catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs.join(' | '));
  await b.close().catch(() => {}); await sb.cerrar().catch(() => {});
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);

  async function pruebas(){
    const esperar = (p, fn, arg, ms) => p.waitForFunction(([f, a]) => { try{ return (0, eval)('(' + f + ')')(a); }catch(e){ return false; } }, [String(fn), arg], { timeout: ms || 15000, polling: 250 }).then(() => true, () => false);
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route('**/*', rt => { const u = new URL(rt.request().url()); return (u.hostname === 'localhost' || u.hostname === '127.0.0.1') ? rt.continue() : rt.abort(); });
    await enrutar(ctx, sb);
    await ctx.addInitScript(() => { try{ localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-hola', '0'); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html');
    await p.waitForSelector('#authOverlay:not([hidden])', { timeout: 15000 });
    await p.fill('#authBiz', 'Bar Sesión'); await p.fill('#authUser', 'dueno@prueba.co'); await p.fill('#authPass', 'clave-dueno-1'); await p.click('#authBtn');
    chk('Entra y su negocio queda en la nube', await esperar(p, () => document.getElementById('authOverlay').hidden && !!window.ventoNube.negocio(), null, 25000));
    await p.evaluate(async () => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); data.products = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, name: 'Cerveza ' + i, price: 5000, stock: 9 })); await saveData(); });
    await p.waitForTimeout(3000);

    // La sesión guardada queda vencida y con una llave de renovación que la nube ya no acepta.
    const vieja = sb.firmarJwt({ sub: '00000000-0000-0000-0000-000000000000', role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) - 600 });
    const tocada = await p.evaluate(tok => {
      const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); if(!k) return null;
      const s = JSON.parse(localStorage.getItem(k)); const sess = s.currentSession || s;
      sess.refresh_token = 'llave-que-ya-no-sirve'; sess.expires_at = Math.floor(Date.now() / 1000) - 600; sess.access_token = tok;
      localStorage.setItem(k, JSON.stringify(s)); return k;
    }, vieja);
    chk('(preparación) la sesión guardada quedó vencida', !!tocada, tocada);

    let pedidos = 0, rechazos = 0; const rutas = {}; p.on('response', r => { if(/supabase\.co/.test(r.url())){ pedidos++; if(r.status() === 401 || (/\/auth\/v1\/token/.test(r.url()) && r.status() >= 400)){ rechazos++; const k = new URL(r.url()).pathname + ' ' + r.status(); rutas[k] = (rutas[k] || 0) + 1; } } });
    const t0 = Date.now();
    await p.reload();
    chk('Al abrir con la sesión rechazada: vuelve a la entrada en menos de 15 s (no se queda adentro sin permiso)', await esperar(p, () => document.getElementById('authOverlay') && !document.getElementById('authOverlay').hidden, null, 15000), Date.now() - t0);
    const av = await p.evaluate(() => document.getElementById('authOverlay').innerText);
    chk('… con el aviso «la sesión venció… tu contraseña es la misma: entra otra vez»', /sesión de dueno@prueba\.co en este equipo venció/.test(av) && /entra otra vez/.test(av), av.slice(0, 400));
    const rechazosAlVolver = rechazos;
    const lentos = [];
    for(let i = 0; i < 6; i++){ const t = Date.now(); try{ await p.evaluate(() => 1, null); }catch(e){} const d = Date.now() - t; if(d > 1500) lentos.push(d); await p.waitForTimeout(2000); }
    chk('La página sigue respondiendo (sin trabas de más de 1,5 s)', !lentos.length, lentos);
    const r1 = rechazos; await p.waitForTimeout(20000);
    chk('Ya en la entrada, no le sigue preguntando a la nube sin sesión (ningún rechazo en 20 s)', rechazos - r1 === 0, { alAbrir: rechazosAlVolver, antes: r1, despues: rechazos, rutas });
    // Entra otra vez con su misma contraseña: sus datos siguen y la nube vuelve a sincronizar.
    if(await p.$('#authUser')){ try{ await p.fill('#authUser', 'dueno@prueba.co'); }catch(e){} }
    await p.fill('#authPass', 'clave-dueno-1'); await p.click('#authBtn');
    chk('Entra otra vez con la misma contraseña', await esperar(p, () => document.getElementById('authOverlay').hidden && !!window.ventoNube.negocio(), null, 25000));
    chk('Sus 30 productos siguen ahí', await esperar(p, () => typeof data !== 'undefined' && data.products.length === 30, null, 10000), await p.evaluate(() => data.products.length));
    await p.evaluate(async () => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); data.products.push({ id: 'nuevo', name: 'Producto después de entrar', price: 1000, stock: 1 }); await saveData(); });
    chk('Y la nube vuelve a recibir los cambios', await (async () => { for(let i = 0; i < 40; i++){ const r = await sb.sql("select d.datos from datos_negocio d join miembros m on m.negocio_id = d.negocio_id join auth.users u on u.id = m.usuario_id where u.email = 'dueno@prueba.co'"); if(r[0] && (r[0].datos.products || []).some(x => x.id === 'nuevo')) return true; await new Promise(z => setTimeout(z, 500)); } return false; })());
    // Sin ninguna sesión guardada (se borró, o era de antes de la mudanza de la nube): también pide entrar otra vez.
    await p.evaluate(() => Object.keys(localStorage).filter(k => /^sb-.*-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k)));
    await p.reload();
    chk('Sin sesión guardada: vuelve a la entrada con el aviso «entra otra vez»', await esperar(p, () => { const a = document.getElementById('authOverlay'); return a && !a.hidden && /venció/.test(a.innerText); }, null, 15000));
    await p.waitForTimeout(2500);
    { const n0 = await p.evaluate(() => performance.timeOrigin); await p.waitForTimeout(4000); chk('… la entrada se queda quieta (no recarga en bucle)', (await p.evaluate(() => performance.timeOrigin)) === n0); }
    if(await p.$('#authUser')){ try{ await p.fill('#authUser', 'dueno@prueba.co'); }catch(e){} }
    await p.fill('#authPass', 'clave-dueno-1'); await p.click('#authBtn');
    chk('… entra otra vez y sus datos siguen (31 productos)', await esperar(p, () => document.getElementById('authOverlay').hidden && typeof data !== 'undefined' && data.products.length === 31, null, 25000));
    // Salir a propósito («Cerrar sesión») NO muestra el aviso de sesión vencida.
    await p.evaluate(() => window.ventoNube.salir());
    await p.reload();
    await p.waitForTimeout(3000);
    const av2 = await p.evaluate(() => { const a = document.getElementById('authOverlay'); return a && !a.hidden ? a.innerText : ''; });
    chk('Cerrar sesión a propósito no dice «la sesión venció»', !/venció/.test(av2), av2.slice(0, 300));
  }
})();
