/**
 * The electric force against gravity, over every scale from a nucleus to the stars (lesson 0.1, figure 0.1א).
 *
 * MODEL SPECIFICATION
 * - System: two bodies a distance r apart: two elementary particles (protons, electrons), or two large bodies
 *   (the Earth and the Moon) that each carry a fraction f more electrons than protons.
 * - Dynamics: none; both forces are evaluated for a given r (static). Coulomb's law and Newton's law of
 *   gravitation, magnitudes only: F_e = k|q₁q₂|/r², F_g = Gm₁m₂/r².
 * - Boundary: unbounded empty space; nothing else nearby.
 * - Ignored: the strong force (between protons, below ~10⁻¹⁵ m) and the weak force, the quantum structure of
 *   the atom (the electron–proton pair only asks how strong the two laws are at a given r), the motion of the charges
 *   (magnetic forces), and, for large bodies, their size: each is a point at its centre, which is exact for
 *   spherical bodies (chapter 2) as long as they do not overlap.
 * - A body of mass M holds about M/(2m_p) protons (half its nucleons; `electronsIn` of dimensions.ts) and, when
 *   neutral, as many electrons. An excess fraction f gives it a charge of magnitude f·e·M/(2m_p).
 * - Valid when: two protons, r ≳ 10⁻¹⁵ m (below it the strong force dominates and the point model fails). Pairs
 *   with an electron (ee, ep) feel no strong force: the classical picture of two point charges holds above atomic
 *   sizes (~10⁻¹⁰ m); below them quantum mechanics describes the motion, and the plot shows only the ratio of the two
 *   force laws there. The Earth and the Moon: r larger than the sum of the radii (8.1·10⁶ m).
 * - Failure modes: forces diverge as r → 0 (callers keep r > 0); f is a magnitude (both bodies carry an excess of
 *   the same sign, so the electric force is a repulsion).
 */

import { electricToGravityRatio, gravityForce } from './coulomb';
import { C_LIGHT, E_CHARGE, G_NEWTON, K, M_EARTH, M_ELECTRON, M_MOON, M_PROTON } from './constants';
import { electronsIn } from './dimensions';

/** Mean Earth–Moon distance [m] (a landmark on the distance axis). */
export const D_EARTH_MOON = 3.84e8;
/** A year [s] (365.25 days) and the light-year [m]. */
export const YEAR = 3.156e7;
export const LIGHT_YEAR = C_LIGHT * YEAR;

/** Coulomb's law, magnitude only [N]. */
export const electricForce = (q1: number, q2: number, r: number): number => (K * Math.abs(q1 * q2)) / (r * r);

export interface Body {
  q: number;
  m: number;
}

export const PROTON: Body = { q: E_CHARGE, m: M_PROTON };
export const ELECTRON: Body = { q: -E_CHARGE, m: M_ELECTRON };

export type PairName = 'pp' | 'ep' | 'ee' | 'bodies';

/** Magnitude of the charge on a body of mass `m` with a fraction `f` of excess electrons [C]. */
export const excessCharge = (m: number, f: number): number => f * electronsIn(m) * E_CHARGE;

/** The two bodies of a pair; for 'bodies', the Earth and the Moon with excess fraction `f`. */
export function pairBodies(pair: PairName, f = 0): [Body, Body] {
  switch (pair) {
    case 'pp':
      return [PROTON, PROTON];
    case 'ep':
      return [ELECTRON, PROTON];
    case 'ee':
      return [ELECTRON, ELECTRON];
    case 'bodies':
      return [
        { q: -excessCharge(M_EARTH, f), m: M_EARTH },
        { q: -excessCharge(M_MOON, f), m: M_MOON },
      ];
  }
}

/** Both forces at distance r [N]. */
export function forcesAt(pair: PairName, r: number, f = 0): { fe: number; fg: number } {
  const [a, b] = pairBodies(pair, f);
  return { fe: electricForce(a.q, b.q, r), fg: gravityForce(a.m, b.m, r) };
}

/** F_e/F_g of a pair: the r² cancels, so it does not depend on the distance. */
export function pairRatio(pair: PairName, f = 0): number {
  const [a, b] = pairBodies(pair, f);
  return electricToGravityRatio(a.q, b.q, a.m, b.m);
}

/**
 * F_e/F_g for two bodies of ANY masses that each carry the same excess fraction f:
 * k(f e M₁/2m_p)(f e M₂/2m_p)/(G M₁M₂) = f²·ke²/(4Gm_p²). Neither the masses nor the distance survive.
 */
export const sameFractionRatio = (f: number): number => (f * f * K * E_CHARGE * E_CHARGE) / (4 * G_NEWTON * M_PROTON * M_PROTON);

/** The excess fraction at which the repulsion of two such bodies cancels their gravity: 2m_p√(G/k)/e. */
export const balanceFraction = (): number => (2 * M_PROTON * Math.sqrt(G_NEWTON / K)) / E_CHARGE;

/** The charge-to-mass ratio at which two identical bodies feel equal electric and gravitational forces [C/kg]. */
export const balanceChargeToMass = (): number => Math.sqrt(G_NEWTON / K);
