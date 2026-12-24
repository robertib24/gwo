// the landscape of the hunt, drawn as a winter map: snow, a low sun from the north-west, blue contour lines

const L = 5, REACH = 14, HEIGHT = 2.3; // half-width of the search area, of the drawn land, and the relief height
const VALLEYS = [[2.3, -1.7, 1.5, 1.1], [-2.4, 1.9, 1, 1], [-1.6, -2.8, .7, .7], [1.2, 2.9, .6, .8], [-3.8, -.4, .45, .6], [3.6, 1.2, .5, .6]];
function terrain(x, y) {
  let z = .018 * (x * x + y * y);
  for (const [cx, cy, a, s] of VALLEYS) z -= a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));
  return z + .06 * (Math.sin(1.7 * x + .6 * y) + Math.sin(1.3 * y - .8 * x));
}
const terrainCost = p => terrain(p[0], p[1]);

function descend(at) {
  let z = terrain(...at);
  for (let s = .02; s > 1e-7; s /= 2) {
    for (let moved = true; moved;) {
      moved = false;
      for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) {
        const q = [at[0] + dx, at[1] + dy], zq = terrain(...q);
        if (zq < z) { z = zq; at = q; moved = true; }
      }
    }
  }
  return at;
}
const LAND = (() => {
  let lo = Infinity, hi = -Infinity, at = null;
  for (let j = 0; j <= 400; j++) for (let i = 0; i <= 400; i++) {
    const x = -L + i / 40, y = -L + j / 40, z = terrain(x, y);
    if (z < lo) { lo = z; at = [x, y]; }
    if (z > hi) hi = z;
  }
  at = descend(at);
  return { lo: terrain(...at), hi, prey: at, bottoms: VALLEYS.map(v => descend([v[0], v[1]])) };
})();
const huntRun = (seed, start) => record({ cost: terrainCost, lb: [-L, -L], ub: [L, L], n: 20, iters: 60, seed, start });

// inside the search area this is the function the wolves see; the mountains around it are scenery
function ridges(x, y) {
  let v = 0, a = 1, f = .42;
  for (let o = 0; o < 3; o++) {
    const w = Math.sin(f * x + 1.7 * Math.sin(f * .73 * y + o * 2.1)) * Math.cos(f * .9 * y - 1.3 * Math.sin(f * .61 * x + o));
    v += a * (1 - Math.sqrt(w * w + .012));
    a *= .42; f *= 1.9;
  }
  return v / 1.6;
}
function height(x, y) {
  const h = (terrain(x, y) - LAND.lo) / (LAND.hi - LAND.lo), m = Math.max(Math.abs(x), Math.abs(y));
  if (m <= L) return h;
  const t = smooth((m - L) / 5);
  return lerp(h, .62 + 1.15 * ridges(x, y), t);
}

// a grid of heights for everything that needs many of them: shadows, hidden wolves, clicks
const GRID = (() => {
  const n = 420, h = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) h[j * (n + 1) + i] = height(-REACH + 2 * REACH * i / n, -REACH + 2 * REACH * j / n);
  return { n, h };
})();
function ground(x, y) {
  const n = GRID.n, u = clamp((x + REACH) / (2 * REACH) * n, 0, n - 1e-6), v = clamp((y + REACH) / (2 * REACH) * n, 0, n - 1e-6);
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * (n + 1) + i, h = GRID.h;
  return (h[k] * (1 - fu) + h[k + 1] * fu) * (1 - fv) + (h[k + n + 1] * (1 - fu) + h[k + n + 2] * fu) * fv;
}

function sunlight(x, y) {
  const h0 = ground(x, y) * HEIGHT;
  let s = 1;
  for (let k = 1; k <= 40; k++) {
    const d = .03 * k * (1 + k * .06), rise = ground(x + SUN.x * d, y + SUN.y * d) * HEIGHT - h0 - d * SUN.tan;
    s = Math.min(s, 1 - rise / (.09 + .13 * d));
    if (s <= 0) return 0;
  }
  return smooth(s);
}

// ---------- camera ----------
const cam = { az: -.5, el: .6, dist: 20, tx: 0, ty: .4, tz: 0, fov: .5, z: 1, frame: 1, grid: 0, ox: 0, oy: 0 };
const tween = { from: null, to: null, t: 0, dur: 1 };
let MVP = new Float32Array(16), EYE = [0, 0, 0], BASIS = null;
function moveCam(to, dur) {
  if ('az' in to) to = { ...to, az: cam.az + Math.atan2(Math.sin(to.az - cam.az), Math.cos(to.az - cam.az)) };
  if (dur <= 0 || reduced) { Object.assign(cam, to); tween.to = null; return; }
  Object.assign(tween, { from: { ...cam }, to, t: 0, dur });
}
function updateCam(dt) {
  if (tween.to) {
    tween.t += dt;
    const u = ease(tween.t / tween.dur);
    for (const k in tween.to) cam[k] = lerp(tween.from[k], tween.to[k], u);
    if (tween.t >= tween.dur) tween.to = null;
  }
  const ce = Math.cos(cam.el), se = Math.sin(cam.el), ca = Math.cos(cam.az), sa = Math.sin(cam.az);
  EYE = [cam.tx + cam.dist * ce * sa, cam.ty + cam.dist * se, cam.tz + cam.dist * ce * ca];
  const f = [-ce * sa, -se, -ce * ca], r = [ca, 0, -sa], u = [-sa * se, ce, -ca * se];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, EYE), -dot(u, EYE), dot(f, EYE), 1];
  const k = 1 / Math.tan(cam.fov / 2), near = .5, far = 200, nf = 1 / (near - far);
  const sx = cam.ox, sy = cam.oy;
  const p = [k * H / W, 0, 0, 0, 0, k, 0, 0, -sx, -sy, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  MVP = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let m = 0; m < 4; m++) MVP[j * 4 + i] += p[m * 4 + i] * view[j * 4 + m];
  BASIS = { f, r, u, k, sx, sy };
}
// camera distance and offset that fit across x down map units into a rectangle of the screen
function frameIn(r, across, down = across) {
  return { dist: H / 2 / Math.tan(cam.fov / 2) * Math.max(across / r.w, down / r.h), ox: (r.x + r.w / 2) / W * 2 - 1, oy: 1 - (r.y + r.h / 2) / H * 2 };
}

function projectAt(x, up, y) {
  const m = MVP, z = -y, w = m[3] * x + m[7] * up + m[11] * z + m[15];
  return [((m[0] * x + m[4] * up + m[8] * z + m[12]) / w + 1) / 2 * W, (1 - (m[1] * x + m[5] * up + m[9] * z + m[13]) / w) / 2 * H, w];
}
const project = (x, y, lift = 0) => Land.ok ? projectAt(x, (cam.z ? height(x, y) * HEIGHT * cam.z : 0) + lift, y) : Flat.project(x, y);
function visible(x, y, lift = .1) {
  if (!Land.ok || cam.z < .05) return true;
  const P = [x, ground(x, y) * HEIGHT * cam.z + lift, -y];
  for (let k = 8; k < 40; k++) {
    const t = k / 41, qx = lerp(EYE[0], P[0], t), qz = lerp(EYE[2], P[2], t);
    if (Math.abs(qx) < REACH && Math.abs(qz) < REACH && ground(qx, -qz) * HEIGHT * cam.z > lerp(EYE[1], P[1], t) + .03) return false;
  }
  return true;
}
// the point of the map under a pixel, or null
function pick(px, py) {
  if (!Land.ok) return Flat.pick(px, py);
  const { f, r, u, k, sx, sy } = BASIS, a = (px / W * 2 - 1 - sx) * W / H / k, b = (1 - py / H * 2 - sy) / k;
  const d = [0, 1, 2].map(i => f[i] + r[i] * a + u[i] * b), below = t => {
    const x = EYE[0] + d[0] * t, z = EYE[2] + d[2] * t;
    return EYE[1] + d[1] * t < ground(x, -z) * HEIGHT * cam.z;
  };
  let t = 1;
  while (t < 90 && !below(t)) t += .12;
  if (t >= 90) return null;
  let lo = t - .12, hi = t;
  for (let n = 0; n < 18; n++) { const m = (lo + hi) / 2; if (below(m)) hi = m; else lo = m; }
  return [EYE[0] + d[0] * hi, -(EYE[2] + d[2] * hi)];
}

// ---------- WebGL ----------
const LAND_VS = `#version 300 es
in vec2 aP; in vec4 aS; // aS: height, normal.x, normal.z, sunlight
uniform mat4 uM; uniform float uHeight, uZ;
out vec2 vP; out float vH, vSun; out vec3 vN;
void main() {
  vP = aP; vH = aS.x; vN = vec3(aS.y, sqrt(max(0., 1. - aS.y * aS.y - aS.z * aS.z)), aS.z); vSun = aS.w;
  gl_Position = uM * vec4(aP.x, aS.x * uHeight * uZ, -aP.y, 1.);
}`;
const LAND_FS = `#version 300 es
precision highp float;
in vec2 vP; in float vH, vSun; in vec3 vN;
uniform vec3 uSnow, uShade, uDeep, uLine, uInk, uPaper, uLight;
uniform float uLineA, uFrame, uGrid, uPx, uNear, uFar;
out vec4 o;
float band(float k, float px) {
  float w = fwidth(k), d = abs(fract(k + .5) - .5);
  return 1. - smoothstep(px * .5 * w, (px * .5 + 1.) * w, d);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 n = normalize(vN);
  float lam = clamp(dot(n, uLight), 0., 1.), sun = lam * vSun;
  vec3 c = mix(uShade, uSnow, smoothstep(.02, .44, sun));
  c = mix(c, uDeep, (1. - smoothstep(0., .5, sun)) * (1. - smoothstep(.0, .55, vH)) * .75);
  c += (hash(floor(gl_FragCoord.xy / uPx)) - .5) * .014;
  float edge = max(abs(vP.x), abs(vP.y)), inside = 1. - step(5., edge);
  float k = vH * 20., major = mod(floor(k + .5), 5.) == 0. ? 1. : 0.;
  float lines = band(k, (major > .5 ? 1.7 : .7) * uPx) * uLineA * mix(.55, 1., major) * smoothstep(.1, .4, k);
  c = mix(c, uLine, lines * mix(.4, 1., inside));
  c = mix(c, uInk, max(band(vP.x, .6 * uPx), band(vP.y, .6 * uPx)) * uGrid * inside);
  vec2 q = abs(abs(vP) - 5.) / fwidth(vP);
  float frame = min(vP.y > -5.02 && vP.y < 5.02 ? q.x : 1e3, vP.x > -5.02 && vP.x < 5.02 ? q.y : 1e3);
  c = mix(c, uInk, (1. - smoothstep(.6 * uPx, 1.4 * uPx, frame)) * uFrame);
  o = vec4(mix(c, uPaper, smoothstep(uNear, uFar, length(max(abs(vP) - 4., 0.)))), 1.);
}`;
// footprints: small points, fresh ones darker
const TRACK_VS = `#version 300 es
in vec4 aT; // x, y, height, iteration at which the paw touched the snow
uniform mat4 uM; uniform float uHeight, uZ, uK, uScale, uFade;
out float vA;
void main() {
  gl_Position = uM * vec4(aT.x, aT.z * uHeight * uZ + .02, -aT.y, 1.);
  gl_Position.z -= .0006 * gl_Position.w;
  float age = uK - aT.w;
  vA = age < 0. ? 0. : (.16 + .74 * exp(-age / 3.)) * uFade;
  gl_PointSize = vA > 0. ? max(1.6, uScale / gl_Position.w) : 0.;
}`;
const TRACK_FS = `#version 300 es
precision mediump float;
in float vA; uniform vec3 uPrint; out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5);
  o = vec4(uPrint, vA * (1. - smoothstep(.36, .5, d)));
}`;

const Land = {
  ok: false,
  init(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) return;
    this.land = this.program(LAND_VS, LAND_FS);
    this.tracks = this.program(TRACK_VS, TRACK_FS);
    if (!this.land || !this.tracks) return;
    this.build();
    this.trackVao = gl.createVertexArray();
    this.trackBuf = gl.createBuffer();
    this.trackCount = 0;
    this.ok = true;
  },
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {};
    for (let k = 0; k < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k++) {
      const { name } = gl.getActiveUniform(p, k);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  },
  attribute(prog, name, size, data) {
    const gl = this.gl, at = gl.getAttribLocation(prog.p, name);
    if (data) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  },
  build() {
    // 200 cells across the search area, coarser ones outside
    const gl = this.gl, axis = [];
    for (let k = -72; k <= 272; k++) axis.push(k < 0 ? -L + k * .125 : k > 200 ? L + (k - 200) * .125 : -L + k * .05);
    const n = axis.length, P = new Float32Array(n * n * 2), S = new Float32Array(n * n * 4), I = new Uint32Array((n - 1) * (n - 1) * 6), e = .01;
    axis.forEach((y, j) => axis.forEach((x, i) => {
      const k = j * n + i, nx = -HEIGHT * (height(x + e, y) - height(x - e, y)) / (2 * e), nz = HEIGHT * (height(x, y + e) - height(x, y - e)) / (2 * e), m = Math.hypot(nx, 1, nz);
      P.set([x, y], 2 * k);
      S.set([height(x, y), nx / m, nz / m, sunlight(x, y)], 4 * k);
    }));
    let c = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      I.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], c);
      c += 6;
    }
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.attribute(this.land, 'aP', 2, P);
    this.attribute(this.land, 'aS', 4, S);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    this.count = c;
  },
  // footprints of a whole run, laid down between one iteration and the next
  setTracks(run) {
    if (!this.ok) return;
    const T = [];
    for (let k = 0; k + 1 < run.length; k++) run[k].X.forEach((p, w) => {
      const q = run[k + 1].X[w], d = dist(p, q), n = Math.min(90, Math.floor(d / .1));
      if (!n) return;
      const ox = -(q[1] - p[1]) / d * .028, oy = (q[0] - p[0]) / d * .028;
      for (let s = 0; s < n; s++) {
        const f = (s + .5) / n, side = s % 2 ? 1 : -1, x = lerp(p[0], q[0], f) + side * ox, y = lerp(p[1], q[1], f) + side * oy;
        T.push(x, y, height(x, y), k + f);
      }
    });
    const gl = this.gl;
    gl.bindVertexArray(this.trackVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trackBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(T), gl.DYNAMIC_DRAW);
    this.attribute(this.tracks, 'aT', 4);
    this.trackCount = T.length / 4;
  },
  draw(k = -1, fade = 1) {
    const gl = this.gl, paper = rgb(C.paper);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(...paper, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const { p, u } = this.land, ce = Math.cos(Math.atan(SUN.tan)), light = [SUN.x * ce, Math.sin(Math.atan(SUN.tan)), -SUN.y * ce];
    gl.useProgram(p);
    gl.bindVertexArray(this.vao);
    gl.uniformMatrix4fv(u.uM, false, MVP);
    gl.uniform1f(u.uHeight, HEIGHT);
    gl.uniform1f(u.uZ, cam.z);
    for (const [name, key] of [['uSnow', 'snow'], ['uShade', 'shade'], ['uDeep', 'deep'], ['uLine', 'contour'], ['uInk', 'ink'], ['uPaper', 'paper']]) gl.uniform3fv(u[name], rgb(C[key]));
    gl.uniform3fv(u.uLight, light);
    gl.uniform1f(u.uLineA, C.lineA);
    gl.uniform1f(u.uFrame, cam.frame * .7);
    gl.uniform1f(u.uGrid, cam.grid);
    gl.uniform1f(u.uPx, DPR * Math.max(1, U));
    gl.uniform1f(u.uNear, 1.2);
    gl.uniform1f(u.uFar, lerp(4.2, 8.5, cam.z));
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    if (k < 0 || !this.trackCount) return;
    const t = this.tracks;
    gl.useProgram(t.p);
    gl.bindVertexArray(this.trackVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniformMatrix4fv(t.u.uM, false, MVP);
    gl.uniform1f(t.u.uHeight, HEIGHT);
    gl.uniform1f(t.u.uZ, cam.z);
    gl.uniform1f(t.u.uK, k);
    gl.uniform1f(t.u.uFade, fade);
    gl.uniform1f(t.u.uScale, H * DPR / Math.tan(cam.fov / 2) * .019);
    gl.uniform3fv(t.u.uPrint, rgb(C.print));
    gl.drawArrays(gl.POINTS, 0, this.trackCount);
    gl.depthMask(true);
  },
};

// without WebGL: the same map, seen from above and painted once per theme
const Flat = {
  img: null, key: '',
  get scale() { return H / 2 / Math.tan(cam.fov / 2) / cam.dist; },
  project(x, y) { return [(cam.ox + 1) / 2 * W + x * this.scale, (1 - cam.oy) / 2 * H - y * this.scale, cam.dist]; },
  pick(px, py) { return [(px - (cam.ox + 1) / 2 * W) / this.scale, ((1 - cam.oy) / 2 * H - py) / this.scale]; },
  draw() {
    if (this.key !== C.paper) this.build();
    const r = 8 * this.scale, [cx, cy] = this.project(0, 0);
    ctx.drawImage(this.img, cx - r, cy - r, 2 * r, 2 * r);
    const a = this.project(-L, L), b = this.project(L, -L);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  },
  build() {
    const n = 640, c = document.createElement('canvas'), R = 8, at = k => -R + 2 * R * k / n;
    c.width = c.height = n;
    const g = c.getContext('2d'), img = g.createImageData(n, n), [snow, shade, line, paper] = ['snow', 'shade', 'contour', 'paper'].map(k => rgb(C[k]));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = at(i), y = -at(j), h = ground(x, y), hx = ground(at(i + 1), y), hy = ground(x, -at(j + 1));
      const lit = smooth((sunlight(x, y) * clamp(.45 + ((h - hx) * SUN.x * -1 + (h - hy) * SUN.y) * -26, 0, 1)) / .5);
      const mark = Math.floor(h * 20) !== Math.floor(hx * 20) || Math.floor(h * 20) !== Math.floor(hy * 20);
      const fade = smooth((Math.hypot(Math.max(Math.abs(x) - 4, 0), Math.max(Math.abs(y) - 4, 0)) - 1.2) / 2.6);
      for (let k = 0; k < 3; k++) img.data[(j * n + i) * 4 + k] = 255 * lerp(lerp(lerp(shade[k], snow[k], lit), line[k], mark ? .4 : 0), paper[k], fade);
      img.data[(j * n + i) * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.img = c;
    this.key = C.paper;
  },
};
