// Sail physics of the approved prototype (design/wind-2026-11, rules in docs/games/wind-buoys.md).
// Simplified on purpose and told to the player: no current, waves, capsize or apparent wind.

/** The same no-go zone for every boat. */
export const NO_GO = 45;

/** An angle in (-180, 180]. */
export const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** Sail opening for an angle off the wind: 12° at 45°, 45° at 90°, 85° at 180°. */
export const idealBoom = (twa: number) =>
  twa < 90 ? 12 + 33 * clamp((twa - 45) / 45, 0, 1) : 45 + 40 * clamp((twa - 90) / 90, 0, 1);

/** How far past the ideal the sail may be let out before it empties. Downwind it never empties. */
const slack = (twa: number) => Math.max(8, twa - 8 - idealBoom(twa));

/** Push of the sail, 0..1. */
export function drive(twa: number, boom: number): number {
  if (twa < NO_GO) return 0;
  const polar =
    twa < 55 ? 0.3 + (0.5 * (twa - 45)) / 10 : twa < 90 ? 0.8 + (0.2 * (twa - 55)) / 35 : 1 - (0.25 * (twa - 90)) / 90;
  const off = boom - idealBoom(twa);
  const share = off > 0 ? clamp(1 - off / slack(twa), 0, 1) : 1 - 0.75 * Math.min(1, -off / 45);
  return polar * share;
}

export type SailState = 'dead' | 'luff' | 'tight' | 'good';

/** What the player sees on the sail. */
export function sailState(twa: number, boom: number): SailState {
  if (twa < NO_GO) return 'dead';
  const off = boom - idealBoom(twa);
  if (off > slack(twa) * 0.45) return 'luff';
  if (off < -14) return 'tight';
  return 'good';
}
