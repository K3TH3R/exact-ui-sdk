import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('async-options-corpus.mjs');
const { pins, src, done } = upstreamTree('async-options', checkout);
const { createAsyncOptions } = await import(src('foundation/lists/async-options.ts'));
done();

const realTimeout = globalThis.setTimeout;
const realClear = globalThis.clearTimeout;
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function run(query, minLength, immediate, steps) {
  const timers = new Map();
  let nextTimer = 1;
  globalThis.setTimeout = (callback) => { const id = nextTimer++; timers.set(id, callback); return id; };
  globalThis.clearTimeout = (id) => { timers.delete(id); };
  const calls = [];
  const options = createAsyncOptions((text, { page }) => new Promise((resolve, reject) => { calls.push({ text, page, resolve, reject }); }), { debounce: 200, query, immediate, minLength });
  await settle();
  const out = [];
  for (const step of steps) {
    const [kind, ...rest] = step.split('.');
    if (kind === 'q') options.setQuery(rest.join('.'));
    else if (kind === 't') for (const [id, callback] of [...timers]) { timers.delete(id); callback(); }
    else if (kind === 'a') calls[Number(rest[0])]?.resolve(rest[1] === '' ? [] : rest[1].split(','));
    else if (kind === 'p') calls[Number(rest[0])]?.resolve({ items: rest[2] === '' ? [] : rest[2].split(','), hasMore: rest[1] === '1' });
    else if (kind === 'n') calls[Number(rest[0])]?.resolve(null);
    else if (kind === 'f') calls[Number(rest[0])]?.reject(new Error(rest.slice(1).join('.')));
    else if (kind === 'r') options.reload();
    else if (kind === 'm') options.loadMore();
    else if (kind === 'c') options.cancel();
    await settle();
    const state = options.getState();
    out.push([state.query, state.items.join(','), state.status, state.error?.message ?? '', state.hasMore ? 1 : 0, calls.length].join('|'));
  }
  globalThis.setTimeout = realTimeout;
  globalThis.clearTimeout = realClear;
  return [out.join('~'), calls.map((call) => `${call.text}@${call.page}`).join('~')];
}

const { pick, chance, int } = seeded(20261202);
const PIECES = ['a', 'b', 'p', 'pa', 'par', ' ', '  ', 'é', '山', 'x.y', 'Q'];
const word = () => Array.from({ length: int(0, 3) }, () => pick(PIECES)).join('');
const itemsFor = (call, page) => Array.from({ length: int(0, 3) }, (_, i) => `${call}-${page}-${i}`).join(',');

const cases = [];
const seen = new Set();
const add = async (query, minLength, immediate, steps) => {
  const key = `${query}\u001f${minLength}\u001f${immediate}\u001f${steps.join('~')}`;
  if (seen.has(key)) return;
  seen.add(key);
  cases.push([query, String(minLength), immediate ? '1' : '0', steps.join('~'), ...(await run(query, minLength, immediate, steps))]);
};

await add('', 0, false, ['q.a', 't', 'q.ab', 'q.abc', 't', 'a.1.abc-result', 'a.0.a-result']);
await add('', 0, false, ['q.b', 't', 'a.0.b', 'q.ba', 'c']);
await add('', 0, false, ['q.x', 't', 'p.0.1.x-0', 'm', 'p.1.0.x-1', 'q.y', 't', 'f.2.offline']);
await add('', 0, false, ['q.pa', 't', 'n.0']);
await add('', 3, false, ['q.pa', 'q.par', 't', 'a.0.par-result', 'q.pa ', 't']);
await add('', 2, false, ['q.pa', 't', 'q.p']);
await add('', 1, true, ['r']);
await add('', 0, true, ['a.0.first', 'q.a', 'q.a', 't', 'q.a', 'a.1.a']);
await add('z', 0, true, ['q.z', 'p.0.1.z', 'm', 'm', 'p.1.1.z2', 'r', 'f.2.down', 'm', 'r', 'p.3.0.z']);

while (cases.length < 400) {
  const query = chance(0.7) ? '' : word();
  const minLength = pick([0, 0, 0, 1, 2, 3]);
  const immediate = chance(0.2);
  const paging = cases.length % 2 === 1;
  const steps = [];
  let calls = 0;
  const open = new Set();
  const probe = async () => {
    const [, asked] = await run(query, minLength, immediate, steps);
    const count = asked === '' ? 0 : asked.split('~').length;
    for (let k = calls; k < count; k += 1) open.add(k);
    calls = count;
  };
  await probe();
  for (let n = int(paging ? 6 : 3, 12); n > 0; n -= 1) {
    const roll = int(0, 99);
    const last = steps.length ? steps[steps.length - 1].split('.')[0] : '';
    const newest = calls - 1;
    if (paging && last === 'p' && chance(0.7)) steps.push('m');
    else if (paging && last === 'f' && chance(0.85)) steps.push('r');
    else if (paging && open.has(newest) && chance(last === 'm' || last === 'r' ? 0.8 : last === 't' ? 0.5 : 0)) {
      open.delete(newest);
      steps.push(chance(0.3) ? `f.${newest}.${pick(['offline', 'timeout', 'x.y'])}` : `p.${newest}.${chance(0.8) ? 1 : 0}.${itemsFor(newest, int(0, 2))}`);
    } else if (roll < 28) steps.push(`q.${word()}`);
    else if (roll < 44) steps.push('t');
    else if (roll < 72 && open.size) {
      const k = pick([...open]);
      open.delete(k);
      const form = int(0, 9);
      const page = int(0, 2);
      if (form < 4) steps.push(`a.${k}.${itemsFor(k, page)}`);
      else if (form < 7) steps.push(`p.${k}.${chance(0.6) ? 1 : 0}.${itemsFor(k, page)}`);
      else if (form < 8) steps.push(`n.${k}`);
      else steps.push(`f.${k}.${pick(['offline', 'timeout', 'x.y'])}`);
    } else if (roll < 82) steps.push('m');
    else if (roll < 91) steps.push('r');
    else steps.push('c');
    await probe();
  }
  await add(query, minLength, immediate, steps);
}

writeCorpus(mode, 'test/async-options/async-options-corpus.json', { upstream: pins.upstream, columns: ['query', 'minLength', 'immediate', 'steps', 'query|items|status|error|hasMore|calls after each step', 'loads asked, text@page'], cases }, 'async-options:update');
console.log(`${cases.length} async options sequences, answered by upstream's createAsyncOptions`);
