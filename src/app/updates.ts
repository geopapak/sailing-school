// New versions. Nothing reloads on its own: the library would reload every open tab.
import { registerSW } from 'virtual:pwa-register';

export type UpdateState =
  | 'none'
  | 'ready' // a new version waits
  | 'updating'
  | 'failed'
  | 'other' // another window changed the version; this page is the old one
  | 'done'; // this page just started with the new version

const KEY = 'sailing-school-updated'; // the boat to come back to, for this one reload
const ISLAND = 'sailing-school-island'; // the same for an island, after how many reloads it did for it
const PATIENCE = 10_000;
const CHECK_EVERY = 60 * 60 * 1000;

let found: 'none' | 'ready' | 'other' = 'none'; // what we know
let state: UpdateState = 'none'; // what the player sees
let mine = false; // this page asked for the change
let registration: ServiceWorkerRegistration | undefined;
let activate: () => Promise<void> = () => Promise.resolve();
const listeners = new Set<() => void>();
const show = (next: UpdateState) => {
  state = next;
  for (const listener of listeners) listener();
};

const session = {
  take(key: string) {
    try {
      const value = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return value;
    } catch {
      return null;
    }
  },
  /** False: it will not be there after a reload. */
  put(key: string, value: string) {
    try {
      sessionStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
};

export function startUpdates() {
  let checked = Date.now();
  activate = registerSW({
    onNeedRefresh: () => void (found = 'ready'),
    onNeedReload: () => undefined, // without it the library reloads; it also misses the first visit
    onRegisteredSW: (_url, r) => void (registration = r),
  });
  // The first visit gets a controller without any change of version.
  let controlled = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (mine) location.reload();
    else if (controlled) found = 'other';
    controlled = true;
  });
  // A home screen app can stay open for days.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - checked < CHECK_EVERY) return;
    checked = Date.now();
    registration?.update().catch(() => undefined); // offline: next time
  });
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export const updates = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** The map just opened: the only moment a message may appear. */
  arrive() {
    if (state === 'updating' || state === 'done') return;
    show(found === 'other' ? 'other' : found === 'ready' && state !== 'failed' ? 'ready' : 'none');
  },
  /** "Later", or "OK". Asked once per visit: closing the app brings the new version anyway. */
  close() {
    if (state === 'ready') found = 'none';
    show('none');
  },
  /** `save` resolves to false when something is not on the device: then nothing changes. */
  async apply(boatId: string, save: () => Promise<boolean>) {
    show('updating');
    if (!(await save())) return show('ready');
    session.put(KEY, boatId); // without it the update works, only the way back to the map is lost
    mine = true;
    await activate();
    await wait(PATIENCE); // the page has reloaded by now
    mine = false;
    session.take(KEY);
    show('failed');
  },
  /** For a page that is too old: a plain reload would give the same old version. */
  async reopen() {
    try {
      await Promise.race([registration?.update(), wait(5000)]);
      for (let n = 0; n < 16 && registration?.installing; n++) await wait(500);
    } catch {
      // Offline: reload what there is.
    }
    if (registration?.waiting) {
      mine = true;
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      await wait(3000);
    }
    location.reload();
  },
  /** After an update: the boat that was open. */
  resume() {
    const boatId = session.take(KEY);
    if (boatId !== null) show('done');
    return boatId;
  },
};

let tries = 0; // reloads in this visit because an island did not fit this version
/** An island that is gone, or is of another version, needs a newer page. */
export const islandReloads = {
  get: () => tries,
  /** At the start of the page: the boat that was on the island. */
  resume() {
    const [count, boatId = ''] = (session.take(ISLAND) ?? '').split(' ');
    tries = Number(count) || 0;
    if (tries) session.put(ISLAND, String(tries)); // the whole visit remembers it, the boat comes back once
    return boatId;
  },
  /** It opened: the next failure is a new one, but never again a reload that nobody asked for. */
  opened() {
    if (tries > 1) session.put(ISLAND, String((tries = 1)));
  },
  /** By itself at most once per visit, and only when that will be remembered. False: nothing happens. */
  reload(boatId: string, asked: boolean) {
    if (!asked && tries > 0) return false;
    const kept = session.put(ISLAND, `${tries + 1} ${boatId}`);
    if (!asked && !kept) return false;
    void updates.reopen();
    return true;
  },
};
