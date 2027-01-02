// "Catch the buoys" (docs/games/wind-buoys.md): logic only. The screen is src/island/Game.tsx.
// Deterministic on one engine. Math.sin may differ in the last bit between browsers,
// so a replay is never compared across devices.
import type { AgeBand } from '../../content/types';
import type { SkillId } from '../../progress/types';
import { random } from '../clock';
import type { GameModule } from '../types';
import { NO_GO, clamp, drive, idealBoom, norm, sailState } from './physics';

export type Mode = 'steer' | 'trim' | 'full';
export interface WindConfig {
  band: AgeBand;
  mode: Mode;
}

/** Map of 360 × 440, like the prototype. Start is x, y, heading. */
export interface Course {
  start: readonly [number, number, number];
  buoys: readonly (readonly [number, number])[];
  speed: number; // map units per second at full push
  shift: number; // the wind swings up to this many degrees
}
const COURSES: Record<AgeBand, Course> = {
  kids: { start: [50, 330, 90], buoys: [[290, 330], [85, 175], [105, 395]], speed: 40, shift: 0 },
  teens: { start: [40, 375, 90], buoys: [[200, 375], [180, 85], [315, 345]], speed: 46, shift: 0 },
  adults: { start: [40, 375, 90], buoys: [[200, 375], [180, 85], [315, 345]], speed: 46, shift: 12 },
};
const STEER: Course = { start: [60, 330, 60], buoys: [[280, 330], [90, 200]], speed: 40, shift: 0 };
/** Headings off the wind for the sail stage: beam reach, close hauled, run (170°, not dead downwind, so the sail side stays clear). */
export const TRIM_HEADINGS = [90, 55, 170] as const;

export const BUOY_RADIUS = 24;
export const EDGE = { left: 14, right: 346, top: 24, bottom: 426 };
/** Stuck in the no-go zone this long: the "Unstick" help appears. */
export const STUCK_AFTER = 1.2;
/** The sail stage counts a trim held still this long. */
export const HOLD = 1.2;
const TURN = 75; // degrees per second at speed
const STEERAGE = 0.35; // from this speed on the rudder bites fully
const SHEET = 45; // sail degrees per second
const BOOM_MIN = 8;
const BOOM_MAX = 85;

export type WindEvent = 'buoy' | 'trimOk' | 'tack' | 'gybe' | 'crash' | 'done';

export interface WindInput {
  steer: number; // -1 left .. 1 right
  sheet: number; // -1 in .. 1 out
  /** The three steps before a gybe, in order: shout, duck, sheet. */
  call?: 0 | 1 | 2;
  unstick?: boolean;
}

export interface WindState {
  readonly config: WindConfig;
  readonly course: Course;
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly wind: number; // where the wind comes from, 0 = top of the map
  readonly phase: number; // of the wind swing, from the seed
  readonly speed: number; // 0..1
  readonly boom: number;
  /** Last angle off the wind that was not exactly on the wind line: tells a tack from a gybe. */
  readonly side: number;
  readonly next: number; // buoy or trim heading to reach
  readonly hold: number;
  readonly prep: readonly [boolean, boolean, boolean];
  readonly stuck: number;
  readonly edge: boolean;
  readonly done: boolean;
  /** What happened in this step only. */
  readonly events: readonly WindEvent[];
  readonly shown: readonly SkillId[];
}

const NO_PREP = [false, false, false] as const;

const show = (shown: readonly SkillId[], skill: SkillId) => (shown.includes(skill) ? shown : [...shown, skill]);

/** Angle off the wind, signed by the side the wind comes from. */
export const offWind = (s: WindState) => norm(s.heading - s.wind);

function create({ band, mode }: WindConfig, seed: number): WindState {
  const course = mode === 'full' ? COURSES[band] : STEER;
  const [x, y, heading] = course.start;
  return {
    config: { band, mode },
    course,
    t: 0,
    x,
    y,
    heading: mode === 'trim' ? TRIM_HEADINGS[0] : heading,
    wind: 0,
    phase: course.shift ? random(seed)[0] * 2 * Math.PI : 0,
    speed: 0.4,
    boom: mode === 'trim' ? 80 : 40,
    side: norm(heading),
    next: 0,
    hold: 0,
    prep: NO_PREP,
    stuck: 0,
    edge: false,
    done: false,
    events: [],
    shown: [],
  };
}

function finish(s: WindState, events: WindEvent[]): Pick<WindState, 'done' | 'shown'> {
  events.push('done');
  return { done: true, shown: show(s.shown, s.config.mode === 'full' ? 'route' : s.config.mode) };
}

function trimStep(s: WindState, input: WindInput, dt: number): WindState {
  const events: WindEvent[] = [];
  const boom = clamp(s.boom + input.sheet * SHEET * dt, BOOM_MIN, BOOM_MAX);
  const twa = Math.abs(s.heading);
  const speed = s.speed + (drive(twa, boom) - s.speed) * dt;
  let hold = !input.sheet && sailState(twa, boom) === 'good' ? s.hold + dt : 0;
  let { next } = s;
  let end = {};
  if (hold > HOLD) {
    events.push('trimOk');
    hold = 0;
    if (next + 1 < TRIM_HEADINGS.length) next++;
    else end = finish(s, events);
  }
  return { ...s, t: s.t + dt, boom, speed, hold, next, heading: TRIM_HEADINGS[next] ?? s.heading, events, ...end };
}

function unstick(s: WindState): WindState {
  const side = Math.sign(s.side) || 1;
  const heading = norm(s.wind + side * 62);
  return { ...s, heading, side: side * 62, boom: idealBoom(62), speed: 0.12, stuck: 0, events: [] };
}

function step(state: WindState, raw: WindInput, dt: number): WindState {
  if (state.done) return state.events.length ? { ...state, events: [] } : state;
  const input = { ...raw, steer: clamp(raw.steer || 0, -1, 1), sheet: clamp(raw.sheet || 0, -1, 1) };
  let s = state;
  if (input.unstick && s.stuck > STUCK_AFTER) s = unstick(s);
  if (input.call !== undefined && (input.call === 0 || s.prep[input.call - 1])) {
    const prep = s.prep.map((done, n) => done || n === input.call) as unknown as WindState['prep'];
    s = { ...s, prep, boom: input.call === 2 ? Math.min(s.boom, 30) : s.boom };
  }
  if (s.config.mode === 'trim') return trimStep(s, input, dt);

  const c = s.course;
  const events: WindEvent[] = [];
  const t = s.t + dt;
  const wind = c.shift * Math.sin(t / 9 + s.phase);
  let boom = clamp(s.boom + input.sheet * SHEET * dt, BOOM_MIN, BOOM_MAX);
  // The rudder bites with speed, and not at all when the boat stands still.
  const heading = norm(s.heading + input.steer * TURN * clamp(s.speed / STEERAGE, 0, 1) * dt);
  const a = norm(heading - wind);
  const twa = Math.abs(a);
  if (s.config.mode === 'steer') boom = idealBoom(twa);
  let { speed, prep } = s;
  if (s.side && a && Math.sign(a) !== Math.sign(s.side)) {
    if (Math.abs(s.side) > 90) {
      // The stern crossed the wind. Without the three steps the boom slams across.
      if (prep.every(Boolean)) events.push('gybe');
      else {
        speed = 0.06;
        events.push('crash');
      }
      prep = NO_PREP;
    } else events.push('tack');
  }
  if (twa < 135) prep = NO_PREP;
  const target = drive(twa, boom);
  speed += (target - speed) * (target > speed ? 1 : twa < NO_GO ? 0.45 : 0.7) * dt;
  if (speed < 0.015) speed = 0;
  const r = (heading * Math.PI) / 180;
  const nx = s.x + Math.sin(r) * speed * c.speed * dt;
  const ny = s.y - Math.cos(r) * speed * c.speed * dt;
  // The edge holds the boat where it is. Sliding along it would carry a boat straight into the wind.
  const edge = nx < EDGE.left || nx > EDGE.right || ny < EDGE.top || ny > EDGE.bottom;
  const x = edge ? s.x : nx;
  const y = edge ? s.y : ny;
  if (edge) speed = Math.min(speed, STEERAGE);
  let { next, shown } = s;
  for (const e of events) if (e === 'tack' || e === 'gybe') shown = show(shown, e);
  let end = {};
  const buoy = c.buoys[next];
  if (buoy && Math.hypot(buoy[0] - x, buoy[1] - y) < BUOY_RADIUS) {
    events.push('buoy');
    next++;
    if (next === c.buoys.length) end = finish({ ...s, shown }, events);
  }
  return {
    ...s,
    t,
    wind,
    boom,
    heading,
    side: a || s.side,
    speed,
    prep,
    x,
    y,
    edge,
    stuck: twa < NO_GO && speed < 0.08 ? s.stuck + dt : 0,
    next,
    shown,
    events,
    ...end,
  };
}

export const wind: GameModule<WindState, WindInput, WindConfig> = {
  id: 'wind',
  create,
  step,
  skills: (s) => [...s.shown],
};
