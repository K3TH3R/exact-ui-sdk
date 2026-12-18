import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = dirname(import.meta.dirname);
let hooked = false;

export function corpusArgs(script) {
  const [mode, checkout] = process.argv.slice(2);
  if (!['--check', '--write'].includes(mode) || !checkout) {
    throw new Error(`Usage: node ${script} --check|--write <local vercel-labs/ui checkout>`);
  }
  return { mode, checkout };
}

export function upstreamTree(name, checkout) {
  const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
  const ts = createRequire(join(dir, 'package.json'))('typescript');
  const tree = mkdtempSync(join(tmpdir(), `${name}-corpus-`));
  execFileSync('sh', ['-c', 'git -C "$1" archive "$2" packages/core | tar -x -C "$3"', 'archive', checkout, pins.upstream, tree]);
  if (!hooked) {
    hooked = true;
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
  }
  return {
    pins,
    src: (path) => pathToFileURL(join(tree, 'packages/core/src', path)).href,
    done: () => rmSync(tree, { recursive: true, force: true }),
  };
}

export function seeded(start) {
  let seed = start;
  const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
  return {
    random,
    pick: (items) => items[Math.floor(random() * items.length)],
    chance: (p) => random() < p,
    int: (low, high) => low + Math.floor(random() * (high - low + 1)),
  };
}

export function writeCorpus(mode, relative, value, update) {
  const target = join(dir, relative);
  const text = JSON.stringify(value, null, 1) + '\n';
  if (mode === '--write') writeFileSync(target, text);
  else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run ${update} with the checkout to regenerate it.`);
}
