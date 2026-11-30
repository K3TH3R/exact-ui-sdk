import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./viewport-corpus.json', import.meta.url), 'utf8'));
const tokens = (text) => String(text).split(/([,;|:()]|px)/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && token !== '' && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const answered = async ({ tap, evaluate }, rows) => {
  await tap('page-viewport-corpus');
  const answers = [];
  for (let at = 0; at < rows.length; at += 100) {
    const chunk = rows.slice(at, at + 100);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="viewport-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
    answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
  }
  return answers;
};
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : extra.button ?? 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, modifiers: extra.modifiers ?? 0 });
const press = async ({ carrierCall, wait }, x, y, extra) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y, extra); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, extra) => { await mouse(carrierCall, 'mouseReleased', x, y, extra); await wait(20); };
const touch = async ({ carrierCall, wait }, type, points) => { await carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points }); await wait(30); };
const wheel = async ({ carrierCall, wait }, x, y, deltaX, deltaY, modifiers = 0) => { await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY, modifiers }); await wait(40); };
const KEYS = { '+': 187, '-': 189, 0: 48, ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38, Tab: 9, Enter: 13 };
const key = async ({ carrierCall, wait }, k, modifiers = 0) => { await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: KEYS[k], modifiers }); await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEYS[k], modifiers }); await wait(30); };
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="viewport-announcements-polite"]')?.textContent ?? ''`); };
const view = async ({ text }, id = 'viewport-view') => (await text(id)).split(',').map(Number);
const near = (a, b, within = 0.5) => Math.abs(a - b) <= within;
const exact = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const inside = (box, frame, pad = 0) => box.x >= frame.x + pad - 0.5 && box.y >= frame.y + pad - 0.5 && box.x + box.width <= frame.x + frame.width - pad + 0.5 && box.y + box.height <= frame.y + frame.height - pad + 0.5;

export default [
  {
    name: 'Viewport a drag on empty space pans the world with the pointer and asks once a move, and a press on a sight pans nothing',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-viewport');
      const frame = await boxOf('board');
      const start = await boxOf('board-sight-Harbour');
      const [x, y] = [frame.x + 380, frame.y + 280];
      await press(t, x, y);
      await moveTo(t, x - 30, y - 10);
      await moveTo(t, x - 60, y - 30);
      const moving = await boxOf('board-sight-Harbour');
      equal([moving.x - start.x, moving.y - start.y], [-60, -30], 'the world follows the pointer from the press');
      await lift(t, x - 60, y - 30);
      equal([await text('viewport-view'), await text('viewport-changes')], ['-60,-30,1', '2 drag drag'], 'one change a move, each a drag');
      const sight = await boxOf('board-sight-Harbour');
      equal(sight.x > frame.x && sight.y > frame.y, true, 'Harbour is in view');
      await press(t, sight.x + 10, sight.y + 10);
      await moveTo(t, sight.x + 80, sight.y + 60);
      await lift(t, sight.x + 80, sight.y + 60);
      equal(await text('viewport-changes'), '2 drag drag', 'a drag that starts on a sight pans nothing');
      await press(t, x, y, { button: 'right' });
      await moveTo(t, x + 50, y);
      await lift(t, x + 50, y, { button: 'right' });
      equal(await text('viewport-changes'), '2 drag drag', 'a right button pans nothing');
    },
  },
  {
    name: 'Viewport the wheel pans without scrolling the page, and Control with the wheel zooms about the pointer, keeping the canvas point under it',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-viewport');
      const frame = await boxOf('board');
      await wheel(t, frame.x + 100, frame.y + 100, 10, 30);
      equal([await text('viewport-view'), await evaluate('window.scrollY')], ['-10,-30,1', 0], 'the wheel pans by its deltas and the page stays put');
      const before = await boxOf('board-sight-Harbour');
      const at = [before.x + 5, before.y + 5];
      await wheel(t, at[0], at[1], 0, -20, 2);
      const [, , zoom] = await view(t);
      equal(near(zoom, Math.exp(0.2), 1e-9), true, `Control with the wheel zooms by e^(0.2), ${zoom}`);
      const after = await boxOf('board-sight-Harbour');
      equal([near(after.x + 5 * zoom, at[0], 0.02), near(after.y + 5 * zoom, at[1], 0.02)], [true, true], `the point under the pointer stays under it (${after.x + 5 * zoom}, ${after.y + 5 * zoom} for ${at})`);
      equal(await text('viewport-changes'), '2 wheel wheel', 'one change a wheel turn');
      await wheel(t, at[0], at[1], 0, -100000, 2);
      equal((await view(t))[2] <= 4, true, 'the zoom stops at 4');
    },
  },
  {
    name: 'Viewport +, - and 0 zoom about the centre and announce the zoom the caller keeps once each, and a locked view announces nothing',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-viewport');
      const frame = await t.boxOf('board');
      await focus('board');
      await key(t, '+');
      equal([await text('viewport-view'), await heard(t), await text('viewport-says')], [`${-(frame.width / 2) * 0.25},${-(frame.height / 2) * 0.25},1.25`, 'Zoom 125%', '1'], '+ zooms by 1.25 about the centre and says so once');
      await key(t, '-');
      equal([await text('viewport-view'), await heard(t)], ['0,0,1', 'Zoom 100%'], '- zooms back by 0.8');
      await key(t, '+');
      await key(t, '0');
      equal([await text('viewport-view'), await text('viewport-says')], ['0,0,1', '4'], '0 goes back to 100%');
      await key(t, '0');
      equal(await text('viewport-says'), '4', '0 at 100% changes nothing and says nothing');
      await tap('viewport-lock');
      await focus('board');
      await key(t, '+');
      equal([await text('viewport-view'), await heard(t) === 'Zoom 100%', await text('viewport-says'), await text('viewport-changes')], ['0,0,1', true, '4', '5 zoom-key zoom-key zoom-key zoom-key zoom-key'], 'a zoom the caller refuses is asked once and announces nothing');
      await key(t, '+', 2);
      equal(await text('viewport-changes'), '5 zoom-key zoom-key zoom-key zoom-key zoom-key', 'Control with + is left to the browser');
    },
  },
  {
    name: 'Viewport arrows pan the focused board by 40 px, a sight\'s arrows do not, and Tab to a sight out of view brings it into view with the least pan',
    async run(t) {
      const { tap, boxOf, text, focus, focusedId, equal } = t;
      await tap('page-viewport');
      await focus('board');
      await key(t, 'ArrowRight');
      await key(t, 'ArrowDown');
      equal(await text('viewport-view'), '-40,-40,1', 'ArrowRight and ArrowDown move the view right and down');
      await key(t, 'ArrowLeft');
      await key(t, 'ArrowUp');
      equal(await text('viewport-view'), '0,0,1', 'ArrowLeft and ArrowUp move it back');
      await focus('board-sight-Lighthouse');
      await key(t, 'ArrowRight');
      equal(await text('viewport-view'), '0,0,1', 'an arrow on a sight pans nothing');
      await key(t, 'Tab');
      await key(t, 'Tab');
      equal(await focusedId(), 'board-sight-Mill', 'Tab reached Mill, out of view to the right');
      const frame = await boxOf('board');
      equal(inside(await boxOf('board-sight-Mill'), frame, 15), true, 'Mill is in view with 16 px around it');
      equal((await text('viewport-changes')).endsWith('focus-in'), true, 'the pan reports focus-in');
      const [x] = await view(t);
      const mill = await boxOf('board-sight-Mill');
      equal(near(mill.x + mill.width, frame.x + frame.width - 16, 0.5), true, `the least pan puts Mill 16 px from the right edge (x ${x})`);
    },
  },
  {
    name: 'Viewport Fit shows every sight, Zoom in and Pan right act from code, and Reset view puts the world back',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-viewport');
      await tap('viewport-fit');
      const frame = await boxOf('board');
      const all = await Promise.all(['Lighthouse', 'Harbour', 'Mill', 'Tower', 'Quarry'].map((k) => boxOf(`board-sight-${k}`)));
      equal(all.map((b) => inside(b, frame, 14)), [true, true, true, true, true], 'every sight is in view, 16 px from the edge');
      const [, , fitted] = await view(t);
      await tap('viewport-zoom-in');
      equal(near((await view(t))[2], fitted * 1.25, 1e-9), true, 'Zoom in multiplies the zoom by 1.25');
      const [x0] = await view(t);
      await tap('viewport-pan-right');
      equal(near((await view(t))[0], x0 - 80, 1e-9), true, 'Pan right moves the view 80 px');
      await tap('viewport-reset');
      equal(await text('viewport-view'), '0,0,1', 'Reset view puts it back');
      equal((await boxOf('board-sight-Lighthouse')).x, frame.x + 40, 'the world follows the caller\'s change');
    },
  },
  {
    name: 'Viewport a click on empty space with Add dots on lands its dot where the pointer lifted, after a pan and a zoom',
    async run(t) {
      const { tap, boxOf, focus, equal } = t;
      await tap('page-viewport');
      await tap('viewport-add');
      await focus('board');
      await key(t, '+');
      const frame = await boxOf('board');
      await press(t, frame.x + 380, frame.y + 280);
      await moveTo(t, frame.x + 330, frame.y + 250);
      await lift(t, frame.x + 330, frame.y + 250);
      await press(t, frame.x + 300, frame.y + 200);
      await lift(t, frame.x + 300, frame.y + 200);
      const dot = await boxOf('board-dot-0');
      equal([near(dot.x + dot.width / 2, frame.x + 300, 0.02), near(dot.y + dot.height / 2, frame.y + 200, 0.02)], [true, true], `the dot is centred on the click (${dot.x + dot.width / 2}, ${dot.y + dot.height / 2})`);
      equal(dot.width, 10, 'the dot scales with the canvas');
    },
  },
  {
    name: 'Viewport a finger pans the board and a second finger is left alone',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-viewport');
      const frame = await boxOf('board');
      const [x, y] = [frame.x + 380, frame.y + 280];
      await touch(t, 'touchStart', [{ x, y, id: 1 }]);
      await touch(t, 'touchMove', [{ x: x - 20, y: y - 10, id: 1 }]);
      await touch(t, 'touchMove', [{ x: x - 20, y: y - 10, id: 1 }, { x: x - 200, y: y - 100, id: 2 }]);
      await touch(t, 'touchMove', [{ x: x - 40, y: y - 20, id: 1 }, { x: x - 260, y: y - 150, id: 2 }]);
      await touch(t, 'touchEnd', [{ x: x - 40, y: y - 20, id: 1 }]);
      await touch(t, 'touchEnd', []);
      equal(await text('viewport-view'), '-40,-20,1', 'the view followed the first finger alone, and the zoom stayed');
    },
  },
  {
    name: 'Viewport with 1,000 sights a drag, a zoom key, Fit and a reveal each act within the budget',
    async run(t) {
      const { tap, boxOf, text, focus, equal } = t;
      await tap('page-viewport');
      await tap('viewport-many');
      const frame = await boxOf('board');
      await press(t, frame.x + 100, frame.y + 100);
      await moveTo(t, frame.x + 80, frame.y + 90);
      await lift(t, frame.x + 80, frame.y + 90);
      equal(await text('viewport-view'), '-20,-10,1', 'a drag pans');
      await focus('board');
      await key(t, '+');
      equal((await view(t))[2], 1.25, 'a zoom key zooms');
      await tap('viewport-fit');
      equal(inside(await boxOf('board-sight-s999'), frame, 14), true, 'Fit brings the last of 1,000 sights into view');
      await tap('viewport-reset');
      await focus('board-sight-s500');
      equal(inside(await boxOf('board-sight-s500'), frame, 15), true, 'focus brings a sight into view');
    },
  },
  {
    name: 'Viewport two boards keep their own IDs and views',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-viewport');
      equal(await evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.filter((id, i) => ids.indexOf(id) !== i); })()`), [], 'no ID is used twice');
      const second = await boxOf('second-board');
      await wheel(t, second.x + 50, second.y + 50, 0, 30);
      equal([await text('viewport-view'), await text('viewport-other')], ['0,0,1', '0,-30,1'], 'the wheel over the second board moves it alone');
    },
  },
  {
    name: 'Viewport page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-viewport');
      equal(await findings(), [], 'findings on the viewport page');
      equal(await largestText('the viewport page'), [], 'largest text size findings on the viewport page');
    },
  },
  {
    name: 'Viewport find: the pane rests far from its origin, and a scroll the browser makes to bring a sight into view pans the world as find-in-page and goes back to rest',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-viewport-find');
      const pane = () => evaluate(`(() => { const p = document.querySelector('[data-testid="find-pane"]'); return [p.scrollLeft, p.scrollTop]; })()`);
      equal(await pane(), [100000, 100000], 'the pane rests 100,000 px from its origin');
      const frame = await boxOf('find');
      equal((await boxOf('find-sight-Harbour')).x, frame.x + 40, 'the world is offset to match');
      await evaluate(`document.querySelector('[data-testid="find-sight-Lighthouse%20east"]').scrollIntoView({ block: 'nearest', inline: 'nearest' })`);
      await t.wait(100);
      equal(inside(await boxOf('find-sight-Lighthouse%20east'), frame), true, 'the sight is in view');
      equal([await pane(), await text('find-reasons')], [[100000, 100000], 'find-in-page'], 'one pan, find-in-page, and the pane is back at rest');
      const before = await view(t, 'find-view');
      await evaluate(`void (document.querySelector('[data-testid="find-pane"]').scrollTop = 99700)`);
      await t.wait(100);
      equal([(await view(t, 'find-view'))[1] - before[1], await pane(), await text('find-reasons')], [300, [100000, 100000], 'find-in-page find-in-page'], 'a script\'s scroll pans as find-in-page too');
      await evaluate(`void (document.querySelector('[data-testid="find-pane"]').scrollTo(0, 0))`);
      await t.wait(100);
      equal([await pane(), await text('find-reasons')], [[100000, 100000], 'find-in-page find-in-page'], 'a pane back at its origin, as one hidden and shown again, goes back to rest without a pan');
    },
  },
  {
    name: 'Viewport find: a board mounted in a closed tab rests once the tab opens, with no pan, and a later resize or a lost rest pans nothing',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-viewport-find');
      await t.wait(80);
      await tap('find-open-tab');
      await t.wait(120);
      const pane = () => evaluate(`(() => { const p = document.querySelector('[data-testid="tab-find-pane"]'); return [p.scrollLeft, p.scrollTop]; })()`);
      const frame = await boxOf('tab-find');
      const sight = await boxOf('tab-find-sight-Harbour');
      equal([await pane(), Math.round(sight.x - frame.x), Math.round(sight.y - frame.y), await text('tab-find-view'), await text('tab-find-reasons')], [[100000, 100000], 40, 40, '0,0,1', ''], 'the pane rests and Harbour shows where a visible mount puts it, with no pan');
      await evaluate(`void (document.getElementById('tab-find').style.width = '370px')`);
      await t.wait(120);
      await evaluate(`void (document.querySelector('[data-testid="tab-find-pane"]').scrollTo(0, 0))`);
      await t.wait(120);
      equal([await pane(), await text('tab-find-view'), await text('tab-find-reasons')], [[100000, 100000], '0,0,1', ''], 'a resize at rest and a lost rest leave the view alone');
    },
  },
  {
    name: 'Viewport find: Tab to a sight out of view pans as focus-in, and right to left the pane rests on the negative side',
    async run(t) {
      const { tap, boxOf, text, evaluate, focus, equal } = t;
      await tap('page-viewport-find');
      await focus('find-sight-Lighthouse%20north');
      await t.wait(100);
      const frame = await boxOf('find');
      equal([inside(await boxOf('find-sight-Lighthouse%20north'), frame), await text('find-reasons')], [true, 'focus-in'], 'focus brought the sight into view as focus-in');
      await evaluate(`void (document.querySelector('[data-testid="find-pane"]').scrollTop = 100300)`);
      await t.wait(100);
      equal(await text('find-reasons'), 'focus-in find-in-page', 'a scroll a frame after focus moved is find-in-page again');
      await tap('find-flip');
      await t.wait(100);
      equal(await evaluate(`(() => { const p = document.querySelector('[data-testid="find-pane"]'); return [p.scrollLeft, p.scrollTop]; })()`), [-100000, 100000], 'right to left the pane rests at -100,000');
      await evaluate(`document.querySelector('[data-testid="find-sight-Lighthouse%20west"]').scrollIntoView({ block: 'nearest', inline: 'nearest' })`);
      await t.wait(100);
      equal(inside(await boxOf('find-sight-Lighthouse%20west'), await boxOf('find')), true, 'a sight to the left comes into view');
      equal(await evaluate(`document.querySelector('[data-testid="find-pane"]').scrollLeft`), -100000, 'and the pane goes back to rest');
    },
  },
  {
    name: 'Viewport conversions, setViewport, panBy, zoomTo, zoomBy, fit, reveal, the wheel, the zoom keys, a drag on empty space and the world style answer as upstream\'s createViewport over every case in the recorded corpus',
    async run(s) {
      const rows = CORPUS.cases;
      const answers = await answered(s, rows);
      const wrong = rows.map((row, i) => [row, answers[i]]).filter(([row, got]) => !agrees(got, row[1])).map(([row, got]) => `${row[0].replaceAll('\u001f', ' | ')}: gave ${got}, upstream ${row[1]}`);
      s.equal(wrong.slice(0, 12), [], `cases that differ from upstream's, of ${rows.length} (${wrong.length} in all)`);
    },
  },
];
