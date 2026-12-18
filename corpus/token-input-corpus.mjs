import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node token-input-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/token-input/token-input-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'token-input-corpus-'));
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

const { fromText, normalizeValue, tokenAt, toLabel, toText, valueLength, wordBoundary } = await import(pathToFileURL(join(tree, 'packages/core/src/components/token-input/token-input-model.ts')).href);
rmSync(tree, { recursive: true, force: true });

const PIECE = '\u001f';
const FIELD = '\u001d';
const PART = '\u001c';
const isToken = (segment) => typeof segment === 'object' && segment !== null;
const show = (value) => value.map((segment) => (isToken(segment) ? `T${segment.type}${FIELD}${segment.value}${FIELD}${segment.label}` : `S${segment}`)).join(PIECE);
const cases = [];
const seen = new Set();
const addValue = (segments) => {
  const value = normalizeValue(segments);
  const input = `V${show(value)}`;
  if (seen.has(input)) return;
  seen.add(input);
  cases.push([input, `${toText(value)}${PART}${toLabel(value)}`]);
};
const addText = (text) => {
  const input = `P${text}`;
  if (seen.has(input)) return;
  seen.add(input);
  const value = fromText(text);
  cases.push([input, `${show(value)}${PART}${toLabel(value)}${PART}${toText(value)}`]);
};

const file = { type: 'file', value: 'src/a.ts', label: 'a.ts' };
const alice = { type: 'mention', value: 'alice', label: '@Alice' };
addValue(['Summarize ', file, ' for ', alice]);
addValue([{ type: 'file', value: 'a (copy).ts', label: '[draft] a\\b' }]);
addValue(['see [@x](y:z) and \\[@q](r:s)']);
addValue([`${'\\'.repeat(200)}x[@`, alice]);
for (const text of ['[@open](type:val', '[@a](b c:d)', 'see [@x](y:z) and \\[@q](r:s)', 'Summarize [@a.ts](file:src/a.ts) please', '[@a.ts](file:src/a.ts) and [@b.ts](file:src/b.ts)', '[@a.ts](file:src/a.ts)[@b.ts](file:src/b.ts)', '', '[@', '[@]', '[@](:)', '[@](a:)', '[@x](a:b', '[@x]( a:b)', '[@x](a :b)', '[@x](a:b(c)', '[@x](a:b\\(c)', '[@x\\](a:b)', '[@x\\\\](a:b)', '[@a](t:x[@y) and [@b](t:z)', '[@a](t:[@b) ](u:v) [@c](w:x)']) addText(text);
for (let slashes = 0; slashes <= 24; slashes += 1) {
  addText(`${'\\'.repeat(slashes)}[@a](file:x)`);
  addText(`a${'\\'.repeat(slashes)}[@b](file:y)c${'\\'.repeat(slashes)}`);
  addValue([`x${'\\'.repeat(slashes)}`, file, `${'\\'.repeat(slashes)}[@`]);
}

let seed = 42;
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const alphabet = ['a', 'b', ' ', '\n', '[', ']', '(', ')', '@', '\\', ':', 'é', '山', '[@', '\\[@'];
const text = () => Array.from({ length: Math.floor(random() * 8) }, () => alphabet[Math.floor(random() * alphabet.length)]).join('');
const types = ['mention', 'file', 'skill-run', 'a_b'];
for (let run = 0; run < 1500; run += 1) {
  const segments = [];
  for (let index = Math.floor(random() * 6); index > 0; index -= 1) {
    segments.push(random() < 0.5 ? text() : { type: types[Math.floor(random() * types.length)], value: text(), label: text() });
  }
  addValue(segments);
  addText(toText(normalizeValue(segments)));
}

const raw = ['[@', '](', ')', '(', ']', '[', '\\', '\\\\', ':', 'file', 'a-b', 'x_y', 'a', ' ', '\n', 'é', '山', '😀', '[@a](file:b)', '[@x](t:'];
const rawText = (length) => Array.from({ length }, () => raw[Math.floor(random() * raw.length)]).join('');
for (let run = 0; run < 1500; run += 1) addText(rawText(1 + Math.floor(random() * 14)));
for (const count of [10, 40, 120]) {
  const segments = [];
  for (let k = 0; k < count; k += 1) segments.push(`w${k} `, { type: types[k % types.length], value: k % 3 ? `v${k}` : `x[@${k}`, label: `l${k}` });
  addValue(segments);
  addText(toText(normalizeValue(segments)));
}

const words = [];
const sourceAt = (value, offset) => {
  let at = 0;
  let source = 0;
  for (const segment of value) {
    const length = isToken(segment) ? 1 : segment.length;
    if (offset <= at + length && !isToken(segment)) return source + offset - at;
    if (offset <= at) return source;
    at += length;
    source += isToken(segment) ? toText([segment]).length : segment.length;
  }
  return source;
};
const addWords = (segments) => {
  const value = normalizeValue(segments);
  const text = toText(value);
  for (let at = 0; at <= valueLength(value); at += 1) {
    for (const direction of [-1, 1]) {
      const input = `W${direction < 0 ? 'B' : 'F'}${sourceAt(value, at)}${FIELD}${text}`;
      if (seen.has(input)) continue;
      seen.add(input);
      const neighbour = direction < 0 ? at - 1 : at;
      const target = tokenAt(value, neighbour) ? neighbour + (direction < 0 ? 0 : 1) : Math.max(0, Math.min(wordBoundary(value, at, direction), valueLength(value)));
      const lo = Math.min(at, target);
      const hi = Math.max(at, target);
      words.push([input, lo === hi ? 'none' : `${sourceAt(value, lo)},${sourceAt(value, hi)}`]);
    }
  }
};
const mention = { type: 'mention', value: 'alice', label: '@Alice' };
addWords(['one ', mention, 'two three']);
addWords(['one ', file, 'two three']);
addWords(['Written ', { type: 'file', value: 'src/b.ts', label: 'b.ts' }, ' here']);
addWords([file, ' and ', { type: 'file', value: 'src/b.ts', label: 'b.ts' }]);
addWords([file, { type: 'skill', value: 'search', label: 'search' }]);
addWords(['one\ntwo  \n three\t', file, '\n\n']);
const wordAlphabet = ['a', 'b', 'é', '山', '😀', '.', ',', '-', '*', '`', '#', ' ', ' ', ' ', '\t', '\n', '\n', '\u00a0', '\u3000', '\u2028', '\u200a', '\ufeff', '\u000b'];
const wordText = () => Array.from({ length: Math.floor(random() * 7) }, () => wordAlphabet[Math.floor(random() * wordAlphabet.length)]).join('');
const wordTypes = ['file', 'mention', 'skill'];
for (let run = 0; run < 160; run += 1) {
  const segments = [];
  for (let index = 1 + Math.floor(random() * 5); index > 0; index -= 1) {
    segments.push(random() < 0.6 ? wordText() : { type: wordTypes[Math.floor(random() * wordTypes.length)], value: `v${run}`, label: `l${run}` });
  }
  addWords(segments);
}
cases.push(...words);

const body = JSON.stringify({ upstream: pins.upstream, columns: ['input', 'answer'], cases }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, body);
else if (readFileSync(target, 'utf8') !== body) throw new Error(`${target} differs from upstream. Run token-input:update with the checkout to regenerate it.`);
console.log(`${cases.length} token input cases: ${cases.length - words.length} of the codec and ${words.length} of word deletion`);
