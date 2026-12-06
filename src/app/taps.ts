import { useLayoutEffect, useRef, type MouseEvent } from 'react';

const WINDOW = 400; // ms after a new screen
const NEAR = 60; // px: the second tap of a double tap lands close to the first

/** The second tap of a double tap must not press what the new screen has in the same place. */
export function useTapGuard(screen: string) {
  const last = useRef({ x: 0, y: 0, at: 0 });
  const changed = useRef(-WINDOW);
  useLayoutEffect(() => {
    changed.current = performance.now();
  }, [screen]);
  return (e: MouseEvent) => {
    if (e.detail === 0) return; // keyboard, or a click from code
    const now = performance.now();
    const before = last.current.at <= changed.current; // the first tap is what opened this screen
    const near = Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y) < NEAR;
    if (before && near && now - changed.current < WINDOW) {
      e.preventDefault();
      e.stopPropagation();
    } else last.current = { x: e.clientX, y: e.clientY, at: now };
  };
}
