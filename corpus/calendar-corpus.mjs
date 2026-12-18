import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node calendar-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/calendar/calendar-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'calendar-corpus-'));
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

const model = await import(pathToFileURL(join(tree, 'packages/core/src/components/calendar/calendar-model.ts')).href);
const api = await import(pathToFileURL(join(tree, 'packages/core/src/components/calendar/calendar-api.ts')).href);
const { rovingStop } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/focus/collection.ts')).href);
const { addDays, isISODate } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/date/plain-date.ts')).href);

let seed = 20261127;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const pad = (n, w) => String(n).padStart(w, '0');
const month = () => `${pad(chance(0.7) ? whole(2020, 2032) : whole(1600, 2400), 4)}-${pad(whole(1, 12), 2)}`;
const dateIn = (m) => `${m}-${pad(whole(1, 28 + (chance(0.5) ? 3 : 0)), 2)}`;
const real = (d) => (isISODate(d) ? d : `${d.slice(0, 8)}28`);
const near = (d, span) => addDays(d, whole(-span, span));
const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'a'];
const spec = (anchor) => {
  const parts = [];
  const count = whole(0, 3);
  for (let i = 0; i < count; i += 1) {
    const kind = pick(['d', 'r', 'w', 'b', 'a']);
    if (kind === 'd') parts.push(`d:${near(anchor, 10)}`);
    else if (kind === 'r') { const from = near(anchor, 12); parts.push(`r:${from}:${addDays(from, whole(0, 4))}`); }
    else if (kind === 'w') parts.push(`w:${[...new Set([whole(0, 6), whole(0, 6)])].sort().join('.')}`);
    else if (kind === 'b') parts.push(`b:${near(anchor, 20)}`);
    else parts.push(`a:${near(anchor, 20)}`);
  }
  return parts.join('+');
};
const matchers = (text) => text === '' ? [] : text.split('+').map((part) => {
  const [kind, a, b] = part.split(':');
  return kind === 'd' ? a : kind === 'r' ? { from: a, to: b } : kind === 'w' ? { weekday: a.split('.').map(Number) } : kind === 'b' ? { before: a } : { after: a };
});
const bound = () => (chance(0.6) ? '' : null);

const rows = [];
for (let i = 0; i < 260; i += 1) {
  const m = month();
  const options = { weekStartsOn: whole(0, 6), fixedWeeks: chance(0.4), showOutsideDays: chance(0.75), first: chance(0.7), last: chance(0.7) };
  const weeks = model.gridWeeks(m, options).map((week) => week.map((cell) => `${cell.date}${cell.outside ? 'o' : ''}${cell.hidden ? 'h' : ''}`).join(',')).join('|');
  rows.push(['grid', m, String(options.weekStartsOn), options.fixedWeeks ? '1' : '0', options.showOutsideDays ? '1' : '0', options.first ? '1' : '0', options.last ? '1' : '0', weeks]);
}
for (let i = 0; i < 420; i += 1) {
  const from = real(dateIn(month()));
  const key = pick(KEYS);
  const shift = chance(0.3);
  const rtl = chance(0.3);
  const weekStartsOn = whole(0, 6);
  const min = chance(0.35) ? near(from, chance(0.5) ? 5 : 40) : '';
  const max = chance(0.35) ? near(from, chance(0.5) ? 5 : 40) : '';
  const to = model.moveDate({ key, shiftKey: shift }, from, { rtl, weekStartsOn, min: min || null, max: max || null });
  rows.push(['move', key, shift ? '1' : '0', from, rtl ? '1' : '0', String(weekStartsOn), min, max, to ?? '']);
}
for (let i = 0; i < 260; i += 1) {
  const first = month();
  const count = whole(1, 4);
  const date = real(dateIn(model.addMonthsTo(first, whole(-14, 14))));
  const pageBy = chance(0.5) ? 'page' : 'month';
  rows.push(['show', date, first, String(count), pageBy, model.monthToShow(date, first, count, pageBy)]);
}
while (rows.filter((row) => row[0] === 'range').length < 420) {
  const anchorMonth = month();
  const anchor = chance(0.15) ? '' : real(dateIn(anchorMonth));
  const date = real(near(anchor || real(dateIn(anchorMonth)), chance(0.6) ? 8 : 30));
  const minDays = chance(0.5) ? whole(1, 6) : undefined;
  const maxDays = chance(0.5) ? whole(2, 12) : undefined;
  const allowUnavailable = chance(0.25);
  const text = spec(anchor || date);
  const list = matchers(text);
  if (anchor && model.matchesDate(anchor, list)) continue;
  if (model.matchesDate(date, list)) continue;
  const pressed = model.pressRange(anchor || null, date, { minDays, maxDays, allowUnavailable, isUnavailable: (d) => model.matchesDate(d, list) });
  rows.push(['range', anchor, date, String(minDays ?? 0), String(maxDays ?? 0), allowUnavailable ? '1' : '0', text, `${pressed.anchor ?? ''}>${pressed.value ? pressed.value.join('~') : ''}`]);
}
for (const [anchor, date, minDays, maxDays, text] of [['0001-01-10', '0001-01-01', 15, undefined, ''], ['0001-01-10', '0001-01-03', 8, undefined, ''], ['0001-01-10', '0001-01-01', 10, undefined, ''], ['0001-01-05', '0001-01-01', undefined, 3, ''], ['9999-12-20', '9999-12-30', 15, undefined, ''], ['9999-12-20', '9999-12-30', 11, undefined, ''], ['9999-12-25', '9999-12-30', undefined, 5, ''], ['0001-01-10', '0001-01-02', undefined, undefined, 'b:0001-01-05'], ['9999-12-20', '9999-12-30', undefined, undefined, 'a:9999-12-25']]) {
  const list = matchers(text);
  const pressed = model.pressRange(anchor, date, { minDays, maxDays, allowUnavailable: false, isUnavailable: (d) => model.matchesDate(d, list) });
  rows.push(['range', anchor, date, String(minDays ?? 0), String(maxDays ?? 0), '0', text, `${pressed.anchor ?? ''}>${pressed.value ? pressed.value.join('~') : ''}`]);
}
for (let i = 0; i < 300; i += 1) {
  const date = real(dateIn(month()));
  const text = spec(date);
  rows.push(['match', date, text, model.matchesDate(date, matchers(text)) ? '1' : '0']);
}
for (let i = 0; i < 340; i += 1) {
  const shown = month();
  const months = whole(1, 3);
  const modeName = pick(['single', 'multiple', 'range']);
  const end = addDays(`${model.addMonthsTo(shown, months)}-01`, -1);
  const inView = () => addDays(`${shown}-01`, whole(-6, Math.round((Date.parse(end) - Date.parse(`${shown}-01`)) / 86400000) + 6));
  const value = modeName === 'single' ? (chance(0.6) ? [inView()] : []) : modeName === 'multiple' ? Array.from({ length: whole(0, 3) }, inView).sort() : chance(0.6) ? [inView(), inView()].sort() : [];
  const today = chance(0.8) ? inView() : '';
  const min = chance(0.3) ? inView() : '';
  const max = chance(0.3) ? inView() : '';
  const text = spec(`${shown}-15`);
  const list = matchers(text);
  const weekStartsOn = whole(0, 6);
  const fixedWeeks = chance(0.3);
  const showOutsideDays = chance(0.8);
  const remembered = chance(0.4) ? inView() : '';
  const state = { mode: modeName, value: modeName === 'single' ? (value[0] ?? null) : modeName === 'range' ? (value.length === 2 ? value : null) : value, month: shown, months, today: today || null, min: min || null, max: max || null, unavailable: list, disabled: false, formDisabled: false };
  const preferred = api.preferredDate(state);
  const items = [];
  for (let offset = 0; offset < months; offset += 1) {
    const grid = model.addMonthsTo(shown, offset);
    for (const week of model.gridWeeks(grid, { weekStartsOn, fixedWeeks, showOutsideDays, first: offset === 0, last: offset === months - 1 })) {
      for (const cell of week) {
        if (cell.hidden) continue;
        const oob = (min && cell.date < min) || (max && cell.date > max);
        items.push({ key: cell.date, disabled: Boolean(oob) || model.matchesDate(cell.date, list), focusable: !cell.outside && !oob, preferred: cell.date === preferred });
      }
    }
  }
  const stop = rovingStop(items, remembered || null) ?? '';
  rows.push(['stop', shown, String(months), modeName, value.join('+'), today, min, max, text, String(weekStartsOn), fixedWeeks ? '1' : '0', showOutsideDays ? '1' : '0', remembered, stop]);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, kinds: { grid: 'month, weekStartsOn, fixedWeeks, showOutsideDays, first, last, weeks', move: 'key, shift, from, rtl, weekStartsOn, min, max, target', show: 'date, first month, months, pageBy, first month shown', range: 'anchor, date, minDays, maxDays, allowUnavailable, unavailable, anchor>value', match: 'date, unavailable, matches', stop: 'month, months, mode, value, today, min, max, unavailable, weekStartsOn, fixedWeeks, showOutsideDays, remembered, Tab stop' }, cases: rows }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run calendar:update with the checkout to regenerate it.`);
console.log(`${rows.length} cases of upstream's calendar model: ${['grid', 'move', 'show', 'range', 'match', 'stop'].map((kind) => `${rows.filter((row) => row[0] === kind).length} ${kind}`).join(', ')}`);
