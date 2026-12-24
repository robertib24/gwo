// experiment 2: the shade on one string of the panel has just changed; who finds the new best point?

const TRIALS = 100;
const PanelBench = {
  title: 'Shaded panel',
  shape: .95,
  columns: '--names: 6.4rem; --values: 6rem',
  shade: 40, sun: 1000, seed: 21, held: null, run: null,
  knobs() {
    return Knob.scale('shade', 'Shade on B', 0, 90, 5, this.shade, ' %') + Knob.scale('sun', 'Sunlight', 300, 1000, 50, this.sun, ' W/m²') + Knob.acts([['again', 'Track again']]);
  },
  table: () => `<table><thead><tr><th></th><th>best point</th><th>of the peak</th><th>energy</th></tr></thead><tbody>
    <tr><th><span class="key" style="color:var(--wolf)"></span>GWO, wolves</th><td data-f="gp"></td><td data-f="gs"></td><td data-f="ge"></td></tr>
    <tr><th><span class="key" style="color:var(--po)"></span>P&amp;O, hiker</th><td data-f="pp"></td><td data-f="ps"></td><td data-f="pe"></td></tr></tbody></table>
    <p>The curve without shade comes from the Simulink run. The shade is a fitted model: two strings of 18 cells, each with a bypass diode.</p>`,
  enter() {
    if (!this.run) { this.light(75); this.stand = this.peak.d; this.light(this.shade); this.why = 'The shade on string B has just gone from 75 % to 40 %, so the best point has moved.'; this.track(); } else this.play();
    this.tell();
  },
  tell() { words(`${this.why} The hiker (P&amp;O) starts from where it stood and only walks uphill. The wolves (GWO) search the whole range.`, 'Both get 100 measurements, one every 35 ms.'); },
  light(shade) {
    this.G = [this.sun, this.sun * (1 - shade / 100)];
    this.curve = powerCurve(...this.G);
    this.peak = highest(this.curve);
    this.lower = this.curve.map((p, k) => ({ d: DGRID[k], p })).filter((q, k, a) => k && k < a.length - 1 && q.p > a[k - 1].p && q.p >= a[k + 1].p && this.peak.p - q.p > 1);
  },
  track() {
    const measure = d => powerAt(this.curve, d), hiker = new PerturbObserve(this.stand - .02), po = Array.from({ length: TRIALS }, () => hiker.tick(measure));
    const frames = record({ cost: x => -measure(x[0]), lb: [D_MIN], ub: [D_MAX], n: 5, iters: TRIALS / 5, seed: this.seed });
    const sums = a => { let best = 0, all = 0; return a.map(p => ({ best: best = Math.max(best, p), all: all += p * TICK })); };
    const g = frames.flatMap(f => f.X.map(x => measure(x[0]))), p = po.map(q => q.p);
    this.run = { frames, po, g, p, gs: sums(g), ps: sums(p) };
    this.play();
  },
  play() { Timeline.set({ n: TRIALS, rate: () => 18, label: k => `measurement ${Math.floor(k) + 1}, <i>a</i> = ${num(2 * (1 - Math.floor(k / 5) / 20), 1)}` }); },
  // the hiker stays where this run has taken it
  settle() { this.stand = this.run.po[Math.floor(Timeline.k)].d; },
  knob(key, value, done) {
    if (!this.turning) { this.turning = true; this.settle(); }
    this[key] = +value;
    this.light(this.shade);
    this.track();
    if (!done) { Timeline.pause(0); return; }
    this.turning = false;
    this.why = `Now ${this.sun} W/m² with ${this.shade} % shade on string B.`;
    this.tell();
  },
  act() { this.settle(); this.seed++; this.why = 'The same shade, a new pack.'; this.tell(); this.track(); },
  layout() {
    const { wide } = free(), m = (wide ? 2.4 : 1.4) * rem(), x = (wide ? 4.6 : 3.8) * rem(), cell = wide ? Math.min(H * .5 / 9, W * .15 / 4) : W * .05;
    this.panel = { x: W - m - 4 * cell - 10 * U, y: H * (wide ? .15 : .12), cell };
    const w = this.panel.x - (wide ? 3.6 : 2) * rem() - x;
    this.r = { x, y: H * .1, w, h: H * (wide ? .5 : .46) };
    this.plot = { x, y: H * (wide ? .76 : .74), w: wide ? w : W - m - x, h: H * .15 };
  },
  // the working point at duty cycle D: voltage, current, and which strings are bypassed
  point(d) {
    const R = Math.exp(interp(d, PV.D, logR)), I = Math.sqrt(powerAt(this.curve, d) / R);
    return { V: I * R, I, off: this.G.map(g => stringV(I, g) < -VBYP + .02) };
  },
  frame() {
    this.layout();
    const { frames, po, g, p, gs, ps } = this.run, k = Timeline.k, e = Math.floor(k), it = Math.floor(e / 5), u = smooth(((k / 5) % 1 - .55) / .4), end = e >= TRIALS - 1;
    const ridge = drawRidge(this.r, this.curve), { X, Y, at } = ridge, r = this.r;
    peakLabel(r, X(this.peak.d), Y(this.peak.p), this.peak.p);
    for (const q of this.lower) text(`${num(q.p)} W`, X(q.d), Y(q.p) - 62 * U, { size: 18, align: 'center', color: C.ink2, halo: true });
    const A = frames[it].X, B = (frames[it + 1] || frames[it]).X, span = r.w / (D_MAX - D_MIN);
    A.forEach((a, w) => {
      const d = lerp(a[0], B[w][0], end ? 0 : u), run = Math.abs(B[w][0] - a[0]) * span;
      wolf(X(d), Y(at(d)) + 1, 42 * U, { dir: B[w][0] < a[0] ? -1 : 1, phase: u * run / (46 * U) + w * .3, gait: !end && u > .02 && u < .98 && run > 5 * U ? 1 : 0 });
    });
    const next = po[Math.min(e + 1, TRIALS - 1)].d, hd = lerp(po[e].d, next, smooth(k - e));
    hiker(X(hd), Y(at(hd)) + 1, 48 * U, { dir: next < po[e].d ? -1 : 1, phase: k * .5, gait: Timeline.playing && !end ? .8 : 0 });
    const lead = end ? frames[frames.length - 1].lead : it ? frames[it - 1].lead : null;
    if (lead) flag(X(lead[0][0]), Y(at(lead[0][0])), 0, {});

    const d = ridgeAt(r), seen = this.point(d ?? (lead ? lead[0][0] : po[e].d));
    if (d != null) ridgeReading(r, ridge, d, `${num(seen.V)} V, ${num(seen.I, 2)} A`);
    const q = this.panel;
    drawPanel(q.x, q.y, q.cell, c => this.G[c < 2 ? 0 : 1] / 1000, this.G);
    seen.off.forEach((off, i) => this.diode(q.x + q.cell * (1 + 2 * i), q.y - 26 * U, Math.min(q.cell * .8, 30 * U), off));
    if (seen.off[1]) text('bypassed', q.x + 3 * q.cell, q.y - 50 * U, { size: 16, align: 'center' });

    const top = 25 * Math.ceil((this.peak.p + 5) / 25);
    chart(this.plot, {
      title: 'Power at each measurement', n: TRIALS, lo: 0, hi: top, ticks: top > 75 ? [0, 50, 100].filter(v => v <= top) : [0, 25, 50, 75].filter(v => v <= top), fmt: v => (v ? `${v} W` : '0'), foot: 'measurement', every: 20, k, key: 'best possible',
      series: [{ pts: g.map(() => this.peak.p), color: C.ink2, width: 1.6, dash: [6, 5], whole: true }, { pts: g, color: C.wolf, width: 1.8 }, { pts: p, color: C.po, width: 2.6 }],
      reading: i => (i <= k ? `wolves ${num(g[i])} W, hiker ${num(p[i])} W` : ''),
    });
    for (const [key, s] of [['g', gs[e]], ['p', ps[e]]]) {
      fact(`${key}p`, `${num(s.best)} W`);
      fact(`${key}s`, `${num(100 * s.best / this.peak.p)} %`);
      fact(`${key}e`, `${num(s.all, 0)} J`);
    }
  },
  // black while it carries the current around its string
  diode(x, y, w, on) {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = on ? C.ink : C.ink2;
    ctx.lineWidth = (on ? 2.4 : 1.4) * U;
    ctx.beginPath();
    ctx.moveTo(x - w, y + 18 * U); ctx.lineTo(x - w, y); ctx.lineTo(x - w * .32, y);
    ctx.moveTo(x + w * .32, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + 18 * U);
    ctx.moveTo(x + w * .32, y - w * .32); ctx.lineTo(x + w * .32, y + w * .32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - w * .32, y - w * .32); ctx.lineTo(x + w * .3, y); ctx.lineTo(x - w * .32, y + w * .32); ctx.closePath();
    if (on) ctx.fill();
    ctx.stroke();
    ctx.restore();
  },
};
