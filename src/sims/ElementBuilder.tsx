/**
 * ElementBuilder (lesson 0.3): area and volume elements built as small patches and boxes whose every edge is a
 * length, and the sums of thin rings, strips and shells that turn them into areas and volumes. Four scenes:
 *
 *   scene 'disc'      a disc of radius 1 m seen from above. The patch s…s+ds, φ…φ+dφ with its two edges ds and s dφ,
 *                     and on request the whole ring s…s+ds. The readout compares the exact patch area with s ds dφ and
 *                     with ds dφ, and the ring's exact area with 2πs ds.
 *   scene 'sphere'    the surface of a sphere of radius R = 1 m in an oblique view; the band between the polar angles
 *                     θ₁ and θ₂ (θ from the +z axis) cut into n strips, each 2πR² sin θ Δθ, drawn on the near side.
 *                     The readout gives the exact band area 2πR²(cos θ₁ − cos θ₂), the sum of the strips at their
 *                     middle angles, the band's fraction of the sphere and the fraction of the range of θ it spans.
 *                     On request, one patch of the middle strip with its edges R dθ and R sin θ dφ.
 *   scene 'ball'      the spherical volume element at (r, θ, φ = 30°): a curved box with edges dr, r dθ and
 *                     r sin θ dφ (dr = d m, dθ = dφ = d rad), on the sphere of radius r. Readout: the edges,
 *                     r² sin θ dr dθ dφ, the box's exact volume and their ratio, and the shell 4πr² dr.
 *   scene 'cylinder'  the cylindrical volume element at (s, φ = 30°, z = 0.3 m): edges ds, s dφ, dz (ds = dz = d m,
 *                     dφ = d rad), on the cylinder of radius s. Readout as for the ball, and the shell 2πs ds dz.
 *
 * Geometry from src/physics/coords.ts (polarPatchArea, ringArea, sphericalElement, sphericalPatchVolume,
 * cylindricalElement, capArea) and calculus.ts (riemann, for the sum of the strips). Physics space:
 * LTR, metres, z up in the oblique views, which draw the near side solid and the far side dashed (a 2D view with
 * depth cues; no 3D). Colours: the element in --accent, outlines in ink.
 *
 * Props: id (required), scene, scenes, s, ds, dphiDeg, ring, th1Deg, th2Deg, n, patch, r, thDeg, d, cs, tasks.
 * Step `set` keys: the same except id, scenes and tasks.
 *
 * Tasks (ticked only by the learner's own controls, never by a text step):
 *   ring-out   disc: s at least twice its starting value, ds unchanged
 *   tropics    sphere: the band set to θ₁ = 60° and θ₂ = 120° (±1°)
 *   strips     sphere: 20 strips or more
 *   pole       ball: θ within 15° of a pole
 *   small      ball: d at its smallest
 *   cyl-far    cylinder: s at least twice its starting value, d unchanged
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { riemann } from '~/physics/calculus';
import {
  capArea,
  cylindricalElement,
  fromCylindrical,
  fromSpherical,
  polarAreaElement,
  polarPatchArea,
  ringArea,
  ringAreaElement,
  sphericalElement,
  sphericalPatchVolume,
  type Vec2,
  type Vec3,
} from '~/physics/coords';
import { markTask } from '~/progress/store';
import { subscribeSteps } from '~/ui/steps';
import { toScreen, useFigureCanvas, type FrameInfo, type Palette, type View } from './core/canvas';
import { arrow, withAlpha } from './core/ink';
import { sci } from './core/format';
import SimShell, { Slider, Toggle, type TaskDef } from './core/SimShell';

export type Scene = 'disc' | 'sphere' | 'ball' | 'cylinder';
const SCENES: Scene[] = ['disc', 'sphere', 'ball', 'cylinder'];
const SCENE_NAME: Record<Scene, string> = { disc: 'דסקה', sphere: 'פני כדור', ball: 'כדור מלא', cylinder: 'גליל' };

const DEG = Math.PI / 180;
/** the disc's and the sphere's radius [m] */
const R = 1;
const WORLD_W = 3.4;
const WORLD_H = 2.55;
/** the azimuth of the volume elements and of the patch on the sphere */
const PHI_BOX = 30 * DEG;
const PHI_DISC = 25 * DEG;
const Z_BOX = 0.3;
const D_MIN = 0.02;
/** oblique view: azimuth and elevation of the viewer (as in CoordinateLab) */
const AZ = 32 * DEG;
const EL = 20 * DEG;
const E1: Vec3 = [-Math.sin(AZ), Math.cos(AZ), 0];
const E2: Vec3 = [-Math.sin(EL) * Math.cos(AZ), -Math.sin(EL) * Math.sin(AZ), Math.cos(EL)];
const VIEW: Vec3 = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];
const SHIFT: Vec2 = [0, -0.05];
const BUTTONS_W = 96;
const BUTTONS_H = 52;

/** Exact area of the band θ₁ ≤ θ ≤ θ₂ on a sphere of radius a: the cap to θ₂ less the cap to θ₁. */
const bandArea = (a: number, th1: number, th2: number): number => capArea(a, th2) - capArea(a, th1);
/** The band cut into n strips of width Δθ, each taken as 2πa² sin θ Δθ at its middle angle (the midpoint rule). */
const stripSum = (a: number, th1: number, th2: number, n: number): number =>
  riemann((th) => 2 * Math.PI * a * a * Math.sin(th), th1, th2, n, 'mid');

const TASK_LABEL: Record<string, string> = {
  'ring-out': 'בדסקה, הרחיקו את הטבעת מ-O פי 2 לפחות, בלי לשנות את ds. פי כמה גדל השטח שלה?',
  tropics: 'בפני הכדור, קבעו את החגורה בין θ = 60° ל-θ = 120°. איזה חלק מפני הכדור היא, ואיזה חלק מטווח הזוויות?',
  strips: 'בפני הכדור, הגדילו במחוון את מספר הרצועות ל-20 לפחות. עד כמה הסכום מתקרב לשטח המדויק של החגורה?',
  pole: 'בכדור המלא, הזיזו את התיבה אל אחד הקטבים, עד 15° ממנו. מה קורה לצלע r sin θ dφ, ולנפח?',
  small: 'בכדור המלא, הקטינו את התיבה עד הסוף. מה היחס בין הנפח המדויק לבין r² sin θ dr dθ dφ עכשיו?',
  'cyl-far': 'בגליל, הרחיקו את התיבה מהציר פי 2 לפחות, בלי לשנות את גודלה. פי כמה גדל s ds dφ dz?',
};

export interface ElementBuilderProps {
  id: string;
  scene?: Scene;
  /** scenes offered as buttons (default all four) */
  scenes?: Scene[];
  s?: number;
  ds?: number;
  dphiDeg?: number;
  ring?: boolean;
  th1Deg?: number;
  th2Deg?: number;
  n?: number;
  patch?: boolean;
  r?: number;
  thDeg?: number;
  d?: number;
  cs?: number;
  tasks?: string[];
}

interface State {
  scene: Scene;
  s: number;
  ds: number;
  dphi: number;
  ring: boolean;
  th1: number;
  th2: number;
  n: number;
  patch: boolean;
  r: number;
  th: number;
  d: number;
  cs: number;
}

function initial(p: ElementBuilderProps): State {
  return {
    scene: p.scene ?? 'disc',
    s: p.s ?? 0.35,
    ds: p.ds ?? 0.15,
    dphi: (p.dphiDeg ?? 40) * DEG,
    ring: p.ring ?? false,
    th1: (p.th1Deg ?? 30) * DEG,
    th2: (p.th2Deg ?? 90) * DEG,
    n: p.n ?? 4,
    patch: p.patch ?? false,
    r: p.r ?? 0.75,
    th: (p.thDeg ?? 60) * DEG,
    d: p.d ?? 0.3,
    cs: p.cs ?? 0.5,
  };
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** The box spans θ … θ + d; past θ + d = π it would fold over the south pole, so θ stops at π − d. */
const fitPolar = (th: number, d: number) => Math.min(th, Math.PI - d);
// only float noise reads as 0: a small element is small, not zero (a 0.02 m box is 8e-6 m³)
const num = (x: number, sig = 3) => (Math.abs(x) < 1e-12 ? '0' : sci(x, sig).replace('-', '−'));
const deg = (rad: number) => `${Math.round(rad / DEG)}°`;

/** project a point of space onto the stage plane (world metres) */
const proj = (q: Vec3): Vec2 => [q[0] * E1[0] + q[1] * E1[1] + q[2] * E1[2] + SHIFT[0], q[0] * E2[0] + q[1] * E2[1] + q[2] * E2[2] + SHIFT[1]];
const front = (q: Vec3) => q[0] * VIEW[0] + q[1] * VIEW[1] + q[2] * VIEW[2] >= 0;

export default function ElementBuilder(props: ElementBuilderProps) {
  const [st, setS] = useState<State>(() => initial(props));
  const [live, setLive] = useState('');
  /** the state object a text step produced: it never ticks a task */
  const stepState = useRef<State | null>(null);
  /** the learner has acted since the last step or reset */
  const userAct = useRef(false);
  const tasks: TaskDef[] = (props.tasks ?? []).map((id) => ({ id, label: TASK_LABEL[id] ?? id }));
  const init = initial(props);
  const scenes = props.scenes ?? SCENES;

  useEffect(
    () =>
      subscribeSteps(props.id, (step) => {
        setS((prev) => {
          const next: State = { ...prev };
          if (typeof step.scene === 'string' && (SCENES as string[]).includes(step.scene)) next.scene = step.scene as Scene;
          for (const k of ['s', 'ds', 'n', 'r', 'd', 'cs'] as const) if (typeof step[k] === 'number') next[k] = step[k] as number;
          if (typeof step.dphiDeg === 'number') next.dphi = step.dphiDeg * DEG;
          if (typeof step.th1Deg === 'number') next.th1 = step.th1Deg * DEG;
          if (typeof step.th2Deg === 'number') next.th2 = step.th2Deg * DEG;
          if (typeof step.thDeg === 'number') next.th = step.thDeg * DEG;
          next.th = fitPolar(next.th, next.d);
          for (const k of ['ring', 'patch'] as const) if (typeof step[k] === 'boolean') next[k] = step[k] as boolean;
          stepState.current = next;
          userAct.current = false;
          return next;
        });
      }),
    [props.id],
  );

  // tasks: checked against the figure's own state, never against a state a text step produced
  useEffect(() => {
    if (st === stepState.current || !userAct.current) return;
    const has = (t: string) => props.tasks?.includes(t);
    const done = (t: string) => markTask(`${props.id}:${t}`);
    if (has('ring-out') && st.scene === 'disc' && st.s >= 2 * init.s - 1e-9 && Math.abs(st.ds - init.ds) < 1e-9) done('ring-out');
    if (has('tropics') && st.scene === 'sphere' && Math.abs(st.th1 / DEG - 60) <= 1 && Math.abs(st.th2 / DEG - 120) <= 1) done('tropics');
    if (has('strips') && st.scene === 'sphere' && st.n >= 20) done('strips');
    if (has('pole') && st.scene === 'ball' && Math.min(st.th, Math.PI - st.th - st.d) <= 15 * DEG + 1e-9) done('pole');
    if (has('small') && st.scene === 'ball' && st.d <= D_MIN + 1e-9) done('small');
    if (has('cyl-far') && st.scene === 'cylinder' && st.cs >= 2 * init.cs - 1e-9 && Math.abs(st.d - init.d) < 1e-9) done('cyl-far');
  }, [st, props.id, props.tasks]);

  const draw = ({ ctx, view, palette: p }: FrameInfo) => {
    if (st.scene === 'disc') drawDisc(ctx, view, p, st);
    else drawSpace(ctx, view, p, st);
  };
  const { canvasRef, invalidate } = useFigureCanvas(draw, { worldWidth: WORLD_W, worldHeight: WORLD_H, animate: false });
  useEffect(invalidate, [st]);

  useEffect(() => {
    const h = setTimeout(() => setLive(describe(st)), 600);
    return () => clearTimeout(h);
  }, [st]);

  const act = (patch: Partial<State>) => {
    userAct.current = true;
    setS((prev) => ({ ...prev, ...patch }));
  };
  const reset = () => {
    stepState.current = null;
    userAct.current = false;
    setS(initial(props));
    setLive('האיור אופס.');
  };

  return (
    <SimShell
      fig={props.id}
      label={`איור חי: אלמנטי שטח ונפח שכל צלע שלהם היא אורך, וסכומים של טבעות, רצועות וקליפות. ${describe(st)}`}
      canvasRef={canvasRef}
      aspect={WORLD_W / WORLD_H}
      live={live}
      tasks={tasks}
      onReset={reset}
      readout={readoutOf(st)}
      controls={
        <>
          {scenes.length > 1 && (
            <div class="group" role="group" aria-label="מה בונים">
              {scenes.map((sc) => (
                <Toggle key={sc} label={SCENE_NAME[sc]} on={st.scene === sc} onChange={() => act({ scene: sc })} />
              ))}
            </div>
          )}
          {st.scene === 'disc' && (
            <>
              <Slider label="s" min={0.05} max={0.85} step={0.05} value={st.s} format={(v) => `${num(v, 2)} m`} onChange={(v) => act({ s: v })} />
              <Slider label="ds" min={0.05} max={0.3} step={0.05} value={st.ds} format={(v) => `${num(v, 2)} m`} onChange={(v) => act({ ds: v })} />
              <Slider label="dφ" min={10} max={90} step={5} value={Math.round(st.dphi / DEG)} format={(v) => `${v}°`} onChange={(v) => act({ dphi: v * DEG })} />
              <div class="group" role="group" aria-label="מה להציג">
                <Toggle label="כל הטבעת" on={st.ring} swatch="var(--accent)" onChange={(on) => act({ ring: on })} />
              </div>
            </>
          )}
          {st.scene === 'sphere' && (
            <>
              <Slider label="θ₁" min={0} max={180} step={1} value={Math.round(st.th1 / DEG)} format={(v) => `${v}°`} onChange={(v) => act({ th1: Math.min(v * DEG, st.th2 - DEG) })} />
              <Slider label="θ₂" min={0} max={180} step={1} value={Math.round(st.th2 / DEG)} format={(v) => `${v}°`} onChange={(v) => act({ th2: Math.max(v * DEG, st.th1 + DEG) })} />
              <Slider label="מספר הרצועות" min={1} max={40} step={1} value={st.n} format={(v) => `${v}`} onChange={(v) => act({ n: Math.round(v) })} />
              <div class="group" role="group" aria-label="מה להציג">
                <Toggle label="טלאי אחד" on={st.patch} swatch="var(--accent)" onChange={(on) => act({ patch: on })} />
              </div>
            </>
          )}
          {st.scene === 'ball' && (
            <>
              <Slider label="r" min={0.4} max={1.1} step={0.05} value={st.r} format={(v) => `${num(v, 2)} m`} onChange={(v) => act({ r: v })} />
              <Slider label="θ (מציר z)" min={5} max={175} step={1} value={Math.round(st.th / DEG)} format={(v) => `${v}°`} onChange={(v) => act({ th: fitPolar(v * DEG, st.d) })} />
              <Slider label="גודל התיבה" min={D_MIN} max={0.4} step={0.02} value={st.d} format={(v) => num(v, 2)} onChange={(v) => act({ d: v, th: fitPolar(st.th, v) })} />
            </>
          )}
          {st.scene === 'cylinder' && (
            <>
              <Slider label="s" min={0.3} max={1.1} step={0.05} value={st.cs} format={(v) => `${num(v, 2)} m`} onChange={(v) => act({ cs: v })} />
              <Slider label="גודל התיבה" min={D_MIN} max={0.4} step={0.02} value={st.d} format={(v) => num(v, 2)} onChange={(v) => act({ d: v })} />
            </>
          )}
          <p class="hint">
            {st.scene === 'ball' || st.scene === 'cylinder'
              ? 'גודל התיבה d: הצלעות ברדיוס ובגובה הן d מטרים, והזוויות d רדיאנים.'
              : 'כל צלע של משבצת היא אורך: זווית כפול הרדיוס של המעגל שעליו היא נמדדת.'}
          </p>
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ numbers */

function sphereNumbers(st: State) {
  const exact = bandArea(R, st.th1, st.th2);
  const sum = stripSum(R, st.th1, st.th2, st.n);
  return { exact, sum, fraction: exact / (4 * Math.PI * R * R), angleFraction: (st.th2 - st.th1) / Math.PI };
}

function readoutOf(st: State) {
  if (st.scene === 'disc') {
    const exact = polarPatchArea(st.s, st.ds, st.dphi);
    const elem = polarAreaElement(st.s, st.ds, st.dphi);
    return (
      <>
        <span class="q" data-readout="coords">
          s = {num(st.s, 2)} m, ds = {num(st.ds, 2)} m, dφ = {num(st.dphi)} rad
        </span>
        <span class="q" data-readout="exact">המשבצת, בדיוק: {num(exact)} m²</span>
        <b class="q" data-readout="element">s ds dφ = {num(elem)} m²</b>
        <span class="q" data-readout="nojac">ds dφ = {num(st.ds * st.dphi)} m (בלי s: אורך, לא שטח)</span>
        {st.ring && (
          <span class="q" data-readout="ring">
            הטבעת: {num(ringArea(st.s, st.ds))} m², 2πs ds = {num(ringAreaElement(st.s, st.ds))} m²
          </span>
        )}
      </>
    );
  }
  if (st.scene === 'sphere') {
    const q = sphereNumbers(st);
    const k = Math.floor(st.n / 2);
    const h = (st.th2 - st.th1) / st.n;
    const thMid = st.th1 + (k + 0.5) * h;
    return (
      <>
        <span class="q" data-readout="band">
          R = 1 m, θ₁ = {deg(st.th1)}, θ₂ = {deg(st.th2)}
        </span>
        <span class="q" data-readout="exact">החגורה, בדיוק: {num(q.exact)} m²</span>
        <b class="q" data-readout="sum">
          {st.n} רצועות, Σ 2πR² sin θ Δθ = {num(q.sum)} m²
        </b>
        <b class="q" data-readout="fraction">חלק מפני הכדור: {q.fraction.toFixed(3)}</b>
        <span class="q" data-readout="angle">חלק מטווח הזוויות: {q.angleFraction.toFixed(3)}</span>
        {st.patch && (
          <span class="q" data-readout="patch">
            טלאי: R dθ = {num(R * h)} m, R sin θ dφ = {num(R * Math.sin(thMid) * h)} m
          </span>
        )}
      </>
    );
  }
  if (st.scene === 'ball') {
    const el = sphericalElement(st.r, st.th, st.d, st.d, st.d);
    const exact = sphericalPatchVolume(st.r, st.th, st.d, st.d, st.d);
    return (
      <>
        <span class="q" data-readout="coords">
          r = {num(st.r, 2)} m, θ = {deg(st.th)}, φ = 30°
        </span>
        <span class="q" data-readout="edges">
          dr = {num(el.edges[0])} m, r dθ = {num(el.edges[1])} m, r sin θ dφ = {num(el.edges[2])} m
        </span>
        <b class="q" data-readout="dV">r² sin θ dr dθ dφ = {num(el.dV)} m³</b>
        <span class="q" data-readout="exact">התיבה, בדיוק: {num(exact)} m³ (היחס {num(exact / el.dV)})</span>
        <span class="q" data-readout="shell">קליפה שלמה: 4πr² dr = {num(4 * Math.PI * st.r * st.r * st.d)} m³</span>
      </>
    );
  }
  const el = cylindricalElement(st.cs, st.d, st.d, st.d);
  const exact = polarPatchArea(st.cs, st.d, st.d) * st.d;
  return (
    <>
      <span class="q" data-readout="coords">
        s = {num(st.cs, 2)} m, φ = 30°, z = 0.3 m
      </span>
      <span class="q" data-readout="edges">
        ds = {num(el.edges[0])} m, s dφ = {num(el.edges[1])} m, dz = {num(el.edges[2])} m
      </span>
      <b class="q" data-readout="dV">s ds dφ dz = {num(el.dV)} m³</b>
      <span class="q" data-readout="exact">התיבה, בדיוק: {num(exact)} m³ (היחס {num(exact / el.dV)})</span>
      <span class="q" data-readout="shell">קליפה גלילית בגובה dz: 2πs ds dz = {num(2 * Math.PI * st.cs * st.d * st.d)} m³</span>
    </>
  );
}

function describe(st: State): string {
  if (st.scene === 'disc') {
    return `דסקה: משבצת ב-s = ${num(st.s, 2)} מטר, ds = ${num(st.ds, 2)} מטר, dφ = ${deg(st.dphi)}. השטח המדויק ${num(polarPatchArea(st.s, st.ds, st.dphi))} מטר רבוע, ו-s ds dφ = ${num(polarAreaElement(st.s, st.ds, st.dphi))}.`;
  }
  if (st.scene === 'sphere') {
    const q = sphereNumbers(st);
    return `פני כדור: חגורה בין ${deg(st.th1)} ל-${deg(st.th2)}, ${num(q.exact)} מטר רבוע, ${q.fraction.toFixed(3)} מפני הכדור; ${st.n} רצועות נותנות ${num(q.sum)}.`;
  }
  if (st.scene === 'ball') {
    const el = sphericalElement(st.r, st.th, st.d, st.d, st.d);
    return `כדור מלא: תיבה ב-r = ${num(st.r, 2)} מטר, θ = ${deg(st.th)}; הצלעות ${num(el.edges[0])}, ${num(el.edges[1])} ו-${num(el.edges[2])} מטר.`;
  }
  const el = cylindricalElement(st.cs, st.d, st.d, st.d);
  return `גליל: תיבה ב-s = ${num(st.cs, 2)} מטר; הצלעות ${num(el.edges[0])}, ${num(el.edges[1])} ו-${num(el.edges[2])} מטר.`;
}

/* ------------------------------------------------------------------ drawing helpers */

/**
 * A canvas label with a paper-coloured halo, kept inside the stage and out of the top-right corner, where the reset
 * and fullscreen buttons sit.
 */
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, p: Palette, v: View, size = 13) {
  ctx.save();
  ctx.font = `600 ${size}px ${p.fontUi}`;
  ctx.direction = 'ltr';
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

/** A label beside the screen segment a→b, on the side away from the point c. */
function edgeLabel(ctx: CanvasRenderingContext2D, p: Palette, v: View, text: string, a: Vec2, b: Vec2, c: Vec2) {
  const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let nx = -(b[1] - a[1]);
  let ny = b[0] - a[0];
  const L = Math.hypot(nx, ny) || 1;
  nx /= L;
  ny /= L;
  if (nx * (m[0] - c[0]) + ny * (m[1] - c[1]) < 0) {
    nx = -nx;
    ny = -ny;
  }
  ctx.save();
  ctx.font = `600 13px ${p.fontUi}`;
  const half = ctx.measureText(text).width / 2;
  ctx.restore();
  const k = 11 + half * Math.abs(nx);
  label(ctx, text, m[0] + k * nx, m[1] + k * ny, p.ink, p, v);
}

function polyline(ctx: CanvasRenderingContext2D, pts: Vec2[], color: string, width: number, dash: number[] = [], alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1])));
  ctx.stroke();
  ctx.restore();
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: Vec2[], color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1])));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const range = (n: number, f: (t: number) => Vec2) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/* ------------------------------------------------------------------ the disc, from above */

function drawDisc(ctx: CanvasRenderingContext2D, view: View, p: Palette, st: State) {
  const at = (x: number, y: number) => toScreen(view, x, y);
  const pol = (s: number, ph: number) => at(s * Math.cos(ph), s * Math.sin(ph));
  const L = (t: string, x: number, y: number, c: string) => label(ctx, t, x, y, c, p, view);
  const O = at(0, 0);
  const ppm = view.ppm;

  // the disc and a polar grid on it: circles every 0.25 m, rays every 30°
  ctx.save();
  ctx.fillStyle = withAlpha(p.ink3, 0.08);
  ctx.beginPath();
  ctx.arc(O[0], O[1], R * ppm, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 1;
  for (let s = 0.25; s < R; s += 0.25) {
    ctx.beginPath();
    ctx.arc(O[0], O[1], s * ppm, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const E = pol(R, (i * Math.PI) / 6);
    ctx.beginPath();
    ctx.moveTo(O[0], O[1]);
    ctx.lineTo(E[0], E[1]);
    ctx.stroke();
  }
  ctx.strokeStyle = p.ink2;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(O[0], O[1], R * ppm, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  arrow(ctx, O[0] - 1.25 * ppm, O[1], O[0] + 1.35 * ppm, O[1], { color: p.ink3, width: 1.3, head: 8 });
  arrow(ctx, O[0], O[1] + 1.15 * ppm, O[0], O[1] - 1.18 * ppm, { color: p.ink3, width: 1.3, head: 8 });
  L('x', O[0] + 1.35 * ppm + 10, O[1] + 12, p.ink2);
  L('y', O[0] - 12, O[1] - 1.15 * ppm, p.ink2);
  L('O', O[0] - 11, O[1] + 13, p.ink2);
  L('R = 1 m', O[0] - 0.72 * ppm, O[1] + 0.82 * ppm, p.ink3);

  const s0 = st.s;
  const s1 = st.s + st.ds;
  // the ring
  if (st.ring) {
    ctx.save();
    ctx.fillStyle = withAlpha(p.accent, 0.18);
    ctx.beginPath();
    ctx.arc(O[0], O[1], s1 * ppm, 0, Math.PI * 2);
    ctx.arc(O[0], O[1], s0 * ppm, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.restore();
  }
  // the patch
  const a = PHI_DISC;
  const b = PHI_DISC + st.dphi;
  const outer = range(24, (t) => pol(s1, a + (b - a) * t));
  const inner = range(24, (t) => pol(s0, b - (b - a) * t));
  fillPoly(ctx, [...outer, ...inner], p.accent, 0.35);
  polyline(ctx, [...outer, ...inner, outer[0]], p.accent, 2);
  // s, φ and dφ
  polyline(ctx, [O, pol(s0, a)], p.ink, 1.6);
  const sm = pol(s0 / 2, a);
  L('s', sm[0] - 4, sm[1] - 12, p.ink);
  polyline(ctx, range(20, (t) => pol(0.18, a * t)), p.ink2, 1.3);
  const phL = pol(0.28, a / 2);
  L('φ', phL[0], phL[1], p.ink2);
  polyline(ctx, [pol(s0, b), O], p.ink3, 1, [3, 4]);
  const C = pol((s0 + s1) / 2, (a + b) / 2);
  edgeLabel(ctx, p, view, 'ds', pol(s0, a), pol(s1, a), C);
  edgeLabel(ctx, p, view, 's dφ', pol(s0, b), pol(s0, a), [O[0], O[1]]);
}

/* ------------------------------------------------------------------ space: sphere, ball, cylinder */

function drawSpace(ctx: CanvasRenderingContext2D, view: View, p: Palette, st: State) {
  const sc = (q: Vec3): Vec2 => {
    const w = proj(q);
    return toScreen(view, w[0], w[1]);
  };
  const L = (t: string, x: number, y: number, c: string) => label(ctx, t, x, y, c, p, view);
  /** a curve of space, near parts solid and far parts dashed */
  const curve = (pts: Vec3[], color: string, width: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i];
      const B = pts[i + 1];
      const mid: Vec3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
      polyline(ctx, [sc(A), sc(B)], color, width, front(mid) ? [] : [3, 4], front(mid) ? 1 : 0.7);
    }
  };
  const range3 = (n: number, f: (t: number) => Vec3) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const O = sc([0, 0, 0]);

  // axes
  const AX = st.scene === 'sphere' ? 1.35 : 1.3;
  for (const [v, name] of [
    [[AX, 0, 0], 'x'],
    [[0, AX, 0], 'y'],
    [[0, 0, AX], 'z'],
  ] as [Vec3, string][]) {
    const E = sc(v);
    arrow(ctx, O[0], O[1], E[0], E[1], { color: p.ink3, width: 1.2, head: 8 });
    const dx = E[0] - O[0];
    const dy = E[1] - O[1];
    const d = Math.hypot(dx, dy) || 1;
    L(name, E[0] + (12 * dx) / d, E[1] + (12 * dy) / d, p.ink2);
  }

  if (st.scene === 'sphere') {
    // the outline, the equator and a few meridians
    ctx.save();
    ctx.strokeStyle = p.ink2;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(O[0], O[1], R * view.ppm, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    curve(range3(72, (t) => fromSpherical(R, Math.PI / 2, 2 * Math.PI * t)), p.ink3, 1);
    for (let k = 0; k < 6; k++) curve(range3(36, (t) => fromSpherical(R, Math.PI * t, (k * Math.PI) / 3)), withAlpha(p.ink3, 0.6), 0.8);
    // the strips, near side only, alternating shades
    const h = (st.th2 - st.th1) / st.n;
    const M = 72;
    for (let i = 0; i < st.n; i++) {
      const ta = st.th1 + i * h;
      const tb = ta + h;
      const alpha = i % 2 === 0 ? 0.42 : 0.24;
      for (let j = 0; j < M; j++) {
        const pa = (2 * Math.PI * j) / M;
        const pb = (2 * Math.PI * (j + 1)) / M;
        const c = fromSpherical(R, (ta + tb) / 2, (pa + pb) / 2);
        if (!front(c)) continue;
        fillPoly(ctx, [sc(fromSpherical(R, ta, pa)), sc(fromSpherical(R, ta, pb)), sc(fromSpherical(R, tb, pb)), sc(fromSpherical(R, tb, pa))], p.accent, alpha);
      }
    }
    // the band's edges: two circles of latitude, and the cuts between strips
    for (let i = 0; i <= st.n; i++) {
      const th = st.th1 + i * h;
      const edge = i === 0 || i === st.n;
      curve(range3(96, (t) => fromSpherical(R, th, 2 * Math.PI * t)), edge ? p.accent : withAlpha(p.accent, 0.7), edge ? 2 : 1);
    }
    // θ₁ and θ₂ marked on the meridian φ = 0 in front: arcs from the z axis
    const a = 0.42;
    for (const [th, name] of [
      [st.th1, 'θ₁'],
      [st.th2, 'θ₂'],
    ] as [number, string][]) {
      polyline(ctx, [O, sc(fromSpherical(R, th, AZ))], p.ink3, 1, [3, 3]);
      const m = sc(fromSpherical(a + (name === 'θ₂' ? 0.14 : 0), th / 2, AZ));
      polyline(ctx, range3(20, (t) => fromSpherical(a + (name === 'θ₂' ? 0.14 : 0), th * t, AZ)).map(sc), p.ink2, 1.2);
      L(name, m[0] + 12, m[1], p.ink2);
    }
    // one patch of the middle strip, with its edges
    if (st.patch) {
      const k = Math.floor(st.n / 2);
      const ta = st.th1 + k * h;
      const tb = ta + h;
      const pa = AZ - h / 2;
      const pb = AZ + h / 2;
      const quad = [
        ...range3(10, (t) => fromSpherical(R, ta, pa + (pb - pa) * t)),
        ...range3(10, (t) => fromSpherical(R, ta + (tb - ta) * t, pb)),
        ...range3(10, (t) => fromSpherical(R, tb, pb - (pb - pa) * t)),
        ...range3(10, (t) => fromSpherical(R, tb - (tb - ta) * t, pa)),
      ].map(sc);
      fillPoly(ctx, quad, p.ink, 0.35);
      polyline(ctx, [...quad, quad[0]], p.ink, 1.8);
      const C = sc(fromSpherical(R, (ta + tb) / 2, AZ));
      edgeLabel(ctx, p, view, 'R dθ', sc(fromSpherical(R, ta, pa)), sc(fromSpherical(R, tb, pa)), C);
      edgeLabel(ctx, p, view, 'R sin θ dφ', sc(fromSpherical(R, tb, pa)), sc(fromSpherical(R, tb, pb)), C);
    }
    return;
  }

  // the element: a curved box with corners at(i, j, k), i, j, k ∈ {0, 1}
  const box = (at: (i: number, j: number, k: number) => Vec3) => {
    const N = 10;
    const edge = (f: (t: number) => Vec3) => range3(N, f).map(sc);
    const face = [...edge((t) => at(1, t, 0)), ...edge((t) => at(1, 1, t)), ...edge((t) => at(1, 1 - t, 1)), ...edge((t) => at(1, 0, 1 - t))];
    fillPoly(ctx, face, p.accent, 0.3);
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        polyline(ctx, edge((t) => at(t, a, b)), p.accent, 1.8);
        polyline(ctx, edge((t) => at(a, t, b)), p.accent, 1.8);
        polyline(ctx, edge((t) => at(a, b, t)), p.accent, 1.8);
      }
    }
  };
  const d = st.d;

  if (st.scene === 'ball') {
    const r = st.r;
    ctx.save();
    ctx.strokeStyle = withAlpha(p.ink3, 0.9);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(O[0], O[1], r * view.ppm, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    curve(range3(72, (t) => fromSpherical(r, Math.PI / 2, 2 * Math.PI * t)), p.ink3, 1);
    curve(range3(72, (t) => fromSpherical(r, st.th, 2 * Math.PI * t)), p.ink2, 1.2);
    curve(range3(48, (t) => fromSpherical(r, Math.PI * t, PHI_BOX)), p.ink2, 1.2);
    const P = fromSpherical(r, st.th, PHI_BOX);
    polyline(ctx, [O, sc(P)], p.ink, 1.5);
    const mid = sc([P[0] / 2, P[1] / 2, P[2] / 2]);
    L('r', mid[0] + 10, mid[1] - 8, p.ink);
    const a = 0.32;
    polyline(ctx, range3(20, (t) => fromSpherical(a, st.th * t, PHI_BOX)).map(sc), p.ink2, 1.2);
    const thL = sc(fromSpherical(a + 0.13, st.th / 2, PHI_BOX));
    L('θ', thL[0], thL[1], p.ink2);
    const at = (i: number, j: number, k: number) => fromSpherical(r + i * d, st.th + j * d, PHI_BOX + k * d);
    box(at);
    const C = sc(at(0.5, 0.5, 0.5));
    edgeLabel(ctx, p, view, 'dr', sc(at(0, 0, 1)), sc(at(1, 0, 1)), C);
    edgeLabel(ctx, p, view, 'r dθ', sc(at(1, 0, 1)), sc(at(1, 1, 1)), C);
    edgeLabel(ctx, p, view, 'r sin θ dφ', sc(at(1, 1, 0)), sc(at(1, 1, 1)), C);
    return;
  }

  // cylinder
  const s = st.cs;
  const z0 = -0.6;
  const z1 = 0.95;
  curve(range3(72, (t) => fromCylindrical(s, 2 * Math.PI * t, z0)), p.ink3, 1);
  curve(range3(72, (t) => fromCylindrical(s, 2 * Math.PI * t, z1)), p.ink3, 1);
  curve(range3(72, (t) => fromCylindrical(s, 2 * Math.PI * t, Z_BOX)), p.ink2, 1.2);
  for (const ph of [AZ + Math.PI / 2, AZ - Math.PI / 2]) polyline(ctx, [sc(fromCylindrical(s, ph, z0)), sc(fromCylindrical(s, ph, z1))], p.ink3, 1);
  const P = fromCylindrical(s, PHI_BOX, Z_BOX);
  polyline(ctx, [sc([0, 0, Z_BOX]), sc(P)], p.ink, 1.5);
  const sm = sc([P[0] / 2, P[1] / 2, Z_BOX]);
  L('s', sm[0], sm[1] - 12, p.ink);
  const at = (i: number, j: number, k: number) => fromCylindrical(s + i * d, PHI_BOX + j * d, Z_BOX + k * d);
  box(at);
  const C = sc(at(0.5, 0.5, 0.5));
  edgeLabel(ctx, p, view, 'ds', sc(at(0, 0, 0)), sc(at(1, 0, 0)), C);
  edgeLabel(ctx, p, view, 's dφ', sc(at(1, 0, 0)), sc(at(1, 1, 0)), C);
  edgeLabel(ctx, p, view, 'dz', sc(at(1, 1, 0)), sc(at(1, 1, 1)), C);
}
