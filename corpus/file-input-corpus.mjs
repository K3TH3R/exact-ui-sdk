import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node file-input-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/file-input/file-input-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'file-input-corpus-'));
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

const src = (path) => pathToFileURL(join(tree, 'packages/core/src', path)).href;
const files = await import(src('foundation/forms/files.ts'));
const { describeChange } = await import(src('components/file-input/file-input-api.ts'));
const { fileInput } = await import(src('components/file-input/file-input.ts'));

const generator = (start) => { let state = start >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const random = generator(20261127);
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const bit = (b) => (b ? '1' : '0');
const FIELD = '\u001f';
const FILES = '\u001e';
const PART = '\u001d';

const rows = [];
const seen = new Set();
const counts = {};
const add = (kind, inputs, answer) => {
  const row = [[kind, ...inputs.map(String)].join(FIELD), answer];
  if (seen.has(row[0])) return false;
  seen.add(row[0]);
  rows.push(row);
  counts[kind] = (counts[kind] ?? 0) + 1;
  return true;
};

const stems = ['a', 'photo', 'Report Final', 'b', 'notes', 'IMG_2041', 'résumé', 'archive.tar', 'data', '.env', 'noextension', 'c'];
const extensions = ['png', 'PNG', 'jpg', 'jpeg', 'pdf', 'txt', 'csv', 'md', 'svg', 'gif', 'zip', 'mp4', 'json', 'docx', ''];
const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', svg: 'image/svg+xml', gif: 'image/gif', zip: 'application/zip', mp4: 'video/mp4', json: 'application/json', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const typeOf = (ext) => {
  const known = types[ext.toLowerCase()] ?? '';
  return pick([known, known, known, '', 'application/octet-stream', `${known}; charset=utf-8`, known.toUpperCase(), 'application/vnd.ms-excel']);
};
let made = 0;
const file = () => {
  const ext = pick(extensions);
  const name = ext ? `${pick(stems)}.${ext}` : pick(stems);
  made += 1;
  return { path: `f${made}`, name, type: typeOf(ext), size: pick([0, 1, 10, 999, 1000, 1001, whole(0, 5000), whole(0, 3000000)]) };
};
const accepts = ['', 'image/*', 'image/*,.pdf', '.pdf', '.PDF, .png', 'image/png', 'text/*', '*', '*/*', 'application/pdf,image/jpeg', ' image/* , , .csv ', '.tar', 'IMAGE/PNG', 'video/*,audio/*', '.md,text/markdown'];
const optional = (values) => (chance(0.4) ? null : pick(values));
const rulesOf = () => ({ accept: pick(accepts), multiple: chance(0.7), maxFiles: optional([0, 1, 2, 3, 5]), maxSize: optional([1000, 10, 5000, 0]), minSize: optional([1, 0, 11]) });
const rulesText = (r) => [r.accept, bit(r.multiple), r.maxFiles ?? '', r.maxSize ?? '', r.minSize ?? ''].join(PART);
const filesText = (list) => list.map((f) => [f.path, f.name, f.type, f.size].join(PART)).join(FILES);
const names = (list) => list.map((f) => f.path).join(',');
const rejection = (r) => `${r.file.path}(${r.reasons.join('+')})`;
const detailsText = (d) => `${d.reason}:${names(d.added)}:${names(d.removed)}:${d.rejected.map(rejection).join(',')}`;

for (let k = 0; counts.receive === undefined || counts.receive < 1500; k += 1) {
  const rules = rulesOf();
  const value = Array.from({ length: pick([0, 0, 1, 2, 3]) }, file);
  const batch = Array.from({ length: pick([1, 1, 2, 3, 4, 6]) }, () => (chance(0.1) && value.length ? pick(value) : file()));
  if (chance(0.05) && batch.length) batch.push(batch[0]);
  const reason = pick(['picker', 'drop', 'paste']);
  const events = [];
  const input = fileInput({ id: 'f', ...Object.fromEntries(Object.entries({ accept: rules.accept || undefined, multiple: rules.multiple, maxFiles: rules.maxFiles ?? undefined, maxSize: rules.maxSize ?? undefined, minSize: rules.minSize ?? undefined }).filter(([, v]) => v !== undefined)), defaultValue: value, announcement: () => null, onValueChange: (next, d) => events.push(`change:${names(next)}:${detailsText(d)}`), onReject: (rejected, d) => events.push(`reject:${d.reason}:${rejected.map(rejection).join(',')}`) });
  input.api.addFiles(batch, { reason });
  add('receive', [rulesText(rules), filesText(value), filesText(batch), reason], `${names(input.api.getValue())}|${events.join(' ')}`);
}
for (let k = 0; counts.remove === undefined || counts.remove < 200; k += 1) {
  const value = Array.from({ length: pick([1, 2, 3, 4]) }, file);
  const gone = chance(0.85) ? pick(value) : file();
  const events = [];
  const input = fileInput({ id: 'f', multiple: true, defaultValue: value, announcement: () => null, onValueChange: (next, d) => events.push(`change:${names(next)}:${detailsText(d)}`) });
  input.api.removeFile(gone, { reason: 'remove-press' });
  add('remove', [filesText(value), gone.path], `${names(input.api.getValue())}|${events.join(' ')}`);
}
for (let k = 0; counts.announce === undefined || counts.announce < 300; k += 1) {
  const reason = pick(['drop', 'picker', 'paste', 'remove-press', 'reset', 'imperative']);
  const added = Array.from({ length: pick([0, 0, 1, 2, 3]) }, file);
  const removed = Array.from({ length: pick([0, 0, 1, 2]) }, file);
  const rejected = Array.from({ length: pick([0, 1, 2]) }, () => ({ file: file(), reasons: ['file-type'] }));
  add('announce', [reason, filesText(added), filesText(removed), filesText(rejected.map((r) => r.file))], describeChange({ reason, added, removed, rejected }) ?? '');
}
const sizes = new Set();
for (const n of [0, 1, 2, 9, 10, 99, 999, 1000, 1001, 1049, 1050, 1051, 1499, 1500, 1536, 9949, 9950, 9999, 10000, 99499, 99500, 999499, 999500, 999999, 1000000, 1500000, 9950000, 1e9, 1.5e9, 1e12, 2.5e12, 999.5, 1e15, 1234567890123456]) sizes.add(n);
while (sizes.size < 400) sizes.add(pick([whole(0, 2000), whole(0, 20000), whole(0, 3000000), whole(0, 5e9), Math.round(random() * 1e13)]));
for (const n of sizes) add('size', [n], files.formatFileSize(n, 'en-US'));
for (let k = 0; counts.accept === undefined || counts.accept < 600; k += 1) {
  const f = file();
  const accept = chance(0.8) ? pick(accepts) : [pick(['.png', 'image/*', '.txt', 'text/plain', '.MD', 'application/*', '*/*', '.tar.gz', 'image/', '/png']), pick(['', ',.pdf', ', image/jpeg'])].join('');
  add('accept', [accept, f.name, f.type], bit(files.acceptsFile(f, files.parseAccept(accept))));
}
rmSync(tree, { recursive: true, force: true });

if (new Set(rows.map((row) => row[0])).size !== rows.length) throw new Error('the corpus repeats a case');
const text = JSON.stringify({ upstream: pins.upstream, columns: ['inputs', 'answer'], cases: rows }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run file-input:update with the checkout to regenerate it.`);
console.log(`${rows.length} distinct cases answered by upstream's file rules and file input primitive: ${Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(', ')}`);
