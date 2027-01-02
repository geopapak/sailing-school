// Buttons and pictures for playing with two thumbs, with a keyboard or with a switch.
import { useCallback, useEffect, useEffectEvent, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { norm } from '../games/wind/physics';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `frame` with the seconds since the last one, while `on`. A hidden page gets no frames. */
export function useLoop(on: boolean, frame: (dt: number) => void) {
  const onFrame = useEffectEvent(frame);
  useEffect(() => {
    if (!on) return;
    let last: number | undefined;
    let id = requestAnimationFrame(function tick(now) {
      onFrame(last === undefined ? 0 : (now - last) / 1000);
      last = now;
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [on]);
}
/** Calls `then` once, a moment after `done`: the player sees the end before it is explained. */
export function useWhen(done: boolean, ms: number, then: () => void) {
  const onDone = useEffectEvent(then);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => onDone(), still() ? 0 : ms);
    return () => clearTimeout(timer);
  }, [done, ms]);
}

/** A screen that fits the whole phone: the picture takes the height that is left. */
export function useWhole(what: 'play' | 'lesson') {
  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.whole = what;
    return () => void delete dataset.whole;
  }, [what]);
}

/* ---------- buttons that work while held ---------- */
export type HoldKey = 'left' | 'right' | 'in' | 'out';
const ARROWS: Record<string, HoldKey> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'out', ArrowDown: 'in' };
const NONE: Record<HoldKey, boolean> = { left: false, right: false, in: false, out: false };
export interface Holds {
  held: Record<HoldKey, boolean>;
  set: (key: HoldKey, on: boolean) => void;
  /** What is held right now: for the game loop, which must not wait for a render. */
  hands: () => { steer: number; sheet: number };
}
/** Touch, mouse and arrow keys, several at once. `onUse`: the player took over. */
export function useHolds(onUse?: () => void): Holds {
  const [held, show] = useState(NONE);
  const now = useRef(NONE);
  const set = useCallback((key: HoldKey, on: boolean) => {
    if (now.current[key] === on) return;
    now.current = { ...now.current, [key]: on };
    show(now.current);
  }, []);
  const used = useEffectEvent(() => onUse?.());
  const any = Object.values(held).some(Boolean);
  useEffect(() => {
    if (any) used();
  }, [any]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = ARROWS[e.key];
      if (!key || (e.target as Element).matches('input, select')) return;
      e.preventDefault(); // the page must not scroll
      set(key, true);
    };
    const up = (e: KeyboardEvent) => {
      const key = ARROWS[e.key];
      if (key) set(key, false);
    };
    const clear = () => {
      for (const key of Object.values(ARROWS)) set(key, false);
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', clear);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', clear);
    };
  }, [set]);
  const hands = useCallback(() => {
    const h = now.current;
    return { steer: Number(h.right) - Number(h.left), sheet: Number(h.out) - Number(h.in) };
  }, []);
  return { held, set, hands };
}
export function HoldButton({ holds, k, alt, children }: { holds: Holds; k: HoldKey; alt?: boolean; children: ReactNode }) {
  const off = () => holds.set(k, false);
  return (
    <button
      className={`btn${alt ? ' alt' : ''}${holds.held[k] ? ' held' : ''}`}
      onPointerDown={(e) => {
        // The finger may slide off the button and still steer.
        e.currentTarget.setPointerCapture(e.pointerId);
        holds.set(k, true);
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onLostPointerCapture={off}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail !== 0) return;
        holds.set(k, true); // Enter, Space, a switch or a screen reader: a short press
        setTimeout(off, 180);
      }}
    >
      {children}
    </button>
  );
}

/**
 * Acts at the first touch, not at the click: a phone sends no click from a second finger while
 * the first one steers.
 */
export function TapButton({ onTap, ...rest }: { onTap: () => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const touched = useRef(false);
  return (
    <button
      {...rest}
      onPointerDown={(e) => {
        if (e.button) return;
        touched.current = true;
        onTap();
      }}
      onClick={(e) => {
        if (e.detail && touched.current) touched.current = false;
        else onTap();
      }}
    />
  );
}

export function Speed({ value, label }: { value: number; label: string }) {
  const p = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="speed">
      <span className="soft">{label}</span>
      <svg className="meter" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
        <rect width={p} height="10" />
      </svg>
      <span>{`${p}%`}</span>
    </div>
  );
}

/* ---------- pictures ---------- */
type SeaProps = { w: number; h: number; alt?: string | undefined; turn?: Turning | undefined; children: ReactNode };
/** A picture that fills its place. The letters keep their size when it shrinks. */
export function Sea({ w, h, alt, turn, children }: SeaProps) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const e = svg.current!;
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      e.style.setProperty('--z', String(Math.min(1, Math.max(0.4, Math.min(width / w, height / h)))));
    });
    watch.observe(e);
    return () => watch.disconnect();
  }, [w, h]);
  return (
    <svg
      ref={svg}
      className={turn ? 'sea turns' : 'sea'}
      viewBox={`0 0 ${w} ${h}`}
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      {...turn?.onPicture}
    >
      {children}
    </svg>
  );
}

/* ---------- something that turns ---------- */
export interface Turning {
  value: number;
  /** `over`: the turn has ended. Without it the player is still passing by. */
  set: (angle: number, over: boolean) => void;
  onPicture: Partial<Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel', (e: PointerEvent<SVGSVGElement>) => void>>;
}
/** The thing itself turns too: it follows a finger that goes round its middle. */
export function useTurning(middle: readonly [number, number], value: number, set: Turning['set']): Turning {
  const was = useRef<{ finger: number; value: number } | null>(null); // moves can come faster than renders
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return (Math.atan2(p.x - middle[0], middle[1] - p.y) * 180) / Math.PI;
  };
  const end = () => {
    if (!was.current) return;
    const to = was.current.value;
    was.current = null;
    set(to, true);
  };
  const onPicture: Turning['onPicture'] = {
    onPointerDown(e) {
      if (e.button) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      was.current = { finger: at(e), value };
    },
    onPointerMove(e) {
      if (!was.current) return;
      const finger = at(e);
      const to = was.current.value + norm(finger - was.current.finger);
      if (to !== was.current.value) set(to, false);
      was.current = { finger, value: to };
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
  return { value, set, onPicture };
}
interface TurnPadProps {
  turn: Turning;
  label: string;
  left: string;
  right: string;
  words: string; // the value, for a screen reader
}
export function TurnPad({ turn, label, left, right, words }: TurnPadProps) {
  const slider = useRef<HTMLInputElement>(null);
  // React calls `onChange` while it moves. The browser's own `change` comes when it is let go.
  const over = useEffectEvent(() => turn.set(Number(slider.current!.value), true));
  useEffect(() => {
    const e = slider.current!;
    const done = () => over();
    e.addEventListener('change', done);
    return () => e.removeEventListener('change', done);
  }, []);
  const step = (by: number) => turn.set(turn.value + by, true);
  return (
    <div className="turn">
      <button className="btn alt icon" aria-label={`${label}: ${left}`} onClick={() => step(-15)}>
        ↺
      </button>
      <input
        ref={slider} type="range" min="0" max="359" aria-label={label} aria-valuetext={words}
        value={Math.round(((turn.value % 360) + 360) % 360) % 360}
        onChange={(e) => turn.set(Number(e.target.value), false)}
      />
      <button className="btn alt icon" aria-label={`${label}: ${right}`} onClick={() => step(15)}>
        ↻
      </button>
    </div>
  );
}
