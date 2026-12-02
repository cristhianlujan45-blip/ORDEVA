// 🔐 ORDEVA 2.0.8 · Seguridad al quitar productos de una cuenta (diseño: docs/superpowers/specs/2026-12-02-seguridad-quitar-productos-design.md)
//  Margen de 2 min · el jefe confirma · el equipo necesita la clave del dueño (sin clave no puede) · 60 s sin repetirla en
//  la misma mesa · «Se dañó» no vuelve al inventario · voz · ✕ · registro y «🗑️ Productos quitados hoy».
'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 400) : '')); } };
  try{
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { try{ localStorage.setItem('vento_nube_cfg', JSON.stringify({ off: true })); localStorage.setItem('cm-tutorial-seen', '1'); localStorage.setItem('vento-hola', '0'); localStorage.setItem('vento_vista_sencilla', '0'); }catch(e){} });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(2000);
    await p.evaluate(() => { const s = document.getElementById('authType'); if(s){ s.value = 'bar'; s.dispatchEvent(new Event('change')); } });
    await p.fill('#authBiz', 'Bar Seguro'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      window.__jefe = window.ventoRoles.esJefe;
      data.products.push({ id: 'pAg', name: 'Aguila', price: 3500, stock: 20 }, { id: 'pCl', name: 'Club Colombia', price: 4000, stock: 20 });
      window.__poner = (mesa, pid, q, viejo) => { const t = data.tables[mesa]; const pr = data.products.find(x => x.id === pid);
        const it = { productId: pid, name: pr.name, price: pr.price, qty: q, personId: null, history: [] }; t.items.push(it); recordItemHistory(it, q);
        if(viejo) it.history.forEach(h => { h.at -= 10 * 60000; }); saveData(); return it; };
      window.__q = (mesa, pid) => { const it = (data.tables[mesa].items || []).find(x => x.productId === pid); return it ? it.qty : 0; };
      window.__stock = pid => data.products.find(x => x.id === pid).stock;
      window.__quitados = () => (data.auditoria || []).filter(x => x.accion === 'producto quitado').length;
      window.__menos = mesa => { if(currentTable !== mesa) openTableModal(mesa); const b = document.querySelector('#overlay .li-qty-minus[data-idx="0"]'); b.click(); };
      window.__poner(1, 'pAg', 3, false); window.__poner(2, 'pAg', 3, true); window.__poner(3, 'pCl', 4, true); window.__poner(4, 'pAg', 2, true);
    });
    const ventana = () => p.evaluate(() => { const o = document.getElementById('vfOv'); return !!(o && o.classList.contains('show') && o.querySelector('#vqCant')); });
    const claveVisible = () => p.evaluate(() => { const o = document.getElementById('vfOv'); return !!(o && o.classList.contains('show') && o.querySelector('#vfClave')); });
    // 1. Jefe, recién agregado (margen 2 min): se quita sin preguntar ni registrar
    await p.evaluate(() => window.__menos(1)); await p.waitForTimeout(300);
    let v = await p.evaluate(() => ({ q: window.__q(1, 'pAg'), n: window.__quitados() }));
    chk('1. Lo que uno acaba de agregar (< 2 min) se quita sin preguntar', v.q === 2 && v.n === 0 && !(await ventana()), v);
    // 2. Jefe, producto viejo: confirma y queda registrado
    await p.evaluate(() => { document.getElementById('overlay').classList.remove('show'); currentTable = null; window.__menos(2); }); await p.waitForTimeout(300);
    const vent2 = await ventana(); await p.click('#vqSi'); await p.waitForTimeout(300);
    v = await p.evaluate(() => ({ q: window.__q(2, 'pAg'), n: window.__quitados(), u: (data.auditoria || []).filter(x => x.accion === 'producto quitado').pop() }));
    chk('2. El jefe: lo viejo pide confirmar y queda registrado', vent2 && v.q === 2 && v.n === 1 && v.u.quitado.como === 'jefe', v);
    // 3. Mesero sin clave puesta: no puede quitar
    await p.evaluate(() => { window.ventoQuitar._olvidar(); window.ventoRoles.esJefe = () => false; document.getElementById('overlay').classList.remove('show'); currentTable = null; window.__menos(3); }); await p.waitForTimeout(400);
    v = await p.evaluate(() => ({ q: window.__q(3, 'pCl'), intento: (data.auditoria || []).some(x => x.accion === 'intento de quitar sin clave') }));
    chk('3. Mesero sin clave del dueño puesta: no se quita (y queda el intento)', v.q === 4 && v.intento && !(await ventana()), v);
    // 4. Con clave: motivo obligatorio, clave mala no, clave buena sí; el inventario vuelve
    await p.evaluate(async () => { window.ventoRoles.esJefe = window.__jefe; await window.ventoVentaFix.ponerClave('2468'); window.ventoRoles.esJefe = () => false; });
    const st0 = await p.evaluate(() => window.__stock('pCl'));
    await p.evaluate(() => window.__menos(3)); await p.waitForTimeout(300);
    const vent4 = await ventana(); await p.click('#vqSi'); await p.waitForTimeout(150);
    const err = await p.evaluate(() => document.getElementById('vqErr').textContent);
    await p.click('#vqMotivos [data-m="devuelto"]'); await p.click('#vqSi');
    await p.waitForSelector('#vfOv.show #vfClave', { timeout: 4000 });
    await p.fill('#vfClave', '1111'); await p.click('#vfSi'); await p.waitForTimeout(1500);
    const tras1111 = await p.evaluate(() => window.__q(3, 'pCl'));
    await p.fill('#vfClave', '2468'); await p.click('#vfSi'); await p.waitForTimeout(1800);
    v = await p.evaluate(() => ({ q: window.__q(3, 'pCl'), st: window.__stock('pCl'), u: (data.auditoria || []).filter(x => x.accion === 'producto quitado').pop() }));
    chk('4. Mesero: pide el motivo y la clave; con la mala no, con la buena sí', vent4 && /motivo/i.test(err) && tras1111 === 4 && v.q === 3 && v.u.quitado.como === 'clave' && v.u.quitado.motivo === 'devuelto', { vent4, err, tras1111, v });
    chk('5. Con «lo devolvió» el inventario vuelve', v.st === st0 + 1, { st0, st: v.st });
    // 6. 60 s sin repetir la clave en la misma mesa
    await p.evaluate(() => window.__menos(3)); await p.waitForTimeout(300);
    v = await p.evaluate(() => ({ q: window.__q(3, 'pCl') }));
    chk('6. Otro «−» en la misma mesa dentro de 60 s no vuelve a pedir la clave', v.q === 2 && !(await ventana()) && !(await claveVisible()), v);
    // 7. En otra mesa sí la pide
    await p.evaluate(() => { document.getElementById('overlay').classList.remove('show'); currentTable = null; window.__menos(2); }); await p.waitForTimeout(300);
    const vent7 = await ventana(); await p.click('#vqNo'); await p.waitForTimeout(200);
    chk('7. En otra mesa sí la pide (y cancelar no quita nada)', vent7 && (await p.evaluate(() => window.__q(2, 'pAg'))) === 2);
    // 8. ✕ con «Se dañó»: sale de la cuenta y NO vuelve al inventario
    const st8 = await p.evaluate(() => { window.ventoQuitar._olvidar(); return window.__stock('pAg'); });
    await p.evaluate(() => { document.getElementById('overlay').classList.remove('show'); currentTable = null; openTableModal(4); document.querySelector('#overlay .li-remove[data-idx="0"]').click(); }); await p.waitForTimeout(300);
    const vent8 = await ventana(); await p.click('#vqMotivos [data-m="danado"]'); await p.click('#vqSi');
    await p.waitForSelector('#vfOv.show #vfClave', { timeout: 4000 }); await p.fill('#vfClave', '2468'); await p.click('#vfSi'); await p.waitForTimeout(1800);
    v = await p.evaluate(() => ({ q: window.__q(4, 'pAg'), st: window.__stock('pAg') }));
    chk('8. ✕ con «Se dañó o se regó»: sale de la cuenta y no vuelve al inventario', vent8 && v.q === 0 && v.st === st8, { vent8, st8, v });
    // 9. Voz: «quita una Águila» de lo viejo no se quita en silencio
    await p.evaluate(() => { window.ventoQuitar._olvidar(); document.getElementById('overlay').classList.remove('show'); currentTable = null; });
    v = await p.evaluate(() => { const r = applyVoiceItems(2, [{ productText: 'aguila', qty: 1 }], 'subtract'); return { pa: (r.porAutorizar || []).length, q: window.__q(2, 'pAg') }; });
    await p.waitForTimeout(400);
    const vent9 = await ventana(); await p.click('#vqNo'); await p.waitForTimeout(200);
    chk('9. Por voz, quitar algo que ya estaba pide autorizar (no se quita en silencio)', v.pa === 1 && v.q === 2 && vent9 && (await p.evaluate(() => window.__q(2, 'pAg'))) === 2, v);
    // 10. Cancelar un pedido (sin puerta) sí resta lo que ese pedido agregó
    v = await p.evaluate(() => { window.__sinPuerta = true; try{ applyVoiceItems(2, [{ productText: 'aguila', qty: 1 }], 'subtract'); }finally{ window.__sinPuerta = false; } return window.__q(2, 'pAg'); });
    chk('10. Cancelar un pedido sigue restando sin pedir clave', v === 1, v);
    // 11. «🗑️ Productos quitados hoy»: el jefe lo ve, el equipo no
    const eq = await p.evaluate(() => { window.ventoQuitar.pintar(); return !!document.getElementById('quitadosHoyRow'); });
    const je = await p.evaluate(() => { window.ventoRoles.esJefe = window.__jefe; window.ventoQuitar.pintar(); const r = document.getElementById('quitadosHoyRow'); return r ? r.textContent : ''; });
    await p.evaluate(() => document.getElementById('quitadosVer').click()); await p.waitForTimeout(200);
    const lista = await p.evaluate(() => { const l = document.getElementById('quitadosLista'); return l ? l.children.length : 0; });
    chk('11. El jefe ve «Productos quitados hoy» (4 · $18.500) con la lista; el equipo no', !eq && /quitados hoy \(4 · \$18\.500/.test(je) && lista === 4, { eq, je, lista });
    // 12. En el cierre de caja (jefe): la línea «Quitados hoy»
    await p.evaluate(() => { document.getElementById('vfOv').classList.remove('show'); document.getElementById('closureOverlay').classList.add('show'); });
    await p.waitForTimeout(300);
    const ci = await p.evaluate(() => { const b = document.getElementById('quitadosCierre'); return b ? b.textContent : ''; });
    chk('12. En el cierre de caja sale «Quitados hoy: 4 productos ($18.500)»', /Quitados hoy: 4 productos \(\$18\.500\)/.test(ci), ci);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
