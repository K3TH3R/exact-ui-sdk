import { corpusArgs, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('input-hints-corpus.mjs');
const { pins, src, done } = upstreamTree('input-hints', checkout);
const { inputHints } = await import(src('foundation/forms/input-hints.ts'));
done();

const KINDS = ['search', 'email', 'tel', 'url', 'one-time-code', 'numeric', 'decimal', 'name', 'username', 'current-password', 'new-password', 'postal-code', 'message'];
const ENTERS = ['', 'enter', 'done', 'go', 'next', 'previous', 'search', 'send'];
const FIELDS = ['inputMode', 'enterKeyHint', 'autoComplete', 'autoCapitalize', 'autoCorrect', 'spellCheck'];
const cases = KINDS.flatMap((kind) => ENTERS.map((enter) => {
  const hints = inputHints(kind, enter ? { enter } : {});
  return [kind, enter, ...FIELDS.map((field) => hints[field] ?? '')];
}));
writeCorpus(mode, 'test/input-hints/input-hints-corpus.json', { upstream: pins.upstream, columns: ['kind', 'enter', ...FIELDS], cases }, 'input-hints:update');
console.log(`${cases.length} kinds and Return keys, answered by upstream's inputHints`);
