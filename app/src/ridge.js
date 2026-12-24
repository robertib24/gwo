// the power curve of the panel drawn as a mountain ridge, and the panel itself

const P_TOP = 130;
// draws the ridge and its axes in the rectangle r and returns its scales
function drawRidge(r, curve) {
  const X = d => r.x + (d - D_MIN) / (D_MAX - D_MIN) * r.w, Y = p => r.y + r.h - p / P_TOP * r.h, at = d => powerAt(curve, d);
  const top = curve.map((p, k) => [X(DGRID[k]), Y(p)]), step = r.w / 160;
  const trace = pts => pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.save();
  ctx.beginPath();
  trace(top);
  ctx.lineTo(r.x + r.w, r.y + r.h);
  ctx.lineTo(r.x, r.y + r.h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, C.snow); g.addColorStop(1, C.shade);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // slopes that face away from the sun lie in shade, as on the map
  let sun = 1e9;
  const low = top.map(([x, y]) => { sun = Math.min(sun + step * .5, y); return [x, y + 58 * U * smooth((y - sun) / (46 * U))]; });
  ctx.fillStyle = rgba(C.deep, .5);
  ctx.beginPath();
  trace([...top, ...low.reverse()]);
  ctx.fill();
  // height lines every 5 W, stronger every 25 W
  for (let p = 5; p < P_TOP; p += 5) line([[r.x, Y(p)], [r.x + r.w, Y(p)]], rgba(C.contour, p % 25 ? .28 : .7), p % 25 ? 1 : 1.6);
  ctx.restore();
  line(top, C.ink, 2.4);
  for (let p = 0; p <= 125; p += 25) text(p === 125 ? '125 W' : String(p), r.x - 10 * U, Y(p), { size: 16, align: 'right', color: C.ink2 });
  line([[r.x, r.y + r.h], [r.x + r.w, r.y + r.h]], C.ink, 1.4);
  for (let k = 1; k <= 8; k++) {
    if (r.w < 400 * U && k % 2) continue;
    line([[X(k / 10), r.y + r.h], [X(k / 10), r.y + r.h + 7 * U]], C.ink, 1.4);
    text(k === 8 ? '*D* = 0.8' : (k / 10).toFixed(1), X(k / 10), r.y + r.h + 20 * U, { size: 16, align: 'center', color: C.ink2 });
  }
  return { X, Y, at };
}
const highest = curve => { const k = curve.indexOf(Math.max(...curve)); return { d: DGRID[k], p: curve[k] }; };
const peakLabel = (r, x, y, p) => text(`${num(p)} W`, clamp(x, r.x + 34 * U, r.x + r.w - 34 * U), y - 96 * U, { size: 20, align: 'center', weight: 600, halo: true });
// the duty cycle under the pointer, or null
const ridgeAt = r => pointer.in && pointer.x > r.x && pointer.x < r.x + r.w && pointer.y > r.y - 20 * U && pointer.y < r.y + r.h ? D_MIN + (pointer.x - r.x) / r.w * (D_MAX - D_MIN) : null;
function ridgeReading(r, { X, Y, at }, d, more = '') {
  const x = X(d), p = at(d), s = `*D* = ${d.toFixed(2)}, ${num(p)} W`, right = x + 10 * U + Math.max(textWidth(s, 18), textWidth(more, 18)) < r.x + r.w, to = { size: 18, halo: true, align: right ? 'left' : 'right' };
  line([[x, Y(p)], [x, r.y + r.h]], C.ink, 1.2);
  dot(x, Y(p), 4 * U, C.ink);
  text(s, x + (right ? 10 : -10) * U, r.y + r.h - (more ? 42 : 18) * U, to);
  if (more) text(more, x + (right ? 10 : -10) * U, r.y + r.h - 18 * U, to);
}

// 36 cells in two strings, A and B; light(c) is the light on column c, 0…1, and G what each string gets in W/m²
function drawPanel(x, y, cell, light, G) {
  const w = cell * 4, h = cell * 9, lit = rgb(C.lit), dark = rgb(C.cell), gap = 2 * U;
  ctx.fillStyle = rgba(C.cast, .3);
  ctx.beginPath();
  ctx.moveTo(x + w, y); ctx.lineTo(x + w + 14 * U, y + 13 * U); ctx.lineTo(x + w + 14 * U, y + h + 13 * U); ctx.lineTo(x + 14 * U, y + h + 13 * U); ctx.lineTo(x, y + h);
  ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.fillRect(x - 5 * U, y - 5 * U, w + 10 * U, h + 10 * U);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 9; r++) {
    const cx = x + c * cell, cy = y + r * cell;
    ctx.fillStyle = `rgb(${[0, 1, 2].map(i => Math.round(255 * lerp(dark[i], lit[i], light(c)))).join(',')})`;
    ctx.fillRect(cx + gap / 2, cy + gap / 2, cell - gap, cell - gap);
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    for (const m of [1 / 3, 2 / 3]) ctx.fillRect(cx + cell * m, cy + gap / 2, 1, cell - gap);
  }
  ctx.fillStyle = C.ink;
  ctx.fillRect(x + 2 * cell - 1.5 * U, y, 3 * U, h);
  const readings = G.map(v => String(Math.round(v))), tight = textWidth(readings.join(''), 18) > w - 10 * U;
  ['A', 'B'].forEach((name, i) => {
    const cx = x + cell * (1 + 2 * i);
    text(name, cx, y + h + 28 * U, { size: 24, weight: 600, align: 'center' });
    // on a narrow panel the two readings are set outwards from the middle, so they never touch
    text(readings[i], tight ? x + w / 2 + (i ? 5 : -5) * U : cx, y + h + 52 * U, { size: 18, align: tight ? (i ? 'left' : 'right') : 'center' });
  });
  text('W/m²', x + w / 2, y + h + 73 * U, { size: 16, align: 'center', color: C.ink2 });
}
