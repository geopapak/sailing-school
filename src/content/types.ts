export const BANDS = ['kids', 'teens', 'adults'] as const;
export const LOCALES = ['el'] as const;
export const ISLANDS = ['wind'] as const;

export type AgeBand = (typeof BANDS)[number];
export type Locale = (typeof LOCALES)[number];
export type IslandId = (typeof ISLANDS)[number];

/** `coach`: waits for a real coach. Never part of a public build. */
export type Review = 'ok' | 'coach';

export interface Concept {
  id: string; // 'wind.direction'
  island: IslandId;
  goal: string; // for authors, never on screen
  prerequisites: string[];
  reviewedBy: ('sailor' | 'coach')[];
}

/**
 * The exercises the app can draw, each with the states its live line can talk about (S-007).
 * A lesson only picks one and gives it words.
 */
export const EXERCISES = {
  arrow: ['flag', 'water', 'feel', 'vane', 'odd', 'off'], // W1: turn the wind arrow until it agrees with the signs
  circle: ['inside', 'outside'], // W2: turn the boat all the way round
  harbours: ['off', 'zone', 'close', 'beam', 'broad', 'run'], // W3: sail to each harbour
  sides: ['port', 'starboard', 'zone', 'close', 'beam', 'broad', 'run'], // W3, adults: both tacks
  trim: ['right', 'luffing', 'tight'], // W4, first
  stop: ['pushing', 'slowing', 'zone'], // W4, second: stop from a run
  upwind: ['zone', 'straight', 'tack', 'stuck'], // W5, first
  compare: ['tack', 'gybe'], // W5, second
  calls: ['shout', 'duck', 'sheet', 'first'], // W5, third. first: something was pressed before telling the others
} as const;
export type ExerciseId = keyof typeof EXERCISES;

/** Drawings for the questions of ages 8-12. The app holds the drawings, content only names them. */
export const PICTURES = [
  'compass', 'compass-north', 'flag', 'flag-wind', // W1
  'bow-to-wind', 'luffing', 'stuck', 'stuck-out', // W2
  'beam', 'beam-name', 'run', 'run-name', // W3
  'run-bare', 'run-open', 'beam-eased', 'turn-then-ease', // W4
  'bow-stern', 'tack', 'boom-over', 'duck', // W5
] as const;
export type PictureId = (typeof PICTURES)[number];

/** What a step says: the task, then one short screen after the other. */
export interface StepText {
  task: string;
  explain: string[];
  safety?: string[]; // «before you go out»
}

/** One exercise of a lesson and what it teaches. W4 has two, W5 has three. */
export interface LessonStep extends StepText {
  exercise: ExerciseId;
  live: Partial<Record<string, string>>; // keys: the states in EXERCISES
  found?: string;
  brief?: StepText; // ages 8-12, «in a few words»
}

export interface Lesson {
  conceptId: string;
  title: string;
  text: string; // until every lesson has steps
  why?: string; // ages 13-17 and 18+: why it matters, where you will need it
  steps?: LessonStep[];
  can?: string; // the line in «now I can…»
  review: Review;
}

export interface Question {
  id: string;
  conceptId: string;
  text: string;
  right: string;
  rightWhy?: string;
  wrong: { text: string; why: string }[];
  image?: { ask: PictureId; show?: PictureId }; // ages 8-12: with the question, and after a wrong answer
  review: Review;
}

/** Every word of the game of an island. Reviewed like a lesson, because it teaches too. */
export interface GameText {
  review: Review;
  texts: Record<string, string>;
  brief?: Record<string, string>; // ages 8-12: the same keys «in a few words», where they differ
}

/** What the app downloads: one island for one age band in one language. */
export interface Pack {
  schema: 1;
  locale: Locale;
  band: AgeBand;
  island: IslandId;
  concepts: Pick<Concept, 'id' | 'prerequisites'>[];
  lessons: Lesson[];
  questions: Question[];
  game?: GameText;
}

/** Pack key ("el/kids/wind") to URL. Part of the app bundle, so it always matches this version. */
export type Manifest = Record<string, string>;

export const packKey = (locale: Locale, band: AgeBand, island: IslandId) => `${locale}/${band}/${island}`;
