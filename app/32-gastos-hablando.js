/* ORDEVA · app/32-gastos-hablando.js — 🎙️ Registrar gastos hablando o escribiendo.
   «Laya, gasté 20 mil en hielo» · «anota un gasto de $35.000 de transporte» · «pagué 1.5 millones de arriendo por transferencia».
   Regla de siempre: Laya propone, la persona confirma y solo entonces queda en Contabilidad. Solo dueño o administrador.
   Las preguntas («¿cuánto gasté?») y los pagos de una mesa o cuenta siguen su camino de siempre. */
(function(){
  if(!window.Laya) return;
  const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const plata = n => (typeof fmt === 'function' ? fmt(n) : '$' + n);
  const jefe = () => { try{ return !window.ventoRoles || window.ventoRoles.esJefe(); }catch(e){ return true; } };

  const CATEGORIAS = [
    ['arriendo', /\b(arriendo|alquiler|renta)\b/],
    ['servicios', /\b(luz|agua|gas|internet|energia|telefono|recibos?|servicios?)\b/],
    ['nomina', /\b(nomina|sueldos?|salarios?|turnos?|emplead[oa]s?|meser[oa]s?|jornal)\b/],
    ['impuestos', /\b(impuestos?|iva|dian|industria y comercio)\b/],
    ['mantenimiento', /\b(arreglos?|arreglar|reparacion|mantenimiento|plomero|electricista)\b/],
    ['transporte', /\b(transporte|taxi|flete|gasolina|domiciliario|acarreo|mensajero)\b/],
    ['proveedores', /\b(proveedor(es)?|mercancia|surtido)\b/]
  ];
  const METODOS = [['nequi', /\b(por|con|de)? ?(nequi|daviplata|davi plata)\b/], ['transferencia', /\b(por|con)? ?(transferencia|consignacion|bre ?b)\b/],
    ['tarjeta', /\b(por|con)? ?(tarjeta|datafono)\b/], ['efectivo', /\b(en|con|de)? ?(efectivo|la caja)\b/]];

  // «20 mil», «$35.000», «1.5 millones», «8000»
  function valor(num, unidad){
    if(unidad) return Math.round(parseFloat(num.replace(',', '.')) * (unidad === 'mil' ? 1000 : 1000000));
    return window.ventoLeerPlata ? Math.round(window.ventoLeerPlata(num)) : parseInt(num.replace(/\D/g, ''), 10);
  }

  function entender(raw){
    let t = sinTildes(raw).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^((oye|hola|ok|okey|ey|hey)[ ,]+)?((laya|vento|bento|ordeva|hordeva|or deva)\b[ ,:]*)?/, '');
    if(/^(cuanto|cuanta|que|cual|cuales|quien|como|donde|cuando)\b|\bcuanto\b/.test(t)) return null;
    if(/\b(mesa|cuenta|silla|habitacion|cabina)\b/.test(t)) return null;           // es el pago de un cliente, no un gasto
    const v = t.match(/^(?:(?:anota|anotar|registra|registrar|apunta|apuntar|agrega|agregar)(?:me)? )?(?:(?:un |el )?gasto(?: de)?|gaste|pague)\b *(.*)$/);
    if(!v) return null;
    let resto = v[1], metodo = 'efectivo';
    for(const [id, re] of METODOS) if(re.test(resto)){ metodo = id; resto = resto.replace(re, ' '); break; }
    const m = resto.match(/\$? ?(\d+(?:[.,]\d+)*) ?(mil\b|millones\b|millon\b)?( de pesos| pesos)?/);
    if(!m) return null;
    const monto = valor(m[1], m[2]);
    if(!(monto >= 100)) return null;
    const limpiar = s => s.replace(/\s+/g, ' ').trim().replace(/^((en|de|del|para|por|a|al|el|la|los|las|un|una|unos|unas) )+/, '').replace(/ (en|de|para|por)$/, '');
    const concepto = limpiar(resto.slice(m.index + m[0].length)) || limpiar(resto.slice(0, m.index)) || 'gasto';
    const cat = (CATEGORIAS.find(c => c[1].test(concepto)) || ['otros'])[0];
    // El concepto se muestra como lo escribió la persona (con tildes).
    const i = sinTildes(raw).indexOf(concepto);
    const nota = i >= 0 ? String(raw).normalize('NFC').substr(i, concepto.length) : concepto;
    return { monto, cat, metodo, nota: nota.charAt(0).toUpperCase() + nota.slice(1) };
  }

  const nombreCat = c => { try{ return ctCatNombre('gasto', c); }catch(e){ return c; } };
  const nombreMetodo = m => { try{ return CT_METODOS[m]; }catch(e){ return m; } };

  const responderBase = window.Laya.responder, ejecutarBase = window.Laya.ejecutar;
  window.Laya.responder = raw => {
    let g = null; try{ g = entender(raw); }catch(e){ console.error(e); }
    if(!g) return responderBase(raw);
    if(!jefe()) return { text: '🔒 Anotar gastos es solo para el dueño o un administrador.' };
    return { text: '¿Anoto este gasto?\n• Valor: ' + plata(g.monto) + '\n• En: ' + g.nota + '\n• Categoría: ' + nombreCat(g.cat) + '\n• Pagado con: ' + nombreMetodo(g.metodo),
      actions: [{ tipo: 'laya', op: 'gasto', gasto: g, label: '✅ Sí, anotar ' + plata(g.monto) }] };
  };
  window.Laya.ejecutar = a => {
    if(!a || a.op !== 'gasto') return ejecutarBase(a);
    if(!jefe()) return '🔒 Anotar gastos es solo para el dueño o un administrador.';
    if(a.hecho) return 'Ese gasto ya quedó anotado.';
    a.hecho = true;
    const g = a.gasto;
    data.contab = Array.isArray(data.contab) ? data.contab : [];
    data.contab.unshift({ id: 'ct' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), adj: false, tipo: 'gasto', cat: g.cat, monto: g.monto,
      fecha: ctDia(Date.now()), metodo: g.metodo, nota: g.nota });
    saveData();
    try{ renderConta(); }catch(e){}
    try{ window.Laya.registrar('ejecución', 'Gasto anotado: ' + plata(g.monto) + ' · ' + g.nota); }catch(e){}
    return 'Anoté ' + plata(g.monto) + ' en ' + g.nota + '. Queda en Contabilidad.';
  };
})();
