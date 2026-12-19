/**
 * Shell field: a thin, uniformly charged, insulating spherical shell, a concentric Gaussian sphere the
 * learner resizes, and the field read off Gauss's law by symmetry. Cross-section on the left, the graph
 * of |E| against r on the right. Ported from emlab (lesson 1.8); in uniem, lesson 2.3.
 *
 * Every number comes from src/physics: shellEnclosed (gauss.ts) for the charge inside the Gaussian sphere
 * and shellField (electrostatics.ts) for the field on it. Nothing is integrated: by symmetry the field on
 * the Gaussian sphere is radial and the same everywhere on it, so E · 4πr² = q_enclosed/ε₀.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { EPS0 } from '~/physics/constants';
import { shellField } from '~/physics/electrostatics';
import { shellEnclosed } from '~/physics/gauss';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { sci } from './core/format';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, type TaskDef } from './core/SimShell';

const uC = 1e-6;
/** shell radius [m] */
const R = 0.4;
const R_MIN = 0.1;
const R_MAX = 1.0;
const N_ARROWS = 12;

const TASK_LABEL: Record<string, string> = {
  'inside-zero': 'כווצו את כדור הגאוס עד שהוא כולו בתוך הקליפה. מה השדה שם?',
  'quarter-field': 'מצאו את הרדיוס שבו השדה חלש פי 4 מהשדה ממש מחוץ לקליפה.',
  'negative-shell': 'הפכו את מטען הקליפה לשלילי, והגדילו את כדור הגאוס אל מחוץ לקליפה. לאן מצביעים החצים?',
};

export interface ShellFieldProps {
  id: string;
  /** shell charge [μC] */
  Q?: number;
  /** Gaussian sphere radius [m] */
  r?: number;
  tasks?: string[];
}

interface State {
  Q: number;
  r: number;
}

const signed = (q: number) => `${q > 0 ? '+' : q < 0 ? '−' : ''}${sci(Math.abs(q))} μC`;
const clampR = (r: number) => Math.round(Math.max(R_MIN, Math.min(R_MAX, r)) * 100) / 100;
const clampQ = (q: number) => Math.round(Math.max(-4, Math.min(4, q)));

export default function ShellField(props: ShellFieldProps) {
  const init = (): State => ({ Q: clampQ(props.Q ?? 2), r: clampR(props.r ?? 0.7) });
  const [s, setS] = useState<State>(init);
  const [live, setLive] = useState('');
  const dragging = useRef(false);
  // every state a text step produced: none may tick a task, only the student's own controls do (see GaussRadial)
  const stepStates = useRef(new WeakSet<State>());
  const prev = useRef<State | null>(null);
  // the inside of the graph stays hidden until someone (or a step) takes the Gaussian sphere inside the shell
  const [reveal, setReveal] = useState(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((p) => {
          const next: State = {
            Q: typeof st.Q === 'number' ? clampQ(st.Q) : p.Q,
            r: typeof st.r === 'number' ? clampR(st.r) : p.r,
          };
          stepStates.current.add(next);
          return next;
        });
      }),
    [props.id],
  );

  const Q = s.Q * uC;
  const qIn = shellEnclosed(Q, R, s.r);
  const E = shellField(Q, R, s.r);
  const Esurface = shellField(Q, R, R);

  useEffect(() => {
    if (s.r < R) setReveal(true);
    const before = prev.current;
    prev.current = s;
    if (!before || stepStates.current.has(s)) return;
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    if (has('inside-zero') && s.r <= R - 0.04) done('inside-zero');
    if (has('quarter-field') && s.Q !== 0 && Math.abs(s.r - 2 * R) <= 0.02) done('quarter-field');
    if (has('negative-shell') && s.Q < 0 && s.r >= R + 0.1) done('negative-shell');
  }, [s, props.id, props.tasks]);

  /** geometry shared by drawing and hit-testing: cross-section on the left, graph on the right */
  const layout = (w: number, h: number) => {
    const gw = w * 0.52;
    return { cx: w * 0.26, cy: h * 0.5, rmax: Math.min(w * 0.235, h * 0.44), graph: insetBox({ x: gw, y: 0, w: w - gw, h }, { l: 52, r: 12, t: 14, b: 44 }) };
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const { w, h } = view;
    const { cx, cy, rmax, graph } = layout(w, h);
    const k = rmax / R_MAX;
    ctx.save();
    // the shell: a ring in the colour of its sign, with sign glyphs, so the sign is never colour alone
    ctx.lineWidth = 6;
    ctx.strokeStyle = s.Q >= 0 ? p.pos : p.neg;
    ctx.globalAlpha = s.Q === 0 ? 0.3 : 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, R * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (s.Q !== 0) {
      ctx.fillStyle = p.ink;
      ctx.font = `700 ${Math.max(11, Math.round(R * k * 0.3))}px ${p.fontUi}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        const a = (2 * Math.PI * i) / 8;
        const rr = R * k + 13;
        ctx.fillText(s.Q > 0 ? '+' : '−', cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
    }

    // the Gaussian sphere
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = p.accent;
    ctx.fillStyle = withAlpha(p.accent, 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, s.r * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // the field on the Gaussian sphere: the same length everywhere on it, by symmetry
    if (E !== 0) {
      const maxLen = rmax * 0.3;
      const len = Math.max(6, Math.min(maxLen, (Math.abs(E) / Math.abs(Esurface)) * maxLen));
      for (let i = 0; i < N_ARROWS; i++) {
        const a = (2 * Math.PI * (i + 0.5)) / N_ARROWS;
        const ux = Math.cos(a);
        const uy = -Math.sin(a);
        const bx = cx + ux * s.r * k;
        const by = cy + uy * s.r * k;
        if (E > 0) arrow(ctx, bx, by, bx + ux * len, by + uy * len, { color: p.efield, width: 2.4, head: 9 });
        else arrow(ctx, bx + ux * len, by + uy * len, bx, by, { color: p.efield, width: 2.4, head: 9 });
      }
    } else {
      ctx.fillStyle = p.ink;
      ctx.font = `600 15px ${p.fontUi}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('E = 0', cx, cy);
    }
    // grab handle on the surface
    ctx.fillStyle = p.paper;
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + s.r * k, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // graph of |E| against r; the scale is the largest field, the one just outside a shell of 4 μC
    const eTop = shellField(4 * uC, R, R) * 1.1;
    const plot = makePlot(graph, { min: 0, max: R_MAX, label: 'r (m)', ticks: [0, 0.2, 0.4, 0.6, 0.8, 1], format: (v) => String(v) }, { min: 0, max: eTop, label: '|E| (N/C)' });
    drawAxes(ctx, plot, p);
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plot.px(R), plot.box.y);
    ctx.lineTo(plot.px(R), plot.box.y + plot.box.h);
    ctx.stroke();
    ctx.restore();
    // outside: drawn from R on; inside: drawn only once revealed
    drawCurve(ctx, { ...plot, x: { ...plot.x, min: R } }, (r) => Math.abs(shellField(Q, R, r)), { color: p.efield, width: 2.6, samples: 120 });
    if (reveal || s.Q === 0) {
      drawCurve(ctx, { ...plot, x: { ...plot.x, max: R - 1e-9 } }, () => 0, { color: p.efield, width: 2.6, samples: 2 });
    } else {
      ctx.save();
      ctx.fillStyle = p.ink3;
      ctx.font = `600 22px ${p.fontUi}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', plot.px(R / 2), plot.py(eTop * 0.3));
      ctx.restore();
    }
    drawMarker(ctx, plot, s.r, Math.abs(E), p.accent, { guides: true });
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: 3, worldHeight: 2, animate: false });
  useEffect(invalidate, [s, reveal]);

  const describe = (st: State) => {
    const q = shellEnclosed(st.Q * uC, R, st.r);
    const e = shellField(st.Q * uC, R, st.r);
    return `כדור גאוס ברדיוס ${sci(st.r)} מטר, ${st.r < R ? 'בתוך הקליפה' : 'מחוץ לקליפה'}. המטען בתוכו ${signed(q / uC)}. השדה עליו ${sci(Math.abs(e))} ניוטון לקולון${e > 0 ? ', החוצה' : e < 0 ? ', פנימה' : ''}.`;
  };

  const rFromPointer = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!v) return null;
    const { cx, cy, rmax } = layout(v.w, v.h);
    return Math.hypot(e.offsetX - cx, e.offsetY - cy) / (rmax / R_MAX);
  };
  const onPointerDown = (e: PointerEvent) => {
    const v = viewRef.current;
    const r = rFromPointer(e);
    if (!v || r === null || e.offsetX > v.w * 0.52) return;
    const { rmax } = layout(v.w, v.h);
    // grab anywhere near the dashed circle
    if (Math.abs(r - s.r) * (rmax / R_MAX) < 16) {
      dragging.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const r = rFromPointer(e);
    if (r !== null) setS((p) => ({ ...p, r: clampR(r) }));
  };
  const onPointerUp = () => {
    if (dragging.current) setLive(describe(s));
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
    setS((p) => {
      const next = { ...p, r: clampR(p.r + d * (e.shiftKey ? 0.1 : 0.01)) };
      setLive(describe(next));
      return next;
    });
  };

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: קליפה כדורית ברדיוס ${R} מטר עם מטען ${signed(s.Q)}, וכדור גאוס. ${describe(s)} מימין גרף גודל השדה כפונקציה של המרחק. גררו את המעגל המקווקו; במקלדת: חיצים משנים את הרדיוס.`}
      canvasRef={canvasRef}
      aspect={3 / 2}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onReset={() => {
        setS(init());
        setLive('האיור אופס.');
      }}
      readout={
        <>
          <span>
            מטען בתוך כדור הגאוס: <b class="q">Q<sub>in</sub> = {signed(qIn / uC)}</b>
          </span>
          <span>
            שטף: <b class="q">E·4πr² = {sci(E * 4 * Math.PI * s.r * s.r)}</b> · <b class="q">Q<sub>in</sub>/ε₀ = {sci(qIn / EPS0)} N·m²/C</b>
          </span>
          <span>
            שדה על כדור הגאוס: <b class="q">|E| = {sci(Math.abs(E))} N/C</b> {E === 0 ? '' : E > 0 ? '(החוצה)' : '(פנימה)'}
          </span>
        </>
      }
      controls={
        <>
          <Slider label="רדיוס כדור הגאוס, r" value={s.r} min={R_MIN} max={R_MAX} step={0.01} format={(v) => `${sci(v)} m`} onChange={(v) => setS({ ...s, r: clampR(v) })} />
          <Slider label="מטען הקליפה, Q" value={s.Q} min={-4} max={4} step={1} format={(v) => signed(v)} onChange={(v) => setS({ ...s, Q: clampQ(v) })} />
        </>
      }
    />
  );
}
