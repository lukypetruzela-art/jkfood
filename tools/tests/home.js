// Úvodní stránka: sbalené seznamy na mobilu a poptávkový formulář s přílohou.
// Spuštění: tools/tests/run.sh   (nebo BASE=http://127.0.0.1:8123 node tools/tests/home.js)
const {chromium}=require('playwright');const BASE=process.env.BASE||'http://127.0.0.1:8123';let fail=0;const ok=(c,m)=>{console.log((c?'  ✔ ':'  ✘ ')+m);if(!c)fail++};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();await p.route(/youtube|ytimg|google/,r=>r.abort());
await p.goto(BASE+'/index.html');await p.waitForTimeout(500);
const vis=(sel)=>p.$$eval(sel,e=>e.filter(x=>x.offsetParent!==null).length);
ok(await vis('.vsort-list > li')===5,'mobil: sortiment ukazuje 5 řádků ('+await vis('.vsort-list > li')+')');
ok(await vis('.faq > details')===4,'mobil: dotazy ukazují 4 otázky');
await p.evaluate(()=>document.querySelector('.faq').nextElementSibling.scrollIntoView());await p.tap('.faq + .more-btn');await p.waitForTimeout(200);
ok(await vis('.faq > details')===9,'po klepnutí všech 9 otázek');
ok((await p.textContent('.faq + .more-btn')).includes('méně'),'tlačítko se změní na „Zobrazit méně“');
// desktop: dotazy také nejdřív 4, sortiment se nesbaluje
const d=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();await d.route(/youtube|ytimg|google/,r=>r.abort());await d.goto(BASE+'/index.html');await d.waitForTimeout(400);
ok(await d.$$eval('.faq > details',e=>e.filter(x=>x.offsetParent!==null).length)===4,'počítač: dotazy ukazují 4 otázky');
ok(await d.$$eval('.vsort-list > li',e=>e.filter(x=>x.offsetParent!==null).length)===10,'počítač: všech 10 kategorií, tlačítko skryté: '+await d.$$eval('.vsort-list + .more-btn',e=>e.every(x=>x.offsetParent===null)));
// formulář: příloha – klientská kontrola
const f=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();await f.route(/youtube|ytimg|google/,r=>r.abort());await f.goto(BASE+'/index.html#kontakt');await f.waitForTimeout(500);
await f.setInputFiles('#f-file',{name:'virus.exe',mimeType:'application/octet-stream',buffer:Buffer.from('MZ')});await f.waitForTimeout(150);
ok((await f.textContent('#e-attachment')).includes('nelze přiložit')&&await f.inputValue('#f-file')==='','špatný typ souboru se hned odmítne');
await f.setInputFiles('#f-file',{name:'receptura.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')});await f.waitForTimeout(150);
ok(await f.textContent('#e-attachment')===''&&await f.$eval('#f-file',i=>i.files.length)===1,'PDF se přijme');
await f.setInputFiles('#f-file',{name:'velky.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(6*1024*1024,1)});await f.waitForTimeout(150);
ok((await f.textContent('#e-attachment')).includes('příliš velký'),'soubor nad 5 MB se odmítne');
// odesílání s přílohou: formulář pošle multipart (odpověď serveru nás nezajímá)
let ct='';await f.route('**/api/poptavka.php',r=>{ct=r.request().headers()['content-type']||'';r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'})});
await f.fill('#f-name','Test');await f.fill('#f-mail','t@example.com');await f.fill('#f-msg','Ahoj');await f.fill('#f-sector','Pekárna');await f.fill('#f-volume','500 kg');
await f.setInputFiles('#f-file',{name:'receptura.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')});await f.waitForTimeout(1200);await f.click('#formBtn');await f.waitForTimeout(800);
ok(/multipart\/form-data/.test(ct),'odeslání jde jako multipart s přílohou');ok(await f.isVisible('#formDone'),'zobrazí se poděkování');
// EN formulář
const e=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();await e.route(/youtube|ytimg|google/,r=>r.abort());await e.goto(BASE+'/en/index.html');await e.waitForTimeout(400);
ok((await e.textContent('label[for="f-file"]')).includes('Attachment'),'EN: pole Attachment');
console.log(fail?`home: selhalo ${fail}`:'home: vše prošlo');await b.close();process.exit(fail?1:0);})();
