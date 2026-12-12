// Běhová kontrola všech stránek: chyby JavaScriptu, nenačtené soubory, rozbité obrázky, posun do strany.
// Spuštění: tools/tests/run.sh   (nebo BASE=http://127.0.0.1:8123 node tools/tests/smoke.js)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const root = path.join(__dirname, '..', '..');
const pages = [...fs.readdirSync(root).filter(f => f.endsWith('.html')), ...fs.readdirSync(path.join(root, 'en')).map(f => 'en/' + f).filter(f => f.endsWith('.html'))];
(async () => {
  const b = await chromium.launch(), out = [];
  for (const [w, h, mob] of [[1440, 900, false], [390, 844, true]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }), p = await c.newPage();
    let cur = '';
    p.on('pageerror', e => out.push(`${w} ${cur} JS: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/youtube|ytimg|ERR_FAILED|ERR_BLOCKED|net::/.test(m.text())) out.push(`${w} ${cur} console: ${m.text().slice(0, 120)}`); });
    p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE)) out.push(`${w} ${cur} HTTP ${r.status()} ${r.url()}`); });
    await p.route(/youtube|ytimg|google/, r => r.abort());
    for (const pg of pages) {
      cur = pg;
      await p.goto(`${BASE}/${pg}`, { waitUntil: 'load' });
      await p.evaluate(async () => { document.documentElement.style.scrollBehavior = 'auto'; for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); } });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) out.push(`${w} ${pg}: stránka přetéká do strany`);
      (await p.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src))).forEach(x => out.push(`${w} ${pg}: rozbitý obrázek ${x}`));
    }
    await c.close();
  }
  console.log(out.join('\n') || `smoke: bez nálezů (${pages.length} stránek, počítač i mobil)`);
  await b.close(); process.exit(out.length ? 1 : 0);
})();
