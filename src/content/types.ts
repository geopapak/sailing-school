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

export interface Lesson {
  conceptId: string;
  title: string;
  text: string;
  review: Review;
}

export interface Question {
  id: string;
  conceptId: string;
  text: string;
  right: string;
  wrong: { text: string; why: string }[];
  review: Review;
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
}

/** Pack key ("el/kids/wind") to URL. Part of the app bundle, so it always matches this version. */
export type Manifest = Record<string, string>;

export const packKey = (locale: Locale, band: AgeBand, island: IslandId) => `${locale}/${band}/${island}`;
