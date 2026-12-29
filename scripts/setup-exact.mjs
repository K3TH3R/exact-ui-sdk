#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const compat = JSON.parse(readFileSync(join(root, 'compatibility.json'), 'utf8'));
const commit = compat.exact;
if (!commit) throw new Error('compatibility.json is missing the pinned "exact" commit.');

const repoUrl = process.env.EXACT_REPO ?? 'https://github.com/expo/exact.git';
const target = process.env.EXACT ?? join(root, '.exact', 'checkout');

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const tryRun = (cmd, args, cwd) => {
  try {
    execFileSync(cmd, args, { cwd, stdio: 'inherit' });
    return true;
  } catch {
    return false;
  }
};

mkdirSync(target, { recursive: true });
if (!existsSync(join(target, '.git'))) {
  run('git', ['init'], target);
  run('git', ['remote', 'add', 'origin', repoUrl], target);
}
if (!tryRun('git', ['fetch', '--depth=1', 'origin', commit], target)) {
  run('git', ['fetch', 'origin', 'main'], target);
}
run('git', ['checkout', '--force', '--detach', commit], target);
run('bun', ['install', '--frozen-lockfile'], target);
const exactBin = join(target, 'target', 'debug', 'exact');
if (!existsSync(exactBin) || process.env.EXACT_REBUILD === '1') {
  execFileSync('cargo', ['build', '--bin', 'exact'], {
    cwd: target,
    stdio: 'inherit',
    env: { ...process.env, CARGO_NET_GIT_FETCH_WITH_CLI: 'true' },
  });
}
console.log(`Exact 3 checkout ready at ${target} (${commit.slice(0, 9)})`);
console.log(`Run tests with: EXACT=${target} bun test-web.mjs --fixture test/button`);
