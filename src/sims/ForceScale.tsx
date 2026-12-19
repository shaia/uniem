/**
 * Figure 0.1א: the electric force and gravity between the same two bodies, on log–log axes from a nucleus
 * (10⁻¹⁵ m) to ten thousand light-years (10²⁰ m). Both laws fall as 1/r², so on these axes both are straight
 * lines of slope −2, and the vertical gap between them, log(F_e/F_g), is the same at every distance.
 *
 * Pairs: two protons, an electron and a proton, two electrons, and the Earth and the Moon, each carrying a
 * fraction f more electrons than protons (src/physics/forcescale.ts). For the Earth and the Moon the region where
 * the two bodies would overlap (r below 10⁷ m) is greyed out.
 *
 * Text steps drive it with `set={{ pair, logR, logF }}` (log₁₀ of r in metres and of f). A task ticks only on the
 * learner's own input, never on a state a step set.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { M_EARTH, M_MOON, R_EARTH, R_MOON } from '~/physics/constants';
import { D_EARTH_MOON, excessCharge, forcesAt, LIGHT_YEAR, pairRatio, type PairName } from '~/physics/forcescale';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { sci, superscript } from './core/format';
import { drawAxes, drawCurve, drawMarker, insetBox, makePlot } from './core/plot';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export interface ForceScaleProps {
  id: string;
  pair?: PairName;
  /** log₁₀ of the distance in metres */
  logR?: number;
  /** log₁₀ of the excess fraction f (Earth and Moon only) */
  logF?: number;
  tasks?: string[];
}

const X_MIN = -15;
const X_MAX = 20;
/** below this log r the Earth and the Moon would overlap (R_E + R_M = 8.1·10⁶ m) */
const BODIES_MIN = 7;
const F_MIN = -22;
const F_MAX = -10;

const PAIR_LABEL: Record<PairName, string> = {
  pp: 'שני פרוטונים',
  ep: 'אלקטרון ופרוטון',
  ee: 'שני אלקטרונים',
  bodies: 'כדור הארץ והירח',
};

const Y_RANGE: Record<'particles' | 'bodies', [number, number, number]> = {
  particles: [-115, 5, 20],
  bodies: [-15, 40, 10],
};

const LANDMARKS: { x: number; label: string }[] = [
  { x: -15, label: 'גרעין' },
  { x: -10, label: 'אטום' },
  { x: 0, label: 'מטר' },
  { x: Math.log10(R_EARTH), label: 'כדור הארץ' },
  { x: Math.log10(D_EARTH_MOON), label: 'הירח' },
  { x: Math.log10(LIGHT_YEAR), label: 'שנת אור' },
];

const TASK_LABEL: Record<string, string> = {
  sweep: 'הזיזו את המרחק בעצמכם על פני 20 סדרי גודל לפחות, ועקבו אחרי היחס F_e/F_g.',
  pairs: 'עברו בעצמכם על שלושת זוגות החלקיקים. באיזה זוג היחס הגדול ביותר, ולמה?',
  balance: 'בכדור הארץ ובירח: מצאו את עודף האלקטרונים f שבו הדחייה החשמלית שווה למשיכת הכבידה, בטווח של פי 2.',
};

const pow10 = (x: number) => 10 ** x;
const clampR = (pair: PairName, x: number) => Math.min(X_MAX, Math.max(pair === 'bodies' ? BODIES_MIN : X_MIN, x));
const decade = (v: number) => `10${superscript(Math.round(v))}`;

export default function ForceScale(props: ForceScaleProps) {
  const [pair, setPair] = useState<PairName>(props.pair ?? 'pp');
  const [logR, setLogR] = useState(clampR(props.pair ?? 'pp', props.logR ?? -15));
  const [logF, setLogF] = useState(props.logF ?? -15);
  const [live, setLive] = useState('');
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const has = (t: string) => props.tasks?.includes(t) ?? false;

  /** the learner's own inputs: the span of distances visited, the pairs chosen */
  const span = useRef<[number, number] | null>(null);
  const seen = useRef(new Set<PairName>([props.pair ?? 'pp']));
  /** the pair now shown, for the step callback (subscribed once: a new subscription replays the last step) */
  const pairRef = useRef<PairName>(pair);
  pairRef.current = pair;

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        const nextPair = st.pair === 'pp' || st.pair === 'ep' || st.pair === 'ee' || st.pair === 'bodies' ? (st.pair as PairName) : null;
        const p = nextPair ?? pairRef.current;
        if (nextPair) setPair(nextPair);
        if (typeof st.logR === 'number') setLogR(clampR(p, st.logR));
        else if (nextPair) setLogR((x) => clampR(p, x));
        if (typeof st.logF === 'number') setLogF(Math.min(F_MAX, Math.max(F_MIN, st.logF)));
      }),
    [props.id],
  );

  const r = pow10(logR);
  const f = pow10(logF);
  const { fe, fg } = forcesAt(pair, r, f);
  const ratio = pairRatio(pair, f);
  const bodies = pair === 'bodies';

  const chooseR = (x: number) => {
    const v = clampR(pair, x);
    setLogR(v);
    const s = span.current;
    span.current = s ? [Math.min(s[0], v), Math.max(s[1], v)] : [v, v];
    if (has('sweep') && span.current[1] - span.current[0] >= 20) markTask(`${props.id}:sweep`);
    setLive(`r = ${sci(pow10(v))} m. היחס F_e/F_g = ${sci(pairRatio(pair, f))}.`);
  };
  const choosePair = (p: PairName) => {
    setPair(p);
    setLogR((x) => clampR(p, x));
    seen.current.add(p);
    if (has('pairs') && (['pp', 'ep', 'ee'] as PairName[]).every((k) => seen.current.has(k))) markTask(`${props.id}:pairs`);
    setLive(`${PAIR_LABEL[p]}. היחס F_e/F_g = ${sci(pairRatio(p, f))}.`);
  };
  const chooseF = (x: number) => {
    setLogF(x);
    const q = pairRatio('bodies', pow10(x));
    if (has('balance') && Math.abs(Math.log10(q)) <= Math.log10(2)) markTask(`${props.id}:balance`);
    setLive(`f = ${sci(pow10(x))}. היחס F_e/F_g = ${sci(q)}.`);
  };

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    const [yMin, yMax, yStep] = Y_RANGE[bodies ? 'bodies' : 'particles'];
    const yTicks: number[] = [];
    for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(v);
    const xTicks = [-15, -10, -5, 0, 5, 10, 15, 20];
    const box = insetBox({ x: 0, y: 0, w: view.w, h: view.h }, { l: 60, r: 14, t: 40, b: 44 });
    const plot = makePlot(
      box,
      { min: X_MIN, max: X_MAX, ticks: xTicks, format: decade, label: 'המרחק r, במטרים' },
      { min: yMin, max: yMax, ticks: yTicks, format: decade, label: 'גודל הכוח, בניוטונים' },
    );
    drawAxes(ctx, plot, p);

    if (bodies) {
      ctx.save();
      ctx.fillStyle = withAlpha(p.ink, 0.08);
      // centres closer than the sum of the radii (8.1·10⁶ m): the bodies would overlap
      const x1 = plot.px(Math.log10(R_EARTH + R_MOON));
      ctx.fillRect(box.x, box.y, x1 - box.x, box.h);
      ctx.fillStyle = p.ink2;
      ctx.font = `12px ${p.fontUi}`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillText('הגופים חופפים', (box.x + x1) / 2, box.y + box.h / 2);
      ctx.restore();
    }

    // landmarks along the top edge, alternating rows so neighbours never overlap
    ctx.save();
    ctx.font = `11px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    LANDMARKS.forEach((m, i) => {
      const sx = plot.px(m.x);
      ctx.strokeStyle = withAlpha(p.ink2, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, box.y);
      ctx.lineTo(sx, box.y + 6);
      ctx.stroke();
      ctx.fillStyle = p.ink2;
      ctx.fillText(m.label, sx, box.y - (i % 2 === 0 ? 8 : 22));
    });
    ctx.restore();

    // log F as a function of log r: both lines have slope −2
    const at1 = forcesAt(pair, 1, f);
    const le = (x: number) => Math.log10(at1.fe) - 2 * x;
    const lg = (x: number) => Math.log10(at1.fg) - 2 * x;
    drawCurve(ctx, plot, le, { color: p.efield, width: 2.6 });
    drawCurve(ctx, plot, lg, { color: p.ink2, width: 2.2, dash: [7, 5] });

    // line names, at the right end where both lines are inside the box
    ctx.save();
    ctx.font = `600 12px ${p.fontUi}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const xl = X_MAX - 6;
    const ye = Math.min(yMax, Math.max(yMin, le(xl)));
    const yg = Math.min(yMax, Math.max(yMin, lg(xl)));
    ctx.fillStyle = p.efield;
    ctx.fillText('כוח חשמלי', plot.px(xl) + 34, plot.py(ye) - 10);
    ctx.fillStyle = p.ink2;
    ctx.fillText('כבידה', plot.px(xl) + 34, plot.py(yg) + 18);
    ctx.restore();

    // the current distance: a dot on each line and the gap between them
    const ye0 = Math.log10(fe);
    const yg0 = Math.log10(fg);
    const inside = (y: number) => y >= yMin && y <= yMax;
    if (inside(ye0)) drawMarker(ctx, plot, logR, ye0, p.efield, { radius: 5 });
    if (inside(yg0)) drawMarker(ctx, plot, logR, yg0, p.ink2, { radius: 5 });
    const top = plot.py(Math.min(yMax, Math.max(ye0, yg0)));
    const bot = plot.py(Math.max(yMin, Math.min(ye0, yg0)));
    if (bot - top > 24) {
      const sx = plot.px(logR) + 12;
      arrow(ctx, sx, bot - 6, sx, top + 6, { color: p.ink, width: 1.6, head: 7 });
      arrow(ctx, sx, top + 6, sx, bot - 6, { color: p.ink, width: 1.6, head: 7 });
      ctx.save();
      ctx.font = `600 13px ${p.fontUi}`;
      ctx.direction = 'ltr';
      ctx.fillStyle = p.ink;
      const right = sx + 120 < box.x + box.w;
      ctx.textAlign = right ? 'left' : 'right';
      const tx = right ? sx + 8 : sx - 20;
      ctx.fillText(`× ${sci(ratio >= 1 ? ratio : 1 / ratio)}`, tx, (top + bot) / 2 + 4);
      ctx.restore();
    }
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: 1.35, worldHeight: 1, animate: false });
  useEffect(invalidate, [pair, logR, logF]);

  const winner = fe > fg ? 'הכוח החשמלי חזק יותר' : fe < fg ? 'הכבידה חזקה יותר' : 'הכוחות שווים';

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: גודל הכוח החשמלי ושל הכבידה כפונקציה של המרחק, בצירים לוגריתמיים. ${PAIR_LABEL[pair]}, במרחק ${sci(r)} m. הכוח החשמלי ${sci(fe)} N, הכבידה ${sci(fg)} N, היחס ${sci(ratio)}. ${winner}.`}
      canvasRef={canvasRef}
      aspect={1.35}
      live={live}
      tasks={tasks}
      onReset={() => {
        const p0 = props.pair ?? 'pp';
        setPair(p0);
        setLogR(clampR(p0, props.logR ?? -15));
        setLogF(props.logF ?? -15);
        setLive('האיור אופס.');
      }}
      readout={
        <>
          <span>
            <b class="q">r = {sci(r)} m</b>
          </span>
          <span>
            חשמלי: <b class="q">F_e = {sci(fe)} N</b>
          </span>
          <span>
            כבידה: <b class="q">F_g = {sci(fg)} N</b>
          </span>
          <span>
            היחס: <b class="q">F_e/F_g = {sci(ratio)}</b>
          </span>
          {bodies && (
            <span>
              מטען כדור הארץ: <b class="q">−{sci(excessCharge(M_EARTH, f))} C</b>, הירח: <b class="q">−{sci(excessCharge(M_MOON, f))} C</b>
            </span>
          )}
        </>
      }
      controls={
        <>
          <div class="group" role="group" aria-label="הזוג">
            {(Object.keys(PAIR_LABEL) as PairName[]).map((k) => (
              <Toggle key={k} label={PAIR_LABEL[k]} on={pair === k} onChange={() => choosePair(k)} />
            ))}
          </div>
          <Slider
            label="המרחק r"
            min={bodies ? BODIES_MIN : X_MIN}
            max={X_MAX}
            step={0.5}
            value={logR}
            format={(v) => `${sci(pow10(v))} m`}
            onChange={chooseR}
          />
          {bodies && (
            <Slider
              label="עודף האלקטרונים f"
              min={F_MIN}
              max={F_MAX}
              step={0.1}
              value={logF}
              format={(v) => sci(pow10(v), 2)}
              onChange={chooseF}
            />
          )}
        </>
      }
    />
  );
}
