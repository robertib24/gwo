// height maps drawn as on paper: shaded relief as an image, height lines as paths
// a grid holds (nx + 1) x (ny + 1) values, row by row, starting at the lower left corner

// binomial 3 x 3 average
function soften(Z, nx, ny = nx) {
  const at = (i, j) => Z[clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)];
  return Z.map((_, k) => {
    const i = k % (nx + 1), j = Math.floor(k / (nx + 1));
    let s = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += at(i + a, j + b) * (2 - Math.abs(a)) * (2 - Math.abs(b));
    return s / 16;
  });
}

// marching squares: for each level the segments (x1, y1, x2, y2, ...) of the line Z = level, in grid steps
function contours(Z, nx, ny, levels) {
  const lines = levels.map(() => []), f = (q, a, b) => (q - a) / (b - a);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i, a = Z[k], b = Z[k + 1], c = Z[k + nx + 2], d = Z[k + nx + 1], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    levels.forEach((q, l) => {
      if (q < lo || q >= hi) return;
      const p = [];
      if (a > q !== b > q) p.push(i + f(q, a, b), j);
      if (b > q !== c > q) p.push(i + 1, j + f(q, b, c));
      if (d > q !== c > q) p.push(i + f(q, d, c), j + 1);
      if (a > q !== d > q) p.push(i, j + f(q, a, d));
      if (p.length === 4) lines[l].push(...p); else if (p.length === 8) lines[l].push(p[0], p[1], p[6], p[7], p[2], p[3], p[4], p[5]);
    });
  }
  return lines;
}
// (x, y): where the lower left grid point goes, k: pixels per grid step
function strokeLines(g, lines, strong, x, y, k) {
  g.save();
  g.strokeStyle = C.contour;
  lines.forEach((segs, l) => {
    g.globalAlpha = strong(l) ? Math.min(1, C.lineA * 1.4) : C.lineA * .75;
    g.lineWidth = (strong(l) ? 1.9 : 1) * U;
    g.beginPath();
    for (let m = 0; m < segs.length; m += 4) { g.moveTo(x + segs[m] * k, y - segs[m + 1] * k); g.lineTo(x + segs[m + 2] * k, y - segs[m + 3] * k); }
    g.stroke();
  });
  g.restore();
}

// one pixel per grid point; tint 0…1 runs from the `low` colour to snow, slopes that face away from the sun are in shade
function relief(h, nx, ny, { slope, tint, low = 'deep' }) {
  const c = document.createElement('canvas'), g = (c.width = nx + 1, c.height = ny + 1, c.getContext('2d')), img = g.createImageData(nx + 1, ny + 1);
  const at = (i, j) => h[clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)], [snow, shade, deep] = ['snow', 'shade', low].map(k => rgb(C[k]));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const gx = (at(i + 1, j) - at(i - 1, j)) * slope, gy = (at(i, j + 1) - at(i, j - 1)) * slope, m = Math.hypot(gx, gy, 1);
    const lit = smooth(((-gx * SUN.x - gy * SUN.y) * .894 + .447) / m / .45), high = tint(at(i, j)), k = ((ny - j) * (nx + 1) + i) * 4;
    for (let q = 0; q < 3; q++) img.data[k + q] = 255 * lerp(lerp(deep[q], snow[q], high), shade[q], .45 * (1 - lit));
    img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
