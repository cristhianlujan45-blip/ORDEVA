/* ORDEVA · app/31-quitar-seguro.js — 2.0.8 · Seguridad al quitar productos de una cuenta (mesa, habitación, silla…).
   Diseño: docs/superpowers/specs/2026-12-02-seguridad-quitar-productos-design.md
   • Lo que ESTE usuario agregó hace menos de 2 minutos se quita sin preguntar (corregir un error al momento).
   • Lo demás: el dueño / administrador confirma; el equipo (cajero, empleado, mesero) elige el motivo y el dueño escribe
     su CLAVE DE AUTORIZACIÓN (la misma de Ajustes → Negocio → «👥 Permisos del equipo»). Sin clave puesta, no se puede.
   • Después de autorizar, 60 s sin volver a pedirla en esa misma cuenta.
   • «Se dañó o se regó» no vuelve al inventario. Todo queda en la auditoría y en «🗑️ Productos quitados hoy» (jefe).
   Los caminos que quitan (el «−», el ✕ de la cuenta y de la persona, la voz) llaman pedir() antes y hecho() después. */
(function(){
  'use strict';
  const MARGEN_MS = 120000, VENTANA_MS = 60000;
  const MOTIVOS = [['equivoco', 'Se equivocó al pedir'], ['devuelto', 'El cliente no lo quiso / lo devolvió'], ['danado', 'Se dañó o se regó'], ['otro', 'Otro']];
  const e = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yo = () => { try{ return (typeof authUser !== 'undefined' && authUser) || ''; }catch(x){ return ''; } };
  const jefe = () => { try{ return !window.ventoRoles || window.ventoRoles.esJefe(); }catch(x){ return true; } };
  const hayClave = () => { try{ const c = window.ventoRoles && window.ventoRoles.permisos().clave; return !!(c && c.h); }catch(x){ return false; } };
  const plata = n => { try{ return fmt(n); }catch(x){ return '$' + Math.round(+n || 0); } };
  const mesaNom = id => { try{ return tableLabel(id); }catch(x){ return 'Mesa ' + id; } };
  const toast = (m, ms) => { try{ showToast(m, ms); }catch(x){} };
  let aut = null;   // { mesa, hasta, usuario, motivo, motivoTxt, como }

  // Unidades que este usuario agregó en los últimos 2 min (menos las que ya quitó en ese lapso).
  function libres(item){
    if(!item || !Array.isArray(item.history)) return 0;
    const u = yo(), desde = Date.now() - MARGEN_MS; let n = 0;
    item.history.forEach(h => { if(h && h.by && h.by === u && +h.at >= desde) n += +h.qty || 0; });
    return Math.max(0, Math.min(+item.qty || 0, n));
  }
  const vigente = mesa => !!(aut && String(aut.mesa) === String(mesa) && aut.usuario === yo() && aut.hasta > Date.now());

  function ventana(html, alAbrir){
    const V = window.ventoVentaFix && window.ventoVentaFix.ventana;
    if(V) return V(html, alAbrir);
    alAbrir(document.createElement('div'), () => {});
  }

  // Pregunta (cantidad, motivo y confirmación o clave). Devuelve null si no se quita.
  function pedir(o){
    const item = o && o.item, mesa = o && o.mesa;
    if(!item) return Promise.resolve(null);
    const max = Math.max(1, +item.qty || 1);
    let cant = Math.max(1, Math.min(max, Math.round(+o.cantidad || 1)));
    if(cant <= libres(item)) return Promise.resolve({ como: 'margen', motivo: '', motivoTxt: '', cantidad: cant, devolver: true });
    if(vigente(mesa)){ aut.hasta = Date.now() + VENTANA_MS; return Promise.resolve({ como: 'ventana', motivo: aut.motivo, motivoTxt: aut.motivoTxt, cantidad: cant, devolver: aut.motivo !== 'danado' }); }
    const esJefe = jefe();
    if(!esJefe && !hayClave()){
      toast('🔑 Para quitar productos de la cuenta pídele al dueño que lo quite, o que ponga su clave de autorización en Ajustes → Negocio → Permisos del equipo.', 8000);
      try{ window.ventoAuditar && window.ventoAuditar('intento de quitar sin clave', mesaNom(mesa) + ': ' + cant + ' ' + item.name, [mesa]); }catch(x){}
      return Promise.resolve(null);
    }
    return new Promise(res => {
      let motivo = '', listo = false;
      const precio = +item.price || 0;
      ventana('<h2 style="margin:0 0 4px">🗑️ ¿Quitar de ' + e(mesaNom(mesa)) + '?</h2>' +
        '<p style="margin:0 0 10px;font-size:14px;opacity:.85">' + (esJefe ? 'Confirma para que no se borre por un toque equivocado.' : 'Para quitar un producto que ya estaba en la cuenta se necesita la clave del dueño.') + '</p>' +
        '<div style="display:flex;align-items:center;gap:10px;margin:0 0 12px"><b style="flex:1;min-width:0;overflow-wrap:anywhere" id="vqNom">' + e(item.name) + '</b>' +
        '<button type="button" class="btn-ghost" id="vqMenos" aria-label="Menos" style="width:44px;height:44px;padding:0">−</button><b id="vqCant" style="min-width:28px;text-align:center;font-size:18px"></b>' +
        '<button type="button" class="btn-ghost" id="vqMas" aria-label="Más" style="width:44px;height:44px;padding:0">+</button></div>' +
        '<div id="vqValor" style="margin:-6px 0 12px;font-size:14px;opacity:.85"></div>' +
        '<div style="font-weight:700;margin:0 0 6px">¿Por qué?' + (esJefe ? ' <span style="font-weight:400;opacity:.7">(opcional)</span>' : '') + '</div>' +
        '<div id="vqMotivos" style="display:flex;flex-direction:column;gap:6px">' + MOTIVOS.map(m => '<button type="button" class="btn-ghost" data-m="' + m[0] + '" style="min-height:44px;text-align:left">' + e(m[1]) + '</button>').join('') + '</div>' +
        '<input id="vqOtro" type="text" maxlength="80" placeholder="Escribe el motivo" hidden style="width:100%;box-sizing:border-box;margin-top:6px">' +
        '<div id="vqErr" style="color:var(--brick);font-size:13px;min-height:18px;margin-top:6px"></div>' +
        '<div class="modal-actions"><button type="button" class="btn-ghost" id="vqNo">Cancelar</button><button type="button" class="btn-primary" id="vqSi" style="background:var(--brick, #b91c1c)">' + (esJefe ? 'Sí, quitar' : '🔑 Pedir la clave') + '</button></div>',
      (ov, cerrar) => {
        const fin = v => { if(listo) return; listo = true; res(v); };
        const pinta = () => { ov.querySelector('#vqCant').textContent = cant; ov.querySelector('#vqValor').textContent = cant + ' × ' + plata(precio) + ' = ' + plata(cant * precio);
          ov.querySelector('#vqMenos').disabled = cant <= 1; ov.querySelector('#vqMas').disabled = cant >= max; };
        pinta();
        ov.querySelector('#vqMenos').onclick = () => { if(cant > 1){ cant--; pinta(); } };
        ov.querySelector('#vqMas').onclick = () => { if(cant < max){ cant++; pinta(); } };
        ov.querySelector('#vqMotivos').onclick = ev => { const b = ev.target.closest('[data-m]'); if(!b) return; motivo = b.dataset.m;
          ov.querySelectorAll('#vqMotivos [data-m]').forEach(x => { const on = x === b; x.setAttribute('aria-pressed', on ? 'true' : 'false'); x.style.outline = on ? '2px solid var(--amber, #d97706)' : ''; x.style.fontWeight = on ? '800' : ''; });
          const otro = ov.querySelector('#vqOtro'); otro.hidden = motivo !== 'otro'; if(motivo === 'otro') setTimeout(() => otro.focus(), 30);
          ov.querySelector('#vqErr').textContent = ''; };
        ov.querySelector('#vqNo').onclick = () => { cerrar(); fin(null); };
        ov.onclick = ev => { if(ev.target === ov){ cerrar(); fin(null); } };
        ov.querySelector('#vqSi').onclick = async () => {
          const txtOtro = ov.querySelector('#vqOtro').value.trim();
          if(!esJefe && !motivo) return void (ov.querySelector('#vqErr').textContent = 'Elige el motivo.');
          if(motivo === 'otro' && !txtOtro) return void (ov.querySelector('#vqErr').textContent = 'Escribe el motivo.');
          const motivoTxt = motivo === 'otro' ? txtOtro.slice(0, 80) : ((MOTIVOS.find(m => m[0] === motivo) || [])[1] || '');
          let como = 'jefe';
          if(!esJefe){
            cerrar();
            const A = window.ventoVentaFix && window.ventoVentaFix.autorizar;
            como = A ? await A('quitar ' + cant + ' ' + item.name + ' de ' + mesaNom(mesa)) : null;
            if(!como) return fin(null);
            if(como === 'jefe') como = 'clave';
          } else cerrar();
          aut = { mesa, hasta: Date.now() + VENTANA_MS, usuario: yo(), motivo, motivoTxt, como };
          fin({ como, motivo, motivoTxt, cantidad: cant, devolver: motivo !== 'danado' });
        };
      });
    });
  }

  // Después de quitar: registro y, si «se dañó», el inventario no vuelve.
  function hecho(o){
    const r = o && o.res, item = o && o.item; if(!r || !item) return;
    const cant = Math.max(0, +o.cantidad || r.cantidad || 0); if(!cant) return;
    if(r.devolver === false && item.productId != null){ try{ invOnSale({ productId: item.productId }, cant); }catch(x){} }
    if(r.como === 'margen') return;
    const valor = cant * (+item.price || 0);
    const comoTxt = r.como === 'clave' || (r.como === 'ventana' && aut && aut.como === 'clave') ? ' · 🔑 autorizado con la clave' : '';
    try{ window.ventoAuditar && window.ventoAuditar('producto quitado', mesaNom(o.mesa) + ': ' + cant + ' ' + item.name + ' · ' + plata(valor) + (r.motivoTxt ? ' · ' + r.motivoTxt : '') + comoTxt, [o.mesa],
      { quitado: { prod: String(item.name || ''), cant, valor, motivo: r.motivo || '', motivoTxt: r.motivoTxt || '', como: comoTxt ? 'clave' : r.como, mesa: mesaNom(o.mesa) } }); }catch(x){}
  }

  // 2.0.12: borrar un ABONO ya registrado (la ✕ en «Pagos registrados»). Confirma siempre; si es del equipo y el abono tiene
  // más de 2 min, además la clave del dueño (sin clave puesta, no se puede). Queda en la auditoría («abono borrado»).
  function pedirAbono(o){
    const pago = o && o.pago, mesa = o && o.mesa; if(!pago) return Promise.resolve(false);
    const reciente = +pago.at && Date.now() - +pago.at < MARGEN_MS, esJefe = jefe(), conClave = !esJefe && !reciente;
    const metodo = { efectivo: 'efectivo', transferencia: 'transferencia', debe: 'quedó debiendo' }[pago.method] || pago.method || '';
    const que = 'el abono de ' + plata(pago.amount) + (metodo ? ' (' + metodo + ')' : '');
    if(conClave && !hayClave()){
      toast('🔑 Para borrar un abono pídele al dueño que lo borre, o que ponga su clave de autorización en Ajustes → Negocio → Permisos del equipo.', 8000);
      try{ window.ventoAuditar && window.ventoAuditar('intento de borrar abono sin clave', mesaNom(mesa) + ': ' + que, [mesa]); }catch(x){}
      return Promise.resolve(false);
    }
    return new Promise(res => {
      let listo = false; const fin = v => { if(listo) return; listo = true; res(v); };
      ventana('<h2 style="margin:0 0 6px">💵 ¿Borrar ' + e(que) + '?</h2><p style="margin:0 0 10px;font-size:14px;line-height:1.45">' + e(mesaNom(mesa)) +
        (pago.note ? ' · ' + e(pago.note) : '') + '. El saldo de la cuenta vuelve a subir.' + (conClave ? ' Se necesita la clave del dueño.' : '') + '</p>' +
        '<div class="modal-actions"><button type="button" class="btn-ghost" id="vaNo">Cancelar</button><button type="button" class="btn-primary" id="vaSi" style="background:var(--brick, #b91c1c)">' + (conClave ? '🔑 Pedir la clave' : 'Sí, borrar') + '</button></div>',
      (ov, cerrar) => {
        ov.querySelector('#vaNo').onclick = () => { cerrar(); fin(false); };
        ov.onclick = ev => { if(ev.target === ov){ cerrar(); fin(false); } };
        ov.querySelector('#vaSi').onclick = async () => {
          cerrar();
          let como = esJefe ? 'jefe' : 'equipo';
          if(conClave){ const A = window.ventoVentaFix && window.ventoVentaFix.autorizar; const r = A ? await A('borrar ' + que + ' de ' + mesaNom(mesa)) : null; if(!r) return fin(false); como = 'clave'; }
          try{ window.ventoAuditar && window.ventoAuditar('abono borrado', mesaNom(mesa) + ': ' + que + (pago.note ? ' · ' + pago.note : '') + (como === 'clave' ? ' · 🔑 autorizado con la clave' : ''), [mesa]); }catch(x){}
          fin(true);
        };
      });
    });
  }

  // 2.0.13: cancelar un pedido que YA entró a la cuenta le quita esos productos a la mesa. Si entró hace más de 2 min, el
  // equipo necesita la clave del dueño (sin clave puesta, no se puede). Lo cancelado queda en la auditoría y en «quitados hoy».
  let cancel = null;   // { id, como } de la última autorización para cancelar
  function cuandoEntro(p){
    if(+p.aplicadoEn) return +p.aplicadoEn;
    const h = (Array.isArray(p.hist) ? p.hist : []).find(x => x && x.e !== 'nuevo');
    return +(h && h.at) || +p.recibidoEn || +p.at || 0;
  }
  function quitaDeCuenta(p){
    if(!p || !p.aplicado || p.anula) return false;
    const st = ['recibido', 'preparacion', 'nuevo'];
    try{ if(window.vitoPedidos && window.vitoPedidos.simple()) st.push('listo'); }catch(x){}
    return st.includes(p.estado);
  }
  const itemsTxt = p => (p.items || []).filter(i => i && i.ok !== false).map(i => i.qty + ' ' + i.name).join(', ').slice(0, 160);
  async function pedirCancelar(p){
    cancel = null;
    if(!quitaDeCuenta(p)) return true;
    const esJefe = jefe(), reciente = Date.now() - cuandoEntro(p) < MARGEN_MS;
    if(esJefe || reciente){ cancel = { id: p.id, como: esJefe ? 'jefe' : 'margen' }; return true; }
    const que = 'cancelar el pedido de ' + mesaNom(p.mesa) + ' (' + itemsTxt(p) + ')';
    if(!hayClave()){
      toast('🔑 Para cancelar un pedido que ya está en la cuenta pídele al dueño que lo cancele, o que ponga su clave de autorización en Ajustes → Negocio → Permisos del equipo.', 8000);
      try{ window.ventoAuditar && window.ventoAuditar('intento de cancelar pedido sin clave', mesaNom(p.mesa) + ': ' + itemsTxt(p), [p.mesa]); }catch(x){}
      return false;
    }
    const A = window.ventoVentaFix && window.ventoVentaFix.autorizar;
    const r = A ? await A(que) : null; if(!r) return false;
    cancel = { id: p.id, como: 'clave' }; return true;
  }
  // Lo llama app/09 después de descontar el pedido de la cuenta.
  function cancelado(p, desde){
    const c = cancel && cancel.id === p.id ? cancel.como : ''; cancel = null;
    if(c === 'margen') return;
    let valor = 0, cant = 0;
    (p.items || []).filter(i => i && i.ok !== false).forEach(i => {
      const q = +i.qty || 0; cant += q;
      try{ const pr = (data.products || []).find(x => x && String(x.name).toLowerCase() === String(i.name).toLowerCase()); if(pr) valor += q * (+pr.price || 0); }catch(x){}
    });
    const como = c || (desde ? 'pantalla' : 'otro');
    const comoTxt = como === 'clave' ? ' · 🔑 autorizado con la clave' : '';
    try{ window.ventoAuditar && window.ventoAuditar(desde ? 'pedido cancelado desde ' + desde : 'pedido cancelado', mesaNom(p.mesa) + ': ' + itemsTxt(p) + (valor ? ' · ' + plata(valor) : '') + comoTxt, [p.mesa],
      { quitado: { prod: itemsTxt(p), titulo: '✕ Pedido cancelado: ' + itemsTxt(p), cant, valor, motivo: 'cancelado', motivoTxt: desde ? 'Cancelado desde ' + desde : '', como, mesa: mesaNom(p.mesa) } }); }catch(x){}
  }

  function quitadosHoy(){
    if(typeof data === 'undefined' || !data || !Array.isArray(data.auditoria)) return [];
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    return data.auditoria.filter(x => x && (x.accion === 'producto quitado' || /^pedido cancelado/.test(x.accion || '')) && x.quitado && +x.t >= d0.getTime())
      .map(x => Object.assign({ t: +x.t, usuario: x.usuario }, x.quitado)).sort((a, b) => b.t - a.t);
  }

  // ---------- «🗑️ Productos quitados hoy» (solo dueño y administrador): Ajustes → Negocio ----------
  let firma = '';
  function pintar(){
    const g = document.querySelector('#view-ajustes .settings-group[data-cat="negocio"]');
    let box = document.getElementById('quitadosHoyRow');
    if(!g || typeof data === 'undefined' || !data || !yo() || !jefe()){ if(box) box.remove(); firma = ''; return; }
    const L = quitadosHoy(), tot = L.reduce((s, x) => s + (+x.valor || 0), 0), cl = hayClave();
    const f = L.length + '|' + tot + '|' + cl;
    if(box && f === firma) return; firma = f;
    if(!box){ box = document.createElement('div'); box.id = 'quitadosHoyRow'; box.className = 'settings-row'; box.style.cssText = 'flex-direction:column;align-items:stretch;gap:8px'; g.appendChild(box); }
    box.innerHTML = '<div class="settings-row-text"><strong>🗑️ Productos quitados hoy' + (L.length ? ' (' + L.length + ' · ' + e(plata(tot)) + ')' : '') + '</strong>' +
      '<span>' + (L.length ? 'Lo que se quitó de las cuentas después de pedido: quién, cuándo y por qué.' : 'Hoy nadie ha quitado productos de las cuentas.') + '</span></div>' +
      (cl ? '' : '<div id="quitadosSinClave" style="padding:8px 10px;border-radius:10px;background:color-mix(in srgb, var(--brick, #b91c1c) 12%, transparent);font-size:14px">🔑 Pon la clave de autorización (arriba, en «👥 Permisos del equipo») para que tu equipo no pueda quitar productos sin ti. Sin ella, solo tú y el administrador pueden quitarlos.</div>') +
      (L.length ? '<button type="button" class="btn-ghost" id="quitadosVer" style="min-height:44px">Ver la lista</button>' : '');
    const b = box.querySelector('#quitadosVer'); if(b) b.onclick = verLista;
  }
  function verLista(){
    const L = quitadosHoy();
    const hora = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    ventana('<h2 style="margin:0 0 8px">🗑️ Productos quitados hoy</h2>' + (L.length ? '<div id="quitadosLista" style="display:flex;flex-direction:column;gap:8px">' + L.map(x =>
      '<div style="border:1px solid var(--line);border-radius:12px;padding:8px 10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + e(x.titulo || (x.cant + ' × ' + x.prod)) + '</b><b>' + e(plata(x.valor)) + '</b></div>' +
      '<div style="font-size:13px;opacity:.85">' + e(hora(x.t) + ' · ' + (x.mesa || '') + ' · ' + (x.usuario || '—')) + (x.como === 'clave' ? ' · 🔑' : '') + '</div>' +
      (x.motivoTxt ? '<div style="font-size:13px">' + e(x.motivoTxt) + '</div>' : '') + '</div>').join('') + '</div>' : '<p>Nada por ahora.</p>') +
      '<div class="modal-actions"><button type="button" class="btn-primary" id="quitadosCerrar">Cerrar</button></div>', (ov, cerrar) => { ov.querySelector('#quitadosCerrar').onclick = cerrar; });
  }
  // En el cierre de caja (solo jefe): «🗑️ Quitados hoy: N productos ($X)» que abre la lista.
  function enCierre(){
    const ov = document.getElementById('closureOverlay'), body = document.getElementById('closureReportBody');
    if(!ov || !body || !ov.classList.contains('show')) return;
    const viejo = document.getElementById('quitadosCierre'); if(viejo) viejo.remove();
    if(!jefe()) return;
    const L = quitadosHoy(); if(!L.length) return;
    const tot = L.reduce((s2, x) => s2 + (+x.valor || 0), 0);
    const d = document.createElement('button'); d.type = 'button'; d.id = 'quitadosCierre'; d.className = 'btn-ghost';
    d.style.cssText = 'width:100%;min-height:44px;margin:0 0 10px;text-align:left';
    d.textContent = '🗑️ Quitados hoy: ' + L.length + ' producto' + (L.length === 1 ? '' : 's') + ' (' + plata(tot) + ') · Ver';
    d.onclick = verLista; body.insertBefore(d, body.firstChild);
  }
  { const ov = document.getElementById('closureOverlay');
    if(ov) new MutationObserver(() => setTimeout(enCierre, 60)).observe(ov, { attributes: true, attributeFilter: ['class'] }); }
  setInterval(() => { try{ pintar(); }catch(x){} }, 2000);
  // 2.0.14: si alguien del equipo intentó quitar, borrar un abono o cancelar un pedido y no pudo porque el dueño todavía no
  // puso su clave, al jefe le sale un aviso (una vez por cada intento nuevo del día) con un botón para ponerla.
  const INT_K = 'vq_intentos_avisados';
  function intentosHoy(){
    if(typeof data === 'undefined' || !data || !Array.isArray(data.auditoria)) return [];
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    return data.auditoria.filter(x => x && /^intento de .+ sin clave$/.test(x.accion || '') && +x.t >= d0.getTime());
  }
  function irAPonerClave(){
    const nav = document.querySelector('nav button[data-view="ajustes"]'); if(nav) nav.click();
    setTimeout(() => {
      try{ if(typeof mostrarCategoriaAjustes === 'function') mostrarCategoriaAjustes('negocio'); }catch(x){}
      const inp = document.getElementById('claveAutIn'); if(inp){ try{ inp.scrollIntoView({ block: 'center' }); inp.focus(); }catch(x){} }
    }, 250);
  }
  function avisarIntentos(){
    if(!yo() || !jefe() || hayClave()) return;
    const ov = document.getElementById('vfOv'); if(ov && ov.classList.contains('show')) return;
    const L = intentosHoy(); if(!L.length) return;
    const hoy = new Date().toDateString(); let v = {};
    try{ v = JSON.parse(localStorage.getItem(INT_K) || '{}') || {}; }catch(x){}
    if(v.d === hoy && +v.n >= L.length) return;
    try{ localStorage.setItem(INT_K, JSON.stringify({ d: hoy, n: L.length })); }catch(x){}
    const hora = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const n = L.length;
    ventana('<h2 style="margin:0 0 6px">🔑 Tu equipo necesita tu clave</h2><p id="vqIntTxt" style="margin:0 0 10px;font-size:14px;line-height:1.45">Hoy ' +
      (n === 1 ? '1 vez alguien de tu equipo intentó' : n + ' veces alguien de tu equipo intentó') +
      ' quitar algo de una cuenta y no pudo, porque todavía no has puesto tu clave de autorización. Con la clave, tú decides en el momento.</p>' +
      '<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px">' + L.slice(-3).reverse().map(x =>
        '<div style="border:1px solid var(--line);border-radius:10px;padding:6px 9px;font-size:13px">' + e(hora(x.t) + ' · ' + (x.usuario || '—') + ' · ' + (x.detalle || '')) + '</div>').join('') + '</div>' +
      '<div class="modal-actions"><button type="button" class="btn-ghost" id="vqIntNo">Después</button><button type="button" class="btn-primary" id="vqIntSi">🔑 Poner mi clave</button></div>',
    (o, cerrar) => {
      o.querySelector('#vqIntNo').onclick = cerrar;
      o.querySelector('#vqIntSi').onclick = () => { cerrar(); irAPonerClave(); };
    });
  }
  setInterval(() => { try{ avisarIntentos(); }catch(x){} }, 5000);
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('nav button[data-view], .more-tile[data-go]'); if(b) setTimeout(() => { try{ pintar(); }catch(x){} }, 80); }, true);

  window.ventoQuitar = { pedir, pedirAbono, pedirCancelar, cancelado, quitaDeCuenta, hecho, libres, quitadosHoy, pintar, avisarIntentos, intentosHoy, MARGEN_MS, VENTANA_MS, _olvidar: () => { aut = null; } };
})();
