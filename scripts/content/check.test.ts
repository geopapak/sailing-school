import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { BANDS } from '../../src/content/types.ts';
import { checkContent, publicPacks } from './check.ts';
import { contentPlugin } from './plugin.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- tests break the JSON on purpose */
const CONCEPTS = 'concepts/wind.json';
const KIDS = 'el/kids/wind.json';
let dir = '';
beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'content-')), 'content');
  cpSync('content', dir, { recursive: true });
});
afterEach(() => rmSync(join(dir, '..'), { recursive: true }));

const edit = (file: string, change: (json: any) => void) => {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  change(json);
  writeFileSync(join(dir, file), JSON.stringify(json));
};
const approve = () => {
  edit(CONCEPTS, (c) => (c[0].reviewedBy = ['sailor', 'coach']));
  for (const band of BANDS)
    edit(`el/${band}/wind.json`, (f) => [...f.lessons, ...f.questions].forEach((item) => (item.review = 'ok')));
};
const addConcept = (id: string, prerequisites: string[]) => {
  edit(CONCEPTS, (c) => c.push({ ...c[0], id, prerequisites }));
  for (const band of BANDS)
    edit(`el/${band}/wind.json`, (f) => {
      f.lessons.push({ ...f.lessons[0], conceptId: id });
      for (const q of f.questions.slice(0, 2)) f.questions.push({ ...q, id: q.id.replace('1', '9'), conceptId: id });
    });
};

test('the real content has no problems', () => {
  expect(checkContent(resolve('content')).problems).toEqual([]);
});

test.each<[string, string, (json: any) => void, string]>([
  ['missing explanation', KIDS, (f) => delete f.questions[0].wrong[0].why, 'questions.0.wrong.0.why'],
  ['empty explanation', KIDS, (f) => (f.questions[0].wrong[0].why = ''), 'empty text'],
  ['blank text', KIDS, (f) => (f.lessons[0].title = ' '), 'starts or ends with a space'],
  ['HTML in text', KIDS, (f) => (f.lessons[0].text = '<b>x</b>'), 'must not contain'],
  ['empty ui text', 'el/ui.json', (f) => (f.appName = ''), 'appName: empty text'],
  ['text missing for one band', 'el/teens/ui.json', (f) => delete f.home, 'el/teens/ui.json: missing home'],
  ['unknown field', KIDS, (f) => (f.questions[0].extra = 1), 'extra'],
  ['duplicate id', KIDS, (f) => (f.questions[1].id = 'K1a'), 'K1a: duplicate id'],
  ['duplicate id across bands', KIDS, (f) => (f.questions[1].id = 'T1a'), 'T1a: duplicate id'],
  ['unknown concept', KIDS, (f) => (f.questions[0].conceptId = 'wind.nothing'), 'unknown concept wind.nothing'],
  ['missing lesson', KIDS, (f) => (f.lessons = []), 'needs exactly one lesson'],
  ['too few questions', KIDS, (f) => f.questions.pop(), 'needs at least 2 questions'],
  ['too few choices', 'el/adults/wind.json', (f) => f.questions[0].wrong.pop(), 'needs 2 to 2 wrong answers'],
  ['equal answers', KIDS, (f) => (f.questions[0].right = 'από τον νότο'), 'two equal answers'],
  ['approval without a coach', KIDS, (f) => (f.questions[0].review = 'ok'), '"ok" needs both sailor and coach'],
  ['unknown prerequisite', CONCEPTS, (c) => c[0].prerequisites.push('wind.nothing'), 'unknown prerequisite'],
  ['circular prerequisites', CONCEPTS, (c) => c[0].prerequisites.push('wind.direction'), 'circular prerequisites'],
  ['duplicate concept', CONCEPTS, (c) => c.push(c[0]), 'wind.direction: duplicate id'],
  ['wrong island', CONCEPTS, (c) => (c[0].id = 'boat.parts'), 'wrong island'],
])('reports %s', (_name, file, change, problem) => {
  edit(file, change);
  expect(checkContent(dir).problems.join('\n')).toContain(problem);
});

test('reports a missing age band, broken JSON and unexpected files', () => {
  rmSync(join(dir, 'el/teens'), { recursive: true });
  writeFileSync(join(dir, KIDS), '{');
  writeFileSync(join(dir, 'el/extra.json'), '{}');
  const { problems } = checkContent(dir);
  expect(problems).toContain('el/teens/wind.json: missing file');
  expect(problems).toContain(`${KIDS}: not valid JSON`);
  expect(problems).toContain('el/extra.json: unexpected file');
});

test('reports a long circle of prerequisites without hanging', () => {
  addConcept('wind.second', ['wind.direction']);
  expect(checkContent(dir).problems).toEqual([]);
  edit(CONCEPTS, (c) => c[0].prerequisites.push('wind.second'));
  expect(checkContent(dir).problems).toContain('wind.direction: circular prerequisites');
});

test('public packs keep approved content and drop what depends on unapproved content', () => {
  approve();
  addConcept('wind.second', ['wind.direction']);
  expect(publicPacks(checkContent(dir).packs).map((p) => p.questions.length)).toEqual([4, 4, 4]);
  edit(KIDS, (f) => (f.lessons[0].review = 'coach'));
  expect(checkContent(dir).problems).toEqual([]);
  expect(publicPacks(checkContent(dir).packs)).toEqual([]);
});

test('one unapproved question among approved ones never reaches a public build', async () => {
  approve();
  edit(KIDS, (f) => f.questions.push({ ...f.questions[0], id: 'K1c', text: 'Ανέγκριτη;', review: 'coach' }));
  const kids = publicPacks(checkContent(dir).packs).find((p) => p.band === 'kids');
  expect(kids?.questions.map((q) => q.id)).toEqual(['K1a', 'K1b']);
  expect((await output('production')).map(([, body]) => body).join()).not.toContain('Ανέγκριτη');
});

const output = async (mode: string) => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    mode,
    plugins: [contentPlugin(dir)],
    publicDir: false,
    build: { write: false, lib: { entry: 'src/content/index.ts', formats: ['es'] } },
  });
  const bundles = Array.isArray(result) ? result : [result as Exclude<typeof result, { close: unknown }>];
  return bundles.flatMap((b: any) => b.output).map((o) => [o.fileName as string, String(o.code ?? o.source)] as const);
};

test('a public build contains no unreviewed content, a trial build does', async () => {
  const everything = (files: (readonly [string, string])[]) => files.map(([, body]) => body).join('\n');
  expect(everything(await output('production'))).not.toContain('βορρά');
  const trial = await output('trial');
  expect(everything(trial)).toContain('βορρά');
  const packs = trial.map(([name]) => name).filter((n) => n.startsWith('content/'));
  expect(packs).toHaveLength(3);
  for (const name of packs) expect(everything(trial.filter(([n]) => n.endsWith('js')))).toContain(`/${name}`);
});

test('a new question needs only a content change, and gets a new file name', async () => {
  approve();
  const before = (await output('production')).map(([name]) => name);
  edit(KIDS, (f) => f.questions.push({ ...f.questions[0], id: 'K1c', text: 'Νέα ερώτηση;' }));
  const after = await output('production');
  expect(after.find(([name]) => name.includes('kids'))?.[1]).toContain('Νέα ερώτηση;');
  expect(after.filter(([name]) => name.startsWith('content/') && !before.includes(name))).toHaveLength(1);
});

test('a build with content problems fails', async () => {
  edit(KIDS, (f) => f.questions.pop());
  await expect(output('production')).rejects.toThrow('needs at least 2 questions');
});
