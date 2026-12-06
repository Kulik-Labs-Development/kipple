// Strict build wrapper (2b hardening): vite build has no flag to fail on
// warnings, so the wrapper tees the output and exits non-zero on any
// warning line. Justified classes are suppressed at the source (svelte
// compilerOptions.warningFilter in vite.config.ts + per-site svelte-ignore
// comments), so a warning reaching this point is a regression.
import { spawn } from 'node:child_process';
import process from 'node:process';

const child = spawn('pnpm', ['exec', 'vite', 'build'], { stdio: ['ignore', 'pipe', 'pipe'] });

let failed = false;
const isWarning = (line) => line.includes('[vite-plugin-svelte]') || line.includes('(!)') || /warn/i.test(line);
const report = (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);
  for (const line of text.split('\n')) {
    if (isWarning(line)) failed = true;
  }
};
child.stdout.on('data', report);
child.stderr.on('data', report);
child.on('close', (code) => {
  if (failed) {
    process.stderr.write('\nbuild failed: warnings present (strict build — fix or justify each)\n');
    process.exit(1);
  }
  process.exit(code ?? 1);
});
