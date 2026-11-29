import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('locale-corpus.mjs');
const { pins, src, done } = upstreamTree('locale', checkout);
const { toLocale } = await import(src('foundation/text/locale.ts'));
done();

const canonical = (tag) => { try { return Intl.getCanonicalLocales(tag)[0]; } catch { return undefined; } };
const keeps = (tag, written) => canonical(tag) === written;
const LANGUAGES = ['en', 'de', 'fr', 'es', 'pt', 'it', 'nl', 'sv', 'nb', 'da', 'fi', 'pl', 'cs', 'ru', 'uk', 'tr', 'el', 'he', 'ar', 'fa', 'hi', 'bn', 'th', 'vi', 'id', 'ms', 'zh', 'ja', 'ko', 'sr', 'hr', 'ca', 'eu', 'gl', 'haw', 'fil', 'yue', 'ast', 'und', 'abcde', 'qaa'].filter((l) => keeps(l, l));
const SCRIPTS = ['Latn', 'Cyrl', 'Hans', 'Hant', 'Arab', 'Deva', 'Grek', 'Jpan', 'Kore'].filter((s) => keeps(`und-${s}`, `und-${s}`));
const REGIONS = ['US', 'GB', 'DE', 'AT', 'CH', 'FR', 'CA', 'BR', 'PT', 'ES', 'MX', 'SE', 'NO', 'TW', 'HK', 'CN', 'JP', 'KR', 'IN', 'AU', 'RS', '419', '001', '150', '029'].filter((r) => keeps(`und-${r}`, `und-${r}`));
const VARIANTS = ['1901', '1996', 'valencia', 'fonipa', 'pinyin', 'scotland', 'oxendict', '1606nict'].filter((v) => keeps(`und-${v}`, `und-${v}`));
const MALFORMED = ['', '??', 'not a locale!', 'e', 'abcd', 'root', 'en-', '-en', 'en--US', 'en-12', 'en-US-1ab', 'de-1996-1996', 'toolonglang', 'en US', 'en-US-', '123', 'zh-yue', 'en-Latn-Latn', 'en-US-GB', 'x-private', 'en-u-ca-gregory', 'en-x-foo', 'i-klingon', '_', '.', '@', 'en_', 'K'];
const { pick, chance, int } = seeded(20261129);
const recase = (text) => [...text].map((c) => (chance(0.3) ? (chance(0.5) ? c.toUpperCase() : c.toLowerCase()) : c)).join('');

const rows = new Map();
const add = (tag) => {
  if (rows.has(tag)) return;
  const answer = toLocale(tag) ?? '';
  rows.set(tag, answer);
};
for (const tag of ['en-US', 'de', 'EN-us', 'en_US', 'en-US@posix', 'de_DE.UTF-8@euro', 'fr_FR', 'not a locale!', '']) add(tag);
for (const tag of MALFORMED) add(tag);
while (rows.size < 600) {
  const parts = [pick(LANGUAGES)];
  if (chance(0.3)) parts.push(pick(SCRIPTS));
  if (chance(0.7)) parts.push(pick(REGIONS));
  const variants = [];
  for (let k = int(0, chance(0.85) ? 0 : 2); k > 0; k -= 1) variants.push(pick(VARIANTS));
  parts.push(...variants);
  let tag = recase(parts.join(chance(0.4) ? '_' : '-'));
  if (chance(0.15)) tag += pick(['.UTF-8', '.utf8', '.ISO-8859-1', '@euro', '@posix', '.UTF-8@euro']);
  if (chance(0.05)) tag = tag.slice(0, int(0, tag.length));
  add(tag);
}
const cases = [...rows].map(([tag, answer]) => [tag, answer]);
const singleton = (tag) => tag.split(/[.@]/)[0].split(/[-_]/).slice(1).some((part) => part.length === 1);
const kept = cases.filter(([tag, answer]) => answer === '' || !singleton(tag));

writeCorpus(mode, 'test/locale/locale-corpus.json', { upstream: pins.upstream, columns: ['tag', 'locale'], cases: kept }, 'locale:update');
console.log(`${kept.length} language tags, answered by upstream's toLocale`);
