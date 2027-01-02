// What every screen of the island knows, and the pieces they share.
import { createContext, useContext, type ReactNode } from 'react';
import type { AgeBand, Pack, Review } from '../content/types';
import type { Mode } from '../games/wind';
import type { Boat } from '../progress/types';
import { Buoy } from '../ui/art';
import type { Text } from '../ui/text';
import type { Word } from './scenes';

export type Result = readonly [conceptId: string, firstTry: boolean];
/** The screens inside the island. The phone's Back button goes from any of them to the island. */
export type Place =
  | { at: 'lesson'; n: number; k: number }
  | { at: 'questions'; n: number }
  | { at: 'after'; n: number; ok: boolean }
  | { at: 'stages' }
  | { at: 'intro'; mode: Mode }
  | { at: 'play'; mode: Mode }
  | { at: 'quiz' }
  | { at: 'can'; results: readonly Result[] };

export interface Isle {
  band: AgeBand;
  boat: Boat;
  pack: Pack;
  text: Text;
  /** Ages 8–12, «in a few words». */
  brief: boolean;
  word: Word;
  /** Changes the progress and keeps it. */
  learn: (change: (boat: Boat) => Boat) => void;
  open: (place: Place) => void;
  toIsland: () => void;
  beep: (good: boolean) => void;
}
const Context = createContext<Isle | null>(null);
export const IsleProvider = Context.Provider;
export function useIsle(): Isle {
  const isle = useContext(Context);
  if (!isle) throw new Error('useIsle: outside the island');
  return isle;
}

/** Stages of the game, and the skill each one shows. */
export const STAGES = [
  { mode: 'steer', skill: 'steer' },
  { mode: 'trim', skill: 'trim' },
  { mode: 'full', skill: 'route' },
] as const;
export const stageDone = (boat: Boat, mode: Mode) => STAGES.some((s) => s.mode === mode && Object.hasOwn(boat.skills, s.skill));
/** Kids play the stages in order, so they never choose. */
export function toGame({ band, boat }: Pick<Isle, 'band' | 'boat'>): Place {
  if (band !== 'kids') return { at: 'stages' };
  return { at: 'intro', mode: STAGES.find((s) => !stageDone(boat, s.mode))?.mode ?? 'full' };
}

/** Ages 8–12 hear it from the buoy. */
export function Say({ children }: { children: ReactNode }) {
  const { band } = useIsle();
  if (band !== 'kids') return <p>{children}</p>;
  return (
    <div className="guide">
      <Buoy face />
      <p>{children}</p>
    </div>
  );
}
/** Trial builds only: a public one has nothing that waits for a coach. */
export function Waits({ review }: { review: Review }) {
  const { text } = useIsle();
  return review === 'coach' && <span className="tag">{text.coach}</span>;
}
export function Top({ children }: { children?: ReactNode }) {
  const { text, toIsland } = useIsle();
  return (
    <div className="row between">
      <button className="btn alt" onClick={toIsland}>
        {text.toIsland}
      </button>
      {children}
    </div>
  );
}
