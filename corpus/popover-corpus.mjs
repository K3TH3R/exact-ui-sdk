import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node popover-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/popover/popover-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'popover-corpus-'));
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

const { popover } = await import(pathToFileURL(join(tree, 'packages/core/src/components/popover/popover.ts')).href);
const { attrs, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);
const bit = (flag) => (flag ? '1' : '0');

const sequences = [''];
for (let length = 1; length <= 4; length += 1) {
  for (const prefix of sequences.filter((sequence) => sequence.length === length - 1)) sequences.push(`${prefix}T`, `${prefix}C`);
}

const cases = [];
for (const disabled of [false, true]) {
  for (const steps of sequences) {
    const reported = [];
    const instance = popover({ id: 'p', onOpenChange: (open) => reported.push(bit(open)) });
    for (const step of steps) {
      if (step === 'T') press(instance.part('trigger', { id: 'p', disabled }))?.();
      else if (instance.get().open) press(instance.part('close'))?.();
    }
    const trigger = attrs(instance.part('trigger', { id: 'p', disabled }));
    const { open, mounted } = instance.get();
    cases.push([bit(disabled), steps, reported.join(','), trigger['aria-expanded'], bit(trigger['aria-controls'] === 'p-content'), bit(trigger.disabled !== undefined), bit(open && mounted)]);
    instance.destroy?.();
  }
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['disabled', 'steps', 'reported', 'aria-expanded', 'controls', 'disabled-attribute', 'shown'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run popover:update with the checkout to regenerate it.`);
console.log(`${cases.length} press sequences on popovers, answered by upstream's popover`);
