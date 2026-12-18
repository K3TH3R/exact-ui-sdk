import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node date-input-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/time-input/date-input-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'date-input-corpus-'));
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
const { page, Stand } = await import(pathToFileURL(join(import.meta.dirname, 'corpus-stand.mjs')).href);
const plainFocus = Object.getPrototypeOf(Object.getPrototypeOf(new Stand().input(''))).focus;
const fire = (el, type, init = {}) => { const event = { type, target: el, defaultPrevented: false, isComposing: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, composedPath: () => [el], preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...init }; for (const listener of [...(el.listeners[type] ?? [])]) listener(event); return event; };
Object.getPrototypeOf(Object.getPrototypeOf(new Stand().input(''))).focus = function focus() {
  const was = this.stand.doc.activeElement;
  if (was === this) return;
  if (was) fire(was, 'focusout', { relatedTarget: this });
  plainFocus.call(this);
  fire(this, 'focusin', { relatedTarget: was });
};
const { dateInput } = await import(pathToFileURL(join(tree, 'packages/core/src/components/date-input/date-input.ts')).href);
const { timeInput } = await import(pathToFileURL(join(tree, 'packages/core/src/components/date-input/time-input.ts')).href);
const { attrs, bind, partState } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261128;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const pad = (n, w) => String(n).padStart(w, '0');
const KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Enter'];
const CHARS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '1', '/', ':', ' ', 'a', 'p', 'x', '-'];
const isoDay = () => `${pad(whole(2020, 2030), 4)}-${pad(whole(1, 12), 2)}-${pad(whole(1, 28), 2)}`;
const clock = (seconds) => `${pad(whole(0, 23), 2)}:${pad(whole(0, 59), 2)}${seconds ? `:${pad(whole(0, 59), 2)}` : ''}`;

const ordered = () => `${pad(whole(1, 12), 2)}/${pad(whole(1, 28), 2)}/${whole(2020, 2030)}`;
const pastedText = (kind, withTime) => kind === 'time' ? pick([clock(false), clock(false), `${isoDay()}T${clock(false)}`, `${pad(whole(1, 12), 2)}:${pad(whole(0, 59), 2)} PM`]) : withTime ? pick([isoDay(), ordered(), `${isoDay()}T${clock(false)}`, `${ordered()} ${clock(false)}`]) : pick([isoDay(), ordered(), `${isoDay()}T${clock(true)}`]);

function generate() {
  const kind = chance(0.6) ? 'date' : 'time';
  const granularity = kind === 'date' ? pick(['day', 'day', 'day', 'minute', 'second', 'hour']) : pick(['minute', 'minute', 'second', 'hour']);
  const hourCycle = chance(0.5) ? 12 : 24;
  const withTime = kind === 'time' || granularity !== 'day';
  const value = chance(0.55) ? (kind === 'date' ? `${isoDay()}${withTime ? `T${clock(granularity === 'second')}` : ''}` : clock(granularity === 'second')) : '';
  const min = chance(0.2) ? (kind === 'date' ? isoDay() : clock(false)) : '';
  const max = chance(0.2) ? (kind === 'date' ? isoDay() : clock(false)) : '';
  const weekends = kind === 'date' && chance(0.2);
  const locale = chance(0.6) ? 'en-US' : pick(['en-GB', 'de-DE']);
  const refuse = chance(0.25);
  const types = [...(kind === 'date' ? ['month', 'day', 'year'] : []), ...(withTime ? ['hour', ...(granularity !== 'hour' ? ['minute'] : []), ...(granularity === 'second' ? ['second'] : []), ...(hourCycle === 12 ? ['dayPeriod'] : [])] : [])];
  const steps = [`focus ${pick(types)}`];
  const length = 3 + whole(0, 12);
  while (steps.length < length) {
    const roll = random();
    if (roll < 0.55) steps.push(`type ${pick(CHARS)}`);
    else if (roll < 0.88) steps.push(`key ${pick(KEYS)}`);
    else if (roll < 0.96) steps.push(`focus ${pick(types)}`);
    else steps.push(`paste ${pastedText(kind, withTime)}`);
  }
  return { kind, granularity, hourCycle, value, min, max, weekends, locale, refuse, types, steps };
}

async function run(c) {
  const stand = new Stand(false);
  let changes = 0;
  let last = '';
  const make = c.kind === 'date' ? dateInput : timeInput;
  const instance = make({ id: 'd', locale: c.locale, defaultValue: c.value || null, granularity: c.granularity, hourCycle: c.hourCycle, min: c.min || undefined, max: c.max || undefined, unavailable: c.weekends ? { weekday: [0, 6] } : undefined, onValueChange: (value, details) => { if (c.refuse && changes % 2 === 1) details.cancel(); changes += 1; last = `${value ?? 'empty'}|${details.reason}`; } });
  const mounted = new Map();
  const render = () => {
    const { segments } = partState(instance.part('root'));
    for (const segment of segments) {
      const part = instance.part('segment', { segment, id: segment.key });
      let entry = mounted.get(segment.key);
      if (!entry) {
        const el = segment.editable ? stand.input('') : stand.element('SPAN');
        el.textContent = segment.text;
        el.attrs = {};
        el.setAttribute = (name, value) => { el.attrs[name] = value; };
        el.removeAttribute = (name) => { delete el.attrs[name]; };
        el.getAttribute = (name) => el.attrs[name] ?? null;
        el.hasAttribute = (name) => name in el.attrs;
        el.matches = () => false;
        el.select = () => {};
        el.form = null;
        el.style = { setProperty() {}, removeProperty() {} };
        for (const [name, value] of Object.entries(attrs(part, { segment, id: segment.key }))) if (value !== undefined) el.setAttribute(name, value);
        if (segment.editable) el.value = attrs(part, { segment, id: segment.key }).value ?? '';
        entry = { el, unbind: bind(part, el) };
        mounted.set(segment.key, entry);
      }
      for (const [name, value] of Object.entries(attrs(part, { segment, id: segment.key }))) {
        if (name === 'value') continue;
        if (value === undefined) entry.el.removeAttribute(name); else entry.el.setAttribute(name, value);
      }
      if (!segment.editable) entry.el.textContent = segment.text;
    }
    return segments;
  };
  let queued = false;
  const unsubscribe = instance.subscribe(() => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; render(); }); } });
  let segments = render();
  await page.flush();
  const out = [];
  for (const step of c.steps) {
    const [kind, ...rest] = step.split(' ');
    const arg = rest.join(' ');
    const focused = stand.doc.activeElement;
    if (kind === 'focus') mounted.get(arg).el.focus();
    else if (kind === 'type' && focused) fire(focused, 'beforeinput', { inputType: 'insertText', data: arg, cancelable: true });
    else if (kind === 'key' && focused) fire(focused, 'keydown', { key: arg });
    else if (kind === 'paste' && focused) fire(focused, 'paste', { clipboardData: { getData: () => arg } });
    await page.flush();
    segments = render();
    const shown = segments.map((segment) => (segment.editable ? (mounted.get(segment.key).el.value || (segment.type === 'year' ? '––––' : '––')) : segment.text)).join('').replace(/\s/g, ' ');
    const at = [...mounted.entries()].find(([, entry]) => entry.el === stand.doc.activeElement)?.[0] ?? '-';
    const invalid = Object.values(mounted).length >= 0 && [...mounted.values()].some((entry) => entry.el.getAttribute('aria-invalid') === 'true') ? 1 : 0;
    out.push(`${shown}/${instance.get().value ?? 'empty'}/${at}/${changes}/${last}/${invalid}`);
  }
  unsubscribe();
  for (const { unbind } of mounted.values()) unbind?.();
  return out;
}

const cases = [];
const seen = new Set();
while (cases.length < 400) {
  const c = generate();
  const reset = `reset ${c.kind} ${c.granularity} ${c.hourCycle} ${c.value || '-'} ${c.min || '-'} ${c.max || '-'} ${c.weekends ? 'w' : '-'} ${c.locale} ${c.refuse ? 'r' : '-'}`;
  const key = [reset, ...c.steps].join(',');
  if (seen.has(key)) continue;
  seen.add(key);
  const answers = await run(c);
  cases.push({ reset, steps: c.steps.map((step, i) => [step, answers[i]]) });
}
page.restore();
globalThis.Date = RealDate;
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, step: ['shown', 'value', 'focused', 'changes', 'last change', 'invalid'], cases }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run date-input:update with the checkout to regenerate it.`);
console.log(`${cases.length} typing, key, focus and paste sequences on generated date and time inputs, answered by upstream's dateInput and timeInput`);
