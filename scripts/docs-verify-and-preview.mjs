#!/usr/bin/env node
/**
 * Build component previews (when Exact is available or not skipped), verify docs
 * sync/links/anchors/preview chunks/boundaries/secrets, run Astro build & TypeScript
 * check, and optionally launch `astro preview` when `--serve` is passed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export function buildVerifyPlan(argv, { hasExact }) {
  const skipPreviews = argv.includes('--skip-previews');
  const serve = argv.includes('--serve');
  const onlyIdx = argv.indexOf('--only');
  const only = onlyIdx !== -1 ? argv[onlyIdx + 1] : null;
  if (onlyIdx !== -1 && (!only || only.startsWith('--'))) {
    throw new Error('--only requires a comma-separated list of preview slugs');
  }

  const steps = [];
  if (!skipPreviews) {
    if (!hasExact) {
      throw new Error(
        'Pinned Expo Exact checkout not found (.exact/checkout or EXACT env). Run `npm run exact:setup`, set EXACT=/path/to/exact, or pass `--skip-previews`.',
      );
    }
    const previewArgs = ['run', 'docs:previews'];
    if (only) previewArgs.push('--', '--only', only);
    steps.push({ label: 'Build component previews & copy dynamic chunks', cmd: 'npm', args: previewArgs });
  }

  steps.push(
    { label: 'Verify docs data sync', cmd: 'npm', args: ['run', 'docs:check'] },
    { label: 'Verify docs links, anchors, exports, and preview chunks', cmd: 'npm', args: ['run', 'docs:verify'] },
    { label: 'Verify module boundaries', cmd: 'npm', args: ['run', 'boundary:check'] },
    { label: 'Verify zero tracked secrets', cmd: 'npm', args: ['run', 'secret:check'] },
    { label: 'Build Astro docs site', cmd: 'npm', args: ['run', 'docs:build'] },
    { label: 'Type-check Astro docs', cmd: 'npx', args: ['tsc', '-p', 'docs/tsconfig.json', '--noEmit'] },
  );

  if (serve) {
    steps.push({ label: 'Start local Astro preview server', cmd: 'npm', args: ['--prefix', 'docs', 'run', 'preview'] });
  }

  return steps;
}

function main() {
  const exactDir = resolve(process.env.EXACT || join(ROOT, '.exact', 'checkout'));
  const hasExact = existsSync(join(exactDir, 'host', 'web-js', 'build.mjs'));
  const steps = buildVerifyPlan(process.argv.slice(2), { hasExact });

  for (const step of steps) {
    console.log(`\n==> ${step.label}`);
    execFileSync(step.cmd, step.args, { cwd: ROOT, stdio: 'inherit', env: process.env });
  }
  console.log('\ndocs:verify-and-preview passed.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
