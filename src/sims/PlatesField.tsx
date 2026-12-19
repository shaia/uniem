/**
 * Plates field: parallel charged planes seen edge-on (one, two or three, each with its own σ), an optional
 * uniform external field at any angle, a probe that slides across the planes, and a Gaussian pillbox that
 * straddles the plane nearest the probe. Ported from emlab's PlatesField (lesson 1.8); in uniem, lesson 2.4
 * (the jump of the field across a charged sheet, two plates in three regions), and later 5.5 (the capacitor).
 *
 * Model: every plane is infinite and perpendicular to x; plane i at xᵢ contributes sign(x − xᵢ)·σᵢ/(2ε₀) to E_x
 * (planesFieldX, src/physics/gauss.ts) and nothing to E_y. The external field is uniform, (E₀cos θ, E₀sin θ).
 * So E_y (the component parallel to the planes) is the same everywhere, and E_x (the normal component) is
 * constant in each region and jumps by σᵢ/ε₀ at plane i. The pillbox readout takes the normal component on
 * either side of the plane from the field itself, not from the formula, so the text can compare it with σ/ε₀.
 * World coordinates are metres, y up; the planes are drawn vertical, so "normal" is horizontal on screen.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { EPS0 } from '~/physics/constants';
import { planesFieldX } from '~/physics/gauss';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, toWorld, useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, paperGrid, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const uC = 1e-6;
const WORLD_W = 2;
const WORLD_H = 1.5;
const X_MAX = 0.95;
const PLATE_HALF = 0.62;
const PROBE_Y = -0.5;
const BOX_HALF = 0.12;
const BOX_TOP = -0.05;
const BOX_BOTTOM = -0.27;
/** field that draws an arrow 0.25 m long [N/C]; longer arrows are clamped at ARROW_MAX */
const E_REF = 4e5;
const ARROW_MAX = 0.3;
/** a probe this close to a plane [m] sits on it, where the field is not defined */
const ON_PLANE = 0.01;
const SIGMA_MIN = -4;
const SIGMA_MAX = 4;
const E0_MAX = 4e5;

export interface PlaneSpec {
  /** position of the plane along the normal [m] */
  x: number;
  /** surface charge density [μC/m²] */
  sigma: number;
}

export interface PlatesFieldProps {
  /** figure id: the step bus key and the prefix of task ids */
  id: string;
  /** the planes, left to right (1 to 3 fit the figure); default: one plane at 0 with σ = 2 μC/m² */
  planes?: PlaneSpec[];
  /** uniform external field: magnitude [N/C] and angle from the +x normal [degrees, counter-clockwise] */
  external?: { E: number; angle: number };
  /** show the sliders of the external field */
  externalControls?: boolean;
  pillbox?: boolean;
  /** probe position along the normal [m] */
  probe?: number;
  tasks?: string[];
}

interface State {
  xs: number[];
  sigmas: number[];
  E0: number;
  angle: number;
  pillbox: boolean;
  probe: number;
}

const TASK_LABEL: Record<string, string> = {
  'jump-sigma': 'הדליקו את קופסת גאוס ושנו את צפיפות המטען σ. איך הקפיצה של הרכיב הניצב תלויה בה?',
  'jump-external': 'עם קופסת גאוס דלוקה, שנו את השדה החיצוני, בגודל ובכיוון. מה קורה לקפיצה של הרכיב הניצב?',
  'cross-tilted': 'עם שדה חיצוני נטוי, העבירו את נקודת המדידה מצד אחד של הלוח לצד השני. איזה רכיב של השדה השתנה, ואיזה לא?',
  'outside-zero': 'בלוחות שווים ומנוגדים: הזיזו את נקודת המדידה אל מחוץ ללוחות. כמה השדה שם?',
  'outside-nonzero': 'שנו את אחת הצפיפויות, כך שהלוחות לא יהיו שווים ומנוגדים, ומדדו שוב מחוץ ללוחות.',
  'same-between': 'הפכו את שני הלוחות לחיוביים ושווים, ומדדו בין הלוחות.',
  'walk-across': 'העבירו את נקודת המדידה דרך כל האזורים, משמאל לימין. בכמה השדה קופץ בכל לוח?',
};

/** Default positions for n planes, spread across the figure. */
const defaultXs = (n: number): number[] => (n === 1 ? [0] : n === 2 ? [-0.3, 0.3] : Array.from({ length: n }, (_, i) => -0.5 + i / (n - 1)));

const fromProps = (p: PlatesFieldProps): State => {
  const planes = p.planes ?? [{ x: 0, sigma: 2 }];
  return {
    xs: planes.map((pl) => pl.x),
    sigmas: planes.map((pl) => pl.sigma),
    E0: p.external?.E ?? 0,
    angle: p.external?.angle ?? 0,
    pillbox: p.pillbox ?? false,
    probe: p.probe ?? 0.45,
  };
};

const physPlanes = (st: State) => st.xs.map((x, i) => ({ x, sigma: st.sigmas[i] * uC }));
const extX = (st: State) => st.E0 * Math.cos((st.angle * Math.PI) / 180);
const extY = (st: State) => (Math.abs(st.E0) < 1 ? 0 : st.E0 * Math.sin((st.angle * Math.PI) / 180));
const fieldX = (st: State, x: number) => planesFieldX(physPlanes(st), x) + extX(st);
const clean = (v: number) => (Math.abs(v) < 1 ? 0 : v);

/** Index of the plane nearest to x. */
const nearestPlane = (st: State, x: number) =>
  st.xs.reduce((best, px, i) => (Math.abs(px - x) < Math.abs(st.xs[best] - x) ? i : best), 0);

/** Which region x is in: 0 left of every plane, n right of every plane. */
const regionOf = (st: State, x: number) => st.xs.filter((px) => x > px).length;

const normalWords = (e: number) => {
  const v = clean(e);
  return v === 0 ? '0' : `${sci(Math.abs(v))} N/C ${v > 0 ? 'ימינה' : 'שמאלה'}`;
};
const tangentWords = (e: number) => {
  const v = clean(e);
  return v === 0 ? '0' : `${sci(Math.abs(v))} N/C ${v > 0 ? 'למעלה' : 'למטה'}`;
};
const sigmaText = (s: number) => `${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s)} μC/m²`;

/** A field component in the readout: the number LTR-isolated, the direction word after it. */
function Comp(p: { sym: string; v: number; dirs: [string, string] }) {
  const v = clean(p.v);
  return (
    <>
      <b class="q">
        {p.sym} = {sci(Math.abs(v))}
        {v === 0 ? '' : ' N/C'}
      </b>
      {v === 0 ? '' : ` ${v > 0 ? p.dirs[0] : p.dirs[1]}`}
    </>
  );
}

function regionLabels(n: number): string[] {
  if (n === 1) return ['משמאל ללוח', 'מימין ללוח'];
  if (n === 2) return ['משמאל ללוחות', 'בין הלוחות', 'מימין ללוחות'];
  return ['משמאל ללוחות', ...Array.from({ length: n - 1 }, (_, i) => `בין לוח ${i + 1} ללוח ${i + 2}`), 'מימין ללוחות'];
}

export default function PlatesField(props: PlatesFieldProps) {
  const [s, setS] = useState<State>(() => fromProps(props));
  const sRef = useRef(s);
  sRef.current = s;
  const [live, setLive] = useState('');
  const dragging = useRef(false);
  // what the learner did since the last text step: only their own controls tick tasks
  const sigmaTouched = useRef(false);
  const visited = useRef<Set<number>>(new Set());
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        sigmaTouched.current = false;
        visited.current = new Set();
        setS((prev) => {
          const next = { ...prev };
          if (Array.isArray(st.sigmas) && st.sigmas.every((v) => typeof v === 'number')) {
            next.sigmas = st.sigmas as number[];
            next.xs = Array.isArray(st.xs) && st.xs.length === next.sigmas.length ? (st.xs as number[]) : next.sigmas.length === prev.xs.length ? prev.xs : defaultXs(next.sigmas.length);
          }
          if (typeof st.E0 === 'number') next.E0 = st.E0;
          if (typeof st.angle === 'number') next.angle = st.angle;
          if (typeof st.pillbox === 'boolean') next.pillbox = st.pillbox;
          if (typeof st.probe === 'number') next.probe = st.probe;
          return next;
        });
      }),
    [props.id],
  );

  /** Apply a change the learner made, and tick the tasks it completes. */
  const commit = (next: State, kind: 'probe' | 'sigma' | 'external' | 'pillbox') => {
    const prev = sRef.current;
    setS(next);
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    if (kind === 'sigma') sigmaTouched.current = true;
    const n = next.xs.length;
    const anyCharge = next.sigmas.some((v) => v !== 0);
    if (has('jump-sigma') && kind === 'sigma' && next.pillbox && anyCharge) done('jump-sigma');
    if (has('jump-external') && kind === 'external' && next.pillbox && anyCharge) done('jump-external');
    if (has('cross-tilted') && kind === 'probe' && Math.abs(extY(next)) > 1) {
      const crossed = next.xs.some((px, i) => next.sigmas[i] !== 0 && Math.sign(prev.probe - px) !== Math.sign(next.probe - px));
      if (crossed) done('cross-tilted');
    }
    const outside = next.probe < Math.min(...next.xs) || next.probe > Math.max(...next.xs);
    if (n === 2) {
      const [a, b] = next.sigmas;
      if (has('outside-zero') && kind === 'probe' && a !== 0 && a + b === 0 && outside) done('outside-zero');
      if (has('outside-nonzero') && sigmaTouched.current && a !== 0 && b !== 0 && a + b !== 0 && outside) done('outside-nonzero');
      if (has('same-between') && sigmaTouched.current && a > 0 && a === b && !outside) done('same-between');
    }
    if (kind === 'probe') {
      visited.current.add(regionOf(next, next.probe));
      if (has('walk-across') && n >= 2 && visited.current.size === n + 1) done('walk-across');
    }
  };

  const planes = physPlanes(s);
  const n = s.xs.length;
  const Ey = extY(s);
  const onPlane = s.xs.findIndex((px) => Math.abs(px - s.probe) < ON_PLANE);
  const Eprobe = fieldX(s, s.probe);
  const order = s.xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
  // a sample point inside every region, left to right
  const regionSamples = Array.from({ length: n + 1 }, (_, k) => {
    const a = k === 0 ? -WORLD_W / 2 : order[k - 1].x;
    const b = k === n ? WORLD_W / 2 : order[k].x;
    return (a + b) / 2;
  });
  const labels = regionLabels(n);
  const boxAt = nearestPlane(s, s.probe);
  const boxX = s.xs[boxAt];
  const eRight = fieldX(s, boxX + BOX_HALF);
  const eLeft = fieldX(s, boxX - BOX_HALF);
  const jump = eRight - eLeft;
  const sigmaOverEps = (s.sigmas[boxAt] * uC) / EPS0;

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    paperGrid(ctx, view, p);
    const mPerE = 0.25 / E_REF;
    const vec = (cx: number, cy: number, ex: number, ey: number, opts: { width?: number; alpha?: number; color?: string } = {}) => {
      const mag = Math.hypot(ex, ey);
      if (mag < 1) return false;
      const L = Math.min(ARROW_MAX, mag * mPerE) * view.ppm;
      const ux = ex / mag;
      const uy = -ey / mag;
      arrow(ctx, cx - (ux * L) / 2, cy - (uy * L) / 2, cx + (ux * L) / 2, cy + (uy * L) / 2, {
        color: opts.color ?? p.efield,
        width: opts.width ?? 2.6,
        head: 10,
        alpha: opts.alpha,
      });
      return true;
    };

    // field arrows: a column or two in every region, at two heights
    for (let k = 0; k <= n; k++) {
      const a = k === 0 ? -WORLD_W / 2 : order[k - 1].x;
      const b = k === n ? WORLD_W / 2 : order[k].x;
      const cols = Math.max(1, Math.floor((b - a - 0.1) / 0.38));
      const ex = fieldX(s, regionSamples[k]);
      for (let c = 0; c < cols; c++) {
        const wx = a + ((c + 0.5) * (b - a)) / cols;
        for (const wy of [0.45, 0.15]) {
          const [cx, cy] = toScreen(view, wx, wy);
          const drawn = vec(cx, cy, ex, Ey);
          if (!drawn && wy === 0.45 && c === 0) {
            ctx.save();
            ctx.fillStyle = p.ink2;
            ctx.font = `600 14px ${p.fontUi}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('E = 0', toScreen(view, (a + b) / 2, 0)[0], cy + 14);
            ctx.restore();
          }
        }
      }
    }

    // the pillbox around the plane nearest the probe
    if (s.pillbox) {
      const [x0, y0] = toScreen(view, boxX - BOX_HALF, BOX_TOP);
      const [x1, y1] = toScreen(view, boxX + BOX_HALF, BOX_BOTTOM);
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = p.accent;
      ctx.fillStyle = withAlpha(p.accent, 0.1);
      ctx.beginPath();
      ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.fill();
      ctx.stroke();
      // the two caps face left and right: solid, and named
      ctx.setLineDash([]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y1);
      ctx.moveTo(x1, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.font = `12px ${p.fontUi}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.direction = 'rtl';
      ctx.fillText('מכסה', x0, y1 + 5);
      ctx.fillText('מכסה', x1, y1 + 5);
      ctx.textBaseline = 'bottom';
      ctx.fillText('דופן', (x0 + x1) / 2, y0 - 3);
      ctx.restore();
      // the normal component at each cap: what the flux through that cap counts
      const ym = (y0 + y1) / 2;
      vec(x1 + 0.5 * Math.min(ARROW_MAX, Math.abs(eRight) * mPerE) * view.ppm * Math.sign(eRight), ym, eRight, 0, { width: 2, alpha: 0.75 });
      vec(x0 + 0.5 * Math.min(ARROW_MAX, Math.abs(eLeft) * mPerE) * view.ppm * Math.sign(eLeft), ym, eLeft, 0, { width: 2, alpha: 0.75 });
    }

    // the planes
    s.xs.forEach((px, i) => {
      const sg = s.sigmas[i];
      const color = sg > 0 ? p.pos : sg < 0 ? p.neg : p.ink3;
      const [x, ytop] = toScreen(view, px, PLATE_HALF);
      const [, ybot] = toScreen(view, px, -PLATE_HALF);
      ctx.save();
      ctx.fillStyle = withAlpha(color, 0.35);
      ctx.fillRect(x - 5, ytop, 10, ybot - ytop);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x - 5, ytop, 10, ybot - ytop);
      ctx.fillStyle = p.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (sg !== 0) {
        ctx.font = `700 15px ${p.fontUi}`;
        const glyph = sg > 0 ? '+' : '−';
        // more glyphs for a denser plane: one per 0.32 m at 1 μC/m², one per 0.16 m from 2 μC/m²
        const step = Math.abs(sg) >= 2 ? 0.16 : 0.32;
        for (let y = PLATE_HALF - 0.08; y > -PLATE_HALF; y -= step) ctx.fillText(glyph, x - 14, toScreen(view, px, y)[1]);
      }
      ctx.font = `600 13px ${p.fontUi}`;
      ctx.textBaseline = 'bottom';
      ctx.fillText(n === 1 ? sigmaText(sg) : `${i + 1}: ${sigmaText(sg)}`, x, ytop - 4);
      ctx.restore();
    });

    // the probe and the field there
    const [px, py] = toScreen(view, s.probe, PROBE_Y);
    ctx.save();
    ctx.strokeStyle = p.ink;
    ctx.fillStyle = p.paper;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 4, py);
    ctx.lineTo(px + 4, py);
    ctx.moveTo(px, py - 4);
    ctx.lineTo(px, py + 4);
    ctx.stroke();
    ctx.restore();
    if (onPlane < 0) {
      const mag = Math.hypot(Eprobe, Ey);
      if (mag >= 1) {
        const L = Math.min(ARROW_MAX, mag * mPerE) * view.ppm;
        const ex = (Eprobe / mag) * L;
        const ey = (-Ey / mag) * L;
        if (Math.abs(Ey) >= 1 && Math.abs(clean(Eprobe)) > 0) {
          // the two components, faint, so the learner sees which one changes
          arrow(ctx, px, py, px + ex, py, { color: p.efield, width: 2, head: 8, alpha: 0.45 });
          arrow(ctx, px, py, px, py + ey, { color: p.efield, width: 2, head: 8, alpha: 0.45 });
        }
        arrow(ctx, px, py, px + ex, py + ey, { color: p.efield, width: 3.2, head: 12 });
      }
    }
  };

  const { canvasRef, invalidate, viewRef } = useFigureCanvas(draw, { worldWidth: WORLD_W, worldHeight: WORLD_H, animate: false });
  useEffect(invalidate, [s]);

  const clampX = (x: number) => Math.max(-X_MAX, Math.min(X_MAX, Math.round(x * 100) / 100));
  const describeProbe = (st: State) => {
    const k = st.xs.findIndex((px) => Math.abs(px - st.probe) < ON_PLANE);
    if (k >= 0) return `נקודת המדידה על לוח ${k + 1}: שם השדה קופץ.`;
    const ey = extY(st);
    const en = fieldX(st, st.probe);
    return `נקודת המדידה ב־${Math.round(st.probe * 100)} cm. רכיב ניצב ${normalWords(en)}${ey !== 0 ? `, רכיב מקביל ${tangentWords(ey)}` : ''}.`;
  };
  const moveProbe = (x: number) => {
    const next = { ...sRef.current, probe: clampX(x) };
    commit(next, 'probe');
    return next;
  };
  const onPointerDown = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!v) return;
    const [px, py] = toScreen(v, s.probe, PROBE_Y);
    if (Math.hypot(e.offsetX - px, e.offsetY - py) < 26) {
      dragging.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    const v = viewRef.current;
    if (!dragging.current || !v) return;
    moveProbe(toWorld(v, e.offsetX, e.offsetY)[0]);
  };
  const onPointerUp = () => {
    if (dragging.current) setLive(describeProbe(sRef.current));
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const d = e.key === 'ArrowRight' ? 1 : -1;
    setLive(describeProbe(moveProbe(sRef.current.probe + d * (e.shiftKey ? 0.1 : 0.02))));
  };
  const setSigma = (i: number, v: number) => commit({ ...sRef.current, sigmas: sRef.current.sigmas.map((x, k) => (k === i ? v : x)) }, 'sigma');

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: ${n === 1 ? 'משטח טעון אחד' : `${n} לוחות טעונים מקבילים`}, במבט מהצד. ${describeProbe(s)} גררו את נקודת המדידה; במקלדת: חיצים.`}
      canvasRef={canvasRef}
      aspect={WORLD_W / WORLD_H}
      live={live}
      tasks={tasks}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      cursor={dragging.current ? 'grabbing' : 'grab'}
      onReset={() => {
        sigmaTouched.current = false;
        visited.current = new Set();
        setS(fromProps(props));
        setLive('האיור אופס.');
      }}
      readout={
        <>
          <span>
            בנקודת המדידה:{' '}
            {onPlane >= 0 ? (
              <b>על הלוח, ושם השדה קופץ</b>
            ) : (
              <>
                <Comp sym="E⊥" v={Eprobe} dirs={['ימינה', 'שמאלה']} />
                {Ey !== 0 && (
                  <>
                    {' · '}
                    <Comp sym="E∥" v={Ey} dirs={['למעלה', 'למטה']} />
                  </>
                )}
              </>
            )}
          </span>
          {labels.map((lab, k) => (
            <span key={lab}>
              {lab}: <Comp sym="E⊥" v={fieldX(s, regionSamples[k])} dirs={['ימינה', 'שמאלה']} />
            </span>
          ))}
          {Ey !== 0 && (
            <span>
              הרכיב המקביל ללוחות, בכל מקום: <Comp sym="E∥" v={Ey} dirs={['למעלה', 'למטה']} />
            </span>
          )}
          {s.pillbox && (
            <span>
              קופסת גאוס סביב {n === 1 ? 'הלוח' : `לוח ${boxAt + 1}`}, הרכיב הניצב מימין פחות משמאל:{' '}
              <b class="q">ΔE⊥ = {sci(clean(jump))} N/C</b> · <b class="q">σ/ε₀ = {sci(clean(sigmaOverEps))} N/C</b>
            </span>
          )}
        </>
      }
      controls={
        <>
          <div class="group" role="group" aria-label="קופסת גאוס">
            <Toggle label="קופסת גאוס" on={s.pillbox} onChange={(v) => commit({ ...sRef.current, pillbox: v }, 'pillbox')} />
          </div>
          {s.sigmas.map((sg, i) => (
            <Slider
              key={i}
              label={n === 1 ? 'צפיפות המטען σ' : `צפיפות המטען של לוח ${i + 1}`}
              value={sg}
              min={SIGMA_MIN}
              max={SIGMA_MAX}
              step={0.5}
              format={sigmaText}
              onChange={(v) => setSigma(i, v)}
            />
          ))}
          {props.externalControls && (
            <>
              <Slider
                label="השדה החיצוני E₀"
                value={s.E0}
                min={0}
                max={E0_MAX}
                step={2.5e4}
                format={(v) => `${sci(v)} N/C`}
                onChange={(v) => commit({ ...sRef.current, E0: v }, 'external')}
              />
              <Slider
                label="כיוון השדה החיצוני, מהנורמל"
                value={s.angle}
                min={0}
                max={180}
                step={15}
                format={(v) => `${v}°`}
                onChange={(v) => commit({ ...sRef.current, angle: v }, 'external')}
              />
            </>
          )}
          <Slider
            label="נקודת המדידה"
            value={s.probe}
            min={-X_MAX}
            max={X_MAX}
            step={0.05}
            format={(v) => `${Math.round(v * 100)} cm`}
            onChange={(v) => moveProbe(v)}
          />
        </>
      }
    />
  );
}
