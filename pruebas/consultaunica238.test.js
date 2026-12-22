// ⚡ 2.0.38 · Cada consulta al servidor salía doble: el navegador pedía permiso (OPTIONS) antes de cada una porque el código
// decía «no-store», aunque el servidor deja guardar ese permiso una hora. Eran ~47.000 consultas de más al día.
// Aquí NO se interceptan las consultas (interceptarlas cambia el comportamiento): se cuentan en un servidor de verdad.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const http = require('http');
const BASE = process.env.VENTO_BASE || 'http://localhost:8765';
(async () => {
  let ok = 0, mal = 0; const chk = (n, c, x) => { if(c){ ok++; console.log('✅ ' + n); } else { mal++; console.log('❌ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
  const n = { OPTIONS: 0, POST: 0 }; let id = 0;
  const srv = http.createServer((q, r) => { n[q.method] = (n[q.method] || 0) + 1;
    r.writeHead(200, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey,authorization,content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '3600', 'content-type': 'application/json' });
    r.end(q.method === 'POST' ? JSON.stringify([{ id: ++id, event: 'message', message: 'm' + id }]) : ''); });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  const b = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] });
  try{
    const p = await b.newPage(); await p.goto(BASE + '/version.txt');
    await p.evaluate(u => localStorage.setItem('vento_nube_cfg', JSON.stringify({ url: u, key: 'k' })), 'http://127.0.0.1:' + srv.address().port);
    await p.addScriptTag({ url: BASE + '/lib/vento-canal.js' });
    const l = await p.evaluate(async () => { const t = []; for(let i = 0; i < 10; i++){ const r = await fetch('https://canal.vento.local/prueba1/json?poll=1&since=12h', { cache: 'no-store' }); t.push((await r.text()).trim()); } return t; });
    chk('Las 10 lecturas llegan al servidor (nada sale de una copia vieja)', n.POST === 10 && new Set(l).size === 10, n);
    chk('El permiso se pide una sola vez, no antes de cada lectura', n.OPTIONS === 1, n);
  }catch(e){ mal++; console.log('❌ Se cayó: ' + (e && e.stack || e)); }
  await b.close(); srv.close();
  console.log('RESULTADO', ok, 'bien', mal, 'mal'); process.exit(mal ? 1 : 0);
})();
