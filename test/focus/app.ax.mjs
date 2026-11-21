
export default [
  {
    name: 'Focus recovery page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-focus');
      equal(await largestText('the focus page'), [], 'largest text size findings on the focus page');
    },
  },
  {
    name: 'Focus moves to the caller\'s target from an ancestor that holds it',
    async run({ tap, focus, evaluate, focusedId, equal }) {
      await tap('page-focus');
      await focus('focus-main');
      equal(await focusedId(), 'focus-main', 'the focus on the ancestor');
      await evaluate(`document.querySelector('[data-testid="focus-into-main"]').click()`);
      equal(await focusedId(), 'main-next', 'the focus after the caller moved it from the ancestor');
    },
  },
  {
    name: 'Focus recovery holder is empty in Chromium once a removed row\'s focus falls back outside every part',
    async run({ tap, text, focusedId, equal }) {
      await tap('page-focus');
      for (const id of ['laptop', 'phone', 'tablet']) await tap(`end-${id}`);
      equal([await focusedId(), await text('focus-holder')], ['devices-heading', 'holder:none'], 'the focus and the holder after the last session ended');
    },
  },
  {
    name: 'WebKit: focus recovery moves focus from an ended session to the row that takes its place, then the last row, then the heading, and leaves focus that moved elsewhere',
    engine: 'webkit',
    async run({ pageAt, click, focusedId, equal }) {
      const page = await pageAt('page-focus');
      await click(page, 'end-laptop');
      equal(await focusedId(page), 'end-phone', 'the focus after ending laptop, the first session');
      await click(page, 'end-tablet');
      equal(await focusedId(page), 'end-phone', 'the focus after ending tablet, the last session');
      await click(page, 'end-phone');
      equal(await focusedId(page), 'devices-heading', 'the focus after ending phone, the only session');
      equal(await page.locator('[data-testid="focus-holder"]').textContent(), 'holder:[phone]', 'the holder once the last session ended, which WebKit leaves as the removed row since it sends no focusout');
      await click(page, 'focus-restore');
      await click(page, 'tree-b');
      equal(await focusedId(page), 'tree-a', 'the focus after removing the child b');
      await click(page, 'focus-end-phone');
      equal(await focusedId(page), 'focus-end-phone', 'the focus after a press outside the rows ended phone');
    },
  },
  {
    name: 'WebKit: focus follows a task the caller moves to another list, a later removal recovers focus, and a later move leaves focus that went elsewhere',
    engine: 'webkit',
    async run({ pageAt, advance, click, key, focus, focusedId, equal }) {
      const page = await pageAt('page-focus', { clock: 'playwright' });
      await focus(page, 'task-write');
      await key(page, 'Enter');
      equal([await focusedId(page), await page.locator('[data-testid="done-tasks"]').textContent()], ['task-write', 'write'], 'the focus and the done list after Enter on write');
      await click(page, 'later-laptop');
      await advance(page, 283);
      equal(await focusedId(page), 'later-laptop', 'the focus 299 ms after the press on laptop, before it ends');
      await advance(page, 1);
      equal(await focusedId(page), 'end-phone', 'the focus once laptop ended 300 ms after its press');
      await click(page, 'task-later-review');
      await click(page, 'focus-outside');
      await advance(page, 450);
      equal([await focusedId(page), await page.locator('[data-testid="done-tasks"]').textContent()], ['focus-outside', 'write,review'], 'the focus and the done list once review moved 300 ms after focus went outside');
      await click(page, 'focus-lock');
      equal(await focusedId(page), 'focus-after', 'the focus after Lock disabled itself');
    },
  },
  {
    name: 'WebKit: focus recovery reports nothing for moves inside a part, and recovers a row keyed with an empty string and a part whose key changed',
    engine: 'webkit',
    async run({ pageAt, click, key, focus, focusedId, equal }) {
      const page = await pageAt('page-focus');
      const log = () => page.locator('[data-testid="focus-log"]').textContent();
      await focus(page, 'end-laptop');
      await key(page, 'Tab');
      equal([await focusedId(page), await log()], ['later-laptop', '[laptop]'], 'the focus and the reports after Tab inside the laptop row');
      await key(page, 'Tab');
      equal([await focusedId(page), await log()], ['end-phone', '[laptop],none,[phone]'], 'the focus and the reports after Tab into the phone row');
      await click(page, 'blank-');
      equal(await focusedId(page), 'blank-x', 'the focus after removing the row keyed with an empty string');
      await click(page, 'draft-save');
      await key(page, 'Tab');
      equal([await focusedId(page), await page.locator('[data-testid="focus-holder"]').textContent()], ['draft-remove', 'holder:[saved]'], 'the focus and the holder after saving the draft and Tab inside it');
      await key(page, 'Enter');
      equal(await focusedId(page), 'draft-fallback', 'the focus after removing the part whose key changed from draft to saved');
    },
  },
];
