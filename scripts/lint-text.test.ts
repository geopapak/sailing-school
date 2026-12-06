import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

const eslint = new ESLint();
const errors = async (code: string, filePath = 'src/app/Sample.tsx') =>
  (await eslint.lintText(code, { filePath }))[0]!.messages.filter((m) => m.ruleId?.startsWith('no-restricted'));

test.each([
  'export const A = () => <p>Hello</p>;',
  'export const A = () => <p>{"Hello"}</p>;',
  'export const A = () => <p>{`Hello`}</p>;',
  'export const A = () => <img alt="Boat" src="a.png" />;',
  'export const A = () => <button aria-label={"Close"} />;',
  'export const A = (p: { n: number }) => <img src="a.png" alt={`Boat ${p.n}`} />;',
  'export const a = "Καλημέρα";',
  'export const a = (n: number) => `Έχεις ${n}`;',
  "import { z } from 'zod'; export default z;",
])('rejects %s', async (code) => {
  expect(await errors(code)).not.toEqual([]);
});

test.each([
  'export const A = (p: { t: string }) => <p className="big" aria-label={p.t}>{p.t}</p>;',
  'export const A = (p: { t: Record<string, string>; k: string }) => <p aria-label={p.t[`sail.${p.k}`]} />;',
  'export const A = (p: { n: number }) => <p>{p.n} / {"·"}</p>;',
  'export const A = () => <img alt="" src="a.png" />; // σχόλιο',
])('accepts %s', async (code) => {
  expect(await errors(code)).toEqual([]);
});

test('tests may contain text', async () => {
  expect(await errors('export const a = "Καλημέρα";', 'src/app/sample.test.ts')).toEqual([]);
});
