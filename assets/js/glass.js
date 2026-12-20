/* LUMORA — WebGL light background + liquid glass (v2, performance build)
   - The background is one low-resolution canvas fixed behind the page, ~30fps.
   - Every [data-glass] element gets its OWN small canvas inside it, so the glass
     moves with the element natively and never lags behind it while scrolling.
   Shape params: el._glass = {r, c, s, a} or data-radius / data-chamfer / data-strength. */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const FS = `
precision mediump float;
uniform vec2 uScreen;     // viewport, css px
uniform vec2 uSize;       // this canvas, css px
uniform vec2 uOrigin;     // canvas top-left on screen, css px
uniform float uScale;     // device px per css px for this canvas
uniform float uZoom;      // element's CSS scale (transform), screen px per local px
uniform float uTime, uScroll, uIntensity, uMode;
uniform vec2 uMouse;
uniform vec4 uShape;      // radius, chamfer, strength, alpha

float hgt(vec2 u, float t){
  return sin(u.x*1.55 + u.y*2.1 + t*.13)*.55
       + sin(-u.x*2.35 + u.y*1.05 - t*.10 + 1.3)*.32
       + sin((u.x+u.y)*3.6 + t*.17 + 2.)*.13;
}
vec3 bg(vec2 p, float blur){
  float t = uTime;
  vec2 u = p / uScreen.y;
  u.y += uScroll * .18;
  float e = .006 + blur*.01;
  float h  = hgt(u, t);
  float hx = (hgt(u+vec2(e,0.), t) - h)/e;
  float hy = (hgt(u+vec2(0.,e), t) - h)/e;
  vec3 n = normalize(vec3(-hx*.22, -hy*.22, 1.));
  vec3 L = normalize(vec3(-.45, -.65, .62));
  float k = mix(38., 10., clamp(blur,0.,1.));
  float spec = pow(max(dot(reflect(-L, n), vec3(0.,0.,1.)), 0.), k);
  vec3 col = mix(vec3(.006,.009,.02), vec3(.018,.03,.06), h*.5+.5);
  col += vec3(.10,.42,1.) * spec * .55;
  col += vec3(.35,.8,1.) * spec*spec*spec * .35;
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    float yc = .38 + fi*.27 + .12*sin(u.x*(1.1+fi*.35) + t*(.12+fi*.04) + fi*2.1)
                         + .05*sin(u.x*3.1 - t*.2 + fi);
    float d = u.y - yc - uScroll*.05*(fi-1.);
    float w = .003 + fi*.0015 + blur*.02;
    float core = exp(-d*d/(w*w));
    float ww = w*14.+blur*.05;
    float halo = exp(-d*d/(ww*ww));
    float fade = .55 + .45*sin(u.x*1.7 + t*.25 + fi*1.7);
    col += (vec3(.25,.7,1.)*core*.55 + vec3(.05,.3,1.)*halo*.22) * fade;
  }
  vec2 q = p/uScreen - .5;
  col *= 1. - dot(q,q)*.9;
  return col * uIntensity;
}
float sdShape(vec2 p, vec2 b, float r, float c){
  r = min(r, min(b.x,b.y));
  vec2 q = abs(p) - b + r;
  float d = length(max(q,0.)) + min(max(q.x,q.y),0.) - r;
  if (c > .5 && p.x*p.y > 0.) {
    vec2 a = abs(p);
    d = max(d, (a.x + a.y - (b.x + b.y - c)) * .70710678);
  }
  return d;
}
void main(){
  vec2 local = vec2(gl_FragCoord.x, uSize.y*uScale - gl_FragCoord.y) / uScale;   // css px, y down
  vec2 p = uOrigin + local * uZoom;
  if (uMode < .5) { gl_FragColor = vec4(bg(p, 0.), 1.); return; }
  float px = 1. / uScale;
  vec2 b = uSize * .5;
  vec2 lp = local - b;
  float d = sdShape(lp, b - 1., uShape.x, uShape.y);
  if (d > px) { gl_FragColor = vec4(0.); return; }
  float g = 1.;
  vec2 grad = vec2(sdShape(lp+vec2(g,0.),b-1.,uShape.x,uShape.y) - sdShape(lp-vec2(g,0.),b-1.,uShape.x,uShape.y),
                   sdShape(lp+vec2(0.,g),b-1.,uShape.x,uShape.y) - sdShape(lp-vec2(0.,g),b-1.,uShape.x,uShape.y));
  vec2 n = normalize(grad + 1e-5);
  float bw = clamp(min(b.x,b.y)*.32, 6., 34.);
  float edge = 1. - clamp(-d / bw, 0., 1.);
  float bulge = edge*edge;
  vec2 disp = -n * bulge * bw * 1.5 * uShape.z - lp * .06 * uShape.z;
  vec3 rc;
  disp *= uZoom;
  rc.r = bg(p + disp*1.00, .55).r;
  rc.g = bg(p + disp*1.10, .55).g;
  rc.b = bg(p + disp*1.22, .55).b;
  vec3 gc = rc * 1.18 + vec3(.03,.06,.12);
  gc += vec3(.2,.6,1.) * edge*edge*edge*edge * .35;
  vec2 Ld = normalize(uMouse - p + 1e-3);
  float facing = max(dot(-n, Ld), 0.);
  float rim = smoothstep(2.2*px + .8, 0., abs(d + 1.2));
  gc += vec3(.75,.9,1.) * rim * (.25 + .75*facing*facing);
  gc += vec3(.6,.85,1.) * bulge * pow(facing, 6.) * .35;
  gc += smoothstep(b.y, -b.y*.2, lp.y) * .05;
  float m = smoothstep(px, -px, d) * uShape.w;
  gl_FragColor = vec4(gc * m, m);      // premultiplied
}`;
  const VS = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

  function makeGL(canvas, alpha) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha, premultipliedAlpha: true, depth: false, stencil: false,
                                           powerPreference: alpha ? "default" : "low-power" });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : (console.warn(gl.getShaderInfoLog(o)), null); };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ["uScreen","uSize","uOrigin","uScale","uZoom","uTime","uScroll","uIntensity","uMode","uMouse","uShape"].forEach(n => u[n] = gl.getUniformLocation(pr, n));
    return { gl, u };
  }

  /* ---------- background canvas ---------- */
  const bgc = document.createElement("canvas");
  bgc.className = "gl-bg"; bgc.setAttribute("aria-hidden", "true");
  document.body.prepend(bgc);
  const BG = makeGL(bgc, false);
  if (!BG) { root.classList.add("no-webgl"); bgc.remove(); return; }
  root.classList.add("has-webgl");
  const BG_SCALE = coarse ? .6 : .5;          // soft light → low resolution is invisible, and 4x cheaper

  /* Phones: draw the light ONCE, turn it into a still image on a fixed layer, and release WebGL.
     Safari then only scrolls plain layers — no live canvas — which keeps touch scrolling smooth.
     Glass on phones uses the frosted CSS version. */
  function goStill(intensity) {
    bgc.width = Math.round(innerWidth * .6); bgc.height = Math.round(innerHeight * .6);
    const { gl, u } = BG;
    gl.viewport(0, 0, bgc.width, bgc.height);
    gl.uniform2f(u.uScreen, innerWidth, innerHeight);
    gl.uniform2f(u.uSize, innerWidth, innerHeight);
    gl.uniform2f(u.uOrigin, 0, 0);
    gl.uniform1f(u.uScale, .6); gl.uniform1f(u.uZoom, 1);
    gl.uniform1f(u.uTime, 8); gl.uniform1f(u.uScroll, 0); gl.uniform1f(u.uMode, 0);
    gl.uniform1f(u.uIntensity, intensity);
    gl.uniform2f(u.uMouse, innerWidth * .7, innerHeight * .2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const still = document.createElement("div");
    still.className = "gl-still"; still.setAttribute("aria-hidden", "true");
    try { still.style.backgroundImage = `url(${bgc.toDataURL("image/jpeg", .9)})`; } catch (e) {}
    document.body.prepend(still);
    const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    bgc.remove();
    document.querySelectorAll(".glass-canvas").forEach(c => c.remove());
    root.classList.replace("has-webgl", "no-webgl");
    root.classList.add("glass-lite");
  }
  /* Phones: draw the light ONCE as a still image and release WebGL, so Safari only scrolls
     plain layers. Glass there is the frosted CSS version. */
  if (coarse) { goStill(parseFloat(document.body.dataset.glIntensity || "1") * .9); return; }

  function sizeBG() {
    bgc.width = Math.max(2, Math.round(innerWidth * BG_SCALE));
    bgc.height = Math.max(2, Math.round(innerHeight * BG_SCALE));
    BG.gl.viewport(0, 0, bgc.width, bgc.height);
  }
  sizeBG(); addEventListener("resize", sizeBG);

  /* ---------- per-element glass canvases ---------- */
  const glasses = [];
  function attach(el) {
    if (el._gl) return;
    const c = document.createElement("canvas");
    c.className = "glass-canvas"; c.setAttribute("aria-hidden", "true");
    el.prepend(c);
    const ctx = makeGL(c, true);
    if (!ctx) { c.remove(); el.classList.add("glass-fallback"); return; }
    el._gl = { c, ...ctx, w: 0, h: 0, last: "" };
    glasses.push(el);
  }
  document.querySelectorAll("[data-glass]").forEach(attach);

  let mx = innerWidth * .7, my = innerHeight * .2, tmx = mx, tmy = my;
  addEventListener("pointermove", e => { tmx = e.clientX; tmy = e.clientY; }, { passive: true });
  const baseIntensity = parseFloat(document.body.dataset.glIntensity || "1");
  const t0 = performance.now();
  let lastBG = 0, running = true, lastScroll = -1e9;
  addEventListener("scroll", () => { lastScroll = performance.now(); }, { passive: true });
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) requestAnimationFrame(frame); });

  function common(o, now, sy) {
    const { gl, u } = o;
    gl.uniform2f(u.uScreen, innerWidth, innerHeight);
    gl.uniform1f(u.uTime, reduce ? 8 : (now - t0) / 1000);
    gl.uniform1f(u.uScroll, sy);
    gl.uniform1f(u.uIntensity, baseIntensity * (1 - Math.min(1, sy / 1.3) * .38));
    gl.uniform2f(u.uMouse, mx, my);
  }

  // watchdog: if this computer can't hold ~45fps with live glass, switch to the still version
  let wdN = 0, wdSum = 0, wdLast = 0, stopped = false;
  function frame(now) {
    if (!running || stopped) return;
    if (wdLast && wdN < 120) {
      const dt = now - wdLast;
      if (dt < 250) { wdSum += dt; wdN++; }
      if (wdN === 120 && wdSum / wdN > 22) { stopped = true; goStill(baseIntensity * .9); return; }
    }
    wdLast = now;
    mx += (tmx - mx) * .1; my += (tmy - my) * .1;
    const sy = scrollY / innerHeight;
    // background & glass shading at ~30fps; on phones it pauses while the finger is scrolling,
    // so the GPU only has to composite the page (that is what makes Safari scrolling smooth)
    const tick = now - lastBG > 33 && !(coarse && now - lastScroll < 180);
    if (tick) {
      lastBG = now;
      const { gl, u } = BG;
      common(BG, now, sy);
      gl.uniform2f(u.uSize, innerWidth, innerHeight);
      gl.uniform2f(u.uOrigin, 0, 0);
      gl.uniform1f(u.uScale, BG_SCALE);
      gl.uniform1f(u.uZoom, 1);
      gl.uniform1f(u.uMode, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    for (const el of glasses) {
      const o = el._gl, g = el._glass || {};
      const a = g.a != null ? g.a : 1;
      const r = el.getBoundingClientRect();
      const vis = a > .01 && el.offsetWidth > 2 && r.bottom > 0 && r.top < innerHeight;
      if (vis !== o.vis) { o.vis = vis; o.c.style.visibility = vis ? "" : "hidden"; }
      if (!vis) continue;
      const w = el.offsetWidth, h = el.offsetHeight;          // layout size (ignores transforms)
      const S = dpr;
      if (w !== o.w || h !== o.h) {
        o.w = w; o.h = h;
        o.c.width = Math.max(2, Math.round(w * S)); o.c.height = Math.max(2, Math.round(h * S));
        o.gl.viewport(0, 0, o.c.width, o.c.height);
      }
      const rad = g.r != null ? g.r : +(el.dataset.radius || 24);
      const ch = g.c != null ? g.c : +(el.dataset.chamfer || 0);
      const st = g.s != null ? g.s : +(el.dataset.strength || 1);
      const key = `${w}|${h}|${rad.toFixed(1)}|${ch.toFixed(1)}|${a.toFixed(2)}|${(r.width / (w||1)).toFixed(3)}`;
      if (!tick && key === o.last) continue;              // nothing changed: skip
      o.last = key;
      const { gl, u } = o;
      common(o, now, sy);
      gl.uniform2f(u.uSize, w, h);
      gl.uniform2f(u.uOrigin, r.left, r.top);
      gl.uniform1f(u.uScale, S);
      gl.uniform1f(u.uZoom, w ? r.width / w : 1);
      gl.uniform1f(u.uMode, 1);
      gl.uniform4f(u.uShape, rad, ch, st, a);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
