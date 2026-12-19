import { describe, expect, it } from 'vitest';
import { K } from '~/physics/constants';
import {
  SCALARS,
  SCALAR_PARAMS,
  VECTORS,
  VECTOR_PARAMS,
  basisAt,
  componentsIn,
  coordinatesOf,
  fromComponents,
  vectorComponents,
  type Basis,
} from '~/physics/fieldslice';
import { cross3, dot3, len3, relativeError, type Vec3 } from '~/physics/vec';

const POINTS: Vec3[] = [
  [1, 2, 2],
  [-3, 3, 2],
  [0.866, 0, 0.5],
  [-1, 0, 1.5],
  [2, -1, -0.5],
];
const BASES: Basis[] = ['cart', 'cyl', 'sph'];
const small = (x: number, tol = 1e-12) => expect(Math.abs(x)).toBeLessThan(tol);

describe('analytic limits', () => {
  it('the point-charge field has only an r̂ component, Kq/r², at every point', () => {
    for (const p of POINTS) {
      const [er, eth, eph] = vectorComponents('charge', p, 'sph');
      expect(relativeError(er, (K * VECTOR_PARAMS.q) / dot3(p, p))).toBeLessThan(1e-12);
      small(eth);
      small(eph);
    }
  });

  it('the point-charge field at (1, 2, 2) m from 2 nC has E_z = 1.33 N/C (the bank question)', () => {
    const E = VECTORS.charge([1, 2, 2]);
    const ez = (2.0e-9 / VECTOR_PARAMS.q) * E[2];
    expect(relativeError(ez, (K * 2e-9 * 2) / 27)).toBeLessThan(1e-12);
    expect(ez).toBeCloseTo(1.332, 3);
  });

  it('the field A ŝ/s has only an ŝ component and does not depend on z', () => {
    for (const p of POINTS) {
      const [es, eph, ez] = vectorComponents('line', p, 'cyl');
      expect(relativeError(es, VECTOR_PARAMS.A / Math.hypot(p[0], p[1]))).toBeLessThan(1e-12);
      small(eph);
      small(ez);
      const up = VECTORS.line([p[0], p[1], p[2] + 3]);
      const here = VECTORS.line(p);
      for (let i = 0; i < 3; i++) small(up[i] - here[i]);
    }
  });

  it('the uniform field E₀ẑ has spherical components (E₀ cos θ, −E₀ sin θ, 0): ẑ = cos θ r̂ − sin θ θ̂', () => {
    for (const p of POINTS) {
      const { theta } = coordinatesOf(p);
      const [er, eth, eph] = vectorComponents('uniform', p, 'sph');
      small(er - VECTOR_PARAMS.E0 * Math.cos(theta));
      small(eth + VECTOR_PARAMS.E0 * Math.sin(theta));
      small(eph);
    }
    // on the equator θ̂ = −ẑ, at the north pole θ̂ points along +x (φ = 0)
    const eq = basisAt([2, 0, 0], 'sph');
    small(eq[1][2] + 1);
    expect(vectorComponents('uniform', [2, 0, 0], 'sph')[1]).toBeCloseTo(-VECTOR_PARAMS.E0, 12);
  });

  it('x̂ = cos φ ŝ − sin φ φ̂ in cylindrical components', () => {
    for (const p of POINTS) {
      const { phi } = coordinatesOf(p);
      const [cs, cp, cz] = componentsIn([1, 0, 0], p, 'cyl');
      small(cs - Math.cos(phi));
      small(cp + Math.sin(phi));
      small(cz);
    }
  });

  it('each scalar preset depends on one coordinate only, and the pair on two', () => {
    const { T0, dT } = SCALAR_PARAMS;
    // same r, different directions
    expect(SCALARS.ball([1, 0, 0])).toBeCloseTo(SCALARS.ball([0, 0.6, 0.8]), 12);
    // same s, different z and φ: the predict's points A = (1, 0, 0) and C = (−1, 0, 1.5)
    expect(SCALARS.pipe([1, 0, 0])).toBeCloseTo(SCALARS.pipe([-1, 0, 1.5]), 12);
    expect(SCALARS.pipe([1, 0, 0])).not.toBeCloseTo(SCALARS.pipe([0, 0, 1]), 3);
    // same z, anywhere in the plane
    expect(SCALARS.plate([2, 1, 0.4])).toBeCloseTo(SCALARS.plate([-1, 0, 0.4]), 12);
    // the pair: same r, different θ give different values (not a function of r alone)
    expect(Math.abs(SCALARS.pair([0, 0, 1]) - SCALARS.pair([1, 0, 0]))).toBeGreaterThan(1);
    // far away every preset tends to T₀, and the sources reach T₀ + ΔT
    for (const f of Object.values(SCALARS)) expect(f([0, 40, 40]) - T0).toBeLessThan(1e-9);
    expect(SCALARS.ball([0, 0, 0])).toBeCloseTo(T0 + dT, 12);
  });
});

describe('conservation: the vector is the same in every basis', () => {
  it('the bases are orthonormal and right-handed at every point', () => {
    for (const p of POINTS) {
      for (const b of BASES) {
        const [e1, e2, e3] = basisAt(p, b);
        for (const e of [e1, e2, e3]) small(len3(e) - 1);
        small(dot3(e1, e2));
        small(dot3(e2, e3));
        small(dot3(e1, e3));
        const c = cross3(e1, e2);
        for (let i = 0; i < 3; i++) small(c[i] - e3[i]);
      }
    }
  });

  it('components → vector → components is the identity, and |F|² is the same sum in every basis', () => {
    for (const p of POINTS) {
      for (const name of ['charge', 'line', 'uniform'] as const) {
        const F = VECTORS[name](p);
        for (const b of BASES) {
          const c = componentsIn(F, p, b);
          const back = fromComponents(c, p, b);
          for (let i = 0; i < 3; i++) small(back[i] - F[i], 1e-12 * (1 + len3(F)));
          expect(relativeError(len3(c), len3(F))).toBeLessThan(1e-12);
        }
      }
    }
  });

  it('coordinatesOf converts both ways: x = s cos φ = r sin θ cos φ, z = r cos θ', () => {
    for (const p of POINTS) {
      const c = coordinatesOf(p);
      small(c.s * Math.cos(c.phi) - p[0]);
      small(c.s * Math.sin(c.phi) - p[1]);
      small(c.r * Math.sin(c.theta) * Math.cos(c.phi) - p[0]);
      small(c.r * Math.cos(c.theta) - p[2]);
      expect(c.phi).toBeGreaterThanOrEqual(0);
      expect(c.phi).toBeLessThan(2 * Math.PI);
    }
    // a point with x < 0 in the xz plane has φ = π, not 0, and s = |x|
    const c = coordinatesOf([-1, 0, 1.5]);
    expect(c.phi).toBeCloseTo(Math.PI, 12);
    expect(c.s).toBeCloseTo(1, 12);
  });
});

describe('scaling', () => {
  it('the point-charge field falls as 1/r², the wire field as 1/s', () => {
    const p: Vec3 = [0.3, -0.4, 1.2];
    const twice: Vec3 = [0.6, -0.8, 2.4];
    expect(relativeError(len3(VECTORS.charge(p)) / len3(VECTORS.charge(twice)), 4)).toBeLessThan(1e-12);
    expect(relativeError(len3(VECTORS.line(p)) / len3(VECTORS.line(twice)), 2)).toBeLessThan(1e-12);
    expect(relativeError(len3(VECTORS.uniform(p)), len3(VECTORS.uniform(twice)))).toBeLessThan(1e-12);
  });
});
