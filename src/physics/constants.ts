/**
 * Physical constants in SI, at the precision a first-year course computes with: three significant
 * figures, from CODATA 2018. Every number a student computes in the course, every numeric answer and
 * every `commonWrong` value is computed with these, so a question never disagrees with its own key by a
 * rounding step.
 *
 * The 77102 exam publishes no formula sheet that we have read. If one is found (/exam-map), its values
 * replace these and the answer keys are recomputed.
 *
 * Never type a constant inline; import it.
 */

/** Coulomb constant k = 1/(4πε₀) [N·m²/C²]. */
export const K = 8.99e9;

/**
 * Vacuum permittivity [C²/(N·m²)], derived from K so that k = 1/(4πε₀) holds exactly inside the engine:
 * 1/(4π·8.99·10⁹) = 8.852·10⁻¹², shown to students as 8.85·10⁻¹² (EPS0_DISPLAY). Gauss's-law tests rely on
 * the exact relation; the two values differ by 0.02%, far below any tolerance the course grades with.
 */
export const EPS0 = 1 / (4 * Math.PI * K);

/** ε₀ as printed for students [C²/(N·m²)]. */
export const EPS0_DISPLAY = 8.85e-12;

/** Vacuum permeability [T·m/A]: 4π·10⁻⁷ ≈ 1.26·10⁻⁶. */
export const MU0 = 4 * Math.PI * 1e-7;

/**
 * Speed of light in vacuum [m/s]. 1/√(μ₀ε₀) with the values above is 2.998·10⁸, which agrees with this to
 * 0.07%: use C_LIGHT for numbers, and 1/√(MU0·EPS0) only where a test checks the identity itself.
 */
export const C_LIGHT = 3.0e8;

/** Elementary charge [C]; also joules per electron-volt. */
export const E_CHARGE = 1.6e-19;

/** Electron mass [kg]. */
export const M_ELECTRON = 9.11e-31;

/** Proton mass [kg]. */
export const M_PROTON = 1.67e-27;

/** Planck's constant [J·s]. */
export const H_PLANCK = 6.63e-34;

/** Avogadro's number [1/mol], for carrier densities (Drude model, Hall effect). */
export const N_AVOGADRO = 6.02e23;

/** Boltzmann's constant [J/K]. */
export const K_BOLTZMANN = 1.38e-23;

/** Free-fall acceleration near the Earth's surface [m/s²] (an oil drop, a charged pendulum). */
export const G = 9.8;

/** Gravitational constant [N·m²/kg²], for the Coulomb–gravity comparison. */
export const G_NEWTON = 6.67e-11;

/** Earth and Moon: mass [kg] and mean radius [m] (order-of-magnitude estimates in dimensions.ts, chapter 0). */
export const M_EARTH = 5.97e24;
export const R_EARTH = 6.37e6;
export const M_MOON = 7.35e22;
export const R_MOON = 1.74e6;
