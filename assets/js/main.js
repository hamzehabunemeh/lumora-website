/* LUMORA — interactions */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---------- language ---------- */
  const DICT = window.LUMORA_I18N || {};
  function applyLang(lang) {
    const d = DICT[lang] || DICT.en;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    $$("[data-i18n]").forEach(el => { const v = d[el.dataset.i18n]; if (v != null) el.innerHTML = v; });
    $$("[data-i18n-attr]").forEach(el => {
      el.dataset.i18nAttr.split(";").forEach(pair => {
        const [attr, key] = pair.split(":"); if (d[key] != null) el.setAttribute(attr, d[key]);
      });
    });
    const t = $("title[data-key]"); if (t && d[t.dataset.key]) document.title = d[t.dataset.key];
    const m = $('meta[name="description"]'); if (m && m.dataset.key && d[m.dataset.key]) m.content = d[m.dataset.key];
    $$(".lang-btn").forEach(b => b.innerHTML = lang === "ar" ? '<span>EN</span>' : '<span class="ar">عربي</span>');
    $$(".lang-btn").forEach(b => b.setAttribute("aria-label", lang === "ar" ? "Switch to English" : "التبديل إلى العربية"));
    try { localStorage.setItem("lumora-lang", lang); } catch (e) {}
    splitStatements();
  }
  let lang = "en";
  try { lang = localStorage.getItem("lumora-lang") || "en"; } catch (e) {}
  applyLang(lang);
  root.classList.remove("i18n-wait");
  $$(".lang-btn").forEach(b => b.addEventListener("click", () => {
    lang = root.lang === "ar" ? "en" : "ar";
    document.body.style.opacity = 0;
    setTimeout(() => { applyLang(lang); document.body.style.opacity = ""; L.measure(); }, 220);
  }));

  /* ---------- statement: split into words ---------- */
  function splitStatements() {
    $$("[data-words]").forEach(el => {
      const out = [];
      el.childNodes.forEach(n => {
        const hl = n.nodeType === 1;
        (n.textContent || "").split(/(\s+)/).forEach(w => {
          if (!w) return;
          out.push(/^\s+$/.test(w) ? w : `<span class="w${hl ? " hl" : ""}">${w}</span>`);
        });
      });
      el.innerHTML = out.join("");
      el._ws = null; el._wn = -1;
    });
  }

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!reduce && finePointer && window.Lenis) {
    lenis = new Lenis({ lerp: .14, smoothWheel: true, wheelMultiplier: 1 });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    const id = a.getAttribute("href"); if (id.length < 2) return;
    const target = $(id); if (!target) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(target, { offset: -90 }) : target.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }));

  /* ---------- header + progress + scroll-driven values ---------- */
  /* ---------- shared layout cache + one frame scheduler ----------
     Layout positions are measured only when the layout can change (load, resize, fonts,
     language, content size). Every scroll frame then works from numbers — no
     getBoundingClientRect, no forced layout — and all effects run in ONE rAF. */
  const L = window.LUMORA_L = {
    y: scrollY, vh: innerHeight, docH: document.documentElement.scrollHeight, gen: 0,
    jobs: [], measures: [],
    top: el => el._lt, h: el => el._lh,
    measure() {
      L.measures.forEach(f => f());                 // may change sizes (e.g. the work rail height)
      const y = scrollY;
      L.vh = innerHeight; L.docH = document.documentElement.scrollHeight;
      $$("[data-scroll],[data-measure]").forEach(el => {
        // layout position: sticky children must not skew it, so use offsetTop chains
        let t = 0, n = el; while (n) { t += n.offsetTop; n = n.offsetParent; }
        el._lt = t; el._lh = el.offsetHeight;
      });
      L.gen++; L.kick(400);
    },
    until: 0, queued: false,
    kick(ms = 120) {
      L.until = Math.max(L.until, performance.now() + ms);
      if (!L.queued) { L.queued = true; requestAnimationFrame(L.run); }
    },
    run(now) {
      L.y = scrollY;
      L.jobs.forEach(f => f(now));
      if (now < L.until) requestAnimationFrame(L.run); else L.queued = false;
    }
  };
  let mt; const remeasure = () => { clearTimeout(mt); mt = setTimeout(() => L.measure(), 60); };
  addEventListener("resize", remeasure);
  addEventListener("load", () => L.measure());
  document.fonts && document.fonts.ready.then(() => L.measure());
  new ResizeObserver(remeasure).observe(document.body);
  new MutationObserver(remeasure).observe(root, { attributes: true, attributeFilter: ["dir", "lang"] });
  addEventListener("scroll", () => L.kick(), { passive: true });

  const header = $(".header");
  const bar = $(".progress span");
  const wa = $(".wa-float");
  const driven = $$("[data-scroll]");
  function onScroll() {
    const y = L.y, vh = L.vh;
    const max = L.docH - vh;
    const bp = max > 0 ? Math.min(1, y / max).toFixed(3) : "0";
    if (bar && bar._p !== bp) { bar._p = bp; bar.style.setProperty("--p", bp); }
    const sc = y > 30; if (header && header._sc !== sc) { header._sc = sc; header.classList.toggle("scrolled", sc); }
    const ws = y > 300; if (wa && wa._s !== ws) { wa._s = ws; wa.classList.toggle("show", ws); }
    driven.forEach(el => {
      if (el._lt == null) return;
      const top = el._lt - y, height = el._lh, bottom = top + height;
      if (bottom < -vh * .5 || top > vh * 1.5) return;
      const mode = el.dataset.scroll;
      let p;
      if (mode === "exit") p = Math.min(1, Math.max(0, -top / (height * .8)));
      else if (mode === "enter") p = Math.min(1, Math.max(0, (vh - top) / (vh * .9)));
      else p = Math.min(1, Math.max(0, (vh * .85 - top) / (height * .9)));
      const pv = p.toFixed(3);
      if (el._pv === pv) return;
      el._pv = pv;
      // --p is non-inheriting (@property), so set it only where it is used
      el.style.setProperty("--p", pv);
      (el._pt || (el._pt = $$(".process-line i, .ghost-mark", el))).forEach(t => t.style.setProperty("--p", pv));
      if (el.hasAttribute("data-words")) {
        const ws = el._ws || (el._ws = $$(".w", el)), n = reduce ? ws.length : Math.round(p * ws.length * 1.05);
        if (el._wn !== n) { el._wn = n; ws.forEach((w, i) => w.classList.toggle("on", i < n)); }
      }
      if (el.classList.contains("process")) {
        const steps = el._steps || (el._steps = $$(".step", el));
        const lit = reduce ? steps.length : steps.filter((s, i) => p >= i / Math.max(1, steps.length - 1) - .02).length;
        if (el._lit !== lit) { el._lit = lit; steps.forEach((s, i) => s.classList.toggle("lit", i < lit)); }
      }
    });
  }
  L.jobs.push(onScroll);
  L.measure();

  /* ---------- reveal on enter ---------- */
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px", threshold: .12 });
  $$("[data-reveal], .split-lines").forEach(el => io.observe(el));
  $$("[data-stagger]").forEach(group => {
    $$("[data-reveal]", group).forEach((el, i) => el.style.setProperty("--d", (i * .08) + "s"));
  });

  /* ---------- mobile menu ---------- */
  const menuBtn = $(".menu-btn");
  if (menuBtn) menuBtn.addEventListener("click", () => {
    const open = root.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", open);
    open ? lenis?.stop() : lenis?.start();
  });
  $$(".mobile-menu a").forEach(a => a.addEventListener("click", () => { root.classList.remove("menu-open"); lenis?.start(); }));

  /* ---------- page transitions ---------- */
  $$("a[href]").forEach(a => {
    const href = a.getAttribute("href");
    if (!href || href.startsWith("#") || a.target === "_blank" || /^(mailto|tel|https?):/.test(href)) return;
    a.addEventListener("click", e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); root.classList.add("leaving");
      setTimeout(() => location.href = href, 180);
    });
  });
  addEventListener("pageshow", () => root.classList.remove("leaving"));

  /* ---------- FAQ ---------- */
  $$(".faq-q").forEach(q => q.addEventListener("click", () => {
    const item = q.closest(".faq-item"); const open = item.classList.toggle("open");
    q.setAttribute("aria-expanded", open);
  }));

  /* ---------- pointer effects (desktop only) ---------- */
  if (finePointer && !reduce) {
    document.body.classList.add("has-pointer");
    const glow = $(".cursor-glow");
    let gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
    addEventListener("pointermove", e => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    (function loop() {
      gx += (tx - gx) * .12; gy += (ty - gy) * .12;
      if (glow) glow.style.transform = `translate3d(${gx}px,${gy}px,0)`;
      requestAnimationFrame(loop);
    })();

    // spotlight cards
    $$(".card").forEach(c => c.addEventListener("pointermove", e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", (e.clientX - r.left) + "px");
      c.style.setProperty("--my", (e.clientY - r.top) + "px");
    }));

    // icons drift toward the cursor while scaled up
    $$(".card").forEach(c => {
      const icon = $(".icon", c); if (!icon) return;
      c.addEventListener("pointermove", e => {
        const r = icon.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / 18, dy = (e.clientY - (r.top + r.height / 2)) / 18;
        icon.style.setProperty("--ix", Math.max(-6, Math.min(6, dx)) + "px");
        icon.style.setProperty("--iy", Math.max(-6, Math.min(6, dy)) + "px");
      });
      c.addEventListener("pointerleave", () => { icon.style.setProperty("--ix", "0px"); icon.style.setProperty("--iy", "0px"); });
    });

    // magnetic buttons & social icons
    $$(".btn, .socials a, .lang-btn").forEach(b => {
      b.addEventListener("pointermove", e => {
        const r = b.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * .22, y = (e.clientY - r.top - r.height / 2) * .3;
        b.style.transform = `translate(${x}px,${y}px)`;
      });
      b.addEventListener("pointerleave", () => b.style.transform = "");
    });

    // hero mark tilt
    const mark = $(".hero-mark .mark");
    if (mark) addEventListener("pointermove", e => {
      const x = (e.clientX / innerWidth - .5) * 22, y = (e.clientY / innerHeight - .5) * -18;
      mark.style.setProperty("--rx", x + "deg"); mark.style.setProperty("--ry", y + "deg");
    }, { passive: true });
  }

  /* ---------- dotted wave canvas (brand motif) ---------- */
  let lastTouchScroll = -1e9;
  addEventListener("scroll", () => { lastTouchScroll = performance.now(); }, { passive: true });
  $$("canvas[data-wave]").forEach(cv => {
    const ctx = cv.getContext("2d");
    let w, h, visible = false, t = 0, last = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, finePointer ? 2 : 1.5);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size(); addEventListener("resize", size);
    const step = finePointer ? 14 : 20, rows = finePointer ? 26 : 16;
    const draw = now => {
      if (!visible) return;
      requestAnimationFrame(draw);
      if (now - last < 33) return;                                   // ~30fps is plenty for a slow wave
      if (!finePointer && now - lastTouchScroll < 160) return;        // let the phone scroll first
      last = now;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.floor(w / step);
      for (let r = 0; r < rows; r++) {
        const depth = r / rows, sz = 1.6 + depth * .8;
        ctx.fillStyle = `rgb(${60 + depth * 40 | 0},${150 + depth * 40 | 0},255)`;
        const base = h * (.25 + depth * .8), amp = 22 + depth * 30, amp2 = 28 * (1 - depth * .5), al = .12 + depth * .55;
        for (let c = 0; c <= cols; c++) {
          const x = (c / cols) * w;
          const y = base - Math.sin(c * .045 + t + r * .22) * amp - Math.cos(c * .021 - t * .6) * amp2;
          ctx.globalAlpha = al * (.5 + .5 * Math.sin(c * .08 + t * 2 + r));
          ctx.fillRect(x, y, sz, sz);
        }
      }
      ctx.globalAlpha = 1;
      t += reduce ? 0 : .016;
    };
    new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(draw); }).observe(cv);
  });

  /* ---------- year ---------- */
  $$("[data-year]").forEach(el => el.textContent = new Date().getFullYear());
})();
