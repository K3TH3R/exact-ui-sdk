const KEYS = { Enter: 13, Tab: 9, Escape: 27, F2: 113, PageDown: 34 };
const press = async ({ carrierCall, wait }, k) => {
  for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: KEYS[k], ...(k === 'Enter' && type === 'rawKeyDown' ? { text: '\r' } : {}) });
  await wait(50);
};
const centerOf = (evaluate, selector) => evaluate(`((r) => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`);
const click = async ({ carrierCall, evaluate, wait }, selector, modifiers = 0) => {
  const [x, y] = await centerOf(evaluate, selector);
  for (const type of ['mousePressed', 'mouseReleased']) await carrierCall('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, modifiers, clickCount: 1 });
  await wait(100);
};
const focusOn = (evaluate, selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
const typed = (selector, value) => `((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector(${JSON.stringify(selector)}))`;
const pasteInto = (evaluate, text) => evaluate(`((el) => { const data = new DataTransfer(); data.setData('text/plain', ${JSON.stringify(text)}); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); })(document.activeElement)`);
const cells = (evaluate) => evaluate(`[...document.querySelectorAll('[role=gridcell]')].map((c) => c.textContent)`);
const textOf = (evaluate, selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);

export default [
  {
    name: 'README example of editing in place keeps the record it started on when a row above it goes, and saves nothing when its record goes',
    async run(t) {
      const { tap, evaluate, wait, equal } = t;
      await tap('page-edit');
      await focusOn(evaluate, '#playlist-1');
      await press(t, 'F2');
      await evaluate(typed('#rename', 'Deep focus'));
      await evaluate(`document.querySelector('[data-testid="edit-remove-first"]').click()`);
      await wait(50);
      await press(t, 'Enter');
      equal([await textOf(evaluate, '#playlist-1'), await textOf(evaluate, '#playlist-2')], ['Deep focus', 'Road trip'], 'Enter saved the record being edited after the row above it went');
      await focusOn(evaluate, '#playlist-1');
      await press(t, 'F2');
      await evaluate(typed('#rename', 'Deleted draft'));
      await evaluate(`document.querySelector('[data-testid="edit-remove-first"]').click()`);
      await wait(50);
      equal([await evaluate(`document.querySelector('#rename') === null`), await textOf(evaluate, '#playlist-2')], [true, 'Road trip'], 'the edited record gone, the session ended and nothing saved');
      await focusOn(evaluate, '#playlist-2');
      await press(t, 'F2');
      equal(await evaluate(`document.querySelector('#rename')?.value ?? null`), 'Road trip', 'the next record starts editing');
    },
  },
  {
    name: 'README example of a wheel pages by the options that fit less one, and jumps under reduced motion',
    async run(t) {
      const { tap, evaluate, carrierCall, text, wait, equal } = t;
      await carrierCall('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await tap('page-wheel');
      await wait(200);
      await focusOn(evaluate, '#wheel');
      await evaluate(`(() => { window.__behaviors = []; const scroll = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (options) { window.__behaviors.push(options?.behavior); return scroll.call(this, options); }; })()`);
      await press(t, 'PageDown');
      await wait(300);
      equal([await text('wheel-picks'), await evaluate('window.__behaviors')], ['11', ['instant']], 'Page Down from 07 picks 11 and jumps there');
      await carrierCall('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    },
  },
  {
    name: 'README example of selection starts a Shift+click range where keyboard focus entered, and moves the Tab stop off a removed option',
    async run(t) {
      const { tap, evaluate, text, wait, equal } = t;
      const option = (name) => `[role=option]:nth-child(${['notes.txt', 'photo.png', 'report.pdf', 'song.mp3'].indexOf(name) + 1})`;
      await tap('page-files');
      await focusOn(evaluate, option('notes.txt'));
      await click(t, option('report.pdf'), 8);
      equal(await text('files-value'), 'notes.txt, photo.png, report.pdf', 'the range from the option focus entered on');
      await click(t, option('notes.txt'));
      const stops = () => evaluate(`[...document.querySelectorAll('[role=option]')].filter((el) => el.tabIndex === 0).map((el) => el.textContent)`);
      equal(await stops(), ['notes.txt'], 'the clicked option holds the Tab stop');
      await evaluate(`document.querySelector('[data-testid="files-remove-first"]').click()`);
      await wait(50);
      equal(await stops(), ['photo.png'], 'the first option left holds it once the clicked one is removed');
    },
  },
  {
    name: 'README example of a lasso lets go on Escape after focus has left the surface',
    async run(t) {
      const { tap, evaluate, carrierCall, focusedId, text, wait, equal } = t;
      await tap('page-board');
      const [bx, by] = await evaluate(`((r) => [r.x, r.y])(document.querySelector('#board').getBoundingClientRect())`);
      const mouse = (type, x, y, buttons) => carrierCall('Input.dispatchMouseEvent', { type, x: bx + x, y: by + y, button: 'left', buttons, clickCount: 1 });
      await mouse('mousePressed', 8, 150, 1);
      await mouse('mouseMoved', 100, 30, 1);
      await wait(50);
      const drawn = () => evaluate(`document.querySelector('#board [aria-hidden=true]') !== null`);
      equal(await drawn(), true, 'a rectangle while the pointer is held');
      await press(t, 'Tab');
      equal(await focusedId(), 'board-after', 'Tab moved focus past the surface');
      await press(t, 'Escape');
      equal(await drawn(), false, 'Escape let go of the rectangle');
      await mouse('mouseReleased', 100, 30, 0);
      await wait(50);
      equal(await text('board-value'), '', 'nothing selected after the lift');
    },
  },
  {
    name: 'README example of a cell range keeps focus on the active cell through a Shift+click',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-sheet');
      await click(t, '#cell-0-0');
      await click(t, '#cell-1-1', 8);
      equal(await evaluate(`[document.activeElement.id, document.querySelector('[role=gridcell][tabindex="0"]').id, document.querySelector('#cell-1-1').getAttribute('aria-selected')]`), ['cell-0-0', 'cell-0-0', 'true'], 'focus, the Tab stop and the range after Shift+click on B2');
    },
  },
  {
    name: 'README example of copying and pasting cells pastes after keyboard focus and after a click',
    async run(t) {
      const { tap, evaluate, wait, equal } = t;
      await tap('page-paste');
      await focusOn(evaluate, '[role=gridcell]');
      await pasteInto(evaluate, '37');
      await wait(50);
      equal(await cells(evaluate), ['37', '2', '3', '4'], 'a paste after keyboard focus reached the first cell');
      await click(t, '[role=row]:nth-child(2) [role=gridcell]:nth-child(2)');
      await pasteInto(evaluate, '9');
      await wait(50);
      equal(await cells(evaluate), ['37', '2', '3', '9'], 'a paste after a click on the last cell');
    },
  },
  {
    name: 'README example of a log stops following when scrolled up and follows again once scrolled back to the end',
    async run(t) {
      const { tap, evaluate, carrierCall, wait, equal } = t;
      await tap('page-log');
      const add = () => evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Add a line').click()`);
      for (let n = 0; n < 15; n += 1) await add();
      await wait(200);
      const [x, y] = await centerOf(evaluate, '#log');
      const scroll = async (deltaY) => { await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }); await wait(350); };
      const jump = () => evaluate(`[...document.querySelectorAll('button')].some((b) => b.textContent === 'Jump to latest')`);
      const atEnd = () => evaluate(`((el) => el.scrollHeight - el.scrollTop - el.clientHeight <= 1)(document.querySelector('#log'))`);
      await scroll(-150);
      await add();
      await wait(200);
      equal([await atEnd(), await jump()], [false, true], 'a line added while scrolled up is unseen');
      await scroll(2400);
      equal(await jump(), false, 'scrolling back to the end sees it');
      await add();
      await wait(250);
      equal(await atEnd(), true, 'the next line is followed');
    },
  },
  {
    name: 'README examples of lists have no findings',
    async run({ tap, findings, equal }) {
      await tap('page-files');
      equal(await findings(), [], 'findings on the files page');
    },
  },
  {
    name: 'WebKit: README example of copying cells copies the range a click and a Shift+click select',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-paste', { clock: 'real' });
      await page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (text) => { window.__copied = text; return Promise.resolve(); } } }); });
      await page.locator('[role=gridcell]').first().click();
      await page.locator('[role=gridcell]').last().click({ modifiers: ['Shift'] });
      await page.waitForTimeout(50);
      await page.evaluate(() => document.activeElement.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true })));
      await page.waitForTimeout(50);
      equal(await page.evaluate(() => [document.activeElement.textContent, window.__copied]), ['1', '1\t2\n3\t4'], 'focus stays on the first cell and the copy holds the whole range');
    },
  },
];
