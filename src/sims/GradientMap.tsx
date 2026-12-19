/**
 * GradientMap (lesson 0.4): a contour map of a scalar field f(x, y) of the plane, shaded by value, and
 * a point P the reader drags. At P: the gradient ∇f (its direction, and its length to scale), the level
 * curve through P, a direction û the reader turns with the rate df/dℓ = ∇f·û, and on request the
 * direction to the top and the path of steepest ascent from P. On request, a path from a fixed point A to
 * P whose bend the reader sets, with ∫∇f·dl along it (composite Simpson) beside f(P) − f(A).
 *
 * Fields (src/physics/coords.ts FIELDS and src/physics/scalarfields.ts MAP_FIELDS): 'ramp' a uniform slope
 * h = 0.2x + 0.1y (m); 'bowl' the energy U = ½k(x² + y²) of a particle between springs, k = 2.0 N/m (J); 'hill' an
 * elongated hill h = H exp(−x²/a² − y²/b²), H = 1.0 m, a = 2.0 m, b = 1.0 m; 'point' f = a/r, a = 1.0 m
 * (dimensionless), with no level curve and no point inside r < 0.3 m; 'bumps' two round hills of height 1 at
 * (∓1.2, 0) m, width 1.0 m, with a saddle point at the origin. x and y in metres, the map is 6 m × 6 m.
 *
 * Props: id (required), preset, presets, P, alphaDeg, dir, tangent, summit, path, line, A, bulge, tasks.
 * Step `set` keys: preset, P, alphaDeg, dir, tangent, summit, path, line, bulge.
 *
 * Tasks (ticked only by the reader's own drags, buttons and sliders, never by a text step):
 *   perp        the reader dragged P at least 1 m in all with the level curve shown
 *   max-dir     the reader turned û to within 3° of ∇f
 *   level-dir   the reader turned û until |df/dℓ| ≤ 3% of |∇f|
 *   not-summit  on the hill, the reader dragged P to where ∇h is 25° or more off the direction to the top
 *   bend        with the path shown, the reader changed its bend by 2 m in all, P fixed: the integral stays f(P) − f(A)
 *   same-level  with the path shown, the reader dragged P to within 0.08 m of A's level curve, at least 1 m from A:
 *               the integral is zero although the path is long
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { angleBetween, directionalDerivative, gradientPath, levelTangent, unitAt, type Vec2 } from '~/physics/coords';
import { arcPath, minDistance, samplePath } from '~/physics/conservative';
import { CORE, MAP_FIELDS, distanceToLevel, gradientLineIntegral, type MapFieldName as FieldName } from '~/physics/scalarfields';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, toWorld, useFigureCanvas, type FrameInfo, type Palette, type View } from './core/canvas';
import { contourLines } from './core/contour';
import { arrow, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const HALF = 3;
const DEG = Math.PI / 180;
const BUTTONS_W = 96;
const BUTTONS_H = 52;
/** drawn length of the gradient arrow per unit of |∇f| [m per (unit of f)/m] */
const GRAD_SCALE: Record<FieldName, number> = { ramp: 4, bowl: 0.22, hill: 1.4, point: 0.9, bumps: 1.6 };
const S_LEN = 0.8;
/** the reader's bend of the path, summed, that ticks 'bend' [m] */
const BEND_TASK = 2;
/** how close to A's level curve P must come for 'same-level' [m], and how far from A */
const LEVEL_TOL = 0.08;
const LEVEL_AWAY = 1;
const DEFAULT_A: Vec2 = [-2.2, -1.6];

const PRESET_LABEL: Record<FieldName, string> = {
  ramp: 'מדרון אחיד',
  bowl: 'קערה (שני קפיצים)',
  hill: 'גבעה מוארכת',
  point: 'מרחק מנקודה, a/r',
  bumps: 'שתי גבעות',
};

const TASK_LABEL: Record<string, string> = {
  perp: 'גררו את P לכמה מקומות, כשקו הגובה דלוק. מה הזווית בין ∇f לבין קו הגובה בכל מקום?',
  'max-dir': 'סובבו את û עד ש־df/dℓ הכי גדול. מה הקשר בין הערך הזה לבין |∇f|?',
  'level-dir': 'סובבו את û עד ש־df/dℓ = 0. לאורך מה û מצביע עכשיו?',
  'not-summit': 'בגבעה המוארכת, גררו את P למקום שבו ∇f סוטה ב־25° לפחות מהכיוון אל הפסגה.',
  bend: 'השאירו את P במקומו, ושנו את העיקום של המסלול הלוך וחזור. מה קורה לאינטגרל?',
  'same-level': 'גררו את P אל קו הגובה שעובר ב־A, רחוק מ־A. כמה האינטגרל עכשיו?',
};

interface State {
  preset: FieldName;
  P: Vec2;
  alpha: number;
  dir: boolean;
  tangent: boolean;
  summit: boolean;
  path: boolean;
  line: boolean;
  bulge: number;
}

export interface GradientMapProps {
  id: string;
  preset?: FieldName;
  /** fields offered as buttons (default: only the starting one, no buttons) */
  presets?: FieldName[];
  P?: [number, number];
  alphaDeg?: number;
  dir?: boolean;
  tangent?: boolean;
  summit?: boolean;
  path?: boolean;
  /** show a path from A to P with ∫∇f·dl along it */
  line?: boolean;
  /** the path's fixed start [m] */
  A?: [number, number];
  /** the path's bend: its control point's distance from the chord's midpoint [m], + to the left of A→P */
  bulge?: number;
  tasks?: string[];
}

function initial(p: GradientMapProps): State {
  return {
    preset: p.preset ?? 'hill',
    P: p.P ?? [1.5, 0.6],
    alpha: (p.alphaDeg ?? 90) * DEG,
    dir: p.dir ?? false,
    tangent: p.tangent ?? true,
    summit: p.summit ?? false,
    path: p.path ?? false,
    line: p.line ?? false,
    bulge: p.bulge ?? 1.5,
  };
}

const num = (x: number, sig = 3) => (Math.abs(x) < 5e-4 ? '0' : sci(x, sig).replace('-', '−'));
const clampBox = (w: Vec2): Vec2 => [Math.max(-HALF + 0.1, Math.min(HALF - 0.1, w[0])), Math.max(-HALF + 0.1, Math.min(HALF - 0.1, w[1]))];
/** inside the map, and out of the disc around a singular point */
function clampP(w: Vec2, singular?: Vec2): Vec2 {
  const q = clampBox(w);
  if (!singular) return q;
  const dx = q[0] - singular[0];
  const dy = q[1] - singular[1];
  const r = Math.hypot(dx, dy);
  const rmin = CORE + 0.05;
  if (r >= rmin) return q;
  if (r === 0) return [singular[0] + rmin, singular[1]];
  return [singular[0] + (dx * rmin) / r, singular[1] + (dy * rmin) / r];
}

export default function GradientMap(props: GradientMapProps) {
  const [s, setS] = useState<State>(() => initial(props));
  const [live, setLive] = useState('');
  const stepState = useRef<State | null>(null);
  const user = useRef({ travel: 0, movedP: false, turned: false, bent: 0 });
  const drag = useRef(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const A: Vec2 = props.A ?? DEFAULT_A;

  const spec = MAP_FIELDS[s.preset];
  const g = spec.grad(s.P[0], s.P[1]);
  const gLen = Math.hypot(g[0], g[1]);
  const sHat = unitAt(s.alpha);
  const dfds = directionalDerivative(g, sHat);
  const toTop: Vec2 | null = spec.summit ? [spec.summit[0] - s.P[0], spec.summit[1] - s.P[1]] : null;
  const offTop = toTop && gLen > 1e-9 ? angleBetween(g, toTop) / DEG : NaN;

  // the path from A to P, its integral, and whether it passes too close to a singular point
  const curve = useMemo(() => arcPath(A, s.P, s.bulge), [A[0], A[1], s.P[0], s.P[1], s.bulge]);
  const curvePts = useMemo(() => (s.line ? samplePath(curve, 160) : []), [curve, s.line]);
  const tooClose = !!spec.singular && s.line && minDistance(curve, spec.singular, 600) < CORE;
  const integral = s.line && !tooClose ? gradientLineIntegral(spec, curve, 800) : NaN;
  const fA = spec.f(A[0], A[1]);
  const fP = spec.f(s.P[0], s.P[1]);
  const toLevelA = distanceToLevel(spec, s.P, A);
  const awayFromA = Math.hypot(s.P[0] - A[0], s.P[1] - A[1]);

  // the 'point' field is not drawn inside the disc r < CORE, where f > a/CORE
  const masked = (x: number, y: number) => !!spec.singular && Math.hypot(x - spec.singular[0], y - spec.singular[1]) < CORE;
  const levels = useMemo(
    () =>
      contourLines(
        spec.f,
        { xmin: -HALF, xmax: HALF, ymin: -HALF, ymax: HALF },
        { nx: 90, ny: 90, step: spec.step, offset: 0.5, maxLevelsPerCell: 4, mask: spec.singular ? masked : undefined },
      ),
    [s.preset],
  );
  // the level curve f = f(A): the zero level of f − f(A), with the other levels pushed out of range
  const levelA = useMemo(
    () =>
      s.line
        ? contourLines(
            (x, y) => spec.f(x, y) - fA,
            { xmin: -HALF, xmax: HALF, ymin: -HALF, ymax: HALF },
            { nx: 120, ny: 120, step: 1e6, offset: 0, maxLevelsPerCell: 1, mask: spec.singular ? masked : undefined },
          )
        : [],
    [s.preset, s.line, A[0], A[1]],
  );
  const shade = useMemo(() => {
    const n = 40;
    const vals: number[] = [];
    let lo = Infinity;
    let hi = -Infinity;
    const cap = spec.singular ? spec.f(spec.singular[0] + CORE, spec.singular[1]) : Infinity;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const v = Math.min(cap, spec.f(-HALF + ((i + 0.5) * 2 * HALF) / n, -HALF + ((j + 0.5) * 2 * HALF) / n));
        vals.push(v);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    return { n, vals, lo, hi };
  }, [s.preset]);
  const path = useMemo(() => (s.path ? gradientPath(spec, s.P, 0.03, 400, 1, HALF) : []), [s.preset, s.path, s.P[0], s.P[1]]);

  useEffect(
    () =>
      subscribeSteps(props.id, (step) => {
        setS((prev) => {
          const next: State = { ...prev };
          if (typeof step.preset === 'string' && step.preset in PRESET_LABEL) next.preset = step.preset as FieldName;
          if (Array.isArray(step.P) && step.P.length === 2) next.P = [Number(step.P[0]), Number(step.P[1])];
          if (typeof step.alphaDeg === 'number') next.alpha = step.alphaDeg * DEG;
          if (typeof step.bulge === 'number') next.bulge = step.bulge;
          for (const k of ['dir', 'tangent', 'summit', 'path', 'line'] as const) {
            if (typeof step[k] === 'boolean') next[k] = step[k] as boolean;
          }
          next.P = clampP(next.P, MAP_FIELDS[next.preset].singular);
          stepState.current = next;
          user.current = { travel: 0, movedP: false, turned: false, bent: 0 };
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
    if (has('perp') && s.tangent && u.travel >= 1) done('perp');
    if (gLen > 1e-9 && u.turned && s.dir) {
      if (has('max-dir') && angleBetween(sHat, g) <= 3 * DEG) done('max-dir');
      if (has('level-dir') && Math.abs(dfds) <= 0.03 * gLen) done('level-dir');
    }
    if (has('not-summit') && u.movedP && s.preset === 'hill' && offTop >= 25) done('not-summit');
    if (s.line && Number.isFinite(integral)) {
      if (has('bend') && u.bent >= BEND_TASK) done('bend');
      if (has('same-level') && u.movedP && toLevelA <= LEVEL_TOL && awayFromA >= LEVEL_AWAY) done('same-level');
    }
  }, [s, props.id, props.tasks]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const at = (x: number, y: number) => toScreen(view, x, y);
    const L = (text: string, x: number, y: number, color: string) => label(ctx, text, x, y, color, p, view);
    // shading: darker where f is larger
    // cells snapped to whole pixels, edge to edge, so translucent fills neither overlap nor leave seams
    const edge = (k: number) => -HALF + (k * 2 * HALF) / shade.n;
    for (let j = 0; j < shade.n; j++) {
      const y0 = Math.round(at(0, edge(j + 1))[1]);
      const y1 = Math.round(at(0, edge(j))[1]);
      for (let i = 0; i < shade.n; i++) {
        const x0 = Math.round(at(edge(i), 0)[0]);
        const x1 = Math.round(at(edge(i + 1), 0)[0]);
        const t = (shade.vals[j * shade.n + i] - shade.lo) / (shade.hi - shade.lo || 1);
        ctx.fillStyle = withAlpha(p.accent, 0.04 + 0.2 * t);
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
    // level curves
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink2, 0.7);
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
    // axes through O, faint, with names
    const O = at(0, 0);
    arrow(ctx, 6, O[1], view.w - 8, O[1], { color: withAlpha(p.ink3, 0.8), width: 1.1, head: 7 });
    arrow(ctx, O[0], view.h - 6, O[0], 8, { color: withAlpha(p.ink3, 0.8), width: 1.1, head: 7 });
    L('x', view.w - 14, O[1] + 13, p.ink2);
    L('y', O[0] - 13, 16, p.ink2);
    for (const k of [-2, -1, 1, 2]) {
      const t = at(k, 0);
      L(`${k}`, t[0], t[1] + 12, p.ink3);
    }
    // the top
    if (spec.summit) {
      const T = at(spec.summit[0], spec.summit[1]);
      ctx.save();
      ctx.fillStyle = p.ink;
      ctx.beginPath();
      ctx.moveTo(T[0], T[1] - 7);
      ctx.lineTo(T[0] - 6, T[1] + 5);
      ctx.lineTo(T[0] + 6, T[1] + 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const P = at(s.P[0], s.P[1]);
    // the direction to the top
    if (s.summit && spec.summit) {
      const T = at(spec.summit[0], spec.summit[1]);
      // a lighter, finer dash than the level-curve tangent, and labelled, so the two are never confused
      ctx.save();
      ctx.strokeStyle = p.ink3;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(P[0], P[1]);
      ctx.lineTo(T[0], T[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 12px ${p.fontUi}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = withAlpha(p.paper, 0.9);
      const mx = (P[0] + T[0]) / 2;
      const my = (P[1] + T[1]) / 2 - 10;
      ctx.strokeText('אל הפסגה', mx, my);
      ctx.fillStyle = p.ink3;
      ctx.fillText('אל הפסגה', mx, my);
      ctx.restore();
    }
    // the path of steepest ascent
    if (s.path && path.length > 1) {
      ctx.save();
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([2, 5]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      path.forEach((q, i) => {
        const S = at(q[0], q[1]);
        if (i === 0) ctx.moveTo(S[0], S[1]);
        else ctx.lineTo(S[0], S[1]);
      });
      ctx.stroke();
      ctx.restore();
    }
    // the singular point of a/r and the disc around it that is not drawn
    if (spec.singular) {
      const C = at(spec.singular[0], spec.singular[1]);
      const rad = CORE * view.ppm;
      ctx.save();
      ctx.fillStyle = p.paper;
      ctx.beginPath();
      ctx.arc(C[0], C[1], rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(p.ink2, 0.7);
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.ink;
      ctx.beginPath();
      ctx.arc(C[0], C[1], 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // the path from A to P
    if (s.line && curvePts.length > 1) {
      ctx.save();
      ctx.strokeStyle = tooClose ? withAlpha(p.ink3, 0.9) : p.hand;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      curvePts.forEach((q, i) => {
        const S = at(q[0], q[1]);
        if (i === 0) ctx.moveTo(S[0], S[1]);
        else ctx.lineTo(S[0], S[1]);
      });
      ctx.stroke();
      ctx.restore();
      // the level curve through A, as a reference: where f equals f(A)
      ctx.save();
      ctx.strokeStyle = withAlpha(p.ink, 0.55);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 4]);
      for (const c of levelA) {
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
      const Aat = at(A[0], A[1]);
      ctx.save();
      ctx.fillStyle = p.paper;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Aat[0], Aat[1], 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      L('A', Aat[0] - 14, Aat[1] + 15, p.ink);
    }
    // the level curve through P: its tangent, and the right angle with ∇f
    const t = levelTangent(g);
    if (s.tangent && gLen > 1e-9) {
      const a = at(s.P[0] - 1.1 * t[0], s.P[1] - 1.1 * t[1]);
      const b = at(s.P[0] + 1.1 * t[0], s.P[1] + 1.1 * t[1]);
      ctx.save();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      // the right-angle mark
      const k = 11;
      const gu: Vec2 = [g[0] / gLen, g[1] / gLen];
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(P[0] + k * t[0], P[1] - k * t[1]);
      ctx.lineTo(P[0] + k * t[0] + k * gu[0], P[1] - k * t[1] - k * gu[1]);
      ctx.lineTo(P[0] + k * gu[0], P[1] - k * gu[1]);
      ctx.stroke();
      ctx.restore();
    }
    // û
    if (s.dir) {
      const E = at(s.P[0] + S_LEN * sHat[0], s.P[1] + S_LEN * sHat[1]);
      arrow(ctx, P[0], P[1], E[0], E[1], { color: p.ink, width: 2.2, head: 10 });
      L('û', E[0] + 13 * sHat[0], E[1] - 13 * sHat[1], p.ink);
    }
    // ∇f at P
    if (gLen > 1e-9) {
      const k = Math.max(0.25, Math.min(1.8, gLen * GRAD_SCALE[s.preset])) / gLen;
      const E = at(s.P[0] + k * g[0], s.P[1] + k * g[1]);
      arrow(ctx, P[0], P[1], E[0], E[1], { color: p.accent, width: 3.2, head: 13 });
      L('∇f', E[0] + (14 * g[0]) / gLen, E[1] - (14 * g[1]) / gLen, p.accent);
    }
    // P
    ctx.save();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(P[0], P[1], 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(p.ink, 0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(P[0], P[1], 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    L('P', P[0] - 14, P[1] + 15, p.ink);
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: 2 * HALF, worldHeight: 2 * HALF, animate: false });
  useEffect(invalidate, [s, levels, shade, path]);

  const movePTo = (w: Vec2) => {
    const q = clampP(w, spec.singular);
    user.current.travel += Math.hypot(q[0] - s.P[0], q[1] - s.P[1]);
    user.current.movedP = true;
    // 'bend' asks for the bend changed with P fixed: moving P starts the count again
    user.current.bent = 0;
    setS((prev) => ({ ...prev, P: q }));
  };
  const worldOf = (e: PointerEvent): Vec2 | null => {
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
    if (w) movePTo(w);
  };
  const onPointerUp = () => {
    if (drag.current) setLive(describe());
    drag.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const d = 0.1;
    const m: Record<string, Vec2> = { ArrowRight: [d, 0], ArrowLeft: [-d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const dv = m[e.key];
    if (!dv) return;
    e.preventDefault();
    movePTo([s.P[0] + dv[0], s.P[1] + dv[1]]);
    setLive(describe());
  };
  const reset = () => {
    stepState.current = null;
    user.current = { travel: 0, movedP: false, turned: false, bent: 0 };
    setS(initial(props));
    setLive('האיור אופס.');
  };
  const choosePreset = (preset: FieldName) => {
    user.current = { travel: 0, movedP: false, turned: false, bent: 0 };
    setS((prev) => ({ ...prev, preset, P: clampP(prev.P, MAP_FIELDS[preset].singular) }));
    setLive(`נבחרה המפה: ${PRESET_LABEL[preset]}.`);
  };

  const fUnit = spec.unit ? ` ${spec.unit}` : '';
  function describe(): string {
    return (
      `${PRESET_LABEL[s.preset]}. P = (${num(s.P[0])}, ${num(s.P[1])}) m, f = ${num(fP)}${fUnit}. ` +
      (gLen > 1e-9
        ? `הגרדיאנט (${num(g[0])}, ${num(g[1])}) ${spec.gradUnit}, בגודל ${num(gLen)}, ניצב לקו הגובה.`
        : 'הגרדיאנט כאן אפס.') +
      (s.dir ? ` בכיוון û, df/dℓ = ${num(dfds)} ${spec.gradUnit}.` : '') +
      (s.line && Number.isFinite(integral) ? ` האינטגרל של ∇f·dl מ־A ל־P: ${num(integral)}, ו־f(P) − f(A) = ${num(fP - fA)}.` : '')
    );
  }

  const presets = props.presets ?? [];
  const gDeg = Math.round(((Math.atan2(g[1], g[0]) / DEG) % 360 + 360) % 360);
  return (
    <SimShell
      fig={props.id}
      label={`איור חי: מפת קווי גובה של פונקציה במישור, והגרדיאנט שלה בנקודה P. ${describe()} גררו את P, או הזיזו אותו בחצים במקלדת.`}
      canvasRef={canvasRef}
      aspect={1}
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
          <span class="q" data-readout="P">
            P = ({num(s.P[0])}, {num(s.P[1])}) m, f = {num(fP)}
            {fUnit}
          </span>
          <b class="q" data-readout="grad">
            ∇f = ({num(g[0])}, {num(g[1])}) {spec.gradUnit}
          </b>
          <span class="q" data-readout="gradlen">
            |∇f| = {num(gLen)} {spec.gradUnit}
            {gLen > 1e-9 ? `, בכיוון ${gDeg}°` : ''}
          </span>
          {s.tangent && gLen > 1e-9 && (
            <span class="q" data-readout="perp">
              הזווית בין ∇f לקו הגובה: 90°
            </span>
          )}
          {s.dir && (
            <b class="q" data-readout="dfds">
              û בכיוון {Math.round(s.alpha / DEG)}°: df/dℓ = {num(dfds)} {spec.gradUnit}
            </b>
          )}
          {s.summit && toTop && Number.isFinite(offTop) && (
            <span class="q" data-readout="offtop">
              הזווית בין ∇f לכיוון אל הפסגה: {Math.round(offTop)}°
            </span>
          )}
          {s.line && (
            <span class="q" data-readout="fA">
              A = ({num(A[0])}, {num(A[1])}) m, f(A) = {num(fA)}
              {fUnit}
            </span>
          )}
          {s.line && tooClose && (
            <span data-readout="integral">המסלול עובר קרוב מדי לנקודה שבה f אינסופית. עקמו אותו לצד אחד.</span>
          )}
          {s.line && !tooClose && (
            <b class="q" data-readout="integral">
              ∫ ∇f·dl (A→P, לאורך המסלול) = {num(integral)}
              {fUnit}
            </b>
          )}
          {s.line && (
            <b class="q" data-readout="diff">
              f(P) − f(A) = {num(fP - fA)}
              {fUnit}
            </b>
          )}
        </>
      }
      controls={
        <>
          {presets.length > 1 && (
            <div class="group" role="group" aria-label="בחירת מפה">
              {presets.map((name) => (
                <Toggle key={name} label={PRESET_LABEL[name]} on={s.preset === name} onChange={() => choosePreset(name)} />
              ))}
            </div>
          )}
          {s.dir && (
            <Slider
              label="הכיוון של û"
              min={0}
              max={359}
              step={1}
              value={Math.round(s.alpha / DEG)}
              format={(v) => `${v}°`}
              onChange={(v) => {
                user.current.turned = true;
                setS((prev) => ({ ...prev, alpha: v * DEG }));
              }}
            />
          )}
          <div class="group" role="group" aria-label="מה להציג">
            <Toggle label={<><bdi dir="ltr">û</bdi> ו־<bdi dir="ltr">df/dℓ</bdi></>} on={s.dir} swatch="var(--ink)" onChange={(on) => setS((prev) => ({ ...prev, dir: on }))} />
            <Toggle label="קו הגובה ב־P" on={s.tangent} swatch="var(--ink)" onChange={(on) => setS((prev) => ({ ...prev, tangent: on }))} />
            {spec.summit && <Toggle label="הכיוון אל הפסגה" on={s.summit} swatch="var(--ink-3)" onChange={(on) => setS((prev) => ({ ...prev, summit: on }))} />}
            <Toggle label="מסלול הטיפוס התלול" on={s.path} swatch="var(--accent)" onChange={(on) => setS((prev) => ({ ...prev, path: on }))} />
            <Toggle label="מסלול מ־A ל־P" on={s.line} swatch="var(--hand)" onChange={(on) => setS((prev) => ({ ...prev, line: on }))} />
          </div>
          {s.line && (
            <Slider
              label="העיקום של המסלול"
              min={-2.5}
              max={2.5}
              step={0.1}
              value={s.bulge}
              format={(v) => `${v.toFixed(1).replace('-', '−')} m`}
              onChange={(v) => {
                user.current.bent += Math.abs(v - s.bulge);
                setS((prev) => ({ ...prev, bulge: v }));
              }}
            />
          )}
        </>
      }
    />
  );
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
