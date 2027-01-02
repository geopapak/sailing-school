import { expect, test } from 'vitest';
import concepts from '../../content/concepts/wind.json';
import pack from '../../content/el/kids/wind.json';
import { WIND } from './wind';

test('the map counts what the island really has', () => {
  expect(WIND.concepts).toEqual(pack.lessons.map((l) => l.conceptId));
  expect([...WIND.concepts].sort()).toEqual(concepts.map((c) => c.id).sort());
  const words = Object.keys(pack.game.texts).filter((k) => k.startsWith('skill.'));
  expect(WIND.skills.map((id) => `skill.${id}`).sort()).toEqual(words.sort());
});
