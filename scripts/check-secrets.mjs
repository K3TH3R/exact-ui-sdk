#!/usr/bin/env node
/**
 * Whole-repo tracked & outgoing-commit secret scanner for @k3th3r/exact-ui-sdk.
 * Scans tracked text files (default) or outgoing Git commit blobs (`--pre-push`,
 * reading `<local_ref> <local_sha> <remote_ref> <remote_sha>` from stdin) for:
 *  - forbidden credential filenames (.env, *.pem, *.key, *.p12, *.pfx, *.keystore, id_rsa...)
 *    checked BEFORE binary skipping so binary keystores/certs always bite
 *  - private key blocks, GitHub/npm/AWS/GCP/Slack/provider tokens, .npmrc auth tokens,
 *    and hardcoded secret assignments.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const BINARY_EXT = /\.(?:wasm|png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz|tar|mp4|webm|p12|pfx|keystore)$/i;

const FORBIDDEN_FILENAMES = [
  /^\.env(?:\.(?!example$|sample$|template$).+)?$/i,
  /\.(?:pem|key|p12|pfx|keystore)$/i,
  /^id_(?:rsa|dsa|ecdsa|ed25519)$/i,
];

const PLACEHOLDER_VALUE = /(?:example|placeholder|dummy|fake|test[_-]?key|your[_-]|changeme|redact|xxxx|\$\{|<[^>]+>)/i;
const ALL_ZEROS = /^0+$/;

export const SECRET_RULES = [
  {
    id: 'private-key-block',
    regex: /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) )?PRIVATE KEY-----/,
  },
  {
    id: 'github-token',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/,
  },
  {
    id: 'npm-token',
    regex: /\bnpm_[A-Za-z0-9]{36,}\b/,
  },
  {
    id: 'aws-access-key-id',
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    id: 'gcp-api-key',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
  },
  {
    id: 'slack-token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    id: 'provider-secret-key',
    regex: /\b(?:sk-(?:live|proj|ant-api\d+)-[A-Za-z0-9_-]{20,}|(?:sk|rk)_live_[A-Za-z0-9]{20,})\b/,
  },
  {
    id: 'npmrc-auth-token',
    regex: /_authToken\s*=\s*(?!\$\{)[^\s]+/,
  },
  {
    id: 'hardcoded-secret-assignment',
    regex: /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret)\s*[:=]\s*["']([A-Za-z0-9/+=_-]{24,})["']/i,
    validate: (match) => !PLACEHOLDER_VALUE.test(match[1]),
  },
];

export function hasForbiddenFilename(relPath) {
  const base = basename(relPath);
  return FORBIDDEN_FILENAMES.some((re) => re.test(base));
}

export function scanTextForSecrets(text, relPath, { includeFilenameCheck = true } = {}) {
  const findings = [];
  if (includeFilenameCheck && hasForbiddenFilename(relPath)) {
    findings.push({ file: relPath, line: 1, rule: 'forbidden-secret-file' });
  }

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of SECRET_RULES) {
      const m = rule.regex.exec(line);
      if (!m) continue;
      if (rule.validate && !rule.validate(m)) continue;
      findings.push({ file: relPath, line: i + 1, rule: rule.id });
    }
  }
  return findings;
}

export function scanBufferForSecrets(buf, relPath, { includeFilenameCheck = true } = {}) {
  const findings = [];
  // Always check forbidden filenames BEFORE skipping binary extensions or NUL bytes.
  if (includeFilenameCheck && hasForbiddenFilename(relPath)) {
    findings.push({ file: relPath, line: 1, rule: 'forbidden-secret-file' });
  }
  if (BINARY_EXT.test(relPath) || buf.includes(0)) {
    return findings;
  }
  findings.push(...scanTextForSecrets(buf.toString('utf8'), relPath, { includeFilenameCheck: false }));
  return findings;
}

function cleanGitEnv() {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_COMMON_DIR;
  return env;
}

export function listTrackedFiles(rootDir = ROOT) {
  const out = execFileSync('git', ['-C', rootDir, 'ls-files', '-z'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
    env: cleanGitEnv(),
  });
  return out.split('\0').filter(Boolean);
}

export function scanRepoSecrets(rootDir = ROOT, files = null) {
  const targets = files ?? listTrackedFiles(rootDir);
  const findings = [];

  for (const relPath of targets) {
    const full = join(rootDir, relPath);
    if (!existsSync(full) || !statSync(full).isFile()) continue;
    // Check forbidden filenames before reading or skipping binary files.
    if (hasForbiddenFilename(relPath)) {
      findings.push({ file: relPath, line: 1, rule: 'forbidden-secret-file' });
      if (BINARY_EXT.test(relPath)) continue;
      const buf = readFileSync(full);
      if (buf.includes(0)) continue;
      findings.push(...scanTextForSecrets(buf.toString('utf8'), relPath, { includeFilenameCheck: false }));
      continue;
    }
    if (BINARY_EXT.test(relPath)) continue;
    const buf = readFileSync(full);
    if (buf.includes(0)) continue;
    findings.push(...scanTextForSecrets(buf.toString('utf8'), relPath, { includeFilenameCheck: false }));
  }
  return findings;
}

export function parsePrePushLines(stdinText) {
  const updates = [];
  for (const raw of stdinText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 4) continue;
    updates.push({
      localRef: parts[0],
      localSha: parts[1],
      remoteRef: parts[2],
      remoteSha: parts[3],
    });
  }
  return updates;
}

function hasCommit(rootDir, sha) {
  try {
    execFileSync('git', ['-C', rootDir, 'cat-file', '-e', `${sha}^{commit}`], { stdio: 'ignore', env: cleanGitEnv() });
    return true;
  } catch {
    return false;
  }
}

export function collectOutgoingCommits(rootDir, refUpdates, { remoteName = 'origin' } = {}) {
  const seen = new Set();
  const commits = [];

  for (const { localSha, remoteSha } of refUpdates) {
    if (!localSha || ALL_ZEROS.test(localSha)) continue; // ref deletion
    let args;
    if (remoteSha && !ALL_ZEROS.test(remoteSha) && hasCommit(rootDir, remoteSha)) {
      args = ['-C', rootDir, 'rev-list', `${remoteSha}..${localSha}`];
    } else {
      args = ['-C', rootDir, 'rev-list', localSha, '--not', `--remotes=${remoteName}`];
    }
    const out = execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26, env: cleanGitEnv() });
    for (const sha of out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      if (!seen.has(sha)) {
        seen.add(sha);
        commits.push(sha);
      }
    }
  }
  return commits;
}

export function listCommitModifiedPaths(rootDir, commitSha) {
  // `-m` diffs merge commits against every parent so secrets introduced during merges are caught;
  // `--diff-filter=d` excludes deleted paths; `--root` handles initial commits; `-z` handles arbitrary filenames safely.
  const raw = execFileSync(
    'git',
    [
      '-C',
      rootDir,
      'diff-tree',
      '--no-commit-id',
      '--name-status',
      '--diff-filter=d',
      '-r',
      '-m',
      '--root',
      '-z',
      commitSha,
    ],
    { encoding: 'utf8', maxBuffer: 1 << 26, env: cleanGitEnv() },
  );
  const tokens = raw.split('\0');
  const paths = new Set();

  for (let i = 0; i < tokens.length; ) {
    const status = tokens[i];
    if (!status) {
      i += 1;
      continue;
    }
    const code = status[0];
    if (code === 'R' || code === 'C') {
      const dest = tokens[i + 2];
      if (dest) paths.add(dest);
      i += 3;
    } else {
      const file = tokens[i + 1];
      if (file && code !== 'D') paths.add(file);
      i += 2;
    }
  }
  return [...paths].sort();
}

function defaultCommitObjectType(rootDir, commitSha, relPath) {
  return execFileSync('git', ['-C', rootDir, 'cat-file', '-t', `${commitSha}:${relPath}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: cleanGitEnv(),
  }).trim();
}

function defaultReadCommitBlob(rootDir, commitSha, relPath) {
  return execFileSync('git', ['-C', rootDir, 'show', `${commitSha}:${relPath}`], {
    maxBuffer: 1 << 26,
    env: cleanGitEnv(),
  });
}

export function scanCommitsForSecrets(
  rootDir,
  commits,
  { getObjectType = defaultCommitObjectType, readBlob = defaultReadCommitBlob } = {},
) {
  const findings = [];
  for (const commit of commits) {
    const paths = listCommitModifiedPaths(rootDir, commit);
    for (const relPath of paths) {
      // Always check forbidden filenames BEFORE calling git cat-file / git show.
      const forbidden = hasForbiddenFilename(relPath);
      if (forbidden) {
        findings.push({ commit, file: relPath, line: 1, rule: 'forbidden-secret-file' });
        if (BINARY_EXT.test(relPath)) continue;
      }

      // `diff-tree --diff-filter=d` only emits paths present in the commit; fail closed if cat-file fails.
      let objType;
      try {
        objType = getObjectType(rootDir, commit, relPath);
      } catch (err) {
        findings.push({
          commit,
          file: relPath,
          line: 1,
          rule: 'blob-read-error',
          detail: err?.code || err?.message || String(err),
        });
        continue;
      }
      if (objType !== 'blob') continue;

      if (BINARY_EXT.test(relPath)) continue;

      let buf;
      try {
        buf = readBlob(rootDir, commit, relPath);
      } catch (err) {
        // Fail closed on blob read failures (e.g. ENOBUFS or non-zero git exit) instead of swallowing.
        findings.push({
          commit,
          file: relPath,
          line: 1,
          rule: 'blob-read-error',
          detail: err?.code || err?.message || String(err),
        });
        continue;
      }

      for (const finding of scanBufferForSecrets(buf, relPath, { includeFilenameCheck: false })) {
        findings.push({ commit, ...finding });
      }
    }
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const prePush = args.includes('--pre-push');
  const remoteIdx = args.indexOf('--remote');
  const remoteName = remoteIdx !== -1 && args[remoteIdx + 1] ? args[remoteIdx + 1] : 'origin';

  if (prePush && !process.stdin.isTTY) {
    const stdinText = readFileSync(0, 'utf8');
    const updates = parsePrePushLines(stdinText);
    if (updates.length > 0) {
      const commits = collectOutgoingCommits(ROOT, updates, { remoteName });
      const findings = scanCommitsForSecrets(ROOT, commits);
      if (findings.length) {
        console.error(`secret scan failed in outgoing commits with ${findings.length} finding(s):`);
        for (const f of findings) {
          console.error(`  - ${f.commit.slice(0, 10)}:${f.file}:${f.line} [${f.rule}]`);
        }
        process.exit(1);
      }
      console.log(`secret scan passed: ${commits.length} outgoing commit(s) clean.`);
      return;
    }
  }

  const files = listTrackedFiles(ROOT);
  const findings = scanRepoSecrets(ROOT, files);
  if (findings.length) {
    console.error(`secret scan failed with ${findings.length} finding(s):`);
    for (const f of findings) {
      console.error(`  - ${f.file}:${f.line} [${f.rule}]`);
    }
    process.exit(1);
  }
  console.log(`secret scan passed: ${files.length} tracked files clean.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
