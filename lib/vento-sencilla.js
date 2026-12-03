/* ORDEVA · lib/vento-sencilla.js — 1.63.0: «Vista sencilla» (Ajustes → Apariencia), por equipo.
   1.65.6: es la de FÁBRICA (pedido del dueño): prendida en todo equipo donde nadie la haya apagado; quien la apagó a
   propósito («0») sigue con el diseño de siempre. Muestra LO MISMO más simple (no cambia ninguna función):
     • Abajo solo 4: Cuentas · Productos · 💵 Caja (dueño o administrador) · Más.
     • «Más» en una lista por grupos (Mi negocio · Ayudantes · Mi cuenta), cada cosa con su nombre.
     • 💵 Caja: lo vendido desde el último cierre (efectivo, transferencias, fiado), lo que falta cobrar en las cuentas
       abiertas, y Historial / Quién me debe / Cuenta general / Cerrar caja del día. Las cifras salen de las mismas cuentas
       que usa el cierre de caja (computeClosureStats): nada se calcula aparte ni se inventa.
     • En la cuenta: los iconos sin nombre pasan a «⋯ Opciones» (con nombre cada uno) y abajo queda fijo lo que falta por
       pagar con el botón «Cobrar».
     • En Cuentas: los botones que se usan poco quedan en «⋯ Más opciones». */
(function(){
  var K = 'vento_vista_sencilla';
  var $ = function(id){ return document.getElementById(id); };
  function on(){ try{ return localStorage.getItem(K) !== '0'; }catch(e){ return true; } }
  function plata(n){ return typeof fmt === 'function' ? fmt(n) : '$' + Math.round(n || 0).toLocaleString('es-CO'); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jefe(){ try{ return !window.ventoRoles || window.ventoRoles.esJefe(); }catch(e){ return true; } }
  function clic(sel){ var b = typeof sel === 'string' ? document.querySelector(sel) : sel; if(b) b.click(); return !!b; }

  var css = document.createElement('style'); css.id = 'vsCss';
  css.textContent =
    // Barra de abajo: 4 botones grandes y fondo sólido
    'body:not(.vs-on) #vsCajaNav,body.vs-on:not(.vs-jefe) #vsCajaNav{display:none!important}' +
    // ORDEVA 2.0: con la navegación lateral (body.o2-lado, computador) se ven todas las secciones; la barra de 4 es del celular.
    'body.vs-on:not(.o2-lado) .tabbar nav>button:not([data-view="mesas"]):not([data-view="inventario"]):not(#vsCajaNav):not(#posNav){display:none!important}' +
    'body.vs-on:not(.o2-lado) .nav-more{display:flex!important}' +
    'body.vs-on:not(.o2-lado) .tabbar{background:var(--surface)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
    '@media (max-width:1023px){body.vs-on.o2-lado .tabbar nav>button:not([data-view="mesas"]):not([data-view="inventario"]):not(#vsCajaNav):not(#posNav){display:none!important}' +
    'body.vs-on.o2-lado .nav-more{display:flex!important}body.vs-on.o2-lado .tabbar{background:var(--surface)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}' +
    'body.vs-on nav button,body.vs-on .nav-more{font-size:12.5px}' +
    'body.vs-on .nav-ic{width:25px;height:25px}' +
    // «Más» en lista por grupos
    '.vs-grp{display:none}' +
    'body.vs-on #navMoreSheet .more-grid{display:flex!important;flex-direction:column;gap:0}' +
    'body.vs-on #navMoreSheet .vs-grp{display:block;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-soft);margin:14px 4px 6px}' +
    // Sin !important: así siguen escondidos los que el rol o el plan esconden (Ajustes para el cajero, [hidden]…).
    'body.vs-on #navMoreSheet .more-tile{display:grid;grid-template-columns:42px 1fr;grid-template-rows:auto auto;align-items:center;text-align:left;column-gap:10px;min-height:58px;padding:8px 12px;border-radius:0;margin:0;border-width:0 0 1px;box-shadow:none}' +
    'body.vs-on #navMoreSheet .more-tile .more-ic{grid-row:1/3;font-size:24px;margin:0;width:auto;height:auto}' +
    'body.vs-on #navMoreSheet .more-tile strong{font-size:16px}' +
    'body.vs-on #navMoreSheet .more-tile small{grid-column:2;font-size:12.5px;opacity:.75}' +
    'body.vs-on #navMoreSheet .more-title{font-size:0;margin:0 0 4px;justify-content:flex-end}' +
    '#vsMasCocina{display:none!important}body.vs-on.mod-k #vsMasCocina{display:grid!important}' +
    // Cuentas: lo que se usa poco va en «⋯ Más opciones»
    '#vsMasOp{display:none}body.vs-on #vsMasOp{display:inline-flex}' +
    'body.vs-on:not(.vs-masop) #mesaViewListBtn,body.vs-on:not(.vs-masop) #mesaViewMapBtn,body.vs-on:not(.vs-masop) #generalBillBtn,body.vs-on:not(.vs-masop) #tableCountToggle{display:none!important}' +
    'body.vs-on.vs-jefe #closeDayTop{display:none!important}' +
    // La cuenta: «⋯ Opciones» en vez de iconos sueltos, métodos de pago grandes y lo que falta abajo con «Cobrar»
    // !important: «.mesa-acts button» de la cuenta pesaba más y el botón salía aunque la vista sencilla estuviera apagada
    'body:not(.vs-on) #vsOpcBtn,body:not(.vs-on) #vsCobrar{display:none!important}' +
    'body.vs-on #overlay .mesa-acts>.mesa-ico:not(#vsOpcBtn){display:none!important}' +
    'body.vs-on #vsOpcBtn{display:inline-flex;align-items:center;gap:6px;width:auto;padding:0 14px;font:700 14px/1 var(--font-main);border-radius:999px}' +
    'body.vs-on #overlay .pay-methods button{min-height:64px;font-size:15px}' +
    'body.vs-on #vsCobrar{display:flex;position:sticky;bottom:-1px;z-index:5;align-items:center;gap:10px;margin:12px -4px -4px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--paper,var(--surface));border-top:1px solid var(--line);box-shadow:0 -8px 20px rgba(0,0,0,.18)}' +
    // 1.99.0: la barra es el PIE de la ventana (antes flotaba 120 px arriba, encima de los productos, por el espacio que se
    // dejaba para el micrófono). El micrófono queda arriba de la barra.
    '@media (max-width:760px){body.vs-on #overlay .modal.mesa-modal{padding-bottom:4px}}' +
    // el micrófono sube cuando la cuenta está abierta (para no tapar «Cobrar»)
    'body.vs-on:has(#overlay.show) .voice-fab-wrap{bottom:calc(108px + env(safe-area-inset-bottom))!important}' +
    '#vsCobrar .vs-falta{flex:1;min-width:0}#vsCobrar .vs-falta small{display:block;font-size:12px;opacity:.75}#vsCobrar .vs-falta b{font-size:22px}' +
    '#vsCobrar button{min-height:52px;padding:0 26px;font-size:17px;font-weight:800}' +
    '.vs-sheet .vs-acc{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:10px 14px;margin:0 0 8px;text-align:left;font-size:16px;font-weight:700}' +
    '.vs-sheet .vs-acc i{font-style:normal;font-size:22px;width:28px;text-align:center}' +
    '.vs-sheet .vs-acc.vs-peligro{color:var(--brick,#e5484d);border-color:color-mix(in srgb,var(--brick,#e5484d) 45%,transparent)}' +
    // Caja de hoy
    '.vs-caja-total{font:800 34px/1.1 var(--font-main);text-align:center;margin:6px 0 2px}' +
    '.vs-caja-filas{margin:12px 0;border:1px solid var(--line);border-radius:14px;overflow:hidden}' +
    '.vs-caja-filas div{display:flex;justify-content:space-between;gap:10px;padding:11px 14px;border-top:1px solid var(--line);font-size:15px}.vs-caja-filas div:first-child{border-top:0}' +
    '.vs-caja-filas b{white-space:nowrap}.vs-caja-filas div.vs-caja-nota{font-size:13px;line-height:1.35;font-weight:600;opacity:.9}.vs-caja-filas div.vs-caja-ef{font-weight:800;background:color-mix(in srgb,var(--amber,#16a34a) 10%,transparent)}';
  document.head.appendChild(css);

  // ---------- Ajustes → Apariencia: el interruptor ----------
  function montarAjuste(){
    if($('vsGrupo')) return;
    var ref = document.querySelector('#view-ajustes .settings-group[data-cat="apariencia"]'); if(!ref) return;
    var g = document.createElement('div'); g.className = 'settings-group'; g.id = 'vsGrupo'; g.hidden = ref.hidden; g.setAttribute('data-cat', 'apariencia');
    g.innerHTML = '<h2>🧭 Vista sencilla</h2><div class="settings-desc">Menos botones y cada cosa con su nombre: abajo solo <b>Cuentas · Caja POS · Productos · Cuadre · Más</b>, el menú «Más» en una lista ordenada y, en la cuenta, el total abajo con «Cobrar». Es solo otra forma de ver lo mismo: no se borra ni se cambia nada.</div>' +
      '<div class="settings-row"><div class="settings-row-text"><strong>Usar la vista sencilla en este equipo</strong><span>Viene prendida. Puedes volver al diseño completo cuando quieras.</span></div><label class="switch"><input type="checkbox" id="vsOn"><span class="switch-slider"></span></label></div>';
    ref.parentNode.insertBefore(g, ref);
    $('vsOn').checked = on();
    $('vsOn').onchange = function(){ poner(this.checked); };
  }
  function poner(si){
    try{ localStorage.setItem(K, si ? '1' : '0'); }catch(e){}
    aplicar();
    try{ window.showToast && window.showToast(si ? '🧭 Vista sencilla prendida en este equipo.' : '🎨 Volviste al diseño de siempre.'); }catch(e){}
  }

  // ---------- Barra de abajo: 💵 Caja ----------
  function montarNav(){
    var nav = document.querySelector('.tabbar nav'); if(!nav || $('vsCajaNav')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'vsCajaNav';
    b.innerHTML = '<svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/></svg><span class="nav-lbl">Cuadre</span>';
    b.addEventListener('click', function(e){ e.stopPropagation(); abrirCaja(); });
    var prod = nav.querySelector('button[data-view="inventario"]');   // «Productos» (productos e inventario son una sola pantalla)
    nav.insertBefore(b, prod ? prod.nextSibling : null);
  }

  // ---------- «Más» por grupos ----------
  // 1.99.2 (auditoría de diseño, hallazgo 10): lo de cada día primero, después lo del negocio y al final lo que se usa poco.
  // Antes eran 19 renglones seguidos en «Mi negocio». Lo que no está en ninguna lista (módulos nuevos) va a «Extras».
  var GRUPOS = [['Cada día', ['inicio', 'historial', 'libreta', 'pagos', 'inventario', 'productos']], ['Mi negocio', ['contabilidad', 'estadisticas', 'actividad', 'carta', 'cocina']],
    ['Extras', ['musica', 'play', 'bonos', 'asistencia']], ['Ayudantes', ['ia', 'calculadora']], ['Mi cuenta', ['plan', 'ajustes', 'reportar', 'salir']]];
  var EXTRAS = 2;
  function ordenarMas(){
    var grid = document.querySelector('#navMoreSheet .more-grid'); if(!grid) return;
    if(!grid.querySelector('.vs-grp')){
      GRUPOS.forEach(function(gr, g){ var h = document.createElement('div'); h.className = 'vs-grp'; h.textContent = gr[0]; h.dataset.g = String(g); grid.appendChild(h); });
    }
    grid.querySelectorAll('.vs-grp').forEach(function(h){ h.style.order = String(+h.dataset.g * 100); });
    grid.querySelectorAll('.more-tile').forEach(function(x){
      var go = x.dataset.go, ord = null;
      GRUPOS.forEach(function(gr, g){ var k = gr[1].indexOf(go); if(k >= 0 && ord == null) ord = g * 100 + 1 + k; });
      x.style.order = String(ord == null ? EXTRAS * 100 + 90 : ord);
    });
  }
  function montarMas(){
    var grid = document.querySelector('#navMoreSheet .more-grid'); if(!grid) return;
    if(!grid.querySelector('[data-go="cocina"]')){
      var t = document.createElement('button'); t.type = 'button'; t.className = 'more-tile'; t.id = 'vsMasCocina'; t.dataset.go = 'cocina';
      t.innerHTML = '<span class="more-ic">🖥️</span><strong>Pantalla de pedidos</strong><small>Los pedidos para preparar</small>';
      grid.appendChild(t);
    }
    ordenarMas();
    var nb = $('navMoreBtn');
    if(nb && !nb.dataset.vsOrden){ nb.dataset.vsOrden = '1'; nb.addEventListener('click', ordenarMas, true); }   // Play, Bonos y Asistencia llegan después
  }

  // ---------- Cuentas: «⋯ Más opciones» ----------
  function montarCuentas(){
    var fila = $('quickSaleBtn') && $('quickSaleBtn').parentNode; if(!fila || $('vsMasOp')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn-ghost'; b.id = 'vsMasOp'; b.textContent = '⋯ Más opciones';
    b.onclick = function(){ var si = document.body.classList.toggle('vs-masop'); b.textContent = si ? '✕ Menos opciones' : '⋯ Más opciones'; };
    fila.appendChild(b);
  }

  // ---------- Una hoja (ventana desde abajo) ----------
  function hoja(id){
    var ov = $(id);
    if(!ov){ ov = document.createElement('div'); ov.id = id; ov.className = 'overlay vs-sheet'; ov.setAttribute('data-novocab', ''); ov.style.zIndex = '10050';
      ov.addEventListener('click', function(e){ if(e.target === ov) ov.classList.remove('show'); }); }
    document.body.appendChild(ov);   // siempre encima de lo que esté abierto
    return ov;
  }

  // ---------- La cuenta: «⋯ Opciones» y «Cobrar» ----------
  function montarCuenta(){
    var acts = document.querySelector('#overlay .mesa-acts');
    if(acts && !$('vsOpcBtn')){
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mesa-ico'; b.id = 'vsOpcBtn'; b.setAttribute('aria-label', 'Opciones de la cuenta');
      b.textContent = '⋯ Opciones'; b.onclick = abrirOpciones; acts.appendChild(b);
    }
    var modal = document.querySelector('#overlay .mesa-modal');
    if(modal && !$('vsCobrar')){
      var c = document.createElement('div'); c.id = 'vsCobrar';
      c.innerHTML = '<div class="vs-falta"><small>Falta por pagar</small><b id="vsFalta">$0</b></div><button type="button" class="btn-primary" id="vsCobrarBtn">Cobrar</button>';
      modal.appendChild(c);
      $('vsCobrarBtn').onclick = function(){
        var card = document.querySelector('#overlay .pay-card[data-scope="table"]'); if(!card) return;
        clic(card.querySelector('[data-q="all"]'));
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    }
  }
  var ICONOS = { renameTableBtn: '✏️', moveTableBtn: '↔️', combinarMesaBtn: '🔗', reiniciarMesaBtn: '🧹', sndMesaBtn: '🔊' };
  var NOMBRES = { renameTableBtn: 'Cambiar el nombre', moveTableBtn: 'Pasar a otra mesa', combinarMesaBtn: 'Juntar con otra mesa', reiniciarMesaBtn: 'Vaciar la mesa' };
  function abrirOpciones(){
    var acts = document.querySelector('#overlay .mesa-acts'); if(!acts) return;
    var bs = [].slice.call(acts.querySelectorAll('.mesa-ico')).filter(function(x){ return x.id !== 'vsOpcBtn' && x.style.display !== 'none' && !x.hidden; });
    bs.sort(function(a, b){ return (a.id === 'reiniciarMesaBtn') - (b.id === 'reiniciarMesaBtn'); });   // vaciar, siempre de último
    var ov = hoja('vsOpcOv');
    ov.innerHTML = '<div class="modal" style="max-width:440px;width:100%"><h2>Opciones de la cuenta</h2>' +
      bs.map(function(x, i){ return '<button type="button" class="btn-ghost vs-acc' + (x.id === 'reiniciarMesaBtn' ? ' vs-peligro' : '') + '" data-i="' + i + '"><i>' + (ICONOS[x.id] || '•') + '</i>' + esc(NOMBRES[x.id] || x.title || x.getAttribute('aria-label') || '') + '</button>'; }).join('') +
      '<div class="modal-actions"><button type="button" class="btn-close" data-x>Cerrar</button></div></div>';
    ov.classList.add('show');
    ov.querySelector('[data-x]').onclick = function(){ ov.classList.remove('show'); };
    [].forEach.call(ov.querySelectorAll('.vs-acc'), function(a){ a.onclick = function(){ ov.classList.remove('show'); bs[+a.dataset.i].click(); }; });
  }
  function pintarFalta(){
    var f = $('vsFalta'); if(!f || !document.body.classList.contains('vs-on')) return;
    var ov = $('overlay'); if(!ov || !ov.classList.contains('show')) return;
    var mesa = typeof currentTable !== 'undefined' ? currentTable : null; if(mesa == null) return;
    var v = 0; try{ v = Math.max(0, tableBalance(mesa)); }catch(e){ return; }
    var t = plata(v); if(f.textContent !== t) f.textContent = t;
  }

  // ---------- 💵 Caja de hoy ----------
  /* 1.99.61 · Plata de la caja que NO es de ventas, entre dos momentos: fiados cobrados (libreta, «Ya pagó», abonos de
     crédito: en efectivo y por otros medios) y lo pagado en efectivo desde la libreta a proveedores y empleados. La usan
     «Cuadre», Laya y el arqueo del cierre de caja cuando la caja no se abrió con base (así los tres dicen lo mismo). */
  function movsSinCaja(ini, fin){
    var fiEf = 0, fiOtro = 0, salEf = 0;
    try{ if(typeof ctMovimientos === 'function') ctMovimientos({ ini: ini + 1, fin: fin }).mov.forEach(function(m){
      if(m.tipo !== 'venta' || !/^(Fiado cobrado|Abono de crédito)/.test(String(m.desc || ''))) return;
      if((m.metodo || 'efectivo') === 'efectivo') fiEf += Number(m.monto) || 0; else fiOtro += Number(m.monto) || 0; }); }catch(e){}
    try{ ((typeof data !== 'undefined' && data && data.libreta && data.libreta.movs) || []).forEach(function(m){
      if(!m || (m.tipo !== 'prov' && m.tipo !== 'emp') || (m.metodo || 'efectivo') !== 'efectivo') return;
      var t = new Date(m.fecha).getTime(); if(t > ini && t <= fin) salEf += Number(m.monto) || 0; }); }catch(e){}
    return { fiEf: fiEf, fiOtro: fiOtro, salEf: salEf };
  }
  window.ventoMovsSinCaja = function(ini, fin){ return movsSinCaja(Number(ini) || 0, Number(fin) || Date.now()); };
  /* 1.99.60 · La cuenta del efectivo (la usan «Cuadre» y Laya «¿cuánto hay en caja?», así dicen lo mismo). Desde el último
     cierre: con la caja abierta, lo que espera la caja; sin caja, efectivo de ventas + fiados cobrados en efectivo − lo
     pagado en efectivo desde la libreta. */
  function cuentaCaja(){
    var ultimo = (data.closures && data.closures.length) ? data.closures[0] : null, s;
    try{ s = computeClosureStats(ultimo ? ultimo.date : null, new Date().toISOString()); }catch(e){ s = null; }
    /* 1.99.54 · Lo que pagaron de fiados (libreta, «Ya pagó» del Historial, abonos de crédito) desde el último cierre: esa
       plata también está en el cajón y antes no salía aquí (con «Efectivo» solo de las ventas, al contar sobraba). */
    var MS = movsSinCaja(ultimo ? new Date(ultimo.date).getTime() : 0, Date.now() + 1000), fiEf = MS.fiEf, fiOtro = MS.fiOtro, salEf = MS.salEf;
    var T = null; try{ T = window.ventoTurno && window.ventoTurno.turno && window.ventoTurno.turno() ? window.ventoTurno.resumen() : null; }catch(e){}
    var debeHaber = T ? T.esperado : (s ? s.totalEfectivo : 0) + fiEf - salEf;
    return { ultimo: ultimo, s: s, fiEf: fiEf, fiOtro: fiOtro, T: T, salEf: salEf, debeHaber: debeHaber };
  }
  window.ventoCuentaCaja = function(){ try{ return (typeof data !== 'undefined' && data) ? cuentaCaja() : null; }catch(e){ return null; } };
  function abrirCaja(){
    if(typeof data === 'undefined' || !data) return;   // 1.99.17: sin datos todavía
    if(!jefe()){ try{ showToast('La caja la ve el dueño o el administrador.'); }catch(e){} return; }
    var abiertas = 0, porCobrar = 0;
    try{ Object.keys(data.tables || {}).forEach(function(id){ if((data.tables[id].items || []).length){ abiertas++; porCobrar += Math.max(0, tableBalance(Number(id))); } }); }catch(e){}
    var C = cuentaCaja(), ultimo = C.ultimo, s = C.s, fiEf = C.fiEf, fiOtro = C.fiOtro, T = C.T, salEf = C.salEf, debeHaber = C.debeHaber;
    var desde = ultimo ? 'Desde el último cierre (' + new Date(ultimo.date).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ')' : 'Desde que empezaste (todavía no has cerrado caja)';
    var ov = hoja('vsCajaOv');
    ov.innerHTML = '<div class="modal" style="max-width:440px;width:100%"><h2>💵 Caja</h2><div class="modal-sub">' + esc(desde) + '</div>' +
      (s ? '<div class="vs-caja-total">' + plata(s.totalSold) + '</div><div class="modal-sub" style="text-align:center">vendido en ' + s.tickets.length + ' cuenta' + (s.tickets.length === 1 ? '' : 's') + ' cerrada' + (s.tickets.length === 1 ? '' : 's') + '</div>' +
        '<div class="vs-caja-filas"><div><span>💵 Efectivo</span><b>' + plata(s.totalEfectivo) + '</b></div><div><span>📲 Nequi y transferencias</span><b>' + plata(s.totalTransferencia) + '</b></div><div><span>📝 Quedaron debiendo</span><b>' + plata(s.totalDebe) + '</b></div>' +
        (fiEf + fiOtro > 0 ? '<div><span>📒 Fiados que pagaron' + (fiOtro ? ' (efectivo ' + plata(fiEf) + ' · otros ' + plata(fiOtro) + ')' : '') + '</span><b>' + plata(fiEf + fiOtro) + '</b></div>' : '') +
        (salEf > 0 && !T ? '<div><span>💸 Pagos en efectivo de la libreta (proveedores y empleados)</span><b>−' + plata(salEf) + '</b></div>' : '') +
        '<div class="vs-caja-ef"><span>💵 Efectivo que debe haber' + (T ? ' (con la base ' + plata(T.base) + ')' : '') + '</span><b>' + (debeHaber < 0 ? '−' + plata(-debeHaber) : plata(debeHaber)) + '</b></div>' +
        // 1.99.60: en negativo («$-20.000») no se entendía: salió más efectivo del que entró por ventas y fiados.
        (debeHaber < 0 ? '<div class="vs-caja-nota"><span>⚠️ Salió más efectivo del que entró. Si esos pagos no salieron del cajón (por ejemplo, los pagaste de tu bolsillo o por Nequi), márcalos como transferencia en la libreta.</span></div>' : '') +
        '<div><span>🧾 Falta cobrar en ' + abiertas + ' cuenta' + (abiertas === 1 ? '' : 's') + ' abierta' + (abiertas === 1 ? '' : 's') + '</span><b>' + plata(porCobrar) + '</b></div></div>'
        : '<p class="modal-sub">No se pudo sumar la caja en este momento.</p>') +
      '<button type="button" class="btn-ghost vs-acc" data-c="historial"><i>🧾</i>Historial de ventas</button>' +
      '<button type="button" class="btn-ghost vs-acc" data-c="fiados"><i>📒</i>Quién me debe</button>' +
      '<button type="button" class="btn-ghost vs-acc" data-c="general"><i>🧮</i>Cuenta general de las mesas</button>' +
      '<button type="button" class="btn-primary vs-acc" data-c="cerrar"><i>🔒</i>Cerrar caja del día</button>' +
      '<div class="modal-actions"><button type="button" class="btn-close" data-x>Cerrar</button></div></div>';
    ov.classList.add('show');
    ov.querySelector('[data-x]').onclick = function(){ ov.classList.remove('show'); };
    [].forEach.call(ov.querySelectorAll('[data-c]'), function(a){ a.onclick = function(){
      ov.classList.remove('show');
      var c = a.dataset.c;
      if(c === 'historial') clic('nav button[data-view="historial"]');
      else if(c === 'fiados') clic('#fiadosBtn');
      else if(c === 'general') clic('#generalBillBtn');
      else if(c === 'cerrar') clic('#closeDayTopBtn');   // pregunta antes de cerrar, como siempre
    }; });
  }

  // ---------- Prender / apagar ----------
  function aplicar(){
    var si = on();
    document.body.classList.toggle('vs-on', si);
    document.body.classList.toggle('vs-jefe', jefe());
    if(!si) document.body.classList.remove('vs-masop');
    montarAjuste(); montarNav(); montarMas(); montarCuentas(); montarCuenta();
    var t = $('vsOn'); if(t) t.checked = si;
  }
  function iniciar(){
    aplicar();
    // El rol puede cambiar (otro usuario entra en este equipo): la Caja solo para el dueño o el administrador.
    document.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('#authBtn, .ajustes-cat, nav button')) setTimeout(aplicar, 120); }, true);
    setInterval(pintarFalta, 250);   // 1.71.0: antes 700 ms (al abrir la cuenta se alcanzaba a ver «$0»)
  }
  window.ventoVistaSencilla = { on: on, poner: poner, abrirCaja: abrirCaja };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
