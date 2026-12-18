import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('spatial-corpus.mjs');
const { pins, src, done } = upstreamTree('spatial', checkout);
const { nearestInDirection, spatialMove } = await import(src('foundation/focus/spatial.ts'));
done();

const { pick, chance, int, random } = seeded(20261129);
const coordinate = () => (chance(0.7) ? int(-300, 600) : Math.round((random() * 900 - 300) * 100) / 100);
const box = () => {
  const left = coordinate();
  const top = coordinate();
  const size = chance(0.5) ? 50 : int(0, 200);
  return { left, top, right: left + (chance(0.8) ? size : int(0, 300)), bottom: top + size };
};
const rectText = (r) => [r.left, r.top, r.right, r.bottom].join(' ');
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const nearest = [];
while (nearest.length < 500) {
  const from = box();
  const candidates = Array.from({ length: int(0, 9) }, (_, k) => ({ key: `k${k}`, rect: chance(0.08) ? { ...from } : box() }));
  if (chance(0.1) && candidates.length > 1) candidates[1].rect = { ...candidates[0].rect };
  const [dx, dy] = pick(DIRECTIONS);
  nearest.push([rectText(from), candidates.map((c) => `${c.key}=${rectText(c.rect)}`).join(','), String(dx), String(dy), nearestInDirection(from, candidates, [dx, dy]) ?? '-']);
}
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'a', 'PageDown'];
const moves = [];
while (moves.length < 300) {
  const items = Array.from({ length: int(1, 8) }, (_, k) => ({ key: `c${k}`, rect: box() }));
  const from = pick(items).key;
  const key = pick(KEYS);
  const modified = chance(0.12);
  const event = { key, altKey: modified && chance(0.4), ctrlKey: modified && chance(0.5), metaKey: modified };
  const els = new Map(items.map((item) => [item.key, { rect: item.rect }]));
  const move = spatialMove({ rect: (el) => el.rect });
  const list = items.map((item) => ({ key: item.key, props: {}, el: els.get(item.key) }));
  const answer = move(event, { from: list.find((item) => item.key === from), items: list, rtl: false });
  moves.push([items.map((c) => `${c.key}=${rectText(c.rect)}`).join(','), from, key, event.altKey || event.ctrlKey || event.metaKey ? '1' : '0', answer ?? '-']);
}
writeCorpus(mode, 'test/spatial/spatial-corpus.json', { upstream: pins.upstream, nearestColumns: ['from', 'candidates', 'dx', 'dy', 'key'], nearest, moveColumns: ['items', 'from', 'key', 'modified', 'to'], moves }, 'spatial:update');
console.log(`${nearest.length} searches and ${moves.length} key presses, answered by upstream's nearestInDirection and spatialMove`);
