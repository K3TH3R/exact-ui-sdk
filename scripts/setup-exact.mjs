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

mkdirSync(dirname(target), { recursive: true });
if (!existsSync(join(target, '.git'))) {
  run('git', ['clone', '--filter=blob:none', '--no-checkout', repoUrl, target], root);
}
run('git', ['fetch', 'origin', commit], target);
run('git', ['checkout', '--detach', commit], target);
run('bun', ['install', '--frozen-lockfile'], target);
console.log(`Exact checkout ready at ${target} (${commit.slice(0, 9)})`);
console.log(`Run tests with: EXACT=${target} bun test-web.mjs --fixture test/button`);
