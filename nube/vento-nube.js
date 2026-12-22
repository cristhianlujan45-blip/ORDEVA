/* =====================================================================
   ORDEVA Nube · usuarios y sincronización entre celulares (Supabase)
   ---------------------------------------------------------------------
   Es OPCIONAL: si no se configura, ORDEVA funciona igual que siempre (todo en el celular).
   Con la nube:
     • cada persona entra con su correo y contraseña (usuarios reales);
     • varios celulares comparten el mismo negocio (caja, meseros, dueño desde la casa);
     • roles: dueño, administrador, cajero, mesero (el mesero entra en «modo mesero»);
     • invitaciones con código; respaldos automáticos en la nube (uno por hora, últimos 48).
   Sincronización AL INSTANTE: cada vez que la app guarda, sube los datos (en ~1 s) y avisa a los demás
   equipos de la cuenta (celular, computador…) por un canal en vivo; ellos bajan lo nuevo enseguida. Por si el
   aviso no llega (internet malo), igual revisan cada 5 s. Si dos equipos cambiaron a la vez, MEZCLA los cambios
   (lo que agregó cada uno se conserva) en vez de que uno pise al otro.
   Fotos y archivos (fotos de productos, facturas escaneadas, recibos, comprobantes) también viajan: van a la
   tabla archivos_negocio y cada equipo los baja cuando los necesita.
   Seguridad: solo se usa la «anon key» pública de Supabase; las reglas (Row Level Security) de
   nube/schema.sql impiden ver o tocar negocios ajenos. Ninguna clave privada va en la app.
   ===================================================================== */
(function(){
  'use strict';
  var SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.min.js';
  var K_CFG = 'vento_nube_cfg', K_ST = 'vento_nube_estado';
  // 1.50.0: sube a los 0,3 s del último cambio (antes 1 s) y revisa cada 3 s (antes 5 s): «cuando agrego cervezas en una
  // mesa, que se sincronice todo muy rápido».
  // 1.69.1: «que no se demore ni un segundo». Sube a los 25 ms del toque (antes 300 ms; los toques seguidos igual se juntan
  // porque mientras sube, lo nuevo se sube al terminar). Si el canal en vivo no está conectado, revisa cada 1 s (antes 3 s).
  var POLL_MS = 3000, SUBIR_MS = 25, POLL_SIN_CANAL_MS = 1000, canalVivo = false, POLL_CANAL_S = 30, POLL_SIN_CANAL_S = 10, POLL_OCULTA_S = 60;
  // 1.65.10: ningún paso de la sincronización puede quedarse esperando para siempre. Si una llamada al servidor no
  // contestaba (cambio de wifi a datos, celular dormido) o la copia local (IndexedDB) no respondía (Android con poca
  // memoria), «subiendo» quedaba prendido y ese equipo dejaba de subir y de revisar la nube hasta cerrar la app: lo de
  // una cuenta no se veía en los otros equipos. Ahora cada paso tiene un tope y, si algo queda trabado, se suelta solo.
  var T = { rpc: 20000, base: 5000, trabada: 60000, reintento: 20000 };
  function conTiempo(p, ms, que){
    var t = null;
    return Promise.race([p, new Promise(function(_, no){ t = setTimeout(function(){ no(new Error('sin respuesta (' + que + ')')); }, ms); })])
      .then(function(v){ clearTimeout(t); return v; }, function(e){ clearTimeout(t); throw e; });
  }

  // ---------- Estado guardado en el celular ----------
  function lsGet(k, d){ try{ var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  // 1.99.15: la conexión que viene con la app (nube/config.js) se usa SIEMPRE que lo guardado en este equipo no sirva
  // (vacío, a medias o de una versión vieja). Antes, un equipo con algo vacío guardado se quedaba «sin nube» y pedía los
  // datos de Supabase: el negocio quedaba solo en ese equipo. Para apagar la nube a propósito (modo demo, pruebas): { off: true }.
  // 2.0.0: el proyecto viejo de Supabase quedó bloqueado por el plan gratis y la nube se mudó a uno nuevo. Si un equipo
  // guardó a mano la dirección vieja, se ignora (y se borra) para que use la nueva de nube/config.js.
  var NUBES_RETIRADAS = /tdxcrvuuefpthvrkokuh\.supabase\.co/i;
  function cfgValida(c){ return !!c && /^https:\/\/[\w.-]+$/.test(String(c.url || '').trim().replace(/\/+$/, '')) && String(c.key || '').trim().length > 20 && !NUBES_RETIRADAS.test(String(c.url || '')); }
  try{ var c0 = JSON.parse(localStorage.getItem('vento_nube_cfg') || 'null'); if(c0 && NUBES_RETIRADAS.test(String(c0.url || ''))) localStorage.removeItem('vento_nube_cfg'); }catch(e){}
  function cfg(){
    var c = lsGet(K_CFG, null);
    if(c && c.off) return { url: '', key: '' };
    if(!cfgValida(c)) c = window.VENTO_NUBE_DEFAULT || {};
    return { url: String(c.url || '').trim().replace(/\/+$/, ''), key: String(c.key || '').trim() };
  }
  function configurada(){ var c = cfg(); return /^https:\/\/[\w.-]+$/.test(c.url) && c.key.length > 20; }
  var st = lsGet(K_ST, {});            // { email, negocio:{id,nombre,rol}, version, sucio, ultimo }
  function guardarSt(){ lsSet(K_ST, st); }

  // Link para configurar otro celular: …index.html#nube=<base64(url|key)>
  try{
    var mh = /[#&]nube=([\w\-+/=%]+)/.exec(location.hash);
    if(mh){
      var par = atob(decodeURIComponent(mh[1])).split('|');
      if(/^https:\/\//.test(par[0]) && par[1]) lsSet(K_CFG, { url: par[0], key: par[1] });
      history.replaceState(null, '', location.pathname + location.search);
    }
  }catch(e){}

  // ---------- Cliente de Supabase (se carga solo cuando hace falta) ----------
  var sb = null, sdkProm = null;
  function cargarSDK(){
    if(window.supabase && window.supabase.createClient) return Promise.resolve();
    if(sdkProm) return sdkProm;
    sdkProm = new Promise(function(ok, mal){
      var s = document.createElement('script'); s.src = SDK; s.async = true;
      s.onload = function(){ ok(); }; s.onerror = function(){ sdkProm = null; mal(new Error('No se pudo cargar la conexión con la nube. Revisa el internet.')); };
      document.head.appendChild(s);
    });
    return sdkProm;
  }
  function cliente(){
    if(!configurada()) return Promise.reject(new Error('Falta configurar la nube (dirección y clave pública de Supabase).'));
    if(sb) return Promise.resolve(sb);
    return cargarSDK().then(function(){ var c = cfg(); sb = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, flowType: 'implicit' } }); vigilarSesion(sb); return sb; });
  }
  // 2.0.22: «abro ORDEVA y se queda bloqueada» (computador, 04/12): la nube no aceptó renovar la sesión guardada
  // (/auth/v1/token → 400) y desde ahí todo salía «sin permiso» (401): los datos dejaban de sincronizar sin decir nada,
  // se le insistía a la nube sin fin y, al vencer el permiso firmado de la licencia, salía «Sin conexión con ORDEVA».
  // Ahora, cuando la nube da la sesión por terminada (SIGNED_OUT que no pidió la persona), se guarda todo y se vuelve a
  // la entrada con el aviso «entra otra vez»: la contraseña es la misma. Sin internet la sesión no se da por terminada
  // (la renovación se reintenta sola), así que esto no saca a nadie por falta de señal.
  // conSesion: null = todavía no se sabe; false = la nube no tiene sesión de este equipo (ya en la entrada, sin sesión,
  // no se le pregunta a la nube cada pocos segundos: cada pregunta salía «sin permiso»).
  var saliendoAdrede = false, sesionAvisada = false, conSesion = null;
  // Dónde guarda la librería la sesión de este equipo (la borra solo cuando la nube la rechaza o al salir).
  function llaveSesion(){ try{ return 'sb-' + new URL(cfg().url).hostname.split('.')[0] + '-auth-token'; }catch(e){ return ''; } }
  function sesionGuardada(){ try{ var k = llaveSesion(); return !!(k && localStorage.getItem(k)); }catch(e){ return false; } }
  function sinSesion(){ return conSesion === false && !!st.email; }
  function vigilarSesion(c){
    try{
      c.auth.onAuthStateChange(function(ev, sesion){
        // 2.0.38: si al abrir falla el internet ~1 minuto y el permiso de una hora ya venció, la librería dice «sin sesión»
        // (INITIAL_SESSION vacía) aunque la sesión sigue guardada y buena. Antes eso sacaba a la persona, le borraba la
        // contraseña de este equipo y le apagaba la huella. Ahora se sigue adentro: la librería la renueva sola al volver la señal.
        if(ev === 'INITIAL_SESSION' && !sesion && sesionGuardada()){ conSesion = null; return; }
        conSesion = !!sesion;
        // SIGNED_OUT: la nube no aceptó renovarla. INITIAL_SESSION sin sesión: este equipo tiene la cuenta pero ninguna
        // sesión guardada (se borró, o era de antes de la mudanza de la nube). En los dos casos hay que entrar otra vez.
        // (En la entrada ya no hay nadie adentro: ventoSalirPorClave no hace nada y no se recarga otra vez.)
        if(!(ev === 'SIGNED_OUT' || (ev === 'INITIAL_SESSION' && !sesion)) || saliendoAdrede || sesionAvisada || !st.email) return;
        sesionAvisada = true;
        var email = st.email;
        try{ window.ventoError && window.ventoError('otro', 'La nube dio por terminada la sesión de este equipo: se pidió entrar otra vez', {}, 'sesion|vencida'); }catch(e){}
        setTimeout(function(){ try{ if(window.ventoSalirPorClave) window.ventoSalirPorClave(email, 'vencida'); }catch(e){} }, 300);
      });
    }catch(e){}
  }
  function msgError(e){
    var m = String((e && (e.message || e.error_description || e.msg)) || e || '');
    var mapa = [
      [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
      [/signups? not allowed for (otp|phone)|user not found/i, 'Ese correo o celular no tiene cuenta de ORDEVA. Toca «Crear cuenta», o entra con tu correo y contraseña.'],
      [/unsupported phone provider|phone.*(provider|disabled|not enabled)|sms.*(provider|disabled)|error sending (sms|otp to phone)/i, 'Entrar con el celular todavía no está activado en ORDEVA. Entra con el código al correo.'],
      [/invalid phone|phone.*invalid/i, 'Ese número de celular no está bien escrito (ej. 3001234567).'],
      [/for security purposes.*after (\d+) seconds/i, 'Espera unos segundos para pedir otro código.'],
      [/token has expired|otp.*(expired|invalid)|invalid.*(token|otp)/i, 'Ese código no sirve o ya venció. Pide uno nuevo.'],
      [/rate limit|too many|for security purposes/i, 'Ya se mandaron varios códigos: espera unos minutos y vuelve a pedirlo.'],
      [/email address.*not authorized|not authorized to send/i, 'Los correos de ORDEVA no están llegando ahora mismo. Entra con tu contraseña, o escríbenos por WhatsApp y te ayudamos.'],
      [/error sending|smtp|sending (magic link|confirmation|recovery) email/i, 'Los correos de ORDEVA no están llegando ahora mismo. Intenta más tarde, o escríbenos por WhatsApp y te ayudamos.'],
      [/email not confirmed/i, 'Falta confirmar el correo: abre el mensaje que te llegó y vuelve a entrar.'],
      [/already registered|already exists/i, 'Ese correo ya tiene cuenta: usa «Entrar».'],
      [/password should be at least|weak password/i, 'La contraseña debe tener al menos 6 caracteres.'],
      [/un_negocio_por_cuenta/, 'Tu cuenta ya tiene su negocio. Para otra sede u otro negocio se necesita otra cuenta con su propia suscripción o licencia.'],
      [/sin_permiso/, 'Tu rol no permite hacer eso.'], [/sin_sesion/, 'Primero entra con tu cuenta.'],
      [/codigo_invalido/, 'Ese código no existe. Revísalo.'], [/codigo_usado/, 'Ese código ya se usó. Pide uno nuevo.'],
      [/codigo_vencido/, 'Ese código venció (duran 7 días). Pide uno nuevo.'], [/dueno_no_sale/, 'El dueño no puede salirse de su propio negocio.'],
      [/exceed_\w+_quota|restricted due to|upgrade their plan|spend caps?/i, 'La nube de ORDEVA está en pausa por unas horas (se pasó del uso gratis del mes). Tus datos están guardados: sigue vendiendo en este equipo y se pone al día sola cuando vuelva.'],
      [/no_a_si_mismo/, 'No puedes cambiar tu propio rol.'], [/failed to fetch|networkerror|load failed/i, 'Sin conexión con la nube. Revisa el internet.']
    ];
    for(var i = 0; i < mapa.length; i++) if(mapa[i][0].test(m)) return mapa[i][1];
    return m || 'Algo falló con la nube.';
  }
  function rpc(nombre, args){ return conTiempo(cliente().then(function(c){ return c.rpc(nombre, args || {}); }), T.rpc, nombre).then(function(r){ if(r.error) throw r.error; return r.data; }); }

  // ---------- Copia «base» (lo último que se sincronizó) para poder mezclar ----------
  var idb = null;
  var baseTarde = false;   // 1.99.15: la última lectura de la copia de referencia se agotó (no es lo mismo que «no hay copia»)
  function base(op, val, pre){
    return new Promise(function(ok0){
      var listo = false, ok = function(v){ if(!listo){ listo = true; ok0(v); } };
      if(op === 'get') baseTarde = false;
      setTimeout(function(){ if(!listo && op === 'get') baseTarde = true; ok(null); }, T.base);   // 1.65.10: si IndexedDB no contesta, se sigue sin la copia (no se traba)
      try{
        var abrir = idb ? Promise.resolve(idb) : new Promise(function(a, b){ var r = indexedDB.open('vento-nube', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('kv'); }; r.onsuccess = function(){ idb = r.result; a(idb); }; r.onerror = b; });
        abrir.then(function(db){
          var tx = db.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore('kv'), k = (pre || 'base_') + ((st.negocio && st.negocio.id) || '');
          var q = op === 'get' ? s.get(k) : s.put(val, k);
          q.onsuccess = function(){ ok(op === 'get' ? q.result || null : true); }; q.onerror = function(){ ok(null); };
        }, function(){ ok(null); });
      }catch(e){ ok(null); }
    });
  }
  var clonar = function(o){ return JSON.parse(JSON.stringify(o == null ? null : o)); };
  // 1.68.1: la base también vive en memoria. Leerla de IndexedDB con un negocio grande podía tardar más del tope (5 s)
  // y la mezcla se hacía SIN base: los productos de una mesa que estaban en los dos celulares se sumaban dos veces.
  var baseMem = null, baseMemDe = '', baseVer = -1;   // baseVer: la versión de la nube a la que corresponde baseMem
  var negId = function(){ return (st.negocio && st.negocio.id) || ''; };
  function baseGet(){ return baseMem && baseMemDe === negId() ? Promise.resolve(baseMem) : base('get'); }
  // 1.99.97: la copia se guarda también CON su versión de la nube («basev_»). Así, al volver a abrir la app (o cuando Android
  // la cierra por memoria) se bajan solo los cambios desde esa versión y no todo el negocio (~870 KB cada vez): eso era
  // gran parte de lo que gastó el plan gratis de Supabase.
  function basePut(v, ver){ baseMem = v; baseMemDe = negId(); baseVer = ver == null ? -1 : ver; if(baseVer >= 1) base('put', { ver: baseVer, doc: v }, 'basev_'); return base('put', v); }
  var baseVLeidaDe = '';
  function baseConVersion(){
    if(baseMem && baseMemDe === negId() && baseVer >= 1) return Promise.resolve(true);
    if(baseVLeidaDe === negId()) return Promise.resolve(false);       // una vez por sesión y negocio
    var de = negId(); baseVLeidaDe = de;
    return base('get', null, 'basev_').then(function(r){
      if(de !== negId() || !r || !(r.ver >= 1) || !esObj(r.doc)) return false;
      if(baseMem && baseMemDe === de && baseVer >= 1) return true;     // mientras tanto llegó una más nueva
      baseMem = r.doc; baseMemDe = de; baseVer = r.ver; traza('base-guardada', r.doc, { ver: r.ver });
      return true;
    });
  }

  /* ---------- 1.69.0: sincronizar SOLO lo que cambió ----------
     En vez del negocio completo, se mandan las partes que cambiaron frente a la base (lo último que la nube tiene de este
     equipo) y los otros equipos bajan solo esas partes (tabla datos_cambios). El formato es el mismo del servidor
     (supabase/migrations/20261123000000_datos_por_partes.sql):
       {"v": valor} reemplaza · {"x": true} quita · {"o": {clave: …}} objeto por claves (ej. tables) ·
       {"l": {pre, set, del}} lista con «id» (ej. history): lo nuevo al comienzo, lo cambiado por id, lo quitado por id.
     Si el servidor todavía no tiene guardar_cambios, si no hay base, o si falta alguna versión, se usa el camino de
     siempre (todo el negocio). */
  var partesNo = false, parchesSeguidos = 0;
  var esObj = function(o){ return !!o && typeof o === 'object' && !Array.isArray(o); };
  // Igual por contenido: rápido si el texto es igual; si no, sin importar el orden de los campos ni los vacíos.
  function mismo(a, b){ if(a === b) return true; var ja = JSON.stringify(a), jb = JSON.stringify(b); return ja === jb || canon(a) === canon(b); }
  function listaConId(a){
    if(!Array.isArray(a)) return false;
    var vistos = {};
    for(var i = 0; i < a.length; i++){ var e = a[i]; if(!esObj(e) || e.id == null) return false; var k = String(e.id); if(vistos[k]) return false; vistos[k] = 1; }
    return true;
  }
  function parteLista(b, l){
    var enB = {}, enL = {};
    b.forEach(function(e){ enB[String(e.id)] = e; }); l.forEach(function(e){ enL[String(e.id)] = 1; });
    var n = 0; while(n < l.length && !enB[String(l[n].id)]) n++;           // lo nuevo va al comienzo (como el historial)
    var queda = b.filter(function(e){ return enL[String(e.id)]; });
    if(l.length - n !== queda.length) return null;                        // hay nuevos en medio: lista completa
    var set = [];
    for(var i = 0; i < queda.length; i++){
      var e = l[n + i]; if(String(e.id) !== String(queda[i].id)) return null; // cambió el orden: lista completa
      if(!mismo(e, queda[i])) set.push(e);
    }
    return { pre: l.slice(0, n), set: set, del: b.filter(function(e){ return !enL[String(e.id)]; }).map(function(e){ return e.id; }) };
  }
  function parte(bv, lv){
    if(listaConId(bv) && listaConId(lv)){ var p = parteLista(bv, lv); if(p) return { l: p }; }
    else if(esObj(bv) && esObj(lv)){
      var o = {}, k;
      for(k in lv) if(Object.prototype.hasOwnProperty.call(lv, k) && (!(k in bv) || !mismo(bv[k], lv[k]))) o[k] = { v: lv[k] };
      for(k in bv) if(Object.prototype.hasOwnProperty.call(bv, k) && !(k in lv)) o[k] = { x: true };
      return { o: o };
    }
    return { v: lv };
  }
  // Las partes que cambiaron de b a l (null si no se puede).
  function cambiosDe(b, l){
    if(!esObj(b) || !esObj(l)) return null;
    var c = {}, k;
    for(k in l) if(Object.prototype.hasOwnProperty.call(l, k) && (!(k in b) || !mismo(b[k], l[k]))) c[k] = parte(b[k], l[k]);
    for(k in b) if(Object.prototype.hasOwnProperty.call(b, k) && !(k in l)) c[k] = { x: true };
    return c;
  }
  // Pone los cambios sobre un documento (lo mismo que datos_aplicar_cambios del servidor). No toca «doc».
  function aplicarCambios(doc, c){
    var d = Object.assign({}, doc || {});
    Object.keys(c || {}).forEach(function(k){
      var x = c[k];
      if(x.x) delete d[k];
      else if('v' in x) d[k] = x.v;
      else if(x.o){ var o = esObj(d[k]) ? Object.assign({}, d[k]) : {}; Object.keys(x.o).forEach(function(s2){ if(x.o[s2].x) delete o[s2]; else o[s2] = x.o[s2].v; }); d[k] = o; }
      else if(x.l){
        var b = Array.isArray(d[k]) ? d[k] : [], pone = {}, borra = {};
        (x.l.set || []).forEach(function(e){ pone[String(e.id)] = e; }); (x.l.del || []).forEach(function(i){ borra[String(i)] = 1; });
        d[k] = (x.l.pre || []).concat(b.filter(function(e){ return !(e && borra[String(e.id)]); }).map(function(e){ return e && pone[String(e.id)] || e; }));
      }
    });
    return d;
  }
  var noExiste = function(e){ var m = String((e && (e.message || e.code)) || ''); return /guardar_cambios|PGRST202|does not exist|no existe|404/i.test(m) && !/conflicto/.test(m); };
  // Bajar solo lo que cambió desde la base. Si falta algo, null (y se baja todo como siempre).
  function leerCambios(){
    if(!partesNo && parchesSeguidos < 300 && !(baseMem && baseMemDe === negId() && baseVer >= 1)) return baseConVersion().then(function(si){ return si ? leerCambios() : null; });
    if(partesNo || !baseMem || baseMemDe !== negId() || baseVer < 1 || parchesSeguidos >= 300) return Promise.resolve(null);   // 1.99.97: antes cada 40 cambios se bajaba TODO el negocio (~870 KB)
    var desde = baseVer, id = negId();
    return conTiempo(cliente().then(function(c){
      return Promise.all([
        c.from('datos_negocio').select('version').eq('negocio_id', id).maybeSingle(),
        c.from('datos_cambios').select('version,cambios').eq('negocio_id', id).gt('version', desde).order('version', { ascending: true }).limit(300)
      ]);
    }), T.rpc, 'cambios').then(function(r){
      if(r[0].error || r[1].error || !r[0].data) return null;
      var hasta = r[0].data.version, L = r[1].data || [];
      if(hasta <= desde || L.length !== hasta - desde) return null;
      for(var i = 0; i < L.length; i++) if(L[i].version !== desde + 1 + i || !esObj(L[i].cambios)) return null;
      var doc = baseMem; L.forEach(function(x){ doc = aplicarCambios(doc, x.cambios); });
      parchesSeguidos++; traza('bajar-partes', doc, { desde: desde, hasta: hasta });
      return { datos: doc, version: hasta, partes: true };
    }).catch(function(){ return null; });
  }
  // Comparación por contenido: la base de datos (jsonb) cambia el orden de los campos y la app agrega
  // campos vacíos (ej. personId: null) al cargar; sin esto un mismo producto parecía otro y se duplicaba.
  function canon(x){
    if(Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if(x && typeof x === 'object') return '{' + Object.keys(x).filter(function(k){ return x[k] != null; }).sort().map(function(k){ return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x == null ? null : x);
  }
  var igual = function(a, b){ return canon(a) === canon(b); };

  /* Mezcla de 3 vías: base (lo último sincronizado), local (este celular) y remoto (la nube).
     - Si solo uno de los dos cambió algo, se queda ese cambio.
     - Si los dos cambiaron la misma lista (productos, historial, pedidos, los productos de una mesa…),
       se juntan: lo que agregó cada uno se conserva y lo que borró cada uno se borra.
     - Si los dos cambiaron el mismo dato suelto (ej. el nombre del negocio), gana la nube. */
  // 1.64.0: un producto de una mesa (sin id: { productId, qty, personId, history… }) se reconoce por su producto, su persona
  // y su mesa de origen, no por todo su contenido. Antes, si dos celulares agregaban Poker a la misma mesa casi al tiempo,
  // cada uno quedaba con un «Poker» distinto y la mezcla guardaba los dos: la mesa mostraba Poker ×4, ×1 y ×3 en renglones
  // separados. Ahora es UN renglón y se suman las cantidades que agregó cada celular.
  function esItem(x){ return !!(x && typeof x === 'object' && !Array.isArray(x) && x.id == null && x.productId != null && typeof x.qty === 'number'); }
  function claveDe(x){
    if(x && typeof x === 'object' && !Array.isArray(x) && x.id != null) return 'id:' + x.id;
    if(esItem(x)) return 'it:' + x.productId + '|' + (x.personId == null ? '' : x.personId) + '|' + (x.origen == null ? '' : x.origen) + '|' + (x.price == null ? '' : x.price);
    return 'v:' + canon(x);
  }
  // Lo que se agregó a un producto de la mesa desde la base (la parte nueva): cantidad y anotaciones nuevas.
  function soloLoNuevo(x, base){
    var q = x.qty - (base ? base.qty : 0); if(!(q > 0)) return null;
    var y = clonar(x); y.qty = q;
    if(base && Array.isArray(y.history) && Array.isArray(base.history)){ var vistos = {}; base.history.forEach(function(h){ vistos[canon(h)] = 1; }); y.history = y.history.filter(function(h){ return !vistos[canon(h)]; }); }
    return y;
  }
  var sinBase = false;   // la mezcla no tiene base (equipo recién instalado o copia perdida): no se puede saber qué sumó cada uno
  function fusionarItem(b, l, r){
    var out = fusionar(b || {}, l, r);
    // Las dos ventas suman (como el stock). Sin base, sumar contaría dos veces lo que ya estaba: se deja la mayor.
    out.qty = sinBase && !b ? Math.max(r.qty, l.qty) : r.qty + (l.qty - (b ? b.qty : 0));
    return out;
  }
  // Renglones repetidos del mismo producto (de antes de 1.64.0) se juntan en uno: misma cantidad total y mismas anotaciones.
  function juntarRepetidos(lista){
    if(!Array.isArray(lista) || !lista.some(esItem)) return lista;
    var out = [], pos = {};
    lista.forEach(function(x){
      if(!esItem(x)){ out.push(x); return; }
      var k = claveDe(x);
      if(pos[k] == null){ pos[k] = out.length; out.push(x); return; }
      var y = out[pos[k]] = clonar(out[pos[k]]);
      y.qty += x.qty; if(Array.isArray(x.history)) y.history = (Array.isArray(y.history) ? y.history : []).concat(x.history);
    });
    return out;
  }
  function unirListas(b, l, r){
    b = juntarRepetidos(Array.isArray(b) ? b : []); l = juntarRepetidos(l); r = juntarRepetidos(r);
    var kb = {}, kl = {}, kr = {}, mb = {}, ml = {};
    b.forEach(function(x){ var k = claveDe(x); kb[k] = 1; mb[k] = x; }); l.forEach(function(x){ var k = claveDe(x); kl[k] = 1; ml[k] = x; }); r.forEach(function(x){ kr[claveDe(x)] = 1; });
    var out = [];
    r.forEach(function(x){
      var k = claveDe(x);
      if(!(kb[k] && !kl[k])){ out.push(x); return; }
      // Este celular lo quitó (o cerró la cuenta): si allá le agregaron después, esa parte nueva se queda.
      if(esItem(x) && !igual(x, mb[k])){ var y = soloLoNuevo(x, mb[k]); if(y) out.push(y); }
    });
    l.forEach(function(x){
      var k = claveDe(x);
      if(!kb[k] && !kr[k]) out.push(x);                                                          // lo que agregó este celular
      else if(esItem(x) && kb[k] && !kr[k] && !igual(x, mb[k])){ var y = soloLoNuevo(x, mb[k]); if(y) out.push(y); }   // allá lo quitaron; aquí le agregaron
    });
    var porIdB = {}, porIdL = {};
    b.forEach(function(y){ if(y && y.id != null && !(String(y.id) in porIdB)) porIdB[String(y.id)] = y; });
    l.forEach(function(y){ if(y && y.id != null && !(String(y.id) in porIdL)) porIdL[String(y.id)] = y; });
    // Mismo elemento cambiado en uno o en los dos celulares: se mezcla campo por campo
    // (así el stock suma las dos ventas y cada cambio se conserva).
    return out.map(function(x){
      if(esItem(x)){ var k = claveDe(x), ib = mb[k], il = ml[k]; return (il && kr[k] && (ib || !igual(il, x))) ? fusionarItem(ib, il, x) : x; }
      if(!(x && x.id != null)) return x;
      var lb = porIdB[String(x.id)], ll = porIdL[String(x.id)];   // 1.99.26: por id con un índice (antes buscaba en toda la lista por cada elemento)
      return (lb && ll) ? fusionar(lb, ll, x) : x;
    });
  }
  // Contadores: si los dos celulares vendieron del mismo producto, se suman los dos movimientos
  // (stock 20 → aquí 18, allá 17 → queda 15), en vez de quedarse con uno solo.
  // 1.83.0: también las unidades de cada lote («q»), para que dos equipos que venden del mismo lote descuenten los dos.
  var CONTADORES = { stock: 1, stockMin: 0, q: 1 };
  // 1.82.1: ¿cambió un contador (el stock) de la base a «l», en cualquier parte de lo de adentro? Si los dos celulares
  // vendieron LO MISMO del mismo producto (los dos dejaron el stock en 19 de 20), los dos productos quedan idénticos y
  // antes se tomaba «son iguales: es el mismo cambio» → quedaba 19 y una venta no se descontaba del inventario. Ahora,
  // si cambió un contador, se mezcla campo por campo y se suman los dos movimientos (queda 18).
  function cambioContador(b, l){
    if(Array.isArray(l)){
      var bl = Array.isArray(b) ? b : [];
      for(var i = 0; i < l.length; i++){ var x = l[i]; if(!x || typeof x !== 'object' || x.id == null) continue;
        var y = null; for(var j = 0; j < bl.length; j++) if(bl[j] && bl[j].id === x.id){ y = bl[j]; break; }
        if(y && cambioContador(y, x)) return true; }
      return false;
    }
    if(!l || typeof l !== 'object' || !b || typeof b !== 'object') return false;
    for(var k in l){ if(!Object.prototype.hasOwnProperty.call(l, k)) continue;
      if(CONTADORES[k] && typeof l[k] === 'number' && typeof b[k] === 'number' && l[k] !== b[k]) return true;
      if(l[k] && typeof l[k] === 'object' && (k === 'products' || Array.isArray(l[k]) === false) && cambioContador(b[k], l[k])) return true; }
    return false;
  }
  function fusionar(b, l, r, k){
    if(CONTADORES[k] && typeof l === 'number' && typeof r === 'number' && typeof b === 'number' && l !== b && r !== b) return r + (l - b);
    if(igual(l, r) && !(l && typeof l === 'object' && cambioContador(b, l))) return clonar(r);
    if(igual(r, b)) return clonar(l);
    if(igual(l, b)) return clonar(r);
    if(Array.isArray(l) && Array.isArray(r)) return unirListas(b, l, r);
    if(l && r && typeof l === 'object' && typeof r === 'object'){
      var out = {}, ks = {};
      Object.keys(l).forEach(function(k){ ks[k] = 1; }); Object.keys(r).forEach(function(k){ ks[k] = 1; });
      var bb = (b && typeof b === 'object') ? b : {};
      Object.keys(ks).forEach(function(k){
        var enL = k in l, enR = k in r, enB = k in bb;
        if(enL && enR) out[k] = fusionar(bb[k], l[k], r[k], k);
        else if(enL && !enR){ if(!enB || !igual(l[k], bb[k])) out[k] = clonar(l[k]); }        // nuevo aquí (o borrado allá pero cambiado aquí)
        else if(!enL && enR){ if(!enB || !igual(r[k], bb[k])) out[k] = clonar(r[k]); }        // nuevo allá
      });
      return out;
    }
    return clonar(r);
  }

  // ---------- Conexión con la app ----------
  function datosApp(){ try{ return typeof window.ventoDatosActuales === 'function' ? window.ventoDatosActuales() : null; }catch(e){ return null; } }
  function aplicar(obj, respaldar){ return typeof window.ventoAplicarDatosNube === 'function' ? Promise.resolve(window.ventoAplicarDatosNube(obj, respaldar)) : Promise.resolve(); }
  var subiendo = false, bajando = false, otraVez = false, tSubir = null, tPoll = null, ultimoError = '';
  // 1.69.1: subir y bajar nunca al mismo tiempo (los dos ponen datos en la app). Si toca subir mientras se baja, se sube
  // apenas termine la bajada (antes, con la espera de 300 ms, casi nunca se cruzaban; ahora se sube a los 25 ms).
  var subirTrasBajar = false;
  function finBajar(){ bajando = false; if(subirTrasBajar){ subirTrasBajar = false; reintentar(0); } }
  // 1.99.16: lo guardado en este equipo estaba vacío o dañado («null») y la app arrancó con los datos de muestra
  // (window.__ventoDatosVacios lo pone loadData). Esos datos de muestra NUNCA se suben: antes la subida pisaba el negocio
  // de la nube («Tienda Vito» quedaba como «Cervecería»). Se baja la nube y manda ella.
  function vacioPendiente(){ return !!(window.__ventoDatosVacios && st.negocio && configurada() && enSede()); }
  function recuperarVacio(){
    if(subiendo || bajando){ remotoPendiente = true; return Promise.resolve(); }
    traza('vacio-recuperar', datosApp());
    st.sucio = false; guardarSt(); clearTimeout(tSubir);
    bajando = true; bajandoDesde = Date.now();
    aviso('☁️ Recuperando los datos de tu negocio desde la nube…');
    // Con punto de restauración: si sin internet se alcanzó a vender algo sobre los datos de muestra, queda en Respaldos.
    return bajar(true, true).then(function(){ window.__ventoDatosVacios = false; finBajar(); pintarEstado(); },
      function(e){ finBajar(); ultimoError = msgError(e); pintarEstado(); reintentar(luego()); });
  }
  // 1.68.1: cambiosN cuenta los guardados de la app: «sucio» solo se apaga si no hubo cambios mientras se subía (antes un
  // toque durante la subida quedaba marcado como subido). enNube = el texto de lo que la nube ya tiene de este equipo:
  // si no cambió nada, no se sube otra vez (evita subidas de eco que hacían esperar a los demás).
  var cambiosN = 0, enNubeTxt = '', enNubeDe = '', fallos = 0, remotoPendiente = false;
  // Diagnóstico (solo si una prueba pone window.__nubeTraza = []): qué hizo la sincronización y con qué datos.
  function traza(ev, obj, x){ try{ var T0 = window.__nubeTraza; if(!T0) return; T0.push({ ev: ev, t: Date.now(), q: obj && window.__nubeTrazaQ ? window.__nubeTrazaQ(obj) : null, v: st.version, n: cambiosN, x: x }); }catch(e){} }
  function reintentar(ms){ clearTimeout(tSubir); tSubir = setTimeout(subir, ms); }
  // Conflicto (otro equipo subió primero): se reintenta enseguida, con un poco de azar para no chocar otra vez.
  var pronto = function(){ return 150 + Math.floor(Math.random() * 450); };
  // Sin internet o servidor lento: 2 s, 4 s, 8 s… hasta 20 s (antes siempre 20 s).
  var luego = function(){ fallos++; return Math.min(T.reintento, 1000 * Math.pow(2, Math.min(fallos, 5))); };
  var subiendoDesde = 0, bajandoDesde = 0, trabadaAvisada = false;
  // 1.65.10: si subir o bajar lleva más de un minuto sin terminar, se suelta y se vuelve a intentar (y queda anotado
  // en los errores del equipo para el administrador, una vez por sesión).
  function destrabar(){
    var ahora = Date.now(), que = '';
    if(subiendo && ahora - subiendoDesde > T.trabada){ subiendo = false; otraVez = false; que = 'subir'; }
    if(bajando && ahora - bajandoDesde > T.trabada){ bajando = false; que = que ? que + ' y bajar' : 'bajar'; }
    if(!que) return false;
    if(!trabadaAvisada){ trabadaAvisada = true; try{ window.ventoError && window.ventoError('otro', 'La sincronización estaba trabada (' + que + '): se soltó sola', { sucio: !!st.sucio, version: st.version || 0 }, 'nube-trabada'); }catch(e){} }
    if(st.sucio){ clearTimeout(tSubir); tSubir = setTimeout(subir, 50); }
    return true;
  }
  function aviso(t){ try{ window.showToast && window.showToast(t, 5000); }catch(e){} }
  function pintarEstado(){ try{ var el = document.getElementById('nubeEstadoAj'); if(el) el.textContent = textoEstado(); }catch(e){} pintarPunto(); }
  // 1.69.0: 🟢 indicador de sincronización a la vista (arriba, junto a «Salir»): ✓ al día · ⏳ subiendo · ⚠️ sin internet.
  // Así el mesero sabe si su pedido ya llegó a los otros equipos sin ir a Ajustes. Tocarlo dice el detalle.
  function estadoSync(){
    if(!configurada() || !st.negocio || !enSede()) return { k: 'off' };
    var sinRed = typeof navigator !== 'undefined' && navigator.onLine === false;
    if(sinRed || (ultimoError && !subiendo)) return { k: 'mal', sucio: !!st.sucio, error: sinRed ? 'sin internet' : ultimoError };
    if(st.sucio || subiendo) return { k: 'sube' };
    return { k: 'ok', ultimo: st.ultimo || 0 };
  }
  function pintarPunto(){
    try{
      var fila = document.getElementById('topActionsRow'); if(!fila) return;
      var b = document.getElementById('nubePunto');
      var e = estadoSync();
      if(e.k === 'off'){ if(b) b.hidden = true; return; }
      if(!b){
        b = document.createElement('button'); b.type = 'button'; b.id = 'nubePunto'; b.className = 'top-pill nube-punto'; b.setAttribute('data-novocab', '');
        b.addEventListener('click', function(){ var x = estadoSync(); aviso(x.k === 'ok' ? '✓ Todo al día con tus otros equipos' + (x.ultimo ? ' (' + new Date(x.ultimo).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }) + ')' : '') + '.'
          : x.k === 'sube' ? '⏳ Enviando tus cambios a los otros equipos…' : '⚠️ ' + (x.error === 'sin internet' ? 'Sin internet' : 'No se pudo sincronizar (' + x.error + ')') + (x.sucio ? '. Lo que hagas queda guardado aquí y se envía solo al volver.' : '.')); if(x.k === 'mal' && st.sucio) subir(); });
        fila.insertBefore(b, fila.firstChild);
        if(!document.getElementById('nubePuntoCss')){ var c = document.createElement('style'); c.id = 'nubePuntoCss';
          c.textContent = '.nube-punto{min-width:34px;font-weight:800}.nube-punto[data-k="ok"]{color:#15803d}.nube-punto[data-k="sube"]{color:#b45309}.nube-punto[data-k="mal"]{color:#dc2626}.nube-punto[hidden]{display:none}';
          document.head.appendChild(c); }
      }
      b.hidden = false; b.dataset.k = e.k;
      b.textContent = e.k === 'ok' ? '✓' : e.k === 'sube' ? '⏳' : '⚠️';
      var t = e.k === 'ok' ? 'Al día con tus otros equipos' : e.k === 'sube' ? 'Enviando cambios…' : 'Sin sincronizar: ' + e.error;
      b.title = t; b.setAttribute('aria-label', t);
    }catch(x){}
  }
  try{ window.addEventListener('online', pintarPunto); window.addEventListener('offline', pintarPunto); }catch(e){}
  function textoEstado(){
    if(!configurada()) return 'Sin configurar: todo se guarda solo en este celular.';
    if(!st.negocio) return st.email ? 'Conectado como ' + st.email + ' · elige o crea un negocio.' : 'Configurada · nadie ha entrado en este celular.';
    return '🔐 ' + st.negocio.nombre + ' · ' + (st.email || '') + ' (' + ROLES[st.negocio.rol] + ')' + (st.sucio ? ' · cambios por subir…' : ' · al día') + (st.ultimo ? ' · ' + new Date(st.ultimo).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) : '') + (ultimoError ? ' · ⚠️ ' + ultimoError : '');
  }
  var ROLES0 = { dueno: 'dueño', admin: 'administrador', cajero: 'cajero', mesero: 'mesero', empleado: 'empleado' };
  // El «empleado» se llama según el negocio (vendedor, médico, barbero…): lo dice index.html (window.ventoRolNombre).
  var ROLES = new Proxy(ROLES0, { get: function(o, k){ try{ if(window.ventoRolNombre){ var t = window.ventoRolNombre(k); if(t) return String(t).toLowerCase(); } }catch(e){} return o[k] || String(k); } });
  function opcionesRol(sel, conAdmin){
    return ['empleado', 'mesero', 'cajero'].concat(conAdmin ? ['admin'] : []).map(function(r){
      var t = ROLES[r]; return '<option value="' + r + '"' + (sel === r ? ' selected' : '') + '>' + esc(t.charAt(0).toUpperCase() + t.slice(1)) + (r === 'admin' ? ' (segundo administrador)' : '') + '</option>'; }).join('');
  }

  // El negocio de la nube va atado al negocio de ESTE celular con el que se conectó (puede haber varios en
  // un mismo celular): si se abre otro, no se sube ni se baja nada hasta volver al suyo.
  function sedeActual(){ try{ return localStorage.getItem('bar-current-sede') || 'default'; }catch(e){ return 'default'; } }
  function enSede(){ return !st.sede || st.sede === sedeActual(); }
  function cambio(){                     // la app acaba de guardar
    if(!st.negocio || !configurada() || !enSede()) return;
    if(vacioPendiente()){ clearTimeout(tSubir); tSubir = setTimeout(subir, 300); return; }   // 1.99.16: primero se baja la nube
    cambiosN++; traza('cambio', datosApp());
    st.sucio = true; guardarSt(); pintarEstado();
    clearTimeout(tSubir); tSubir = setTimeout(subir, SUBIR_MS);
  }
  // Sube una FOTO exacta de los datos (no el objeto vivo): lo que se toca mientras viaja ya no queda en la «base» como si
  // la nube lo tuviera (eso hacía que una suma se perdiera o se contara dos veces en la siguiente mezcla).
  // 1.69.0: lo que el servidor NO deja cambiar a un empleado sin permiso (precios, nombres, costos y recetas de productos;
  // permisos del equipo; funciones del negocio). Si el empleado lo cambió, el servidor lo deja como estaba (D2), pero su
  // celular seguía mostrando lo que él puso: ahora, después de subir, ese celular vuelve a bajar lo que quedó.
  function protegidoDe(d){
    if(!d) return '';
    return canon({ p: (d.products || []).map(function(p){ return p ? [p.id, p.name, p.price, p.cost, p.receta || null] : null; }),
      e: d.permisosEquipo || null, m: d.modulos || null, r: d.recetasBloquear || null });
  }
  var esEquipo = function(){ var r = st.negocio && st.negocio.rol; return !!r && r !== 'dueno' && r !== 'admin'; };
  function revisarRevertido(foto){
    return leerNube().then(function(n){
      if(!n || protegidoDe(n.datos) === protegidoDe(foto)) return;
      traza('revertido', n.datos, n.version);
      st.version = n.version; guardarSt(); enNubeTxt = '';
      return aplicarProtegido(n.datos).then(function(){ aviso('🔒 Algunos cambios (precios, productos o permisos) solo los puede hacer el dueño: quedaron como estaban.'); return basePut(n.datos, n.version); });
    }).catch(function(){});
  }
  function subirFoto(version){
    // 1.99.16: al abrir la app la copia de referencia solo está en IndexedDB: se lee antes de subir, para que la red de
    // seguridad («se borraron los datos de este equipo») funcione también en la primera subida después de abrir.
    if(!(baseMem && baseMemDe === negId()) && st.negocio && baseLeidaDe !== negId()){
      var de = negId(), bt = baseTarde; baseLeidaDe = de;
      return base('get').then(function(b){
        baseTarde = bt;
        if(de !== negId()) return null;                     // se cambió de negocio mientras se leía: no se sube nada aquí
        if(b && !(baseMem && baseMemDe === negId())){ baseMem = b; baseMemDe = de; baseVer = -1; }
        return subirFoto0(version);
      });
    }
    return subirFoto0(version);
  }
  var baseLeidaDe = '';
  function subirFoto0(version){
    var d = datosApp(); if(!d) return Promise.resolve(null);
    var txt = JSON.stringify(d), n0 = cambiosN;
    if(txt === enNubeTxt && enNubeDe === negId() && version === (st.version || 0)){ traza('igual', d); if(cambiosN === n0){ st.sucio = false; guardarSt(); } return Promise.resolve('igual'); }
    var foto = JSON.parse(txt);
    // 📱 1.81.4: los ajustes de ESTE equipo (modo fácil, animación de fondo, vista de las mesas) no se suben: en la nube queda lo
    // que ya había y los otros equipos siguen con los suyos. Sin copia de la nube (negocio nuevo), van tal cual.
    if(baseMem && baseMemDe === negId()) (window.ventoCamposEquipo || []).forEach(function(k){
      if(Object.prototype.hasOwnProperty.call(baseMem, k)) foto[k] = baseMem[k]; else delete foto[k];
    });
    // 1.72.0: red de seguridad. Si lo que se va a subir perdió más de la mitad de las ventas de la copia de referencia
    // (el celular borró sus datos por falta de espacio, se limpió el almacenamiento con la sesión abierta…), NO se sube:
    // borraría las ventas y las cuentas de todos. Se vuelven a bajar los datos de la nube (con punto de restauración).
    if(baseMem && baseMemDe === negId() && vaciado(baseMem, foto)){
      traza('vaciado', foto, version); st.sucio = false; guardarSt();
      try{ window.ventoError && window.ventoError('nube', 'Los datos de este equipo se habían borrado: no se subieron y se bajaron de la nube', { ventasCopia: (baseMem.history || []).length, ventasAqui: (foto.history || []).length }, 'nube-vaciado'); }catch(e){}
      aviso('⚠️ Los datos de este equipo se habían borrado. No se tocó la nube: se volvieron a bajar tus datos.');
      setTimeout(function(){ if(subiendo || bajando) return; bajando = true; bajandoDesde = Date.now(); bajar(true, true).then(finBajar, finBajar); }, 0);
      return Promise.resolve('vaciado');
    }
    traza('subir', foto, version);
    var tocoProtegido = esEquipo() && (!baseMem || protegidoDe(foto) !== protegidoDe(baseMem));
    // 1.69.0: si la base es la versión de la nube que se va a reemplazar, solo viajan las partes que cambiaron.
    var cambios = null;
    if(!partesNo && baseMem && baseMemDe === negId() && baseVer === version){
      try{ cambios = cambiosDe(baseMem, foto); }catch(e){ cambios = null; }
      if(cambios && !Object.keys(cambios).length){ enNubeTxt = txt; enNubeDe = negId(); if(cambiosN === n0){ st.sucio = false; guardarSt(); } traza('igual', foto); return Promise.resolve('igual'); }
      if(cambios && JSON.stringify(cambios).length > txt.length * 0.6) cambios = null;   // casi todo cambió: va completo
    }
    var envio = cambios
      ? rpc('guardar_cambios', { p_negocio: st.negocio.id, p_cambios: cambios, p_version: version }).catch(function(e){
          if(noExiste(e)){ partesNo = true; return rpc('guardar_datos', { p_negocio: st.negocio.id, p_datos: foto, p_version: version }); }
          throw e;
        })
      : rpc('guardar_datos', { p_negocio: st.negocio.id, p_datos: foto, p_version: version });
    if(cambios) traza('subir-partes', foto, Object.keys(cambios));
    return envio
      .then(function(v){
        traza('subido', foto, v); st.version = v; if(cambiosN === n0) st.sucio = false; st.ultimo = Date.now(); ultimoError = ''; fallos = 0; enNubeTxt = txt; enNubeDe = negId(); guardarSt(); avisarOtros(v);
        return basePut(foto, v).then(function(){ if(tocoProtegido) return revisarRevertido(foto); });
      });
  }
  function subir(){
    if(!st.negocio || !enSede()) return Promise.resolve();
    if(vacioPendiente()) return recuperarVacio();
    if(subiendo){ otraVez = true; return Promise.resolve(); }
    if(bajando){ subirTrasBajar = true; return Promise.resolve(); }
    if(!datosApp()) return Promise.resolve();
    subiendo = true; subiendoDesde = Date.now(); pintarPunto();
    return subirFoto(st.version || 0)
      .catch(function(e){
        if(/conflicto/.test(String(e && e.message))) return mezclarConNube();
        ultimoError = msgError(e); reintentar(luego());
      })
      .then(function(){
        subiendo = false; pintarEstado();
        if(otraVez){ otraVez = false; return subir(); }
        // Mientras se subía llegó el aviso de otro equipo: se revisa YA (antes había que esperar a la siguiente vuelta).
        if(remotoPendiente){ remotoPendiente = false; revisarNube(); }
      });
  }
  function leerNube(){ return leerCambios().then(function(x){ return x || leerTodo(); }); }
  function leerTodo(){
    parchesSeguidos = 0;
    return conTiempo(cliente().then(function(c){ return c.from('datos_negocio').select('datos,version').eq('negocio_id', st.negocio.id).single(); }), T.rpc, 'leer')
      .then(function(r){ if(r.error) throw r.error; return r.data; });
  }
  function mezclarConNube(){
    return Promise.all([leerNube(), baseGet()]).then(function(x){
      var nube = x[0], b = x[1], local = datosApp();
      sinBase = !b;
      var mezcla; try{ mezcla = (b && local && vaciado(b, local)) ? registrosNuevos(local, nube.datos) : fusionar(b, local, nube.datos); }finally{ sinBase = false; }
      traza('mezcla', mezcla, { b: b && window.__nubeTrazaQ ? window.__nubeTrazaQ(b) : null, l: window.__nubeTrazaQ ? window.__nubeTrazaQ(local) : null, r: window.__nubeTrazaQ ? window.__nubeTrazaQ(nube.datos) : null, vr: nube.version });
      st.version = nube.version; guardarSt();
      return aplicarProtegido(mezcla).then(function(){
        // 1.68.1: este equipo ya tiene lo de la nube: esa es la base nueva. Antes, si la subida volvía a chocar (varios
        // celulares a la vez), la siguiente mezcla usaba la base vieja y sumaba otra vez lo que ya se había juntado.
        baseMem = nube.datos; baseMemDe = negId(); baseVer = nube.version; enNubeTxt = '';
        return subirFoto(nube.version);
      });
      // (sin aviso: los datos de los celulares se juntan solos, en silencio — el dueño pidió quitar esos avisos)
    }).catch(function(e){
      if(/conflicto/.test(String(e && e.message))){ st.sucio = true; guardarSt(); reintentar(pronto()); return; }
      ultimoError = msgError(e); reintentar(luego());
    });
  }
  // 1.59.2: bajar los datos de la nube NUNCA pisa lo que este equipo tocó y todavía no subió. Antes, si se agregaba
  // algo (una venta, un producto) justo mientras llegaban los datos de otro equipo, se perdía: la bajada lo pisaba.
  //  • Primero se guarda lo pendiente de la app (1.58.1 guarda un instante después de cada toque).
  //  • Si este equipo tiene cambios sin subir, se JUNTAN con los de la nube (mezclarConNube), no se pisan.
  //  • Si se toca algo mientras se aplican los datos, también se junta (aplicarProtegido).
  // reemplazar=true (celular nuevo, cambiar de negocio, restaurar un respaldo): la nube manda, como siempre.
  function guardarPendiente(){ try{ return Promise.resolve(window.ventoGuardarYa && window.ventoGuardarYa()).catch(function(){}); }catch(e){ return Promise.resolve(); } }
  function bajar(respaldarLocal, reemplazar){
    return leerNube().then(function(n){
      return guardarPendiente().then(function(){
        if(!reemplazar && st.sucio) return subir();     // hay cambios de este equipo: se suben y, si chocan, se mezclan
        // 1.68.1: mientras bajaba, este equipo subió algo más nuevo: lo bajado ya es viejo y no se pone encima.
        if(!reemplazar && (subiendo || n.version <= (st.version || 0))){ traza('bajada-vieja', n.datos, n.version); remotoPendiente = true; return; }
        traza('bajar', n.datos, { vr: n.version, local: window.__nubeTrazaQ ? window.__nubeTrazaQ(datosApp()) : null });
        st.version = n.version; st.sucio = false; st.ultimo = Date.now(); ultimoError = ''; guardarSt();
        var n0 = cambiosN;
        traza('aplicando', null, n.version);
        return (reemplazar ? aplicar(n.datos, respaldarLocal === true) : aplicarProtegido(n.datos, respaldarLocal === true)).then(function(){ traza('aplicado', null, n.version);
          // Solo se da por «igual a la nube» si nada se tocó mientras se ponían los datos (si no, eso hay que subirlo).
          var d = datosApp(); enNubeTxt = (st.sucio || cambiosN !== n0) ? '' : (d ? JSON.stringify(d) : ''); enNubeDe = negId();
          return basePut(n.datos, n.version);
        });
      });
    });
  }
  // Pone los datos de la nube SIN perder lo que se toque mientras tanto. Lo que se toca mientras se ponen cae en la copia
  // de antes (d0): se junta con lo que llegó y se vuelve a poner, otra vez protegido. 1.68.1: sin tope de vueltas (antes,
  // con un negocio grande y toques seguidos, la última vuelta se ponía sin protección y ese toque se perdía); cada vuelta
  // solo ocurre si de verdad se tocó algo, así que termina cuando se deja de tocar. (Después de leer lo guardado, la
  // carga de los datos no hace pausas: en la copia nueva no alcanza a caer ningún toque.)
  function aplicarProtegido(remoto, respaldar){
    var d0 = datosApp(), foto = null;
    try{ foto = d0 ? JSON.stringify(d0) : null; }catch(e){}
    return aplicar(remoto, respaldar).then(function(){
      var viejo = false;
      try{ viejo = !!(d0 && foto !== null && d0 !== datosApp() && JSON.stringify(d0) !== foto); }catch(e){}
      if(!viejo) return;
      var m = fusionar(JSON.parse(foto), d0, remoto);
      traza('tocado', m);
      cambiosN++; st.sucio = true; guardarSt();
      return aplicarProtegido(m, false).then(function(){ reintentar(SUBIR_MS); });
    });
  }
  function revisarNube(){
    destrabar();
    if(subiendo || bajando){ remotoPendiente = true; return; }
    if(!st.negocio || !configurada() || document.hidden || !enSede() || sinSesion()) return;
    if(vacioPendiente()){ recuperarVacio(); return; }
    conTiempo(cliente().then(function(c){ return c.from('datos_negocio').select('version').eq('negocio_id', st.negocio.id).maybeSingle(); }), T.rpc, 'revisar')
      .then(function(r){
        if(r.error) throw r.error;
        if(!r.data){ ultimoError = 'ya no eres miembro de este negocio'; pintarEstado(); return; }
        if(r.data.version > (st.version || 0)){
          if(st.sucio) return subir();
          if(bajando) return;
          bajando = true; bajandoDesde = Date.now();
          return bajar().then(function(){ avisoBajada(); }).then(function(){ finBajar(); }, function(e){ finBajar(); throw e; })
            .then(function(){ if(remotoPendiente){ remotoPendiente = false; revisarNube(); } });
        }
      }).catch(function(e){ ultimoError = msgError(e); pintarEstado(); });
  }
  // «Datos al día con tus otros equipos»: ya no se avisa (el dueño lo pidió); los datos se actualizan solos, en silencio.
  function avisoBajada(){ }

  // ---------- Canal en vivo: «hay datos nuevos» llega a los demás equipos al instante ----------
  // Solo viaja el número de versión (nunca los datos): el equipo que lo recibe los baja con su sesión.
  var canal = null, canalDe = '';
  function abrirCanal(){
    if(!st.negocio || canalDe === st.negocio.id) return;
    var id = st.negocio.id;
    cliente().then(function(c){
      if(!c.channel || !st.negocio || st.negocio.id !== id) return;
      try{ if(canal) c.removeChannel(canal); }catch(e){}
      canalDe = id;
      canal = c.channel('vento-datos-' + id, { config: { broadcast: { self: false } } })
        // Otro equipo guardó: si aquí no hay nada por subir, se baja de una (sin preguntar antes la versión: un viaje menos).
        .on('broadcast', { event: 'version' }, function(m){ var v = m && m.payload && m.payload.v; traza('aviso', null, v); if(v && v <= (st.version || 0)) return;
          if(v && !st.sucio && !subiendo && !bajando && enSede()){ bajando = true; bajandoDesde = Date.now(); bajar().then(function(){ avisoBajada(); }, function(){ revisarNube(true); }).then(function(){ finBajar(); }); return; }
          revisarNube(true); })
        .on('broadcast', { event: 'archivo' }, function(m){ var k = m && m.payload && m.payload.k; if(k) archivoCambiado(k); })
        // 1.68.1: si el canal en vivo se cae (cambio de wifi a datos), se vuelve a abrir en la siguiente revisión.
        .subscribe(function(estado){ if(estado === 'SUBSCRIBED') canalVivo = true; if(estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT' || estado === 'CLOSED'){ canalVivo = false; if(canalDe === id) canalDe = ''; } });
    }).catch(function(){});
  }
  function avisarOtros(v){ try{ if(canal) canal.send({ type: 'broadcast', event: 'version', payload: { v: v } }); }catch(e){} }
  function avisarArchivo(k){ try{ if(canal) canal.send({ type: 'broadcast', event: 'archivo', payload: { k: k } }); }catch(e){} }

  var oyendo = false;
  function arrancar(){
    clearInterval(tPoll);
    if(!st.negocio || !configurada()) return;
    var vuelta = 0;
    // 1.99.97: antes se preguntaba la versión cada 1 s (cada 3 s con el aviso al instante): unas 72.000 consultas al día
    // con 2 celulares, y la nube se pasó del plan. El aviso al instante (canal) ya trae cada versión nueva; revisar es el
    // respaldo: cada 30 s con el canal, cada 10 s sin él, cada 60 s con la app en segundo plano. Al volver a la pantalla,
    // al recuperar internet o al guardar se revisa enseguida (como antes).
    tPoll = setInterval(function(){ vuelta++; destrabar(); var cada = document.hidden ? POLL_OCULTA_S : canalVivo ? POLL_CANAL_S : POLL_SIN_CANAL_S; if(vuelta % cada) return; revisarNube(); archivosPendientes(); if(!canalDe) abrirCanal(); }, POLL_SIN_CANAL_MS);
    if(!oyendo){             // una sola vez (antes se sumaban escuchas en cada arranque)
      oyendo = true;
      document.addEventListener('visibilitychange', function(){ if(!document.hidden) revisarNube(); });
      // 2.0.39: tras fallar, la librería se queda 60 s sin volver a pedir el permiso, aunque la señal ya haya vuelto (el negocio
      // tardaba hasta 50 s en ponerse al día). Volvió el internet: se le quita esa pausa y se renueva enseguida.
      window.addEventListener('online', function(){ try{ if(sb && sb.auth && sb.auth.lastRefreshFailure) sb.auth.lastRefreshFailure = null; }catch(e){} if(st.sucio) subir(); else revisarNube(); archivosPendientes(); });
    }
    abrirCanal(); pintarPunto();
    setTimeout(function(){ if(st.sucio) subir(); else revisarNube(); archivosPendientes(); }, 1500);
  }

  // ---------- Fotos y archivos del negocio ----------
  // clave: «foto/<id producto>», «rec/<id>» (facturas escaneadas, recibos), «rcpt/<id>» (comprobantes de pago).
  // Si no hay internet al guardar, quedan en cola (en este equipo) y se suben solas después.
  var K_PEND = 'vento_nube_arch_pend', oyentesArch = [];
  function claveOk(k){ return String(k || '').replace(/[^A-Za-z0-9_./:-]/g, '_').slice(0, 120); }
  function enNube(){ return !!(st.negocio && configurada() && enSede()); }
  function pendKv(op, k, v){
    return new Promise(function(ok){
      try{
        var abrir = idb ? Promise.resolve(idb) : new Promise(function(a, b){ var r = indexedDB.open('vento-nube', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('kv'); }; r.onsuccess = function(){ idb = r.result; a(idb); }; r.onerror = b; });
        abrir.then(function(db){
          var tx = db.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore('kv'), key = 'arch_' + k;
          var q = op === 'get' ? s.get(key) : op === 'del' ? s.delete(key) : s.put(v, key);
          q.onsuccess = function(){ ok(op === 'get' ? q.result || null : true); }; q.onerror = function(){ ok(null); };
        }, function(){ ok(null); });
      }catch(e){ ok(null); }
    });
  }
  function archivoSubir(clave, datos){
    if(!enNube() || !datos) return Promise.resolve(false);
    var k = claveOk(clave), neg = st.negocio.id;
    return rpc('guardar_archivo', { p_negocio: neg, p_clave: k, p_datos: String(datos) })
      .then(function(){ var p = lsGet(K_PEND, {}); if(p[k]){ delete p[k]; lsSet(K_PEND, p); pendKv('del', k); } avisarArchivo(k); return true; })
      .catch(function(e){
        if(/archivo_grande|clave_invalida|sin_permiso/.test(String(e && e.message))) return false;
        var p = lsGet(K_PEND, {}); p[k] = { n: neg, b: 0, t: Date.now() }; lsSet(K_PEND, p);
        return pendKv('put', k, { b: false, d: String(datos) }).then(function(){ return false; });
      });
  }
  function archivoBorrar(clave){
    if(!enNube()) return Promise.resolve(false);
    var k = claveOk(clave), neg = st.negocio.id;
    return rpc('borrar_archivo', { p_negocio: neg, p_clave: k }).then(function(){ avisarArchivo(k); return true; })
      .catch(function(){ var p = lsGet(K_PEND, {}); p[k] = { n: neg, b: 1, t: Date.now() }; lsSet(K_PEND, p); return pendKv('put', k, { b: true }).then(function(){ return false; }); });
  }
  function archivoBajar(clave){
    if(!enNube()) return Promise.resolve(null);
    var k = claveOk(clave), neg = st.negocio.id;
    return cliente().then(function(c){ return c.from('archivos_negocio').select('datos').eq('negocio_id', neg).eq('clave', k).maybeSingle(); })
      .then(function(r){ if(r.error) throw r.error; return r.data ? r.data.datos : null; })
      .catch(function(){ return null; });
  }
  var subiendoPend = false;
  function archivosPendientes(){
    if(!enNube() || subiendoPend) return;
    var p = lsGet(K_PEND, {}), ks = Object.keys(p).filter(function(k){ return p[k].n === st.negocio.id; });
    if(!ks.length) return;
    subiendoPend = true;
    var sig = function(i){
      if(i >= ks.length){ subiendoPend = false; return; }
      var k = ks[i];
      pendKv('get', k).then(function(x){
        if(!x){ var q = lsGet(K_PEND, {}); delete q[k]; lsSet(K_PEND, q); return; }
        return x.b ? archivoBorrar(k) : archivoSubir(k, x.d);
      }).then(function(){ sig(i + 1); }, function(){ subiendoPend = false; });
    };
    sig(0);
  }
  function archivoCambiado(k){ oyentesArch.forEach(function(f){ try{ f(k); }catch(e){} }); }
  function alCambiarArchivo(f){ if(typeof f === 'function') oyentesArch.push(f); }

  // ---------- Cuentas y negocios ----------
  function registrar(email, pass, nombre){
    return cliente().then(function(c){ return c.auth.signUp({ email: email, password: pass, options: { data: { nombre: nombre || '' }, emailRedirectTo: volverBase() } }); })
      .then(function(r){ if(r.error) throw r.error; st.email = email; st.nombre = nombre || ''; guardarSt(); return !!(r.data && r.data.session); });
  }
  function entrar(email, pass){
    return cliente().then(function(c){ return c.auth.signInWithPassword({ email: email, password: pass }); })
      .then(function(r){ if(r.error) throw r.error; st.email = email; guardarSt(); return true; });
  }
  // ---------- Entrar con Google (Gmail) ----------
  // ¿El servidor tiene Google activado? (Supabase → Authentication → Providers → Google; lo configura el flujo «Servidor ORDEVA».)
  var googleOk = null;
  function googleDisponible(){
    if(googleOk !== null) return Promise.resolve(googleOk);
    if(!configurada()) return Promise.resolve(false);
    var c = cfg();
    return fetch(c.url.replace(/\/+$/, '') + '/auth/v1/settings', { headers: { apikey: c.key } }).then(function(r){ return r.json(); })
      .then(function(j){ googleOk = !!(j && j.external && j.external.google); return googleOk; }).catch(function(){ return false; });
  }
  // 2.0.37: en la app de Android, Google no deja entrar dentro de la app: la página se abre en el navegador del celular
  // (Clientes.abrirFuera) y Google vuelve con «vento://abrir?…#access_token=…», que la app abre otra vez en ORDEVA.
  // «gs» es una marca de un solo uso: solo se acepta la vuelta de Google que ESTE equipo pidió (un enlace falso no entra).
  var GS = 'vento-google-gs';
  function conGoogle(){
    var a = new Uint8Array(16); crypto.getRandomValues(a);
    var gs = Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
    try{ localStorage.setItem(GS, JSON.stringify({ s: gs, t: Date.now() })); }catch(e){}
    var enApp = !!window.VentoAndroid;
    var vuelta = (enApp ? 'vento://abrir' : volverBase()) + '?nubegoogle=1&gs=' + gs;
    return cliente().then(function(c){ return c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: vuelta, queryParams: { prompt: 'select_account' } } }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  // ¿Esta vuelta de Google la pidió este equipo hace menos de 15 minutos? (se gasta al revisarla)
  function marcaGoogleOk(gs){
    var m = null; try{ m = JSON.parse(localStorage.getItem(GS) || 'null'); localStorage.removeItem(GS); }catch(e){}
    return !!(gs && m && m.s === gs && Date.now() - (m.t || 0) < 15 * 60000);
  }
  // Al volver de Google: la app guardó el permiso (y lo quitó de la dirección); aquí se abre la sesión con él.
  function volvioDeGoogle(){
    var g = null, err = '';
    try{ g = JSON.parse(sessionStorage.getItem('vento-google') || 'null'); err = sessionStorage.getItem('vento-google-err') || ''; sessionStorage.removeItem('vento-google'); sessionStorage.removeItem('vento-google-err'); }catch(e){}
    if(err) return Promise.reject(new Error(err));
    if(!g || !g.a) return Promise.resolve(false);
    if(!marcaGoogleOk(g.gs)) return Promise.reject(new Error('Esa entrada con Google no la pidió este equipo. Toca otra vez «Continuar con Google».'));
    return cliente().then(function(c){ return c.auth.setSession({ access_token: g.a, refresh_token: g.r || '' }); }).then(function(r){
      if(r.error) throw r.error;
      var u = r.data && r.data.user; if(!u || !u.email) throw new Error('Google no devolvió el correo.');
      st.email = String(u.email).toLowerCase(); st.nombre = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || st.nombre || ''; guardarSt();
      return true;
    });
  }

  // Dirección de la app para los enlaces del correo (siempre la carpeta de ORDEVA, nunca una página que no existe).
  function volverBase(){ return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  // ---------- Código por correo (recuperar contraseña) ----------
  // Supabase manda al correo un código de 6 números (plantilla «Magic Link» con {{ .Token }}, la configura el
  // flujo «Servidor ORDEVA»). Con ese código se comprueba que la persona es dueña del correo.
  function codigoCorreo(email, volverA){
    var o = { shouldCreateUser: true, emailRedirectTo: volverA || volverBase() };
    return cliente().then(function(c){ return c.auth.signInWithOtp({ email: email, options: o }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  // ---------- Entrar fácil con un código (sin contraseña): al correo o por mensaje de texto ----------
  // Solo para cuentas que YA existen (shouldCreateUser:false): para cuentas nuevas está «Crear cuenta».
  function celularE164(t){
    var d = String(t || '').replace(/[^\d+]/g, '');
    if(/^\+/.test(d)) return d;
    d = d.replace(/\D/g, '');
    if(/^3\d{9}$/.test(d)) return '+57' + d;            // celular de Colombia sin el 57
    if(/^57\d{10}$/.test(d)) return '+' + d;
    return d ? '+' + d : '';
  }
  // volverA: a dónde lleva el enlace que también trae el correo (por defecto entra de una: «?nubecodigo=1»).
  function codigoEntrar(dest, porCelular, volverA){
    if(porCelular) return cliente().then(function(c){ return c.auth.signInWithOtp({ phone: celularE164(dest), options: { shouldCreateUser: false, channel: 'sms' } }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
    var email = String(dest || '').trim().toLowerCase();
    return cliente().then(function(c){ return c.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false, emailRedirectTo: volverA || (volverBase() + '?nubecodigo=1') } }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  // Comprueba el código y abre la sesión de esa cuenta. Devuelve { email, negocios } (el propio primero).
  function entrarConCodigo(dest, codigo, porCelular){
    var token = String(codigo || '').replace(/\D/g, ''), email = porCelular ? '' : String(dest || '').trim().toLowerCase();
    var antes = porCelular ? (st.email ? salir() : Promise.resolve()) : soltarOtra(email);
    return antes.then(cliente).then(function(c){
      return c.auth.verifyOtp(porCelular ? { phone: celularE164(dest), token: token, type: 'sms' } : { email: email, token: token, type: 'email' });
    }).then(function(r){ return sesionAbierta(r, email); });
  }
  // Tocó el enlace del correo del código: la sesión llega en la dirección (la página la guardó y la quitó de ahí).
  function entrarConEnlace(acceso, refresco){
    return (st.email ? salir() : Promise.resolve()).then(cliente).then(function(c){ return c.auth.setSession({ access_token: acceso, refresh_token: refresco || '' }); })
      .then(function(r){ return sesionAbierta(r, ''); });
  }
  function sesionAbierta(r, email){
    if(r.error) throw r.error;
    var u = r.data && (r.data.user || (r.data.session && r.data.session.user));
    var correo = String((u && u.email) || email || '').toLowerCase();
    if(!correo) throw new Error('Ese celular no está unido a una cuenta con correo. Entra con tu correo y contraseña, y únelo en Ajustes → Negocio.');
    if(st.email !== correo){ st = { email: correo }; guardarSt(); }
    claveVista(correo, undefined);                 // entró con un código: la contraseña que tenga ahora es la que vale
    return misNegocios().then(function(l){ return { email: correo, negocios: (l || []).slice().sort(function(a, b){ return (a.rol === 'dueno' ? 0 : 1) - (b.rol === 'dueno' ? 0 : 1); }) }; });
  }
  // ¿El servidor manda mensajes de texto? (Supabase → Auth → Phone, lo activa el flujo «Servidor ORDEVA» con Twilio)
  var celOk = null;
  function celularDisponible(){
    if(celOk !== null) return Promise.resolve(celOk);
    if(!configurada()) return Promise.resolve(false);
    var c = cfg();
    return fetch(c.url.replace(/\/+$/, '') + '/auth/v1/settings', { headers: { apikey: c.key } }).then(function(r){ return r.json(); })
      .then(function(j){ celOk = !!(j && j.external && j.external.phone); return celOk; }).catch(function(){ return false; });
  }
  // Unir el celular a la cuenta (con la sesión abierta): llega un código por SMS y con él queda unido.
  function celularUnir(tel){
    return cliente().then(function(c){ return c.auth.updateUser({ phone: celularE164(tel) }); }).then(function(r){ if(r.error) throw r.error; return true; });
  }
  function celularConfirmar(tel, codigo){
    return cliente().then(function(c){ return c.auth.verifyOtp({ phone: celularE164(tel), token: String(codigo || '').replace(/\D/g, ''), type: 'phone_change' }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  function celularDeCuenta(){
    return cliente().then(function(c){ return c.auth.getUser(); }).then(function(r){ var u = r && r.data && r.data.user; return u && u.phone ? '+' + String(u.phone).replace(/^\+/, '') : ''; }).catch(function(){ return ''; });
  }
  // Cuenta de ORDEVA Nube: enlace para poner contraseña nueva.
  function enlaceClave(email, volverA){
    return cliente().then(function(c){ return c.auth.resetPasswordForEmail(email, { redirectTo: volverA || (volverBase() + '?nubeclave=1') }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  // El enlace del correo trae un permiso (access_token). Se le pregunta al servidor de quién es (así no se
  // puede inventar uno), se cambia la contraseña con él y después se cierra.
  function api(ruta, token, metodo, cuerpo){
    var c = cfg();
    return fetch(c.url.replace(/\/+$/, '') + '/auth/v1/' + ruta, { method: metodo || 'GET', headers: { apikey: c.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined })
      .then(function(r){ return r.text().then(function(t){ var j = {}; try{ j = JSON.parse(t); }catch(e){} if(!r.ok) throw new Error(j.msg || j.message || j.error_description || ('Error ' + r.status)); return j; }); });
  }
  function correoDeEnlace(token){ return api('user', token).then(function(u){ if(!u || !u.email) throw new Error('El enlace no es válido.'); return String(u.email).toLowerCase(); }); }
  function claveConEnlace(token, pass){
    return api('user', token, 'PUT', { password: pass }).then(function(){
      // Los equipos que seguían abiertos con esta cuenta cierran la sesión (si falla, la contraseña ya quedó).
      var c = cfg();
      return fetch(c.url.replace(/\/+$/, '') + '/rest/v1/rpc/perfil_guardar', { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p: { clave_nueva: true } }) }).catch(function(){});
    }).then(function(){ return true; });
  }
  function soltarEnlace(token){ return api('logout?scope=local', token, 'POST').catch(function(){}); }
  function verificarCorreo(email, codigo){
    return cliente().then(function(c){ return c.auth.verifyOtp({ email: email, token: String(codigo || '').replace(/\D/g, ''), type: 'email' }); })
      .then(function(r){ if(r.error) throw r.error; return true; });
  }
  // 1.60.0: al cambiar la contraseña, los OTROS equipos abiertos con esta cuenta cierran la sesión (perfil_guardar
  // marca la hora y avisa en vivo). Este equipo anota la hora nueva como vista para no sacarse a sí mismo.
  var K_CLAVE = 'vento-clave-vista', cambiandoClave = 0;
  function claveVista(email, valor){
    email = String(email || '').trim().toLowerCase(); var m = lsGet(K_CLAVE, {});
    if(arguments.length > 1){ if(valor === undefined) delete m[email]; else m[email] = valor || ''; lsSet(K_CLAVE, m); }
    return m[email];
  }
  function nuevaClave(pass){
    cambiandoClave++;
    return cliente().then(function(c){ return c.auth.updateUser({ password: pass }); }).then(function(r){
      if(r.error) throw r.error;
      return rpc('perfil_guardar', { p: { clave_nueva: true } }).then(function(p){ if(p && st.email) claveVista(st.email, claveMarca(p)); }, function(){});
    }).then(function(){ cambiandoClave--; return true; }, function(e){ cambiandoClave--; throw e; });
  }
  // Lo que cada equipo compara: la hora de la contraseña y (1.61.0) la de «cerrar sesión en todos los equipos».
  // Sin lo segundo queda igual que en 1.60.0 (así los equipos que ya lo tenían anotado no salen solos).
  function claveMarca(p){ return String((p && p.clave_puesta_en) || '') + (p && p.sesiones_cerradas_en ? '|' + p.sesiones_cerradas_en : ''); }
  // 1.61.0: «🚪 Cerrar sesión en todos mis otros equipos» (este sigue adentro). La contraseña no cambia.
  function cerrarOtrasSesiones(){
    cambiandoClave++;
    return rpc('perfil_guardar', { p: { cerrar_sesiones: true } }).then(function(p){ if(p && st.email) claveVista(st.email, claveMarca(p)); return true; })
      .then(function(r){ cambiandoClave--; return r; }, function(e){ cambiandoClave--; throw e; });
  }
  // Tras comprobar un correo para recuperar una cuenta del celular: si no se usa ORDEVA Nube, se cierra esa sesión.
  function soltarSesion(){ if(st.email) return Promise.resolve(); return cliente().then(function(c){ return c.auth.signOut({ scope: 'local' }); }).catch(function(){}); }
  function salir(){
    clearInterval(tPoll);
    try{ if(canal && sb) sb.removeChannel(canal); }catch(e){} canal = null; canalDe = '';
    var p = st.sucio ? subir() : Promise.resolve();
    saliendoAdrede = true;
    // 2.0.38: «local» = solo este equipo. Sin decirlo, la librería cerraba la cuenta en TODOS los equipos (salir en el celular
    // sacaba al computador). Para cerrar los demás está «Cerrar sesión en todos mis otros equipos».
    return p.then(function(){ return cliente(); }).then(function(c){ return c.auth.signOut({ scope: 'local' }); }).catch(function(){})
      .then(function(){
        try{ var k = llaveSesion(); if(k) localStorage.removeItem(k); }catch(e){}   // sin internet la librería la dejaba guardada
        // 1.99.16: lo que queda en este equipo sigue siendo de ese negocio: se anota, para que al entrar con OTRA cuenta
        // no se mezcle con la suya ni se suba como si fuera de ella (app/04h authVinculoCuenta).
        if(st.negocio) lsSet(K_PREVIO, { id: st.negocio.id, sede: st.sede || sedeActual(), t: Date.now() });
        st = {}; guardarSt(); pintarEstado(); saliendoAdrede = false;
      });
  }
  var K_PREVIO = 'vento_nube_previo';
  function previo(){ var p = lsGet(K_PREVIO, null); return p && p.id ? p : null; }
  function misNegocios(){ return rpc('mis_negocios'); }
  function crearNegocio(nombre){
    // 1.72.4: una FOTO de los datos al mandarlos (antes eran los datos vivos de la app). La copia de referencia se tomaba al
    // responder el servidor: lo que cambió mientras tanto (p. ej. el canal de pedidos del QR, que se anota al abrir) quedaba
    // en la referencia como si ya estuviera en la nube, la subida por partes no lo mandaba nunca y el canal no quedaba
    // protegido en el servidor. Ahora la referencia es lo que de verdad se mandó y lo que cambió después se sube.
    var d = clonar(datosApp() || {}), n0 = cambiosN;
    return rpc('crear_negocio', { p_nombre: nombre || d.businessName || 'Mi negocio', p_datos: d, p_nombre_usuario: st.nombre || null })
      .then(function(id){
        var cambio = cambiosN !== n0 || !igual(datosApp() || {}, d);
        st.negocio = { id: id, nombre: nombre || d.businessName || 'Mi negocio', rol: 'dueno' }; st.sede = sedeActual(); st.version = 1; st.sucio = cambio; st.ultimo = Date.now(); guardarSt();
        return basePut(d, 1).then(function(){ if(cambio) reintentar(50); });
      })
      .then(function(){ arrancar(); });
  }
  function elegir(n){
    st.negocio = { id: n.id, nombre: n.nombre, rol: n.rol }; st.sede = sedeActual(); st.version = 0; guardarSt();
    return bajar(true, true).then(function(){ arrancar(); });
  }

  // ---------- Cuenta con correo desde la pantalla de entrada ----------
  // La cuenta vive en la nube, no en el celular: un correo es UNA sola cuenta, y en cualquier celular donde
  // se entre con ella se ve el mismo negocio (con los mismos datos, sincronizados).
  function soltarOtra(email){            // en este celular había abierta otra cuenta de la nube: se cierra (no se borra nada)
    return st.email && st.email !== email ? salir() : Promise.resolve();
  }
  function crearCuenta(email, pass, nombre){
    email = String(email || '').trim().toLowerCase();
    return soltarOtra(email).then(cliente).then(function(c){ return c.auth.signUp({ email: email, password: pass, options: { data: { nombre: nombre || '' }, emailRedirectTo: volverBase() } }); })
      .then(function(r){
        if(r.error) throw r.error;
        var u = r.data && r.data.user;
        // Si el servidor pide confirmar el correo, Supabase no dice «ya existe»: devuelve un usuario sin identidades.
        if(!(r.data && r.data.session) && u && Array.isArray(u.identities) && !u.identities.length) throw new Error('User already registered');
        st = { email: email, nombre: nombre || '' }; guardarSt();
        return { sesion: !!(r.data && r.data.session) };
      });
  }
  // ¿Esta contraseña todavía es la de la cuenta? true / false (cambió en otro equipo o la cambió el soporte).
  // Sin internet u otro problema: error (y la app no hace nada).
  function verificarClave(email, pass){
    email = String(email || '').trim().toLowerCase();
    return cliente().then(function(c){ return c.auth.signInWithPassword({ email: email, password: pass }); })
      .then(function(r){ if(r.error){ if(/invalid login credentials/i.test(String(r.error.message || ''))) return false; throw r.error; } claveVista(email, undefined); return true; });
  }
  // Entra a la cuenta y devuelve sus negocios (el primero es el que más le conviene: el suyo propio).
  function entrarCuenta(email, pass){
    email = String(email || '').trim().toLowerCase();
    var misma = st.email === email;
    return soltarOtra(email).then(cliente).then(function(c){ return c.auth.signInWithPassword({ email: email, password: pass }); })
      .then(function(r){
        if(r.error) throw r.error;
        if(!misma){ st = { email: email }; guardarSt(); }
        claveVista(email, undefined);              // la contraseña de ahora: lo que diga el servidor desde aquí es lo visto
        return misNegocios();
      })
      .then(function(l){ return (l || []).slice().sort(function(a, b){ return (a.rol === 'dueno' ? 0 : 1) - (b.rol === 'dueno' ? 0 : 1); }); });
  }
  // Conecta el negocio de la nube con el de este celular. reemplazar=true (celular nuevo o sin nada propio):
  // se bajan los datos de la nube. Si no: se juntan los dos (lo de cada lado se conserva) y se sube la mezcla.
  function vincular(n, reemplazar){
    st.negocio = { id: n.id, nombre: n.nombre, rol: n.rol }; st.sede = sedeActual(); st.version = 0; guardarSt();
    if(reemplazar) return bajar(true, true).then(function(){ arrancar(); });
    // 1.70.1: «entré en otro celular y se me reiniciaron las cuentas». Al volver a entrar en un equipo que ya tenía la
    // cuenta, su copia (vieja) se juntaba con la nube SIN copia de referencia: las cantidades se sumaban (3 + 4 = 7
    // Águilas), las cuentas ya cobradas volvían a aparecer, y esa mezcla se subía y pisaba a todos los equipos.
    // Ahora:
    //  • con la copia de referencia de este equipo (lo último que sincronizó con ese negocio, guardada aunque se haya
    //    cerrado la sesión): mezcla de 3 vías de verdad → solo se conserva lo que este equipo cambió y la nube no tiene;
    //  • sin ella: manda la nube; de este equipo solo se agregan las ventas, cierres, compras y gastos que la nube no
    //    tiene (nunca se pierde una venta hecha sin internet).
    // Antes de poner los datos queda un punto de restauración local («antes de la nube»), como siempre.
    var local = datosApp();
    return Promise.all([leerTodo(), base('get')]).then(function(x){
      var nube = x[0], b = x[1], mezcla;
      // 1.72.0: «abro mi cuenta en otro dispositivo (Samsung) y no carga los datos ni las cuentas». Si los datos de este
      // equipo se reiniciaron (se limpió el almacenamiento, se reinstaló…) pero quedó su copia de referencia, la mezcla de
      // 3 vías lo tomaba como «este equipo borró todo» y BORRABA las cuentas y las ventas de la nube y de los demás.
      // Ahora, si los datos de aquí parecen reiniciados frente a la copia, manda la nube (y solo se agregan los registros
      // de aquí que la nube no tiene).
      var reiniciado = !!(local && b && pareceReiniciado(b, local));
      if(!local) mezcla = nube.datos;
      else if(b && !reiniciado) mezcla = fusionar(b, local, nube.datos);
      else mezcla = registrosNuevos(local, nube.datos);
      // 1.99.15: «se perdieron los productos inventariados». Sin copia de referencia mandaba la nube también en los
      // productos: un equipo con su inventario que se vinculaba a una cuenta cuyo negocio en la nube tenía otros (o
      // pocos) productos los perdía. Ahora los productos y categorías de este equipo que la nube no tiene se agregan.
      // Solo el dueño o el administrador suman productos (no el celular de un empleado), y solo si de verdad no hay copia
      // de referencia (si leerla tardó demasiado, no: podrían volver productos que se borraron en la nube).
      var agregados = (!b && !baseTarde && local && (n.rol === 'dueno' || n.rol === 'admin')) ? unirCatalogo(mezcla, local) : 0;
      traza('vincular', mezcla, { conBase: !!b, reiniciado: reiniciado, vr: nube.version, productosDeAqui: agregados });
      st.version = nube.version; st.sucio = !!agregados; guardarSt();
      return aplicarProtegido(mezcla, true).then(function(){
        baseMem = nube.datos; baseMemDe = negId(); baseVer = nube.version; enNubeTxt = '';
        return basePut(nube.datos, nube.version);
      }).then(function(){
        var d = datosApp();
        if(d && !igual(d, nube.datos)){ cambiosN++; st.sucio = true; guardarSt(); }   // lo propio de este equipo se sube (por partes)
      });
    }).then(function(){ arrancar(); });
  }
  // ¿Los datos de este equipo se reiniciaron frente a su copia de referencia? (faltan muchas ventas o productos que la copia
  // tenía, o tenía cuentas abiertas y aquí no queda ninguna sin que se haya registrado una venta nueva).
  function pareceReiniciado(b, l){
    var ids = function(x){ var o = {}, n = 0; (Array.isArray(x) ? x : []).forEach(function(y){ if(y && y.id != null && !o[y.id]){ o[y.id] = 1; n++; } }); return { o: o, n: n }; };
    var falta = function(A, B){ if(!A.n) return 0; var k = 0; Object.keys(A.o).forEach(function(v){ if(!B.o[v]) k++; }); return k / A.n; };
    var Hb = ids(b.history), Hl = ids(l.history), Pb = ids(b.products), Pl = ids(l.products);
    if(falta(Hb, Hl) > 0.3 || falta(Pb, Pl) > 0.5) return true;
    var abiertas = function(d){ var t = (d && d.tables) || {}; return Object.keys(t).filter(function(k){ return t[k] && (t[k].items || []).length; }).length; };
    var nuevas = Object.keys(Hl.o).some(function(v){ return !Hb.o[v]; });
    return abiertas(b) > 0 && abiertas(l) === 0 && !nuevas;
  }
  // Red de seguridad al subir: faltan más de la mitad de las ventas que la copia tenía (con al menos 3). En el uso normal
  // las ventas se borran de a una; perder la mitad de golpe es que se borraron los datos del equipo.
  function vaciado(b, l){
    var hb = (b && Array.isArray(b.history)) ? b.history : [], hl = (l && Array.isArray(l.history)) ? l.history : [];
    var ids = {}, n = 0; hb.forEach(function(x){ if(x && x.id != null && !ids[x.id]){ ids[x.id] = 1; n++; } });
    if(n < 3) return false;
    var hay = 0; hl.forEach(function(x){ if(x && ids[x.id]){ hay++; ids[x.id] = 0; } });
    // 1.99.16: las ventas ANULADAS a propósito (data.anuladas) no cuentan como «se borraron».
    (l && Array.isArray(l.anuladas) ? l.anuladas : []).forEach(function(a){ if(a && a.tipo === 'venta' && a.ventaId != null && ids[a.ventaId]){ hay++; ids[a.ventaId] = 0; } });
    return (n - hay) / n > 0.5;
  }
  // 🚫 1.99.1: una venta ANULADA (data.anuladas, tipo 'venta') no puede seguir en history: si otro equipo todavía la tenía,
  // se quita. Vive aquí (este archivo carga primero) para existir cuando la app abre sus datos o aplica los de la nube.
  // 1.99.55: lo mismo con una factura de proveedor anulada (tipo 'compra'): sale de purchases y de los movimientos de inventario.
  function quitarAnuladas(d){
    if(!d || !Array.isArray(d.anuladas) || !d.anuladas.length) return 0;
    var ids = {}, fids = {}, hayF = false, n = 0, antes;
    d.anuladas.forEach(function(a){ if(!a) return; if(a.tipo === 'venta' && a.ventaId != null) ids[String(a.ventaId)] = 1; else if(a.tipo === 'compra' && a.compraId != null){ fids[String(a.compraId)] = 1; hayF = true; } });
    if(Array.isArray(d.history)){ antes = d.history.length; d.history = d.history.filter(function(h){ return !(h && h.id != null && ids[String(h.id)]); }); n += antes - d.history.length; }
    if(hayF && Array.isArray(d.purchases)){ antes = d.purchases.length; d.purchases = d.purchases.filter(function(p){ return !(p && p.id != null && fids[String(p.id)]); }); n += antes - d.purchases.length; }
    if(hayF && Array.isArray(d.inventarioMov)) d.inventarioMov = d.inventarioMov.filter(function(m){ return !(m && m.compraId != null && fids[String(m.compraId)]); });
    return n;
  }
  window.ventoQuitarAnuladas = quitarAnuladas;
  // 1.99.15: productos y categorías de este equipo que la nube no tiene (por id, y sin repetir un producto con el mismo
  // nombre). No se agregan los de muestra que la app pone al crear el negocio (id «prod-…»). Devuelve cuántos productos.
  function unirCatalogo(destino, local){
    var n = 0, norm = function(t){ return String(t || '').trim().toLowerCase(); }, usadas = {};
    if(!Array.isArray(local.products) || !local.products.length) return 0;
    // Nombres que se vendieron en este equipo: un producto de muestra que el dueño SÍ usa (lo vendió o le puso stock) se queda.
    var vendidos = {}; (Array.isArray(local.history) ? local.history : []).forEach(function(h){ (h && Array.isArray(h.items) ? h.items : []).forEach(function(it){ if(it && it.name) vendidos[norm(it.name)] = 1; }); });
    var P = Array.isArray(destino.products) ? destino.products : (destino.products = []);
    var ids = {}, nombres = {}; P.forEach(function(x){ if(x){ if(x.id != null) ids[x.id] = 1; if(x.name) nombres[norm(x.name)] = 1; } });
    var nuevos = [];
    local.products.forEach(function(x){
      if(!x || x.id == null || ids[x.id] || (x.name && nombres[norm(x.name)])) return;
      if(/^prod-/.test(String(x.id)) && typeof x.stock !== 'number' && !vendidos[norm(x.name)]) return;   // de muestra y sin usar
      var y = clonar(x); P.push(y); nuevos.push(y); ids[x.id] = 1; if(x.name) nombres[norm(x.name)] = 1; n++;
      if(y.categoryId != null) usadas[y.categoryId] = 1;
    });
    // Categorías: solo las que usan los productos agregados; se emparejan por nombre con las de la nube (las plantillas
    // repiten ids como «cat-p1» con nombres distintos según el negocio).
    if(n && Array.isArray(local.categories)){
      var C = Array.isArray(destino.categories) ? destino.categories : (destino.categories = []);
      var porId = {}, porNombre = {}; C.forEach(function(c){ if(c){ if(c.id != null) porId[c.id] = c; if(c.name) porNombre[norm(c.name)] = c; } });
      var cambio = {};
      local.categories.forEach(function(c){
        if(!c || c.id == null || !usadas[c.id]) return;
        var mismo = porNombre[norm(c.name)];
        if(mismo){ if(mismo.id !== c.id) cambio[c.id] = mismo.id; return; }                 // ya está (por nombre): se usa la de la nube
        var nc = clonar(c);
        if(porId[c.id]) nc.id = 'cat-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);   // mismo id, otro nombre
        C.push(nc); porId[nc.id] = nc; if(nc.name) porNombre[norm(nc.name)] = nc; if(nc.id !== c.id) cambio[c.id] = nc.id;
      });
      nuevos.forEach(function(y){ if(y.categoryId != null && cambio[y.categoryId]) y.categoryId = cambio[y.categoryId]; });
    }
    return n;
  }
  // Sin copia de referencia: los datos de la nube + los registros de este equipo que la nube no tiene (por id).
  var REGISTROS = ['history', 'closures', 'purchases', 'contab', 'anuladas'];   // 1.99.1: + las ventas anuladas
  function registrosNuevos(local, nube){
    var out = clonar(nube);
    REGISTROS.forEach(function(k){
      var L = Array.isArray(local[k]) ? local[k] : [], R = Array.isArray(out[k]) ? out[k] : [];
      var ids = {}; R.forEach(function(x){ if(x && x.id != null) ids[x.id] = 1; });
      var nuevos = L.filter(function(x){ return x && x.id != null && !ids[x.id]; });
      if(!nuevos.length) return;
      var junto = R.concat(clonar(nuevos));
      if(k === 'history' || k === 'closures'){   // lo más reciente primero, como en la app
        var t = function(x){ var v = new Date(x.date || x.at || 0).getTime(); return isFinite(v) ? v : 0; };
        junto.sort(function(a, b2){ return t(b2) - t(a); });
      }
      out[k] = junto;
    });
    try{ quitarAnuladas(out); }catch(e){}   // una anulada no vuelve como vendida
    return out;
  }
  function conectado(email){ return !!(st.negocio && st.email === String(email || '').trim().toLowerCase()); }
  function unirse(codigo, nombre){
    return rpc('unirse_con_codigo', { p_codigo: codigo, p_nombre: nombre || st.nombre || null })
      .then(function(id){ return misNegocios().then(function(l){ var n = (l || []).find(function(x){ return x.id === id; }); if(!n) throw new Error('No se encontró el negocio.'); return elegir(n, true); }); });
  }
  function invitar(rol){ return rpc('crear_invitacion', { p_negocio: st.negocio.id, p_rol: rol }); }
  function miembros(){ return cliente().then(function(c){ return c.from('miembros').select('usuario_id,rol,nombre,email').eq('negocio_id', st.negocio.id).order('creado_en'); }).then(function(r){ if(r.error) throw r.error; return r.data; }); }
  function quitar(uid){ return rpc('quitar_miembro', { p_negocio: st.negocio.id, p_usuario: uid }); }
  function cambiarRol(uid, rol){ return rpc('cambiar_rol', { p_negocio: st.negocio.id, p_usuario: uid, p_rol: rol }); }
  function respaldos(){ return cliente().then(function(c){ return c.from('respaldos').select('id,version,creado_en').eq('negocio_id', st.negocio.id).order('creado_en', { ascending: false }).limit(48); }).then(function(r){ if(r.error) throw r.error; return r.data; }); }
  function restaurar(id){ return rpc('restaurar_respaldo', { p_respaldo: id }).then(function(){ return bajar(false, true); }); }
  function linkConfig(){ var c = cfg(); return location.origin + location.pathname + '#nube=' + encodeURIComponent(btoa(c.url + '|' + c.key)); }

  // ---------- Ventana «ORDEVA Nube» ----------
  var esc = function(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ov = null, alEntrar = null;
  function abrir(opts){
    opts = opts || {}; alEntrar = opts.alEntrar || null;
    if(!ov){
      ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'nubeOv';
      ov.innerHTML = '<div class="modal nube-modal" role="dialog" aria-label="Mi cuenta y mi equipo"><div class="nube-h"><h2 id="nubeTit">👥 Mi cuenta y mi equipo</h2><button type="button" class="btn-ghost" data-n="cerrar">Cerrar</button></div><div id="nubeCuerpo"></div><div class="nube-msg" id="nubeMsg"></div></div>';
      document.body.appendChild(ov);
      var css = document.createElement('style');
      css.textContent = '#nubeOv{z-index:10050}#nubeOv .nube-modal{max-width:460px;width:100%}.nube-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.nube-h h2{margin:0}' +
        '#nubeCuerpo{display:flex;flex-direction:column;gap:10px;margin-top:10px}#nubeCuerpo label{display:flex;flex-direction:column;gap:4px;font-size:13px}' +
        '#nubeCuerpo input,#nubeCuerpo select{padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--surface-2,transparent);color:inherit;font:inherit;font-size:16px}' +
        '.nube-fila{display:flex;gap:8px;flex-wrap:wrap}.nube-fila>*{flex:1}.nube-p{font-size:13px;color:var(--ink-soft);margin:0;line-height:1.45}.nube-msg{min-height:20px;margin-top:10px;font-size:14px}' +
        '.nube-li{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:14px;overflow-wrap:anywhere}.nube-li small{color:var(--ink-soft)}' +
        '.nube-cod{font:800 26px/1.2 monospace;letter-spacing:.12em;text-align:center;padding:10px;border:2px dashed var(--amber,#f59e0b);border-radius:12px}' +
        '.nube-google{display:flex;align-items:center;justify-content:center;gap:10px;min-height:48px;border-radius:12px;border:1px solid #dadce0;background:#fff;color:#1f1f1f;font:600 15px/1 inherit;cursor:pointer}.nube-google[hidden]{display:none}';
      document.head.appendChild(css);
      ov.addEventListener('click', function(e){ if(e.target === ov || (e.target.closest && e.target.closest('[data-n="cerrar"]'))) cerrar(); });
    }
    ov.classList.add('show'); pintar();
  }
  function cerrar(){ if(ov) ov.classList.remove('show'); pintarEstado(); }
  function msg(t, mal){ var m = document.getElementById('nubeMsg'); if(m){ m.textContent = t || ''; m.style.color = mal ? 'var(--brick,#e11d48)' : ''; } }
  function ocupado(b, si){ if(b){ b.disabled = si; if(si){ b.dataset.t = b.textContent; b.textContent = '⏳ …'; } else if(b.dataset.t) b.textContent = b.dataset.t; } }
  function accion(btn, fn){ msg(''); ocupado(btn, true); return Promise.resolve().then(fn).catch(function(e){ msg(msgError(e), true); }).then(function(){ ocupado(btn, false); }); }
  function q(id){ return document.getElementById(id); }

  // Ojo: pintar() borra el mensaje; los avisos de «✅ listo» van DESPUÉS de pintar().
  function pintar(){
    var c = q('nubeCuerpo'); if(!c) return; msg('');
    if(!configurada()){
      var cf = cfg();
      c.innerHTML = '<p class="nube-p">Para tener <b>usuarios</b> y usar el mismo negocio en <b>varios celulares</b>, conecta ORDEVA a tu base de datos gratuita de Supabase. Los pasos están en <a href="https://github.com/cristhianlujan45-blip/ORDEVA/blob/claude/nuevo-repo-correcciones-xacdbz/nube/LEEME.md" target="_blank" rel="noopener">nube/LEEME.md</a> (5 minutos).</p>' +
        '<label>Project URL<input id="nubeUrl" placeholder="https://xxxx.supabase.co" value="' + esc(cf.url) + '" autocapitalize="none" spellcheck="false"></label>' +
        '<label>Clave pública (anon / publishable key)<input id="nubeKey" placeholder="eyJhbGciOi… o sb_publishable_…" value="' + esc(cf.key) + '" autocapitalize="none" spellcheck="false"></label>' +
        '<button type="button" class="btn-primary" id="nubeGuardarCfg">Guardar y continuar</button>' +
        '<p class="nube-p">⚠️ Nunca pegues aquí la «service_role» / «secret key»: esa es privada.</p>';
      q('nubeGuardarCfg').onclick = function(){
        var u = q('nubeUrl').value.trim().replace(/\/+$/, ''), k = q('nubeKey').value.trim();
        if(!/^https:\/\/[\w.-]+$/.test(u)) return msg('La dirección debe empezar por https:// (la copias de Supabase → Project Settings → API).', true);
        if(/service_role|sb_secret_/i.test(k) || (function(){ try{ return JSON.parse(atob(k.split('.')[1])).role === 'service_role'; }catch(e){ return false; } })()) return msg('Esa es la clave SECRETA (service_role). Usa la pública (anon / publishable).', true);
        if(k.length < 20) return msg('Pega la clave pública completa.', true);
        lsSet(K_CFG, { url: u, key: k }); sb = null; pintar();
      };
      return;
    }
    if(!st.email){
      c.innerHTML = '<button type="button" class="nube-google" id="nubeGoogle" hidden><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuar con Google</button>' +
        '<p class="nube-p">Entra con el correo de tu cuenta de ORDEVA. ¿Te invitaron a un negocio? Crea tu cuenta aquí y después escribe el código que te dio el dueño.</p>' +
        '<label>Correo<input id="nubeEmail" type="email" autocomplete="username" autocapitalize="none"></label>' +
        '<label>Contraseña<input id="nubePass" type="password" autocomplete="current-password"></label>' +
        '<label>Tu nombre (solo para crear la cuenta)<input id="nubeNombre" autocomplete="name" placeholder="Ej: Ana"></label>' +
        '<div class="nube-fila"><button type="button" class="btn-primary" id="nubeEntrar">Entrar</button><button type="button" class="btn-ghost" id="nubeCrear">Crear cuenta</button></div>' +
        '<button type="button" class="auth-link" id="nubeOlvide">¿Olvidaste tu contraseña? Te mando un enlace al correo</button>' +
        '';
      googleDisponible().then(function(ok){ var gb = q('nubeGoogle'); if(gb){ gb.hidden = !ok; gb.onclick = function(){ accion(gb, conGoogle); }; } });
      var datos = function(){ return { e: q('nubeEmail').value.trim().toLowerCase(), p: q('nubePass').value, n: q('nubeNombre').value.trim() }; };
      q('nubeEntrar').onclick = function(){ var d = datos(); if(!d.e || !d.p) return msg('Escribe tu correo y contraseña.', true); accion(this, function(){ return entrar(d.e, d.p).then(pintar); }); };
      q('nubeCrear').onclick = function(){ var d = datos(); if(!d.e || d.p.length < 6) return msg('Escribe tu correo y una contraseña de al menos 6 caracteres.', true);
        accion(this, function(){ return registrar(d.e, d.p, d.n).then(function(conSesion){ if(conSesion) pintar(); else { st = {}; guardarSt(); pintar(); msg('✅ Cuenta creada. Revisa tu correo para confirmarla y luego toca «Entrar».'); } }); }); };
      q('nubeOlvide').onclick = function(){
        var e = q('nubeEmail').value.trim().toLowerCase();
        if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return msg('Escribe arriba tu correo y vuelve a tocar aquí.', true);
        accion(this, function(){ return enlaceClave(e, volverBase() + '?nubeclave=1').then(function(){
          msg('📧 Te mandé un enlace a ' + e + ' (revisa también «Spam»). Ábrelo desde este celular: ORDEVA te pide la contraseña nueva.');
        }); });
      };
      return;
    }
    if(!st.negocio){
      c.innerHTML = '<p class="nube-p">Conectado como <b>' + esc(st.email) + '</b>.</p><div id="nubeLista" class="nube-p">Buscando tus negocios…</div>' +
        '<p class="nube-p"><b>¿Te invitaron a un negocio?</b> Escribe el código que te dio el dueño:</p>' +
        '<div class="nube-fila"><input id="nubeCodigo" placeholder="Código de invitación" autocapitalize="characters" maxlength="12"><button type="button" class="btn-primary" id="nubeUnirme">Unirme</button></div>' +
        '<button type="button" class="btn-ghost" id="nubeSubirEste">🏪 Es mi negocio: crearlo con los datos de este celular</button>' +
        '<button type="button" class="auth-link" id="nubeSalir">Cerrar sesión</button>';
      misNegocios().then(function(l){
        var box = q('nubeLista'); if(!box) return;
        if(!l || !l.length){ box.textContent = 'Todavía no perteneces a ningún negocio: únete con el código que te dieron o crea el tuyo.'; return; }
        box.innerHTML = '<b>Tus negocios:</b>' + l.map(function(n, i){ return '<div class="nube-li"><span>' + esc(n.nombre) + ' <small>· ' + ROLES[n.rol] + '</small></span><button type="button" class="btn-ghost" data-elegir="' + i + '">Usar este</button></div>'; }).join('');
        box.querySelectorAll('[data-elegir]').forEach(function(b){ b.onclick = async function(){
          var n = l[+b.dataset.elegir], txt = 'Se cargarán en este celular los datos de «' + n.nombre + '». Lo que hay ahora en este celular se reemplaza (queda un punto de restauración local). ¿Seguir?';
          if(!(await siNo({ icon: '☁️', title: '¿Usar «' + n.nombre + '» en este celular?', message: 'Lo que hay ahora en este celular se reemplaza por los datos de ese negocio (queda un punto de restauración local).', confirmText: 'Sí, usar este' }, txt))) return;
          accion(b, function(){ return elegir(n).then(function(){ pintar(); msg('✅ Listo: este celular ya usa «' + n.nombre + '».'); entrarApp(); }); });
        }; });
      }).catch(function(e){ var box = q('nubeLista'); if(box) box.textContent = msgError(e); });
      q('nubeSubirEste').onclick = async function(){ var d = datosApp() || {}; var nom = await pedir({ icon: '🏪', title: 'Nombre de tu negocio', message: 'Así lo verá tu equipo cuando lo invites.', value: d.businessName || 'Mi negocio', confirmText: 'Crear negocio' }, 'Nombre de tu negocio:', d.businessName || 'Mi negocio'); if(!nom || !nom.trim()) return;
        accion(this, function(){ return crearNegocio(nom.trim()).then(function(){ pintar(); msg('✅ Listo: tu negocio quedó en tu cuenta. Ahora invita a tu equipo.'); entrarApp(); }); }); };
      q('nubeUnirme').onclick = function(){ var cod = q('nubeCodigo').value.trim(); if(!cod) return msg('Escribe el código que te dio el dueño.', true);
        accion(this, function(){ return unirse(cod, st.nombre).then(function(){ pintar(); msg('✅ Te uniste a «' + st.negocio.nombre + '».'); entrarApp(); }); }); };
      q('nubeSalir').onclick = function(){ accion(this, function(){ return salir().then(pintar); }); };
      return;
    }
    var manda = st.negocio.rol === 'dueno' || st.negocio.rol === 'admin';
    // Sin «nube» a la vista: los datos se guardan solos en la cuenta de ORDEVA. Aquí solo la cuenta y el equipo
    // (invitar, roles, quitar). Lo técnico (sincronizar, respaldos, base de datos) es del administrador de ORDEVA.
    c.innerHTML = '<p class="nube-p">🔐 <b>' + esc(st.negocio.nombre) + '</b> · ' + esc(st.email || '') + ' · ' + esc(ROLES[st.negocio.rol]) + '<br><small>Tus datos se guardan solos en tu cuenta de ORDEVA y se ven al instante en todos tus celulares.</small></p>' +
      (manda ? '<p class="nube-p"><b>Invitar a alguien de tu equipo:</b></p><div class="nube-fila"><select id="nubeRolInv">' + opcionesRol('empleado', st.negocio.rol === 'dueno') + '</select><button type="button" class="btn-primary" id="nubeInvitar">➕ Invitar</button></div><div id="nubeInvRes"></div>' : '') +
      '<div id="nubeMiembros" class="nube-p">Cargando el equipo…</div>' +
      '<div class="nube-fila"><button type="button" class="btn-ghost" id="nubeSalir">🚪 Cerrar sesión</button></div>';
    if(manda){
      q('nubeInvitar').onclick = function(){ var rol = q('nubeRolInv').value; accion(this, function(){ return invitar(rol).then(function(cod){
        q('nubeInvRes').innerHTML = '<p class="nube-p">Código para un <b>' + esc(ROLES[rol]) + '</b> (un solo uso, vence en 7 días):</p><div class="nube-cod">' + esc(cod) + '</div><p class="nube-p">La persona abre ORDEVA en su celular → «👥 Me invitaron a un negocio» → crea su cuenta → escribe este código.' +
          (rol === 'admin' ? ' Como segundo administrador maneja el negocio, pero TODO lo que haga queda en tu «📜 Actividad del equipo» y no puede verla ni borrarla.' : ' Solo verá lo de su trabajo y lo que tú le permitas en «👥 Permisos del equipo».') + '</p>'; }); }); };
    }
    miembros().then(function(l){
      var b = q('nubeMiembros'); if(!b) return;
      b.innerHTML = '<b>Equipo (' + l.length + '):</b>' + l.map(function(m){
        var yo = m.email === st.email, puede = !yo && m.rol !== 'dueno' && (st.negocio.rol === 'dueno' || (st.negocio.rol === 'admin' && (m.rol === 'cajero' || m.rol === 'mesero' || m.rol === 'empleado')));
        return '<div class="nube-li"><span>' + esc(m.nombre || m.email || 'Sin nombre') + ' <small>· ' + esc(m.email || '') + ' · ' + esc(ROLES[m.rol]) + (yo ? ' · tú' : '') + '</small></span>' +
          (puede && st.negocio.rol === 'dueno' ? '<select data-rol="' + esc(m.usuario_id) + '">' + opcionesRol(m.rol, true) + '</select>' : '') +
          (puede ? '<button type="button" class="btn-ghost" data-quitar="' + esc(m.usuario_id) + '">Quitar</button>' : '') + '</div>';
      }).join('');
      b.querySelectorAll('[data-quitar]').forEach(function(x){ x.onclick = async function(){ if(!(await siNo({ icon: '🚫', title: '¿Quitarle el acceso a esta persona?', message: 'Ya no verá el negocio.', confirmText: 'Sí, quitar acceso' }, '¿Quitarle el acceso a esta persona? Ya no verá el negocio.'))) return; accion(x, function(){ return quitar(x.dataset.quitar).then(pintar); }); }; });
      b.querySelectorAll('[data-rol]').forEach(function(x){ x.onchange = function(){ accion(null, function(){ return cambiarRol(x.dataset.rol, x.value).then(function(){ msg('✅ Rol cambiado.'); }); }); }; });
    }).catch(function(e){ var b = q('nubeMiembros'); if(b) b.textContent = msgError(e); });
    q('nubeSalir').onclick = async function(){ if(!(await siNo({ icon: '🚪', title: '¿Cerrar sesión en este celular?', message: 'Tus datos quedan guardados en tu cuenta.', confirmText: 'Sí, cerrar sesión' }, '¿Cerrar sesión en este celular? Tus datos quedan guardados en tu cuenta.'))) return; accion(this, function(){ var p = st.sucio ? subir().catch(function(){}) : Promise.resolve(); return p.then(salir).then(function(){ try{ if(window.ventoSalir){ window.ventoSalir(); return; } }catch(e){} pintar(); }); }); };
  }
  // 1.99.8: ventanas propias de ORDEVA (si no han cargado, las del navegador)
  function siNo(o, txt){ return window.showConfirm ? window.showConfirm(o) : Promise.resolve(confirm(txt)); }
  function pedir(o, txt, def){ return window.showPrompt ? window.showPrompt(o) : Promise.resolve(prompt(txt, def || '')); }
  function entrarApp(){ if(typeof alEntrar === 'function'){ var f = alEntrar; alEntrar = null; setTimeout(function(){ cerrar(); f(st.email); }, 700); } }

  // ---------- API para la app ----------
  window.ventoNube = {
    configurada: configurada, abrir: abrir, cambio: cambio, subir: subir, bajar: bajar, revisar: revisarNube, previo: previo, estado: textoEstado, estadoSync: estadoSync,
    correo: function(){ return st.negocio ? st.email : null; },
    rolActivo: function(){ return st.negocio ? st.negocio.rol : null; },
    sede: function(){ return st.negocio ? (st.sede || 'default') : null; },      // espacio de este equipo donde está ese negocio
    // Para el módulo de pagos (nube/vento-pagos.js): mismo cliente, sesión y negocio.
    negocio: function(){ return st.negocio && configurada() ? { id: st.negocio.id, nombre: st.negocio.nombre, rol: st.negocio.rol } : null; },
    cliente: cliente, config: cfg,
    googleDisponible: googleDisponible, conGoogle: conGoogle, volvioDeGoogle: volvioDeGoogle,
    sinSesion: sinSesion,
    crearCuenta: crearCuenta, entrarCuenta: entrarCuenta, verificarClave: verificarClave, vincular: vincular, crearNegocio: crearNegocio, conectado: conectado, salir: salir,
    codigoEntrar: codigoEntrar, entrarConCodigo: entrarConCodigo, entrarConEnlace: entrarConEnlace, celularDisponible: celularDisponible, celularUnir: celularUnir, celularConfirmar: celularConfirmar, celularDeCuenta: celularDeCuenta, celularE164: celularE164,
    msgError: msgError, codigoCorreo: codigoCorreo, enlaceClave: enlaceClave, correoDeEnlace: correoDeEnlace, claveConEnlace: claveConEnlace, soltarEnlace: soltarEnlace, verificarCorreo: verificarCorreo, nuevaClave: nuevaClave, soltarSesion: soltarSesion,
    claveVista: claveVista, cambiandoClave: function(){ return cambiandoClave > 0; }, claveMarca: claveMarca, cerrarOtrasSesiones: cerrarOtrasSesiones,
    _fusionar: fusionar, juntarRepetidos: juntarRepetidos, _tiempos: T, _ocupado: function(){ return { subiendo: subiendo, bajando: bajando }; },
    // Fotos y archivos compartidos entre los equipos de la cuenta
    enNube: enNube,
    archivos: { subir: archivoSubir, bajar: archivoBajar, borrar: archivoBorrar, alCambiar: alCambiarArchivo, pendientes: function(){ return Object.keys(lsGet(K_PEND, {})).length; } }
  };
  if(st.negocio && configurada()){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar(); }
})();
