// ProgressStore on IndexedDB. The whole fleet is one record, so every change is one atomic
// transaction: an interrupted write leaves the previous complete record.
import { openDB, type IDBPDatabase } from 'idb';
import { merge, readBoat } from './boat';
import { importInto, saveBoat, toBackup } from './fleet';
import type { Boat, ProgressStore, SaveResult, StoreStatus } from './types';

const DB = 'sailing-school';
const VERSION = 1;
const STORE = 'progress';
const FLEET = 'fleet';

class NewerData extends Error {}
class Timeout extends Error {}
const isNewer = (e: unknown) => e instanceof NewerData || (e as Error | null)?.name === 'VersionError';

/** Reads the stored record. `broken`: something in it could not be read and must be set aside. */
export function readRecord(raw: unknown): { fleet: Boat[]; broken: boolean; savedAt: number } {
  if (raw === undefined) return { fleet: [], broken: false, savedAt: 0 };
  const { schema, boats, savedAt } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (Number.isInteger(schema) && (schema as number) > 1) throw new NewerData();
  if (schema !== 1 || !Array.isArray(boats)) return { fleet: [], broken: true, savedAt: 0 };
  const fleet = boats.map(readBoat).filter((b) => b !== null);
  return { fleet, broken: fleet.length !== boats.length, savedAt: typeof savedAt === 'number' ? savedAt : 0 };
}

export interface LiveStore extends ProgressStore {
  /** Called when `status()` may have changed. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

/**
 * If the device cannot store, changes wait in memory and every later call tries again.
 * A call never takes much longer than `timeout`: some browsers leave requests hanging.
 */
export function createStore({ timeout = 4000, now = Date.now } = {}): LiveStore {
  let db: Promise<IDBPDatabase> | undefined;
  let stored: Boat[] = []; // what the device had the last time we could read it
  let pending: Boat[] = []; // changes that are not on the device yet
  const seen = new Set<string>(); // boats this page knows were stored or deleted
  let status: StoreStatus = { savedAt: 0, failing: false, readOnly: false, rescued: false };
  const listeners = new Set<() => void>();
  let queue: Promise<unknown> = Promise.resolve();

  const setStatus = (change: Partial<StoreStatus>) => {
    status = { ...status, ...change };
    for (const listener of listeners) listener();
  };
  const connect = () => {
    if (db) return db;
    const opening: Promise<IDBPDatabase> = openDB(DB, VERSION, {
      upgrade: (d) => void d.createObjectStore(STORE),
      blocking(_current, next, event) {
        // Another tab wants a newer version: let it through and ask for a refresh here.
        (event.target as IDBDatabase).close();
        if (db === opening) db = undefined;
        if (next !== null) setStatus({ readOnly: true });
      },
      terminated() {
        if (db === opening) db = undefined;
      },
    });
    db = opening;
    return opening;
  };
  const withTimeout = <T>(work: Promise<T>) => {
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Timeout()), timeout);
    });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };
  const join = (fleet: Boat[], boat: Boat) =>
    fleet.some((b) => b.id === boat.id)
      ? fleet.map((b) => (b.id === boat.id ? merge(b, boat) : b))
      : [...fleet, boat];
  /** What the player sees: the device plus whatever is still waiting. */
  const view = () => pending.reduce(join, stored);

  /** One transaction: read, add what waits, change, write only if something changed. */
  async function transact(change: (fleet: Boat[]) => Boat[], clear = false) {
    const tx = (await connect()).transaction(STORE, 'readwrite', { durability: 'strict' });
    // Handled here too, so that an abort is never an unhandled rejection.
    tx.done.catch(() => undefined);
    const raw: unknown = await tx.store.get(FLEET);
    const { fleet, broken, savedAt } = readRecord(raw);
    let next = fleet;
    const left: Boat[] = [];
    for (const boat of clear ? [] : pending) {
      const step = saveBoat(next, boat, seen.has(boat.id));
      next = step.fleet;
      if (step.result === 'full') left.push(boat);
    }
    next = change(next);
    const write = next !== fleet || broken;
    const at = write ? now() : savedAt;
    if (clear) await tx.store.clear();
    else if (broken) await tx.store.put(raw, `broken-${now()}`);
    if (write && !(clear && next.length === 0)) await tx.store.put({ schema: 1, boats: next, savedAt: at }, FLEET);
    await tx.done;
    return { next, left, savedAt: at, broken: broken && !clear };
  }

  // A late open must not keep the old connection alive.
  const disconnect = () => {
    db?.then((d) => d.close()).catch(() => undefined);
    db = undefined;
  };
  /** Phones drop connections in the background: try once more with a new one. */
  const attempt = async (change: (fleet: Boat[]) => Boat[], clear: boolean) => {
    try {
      return await withTimeout(transact(change, clear));
    } catch (error) {
      disconnect();
      if (error instanceof Timeout || isNewer(error)) throw error;
      return withTimeout(transact(change, clear));
    }
  };

  /** Runs one change at a time. Resolves to false when the device did not take it. */
  function run(change: (fleet: Boat[]) => Boat[], clear = false): Promise<boolean> {
    const work = async () => {
      if (status.readOnly) return false;
      try {
        const done = await attempt(change, clear);
        stored = done.next;
        pending = done.left;
        for (const b of stored) seen.add(b.id);
        setStatus({
          failing: pending.length > 0,
          savedAt: done.savedAt,
          ...(done.broken && { rescued: true }),
        });
        return true;
      } catch (error) {
        disconnect();
        setStatus(isNewer(error) ? { readOnly: true } : { failing: true });
        return false;
      }
    };
    const result = queue.then(work);
    queue = result;
    return result;
  }

  return {
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async list() {
      await run((fleet) => fleet);
      return view();
    },
    async load(id) {
      await run((fleet) => fleet);
      return view().find((b) => b.id === id) ?? null;
    },
    async save(boat) {
      let result: SaveResult = 'memory';
      const ok = await run((fleet) => {
        const step = saveBoat(fleet, boat, seen.has(boat.id));
        result = step.result;
        return step.fleet;
      });
      if (ok) return result;
      const here = saveBoat(view(), boat, seen.has(boat.id));
      if (here.result !== 'saved') return here.result;
      pending = join(pending, boat);
      return 'memory';
    },
    async remove(id) {
      const ok = await run((fleet) => (fleet.some((b) => b.id === id) ? fleet.filter((b) => b.id !== id) : fleet));
      if (!ok && seen.has(id)) throw new Error('not removed');
      pending = pending.filter((b) => b.id !== id);
      seen.add(id);
    },
    async removeAll() {
      const gone = view();
      // Without the device we cannot know what is on it, so we never claim that it is gone.
      if (!(await run(() => [], true))) throw new Error('not removed');
      for (const b of gone) seen.add(b.id);
      pending = [];
    },
    async exportBackup() {
      await run((fleet) => fleet);
      return toBackup(view());
    },
    async importBackup(text) {
      let outcome = importInto([], text);
      if (outcome.result.status !== 'ok') return outcome.result;
      const ok = await run((fleet) => (outcome = importInto(fleet, text)).fleet);
      if (!ok) {
        outcome = importInto(view(), text);
        // Restoring brings a deleted boat back on purpose.
        for (const b of outcome.fleet) if (!stored.some((s) => s.id === b.id)) seen.delete(b.id);
        pending = outcome.fleet.reduce(join, pending);
      }
      return outcome.result;
    },
  };
}
