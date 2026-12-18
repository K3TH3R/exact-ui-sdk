import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { checkBoundaries, extractRuntimeImports, findCycles } from './check-boundaries.mjs';

function makeRepoFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'exact-boundaries-'));
  mkdirSync(join(dir, 'docs', 'src', 'lib'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'scripts'), { recursive: true });
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  mkdirSync(join(dir, 'test', 'button'), { recursive: true });

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: '@k3th3r/exact-ui-sdk',
      exports: {
        '.': './index.contract',
        './button': './button.contract',
      },
    }),
  );
  writeFileSync(join(dir, 'base.contract'), 'fn ok(): number = 1\n');
  writeFileSync(join(dir, 'button.contract'), 'use ok from "./base.contract"\ncomponent Button\n');
  writeFileSync(join(dir, 'test', 'button', 'app.contract'), 'use Button from "@k3th3r/exact-ui-sdk"\n');
  writeFileSync(join(dir, 'docs', 'src', 'lib', 'a.ts'), 'export const a = 1;\n');
  writeFileSync(join(dir, 'docs', 'src', 'lib', 'b.ts'), 'import { a } from "./a";\nexport const b = a + 1;\n');
  writeFileSync(join(dir, 'scripts', 'helper.mjs'), 'export const h = 1;\n');
  writeFileSync(join(dir, 'scripts', 'tool.mjs'), 'import { h } from "./helper.mjs";\nexport const t = h;\n');
  return dir;
}

test('checkBoundaries passes on a clean layered fixture', () => {
  const dir = makeRepoFixture();
  try {
    assert.deepEqual(checkBoundaries(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkBoundaries bites on cross-package deep imports, relative escapes, and undeclared SDK subpaths', () => {
  const dir = makeRepoFixture();
  try {
    writeFileSync(
      join(dir, 'docs', 'src', 'lib', 'bad.ts'),
      'import h, { type HelperType } from "../../../scripts/helper.mjs";\nexport const bad = h;\n',
    );
    writeFileSync(
      join(dir, 'scripts', 'bad-script.mjs'),
      'import { a } from "../docs/src/lib/a.ts";\nexport const x = a;\n',
    );
    writeFileSync(
      join(dir, 'test', 'button', 'app.contract'),
      [
        'use Button from "../../button.contract"',
        'use Secret from "@k3th3r/exact-ui-sdk/internal-secret"',
      ].join('\n') + '\n',
    );
    const errors = checkBoundaries(dir);
    assert.ok(errors.some((e) => e.includes('docs/src/lib/bad.ts') && e.includes('forbidden cross-boundary')));
    assert.ok(errors.some((e) => e.includes('scripts/bad-script.mjs') && e.includes('forbidden cross-boundary')));
    assert.ok(errors.some((e) => e.includes('test/button/app.contract') && e.includes('bypasses package exports')));
    assert.ok(errors.some((e) => e.includes('test/button/app.contract') && e.includes('undeclared package subpath')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkBoundaries bites on circular runtime JS/TS and Contract dependencies', () => {
  const dir = makeRepoFixture();
  try {
    writeFileSync(join(dir, 'a.contract'), 'use b from "./b.contract"\nfn a(): number = 1\n');
    writeFileSync(join(dir, 'b.contract'), 'use a from "./a.contract"\nfn b(): number = 2\n');
    writeFileSync(join(dir, 'scripts', 'cyc1.mjs'), 'import { y } from "./cyc2.mjs";\nexport const x = y;\n');
    writeFileSync(join(dir, 'scripts', 'cyc2.mjs'), 'import { x } from "./cyc1.mjs";\nexport const y = x;\n');

    const errors = checkBoundaries(dir);
    assert.ok(errors.some((e) => e.includes('Circular Contract dependency') && e.includes('a.contract')));
    assert.ok(errors.some((e) => e.includes('Circular runtime dependency') && e.includes('scripts/cyc1.mjs')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extractRuntimeImports ignores pure type-only imports while preserving default + type-only named imports', () => {
  const src = `
    import type { Foo } from './foo';
    import { type Bar, type Baz } from './bar';
    import DefaultVal, { type OnlyType } from './default-with-type';
    import { real } from './real';
  `;
  assert.deepEqual(extractRuntimeImports(src), ['./default-with-type', './real']);

  const g = new Map([
    ['a', ['b']],
    ['b', ['c']],
    ['c', []],
  ]);
  assert.deepEqual(findCycles(g), []);
});
