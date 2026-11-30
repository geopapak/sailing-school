import type { AgeBand } from '../content/types';

// A new name, sail or deadline needs a schema bump: older versions replace unknown ones.
export const BOAT_NAMES = ['gull', 'dolphin', 'wave', 'star', 'meltemi', 'horizon'] as const;
export const SAIL_COLORS = ['white', 'yellow', 'coral', 'green', 'sky', 'lilac'] as const;
export const DEADLINES = ['none', 'first-lesson', 'holidays'] as const;
export const MAX_BOATS = 6;
export const MAX_GOALS = 2;

export type BoatName = (typeof BOAT_NAMES)[number];
export type SailColor = (typeof SAIL_COLORS)[number];
export type WhenId = (typeof DEADLINES)[number];

// Ids come from content, and from newer versions too: unknown ones are kept, never shown.
export type SkillId = string;
export type ConceptId = string;
export type GoalId = string;
export type GameId = string;

export interface Boat {
  id: string; // random UUID, local only
  schema: 1;
  band: AgeBand | '';
  name: BoatName;
  sail: SailColor;
  prefs: { brief: boolean; sound: boolean };
  goals: { id: GoalId; when: WhenId }[];
  /** Last change of the settings above. They travel together: the newest wins. */
  updated: number;

  // Everything below only grows when two copies meet.
  skills: Record<SkillId, { at: number }>;
  concepts: Record<ConceptId, { ok: boolean; ever: boolean; at: number }>;
  reached: Record<GoalId, { at: number }>;
  /** Smaller is better (a time). */
  best: Record<GameId, number>;
}

/**
 * `removed`: this boat was deleted elsewhere (another tab), so it is not brought back.
 * `full`: there are already six boats. `memory`: kept until the page closes, not on the device.
 */
export type SaveResult = 'saved' | 'memory' | 'removed' | 'full';

export type ImportResult =
  | { status: 'ok'; total: number; came: number } // boats in the file, boats that fitted
  | { status: 'not-ours' | 'newer' | 'too-large' };

export interface StoreStatus {
  savedAt: number; // last write on this device, by any tab; 0: never
  failing: boolean;
  readOnly: boolean; // data of a newer version: shown as such, never overwritten
  rescued: boolean; // unreadable data was set aside
}

export interface ProgressStore {
  // Reading and saving never reject. Deleting rejects when the device did not do it.
  list(): Promise<Boat[]>;
  load(id: string): Promise<Boat | null>;
  save(boat: Boat): Promise<SaveResult>;
  remove(id: string): Promise<void>;
  removeAll(): Promise<void>;
  exportBackup(): Promise<string>;
  importBackup(text: string): Promise<ImportResult>;
  status(): StoreStatus;
}
