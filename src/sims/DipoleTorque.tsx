/**
 * A pair of opposite charges on a light rod, lying on a frictionless table in a uniform horizontal field.
 * Built for lesson 1.5 (the full dipole figure, DipoleLab, belongs to chapter 6).
 *
 * The learner turns the rod (slider, θ from the field to the direction from −q to +q, counter-clockwise
 * positive) and reads the two forces ±qE, their sum (zero) and the torque of the couple, qdE·sin θ, with its
 * lever arms. "Release" lets the rod swing with no friction: the swing is integrated with RK4
 * (`swingStep`) from θ̈ = −ω₀² sin θ, while the centre stays at rest because the net force is zero.
 * In still mode nothing moves: the figure draws the far turning point the rod would reach instead.
 *
 * Every number comes from src/physics/charge-in-field.ts. The pair: q = 3 nC, d = 8 cm, 1 g at each end.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { pairAngularSpeed, pairOmega0, pairTorque, swingStep, type Pair, type Swing } from '~/physics/charge-in-field';
import { markTask } from '~/progress/store';
import { motionAllowed } from '~/progress/settings';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, useFigureCanvas, type FrameInfo } from './core/canvas';
import { arrow, chargeDisc, chevron, handNote, paperGrid, polyline, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

const PAIR: Pair = { q: 3e-9, d: 0.08, mPlus: 1e-3, mMinus: 1e-3 };
const RAD = Math.PI / 180;
const WORLD_W = 0.24;
const WORLD_H = 0.16;
/** field strengths offered, in 10⁴ N/C */
const FIELDS = [1, 2, 3, 4, 5];

const TASK_LABEL: Record<string, string> = {
  'max-torque': 'סובבו את המוט למצב שבו מומנט הכוח הגדול ביותר.',
  unstable: 'מצאו מצב נוסף, מלבד θ = 0°, שבו מומנט הכוח אפס.',
  release: 'הטו את המוט ב־60° לפחות, שחררו, וחכו שיעבור את כיוון השדה.',
};

interface State {
  /** the angle set on the slider [deg], −180 … 180 */
  theta: number;
  /** the field in 10⁴ N/C */
  E: number;
  running: boolean;
  arms: boolean;
  /** still mode only: the far turning point is drawn after a release */
  ghost: boolean;
}

export interface DipoleTorqueProps {
  id: string;
  /** initial angle [deg] */
  theta?: number;
  /** initial field in 10⁴ N/C */
  fieldE?: number;
  arms?: boolean;
  tasks?: string[];
}

const wrap180 = (deg: number) => {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
};
const snap = (deg: number) => Math.max(-180, Math.min(180, Math.round(deg / 5) * 5));

function initial(p: DipoleTorqueProps): State {
  return {
    theta: snap(p.theta ?? 60),
    E: FIELDS.includes(p.fieldE ?? 2) ? (p.fieldE ?? 2) : 2,
    running: false,
    arms: p.arms ?? true,
    ghost: false,
  };
}

const turnHe = (tau: number) => (Math.abs(tau) < 1e-15 ? 'אין סיבוב' : tau < 0 ? 'עם כיוון השעון, ⊗' : 'נגד כיוון השעון, ⊙');

export default function DipoleTorque(props: DipoleTorqueProps) {
  const [s, setS] = useState<State>(() => initial(props));
  const [live, setLive] = useState('');
  const [, setTick] = useState(0);
  const sRef = useRef(s);
  sRef.current = s;
  const rotor = useRef<Swing>({ theta: s.theta * RAD, omega: 0 });
  const lastT = useRef<number | null>(null);
  const userRun = useRef(false);
  const startDeg = useRef(0);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const done = (t: string) => {
    if (props.tasks?.includes(t)) markTask(`${props.id}:${t}`);
  };

  useEffect(
    () =>
      subscribeSteps(props.id, (st) => {
        userRun.current = false;
        setS((prev) => {
          const next = { ...prev, running: false, ghost: false };
          if (typeof st.theta === 'number') next.theta = snap(st.theta);
          if (typeof st.fieldE === 'number' && FIELDS.includes(st.fieldE)) next.E = st.fieldE;
          if (typeof st.arms === 'boolean') next.arms = st.arms;
          rotor.current = { theta: next.theta * RAD, omega: 0 };
          return next;
        });
      }),
    [props.id],
  );

  const E = s.E * 1e4;
  const w0 = pairOmega0(PAIR, E);

  const draw = ({ ctx, view, palette: p, t }: FrameInfo) => {
    const st = sRef.current;
    // advance the swing by the frame's time (t is frozen in still mode, so nothing moves there)
    if (st.running) {
      const prevT = lastT.current;
      lastT.current = t;
      const dt = prevT === null ? 0 : Math.min(0.05, Math.max(0, t - prevT));
      const before = rotor.current.theta;
      const n = Math.max(1, Math.ceil(dt / 0.002));
      for (let k = 0; k < n && dt > 0; k++) rotor.current = swingStep(rotor.current, pairOmega0(PAIR, st.E * 1e4), dt / n);
      const after = rotor.current.theta;
      // passing through the field direction (θ = 0, not the far side θ = ±180°)
      if (userRun.current && startDeg.current >= 60 && Math.sign(before) !== Math.sign(after) && Math.abs(after) < Math.PI / 2) done('release');
    } else lastT.current = null;
    const theta = st.running ? rotor.current.theta : st.theta * RAD;

    paperGrid(ctx, view, p, 0.02);
    // the uniform field: horizontal lines, left to right
    const [, yTop] = toScreen(view, 0, WORLD_H / 2);
    const [, yBot] = toScreen(view, 0, -WORLD_H / 2);
    const gap = Math.max(26, (yBot - yTop) / 7);
    for (let y = (yTop + yBot) / 2 - 3 * gap; y < yBot; y += gap) {
      if (y < 0) continue;
      polyline(ctx, [[0, y], [view.w, y]], withAlpha(p.efield, 0.5), 1.3);
      for (let x = gap * 1.2; x < view.w; x += gap * 3.2) chevron(ctx, x, y, 1, 0, 6, withAlpha(p.efield, 0.85));
    }
    ctx.save();
    ctx.font = `italic 700 15px ${p.fontUi}`;
    ctx.fillStyle = p.efield;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('E →', 10, 8);
    ctx.restore();

    const [cx, cy] = toScreen(view, 0, 0);
    const half = (PAIR.d / 2) * view.ppm;
    const at = (th: number, sgn: 1 | -1): [number, number] => [cx + sgn * half * Math.cos(th), cy - sgn * half * Math.sin(th)];

    // still mode, after a release: the far turning point, −θ₀
    if (st.ghost) {
      const g = -st.theta * RAD;
      const a = at(g, 1);
      const b = at(g, -1);
      polyline(ctx, [b, a], p.ink3, 2, { dash: [5, 4], alpha: 0.8 });
      for (const [x, y] of [a, b]) {
        ctx.save();
        ctx.strokeStyle = p.ink3;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    const plus = at(theta, 1);
    const minus = at(theta, -1);

    // the direction of E through the centre, and the angle θ
    const tDeg = wrap180(theta / RAD);
    polyline(ctx, [[cx - half * 1.35, cy], [cx + half * 1.35, cy]], p.ink3, 1, { dash: [3, 4], alpha: 0.8 });
    if (Math.abs(tDeg) > 3) {
      ctx.save();
      ctx.strokeStyle = p.hand;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, half * 0.42, 0, -tDeg * RAD, tDeg > 0);
      ctx.stroke();
      ctx.restore();
      const mid = (-tDeg * RAD) / 2;
      handNote(ctx, 'θ', cx + Math.cos(mid) * half * 0.6, cy + Math.sin(mid) * half * 0.6, p, 16);
    }

    // lever arms: the line of action of each force is horizontal; its distance from the centre is (d/2)·|sin θ|
    if (st.arms && Math.abs(Math.sin(theta)) > 0.05) {
      for (const [x, y] of [plus, minus]) {
        polyline(ctx, [[x - 50, y], [x + 50, y]], p.force, 1, { dash: [2, 4], alpha: 0.6 });
        polyline(ctx, [[cx, cy], [cx, y]], p.ink2, 1.6, { dash: [4, 3] });
        polyline(ctx, [[cx - 5, y], [cx + 5, y]], p.ink2, 1.6);
      }
      ctx.save();
      ctx.font = `italic 600 13px ${p.fontUi}`;
      ctx.fillStyle = p.ink2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('(d/2)·sin θ', cx + 8, (cy + plus[1]) / 2);
      ctx.restore();
    }

    // the rod
    polyline(ctx, [minus, plus], p.ink2, 3.5);
    // p, beside the rod, from − to +
    const ux = Math.cos(theta);
    const uy = -Math.sin(theta);
    const nx = -uy;
    const ny = ux;
    const off = 24;
    arrow(ctx, minus[0] + nx * off + ux * 14, minus[1] + ny * off + uy * 14, plus[0] + nx * off - ux * 14, plus[1] + ny * off - uy * 14, {
      color: p.ink,
      width: 2,
      head: 9,
    });
    ctx.save();
    ctx.font = `italic 700 15px ${p.fontUi}`;
    ctx.fillStyle = p.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('p', cx + nx * (off + 14), cy + ny * (off + 14));
    ctx.restore();

    // the forces ±qE: equal and opposite
    const F = 22 + st.E * 9;
    arrow(ctx, plus[0], plus[1], plus[0] + F, plus[1], { color: p.force, width: 3, head: 11 });
    arrow(ctx, minus[0], minus[1], minus[0] - F, minus[1], { color: p.force, width: 3, head: 11 });
    ctx.save();
    ctx.font = `italic 600 13px ${p.fontUi}`;
    ctx.fillStyle = p.force;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('qE', plus[0] + F * 0.6, plus[1] - 7);
    ctx.fillText('−qE', minus[0] - F * 0.6, minus[1] - 7);
    ctx.restore();
    chargeDisc(ctx, minus[0], minus[1], 12, -1, p);
    chargeDisc(ctx, plus[0], plus[1], 12, 1, p);
    // the centre, which never moves
    ctx.save();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // the torque: a curved arrow whose length grows with |sin θ|
    const tau = pairTorque(PAIR.q, PAIR.d, st.E * 1e4, theta);
    const frac = Math.abs(Math.sin(theta));
    if (frac > 0.02) {
      const R = half + 30;
      const span = 0.25 + 1.0 * frac;
      const start = -Math.PI / 2 - 0.9;
      // canvas angles run clockwise; τ < 0 is clockwise
      const cw = tau < 0;
      const a1 = cw ? start + span : start - span;
      ctx.save();
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, R, start, a1, !cw);
      ctx.stroke();
      ctx.restore();
      const hx = cx + R * Math.cos(a1);
      const hy = cy + R * Math.sin(a1);
      const tx = cw ? -Math.sin(a1) : Math.sin(a1);
      const ty = cw ? Math.cos(a1) : -Math.cos(a1);
      arrow(ctx, hx - tx * 12, hy - ty * 12, hx + tx * 2, hy + ty * 2, { color: p.accent, width: 2.6, head: 11 });
      ctx.save();
      ctx.font = `italic 700 14px ${p.fontUi}`;
      ctx.fillStyle = p.accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('τ', cx + (R + 14) * Math.cos(start), cy + (R + 14) * Math.sin(start));
      ctx.restore();
    }
  };

  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: WORLD_W, worldHeight: WORLD_H, animate: s.running });
  useEffect(invalidate, [s]);

  // while swinging, refresh the readout a few times a second
  useEffect(() => {
    if (!s.running) return;
    const id = setInterval(() => setTick((k) => k + 1), 150);
    return () => clearInterval(id);
  }, [s.running]);

  const turnTo = (deg: number) => {
    userRun.current = false;
    const th = snap(deg);
    rotor.current = { theta: th * RAD, omega: 0 };
    setS({ ...s, theta: th, running: false, ghost: false });
    if (Math.abs(th) === 90) done('max-torque');
    if (Math.abs(th) === 180) done('unstable');
  };

  const release = () => {
    if (s.running) {
      // stop where it is, rounded to the slider's 5° steps
      const deg = snap(wrap180(rotor.current.theta / RAD));
      rotor.current = { theta: deg * RAD, omega: 0 };
      setS({ ...s, running: false, theta: deg });
      setLive('המוט נעצר.');
      return;
    }
    const balanced = Math.abs(Math.sin(s.theta * RAD)) < 1e-9;
    rotor.current = { theta: s.theta * RAD, omega: 0 };
    if (balanced) {
      setLive(s.theta === 0 ? 'המוט בכיוון השדה: אין מומנט, והוא נשאר במקומו.' : 'מומנט הכוח אפס, אבל כל הטיה קטנה תגדל: שיווי משקל לא יציב.');
      return;
    }
    if (!motionAllowed()) {
      setS({ ...s, ghost: true });
      setLive(`מצב שקט: המוט מתנודד בין ${Math.abs(s.theta)}° ל־${-Math.abs(s.theta)}°; הקו המקווקו מראה את נקודת ההיפוך השנייה.`);
      return;
    }
    userRun.current = true;
    startDeg.current = Math.abs(s.theta);
    lastT.current = null;
    setS({ ...s, running: true, ghost: false });
    setLive('המוט משתחרר ומתנודד סביב כיוון השדה.');
  };

  const reset = () => {
    userRun.current = false;
    const st = initial(props);
    rotor.current = { theta: st.theta * RAD, omega: 0 };
    setS(st);
    setLive('האיור אופס.');
  };

  const thNow = s.running ? rotor.current.theta : s.theta * RAD;
  const tauNow = pairTorque(PAIR.q, PAIR.d, E, thNow);
  const omegaNow = s.running ? rotor.current.omega : 0;
  const vBall = Math.abs(omegaNow) * (PAIR.d / 2);
  const omegaAtZero = pairAngularSpeed(PAIR, E, Math.abs(s.theta) * RAD, 0);

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: מוט עם מטענים +q ו־−q בשדה אחיד ימינה, בזווית ${Math.round(wrap180(thNow / RAD))} מעלות מהשדה. הכוח השקול אפס; מומנט הכוח ${sci(Math.abs(tauNow))} ניוטון־מטר, ${turnHe(tauNow)}.`}
      canvasRef={canvasRef}
      aspect={WORLD_W / WORLD_H}
      live={live}
      tasks={tasks}
      onReset={reset}
      readout={
        <>
          <span>
            זווית: <b class="q">θ = {Math.round(wrap180(thNow / RAD))}°</b>
          </span>
          <span>
            כוח שקול: <b class="q">qE + (−qE) = 0</b>
          </span>
          <span>
            מומנט הכוח: <b class="q">|τ| = qdE·|sin θ| = {sci(Math.abs(tauNow))} N·m</b> ({turnHe(tauNow)})
          </span>
          {s.running ? (
            <span>
              מהירות זוויתית: <b class="q">ω = {sci(Math.abs(omegaNow))} rad/s</b> · מהירות כל כדור: <b class="q">v = {sci(vBall)} m/s</b>
            </span>
          ) : (
            <span>
              תנודות קטנות: <b class="q">T₀ = 2π/ω₀ = {sci((2 * Math.PI) / w0)} s</b>
              {omegaAtZero > 0 && (
                <>
                  {' '}
                  · ממנוחה ב־θ זה, ב־θ = 0: <b class="q">ω = {sci(omegaAtZero)} rad/s</b>
                </>
              )}
            </span>
          )}
        </>
      }
      controls={
        <>
          <Slider
            label="הזווית θ, מהשדה אל הכיוון מ־−q ל־+q"
            min={-180}
            max={180}
            step={5}
            value={s.running ? snap(wrap180(thNow / RAD)) : s.theta}
            format={(v) => `${v}°`}
            onChange={turnTo}
          />
          <Slider
            label="עוצמת השדה E"
            min={0}
            max={FIELDS.length - 1}
            step={1}
            value={Math.max(0, FIELDS.indexOf(s.E))}
            format={(i) => `${sci(FIELDS[i] * 1e4)} N/C`}
            onChange={(i) => setS({ ...s, E: FIELDS[i] })}
          />
          <div class="group" role="group" aria-label="פעולות">
            <button type="button" class={`toggle ${s.running ? 'on' : ''}`} aria-pressed={s.running} onClick={release}>
              {s.running ? 'עצרו' : 'שחררו'}
            </button>
            <Toggle label="זרועות המומנט" on={s.arms} onChange={(on) => setS({ ...s, arms: on })} />
          </div>
        </>
      }
    />
  );
}
