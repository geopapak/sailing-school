import { describe, expect, it } from 'vitest';
import { NO_GO, drive, idealBoom, norm, sailState } from './physics';

describe('wind physics', () => {
  it('gives no push inside the no-go zone, whatever the sail', () => {
    for (let twa = 0; twa < NO_GO; twa += 5) for (const boom of [8, 30, 85]) expect(drive(twa, boom)).toBe(0);
    expect(sailState(30, 12)).toBe('dead');
  });

  it('opens the sail 12° at 45°, 45° at 90°, 85° at 180°', () => {
    expect(idealBoom(45)).toBe(12);
    expect(idealBoom(90)).toBe(45);
    expect(idealBoom(180)).toBe(85);
    expect(idealBoom(135)).toBeCloseTo(65);
  });

  it('pushes most with the ideal sail', () => {
    for (const twa of [50, 70, 90, 120, 160]) {
      const best = drive(twa, idealBoom(twa));
      expect(best).toBeGreaterThan(0);
      for (const off of [-30, -10, 10, 30]) expect(drive(twa, idealBoom(twa) + off)).toBeLessThanOrEqual(best);
    }
  });

  it('empties a sail let out too far, except downwind', () => {
    expect(drive(90, 85)).toBe(0);
    expect(sailState(90, 85)).toBe('luff');
    expect(drive(180, 85)).toBeGreaterThan(0.7);
  });

  it('rewards «ease until it flaps, sheet in until it just stops», as the lesson says', () => {
    for (const twa of [50, 60, 75, 90, 105]) {
      const ideal = idealBoom(twa);
      let boom = ideal + 40;
      while (sailState(twa, boom) === 'luff') boom -= 0.25;
      expect(boom).toBeGreaterThan(ideal);
      expect(drive(twa, boom) / drive(twa, ideal)).toBeGreaterThan(0.9);
      expect(drive(twa, boom)).toBeGreaterThan(drive(twa, ideal - 12)); // sheeting in further is no better
      expect(drive(twa, boom + 12)).toBeLessThan(drive(twa, boom) * 0.8); // and flapping costs speed
    }
  });

  it('never flaps with the wind well behind', () => {
    for (const twa of [135, 150, 170, 180]) expect(sailState(twa, 85)).toBe('good');
  });

  it('pulls less with a sail sheeted in too far', () => {
    expect(sailState(90, 20)).toBe('tight');
    expect(drive(90, 20)).toBeLessThan(drive(90, 45));
    expect(drive(90, 8)).toBeGreaterThan(0);
  });

  it('keeps angles in (-180, 180]', () => {
    expect(norm(190)).toBe(-170);
    expect(norm(-190)).toBe(170);
    expect(norm(720)).toBe(0);
    expect(norm(180)).toBe(180); // straight downwind the boat keeps the tack of a positive angle
    expect(norm(-180)).toBe(180);
  });
});
