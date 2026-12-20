/* LUMORA — interactive scrolling: hero glass morph, stacked services,
   horizontal work rail + lens, process capsule, form submit morph */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (reduce) root.classList.add("rm");
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const rtl = () => root.dir === "rtl";
  const L = window.LUMORA_L;
  const tasks = L.jobs;

  /* ---------- 1. hero: glass card morphs into an icon tile ---------- */
  const hero = $(".hero-scroll");
  if (hero) {
    const stage = $(".hero-stage", hero), card = $(".hero-card", hero);
    const aS = $(".anchor-start", hero), aE = $(".anchor-end", hero);
    const copy = $(".hero-copy", hero), end = $(".hero-end", hero), cue = $(".scroll-cue", hero);
    const word = $(".hc-word", card), ring = $(".hc-ring", card), shards = $$(".shard", card);
    const born = performance.now();
    card._glass = { r: 22, c: 44, s: 1, a: 0 };
    shards.forEach(sh => sh._glass = { r: 4, c: 22, s: 1.4, a: 0 });
    // The card keeps the start anchor's size and is moved/scaled with transform only,
    // so the morph never triggers layout. Anchors are measured once (and on resize).
    let A = null;
    const measure = () => {
      const st = stage.getBoundingClientRect(), s0 = aS.getBoundingClientRect(), e0 = aE.getBoundingClientRect();
      A = { x0: s0.left - st.left, y0: s0.top - st.top, w: s0.width, h: s0.height,
            x1: e0.left - st.left, y1: e0.top - st.top, k1: e0.width / s0.width };
      card.style.left = A.x0 + "px"; card.style.top = A.y0 + "px";
      card.style.width = A.w + "px"; card.style.height = A.h + "px";
      hero._last = null;
    };
    hero.dataset.measure = ""; L.measures.push(measure);
    tasks.push(now => {
      if (hero._lt == null || !A) return;
      const top = hero._lt - L.y, bottom = top + hero._lh;
      if (bottom < -50 && hero._done) return;
      hero._done = bottom < -50;
      const span = Math.max(1, hero._lh - L.vh);
      const p = reduce ? 0 : clamp(-top / span);
      const intro = reduce ? 1 : ease(clamp((now - born - 250) / 1100));
      const key = p.toFixed(4) + "|" + intro.toFixed(3);
      if (hero._last === key) return;
      hero._last = key;
      const m = ease(clamp((p - .06) / .62));
      const e = clamp((p - .56) / .3);
      const k = lerp(1, A.k1, m);
      const dx = lerp(0, A.x1 - A.x0, m), dy = lerp(0, A.y1 - A.y0, m) + (1 - intro) * 24;
      card.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) scale(${k.toFixed(4)})`;
      card.style.opacity = intro.toFixed(3);
      // shape in the card's own (unscaled) pixels: rounded-square tile at the end
      card._glass.r = lerp(22, Math.min(A.w, A.h) * .28, m);
      card._glass.c = lerp(Math.min(A.w, A.h) * .12, 0, clamp(m * 1.4));
      card._glass.s = lerp(1, 1.25, m);
      card._glass.a = intro;
      word.style.opacity = (1 - clamp(m * 2.2)).toFixed(3);
      ring.style.opacity = clamp((m - .5) * 2).toFixed(3);
      shards.forEach(sh => { sh._glass.a = intro * (1 - clamp(m * 1.8)); sh.style.opacity = sh._glass.a.toFixed(2); });
      if (copy) { copy.style.opacity = (1 - clamp(p / .32)).toFixed(3); copy.style.transform = `translate3d(0,${(-p * 140).toFixed(1)}px,0)`; }
      if (cue) cue.style.opacity = (1 - clamp(p * 6)).toFixed(3);
      if (end) {
        const kids = end._k || (end._k = [...end.children].filter(c => !c.classList.contains("anchor-end")));
        const o = e.toFixed(3), ty = ((1 - e) * 34).toFixed(1);
        if (end._e !== o) { end._e = o; kids.forEach(c => { c.style.opacity = o; c.style.transform = `translate3d(0,${ty}px,0)`; }); }
        end.classList.toggle("on", e > .02);
      }
    });
  }

  /* ---------- 2. services stack: covered cards sink back ---------- */
  const stack = $$(".stack-card");
  const stackBox = $(".stack");
  if (stack.length && stackBox) {
    stackBox.dataset.measure = "";
    let S = null;
    L.measures.push(() => {
      const gap = parseFloat(getComputedStyle(stackBox).rowGap) || 0;
      let off = 0;
      S = stack.map(c => { const h = c.offsetHeight, o = { off, h, stick: parseFloat(getComputedStyle(c).top) || 0 }; off += h + gap; return o; });
    });
    tasks.push(() => {
      if (!S || stackBox._lt == null) return;
      const base = stackBox._lt - L.y, end = base + stackBox._lh;
      if (base > L.vh || end < 0) return;
      // where each sticky card is drawn right now, from layout numbers only
      const vis = S.map(o => Math.min(Math.max(o.stick, base + o.off), end - o.h));
      stack.forEach((c, i) => {
        const v = i < S.length - 1 && !reduce ? clamp((vis[i] + S[i].h - vis[i + 1]) / S[i].h) : 0;
        const key = v.toFixed(3);
        if (c._cv === key) return;
        c._cv = key;
        // transform + opacity only: no custom properties, so nothing inside the card restyles
        c.style.transform = v ? `scale(${(1 - v * .055).toFixed(4)})` : "";
        (c._dim || (c._dim = c.querySelector(".stack-dim"))).style.opacity = (v * .55).toFixed(3);
      });
    });
  }

  /* ---------- 3. work rail: vertical scroll drives a horizontal track ---------- */
  const rail = $(".rail-scroll");
  if (rail) {
    const vp = $(".rail-viewport", rail), track = $(".rail-track", rail), bar = $(".rail-progress i", rail);
    const size = () => {
      const extra = Math.max(0, track.scrollWidth - vp.clientWidth);
      rail.style.height = reduce ? "auto" : (innerHeight + extra) + "px";
      rail._extra = extra;
    };
    rail.dataset.measure = ""; size(); L.measures.unshift(size);
    tasks.push(() => {
      if (reduce || rail._lt == null) return;
      const top = rail._lt - L.y;
      if (top + rail._lh < 0 || top > L.vh) return;
      const span = Math.max(1, rail._lh - L.vh);
      const p = clamp(-top / span);
      const dx = p * (rail._extra || 0) * (rtl() ? 1 : -1);
      track.style.transform = `translate3d(${dx}px,0,0)`;
      if (bar) bar.style.transform = `scaleX(${p})`;
    });

    // liquid lens over the screenshots (desktop)
    const lens = $(".lens");
    if (lens && fine) {
      const Z = 1.9, R = 95;
      $$(".lens-zone").forEach(z => {
        const img = $("img", z);
        z.addEventListener("pointerenter", () => {
          lens.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
          lens.classList.add("show");
        });
        z.addEventListener("pointerleave", () => lens.classList.remove("show"));
        z.addEventListener("pointermove", ev => {
          const b = img.getBoundingClientRect();
          const x = ev.clientX - b.left, y = ev.clientY - b.top;
          lens.style.transform = `translate3d(${ev.clientX - R}px,${ev.clientY - R}px,0)`;
          lens.style.backgroundSize = `${b.width * Z}px ${b.height * Z}px`;
          lens.style.backgroundPosition = `${-(x * Z - R)}px ${-(y * Z - R)}px`;
        });
      });
      addEventListener("scroll", () => lens.classList.remove("show"), { passive: true });
    }
  }

  /* ---------- 4. process: a liquid-glass capsule slides from step to step ---------- */
  $$(".process").forEach(pr => {
    const cap = $(".capsule", pr); if (!cap) return;
    const dots = $$(".step-dot", pr);
    cap._glass = { r: 999, c: 0, s: 1.1, a: 1 };
    let pos = [], cw = 0, chh = 0, lastCap = -1, lastIn = -1;
    // layout positions relative to .process — offsets ignore the reveal transforms,
    // so the capsule lands exactly on each number
    const offs = (el) => { let x = 0, y = 0; while (el && el !== pr) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return [x, y]; };
    const measure = () => {
      pos = dots.map(d => { const [x, y] = offs(d); return [x + d.offsetWidth / 2, y + d.offsetHeight / 2]; });
      cw = cap.offsetWidth; chh = cap.offsetHeight; lastCap = -1;
    };
    L.measures.push(measure);
    tasks.push(() => {
      if (pr._lt == null) return;
      const r = { top: pr._lt - L.y, height: pr._lh }; r.bottom = r.top + r.height;
      if (r.top > L.vh || r.bottom < 0) return;
      const p = reduce ? 0 : clamp((L.vh * .8 - r.top) / Math.max(L.vh * .5, r.height * .8));
      const f = p * (dots.length - 1), i = Math.min(dots.length - 2, Math.floor(f)), k = ease(f - i);
      if (Math.abs(f - lastCap) > .001) {
        lastCap = f;
        const cx = lerp(pos[i][0], pos[i + 1][0], k), cy = lerp(pos[i][1], pos[i + 1][1], k);
        cap.style.transform = `translate3d(${(cx - cw / 2).toFixed(1)}px,${(cy - chh / 2).toFixed(1)}px,0)`;
      }
      cap._glass.a = clamp((L.vh - r.top) / 200) * clamp(r.bottom / 200);
      const near = Math.round(f), on = Math.abs(f - near) < .35 ? near : -1;
      if (on !== lastIn) { lastIn = on; dots.forEach((d, j) => d.classList.toggle("in-cap", j === on)); }
    });
  });

  /* ---------- 5. quote form: card morphs into a glowing tile on submit ---------- */
  const form = $("#quote-form");
  if (form) form.addEventListener("submit", ev => {
    if (!form.checkValidity()) return;
    ev.preventDefault();
    const shell = form.closest(".form-shell"), cardEl = $(".form-card", shell);
    cardEl.style.height = cardEl.offsetHeight + "px";
    requestAnimationFrame(() => {
      shell.classList.add("sent");
      setTimeout(() => form.submit(), reduce ? 50 : 1300);
    });
  });

  /* ---------- run ---------- */
  // runs inside the shared one-rAF scheduler (main.js); keep frames alive for the hero intro
  L.measure();
  L.kick(1900);
})();
