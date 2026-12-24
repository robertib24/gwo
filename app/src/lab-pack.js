// experiment 1: the pack on a 2-D test function

const steps = (step, top) => Array.from({ length: Math.floor(top / step) }, (_, k) => (k + 1) * step);
const LANDS = {
  rastrigin: { name: 'Rastrigin', half: 5.12, best: [0, 0], f: (x, y) => 20 + x * x - 10 * Math.cos(TAU * x) + y * y - 10 * Math.cos(TAU * y), levels: steps(10, 240), strong: () => false, top: 75 },
  ackley: { name: 'Ackley', half: 5, best: [0, 0], f: (x, y) => -20 * Math.exp(-.2 * Math.sqrt((x * x + y * y) / 2)) - Math.exp((Math.cos(TAU * x) + Math.cos(TAU * y)) / 2) + 20 + Math.E, levels: steps(1, 22), strong: v => v % 5 === 0, top: 14 },
  sphere: { name: 'Sphere', half: 5, best: [0, 0], f: (x, y) => x * x + y * y, levels: steps(2, 190), strong: v => v % 10 === 0, top: 50 },
  rosenbrock: { name: 'Rosenbrock', half: 2.5, best: [1, 1], f: (x, y) => 100 * (y - x * x) ** 2 + (x - 1) ** 2, z: v => Math.log10(1 + v), levels: [1, 3, 10, 30, 100, 300, 1000, 3000, 1e4, 3e4, 1e5], strong: v => Number.isInteger(Math.log10(v)), top: 1e4 },
};
const REACH_OUT = 1.9, LAND_N = 480; // the painted land reaches past the frame, so that it can slide while the optimum is dragged
function landGrid(L) {
  if (L.grid) return L.grid;
  const n = LAND_N, R = REACH_OUT * L.half, z = L.z || (v => v), Z = new Float64Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) Z[j * (n + 1) + i] = z(L.f(L.best[0] - R + 2 * R * i / n, L.best[1] - R + 2 * R * j / n));
  let s = 0;
  for (let k = 1; k < Z.length; k++) s += k % (n + 1) ? (Z[k] - Z[k - 1]) ** 2 : 0;
  return L.grid = { Z, lines: contours(Z, n, n, L.levels.map(z)), slope: .42 / Math.sqrt(s / Z.length), top: z(L.top) };
}
function landImage(L, s) {
  const key = [C.paper, s, DPR].join();
  if (L.key === key) return L.img;
  const g = landGrid(L), size = s * REACH_OUT, k = size / LAND_N, c = document.createElement('canvas'), q = (c.width = c.height = Math.round(size * DPR), c.getContext('2d'));
  q.scale(DPR, DPR);
  q.imageSmoothingQuality = 'high';
  q.drawImage(relief(g.Z, LAND_N, LAND_N, { slope: g.slope, tint: v => .3 + .7 * clamp(v / g.top, 0, 1) ** .7 }), -k / 2, -k / 2, size + k, size + k);
  strokeLines(q, g.lines, l => L.strong(L.levels[l]), 0, size, k);
  L.key = key;
  return L.img = c;
}

const PackBench = {
  title: 'Inside the pack',
  shape: .66,
  land: 'rastrigin', move: [0, 0], n: 20, iters: 60, useC: true, seed: 194,
  held: null, chosen: null, run: null, past: null,
  knobs() {
    return Knob.choice('land', 'Landscape', Object.entries(LANDS).map(([k, l]) => [k, l.name]), this.land)
      + Knob.scale('n', 'Wolves', 5, 40, 1, this.n) + Knob.scale('iters', 'Iterations', 20, 150, 5, this.iters)
      + Knob.tick('useC', 'Random <i>C</i>, as in the paper', this.useC)
      + Knob.acts([['again', 'New pack'], ['centre', 'Optimum to the origin']]);
  },
  table: () => `<table><thead><tr><th></th><th>this run</th><th>run before</th></tr></thead><tbody>
    ${[['far', '<i>α</i> to the optimum'], ['size', 'size of the pack'], ['at', 'optimum at'], ['c', '<i>C</i>']].map(([k, t]) => `<tr><th>${t}</th><td data-f="${k}"></td><td class="quiet" data-f="${k}-past"></td></tr>`).join('')}</tbody></table>`,
  enter() {
    words('Each wolf gets one suggestion from every leader and moves to the average of the three. Click a wolf to see its three suggestions.', 'Drag the optimum away from the origin and compare.');
    if (this.run) this.play(); else this.hunt();
  },
  get optimum() { const b = LANDS[this.land].best; return [b[0] + this.move[0], b[1] + this.move[1]]; },
  hunt(remember = true) {
    const { f, half } = LANDS[this.land], [mx, my] = this.move, o = this.optimum;
    if (remember) this.past = this.run;
    const frames = record({ cost: p => f(p[0] - mx, p[1] - my), lb: [-half, -half], ub: [half, half], n: this.n, iters: this.iters, seed: this.seed, useC: this.useC, keep: true });
    const far = frames.map(q => dist(q.lead[0], o)), size = frames.map(q => median(q.X.map(x => dist(x, q.lead[0]))));
    const log = a => a.map(v => Math.log10(Math.max(v, 1e-40)));
    this.run = { frames, far, size, logFar: log(far), logSize: log(size), at: o, c: this.useC ? 'random' : '1' };
    this.chosen = null;
    this.play();
  },
  play() { Timeline.set({ n: this.run.frames.length, rate: k => (k < 4 ? 1.5 : 6) }); },
  knob(key, value, done) {
    if (key === 'land') { this.land = value; this.move = [0, 0]; this.run = null; }
    else if (key === 'useC') this.useC = value;
    else this[key] = +value;
    if (done) this.hunt();
  },
  act(key) {
    if (key === 'centre') { const b = LANDS[this.land].best; this.move = [-b[0], -b[1]]; } else this.seed++;
    this.hunt();
  },
  layout() {
    const { wide } = free(), left = 2.8 * rem();
    if (wide) {
      const s = Math.min(H - 5.4 * rem(), W * .62), y = (H - s) / 2 - .3 * rem(), x = left + s + 5 * rem();
      this.box = { x: left, y, s };
      this.plot = { x, y: y + 1.6 * rem(), w: W - x - 2.4 * rem(), h: s - 6.6 * rem() };
    } else {
      const s = W - left - 1.4 * rem(), y = .5 * rem();
      this.box = { x: left, y, s };
      this.plot = { x: left + 1.4 * rem(), y: y + s + 4.4 * rem(), w: W - left - 2.8 * rem(), h: H - y - s - 6.4 * rem() };
    }
  },
  px(p) { const { x, y, s } = this.box, k = s / 2 / LANDS[this.land].half; return [x + s / 2 + p[0] * k, y + s / 2 - p[1] * k]; },
  // the wolf under the pointer: { w }, the optimum: 'optimum', or null
  under(x, y) {
    if (!this.box) return null;
    if (dist([x, y], this.px(this.optimum)) < 26 * U && Timeline.k < 2) return 'optimum';
    let best = null, d = 24 * U;
    this.at(Timeline.k).forEach((q, w) => { const e = dist([x, y], [q.x, q.y - 9 * U]); if (e < d) { d = e; best = { w }; } });
    return best || (dist([x, y], this.px(this.optimum)) < 26 * U ? 'optimum' : null);
  },
  press(x, y) { this.held = this.under(x, y) === 'optimum' ? 'optimum' : null; this.first = true; },
  drag(dx, dy, x, y) {
    if (this.held == null) return;
    const { half, best } = LANDS[this.land], b = this.box, k = b.s / 2 / half, lim = .9 * half;
    this.move = [clamp((x - b.x - b.s / 2) / k, -lim, lim) - best[0], clamp((b.y + b.s / 2 - y) / k, -lim, lim) - best[1]].map((v, d) => Math.round((v + best[d]) * 20) / 20 - best[d]);
    this.hunt(this.first);
    this.first = false;
    Timeline.pause(0);
  },
  drop() { if (this.held != null && !this.first) Timeline.play(); this.held = null; },
  click(x, y) {
    const hit = this.under(x, y);
    this.chosen = hit && hit.w != null ? hit.w : null;
    if (this.chosen != null) Timeline.pause(clamp(Math.round(Timeline.k), 1, Timeline.n - 1));
  },
  cursor() { const u = this.held ?? this.under(pointer.x, pointer.y); return u === 'optimum' ? 'grab' : u ? 'point' : ''; },
  // where the wolves are at iteration k
  at(k) {
    const f = this.run.frames, i = Math.floor(k), j = Math.min(i + 1, f.length - 1), u = smooth(k - i);
    return f[i].X.map((p, w) => {
      const a = this.px(p), b = this.px(f[j].X[w]), q = lerp2(a, b, u), d = dist(a, b);
      return { w, x: q[0], y: q[1], d, u, moving: i !== j && d > 4 * U && u > .02 && u < .98, dir: Math.abs(b[0] - a[0]) > 1 ? Math.sign(b[0] - a[0]) : w % 2 ? 1 : -1 };
    });
  },
  frame() {
    this.layout();
    const L = LANDS[this.land], { x, y, s } = this.box, k = Timeline.k, i = Math.floor(k), f = this.run.frames, j = Math.min(i + 1, f.length - 1), u = smooth(k - i), O = this.px(this.optimum), Z = this.px([0, 0]), big = REACH_OUT * s;
    if (Timeline.playing && k < Timeline.n - 1) this.chosen = null;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, s, s);
    ctx.clip();
    ctx.drawImage(landImage(L, s), O[0] - big / 2, O[1] - big / 2, big, big);
    line([[Z[0], y], [Z[0], y + s]], rgba(C.ink, .3), 1.2);
    line([[x, Z[1]], [x + s, Z[1]]], rgba(C.ink, .3), 1.2);
    if (dist(O, Z) > 30 * U) text('origin', Z[0] + 8 * U, Z[1] + 15 * U, { size: 17, halo: C.night ? C.shade : C.snow });
    const calm = this.chosen != null && i > 0;
    ctx.globalAlpha = calm ? .35 : 1;
    this.at(k).sort((a, b) => a.y - b.y).forEach(w => { if (!calm || w.w !== this.chosen) wolf(w.x, w.y, 32 * U, { dir: w.dir, phase: w.u * w.d / (36 * U) + w.w * .37, gait: w.moving ? 1 : 0, shade: [1.1, .95] }); });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.8 * U;
    ctx.beginPath(); ctx.arc(O[0], O[1], 12 * U, 0, TAU); ctx.stroke();
    dot(O[0], O[1], 2.6 * U, C.ink);
    if (calm) this.suggestions(f[i], f[i - 1]);
    else {
      const flags = [2, 1, 0].map(l => [...lerp2(this.px(f[i].lead[l]), this.px(f[j].lead[l]), u), l]);
      for (const part of ['pole', 'cloth']) for (const [fx, fy, l] of flags) flag(fx, fy, l, { part, k: .8 });
    }
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6 * U;
    ctx.strokeRect(x, y, s, s);
    text('optimum', clamp(O[0], x + 40 * U, x + s - 40 * U), clamp(O[1] + 27 * U, y + 16 * U, y + s - 14 * U), { size: 18, align: 'center', halo: true, alpha: calm ? 0 : 1 - smooth((k - 1) / 2) });
    const step = L.half > 3 ? 2 : 1;
    for (let v = -2 * step; v <= 2 * step; v += step) {
      const q = this.px([v, v]);
      line([[q[0], y + s], [q[0], y + s + 7 * U]], C.ink, 1.4);
      line([[x - 7 * U, q[1]], [x, q[1]]], C.ink, 1.4);
      text(signed(v), q[0], y + s + 20 * U, { size: 16, align: 'center', color: C.ink2 });
      text(signed(v), x - 11 * U, q[1], { size: 16, align: 'right', color: C.ink2 });
    }
    this.distances(k);
    this.numbers(i);
  },
  // how the chosen wolf got here: one suggestion per leader, then their average
  suggestions(now, before) {
    const w = this.chosen, G = now.told[w].map(p => this.px(p)), P = now.used.map(p => this.px(p)), from = this.px(before.X[w]), to = this.px(now.X[w]);
    line([...G, G[0]], C.ink, 1.4);
    G.forEach((g, l) => { arrow(P[l], g, C.lead[l], { width: 2.6, stop: 7 }); dot(g[0], g[1], 5.5 * U, C.paper, C.lead[l]); });
    for (const part of ['pole', 'cloth']) [2, 1, 0].forEach(l => flag(P[l][0], P[l][1], l, { part, k: .8 }));
    dot(from[0], from[1], 4 * U, C.ink);
    line([from, to], C.ink, 1.8, [7, 6]);
    G.forEach((g, l) => { const right = g[0] > P[l][0]; text(`*X*_${l + 1}_`, g[0] + (right ? 13 : -13) * U, g[1], { size: 21, align: right ? 'left' : 'right', halo: true }); });
    wolf(to[0], to[1], 48 * U, { dir: to[0] < from[0] ? -1 : 1, shade: [1.1, .95] });
  },
  distances(k) {
    const n = this.run.frames.length, lo = -4 * Math.ceil(n * .19 / 4), ticks = [];
    for (let v = 0; v >= lo; v -= 4) ticks.push(v);
    const series = [{ pts: this.run.logSize, color: C.wolf, name: 'size of the pack' }, { pts: this.run.logFar, color: C.alpha, name: '*α* to the optimum' }];
    if (this.past) series.unshift({ pts: this.past.logFar, color: C.ink2, width: 1.6, dash: [6, 5], whole: true });
    chart(this.plot, { title: 'Distance on the map, log scale', n, lo, hi: 1, ticks, fmt: v => (v ? power(v) : '1'), foot: 'iteration', every: n > 80 ? 50 : n > 30 ? 20 : 10, series, k, reading: i => (i <= k ? `*α* ${sciText(this.run.far[i])}, pack ${sciText(this.run.size[i])}` : '') });
    if (this.past) {
      const y = this.plot.y + this.plot.h + 48 * U, x = this.plot.x;
      line([[x, y], [x + 32 * U, y]], C.ink2, 1.6, [6, 5]);
      text('*α* in the run before', x + 42 * U, y, { size: 16, color: C.ink2 });
    }
  },
  numbers(i) {
    const put = (r, tail) => {
      const m = r && Math.min(i, r.far.length - 1);
      fact(`far${tail}`, r ? sciHTML(r.far[m]) : '');
      fact(`size${tail}`, r ? sciHTML(r.size[m]) : '');
      fact(`at${tail}`, r ? `(${num(r.at[0], 1)}, ${num(r.at[1], 1)})` : '');
      fact(`c${tail}`, r ? r.c : '');
    };
    put(this.run, '');
    put(this.past, '-past');
  },
};
