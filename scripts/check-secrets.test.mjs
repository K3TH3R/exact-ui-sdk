import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { scanRepoSecrets, scanTextForSecrets } from './check-secrets.mjs';

test('scanTextForSecrets bites on private keys, GitHub/npm/AWS/GCP/Slack tokens, and hardcoded secrets', () => {
  // Construct synthetic tokens dynamically so this test file itself stays clean.
  const pemHeader = ['-----BEGIN', 'RSA PRIVATE', 'KEY-----'].join(' ');
  const ghToken = `ghp_${'A1b2C3d4E5f6'.repeat(3)}`;
  const npmToken = `npm_${'9z8y7x6w5v4u'.repeat(3)}`;
  const awsKey = `AKIA${'1234567890ABCDEF'}`;
  const gcpKey = `AIza${'SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q'}`;
  const slackToken = `xoxb-${'123456789012-123456789012-AbCdEfGhIjKlMnOpQrStUvWx'}`;
  const npmrc = `//registry.npmjs.org/:_authToken=${'real_token_value_1234567890'}`;
  const hardcoded = `const api_key = "${'9f8e7d6c5b4a3210fedcba9876543210'}";`;

  assert.ok(scanTextForSecrets(pemHeader, 'key.txt').some((f) => f.rule === 'private-key-block'));
  assert.ok(scanTextForSecrets(ghToken, 'a.mjs').some((f) => f.rule === 'github-token'));
  assert.ok(scanTextForSecrets(npmToken, 'a.mjs').some((f) => f.rule === 'npm-token'));
  assert.ok(scanTextForSecrets(awsKey, 'a.mjs').some((f) => f.rule === 'aws-access-key-id'));
  assert.ok(scanTextForSecrets(gcpKey, 'a.mjs').some((f) => f.rule === 'gcp-api-key'));
  assert.ok(scanTextForSecrets(slackToken, 'a.mjs').some((f) => f.rule === 'slack-token'));
  assert.ok(scanTextForSecrets(npmrc, '.npmrc').some((f) => f.rule === 'npmrc-auth-token'));
  assert.ok(scanTextForSecrets(hardcoded, 'cfg.mjs').some((f) => f.rule === 'hardcoded-secret-assignment'));
});

test('scanTextForSecrets bites on forbidden secret filenames and ignores safe placeholders', () => {
  assert.ok(scanTextForSecrets('FOO=bar\n', '.env').some((f) => f.rule === 'forbidden-secret-file'));
  assert.ok(scanTextForSecrets('FOO=bar\n', '.env.production').some((f) => f.rule === 'forbidden-secret-file'));
  assert.deepEqual(scanTextForSecrets('FOO=bar\n', '.env.example'), []);

  const safe = [
    'const api_key = "example_placeholder_value_for_docs_only";',
    '//registry.npmjs.org/:_authToken=${NPM_TOKEN}',
  ].join('\n');
  assert.deepEqual(scanTextForSecrets(safe, 'docs/guide.md'), []);
});

test('scanRepoSecrets scans given files and skips binary files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exact-secrets-'));
  try {
    writeFileSync(join(dir, 'clean.mjs'), 'export const x = 42;\n');
    writeFileSync(join(dir, 'bin.wasm'), Buffer.from([0, 97, 115, 109, 0]));
    assert.deepEqual(scanRepoSecrets(dir, ['clean.mjs', 'bin.wasm']), []);

    const bad = `const token = "${'npm_' + 'A'.repeat(36)}";\n`;
    writeFileSync(join(dir, 'leak.mjs'), bad);
    const findings = scanRepoSecrets(dir, ['clean.mjs', 'leak.mjs']);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].file, 'leak.mjs');
    assert.equal(findings[0].rule, 'npm-token');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
