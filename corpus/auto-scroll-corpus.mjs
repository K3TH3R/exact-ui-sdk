import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('auto-scroll-corpus.mjs');
const { pins, src, done } = upstreamTree('auto-scroll', checkout);
const frames = [];
globalThis.requestAnimationFrame = (f) => { frames.push(f); return frames.length; };
globalThis.cancelAnimationFrame = () => { frames.length = 0; };
globalThis.getComputedStyle = (el) => ({ overflowX: el.overflow, overflowY: el.overflow });
const page = { innerHeight: 600, scrollY: 0, max: 0, scrollBy(_x, y) { this.scrollY = Math.max(0, Math.min(this.max, Math.round(this.scrollY + y))); } };
globalThis.window = page;
globalThis.document = { defaultView: page, elementsFromPoint: () => [] };
const { createAutoScroll } = await import(src('foundation/drag-and-drop/auto-scroll.ts'));
done();

const { pick, chance, int } = seeded(20261213);

function scroller(id, rect, sw, sh, cw, ch, left, top, parent, overflow, rtl) {
  let sl = left;
  let st = top;
  const low = rtl ? cw - sw : 0;
  const high = rtl ? 0 : sw - cw;
  return {
    id, overflow, parentElement: parent, scrollWidth: sw, scrollHeight: sh, clientWidth: cw, clientHeight: ch,
    getBoundingClientRect: () => ({ left: rect[0], top: rect[1], right: rect[0] + rect[2], bottom: rect[1] + rect[3] }),
    get scrollLeft() { return sl; }, set scrollLeft(v) { sl = Math.max(low, Math.min(high, Math.round(v))); },
    get scrollTop() { return st; }, set scrollTop(v) { st = Math.max(0, Math.min(sh - ch, Math.round(v))); },
    contains: () => false,
  };
}

function run(spec, edge, speed, pageMax, points) {
  let parent = null;
  const chain = [];
  for (const s of spec) {
    parent = scroller(s.id, s.rect, s.sw, s.sh, s.cw, s.ch, s.left, s.top, parent, s.overflow, s.rtl);
    chain.unshift(parent);
  }
  const hit = { overflow: 'visible', parentElement: chain[0] ?? null, getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0 }), scrollWidth: 0, scrollHeight: 0, clientWidth: 0, clientHeight: 0, contains: () => false };
  page.scrollY = 0;
  page.max = pageMax;
  document.elementsFromPoint = () => [hit];
  const options = {};
  if (edge !== null) options.edge = edge;
  if (speed !== null) options.speed = speed;
  let scrolled = 0;
  options.onScroll = () => { scrolled += 1; };
  const auto = createAutoScroll(options);
  const out = points.map(([x, y]) => {
    scrolled = 0;
    auto.update(x, y);
    let ticks = 0;
    while (frames.length && ticks < 6) { frames.shift()(); ticks += 1; }
    return `${[...chain.map((el) => `${el.id}=${el.scrollLeft},${el.scrollTop}`), `page=${page.scrollY}`].join(';')}|${scrolled}`;
  });
  auto.stop();
  frames.length = 0;
  return out;
}

const cases = [];
while (cases.length < 500) {
  const depth = int(0, 3);
  const spec = [];
  let box = [int(0, 40), int(0, 40), int(300, 500), int(300, 500)];
  for (let i = 0; i < depth; i += 1) {
    const cw = box[2];
    const ch = box[3];
    const scrollsX = chance(0.5);
    const scrollsY = chance(0.85);
    const sw = scrollsX ? cw + int(0, 300) : cw;
    const sh = scrollsY ? ch + int(0, 600) : ch;
    const rtl = scrollsX && chance(0.3);
    const left = chance(0.3) ? 0 : int(0, sw - cw);
    spec.push({ id: `s${i}`, rect: box, sw, sh, cw, ch, left: rtl ? -left : left, top: chance(0.3) ? sh - ch : int(0, sh - ch), overflow: chance(0.9) ? 'auto' : 'hidden', rtl });
    box = [box[0] + int(0, 30), box[1] + int(0, 30), Math.max(40, box[2] - int(0, 120)), Math.max(40, box[3] - int(0, 120))];
  }
  const inner = spec.at(-1)?.rect ?? [0, 0, 400, 600];
  const edge = chance(0.5) ? null : pick([0, 10, 24, 48, 80]);
  const speed = chance(0.5) ? null : pick([1, 6, 12, 18, 30]);
  const pageMax = chance(0.5) ? 0 : int(1, 900);
  const points = [];
  for (let n = int(1, 4); n > 0; n -= 1) {
    const near = chance(0.7);
    const x = near ? pick([inner[0] + int(-5, 30), inner[0] + inner[2] - int(-5, 30), inner[0] + int(0, inner[2])]) : int(-20, 520);
    const y = near ? pick([inner[1] + int(-5, 30), inner[1] + inner[3] - int(-5, 30), inner[1] + int(0, inner[3]), int(0, 20), int(580, 610)]) : int(-20, 620);
    points.push([x, y]);
  }
  const text = spec.map((s) => `${s.id}:${s.rect.join(',')}:${s.sw},${s.sh},${s.cw},${s.ch}:${s.left},${s.top}:${s.overflow}:${s.rtl ? 'rtl' : 'ltr'}`).join(' ');
  cases.push([text, edge === null ? '' : String(edge), speed === null ? '' : String(speed), String(pageMax), points.map((p) => p.join(',')).join(' '), run(spec, edge, speed, pageMax, points).join(' ~ ')]);
}

writeCorpus(mode, 'test/auto-scroll/auto-scroll-corpus.json', { upstream: pins.upstream, columns: ['scrollers from the outermost in, id:left,top,width,height:scrollWidth,scrollHeight,clientWidth,clientHeight:scrollLeft,scrollTop:overflow:direction, each offset a whole CSS pixel, set rounded as Chromium does at a device pixel ratio of 1, and a right-to-left scroller\'s scrollLeft from its negative end to 0', 'edge, empty for the default', 'speed, empty for the default', 'how far the 600 px page scrolls', 'pointer positions, each held for up to six frames', 'after each position: every scroller innermost first id=scrollLeft,scrollTop and the page\'s scrollY|frames that scrolled'], cases }, 'auto-scroll:update');
console.log(`${cases.length} edge scrolls, answered by upstream's createAutoScroll`);
