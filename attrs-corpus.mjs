import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('attrs-corpus.mjs');
const { pins, src, done } = upstreamTree('attrs', checkout);
const { checkedAttrs, idPart, openAttrs } = await import(src('foundation/kernel/attrs.ts'));
done();

const { pick, chance, int } = seeded(20261202);
const changed = [];
for (let code = 0; code <= 0xffff; code += 1) {
  if (code >= 0xd800 && code <= 0xdfff) continue;
  const char = String.fromCharCode(code);
  if (idPart(char) !== char) changed.push(char);
}
const PIECES = ['a', 'b', 'Z', '0', '-', '_', '.', ':', '/', '#', '&', '+', '=', '?', '"', "'", '<', '%', '%20', '%25', 'é', '山', '😀', '​', '\u0085', '᠎', ...changed];
const word = () => Array.from({ length: int(0, 6) }, () => pick(PIECES)).join('');

const rows = new Map();
const add = (value) => {
  if (!rows.has(value)) rows.set(value, idPart(value));
};
for (const value of ['two words', '100%', 'plain', '', ' ', '%', '%%', '%20', 'a%20b', 'a b', 'grid / list', 'tab\there', 'line\nbreak']) add(value);
for (const char of changed) add(`x${char}y`);
add(changed.join(''));
while (rows.size < 600) add(chance(0.1) ? pick(changed) : word());

const flags = (attrs) => Object.entries(attrs).filter(([, value]) => value !== undefined).map(([name, value]) => `${name}=${value}`).join(' ');
const states = {
  open: [true, false].map((open) => [open ? '1' : '0', flags(openAttrs(open))]),
  checked: [true, false, 'indeterminate'].map((checked) => [String(checked), flags(checkedAttrs(checked))]),
};

writeCorpus(mode, 'test/attrs/attrs-corpus.json', { upstream: pins.upstream, changed: changed.map((char) => char.charCodeAt(0).toString(16)), columns: ['value', 'idPart'], cases: [...rows], states }, 'attrs:update');
console.log(`${rows.size} values answered by upstream's idPart, ${changed.length} characters it encodes, and openAttrs and checkedAttrs for every state`);
