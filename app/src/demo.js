// the live demo: scenes, their words, the step bar and the keys

const SCENES = [Hunt, Move, Catch, Cloud, Motor];
let ci = -1, si = 0, busy = false;
const stage = $('#stage'), scene = () => SCENES[ci];
// the part of the screen that text and margins leave free
function free() {
  if (document.body.classList.contains('bare')) return { x: 0, y: 0, w: W, h: H, wide: W > H };
  if (W > 900 && W >= H) return { x: 27 * rem(), y: 0, w: W - 27 * rem(), h: H, wide: true };
  const top = $('#words').getBoundingClientRect().bottom + 1.2 * rem();
  const low = [[$('#aside'), 1.6], [$('#run'), 3.6]].filter(([e]) => e.offsetHeight).map(([e, gap]) => e.getBoundingClientRect().top - gap * rem());
  return { x: 0, y: top, w: W, h: Math.max(9 * rem(), Math.min(H, ...low) - top), wide: false };
}

// ---------- words, the step bar ----------
function words() {
  const s = scene(), box = $('#words'), [main, more] = s.steps[si], html = `<p>${main}</p>${more ? `<p>${more}</p>` : ''}`;
  if (box.dataset.html === s.title + html) return;
  const fill = () => { box.innerHTML = `<h1>${s.title}</h1>${html}`; box.classList.remove('swap'); };
  const same = box.dataset.title === s.title;
  box.dataset.html = s.title + html;
  box.dataset.title = s.title;
  if (same && !reduced) { box.classList.add('swap'); setTimeout(fill, 160); } else fill();
}
function bar() {
  let n = 0;
  $('#bar').innerHTML = SCENES.map((s, c) => `<div style="flex:${s.steps.length};grid-template-columns:repeat(${s.steps.length},1fr)" class="${c === ci ? 'on' : ''}">${
    s.steps.map((_, k) => `<button type="button" class="block${n++ % 2 ? '' : ' ink'}${c === ci && k === si ? ' now' : ''}" data-c="${c}" data-s="${k}" aria-label="${s.name}, step ${k + 1}"></button>`).join('')
  }<button type="button" class="name" data-c="${c}" data-s="0">${s.name}</button></div>`).join('');
}
$('#bar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { show(+b.dataset.c, +b.dataset.s); b.blur(); } });

function show(c, s) {
  if (busy || !SCENES[c] || (c === ci && s === si)) return;
  const from = ci;
  if (c === ci) { si = s; scene().step(s); words(); bar(); return; }
  const swap = () => {
    if (from >= 0) SCENES[from].leave?.();
    ci = c;
    si = s;
    glCanvas.classList.toggle('off', !scene().map);
    stage.classList.toggle('map', scene().map);
    $('#aside').innerHTML = '';
    Timeline.show(false);
    ov.className = '';
    words();
    bar();
    scene().enter(s, from < 0 ? null : from);
  };
  if (from >= 0 && !(SCENES[from].map && SCENES[c].map) && !reduced) {
    busy = true;
    stage.classList.add('dip');
    setTimeout(() => { swap(); stage.classList.remove('dip'); busy = false; }, 260);
  } else swap();
}
const next = () => si < scene().steps.length - 1 ? show(ci, si + 1) : show(ci + 1, 0);
const prev = () => si > 0 ? show(ci, si - 1) : ci > 0 && show(ci - 1, SCENES[ci - 1].steps.length - 1);

// ---------- keys ----------
const KEYS = {
  r: () => scene().replay(),
  t: otherTheme,
  f: () => { try { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {}); } catch {} },
  h: () => { document.body.classList.toggle('bare'); resize(); scene().resize?.(); },
  p: () => { if (!$('#run').hidden) Timeline.toggle(); },
};
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if ((k === ' ' || k === 'Enter') && e.target.closest?.('button, a')) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
  else if (k === 'Home') show(0, 0);
  else if (k === 'End') show(SCENES.length - 1, SCENES[SCENES.length - 1].steps.length - 1);
  else if (/^[1-9]$/.test(k)) show(+k - 1, 0);
  else KEYS[k.toLowerCase()]?.();
});
$('#keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { KEYS[b.dataset.key](); b.blur(); } });

begin(() => {
  Land.init(glCanvas);
  const [c, s] = (location.hash.slice(1) || '1').split('.').map(v => Math.max(0, parseInt(v, 10) - 1 || 0));
  show(clamp(c, 0, SCENES.length - 1), s || 0);
}, dt => {
  updateCam(dt);
  ctx.clearRect(0, 0, W, H);
  if (scene().map) { if (Land.ok) Land.draw(scene().tracks?.() ?? -1); else Flat.draw(); }
});
