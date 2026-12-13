/* J.K.FOOD – animace při rolování.
   Vše je vylepšení navíc: bez skriptu nebo při zapnutém „omezit animace“ v systému je web beze změny.
   Jen transform a opacity (žádné přepočty rozložení), jedna smyčka requestAnimationFrame a jen pro prvky na obrazovce. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const root = document.documentElement;
  root.classList.add('sx');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const vh = () => innerHeight;

  /* ---------- 1) lišta průběhu rolování ---------- */
  const bar = document.createElement('div');
  bar.className = 'sx-bar'; bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  /* ---------- 2) objevování prvků ---------- */
  const REVEAL = [
    '.seg .intro', '.seg-grid', '.coop > h3', '.coop-list > li', '.dark .intro', '.steps-cta',
    '.vwhy .b2b-why > li',
    '.story-grid .quote', '.story-grid .quote-by', '.story-grid .team-link', '.story-video',
    '.kontakt-ph', '.contact-grid > *', '.shop .wrap > *',
    '.page-body h2:not(.sr)', '.page-body .intro', '.page-body .b2b-why > li', '.page-body .b2b-ph-grid > *',
    '.page-body .gallery > *', '.page-body .pgal > *'
  ];
  const io = new IntersectionObserver((es, o) => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    el.classList.add('sx-in'); el.classList.remove('sx-pre');
    o.unobserve(el);
    // po dokončení přechodu zmizí zpoždění, aby neovlivňovalo najetí myší
    setTimeout(() => { el.style.removeProperty('--d'); el.classList.remove('sx-in'); el.classList.add('sx-done'); }, 1500);
  }), { threshold: .12, rootMargin: '0px 0px -7% 0px' });

  const seen = new Set();
  // pod okrajem obrazovky; položky vodorovně posuvných pásů (mimo obrazovku vpravo) se neschovávají
  const belowFold = el => { const r = el.getBoundingClientRect(); return r.top > vh() * .92 && r.left < innerWidth; };
  REVEAL.forEach(sel => {
    const groups = new Map();
    document.querySelectorAll(sel).forEach(el => {
      if (seen.has(el) || el.closest('[hidden]') || !belowFold(el)) return;
      seen.add(el);
      const k = el.parentElement;
      groups.set(k, (groups.get(k) || 0) + 1);
      el.style.setProperty('--d', Math.min((groups.get(k) - 1) * 90, 450) + 'ms');
      el.classList.add('sx-pre');
      io.observe(el);
    });
  });

  // nadpisy sekcí: slova vyjíždějí jedno po druhém
  document.querySelectorAll('.h2').forEach(h => {
    if (h.classList.contains('sr') || !belowFold(h) || [...h.childNodes].some(n => n.nodeType !== 3)) return;
    const words = h.textContent.split(' ');
    h.textContent = '';
    words.forEach((w, i) => {
      const o = document.createElement('span'); o.className = 'sx-w'; o.style.setProperty('--i', i);
      const n = document.createElement('span'); n.textContent = w; o.appendChild(n);
      h.appendChild(o); if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
    });
    h.classList.add('sx-split');
    io.observe(h);
  });

  /* ---------- 3) kroky postupu a časová osa ---------- */
  const steps = document.querySelector('.steps');
  const stepLis = steps ? [...steps.children] : [];
  if (steps) steps.classList.add('sxs');
  const section = steps && steps.closest('#na-miru');
  const pinMQ = matchMedia('(min-width: 1081px) and (min-height: 700px)');
  const canPin = !!section && section.querySelector('.pin') && CSS.supports('overflow', 'clip');
  let pinned = false;
  const setPin = () => {
    pinned = canPin && pinMQ.matches;
    section && section.classList.toggle('sx-pin', pinned);
    if (!pinned && section) stepLis.forEach(li => li.style.removeProperty('--fill'));
  };
  setPin(); pinMQ.addEventListener('change', setPin);

  // mimo „připíchnutý“ režim se kroky rozsvítí, jakmile je vidět
  const stepIO = new IntersectionObserver(es => es.forEach(e => {
    if (pinned || !e.isIntersecting) return;
    e.target.classList.add('on'); e.target.style.setProperty('--fill', 1);
    stepIO.unobserve(e.target);
  }), { threshold: .6, rootMargin: '0px 0px -8% 0px' });
  stepLis.forEach(li => stepIO.observe(li));

  const tl = document.querySelector('.timeline');
  const tlLis = tl ? [...tl.children] : [];

  /* ---------- 4) paralaxa fotek ---------- */
  const PX = [['.phero-bg img', .1], ['.kontakt-ph img', .1], ['.dark-bg img', .1],
              ['.page-body .b2b-ph-grid img', .06], ['.page-body .gallery img', .06]];
  const pxEls = [];
  PX.forEach(([sel, k]) => document.querySelectorAll(sel).forEach(el => {
    const box = el.closest('picture, figure') || el.parentElement;
    el.classList.add('sx-px');
    pxEls.push({ el, box, k, vis: false });
  }));
  const pxIO = new IntersectionObserver(es => es.forEach(e => {
    const o = pxEls.find(p => p.box === e.target); if (o) o.vis = e.isIntersecting;
  }), { rootMargin: '120px 0px' });
  new Set(pxEls.map(p => p.box)).forEach(b => pxIO.observe(b));

  /* ---------- 5) úvodní fotka ---------- */
  const hero = document.querySelector('.vhero');
  const heroBg = hero && hero.querySelector('.vhero-bg');
  const heroIn = hero && hero.querySelector('.vhero-in');

  /* ---------- smyčka ---------- */
  let ticking = false;
  function frame() {
    ticking = false;
    const y = scrollY, H = vh();
    const doc = document.documentElement.scrollHeight - H;
    bar.style.transform = 'scaleX(' + (doc > 0 ? clamp(y / doc) : 0).toFixed(4) + ')';

    if (hero) {
      const h = hero.offsetHeight, p = clamp(y / h);
      if (y < h) {
        if (heroBg) heroBg.style.transform = 'translate3d(0,' + (y * .07).toFixed(1) + 'px,0) scale(' + (1 + p * .1).toFixed(4) + ')';
        if (heroIn) { heroIn.style.transform = 'translate3d(0,' + (-y * .1).toFixed(1) + 'px,0)'; heroIn.style.opacity = (1 - clamp((p - .25) / .6)).toFixed(3); }
      }
    }

    for (const o of pxEls) {
      if (!o.vis || (pinned && o.el.matches('.dark-bg img'))) continue;
      const r = o.box.getBoundingClientRect(), h = r.height || 1;
      const mid = (H / 2 - (r.top + h / 2)), s = Math.min(1 + o.k * (H + h) / h, 1.4);
      o.el.style.transform = 'translate3d(0,' + (mid * o.k).toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
    }

    if (section) {
      const r = section.getBoundingClientRect();
      if (pinned) {
        const p = clamp(-r.top / Math.max(1, r.height - H));
        const t = clamp((p - .06) / .8) * stepLis.length;
        stepLis.forEach((li, i) => {
          li.classList.toggle('on', t >= i);
          li.classList.toggle('cur', t >= i && t < i + 1);
          li.style.setProperty('--fill', clamp((t - i - .35) / .65).toFixed(3));
        });
        section.style.setProperty('--sp', p.toFixed(3));
      }
    }

    if (tl) {
      const r = tl.getBoundingClientRect(), line = H * .66;
      tl.style.setProperty('--tl', clamp((line - r.top) / r.height).toFixed(3));
      tlLis.forEach(li => li.classList.toggle('on', li.getBoundingClientRect().top < line));
    }
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req, { passive: true });
  frame();
})();
