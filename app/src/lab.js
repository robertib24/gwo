// the lab: three experiments to play with, their controls and the keys

const SCENES = [PackBench, PanelBench, WifiBench];
let ci = -1;
const scene = () => SCENES[ci];
const free = () => ({ x: 0, y: 0, w: W, h: H, wide: innerWidth > 900 && innerWidth >= innerHeight });

const Knob = {
  scale: (key, label, lo, hi, step, value, unit = '') => `<label class="scale"><span>${label}</span><output data-unit="${unit}">${value}${unit}</output><input type="range" name="${key}" min="${lo}" max="${hi}" step="${step}" value="${value}"></label>`,
  choice: (key, label, options, on) => `<fieldset class="choice"><legend>${label}</legend>${options.map(([v, t]) => `<label><input type="radio" name="${key}" value="${v}"${String(v) === String(on) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`,
  tick: (key, label, on) => `<label class="tick"><input type="checkbox" name="${key}"${on ? ' checked' : ''}><span>${label}</span></label>`,
  acts: list => `<div class="acts">${list.map(([key, label]) => `<button type="button" data-act="${key}">${label}</button>`).join('')}</div>`,
};
const knobs = $('#knobs');
for (const type of ['input', 'change']) knobs.addEventListener(type, e => {
  const t = e.target, out = t.closest('.scale')?.querySelector('output');
  if (out) out.textContent = t.value + out.dataset.unit;
  scene().knob(t.name, t.type === 'checkbox' ? t.checked : t.value, type === 'change');
});
knobs.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) scene().act(b.dataset.act); });
knobs.addEventListener('submit', e => e.preventDefault());
$('#facts').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) scene().act(b.dataset.act); });

// writes text only where it changed; cells are found by their data-f
function fact(key, html) {
  const el = document.querySelector(`#facts [data-f="${key}"]`);
  if (el && el.dataset.v !== html) { el.innerHTML = html; el.dataset.v = html; }
}
function words(first, second = '') {
  const [h, p, q] = $('#words').children;
  h.textContent = scene().title;
  p.innerHTML = first;
  q.innerHTML = second;
}

function show(c) {
  if (c === ci || !SCENES[c]) return;
  ci = c;
  $('#bar').innerHTML = SCENES.map((s, n) => `<div style="flex:1;grid-template-columns:1fr"><button type="button" class="block${n % 2 ? '' : ' ink'}${n === c ? ' now' : ''}" data-c="${n}" aria-label="${s.title}"></button><button type="button" class="name" data-c="${n}">${s.title}</button></div>`).join('');
  $('#bar').children[c].className = 'on';
  $('#view').style.setProperty('--shape', scene().shape);
  knobs.innerHTML = scene().knobs();
  knobs.style.cssText = scene().columns || '';
  $('#facts').innerHTML = scene().table();
  resize();
  scene().enter();
  try { history.replaceState(null, '', `#${c + 1}`); } catch {}
}
$('#bar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.c); });

const KEYS = { t: otherTheme, p: () => Timeline.toggle(), ' ': () => Timeline.toggle(), r: () => scene().act('again') };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.key === ' ' && e.target.closest?.('button, a, input'))) return;
  if (/^[1-3]$/.test(e.key)) show(+e.key - 1);
  else if (KEYS[e.key.toLowerCase()]) { e.preventDefault(); KEYS[e.key.toLowerCase()](); }
});
$('#keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) KEYS[b.dataset.key](); });
// on a phone the page scrolls under a finger unless the finger holds something on the map
ov.addEventListener('touchstart', e => { if (scene().held != null) e.preventDefault(); }, { passive: false });
new ResizeObserver(() => resize()).observe(ov);

begin(() => show(clamp((parseInt(location.hash.slice(1), 10) || 1) - 1, 0, 2)), () => ctx.clearRect(0, 0, W, H));
