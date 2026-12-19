/**
 * A charge in a uniform electric field (the cathode-ray-tube deflection), and a rigid pair of opposite charges
 * in a uniform field (the torque that turns it and the swing it makes). Ported from emlab's charge-in-field.ts
 * (the tube part; its Millikan drop is left out) for lesson 1.5; the pair is new.
 *
 * MODEL SPECIFICATION
 * - System (tube): one point charge q of mass m. It enters, with speed v along x, a region of length L with a
 *   uniform field E along y (positive = up). After the plates it is in free flight to a screen a distance D
 *   beyond the plates.
 * - System (pair): charges +q and −q at the ends of a light rigid insulating rod of length d, with point masses
 *   m₊ (at +q) and m₋ (at −q), free to move in the plane of a uniform field E along +x (a frictionless table).
 *   θ is the angle from E to the rod's direction from −q to +q, counter-clockwise positive.
 * - Dynamics (tube): a = qE/m along y, v_x constant, so y = qE·x²/(2mv²) inside the field and a straight line of
 *   slope qEL/(mv²) after it. In motion.ts terms the force is the constant F = qE.
 * - Dynamics (pair): the two forces ±qE cancel, so the centre of mass stays at rest (or keeps its velocity). About
 *   the centre of mass the couple gives τ_z = −qdE·sin θ, the moment of inertia is I = μd² with
 *   μ = m₊m₋/(m₊ + m₋), and Iθ̈ = τ_z is the pendulum equation θ̈ = −ω₀² sin θ with ω₀² = qE/(μd).
 * - Boundary: the beam is stopped by a plate if |y| reaches the half-gap inside the field.
 * - Ignored: gravity on the beam particle (for an electron mg/eE ~ 10⁻¹⁴ at 10³ N/C) and on the pair (the table
 *   holds it), fringe fields at the plate edges, relativity (v ≤ 4·10⁷ m/s is 13% of c: ≲ 1% error), the field
 *   the pair's own charges make (a charge never feels its own field; the pull between +q and −q lies along the
 *   rod and is taken up by it), radiation.
 * - Valid when: the field is uniform over the region the particle or the pair occupies.
 * - Failure modes: E = 0 gives a straight line (the plate-hit distance is only computed when the beam is stopped,
 *   which needs E ≠ 0); v = 0 is not a beam. A pair released exactly at θ = π stays there (unstable equilibrium):
 *   any rounding error starts it turning.
 */

import type { Force } from './motion';
import type { Vec2, Vec3 } from './vec';

/* ------------------------------------------------------------------ one charge */

/** Acceleration along the field axis, a = qE/m [m/s²] (signed with q·E). */
export const acceleration = (q: number, m: number, E: number): number => (q * E) / m;

/** The constant force of a uniform field on a charge q, F = qE, as a motion.ts force [N]. */
export const uniformFieldForce =
  (q: number, E: Vec3): Force =>
  () => [q * E[0], q * E[1], q * E[2]];

/** Transverse displacement after travelling x along the entry direction, y = qEx²/(2mv²) [m]. */
export const deflection = (q: number, m: number, E: number, v: number, x: number): number => (q * E * x * x) / (2 * m * v * v);

/** Released from rest, the charge crosses a distance s along its force: t = √(2ms/|qE|), v = √(2|qE|s/m). */
export function fromRest(q: number, m: number, E: number, s: number): { time: number; speed: number } {
  const a = Math.abs(acceleration(q, m, E));
  return { time: Math.sqrt((2 * s) / a), speed: Math.sqrt(2 * a * s) };
}

export interface CrtGeometry {
  /** length of the plates along x [m] */
  plateLength: number;
  /** half the gap between the plates [m] */
  halfGap: number;
  /** distance from the end of the plates to the screen [m] */
  screenDistance: number;
}

export interface CrtResult {
  /** the beam reaches the screen, or is stopped by a plate */
  outcome: 'screen' | 'plate';
  /** deflection at the end of the plates, y = qEL²/(2mv²) [m]; capped at ±halfGap when stopped */
  yExit: number;
  /** tan of the exit angle, qEL/(mv²) */
  slope: number;
  /** y on the screen [m]; NaN when the beam is stopped by a plate */
  yScreen: number;
  /** where the beam hits a plate: x from the plate entrance, y of that plate [m]; NaN otherwise */
  xHit: number;
  yHit: number;
  /** time spent between the plates, L/v [s] */
  transitTime: number;
}

export function crtPath(q: number, m: number, E: number, v: number, g: CrtGeometry): CrtResult {
  const L = g.plateLength;
  const yFull = deflection(q, m, E, v, L);
  const slope = (q * E * L) / (m * v * v);
  const transitTime = L / v;
  if (Math.abs(yFull) >= g.halfGap) {
    // y(x) = ±halfGap  →  x = sqrt(2·halfGap·m·v² / |qE|)
    const xHit = Math.sqrt((2 * g.halfGap * m * v * v) / Math.abs(q * E));
    return {
      outcome: 'plate',
      yExit: Math.sign(yFull) * g.halfGap,
      slope,
      yScreen: NaN,
      xHit,
      yHit: Math.sign(yFull) * g.halfGap,
      transitTime,
    };
  }
  return { outcome: 'screen', yExit: yFull, slope, yScreen: yFull + slope * g.screenDistance, xHit: NaN, yHit: NaN, transitTime };
}

/**
 * Height of the beam at horizontal position x measured from the plate entrance [m]
 * (0 before the plates, a parabola between them, a straight line after them).
 */
export function beamY(q: number, m: number, E: number, v: number, g: CrtGeometry, x: number): number {
  if (x <= 0) return 0;
  if (x <= g.plateLength) return deflection(q, m, E, v, x);
  const yExit = deflection(q, m, E, v, g.plateLength);
  const slope = (q * E * g.plateLength) / (m * v * v);
  return yExit + slope * (x - g.plateLength);
}

/** Position after time t inside the field: x = vt (uniform), y = ½at² (uniformly accelerated). */
export function positionAtTime(q: number, m: number, E: number, v: number, t: number): [number, number] {
  return [v * t, 0.5 * acceleration(q, m, E) * t * t];
}

/* ------------------------------------------------------- a pair of opposite charges */

export interface Pair {
  /** the magnitude of each charge [C] */
  q: number;
  /** the length of the rod [m] */
  d: number;
  /** the mass at +q and at −q [kg] */
  mPlus: number;
  mMinus: number;
}

/** Positions of +q and −q for a rod at angle θ whose centre of mass is at `cm` [m]. */
export function pairPositions(p: Pair, theta: number, cm: Vec2 = [0, 0]): { plus: Vec2; minus: Vec2 } {
  const M = p.mPlus + p.mMinus;
  const rPlus = (p.mMinus / M) * p.d; // distance of +q from the centre of mass
  const rMinus = (p.mPlus / M) * p.d;
  const u: Vec2 = [Math.cos(theta), Math.sin(theta)];
  return {
    plus: [cm[0] + rPlus * u[0], cm[1] + rPlus * u[1]],
    minus: [cm[0] - rMinus * u[0], cm[1] - rMinus * u[1]],
  };
}

/** The forces of a uniform field E (a vector) on +q and on −q, and their sum [N]. */
export function pairForces(q: number, E: Vec2): { plus: Vec2; minus: Vec2; net: Vec2 } {
  const plus: Vec2 = [q * E[0], q * E[1]];
  const minus: Vec2 = [-q * E[0], -q * E[1]];
  return { plus, minus, net: [plus[0] + minus[0], plus[1] + minus[1]] };
}

/** z-component of the torque of the two field forces about the point `about` [N·m]. */
export function pairTorqueAbout(p: Pair, theta: number, E: Vec2, about: Vec2, cm: Vec2 = [0, 0]): number {
  const { plus, minus } = pairPositions(p, theta, cm);
  const f = pairForces(p.q, E);
  const cz = (r: Vec2, F: Vec2) => (r[0] - about[0]) * F[1] - (r[1] - about[1]) * F[0];
  return cz(plus, f.plus) + cz(minus, f.minus);
}

/** z-component of the torque in a field E along +x: τ_z = −qdE·sin θ (it turns the rod toward θ = 0) [N·m]. */
export const pairTorque = (q: number, d: number, E: number, theta: number): number => -q * d * E * Math.sin(theta);

/** Moment of inertia about the centre of mass, I = μd² with μ = m₊m₋/(m₊ + m₋) [kg·m²]. */
export const pairInertia = (p: Pair): number => ((p.mPlus * p.mMinus) / (p.mPlus + p.mMinus)) * p.d * p.d;

/** Angular frequency of small swings about θ = 0, ω₀ = √(qdE/I) = √(qE/(μd)) [rad/s]. */
export const pairOmega0 = (p: Pair, E: number): number => Math.sqrt((p.q * p.d * E) / pairInertia(p));

/** Work the field does as the rod turns from θ₀ to θ: W = qEd(cos θ − cos θ₀) [J]. */
export const pairWork = (q: number, d: number, E: number, theta0: number, theta: number): number =>
  q * E * d * (Math.cos(theta) - Math.cos(theta0));

/** Angular speed at θ for a rod released from rest at θ₀: ½Iω² = qEd(cos θ − cos θ₀) [rad/s]. */
export function pairAngularSpeed(p: Pair, E: number, theta0: number, theta: number): number {
  const w = pairWork(p.q, p.d, E, theta0, theta);
  return w <= 0 ? 0 : Math.sqrt((2 * w) / pairInertia(p));
}

/**
 * Complete elliptic integral of the first kind K(k), by the arithmetic-geometric mean, for 0 ≤ |k| ≤ 1.
 * K diverges logarithmically as |k| → 1 (a swing released at the unstable equilibrium never comes back), so
 * |k| ≥ 1 returns Infinity.
 */
export function ellipticK(k: number): number {
  if (Math.abs(k) >= 1) return Infinity;
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-15 * a; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return Math.PI / (2 * a);
}

/** Period of the swing released from rest at amplitude θ₀ (0 < θ₀ < π): T = 4K(sin(θ₀/2))/ω₀ [s]. */
export const pairPeriod = (omega0: number, theta0: number): number => (4 * ellipticK(Math.sin(Math.abs(theta0) / 2))) / omega0;

export interface Swing {
  theta: number;
  omega: number;
}

/** One RK4 step of θ̈ = −ω₀² sin θ. */
export function swingStep(s: Swing, omega0: number, dt: number): Swing {
  const w2 = omega0 * omega0;
  const f = (th: number, om: number): [number, number] => [om, -w2 * Math.sin(th)];
  const k1 = f(s.theta, s.omega);
  const k2 = f(s.theta + (dt / 2) * k1[0], s.omega + (dt / 2) * k1[1]);
  const k3 = f(s.theta + (dt / 2) * k2[0], s.omega + (dt / 2) * k2[1]);
  const k4 = f(s.theta + dt * k3[0], s.omega + dt * k3[1]);
  return {
    theta: s.theta + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    omega: s.omega + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
  };
}

/**
 * The period measured by integration: release from rest at θ₀ > 0, step until θ crosses 0 going down, then find
 * the last partial step h with θ(h) = 0 by Newton's method on the RK4 step itself (so the crossing keeps RK4's
 * accuracy); a quarter period, by the symmetry of the swing [s].
 */
export function swingPeriodNumeric(omega0: number, theta0: number, dt: number): number {
  let s: Swing = { theta: theta0, omega: 0 };
  let t = 0;
  for (let i = 0; i < 1e8; i++) {
    const n = swingStep(s, omega0, dt);
    if (n.theta <= 0) {
      let h = (dt * s.theta) / (s.theta - n.theta);
      for (let k = 0; k < 8; k++) {
        const m = swingStep(s, omega0, h);
        h -= m.theta / m.omega;
      }
      return 4 * (t + h);
    }
    s = n;
    t += dt;
  }
  return NaN;
}
