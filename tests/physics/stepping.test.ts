import { describe, expect, it } from 'vitest';
import { E_CHARGE, M_PROTON } from '~/physics/constants';
import {
  circleAt,
  cyclotronOmega,
  cyclotronRadius,
  eulerConstantForceRatio,
  eulerEnergyGrowth,
  kinetic,
  lorentzForce,
  run,
  speed,
  uniformEAt,
  type Body,
  type Vec3,
} from '~/physics/stepping';
import { relativeError } from '~/physics/vec';

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// a proton across a uniform E: E = 1.0e3 N/C along −y, entering along +x at 1.0e5 m/s, for 0.05 m of travel
const EY: Vec3 = [0, -1.0e3, 0];
const pE: Body = { pos: [0, 0, 0], vel: [1.0e5, 0, 0], m: M_PROTON };
const TE = 0.05 / 1.0e5;
const FE = lorentzForce(E_CHARGE, EY, [0, 0, 0]);

// a proton in a uniform B = 0.10 T along +z, moving at 1.0e5 m/s along +x: one turn
const BZ = 0.1;
const pB: Body = { pos: [0, 0, 0], vel: [1.0e5, 0, 0], m: M_PROTON };
const W = cyclotronOmega(E_CHARGE, BZ, M_PROTON);
const TB = (2 * Math.PI) / W;
const FB = lorentzForce(E_CHARGE, [0, 0, 0], [0, 0, BZ]);

describe('analytic limits', () => {
  it('a constant force: RK4 is exact; Euler has the exact velocity and the position (N − 1)/N of the exact one', () => {
    for (const N of [1, 4, 10, 37]) {
      const rk = run('rk4', pE, FE, TE, N).at(-1)!;
      const exact = uniformEAt(pE, E_CHARGE, EY, TE);
      expect(dist(rk.pos, exact)).toBeLessThan(1e-12 * Math.hypot(...exact));
      const eu = run('euler', pE, FE, TE, N).at(-1)!;
      expect(relativeError(eu.vel[1], (E_CHARGE * EY[1] * TE) / M_PROTON)).toBeLessThan(1e-12);
      expect(relativeError(eu.pos[1] / exact[1], eulerConstantForceRatio(N))).toBeLessThan(1e-12);
    }
  });

  it('the exact circle: radius mv/(qB), back to the start after one period, speed constant', () => {
    const R = cyclotronRadius(M_PROTON, 1.0e5, E_CHARGE, BZ);
    expect(relativeError(R, (M_PROTON * 1.0e5) / (E_CHARGE * BZ))).toBeLessThan(1e-15);
    expect(dist(circleAt(pB, E_CHARGE, BZ, TB), pB.pos)).toBeLessThan(1e-12 * R);
    // half a turn later the proton is 2R away, on −y (a positive charge turns clockwise seen from +z)
    const half = circleAt(pB, E_CHARGE, BZ, TB / 2);
    expect(relativeError(half[1], -2 * R)).toBeLessThan(1e-12);
    expect(Math.abs(half[0])).toBeLessThan(1e-12 * R);
  });

  it('RK4 with many steps follows the exact circle', () => {
    const path = run('rk4', pB, FB, TB, 400);
    const R = cyclotronRadius(M_PROTON, 1.0e5, E_CHARGE, BZ);
    for (const k of [50, 133, 400]) expect(dist(path[k].pos, circleAt(pB, E_CHARGE, BZ, (k * TB) / 400))).toBeLessThan(1e-8 * R);
  });
});

describe('conservation', () => {
  it('Euler in B: |v|² grows by exactly 1 + (ωΔt)² per step', () => {
    for (const N of [16, 63, 200]) {
      const path = run('euler', pB, FB, TB, N);
      const wdt = (W * TB) / N;
      expect(relativeError(kinetic(path.at(-1)!) / kinetic(pB), eulerEnergyGrowth(wdt, N))).toBeLessThan(1e-12);
    }
    // the bank's case: ωΔt = 0.10, 63 steps: 1.87
    expect(eulerEnergyGrowth(0.1, 63)).toBeCloseTo(1.87, 2);
  });

  it('RK4 in B keeps the speed far better than Euler at the same step', () => {
    const N = 32;
    const eu = run('euler', pB, FB, TB, N).at(-1)!;
    const rk = run('rk4', pB, FB, TB, N).at(-1)!;
    const v0 = speed(pB);
    expect(Math.abs(speed(rk) / v0 - 1)).toBeLessThan(1e-4);
    expect(Math.abs(speed(eu) / v0 - 1)).toBeGreaterThan(0.5);
  });
});

describe('convergence', () => {
  const R = cyclotronRadius(M_PROTON, 1.0e5, E_CHARGE, BZ);
  const err = (m: 'euler' | 'rk4', N: number) => dist(run(m, pB, FB, TB, N).at(-1)!.pos, circleAt(pB, E_CHARGE, BZ, TB)) / R;

  it('Euler is first order: doubling N halves the error after one turn (once N is large)', () => {
    const ratio = err('euler', 2000) / err('euler', 4000);
    expect(ratio).toBeGreaterThan(1.9);
    expect(ratio).toBeLessThan(2.1);
  });

  it('RK4 is fourth order: doubling N divides the error by 16', () => {
    const ratio = err('rk4', 40) / err('rk4', 80);
    expect(ratio).toBeGreaterThan(15);
    expect(ratio).toBeLessThan(17);
  });
});

describe('scaling', () => {
  it('the radius grows with the speed and falls with B; the period does not depend on the speed', () => {
    expect(relativeError(cyclotronRadius(M_PROTON, 2e5, E_CHARGE, BZ), 2 * cyclotronRadius(M_PROTON, 1e5, E_CHARGE, BZ))).toBeLessThan(1e-15);
    expect(relativeError(cyclotronRadius(M_PROTON, 1e5, E_CHARGE, 2 * BZ), 0.5 * cyclotronRadius(M_PROTON, 1e5, E_CHARGE, BZ))).toBeLessThan(1e-15);
    const fast: Body = { ...pB, vel: [3.0e5, 0, 0] };
    expect(dist(circleAt(fast, E_CHARGE, BZ, TB), fast.pos)).toBeLessThan(1e-11);
  });
});
