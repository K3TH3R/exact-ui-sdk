#!/usr/bin/env node
/**
 * Generate and install user-level systemd units for nightly Bombadil UI fuzzing
 * on a dedicated Linux CI host (e.g. `gcp-ci-1`).
 *
 * Usage:
 *   node scripts/fuzz-ui-systemd.mjs render [--repo <dir>] [--exact <dir>] [--calendar <spec>] [--suite pilot|all]
 *   node scripts/fuzz-ui-systemd.mjs install [--repo <dir>] [--exact <dir>] [--calendar <spec>] [--suite pilot|all]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const SERVICE_NAME = 'exact-ui-sdk-fuzz-ui.service';
const TIMER_NAME = 'exact-ui-sdk-fuzz-ui.timer';

export function buildSystemdPath(execPath = process.execPath, home = homedir()) {
  const entries = [
    dirname(execPath),
    join(home, '.local/bin'),
    join(home, '.cargo/bin'),
    join(home, '.bun/bin'),
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
  ];
  return [...new Set(entries.filter(Boolean))].join(':');
}

export function renderSystemdUnits({
  repoRoot,
  exactDir = join(repoRoot, '.exact/checkout'),
  onCalendar = '*-*-* 19:35:00',
  suite = 'pilot',
  execPath = process.execPath,
  home = homedir(),
  bombadilBin = '',
}) {
  const pathEnv = buildSystemdPath(execPath, home);
  const stateDir = join(home, '.local/state/exact-ui-sdk');
  const alertFile = join(stateDir, 'nightly-fuzz-alert.json');
  const envLines = [
    `Environment=PATH=${pathEnv}`,
    `Environment=EXACT=${exactDir}`,
    ...(bombadilBin ? [`Environment=BOMBADIL_BIN=${bombadilBin}`] : []),
  ].join('\n');

  const execStart = [
    '/bin/sh -ec',
    `'mkdir -p "${stateDir}"`,
    `&& cd "${repoRoot}"`,
    '&& git fetch origin +refs/heads/main:refs/remotes/origin/main',
    '&& git checkout --detach origin/main',
    '&& git reset --hard origin/main',
    '&& npm install --no-package-lock',
    '&& npm run exact:setup',
    '&& npm run bombadil:check',
    '&& node --test scripts/bombadil.test.mjs scripts/pbt.test.mjs',
    `&& if ! (bun scripts/test-properties.mjs && bun scripts/fuzz-ui.mjs --suite ${suite}); then`,
    `printf "{\\"status\\":\\"failed\\",\\"at\\":\\"%s\\",\\"commit\\":\\"%s\\",\\"evidence\\":\\"%s\\"}\\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(git rev-parse HEAD)" "${repoRoot}/.local/bombadil/latest.md" > "${alertFile}";`,
    'exit 1; fi\'',
  ].join(' ');

  return {
    [SERVICE_NAME]: `[Unit]
Description=Exact UI SDK Nightly Bombadil Property-Based UI Fuzzing
After=network-online.target

[Service]
Type=oneshot
TimeoutStartSec=45m
TimeoutStopSec=45s
Nice=15
IOSchedulingClass=best-effort
IOSchedulingPriority=7
${envLines}
WorkingDirectory=${repoRoot}
ExecStart=${execStart}
ExecStartPost=/bin/rm -f ${alertFile}
`,
    [TIMER_NAME]: `[Unit]
Description=Run Exact UI SDK Nightly Bombadil UI Fuzzing

[Timer]
OnCalendar=${onCalendar}
Persistent=false

[Install]
WantedBy=timers.target
`,
  };
}

function parseArgs(argv) {
  const cmd = argv[0];
  if (cmd !== 'render' && cmd !== 'install') {
    throw new Error('usage: fuzz-ui-systemd.mjs <render|install> [--repo <dir>] [--exact <dir>] [--calendar <spec>] [--suite pilot|all] [--bombadil-bin <path>]');
  }
  const defaultRepo = dirname(dirname(import.meta.filename));
  let repoRoot = defaultRepo;
  let exactDir = null;
  let onCalendar = '*-*-* 19:35:00';
  let suite = 'pilot';
  let bombadilBin = '';
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--repo') repoRoot = resolve(argv[++i] ?? '');
    else if (arg === '--exact') exactDir = resolve(argv[++i] ?? '');
    else if (arg === '--calendar') onCalendar = argv[++i] ?? '';
    else if (arg === '--suite') suite = argv[++i] ?? '';
    else if (arg === '--bombadil-bin') bombadilBin = resolve(argv[++i] ?? '');
    else throw new Error(`unknown argument '${arg}'`);
  }
  if (suite !== 'pilot' && suite !== 'all') throw new Error(`--suite expects 'pilot' or 'all', got '${suite}'`);
  return {
    cmd,
    repoRoot,
    exactDir: exactDir ?? join(repoRoot, '.exact/checkout'),
    onCalendar,
    suite,
    bombadilBin,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const opts = parseArgs(process.argv.slice(2));
  const units = renderSystemdUnits(opts);
  if (opts.cmd === 'render') {
    for (const [name, content] of Object.entries(units)) {
      console.log(`# ${name}\n${content}`);
    }
  } else {
    const unitDir = join(homedir(), '.config/systemd/user');
    mkdirSync(unitDir, { recursive: true });
    for (const [name, content] of Object.entries(units)) {
      writeFileSync(join(unitDir, name), content);
      console.log(`installed ${join(unitDir, name)}`);
    }
    execFileSync('systemctl', ['--user', 'daemon-reload'], { stdio: 'inherit' });
    execFileSync('systemctl', ['--user', 'enable', '--now', TIMER_NAME], { stdio: 'inherit' });
  }
}
