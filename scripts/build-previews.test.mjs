import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  copyPreviewSidecars,
  extractLocalAssetRefs,
  findDanglingPreviewChunks,
  findDanglingTransitiveChunks,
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

test('extractLocalAssetRefs handles bare relative new URL(..., import.meta.url), strips only data-entry, and catches active app-*.js imports', () => {
  const html = `<script type="module" data-entry="./app-abc123.js">import("./picker-glue.js");import("./picker-glue-clnnVJ4Y.js");import("./app-abc123.js");import("./app-other.js");</script>`;
  assert.deepEqual(extractLocalAssetRefs(html, { isHtml: true }), [
    'app-abc123.js',
    'app-other.js',
    'picker-glue-clnnVJ4Y.js',
  ]);
  const cleanHtml = `<script type="module" data-entry="./app-abc123.js">console.log("inlined");</script>`;
  assert.deepEqual(extractLocalAssetRefs(cleanHtml, { isHtml: true }), []);

  const js = `new Worker(new URL("sqlite3-worker1.mjs", import.meta.url), { type: "module" }); new URL('sqlite3.wasm', import.meta.url); new URL("https://example.com/x.js", import.meta.url);`;
  assert.deepEqual(extractLocalAssetRefs(js, { isHtml: false }), ['sqlite3-worker1.mjs', 'sqlite3.wasm']);
});

test('findDanglingPreviewChunks and findDanglingTransitiveChunks bite on missing bare-relative workers and transitive sidecars', () => {
  const out = makeTempDir('exact-preview-transitive-');
  try {
    writeFileSync(
      join(out, 'file-input.html'),
      `<script type="module" data-entry="./app-BiV4rUg9.js">import(new URL('./documents-glue-jBuv7t4P.js', import.meta.url).href);</script>`,
    );
    writeFileSync(join(out, 'documents-glue-jBuv7t4P.js'), `import './storage-worker.js';`);
    writeFileSync(join(out, 'storage-worker.js'), `import sqlite3Init from './sqlite3.mjs';`);
    writeFileSync(
      join(out, 'sqlite3.mjs'),
      `export default () => new Worker(new URL('sqlite3-worker1.mjs', import.meta.url), { type: 'module' });`,
    );

    // Bare relative worker sqlite3-worker1.mjs is missing -> both full scan and transitive closure bite.
    assert.deepEqual(findDanglingPreviewChunks(out), [
      { file: 'sqlite3.mjs', ref: 'sqlite3-worker1.mjs' },
    ]);
    assert.deepEqual(findDanglingTransitiveChunks(out, 'file-input.html'), [
      { file: 'sqlite3.mjs', ref: 'sqlite3-worker1.mjs' },
    ]);

    // Adding sqlite3-worker1.mjs makes the full transitive closure pass.
    writeFileSync(join(out, 'sqlite3-worker1.mjs'), 'export {};');
    assert.deepEqual(findDanglingTransitiveChunks(out, 'file-input.html'), []);

    // Removing intermediate transitive chunk sqlite3.mjs invalidates file-input.html cache closure.
    rmSync(join(out, 'sqlite3.mjs'));
    assert.deepEqual(findDanglingTransitiveChunks(out, 'file-input.html'), [
      { file: 'storage-worker.js', ref: 'sqlite3.mjs' },
    ]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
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
