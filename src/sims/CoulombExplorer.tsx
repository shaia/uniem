/**
 * Coulomb explorer: two point charges whose values, separation and direction the learner changes.
 * Equal and opposite force arrows act on the two charges (Newton's third law), the force on q₂ can be
 * split into its x and y components, and a live F–r graph shows the 1/r² law, with a ghost point at
 * double the distance where F is a quarter. Ported from emlab (lesson 1.3 there); in uniem, lesson 1.1,
 * with the line between the charges free to tilt so the force is read as a vector.
 *
 * Physics: `forceFrom` (src/physics/coulomb.ts), i.e. F⃗₁₂ = kq₁q₂ r̂₁₂/r² with r̂₁₂ from q₁ to q₂;
 * the magnitude on the graph is `coulombForce`. Arrows share one fixed scale (a fraction of the stage
 * width per newton), so doubling a charge visibly doubles an arrow. An arrow that would run into the
 * other charge, or off the stage, is cut short and marked with a break; the readout always shows the
 * true value. Nothing moves, so there is no animation.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { forceFrom } from '~/physics/coulomb';
import { coulombForce } from '~/physics/electrostatics';
import type { Vec2 } from '~/physics/vec';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, chargeDisc, withAlpha } from './core/ink';
import { directionHe, sci } from './core/format';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const uC = 1e-6;
const R = 15;
/** width / height of the stage */
const ASPECT = 0.9;
/** the stage spans this many centimetres across 90% of its width: drawn to scale */
const CM_SPAN = 80;
/** the graph's x axis covers 10..R_PLOT_MAX, so that 2r stays on it for every r the sliders allow */
const R_PLOT_MAX = 100;
const R_MIN = 10;
const R_MAX = 50;
/** the line between the charges tilts up to this many degrees either way */
const THETA_MAX = 45;
const SCENE_FRAC = 0.5;
/** arrow length per newton, as a fraction of the stage width */
const PX_PER_N_FRAC = 0.11;
/** charge steps in μC; zero is excluded because then there is no force to study */
const Q_STEPS = [-4, -3, -2, -1, 1, 2, 3, 4];

const TASK_LABEL: Record<string, string> = {
  'double-r': 'הכפילו את המרחק r, והשאירו את המטענים כמו שהם. פי כמה השתנה הכוח?',
  'double-q': 'הכפילו את אחד המטענים, והשאירו את המרחק. פי כמה השתנה הכוח?',
  unequal: 'בחרו שני מטענים שונים בגודלם (אחד לפחות כפול מהשני), והשוו את שני החצים.',
  attract: 'הפכו את אחד המטענים לשלילי בלחצן שמתחת לאיור. מה קרה לכיוון החצים?',
  components: 'הטו את הקו בין המטענים והפעילו את „רכיבים”. בדקו שהרכיב האופקי של הכוח על q₂ הוא F cos θ בדחייה, ו־(−F cos θ) במשיכה.',
};

interface State {
  q1: number;
  q2: number;
  r: number;
  /** direction of q₂ as seen from q₁, degrees from the +x axis (counterclockwise) */
  theta: number;
  /** show the point at double the distance on the graph */
  ghost: boolean;
  /** split the force on q₂ into its x and y components */
  comps: boolean;
}

export interface CoulombExplorerProps {
  /** figure id: the step bus key and the prefix of task ids */
  id: string;
  /** charges in μC (signed), separation in cm and the tilt in degrees at the start */
  q1?: number;
  q2?: number;
  r?: number;
  theta?: number;
  /** show the graph point at double the distance (it answers the Predict, so lessons start it off) */
  showGhost?: boolean;
  showComponents?: boolean;
  tasks?: string[];
}

const clampR = (r: number) => Math.max(R_MIN, Math.min(R_MAX, Math.round(r / 5) * 5));
const clampTheta = (t: number) => Math.max(-THETA_MAX, Math.min(THETA_MAX, Math.round(t / 5) * 5));
const validQ = (q: unknown, fallback: number) => (typeof q === 'number' && Q_STEPS.includes(q) ? q : fallback);

const initial = (p: CoulombExplorerProps): State => ({
  q1: validQ(p.q1, 2),
  q2: validQ(p.q2, 2),
  r: clampR(p.r ?? 20),
  theta: clampTheta(p.theta ?? 0),
  ghost: p.showGhost ?? true,
  comps: p.showComponents ?? false,
});

const qText = (q: number) => `${q > 0 ? '+' : '−'}${Math.abs(q)} μC`;
const signed = (x: number) => sci(x).replace('-', '−');

/** Smallest of 1, 2, 5 × 10ⁿ that is at least v: a tidy top for the force axis. */
function niceCeil(v: number): number {
  const mag = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * mag >= v) return m * mag;
  return 10 * mag;
}

/** Signed force along the line, positive = repulsion [N]. */
const forceN = (s: State, rCm = s.r) => coulombForce(s.q1 * uC, s.q2 * uC, rCm / 100);

/** The force on q₂ from q₁ and on q₁ from q₂, as vectors in the figure's x (right) and y (up) axes [N]. */
function forces(s: State): { on1: Vec2; on2: Vec2 } {
  const th = (s.theta * Math.PI) / 180;
  const c1 = { x: 0, y: 0, q: s.q1 * uC };
  const c2 = { x: (s.r / 100) * Math.cos(th), y: (s.r / 100) * Math.sin(th), q: s.q2 * uC };
  return { on2: forceFrom(c2, c1), on1: forceFrom(c1, c2) };
}

export default function CoulombExplorer(props: CoulombExplorerProps) {
  const [s, setS] = useState<State>(() => initial(props));
  /** the state the tasks compare with: the last step's, or the reset state */
  const base = useRef<State>(initial(props));
  /** the latest state change came from a text step, which must never tick a task */
  const fromStep = useRef(false);
  const dragging = useRef(false);
  const [live, setLive] = useState('');
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        fromStep.current = true;
        setS((prev) => {
          const next = { ...prev };
          next.q1 = validQ(st.q1, prev.q1);
          next.q2 = validQ(st.q2, prev.q2);
          if (typeof st.r === 'number') next.r = clampR(st.r);
          if (typeof st.theta === 'number') next.theta = clampTheta(st.theta);
          if (typeof st.showGhost === 'boolean') next.ghost = st.showGhost;
          if (typeof st.showComponents === 'boolean') next.comps = st.showComponents;
          base.current = next;
          return next;
        });
      }),
    [props.id],
  );

  // tasks: only the learner's own changes count, measured from the last step or reset
  useEffect(() => {
    if (fromStep.current) {
      fromStep.current = false;
      return;
    }
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    const b = base.current;
    if (s === b) return;
    const sameCharges = s.q1 === b.q1 && s.q2 === b.q2;
    if (has('double-r') && sameCharges && s.r === 2 * b.r) done('double-r');
    if (has('double-q') && s.r === b.r && ((s.q1 === 2 * b.q1 && s.q2 === b.q2) || (s.q2 === 2 * b.q2 && s.q1 === b.q1))) done('double-q');
    if (has('unequal') && Math.max(Math.abs(s.q1), Math.abs(s.q2)) >= 2 * Math.min(Math.abs(s.q1), Math.abs(s.q2))) done('unequal');
    if (has('attract') && s.q1 * s.q2 < 0 && b.q1 * b.q2 > 0) done('attract');
    if (has('components') && s.comps && s.theta !== 0 && (s.theta !== b.theta || !b.comps)) done('components');
  }, [s, props.id, props.tasks]);

  const geometry = (w: number, h: number, st: State) => {
    const sceneH = h * SCENE_FRAC;
    const pxPerCm = (0.9 * w) / CM_SPAN;
    const rpx = st.r * pxPerCm;
    const th = (st.theta * Math.PI) / 180;
    // the unit vector from q₁ to q₂ on screen (screen y points down)
    const ux = Math.cos(th);
    const uy = -Math.sin(th);
    const cx = w / 2;
    const cy = sceneH * 0.5;
    return { sceneH, pxPerCm, rpx, ux, uy, cx, cy, x1: cx - (ux * rpx) / 2, y1: cy - (uy * rpx) / 2, x2: cx + (ux * rpx) / 2, y2: cy + (uy * rpx) / 2 };
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const { w, h } = view;
    const g = geometry(w, h, s);
    const { sceneH, ux, uy, x1, y1, x2, y2, rpx } = g;
    const F = forceN(s);
    const repel = F > 0;
    const { on2 } = forces(s);

    // the axes of the figure, bottom right: x to the right, y up
    {
      const ox = w - 52;
      const oy = sceneH - 14;
      arrow(ctx, ox, oy, ox + 34, oy, { color: p.ink3, width: 1.4, head: 7 });
      arrow(ctx, ox, oy, ox, oy - 34, { color: p.ink3, width: 1.4, head: 7 });
      ctx.save();
      ctx.font = `italic 600 13px ${p.fontUi}`;
      ctx.fillStyle = p.ink2;
      ctx.direction = 'ltr';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('x', ox + 38, oy);
      ctx.textAlign = 'center';
      ctx.fillText('y', ox, oy - 42);
      ctx.restore();
    }

    // the distance, parallel to the line between the charges and offset below it
    {
      const nx = -uy;
      const ny = ux;
      const off = R + 26;
      const ax = x1 + nx * off;
      const ay = y1 + ny * off;
      const bx = x2 + nx * off;
      const by = y2 + ny * off;
      ctx.save();
      ctx.strokeStyle = p.ink3;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax - nx * 4, ay - ny * 4);
      ctx.lineTo(ax + nx * 4, ay + ny * 4);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.moveTo(bx - nx * 4, by - ny * 4);
      ctx.lineTo(bx + nx * 4, by + ny * 4);
      ctx.stroke();
      ctx.font = `600 12px ${p.fontUi}`;
      ctx.fillStyle = p.ink2;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`r = ${s.r} cm`, (ax + bx) / 2 + nx * 14, (ay + by) / 2 + ny * 14);
      ctx.restore();
    }

    // the two charges, with their names above and values below
    chargeDisc(ctx, x1, y1, R, s.q1, p, { label: qText(s.q1) });
    chargeDisc(ctx, x2, y2, R, s.q2, p, { label: qText(s.q2) });
    ctx.save();
    ctx.font = `italic 600 14px ${p.fontUi}`;
    ctx.fillStyle = p.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.direction = 'ltr';
    ctx.fillText('q₁', x1, y1 - R - 6);
    ctx.fillText('q₂', x2, y2 - R - 6);
    ctx.restore();

    // equal and opposite forces along the line: F₂₁ (by q₂) acts on q₁, F₁₂ (by q₁) on q₂, the course's F_ij = by i on j
    const pxPerN = PX_PER_N_FRAC * w;
    const want = Math.abs(F) * pxPerN;
    // room from a charge's surface to the stage edge along (dx, dy), or to the midpoint for attraction
    const roomOut = (x: number, y: number, dx: number, dy: number) => {
      const m = 8;
      let t = Infinity;
      if (dx > 1e-9) t = Math.min(t, (w - m - x) / dx);
      if (dx < -1e-9) t = Math.min(t, (m - x) / dx);
      if (dy > 1e-9) t = Math.min(t, (sceneH - m - y) / dy);
      if (dy < -1e-9) t = Math.min(t, (m - y) / dy);
      return t - R - 10;
    };
    const room = repel ? Math.min(roomOut(x1, y1, -ux, -uy), roomOut(x2, y2, ux, uy)) : rpx / 2 - R - 5;
    const L = Math.min(want, Math.max(0, room));
    const cut = want > room;
    const drawForce = (xc: number, yc: number, dx: number, dy: number, name: string) => {
      const x0 = xc + dx * R;
      const y0 = yc + dy * R;
      if (L >= 1) {
        arrow(ctx, x0, y0, x0 + dx * L, y0 + dy * L, { color: p.force, width: 3.2, head: Math.min(12, L * 0.8) });
        if (cut) {
          const bx = x0 + dx * L * 0.5;
          const by = y0 + dy * L * 0.5;
          ctx.save();
          ctx.strokeStyle = p.paper;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(bx - 6 * dy - 2 * dx, by + 6 * dx - 2 * dy);
          ctx.lineTo(bx + 6 * dy + 2 * dx, by - 6 * dx + 2 * dy);
          ctx.stroke();
          ctx.restore();
        }
      }
      if (L >= 18) {
        ctx.save();
        ctx.font = `italic 700 14px ${p.fontUi}`;
        ctx.fillStyle = p.force;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = 'ltr';
        // beside the arrow, on the side away from the distance line
        ctx.fillText(name, x0 + (dx * L) / 2 + dy * 14, y0 + (dy * L) / 2 - dx * 14);
        ctx.restore();
      }
      return { x0, y0 };
    };
    const d = repel ? 1 : -1;
    drawForce(x1, y1, -d * ux, -d * uy, 'F₂₁');
    const a2 = drawForce(x2, y2, d * ux, d * uy, 'F₁₂');

    // the components of F₁₂: the same scale as the arrow (and the same cut), x and y of the figure
    if (s.comps && L >= 1) {
      const k = L / Math.hypot(on2[0], on2[1]);
      const ex = a2.x0 + on2[0] * k;
      const ey = a2.y0 - on2[1] * k;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = withAlpha(p.force, 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex, a2.y0);
      ctx.moveTo(ex, ey);
      ctx.lineTo(a2.x0, ey);
      ctx.stroke();
      ctx.restore();
      if (Math.abs(ex - a2.x0) >= 2) arrow(ctx, a2.x0, a2.y0, ex, a2.y0, { color: p.force, width: 1.8, head: 8, alpha: 0.75 });
      if (Math.abs(ey - a2.y0) >= 2) arrow(ctx, a2.x0, a2.y0, a2.x0, ey, { color: p.force, width: 1.8, head: 8, alpha: 0.75 });
      ctx.save();
      ctx.font = `italic 700 12px ${p.fontUi}`;
      ctx.fillStyle = p.force;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (Math.abs(ex - a2.x0) >= 16) ctx.fillText('Fₓ', (a2.x0 + ex) / 2, a2.y0 + (ey > a2.y0 ? -10 : 10));
      if (Math.abs(ey - a2.y0) >= 16) ctx.fillText('Fᵧ', a2.x0 + (ex > a2.x0 ? -16 : 16), (a2.y0 + ey) / 2);
      ctx.restore();
    }

    // the scale of the arrows, bottom left
    ctx.save();
    ctx.strokeStyle = p.ink2;
    ctx.fillStyle = p.ink2;
    ctx.lineWidth = 1.2;
    const sx = 12;
    const sy = sceneH - 8;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy + 4);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + pxPerN, sy);
    ctx.moveTo(sx + pxPerN, sy - 4);
    ctx.lineTo(sx + pxPerN, sy + 4);
    ctx.stroke();
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('= 1 N', sx + pxPerN + 6, sy);
    ctx.restore();

    // a rule between the stage and the graph
    ctx.save();
    ctx.strokeStyle = p.rule;
    ctx.beginPath();
    ctx.moveTo(0, sceneH + 2);
    ctx.lineTo(w, sceneH + 2);
    ctx.stroke();
    ctx.restore();

    // F–r graph: |F| for the current charges, the current point, and the point at 2r
    const box = insetBox({ x: 0, y: sceneH + 6, w, h: h - sceneH - 6 }, { l: 58, r: 16, t: 10, b: 46 });
    const yMax = niceCeil(Math.abs(forceN(s, R_MIN)) * 1.05);
    const plot = makePlot(
      box,
      { min: R_MIN, max: R_PLOT_MAX, label: 'המרחק r בסנטימטרים', ticks: [10, 20, 40, 60, 80, 100], format: (v) => String(v) },
      { min: 0, max: yMax, label: 'גודל הכוח F בניוטון' },
    );
    drawAxes(ctx, plot, p);
    ctx.save();
    ctx.font = `11px ${p.fontUi}`;
    ctx.fillStyle = p.ink3;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('הציר האנכי מתכוונן למטענים', box.x + box.w - 4, box.y + 4);
    ctx.restore();
    drawCurve(ctx, plot, (r) => Math.abs(forceN(s, r)), { color: p.force });
    const label = (text: string, xv: number, yv: number, color: string) => {
      ctx.save();
      ctx.font = `italic 700 13px ${p.fontUi}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.direction = 'ltr';
      ctx.fillText(text, Math.min(plot.px(xv) + 8, box.x + box.w - 24), plot.py(yv) - 7);
      ctx.restore();
    };
    if (s.ghost && 2 * s.r <= R_PLOT_MAX) {
      const f2 = Math.abs(forceN(s, 2 * s.r));
      drawMarker(ctx, plot, 2 * s.r, f2, p.ink3, { guides: true, radius: 4.5 });
      label('¼F', 2 * s.r, f2, p.ink2);
    }
    drawMarker(ctx, plot, s.r, Math.abs(F), p.force, { guides: true });
    label('F', s.r, Math.abs(F), p.force);
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: 1, worldHeight: 1 / ASPECT, animate: false });
  useEffect(invalidate, [s]);

  const describe = (st: State) => {
    const F = Math.abs(forceN(st));
    const { on2 } = forces(st);
    return `המטענים ${qText(st.q1)} ו-${qText(st.q2)} במרחק ${st.r} סנטימטרים, הקו ביניהם בזווית ${st.theta} מעלות. הכוח על כל אחד מהם ${sci(F)} ניוטון, ${forceN(st) > 0 ? 'דחייה' : 'משיכה'}. רכיבי הכוח על q₂: ${signed(on2[0])} ו-${signed(on2[1])} ניוטון.`;
  };

  const userSet = (next: State) => {
    setS(next);
    setLive(describe(next));
  };

  const onPointerDown = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!v) return;
    const g = geometry(v.w, v.h, s);
    for (const [x, y] of [
      [g.x1, g.y1],
      [g.x2, g.y2],
    ]) {
      if (Math.hypot(e.offsetX - x, e.offsetY - y) < R + 12) {
        dragging.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        return;
      }
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!v || !dragging.current) return;
    const g = geometry(v.w, v.h, s);
    // the distance of the pointer from the centre, along the line between the charges
    const along = Math.abs((e.offsetX - g.cx) * g.ux + (e.offsetY - g.cy) * g.uy);
    const r = clampR((2 * along) / g.pxPerCm);
    if (r !== s.r) setS((prev) => ({ ...prev, r }));
  };
  const onPointerUp = () => {
    if (dragging.current) setLive(describe(s));
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    userSet({ ...s, r: clampR(s.r + d * 5) });
  };

  const F = forceN(s);
  const { on1, on2 } = forces(s);
  const qIndex = (q: number) => Math.max(0, Q_STEPS.indexOf(q));
  const mag = Math.abs(F);

  return (
    <SimShell
      fig={props.id}
      label={`איור חי של חוק קולון. ${describe(s)} גררו מטען כדי לשנות את המרחק; במקלדת: חיצים.`}
      canvasRef={canvasRef}
      aspect={ASPECT}
      live={live}
      tasks={tasks}
      onReset={() => {
        const st = initial(props);
        base.current = st;
        fromStep.current = true;
        setS(st);
        setLive('האיור אופס.');
      }}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="ew-resize"
      readout={
        <>
          <span data-readout="f1">
            הכוח על <span class="q">q₁</span>: <b class="q">F₂₁ = {sci(mag)} N</b> ({directionHe(Math.atan2(on1[1], on1[0]))})
          </span>
          <span data-readout="f2">
            הכוח על <span class="q">q₂</span>: <b class="q">F₁₂ = {sci(mag)} N</b> ({directionHe(Math.atan2(on2[1], on2[0]))})
          </span>
          {s.comps && (
            <span data-readout="components">
              רכיבי <span class="q">F₁₂</span>:{' '}
              <bdi class="q" dir="ltr">
                Fₓ = {signed(on2[0])} N, Fᵧ = {signed(on2[1])} N
              </bdi>
            </span>
          )}
          <span data-readout="kind">{F > 0 ? 'המטענים דוחים זה את זה' : 'המטענים מושכים זה את זה'}</span>
        </>
      }
      controls={
        <>
          <Slider
            label="המטען q₁"
            min={0}
            max={Q_STEPS.length - 1}
            step={1}
            value={qIndex(s.q1)}
            format={(i) => qText(Q_STEPS[i])}
            onChange={(i) => userSet({ ...s, q1: Q_STEPS[i] })}
          />
          <Slider
            label="המטען q₂"
            min={0}
            max={Q_STEPS.length - 1}
            step={1}
            value={qIndex(s.q2)}
            format={(i) => qText(Q_STEPS[i])}
            onChange={(i) => userSet({ ...s, q2: Q_STEPS[i] })}
          />
          <div class="group" role="group" aria-label="סימן המטענים ורכיבים">
            <Toggle label="q₁ שלילי" on={s.q1 < 0} onChange={() => userSet({ ...s, q1: -s.q1 })} />
            <Toggle label="q₂ שלילי" on={s.q2 < 0} onChange={() => userSet({ ...s, q2: -s.q2 })} />
            <Toggle label="רכיבים" on={s.comps} onChange={() => userSet({ ...s, comps: !s.comps })} />
          </div>
          <Slider label="המרחק r" min={R_MIN} max={R_MAX} step={5} value={s.r} format={(v) => `${v} cm`} onChange={(r) => userSet({ ...s, r: clampR(r) })} />
          <Slider
            label="כיוון הקו θ"
            min={-THETA_MAX}
            max={THETA_MAX}
            step={5}
            value={s.theta}
            format={(v) => `${v}°`}
            onChange={(t) => userSet({ ...s, theta: clampTheta(t) })}
          />
        </>
      }
    />
  );
}
