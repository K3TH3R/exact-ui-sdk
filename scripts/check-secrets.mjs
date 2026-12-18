#!/usr/bin/env node
/**
 * Whole-repo tracked secret scanner for @k3th3r/exact-ui-sdk.
 * Scans every git-tracked text file for private keys, cloud/VCS/npm/API tokens,
 * forbidden credential files (.env, *.pem, *.key), and hardcoded secret assignments.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const BINARY_EXT = /\.(?:wasm|png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz|tar|mp4|webm)$/i;

const FORBIDDEN_FILENAMES = [
  /^\.env(?:\.(?!example$|sample$|template$).+)?$/i,
  /\.(?:pem|key|p12|pfx|keystore)$/i,
  /^id_(?:rsa|dsa|ecdsa|ed25519)$/i,
];

const PLACEHOLDER_VALUE = /(?:example|placeholder|dummy|fake|test[_-]?key|your[_-]|changeme|redact|xxxx|\$\{|<[^>]+>)/i;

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

export function scanTextForSecrets(text, relPath) {
  const findings = [];
  const base = basename(relPath);
  for (const re of FORBIDDEN_FILENAMES) {
    if (re.test(base)) {
      findings.push({ file: relPath, line: 1, rule: 'forbidden-secret-file' });
      break;
    }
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

export function listTrackedFiles(rootDir = ROOT) {
  const out = execFileSync('git', ['-C', rootDir, 'ls-files', '-z'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  return out.split('\0').filter(Boolean);
}

export function scanRepoSecrets(rootDir = ROOT, files = null) {
  const targets = files ?? listTrackedFiles(rootDir);
  const findings = [];

  for (const relPath of targets) {
    const full = join(rootDir, relPath);
    if (!existsSync(full) || !statSync(full).isFile()) continue;
    if (BINARY_EXT.test(relPath)) continue;
    const buf = readFileSync(full);
    if (buf.includes(0)) continue;
    findings.push(...scanTextForSecrets(buf.toString('utf8'), relPath));
  }
  return findings;
}

function main() {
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
