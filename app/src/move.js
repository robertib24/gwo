// scene 2: how one wolf gets its next position
// a moment from a 12-iteration run (seed 40, after 8 iterations): the leaders sit in three different valleys

const MOMENT = { iters: 12, seed: 40, k: 8, wolf: 6 };
function samples(n, seed) {
  const r = rng(seed);
  return Array.from({ length: n }, () => [r(), r(), r(), r()]);
}
const EQUATIONS = [
  'D = |C · X<sub>p</sub> − X|',
  'X<sub>i</sub> = X<sub>p</sub> − A · D<span>for <i>p</i> = <i>α</i>, <i>β</i>, <i>δ</i></span>',
  'X<b>(</b>t + 1<b>)</b> = <b>(</b>X<sub>1</sub> + X<sub>2</sub> + X<sub>3</sub><b>)</b> / 3',
  'A = a <b>(</b>2r<sub>1</sub> − 1<b>)</b>,&ensp;C = 2r<sub>2</sub><span><i>r</i><sub>1</sub>, <i>r</i><sub>2</sub> random in 0…1</span>',
];
const Move = {
  name: 'One move',
  title: 'One move',
  map: true,
  steps: [
    ['Follow one wolf. Its next position comes from all three leaders at once.', 'Drag the wolf or a flag to change the situation.'],
    ['<i>α</i> suggests a point somewhere in this cloud. Where exactly depends on two random numbers, <i>A</i> and <i>C</i>.', 'Press R to draw new random numbers.'],
    ['<i>β</i> and <i>δ</i> each make a suggestion of their own.', ''],
    ['The wolf runs to the average of the three. The cloud around it shows every place the average can fall.', ''],
    ['During a hunt <i>a</i> falls from 2 to 0, and the clouds shrink with it: long jumps to search first, short ones to close in.', 'Drag along the wedge to set <i>a</i>.'],
  ],
  lit: [[], [0, 1], [0, 1], [2], [3]],
  enter(step, from) {
    if (!this.lead) {
      const { iters, seed, k, wolf } = MOMENT, f = record({ cost: terrainCost, lb: [-L, -L], ub: [L, L], n: 20, iters, seed })[k];
      Object.assign(this, { X: f.X, lead: f.lead.map(p => p.slice()), a0: f.a, x: f.X[wolf].slice(), w: wolf });
      this.smp = [0, 1, 2].map(l => samples(900, 41 + l));
      this.pick = this.clearestDraw();
    }
    $('#aside').innerHTML = `<div class="eqs">${EQUATIONS.map(e => `<p>${e}</p>`).join('')}</div>`;
    moveCam(this.home(), from === 0 ? 2.2 : 0);
    this.step(step);
  },
  home() {
    const f = free(), m = (f.wide ? 2.6 : 2.3) * rem();
    return { az: 0, el: Math.PI / 2, tx: 0, ty: 0, tz: 0, z: 0, frame: 1, grid: 0, ...frameIn({ x: f.x + m, y: f.y + m * .8, w: f.w - 2 * m, h: f.h - 2.1 * m }, 10) };
  },
  resize() { moveCam(this.home(), 0); },
  step(s) {
    this.s = s;
    this.t = 0;
    document.querySelectorAll('.eqs p').forEach((el, i) => el.classList.toggle('on', this.lit[s].includes(i)));
    Timeline.show(s === 4);
    if (s === 4) Timeline.set({ n: 101, rate: () => 14, label: k => `<i>a</i> = ${num(2 - k / 50, 2)}` });
  },
  replay() {
    if (this.s === 4) { Timeline.k = 0; Timeline.play(); return; }
    this.pick = Math.floor(Math.random() * this.smp[0].length);
    this.t = 0;
  },
  // the draw shown first: each suggestion near its leader, and the three far apart
  clearestDraw() {
    let best = 0, score = -1;
    for (let n = 0; n < this.smp[0].length; n++) {
      const g = [0, 1, 2].map(l => this.guess(l, this.smp[l][n], this.a0));
      if (g.some((q, l) => dist(q, this.lead[l]) > 1.1 || dist(q, this.lead[l]) < .5)) continue;
      const area = Math.abs((g[1][0] - g[0][0]) * (g[2][1] - g[0][1]) - (g[2][0] - g[0][0]) * (g[1][1] - g[0][1]));
      if (area > score) { score = area; best = n; }
    }
    return best;
  },
  guess(l, r, a) {
    const p = this.lead[l], x = this.x;
    return [0, 1].map(d => p[d] - a * (2 * r[d] - 1) * Math.abs(2 * r[2 + d] * p[d] - x[d]));
  },
  near(x, y) {
    let best = null, d = 46 * U;
    [...this.lead, this.x].forEach((p, l) => {
      const q = project(p[0], p[1]), e = Math.min(dist(q, [x, y]), l < 3 ? dist([q[0] + 16 * U * FLAGS[l].side, q[1] - (FLAGS[l].h - 12) * U], [x, y]) : dist([q[0], q[1] - 12 * U], [x, y]));
      if (e < d) { d = e; best = l; }
    });
    return best;
  },
  press(x, y) { this.held = this.near(x, y); },
  drag(dx, dy, x, y) {
    if (this.held == null) return;
    const p = pick(x, y);
    if (p) (this.held < 3 ? this.lead[this.held] : this.x).splice(0, 2, clamp(p[0], -L, L), clamp(p[1], -L, L));
  },
  drop() { this.held = null; },
  cursor() { return this.held != null || this.near(pointer.x, pointer.y) != null ? 'grab' : ''; },
  frame(dt) {
    this.t += dt;
    const s = this.s, a = s === 4 ? 2 - Timeline.k / 50 : this.a0, ready = smooth((1 - cam.z) * 1.6 - .6);
    if (!ready) return;
    const since = at => s > at ? 1 : s === at ? smooth(this.t / .6) : 0;
    const P = this.lead.map(p => project(p[0], p[1])), X = project(this.x[0], this.x[1]);
    const c0 = project(-L, L), c1 = project(L, -L), mean = g => [0, 1].map(d => (g[0][d] + g[1][d] + g[2][d]) / 3);
    ctx.save();
    ctx.globalAlpha = ready;
    this.margins(c0, c1);
    ctx.globalAlpha = ready * .4;
    this.X.forEach((p, w) => { if (w !== this.w) { const q = project(p[0], p[1]); wolf(q[0], q[1], 28 * U, { dir: w % 2 ? 1 : -1 }); } });
    ctx.globalAlpha = ready;
    // clouds: everything a leader could suggest, and in step 4 the average of the three
    ctx.save();
    ctx.beginPath();
    ctx.rect(c0[0], c0[1], c1[0] - c0[0], c1[1] - c0[1]);
    ctx.clip();
    const r = 1.35 * U, k = (c1[0] - c0[0]) / (2 * L), px = p => [c0[0] + (p[0] + L) * k, c0[1] + (L - p[1]) * k];
    const speck = (p, color) => { const q = px(p); ctx.fillStyle = color; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r); };
    [since(1), since(2), since(2)].forEach((on, l) => {
      if (on) for (const m of this.smp[l]) speck(this.guess(l, m, a), rgba(C.lead[l], .62 * on * (s === 3 ? .55 : 1)));
    });
    const dark = s === 3 ? since(3) : 0;
    if (dark) this.smp[0].forEach((_, n) => speck(mean([0, 1, 2].map(l => this.guess(l, this.smp[l][n], a))), rgba(C.ink, .6 * dark)));
    ctx.restore();

    if (s === 0) P.forEach(p => { ctx.globalAlpha = ready * since(0); line([X, p], C.ink, 1.8, [7, 6]); });
    ctx.globalAlpha = ready;
    // the draw that happens: one suggestion per leader, then their average
    const picks = [0, 1, 2].map(l => this.guess(l, this.smp[l][this.pick], a)), G = picks.map(px), Q = px(mean(picks));
    let at = X, run = 0;
    if (s === 3) { run = ease((this.t - .5) / 1.3); at = lerp2(X, Q, run); }
    if (s >= 1 && s <= 3) {
      if (s === 3) { ctx.globalAlpha = ready * since(3); line([...G, G[0]], C.ink, 1.4); }
      [since(1), since(2), since(2)].forEach((on, l) => {
        if (!on) return;
        ctx.globalAlpha = ready * on;
        arrow(P[l], G[l], C.lead[l], { width: 2.6, stop: 7 });
        dot(G[l][0], G[l][1], 5.5 * U, C.paper, C.lead[l]);
        text(`*X*_${l + 1}_`, G[l][0] + (G[l][0] > P[l][0] ? 14 : -14) * U, G[l][1], { size: 22, align: G[l][0] > P[l][0] ? 'left' : 'right', halo: true });
      });
      ctx.globalAlpha = ready;
    }
    for (const l of [2, 1, 0]) flag(P[l][0], P[l][1], l, { shade: shadeAt(...this.lead[l]) });
    if (run > 0) { dot(X[0], X[1], 4 * U, C.ink); line([X, at], C.ink, 1.8, [7, 6]); }
    const d = dist(X, Q);
    wolf(at[0], at[1], 54 * U, { dir: s === 3 && Q[0] < X[0] ? -1 : 1, phase: run * d / (60 * U), gait: run > .02 && run < .98 ? 1 : 0, shade: shadeAt(...this.x) });
    text(run >= 1 ? '*X*(*t* + 1)' : '*X*', at[0], at[1] + 18 * U, { size: 22, align: 'center', halo: true });
    ctx.restore();
  },
  // coordinates along the edge of the map
  margins(c0, c1) {
    const k = (c1[0] - c0[0]) / (2 * L);
    for (let v = -4; v <= 4; v += 2) {
      const x = c0[0] + (v + L) * k, y = c0[1] + (L - v) * k;
      line([[x, c1[1]], [x, c1[1] + 7 * U]], C.ink, 1.4);
      line([[c0[0] - 7 * U, y], [c0[0], y]], C.ink, 1.4);
      text(signed(v), x, c1[1] + 20 * U, { size: 16, align: 'center', color: C.ink2, halo: true });
      text(signed(v), c0[0] - 13 * U, y, { size: 16, align: 'right', color: C.ink2, halo: true });
    }
  },
};
