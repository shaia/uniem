/**
 * Field explorer: point charges, their field (a vector grid and field lines) and a test charge q₀
 * that shows both the force on it and E = F/q₀. Ported from emlab (lessons 1.5–1.6); in uniem, lesson 1.3.
 *
 * Model: the plane is the z = 0 slice of 3D point charges (src/physics/electrostatics.ts), so fields
 * fall off as 1/r². Field lines are traced with RK4 by `fieldLines`, one line per LINE_Q of charge, so
 * the count drawn from each charge is proportional to it. The spacing between neighbouring lines grows
 * like r in the drawing as in space, but in space the lines spread over a sphere (density ∝ 1/r² per area)
 * and in the drawing over a circle (density ∝ 1/r per length): the drawing shows "stronger here, weaker
 * there", not the 1/r² law. Lines leave each charge at equal angles in the plane, so the share of them that
 * reaches another charge is θc/π, not the 3D share; the readout counts the lines actually traced, so it
 * shows what is drawn (with +4 and −1 μC: 8 of 24, where space would give 6).
 *
 * Arrow scales are fixed, not auto-normalised, so "double the charge" visibly doubles an arrow. The
 * probe's E arrow and F arrow share a scale at q₀ = 1 nC: with a larger q₀ the F arrow grows while the
 * E arrow stays put.
 *
 * Additions for uniem 1.3:
 * - "release": a positive test charge let go from rest at the probe moves under F = q₀E with RK4
 *   (src/physics/motion.ts), and is drawn beside the field line through the release point, with the
 *   largest distance between the two. Released from rest in a static field, the shape of the path does
 *   not depend on q₀/m: r̈ = (q₀/m)E(r) is unchanged by t → λt with q₀/m → λ²q₀/m, so a larger q₀/m runs the
 *   same path faster, and the figure uses q₀/m = 1.
 * - "far view": the world zooms out ×3, so a pair of charges looks like one charge from far away.
 * - "find-null" ticks when the probe is within NULL_R of a point where E = 0, found by Newton's method.
 * - Chevrons on the lines stay still: nothing flows along a field line.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fieldAt, fieldLines, traceFieldLine, type PointCharge } from '~/physics/electrostatics';
import { K } from '~/physics/constants';
import { rk4Step, type Body } from '~/physics/motion';
import type { Vec2, Vec3 } from '~/physics/vec';
import { markTask } from '~/progress/store';
import { motionAllowed } from '~/progress/settings';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, toWorld, useFigureCanvas, type FrameInfo, type View } from './core/canvas';
import { arrow, chargeDisc, chevron, paperGrid, polyline, scaleBar, withAlpha } from './core/ink';
import { directionHe, sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const uC = 1e-6;
const nC = 1e-9;
const WORLD_W = 2;
const WORLD_H = 1.5;
const CHARGE_PX = 15;
const PROBE_PX = 9;
/** the far view shows this many times more of the plane */
const FAR_ZOOM = 3;
/** the probe counts as "at the null point" within this distance of it [m] */
const NULL_R = 0.05;
/** seconds of animation for a released charge's whole path */
const RELEASE_S = 3;

export type Preset = 'single' | 'like' | 'dipole' | 'unequal';

const PRESETS: Record<Preset, PointCharge[]> = {
  single: [{ x: -0.25, y: 0, q: 2 * uC }],
  like: [
    { x: -0.45, y: 0, q: 2 * uC },
    { x: 0.45, y: 0, q: 2 * uC },
  ],
  dipole: [
    { x: -0.45, y: 0, q: 2 * uC },
    { x: 0.45, y: 0, q: -2 * uC },
  ],
  // opposite signs, 2 : 1: the null point lies outside the pair, beyond the smaller charge, at
  // x = −0.35 + 0.35/(√2 − 1) = 0.495 m, on the stage; 6 of the 12 lines of +2 μC end on −1 μC
  unequal: [
    { x: -0.7, y: 0, q: 2 * uC },
    { x: -0.35, y: 0, q: -1 * uC },
  ],
};

const PRESET_LABEL: Record<Preset, string> = {
  single: 'מטען יחיד',
  like: 'שני מטענים זהים',
  dipole: 'זוג מנוגד',
  unequal: '+2 ו־−1',
};

const TASK_LABEL: Record<string, string> = {
  'move-probe': 'גררו את מטען הבוחן למקום אחר. מה קורה לאורך החצים כשמתרחקים ממטען המקור?',
  'double-q0': 'הגדילו את מטען הבוחן פי 2. מה קרה לכוח F? ומה קרה ל־E?',
  'negative-q0': 'הפכו את מטען הבוחן לשלילי. לאן מצביע הכוח עכשיו, ולאן E?',
  'lines-double': 'לחצו על מטען והגדילו אותו פי 2. כמה קווים יוצאים ממנו עכשיו?',
  'find-null': 'מצאו נקודה שבה השדה מתאפס, וגררו לשם את מטען הבוחן.',
  'zoom-out': 'עברו למבט מרחוק כשיש באיור שני מטענים או יותר. איך נראים הקווים רחוק מהמטענים?',
  release: 'שחררו מטען חיובי ממנוחה ליד קו שדה מעוקל. האם הוא נע לאורך הקו?',
};

/** One field line per this much charge: the rule "the number of lines is proportional to the charge". */
const LINE_Q = uC / 6;

/** q₀ choices in nC; zero is excluded because E = F/q₀ needs a test charge. */
const Q0_STEPS = [-4, -3, -2, -1, 1, 2, 3, 4];

/** px per (N/C) for arrows at the probe: 5·10⁴ N/C draws 60 px. */
const PX_PER_E = 60 / 5e4;
// q₀ = 4 nC at the single-charge start point draws 192 px: the cap must not hide that 4×
const ARROW_CAP = 200;

/** Where the test charge starts: off the axis, far enough out that its arrows fit the stage. */
const PROBE_START: Record<Preset, [number, number]> = {
  single: [0.35, 0.3],
  like: [0, 0.42],
  dipole: [0, 0.42],
  unequal: [0.2, 0.4],
};

interface Release {
  /** the path of the released charge [m] and the time of each point [s, model units] */
  path: Vec2[];
  ts: number[];
  /** the field line through the release point [m] */
  line: Vec2[];
  /** largest distance between the path and the line [m] */
  maxDev: number;
}

interface State {
  charges: PointCharge[];
  probe: [number, number];
  /** test charge [C] */
  q0: number;
  showLines: boolean;
  showVectors: boolean;
  showProbe: boolean;
  showE: boolean;
  zoom: 1 | 3;
  release: Release | null;
  selected: number | 'probe' | null;
  preset: Preset;
}

export interface FieldExplorerProps {
  /** figure id: the step bus key and the prefix of task ids */
  id: string;
  preset?: Preset;
  showLines?: boolean;
  showVectors?: boolean;
  showProbe?: boolean;
  showE?: boolean;
  /** show the preset buttons */
  editable?: boolean;
  /** show under the figure how many lines are drawn for each charge */
  lineCounts?: boolean;
  /** draw the force arrow on the test charge and its F readout (default true) */
  showForce?: boolean;
  /** show the q₀ slider (default true) */
  showQ0Control?: boolean;
  /** offer the "release a positive charge" button */
  allowRelease?: boolean;
  /** offer the far view */
  allowZoom?: boolean;
  tasks?: string[];
  taskLabels?: Record<string, string>;
}

function initial(p: FieldExplorerProps): State {
  const preset = p.preset ?? 'single';
  return {
    charges: PRESETS[preset].map((c) => ({ ...c })),
    probe: PROBE_START[preset],
    q0: 1 * nC,
    showLines: p.showLines ?? false,
    showVectors: p.showVectors ?? true,
    showProbe: p.showProbe ?? true,
    showE: p.showE ?? true,
    zoom: 1,
    release: null,
    selected: null,
    preset,
  };
}

const chargeLabel = (q: number) => {
  const v = Math.round((q / uC) * 10) / 10;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} μC`;
};

const q0Label = (q: number) => `${q > 0 ? '+' : '−'}${Math.abs(Math.round(q / nC))} nC`;

type Traced = ReturnType<typeof fieldLines>;

/**
 * Lines drawn at each charge, counted from the traced lines: those that leave a positive charge, and those that
 * end on a negative one (traced from a positive charge, or traced backward from the negative charge itself).
 */
export function lineCounts(cs: readonly PointCharge[], lines: Traced): number[] {
  const at = (pt: Vec2) => cs.findIndex((c) => c.x === pt[0] && c.y === pt[1]);
  return cs.map((c, i) => {
    if (c.q > 0) return lines.filter((l) => l.direction === 1 && at(l.points[0]) === i).length;
    if (c.q < 0) {
      return lines.filter((l) => (l.direction === 1 && l.end === 'charge' && l.endCharge === i) || (l.direction === -1 && at(l.points[0]) === i)).length;
    }
    return 0;
  });
}

/** The view the figure draws in: the far view keeps the canvas and shrinks the scale. */
const zoomed = (v: View, zoom: number): View => (zoom === 1 ? v : { ...v, ppm: v.ppm / zoom });

/** Sum of the magnitudes of the separate fields at (x, y): the scale against which "E ≈ 0" is judged. */
const sumOfMagnitudes = (cs: readonly PointCharge[], x: number, y: number) =>
  cs.reduce((a, c) => a + (K * Math.abs(c.q)) / ((x - c.x) ** 2 + (y - c.y) ** 2), 0);

/** Whether a point where E = 0 lies within `radius` of (x, y): Newton's method on E(x, y) = 0. */
export function nullPointNear(cs: readonly PointCharge[], x0: number, y0: number, radius: number): boolean {
  if (cs.length < 2) return false;
  let x = x0;
  let y = y0;
  const h = 1e-5;
  for (let i = 0; i < 40; i++) {
    if (cs.some((c) => Math.hypot(x - c.x, y - c.y) < 0.03)) return false;
    const [ex, ey] = fieldAt(cs, x, y);
    if (Math.hypot(ex, ey) < 1e-7 * sumOfMagnitudes(cs, x, y)) return Math.hypot(x - x0, y - y0) < radius;
    const [ax, ay] = fieldAt(cs, x + h, y);
    const [bx, by] = fieldAt(cs, x - h, y);
    const [cx, cy] = fieldAt(cs, x, y + h);
    const [dx, dy] = fieldAt(cs, x, y - h);
    const j11 = (ax - bx) / (2 * h);
    const j21 = (ay - by) / (2 * h);
    const j12 = (cx - dx) / (2 * h);
    const j22 = (cy - dy) / (2 * h);
    const det = j11 * j22 - j12 * j21;
    if (det === 0 || !Number.isFinite(det)) return false;
    let sx = -(j22 * ex - j12 * ey) / det;
    let sy = -(-j21 * ex + j11 * ey) / det;
    const L = Math.hypot(sx, sy);
    if (L > 0.05) {
      sx *= 0.05 / L;
      sy *= 0.05 / L;
    }
    x += sx;
    y += sy;
    if (Math.hypot(x - x0, y - y0) > 3 * radius) return false;
  }
  return false;
}

/** Distance from a point to a polyline [m]. */
function distToPolyline(pt: Vec2, line: readonly Vec2[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy;
    const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / L2));
    best = Math.min(best, Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy));
  }
  return best;
}

/**
 * A positive test charge released from rest at `start`: Newton's law under F = q₀E with q₀/m = 1 (the shape
 * of the path does not depend on it), RK4 with a step that keeps each move below 4 mm. Stops near a charge or
 * outside the stage.
 */
export function releasePath(cs: readonly PointCharge[], start: Vec2, half: [number, number], coreR: number): Release {
  const force = (pos: Vec3): Vec3 => {
    const [ex, ey] = fieldAt(cs, pos[0], pos[1]);
    return [ex, ey, 0];
  };
  let b: Body = { pos: [start[0], start[1], 0], vel: [0, 0, 0], m: 1 };
  let t = 0;
  const path: Vec2[] = [start];
  const ts: number[] = [0];
  const ds = 0.004;
  for (let i = 0; i < 20000; i++) {
    const a = Math.hypot(...force(b.pos));
    const v = Math.hypot(b.vel[0], b.vel[1]);
    if (a === 0 && v === 0) break;
    const dt = Math.min(a > 0 ? Math.sqrt((2 * ds) / a) : Infinity, v > 0 ? ds / v : Infinity);
    b = rk4Step(b, (pos) => force(pos), t, dt);
    t += dt;
    path.push([b.pos[0], b.pos[1]]);
    ts.push(t);
    if (cs.some((c) => Math.hypot(b.pos[0] - c.x, b.pos[1] - c.y) < coreR)) break;
    if (Math.abs(b.pos[0]) > half[0] || Math.abs(b.pos[1]) > half[1]) break;
  }
  const bounds = { xmin: -half[0], xmax: half[0], ymin: -half[1], ymax: half[1] };
  const fwd = traceFieldLine(cs, start, { direction: 1, bounds, coreRadius: coreR, maxStep: 0.01 }).points;
  const back = traceFieldLine(cs, start, { direction: -1, bounds, coreRadius: coreR, maxStep: 0.01 }).points;
  const line = [...back.slice(1).reverse(), ...fwd];
  let maxDev = 0;
  for (let i = 0; i < path.length; i += 2) maxDev = Math.max(maxDev, distToPolyline(path[i], line));
  return { path, ts, line, maxDev };
}

export default function FieldExplorer(props: FieldExplorerProps) {
  const [s, setS] = useState<State>(() => initial(props));
  const start = useRef<State>(initial(props));
  const drag = useRef<{ what: number | 'probe'; dx: number; dy: number } | null>(null);
  const linesCache = useRef<{ key: string; lines: { pts: [number, number][]; dir: 1 | -1 }[] }>({ key: '', lines: [] });
  // the lines are traced in world units, independent of the screen, so the drawing and the counts agree
  const traced = useMemo<Traced>(() => {
    if (!s.showLines || !s.charges.some((c) => c.q !== 0)) return [];
    const [hx, hy] = [(WORLD_W / 2) * s.zoom, (WORLD_H / 2) * s.zoom];
    return fieldLines(s.charges, {
      bounds: { xmin: -hx, xmax: hx, ymin: -hy, ymax: hy },
      coreRadius: 0.04 * s.zoom,
      maxStep: 0.02 * s.zoom,
      chargePerLine: LINE_Q,
      minLines: 1,
    });
  }, [s.charges, s.zoom, s.showLines]);
  const counts = useMemo(() => lineCounts(s.charges, traced), [s.charges, traced]);
  const releaseT0 = useRef<number | null>(null);
  const fromStep = useRef(false);
  const userReleased = useRef(false);
  const [live, setLive] = useState('');
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: props.taskLabels?.[id] ?? TASK_LABEL[id] ?? id }));

  const half = (zoom: number): [number, number] => [(WORLD_W / 2) * zoom, (WORLD_H / 2) * zoom];
  const release = (st: State): Release => releasePath(st.charges, st.probe, half(st.zoom), 0.03 * st.zoom);

  // text steps beside the figure set its state
  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        fromStep.current = true;
        releaseT0.current = null;
        setS((prev) => {
          const next: State = { ...prev, release: null };
          if (typeof st.preset === 'string' && st.preset in PRESETS && st.preset !== prev.preset) {
            next.preset = st.preset as Preset;
            next.charges = PRESETS[next.preset].map((c) => ({ ...c }));
            next.probe = PROBE_START[next.preset];
            next.selected = null;
          }
          for (const k of ['showLines', 'showVectors', 'showProbe', 'showE'] as const) {
            if (typeof st[k] === 'boolean') next[k] = st[k] as boolean;
          }
          if (Array.isArray(st.probe) && st.probe.length === 2) next.probe = [Number(st.probe[0]), Number(st.probe[1])];
          if (typeof st.q0 === 'number') next.q0 = st.q0 * nC;
          if (st.zoom === 1 || st.zoom === FAR_ZOOM) next.zoom = st.zoom;
          if (st.release === true) next.release = release(next);
          return next;
        });
      }),
    [props.id],
  );

  // task detection: only the learner's own controls tick a task, never a text step
  useEffect(() => {
    if (fromStep.current) {
      fromStep.current = false;
      userReleased.current = false;
      return;
    }
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    const st = start.current;
    if (has('move-probe') && Math.hypot(s.probe[0] - st.probe[0], s.probe[1] - st.probe[1]) > 0.2) done('move-probe');
    if (has('double-q0') && s.q0 >= 2 * st.q0 && s.q0 > 0) done('double-q0');
    if (has('negative-q0') && s.q0 < 0) done('negative-q0');
    // compare with the preset the learner is looking at, so a step that switches presets never ticks it
    const base = PRESETS[s.preset];
    if (
      has('lines-double') &&
      s.showLines &&
      s.charges.length === base.length &&
      s.charges.some((c, i) => Math.abs(c.q) >= 2 * Math.abs(base[i].q) - 1e-12)
    ) {
      done('lines-double');
    }
    if (has('find-null') && s.showProbe && nullPointNear(s.charges, s.probe[0], s.probe[1], NULL_R)) done('find-null');
    if (has('zoom-out') && s.zoom === FAR_ZOOM && s.charges.length >= 2 && s.showLines) done('zoom-out');
    if (has('release') && userReleased.current && s.release) done('release');
    userReleased.current = false;
  }, [s, props.id, props.tasks]);

  const draw = ({ ctx, view: v0, palette: p, t }: FrameInfo) => {
    const view = zoomed(v0, s.zoom);
    if (s.zoom === 1) paperGrid(ctx, view, p);

    if (s.showLines && traced.length > 0) {
      const key = JSON.stringify([s.charges, view.w, view.h, s.zoom]);
      if (linesCache.current.key !== key) {
        linesCache.current = { key, lines: traced.map((l) => ({ pts: l.points.map(([x, y]) => toScreen(view, x, y)), dir: l.direction })) };
      }
      for (const { pts, dir } of linesCache.current.lines) {
        polyline(ctx, pts, p.efield, 1.6, { glow: p.efieldGlow, alpha: 0.9 });
        // still chevrons every 70 px show the direction of E; a line traced from a negative charge runs against E
        let acc = 0;
        let next = 35;
        for (let i = 1; i < pts.length; i++) {
          const dx = pts[i][0] - pts[i - 1][0];
          const dy = pts[i][1] - pts[i - 1][1];
          const seg = Math.hypot(dx, dy);
          while (seg > 0 && acc + seg >= next) {
            const f = (next - acc) / seg;
            chevron(ctx, pts[i - 1][0] + dx * f, pts[i - 1][1] + dy * f, (dir * dx) / seg, (dir * dy) / seg, 5, p.efield);
            next += 70;
          }
          acc += seg;
        }
      }
    }

    if (s.showVectors) drawVectorGrid(ctx, view, s.charges, p.efield);

    if (s.release) {
      const r = s.release;
      polyline(ctx, r.line.map(([x, y]) => toScreen(view, x, y)), p.efield, 2.2, { dash: [7, 6] });
      const T = r.ts[r.ts.length - 1] || 1;
      let upTo = r.path.length;
      if (motionAllowed()) {
        if (releaseT0.current === null) releaseT0.current = t;
        const frac = Math.min(1, (t - releaseT0.current) / RELEASE_S);
        const idx = r.ts.findIndex((x) => x > frac * T);
        upTo = idx < 0 ? r.path.length : Math.max(2, idx);
      }
      const pts = r.path.slice(0, upTo).map(([x, y]) => toScreen(view, x, y));
      polyline(ctx, pts, p.velocity, 2.6);
      const [hx, hy] = pts[pts.length - 1];
      chargeDisc(ctx, hx, hy, 7, 1, p);
    }

    s.charges.forEach((c, i) => {
      const [x, y] = toScreen(view, c.x, c.y);
      chargeDisc(ctx, x, y, CHARGE_PX, c.q, p, { selected: s.selected === i, label: chargeLabel(c.q) });
    });

    if (s.showProbe && !s.release) {
      const [px, py] = toScreen(view, s.probe[0], s.probe[1]);
      const [ex, ey] = fieldAt(s.charges, s.probe[0], s.probe[1]);
      const E = Math.hypot(ex, ey);
      if (E > 0) {
        const ux = ex / E;
        const uy = -ey / E; // screen y grows downward
        const lenE = Math.min(ARROW_CAP, E * PX_PER_E);
        const F = Math.abs(s.q0) * E;
        const lenF = Math.min(ARROW_CAP, (F / nC) * PX_PER_E);
        const sf = Math.sign(s.q0);
        // labels sit beside the arrow tips on opposite sides, so equal-length E and F never collide
        const nx = -uy * 13;
        const ny = ux * 13;
        if (s.showE) {
          arrow(ctx, px, py, px + ux * lenE, py + uy * lenE, { color: p.efield, width: 7, head: 16, alpha: 0.45 });
          label(ctx, 'E', px + ux * (lenE - 6) + nx, py + uy * (lenE - 6) + ny, p.efield, p.fontUi);
        }
        if (props.showForce !== false) {
          arrow(ctx, px, py, px + sf * ux * lenF, py + sf * uy * lenF, { color: p.force, width: 2.6, head: 11 });
          label(ctx, 'F', px + sf * ux * (lenF - 6) - nx, py + sf * uy * (lenF - 6) - ny, p.force, p.fontUi);
        }
      }
      chargeDisc(ctx, px, py, PROBE_PX, s.q0, p, { selected: s.selected === 'probe' });
      // q₀ label sits beside the probe, perpendicular to the field: E and F both run along it
      const fm = E || 1;
      const lx = px + (ey / fm) * 20;
      const ly = py + (ex / fm) * 20;
      ctx.save();
      ctx.font = `italic 600 13px ${p.fontUi}`;
      ctx.fillStyle = p.ink2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('q₀', lx, ly);
      ctx.restore();
    }
    if (s.zoom === 1) scaleBar(ctx, view, p);
    else scaleBar(ctx, view, p, 1, '1 מ׳');
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, {
    worldWidth: WORLD_W,
    worldHeight: WORLD_H,
    animate: s.release !== null,
  });
  useEffect(invalidate, [s]);

  const clampWorld = (x: number, y: number, zoom = s.zoom): [number, number] => {
    const [hx, hy] = half(zoom);
    return [Math.max(-hx + 0.05, Math.min(hx - 0.05, x)), Math.max(-hy + 0.05, Math.min(hy - 0.05, y))];
  };

  const hit = (v: View, sx: number, sy: number): number | 'probe' | null => {
    if (s.showProbe) {
      const [px, py] = toScreen(v, s.probe[0], s.probe[1]);
      if (Math.hypot(sx - px, sy - py) < PROBE_PX + 10) return 'probe';
    }
    for (let i = s.charges.length - 1; i >= 0; i--) {
      const [cx, cy] = toScreen(v, s.charges[i].x, s.charges[i].y);
      if (Math.hypot(sx - cx, sy - cy) < CHARGE_PX + 8) return i;
    }
    return null;
  };

  const describe = (st: State) => {
    if (!st.showProbe) return `${st.charges.length} מטענים באיור.`;
    const [ex, ey] = fieldAt(st.charges, st.probe[0], st.probe[1]);
    const E = Math.hypot(ex, ey);
    return `מטען הבוחן ב־(${Math.round(st.probe[0] * 100)}, ${Math.round(st.probe[1] * 100)}) ס"מ. השדה ${sci(E)} ניוטון לקולון, ${directionHe(Math.atan2(ey, ex))}.`;
  };

  const onPointerDown = (e: PointerEvent) => {
    const v0 = viewRef.current;
    if (!v0) return;
    const v = zoomed(v0, s.zoom);
    const h = hit(v, e.offsetX, e.offsetY);
    setS((prev) => ({ ...prev, selected: h }));
    if (h === null) return;
    const [wx, wy] = toWorld(v, e.offsetX, e.offsetY);
    const at = h === 'probe' ? s.probe : [s.charges[h].x, s.charges[h].y];
    drag.current = { what: h, dx: at[0] - wx, dy: at[1] - wy };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const v0 = viewRef.current;
    const d = drag.current;
    if (!v0 || !d) return;
    const [wx, wy] = toWorld(zoomed(v0, s.zoom), e.offsetX, e.offsetY);
    const [x, y] = clampWorld(wx + d.dx, wy + d.dy);
    releaseT0.current = null;
    setS((prev) =>
      d.what === 'probe'
        ? { ...prev, probe: [x, y], release: null }
        : { ...prev, release: null, charges: prev.charges.map((c, i) => (i === d.what ? { ...c, x, y } : c)) },
    );
  };

  const onPointerUp = () => {
    if (drag.current) setLive(describe(s));
    drag.current = null;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const order: (number | 'probe')[] = [...(s.showProbe ? (['probe'] as const) : []), ...s.charges.map((_, i) => i)];
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const i = order.indexOf(s.selected ?? order[order.length - 1]);
      const next = order[(i + 1) % order.length];
      setS((prev) => ({ ...prev, selected: next }));
      setLive(next === 'probe' ? 'נבחר מטען הבוחן.' : `נבחר מטען ${chargeLabel(s.charges[next].q)}.`);
      return;
    }
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    const sel = s.selected ?? order[0];
    if (sel === undefined) return;
    const step = (e.shiftKey ? 0.1 : 0.02) * s.zoom;
    releaseT0.current = null;
    setS((prev) => {
      const next =
        sel === 'probe'
          ? { ...prev, selected: sel, release: null, probe: clampWorld(prev.probe[0] + d[0] * step, prev.probe[1] + d[1] * step) }
          : {
              ...prev,
              selected: sel,
              release: null,
              charges: prev.charges.map((c, i) => {
                if (i !== sel) return c;
                const [x, y] = clampWorld(c.x + d[0] * step, c.y + d[1] * step);
                return { ...c, x, y };
              }),
            };
      setLive(describe(next));
      return next;
    });
  };

  const reset = () => {
    releaseT0.current = null;
    setS(initial(props));
    setLive('האיור אופס.');
  };

  const doRelease = () => {
    releaseT0.current = null;
    userReleased.current = true;
    const r = release(s);
    setS({ ...s, showLines: true, release: r, selected: null });
    setLive(`מטען חיובי שוחרר ממנוחה. המרחק הגדול ביותר בין המסלול לקו השדה: ${Math.round(r.maxDev * 100)} ס"מ.`);
  };

  const setZoom = (far: boolean) => {
    releaseT0.current = null;
    const zoom = far ? FAR_ZOOM : 1;
    setS({ ...s, zoom, release: null, probe: clampWorld(s.probe[0], s.probe[1], zoom) });
  };

  const selectedCharge = typeof s.selected === 'number' ? s.charges[s.selected] : null;
  const [ex, ey] = fieldAt(s.charges, s.probe[0], s.probe[1]);
  const E = Math.hypot(ex, ey);
  const F = Math.abs(s.q0) * E;
  const fDir = Math.atan2(Math.sign(s.q0) * ey, Math.sign(s.q0) * ex);
  const probeShown = s.showProbe && !s.release;

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: ${s.charges.map((c) => chargeLabel(c.q)).join(', ')}. ${describe(s)} גררו מטענים בעכבר או במגע; במקלדת: רווח בוחר, חיצים מזיזים.`}
      canvasRef={canvasRef}
      aspect={WORLD_W / WORLD_H}
      live={live}
      tasks={tasks}
      onReset={reset}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor={drag.current ? 'grabbing' : 'grab'}
      readout={
        probeShown || s.release || (props.lineCounts && s.showLines) ? (
          <>
            {props.lineCounts && s.showLines && (
              <span>
                קווים שיוצאים מכל מטען חיובי או נכנסים לכל שלילי, בשרטוט:{' '}
                {s.charges.map((c, i) => (
                  <span key={i}>
                    {i > 0 && ' · '}
                    <b class="q" dir="ltr">
                      {chargeLabel(c.q)}: {counts[i]}
                    </b>
                  </span>
                ))}
              </span>
            )}
            {s.release && (
              <span>
                המסלול (קו מלא) וקו השדה (מקווקו) מתרחקים עד <b class="q">{Math.round(s.release.maxDev * 100)} ס״מ</b>
              </span>
            )}
            {probeShown && props.showForce !== false && (
              <span>
                כוח על <span class="q">q₀</span>: <b class="q">F = {sci(F)} N</b> ({directionHe(fDir)})
              </span>
            )}
            {probeShown && (
              <span>
                שדה: <b class="q">E = {props.showForce === false ? '' : 'F/q₀ = '}{sci(E)} N/C</b> ({directionHe(Math.atan2(ey, ex))})
              </span>
            )}
          </>
        ) : undefined
      }
      controls={
        <>
          <div class="group" role="group" aria-label="מה להציג">
            <Toggle label="וקטורי שדה" on={s.showVectors} swatch="var(--efield)" onChange={(v) => setS({ ...s, showVectors: v })} />
            <Toggle label="קווי שדה" on={s.showLines} swatch="var(--efield)" onChange={(v) => setS({ ...s, showLines: v })} />
            <Toggle label="מטען בוחן" on={s.showProbe} swatch="var(--force)" onChange={(v) => setS({ ...s, showProbe: v, release: null })} />
            {s.showProbe && <Toggle label="חץ E" on={s.showE} onChange={(v) => setS({ ...s, showE: v })} />}
            {props.allowZoom && <Toggle label="מבט מרחוק" on={s.zoom === FAR_ZOOM} onChange={setZoom} />}
          </div>
          {props.editable && (
            <div class="group" role="group" aria-label="סידור מוכן">
              {(Object.keys(PRESETS) as Preset[]).map((k) => (
                <Toggle
                  key={k}
                  label={<bdi>{PRESET_LABEL[k]}</bdi>}
                  on={s.preset === k}
                  onChange={() => {
                    releaseT0.current = null;
                    setS({ ...s, preset: k, charges: PRESETS[k].map((c) => ({ ...c })), probe: PROBE_START[k], selected: null, release: null });
                  }}
                />
              ))}
            </div>
          )}
          {props.allowRelease && s.showProbe && (
            <div class="group" role="group" aria-label="שחרור מטען">
              {s.release ? (
                <button type="button" class="toggle" onClick={() => setS({ ...s, release: null })}>
                  החזירו את מטען הבוחן
                </button>
              ) : (
                <button type="button" class="toggle" onClick={doRelease}>
                  שחררו מטען חיובי ממנוחה
                </button>
              )}
            </div>
          )}
          {probeShown && props.showQ0Control !== false && (
            <Slider
              label="מטען הבוחן q₀"
              min={0}
              max={Q0_STEPS.length - 1}
              step={1}
              value={Math.max(0, Q0_STEPS.indexOf(Math.round(s.q0 / nC)))}
              format={(i) => q0Label(Q0_STEPS[i] * nC)}
              onChange={(i) => setS({ ...s, q0: Q0_STEPS[i] * nC })}
            />
          )}
          {selectedCharge && (
            <Slider
              label="המטען הנבחר"
              min={-5}
              max={5}
              step={0.5}
              value={selectedCharge.q / uC}
              format={(v) => chargeLabel(v * uC)}
              onChange={(v) =>
                setS({ ...s, release: null, charges: s.charges.map((c, i) => (i === s.selected ? { ...c, q: v * uC } : c)) })
              }
            />
          )}
          {!selectedCharge && s.charges.length > 0 && <p class="hint hand">לחצו על מטען כדי לשנות את גודלו.</p>}
        </>
      }
    />
  );
}

function drawVectorGrid(ctx: CanvasRenderingContext2D, v: View, charges: PointCharge[], color: string) {
  const spacing = 46;
  const Lmax = spacing * 0.78;
  const lo = Math.log10(1e3);
  const hi = Math.log10(1e6);
  const nx = Math.floor(v.w / spacing);
  const ny = Math.floor(v.h / spacing);
  const offX = (v.w - (nx - 1) * spacing) / 2;
  const offY = (v.h - (ny - 1) * spacing) / 2;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const sx = offX + i * spacing;
      const sy = offY + j * spacing;
      const [x, y] = toWorld(v, sx, sy);
      if (charges.some((c) => Math.hypot(c.x - x, c.y - y) * v.ppm < CHARGE_PX * 1.9)) continue;
      const [ex, ey] = fieldAt(charges, x, y);
      const m = Math.hypot(ex, ey);
      if (m === 0) continue;
      const f = Math.max(0, Math.min(1, (Math.log10(m) - lo) / (hi - lo)));
      if (f < 0.04) continue;
      const L = Lmax * (0.25 + 0.75 * f);
      const ux = ex / m;
      const uy = -ey / m;
      arrow(ctx, sx - (ux * L) / 2, sy - (uy * L) / 2, sx + (ux * L) / 2, sy + (uy * L) / 2, {
        color: withAlpha(color, 0.25 + 0.75 * f),
        width: 1.6,
        head: 6,
      });
    }
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, font: string) {
  ctx.save();
  ctx.font = `italic 700 15px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}
