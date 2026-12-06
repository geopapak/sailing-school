// Run by `npm run content`.
import { resolve } from 'node:path';
import { checkContent, publicPacks } from './content/check.ts';

const { problems, packs, concepts } = checkContent(resolve('content'));
for (const problem of problems) console.log(problem);
if (problems.length) process.exit(1);
const count = (list: typeof packs) => list.reduce((sum, p) => sum + p.questions.length, 0);
console.log(
  `${concepts.length} concepts, ${count(packs)} questions, ${count(publicPacks(packs))} of them approved for a public build`,
);
