// experiment 3: where should the Wi-Fi router stand in this flat?

const FLOOR = { w: 11, h: 8 }, NX = 220, NY = 160; // metres; the check grid is 5 cm wide
const WALLS = [
  [0, 4.4, 1, 4.4], [2.8, 4.4, 4.6, 4.4], [5.6, 4.4, 7.2, 4.4], [8.1, 4.4, 11, 4.4],
  [6.6, 0, 6.6, 4.4], [4, 4.4, 4, 4.6], [4, 5.4, 4, 8],
  [4, 5.6, 4.6, 5.6], [5.4, 5.6, 9, 5.6], [9.9, 5.6, 11, 5.6], [6.6, 5.6, 6.6, 8],
];
const OUTER = [[0, 0, 11, 0], [11, 0, 11, 4.6], [11, 5.4, 11, 8], [11, 8, 0, 8], [0, 8, 0, 0]];
const ROOMS = [['Living room', .3, .45], ['Bedroom', 6.9, .45], ['Kitchen', .3, 7.55], ['Bathroom', 4.3, 7.55], ['Office', 6.9, 7.55], ['Hall', 5.2, 5]];
const ENTRANCE = [10.45, 5], ENOUGH = -67, DB = Array.from({ length: 24 }, (_, k) => -30 - 5 * k);

const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0;
function crossed(ax, ay, bx, by) {
  let n = 0;
  for (const [cx, cy, dx, dy] of WALLS) if (side(cx, cy, dx, dy, ax, ay) !== side(cx, cy, dx, dy, bx, by) && side(ax, ay, bx, by, cx, cy) !== side(ax, ay, bx, by, dx, dy)) n++;
  return n;
}
const WifiBench = {
  title: 'Wi-Fi router',
  shape: .98,
  spots: [['Sofa', 1.6, 1.4], ['Bed', 9.6, 1.6], ['Desk', 9.8, 7], ['Kitchen table', 1.8, 6.6]].map(([name, x, y]) => ({ name, x, y })),
  router: ENTRANCE, wall: 8, map: 'search', seed: 5, added: 0, held: null, run: null, hand: true,
  knobs() {
    return Knob.choice('wall', 'Walls, signal lost in each', [[3, 'drywall, 3 dB'], [8, 'brick, 8 dB'], [12, 'concrete, 12 dB']], this.wall)
      + Knob.choice('map', 'The map shows the signal', [['search', 'at the weakest spot'], ['cover', 'from the router']], this.map)
      + Knob.acts([['again', 'New pack'], ['door', 'Router to the entrance']]);
  },
  table: () => '<table><tbody></tbody></table><p></p>',
  enter() {
    words('Wolves look for the place where the weakest spot still gets the most signal. The router travels with <i>α</i>.', 'Drag the router or a spot. Click the floor to add a spot, up to six.');
    this.rows();
    if (this.run) this.play(); else this.change();
  },
  signal(ax, ay, bx, by) { return -32 - 22 * Math.log10(Math.max(Math.hypot(bx - ax, by - ay), .5)) - this.wall * crossed(ax, ay, bx, by); },
  weakest(x, y) { let v = Infinity; for (const s of this.spots) v = Math.min(v, this.signal(x, y, s.x, s.y)); return v; },
  grid(f) {
    const Z = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) Z[j * NX + i] = f((i + .5) * FLOOR.w / NX, FLOOR.h - (j + .5) * FLOOR.h / NY);
    return Z;
  },
  paint(Z) { return { img: relief(Z, NX - 1, NY - 1, { slope: 0, tint: v => 1 - smooth((v + 95) / 62), low: 'deep' }), lines: contours(soften(soften(Z, NX - 1, NY - 1), NX - 1, NY - 1), NX - 1, NY - 1, DB) }; },
  // spots or walls changed: a new search map, a new hunt
  change(hunt = true) {
    const Z = this.grid((x, y) => this.weakest(x, y));
    this.best = Z.reduce((a, b) => Math.max(a, b));
    this.Z = Z;
    this.key = null;
    if (hunt) this.hunt();
  },
  hunt() {
    const frames = record({ cost: p => -this.weakest(p[0], p[1]), lb: [.15, .15], ub: [FLOOR.w - .15, FLOOR.h - .15], n: 15, iters: 40, seed: this.seed });
    this.run = { frames, weak: frames.map(f => -f.leadF[0]) };
    this.play();
  },
  play() { this.hand = false; Timeline.set({ n: this.run.frames.length, rate: k => (k < 3 ? 1.5 : 5) }); },
  knob(key, value, done) {
    if (!done) return;
    if (key === 'map') { this.map = value; this.key = null; } else { this.wall = +value; this.change(); }
  },
  act(key) {
    if (key === 'door') { this.router = ENTRANCE; this.byHand(); }
    else if (key === 'again') { this.seed++; this.hunt(); }
    else if (this.spots.length > 1) { this.spots.splice(+key, 1); this.rows(); this.change(); }
  },
  byHand() { this.hand = true; Timeline.pause(); },
  rows() {
    $('#facts tbody').innerHTML = this.spots.map((s, i) => `<tr><th>${s.name}</th><td data-f="s${i}"></td><td><button type="button" data-act="${i}" aria-label="Remove ${s.name}"${this.spots.length < 2 ? ' disabled' : ''}>×</button></td></tr>`).join('');
  },
  layout() {
    const { wide } = free(), m = (wide ? 2.4 : 1.4) * rem(), w = Math.min(W - 2 * m, (H - (wide ? 13.6 : 13) * rem()) * FLOOR.w / FLOOR.h), h = w * FLOOR.h / FLOOR.w, left = (W - w) / 2;
    this.box = { x: left, y: (wide ? 2.2 : .6) * rem(), w, h, k: w / FLOOR.w };
    this.plot = { x: left + 3 * rem(), y: this.box.y + h + 4 * rem(), w: w - 3 * rem(), h: H - this.box.y - h - (wide ? 7.4 : 6.4) * rem() };
  },
  px(p) { const b = this.box; return [b.x + p[0] * b.k, b.y + p[1] * b.k]; },
  metres(x, y) { const b = this.box; return [clamp((x - b.x) / b.k, .15, FLOOR.w - .15), clamp((y - b.y) / b.k, .15, FLOOR.h - .15)]; },
  under(x, y) {
    if (!this.box) return null;
    if (dist([x, y], this.px(this.router)) < 26 * U) return 'router';
    const i = this.spots.findIndex(s => dist([x, y], this.px([s.x, s.y])) < 24 * U);
    return i < 0 ? null : i;
  },
  press(x, y) { this.held = this.under(x, y); this.stirred = false; },
  drag(dx, dy, x, y) {
    if (this.held == null) return;
    const p = this.metres(x, y);
    if (this.held === 'router') { this.router = p; this.byHand(); return; }
    Object.assign(this.spots[this.held], { x: p[0], y: p[1] });
    this.stirred = true;
    this.change(false);
    Timeline.pause();
  },
  drop() { if (this.stirred) this.hunt(); this.held = null; this.stirred = false; },
  click(x, y) {
    const b = this.box;
    if (this.held != null || this.spots.length >= 6 || x < b.x || y < b.y || x > b.x + b.w || y > b.y + b.h) return;
    const [px, py] = this.metres(x, y);
    this.spots.push({ name: `Spot ${++this.added}`, x: px, y: py });
    this.rows();
    this.change();
  },
  cursor() {
    const b = this.box, { x, y } = pointer;
    return this.held != null || this.under(x, y) != null ? 'grab' : b && this.spots.length < 6 && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h ? 'point' : '';
  },
  frame() {
    this.layout();
    const { x, y, w, h, k } = this.box, t = Timeline.k, i = Math.floor(t), f = this.run.frames, j = Math.min(i + 1, f.length - 1), u = smooth(t - i);
    if (!this.hand && !this.stirred) this.router = lerp2(f[i].lead[0], f[j].lead[0], u);
    const key = [this.map, C.paper, this.map === 'cover' ? this.router.map(v => v.toFixed(2)) : ''].join();
    if (this.key !== key) { this.key = key; this.sheet = this.paint(this.map === 'cover' ? this.grid((a, b) => this.signal(this.router[0], this.router[1], a, b)) : this.Z); }
    const cell = w / NX;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.sheet.img, x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    strokeLines(ctx, this.sheet.lines, l => DB[l] % 10 === 0, x + cell / 2, y + h - cell / 2, cell);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = C.ink;
    ctx.lineCap = 'square';
    for (const [set, width] of [[WALLS, .09], [OUTER, .15]]) {
      ctx.lineWidth = Math.max(2.5 * U, width * k);
      ctx.beginPath();
      for (const [a, b, c, d] of set) { ctx.moveTo(x + a * k, y + b * k); ctx.lineTo(x + c * k, y + d * k); }
      ctx.stroke();
    }
    ctx.restore();
    const halo = C.night ? C.shade : C.snow;
    for (const [name, a, b] of ROOMS) text(name, x + a * k, y + b * k, { size: 17, color: C.night ? C.ink : C.ink2, halo });
    text('entrance', x + w - 14 * U, y + 5.2 * k, { size: 16, align: 'right', color: C.night ? C.ink : C.ink2, halo });

    if (!this.hand) {
      f[i].X.map((p, n) => {
        const a = this.px(p), b = this.px(f[j].X[n]), q = lerp2(a, b, u), d = dist(a, b);
        return { n, x: q[0], y: q[1], d, dir: Math.abs(b[0] - a[0]) > 1 ? Math.sign(b[0] - a[0]) : n % 2 ? 1 : -1 };
      }).sort((a, b) => a.y - b.y).forEach(q => wolf(q.x, q.y, 32 * U, { dir: q.dir, phase: u * q.d / (36 * U) + q.n * .37, gait: i !== j && q.d > 5 * U && u > .02 && u < .98 ? 1 : 0, shade: [1.1, .95] }));
      const flags = [2, 1].map(l => [...lerp2(this.px(f[i].lead[l]), this.px(f[j].lead[l]), u), l]);
      for (const part of ['pole', 'cloth']) for (const [fx, fy, l] of flags) flag(fx, fy, l, { part, k: .8 });
    }
    const got = this.spots.map(s => this.signal(this.router[0], this.router[1], s.x, s.y)), least = Math.min(...got);
    this.spots.forEach((s, n) => this.spot(s, got[n]));
    this.drawRouter(this.px(this.router), !this.hand);

    chart(this.plot, {
      title: 'Signal at the weakest spot, dBm', n: f.length, lo: -90, hi: -40, ticks: [-90, -70, -50], fmt: signed, foot: 'iteration', every: 10, k: this.hand ? 0 : t, key: 'best of the 5 cm grid',
      series: [{ pts: f.map(() => this.best), color: C.ink2, width: 1.6, dash: [6, 5], whole: true }, { pts: this.run.weak, color: C.alpha }],
      reading: m => (m <= t ? `${num(this.run.weak[m])} dBm` : ''),
    });
    this.spots.forEach((s, n) => {
      fact(`s${n}`, `${num(got[n])} dBm`);
      $('#facts tbody').children[n].className = got[n] === least ? 'least' : '';
    });
    const note = `Checking every 5 cm of the floor gives ${num(this.best)} dBm at best, with ${(NX * NY).toLocaleString('en')} tries. The wolves use ${15 * f.length}.${least < ENOUGH ? ` A hollow dot gets too little for video calls, below ${signed(ENOUGH)} dBm.` : ''}`, p = $('#facts p');
    if (p.textContent !== note) p.textContent = note;
  },
  spot(s, v) {
    const [x, y] = this.px([s.x, s.y]), name = `${s.name} ${num(v, 0)}`, right = x + textWidth(name, 18) + 22 * U < this.box.x + this.box.w, halo = C.night ? C.shade : C.snow;
    dot(x, y, 7 * U, v >= ENOUGH ? C.ink : C.paper, C.ink);
    text(name, x + (right ? 15 : -15) * U, y, { size: 18, align: right ? 'left' : 'right', weight: v >= ENOUGH ? 400 : 600, halo });
  },
  // the router, with the α flag on it while the pack carries it
  drawRouter([x, y], led) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'butt';
    for (const [color, grow] of [[C.paper, 2.5 * U], [C.ink, 0]]) {
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineWidth = 2.6 * U + 2 * grow;
      ctx.beginPath(); ctx.moveTo(-10 * U, 0); ctx.lineTo(-13 * U, -20 * U - grow); ctx.moveTo(10 * U, 0); ctx.lineTo(13 * U, -20 * U - grow); ctx.stroke();
      ctx.fillRect(-18 * U - grow, -7 * U - grow, 36 * U + 2 * grow, 14 * U + 2 * grow);
    }
    ctx.restore();
    if (led) for (const part of ['pole', 'cloth']) flag(x, y - 6 * U, 0, { part, k: .8 });
    else text('router', x, y + 20 * U, { size: 17, align: 'center', halo: true });
  },
};
