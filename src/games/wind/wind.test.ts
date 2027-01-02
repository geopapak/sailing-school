import { describe, expect, it } from 'vitest';
import { BANDS, type AgeBand } from '../../content/types';
import { TICK } from '../clock';
import { NO_GO, clamp, idealBoom, norm } from './physics';
import { STUCK_AFTER, offWind, wind, type Mode, type WindInput, type WindState } from './index';

const freeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) freeze(inner);
  }
  return value;
};

const at = (s: WindState, change: Partial<WindState>): WindState => ({ ...s, ...change });
const play = (s: WindState, input: WindInput, seconds: number, seen: string[] = []) => {
  for (let n = 0; n < Math.round(seconds / TICK); n++) {
    s = wind.step(s, input, TICK);
    seen.push(...s.events);
  }
  return s;
};

/** A plain player: zig-zags upwind, calls before a gybe, trims to the ideal sail. */
function pilot(s: WindState, tick: number): WindInput {
  const twa = Math.abs(offWind(s));
  const sheet = clamp((idealBoom(twa) - 2 - s.boom) / 4, -1, 1);
  const input: WindInput = { steer: 0, sheet: Math.abs(sheet) < 0.25 ? 0 : sheet };
  if (s.config.mode === 'trim') return input;
  if (s.stuck > STUCK_AFTER) return { ...input, unstick: true };
  const buoy = s.course.buoys[s.next] ?? [s.x, s.y];
  const bearing = (Math.atan2(buoy[0] - s.x, s.y - buoy[1]) * 180) / Math.PI;
  const toBuoy = norm(bearing - s.wind);
  let want = bearing;
  if (Math.abs(toBuoy) < NO_GO + 7) {
    const side = Math.sign(toBuoy) === Math.sign(s.side) || Math.abs(toBuoy) < 10 ? Math.sign(s.side) || 1 : -Math.sign(s.side);
    want = s.wind + side * (NO_GO + 7);
  }
  if (twa > 140) input.call = (tick % 3) as 0 | 1 | 2;
  return { ...input, steer: clamp(norm(want - s.heading) / 15, -1, 1) };
}

const race = (band: AgeBand, mode: Mode, seed = 7) => {
  let s = wind.create({ band, mode }, seed);
  const seen: string[] = [];
  for (let n = 0; n < 180 / TICK && !s.done; n++) {
    s = wind.step(s, pilot(s, n), TICK);
    seen.push(...s.events);
  }
  return { s, seen };
};

describe('wind game', () => {
  for (const band of BANDS)
    for (const mode of ['steer', 'trim', 'full'] as const)
      it(`can be finished: ${band}, ${mode}`, () => {
        const { s, seen } = race(band, mode);
        expect(s.done).toBe(true);
        expect(seen).not.toContain('crash');
        expect(wind.skills(s)).toContain(mode === 'full' ? 'route' : mode);
      });

  it('is pure and repeats for the same seed and inputs', () => {
    const one = race('adults', 'full', 11);
    expect(race('adults', 'full', 11)).toEqual(one);
    const s = freeze(wind.create({ band: 'adults', mode: 'full' }, 3));
    const input = freeze({ steer: 1, sheet: -1, call: 0 } as WindInput);
    expect(() => play(s, input, 2)).not.toThrow();
    expect(s.t).toBe(0);
  });

  it('swings the wind for adults only, by the seed', () => {
    const after = (band: AgeBand, seed: number) => play(wind.create({ band, mode: 'full' }, seed), { steer: 0, sheet: 0 }, 3).wind;
    expect(after('teens', 1)).toBe(0);
    expect(after('adults', 1)).not.toBe(after('adults', 2));
    expect(Math.abs(after('adults', 1))).toBeLessThanOrEqual(12);
  });

  it('shows no skill before it is done', () => {
    expect(wind.skills(wind.create({ band: 'kids', mode: 'full' }, 1))).toEqual([]);
  });

  it('does not turn a boat that stands still', () => {
    const s = at(wind.create({ band: 'teens', mode: 'full' }, 1), { heading: 10, side: 10, speed: 0 });
    expect(play(s, { steer: 1, sheet: 0 }, 1).heading).toBe(10);
  });

  it('holds the boat at the edge of the map, and lets it turn back', () => {
    const s = at(wind.create({ band: 'teens', mode: 'full' }, 1), { heading: 55, side: 55, speed: 0.8, boom: idealBoom(55), x: 340, y: 300 });
    const end = play(s, { steer: 0, sheet: 0 }, 20);
    expect(end.edge).toBe(true);
    expect(end.y).toBeGreaterThan(290); // it must not slide into the wind
    expect(play(end, { steer: -1, sheet: 0 }, 4).x).toBeLessThan(end.x);
  });

  it('gives no buoy of the first stage to a player who does nothing', () => {
    for (const band of BANDS) expect(play(wind.create({ band, mode: 'steer' }, 1), { steer: 0, sheet: 0 }, 60).next).toBe(0);
  });

  it('tacks with speed, and shows it', () => {
    const s = at(wind.create({ band: 'teens', mode: 'full' }, 1), { heading: -50, side: -50, speed: 0.8, boom: 12, x: 180, y: 300 });
    const seen: string[] = [];
    const end = play(s, { steer: 1, sheet: 0 }, 1.6, seen);
    expect(seen).toContain('tack');
    expect(end.heading).toBeGreaterThan(0);
    expect(wind.skills(end)).toContain('tack');
  });

  it('gets stuck in the no-go zone and can be helped out', () => {
    const s = at(wind.create({ band: 'kids', mode: 'full' }, 1), { heading: 5, side: 5, speed: 0, x: 180, y: 300 });
    const stuck = play(s, { steer: 0, sheet: 0 }, 1.5);
    expect(stuck.stuck).toBeGreaterThan(STUCK_AFTER);
    expect(wind.step(at(s, { stuck: 0.5 }), { steer: 0, sheet: 0, unstick: true }, TICK).heading).toBeCloseTo(5);
    const free = wind.step(stuck, { steer: 0, sheet: 0, unstick: true }, TICK);
    expect(Math.abs(offWind(free))).toBeGreaterThan(NO_GO);
    expect(free.speed).toBeGreaterThan(0);
  });

  describe('gybe', () => {
    const run = (calls: (0 | 1 | 2)[]) => {
      let s = at(wind.create({ band: 'teens', mode: 'full' }, 1), { heading: 165, side: 165, speed: 0.75, boom: 80, x: 180, y: 100 });
      for (const call of calls) s = wind.step(s, { steer: 0, sheet: 0, call }, TICK);
      const seen: string[] = [];
      return { end: play(s, { steer: 1, sheet: 0 }, 1, seen), seen };
    };

    it('slams across and stops the boat without the three steps', () => {
      const { end, seen } = run([0, 1]);
      expect(seen).toContain('crash');
      expect(wind.skills(end)).not.toContain('gybe');
    });

    it('is controlled after the three steps, in order', () => {
      const { end, seen } = run([0, 1, 2]);
      expect(seen).toContain('gybe');
      expect(seen).not.toContain('crash');
      expect(wind.skills(end)).toContain('gybe');
    });

    it('does not take the steps out of order', () => {
      expect(run([2, 1]).seen).toContain('crash');
    });
  });

  it('counts a sail trim only when it is held still', () => {
    const s = wind.create({ band: 'kids', mode: 'trim' }, 1);
    const good = at(s, { boom: idealBoom(90) });
    const seen: string[] = [];
    play(good, { steer: 0, sheet: 0.3 }, 2, seen);
    expect(seen).not.toContain('trimOk');
    expect(play(good, { steer: 0, sheet: 0 }, 1.5).next).toBe(1);
  });
});
