import { describe, expect, it } from 'vitest';
import { EPS0 } from '~/physics/constants';
import { boxReading, FIELDS, loopReading, splitProbe } from '~/physics/divcurl';
import {
  EXTRA_FIELDS,
  PLATE_D,
  PLATE_RHO,
  plateCubeFlux,
  plateField,
  probeEnclosesSource,
  PROBE_FIELDS,
  SHEAR_S,
  SWIRL_W,
} from '~/physics/divfields';
import { relativeError } from '~/physics/vec';
import { squareFlux } from '~/physics/vectorcalc';

const plate = EXTRA_FIELDS.plate.F;
const DIV = PLATE_RHO / EPS0;

describe('analytic limits', () => {
  it('inside the plate the box reads ∇·E = ρ/ε₀, outside it reads 0', () => {
    const inside = boxReading(plate, 0.01, 0.02, 0.01, 200);
    expect(relativeError(inside.ratio, DIV)).toBeLessThan(1e-9);
    expect(relativeError(inside.limit, DIV)).toBeLessThan(1e-6);
    expect(Math.abs(boxReading(plate, 0.07, -0.02, 0.02, 200).ratio)).toBeLessThan(1e-9 * DIV);
  });

  it('the plate field is ρx/ε₀ inside and, outside, the field of a sheet σ = 2ρd: σ/(2ε₀)', () => {
    expect(relativeError(plate(0.02, 0)[0], (PLATE_RHO * 0.02) / EPS0)).toBeLessThan(1e-12);
    const sigma = 2 * PLATE_RHO * PLATE_D;
    expect(relativeError(plate(0.1, 0)[0], sigma / (2 * EPS0))).toBeLessThan(1e-12);
    expect(relativeError(plate(-0.1, 0.05)[0], -sigma / (2 * EPS0))).toBeLessThan(1e-12);
    expect(plate(0.02, 0)[1]).toBe(0);
  });

  it('a box centred on the face of the plate holds half its volume of charge: Φ/V = ρ/(2ε₀) for any size a < 2d', () => {
    for (const a of [0.01, 0.02, 0.04]) {
      expect(relativeError(boxReading(plate, PLATE_D, 0, a, 400).ratio, DIV / 2)).toBeLessThan(1e-6);
    }
  });

  it('the shear field: zero net flux out of any box, circulation −s·a² round any loop', () => {
    const F = EXTRA_FIELDS.shear.F;
    for (const [x, y, a] of [[0.05, 0.03, 0.04], [-0.07, -0.06, 0.02], [0, 0, 0.08]]) {
      expect(Math.abs(boxReading(F, x, y, a).flux)).toBeLessThan(1e-12 * SHEAR_S * a ** 3);
      expect(relativeError(loopReading(F, x, y, a).ratio, -SHEAR_S)).toBeLessThan(1e-9);
    }
  });

  it('the swirl: zero net flux out of any box, circulation 2w·a² round any loop', () => {
    const F = EXTRA_FIELDS.swirl.F;
    for (const [x, y, a] of [[0.05, 0.03, 0.04], [0, 0, 0.06]]) {
      expect(Math.abs(boxReading(F, x, y, a).flux)).toBeLessThan(1e-12 * SWIRL_W * a ** 3);
      expect(relativeError(loopReading(F, x, y, a).ratio, 2 * SWIRL_W)).toBeLessThan(1e-9);
    }
  });
});

describe('conservation and identities', () => {
  it('Gauss for the plate: the cube’s flux is (ρ/ε₀) × its volume inside the plate, wherever it sits', () => {
    for (const cx of [0, 0.02, 0.03, 0.035, 0.05, -0.028]) {
      const a = 0.03;
      const exact = plateCubeFlux(PLATE_RHO, PLATE_D, cx, a);
      const sampled = boxReading(plate, cx, 0.01, a, 2000).flux;
      expect(Math.abs(sampled - exact)).toBeLessThan(1e-4 * DIV * a ** 3);
    }
  });

  it('divergence theorem: every small cube, and their sum, carries (ρ/ε₀) × its volume inside the plate', () => {
    // the analytic side: plateCubeFlux integrates ρ/ε₀ over the part of a cube inside |x| ≤ d. A cube outside the
    // plate must read 0, a cube cut by the face a fraction of ρb³/ε₀; the sampler only sees the field on the faces.
    for (const [x0, a, N] of [[0.025, 0.04, 4], [0.0525, 0.08, 5], [0.03, 0.06, 3], [-0.01, 0.05, 5]] as const) {
      const r = splitProbe(plate, x0, 0.01, a, N, 'box', 60);
      const b = a / N;
      r.parts.forEach((v, k) => {
        const xi = x0 - a / 2 + ((k % N) + 0.5) * b;
        const exact = plateCubeFlux(PLATE_RHO, PLATE_D, xi, b);
        if (exact === 0) expect(Math.abs(v)).toBeLessThan(1e-9 * (PLATE_RHO / EPS0) * b ** 3);
        else expect(relativeError(v, exact)).toBeLessThan(1e-9);
      });
      expect(relativeError(r.sum, plateCubeFlux(PLATE_RHO, PLATE_D, x0, a))).toBeLessThan(1e-9);
    }
  });

  it('the shear and the swirl: every small cube has zero flux, so their sum is zero', () => {
    for (const id of ['shear', 'swirl'] as const) {
      const r = splitProbe(EXTRA_FIELDS[id].F, 0.03, 0.02, 0.05, 3, 'box', 24);
      for (const p of r.parts) expect(Math.abs(p)).toBeLessThan(1e-12 * 1e4 * 0.05 ** 3);
    }
  });

  it('PROBE_FIELDS carries divcurl.ts’s fields unchanged and adds three electric fields with no line source', () => {
    for (const id of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) expect(PROBE_FIELDS[id].F).toBe(FIELDS[id].F);
    for (const f of Object.values(EXTRA_FIELDS)) {
      expect(f.kind).toBe('E');
      expect(probeEnclosesSource(f, 0, 0, 0.05)).toBe(false);
    }
    expect(probeEnclosesSource(PROBE_FIELDS.line, 0.01, 0, 0.04)).toBe(true);
    expect(probeEnclosesSource(PROBE_FIELDS.line, 0.03, 0, 0.04)).toBe(false);
  });
});

describe('scaling', () => {
  it('doubling ρ doubles the plate’s ∇·E and its outside field', () => {
    const F2 = plateField(2 * PLATE_RHO, PLATE_D);
    expect(relativeError(boxReading(F2, 0, 0, 0.02).ratio, 2 * DIV)).toBeLessThan(1e-9);
    expect(relativeError(F2(0.1, 0)[0], 2 * plate(0.1, 0)[0])).toBeLessThan(1e-12);
  });

  it('for a field linear in x and y the ratio does not depend on the box size', () => {
    for (const a of [0.005, 0.02, 0.05]) {
      expect(relativeError(boxReading(plate, 0, 0.01, a).ratio, DIV)).toBeLessThan(1e-9);
    }
  });
});

describe('convergence', () => {
  it('a box straddling the face of the plate: Σ (∇·E at each small cube’s centre) × its volume converges to the flux', () => {
    // the volume side of the divergence theorem as a Riemann sum; ∇·E jumps at x = d, so the error falls like 1/N
    const cx = 0.0237;
    const a = 0.02;
    const flux = squareFlux(plate, cx, 0, a, 400) * a;
    const riemann = (N: number) => {
      const b = a / N;
      let s = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) s += (EXTRA_FIELDS.plate.density(cx - a / 2 + (i + 0.5) * b, 0) / EPS0) * b * b * a;
      return s;
    };
    const err = (N: number) => Math.abs(riemann(N) - flux);
    expect(err(7)).toBeGreaterThan(0);
    expect(err(70)).toBeLessThan(err(7));
    expect(err(700) / flux).toBeLessThan(2e-3);
  });

  it('the graded rod read at the figure’s probe point: Φ/V tends to ρ₀s/(Rε₀) as the box shrinks', () => {
    const f = PROBE_FIELDS.graded;
    const want = f.density(0.03, 0) / EPS0;
    const e1 = Math.abs(boxReading(f.F, 0.03, 0, 0.02, 400).ratio - want);
    const e2 = Math.abs(boxReading(f.F, 0.03, 0, 0.01, 400).ratio - want);
    expect(e2).toBeLessThan(e1);
    expect(relativeError(boxReading(f.F, 0.03, 0, 0.0025, 400).ratio, want)).toBeLessThan(1e-3);
  });
});
