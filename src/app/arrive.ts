// What every new screen does, at any depth: focus, title of the page, top of the page, double taps.
import { useEffect, useLayoutEffect, type MouseEvent } from 'react';
import { ui } from '../ui/text';

const WINDOW = 400; // ms after a new screen
const NEAR = 60; // px: the second tap of a double tap lands close to the first

let arrived = -WINDOW;
let first = true; // the page itself just opened: the browser decides where the focus is
let last = { x: 0, y: 0, at: 0 };

/** Call it with the name of the screen. `null`: not ready yet, or a deeper screen calls it. */
export function useArrival(screen: string | null) {
  useLayoutEffect(() => {
    if (screen !== null) arrived = performance.now();
  }, [screen]);
  useEffect(() => {
    if (screen === null) return;
    const title = document.querySelector<HTMLElement>('main h1');
    document.title = title ? `${title.textContent} · ${ui.appName}` : ui.appName;
    if (!first) title?.focus({ preventScroll: true });
    first = false;
    scrollTo(0, 0);
  }, [screen]);
}

/** The second tap of a double tap must not press what the new screen has in the same place. */
export function guardTap(e: MouseEvent) {
  if (e.detail === 0) return; // keyboard, or a click from code
  const now = performance.now();
  const before = last.at <= arrived; // the first tap is what opened this screen
  const near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR;
  if (before && near && now - arrived < WINDOW) {
    e.preventDefault();
    e.stopPropagation();
  } else last = { x: e.clientX, y: e.clientY, at: now };
}
