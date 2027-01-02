import { packKey, type AgeBand, type IslandId, type Locale, type Manifest, type Pack } from './types';

export type LoadResult =
  | { status: 'ok'; pack: Pack }
  | { status: 'absent' } // this version has no such pack
  | { status: 'offline' } // not downloaded and no network
  | { status: 'stale' }; // the file is gone or is not ours: a newer version may be live

const isPack = (value: unknown, locale: Locale, band: AgeBand, island: IslandId): value is Pack => {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Partial<Pack>;
  return (
    p.schema === 1 &&
    p.locale === locale &&
    p.band === band &&
    p.island === island &&
    [p.concepts, p.lessons, p.questions].every(Array.isArray) &&
    typeof p.game?.texts === 'object'
  );
};

/** Nobody looks at a spinner for longer (our choice, as in S-006). */
export const PATIENCE = 10_000;

/** Loads packs on demand. Success is kept, failure is not, so a retry can work. */
export function createLoader(
  manifest: Manifest,
  // Asks the server: «not there», said a moment too early, must not stay in the browser for a year.
  get: (url: string) => Promise<Response> = (url) => fetch(url, { cache: 'no-cache' }),
  patience = PATIENCE,
) {
  const done = new Map<string, Promise<LoadResult>>();

  const request = async (url: string, locale: Locale, band: AgeBand, island: IslandId): Promise<LoadResult> => {
    let body: string | null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_done, fail) => {
      timer = setTimeout(() => fail(new Error('late')), patience);
    });
    try {
      body = await Promise.race([get(url).then((r) => (r.ok ? r.text() : null)), late]);
    } catch {
      return { status: 'offline' };
    } finally {
      clearTimeout(timer);
    }
    if (body === null) return { status: 'stale' };
    try {
      const pack: unknown = JSON.parse(body);
      return isPack(pack, locale, band, island) ? { status: 'ok', pack } : { status: 'stale' };
    } catch {
      return { status: 'stale' }; // e.g. an HTML fallback page
    }
  };

  return async (locale: Locale, band: AgeBand, island: IslandId): Promise<LoadResult> => {
    const key = packKey(locale, band, island);
    const url = Object.hasOwn(manifest, key) ? manifest[key] : undefined;
    if (url === undefined) return { status: 'absent' };
    const running = done.get(key);
    if (running) return running;
    const started = request(url, locale, band, island);
    done.set(key, started);
    const result = await started;
    if (result.status !== 'ok') done.delete(key);
    return result;
  };
}
