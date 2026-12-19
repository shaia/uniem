import { describe, expect, it } from 'vitest';
import { arcPath, circle, minDistance, sPath, segment } from '~/physics/conservative';
import { directionalDerivative, levelTangent, numericGradient } from '~/physics/coords';
import {
  CORE,
  MAP_FIELDS,
  SCALAR_PARAMS,
  distanceToLevel,
  gradientLineIntegral,
  inverseDistance,
  inverseDistanceGrad,
  twoBumps,
  twoBumpsGrad,
  type MapFieldName,
  type Vec2,
} from '~/physics/scalarfields';
import { len, relativeError } from '~/physics/vec';

const NAMES = Object.keys(MAP_FIELDS) as MapFieldName[];
const POINTS: Vec2[] = [
  [1.3, 0.4],
  [-0.8, 1.9],
  [2.2, -1.7],
  [-1.5, -0.6],
];

describe('analytic limits', () => {
  it('every map field: the analytic gradient equals the central-difference gradient', () => {
    for (const name of NAMES) {
      const spec = MAP_FIELDS[name];
      for (const p of POINTS) {
        const g = spec.grad(p[0], p[1]);
        const n = numericGradient(spec.f, p, 1e-5);
        expect(len([g[0] - n[0], g[1] - n[1]])).toBeLessThan(1e-7 * Math.max(1, len(g)));
      }
    }
  });

  it('a/r: the gradient points at the origin and its size is a/r²', () => {
    const a = SCALAR_PARAMS.point.a;
    for (const p of POINTS) {
      const r = Math.hypot(p[0], p[1]);
      const g = inverseDistanceGrad(p[0], p[1]);
      expect(relativeError(len(g), a / (r * r))).toBeLessThan(1e-12);
      // antiparallel to the position vector
      expect(relativeError((g[0] * p[0] + g[1] * p[1]) / (len(g) * r), -1)).toBeLessThan(1e-12);
    }
  });

  it('two bumps: the gradient vanishes at the origin, which is a saddle (a minimum along x, a maximum along y)', () => {
    const g = twoBumpsGrad(0, 0);
    expect(len(g)).toBeLessThan(1e-15);
    const h = 1e-3;
    const f0 = twoBumps(0, 0);
    expect(twoBumps(h, 0)).toBeGreaterThan(f0);
    expect(twoBumps(-h, 0)).toBeGreaterThan(f0);
    expect(twoBumps(0, h)).toBeLessThan(f0);
    expect(twoBumps(0, -h)).toBeLessThan(f0);
    // the curvature along x, analytic: 2(4c²/w⁴ − 2/w²) e^{−c²/w²}
    const { c, w } = SCALAR_PARAMS.bumps;
    const fxx = (twoBumps(h, 0) - 2 * f0 + twoBumps(-h, 0)) / (h * h);
    expect(relativeError(fxx, 2 * (4 * c * c / w ** 4 - 2 / (w * w)) * Math.exp(-(c * c) / (w * w)))).toBeLessThan(1e-5);
  });

  it('the directional derivative is |∇f| along ∇f and zero along the level curve, for every field', () => {
    for (const name of NAMES) {
      const spec = MAP_FIELDS[name];
      for (const p of POINTS) {
        const g = spec.grad(p[0], p[1]);
        if (len(g) < 1e-9) continue;
        expect(relativeError(directionalDerivative(g, g), len(g))).toBeLessThan(1e-12);
        expect(Math.abs(directionalDerivative(g, levelTangent(g)))).toBeLessThan(1e-12 * len(g));
        // a small step along the level tangent changes f only at second order
        const t = levelTangent(g);
        const d = 1e-3;
        const df = spec.f(p[0] + d * t[0], p[1] + d * t[1]) - spec.f(p[0], p[1]);
        expect(Math.abs(df)).toBeLessThan(1e-4 * len(g) * d * 50);
      }
    }
  });

  it('the first-order change ∇f·Δr approaches the true change as the step shrinks, with an error of order Δr²', () => {
    const spec = MAP_FIELDS.point;
    const p: Vec2 = [1.2, 0.9];
    const dir: Vec2 = [0.6, -0.8];
    const g = spec.grad(p[0], p[1]);
    const err = (d: number) => {
      const exact = spec.f(p[0] + d * dir[0], p[1] + d * dir[1]) - spec.f(p[0], p[1]);
      return Math.abs(exact - (g[0] * dir[0] + g[1] * dir[1]) * d);
    };
    const ratio = err(0.02) / err(0.01);
    expect(ratio).toBeGreaterThan(3.8);
    expect(ratio).toBeLessThan(4.2);
  });
});

describe('conservation: the integral of a gradient depends only on the end points', () => {
  const A: Vec2 = [-2.2, -1.6];
  const B: Vec2 = [1.8, 1.2];

  it('straight, arched and S-shaped paths give f(B) − f(A), for every field', () => {
    for (const name of NAMES) {
      const spec = MAP_FIELDS[name];
      const exact = spec.f(B[0], B[1]) - spec.f(A[0], A[1]);
      const paths = [segment(A, B), arcPath(A, B, 2.0), arcPath(A, B, -2.5), sPath(A, B, 1.2)];
      for (const path of paths) {
        if (spec.singular && minDistance(path, spec.singular) < CORE) continue;
        const I = gradientLineIntegral(spec, path, 2000);
        expect(Math.abs(I - exact)).toBeLessThan(1e-7 * Math.max(1, Math.abs(exact)));
      }
    }
  });

  it('a/r: paths that pass on either side of the singular point agree', () => {
    const spec = MAP_FIELDS.point;
    const left = arcPath(A, B, 2.5);
    const right = arcPath(A, B, -2.5);
    expect(minDistance(left, [0, 0])).toBeGreaterThan(CORE);
    expect(minDistance(right, [0, 0])).toBeGreaterThan(CORE);
    const exact = inverseDistance(B[0], B[1]) - inverseDistance(A[0], A[1]);
    expect(relativeError(gradientLineIntegral(spec, left, 4000), exact)).toBeLessThan(1e-7);
    expect(relativeError(gradientLineIntegral(spec, right, 4000), exact)).toBeLessThan(1e-7);
  });

  it('around a closed loop the integral is zero, also around the singular point of a/r', () => {
    for (const name of NAMES) {
      const spec = MAP_FIELDS[name];
      const I = gradientLineIntegral(spec, circle([0.3, -0.2], 1.4), 4000);
      expect(Math.abs(I)).toBeLessThan(1e-9);
    }
  });

  it('distanceToLevel is zero on the level curve of A and grows with the distance from it', () => {
    const spec = MAP_FIELDS.point;
    const rA = Math.hypot(A[0], A[1]);
    const onCurve: Vec2 = [rA * Math.cos(1), rA * Math.sin(1)];
    expect(distanceToLevel(spec, onCurve, A)).toBeLessThan(1e-12);
    const off: Vec2 = [(rA + 0.1) * Math.cos(1), (rA + 0.1) * Math.sin(1)];
    expect(relativeError(distanceToLevel(spec, off, A), 0.1)).toBeLessThan(0.05);
  });
});

describe('scaling', () => {
  it('a/r: doubling the distance halves f and quarters |∇f|', () => {
    for (const p of POINTS) {
      const q: Vec2 = [2 * p[0], 2 * p[1]];
      expect(relativeError(inverseDistance(q[0], q[1]), inverseDistance(p[0], p[1]) / 2)).toBeLessThan(1e-12);
      expect(relativeError(len(inverseDistanceGrad(q[0], q[1])), len(inverseDistanceGrad(p[0], p[1])) / 4)).toBeLessThan(1e-12);
    }
  });

  it('the line integral is linear in the field: 3f gives three times the integral', () => {
    const spec = MAP_FIELDS.bumps;
    const tripled = { ...spec, f: (x: number, y: number) => 3 * spec.f(x, y), grad: (x: number, y: number) => spec.grad(x, y).map((v) => 3 * v) as unknown as Vec2 };
    // end points with different values of f (a symmetric pair would give an integral of zero, all rounding)
    const path = arcPath([-2, 1], [1.4, -0.3], 1.5);
    expect(relativeError(gradientLineIntegral(tripled, path), 3 * gradientLineIntegral(spec, path))).toBeLessThan(1e-12);
  });
});

describe('convergence', () => {
  it('the Simpson line integral converges like 1/n⁴ on a smooth path', () => {
    const spec = MAP_FIELDS.bumps;
    const A: Vec2 = [-2.5, -2];
    const B: Vec2 = [2.4, 1.1];
    const path = arcPath(A, B, 2);
    const exact = spec.f(B[0], B[1]) - spec.f(A[0], A[1]);
    const e1 = Math.abs(gradientLineIntegral(spec, path, 20) - exact);
    const e2 = Math.abs(gradientLineIntegral(spec, path, 40) - exact);
    const ratio = e1 / e2;
    expect(ratio).toBeGreaterThan(12);
    expect(ratio).toBeLessThan(20);
  });
});
