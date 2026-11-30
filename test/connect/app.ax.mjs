import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./connect-corpus.json', import.meta.url), 'utf8'));
const tokens = (text) => String(text).split(/([,;|:@>])/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && token !== '' && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const answered = async ({ tap, evaluate }, rows) => {
  await tap('page-connect-corpus');
  const answers = [];
  for (let at = 0; at < rows.length; at += 100) {
    const chunk = rows.slice(at, at + 100);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="connect-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
    answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
  }
  return answers;
};


const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(20); };
const touch = async ({ carrierCall, wait }, type, points) => { await carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points }); await wait(30); };
const KEYS = { Enter: 13, Escape: 27, Tab: 9, ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38 };
const key = async ({ carrierCall, wait }, k) => { await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: KEYS[k] }); if (k === 'Enter') await carrierCall('Input.dispatchKeyEvent', { type: 'char', key: k, text: '\r' }); await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEYS[k] }); await wait(40); };
const keyOnly = async ({ carrierCall, wait }, k) => { await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: KEYS[k] }); await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEYS[k] }); await wait(40); };
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="connect-announcements-assertive"]')?.textContent ?? ''`); };
const centre = async ({ boxOf }, key) => { const b = await boxOf(`wires-port-${key}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
const roles = ({ evaluate }) => evaluate(`Object.fromEntries([...document.querySelectorAll('[data-testid^="wires-port-"]')].map((el) => [el.dataset.testid.slice(11), el.dataset.connect ?? '-']))`);
const draftEnd = ({ evaluate }) => evaluate(`(() => { const l = document.querySelector('[data-testid="wires-draft"]'); if (!l) return null; const r = l.getBoundingClientRect(); return [Number(l.getAttribute('x2')), Number(l.getAttribute('y2'))]; })()`);
const act = async ({ evaluate, wait }, id) => { await evaluate(`document.querySelector('[data-testid="${id}"]').click()`); await wait(60); };
const lines = ({ evaluate }) => evaluate(`document.querySelectorAll('[data-testid="wires-world"] line').length`);

export default [
  {
    name: 'Connect a drag from an output snaps to an input within 28 px, marks the ports, and letting go there asks once with drag and announces the connection the caller keeps',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      const [ax, ay] = await centre(t, 'answer:in');
      await press(t, px, py);
      await moveTo(t, px + 40, py + 30);
      equal(await draftEnd(t), [162 + 40, 60 + 30], 'away from a port the loose end follows the pointer, in canvas units');
      equal(await roles(t), { 'prompt:out': 'source', 'answer:in': 'candidate', 'answer:out': '-', 'summary:in': 'candidate' }, 'the source and the inputs it can take are marked');
      await moveTo(t, ax + 20, ay + 15);
      equal(await draftEnd(t), [262, 40], 'within 28 px the loose end snaps onto Answer input');
      equal((await roles(t))['answer:in'], 'target', 'Answer input is the target');
      await lift(t, ax + 20, ay + 15);
      equal([await text('connect-asks'), await lines(t), await heard(t), await text('connect-says')], ['prompt:out>answer:in:drag', 1, 'Connected Prompt output to Answer input.', '1'], 'one ask, one wire, one announcement');
      equal(await roles(t), { 'prompt:out': '-', 'answer:in': '-', 'answer:out': '-', 'summary:in': '-' }, 'the marks are gone');
    },
  },
  {
    name: 'Connect letting go away from every port, Escape mid-drag after Tab moved focus, and a connection the caller refuses ask or announce nothing more',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      const [sx, sy] = await centre(t, 'summary:in');
      await press(t, px, py);
      await moveTo(t, px + 50, py + 60);
      await lift(t, px + 50, py + 60);
      equal([await text('connect-asks'), await draftEnd(t)], ['', null], 'a drop on empty space asks nothing');
      await press(t, px, py);
      await moveTo(t, sx, sy);
      await key(t, 'Tab');
      await key(t, 'Escape');
      equal(await draftEnd(t), null, 'Escape let go of the drag');
      await lift(t, sx, sy);
      equal([await text('connect-asks'), await text('connect-says')], ['', '0'], 'the lift after Escape asks nothing');
      await tap('connect-refuse');
      await press(t, px, py);
      await moveTo(t, sx, sy);
      await lift(t, sx, sy);
      await t.wait(150);
      equal([await text('connect-asks'), await lines(t), await text('connect-says')], ['prompt:out>summary:in:drag', 0, '0'], 'a refused connection is asked once and announces nothing');
    },
  },
  {
    name: 'Connect from the keyboard: Enter on an output starts, arrows choose an input that way, Enter connects, and Escape and Tab cancel',
    async run(t) {
      const { tap, text, focus, focusedId, equal } = t;
      await tap('page-connect');
      await focus('wires-port-prompt:out');
      await key(t, 'Enter');
      equal(await heard(t), 'Connecting from Prompt output. Arrows choose a port, Enter connects, Escape cancels.', 'Enter starts and says how to go on');
      await key(t, 'ArrowRight');
      equal([await heard(t), (await roles(t))['answer:in']], ['To Answer input.', 'target'], 'ArrowRight chooses Answer input');
      await key(t, 'ArrowDown');
      equal([await heard(t), (await roles(t))['summary:in']], ['To Summary input.', 'target'], 'ArrowDown chooses Summary input below it');
      await key(t, 'ArrowDown');
      equal((await roles(t))['summary:in'], 'target', 'nothing lies further down, so it stays');
      await key(t, 'Enter');
      equal([await text('connect-asks'), await heard(t), await lines(t)], ['prompt:out>summary:in:connect-key', 'Connected Prompt output to Summary input.', 1], 'Enter connects once');
      await key(t, 'Enter');
      await key(t, 'Escape');
      equal([await heard(t), await draftEnd(t), await text('connect-asks')], ['Canceled.', null, 'prompt:out>summary:in:connect-key'], 'Escape cancels and asks nothing');
      await key(t, 'Enter');
      await key(t, 'Tab');
      equal([await heard(t), await draftEnd(t), await focusedId() === 'wires-port-prompt:out'], ['Canceled.', null, false], 'Tab cancels and moves focus on');
      equal(await text('connect-says'), '8', 'each of the eight steps said once: a start, two targets, the connection, then two more starts and their two cancels');
    },
  },
  {
    name: 'Connect an input that no port can take starts nothing, and a press with no pointer or key behind it, as a screen reader\'s, starts as the keyboard does',
    async run(t) {
      const { tap, text, focus, evaluate, equal } = t;
      await tap('page-connect');
      await focus('wires-port-answer:in');
      await key(t, 'Enter');
      equal([await draftEnd(t), await text('connect-says')], [null, '0'], 'Answer input takes no connection out, so nothing starts');
      await evaluate(`document.querySelector('[data-testid="wires-port-prompt:out"]').click()`);
      await t.wait(60);
      equal([await heard(t), (await roles(t))['prompt:out']], ['Connecting from Prompt output. Arrows choose a port, Enter connects, Escape cancels.', 'source'], 'a virtual press starts from the keyboard');
    },
  },
  {
    name: 'Connect zoomed out, the loose end follows the pointer in canvas units and snaps within 28 screen px',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-connect');
      await tap('connect-zoom');
      const [px, py] = await centre(t, 'prompt:out');
      const [ax, ay] = await centre(t, 'answer:in');
      await press(t, px, py);
      await moveTo(t, px + 40, py + 30);
      equal(await draftEnd(t), [162 + 80, 60 + 60], 'a move of 40 by 30 screen px is 80 by 60 canvas units at half size');
      await moveTo(t, ax + 20, ay + 18);
      equal(await draftEnd(t), [262, 40], '25 screen px away it snaps onto Answer input');
      await lift(t, ax + 20, ay + 18);
      equal(await text('connect-asks'), 'prompt:out>answer:in:drag', 'and connects');
    },
  },
  {
    name: 'Connect removing the chosen input mid-connection drops the target, and Escape after focus moved cancels',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      await focus('wires-port-prompt:out');
      await key(t, 'Enter');
      await key(t, 'ArrowRight');
      await key(t, 'ArrowDown');
      equal((await roles(t))['summary:in'], 'target', 'Summary input is the target');
      await tap('connect-drop');
      equal([(await roles(t))['prompt:out'], Object.values(await roles(t)).includes('target')], ['source', false], 'with Summary gone the connection has no target');
      await focus('wires-port-prompt:out');
      await key(t, 'Enter');
      equal(await text('connect-asks'), '', 'Enter then has nothing to connect to');
      await key(t, 'Escape');
      equal([await heard(t), await draftEnd(t), await text('connect-asks')], ['Canceled.', null, ''], 'Escape on the page cancels, asking nothing');
    },
  },
  {
    name: 'Connect a target the caller removes mid-drag, or swaps for another port, is no longer snapped to or connected',
    async run(t) {
      const { tap, text, evaluate, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      for (const [change, gone, left] of [['connect-drop', 'summary:in', 1], ['connect-swap', 'answer:in', 0]]) {
        const [gx, gy] = await centre(t, gone);
        await press(t, px, py);
        await moveTo(t, gx + 40, gy + 40);
        await evaluate(`document.querySelector('[data-testid="${change}"]').click()`);
        await t.wait(60);
        await moveTo(t, gx + 2, gy + 2);
        equal([await draftEnd(t), Object.values(await roles(t)).filter((r) => r === 'candidate').length], [[gx - px + 164, gy - py + 62], left], `after ${change} the loose end follows the pointer where ${gone} was, and ${left} candidate is left`);
        await lift(t, gx + 2, gy + 2);
        await t.wait(150);
        equal(await text('connect-asks'), '', `letting go there after ${change} asks nothing`);
      }
    },
  },
  {
    name: 'Connect after a finger\'s drag a press with no pointer behind it starts, and a mouse drag that comes back to its output and lets go there starts nothing',
    async run(t) {
      const { tap, text, evaluate, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      const [ax, ay] = await centre(t, 'answer:in');
      await touch(t, 'touchStart', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 30, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: ax, y: ay, id: 1 }]);
      await touch(t, 'touchEnd', []);
      await t.wait(150);
      await evaluate(`document.querySelector('[data-testid="wires-port-prompt:out"]').click()`);
      await t.wait(60);
      equal([await heard(t), (await roles(t))['prompt:out']], ['Connecting from Prompt output. Arrows choose a port, Enter connects, Escape cancels.', 'source'], 'the virtual press after a finger\'s drag starts');
      await key(t, 'Escape');
      const says = await text('connect-says');
      await press(t, px, py);
      await moveTo(t, px + 60, py + 40);
      await moveTo(t, px, py);
      await lift(t, px, py);
      await t.wait(150);
      equal([await draftEnd(t), (await roles(t))['prompt:out'], await text('connect-says')], [null, '-', says], 'the click that follows a mouse drag back onto its output starts nothing');
    },
  },
  {
    name: 'Connect a finger drags a connection, and a second finger leaves it to the first',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      const [ax, ay] = await centre(t, 'answer:in');
      const [sx, sy] = await centre(t, 'summary:in');
      await touch(t, 'touchStart', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 30, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 30, y: py, id: 1 }, { x: sx, y: sy, id: 2 }]);
      await touch(t, 'touchMove', [{ x: ax + 5, y: ay + 5, id: 1 }, { x: sx + 2, y: sy + 2, id: 2 }]);
      await touch(t, 'touchEnd', [{ x: ax + 5, y: ay + 5, id: 1 }]);
      await touch(t, 'touchEnd', []);
      equal(await text('connect-asks'), 'prompt:out>answer:in:drag', 'the first finger connected to Answer input, once');
    },
  },
  {
    name: 'Connect with 1,000 nodes and 2,000 connections a drag and the keyboard each act within the budget',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      await tap('connect-many');
      equal(await lines(t), 2000, '2,000 wires are drawn');
      const [px, py] = await centre(t, 'n0:out');
      const [ax, ay] = await centre(t, 'n2:in');
      await press(t, px, py);
      await moveTo(t, px + 30, py + 5);
      await moveTo(t, ax + 3, ay + 3);
      await lift(t, ax + 3, ay + 3);
      equal((await text('connect-asks')).endsWith('n0:out>n2:in:drag'), true, 'a drag connects');
      await focus('wires-port-n0:out');
      await key(t, 'Enter');
      await key(t, 'ArrowDown');
      equal(Object.values(await roles(t)).filter((r) => r === 'target').length, 1, 'an arrow chooses a target among 1,000 inputs');
      await key(t, 'Enter');
      equal((await text('connect-asks')).endsWith(':connect-key'), true, 'Enter connects');
    },
  },
  {
    name: 'Connect among 10,000 ports the keyboard alone starts, chooses and connects, and a drag connects',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      await tap('connect-most');
      await focus('wires-port-n0:out');
      await keyOnly(t, 'Enter');
      equal([await heard(t), (await roles(t))['n0:out']], ['Connecting from Node 0 output. Arrows choose a port, Enter connects, Escape cancels.', 'source'], 'a keydown with no click behind it starts');
      await keyOnly(t, 'ArrowDown');
      equal(Object.values(await roles(t)).filter((r) => r === 'target').length, 1, 'an arrow chooses a target among 5,000 inputs');
      await keyOnly(t, 'Enter');
      equal(await text('connect-asks'), 'n0:out>n26:in:connect-key', 'a second keydown connects');
      const [px, py] = await centre(t, 'n0:out');
      const [ax, ay] = await centre(t, 'n2:in');
      await press(t, px, py);
      await moveTo(t, px + 30, py + 5);
      await moveTo(t, ax + 3, ay + 3);
      await lift(t, ax + 3, ay + 3);
      equal((await text('connect-asks')).endsWith('n0:out>n2:in:drag'), true, 'a drag connects');
    },
  },
  {
    name: 'Connect from the keyboard the arrows and Enter read the ports as they are at that key: an input turned into an output, moved behind the source or swapped for another',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      const steps = [];
      for (const [change, arrows] of [['connect-turn', 1], ['connect-move', 1], ['connect-swap', 2]]) {
        await focus('wires-port-prompt:out');
        await keyOnly(t, 'Enter');
        await act(t, change);
        for (let i = 0; i < arrows; i += 1) await keyOnly(t, 'ArrowRight');
        steps.push((await roles(t))['answer:in'] ?? 'gone');
        await keyOnly(t, 'Enter');
        if (change !== 'connect-swap') await act(t, change);
      }
      equal([await text('connect-asks'), steps], ['prompt:out>summary:in:connect-key prompt:out>summary:in:connect-key prompt:out>review:in:connect-key', ['-', 'candidate', 'gone']], 'ArrowRight leaves Answer input once it is an output or lies behind the source, and reaches Review input once it is swapped in');
    },
  },
  {
    name: 'Connect announces the connection the caller stores for the request a task later: another input it chooses instead, and nothing when it refuses while storing a wire of its own',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      await tap('connect-aim');
      await focus('wires-port-prompt:out');
      await keyOnly(t, 'Enter');
      await keyOnly(t, 'ArrowRight');
      await keyOnly(t, 'Enter');
      equal([await text('connect-list'), await heard(t)], ['Prompt output to Summary input', 'Connected Prompt output to Summary input.'], 'the stored input is the one announced');
      await tap('connect-aim');
      await tap('connect-refuse');
      await tap('connect-other');
      await focus('wires-port-prompt:out');
      await keyOnly(t, 'Enter');
      await keyOnly(t, 'ArrowRight');
      const says = await text('connect-says');
      await keyOnly(t, 'Enter');
      await t.wait(150);
      equal([await text('connect-list'), await text('connect-says')], ['Prompt output to Summary inputAnswer output to Summary input', says], 'a refused request announces nothing though another wire arrived');
    },
  },
  {
    name: 'Connect a mouse pressed on another output while a finger drags leaves the connection to the finger',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      const [ox, oy] = await centre(t, 'answer:out');
      const [sx, sy] = await centre(t, 'summary:in');
      await touch(t, 'touchStart', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 35, y: py + 20, id: 1 }]);
      await press(t, ox, oy);
      await moveTo(t, sx, sy);
      await lift(t, sx, sy);
      equal([(await roles(t))['prompt:out'], await text('connect-asks')], ['source', ''], 'the mouse neither takes the connection nor connects');
      await touch(t, 'touchMove', [{ x: sx, y: sy, id: 1 }]);
      await touch(t, 'touchEnd', []);
      await t.wait(60);
      equal(await text('connect-asks'), 'prompt:out>summary:in:drag', 'the finger connects Prompt output to Summary input');
    },
  },
  {
    name: 'Connect a press with no pointer behind it starts once after a finger\'s drag back to its output and after its source leaves under the finger, and from focus outside the editor it moves focus to the source so the arrows steer it',
    async run(t) {
      const { tap, text, focus, focusedId, evaluate, equal } = t;
      const virtual = async (key) => { await evaluate(`document.querySelector('[data-testid="wires-port-${key}"]').click()`); await t.wait(60); };
      await tap('page-connect');
      const [px, py] = await centre(t, 'prompt:out');
      await touch(t, 'touchStart', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 40, y: py + 20, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchEnd', []);
      await virtual('answer:out');
      equal((await roles(t))['answer:out'], 'source', 'the first press after a drag back to its output starts');
      await key(t, 'Escape');
      await focus('connect-zoom');
      await virtual('prompt:out');
      equal([(await roles(t))['prompt:out'], await focusedId()], ['source', 'wires-port-prompt:out'], 'a press from outside the editor starts and moves focus to the source');
      await keyOnly(t, 'ArrowRight');
      await keyOnly(t, 'Enter');
      equal(await text('connect-asks'), 'prompt:out>answer:in:connect-key', 'the arrows and Enter finish it');
      await touch(t, 'touchStart', [{ x: px, y: py, id: 1 }]);
      await touch(t, 'touchMove', [{ x: px + 35, y: py, id: 1 }]);
      await act(t, 'connect-drop-prompt');
      await touch(t, 'touchEnd', []);
      await t.wait(60);
      equal(await draftEnd(t), null, 'removing the source under the finger ends the connection');
      await virtual('answer:out');
      equal((await roles(t))['answer:out'], 'source', 'the first press after it starts');
    },
  },
  {
    name: 'Connect among 10,000 ports with one output and 9,999 inputs the keyboard alone starts, chooses and connects',
    async run(t) {
      const { tap, text, focus, equal } = t;
      await tap('page-connect');
      await tap('connect-fan');
      await focus('wires-port-n0:out');
      await keyOnly(t, 'Enter');
      equal((await roles(t))['n0:out'], 'source', 'a keydown starts among 9,999 inputs');
      await keyOnly(t, 'ArrowDown');
      equal(Object.values(await roles(t)).filter((r) => r === 'target').length, 1, 'an arrow chooses a target among 9,999 inputs');
      await keyOnly(t, 'Enter');
      equal(await text('connect-asks'), 'n0:out>n26:in:connect-key', 'a second keydown connects');
    },
  },
  {
    name: 'Connect page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-connect');
      equal(await findings(), [], 'findings on the connect page');
      equal(await largestText('the connect page'), [], 'largest text size findings on the connect page');
    },
  },
  {
    name: 'Connect starts, targets, keys, roles, commits, cancels, drags and messages answer as upstream\'s createConnect and connectMessage over every case in the recorded corpus',
    async run(s) {
      const rows = CORPUS.cases;
      const answers = await answered(s, rows);
      const wrong = rows.map((row, i) => [row, answers[i]]).filter(([row, got]) => !agrees(got, row[1])).map(([row, got]) => `${row[0].replaceAll('\u001f', ' | ')}: gave ${got}, upstream ${row[1]}`);
      s.equal(wrong.slice(0, 12), [], `cases that differ from upstream's, of ${rows.length} (${wrong.length} in all)`);
    },
  },
];
