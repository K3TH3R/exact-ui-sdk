import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node collapsible-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/collapsible/collapsible-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'collapsible-corpus-'));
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

const { collapsible } = await import(pathToFileURL(join(tree, 'packages/core/src/components/collapsible/collapsible.ts')).href);
const { attrs, present, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);
const bit = (flag) => (flag ? '1' : '0');

const cases = [];
for (const start of [false, true]) {
  for (const disabled of [false, true]) {
    for (const keepMounted of [false, true]) {
      for (const refuse of [false, true]) {
        for (const presses of [0, 1, 2]) {
          let open = start;
          let asked;
          const reported = [];
          const options = () => ({ id: 'c', open, disabled, onOpenChange: (next) => { reported.push(bit(next)); asked = next; } });
          const instance = collapsible(options());
          const panel = instance.part('panel', { keepMounted });
          let unregister = null;
          const mount = () => {
            if (instance.get().exiting) instance.api.internal.exited();
            const inPage = present(panel);
            if (inPage && !unregister) unregister = instance.api.internal.registerPanel();
            if (!inPage && unregister) { unregister(); unregister = null; }
          };
          mount();
          for (let k = 0; k < presses; k += 1) {
            asked = undefined;
            press(instance.part('trigger'))();
            if (asked !== undefined && !refuse) { open = asked; instance.setOptions(options()); }
            mount();
          }
          const trigger = attrs(instance.part('trigger'));
          const inPage = present(panel);
          cases.push([
            bit(start), bit(disabled), bit(keepMounted), bit(refuse), String(presses),
            reported.join(','), trigger['aria-expanded'], bit(trigger['aria-controls'] === 'c-panel'), bit(trigger['aria-disabled'] === 'true'), bit(inPage), bit(inPage && attrs(panel).hidden === undefined),
          ]);
          instance.destroy?.();
        }
      }
    }
  }
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['open', 'disabled', 'keepMounted', 'refuse', 'presses', 'reported', 'aria-expanded', 'controls', 'aria-disabled', 'panel', 'shown'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run collapsible:update with the checkout to regenerate it.`);
console.log(`${cases.length} press sequences on collapsibles, answered by upstream's collapsible`);
