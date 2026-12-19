import { describe, expect, it } from 'vitest';
import { E_CHARGE, G_NEWTON, K, M_EARTH, M_MOON, M_PROTON } from '~/physics/constants';
import {
  balanceChargeToMass,
  balanceFraction,
  D_EARTH_MOON,
  electricForce,
  excessCharge,
  forcesAt,
  pairRatio,
  sameFractionRatio,
  type PairName,
} from '~/physics/forcescale';
import { electricToGravityRatio } from '~/physics/coulomb';
import { relativeError } from '~/physics/vec';

// Every expected number was computed by .scratch/ch0/0-1/lesson.ts with src/physics/constants.ts.
// No convergence or conservation category: the model is algebraic and static.

describe('analytic limits: the ratios of the lesson', () => {
  it('two protons 1.24e36, electron and proton 2.27e39, two electrons 4.16e42', () => {
    expect(relativeError(pairRatio('pp'), 1.237e36)).toBeLessThan(1e-3);
    expect(relativeError(pairRatio('ep'), 2.268e39)).toBeLessThan(1e-3);
    expect(relativeError(pairRatio('ee'), 4.158e42)).toBeLessThan(1e-3);
  });

  it('two protons 1 fm apart repel with 230 N, and attract gravitationally with 1.86e-34 N', () => {
    const { fe, fg } = forcesAt('pp', 1e-15);
    expect(relativeError(fe, 230.1)).toBeLessThan(1e-3);
    expect(relativeError(fg, 1.86e-34)).toBeLessThan(1e-3);
  });

  it('equal fractions balance at f = 1.80e-18, and ke²/(4Gm_p²) = 3.09e35', () => {
    expect(relativeError(sameFractionRatio(1), 3.093e35)).toBeLessThan(1e-3);
    expect(relativeError(balanceFraction(), 1.798e-18)).toBeLessThan(1e-3);
    expect(relativeError(sameFractionRatio(balanceFraction()), 1)).toBeLessThan(1e-12);
  });

  it('identical bodies feel equal forces at q/m = √(G/k) = 8.61e-11 C/kg; a proton is (e/m_p)/(√(G/k)) = √(1.24e36) above it', () => {
    expect(relativeError(balanceChargeToMass(), 8.614e-11)).toBeLessThan(1e-3);
    expect(relativeError((E_CHARGE / M_PROTON / balanceChargeToMass()) ** 2, pairRatio('pp'))).toBeLessThan(1e-12);
  });

  it('a neutral Earth and Moon (f = 0) feel gravity only: 1.98e20 N at the mean distance', () => {
    const { fe, fg } = forcesAt('bodies', D_EARTH_MOON, 0);
    expect(fe).toBe(0);
    expect(relativeError(fg, 1.985e20)).toBeLessThan(1e-3);
  });
});

describe('scaling', () => {
  const pairs: PairName[] = ['pp', 'ep', 'ee'];

  it('both forces fall as 1/r², so their ratio is the same at every distance, from 1 fm to 10²⁰ m', () => {
    for (const pair of pairs) {
      const ref = pairRatio(pair);
      for (const r of [1e-15, 1e-10, 1, 6.37e6, 1e20]) {
        const { fe, fg } = forcesAt(pair, r);
        expect(relativeError(fe / fg, ref)).toBeLessThan(1e-12);
        const twice = forcesAt(pair, 2 * r);
        expect(relativeError(twice.fe, fe / 4)).toBeLessThan(1e-12);
        expect(relativeError(twice.fg, fg / 4)).toBeLessThan(1e-12);
      }
    }
  });

  it('for equal excess fractions the ratio grows as f² and depends on neither the masses nor the distance', () => {
    expect(relativeError(sameFractionRatio(2e-18), 4 * sameFractionRatio(1e-18))).toBeLessThan(1e-12);
    for (const [m1, m2] of [
      [M_EARTH, M_MOON],
      [1, 1],
      [1e-15, 70],
    ]) {
      const f = 3e-17;
      const direct = electricToGravityRatio(excessCharge(m1, f), excessCharge(m2, f), m1, m2);
      expect(relativeError(direct, sameFractionRatio(f))).toBeLessThan(1e-12);
    }
    const near = forcesAt('bodies', 1e7, 1e-17);
    const far = forcesAt('bodies', 1e12, 1e-17);
    expect(relativeError(near.fe / near.fg, far.fe / far.fg)).toBeLessThan(1e-12);
  });

  it('Coulomb is linear in each charge', () => {
    expect(relativeError(electricForce(2e-9, 3e-9, 0.1), 2 * electricForce(1e-9, 3e-9, 0.1))).toBeLessThan(1e-12);
    expect(relativeError(electricForce(1e-6, 1e-6, 1), K * 1e-12)).toBeLessThan(1e-12);
    expect(G_NEWTON).toBeGreaterThan(0);
  });
});
