/**
 * FieldSlice (lesson 0.2): a scalar or a vector field of space, drawn in the plane y = 0 (the xz plane,
 * which holds the z axis), and a point P the reader drags. At P: its coordinates in all three systems,
 * the unit vectors of the chosen system, and the value of the field there (a temperature) or its
 * components in the chosen basis (an electric field).
 *
 * The page: x to the right, z up, so ŷ points into the page (⊗). In this plane φ is 0 where x > 0 and 180°
 * where x < 0, so φ̂ is ⊗ on the right half and ⊙ on the left half, and s = |x|.
 *
 * Fields (src/physics/fieldslice.ts):
 *   scalar  'ball'  T(r), a small hot body at O;  'pipe'  T(s), a long hot pipe along z;
 *           'plate' T(z), a wide hot plate in the xy plane;  'pair' T(s, z), two hot bodies on the z axis.
 *           T = 20 °C + 60 °C·exp(−d²/a²), a = 0.8 m, the pair at z = ±0.9 m. Level curves every 10 °C (25, 35, …).
 *   vector  'charge'  K q r̂/r², q = 1.0 nC at O;  'line'  A ŝ/s, A = 6.0 N·m/C;  'uniform'  E₀ ẑ, E₀ = 5.0 N/C.
 *           Arrows on a 0.5 m grid, their length proportional to |E| up to a cap (stated in the caption).
 *
 * Props: id (required), field, fields (buttons offered), basis, bases, P ([x, z] in m), many, tasks.
 * Step `set` keys: field, basis, P, many.
 *
 * Tasks (ticked only by the reader's own drags, keys, sliders and buttons, never by a text step):
 *   level-walk     scalar field: P at least 1 m from where the reader started moving it, at a temperature
 *                  within 0.5 °C of the starting one
 *   er-zero        uniform field, spherical basis: P (r ≥ 0.4 m) where |E_r| ≤ 3% of E₀
 *   one-component  point-charge field, P off both axes (|x|, |z| ≥ 0.3 m), in a basis the reader chose where
 *                  only one component is nonzero (more than 1% of |E|)
 */

import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  SCALARS,
  SCALAR_PARAMS,
  VECTORS,
  VECTOR_PARAMS,
  basisAt,
  componentsIn,
  coordinatesOf,
  type Basis,
  type ScalarName,
  type VectorName,
} from '~/physics/fieldslice';
import { len3, type Vec3 } from '~/physics/vec';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, toWorld, useFigureCanvas, type FrameInfo, type Palette, type View } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, chargeDisc, depthGlyph, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

type FieldName = ScalarName | VectorName;
type P2 = [number, number];

const XMAX = 2.6;
const ZMAX = 2.1;
const PX = 2.5; // P stays inside |x| ≤ PX, |z| ≤ PZ
const PZ = 2.0;
const DEG = Math.PI / 180;
const UNIT = 0.55; // drawn length of a unit vector [m]
const BUTTONS_W = 96;
const BUTTONS_H = 52;
/** drawn arrow length per N/C [m per N/C], and the cap on a grid arrow [m] */
const ARROW_SCALE: Record<VectorName, number> = { charge: 0.035, line: 0.05, uniform: 0.06 };
const ARROW_CAP = 0.42;
const PROBE_CAP = 1.1;

const SCALAR_NAMES: ScalarName[] = ['ball', 'pipe', 'plate', 'pair'];
const isScalar = (f: FieldName): f is ScalarName => (SCALAR_NAMES as string[]).includes(f);

const FIELD_LABEL: Record<FieldName, string> = {
  ball: 'גוף חם קטן',
  pipe: 'צינור חם',
  plate: 'לוח חם',
  pair: 'שני גופים חמים',
  charge: 'מטען נקודתי',
  line: 'תיל טעון',
  uniform: 'שדה אחיד',
};
const BASIS_LABEL: Record<Basis, string> = { cart: 'קרטזיות', cyl: 'גליליות', sph: 'כדוריות' };
const COMP_NAMES: Record<Basis, [string, string, string]> = { cart: ['x', 'y', 'z'], cyl: ['s', 'φ', 'z'], sph: ['r', 'θ', 'φ'] };
const HAT_NAMES: Record<Basis, [string, string, string]> = { cart: ['x̂', 'ŷ', 'ẑ'], cyl: ['ŝ', 'φ̂', 'ẑ'], sph: ['r̂', 'θ̂', 'φ̂'] };

const TASK_LABEL: Record<string, string> = {
  'level-walk': 'גררו את P לפחות 1 m מנקודת ההתחלה, אל נקודה עם אותה טמפרטורה (בהפרש של עד 0.5 °C). לאורך איזה קו הלכתם?',
  'er-zero': 'בשדה האחיד, עם וקטורי היחידה הכדוריים: גררו את P למקום שבו הרכיב E_r מתאפס. מה θ שם, ומה E_θ?',
  'one-component': 'בשדה של המטען, הציבו את P מחוץ לשני הצירים, ובחרו מערכת שבה לשדה ב-P יש רכיב אחד בלבד.',
};

interface State {
  field: FieldName;
  basis: Basis;
  P: P2;
  many: boolean;
}

export interface FieldSliceProps {
  id: string;
  field?: FieldName;
  /** fields offered as buttons (default: only the starting one) */
  fields?: FieldName[];
  basis?: Basis;
  /** bases offered as buttons (default all three) */
  bases?: Basis[];
  P?: P2;
  many?: boolean;
  tasks?: string[];
}

function initial(p: FieldSliceProps): State {
  return { field: p.field ?? 'pipe', basis: p.basis ?? 'cart', P: p.P ?? [1.2, 0.8], many: p.many ?? false };
}

const num = (x: number, sig = 3) => (Math.abs(x) < 5e-4 ? '0' : sci(x, sig).replace('-', '−'));
const degStr = (rad: number) => `${Math.round(rad / DEG)}°`;
const clampP = (q: P2): P2 => [Math.max(-PX, Math.min(PX, q[0])), Math.max(-PZ, Math.min(PZ, q[1]))];
const at3 = (q: P2): Vec3 => [q[0], 0, q[1]];

export default function FieldSlice(props: FieldSliceProps) {
  const [s, setS] = useState<State>(() => initial(props));
  const [live, setLive] = useState('');
  const stepState = useRef<State | null>(null);
  /** what the reader did since the last step, reset or change of field */
  const user = useRef<{ moved: boolean; chose: boolean; anchor: { P: P2; T: number } | null }>({ moved: false, chose: false, anchor: null });
  const drag = useRef(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const resetUser = () => {
    user.current = { moved: false, chose: false, anchor: null };
  };

  const P3 = at3(s.P);
  const co = coordinatesOf(P3);
  const scalar = isScalar(s.field);
  const T = scalar ? SCALARS[s.field as ScalarName](P3) : NaN;
  const E: Vec3 | null = scalar ? null : VECTORS[s.field as VectorName](P3);
  const Emag = E ? len3(E) : NaN;
  const comps: Vec3 | null = E && Number.isFinite(Emag) ? componentsIn(E, P3, s.basis) : null;

  useEffect(
    () =>
      subscribeSteps(props.id, (step) => {
        setS((prev) => {
          const next: State = { ...prev };
          if (typeof step.field === 'string' && step.field in FIELD_LABEL) next.field = step.field as FieldName;
          if (step.basis === 'cart' || step.basis === 'cyl' || step.basis === 'sph') next.basis = step.basis;
          if (Array.isArray(step.P) && step.P.length === 2) next.P = clampP([Number(step.P[0]), Number(step.P[1])]);
          if (typeof step.many === 'boolean') next.many = step.many;
          stepState.current = next;
          resetUser();
          return next;
        });
      }),
    [props.id],
  );

  // tasks: checked against the figure's own state, never against a state a text step produced
  useEffect(() => {
    if (s === stepState.current) return;
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    const u = user.current;
    if (has('level-walk') && scalar && u.moved && u.anchor) {
      const d = Math.hypot(s.P[0] - u.anchor.P[0], s.P[1] - u.anchor.P[1]);
      if (d >= 1 - 1e-9 && Math.abs(T - u.anchor.T) <= 0.5) done('level-walk');
    }
    if (has('er-zero') && s.field === 'uniform' && s.basis === 'sph' && u.moved && comps && co.r >= 0.4) {
      if (Math.abs(comps[0]) <= 0.03 * VECTOR_PARAMS.E0) done('er-zero');
    }
    if (has('one-component') && s.field === 'charge' && (u.moved || u.chose) && comps && Math.abs(s.P[0]) >= 0.3 && Math.abs(s.P[1]) >= 0.3) {
      if (comps.filter((c) => Math.abs(c) > 0.01 * Emag).length === 1) done('one-component');
    }
  }, [s, props.id, props.tasks]);

  const levels = useMemo(() => {
    if (!scalar) return [];
    const f = SCALARS[s.field as ScalarName];
    return contourLines((x, z) => f([x, 0, z]), { xmin: -XMAX, xmax: XMAX, ymin: -ZMAX, ymax: ZMAX }, { nx: 130, ny: 105, step: 10, offset: 0.5, maxLevelsPerCell: 4 });
  }, [s.field]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const at = (x: number, z: number) => toScreen(view, x, z);
    const L = (text: string, x: number, y: number, color: string) => label(ctx, text, x, y, color, p, view);
    const O = at(0, 0);
    const ppm = view.ppm;

    if (scalar) {
      // shading: darker where T is higher; cells snapped to whole pixels so they neither overlap nor leave seams
      const f = SCALARS[s.field as ScalarName];
      const nx = 52;
      const nz = 42;
      const edgeX = (i: number) => -XMAX + (i * 2 * XMAX) / nx;
      const edgeZ = (j: number) => -ZMAX + (j * 2 * ZMAX) / nz;
      const lo = SCALAR_PARAMS.T0;
      const hi = SCALAR_PARAMS.T0 + SCALAR_PARAMS.dT;
      for (let j = 0; j < nz; j++) {
        const y0 = Math.round(at(0, edgeZ(j + 1))[1]);
        const y1 = Math.round(at(0, edgeZ(j))[1]);
        for (let i = 0; i < nx; i++) {
          const x0 = Math.round(at(edgeX(i), 0)[0]);
          const x1 = Math.round(at(edgeX(i + 1), 0)[0]);
          const v = f([(edgeX(i) + edgeX(i + 1)) / 2, 0, (edgeZ(j) + edgeZ(j + 1)) / 2]);
          const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
          ctx.fillStyle = withAlpha(p.energyTh, 0.03 + 0.3 * t);
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        }
      }
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink2, 0.75);
      ctx.lineWidth = 1.1;
      for (const c of levels) {
        ctx.beginPath();
        c.points.forEach((q, i) => {
          const S = at(q[0], q[1]);
          if (i === 0) ctx.moveTo(S[0], S[1]);
          else ctx.lineTo(S[0], S[1]);
        });
        if (c.closed) ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    // axes: x to the right, z up, y into the page
    arrow(ctx, 6, O[1], view.w - 8, O[1], { color: withAlpha(p.ink3, 0.9), width: 1.2, head: 8 });
    arrow(ctx, O[0], view.h - 6, O[0], 8, { color: withAlpha(p.ink3, 0.9), width: 1.2, head: 8 });
    L('x', view.w - 14, O[1] + 14, p.ink2);
    L('z', O[0] - 13, 16, p.ink2);
    for (const k of [-2, -1, 1, 2]) {
      const t = at(k, 0);
      L(`${k}`, t[0], t[1] + 12, p.ink3);
      const u = at(0, k);
      if (Math.abs(k) < 2.05) L(`${k}`, u[0] + 12, u[1], p.ink3);
    }
    depthGlyph(ctx, O[0] - 30, O[1] + 30, 7, 'in', p.ink3);
    L('y', O[0] - 30, O[1] + 46, p.ink3);

    // the sources
    const thick = (a: [number, number], b: [number, number], color: string) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.restore();
    };
    const hotDot = (x: number, z: number) => {
      const S = at(x, z);
      ctx.save();
      ctx.fillStyle = p.energyTh;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(S[0], S[1], 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    if (s.field === 'ball') hotDot(0, 0);
    if (s.field === 'pair') {
      hotDot(0, SCALAR_PARAMS.h);
      hotDot(0, -SCALAR_PARAMS.h);
    }
    if (s.field === 'pipe') thick(at(0, -ZMAX), at(0, ZMAX), withAlpha(p.energyTh, 0.85));
    if (s.field === 'plate') thick(at(-XMAX, 0), at(XMAX, 0), withAlpha(p.energyTh, 0.85));
    if (s.field === 'line') {
      thick(at(0, -ZMAX), at(0, ZMAX), withAlpha(p.pos, 0.8));
      for (const z of [-1.5, -0.5, 0.5, 1.5]) {
        const S = at(0, z);
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(S[0] - 3, S[1]);
        ctx.lineTo(S[0] + 3, S[1]);
        ctx.moveTo(S[0], S[1] - 3);
        ctx.lineTo(S[0], S[1] + 3);
        ctx.stroke();
        ctx.restore();
      }
    }

    // the vector field on a grid
    if (!scalar) {
      const F = VECTORS[s.field as VectorName];
      const k = ARROW_SCALE[s.field as VectorName];
      for (let x = -2.5; x <= 2.5 + 1e-9; x += 0.5) {
        for (let z = -2; z <= 2 + 1e-9; z += 0.5) {
          if (s.field === 'charge' && Math.hypot(x, z) < 0.45) continue;
          if (s.field === 'line' && Math.abs(x) < 0.3) continue;
          const v = F([x, 0, z]);
          const m = Math.hypot(v[0], v[2]);
          if (!(m > 0)) continue;
          const Lm = Math.min(ARROW_CAP, m * k);
          const a = at(x - (0.5 * Lm * v[0]) / m, z - (0.5 * Lm * v[2]) / m);
          const b = at(x + (0.5 * Lm * v[0]) / m, z + (0.5 * Lm * v[2]) / m);
          arrow(ctx, a[0], a[1], b[0], b[1], { color: p.efield, width: 1.6, head: 7, alpha: 0.6 });
        }
      }
      if (s.field === 'charge') chargeDisc(ctx, O[0], O[1], 10, 1, p);
    }

    // the unit vectors of the chosen basis at points of P's circle about O
    const Pp = at(s.P[0], s.P[1]);
    if (s.many && co.r > 0.2) {
      for (let i = 0; i < 12; i++) {
        const t = (i * Math.PI) / 6;
        const q: P2 = [co.r * Math.sin(t), co.r * Math.cos(t)];
        if (Math.hypot(q[0] - s.P[0], q[1] - s.P[1]) < 0.3) continue;
        basisGlyphs(ctx, p, view, at, q, s.basis, 0.65, 0.5, false);
      }
    }

    // coordinate guides for the chosen system
    ctx.save();
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 4]);
    if (s.basis === 'cart') {
      ctx.beginPath();
      ctx.moveTo(Pp[0], Pp[1]);
      ctx.lineTo(Pp[0], O[1]);
      ctx.moveTo(Pp[0], Pp[1]);
      ctx.lineTo(O[0], Pp[1]);
      ctx.stroke();
    } else if (s.basis === 'cyl') {
      ctx.beginPath();
      ctx.moveTo(O[0], Pp[1]);
      ctx.lineTo(Pp[0], Pp[1]);
      ctx.moveTo(Pp[0], Pp[1]);
      ctx.lineTo(Pp[0], O[1]);
      ctx.stroke();
    } else {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(O[0], O[1]);
      ctx.lineTo(Pp[0], Pp[1]);
      ctx.stroke();
      // θ: the arc from +z to OP, on P's side of the axis
      const a = Math.min(34, co.r * ppm * 0.45);
      const side = s.P[0] >= 0 ? 1 : -1;
      if (co.theta > 0.05) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = (co.theta * i) / 24;
          const X = O[0] + side * a * Math.sin(t);
          const Y = O[1] - a * Math.cos(t);
          if (i === 0) ctx.moveTo(X, Y);
          else ctx.lineTo(X, Y);
        }
        ctx.stroke();
        L('θ', O[0] + side * (a + 12) * Math.sin(co.theta / 2), O[1] - (a + 12) * Math.cos(co.theta / 2), p.ink2);
      }
    }
    ctx.restore();
    if (s.basis === 'cart') {
      L('x', Pp[0], O[1] + (Pp[1] < O[1] ? 14 : -14), p.ink2);
      L('z', O[0] + (Pp[0] > O[0] ? -12 : 12), Pp[1], p.ink2);
    } else if (s.basis === 'cyl') {
      L('s', (O[0] + Pp[0]) / 2, Pp[1] + (s.P[1] >= 0 ? -12 : 12), p.ink);
      L('z', Pp[0] + (s.P[0] >= 0 ? 12 : -12), (Pp[1] + O[1]) / 2, p.ink2);
    } else {
      const m = at(s.P[0] / 2, s.P[1] / 2);
      const nx = -s.P[1] / (co.r || 1);
      const nz = s.P[0] / (co.r || 1);
      L('r', m[0] + 12 * nx, m[1] - 12 * nz, p.ink);
    }

    // the field at P and its components along the in-plane unit vectors
    if (E && comps && Number.isFinite(Emag) && Emag > 0) {
      const k = ARROW_SCALE[s.field as VectorName];
      const Lm = Math.min(PROBE_CAP, Emag * k) / Emag; // metres per N/C
      const [e1, e2, e3] = basisAt(P3, s.basis);
      for (let i = 0; i < 3; i++) {
        const e = [e1, e2, e3][i];
        if (Math.abs(e[1]) > 0.5) continue; // the out-of-page vector: E has no y component here
        if (Math.abs(comps[i]) < 0.01 * Emag) continue;
        const tip = at(s.P[0] + Lm * comps[i] * e[0], s.P[1] + Lm * comps[i] * e[2]);
        ctx.save();
        ctx.setLineDash([5, 4]);
        arrow(ctx, Pp[0], Pp[1], tip[0], tip[1], { color: p.efield, width: 1.8, head: 8, alpha: 0.85 });
        ctx.restore();
      }
      const tip = at(s.P[0] + Lm * E[0], s.P[1] + Lm * E[2]);
      arrow(ctx, Pp[0], Pp[1], tip[0], tip[1], { color: p.efield, width: 3.4, head: 13, glow: p.efieldGlow });
      const d = Math.hypot(tip[0] - Pp[0], tip[1] - Pp[1]) || 1;
      L('E', tip[0] + (14 * (tip[0] - Pp[0])) / d, tip[1] + (14 * (tip[1] - Pp[1])) / d, p.efield);
    }

    // the unit vectors at P
    basisGlyphs(ctx, p, view, at, s.P, s.basis, 1, 1, true);

    // P, with a handle ring
    ctx.save();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(Pp[0], Pp[1], 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(p.ink, 0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(Pp[0], Pp[1], 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    L('P', Pp[0] - 16, Pp[1] + 16, p.ink);
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: 2 * XMAX, worldHeight: 2 * ZMAX, animate: false });
  useEffect(invalidate, [s, levels]);

  const moveTo = (q: P2) => {
    const c = clampP(q);
    const u = user.current;
    if (!u.moved || !u.anchor) {
      // the walk starts where P stood before the reader's first move
      u.anchor = { P: s.P, T: isScalar(s.field) ? SCALARS[s.field](at3(s.P)) : NaN };
    }
    u.moved = true;
    setS((prev) => ({ ...prev, P: c }));
  };
  const worldOf = (e: PointerEvent): P2 | null => {
    const v = viewRef.current;
    const c = canvasRef.current;
    if (!v || !c) return null;
    const r = c.getBoundingClientRect();
    return toWorld(v, e.clientX - r.left, e.clientY - r.top);
  };
  const onPointerDown = (e: PointerEvent) => {
    const v = viewRef.current;
    const w = worldOf(e);
    if (!v || !w) return;
    if (Math.hypot(w[0] - s.P[0], w[1] - s.P[1]) * v.ppm > 28) return;
    drag.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current) return;
    const w = worldOf(e);
    if (w) moveTo(w);
  };
  const onPointerUp = () => {
    if (drag.current) setLive(describe());
    drag.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const d = 0.1;
    const m: Record<string, P2> = { ArrowRight: [d, 0], ArrowLeft: [-d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const dv = m[e.key];
    if (!dv) return;
    e.preventDefault();
    moveTo([Math.round((s.P[0] + dv[0]) * 100) / 100, Math.round((s.P[1] + dv[1]) * 100) / 100]);
    setLive(describe());
  };
  const reset = () => {
    stepState.current = null;
    resetUser();
    setS(initial(props));
    setLive('האיור אופס.');
  };
  const chooseField = (field: FieldName) => {
    resetUser();
    setS((prev) => ({ ...prev, field }));
    setLive(`נבחר השדה: ${FIELD_LABEL[field]}.`);
  };
  const chooseBasis = (basis: Basis) => {
    user.current.chose = true;
    setS((prev) => ({ ...prev, basis }));
    setLive(`וקטורי היחידה: קואורדינטות ${BASIS_LABEL[basis]}.`);
  };

  function coordText(): string {
    return (
      `(x, y, z) = (${num(co.x)}, 0, ${num(co.z)}) m; ` +
      `(s, φ, z) = (${num(co.s)} m, ${degStr(co.phi)}, ${num(co.z)} m); ` +
      `(r, θ, φ) = (${num(co.r)} m, ${degStr(co.theta)}, ${degStr(co.phi)})`
    );
  }
  function describe(): string {
    const head = `${FIELD_LABEL[s.field]}. P: ${coordText()}.`;
    if (scalar) return `${head} T = ${num(T)} °C.`;
    if (!comps) return `${head} השדה לא מוגדר בנקודה הזו.`;
    const n = COMP_NAMES[s.basis];
    return `${head} רכיבי השדה בקואורדינטות ${BASIS_LABEL[s.basis]}: E_${n[0]} = ${num(comps[0])}, E_${n[1]} = ${num(comps[1])}, E_${n[2]} = ${num(comps[2])} N/C; |E| = ${num(Emag)} N/C.`;
  }

  const fields = props.fields ?? [];
  const bases = props.bases ?? (['cart', 'cyl', 'sph'] as Basis[]);
  const n = COMP_NAMES[s.basis];
  return (
    <SimShell
      fig={props.id}
      label={`איור חי: חתך של המרחב במישור xz, עם ${scalar ? 'מפת טמפרטורה וקווים שווי טמפרטורה' : 'חצים של שדה חשמלי'}, ונקודה P עם וקטורי היחידה בה. ${describe()} גררו את P, או הזיזו אותו בחצים במקלדת.`}
      canvasRef={canvasRef}
      aspect={XMAX / ZMAX}
      live={live}
      tasks={tasks}
      onReset={reset}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="grab"
      readout={
        <>
          <Line strong={s.basis === 'cart'} k="cart">
            (x, y, z) = ({num(co.x)}, 0, {num(co.z)}) m
          </Line>
          <Line strong={s.basis === 'cyl'} k="cyl">
            (s, φ, z) = ({num(co.s)} m, {degStr(co.phi)}, {num(co.z)} m)
          </Line>
          <Line strong={s.basis === 'sph'} k="sph">
            (r, θ, φ) = ({num(co.r)} m, {degStr(co.theta)}, {degStr(co.phi)})
          </Line>
          {scalar ? (
            <b class="q" data-readout="value">
              T = {num(T)} °C
            </b>
          ) : comps ? (
            <>
              <b class="q" data-readout="comp">
                (E<sub>{n[0]}</sub>, E<sub>{n[1]}</sub>, E<sub>{n[2]}</sub>) = ({num(comps[0])}, {num(comps[1])}, {num(comps[2])}) N/C
              </b>
              <span class="q" data-readout="mag">
                |E| = {num(Emag)} N/C
              </span>
            </>
          ) : (
            <b class="q" data-readout="comp">
              השדה לא מוגדר כאן
            </b>
          )}
        </>
      }
      controls={
        <>
          {fields.length > 1 && (
            <div class="group" role="group" aria-label="בחירת שדה">
              {fields.map((f) => (
                <Toggle key={f} label={FIELD_LABEL[f]} on={s.field === f} onChange={() => chooseField(f)} />
              ))}
            </div>
          )}
          {bases.length > 1 && (
            <div class="group" role="group" aria-label="וקטורי היחידה">
              {bases.map((b) => (
                <Toggle key={b} label={BASIS_LABEL[b]} on={s.basis === b} swatch="var(--accent)" onChange={() => chooseBasis(b)} />
              ))}
            </div>
          )}
          <Slider label="x של P" min={-PX} max={PX} step={0.05} value={s.P[0]} format={(v) => `${num(v)} m`} onChange={(v) => moveTo([v, s.P[1]])} />
          <Slider label="z של P" min={-PZ} max={PZ} step={0.05} value={s.P[1]} format={(v) => `${num(v)} m`} onChange={(v) => moveTo([s.P[0], v])} />
          <div class="group" role="group" aria-label="מה להציג">
            <Toggle
              label={<>וקטורי היחידה סביב המעגל</>}
              on={s.many}
              swatch="var(--accent)"
              onChange={(on) => setS((prev) => ({ ...prev, many: on }))}
            />
          </div>
        </>
      }
    />
  );
}

/** One readout line, bold for the chosen system. */
function Line(p: { strong: boolean; k: string; children: ComponentChildren }) {
  return p.strong ? (
    <b class="q" data-readout={p.k}>
      {p.children}
    </b>
  ) : (
    <span class="q" data-readout={p.k}>
      {p.children}
    </span>
  );
}

/**
 * The unit vectors of basis b at the point q of the page: the two that lie in the page as arrows, the one
 * perpendicular to it as ⊗ (into the page, +y) or ⊙ (out of it, −y).
 */
function basisGlyphs(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  view: View,
  at: (x: number, z: number) => [number, number],
  q: P2,
  b: Basis,
  scale: number,
  alpha: number,
  labels: boolean,
) {
  // on the z axis ŝ, φ̂ (and at the poles θ̂) are undefined: draw no basis there rather than a convention
  if (b !== 'cart' && Math.abs(q[0]) < 1e-9) return;
  const Q: Vec3 = [q[0], 0, q[1]];
  const es = basisAt(Q, b);
  const names = HAT_NAMES[b];
  const S = at(q[0], q[1]);
  const k = UNIT * scale;
  es.forEach((e, i) => {
    if (Math.abs(e[1]) > 0.5) {
      // perpendicular to the page: drawn beside the point, below-left
      const dir = e[1] > 0 ? 'in' : 'out';
      const gx = S[0] - 22 * scale;
      const gy = S[1] + 22 * scale;
      depthGlyph(ctx, gx, gy, 6 * Math.max(0.7, scale), dir, p.accent, { alpha, fill: p.paper });
      if (labels) label(ctx, names[i], gx - 14, gy + 12, p.accent, p, view);
      return;
    }
    const E = at(q[0] + k * e[0], q[1] + k * e[2]);
    arrow(ctx, S[0], S[1], E[0], E[1], { color: p.accent, width: labels ? 2.6 : 1.6, head: labels ? 11 : 7, alpha });
    if (labels) {
      const dx = E[0] - S[0];
      const dy = E[1] - S[1];
      const d = Math.hypot(dx, dy) || 1;
      label(ctx, names[i], E[0] + (12 * dx) / d, E[1] + (12 * dy) / d, p.accent, p, view);
    }
  });
}

/** A canvas label with a paper-coloured halo, kept inside the stage and out of the buttons' corner. */
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, p: Palette, v: View) {
  ctx.save();
  ctx.font = `600 13px ${p.fontUi}`;
  const half = ctx.measureText(text).width / 2;
  const pad = 4;
  let cx = Math.min(Math.max(x, half + pad), v.w - half - pad);
  let cy = Math.min(Math.max(y, 9 + pad), v.h - 9 - pad);
  if (cx + half > v.w - BUTTONS_W && cy < BUTTONS_H + 9) {
    if (y < BUTTONS_H / 2 + 9) cy = BUTTONS_H + 9;
    else cx = v.w - BUTTONS_W - half - pad;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = p.paper;
  ctx.strokeText(text, cx, cy);
  ctx.fillStyle = color;
  ctx.fillText(text, cx, cy);
  ctx.restore();
}
