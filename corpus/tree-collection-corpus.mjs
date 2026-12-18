import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('tree-collection-corpus.mjs');
const { pins, src, done } = upstreamTree('tree-collection', checkout);
const { createTreeCollection, treeDataNodes, treeFromPaths } = await import(src('foundation/lists/tree-collection.ts'));
done();

const { pick, chance, int, random } = seeded(20261211);
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
const shuffled = (items) => items.map((item) => [random(), item]).sort((x, y) => x[0] - y[0]).map(([, item]) => item);
const pos = (p) => `${p.index}/${p.size}`;

function describe(tree, keys, expandedSets) {
  const each = keys.map((key) => [key, tree.has(key) ? 1 : 0, tree.parent(key) ?? '-', tree.level(key), pos(tree.position(key)), tree.isBranch(key) ? 1 : 0, tree.children(key).join(','), tree.ancestors(key).join(','), tree.descendants(key).join(',')].join(':'));
  return [String(tree.size), tree.keys().join(','), tree.children(null).join(','), each.join(' '), expandedSets.map((e) => tree.visible(e).join(',')).join(' ')];
}

const cases = [];
while (cases.length < 400) {
  const count = int(1, 12);
  const keys = shuffled(KEYS).slice(0, count);
  const parentOf = new Map();
  const placed = [];
  for (const key of keys) {
    const parent = placed.length && chance(0.7) ? pick(placed) : null;
    parentOf.set(key, parent);
    placed.push(key);
  }
  let nodes = keys.map((key) => ({ key, parent: chance(0.06) ? 'zz' : parentOf.get(key), branch: chance(0.15) }));
  if (chance(0.5)) nodes = shuffled(nodes);
  for (let n = chance(0.2) ? int(1, 2) : 0; n > 0; n -= 1) {
    const copy = pick(nodes);
    nodes.push({ key: copy.key, parent: pick([null, pick(keys)]), branch: chance(0.5) });
  }
  const asked = [...new Set([...keys, 'zz', 'q'])];
  const expandedSets = Array.from({ length: 3 }, () => keys.filter(() => chance(0.5)));
  const nodesText = nodes.map((n) => `${n.key}>${n.parent ?? '-'}>${n.branch ? 1 : 0}`).join(' ');
  cases.push([nodesText, asked.join(','), expandedSets.map((e) => e.join(',')).join(' '), ...describe(createTreeCollection(nodes), asked, expandedSets)]);
}

const outlineOf = (items, level = 1, into = []) => {
  for (const item of items) {
    into.push({ value: item.value, label: item.label, level, branch: item.children !== undefined });
    if (item.children) outlineOf(item.children, level + 1, into);
  }
  return into;
};
const outlineText = (rows) => rows.map((r) => `${r.value}>${r.label}>${r.level}>${r.branch ? 1 : 0}`).join(' ');

const dataCases = [];
let serial = 0;
const nested = (depth) => Array.from({ length: int(depth === 0 ? 1 : 0, 4) }, () => {
  serial += 1;
  const item = { value: `v${serial}`, label: `L${serial}` };
  if (depth < 3 && chance(0.45)) item.children = nested(depth + 1);
  return item;
});
while (dataCases.length < 200) {
  serial = 0;
  const items = nested(0);
  const nodes = treeDataNodes(items).map((n) => `${n.key}>${n.parent ?? '-'}>${n.branch ? 1 : 0}`).join(' ');
  dataCases.push([outlineText(outlineOf(items)), nodes]);
}

const SEGMENTS = ['src', 'lib', 'docs', 'a.ts', 'b.ts', 'README.md', 'x', 'util.ts'];
const pathCases = [];
const seen = new Set();
const addPaths = (paths) => {
  const key = paths.join('\n');
  if (seen.has(key)) return;
  const items = treeFromPaths(paths);
  const flat = outlineOf(items);
  const values = flat.map((r) => r.value);
  if (new Set(values).size !== values.length) return;
  seen.add(key);
  pathCases.push([paths.join('\u001d'), outlineText(flat)]);
};
addPaths(['README.md', 'src/index.ts', 'src/lib/util.ts', 'docs/', 'src/app.ts']);
addPaths(['a.ts', 'a.ts']);
addPaths(['src/index.ts', 'src/lib/util.ts', 'README.md', 'assets/']);
addPaths(['']);
while (pathCases.length < 300) {
  const paths = Array.from({ length: int(1, 8) }, () => {
    const depth = int(1, 4);
    const segs = Array.from({ length: depth }, (_, k) => (k < depth - 1 ? pick(SEGMENTS.slice(0, 3).concat(['x'])) : pick(SEGMENTS)));
    return segs.join('/') + (chance(0.15) ? '/' : '');
  });
  if (chance(0.15)) paths.push(pick(paths));
  addPaths(paths);
}

writeCorpus(mode, 'test/tree-collection/tree-collection-corpus.json', {
  upstream: pins.upstream,
  columns: ['nodes key>parent>branch', 'keys asked', 'expanded lists', 'size', 'keys', 'top level', 'key:has:parent:level:position:branch:children:ancestors:descendants', 'visible for each expanded list'],
  cases,
  dataColumns: ['outline value>label>level>branch of the nested data', 'treeDataNodes key>parent>branch'],
  dataCases,
  pathColumns: ['paths', 'treeFromPaths as an outline value>label>level>branch'],
  pathCases,
}, 'tree-collection:update');
console.log(`${cases.length} collections, ${dataCases.length} nested data and ${pathCases.length} path lists, answered by upstream's createTreeCollection, treeDataNodes and treeFromPaths`);
