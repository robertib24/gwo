// the solar panel: one string pair with bypass diodes, fitted to the simulated points by app/fit_panel.py

const PV = {
  D: [0.05,0.07,0.09,0.11,0.13,0.15,0.17,0.19,0.21,0.23,0.25,0.27,0.29,0.31,0.33,0.35,0.37,0.39,0.41,0.43,0.45,0.47,0.49,0.51,0.53,0.55,0.57,0.59,0.61,0.63,0.65,0.67,0.69,0.71,0.73,0.75,0.77,0.79,0.81,0.83,0.85],
  V: [20.36,20.34,20.24,20.14,20.02,19.88,19.78,19.63,19.46,19.22,18.97,18.61,18.22,17.70,17.06,16.14,15.25,14.36,13.53,12.70,11.90,11.13,10.37,9.65,8.94,8.28,7.64,7.02,6.38,5.85,5.30,4.75,4.25,3.81,3.33,2.94,2.53,2.17,1.86,1.56,1.27],
  I: [4.225,4.387,4.566,4.746,4.934,5.144,5.345,5.565,5.777,6.015,6.233,6.468,6.676,6.861,6.993,7.075,7.103,7.137,7.168,7.193,7.215,7.236,7.252,7.268,7.282,7.294,7.305,7.309,7.316,7.320,7.326,7.331,7.332,7.335,7.336,7.336,7.336,7.336,7.336,7.336,7.337],
};
const PANEL = { Iph: 7.38064, I0: 9.48124e-08, n: 1.28339, Rs: 0.017918, Rsh: 77.3937 }; // from app/fit_panel.py
const VT = 0.025693, VBYP = 0.5;
const logR = PV.D.map((_, k) => Math.log(PV.V[k] / PV.I[k]));

function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return lerp(ys[lo], ys[hi], (x - xs[lo]) / (xs[hi] - xs[lo]));
}

function stringV(I, G) {
  // one 18-cell string carrying current I at irradiance G; its bypass diode clamps the voltage at -0.5 V
  const a = PANEL.n * 18 * VT, rs = PANEL.Rs / 2, rsh = PANEL.Rsh / 2, iph = PANEL.Iph * G / 1000;
  let lo = -rsh * (I + 1), hi = 40 * a;
  for (let k = 0; k < 50; k++) {
    const u = (lo + hi) / 2;
    if (iph - I - PANEL.I0 * Math.expm1(u / a) - u / rsh > 0) lo = u; else hi = u;
  }
  return Math.max((lo + hi) / 2 - I * rs, -VBYP);
}

// each string's voltage is tabulated against current once per irradiance, so a whole P(D) curve costs ~1 ms
const I_TOP = 8, I_STEPS = 400;
const tables = new Map();
function stringTable(G) {
  const key = Math.round(G);
  if (!tables.has(key)) {
    if (tables.size > 3000) tables.clear();
    tables.set(key, Float64Array.from({ length: I_STEPS + 1 }, (_, k) => stringV(k * I_TOP / I_STEPS, key)));
  }
  return tables.get(key);
}
function voltage(table, I) {
  const x = I / I_TOP * I_STEPS, k = Math.min(I_STEPS - 1, Math.floor(x));
  return lerp(table[k], table[k + 1], x - k);
}
const DGRID = Array.from({ length: 161 }, (_, k) => D_MIN + k * 0.005);
const RGRID = DGRID.map(d => Math.exp(interp(d, PV.D, logR)));
function powerCurve(Ga, Gb) {
  const ta = stringTable(Ga), tb = stringTable(Gb);
  return RGRID.map(r => {
    let lo = 0, hi = I_TOP;
    for (let k = 0; k < 44; k++) {
      const i = (lo + hi) / 2;
      if (voltage(ta, i) + voltage(tb, i) - i * r > 0) lo = i; else hi = i;
    }
    const i = (lo + hi) / 2;
    return i * i * r;
  });
}
const powerAt = (curve, d) => interp(d, DGRID, curve);

// the cloud: its shadow starts at `edge` (in cell widths from the left side of the panel), is 8 cells long and fades
// over 2w at both ends; the most shaded cell of a string sets that string's current, so it sets the string's irradiance
const CLOUD_W = 2.5, CLOUD_LEN = 8;
const lightAt = (x, edge, k) => 1 - k * smooth((x - edge + CLOUD_W) / (2 * CLOUD_W)) * smooth((edge + CLOUD_LEN - x + CLOUD_W) / (2 * CLOUD_W));
const irradiance = (edge, k) => [
  1000 * Math.min(lightAt(0.5, edge, k), lightAt(1.5, edge, k)),
  1000 * Math.min(lightAt(2.5, edge, k), lightAt(3.5, edge, k)),
];
