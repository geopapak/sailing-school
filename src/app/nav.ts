// The Back button of the phone moves between screens. Each history entry knows the way to it.
export type Screen = 'start' | 'age' | 'reading' | 'dock' | 'home' | 'settings';

const path = (): Screen[] => (history.state as { path?: Screen[] } | null)?.path ?? ['start'];
export const current = (): Screen => path().at(-1) ?? 'start';

let begun = false;
/** After a reload the old entries are still there: start from the first one, or Back seems dead. */
export function begin() {
  if (begun) return;
  begun = true;
  const depth = path().length - 1;
  if (depth > 0) history.go(-depth);
  else history.replaceState({ path: ['start'] }, '');
}

/**
 * Returns false when it goes back to an entry that exists (`popstate` follows).
 * The list and the map are places we return to; the rest are steps.
 */
export function moveTo(next: Screen): boolean {
  const here = path();
  const at = next === 'start' ? 0 : next === 'home' ? here.lastIndexOf('home') : -1;
  if (at >= 0 && at < here.length - 1) {
    history.go(at - (here.length - 1));
    return false;
  }
  if (here.at(-1) !== next) history.pushState({ path: [...here, next] }, '');
  return true;
}
