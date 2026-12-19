import { describe, expect, it } from 'vitest';
import { G } from '~/physics/constants';
import {
  DIM,
  DIMENSION_PRESETS,
  ESTIMATE_PRESETS,
  ORDER_BOUNDARY,
  dimEqual,
  dimPow,
  dimProduct,
  estimateValues,
  fraction,
  isDimensionless,
  logLadder,
  orderOfMagnitude,
  sameOrder,
  siUnit,
  solveExponents,
  type Dim,
  type DimensionPresetName,
} from '~/physics/dimensions';
import { relativeError } from '~/physics/vec';

const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) < tol;
const sameVector = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => near(x, b[i]));
const solve = (name: DimensionPresetName) => {
  const p = DIMENSION_PRESETS[name];
  return solveExponents(p.target.dim, p.vars.map((x) => x.dim));
};

describe('identities: the dimension of a product is the sum of the exponents', () => {
  it('a newton is a kilogram times an acceleration, and a joule is a newton times a metre', () => {
    expect(dimEqual(dimProduct([{ dim: DIM.mass, power: 1 }, { dim: DIM.acceleration, power: 1 }]), DIM.force)).toBe(true);
    expect(dimEqual(dimProduct([{ dim: DIM.force, power: 1 }, { dim: DIM.length, power: 1 }]), DIM.energy)).toBe(true);
    expect(siUnit(DIM.force)).toBe('kg·m·s^−2');
  });

  it('GM/R has the dimension of a velocity squared, so √(GM/R) is a speed', () => {
    const gmr = dimProduct([
      { dim: DIM.gravConstant, power: 1 },
      { dim: DIM.mass, power: 1 },
      { dim: DIM.length, power: -1 },
    ]);
    expect(dimEqual(gmr, dimPow(DIM.velocity, 2))).toBe(true);
    expect(dimEqual(dimPow(gmr, 0.5), DIM.velocity)).toBe(true);
  });

  it('the drag constants of lesson 2.7 give speeds: mg/b is a speed and mg/c a speed squared', () => {
    const mg = dimProduct([{ dim: DIM.mass, power: 1 }, { dim: DIM.acceleration, power: 1 }]);
    expect(dimEqual(dimProduct([{ dim: mg, power: 1 }, { dim: DIM.linearDrag, power: -1 }]), DIM.velocity)).toBe(true);
    expect(dimEqual(dimProduct([{ dim: mg, power: 1 }, { dim: DIM.quadraticDrag, power: -1 }]), dimPow(DIM.velocity, 2))).toBe(true);
  });

  it('every null vector the solver returns is a dimensionless combination', () => {
    for (const name of Object.keys(DIMENSION_PRESETS) as DimensionPresetName[]) {
      const p = DIMENSION_PRESETS[name];
      for (const q of solve(name).nullspace) {
        expect(isDimensionless(dimProduct(p.vars.map((x, i) => ({ dim: x.dim, power: q[i] }))))).toBe(true);
      }
    }
  });

  it('the particular solution of every preset has exactly the dimension of a time', () => {
    for (const name of Object.keys(DIMENSION_PRESETS) as DimensionPresetName[]) {
      const p = DIMENSION_PRESETS[name];
      const s = solve(name).particular!;
      expect(dimEqual(dimProduct(p.vars.map((x, i) => ({ dim: x.dim, power: s[i] }))), DIM.time)).toBe(true);
    }
  });

  it('exponents print as fractions: 3/2, −1/2, 1/3, 2', () => {
    expect([fraction(1.5), fraction(-0.5), fraction(1 / 3), fraction(2)]).toEqual(['3/2', '−1/2', '1/3', '2']);
  });
});

describe('analytic results: dimensional analysis reproduces the known laws up to a constant', () => {
  it('the pendulum: T = C·m⁰·L^(1/2)·g^(−1/2), unique, so the mass cannot enter', () => {
    const s = solve('pendulum');
    expect(sameVector(s.particular!, [0, 0.5, -0.5])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
  });

  it('the spring: T = C·√(m/k), and the amplitude exponent is forced to 0', () => {
    const s = solve('spring');
    expect(sameVector(s.particular!, [0.5, -0.5, 0])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
  });

  it("the orbit: T = C·r^(3/2)/√(GM), Kepler's third law", () => {
    const s = solve('orbit');
    expect(sameVector(s.particular!, [-0.5, -0.5, 1.5])).toBe(true);
    expect(s.nullspace).toHaveLength(0);
  });

  it('a dimensionless amplitude θ₀ leaves one free direction: the group is θ₀ itself', () => {
    const s = solve('amplitude');
    expect(sameVector(s.particular!, [0, 0.5, -0.5, 0])).toBe(true);
    expect(s.nullspace).toHaveLength(1);
    expect(sameVector(s.nullspace[0], [0, 0, 0, 1])).toBe(true);
  });

  it('drag with ρ, η, v and D has one dimensionless group, ρvD/η (the Reynolds number)', () => {
    const s = solveExponents(DIM.force, [DIM.density, DIM.viscosity, DIM.velocity, DIM.length]);
    expect(s.rank).toBe(3);
    expect(s.nullspace).toHaveLength(1);
    const q = s.nullspace[0];
    const k = q[0];
    expect(sameVector(q.map((x) => x / k), [1, -1, 1, 1])).toBe(true);
  });

  it('no product of a mass and a length is a time: the system is inconsistent', () => {
    expect(solveExponents(DIM.time, [DIM.mass, DIM.length]).particular).toBeNull();
  });


});

describe('scaling: what the dimensional result predicts without its constant', () => {

  it('a result is the same in any units: T = 2π√(L/g) in metres or in centimetres', () => {
    const inMetres = 2 * Math.PI * Math.sqrt(0.8 / G);
    const inCentimetres = 2 * Math.PI * Math.sqrt(80 / (G * 100));
    expect(relativeError(inMetres, inCentimetres)).toBeLessThan(1e-14);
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
    const fs = [4.19, 2.58e20, 3000];
    const { product, partial } = logLadder(fs);
    expect(relativeError(product, fs[0] * fs[1] * fs[2])).toBeLessThan(1e-12);
    expect(near(partial[2], Math.log10(product), 1e-12)).toBe(true);
  });



  it('the dimension of every estimate factor product is right: (4π/3)·G·ρ·R is an acceleration', () => {
    const g: Dim = dimProduct([
      { dim: DIM.gravConstant, power: 1 },
      { dim: DIM.density, power: 1 },
      { dim: DIM.length, power: 1 },
    ]);
    expect(dimEqual(g, DIM.acceleration)).toBe(true);
  });
});
