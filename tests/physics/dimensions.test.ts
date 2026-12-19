import { describe, expect, it } from 'vitest';
import { E_CHARGE, EPS0, G, K, M_EARTH, M_ELECTRON } from '~/physics/constants';
import {
  DIM,
  DIMENSION_PRESETS,
  ESTIMATE_PRESETS,
  HBAR,
  ORDER_BOUNDARY,
  PERSON_MASS,
  dimEqual,
  dimPow,
  dimProduct,
  electronChargeIn,
  estimateValues,
  fraction,
  gaussianChargeDim,
  isDimensionless,
  logLadder,
  orderOfMagnitude,
  sameOrder,
  siUnit,
  solveExponents,
  type DimensionPresetName,
} from '~/physics/dimensions';
import { relativeError } from '~/physics/vec';

const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) < tol;
const sameVector = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => near(x, b[i]));
const solve = (name: DimensionPresetName) => {
  const p = DIMENSION_PRESETS[name];
  return solveExponents(p.target.dim, p.vars.map((x) => x.dim));
};
const PRESETS = Object.keys(DIMENSION_PRESETS) as DimensionPresetName[];

describe('identities: the dimension of a product is the sum of the exponents', () => {
  it('a newton is a kilogram times an acceleration, and a joule is a newton times a metre', () => {
    expect(dimEqual(dimProduct([{ dim: DIM.mass, power: 1 }, { dim: DIM.acceleration, power: 1 }]), DIM.force)).toBe(true);
    expect(dimEqual(dimProduct([{ dim: DIM.force, power: 1 }, { dim: DIM.length, power: 1 }]), DIM.energy)).toBe(true);
    expect(siUnit(DIM.force)).toBe('kg·m·s^−2');
  });

  it('k has the unit N·m²/C² = kg·m³·s⁻²·C⁻², because kq₁q₂/r² must be a force', () => {
    const kqq = dimProduct([
      { dim: DIM.coulombConstant, power: 1 },
      { dim: DIM.charge, power: 2 },
      { dim: DIM.length, power: -2 },
    ]);
    expect(dimEqual(kqq, DIM.force)).toBe(true);
    expect(siUnit(DIM.coulombConstant)).toBe('kg·m^3·s^−2·C^−2');
  });

  it('k·ε₀ is a pure number (1/4π): their units are inverse, and the 4π is invisible to dimensions', () => {
    expect(isDimensionless(dimProduct([{ dim: DIM.coulombConstant, power: 1 }, { dim: DIM.permittivity, power: 1 }]))).toBe(true);
    expect(relativeError(K * EPS0, 1 / (4 * Math.PI))).toBeLessThan(1e-14);
  });

  it('a coulomb is an ampere-second, and E = F/q has the unit N/C', () => {
    expect(dimEqual(dimProduct([{ dim: DIM.current, power: 1 }, { dim: DIM.time, power: 1 }]), DIM.charge)).toBe(true);
    expect(dimEqual(dimProduct([{ dim: DIM.force, power: 1 }, { dim: DIM.charge, power: -1 }]), DIM.electricField)).toBe(true);
  });

  it('ke²/r is an energy, so √(ke²/(mr)) is a speed', () => {
    const ke2r = dimProduct([
      { dim: DIM.coulombConstant, power: 1 },
      { dim: DIM.charge, power: 2 },
      { dim: DIM.length, power: -1 },
    ]);
    expect(dimEqual(ke2r, DIM.energy)).toBe(true);
    expect(dimEqual(dimPow(dimProduct([{ dim: ke2r, power: 1 }, { dim: DIM.mass, power: -1 }]), 0.5), DIM.velocity)).toBe(true);
  });

  it('with a dimensionless Coulomb constant (Gaussian units) charge must be M^½ L^{3/2} T⁻¹, with no Q', () => {
    expect(sameVector(gaussianChargeDim, [0.5, 1.5, -1, 0])).toBe(true);
  });

  it('every null vector the solver returns is a dimensionless combination', () => {
    for (const name of PRESETS) {
      const p = DIMENSION_PRESETS[name];
      for (const q of solve(name).nullspace) {
        expect(isDimensionless(dimProduct(p.vars.map((x, i) => ({ dim: x.dim, power: q[i] }))))).toBe(true);
      }
    }
  });

  it('the particular solution of every preset has exactly the dimension of its target', () => {
    for (const name of PRESETS) {
      const p = DIMENSION_PRESETS[name];
      const s = solve(name).particular!;
      expect(dimEqual(dimProduct(p.vars.map((x, i) => ({ dim: x.dim, power: s[i] }))), p.target.dim)).toBe(true);
    }
  });

  it('every preset exponent is reachable by the figure: halves within ±2', () => {
    for (const name of PRESETS) for (const e of solve(name).particular!) expect(Math.abs(e) <= 2 + 1e-12 && near(2 * e, Math.round(2 * e), 1e-9)).toBe(true);
  });

  it('exponents print as fractions: 3/2, −1/2, 1/3, 2', () => {
    expect([fraction(1.5), fraction(-0.5), fraction(1 / 3), fraction(2)]).toEqual(['3/2', '−1/2', '1/3', '2']);
  });
});

describe('analytic results: dimensional analysis reproduces the known laws up to a constant', () => {
  it("Coulomb's law for two equal charges: F = C·k¹q²r⁻², unique", () => {
    const s = solve('coulomb');
    expect(sameVector(s.particular!, [1, 2, -2])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
  });

  it('two different charges leave one free group, q₁/q₂: dimensions cannot tell q₁q₂ from q₁²', () => {
    const s = solve('two-charges');
    expect(s.rank).toBe(3);
    expect(s.nullspace).toHaveLength(1);
    const q = s.nullspace[0];
    // the group is q₁/q₂ (or its inverse): no k, no r
    expect(sameVector(q.map((x) => x / q[1]), [0, 1, -1, 0])).toBe(true);
    // k q₁ q₂ / r² is one of the balanced settings
    const kq1q2 = dimProduct(DIMENSION_PRESETS['two-charges'].vars.map((x, i) => ({ dim: x.dim, power: [1, 1, 1, -2][i] })));
    expect(dimEqual(kq1q2, DIM.force)).toBe(true);
  });

  it('the orbit speed: v = C·k^½ e m^−½ r^−½, and C = 1 from F = mv²/r', () => {
    const s = solve('orbit-speed');
    expect(sameVector(s.particular!, [0.5, 1, -0.5, -0.5])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
  });

  it('the hydrogen atom: a = C·ħ²/(mke²), unique; with C = 1 it is the Bohr radius 5.29·10⁻¹¹ m to 0.4%', () => {
    const s = solve('bohr');
    expect(sameVector(s.particular!, [2, -1, -2, -1])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
    const a = HBAR ** 2 / (M_ELECTRON * K * E_CHARGE ** 2);
    expect(relativeError(a, 5.29e-11)).toBeLessThan(0.005);
  });

  it('adding c to ħ, m, e, k leaves one group, ke²/(ħc) ≈ 1/137: the size is no longer fixed', () => {
    const s = solveExponents(DIM.length, [DIM.action, DIM.mass, DIM.charge, DIM.coulombConstant, DIM.velocity]);
    expect(s.nullspace).toHaveLength(1);
    const q = s.nullspace[0];
    // the group, normalised to k¹: k e² ħ⁻¹ c⁻¹
    expect(sameVector(q.map((x) => x / q[3]), [-1, 0, 2, 1, -1])).toBe(true);
  });

  it('no product of a mass, a length and a time is a charge: the system is inconsistent', () => {
    expect(solveExponents(DIM.charge, [DIM.mass, DIM.length, DIM.time]).particular).toBeNull();
  });

  it('drag with ρ, η, v and D still has one dimensionless group, ρvD/η (charge plays no part)', () => {
    const s = solveExponents(DIM.force, [DIM.density, DIM.viscosity, DIM.velocity, DIM.length]);
    expect(s.rank).toBe(3);
    expect(s.nullspace).toHaveLength(1);
    const q = s.nullspace[0];
    expect(sameVector(q.map((x) => x / q[0]), [1, -1, 1, 1])).toBe(true);
  });
});

describe('scaling: what the dimensional result predicts without its constant', () => {
  it('a result is the same in any units: kq²/r² in metres or with r in centimetres converted back', () => {
    const q = 2e-6;
    const inMetres = (K * q * q) / 0.3 ** 2;
    const inCentimetres = (K * 1e4 * q * q) / 30 ** 2; // k in N·cm²/C² is 10⁴ times larger
    expect(relativeError(inMetres, inCentimetres)).toBeLessThan(1e-14);
  });

  it('the Bohr radius scales as 1/m: a muon (207 mₑ) atom is 207 times smaller', () => {
    const a = (m: number) => HBAR ** 2 / (m * K * E_CHARGE ** 2);
    expect(relativeError(a(M_ELECTRON) / a(207 * M_ELECTRON), 207)).toBeLessThan(1e-12);
  });
});

describe('orders of magnitude: the logarithmic scale', () => {
  it('the order is the nearest power of ten on a log scale: the boundary is √10, not 5', () => {
    expect(orderOfMagnitude(3000)).toBe(3);
    expect(orderOfMagnitude(3200)).toBe(4);
    expect(orderOfMagnitude(0.002)).toBe(-3);
    expect(ORDER_BOUNDARY).toBeCloseTo(3.162, 3);
  });

  it('multiplication is addition on the log axis: the ladder ends at the product', () => {
    const fs = [8.99e9, 1.12e19, 1e-26];
    const { product, partial } = logLadder(fs);
    expect(relativeError(product, fs[0] * fs[1] * fs[2])).toBeLessThan(1e-12);
    expect(near(partial[2], Math.log10(product), 1e-12)).toBe(true);
  });

  it('the neutrality estimate: Q = 3.35·10⁹ C of electrons in 70 kg, and kQ²f² at 1 m for each choice', () => {
    const Q = electronChargeIn(PERSON_MASS);
    expect(relativeError(Q, 3.353e9)).toBeLessThan(1e-3);
    const p = ESTIMATE_PRESETS.neutrality;
    const F = (c: number) => logLadder(estimateValues(p, c)).product;
    expect(relativeError(F(0), K * (0.01 * Q) ** 2)).toBeLessThan(1e-12);
    // only one choice gives a person's weight: f = 10⁻¹³
    expect([0, 1, 2].map((c) => sameOrder(F(c), p.reference))).toEqual([false, false, true]);
    expect(relativeError(p.reference, PERSON_MASS * G)).toBeLessThan(1e-15);
  });

  it('the hook: with f = 1% the force is 1.0·10²⁵ N, about a sixth of the Earth\'s weight', () => {
    const F = logLadder(estimateValues(ESTIMATE_PRESETS.neutrality, 0)).product;
    expect(relativeError(F, 1.01e25)).toBeLessThan(0.005);
    expect(relativeError(F / (M_EARTH * G), 0.173)).toBeLessThan(0.01);
  });
});
