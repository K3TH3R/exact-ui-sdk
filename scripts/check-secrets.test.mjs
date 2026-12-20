import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  collectOutgoingCommits,
  parsePrePushLines,
  scanCommitsForSecrets,
  scanRepoSecrets,
  scanTextForSecrets,
} from './check-secrets.mjs';

function git(cwd, ...args) {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_COMMON_DIR;
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    env,
  }).trim();
}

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

test('scanRepoSecrets bites on binary forbidden filenames (.p12) before skipping binaries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exact-secrets-'));
  try {
    writeFileSync(join(dir, 'clean.mjs'), 'export const x = 42;\n');
    writeFileSync(join(dir, 'bin.wasm'), Buffer.from([0, 97, 115, 109, 0]));
    assert.deepEqual(scanRepoSecrets(dir, ['clean.mjs', 'bin.wasm']), []);

    // Binary PKCS#12 keystore containing NUL bytes must still bite on forbidden-secret-file.
    writeFileSync(join(dir, 'signing-cert.p12'), Buffer.from([0x30, 0x82, 0x00, 0x01, 0x02, 0x00]));
    const p12Findings = scanRepoSecrets(dir, ['clean.mjs', 'signing-cert.p12']);
    assert.equal(p12Findings.length, 1);
    assert.equal(p12Findings[0].file, 'signing-cert.p12');
    assert.equal(p12Findings[0].rule, 'forbidden-secret-file');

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

test('pre-push commit-range scanning catches historical commit secrets, new branches, binary .p12, and merge commits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exact-prepush-git-'));
  try {
    git(dir, 'init', '-b', 'main');
    writeFileSync(join(dir, 'app.mjs'), 'export const v = 1;\n');
    git(dir, 'add', 'app.mjs');
    git(dir, 'commit', '-m', 'init');
    const baseSha = git(dir, 'rev-parse', 'HEAD');
    // Simulate origin/main at baseSha
    git(dir, 'update-ref', 'refs/remotes/origin/main', baseSha);

    // 1. Brand-new branch: commit a secret, then remove it in HEAD — blob scanner MUST still catch it.
    git(dir, 'checkout', '-b', 'feat/leak');
    writeFileSync(join(dir, 'secret.mjs'), `export const t = "${'npm_' + 'Z'.repeat(36)}";\n`);
    git(dir, 'add', 'secret.mjs');
    git(dir, 'commit', '-m', 'add secret');
    writeFileSync(join(dir, 'secret.mjs'), 'export const t = "removed";\n');
    git(dir, 'add', 'secret.mjs');
    git(dir, 'commit', '-m', 'remove secret in head');
    const leakHead = git(dir, 'rev-parse', 'HEAD');

    const zeroSha = '0'.repeat(baseSha.length);
    const newBranchUpdates = parsePrePushLines(`refs/heads/feat/leak ${leakHead} refs/heads/feat/leak ${zeroSha}\n`);
    const newBranchCommits = collectOutgoingCommits(dir, newBranchUpdates, { remoteName: 'origin' });
    assert.equal(newBranchCommits.length, 2);
    const leakFindings = scanCommitsForSecrets(dir, newBranchCommits);
    assert.ok(leakFindings.some((f) => f.file === 'secret.mjs' && f.rule === 'npm-token'));

    // 2. Existing remote branch update with a merge commit introducing a binary .p12 keystore.
    git(dir, 'checkout', 'main');
    git(dir, 'checkout', '-b', 'feat/side');
    writeFileSync(join(dir, 'side.mjs'), 'export const s = 1;\n');
    git(dir, 'add', 'side.mjs');
    git(dir, 'commit', '-m', 'side work');

    git(dir, 'checkout', '-b', 'feat/merge-target', baseSha);
    writeFileSync(join(dir, 'main-side.mjs'), 'export const m = 1;\n');
    git(dir, 'add', 'main-side.mjs');
    git(dir, 'commit', '-m', 'target work');
    const beforeMergeSha = git(dir, 'rev-parse', 'HEAD');

    git(dir, 'merge', '--no-ff', '--no-commit', 'feat/side');
    writeFileSync(join(dir, 'release.p12'), Buffer.from([0x30, 0x00, 0x01, 0x00]));
    git(dir, 'add', 'release.p12');
    git(dir, 'commit', '-m', 'merge side with binary p12');
    const mergeHead = git(dir, 'rev-parse', 'HEAD');

    const mergeUpdates = parsePrePushLines(`refs/heads/feat/merge-target ${mergeHead} refs/heads/feat/merge-target ${beforeMergeSha}\n`);
    const mergeCommits = collectOutgoingCommits(dir, mergeUpdates, { remoteName: 'origin' });
    const mergeFindings = scanCommitsForSecrets(dir, mergeCommits);
    assert.ok(mergeFindings.some((f) => f.commit === mergeHead && f.file === 'release.p12' && f.rule === 'forbidden-secret-file'));

    // 3. Clean commit range passes with zero findings.
    git(dir, 'checkout', '-b', 'feat/clean', baseSha);
    writeFileSync(join(dir, 'clean.mjs'), 'export const ok = true;\n');
    git(dir, 'add', 'clean.mjs');
    git(dir, 'commit', '-m', 'clean change');
    const cleanHead = git(dir, 'rev-parse', 'HEAD');
    const cleanUpdates = parsePrePushLines(`refs/heads/feat/clean ${cleanHead} refs/heads/feat/clean ${baseSha}\n`);
    const cleanCommits = collectOutgoingCommits(dir, cleanUpdates, { remoteName: 'origin' });
    assert.deepEqual(scanCommitsForSecrets(dir, cleanCommits), []);

    // 4. Fail closed when git blob read throws (e.g. ENOBUFS), and still catch forbidden filenames first.
    const enobufs = Object.assign(new Error('stdout maxBuffer length exceeded'), { code: 'ENOBUFS' });
    const failClosed = scanCommitsForSecrets(dir, cleanCommits, {
      readBlob: () => {
        throw enobufs;
      },
    });
    assert.equal(failClosed.length, 1);
    assert.equal(failClosed[0].file, 'clean.mjs');
    assert.equal(failClosed[0].rule, 'blob-read-error');

    git(dir, 'checkout', '-b', 'feat/pem-fail', baseSha);
    writeFileSync(join(dir, 'cert.pem'), 'placeholder\n');
    git(dir, 'add', 'cert.pem');
    git(dir, 'commit', '-m', 'add pem');
    const pemHead = git(dir, 'rev-parse', 'HEAD');
    const pemFindings = scanCommitsForSecrets(dir, [pemHead], {
      readBlob: () => {
        throw enobufs;
      },
    });
    assert.ok(pemFindings.some((f) => f.file === 'cert.pem' && f.rule === 'forbidden-secret-file'));
    assert.ok(pemFindings.some((f) => f.file === 'cert.pem' && f.rule === 'blob-read-error'));

    // 5. Fail closed when git cat-file -t fails, and still report forbidden filenames before cat-file runs.
    const catFileErr = new Error('fatal: git cat-file failed');
    const catFileFailClean = scanCommitsForSecrets(dir, cleanCommits, {
      getObjectType: () => {
        throw catFileErr;
      },
    });
    assert.equal(catFileFailClean.length, 1);
    assert.equal(catFileFailClean[0].file, 'clean.mjs');
    assert.equal(catFileFailClean[0].rule, 'blob-read-error');

    const catFileFailPem = scanCommitsForSecrets(dir, [pemHead], {
      getObjectType: () => {
        throw catFileErr;
      },
    });
    assert.ok(catFileFailPem.some((f) => f.file === 'cert.pem' && f.rule === 'forbidden-secret-file'));
    assert.ok(catFileFailPem.some((f) => f.file === 'cert.pem' && f.rule === 'blob-read-error'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
