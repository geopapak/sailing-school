// Reads content/ and reports every problem at once (S-006, criteria 10-12).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';
import { BANDS, ISLANDS, LOCALES, packKey, type AgeBand, type Concept, type Pack } from '../../src/content/types.ts';
import { bandFile, concepts as conceptsFile, uiFile } from './schema.ts';

export interface Checked {
  problems: string[];
  concepts: Concept[];
  packs: Pack[];
}

/** The map asks for 2 to 3 choices for kids and 3 for the others. */
const WRONG: Record<AgeBand, [number, number]> = { kids: [1, 2], teens: [2, 2], adults: [2, 2] };
export const MIN_QUESTIONS = 2;

export function checkContent(root: string): Checked {
  const problems: string[] = [];
  const concepts: Concept[] = [];
  const packs: Pack[] = [];

  const read = <T>(file: string, schema: z.ZodType<T>): T | undefined => {
    const path = join(root, file);
    if (!existsSync(path)) return void problems.push(`${file}: missing file`);
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return void problems.push(`${file}: not valid JSON`);
    }
    const result = schema.safeParse(json);
    if (result.success) return result.data;
    for (const issue of result.error.issues) problems.push(`${file}: ${issue.path.join('.')}: ${issue.message}`);
  };

  const expected = new Set([...ISLANDS.map((i) => `concepts/${i}.json`), ...LOCALES.map((l) => `${l}/ui.json`)]);
  for (const l of LOCALES) for (const b of BANDS) expected.add(`${l}/${b}/ui.json`);
  for (const l of LOCALES) for (const b of BANDS) for (const i of ISLANDS) expected.add(`${packKey(l, b, i)}.json`);
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll('\\', '/');
    if (!expected.has(file)) problems.push(`${file}: unexpected file`);
  }

  for (const island of ISLANDS) {
    for (const concept of read(`concepts/${island}.json`, conceptsFile) ?? []) {
      const where = `concepts/${island}.json: ${concept.id}`;
      if (concept.island !== island || !concept.id.startsWith(`${island}.`)) problems.push(`${where}: wrong island`);
      if (concepts.some((c) => c.id === concept.id)) problems.push(`${where}: duplicate id`);
      concepts.push(concept);
    }
  }
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const leadsTo = (from: string, target: string, seen = new Set<string>()): boolean =>
    (byId.get(from)?.prerequisites ?? []).some(
      (p) => p === target || (!seen.has(p) && leadsTo(p, target, seen.add(p))),
    );
  for (const c of concepts) {
    for (const p of c.prerequisites) if (!byId.has(p)) problems.push(`${c.id}: unknown prerequisite ${p}`);
    if (leadsTo(c.id, c.id)) problems.push(`${c.id}: circular prerequisites`);
  }

  for (const locale of LOCALES) {
    const common = read(`${locale}/ui.json`, uiFile) ?? {};
    const questionIds = new Set<string>();
    const bandTexts = BANDS.map((b) => [b, read(`${locale}/${b}/ui.json`, uiFile) ?? {}] as const);
    for (const key of new Set(bandTexts.flatMap(([, t]) => Object.keys(t))))
      for (const [b, t] of bandTexts)
        // A band may replace a common text. The guide character speaks only to kids.
        if (!Object.hasOwn(t, key) && !Object.hasOwn(common, key) && !(key.startsWith('guide') && b !== 'kids'))
          problems.push(`${locale}/${b}/ui.json: missing ${key}`);
    for (const band of BANDS) {
      for (const island of ISLANDS) {
        const file = `${packKey(locale, band, island)}.json`;
        const data = read(file, bandFile);
        if (!data) continue;
        const own = concepts.filter((c) => c.island === island);

        for (const item of [...data.lessons, ...data.questions]) {
          const name = 'id' in item ? item.id : `lesson ${item.conceptId}`;
          const concept = own.find((c) => c.id === item.conceptId);
          if (!concept) problems.push(`${file}: ${name}: unknown concept ${item.conceptId}`);
          else if (item.review === 'ok' && !(concept.reviewedBy.includes('sailor') && concept.reviewedBy.includes('coach')))
            problems.push(`${file}: ${name}: "ok" needs both sailor and coach in reviewedBy`);
        }
        for (const l of data.lessons) {
          if (band !== 'kids' && l.steps?.some((s) => s.brief))
            problems.push(`${file}: lesson ${l.conceptId}: "brief" is only for kids`);
          if (band === 'kids' && l.steps?.some((s) => !s.brief))
            problems.push(`${file}: lesson ${l.conceptId}: every step needs "brief"`);
        }
        if (data.game?.brief && band !== 'kids') problems.push(`${file}: game: "brief" is only for kids`);
        for (const key of Object.keys(data.game?.brief ?? {}))
          if (!Object.hasOwn(data.game?.texts ?? {}, key)) problems.push(`${file}: game: brief: unknown ${key}`);
        // The game teaches too: its words need the same two approvals, for every concept it uses.
        if (data.game?.review === 'ok' && !own.every((c) => c.reviewedBy.includes('sailor') && c.reviewedBy.includes('coach')))
          problems.push(`${file}: game: "ok" needs both sailor and coach in reviewedBy`);
        for (const q of data.questions) {
          if (q.image && band !== 'kids') problems.push(`${file}: ${q.id}: pictures are only for kids`);
          if (questionIds.has(q.id)) problems.push(`${file}: ${q.id}: duplicate id`);
          questionIds.add(q.id);
          const [min, max] = WRONG[band];
          if (q.wrong.length < min || q.wrong.length > max)
            problems.push(`${file}: ${q.id}: needs ${min} to ${max} wrong answers`);
          const choices = [q.right, ...q.wrong.map((w) => w.text)].map((t) => t.toLocaleLowerCase('el'));
          if (new Set(choices).size !== choices.length) problems.push(`${file}: ${q.id}: two equal answers`);
        }
        for (const c of own) {
          if (data.lessons.filter((l) => l.conceptId === c.id).length !== 1)
            problems.push(`${file}: ${c.id}: needs exactly one lesson`);
          if (data.questions.filter((q) => q.conceptId === c.id).length < MIN_QUESTIONS)
            problems.push(`${file}: ${c.id}: needs at least ${MIN_QUESTIONS} questions`);
        }
        const brief = own.map(({ id, prerequisites }) => ({ id, prerequisites }));
        packs.push({ schema: 1, locale, band, island, concepts: brief, ...data });
      }
    }
    for (const island of ISLANDS) {
      const games = packs.filter((p) => p.locale === locale && p.island === island);
      if (!games.some((p) => p.game)) continue;
      const keys = new Set(games.flatMap((p) => Object.keys(p.game?.texts ?? {})));
      for (const p of games)
        for (const key of keys)
          if (!Object.hasOwn(p.game?.texts ?? {}, key))
            problems.push(`${packKey(locale, p.band, island)}.json: game: missing ${key}`);
    }
  }
  return { problems, concepts, packs };
}

/**
 * Public builds: an island is there only when a coach has approved all of it, that is every lesson,
 * enough questions of every concept and the words of the game, in every band (S-007, criterion 42).
 * Until then the map says «coming». Questions that still wait are left out.
 */
export function publicPacks(packs: Pack[]): Pack[] {
  const ready = (p: Pack) =>
    p.game?.review === 'ok' &&
    p.concepts.length > 0 &&
    p.concepts.every(
      ({ id }) =>
        p.lessons.some((l) => l.conceptId === id && l.review === 'ok') &&
        p.questions.filter((q) => q.conceptId === id && q.review === 'ok').length >= MIN_QUESTIONS,
    );
  const waits = new Set(packs.filter((p) => !ready(p)).map((p) => `${p.locale}/${p.island}`));
  return packs
    .filter((p) => !waits.has(`${p.locale}/${p.island}`))
    .map((p) => ({ ...p, questions: p.questions.filter((q) => q.review === 'ok') }));
}
