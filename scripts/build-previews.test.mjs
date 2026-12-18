import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  copyPreviewSidecars,
  extractLocalAssetRefs,
  findDanglingPreviewChunks,
  isSidecarChunk,
} from '../docs/scripts/build-previews.mjs';
import { buildVerifyPlan } from './docs-verify-and-preview.mjs';

function makeTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

test('isSidecarChunk accepts glue js, mjs, and wasm while skipping inlined app chunk', () => {
  assert.equal(isSidecarChunk('documents-glue-jBuv7t4P.js'), true);
  assert.equal(isSidecarChunk('picker-glue-clnnVJ4Y.js'), true);
  assert.equal(isSidecarChunk('sqlite3.mjs'), true);
  assert.equal(isSidecarChunk('sqlite3-worker1.mjs'), true);
  assert.equal(isSidecarChunk('markup-editor-iHVj776d.wasm'), true);
  assert.equal(isSidecarChunk('app-CjCDIHcS.js'), false);
  assert.equal(isSidecarChunk('index.html'), false);
  assert.equal(isSidecarChunk('style-abc123.css'), false);
});

test('copyPreviewSidecars copies dynamic js/mjs/wasm chunks and skips inlined app entry and subdirs', () => {
  const root = makeTempDir('exact-preview-copy-');
  const dist = join(root, 'dist');
  const out = join(root, 'out');
  try {
    mkdirSync(join(dist, '.gen'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<html></html>');
    writeFileSync(join(dist, 'app-BiV4rUg9.js'), '// inlined');
    writeFileSync(join(dist, 'documents-glue-jBuv7t4P.js'), 'export const ok = 1;');
    writeFileSync(join(dist, 'picker-glue-clnnVJ4Y.js'), 'export const pick = 1;');
    writeFileSync(join(dist, 'sqlite3.mjs'), 'export default {};');
    writeFileSync(join(dist, 'sqlite3.wasm'), Buffer.from([0, 97, 115, 109]));

    const copied = copyPreviewSidecars(dist, out);
    assert.deepEqual(copied, [
      'documents-glue-jBuv7t4P.js',
      'picker-glue-clnnVJ4Y.js',
      'sqlite3.mjs',
      'sqlite3.wasm',
    ]);
    assert.equal(existsSync(join(out, 'app-BiV4rUg9.js')), false);
    assert.equal(existsSync(join(out, 'documents-glue-jBuv7t4P.js')), true);
    assert.equal(existsSync(join(out, 'sqlite3.mjs')), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('findDanglingPreviewChunks bites when glue js, mjs, or wasm sidecar is missing and passes when complete', () => {
  const out = makeTempDir('exact-preview-dangling-');
  try {
    writeFileSync(
      join(out, 'file-input.html'),
      `<script type="module" data-entry="./app-BiV4rUg9.js">
        import(new URL(\`./documents-glue-jBuv7t4P.js\`, import.meta.url).href);
        import(new URL(\`./picker-glue-clnnVJ4Y.js\`, import.meta.url).href);
      </script>`,
    );
    writeFileSync(join(out, 'storage-worker.js'), `import sqlite3InitModule from './sqlite3.mjs';`);

    // Missing all three -> bites
    const before = findDanglingPreviewChunks(out);
    assert.deepEqual(before, [
      { file: 'file-input.html', ref: 'documents-glue-jBuv7t4P.js' },
      { file: 'file-input.html', ref: 'picker-glue-clnnVJ4Y.js' },
      { file: 'storage-worker.js', ref: 'sqlite3.mjs' },
    ]);

    // Satisfy all three -> passes
    writeFileSync(join(out, 'documents-glue-jBuv7t4P.js'), 'export {};');
    writeFileSync(join(out, 'picker-glue-clnnVJ4Y.js'), 'export {};');
    writeFileSync(join(out, 'sqlite3.mjs'), 'export default {};');
    assert.deepEqual(findDanglingPreviewChunks(out), []);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('extractLocalAssetRefs ignores inlined data-entry and unhashed unused glue fallback in HTML', () => {
  const html = `<script type="module" data-entry="./app-abc123.js">import("./picker-glue.js");import("./picker-glue-clnnVJ4Y.js");</script>`;
  assert.deepEqual(extractLocalAssetRefs(html, { isHtml: true }), ['picker-glue-clnnVJ4Y.js']);
});

test('buildVerifyPlan validates Exact availability and flags', () => {
  assert.throws(() => buildVerifyPlan([], { hasExact: false }), /Pinned Expo Exact checkout not found/);
  const full = buildVerifyPlan(['--only', 'dialog,tabs'], { hasExact: true });
  assert.equal(full[0].args.includes('--only'), true);
  assert.equal(full.some((s) => s.args.includes('docs:verify')), true);
  assert.equal(full.some((s) => s.args.includes('docs:build')), true);

  const skipped = buildVerifyPlan(['--skip-previews', '--serve'], { hasExact: false });
  assert.equal(skipped.some((s) => s.args.includes('docs:previews')), false);
  assert.equal(skipped.at(-1).args.includes('preview'), true);
});
