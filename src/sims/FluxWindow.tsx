/**
 * Flux window: a flat window in a uniform field, seen edge-on from the side. The learner tilts it, flips the
 * normal it was given, resizes it and changes the field, and sees how many field lines pass through, the window's
 * shadow on a plane perpendicular to the field, and the flux. Ported from emlab (lesson 1.7); in uniem, lesson 2.1.
 *
 * Scale: the window is L long in the plane of the drawing and 1 m deep into the page, so A = L · 1 m. Each drawn
 * line stands for a sheet of field lines carrying LINE_FLUX of flux per metre of depth: the lines are LINE_FLUX/E
 * apart, and the number of lines through the window is Φ/LINE_FLUX up to one line, because the count is an integer
 * and Φ is not. The readout's Φ comes from fluxFlat (src/physics/gauss.ts), never from the count.
 *
 * θ is the angle between the window's normal n̂ and the field. Flipping the normal adds 180° to θ: the same
 * window, the opposite sign.
 *
 * The field lines are drawn still: in electrostatics nothing flows, and the "E →" label gives the direction. The
 * shadow is drawn in the text colour (--ink), which contrasts with the paper in both themes.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { fluxFlat } from '~/physics/gauss';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, toWorld, useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, paperGrid, polyline, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, type TaskDef } from './core/SimShell';

const WORLD_W = 2;
const WORLD_H = 1.5;
/** flux carried by one drawn line, per metre of window depth [N·m²/C] */
const LINE_FLUX = 250;
const DEPTH = 1;
const TIP_PX = 16;

const TASK_LABEL: Record<string, string> = {
  'edge-on': 'הטו את החלון עד שהוא מקביל לשדה (θ = 90°). כמה קווים עוברים דרכו, ומה השטף?',
  reverse: 'הביאו את הזווית אל מעבר ל־90°, בהטיה או בהיפוך הנורמל. מה קרה לסימן של השטף?',
  'double-A': 'הגדילו את אורך החלון פי 2 כשהוא פונה אל השדה (θ קטנה מ־30°). מה קרה לשטף?',
};

export interface FluxWindowProps {
  /** figure id: the step bus key and the prefix of task ids */
  id: string;
  /** angle between the window's normal and the field, degrees */
  theta?: number;
  /** field [N/C] */
  E?: number;
  /** window length in the drawing [m] (its depth is 1 m) */
  length?: number;
  tasks?: string[];
}

interface State {
  /** signed angle of the normal from the field direction, radians, in (−π, π] */
  ang: number;
  E: number;
  L: number;
  /** the readout writes the formula only from the step that teaches it */
  formula: boolean;
}

const wrap = (a: number) => {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x <= -Math.PI) x += 2 * Math.PI;
  return x;
};

function initial(p: FluxWindowProps): State {
  return { ang: wrap(((p.theta ?? 0) * Math.PI) / 180), E: p.E ?? 2000, L: p.length ?? 0.5, formula: false };
}

const deg = (r: number) => Math.round((Math.abs(r) * 180) / Math.PI);
/** a signed number with a true minus sign */
const sg = (v: number) => (v < 0 ? '−' : '') + sci(Math.abs(v));

export default function FluxWindow(props: FluxWindowProps) {
  const [s, setS] = useState<State>(() => initial(props));
  const start = useRef<State>(initial(props));
  const dragging = useRef(false);
  // every state a text step produced: none may tick a task, only the student's own controls do (see FluxPatches)
  const stepStates = useRef(new WeakSet<State>());
  const mounted = useRef(false);
  const [live, setLive] = useState('');
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        setS((prev) => {
          const next = { ...prev };
          if (typeof st.formula === 'boolean') next.formula = st.formula;
          if (typeof st.theta === 'number') next.ang = wrap((st.theta * Math.PI) / 180);
          if (typeof st.E === 'number') next.E = st.E;
          if (typeof st.length === 'number') next.L = st.length;
          stepStates.current.add(next);
          return next;
        });
      }),
    [props.id],
  );

  const A = s.L * DEPTH;
  const rawFlux = fluxFlat(s.E, A, s.ang);
  // cos(90°) is 6·10⁻¹⁷ in floating point: show the zero it stands for
  const flux = Math.abs(rawFlux) < 1e-9 * s.E * A ? 0 : rawFlux;

  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    if (first || stepStates.current.has(s)) return;
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    const d = deg(s.ang);
    if (has('edge-on') && d >= 85 && d <= 95) done('edge-on');
    if (has('reverse') && d > 90) done('reverse');
    if (has('double-A') && s.L >= 2 * start.current.L - 1e-9 && d < 30) done('double-A');
  }, [s, props.id, props.tasks]);

  const lineGap = LINE_FLUX / s.E / DEPTH;
  const halfSpan = (s.L / 2) * Math.abs(Math.cos(s.ang));
  /** lines are at y = (k + ½)·gap; those inside the window's extent across the field pass through it */
  const through = (y: number) => Math.abs(y) < halfSpan;
  const visibleLine = (y: number) => Math.abs(y) <= WORLD_H / 2 - 0.04;

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    paperGrid(ctx, view, p);
    const xmin = -WORLD_W / 2 + 0.04;
    const xmax = WORLD_W / 2 - 0.04;
    const kmax = Math.ceil(WORLD_H / 2 / lineGap);
    for (let k = -kmax; k <= kmax; k++) {
      const y = (k + 0.5) * lineGap;
      if (!visibleLine(y)) continue;
      const hitWin = through(y);
      const a = toScreen(view, xmin, y);
      const b = toScreen(view, xmax, y);
      polyline(ctx, [a, b], p.efield, hitWin ? 2.4 : 1.2, {
        alpha: hitWin ? 1 : 0.5,
        glow: hitWin ? p.efieldGlow : undefined,
        dash: [9, 11],
      });
    }

    // the window: a thick bar seen edge-on, with its normal
    const nx = Math.cos(s.ang);
    const ny = Math.sin(s.ang);
    const tx = -ny;
    const ty = nx;
    const [x1, y1] = toScreen(view, (tx * s.L) / 2, (ty * s.L) / 2);
    const [x2, y2] = toScreen(view, (-tx * s.L) / 2, (-ty * s.L) / 2);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = withAlpha(p.accent, 0.25);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // the window's shadow on a plane perpendicular to the field: its length is L·|cosθ|
    const bx = toScreen(view, WORLD_W / 2 - 0.12, 0)[0];
    const sTop = toScreen(view, 0, halfSpan)[1];
    const sBot = toScreen(view, 0, -halfSpan)[1];
    const yTop = Math.max(y1, y2) === y1 ? y2 : y1;
    const yBot = yTop === y1 ? y2 : y1;
    const xTop = yTop === y1 ? x1 : x2;
    const xBot = yTop === y1 ? x2 : x1;
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(xTop, yTop);
    ctx.lineTo(bx, sTop);
    ctx.moveTo(xBot, yBot);
    ctx.lineTo(bx, sBot);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, sTop);
    ctx.lineTo(bx, sBot);
    ctx.stroke();
    ctx.fillStyle = p.ink2;
    ctx.font = `12px ${p.fontUi}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.direction = 'rtl';
    ctx.fillText('הצל', bx, Math.min(sTop, sBot) - 8);
    ctx.restore();

    const [cx, cy] = toScreen(view, 0, 0);
    const normalLen = 0.32 * view.ppm;
    arrow(ctx, cx, cy, cx + nx * normalLen, cy - ny * normalLen, { color: p.ink, width: 2.2, head: 11 });
    ctx.save();
    ctx.font = `italic 600 14px ${p.fontUi}`;
    ctx.fillStyle = p.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    ctx.fillText('n', cx + nx * (normalLen + 14), cy - ny * (normalLen + 14));
    // the angle arc from the field direction (+x) to the normal
    if (Math.abs(s.ang) > 0.05) {
      ctx.strokeStyle = p.ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.14 * view.ppm, 0, -s.ang, s.ang > 0);
      ctx.stroke();
      const midA = s.ang / 2;
      ctx.fillStyle = p.ink2;
      ctx.fillText('θ', cx + Math.cos(midA) * 0.22 * view.ppm, cy - Math.sin(midA) * 0.22 * view.ppm);
    }
    ctx.fillStyle = p.efield;
    ctx.font = `italic 600 15px ${p.fontUi}`;
    ctx.textAlign = 'left';
    const [lx, ly] = toScreen(view, xmin + 0.02, WORLD_H / 2 - 0.12);
    ctx.fillText('E →', lx, ly);
    ctx.restore();
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: WORLD_W, worldHeight: WORLD_H, animate: false });
  useEffect(invalidate, [s]);

  const tip = () => {
    const v = viewRef.current;
    if (!v) return null;
    const [cx, cy] = toScreen(v, 0, 0);
    const len = 0.32 * v.ppm;
    return [cx + Math.cos(s.ang) * len, cy - Math.sin(s.ang) * len] as const;
  };

  const say = (st: State) => {
    const f = fluxFlat(st.E, st.L * DEPTH, st.ang);
    return `הזווית בין הנורמל לשדה ${deg(st.ang)} מעלות. השטף ${sg(Math.abs(f) < 1e-9 * st.E * st.L ? 0 : f)} ניוטון מטר רבוע לקולון.`;
  };

  const onPointerDown = (e: PointerEvent) => {
    const t = tip();
    if (!t) return;
    if (Math.hypot(e.offsetX - t[0], e.offsetY - t[1]) < TIP_PX + 8) {
      dragging.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!dragging.current || !v) return;
    const [wx, wy] = toWorld(v, e.offsetX, e.offsetY);
    setS((prev) => ({ ...prev, ang: wrap(Math.round((Math.atan2(wy, wx) * 180) / Math.PI / 5) * ((5 * Math.PI) / 180)) }));
  };
  const onPointerUp = () => {
    if (dragging.current) setLive(say(s));
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key;
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
    e.preventDefault();
    const sgn = k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 1;
    const step = ((e.shiftKey ? 15 : 5) * Math.PI) / 180;
    setS((prev) => {
      const next = { ...prev, ang: wrap(prev.ang + sgn * step) };
      setLive(say(next));
      return next;
    });
  };

  const flip = () => {
    const next = { ...s, ang: wrap(s.ang + Math.PI) };
    setS(next);
    setLive(`הנורמל התהפך. ${say(next)}`);
  };
  const reset = () => {
    setS(initial(props));
    setLive('האיור אופס.');
  };
  let nThrough = 0;
  {
    const kmax = Math.ceil(WORLD_H / 2 / lineGap);
    for (let k = -kmax; k <= kmax; k++) {
      const y = (k + 0.5) * lineGap;
      if (visibleLine(y) && through(y)) nThrough++;
    }
  }
  const negative = flux < 0;

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: חלון שטוח בשדה אחיד, במבט מהצד. שטח ${sci(A)} מטר רבוע, שדה ${sci(s.E)} ניוטון לקולון. ${say(s)} גררו את חץ הנורמל בעכבר או במגע; במקלדת: חיצים מסובבים.`}
      canvasRef={canvasRef}
      aspect={WORLD_W / WORLD_H}
      live={live}
      tasks={tasks}
      onReset={reset}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor="default"
      readout={
        <>
          <span>
            אורך <b class="q">L = {sci(s.L)} m</b>, עומק <b class="q">1 m</b>: שטח <b class="q">A = {sci(A)} m²</b>
          </span>
          <span>
            זווית בין הנורמל לשדה: <b class="q">θ = {deg(s.ang)}°</b>
          </span>
          <span>
            קווים שעוברים: <b class="q">{negative ? '−' : ''}{nThrough}</b> (כל קו {LINE_FLUX} N·m²/C; ספירה עד קו אחד)
          </span>
          <span>
            שטף: <b class="q">Φ = {s.formula ? 'E·A·cosθ = ' : ''}{sg(flux)} N·m²/C</b>
          </span>
        </>
      }
      controls={
        <>
          <Slider
            label="זווית θ"
            value={deg(s.ang)}
            min={0}
            max={180}
            step={5}
            format={(v) => `${v}°`}
            onChange={(v) => setS({ ...s, ang: ((s.ang < 0 ? -v : v) * Math.PI) / 180 })}
          />
          <Slider label="שדה E" value={s.E} min={1000} max={4000} step={500} format={(v) => `${sci(v)} N/C`} onChange={(v) => setS({ ...s, E: v })} />
          <Slider
            label="אורך החלון L"
            value={s.L}
            min={0.2}
            max={1}
            step={0.1}
            format={(v) => `${sci(Math.round(v * 10) / 10)} m`}
            onChange={(v) => setS({ ...s, L: Math.round(v * 10) / 10 })}
          />
          <div class="group" role="group" aria-label="הנורמל">
            <button type="button" class="toggle" onClick={flip}>
              הפכו את הנורמל
            </button>
          </div>
        </>
      }
    />
  );
}
