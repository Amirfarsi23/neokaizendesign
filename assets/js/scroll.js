/* ===========================================================
   NeoKaizen — scroll story engine
   Timing lives here. Text lives in data/scroll.json.
   =========================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const scroller = $('scroller');
  if (!scroller) return;

  const stage   = $('stage');
  const viewA   = $('viewA');
  const black   = $('black');
  const lens    = $('lens');
  const lensbl  = $('lensbl');
  const hole    = $('hole');
  const brand   = $('brand');
  const navmenu = $('navmenu');
  const barBg   = $('topbar-bg');
  const outro   = $('outro');
  const capH    = document.querySelector('#story-cap h2');
  const capP    = document.querySelector('#story-cap p');
  const tagEl   = $('story-tag');
  const capS    = document.querySelector('#story-cap .cap-service');
  const modeEl  = $('story-mode');

  const F = (k) => $('f-' + k);

  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const sg = (p, a, b) => cl((p - a) / (b - a));
  const ss = (p, a, b) => { const t = sg(p, a, b); return t * t * (3 - 2 * t); };

  /* write a style only when it actually changes */
  const last = new Map();
  function set(el, prop, v) {
    let m2 = last.get(el); if (!m2) last.set(el, m2 = {});
    if (typeof v === 'number') v = Math.round(v * 1000) / 1000;
    if (m2[prop] === v) return;
    m2[prop] = v; el.style[prop] = v;
  }
  /* frames 3+ arrive without an address; give it to them shortly before they show */
  const AHEAD = 10;
  function load(img) {
    if (!img.dataset.src) return;
    // sizes erst setzen, wenn srcset da ist — vorher waere es ungueltig.
    if (img.dataset.sizes) { img.sizes = img.dataset.sizes; delete img.dataset.sizes; }
    if (img.dataset.srcset) img.srcset = img.dataset.srcset;
    img.src = img.dataset.src;
    delete img.dataset.src; delete img.dataset.srcset;
  }


  /* ---- how long the intro takes to dock, in % of total scroll ---- */
  const INTRO_END = 3.5;

  /* ---- frame fade-in ranges, 0–100 across the story ---- */
  const FADE = {
    render:   [10, 20],
    brille1:  [24, 25.5], brille2: [26, 31], brille3: [31, 36],
    raum:     [36, 42],
    varSofa:  [42, 47], varBoden: [47, 52], varWand: [52, 57], varKueche: [57, 62],
    winter:   [76, 81], nacht:    [81, 86],
    tablet:   [89, 91], garten:   [91, 94], restaurant: [94, 97], buero: [97, 100]
  };

  /* ---- lens opening width (press [ and ] to tune, value logs to console) ---- */
  let LW = 1300;                       // 700 = enge Röhre · 1560 = schmaler Rand

  function setLens() {
    const r = stage.getBoundingClientRect();
    const W = Math.max(1, r.width), H = Math.max(1, r.height);
    const soft = Math.max(20, Math.min(W, H) * 0.07);   // width of the soft inner edge
    const k  = LW / 1600;                                // how much of the frame stays open
    const ow = W * k + soft * .5, oh = H * k + soft * .5;  // a bit larger: the edge fades inwards
    hole.style.left = (W - ow) / 2 + 'px';  hole.style.top = (H - oh) / 2 + 'px';
    hole.style.width = ow + 'px';           hole.style.height = oh + 'px';
    hole.style.borderRadius = Math.min(W, H) * 0.30 + 'px';
    hole.style.setProperty('--soft', soft + 'px');
  }
  setLens();
  addEventListener('orientationchange', () => setTimeout(setLens, 200));
  addEventListener('keydown', (e) => {
    if (e.key !== '[' && e.key !== ']') return;
    LW = e.key === '[' ? Math.max(700, LW - 40) : Math.min(1560, LW + 40);
    setLens(); schedule(); console.log('lens', LW);
  });

  /* ---- measure brand + nav so we can interpolate their positions ---- */
  let m = {};
  function measure() {
    brand.style.transform = 'none';
    navmenu.style.transform = 'none';
    last.delete(brand); last.delete(navmenu);    // forget the cached transforms
    const b = brand.getBoundingClientRect();
    const n = navmenu.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    const small = vw < 700;
    m = {
      bw: b.width, bh: b.height, nw: n.width, nh: n.height,
      vw, vh, small,
      pad: small ? 16 : 40,
      dockScale: small ? 0.60 : 0.42,
      max: Math.max(1, scroller.offsetHeight - vh)   // read once, not every frame
    };
  }
  measure();
  addEventListener('resize', () => { measure(); setLens(); schedule(); });

  /* Gemessen wird beim Start — da ist Syne meist noch nicht geladen, und
     die Ersatzschrift ist schmaler. Alle Positionen stammten dann von
     einer Breite, die es gleich darauf nicht mehr gab: am Telefon lief
     der Schriftzug deshalb rechts aus dem Bild. Nach dem Laden der
     Schriften noch einmal messen. */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { measure(); setLens(); schedule(); });
  }

  /* beim Neuladen immer oben starten */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('load', () => scrollTo(0, 0));
  scrollTo(0, 0);

  function dock(t) {
    // brand: centred above the middle  ->  top-left of the bar
    const bx0 = (m.vw - m.bw) / 2,           by0 = m.vh * 0.42;
    const bx1 = m.pad,                        by1 = m.small ? 22 : 26;
    const bs  = 1 + (m.dockScale - 1) * t;
    set(brand, 'transform',
      `translate(${bx0 + (bx1 - bx0) * t}px, ${by0 + (by1 - by0) * t}px) scale(${bs})`);

    // nav: centred under the brand  ->  right side of the bar
    const nx0 = (m.vw - m.nw) / 2,           ny0 = m.vh * 0.42 + m.bh + 34;
    // Handy: Menü rutscht auf eine eigene Zeile unter den Namen
    const nx1 = m.small ? Math.max(m.pad, (m.vw - m.nw) / 2) : m.vw - m.nw - m.pad;
    const ny1 = m.small ? 56 : 34;
    set(navmenu, 'transform',
      `translate(${nx0 + (nx1 - nx0) * t}px, ${ny0 + (ny1 - ny0) * t}px)`);

    set(barBg, 'opacity', t);
  }

  function frame() {
    queued = false;
    const raw = cl(scrollY / m.max) * 100;

    /* intro docking */
    const t = ss(raw, 0, INTRO_END);
    dock(t);

    /* story progress, remapped so it starts after the intro */
    const p = cl((raw - INTRO_END) / (100 - INTRO_END)) * 100;

    for (const k in FADE) {
      const el = F(k); if (!el) continue;
      if (p >= FADE[k][0] - AHEAD) load(el);
      set(el, 'opacity', ss(p, FADE[k][0], FADE[k][1]));
    }

    /* headset lifted -> raw shell revealed, then back */
    const off = ss(p, 62, 68) - ss(p, 74, 76);
    const rb = F('rohbau'); if (rb) { if (p >= 62 - AHEAD) load(rb); set(rb, 'opacity', off); }

    /* lens optics: headset act, off for the tablet shot, on again outdoors */
    const vr = Math.max(ss(p, 36, 42) - ss(p, 86, 88), ss(p, 91, 93)) * (1 - off);
    set(lens, 'opacity', vr);
    set(lensbl, 'opacity', vr * 0.85);

    /* zoom into the model, reset behind the black wipe */
    set(viewA, 'transform', `scale(${p < 24.5 ? 1 + 0.85 * ss(p, 20, 23.5) : 1})`);

    /* black: intro cover, model wipe, cut before the tablet shot */
    const intro  = 1 - ss(raw, 1.2, INTRO_END);
    const wipe1  = Math.min(ss(p, 21, 23.5), 1 - ss(p, 25.5, 27.5));
    const wipe2  = Math.min(ss(p, 86, 88),   1 - ss(p, 89, 90.5));
    set(black, 'opacity', Math.max(intro, wipe1, wipe2));

    /* closing line over the last frame */
    set(outro, 'opacity', ss(p, 99, 100));

    /* caption: explicit ranges from data/scroll.json */
    let cur = null;
    for (const c of window.NKD_CAPTIONS) {
      if (p >= c.from && p < c.to) { cur = c; break; }
    }
    const title = cur ? cur.title : '';
    if (capH.textContent !== title) {
      capH.textContent = title;
      capP.textContent = cur ? (cur.sub || '') : '';
      tagEl.textContent = cur ? (cur.tag || '') : '';
      const svc = cur ? (cur.service || '') : '';
      capS.textContent = svc;
      capS.style.display = svc ? 'inline-block' : 'none';
      modeEl.textContent = cur ? (cur.mode || '') : '';
    }
    const showCap = (t > 0.9 && title) ? 1 : 0;
    set(capH.parentElement, 'opacity', showCap);
    set(tagEl, 'opacity', showCap * 0.5);
    set(modeEl, 'opacity', (showCap && modeEl.textContent) ? 1 : 0);
  }

  /* Redraw only when something moved — not 60 times a second forever.
     An endless loop kept slow machines (and Google's page test) busy even
     while nobody scrolled. */
  let queued = false;
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('load', schedule);
  frame();
})();

/* Der Scroll-Hinweis verschwindet, sobald jemand wirklich gescrollt hat. */
addEventListener('scroll', function weg() {
  if (scrollY > 40) {
    document.body.classList.add('gescrollt');
    removeEventListener('scroll', weg);
  }
}, { passive: true });
