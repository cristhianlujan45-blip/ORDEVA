/* =====================================================================
   ORDEVA · reporte de errores → ORDEVA Admin (🐞 Errores)
   Cuando algo falla en un equipo (un error de la página, la música que no suena, un pedido por QR que no llega…), se
   manda un reporte corto al servidor de ORDEVA para verlo y arreglarlo antes de que el cliente tenga que avisar.
   • Solo el error: mensaje, en qué parte de la página, la versión y el equipo (+ el nombre del negocio). Nunca ventas,
     productos, clientes, contraseñas ni el link secreto de los QR (de la dirección solo va la página, sin «#…» ni «?…»).
   • El mismo error se agrupa: se manda como mucho una vez cada 10 minutos, sumando las veces.
   • Sin internet se guarda (máx. 40) y se manda al volver la conexión.
   • Se ignora el ruido que no es de ORDEVA (extensiones del navegador, cortes de red, «Script error.» de otros sitios).
   Uso desde la app:  window.ventoError('musica', 'La cola tiene canciones pero no suena nada', { cola: 3 })
   ===================================================================== */
(function(){
  'use strict';
  if(window.ventoError) return;
  var K_PEND = 'vento-err-pend', K_EQ = 'vento-err-equipo', ESPERA = 10 * 60e3, MAX_PEND = 40;
  var TIPOS = { js: 1, promesa: 1, musica: 1, pedido: 1, pago: 1, red: 1, otro: 1 };
  var RUIDO = /ResizeObserver loop|Script error\.?$|^Script error|Non-Error promise rejection captured|chrome-extension:|moz-extension:|safari-extension:|webkit-masked-url|__gCrWeb|instantSearchSDKJSBridge|Can't find variable: (?:gmo|zaloJSV2|_AutofillCallbackHandler)|NotAllowedError: play\(\) failed|The play\(\) request was interrupted|AbortError|Failed to fetch|NetworkError|Load failed|network error|ERR_INTERNET_DISCONNECTED|cancelado|cancelled/i;
  var lsG = function(k, d){ try{ var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } };
  var lsS = function(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  function g(nombre){ try{ return (0, eval)('typeof ' + nombre + ' !== "undefined" ? ' + nombre + ' : undefined'); }catch(e){ return undefined; } }   // «let» globales de la página
  function cfg(){
    var c = null;
    try{ if(window.ventoNube && window.ventoNube.configurada && window.ventoNube.configurada()) c = window.ventoNube.config(); }catch(e){}
    if(!c || !c.url || !c.key) c = lsG('vento_nube_cfg', null);
    if(c && /tdxcrvuuefpthvrkokuh\.supabase\.co/i.test(String(c.url || ''))) c = window.VENTO_NUBE_DEFAULT || null;   // 2.0.0: nube vieja retirada
    if(c && c.off) return null;   // nube apagada a propósito (modo demo, pruebas)
    if(!c || !c.url || !c.key) c = window.VENTO_NUBE_DEFAULT || null;
    return c && /^https:\/\/[\w.-]+/.test(String(c.url)) && String(c.key).length > 20 ? { url: String(c.url).replace(/\/+$/, ''), key: String(c.key) } : null;
  }
  // El mismo identificador que usa ORDEVA Admin para «Equipos»; en la página de pedidos (celular del cliente) uno propio.
  function equipo(){
    var c = '';
    try{ c = localStorage.getItem('mesora-equipo') || ''; }catch(e){}
    if(!c && typeof window.codigoEquipo === 'function') try{ c = window.codigoEquipo(); }catch(e){}
    if(!/^[A-Za-z0-9_-]{6,64}$/.test(c)){
      c = lsG(K_EQ, '');
      if(!/^[A-Za-z0-9_-]{6,64}$/.test(c)){ c = 'web-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); lsS(K_EQ, c); }
    }
    return c;
  }
  // Dónde corre: la app Android, el programa de PC o Mac, o el navegador (iPhone/iPad, Android, computador).
  function plataforma(){
    var ua = navigator.userAgent || '';
    if(window.VentoAndroid) return 'apk';
    if(window.ventoPC || /VentoPC\//.test(ua)) return (window.ventoPC && window.ventoPC.plataforma === 'darwin') || /Macintosh/.test(ua) ? 'mac-programa' : 'pc-programa';
    if(/iPhone|iPod/.test(ua)) return 'iphone';
    if(/iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1)) return 'ipad';
    if(/Android/.test(ua)) return 'android';
    return /Macintosh/.test(ua) ? 'mac-web' : /Windows/.test(ua) ? 'windows-web' : 'web';
  }
  function pagina(){ var p = (location.pathname || '').split('/').pop() || 'index.html'; return p.replace(/\.html$/, '').slice(0, 40) || 'index'; }
  function contexto(){
    var x = {};
    try{ if(typeof window.ventoErroresContexto === 'function') x = window.ventoErroresContexto() || {}; }catch(e){}
    var d = g('data'), u = g('authUser'), v = g('MESORA_VERSION');
    if(!x.negocio && d && d.businessName) x.negocio = String(d.businessName);
    if(!x.usuario && u) x.usuario = String(u);
    if(!x.negocio_id) try{ var n = window.ventoNube && window.ventoNube.negocio && window.ventoNube.negocio(); if(n && n.id) x.negocio_id = n.id; }catch(e){}
    if(!x.version) x.version = v ? String(v).replace(/^.*v/, '') : (window.VENTO_VERSION || '');
    return x;
  }
  // Huella: lo que identifica «el mismo error» aunque cambien números, ids o textos entre comillas.
  function normal(m){ return String(m || '').replace(/https?:\/\/\S+/g, 'URL').replace(/["'«»][^"'«»]{0,80}["'«»]/g, '«…»').replace(/\b[0-9a-f]{8,}\b/gi, 'ID').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 140); }
  function limpiarPila(s){ return String(s || '').split('\n').slice(0, 8).map(function(l){ return l.replace(/https?:\/\/[^\s)]*\/([^\/\s)?#]+)(?:[?#][^\s):]*)?/g, '$1').trim(); }).join('\n').slice(0, 1500); }

  // El mismo código corto que guarda la app (E-XXXX, index.html → mesoraLogError): con él el administrador encuentra el error.
  function codigo(msg){ var h = 0; msg = String(msg || '').replace(/\s+/g, ' ').slice(0, 300); for(var i = 0; i < msg.length; i++) h = (h * 31 + msg.charCodeAt(i)) | 0; var c = (Math.abs(h) % 1679616).toString(36).toUpperCase(); while(c.length < 4) c = '0' + c; return 'E-' + c; }
  var ultimoEnvio = {}, enviando = false;
  function reportar(tipo, mensaje, detalle, huella){
    try{
      tipo = TIPOS[tipo] ? tipo : 'otro';
      mensaje = String(mensaje == null ? '' : mensaje).replace(/\s+/g, ' ').trim().slice(0, 500);
      if(!mensaje) return false;
      if((tipo === 'js' || tipo === 'promesa') && (!detalle || !detalle.codigo)){ detalle = Object.assign({}, detalle || {}); detalle.codigo = codigo(mensaje); }
      if((tipo === 'js' || tipo === 'promesa') && RUIDO.test(mensaje + ' ' + (detalle && detalle.archivo || ''))) return false;
      var h = String(huella || (tipo + '|' + normal(mensaje) + (detalle && detalle.archivo ? '|' + detalle.archivo + ':' + (detalle.linea || 0) : ''))).slice(0, 200);
      var pend = lsG(K_PEND, []), x = null;
      for(var i = 0; i < pend.length; i++) if(pend[i].huella === h){ x = pend[i]; break; }
      if(x){ x.veces = (x.veces || 1) + 1; x.mensaje = mensaje; if(detalle) x.detalle = detalle; x.t = Date.now(); }
      else{ pend.push({ huella: h, tipo: tipo, mensaje: mensaje, detalle: detalle || null, veces: 1, t: Date.now(), pagina: pagina() }); if(pend.length > MAX_PEND) pend = pend.slice(-MAX_PEND); }
      lsS(K_PEND, pend);
      if(!ultimoEnvio[h] || Date.now() - ultimoEnvio[h] > ESPERA) setTimeout(enviar, 1500);
      return true;
    }catch(e){ return false; }
  }
  function enviar(){
    if(enviando || navigator.onLine === false) return;
    var c = cfg(); if(!c) return;
    var pend = lsG(K_PEND, []), ahora = Date.now();
    var listos = pend.filter(function(x){ return !ultimoEnvio[x.huella] || ahora - ultimoEnvio[x.huella] > ESPERA; }).slice(0, 10);
    if(!listos.length) return;
    enviando = true;
    var ctx = contexto(), eq = equipo(), plat = plataforma();
    var modelo = (((String(navigator.userAgent || '').match(/VentoAndroid\/[\d.]+/) || [''])[0] ? (String(navigator.userAgent || '').match(/VentoAndroid\/[\d.]+/) || [''])[0] + ' · ' : '') + String(navigator.userAgent || '').replace(/^Mozilla\/5\.0 /, '')).slice(0, 110);   // 1.99.82: con la versión de la app Android al principio
    var fetchN = (window.ventoCanal && window.__ventoFetchNativo) || window.fetch;
    var uno = function(i){
      if(i >= listos.length){ enviando = false; return; }
      var x = listos[i];
      var p = { equipo: eq, tipo: x.tipo, mensaje: x.mensaje, huella: x.huella, veces: x.veces || 1, detalle: x.detalle || undefined, pagina: x.pagina || pagina(),
        negocio: ctx.negocio || '', negocio_id: ctx.negocio_id || null, usuario: ctx.usuario || '', version: ctx.version || '', plataforma: plat, modelo: modelo };
      fetchN.call(window, c.url + '/rest/v1/rpc/reportar_error', { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: p }), keepalive: true })
        .then(function(r){
          if(!r.ok && r.status !== 400) throw new Error('http ' + r.status);
          ultimoEnvio[x.huella] = Date.now();
          // Se quita de pendientes (si mientras tanto pasó otra vez, queda con las veces nuevas).
          var l = lsG(K_PEND, []), y = null; for(var k = 0; k < l.length; k++) if(l[k].huella === x.huella){ y = l[k]; break; }
          if(y){ var resto = (y.veces || 1) - (x.veces || 1); if(resto > 0){ y.veces = resto; } else l.splice(k, 1); lsS(K_PEND, l); }
          uno(i + 1);
        })
        .catch(function(){ enviando = false; });      // sin red: se reintenta después
    };
    uno(0);
  }

  /* 🧩 2.0.20 · Un archivo de la app que no llegó al abrir (internet inestable justo cuando sale una versión nueva): la app
     quedaba a medias («mesiEl is not defined», «refreshProdCategorySelect is not defined», 3-dic 10:26 p. m.) y no se
     arreglaba sola. Ahora se reporta y la página se vuelve a abrir UNA vez (máximo una cada 2 minutos), cuando todavía
     está cargando. Los módulos que se cargan después (lector de facturas, etc.) tienen su propio manejo y no entran aquí. */
  window.addEventListener('error', function(ev){
    try{
      var t = ev && ev.target;
      if(!t || t === window || t.tagName !== 'SCRIPT' || t.onerror || !t.src) return;
      var u = new URL(t.src, location.href);
      if(u.origin !== location.origin || !/\/(app|lib)\/[^\/]+\.js$/.test(u.pathname)) return;
      var arch = u.pathname.split('/').pop();
      reportar('red', 'No cargó ' + arch + ' al abrir', { archivo: arch, motivo: (navigator.onLine === false ? 'sin internet' : 'con internet') + ' · ' + document.readyState }, 'nocargo|' + arch);
      if(document.readyState === 'complete') return;
      var k = 'vento_recarga_archivo', antes = 0;
      try{ antes = Number(sessionStorage.getItem(k)) || 0; }catch(e){ return; }
      if(Date.now() - antes < 120000) return;
      try{ sessionStorage.setItem(k, String(Date.now())); }catch(e){ return; }
      setTimeout(function(){ location.reload(); }, 1200);
    }catch(e){}
  }, true);
  window.addEventListener('error', function(ev){
    try{
      if(!ev || ev.target && ev.target !== window && ev.target.tagName) return;   // una imagen o un script que no cargó: no es un error de ORDEVA
      var arch = String(ev.filename || '');
      if(arch && !/^https?:/.test(arch)) return;
      if(arch){ try{ var u = new URL(arch); if(u.origin !== location.origin) return; arch = u.pathname.split('/').pop() || 'index.html'; }catch(e){} }
      reportar('js', ev.message || (ev.error && ev.error.message) || 'Error', { archivo: arch || pagina() + '.html', linea: ev.lineno || 0, columna: ev.colno || 0, pila: limpiarPila(ev.error && ev.error.stack) });
    }catch(e){}
  });
  window.addEventListener('unhandledrejection', function(ev){
    try{
      var r = ev && ev.reason, m = r && (r.message || (typeof r === 'string' ? r : '')) || '';
      if(!m || RUIDO.test(m)) return;
      reportar('promesa', m, { pila: limpiarPila(r && r.stack) });
    }catch(e){}
  });
  // Lo que falló en la app Android o en el programa de PC/Mac mismos (cierres, la página que se cayó por memoria): lo
  // anotaron ellos y aquí se manda, con su pila, como cualquier otro error.
  function nativos(){
    var l = [], de = '';
    try{ if(window.VentoAndroid && typeof window.VentoAndroid.erroresNativos === 'function'){ l = JSON.parse(window.VentoAndroid.erroresNativos() || '[]'); de = 'Android'; } }catch(e){}
    try{ if(!l.length && window.ventoPC && typeof window.ventoPC.errores === 'function'){ l = window.ventoPC.errores() || []; de = window.ventoPC.plataforma === 'darwin' ? 'Mac' : 'PC'; } }catch(e){}
    // 1.99.46: cada cierre de la app se manda UNA vez (antes, al recargar la página se volvían a mandar los últimos 10 y el
    // conteo salía inflado: «51 veces por falta de memoria» sin saber cuántas fueron de verdad).
    var K_NAT = 'vento_err_nativos_vistos', vistos = []; try{ vistos = JSON.parse(localStorage.getItem(K_NAT) || '[]') || []; }catch(e){ vistos = []; }
    var nuevos = false;
    (Array.isArray(l) ? l : []).slice(-10).forEach(function(x){
      if(!x || !x.mensaje) return;
      var k = String(x.t || '') + '|' + String(x.mensaje).slice(0, 60);
      if(x.t && vistos.indexOf(k) >= 0) return;
      if(x.t){ vistos.push(k); nuevos = true; }
      var m = '[' + de + '] ' + String(x.mensaje);
      reportar('otro', m, { nativo: de, clase: String(x.tipo || ''), codigo: codigo(m), app: String(x.app || ''), so: String(x.so || x.android || ''), equipo_modelo: String(x.modelo || ''), cuando: x.t || 0, pila: String(x.pila || '').slice(0, 1500) }, 'nativo|' + de + '|' + normal(x.mensaje));
    });
    if(nuevos) try{ localStorage.setItem(K_NAT, JSON.stringify(vistos.slice(-60))); }catch(e){}
  }
  setTimeout(nativos, 6000);
  window.addEventListener('online', function(){ setTimeout(enviar, 2000); });
  setInterval(enviar, 60e3);
  setTimeout(enviar, 8000);

  window.ventoError = reportar;
  window.ventoServidorCfg = cfg;   // la misma conexión al servidor (p. ej. para las frases de pago del administrador)
  window.ventoPlataforma = plataforma;
  window.ventoErrores = { pendientes: function(){ return lsG(K_PEND, []); }, enviar: enviar, equipo: equipo, _normal: normal, _nativos: nativos, codigo: codigo };
})();
