/* ORDEVA · app/13-libreta-abuela-cuaderno.js — antes estaba dentro de index.html (línea 28835). Se carga en el mismo lugar y orden. */
/* ==================== 📒 Libreta de la abuela ====================
   Cuaderno de fiados y pagos a empleados, pensado para personas mayores: pantalla grande,
   tres botones y voz. La voz se entiende AQUÍ MISMO en el celular (sin IA ni internet), así
   que responde al instante: «Juan me debe 20 mil», «Juan me pagó 10 mil», «le pagué a Pedro
   50 lucas», «¿cuánto me debe Juan?», «¿quién me debe?», «borra lo último». */
(function(){
  const LB = () => { if(!data.libreta) data.libreta = { movs: [] }; return data.libreta; };
  let lbAbrirPersona = null;
  // Calculadora "de cuenta corrida": una cuenta que se va sumando/restando con
  // varios comandos de voz seguidos («súmame 13.400», luego «súmame 15.200»…),
  // sin guardarse en los datos del negocio — se reinicia si recargas la app.
  let lbCuenta = null;   // { total, pasos:[{op:'+'|'-', valor, total}] }
  // 1.65.7: 📦 pagos a PROVEEDORES (gasto «Proveedores» en Contabilidad) y 🧾 lo que le DEBO a un proveedor (cuentas por
  // pagar). Los pagos a empleados van a «Nómina» y lo que me pagan los que me deben, a las entradas (lbConta).
  const TIPOS = { debe: '📕 Me debe', abono: '✅ Me pagó', emp: '👷 Pagué a', prov: '📦 Pagué al proveedor', pdeb: '🧾 Le debo a' };
  const $l = id => document.getElementById(id);
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plata = n => '$' + Math.round(n || 0).toLocaleString('es-CO');
  // 🔇 2.0.28 (pedido del dueño): la libreta habla solo en modo fácil (antes decía en voz alta cada fiado, pago o suma).
  const hablar = t => { try{ if(typeof data !== 'undefined' && data && data.easyMode) speakVoice(t); }catch(e){} };

  // ---------- Texto y números dichos en voz ----------
  /* ⚡ 2.0.20 (auditoría): con un negocio grande (6.000 ventas, 60 que deben) abrir la libreta tardaba 2 s en un PC (mucho
     más en el celular): el mismo nombre se normalizaba miles de veces. lbNorm es una función pura: se recuerda el resultado. */
  const lbNormMemo = new Map();
  function lbNorm(s){
    const k = String(s || ''); let v = lbNormMemo.get(k);
    if(v === undefined){ if(lbNormMemo.size > 5000) lbNormMemo.clear(); v = lbNormCalc(k); lbNormMemo.set(k, v); }
    return v;
  }
  function lbNormCalc(s){
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\$/g, ' ')
      .replace(/(\d{1,3})(?:[.,](\d{3}))+(?!\d)/g, m => m.replace(/[.,]/g, ''))
      .replace(/(\d+)\s*k\b/g, '$1 mil')
      .replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const U = { un:1, uno:1, una:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8, nueve:9, diez:10, once:11, doce:12, trece:13, catorce:14, quince:15,
    dieciseis:16, diecisiete:17, dieciocho:18, diecinueve:19, veinte:20, veintiun:21, veintiuno:21, veintidos:22, veintitres:23, veinticuatro:24, veinticinco:25,
    veintiseis:26, veintisiete:27, veintiocho:28, veintinueve:29, treinta:30, cuarenta:40, cincuenta:50, sesenta:60, setenta:70, ochenta:80, noventa:90,
    cien:100, ciento:100, doscientos:200, doscientas:200, trescientos:300, trescientas:300, cuatrocientos:400, quinientos:500, quinientas:500,
    seiscientos:600, setecientos:700, ochocientos:800, novecientos:900, medio:0.5 };
  const MIL = /^(mil|lucas?|barras?)$/, MILLON = /^(millon|millones|palo|palos)$/;
  // Todos los números dichos, en orden, con su posición (palabra i a j) — «20 mil», «cinco», «3».
  function lbRuns(t){
    const w = t.split(' '), runs = [];
    let i = 0;
    while(i < w.length){
      const esNum = x => /^\d+$/.test(x) || U[x] !== undefined || MIL.test(x) || MILLON.test(x);
      if(!esNum(w[i]) || w[i] === 'una' && !(w[i + 1] && (MIL.test(w[i + 1]) || MILLON.test(w[i + 1])))){ i++; continue; }
      let j = i, total = 0, grupo = 0, huboMil = false;
      while(j < w.length){
        const x = w[j];
        // Si ya se cerró un «mil»/«millón» en este mismo número y el que sigue
        // TAMBIÉN trae su propio «mil»/«millón» (ej. «10 mil 15 mil»), es otra
        // cantidad aparte, no la misma — así se pueden decir varias cantidades
        // seguidas, sin pausa ni «más» entre ellas, y no se pegan como una
        // sola («veinte mil quinientos» sigue siendo un solo número porque
        // «quinientos» no repite «mil»).
        const otraCantidad = huboMil && (MIL.test(w[j + 1] || '') || MILLON.test(w[j + 1] || ''));
        if(/^\d+$/.test(x)){ if(otraCantidad) break; grupo += Number(x); }
        else if(U[x] !== undefined){ if(otraCantidad) break; grupo += U[x]; }
        else if(MIL.test(x)){ total += (grupo || 1) * 1000; grupo = 0; huboMil = true; }
        else if(MILLON.test(x)){ total = (total + (grupo || 1)) * 1e6; grupo = 0; huboMil = true; }
        else if(x === 'y' && w[j + 1] && esNum(w[j + 1])){ /* «mil y quinientos» */ }
        else if(x === 'con' && w[j + 1] && esNum(w[j + 1]) && total){ /* «dos mil con quinientos» */ }
        else break;
        j++;
      }
      runs.push({ i, j, v: Math.round(total + grupo) });
      i = j;
    }
    return { w, runs };
  }
  // Devuelve { monto, resto } : el número más grande dicho y el texto sin ese número.
  function lbMonto(t){
    const { w, runs } = lbRuns(t);
    if(!runs.length) return { monto: 0, resto: t };
    const r = runs.reduce((a, b) => (b.v > a.v ? b : a));
    return { monto: r.v, resto: w.slice(0, r.i).concat(w.slice(r.j)).join(' ') };
  }
  window.ventoMonto = t => { try{ return lbMonto(normVoiceText(t).replace(/\b(lucas?|barras?)\b/g, 'mil')).monto || 0; }catch(e){ return 0; } };
  const numFmt = n => { const r = Math.round(n * 100) / 100; return r.toLocaleString('es-CO', { maximumFractionDigits: 2 }); };
  // Calculadora de cabeza: toma TODOS los números dichos, en orden, y la palabra entre cada par
  // decide la operación («más», «menos», «por», «dividido»/«entre»). Se resuelve de izquierda a
  // derecha, como se hace a mano, no con la jerarquía de operaciones del colegio.
  function lbCalcPasos(t){
    const { w, runs } = lbRuns(t);
    if(!runs.length) return null;
    let acc = runs[0].v, detalle = numFmt(acc);
    for(let k = 1; k < runs.length; k++){
      const entre = w.slice(runs[k - 1].j, runs[k].i).join(' ');
      let op = '+';
      if(/\b(menos|resta|restale|restando|quitando|quitale)\b/.test(entre)) op = '-';
      else if(/\b(por|multiplicado|veces)\b/.test(entre)) op = '×';
      else if(/\b(dividido|entre|divide)\b/.test(entre)) op = '÷';
      const b = runs[k].v;
      if(op === '÷' && b === 0) return { err: 'No se puede dividir entre cero.' };
      acc = op === '+' ? acc + b : op === '-' ? acc - b : op === '×' ? acc * b : acc / b;
      detalle += ' ' + op + ' ' + numFmt(b);
    }
    return { acc, detalle, n: runs.length };
  }
  function lbCalc(t){        // texto «20.000 + 15.000 = 35.000» de una cuenta suelta (no toca lbCuenta)
    const r = lbCalcPasos(t);
    if(!r || r.n < 2) return null;
    if(r.err) return r.err;
    return r.detalle + ' = ' + numFmt(r.acc);
  }
  /* Calculadora por voz «de varias cuentas»: «súmame 3500 más 4000 y multiplícame 5000 por 2 o 6000 por 2»
     → 3.500 + 4.000 = 7.500 · 5.000 × 2 = 10.000 · 6.000 × 2 = 12.000. Cada cuenta se separa por «y», «o»,
     «luego», «después»…; el verbo da la operación («multiplícame 5000 y 2» también es ×) y las palabras o signos
     entre números la cambian (más, menos, por, x, entre, dividido, +, −, ×, ÷, /). Se resuelve de izquierda a
     derecha, como se hace a mano. La usan el micrófono principal, la libreta y ORDEVA. */
  const CALC_VERBO = /\b(sumame|sumale|sumeme|suma|sumar|sume|restame|restale|resta|restar|reste|multiplicame|multiplicale|multiplica|multiplicar|multiplique|divideme|dividele|divide|dividir|divida|cuanto es|cuanto son|cuanto da|cuanto dan|calcula|calculame|calcule)\b/;
  function calcPrepara(raw){
    let s = String(raw || '');
    for(let k = 0; k < 6; k++){ const a = s;
      s = s.replace(/(\d)\s*[x×*]\s*(\d)/gi, '$1 por $2').replace(/(\d)\s*[\/÷]\s*(\d)/g, '$1 entre $2').replace(/(\d)\s*\+\s*(\d)/g, '$1 mas $2').replace(/(\d)\s+[-−]\s*(\d)/g, '$1 menos $2');
      if(s === a) break; }
    return lbNorm(s).replace(/\bmultiplicado por\b/g, 'por').replace(/\bdividido (?:por|entre)\b/g, 'entre');
  }
  function calcUna(seg){
    const { w, runs } = lbRuns(seg);
    if(runs.length < 2) return null;
    const v = (seg.match(CALC_VERBO) || [''])[0];
    const def = /^rest/.test(v) ? '-' : /^multipl/.test(v) ? '×' : /^divid/.test(v) ? '÷' : '+';
    // Se multiplica y divide primero, después se suma y resta (como una calculadora normal):
    // «3 por 4000 más 2 por 3500» = 12.000 + 7.000 = 19.000 (3 cervezas a 4.000 y 2 a 3.500).
    let det = numFmt(runs[0].v), voz = numFmt(runs[0].v);
    const PAL = { '+': 'más', '-': 'menos', '×': 'por', '÷': 'entre' };
    const terminos = [[1, runs[0].v]];                  // [signo, valor] de cada sumando
    for(let k = 1; k < runs.length; k++){
      const entre = w.slice(runs[k - 1].j, runs[k].i).join(' ');
      let op = def;
      if(/\b(menos|resta|restale|restando|quitale)\b/.test(entre)) op = '-';
      else if(/\b(por|x|veces|multiplicado)\b/.test(entre)) op = '×';
      else if(/\b(entre|dividido|divide|sobre)\b/.test(entre)) op = '÷';
      else if(/\b(mas|sumale|suma)\b/.test(entre)) op = '+';
      const b = runs[k].v;
      if(op === '÷' && b === 0) return { det: 'No se puede dividir entre cero', voz: 'No se puede dividir entre cero' };
      const ult = terminos[terminos.length - 1];
      if(op === '×') ult[1] *= b; else if(op === '÷') ult[1] /= b; else terminos.push([op === '-' ? -1 : 1, b]);
      det += ' ' + op + ' ' + numFmt(b); voz += ' ' + PAL[op] + ' ' + numFmt(b);
    }
    const acc = terminos.reduce((x, t) => x + t[0] * t[1], 0);
    return { det: det + ' = ' + numFmt(acc), voz: voz + ' son ' + numFmt(acc), acc };
  }
  window.ventoCalcular = function(raw, exigirVerbo){
    const t = calcPrepara(raw);
    if(exigirVerbo && !CALC_VERBO.test(t)) return null;
    const piezas = t.split(/\s(?:y luego|y despues|y tambien|luego|despues|tambien|ademas|aparte|y|o)\s/);
    const segs = [];
    piezas.forEach(p => {
      const n = lbRuns(p).runs.length, cur = segs[segs.length - 1];
      const nueva = CALC_VERBO.test(p) || (cur && cur.n >= 2 && n >= 2 && /\b(mas|menos|por|x|veces|entre|dividido)\b/.test(p));
      if(!cur || nueva) segs.push({ t: p, n });
      else { cur.t += ' junto ' + p; cur.n += n; }               // «súmame 3500 y 4000»: el «y» une números de la misma cuenta
    });
    const res = segs.map(x => calcUna(x.t)).filter(Boolean);
    if(!res.length) return null;
    return { texto: '🧮 ' + res.map(r => r.det).join('\n🧮 '), voz: res.map(r => r.voz).join('. ') + '.', valores: res.map(r => r.acc) };
  };
  function lbCalcValor(t){   // solo el número final (uno o varios valores combinados), para sumarlo/restarlo a lbCuenta
    const r = lbCalcPasos(t);
    if(!r || r.err) return null;
    return r.acc;
  }

  // ---------- Personas ----------
  const QUITAR = /\b(me|le|les|lo|la|los|las|a|al|el|de|del|que|y|por|para|pesos?|plata|hoy|ayer|ya|se|todo|toda|completo|completa|la deuda|deuda|empleado|empleada|trabajador|trabajadora|sueldo|nomina|quincena|salario|dia|semana|jornal|pago|pague|pagado|pagaron|pagar|paga|debe|deben|debia|debiendo|quedo|queda|fiado|fiada|fie|fiar|fiale|fiele|preste|prestamo|prestado|abono|abonó|abonar|dio|di|devolvio|trajo|cancelo|saldo|anota|anotale|apunta|apuntale|cuanto|cuantos|quien|quienes|mas|otra|otro|vez|tambien|senor|senora|mi|mis|su|sus|un|una|pesitos|lucas?|mil|con|en|total|entonces|bueno|ok|listo|oye|mira|he|has|ha|hemos|hice|hizo|le he|este|mes|cuanto|proveedor|proveedora|proveedores|factura|facturas|pedido|mercancia|surtido|distribuidor|distribuidora|debo|compra|compras|credito|mesero|mesera|cocinero|cocinera|ayudante|cajero|cajera|domiciliario|domiciliaria)\b/g;
  function lbNombre(resto){
    const n = resto.replace(QUITAR, ' ').replace(/\s+/g, ' ').trim();
    if(!n || n.length < 2) return '';
    const known = lbPersonas().find(p => lbNorm(p) === n || lbNorm(p).split(' ')[0] === n || n.split(' ')[0] === lbNorm(p));
    if(known) return known;
    // Se escribe como lo dijo la persona (con tildes y ñ: «Doña Rosa», «María»).
    const crudas = String(lbNombre.crudo || '').split(/\s+/).map(x => x.replace(/[^\p{L}]/gu, '')).filter(Boolean);
    return n.split(' ').slice(0, 3).map(x => { const c = crudas.find(r => lbNorm(r) === x) || x; return c.charAt(0).toUpperCase() + c.slice(1).toLowerCase(); }).join(' ');
  }
  /* Los fiados de las MESAS también son de la libreta: cuando una cuenta se cierra con
     «Quedó debiendo», esa deuda aparece aquí con el nombre de quien debe. Un pago anotado
     en la libreta salda primero esas cuentas (la más vieja primero) y queda en su historial. */
  const lbHist = () => (typeof data !== 'undefined' && data && data.history) || [];
  // 1.99.24: los nombres de quien quedó debiendo en una cuenta, con cuánto quedó cada uno (de las notas de los pagos «debe»).
  // «Saldo sin registrar al cerrar» y «Queda debiendo» no son nombres.
  const LB_GENERICO = /^(saldo sin registrar al cerrar|queda debiendo)$/i;
  function lbNombresDebe(h){
    const o = new Map();
    (h.payments || []).forEach(x => {
      if(!x || x.method !== 'debe') return;
      const n = String(x.note || '').trim(); if(!n || LB_GENERICO.test(n)) return;
      const k = lbNorm(n); if(!k) return;
      const e = o.get(k) || { n, m: 0 }; e.m += Number(x.amount) || 0; o.set(k, e);
    });
    return [...o.values()];
  }
  // El nombre como está en la libreta. ⚡ 2.0.20: el índice se arma una vez y se rehace solo si la libreta cambió.
  let lbCanonIdx = null, lbCanonK = '';
  const lbCanon = n => {
    const l = LB().movs, k = l.length + '|' + ((l[l.length - 1] || {}).id || '') + '|' + ((l[0] || {}).id || '');
    if(!lbCanonIdx || lbCanonK !== k || lbCanonIdx.movs !== l){ lbCanonIdx = new Map(); lbCanonIdx.movs = l; lbCanonK = k; lbPersonasLib().forEach(x => { const y = lbNorm(x); if(!lbCanonIdx.has(y)) lbCanonIdx.set(y, x); }); }
    return lbCanonIdx.get(lbNorm(n)) || n;
  };
  // Una cuenta que quedó debiendo SIN nombre (ni en el pago, ni de la persona, ni de la mesa): antes todas se juntaban en
  // una sola «Sin nombre». Ahora cada una sale aparte, con su mesa, su día y su hora, y se le puede poner el nombre (✏️).
  const LB_SIN = '❓ ';
  function lbSinNombre(h){
    let d = ''; try{ const f = new Date(h.date); d = f.toLocaleString('es-CO', Object.assign({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, f.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {})); }catch(e){}
    let m = ''; try{ m = h.table ? tableLabel(h.table) : ''; }catch(e){ m = h.table ? 'Mesa ' + h.table : ''; }
    return LB_SIN + 'Sin nombre · ' + (m || 'Venta') + (d ? ' · ' + d : '');
  }
  // Quién queda con lo que no tiene nombre: la persona de la cuenta (cierre de una persona), el nombre de la mesa, o «sin nombre».
  function lbResto(h){
    const n = String(h.person || '').trim() || String(h.tableName || '').trim();
    return n ? lbCanon(n) : lbSinNombre(h);
  }
  function lbQuienMesa(h){ const q = lbNombresDebe(h); return q[0] ? lbCanon(q[0].n) : lbResto(h); }
  const lbAbonoDe = (h, n) => (h.abonosLib || []).filter(a => a && a.p && lbNorm(a.p) === lbNorm(n)).reduce((s, a) => s + (Number(a.m) || 0), 0);
  const lbAbonoSinQuien = h => (h.abonosLib || []).filter(a => a && !a.p).reduce((s, a) => s + (Number(a.m) || 0), 0);
  // Lo que quedó debiendo sin nombre en esa cuenta, al principio (para su historial).
  const lbRestoOrig = h => Math.max(0, lbDeudaOriginal(h) - lbNombresDebe(h).reduce((s, x) => s + x.m, 0));
  /* Lo que debe hoy cada quien en esa cuenta. A cada nombre, lo que quedó debiendo con su nombre menos lo que abonó en la
     libreta (los abonos viejos, sin «de quién», eran de la primera: así los contaba la libreta antes). Lo que no tiene
     nombre («Saldo sin registrar al cerrar») queda aparte (lbResto): ya no se le carga a la persona que sí tenía nombre.
     Nunca suma más que la deuda de la cuenta. */
  function lbPartes(h){
    const debt = Math.max(0, Number(h.debt) || 0); if(!(debt > 0)) return [];
    const ns = lbNombresDebe(h);
    if(!ns.length) return [{ n: lbResto(h), m: debt, orig: lbDeudaOriginal(h) }];
    let queda = debt; const out = [], sinQuien = lbAbonoSinQuien(h);
    ns.forEach((x, i) => {
      const ab = lbAbonoDe(h, x.n) + (i === 0 ? sinQuien : 0);
      const m = Math.min(Math.max(0, x.m - ab), queda); queda -= m;
      if(m > 0) out.push({ n: lbCanon(x.n), m, orig: x.m });
    });
    if(queda > 0){ const n = lbResto(h), ya = out.find(x => lbNorm(x.n) === lbNorm(n)); if(ya) ya.m += queda; else out.push({ n, m: queda, orig: lbRestoOrig(h) }); }
    return out;
  }
  const lbParteDe = (h, p) => lbPartes(h).filter(x => lbNorm(x.n) === lbNorm(p)).reduce((s, x) => s + x.m, 0);
  // Todos los nombres de una cuenta que quedó debiendo (también las ya pagadas, para su historial).
  function lbNombresDe(h){
    const ns = lbNombresDebe(h);
    if(!ns.length) return [lbResto(h)];
    const o = ns.map(x => lbCanon(x.n)), r = lbResto(h);
    return lbRestoOrig(h) > 0 && !o.some(y => lbNorm(y) === lbNorm(r)) ? o.concat([r]) : o;
  }
  // Cuánto quedó debiendo p en esa cuenta (al principio).
  function lbOrigDe(h, p){
    const ns = lbNombresDebe(h);
    if(!ns.length) return lbDeudaOriginal(h);
    const x = ns.find(y => lbNorm(y.n) === lbNorm(p)), r = lbNorm(lbResto(h)) === lbNorm(p) ? lbRestoOrig(h) : 0;
    return (x ? x.m : 0) + r;
  }
  const lbPagoDespues = h => (h.payments || []).filter(x => /pag[oó] despu[eé]s/i.test(x.note || '')).reduce((s, x) => s + (x.amount || 0), 0);
  const lbAbonosMesa = h => (h.abonosLib || []).reduce((s, x) => s + x.m, 0);
  const lbDeudaOriginal = h => (h.debt || 0) + lbAbonosMesa(h) + lbPagoDespues(h);
  const lbFiadosMesa = () => lbHist().filter(h => lbDeudaOriginal(h) > 0 && ((h.debt || 0) > 0 || h.abonosLib || h.paidLater));
  function lbPersonasLib(){ return [...new Set(LB().movs.map(m => m.persona))]; }
  /* 1.99.42 · Una sola fila por persona aunque su nombre quedó escrito distinto en las cuentas («Tania», «tania», «Tânia»):
     antes salía 3 veces, cada vez con TODAS sus cuentas, y el «Me deben» las sumaba 3 veces. Se juntan como las junta la
     cuenta de cada quien (sin tildes ni mayúsculas). El nombre que se muestra: el de la libreta si lo tiene; si no, el que
     más se usó (y, si empatan, el que empieza con mayúscula). */
  function lbPersonas(){
    const lib = lbPersonasLib(), cuenta = new Map(), orden = [];
    lbFiadosMesa().forEach(h => lbNombresDe(h).forEach(n => { const k = lbNorm(n) || n; if(!cuenta.has(k)){ cuenta.set(k, new Map()); orden.push(k); } const v = cuenta.get(k); v.set(n, (v.get(n) || 0) + 1); }));
    const out = [], ya = new Set();
    lib.forEach(n => { const k = lbNorm(n) || n; if(!ya.has(k)){ ya.add(k); out.push(n); } });
    orden.forEach(k => { if(ya.has(k)) return; ya.add(k);
      const v = [...cuenta.get(k)].sort((a, b) => b[1] - a[1] || (/^\p{Lu}/u.test(b[0]) ? 1 : 0) - (/^\p{Lu}/u.test(a[0]) ? 1 : 0));
      out.push(v[0][0]); });
    return out;
  }
  // La misma persona en la libreta aunque se haya escrito distinto (sin tildes ni mayúsculas).
  const lbEsDe = (m, p) => m.persona === p || (lbNorm(m.persona) || m.persona) === (lbNorm(p) || p);
  const lbMesasDe = p => lbHist().filter(h => (h.debt || 0) > 0 && lbParteDe(h, p) > 0);
  function lbSaldo(p){
    const lib = LB().movs.filter(m => lbEsDe(m, p)).reduce((s, m) => s + (m.tipo === 'debe' ? m.monto : m.tipo === 'abono' ? -(m.monto - (m.aMesas || 0)) : 0), 0);
    return lib + lbMesasDe(p).reduce((s, h) => s + lbParteDe(h, p), 0);
  }
  /* 📒 2.0.18 · Desde cuándo debe: la fecha del fiado más viejo que todavía no se ha pagado (los pagos de la libreta van
     tapando los fiados de la libreta del más viejo al más nuevo; las cuentas de mesa que siguen debiendo cuentan con su día). */
  function lbDesde(p){
    let pag = LB().movs.filter(m => lbEsDe(m, p) && m.tipo === 'abono').reduce((s, m) => s + (m.monto - (m.aMesas || 0)), 0), t = Infinity;
    LB().movs.filter(m => lbEsDe(m, p) && m.tipo === 'debe').sort((a, b) => new Date(a.fecha) - new Date(b.fecha)).some(m => {
      if(pag >= m.monto){ pag -= m.monto; return false; }
      t = new Date(m.fecha).getTime(); return true;
    });
    lbMesasDe(p).forEach(h => { const x = new Date(h.date).getTime(); if(x < t) t = x; });
    return isFinite(t) ? t : 0;
  }
  /* 🚦 2.0.19 · Tope de fiado por persona («a Rosa máximo 50 mil»). Si un fiado nuevo lo pasa, se pregunta antes de anotarlo
     (libreta, caja, venta rápida y cuentas de mesa); por voz se anota y se avisa. Sin tope, nada cambia. */
  function lbTope(p){ const t = Number((LB().topes || {})[lbNorm(p) || p]); return t > 0 ? t : 0; }
  function lbTopeInfo(p, monto){
    p = String(p || '').trim(); const t = p ? lbTope(p) : 0; if(!t) return null;
    const saldo = Math.max(0, lbSaldo(p)), despues = saldo + (Number(monto) || 0);
    return { tope: t, saldo, despues, pasa: despues > t };
  }
  function lbTopeConfirmar(p, monto){
    const r = lbTopeInfo(p, monto); if(!r || !r.pasa || typeof showConfirm !== 'function') return Promise.resolve(true);
    return showConfirm({ icon: '🚦', title: String(p).replace(LB_SIN, '') + ' se pasa de su tope', message: 'Su tope de fiado es ' + plata(r.tope) + '. Ya debe ' + plata(r.saldo) + '; con ' + plata(Number(monto) || 0) + ' más quedaría debiendo ' + plata(r.despues) + '. ¿Le fías igual?', confirmText: 'Sí, fiarle igual', cancelText: 'No' }).then(ok => !!ok);
  }
  async function lbPonerTope(p){
    if(typeof showPrompt !== 'function') return;
    const t0 = lbTope(p);
    const v = await showPrompt({ icon: '🚦', title: 'Tope de fiado de ' + p.replace(LB_SIN, ''), message: 'Lo máximo que le fías. Si un fiado nuevo lo pasa, ORDEVA te pregunta antes. Déjalo vacío para quitar el tope.', placeholder: 'Ej: 50000', inputMode: 'numeric', value: t0 ? String(t0) : '', confirmText: 'Guardar' });
    if(v === null || v === undefined || v === false) return;
    const n = Number(String(v).replace(/[^\d]/g, '')), l = LB(); l.topes = l.topes || {};
    if(n > 0) l.topes[lbNorm(p) || p] = n; else delete l.topes[lbNorm(p) || p];
    saveData(); lbPintar();
    lbResponder(n > 0 ? '🚦 Tope de ' + p.replace(LB_SIN, '') + ': ' + plata(n) + '.' + (lbSaldo(p) > n ? ' Ya debe ' + plata(lbSaldo(p)) + ': está pasado.' : '') : '🚦 ' + p.replace(LB_SIN, '') + ' ya no tiene tope.');
  }
  window.libretaTope = lbTopeInfo;
  window.libretaTopeConfirmar = lbTopeConfirmar;
  const lbDias = t => t ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : 0;
  function lbEdadHtml(p){
    const d = lbDias(lbDesde(p));
    const txt = d === 0 ? 'fió hoy' : d === 1 ? 'debe desde ayer' : 'debe hace ' + d + ' días';
    return '<i class="lb-edad' + (d > 30 ? ' lb-edad-30' : d > 15 ? ' lb-edad-15' : '') + '">' + (d > 15 ? '⏰ ' : '') + txt + '</i>';
  }
  // El WhatsApp de quien debe: el que se anotó en la libreta, o el de un cliente frecuente con ese mismo nombre.
  function lbTel(p){
    const t = (LB().tel || {})[lbNorm(p) || p]; if(t) return t;
    const c = ((typeof data !== 'undefined' && data && data.clientesFrecuentes) || []).find(x => x && x.nombre && lbNorm(x.nombre) === lbNorm(p));
    return c ? c.telefono : '';
  }
  function lbMensajeCobro(p){
    const quien = p.replace(LB_SIN, ''), neg = (typeof data !== 'undefined' && data && data.businessName) || '';
    const f = x => { try{ return new Date(x).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); }catch(e){ return ''; } };
    const ev = lbHistorial(p).slice(0, 8).reverse().map(e => '• ' + f(e.f) + ' · ' + (/Pagó/.test(e.t) ? 'abonaste ' : 'quedó ') + plata(e.m));
    const q = (typeof data !== 'undefined' && data && data.qrPago) || null;
    return 'Hola ' + quien + ' 👋' + (neg ? ', te saluda ' + neg : '') + '.\nTe recuerdo que tienes un saldo pendiente de *' + plata(lbSaldo(p)) + '*.' +
      (ev.length ? '\n\n' + ev.join('\n') : '') +
      (q && q.llave ? '\n\nPuedes pagar' + (q.tipo ? ' por ' + q.tipo : '') + ' a la llave ' + q.llave + '.' : '') + '\n\n¡Muchas gracias! 🙏';
  }
  async function lbCobrar(p){
    if(!(lbSaldo(p) > 0)) return lbResponder(p.replace(LB_SIN, '') + ' no te debe nada.');
    let tel = lbTel(p);
    if(!tel && typeof showPrompt === 'function'){
      const v = await showPrompt({ icon: '💬', title: 'WhatsApp de ' + p.replace(LB_SIN, ''), message: 'Escribe su celular para abrir su chat (se guarda para la próxima). Si lo dejas vacío, WhatsApp te pregunta a quién mandarlo.', placeholder: '300 123 4567', inputMode: 'tel', type: 'tel', confirmText: 'Abrir WhatsApp' });
      if(v === null || v === undefined || v === false) return;
      tel = String(v).replace(/\D/g, '');
      if(tel.length >= 7){ const l = LB(); l.tel = l.tel || {}; l.tel[lbNorm(p) || p] = tel; saveData(); }
    }
    const msg = lbMensajeCobro(p);
    if(typeof whatsappShareText === 'function') whatsappShareText(msg, tel);
    else { let w = String(tel || '').replace(/\D/g, ''); if(w.length === 10 && w[0] === '3') w = '57' + w; window.open('https://wa.me/' + (w.length >= 11 ? w : '') + '?text=' + encodeURIComponent(msg), '_blank'); }
  }
  // Todo lo que pasó con una persona, en orden: cuándo quedó debiendo y cuándo pagó.
  function lbHistorial(p){
    const ev = [];
    LB().movs.filter(m => lbEsDe(m, p)).forEach(m => ev.push({ f: m.fecha, t: m.tipo === 'debe' ? '📕 Quedó debiendo' : m.tipo === 'abono' ? '✅ Pagó' : '👷 Le pagaste', m: m.monto, d: m.nota === 'pagó todo' ? 'todo' : '' }));
    lbHist().filter(h => lbDeudaOriginal(h) > 0 && lbNombresDe(h).some(n => lbNorm(n) === lbNorm(p))).forEach(h => {
      ev.push({ f: h.date, t: '📕 Quedó debiendo', m: lbOrigDe(h, p), d: h.tableName || (i18nPut(espacioN()) + ' ' + h.table) });
      if(lbPagoDespues(h) > 0 && h.paidLater) ev.push({ f: h.paidLater, t: '✅ Pagó', m: lbPagoDespues(h), d: (h.tableName || 'Mesa') + ' · desde Historial' });
    });
    return ev.sort((a, b) => new Date(b.f) - new Date(a.f));
  }
  function lbPagadoMes(p){
    const d = new Date(), ini = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    return LB().movs.filter(m => m.tipo === 'emp' && m.persona === p && new Date(m.fecha).getTime() >= ini).reduce((s, m) => s + m.monto, 0);
  }
  function lbQuitarMov(m){
    if(m.cajaMov) try{ window.ventoTurno && window.ventoTurno.quitarMov && window.ventoTurno.quitarMov(m.cajaMov); }catch(e){}   // 1.99.46: y su entrada de caja
    if(m.compra){ const pu = ((typeof data !== 'undefined' && data && data.purchases) || []).find(x => x.pagadoMov === m.id); if(pu) delete pu.pagadoMov; }
    (m.aplic || []).forEach(x => {
      const h = lbHist().find(y => y.id === x.hid); if(!h) return;
      h.debt = (h.debt || 0) + x.m;
      const i = (h.abonosLib || []).findIndex(y => y.f === m.fecha && y.m === x.m); if(i >= 0) h.abonosLib.splice(i, 1);
      if(h.abonosLib && !h.abonosLib.length) delete h.abonosLib;
      if(h.debt > 0 && h.paidLater === m.fecha) delete h.paidLater;
    });
  }
  // ---------- Proveedores ----------
  // Marcas y distribuidores que casi todo negocio tiene: «le pagué a Postobón» es un proveedor, no un empleado.
  const MARCAS = { 'postobon': 'Postobón', 'coca cola': 'Coca-Cola', 'cocacola': 'Coca-Cola', 'femsa': 'Coca-Cola FEMSA', 'bavaria': 'Bavaria', 'alpina': 'Alpina', 'colanta': 'Colanta',
    'nutresa': 'Nutresa', 'zenu': 'Zenú', 'quala': 'Quala', 'bimbo': 'Bimbo', 'ramo': 'Ramo', 'noel': 'Noel', 'colombina': 'Colombina', 'familia': 'Familia', 'diana': 'Diana', 'roa': 'Roa',
    'pepsi': 'Pepsi', 'aguila': 'Bavaria', 'central cervecera': 'Central Cervecera', 'nestle': 'Nestlé', 'unilever': 'Unilever', 'colgate': 'Colgate', 'super ricas': 'Super Ricas',
    'frito lay': 'Frito Lay', 'margarita': 'Frito Lay', 'tosh': 'Nutresa', 'gloria': 'Gloria', 'parmalat': 'Parmalat', 'pietran': 'Pietrán', 'rica': 'Rica', 'kokoriko': 'Kokoriko', 'surtimax': 'Surtimax',
    'makro': 'Makro', 'exito': 'Éxito', 'ara': 'Ara', 'd1': 'D1', 'olimpica': 'Olímpica', 'gas': 'Gas', 'licorera': 'Licorera', 'dislicores': 'Dislicores', 'industria licorera': 'Industria Licorera' };
  const PROV_PAL = /\b(proveedor|proveedora|proveedores|factura|facturas|pedido|mercancia|surtido|distribuidor|distribuidora|distribuidores|compra|compras)\b/;
  const EMP_PAL = /\b(sueldo|salario|nomina|quincena|jornal|empleado|empleada|trabajador|trabajadora|mesero|mesera|cocinero|cocinera|ayudante|cajero|cajera)\b/;
  function lbProveedores(){
    const de = (typeof data !== 'undefined' && data && data.purchases || []).map(x => String(x.supplier || '').trim()).filter(Boolean);
    return [...new Set(LB().movs.filter(m => m.tipo === 'prov' || m.tipo === 'pdeb').map(m => m.persona).concat(de))];
  }
  function lbMarca(t){ const k = Object.keys(MARCAS).sort((a, b) => b.length - a.length).find(m => new RegExp('\\b' + m + '\\b').test(t)); return k ? MARCAS[k] : null; }
  function lbEsProveedor(t, persona){
    if(PROV_PAL.test(t) || lbMarca(t)) return true;
    const n = lbNorm(persona || '');
    return !!n && lbProveedores().some(p => lbNorm(p) === n || lbNorm(p).split(' ')[0] === n.split(' ')[0]);
  }
  function lbNombreProv(resto, t){
    const m = lbMarca(t); if(m) return lbProveedores().find(p => lbNorm(p) === lbNorm(m)) || m;
    const n = lbNombre(resto); if(!n) return '';
    return lbProveedores().find(p => lbNorm(p) === lbNorm(n) || lbNorm(p).split(' ')[0] === lbNorm(n).split(' ')[0]) || n;
  }
  // Lo que le debo: en orden; un pago cuando no se le debía nada es una compra de contado (no deja saldo a favor).
  const lbDeboProv = p => LB().movs.filter(m => m.persona === p && (m.tipo === 'pdeb' || m.tipo === 'prov'))
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha)).reduce((s, m) => m.tipo === 'pdeb' ? s + m.monto : Math.max(0, s - m.monto), 0);
  function lbPorPagar(){ return lbProveedores().map(p => [p, lbDeboProv(p)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); }
  function lbPagadoProvMes(){
    const d = new Date(), ini = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), o = {};
    LB().movs.filter(m => m.tipo === 'prov' && new Date(m.fecha).getTime() >= ini).forEach(m => { o[m.persona] = (o[m.persona] || 0) + m.monto; });
    return Object.entries(o).sort((a, b) => b[1] - a[1]);
  }
  // El pago de una factura que ya se escaneó (la compra ya está en Contabilidad): se enlaza y NO se cuenta otra vez.
  function lbEnlazarCompra(m){
    const l = (typeof data !== 'undefined' && data && data.purchases) || [], n = lbNorm(m.persona), hace = Date.now() - 60 * 864e5;
    const pu = l.find(x => !x.pagadoMov && Number(x.total) > 0 && Math.abs(Number(x.total) - m.monto) <= Math.max(100, m.monto * 0.01) && new Date(x.at || x.date).getTime() >= hace &&
      (lbNorm(x.supplier || '') === n || lbNorm(x.supplier || '').split(' ')[0] === n.split(' ')[0] || (lbNorm(x.supplier || '').includes(n) && n.length >= 4)));
    if(pu){ pu.pagadoMov = m.id; m.compra = pu.id || true; }
    return pu || null;
  }
  // Productos fiados por nombre («José me debe 2 cervezas»): el valor sale del precio del producto.
  /* 1.99.66 · Tamaños dichos en la frase («de 5 kilos», «de 1 kg», «media libra»). */
  const LB_TAM = /\b(?:de\s+)?(\d+(?:[.,]\d+)?|un|una|medio|media)\s*(kgs?|kilos?|kilogramos?|k|lbs?|libras?|grs?|gramos?|g|ml|cc|mililitros?|lts?|litros?|l)\b/i;
  const lbUnidad = u => { u = String(u || '').toLowerCase(); return /^(kgs?|kilos?|kilogramos?|k)$/.test(u) ? 'kg' : /^(lbs?|libras?)$/.test(u) ? 'lb' : /^(grs?|gramos?|g)$/.test(u) ? 'g' : /^(ml|cc|mililitros?)$/.test(u) ? 'ml' : /^(lts?|litros?|l)$/.test(u) ? 'l' : u; };
  const lbCant = n => { n = String(n || '').toLowerCase(); return n === 'un' || n === 'una' ? 1 : n === 'medio' || n === 'media' ? 0.5 : Number(n.replace(',', '.')); };
  const lbTamDe = txt => { const m = lbNorm(String(txt || '')).match(LB_TAM); return m ? { n: lbCant(m[1]), u: lbUnidad(m[2]) } : null; };
  const lbMismoTam = (a, b) => !!(a && b && a.u === b.u && Math.abs(a.n - b.n) < 1e-9);
  function lbProductosEn(t){
    const ps = (typeof data !== 'undefined' && data && data.products) || [];
    const sing = w => w.replace(/(es|s)$/, '');
    const pal = t.split(' ').map(sing);
    let punt = 0, cands = [];
    ps.forEach(p => {
      const ws = lbNorm(p.name).split(' ').filter(w => w.length > 2).map(sing);
      const n = ws.filter(w => pal.includes(w)).length;
      if(!(n > 0) || !(Number(p.price) > 0)) return;
      if(n > punt){ punt = n; cands = [p]; } else if(n === punt) cands.push(p);
    });
    if(cands.length <= 1) return cands[0] || null;
    // 1.99.66: varios con el mismo nombre (Purina 1 kg y Purina 5 kg): el tamaño que se dijo; si no se dijo y cuestan
    // distinto, se pregunta (antes se anotaba el primero: «2 purinas» = $16.000 aunque fueran las de 5 kg).
    const tam = lbEntender.tam || null;
    if(tam){ const c = cands.filter(p => lbMismoTam(lbTamDe(p.size), tam)); if(c.length === 1) return c[0]; }
    const mismos = cands.filter(p => lbNorm(p.name) === lbNorm(cands[0].name));
    if(mismos.length > 1 && new Set(mismos.map(p => Number(p.price))).size > 1) return { ambiguo: mismos };
    return cands[0];
  }

  function lbDeudores(){ return lbPersonas().map(p => [p, lbSaldo(p)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); }
  function lbEmpleadosMes(){ return [...new Set(LB().movs.filter(m => m.tipo === 'emp').map(m => m.persona))].map(p => [p, lbPagadoMes(p)]).filter(x => x[1] > 0); }

  // opc (1.99.48): { solo: id de UNA cuenta que pagó (no se reparte en las demás), metodo: 'transferencia' }
  function lbAgregar(tipo, persona, monto, nota, opc){
    opc = opc || {};
    if(!opc.metodo && lbEntender.metodo && (tipo === 'abono' || tipo === 'prov' || tipo === 'emp')){ opc.metodo = lbEntender.metodo; lbEntender.usado = true; }   // 1.99.55: dicho por voz
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tipo, persona, monto: Math.round(monto), nota: nota || '', fecha: new Date().toISOString() };
    if((tipo === 'debe' || tipo === 'abono') && LB().ocultos) delete LB().ocultos[lbNorm(persona) || persona];   // 👥 2.0.24: si se había quitado de los clientes, vuelve
    if(opc.metodo && opc.metodo !== 'efectivo') m.metodo = opc.metodo;
    if(tipo === 'abono'){
      let resto = m.monto; m.aplic = [];
      lbMesasDe(persona).filter(h => !opc.solo || h.id === opc.solo).sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(h => {
        if(resto <= 0) return;
        const toma = Math.min(resto, lbParteDe(h, persona), h.debt);   // 1.99.24: solo lo de esta persona (si en la cuenta deben varias)
        if(!(toma > 0)) return;
        h.debt -= toma; resto -= toma;
        h.abonosLib = (h.abonosLib || []).concat({ f: m.fecha, m: toma, p: persona });
        if(h.debt <= 0){ h.debt = 0; h.paidLater = m.fecha; }
        m.aplic.push({ hid: h.id, m: toma });
      });
      m.aMesas = m.monto - resto;
    }
    if(tipo === 'prov') m.enlazada = lbEnlazarCompra(m);
    /* 1.99.46 · Lo que pagan de un fiado en efectivo ENTRA a la caja: con la caja abierta queda como «entrada» («Fiado
       cobrado · Juan»), así el cuadre dice lo que de verdad debe haber (antes contaba solo las ventas y al contar salían
       «sobran $30.000»). Contabilidad ya lo contaba como entrada (libretaConta); la entrada de caja no se cuenta otra vez
       allá. Sin caja abierta no se abre ninguna. */
    if(tipo === 'abono' && (m.metodo || 'efectivo') === 'efectivo') try{
      const T = window.ventoTurno;
      if(T && T.turno && T.turno()){ const mv = T.movimiento('entrada', m.monto, 'Fiado cobrado · ' + String(persona).replace(LB_SIN, '').slice(0, 60)); if(mv) m.cajaMov = mv.id; }
    }catch(e){}
    // 1.99.55: y lo que se le PAGA en efectivo a un proveedor o a un empleado SALE de la caja abierta (antes solo entraban
    // los fiados cobrados: el cuadre decía que debía haber más plata de la que había). Se quita con el movimiento.
    if((tipo === 'prov' || tipo === 'emp') && (m.metodo || 'efectivo') === 'efectivo') try{
      const T = window.ventoTurno;
      if(T && T.turno && T.turno()){ const mv = T.movimiento('salida', m.monto, (tipo === 'emp' ? 'Pago a ' : 'Pago al proveedor ') + String(persona).replace(LB_SIN, '').slice(0, 60), { sinContab: true }); if(mv) m.cajaMov = mv.id; }   // 1.99.63: el gasto ya lo cuenta la libreta
    }catch(e){}
    LB().movs.push(m); saveData(); lbPintar();
    try{ typeof renderConta === 'function' && renderConta(); }catch(e){}
    return m;
  }

  // ---------- Entender lo que se dijo (al instante, sin IA) ----------
  // Devuelve { texto } con la respuesta, o null si no es algo de la libreta.
  /* «Lista negra» = los que quedaron debiendo. Se traduce a la frase de siempre («Julián me debe
     30000» / «Pedro me pagó 10000» / «Pedro pagó todo») ANTES de la calculadora, que si no se
     quedaba con «agrégame…» o «descuéntale…» como si fuera una suma suelta. */
  const LB_LISTA = /\b(lista negra|lista de (?:los )?(?:deudores|morosos|que (?:me )?deben|fiados?|pendientes)|(?:la|mi) lista|listica|libreta|cuaderno|cuenta de|deuda de|deudas de|fiados? de|los que me deben)\b/g;
  const LB_FUERTE = /\b(quedo de pagar|quedo pendiente|quedo pendiente de|se llevo fiado|se lo llevo fiado|se llevo al fiado|llevo fiado|a credito|fiado de|cargale|carguele|cargarle|pendiente de pago|me quedo a deber|quedo a deber)\b/g;
  const LB_ANOTAR = /\b(agrega|agregame|agregale|agregar|agregue|agreguele|anade|anademe|anadele|mete|meteme|metele|meter|pon|ponme|ponle|poner|ponga|pongale|suma|sumale|sumame|sumar|carga|cargale|cargar|cargue|apunta|apuntame|apuntale|anota|anotame|anotale|anotar|escribe|escribele|escribeme|registra|registrale|incluye|incluyele|debe|deben|debiendo|fiado|fiar|fiale)\b/g;
  const LB_SACAR = /\b(saca|sacame|sacale|sacar|quita|quitale|quitar|borra|borrale|borrar|descuenta|descuentale|descontar|rebaja|rebajale|rebajar|resta|restale|tacha|tachale|tachar|elimina|eliminale)\b/g;
  const LB_RELLENO = /\b(negra|nombre|anotado|anotada|apuntado|apuntada|llevo|lleva|llevaron|pendiente|credito|ahi|aqui|esta|este|eso|esto|porfa|porfavor|favor|gracias|dile|sale|tiene|tengo)\b/g;
  function lbListaNegra(t){
    if(/\b(cuanto|cuantos|quien|quienes|como va|historial|movimientos?)\b/.test(t)) return null;
    const hay = rx => { rx.lastIndex = 0; const r = rx.test(t); rx.lastIndex = 0; return r; };
    const lista = hay(LB_LISTA), fuerte = hay(LB_FUERTE), sacar = hay(LB_SACAR), anotar = hay(LB_ANOTAR);
    if(!lista && !fuerte && !sacar) return null;
    const { monto, resto } = lbMonto(t);
    const limpio = resto.replace(LB_LISTA, ' ').replace(LB_FUERTE, ' ').replace(LB_SACAR, ' ').replace(LB_ANOTAR, ' ').replace(LB_RELLENO, ' ');
    const persona = lbNombre(limpio);
    if(!persona) return null;
    const conocida = lbPersonas().some(p => lbNorm(p) === lbNorm(persona));
    if(sacar && (lista || (conocida && lbSaldo(persona) > 0))) return monto >= 50 ? persona + ' me pago ' + monto : persona + ' pago todo';
    if(fuerte || (lista && anotar)) return monto >= 50 ? persona + ' me debe ' + monto : null;
    return null;
  }
  // 1.99.55: «… por Nequi / por transferencia / por DaviPlata»: se quita antes de leer el nombre (antes quedaba «Pedro Nequi»
  // o «Agro Sur Transferencia» como otra persona) y el pago queda como transferencia (no entra ni sale de la caja).
  const LB_MET = /\s*,?\s*\b(?:(?:por|con|en|via|vía|desde|por medio de)\s+)?(?:(?:una?|la|el)\s+)?(?:nequi|daviplata|davi ?plata|transferencia|transferencias|consignaci[oó]n)\b/gi;
  function lbEntender(raw, soloSeguro){
    // 1.99.66: «José me debe 2 purinas de 5 kilos»: «de 5 kilos» es el tamaño (no la cantidad ni parte del nombre). Se
    // quita de la frase si hay un producto con ese tamaño y se usa para escoger el producto.
    if(!lbEntender.tam){ const m = String(raw == null ? '' : raw).match(LB_TAM);
      if(m){ const tam = { n: lbCant(m[1]), u: lbUnidad(m[2]) }, rn = lbNorm(String(raw)).split(' ').map(w => w.replace(/(es|s)$/, ''));
        const nombrado = p => lbNorm(p.name).split(' ').filter(w => w.length > 2).some(w => rn.includes(w.replace(/(es|s)$/, '')));
        const P = ((typeof data !== 'undefined' && data && data.products) || []).filter(nombrado);
        if(P.some(p => lbMismoTam(lbTamDe(p.size), tam))){   // el tamaño de un producto que se nombró: no es cantidad ni nombre
          lbEntender.tam = tam;
          try{ return lbEntender(String(raw).replace(m[0], ' ').replace(/\s+/g, ' ').trim(), soloSeguro); } finally { lbEntender.tam = null; }
        }
        if(P.some(p => p.unidad && lbUnidad(p.unidad) === tam.u)){   // por kilo / libra: «5 kilos de maíz» = 5 de maíz
          lbEntender.tam = { soloUnidad: true };
          try{ return lbEntender(String(raw).replace(m[0], ' ' + m[1] + ' ').replace(/\s+/g, ' ').trim(), soloSeguro); } finally { lbEntender.tam = null; }
        } } }
    { const nr = String(raw == null ? '' : raw).replace(LB_MET, ' ').replace(/\s+/g, ' ').trim();
      if(nr && nr !== String(raw).trim()){
        lbEntender.metodo = 'transferencia'; lbEntender.usado = false;
        try{ const r = lbEntender(nr, soloSeguro); if(r && r.texto && lbEntender.usado) r.texto += ' 📱 Por transferencia: no entra ni sale de la caja.'; return r; }
        finally{ lbEntender.metodo = null; lbEntender.usado = false; }
      } }
    lbNombre.crudo = raw;
    const t = lbNorm(raw);
    if(!t) return null;
    if(/\bmesa\b/.test(t)) return null;   // eso es de las mesas, no de la libreta
    const canon = lbListaNegra(t);
    if(canon){ const r = lbEntender(canon, soloSeguro); lbNombre.crudo = raw; if(r) return r; }
    if(/^(borra|quita|cancela|elimina)( lo| el)? (ultimo|ultima)$|^me equivoque$|^deshacer$/.test(t)){
      if(soloSeguro) return null;
      // 1.99.24: el más reciente por fecha (con varios equipos, el último de la lista puede ser uno que anotó otro equipo antes).
      const l = LB().movs; if(!l.length) return { texto: 'No hay nada que borrar.' };
      let i = l.length - 1; l.forEach((x, j) => { if(x && String(x.fecha || '') > String(l[i].fecha || '')) i = j; });
      const m = l.splice(i, 1)[0];
      lbQuitarMov(m); saveData(); lbPintar();
      return { texto: 'Listo, borré: ' + TIPOS[m.tipo].replace(/^\S+ /, '') + ' ' + m.persona + ', ' + plata(m.monto) + '.' };
    }
    // 1.65.7: «súmale a Juan 5 mil» con Juan en la libreta = Juan me debe 5 mil más (antes se iba a la calculadora).
    { const pc = lbPersonas().find(p => new RegExp('\\b' + lbNorm(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t));
      if(pc && /\b(sumale|sumele|agregale|agreguele|cargale|carguele|anotale|apuntale|ponle|metele)\b/.test(t) && !/\b(pago|pagos|abono|abonale|me pago)\b/.test(t)){
        const { monto } = lbMonto(t);
        if(monto >= 50){ lbNombre.crudo = raw; return lbEntender(pc + ' me debe ' + monto, soloSeguro); }
      } }
    // Calculadora de cuenta suelta (no se guarda): «cuánto es 20 mil más 15 mil»,
    // «calcula 45 por 3», «cuánto vale 800 entre 4»… Se resuelve aquí mismo (sin
    // IA), así responde al instante.
    const esDeuda = /\b(debe|deben|debia|debiendo|pague|pago|pagaron|paga|fiado|fiar|fie|fio|preste|abono|abonar|sueldo|nomina|quincena|jornal)\b/.test(t);
    if(/\b(cuanto es|cuanto da|cuanto son|cuanto queda|cuanto suman|cuanto vale|cuanto valen|calcula|calculame)\b/.test(t) ||
       (/\b(mas|menos|por|multiplicado|dividido|entre)\b/.test(t) && lbRuns(t).runs.length >= 2 && !esDeuda)){
      const r2 = window.ventoCalcular(t); if(r2) return { texto: r2.texto.replace(/🧮 /g, ''), voz: r2.voz };
      const r = lbCalc(t);
      if(r) return { texto: r };
    }
    // Calculadora "de cuenta corrida" (con memoria): «súmame 13.400», y después
    // «súmame 15.200» (sin decir «más» entre una y otra) va acumulando un total
    // — así se pueden ir metiendo varias cuentas seguidas, cada una con su
    // propio comando, sin tener que acordarse del total ni volver a sumarlo
    // todo de una vez. Si algo quedó mal, «corrige» (o «réstame» sin decir
    // ningún valor) quita lo último que se metió y dice cuánto era.
    if(!esDeuda){
      const esSuma = /\b(sumame|sumale|suma esto|sumale esto|agregame|agregale|anademe|anadele|mete a la cuenta|agrega a la cuenta|suma a la cuenta)\b/.test(t);
      const esResta = /\b(restame|restale|resta esto|restale esto|quitame|quitale|descuentame|descuentale|resta a la cuenta|quita a la cuenta)\b/.test(t);
      const esCorrige = /\b(corrige|corrigela|corrigelo|deshaz eso|deshaz la cuenta|quita eso|quita lo ultimo de la cuenta|quita el ultimo valor|borra el ultimo valor|borra lo ultimo de la cuenta|me equivoque en la cuenta)\b/.test(t);
      const esPreguntaCuenta = /\b(cuanto llevo|cuanto voy|como va la cuenta|cuanto suma la cuenta|cuanto tengo en la cuenta|total de la cuenta|cual es el total de la cuenta)\b/.test(t);
      const esNuevaCuenta = /^(nueva cuenta|nueva suma|nueva cuenta corrida|reinicia la cuenta|borra toda la cuenta|cuenta nueva|limpia la cuenta)$/.test(t);
      if(esNuevaCuenta){
        lbCuenta = null;
        return { texto: 'Lista, empecé una cuenta nueva. Dime «súmame» y el valor.' };
      }
      if(esPreguntaCuenta){
        if(!lbCuenta || !lbCuenta.pasos.length) return { texto: 'Todavía no has empezado ninguna cuenta. Dime «súmame» y un valor.' };
        return { texto: 'Vas en ' + plata(lbCuenta.total) + '.' };
      }
      if(esCorrige || (esResta && lbRuns(t).runs.length === 0)){
        if(!lbCuenta || !lbCuenta.pasos.length) return { texto: 'No hay nada que corregir: todavía no has metido ningún valor a la cuenta.' };
        const paso = lbCuenta.pasos.pop();
        lbCuenta.total = lbCuenta.pasos.length ? lbCuenta.pasos[lbCuenta.pasos.length - 1].total : 0;
        return { texto: 'Corregido: quité ' + plata(paso.valor) + ' que había ' + (paso.op === '+' ? 'sumado' : 'restado') + '. Vas en ' + plata(lbCuenta.total) + '.' };
      }
      if(esSuma || esResta){
        const valor = lbCalcValor(t);
        if(valor === null) return { texto: (esSuma ? 'Súmame' : 'Réstame') + ' ¿cuánto? Di, por ejemplo, «súmame 13.400».' };
        if(!lbCuenta) lbCuenta = { total: 0, pasos: [] };
        const op = esSuma ? '+' : '-';
        lbCuenta.total += op === '+' ? valor : -valor;
        lbCuenta.pasos.push({ op, valor, total: lbCuenta.total });
        return { texto: (op === '+' ? '+ ' : '− ') + plata(valor) + ' → vas en ' + plata(lbCuenta.total) + '.' };
      }
    }
    // Preguntas
    // Preguntas: «cuánto…», «quién…» o empezando con «qué…». (Antes cualquier «que» era pregunta: «anota que Camilo debe
    // 6 mil» respondía «Camilo 6 no te debe nada».)
    if(/\b(cuanto|cuantos|quien|quienes)\b/.test(t) || /^que\b/.test(t)){
      if(/\b(cuanto|que) (le )?debo\b|\ba quien(es)? le debo\b|\bpor pagar\b|\bdebo a (los )?proveedores\b/.test(t)){
        const quienP = lbNombreProv(t.replace(/\b(cuanto|que|le|les|debo|a|al|quien|quienes|por pagar)\b/g, ' '), t);
        if(quienP && lbProveedores().some(p => lbNorm(p) === lbNorm(quienP))) return { texto: lbDeboProv(quienP) > 0 ? 'Le debes ' + plata(lbDeboProv(quienP)) + ' a ' + quienP + '.' : 'No le debes nada a ' + quienP + '.' };
        const l = lbPorPagar(); if(!l.length) return { texto: 'No le debes nada a ningún proveedor. 🎉' };
        return { texto: 'Les debes ' + plata(l.reduce((a, x) => a + x[1], 0)) + ' a los proveedores: ' + l.slice(0, 6).map(x => x[0] + ' ' + plata(x[1])).join(', ') + '.' };
      }
      if(/\b(pague|pagado|pagamos)\b/.test(t) && /\b(proveedor|proveedores)\b/.test(t)){
        const l = lbPagadoProvMes(); if(!l.length) return { texto: 'Este mes no has anotado pagos a proveedores.' };
        return { texto: 'Este mes les has pagado ' + plata(l.reduce((a, x) => a + x[1], 0)) + ' a los proveedores: ' + l.slice(0, 6).map(x => x[0] + ' ' + plata(x[1])).join(', ') + '.' };
      }
      if(/\b(quien|quienes)\b.*\bdeben?\b|\bcuanto me deben\b|\bcuanto me estan debiendo\b|\bcuanto hay (por|en) (cobrar|fiados?)\b/.test(t)){
        const d = lbDeudores(); if(!d.length) return { texto: 'Nadie te debe nada. 🎉' };
        const tot = d.reduce((s, x) => s + x[1], 0);
        return { texto: 'Te deben ' + plata(tot) + ' en total. ' + d.slice(0, 6).map(x => x[0] + ' ' + plata(x[1])).join(', ') + (d.length > 6 ? ', y ' + (d.length - 6) + ' más.' : '.') };
      }
      if(/\b(pague|pagado|pagamos)\b/.test(t) && /\b(empleados?|trabajadores?|nomina|sueldos?)\b/.test(t) && !lbNombre(t.replace(/\b(empleados?|trabajadores?|nomina|sueldos?)\b/g, ' '))){
        const e = lbEmpleadosMes(); if(!e.length) return { texto: 'Este mes no has anotado pagos a empleados.' };
        return { texto: 'Este mes les has pagado ' + plata(e.reduce((s, x) => s + x[1], 0)) + ': ' + e.map(x => x[0] + ' ' + plata(x[1])).join(', ') + '.' };
      }
      const quien = lbNombre(t);
      if(quien && /\bdebe\b/.test(t)){ const s = lbSaldo(quien); return { texto: s > 0 ? quien + ' te debe ' + plata(s) + '.' : quien + ' no te debe nada.' }; }
      if(quien && /\b(pague|pagado)\b/.test(t)){ return { texto: 'Este mes le has pagado a ' + quien + ' ' + plata(lbPagadoMes(quien)) + '.' }; }
      return null;
    }
    if(/\b(historial|cuentas? de|movimientos?|que ha pasado con|como va)\b/.test(t)){
      const quien = lbNombre(t.replace(/\b(historial|cuentas?|movimientos?|que ha pasado con|como va)\b/g, ' '));
      if(quien){
        const ev = lbHistorial(quien).slice(0, 4);
        if(!ev.length) return { texto: 'No tengo nada anotado de ' + quien + '.' };
        lbAbrirPersona = quien;
        return { texto: quien + ': ' + ev.map(e => e.t.replace(/^\S+ /, '').toLowerCase() + ' ' + plata(e.m) + ' el ' + new Date(e.f).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })).join('; ') + '. Hoy te debe ' + plata(lbSaldo(quien)) + '.' };
      }
    }
    let { monto, resto } = lbMonto(t);
    const todo = /\b(todo|toda la deuda|completo|completa|lo que debia|lo que me debia)\b/.test(t);
    // 🧾 Le debo a un proveedor (compré fiado / a crédito): «le debo a Postobón 300 mil», «me fiaron en Alpina 80 mil».
    if(/\b(le debo|les debo|debo a|debo al|quede debiendo|quedamos debiendo|me fiaron|me fio|compre fiado|compre a credito|me dejaron fiado|me dejo fiado)\b/.test(t) && !/\bme debe\b/.test(t)){
      const prov = lbNombreProv(resto, t);
      if(!prov) return soloSeguro ? null : { texto: '¿A quién le debes? Di por ejemplo: «Le debo a Postobón 300 mil».' };
      if(!(monto >= 50)) return soloSeguro ? null : { texto: '¿Cuánto le debes a ' + prov + '?' };
      lbAgregar('pdeb', prov, monto);
      return { texto: '🧾 Anotado: le debes ' + plata(monto) + ' a ' + prov + '. En total le debes ' + plata(lbDeboProv(prov)) + '.' };
    }
    // Pagos a empleados: «le pagué a Pedro», «pagué a María», «pago a Pedro», «le di a Juan», «sueldo de Pedro»
    const emp = /\b(le pague|les pague|pague a|pague al|pague la|pago a|pago al|le di|di a|sueldo|salario|nomina|quincena|jornal)\b/.test(t) || (/\bpague\b/.test(t) && !/\bme\b/.test(t));
    // Me pagaron: «Juan me pagó», «Juan pagó», «Juan abonó», «me dio», «me devolvió», «canceló»
    const abono = !emp && /\b(me pago|pago|pagaron|abono|abonaron|me dio|me devolvio|devolvio|me trajo|cancelo|me cancelo)\b/.test(t);
    // Me debe: «Juan me debe», «quedó debiendo», «le fié», «fiado», «le presté»
    const debe = !emp && !abono && /\b(me debe|debe|deben|debiendo|fiado|fiada|fie|fiar|fiale|fiele|preste|prestado|prestamo|anota|anotale|apunta|apuntale)\b/.test(t);
    if(!emp && !abono && !debe) return null;
    // 📦 ¿Le pagué a un PROVEEDOR (no a un empleado)? «le pagué al proveedor de Postobón», «pagué la factura de Alpina».
    if(emp && !EMP_PAL.test(t) && lbEsProveedor(t, lbNombre(resto))){
      const prov = lbNombreProv(resto, t);
      if(!prov) return soloSeguro ? null : { texto: '¿A cuál proveedor? Di por ejemplo: «Le pagué a Postobón 200 mil».' };
      if(!(monto >= 50)){
        const d0 = lbDeboProv(prov);
        if(todo && d0 > 0) monto = d0;
        else return soloSeguro ? null : { texto: '¿Cuánto le pagaste a ' + prov + '?' + (d0 > 0 ? ' Le debes ' + plata(d0) + '.' : '') };
      }
      const debia = lbDeboProv(prov), m = lbAgregar('prov', prov, monto), queda = lbDeboProv(prov);
      return { texto: '📦 Anotado: le pagaste ' + plata(monto) + ' a ' + prov + '.' + (m.enlazada ? ' Es la factura escaneada del ' + new Date(m.enlazada.at || m.enlazada.date).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + ' (queda pagada; no se cuenta dos veces en Contabilidad).' : ' Queda como gasto de proveedores en Contabilidad.') +
        (debia > 0 ? (queda > 0 ? ' Todavía le debes ' + plata(queda) + '.' : ' Ya no le debes nada.') : '') };
    }
    // «José me debe 2 cervezas»: sin valor en plata, pero con un producto de la lista → cantidad × precio.
    let notaProd = '';
    if(debe && !(monto >= 50)){
      const pr = lbProductosEn(t);
      if(pr && pr.ambiguo){ if(soloSeguro) return null;
        return { texto: '¿Cuál ' + pr.ambiguo[0].name + '? ' + pr.ambiguo.map(p => (p.size || 'sin tamaño') + ' (' + plata(p.price) + ')').join(' o ') + '. Di por ejemplo: «' + (lbNombre(String(resto || '').split(' ').filter(w => !lbNorm(pr.ambiguo[0].name).split(' ').some(x => x.length > 2 && w.replace(/(es|s)$/, '') === x.replace(/(es|s)$/, ''))).join(' ')) || 'Juan') + ' me debe 2 ' + pr.ambiguo[0].name + ' de ' + (pr.ambiguo.find(p => p.size) || {}).size + '».' }; }
      if(pr){ const q = monto > 0 && monto < 50 ? monto : 1; notaProd = q + ' × ' + pr.name + (pr.size && lbEntender.tam && !lbEntender.tam.soloUnidad ? ' ' + pr.size : '') + (pr.unidad && lbEntender.tam && lbEntender.tam.soloUnidad ? ' ' + pr.unidad : ''); monto = Math.round(q * Number(pr.price));
        resto = resto.split(' ').filter(w => !lbNorm(pr.name).split(' ').some(x => x.length > 2 && (w === x || w.replace(/(es|s)$/, '') === x.replace(/(es|s)$/, '')))).join(' '); }
    }
    const persona = lbNombre(resto);
    if(!persona) return soloSeguro ? null : { texto: '¿De quién? Di por ejemplo: «Juan me debe 20 mil».' };
    if(abono && (todo || !monto)){
      const s = lbSaldo(persona);
      if(!(s > 0)) return { texto: persona + ' no te debe nada.' };
      if(!todo && !monto) return { texto: '¿Cuánto te pagó ' + persona + '? Te debe ' + plata(s) + '.' };
      lbAgregar('abono', persona, s, 'pagó todo');
      try{ window.mesoraCelebrar && window.mesoraCelebrar(['🎉', '💰', '✨']); }catch(e){}
      return { texto: '✅ ' + persona + ' pagó todo (' + plata(s) + '). Ya no te debe nada.' };
    }
    if(!(monto >= 50)) return soloSeguro ? null : { texto: '¿Cuánta plata? Di por ejemplo: «' + persona + ' me debe 20 mil».' };
    if(debe){
      const tp = lbTopeInfo(persona, monto);
      lbAgregar('debe', persona, monto, notaProd);
      return { texto: '📕 Anotado: ' + persona + ' te debe ' + plata(monto) + (notaProd ? ' (' + notaProd + ')' : '') + '. En total te debe ' + plata(lbSaldo(persona)) + '.' + (tp && tp.pasa ? ' 🚦 Ojo: se pasó de su tope de ' + plata(tp.tope) + '.' : '') };
    }
    if(abono){
      const antes = lbSaldo(persona);
      lbAgregar('abono', persona, monto);
      const s = lbSaldo(persona);
      return { texto: '✅ ' + persona + ' te pagó ' + plata(monto) + '. ' + (s > 0 ? 'Todavía te debe ' + plata(s) + '.' : s < 0 ? 'Te pagó ' + plata(-s) + ' de más.' : antes > 0 ? 'Ya no te debe nada.' : '') };
    }
    lbAgregar('emp', persona, monto);
    return { texto: '👷 Anotado: le pagaste ' + plata(monto) + ' a ' + persona + '. Este mes van ' + plata(lbPagadoMes(persona)) + '.' };
  }

  // Desde el micrófono principal: solo si es claramente de la libreta (no se roba pedidos).
  window.libretaVoz = function(raw){
    const r = lbEntender(raw, true);
    if(!r) return false;
    lbResponder(r.texto);
    return true;
  };
  window.libretaEntender = lbEntender;   // para pruebas

  function lbResponder(txt){
    const el = $l('lbRespuesta'); if(el){ el.textContent = txt; el.hidden = false; }
    try{ showToast(txt, 6000); }catch(e){}
    hablar(txt.replace(/[📕✅👷🎉]/gu, '').replace(/\$([\d.]+)/g, (m, n) => n.replace(/\./g, '') + ' pesos'));
  }

  // ---------- 👥 Clientes (2.0.24) ----------
  /* «Crear personas en la libreta, eliminar personas, ver la lista, un mejor manejo de los clientes» (pedido del dueño).
     Un cliente es quien fió o pagó un fiado (en la libreta o en una cuenta de mesa) o quien se creó a mano
     (LB().clientes, por su nombre sin tildes ni mayúsculas). «Quitar» NO borra nada: solo lo saca de las listas
     (LB().ocultos); sus apuntes y sus cuentas viejas se quedan, y vuelve a salir si le fían otra vez. Quien todavía debe no
     se puede quitar (la plata que te debe no se esconde). */
  const lbK = p => lbNorm(p) || String(p || '');
  const lbEsSin = p => String(p || '').indexOf(LB_SIN) === 0;
  function lbClientes(){
    const l = LB(), cl = l.clientes || {}, oc = l.ocultos || {}, keys = new Set();
    Object.keys(cl).forEach(k => { if(cl[k] && cl[k].n) keys.add(k); });
    l.movs.forEach(m => { if(m && (m.tipo === 'debe' || m.tipo === 'abono') && m.persona && !lbEsSin(m.persona)) keys.add(lbK(m.persona)); });
    lbFiadosMesa().forEach(h => lbNombresDe(h).forEach(n => { if(n && !lbEsSin(n)) keys.add(lbK(n)); }));
    const nombres = new Map(); lbPersonas().forEach(p => { const k = lbK(p); if(keys.has(k) && !nombres.has(k)) nombres.set(k, p); });
    const out = [];
    keys.forEach(k => {
      const p = (cl[k] && cl[k].n) || nombres.get(k); if(!k || !p) return;
      const saldo = lbSaldo(p);
      if(oc[k] && !(saldo > 0)) return;
      out.push({ p, k, saldo, tel: (l.tel || {})[k] || '' });
    });
    return out.sort((a, b) => (b.saldo > 0) - (a.saldo > 0) || b.saldo - a.saldo || a.p.localeCompare(b.p, 'es'));
  }
  // Los quitados que se pueden devolver a la lista (los que volvieron a deber ya salen solos).
  function lbQuitados(){
    const oc = LB().ocultos || {};
    return Object.keys(oc).filter(k => oc[k] && oc[k].n && !(lbSaldo(oc[k].n) > 0)).map(k => ({ k, p: oc[k].n })).sort((a, b) => a.p.localeCompare(b.p, 'es'));
  }
  const lbTieneHistoria = k => LB().movs.some(m => m && lbK(m.persona) === k) || lbFiadosMesa().some(h => lbNombresDe(h).some(n => lbK(n) === k));
  const lbNombreLimpio = v => { const n = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40); return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''; };
  const lbCancelo = v => v === null || v === undefined || v === false;
  async function lbNuevoCliente(){
    if(typeof showPrompt !== 'function') return null;
    const n = lbNombreLimpio(await showPrompt({ icon: '👤', title: 'Nuevo cliente', message: 'Su nombre, como lo vas a buscar después (ej. «Rosa la del 3»).', placeholder: 'Nombre', confirmText: 'Siguiente' }));
    if(!n) return null;
    const k = lbK(n), ya = lbClientes().find(c => c.k === k);
    if(ya){ lbResponder('👤 ' + ya.p + ' ya está en tus clientes.'); lbFiltrarClientes(ya.p); return ya.p; }
    const t = await showPrompt({ icon: '📞', title: 'Celular de ' + n, message: 'Para cobrarle por WhatsApp. Si no lo tienes, déjalo vacío y toca «Guardar».', placeholder: '300 123 4567', inputMode: 'tel', type: 'tel', confirmText: 'Guardar' });
    if(lbCancelo(t)) return null;
    const l = LB(); l.clientes = l.clientes || {};
    l.clientes[k] = { n, f: new Date().toISOString() };
    if(l.ocultos) delete l.ocultos[k];
    const tel = String(t).replace(/\D/g, '');
    if(tel.length >= 7){ l.tel = l.tel || {}; l.tel[k] = tel; }
    saveData(); lbPintar();
    lbResponder('👤 Listo: ' + n + ' quedó en tus clientes.');
    return n;
  }
  /* Cambiar el nombre: en la libreta, en las cuentas que quedó debiendo (Historial), en su celular y en su tope. Si el
     nombre nuevo es el de otro cliente, se pregunta antes de juntarlos. */
  function lbRenombrar(viejo, nuevo){
    const k0 = lbK(viejo), k1 = lbK(nuevo), l = LB();
    l.movs.forEach(m => { if(m && lbK(m.persona) === k0) m.persona = nuevo; });
    lbHist().forEach(h => {
      if(!h) return;
      if(String(h.person || '').trim() && lbK(h.person) === k0) h.person = nuevo;
      else if(!String(h.person || '').trim() && String(h.tableName || '').trim() && lbK(h.tableName) === k0 && (h.debt || 0) > 0) h.person = nuevo;
      (h.payments || []).forEach(x => { if(x && x.method === 'debe' && String(x.note || '').trim() && lbK(x.note) === k0) x.note = nuevo; });
      (h.abonosLib || []).forEach(a => { if(a && a.p && lbK(a.p) === k0) a.p = nuevo; });
    });
    if(k0 !== k1) ['tel', 'topes'].forEach(c => { const o = l[c]; if(o && o[k0] !== undefined){ if(o[k1] === undefined) o[k1] = o[k0]; delete o[k0]; } });
    l.clientes = l.clientes || {};
    const c0 = l.clientes[k0] || l.clientes[k1];
    if(k0 !== k1) delete l.clientes[k0];
    l.clientes[k1] = { n: nuevo, f: (c0 && c0.f) || new Date().toISOString() };
    if(l.ocultos){ delete l.ocultos[k1]; if(k0 !== k1) delete l.ocultos[k0]; }
    lbCanonIdx = null;
    if(lbAbrirPersona && lbK(lbAbrirPersona) === k0) lbAbrirPersona = null;
  }
  async function lbEditarCliente(k){
    const c = lbClientes().find(x => x.k === k); if(!c || typeof showPrompt !== 'function') return;
    const v = await showPrompt({ icon: '✏️', title: 'Nombre de ' + c.p, message: 'Cámbialo si quedó mal escrito: se cambia en la libreta y en todas sus cuentas.', placeholder: 'Nombre', value: c.p, confirmText: 'Siguiente' });
    if(lbCancelo(v)) return;
    const n = lbNombreLimpio(v) || c.p;
    const t = await showPrompt({ icon: '📞', title: 'Celular de ' + n, message: 'Para cobrarle por WhatsApp. Déjalo vacío si no lo tienes.', placeholder: '300 123 4567', inputMode: 'tel', type: 'tel', value: c.tel, confirmText: 'Guardar' });
    if(lbCancelo(t)) return;
    const k1 = lbK(n);
    if(n !== c.p){
      const otro = k1 !== k ? lbClientes().find(x => x.k === k1) : null;
      if(otro && !(await showConfirm({ icon: '👥', title: 'Ya tienes a ' + otro.p, message: 'Si guardas, ' + c.p + ' y ' + otro.p + ' quedan como una sola persona y se suman sus cuentas (' + plata(Math.max(0, c.saldo) + Math.max(0, otro.saldo)) + '). ¿Juntarlos?', confirmText: 'Sí, juntar', cancelText: 'No' }))) return;
      lbRenombrar(c.p, n);
    }
    const l = LB(), tel = String(t).replace(/\D/g, ''); l.tel = l.tel || {};
    if(tel.length >= 7) l.tel[k1] = tel; else delete l.tel[k1];
    saveData(); lbPintar();
    try{ typeof renderHistorial === 'function' && renderHistorial(); }catch(e){}
    lbResponder('✏️ Guardado: ' + n + (tel.length >= 7 ? ' · 📞 ' + tel : '') + '.');
  }
  async function lbQuitarCliente(k){
    const c = lbClientes().find(x => x.k === k); if(!c) return;
    if(c.saldo > 0){
      if(typeof showConfirm === 'function') await showConfirm({ icon: '🚫', title: c.p + ' todavía te debe', message: 'Te debe ' + plata(c.saldo) + '. Para no perder esa plata no se puede quitar de la lista: cuando pague todo («✅ Pagó todo») ya la puedes quitar.', confirmText: 'Entendido', cancelText: 'Cerrar' });
      return;
    }
    const hist = lbTieneHistoria(k);
    const ok = typeof showConfirm === 'function' ? await showConfirm({ icon: '🗑', title: '¿Quitar a ' + c.p + ' de tus clientes?', message: hist ? 'Ya no sale en la lista ni al anotar un fiado. No se borra nada: sus apuntes y cuentas viejas se quedan, y vuelve a salir si le fías otra vez (o con «♻️ Quitados»).' : 'Ya no sale en la lista ni al anotar un fiado.', confirmText: 'Sí, quitar', cancelText: 'No' }) : true;
    if(!ok) return;
    const l = LB();
    if(hist){ l.ocultos = l.ocultos || {}; l.ocultos[k] = { n: c.p, f: new Date().toISOString() }; }
    else { if(l.clientes) delete l.clientes[k]; if(l.tel) delete l.tel[k]; if(l.topes) delete l.topes[k]; }
    saveData(); lbPintar();
    lbResponder('🗑 ' + c.p + ' ya no sale en tus clientes.');
  }
  function lbDevolverCliente(k){
    const l = LB(), o = l.ocultos && l.ocultos[k]; if(!o) return;
    delete l.ocultos[k]; saveData(); lbPintar();
    lbResponder('♻️ ' + o.n + ' volvió a tus clientes.');
  }
  function lbFiltrarClientes(texto){
    const b = $l('lbBuscarCli'); if(!b) return;
    if(texto !== undefined) b.value = texto;
    const q = lbNorm(b.value); let n = 0;
    document.querySelectorAll('#lbClientes .lb-cli').forEach(f => { const v = !q || lbNorm(f.dataset.n).includes(q); f.hidden = !v; if(v) n++; const m = f.nextElementSibling; if(m && m.classList.contains('lb-cli-mas') && !v) m.hidden = true; });
    const nada = $l('lbCliNada'); if(nada) nada.hidden = !(q && !n);
  }
  const lbTelVer = t => /^3\d{9}$/.test(t) ? t.slice(0, 3) + ' ' + t.slice(3, 6) + ' ' + t.slice(6) : t;
  let lbCliAbierto = null;
  function lbClientesHtml(){
    const cs = lbClientes(), deben = cs.filter(c => c.saldo > 0).length;
    { const tb = $l('lbTabCli'); if(tb) tb.textContent = cs.length ? String(cs.length) : ''; }
    $l('lbTotCli').textContent = cs.length ? cs.length + (cs.length === 1 ? ' cliente' : ' clientes') + (deben ? ' · ' + deben + ' deben' : '') : '';
    const ini = p => esc2((String(p).trim().match(/\p{L}|\d/u) || ['?'])[0].toUpperCase());
    $l('lbClientes').innerHTML = cs.length ? '<div class="lb-vacio" id="lbCliNada" hidden>No hay nadie con ese nombre. Toca «➕ Nuevo» para crearlo.</div>' + cs.map(c =>
      '<div class="lb-cli' + (c.saldo > 0 ? ' lb-cli-debe' : '') + '" data-n="' + esc2(c.p) + '"><span class="lb-cli-av" aria-hidden="true">' + ini(c.p) + '</span>' +
      '<span class="lb-cli-n">' + esc2(c.p) + '<small>' + (c.saldo > 0 ? '<i class="lb-cli-s">debe ' + plata(c.saldo) + '</i>' : '<i class="lb-cli-ok">al día ✓</i>') + (c.tel ? ' · <span>📞 ' + esc2(lbTelVer(c.tel)) + '</span>' : '') + (lbTope(c.p) ? ' · <span>🚦 ' + plata(lbTope(c.p)) + '</span>' : '') + '</small></span>' +
      '<span class="lb-cli-b"><button type="button" class="lb-ib lb-ib-mas" data-clifiar="' + esc2(c.p) + '" title="Sumarle (productos o un valor)" aria-label="Sumarle a ' + esc2(c.p) + '">➕</button>' +
      '<button type="button" class="lb-ib" data-climenu="' + esc2(c.k) + '" aria-expanded="' + (lbCliAbierto === c.k) + '" title="Más opciones" aria-label="Más opciones de ' + esc2(c.p) + '">⋯</button></span></div>' +
      // 🎨 2.0.29: editar y quitar quedan detrás de «⋯» (antes 3 botones en cada fila).
      '<div class="lb-cli-mas" data-n="' + esc2(c.p) + '"' + (lbCliAbierto === c.k ? '' : ' hidden') + '><button type="button" class="btn-ghost" data-cliedit="' + esc2(c.k) + '">✏️ Editar nombre o celular</button>' +
      '<button type="button" class="btn-ghost lb-cli-quitar" data-cliquitar="' + esc2(c.k) + '">🗑 Quitar de la lista</button></div>').join('')
      : '<div class="lb-vacio">Todavía no tienes clientes. Toca «➕ Nuevo» o anota un fiado y aparecen aquí.</div>';
    const q = lbQuitados(), el = $l('lbQuitados');
    el.innerHTML = q.length ? '<details class="lb-quit"><summary>♻️ Quitados (' + q.length + ')</summary>' + q.map(x => '<div class="lb-fila lb-quit-f"><span>' + esc2(x.p) + '</span><button type="button" class="btn-ghost" data-clidevolver="' + esc2(x.k) + '">♻️ Devolver</button></div>').join('') + '</details>' : '';
    const bus = $l('lbBuscarCli'); if(bus) bus.hidden = cs.length < 6;
    lbFiltrarClientes();
  }
  window.libretaClientes = () => { try{ return lbClientes().map(c => ({ quien: c.p, debe: Math.max(0, c.saldo), tel: c.tel, tope: lbTope(c.p) })); }catch(e){ return []; } };

  /* 📝 2.0.24 · «Ver las personas que ya me deben cuando voy a anotar en una mesa que van a quedar debiendo» (pedido del
     dueño). Al elegir «Queda debiendo» (cuenta de mesa, de una persona o venta rápida) sale la lista de clientes: primero
     los que ya deben, con cuánto. Lo que se escribe en «¿Quién…?» va filtrando. Tocar uno pone su nombre. */
  function lbSelPintar(input, box){
    const todos = box._lista || [], q = lbNorm(input.value), elegido = todos.find(c => c.k === q);
    const filtro = q && !elegido ? todos.filter(c => lbNorm(c.p).includes(q)) : todos;
    const deben = todos.filter(c => c.saldo > 0);
    const ver = filtro.slice(0, q && !elegido ? 30 : 18);
    box.innerHTML = '<div class="lb-sel-t">' + (deben.length ? '📕 Ya te deben ' + deben.length + (deben.length === 1 ? ' persona' : ' personas') + ' · toca para elegir' : todos.length ? '👥 Tus clientes · toca para elegir' : '👥 Escribe el nombre de quien queda debiendo') + '</div>' +
      '<div class="lb-sel-l">' + ver.map(c => {
        const tp = lbTope(c.p), pasa = tp && c.saldo >= tp;
        return '<button type="button" class="lb-sel-c' + (elegido && elegido.k === c.k ? ' on' : '') + (c.saldo > 0 ? ' debe' : '') + '" data-selq="' + esc2(c.p) + '"><b>' + esc2(c.p) + '</b><small>' + (c.saldo > 0 ? 'debe ' + plata(c.saldo) : 'al día') + (pasa ? ' · 🚦 tope' : '') + '</small></button>';
      }).join('') +
      (q && !elegido && !filtro.length ? '<span class="lb-sel-nada">✨ «' + esc2(input.value.trim()) + '» es nueva: se crea al guardar.</span>' : '') +
      (!q ? '<button type="button" class="lb-sel-c lb-sel-nuevo"><b>➕ Nueva persona</b><small>escribe su nombre</small></button>' : '') +
      (filtro.length > ver.length ? '<span class="lb-sel-nada">…y ' + (filtro.length - ver.length) + ' más: escribe para buscar.</span>' : '') + '</div>' +
      (elegido && elegido.saldo > 0 ? '<div class="lb-sel-info">📕 ' + esc2(elegido.p) + ' ya debe ' + plata(elegido.saldo) + '. Lo de ahora se suma.</div>' : '');
  }
  function lbSelector(input){
    if(!input) return null;
    let box = input.nextElementSibling;
    if(!box || !box.classList.contains('lb-sel')){
      box = document.createElement('div'); box.className = 'lb-sel'; box.hidden = true;
      input.insertAdjacentElement('afterend', box);
      box.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });   // no le quita el foco al nombre
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-selq]');
        if(b){ input.value = b.dataset.selq; input.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if(e.target.closest('.lb-sel-nuevo')){ input.value = ''; input.focus(); }
      });
      input.addEventListener('input', () => { if(!box.hidden) lbSelPintar(input, box); });
    }
    if(box.hidden || !(Date.now() - (box._t || 0) < 15000)){
      box._lista = lbClientes(); box._t = Date.now();
      if(input.dataset.phOrig === undefined) input.dataset.phOrig = input.placeholder || '';
      input.placeholder = '¿Quién queda debiendo? Escribe o elige';
      box.hidden = false;
    }
    lbSelPintar(input, box);
    return box;
  }
  function lbSelCerrar(input){
    const box = input && input.nextElementSibling;
    if(box && box.classList.contains('lb-sel') && !box.hidden){ box.hidden = true; if(input.dataset.phOrig !== undefined){ input.placeholder = input.dataset.phOrig; delete input.dataset.phOrig; } }
  }
  function lbSelSync(){
    [['paymentMethod', 'paymentNote'], ['personPaymentMethod', 'personPaymentNote'], ['qsMethod', 'qsDebeName']].forEach(([s, i]) => {
      const sel = $l(s), inp = $l(i); if(!sel || !inp) return;
      if(sel.value === 'debe' && !inp.hidden) lbSelector(inp); else lbSelCerrar(inp);
    });
  }
  window.libretaSelector = lbSelector;
  document.addEventListener('click', () => setTimeout(lbSelSync, 0));
  document.addEventListener('change', e => { if(e.target && /^((person)?[pP]aymentMethod|qsMethod)$/.test(e.target.id || '')) setTimeout(lbSelSync, 0); });

  // ---------- ➕ Sumarle a una persona (2.0.27) ----------
  /* «Déjame sumarle a una persona en una cuenta, si pide por aparte y no está en una mesa, y añadirle más sumas» (pedido
     del dueño). Una ventana con los productos (buscar, tocar, − / +) y valores sueltos («5.000 · un favor», también
     «2000+3000»). Al guardar: los PRODUCTOS quedan como una venta fiada a esa persona (baja el inventario, cuenta en las
     ventas y lleva su factura, igual que «Quedó debiendo» en la caja) y los VALORES SUELTOS como «Me debe» en la libreta. */
  let lbSum = null;   // { lineas: [{ pid, name, price, qty } | { suelto: true, name, price, qty: 1 }] }
  // «2000+3000», «5.000», «5 mil», «20k» → número (null si no se entiende).
  function lbSumarTexto(v){
    const t = String(v == null ? '' : v).trim(); if(!t) return null;
    let tot = 0;
    for(const parte of t.split('+')){
      const x = lbNorm(parte); if(!x) continue;
      const m = x.match(/^(\d+(?:[.,]\d+)?)\s*(mil|lucas?)?$/); if(!m) return null;
      tot += Number(m[1].replace(',', '.')) * (m[2] ? 1000 : 1);
    }
    return tot > 0 ? Math.round(tot) : null;
  }
  const lbSumTotal = () => (lbSum ? lbSum.lineas : []).reduce((a, l) => a + Math.round(l.price * l.qty), 0);
  /* 🔎 2.0.30 · Buscador de productos de la libreta («no me deja añadir los productos y no me los busca bien», 5-dic):
     - Busca por palabras en cualquier orden («aguila cerveza» = «Cerveza Águila»), también por tamaño y categoría.
     - Perdona una letra de más, de menos o cambiada («agila», «hamburgesa»).
     - Los productos sin precio fijo (precio libre) ya salen: al tocarlos pregunta el precio.
     - Un precio guardado como texto («2.500») se lee bien (antes salía $3). */
  function lbPrecio(v){
    if(typeof v === 'number') return isFinite(v) ? v : 0;
    const t = String(v == null ? '' : v).replace(/[$\s]/g, '');
    if(/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
    const n = Number(t.replace(',', '.')); return isFinite(n) ? n : 0;
  }
  function lbCasi(a, b){   // ¿a y b difieren en máximo una letra? (de más, de menos o cambiada)
    if(a === b) return true; const la = a.length, lb2 = b.length; if(Math.abs(la - lb2) > 1) return false;
    let i = 0, j = 0, dif = 0;
    while(i < la && j < lb2){ if(a[i] === b[j]){ i++; j++; continue; } if(++dif > 1) return false; if(la > lb2) i++; else if(lb2 > la) j++; else { i++; j++; } }
    return dif + (la - i) + (lb2 - j) <= 1;
  }
  function lbSumProductos(q){
    const D0 = (typeof data !== 'undefined' && data) || {}, cats = {};
    (D0.categories || []).forEach(c => { if(c) cats[c.id] = c.name || ''; });
    const ps = (D0.products || []).filter(p => p && p.name && !p.oculto && !p.archived && lbPrecio(p.price) >= 0);
    const k = lbNorm(q), pal = k ? k.split(' ').filter(Boolean) : [];
    const conInv = p => p.stock != null && p.stock !== '' && Number(p.stock) > 0 ? 0 : 1;
    if(!pal.length) return ps.slice().sort((a, b) => conInv(a) - conInv(b) || String(a.name).localeCompare(String(b.name), 'es')).slice(0, 30);
    const puntos = p => {
      const nom = lbNorm(p.name + ' ' + (p.size || '')), todo = nom + ' ' + lbNorm(cats[p.categoryId] || ''), ws = todo.split(' ');
      let pts = 0;
      for(const w of pal){
        if(nom.split(' ').some(x => x.startsWith(w))) pts += 3;
        else if(w.length < 3) return 0;   // 2.0.31: con 1 o 2 letras, solo los que empiezan así («a» → Agua, Aguardiente…)
        else if(todo.includes(w)) pts += 2;
        else if(w.length >= 4 && ws.some(x => lbCasi(w, x) || (x.length > w.length && lbCasi(w, x.slice(0, w.length))))) pts += 1;
        else return 0;
      }
      return pts + (nom.startsWith(k) ? 5 : 0) + (lbNorm(p.name).startsWith(k) ? 2 : 0);
    };
    return ps.map(p => [p, puntos(p)]).filter(x => x[1] > 0)
      .sort((a, b) => b[1] - a[1] || conInv(a[0]) - conInv(b[0]) || String(a[0].name).localeCompare(String(b[0].name), 'es')).slice(0, 40).map(x => x[0]);
  }
  // Un producto para tocar, con su precio y lo que queda en el inventario (si lo lleva). Si ya está en la lista, dice cuántos.
  function lbProdChip(p, attr){
    const st = p.stock != null && p.stock !== '' ? Number(p.stock) : null, pr = lbPrecio(p.price);
    const ya = lbSum && attr === 'data-sumprod' ? lbSum.lineas.filter(l => !l.suelto && String(l.pid) === String(p.id)).reduce((a, l) => a + l.qty, 0) : 0;
    return '<button type="button" class="lb-sel-c' + (st !== null && st <= 0 ? ' lb-agotado' : '') + (ya ? ' lb-en-lista' : '') + '" ' + attr + '="' + esc2(p.id) + '">' + (ya ? '<em class="lb-ya">✓ ' + ya + '</em>' : '') + '<b>' + esc2(p.name + (p.size ? ' ' + p.size : '')) + '</b><small>' + (pr > 0 ? plata(pr) : 'precio libre') +
      (st !== null ? ' · ' + (st > 0 ? 'quedan ' + (Math.round(st * 100) / 100) : 'agotado') : '') + '</small></button>';
  }
  async function lbSumAgregarProd(id){
    const pr = ((data && data.products) || []).find(x => String(x.id) === String(id)); if(!pr || !lbSum) return false;
    let precio = lbPrecio(pr.price);
    const ya = lbSum.lineas.find(l => !l.suelto && String(l.pid) === String(pr.id) && (precio > 0 || l.libre));
    if(ya && precio > 0){ ya.qty++; return true; }
    if(!(precio > 0)){   // precio libre: se pregunta cada vez
      const v = lbSumarTexto(await showPrompt({ icon: '💲', title: '¿Cuánto vale ' + pr.name + '?', message: 'Este producto no tiene precio fijo. Escribe cuánto le cobras.', placeholder: 'Ej: 5000', inputMode: 'tel', type: 'text', confirmText: 'Agregar' }) || '');
      if(!v || !lbSum) return false; precio = v;
    }
    lbSum.lineas.push({ pid: pr.id, name: pr.name + (pr.size ? ' ' + pr.size : ''), price: precio, qty: 1, libre: !(lbPrecio(pr.price) > 0) || undefined });
    return true;
  }
  function lbSumPintar(){
    if(!lbSum || !$l('lbSumarOverlay')) return;
    const quien = $l('lbSumQuien').value.trim(), ya = quien ? lbSaldo(quien) : 0;
    $l('lbSumYa').textContent = quien ? (ya > 0 ? '📕 ' + quien + ' ya debe ' + plata(ya) + '.' : '✅ ' + quien + ' no debe nada ahora.') : '';
    $l('lbSumProds').innerHTML = lbSumProductos($l('lbSumBuscar').value).map(p => lbProdChip(p, 'data-sumprod')).join('') ||
      '<span class="lb-sel-nada">' + (((data && data.products) || []).length ? 'No hay productos con ese nombre: usa «Valor suelto».' : 'Todavía no tienes productos: usa «Valor suelto».') + '</span>';
    const L = lbSum.lineas;
    $l('lbSumLineas').innerHTML = L.length ? L.map((l, i) => '<div class="lb-sum-l"><span>' + esc2(l.name) + '<small>' + (l.suelto ? 'valor suelto' : plata(l.price) + ' c/u') + '</small></span>' +
      (l.suelto ? '' : '<span class="lb-sum-q"><button type="button" data-sumq="' + i + '" data-d="-1" aria-label="Uno menos">−</button><b>' + l.qty + '</b><button type="button" data-sumq="' + i + '" data-d="1" aria-label="Uno más">+</button></span>') +
      '<b class="lb-sum-v">' + plata(l.price * l.qty) + '</b><button type="button" class="lb-x" data-sumx="' + i + '" aria-label="Quitar">✕</button></div>').join('') : '<div class="lb-vacio">Toca productos o escribe un valor suelto.</div>';
    const tot = lbSumTotal();
    { const li = $l('lbSumLista'); if(li) li.classList.toggle('lb-sum-vacia', !L.length); }
    $l('lbSumTotal').textContent = plata(tot);
    $l('lbSumSi').textContent = tot > 0 ? '✅ Sumar ' + plata(tot) : 'Guardar';
    $l('lbSumSi').disabled = !(tot > 0);
  }
  function lbSumAgregarSuelto(){
    const v = lbSumarTexto($l('lbSumValor').value);
    if(!v){ try{ showToast('⚠️ Escribe un valor, por ejemplo 5000 o 2000+3000.'); }catch(e){} $l('lbSumValor').focus(); return; }
    const nota = $l('lbSumNota').value.replace(/\s+/g, ' ').trim().slice(0, 60);
    lbSum.lineas.push({ suelto: true, name: nota || 'Valor suelto', nota, price: v, qty: 1 });
    $l('lbSumValor').value = ''; $l('lbSumNota').value = ''; lbSumPintar();
  }
  async function lbSumGuardar(){
    const tot = lbSumTotal(); if(!(tot > 0)) return;
    const q0 = $l('lbSumQuien').value.replace(/\s+/g, ' ').trim().slice(0, 40);
    if(!q0){ try{ showToast('⚠️ Escribe a quién se le suma.'); }catch(e){} $l('lbSumQuien').focus(); return; }
    const quien = lbClientes().map(c => c.p).concat(lbPersonas()).find(x => lbNorm(x) === lbNorm(q0)) || lbNombreLimpio(q0);
    if(!(await lbTopeConfirmar(quien, tot))) return;
    const prods = lbSum.lineas.filter(l => !l.suelto), sueltos = lbSum.lineas.filter(l => l.suelto);
    let venta = null;
    if(prods.length && typeof window.qsRegistrarVenta === 'function'){
      venta = window.qsRegistrarVenta(prods.map(l => ({ productId: l.pid, name: l.name, qty: l.qty, price: l.price })), { method: 'debe', deudor: quien });
      if(venta){ venta.tableName = '📒 Pedido aparte'; }
    } else if(prods.length) prods.forEach(l => sueltos.push({ name: l.qty + ' × ' + l.name, nota: l.qty + ' × ' + l.name, price: l.price * l.qty, qty: 1 }));
    sueltos.forEach(l => lbAgregar('debe', quien, l.price * l.qty, l.nota || ''));
    if(LB().ocultos) delete LB().ocultos[lbK(quien)];
    saveData();
    $l('lbSumarOverlay').classList.remove('show'); lbSum = null;
    try{ typeof renderHistorial === 'function' && renderHistorial(); }catch(e){}
    lbAbrirPersona = null; lbPintar();
    lbResponder('➕ Listo: a ' + quien + ' se le sumaron ' + plata(tot) + (venta && venta.invoiceNo ? ' (factura ' + venta.invoiceNo + ')' : '') + '. Ahora debe ' + plata(lbSaldo(quien)) + '.');
  }
  function lbSumAbrir(quien){
    lbSum = { lineas: [] };
    let ov = $l('lbSumarOverlay');
    if(!ov){
      ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'lbSumarOverlay';
      ov.innerHTML = '<div class="modal lb-sum" role="dialog" aria-modal="true" aria-labelledby="lbSumT"><div class="modal-title-row"><h2 id="lbSumT">➕ Sumarle</h2><button type="button" class="rename-table-btn" id="lbSumCerrar" aria-label="Cerrar">✕</button></div>' +
        '<input id="lbSumQuien" class="mz-in" placeholder="¿A quién? (nombre)" autocomplete="off" maxlength="40">' +
        '<div class="lb-sum-ya" id="lbSumYa" aria-live="polite"></div>' +
        '<div class="lb-sum-st">🛒 Productos</div><input type="search" id="lbSumBuscar" class="lb-buscar" placeholder="🔎 Escribe una letra o el nombre" autocomplete="off" enterkeyhint="search">' +
        '<div class="lb-sel-l lb-sum-prods" id="lbSumProds"></div>' +
        '<div class="lb-sum-st">💲 Sin producto (un valor)</div><div class="lb-sum-suelto"><input id="lbSumValor" class="mz-in" inputmode="tel" placeholder="Ej: 5000" autocomplete="off"><input id="lbSumNota" class="mz-in" placeholder="¿De qué?" maxlength="60" autocomplete="off"><button type="button" class="btn-ghost" id="lbSumAgregar" aria-label="Añadir el valor">➕</button></div>' +
        '<div class="lb-sum-lista" id="lbSumLista"><div class="lb-sum-st">🧾 Lo que se le suma</div><div class="lb-sum-lineas" id="lbSumLineas"></div></div>' +
        '<div class="lb-sum-pie"><div class="lb-sum-tot"><span>Total a sumar</span><b id="lbSumTotal">$0</b></div>' +
        '<div class="lb-form-a"><button type="button" class="btn-close" id="lbSumNo">Cancelar</button><button type="button" class="btn-primary" id="lbSumSi">Guardar</button></div></div></div>';
      document.body.appendChild(ov);
      const cerrar = () => { ov.classList.remove('show'); lbSum = null; };
      $l('lbSumCerrar').onclick = cerrar; $l('lbSumNo').onclick = cerrar;
      $l('lbSumBuscar').addEventListener('input', lbSumPintar);
      $l('lbSumQuien').addEventListener('input', lbSumPintar);
      $l('lbSumAgregar').onclick = lbSumAgregarSuelto;
      $l('lbSumValor').addEventListener('keydown', e => { if(e.key === 'Enter') lbSumAgregarSuelto(); });
      $l('lbSumNota').addEventListener('keydown', e => { if(e.key === 'Enter') lbSumAgregarSuelto(); });
      $l('lbSumSi').onclick = lbSumGuardar;
      ov.addEventListener('click', e => {
        if(!lbSum) return;
        const pb = e.target.closest('[data-sumprod]');
        if(pb){ lbSumAgregarProd(pb.dataset.sumprod).then(ok => { if(!ok) return; const bb = $l('lbSumBuscar'); if(bb && bb.value){ bb.value = ''; bb.blur(); } lbSumPintar();
          if(typeof showToast === 'function') showToast('🛒 Agregado: ' + pb.querySelector('b').textContent); }); return; }
        const qb = e.target.closest('[data-sumq]');
        if(qb){ const l = lbSum.lineas[+qb.dataset.sumq]; if(l){ l.qty = Math.max(0, l.qty + (+qb.dataset.d)); if(!l.qty) lbSum.lineas.splice(+qb.dataset.sumq, 1); } lbSumPintar(); return; }
        const xb = e.target.closest('[data-sumx]');
        if(xb){ lbSum.lineas.splice(+xb.dataset.sumx, 1); lbSumPintar(); return; }
      });
    }
    $l('lbSumQuien').value = String(quien || '').replace(LB_SIN, '').trim();
    $l('lbSumBuscar').value = ''; $l('lbSumValor').value = ''; $l('lbSumNota').value = '';
    { const dl = $l('lbPersonasList'); if(dl){ $l('lbSumQuien').setAttribute('list', 'lbPersonasList'); dl.innerHTML = lbClientes().map(c => '<option value="' + esc2(c.p) + '">').join(''); } }
    lbSumPintar(); ov.classList.add('show');
    if(!$l('lbSumQuien').value) $l('lbSumQuien').focus();
  }
  window.libretaSumar = lbSumAbrir;

  // ---------- Pantalla ----------
  // 🗂️ 2.0.25: una sola lista a la vista (Me deben · Clientes · Pagos · Últimos). Se recuerda la última mientras la app esté abierta.
  let lbTab = 'deben';
  function lbPestana(t){
    lbTab = t; const m = document.querySelector('#libretaOverlay .lb-modal'); if(!m) return;
    m.dataset.tab = t;
    m.querySelectorAll('.lb-tabs [data-tab]').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  }
  window.libretaPestana = lbPestana;
  function lbCrear(){
    if($l('libretaOverlay')) return;
    const ov = document.createElement('div');
    ov.className = 'overlay'; ov.id = 'libretaOverlay';
    ov.innerHTML = '<div class="modal lb-modal"><div class="modal-title-row"><h2>📒 Mi libreta</h2><button class="rename-table-btn" id="lbCerrar" title="Cerrar">✕</button></div>' +
      // 🎨 2.0.29: lo que el dueño viene a ver, primero y grande: cuánto le deben.
      '<button type="button" class="lb-resumen" id="lbResumen" aria-label="Ver quién me debe"><span>Te deben</span><b id="lbResTot">$0</b><small id="lbResSub"></small></button>' +
      '<button type="button" class="lb-mic" id="lbMic">🎤 Toca y habla</button>' +
      '<div class="lb-ej"><details class="lb-ej-mas"><summary>💡 ¿Qué le puedo decir?</summary>«Juan me debe 20 mil» · «Juan me pagó 10 mil»<br>«Agrégame a la lista negra 30 mil para Julián» · «Julián quedó debiendo 30 mil»<br>«Saca a Pedro de la lista negra» (pagó todo)<br>«Le pagué a Pedro 50 mil» · «¿Quién me debe?»<br>«Le pagué a Postobón 200 mil» · «Le debo a Alpina 80 mil» · «¿Cuánto le debo a los proveedores?»<br>«Cuánto es 20 mil más 15 mil» (cuenta suelta)<br>«Súmame 13.400», y después «súmame 15.200» (se va sumando solo)<br>«Cuánto llevo» · «Réstame» o «corrige» (si algo quedó mal)</details></div>' +   // 2.0.25: todo plegado (antes ocupaba media pantalla)
      '<div class="lb-resp" id="lbRespuesta" hidden></div>' +
      // 🗂️ 2.0.25 («se ve todo muy acumulado»): 2 botones grandes para lo de todos los días y fichas pequeñas para lo demás.
      '<div class="lb-btns"><button type="button" class="lb-b lb-debe" data-t="debe"><i>📕</i><span>Alguien me debe</span></button><button type="button" class="lb-b lb-abono" data-t="abono"><i>✅</i><span>Me pagaron</span></button></div>' +
      '<div class="lb-chips"><button type="button" class="lb-b lb-chip lb-emp" data-t="emp" title="Pagué a un empleado"><i>👷</i>Pagué a empleado</button><button type="button" class="lb-b lb-chip lb-prov" data-t="prov" title="Pagué a un proveedor"><i>📦</i>Pagué a proveedor</button>' +
      '<button type="button" class="lb-b lb-chip lb-pdeb" data-t="pdeb" title="Le debo a un proveedor"><i>🧾</i>Le debo a proveedor</button><button type="button" class="lb-chip lb-calc-btn" id="lbCalcAbrir"><i>🧮</i>Calculadora</button></div>' +
      '<div class="lb-calc" id="lbCalcBox" hidden>' +
      '<div class="lb-calc-pant" id="lbCalcPant">0</div>' +
      '<div class="lb-calc-grid">' +
      '<button type="button" data-k="C">C</button><button type="button" data-k="⌫">⌫</button><button type="button" data-k="%">%</button><button type="button" data-k="÷" class="lb-calc-op">÷</button>' +
      '<button type="button" data-k="7">7</button><button type="button" data-k="8">8</button><button type="button" data-k="9">9</button><button type="button" data-k="×" class="lb-calc-op">×</button>' +
      '<button type="button" data-k="4">4</button><button type="button" data-k="5">5</button><button type="button" data-k="6">6</button><button type="button" data-k="−" class="lb-calc-op">−</button>' +
      '<button type="button" data-k="1">1</button><button type="button" data-k="2">2</button><button type="button" data-k="3">3</button><button type="button" data-k="+" class="lb-calc-op">+</button>' +
      '<button type="button" data-k="0" class="lb-calc-0">0</button><button type="button" data-k=".">.</button><button type="button" data-k="=" class="lb-calc-ig">=</button>' +
      '</div></div>' +
      '<div class="lb-form" id="lbForm" hidden><div class="lb-form-t" id="lbFormT"></div>' +
      '<input id="lbPersona" class="mz-in" list="lbPersonasList" placeholder="Nombre" autocomplete="off"><datalist id="lbPersonasList"></datalist>' +
      '<input id="lbMonto" class="mz-in" type="text" inputmode="tel" placeholder="¿Cuánta plata? (ej. 20000 o 5000+3000)" autocomplete="off">' +
      // 🛒 2.0.28: «déjame añadir los productos que ya tengo en el inventario en los fiados»: se tocan aquí mismo.
      '<div class="lb-form-prods" id="lbFormProds" hidden><div class="lb-sum-st">🛒 O toca productos del inventario</div><input type="search" id="lbFormBuscar" class="lb-buscar" placeholder="🔎 Escribe una letra o el nombre" autocomplete="off" enterkeyhint="search"><div class="lb-sel-l lb-sum-prods" id="lbFormProdL"></div></div>' +
      // 1.99.55: cómo se pagó (el efectivo entra o sale de la caja; la transferencia no)
      '<div class="lb-met" id="lbMet" hidden><button type="button" data-met="efectivo" class="on">💵 Efectivo</button><button type="button" data-met="transferencia">📱 Transferencia</button></div>' +
      '<div class="lb-form-a"><button type="button" class="btn-close" id="lbFormNo">Cancelar</button><button type="button" class="btn-primary" id="lbFormSi">Guardar</button></div></div>' +
      '<div class="lb-tabs" role="tablist"><button type="button" role="tab" data-tab="deben"><i>📕</i>Me deben<em id="lbTabDeben"></em></button><button type="button" role="tab" data-tab="clientes"><i>👥</i>Clientes<em id="lbTabCli"></em></button>' +
      '<button type="button" role="tab" data-tab="pagos"><i>💼</i>Pagos</button><button type="button" role="tab" data-tab="ultimos"><i>🕘</i>Últimos</button></div>' +
      '<div class="lb-sec" data-tab="deben"><div class="lb-sec-t">📕 Me deben <b id="lbTotDeben"></b></div>' +
      // 1.99.42 · Con muchos que deben, buscar a uno por su nombre (antes había que bajar toda la lista: «no aparece Camila»).
      '<input type="search" id="lbBuscarDeben" class="lb-buscar" placeholder="🔎 Buscar quién me debe" aria-label="Buscar quién me debe" autocomplete="off" hidden>' +
      '<div class="lb-viejos" id="lbViejos" hidden></div><div id="lbDeben"></div></div>' +
      // 👥 2.0.24: todos los clientes (los que deben y los que están al día): crear, editar, quitar.
      '<div class="lb-sec lb-cli-sec" data-tab="clientes"><div class="lb-sec-t">👥 Mis clientes <b id="lbTotCli"></b></div>' +
      '<div class="lb-cli-top"><input type="search" id="lbBuscarCli" class="lb-buscar" placeholder="🔎 Buscar cliente" aria-label="Buscar cliente" autocomplete="off" hidden><button type="button" class="btn-primary lb-cli-nuevo" id="lbCliNuevo">➕ Nuevo cliente</button></div>' +
      '<div id="lbClientes" class="lb-cli-lista"></div><div id="lbQuitados"></div></div>' +
      '<div class="lb-sec" data-tab="pagos"><div class="lb-sec-t">👷 Pagos a empleados este mes <b id="lbTotEmp"></b></div><div id="lbEmp"></div></div>' +
      '<div class="lb-sec" data-tab="pagos"><div class="lb-sec-t">🧾 Le debo a proveedores <b id="lbTotDebo"></b></div><div id="lbDebo"></div></div>' +
      '<div class="lb-sec" data-tab="pagos"><div class="lb-sec-t">📦 Pagado a proveedores este mes <b id="lbTotProv"></b></div><div id="lbProv"></div></div>' +
      '<div class="lb-sec" data-tab="ultimos"><div class="lb-sec-t">🕘 Lo último que anoté</div><div id="lbMovs"></div></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if(e.target === ov) ov.classList.remove('show'); });
    $l('lbCerrar').onclick = () => ov.classList.remove('show');
    ov.querySelector('.lb-tabs').onclick = e => { const t = e.target.closest('[data-tab]'); if(t) lbPestana(t.dataset.tab); };
    lbPestana(lbTab);
    $l('lbResumen').onclick = () => { lbPestana('deben'); const t = ov.querySelector('.lb-tabs'); if(t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    let tipoForm = null;
    ov.querySelectorAll('.lb-b').forEach(b => b.onclick = () => {
      tipoForm = b.dataset.t;
      $l('lbFormT').textContent = { debe: '📕 ¿Quién te debe y cuánto?', abono: '✅ ¿Quién te pagó y cuánto?', emp: '👷 ¿A quién le pagaste y cuánto?', prov: '📦 ¿A qué proveedor le pagaste y cuánto?', pdeb: '🧾 ¿A qué proveedor le debes y cuánto?' }[tipoForm];
      $l('lbPersonasList').innerHTML = (tipoForm === 'emp' ? [...new Set(LB().movs.filter(m => m.tipo === 'emp').map(m => m.persona))] : tipoForm === 'abono' ? lbDeudores().map(x => x[0]) : tipoForm === 'prov' || tipoForm === 'pdeb' ? lbProveedores() : lbClientes().map(c => c.p)).map(p => '<option value="' + esc2(p) + '">').join('');
      $l('lbPersona').value = ''; $l('lbMonto').value = '';
      $l('lbMet').hidden = !(tipoForm === 'abono' || tipoForm === 'prov' || tipoForm === 'emp');
      $l('lbMet').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.met === 'efectivo'));
      $l('lbFormProds').hidden = tipoForm !== 'debe'; $l('lbFormBuscar').value = ''; if(tipoForm === 'debe') lbFormProdPintar();
      $l('lbForm').hidden = false; $l('lbPersona').focus();
    });
    $l('lbMet').onclick = e => { const x = e.target.closest('[data-met]'); if(x) $l('lbMet').querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x)); };
    $l('lbFormNo').onclick = () => { $l('lbForm').hidden = true; };
    const lbFormProdPintar = () => { $l('lbFormProdL').innerHTML = lbSumProductos($l('lbFormBuscar').value).map(p => lbProdChip(p, 'data-formprod')).join('') || '<span class="lb-sel-nada">' + (((data && data.products) || []).length ? 'No hay productos con ese nombre.' : 'Todavía no tienes productos.') + '</span>'; };
    $l('lbFormBuscar').addEventListener('input', lbFormProdPintar);
    // Tocar un producto pasa a «➕ Sumarle» con el nombre escrito, ese producto y lo que ya estaba en «¿Cuánta plata?».
    $l('lbFormProdL').addEventListener('click', e => {
      const b = e.target.closest('[data-formprod]'); if(!b) return;
      const n = $l('lbPersona').value, v = lbSumarTexto($l('lbMonto').value);
      $l('lbForm').hidden = true; lbSumAbrir(n);
      if(v) lbSum.lineas.push({ suelto: true, name: 'Valor suelto', nota: '', price: v, qty: 1 });
      lbSumAgregarProd(b.dataset.formprod).then(() => lbSumPintar());
    });
    // ---------- Calculadora de botones (suma, resta, multiplica, divide) ----------
    // Igual que cualquier calculadora de bolsillo: un acumulador, un operador pendiente y lo que
    // se va tecleando. «=» resuelve de una; encadenar operadores («20 + 5 ×») va calculando de
    // a poco, como en una calculadora de verdad.
    let calcAcc = null, calcOp = null, calcTexto = '0', calcNueva = false;
    const calcPintar = () => { $l('lbCalcPant').textContent = calcTexto; };
    const calcNum = s => { const n = Number(String(s).replace(',', '.')); return isFinite(n) ? n : 0; };
    const calcOpera = (a, op, b) => op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : (b === 0 ? NaN : a / b);
    $l('lbCalcAbrir').onclick = () => {
      const box = $l('lbCalcBox'); box.hidden = !box.hidden;
      if(!box.hidden){ calcAcc = null; calcOp = null; calcTexto = '0'; calcNueva = false; calcPintar(); }
    };
    ov.querySelectorAll('.lb-calc-grid button').forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      if(k === 'C'){ calcAcc = null; calcOp = null; calcTexto = '0'; calcNueva = false; }
      else if(k === '⌫'){ calcTexto = calcTexto.length > 1 ? calcTexto.slice(0, -1) : '0'; }
      else if(k === '%'){ calcTexto = numFmt(calcNum(calcTexto) / 100); calcNueva = true; }
      else if(k === '.'){ if(calcNueva){ calcTexto = '0.'; calcNueva = false; } else if(!calcTexto.includes('.')) calcTexto += '.'; }
      else if(/^[0-9]$/.test(k)){ calcTexto = (calcTexto === '0' || calcNueva) ? k : calcTexto + k; calcNueva = false; }
      else if(['+', '−', '×', '÷'].includes(k)){
        const n = calcNum(calcTexto);
        calcAcc = calcAcc === null ? n : calcOpera(calcAcc, calcOp, n);
        calcOp = k; calcNueva = true; calcTexto = numFmt(calcAcc);
      } else if(k === '='){
        const n = calcNum(calcTexto);
        const r = calcAcc === null ? n : calcOpera(calcAcc, calcOp, n);
        calcTexto = isNaN(r) ? 'No se puede dividir entre 0' : numFmt(r);
        if(!isNaN(r)) try{ hablar('son ' + numFmt(r) + ' pesos'); }catch(e){}
        calcAcc = null; calcOp = null; calcNueva = true;
      }
      calcPintar();
    });
    $l('lbFormSi').onclick = () => {
      const p = $l('lbPersona').value.trim().replace(/\s+/g, ' '), n = lbSumarTexto($l('lbMonto').value) || 0;   // ➕ 2.0.27: también «5000+3000»
      if(!p) return lbResponder('Escribe el nombre.');
      if(!(n > 0)) return lbResponder('Escribe cuánta plata.');
      const nombre = (tipoForm === 'prov' || tipoForm === 'pdeb' ? lbProveedores() : lbPersonas()).find(x => lbNorm(x) === lbNorm(p)) || p.charAt(0).toUpperCase() + p.slice(1);
      $l('lbForm').hidden = true;
      const metEl = $l('lbMet').querySelector('button.on'), met = metEl && !$l('lbMet').hidden ? metEl.dataset.met : 'efectivo';
      // Con los botones se sabe qué es: se anota directo (sin adivinar por las palabras).
      if(tipoForm === 'prov' || tipoForm === 'pdeb' || tipoForm === 'emp'){
        const debia = lbDeboProv(nombre), m = lbAgregar(tipoForm, nombre, n, '', tipoForm === 'pdeb' ? null : { metodo: met });
        lbResponder((tipoForm === 'pdeb' ? '🧾 Anotado: le debes ' + plata(n) + ' a ' + nombre + '. En total le debes ' + plata(lbDeboProv(nombre)) + '.'
          : tipoForm === 'prov' ? '📦 Anotado: le pagaste ' + plata(n) + ' a ' + nombre + '.' + (m.enlazada ? ' Es la factura escaneada (no se cuenta dos veces).' : ' Queda como gasto de proveedores en Contabilidad.') + (debia > 0 ? (lbDeboProv(nombre) > 0 ? ' Todavía le debes ' + plata(lbDeboProv(nombre)) + '.' : ' Ya no le debes nada.') : '')
          : '👷 Anotado: le pagaste ' + plata(n) + ' a ' + nombre + '. Este mes van ' + plata(lbPagadoMes(nombre)) + '.') + (tipoForm !== 'pdeb' && met === 'transferencia' ? ' 📱 Por transferencia: no sale de la caja.' : ''));
        return;
      }
      if(tipoForm === 'debe' && lbTopeInfo(nombre, n) && lbTopeInfo(nombre, n).pasa){
        lbTopeConfirmar(nombre, n).then(ok => { if(!ok) return lbResponder('No se anotó el fiado de ' + nombre + '.'); const r = lbEntender(nombre + ' me debe ' + n); if(r) lbResponder(r.texto); });
        return;
      }
      const frase = tipoForm === 'debe' ? nombre + ' me debe ' + n : nombre + ' me pagó ' + n + (met === 'transferencia' ? ' por transferencia' : '');
      const r = lbEntender(frase); if(r) lbResponder(r.texto);
    };
    ov.addEventListener('click', e => {
      const dp = e.target.closest('.lb-deudor');
      if(dp && !e.target.closest('button')){ lbAbrirPersona = lbAbrirPersona === dp.dataset.persona ? null : dp.dataset.persona; lbPintar(); return; }
      const tb = e.target.closest('[data-tope]');
      if(tb){ lbPonerTope(tb.dataset.tope); return; }
      const cb = e.target.closest('[data-cobrar]');
      if(cb){ lbCobrar(cb.dataset.cobrar); return; }
      const ab = e.target.closest('[data-abono]');
      if(ab){ const b = ov.querySelector('.lb-b[data-t="abono"]'); if(b){ b.click(); $l('lbPersona').value = ab.dataset.abono.replace(LB_SIN, ''); $l('lbMonto').focus(); $l('lbForm').scrollIntoView({ block: 'center', behavior: 'smooth' }); } return; }
      const nb = e.target.closest('[data-nombrar]');
      if(nb){ lbNombrar(nb.dataset.nombrar); return; }
      const pc = e.target.closest('[data-pagacta]');
      if(pc){ lbPagarCuenta(pc.dataset.pagacta, pc.dataset.quien, pc.dataset.metodo); return; }
      const pt = e.target.closest('[data-pagotodo]');
      if(pt){
        const quien = pt.dataset.pagotodo;
        // Una cuenta sin nombre («❓ Sin nombre · Mesa 3 · 18 nov») no pasa por las palabras: se salda directo.
        if(quien.indexOf(LB_SIN) === 0){ const debia = lbSaldo(quien); if(debia > 0){ lbAgregar('abono', quien, debia, 'pagó todo'); lbResponder('✅ Listo: ' + quien.replace(LB_SIN, '') + ' quedó a paz y salvo (' + plata(debia) + ').'); } return; }
        const r = lbEntender(quien + ' pagó todo'); if(r) lbResponder(r.texto); return;
      }
      const cf = e.target.closest('[data-clifiar]') || e.target.closest('[data-sumar]');
      if(cf){ lbSumAbrir(cf.dataset.clifiar || cf.dataset.sumar); return; }   // ➕ 2.0.27: productos y valores sueltos
      const cm = e.target.closest('[data-climenu]');
      if(cm){ lbCliAbierto = lbCliAbierto === cm.dataset.climenu ? null : cm.dataset.climenu; lbClientesHtml(); return; }
      const ce = e.target.closest('[data-cliedit]');
      if(ce){ lbEditarCliente(ce.dataset.cliedit); return; }
      const cq = e.target.closest('[data-cliquitar]');
      if(cq){ lbQuitarCliente(cq.dataset.cliquitar); return; }
      const cd = e.target.closest('[data-clidevolver]');
      if(cd){ lbDevolverCliente(cd.dataset.clidevolver); return; }
      const del = e.target.closest('[data-borrar]');
      if(del){
        const idB = del.dataset.borrar;
        if(LB().movs.some(m => m.id === idB)) showConfirm({ icon: '📒', title: '¿Borrar este apunte?', message: 'Se quita de la libreta.', confirmText: 'Sí, borrar' }).then(si => {
          const l = LB().movs, i = l.findIndex(m => m.id === idB);   // se busca otra vez: pudo cambiar mientras preguntaba
          if(si && i >= 0){ lbQuitarMov(l[i]); l.splice(i, 1); saveData(); lbPintar(); }
        });
      }
    });
    $l('lbMic').onclick = lbEscuchar;
    $l('lbCliNuevo').onclick = () => lbNuevoCliente();
    $l('lbBuscarCli').addEventListener('input', () => lbFiltrarClientes());
  }
  // ✏️ 1.99.24: ponerle el nombre a una cuenta que quedó debiendo sin nombre. Se guarda en la cuenta (persona y pagos «debe»
  // sin nombre), así sale con su nombre en la libreta, en Historial y en todos los equipos.
  async function lbNombrar(etq){
    const hs = lbHist().filter(h => (h.debt || 0) > 0 && lbPartes(h).some(x => x.n === etq));
    if(!hs.length) return;
    const n0 = typeof showPrompt === 'function' ? await showPrompt({ icon: '📒', title: '¿Quién quedó debiendo?', message: etq.replace(LB_SIN, '') + ' · ' + plata(hs.reduce((s, h) => s + lbParteDe(h, etq), 0)), placeholder: 'Nombre', confirmText: 'Guardar' }) : window.prompt('¿Quién quedó debiendo?');
    const n = String(n0 || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if(!n) return;
    const nombre = lbPersonas().find(x => lbNorm(x) === lbNorm(n)) || n;
    hs.forEach(h => {
      if(!String(h.person || '').trim()) h.person = nombre;
      (h.payments || []).forEach(x => { if(x && x.method === 'debe' && (!String(x.note || '').trim() || LB_GENERICO.test(String(x.note).trim()))) x.note = nombre; });
    });
    saveData(); lbAbrirPersona = nombre; lbPintar();
    try{ typeof renderHistorial === 'function' && renderHistorial(); }catch(e){}
    lbResponder('📒 Listo: esa cuenta quedó a nombre de ' + nombre + '.');
  }
  /* 1.99.48 · «Que el cliente me pague cuentas una por una, no todo de una vez» (pedido del dueño). Al abrir a la persona:
     sus cuentas que deben, cada una con su día, su número y lo que debe, y «💵 Pagó esta» / «📱 Por transferencia». Solo
     se salda ESA cuenta (antes un pago se repartía desde la más vieja). Pregunta antes de anotarlo. */
  function lbCuentasHtml(p){
    const l = lbMesasDe(p).sort((a, b) => new Date(a.date) - new Date(b.date)); if(!l.length) return '';
    const fecha = d => { try{ return new Date(d).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }); }catch(e){ return ''; } };
    const lugar = h => { try{ return h.tableName || (h.table ? tableLabel(h.table) : 'Venta'); }catch(e){ return h.tableName || 'Venta'; } };
    return '<div class="lb-cuentas"><div class="lb-cuentas-t">💳 Cuentas que debe (' + l.length + ') · toca la que paga</div>' + l.map(h => '<div class="lb-cta"><span><b>' + esc2(h.invoiceNo || lugar(h)) + '</b><small>' + esc2(fecha(h.date)) + (h.invoiceNo ? ' · ' + esc2(lugar(h)) : '') + '</small></span><b class="lb-cta-v">' + plata(lbParteDe(h, p)) + '</b>' +
      '<span class="lb-cta-b"><button type="button" class="btn-ghost" data-pagacta="' + esc2(h.id) + '" data-quien="' + esc2(p) + '" data-metodo="efectivo">💵 Pagó esta</button><button type="button" class="btn-ghost" data-pagacta="' + esc2(h.id) + '" data-quien="' + esc2(p) + '" data-metodo="transferencia">📱 Transferencia</button></span></div>').join('') + '</div>';
  }
  async function lbPagarCuenta(hid, quien, metodo){
    const h = lbHist().find(x => x.id === hid), v = h ? lbParteDe(h, quien) : 0; if(!h || !(v > 0)) return;
    const que = (h.invoiceNo ? 'la cuenta ' + h.invoiceNo : 'esa cuenta') + ' de ' + plata(v);
    const ok = typeof showConfirm === 'function' ? await showConfirm({ icon: metodo === 'efectivo' ? '💵' : '📱', title: '¿' + quien.replace(LB_SIN, '') + ' pagó ' + que + '?', message: (metodo === 'efectivo' ? 'En efectivo' : 'Por transferencia') + '. Solo se salda esa cuenta; las demás siguen debiendo.', confirmText: 'Sí, pagó', cancelText: 'No' }) : true;
    if(!ok) return;
    lbAgregar('abono', quien, v, 'pagó ' + (h.invoiceNo || 'una cuenta'), { solo: hid, metodo });
    const queda = lbSaldo(quien);
    lbResponder('✅ ' + quien.replace(LB_SIN, '') + ' pagó ' + que + (metodo === 'efectivo' ? '' : ' por transferencia') + '. ' + (queda > 0 ? 'Todavía debe ' + plata(queda) + '.' : 'Quedó a paz y salvo.'));
  }
  function lbFiltrarDeben(){
    const b = $l('lbBuscarDeben'), q = lbNorm(b && !b.hidden ? b.value : '');
    let n = 0;
    document.querySelectorAll('#lbDeben .lb-deudor').forEach(f => { const v = !q || lbNorm(f.dataset.persona).includes(q); f.hidden = !v; if(v) n++; });
    const nada = $l('lbDebenNada'); if(nada) nada.hidden = !(q && !n);
  }
  /* 1.99.43 · El último fiado anotado sale SIEMPRE de primero (pedido del dueño), marcado «🆕 Último fiado» con cuándo se
     anotó. Si esa persona ya pagó todo, sale de primero el último fiado de alguien que todavía debe. (1.99.42 lo hacía solo
     durante la primera hora.) */
  function lbReciente(deben){
    const ok = new Set(deben.map(x => lbNorm(x[0]) || x[0])); let mejor = null;
    const ver = (n, f) => { const t = new Date(f).getTime(), k = lbNorm(n) || n; if(n && t && ok.has(k) && (!mejor || t > mejor.t)) mejor = { k, t }; };
    lbHist().forEach(h => { if((h.debt || 0) > 0) lbPartes(h).forEach(x => ver(x.n, h.date)); });
    LB().movs.forEach(m => { if(m && m.tipo === 'debe') ver(m.persona, m.fecha); });
    return mejor;
  }
  function lbHace(t){
    const min = Math.round((Date.now() - t) / 60000);
    if(min < 1) return 'ahora';
    if(min < 60) return 'hace ' + min + ' min';
    const f = new Date(t), hoy = new Date(), ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
    const hora = f.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    if(f.toDateString() === hoy.toDateString()) return 'hoy ' + hora;
    if(f.toDateString() === ayer.toDateString()) return 'ayer ' + hora;
    return f.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + ' ' + hora;
  }
  function lbPintar(){
    if(!$l('libretaOverlay') || !data) return;
    // 🎤 2.0.26 (pedido del dueño): el micrófono y los ejemplos de voz de la libreta son del modo fácil; sin él no salen.
    { const facil = !!data.easyMode, mic = $l('lbMic'), ej = document.querySelector('#libretaOverlay .lb-ej');
      if(mic) mic.hidden = !facil; if(ej) ej.hidden = !facil; }
    const d = lbDeudores();
    const recO = lbReciente(d), rec = recO ? recO.k : '', iRec = rec ? d.findIndex(x => (lbNorm(x[0]) || x[0]) === rec) : -1;
    if(iRec > 0) d.unshift(d.splice(iRec, 1)[0]);
    { const tb = $l('lbTabDeben'); if(tb) tb.textContent = d.length ? String(d.length) : ''; }
    { const tot = d.reduce((a, x) => a + x[1], 0), viejos = d.filter(x => lbDias(lbDesde(x[0])) > 30).length, debo = lbPorPagar().reduce((a, x) => a + x[1], 0), r = $l('lbResumen');
      if(r){ r.classList.toggle('lb-res-cero', !d.length);
        $l('lbResTot').textContent = d.length ? plata(tot) : 'Nadie te debe';
        $l('lbResSub').textContent = [d.length ? d.length + (d.length === 1 ? ' persona' : ' personas') : '¡Todo está pagado!', viejos ? '⏰ ' + viejos + ' hace más de 30 días' : '', debo > 0 ? 'Tú le debes a proveedores ' + plata(debo) : ''].filter(Boolean).join(' · '); } }
    $l('lbTotDeben').textContent = d.length ? plata(d.reduce((s, x) => s + x[1], 0)) + ' · ' + d.length + (d.length === 1 ? ' persona' : ' personas') : '';
    { const v = d.filter(x => lbDias(lbDesde(x[0])) > 30), el = $l('lbViejos');
      if(el){ el.hidden = !v.length; el.textContent = v.length ? '⏰ ' + v.length + (v.length === 1 ? ' persona debe' : ' personas deben') + ' hace más de 30 días: ' + plata(v.reduce((a, x) => a + x[1], 0)) + '. Toca su nombre y «💬 Cobrar por WhatsApp».' : ''; } }
    const bus = $l('lbBuscarDeben');
    if(bus){ bus.hidden = d.length < 6; if(!bus._ok){ bus._ok = 1; bus.addEventListener('input', lbFiltrarDeben); } }
    $l('lbDeben').innerHTML = (d.length ? '<div class="lb-vacio" id="lbDebenNada" hidden>Nadie con ese nombre te debe.</div>' : '') + (d.length ? d.map(([p, s]) => {
      const mesas = lbMesasDe(p).length;
      const abierto = lbAbrirPersona === p;
      const sinNombre = p.indexOf(LB_SIN) === 0;
      const nuevo = iRec >= 0 && (lbNorm(p) || p) === rec;
      const meta = [lbEdadHtml(p)];
      if(lbTope(p)) meta.push('<i class="lb-tope' + (s > lbTope(p) ? ' lb-tope-pasa' : s >= lbTope(p) * 0.8 ? ' lb-tope-casi' : '') + '">🚦 ' + (s > lbTope(p) ? 'pasó su tope de ' : 'tope ') + plata(lbTope(p)) + '</i>');
      if(mesas) meta.push('🍽️ ' + mesas + (mesas === 1 ? ' cuenta' : ' cuentas'));
      // 🗂️ 2.0.25: el nombre con todo el ancho; a la derecha cuánto debe y «Pagó todo» (antes el nombre quedaba en una columna angosta)
      return '<div class="lb-fila lb-deudor' + (nuevo ? ' lb-nuevo' : '') + (abierto ? ' lb-abierto' : '') + '" data-persona="' + esc2(p) + '"><span class="lb-d-info">' + (nuevo ? '<em class="lb-nuevo-t">🆕 Último fiado · ' + lbHace(recO.t) + '</em>' : '') +
        '<strong class="lb-d-n">' + esc2(p) + '</strong>' + (sinNombre ? ' <button type="button" class="btn-ghost lb-nombrar" data-nombrar="' + esc2(p) + '">✏️ ¿Quién es?</button>' : '') + '<small>' + meta.join(' · ') + '</small></span>' +
        '<span class="lb-d-der"><b>' + plata(s) + '</b><button type="button" class="lb-pagotodo" data-pagotodo="' + esc2(p) + '" title="Pagó todo lo que debe" aria-label="' + esc2(p.replace(LB_SIN, '')) + ' pagó todo">✅ Pagó</button></span><i class="lb-chev" aria-hidden="true">' + (abierto ? '▴' : '▾') + '</i></div>' +
        (abierto ? '<div class="lb-acc"><button type="button" class="btn-ghost lb-sumar-b" data-sumar="' + esc2(p) + '">➕ Sumarle</button><button type="button" class="btn-ghost" data-abono="' + esc2(p) + '">💵 Abonó una parte</button><button type="button" class="btn-ghost lb-wa" data-cobrar="' + esc2(p) + '">💬 Cobrar por WhatsApp</button><button type="button" class="btn-ghost" data-tope="' + esc2(p) + '">🚦 ' + (lbTope(p) ? 'Tope ' + plata(lbTope(p)) : 'Ponerle tope') + '</button></div>' : '') +
        (abierto ? lbCuentasHtml(p) : '') +
        (abierto ? '<div class="lb-hist">' + lbHistorial(p).map(e => '<div class="lb-ev"><span>' + e.t + (e.d && e.d !== 'todo' ? ' · ' + esc2(e.d) : e.d === 'todo' ? ' (todo)' : '') + '<small>' + new Date(e.f).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</small></span><b>' + plata(e.m) + '</b></div>').join('') + '</div>' : '');
    }).join('') : '<div class="lb-vacio">Nadie te debe nada 🎉</div>');
    lbFiltrarDeben();
    lbClientesHtml();
    const e = lbEmpleadosMes();
    $l('lbTotEmp').textContent = e.length ? plata(e.reduce((s, x) => s + x[1], 0)) : '';
    $l('lbEmp').innerHTML = e.length ? e.map(([p, s]) => '<div class="lb-fila"><span>' + esc2(p) + '</span><b>' + plata(s) + '</b></div>').join('') : '<div class="lb-vacio">Todavía no hay pagos este mes.</div>';
    const pp = lbPorPagar();
    $l('lbTotDebo').textContent = pp.length ? plata(pp.reduce((a, x) => a + x[1], 0)) : '';
    $l('lbDebo').innerHTML = pp.length ? pp.map(([p, s]) => '<div class="lb-fila"><span>' + esc2(p) + '</span><b>' + plata(s) + '</b></div>').join('') : '<div class="lb-vacio">No le debes a ningún proveedor.</div>';
    const pv = lbPagadoProvMes();
    $l('lbTotProv').textContent = pv.length ? plata(pv.reduce((a, x) => a + x[1], 0)) : '';
    $l('lbProv').innerHTML = pv.length ? pv.map(([p, s]) => '<div class="lb-fila"><span>' + esc2(p) + '</span><b>' + plata(s) + '</b></div>').join('') : '<div class="lb-vacio">Todavía no hay pagos a proveedores este mes.</div>';
    const ult = LB().movs.slice().sort((a, b) => String((b && b.fecha) || '').localeCompare(String((a && a.fecha) || ''))).slice(0, 12);   // los más nuevos por fecha (con varios equipos el orden de la lista no es el de las fechas)
    $l('lbMovs').innerHTML = ult.length ? ult.map(m => '<div class="lb-fila lb-mov"><span>' + TIPOS[m.tipo] + ' ' + (m.tipo === 'emp' || m.tipo === 'prov' || m.tipo === 'pdeb' ? esc2(m.persona) : '· ' + esc2(m.persona)) + (m.nota && m.nota !== 'pagó todo' ? ' · ' + esc2(m.nota) : '') + '<small>' + new Date(m.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + '</small></span><b>' + plata(m.monto) + '</b><button type="button" class="lb-x" data-borrar="' + m.id + '" title="Borrar">🗑</button></div>').join('') : '<div class="lb-vacio">Aquí van a salir tus apuntes.</div>';
  }
  /* 📊 Lo de la libreta en Contabilidad (1.65.7), en el periodo [ini, fin):
     • ✅ lo que me pagaron los que me debían → entradas («Fiado cobrado»);
     • 👷 los pagos a empleados → gasto «Nómina / sueldos»;
     • 📦 los pagos a proveedores → gasto «Proveedores / mercancía» (si es una factura ya escaneada, esa compra ya está
       contada: no se cuenta otra vez).
     «📕 Me debe» y «🧾 Le debo a» no son plata que entró o salió: salen aparte (por cobrar / por pagar). */
  window.libretaConta = function(ini, fin){
    const out = [];
    if(typeof data === 'undefined' || !data || !data.libreta) return out;
    LB().movs.forEach(m => {
      const t = new Date(m.fecha).getTime(); if(!(t >= ini && t < fin)) return;
      if(m.tipo === 'abono') out.push({ tipo: 'venta', monto: m.monto, metodo: m.metodo || 'efectivo', fecha: t, desc: 'Fiado cobrado · ' + m.persona + ' (libreta)', auto: true });
      else if(m.tipo === 'emp') out.push({ tipo: 'gasto', cat: 'nomina', monto: m.monto, metodo: m.metodo || 'efectivo', fecha: t, desc: 'Pago a ' + m.persona + ' (libreta)', auto: true });
      else if(m.tipo === 'prov' && !m.compra) out.push({ tipo: 'gasto', cat: 'proveedores', monto: m.monto, metodo: m.metodo || 'efectivo', fecha: t, desc: 'Pago al proveedor ' + m.persona + ' (libreta)', auto: true });
    });
    return out;
  };
  window.libretaTotales = () => ({ meDeben: lbDeudores().reduce((a, x) => a + x[1], 0), debo: lbPorPagar().reduce((a, x) => a + x[1], 0) });

  window.libretaAbrir = function(){ lbCrear(); lbPintar(); $l('libretaOverlay').classList.add('show'); };
  window.libretaPintar = lbPintar;
  window.libretaSaldo = p => lbSaldo(p);
  // 1.99.62: la lista de «Me deben» (cuentas fiadas + lo anotado en la libreta) para el asistente: así dice lo mismo.
  window.libretaDeudores = () => lbDeudores().map(x => ({ quien: String(x[0]).replace(LB_SIN, ''), debe: x[1] }));

  // ---------- Micrófono propio de la libreta ----------
  let rec = null;
  function lbEscuchar(){
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const b = $l('lbMic');
    if(!Ctor) return lbResponder('Este celular no deja usar la voz aquí. Usa los botones de abajo.');
    if(rec){ try{ rec.abort(); }catch(e){} rec = null; window.__lbMicOn = false; b.classList.remove('on'); b.textContent = '🎤 Toca y habla'; return; }
    rec = new Ctor(); rec.lang = 'es-CO'; rec.interimResults = false; rec.maxAlternatives = 4; rec.continuous = false;
    b.classList.add('on'); b.textContent = '👂 Te escucho…';
    rec.onresult = ev => {
      const alts = [...ev.results[0]].map(a => a.transcript);
      // Se prueba cada versión de lo que entendió el celular hasta que una tenga sentido.
      let r = null;
      for(const a of alts){ r = lbEntender(a, true); if(r) break; }
      if(!r) r = lbEntender(alts[0]) || { texto: 'No te entendí: «' + alts[0] + '». Di por ejemplo: «Juan me debe 20 mil».' };
      lbResponder(r.texto);
    };
    rec.onerror = ev => { if(ev.error === 'not-allowed') lbResponder('Hay que darle permiso al micrófono en el navegador.'); else if(ev.error === 'no-speech') lbResponder('No te escuché. Toca otra vez y habla cerca del celular.'); };
    rec.onend = () => { rec = null; window.__lbMicOn = false; b.classList.remove('on'); b.textContent = '🎤 Toca y habla'; };
    // «Hola ORDEVA» suelta el micrófono y no lo vuelve a abrir mientras la libreta escucha.
    window.__lbMicOn = true;
    try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(e){}
    try{ window.ventoHola && window.ventoHola.soltar(true); }catch(e){}
    try{ rec.start(); }catch(e){ rec = null; window.__lbMicOn = false; b.classList.remove('on'); b.textContent = '🎤 Toca y habla'; }
  }

  // ---------- Botón grande en el modo fácil ----------
  function lbFab(){
    let f = $l('libretaFab');
    if(!f){
      f = document.createElement('button'); f.type = 'button'; f.id = 'libretaFab'; f.textContent = '📒 Libreta';
      f.onclick = () => window.libretaAbrir();
      document.body.appendChild(f);
    }
    f.hidden = !(data && data.easyMode);
  }
  window.libretaFab = lbFab;
  const st = document.createElement('style');
  st.textContent =
    '.lb-modal{max-width:460px;max-height:92vh;overflow:auto}' +
    '.lb-mic{display:block;width:100%;padding:22px 12px;margin:6px 0 8px;border-radius:18px;border:0;font:700 24px system-ui;background:var(--amber,#c8a24a);color:var(--on-amber,#1a1410);cursor:pointer}' +
    '.lb-mic.on{background:#c0392b;color:#fff;animation:lbPulso 1s infinite}@keyframes lbPulso{50%{transform:scale(.97)}}' +
    '.lb-ej{font-size:14px;text-align:center;opacity:.8;line-height:1.5;margin-bottom:8px}' +
    '.lb-ej-mas summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;color:var(--ink)}.lb-ej-mas[open] summary{min-height:36px}' +
    '#lbCerrar{min-width:44px;min-height:44px;font-size:18px;margin-left:auto}' +
    '.lb-resp{font-size:19px;font-weight:700;padding:14px;border-radius:14px;background:rgba(200,162,74,.15);margin:8px 0;line-height:1.4}' +
    '.lb-btns{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px;margin:10px 0}' +   /* 1.99.27: en 320 px el 3.º botón se salía */
    '.lb-calc-btn{display:block;width:100%;padding:14px;border-radius:14px;border:2px solid var(--amber,#c8a24a);background:transparent;color:inherit;font:700 17px system-ui;cursor:pointer;margin-bottom:8px}' +
    '.lb-calc{background:rgba(127,127,127,.10);border-radius:16px;padding:12px;margin-bottom:10px;animation:mzIn .2s ease-out}' +
    '.lb-calc-pant{background:rgba(0,0,0,.25);border-radius:12px;padding:16px 14px;text-align:right;font:800 32px system-ui;margin-bottom:10px;overflow-x:auto;white-space:nowrap}' +
    '.lb-calc-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}' +
    '.lb-calc-grid button{padding:18px 4px;border-radius:14px;border:0;background:rgba(127,127,127,.18);color:inherit;font:700 22px system-ui;cursor:pointer}' +
    '.lb-calc-grid .lb-calc-op{background:var(--amber,#c8a24a);color:var(--on-amber,#1a1410)}' +
    '.lb-calc-grid .lb-calc-ig{background:#27ae60;color:#fff;grid-column:span 2}' +
    '.lb-calc-grid .lb-calc-0{grid-column:span 1}' +
    '.lb-met{display:flex;gap:8px}.lb-met[hidden]{display:none!important}.lb-met button{flex:1;min-height:46px;padding:10px 6px;border-radius:12px;border:2px solid var(--line,#555);background:transparent;color:inherit;font:700 16px system-ui;cursor:pointer}.lb-met button.on{border-color:var(--accent,#7c3aed);background:color-mix(in srgb,var(--accent,#7c3aed) 18%,transparent)}.lb-b{padding:16px 6px;border-radius:14px;border:2px solid var(--line,#555);background:transparent;color:inherit;font:700 16px system-ui;line-height:1.25;cursor:pointer}' +
    '.lb-debe{border-color:#c0392b}.lb-abono{border-color:#27ae60}.lb-emp{border-color:#2980b9}.lb-prov{border-color:#8e44ad}.lb-pdeb{border-color:#d35400}' +
    '.lb-form{padding:12px;border-radius:14px;background:rgba(127,127,127,.12);display:flex;flex-direction:column;gap:8px}.lb-form[hidden]{display:none!important}' +
    '.lb-tope{font-style:normal}.lb-tope-casi{color:#e67e22;font-weight:700}.lb-tope-pasa{color:#e74c3c;font-weight:800}.lb-acc{flex-wrap:wrap}.lb-edad{font-style:normal}.lb-edad-15{color:#e67e22;font-weight:700}.lb-edad-30{color:#e74c3c;font-weight:800}' +
    '.lb-viejos{margin:0 0 8px;padding:10px 12px;border-radius:12px;border:1px solid #e74c3c;background:rgba(231,76,60,.10);font-size:14.5px;font-weight:700}.lb-viejos[hidden]{display:none}' +
    '.lb-acc{display:flex;gap:6px;margin:4px 0 8px 10px}.lb-acc .btn-ghost{flex:1;min-height:46px;margin:0;font-size:14px}.lb-acc .lb-wa{border-color:#25d366}.lb-form-t{font-weight:700;font-size:17px}' +
    '.lb-form input{font-size:20px!important;padding:12px!important}.lb-form-a{display:flex;gap:8px}.lb-form-a button{flex:1;padding:14px;font-size:18px}' +
    '.lb-cuentas{margin:4px 0 8px 10px;padding:8px 10px;border:1px solid var(--line,#4444);border-radius:12px}.lb-cuentas-t{font-size:12.5px;font-weight:800;opacity:.85;margin-bottom:4px}' +
    '.lb-cta{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center;padding:6px 0;border-top:1px solid var(--line,#4444)}.lb-cta:first-of-type{border-top:0}' +
    '.lb-cta>span:first-child{display:flex;flex-direction:column;min-width:0}.lb-cta small{font-size:12px;opacity:.75}.lb-cta-b{grid-column:1/-1;display:flex;gap:6px}.lb-cta-b .btn-ghost{flex:1;min-height:44px;font-size:13px;margin:0}' +
    '.lb-buscar{width:100%;box-sizing:border-box;min-height:44px;margin:2px 0 8px;padding:8px 12px;font-size:16px;border-radius:12px;border:1px solid var(--line,#444);background:var(--card,transparent);color:inherit}.lb-buscar[hidden],.lb-deudor[hidden]{display:none!important}' + '.lb-sec{margin-top:14px}.lb-sec-t{font-size:17px;font-weight:700;margin-bottom:6px;display:flex;justify-content:space-between}' +
    '.lb-fila{display:flex;align-items:center;gap:8px;padding:10px 4px;border-top:1px solid var(--line,#444);font-size:18px}.lb-fila span{flex:1}.lb-fila small{display:block;font-size:12px;opacity:.65}' +
    '.lb-nuevo{border:1px solid var(--amber,#c8a24a);border-radius:12px;padding-left:8px;padding-right:8px;background:color-mix(in srgb,var(--amber,#c8a24a) 10%,transparent)}.lb-nuevo-t{display:block;font-style:normal;font-size:12px;font-weight:800;color:var(--amber,#c8a24a)}' +
    '.lb-deudor{cursor:pointer}.lb-hist{margin:0 0 8px 10px;padding:6px 10px;border-left:3px solid var(--amber,#c8a24a);background:rgba(127,127,127,.08);border-radius:0 10px 10px 0;animation:mzIn .25s ease-out}' +
    '.lb-ev{display:flex;gap:8px;padding:6px 0;font-size:15px}.lb-ev span{flex:1}.lb-ev small{display:block;font-size:12px;opacity:.65}' +
    '.lb-mov{font-size:15px}.lb-x{background:none;border:0;font-size:18px;cursor:pointer;padding:4px}.lb-vacio{opacity:.7;padding:8px 4px}' +
    /* 👥 2.0.24: clientes, selector de quién queda debiendo y secciones como tarjetas */
    '.lb-sec{background:rgba(127,127,127,.06);border:1px solid var(--line,#4443);border-radius:16px;padding:10px 12px 6px}.lb-sec-t{align-items:center;gap:8px}.lb-sec-t b{font-size:14px;opacity:.85;text-align:right}' +
    '.lb-sec .lb-fila:first-of-type{border-top:0}' +
    '.lb-b{transition:transform .12s,background .12s}.lb-b:active{transform:scale(.97)}.lb-debe{background:rgba(192,57,43,.08)}.lb-abono{background:rgba(39,174,96,.08)}.lb-emp{background:rgba(41,128,185,.08)}.lb-prov{background:rgba(142,68,173,.08)}.lb-pdeb{background:rgba(211,84,0,.08)}' +
    '.lb-cli-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.lb-cli-top .lb-buscar{flex:1 1 160px;margin:0}.lb-cli-nuevo{flex:1 1 140px;min-height:46px;font-size:16px;margin:0}' +
    '.lb-cli-lista{max-height:min(52vh,420px);overflow:auto;overscroll-behavior:contain}' +
    '.lb-cli{display:flex;align-items:center;gap:8px;padding:8px 2px;border-top:1px solid var(--line,#4443)}.lb-cli:first-of-type{border-top:0}.lb-cli[hidden]{display:none!important}' +
    '.lb-cli-av{flex:0 0 34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:800 16px system-ui;background:rgba(39,174,96,.18);color:#27ae60}.lb-cli-debe .lb-cli-av{background:rgba(192,57,43,.18);color:#e74c3c}' +
    '.lb-cli-n{flex:1;min-width:0;font-size:17px;font-weight:700;overflow-wrap:anywhere}.lb-cli-n small{display:block;font-size:12.5px;font-weight:600;opacity:.8}.lb-cli-n i,.lb-cli-n small span{font-style:normal;white-space:nowrap}.lb-cli-s{color:#e74c3c}.lb-cli-ok{color:#27ae60}' +
    '.lb-cli-b{display:flex;gap:3px;flex:0 0 auto}.lb-ib{min-width:42px;min-height:44px;border-radius:12px;border:1px solid var(--line,#4446);background:transparent;color:inherit;font-size:17px;cursor:pointer;padding:0}.lb-ib:active{transform:scale(.94)}' +
    '.lb-quit{margin:6px 0 4px}.lb-quit summary{cursor:pointer;font-weight:700;min-height:40px;display:flex;align-items:center;opacity:.85}.lb-quit-f{font-size:16px}.lb-quit-f .btn-ghost{min-height:42px;margin:0}' +
    '.lb-sel{margin:6px 0 8px;padding:8px;border-radius:14px;border:1px solid color-mix(in srgb,#e74c3c 45%,transparent);background:color-mix(in srgb,#e74c3c 6%,transparent);animation:mzIn .2s ease-out}.lb-sel[hidden]{display:none!important}' +
    '.lb-sel-t{font-size:12.5px;font-weight:800;opacity:.85;margin:0 2px 6px}.lb-sel-l{display:flex;flex-wrap:wrap;gap:6px;max-height:180px;overflow:auto}' +
    '.lb-sel-c{display:flex;flex-direction:column;align-items:flex-start;min-height:44px;max-width:100%;padding:6px 10px;border-radius:12px;border:1px solid var(--line,#4446);background:var(--card,rgba(127,127,127,.08));color:inherit;cursor:pointer;text-align:left;font:inherit}' +
    '.lb-sel-c b{font-size:14px;overflow-wrap:anywhere}.lb-sel-c small{font-size:11.5px;opacity:.8}.lb-sel-c.debe small{color:#e74c3c;opacity:1;font-weight:700}.lb-sel-c.on{border:2px solid var(--accent,#7c3aed);background:color-mix(in srgb,var(--accent,#7c3aed) 16%,transparent)}' +
    '.lb-sel-nuevo{border-style:dashed}.lb-sel-nada{font-size:13px;opacity:.85;padding:6px 2px;align-self:center}.lb-sel-info{margin-top:6px;font-size:13px;font-weight:700}' +
    /* 🗂️ 2.0.25 · «Se ve todo muy acumulado»: arriba lo de todos los días, pestañas, filas con aire */
    '.lb-modal{padding:16px 14px 18px}.lb-modal .modal-title-row{margin-bottom:6px}' +
    '.lb-mic[hidden],.lb-ej[hidden]{display:none!important}' +
    '.lb-mic{padding:14px 12px;margin:2px 0 6px;font-size:20px;border-radius:16px}' +
    '.lb-ej{margin:0 0 6px;padding:0!important;background:none!important;font-size:13.5px;opacity:.85}.lb-ej-mas summary{min-height:40px;font-size:14px}.lb-ej-mas[open]{padding:4px 8px 8px;text-align:left}' +
    '.lb-btns{grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 8px}.lb-btns .lb-b{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 8px;font-size:16px;border-width:2px}.lb-btns .lb-b i{font-style:normal;font-size:24px;line-height:1}' +
    '.lb-chips{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 6px}.lb-chip{min-width:0;min-height:44px;text-align:center;padding:6px 10px!important;border-radius:14px!important;border:1px solid var(--line,#4446)!important;background:transparent!important;color:inherit;font:600 14px system-ui!important;line-height:1.2;cursor:pointer;margin:0!important;width:auto!important;display:inline-flex;align-items:center;justify-content:center;gap:4px}' +
    '.lb-tabs{position:sticky;top:-16px;z-index:2;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:12px -14px 10px;padding:8px 10px;background:var(--paper,#fff);border-bottom:1px solid var(--line,#4443)}' +
    '.lb-tabs button{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:52px;padding:6px 2px;border:0;border-radius:12px;background:transparent;color:inherit;font:700 12.5px system-ui;opacity:.7;cursor:pointer}' +
    '.lb-tabs button i{font-style:normal;font-size:20px;line-height:1}.lb-tabs button.on{opacity:1;background:rgba(127,127,127,.14)}.lb-tabs button.on::after{content:"";position:absolute;left:22%;right:22%;bottom:2px;height:3px;border-radius:3px;background:var(--ink,#111)}' +
    '.lb-tabs em{position:absolute;top:2px;right:calc(50% - 26px);min-width:18px;padding:0 5px;border-radius:9px;background:#e74c3c;color:#fff;font:800 11px/18px system-ui;font-style:normal}.lb-tabs em:empty{display:none}' +
    '.lb-modal[data-tab] .lb-sec[data-tab]{display:none}.lb-modal[data-tab="deben"] .lb-sec[data-tab="deben"],.lb-modal[data-tab="clientes"] .lb-sec[data-tab="clientes"],.lb-modal[data-tab="pagos"] .lb-sec[data-tab="pagos"],.lb-modal[data-tab="ultimos"] .lb-sec[data-tab="ultimos"]{display:block}' +
    '.lb-sec{margin-top:10px}.lb-sec-t{flex-wrap:wrap;font-size:16px}.lb-sec-t b{margin-left:auto}' +
    '.lb-deudor{display:grid;grid-template-columns:minmax(0,1fr) auto 10px;gap:4px 8px;align-items:center;padding:12px 4px;font-size:16px}.lb-fila.lb-deudor span{flex:none}' +
    '.lb-d-info{min-width:0}.lb-d-n{display:block;font-size:17px;font-weight:800;overflow-wrap:anywhere;line-height:1.2}.lb-d-info small{display:block;margin-top:2px;font-size:12.5px;opacity:.75;line-height:1.35}' +
    '.lb-d-der{display:flex;flex-direction:column;align-items:flex-end;gap:4px}.lb-d-der b{font-size:17px;font-weight:800;white-space:nowrap}' +
    '.lb-pagotodo{min-height:36px;padding:4px 10px;border-radius:999px;border:1px solid rgba(39,174,96,.6);background:rgba(39,174,96,.10);color:inherit;font:700 12.5px system-ui;white-space:nowrap;cursor:pointer}' +
    '.lb-chev{font-style:normal;opacity:.45;font-size:13px;text-align:center}' +
    '.lb-nuevo{border:0;border-left:4px solid #e67e22;border-radius:12px;background:rgba(230,126,34,.08);padding-left:10px;padding-right:8px}.lb-nuevo-t{display:inline-block;margin-bottom:3px;padding:1px 8px;border-radius:999px;background:rgba(230,126,34,.18);color:#d35400;font-size:11.5px;white-space:nowrap}' +
    '.lb-abierto{background:rgba(127,127,127,.08);border-radius:12px 12px 0 0}' +
    '.lb-acc{margin:0 0 6px;padding:6px;gap:6px;background:rgba(127,127,127,.08);border-radius:0 0 12px 12px}.lb-acc .btn-ghost{flex:1 1 30%;min-height:44px;font-size:13px;padding:6px}' +
    '.lb-cuentas,.lb-hist{margin-left:0}' +
    /* ➕ 2.0.27: sumarle a una persona */
    '#lbSumarOverlay{z-index:10050}.lb-sum{max-width:460px;display:flex;flex-direction:column;gap:8px}.lb-sum-ya{font-weight:700;font-size:14px;min-height:0}.lb-sum-ya:empty{display:none}' +
    '.lb-sum-st{font-size:13px;font-weight:800;opacity:.8;margin-top:4px}.lb-sum .lb-buscar{margin:0}.lb-sum-prods{max-height:170px}' +
    '.lb-sum .modal-title-row{display:flex;align-items:center;gap:8px}.lb-sum .modal-title-row h2{flex:1;margin:0}#lbSumCerrar{min-width:44px;min-height:44px;margin-left:auto}' +
    '.lb-sum-suelto{display:grid;grid-template-columns:3fr 2fr;gap:6px}.lb-sum-suelto button{grid-column:1/-1;min-height:44px;margin:0}.lb-sum-suelto input{min-width:0;box-sizing:border-box}' +
    '.lb-sum-lineas{border:1px solid var(--line,#4443);border-radius:12px;padding:2px 10px;max-height:220px;overflow:auto}' +
    '.lb-sum-l{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#4443)}.lb-sum-l:first-child{border-top:0}.lb-sum-l>span:first-child{flex:1;min-width:0;font-weight:700;overflow-wrap:break-word;hyphens:auto}.lb-sum-l small{display:block;font-weight:500;font-size:12px;opacity:.7}' +
    '.lb-sum-q{display:flex;align-items:center;gap:4px}.lb-sum-q button{min-width:38px;min-height:38px;border-radius:10px;border:1px solid var(--line,#4446);background:transparent;color:inherit;font:800 18px system-ui;cursor:pointer}.lb-sum-q b{min-width:22px;text-align:center}.lb-sum-v{white-space:nowrap}' +
    '.lb-sum-tot{display:flex;justify-content:space-between;align-items:center;font-size:18px;font-weight:800;padding:8px 2px}.lb-sum-tot b{font-size:22px}#lbSumSi:disabled{opacity:.5}' +
    '.lb-form-prods{display:flex;flex-direction:column;gap:6px}.lb-form-prods[hidden]{display:none!important}.lb-form-prods .lb-buscar{margin:0}.lb-agotado{opacity:.55}.lb-acc .lb-sumar-b{border-color:#e67e22}' +
    /* 🎨 2.0.29 · Rediseño (skill de diseño): cuaderno con menos cajas. Lo grande es lo que te deben; el color solo dice algo:
       rojo = te deben, verde = pagado, naranja = lo último. Números con cifras del mismo ancho para que se alineen. */
    '.lb-modal{font-variant-numeric:tabular-nums}' +
    '.lb-sel-c.lb-en-lista{outline:2px solid #1e8449;outline-offset:-2px}.lb-sel-c .lb-ya{display:block;font-style:normal;font-size:11px;font-weight:800;color:#1e8449}' +
    '.lb-resumen{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:0 10px;width:100%;margin:2px 0 12px;padding:14px 16px;border:0;border-radius:18px;background:rgba(192,57,43,.08);color:inherit;text-align:left;cursor:pointer;font:inherit}' +
    '.lb-resumen span{font-size:14px;font-weight:700;opacity:.75}.lb-resumen b{grid-row:1/3;grid-column:2;align-self:center;font-size:28px;font-weight:800;color:#c0392b;letter-spacing:-.01em;white-space:nowrap}' +
    '.lb-resumen small{grid-column:1;font-size:12.5px;line-height:1.35;opacity:.75}.lb-resumen.lb-res-cero{background:rgba(39,174,96,.09)}.lb-resumen.lb-res-cero b{color:#1e8449;font-size:20px}' +
    '#libretaOverlay .lb-btns .lb-b.lb-b{flex-direction:row;box-shadow:none;justify-content:center;gap:8px;padding:14px 10px;border:0;border-radius:16px;font-size:16px;font-weight:800}.lb-btns .lb-b i{font-size:20px}' +
    '#libretaOverlay .lb-btns{grid-template-columns:repeat(2,minmax(0,1fr))}#libretaOverlay .lb-btns .lb-b.lb-b{min-width:0;padding-left:8px;padding-right:8px}#libretaOverlay .lb-btns .lb-b span{min-width:0;text-align:left;line-height:1.15;overflow-wrap:break-word}#libretaOverlay .lb-btns .lb-b.lb-debe{background:#c0392b;color:#fff}#libretaOverlay .lb-btns .lb-b.lb-abono{background:#1e8449;color:#fff}' +
    '.lb-chips{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:0 0 4px}' +
    '#libretaOverlay .lb-chips .lb-chip.lb-chip{display:flex;align-items:center;justify-content:center;box-shadow:none;background:transparent;color:inherit;flex-direction:column;gap:3px;min-height:62px;padding:6px 2px!important;border:0!important;border-radius:14px!important;font:600 11.5px/1.2 system-ui!important;opacity:.85}#libretaOverlay .lb-chips .lb-chip.lb-chip:hover,#libretaOverlay .lb-chips .lb-chip.lb-chip:focus-visible{background:rgba(127,127,127,.12)!important;opacity:1}#libretaOverlay .lb-chip i{font-style:normal;font-size:22px;line-height:1}' +
    '.lb-sec,.lb-cli-sec{background:none;border:0;border-radius:0;padding:0;margin-top:4px}' +
    '.lb-sec[data-tab="deben"]>.lb-sec-t,.lb-sec[data-tab="clientes"]>.lb-sec-t{display:none}' +
    '.lb-sec[data-tab="pagos"]>.lb-sec-t,.lb-sec[data-tab="ultimos"]>.lb-sec-t{font-size:14px;opacity:.8;margin:14px 0 2px}' +
    '.lb-deudor{padding:12px 2px}.lb-nuevo{margin:4px 0}' +
    '.lb-pagotodo{border-color:transparent;background:rgba(30,132,73,.12);color:#1e8449}' +
    '.lb-cli{padding:10px 2px}.lb-cli-b{gap:4px}.lb-ib{min-width:44px;border:0;background:rgba(127,127,127,.10)}.lb-ib-mas{background:rgba(192,57,43,.10);color:#c0392b;font-weight:800}' +
    '.lb-cli-mas{display:flex;gap:6px;padding:0 0 10px 42px}.lb-cli-mas[hidden]{display:none!important}.lb-cli-mas .btn-ghost{flex:1;min-height:44px;margin:0;font-size:13px}.lb-cli-quitar{color:#c0392b}' +
    '.lb-cli-top{margin:2px 0 4px}.lb-cli-nuevo{border-radius:14px}' +
    '.lb-tabs{margin-top:10px}' +
    '@media (prefers-reduced-motion:reduce){.lb-modal *{animation:none!important;transition:none!important}}' +
    '.lb-modal :focus-visible{outline:3px solid var(--accent,#7c3aed);outline-offset:2px}' +
    /* 🔎 2.0.31 · Sumarle más claro (captura del dueño, 6-dic): productos en filas (nombre a la izquierda, precio y ＋ a la derecha),
       más espacio para la lista, «Lo que se le suma» solo cuando hay algo y el total con los botones siempre a la vista abajo. */
    '.lb-sum.modal{max-height:calc(100dvh - 24px);overflow:auto;padding-bottom:0}' +
    '.lb-sum-prods.lb-sel-l{flex-direction:column;flex-wrap:nowrap;gap:0;max-height:min(42vh,340px);border:1px solid var(--line,#4443);border-radius:14px;padding:0 4px}' +
    '.lb-sum-prods .lb-sel-c{display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;column-gap:10px;align-items:center;width:100%;max-width:none;border:0;border-bottom:1px solid var(--line,#4443);border-radius:0;background:transparent;padding:9px 8px;min-height:52px}' +
    '.lb-sum-prods .lb-sel-c:last-child{border-bottom:0}.lb-sum-prods .lb-sel-c b{grid-column:1;font-weight:700;overflow-wrap:break-word}.lb-sum-prods .lb-sel-c small{grid-column:1;font-size:12.5px;opacity:.7}' +
    '.lb-sum-prods .lb-sel-c::after{content:"＋";grid-column:2;grid-row:1/3;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:rgba(192,57,43,.10);color:#c0392b;font-weight:800;font-size:18px}' +
    '.lb-sum-prods .lb-sel-c .lb-ya{grid-column:1}.lb-sum-prods .lb-sel-c.lb-en-lista{outline:0;background:rgba(30,132,73,.07)}.lb-sum-prods .lb-sel-c.lb-en-lista::after{background:#1e8449;color:#fff}' +
    '.lb-sum-prods .lb-sel-c:active{background:rgba(127,127,127,.12)}.lb-sum-prods .lb-sel-nada{padding:12px 6px}' +
    '.lb-sum-suelto{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 48px}.lb-sum-suelto button{grid-column:auto;min-width:48px;font-size:18px}' +
    '.lb-sum-lista.lb-sum-vacia{display:none}.lb-sum-lineas{max-height:none}' +
    '.lb-sum-prods .lb-sel-c{flex-shrink:0}.lb-sum-l{flex-wrap:wrap;row-gap:4px}.lb-sum-l>span:first-child{flex:1 1 150px}.lb-sum-l .lb-sum-q{margin-left:auto}.lb-sum-l .lb-sum-v{margin-left:auto}' +
    '.lb-sum-pie .lb-form-a{display:grid;grid-template-columns:1fr 1.5fr;gap:8px}.lb-sum-pie #lbSumSi{white-space:nowrap}' +
    '.lb-sum-pie{position:sticky;bottom:0;margin:4px -22px 0;padding:6px 22px 16px;background:var(--paper,var(--surface,#fff));box-shadow:0 -8px 16px -12px rgba(0,0,0,.35)}.lb-sum-pie .lb-form-a{margin:0}' +
    '#libretaFab{position:fixed;right:14px;bottom:92px;z-index:55;padding:16px 20px;border-radius:30px;border:0;font:800 20px system-ui;background:var(--amber,#c8a24a);color:var(--on-amber,#1a1410);box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer}';
  document.head.appendChild(st);
  // Se muestra el botón cuando cargan los datos (y se revisa por si cambian el modo fácil).
  const t0 = setInterval(() => { if(typeof data !== 'undefined' && data){ lbFab(); } }, 1500);
  setTimeout(() => clearInterval(t0), 120000);
})();
