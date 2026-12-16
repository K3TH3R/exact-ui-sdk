/**
 * Deterministic PRNG, boundary-biased generators, and automatic shrinking
 * for code-driven property-based testing in exact-ui-sdk.
 */

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(seed);
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const float = (lo, hi) => lo + next() * (hi - lo);
  const pick = (items) => items[Math.floor(next() * items.length)];
  const chance = (p) => next() < p;
  const array = (gen, minLen = 0, maxLen = 8) => {
    const len = int(minLen, maxLen);
    return Array.from({ length: len }, () => gen());
  };
  return { next, int, float, pick, chance, array };
}

const ADVERSARIAL_CHARS = [
  'a', 'b', 'Z', '0', '9', ' ', '-', '_', '/', '.', ':', ',', '(', ')', '@', '#',
  'é', 'ü', 'ñ', 'Σ', 'σ', 'ς', 'Ω', 'ω',
  '\u00A0', '\u2000', '\u202F', '\u3000', '\t',
  '\uFF10', '\uFF15', '\uFF21', '\uFF41', '\uFF0D', '\uFF0E', '\uFF0C',
  '\u0661', '\u0669', '\u06F2', '\u2212', '\u2013', '\u2014',
  '$', '€', '%', '+', '!', '?', '\\',
];

/** Boundary-biased string generator (no `\n` or `\u001F` delimiters). */
export function genString(rng, { maxLen = 20, alphabet = ADVERSARIAL_CHARS } = {}) {
  const roll = rng.next();
  if (roll < 0.08) return '';
  if (roll < 0.16) return rng.pick([' ', '   ', '\u00A0', '\u3000', '---', '0', '-0', 'NaN', 'Infinity']);
  const len = rng.int(1, maxLen);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += rng.pick(alphabet);
  }
  return out;
}

export function genAsciiWord(rng, maxLen = 12) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -_/.:';
  if (rng.chance(0.08)) return '';
  const len = rng.int(1, maxLen);
  let out = '';
  for (let i = 0; i < len; i += 1) out += chars[rng.int(0, chars.length - 1)];
  return out;
}

export function genFiniteNumber(rng, lo = -1000, hi = 1000) {
  const roll = rng.next();
  if (roll < 0.15) return rng.pick([0, -0, 1, -1, lo, hi, (lo + hi) / 2, 0.1, 0.25, 0.5, 1e-6, -1e-6].filter((v) => v >= lo && v <= hi));
  if (roll < 0.45) return rng.int(Math.ceil(lo), Math.floor(hi));
  return Number(rng.float(lo, hi).toFixed(rng.int(1, 6)));
}

export function genValidDate(rng) {
  const year = rng.pick([1, 4, 1900, 1970, 1999, 2000, 2024, 2026, 2028, 2100, 9999, rng.int(1, 9999)]);
  const month = rng.int(1, 12);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const maxDay = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  const day = rng.chance(0.35) ? rng.pick([1, maxDay, Math.min(28, maxDay), Math.min(29, maxDay)]) : rng.int(1, maxDay);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function genCssColor(rng) {
  const space = rng.pick(['srgb', 'srgb-linear', 'display-p3', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch']);
  const alpha = rng.pick([1, 1, 0, 0.5, Number(rng.float(0, 1).toFixed(3))]);
  if (space === 'srgb' || space === 'srgb-linear' || space === 'display-p3') {
    return { space, a: genFiniteNumber(rng, -0.2, 1.2), b: genFiniteNumber(rng, -0.2, 1.2), c: genFiniteNumber(rng, -0.2, 1.2), alpha };
  }
  if (space === 'hsl' || space === 'hwb') {
    return { space, a: genFiniteNumber(rng, 0, 360), b: genFiniteNumber(rng, 0, 100), c: genFiniteNumber(rng, 0, 100), alpha };
  }
  if (space === 'lab') {
    return { space, a: genFiniteNumber(rng, 0, 100), b: genFiniteNumber(rng, -110, 110), c: genFiniteNumber(rng, -110, 110), alpha };
  }
  if (space === 'lch') {
    return { space, a: genFiniteNumber(rng, 0, 100), b: genFiniteNumber(rng, 0, 140), c: genFiniteNumber(rng, 0, 360), alpha };
  }
  if (space === 'oklab') {
    return { space, a: genFiniteNumber(rng, 0, 1), b: genFiniteNumber(rng, -0.35, 0.35), c: genFiniteNumber(rng, -0.35, 0.35), alpha };
  }
  return { space, a: genFiniteNumber(rng, 0, 1), b: genFiniteNumber(rng, 0, 0.37), c: genFiniteNumber(rng, 0, 360), alpha };
}

/** Generate smaller candidate values for automatic counterexample shrinking. */
export function shrinkCandidates(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value === 0) return [];
    const out = [0];
    if (value < 0) out.push(-value);
    const trunc = Math.trunc(value);
    if (trunc !== value) out.push(trunc);
    const half = Math.trunc(value / 2);
    if (half !== 0 && half !== value) out.push(half);
    const towardZero = value > 0 ? value - 1 : value + 1;
    if (towardZero !== 0 && towardZero !== value && Number.isInteger(value)) out.push(towardZero);
    return [...new Set(out)];
  }
  if (typeof value === 'string') {
    if (value.length === 0) return [];
    const out = [''];
    if (value.length > 1) {
      const half = Math.floor(value.length / 2);
      out.push(value.slice(0, half), value.slice(half));
      for (let i = 0; i < Math.min(value.length, 8); i += 1) {
        out.push(value.slice(0, i) + value.slice(i + 1));
      }
    }
    return [...new Set(out)].filter((s) => s.length < value.length);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    const out = [[]];
    if (value.length > 1) {
      const half = Math.floor(value.length / 2);
      out.push(value.slice(0, half), value.slice(half));
      for (let i = 0; i < Math.min(value.length, 8); i += 1) {
        out.push([...value.slice(0, i), ...value.slice(i + 1)]);
      }
    }
    for (let i = 0; i < Math.min(value.length, 6); i += 1) {
      for (const smaller of shrinkCandidates(value[i]).slice(0, 3)) {
        const copy = value.slice();
        copy[i] = smaller;
        out.push(copy);
      }
    }
    return out;
  }
  if (value && typeof value === 'object') {
    const out = [];
    for (const key of Object.keys(value)) {
      for (const smaller of shrinkCandidates(value[key]).slice(0, 4)) {
        out.push({ ...value, [key]: smaller });
      }
    }
    return out;
  }
  return [];
}

/** Shrink a failing input using greedy delta-minimization until no simpler failing input is found. */
export async function shrinkFailure(failingInput, failsPredicate, maxSteps = 40) {
  let current = failingInput;
  for (let step = 0; step < maxSteps; step += 1) {
    let shrunk = false;
    for (const candidate of shrinkCandidates(current)) {
      if (await failsPredicate(candidate)) {
        current = candidate;
        shrunk = true;
        break;
      }
    }
    if (!shrunk) break;
  }
  return current;
}
