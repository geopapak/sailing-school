// Sail physics of the approved prototype (design/wind-2026-11, rules in docs/games/wind-buoys.md).
// Simplified on purpose and told to the player: no current, waves, capsize or apparent wind.

/** The same no-go zone for every boat. */
export const NO_GO = 45;

/** An angle in (-180, 180]. */
export const norm = (a: number) => 180 - ((((180 - a) % 360) + 360) % 360);
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** Sail opening for an angle off the wind: 12° at 45°, 45° at 90°, 85° at 180°. */
export const idealBoom = (twa: number) =>
  twa < 90 ? 12 + 33 * clamp((twa - 45) / 45, 0, 1) : 45 + 40 * clamp((twa - 90) / 90, 0, 1);

/** How far past the ideal the sail may be let out before it empties. Downwind it never empties. */
const slack = (twa: number) => Math.max(8, twa - 8 - idealBoom(twa));
/**
 * How far past the ideal the front edge starts to flap. Close, so that «ease until it flaps, sheet in until
 * it just stops» ends at nearly full speed. With the wind from behind the sail may go out a lot further.
 */
const flaps = (twa: number) => 7 + 0.55 * Math.max(0, twa - 90);
/** What is left of the push where the sail starts to flap. */
const AT_FLAP = 0.92;

/** Push of the sail, 0..1. */
export function drive(twa: number, boom: number): number {
  if (twa < NO_GO) return 0;
  const polar =
    twa < 55 ? 0.3 + (0.5 * (twa - 45)) / 10 : twa < 90 ? 0.8 + (0.2 * (twa - 55)) / 35 : 1 - (0.25 * (twa - 90)) / 90;
  const off = boom - idealBoom(twa);
  const edge = flaps(twa);
  if (off <= 0) return polar * (1 - 0.75 * Math.min(1, -off / 45));
  if (off <= edge) return polar * (1 - ((1 - AT_FLAP) * off) / edge);
  return polar * AT_FLAP * clamp(1 - (off - edge) / (slack(twa) - edge), 0, 1);
}

export type SailState = 'dead' | 'luff' | 'tight' | 'good';

/** What the player sees on the sail. */
export function sailState(twa: number, boom: number): SailState {
  if (twa < NO_GO) return 'dead';
  const off = boom - idealBoom(twa);
  if (off > flaps(twa)) return 'luff';
  if (off < -14) return 'tight';
  return 'good';
}
