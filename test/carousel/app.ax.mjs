import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./carousel-corpus.json', import.meta.url), 'utf8'));
const shownOf = (s, id = 'featured') => s.evaluate(`(() => {
  const port = document.querySelector('[data-testid="${id}-viewport"]').getBoundingClientRect();
  return [...document.querySelectorAll('[data-testid^="${id}-slide-"]')].map((slide) => {
    const r = slide.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, port.right) - Math.max(r.left, port.left));
    const h = Math.max(0, Math.min(r.bottom, port.bottom) - Math.max(r.top, port.top));
    const ratio = r.width * r.height > 0 ? (w * h) / (r.width * r.height) : 0;
    return ratio > 0.999 ? 'all' : ratio > 0.001 ? 'part' : 'none';
  });
})()`);
const settled = (s) => s.wait(700);
const expectShown = async (s, indexes, what, id = 'featured') => {
  await settled(s);
  const seen = await shownOf(s, id);
  s.equal(seen.map((v, i) => (indexes.includes(i) ? v === 'all' : v === 'none')).every(Boolean) ? indexes : seen, indexes, `${what}: the slides shown`);
};
const open = async (s, page) => {
  if (await s.attribute('home', 'data-testid')) await s.tap('home');
  await s.tap(page);
  await s.wait(100);
};
const last = (s) => s.text('last-action');
const reason = (s) => s.text('last-reason');
const scrollOf = (s, id = 'featured') => s.evaluate(`(() => { const v = document.querySelector('[data-testid="${id}-viewport"]'); return [v.scrollLeft, v.scrollTop]; })()`);
const drag = async (s, from, { dx = 0, dy = 0, steps = 12, interval = 16, holdEnd = 0 } = {}) => {
  const box = await s.boxOf(from);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const base = Date.now() / 1000;
  const at = (k) => base + (k * interval) / 1000;
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', timestamp: at(0) });
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, timestamp: at(0) });
  for (let k = 1; k <= steps; k += 1) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + (dx * k) / steps, y: y + (dy * k) / steps, button: 'left', buttons: 1, timestamp: at(k) });
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1, timestamp: at(steps) + holdEnd / 1000 });
  await s.wait(16);
};
const wheel = async (s, testId, deltaX, deltaY = 0) => {
  const box = await s.boxOf(testId);
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + 4, y: box.y + 4, deltaX, deltaY, button: 'none' });
  await s.wait(16);
};
const progress = (s) => s.evaluate(`getComputedStyle(document.querySelector('[data-testid="featured"]')).getPropertyValue('--carousel-progress').trim()`);
const tabs = async (s) => (await s.elements()).filter((e) => e.role === 'tab').map((e) => [e.name, e.states.selected === true]);
const ax = (s, testId) => s.ax(testId);
const watchBackward = async (s) => {
  await s.evaluate(`(() => {
    const slides = [...document.querySelectorAll('[data-testid^="featured-slide-"]')];
    const port = document.querySelector('[data-testid="featured-viewport"]');
    const rtl = getComputedStyle(port).direction === 'rtl';
    const read = () => { const b = port.getBoundingClientRect(); return slides.map((el) => { const r = el.getBoundingClientRect(); return r.right > b.left && r.left < b.right ? r.left : null; }); };
    let most = 0;
    let last = read();
    const sample = () => { const now = read(); now.forEach((x, i) => { if (x !== null && last[i] !== null) most = Math.max(most, (x - last[i]) * (rtl ? -1 : 1)); }); last = now; requestAnimationFrame(sample); };
    requestAnimationFrame(sample);
    window.carouselBackward = () => most;
  })()`);
  return () => s.evaluate('window.carouselBackward()');
};

const same = (got, want) => {
  const a = String(got).split(/([,|])/);
  const b = String(want).split(/([,|])/);
  return a.length === b.length && a.every((x, i) => x === b[i] || (x !== '' && b[i] !== '' && Number.isFinite(Number(x)) && Number.isFinite(Number(b[i])) && Math.abs(Number(x) - Number(b[i])) <= 1e-6 * Math.max(1, Math.abs(Number(b[i])))));
};
const replayCorpus = async (s, rows) => {
  const misses = [];
  for (let at = 0; at < rows.length; at += 200) {
    const chunk = rows.slice(at, at + 200);
    await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="carousel-corpus"]'), ${JSON.stringify(chunk.map(([line]) => line).join('\n'))})`);
    await s.wait(16);
    const answers = await s.evaluate(`[...Array(${chunk.length}).keys()].map((i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? null)`);
    chunk.forEach(([line, want], i) => { if (!same(answers[i], want)) misses.push(`${line} => ${answers[i]}, upstream ${want}`); });
  }
  return misses;
};

export default [
  {
    name: 'Carousel of 300 slides, a looping one of 170 pages and a looping one of 256 slides grouped as they fit and ones of 258 two to a page and 513 four to a page render and page within Exact\'s evaluation budget, and looping ones of 185 pages and of 514 slides rewind',
    async run(s) {
      const results = [];
      for (const page of ['page-carousel-300', 'page-carousel-170-one', 'page-carousel-185-one', 'page-carousel-256', 'page-carousel-258-two', 'page-carousel-513-four', 'page-carousel-514-four']) {
        await open(s, page);
        await s.wait(300);
        const pages = await s.text('many-pages');
        await s.tap('many-previous');
        await s.wait(300);
        const shown = await s.evaluate(`(() => { const port = document.querySelector('[data-testid="many-viewport"]').getBoundingClientRect(); return [...document.querySelectorAll('[data-testid^="many-slide-"]')].map((el, i) => { const r = el.getBoundingClientRect(); return r.left >= port.left - 1 && r.right <= port.right + 1 ? i : -1; }).filter((i) => i >= 0); })()`);
        results.push([page, pages, shown, (await s.ownErrors()).length]);
      }
      s.equal(results, [['page-carousel-300', '298', [0, 1, 2], 0], ['page-carousel-170-one', '170', [0, 1, 169], 0], ['page-carousel-185-one', '183', [182, 183, 184], 0], ['page-carousel-256', '86', [0, 1, 2, 255], 0], ['page-carousel-258-two', '129', [0, 1, 256, 257], 0], ['page-carousel-513-four', '129', [0, 1, 512], 0], ['page-carousel-514-four', '129', [511, 512, 513], 0]], 'each carousel\'s page count, the slides Previous shows (a looping one of up to 170 pages going round to its last page with its first page after it, one of more rewinding, its last pages merged as a plain carousel\'s), and the errors its actions logged');
    },
  },
  {
    name: 'Carousel is a region named by its label, each slide a group named by its place, and the first slide shows first',
    async run(s) {
      await open(s, 'page-carousel');
      const region = await ax(s, 'featured');
      s.equal([region.role, region.name], ['region', 'Featured products'], 'the carousel');
      await expectShown(s, [0], 'at first');
      const group = await ax(s, 'featured-slide-0');
      s.equal([group.role, group.name], ['group', '1 of 5'], 'the first slide');
      s.equal(await s.attribute('featured-content', 'id'), 'featured-content', 'the content ID');
      s.equal(await s.attribute('featured-content', 'aria-live'), 'polite', 'the content live region while not rotating');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'Carousel Next shows the next slide and Previous the previous, reporting the page and why',
    async run(s) {
      await open(s, 'page-carousel');
      await s.press('button', 'Next slide');
      await expectShown(s, [1], 'after Next');
      s.equal([await last(s), await reason(s)], ['2', 'next-press'], 'the change Next reported');
      await s.press('button', 'Previous slide');
      await expectShown(s, [0], 'after Previous');
      s.equal([await last(s), await reason(s)], ['1', 'previous-press'], 'the change Previous reported');
    },
  },
  {
    name: 'Carousel Previous is aria-disabled on the first slide and Next on the last, both still focusable buttons, and Next on the last slide does nothing',
    async run(s) {
      await open(s, 'page-carousel');
      s.equal([await s.attribute('featured-previous', 'aria-disabled'), await s.attribute('featured-next', 'aria-disabled')], ['true', 'false'], 'at first');
      s.equal([await s.evaluate(`document.querySelector('[data-testid="featured-next"]').type`), await s.evaluate(`document.querySelector('[data-testid="featured-previous"]').disabled`)], ['button', false], 'Next is a button that submits nothing, and Previous is not disabled');
      for (let k = 1; k < 5; k += 1) {
        await s.press('button', 'Next slide');
        await expectShown(s, [k], `after Next ${k}`);
      }
      s.equal([await s.attribute('featured-previous', 'aria-disabled'), await s.attribute('featured-next', 'aria-disabled')], ['false', 'true'], 'at the end');
      await s.press('button', 'Next slide');
      await expectShown(s, [4], 'after Next on the last slide');
      s.equal(await last(s), '5', 'the last change');
    },
  },
  {
    name: 'Carousel Enter on Next keeps focus on it at the last slide, where it is aria-disabled, and Shift+Tab reaches Previous',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('featured-next');
      for (let k = 1; k < 5; k += 1) {
        await s.keyFocused('featured-next', 'Enter');
        await expectShown(s, [k], `after Enter ${k}`);
      }
      s.equal([await s.focusedId(), await s.attribute('featured-next', 'aria-disabled')], ['featured-next', 'true'], 'focus and Next at the end');
      await s.keyAtPage('Shift+Tab');
      s.equal(await s.focusedId(), 'featured-previous', 'focus after Shift+Tab');
    },
  },
  {
    name: 'Carousel ArrowRight in a slide shows the next slide, ArrowLeft the previous, and ArrowLeft on the first slide stays',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('slide-link-1');
      await s.keyAtPage('ArrowLeft');
      await expectShown(s, [0], 'after ArrowLeft on the first slide');
      s.equal(await last(s), '', 'no change');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [1], 'after ArrowRight');
      s.equal([await last(s), await reason(s)], ['2', 'list-navigation'], 'the change ArrowRight reported');
      await s.keyAtPage('ArrowLeft');
      await expectShown(s, [0], 'after ArrowLeft');
      s.equal(await last(s), '1', 'the change ArrowLeft reported');
    },
  },
  {
    name: 'Carousel arrow keys bring the next slide in and move focus to it, and Home and End go to the first and last slides',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('slide-link-1');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [1], 'after ArrowRight');
      s.equal(await s.focusedId(), 'featured-slide-1', 'focus after the first ArrowRight');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [2], 'after ArrowRight again');
      s.equal(await s.focusedId(), 'featured-slide-2', 'focus after the second ArrowRight');
      await s.keyAtPage('End');
      await expectShown(s, [4], 'after End');
      await s.keyAtPage('Home');
      await expectShown(s, [0], 'after Home');
    },
  },
  {
    name: 'Carousel keys pressed with no waits land on the right slide, again and again, also round a looping carousel',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('slide-link-1');
      await s.rawKeys(['ArrowRight', 'ArrowRight', 'ArrowRight']);
      await expectShown(s, [3], 'after three ArrowRights');
      s.equal(await last(s), '4', 'the last change');
      for (let round = 0; round < 3; round += 1) {
        await s.rawKeys(['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']);
        await expectShown(s, [0], `round ${round + 1}, after five ArrowLefts`);
        await s.rawKeys(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']);
        await expectShown(s, [4], `round ${round + 1}, after five ArrowRights`);
        s.equal([await last(s), await reason(s)], ['5', 'list-navigation'], `round ${round + 1}, the last change`);
      }
      await open(s, 'page-carousel-loop');
      await settled(s);
      await s.focus('slide-link-1');
      await s.rawKeys(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']);
      await expectShown(s, [2], 'looping, after seven ArrowRights');
      s.equal([await last(s), await reason(s)], ['3', 'list-navigation'], 'looping, the last change');
    },
  },
  {
    name: 'Carousel arrows with Alt, Control, Meta or Shift are left to the browser',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('slide-link-1');
      for (const chord of ['Alt+ArrowRight', 'Control+ArrowRight', 'Shift+ArrowRight', 'Shift+End']) await s.keyAtPage(chord);
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, modifiers: 4 });
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, modifiers: 4 });
      await expectShown(s, [0], 'after the modified keys');
      s.equal(await last(s), '', 'no change');
    },
  },
  {
    name: 'Carousel Tab reaches only the slides in view, and slides out of view are inert and hidden from assistive technology',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slide-link-1', 'focus after Tab from Before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'featured-previous', 'focus after the next Tab');
      const links = (await s.elements()).filter((e) => e.role === 'link').map((e) => e.name);
      s.equal(links, ['View desk lamp'], 'the links exposed');
      const groups = (await s.elements()).filter((e) => e.role === 'group').map((e) => e.name);
      s.equal(groups, ['1 of 5'], 'the slides exposed');
      s.equal([await s.attribute('featured-slide-1', 'inert'), await s.attribute('featured-slide-1', 'aria-hidden')], ['', 'true'], 'the second slide');
      await s.press('button', 'Next slide');
      await expectShown(s, [1], 'after Next');
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slide-link-2', 'focus after Tab once the second slide shows');
      s.equal((await s.elements()).filter((e) => e.role === 'group').map((e) => e.name), ['2 of 5'], 'the slides exposed then');
    },
  },
  {
    name: 'Carousel with three slides to a view moves one slide a page, and the last page shows the last three',
    async run(s) {
      await open(s, 'page-carousel-three');
      await expectShown(s, [0, 1, 2], 'at first');
      await s.press('button', 'Next slide');
      await expectShown(s, [1, 2, 3], 'after Next');
      await s.press('button', 'Next slide');
      await expectShown(s, [2, 3, 4], 'after Next again');
      s.equal(await s.attribute('featured-next', 'aria-disabled'), 'true', 'Next at the end');
      s.equal((await tabs(s)).length, 3, 'indicators past the page count are hidden');
      await s.press('tab', 'Slide 3', { exact: true });
      await expectShown(s, [2, 3, 4], 'after indicator 3');
    },
  },
  {
    name: 'Carousel with three slides to a page moves three at a time',
    async run(s) {
      await open(s, 'page-carousel-three-pages');
      await s.press('button', 'Next slide');
      await expectShown(s, [2, 3, 4], 'after Next');
      s.equal(await last(s), '2', 'the page');
      s.equal(await s.attribute('featured-next', 'aria-disabled'), 'true', 'Next at the end');
    },
  },
  {
    name: 'Carousel auto pages fit as many slides as show',
    async run(s) {
      await open(s, 'page-carousel-auto');
      await expectShown(s, [0, 1], 'at first');
      await s.press('button', 'Next slide');
      await expectShown(s, [2, 3], 'after Next');
      await s.press('button', 'Next slide');
      await expectShown(s, [3, 4], 'after Next again');
    },
  },
  {
    name: 'Carousel can start on another page, with Previous enabled',
    async run(s) {
      await open(s, 'page-carousel-page-3');
      await expectShown(s, [2], 'at first');
      s.equal([await s.attribute('featured-previous', 'aria-disabled'), await last(s)], ['false', ''], 'Previous, and no change reported');
      s.equal((await tabs(s)).find(([, selected]) => selected)?.[0], 'Slide 3', 'the selected indicator');
    },
  },
  {
    name: 'Carousel pages from outside: a caller sets the page, and a Next outside the carousel steps it',
    async run(s) {
      await open(s, 'page-carousel');
      await s.press('button', 'Show page 4');
      await expectShown(s, [3], 'after Show page 4');
      s.equal([await last(s), await reason(s)], ['4', 'imperative'], 'the change');
      await s.press('button', 'Previous slide');
      await s.press('button', 'Next from outside');
      await expectShown(s, [3], 'after Previous and Next from outside');
      s.equal(await last(s), '4', 'the last change');
    },
  },
  {
    name: 'Carousel reports each change once, when the slides come to rest on its page, after a press, a drag, a key, a wheel and a refusal, never at mount or on a visit back, in a plain and a looping carousel',
    async run(s) {
      for (const page of ['page-carousel', 'page-carousel-loop']) {
        await open(s, page);
        await settled(s);
        s.equal(await s.text('rest-log'), '', `${page}: at mount`);
        await s.press('button', 'Next slide');
        await settled(s);
        s.equal(await s.text('rest-log'), '2', `${page}: after Next`);
        await drag(s, 'slide-body-2', { dx: -200 });
        await settled(s);
        s.equal(await s.text('rest-log'), '2,3', `${page}: after a drag`);
        await s.focus('slide-link-3');
        await s.keyAtPage('ArrowRight');
        await settled(s);
        await wheel(s, 'slide-body-4', 220);
        await settled(s);
        await drag(s, 'slide-body-5', { dx: -40, steps: 10, interval: 30 });
        await settled(s);
        s.equal(await s.text('rest-log'), page.endsWith('loop') ? '2,3,4,5' : '2,3,4,5', `${page}: after a key, a wheel and a drag that settles back`);
        await s.press('button', 'Previous slide');
        await s.press('button', 'Previous slide');
        await settled(s);
        s.equal(await s.text('rest-log'), '2,3,4,5,4,3', `${page}: after two Previous presses`);
        await open(s, page);
        await settled(s);
        s.equal(await s.text('rest-log'), '', `${page}: on a visit back`);
      }
      await open(s, 'page-carousel-cancel');
      await settled(s);
      await s.press('button', 'Next slide');
      await drag(s, 'slide-body-1', { dx: -200 });
      await settled(s);
      s.equal(await s.text('rest-log'), '', 'refused changes complete nothing');
      await s.press('tab', 'Slide 3', { exact: true });
      await settled(s);
      s.equal(await s.text('rest-log'), '3', 'an accepted change after them');
    },
  },
  {
    name: 'Carousel dragging the slides with a mouse shows the next one, dragging back the previous one, and a short slow drag settles back',
    async run(s) {
      await open(s, 'page-carousel');
      await drag(s, 'slide-body-1', { dx: -40, steps: 10, interval: 30 });
      await expectShown(s, [0], 'after a short slow drag');
      s.equal(await last(s), '', 'no change after the short drag');
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [1], 'after a drag');
      s.equal([await last(s), await reason(s)], ['2', 'swipe'], 'the change a drag reported');
      await drag(s, 'slide-body-2', { dx: 200 });
      await expectShown(s, [0], 'after dragging back');
    },
  },
  {
    name: 'Carousel a mouse drag that the window losing focus or the pointer leaving the window cancels settles back to its page with no change',
    async run(s) {
      for (const end of ['blur', 'leave']) {
        await open(s, 'page-carousel');
        const box = await s.boxOf('slide-body-1');
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        for (const part of [0.25, 0.5, 0.75, 1]) { await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 180 * part, y, button: 'left', buttons: 1 }); await s.wait(32); }
        if (end === 'blur') await s.evaluate("void window.dispatchEvent(new Event('blur'))");
        else await s.evaluate(`void document.querySelector('[data-testid="slide-body-1"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: null, button: -1, buttons: 1, clientX: ${x - 180}, clientY: ${y} }))`);
        await settled(s);
        s.equal([await last(s), await reason(s)], ['', ''], `no change once the ${end} ends the drag`);
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x - 180, y, button: 'left', buttons: 0, clickCount: 1 });
        await settled(s);
        await expectShown(s, [0], `after the ${end} and the lift`);
        s.equal([await last(s), await reason(s)], ['', ''], `no change after the ${end} and the lift`);
      }
    },
  },
  {
    name: 'Carousel a fast flick moves one page, not more',
    async run(s) {
      await open(s, 'page-carousel');
      await drag(s, 'slide-body-1', { dx: -280, steps: 6, interval: 8 });
      await expectShown(s, [1], 'after a fast flick');
    },
  },
  {
    name: 'Carousel a drag that starts on a link does not follow it',
    async run(s) {
      await open(s, 'page-carousel');
      await s.evaluate(`(() => { window.__followed = []; document.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { window.__followed.push(a.getAttribute('href')); e.preventDefault(); } }, true); })()`);
      await drag(s, 'slide-link-1', { dx: -192 });
      await expectShown(s, [1], 'after the drag');
      s.equal(await s.evaluate('window.__followed'), [], 'links followed');
    },
  },
  {
    name: 'Carousel without dragging moves nothing on a drag',
    async run(s) {
      await open(s, 'page-carousel-no-drag');
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [0], 'after a drag');
      s.equal(await last(s), '', 'no change');
    },
  },
  {
    name: 'Carousel vertical pages with ArrowDown and ArrowUp, ignores ArrowRight, and drags up and down',
    async run(s) {
      await open(s, 'page-carousel-vertical');
      await s.focus('slide-link-1');
      await s.keyAtPage('ArrowDown');
      await expectShown(s, [1], 'after ArrowDown');
      await s.keyAtPage('ArrowUp');
      await expectShown(s, [0], 'after ArrowUp');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [0], 'after ArrowRight');
      await drag(s, 'slide-body-1', { dy: -90 });
      await expectShown(s, [1], 'after a drag up');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'Carousel a refused change stays on the page, a refused drag springs back, and a later accepted change goes through',
    async run(s) {
      await open(s, 'page-carousel-cancel');
      await s.press('button', 'Next slide');
      await expectShown(s, [0], 'after a refused Next');
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [0], 'after a refused drag');
      await s.press('tab', 'Slide 3', { exact: true });
      await expectShown(s, [2], 'after indicator 3');
      s.equal(await last(s), '3', 'the accepted change');
    },
  },
  {
    name: 'Carousel a horizontal wheel scrolls natively to the next slide and reports a scroll',
    async run(s) {
      await open(s, 'page-carousel');
      await wheel(s, 'slide-body-1', 220);
      await expectShown(s, [1], 'after the wheel');
      s.equal([await last(s), await reason(s)], ['2', 'scroll'], 'the change');
    },
  },
  {
    name: 'Carousel --carousel-progress on the root follows the slides',
    async run(s) {
      await open(s, 'page-carousel');
      s.equal(await progress(s), '0.0000', 'at first');
      await s.press('button', 'Next slide');
      await settled(s);
      s.equal(await progress(s), '0.2500', 'after Next');
      await s.press('tab', 'Slide 5', { exact: true });
      await settled(s);
      s.equal(await progress(s), '1.0000', 'on the last page');
    },
  },
  {
    name: 'Carousel indicators are a tablist named by its label, with the current page selected, and a press shows its page',
    async run(s) {
      await open(s, 'page-carousel');
      const list = await ax(s, 'featured-indicators');
      s.equal([list.role, list.name], ['tablist', 'Choose a slide'], 'the indicators');
      s.equal(await tabs(s), [['Slide 1', true], ['Slide 2', false], ['Slide 3', false], ['Slide 4', false], ['Slide 5', false]], 'at first');
      await s.press('button', 'Next slide');
      s.equal((await tabs(s)).slice(0, 2), [['Slide 1', false], ['Slide 2', true]], 'after Next');
      await s.press('tab', 'Slide 4', { exact: true });
      await expectShown(s, [3], 'after indicator 4');
      s.equal([await last(s), await reason(s)], ['4', 'item-press'], 'the change');
      s.equal(await s.attribute('featured-indicator-2', 'aria-controls'), 'featured-slide-1', 'indicator 2 controls its slide');
    },
  },
  {
    name: 'Carousel arrow keys move between indicators and show their page, wrapping, and the indicators are one Tab stop on the current page',
    async run(s) {
      await open(s, 'page-carousel');
      await s.focus('featured-next');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'featured-indicator-1', 'focus after Tab from Next');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'featured-indicator-2', 'focus after ArrowRight');
      await expectShown(s, [1], 'after ArrowRight');
      s.equal(await reason(s), 'list-navigation', 'the reason');
      for (const chord of ['Shift+ArrowRight', 'Control+ArrowRight', 'Alt+ArrowRight', 'Alt+Shift+ArrowRight']) await s.keyAtPage(chord);
      s.equal([await s.focusedId(), await last(s)], ['featured-indicator-2', '2'], 'focus and page after Shift, Control, Alt and Alt with Shift with ArrowRight');
      await s.keyAtPage('End');
      s.equal(await s.focusedId(), 'featured-indicator-5', 'focus after End');
      await expectShown(s, [4], 'after End');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'featured-indicator-1', 'focus after ArrowRight from the last');
      await expectShown(s, [0], 'after wrapping');
      await s.press('tab', 'Slide 3', { exact: true });
      await expectShown(s, [2], 'after indicator 3');
      await s.focus('featured-next');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'featured-indicator-3', 'the Tab stop');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'after', 'focus after the indicators');
    },
  },
  {
    name: 'Carousel right to left lays the next slide to the left, and Next, a drag to the right and ArrowLeft show it',
    async run(s) {
      await open(s, 'page-carousel-rtl');
      const [first, second] = [await s.boxOf('slide-link-1'), await s.boxOf('slide-link-2')];
      s.equal(second.x < first.x, true, 'the second slide lies left of the first');
      await s.press('button', 'Next slide');
      await expectShown(s, [1], 'after Next');
      s.equal(await last(s), '2', 'the change');
      await drag(s, 'slide-body-2', { dx: 200 });
      await expectShown(s, [2], 'after a drag to the right');
      await s.focus('slide-link-3');
      await s.keyAtPage('ArrowLeft');
      await expectShown(s, [3], 'after ArrowLeft');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [2], 'after ArrowRight');
      await s.focus('featured-indicator-3');
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), 'featured-indicator-4', 'focus after ArrowLeft on an indicator');
      await expectShown(s, [3], 'after ArrowLeft on an indicator');
    },
  },
  {
    name: 'Carousel right to left with three slides to a view pages from the right',
    async run(s) {
      await open(s, 'page-carousel-rtl-three');
      s.equal((await tabs(s)).length, 3, 'the indicators');
      await s.press('button', 'Next slide');
      await expectShown(s, [1, 2, 3], 'after Next');
      await s.press('tab', 'Slide 3', { exact: true });
      await expectShown(s, [2, 3, 4], 'after indicator 3');
      s.equal(await last(s), '3', 'the change');
    },
  },
  {
    name: 'Carousel rotates on its own past the last slide to the first, the play toggle stops it, and a stopped carousel rests where it was',
    async run(s) {
      await open(s, 'page-carousel-playing');
      s.equal(await s.attribute('featured-content', 'aria-live'), 'off', 'the content while rotating');
      const seen = [];
      for (let k = 0; k < 6; k += 1) {
        await s.wait(800);
        seen.push(await last(s));
      }
      s.equal(seen, ['2', '3', '4', '5', '1', '2'], 'the pages it moved to');
      s.equal(await reason(s), 'timeout', 'the reason');
      await s.press('button', 'Stop slide rotation');
      s.equal(await s.attribute('featured-content', 'aria-live'), 'polite', 'the content once stopped');
      await s.wait(2000);
      s.equal(await last(s), '2', 'the page after stopping');
      await expectShown(s, [1], 'once stopped');
    },
  },
  {
    name: 'Carousel with reduced motion pauses rotation and pages without smooth motion',
    async run(s) {
      await s.prefer({ 'prefers-reduced-motion': 'reduce' });
      try {
        await open(s, 'page-carousel-playing');
        await s.wait(1600);
        s.equal(await last(s), '', 'rotation does not advance under reduced motion');
        await expectShown(s, [0], 'still on slide 1 under reduced motion');
        await s.press('button', 'Next slide');
        s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="featured-viewport"]')).scrollBehavior`), 'auto', 'scroll-behavior stays auto under reduced motion');
        await expectShown(s, [1], 'after Next under reduced motion');
      } finally {
        await s.prefer({ 'prefers-reduced-motion': 'no-preference' });
      }
    },
  },
  {
    name: 'Carousel looping: Next on the last slide shows the first, Previous on the first the last, and neither is ever disabled',
    async run(s) {
      await open(s, 'page-carousel-loop');
      s.equal([await s.attribute('featured-previous', 'aria-disabled'), await s.attribute('featured-next', 'aria-disabled')], ['false', 'false'], 'at first');
      await s.press('button', 'Previous slide');
      await expectShown(s, [4], 'after Previous on the first slide');
      s.equal(await last(s), '5', 'the change');
      for (let k = 0; k < 5; k += 1) {
        await s.press('button', 'Next slide');
        await expectShown(s, [k], `after Next ${k + 1}`);
      }
      s.equal(await last(s), '5', 'the last change');
    },
  },
  {
    name: 'Carousel looping: Next on the last slide carries on the same way to the first, and quick presses keep going forward round past the last',
    async run(s) {
      await open(s, 'page-carousel-loop');
      await s.press('button', 'Previous slide');
      await expectShown(s, [4], 'after Previous');
      let backward = await watchBackward(s);
      await s.press('button', 'Next slide');
      await expectShown(s, [0], 'after Next from the last slide');
      s.equal((await backward()) < 12, true, 'the slides never ran back');
      backward = await watchBackward(s);
      for (let k = 0; k < 7; k += 1) await s.tap('featured-next');
      await expectShown(s, [2], 'after seven quick presses');
      s.equal(await last(s), '3', 'the change');
      s.equal((await backward()) < 12, true, 'the slides never ran back during the presses');
    },
  },
  {
    name: 'Carousel looping: a mouse drag back from the first slide shows the last',
    async run(s) {
      await open(s, 'page-carousel-loop');
      await drag(s, 'slide-body-1', { dx: 200 });
      await expectShown(s, [4], 'after a drag back');
      s.equal(await last(s), '5', 'the change');
    },
  },
  {
    name: 'Carousel looping with three slides to a view shows the last slide before the first',
    async run(s) {
      await open(s, 'page-carousel-loop-three');
      await s.press('button', 'Previous slide');
      await expectShown(s, [4, 0, 1], 'after Previous');
      s.equal(await last(s), '5', 'the change');
      await s.press('button', 'Next slide');
      await s.press('button', 'Next slide');
      await expectShown(s, [1, 2, 3], 'after two Nexts');
    },
  },
  {
    name: 'Carousel looping vertical carousel drags down from the first slide to the last',
    async run(s) {
      await open(s, 'page-carousel-loop-vertical');
      await drag(s, 'slide-body-1', { dy: 120 });
      await expectShown(s, [4], 'after a drag down');
    },
  },
  {
    name: 'Carousel looping right to left drags left from the first slide to the last',
    async run(s) {
      await open(s, 'page-carousel-loop-rtl');
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [4], 'after a drag left');
      s.equal(await last(s), '5', 'the change');
    },
  },
  {
    name: 'Carousel looping: a wheel back from the first slide scrolls natively to the last, and --carousel-progress goes round',
    async run(s) {
      await open(s, 'page-carousel-loop');
      await settled(s);
      s.equal(await progress(s), '0.0000', 'at first');
      await wheel(s, 'slide-body-1', -220);
      await expectShown(s, [4], 'after the wheel');
      s.equal([await last(s), await reason(s)], ['5', 'scroll'], 'the change');
      s.equal(await progress(s), '0.8000', 'progress on the last page');
    },
  },
  {
    name: 'Carousel that starts on page 3 exposes and lets Tab reach only that slide',
    async run(s) {
      await open(s, 'page-carousel-page-3');
      await settled(s);
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slide-link-3', 'focus after Tab from Before');
      s.equal((await s.elements()).filter((e) => e.role === 'group').map((e) => e.name), ['3 of 5'], 'the slides exposed');
    },
  },
  {
    name: 'Carousel a text field in a slide keeps its arrow keys once its caller stops them going further',
    async run(s) {
      await open(s, 'page-carousel');
      await s.press('button', 'Next slide');
      await s.press('button', 'Next slide');
      await expectShown(s, [2], 'on the third slide');
      await s.type('gift-note', 'Happy birthday');
      await s.keyAtPage('ArrowLeft');
      await expectShown(s, [2], 'after ArrowLeft in the field');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [2], 'after ArrowRight in the field');
      s.equal([await last(s), await s.focusedId(), await s.value('gift-note')], ['3', 'gift-note', 'Happy birthday'], 'the page, the focus and the text');
    },
  },
  {
    name: 'Carousel keeps the current slide in view when the slides change size, and its indicators follow the new page count',
    async run(s) {
      await open(s, 'page-carousel-three');
      await s.press('button', 'Next slide');
      await s.press('button', 'Next slide');
      await expectShown(s, [2, 3, 4], 'on the last page');
      s.equal((await tabs(s)).length, 3, 'indicators before');
      await s.tap('widen');
      await expectShown(s, [2], 'after the slides widen');
      s.equal((await tabs(s)).length, 5, 'indicators after');
      s.equal(await last(s), '3', 'no change was reported');
    },
  },
  {
    name: 'Carousel lays out and pages by its own direction, also once the page around it turns after it mounts',
    async run(s) {
      await open(s, 'page-carousel');
      await s.tap('turn');
      await settled(s);
      const [first, second] = [await s.boxOf('slide-link-1'), await s.boxOf('slide-link-2')];
      s.equal(second.x > first.x, true, 'the second slide still lies right of the first');
      await s.press('button', 'Next slide');
      await expectShown(s, [1], 'after Next');
      await drag(s, 'slide-body-2', { dx: -200 });
      await expectShown(s, [2], 'after a drag to the left');
      await open(s, 'page-carousel-rtl');
      await s.tap('turn');
      await settled(s);
      await s.press('button', 'Next slide');
      await expectShown(s, [1], 'right to left, after Next');
      await drag(s, 'slide-body-2', { dx: 200 });
      await expectShown(s, [2], 'right to left, after a drag to the right');
    },
  },
  {
    name: 'Carousel reports each change once and asks nothing for a press that changes nothing',
    async run(s) {
      await open(s, 'page-carousel');
      await s.press('tab', 'Slide 1', { exact: true });
      s.equal(await s.text('asks'), '0', 'after pressing the current indicator');
      await drag(s, 'slide-body-1', { dx: -200 });
      await settled(s);
      s.equal([await s.text('asks'), await last(s)], ['1', '2'], 'after a drag');
      await s.press('button', 'Next slide');
      await settled(s);
      s.equal([await s.text('asks'), await last(s)], ['2', '3'], 'after Next');
      await wheel(s, 'slide-body-3', 220);
      await settled(s);
      s.equal([await s.text('asks'), await last(s)], ['3', '4'], 'after a wheel');
    },
  },
  {
    name: 'Carousel a refused change is not committed by a later measurement or scroll',
    async run(s) {
      await open(s, 'page-carousel-cancel');
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [0], 'after a refused drag');
      await s.tap('widen');
      await expectShown(s, [0], 'after a measurement');
      await wheel(s, 'slide-body-1', 0, 30);
      await expectShown(s, [0], 'after a vertical wheel');
      s.equal([await last(s), await s.attribute('featured-indicator-1', 'aria-selected')], ['', 'true'], 'the page');
      await s.press('button', 'Next slide');
      await expectShown(s, [0], 'after a refused Next');
      await s.press('tab', 'Slide 3', { exact: true });
      await expectShown(s, [2], 'after an accepted change');
    },
  },
  {
    name: 'Carousel the play toggle stops and starts rotation, and its name says which',
    async run(s) {
      await open(s, 'page-carousel-playing-fast');
      await s.press('button', 'Stop slide rotation');
      const stopped = await last(s);
      await s.wait(700);
      s.equal([await last(s), (await s.named('button', 'Start slide rotation')).length], [stopped, 1], 'once stopped');
      await s.press('button', 'Start slide rotation');
      s.equal((await s.named('button', 'Stop slide rotation')).length, 1, 'the toggle once started');
      await s.hover('after');
      await s.wait(700);
      s.equal((await last(s)) !== stopped, true, 'it rotates again');
    },
  },
  {
    name: 'Carousel hovering pauses rotation and leaving resumes it, keeping the time left on the page',
    async run(s) {
      await open(s, 'page-carousel-playing-fast');
      await s.hover('featured-viewport');
      const paused = await last(s);
      await s.wait(700);
      s.equal([await last(s), (await s.named('button', 'Stop slide rotation')).length], [paused, 1], 'while hovered');
      await s.hover('after');
      await s.wait(120);
      s.equal(await last(s), paused, 'just after leaving');
      await s.wait(100);
      s.equal(await last(s), '2', 'once the time left has passed');
    },
  },
  {
    name: 'Carousel keyboard focus moving in stops rotation, and pressing Next stops it with the same reason',
    async run(s) {
      await open(s, 'page-carousel-playing-fast');
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'featured-toggle', 'focus after Tab');
      const stopped = await last(s);
      await s.wait(700);
      s.equal([await last(s), (await s.named('button', 'Start slide rotation')).length], [stopped, 1], 'after focus moved in');
      await open(s, 'page-carousel-playing-fast');
      await s.press('button', 'Next slide');
      s.equal((await s.named('button', 'Start slide rotation')).length, 1, 'after Next');
      s.equal(await reason(s), 'next-press', 'the reason');
    },
  },
  {
    name: 'Carousel a press or a touch tap inside a rotating carousel does not stop it the way keyboard focus does, and Tab between its parts after a press does not either',
    async run(s) {
      await open(s, 'page-carousel-playing-fast');
      await s.press('button', 'Stop slide rotation');
      await s.press('button', 'Start slide rotation');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slide-link-1', 'focus after Tab from the toggle');
      await s.hover('after');
      await s.wait(700);
      s.equal((await s.named('button', 'Stop slide rotation')).length, 1, 'still rotating');
      await open(s, 'page-carousel-playing-fast');
      await s.touchTap('featured-previous');
      await s.wait(100);
      s.equal([(await s.named('button', 'Stop slide rotation')).length, await s.text('played-why')], [1, ''], 'after a touch tap on Previous');
    },
  },
  {
    name: 'Carousel pauses rotation while it is out of view and while the page is hidden',
    async run(s) {
      await open(s, 'page-carousel-playing-below');
      await s.wait(900);
      s.equal(await last(s), '', 'out of view');
      await s.evaluate(`document.querySelector('[data-testid="featured"]').scrollIntoView({ block: 'center' })`);
      await s.wait(400);
      s.equal(await last(s) !== '', true, 'rotating once in view');
      await s.prefer({ 'visibility-state': 'hidden' });
      const at = await last(s);
      await s.wait(900);
      s.equal(await last(s), at, 'while the page is hidden');
      await s.prefer({ 'visibility-state': 'visible' });
      await s.wait(400);
      s.equal(await last(s) !== at, true, 'once the page shows again');
    },
  },
  {
    name: 'Carousel parts build and run around a caller whose actions are named text, key, value, next, item, index, e, id, open, query, sizes, top and left',
    async run(s) {
      await open(s, 'page-carousel-names');
      await s.wait(100);
      await s.press('button', 'Next named');
      await settled(s);
      s.equal(await s.text('heard'), 'rested 2', 'after Next');
      await s.press('button', 'Toggle');
      s.equal(await s.text('heard'), 'toggle-press', 'after the toggle');
    },
  },
  {
    name: 'Carousel pages, snap areas, loop tracks and rotations, slides in view, drags and their releases, keys and the rotation timer follow upstream over every case in the recorded corpus',
    async run(s) {
      await open(s, 'page-carousel-corpus');
      const misses = await replayCorpus(s, CORPUS.rows);
      s.equal([misses.length, misses.slice(0, 5)], [0, []], `cases that differ from upstream of ${CORPUS.rows.length}`);
    },
  },
  {
    name: 'Carousel kitchen sink cards render under one for over data, and in each Next and its first indicator page it, except at its end and where its caller refuses',
    async run(s) {
      await open(s, 'page-carousel-kitchen');
      await settled(s);
      const ids = ['default', 'three', 'peek', 'end', 'vertical', 'rtl', 'widths', 'per-page', 'auto', 'loop', 'default-page', 'skip-snaps', 'drag-free', 'no-drag', 'playing', 'playing-loop', 'stopped', 'controlled', 'controller', 'cancel', 'outside', 'links'];
      const selected = (id) => s.evaluate(`[...document.querySelectorAll('[data-testid^="${id}-indicator-"]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => Number(t.dataset.testid.split('-').pop()))`);
      for (const id of ids) {
        await s.boxOf(`${id}-next`);
        await s.hover(`${id}-viewport`);
        const before = await selected(id);
        s.equal(before.length, 1, `${id}: one indicator selected`);
        const atEnd = (await s.attribute(`${id}-next`, 'aria-disabled')) === 'true';
        await s.tap(`${id}-next`);
        await s.wait(400);
        s.equal(await selected(id), [atEnd || id === 'cancel' ? before[0] : before[0] + 1], `${id}: after Next`);
        if (id === 'cancel') continue;
        await s.tap(`${id}-indicator-1`);
        await s.wait(400);
        s.equal(await selected(id), [1], `${id}: after the first indicator`);
      }
      for (const control of ['previous', 'next', '4']) await s.tap(`controller-control-${control}`);
      await s.wait(400);
      s.equal(await selected('controller'), [4], 'the controller card after its buttons');
    },
  },
  {
    name: 'Carousel thumbnail strip follows the gallery: arrow keys on the gallery press the thumbnail of the page shown and bring it wholly into the strip',
    async run(s) {
      await open(s, 'page-carousel-examples');
      await settled(s);
      await s.focus('photos-viewport');
      for (let k = 0; k < 5; k += 1) await s.keyAtPage('ArrowRight');
      await settled(s);
      s.equal(await s.attribute('thumb-6', 'aria-pressed'), 'true', 'Harbor pressed');
      s.equal(await s.evaluate(`(() => { const b = document.querySelector('[data-testid="thumb-6"]').getBoundingClientRect(); const v = document.querySelector('[data-testid="thumbs-viewport"]').getBoundingClientRect(); return b.left >= v.left - 1 && b.right <= v.right + 1; })()`), true, 'Harbor wholly inside the strip');
      await s.tap('thumb-5');
      await expectShown(s, [4], 'the gallery after pressing a thumbnail', 'photos');
    },
  },
  {
    name: 'Carousel parts take their state from the caller: a render example whose Next becomes a gallery link at the end hands that link focus from Next, and slides say whether they show',
    async run(s) {
      await open(s, 'page-carousel-examples');
      await settled(s);
      s.equal(await s.text('render-hint-1'), '1 / 6 · showing', 'the first slide\'s hint');
      await s.focus('render-next');
      for (let k = 0; k < 5; k += 1) await s.keyFocused('render-next', 'Enter');
      await settled(s);
      s.equal(await s.focusedId(), 'render-gallery', 'focus at the end');
      s.equal([await s.text('render-hint-6'), await s.text('render-hint-1')], ['6 / 6 · showing', '1 / 6'], 'the hints at the end');
    },
  },
  {
    name: 'Carousel progress example rests on the slide Next showed, and its bar follows --carousel-progress',
    async run(s) {
      await open(s, 'page-carousel-examples');
      await settled(s);
      await s.tap('progress-next');
      await settled(s);
      s.equal(await s.text('progress-log'), 'Rested on slide 2', 'the log');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="progress"]')).getPropertyValue('--carousel-progress').trim()`), '0.2500', 'the progress variable');
      s.equal(await s.evaluate(`Math.round(document.querySelector('[data-testid="progress-bar"]').getBoundingClientRect().width)`), 75, 'the bar');
    },
  },
  {
    name: 'Carousel app bundle holds every pattern the plain carousel bundle check scans for: the rotation, play toggle, indicator and loop reasons, roles and boxes',
    async run(s) {
      const source = await s.evaluate(`(async () => { const url = [...document.scripts].map((x) => x.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
      const patterns = ['`timeout`', '`focus-in`', '`toggle-press`', '`item-press`', '`tablist`', '-recentering', '-turning'];
      s.equal(patterns.filter((pattern) => !source.includes(pattern)), [], 'patterns missing from a bundle that holds those parts');
    },
  },
  {
    name: 'Carousel slides snap natively: one slide a page snaps each slide by the alignment with scroll-snap-stop always, pages of several snap at their first slide, and once a page holds one slide every slide snaps again',
    async run(s) {
      const snaps = () => s.evaluate(`[...document.querySelectorAll('[data-testid^="featured-slide-"]')].map((el) => [getComputedStyle(el).scrollSnapAlign, getComputedStyle(el).scrollSnapStop])`);
      await open(s, 'page-carousel-center');
      await settled(s);
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="featured-viewport"]')).scrollSnapType`), 'x mandatory', 'the viewport');
      s.equal((await snaps())[0], ['center', 'always'], 'a centered slide');
      await open(s, 'page-carousel-two-pages');
      await settled(s);
      s.equal((await snaps()).map(([align]) => align), ['start', 'none', 'start', 'none', 'start'], 'pages of two');
      await s.tap('one-per-page');
      await settled(s);
      s.equal((await snaps()).map(([align]) => align), ['start', 'start', 'start', 'start', 'start'], 'once a page holds one slide');
      await open(s, 'page-carousel-skip');
      await settled(s);
      s.equal((await snaps())[1], ['none', 'normal'], 'a slide that is no page\'s first, passing over snaps');
    },
  },
  {
    name: 'Carousel helpers page before measuring, step freely forward and to the first page, report no progress, clamp a set page, and leave rotation running',
    async run(s) {
      await open(s, 'page-carousel-helpers');
      s.equal(await s.text('helpers-fresh'), '2 1 1 true false 0 0', 'an unmeasured carousel');
      s.equal(await s.text('helpers-loop'), 'true false', 'an unmeasured looping carousel');
      s.equal(await s.text('helpers-playing'), 'true 3 1', 'rotation, and set pages clamped');
    },
  },
  {
    name: 'Carousel paging by the user stops rotation, reporting the same reason to the rotation change before the page change',
    async run(s) {
      await open(s, 'page-carousel-playing-fast');
      await s.press('button', 'Next slide');
      await settled(s);
      s.equal([await s.text('played-why'), await reason(s)], ['false next-press', 'next-press'], 'the changes');
      s.equal([await s.attribute('featured-indicator-2', 'aria-selected'), (await s.named('button', 'Start slide rotation')).length], ['true', 1], 'a caller that keeps every record ends on the new page, stopped');
      await expectShown(s, [1], 'after Next');
    },
  },
  {
    name: 'Carousel with an orientation that is neither horizontal nor vertical lays out and pages horizontally',
    async run(s) {
      await open(s, 'page-carousel-typo');
      await settled(s);
      const [first, second] = [await s.boxOf('slide-link-1'), await s.boxOf('slide-link-2')];
      s.equal(second.x > first.x, true, 'the second slide lies to the right');
      await s.focus('slide-link-1');
      await s.keyAtPage('ArrowRight');
      await expectShown(s, [1], 'after ArrowRight');
    },
  },
  {
    name: 'Carousel has no accessibility findings on its first and last slides, three to a view, vertical, rotating with its play toggle and with focus on an indicator',
    async run(s) {
      for (const page of ['page-carousel', 'page-carousel-page-5', 'page-carousel-three', 'page-carousel-vertical', 'page-carousel-playing']) {
        await open(s, page);
        await settled(s);
        s.equal(await s.findings(), [], `findings on ${page}`);
      }
      await open(s, 'page-carousel');
      await s.focus('featured-indicator-1');
      await s.keyAtPage('ArrowRight');
      await settled(s);
      s.equal(await s.findings(), [], 'findings with focus on an indicator');
    },
  },
  {
    name: 'Carousel exposes upstream\'s tree: the named region holds the slide in view with its text and link, Previous disabled, Next, and the tablist whose selected tab controls that slide',
    async run(s) {
      await open(s, 'page-carousel');
      await settled(s);
      const all = await s.elements();
      const region = all.find((e) => e.testId === 'featured' && e.via === 'self');
      const inside = (e) => { for (let p = e; p; p = all.find((q) => q.i === p.parent)) if (p.i === region.i) return true; return false; };
      const rows = all.filter((e) => e !== region && inside(e) && ['group', 'link', 'button', 'tablist', 'tab', 'StaticText', 'text'].includes(e.role) && e.name).map((e) => [e.role, e.name, ...(e.states.disabled ? ['disabled'] : []), ...(e.states.selected ? ['selected'] : [])]);
      s.equal(rows.filter(([role]) => role !== 'StaticText' && role !== 'text'), [['group', '1 of 5'], ['link', 'View desk lamp'], ['button', 'Previous slide', 'disabled'], ['button', 'Next slide'], ['tablist', 'Choose a slide'], ['tab', 'Slide 1', 'selected'], ['tab', 'Slide 2'], ['tab', 'Slide 3'], ['tab', 'Slide 4'], ['tab', 'Slide 5']], 'the tree');
      s.equal([region.role, region.name], ['region', 'Featured products'], 'the region');
      s.equal([await s.attribute('featured-indicator-1', 'aria-controls'), await s.attribute('featured-previous', 'aria-controls'), await s.attribute('featured-next', 'aria-controls')], ['featured-slide-0', 'featured-content', 'featured-content'], 'what the tab and the buttons control');
      await s.press('button', 'Next slide');
      await settled(s);
      s.equal((await s.elements()).filter((e) => e.role === 'group').map((e) => e.name), ['2 of 5'], 'the slide named after Next');
    },
  },
  {
    name: 'WebKit: Carousel pages with Next, a mouse drag and arrow keys, scrolling smoothly on the real clock, and loops seamlessly',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const shownIn = (page) => page.evaluate(() => { const port = document.querySelector('[data-testid="featured-viewport"]').getBoundingClientRect(); return [...document.querySelectorAll('[data-testid^="featured-slide-"]')].map((el, i) => { const r = el.getBoundingClientRect(); return r.left >= port.left - 1 && r.right <= port.right + 1 ? i : -1; }).filter((i) => i >= 0); });
      const page = await pageAt('page-carousel', { clock: 'real' });
      await page.waitForTimeout(300);
      await page.locator('[data-testid="featured-next"]').click();
      await page.waitForTimeout(900);
      equal(await shownIn(page), [1], 'after Next');
      const box = await page.locator('[data-testid="slide-body-2"]').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      for (let k = 1; k <= 12; k += 1) await page.mouse.move(box.x + box.width / 2 - (200 * k) / 12, box.y + box.height / 2);
      await page.mouse.up();
      await page.waitForTimeout(900);
      equal(await shownIn(page), [2], 'after a drag');
      await page.locator('[data-testid="slide-link-3"]').focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(900);
      equal([await shownIn(page), await page.locator('[data-testid="last-action"]').textContent()], [[3], '4'], 'after ArrowRight');
      const loop = await pageAt('page-carousel-loop', { clock: 'real' });
      await loop.waitForTimeout(300);
      await loop.locator('[data-testid="featured-previous"]').click();
      await loop.waitForTimeout(900);
      equal(await shownIn(loop), [4], 'looping, after Previous on the first slide');
      await loop.locator('[data-testid="featured-next"]').click();
      await loop.waitForTimeout(900);
      equal(await shownIn(loop), [0], 'looping, after Next on the last slide');
    },
  },
  {
    name: 'Carousel page sized in rem has no layout finding at the largest text size, with its slide in view, its buttons and its indicators wrapping',
    async run(s) {
      await open(s, 'page-carousel-roomy');
      await settled(s);
      s.equal(await s.largestText('the carousel page'), [], 'largest text size findings on the carousel page');
    },
  },
  {
    name: 'Carousel indicators of a vertical right-to-left carousel move with the arrows mirrored',
    async run(s) {
      await open(s, 'page-carousel-vertical-rtl');
      await settled(s);
      await s.focus('featured-indicator-2');
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), 'featured-indicator-3', 'focus after ArrowLeft');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'featured-indicator-2', 'focus after ArrowRight');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), 'featured-indicator-3', 'focus after ArrowDown');
    },
  },
  {
    name: 'Carousel a mouse drag after a finger tap still pages, and a slide that holds focus stays live while it scrolls out of view',
    async run(s) {
      await open(s, 'page-carousel');
      await settled(s);
      const box = await s.boxOf('slide-body-1');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 30, y: box.y + box.height - 6 }] });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await settled(s);
      await drag(s, 'slide-body-1', { dx: -200 });
      await expectShown(s, [1], 'after a mouse drag that followed a tap');
      s.equal([await last(s), await reason(s)], ['2', 'swipe'], 'the drag\'s change');
      await s.focus('slide-link-2');
      await s.evaluate(`document.querySelector('[data-testid="featured-viewport"]').scrollLeft = 600`);
      await settled(s);
      s.equal([await s.focusedId(), await s.attribute('featured-slide-1', 'inert'), await last(s)], ['slide-link-2', null, '3'], 'the focused slide after a scroll took it out of view');
    },
  },
  {
    name: 'Carousel focus moving by Tab inside a rotating carousel, after a key started it, does not stop rotation',
    async run(s) {
      await open(s, 'page-carousel-toggle');
      await settled(s);
      await s.focus('featured-toggle');
      await s.keyFocused('featured-toggle', 'Enter');
      s.equal((await s.named('button', 'Stop slide rotation')).length, 1, 'rotating after Enter');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slide-link-1', 'focus after Tab');
      await s.wait(700);
      s.equal([(await s.named('button', 'Stop slide rotation')).length, (await last(s)) !== ''], [1, true], 'still rotating after Tab moved focus inside it');
    },
  },
  {
    name: 'WebKit: Carousel two arrow keys pressed 20 ms apart while its smooth scroll runs land two pages back with no change of its own scroll taken for the person\'s',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-carousel', { clock: 'real' });
      await page.waitForTimeout(500);
      const results = [];
      for (let trial = 0; trial < 6; trial += 1) {
        await page.locator('[data-testid="show-four"]').click();
        await page.waitForTimeout(1200);
        await page.locator('[data-testid="slide-link-4"]').focus();
        const asks = Number(await page.locator('[data-testid="asks"]').textContent());
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(20);
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(1500);
        results.push([await page.locator('[data-testid="last-action"]').textContent(), await page.locator('[data-testid="last-reason"]').textContent(), Number(await page.locator('[data-testid="asks"]').textContent()) - asks]);
      }
      equal(results, Array(6).fill(['2', 'list-navigation', 2]), 'each trial\'s page, reason and number of changes');
    },
  },
  {
    name: 'Carousel of one page that rotates never asks to move or reports a change',
    async run(s) {
      await open(s, 'page-carousel-one');
      await s.wait(1000);
      s.equal(await s.text('solo-heard'), '0 1 true', 'changes, completions and rotations heard, the page count and rotation');
    },
  },
  {
    name: 'WebKit: Carousel reports each change only once its slide has come to rest in place, also after keys back and forth and after a change and its reversal mid-scroll, in a plain and a looping carousel',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      for (const which of ['page-carousel', 'page-carousel-loop']) {
        const page = await pageAt(which, { clock: 'real' });
        await page.waitForTimeout(600);
        await page.evaluate(() => {
          window.__rests = [];
          const log = document.querySelector('[data-testid="rest-log"]');
          let seen = 0;
          new MutationObserver(() => {
            const pages = log.textContent.split(',').filter((x) => x !== '');
            for (const p of pages.slice(seen)) {
              const port = document.querySelector('[data-testid="featured-viewport"]').getBoundingClientRect();
              const slide = document.querySelector(`[data-testid="featured-slide-${Number(p) - 1}"]`).getBoundingClientRect();
              window.__rests.push([Number(p), Math.round(slide.left - port.left)]);
            }
            seen = pages.length;
          }).observe(log, { childList: true, characterData: true, subtree: true });
        });
        await page.locator('[data-testid="featured-next"]').click();
        await page.waitForTimeout(800);
        await page.locator('[data-testid="featured-next"]').click();
        await page.waitForTimeout(800);
        for (let k = 0; k < 6; k += 1) {
          await page.locator('[data-testid="featured-viewport"]').focus();
          await page.keyboard.press(k % 2 ? 'ArrowRight' : 'ArrowLeft');
          await page.waitForTimeout(600);
        }
        await page.waitForTimeout(400);
        await page.evaluate(() => document.querySelector('[data-testid="featured-next"]').click());
        await page.waitForTimeout(35);
        await page.evaluate(() => document.querySelector('[data-testid="featured-previous"]').click());
        await page.waitForTimeout(1200);
        const rests = await page.evaluate(() => window.__rests);
        equal(rests.map(([p]) => p), [2, 3, 2, 3, 2, 3, 2, 3, 3], `${which}: the pages reported`);
        equal(rests.filter(([, at]) => Math.abs(at) > 1), [], `${which}: reports made while the slide was still away from its place`);
        await page.context().close();
      }
    },
  },
];
