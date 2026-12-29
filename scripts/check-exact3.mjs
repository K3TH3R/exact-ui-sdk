#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bin =
  process.env.EXACT3_BIN ||
  join(root, '.exact', 'checkout', 'target', 'debug', 'exact');
const jsonOut = process.argv.includes('--json');
const scanFixtures = process.argv.includes('--fixtures');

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

if (scanFixtures) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const apps = readdirSync(join(root, 'test'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, 'test', entry.name, 'app.contract')))
    .map((entry) => `test/${entry.name}`)
    .sort();
  const reasonCounts = new Map();
  const passedApps = [];
  const failedApps = [];
  for (const app of apps) {
    const dir = mkdtempSync(join(tmpdir(), 'exact3-fixture-'));
    try {
      cpSync(join(root, app), dir, { recursive: true, dereference: true });
      const dep = join(dir, 'node_modules', pkg.name);
      mkdirSync(dep, { recursive: true });
      cpSync(join(root, 'package.json'), join(dep, 'package.json'));
      cpSync(join(root, 'src'), join(dep, 'src'), { recursive: true });
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({ name: 'probe', private: true, dependencies: { [pkg.name]: pkg.version } }),
      );
      const extra = existsSync(join(root, app, 'app.json'))
        ? JSON.parse(readFileSync(join(root, app, 'app.json'), 'utf8'))
        : {};
      writeFileSync(
        join(dir, 'app.json'),
        JSON.stringify({
          name: 'Controls',
          app: { id: 'dev.example.controls', name: 'Controls' },
          web_mounted_references: true,
          host: { web: {} },
          ...extra,
        }),
      );
      try {
        execFileSync(bin, ['--static-web', 'build', dir, '--out', join(dir, 'dist'), '--dev', '--json'], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        passedApps.push(app);
      } catch (err) {
        let msgs = [];
        let detailed = [];
        try {
          const env = JSON.parse(String(err.stdout || '{}'));
          detailed = (env.findings || []).map((f) => ({
            code: f.code,
            file: f.file,
            line: f.line,
            message: String(f.message || ''),
          }));
          msgs = detailed.map((f) => f.message.split(';')[0].slice(0, 100));
        } catch {
          const raw = String(err.stdout || err.stderr || err.message).slice(0, 200);
          msgs = [raw.slice(0, 100)];
          detailed = [{ message: raw }];
        }
        failedApps.push({ fixture: app, findings: detailed });
        for (const msg of new Set(msgs.filter(Boolean))) {
          reasonCounts.set(msg, (reasonCounts.get(msg) ?? 0) + 1);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const fixtureSummary = {
    exact3Binary: resolve(bin),
    totalFixtures: apps.length,
    passed: passedApps.length,
    failed: failedApps.length,
    passedFixtures: passedApps,
    failedFixtures: failedApps,
    topReasons: Object.fromEntries([...reasonCounts.entries()].sort((a, b) => b[1] - a[1])),
  };
  if (jsonOut) {
    console.log(JSON.stringify(fixtureSummary, null, 2));
  } else {
    console.log(`Exact 3 static-web build: ${fixtureSummary.passed}/${fixtureSummary.totalFixtures} fixtures pass`);
    console.log('Top refusal reasons (by fixture count):');
    for (const [reason, count] of Object.entries(fixtureSummary.topReasons).slice(0, 25)) {
      console.log(`  ${String(count).padStart(4)}  ${reason}`);
    }
  }
  process.exit(0);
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
