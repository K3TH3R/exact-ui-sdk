import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('undo-corpus.mjs');
const { pins, src, done } = upstreamTree('undo', checkout);
const { createUndoStack } = await import(src('foundation/kernel/undo-stack.ts'));
done();

const { pick, chance, int } = seeded(20261201);
const PIECES = ['a', 'b', 'c', 'teh', ' ', 'é', '山', '😀', 'A'];
const GROUPS = ['', 'insert', 'insert', 'delete', 'typing'];
const LIMITS = [0, 1, 2, 3, 5, 100];
const DELAYS = [0, 1, 100, 500, 500, 800];
const word = () => Array.from({ length: int(0, 4) }, () => pick(PIECES)).join('');
const answer = (value) => (value === undefined ? '-' : `=${value}`);

function run(initial, steps) {
  let options = {};
  const stack = createUndoStack(initial, () => options);
  const out = [];
  for (const step of steps) {
    const [kind, ...rest] = step.split('.');
    let said = '';
    if (kind === 'r') {
      const [group, time, limit, delay] = rest;
      options = { limit: Number(limit), groupDelay: Number(delay) };
      stack.record(rest.slice(4).join('.'), group === '' ? { time: Number(time) } : { group, time: Number(time) });
    } else if (kind === 's') stack.seal();
    else if (kind === 'u') said = answer(stack.undo());
    else if (kind === 'd') said = answer(stack.redo());
    else if (kind === 'm') stack.map((state) => state.replaceAll('a', 'A'));
    else if (kind === 'x') stack.reset(rest.join('.'));
    out.push(`${stack.canUndo() ? 1 : 0}${stack.canRedo() ? 1 : 0}${said}`);
  }
  const back = [];
  for (let state = stack.undo(); state !== undefined; state = stack.undo()) back.push(state);
  const forth = [];
  for (let state = stack.redo(); state !== undefined; state = stack.redo()) forth.push(state);
  return [out.join('~'), back.map((state) => `=${state}`).join(''), forth.map((state) => `=${state}`).join('')];
}

const cases = [];
const seen = new Set();
const add = (initial, steps) => {
  const key = `${initial}\u001f${steps.join('~')}`;
  if (seen.has(key)) return;
  seen.add(key);
  cases.push([initial, steps.join('~'), ...run(initial, steps)]);
};

add('', ['r.insert.0.100.500.a', 'r.insert.100.100.500.ab', 'r.insert.200.100.500.abc', 'u']);
add('', ['r.insert.0.100.500.a', 'r.insert.700.100.500.ab', 'u']);
add('', ['r.insert.0.100.500.ab', 'r.delete.10.100.500.a', 'r..20.100.500.a@x', 'r.insert.30.100.500.a@xy', 'u', 'u', 'u']);
add('', ['r.insert.0.100.500.a', 's', 'r.insert.10.100.500.ab', 'u']);
add('', ['r..0.100.500.a', 'r..0.100.500.b', 'u', 'd', 'u', 'r..0.100.500.c']);
add('0', ['r..0.1.500.1', 'r..0.1.500.2', 'u']);
add('0', ['r..0.2.500.1', 'r..0.2.500.2', 'r..0.2.500.3', 'r..0.2.500.4', 'r..0.2.500.5', 'u', 'u', 'u']);
add('a', ['r..0.100.500.b', 'm', 'u']);
add('', ['r.typing.0.10.800.t', 'r.typing.300.10.800.te', 'r.typing.600.10.800.teh', 'm', 'u', 'x.', 'u']);

while (cases.length < 400) {
  const initial = chance(0.7) ? '' : word();
  const steps = [];
  let time = int(0, 50);
  let options = [pick(LIMITS), pick(DELAYS)];
  for (let n = int(2, 10); n > 0; n -= 1) {
    const roll = int(0, 99);
    if (roll < 55) {
      if (chance(0.15)) options = [pick(LIMITS), pick(DELAYS)];
      time += chance(0.1) ? 0 : chance(0.6) ? int(1, 300) : int(300, 1200);
      steps.push(`r.${pick(GROUPS)}.${time}.${options[0]}.${options[1]}.${word()}`);
    } else if (roll < 63) steps.push('s');
    else if (roll < 80) steps.push('u');
    else if (roll < 92) steps.push('d');
    else if (roll < 96) steps.push('m');
    else steps.push(`x.${word()}`);
  }
  add(initial, steps);
}

writeCorpus(mode, 'test/undo/undo-corpus.json', { upstream: pins.upstream, columns: ['initial', 'steps', 'canUndo canRedo =returned after each step', 'states undo walks back to', 'states redo walks forward to'], cases }, 'undo:update');
console.log(`${cases.length} undo sequences, answered by upstream's createUndoStack`);
