import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node timeline-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/timeline/timeline-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'timeline-corpus-'));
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

const { page, Stand } = await import(pathToFileURL(join(import.meta.dirname, 'corpus-stand.mjs')).href);
const { timeline } = await import(pathToFileURL(join(tree, 'packages/core/src/components/timeline/timeline.ts')).href);
const { attrs, bind } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

const NAMES = ['placed', 'packed', 'shipped', 'transit', 'delivered', 'returned', 'refunded', 'closed'];
let seed = 20261126;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'PageDown', 'PageUp'];
const styled = (el) => Object.assign(el, { style: { setProperty() {}, removeProperty() {} }, setAttribute() {}, removeAttribute() {}, querySelector: () => null });

function generate() {
  const count = 1 + Math.floor(random() * 7);
  const current = chance(0.75) ? Math.floor(random() * count) : -1;
  const events = NAMES.slice(0, count).map((value, i) => ({ value, status: current === -1 ? pick(['complete', 'upcoming', '']) : i < current ? 'complete' : i === current ? 'current' : 'upcoming' }));
  const config = { feed: chance(0.3), horizontal: false, rtl: false, loop: chance(0.7) };
  config.horizontal = chance(0.4);
  config.rtl = chance(0.3);
  const steps = [];
  const length = 2 + Math.floor(random() * 8);
  let inside = false;
  while (steps.length < length) {
    const roll = random();
    if (!inside || roll < 0.08) {
      steps.push('tab');
      inside = true;
    } else if (roll < 0.8) {
      const key = pick(KEYS);
      steps.push(`key ${key}${chance(0.1) ? ` ${pick(['S', 'A', 'C', 'M'])}` : ''}`);
    } else if (roll < 0.92) {
      steps.push(`link ${pick(events).value}`);
    } else {
      steps.push('leave');
      inside = false;
    }
  }
  return { events, config, steps };
}

async function run({ events, config, steps }) {
  const stand = new Stand(config.rtl);
  const instance = timeline({ id: 't', orientation: config.horizontal ? 'horizontal' : 'vertical', loop: config.loop, feed: config.feed });
  const root = styled(stand.element('OL'));
  const unbindRoot = bind(instance.part('root'), root);
  const items = events.map((event) => {
    const el = styled(stand.element('LI'));
    const link = stand.element('A');
    const part = () => instance.part('item', { value: event.value, status: event.status || undefined });
    const unbind = bind(part(), el);
    return { event, el, link, part, unbind };
  });
  await page.flush();
  const out = [];
  for (const step of steps) {
    const [kind, name, mods = ''] = step.split(' ');
    let prevented = false;
    if (kind === 'tab') {
      items.find(({ part }) => attrs(part()).tabindex === '0')?.el.focus();
    } else if (kind === 'leave') {
      stand.outside.focus();
    } else if (kind === 'link') {
      items.find(({ event }) => event.value === name).link.focus();
    } else {
      const target = stand.doc.activeElement;
      const holder = items.find(({ el, link }) => el === target || link === target);
      if (holder) {
        const keyboard = stand.key(name, mods);
        keyboard.target = target;
        instance.api.internal.keydown(keyboard, holder.el);
        prevented = keyboard.defaultPrevented;
      }
    }
    await page.flush();
    const target = stand.doc.activeElement;
    const onItem = items.find(({ el }) => el === target);
    const onLink = items.find(({ link }) => link === target);
    const focused = onItem ? onItem.event.value : onLink ? `link:${onLink.event.value}` : '-';
    const stop = items.filter(({ part }) => attrs(part()).tabindex === '0').map(({ event }) => event.value).join('+');
    out.push(`${focused}/${stop}/${prevented ? 1 : 0}`);
  }
  for (const { unbind } of items) unbind?.();
  unbindRoot?.();
  return out;
}

const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const flags = `${generated.config.feed ? 'f' : ''}${generated.config.horizontal ? 'h' : ''}${generated.config.rtl ? 'r' : ''}${generated.config.loop ? 'l' : ''}`;
  const reset = `reset ${generated.events.map(({ value, status }) => `${value}:${status}`).join('|')} ${flags}`;
  const key = [reset, ...generated.steps].join(',');
  if (seen.has(key)) continue;
  seen.add(key);
  const answers = await run(generated);
  cases.push({ reset, steps: generated.steps.map((step, i) => [step, answers[i]]) });
}
page.restore();
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, step: ['focused', 'stop', 'prevented'], cases }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run timeline:update with the checkout to regenerate it.`);
console.log(`${cases.length} focus and key sequences on generated timelines, answered by upstream's timeline`);
