// 🔐 2.0.38 · «El servidor se cae mucho»: ORDEVA sacaba de la sesión sin que la nube la hubiera cerrado.
//  1. Se abre con el permiso vencido y el internet fallando (computador recién prendido): NO saca a nadie; al volver el
//     internet sigue sincronizando sola.
//  2. «Cerrar sesión» en un equipo cierra SOLO ese equipo (antes la librería cerraba la cuenta en todos).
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
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 500) : '')); } };
  const sb = await iniciar(); const b = await chromium.launch();
  const esperar = (p, fn, ms) => p.waitForFunction(fn, null, { timeout: ms || 15000, polling: 250 }).then(() => true, () => false);
  try{
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route('**/*', rt => { const u = new URL(rt.request().url()); return (u.hostname === 'localhost' || u.hostname === '127.0.0.1') ? rt.continue() : rt.abort(); });
    await enrutar(ctx, sb);
    let sinInternet = false; const intentos = [];
    await ctx.route(/supabase\.co\//, rt => { if(sinInternet){ if(/\/token/.test(rt.request().url())) intentos.push(1); return rt.abort('internetdisconnected'); } return rt.fallback(); });
    await ctx.addInitScript(() => { try{ localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-hola', '0'); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    const salidas = []; p.on('request', r => { if(/\/auth\/v1\/logout/.test(r.url())) salidas.push(new URL(r.url()).searchParams.get('scope')); });
    await p.goto(BASE + '/index.html');
    await p.waitForSelector('#authOverlay:not([hidden])', { timeout: 15000 });
    await p.fill('#authBiz', 'Bar Firme'); await p.fill('#authUser', 'dueno@prueba.co'); await p.fill('#authPass', 'clave-dueno-1'); await p.click('#authBtn');
    chk('(preparación) entra y su negocio queda en la nube', await esperar(p, () => document.getElementById('authOverlay').hidden && !!window.ventoNube.negocio(), 25000));
    await p.waitForTimeout(2500);

    // El permiso de una hora venció mientras el equipo estaba apagado; la llave para renovarlo SÍ sirve.
    await p.evaluate(() => { const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) - 600; localStorage.setItem(k, JSON.stringify(s)); });
    sinInternet = true;
    await p.reload(); 
    const saco = await esperar(p, () => { const a = document.getElementById('authOverlay'); return a && !a.hidden && /venció/.test(a.innerText); }, 75000);   // la librería insiste ~30 s dos veces antes de rendirse
    chk('1. Al abrir sin internet y con el permiso vencido NO saca de la sesión', !saco && intentos.length > 0, { saco, intentos: intentos.length });
    chk('1. … sigue adentro con sus datos', await p.evaluate(() => document.getElementById('authOverlay').hidden && data.businessName === 'Bar Firme'));
    chk('1. … la contraseña de este equipo no se borra', await p.evaluate(async () => authClaveOk(authUsers().find(u => u.user === 'dueno@prueba.co'), 'clave-dueno-1')));
    sinInternet = false;
    if(!saco){
      await p.evaluate(() => { window.dispatchEvent(new Event('online')); data.products.push({ id: 'vuelve', name: 'Producto al volver', price: 1000, stock: 1 }); return saveData(); });
      let llego = false; for(let i = 0; i < 10 && !llego; i++){ const r = await sb.sql("select count(*)::int n from datos_negocio where datos::text like '%Producto al volver%'"); llego = (r.rows || r)[0].n > 0; if(!llego) await p.waitForTimeout(1000); }
      chk('1. Al volver el internet sigue sincronizando sola en menos de 10 s, sin pedir la contraseña', llego && await p.evaluate(() => document.getElementById('authOverlay').hidden));
    }
    // 2. Cerrar sesión
    await p.evaluate(() => window.ventoNube.salir()); for(let i = 0; i < 40 && !salidas.length; i++) await p.waitForTimeout(250);
    chk('2. «Cerrar sesión» cierra solo este equipo', salidas.length === 1 && salidas[0] === 'local', salidas);
  }catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs);
  await b.close().catch(() => {}); await sb.cerrar().catch(() => {});
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
