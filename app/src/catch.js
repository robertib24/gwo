// scene 3: the same hunt with the prey at the origin and somewhere else

const BOWL = { seed: 5, iters: 100, view: 5.6 };
function bowlRun(prey, useC) {
  const frames = record({ cost: p => (p[0] - prey[0]) ** 2 + (p[1] - prey[1]) ** 2, lb: [-L, -L], ub: [L, L], n: 20, iters: BOWL.iters, seed: BOWL.seed, useC });
  const alpha = frames.map(f => f.lead[0]), err = alpha.map(p => dist(p, prey));
  const spread = frames.map((f, k) => median(f.X.map(x => dist(x, alpha[k]))));
  // the view is about four pack sizes wide, smoothed, and never finer than float64 can show
  const raw = frames.map((_, k) => Math.log10(Math.max(4 * spread[k], 1.6 * err[k], 64 * Number.EPSILON * Math.hypot(...alpha[k]), 1e-300)));
  const mean = (a, k, f) => { let s = 0, n = 0; for (let m = Math.max(0, k - 4); m <= Math.min(a.length - 1, k + 4); m++) { s += f(a[m]); n++; } return s / n; };
  const zoom = raw.map((_, k) => Math.min(Math.log10(BOWL.view), mean(raw, k, v => v)));
  const centre = alpha.map((_, k) => { const w = 1 - (10 ** zoom[k] / BOWL.view) ** 2; return [w * mean(alpha, k, p => p[0]), w * mean(alpha, k, p => p[1])]; });
  return { frames, err, zoom, centre, prey };
}
const DEPTH = 20; // decades on the ruler
const FIELD = [-4, -2, 0, 2, 4].flatMap(x => [-4, -2, 0, 2, 4].map(y => [x, y]));
const place = p => `(${num(p[0])}, ${num(p[1])})`;

const Catch = {
  name: 'The catch',
  title: 'The catch',
  map: false,
  steps: [
    ['Two packs hunt in a plain round bowl with the same random numbers. Only the prey sits in a different place. The maps zoom in as the packs close in.', 'Drag the prey in the small map on the right.'],
    ['Put a wolf exactly on its leader. It could stay there, but <i>C</i> makes it jump, and the jump grows with the leader’s distance from the origin.', 'The clouds show where it can land when <i>a</i> = 0.25. Drag the flag.'],
    ['Fix <i>C</i> at 1 and the jumps are gone: now both packs close in, wherever the prey sits.', 'It has a price: in 30 dimensions this version came last on five of six test functions, because the pack collapses too early.'],
  ],
  moved: [2.5, -1.8],
  flagAt: [3, 2.6],
  enter(step) {
    this.smp = this.smp || samples(420, 7);
    this.s = null;
    this.step(step);
  },
  step(s) {
    this.s = s;
    this.t = 0;
    $('#aside').innerHTML = s === 1 ? `<div class="eqs"><p class="on">D = |C · X<sub>p</sub> − X|<span>and <i>X</i> = <i>X</i><sub>p</sub></span></p><p class="on">D = |C − 1| · |X<sub>p</sub>|</p></div>` : '';
    Timeline.show(s !== 1);
    if (s !== 1) this.hunt();
  },
  hunt() {
    this.runs = [bowlRun([0, 0], this.s === 0), bowlRun(this.moved, this.s === 0)];
    Timeline.set({ n: BOWL.iters, rate: () => 10 });
  },
  replay() { if (this.s === 1) this.smp = samples(420, Math.floor(Math.random() * 1e9)); else this.hunt(); },
  layout() {
    const f = free(), m = (f.wide ? 2.4 : 1.4) * rem(), gap = (f.wide ? 8.4 : 7) * rem(), beside = Math.min((f.w - 2 * m - gap) / 2, f.h - 9 * rem()), stacked = Math.min(f.w - 2 * m, (f.h - 8 * rem()) / 2);
    const wide = beside > stacked * .8, s = wide ? beside : stacked;
    const x = f.x + (f.w - s - (wide ? s + gap : 0)) / 2, y = wide ? f.y + (f.h - s) / 2 - .6 * rem() : f.y + 1.9 * rem();
    return { gap, wide, boxes: [{ x, y, s }, wide ? { x: x + s + gap, y, s } : { x, y: y + s + 4.4 * rem(), s }] };
  },
  // the small map in the corner of a sheet
  locator(b) { const s = b.s * .27; return { x: b.x + b.s - s, y: b.y, s }; },
  press(x, y) {
    this.held = false;
    if (this.s === 1) this.held = dist([x, y], this.fieldPx(this.flagAt)) < 90 * U;
    else { const q = this.locator(this.layout().boxes[1]); this.held = x > q.x && x < q.x + q.s && y > q.y && y < q.y + q.s; if (this.held) this.drag(0, 0, x, y); }
  },
  drag(dx, dy, x, y) {
    if (!this.held) return;
    if (this.s === 1) { const b = this.fieldBox(), k = b.s / 2 / BOWL.view; this.flagAt = [clamp((x - b.x - b.s / 2) / k, -L, L), clamp((b.y + b.s / 2 - y) / k, -L, L)]; return; }
    const q = this.locator(this.layout().boxes[1]), k = q.s / 2 / BOWL.view;
    this.moved = [clamp((x - q.x - q.s / 2) / k, -4.8, 4.8), clamp((q.y + q.s / 2 - y) / k, -4.8, 4.8)].map(v => Math.round(v * 10) / 10);
    this.hunt();
    Timeline.playing = false;
  },
  drop() { if (this.held && this.s !== 1) Timeline.play(); this.held = false; },
  cursor() {
    if (this.held) return 'grab';
    const { x, y } = pointer;
    if (this.s === 1) return dist([x, y], this.fieldPx(this.flagAt)) < 60 * U ? 'grab' : '';
    const q = this.locator(this.layout().boxes[1]);
    return x > q.x && x < q.x + q.s && y > q.y && y < q.y + q.s ? 'grab' : '';
  },
  frame(dt) {
    this.t += dt;
    if (this.s === 1) this.drawField(); else this.drawHunts();
  },

  drawHunts() {
    const { boxes, gap, wide } = this.layout(), k = Timeline.k, i = Math.floor(k), j = Math.min(i + 1, BOWL.iters - 1), u = k - i;
    this.runs.forEach((run, n) => {
      const b = boxes[n], view = { hw: 10 ** lerp(run.zoom[i], run.zoom[j], u), c: lerp2(run.centre[i], run.centre[j], u) };
      text(n ? `Prey at ${place(run.prey)}` : 'Prey at the origin', b.x, b.y - 18 * U, { size: 20, weight: 600 });
      this.sheet(b, view, run, k);
      const far = `*α* is ${sciText(run.err[i])}`, full = `${far} from the prey`;
      text(textWidth(full, 20) < b.s ? full : `${far} away`, b.x, b.y + b.s + 22 * U, { size: 20 });
    });
    if (wide) this.ruler(boxes[0].x + boxes[0].s, boxes[0].y, gap, boxes[0].s, this.runs.map(r => r.err[i]));
  },
  ruler(x, y, w, h, errs) {
    const cx = x + w / 2, bw = 9 * U, at = v => y + clamp(-Math.log10(Math.max(v, 1e-30)) / DEPTH, 0, 1) * h;
    errs.forEach((e, n) => {
      const yy = at(e), from = n ? x + w : x, to = cx + (n ? 1 : -1) * bw * .5;
      arrow([from, yy], [to, yy], C.alpha, { width: 2.6, head: 13 });
    });
    ctx.save();
    ctx.lineWidth = 1.4 * U;
    ctx.strokeStyle = C.ink;
    for (let d = 0; d < DEPTH / 2; d++) {
      ctx.fillStyle = d % 2 ? C.paper : C.ink;
      ctx.fillRect(cx - bw / 2, y + d * h / (DEPTH / 2), bw, h / (DEPTH / 2));
      ctx.strokeRect(cx - bw / 2, y + d * h / (DEPTH / 2), bw, h / (DEPTH / 2));
    }
    ctx.restore();
    for (let d = 0; d <= DEPTH; d += 4) text(d ? power(-d) : '1', cx - 12 * U, y + d / DEPTH * h, { size: 16, align: 'right', color: C.ink2, halo: true });
  },
  sheet(b, view, run, k) {
    const { x, y, s } = b, { hw, c } = view, kx = s / 2 / hw, X = v => x + s / 2 + (v - c[0]) * kx, Y = v => y + s / 2 - (v - c[1]) * kx;
    const px = X(run.prey[0]), py = Y(run.prey[1]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, s, s);
    ctx.fillStyle = C.snow;
    ctx.fill();
    ctx.clip();
    // the bowl: its north-west side lies in shade
    const g = ctx.createLinearGradient(px + SUN.x * s * .7, py - SUN.y * s * .7, px - SUN.x * s * .12, py + SUN.y * s * .12);
    g.addColorStop(0, rgba(C.shade, .95)); g.addColorStop(1, rgba(C.shade, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, s, s);
    // rings of equal distance from the prey, labelled at powers of ten
    ctx.strokeStyle = C.contour;
    for (let e = Math.ceil(Math.log10(hw * 3)); 10 ** e * kx > 5 * U; e--) for (let n = 1; n < 10; n++) {
      const r = n * 10 ** e * kx, near = smooth((10 ** e * kx / U - 5) / 14);
      if (r > 3 * s) break;
      ctx.globalAlpha = n === 1 ? Math.min(1, C.lineA * 1.3) : C.lineA * .6 * near;
      ctx.lineWidth = (n === 1 ? 2 : 1) * U;
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let e = Math.ceil(Math.log10(hw)); 10 ** e * kx > 34 * U; e--) {
      const r = 10 ** e * kx, lx = px - r * Math.SQRT1_2, ly = py + r * Math.SQRT1_2;
      if (lx > x + 24 * U && ly < y + s - 14 * U) mapLabel(e ? power(e) : '1', lx, ly);
    }
    dot(px, py, 4 * U, C.ink);
    // the pack
    const f = run.frames, i = Math.floor(k), j = Math.min(i + 1, f.length - 1), u = smooth(k - i);
    f[i].X.map((p, w) => {
      const q = f[j].X[w], at = lerp2(p, q, u), d = dist(p, q) * kx;
      return { w, x: X(at[0]), y: Y(at[1]), d, dir: Math.abs(q[0] - p[0]) * kx > 1 ? Math.sign(q[0] - p[0]) : w % 2 ? 1 : -1 };
    }).sort((p, q) => p.y - q.y).forEach(w => wolf(w.x, w.y, 34 * U, { dir: w.dir, phase: u * w.d / (38 * U) + w.w * .37, gait: i !== j && w.d > 5 * U && Timeline.playing ? 1 : 0, shade: [1.1, .95] }));
    const flags = [2, 1, 0].map(l => { const p = lerp2(f[i].lead[l], f[j].lead[l], u); return [X(p[0]), Y(p[1]), l]; });
    for (const part of ['pole', 'cloth']) for (const [fx, fy, l] of flags) flag(fx, fy, l, { part, k: .8 });
    const e = Math.floor(Math.log10(hw * .8)), len = 10 ** e * kx;
    scaleBar(x + 14 * U, y + s - 20 * U, len, 5, e ? power(e) : '1');
    this.drawLocator(b, view, run.prey, run === this.runs[1]);
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6 * U;
    ctx.strokeRect(x, y, s, s);
  },
  drawLocator(b, { hw, c }, prey, n) {
    const q = this.locator(b), k = q.s / 2 / BOWL.view, X = v => q.x + q.s / 2 + v * k, Y = v => q.y + q.s / 2 - v * k;
    ctx.fillStyle = C.paper;
    ctx.fillRect(q.x, q.y, q.s, q.s);
    line([[X(0), q.y], [X(0), q.y + q.s]], C.line, 1.2);
    line([[q.x, Y(0)], [q.x + q.s, Y(0)]], C.line, 1.2);
    dot(X(prey[0]), Y(prey[1]), 4 * U, C.ink);
    if (n) { ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6 * U; ctx.beginPath(); ctx.arc(X(prey[0]), Y(prey[1]), 12 * U, 0, TAU); ctx.stroke(); }
    const r = Math.max(hw * k, 9 * U);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.4 * U;
    ctx.globalAlpha = .45;
    if (hw < BOWL.view * .95) ctx.strokeRect(X(c[0]) - r, Y(c[1]) - r, 2 * r, 2 * r);
    ctx.globalAlpha = 1;
    ctx.strokeRect(q.x, q.y, q.s, q.s);
  },

  fieldBox() {
    const f = free(), m = (f.wide ? 2.6 : 1.4) * rem(), s = Math.min(f.w - 2 * m, f.h - 2.1 * m);
    return { x: f.x + (f.w - s) / 2, y: f.y + m * .8 + (f.h - 2.1 * m - s) / 2, s };
  },
  fieldPx(p) { const b = this.fieldBox(), k = b.s / 2 / BOWL.view; return [b.x + b.s / 2 + p[0] * k, b.y + b.s / 2 - p[1] * k]; },
  drawField() {
    const b = this.fieldBox(), k = b.s / 2 / BOWL.view, a = .25, on = smooth(this.t / .8), r = 1.4 * U;
    const jump = (g, m) => this.fieldPx([0, 1].map(d => g[d] - a * (2 * m[d] - 1) * Math.abs((2 * m[2 + d] - 1) * g[d])));
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.s, b.s);
    ctx.fillStyle = C.snow;
    ctx.fill();
    ctx.clip();
    line([this.fieldPx([0, -9]), this.fieldPx([0, 9])], C.line, 1.6);
    line([this.fieldPx([-9, 0]), this.fieldPx([9, 0])], C.line, 1.6);
    const cloud = (g, n, alpha, box) => {
      ctx.fillStyle = rgba(C.alpha, alpha * on);
      for (const m of this.smp.slice(0, n)) { const q = jump(g, m); ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r); }
      const c = this.fieldPx(g), hx = a * Math.abs(g[0]) * k, hy = a * Math.abs(g[1]) * k;
      ctx.strokeStyle = rgba(C.alpha, box * on);
      ctx.lineWidth = 1.6 * U;
      ctx.strokeRect(c[0] - hx, c[1] - hy, 2 * hx, 2 * hy);
    };
    for (const g of FIELD) { cloud(g, 160, .42, .5); const c = this.fieldPx(g); dot(c[0], c[1], 3 * U, C.ink); }
    text('origin', b.x + b.s / 2 + 10 * U, b.y + b.s / 2 + 16 * U, { size: 17, halo: C.night ? C.shade : C.snow });
    const F = this.fieldPx(this.flagAt);
    cloud(this.flagAt, 420, .95, 1);
    wolf(F[0], F[1], 44 * U, { shade: [1.1, .95] });
    flag(F[0], F[1], 0, { shade: [1.1, .95] });
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6 * U;
    ctx.strokeRect(b.x, b.y, b.s, b.s);
  },
};
