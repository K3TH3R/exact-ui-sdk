import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node number-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/number/number-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'number-corpus-'));
execFileSync('sh', ['-c', 'git -C "$1" archive "$2" packages/core | tar -x -C "$3"', 'archive', checkout, pins.upstream, tree]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!context.parentURL?.startsWith('file:') || !specifier.startsWith('.')) throw error;
      const base = fileURLToPath(new URL(specifier, context.parentURL));
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) {
        if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.ts')) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false } }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});

const load = (path) => import(pathToFileURL(join(tree, 'packages/core/src/foundation/number', path)).href);
const { displayOptions, formatNumber } = await load('format.ts');
const { isPartialNumber, parseNumber } = await load('parse.ts');
const { decimalsOf, maxOnGrid, roundTo, snapToStep, stepBy, stepValue, wrap } = await load('steps.ts');
const { stepFromKey } = await load('keys.ts');
const { fractionOf, valueAt } = await load('scale.ts');

let seed = 20261125;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const between = (low, high) => Math.floor(low + random() * (high - low + 1));
const LOCALES = { en: 'en-US', de: 'de-DE', fr: 'fr-FR', 'de-AT': 'de-AT' };
const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'MXN', 'BRL', 'KRW', 'ZAR', 'TWD', 'ILS', 'PHP', 'VND'];
const FORMATS = { decimal: undefined, percent: { style: 'percent' }, ...Object.fromEntries(CURRENCIES.map((code) => [code, { style: 'currency', currency: code }])) };
const FORMAT_NAMES = ['decimal', 'decimal', 'percent', 'USD', 'EUR', 'JPY', 'CHF', 'GBP', ...CURRENCIES];
const STEPS = [1, 1, 0.01, 0.01, 0.1, 0.5, 0.25, 0.001, 0.0001, 5, 0.05, 3, 0.7];
const shown = (value) => (value === null || value === undefined ? 'null' : String(value));
const bound = (value) => (Number.isFinite(value) ? String(value) : '');

const decimalsAt = (places) => Math.round((random() * 20000 - 10000) * 10 ** places) / 10 ** places;
const valueFor = () => {
  const kind = random();
  if (kind < 0.1) return pick([0, 1, -1, 0.5, 100, 1234.5]);
  if (kind < 0.4) return decimalsAt(between(0, 2));
  if (kind < 0.7) return decimalsAt(between(0, 4)) / pick([1, 10, 1000]);
  return Math.round(random() * 1e9) / 100 * pick([1, -1]);
};

const fullWidth = (text) => text.replace(/[0-9,.]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
const mutations = [
  (text) => text,
  (text) => text,
  (text) => text.replace(/[^\d.,\s  '’-]/g, '').trim(),
  (text) => ` ${text} `,
  (text) => fullWidth(text),
  (text) => text.replace('-', '−'),
  (text) => text.replace('-', '\uFF0D'),
  (text) => text.replace('-', '\u2012'),
  (text) => text.replace('-', '\u2013'),
  (text) => text.replace('-', '\uFE63'),
  (text) => `\u061C${text}`,
  (text) => `\u200F${text}\u200E`,
  (text) => text.replace(/\d/, (d) => `\u2066${d}\u2069`),
  (text) => (text.startsWith('-') ? `(${text.slice(1)})` : `(${text})`),
  (text) => (text.startsWith('-') ? `${text.slice(1)}-` : `+${text}`),
  (text) => `${text}a`,
  (text) => text.replace(/\d/, (d) => `${d}.`),
  (text) => text.replace(/[,.\s  ]/g, ''),
  (text) => text.slice(0, Math.max(1, Math.floor(text.length / 2))),
  () => pick(['', '-', '.', '1.', '.5', '-.5', 'abc', '1.2.3', '12.5', '1,5', '1 234,5', '1.234,5', '50%', '12,5 %', '$5', '-$5', '5 €', 'CHF 5', '¥12', '１２', '1e3', '0x10', '--1', '1-2', '12-', '+5', '1’234.5', "1'234.5", '(5)']),
];
const textFor = (locale, format) => {
  const value = valueFor();
  const step = pick(STEPS);
  return pick(mutations)(formatNumber(value, LOCALES[locale], displayOptions(FORMATS[format], step)));
};

const rows = [];
const add = (kind, locale, inputs, answer) => rows.push([kind, locale, ...inputs.map(String), answer]);

for (const locale of Object.keys(LOCALES)) {
  for (let at = 0; at < 120; at += 1) {
    const format = pick(FORMAT_NAMES);
    const text = textFor(locale, format);
    add('parse', locale, [text, format], shown(parseNumber(text, LOCALES[locale], FORMATS[format])));
  }
  for (let at = 0; at < 60; at += 1) {
    const format = pick(FORMAT_NAMES);
    const text = textFor(locale, format);
    const prefix = text.slice(0, between(0, text.length));
    const negative = random() < 0.6;
    add('partial', locale, [prefix, format, negative], String(isPartialNumber(prefix, LOCALES[locale], FORMATS[format], { allowNegative: negative })));
  }
  for (let at = 0; at < 80; at += 1) {
    const format = pick(FORMAT_NAMES);
    const step = pick(STEPS);
    const value = valueFor();
    add('format', locale, [value, format, step], formatNumber(value, LOCALES[locale], displayOptions(FORMATS[format], step)));
  }
}

for (const locale of Object.keys(LOCALES)) {
  for (const code of CURRENCIES) {
    for (const [value, step] of [[1234.5, 1], [-0.5, 0.01], [1000000.25, 0.01], [7, 0.001]]) {
      const text = formatNumber(value, LOCALES[locale], displayOptions(FORMATS[code], step));
      add('format', locale, [value, code, step], text);
      add('parse', locale, [text, code], shown(parseNumber(text, LOCALES[locale], FORMATS[code])));
      const prefix = text.slice(0, Math.ceil(text.length / 2));
      add('partial', locale, [prefix, code, true], String(isPartialNumber(prefix, LOCALES[locale], FORMATS[code], { allowNegative: true })));
    }
  }
}

const rangeFor = () => {
  const min = random() < 0.25 ? -Infinity : pick([0, 0, 1, -10, 3, 0.5, -100, 2.5]);
  const max = random() < 0.25 ? Infinity : (Number.isFinite(min) ? min : 0) + pick([10, 100, 99, 7, 1, 0.3, 1000, 98765432101.23]);
  return { min, max, step: pick([...STEPS, 0]) };
};
for (let at = 0; at < 60; at += 1) {
  const value = pick([valueFor(), 1e-7, 1.5e-7, 0.1 + 0.2, 98765432101.23, 1 / 3, 2 / 3, 1e21, 123456789.987654]);
  add('decimals', 'en', [value], String(decimalsOf(value)));
}
for (const [value, places] of [[0.00035, 4], [0.0035, 3], [0.035, 2], [1.005, 2], [2.675, 2], [0.125, 2], [0.375, 2], [1.0005, 3], [8.345, 2], [1.45, 1], [-0.00035, 4], [0.000025, 5], [1234.5675, 3], [0.15, 1], [0.25, 1]]) {
  add('round', 'en', [value, places], String(roundTo(value, places)));
}
for (let at = 0; at < 60; at += 1) {
  const value = pick([valueFor(), 0.1 + 0.2, 1.005, 2.675, 98765432101.23 + 0.01, 0.035, -0.035, 1.255]);
  const places = between(0, 6);
  add('round', 'en', [value, places], String(roundTo(value, places)));
}
for (let at = 0; at < 120; at += 1) {
  const range = rangeFor();
  const value = pick([valueFor(), range.min, range.max, (Number.isFinite(range.min) ? range.min : 0) + range.step * between(-3, 30) + pick([0, 0, 0.0000001, 0.3, 0.5])].filter(Number.isFinite));
  add('snap', 'en', [value, bound(range.min), bound(range.max), range.step], String(snapToStep(value, range)));
}
for (let at = 0; at < 120; at += 1) {
  const range = rangeFor();
  const base = Number.isFinite(range.min) ? range.min : 0;
  const value = pick([valueFor(), base + range.step * between(-3, 30), base + range.step * between(0, 30) + range.step / 2, 1.5, 98765432101.23]);
  const steps = pick([1, -1, 1, -1, 2, -3, 10]);
  add('step', 'en', [value, steps, bound(range.min), bound(range.max), range.step], String(stepValue(value, steps, range)));
}
for (let at = 0; at < 50; at += 1) {
  const range = rangeFor();
  add('top', 'en', [bound(range.min), bound(range.max), range.step], Number.isFinite(maxOnGrid(range)) ? String(maxOnGrid(range)) : 'null');
}
for (let at = 0; at < 40; at += 1) {
  const lo = pick([0, 0, -180, 2, 10]);
  const hi = lo + pick([360, 5, 0, 1, 7.5]);
  const value = pick([valueFor(), lo, hi, hi + 10, lo - 10, 370, -10]);
  add('wrap', 'en', [value, lo, hi], String(wrap(value, lo, hi)));
}
for (let at = 0; at < 120; at += 1) {
  const range = rangeFor();
  const step = range.step || 1;
  const largeStep = pick([0, 0, 2, 25, 0.5]);
  const smallStep = pick([0, 0, 0.1, 0.01, 0.3]);
  const move = random() < 0.15 ? { bound: pick(['min', 'max']) } : { direction: pick([1, -1]), size: pick(['step', 'large', 'small']) };
  const value = pick([valueFor(), (Number.isFinite(range.min) ? range.min : 0) + step * between(0, 20), 9.5, 1]);
  const answer = stepBy(value, move, { min: range.min, max: range.max, step, ...(largeStep ? { largeStep } : {}), ...(smallStep ? { smallStep } : {}) });
  add('by', 'en', [value, 'bound' in move ? 'bound' : 'step', move.direction ?? 0, move.size ?? '', move.bound ?? '', bound(range.min), bound(range.max), step, largeStep, smallStep], Number.isFinite(answer) ? String(answer) : 'null');
}
for (let at = 0; at < 50; at += 1) {
  const lo = pick([0, 0, 3, -10, 20]);
  const hi = lo + pick([200, 10, 0, 1, 19980]);
  const value = pick([valueFor(), lo, hi, lo - 5, hi + 5, (lo + hi) / 4]);
  add('fraction', 'en', [value, lo, hi], String(fractionOf(value, { min: lo, max: hi })));
  const fraction = pick([0, 0.25, 0.5, 1, -0.5, 1.5, random()]);
  add('at', 'en', [fraction, lo, hi], String(valueAt(fraction, { min: lo, max: hi })));
}
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'a', 'Tab', 'Enter'];
for (let at = 0; at < 120; at += 1) {
  const key = pick(KEYS);
  const shift = random() < 0.3;
  const alt = random() < 0.3;
  const composing = random() < 0.1;
  const orientation = pick(['horizontal', 'vertical']);
  const dirn = pick(['ltr', 'rtl']);
  const arrows = pick(['all', 'horizontal', 'vertical']);
  const move = stepFromKey({ key, shiftKey: shift, altKey: alt, isComposing: composing }, { orientation, dir: dirn, arrows });
  add('key', 'en', [key, shift, alt, composing, orientation, dirn, arrows], move === null ? 'none' : 'bound' in move ? `bound ${move.bound}` : `step ${move.direction} ${move.size}`);
}
rmSync(tree, { recursive: true, force: true });
if (rows.some((row) => row.some((cell) => /[;\n]/.test(cell)))) throw new Error('a corpus cell holds a semicolon or a newline, which the corpus page cannot split');

const text = JSON.stringify({ upstream: pins.upstream, locales: LOCALES, rows }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run number:update with the checkout to regenerate it.`);
console.log(`${rows.length} answers of upstream's number parsing, formatting, steps, scales and keys`);

