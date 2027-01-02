// What the line of the game says. Pure, so that a test can read it without a screen.
import type { AgeBand } from '../content/types';
import { STUCK_AFTER, offWind, type WindEvent, type WindState } from '../games/wind';
import { NO_GO, norm, sailState, type SailState } from '../games/wind/physics';
import type { Word } from './scenes';

export interface Talk {
  line: string;
  /** Seconds the last event still has the line for itself. */
  hold: number;
  sail: SailState | '';
  since: number; // game time of the last change of the sail
}
export const quiet: Talk = { line: '', hold: 0, sail: '', since: 0 };

const HOLD: Partial<Record<WindEvent, number>> = { crash: 6, done: Infinity };
/** First only what the sail does. What to do about it comes when it stays so. */
const ADVICE_AFTER = 4;

export const isStuck = (s: WindState) => s.stuck > STUCK_AFTER;
/** The stern is near the wind: the steps before a gybe are on the screen. */
export const nearGybe = (s: WindState) => s.config.mode !== 'trim' && !s.done && Math.abs(offWind(s)) > 145;

/** The next buoy is inside the no-go zone, seen from the boat. */
function isUpwind(s: WindState) {
  const buoy = s.course.buoys[s.next];
  if (!buoy || s.config.mode === 'trim') return false;
  const bearing = (Math.atan2(buoy[0] - s.x, s.y - buoy[1]) * 180) / Math.PI;
  return Math.abs(norm(bearing - s.wind)) < NO_GO - 3;
}
function steady(s: WindState, band: AgeBand, word: Word, sail: SailState, since: number) {
  if (isStuck(s)) return word('stuck');
  if (s.edge) return word('edge');
  if (sail === 'good' && band !== 'adults' && isUpwind(s)) return word('zig'); // adults read it on the chart
  if ((sail === 'luff' || sail === 'tight') && s.t - since > ADVICE_AFTER) return word(`${sail}.do`);
  return word(sail);
}
/** `events`: what happened since the last time, oldest first. */
export function talk(was: Talk, s: WindState, events: readonly WindEvent[], dt: number, band: AgeBand, word: Word): Talk {
  const sail = sailState(Math.abs(offWind(s)), s.boom);
  const since = sail === was.sail ? was.since : s.t;
  const event = events.at(-1);
  if (event) {
    const line = word(event === 'done' && s.config.mode === 'trim' ? 'done.trim' : event);
    return { line, hold: HOLD[event] ?? 2.5, sail, since };
  }
  const hold = was.hold - dt;
  return { line: hold > 0 ? was.line : steady(s, band, word, sail, since), hold, sail, since };
}
