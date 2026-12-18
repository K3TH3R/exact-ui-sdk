import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node week-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/date/week-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const source = execFileSync('git', ['-C', checkout, 'show', `${pins.upstream}:packages/core/src/foundation/date/week.ts`], { encoding: 'utf8' });
const script = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace(/^export \{[^}]*\};?\s*$/m, '');
const firstDayOfWeek = new Function(`${script}\nreturn firstDayOfWeek;`)();

const languages = ['en', 'de', 'fr', 'es', 'pt', 'ar', 'fa', 'he', 'ja', 'zh', 'ko', 'ru', 'hi', 'th', 'dv', 'tr', 'sv', 'pl', 'uk', 'nl'];
const scripts = ['Latn', 'Arab', 'Hant', 'Cyrl'];
const regions = ['US', 'CA', 'MX', 'BR', 'JP', 'KR', 'IL', 'IN', 'PH', 'TH', 'SA', 'ZA', 'PK', 'BD', 'TW', 'HK', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'SE', 'PL', 'RU', 'UA', 'TR', 'AU', 'NZ', 'CN', 'CH', 'IE', 'EG', 'IR', 'AF', 'IQ', 'JO', 'KW', 'SY', 'QA', 'OM', 'DZ', 'BH', 'AE', 'MV'];
const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
let seed = 20261120;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const tags = [];
while (tags.length < 300) {
  const region = random() < 0.85 ? pick(regions) : '';
  const fw = random() < 0.3 ? `fw-${pick(days)}` : '';
  const rg = random() < 0.3 || (!region && !fw) ? `rg-${pick(regions).toLowerCase()}zzzz` : '';
  const keywords = random() < 0.5 ? [fw, rg] : [rg, fw];
  const extension = keywords.filter(Boolean).join('-');
  let tag = [pick(languages), random() < 0.25 ? pick(scripts) : '', region].filter(Boolean).join('-') + (extension ? `-u-${extension}` : '');
  if (random() < 0.1) tag = tag.toUpperCase();
  if (!tags.includes(tag)) tags.push(tag);
}
const text = JSON.stringify({
  upstream: pins.upstream,
  engine: `Node ${process.version}, ICU ${process.versions.icu}, CLDR ${process.versions.cldr}`,
  cases: tags.map((tag) => [tag, firstDayOfWeek(tag)]),
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run week:update with the checkout to regenerate it.`);
console.log(`${tags.length} tags of the supported form, answered by upstream's firstDayOfWeek`);
