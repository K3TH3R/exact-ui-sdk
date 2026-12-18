import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node carousel-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/carousel/carousel-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'carousel-corpus-'));
execFileSync('sh', ['-c', 'git -C "$1" archive "$2" packages/core | tar -x -C "$3"', 'archive', checkout, pins.upstream, tree]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!context.parentURL?.startsWith('file:') || !specifier.startsWith('.')) throw error;
      const base = fileURLToPath(new URL(specifier, context.parentURL));
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) {
        if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.ts')) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false } }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});

const core = join(tree, 'packages/core/src');
const L = await import(pathToFileURL(join(core, 'components/carousel/carousel-layout.ts')).href);
const { createAutoplay } = await import(pathToFileURL(join(core, 'components/carousel/carousel-autoplay.ts')).href);
const { next, initialState } = await import(pathToFileURL(join(core, 'foundation/motion/machine.ts')).href);
const { sheetPhysics } = await import(pathToFileURL(join(core, 'foundation/motion/physics.ts')).href);
const { projectDistance } = await import(pathToFileURL(join(core, 'foundation/motion/projection.ts')).href);
const { stepFor, radioStep, moveIndex } = await import(pathToFileURL(join(core, 'foundation/focus/collection.ts')).href);
const { clamp } = await import(pathToFileURL(join(core, 'foundation/number/steps.ts')).href);

const generator = (start) => { let state = start >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const random = generator(20261127);
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const list = (xs) => xs.join(',');
const flag = (b) => (b ? '1' : '0');

const rows = [];
const seen = new Set();
const add = (line, answer) => {
  if (seen.has(line)) return false;
  seen.add(line);
  rows.push([line, answer]);
  return true;
};

const size = () => pick([whole(40, 320), whole(40, 320), whole(20, 600) + pick([0.5, 0.25, 0.75]), Math.round(random() * 40000) / 100 + 20]);
const geometry = () => {
  const count = whole(1, 12);
  const uniform = chance(0.5);
  const one = size();
  const sizes = Array.from({ length: count }, () => (uniform ? one : size()));
  const gap = pick([0, 0, 8, 10, 16, whole(0, 24), 12.5]);
  const lead = pick([0, 0, 0, whole(1, 30)]);
  const starts = [];
  let at = lead;
  for (const s of sizes) { starts.push(at); at += s + gap; }
  const viewport = pick([300, 300, 250, 320, 480, whole(100, 900), one, one * 2.5]);
  return { sizes, gap, starts, viewport };
};
const perPages = [1, 1, 1, 2, 3, 0, 0, 1.5, 4];
const aligns = ['start', 'start', 'center', 'end'];
const pageText = (pages, count) => {
  const pageOf = Array(count).fill(-1);
  pages.forEach((page, p) => page.slides.forEach((i) => { pageOf[i] = p; }));
  const snaps = Array(count).fill(-1);
  for (const page of pages) snaps[page.leader] = page.margin;
  return `${list(pageOf)}|${list(pages.map((page) => page.position))}|${list(snaps)}`;
};

let pagesCount = 0;
while (pagesCount < 1400) {
  const { sizes, starts, viewport } = geometry();
  const pad = pick([0, 0, 0, whole(1, 30)]);
  const padEnd = pick([0, pad, whole(0, 30)]);
  const snap = viewport - pad - padEnd;
  const last = starts.length - 1;
  const maxScroll = Math.max(0, starts[last] + sizes[last] - viewport);
  const align = pick(aligns);
  const perPage = pick(perPages);
  const pages = L.carouselPages({ slides: starts.map((start, i) => ({ start, size: sizes[i] })), snapport: snap, paddingStart: pad, maxScroll }, { align, slidesPerPage: perPage === 0 ? 'auto' : perPage });
  if (add(`pages;${list(starts)};${list(sizes)};${snap};${pad};${maxScroll};${align};${perPage}`, pageText(pages, starts.length))) pagesCount += 1;
}
for (const [starts, sizes, snap, perPage] of [[[0, 110, 220, 330, 440, 550, 660], Array(7).fill(100), 320, 0], [[0, 500], [500, 100], 320, 0]]) {
  add(`groups;${list(starts)};${list(sizes)};${snap};${perPage}`, list(L.groupSlides(starts.map((start, i) => ({ start, size: sizes[i] })), snap, perPage === 0 ? 'auto' : perPage).flatMap((g, k) => g.map(() => k))));
}
let groupsCount = 0;
while (groupsCount < 300) {
  const { sizes, starts, viewport } = geometry();
  const perPage = pick([0, 0, 0, 1, 2, 3]);
  const groups = L.groupSlides(starts.map((start, i) => ({ start, size: sizes[i] })), viewport, perPage === 0 ? 'auto' : perPage);
  if (add(`groups;${list(starts)};${list(sizes)};${viewport};${perPage}`, list(groups.flatMap((g, k) => g.map(() => k))))) groupsCount += 1;
}

const trackOf = (sizes, gap, start) => ({ sizes, gap, start });
let trackCount = 0;
while (trackCount < 300) {
  const { sizes, gap } = geometry();
  const start = pick([0, 0, whole(1, 20)]);
  const first = whole(0, Math.max(0, sizes.length - 1));
  const placed = L.placeSlides(trackOf(sizes, gap, start), first).map((box) => box.start);
  const broken = chance(0.25) ? placed.map((x, i) => (i === sizes.length - 1 ? x + pick([2, -3, 0.4]) : x)) : placed;
  const measuredFirst = chance(0.2) ? whole(0, Math.max(0, sizes.length - 1)) : first;
  const track = L.measureTrack(broken.map((s, i) => ({ start: s, size: sizes[i] })), measuredFirst);
  if (add(`track;${list(broken)};${list(sizes)};${measuredFirst}`, track ? `${track.gap},${track.start}` : 'null')) trackCount += 1;
}
let placeCount = 0;
while (placeCount < 150) {
  const { sizes, gap } = geometry();
  const start = pick([0, whole(1, 20)]);
  const first = whole(0, sizes.length - 1);
  if (add(`place;${list(sizes)};${gap};${start};${first}`, list(L.placeSlides(trackOf(sizes, gap, start), first).map((box) => box.start)))) placeCount += 1;
}

const loopView = () => {
  const { sizes, gap, viewport } = geometry();
  const count = Math.max(2, sizes.length);
  const s = sizes.length >= 2 ? sizes : [sizes[0], sizes[0]];
  const start = pick([0, 0, whole(1, 12)]);
  const total = s.reduce((a, b) => a + b, 0) + gap * (count - 1) + start;
  const maxScroll = Math.max(0, total - viewport);
  return { sizes: s, gap, start, view: { snapport: viewport, paddingStart: 0, maxScroll: pick([maxScroll, maxScroll, Math.max(0, maxScroll - whole(0, 200))]), align: pick(aligns), slidesPerPage: pick(perPages) } };
};
let loopCount = 0;
while (loopCount < 500) {
  const { sizes, gap, start, view } = loopView();
  const first = whole(0, sizes.length - 1);
  const track = trackOf(sizes, gap, start);
  const per = view.slidesPerPage === 0 ? 'auto' : view.slidesPerPage;
  const v = { ...view, slidesPerPage: per };
  const groups = L.groupSlides(L.placeSlides(track, 0), v.snapport, per);
  const leaders = groups.map((g) => g[0]);
  const lead = chance(0.7) ? pick(leaders) : first;
  const pages = L.loopPages(track, v, lead);
  if (add(`loop;${list(sizes)};${gap};${start};${v.snapport};0;${v.maxScroll};${v.align};${view.slidesPerPage};${lead}`, `${flag(L.canLoop(track, v))}|${pageText(pages, sizes.length)}`)) loopCount += 1;
}
let turnCount = 0;
while (turnCount < 900) {
  const { sizes, gap, start, view } = loopView();
  const track = trackOf(sizes, gap, start);
  const per = view.slidesPerPage === 0 ? 'auto' : view.slidesPerPage;
  const v = { ...view, slidesPerPage: per };
  const groups = L.groupSlides(L.placeSlides(track, 0), v.snapport, per);
  const leaders = groups.map((g) => g[0]);
  const first = chance(0.8) ? pick(leaders) : whole(0, sizes.length - 1);
  const pages = L.loopPages(track, v, first);
  const position = pick([clamp(pick(pages).position, 0, v.maxScroll), clamp(pick(pages).position, 0, v.maxScroll), Math.round(random() * v.maxScroll * 100) / 100, 0, v.maxScroll]);
  const toPage = chance(0.6) ? whole(0, groups.length - 1) : -1;
  const heading = pick([1, -1]);
  const lazy = toPage >= 0 && chance(0.8);
  const turn = L.loopRotation(track, v, { position, first }, toPage >= 0 ? { page: toPage, heading } : undefined, { lazy });
  if (add(`turn;${list(sizes)};${gap};${start};${v.snapport};0;${v.maxScroll};${v.align};${view.slidesPerPage};${position};${first};${toPage};${toPage >= 0 ? heading : 0};${flag(lazy)}`, turn ? `${turn.first},${turn.delta}` : 'null')) turnCount += 1;
}

for (let n = 0; n < 200; n += 1) {
  const count = whole(0, 8);
  const positions = [];
  let at = 0;
  for (let k = 0; k < count; k += 1) { at += pick([0, 0.4, 100, 150, 300, whole(1, 400)]); positions.push(at); }
  const position = pick([whole(-50, at + 50), ...positions.map((p) => p + pick([-150, 150, 0.2, -0.2]))]);
  add(`nearest;${list(positions)};${position}`, String(L.nearestPage(positions.map((p) => ({ position: p })), position)));
}
for (let n = 0; n < 300; n += 1) {
  const slide = { start: whole(0, 1200), size: pick([whole(20, 400), whole(400, 1400), 300, 299.5]) };
  const viewport = pick([300, 250, whole(50, 900)]);
  const position = pick([slide.start - viewport / 2, slide.start + slide.size - viewport, whole(0, 1500), slide.start - viewport / 2 + pick([-0.6, -0.4, 0.4, 0.6]), slide.start]);
  add(`inview;${slide.start};${slide.size};${position};${viewport}`, flag(L.isSlideInView(slide, position, viewport)));
}
for (const count of [0, 1, 2, 3, 5]) for (let page = 1; page <= Math.max(1, count); page += 1) for (const by of [1, -1]) for (const loop of [false, true]) add(`step;${page};${by};${count};${flag(loop)}`, String(L.stepPage(page, by, count, loop)));

const physics = { ...sheetPhysics.ios, rubberBand: 0.55, rubberBandDimension: null };
let dragCount = 0;
while (dragCount < 900) {
  const viewport = pick([300, 250, 480, whole(100, 600)]);
  const pageCount = whole(1, 7);
  const step = pick([viewport, viewport / 2, whole(60, 400), 100, 300]);
  const raw = Array.from({ length: pageCount }, (_, k) => k * step);
  const maxScroll = pick([raw[raw.length - 1], raw[raw.length - 1], Math.max(0, raw[raw.length - 1] - whole(0, 100))]);
  const positions = [...new Set(raw.map((p) => clamp(p, 0, maxScroll)))].sort((a, b) => a - b);
  const skip = chance(0.3);
  const startIndex = whole(0, positions.length - 1);
  const start = chance(0.85) ? positions[startIndex] : Math.round(random() * maxScroll * 10) / 10;
  const config = { snapPoints: positions.map((extent, index) => ({ id: String(index), extent })), dimension: viewport, dismissible: false, expandOnScroll: false, physics: { ...physics, skipSnapPoints: skip } };
  let state = initialState(start, Math.max(0, L.nearestPage(positions.map((p) => ({ position: p })), start)));
  state = next(state, { type: 'down', time: 0, x: 0, y: 0, pointer: 'mouse' }, config).state;
  const moves = [];
  const log = [];
  let x = 0;
  let y = 0;
  const count = whole(1, 10);
  const sideways = chance(0.12);
  const bias = pick([-1, 1]) * pick([0, 1, 30, 80]);
  for (let k = 0; k < count; k += 1) {
    x += sideways ? whole(-12, 12) : whole(-2, 2);
    y += pick([whole(-60, 60) + bias, whole(-8, 8), whole(-200, 200), bias]);
    state = next(state, { type: 'move', time: 16 * (k + 1), x, y, scroll: null }, config).state;
    moves.push(`${x}:${y}`);
    log.push(state.phase === 'dragging' ? String(state.extent) : state.phase);
  }
  const velocity = pick([0, 0.2, -0.2, 0.49, -0.49, 0.51, -0.51, 1, -1, 2.5, -2.5, 4, -4, Math.round((random() * 8 - 4) * 100) / 100]);
  const up = next(state, { type: 'up', time: 16 * (count + 1), velocity }, config);
  const settled = up.state.phase === 'settling' ? String(up.state.targetIndex) : 'none';
  if (add(`drag;${list(positions)};${viewport};${start};${flag(skip)};${moves.join(',')};${velocity}`, `${log.join(',')}|${settled}`)) dragCount += 1;
}
let freeCount = 0;
while (freeCount < 200) {
  const positions = Array.from({ length: whole(1, 8) }, (_, k) => k * pick([100, 120, 300])).sort((a, b) => a - b);
  const maxScroll = positions[positions.length - 1] + pick([0, 0, 40]);
  const extent = Math.round(random() * maxScroll * 10) / 10;
  const fingerVelocity = Math.round((random() * 6 - 3) * 1000) / 1000;
  const to = clamp(extent + projectDistance(-fingerVelocity, 0.998), 0, maxScroll);
  const index = Math.max(0, L.nearestPage(positions.map((p) => ({ position: p })), to));
  if (add(`free;${extent};${fingerVelocity};${maxScroll};${list(positions)}`, `${to},${index}`)) freeCount += 1;
}

const code = (step) => (step === 'first' ? 2 : step === 'last' ? 3 : step === undefined ? 0 : step);
for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageDown', 'Enter', ' ', 'a']) {
  for (const orientation of ['horizontal', 'vertical']) for (const rtl of [false, true]) add(`key;${key};${orientation};${flag(rtl)}`, String(code(stepFor(key, orientation, rtl))));
  for (const rtl of [false, true]) for (const count of [1, 2, 5]) for (let from = 0; from < count; from += 1) {
    const step = key === 'Home' ? 'first' : key === 'End' ? 'last' : radioStep(key, rtl);
    add(`ikey;${key};${flag(rtl)};${from};${count}`, step === undefined ? 'none' : String(moveIndex(from, step, count, true)));
  }
}

const runTimer = (interval, ops) => {
  let now = 0;
  let timers = [];
  let id = 0;
  const saved = [globalThis.setTimeout, globalThis.clearTimeout];
  globalThis.setTimeout = (fn, delay) => { id += 1; timers.push({ id, at: now + Math.max(0, delay ?? 0), fn }); return id; };
  globalThis.clearTimeout = (which) => { timers = timers.filter((t) => t.id !== which); };
  const ticks = [];
  try {
    const autoplay = createAutoplay({ interval: () => interval, onTick: () => ticks.push(now), onPausedChange: () => {}, now: () => now });
    for (const op of ops) {
      const [name, a, b] = op.split(':');
      if (name === 'run') autoplay.setRunning(a === '1');
      else if (name === 'restart') autoplay.restart();
      else if (name === 'pause') autoplay.setPaused(['hover', 'hidden', 'offscreen', 'touch'][Number(a)], b === '1');
      else if (name === 'adv') {
        const end = now + Number(a);
        for (;;) {
          const due = timers.filter((t) => t.at <= end).sort((p, q) => p.at - q.at || p.id - q.id)[0];
          if (!due) break;
          timers = timers.filter((t) => t !== due);
          now = due.at;
          due.fn();
        }
        now = end;
      }
    }
  } finally {
    [globalThis.setTimeout, globalThis.clearTimeout] = saved;
  }
  return ticks;
};
let timerCount = 0;
while (timerCount < 500) {
  const interval = pick([300, 800, 1000, 5000, whole(100, 2000)]);
  const ops = [];
  const count = whole(2, 8);
  for (let k = 0; k < count; k += 1) {
    const kind = pick(['run', 'adv', 'adv', 'adv', 'pause', 'pause', 'restart']);
    if (kind === 'run') ops.push(`run:${flag(chance(0.75))}`);
    else if (kind === 'adv') ops.push(`adv:${pick([whole(0, Math.floor(interval * 2.5)), Math.floor(interval / 2), interval, interval - 1, whole(1, 50)])}`);
    else if (kind === 'pause') ops.push(`pause:${whole(0, 3)}:${flag(chance(0.6))}`);
    else ops.push('restart');
  }
  if (!ops.includes('run:1')) ops.unshift('run:1');
  const ticks = runTimer(interval, ops);
  if (add(`timer;${interval};${ops.join(',')}`, list(ticks))) timerCount += 1;
}
for (const ops of [['run:1', 'adv:3500', 'run:0', 'adv:3000'], ['run:1', 'adv:600', 'pause:0:1', 'adv:5000', 'pause:0:0', 'adv:399', 'adv:1'], ['run:1', 'pause:0:1', 'pause:1:1', 'pause:0:0', 'adv:2000', 'pause:1:0', 'adv:1000'], ['run:1', 'adv:900', 'restart', 'adv:900', 'adv:100']]) add(`timer;1000;${ops.join(',')}`, list(runTimer(1000, ops)));

rmSync(tree, { recursive: true, force: true });
const counts = rows.reduce((all, [line]) => { const kind = line.slice(0, line.indexOf(';')); all[kind] = (all[kind] ?? 0) + 1; return all; }, {});
const text = JSON.stringify({ upstream: pins.upstream, rows }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run carousel:update with the checkout to regenerate it.`);
console.log(`${rows.length} distinct cases answered by upstream's carousel layout, loop, motion, keys and rotation timer: ${Object.entries(counts).map(([kind, n]) => `${n} ${kind}`).join(', ')}`);
