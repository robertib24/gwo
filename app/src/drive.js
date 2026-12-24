// scene 5: three gains for a speed controller, tuned by hand and by the pack

const MAP_N = 56, G_TOP = 20;
const LEVELS = [61, 63, 66, 70, 80, 100, 130, 200, 300, 500, 1000], STRONG = [70, 100, 200, 500];
const KD_LO = .05, kdPos = v => clamp(Math.log(Math.max(v, 1e-9) / KD_LO) / Math.log(G_TOP / KD_LO), 0, 1), kdAt = f => KD_LO * (G_TOP / KD_LO) ** clamp(f, 0, 1);
const RUN_T = 3, PAUSE = 1;
const Motor = {
  name: 'The motor',
  title: 'The motor',
  map: false,
  steps: [
    ['This time the hiker is you. A motor should go from rest to 20 rad/s, and its controller has three gains to set. The map shows the score for each <i>K</i><sub>p</sub> and <i>K</i><sub>i</sub>: the speed error added up over two seconds, late errors counting more. Lower is better.',
      'Drag the hiker, and set <i>K</i><sub>d</sub> on the scale beside the map.'],
    ['Now the pack. Each wolf is one set of three gains, and each place it tries is one simulated start: 600 in all.',
      'The map is drawn for the <i>K</i><sub>d</sub> of <i>α</i>. At 1.5 s a brake is pulled, which neither side has tuned for.'],
  ],
  you: [3, 12, .3],
  seed: 1,
  enter(step) {
    this.clock = 0;
    this.moves = null;
    this.step(step);
  },
  step(s) {
    this.s = s;
    this.clock = 0;
    $('#aside').innerHTML = `<table class="gains"><thead><tr><th></th><th><i>K</i><sub>p</sub></th><th><i>K</i><sub>i</sub></th><th><i>K</i><sub>d</sub></th><th>score</th></tr></thead><tbody>
      <tr><th><span class="key" style="color:var(--po)"></span>you</th>${'<td></td>'.repeat(4)}</tr>
      ${s ? `<tr><th><span class="key" style="color:var(--wolf)"></span>pack</th>${'<td></td>'.repeat(4)}</tr>` : ''}
      <tr class="quiet"><th>best known</th><td></td><td></td><td></td><td>59.8</td></tr></tbody></table>`;
    this.cells = [...document.querySelectorAll('.gains tbody tr')].map(r => [...r.children].slice(1));
    Timeline.show(s === 1);
    if (s === 1) this.hunt();
  },
  hunt() {
    this.moves = record({ cost: itae, lb: [.001, .001, .001], ub: [20, 20, 20], n: 20, iters: 30, seed: this.seed });
    Timeline.set({ n: 30, rate: k => (k < 3 ? 1 : 3) });
  },
  replay() { if (this.s === 1) { this.seed++; this.hunt(); } else { this.you = [3, 12, .3]; this.clock = 0; } },
  layout() {
    const f = free(), { wide } = f, short = !wide && f.h < f.w * .85, m = (wide ? 2.4 : 1.4) * rem(), y = f.y + (wide ? f.h * .1 : 1.6 * rem());
    const s = wide ? Math.min(f.h * .56, f.w * .4) : short ? Math.min(f.w * .38, f.h - 4.2 * rem()) : Math.min(f.w * .58, f.h * .52), x = f.x + m + 2 * rem();
    this.box = { x, y, s };
    this.scale = { x: x + s + (wide ? 3.6 : 2.6) * rem(), y, h: s, w: 10 * U };
    if (wide) {
      const cx = this.scale.x + 5.4 * rem(), w = f.x + f.w - m - cx, r = Math.min(f.h * .085, s * .17), dy = y + s + 5.6 * rem() + r;
      this.speed = { x: cx, y, w, h: f.h * .42 };
      this.volts = { x: cx, y: y + f.h * .42 + 4.4 * rem(), w, h: f.h * .16 };
      this.discs = { r, at: [[x + s * .24, dy], [x + s * .76, dy]] };
    } else if (short) { // a phone with its browser bars showing: the speed goes beside the map, without the discs
      const cx = this.scale.x + 4.4 * rem();
      this.speed = { x: cx, y, w: f.w - m - cx, h: s };
      this.volts = this.discs = null;
    } else {
      const dx = (this.scale.x + 3.4 * rem() + f.w - m) / 2, r = Math.min(s * .17, (f.w - m - dx) * .7);
      this.speed = { x, y: y + s + 4 * rem(), w: f.w - m - x, h: f.y + f.h - (y + s + 5.4 * rem()) };
      this.volts = null;
      this.discs = { r, at: [[dx - .2 * r, y + s * .2], [dx - .2 * r, y + s * .72]] };
    }
  },
  // height map of the score for one Kd: shading as an image, height lines as paths
  drawMap(Kd) {
    const key = `${Kd.toFixed(3)}${C.paper}`, n = MAP_N;
    if (this.key !== key) {
      this.key = key;
      const at = k => Math.max(.001, G_TOP * k / n), raw = new Float64Array((n + 1) * (n + 1));
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) raw[j * (n + 1) + i] = Math.log(1000 * itae([at(i), at(j), Kd]));
      const Z = this.Z = soften(raw, n); // the score has small steps, which would fray the height lines
      this.img = relief(Z.map(v => Math.log10(clamp(Math.exp(v), 59.9, 2000) / 59.8) ** .6), n, n, { slope: 4, tint: h => smooth((h - .04) / .62) });
      this.lines = contours(Z, n, n, LEVELS.map(Math.log));
    }
    const { x, y, s } = this.box, k = s / n;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, s, s);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.img, x - k / 2, y - k / 2, s + k, s + k);
    strokeLines(ctx, this.lines, l => STRONG.includes(LEVELS[l]), x, y + s, k);
    // heights written on the strong lines, where they cross a row near the top
    const row = Math.round(n * .93), taken = [];
    for (const level of STRONG) for (let i = 0; i < n; i++) {
      const a = Math.exp(this.Z[row * (n + 1) + i]), b = Math.exp(this.Z[row * (n + 1) + i + 1]), cx = x + (i + (level - a) / (b - a)) * k;
      if ((a - level) * (b - level) > 0 || taken.some(t => Math.abs(t - cx) < 36 * U) || cx < x + 18 * U || cx > x + s - 18 * U) continue;
      mapLabel(String(level), cx, y + s - row * k);
      taken.push(cx);
    }
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6 * U;
    ctx.strokeRect(x, y, s, s);
    for (let v = 0; v <= G_TOP; v += 5) {
      const px = x + v / G_TOP * s, py = y + s - v / G_TOP * s;
      line([[px, y + s], [px, y + s + 7 * U]], C.ink, 1.4);
      line([[x - 7 * U, py], [x, py]], C.ink, 1.4);
      text(v === 20 ? '*K*_p_ = 20' : String(v), px + (v === 20 ? 8 * U : 0), y + s + 20 * U, { size: 16, align: v === 20 ? 'right' : 'center', color: C.ink2 });
      text(v === 20 ? '*K*_i_ = 20' : String(v), v === 20 ? x : x - 12 * U, v === 20 ? py - 14 * U : py, { size: 16, align: v === 20 ? 'left' : 'right', color: C.ink2 });
    }
  },
  drawScale(yours, pack) {
    const { x, y, h, w } = this.scale, at = v => y + h - kdPos(v) * h, marks = [.05, .1, .2, .5, 1, 2, 5, 10, 20];
    ctx.save();
    ctx.lineWidth = 1.4 * U;
    ctx.strokeStyle = C.ink;
    for (let k = 0; k + 1 < marks.length; k++) {
      ctx.fillStyle = k % 2 ? C.paper : C.ink;
      ctx.fillRect(x, at(marks[k + 1]), w, at(marks[k]) - at(marks[k + 1]));
      ctx.strokeRect(x, at(marks[k + 1]), w, at(marks[k]) - at(marks[k + 1]));
    }
    ctx.restore();
    for (const v of [.1, 1, 10]) text(String(v), x + w + 9 * U, at(v), { size: 16, color: C.ink2 });
    text('*K*_d_', x + w / 2, y - 16 * U, { size: 18, align: 'center' });
    if (pack) for (const v of pack.X) line([[x - 13 * U, at(v[2])], [x - 3 * U, at(v[2])]], C.wolf, 1.6);
    const tip = (v, color, r) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - 1 * U, at(v)); ctx.lineTo(x - 1.6 * r, at(v) - r * .75); ctx.lineTo(x - 1.6 * r, at(v) + r * .75); ctx.closePath(); ctx.fill(); };
    if (pack) tip(pack.lead[0][2], C.alpha, 13 * U);
    tip(yours, C.po, 16 * U);
  },
  at(p) { const { x, y, s } = this.box; return [x + p[0] / G_TOP * s, y + s - p[1] / G_TOP * s]; },
  press(x, y) {
    const b = this.box, c = this.scale;
    this.held = x > b.x - 10 && x < b.x + b.s + 10 && y > b.y - 30 * U && y < b.y + b.s + 20 ? 'map' : Math.abs(x - c.x) < 34 * U && y > c.y - 20 && y < c.y + c.h + 20 ? 'scale' : null;
    if (this.held) this.drag(0, 0, x, y);
  },
  drag(dx, dy, x, y) {
    if (!this.held) return;
    const b = this.box;
    if (this.held === 'map') this.you = [clamp((x - b.x) / b.s * G_TOP, .001, G_TOP), clamp((b.y + b.s - y) / b.s * G_TOP, .001, G_TOP), this.you[2]];
    else this.you = [this.you[0], this.you[1], kdAt((b.y + b.s - y) / b.s)];
  },
  drop() { if (this.held) this.clock = 0; this.held = null; },
  cursor() {
    if (this.held) return 'grab';
    const b = this.box, c = this.scale, { x, y } = pointer;
    return b && ((x > b.x && x < b.x + b.s && y > b.y && y < b.y + b.s) || (Math.abs(x - c.x) < 30 * U && y > c.y - 10 && y < c.y + c.h + 10)) ? 'point' : '';
  },
  frame(dt) {
    this.clock += dt;
    this.layout();
    const t = Math.min(RUN_T, this.clock % (RUN_T + PAUSE)), k = Timeline.k, i = Math.floor(k), pack = this.s === 1 ? this.moves[i] : null, best = pack && pack.lead[0];
    if (best) this.kd = Math.exp(lerp(Math.log(this.kd || best[2]), Math.log(best[2]), Math.min(1, dt * 5)));
    else this.kd = this.you[2];
    this.drawMap(Math.abs(Math.log(this.kd / (best || this.you)[2])) < .01 ? (best || this.you)[2] : this.kd);
    text(`Score for *K*_d_ = ${this.kd.toFixed(2)}`, this.box.x + this.box.s, this.box.y - 14 * U, { size: 18, align: 'right' });
    this.drawScale(this.you[2], pack);
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.box.x - 20 * U, this.box.y - 60 * U, this.box.s + 40 * U, this.box.s + 64 * U);
    ctx.clip();
    if (pack) {
      const next = this.moves[Math.min(i + 1, this.moves.length - 1)], u = smooth(k - i);
      pack.X.map((p, w) => {
        const a = this.at(p), b = this.at(next.X[w]), q = lerp2(a, b, u), d = dist(a, b);
        return { x: q[0], y: q[1], d, w, dir: Math.abs(b[0] - a[0]) > 1 ? Math.sign(b[0] - a[0]) : w % 2 ? 1 : -1 };
      }).sort((a, b) => a.y - b.y).forEach(w => wolf(w.x, w.y, 34 * U, { dir: w.dir, phase: u * w.d / (38 * U) + w.w * .37, gait: next !== pack && w.d > 4 * U && Timeline.playing ? 1 : 0, shade: [1.1, .95] }));
      const flags = [2, 1, 0].map(l => [...lerp2(this.at(pack.lead[l]), this.at(next.lead[l]), u), l]);
      for (const part of ['pole', 'cloth']) for (const [fx, fy, l] of flags) flag(fx, fy, l, { part, k: .8 });
    }
    const Y = this.at(this.you);
    dot(Y[0], Y[1], 4.5 * U, C.po, C.paper);
    hiker(Y[0], Y[1], 52 * U, {});
    ctx.restore();

    const mine = this.run('mine', this.you), theirs = best && this.run('theirs', best), both = [[theirs, C.wolf, 2.4], [mine, C.po, 2.8]].filter(r => r[0]);
    this.charts(both, t);
    if (this.discs) this.disc(0, mine, t, 'you');
    if (this.discs && theirs) this.disc(1, theirs, t, 'pack');
    this.fill(this.cells[0], this.you, mine.score);
    if (theirs) this.fill(this.cells[1], best, theirs.score);
  },
  fill(cells, K, score) {
    [K[0].toFixed(1), K[1].toFixed(1), K[2].toFixed(2), (1000 * score).toFixed(1)].forEach((v, n) => { if (cells[n].textContent !== v) cells[n].textContent = v; });
  },
  run(name, K) {
    const key = K.join();
    if (this[name]?.key !== key) {
      const r = startUp(K, RUN_T, MOTOR.load), angle = [0];
      r.w.forEach((w, n) => { if (n) angle.push(angle[n - 1] + (w + r.w[n - 1]) / 2 * MOTOR.Ts); });
      this[name] = { key, ...r, angle, score: itae(K) };
    }
    return this[name];
  },
  charts(runs, t) {
    const r = this.speed, v = this.volts, foot = v || r, X = s => r.x + s / RUN_T * r.w, at = (a, s) => interp(s, a.map((_, n) => n * MOTOR.Ts), a);
    const chart = (b, lo, hi, ticks, unit, title, key, target) => {
      const Y = q => b.y + b.h - (q - lo) / (hi - lo) * b.h;
      text(title, b.x, b.y - 14 * U, { size: 18 });
      for (const q of ticks) {
        line([[b.x, Y(q)], [b.x + b.w, Y(q)]], q === 0 ? C.ink : C.line, q === 0 ? 1.4 : 1);
        text(`${signed(q)}${q === ticks[ticks.length - 1] ? unit : ''}`, b.x - 9 * U, Y(q), { size: 16, align: 'right', color: C.ink2 });
      }
      for (const q of target) line([[b.x, Y(q)], [b.x + b.w, Y(q)]], C.ink2, 1.6, [6, 5]);
      line([[X(MOTOR.load_at), b.y], [X(MOTOR.load_at), b.y + b.h]], C.line, 1.4);
      ctx.save();
      ctx.beginPath(); ctx.rect(b.x, b.y - 2, b.w, b.h + 4); ctx.clip();
      for (const [run, color, width] of runs) line(run[key].flatMap((q, n) => key === 'v' && n ? [[X(n * MOTOR.Ts), Y(run[key][n - 1])], [X(n * MOTOR.Ts), Y(q)]] : [[X(n * MOTOR.Ts), Y(q)]]), color, key === 'v' ? width * .7 : width);
      ctx.restore();
      line([[X(t), b.y], [X(t), b.y + b.h]], C.ink, 1.2);
      for (const [run, color] of runs) { const q = at(run[key], t); if (key === 'w' && q <= hi) dot(X(t), Y(q), 5 * U, color, C.paper); }
    };
    chart(r, 0, 26, [0, 5, 10, 15, 20, 25], '', 'Speed, rad/s', 'w', [MOTOR.speed]);
    if (v) chart(v, -26, 26, [-24, 0, 24], '', 'Voltage, limited to ±24 V', 'v', []);
    text('brake', X(MOTOR.load_at) + 6 * U, r.y + r.h - 14 * U, { size: 16, color: C.ink2 });
    for (let s = 0; s <= RUN_T; s++) text(s === RUN_T ? '3 s' : String(s), X(s), foot.y + foot.h + 18 * U, { size: 16, align: s === RUN_T ? 'right' : 'center', color: C.ink2 });
  },
  // the load on the motor shaft, turning at the simulated speed
  disc(n, run, t, name) {
    const { r } = this.discs, [x, y] = this.discs.at[n], a = -interp(t, run.angle.map((_, k) => k * MOTOR.Ts), run.angle), on = t >= MOTOR.load_at, gap = on ? 1.5 * U : 11 * U;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = rgba(C.cast, .28);
    ctx.beginPath(); ctx.arc(.12 * r, .11 * r, r, 0, TAU); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(0, 0, r + gap + 9 * U, -.42, .42); ctx.arc(0, 0, r + gap, .42, -.42, true); ctx.closePath(); ctx.fill();
    ctx.fillRect(r + gap + 7 * U, -5 * U, 20 * U, 10 * U);
    ctx.rotate(a);
    ctx.fillStyle = C.snow;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(Math.cos(TAU * k / 5) * r * .58, Math.sin(TAU * k / 5) * r * .58, r * .19, 0, TAU); ctx.fillStyle = k ? C.shade : n ? C.wolf : C.po; ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, r * .13, 0, TAU); ctx.fillStyle = C.ink; ctx.fill();
    ctx.restore();
    text(name, x, y + r + 22 * U, { size: 20, align: 'center' });
  },
};
