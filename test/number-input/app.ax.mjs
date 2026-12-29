const EXACT = { exact: true };
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, PageUp: 33, PageDown: 34, Home: 36, End: 35, Enter: 13, Tab: 9 };
const MODIFIERS = { Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Shift: ['ShiftLeft', 16, 8] };

const chord = async (s, text, { repeat = 1, up = true } = {}) => {
  const parts = text.split('+');
  const key = parts.pop();
  let modifiers = 0;
  for (const name of parts) {
    const [code, keyCode, bit] = MODIFIERS[name];
    modifiers |= bit;
    await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: keyCode, modifiers });
  }
  for (let at = 0; at < repeat; at += 1) await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers, autoRepeat: at > 0 });
  if (up) await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers });
  for (const name of [...parts].reverse()) {
    const [code, keyCode, bit] = MODIFIERS[name];
    modifiers &= ~bit;
    await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: keyCode, modifiers });
  }
  await s.wait(0);
};
const keyUp = async (s, key) => {
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key] });
  await s.wait(0);
};
const fill = async (s, testId, text) => {
  await s.focus(testId);
  await s.evaluate(`document.querySelector('[data-testid="${testId}"]').select()`);
  await s.insertText(text);
};
const center = (s, testId) => s.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector('[data-testid="${testId}"]').getBoundingClientRect())`);
const drag = async (s, testId, distance, { modifier = null, steps = Math.abs(distance), vertical = false } = {}) => {
  const [x, y] = await center(s, testId);
  const bits = modifier ? MODIFIERS[modifier][2] : 0;
  if (modifier) await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: modifier, code: MODIFIERS[modifier][0], windowsVirtualKeyCode: MODIFIERS[modifier][1], modifiers: bits });
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', modifiers: bits });
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers: bits });
  await s.wait(16);
  for (let at = 1; at <= steps; at += 1) {
    const moved = (distance * at) / steps;
    await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: vertical ? x : x + moved, y: vertical ? y + moved : y, button: 'left', buttons: 1, modifiers: bits });
    await s.wait(16);
  }
  const end = vertical ? [x, y + distance] : [x + distance, y];
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: end[0], y: end[1], button: 'left', buttons: 0, clickCount: 1, modifiers: bits });
  if (modifier) await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: modifier, code: MODIFIERS[modifier][0], windowsVirtualKeyCode: MODIFIERS[modifier][1], modifiers: 0 });
  await s.wait(16);
};
const holdOn = async (s, testId) => {
  const [x, y] = await center(s, testId);
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await s.wait(16);
  return [x, y];
};
const letGo = async (s, [x, y]) => {
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await s.wait(16);
};
const wheelOn = async (s, testId, deltaY) => {
  const [x, y] = await center(s, testId);
  await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  await s.wait(16);
};
const scriptClick = async (s, testId) => { await s.evaluate(`document.querySelector('[data-testid="${testId}"]').click()`); await s.wait(32); };
const values = (s) => Promise.all(['quantity', 'amount'].map((id) => s.value(id)));
const statuses = (s) => Promise.all(['Last action', 'Committed', 'Submitted'].map((name) => s.statusText(name)));
const KITCHEN = ['empty', 'default', 'null', 'negative', 'no-name', 'large', 'min-max', 'at-min', 'decimals', 'quarter', 'step-from-min', 'large-step', 'currency', 'currency-whole', 'percent', 'percent-open', 'grid', 'seven-tenths', 'empty-min', 'within', 'new-format', 'wheel', 'disabled', 'read-only', 'field', 'controlled', 'clamped', 'scrub', 'scrub-vertical', 'scrub-slow', 'scrub-rtl', 'scrub-transformed', 'scrub-outside', 'scrub-disabled', 'rtl', 'transformed'];

export default [
  {
    name: 'Number input starts with its value formatted: Quantity 1 and Amount $1,234.50',
    async run(s) {
      await s.tap('page-number-input');
      s.equal(await values(s), ['1', '$1,234.50'], 'the text of Quantity and Amount');
      s.equal([await s.one('textbox', 'Quantity', EXACT), await s.one('textbox', 'Amount', EXACT)], ['quantity', 'amount'], 'the text boxes named Quantity and Amount');
    },
  },
  {
    name: 'Number input ArrowUp and ArrowDown step Quantity and report each value',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'ArrowUp');
      s.equal(await s.value('quantity'), '2', 'Quantity after ArrowUp');
      await chord(s, 'ArrowUp');
      await chord(s, 'ArrowDown');
      s.equal([await s.value('quantity'), await s.lastAction()], ['2', 'quantity:2'], 'Quantity and the last action after ArrowUp and ArrowDown');
    },
  },
  {
    name: 'Number input full-width digits typed into an empty Quantity commit as 12 on Enter',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '');
      await s.evaluate(`((el) => { el.value = ''; el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true })); })(document.querySelector('[data-testid="quantity"]'))`);
      await s.insertText('１２');
      await chord(s, 'Enter');
      s.equal([await s.value('quantity'), await s.lastAction()], ['12', 'quantity:12'], 'Quantity and the last action after typing full-width 12 and Enter');
    },
  },
  {
    name: 'Number input Shift with ArrowUp steps Quantity by the large step, to 11',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'Shift+ArrowUp');
      s.equal(await s.value('quantity'), '11', 'Quantity after Shift+ArrowUp');
    },
  },
  {
    name: 'Number input End and Home go to the maximum and the minimum of Quantity',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'End');
      s.equal(await s.value('quantity'), '99', 'Quantity after End');
      await chord(s, 'Home');
      s.equal(await s.value('quantity'), '1', 'Quantity after Home');
    },
  },
  {
    name: 'Number input ArrowDown at the minimum of Quantity keeps 1',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'ArrowDown');
      s.equal([await s.value('quantity'), await s.lastAction()], ['1', ''], 'Quantity and the last action after ArrowDown at 1');
    },
  },
  {
    name: 'Number input three ArrowUps keep the cents of Amount exact, $1234.53 while focused',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('amount');
      for (let at = 0; at < 3; at += 1) await chord(s, 'ArrowUp');
      s.equal([await s.value('amount'), await s.lastAction()], ['$1234.53', 'amount:1234.53'], 'Amount and the last action after three ArrowUps');
    },
  },
  {
    name: 'Number input focused field shows its value without group separators and restores them on blur',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('amount');
      s.equal(await s.value('amount'), '$1234.50', 'Amount without group separators while focused');
      await s.focus('quantity');
      s.equal(await s.value('amount'), '$1,234.50', 'Amount with group separators once blurred');
    },
  },
  {
    name: 'Number input a comma where English does not group goes back to the value on blur',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'amount', '12,5');
      await s.focus('quantity');
      s.equal(await s.value('amount'), '$1,234.50', 'Amount reverts when a comma is placed where English does not group');
    },
  },
  {
    name: 'Number input Tab from Before reaches Quantity, then Amount, passing over the step buttons and the scrub area',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('number-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'quantity', 'the focus after Tab from Before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'amount', 'the focus after the next Tab');
    },
  },
  {
    name: 'Number input typing 42 into Quantity reports quantity:42 at once, and commits nothing until Enter',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '42');
      s.equal(await statuses(s), ['quantity:42', '', ''], 'the statuses after typing 42');
      await chord(s, 'Enter');
      s.equal(await s.statusText('Committed'), 'quantity:42', 'the committed values after Enter');
    },
  },
  {
    name: 'Number input a typed 150 in Quantity is lowered to 99 when focus leaves',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '150');
      s.equal(await s.value('quantity'), '150', 'Quantity while 150 is typed');
      await s.focus('amount');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['99', 'quantity:99'], 'Quantity and the committed values once focus left');
    },
  },
  {
    name: 'Number input $2,000 typed into Amount reads as 2000, shows $2,000.00 when focus leaves, and Save shows the numbers as they are',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'amount', '$2,000');
      await s.focus('quantity');
      s.equal(await s.value('amount'), '$2,000.00', 'Amount once focus left');
      await s.tap('number-save');
      s.equal(await s.statusText('Submitted'), 'quantity=1&amount=2000', 'what Save shows');
    },
  },
  {
    name: 'Number input letters typed into Quantity are refused',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await s.rawType('a');
      s.equal([await s.value('quantity'), await s.lastAction()], ['1', ''], 'Quantity and the last action after typing a');
    },
  },
  {
    name: 'Number input ArrowUp steps from a typed 7 to 8',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '7');
      await chord(s, 'ArrowUp');
      s.equal(await s.value('quantity'), '8', 'Quantity after typing 7 and ArrowUp');
    },
  },
  {
    name: 'Number input a lone minus typed into an Amount that takes negatives goes back to $1,234.50 when focus leaves',
    async run(s) {
      await s.tap('page-number-input-negative');
      await fill(s, 'amount', '-');
      s.equal(await s.value('amount'), '-', 'Amount while a minus is typed');
      await s.focus('quantity');
      s.equal(await s.value('amount'), '$1,234.50', 'Amount once focus left');
    },
  },
  {
    name: 'Number input a typed 5 in Quantity commits as focus leaves, not before',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '5');
      s.equal(await s.statusText('Committed'), '', 'the committed values while 5 is typed');
      await s.focus('amount');
      s.equal(await s.statusText('Committed'), 'quantity:5', 'the committed values once focus left');
    },
  },
  {
    name: 'Number input Increase and Decrease quantity step the Quantity its caller holds',
    async run(s) {
      await s.tap('page-number-input');
      await s.mouseClickOn('quantity-increment');
      s.equal(await s.value('quantity'), '2', 'Quantity after a press on Increase quantity');
      await s.mouseClickOn('quantity-increment');
      await s.mouseClickOn('quantity-decrement');
      s.equal([await s.value('quantity'), await s.lastAction()], ['2', 'quantity:2'], 'Quantity and the last action after Increase, Increase and Decrease');
      s.equal(await s.one('button', 'Increase quantity', EXACT), 'quantity-increment', 'the button named Increase quantity');
    },
  },
  {
    name: 'Number input Decrease quantity at the minimum is disabled, and Increase quantity is not',
    async run(s) {
      await s.tap('page-number-input');
      const state = (id) => s.evaluate(`((el) => [el.disabled, el.getAttribute('aria-disabled')])(document.querySelector('[data-testid="${id}"]'))`);
      s.equal([await state('quantity-decrement'), await state('quantity-increment')], [[true, 'true'], [false, 'false']], 'whether Decrease and Increase quantity are disabled and aria-disabled at 1');
      s.equal((await s.ax('quantity-decrement'))?.states?.disabled, true, 'whether Chrome exposes Decrease quantity as disabled');
    },
  },
  {
    name: 'Number input a press on Increase quantity commits quantity:2 as the button is released',
    async run(s) {
      await s.tap('page-number-input');
      const at = await holdOn(s, 'quantity-increment');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['2', ''], 'Quantity and the committed values while the button is held');
      await letGo(s, at);
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['2', 'quantity:2'], 'Quantity and the committed values once it is released');
      s.equal(await s.focusedId(), 'quantity', 'the focus after a mouse press on the button');
    },
  },
  {
    name: 'Number input Increase quantity disabled by its caller is disabled, steps nothing when pressed, and Decrease quantity still steps',
    async run(s) {
      await s.tap('page-number-input-five-disabled-increment');
      const state = (id) => s.evaluate(`((el) => [el.disabled, el.getAttribute('aria-disabled')])(document.querySelector('[data-testid="${id}"]'))`);
      s.equal([await state('quantity-increment'), await state('quantity-decrement')], [[true, 'true'], [false, 'false']], 'whether Increase and Decrease quantity are disabled and aria-disabled');
      await s.evaluate(`document.querySelector('[data-testid="quantity-increment"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))`);
      await s.wait(16);
      const at = await holdOn(s, 'quantity-increment');
      await s.wait(1000);
      await letGo(s, at);
      s.equal([await s.value('quantity'), await s.lastAction()], ['5', ''], 'Quantity and the last action after presses on the disabled button');
      await s.mouseClickOn('quantity-decrement');
      s.equal(await s.value('quantity'), '4', 'Quantity after a press on Decrease quantity');
    },
  },
  {
    name: 'Number input a script click on Increase quantity, as a screen reader presses, steps and commits at once',
    async run(s) {
      await s.tap('page-number-input');
      await s.evaluate(`document.querySelector('[data-testid="quantity-increment"]').click()`);
      await s.wait(16);
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['2', 'quantity:2'], 'Quantity and the committed values after a script click');
    },
  },
  {
    name: 'Number input Save shows the quantity and the amount as numbers, quantity=1&amount=1234.5',
    async run(s) {
      await s.tap('page-number-input');
      await s.tap('number-save');
      s.equal(await s.statusText('Submitted'), 'quantity=1&amount=1234.5', 'what Save shows');
    },
  },
  {
    name: 'Number input disabled disables both fields and every step button, and presses change nothing',
    async run(s) {
      await s.tap('page-number-input-disabled');
      const disabled = (id) => s.evaluate(`document.querySelector('[data-testid="${id}"]').disabled`);
      s.equal(await Promise.all(['quantity', 'quantity-decrement', 'quantity-increment', 'amount', 'amount-decrement', 'amount-increment'].map(disabled)), [true, true, true, true, true, true], 'whether the fields and their buttons are disabled');
      await s.evaluate(`document.querySelector('[data-testid="quantity-increment"]').click()`);
      await s.wait(16);
      await drag(s, 'amount-scrub', 20);
      s.equal([...(await values(s)), await s.lastAction()], ['1', '$1,234.50', ''], 'the fields and the last action after a script click and a scrub');
      s.equal(await s.findings(), [], 'findings while disabled');
    },
  },
  {
    name: 'Number input read-only keeps Quantity focusable, refuses ArrowUp and its buttons, and marks it read-only',
    async run(s) {
      await s.tap('page-number-input-readonly');
      await s.focus('quantity');
      await chord(s, 'ArrowUp');
      await s.mouseClickOn('quantity-increment');
      s.equal([await s.value('quantity'), await s.focusedId(), await s.attribute('quantity', 'readonly'), await s.lastAction()], ['1', 'quantity', '', ''], 'Quantity, the focus, its readonly attribute and the last action');
      s.equal(await s.evaluate(`((el) => [el.disabled, el.getAttribute('aria-disabled')])(document.querySelector('[data-testid="quantity-increment"]'))`), [false, 'true'], 'whether Increase quantity is disabled and aria-disabled while read-only');
      s.equal(await s.findings(), [], 'findings while read-only');
    },
  },
  {
    name: 'Number input the wheel over a focused Quantity does nothing unless the caller turns it on',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await wheelOn(s, 'quantity', -100);
      await s.wait(100);
      s.equal(await s.value('quantity'), '1', 'Quantity after a wheel turn');
    },
  },
  {
    name: 'Number input with the wheel turned on steps a focused Quantity up and down, and commits as focus leaves',
    async run(s) {
      await s.tap('page-number-input-wheel');
      await wheelOn(s, 'quantity', -100);
      s.equal(await s.value('quantity'), '1', 'Quantity after a wheel turn while it is not focused');
      await s.focus('quantity');
      await wheelOn(s, 'quantity', -100);
      s.equal(await s.value('quantity'), '2', 'Quantity after a wheel turn up');
      await wheelOn(s, 'quantity', 100);
      await wheelOn(s, 'quantity', -100);
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['2', ''], 'Quantity and the committed values after turns down and up');
      await s.focus('amount');
      s.equal(await s.statusText('Committed'), 'quantity:2', 'the committed values once focus left');
    },
  },
  {
    name: 'Number input whose caller refuses every quantity keeps 1 after ArrowUp and a press',
    async run(s) {
      await s.tap('page-number-input-cancel');
      await s.focus('quantity');
      await chord(s, 'ArrowUp');
      await s.mouseClickOn('quantity-increment');
      s.equal([await s.value('quantity'), await s.lastAction()], ['1', ''], 'Quantity and the last action');
    },
  },
  {
    name: 'Number input in German writes Amount as 1.234,50 $ and reads 2.000,25 typed into it',
    async run(s) {
      await s.tap('number-input-german');
      await s.tap('page-number-input');
      s.equal(await s.value('amount'), '1.234,50 $', 'Amount in German');
      await fill(s, 'amount', '2.000,25');
      await s.focus('quantity');
      s.equal([await s.value('amount'), await s.statusText('Committed')], ['2.000,25 $', 'amount:2000.25'], 'Amount and the committed values once focus left');
    },
  },
  {
    name: 'Number input PageUp and PageDown step Quantity by the large step',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'PageUp');
      s.equal(await s.value('quantity'), '11', 'Quantity after PageUp');
      await chord(s, 'PageDown');
      s.equal(await s.value('quantity'), '1', 'Quantity after PageDown');
    },
  },
  {
    name: 'Number input Reset puts back each value its caller started with, and Save then shows quantity=1&amount=1234.5',
    async run(s) {
      await s.tap('page-number-input');
      await s.mouseClickOn('quantity-increment');
      await fill(s, 'amount', '5');
      await s.focus('quantity');
      s.equal(await values(s), ['2', '$5.00'], 'the fields before Reset');
      await s.tap('number-reset');
      s.equal(await values(s), ['1', '$1,234.50'], 'the fields after Reset');
      await s.tap('number-save');
      s.equal(await s.statusText('Submitted'), 'quantity=1&amount=1234.5', 'what Save shows after Reset');
    },
  },
  {
    name: 'Number input a typed 2.6 in Quantity snaps to 3 as focus leaves and commits quantity:3',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '2.6');
      await s.focus('amount');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['3', 'quantity:3'], 'Quantity and the committed values');
    },
  },
  {
    name: 'Number input Enter formats a typed 12.345 in Amount as $12.35 and commits amount:12.35',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'amount', '12.345');
      await chord(s, 'Enter');
      s.equal([await s.value('amount'), await s.statusText('Committed')], ['$12.35', 'amount:12.35'], 'Amount and the committed values after Enter');
    },
  },
  {
    name: 'Number input holding ArrowUp steps Quantity on every repeat and commits once, as the key comes up',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'ArrowUp', { repeat: 3, up: false });
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['4', ''], 'Quantity and the committed values while ArrowUp is held');
      await keyUp(s, 'ArrowUp');
      s.equal(await s.statusText('Committed'), 'quantity:4', 'the committed values once ArrowUp came up');
    },
  },
  {
    name: 'Number input asks for a decimal keypad for Amount and a numeric one for Quantity, and the plain keyboard where negatives are allowed',
    async run(s) {
      await s.tap('page-number-input');
      s.equal([await s.attribute('amount', 'inputmode'), await s.attribute('quantity', 'inputmode')], ['decimal', 'numeric'], 'the inputmode of Amount and Quantity');
      await s.tap('number-after');
    },
  },
  {
    name: 'Number input a 20 px scrub across Drag to adjust raises Amount by ten cents, and 20 px back puts it back',
    async run(s) {
      await s.tap('page-number-input');
      await drag(s, 'amount-scrub', 20, { steps: 20 });
      s.equal([await s.value('amount'), await s.statusText('Committed')], ['$1,234.60', 'amount:1234.6'], 'Amount and the committed values after a 20 px scrub in 20 moves');
      await drag(s, 'amount-scrub', -20, { steps: 2 });
      s.equal(await s.value('amount'), '$1,234.50', 'Amount after a 20 px scrub back in 2 moves');
    },
  },
  {
    name: 'Number input a press on Drag to adjust without moving commits nothing',
    async run(s) {
      await s.tap('page-number-input');
      await s.mouseClickOn('amount-scrub');
      await s.wait(100);
      s.equal(await s.statusText('Committed'), '', 'the committed values after a press without moving');
    },
  },
  {
    name: 'Number input in a right-to-left layout: ArrowUp raises Quantity, ArrowDown lowers it, and Amount reads $1,234.50',
    async run(s) {
      await s.tap('page-number-input-rtl');
      s.equal(await s.value('amount'), '$1,234.50', 'Amount right to left');
      await s.focus('quantity');
      await chord(s, 'ArrowUp');
      s.equal(await s.value('quantity'), '2', 'Quantity after ArrowUp');
      await chord(s, 'ArrowDown');
      s.equal(await s.value('quantity'), '1', 'Quantity after ArrowDown');
    },
  },
  {
    name: 'Number input page has no findings at first',
    async run(s) {
      await s.tap('page-number-input');
      s.equal(await s.findings(), [], 'findings at first');
    },
  },
  {
    name: 'Number input empty Quantity shows nothing, has no findings, and ArrowUp starts it at its minimum',
    async run(s) {
      await s.tap('page-number-input-empty');
      s.equal(await s.value('quantity'), '', 'Quantity at first');
      s.equal(await s.findings(), [], 'findings while Quantity is empty');
      await s.tap('number-save');
      s.equal(await s.statusText('Submitted'), 'quantity=&amount=1234.5', 'what Save shows while Quantity is empty');
      await s.focus('quantity');
      await chord(s, 'ArrowUp');
      s.equal(await s.value('quantity'), '1', 'Quantity after ArrowUp');
    },
  },
  {
    name: 'Number input fields are named by their labels and Quantity is described by its hint, Up to 99.',
    async run(s) {
      await s.tap('page-number-input');
      const quantity = await s.ax('quantity');
      const amount = await s.ax('amount');
      s.equal([quantity?.role, quantity?.name, quantity?.description ?? null, amount?.name], ['textbox', 'Quantity', 'Up to 99.', 'Amount'], 'the role, name and description of Quantity and the name of Amount');
    },
  },
  {
    name: 'Number input step buttons control the input they step',
    async run(s) {
      await s.tap('page-number-input');
      s.equal(await Promise.all(['quantity-decrement', 'quantity-increment', 'amount-decrement', 'amount-increment'].map((id) => s.attribute(id, 'aria-controls'))), ['quantity', 'quantity', 'amount', 'amount'], 'the aria-controls of each step button');
      s.equal(await s.count('#quantity'), 1, 'how many elements have the ID quantity');
    },
  },
  {
    name: 'Number input group holds Decrease quantity, disabled, Quantity at 1 and Increase quantity, in order',
    async run(s) {
      await s.tap('page-number-input');
      const all = await s.elements();
      const group = all.find((element) => element.testId === 'quantity-group' && element.via === 'self');
      const inside = (element) => { for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at === group) return true; return false; };
      const shown = all.filter((element) => element !== group && inside(element) && ['button', 'textbox'].includes(element.role)).map((element) => `${element.role} ${element.name}${element.states?.disabled ? ' [disabled]' : ''}${element.role === 'textbox' ? ` ${element.value}` : ''}`);
      s.equal([group?.role, shown], ['group', ['button Decrease quantity [disabled]', 'textbox Quantity 1', 'button Increase quantity']], 'the group and what it holds');
    },
  },
  {
    name: 'Number input scrub area nested three columns deep drives Width',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'width-nested', 20);
      s.equal([await s.value('width'), await s.statusText('Committed')], ['110', '110'], 'Width and the committed values after a 20 px scrub');
    },
  },
  {
    name: 'Number input scrub area in a group outside the field drives Width and commits 110',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'toolbar-width', 20);
      s.equal([await s.value('width'), await s.statusText('Committed')], ['110', '110'], 'Width and the committed values after a 20 px scrub on Toolbar width');
    },
  },
  {
    name: 'Number input two scrub areas drive one Width, each committing as its drag ends',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'width-letter', 20);
      s.equal(await s.value('width'), '110', 'Width after a 20 px scrub on W');
      await drag(s, 'width-nested', -10);
      s.equal([await s.value('width'), await s.statusText('Committed')], ['105', '110 105'], 'Width and the committed values after a 10 px scrub back on Drag width');
    },
  },
  {
    name: 'Number input Shift with a scrub steps Width by the large step',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'width-letter', 4, { modifier: 'Shift' });
      s.equal(await s.value('width'), '120', 'Width after a 4 px scrub with Shift');
    },
  },
  {
    name: 'Number input Alt with a scrub steps Width by the small step',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'width-letter', 10, { modifier: 'Alt' });
      s.equal(await s.value('width'), '100.5', 'Width after a 10 px scrub with Alt');
    },
  },
  {
    name: 'Number input a press on a scrub area without moving focuses Width with its text selected and commits nothing',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.mouseClickOn('width-letter');
      s.equal([await s.focusedId(), await s.range('width'), await s.statusText('Committed')], ['width', [0, 3, 'forward'], ''], 'the focus, the selection of Width and the committed values');
    },
  },
  {
    name: 'Number input a touch on a scrub area that the browser cancels before it moves focuses Width with its text selected and commits nothing',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.focus('scrub-before');
      const [x, y] = await center(s, 'width-letter');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await s.wait(16);
      s.equal([await s.focusedId(), await s.range('width'), await s.statusText('Committed')], ['width', [0, 3, 'forward'], ''], 'the focus, the selection of Width and the committed values after the cancel');
    },
  },
  {
    name: 'Number input a mouse press on Increase quantity that the window losing focus cancels leaves a later click without a pointer stepping once',
    async run(s) {
      await s.tap('page-number-input');
      const [x, y] = await center(s, 'quantity-increment');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await s.wait(32);
      await s.evaluate("void window.dispatchEvent(new Event('blur'))");
      await s.wait(32);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      await s.wait(32);
      const before = await s.value('quantity');
      await s.evaluate(`void document.querySelector('[data-testid="quantity-increment"]').click()`);
      await s.wait(32);
      s.equal([before, await s.value('quantity'), await s.statusText('Committed')], ['2', '3', 'quantity:2 quantity:3'], 'Quantity before and after the click, and the commits');
    },
  },
  {
    name: 'Number input a scrub selects no text and leaves focus where it was',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.focus('scrub-before');
      await drag(s, 'width-nested', 20);
      s.equal([await s.value('width'), await s.focusedId(), await s.selection()], ['110', 'scrub-before', ''], 'Width, the focus and the selected text after a scrub');
    },
  },
  {
    name: 'Number input Alt with ArrowUp and ArrowDown steps Width by the small step',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.focus('width');
      await chord(s, 'Alt+ArrowUp');
      s.equal(await s.value('width'), '100.1', 'Width after Alt+ArrowUp');
      await chord(s, 'Alt+ArrowDown');
      s.equal(await s.value('width'), '100', 'Width after Alt+ArrowDown');
    },
  },
  {
    name: 'Number input kitchen-sink cards each render, step up and commit from the keyboard where they can, and reset, rendered under a for',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      for (const id of KITCHEN) {
        const input = `ks-${id}-input`;
        s.equal(await s.visible(input), true, `the ${id} card's input shows`);
        const [editable, increase] = await s.evaluate(`[!document.querySelector('[data-testid="${input}"]').disabled && !document.querySelector('[data-testid="${input}"]').readOnly, !document.querySelector('[data-testid="${input}-increment"]').disabled]`);
        if (editable && increase) {
          const before = await s.value(input);
          await s.focus(input);
          await chord(s, 'ArrowUp');
          const after = await s.value(input);
          if (after === before) throw new Error(`the ${id} card did not step up from ${JSON.stringify(before)}`);
          if ((await s.text(`ks-${id}-commit`)) === 'none') throw new Error(`the ${id} card committed nothing after ArrowUp`);
        }
        await s.evaluate(`document.querySelector('[data-testid="ks-${id}-reset"]').scrollIntoView({ block: 'center', behavior: 'instant' })`); await s.tap(`ks-${id}-reset`);
      }
      s.equal(await s.pageErrors(), [], 'errors in the page');
    },
  },
  {
    name: 'Number input End and the increment button stop at 9, the highest value on a step 3 grid up to 10, and Alt with ArrowUp then takes the small step to 9.3',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await s.focus('ks-grid-input');
      await chord(s, 'End');
      s.equal([await s.value('ks-grid-input'), await s.evaluate(`document.querySelector('[data-testid="ks-grid-input-increment"]').disabled`)], ['9', true], 'the value and whether Increase is disabled after End');
      await chord(s, 'Alt+ArrowUp');
      s.equal(await s.text('ks-grid-value'), '9.3', 'the value after Alt+ArrowUp');
    },
  },
  {
    name: 'Number input the default small step of a 0.7 step has no floating point noise: Alt with ArrowUp from 1 gives 1.05',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await s.focus('ks-seven-tenths-input');
      await chord(s, 'Alt+ArrowUp');
      s.equal(await s.text('ks-seven-tenths-value'), '1.05', 'the value after Alt+ArrowUp');
    },
  },
  {
    name: 'Number input a percent without a step reads a typed 25% as 0.25, steps by one percent and takes ten for PageUp',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-percent-open-input', '25%');
      await chord(s, 'Enter');
      s.equal([await s.text('ks-percent-open-value'), await s.value('ks-percent-open-input')], ['0.25', '25%'], 'the value and the text after typing 25% and Enter');
      await chord(s, 'ArrowUp');
      s.equal(await s.text('ks-percent-open-value'), '0.26', 'the value after ArrowUp');
      await s.boxOf('ks-percent-open-input-decrement');
      await s.mouseClickOn('ks-percent-open-input-decrement');
      await s.mouseClickOn('ks-percent-open-input-decrement');
      s.equal(await s.text('ks-percent-open-value'), '0.24', 'the value after two presses on Decrease');
      await s.focus('ks-percent-open-input');
      await chord(s, 'PageUp');
      s.equal([await s.text('ks-percent-open-value'), await s.value('ks-percent-open-input')], ['0.34', '34%'], 'the value and the text after PageUp');
    },
  },
  {
    name: 'Number input steps from empty start at 0 within the bounds: Increase gives the minimum 5, and Decrease without one gives -1',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await s.boxOf('ks-empty-min-input-increment');
      await s.mouseClickOn('ks-empty-min-input-increment');
      s.equal(await s.text('ks-empty-min-value'), '5', 'the value after Increase from empty with a minimum of 5');
      await s.boxOf('ks-empty-input-decrement');
      await s.mouseClickOn('ks-empty-input-decrement');
      s.equal(await s.text('ks-empty-value'), '-1', 'the value after Decrease from empty without bounds');
    },
  },
  {
    name: 'Number input typing follows the value only while it is a number within the bounds, and a commit clamps it',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-within-input', '7');
      s.equal(await s.text('ks-within-value'), '7', 'the value after typing 7');
      await s.rawType('0');
      s.equal([await s.value('ks-within-input'), await s.text('ks-within-value')], ['70', '7'], 'the text and the value after typing 70');
      await chord(s, 'Enter');
      s.equal([await s.value('ks-within-input'), await s.text('ks-within-value'), await s.text('ks-within-commit')], ['10', '10', '10'], 'the text, the value and the commits after Enter');
    },
  },
  {
    name: 'Number input a new format shows the value again: 19.99 becomes $19.99',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      s.equal(await s.value('ks-new-format-input'), '19.99', 'the text at first');
      await s.tap('ks-new-format-currency');
      s.equal(await s.value('ks-new-format-input'), '$19.99', 'the text after the format becomes USD');
    },
  },
  {
    name: 'Number input a commit after the caller sets the value again reports the change back to the earlier value',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-controlled-input', '6');
      await chord(s, 'Enter');
      await s.tap('ks-controlled-preset-0');
      s.equal(await s.value('ks-controlled-input'), '0', 'the text after the caller sets 0');
      await fill(s, 'ks-controlled-input', '6');
      await chord(s, 'Enter');
      s.equal(await s.text('ks-controlled-commit'), '6 6', 'the commits');
    },
  },
  {
    name: 'Number input a controlled value commits what Enter clamped it to: 12 for a typed 20 and 1 for a typed 0',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-clamped-input', '2');
      await s.rawType('0');
      await chord(s, 'Enter');
      await fill(s, 'ks-clamped-input', '0');
      await chord(s, 'Enter');
      s.equal([await s.value('ks-clamped-input'), await s.text('ks-clamped-commit')], ['1', '12 1'], 'the text and the commits');
    },
  },
  {
    name: 'Number input the negative card asks for the plain keyboard, which has a minus key on every phone',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      s.equal([await s.attribute('ks-negative-input', 'inputmode'), await s.attribute('ks-decimals-input', 'inputmode'), await s.attribute('ks-at-min-input', 'inputmode')], ['text', 'text', 'numeric'], 'the inputmode of the negative, step 0.1 and min 0 cards');
    },
  },
  {
    name: 'Number input page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-number-input');
      s.equal(await s.largestText('the number input page'), [], 'largest text size findings on the number input page');
    },
  },
  {
    name: 'Number input kitchen-sink page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      s.equal(await s.largestText('the number input kitchen-sink page'), [], 'largest text size findings on the number input kitchen-sink page');
    },
  },
  {
    name: 'Number input a touch on Increase quantity steps Quantity and leaves focus where it was',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('number-before');
      await s.touchTap('quantity-increment');
      s.equal([await s.value('quantity'), await s.focusedId(), await s.statusText('Committed')], ['2', 'number-before', 'quantity:2'], 'Quantity, the focus and the committed values after a touch');
    },
  },
  {
    name: 'Number input text typed into Width gives way to a scrub, and focus leaving keeps the scrubbed 130',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await fill(s, 'width', '120');
      await drag(s, 'width-letter', 20);
      s.equal(await s.value('width'), '130', 'Width after typing 120 and a 20 px scrub');
      await s.focus('scrub-after');
      s.equal([await s.value('width'), await s.statusText('Committed')], ['130', '130'], 'Width and the committed values once focus left');
    },
  },
  {
    name: 'Number input text typed into a field gives way to a value its caller sets meanwhile, which focus leaving keeps',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-controlled-input', '6');
      await s.evaluate(`document.querySelector('[data-testid="ks-controlled-preset-42"]').click()`);
      await s.wait(16);
      s.equal([await s.value('ks-controlled-input'), await s.focusedId()], ['42', 'ks-controlled-input'], 'the field and the focus after the caller sets 42');
      await s.blur();
      s.equal([await s.value('ks-controlled-input'), await s.text('ks-controlled-value'), await s.text('ks-controlled-commit')], ['42', '42', 'none'], 'the field, the value and the commits once focus left');
    },
  },
  {
    name: 'Number input a step after typing shows the stepped value, or the value again where its caller refuses the step, and focus leaving keeps it',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '7');
      await chord(s, 'ArrowUp');
      await s.focus('amount');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['8', 'quantity:8'], 'Quantity and the committed values after typing 7, ArrowUp and leaving');
    },
  },
  {
    name: 'Number input whose caller refuses every quantity shows its value again after a step from typed text',
    async run(s) {
      await s.tap('page-number-input-cancel');
      await fill(s, 'quantity', '7');
      s.equal(await s.value('quantity'), '7', 'Quantity while 7 is typed');
      await chord(s, 'ArrowUp');
      s.equal(await s.value('quantity'), '1', 'Quantity after a refused ArrowUp');
    },
  },
  {
    name: 'Number input a touch that starts on Increase quantity and moves away, as a scroll does, steps nothing',
    async run(s) {
      await s.tap('page-number-input');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.wait(16);
      const [x, y] = await center(s, 'quantity-increment');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      s.equal(await s.value('quantity'), '1', 'Quantity while the finger is down');
      for (let at = 1; at <= 10; at += 1) { await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - at * 15 }] }); await s.wait(16); }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(32);
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['1', ''], 'Quantity and the committed values after the finger moved 150 px away and lifted');
    },
  },
  {
    name: 'Number input a right-button press on Increase quantity steps nothing',
    async run(s) {
      await s.tap('page-number-input');
      const [x, y] = await center(s, 'quantity-increment');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 });
      await s.wait(16);
      s.equal([await s.value('quantity'), await s.lastAction()], ['1', ''], 'Quantity and the last action after a right-button press');
    },
  },
  {
    name: 'Number input leaves Control with an arrow key and Alt with Home or End to the browser',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      await chord(s, 'Control+ArrowUp');
      await chord(s, 'Alt+End');
      await chord(s, 'Alt+Home');
      s.equal([await s.value('quantity'), await s.lastAction()], ['1', ''], 'Quantity and the last action after Control+ArrowUp, Alt+End and Alt+Home');
    },
  },
  {
    name: 'Number input with the wheel turned on ignores a pinch, a wheel turn with Control',
    async run(s) {
      await s.tap('page-number-input-wheel');
      await s.focus('quantity');
      const [x, y] = await center(s, 'quantity');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100, modifiers: 2 });
      await s.wait(16);
      s.equal(await s.value('quantity'), '1', 'Quantity after a wheel turn with Control');
    },
  },
  {
    name: 'Number input whose caller refuses the wheel\'s steps commits nothing as focus leaves',
    async run(s) {
      await s.tap('page-number-input-wheel-cancel');
      await s.focus('quantity');
      await wheelOn(s, 'quantity', -100);
      await s.focus('amount');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['1', ''], 'Quantity and the committed values once focus left');
    },
  },
  {
    name: 'Number input a currency on whole steps still asks for a decimal keypad',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      s.equal([await s.value('ks-currency-whole-input'), await s.attribute('ks-currency-whole-input', 'inputmode')], ['$12.00', 'decimal'], 'the text and inputmode of a USD field on a step of 1');
    },
  },
  {
    name: 'Number input a mouse press dragged off Increase quantity leaves the next press without a pointer to step',
    async run(s) {
      await s.tap('page-number-input');
      const [x, y] = await holdOn(s, 'quantity-increment');
      for (let at = 1; at <= 5; at += 1) { await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + at * 30, button: 'left', buttons: 1 }); await s.wait(16); }
      await letGo(s, [x, y + 150]);
      s.equal(await s.value('quantity'), '2', 'Quantity after a press dragged off the button');
      await s.evaluate(`document.querySelector('[data-testid="quantity-increment"]').click()`);
      await s.wait(16);
      s.equal(await s.value('quantity'), '3', 'Quantity after a script click on the button');
    },
  },
  {
    name: 'Number input text typed and accepted gives way to the value its caller resets while focus stays, and focus leaving commits nothing',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-controlled-input', '6');
      s.equal(await s.text('ks-controlled-value'), '6', 'the value after typing 6');
      await scriptClick(s, 'ks-controlled-reset');
      s.equal([await s.value('ks-controlled-input'), await s.focusedId()], ['5', 'ks-controlled-input'], 'the field and the focus after the caller resets to 5');
      await s.blur();
      s.equal([await s.value('ks-controlled-input'), await s.text('ks-controlled-value'), await s.text('ks-controlled-commit')], ['5', '5', 'none'], 'the field, the value and the commits once focus left');
    },
  },
  {
    name: 'Number input text typed gives way for good once its caller moves the value away and back',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-controlled-input', '6');
      await scriptClick(s, 'ks-controlled-preset-42');
      await scriptClick(s, 'ks-controlled-preset-5');
      s.equal(await s.value('ks-controlled-input'), '5', 'the field after the caller sets 42 and then 5');
      await s.blur();
      s.equal([await s.text('ks-controlled-value'), await s.text('ks-controlled-commit')], ['5', 'none'], 'the value and the commits once focus left');
    },
  },
  {
    name: 'Number input text typed before the format changes is read in the new format as focus leaves: 25 becomes 25%',
    async run(s) {
      await s.tap('page-number-input-kitchen-sink');
      await fill(s, 'ks-new-format-input', '25');
      await scriptClick(s, 'ks-new-format-percent');
      s.equal(await s.value('ks-new-format-input'), '25', 'the field while 25 is typed and the format becomes a percent');
      await s.blur();
      s.equal([await s.value('ks-new-format-input'), await s.text('ks-new-format-value')], ['25%', '0.25'], 'the field and the value once focus left');
    },
  },
  {
    name: 'Number input a touch tap on Increase quantity after typing commits only the stepped value, and a touch that scrolls away commits the typed one',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '7');
      await s.touchTap('quantity-increment');
      await s.blur();
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['8', 'quantity:8'], 'Quantity and the committed values after typing 7, a tap and leaving');
    },
  },
  {
    name: 'Number input a touch that scrolls away from Increase quantity after typing commits the typed number and keeps focus in the field',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '7');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.wait(16);
      const [x, y] = await center(s, 'quantity-increment');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let at = 1; at <= 10; at += 1) { await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - at * 15 }] }); await s.wait(16); }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(32);
      s.equal([await s.value('quantity'), await s.focusedId(), await s.statusText('Committed')], ['7', 'quantity', 'quantity:7'], 'Quantity, the focus and the committed values');
    },
  },
  {
    name: 'Number input a press without a pointer commits what the caller holds: nothing where it refuses, and its replacement where it replaces',
    async run(s) {
      await s.tap('page-number-input-cancel');
      await scriptClick(s, 'quantity-increment');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['1', ''], 'Quantity and the committed values where the caller refuses');
    },
  },
  {
    name: 'Number input a press without a pointer commits the value its caller put in place of the one asked for',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '76');
      await chord(s, 'Enter');
      await scriptClick(s, 'quantity-increment');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['70', 'quantity:76 quantity:70'], 'Quantity and the committed values after asking for 77, which the caller replaces with 70');
    },
  },
  {
    name: 'Number input a mouse press that reaches the maximum leaves the next press on Decrease quantity without a pointer to step',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '98');
      await chord(s, 'Enter');
      await s.mouseClickOn('quantity-increment');
      await scriptClick(s, 'quantity-decrement');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['98', 'quantity:98 quantity:99 quantity:98'], 'Quantity and the committed values after reaching 99 and a press on Decrease quantity without a pointer');
    },
  },
  {
    name: 'Number input a mouse press that reaches the maximum leaves the next press on Decrease quantity by touch to step',
    async run(s) {
      await s.tap('page-number-input');
      await fill(s, 'quantity', '98');
      await chord(s, 'Enter');
      await s.mouseClickOn('quantity-increment');
      await s.touchTap('quantity-decrement');
      s.equal([await s.value('quantity'), await s.statusText('Committed')], ['98', 'quantity:98 quantity:99 quantity:98'], 'Quantity and the committed values after reaching 99 and a press on Decrease quantity by touch');
    },
  },
  {
    name: 'Number input refuses a second decimal point typed before the first',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('amount');
      await s.select('amount', 0, 100);
      await s.insertText('12.5');
      await s.select('amount', 1, 1);
      await s.insertText('.');
      s.equal(await s.value('amount'), '12.5', 'Amount after typing a point before 2.5');
    },
  },
  {
    name: 'Number input with the wheel turned on leaves a mostly sideways turn to the page',
    async run(s) {
      await s.tap('page-number-input-wheel');
      await s.focus('quantity');
      const [x, y] = await center(s, 'quantity');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 100, deltaY: -1 });
      await s.wait(32);
      s.equal(await s.value('quantity'), '1', 'Quantity after a mostly sideways wheel turn');
    },
  },
  {
    name: 'Number input read-only with its increment disabled by its caller disables Increase natively and marks both buttons aria-disabled',
    async run(s) {
      await s.tap('page-number-input-readonly-disabled-increment');
      s.equal(await s.evaluate(`['quantity-decrement', 'quantity-increment'].map((id) => { const b = document.querySelector('[data-testid="' + id + '"]'); return [b.disabled, b.getAttribute('aria-disabled')]; })`), [[false, 'true'], [true, 'true']], 'whether Decrease and Increase quantity are disabled and aria-disabled');
    },
  },
  {
    name: 'Number input leaves an edit an input method composes to it, and refuses a plain one that cannot become a number',
    async run(s) {
      await s.tap('page-number-input');
      await s.focus('quantity');
      const result = await s.evaluate(`[true, false].map((isComposing) => document.activeElement.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: '\u3042', isComposing, bubbles: true, cancelable: true })))`);
      s.equal(result, [true, false], 'whether a cancelable composing edit and a plain one went through');
    },
  },
  {
    name: 'Number input with a built-in drag handle starts a drag from text typed into the field: 1010, 20 px left, commits 1000',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await fill(s, 'height', '1010');
      await drag(s, 'height-scrub', -20, { steps: 1 });
      s.equal([await s.value('height'), await s.statusText('Height saves')], ['1000', '1000'], 'Height and its commits after typing 1010 and a 20 px drag left in one move');
    },
  },
  {
    name: 'Number input with a built-in drag handle steps by distance and commits once as the drag ends',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await drag(s, 'height-scrub', 20);
      s.equal([await s.value('height'), await s.statusText('Height saves')], ['110', '110'], 'Height and its commits after a 20 px drag right');
      await drag(s, 'height-scrub', -4, { modifier: 'Shift' });
      s.equal(await s.value('height'), '90', 'Height after a 4 px drag left with Shift');
    },
  },
  {
    name: 'Number input with a built-in drag handle focuses the field with its text selected on a press that does not move',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.focus('scrub-before');
      await s.mouseClickOn('height-scrub');
      s.equal([await s.focusedId(), await s.range('height'), await s.statusText('Height saves')], ['height', [0, 3, 'forward'], ''], 'the focus, the selection of Height and its commits');
    },
  },
  {
    name: 'Number input with a built-in drag handle steps by a touch dragged across it',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.wait(16);
      const [x, y] = await center(s, 'height-scrub');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      for (let at = 1; at <= 10; at += 1) { await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + at * 2, y }] }); await s.wait(16); }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(32);
      s.equal([await s.value('height'), await s.statusText('Height saves')], ['110', '110'], 'Height and its commits after a 20 px touch drag');
    },
  },
  {
    name: 'Number input with a built-in drag handle does nothing while the field is disabled or read-only',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await s.focus('scrub-before');
      await drag(s, 'depth-scrub', 20);
      await drag(s, 'length-scrub', -20, { vertical: true });
      await s.mouseClickOn('length-scrub');
      s.equal([await s.value('depth'), await s.value('length'), ['depth', 'length'].includes(await s.focusedId())], ['100', '100', false], 'Depth, Length and whether either took focus after drags and a press on their handles');
    },
  },
  {
    name: 'Number input with a built-in drag handle starts a drag after a step from the stepped value',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await fill(s, 'height', '7');
      await chord(s, 'ArrowUp');
      await drag(s, 'height-scrub', 20);
      s.equal(await s.value('height'), '18', 'Height after typing 7, ArrowUp and a 20 px drag right');
    },
  },
  {
    name: 'Number input with a built-in drag handle starts a drag after its caller resets the value from that value, not the dropped text',
    async run(s) {
      await s.tap('page-number-input-scrub');
      await fill(s, 'height', '500');
      await scriptClick(s, 'height-reset');
      s.equal(await s.value('height'), '100', 'Height after typing 500 and the caller resetting it');
      await drag(s, 'height-scrub', 20);
      s.equal(await s.value('height'), '110', 'Height after a 20 px drag right');
    },
  },
  {
    name: 'WebKit: number input steps on ArrowUp and a press, refuses a letter, and formats what is typed as focus leaves',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-number-input');
      const at = (testId) => page.locator(`[data-testid="${testId}"]`);
      await at('quantity').focus();
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(150);
      equal(await at('quantity').inputValue(), '2', 'Quantity after ArrowUp');
      await click(page, 'quantity-increment');
      equal(await at('quantity').inputValue(), '3', 'Quantity after a press on Increase quantity');
      await page.keyboard.type('a');
      await page.waitForTimeout(150);
      equal(await at('quantity').inputValue(), '3', 'Quantity after typing a');
      await at('amount').fill('$2,000');
      await at('quantity').focus();
      await page.waitForTimeout(150);
      equal(await at('amount').inputValue(), '$2,000.00', 'Amount once focus left');
    },
  },
];
