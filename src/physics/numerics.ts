/**
 * Numerical derivatives and integrals, and how their error depends on the step (lesson 0.5).
 *
 * MODEL SPECIFICATION
 * - System: a smooth real function f of one variable, sampled by a computer that keeps about 16 significant
 *   digits (IEEE double, machine epsilon 2.2·10⁻¹⁶); and one field profile for the Riemann figure: the field of a
 *   point charge q = 1.0 nC along a line through it, E(x) = kq/x², on 0.10 m ≤ x ≤ 0.50 m.
 * - Dynamics: none. The forward difference (f(x+h) − f(x))/h has the truncation error ½f″h (first order); the
 *   central difference (f(x+h) − f(x−h))/(2h) has ⅙f‴h² (second order). Each also carries a rounding error of
 *   about ε|f|/h, where ε ≈ 10⁻¹⁶: the two errors cross near h ~ √ε (forward) and h ~ ε^⅓ (central), and below
 *   that a smaller h makes the result worse. Two runs of a method of order p, at h and at h/2, differ by
 *   (2ᵖ − 1) times the error of the finer one (Richardson's estimate), so that error is known without the exact
 *   value.
 * - Boundary: the profile's interval is [0.10, 0.50] m; its exact integral is kq(1/a − 1/x).
 * - Ignored: functions that are not smooth near x (a kink breaks every order estimate); the exact pattern of
 *   rounding, which depends on the numbers' binary digits (only its size, ~ε|f|/h, is modelled).
 * - Valid when: h is small enough that the leading error term dominates and large enough that rounding does
 *   not.
 * - Failure modes: an observed order from two steps in the rounding regime is meaningless (it can come out
 *   negative); Richardson's estimate assumes the order p is known and the leading term dominates.
 */

import type { Profile } from './accumulate';
import { derivative, riemannPieces, secantSlope, type Fn, type RiemannRule } from './calculus';
import { K } from './constants';

export { secantSlope as forwardDifference };

/** The central difference (f(x+h) − f(x−h))/(2h). */
export const centralDifference = (f: Fn, x: number, h: number): number => derivative(f, x, h);

/** Machine epsilon of an IEEE double: the relative spacing of numbers near 1. */
export const MACHINE_EPS = Number.EPSILON;

/** The order p that two errors at steps h and h/2 imply: e(h)/e(h/2) = 2ᵖ. */
export const observedOrder = (eCoarse: number, eFine: number): number => Math.log2(Math.abs(eCoarse / eFine));

/** Richardson's estimate of the error of the finer of two runs, at h and h/2, of a method of order p. */
export const richardsonError = (coarse: number, fine: number, p: number): number => (coarse - fine) / (2 ** p - 1);

/** The step near which truncation and rounding are equal: √ε for the forward difference, ε^⅓ for the central. */
export const bestStep = (rule: 'forward' | 'central'): number => (rule === 'forward' ? Math.sqrt(MACHINE_EPS) : Math.cbrt(MACHINE_EPS));

/**
 * The running sums after each piece, S₀ = 0 and S_k = the sum of the first k pieces, for every rule the Riemann
 * figure draws (left, right, mid and trapezoid). S_n equals `riemann(f, lo, hi, n, rule)`. accumulate.ts's
 * `partialSums` samples the midpoint for the trapezoid rule; this one uses each trapezoid's own area.
 */
export function runningSums(f: Fn, lo: number, hi: number, n: number, rule: RiemannRule): number[] {
  if (hi === lo) return new Array(n + 1).fill(0);
  const out = [0];
  for (const piece of riemannPieces(f, lo, hi, n, rule)) out.push(out[out.length - 1] + piece.height * (piece.x1 - piece.x0));
  return out;
}

/* ------------------------------------------------------------------ the field profile for RiemannSum */

export type FieldKey = 'point-field';

/** A profile like accumulate.ts's, of a field along a line: E(x) [N/C] whose integral is in volts (N·m/C). */
export interface FieldProfile extends Omit<Profile, 'key' | 'kind'> {
  key: FieldKey;
  kind: 'field';
}

/** The point charge of the field profile [C]. */
export const FIELD_Q = 1.0e-9;
const FIELD_A = 0.1;

export const FIELD_PROFILES: Record<FieldKey, FieldProfile> = {
  'point-field': {
    key: 'point-field',
    kind: 'field',
    f: (x) => (K * FIELD_Q) / (x * x),
    F: (x) => K * FIELD_Q * (1 / FIELD_A - 1 / x),
    a: FIELD_A,
    b: 0.5,
    roots: [],
  },
};
