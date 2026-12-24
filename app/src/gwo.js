// ports of optim/gwo.py and optim/perturb_observe.py; tests/test_app.py compares them with the Python code

class Pack {
  constructor({ cost, lb, ub, n = 20, iters = 60, seed = 1, useC = true, start, keep = false }) {
    Object.assign(this, { cost, lb, ub, n, iters, useC, keep });
    this.rand = rng(seed);
    this.X = Array.from({ length: n }, () => start ? start(this.rand) : lb.map((l, j) => l + this.rand() * (ub[j] - l)));
    this.f = this.X.map(cost);
    const first = [...this.f.keys()].sort((a, b) => this.f[a] - this.f[b]).slice(0, 3);
    this.lead = first.map(i => this.X[i].slice());
    this.leadF = first.map(i => this.f[i]);
    this.t = 1;
  }
  get done() { return this.t >= this.iters; }
  get a() { return 2 * (1 - (this.t - 1) / this.iters); }
  step() {
    const a = this.a;
    // told: the three suggestions behind each wolf's new position, used: the leaders who made them
    this.used = this.keep && this.lead.map(p => p.slice());
    this.told = this.keep && this.X.map(() => [[], [], []]);
    this.X = this.X.map((x, i) => x.map((xj, j) => {
      let sum = 0;
      for (let l = 0; l < 3; l++) {
        const p = this.lead[l][j], A = a * (2 * this.rand() - 1), C = this.useC ? 2 * this.rand() : 1, q = p - A * Math.abs(C * p - xj);
        if (this.keep) this.told[i][l][j] = q;
        sum += q;
      }
      return clamp(sum / 3, this.lb[j], this.ub[j]);
    }));
    this.f = this.X.map(this.cost);
    // as in the authors' GWO.m: one wolf at a time, and a new alpha does not push the old one down to beta
    const L = this.leadF;
    this.X.forEach((x, i) => {
      const f = this.f[i];
      if (f < L[0]) { this.lead[0] = x.slice(); L[0] = f; }
      if (L[0] < f && f < L[1]) { this.lead[1] = x.slice(); L[1] = f; }
      if (L[0] < f && L[1] < f && f < L[2]) { this.lead[2] = x.slice(); L[2] = f; }
    });
    this.t++;
  }
}

// every iteration of a run
function record(opts) {
  const p = new Pack(opts), frames = [];
  const snap = () => frames.push({ X: p.X, lead: p.lead.map(v => v.slice()), leadF: p.leadF.slice(), a: p.a, told: p.told, used: p.used });
  snap();
  while (!p.done) { p.step(); snap(); }
  return frames;
}

const D_MIN = 0.05, D_MAX = 0.85, TICK = 0.035;

class PerturbObserve {
  constructor(d0, size = 0.02) { this.d = d0; this.size = size; this.dir = 1; this.p = null; }
  tick(measure) {
    const d = clamp(this.d + this.dir * this.size, D_MIN, D_MAX), p = measure(d);
    if (this.p !== null && p <= this.p) this.dir = -this.dir;
    this.d = d;
    this.p = p;
    return { d, p };
  }
}

// GWO as an MPPT controller: one duty cycle measured per tick, 5 wolves x 20 iterations per search,
// then hold the best duty cycle until the power moves by more than 5 %, wait for it to settle, search again
class GwoTracker {
  constructor(seed = 1, n = 5, iters = 20) { Object.assign(this, { seed, n, iters }); this.search(); }
  search() {
    this.mode = 'search';
    this.rand = rng(this.seed++);
    this.X = Array.from({ length: this.n }, () => D_MIN + this.rand() * (D_MAX - D_MIN));
    this.P = [];
    this.t = 0;
    this.lead = null;
  }
  get d() { return this.mode === 'search' ? this.X[this.P.length] : this.hold; }
  tick(measure) {
    const d = this.d, p = measure(d);
    if (this.mode === 'search') {
      this.P.push(p);
      if (this.P.length === this.n) this.advance();
    } else if (this.mode === 'hold') {
      if (this.ref === null) this.ref = p;
      else if (Math.abs(p - this.ref) > 0.05 * this.ref) { this.mode = 'settle'; this.calm = 0; }
    } else {
      this.calm = Math.abs(p - this.last) < 0.003 * Math.max(p, 1) ? this.calm + 1 : 0;
      if (this.calm >= 6) this.search();
    }
    this.last = p;
    return { d, p };
  }
  advance() {
    const X = this.X, P = this.P;
    if (!this.lead) {
      const top = [...P.keys()].sort((i, j) => P[j] - P[i]).slice(0, 3);
      this.lead = top.map(i => X[i]);
      this.leadP = top.map(i => P[i]);
    } else {
      const L = this.leadP;
      X.forEach((x, i) => {
        const p = P[i];
        if (p > L[0]) { this.lead[0] = x; L[0] = p; }
        if (L[0] > p && p > L[1]) { this.lead[1] = x; L[1] = p; }
        if (L[0] > p && L[1] > p && p > L[2]) { this.lead[2] = x; L[2] = p; }
      });
    }
    this.t++;
    if (this.t >= this.iters) {
      this.mode = 'hold';
      this.hold = this.lead[0];
      this.ref = null;
      return;
    }
    const a = 2 * (1 - (this.t - 1) / this.iters);
    this.X = X.map(x => {
      let sum = 0;
      for (const q of this.lead) {
        const A = a * (2 * this.rand() - 1), C = 2 * this.rand();
        sum += q - A * Math.abs(C * q - x);
      }
      return clamp(sum / 3, D_MIN, D_MAX);
    });
    this.P = [];
  }
}
