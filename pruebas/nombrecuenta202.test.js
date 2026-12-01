// 🃏 ORDEVA 2.0.2 · El nombre de la cuenta en su tarjeta (caso real del dueño: «P una buscamos un abogado que se mueve l»).
//  1. Un nombre largo ocupa como mucho 2 renglones (antes 5, en mayúsculas, y estiraba la fila).
//  2. Un nombre puesto a mano conserva sus mayúsculas y minúsculas («Don Pedro», no «DON PEDRO»).
//  3. Un nombre con símbolos («<b>x</b>») se muestra como texto: no se vuelve parte de la página.
//  4. El nombre completo queda al dejar el dedo (title).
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
    await p.fill('#authBiz', 'Bar Nombres'); await p.fill('#authUser', 'ana'); await p.fill('#authPass', 'clave123'); await p.click('#authBtn');
    await p.waitForFunction(() => document.getElementById('authOverlay').hidden, null, { timeout: 15000 });
    await p.click('#onbSaltar', { timeout: 3000 }).catch(() => {});
    const v = await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
      data.tables[2].name = 'P una buscamos un abogado que se mueve l'; data.tables[3].name = 'Don Pedro <b>x</b>'; saveData(); renderMesas();
      const sp = i => [...document.querySelectorAll('.ticket')].find(t => t.querySelector('.num span').textContent.includes(i)).querySelector('.num span');
      const a = sp('abogado'), d = sp('Don Pedro'), lh = parseFloat(getComputedStyle(a).lineHeight) || 16;
      return { renglones: Math.round(a.getBoundingClientRect().height / lh), mayus: getComputedStyle(d).textTransform, texto: d.textContent, tieneB: !!d.querySelector('b'), title: a.getAttribute('title') };
    });
    chk('1. El nombre largo ocupa como mucho 2 renglones', v.renglones <= 2, v);
    chk('2. «Don Pedro» conserva mayúsculas y minúsculas', v.mayus === 'none', v);
    chk('3. «<b>x</b>» se muestra como texto (no es parte de la página)', !v.tieneB && v.texto.includes('<b>x</b>'), v);
    chk('4. El nombre completo queda al dejar el dedo', v.title === 'P una buscamos un abogado que se mueve l', v);
    await ctx.close();
  }catch(e){ mal++; console.log('❌ Error: ' + e.message); }
  chk('Sin errores de página', errs.length === 0, errs);
  await b.close(); console.log('RESULTADO ' + ok + ' bien ' + mal + ' mal'); process.exit(mal ? 1 : 0);
})();
