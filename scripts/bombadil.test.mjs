import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';

import {
  BOMBADIL_PLATFORM_PINS,
  BOMBADIL_VERSION,
  bombadilToolDir,
  toolsCacheDir,
} from './bombadil-pin.mjs';
import { parseArgs, PILOT_FIXTURES, summarizeTraceJsonLines } from './fuzz-ui.mjs';
import { renderSystemdUnits } from './fuzz-ui-systemd.mjs';

const ROOT = dirname(import.meta.dirname);

test('bombadil pin defines SHA-256 digests for all supported platforms', () => {
  assert.equal(BOMBADIL_VERSION, '0.8.1');
  for (const key of ['linux-x64', 'linux-arm64', 'darwin-arm64']) {
    const entry = BOMBADIL_PLATFORM_PINS[key];
    assert.ok(entry, `missing pin for ${key}`);
    assert.match(entry.url, new RegExp(`^https://github\\.com/antithesishq/bombadil/releases/download/v${BOMBADIL_VERSION}/`));
    assert.match(entry.binSha256, /^[0-9a-f]{64}$/);
  }
});

test('toolsCacheDir honors EXACT_UI_SDK_TOOLS_CACHE and XDG_CACHE_HOME', () => {
  assert.equal(
    toolsCacheDir({ EXACT_UI_SDK_TOOLS_CACHE: '/tmp/custom-tools' }),
    '/tmp/custom-tools',
  );
  assert.equal(
    bombadilToolDir({ XDG_CACHE_HOME: '/tmp/xdg' }),
    `/tmp/xdg/exact-ui-sdk/tools/bombadil-v${BOMBADIL_VERSION}`,
  );
});

test('parseArgs defaults to pilot suite and validates flags', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.suite, 'pilot');
  assert.deepEqual(defaults.fixtures, []);
  assert.equal(defaults.viewportMode, 'both');
  assert.equal(defaults.shrinkOnViolation, true);

  const custom = parseArgs([
    '--fixture', 'test/dialog/',
    '--fixture', 'test/tabs',
    '--time', '15s',
    '--viewport', 'desktop',
    '--no-shrink',
  ]);
  assert.equal(custom.suite, null);
  assert.deepEqual(custom.fixtures, ['test/dialog', 'test/tabs']);
  assert.equal(custom.desktopTime, '15s');
  assert.equal(custom.mobileTime, '15s');
  assert.equal(custom.viewportMode, 'desktop');
  assert.equal(custom.shrinkOnViolation, false);

  const docsOpts = parseArgs(['--docs', '--time', '10s', '--viewport', 'desktop']);
  assert.equal(docsOpts.docsMode, true);
  assert.equal(docsOpts.suite, null);
  assert.equal(docsOpts.desktopTime, '10s');
  assert.ok(existsSync(join(ROOT, 'scripts/bombadil/specs/docs.ts')), 'missing docs Bombadil spec');

  assert.throws(() => parseArgs(['--time', 'forever']), /expects a duration/);
  assert.throws(() => parseArgs(['--viewport', 'tablet']), /expects 'desktop'/);
  assert.throws(() => parseArgs(['--bogus']), /unknown argument/);
});

test('pilot fixtures all have app.contract and a matching Bombadil spec', () => {
  assert.ok(PILOT_FIXTURES.length >= 7);
  for (const fx of PILOT_FIXTURES) {
    assert.ok(existsSync(join(ROOT, fx, 'app.contract')), `missing ${fx}/app.contract`);
    const name = fx.split('/').at(-1);
    assert.ok(existsSync(join(ROOT, 'scripts/bombadil/specs', `${name}.ts`)), `missing spec for ${fx}`);
  }
});

test('summarizeTraceJsonLines aggregates states, branches, DOM nodes, and heap', () => {
  const ndjson = [
    JSON.stringify({ metadata: { state: { branches: [1, 2], resources: { dom_nodes: 120, js_heap_used: 10_485_760 } } } }),
    JSON.stringify({ metadata: { state: { branches: [2, 3, 4], resources: { dom_nodes: 250, js_heap_used: 20_971_520 } } } }),
  ].join('\n');
  const summary = summarizeTraceJsonLines(ndjson);
  assert.deepEqual(summary, {
    states: 2,
    branchesHit: 4,
    maxDomNodes: 250,
    maxHeapMb: 20,
  });
});

test('renderSystemdUnits emits service with alert clearing and nightly timer', () => {
  const units = renderSystemdUnits({
    repoRoot: '/home/ubuntu/Dev/exact-ui-sdk',
    onCalendar: '*-*-* 19:35:00',
    suite: 'pilot',
    home: '/home/ubuntu',
    execPath: '/usr/local/bin/node',
  });
  assert.match(units['exact-ui-sdk-fuzz-ui.service'], /WorkingDirectory=\/home\/ubuntu\/Dev\/exact-ui-sdk/);
  assert.match(units['exact-ui-sdk-fuzz-ui.service'], /bun scripts\/fuzz-ui\.mjs --suite pilot/);
  assert.match(units['exact-ui-sdk-fuzz-ui.service'], /ExecStartPost=\/bin\/rm -f \/home\/ubuntu\/\.local\/state\/exact-ui-sdk\/nightly-fuzz-alert\.json/);
  assert.match(units['exact-ui-sdk-fuzz-ui.timer'], /OnCalendar=\*-\*-\* 19:35:00/);
});
