import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node date-picker-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/date-picker/date-picker-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'date-picker-corpus-'));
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

const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(2026, 9, 16, 12, 0, 0); }
  static now() { return new RealDate(2026, 9, 16, 12, 0, 0).getTime(); }
};
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
await import(pathToFileURL(join(import.meta.dirname, 'corpus-stand.mjs')).href);
const { parseDate, datePattern } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/date/parse.ts')).href);
const { formatDate } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/date/format.ts')).href);
const { addDays, isISODate } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/date/plain-date.ts')).href);
const { datePicker } = await import(pathToFileURL(join(tree, 'packages/core/src/components/date-picker/date-picker.ts')).href);
const { textOf, invalidAt, valueKey } = await import(pathToFileURL(join(tree, 'packages/core/src/components/date-picker/date-picker-api.ts')).href);

let seed = 20261129;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const pad = (n, w) => String(n).padStart(w, '0');
const LOCALES = [['en-US', 'mdy', '/'], ['en-GB', 'dmy', '/'], ['de', 'dmy', '.']];
const TODAYS = ['2026-10-16', '2026-10-16', '2026-10-16', '1999-06-30', '2079-01-01', '2000-02-29'];
const shortDate = (date, locale) => formatDate(date, locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/[‎‏]/g, '');
const encode = (text) => text.replaceAll('‎', '{lrm}').replaceAll(' ', '{nbsp}');
const plain = (text) => text.replaceAll('{lrm}', '‎').replaceAll('{nbsp}', ' ');
const isoDay = () => `${pad(whole(2020, 2032), 4)}-${pad(whole(1, 12), 2)}-${pad(whole(1, 28), 2)}`;
const anyDay = () => {
  for (;;) {
    const day = `${pad(chance(0.8) ? whole(1900, 2100) : whole(1, 9999), 4)}-${pad(whole(1, 12), 2)}-${pad(whole(1, 31), 2)}`;
    if (isISODate(day)) return day;
  }
};
const near = (d, span) => addDays(d, whole(-span, span));
const spec = (anchor) => {
  const parts = [];
  const count = chance(0.5) ? 0 : whole(1, 2);
  for (let i = 0; i < count; i += 1) {
    const kind = pick(['d', 'd', 'r', 'w', 'b', 'a']);
    if (kind === 'd') parts.push(`d:${near(anchor, 6)}`);
    else if (kind === 'r') { const from = near(anchor, 8); parts.push(`r:${from}:${addDays(from, whole(0, 3))}`); }
    else if (kind === 'w') parts.push(`w:${whole(0, 6)}`);
    else if (kind === 'b') parts.push(`b:${near(anchor, 25)}`);
    else parts.push(`a:${near(anchor, 25)}`);
  }
  return parts.join('+');
};
const matchers = (text) => text === '' ? [] : text.split('+').map((part) => {
  const [kind, a, b] = part.split(':');
  return kind === 'd' ? a : kind === 'r' ? { from: a, to: b } : kind === 'w' ? { weekday: a.split('.').map(Number) } : kind === 'b' ? { before: a } : { after: a };
});

const piecesOf = (date, order, yearText) => {
  const parts = { y: yearText ?? String(Number(date.slice(0, 4))), m: date.slice(5, 7), d: date.slice(8, 10) };
  return order.split('').map((letter) => parts[letter]);
};
const unpad = (piece) => (chance(0.4) ? String(Number(piece)) : piece);
const SEPARATORS = ['/', '.', '-', ' ', ', ', '/ ', '. ', '–', '{nbsp}'];
function typedDate(order, separator, near) {
  const date = near ? addDays('2026-10-16', whole(-40, 40)) : anyDay();
  const shape = pick(['full', 'full', 'full', 'short', 'two', 'three', 'digits8', 'digits6', 'iso', 'wild', 'junk', 'letters', 'blank', 'spaces', 'many', 'one']);
  const sep = chance(0.6) ? separator : pick(SEPARATORS);
  const around = (text) => `${chance(0.15) ? '  ' : ''}${chance(0.1) ? '{lrm}' : ''}${text}${chance(0.15) ? ' ' : ''}`;
  if (shape === 'full') return around(piecesOf(date, order).map(unpad).join(sep));
  if (shape === 'two') return around(piecesOf(date, order, date.slice(2, 4)).join(sep));
  if (shape === 'three') return around(piecesOf(date, order, date.slice(1, 4)).join(sep));
  if (shape === 'short') return around(piecesOf(date, order).filter((_, i) => order[i] !== 'y').map(unpad).join(sep));
  if (shape === 'digits8') return around(piecesOf(date, order).join(''));
  if (shape === 'digits6') return around(piecesOf(date, order, date.slice(2, 4)).join(''));
  if (shape === 'iso') return around(chance(0.7) ? date : `${date.slice(0, 8)}${pad(whole(29, 39), 2)}`);
  if (shape === 'wild') return around([whole(0, 40), whole(0, 40), pick([whole(0, 99), whole(1000, 3000)])].map(String).join(sep));
  if (shape === 'junk') return pick(['not a date', 'qx', 'zz/kk/qqqq', '10/zz/2026', 'kk']);
  if (shape === 'letters') return `${piecesOf(date, order).join(sep)}${pick(['x', 'q', ' zz', 'k'])}`;
  if (shape === 'blank') return '';
  if (shape === 'spaces') return pick(['   ', '{nbsp}', ' {lrm} ']);
  if (shape === 'many') return [whole(1, 12), whole(1, 28), whole(2000, 2030), whole(1, 9)].join(sep);
  return String(pick([whole(1, 99), whole(100, 99999), whole(1000000, 9999999), whole(100000000, 999999999)]));
}

const read = (text, locale, today) => (plain(text).trim() === '' ? '' : parseDate(plain(text), locale, { referenceDate: today }) ?? 'x');
const rows = [];
for (let i = 0; i < 900; i += 1) {
  const [locale, order, separator] = pick(LOCALES);
  const today = pick(TODAYS);
  const text = typedDate(order, separator, false);
  rows.push(['parse', order, separator, today, text, read(text, locale, today)]);
}
for (const [locale, order, separator] of LOCALES) {
  for (const text of ['', '10/16/2026', '16.10.2026', '16/10/2026', '2026-10-16', '2026-02-30', '0012-13-06', '10/16', '16.10.', '101626', '16102026', '1/2/3', '12/31/99', '1/1/70', '29.02.2027', '29.02.2028', '0001-01-01', '9999-12-31', '31/12/9999', '1/1/1', '10//16//2026', '10/16/2026/', '١6/10/2026', '١٦/١٠/٢٠٢٦', '2026年10月16日', '16·10·2026', '16—10—2026', '16。10。2026', '10 / 16 / 2026', 'Ä10/16/2026', '10/16/2026 ß']) {
    rows.push(['parse', order, separator, '2026-10-16', text, read(text, locale, '2026-10-16')]);
  }
}
for (const [locale, order, separator] of [['sv-SE', 'ymd', '-'], ...LOCALES]) {
  for (const today of ['2026-10-16', '1999-10-16', '']) {
    for (const [y, m, d, join] of [['2026', '12', '03', separator], ['46', '12', '03', separator], ['47', '12', '03', separator], ['26', '12', '03', ''], ['2026', '12', '03', ''], ['', '12', '03', separator], ['2028', '02', '29', separator], ['2026', '02', '29', separator], ['2026', '١2', '03', separator]]) {
      if (today === '' && y.length < 3) continue;
      const text = order.split('').map((c) => ({ y, m, d })[c]).filter(Boolean).join(join);
      rows.push(['parse', order, separator, today, text, read(text, locale, today)]);
    }
  }
}
for (let i = 0; i < 300; i += 1) {
  const [locale, order, separator] = pick(LOCALES);
  const date = anyDay();
  rows.push(['text', order, separator, date, shortDate(date, locale)]);
}
for (const [locale, order, separator] of LOCALES) {
  const labels = locale === 'de' ? ['Jahr', 'Monat', 'Tag'] : ['year', 'month', 'day'];
  rows.push(['hint', order, separator, ...labels, datePattern(locale).placeholder]);
}

const record = (picker) => {
  const state = picker.get();
  return { value: state.value, texts: [textOf(state, 0), textOf(state, 1)], invalid: [invalidAt(state, 0), invalidAt(state, 1)], anchor: state.anchor ?? '', month: state.month, fresh: state.draftFor === valueKey(state.value), drafts: state.drafts, rawInvalid: state.invalid };
};
const bounds = () => {
  const min = chance(0.3) ? near('2026-10-16', 25) : '';
  const max = chance(0.3) ? near('2026-10-16', 25) : '';
  return min && max && min > max ? [max, min] : [min, max];
};

for (let run = 0; run < 160; run += 1) {
  const [locale, order, separator] = pick(LOCALES);
  const [min, max] = bounds();
  const text = spec('2026-10-16');
  const defaultValue = chance(0.5) ? near('2026-10-16', 20) : null;
  const picker = datePicker({ id: 'd', today: '2026-10-16', locale, min: min || undefined, max: max || undefined, unavailable: matchers(text), defaultValue });
  for (let step = 0; step < whole(2, 6); step += 1) {
    const before = record(picker);
    const typed = typedDate(order, separator, true);
    picker.api.internal.setText(0, plain(typed));
    picker.api.internal.commit(0);
    const after = record(picker);
    rows.push(['one', order, separator, '2026-10-16', min, max, text, before.value ?? '', typed, before.month, `${after.value ?? ''}|${after.texts[0]}|${after.invalid[0] ? '1' : '0'}|${after.month}`]);
  }
}

for (let run = 0; run < 260; run += 1) {
  const [locale, order, separator] = pick(LOCALES);
  const [min, max] = bounds();
  const text = spec('2026-10-16');
  const minDays = chance(0.3) ? whole(1, 5) : 0;
  const maxDays = chance(0.3) ? whole(2, 12) : 0;
  const allowUnavailable = chance(0.2);
  const start = near('2026-10-16', 20);
  const defaultValue = chance(0.5) ? [start, addDays(start, whole(0, 8))] : null;
  const picker = datePicker({ id: 'd', mode: 'range', today: '2026-10-16', locale, min: min || undefined, max: max || undefined, unavailable: matchers(text), minDays: minDays || undefined, maxDays: maxDays || undefined, allowUnavailable, defaultValue });
  for (let step = 0; step < whole(2, 7); step += 1) {
    if (chance(0.25)) {
      picker.api.internal.press({ value: near('2026-10-16', 25) }, undefined, undefined);
      continue;
    }
    const index = chance(0.5) ? 0 : 1;
    const other = record(picker).value?.[1 - index] ?? record(picker).anchor;
    const typed = other && chance(0.2) ? shortDate(other, locale) : typedDate(order, separator, true);
    picker.api.internal.setText(index, plain(typed));
    const before = record(picker);
    picker.api.internal.commit(index);
    const after = record(picker);
    const draft = (at) => before.drafts[at] ?? '';
    const typedAt = (at) => before.fresh && before.drafts[at] !== null;
    rows.push(['range', order, separator, '2026-10-16', min, max, text, String(minDays), String(maxDays), allowUnavailable ? '1' : '0', before.anchor, String(index), (before.value ?? []).join('+'), typedAt(0) ? '1' : '0', typedAt(1) ? '1' : '0', before.fresh && before.rawInvalid[0] ? '1' : '0', before.fresh && before.rawInvalid[1] ? '1' : '0', before.month, encode(draft(0)), encode(draft(1)), `${(after.value ?? []).join('+')}|${after.texts[0]}|${after.texts[1]}|${after.invalid[0] ? '1' : '0'}|${after.invalid[1] ? '1' : '0'}|${after.anchor}|${after.month}`]);
  }
}
rmSync(tree, { recursive: true, force: true });
for (const row of rows) if (row.some((cell) => /[;\n]/.test(cell))) throw new Error(`a corpus cell holds a separator: ${JSON.stringify(row)}`);

const kinds = ['parse', 'text', 'hint', 'one', 'range'];
const text = JSON.stringify({
  upstream: pins.upstream,
  kinds: {
    parse: 'order, separator, today, typed text, ISO date, x when it is no date, or empty for blank text',
    text: 'order, separator, date, text shown',
    hint: 'order, separator, year, month and day names, placeholder',
    one: 'order, separator, today, min, max, unavailable, value, typed text, month shown, value|text|invalid|month after Enter',
    range: 'order, separator, today, min, max, unavailable, minDays, maxDays, allowUnavailable, start waiting, index, value, start typed, end typed, start invalid, end invalid, month shown, start text, end text, value|start text|end text|start invalid|end invalid|start waiting|month after Enter',
  },
  cases: rows,
}) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run date-picker:update with the checkout to regenerate it.`);
console.log(`${rows.length} cases of upstream's date picker: ${kinds.map((kind) => `${rows.filter((row) => row[0] === kind).length} ${kind}`).join(', ')}`);
