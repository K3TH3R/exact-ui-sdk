#!/usr/bin/env node
/**
 * Pinned Antithesis Bombadil binary & Chromium resolver for exact-ui-sdk.
 *
 * Downloads the SHA-256 verified standalone release binary into a per-machine cache
 * (`EXACT_UI_SDK_TOOLS_CACHE` or `~/.cache/exact-ui-sdk/tools/bombadil-v0.8.1`)
 * without adding the multi-platform npm tarball to `node_modules`.
 * `BOMBADIL_BIN` overrides the binary path while still enforcing the SHA-256 and version pin.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

export const BOMBADIL_VERSION = '0.8.1';
const RELEASE = `https://github.com/antithesishq/bombadil/releases/download/v${BOMBADIL_VERSION}`;

const pin = (key, asset, binSha256) => Object.freeze({ key, asset, url: `${RELEASE}/${asset}`, binSha256 });

/** Official antithesishq/bombadil v0.8.1 standalone binaries by Node `${platform}-${arch}`. */
export const BOMBADIL_PLATFORM_PINS = Object.freeze({
  'linux-x64': pin(
    'linux-x64',
    'bombadil-x86_64-linux',
    '5a776ff47bf7408dda3878abd13b8e7757bdf05ec3a7249fcb95b9764181023f',
  ),
  'linux-arm64': pin(
    'linux-arm64',
    'bombadil-aarch64-linux',
    '9290b443aa2bb179187a936974c9314dc00319b87c140d6de0f2127d5e41051c',
  ),
  'darwin-arm64': pin(
    'darwin-arm64',
    'bombadil-aarch64-darwin',
    '9ecba2e924612e403701975580e1f61b4cae1e2c1521aaa3a4d65c2ffda78d89',
  ),
});

export function currentBombadilPin() {
  return BOMBADIL_PLATFORM_PINS[`${process.platform}-${process.arch}`] ?? null;
}

export function toolsCacheDir(env = process.env) {
  const override = env.EXACT_UI_SDK_TOOLS_CACHE?.trim();
  if (override) return resolve(override);
  const xdg = env.XDG_CACHE_HOME?.trim();
  const base = xdg ? resolve(xdg) : join(homedir(), process.platform === 'darwin' ? 'Library/Caches' : '.cache');
  return join(base, 'exact-ui-sdk', 'tools');
}

export function bombadilToolDir(env = process.env) {
  return join(toolsCacheDir(env), `bombadil-v${BOMBADIL_VERSION}`);
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function refuseNonRegular(path, label) {
  const st = lstatSync(path);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`refusing non-regular or symlinked ${label}: ${path}`);
  }
}

export function verifyBombadilBinary(binPath, expectedSha256) {
  refuseNonRegular(binPath, 'bombadil binary');
  if (expectedSha256 !== null) {
    const actual = sha256File(binPath);
    if (actual !== expectedSha256) {
      throw new Error(`bombadil binary SHA-256 mismatch at ${binPath}: expected ${expectedSha256}, got ${actual}`);
    }
  }
  const ver = spawnSync(binPath, ['--version'], { encoding: 'utf8' });
  const output = `${ver.stdout ?? ''}${ver.stderr ?? ''}`.trim();
  const want = `bombadil ${BOMBADIL_VERSION}`;
  if (ver.status !== 0 || output !== want) {
    throw new Error(`bombadil version mismatch at ${binPath}: expected '${want}', got '${output}'`);
  }
  return binPath;
}

export function ensureBombadilBinary(env = process.env) {
  const current = currentBombadilPin();
  const fromEnv = env.BOMBADIL_BIN?.trim();
  if (fromEnv) {
    return verifyBombadilBinary(resolve(fromEnv), current ? current.binSha256 : null);
  }
  if (!current) {
    throw new Error(`BOMBADIL_BIN must be set on ${process.platform}/${process.arch} (pinned: ${Object.keys(BOMBADIL_PLATFORM_PINS).join(', ')})`);
  }
  const dir = bombadilToolDir(env);
  const bin = join(dir, 'bombadil');
  if (existsSync(bin)) {
    return verifyBombadilBinary(bin, current.binSha256);
  }
  mkdirSync(dir, { recursive: true });
  const staging = mkdtempSync(join(dir, '.install-'));
  chmodSync(staging, 0o700);
  try {
    const fetched = join(staging, 'bombadil');
    const dl = spawnSync(
      'curl',
      ['--fail', '--location', '--silent', '--show-error', '--proto', '=https', '--output', fetched, current.url],
      { encoding: 'utf8', env },
    );
    if (dl.status !== 0) {
      throw new Error(`failed to download bombadil v${BOMBADIL_VERSION}: ${(dl.error?.message ?? `${dl.stderr}${dl.stdout}`).trim()}`);
    }
    const digest = sha256File(fetched);
    if (digest !== current.binSha256) {
      throw new Error(`bombadil SHA-256 mismatch for ${current.url}: got ${digest}, expected ${current.binSha256}`);
    }
    chmodSync(fetched, 0o755);
    renameSync(fetched, bin);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return verifyBombadilBinary(bin, current.binSha256);
}

function findPlaywrightChrome(playwrightRoot) {
  if (!existsSync(playwrightRoot)) return null;
  const entries = readdirSync(playwrightRoot)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort()
    .reverse();
  const relCandidates = process.platform === 'darwin'
    ? [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
      ]
    : ['chrome-linux64/chrome', 'chrome-linux/chrome'];
  for (const entry of entries) {
    for (const rel of relCandidates) {
      const candidate = join(playwrightRoot, entry, rel);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function findOnPath(names, env) {
  for (const dir of (env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    for (const name of names) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/** Resolve Chrome/Chromium for Bombadil: `CHROME`, Playwright cache, then `PATH`. */
export function locateChrome(env = process.env) {
  const fromEnv = env.CHROME?.trim();
  if (fromEnv) return existsSync(resolve(fromEnv)) ? resolve(fromEnv) : null;
  const pwOverride = env.PLAYWRIGHT_BROWSERS_PATH?.trim();
  const pwRoot = pwOverride
    ? resolve(pwOverride)
    : join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
  const fromPlaywright = findPlaywrightChrome(pwRoot);
  if (fromPlaywright) return fromPlaywright;
  return findOnPath(['google-chrome-stable', 'google-chrome', 'chromium-browser', 'chromium', 'chrome'], env);
}

export function ensureBombadil(env = process.env) {
  return {
    bombadilBin: ensureBombadilBinary(env),
    chromeBin: locateChrome(env),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const command = process.argv[2] ?? 'path';
  if (!['path', 'fetch', 'chrome'].includes(command)) {
    console.error('usage: bombadil-pin.mjs [path|fetch|chrome]');
    process.exit(2);
  }
  try {
    if (command === 'chrome') {
      const chrome = locateChrome();
      if (!chrome) {
        console.error('bombadil-pin: no Chrome/Chromium executable found (set CHROME or install Playwright chromium)');
        process.exit(1);
      }
      console.log(chrome);
    } else {
      console.log(ensureBombadilBinary());
    }
  } catch (error) {
    console.error(`bombadil-pin: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
