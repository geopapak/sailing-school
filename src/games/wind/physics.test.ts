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

  it('pulls less with a sail sheeted in too far', () => {
    expect(sailState(90, 20)).toBe('tight');
    expect(drive(90, 20)).toBeLessThan(drive(90, 45));
    expect(drive(90, 8)).toBeGreaterThan(0);
  });

  it('keeps angles in (-180, 180]', () => {
    expect(norm(190)).toBe(-170);
    expect(norm(-190)).toBe(170);
    expect(norm(720)).toBe(0);
  });
});
