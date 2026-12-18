#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bin =
  process.env.EXACT3_BIN ||
  join(root, '.exact', 'checkout-v3', 'target', 'debug', 'exact');
const jsonOut = process.argv.includes('--json');

if (!existsSync(bin)) {
  console.error(
    `Exact 3 binary not found at ${bin}.\nBuild it from an expo/exact main checkout with \`cargo build --bin exact\` and pass EXACT3_BIN=/path/to/exact.`,
  );
  process.exit(2);
}

function walkContracts(dir, prefix = '') {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkContracts(join(dir, entry.name), rel));
    else if (entry.name.endsWith('.contract')) out.push(rel);
  }
  return out.sort();
}

const files = walkContracts(join(root, 'src'), 'src');

const codeCounts = new Map();
const perFile = [];
let passed = 0;

for (const file of files) {
  let stdout = '';
  let exitCode = 0;
  try {
    stdout = execFileSync(bin, ['check', '--json', file], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    exitCode = err.status ?? 1;
    stdout = String(err.stdout || '');
  }

  let findings = 0;
  const codes = {};
  const matches = [...stdout.matchAll(/\[([a-z0-9-]+)\]/g)];
  for (const [, code] of matches) {
    codes[code] = (codes[code] ?? 0) + 1;
    codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
    findings += 1;
  }

  if (exitCode === 0) passed += 1;
  perFile.push({ file, ok: exitCode === 0, findings, codes });
}

const summary = {
  exact3Binary: resolve(bin),
  totalFiles: files.length,
  passed,
  failed: files.length - passed,
  diagnosticCounts: Object.fromEntries(
    [...codeCounts.entries()].sort((a, b) => b[1] - a[1]),
  ),
  perFile,
};

if (jsonOut) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(
    `Exact 3 readiness: ${summary.passed}/${summary.totalFiles} .contract files pass \`exact check\``,
  );
  console.log('Top diagnostic codes:');
  for (const [code, count] of Object.entries(summary.diagnosticCounts).slice(0, 15)) {
    console.log(`  ${String(count).padStart(5)}  ${code}`);
  }
}
