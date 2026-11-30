import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('spans-stack-corpus.mjs');
const { pins, src, done } = upstreamTree('spans-stack', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
const { stackSpans } = await import(src('foundation/direct-manipulation/spans.ts'));
done();

const { pick, chance, int } = seeded(20261130);
const TRACKS = ['mon', 'tue', 'wed'];
const LENGTHS = [15, 30, 30, 60, 60, 90, 120, 240];

function randomSpans() {
  const dense = chance(0.15);
  const count = dense ? int(30, 90) : int(0, 40);
  const tracks = TRACKS.slice(0, dense ? 1 : int(1, 3));
  const spans = [];
  for (let i = 0; i < count; i += 1) {
    if (spans.length && chance(0.1)) {
      const o = pick(spans);
      spans.push({ id: `s${i}`, track: o.track, start: o.start, end: o.end });
      continue;
    }
    const start = int(0, 95) * 15 + (chance(0.05) ? 7.5 : 0);
    spans.push({ id: `s${i}`, track: pick(tracks), start, end: start + (chance(0.03) ? 0 : pick(LENGTHS)) });
  }
  return spans;
}

const cases = [];
while (cases.length < 500) {
  const spans = randomSpans();
  const lanes = stackSpans(spans);
  if ([...lanes.values()].some((l) => l.lanes > 12)) continue;
  cases.push([spans.map((s) => `${s.id}:${s.track}:${s.start}:${s.end}`).join(','), spans.map((s) => `${s.id}:${lanes.get(s.id).lane}/${lanes.get(s.id).lanes}`).join(',')]);
}

writeCorpus(mode, 'test/spans/spans-stack-corpus.json', { upstream: pins.upstream, columns: ['spans: id:track:start:end, in the order given', 'id:lane/lanes for each span, in the same order, from upstream\'s stackSpans'], cases }, 'spans-stack:update');
console.log(`${cases.length} stacks, answered by upstream's stackSpans`);
