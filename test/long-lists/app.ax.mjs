const mounted = (evaluate, prefix) => evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}-"]')].map((el) => el.dataset.testid)`);
const scroller = (testId) => `document.querySelector('[data-testid="${testId}"]')`;
const metrics = (evaluate, testId) => evaluate(`(({ scrollTop, scrollLeft, scrollHeight, clientHeight }) => ({ scrollTop, scrollLeft, scrollHeight, clientHeight }))(${scroller(testId)})`);
const topOf = (evaluate, testId) => evaluate(`document.querySelector('[data-testid="${testId}"]')?.getBoundingClientRect().top ?? null`);
const wheel = async ({ boxOf, carrierCall, wait }, testId, deltaY, deltaX = 0) => {
  const box = await boxOf(testId);
  await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX, deltaY });
  await wait(300);
};
const starts = (evaluate, list, keys) => evaluate(`(() => { const port = document.querySelector('[data-testid="${list}"]'); const top = port.getBoundingClientRect().top - port.scrollTop; return ${JSON.stringify(keys)}.map((k) => { const r = document.querySelector('[data-testid="${list}-' + k + '"]').getBoundingClientRect(); return [Math.round(r.top - top), Math.round(r.height)]; }); })()`);
const atEnd = (m) => m.scrollHeight - m.scrollTop - m.clientHeight <= 1;

export default [
  {
    name: 'Long list in a virtualized list mounts only the rows near its port, in a scroller as tall as every row, and the rows of where it scrolls',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-long-ledger');
      const first = await mounted(evaluate, 'ledger');
      equal(first.includes('ledger-0') && !first.includes('ledger-500') && first.length < 60, true, `rows mounted at the start: ${first.length}`);
      equal((await metrics(evaluate, 'ledger')).scrollHeight, 320000, 'the scroll height of 10,000 rows of 32 px');
      await evaluate(`${scroller('ledger')}.scrollTop = 16000`);
      await wait(300);
      const later = await mounted(evaluate, 'ledger');
      equal(later.includes('ledger-500') && !later.includes('ledger-0') && later.length < 60, true, `rows mounted at 16,000 px: ${later.length}`);
      equal(await starts(evaluate, 'ledger', [500]), [[16000, 32]], 'row 501 starts at 16,000 px, 32 px tall');
    },
  },
  {
    name: 'Long list rows of any height take their measured heights, and keep them by key when the order changes',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-long-notes');
      const overlaps = () => evaluate(`(() => { const rows = [...document.querySelectorAll('[data-testid^="note-"]')].map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top); return rows.slice(1).filter((r, i) => r.top < rows[i].bottom - 0.5).length; })()`);
      const heights = () => evaluate(`[...document.querySelectorAll('[data-testid^="note-"]')].map((el) => Math.round(el.getBoundingClientRect().height))`);
      equal(new Set(await heights()).size > 1, true, 'the notes have different heights');
      equal(await overlaps(), 0, 'rows that overlap the row before them');
      const before = await evaluate(`Math.round(document.querySelector('[data-testid="note-3"]').getBoundingClientRect().height)`);
      await evaluate(`${scroller('notes')}.scrollTop = 3000`);
      await wait(300);
      equal(await overlaps(), 0, 'rows that overlap after scrolling');
      await evaluate(`${scroller('notes')}.scrollTop = 0`);
      await wait(200);
      await tap('notes-newest');
      await wait(300);
      equal((await mounted(evaluate, 'note'))[0], 'note-199', 'the first note once the newest comes first');
      equal(await overlaps(), 0, 'rows that overlap after the order changed');
      await evaluate(`${scroller('notes')}.scrollTop = ${scroller('notes')}.scrollHeight`);
      await wait(300);
      equal(await evaluate(`Math.round(document.querySelector('[data-testid="note-3"]').getBoundingClientRect().height)`), before, 'note 4 keeps its height in its new place');
    },
  },
  {
    name: 'Long list a measured row moves every row after it, the scroller grows by it, and the row keeps its height by key when the order changes',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-long-measured');
      await wait(200);
      equal(await starts(evaluate, 'measured', ['a', 'b', 'c', 'd']), [[0, 20], [20, 50], [70, 20], [90, 20]], 'each row\'s start and height');
      equal((await metrics(evaluate, 'measured')).scrollHeight, 110, 'the scroll height of every row');
      await tap('measured-reverse');
      await wait(200);
      equal(await starts(evaluate, 'measured', ['d', 'c', 'b', 'a']), [[0, 20], [20, 20], [40, 50], [90, 20]], 'each row\'s start and height after the order reversed');
    },
  },
  {
    name: 'Long list brings a row to the center, the start or the end of its port or only as far as it shows, loads more once as its end comes near, and keeps the focused row mounted',
    async run({ tap, evaluate, boxOf, text, wait, equal }) {
      await tap('page-long-contacts');
      await tap('contact-2');
      await tap('contacts-center');
      const port = await boxOf('contacts');
      const row = await evaluate(`(({ top, height }) => top + height / 2)(document.querySelector('[data-testid="contact-49"]').getBoundingClientRect())`);
      equal(Math.abs(row - (port.y + port.height / 2)) <= 21, true, `row 50's center ${row} against the port's ${port.y + port.height / 2}`);
      await tap('contacts-start');
      await wait(100);
      equal((await metrics(evaluate, 'contacts')).scrollTop, 400, 'row 11 at the start of the port');
      await tap('contacts-nearest');
      await wait(100);
      equal((await metrics(evaluate, 'contacts')).scrollTop, 960, 'row 30 brought only as far as it shows, its bottom at the bottom of the port');
      await tap('contacts-last');
      await wait(300);
      equal(await text('contacts-loads'), '1', 'loads once the end came near');
      equal(await text('contacts-count'), '130', 'the contacts after one load');
      await wait(300);
      equal(await text('contacts-loads'), '1', 'still one load while the count is the same');
      equal((await mounted(evaluate, 'contact')).includes('contact-2'), true, 'the focused contact stays mounted far from the port');
      await tap('contacts-last');
      await wait(300);
      equal(await text('contacts-loads'), '2', 'a second load at the new end');
    },
  },
  {
    name: 'Long list sideways mounts only the days near its port and the days of where it scrolls',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-long-days');
      const first = await mounted(evaluate, 'day');
      equal(first.includes('day-0') && !first.includes('day-200') && first.length < 40, true, `days mounted at the start: ${first.length}`);
      await evaluate(`${scroller('days')}.scrollLeft = 200 * 60`);
      await wait(300);
      const later = await mounted(evaluate, 'day');
      equal(later.includes('day-200') && !later.includes('day-0'), true, `days mounted after scrolling sideways: ${later.length}`);
    },
  },
  {
    name: 'Long list scrolls a row to its start, its center and its end below a header laid over it, with scroll-padding-top',
    async run({ tap, boxOf, evaluate, wait, equal }) {
      await tap('page-long-header');
      await tap('headed-ten');
      await wait(200);
      const port = await boxOf('headed');
      const top = await topOf(evaluate, 'headed-10');
      equal(Math.abs(top - (port.y + 40)) <= 1, true, `row 11's top ${top} against the port's top plus the header ${port.y + 40}`);
      await tap('headed-twenty');
      await wait(200);
      const middle = await evaluate(`(({ top, height }) => top + height / 2)(document.querySelector('[data-testid="headed-20"]').getBoundingClientRect())`);
      equal(Math.abs(middle - (port.y + 40 + (port.height - 40) / 2)) <= 1, true, `row 21's middle ${middle} against the middle of what shows below the header`);
      await tap('headed-thirty');
      await wait(200);
      const bottom = await evaluate(`document.querySelector('[data-testid="headed-30"]').getBoundingClientRect().bottom`);
      equal(Math.abs(bottom - (port.y + port.height)) <= 1, true, `row 31's bottom ${bottom} against the port's bottom`);
    },
  },
  {
    name: 'Long list that follows its end starts there, stops following when scrolled up, and follows again from Jump to latest',
    async run(t) {
      const { tap, evaluate, text, exposed, wait, equal } = t;
      await tap('page-long-chat');
      await wait(200);
      equal(atEnd(await metrics(evaluate, 'chat')), true, 'at the end on open');
      await wheel(t, 'chat', -200);
      const away = await metrics(evaluate, 'chat');
      equal(atEnd(away), false, 'away from the end after scrolling up');
      equal(await text('chat-state'), 'not following away', 'scrolling up stops following');
      await tap('chat-send');
      await wait(200);
      equal((await metrics(evaluate, 'chat')).scrollTop, away.scrollTop, 'a new message does not move a reader who scrolled up');
      equal(await text('chat-state'), 'not following away unseen', 'the new message is unseen');
      await tap('chat-jump');
      await wait(600);
      equal(atEnd(await metrics(evaluate, 'chat')), true, 'at the end after Jump to latest');
      equal(await exposed('chat-jump'), false, 'Jump to latest goes once nothing is unseen');
      await tap('chat-send');
      await wait(200);
      equal(atEnd(await metrics(evaluate, 'chat')), true, 'following a new message');
      await tap('chat-stream');
      await wait(200);
      equal(atEnd(await metrics(evaluate, 'chat')), true, 'following a message that grows');
    },
  },
  {
    name: 'Long list let go at its end stops following, so content that pushes the end out of view is unseen',
    async run({ tap, evaluate, text, wait, equal }) {
      await tap('page-long-chat');
      await wait(200);
      await tap('chat-let-go');
      for (let n = 0; n < 4; n += 1) await tap('chat-send');
      await wait(200);
      equal(atEnd(await metrics(evaluate, 'chat')), false, 'away from the end after messages arrived');
      equal(await text('chat-state'), 'not following away unseen', 'the state after messages arrived');
    },
  },
  {
    name: 'Long list follows again once the reader scrolls back to its end, and a message that grows below a reader who scrolled up is unseen',
    async run(t) {
      const { tap, evaluate, text, wait, equal } = t;
      await tap('page-long-chat');
      await wait(200);
      await tap('chat-let-go');
      await wheel(t, 'chat', -180);
      await wheel(t, 'chat', 2400);
      equal(await text('chat-state'), 'following at bottom', 'scrolling back to the end follows again after Let go');
      await tap('chat-send');
      await wait(250);
      equal([atEnd(await metrics(evaluate, 'chat')), await text('chat-state')], [true, 'following at bottom'], 'the new message is followed');
      await wheel(t, 'chat', -180);
      const before = (await metrics(evaluate, 'chat')).scrollHeight;
      for (let n = 0; n < 5; n += 1) await tap('chat-stream');
      await wait(200);
      equal([(await metrics(evaluate, 'chat')).scrollHeight > before, await text('chat-state'), await evaluate(`document.querySelector('[data-testid="chat-jump"]') !== null`)], [true, 'not following away unseen', true], 'the message grew while away, is unseen and Jump to latest shows');
    },
  },
  {
    name: 'Long list keeps the rows in view still as rows are added or removed above them while it is not following',
    async run(t) {
      const { tap, evaluate, text, wait, equal } = t;
      await tap('page-long-chat');
      await wait(200);
      await wheel(t, 'chat', -150);
      const ids = await mounted(evaluate, 'chat');
      const watched = ids[Math.floor(ids.length / 2)];
      const before = await topOf(evaluate, watched);
      await tap('chat-older');
      await wait(300);
      equal(Math.round(await topOf(evaluate, watched)), Math.round(before), 'the row in view after ten older messages arrive above it');
      await tap('chat-drop');
      await wait(300);
      equal(Math.round(await topOf(evaluate, watched)), Math.round(before), 'the row in view after two messages above it go');
      await tap('chat-send');
      await wait(300);
      equal(Math.round(await topOf(evaluate, watched)), Math.round(before), 'the row in view after a message arrives at the end');
      equal((await text('chat-state')).endsWith(' unseen'), true, 'the message that arrived is unseen');
      await tap('chat-older');
      await wait(300);
      equal(Math.round(await topOf(evaluate, watched)), Math.round(before), 'the row in view after more older messages arrive above it');
      equal((await text('chat-state')).endsWith(' unseen'), true, 'the message is still unseen');
    },
  },
  {
    name: 'Long list pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-long-chat');
      equal(await findings(), [], 'findings on the chat page');
      equal(await largestText('the chat page'), [], 'largest text size findings on the chat page');
    },
  },
  {
    name: 'WebKit: Long list that follows its end shows a new message at the end',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-long-chat');
      await click(page, 'chat-send');
      await page.waitForTimeout(200);
      equal(await page.evaluate(() => { const el = document.querySelector('[data-testid="chat"]'); return el.scrollHeight - el.scrollTop - el.clientHeight <= 1; }), true, 'at the end after Send');
    },
  },
];
