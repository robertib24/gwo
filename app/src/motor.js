// the DC motor of problems/dc_motor.py, with the numbers of data/dc_motor.json
const MOTOR = {
  R: 0.4, L: 2.7, J: 0.0004, B: 0.0022, Kt: 0.015, Ke: 0.05, V_max: 24,
  Ts: 0.02, Tf: 0.04, gain_min: 0.001, gain_max: 20, speed: 20, T_end: 2, load: 0.02, load_at: 1.5,
};

// exact solution of the motor equations over one controller sample, by matrix exponential
const [MOTOR_A, MOTOR_G] = (() => {
  const m = MOTOR, h = m.Ts / 64, id = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => +(i === j)));
  const M = [[-m.R / m.L, -m.Ke / m.L, 1 / m.L, 0], [m.Kt / m.J, -m.B / m.J, 0, -1 / m.J], [0, 0, 0, 0], [0, 0, 0, 0]];
  const mul = (P, Q) => P.map(r => Q[0].map((_, j) => r.reduce((s, v, k) => s + v * Q[k][j], 0)));
  let E = id, term = id;
  for (let k = 1; k < 12; k++) {
    term = mul(term, M).map(r => r.map(v => v * h / k));
    E = E.map((r, i) => r.map((v, j) => v + term[i][j]));
  }
  for (let k = 0; k < 6; k++) E = mul(E, E);
  return [[E[0][0], E[0][1], E[1][0], E[1][1]], [E[0][2], E[0][3], E[1][2], E[1][3]]];
})();

// motor and PID controller, advanced one 20 ms sample at a time
class Drive {
  constructor(K) { this.K = K; this.reset(); }
  reset() { this.i = this.w = this.I = this.D = this.e = this.v = 0; }
  sample(load = 0) {
    const m = MOTOR, [Kp, Ki, Kd] = this.K, w = this.w, i = this.i, e = m.speed - w;
    this.D = (m.Tf * this.D + Kd * (e - this.e)) / (m.Tf + m.Ts);
    const u = Kp * e + this.I + this.D, v = clamp(u, -m.V_max, m.V_max);
    if (u === v || u * e <= 0) this.I += Ki * m.Ts * e; // the integral waits while the supply is at its limit
    this.e = e;
    this.v = v;
    this.i = MOTOR_A[0] * i + MOTOR_A[1] * w + MOTOR_G[0] * v + MOTOR_G[1] * load;
    this.w = MOTOR_A[2] * i + MOTOR_A[3] * w + MOTOR_G[2] * v + MOTOR_G[3] * load;
    return w;
  }
}
// a start from rest, with a brake pulled at MOTOR.load_at when load > 0
function startUp(K, T = MOTOR.T_end, load = 0) {
  const n = Math.round(T / MOTOR.Ts) + 1, drive = new Drive(K), w = [], v = [];
  for (let k = 0; k < n; k++) {
    w.push(drive.sample(k * MOTOR.Ts >= MOTOR.load_at - 1e-9 ? load : 0));
    v.push(drive.v);
  }
  return { w, v };
}
// integral of time x |error| over a start without load, the error as a fraction of the speed step;
// the same loop as Drive, written out because the map needs thousands of these
function itae(K) {
  const { speed, V_max, Ts, Tf, T_end } = MOTOR, [a, b, c, d] = MOTOR_A, [g, , h] = MOTOR_G;
  const Kp = K[0], KiTs = K[1] * Ts, Kd = K[2] / (Tf + Ts), F = Tf / (Tf + Ts), n = Math.round(T_end / Ts);
  let i = 0, w = 0, I = 0, D = 0, old = 0, s = 0;
  for (let k = 0; k <= n; k++) {
    const e = speed - w;
    s += k * Math.abs(e);
    D = F * D + Kd * (e - old);
    const u = Kp * e + I + D, v = u > V_max ? V_max : u < -V_max ? -V_max : u;
    if (u === v || u * e <= 0) I += KiTs * e;
    old = e;
    const j = a * i + b * w + g * v;
    w = c * i + d * w + h * v;
    i = j;
  }
  s *= Ts * Ts / speed;
  return Number.isFinite(s) ? s : 1e6;
}
