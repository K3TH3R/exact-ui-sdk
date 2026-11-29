const offCenter = (evaluate, option) => evaluate(`(() => { const list = document.querySelector('[data-testid="hour"]').getBoundingClientRect(); const o = document.querySelector('[data-testid="${option}"]').getBoundingClientRect(); return Math.round(Math.abs((o.top + o.height / 2) - (list.top + list.height / 2))); })()`);
const offset = (evaluate, option) => evaluate(`Number(getComputedStyle(document.querySelector('[data-testid="${option}"]')).getPropertyValue('--picker-offset'))`);
const settle = (wait) => wait(900);
const composing = (id, value, k) => `((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', isComposing: true, bubbles: true })); el.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', isComposing: true, bubbles: true, cancelable: true })); })(document.querySelector('[data-testid="${id}"]'))`;
const selection = (evaluate) => evaluate(`(({ selectionStart, selectionEnd, value }) => [selectionStart, selectionEnd, value.length])(document.querySelector('[data-testid="rename-input"]'))`);

export default [
  {
    name: 'Scroll picker shows the chosen option at the center from the start, selecting nothing, and gives each option its offset from the center',
    async run({ tap, evaluate, text, wait, equal }) {
      await tap('page-list-wheel');
      await wait(200);
      equal(await offCenter(evaluate, 'hour-07') <= 2, true, 'the chosen hour sits at the center');
      equal([await text('hour-value'), await text('hour-changes')], ['07', '0'], 'the value and the changes on open');
      equal([await offset(evaluate, 'hour-07'), await offset(evaluate, 'hour-08'), await offset(evaluate, 'hour-05')], [0, 1, -2], 'the offsets of the center, the next and the one two before');
    },
  },
  {
    name: 'Scroll picker selects the option at the center as a scroll passes it, and settles on the nearest option that is enabled',
    async run({ tap, boxOf, carrierCall, evaluate, text, wait, equal }) {
      await tap('page-list-wheel');
      await wait(200);
      const box = await boxOf('hour');
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX: 0, deltaY: 180 });
      await settle(wait);
      equal(await text('hour-value'), '12', 'the hour after scrolling five options down');
      equal(await offCenter(evaluate, 'hour-12') <= 2, true, 'the hour settles at the center');
      await evaluate(`document.querySelector('[data-testid="hour"]').scrollTop = 3.2 * 36`);
      await settle(wait);
      equal(await text('hour-value'), '02', 'the hour after a scroll that stops on the disabled 03');
      equal(await offCenter(evaluate, 'hour-02') <= 2, true, 'the wheel glides to 02');
    },
  },
  {
    name: 'Scroll picker keys select an option and glide to it without selecting the ones in between, passing over disabled options',
    async run({ tap, focus, key, evaluate, text, attribute, wait, equal }) {
      await tap('page-list-wheel');
      await focus('hour');
      await key('hour', 'ArrowDown');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-changes')], ['08', '1'], 'the hour and the changes after ArrowDown');
      equal(await offCenter(evaluate, 'hour-08') <= 2, true, '08 at the center');
      equal(await attribute('hour', 'aria-activedescendant'), 'hour-8', 'the list names the chosen option');
      await key('hour', 'PageUp');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-changes')], ['05', '2'], 'PageUp from 08 goes four to the disabled 04 and lands on 05 beside it, in one change');
      await key('hour', 'ArrowUp');
      await settle(wait);
      equal(await text('hour-value'), '02', 'ArrowUp from 05 passes over 04 and 03');
      await key('hour', 'End');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-changes')], ['23', '4'], 'End glides to 23 in one change');
      await key('hour', 'Home');
      await settle(wait);
      equal(await text('hour-value'), '00', 'Home');
      await key('hour', 'PageDown');
      await settle(wait);
      equal(await text('hour-picks'), '08,05,02,23,00,05', 'every option reported, once for each key: PageDown from 00 goes four to the disabled 04 and lands on 05');
    },
  },
  {
    name: 'Scroll picker Page Down moves by the options that fit in the list less one, from the measured sizes, and reports only where it lands',
    async run({ tap, focus, key, evaluate, text, wait, equal }) {
      await tap('page-list-wheel');
      await wait(200);
      await focus('hour');
      equal(await evaluate(`((list) => Math.round(list.clientHeight / list.querySelector('[role=option]').getBoundingClientRect().height) - 1)(document.querySelector('[data-testid="hour"]'))`), 4, 'a page of the 180 px list over 36 px options');
      await key('hour', 'PageDown');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-picks')], ['11', '11'], 'PageDown from 07 lands on 11, and only 11 is reported');
      equal(await offCenter(evaluate, 'hour-11') <= 2, true, '11 at the center');
      await key('hour', 'PageUp');
      await settle(wait);
      equal(await text('hour-picks'), '11,07', 'PageUp goes back four');
    },
  },
  {
    name: 'Scroll picker under reduced motion jumps to the option a key chooses instead of gliding',
    async run({ tap, focus, key, carrierCall, evaluate, text, wait, equal }) {
      await carrierCall('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await tap('page-list-wheel');
      await wait(200);
      await focus('hour');
      await evaluate(`(() => { window.__behaviors = []; const scroll = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (options) { window.__behaviors.push(options?.behavior); return scroll.call(this, options); }; })()`);
      await key('hour', 'End');
      await settle(wait);
      equal([await text('hour-value'), await evaluate('window.__behaviors')], ['23', ['instant']], 'End asks for an instant scroll');
      await carrierCall('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    },
  },
  {
    name: 'Scroll picker in a list a transform scales centers its chosen option at offset 0',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-list-wheel');
      await wait(200);
      const off = () => evaluate(`(() => { const list = document.querySelector('[data-testid="minute"]').getBoundingClientRect(); const o = document.querySelector('[data-testid="minute-30"]').getBoundingClientRect(); return Math.round(Math.abs((o.top + o.height / 2) - (list.top + list.height / 2))); })()`);
      equal(await off() <= 2, true, 'the chosen minute at the center of the scaled list');
      equal(await offset(evaluate, 'minute-30'), 0, 'the chosen minute at offset 0');
    },
  },
  {
    name: 'Scroll picker selects a pressed option once and glides to it, and a value set from outside glides there without a change',
    async run({ tap, evaluate, text, attribute, wait, equal }) {
      await tap('page-list-wheel');
      await wait(200);
      await tap('hour-09');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-changes')], ['09', '1'], 'the hour and the changes after a press on 09');
      equal(await offCenter(evaluate, 'hour-09') <= 2, true, '09 at the center');
      await tap('hour-outside');
      await settle(wait);
      equal([await text('hour-value'), await text('hour-changes')], ['18', '1'], 'the value from outside, with no change reported');
      equal(await offCenter(evaluate, 'hour-18') <= 2, true, '18 at the center');
      equal(await attribute('hour', 'aria-activedescendant'), 'hour-18', 'the list names the new option');
    },
  },
  {
    name: 'Inline edit Enter starts with the text selected, Enter saves once and focus goes back to the item',
    async run({ tap, focus, key, evaluate, text, focusedId, equal }) {
      await tap('page-list-rename');
      await focus('playlist-0');
      await key('playlist-0', 'Enter');
      equal(await focusedId(), 'rename-input', 'focus in the field');
      equal(await selection(evaluate), [0, 11, 11], 'the whole name selected');
      await evaluate(`((el) => { el.value = 'Evening run'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="rename-input"]'))`);
      await key('rename-input', 'Enter');
      equal(await text('playlist-0'), 'Evening run', 'the saved name');
      equal(await text('rename-commits'), '1', 'one save for one Enter, though the field left with focus');
      equal(await focusedId(), 'playlist-0', 'focus back on the item');
    },
  },
  {
    name: 'Inline edit an Enter that confirms an input method\'s text does not save',
    async run({ tap, focus, key, evaluate, text, exposed, equal }) {
      await tap('page-list-rename');
      await focus('playlist-0');
      await key('playlist-0', 'F2');
      await evaluate(`((el) => { el.value = '東京'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', isComposing: true, bubbles: true })); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })); })(document.querySelector('[data-testid="rename-input"]'))`);
      equal(await exposed('rename-input'), true, 'still editing after the composing Enter');
      equal(await text('rename-commits'), '0', 'nothing saved');
      await key('rename-input', 'Enter');
      equal(await text('playlist-0'), '東京', 'saved by the next Enter');
    },
  },
  {
    name: 'Inline edit Escape and Tab on a playlist while an input method composes keep editing and keep the text',
    async run({ tap, focus, key, evaluate, exposed, value, text, equal }) {
      await tap('page-list-rename');
      await focus('playlist-0');
      await key('playlist-0', 'F2');
      await evaluate(composing('rename-input', '東京', 'Escape'));
      equal([await exposed('rename-input'), await value('rename-input')], [true, '東京'], 'the playlist field after a composing Escape');
      await evaluate(composing('rename-input', '東京駅', 'Tab'));
      equal([await exposed('rename-input'), await value('rename-input'), await text('rename-commits')], [true, '東京駅', '0'], 'the playlist field after a composing Tab');
    },
  },
  {
    name: 'Inline edit Escape and Tab on a field while an input method composes keep editing and keep the text',
    async run({ tap, key, evaluate, exposed, value, text, focusedId, equal }) {
      await tap('page-list-fields');
      await tap('field-rename');
      await evaluate(composing('field-input', 'ランプ', 'Escape'));
      equal([await exposed('field-input'), await value('field-input')], [true, 'ランプ'], 'the name field after a composing Escape');
      await evaluate(composing('field-input', 'ランプ台', 'Tab'));
      equal([await exposed('field-input'), await value('field-input'), await focusedId()], [true, 'ランプ台', 'field-input'], 'the name field after a composing Tab');
      await key('field-input', 'Enter');
      equal(await text('field-name'), 'ランプ台', 'saved by the next Enter');
    },
  },
  {
    name: 'Inline edit Enter or F2 with a modifier held does not start editing, and plain Enter does',
    async run({ tap, focus, key, exposed, value, equal }) {
      await tap('page-list-rename');
      await focus('playlist-0');
      await key('playlist-0', 'Control+Enter');
      await key('playlist-0', 'Alt+F2');
      await key('playlist-0', 'Meta+Enter');
      equal(await exposed('rename-input'), false, 'no playlist field after modified Enter and F2');
      await key('playlist-0', 'Enter');
      equal(await value('rename-input'), 'Morning run', 'plain Enter edits the playlist');
    },
  },
  {
    name: 'Inline edit Enter or F2 on a field with Control held does not start editing, and plain Enter does',
    async run({ tap, focus, key, exposed, value, equal }) {
      await tap('page-list-fields');
      await focus('field-price');
      await key('field-price', 'Control+Enter');
      await key('field-price', 'Control+F2');
      equal(await exposed('field-input'), false, 'no price field after Control+Enter and Control+F2');
      await key('field-price', 'Enter');
      equal(await value('field-input'), '24.50', 'plain Enter edits the price');
    },
  },
  {
    name: 'Inline edit typing a character starts over with it, Escape puts the text back, and a double click starts editing',
    async run({ tap, focus, key, value, text, focusedId, doubleClick, evaluate, equal }) {
      await tap('page-list-rename');
      await focus('playlist-1');
      await key('playlist-1', 'x');
      equal(await value('rename-input'), 'x', 'the field holds the character typed');
      equal(await selection(evaluate), [1, 1, 1], 'the caret after it');
      await key('rename-input', 'Escape');
      equal(await text('playlist-1'), 'Focus', 'the name after Escape');
      equal(await text('rename-escapes-around'), '0', 'the page around the list does not hear the Escape that ended editing');
      await key('playlist-1', 'Escape');
      equal(await text('rename-escapes-around'), '1', 'the page hears an Escape pressed on an item');
      equal(await focusedId(), 'playlist-1', 'focus back on the item');
      await doubleClick('playlist-2');
      equal(await value('rename-input'), 'Road trip', 'a double click edits the name');
    },
  },
  {
    name: 'Inline edit keeps the record it started on when the caller removes a row above it, and ends without saving when the caller removes that record',
    async run({ tap, focus, key, evaluate, text, exposed, focusedId, value, equal }) {
      const typedThenRemoved = (name) => `((el) => { el.value = ${JSON.stringify(name)}; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); document.querySelector('[data-testid="rename-remove-first"]').click(); })(document.querySelector('[data-testid="rename-input"]'))`;
      await tap('page-list-rename');
      await focus('playlist-1');
      await key('playlist-1', 'F2');
      await evaluate(typedThenRemoved('Deep focus'));
      equal(await focusedId(), 'rename-input', 'the field keeps focus as the row above it goes');
      await key('rename-input', 'Enter');
      equal([await text('playlist-1'), await text('playlist-2'), await text('rename-commits')], ['Deep focus', 'Road trip', '1'], 'Enter saved the record that was being edited');
      equal(await focusedId(), 'playlist-1', 'focus back on that record');
      await key('playlist-1', 'F2');
      await evaluate(typedThenRemoved('Deleted draft'));
      equal([await exposed('rename-input'), await exposed('playlist-1'), await text('playlist-2'), await text('rename-commits')], [false, false, 'Road trip', '1'], 'the edited record gone, the edit ended and nothing saved to another');
      await focus('playlist-2');
      await key('playlist-2', 'F2');
      equal(await value('rename-input'), 'Road trip', 'the next record starts editing');
    },
  },
  {
    name: 'Inline edit text that does not save keeps editing, unchanged text ends without saving, and focus leaving saves without pulling focus back',
    async run({ tap, focus, key, evaluate, exposed, text, focusedId, equal }) {
      await tap('page-list-rename');
      await focus('playlist-2');
      await key('playlist-2', 'Enter');
      await evaluate(`((el) => { el.value = '  '; el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true })); })(document.querySelector('[data-testid="rename-input"]'))`);
      await key('rename-input', 'Enter');
      equal(await exposed('rename-input'), true, 'still editing after Enter on blank text');
      await key('rename-input', 'Tab');
      equal(await focusedId(), 'rename-input', 'Tab with blank text keeps focus in the field');
      await evaluate(`((el) => { el.value = 'Road trip'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="rename-input"]'))`);
      await key('rename-input', 'Enter');
      equal([await text('playlist-2'), await text('rename-commits')], ['Road trip', '0'], 'unchanged text ends with no save');
      await key('playlist-2', 'Enter');
      await evaluate(`((el) => { el.value = 'Long drive'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="rename-input"]'))`);
      await tap('rename-after');
      equal([await text('playlist-2'), await text('rename-commits')], ['Long drive', '1'], 'focus leaving saved once');
      equal(await focusedId(), 'rename-after', 'focus stays where it went');
    },
  },
  {
    name: 'Inline edit Enter and Escape after the button that started editing left go to the focusable row around the field, and Tab saves and moves focus on to the next field',
    async run({ tap, key, evaluate, text, focusedId, exposed, equal }) {
      await tap('page-list-fields');
      await tap('field-rename');
      equal(await exposed('field-rename'), false, 'the Rename button is gone while editing');
      await evaluate(`((el) => { el.value = 'Floor lamp'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="field-input"]'))`);
      await key('field-input', 'Enter');
      equal([await text('field-name'), await focusedId()], ['Floor lamp', 'field-row-name'], 'the name saved, and focus on the row around it');
      await tap('field-rename');
      equal(await evaluate(`document.activeElement.parentElement.closest('[tabindex]').id`), 'field-row-name', 'the focusable element around the field');
      await key('field-input', 'Escape');
      equal([await text('field-name'), await focusedId()], ['Floor lamp', 'field-row-name'], 'Escape kept the name, and focus is on the row around it');
      await tap('field-rename');
      await evaluate(`((el) => { el.value = 'Wall lamp'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="field-input"]'))`);
      await key('field-input', 'Tab');
      equal(await text('field-name'), 'Wall lamp', 'Tab saved the name');
      equal(await focusedId(), 'field-price', 'focus moved on to the price');
    },
  },
  {
    name: 'Inline edit Shift+Tab saves and moves back to the previous field, and from the first field goes back where editing started',
    async run({ tap, focus, key, evaluate, text, focusedId, equal }) {
      await tap('page-list-fields');
      await focus('field-price');
      await key('field-price', 'F2');
      await evaluate(`((el) => { el.value = '30'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="field-input"]'))`);
      await key('field-input', 'Shift+Tab');
      equal([await text('field-price'), await focusedId()], ['30', 'field-name'], 'the price saved, and focus on the name before it');
      await key('field-name', 'F2');
      await key('field-input', 'Shift+Tab');
      equal(await focusedId(), 'field-name', 'nothing before the name, so focus goes back to it');
    },
  },
  {
    name: 'Inline edit refuses a price that is no number and keeps editing, and a read-only value does not start editing',
    async run({ tap, focus, key, evaluate, text, exposed, focusedId, equal }) {
      await tap('page-list-fields');
      await focus('field-price');
      await key('field-price', 'Enter');
      await evaluate(`((el) => { el.value = 'cheap'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="field-input"]'))`);
      await key('field-input', 'Tab');
      equal([await text('field-refused'), await focusedId()], ['Price needs a number', 'field-input'], 'the refusal, with focus kept in the field');
      await key('field-input', 'Escape');
      await focus('field-sku');
      await key('field-sku', 'Enter');
      equal(await exposed('field-input'), false, 'no field for the read-only SKU');
    },
  },
  {
    name: 'Scroll picker of options of different heights chooses the option whose measured center a scroll stops on',
    async run({ tap, boxOf, carrierCall, evaluate, text, wait, equal }) {
      await tap('page-list-strip');
      await wait(200);
      const box = await boxOf('sizes');
      const centered = () => evaluate(`(() => { const l = document.querySelector('[data-testid="sizes"]').getBoundingClientRect(); return [...document.querySelectorAll('[data-testid="sizes"] [role=option]')].map((o) => { const r = o.getBoundingClientRect(); return [o.textContent, Math.abs(r.top + r.height / 2 - l.top - l.height / 2)]; }).sort((a, b) => a[1] - b[1])[0]; })()`);
      equal([await text('sizes-value'), (await centered())[0]], ['A', 'A'], 'the first option of 20 px at the center on open');
      for (const [delta, expected] of [[100, 'C'], [65, 'D'], [-96, 'B']]) {
        await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX: 0, deltaY: delta });
        await wait(700);
        const [at, off] = await centered();
        equal([await text('sizes-value'), at, off < 1], [expected, expected, true], `the option chosen and centered after a scroll of ${delta} px over options of 20, 80, 32, 60 and 20 px`);
      }
    },
  },
  {
    name: 'Scroll picker as a horizontal strip in right-to-left text runs from the right, Left moves to the next option, and a press centers one',
    async run({ tap, focus, key, evaluate, text, wait, equal }) {
      await tap('page-list-strip');
      await wait(200);
      const centered = (at) => evaluate(`(() => { const l = document.querySelector('[data-testid="chapters"]').getBoundingClientRect(); const o = document.querySelector('#chapters-${at}').getBoundingClientRect(); return Math.abs(o.x + o.width / 2 - l.x - l.width / 2) < 1; })()`);
      equal([await text('chapters-value'), await centered(0)], ['0', true], 'the first chapter at the center on open');
      equal(await evaluate(`(() => { const l = document.querySelector('[data-testid="chapters"]').getBoundingClientRect(); return document.querySelector('#chapters-1').getBoundingClientRect().x < l.x + l.width / 2; })()`), true, 'the next chapter to the left of the center');
      await focus('chapters');
      await key('chapters', 'ArrowLeft');
      await wait(600);
      equal([await text('chapters-value'), await centered(1)], ['1', true], 'ArrowLeft moves to the next chapter');
      await tap('chapters-3');
      await wait(600);
      equal([await text('chapters-value'), await centered(3)], ['3', true], 'a press centers chapter 3');
      await focus('chapters');
      await key('chapters', 'ArrowRight');
      await wait(600);
      equal([await text('chapters-value'), await centered(2)], ['2', true], 'ArrowRight moves back');
    },
  },
  {
    name: 'List editing pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-list-wheel');
      equal(await findings(), [], 'findings on the wheel page');
      equal(await largestText('the wheel page'), [], 'largest text size findings on the wheel page');
    },
  },
  {
    name: 'WebKit: Scroll picker End glides to the last hour on a real clock in one change, choosing none of the hours it passes',
    engine: 'webkit',
    async run({ pageAt, focus, key, equal }) {
      const page = await pageAt('page-list-wheel', { clock: 'real' });
      await focus(page, 'hour');
      await key(page, 'End');
      await page.waitForTimeout(1500);
      equal([await page.locator('[data-testid="hour-value"]').textContent(), await page.locator('[data-testid="hour-changes"]').textContent()], ['23', '1'], 'the hour and the changes after End');
    },
  },
  {
    name: 'WebKit: Scroll picker under reduced motion jumps to the last hour on a real clock, with no scroll between',
    engine: 'webkit',
    async run({ pageAt, focus, key, equal }) {
      const page = await pageAt('page-list-wheel', { clock: 'real' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await focus(page, 'hour');
      await page.waitForTimeout(250);
      await page.locator('#hour').evaluate((el) => { window.__offsets = []; el.addEventListener('scroll', () => window.__offsets.push(el.scrollTop)); });
      await key(page, 'End');
      await page.waitForTimeout(1100);
      const [reduced, final, offsets] = await page.locator('#hour').evaluate((el) => [matchMedia('(prefers-reduced-motion: reduce)').matches, el.scrollTop, window.__offsets]);
      equal([reduced, offsets.length > 0 && offsets.every((y) => y === final), await page.locator('[data-testid="hour-value"]').textContent()], [true, true, '23'], 'every scroll offset seen is the last');
    },
  },
  {
    name: 'WebKit: Inline edit starts with Enter and saves with Enter',
    engine: 'webkit',
    async run({ pageAt, focus, key, equal }) {
      const page = await pageAt('page-list-rename');
      await focus(page, 'playlist-0');
      await key(page, 'Enter');
      await page.keyboard.type('Run');
      await key(page, 'Enter');
      await page.waitForTimeout(50);
      equal(await page.locator('[data-testid="playlist-0"]').textContent(), 'Run', 'the saved name');
    },
  },
];
