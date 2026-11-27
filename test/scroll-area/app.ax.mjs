import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./scroll-area-corpus.json', import.meta.url), 'utf8'));
const q = (id) => `document.querySelector('[data-testid="${id}"]')`;
const port = (s, id) => s.evaluate(`(() => { const v = ${q(`${id}-viewport`)}; return { top: v.scrollTop, left: v.scrollLeft, maxTop: v.scrollHeight - v.clientHeight, maxLeft: v.scrollWidth - v.clientWidth, client: v.clientHeight, clientWidth: v.clientWidth }; })()`);
const rect = (s, id) => s.evaluate(`(() => { const r = ${q(id)}.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
const setScroll = async (s, id, position) => { await s.evaluate(`${q(`${id}-viewport`)}.scrollTo(${JSON.stringify({ ...position, behavior: 'instant' })})`); await s.wait(50); };
const opacity = async (s, id) => Number(await s.evaluate(`getComputedStyle(${q(id)}).opacity`));
const fade = (s, id) => s.evaluate(`(() => { const el = ${q(id)}; const style = getComputedStyle(el); const pointerEvents = style.pointerEvents; const [a] = el.getAnimations(); if (!a) return { animation: null, opacity: Number(style.opacity), pointerEvents }; const at = (t) => { a.currentTime = t; return Number(getComputedStyle(el).opacity); }; const seen = [at(0), at(599), at(650), at(700)]; a.finish(); return { animation: a.animationName, delay: a.effect.getTiming().delay, opacity: seen, pointerEvents, rest: Number(getComputedStyle(el).opacity) }; })()`);
const FADED = { animation: 'scroll-area-fade', delay: 600, opacity: [1, 1, 0.5, 0], pointerEvents: 'none', rest: 0 };
const near = (a, b, tolerance) => Math.abs(a - b) < tolerance;
const middle = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const move = (s, x, y, held = false) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: held ? 'left' : 'none', buttons: held ? 1 : 0 });
const down = (s, x, y, modifiers = 0) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers });
const up = (s, x, y, modifiers = 0) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, modifiers });
const wheel = async (s, x, y, deltaX, deltaY) => { await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY }); await s.wait(300); };
const drag = async (s, from, dx, dy, { release = true, steps = 8 } = {}) => {
  const [x, y] = from;
  await move(s, x, y);
  await down(s, x, y);
  for (let k = 1; k <= steps; k += 1) await move(s, x + (dx * k) / steps, y + (dy * k) / steps, true);
  await s.wait(32);
  if (release) { await up(s, x + dx, y + dy); await s.wait(32); }
  return [x + dx, y + dy];
};
const click = async (s, x, y, modifiers = 0) => { await move(s, x, y); await down(s, x, y, modifiers); await up(s, x, y, modifiers); await s.wait(50); };
const thumbOffset = async (s, testId) => { const thumb = await rect(s, testId); const track = await rect(s, testId.replace('thumb', 'track')); return thumb.y - track.y; };
const onScreen = async (s, id) => { await s.evaluate(`${q(id)}.scrollIntoView({ block: 'center' })`); await s.wait(50); };
const scrollAndRead = (s, id, bar, position) => s.evaluate(`new Promise((resolve) => { const v = ${q(`${id}-viewport`)}; v.addEventListener('scroll', () => queueMicrotask(() => resolve(Number(getComputedStyle(${q(bar)}).opacity))), { once: true }); v.scrollTo(${JSON.stringify({ ...position, behavior: 'instant' })}); })`);
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / 100) }, (_, i) => CORPUS.cases.slice(i * 100, i * 100 + 100));

export default [
  {
    name: 'ScrollArea viewport is a region named by its label, with its content inside, while its scrollbars and the corner are hidden from assistive technology, and the page has no accessibility findings',
    async run(s) {
      await s.tap('page-areas-always');
      const elements = await s.elements();
      const regions = elements.filter((e) => e.role === 'region').map((e) => [e.name, e.testId]);
      s.equal(regions, [['Tags', 'tags-viewport'], ['Short', 'short-viewport'], ['Messages', 'chat-viewport'], ['Gallery', 'gallery-viewport'], ['Palette', 'palette-viewport']], 'the regions in order');
      const hidden = ['tags-scrollbar', 'gallery-scrollbar-x', 'gallery-scrollbar-y', 'gallery-corner', 'chat-scrollbar'];
      s.equal(await Promise.all(hidden.map((id) => s.exposed(id))), hidden.map(() => false), 'scrollbars, thumbs and the corner in the accessibility tree');
      s.equal(await Promise.all(hidden.map((id) => s.attribute(id, 'aria-hidden'))), hidden.map(() => 'true'), 'aria-hidden on the scrollbars, thumbs and corner');
      s.equal(await s.textWithin('tags-viewport', 'Tag 50'), ['tag-50'], 'the last tag read inside the region');
      s.equal(await s.findings(), [], 'accessibility findings at rest');
      await setScroll(s, 'tags', { top: 200 });
      await s.hover('tags-viewport');
      s.equal(await s.findings(), [], 'accessibility findings while scrolled and hovered');
    },
  },
  {
    name: 'ScrollArea thumb is as long as the visible share of the content, moves along the rest of the track as the content scrolls, and sits at the end of its track at the end of the content',
    async run(s) {
      await s.tap('page-areas');
      const view = await port(s, 'tags');
      const track = await rect(s, 'tags-track');
      const thumb = await rect(s, 'tags-thumb');
      const expected = (track.height * view.client) / (view.maxTop + view.client);
      s.equal([near(thumb.height, expected, 1), thumb.y - track.y], [true, 0], `the thumb's length ${thumb.height} against ${expected}, and its offset at the start`);
      await setScroll(s, 'tags', { top: 300 });
      const at = await thumbOffset(s, 'tags-thumb');
      s.equal(near(at, ((track.height - thumb.height) * 300) / view.maxTop, 0.5), true, `the thumb's offset ${at} at 300 px`);
      await setScroll(s, 'tags', { top: 1e6 });
      const end = await rect(s, 'tags-thumb');
      s.equal(near(end.y + end.height, track.y + track.height, 1), true, 'the thumb at the end of its track');
      s.equal(await s.attribute('tags-scrollbar', 'style').then((style) => /--scroll-area-thumb-height: ?\d/.test(style ?? '')), true, 'the scrollbar carries --scroll-area-thumb-height');
    },
  },
  {
    name: 'ScrollArea wheel over the viewport scrolls it natively and moves the thumb',
    async run(s) {
      await s.tap('page-areas');
      const before = await rect(s, 'tags-thumb');
      const [x, y] = middle(await rect(s, 'tags-viewport'));
      await move(s, x, y);
      await wheel(s, x, y, 0, 300);
      const view = await port(s, 'tags');
      const after = await rect(s, 'tags-thumb');
      s.equal([view.top > 0, after.y > before.y], [true, true], `the viewport at ${view.top} and the thumb from ${before.y} to ${after.y}`);
    },
  },
  {
    name: 'ScrollArea dragging the thumb scrolls the content as far along as the thumb moves, stops at the end past the track, and selects no text',
    async run(s) {
      await s.tap('page-areas');
      const track = await rect(s, 'tags-track');
      const size = (await rect(s, 'tags-thumb')).height;
      await drag(s, middle(await rect(s, 'tags-thumb')), 0, 40);
      const view = await port(s, 'tags');
      const expected = (40 / (track.height - size)) * view.maxTop;
      s.equal(near(view.top, expected, 2), true, `the viewport at ${view.top} after a 40 px drag, against ${expected}`);
      s.equal(await s.selection(), '', 'the text selected');
      await drag(s, middle(await rect(s, 'tags-thumb')), 0, 600);
      const end = await port(s, 'tags');
      s.equal(near(end.top, end.maxTop, 1), true, 'the viewport at its end after a drag past the track');
      s.equal(await s.text('last-action'), '', 'what the drag pressed');
    },
  },
  {
    name: 'ScrollArea Escape during a thumb drag puts the content back where the drag began, and the rest of the drag moves nothing',
    async run(s) {
      await s.tap('page-areas');
      await setScroll(s, 'tags', { top: 100 });
      const at = await drag(s, middle(await rect(s, 'tags-thumb')), 0, 50, { release: false });
      s.equal((await port(s, 'tags')).top > 150, true, 'the viewport moved by the drag');
      await s.keyAtPage('Escape');
      await s.wait(50);
      s.equal((await port(s, 'tags')).top, 100, 'the viewport after Escape');
      await move(s, at[0], at[1] + 30, true);
      await up(s, at[0], at[1] + 30);
      await s.wait(50);
      s.equal((await port(s, 'tags')).top, 100, 'the viewport after the pointer moved on and lifted');
      const again = await drag(s, middle(await rect(s, 'tags-thumb')), 0, 30, { release: false });
      await down(s, again[0], again[1]);
      await up(s, again[0], again[1]);
      await s.wait(50);
      s.equal((await port(s, 'tags')).top > 100, true, 'a drag that a new press ends stays where it took the content');
    },
  },
  {
    name: 'ScrollArea pressing the track after the thumb pages toward the press by seven eighths of the viewport, before it pages back, and on the thumb not at all',
    async run(s) {
      await s.tap('page-areas');
      const track = await rect(s, 'tags-track');
      await click(s, track.x + track.width / 2, track.y + track.height - 4);
      const first = await port(s, 'tags');
      s.equal(first.top, Math.round(first.client * 0.875), 'the viewport after one press after the thumb');
      await setScroll(s, 'tags', { top: 1e6 });
      const { maxTop } = await port(s, 'tags');
      await click(s, track.x + track.width / 2, track.y + 4);
      s.equal((await port(s, 'tags')).top, maxTop - Math.round(first.client * 0.875), 'the viewport after one press before the thumb');
      await setScroll(s, 'tags', { top: 300 });
      await click(s, ...middle(await rect(s, 'tags-thumb')));
      s.equal((await port(s, 'tags')).top, 300, 'the viewport after a press on the thumb');
    },
  },
  {
    name: 'ScrollArea Alt with a press on the track centers the thumb there, and the press drags from there',
    async run(s) {
      await s.tap('page-areas');
      const track = await rect(s, 'tags-track');
      const x = track.x + track.width / 2;
      const y = track.y + track.height * 0.3;
      await move(s, x, y);
      await down(s, x, y, 1);
      await s.wait(32);
      const thumb = await rect(s, 'tags-thumb');
      s.equal(near(thumb.y + thumb.height / 2, y, 2), true, `the thumb's middle at ${thumb.y + thumb.height / 2} against ${y}`);
      const at = (await port(s, 'tags')).top;
      await move(s, x, y + 20, true);
      await s.wait(32);
      await up(s, x, y + 20);
      await s.wait(32);
      s.equal((await port(s, 'tags')).top > at, true, 'the viewport moved on with the pointer');
    },
  },
  {
    name: 'ScrollArea pressing a scrollbar leaves focus where it was',
    async run(s) {
      await s.tap('page-areas');
      await s.focus('before');
      const track = await rect(s, 'tags-track');
      await click(s, track.x + track.width / 2, track.y + track.height - 4);
      s.equal([await s.focusedId(), (await port(s, 'tags')).top > 0], ['before', true], 'the focus after a press that paged');
      await drag(s, middle(await rect(s, 'tags-thumb')), 0, 20);
      s.equal(await s.focusedId(), 'before', 'the focus after a thumb drag');
    },
  },
  {
    name: 'ScrollArea wheel over a scrollbar scrolls the viewport, not the page, and at the end of the viewport lets the page scroll',
    async run(s) {
      await s.tap('page-areas');
      const [x, y] = middle(await rect(s, 'tags-scrollbar'));
      await move(s, x, y);
      await wheel(s, x, y, 0, 200);
      s.equal([(await port(s, 'tags')).top > 0, await s.evaluate('scrollY')], [true, 0], 'the viewport and the page after a wheel over the scrollbar');
      await setScroll(s, 'tags', { top: 1e6 });
      await move(s, x, y);
      await wheel(s, x, y, 0, 200);
      s.equal((await s.evaluate('scrollY')) > 0, true, 'the page after a wheel over the scrollbar at the end');
    },
  },
  {
    name: 'ScrollArea hides the native scrollbars, shows no scrollbar for content that fits, and both scrollbars with the corner between them for content that overflows both ways',
    async run(s) {
      await s.tap('page-areas-auto');
      s.equal(await s.evaluate(`getComputedStyle(${q('tags-viewport')}).scrollbarWidth`), 'none', 'the viewport\'s scrollbar-width');
      s.equal([await s.visible('short-scrollbar'), await s.visible('tags-scrollbar')], [false, true], 'the scrollbars of the short list and the tags');
      s.equal([await s.visible('gallery-scrollbar-x'), await s.visible('gallery-scrollbar-y'), await s.visible('gallery-corner')], [true, true, true], 'the gallery\'s scrollbars and corner');
      const vertical = await rect(s, 'gallery-scrollbar-y');
      const horizontal = await rect(s, 'gallery-scrollbar-x');
      s.equal([vertical.y + vertical.height <= horizontal.y + 1, horizontal.x + horizontal.width <= vertical.x + 1], [true, true], 'neither scrollbar runs into the corner');
      s.equal([await s.visible('palette-scrollbar-x'), await s.count('[data-testid="palette-scrollbar-y"]'), await s.count('[data-testid="palette-corner"]')], [true, 0, 0], 'a horizontal area\'s scrollbar, with no vertical one and no corner');
    },
  },
  {
    name: 'ScrollArea viewport that scrolls and holds nothing focusable is a Tab stop, one that holds links is not, and one that does not scroll is not',
    async run(s) {
      await s.tap('page-areas');
      await s.focus('before');
      await s.keyAtPage('Tab');
      for (let k = 0; k < 4; k += 1) await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'tags-viewport', 'the focus after Tab from Before past the four buttons and the status');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'chat-viewport', 'the focus after the next Tab, past the short list that fits');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'artwork-1', 'the focus after the next Tab, on the gallery\'s first link');
    },
  },
  {
    name: 'ScrollArea keys scroll a focused viewport natively, Home to the start and End to the end',
    async run(s) {
      await s.tap('page-areas');
      await setScroll(s, 'tags', { top: 300 });
      await s.focus('tags-viewport');
      await s.keyAtPage('Home');
      await s.realWait(600);
      s.equal((await port(s, 'tags')).top, 0, 'the viewport after Home');
      await s.keyAtPage('End');
      await s.realWait(600);
      const view = await port(s, 'tags');
      s.equal(near(view.top, view.maxTop, 1), true, 'the viewport after End');
    },
  },
  {
    name: 'ScrollArea focusing content scrolls it into view',
    async run(s) {
      await s.tap('page-areas');
      await s.focus('artwork-36');
      const view = await port(s, 'gallery');
      s.equal([view.top > 0, view.left > 0], [true, true], 'the gallery scrolled to its last link');
    },
  },
  {
    name: 'ScrollArea type hover shows the scrollbar while the pointer is over the area or while it scrolls, and hides it once neither holds',
    async run(s) {
      await s.tap('page-areas');
      s.equal(await fade(s, 'tags-scrollbar'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the scrollbar before the pointer comes, hidden with no fade');
      await s.hover('tags-viewport');
      s.equal(await fade(s, 'tags-scrollbar'), { animation: null, opacity: 1, pointerEvents: 'auto' }, 'the scrollbar with the pointer over the area');
      await s.hover('after');
      s.equal(await fade(s, 'tags-scrollbar'), FADED, 'the scrollbar once the pointer left: shown for 600 ms, then fading over 100 ms, and taking no presses from the start of its delay');
      await s.hover('tags-viewport');
      s.equal(await fade(s, 'tags-scrollbar'), { animation: null, opacity: 1, pointerEvents: 'auto' }, 'the scrollbar shown again at once as the pointer comes back');
      await s.hover('after');
      s.equal(await scrollAndRead(s, 'tags', 'tags-scrollbar', { top: 120 }), 1, 'the scrollbar as the area scrolls with the pointer away');
      await s.wait(300);
      s.equal(await fade(s, 'tags-scrollbar'), FADED, 'the scrollbar once scrolling ended');
      await s.hover('short-viewport');
      s.equal(await fade(s, 'short-scrollbar'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the scrollbar of content that fits, hovered');
      await s.hover('gallery-viewport');
      await s.hover('after');
      s.equal([await fade(s, 'gallery-scrollbar-x'), await fade(s, 'gallery-scrollbar-y')], [FADED, FADED], 'both of the gallery\'s scrollbars once the pointer left it');
      await onScreen(s, 'palette');
      await s.hover('palette-viewport');
      s.equal(await opacity(s, 'palette-scrollbar-x'), 1, 'the palette\'s scrollbar with the pointer over it');
      await s.hover('page-root');
      s.equal(await fade(s, 'palette-scrollbar-x'), FADED, 'the palette\'s scrollbar once the pointer left it');
    },
  },
  {
    name: 'ScrollArea type scroll shows the scrollbar only while its own axis scrolls, not on hover',
    async run(s) {
      await s.tap('page-areas-scroll');
      await s.hover('tags-viewport');
      s.equal(await fade(s, 'tags-scrollbar'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the scrollbar on hover');
      await s.hover('after');
      s.equal(await scrollAndRead(s, 'gallery', 'gallery-scrollbar-y', { top: 80 }), 1, 'the gallery\'s vertical scrollbar as it scrolls down');
      s.equal(await fade(s, 'gallery-scrollbar-x'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the gallery\'s horizontal scrollbar as it scrolls down');
      await s.wait(300);
      s.equal(await fade(s, 'gallery-scrollbar-y'), FADED, 'the vertical scrollbar once scrolling ended');
      s.equal(await fade(s, 'gallery-scrollbar-x'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the horizontal scrollbar, never shown, once scrolling ended');
    },
  },
  {
    name: 'ScrollArea and StickyScrollArea of type scroll show no vertical scrollbar while their wide content scrolls across',
    async run(s) {
      await s.tap('page-wide');
      await s.wait(50);
      for (const id of ['wd', 'wsd']) {
        const view = await port(s, id);
        s.equal([view.maxLeft > 0, await scrollAndRead(s, id, `${id}-scrollbar`, { left: 60 })], [true, 0], `${id}: the content overflows across, and the vertical scrollbar as it scrolls across`);
        await s.wait(300);
        s.equal(await fade(s, `${id}-scrollbar`), { animation: null, opacity: 0, pointerEvents: 'none' }, `${id}: the vertical scrollbar once the scroll across ended`);
      }
    },
  },
  {
    name: 'ScrollArea of type hover whose content stops overflowing and overflows again stays hidden, with no fade, until the pointer comes',
    async run(s) {
      await s.tap('page-wide');
      await s.hover('tg-viewport');
      await s.hover('tg-toggle');
      s.equal((await fade(s, 'tg-scrollbar')).animation, 'scroll-area-fade', 'the scrollbar fading once the pointer left');
      await s.tap('tg-toggle');
      await s.wait(50);
      s.equal(await s.visible('tg-scrollbar'), false, 'the scrollbar once the content fits');
      await s.tap('tg-toggle');
      await s.wait(50);
      s.equal(await fade(s, 'tg-scrollbar'), { animation: null, opacity: 0, pointerEvents: 'none' }, 'the scrollbar once the content overflows again');
    },
  },
  {
    name: 'ScrollArea under an ancestor scaled by a transform drags its thumb with the pointer and centres it on an Alt press where the pointer is',
    async run(s) {
      await s.tap('page-wide');
      await s.wait(50);
      const track = await rect(s, 'sc-track');
      const before = await rect(s, 'sc-thumb');
      await drag(s, middle(before), 0, 20);
      const after = await rect(s, 'sc-thumb');
      s.equal(near(after.y - before.y, 20, 1.5), true, `the thumb moved ${after.y - before.y} px on screen for a drag of 20 px at half scale`);
      const x = track.x + track.width / 2;
      const y = track.y + track.height * 0.7;
      await move(s, x, y);
      await down(s, x, y, 1);
      await s.wait(32);
      await up(s, x, y, 1);
      await s.wait(32);
      const centred = await rect(s, 'sc-thumb');
      s.equal(near(centred.y + centred.height / 2, y, 1.5), true, `the thumb's middle at ${centred.y + centred.height / 2} against the Alt press at ${y}`);
      const across = await rect(s, 'sch-thumb-x');
      await drag(s, middle(across), 20, 0);
      const moved = await rect(s, 'sch-thumb-x');
      s.equal(near(moved.x - across.x, 20, 1.5), true, `the horizontal thumb moved ${moved.x - across.x} px on screen for a drag of 20 px at half scale`);
    },
  },
  {
    name: 'ScrollArea type auto shows the scrollbar whenever the content overflows, and none for content that fits',
    async run(s) {
      await s.tap('page-areas-auto');
      s.equal([await opacity(s, 'tags-scrollbar'), await s.visible('short-scrollbar')], [1, false], 'auto scrollbars of overflowing and fitting content');
    },
  },
  {
    name: 'ScrollArea type always shows the scrollbar even when the content fits, with no thumb then',
    async run(s) {
      await s.tap('page-areas-always');
      s.equal([await s.visible('short-scrollbar'), await opacity(s, 'short-scrollbar'), await s.visible('short-thumb'), await opacity(s, 'tags-scrollbar')], [true, 1, false, 1], 'always scrollbars of fitting and overflowing content');
    },
  },
  {
    name: 'ScrollArea hidden scrollbar lets presses through to the content under it',
    async run(s) {
      await s.tap('page-areas-scroll');
      const bar = await rect(s, 'tags-scrollbar');
      const tag = await rect(s, 'tag-2');
      await click(s, bar.x + bar.width / 2, tag.y + tag.height / 2);
      s.equal(await s.text('last-action'), 'tag 2', 'what a press under the hidden scrollbar pressed');
      await scrollAndRead(s, 'tags', 'tags-scrollbar', { top: 120 });
      await s.wait(300);
      s.equal(await s.evaluate(`(() => { const el = ${q('tags-scrollbar')}; const [a] = el.getAnimations(); if (!a) return null; a.pause(); a.currentTime = 300; return [a.animationName, Number(getComputedStyle(el).opacity), getComputedStyle(el).pointerEvents]; })()`), ['scroll-area-fade', 1, 'none'], 'the scrollbar held 300 ms into its hide delay after a scroll: drawn, and taking no presses');
      const visibleTag = await s.evaluate(`(() => { const v = ${q('tags-viewport')}.getBoundingClientRect(); for (let n = 1; n <= 50; n += 1) { const r = document.querySelector('[data-testid="tag-' + n + '"]').getBoundingClientRect(); if (r.top >= v.top + 4 && r.bottom <= v.bottom - 4) return n; } return 0; })()`);
      const target = await rect(s, `tag-${visibleTag}`);
      await click(s, bar.x + bar.width / 2, target.y + target.height / 2);
      s.equal(await s.text('last-action'), `tag ${visibleTag}`, 'what a press under the scrollbar during its hide delay pressed');
    },
  },
  {
    name: 'ScrollArea thumb shrinks as the content grows, and content that grows late resizes it',
    async run(s) {
      await s.tap('page-areas');
      const before = (await rect(s, 'chat-thumb')).height;
      for (let k = 0; k < 5; k += 1) await s.tap('add-message');
      await s.wait(50);
      const grown = (await rect(s, 'chat-thumb')).height;
      s.equal(grown < before, true, `the thumb from ${before} to ${grown} after five messages`);
      await s.tap('add-image');
      await s.wait(50);
      const added = (await rect(s, 'chat-thumb')).height;
      await s.tap('load-images');
      await s.wait(50);
      const loaded = (await rect(s, 'chat-thumb')).height;
      s.equal(loaded < added, true, `the thumb from ${added} to ${loaded} once the image loaded`);
    },
  },
  {
    name: 'StickyScrollArea starts at the end and keeps new messages, streamed words and late images in view, without scrolling the page or showing its scrollbar',
    async run(s) {
      await s.tap('page-areas');
      const start = await port(s, 'chat');
      s.equal(near(start.top, start.maxTop, 1), true, `the messages at ${start.top} of ${start.maxTop}`);
      await s.evaluate(`(() => { window.__seen = []; ${q('chat-viewport')}.addEventListener('scroll', () => queueMicrotask(() => window.__seen.push(Number(getComputedStyle(${q('chat-scrollbar')}).opacity)))); })()`);
      await s.tap('add-message');
      await s.tap('stream');
      await s.tap('stream');
      await s.tap('add-image');
      await s.tap('load-images');
      await s.wait(50);
      const end = await port(s, 'chat');
      s.equal([near(end.top, end.maxTop, 1), end.maxTop > start.maxTop + 160], [true, true], `the messages at ${end.top} of ${end.maxTop}`);
      const seen = await s.evaluate('window.__seen');
      s.equal([await s.evaluate('scrollY'), seen.length > 0, seen.filter((o) => o !== 0)], [0, true, []], 'the page, and the hover scrollbar as each scroll that followed the end landed');
    },
  },
  {
    name: 'StickyScrollArea a wheel or PageUp toward the start lets go, so growth no longer moves the view, and scrolling back to the end follows again',
    async run(s) {
      await s.tap('page-areas');
      const [x, y] = middle(await rect(s, 'chat-viewport'));
      await move(s, x, y);
      await wheel(s, x, y, 0, -200);
      const away = (await port(s, 'chat')).top;
      await s.tap('add-message');
      await s.wait(50);
      s.equal((await port(s, 'chat')).top, away, 'the view after a message came while it was away from the end');
      await setScroll(s, 'chat', { top: 1e6 });
      await s.tap('add-message');
      await s.wait(50);
      const back = await port(s, 'chat');
      s.equal(near(back.top, back.maxTop, 1), true, 'the view after a message came once back at the end');
      await s.focus('chat-viewport');
      await s.keyAtPage('PageUp');
      await s.realWait(600);
      const paged = (await port(s, 'chat')).top;
      await s.tap('add-message');
      await s.wait(50);
      s.equal([paged < back.top, (await port(s, 'chat')).top], [true, paged], 'the view after PageUp and another message');
    },
  },
  {
    name: 'StickyScrollArea the app\'s own scroll toward the start lets go, and jump to latest, inert at the end, shows once the view moves away, scrolls to the end and follows again, and from the keyboard moves focus to the viewport',
    async run(s) {
      await s.tap('page-areas');
      s.equal([await s.attribute('chat-jump', 'inert'), await s.exposed('chat-jump')], ['', false], 'the jump button at the end');
      await setScroll(s, 'chat', { top: 0 });
      s.equal([await s.attribute('chat-jump', 'inert'), await opacity(s, 'chat-jump')], [null, 1], 'the jump button away from the end');
      await s.tap('add-message');
      await s.wait(50);
      s.equal((await port(s, 'chat')).top, 0, 'the view after the app scrolled it to the start and a message came');
      await s.focus('chat-jump');
      await s.keyFocused('chat-jump', 'Enter');
      await s.wait(50);
      const view = await port(s, 'chat');
      s.equal([near(view.top, view.maxTop, 1), await s.focusedId()], [true, 'chat-viewport'], 'the view and the focus after the jump');
      await s.tap('add-message');
      await s.wait(50);
      const next = await port(s, 'chat');
      s.equal(near(next.top, next.maxTop, 1), true, 'the view following the end after the jump');
    },
  },
  {
    name: 'StickyScrollArea dragging its thumb toward the start lets go, and dragging it back to the end follows again',
    async run(s) {
      await s.tap('page-areas-auto');
      await onScreen(s, 'chat');
      await drag(s, middle(await rect(s, 'chat-thumb')), 0, -60);
      const away = await port(s, 'chat');
      await s.tap('add-message');
      await s.wait(100);
      s.equal([away.top < away.maxTop - 1, (await port(s, 'chat')).top], [true, away.top], 'the view after the drag up and a message');
      await drag(s, middle(await rect(s, 'chat-thumb')), 0, 400);
      await s.tap('add-message');
      await s.wait(100);
      const back = await port(s, 'chat');
      s.equal(near(back.top, back.maxTop, 1), true, `the view ${back.top} of ${back.maxTop} after a message came once the drag reached the end`);
    },
  },
  {
    name: 'StickyScrollArea keeps following through a wheel toward the start inside a scroller in its content and through keys a widget inside it uses',
    async run(s) {
      await s.tap('page-nested');
      await s.wait(50);
      await s.evaluate(`${q('nested')}.scrollTop = 30`);
      await setScroll(s, 'ns', { top: 1e6 });
      const [x, y] = middle(await rect(s, 'nested'));
      await move(s, x, y);
      await wheel(s, x, y, 0, -20);
      const inner = await s.evaluate(`${q('nested')}.scrollTop`);
      await s.tap('add-message');
      await s.wait(100);
      const a = await port(s, 'ns');
      await s.focus('widget');
      await s.keyAtPage('PageUp');
      await s.keyAtPage('ArrowUp');
      await s.wait(300);
      await s.tap('add-message');
      await s.wait(100);
      const b = await port(s, 'ns');
      s.equal([inner < 30, near(a.top, a.maxTop, 1), await s.text('keys'), near(b.top, b.maxTop, 1)], [true, true, '2', true], `the inner scroller ${inner}, the view after the wheel and a message ${a.top}/${a.maxTop}, the widget's keys, and the view after them and a message ${b.top}/${b.maxTop}`);
    },
  },
  {
    name: 'WebKit: ScrollArea ignores a press on its track until the page\'s geometry code has loaded, then pages',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const first = await pageAt(null);
      const url = first.url();
      const context = await first.context().browser().newContext({ viewport: { width: 1000, height: 900 } });
      try {
        let held = [];
        await context.route(/geometry-glue/, (route) => { held.push(route); });
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'commit' });
        await page.locator('[data-testid="page-root"]').waitFor();
        await page.locator('[data-testid="page-areas-auto"]').click();
        await page.waitForTimeout(300);
        equal(held.length, 1, 'geometry code requests held');
        const top = () => page.locator('[data-testid="tags-viewport"]').evaluate((el) => el.scrollTop);
        const press = async () => { const box = await page.locator('[data-testid="tags-track"]').boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6); await page.waitForTimeout(150); };
        const shown = () => page.locator('[data-testid="tags-scrollbar"]').evaluate((el) => getComputedStyle(el).display);
        const before = await shown();
        const port = await page.locator('[data-testid="tags-viewport"]').boundingBox();
        await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
        await page.mouse.wheel(0, 40);
        await page.waitForTimeout(300);
        const wheeled = await top();
        equal([before, wheeled > 0, await shown()], ['none', true, 'flex'], 'the scrollbar before any measurement, the viewport after a wheel, and the scrollbar the wheel\'s scroll measured');
        await press();
        equal(await top(), wheeled, 'the viewport after a press after the thumb before the geometry code loads');
        for (const route of held) await route.continue();
        held = [];
        await page.waitForTimeout(500);
        await press();
        equal(await top() > wheeled, true, 'the viewport paged after a press once the geometry code has loaded');
      } finally {
        await context.close();
      }
    },
  },
  {
    name: 'HorizontalScrollArea thumb follows horizontal scrolling, and dragging it scrolls across',
    async run(s) {
      await s.tap('page-areas');
      await onScreen(s, 'palette');
      const before = await rect(s, 'palette-thumb-x');
      await setScroll(s, 'palette', { left: 200 });
      const after = await rect(s, 'palette-thumb-x');
      s.equal(after.x > before.x, true, `the thumb from ${before.x} to ${after.x}`);
      await setScroll(s, 'palette', { left: 0 });
      const track = await rect(s, 'palette-track-x');
      await drag(s, middle(await rect(s, 'palette-thumb-x')), 30, 0);
      const view = await port(s, 'palette');
      const expected = (30 / (track.width - before.width)) * view.maxLeft;
      s.equal(near(view.left, expected, 2), true, `the palette at ${view.left} against ${expected}`);
    },
  },
  {
    name: 'BothAxesScrollArea right to left puts the vertical scrollbar on the left, starts the horizontal thumb at the right end, moves it left as the view scrolls toward the inline end, and reaches the left end there',
    async run(s) {
      await s.tap('page-areas-rtl');
      const area = await rect(s, 'gallery');
      const bar = await rect(s, 'gallery-scrollbar-y');
      s.equal(near(bar.x, area.x, 1), true, 'the vertical scrollbar at the area\'s left');
      const track = await rect(s, 'gallery-track-x');
      const start = await rect(s, 'gallery-thumb-x');
      s.equal(near(start.x + start.width, track.x + track.width, 1), true, 'the thumb at the track\'s right end');
      await setScroll(s, 'gallery', { left: -200 });
      const moved = await rect(s, 'gallery-thumb-x');
      s.equal(moved.x < start.x, true, 'the thumb after scrolling toward the inline end');
      await setScroll(s, 'gallery', { left: -1e6 });
      const end = await rect(s, 'gallery-thumb-x');
      s.equal(near(end.x, track.x, 1), true, 'the thumb at the track\'s left end at the inline end');
      s.equal(near((await rect(s, 'tags-scrollbar')).x, (await rect(s, 'tags')).x, 1), true, 'the tags\' vertical scrollbar at the area\'s left');
    },
  },
  {
    name: 'HorizontalScrollArea right to left drags the thumb left and pages left of it toward the inline end',
    async run(s) {
      await s.tap('page-areas-rtl');
      await onScreen(s, 'palette');
      await drag(s, middle(await rect(s, 'palette-thumb-x')), -30, 0);
      const dragged = await port(s, 'palette');
      s.equal(dragged.left < 0, true, `the palette at ${dragged.left} after dragging left`);
      await setScroll(s, 'palette', { left: 0 });
      const track = await rect(s, 'palette-track-x');
      await click(s, track.x + 4, track.y + track.height / 2);
      const paged = await port(s, 'palette');
      s.equal(paged.left, -Math.round(paged.clientWidth * 0.875), 'the palette after a press left of the thumb');
    },
  },
  {
    name: 'ScrollArea, HorizontalScrollArea and BothAxesScrollArea lay out and scroll by their own direction, whatever their ancestors say, also once an ancestor turns left to right after they mount',
    async run(s) {
      await s.tap('page-areas-rtl');
      await onScreen(s, 'palette');
      await s.evaluate(`(() => { const area = ${q('palette')}; for (let p = area.parentElement; p; p = p.parentElement) p.style.direction = 'ltr'; })()`);
      await s.wait(32);
      const dirs = await s.evaluate(`['tags', 'chat', 'palette', 'gallery'].map((id) => [getComputedStyle(${q('palette')}.parentElement).direction, getComputedStyle(document.querySelector('[data-testid="' + id + '-viewport"]')).direction])`);
      s.equal(dirs, [['ltr', 'rtl'], ['ltr', 'rtl'], ['ltr', 'rtl'], ['ltr', 'rtl']], 'each area\'s ancestors and its viewport once the page turned left to right');
      await drag(s, middle(await rect(s, 'palette-thumb-x')), -45, 0);
      const across = await port(s, 'palette');
      s.equal(across.left < 0, true, `the palette at ${across.left} after dragging its thumb left`);
      await onScreen(s, 'gallery');
      await drag(s, middle(await rect(s, 'gallery-thumb-x')), -45, 0);
      s.equal((await port(s, 'gallery')).left < 0, true, 'the gallery after dragging its thumb left');
      s.equal(near((await rect(s, 'tags-scrollbar')).x, (await rect(s, 'tags')).x, 1), true, 'the tags\' vertical scrollbar still at the area\'s left');
    },
  },
  {
    name: 'ScrollArea and HorizontalScrollArea wheel over a scrollbar forwards both of its deltas to the viewport, as upstream\'s does',
    async run(s) {
      await s.tap('page-wide');
      await onScreen(s, 'wa');
      await setScroll(s, 'wa', { top: 50 });
      const tall = await port(s, 'wa');
      await wheel(s, ...middle(await rect(s, 'wa-thumb')), 75, 24);
      const tallAfter = await port(s, 'wa');
      s.equal([tallAfter.left > tall.left, tallAfter.top > tall.top], [true, true], `a diagonal wheel over the vertical scrollbar: ${JSON.stringify([tall, tallAfter])}`);
      await onScreen(s, 'wh');
      await setScroll(s, 'wh', { left: 50 });
      const wide = await port(s, 'wh');
      await wheel(s, ...middle(await rect(s, 'wh-thumb-x')), 75, 24);
      const wideAfter = await port(s, 'wh');
      s.equal([wideAfter.left > wide.left, wideAfter.top > wide.top], [true, true], `a diagonal wheel over the horizontal scrollbar: ${JSON.stringify([wide, wideAfter])}`);
    },
  },
  {
    name: 'ScrollArea takes its caller\'s hide delay: a hover scrollbar with a delay of 2000 ms stays for two seconds after the pointer leaves, then fades',
    async run(s) {
      await s.tap('page-wide');
      await onScreen(s, 'hd');
      await s.hover('hd-viewport');
      await s.hover('tg-toggle');
      const seen = await s.evaluate(`(() => { const el = ${q('hd-scrollbar')}; const [a] = el.getAnimations(); if (!a) return null; const at = (t) => { a.currentTime = t; return Number(getComputedStyle(el).opacity); }; const opacity = [at(0), at(1999), at(2050), at(2100)]; a.finish(); return { animation: a.animationName, delay: a.effect.getTiming().delay, opacity, pointerEvents: getComputedStyle(el).pointerEvents }; })()`);
      s.equal(seen, { animation: 'scroll-area-fade', delay: 2000, opacity: [1, 1, 0.5, 0], pointerEvents: 'none' }, 'the scrollbar\'s fade once the pointer left');
    },
  },
  {
    name: 'ScrollArea, StickyScrollArea, HorizontalScrollArea and BothAxesScrollArea build and run around a caller whose actions are named text, key, value, next, item, index, e, id, open, query, sizes, top and left',
    async run(s) {
      await s.tap('page-names');
      const names = ['text', 'key', 'value', 'next', 'item', 'index', 'e', 'id', 'open', 'query', 'sizes', 'top', 'left'];
      let pressed = 0;
      for (const area of ['scrollarea', 'stickyscrollarea', 'horizontalscrollarea', 'bothaxesscrollarea']) {
        for (const name of names) {
          await s.evaluate(`${q(`names-${area}-${name}`)}.scrollIntoView({ block: 'nearest', inline: 'nearest' })`);
          await s.tap(`names-${area}-${name}`);
          pressed += 1;
        }
      }
      s.equal(await s.text('names-count'), String(pressed), 'the caller\'s count after pressing each of its actions in each area');
    },
  },
  {
    name: 'ScrollArea root carries how far the content reaches past each edge and how far along the view is as CSS variables',
    async run(s) {
      await s.tap('page-areas');
      await setScroll(s, 'tags', { top: 100 });
      const read = await s.evaluate(`(() => { const st = getComputedStyle(${q('tags')}); return ['--scroll-area-overflow-y-start', '--scroll-area-overflow-y-end', '--scroll-area-progress-y'].map((n) => st.getPropertyValue(n).trim()); })()`);
      const view = await port(s, 'tags');
      s.equal(read, ['100px', `${Math.round((view.maxTop - 100) * 100) / 100}px`, `${Math.round((100 / view.maxTop) * 10000) / 10000}`], 'the root\'s variables at 100 px');
    },
  },
  {
    name: 'ScrollArea renders under a for over data, and each card scrolls on its own',
    async run(s) {
      await s.tap('page-kitchen');
      const names = ['One', 'Two', 'Three', 'Four'];
      s.equal(await Promise.all(names.map((n) => s.visible(`card-${n}-thumb`))), [true, true, true, true], 'each card\'s thumb');
      await setScroll(s, 'card-Two', { top: 60 });
      s.equal(await Promise.all(names.map(async (n) => (await port(s, `card-${n}`)).top)), [0, 60, 0, 0], 'the cards after the second scrolled');
      s.equal(await s.findings(), [], 'accessibility findings on the kitchen sink');
    },
  },
  {
    name: 'ScrollArea page has no layout finding at the largest text size, and with the jump button shown none but the button over the messages it floats above',
    async run({ tap, largestText, equal, evaluate, wait }) {
      await tap('page-areas-auto');
      equal(await largestText('the scroll areas page'), [], 'largest text size findings on the scroll areas page');
      await evaluate(`document.querySelector('[data-testid="chat-viewport"]').scrollTo({ top: 0, behavior: 'instant' })`);
      await wait(100);
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="chat-jump"]')).opacity`), '1', 'the jump button shown with the messages scrolled up');
      const shown = await largestText('the scroll areas page with the jump button shown');
      const jump = (line) => line.startsWith('  overlap  chat-jump ') || line.includes('overlaps Text "Jump to latest"');
      equal([shown.length > 0, shown.filter((line) => !jump(line))], [true, []], 'largest text size findings with the jump button shown: only the button laid over the messages it floats above, as upstream\'s floats');
    },
  },
  {
    name: 'ScrollArea thumb geometry, drags, track presses, edges, visibility and sticking follow upstream\'s scroll area model over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const answers = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="scroll-area-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
        const found = await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        answers.push(...found);
      }
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row[1]).map(([row, answer]) => `${row[0]} gave ${answer}, expected ${row[1]}`);
      equal(mismatches.slice(0, 20), [], `cases that differ from upstream's, of ${CORPUS.cases.length} (${mismatches.length} in all)`);
    },
  },
];
