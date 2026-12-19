/**
 * Scalar and vector fields of space, and their components in the three coordinate systems (lesson 0.2).
 * The figure FieldSlice draws them in the plane y = 0 (the xz plane, which holds the z axis); the lesson's
 * worked examples and workbook recompute with them.
 *
 * MODEL SPECIFICATION
 * - System: points p = (x, y, z) of space [m]. A scalar field f(p) (a model temperature, °C) and a vector
 *   field F(p) (an electric field, N/C). Bases at p: Cartesian (x̂, ŷ, ẑ); cylindrical (ŝ, φ̂, ẑ); spherical
 *   (r̂, θ̂, φ̂), all orthonormal and right-handed, with s, φ, r, θ as in src/physics/coords.ts (θ from +z,
 *   φ counter-clockwise from +x).
 * - Dynamics: none; geometry. The components of F in a basis {ê₁, ê₂, ê₃} at p are F·êᵢ, and
 *   F = Σ (F·êᵢ) êᵢ. Because every basis is orthonormal, |F|² is the sum of the squared components in any
 *   of them: the components change from basis to basis and from point to point, the vector does not.
 *   The scalar presets: T = T₀ + ΔT·g with g = exp(−d²/a²), where d is the distance from the hot source:
 *   r (a small hot body at O), s (a long hot pipe along z), |z| (a wide hot plate in the xy plane), or a sum of
 *   two such terms for two hot bodies on the z axis at z = ±h (axial symmetry only: T depends on s and z).
 *   The vector presets: the field of a point charge q at O, K q r̂/r²; a field A ŝ/s that depends only on the
 *   distance s from the z axis (the field of a long charged wire, chapter 1); and a uniform field E₀ ẑ.
 * - Boundary: T → T₀ far from every source.
 * - Ignored: whether the temperature profile is a steady solution of heat conduction (it is a smooth model
 *   with the stated symmetry, nothing more); the sources' own size.
 * - Valid when: r > 0 for the point charge, s > 0 for the wire field and for ŝ, φ̂; 0 < θ < π for θ̂, φ̂.
 * - Failure modes: on the z axis (s = 0) φ, ŝ and φ̂ are undefined, and so is θ̂ at the poles. `basisAt` still
 *   returns a basis there, the one for φ = 0 (atan2(0, 0) = 0): a convention, not physics, so a caller must not
 *   draw or project onto it (FieldSlice draws no basis on the axis). At r = 0 the point-charge field is infinite:
 *   it returns [NaN, NaN, NaN] there.
 */

import { K } from './constants';
import { cylindricalBasis, sphericalBasis, toCylindrical, toSpherical } from './coords';
import { dot3, len3, type Vec3 } from './vec';

export type Basis = 'cart' | 'cyl' | 'sph';

/** The three basis vectors at p: (x̂, ŷ, ẑ), (ŝ, φ̂, ẑ) or (r̂, θ̂, φ̂). */
export function basisAt(p: Vec3, b: Basis): [Vec3, Vec3, Vec3] {
  if (b === 'cart') return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const { phi } = toCylindrical(p);
  if (b === 'cyl') {
    const c = cylindricalBasis(phi);
    return [c.sHat, c.phiHat, c.zHat];
  }
  const { theta } = toSpherical(p);
  const sb = sphericalBasis(theta, phi);
  return [sb.rHat, sb.thetaHat, sb.phiHat];
}

/** The components of the vector v (attached at p) in basis b: v·ê₁, v·ê₂, v·ê₃. */
export function componentsIn(v: Vec3, p: Vec3, b: Basis): Vec3 {
  const [e1, e2, e3] = basisAt(p, b);
  return [dot3(v, e1), dot3(v, e2), dot3(v, e3)];
}

/** The vector with components c in basis b at p: Σ cᵢ êᵢ. */
export function fromComponents(c: Vec3, p: Vec3, b: Basis): Vec3 {
  const [e1, e2, e3] = basisAt(p, b);
  return [
    c[0] * e1[0] + c[1] * e2[0] + c[2] * e3[0],
    c[0] * e1[1] + c[1] * e2[1] + c[2] * e3[1],
    c[0] * e1[2] + c[1] * e2[2] + c[2] * e3[2],
  ];
}

/** All the coordinates of a point: Cartesian, cylindrical and spherical (angles in radians, φ in [0, 2π)). */
export function coordinatesOf(p: Vec3) {
  const { s, phi: phiRaw } = toCylindrical(p);
  const { r, theta } = toSpherical(p);
  const phi = ((phiRaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return { x: p[0], y: p[1], z: p[2], s, phi, r, theta };
}

/* ------------------------------------------------------------------ the scalar presets */

export type ScalarName = 'ball' | 'pipe' | 'plate' | 'pair';

/** T₀ far away, ΔT at a source, the width a, and the height h of the pair's two sources [°C, °C, m, m]. */
export const SCALAR_PARAMS = { T0: 20, dT: 60, a: 0.8, h: 0.9 } as const;

const bump = (d2: number) => Math.exp(-d2 / (SCALAR_PARAMS.a * SCALAR_PARAMS.a));

export const SCALARS: Record<ScalarName, (p: Vec3) => number> = {
  // a small hot body at O: T depends on r only
  ball: ([x, y, z]) => SCALAR_PARAMS.T0 + SCALAR_PARAMS.dT * bump(x * x + y * y + z * z),
  // a long hot pipe along the z axis: T depends on s only
  pipe: ([x, y]) => SCALAR_PARAMS.T0 + SCALAR_PARAMS.dT * bump(x * x + y * y),
  // a wide hot plate in the plane z = 0: T depends on z only
  plate: ([, , z]) => SCALAR_PARAMS.T0 + SCALAR_PARAMS.dT * bump(z * z),
  // two small hot bodies on the z axis at z = ±h: T depends on s and z (or on r and θ), not on φ
  pair: ([x, y, z]) => {
    const { T0, dT, h } = SCALAR_PARAMS;
    const s2 = x * x + y * y;
    return T0 + dT * (bump(s2 + (z - h) ** 2) + bump(s2 + (z + h) ** 2));
  },
};

/* ------------------------------------------------------------------ the vector presets */

export type VectorName = 'charge' | 'line' | 'uniform';

/** q of the point charge [C], A of the field A ŝ/s [N·m/C], E₀ of the uniform field [N/C]. */
export const VECTOR_PARAMS = { q: 1.0e-9, A: 6.0, E0: 5.0 } as const;

export const VECTORS: Record<VectorName, (p: Vec3) => Vec3> = {
  // K q r̂ / r² = K q p / |p|³
  charge: (p) => {
    const r = len3(p);
    if (r === 0) return [NaN, NaN, NaN];
    const k = (K * VECTOR_PARAMS.q) / (r * r * r);
    return [k * p[0], k * p[1], k * p[2]];
  },
  // A ŝ / s = A (x, y, 0) / s²
  line: ([x, y]) => {
    const s2 = x * x + y * y;
    if (s2 === 0) return [NaN, NaN, NaN];
    return [(VECTOR_PARAMS.A * x) / s2, (VECTOR_PARAMS.A * y) / s2, 0];
  },
  uniform: () => [0, 0, VECTOR_PARAMS.E0],
};

/** The vector field `name` at p, in components of basis b at p. */
export const vectorComponents = (name: VectorName, p: Vec3, b: Basis): Vec3 => componentsIn(VECTORS[name](p), p, b);
