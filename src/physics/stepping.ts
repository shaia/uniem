/**
 * Stepping an equation of motion (lesson 0.5): a charge in a uniform field, moved forward in time steps by forward
 * Euler or by classical RK4 (motion.ts' rk4Step), and compared with the exact motion and with a conservation law.
 *
 * MODEL SPECIFICATION
 * - System: one point charge q of mass m in static, uniform fields: an electric field E and a magnetic field B.
 *   The force on it is the given Lorentz force F = qE + qv×B (the electric part is chapter 1's; the magnetic part
 *   is chapter 9's, used here only as a given formula: it is perpendicular to v).
 * - Dynamics: Newton's second law, ṙ = v, v̇ = F/m. Forward Euler: r ← r + v·Δt, v ← v + a(r, v)·Δt, both with
 *   the values at the start of the step. RK4: motion.ts. Exact motion: in E alone, r = r₀ + v₀t + ½(qE/m)t²; in B
 *   alone along z with v₀ in the xy plane, a circle of radius R = m|v₀|/(|q|B) at the angular frequency
 *   ω = qB/m (clockwise seen from +z for q > 0), with constant speed.
 * - Boundary: initial position and velocity; a fixed total time T split into N equal steps, Δt = T/N.
 * - Ignored: radiation by the accelerated charge, relativity (|v| ≪ c), gravity, the field the charge itself makes
 *   (a charge never feels its own field).
 * - Valid when: Δt is small against the time over which the force changes (1/ω in B). Errors at fixed T: Euler
 *   O(Δt), RK4 O(Δt⁴). For a constant force RK4 is exact and Euler's velocity is exact, its position lags by
 *   ½aTΔt. In B, every Euler step multiplies |v|² by exactly 1 + (ωΔt)² (the added aΔt is perpendicular to v).
 * - Failure modes: ωΔt ≳ 1 makes Euler useless (the speed grows by a large factor each step) and RK4 inaccurate;
 *   B must lie along z and v₀ in the xy plane for `circleAt` (the code steps any directions, the exact circle
 *   is only for that case).
 */

import { rk4Step, type Body, type Force } from './motion';
import { cross3, type Vec3 } from './vec';

export type { Body, Force, Vec3 };
export type Method = 'euler' | 'rk4';

/** The Lorentz force qE + qv×B of uniform fields E and B, as a motion.ts force. */
export const lorentzForce =
  (q: number, E: Vec3, B: Vec3): Force =>
  (_pos, vel) => {
    const vb = cross3(vel, B);
    return [q * (E[0] + vb[0]), q * (E[1] + vb[1]), q * (E[2] + vb[2])];
  };

/** One forward-Euler step: position and velocity both advanced with the values at the start of the step. */
export function eulerStep(b: Body, F: Force, t: number, dt: number): Body {
  const f = F(b.pos, b.vel, t);
  return {
    ...b,
    pos: [b.pos[0] + b.vel[0] * dt, b.pos[1] + b.vel[1] * dt, b.pos[2] + b.vel[2] * dt],
    vel: [b.vel[0] + (f[0] / b.m) * dt, b.vel[1] + (f[1] / b.m) * dt, b.vel[2] + (f[2] / b.m) * dt],
  };
}

/** The bodies at t = 0, Δt, …, T (N + 1 of them) by the chosen method. */
export function run(method: Method, b0: Body, F: Force, T: number, N: number): Body[] {
  const dt = T / N;
  const step = method === 'euler' ? eulerStep : rk4Step;
  const out: Body[] = [b0];
  let b = b0;
  for (let i = 0; i < N; i++) {
    b = step(b, F, i * dt, dt);
    out.push(b);
  }
  return out;
}

export const speed = (b: Body): number => Math.hypot(b.vel[0], b.vel[1], b.vel[2]);
export const kinetic = (b: Body): number => 0.5 * b.m * (b.vel[0] ** 2 + b.vel[1] ** 2 + b.vel[2] ** 2);

/** The exact position in a uniform electric field E (no B) at time t. */
export function uniformEAt(b0: Body, q: number, E: Vec3, t: number): Vec3 {
  const k = (0.5 * q * t * t) / b0.m;
  return [b0.pos[0] + b0.vel[0] * t + k * E[0], b0.pos[1] + b0.vel[1] * t + k * E[1], b0.pos[2] + b0.vel[2] * t + k * E[2]];
}

/** Signed angular frequency ω = qB/m about +z (positive: the charge turns clockwise seen from +z). */
export const cyclotronOmega = (q: number, B: number, m: number): number => (q * B) / m;

/** Radius of the circle in a uniform B ⟂ v: R = m v/(|q| B). */
export const cyclotronRadius = (m: number, v: number, q: number, B: number): number => (m * v) / (Math.abs(q) * B);

/**
 * The exact position at time t of a charge in a uniform B = B ẑ with v₀ in the xy plane: v(t) is v₀ turned by
 * the angle −ωt, and r(t) = r₀ + ∫v dt.
 */
export function circleAt(b0: Body, q: number, B: number, t: number): Vec3 {
  const w = cyclotronOmega(q, B, b0.m);
  const [vx, vy] = b0.vel;
  if (w === 0) return [b0.pos[0] + vx * t, b0.pos[1] + vy * t, b0.pos[2] + b0.vel[2] * t];
  const s = Math.sin(w * t);
  const c = Math.cos(w * t);
  // ∫₀ᵗ (vx cos ωt′ + vy sin ωt′, −vx sin ωt′ + vy cos ωt′) dt′
  return [b0.pos[0] + (vx * s + vy * (1 - c)) / w, b0.pos[1] + (-vx * (1 - c) + vy * s) / w, b0.pos[2] + b0.vel[2] * t];
}

/** Euler in uniform B: the factor by which |v|² (and the kinetic energy) grows after N steps, (1 + (ωΔt)²)^N. */
export const eulerEnergyGrowth = (omegaDt: number, N: number): number => (1 + omegaDt * omegaDt) ** N;

/** Euler from rest under a constant force: x_N/x_exact = (N − 1)/N. */
export const eulerConstantForceRatio = (N: number): number => (N - 1) / N;
