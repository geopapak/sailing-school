// Fixed time step (G. Fiedler, "Fix Your Timestep!"): the frame rate of the phone never
// changes the game. A slow phone takes more steps per frame, a paused tab none.
import type { GameModule } from './types';

export const TICK = 1 / 60;
/** After a long stall (a call, a hidden tab) the game does not race to catch up. */
export const MAX_FRAME = 0.25;

export interface Run<State> {
  state: State;
  /** Time not yet stepped, always less than one tick. */
  rest: number;
}

/** Steps the game for `elapsed` seconds of real time. `passed` holds each new state in order. */
export function advance<S, I, C>(
  game: GameModule<S, I, C>,
  run: Run<S>,
  input: I,
  elapsed: number,
): Run<S> & { passed: S[] } {
  let rest = run.rest + Math.min(Math.max(elapsed, 0), MAX_FRAME);
  let state = run.state;
  const passed: S[] = [];
  while (rest >= TICK) {
    state = game.step(state, input, TICK);
    passed.push(state);
    rest -= TICK;
  }
  return { state, rest, passed };
}

/** Mulberry32: a small seeded generator. Returns a number in [0, 1) and the next seed. */
export function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}
