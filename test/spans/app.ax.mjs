import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./spans-corpus.json', import.meta.url), 'utf8'));
const STACKS = JSON.parse(readFileSync(new URL('./spans-stack-corpus.json', import.meta.url), 'utf8'));
const placed = ({ evaluate }) => evaluate(`(() => { const mon = document.querySelector('[data-testid="agenda-mon"]').getBoundingClientRect(); const out = {}; for (const el of document.querySelectorAll('[data-testid^="agenda-span-"]')) { const r = el.getBoundingClientRect(); const track = r.x >= mon.x + mon.width - 1 ? 'tue' : 'mon'; const left = track === 'mon' ? mon.x : mon.x + mon.width; out[el.dataset.testid.slice(12)] = [track, Math.round(((r.x - left) / mon.width) * 1000) / 1000, Math.round((r.width / mon.width) * 1000) / 1000]; } return out; })()`);
const tally = (rows) => Object.entries(Object.values(rows).reduce((n, [, left, width]) => ({ ...n, [`${left}/${width}`]: (n[`${left}/${width}`] ?? 0) + 1 }), {})).sort();
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, extra); await mouse(carrierCall, 'mousePressed', x, y, extra); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, { ...extra, held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseReleased', x, y, extra); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const day = async ({ boxOf }, name) => boxOf(`week-${name}`);
const at = (track, minute) => [track.x + track.width / 2, track.y + (minute - 480) * (track.height / 600)];
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="spans-announcements-polite"]')?.textContent ?? ''`); };
const WEEK = 'Standup:Mon:540:570,Review:Tue:600:660,Board:Wed:720:840';

export default [
  {
    name: 'Spans a drag on a booking moves it across days as it goes, and only the drop commits, on the half hour',
    async run(t) {
      const { tap, text, boxOf, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const wed = await day(t, 'Wed');
      const [x, y] = at(mon, 555);
      await press(t, x, y);
      await moveTo(t, x + 2, y);
      await moveTo(t, wed.x + wed.width / 2, y + 62);
      const moving = await boxOf('week-span-Standup');
      equal([Math.round(moving.x) === Math.round(wed.x), await text('spans-changes')], [true, ''], 'the booking shows on Wednesday, and nothing is asked yet');
      await lift(t, wed.x + wed.width / 2, y + 62);
      equal([await text('spans-week'), await text('spans-changes')], ['Standup:Wed:600:630,Review:Tue:600:660,Board:Wed:720:840', 'drag:move:Standup'], 'the drop moved it to Wednesday at 10:00 in one change');
      equal(await heard(t), 'Standup, Wed 10:00 to 10:30.', 'the new place is announced');
    },
  },
  {
    name: 'Spans a drag on a booking\'s end resizes it within its limits, and Escape puts it back wherever focus is and says so',
    async run(t) {
      const { tap, text, boxOf, focusedId, equal } = t;
      await tap('page-spans');
      const end = await boxOf('week-end-Review');
      const [x, y] = [end.x + end.width / 2, end.y + end.height / 2];
      await press(t, x, y);
      await moveTo(t, x, y + 4);
      await moveTo(t, x, y + 56);
      await lift(t, x, y + 56);
      equal([await text('spans-week'), await text('spans-changes')], ['Standup:Mon:540:570,Review:Tue:600:720,Board:Wed:720:840', 'drag:resize:Review'], 'its end moved to 12:00');
      const end2 = await boxOf('week-end-Review');
      const [x2, y2] = [end2.x + end2.width / 2, end2.y + end2.height / 2];
      await press(t, x2, y2);
      await moveTo(t, x2, y2 + 4);
      await moveTo(t, x2, y2 + 300);
      equal(Math.round((await boxOf('week-span-Review')).height), 180, 'the drag stops at the three hours the limits allow');
      await rawKey(t, 'Tab', 9);
      equal(await focusedId() === 'week-span-Review', false, 'Tab moved focus off the booking mid-drag');
      await rawKey(t, 'Escape', 27);
      await lift(t, x2, y2 + 300);
      equal([await text('spans-week'), await text('spans-changes')], ['Standup:Mon:540:570,Review:Tue:600:720,Board:Wed:720:840', 'drag:resize:Review'], 'Escape put it back and the release asked nothing');
      equal(await heard(t), 'Put back Review, Tue 10:00 to 12:00.', 'the cancel is announced');
    },
  },
  {
    name: 'Spans a drag on an empty stretch draws a booking from the slot it started in, and a click makes one an hour long',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const [x, y] = at(mon, 885);
      await press(t, x, y);
      await moveTo(t, x, y + 4);
      await moveTo(t, x, y + 115);
      await lift(t, x, y + 115);
      equal([await text('spans-week'), await text('spans-changes')], [`${WEEK},New 1:Mon:870:1020`, 'drag:draw:New 1'], 'the drawn booking runs from 14:30 to 17:00');
      equal(await heard(t), 'Added New 1, Mon 14:30 to 17:00.', 'the new booking is announced');
      const tue = await day(t, 'Tue');
      const [cx, cy] = at(tue, 795);
      await press(t, cx, cy);
      await lift(t, cx, cy);
      equal(await text('spans-week'), `${WEEK},New 1:Mon:870:1020,New 2:Tue:780:840`, 'a click made a booking an hour long');
      const [ox, oy] = at(tue, 610);
      await press(t, ox, oy);
      await lift(t, ox, oy);
      equal(await text('spans-changes'), 'drag:draw:New 1 drag:draw:New 2', 'a click on a booking draws nothing');
    },
  },
  {
    name: 'Spans arrows move a booking a step, Shift with them its end, Left and Right its day, Delete removes it, each in one change, refusing an overlap and keeping focus',
    async run(t) {
      const { tap, focus, key, text, focusedId, equal } = t;
      await tap('page-spans');
      await focus('week-span-Standup');
      await key('week-span-Standup', 'ArrowDown');
      await key('week-span-Standup', 'Shift+ArrowDown');
      await key('week-span-Standup', 'Shift+ArrowUp');
      equal(await text('spans-week'), 'Standup:Mon:570:630,Review:Tue:600:660,Board:Wed:720:840', 'Down moved it 30 minutes, Shift with Down moved its end, and the hour minimum held its end');
      await key('week-span-Standup', 'ArrowRight');
      equal(await text('spans-week'), 'Standup:Mon:570:630,Review:Tue:600:660,Board:Wed:720:840', 'Tuesday has Review there, so Right moved nothing');
      await key('week-span-Standup', 'ArrowUp');
      await key('week-span-Standup', 'ArrowUp');
      await key('week-span-Standup', 'ArrowRight');
      equal([await text('spans-week'), await focusedId()], ['Standup:Tue:510:570,Review:Tue:600:660,Board:Wed:720:840', 'week-span-Standup'], 'Right moved it to Tuesday with focus still on it');
      equal(await heard(t), 'Standup, Tue 8:30 to 9:30.', 'the move is announced');
      await focus('week-span-Board');
      await key('week-span-Board', 'ArrowDown');
      await key('week-span-Standup', 'Delete');
      equal([await text('spans-week'), await text('spans-changes')], ['Review:Tue:600:660,Board:Wed:720:840', 'move-key:move:Standup move-key:resize:Standup move-key:move:Standup move-key:move:Standup move-key:move:Standup remove-press:delete:Standup'], 'the locked Board stayed, and Delete removed Standup; every change asked once');
    },
  },
  {
    name: 'Spans a drop keeps the bookings the caller added during the drag, and removing the dragged booking ends its drag',
    async run(t) {
      const { tap, text, evaluate, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const wed = await day(t, 'Wed');
      const [x, y] = at(mon, 555);
      await press(t, x, y);
      await moveTo(t, x + 2, y);
      await moveTo(t, wed.x + wed.width / 2, y + 62);
      await evaluate(`void document.querySelector('[data-testid="spans-lunch"]').click()`);
      await t.wait(20);
      await lift(t, wed.x + wed.width / 2, y + 62);
      equal(await text('spans-week'), 'Standup:Wed:600:630,Review:Tue:600:660,Board:Wed:720:840,Lunch:Mon:600:690', 'the drop moved Standup and kept the lunch booked meanwhile');
      const [x2, y2] = at(wed, 615);
      await press(t, x2, y2);
      await moveTo(t, x2 + 2, y2);
      await moveTo(t, mon.x + mon.width / 2, y2 + 30);
      await evaluate(`void document.querySelector('[data-testid="spans-remove"]').click()`);
      await t.wait(20);
      await lift(t, mon.x + mon.width / 2, y2 + 30);
      equal([await text('spans-week'), await text('spans-changes')], ['Review:Tue:600:660,Board:Wed:720:840,Lunch:Mon:600:690', 'drag:move:Standup'], 'removing the dragged booking ended its drag with no change');
    },
  },
  {
    name: 'Spans a booking the caller puts where a drag would drop ends the drag when bookings may not overlap',
    async run(t) {
      const { tap, text, evaluate, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const [x, y] = at(mon, 555);
      await press(t, x, y);
      await moveTo(t, x, y + 4);
      await moveTo(t, x, y + 60);
      await evaluate(`void document.querySelector('[data-testid="spans-lunch"]').click()`);
      await t.wait(20);
      await lift(t, x, y + 60);
      equal([await text('spans-week'), await text('spans-changes')], ['Standup:Mon:540:570,Review:Tue:600:660,Board:Wed:720:840,Lunch:Mon:600:690', ''], 'the lunch over the drop ended the drag with no change');
    },
  },
  {
    name: 'Spans a press the browser takes over makes nothing and says nothing and a tap after it makes one booking, a touch and a pen drag a booking, and a second finger leaves it to the first',
    async run(t) {
      const { tap, text, evaluate, carrierCall, wait, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const [tx, ty] = at(mon, 900);
      await press(t, tx, ty);
      await evaluate(`void document.querySelector('[data-testid="week-Mon"]').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: -1, buttons: 0, clientX: ${tx}, clientY: ${ty} }))`);
      await wait(20);
      await lift(t, tx, ty);
      const [sx, sy] = at(mon, 555);
      await press(t, sx, sy);
      await evaluate(`void document.querySelector('[data-testid="week-span-Standup"]').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: -1, buttons: 0, clientX: ${sx}, clientY: ${sy} }))`);
      await wait(20);
      await lift(t, sx, sy);
      equal([await text('spans-week'), await text('spans-changes'), await heard(t)], [WEEK, '', ''], 'neither cancelled press made, moved or said anything');
      await press(t, tx, ty);
      await lift(t, tx, ty);
      equal([await text('spans-week'), await text('spans-changes')], [`${WEEK},New 1:Mon:900:960`, 'drag:draw:New 1'], 'a tap on the still empty stretch then makes one booking, in one change');
      const tue = await day(t, 'Tue');
      const [rx, ry] = at(tue, 630);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x: sx, y: sy, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: sx, y: sy + 20, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchStart', [{ x: sx, y: sy + 20, id: 1 }, { x: rx, y: ry, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: sx, y: sy + 120, id: 1 }, { x: rx, y: ry + 200, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: rx, y: ry + 200, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: sx, y: sy + 120, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('spans-week'), await text('spans-changes')], ['Standup:Mon:660:690,Review:Tue:600:660,Board:Wed:720:840,New 1:Mon:900:960', 'drag:draw:New 1 drag:move:Standup'], 'the first finger moved Standup two hours, and the second moved nothing');
      const [px, py] = at(mon, 675);
      await press(t, px, py, { pointerType: 'pen' });
      await moveTo(t, px, py + 4, { pointerType: 'pen' });
      await moveTo(t, px, py + 60, { pointerType: 'pen' });
      await lift(t, px, py + 60, { pointerType: 'pen' });
      equal(await text('spans-week'), 'Standup:Mon:720:750,Review:Tue:600:660,Board:Wed:720:840,New 1:Mon:900:960', 'a pen moved it an hour');
    },
  },
  {
    name: 'Spans in a right-to-left timeline the start of the range is at the right edge, for a click and for the arrows',
    async run(t) {
      const { tap, text, boxOf, focus, key, equal } = t;
      await tap('page-spans');
      const room = await boxOf('rooms-Borealis');
      const x = room.x + room.width * 0.75;
      const y = room.y + room.height / 2;
      await press(t, x, y);
      await lift(t, x, y);
      equal(await text('spans-rooms'), 'Demo:Atlas:600:660,Meeting 1:Borealis:660:720', 'a click a quarter in from the right made a booking at 11:00');
      await focus('rooms-span-Demo');
      await key('rooms-span-Demo', 'ArrowLeft');
      equal(await text('spans-rooms'), 'Demo:Atlas:630:690,Meeting 1:Borealis:660:720', 'Left moves a booking later in right to left');
    },
  },
  {
    name: 'Spans a finger on a booking the caller removes before it moves lets the next finger drag another booking',
    async run(t) {
      const { tap, evaluate, wait, text, carrierCall, equal } = t;
      await tap('page-spans');
      const [sx, sy] = at(await day(t, 'Mon'), 555);
      const [rx, ry] = at(await day(t, 'Tue'), 630);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x: sx, y: sy, id: 1 }]);
      await wait(40);
      await evaluate(`document.querySelector('[data-testid="spans-remove"]').click()`);
      await wait(40);
      await touch(carrierCall, 'touchEnd', []);
      await wait(40);
      await touch(carrierCall, 'touchStart', [{ x: rx, y: ry, id: 2 }]);
      await wait(40);
      for (const dy of [10, 30, 60]) { await touch(carrierCall, 'touchMove', [{ x: rx, y: ry + dy, id: 2 }]); await wait(40); }
      await touch(carrierCall, 'touchEnd', []);
      await wait(40);
      equal(await text('spans-week'), 'Review:Tue:660:720,Board:Wed:720:840', 'the second finger moved Review an hour later');
    },
  },
  {
    name: 'Spans a change the caller refuses says nothing, and one it takes is said once',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-spans');
      await tap('spans-refuse');
      await focus('week-span-Review');
      await key('week-span-Review', 'Delete');
      equal([await text('spans-week'), await heard(t), await text('spans-says')], [WEEK, '', '0'], 'a refused delete kept the booking and said nothing');
      await key('week-span-Review', 'ArrowDown');
      equal([await text('spans-week'), await heard(t), await text('spans-says')], [WEEK, '', '0'], 'a refused move said nothing');
      await tap('spans-refuse');
      await focus('week-span-Review');
      await key('week-span-Review', 'Delete');
      equal([await text('spans-week'), await heard(t), await text('spans-says')], ['Standup:Mon:540:570,Board:Wed:720:840', 'Deleted Review, Tue 10:00 to 11:00.', '1'], 'a delete the caller took was said once');
    },
  },
  {
    name: 'Spans a drag after the page scrolls drops the booking where the pointer is',
    async run(t) {
      const { tap, text, carrierCall, wait, equal } = t;
      await tap('page-spans');
      const mon = await day(t, 'Mon');
      const [x, y] = at(mon, 555);
      await press(t, x, y);
      await moveTo(t, x, y + 5);
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y: y + 5, deltaX: 0, deltaY: 60, buttons: 1 });
      await wait(100);
      equal(mon.y - (await day(t, 'Mon')).y, 60, 'the page scrolled 60 px under the held pointer');
      await moveTo(t, x, y + 10);
      await lift(t, x, y + 10);
      equal(await text('spans-week'), 'Standup:Mon:600:630,Review:Tue:600:660,Board:Wed:720:840', 'Standup moved by the scroll and the pointer');
    },
  },
  {
    name: 'Spans in a right-to-left horizontal timeline the end handle is on the left, and the hint names the keys that resize there',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-spans');
      const b = await boxOf('rooms-span-Demo');
      const h = await boxOf('rooms-end-Demo');
      const room = await boxOf('rooms-Atlas');
      equal(Math.round(h.x - b.x), 0, 'the end handle sits on the left edge');
      const [x, y] = [h.x + h.width / 2, h.y + h.height / 2];
      await press(t, x, y);
      await moveTo(t, x - room.width / 32, y);
      await moveTo(t, x - room.width / 16, y);
      await lift(t, x - room.width / 16, y);
      equal(await text('spans-rooms'), 'Demo:Atlas:600:690', 'dragging the end left made Demo 30 minutes longer');
      const hint = (id) => evaluate(`document.getElementById(document.querySelector('[data-testid="${id}"]').getAttribute('aria-describedby'))?.textContent`);
      equal([await hint('rooms-span-Demo'), await hint('week-span-Review')], ['Arrows move a booking, Shift with Left and Right moves its end, Up and Down move it to another row, Delete removes it.', 'Arrows move a booking, Shift with Up and Down moves its end, Left and Right move it to another day, Delete removes it.'], 'each timeline names its own keys');
    },
  },
  {
    name: 'Spans two clicks on an empty room make two bookings',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-spans');
      const room = await boxOf('rooms-Borealis');
      const y = room.y + room.height / 2;
      for (const f of [0.75, 0.25]) { const x = room.x + f * room.width; await press(t, x, y); await lift(t, x, y); }
      equal(await text('spans-rooms'), 'Demo:Atlas:600:660,Meeting 1:Borealis:660:720,Meeting 2:Borealis:900:960', 'each click made its own booking');
    },
  },
  {
    name: 'Spans answer as upstream\'s createSpans and isSpanFree over every change in the recorded corpus, with its messages',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-spans-corpus');
      equal(await text('spans-messages'), CORPUS.messages, 'spansMessage for each kind of change');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="spans-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 9).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="spans-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[9]) wrong.push(`${JSON.stringify(row.slice(0, 9))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[9])}`); });
      }
      equal(wrong, [], `changes that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Spans stack overlapping spans side by side, each in the lowest lane free at its start, and touching ones share a lane',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-spans-stack');
      equal(await placed(t), { a: ['mon', 0, 0.5], b: ['mon', 0.5, 0.5], c: ['mon', 0, 0.5], d: ['mon', 0, 1], e: ['tue', 0, 1] }, 'a and b split Monday, c takes the lane a frees, d and Tuesday\'s e are full width');
      equal(await text('stack-free'), 'true false', 'a span from 60 is free beside one ending at 60, and one from 59 is not');
    },
  },
  {
    name: 'Spans stack 1,400 overlapping spans into 12 lanes and 1,400 in a row into one, and leave a span past the twelfth lane full width',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-spans-stack');
      await tap('stack-wide');
      const wide = await placed(t);
      equal([Object.keys(wide).length, tally(wide).map(([key]) => key.split('/')[1])], [1400, Array(12).fill(String(Math.round(1000 / 12) / 1000))], 'every one of the 1,400 shows, a twelfth wide, across 12 lanes');
      await tap('stack-apart');
      const apart = await placed(t);
      equal([Object.keys(apart).length, tally(apart)], [1400, [['0/1', 1400]]], 'a chain of 1,400 touching spans all take the first lane');
      await tap('stack-alike');
      equal(tally(await placed(t)), [...Array.from({ length: 12 }, (_, lane) => [`${Math.round((lane / 12) * 1000) / 1000}/${Math.round(1000 / 12) / 1000}`, 1]), ['0/1', 1]].sort(), 'twelve alike spans take a lane each and the thirteenth, past the lanes, shows full width');
    },
  },
  {
    name: 'Spans stack as upstream\'s stackSpans over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-spans-stack-corpus');
      const wrong = [];
      for (let at = 0; at < STACKS.cases.length; at += 50) {
        const chunk = STACKS.cases.slice(at, at + 50);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="spans-stack-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="spans-stack-corpus-"]')].map((el) => el.textContent)`);
        chunk.forEach((row, k) => { if (got[k] !== row[1]) wrong.push({ at: at + k, spans: row[0], want: row[1], got: got[k] }); });
      }
      equal(wrong.slice(0, 3), [], `stacks that differ from upstream's, of ${STACKS.cases.length}`);
    },
  },
  {
    name: 'Spans page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-spans');
      equal(await findings(), [], 'findings on the spans page');
      equal(await largestText('the spans page'), [], 'largest text size findings on the spans page');
    },
  },
  {
    name: 'Spans stack page has no findings',
    async run({ tap, findings, equal }) {
      await tap('page-spans-stack');
      equal(await findings(), [], 'findings on the stack page');
    },
  },
  {
    name: 'WebKit: Spans a booking dragged to another day moves there once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-spans');
      const mon = await page.locator('[data-testid="week-Mon"]').boundingBox();
      const wed = await page.locator('[data-testid="week-Wed"]').boundingBox();
      const x = mon.x + mon.width / 2;
      const y = mon.y + 75;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(wed.x + wed.width / 2, y + 62, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="spans-week"]').textContent(), 'Standup:Wed:600:630,Review:Tue:600:660,Board:Wed:720:840', 'the week after the drag');
    },
  },
];
