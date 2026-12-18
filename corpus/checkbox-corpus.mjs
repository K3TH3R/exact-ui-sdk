import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node checkbox-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/checkbox/checkbox-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'checkbox-corpus-'));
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

const { checkbox, checkboxGroup } = await import(pathToFileURL(join(tree, 'packages/core/src/components/checkbox/checkbox.ts')).href);
const { groupChecked } = await import(pathToFileURL(join(tree, 'packages/core/src/components/checkbox/checkbox-group.ts')).href);
const flush = () => new Promise((resolve) => queueMicrotask(resolve));
const element = (position) => ({ id: '', isConnected: true, position, focus() {}, compareDocumentPosition: (other) => (other.position > position ? 4 : 2) });
const word = (state) => (state === 'indeterminate' ? 'mixed' : String(state));

const pool = ['a', 'b', 'c', 'd', 'e', 'f'];
const strays = ['x', 'y'];
let seed = 20261122;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const shuffled = (items) => { const out = [...items]; for (let k = out.length - 1; k > 0; k -= 1) { const j = Math.floor(random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out; };
const some = (items, chance) => items.filter(() => random() < chance);

const cases = [];
while (cases.length < 300) {
  const all = shuffled(pool).slice(0, 1 + Math.floor(random() * pool.length));
  const value = shuffled([...some(all, random()), ...some(strays, 0.15)]);
  const locked = some(all, 0.25);
  const action = random() < 0.45 ? 'parent' : `toggle:${pick(all)}`;
  const group = checkboxGroup({ id: 'g', defaultValue: value, allValues: all, onValueChange: () => { changed = true; } });
  let changed = false;
  for (const [position, item] of all.entries()) group.api.register(item, element(position), () => locked.includes(item));
  await flush();
  const pressed = action === 'parent'
    ? checkbox({ id: 'p', parent: true, group: () => group.api })
    : checkbox({ id: 'c', value: action.slice('toggle:'.length), group: () => group.api });
  if (action !== 'parent' && locked.includes(action.slice('toggle:'.length))) continue;
  pressed.api.toggle({ reason: 'press' });
  await flush();
  const next = group.get().value;
  cases.push([all.join(','), value.join(','), locked.join(','), action, next.join(','), changed ? 1 : 0, word(groupChecked(next, all))]);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['options', 'value', 'disabled', 'press', 'next', 'changed', 'parent'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run checkbox:update with the checkout to regenerate it.`);
console.log(`${cases.length} presses on generated checkbox groups, answered by upstream's checkboxGroup and checkbox`);
