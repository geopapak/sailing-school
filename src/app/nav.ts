// The Back button of the phone moves between screens. Each history entry knows the way to it.
export type Screen = 'start' | 'age' | 'reading' | 'dock' | 'home' | 'settings' | 'island' | 'inside';

const path = (): Screen[] => (history.state as { path?: Screen[] } | null)?.path ?? ['start'];
export const current = (): Screen => path().at(-1) ?? 'start';

let begun = false;
/** After a reload the old entries are still there: start from the first one, or Back seems dead. */
export async function begin() {
  if (begun) return;
  begun = true;
  const depth = path().length - 1;
  if (depth <= 0) return history.replaceState({ path: ['start'] }, '');
  const there = new Promise((done) => addEventListener('popstate', done, { once: true }));
  history.go(-depth);
  await Promise.race([there, new Promise((done) => setTimeout(done, 500))]);
}

/**
 * Returns false when it goes back to an entry that exists (`popstate` follows).
 * The list, the map and an island are places we return to; the rest are steps.
 * `inside`: any screen of an island. They share one entry, so Back goes to the island.
 */
export function moveTo(next: Screen): boolean {
  const here = path();
  const at = next === 'start' ? 0 : next === 'home' || next === 'island' ? here.lastIndexOf(next) : -1;
  if (at >= 0 && at < here.length - 1) {
    history.go(at - (here.length - 1));
    return false;
  }
  if (here.at(-1) !== next) history.pushState({ path: [...here, next] }, '');
  return true;
}
