import { BANDS } from '../content/types';
import { BOAT_NAMES, DEADLINES, MAX_GOALS, SAIL_COLORS, type Boat } from './types';

/** Most entries accepted per record, so that six full boats still fit in one backup. */
export const CAPS = { skills: 100, concepts: 150, reached: 100, best: 50 } as const;
const LATEST = 4e12; // year 2096: a later time is a broken clock or a forged file

const ID = /^[a-z][a-z0-9.-]{0,39}$/;
const isId = (v: unknown): v is string =>
  typeof v === 'string' && ID.test(v) && v !== 'constructor' && v !== 'prototype';
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const time = (v: unknown) => (Number.isSafeInteger(v) && (v as number) > 0 && (v as number) < LATEST ? (v as number) : 0);
const oneOf = <T extends string>(list: readonly T[], v: unknown, other: T): T => list.find((x) => x === v) ?? other;

function record<T>(value: unknown, cap: number, read: (v: unknown) => T | undefined): Record<string, T> {
  const out: [string, T][] = [];
  for (const [id, v] of Object.entries(isObject(value) ? value : {})) {
    const entry = isId(id) && out.length < cap ? read(v) : undefined;
    if (entry !== undefined) out.push([id, entry]);
  }
  return Object.fromEntries(out); // defines keys, never walks the prototype
}
const at = (v: unknown) => (isObject(v) ? { at: time(v.at) } : undefined);

export function newBoat(id: string, now: number): Boat {
  return {
    id,
    schema: 1,
    band: '',
    name: BOAT_NAMES[0],
    sail: SAIL_COLORS[0],
    prefs: { brief: true, sound: false },
    goals: [],
    updated: now,
    skills: {},
    concepts: {},
    reached: {},
    best: {},
  };
}

/** Rebuilds a boat from data we do not trust. Nothing is copied that is not listed here. */
export function readBoat(value: unknown): Boat | null {
  if (!isObject(value) || value.schema !== 1) return null;
  if (typeof value.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.id)) return null;
  const prefs = isObject(value.prefs) ? value.prefs : {};
  const goals: Boat['goals'] = [];
  for (const g of Array.isArray(value.goals) ? value.goals.slice(0, 20) : [])
    if (isObject(g) && isId(g.id) && goals.length < MAX_GOALS && !goals.some((x) => x.id === g.id))
      goals.push({ id: g.id, when: oneOf(DEADLINES, g.when, 'none') });
  return withoutReached({
    id: value.id,
    schema: 1,
    band: oneOf(['', ...BANDS], value.band, ''),
    name: oneOf(BOAT_NAMES, value.name, BOAT_NAMES[0]),
    sail: oneOf(SAIL_COLORS, value.sail, SAIL_COLORS[0]),
    prefs: { brief: prefs.brief !== false, sound: prefs.sound === true },
    goals,
    updated: time(value.updated),
    skills: record(value.skills, CAPS.skills, at),
    concepts: record(value.concepts, CAPS.concepts, (v) =>
      isObject(v) ? { ok: v.ok === true, ever: v.ever === true || v.ok === true, at: time(v.at) } : undefined,
    ),
    reached: record(value.reached, CAPS.reached, at),
    best: record(value.best, CAPS.best, (v) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e9 ? Math.round(v * 1000) / 1000 || undefined : undefined,
    ),
  });
}

/** A reached goal leaves the active goals and does not come back undone. */
const withoutReached = (b: Boat): Boat => ({ ...b, goals: b.goals.filter((g) => !Object.hasOwn(b.reached, g.id)) });

function union<T>(a: Record<string, T>, b: Record<string, T>, both: (x: T, y: T) => T): Record<string, T> {
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return Object.fromEntries(
    ids.map((id) => {
      if (!Object.hasOwn(a, id)) return [id, b[id]!];
      return [id, Object.hasOwn(b, id) ? both(a[id]!, b[id]!) : a[id]!];
    }),
  );
}
const settings = ({ band, name, sail, prefs, goals, updated }: Boat) => ({
  band,
  name,
  sail,
  prefs: { brief: prefs.brief, sound: prefs.sound },
  goals: goals.map(({ id, when }) => ({ id, when })),
  updated,
});
/** A total order, so that equal times give the same answer on every device. */
const newer = (a: Boat, b: Boat) =>
  a.updated > b.updated || (a.updated === b.updated && JSON.stringify(settings(a)) >= JSON.stringify(settings(b)));
const first = (x: { at: number }, y: { at: number }) => (x.at <= y.at ? x : y);

/** Joins two copies of one boat. Order and repetition do not matter, and nothing learned is lost. */
export function merge(a: Boat, b: Boat): Boat {
  if (a.id !== b.id) throw new Error('merge: different boats');
  return withoutReached({
    id: a.id,
    schema: 1,
    ...settings(newer(a, b) ? a : b),
    skills: union(a.skills, b.skills, first),
    concepts: union(a.concepts, b.concepts, (x, y) => {
      // Same moment, different answers: keep the wrong one, so it is offered for review.
      const last = x.at !== y.at ? (x.at > y.at ? x : y) : x.ok ? y : x;
      return { ok: last.ok, ever: x.ever || y.ever, at: last.at };
    }),
    reached: union(a.reached, b.reached, first),
    best: union(a.best, b.best, Math.min),
  });
}

/** Changes settings. Works with a wrong clock too: an edit is always later than what it edits. */
export const edit = (
  boat: Boat,
  change: Partial<Pick<Boat, 'band' | 'name' | 'sail' | 'prefs' | 'goals'>>,
  now: number,
): Boat => withoutReached({ ...boat, ...change, updated: Math.max(now, boat.updated + 1) });

export const earnSkill = (boat: Boat, id: string, now: number): Boat =>
  Object.hasOwn(boat.skills, id) ? boat : { ...boat, skills: { ...boat.skills, [id]: { at: now } } };

export function answer(boat: Boat, id: string, ok: boolean, now: number): Boat {
  const old = Object.hasOwn(boat.concepts, id) ? boat.concepts[id] : undefined;
  const entry = { ok, ever: ok || !!old?.ever, at: Math.max(now, (old?.at ?? 0) + 1) };
  return { ...boat, concepts: { ...boat.concepts, [id]: entry } };
}

export const reachGoal = (boat: Boat, id: string, now: number): Boat =>
  Object.hasOwn(boat.reached, id) ? boat : withoutReached({ ...boat, reached: { ...boat.reached, [id]: { at: now } } });

export const setBest = (boat: Boat, id: string, value: number): Boat =>
  Object.hasOwn(boat.best, id) && boat.best[id]! <= value ? boat : { ...boat, best: { ...boat.best, [id]: value } };
