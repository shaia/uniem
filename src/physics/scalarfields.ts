/**
 * Scalar fields of the plane for the gradient map (lesson 0.4), and the line integral of a gradient.
 *
 * coords.ts holds the map's first three fields (a ramp, a bowl, an elongated hill). This module adds two with the
 * shapes chapter 1–3 meet, under neutral names, and the tools the lesson's "∫∇f·dl = f(B) − f(A)" figure needs.
 *
 * MODEL SPECIFICATION
 * - System: a scalar field f(x, y) of the plane, x and y in metres.
 *   'point': f = a/r, with r = √(x² + y²) the distance from the origin and a = 1.0 m, so f is dimensionless and ∇f
 *     is in 1/m. It is the slice z = 0 of the field a/√(x² + y² + z²) of space, which depends on the distance from a
 *     point only: the shape of the field of a point charge in chapter 1, and of its potential in chapter 3.
 *   'bumps': f = exp(−|r − c₁|²/w²) + exp(−|r − c₂|²/w²), with c₁ = (−1.2, 0) m, c₂ = (+1.2, 0) m and w = 1.0 m:
 *     two equal round hills, dimensionless. Between them, at the origin, ∇f = 0 and the origin is a saddle point:
 *     along x f has a minimum there (the curvature is (4·1.2²/w² − 2)/w² · 2e^{−1.44} > 0), along y a maximum.
 *   The gradient of each field is analytic: ∇(a/r) = −a r̂/r² = −a(x, y)/r³, and each bump contributes
 *   −2(r − c) e^{−|r − c|²/w²}/w².
 * - Dynamics: none; this is calculus. The line integral of ∇f along a parametric path r(s), s ∈ [0, 1], is
 *   ∫ ∇f(r(s))·r′(s) ds, computed by composite Simpson (conservative.ts, lineIntegral). The fundamental theorem for
 *   gradients says it equals f(r(1)) − f(r(0)) along every path; the tests check that, they do not assume it.
 * - Boundary: the map is the square |x|, |y| ≤ 3 m. The figure draws no level curve and puts no point inside the
 *   disc r < CORE of the 'point' field, where f exceeds a/CORE.
 * - Ignored: nothing physical; f is a mathematical field with a neutral name (no charge, no potential yet).
 * - Valid when: r > 0 for 'point'. The Simpson integral is accurate to O(1/n⁴) when the path stays well away from the
 *   origin of 'point' (the integrand grows like 1/r² there).
 * - Failure modes: a path through, or within a few step lengths of, the origin of 'point' gives a meaningless
 *   integral: the caller checks the distance with conservative.ts' minDistance first. At the saddle of 'bumps' and
 *   at the top of each bump ∇f = 0, and the direction of ∇f is undefined.
 */

import { FIELDS, type FieldName, type FieldSpec } from './coords';
import { lineIntegral, type Path2 } from './conservative';
import type { Vec2 } from './vec';

export type { FieldSpec, Vec2 };

export type MapFieldName = FieldName | 'point' | 'bumps';

/** A map field: coords.ts' FieldSpec, plus a singular point the figure keeps out of, if any. */
export interface MapFieldSpec extends FieldSpec {
  /** a point where f is infinite (the 'point' field's origin) */
  singular?: Vec2;
}

/** Parameters of the new fields (stated in the figure's caption). */
export const SCALAR_PARAMS = {
  point: { a: 1.0 },
  bumps: { c: 1.2, w: 1.0 },
} as const;

/** Radius [m] of the disc around the singular point of 'point' the figure keeps out of. */
export const CORE = 0.3;

/** f = a/r. */
export const inverseDistance = (x: number, y: number, a = SCALAR_PARAMS.point.a): number => a / Math.hypot(x, y);

/** ∇(a/r) = −a(x, y)/r³: toward the origin, of size a/r². */
export function inverseDistanceGrad(x: number, y: number, a = SCALAR_PARAMS.point.a): Vec2 {
  const r = Math.hypot(x, y);
  const r3 = r * r * r;
  return [(-a * x) / r3, (-a * y) / r3];
}

/** Two round bumps of height 1 centred at (∓c, 0), width w. */
export function twoBumps(x: number, y: number, c = SCALAR_PARAMS.bumps.c, w = SCALAR_PARAMS.bumps.w): number {
  const w2 = w * w;
  return Math.exp(-((x + c) ** 2 + y * y) / w2) + Math.exp(-((x - c) ** 2 + y * y) / w2);
}

export function twoBumpsGrad(x: number, y: number, c = SCALAR_PARAMS.bumps.c, w = SCALAR_PARAMS.bumps.w): Vec2 {
  const w2 = w * w;
  const e1 = Math.exp(-((x + c) ** 2 + y * y) / w2);
  const e2 = Math.exp(-((x - c) ** 2 + y * y) / w2);
  return [(-2 * ((x + c) * e1 + (x - c) * e2)) / w2, (-2 * y * (e1 + e2)) / w2];
}

/** All the fields the gradient map offers: coords.ts' three and the two of this module. */
export const MAP_FIELDS: Record<MapFieldName, MapFieldSpec> = {
  ...FIELDS,
  point: {
    f: (x, y) => inverseDistance(x, y),
    grad: (x, y) => inverseDistanceGrad(x, y),
    singular: [0, 0],
    unit: '',
    gradUnit: '1/m',
    step: 0.25,
  },
  bumps: {
    f: (x, y) => twoBumps(x, y),
    grad: (x, y) => twoBumpsGrad(x, y),
    unit: '',
    gradUnit: '1/m',
    step: 0.1,
  },
};

/** ∫ ∇f·dl along a parametric path, by composite Simpson with n pieces. */
export const gradientLineIntegral = (spec: FieldSpec, path: Path2, n = 600): number =>
  lineIntegral((x, y) => spec.grad(x, y), path, n);

/**
 * The distance from p to the level curve of f through `a`, to first order: |f(p) − f(a)| / |∇f(p)|.
 * Infinite where ∇f = 0.
 */
export function distanceToLevel(spec: FieldSpec, p: Vec2, a: Vec2): number {
  const g = spec.grad(p[0], p[1]);
  const gl = Math.hypot(g[0], g[1]);
  if (gl === 0) return Infinity;
  return Math.abs(spec.f(p[0], p[1]) - spec.f(a[0], a[1])) / gl;
}
