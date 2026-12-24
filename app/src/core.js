'use strict';
const $ = s => document.querySelector(s);
const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp2 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const smooth = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
const ease = t => (t = clamp(t, 0, 1), t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const signed = s => String(s).replace('-', '−');
const num = (v, d = 1) => signed(v.toFixed(d));

function median(a) {
  const s = a.slice().sort((p, q) => p - q), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// 0.00283 -> { m: '2.8', e: -3 }
function sci(v, d = 1) {
  if (!(v > 0)) return { m: '0', e: 0 };
  let e = Math.floor(Math.log10(v)), m = v / 10 ** e;
  if (+m.toFixed(d) >= 10) { m /= 10; e++; }
  return { m: m.toFixed(d), e };
}
function sciHTML(v, d = 1) {
  const { m, e } = sci(v, d);
  return e === 0 ? m : `${m} · 10<sup>${signed(e)}</sup>`;
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const rgba = (hex, a) => `rgba(${rgb(hex).map(v => Math.round(v * 255)).join(',')},${a})`;

// mulberry32: small, seedable, good enough for a demo
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
