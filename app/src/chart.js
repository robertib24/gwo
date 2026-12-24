// a line chart over whole numbers 1…n; values and ticks are already on the scale of the axis
function chart(b, { title, n, lo, hi, ticks, fmt, foot, every, series, k = n - 1, key, reading }) {
  const X = i => b.x + i / (n - 1) * b.w, Y = v => b.y + b.h - (v - lo) / (hi - lo) * b.h;
  const over = pointer.in && !pointer.down && pointer.x > b.x && pointer.x < b.x + b.w && pointer.y > b.y - 10 * U && pointer.y < b.y + b.h + 10 * U;
  const at = over ? Math.round((pointer.x - b.x) / b.w * (n - 1)) : null, said = over && reading(at);
  text(said ? `${foot} ${at + 1}: ${said}` : title, b.x, b.y - 16 * U, { size: 18 });
  if (key) { // what the dashed line is
    const w = textWidth(key, 16);
    text(key, b.x + b.w, b.y - 16 * U, { size: 16, align: 'right', color: C.ink2 });
    line([[b.x + b.w - w - 40 * U, b.y - 16 * U], [b.x + b.w - w - 8 * U, b.y - 16 * U]], C.ink2, 1.6, [6, 5]);
  }
  for (const v of ticks) {
    line([[b.x, Y(v)], [b.x + b.w, Y(v)]], v === lo ? C.ink : C.line, v === lo ? 1.4 : 1);
    text(fmt(v), b.x - 9 * U, Y(v), { size: 16, align: 'right', color: C.ink2 });
  }
  const end = n - n % every, name = `${foot} ${end}`, room = X(end - 1) - textWidth(name, 16) - 14 * U;
  for (let i = every; i <= n; i += every) {
    line([[X(i - 1), b.y + b.h], [X(i - 1), b.y + b.h + 7 * U]], C.ink, 1.4);
    if (i === end) text(name, X(i - 1) + 10 * U, b.y + b.h + 20 * U, { size: 16, align: 'right', color: C.ink2 });
    else if (X(i - 1) < room) text(String(i), X(i - 1), b.y + b.h + 20 * U, { size: 16, align: 'center', color: C.ink2 });
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y - 3, b.w + 6, b.h + 6);
  ctx.clip();
  const ends = [];
  for (const { pts, color, width = 2.4, dash, name, whole } of series) {
    const upto = whole ? pts.length - 1 : Math.min(k, pts.length - 1), i = Math.floor(upto), shown = pts.slice(0, i + 1).map((v, m) => [X(m), Y(v)]);
    if (i + 1 < pts.length && upto > i) shown.push([X(upto), Y(lerp(pts[i], pts[i + 1], upto - i))]);
    line(shown, color, width, dash);
    if (!whole) dot(...shown[shown.length - 1], 4.5 * U, color, C.paper);
    if (at != null && at < pts.length && (whole || at <= upto)) dot(X(at), Y(pts[at]), 4.5 * U, color, C.paper);
    const seen = shown.filter(q => q[1] <= b.y + b.h); // a line may leave the chart at the bottom
    if (name && seen.length) ends.push({ name, x: seen[seen.length - 1][0], y: Math.max(seen[seen.length - 1][1], b.y) });
  }
  if (over) line([[X(at), b.y], [X(at), b.y + b.h]], C.ink, 1.2);
  ctx.restore();
  // names beside the ends of the lines, or below them at the right edge, pushed apart where they would touch
  const beside = ends.every(e => e.x + textWidth(e.name, 17) + 12 * U < b.x + b.w);
  ends.sort((p, q) => p.y - q.y).forEach((e, m) => {
    e.ty = Math.max(e.y + (beside ? 0 : 17 * U), m ? ends[m - 1].ty + 22 * U : -1e9);
    text(e.name, beside ? e.x + 9 * U : Math.min(e.x, b.x + b.w), e.ty, { size: 17, align: beside ? 'left' : 'right', halo: true });
  });
}
