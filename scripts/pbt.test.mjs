import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createRng,
  genCssColor,
  genFiniteNumber,
  genString,
  genValidDate,
  shrinkCandidates,
  shrinkFailure,
} from './pbt/prng.mjs';
import { parsePbtArgs } from './test-properties.mjs';

test('createRng is deterministic for a given seed', () => {
  const a = createRng(12345);
  const b = createRng(12345);
  const seqA = Array.from({ length: 20 }, () => a.int(-100, 100));
  const seqB = Array.from({ length: 20 }, () => b.int(-100, 100));
  assert.deepEqual(seqA, seqB);
});

test('generators stay within valid invariants and avoid batch delimiters', () => {
  const rng = createRng(20261216);
  for (let i = 0; i < 100; i += 1) {
    const s = genString(rng);
    assert.ok(!s.includes('\n') && !s.includes('\u001F'));
    const n = genFiniteNumber(rng, -50, 50);
    assert.ok(Number.isFinite(n) && n >= -50 && n <= 50);
    const d = genValidDate(rng);
    assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
    const c = genCssColor(rng);
    assert.ok(c.alpha >= 0 && c.alpha <= 1);
  }
});

test('shrinkFailure minimizes failing strings, numbers, and objects', async () => {
  const shrunkNum = await shrinkFailure(987, async (n) => n >= 10);
  assert.equal(shrunkNum, 10);

  const shrunkStr = await shrinkFailure('abcdefXYZ12345', async (s) => s.includes('X') && s.includes('5'));
  assert.equal(shrunkStr, 'X5');

  const shrunkObj = await shrinkFailure({ a: 100, b: 'hello!' }, async (o) => o.a >= 3 && o.b.includes('!'));
  assert.deepEqual(shrunkObj, { a: 3, b: '!' });

  assert.deepEqual(shrinkCandidates(0), []);
  assert.deepEqual(shrinkCandidates(''), []);
});

test('parsePbtArgs validates flags and defaults', () => {
  const d = parsePbtArgs([]);
  assert.equal(d.seed, 20261216);
  assert.equal(d.cases, 150);
  assert.equal(d.moduleFilter, null);

  const custom = parsePbtArgs(['--seed', '42', '--cases', '50', '--module', 'date']);
  assert.deepEqual({ seed: custom.seed, cases: custom.cases, moduleFilter: custom.moduleFilter }, { seed: 42, cases: 50, moduleFilter: 'date' });

  assert.throws(() => parsePbtArgs(['--cases', '0']), /positive integer/);
  assert.throws(() => parsePbtArgs(['--seed', 'abc']), /integer/);
  assert.throws(() => parsePbtArgs(['--nope']), /unknown argument/);
});
