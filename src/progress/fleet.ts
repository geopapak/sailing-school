// Rules for the list of boats on this device. Pure: the stores only read and write the list.
import { CAPS, merge, readBoat } from './boat';
import { MAX_BOATS, type Boat, type ImportResult, type SaveResult } from './types';

const FORMAT = 'sailing-school-backup';
export const MAX_BACKUP_BYTES = 200_000;

/** `known`: this page has already seen the boat stored, so if it is missing, someone deleted it. */
export function saveBoat(fleet: Boat[], boat: Boat, known: boolean): { fleet: Boat[]; result: SaveResult } {
  const old = fleet.find((b) => b.id === boat.id);
  if (!old && known) return { fleet, result: 'removed' };
  if (!old && fleet.length >= MAX_BOATS) return { fleet, result: 'full' };
  const saved = old ? merge(old, boat) : boat;
  return { fleet: [saved, ...fleet.filter((b) => b !== old)], result: 'saved' };
}

export const toBackup = (fleet: Boat[]): string => JSON.stringify({ app: FORMAT, schema: 1, boats: fleet });

/** Null means the text is not ours. */
function readBackup(text: string): Boat[] | 'newer' | null {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { app, schema, boats } = data as Record<string, unknown>;
  if (app !== FORMAT || !Number.isInteger(schema) || (schema as number) < 1) return null;
  if ((schema as number) > 1) return 'newer';
  if (!Array.isArray(boats)) return null;
  const out = new Map<string, Boat>();
  for (const raw of boats as unknown[]) {
    const boat = readBoat(raw);
    if (!boat) continue;
    const twin = out.get(boat.id);
    out.set(boat.id, twin ? merge(twin, limit(twin, boat)) : boat);
  }
  return out.size ? [...out.values()] : null;
}

/** Drops incoming entries that do not fit, so that a file can never push out what we already have. */
function limit(mine: Boat, incoming: Boat): Boat {
  const out = { ...incoming };
  const trim = <T>(own: Record<string, T>, theirs: Record<string, T>, cap: number) => {
    let room = cap - Object.keys(own).length;
    return Object.fromEntries(Object.entries(theirs).filter(([id]) => Object.hasOwn(own, id) || room-- > 0));
  };
  out.skills = trim(mine.skills, incoming.skills, CAPS.skills);
  out.concepts = trim(mine.concepts, incoming.concepts, CAPS.concepts);
  out.reached = trim(mine.reached, incoming.reached, CAPS.reached);
  out.best = trim(mine.best, incoming.best, CAPS.best);
  return out;
}

/** Restoring joins: what is already here stays. Any other result leaves the fleet as it was. */
export function importInto(fleet: Boat[], text: string): { fleet: Boat[]; result: ImportResult } {
  if (text.length > MAX_BACKUP_BYTES || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES)
    return { fleet, result: { status: 'too-large' } };
  const boats = readBackup(text);
  if (boats === 'newer') return { fleet, result: { status: 'newer' } };
  if (!boats) return { fleet, result: { status: 'not-ours' } };
  const here = new Set(fleet.map((b) => b.id));
  const joined = fleet.map((b) => {
    const copy = boats.find((x) => x.id === b.id);
    return copy ? merge(b, limit(b, copy)) : b;
  });
  const extra = boats.filter((b) => !here.has(b.id));
  const added = extra.slice(0, Math.max(0, MAX_BOATS - fleet.length));
  return {
    fleet: [...joined, ...added],
    result: { status: 'ok', total: boats.length, came: boats.length - extra.length + added.length },
  };
}
