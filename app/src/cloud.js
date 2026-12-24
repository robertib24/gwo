// scene 4: a solar panel under a cloud, tracked in real time by a hiker (P&O) and by the pack (GWO)

const EDGES = [6.6, 2.45, 4]; // where the cloud's shadow starts in steps 1 to 3
// circles that make up the cloud, in cells: x from the left end of its shadow, y from the middle, radius
const PUFFS = [[.6, .3, .95], [1.7, -.7, 1.35], [2, .9, 1.2], [3.3, .1, 1.75], [4, -1.35, 1.2], [4.9, .95, 1.35], [5.4, -.65, 1.5], [6.7, .3, 1.35], [7.6, -.3, .85]];
const Cloud = {
  name: 'Under a cloud',
  title: 'Under a cloud',
  map: false,
  steps: [
    ['This ridge is the power of a solar panel against the duty cycle <i>D</i> of its converter. The hiker is P&amp;O, the usual tracker: one step at a time, always uphill. The wolves try the whole range once, then hold the best point.', ''],
    ['A cloud covers string B and part of A. There is still one peak, and both trackers move to it.', ''],
    ['The cloud moves off a little and a higher peak opens on the left. The hiker sees only downhill on both sides and stays. The wolves notice that the power has changed, search again and find it.', ''],
    ['Your turn: drag the cloud across the panel. Scroll over it to make it thicker or thinner.', ''],
  ],
  enter(step) {
    this.edge = EDGES[Math.min(step, 2)];
    this.k = .85;
    this.move = null;
    this.po = new PerturbObserve(.62);
    this.gwo = new GwoTracker(11);
    this.wolves = this.gwo.X.map(d => ({ d, v: 0, run: 0, dir: 1 }));
    this.walk = 0;
    this.hist = [];
    this.time = this.acc = 0;
    this.zero();
    $('#aside').innerHTML = `<table><thead><tr><th></th><th>now</th><th>energy since the<br>cloud last moved</th></tr></thead><tbody>
      <tr><th><span class="key" style="color:var(--wolf)"></span>GWO, wolves</th><td id="c-g"></td><td id="c-eg"></td></tr>
      <tr><th><span class="key" style="color:var(--po)"></span>P&amp;O, hiker</th><td id="c-p"></td><td id="c-ep"></td></tr></tbody></table>`;
    this.step(step);
  },
  step(s) {
    this.s = s;
    if (s < 3 && Math.abs(EDGES[s] - this.edge) > 1e-9) { this.move = { from: this.edge, to: EDGES[s], t: 0 }; this.zero(); }
  },
  replay() { this.enter(this.s); },
  zero() { this.E = { gwo: 0, po: 0, best: 0 }; },
  tick() {
    if (this.move) {
      this.move.t += TICK;
      this.edge = lerp(this.move.from, this.move.to, ease(this.move.t / 1.1));
      if (this.move.t >= 1.1) this.move = null;
    }
    this.G = irradiance(this.edge, this.k);
    const curve = this.curve = powerCurve(...this.G), measure = d => powerAt(curve, d);
    const g = this.gwo.tick(measure), p = this.po.tick(measure);
    this.best = highest(curve);
    this.time += TICK;
    this.now = { g, p };
    this.hist.push({ t: this.time, g: g.p, p: p.p, b: this.best.p });
    while (this.hist[0].t < this.time - 12.5) this.hist.shift();
    this.E.gwo += g.p * TICK;
    this.E.po += p.p * TICK;
    this.E.best += this.best.p * TICK;
  },
  frame(dt) {
    this.acc += dt;
    if (!this.curve) this.tick();
    while (this.acc >= TICK) { this.acc -= TICK; this.tick(); }
    this.layout();
    this.ridge(dt);
    this.strip();
    this.panelView();
    const share = v => this.E.best > 0 ? `${Math.round(100 * v / this.E.best)} %` : '';
    for (const [id, v] of [['c-g', `${num(this.now.g.p)} W`], ['c-p', `${num(this.now.p.p)} W`], ['c-eg', share(this.E.gwo)], ['c-ep', share(this.E.po)]]) {
      const el = document.getElementById(id);
      if (el && el.textContent !== v) el.textContent = v;
    }
  },
  layout() {
    const f = free(), { wide } = f, m = (wide ? 2.4 : 1.2) * rem(), cell = wide ? Math.min(f.h * .52 / 9, f.w * .17 / 4) : Math.min(f.h * .5 / 9, f.w * .036);
    const px = f.x + f.w - m - (wide ? 6.4 : 5.4) * cell;
    this.panel = { x: px, y: f.y + f.h * (wide ? .3 : .24), cell };
    const x = f.x + m + 2.6 * rem(), w = px - (wide ? 2.6 : 1.8) * cell - x;
    // the flag and the reading on a full-sun peak need 100 U above the ridge
    const y = f.y + Math.max(f.h * .1, 100 * U), y2 = f.y + f.h * (wide ? .75 : .84);
    this.r1 = { x, y, w, h: (wide ? f.y + f.h * .6 : y2 - 68 * U) - y };
    this.r2 = { x, y: y2, w, h: f.h * .15 };
  },
  ridge(dt) {
    const r = this.r1, ridge = drawRidge(r, this.curve), { X, Y, at } = ridge;
    peakLabel(r, X(this.best.d), Y(this.best.p), this.best.p);
    // the pack: during a search each wolf stands on its own duty cycle, then all wait at the best one
    const gw = this.gwo, hold = gw.mode !== 'search';
    this.wolves.forEach((w, i) => {
      const goal = hold ? gw.hold + (i - 2) * 21 * U / r.w * (D_MAX - D_MIN) : gw.X[i], d = (goal - w.d) * Math.min(1, dt * 14);
      w.run += Math.abs(d) * r.w / (D_MAX - D_MIN) / (46 * U);
      if (Math.abs(d) > 1e-4) w.dir = Math.sign(d);
      w.d += d;
      const dd = clamp(w.d, D_MIN, D_MAX);
      wolf(X(dd), Y(at(dd)) + 1, 42 * U, { dir: w.dir, phase: w.run, gait: Math.abs(d) > 4e-4 ? 1 : 0 });
    });
    // the hiker
    const pd = this.now.p.d;
    this.shown = this.shown == null ? pd : lerp(this.shown, pd, Math.min(1, dt * 12));
    this.walk += dt * .8;
    hiker(X(this.shown), Y(at(this.shown)) + 1, 48 * U, { dir: this.po.dir, phase: this.walk, gait: .8 });
    const lead = hold ? gw.hold : gw.lead && gw.lead[0];
    if (lead != null) flag(X(lead), Y(at(lead)), 0, {});
    if (!this.held && ridgeAt(r) != null) ridgeReading(r, ridge, ridgeAt(r));
  },
  strip() {
    const r = this.r2, span = 12, X = t => r.x + r.w - (this.time - t) / span * r.w, Y = p => r.y + r.h - p / P_TOP * r.h;
    text('Power over the last 12 seconds', r.x, r.y - 14 * U, { size: 18 });
    for (const p of [0, 50, 100]) {
      line([[r.x, Y(p)], [r.x + r.w, Y(p)]], p ? C.line : C.ink, p ? 1 : 1.4);
      text(p === 100 ? '100 W' : String(p), r.x - 10 * U, Y(p), { size: 16, align: 'right', color: C.ink2 });
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y - 4, r.w, r.h + 8);
    ctx.clip();
    const draw = (key, color, width, dash) => line(this.hist.map(h => [X(h.t), Y(h[key])]), color, width, dash);
    if (this.hist.length > 1) { draw('b', C.ink2, 1.6, [6, 5]); draw('g', C.wolf, 1.8); draw('p', C.po, 2.6); }
    ctx.restore();
    const w = textWidth('best possible', 16);
    if (r.w > 400 * U) line([[r.x + r.w - w - 40 * U, r.y - 14 * U], [r.x + r.w - w - 8 * U, r.y - 14 * U]], C.ink2, 1.6, [6, 5]);
    if (r.w > 400 * U) text('best possible', r.x + r.w, r.y - 14 * U, { size: 16, align: 'right', color: C.ink2 });
  },
  panelView() {
    const { x, y, cell } = this.panel, h = cell * 9, left = this.r1.x + this.r1.w + 4 * U;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, W, H);
    ctx.clip();
    drawPanel(x, y, cell, c => lightAt(c + .5, this.edge, this.k), this.G);
    this.drawCloud(x + this.edge * cell, y, cell, h);
    // toward the ridge the cloud dissolves into the paper
    const fade = ctx.createLinearGradient(left, 0, left + 2.4 * cell, 0);
    fade.addColorStop(0, rgba(C.paper, 1)); fade.addColorStop(1, rgba(C.paper, 0));
    ctx.fillStyle = fade;
    ctx.fillRect(left, 0, 2.4 * cell, H);
    ctx.restore();
  },
  // the cloud hangs up and to the left of its shadow, where the sun is
  drawCloud(x, y, cell, h) {
    const k = this.k, top = y - 1.7 * cell;
    this.cloudBox = { x: x - 1.8 * cell, y: top - 2.4 * cell, w: 9.8 * cell, h: 4.6 * cell };
    // soft shadow band over the panel and the snow, with the same profile as the model
    const s = this.shadow = this.shadow || document.createElement('canvas'), key = C.cast + k.toFixed(3);
    if (this.shadowKey !== key) {
      this.shadowKey = key;
      s.width = 260; s.height = 120;
      const g = s.getContext('2d'), along = g.createLinearGradient(0, 0, 260, 0), across = g.createLinearGradient(0, 0, 0, 120);
      for (let n = 0; n <= 26; n++) along.addColorStop(n / 26, rgba(C.night ? '#05080b' : '#24405f', .66 * (1 - lightAt(n / 2 - 2.5, 0, k))));
      for (let n = 0; n <= 10; n++) { across.addColorStop(n / 50, `rgba(0,0,0,${smooth(n / 10)})`); across.addColorStop(1 - n / 50, `rgba(0,0,0,${smooth(n / 10)})`); }
      g.fillStyle = along;
      g.fillRect(0, 0, 260, 120);
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = across;
      g.fillRect(0, 0, 260, 120);
    }
    ctx.drawImage(s, x - 2.5 * cell, y - 2.2 * cell, (CLOUD_LEN + 5) * cell, h + 4.4 * cell);
    const puffs = PUFFS.map(([u, v, r]) => [x + (u - .9) * cell, top + v * cell * .8, r * cell * .88]);
    const blob = (grow, off = 0) => { ctx.beginPath(); for (const [cx, cy, r] of puffs) { const x = cx - r * off, y = cy - r * off; ctx.moveTo(x + r + grow, y); ctx.arc(x, y, r + grow, 0, TAU); } };
    const mix = (a, b, t) => `rgb(${[0, 1, 2].map(i => Math.round(255 * lerp(a[i], b[i], t))).join(',')})`;
    const body = rgb(C.night ? '#c3ced9' : '#ffffff'), heavy = rgb(C.night ? '#5b6b7c' : '#8fa3b8'), t = (k - .2) / .75;
    ctx.fillStyle = C.ink;
    blob(1.8 * U); ctx.fill();
    ctx.fillStyle = mix(body, heavy, .3 + t * .5);
    blob(0); ctx.fill();
    ctx.save();
    blob(0); ctx.clip();
    ctx.fillStyle = mix(body, heavy, t * .35);
    blob(0, .2); ctx.fill();
    ctx.restore();
  },
  over(x, y) { const b = this.cloudBox; return b && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h + this.panel.cell * 9; },
  press(x, y) { this.held = this.over(x, y); if (this.held) { this.grip = x / this.panel.cell - this.edge; this.move = null; } },
  drag(dx, dy, x) { if (this.held) { this.edge = clamp(x / this.panel.cell - this.grip, -10.5, 7); this.zero(); } },
  drop() { if (this.held) this.zero(); this.held = false; },
  cursor() { return this.held || this.over(pointer.x, pointer.y) ? 'grab' : ''; },
  wheel(dy) { if (this.over(pointer.x, pointer.y)) { this.k = clamp(this.k + dy * .0008, .2, .95); this.zero(); } },
};
