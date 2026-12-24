// what the two pages share: the timeline, the pointer, the theme and the main loop
// a page defines SCENES, the open scene() and KEYS

// ---------- the timeline: a falls from 2 to 0 while the wedge narrows ----------
const Timeline = {
  k: 0, n: 2, playing: true, rate: () => 5, label: null,
  set({ n, rate, k = 0, label = null }) { Object.assign(this, { n, rate, k, label }); this.playing = true; this.draw(); },
  show(on) { $('#run').hidden = !on; },
  play() { this.playing = true; this.draw(); },
  pause(k = this.k) { this.k = k; this.playing = false; this.draw(); },
  toggle() {
    if (this.k >= this.n - 1) { this.k = 0; this.playing = true; } else this.playing = !this.playing;
    this.draw();
  },
  scrub(x) {
    const r = $('#wedge').getBoundingClientRect();
    this.pause(clamp((x - r.left) / r.width, 0, 1) * (this.n - 1));
  },
  frame(dt) {
    if (!this.playing || this.k >= this.n - 1) return;
    this.k = Math.min(this.n - 1, this.k + dt * this.rate(this.k));
    this.draw();
  },
  draw() {
    const f = this.k / (this.n - 1), i = Math.floor(this.k), x = 100 * f, h = 20 * f;
    $('#head').style.left = `${x}%`;
    $('#head b').innerHTML = this.label ? this.label(this.k) : `iteration ${i + 1}, <i>a</i> = ${num(2 * (1 - i / this.n), 2)}`;
    $('#head b').style.transform = `translateX(${-lerp(4, 96, f)}%)`;
    $('#wedge .past').setAttribute('d', `M0 0L${x} ${h}L${x} ${40 - h}L0 40Z`);
    $('#play').classList.toggle('paused', !this.playing || this.k >= this.n - 1);
    const w = $('#wedge');
    w.setAttribute('aria-valuemax', this.n);
    w.setAttribute('aria-valuenow', i + 1);
  },
};
$('#play').addEventListener('click', () => Timeline.toggle());
$('#wedge').addEventListener('pointerdown', e => { e.currentTarget.setPointerCapture(e.pointerId); Timeline.scrub(e.clientX); });
$('#wedge').addEventListener('pointermove', e => { if (e.buttons) Timeline.scrub(e.clientX); });
$('#wedge').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  e.stopPropagation();
  Timeline.pause(clamp(Math.round(Timeline.k) + (e.key === 'ArrowRight' ? 1 : -1), 0, Timeline.n - 1));
});

// ---------- pointer ----------
const pointer = { x: 0, y: 0, in: false, down: false, moved: 0 };
ov.addEventListener('pointermove', e => {
  const x = e.offsetX, y = e.offsetY, dx = x - pointer.x, dy = y - pointer.y;
  Object.assign(pointer, { x, y, in: true });
  if (pointer.down) {
    pointer.moved += Math.abs(dx) + Math.abs(dy);
    if (pointer.moved > 4) scene().drag?.(dx, dy, x, y);
  }
  ov.className = pointer.down && scene().cursor?.() === 'grab' ? 'grabbing' : scene().cursor?.() || '';
});
ov.addEventListener('pointerleave', () => { pointer.in = false; });
ov.addEventListener('pointerdown', e => {
  Object.assign(pointer, { x: e.offsetX, y: e.offsetY, down: true, moved: 0, in: true });
  ov.setPointerCapture(e.pointerId);
  scene().press?.(e.offsetX, e.offsetY);
});
const release = e => {
  if (!pointer.down) return;
  pointer.down = false;
  if (e.pointerType === 'touch') pointer.in = false;
  if (pointer.moved <= 4 && e.type === 'pointerup') scene().click?.(e.offsetX, e.offsetY);
  scene().drop?.();
  ov.className = scene().cursor?.() || '';
};
ov.addEventListener('pointerup', release);
ov.addEventListener('pointercancel', release);
ov.addEventListener('wheel', e => { if (scene().wheel) { e.preventDefault(); scene().wheel(e.deltaY); } }, { passive: false });

// ---------- theme ----------
const root = document.documentElement;
function setTheme(t) {
  root.dataset.theme = t;
  try { localStorage.setItem('gwo-theme', t); } catch {}
  readTheme();
}
const otherTheme = () => setTheme(C.night ? 'light' : 'dark');

// ---------- start ----------
function begin(first, draw) {
  try { const t = localStorage.getItem('gwo-theme'); if (t) root.dataset.theme = t; } catch {}
  resize();
  readTheme();
  new MutationObserver(() => { if (C.night !== (root.dataset.theme === 'dark')) readTheme(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  addEventListener('resize', () => { resize(); scene().resize?.(); });
  first();
  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    const dt = clamp((now - last) / 1000, 0, .1);
    last = now;
    clock += dt;
    Timeline.frame(dt);
    draw?.(dt);
    scene().frame(dt);
    requestAnimationFrame(loop);
  });
}
