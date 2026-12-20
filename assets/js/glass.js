/* LUMORA — WebGL light background + liquid glass
   One fixed canvas draws the flowing light background and refracts it through
   "liquid glass" shapes that follow DOM elements marked [data-glass].
   Shape params live on el._glass = {r: radius px, c: chamfer px, s: strength, a: alpha}
   (or data-radius / data-chamfer / data-strength attributes). */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const canvas = document.createElement("canvas");
  canvas.className = "gl-bg";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "high-performance" })
          || canvas.getContext("experimental-webgl");
  if (!gl) { root.classList.add("no-webgl"); canvas.remove(); return; }
  root.classList.add("has-webgl");

  const MAX = 6;
  const vs = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const fs = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uScroll, uIntensity, uR;
uniform vec2 uMouse;
uniform vec4 uRect[${MAX}];   // cx, cy, hw, hh (device px, y down)
uniform vec4 uShape[${MAX}];  // radius, chamfer, strength, alpha
uniform int uCount;

// ---------- background: dark satin folds + light streams ----------
float hgt(vec2 u, float t){
  return sin(u.x*1.55 + u.y*2.1 + t*.13)*.55
       + sin(-u.x*2.35 + u.y*1.05 - t*.10 + 1.3)*.32
       + sin((u.x+u.y)*3.6 + t*.17 + 2.)*.13;
}
vec3 bg(vec2 p, float blur){
  float t = uTime;
  vec2 u = p / uRes.y;
  u.y += uScroll * .18;
  float e = .004 + blur*.01;
  float h  = hgt(u, t);
  float hx = (hgt(u+vec2(e,0.), t) - h)/e;
  float hy = (hgt(u+vec2(0.,e), t) - h)/e;
  vec3 n = normalize(vec3(-hx*.22, -hy*.22, 1.));
  vec3 L = normalize(vec3(-.45, -.65, .62));
  float k = mix(38., 10., clamp(blur,0.,1.));
  float spec = pow(max(dot(reflect(-L, n), vec3(0.,0.,1.)), 0.), k);
  vec3 col = mix(vec3(.006,.009,.02), vec3(.018,.03,.06), h*.5+.5);
  col += vec3(.10,.42,1.) * spec * .55;
  col += vec3(.35,.8,1.) * pow(spec, 3.) * .35;
  // light streams
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    float yc = .38 + fi*.27 + .12*sin(u.x*(1.1+fi*.35) + t*(.12+fi*.04) + fi*2.1)
                         + .05*sin(u.x*3.1 - t*.2 + fi);
    float d = u.y - yc - uScroll*.05*(fi-1.);
    float w = .0025 + fi*.0015 + blur*.02;
    float core = exp(-d*d/(w*w));
    float halo = exp(-d*d/((w*14.+blur*.05)*(w*14.+blur*.05)));
    float fade = .55 + .45*sin(u.x*1.7 + t*.25 + fi*1.7);
    col += (vec3(.25,.7,1.)*core*.55 + vec3(.05,.3,1.)*halo*.22) * fade;
  }
  // vignette
  vec2 q = p/uRes - .5;
  col *= 1. - dot(q,q)*.9;
  return col * uIntensity;
}

float sdShape(vec2 p, vec2 b, float r, float c){
  r = min(r, min(b.x,b.y));
  vec2 q = abs(p) - b + r;
  float d = length(max(q,0.)) + min(max(q.x,q.y),0.) - r;
  if (c > .5 && p.x*p.y > 0.) {            // chamfer top-left & bottom-right corners
    vec2 a = abs(p);
    d = max(d, (a.x + a.y - (b.x + b.y - c)) * .70710678);
  }
  return d;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 col = bg(p, 0.);
  for (int i = 0; i < ${MAX}; i++){
    if (i >= uCount) break;
    vec4 R = uRect[i]; vec4 S = uShape[i];
    vec2 lp = p - R.xy;
    vec2 b = R.zw;
    vec2 far = abs(lp) - b;
    if (far.x > 40.*uR || far.y > 40.*uR) continue;
    float d = sdShape(lp, b, S.x, S.y);
    // soft drop shadow
    float sh = exp(-max(sdShape(lp - vec2(0., 14.*uR), b, S.x, S.y), 0.)/(26.*uR)) * .55 * S.w;
    col *= 1. - sh * step(0., d) * .7;
    if (d > 2.*uR) continue;
    float g = 1.5*uR;
    vec2 grad = vec2(sdShape(lp+vec2(g,0.),b,S.x,S.y) - sdShape(lp-vec2(g,0.),b,S.x,S.y),
                     sdShape(lp+vec2(0.,g),b,S.x,S.y) - sdShape(lp-vec2(0.,g),b,S.x,S.y));
    vec2 n = normalize(grad + 1e-5);
    float bw = clamp(min(b.x,b.y)*.32, 6.*uR, 34.*uR);
    float t = clamp(-d / bw, 0., 1.);
    float edge = 1. - t;
    float bulge = edge*edge;
    vec2 disp = -n * bulge * bw * 1.5 * S.z - lp * .06 * S.z;
    float frost = .55;
    vec3 rc;
    rc.r = bg(p + disp*1.00, frost).r;
    rc.g = bg(p + disp*1.10, frost).g;
    rc.b = bg(p + disp*1.22, frost).b;
    vec3 gc = rc * 1.18 + vec3(.03,.06,.12);           // lift + cool tint
    // inner edge glow
    gc += vec3(.2,.6,1.) * pow(edge, 4.) * .35;
    // specular rim lit from the pointer
    vec2 Ld = normalize(uMouse - (p));
    float facing = max(dot(-n, Ld), 0.);
    float rim = smoothstep(2.2*uR, 0., abs(d + 1.2*uR));
    gc += vec3(.75,.9,1.) * rim * (.25 + .75*pow(facing, 2.));
    gc += vec3(.6,.85,1.) * bulge * pow(facing, 6.) * .35;
    // top sheen
    float sheen = smoothstep(b.y, -b.y*.2, lp.y) * .05;
    gc += sheen;
    float m = smoothstep(1.*uR, -1.*uR, d) * S.w;
    col = mix(col, gc, m);
  }
  // dither to avoid banding
  col += (fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

  function sh(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
  const prog = gl.createProgram();
  if (!v || !f) { root.classList.replace("has-webgl", "no-webgl"); canvas.remove(); return; }
  gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.replace("has-webgl", "no-webgl"); canvas.remove(); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const uRes = U("uRes"), uTime = U("uTime"), uScroll = U("uScroll"), uInt = U("uIntensity"), uR = U("uR"),
        uMouse = U("uMouse"), uRect = U("uRect"), uShape = U("uShape"), uCount = U("uCount");

  let R = 1, W = 0, H = 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    R = coarse ? Math.min(dpr * .5, 1) : Math.min(Math.max(dpr * .75, .75), 1.25);
    W = Math.round(innerWidth * R); H = Math.round(innerHeight * R);
    canvas.width = W; canvas.height = H;
    gl.viewport(0, 0, W, H);
  }
  resize(); addEventListener("resize", resize);

  let mx = innerWidth * .7, my = innerHeight * .2, tmx = mx, tmy = my;
  addEventListener("pointermove", e => { tmx = e.clientX; tmy = e.clientY; }, { passive: true });

  const rects = new Float32Array(MAX * 4), shapes = new Float32Array(MAX * 4);
  const baseIntensity = parseFloat(document.body.dataset.glIntensity || "1");
  let last = 0, t0 = performance.now(), visible = true;
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) requestAnimationFrame(frame); });

  function frame(now) {
    if (!visible) return;
    if (coarse && now - last < 31) { requestAnimationFrame(frame); return; }   // ~30fps on phones
    last = now;
    mx += (tmx - mx) * .08; my += (tmy - my) * .08;
    let n = 0;
    const els = document.querySelectorAll("[data-glass]");
    for (const el of els) {
      if (n >= MAX) break;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.bottom < -60 || r.top > innerHeight + 60) continue;
      const g = el._glass || {};
      const a = g.a != null ? g.a : 1;
      if (a <= .01) continue;
      rects.set([(r.left + r.width / 2) * R, (r.top + r.height / 2) * R, r.width / 2 * R, r.height / 2 * R], n * 4);
      shapes.set([(g.r != null ? g.r : +(el.dataset.radius || 24)) * R,
                  (g.c != null ? g.c : +(el.dataset.chamfer || 0)) * R,
                  g.s != null ? g.s : +(el.dataset.strength || 1), a], n * 4);
      n++;
    }
    const sy = scrollY / innerHeight;
    const k = Math.min(1, sy / 1.3);
    gl.uniform2f(uRes, W, H);
    gl.uniform1f(uTime, reduce ? 8 : (now - t0) / 1000);
    gl.uniform1f(uScroll, sy);
    gl.uniform1f(uInt, baseIntensity * (1 - k * .38));
    gl.uniform1f(uR, R);
    gl.uniform2f(uMouse, mx * R, my * R);
    gl.uniform4fv(uRect, rects); gl.uniform4fv(uShape, shapes);
    gl.uniform1i(uCount, n);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
