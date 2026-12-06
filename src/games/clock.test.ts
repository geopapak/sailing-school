import { describe, expect, it } from 'vitest';
import { MAX_FRAME, TICK, advance, random, type Run } from './clock';
import type { GameModule } from './types';

// A counter: the state is the number of steps and the time they covered.
const counter: GameModule<{ n: number; t: number }, null, null> = {
  id: 'counter',
  create: () => ({ n: 0, t: 0 }),
  step: (s, _input, dt) => ({ n: s.n + 1, t: s.t + dt }),
  skills: () => [],
};

const play = (frame: number, seconds: number) => {
  let run: Run<{ n: number; t: number }> = { state: counter.create(null, 0), rest: 0 };
  for (let at = 0; at < seconds - 1e-9; at += frame) run = advance(counter, run, null, frame);
  return run;
};

describe('advance', () => {
  it('takes one step per tick of real time', () => {
    const run = advance(counter, { state: counter.create(null, 0), rest: 0 }, null, 0.2 + TICK / 2);
    expect(run.passed).toHaveLength(12);
    expect(run.state.n).toBe(12);
    expect(run.rest).toBeCloseTo(TICK / 2);
  });

  it('gives the same game at any frame rate', () => {
    const steps = [1 / 30, 1 / 60, 1 / 144, 0.1].map((frame) => play(frame, 5).state.n);
    for (const n of steps) expect(Math.abs(n - 300)).toBeLessThanOrEqual(1);
  });

  it('does not race after a long stall, nor step backwards', () => {
    const start = { state: counter.create(null, 0), rest: 0 };
    expect(advance(counter, start, null, 30).state.n).toBe(Math.floor(MAX_FRAME / TICK));
    expect(advance(counter, start, null, -1).state.n).toBe(0);
  });
});

describe('random', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const draw = (seed: number) => {
      const out: number[] = [];
      for (let i = 0; i < 1000; i++) {
        const [value, next] = random(seed);
        out.push(value);
        seed = next;
      }
      return out;
    };
    const a = draw(42);
    expect(draw(42)).toEqual(a);
    expect(draw(43)).not.toEqual(a);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...a)).toBeLessThan(1);
    expect(a.reduce((sum, v) => sum + v, 0) / a.length).toBeCloseTo(0.5, 1);
  });
});
