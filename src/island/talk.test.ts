import { expect, test } from 'vitest';
import type { GameWord } from '../content/types';
import { wind, type WindConfig, type WindState } from '../games/wind';
import { nearGybe, quiet, talk } from './talk';

const word = (key: GameWord) => key;
const start = (config: Partial<WindConfig> = {}) => wind.create({ band: 'kids', mode: 'full', ...config }, 1);
const line = (s: WindState, band: 'kids' | 'adults' = 'kids') => talk(quiet, s, [], 0.1, band, word).line;

test('says what the sail does, and what to do only when it stays so', () => {
  const s = { ...start({ mode: 'trim' }), boom: 80 };
  let t = talk(quiet, s, [], 0.1, 'kids', word);
  expect(t.line).toBe('luff');
  t = talk(t, { ...s, t: 3.9 }, [], 0.1, 'kids', word);
  expect(t.line).toBe('luff');
  t = talk(t, { ...s, t: 4.2 }, [], 0.1, 'kids', word);
  expect(t.line).toBe('luff.do');
  expect(talk(t, { ...s, t: 4.3, boom: 45 }, [], 0.1, 'kids', word).line).toBe('good');
});
test('an event keeps the line for a while, the last one wins, and the end stays', () => {
  const s = { ...start(), boom: 45 };
  let t = talk(quiet, s, ['buoy', 'tack'], 0.1, 'kids', word);
  expect(t.line).toBe('tack');
  t = talk(t, s, [], 2, 'kids', word);
  expect(t.line).toBe('tack');
  expect(talk(t, s, [], 1, 'kids', word).line).toBe('good');
  const end = talk(quiet, s, ['buoy', 'done'], 0.1, 'kids', word);
  expect(talk(end, s, [], 1000, 'kids', word).line).toBe('done');
  expect(talk(quiet, start({ mode: 'trim' }), ['trimOk', 'done'], 0.1, 'kids', word).line).toBe('done.trim');
});
test('stuck comes first, and a buoy upwind asks for zigzag, not from adults', () => {
  const upwind = { ...start(), next: 1, x: 85, y: 330, heading: 60, boom: 20 };
  expect(line(upwind)).toBe('zig');
  expect(line(upwind, 'adults')).toBe('good');
  expect(line({ ...upwind, heading: 0, stuck: 2 })).toBe('stuck');
  expect(line({ ...upwind, edge: true })).toBe('edge');
  expect(line({ ...upwind, heading: 10 })).toBe('dead');
});
test('the steps before a gybe come near the run, never in the sail stage or after the end', () => {
  expect(nearGybe({ ...start(), heading: 150 })).toBe(true);
  expect(nearGybe({ ...start(), heading: 140 })).toBe(false);
  expect(nearGybe({ ...start(), heading: 150, done: true })).toBe(false);
  expect(nearGybe({ ...start({ mode: 'trim' }), heading: 170 })).toBe(false);
});
