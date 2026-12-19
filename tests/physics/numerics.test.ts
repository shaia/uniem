import { describe, expect, it } from 'vitest';
import { exactIntegral, partialSums, signedSum, type Profile } from '~/physics/accumulate';
import { riemann } from '~/physics/calculus';
import { K } from '~/physics/constants';
import {
  FIELD_PROFILES,
  FIELD_Q,
  bestStep,
  centralDifference,
  forwardDifference,
  observedOrder,
  richardsonError,
  runningSums,
} from '~/physics/numerics';
import { relativeError } from '~/physics/vec';

// 1/x² (the shape of a point charge's field) at x = 1: the derivative is −2
const g = (x: number) => 1 / (x * x);
const errF = (h: number) => Math.abs(forwardDifference(g, 1, h) + 2);
const errC = (h: number) => Math.abs(centralDifference(g, 1, h) + 2);
const P = FIELD_PROFILES['point-field'];

describe('analytic limits', () => {
  it('the forward difference error is ½|f″|h, the central ⅙|f‴|h², while rounding is negligible', () => {
    // f″(1) = 6, f‴(1) = −24
    expect(relativeError(errF(1e-4), 3e-4)).toBeLessThan(1e-3);
    expect(relativeError(errC(1e-3), 4e-6)).toBeLessThan(1e-3);
  });

  it('the field profile: E = kq/x², its integral kq(1/a − 1/b) = 71.9 V', () => {
    expect(relativeError(P.f(0.2), (K * FIELD_Q) / 0.04)).toBeLessThan(1e-15);
    expect(relativeError(P.F(P.b), K * FIELD_Q * (1 / 0.1 - 1 / 0.5))).toBeLessThan(1e-14);
    expect(P.F(P.b)).toBeCloseTo(71.92, 2);
    // accumulate.ts' sums work on it unchanged
    const asProfile = P as unknown as Profile;
    expect(relativeError(signedSum(asProfile, P.a, P.b, 64, 'mid'), riemann(P.f, P.a, P.b, 64, 'mid'))).toBeLessThan(1e-15);
    expect(relativeError(exactIntegral(asProfile, P.a, P.b), P.F(P.b))).toBeLessThan(1e-15);
  });
});

describe('convergence', () => {
  it('forward differences are first order, central second order', () => {
    expect(observedOrder(errF(1e-3), errF(5e-4))).toBeCloseTo(1, 1);
    expect(observedOrder(errC(1e-3), errC(5e-4))).toBeCloseTo(2, 1);
  });

  it('below the best step, rounding wins: the error grows again as h shrinks', () => {
    const hF = bestStep('forward');
    const hC = bestStep('central');
    expect(hF).toBeGreaterThan(1e-8);
    expect(hF).toBeLessThan(2e-8);
    expect(hC).toBeGreaterThan(5e-6);
    expect(hC).toBeLessThan(7e-6);
    // the central difference at 1e-12 is far worse than at 1e-5 or 1e-6
    expect(errC(1e-12)).toBeGreaterThan(100 * errC(1e-5));
    expect(errF(1e-12)).toBeGreaterThan(100 * errF(1e-7));
  });

  it('Riemann sums of the field: left first order, midpoint and trapezoid second order', () => {
    const e = (r: 'left' | 'mid' | 'trapezoid', n: number) => Math.abs(riemann(P.f, P.a, P.b, n, r) - P.F(P.b));
    expect(observedOrder(e('left', 256), e('left', 512))).toBeCloseTo(1, 1);
    expect(observedOrder(e('mid', 64), e('mid', 128))).toBeCloseTo(2, 1);
    expect(observedOrder(e('trapezoid', 64), e('trapezoid', 128))).toBeCloseTo(2, 1);
  });
});

describe('scaling', () => {
  it("Richardson's estimate: the difference of two runs over (2ᵖ − 1) is the finer run's error", () => {
    const t = (n: number) => riemann(P.f, P.a, P.b, n, 'trapezoid');
    const est = richardsonError(t(32), t(64), 2);
    expect(relativeError(est, t(64) - P.F(P.b))).toBeLessThan(0.01);
    // the bank's numbers: 2.480 and 2.420 with p = 2 give 0.0200
    expect(richardsonError(2.48, 2.42, 2)).toBeCloseTo(0.02, 10);
    expect(richardsonError(2.48, 2.42, 1)).toBeCloseTo(0.06, 10);
  });
});

describe('conservation', () => {
  it('the running sums end at the full sum for every rule, and each trapezoid adds its own area', () => {
    for (const rule of ['left', 'mid', 'trapezoid'] as const) {
      const S = runningSums(P.f, P.a, P.b, 8, rule);
      expect(S).toHaveLength(9);
      expect(relativeError(S[8], riemann(P.f, P.a, P.b, 8, rule))).toBeLessThan(1e-12);
    }
    const dx = (P.b - P.a) / 8;
    const T = runningSums(P.f, P.a, P.b, 8, 'trapezoid');
    expect(relativeError(T[1], 0.5 * (P.f(P.a) + P.f(P.a + dx)) * dx)).toBeLessThan(1e-12);
    // the left and midpoint rules agree with accumulate.ts's partialSums, which the older figure modes used
    const prof = P as unknown as Profile;
    for (const rule of ['left', 'mid'] as const) {
      const A = runningSums(P.f, P.a, 0.4, 8, rule);
      const B = partialSums(prof, P.a, 0.4, 8, rule);
      A.forEach((v, k) => expect(Math.abs(v - B[k])).toBeLessThan(1e-12 * Math.abs(B[8])));
    }
  });
});
