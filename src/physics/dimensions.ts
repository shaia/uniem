/**
 * Dimensions and orders of magnitude (lesson 1.1): the bookkeeping behind dimensional analysis and
 * order-of-magnitude estimates, with charge as a fourth base dimension. The figure DimensionLab draws it;
 * the lesson's worked examples, its workbook and its bank recompute with it.
 *
 * MODEL SPECIFICATION
 * - System: a physical quantity is described by its dimension, the exponents (a, b, c, d) of mass M,
 *   length L, time T and charge Q in [x] = M^a L^b T^c Q^d. SI takes the current as its fourth base
 *   quantity; for electrostatics charge is the natural one, and the two are related by [Q] = [I][T]
 *   (1 C = 1 A·s). A pure number, an angle in radians and a ratio of two like quantities have
 *   [x] = M⁰L⁰T⁰Q⁰ (dimensionless).
 * - Rules: the dimension of a product is the sum of the exponent vectors, of a power p of x it is
 *   p·[x]. Only quantities of one dimension may be added, subtracted or compared; the argument of
 *   exp, ln, sin and cos is dimensionless.
 * - Why k has a dimension: SI fixes the coulomb independently of the newton, the metre and the
 *   second, so Coulomb's law F = kq₁q₂/r² needs a constant with [k] = M L³ T⁻² Q⁻² to turn C²/m² into
 *   newtons. A unit system that declares k = 1 dimensionless (Gaussian units) must instead give charge
 *   the mechanical dimension M^½ L^{3/2} T⁻¹ (`gaussianChargeDim`). The course writes SI only.
 * - Dimensional analysis: a target y assumed to depend only on x₁ … xₙ is written y = C·∏ xᵢ^pᵢ with C
 *   a dimensionless constant. Matching M, L, T and Q gives four linear equations A·p = [y], where the
 *   columns of the 4×n matrix A are the [xᵢ]. `solveExponents` returns one solution (free exponents
 *   set to 0) and a basis of the null space of A: each null vector is a dimensionless group, and with
 *   k of them the analysis fixes y only up to an unknown function of the k groups, not up to a
 *   constant. The constant C itself (a 4π, a 2, a ½) is never fixed by dimensions.
 * - Orders of magnitude: the order of x > 0 is the power of ten nearest x on a logarithmic scale,
 *   10^round(log₁₀ x); the boundary between 10ⁿ and 10ⁿ⁺¹ is √10·10ⁿ ≈ 3.16·10ⁿ. Two values are "of
 *   the same order" when their ratio is below √10 either way. A product of estimated factors has
 *   log₁₀ equal to the sum of the factors' log₁₀: multiplication is addition on the log axis.
 * - Ignored: temperature and amount of substance; numerical constants (4π, 2, ½), which dimensional
 *   analysis can never fix; signs (an order of magnitude is of |x|).
 * - Valid when: the list of variables is complete. A missing variable (a forgotten ħ in the size of an
 *   atom) gives a confident wrong answer, and an extra one (c beside ħ) leaves a dimensionless group
 *   free; nothing here can detect either.
 * - Failure modes: `solveExponents` eliminates in floating point with a pivot threshold of 1e-9; the
 *   exponents are small rationals (halves, thirds), so the results are exact to ~1e-15. An inconsistent
 *   system (no product of the xᵢ has the target's dimension) returns `particular: null`.
 */

import { E_CHARGE, G, H_PLANCK, K, M_PROTON } from './constants';

/** Exponents of [M, L, T, Q]. */
export type Dim = readonly [number, number, number, number];

export const BASE = ['M', 'L', 'T', 'Q'] as const;
const N_BASE = BASE.length;

/** The dimensions of the quantities the course uses, by name. */
export const DIM = {
  none: [0, 0, 0, 0],
  mass: [1, 0, 0, 0],
  length: [0, 1, 0, 0],
  time: [0, 0, 1, 0],
  charge: [0, 0, 0, 1],
  area: [0, 2, 0, 0],
  volume: [0, 3, 0, 0],
  frequency: [0, 0, -1, 0],
  velocity: [0, 1, -1, 0],
  acceleration: [0, 1, -2, 0],
  force: [1, 1, -2, 0],
  momentum: [1, 1, -1, 0],
  energy: [1, 2, -2, 0],
  power: [1, 2, -3, 0],
  pressure: [1, -1, -2, 0],
  density: [1, -3, 0, 0],
  linearDensity: [1, -1, 0, 0],
  viscosity: [1, -1, -1, 0],
  springConstant: [1, 0, -2, 0],
  linearDrag: [1, 0, -1, 0],
  quadraticDrag: [1, -1, 0, 0],
  gravConstant: [-1, 3, -2, 0],
  angularMomentum: [1, 2, -1, 0],
  /** the reduced Planck constant ħ = h/2π has the dimension of an angular momentum */
  action: [1, 2, -1, 0],
  current: [0, 0, -1, 1],
  /** k in F = kq₁q₂/r²: N·m²/C² */
  coulombConstant: [1, 3, -2, -2],
  /** ε₀ = 1/(4πk): C²/(N·m²) */
  permittivity: [-1, -3, 2, 2],
  /** E = F/q: N/C */
  electricField: [1, 1, -2, -1],
  linearChargeDensity: [0, -1, 0, 1],
  surfaceChargeDensity: [0, -2, 0, 1],
  volumeChargeDensity: [0, -3, 0, 1],
} as const satisfies Record<string, Dim>;

/** [x^p]. */
export const dimPow = (d: Dim, p: number): Dim => [d[0] * p, d[1] * p, d[2] * p, d[3] * p];

/** [∏ xᵢ^pᵢ] = Σ pᵢ[xᵢ]. */
export function dimProduct(factors: readonly { dim: Dim; power: number }[]): Dim {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (const f of factors) for (let k = 0; k < N_BASE; k++) out[k] += f.dim[k] * f.power;
  return out;
}

/** a − b, component by component: what is still missing to turn [b] into [a]. */
export const dimGap = (a: Dim, b: Dim): Dim => [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]];

export const dimEqual = (a: Dim, b: Dim, tol = 1e-9) => a.every((x, k) => Math.abs(x - b[k]) < tol);

export const isDimensionless = (d: Dim, tol = 1e-9) => dimEqual(d, DIM.none, tol);

/**
 * The dimension charge would need if Coulomb's law had a dimensionless constant 1, as in Gaussian
 * units: q² = F·r², so [q] = (M L T⁻²·L²)^½ = M^½ L^{3/2} T⁻¹ (no Q at all).
 */
export const gaussianChargeDim: Dim = dimPow(dimProduct([{ dim: DIM.force, power: 1 }, { dim: DIM.length, power: 2 }]), 0.5);

/**
 * The SI unit of a dimension written with kg, m, s and C, e.g. [1, 3, -2, -2] → "kg·m^3·s^−2·C^−2".
 * A dimensionless quantity gives "1". Exponents that are not integers are written as fractions (½ → "1/2").
 */
export function siUnit(d: Dim): string {
  const names = ['kg', 'm', 's', 'C'];
  const parts: string[] = [];
  for (let k = 0; k < N_BASE; k++) {
    const e = d[k];
    if (Math.abs(e) < 1e-9) continue;
    parts.push(Math.abs(e - 1) < 1e-9 ? names[k] : `${names[k]}^${fraction(e)}`);
  }
  return parts.length ? parts.join('·') : '1';
}

/** A small rational exponent as text: 1.5 → "3/2", −0.5 → "−1/2", 2 → "2". */
export function fraction(x: number): string {
  for (const q of [1, 2, 3, 4, 6]) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-9) {
      const sign = p < 0 ? '−' : '';
      return q === 1 ? `${sign}${Math.abs(p)}` : `${sign}${Math.abs(p)}/${q}`;
    }
  }
  return x.toPrecision(3);
}

export interface ExponentSolution {
  /** one set of exponents with [∏ xᵢ^pᵢ] = target, the free ones set to 0; null if none exists */
  particular: number[] | null;
  /** a basis of the dimensionless combinations: each vector q has [∏ xᵢ^qᵢ] = 1 */
  nullspace: number[][];
  /** the number of independent equations among M, L, T, Q for these variables */
  rank: number;
}

/**
 * Solve Σ pᵢ[xᵢ] = target for the exponents pᵢ (the heart of dimensional analysis). Gauss–Jordan
 * elimination of the 4×n system with partial pivoting.
 */
export function solveExponents(target: Dim, dims: readonly Dim[]): ExponentSolution {
  const n = dims.length;
  // augmented matrix: one row per base dimension; columns the variables, then the target
  const A = BASE.map((_, k) => [...dims.map((d) => d[k]), target[k]]);
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < n && row < N_BASE; col++) {
    let best = row;
    for (let r = row + 1; r < N_BASE; r++) if (Math.abs(A[r][col]) > Math.abs(A[best][col])) best = r;
    if (Math.abs(A[best][col]) < 1e-9) continue;
    [A[row], A[best]] = [A[best], A[row]];
    const piv = A[row][col];
    for (let c = 0; c <= n; c++) A[row][c] /= piv;
    for (let r = 0; r < N_BASE; r++) {
      if (r === row) continue;
      const f = A[r][col];
      if (f !== 0) for (let c = 0; c <= n; c++) A[r][c] -= f * A[row][c];
    }
    pivots.push(col);
    row++;
  }
  const rank = pivots.length;
  // a remaining row 0 = b with b ≠ 0: no product of these variables has the target's dimension
  let consistent = true;
  for (let r = rank; r < N_BASE; r++) if (Math.abs(A[r][n]) > 1e-9) consistent = false;
  const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);
  let particular: number[] | null = null;
  if (consistent) {
    particular = new Array(n).fill(0);
    pivots.forEach((col, r) => (particular![col] = clean(A[r][n])));
  }
  const free = [...Array(n).keys()].filter((c) => !pivots.includes(c));
  const nullspace = free.map((f) => {
    const v = new Array(n).fill(0);
    v[f] = 1;
    pivots.forEach((col, r) => (v[col] = clean(-A[r][f])));
    return v;
  });
  return { particular, nullspace, rank };
}

/* ---------------------------------------------------------------- orders of magnitude */

/** The exponent n of the order of magnitude 10ⁿ of |x| (nearest on a logarithmic scale). */
export const orderOfMagnitude = (x: number): number => Math.round(Math.log10(Math.abs(x)));

/** The boundary between two orders: 10^(n + ½) = √10·10ⁿ. */
export const ORDER_BOUNDARY = Math.sqrt(10);

/** How many decades apart a and b are: log₁₀(a/b). */
export const decadesApart = (a: number, b: number) => Math.log10(Math.abs(a / b));

/** a and b are of the same order of magnitude: their ratio is below √10 either way. */
export const sameOrder = (a: number, b: number) => Math.abs(decadesApart(a, b)) < 0.5;

/** The product of estimated factors and the running log₁₀ after each: the steps of the log ladder. */
export function logLadder(factors: readonly number[]): { product: number; partial: number[] } {
  const partial: number[] = [];
  let s = 0;
  for (const f of factors) {
    s += Math.log10(f);
    partial.push(s);
  }
  return { product: 10 ** s, partial };
}

/* ---------------------------------------------------------------- the lesson's problems */

/** The reduced Planck constant ħ = h/(2π) [J·s]. */
export const HBAR = H_PLANCK / (2 * Math.PI);

export interface DimVariable {
  /** the symbol as printed (plain text, the figure draws it in italics) */
  sym: string;
  /** what it is, in Hebrew, for the readout and the screen-reader line */
  name: string;
  dim: Dim;
}

export interface DimensionProblem {
  target: DimVariable;
  vars: DimVariable[];
  /** what the readout says once the rows balance and a dimensionless group is left free (Hebrew) */
  freeNote?: string;
}

export type DimensionPresetName = 'coulomb' | 'two-charges' | 'orbit-speed' | 'bohr';

const v = (sym: string, name: string, dim: Dim): DimVariable => ({ sym, name, dim });
const FORCE = v('F', 'כוח', DIM.force);
const COULOMB_K = v('k', 'קבוע קולון', DIM.coulombConstant);

/**
 * The problems of figure 1.1ב:
 * - the force between two equal charges q a distance r apart, from k, q, r: F = C·kq²/r², unique;
 * - the force between two different charges, from k, q₁, q₂, r: one dimensionless group q₁/q₂ is left,
 *   so dimensions give F = (kq₁²/r²)·f(q₂/q₁), and only the experiment (or superposition: the force is
 *   proportional to each charge) fixes f(x) = x;
 * - the speed of an electron (mass m, charge e) in a circular orbit of radius r about a proton, from k,
 *   e, m, r: v = C·√(ke²/(mr)), unique;
 * - the size of the hydrogen atom from ħ, m, e, k: a = C·ħ²/(mke²), unique (C = 1: the Bohr radius).
 */
export const DIMENSION_PRESETS: Record<DimensionPresetName, DimensionProblem> = {
  coulomb: { target: FORCE, vars: [COULOMB_K, v('q', 'כל אחד מהמטענים', DIM.charge), v('r', 'המרחק', DIM.length)] },
  'two-charges': {
    target: FORCE,
    vars: [COULOMB_K, v('q₁', 'המטען הראשון', DIM.charge), v('q₂', 'המטען השני', DIM.charge), v('r', 'המרחק', DIM.length)],
    freeNote: 'היחס q₁/q₂ חסר ממדים: אפשר להעביר חזקה מ־q₁ ל־q₂ בלי לשבור את האיזון.',
  },
  'orbit-speed': {
    target: v('v', 'מהירות', DIM.velocity),
    vars: [COULOMB_K, v('e', 'המטען היסודי', DIM.charge), v('m', 'מסת האלקטרון', DIM.mass), v('r', 'רדיוס המסלול', DIM.length)],
  },
  bohr: {
    target: v('a', 'אורך', DIM.length),
    vars: [v('ħ', 'קבוע פלנק המצומצם', DIM.action), v('m', 'מסת האלקטרון', DIM.mass), v('e', 'המטען היסודי', DIM.charge), COULOMB_K],
  },
};

/** One factor of an estimate: a fixed value, or a few guesses to choose from. */
export interface EstimateFactor {
  /** the factor as printed, e.g. "Q²" */
  sym: string;
  /** fixed value, or the choices; a choice's label is shown on its button (LTR) */
  value?: number;
  choices?: { label: string; value: number }[];
}

export interface EstimateProblem {
  /** the quantity estimated, e.g. "F" */
  sym: string;
  unit: string;
  factors: EstimateFactor[];
  /** the value it is compared with */
  reference: number;
  /** what the reference is, in Hebrew (drawn beside its line and in the readout) */
  referenceLabel: string;
  /** what the learner chooses, in Hebrew (the label of the button group) */
  choiceLabel: string;
}

export type EstimatePresetName = 'neutrality';

/** A person of 70 kg, the mass of the estimate of figure 1.1ב [kg]. */
export const PERSON_MASS = 70;

/**
 * The electrons in a body of mass m: about half its nucleons are protons, and a neutral body has as
 * many electrons as protons, so N ≈ m/(2m_p) (the electrons' own mass is negligible).
 */
export const electronsIn = (mass: number) => mass / (2 * M_PROTON);

/** The total charge of the electrons in a body of mass m, magnitude [C]. */
export const electronChargeIn = (mass: number) => electronsIn(mass) * E_CHARGE;

/**
 * The estimate of figure 1.1ב: two people of 70 kg, 1 m apart, each with a fraction f more electrons
 * than protons. Each then carries a charge f·Q, with Q = N·e the charge of all its electrons, and they
 * repel with F = k(fQ)²/r² = k·Q²·f² at r = 1 m. The fraction is the guess; the force is compared with
 * the weight of one of the two people, mg. (With f = 10⁻² the force is 1.0·10²⁵ N, about a sixth of
 * M_EARTH·g: the hook of lesson 1.1.)
 */
export const ESTIMATE_PRESETS: Record<EstimatePresetName, EstimateProblem> = {
  neutrality: {
    sym: 'F',
    unit: 'N',
    factors: [
      { sym: 'k', value: K },
      { sym: 'Q²', value: electronChargeIn(PERSON_MASS) ** 2 },
      {
        sym: 'f²',
        choices: [
          { label: 'f = 10⁻²', value: 1e-4 },
          { label: 'f = 10⁻⁷', value: 1e-14 },
          { label: 'f = 10⁻¹³', value: 1e-26 },
        ],
      },
    ],
    reference: PERSON_MASS * G,
    referenceLabel: 'משקל של אדם',
    choiceLabel: 'עודף האלקטרונים f',
  },
};

/** The values of an estimate's factors for one choice per choosable factor (index into its choices). */
export function estimateValues(p: EstimateProblem, choice: number): number[] {
  return p.factors.map((f) => f.value ?? f.choices![Math.max(0, Math.min(f.choices!.length - 1, choice))].value);
}

