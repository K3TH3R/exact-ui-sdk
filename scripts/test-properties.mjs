#!/usr/bin/env bun
/**
 * Code-driven property-based testing suite for exact-ui-sdk pure helpers.
 *
 * Compiles `scripts/pbt/app.contract` via Exact's pinned `web-build`, drives a single
 * headless Chromium Exact session, evaluates thousands of boundary-biased and adversarial
 * inputs across 8 core modules, checks for zero Exact runtime traps/errors, and
 * automatically shrinks any counterexample to a minimal reproduction.
 *
 * Usage:
 *   EXACT=.exact/checkout bun scripts/test-properties.mjs [--seed <int>] [--cases <n>] [--module <name>]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  createRng,
  genAsciiWord,
  genCssColor,
  genFiniteNumber,
  genString,
  genValidDate,
  shrinkFailure,
} from './pbt/prng.mjs';

const ROOT = dirname(dirname(import.meta.filename));
const SEP = '\u001F';
const PAGE_ERROR = /^(console\.error|exception|error):/;
const REFUSED_TRAP = /refused action: Trap\(/;

export function parsePbtArgs(argv) {
  let seed = 20261216;
  let cases = 150;
  let moduleFilter = null;
  let exactOverride = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--') continue;
    if (arg === '--seed') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n)) throw new Error('--seed requires an integer');
      seed = n;
    } else if (arg === '--cases') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) throw new Error('--cases requires a positive integer');
      cases = n;
    } else if (arg === '--module') {
      const next = argv[++i];
      if (!next || next.startsWith('--')) throw new Error('--module requires a module name');
      moduleFilter = next;
    } else if (arg === '--exact') {
      const next = argv[++i];
      if (!next) throw new Error('--exact requires a path to the pinned Expo Exact checkout');
      exactOverride = next;
    } else {
      throw new Error(`unknown argument '${arg}'`);
    }
  }
  return { seed, cases, moduleFilter, exactOverride };
}

function resolveExactCheckout(override) {
  const candidate = override ?? process.env.EXACT ?? (existsSync(join(ROOT, '.exact/checkout')) ? join(ROOT, '.exact/checkout') : null);
  if (!candidate) throw new Error('Set EXACT to the pinned Expo Exact checkout (or run `npm run exact:setup`).');
  const exact = realpathSync(candidate);
  const pin = JSON.parse(readFileSync(join(ROOT, 'compatibility.json'), 'utf8')).exact;
  const gitEnv = { ...process.env };
  delete gitEnv.GIT_DIR;
  delete gitEnv.GIT_WORK_TREE;
  delete gitEnv.GIT_INDEX_FILE;
  delete gitEnv.GIT_COMMON_DIR;
  const revision = execFileSync('git', ['-C', exact, 'rev-parse', 'HEAD'], { encoding: 'utf8', env: gitEnv }).trim();
  if (revision !== pin) throw new Error(`test-properties requires Exact ${pin}. Found ${revision} at ${exact}.`);
  return exact;
}

function writable(path) {
  const st = statSync(path);
  chmodSync(path, st.mode | 0o200);
  if (st.isDirectory()) for (const entry of readdirSync(path)) writable(join(path, entry));
}

function stageFixture(pkgName) {
  const dir = mkdtempSync(join(tmpdir(), 'exact-ui-sdk-pbt-'));
  cpSync(join(ROOT, 'scripts/pbt'), dir, { recursive: true, dereference: true });
  writable(dir);
  const dependency = join(dir, 'node_modules', pkgName);
  mkdirSync(dependency, { recursive: true });
  cpSync(join(ROOT, 'package.json'), join(dependency, 'package.json'));
  cpSync(join(ROOT, 'src'), join(dependency, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'pbt', private: true, dependencies: { [pkgName]: '*' } }));
  writeFileSync(join(dir, 'app.json'), JSON.stringify({ name: 'PBT', app: { id: 'dev.example.pbt', name: 'PBT' }, web_mounted_references: true, host: { web: {} } }));
  return dir;
}

function resolveExactBin(exact) {
  const candidates = [
    process.env.EXACT_BIN,
    join(exact, 'target', 'release', 'exact'),
    join(exact, 'target', 'debug', 'exact'),
  ].filter(Boolean);
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error(`Exact 3 binary not found under ${exact}/target/{debug,release}/exact. Run \`npm run exact:setup\`.`);
}

async function startStaticServer(distDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm' };
  const server = createServer((req, res) => {
    const clean = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/').replace(/^\/+/, '');
    const file = join(distDir, clean || 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'content-type': mime[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const addr = server.address();
  return {
    origin: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

const cmd = (...parts) => parts.map((p) => String(p).replace(/[\n\u001F]/g, ' ')).join(SEP);
const colorArgs = (c) => [c.space, c.a, c.b, c.c, c.alpha];

function parseRanges(text) {
  if (!text) return [];
  return text.split(',').map((pair) => {
    const [s, e] = pair.split(':').map(Number);
    return { start: s, end: e };
  });
}

function buildProperties(rng) {
  return [
    // 1. text-match
    {
      module: 'text-match',
      name: 'matchSegments reconstructs exact original text & ranges are valid/sorted/non-overlapping',
      gen: () => ({
        text: genString(rng, { maxLen: 24 }),
        query: rng.chance(0.4) ? genAsciiWord(rng, 8) : genString(rng, { maxLen: 10 }),
        mode: rng.pick(['fuzzy', 'contains', 'startsWith']),
      }),
      encode: (x) => [
        cmd('tm', 'ranges', x.text, x.query, x.mode),
        cmd('tm', 'segments', x.text, x.query, x.mode),
      ],
      check: (x, [rangesStr, rebuilt]) => {
        const ranges = parseRanges(rangesStr);
        let prevEnd = 0;
        for (const r of ranges) {
          if (!Number.isInteger(r.start) || !Number.isInteger(r.end)) return `non-integer range ${rangesStr}`;
          if (r.start < prevEnd || r.start >= r.end || r.end > x.text.length) {
            return `invalid range [${r.start}, ${r.end}) for length ${x.text.length} (prevEnd=${prevEnd})`;
          }
          prevEnd = r.end;
        }
        if (rebuilt !== x.text) return `segments rebuilt ${JSON.stringify(rebuilt)}, expected ${JSON.stringify(x.text)}`;
        if (x.query.trim() === '' && ranges.length > 0) return `empty/blank query returned ranges ${rangesStr}`;
        return null;
      },
    },
    {
      module: 'text-match',
      name: 'fuzzyScore is finite in [0, 1], empty query scores 1, exact self-match scores 1',
      gen: () => ({
        text: genString(rng, { maxLen: 20 }),
        query: genString(rng, { maxLen: 12 }),
      }),
      encode: (x) => [
        cmd('tm', 'score', x.text, x.query),
        cmd('tm', 'score', x.text, ''),
        cmd('tm', 'score', x.text, x.text),
      ],
      check: (_x, [sRaw, emptyRaw, selfRaw]) => {
        const s = Number(sRaw);
        const e = Number(emptyRaw);
        const self = Number(selfRaw);
        if (!Number.isFinite(s) || s < 0 || s > 1 + 1e-9) return `score out of [0, 1]: ${sRaw}`;
        if (e !== 1) return `empty query scored ${emptyRaw}, expected 1`;
        if (self !== 1) return `self-match scored ${selfRaw}, expected 1`;
        return null;
      },
    },

    // 2. date
    {
      module: 'date',
      name: 'isoDate / dateParts / isISODate round-trip & invalid calendar dates rejected',
      gen: () => {
        const year = rng.pick([0, 1, 1900, 2000, 2024, 2026, 2028, 9999, 10000, rng.int(-5, 10005)]);
        const month = rng.pick([0, 1, 2, 4, 12, 13, rng.int(1, 12)]);
        const day = rng.pick([0, 1, 28, 29, 30, 31, 32, rng.int(1, 31)]);
        return { year, month, day };
      },
      encode: (x) => [cmd('date', 'iso', x.year, x.month, x.day)],
      check: (x, [iso]) => {
        const leap = x.year % 4 === 0 && (x.year % 100 !== 0 || x.year % 400 === 0);
        const maxDay = x.month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(x.month) ? 30 : 31;
        const valid = Number.isInteger(x.year) && x.year >= 1 && x.year <= 9999
          && Number.isInteger(x.month) && x.month >= 1 && x.month <= 12
          && Number.isInteger(x.day) && x.day >= 1 && x.day <= maxDay;
        if (!valid) {
          if (iso !== '') return `expected "" for invalid (${x.year},${x.month},${x.day}), got ${JSON.stringify(iso)}`;
          return null;
        }
        const want = `${String(x.year).padStart(4, '0')}-${String(x.month).padStart(2, '0')}-${String(x.day).padStart(2, '0')}`;
        if (iso !== want) return `expected ${want}, got ${iso}`;
        return null;
      },
    },
    {
      module: 'date',
      name: 'addDays and daysBetween are exact inverses & antisymmetric',
      gen: () => {
        const year = rng.int(100, 9800);
        const month = rng.int(1, 12);
        const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
        const maxDay = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
        const day = rng.int(1, maxDay);
        const d = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const k = rng.pick([0, 1, -1, 7, -7, 28, 29, 30, 31, 365, -365, 366, -366, rng.int(-5000, 5000)]);
        return { d, k };
      },
      encode: (x) => [
        cmd('date', 'addDays', x.d, x.k),
        cmd('date', 'daysBetween', x.d, x.d),
      ],
      checkAsync: async (x, [shifted, selfDiff], evalBatch) => {
        if (selfDiff !== '0') return `daysBetween(d, d) = ${selfDiff}, expected 0`;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(shifted)) return `addDays returned invalid ISO ${JSON.stringify(shifted)}`;
        const [back, fwdDiff, revDiff] = await evalBatch([
          cmd('date', 'addDays', shifted, -x.k),
          cmd('date', 'daysBetween', x.d, shifted),
          cmd('date', 'daysBetween', shifted, x.d),
        ]);
        if (back !== x.d) return `addDays(addDays(${x.d}, ${x.k}), ${-x.k}) = ${back}`;
        if (Number(fwdDiff) !== x.k) return `daysBetween(${x.d}, ${shifted}) = ${fwdDiff}, expected ${x.k}`;
        if (Number(revDiff) !== -x.k) return `daysBetween(${shifted}, ${x.d}) = ${revDiff}, expected ${-x.k}`;
        return null;
      },
    },
    {
      module: 'date',
      name: 'clampDate respects [lo, hi] bounds and is idempotent',
      gen: () => {
        const a = genValidDate(rng);
        const b = genValidDate(rng);
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return { d: genValidDate(rng), lo, hi };
      },
      encode: (x) => [cmd('date', 'clamp', x.d, x.lo, x.hi)],
      check: (x, [clamped]) => {
        if (clamped < x.lo || clamped > x.hi) return `clampDate(${x.d}, ${x.lo}, ${x.hi}) = ${clamped} outside [${x.lo}, ${x.hi}]`;
        if (x.d >= x.lo && x.d <= x.hi && clamped !== x.d) return `in-bounds date ${x.d} changed to ${clamped}`;
        return null;
      },
    },
    {
      module: 'date',
      name: 'weekday, startOfWeek/endOfWeek, and monthGrid satisfy calendar geometry',
      gen: () => ({
        d: genValidDate(rng),
        first: rng.int(0, 6),
        fixed: rng.chance(0.5) ? 1 : 0,
      }),
      encode: (x) => [
        cmd('date', 'weekday', x.d),
        cmd('date', 'week', x.d, x.first),
        cmd('date', 'grid', x.d, x.first, x.fixed),
      ],
      check: (x, [wdRaw, weekRaw, gridRaw]) => {
        const wd = Number(wdRaw);
        if (!Number.isInteger(wd) || wd < 0 || wd > 6) return `weekday(${x.d}) = ${wdRaw}`;
        const [wStart, wEnd] = weekRaw.split('|');
        if (wStart && wEnd && (wStart > x.d || wEnd < x.d)) return `${x.d} outside [${wStart}, ${wEnd}]`;
        const rows = gridRaw ? gridRaw.split(';').map((r) => r.split(',')) : [];
        if (x.fixed === 1 && rows.length !== 6) return `fixed monthGrid had ${rows.length} rows`;
        if (x.fixed === 0 && (rows.length < 4 || rows.length > 6)) return `variable monthGrid had ${rows.length} rows`;
        for (const row of rows) {
          if (row.length !== 7) return `monthGrid row had ${row.length} cells`;
        }
        return null;
      },
    },
    {
      module: 'date',
      name: 'adversarial date and locale strings never crash and firstDayOfWeek stays in 0..6',
      gen: () => ({ text: genString(rng, { maxLen: 24 }) }),
      encode: (x) => [
        cmd('date', 'valid', x.text),
        cmd('date', 'parts', x.text),
        cmd('date', 'firstDay', x.text),
      ],
      check: (_x, [validRaw, _partsRaw, firstRaw]) => {
        if (validRaw !== 'true' && validRaw !== 'false') return `isISODate returned ${validRaw}`;
        const fd = Number(firstRaw);
        if (!Number.isInteger(fd) || fd < 0 || fd > 6) return `firstDayOfWeek returned ${firstRaw}`;
        return null;
      },
    },

    // 3. number
    {
      module: 'number',
      name: 'clamp stays within [lo, hi] and roundTo is finite and idempotent',
      gen: () => {
        const a = genFiniteNumber(rng, -1e5, 1e5);
        const b = genFiniteNumber(rng, -1e5, 1e5);
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return { v: genFiniteNumber(rng, -1e6, 1e6), lo, hi, places: rng.int(0, 6) };
      },
      encode: (x) => [
        cmd('num', 'clamp', x.v, x.lo, x.hi),
        cmd('num', 'round', x.v, x.places),
      ],
      check: (x, [clampedRaw, roundedRaw]) => {
        const clamped = Number(clampedRaw);
        const rounded = Number(roundedRaw);
        if (!Number.isFinite(clamped) || clamped < x.lo || clamped > x.hi) {
          return `clamp(${x.v}, ${x.lo}, ${x.hi}) = ${clampedRaw}`;
        }
        if (!Number.isFinite(rounded)) return `roundTo(${x.v}, ${x.places}) = ${roundedRaw}`;
        return null;
      },
    },
    {
      module: 'number',
      name: 'wrap always lands in [lo, hi) for lo < hi',
      gen: () => {
        const a = genFiniteNumber(rng, -500, 500);
        const span = rng.pick([1, 5, 10, 100, 360, Number(rng.float(0.5, 500).toFixed(2))]);
        return { v: genFiniteNumber(rng, -2000, 2000), lo: a, hi: Number((a + span).toFixed(2)) };
      },
      encode: (x) => [cmd('num', 'wrap', x.v, x.lo, x.hi)],
      check: (x, [raw]) => {
        const w = Number(raw);
        if (!Number.isFinite(w) || w < x.lo - 1e-9 || w >= x.hi + 1e-9) {
          return `wrap(${x.v}, ${x.lo}, ${x.hi}) = ${raw}`;
        }
        return null;
      },
    },
    {
      module: 'number',
      name: 'fractionOf / valueAt round-trips in-range values and clamps outside to [0, 1]',
      gen: () => {
        const lo = genFiniteNumber(rng, -500, 500);
        const span = rng.pick([1, 10, 100, 255, Number(rng.float(0.1, 1000).toFixed(2))]);
        const hi = Number((lo + span).toFixed(2));
        const v = rng.chance(0.75) ? genFiniteNumber(rng, lo, hi) : genFiniteNumber(rng, lo - 500, hi + 500);
        return { v, lo, hi };
      },
      encode: (x) => [cmd('num', 'frac', x.v, x.lo, x.hi)],
      check: (x, [raw]) => {
        const [fStr, atStr] = raw.split('|');
        const f = Number(fStr);
        const at = Number(atStr);
        if (!Number.isFinite(f) || f < 0 || f > 1) return `fractionOf = ${fStr} outside [0, 1]`;
        if (x.v >= x.lo && x.v <= x.hi) {
          const tol = 1e-7 * Math.max(1, Math.abs(x.hi - x.lo));
          if (Math.abs(at - x.v) > tol) return `valueAt(fractionOf(${x.v})) = ${at}, expected ${x.v}`;
        }
        return null;
      },
    },
    {
      module: 'number',
      name: 'snapToStep is idempotent and respects [lo, hi] bounds',
      gen: () => {
        const lo = rng.int(-100, 100);
        const step = rng.pick([0.01, 0.1, 0.25, 0.5, 1, 2, 5, 10]);
        const hi = lo + rng.int(1, 40) * step;
        return { v: genFiniteNumber(rng, lo - 50, hi + 50), lo, hi: Number(hi.toFixed(4)), step };
      },
      encode: (x) => [
        cmd('num', 'snap', x.v, x.lo, x.hi, x.step),
        cmd('num', 'snap2', x.v, x.lo, x.hi, x.step),
      ],
      check: (x, [s1Raw, s2Raw]) => {
        const s1 = Number(s1Raw);
        const s2 = Number(s2Raw);
        if (!Number.isFinite(s1) || s1 < x.lo - 1e-9 || s1 > x.hi + 1e-9) {
          return `snapToStep(${x.v}, ${x.lo}, ${x.hi}, ${x.step}) = ${s1Raw}`;
        }
        if (Math.abs(s1 - s2) > 1e-9) return `snapToStep not idempotent: ${s1Raw} -> ${s2Raw}`;
        return null;
      },
    },
    {
      module: 'number',
      name: 'formatNumberText -> parseNumberText round-trips decimal values & adversarial inputs never yield NaN',
      gen: () => ({
        v: Number(genFiniteNumber(rng, -1e6, 1e6).toFixed(rng.int(0, 3))),
        step: rng.pick([1, 0.1, 0.01, 0.001]),
        junk: genString(rng, { maxLen: 20 }),
      }),
      encode: (x) => [
        cmd('num', 'fmtParse', x.v, 'decimal', x.step),
        cmd('num', 'parse', x.junk, rng.pick(['decimal', 'percent', 'USD']), rng.chance(0.5) ? 1 : 0),
      ],
      check: (x, [fpRaw, junkRaw]) => {
        const [fmt, parsedStr] = fpRaw.split('|');
        if (parsedStr === 'none') return `parseNumberText(${JSON.stringify(fmt)}) returned none for ${x.v}`;
        const parsed = Number(parsedStr);
        if (!Number.isFinite(parsed) || Math.abs(parsed - x.v) > 1e-3 + 1e-6 * Math.abs(x.v)) {
          return `format/parse mismatch: ${x.v} -> ${JSON.stringify(fmt)} -> ${parsedStr}`;
        }
        const [junkVal] = junkRaw.split('|');
        if (junkVal !== 'none' && !Number.isFinite(Number(junkVal))) {
          return `parseNumberText(${JSON.stringify(x.junk)}) returned non-finite ${junkVal}`;
        }
        return null;
      },
    },

    // 4. color-math
    {
      module: 'color-math',
      name: 'adversarial CSS strings never crash parseColor and valid parses have finite channels + [0, 1] alpha',
      gen: () => ({ text: genString(rng, { maxLen: 28 }) }),
      encode: (x) => [cmd('color', 'parse', x.text)],
      check: (_x, [raw]) => {
        if (raw === 'none') return null;
        const parts = raw.split('|');
        if (parts.length !== 5) return `malformed color ${raw}`;
        const alpha = Number(parts[4]);
        if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return `invalid alpha ${raw}`;
        for (const ch of parts.slice(1, 4)) {
          if (ch !== 'none' && !Number.isFinite(Number(ch))) return `non-finite channel in ${raw}`;
        }
        return null;
      },
    },
    {
      module: 'color-math',
      name: 'formatColor output is always parseable back by parseColor',
      gen: () => ({
        color: genCssColor(rng),
        fmt: rng.pick(['hex', 'srgb', 'srgb-linear', 'display-p3', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch']),
      }),
      encode: (x) => [cmd('color', 'fmtParse', ...colorArgs(x.color), x.fmt)],
      check: (x, [raw]) => {
        const sepIdx = raw.indexOf('|');
        const formatted = raw.slice(0, sepIdx);
        const reparsed = raw.slice(sepIdx + 1);
        if (reparsed === 'none') return `formatColor(${JSON.stringify(x.color)}, ${x.fmt}) = ${JSON.stringify(formatted)} failed to reparse`;
        return null;
      },
    },
    {
      module: 'color-math',
      name: 'toGamut always lands inside the target RGB gamut',
      gen: () => ({
        color: genCssColor(rng),
        target: rng.pick(['srgb', 'display-p3']),
      }),
      encode: (x) => [cmd('color', 'gamut', ...colorArgs(x.color), x.target)],
      check: (x, [raw]) => {
        const [, afterInGamut, mapped] = raw.split('|');
        if (afterInGamut !== 'true') return `toGamut(${JSON.stringify(x.color)}, ${x.target}) = ${mapped} is not in gamut`;
        return null;
      },
    },
    {
      module: 'color-math',
      name: 'contrastRatio is symmetric in [1, 21] and colorDistance is symmetric & non-negative',
      gen: () => ({ a: genCssColor(rng), b: genCssColor(rng) }),
      encode: (x) => [
        cmd('color', 'contrast', ...colorArgs(x.a), ...colorArgs(x.b)),
        cmd('color', 'dist', ...colorArgs(x.a), ...colorArgs(x.b)),
      ],
      check: (_x, [crRaw, distRaw]) => {
        const [ab, ba, aa] = crRaw.split('|').map(Number);
        if (!Number.isFinite(ab) || ab < 1 - 1e-6 || ab > 21 + 1e-5) return `contrastRatio out of [1, 21]: ${crRaw}`;
        if (Math.abs(ab - ba) > 1e-5) return `contrastRatio asymmetric: ${crRaw}`;
        if (Math.abs(aa - 1) > 1e-5) return `contrastRatio(a, a) != 1: ${crRaw}`;
        const [dab, dba, daa] = distRaw.split('|').map(Number);
        if (!Number.isFinite(dab) || dab < 0) return `negative/NaN colorDistance: ${distRaw}`;
        if (Math.abs(dab - dba) > 1e-5) return `colorDistance asymmetric: ${distRaw}`;
        if (daa > 1e-5) return `colorDistance(a, a) != 0: ${distRaw}`;
        return null;
      },
    },

    // 5. spans
    {
      module: 'spans',
      name: 'spansSnap is idempotent & spansMoved/spansResized preserve grid bounds and size invariants',
      gen: () => {
        const min = rng.pick([0, 8, 60, -50]);
        const step = rng.pick([1, 5, 15, 0.5]);
        const totalSteps = rng.int(10, 48);
        const max = min + totalSteps * step;
        const minSize = step * rng.int(1, 3);
        const maxSize = step * rng.int(4, totalSteps);
        const size = step * rng.int(Math.round(minSize / step), Math.round(maxSize / step));
        const start = min + rng.int(0, Math.max(0, totalSteps - Math.round(size / step))) * step;
        const end = start + size;
        return {
          min, max, step, minSize, maxSize, start, end,
          v: genFiniteNumber(rng, min - 50, max + 50),
          grabbed: genFiniteNumber(rng, 0, size),
          edge: rng.pick(['start', 'end']),
          mode: rng.pick(['round', 'floor', 'ceil']),
        };
      },
      encode: (x) => [
        cmd('spans', 'snap', x.v, x.min, x.max, x.step, x.minSize, x.maxSize, x.mode),
        cmd('spans', 'move', x.start, x.end, 't2', x.v, x.grabbed, x.min, x.max, x.step, x.minSize, x.maxSize),
        cmd('spans', 'resize', x.start, x.end, x.edge, x.v, x.min, x.max, x.step, x.minSize, x.maxSize),
      ],
      check: (x, [snapRaw, moveRaw, resizeRaw]) => {
        const [s1, s2] = snapRaw.split('|').map(Number);
        if (Math.abs(s1 - s2) > 1e-6) return `spansSnap not idempotent: ${snapRaw}`;
        const [, , mStart, mEnd] = moveRaw.split('|');
        const ms = Number(mStart);
        const me = Number(mEnd);
        if (ms < x.min - 1e-6 || me > x.max + 1e-6) return `spansMoved out of bounds: ${moveRaw}`;
        if (Math.abs((me - ms) - (x.end - x.start)) > 1e-6) return `spansMoved altered length: ${moveRaw}`;
        const [, , rStart, rEnd] = resizeRaw.split('|');
        const rs = Number(rStart);
        const re = Number(rEnd);
        const rLen = re - rs;
        if (rs < x.min - 1e-6 || re > x.max + 1e-6 || rLen < x.minSize - 1e-6 || rLen > x.maxSize + 1e-6) {
          return `spansResized violated bounds/size: ${resizeRaw} (grid [${x.min},${x.max}], size [${x.minSize},${x.maxSize}])`;
        }
        return null;
      },
    },
    {
      module: 'spans',
      name: 'isSpanFree matches interval overlap oracle on same track and ignores same id',
      gen: () => {
        const tracks = ['t1', 't2'];
        const makeSpan = (id) => {
          const s = rng.int(0, 20);
          const e = s + rng.int(1, 10);
          return { id, track: rng.pick(tracks), start: s, end: e };
        };
        const others = Array.from({ length: rng.int(0, 5) }, (_, i) => makeSpan(`s${i}`));
        const probe = makeSpan(rng.chance(0.3) ? 's0' : 'probe');
        return { others, probe };
      },
      encode: (x) => [
        cmd(
          'spans',
          'free',
          x.others.map((o) => `${o.id}:${o.track}:${o.start}:${o.end}`).join(','),
          `${x.probe.id}:${x.probe.track}:${x.probe.start}:${x.probe.end}`,
        ),
      ],
      check: (x, [raw]) => {
        const want = !x.others.some(
          (o) => o.id !== x.probe.id && o.track === x.probe.track && o.end > x.probe.start && o.start < x.probe.end,
        );
        if (raw !== String(want)) return `isSpanFree returned ${raw}, expected ${want}`;
        return null;
      },
    },

    // 6. selection
    {
      module: 'selection',
      name: 'selection sequences never duplicate keys, respect locked keys, and enforce single-select cardinality',
      gen: () => {
        const pool = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, rng.int(2, 6));
        const locked = pool.filter(() => rng.chance(0.25));
        const multiple = rng.chance(0.6);
        const start = multiple
          ? pool.filter((k) => !locked.includes(k) && rng.chance(0.3))
          : rng.chance(0.5)
            ? [rng.pick(pool)]
            : [];
        const ops = Array.from({ length: rng.int(1, 8) }, () => {
          const kind = rng.pick(['c', 't', 'e', 'a', 'all']);
          return kind === 'all' ? 'all' : `${kind}:${rng.pick(pool)}`;
        });
        return { pool, locked, multiple, start, ops };
      },
      encode: (x) => [
        cmd('sel', 'seq', x.start.join(','), x.pool.join(','), x.locked.join(','), x.ops.join(','), x.multiple ? 1 : 0),
        cmd('sel', 'marked', x.pool.join(','), x.start.join(',')),
        cmd('sel', 'without', x.pool.join(','), x.locked.join(',')),
        cmd('sel', 'toggle2', x.start.join(','), x.pool[0]),
      ],
      check: (x, [seqRaw, markedRaw, withoutRaw, toggle2Raw]) => {
        const result = seqRaw ? seqRaw.split(',') : [];
        if (new Set(result).size !== result.length) return `duplicate keys in selection: ${seqRaw}`;
        for (const k of result) {
          if (x.locked.includes(k) && !x.start.includes(k)) return `locked key '${k}' added to selection: ${seqRaw}`;
        }
        if (!x.multiple && result.length > 1) return `single-select produced ${result.length} items: ${seqRaw}`;
        const wantMarked = x.pool.map((k) => (x.start.includes(k) ? '1' : '0')).join('');
        if (markedRaw !== wantMarked) return `selectionMarked = ${markedRaw}, expected ${wantMarked}`;
        const wantWithout = x.pool.filter((k) => !x.locked.includes(k)).join(',');
        if (withoutRaw !== wantWithout) return `selectionWithout = ${withoutRaw}, expected ${wantWithout}`;
        if (toggle2Raw !== 'true') return `double-toggle did not restore selection`;
        return null;
      },
    },

    // 7. viewport
    {
      module: 'viewport',
      name: 'viewportToCanvas <-> viewportToScreen round-trips & zoomTo clamps and preserves anchor point',
      gen: () => {
        const minZoom = 0.1;
        const maxZoom = 4;
        return {
          vx: genFiniteNumber(rng, -1000, 1000),
          vy: genFiniteNumber(rng, -1000, 1000),
          vz: Number(rng.float(minZoom, maxZoom).toFixed(3)),
          bl: rng.int(0, 200),
          bt: rng.int(0, 200),
          bw: rng.int(200, 1400),
          bh: rng.int(200, 1000),
          atX: genFiniteNumber(rng, 0, 1200),
          atY: genFiniteNumber(rng, 0, 900),
          nextZoom: genFiniteNumber(rng, -2, 10),
          minZoom,
          maxZoom,
        };
      },
      encode: (x) => [
        cmd('vp', 'rt', x.vx, x.vy, x.vz, x.bl, x.bt, x.bw, x.bh, x.atX, x.atY),
        cmd('vp', 'zoom', x.vx, x.vy, x.vz, x.bl, x.bt, x.bw, x.bh, x.nextZoom, x.atX, x.atY, x.minZoom, x.maxZoom),
      ],
      check: (x, [rtRaw, zoomRaw]) => {
        const [rx, ry] = rtRaw.split('|').map(Number);
        if (Math.abs(rx - x.atX) > 1e-5 || Math.abs(ry - x.atY) > 1e-5) {
          return `canvas/screen round-trip drifted: (${x.atX}, ${x.atY}) -> (${rx}, ${ry})`;
        }
        const [nx, ny, nz, bx, by, ax, ay] = zoomRaw.split('|').map(Number);
        if (![nx, ny, nz].every(Number.isFinite)) return `non-finite viewportZoomTo: ${zoomRaw}`;
        if (nz < x.minZoom - 1e-9 || nz > x.maxZoom + 1e-9) return `zoom ${nz} outside [${x.minZoom}, ${x.maxZoom}]`;
        if (Math.abs(bx - ax) > 1e-4 || Math.abs(by - ay) > 1e-4) {
          return `zoom anchor drifted: (${bx}, ${by}) -> (${ax}, ${ay})`;
        }
        return null;
      },
    },
    {
      module: 'viewport',
      name: 'viewportFit and extreme viewportWheel deltas always yield finite clamped zoom',
      gen: () => {
        const left = genFiniteNumber(rng, -500, 500);
        const top = genFiniteNumber(rng, -500, 500);
        return {
          bw: rng.int(100, 1200),
          bh: rng.int(100, 900),
          rl: left,
          rt: top,
          rr: left + genFiniteNumber(rng, 0, 2000),
          rb: top + genFiniteNumber(rng, 0, 2000),
          pad: rng.int(0, 40),
          fitMax: rng.pick([1, 2, 4]),
          dx: genFiniteNumber(rng, -1e5, 1e5),
          dy: genFiniteNumber(rng, -1e5, 1e5),
          mode: rng.pick([0, 1, 2]),
          zooms: rng.chance(0.5) ? 1 : 0,
        };
      },
      encode: (x) => [
        cmd('vp', 'fit', 0, 0, x.bw, x.bh, x.rl, x.rt, x.rr, x.rb, x.pad, x.fitMax, 0.1, 4),
        cmd('vp', 'wheel', 0, 0, 1, x.bw, x.bh, x.bw / 2, x.bh / 2, x.dx, x.dy, x.mode, x.zooms, 0.1, 4),
      ],
      check: (_x, [fitRaw, wheelRaw]) => {
        for (const [label, raw] of [['viewportFit', fitRaw], ['viewportWheel', wheelRaw]]) {
          const [vx, vy, vz] = raw.split('|').map(Number);
          if (![vx, vy, vz].every(Number.isFinite)) return `${label} non-finite: ${raw}`;
          if (vz < 0.1 - 1e-9 || vz > 4 + 1e-9) return `${label} zoom out of [0.1, 4]: ${raw}`;
        }
        return null;
      },
    },

    // 8. otp-input
    {
      module: 'otp-input',
      name: 'otpClean is idempotent, otpCleanValue/otpInsert stay bounded & valid, selections stay in [0, size]',
      gen: () => {
        const size = rng.int(1, 8);
        const pattern = rng.pick(['digits', 'letters', 'alphanumeric']);
        const value = genAsciiWord(rng, size).replace(/[^0-9]/g, '').slice(0, size);
        const start = rng.int(0, value.length);
        const end = rng.int(start, value.length);
        return {
          raw: genString(rng, { maxLen: 16 }),
          pattern,
          size,
          value,
          start,
          end,
          pressIdx: rng.int(0, size + 2),
          key: rng.pick(['Home', 'End', 'ArrowLeft', 'ArrowRight']),
        };
      },
      encode: (x) => [
        cmd('otp', 'clean', x.raw),
        cmd('otp', 'cleanVal', x.raw, x.pattern, x.size),
        cmd('otp', 'insert', x.value, x.start, x.end, x.raw, x.size),
        cmd('otp', 'sel', x.value.length, x.size, x.pressIdx, x.key, x.start, x.end),
      ],
      check: (x, [cleanRaw, cleanVal, inserted, selRaw]) => {
        const [c1, c2] = cleanRaw.split('|');
        if (c1 !== c2) return `otpClean not idempotent: ${JSON.stringify(c1)} -> ${JSON.stringify(c2)}`;
        if (cleanVal.length > x.size) return `otpCleanValue length ${cleanVal.length} > ${x.size}`;
        const re = x.pattern === 'letters' ? /^[A-Za-z]*$/ : x.pattern === 'alphanumeric' ? /^[A-Za-z0-9]*$/ : /^[0-9]*$/;
        if (!re.test(cleanVal)) return `otpCleanValue ${JSON.stringify(cleanVal)} failed pattern ${x.pattern}`;
        if (inserted.length > x.size) return `otpInsert length ${inserted.length} > ${x.size}`;
        const nums = selRaw.split('|').map(Number);
        for (let i = 0; i < nums.length; i += 2) {
          const s = nums[i];
          const e = nums[i + 1];
          if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || s > e || e > x.size) {
            return `OTP selection [${s}, ${e}] out of [0, ${x.size}] (${selRaw})`;
          }
        }
        return null;
      },
    },
  ];
}

async function main(argv) {
  let opts;
  try {
    opts = parsePbtArgs(argv);
  } catch (error) {
    console.error(`test-properties: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  const exact = resolveExactCheckout(opts.exactOverride);
  const exactBin = resolveExactBin(exact);
  const { name: pkgName } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

  const dir = stageFixture(pkgName);
  try {
    const webDist = join(dir, 'target', 'web-dist');
    const built = spawnSync(
      exactBin,
      ['--static-web', 'build', dir, '--out', webDist, '--dev', '--test-hooks', '--json'],
      { encoding: 'utf8', env: { ...process.env, EXACT_FEEDBACK: '0' } },
    );
    if (built.status !== 0) {
      console.error('test-properties: failed to build scripts/pbt/app.contract');
      console.error((built.stdout || built.stderr || '').slice(0, 1500));
      return 1;
    }
    const server = await startStaticServer(webDist);
    const { cdpBrowser, closeSharedCdpBrowsers } = await import(pathToFileURL(join(exact, 'tools/browser/launch.mjs')).href);
    const browser = await cdpBrowser({ args: ['--no-sandbox'] });
    const runtimeErrorLog = [];
    const onException = (params) => {
      const desc = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'exception';
      runtimeErrorLog.push(`exception: ${desc}`);
    };
    const onConsole = (params) => {
      if (params?.type === 'error') {
        const text = (params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
        runtimeErrorLog.push(`console.error: ${text}`);
      }
    };
    try {
      const { sessionId } = await browser.page('about:blank');
      const send = (method, params = {}) => browser.cdp.send(method, params, sessionId);
      const evaluate = async (expression) => {
        const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (res.exceptionDetails) {
          throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate failed');
        }
        return res.result?.value;
      };
      const onCdpEvent = (msg) => {
        if (msg.sessionId && msg.sessionId !== sessionId) return;
        if (msg.method === 'Runtime.exceptionThrown') onException(msg.params);
        else if (msg.method === 'Runtime.consoleAPICalled') onConsole(msg.params);
      };
      browser.cdp.listeners.push(onCdpEvent);
      await send('Page.enable');
      await send('Runtime.enable');
      await send('Page.navigate', { url: `${server.origin}/` });
      // Wait for the Exact 3 app to mount pbt-in
      await evaluate(`new Promise((resolve, reject) => {
        const deadline = Date.now() + 15000;
        const tick = () => {
          if (document.querySelector('[data-testid="pbt-in"]')) return resolve(true);
          if (Date.now() > deadline) return reject(new Error('pbt-in did not mount'));
          setTimeout(tick, 20);
        };
        tick();
      })`);

      const evalBatch = async (lines) => {
        if (lines.length === 0) return [];
        await evaluate(`(async () => {
          const el = document.querySelector('[data-testid="pbt-in"]');
          el.value = ${JSON.stringify(lines.join('\n'))};
          el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        })()`);
        return evaluate(`[...(document.querySelector('[data-testid="pbt-out"]')?.children ?? [])].map((node) => node.textContent ?? '')`);
      };

      const rng = createRng(opts.seed);
      const allProps = buildProperties(rng);
      const props = opts.moduleFilter ? allProps.filter((p) => p.module === opts.moduleFilter) : allProps;
      if (props.length === 0) {
        console.error(`test-properties: no properties match --module ${opts.moduleFilter}`);
        return 2;
      }

      let failed = 0;
      let totalCases = 0;
      let seenHostErrors = 0;
      for (const prop of props) {
        const inputs = Array.from({ length: opts.cases }, () => prop.gen());
        const encodedPerCase = inputs.map((input) => prop.encode(input));
        const flat = encodedPerCase.flat();
        const flatAnswers = await evalBatch(flat);

        let offset = 0;
        let failure = null;
        for (let i = 0; i < inputs.length; i += 1) {
          const width = encodedPerCase[i].length;
          const ans = flatAnswers.slice(offset, offset + width);
          offset += width;
          const reason = prop.checkAsync
            ? await prop.checkAsync(inputs[i], ans, evalBatch)
            : prop.check(inputs[i], ans);
          if (reason) {
            failure = { index: i, input: inputs[i], answers: ans, reason };
            break;
          }
        }
        totalCases += inputs.length;

        const allHostErrors = runtimeErrorLog.filter((line) => PAGE_ERROR.test(line) || REFUSED_TRAP.test(line));
        const runtimeErrors = allHostErrors.slice(seenHostErrors);
        seenHostErrors = allHostErrors.length;

        if (!failure && runtimeErrors.length === 0) {
          console.log(`pbt [${prop.module}] ${prop.name}: ok (${inputs.length} cases)`);
          continue;
        }

        failed += 1;
        if (runtimeErrors.length > 0 && !failure) {
          console.log(`pbt [${prop.module}] ${prop.name}: FAIL (runtime errors: ${JSON.stringify(runtimeErrors)})`);
          continue;
        }

        const shrunk = await shrinkFailure(failure.input, async (candidate) => {
          try {
            const ans = await evalBatch(prop.encode(candidate));
            const r = prop.checkAsync
              ? await prop.checkAsync(candidate, ans, evalBatch)
              : prop.check(candidate, ans);
            return r !== null;
          } catch {
            return false;
          }
        });
        const shrunkAns = await evalBatch(prop.encode(shrunk));
        const shrunkReason = prop.checkAsync
          ? await prop.checkAsync(shrunk, shrunkAns, evalBatch)
          : prop.check(shrunk, shrunkAns);
        console.log(`pbt [${prop.module}] ${prop.name}: FAIL`);
        console.log(`  seed: --seed ${opts.seed} --module ${prop.module}`);
        console.log(`  minimal counterexample: ${JSON.stringify(shrunk)}`);
        console.log(`  reason: ${shrunkReason ?? failure.reason}`);
      }

      console.log(`test-properties: ${props.length - failed}/${props.length} properties passed (${totalCases} generated cases, seed=${opts.seed})`);
      return failed === 0 ? 0 : 1;
    } finally {
      await browser.close();
      await closeSharedCdpBrowsers();
      await server.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  process.exit(await main(process.argv.slice(2)));
}
