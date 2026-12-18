import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('preferences-corpus.mjs');
const { pins, src, done } = upstreamTree('preferences', checkout);
const { colorSchemeOf } = await import(src('foundation/preferences/color-scheme.ts'));
const { pointerKindOf } = await import(src('foundation/preferences/pointer-kind.ts'));
done();

const { pick, chance, int } = seeded(20261131);
const WORDS = ['light', 'dark', 'no-preference', 'Light', 'DARK', 'lite', 'darker', '?0', '?1', '?2', '?', '0', '1', 'true', 'false', ''];
const SPACE = [' ', '  ', '\t', '\n', '\u00a0', '\ufeff', '\u2028', '\u3000'];
const QUOTES = ['"', "'", '“'];

const rows = new Map();
const add = (hint) => {
  if (rows.has(hint)) return;
  const pointer = pointerKindOf(hint);
  rows.set(hint, [colorSchemeOf(hint), pointer.pointer ?? '', pointer.hover ?? '']);
};
for (const hint of ['"dark"', 'light', ' "dark" ', '"no-preference"', '', '?1', '?0', ' ?1 ', '"?1"', '""', '"', '"dark', 'dark"', '"da"rk"', '"\n"']) add(hint);
for (const word of WORDS) {
  add(word);
  add(`"${word}"`);
}
while (rows.size < 300) {
  let hint = chance(0.6) ? pick(['light', 'dark', '?0', '?1']) : pick(WORDS);
  if (chance(0.5)) {
    const quote = chance(0.8) ? '"' : pick(QUOTES);
    hint = chance(0.85) ? `${quote}${hint}${quote}` : chance(0.5) ? `${quote}${hint}` : `${hint}${quote}`;
  }
  if (chance(0.08)) hint = `${hint.slice(0, int(0, hint.length))}${pick(SPACE)}${hint.slice(int(0, hint.length))}`;
  for (let k = int(0, 2); k > 0; k -= 1) hint = chance(0.5) ? `${pick(SPACE)}${hint}` : `${hint}${pick(SPACE)}`;
  add(hint);
}

writeCorpus(mode, 'test/preferences/preferences-corpus.json', { upstream: pins.upstream, columns: ['hint', 'colorSchemeOf', 'pointer', 'hover'], cases: [...rows].map(([hint, answer]) => [hint, ...answer]) }, 'preferences:update');
console.log(`${rows.size} request hints, answered by upstream's colorSchemeOf and pointerKindOf`);
