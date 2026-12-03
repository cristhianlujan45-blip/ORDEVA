// 📜 ORDEVA 2.0.11 · «Actividad del equipo» a mano en «Más secciones» (grupo «Mi negocio», después de Estadísticas).
//  1. El dueño ve el botón «📜 Actividad del equipo» en Más secciones.  2. Al tocarlo se cierra el menú y abre la actividad.
//  3. El administrador, el empleado y quien no tiene negocio en la nube NO lo ven.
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
    await p.fill('#authBiz', 'Bar Actividad'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const tile = () => p.evaluate(() => { const t = document.querySelector('#navMoreSheet .more-tile[data-go="actividad"]'); return t ? { visto: !t.hidden && getComputedStyle(t).display !== 'none', txt: t.textContent, orden: +getComputedStyle(t).order, est: +getComputedStyle(document.querySelector('#navMoreSheet .more-tile[data-go="estadisticas"]')).order, carta: +getComputedStyle(document.querySelector('#navMoreSheet .more-tile[data-go="carta"]')).order } : null; });
    const como = rol => p.evaluate(r => { window.ventoNube.negocio = () => r ? { id: 'n1', rol: r } : null; }, rol);
    await p.evaluate(() => document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')));
    await como('dueno'); await p.waitForTimeout(2300);
    let v = await tile();
    chk('1. El dueño ve «📜 Actividad del equipo» en Más secciones, en «Mi negocio», entre Estadísticas y Carta', v && v.visto && /Actividad del equipo/.test(v.txt) && v.orden > v.est && v.orden < v.carta, v);
    await p.evaluate(() => document.getElementById('navMoreSheet').classList.add('show'));
    await p.click('#navMoreSheet .more-tile[data-go="actividad"]'); await p.waitForTimeout(400);
    v = await p.evaluate(() => ({ menu: document.getElementById('navMoreSheet').classList.contains('show'), act: !!(document.getElementById('actOv') && document.getElementById('actOv').classList.contains('show')) }));
    chk('2. Al tocarlo se cierra el menú y se abre la actividad del equipo', !v.menu && v.act, v);
    await p.evaluate(() => document.getElementById('actOv').classList.remove('show'));
    for(const r of ['admin', 'empleado', null]){ await como(r); await p.waitForTimeout(2300); v = await tile(); chk('3. ' + (r || 'sin negocio en la nube') + ': no lo ve', v && !v.visto, v); }
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
