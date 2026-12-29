#!/usr/bin/env bun
/**
 * Observational UI property-based fuzzer for exact-ui-sdk powered by pinned Antithesis Bombadil.
 *
 * Builds Exact web fixtures via Exact's `web-build`, serves each built fixture over an ephemeral
 * loopback HTTP server, drives Bombadil across desktop and mobile viewports, refuses vacuous
 * passes, auto-shrinks property violations, and emits SHA-256 evidence under `.local/bombadil/`.
 *
 * Usage:
 *   EXACT=.exact/checkout bun scripts/fuzz-ui.mjs [--suite pilot|all] [--fixture test/dialog ...]
 *     [--spec <spec.ts>] [--time <dur>] [--desktop-time <dur>] [--mobile-time <dur>]
 *     [--viewport desktop|mobile|both] [--shrink-time <dur>] [--no-shrink] [--out-dir <dir>]
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { BOMBADIL_VERSION, ensureBombadil } from './bombadil-pin.mjs';

const ROOT = dirname(dirname(import.meta.filename));
const SPECS_DIR = join(ROOT, 'scripts/bombadil/specs');
const BASE_SPEC = join(ROOT, 'scripts/bombadil/sdk-base.ts');
const DURATION_RE = /^\d+(?:s|m|h)$/;

export const PILOT_FIXTURES = Object.freeze([
  'test/dialog',
  'test/select',
  'test/menu',
  'test/menubar',
  'test/tabs',
  'test/otp-input',
  'test/toast',
  'test/together',
]);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
});

function requireDuration(flag, value) {
  if (!value || !DURATION_RE.test(value)) {
    throw new Error(`${flag} expects a duration like 20s or 2m, got '${value ?? ''}'`);
  }
  return value;
}

export function parseArgs(argv) {
  const fixtures = [];
  let suite = null;
  let docsMode = false;
  let specOverride = null;
  let desktopTime = '25s';
  let mobileTime = '15s';
  let viewportMode = 'both';
  let shrinkOnViolation = true;
  let shrinkTime = '45s';
  let outDir = null;
  let exactOverride = null;
  let exactCommitOverride = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--') continue;
    if (arg === '--docs') {
      docsMode = true;
    } else if (arg === '--fixture') {
      const next = argv[++i];
      if (!next || next.startsWith('--')) throw new Error('--fixture requires a fixture directory such as test/dialog');
      fixtures.push(next.replace(/\/+$/, ''));
    } else if (arg === '--suite') {
      const next = argv[++i];
      if (next !== 'pilot' && next !== 'all' && next !== 'docs') {
        throw new Error(`--suite expects 'pilot', 'all', or 'docs', got '${next ?? ''}'`);
      }
      if (next === 'docs') docsMode = true;
      else suite = next;
    } else if (arg === '--spec') {
      const next = argv[++i];
      if (!next || next.startsWith('--')) throw new Error('--spec requires a path to a Bombadil spec');
      specOverride = resolve(next);
    } else if (arg === '--time') {
      const dur = requireDuration('--time', argv[++i]);
      desktopTime = dur;
      mobileTime = dur;
    } else if (arg === '--desktop-time') {
      desktopTime = requireDuration(arg, argv[++i]);
    } else if (arg === '--mobile-time') {
      mobileTime = requireDuration(arg, argv[++i]);
    } else if (arg === '--viewport') {
      const next = argv[++i];
      if (!['desktop', 'mobile', 'both'].includes(next)) {
        throw new Error(`--viewport expects 'desktop', 'mobile', or 'both', got '${next ?? ''}'`);
      }
      viewportMode = next;
    } else if (arg === '--shrink-time') {
      shrinkTime = requireDuration(arg, argv[++i]);
    } else if (arg === '--no-shrink') {
      shrinkOnViolation = false;
    } else if (arg === '--out-dir') {
      const next = argv[++i];
      if (!next) throw new Error('--out-dir requires a path');
      outDir = resolve(next);
    } else if (arg === '--exact') {
      const next = argv[++i];
      if (!next) throw new Error('--exact requires a path to the pinned Expo Exact checkout');
      exactOverride = next;
    } else if (arg === '--exact-commit') {
      const next = argv[++i];
      if (!next) throw new Error('--exact-commit requires a git commit SHA');
      exactCommitOverride = next;
    } else {
      throw new Error(`unknown argument '${arg}'`);
    }
  }

  return {
    fixtures,
    docsMode,
    suite: fixtures.length > 0 || docsMode ? null : (suite ?? 'pilot'),
    specOverride,
    desktopTime,
    mobileTime,
    viewportMode,
    shrinkOnViolation,
    shrinkTime,
    outDir,
    exactOverride,
    exactCommitOverride,
  };
}

function resolveExactCheckout(override, exactCommitOverride) {
  const candidate = override ?? process.env.EXACT ?? (existsSync(join(ROOT, '.exact/checkout')) ? join(ROOT, '.exact/checkout') : null);
  if (!candidate) {
    throw new Error('Set EXACT to the pinned Expo Exact checkout (or run `npm run exact:setup`).');
  }
  const exact = realpathSync(candidate);
  const pin = exactCommitOverride ?? JSON.parse(readFileSync(join(ROOT, 'compatibility.json'), 'utf8')).exact;
  const gitEnv = { ...process.env };
  delete gitEnv.GIT_DIR;
  delete gitEnv.GIT_WORK_TREE;
  delete gitEnv.GIT_INDEX_FILE;
  delete gitEnv.GIT_COMMON_DIR;
  const revision = execFileSync('git', ['-C', exact, 'rev-parse', 'HEAD'], { encoding: 'utf8', env: gitEnv }).trim();
  if (revision !== pin) {
    throw new Error(`fuzz-ui requires Exact ${pin}. Found ${revision} at ${exact}.`);
  }
  return exact;
}

function listAllFixtures() {
  const testRoot = join(ROOT, 'test');
  return readdirSync(testRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(testRoot, entry.name, 'app.contract')))
    .map((entry) => `test/${entry.name}`)
    .sort();
}

function specForFixture(fixturePath, override) {
  if (override) return override;
  const name = basename(fixturePath);
  const specific = join(SPECS_DIR, `${name}.ts`);
  return existsSync(specific) ? specific : BASE_SPEC;
}

function writable(path) {
  const stat = statSync(path);
  chmodSync(path, stat.mode | 0o200);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) writable(join(path, entry));
  }
}

function stageFixture(appDir, pkgName, tempDirs) {
  const dir = mkdtempSync(join(tmpdir(), 'exact-ui-sdk-fuzz-'));
  tempDirs.push(dir);
  cpSync(appDir, dir, { recursive: true, dereference: true });
  writable(dir);
  const dependency = join(dir, 'node_modules', pkgName);
  mkdirSync(dependency, { recursive: true });
  cpSync(join(ROOT, 'package.json'), join(dependency, 'package.json'));
  cpSync(join(ROOT, 'src'), join(dependency, 'src'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'fixture', private: true, dependencies: { [pkgName]: '*' } }),
  );
  const existingAppJson = existsSync(join(appDir, 'app.json'))
    ? (({ data, intents, host }) => ({ data, intents, host: { web: { head: host?.web?.head } } }))(
        JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8')),
      )
    : {};
  writeFileSync(
    join(dir, 'app.json'),
    JSON.stringify({
      name: 'Controls',
      app: { id: 'dev.example.controls', name: 'Controls' },
      web_mounted_references: true,
      host: { web: {} },
      ...existingAppJson,
    }),
  );
  return dir;
}

function resolveExactBin(exact) {
  const candidates = [
    process.env.EXACT_BIN,
    join(exact, 'target', 'release', 'exact'),
    join(exact, 'target', 'debug', 'exact'),
  ].filter(Boolean);
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error(`Exact 3 binary not found under ${exact}/target/{debug,release}/exact. Run \`npm run exact:setup\`.`);
}

function buildStaticWebFixture(exactBin, stagedDir) {
  const outDir = join(stagedDir, 'target', 'web-dist');
  const res = spawnSync(exactBin, ['--static-web', 'build', stagedDir, '--out', outDir, '--dev', '--json'], {
    encoding: 'utf8',
    env: { ...process.env, EXACT_FEEDBACK: '0' },
  });
  return { status: res.status ?? 1, outDir, output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim() };
}

function resolveStaticFile(distDir, urlPath) {
  const decoded = decodeURIComponent((urlPath ?? '/').split('?')[0] ?? '/');
  const normalized = decoded.replace(/^\/+/, '');
  const base = resolve(distDir);
  const direct = resolve(base, normalized);
  if (!direct.startsWith(base)) return null;
  const candidates = normalized === '' ? [join(base, 'index.html')] : [direct, join(direct, 'index.html')];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

async function startStaticServer(distDir) {
  const server = createServer((req, res) => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }
    const file = resolveStaticFile(distDir, req.url ?? '/');
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(method === 'HEAD' ? undefined : 'Not Found');
      return;
    }
    const contentType = MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': contentType });
    res.end(method === 'HEAD' ? undefined : readFileSync(file));
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('failed to bind ephemeral loopback port for static fixture server');
  }
  return {
    origin: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

function spawnCaptured(command, args, env) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, [...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr?.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.once('error', rejectRun);
    child.once('close', (code) => resolveRun({ status: code ?? 1, stdout, stderr }));
  });
}

export function summarizeTraceJsonLines(ndjson) {
  const lines = ndjson.split('\n').map((l) => l.trim()).filter(Boolean);
  const branches = new Set();
  let maxDomNodes = 0;
  let maxHeapBytes = 0;
  for (const line of lines) {
    const state = JSON.parse(line).metadata?.state;
    if (Array.isArray(state?.branches)) {
      for (const b of state.branches) branches.add(b);
    }
    if (typeof state?.resources?.dom_nodes === 'number' && state.resources.dom_nodes > maxDomNodes) {
      maxDomNodes = state.resources.dom_nodes;
    }
    if (typeof state?.resources?.js_heap_used === 'number' && state.resources.js_heap_used > maxHeapBytes) {
      maxHeapBytes = state.resources.js_heap_used;
    }
  }
  return {
    states: lines.length,
    branchesHit: branches.size,
    maxDomNodes,
    maxHeapMb: Number((maxHeapBytes / 1_048_576).toFixed(1)),
  };
}

function summarizeTraceFile(bombadilBin, tracePath) {
  if (!existsSync(tracePath)) return null;
  const res = spawnSync(bombadilBin, ['trace', '--json', tracePath], {
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  });
  if (res.status !== 0 || !res.stdout.trim()) return null;
  return summarizeTraceJsonLines(res.stdout);
}

function buildBombadilArgs(subcommand, lane, extra) {
  return [
    'browser',
    subcommand,
    '--headless',
    '--no-sandbox',
    '--width',
    String(lane.width),
    '--height',
    String(lane.height),
    ...extra,
    `${lane.origin}/`,
    lane.specPath,
  ];
}

async function runShrinkPass(bombadilBin, chromeBin, lane, tracePath, shrunkPath, shrinkTime) {
  const args = buildBombadilArgs('shrink', lane, [
    '--trace', tracePath,
    '--output-path', shrunkPath,
    '--output-path-overwrite',
    '--calibration-runs', '1',
    '--confirmation-runs-max', '1',
    '--parallelism', '2',
    '--time-limit', shrinkTime,
  ]);
  const shrunk = await spawnCaptured(bombadilBin, args, { ...process.env, CHROME: chromeBin });
  if (shrunk.status !== 0 || !existsSync(shrunkPath)) return null;
  return summarizeTraceFile(bombadilBin, shrunkPath)?.states ?? null;
}

async function runBombadilLane(bombadilBin, chromeBin, lane, outDir, shrinkOnViolation, shrinkTime) {
  const tracePath = join(outDir, `${lane.name}.trace`);
  const args = buildBombadilArgs('test', lane, [
    '--time-limit', lane.timeLimit,
    '--exit-on-violation',
    '--output-path', tracePath,
    '--output-path-overwrite',
  ]);
  const started = Date.now();
  const res = await spawnCaptured(bombadilBin, args, { ...process.env, CHROME: chromeBin });
  const durationMs = Date.now() - started;
  const exitCode = res.status;
  const summary = summarizeTraceFile(bombadilBin, tracePath);
  const explored = summary !== null && summary.states >= 2;
  const ok = exitCode === 0 && explored;
  let shrunkTracePath = null;
  let shrunkStates = null;
  if (!ok && exitCode === 2 && shrinkOnViolation && existsSync(tracePath)) {
    const candidate = join(outDir, `${lane.name}.shrunk.trace`);
    shrunkStates = await runShrinkPass(bombadilBin, chromeBin, lane, tracePath, candidate, shrinkTime);
    if (shrunkStates !== null) shrunkTracePath = candidate;
  }
  const errorExcerpt = ok
    ? null
    : exitCode === 0 && !explored
      ? `Bombadil exited 0 but explored only ${summary?.states ?? 0} state(s); refusing vacuous pass`
      : `${res.stdout}\n${res.stderr}`.trim().split('\n').slice(-25).join('\n');
  const viewport = `${lane.width}x${lane.height}`;
  const metrics = summary ? ` — ${summary.states} states, ${summary.branchesHit} branches, max ${summary.maxDomNodes} DOM nodes` : '';
  const shrinkNote = shrunkStates !== null ? ` [shrunk to ${shrunkStates} states]` : '';
  console.log(`fuzz-ui: ${lane.name} (${viewport}, ${lane.timeLimit}): ${ok ? 'ok' : `FAIL (exit ${exitCode})`}${metrics}${shrinkNote}`);
  if (!ok && errorExcerpt) {
    console.log(errorExcerpt.split('\n').map((line) => `  ${line}`).join('\n'));
  }
  return {
    name: lane.name,
    fixture: lane.fixture,
    spec: lane.specPath,
    viewport,
    timeLimit: lane.timeLimit,
    ok,
    exitCode,
    durationMs,
    tracePath,
    shrunkTracePath,
    summary,
    shrunkStates,
    errorExcerpt,
  };
}

function currentCommitSha() {
  const res = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return res.status === 0 ? res.stdout.trim() : 'unknown';
}

function buildEvidenceReport(commitSha, startedAt, lanes) {
  const payload = {
    schemaVersion: 1,
    tool: 'bombadil',
    bombadilVersion: BOMBADIL_VERSION,
    commitSha,
    startedAt,
    ok: lanes.every((lane) => lane.ok),
    lanes,
  };
  const digestSha256 = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return { ...payload, digestSha256 };
}

function renderEvidenceMarkdown(report) {
  const lines = [
    `# Exact UI SDK Bombadil Fuzzing Evidence (${report.ok ? 'PASS' : 'FAIL'})`,
    '',
    `- Commit: \`${report.commitSha}\``,
    `- Bombadil: \`v${report.bombadilVersion}\``,
    `- Started: \`${report.startedAt}\``,
    `- Digest (SHA-256): \`${report.digestSha256}\``,
    '',
    '| Lane | Fixture | Viewport | Time | Result | States | Branches | Max DOM | Shrunk |',
    '| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: |',
  ];
  for (const lane of report.lanes) {
    const status = lane.ok ? 'PASS' : `FAIL (exit ${lane.exitCode})`;
    const states = lane.summary ? String(lane.summary.states) : '-';
    const branches = lane.summary ? String(lane.summary.branchesHit) : '-';
    const maxDom = lane.summary ? String(lane.summary.maxDomNodes) : '-';
    const shrunk = lane.shrunkStates !== null ? String(lane.shrunkStates) : '-';
    lines.push(`| ${lane.name} | ${lane.fixture} | ${lane.viewport} | ${lane.timeLimit} | ${status} | ${states} | ${branches} | ${maxDom} | ${shrunk} |`);
  }
  const failed = report.lanes.filter((lane) => !lane.ok);
  if (failed.length > 0) {
    lines.push('', '## Failures');
    for (const lane of failed) {
      lines.push(
        '',
        `### ${lane.name}`,
        `- Fixture: \`${lane.fixture}\``,
        `- Spec: \`${lane.spec}\``,
        `- Trace: \`${lane.tracePath}\``,
        ...(lane.shrunkTracePath ? [`- Shrunk trace: \`${lane.shrunkTracePath}\``] : []),
        ...(lane.errorExcerpt ? ['', '```', lane.errorExcerpt, '```'] : []),
      );
    }
  }
  lines.push('');
  return lines.join('\n');
}

function writeEvidenceArtifacts(outDir, report) {
  mkdirSync(outDir, { recursive: true });
  const jsonText = `${JSON.stringify(report, null, 2)}\n`;
  const mdText = renderEvidenceMarkdown(report);
  writeFileSync(join(outDir, 'report.json'), jsonText);
  writeFileSync(join(outDir, 'report.md'), mdText);
  const latestRoot = join(ROOT, '.local/bombadil');
  mkdirSync(latestRoot, { recursive: true });
  writeFileSync(join(latestRoot, 'latest.json'), jsonText);
  writeFileSync(join(latestRoot, 'latest.md'), mdText);
}

async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    console.error(`fuzz-ui: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  const { bombadilBin, chromeBin } = ensureBombadil();
  if (!chromeBin) {
    console.error('fuzz-ui: no Chrome/Chromium executable found (set CHROME or install Playwright chromium)');
    return 2;
  }

  const startedAt = new Date().toISOString();
  const outDir = opts.outDir ?? join(ROOT, '.local/bombadil', `run-${startedAt.replace(/[:.]/g, '-')}`);
  mkdirSync(outDir, { recursive: true });

  const viewports = opts.viewportMode === 'desktop'
    ? [{ label: 'desktop', width: 1280, height: 900, timeLimit: opts.desktopTime }]
    : opts.viewportMode === 'mobile'
      ? [{ label: 'mobile', width: 390, height: 844, timeLimit: opts.mobileTime }]
      : [
          { label: 'desktop', width: 1280, height: 900, timeLimit: opts.desktopTime },
          { label: 'mobile', width: 390, height: 844, timeLimit: opts.mobileTime },
        ];

  if (opts.docsMode) {
    const docsDist = join(ROOT, 'docs/dist');
    if (!existsSync(join(docsDist, 'index.html'))) {
      console.error('fuzz-ui: docs/dist/index.html not found. Run `DOCS_SITE_URL=http://127.0.0.1 DOCS_BASE_PATH=/ npm run docs:build` first.');
      return 2;
    }
    const specPath = opts.specOverride ?? join(SPECS_DIR, 'docs.ts');
    const server = await startStaticServer(docsDist);
    const lanes = [];
    try {
      for (const vp of viewports) {
        lanes.push(
          await runBombadilLane(
            bombadilBin,
            chromeBin,
            {
              name: `docs-${vp.label}`,
              fixture: 'docs/dist',
              origin: server.origin,
              specPath,
              width: vp.width,
              height: vp.height,
              timeLimit: vp.timeLimit,
            },
            outDir,
            opts.shrinkOnViolation,
            opts.shrinkTime,
          ),
        );
      }
    } finally {
      await server.close();
    }
    const report = buildEvidenceReport(currentCommitSha(), startedAt, lanes);
    writeEvidenceArtifacts(outDir, report);
    console.log(`fuzz-ui: ${report.ok ? 'PASSED' : 'FAILED'} (${lanes.filter((l) => l.ok).length}/${lanes.length} lanes) — evidence written to ${outDir} (sha256:${report.digestSha256.slice(0, 12)})`);
    return report.ok ? 0 : 1;
  }

  const exact = resolveExactCheckout(opts.exactOverride, opts.exactCommitOverride);

  const fixtures = opts.fixtures.length > 0
    ? opts.fixtures
    : opts.suite === 'all'
      ? listAllFixtures()
      : [...PILOT_FIXTURES];

  for (const fx of fixtures) {
    if (!existsSync(join(ROOT, fx, 'app.contract'))) {
      throw new Error(`fixture '${fx}' does not contain app.contract`);
    }
  }

  const { name: pkgName } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const exactBin = resolveExactBin(exact);

  const tempDirs = [];
  const lanes = [];
  try {
    for (const fx of fixtures) {
      const fxName = basename(fx);
      const specPath = specForFixture(fx, opts.specOverride);
      const stagedDir = stageFixture(join(ROOT, fx), pkgName, tempDirs);
      const built = buildStaticWebFixture(exactBin, stagedDir);
      if (built.status !== 0) {
        lanes.push({
          name: `${fxName}-build`,
          fixture: fx,
          spec: specPath,
          viewport: '-',
          timeLimit: '-',
          ok: false,
          exitCode: built.status,
          durationMs: 0,
          tracePath: '',
          shrunkTracePath: null,
          summary: null,
          shrunkStates: null,
          errorExcerpt: `Exact 3 static-web build failed for ${fx}: ${built.output.slice(0, 400)}`,
        });
        continue;
      }
      const webDist = built.outDir;
      const server = await startStaticServer(webDist);
      try {
        for (const vp of viewports) {
          lanes.push(
            await runBombadilLane(
              bombadilBin,
              chromeBin,
              {
                name: `${fxName}-${vp.label}`,
                fixture: fx,
                origin: server.origin,
                specPath,
                width: vp.width,
                height: vp.height,
                timeLimit: vp.timeLimit,
              },
              outDir,
              opts.shrinkOnViolation,
              opts.shrinkTime,
            ),
          );
        }
      } finally {
        await server.close();
      }
    }
  } finally {
    for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  }

  const report = buildEvidenceReport(currentCommitSha(), startedAt, lanes);
  writeEvidenceArtifacts(outDir, report);
  console.log(`fuzz-ui: ${report.ok ? 'PASSED' : 'FAILED'} (${lanes.filter((l) => l.ok).length}/${lanes.length} lanes) — evidence written to ${outDir} (sha256:${report.digestSha256.slice(0, 12)})`);
  return report.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  process.exit(await main(process.argv.slice(2)));
}
