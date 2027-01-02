// One command for every check. One line per step; full output only for failures.
import { spawnSync } from 'node:child_process';

const steps = ['typecheck', 'lint', 'test', 'content', 'build', 'build:trial', 'size', 'e2e'];
const failed = [];
for (const step of steps) {
  if ((step === 'size' || step === 'e2e') && failed.some((f) => f.startsWith('build'))) {
    console.log(`SKIP ${step} (build failed)`);
    continue;
  }
  const start = Date.now();
  const run = spawnSync(`npm run -s ${step}`, { shell: true, encoding: 'utf8' });
  const ok = run.status === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${step} ${((Date.now() - start) / 1000).toFixed(1)}s`);
  if (!ok) {
    failed.push(step);
    console.log(`${run.stdout}${run.stderr}`.trim().split('\n').slice(-60).join('\n'));
  }
}
console.log(failed.length ? `QA FAILED: ${failed.join(', ')}` : 'QA PASSED');
process.exit(failed.length ? 1 : 0);
