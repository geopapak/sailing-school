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
    [p.concepts, p.lessons, p.questions].every(Array.isArray)
  );
};

/** Loads packs on demand. Success is kept, failure is not, so a retry can work. */
export function createLoader(manifest: Manifest, get: (url: string) => Promise<Response> = (url) => fetch(url)) {
  const done = new Map<string, Promise<LoadResult>>();

  const request = async (url: string, locale: Locale, band: AgeBand, island: IslandId): Promise<LoadResult> => {
    let body: string;
    try {
      const response = await get(url);
      if (!response.ok) return { status: 'stale' };
      body = await response.text();
    } catch {
      return { status: 'offline' };
    }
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
