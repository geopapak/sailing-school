// The exercises of the wind lessons (prototype wind-island-2027-01). Pure logic: no screen, no clock,
// no chance, and no state is ever changed in place. The sail physics are the game's own.
// The wind blows from the top (0°) unless said.
import type { AgeBand } from '../content/types';
import { NO_GO, clamp, drive, idealBoom, norm, sailState } from '../games/wind/physics';

const TURN = 75; // degrees per second at speed
const SHEET = 45; // sail degrees per second
const STEERAGE = 0.35;
/** Stuck, or a sail held right, for this long. */
const HOLD = 1.2;
const BOOM = [8, 85] as const;
const turn360 = (a: number) => ((a % 360) + 360) % 360;
const add = <T>(list: readonly T[], item: T) => (list.includes(item) ? list : [...list, item]);

/* ---------- W1: an arrow and three signs ---------- */
export type SignId = 'flag' | 'water' | 'feel' | 'vane';
export interface Sign {
  id: SignId;
  to: number; // the way it streams
  odd?: boolean; // it tells something else: a building or the boat's own speed bends its wind
}
export interface Arrow {
  wind: number; // where it comes from
  at: number; // where the arrow points
  signs: readonly Sign[];
  done: boolean;
}
const SIGNS: Record<AgeBand, Omit<Arrow, 'done'>> = {
  kids: { wind: 0, at: 60, signs: [{ id: 'flag', to: 180 }, { id: 'water', to: 180 }, { id: 'feel', to: 180 }] },
  teens: { wind: 180, at: 150, signs: [{ id: 'flag', to: 50, odd: true }, { id: 'water', to: 0 }, { id: 'feel', to: 0 }] },
  adults: { wind: 45, at: 75, signs: [{ id: 'flag', to: 225 }, { id: 'water', to: 225 }, { id: 'vane', to: 190, odd: true }] },
};
const SIGN_RANGE = 22.5;
export const arrow = (band: AgeBand): Arrow => ({ ...SIGNS[band], done: false });
export const agrees = (s: Arrow, sign: Sign) => Math.abs(norm(s.at - sign.to)) <= SIGN_RANGE;
/** `over`: the turn has ended. Passing by the right place never counts. */
export function turnArrow(s: Arrow, to: number, over: boolean): Arrow {
  if (s.done) return s;
  const next = { ...s, at: turn360(to) };
  const found = over && next.signs.every((x) => x.odd || agrees(next, x));
  return found ? { ...next, at: turn360(s.wind + 180), done: true } : next;
}

/* ---------- W2, and W3 for adults: a full circle ---------- */
export type Point = 'zone' | 'close' | 'beam' | 'broad' | 'run';
export const point = (twa: number): Point =>
  twa < NO_GO ? 'zone' : twa < 67.5 ? 'close' : twa < 112.5 ? 'beam' : twa < 157.5 ? 'broad' : 'run';
export type Tack = 'port' | 'starboard';
/** Wind from the right of the boat: starboard tack. Dead downwind the boom decides, so the last side stays. */
export function tackOf(h: number, last: Tack): Tack {
  const a = norm(h);
  return a === 0 || Math.abs(a) === 180 ? last : a < 0 ? 'starboard' : 'port';
}

/** The headings passed on the way, so that a fast finger misses none. */
function between(from: number, to: number, step: number) {
  const d = norm(to - from);
  const n = Math.max(1, Math.ceil(Math.abs(d) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + (d * i) / n);
}

export interface Circle {
  h: number;
  seen: readonly number[]; // pieces of 15°
  done: boolean;
}
export const PIECE = 15;
export const isDead = (piece: number) => Math.abs(norm(piece * PIECE + PIECE / 2)) < NO_GO;
export const circle = (): Circle => ({ h: 90, seen: [], done: false });
export function turnCircle(s: Circle, to: number): Circle {
  const seen = between(s.h, to, PIECE).reduce((all, h) => add(all, Math.floor(turn360(h) / PIECE)), s.seen);
  const inside = seen.filter(isDead).length;
  return { h: turn360(to), seen, done: s.done || (inside >= 4 && seen.length - inside >= 6) };
}

export interface Sides {
  h: number;
  side: Tack;
  seen: readonly string[]; // 'port beam'
  done: boolean;
}
export const sides = (): Sides => ({ h: 90, side: 'port', seen: ['port beam'], done: false });
export function turnSides(s: Sides, to: number): Sides {
  let { side, seen } = s;
  for (const h of between(s.h, to, 5).slice(1)) {
    side = tackOf(h, side);
    const p = point(Math.abs(norm(h)));
    if (p !== 'zone') seen = add(seen, `${side} ${p}`);
  }
  return { h: turn360(to), side, seen, done: s.done || seen.length === 8 };
}

/* ---------- W3: harbours ---------- */
export type HarbourId = 'lighthouse' | 'rock' | 'pier' | 'mill';
export interface Harbour {
  id: HarbourId;
  at: number;
}
export interface Harbours {
  list: readonly Harbour[];
  h: number;
  going: Harbour | null;
  p: number; // 0..1 of the way
  at: Harbour | null;
  seen: readonly HarbourId[];
  say: Point | 'off' | null;
  done: boolean;
}
const SMALL: readonly Harbour[] = [{ id: 'lighthouse', at: 50 }, { id: 'rock', at: -90 }, { id: 'pier', at: 180 }];
const HARBOURS: Record<AgeBand, readonly Harbour[]> = {
  kids: SMALL,
  teens: [...SMALL.slice(0, 2), { id: 'mill', at: 135 }, { id: 'pier', at: 180 }],
  adults: SMALL, // they have `sides` instead
};
const TRIP = 1.6; // seconds
export const harbours = (band: AgeBand): Harbours => ({
  list: HARBOURS[band], h: 0, going: null, p: 0, at: null, seen: [], say: null, done: false,
});
export function aim(s: Harbours, to: number): Harbours {
  if (s.going) return s;
  const h = norm(to);
  return { ...s, h, at: null, p: 0, say: Math.abs(h) < NO_GO ? 'zone' : null };
}
export function leave(s: Harbours): Harbours {
  if (s.going) return s;
  const going = s.list.find((x) => Math.abs(norm(s.h - x.at)) <= 12);
  if (going) return { ...s, h: norm(going.at), going, p: 0, say: null };
  return { ...s, say: Math.abs(s.h) < NO_GO ? 'zone' : 'off' };
}
export function sailOn(s: Harbours, dt: number): Harbours {
  if (!s.going) return s;
  const p = Math.min(1, s.p + dt / TRIP);
  if (p < 1) return { ...s, p };
  const seen = add(s.seen, s.going.id);
  return { ...s, p, at: s.going, going: null, seen, say: point(Math.abs(s.going.at)), done: seen.length === s.list.length };
}

/* ---------- W4: trim, then stop from a run ---------- */
/** What the player, or «show me», holds: -1, 0 or 1. */
export interface Hands {
  steer: number;
  sheet: number;
  unstick?: boolean;
}
export interface Trim {
  h: number;
  boom: number;
  speed: number;
  way: number; // sailed, for the water that runs past
  luffed: boolean;
  hold: number;
  done: boolean;
}
export const trim = (): Trim => ({ h: 90, boom: 18, speed: 0.35, way: 0, luffed: false, hold: 0, done: false });
export function stepTrim(s: Trim, dt: number, { sheet }: Hands): Trim {
  const boom = clamp(s.boom + sheet * SHEET * dt, ...BOOM);
  const speed = s.speed + (drive(s.h, boom) - s.speed) * dt;
  const state = sailState(s.h, boom);
  const luffed = s.luffed || state === 'luff';
  const hold = luffed && !sheet && state === 'good' ? s.hold + dt : 0;
  return { ...s, boom, speed, way: s.way + speed * dt, luffed, hold, done: s.done || hold > HOLD };
}
export function trimSay(s: Trim) {
  const state = sailState(s.h, s.boom);
  return state === 'good' ? 'right' : state === 'tight' ? 'tight' : 'luffing';
}

export interface Stop {
  h: number;
  boom: number;
  speed: number;
  way: number;
  eased: boolean; // let the sail out where it only pushes more
  empties: number; // the widest angle where a sail let out loses all its wind
  done: boolean;
}
/** The bigger the boat, the earlier the shrouds hold its boom: from 13 on it has to point closer to stop. */
const EMPTIES: Record<AgeBand, number> = { kids: 90, teens: 76, adults: 76 };
/** Past that angle the sail always keeps this much push. */
const LEFT = 0.25;
/** So close to the wind line the next turn is a gybe. The exercise starts just short of it. */
const GYBE = 175;
export const stop = (band: AgeBand): Stop => ({
  h: 172, boom: 82, speed: 0.75, way: 0, eased: false, empties: EMPTIES[band], done: false,
});
export function stepStop(s: Stop, dt: number, { steer, sheet }: Hands): Stop {
  const h = clamp(s.h + steer * 50 * clamp(s.speed / STEERAGE, 0, 1) * dt, 20, 179);
  const boom = clamp(s.boom + sheet * SHEET * dt, ...BOOM);
  const target = h > s.empties ? Math.max(LEFT, drive(h, boom)) : drive(h, boom);
  const speed = s.speed + (target - s.speed) * (target > s.speed ? 1 : 0.7) * dt;
  return {
    ...s,
    h,
    boom,
    speed,
    way: s.way + speed * dt,
    eased: h > s.empties && (s.eased || sheet > 0),
    // Stopped the right way: outside the no-go zone, with a sail that has let the wind go.
    done: s.done || (h >= NO_GO && h <= s.empties && speed < 0.12 && sailState(h, boom) === 'luff'),
  };
}
export function stopSay(s: Stop) {
  if (s.h < NO_GO) return 'zone';
  if (s.h > GYBE) return 'gybe'; // turned toward the boom
  const empty = sailState(s.h, s.boom) === 'luff';
  if (s.h > s.empties) return s.eased || empty ? 'pushing' : null;
  return empty ? 'slowing' : null;
}

/* ---------- W5, first: upwind ---------- */
export const CHART = { w: 360, h: 340, buoy: [180, 52], start: [180, 304, 60], speed: 62, near: 26 } as const;
export interface Upwind {
  x: number;
  y: number;
  h: number;
  speed: number;
  side: number; // last heading that was not exactly on the wind line
  track: readonly (readonly [number, number])[];
  stuck: number;
  tacks: number;
  note: number; // seconds left of «tack!»
  edge: boolean;
  done: boolean;
}
export function upwind(): Upwind {
  const [x, y, h] = CHART.start;
  return { x, y, h, speed: 0.45, side: h, track: [[x, y]], stuck: 0, tacks: 0, note: 0, edge: false, done: false };
}
export function stepUpwind(s: Upwind, dt: number, { steer, unstick }: Hands): Upwind {
  if (s.done) return s;
  if (unstick) {
    const h = (Math.sign(s.side) || 1) * 62;
    return { ...s, h, side: h, speed: 0.15, stuck: 0 };
  }
  const h = norm(s.h + steer * TURN * clamp(s.speed / STEERAGE, 0, 1) * dt);
  const twa = Math.abs(h);
  const tacked = h !== 0 && Math.sign(h) !== Math.sign(s.side) && Math.abs(s.side) < 90;
  const target = drive(twa, idealBoom(twa));
  let speed = s.speed + (target - s.speed) * (target > s.speed ? 1 : twa < NO_GO ? 0.45 : 0.7) * dt;
  if (speed < 0.015) speed = 0;
  const r = (h * Math.PI) / 180;
  const nx = s.x + Math.sin(r) * speed * CHART.speed * dt;
  const ny = s.y - Math.cos(r) * speed * CHART.speed * dt;
  // The edge holds the boat where it is. Sliding along it would carry a boat straight into the wind.
  const edge = nx < 16 || nx > CHART.w - 16 || ny < 24 || ny > CHART.h - 16;
  const [x, y] = edge ? [s.x, s.y] : [nx, ny];
  if (edge) speed = Math.min(speed, STEERAGE);
  const last = s.track.at(-1)!;
  return {
    x,
    y,
    h,
    speed,
    edge,
    side: h || s.side,
    track: Math.hypot(x - last[0], y - last[1]) > 5 ? [...s.track, [x, y]] : s.track,
    stuck: twa < NO_GO && speed < 0.08 ? s.stuck + dt : 0,
    tacks: s.tacks + (tacked ? 1 : 0),
    note: tacked ? 2 : Math.max(0, s.note - dt),
    done: Math.hypot(x - CHART.buoy[0], y - CHART.buoy[1]) < CHART.near,
  };
}
const bearing = (s: Upwind) => norm((Math.atan2(CHART.buoy[0] - s.x, s.y - CHART.buoy[1]) * 180) / Math.PI);
export function upwindSay(s: Upwind) {
  if (s.stuck > HOLD) return 'stuck';
  if (s.note > 0) return 'tack';
  if (s.edge) return 'edge';
  if (Math.abs(s.h) < NO_GO) return 'zone';
  return Math.abs(bearing(s)) < NO_GO - 3 ? 'straight' : null;
}

/* ---------- W5, second: the two manoeuvres ---------- */
export type Manoeuvre = 'tack' | 'gybe';
/** One manoeuvre from 0 to 1: heading, and the sail angle on the screen. */
export function manoeuvre(kind: Manoeuvre, p: number) {
  const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2;
  const from = kind === 'tack' ? 50 : 135;
  const h = kind === 'tack' ? from - 2 * from * e : from + (360 - 2 * from) * e;
  const twa = Math.abs(norm(h));
  if (kind === 'tack') {
    // The sail empties and drifts over.
    const side = norm(h) < 0 ? -1 : 1;
    return { h, boom: -side * Math.min(idealBoom(twa), twa), flap: twa < NO_GO };
  }
  // The boom stays out until the stern is through, then flies.
  const open = idealBoom(twa);
  return { h, boom: -open + 2 * open * clamp((p - 0.47) / 0.06, 0, 1), flap: false };
}
/** The way sailed, around its own middle. */
export function path(kind: Manoeuvre, n = 40): readonly (readonly [number, number])[] {
  let x = 0;
  let y = 0;
  const all = Array.from({ length: n + 1 }, (_, i) => {
    const r = (manoeuvre(kind, i / n).h * Math.PI) / 180;
    const here = [x, y] as const;
    x += Math.sin(r) * 5;
    y -= Math.cos(r) * 5;
    return here;
  });
  const middle = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const [cx, cy] = [middle(all.map((p) => p[0])), middle(all.map((p) => p[1]))];
  return all.map(([a, b]) => [a - cx, b - cy] as const);
}

/* ---------- W5, third: before the gybe ---------- */
export type Call = 'shout' | 'duck' | 'sheet';
export interface Calls {
  said: readonly Call[];
  first: boolean; // something was pressed before telling the others
  swing: number; // 0..1, the boom goes over when all three are done
  done: boolean;
}
export const calls = (): Calls => ({ said: [], first: false, swing: 0, done: false });
/** Telling the others comes first. Sheet and ducking may come in either order: the coach decides if one is better. */
export const call = (s: Calls, k: Call): Calls =>
  k !== 'shout' && !s.said.includes('shout') ? { ...s, first: true } : { ...s, first: false, said: add(s.said, k) };
export function stepCalls(s: Calls, dt: number): Calls {
  if (s.said.length < 3 || s.done) return s;
  const swing = Math.min(1, s.swing + dt / 0.9);
  return { ...s, swing, done: swing === 1 };
}

/* ---------- «Show me»: plays an exercise once ---------- */
export const pilot = {
  trim: (s: Trim): Hands => ({
    steer: 0,
    sheet: !s.luffed ? 1 : sailState(s.h, s.boom) === 'luff' ? -1 : 0,
  }),
  stop: (s: Stop): Hands => ({ steer: s.h > s.empties - 8 ? -0.6 : 0, sheet: s.h > 100 ? 0 : 1 }),
  upwind: (s: Upwind): Hands => {
    if (s.stuck > HOLD) return { steer: 0, sheet: 0, unstick: true };
    const b = bearing(s);
    const side = Math.sign(s.side);
    const other = -side * 52;
    // Tack when the buoy can be reached on the other side, or before the edge.
    const lay = Math.abs(norm(b - other)) < 6 || (Math.sign(b) === -side && Math.abs(b) >= 50);
    const far = Math.abs(s.x - 180) > 95 && Math.sign(s.x - 180) === side;
    const goal = lay || far ? other : side * 52;
    const to = Math.abs(b) >= 48 && Math.sign(b) === Math.sign(goal) ? b : goal;
    return { steer: clamp(norm(to - s.h) / 8, -1, 1), sheet: 0 };
  },
};
