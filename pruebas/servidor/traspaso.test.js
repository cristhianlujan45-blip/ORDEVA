// Pruebas del SERVIDOR para COPIAR un negocio de una cuenta a otra desde ORDEVA Admin.
//   Edge Function vento-suscripciones  (ruta /admin/usuario_traspasar)  +  RPC srv_admin_traspasar
//   Migración: supabase/migrations/20261210000000_traspasar_negocio.sql
// Corre solo:   node pruebas/servidor/traspaso.test.js
// Crea su propia base desechable (pruebas/servidor/supabase-local.js) y la borra al terminar.
'use strict';
const { iniciar } = require('./supabase-local');

let ok = 0, mal = 0;
const chk = (n, c, x) => {
  if (c) { ok++; console.log('✅ ' + n); }
  else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 500) : '')); }
};
if (!process.env.VENTO_LOGS) for (const k of ['log', 'warn', 'error']) {
  const orig = console[k].bind(console);
  console[k] = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('{"t":"')) return; orig(...a); };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// jsonb guarda las llaves en su propio orden, así que comparamos por contenido (ordenando llaves), no por el texto crudo.
const canon = (x) => Array.isArray(x) ? x.map(canon)
  : (x && typeof x === 'object') ? Object.keys(x).sort().reduce((o, k) => (o[k] = canon(x[k]), o), {}) : x;
const igual = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

async function pruebas(sb) {
  const F = sb.url + '/functions/v1/vento-suscripciones';
  const cab = (tok) => ({ apikey: sb.anonKey, 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) });
  async function api(ruta, cuerpo, tok) {
    const r = await fetch(F + ruta, { method: cuerpo === undefined ? 'GET' : 'POST', headers: cab(tok), body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    return { st: r.status, j: await r.json().catch(() => ({})) };
  }
  async function rest(metodo, ruta, tok, cuerpo) {
    const r = await fetch(sb.url + '/rest/v1/' + ruta, { method: metodo, headers: cab(tok || sb.anonKey), body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    return { st: r.status, j: await r.json().catch(() => null) };
  }
  const rpc = (fn, args, tok) => rest('POST', 'rpc/' + fn, tok, args || {});
  const uno = async (q, p) => (await sb.sql(q, p))[0];
  // Lee los datos (y la versión) del negocio del dueño de una cuenta.
  const negocioDe = async (usuarioId) => uno(
    `select n.id, n.nombre, d.datos, d.version from miembros m
       join negocios n on n.id = m.negocio_id
       left join datos_negocio d on d.negocio_id = n.id
      where m.usuario_id = $1 and m.rol = 'dueno' order by n.creado_en limit 1`, [usuarioId]);

  // =========================== Cuentas y negocio de origen ===========================
  const jefe = await sb.usuario('jefe@vento.co');                 // administrador de ORDEVA (VENTO_ADMIN_EMAILS)
  const origen = await sb.usuario('origen@bar.co');               // dueño del negocio que vamos a copiar
  const datosOrigen = {
    products: [{ id: 'p1', name: 'Águila', price: 3300, stock: 20 }, { id: 'p2', name: 'Poker', price: 3300 }],
    history: [{ id: 1, total: 6600 }, { id: 2, total: 3300 }],
    fiados: [{ id: 'f1', nombre: 'Camila', saldo: 12000 }],
    contab: [{ id: 'g1', tipo: 'gasto', monto: 5000 }],
  };
  const negOrigen = (await rpc('crear_negocio', { p_nombre: 'Bar Las Palmas', p_datos: datosOrigen, p_nombre_usuario: 'Carlos' }, origen.token)).j;
  chk('Negocio de origen creado (con productos, historial y fiados)', UUID.test(negOrigen), negOrigen);

  let r = await api('/admin/yo', {}, jefe.token);
  chk('El administrador de ORDEVA entra', r.st === 200 && r.j.admin === true, r.j);

  // =========================== 1) Copiar a una cuenta SIN negocio ===========================
  const vacia = await sb.usuario('vacia@tienda.co');              // cuenta nueva, todavía sin negocio
  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'VACIA@tienda.co' }, jefe.token);
  chk('Copiar a cuenta sin negocio → estado "copiado", reemplazo falso', r.st === 200 && r.j.traspaso && r.j.traspaso.estado === 'copiado' && r.j.traspaso.reemplazo === false, r.j);

  const negVacia = await negocioDe(vacia.id);
  chk('…a la cuenta destino se le creó un negocio nuevo (dueña)', negVacia && UUID.test(negVacia.id) && negVacia.id !== negOrigen, negVacia);
  chk('…con los mismos datos del origen (productos, historial, fiados) y versión 1', negVacia &&
    igual(negVacia.datos, datosOrigen) && Number(negVacia.version) === 1, negVacia && { v: negVacia.version });

  const negOrigenTras1 = await negocioDe(origen.id);
  chk('…el negocio de ORIGEN NO se tocó (sigue igual, misma versión)', negOrigenTras1 && negOrigenTras1.id === negOrigen &&
    igual(negOrigenTras1.datos, datosOrigen), negOrigenTras1);
  chk('…quedó registrado en auditoría (negocio_copiado)',
    Number((await uno('select count(*) n from auditoria where negocio_id = $1 and accion = $2', [negVacia && negVacia.id, 'negocio_copiado'])).n) === 1);

  // =========================== 2) Esa misma cuenta ya es dueña de ESE negocio ===========================
  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'origen@bar.co' }, jefe.token);
  chk('Copiar el negocio a su propio dueño → 409 "mismo_dueno"', r.st === 409 && r.j.error === 'mismo_dueno', r.j);

  // =========================== 3) Cuenta destino que YA tiene otro negocio ===========================
  const lleno = await sb.usuario('lleno@x.co');
  const datosLleno = { products: [{ id: 'x1', name: 'Gaseosa', price: 2000 }], history: [{ id: 9 }] };
  const negLleno = (await rpc('crear_negocio', { p_nombre: 'Tienda Don Pepe', p_datos: datosLleno }, lleno.token)).j;

  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'lleno@x.co' }, jefe.token);
  chk('Destino con negocio y sin confirmar → avisa "destino_con_negocio" con el nombre del negocio que se pisaría', r.st === 200 &&
    r.j.traspaso && r.j.traspaso.estado === 'destino_con_negocio' && r.j.traspaso.negocio_destino && r.j.traspaso.negocio_destino.nombre === 'Tienda Don Pepe', r.j);

  let aun = await negocioDe(lleno.id);
  chk('…sin confirmar NO se pisó nada (el destino conserva su negocio)', aun && aun.id === negLleno && igual(aun.datos, datosLleno), aun);

  // Confirmando (reemplazar = true): se sobrescribe lo que tenía el destino (guardando un respaldo antes).
  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'lleno@x.co', reemplazar: true }, jefe.token);
  chk('Confirmando reemplazo → estado "copiado", reemplazo verdadero', r.st === 200 && r.j.traspaso && r.j.traspaso.estado === 'copiado' && r.j.traspaso.reemplazo === true, r.j);

  aun = await negocioDe(lleno.id);
  chk('…ahora el negocio del destino tiene los datos del origen y subió de versión', aun && aun.id === negLleno &&
    igual(aun.datos, datosOrigen) && Number(aun.version) >= 2, aun && { v: aun && aun.version });
  chk('…se guardó respaldo de lo que el destino tenía antes de pisarlo',
    Number((await uno("select count(*) n from respaldos r where r.negocio_id = $1 and r.datos->'products'->0->>'name' = 'Gaseosa'", [negLleno])).n) >= 1);

  // =========================== 4) Correos / negocios que no existen ===========================
  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'noexiste@nadie.co' }, jefe.token);
  chk('Correo de destino que no existe → 404 "destino_no_existe"', r.st === 404 && r.j.error === 'destino_no_existe', r.j);

  r = await api('/admin/usuario_traspasar', { negocio: '00000000-0000-0000-0000-000000000000', email: 'vacia@tienda.co' }, jefe.token);
  chk('Negocio de origen que no existe → 404 "no_existe"', r.st === 404 && r.j.error === 'no_existe', r.j);

  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'no-es-correo' }, jefe.token);
  chk('Correo mal escrito → 400 "correo_invalido"', r.st === 400 && r.j.error === 'correo_invalido', r.j);

  // =========================== 5) Solo el administrador puede copiar ===========================
  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'vacia@tienda.co' }, origen.token);
  chk('Una cuenta normal NO puede copiar negocios (403 "no_admin")', r.st === 403 && r.j.error === 'no_admin', r.j);

  r = await api('/admin/usuario_traspasar', { negocio: negOrigen, email: 'vacia@tienda.co' });
  chk('Sin sesión tampoco', r.st === 401 || r.st === 403, r);

  // =========================== 6) El origen sigue intacto tras todo ===========================
  const finOrigen = await negocioDe(origen.id);
  chk('Al final, el negocio de ORIGEN sigue intacto (es una COPIA, no un traspaso)', finOrigen && finOrigen.id === negOrigen &&
    igual(finOrigen.datos, datosOrigen) && Number(finOrigen.version) === Number(negOrigenTras1.version), finOrigen);
}

(async () => {
  let sb = null;
  try {
    sb = await iniciar({ env: { VENTO_ADMIN_EMAILS: 'jefe@vento.co' } });
    console.log('ℹ️ Base de prueba ' + sb.base + ' (' + sb.migraciones.length + ' archivos SQL aplicados)');
    await pruebas(sb);
  } catch (e) {
    mal++; console.log('❌ Error inesperado → ' + (e && e.stack || e));
  } finally {
    if (sb) await sb.cerrar().catch(() => {});
  }
  console.log('RESULTADO', ok, 'bien', mal, 'mal');
  process.exit(mal ? 1 : 0);
})();
