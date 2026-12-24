// scene 1: twenty wolves, sixty iterations, one landscape

const STRIDE = .55, WOLF_LEN = .5; // on the map: ground covered per gait cycle, body length
const pxPerUnit = w => H / 2 / Math.tan(cam.fov / 2) / w;
// screen offset of the shadow of a pole of height 1 px that stands at (x, y)
function shadeAt(x, y) {
  const h = .4 / SUN.tan, a = project(x, y), b = project(x - SUN.x * h, y - SUN.y * h), k = .4 * pxPerUnit(a[2]);
  return [(b[0] - a[0]) / k, (b[1] - a[1]) / k];
}
// wolves on the map at iteration k (fractional while they run)
function drawPack(run, k, { alpha = 1, size = 1, shadows = true } = {}) {
  const i = Math.min(Math.floor(k), run.length - 1), j = Math.min(i + 1, run.length - 1), u = smooth(k - i), A = run[i], B = run[j];
  const pack = A.X.map((p, w) => {
    const q = B.X[w], at = lerp2(p, q, u), [x, y, cw] = project(at[0], at[1]), d = dist(p, q);
    const ahead = project(q[0], q[1])[0] - project(p[0], p[1])[0];
    return { w, at, x, y, cw, d, moving: i !== j && d > .06 && u > .02 && u < .98, dir: Math.abs(ahead) > 1 ? Math.sign(ahead) : w % 2 ? 1 : -1 };
  }).sort((a, b) => b.cw - a.cw);
  const flags = [2, 1, 0].map(l => {
    const at = lerp2(A.lead[l], B.lead[l], u), [x, y, cw] = project(at[0], at[1]);
    return { l, at, x, y, cw };
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const w of pack) {
    if (!visible(w.at[0], w.at[1], .12)) continue;
    const s = clamp(WOLF_LEN * pxPerUnit(w.cw), 20 * U, 64 * U) * size;
    wolf(w.x, w.y, s, { dir: w.dir, phase: u * w.d / STRIDE + w.w * .37, gait: w.moving ? 1 : 0, shade: shadows ? shadeAt(...w.at) : null });
  }
  for (const part of ['pole', 'cloth']) for (const f of flags) flag(f.x, f.y, f.l, { part, k: clamp(pxPerUnit(f.cw) / 78 / U, .75, 1.3), shade: shadows ? shadeAt(...f.at) : null, alpha: visible(f.at[0], f.at[1], .5) ? 1 : .35 });
  ctx.restore();
}

const PACKS = 100;
const Hunt = {
  name: 'The hunt',
  title: 'The hunt',
  map: true,
  steps: [
    ['Twenty wolves search for the lowest point. Each one knows only the height where it stands. Flags mark the three best places found so far: <i>α</i>, <i>β</i> and <i>δ</i>.',
      'Drag to turn the map. Click a spot to drop the whole pack there.'],
    ['A hundred packs, each from its own random start. The lines follow <i>α</i>, the best place each pack had found.', ''],
  ],
  seed: 2,
  enter(step, from) {
    this.at = null;
    if (!this.packs) {
      this.packs = Array.from({ length: PACKS }, (_, s) => huntRun(s + 1).map(f => f.lead[0]));
      this.ends = LAND.bottoms.map(b => this.packs.filter(r => dist(r[r.length - 1], b) < .35).length);
    }
    this.start();
    this.step(step);
    const home = this.home();
    if (from == null) {
      moveCam({ ...home, az: -1.5, el: 1.1, dist: home.dist * 1.25 }, 0);
      moveCam(home, 3.4);
    } else moveCam(home, 2);
  },
  home() {
    return { az: -.5, el: .72, tx: 0, ty: .3, tz: 0, z: 1, frame: 1, grid: 0, ...frameIn(free(), 14.9, 11.9) };
  },
  resize() { moveCam(this.home(), 0); },
  start() {
    const c = this.at;
    this.run = huntRun(this.seed, c && (r => [0, 1].map(d => clamp(c[d] + .7 * (2 * r() - 1), -L, L))));
    Land.setTracks(this.run);
    Timeline.set({ n: this.run.length, rate: k => (k < 2 ? .9 : k < 6 ? 1.4 : k < 14 ? 3 : 7) });
    this.wait = 0;
  },
  step(s) {
    this.s = s;
    this.t = 0;
    Timeline.show(s === 0);
    if (s === 0) Timeline.play();
  },
  replay() { if (this.s === 0) { this.seed++; this.start(); } else this.t = 0; },
  drag(dx, dy) { tween.to = null; cam.az -= dx * .006; cam.el = clamp(cam.el + dy * .005, .22, 1.45); },
  wheel(dy) { tween.to = null; cam.dist = clamp(cam.dist * Math.exp(dy * .001), 9, 40); },
  click(x, y) {
    if (this.s !== 0) return;
    const p = pick(x, y);
    if (!p || Math.abs(p[0]) > L || Math.abs(p[1]) > L) return;
    this.at = p;
    this.seed++;
    this.start();
  },
  cursor: () => 'grab',
  tracks() { return this.s === 0 ? Timeline.k : -1; },
  frame(dt) {
    this.t += dt;
    if (this.s === 0) {
      if (Timeline.k >= this.run.length - 1 && Timeline.playing && (this.wait += dt) > 3) { this.seed++; this.start(); }
      if (Timeline.k < this.run.length - 1) this.wait = 0;
      this.lowest(1 - smooth((Timeline.k - .5) / 1.2));
      drawPack(this.run, Timeline.k, { alpha: Math.min(1, .15 + Timeline.k * 4) });
    } else this.drawPacks();
  },
  lowest(label) {
    const [x, y] = project(...LAND.prey);
    ctx.save();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6 * U;
    ctx.beginPath();
    ctx.ellipse(x, y, 11 * U, 11 * U * Math.max(.45, Math.sin(cam.el)), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    if (label > 0) text('lowest point', x, y + 27 * U, { size: 18, align: 'center', halo: true, alpha: label });
  },
  drawPacks() {
    const k = clamp(this.t * 14, 0, this.packs[0].length - 1), hidden = [];
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = C.alpha;
    ctx.lineWidth = 1.3 * U;
    for (const r of this.packs) {
      ctx.globalAlpha = .5;
      ctx.beginPath();
      let on = false;
      for (let i = 0; i < Math.ceil(k); i++) {
        const p = r[i], q = i + 1 <= k ? r[i + 1] : lerp2(r[i], r[i + 1], k - i), n = Math.max(1, Math.ceil(dist(p, q) / .25));
        for (let m = i ? 1 : 0; m <= n; m++) {
          const at = lerp2(p, q, m / n), [x, y] = project(at[0], at[1]);
          if (!visible(at[0], at[1])) { on = false; continue; }
          if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          on = true;
        }
      }
      ctx.stroke();
      const e = r[Math.floor(k)], [x, y] = project(e[0], e[1]);
      ctx.globalAlpha = 1;
      if (visible(e[0], e[1])) dot(x, y, 3.4 * U, C.alpha); else hidden.push(e);
    }
    ctx.restore();
    const done = smooth((this.t - this.packs[0].length / 14) / .5);
    if (done > 0) this.ends.forEach((n, v) => {
      if (!n) return;
      const [x, y] = project(...LAND.bottoms[v]);
      text(String(n), x, y - 38 * U, { size: 44, weight: 600, align: 'center', halo: true, alpha: done });
    });
  },
};
