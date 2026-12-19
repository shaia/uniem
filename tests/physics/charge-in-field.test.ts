import { describe, expect, it } from 'vitest';
import { E_CHARGE, M_ELECTRON, M_PROTON } from '~/physics/constants';
import {
  beamY,
  crtPath,
  deflection,
  ellipticK,
  fromRest,
  pairAngularSpeed,
  pairForces,
  pairInertia,
  pairOmega0,
  pairPeriod,
  pairPositions,
  pairTorque,
  pairTorqueAbout,
  positionAtTime,
  swingPeriodNumeric,
  swingStep,
  uniformFieldForce,
  type CrtGeometry,
  type Pair,
  type Swing,
} from '~/physics/charge-in-field';
import { rk4Step, type Body } from '~/physics/motion';
import { len3, relativeError } from '~/physics/vec';

const GEO: CrtGeometry = { plateLength: 0.06, halfGap: 0.02, screenDistance: 0.12 };

describe('analytic limit: the cathode-ray tube', () => {
  it('the screen spot follows the textbook formula Y = (qEL/mv²)(L/2 + D)', () => {
    const q = -E_CHARGE;
    const E = 5000;
    const v = 2e7;
    const r = crtPath(q, M_ELECTRON, E, v, GEO);
    const expected = ((q * E * GEO.plateLength) / (M_ELECTRON * v * v)) * (GEO.plateLength / 2 + GEO.screenDistance);
    expect(r.outcome).toBe('screen');
    expect(relativeError(r.yScreen, expected)).toBeLessThan(1e-12);
  });

  it('the figure default (electron, 2·10⁷ m/s, 5·10³ N/C down) lands 1.98 cm above the centre', () => {
    // recomputed for uniem's constants (e = 1.6e-19, m_e = 9.11e-31): slope 0.1317, Y = 0.1317 · 0.15 m
    const r = crtPath(-E_CHARGE, M_ELECTRON, -5000, 2e7, GEO);
    expect(relativeError(r.slope, 0.131723)).toBeLessThan(1e-5);
    expect(relativeError(r.yScreen, 0.0197585)).toBeLessThan(1e-5);
    expect(relativeError(r.yExit, 0.00395170)).toBeLessThan(1e-5);
  });

  it('the exit point agrees with the deflection formula y = qEL²/(2mv²)', () => {
    const r = crtPath(E_CHARGE, M_PROTON, 3000, 5e5, GEO);
    const y = (E_CHARGE * 3000 * GEO.plateLength ** 2) / (2 * M_PROTON * 5e5 * 5e5);
    expect(relativeError(r.yExit, y)).toBeLessThan(1e-12);
    expect(relativeError(r.yExit, deflection(E_CHARGE, M_PROTON, 3000, 5e5, GEO.plateLength))).toBeLessThan(1e-15);
  });

  it('with no field the beam goes straight to the centre of the screen', () => {
    const r = crtPath(-E_CHARGE, M_ELECTRON, 0, 2e7, GEO);
    expect(Math.abs(r.yScreen)).toBe(0);
    expect(Math.abs(beamY(-E_CHARGE, M_ELECTRON, 0, 2e7, GEO, 0.1))).toBe(0);
  });

  it('after the plates the path is the tangent line from the exit point, which crosses the axis at L/2', () => {
    const r = crtPath(-E_CHARGE, M_ELECTRON, 4000, 2e7, GEO);
    const xBack = GEO.plateLength - r.yExit / r.slope;
    expect(relativeError(xBack, GEO.plateLength / 2)).toBeLessThan(1e-12);
  });

  it('an electron is pushed against the field, a proton along it', () => {
    expect(crtPath(-E_CHARGE, M_ELECTRON, 3000, 2e7, GEO).yScreen).toBeLessThan(0);
    expect(crtPath(-E_CHARGE, M_ELECTRON, -3000, 2e7, GEO).yScreen).toBeGreaterThan(0);
    expect(crtPath(E_CHARGE, M_PROTON, 3000, 5e5, GEO).yScreen).toBeGreaterThan(0);
  });

  it('a beam that would leave the gap is stopped at the plate where y(x) = half-gap', () => {
    const r = crtPath(-E_CHARGE, M_ELECTRON, 10000, 1e7, GEO);
    expect(r.outcome).toBe('plate');
    expect(Number.isNaN(r.yScreen)).toBe(true);
    expect(r.xHit).toBeLessThan(GEO.plateLength);
    expect(relativeError(Math.abs(deflection(-E_CHARGE, M_ELECTRON, 10000, 1e7, r.xHit)), GEO.halfGap)).toBeLessThan(1e-12);
    expect(r.yHit).toBe(-GEO.halfGap); // an electron in an upward field hits the lower plate
  });

  it('equal time marks: equal x steps, y steps 1 : 3 : 5 (a projectile)', () => {
    const dt = 1e-10;
    const p = [1, 2, 3, 4].map((k) => positionAtTime(-E_CHARGE, M_ELECTRON, 2000, 2e7, k * dt));
    const dx = p.map((c, i) => c[0] - (i ? p[i - 1][0] : 0));
    const dy = p.map((c, i) => c[1] - (i ? p[i - 1][1] : 0));
    expect(relativeError(dx[3], dx[0])).toBeLessThan(1e-12);
    expect(relativeError(dy[1] / dy[0], 3)).toBeLessThan(1e-12);
    expect(relativeError(dy[2] / dy[0], 5)).toBeLessThan(1e-12);
  });

  it('released from rest: t = √(2s/a), v = √(2as), and ½mv² = |qE|s', () => {
    const r = fromRest(-E_CHARGE, M_ELECTRON, 1.2e4, 0.02);
    const a = (E_CHARGE * 1.2e4) / M_ELECTRON;
    expect(relativeError(r.time, Math.sqrt(0.04 / a))).toBeLessThan(1e-14);
    expect(relativeError(0.5 * M_ELECTRON * r.speed ** 2, E_CHARGE * 1.2e4 * 0.02)).toBeLessThan(1e-14);
  });
});

describe('analytic limit: a pair of opposite charges in a uniform field', () => {
  const P: Pair = { q: 3e-9, d: 0.08, mPlus: 1e-3, mMinus: 1e-3 };

  it('the net force is zero and the torque is qdE·sin θ, turning the rod toward the field', () => {
    const f = pairForces(P.q, [2e4, 0]);
    expect(f.net[0]).toBe(0);
    expect(f.net[1]).toBe(0);
    for (const th of [0.3, 1, Math.PI / 2, 2.5]) {
      expect(relativeError(pairTorqueAbout(P, th, [2e4, 0], [0, 0]), -P.q * P.d * 2e4 * Math.sin(th))).toBeLessThan(1e-12);
      expect(pairTorque(P.q, P.d, 2e4, th)).toBeLessThan(0); // clockwise, toward θ = 0
    }
    expect(Math.abs(pairTorque(P.q, P.d, 2e4, 0))).toBe(0);
    expect(Math.abs(pairTorque(P.q, P.d, 2e4, Math.PI))).toBeLessThan(1e-20);
  });

  it('the couple has the same torque about every point, and in a field at any angle it is (p × E)_z', () => {
    const E: [number, number] = [1.5e4, -0.8e4];
    const th = 0.7;
    const ref = pairTorqueAbout(P, th, E, [0, 0]);
    for (const about of [[0.3, -0.2], [-1, 4], [0.04, 0]] as [number, number][]) {
      expect(relativeError(pairTorqueAbout(P, th, E, about), ref)).toBeLessThan(1e-12);
    }
    const p = [P.q * P.d * Math.cos(th), P.q * P.d * Math.sin(th)];
    expect(relativeError(ref, p[0] * E[1] - p[1] * E[0])).toBeLessThan(1e-12);
  });

  it('equal masses: the centre of mass is the midpoint, I = md²/2 and ω₀² = 2qE/(md)', () => {
    const { plus, minus } = pairPositions(P, 0.4);
    expect(Math.abs(plus[0] + minus[0])).toBeLessThan(1e-17);
    expect(relativeError(pairInertia(P), (P.mPlus * P.d ** 2) / 2)).toBeLessThan(1e-14);
    expect(relativeError(pairOmega0(P, 2e4) ** 2, (2 * P.q * 2e4) / (P.mPlus * P.d))).toBeLessThan(1e-14);
    // the figure's pair: q = 3 nC, d = 8 cm, m = 1 g, E = 2·10⁴ N/C → ω₀² = 1.5 s⁻², T₀ = 5.13 s
    expect(relativeError(pairOmega0(P, 2e4) ** 2, 1.5)).toBeLessThan(1e-12);
  });

  it('a very heavy −q end is a pivot: ω₀² → qE/(m₊d), a pendulum of length d', () => {
    const heavy: Pair = { ...P, mMinus: 1e6 };
    expect(relativeError(pairOmega0(heavy, 2e4) ** 2, (P.q * 2e4) / (P.mPlus * P.d))).toBeLessThan(1e-8);
  });

  it('small swings have the period 2π/ω₀; large ones are slower', () => {
    const w0 = pairOmega0(P, 2e4);
    expect(relativeError(pairPeriod(w0, 1e-4), (2 * Math.PI) / w0)).toBeLessThan(1e-8);
    expect(pairPeriod(w0, Math.PI / 2)).toBeGreaterThan((2 * Math.PI) / w0);
    // K(sin 45°) = 1.854075 (tables); T(90°)/T₀ = 1.180341
    expect(relativeError(ellipticK(Math.SQRT1_2), 1.8540747)).toBeLessThan(1e-7);
    expect(ellipticK(1)).toBe(Infinity); // released at the unstable equilibrium it never comes back
    expect(relativeError(pairPeriod(w0, Math.PI / 2) / ((2 * Math.PI) / w0), 1.1803406)).toBeLessThan(1e-7);
  });

  it('released from rest at 90°, each ball passes θ = 0 at v = √(qEd/m) (equal masses)', () => {
    const w = pairAngularSpeed(P, 2e4, Math.PI / 2, 0);
    expect(relativeError((w * P.d) / 2, Math.sqrt((P.q * 2e4 * P.d) / P.mPlus))).toBeLessThan(1e-14);
    expect(pairAngularSpeed(P, 2e4, 0.5, 0.8)).toBe(0); // beyond the turning point
  });
});

describe('analytic limit: integrating F = qE step by step', () => {
  it('rk4Step under F = qE reproduces the parabola y = qEx²/(2mv²) inside the plates', () => {
    const q = -E_CHARGE;
    const E = 3000;
    const v = 2e7;
    let b: Body = { pos: [0, 0, 0], vel: [v, 0, 0], m: M_ELECTRON };
    const F = uniformFieldForce(q, [0, E, 0]);
    const dt = GEO.plateLength / v / 600;
    let t = 0;
    while (b.pos[0] < GEO.plateLength) {
      b = rk4Step(b, F, t, dt);
      t += dt;
    }
    expect(relativeError(b.pos[1], beamY(q, M_ELECTRON, E, v, GEO, b.pos[0]))).toBeLessThan(1e-9);
  });
});

/**
 * An independent model of the pair: two point bodies in the plane, each pushed by its own ±qE, held at distance d
 * by the tension T of a light rigid rod. With r = r₊ − r₋ the constraint r·r̈ + |ṙ|² = 0 fixes
 * T = (q r·E + μ|ṙ|²)/|r|. Nothing here uses pairInertia, pairOmega0 or the pendulum equation.
 */
function twoBodySwing(P: Pair, E: number, theta0: number, dt: number, tMax: number) {
  const M = P.mPlus + P.mMinus;
  const mu = (P.mPlus * P.mMinus) / M;
  // state: x₊, y₊, x₋, y₋, vx₊, vy₊, vx₋, vy₋; the centre of mass at the origin, at rest
  const rx = P.d * Math.cos(theta0);
  const ry = P.d * Math.sin(theta0);
  let s = [(P.mMinus / M) * rx, (P.mMinus / M) * ry, -(P.mPlus / M) * rx, -(P.mPlus / M) * ry, 0, 0, 0, 0];
  const deriv = (u: number[]) => {
    const r = [u[0] - u[2], u[1] - u[3]];
    const rv = [u[4] - u[6], u[5] - u[7]];
    const rl = Math.hypot(r[0], r[1]);
    const T = (P.q * r[0] * E + mu * (rv[0] ** 2 + rv[1] ** 2)) / rl;
    const n = [r[0] / rl, r[1] / rl];
    return [
      u[4], u[5], u[6], u[7],
      (P.q * E - T * n[0]) / P.mPlus, (-T * n[1]) / P.mPlus,
      (-P.q * E + T * n[0]) / P.mMinus, (T * n[1]) / P.mMinus,
    ];
  };
  const add = (u: number[], k: number[], h: number) => u.map((x, i) => x + h * k[i]);
  const angle = (u: number[]) => Math.atan2(u[1] - u[3], u[0] - u[2]);
  let cmDrift = 0;
  const downCrossings: number[] = [];
  let prev = angle(s);
  for (let t = 0; t < tMax; t += dt) {
    const k1 = deriv(s);
    const k2 = deriv(add(s, k1, dt / 2));
    const k3 = deriv(add(s, k2, dt / 2));
    const k4 = deriv(add(s, k3, dt));
    s = s.map((x, i) => x + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    const th = angle(s);
    if (prev > 0 && th <= 0) downCrossings.push(t + (dt * prev) / (prev - th));
    prev = th;
    const cm = [(P.mPlus * s[0] + P.mMinus * s[2]) / M, (P.mPlus * s[1] + P.mMinus * s[3]) / M];
    cmDrift = Math.max(cmDrift, Math.hypot(cm[0], cm[1]));
  }
  return { cmDrift, period: downCrossings[1] - downCrossings[0] };
}

describe('conservation', () => {
  it('an electron between the plates keeps ½mv² − qE·y constant at every RK4 step', () => {
    const q = -E_CHARGE;
    const E = 3000;
    const v = 2e7;
    let b: Body = { pos: [0, 0, 0], vel: [v, 0, 0], m: M_ELECTRON };
    const F = uniformFieldForce(q, [0, E, 0]);
    const energy = (x: Body) => 0.5 * M_ELECTRON * len3(x.vel) ** 2 - q * E * x.pos[1];
    const e0 = energy(b);
    const dt = GEO.plateLength / v / 200;
    let worst = 0;
    for (let i = 0, t = 0; i < 200; i++, t += dt) {
      b = rk4Step(b, F, t, dt);
      worst = Math.max(worst, relativeError(energy(b), e0));
    }
    expect(worst).toBeLessThan(1e-12);
    // and the beam did gain energy: the conservation is not trivially K = const
    expect(relativeError(0.5 * M_ELECTRON * len3(b.vel) ** 2, 0.5 * M_ELECTRON * v * v)).toBeGreaterThan(1e-4);
  });

  it('the swing keeps ½Iω² − qEd·cos θ constant over ten periods', () => {
    const P: Pair = { q: 3e-9, d: 0.08, mPlus: 1e-3, mMinus: 1e-3 };
    const E = 2e4;
    const w0 = pairOmega0(P, E);
    const I = pairInertia(P);
    const energy = (s: Swing) => 0.5 * I * s.omega ** 2 - P.q * E * P.d * Math.cos(s.theta);
    let s: Swing = { theta: (170 * Math.PI) / 180, omega: 0 };
    const e0 = energy(s);
    const dt = 1e-3;
    const n = Math.round((10 * pairPeriod(w0, s.theta)) / dt);
    for (let i = 0; i < n; i++) s = swingStep(s, w0, dt);
    expect(relativeError(energy(s), e0)).toBeLessThan(1e-6);
  });

  it('an unequal pair (two bodies on a rod): the centre of mass stays put, and the 10° period is 3.855 s as I = μd² says', () => {
    // lesson 1.5 example 6: q = 8 nC, d = 6 cm, m₊ = 1 g, m₋ = 3 g, E = 1.5·10⁴ N/C → μ = 0.75 g, T₀ = 3.848 s,
    // and at 10° the finite-amplitude period 4K(sin 5°)/ω₀ = 3.855 s
    const P: Pair = { q: 8e-9, d: 0.06, mPlus: 1e-3, mMinus: 3e-3 };
    const E = 1.5e4;
    const th0 = (10 * Math.PI) / 180;
    const r = twoBodySwing(P, E, th0, 1e-3, 9);
    expect(r.cmDrift / P.d).toBeLessThan(1e-12);
    expect(relativeError(r.period, pairPeriod(pairOmega0(P, E), th0))).toBeLessThan(1e-6);
    expect(relativeError(r.period, 3.855)).toBeLessThan(2e-4);
  });

  it('as θ₀ → 0 the two-body period approaches 2π√(I/(pE)), the gap shrinking as θ₀²', () => {
    const P: Pair = { q: 8e-9, d: 0.06, mPlus: 1e-3, mMinus: 3e-3 };
    const E = 1.5e4;
    // I about the centre of mass from the positions of the two masses, p = qd
    const M = P.mPlus + P.mMinus;
    const I = P.mPlus * ((P.mMinus / M) * P.d) ** 2 + P.mMinus * ((P.mPlus / M) * P.d) ** 2;
    const T0 = 2 * Math.PI * Math.sqrt(I / (P.q * P.d * E));
    const gaps = [20, 10, 5].map((deg) => relativeError(twoBodySwing(P, E, (deg * Math.PI) / 180, 1e-3, 9).period, T0));
    expect(gaps[2]).toBeLessThan(5e-4);
    expect(gaps[0] / gaps[1]).toBeGreaterThan(3.5);
    expect(gaps[1] / gaps[2]).toBeGreaterThan(3.5);
  });
});

describe('scaling', () => {
  const base = crtPath(-E_CHARGE, M_ELECTRON, 2000, 2e7, GEO);
  it('double the field, double the deflection', () => {
    expect(relativeError(crtPath(-E_CHARGE, M_ELECTRON, 4000, 2e7, GEO).yScreen, 2 * base.yScreen)).toBeLessThan(1e-12);
  });
  it('double the speed, a quarter of the deflection', () => {
    expect(relativeError(crtPath(-E_CHARGE, M_ELECTRON, 2000, 4e7, GEO).yScreen, base.yScreen / 4)).toBeLessThan(1e-12);
  });
  it('a proton at the same speed deflects m_e/m_p of an electron, in the opposite direction', () => {
    const p = crtPath(E_CHARGE, M_PROTON, 2000, 2e7, GEO);
    expect(relativeError(p.yScreen, -base.yScreen * (M_ELECTRON / M_PROTON))).toBeLessThan(1e-12);
  });
  it('at equal kinetic energy the deflection does not depend on the mass', () => {
    const ek = 0.5 * M_ELECTRON * 2e7 ** 2;
    const vp = Math.sqrt((2 * ek) / M_PROTON);
    expect(relativeError(crtPath(E_CHARGE, M_PROTON, 2000, vp, GEO).yScreen, -base.yScreen)).toBeLessThan(1e-12);
  });
  it('the small-swing frequency grows as √E and falls as 1/√d', () => {
    const P: Pair = { q: 3e-9, d: 0.08, mPlus: 1e-3, mMinus: 1e-3 };
    expect(relativeError(pairOmega0(P, 8e4), 2 * pairOmega0(P, 2e4))).toBeLessThan(1e-14);
    expect(relativeError(pairOmega0({ ...P, d: 0.32 }, 2e4), pairOmega0(P, 2e4) / 2)).toBeLessThan(1e-14);
  });
});

describe('convergence', () => {
  it('the RK4 period approaches 4K(sin(θ₀/2))/ω₀, its error falling about 16-fold per halving of dt', () => {
    const w0 = 1.2247;
    const th0 = (170 * Math.PI) / 180;
    const exact = pairPeriod(w0, th0);
    const errs = [0.08, 0.04, 0.02].map((dt) => relativeError(swingPeriodNumeric(w0, th0, dt), exact));
    expect(errs[2]).toBeLessThan(1e-5);
    expect(errs[0] / errs[1]).toBeGreaterThan(8);
    expect(errs[1] / errs[2]).toBeGreaterThan(8);
  });
});
