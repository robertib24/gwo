// the 2D layer above the map: sizes, colours, type, wolves, flags, arrows

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ov = $('#ov'), ctx = ov.getContext('2d'), glCanvas = $('#gl');
let W = 1, H = 1, DPR = 1, U = 1; // U: size of the interface relative to a 1080p screen
let C = {};
let clock = 0;
const rem = () => 20 * U;
const SUN = { x: -.72, y: .69, tan: .5 }; // toward the sun, on the map, and the tangent of its elevation

function resize() {
  W = ov.clientWidth;
  H = ov.clientHeight;
  DPR = Math.min(2, devicePixelRatio || 1);
  U = parseFloat(getComputedStyle(document.documentElement).fontSize) / 20;
  for (const c of [glCanvas, ov]) if (c) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
function readTheme() {
  const css = getComputedStyle(document.documentElement), get = k => css.getPropertyValue('--' + k).trim();
  for (const k of ['paper', 'ink', 'ink2', 'line', 'snow', 'shade', 'deep', 'contour', 'print', 'cast', 'wolf', 'alpha', 'beta', 'delta', 'po', 'cell', 'lit']) C[k] = get(k);
  C.lineA = +get('line-alpha');
  C.lead = [C.alpha, C.beta, C.delta];
  C.night = document.documentElement.dataset.theme === 'dark';
  Sprites.build();
}

// ---------- type: *x* is mathematics, ^2^ is raised, _i_ is lowered ----------
function parse(s) {
  const runs = [];
  let math = false, shift = 0, t = '';
  const push = () => { if (t) runs.push({ t, math, shift }); t = ''; };
  for (const ch of s) {
    if (ch === '*') { push(); math = !math; }
    else if (ch === '^' || ch === '_') { push(); shift = shift ? 0 : ch === '^' ? -1 : 1; }
    else t += ch;
  }
  push();
  return runs;
}
const face = (size, weight, math) => `${math ? 'italic 400' : weight} ${size * (math ? 1.06 : 1)}px ${math ? '"STIX Two", serif' : '"National Park", sans-serif'}`;
function text(s, x, y, { size = 17, color = C.ink, align = 'left', weight = 400, halo = 0, alpha = 1, base = 'middle' } = {}) {
  const px = size * U, runs = parse(s);
  let w = 0;
  for (const r of runs) {
    r.font = face(r.shift ? px * .68 : px, weight, r.math);
    ctx.font = r.font;
    r.x = w;
    w += ctx.measureText(r.t).width;
  }
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.textAlign = 'left';
  ctx.textBaseline = base === 'middle' ? 'alphabetic' : base;
  ctx.lineJoin = 'round';
  const dy = base === 'middle' ? px * .345 : 0;
  for (const pass of halo ? [1, 0] : [0]) for (const r of runs) {
    ctx.font = r.font;
    const yy = y + dy + r.shift * px * (r.shift < 0 ? .38 : .2);
    if (pass) { ctx.strokeStyle = halo === true ? C.paper : halo; ctx.lineWidth = 5 * U; ctx.strokeText(r.t, x0 + r.x, yy); }
    else { ctx.fillStyle = color; ctx.fillText(r.t, x0 + r.x, yy); }
  }
  ctx.restore();
  return w;
}
function textWidth(s, size = 17, weight = 400) {
  return parse(s).reduce((w, r) => { ctx.font = face((r.shift ? .68 : 1) * size * U, weight, r.math); return w + ctx.measureText(r.t).width; }, 0);
}
// a height or distance written on a line of the map
const mapLabel = (s, x, y) => text(s, x, y, { size: 16, align: 'center', color: C.night ? C.ink : C.contour, halo: C.night ? C.shade : C.snow });
const power = e => `10^${signed(e)}^`;
const sciText = (v, d = 1) => { const { m, e } = sci(v, d); return e === 0 ? m : `${m} · ${power(e)}`; };

// ---------- wolves ----------
// side view facing right, feet on y = 0, y up; the third number marks a sharp corner
const BODY = [[64, 55, 1], [61, 61, 0], [52, 65, 0], [47, 70, 0], [45, 81, 1], [39, 74, 0], [36, 80, 1], [30, 71, 0], [22, 65, 0], [10, 60, 0], [-10, 57, 0], [-28, 57, 0], [-39, 54, 0], [-47, 47, 0], [-57, 36, 0], [-66, 20, 0], [-67, 7, 1], [-56, 15, 0], [-48, 28, 0], [-45, 30, 0], [-37, 31, 0], [-26, 37, 0], [-8, 32, 0], [8, 28, 0], [20, 28, 0], [30, 35, 0], [37, 46, 0], [47, 51, 0], [58, 51, 0]];
const WOLF = (() => {
  const p = new Path2D(), n = BODY.length, at = k => BODY[(k + n) % n], t = .17;
  p.moveTo(BODY[0][0], -BODY[0][1]);
  for (let k = 0; k < n; k++) {
    const a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
    const p1 = b[2] ? b : [b[0] + (c[0] - a[0]) * t, b[1] + (c[1] - a[1]) * t], p2 = c[2] ? c : [c[0] - (d[0] - b[0]) * t, c[1] - (d[1] - b[1]) * t];
    p.bezierCurveTo(p1[0], -p1[1], p2[0], -p2[1], c[0], -c[1]);
  }
  p.closePath();
  return p;
})();
function paintWolf(g, color, phase, gait) {
  g.fillStyle = g.strokeStyle = color;
  g.lineCap = g.lineJoin = 'round';
  const leg = (x, y, at, hind, rest) => {
    const swing = gait * Math.sin(TAU * (phase + at)) + rest, lift = gait * Math.max(0, Math.cos(TAU * (phase + at)));
    const a1 = swing * .55 + (hind ? .12 : -.02), a2 = a1 - (hind ? .3 : .1) - lift * .9;
    const kx = x + Math.sin(a1) * y * .5, ky = y - Math.cos(a1) * y * .5, fx = kx + Math.sin(a2) * y * .52, fy = Math.max(0, ky - Math.cos(a2) * y * .52);
    g.lineWidth = 9;
    g.beginPath(); g.moveTo(x, -y); g.lineTo(kx, -ky); g.stroke();
    g.lineWidth = 4.6;
    g.beginPath(); g.moveTo(kx, -ky); g.lineTo(fx, -fy - 2); g.lineTo(fx + 4.5, -fy - 1.6); g.stroke();
  };
  leg(21, 37, .5, 0, .06);
  leg(-37, 39, 0, 1, -.06);
  leg(15, 37, 0, 0, -.06);
  leg(-33, 39, .5, 1, .12);
  g.fill(WOLF);
}
const PHASES = 8;
const Sprites = {
  sets: new Map(),
  build() { this.sets.clear(); },
  get(color) {
    if (!this.sets.has(color)) {
      const make = (phase, gait) => {
        const c = document.createElement('canvas'), k = 1.5;
        c.width = 140 * k; c.height = 90 * k;
        const g = c.getContext('2d');
        g.setTransform(k, 0, 0, k, 70 * k, 88 * k);
        paintWolf(g, color, phase, gait);
        return c;
      };
      this.sets.set(color, { stand: make(0, 0), run: Array.from({ length: PHASES }, (_, p) => make(p / PHASES, 1)) });
    }
    return this.sets.get(color);
  },
};
// size: body length in pixels; shade: where the shadow of a pole of height 1 ends, on the screen
function wolf(x, y, size, { dir = 1, phase = 0, gait = 0, shade = null, color = C.wolf } = {}) {
  const k = size / 130, pose = s => gait > .15 ? s.run[Math.floor((phase % 1 + 1) % 1 * PHASES)] : s.stand;
  if (shade) {
    ctx.save();
    ctx.globalAlpha *= C.night ? .55 : .42;
    ctx.transform(k * dir, 0, -shade[0] * k, -shade[1] * k, x, y);
    ctx.drawImage(pose(Sprites.get(C.cast)), -70, -88, 140, 90);
    ctx.restore();
  }
  ctx.save();
  ctx.transform(k * dir, 0, 0, k, x, y);
  ctx.drawImage(pose(Sprites.get(color)), -70, -88, 140, 90);
  ctx.restore();
}

// a lone hiker, feet at (x, y), h pixels tall
function hiker(x, y, h, { dir = 1, phase = 0, gait = 0, color = C.po } = {}) {
  const k = h / 34, s = Math.sin(TAU * phase) * gait;
  ctx.save();
  ctx.transform(k * dir, 0, 0, k, x, y);
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  const path = (w, ...p) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
  path(3.4, 0, -14, 1.5 + 2.5 * s, -7, -2.2 + 5.5 * s, -1.5);
  path(3.4, 0, -14, 2.5 - 2.5 * s, -7, 2.4 - 5.5 * s, -1.5);
  path(6.4, 0, -22, .4, -14.5);
  path(4.6, -5.2, -22.5, -5, -16.5);
  path(2.6, .5, -22, 5, -18, 8.2, -19.5);
  path(1.5, 8.6, -23, 9.5 - 2 * s, -.6);
  ctx.beginPath(); ctx.arc(1.4, -29.6, 3.9, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------- flags for the three best places ----------
const FLAGS = [{ h: 78, side: 1 }, { h: 58, side: -1 }, { h: 38, side: 1 }];
// part: 'pole' or 'cloth' to draw only that, so that poles never cross the cloth of another flag
function flag(x, y, l, { k = 1, shade = null, alpha = 1, name = 'αβδ'[l], part = null } = {}) {
  const s = k * U, f = FLAGS[l], top = y - f.h * s, w = 35 * s * f.side, h = 24 * s, wave = reduced ? 0 : Math.sin(clock * 4 + l * 2) * 1.6 * s;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  if (shade && part !== 'cloth') {
    ctx.strokeStyle = C.cast;
    ctx.lineWidth = 2.4 * s;
    ctx.save();
    ctx.globalAlpha *= .4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + shade[0] * f.h * s, y + shade[1] * f.h * s); ctx.stroke();
    ctx.restore();
  }
  if (part !== 'cloth') {
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top - 1.5 * s); ctx.stroke();
  }
  if (part === 'pole') { ctx.restore(); return; }
  ctx.fillStyle = C.lead[l];
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x + w * .5, top + wave, x + w, top - wave * .4);
  ctx.lineTo(x + w * .86, top + h / 2);
  ctx.lineTo(x + w, top + h - wave * .4);
  ctx.quadraticCurveTo(x + w * .5, top + h + wave, x, top + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `italic 400 ${25 * s}px "STIX Two", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(name, x + w * .44, top + h * .72);
  ctx.restore();
}

// ---------- small marks ----------
function dot(x, y, r, fill, ring) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = Math.max(1.5, r * .32); ctx.stroke(); }
}
function cross(x, y, r, color = C.ink, width = 2.2) {
  ctx.save();
  ctx.lineCap = 'butt';
  for (const [c, w] of [[C.paper, width + 3], [color, width]]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w * U;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x - r, y + r); ctx.lineTo(x + r, y - r);
    ctx.stroke();
  }
  ctx.restore();
}
function line(points, color, width = 2, dash = null) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width * U;
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash.map(d => d * U));
  ctx.beginPath();
  points.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.stroke();
  ctx.restore();
}
function arrow(p, q, color, { width = 2.4, start = 0, stop = 0, head = 11 } = {}) {
  const len = dist(p, q) - (start + stop) * U;
  if (len < 3) return;
  const ux = (q[0] - p[0]) / dist(p, q), uy = (q[1] - p[1]) / dist(p, q), h = Math.min(head * U, len * .6);
  const a = [p[0] + ux * start * U, p[1] + uy * start * U], b = [q[0] - ux * stop * U, q[1] - uy * stop * U];
  line([a, [b[0] - ux * h * .8, b[1] - uy * h * .8]], color, width);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(b[0], b[1]);
  ctx.lineTo(b[0] - ux * h - uy * h * .42, b[1] - uy * h + ux * h * .42);
  ctx.lineTo(b[0] - ux * h + uy * h * .42, b[1] - uy * h - ux * h * .42);
  ctx.closePath();
  ctx.fill();
}
// a map scale: alternating black and white blocks
function scaleBar(x, y, width, blocks, label, { h = 7, align = 'left' } = {}) {
  const w = width / blocks, x0 = align === 'right' ? x - width : x;
  ctx.save();
  ctx.lineWidth = 1.4 * U;
  ctx.strokeStyle = C.ink;
  for (let k = 0; k < blocks; k++) {
    ctx.fillStyle = k % 2 ? C.paper : C.ink;
    ctx.fillRect(x0 + k * w, y, w, h * U);
    ctx.strokeRect(x0 + k * w, y, w, h * U);
  }
  ctx.restore();
  text(label, x0 + width / 2, y - 12 * U, { size: 16, align: 'center', halo: true });
}
