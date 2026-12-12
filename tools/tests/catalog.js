// Funkční kontrola katalogu (sortiment.html) a nezávazné poptávky.
// Spuštění: tools/tests/run.sh   (nebo BASE=http://127.0.0.1:8123 node tools/tests/catalog.js)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fail++; };

(async () => {
  const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/youtube|ytimg|google/, r => r.abort());
  await p.goto(BASE + '/sortiment.html');
  const D = await p.evaluate(() => JSON.parse(document.getElementById('katData').textContent));
  const ALL = D.items.length, PAGE = D.page;
  const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rows = () => p.$$eval('#katList .kat-row', r => r.length);
  const names = () => p.$$eval('#katList .kat-name', r => r.map(x => x.textContent));
  const count = () => p.textContent('#katCount');
  const wait = () => p.waitForTimeout(260);

  ok(await rows() === Math.min(PAGE, ALL), `výchozí stav: ${PAGE} řádků, ne všech ${ALL}`);
  ok((await count()).includes(String(ALL)), 'počet všech produktů: ' + await count());

  // hledání: bez diakritiky a velikosti písmen, shoda s daty
  await p.fill('#q', 'KMIN'); await wait();
  const kmin = D.items.filter(i => fold(i[0] + ' ' + i[2] + ' ' + D.cats[i[1]].name).includes('kmin')).length;
  ok((await names()).length === Math.min(kmin, PAGE) && kmin > 0, `„KMIN“ najde ${kmin} výrobků`);
  ok(await p.inputValue('#q0') === 'KMIN', 'pole v úvodu je propojené s polem v katalogu');
  ok(p.url().includes('q=KMIN'), 'hledání je v adrese');
  await p.fill('#q', 'paprika sladka'); await wait();
  const n2 = await names();
  ok(n2.length > 0 && n2.every(x => /paprika/i.test(x) && /sladk/i.test(x)), `dvě slova: musí sedět obě (${n2.length})`);
  await p.fill('#q', 'klobása'); await wait();
  ok((await names()).length > 10, 'tvary slov: „klobása“ najde i „klobásy“, „klobásové“');

  // skupina, kategorie, kombinace
  await p.fill('#q', ''); await wait();
  const g = D.groups.find(x => x.id === 'masna-vyroba');
  const gCount = D.items.filter(i => g.cats.includes(i[1])).length;
  await p.check('input[name="skupina"][value="masna-vyroba"]'); await wait();
  ok((await count()).startsWith(gCount + ' z'), `skupina Směsi pro masnou výrobu: ${gCount}`);
  ok(await p.isHidden('.kat-cg[data-g="koreni-a-smesi"]'), 'kategorie jiných skupin se skryjí');
  await p.fill('#q', 'sunka'); await wait();
  ok(parseInt(await count()) > 0 && parseInt(await count()) < gCount, 'skupina + hledání se kombinují: ' + await count());
  await p.fill('#q', ''); await p.check('input[name="skupina"][value=""]'); await wait();
  await p.check('input[name="kategorie"][value="0"]'); await p.check('input[name="kategorie"][value="7"]'); await wait();
  const two = D.items.filter(i => i[1] === 0 || i[1] === 7).length;
  ok((await count()).startsWith(two + ' z'), `dvě kategorie najednou: ${two}`);
  ok(decodeURIComponent(p.url()).includes('kategorie=testoviny,brambory'), 'kategorie jsou v adrese');
  ok(await p.isHidden('#katMoreBtn'), 'málo výsledků: tlačítko „Načíst další“ schované');
  ok((await p.$$('.kat-chip')).length === 2, 'dva štítky aktivních filtrů');
  await p.click('.kat-chip'); await wait();
  ok(!(await count()).startsWith(two + ' z'), 'odebrání štítku změní výsledky: ' + await count());
  await p.reload(); await wait();
  ok(await p.isChecked('input[name="kategorie"][value="7"]'), 'po obnovení stránky filtry zůstanou');

  // stránkování drží filtr
  await p.click('.kat-clear, .kat-chip'); await wait();
  await p.check('input[name="skupina"][value="masna-vyroba"]'); await wait();
  await p.click('#katMoreBtn'); await wait();
  ok(await rows() === PAGE * 2, `Načíst další: ${PAGE * 2} řádků`);
  const cats = await p.$$eval('#katList .kat-meta', r => [...new Set(r.map(x => x.firstChild.textContent.trim()))]);
  ok(cats.length === 1, 'další řádky respektují filtr (' + cats + ')');

  // prázdný stav
  await p.fill('#q', 'qqqxx'); await wait();
  ok(await p.isVisible('#katEmpty') && (await p.textContent('#katEmpty')).includes('Nenašli jste hledaný produkt?'), 'prázdný stav se zprávou');
  ok((await p.getAttribute('#katEmptyAsk', 'href')).includes('produkt=qqqxx'), 'poptávka z prázdného stavu nese hledaný text');
  await p.click('#katEmpty .kat-reset'); await wait();
  ok((await count()).startsWith(String(ALL)), 'Zrušit filtry z prázdného stavu');

  // karty skupin
  await p.click('.kat-card-link[data-group="gastro-a-dalsi"]'); await p.waitForTimeout(600);
  ok(await p.isChecked('input[name="skupina"][value="gastro-a-dalsi"]'), 'karta skupiny filtruje katalog');
  ok(await p.evaluate(() => document.activeElement.id === 'kat-title'), 'fokus přejde na nadpis katalogu');
  await p.click('.kat-card-cats a[data-cat="houby"]'); await p.waitForTimeout(600);
  ok(await p.isChecked('input[name="kategorie"][value="5"]'), 'kategorie v kartě vybere jen svou kategorii');

  // nezávazná poptávka
  await p.click('#katList .kat-add >> nth=0'); await p.click('#katList .kat-add >> nth=1'); await wait();
  ok(await p.isVisible('#enq') && await p.textContent('.enq-n') === '2', 'lišta poptávky: 2 výrobky');
  ok((await p.getAttribute('.enq-send', 'href')).startsWith('index.html?produkty='), 'odkaz „Odeslat poptávku“');
  await p.goto(BASE + '/sortiment-susene-houby-a-plody.html'); await wait();
  ok(await p.isVisible('#enq') && await p.textContent('.enq-n') === '2', 'výběr platí i na stránce kategorie');
  await p.click('.enq-toggle'); await p.click('.enq-rm >> nth=0'); await wait();
  ok(await p.textContent('.enq-n') === '1', 'odebrání ze seznamu');
  await p.goto(BASE + '/' + await p.getAttribute('.enq-send', 'href')); await wait();
  const msg = await p.inputValue('#f-msg');
  ok(msg.startsWith('Dobrý den, mám zájem o tyto výrobky:') && msg.includes('– '), 'formulář je předvyplněný');
  await p.goto(BASE + '/sortiment.html'); await p.click('.kat-help .btn'); await p.waitForURL(/konzultace/); await wait();
  ok((await p.inputValue('#f-msg')).includes('poradit s výběrem'), '„Konzultovat s odborníkem“ předvyplní formulář');

  // staré a anglické odkazy
  await p.goto(BASE + '/sortiment.html#maso'); await p.waitForURL(/sortiment-smesi-pro-masny-prumysl/); ok(true, 'starý odkaz #maso vede na stránku kategorie');
  await p.goto(BASE + '/en/products.html#sk-houby'); await p.waitForTimeout(700);
  ok((await count()).includes(' of '), 'EN odkaz #sk-houby filtruje katalog');

  // klávesnice a mobil
  await p.goto(BASE + '/sortiment.html'); await p.focus('input[name="skupina"][value=""]'); await p.keyboard.press('ArrowDown'); await wait();
  ok(await p.isChecked('input[name="skupina"][value="koreni-a-smesi"]'), 'šipkou se přepíná skupina');
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  m.on('pageerror', e => errs.push(e.message));
  await m.goto(BASE + '/sortiment.html'); await m.waitForTimeout(300);
  ok(await m.isHidden('#katFilters'), 'mobil: filtry jsou schované');
  await m.tap('.kat-filter-btn');
  ok(await m.isVisible('#katFilters'), 'mobil: tlačítko Filtry otevře panel');
  await m.tap('input[name="skupina"][value="susene-suroviny"]'); await wait();
  ok(await m.textContent('.kat-badge') === '1', 'mobil: odznak počtu aktivních filtrů');
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobil: bez vodorovného posunu');

  ok(errs.length === 0, 'žádné chyby JavaScriptu' + (errs.length ? ': ' + errs[0] : ''));
  console.log(fail ? `catalog: selhalo ${fail}` : 'catalog: vše prošlo');
  await b.close(); process.exit(fail ? 1 : 0);
})();
