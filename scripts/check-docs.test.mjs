import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { checkDocs, extractAnchors, extractLinks, githubSlug } from './check-docs.mjs';

function makeValidFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'exact-docs-check-'));
  mkdirSync(join(dir, 'docs', 'src', 'content', 'docs', 'components'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'src', 'content', 'docs', 'core', 'behaviors'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'previews'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'public', 'previews'), { recursive: true });

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: '@k3th3r/exact-ui-sdk',
      exports: {
        '.': './index.contract',
        './button': './button.contract',
        './roving': './roving.contract',
      },
    }),
  );
  writeFileSync(join(dir, 'index.contract'), 'use Button from "./button.contract"\n');
  writeFileSync(join(dir, 'button.contract'), 'component Button\n  view\n    text "ok"\n');
  writeFileSync(join(dir, 'roving.contract'), 'fn rovingNext(i: number): number = i + 1\n');
  writeFileSync(
    join(dir, 'docs', 'src', 'content', 'docs', 'components', 'button.mdx'),
    [
      '---',
      'title: Button',
      'module: button',
      '---',
      '',
      '## Usage',
      '',
      'See [Roving](/docs/core/behaviors/roving#api) and [Usage](#usage).',
      '<ApiReference module="button" />',
      '<ComponentPreview slug="button" />',
    ].join('\n'),
  );
  writeFileSync(
    join(dir, 'docs', 'src', 'content', 'docs', 'core', 'behaviors', 'roving.mdx'),
    ['---', 'title: Roving', 'module: roving', '---', '', '## API', '', 'Pure roving helper.'].join('\n'),
  );
  writeFileSync(join(dir, 'docs', 'previews', 'button.contract'), 'use Button from "@k3th3r/exact-ui-sdk"\n');
  writeFileSync(
    join(dir, 'docs', 'public', 'previews', 'button.html'),
    '<script type="module" data-entry="./app-abc123.js">import("./picker-glue-xyz.js");</script>',
  );
  writeFileSync(join(dir, 'docs', 'public', 'previews', 'picker-glue-xyz.js'), 'export {};');
  writeFileSync(join(dir, 'README.md'), '# SDK\n\n## Intro\n\nSee [Intro](#intro) and [button.contract](button.contract).\n');
  return dir;
}

test('checkDocs passes on a valid fixture repo', () => {
  const dir = makeValidFixture();
  try {
    assert.deepEqual(checkDocs(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkDocs bites on undocumented export and doc page pointing to missing export', () => {
  const dir = makeValidFixture();
  try {
    writeFileSync(join(dir, 'tabs.contract'), 'component Tabs\n');
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({
        name: '@k3th3r/exact-ui-sdk',
        exports: {
          '.': './index.contract',
          './button': './button.contract',
          './roving': './roving.contract',
          './tabs': './tabs.contract',
        },
      }),
    );
    writeFileSync(
      join(dir, 'docs', 'src', 'content', 'docs', 'components', 'ghost.mdx'),
      '---\ntitle: Ghost\nmodule: ghost\n---\n',
    );
    const errors = checkDocs(dir);
    assert.ok(errors.some((e) => e.includes('./tabs') && e.includes('no docs page')), `expected missing docs error: ${errors}`);
    assert.ok(errors.some((e) => e.includes('ghost.mdx') && e.includes('./ghost')), `expected ghost export error: ${errors}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkDocs bites on broken internal cross-links, broken anchors, and missing index.contract symbols', () => {
  const dir = makeValidFixture();
  try {
    writeFileSync(join(dir, 'index.contract'), 'use Button, NonExistent from "./button.contract"\n');
    writeFileSync(
      join(dir, 'docs', 'src', 'content', 'docs', 'components', 'button.mdx'),
      [
        '---',
        'title: Button',
        'module: button',
        '---',
        'See [Missing](/docs/components/does-not-exist), [Bad Anchor](/docs/core/behaviors/roving#nope), and [Self](#missing-anchor).',
      ].join('\n'),
    );
    writeFileSync(join(dir, 'README.md'), '# SDK\n\nSee [Broken](missing.md) and [Bad](#nope).\n');
    const errors = checkDocs(dir);
    assert.ok(errors.some((e) => e.includes('NonExistent')));
    assert.ok(errors.some((e) => e.includes('/docs/components/does-not-exist')));
    assert.ok(errors.some((e) => e.includes('#nope') && e.includes('roving')));
    assert.ok(errors.some((e) => e.includes('#missing-anchor')));
    assert.ok(errors.some((e) => e.includes('README.md') && e.includes('missing.md')));
    assert.ok(errors.some((e) => e.includes('README.md') && e.includes('#nope')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkDocs bites on dangling preview chunk (including bare-relative new URL worker and active app-*.js imports) in docs/public/previews', () => {
  const dir = makeValidFixture();
  try {
    rmSync(join(dir, 'docs', 'public', 'previews', 'picker-glue-xyz.js'));
    writeFileSync(
      join(dir, 'docs', 'public', 'previews', 'button.html'),
      '<script type="module" data-entry="./app-abc123.js">import("./picker-glue-xyz.js");import("./app-abc123.js");import("./app-other.js");</script>',
    );
    writeFileSync(
      join(dir, 'docs', 'public', 'previews', 'sqlite3.mjs'),
      `export default () => new Worker(new URL('sqlite3-worker1.mjs', import.meta.url), { type: 'module' });`,
    );
    const errors = checkDocs(dir);
    assert.ok(errors.some((e) => e.includes('picker-glue-xyz.js') && e.includes('dangling')));
    assert.ok(errors.some((e) => e.includes('app-abc123.js') && e.includes('dangling')));
    assert.ok(errors.some((e) => e.includes('app-other.js') && e.includes('dangling')));
    assert.ok(errors.some((e) => e.includes('sqlite3-worker1.mjs') && e.includes('dangling')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkDocs bites on module page identity mismatch and missing compiled ComponentPreview HTML', () => {
  const dir = makeValidFixture();
  try {
    writeFileSync(
      join(dir, 'docs', 'src', 'content', 'docs', 'components', 'button.mdx'),
      [
        '---',
        'title: Button',
        'module: roving',
        '---',
        '<ComponentPreview slug="button" />',
      ].join('\n'),
    );
    rmSync(join(dir, 'docs', 'public', 'previews', 'button.html'));
    const errors = checkDocs(dir);
    assert.ok(
      errors.some((e) => e.includes('button.mdx') && e.includes('does not match page slug "button"')),
      `expected identity mismatch error: ${errors}`,
    );
    assert.ok(
      errors.some((e) => e.includes('docs/public/previews/button.html')),
      `expected missing compiled preview HTML error: ${errors}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extractLinks ignores fenced code blocks and extractAnchors deduplicates headings', () => {
  const md = [
    '# Title',
    '## API',
    '## API',
    '```md',
    '[ignored](/docs/fake)',
    '```',
    'Inline `[also-ignored](/docs/fake2)` and [real](/docs/components/button).',
  ].join('\n');
  assert.deepEqual(extractLinks(md), ['/docs/components/button']);
  const anchors = extractAnchors(md);
  assert.equal(anchors.has('api'), true);
  assert.equal(anchors.has('api-1'), true);
  assert.equal(githubSlug('Key Features & Behavior'), 'key-features--behavior');
});
