// 📦 2.0.34 · Copiar el negocio de una cuenta a otra desde ORDEVA Admin (admin.html).
//  1. En el detalle de una cuenta dueña aparece «📦 Copiar su negocio a otra cuenta».
//  2. Pide un correo; si está mal escrito, avisa y no llama al servidor.
//  3. Si la cuenta destino YA tiene negocio, avisa con su nombre y deja elegir (Reemplazar / Cancelar).
//  4. Cancelar no copia nada; Reemplazar (con confirmación) sí y muestra «✅ Listo».
//  5. A una cuenta sin negocio, copia directo sin preguntar.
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
  const traspasos = [];                 // lo que se mandó al servidor en cada «copiar»
  try{ await pruebas(); }catch(e){ mal++; console.log('❌ La prueba se cayó: ' + (e && e.stack || e)); }
  chk('Sin errores de página', !errs.length, errs);
  await b.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);

  async function pruebas(){
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const USUARIO = {
      id: 'u-1', email: 'dueno@bar.co', telefono: '', creado_en: new Date().toISOString(), confirmado: true, admin: false,
      negocios: [{ id: 'neg-1', nombre: 'Bar Las Palmas', rol: 'dueno', plan_efectivo: 'free', suscripcion: null }],
      equipos: 1, equipos_lista: [], perfil: {}, licencias: [], negocios_resumen: [],
    };
    await ctx.route('**/*', async r => {
      const req = r.request(), u = new URL(req.url());
      if(u.hostname === 'localhost' || u.hostname === '127.0.0.1') return r.continue();
      const m = /^\/functions\/v1\/vento-suscripciones\/admin\/(\w+)$/.exec(u.pathname);
      if(u.origin === SB && m){
        if(req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
        if(req.headers()['authorization'] !== 'Bearer TOK-ADMIN')
          return r.fulfill({ status: 401, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: false, error: 'sin_sesion', mensaje: 'Entra.' }) });
        let body = {}; try{ body = JSON.parse(req.postData() || '{}'); }catch(e){}
        const resp = (j) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(j) });
        switch(m[1]){
          case 'yo': return resp({ ok: true, admin: true, id: 'adm-1', email: 'admin@vento.co' });
          case 'resumen': return resp({ ok: true, resumen: { soporte_abiertos: 0, recientes: [], por_vencer: [], vencidos: [] } });
          case 'planes': return resp({ ok: true, planes: [{ id: 'free', name: 'Gratis' }, { id: 'pro', name: 'PRO' }], entitlements: [], config: {} });
          case 'usuarios': return resp({ ok: true, usuarios: [USUARIO] });
          case 'equipos': return resp({ ok: true, equipos: [] });
          case 'usuario': return resp({ ok: true, usuario: USUARIO });
          case 'usuario_traspasar': {
            traspasos.push(body);
            if(/^ocupado@/.test(String(body.email)) && !body.reemplazar)
              return resp({ ok: true, traspaso: { estado: 'destino_con_negocio', negocio_destino: { id: 'neg-9', nombre: 'Tienda Vieja' }, destino: { id: 'd-9', email: body.email } } });
            return resp({ ok: true, traspaso: { estado: 'copiado', reemplazo: !!body.reemplazar, negocio_destino: 'neg-x', destino: { id: 'd-9', email: body.email } } });
          }
          default: return resp({ ok: true });
        }
      }
      return r.abort();
    });
    await ctx.addInitScript(() => {
      const KEY = 'vento-admin-nube';
      const leer = () => { try{ return JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){ return null; } };
      window.supabase = { createClient: () => ({ auth: {
        signInWithPassword: async ({ email, password }) => { if(password !== 'clave123') return { data: {}, error: { message: 'Invalid login credentials' } };
          const ses = { access_token: 'TOK-ADMIN', user: { email } };
          try{ localStorage.setItem(KEY, JSON.stringify(ses)); }catch(e){} return { data: { session: ses, user: ses.user }, error: null }; },
        getSession: async () => ({ data: { session: leer() } }),
        signOut: async () => { try{ localStorage.removeItem(KEY); }catch(e){} return { error: null }; },
        onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; } } }) };
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('admin: ' + e.message));
    // El flujo usa confirm() al reemplazar: lo manejamos según queramos aceptar o no.
    let aceptarConfirm = true;
    p.on('dialog', d => aceptarConfirm ? d.accept() : d.dismiss());
    await p.goto(BASE + '/admin.html');

    // Entrar como administrador
    await p.waitForSelector('#lkCorreo', { timeout: 15000 });
    await p.fill('#lkCorreo', 'admin@vento.co'); await p.fill('#lkClave', 'clave123');
    await p.click('#lkGo');
    await p.waitForFunction(() => { const l = document.getElementById('lock'); return l && l.hidden; }, null, { timeout: 15000 });
    // Ir a la pestaña Usuarios y abrir la cuenta
    await p.click('[data-t="usuarios"]');
    await p.waitForSelector('[data-us="u-1"]', { timeout: 15000 });
    await p.click('[data-us="u-1"]');
    await p.waitForSelector('[data-ua="copiar"]', { timeout: 15000 });
    chk('1. Aparece «📦 Copiar su negocio a otra cuenta» en una cuenta dueña', true);

    // Abrir el formulario de copia
    await p.click('[data-ua="copiar"]');
    await p.waitForSelector('#cpEmail', { timeout: 10000 });
    chk('Abre el formulario con el nombre del negocio', /Bar Las Palmas/.test(await p.textContent('#usRes')));

    // 2. Correo mal escrito: no llama al servidor
    await p.fill('#cpEmail', 'no-es-correo');
    await p.click('#cpGo');
    await p.waitForSelector('#cpRes .bad-t', { timeout: 5000 });
    chk('2. Correo inválido avisa y NO llama al servidor', traspasos.length === 0, traspasos);

    // 3. Cuenta destino que ya tiene negocio → aviso con su nombre
    await p.fill('#cpEmail', 'ocupado@x.co');
    await p.click('#cpGo');
    await p.waitForSelector('#cpReemp', { timeout: 10000 });
    chk('3. Destino con negocio: avisa con el nombre del negocio que se pisaría', /Tienda Vieja/.test(await p.textContent('#cpRes')));
    chk('3. …y mandó reemplazar=false la primera vez', traspasos.length === 1 && traspasos[0].email === 'ocupado@x.co' && !traspasos[0].reemplazar, traspasos);

    // 4a. Cancelar no copia nada
    aceptarConfirm = false;                 // por si aparece confirm, no aceptar
    await p.click('#cpCancel');
    await p.waitForFunction(() => document.querySelector('#cpRes').innerHTML === '', null, { timeout: 5000 });
    chk('4a. Cancelar cierra el aviso sin copiar', traspasos.length === 1);

    // 4b. Reemplazar de todos modos (con confirmación aceptada)
    await p.fill('#cpEmail', 'ocupado@x.co');
    await p.click('#cpGo');
    await p.waitForSelector('#cpReemp', { timeout: 10000 });
    aceptarConfirm = true;
    await p.click('#cpReemp');
    await p.waitForSelector('#cpRes .ok-t', { timeout: 10000 });
    const ult = traspasos[traspasos.length - 1];
    chk('4b. Reemplazar confirma y manda reemplazar=true', ult.email === 'ocupado@x.co' && ult.reemplazar === true, ult);
    chk('4b. …y muestra «✅ Listo»', /Listo/.test(await p.textContent('#cpRes')));

    // 5. Cuenta sin negocio: copia directa sin preguntar
    await p.fill('#cpEmail', 'nueva@tienda.co');
    await p.click('#cpGo');
    await p.waitForSelector('#cpRes .ok-t', { timeout: 10000 });
    const ult2 = traspasos[traspasos.length - 1];
    chk('5. A cuenta sin negocio copia directo (sin aviso de reemplazo)', ult2.email === 'nueva@tienda.co' && !ult2.reemplazar && /Listo/.test(await p.textContent('#cpRes')), ult2);

    await ctx.close();
  }
})();
