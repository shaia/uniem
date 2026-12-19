/**
 * The fields figure DivCurlProbe needs in uniem beyond divcurl.ts (lessons 2.5 and 2.6; the loop mode serves 3.2):
 * a thick charged plate, whose field grows along itself (∂Ex/∂x ≠ 0), and two fields whose components depend only
 * on the other coordinate, a shear and a rotation, whose divergence is zero although the field is not uniform.
 * PROBE_FIELDS joins them to divcurl.ts's FIELDS, unchanged, so the figure reads one table.
 *
 * MODEL SPECIFICATION
 * - System: static fields that do not depend on z (the axis out of the page), drawn in the z = 0 plane, as in
 *   divcurl.ts:
 *   - plate: an infinite plate |x| < d (parallel to the yz plane) of insulating material with a uniform charge
 *     density ρ. By symmetry E is along x, odd in x; Gauss's law on a box from −x to x gives
 *     E = ρx/ε₀ inside and ±ρd/ε₀ outside (the field of a sheet σ = 2ρd, σ/(2ε₀)). ∇·E = ρ/ε₀ inside, 0 outside.
 *   - shear: E = (s·y, 0). Straight parallel lines whose strength grows across them; ∇·E = 0, (∇×E)_z = −s.
 *   - swirl: E = w·(−y, x). Circles about the origin; ∇·E = 0, (∇×E)_z = 2w.
 *   The shear and the swirl are not electrostatic (their curl is not zero): an electric field of that shape exists
 *   only where a magnetic field changes in time (chapter 11). Their divergence is zero, so by Gauss's law they need
 *   no charge (density 0). In lesson 2.5 they stand for "a vector field" whose divergence is computed.
 * - Dynamics: none.
 * - Boundary: the plate is infinite in y and z; the shear and the swirl fill the figure's window.
 * - Ignored: the plate's edges and the sources of the shear and swirl.
 * - Valid when: always, for the plate; the box straddling a face of the plate (x = ±d) has a flux, but no
 *   derivative exists there (∇·E jumps from ρ/ε₀ to 0), and the ratio Φ/V depends on where the box sits.
 * - Failure modes: none beyond divcurl.ts's (a line source on a probe edge).
 */

import { EPS0 } from './constants';
import { FIELDS, type FieldId, type TeachingField } from './divcurl';
import { rotationField, shearField, type Field2 } from './vectorcalc';

export const PLATE_RHO = 1e-6; // C/m³
export const PLATE_D = 0.03; // m, half-thickness
export const SHEAR_S = 4e4; // N/(C·m)
export const SWIRL_W = 4e4; // N/(C·m)

/** Field of an infinite plate |x| < d with uniform ρ: ρx/ε₀ inside, ±ρd/ε₀ outside, along x. */
export function plateField(rho: number, d: number): Field2 {
  return (x) => [(rho * Math.max(-d, Math.min(d, x))) / EPS0, 0];
}

export type ExtraFieldId = 'plate' | 'shear' | 'swirl';
export type ProbeFieldId = FieldId | ExtraFieldId;

/** A field the probe can be put in: divcurl.ts's TeachingField, with the wider id. */
export interface ProbeField extends Omit<TeachingField, 'id'> {
  id: ProbeFieldId;
}

export const EXTRA_FIELDS: Record<ExtraFieldId, ProbeField> = {
  plate: {
    id: 'plate',
    kind: 'E',
    F: plateField(PLATE_RHO, PLATE_D),
    density: (x) => (Math.abs(x) < PLATE_D ? PLATE_RHO : 0),
    size: PLATE_D,
  },
  shear: { id: 'shear', kind: 'E', F: shearField(SHEAR_S), density: () => 0 },
  swirl: { id: 'swirl', kind: 'E', F: rotationField(SWIRL_W), density: () => 0 },
};

/** Every field of the figure: divcurl.ts's eight, unchanged, and the three above. */
export const PROBE_FIELDS: Record<ProbeFieldId, ProbeField> = { ...FIELDS, ...EXTRA_FIELDS };

/** Does the square of side a centred at (cx, cy) contain the field's line source or thin wire? */
export function probeEnclosesSource(f: ProbeField, cx: number, cy: number, a: number): boolean {
  if (!f.singular) return false;
  return Math.abs(f.singular[0] - cx) < a / 2 && Math.abs(f.singular[1] - cy) < a / 2;
}

/**
 * The charge inside a cube of side a centred at (cx, cy) in the plate, per ε₀: ρ/ε₀ times the part of the cube's
 * volume inside |x| < d. By Gauss's law this is the cube's flux, wherever the cube sits.
 */
export function plateCubeFlux(rho: number, d: number, cx: number, a: number): number {
  const inside = Math.max(0, Math.min(cx + a / 2, d) - Math.max(cx - a / 2, -d));
  return (rho / EPS0) * inside * a * a;
}
