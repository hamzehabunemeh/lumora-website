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
  const tasks = [];

  /* ---------- 1. hero: glass card morphs into an icon tile ---------- */
  const hero = $(".hero-scroll");
  if (hero) {
    const stage = $(".hero-stage", hero), card = $(".hero-card", hero);
    const aS = $(".anchor-start", hero), aE = $(".anchor-end", hero);
    const copy = $(".hero-copy", hero), end = $(".hero-end", hero), cue = $(".scroll-cue", hero);
    const word = $(".hc-word", card), ring = $(".hc-ring", card), shards = $$(".shard", card);
    const born = performance.now();
    card._glass = { r: 22, c: 44, s: 1, a: 0 };
    shards.forEach(s => s._glass = { r: 4, c: 22, s: 1.4, a: 0 });
    tasks.push(now => {
      const hr = hero.getBoundingClientRect();
      const span = Math.max(1, hero.offsetHeight - innerHeight);
      const p = reduce ? 0 : clamp(-hr.top / span);
      const m = ease(clamp((p - .06) / .62));
      const e = clamp((p - .56) / .3);
      const intro = reduce ? 1 : ease(clamp((now - born - 250) / 1100));
      const st = stage.getBoundingClientRect(), s = aS.getBoundingClientRect(), d = aE.getBoundingClientRect();
      const w = lerp(s.width, d.width, m), h = lerp(s.height, d.height, m);
      const hb = (document.querySelector(".header")?.offsetHeight || 78) + 14 + h * .12 * (1 - m);  // keep clear of the header bar
      const x = lerp(s.left, d.left, m) - st.left, y = Math.max(hb, lerp(s.top, d.top, m) - st.top);
      const sc = lerp(.86, 1, intro);
      card.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:scale(${sc});opacity:${intro}`;
      card._glass.r = lerp(22, Math.min(w, h) * .28, m);
      card._glass.c = lerp(Math.min(w, h) * .12, 0, clamp(m * 1.4));
      card._glass.s = lerp(1, 1.25, m);
      card._glass.a = intro;
      card.style.setProperty("--m", m.toFixed(3));
      word.style.opacity = 1 - clamp(m * 2.2);
      ring.style.opacity = clamp((m - .5) * 2);
      shards.forEach(sh => sh._glass.a = intro * (1 - clamp(m * 1.8)));
      if (copy) { copy.style.opacity = 1 - clamp(p / .32); copy.style.transform = `translateY(${-p * 140}px)`; }
      if (cue) cue.style.opacity = 1 - clamp(p * 6);
      if (end) { end.style.setProperty("--e", e.toFixed(3)); end.classList.toggle("on", e > .02); }
    });
  }

  /* ---------- 2. services stack: covered cards sink back ---------- */
  const stack = $$(".stack-card");
  if (stack.length) tasks.push(() => {
    stack.forEach((c, i) => {
      const next = stack[i + 1];
      if (!next) { c.style.setProperty("--cover", 0); return; }
      const r = c.getBoundingClientRect(), n = next.getBoundingClientRect();
      const cover = clamp((r.bottom - n.top) / r.height);
      c.style.setProperty("--cover", reduce ? 0 : cover.toFixed(3));
    });
  });

  /* ---------- 3. work rail: vertical scroll drives a horizontal track ---------- */
  const rail = $(".rail-scroll");
  if (rail) {
    const vp = $(".rail-viewport", rail), track = $(".rail-track", rail), bar = $(".rail-progress i", rail);
    const size = () => {
      const extra = Math.max(0, track.scrollWidth - vp.clientWidth);
      rail.style.height = reduce ? "auto" : (innerHeight + extra) + "px";
      rail._extra = extra;
    };
    size(); addEventListener("resize", size); addEventListener("load", size);
    tasks.push(() => {
      if (reduce) return;
      const r = rail.getBoundingClientRect();
      const span = Math.max(1, rail.offsetHeight - innerHeight);
      const p = clamp(-r.top / span);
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
    tasks.push(() => {
      const r = pr.getBoundingClientRect();
      const p = reduce ? 0 : clamp((innerHeight * .8 - r.top) / Math.max(innerHeight * .5, r.height * .8));
      const f = p * (dots.length - 1), i = Math.min(dots.length - 2, Math.floor(f)), k = ease(f - i);
      const a = dots[i].getBoundingClientRect(), b = dots[i + 1].getBoundingClientRect();
      const cx = lerp(a.left + a.width / 2, b.left + b.width / 2, k) - r.left;
      const cy = lerp(a.top + a.height / 2, b.top + b.height / 2, k) - r.top;
      cap.style.transform = `translate3d(${cx - cap.offsetWidth / 2}px,${cy - cap.offsetHeight / 2}px,0)`;
      const vis = clamp((innerHeight - r.top) / 200) * clamp(r.bottom / 200);
      cap._glass.a = vis;
      dots.forEach((d, j) => d.classList.toggle("in-cap", Math.abs(f - j) < .35));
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
  // only work while something moves: scrolling, resizing, or the hero intro
  let until = performance.now() + 1800, looping = false;
  const loop = now => {
    tasks.forEach(f => f(now));
    if (now < until) requestAnimationFrame(loop); else looping = false;
  };
  const kick = () => { until = Math.max(until, performance.now() + 700); if (!looping) { looping = true; requestAnimationFrame(loop); } };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  addEventListener("load", kick);
  new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ["dir"] });
  looping = true; requestAnimationFrame(loop);
})();
