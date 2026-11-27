import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./slider-corpus.json', import.meta.url), 'utf8'));
const EXACT = { exact: true };
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, PageUp: 33, PageDown: 34, Home: 36, End: 35 };
const MODIFIERS = { Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Shift: ['ShiftLeft', 16, 8] };
const VOLUME = 'volume-thumb';
const LOW = 'price-thumb-0';
const HIGH = 'price-thumb-1';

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
const now = (s, testId) => s.attribute(testId, 'aria-valuenow');
const values = async (s) => [await now(s, VOLUME), await now(s, LOW), await now(s, HIGH)];
const center = async (s, testId) => { const box = await s.boxOf(testId); return [box.x + box.width / 2, box.y + box.height / 2]; };
const along = async (s, track, fraction, { rtl = false, vertical = false } = {}) => {
  const box = await s.boxOf(track);
  if (vertical) return [box.x + box.width / 2, box.y + box.height * (1 - fraction)];
  return [box.x + box.width * (rtl ? 1 - fraction : fraction), box.y + box.height / 2];
};
const mouse = (s, type, [x, y], held) => s.carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: 1 });
const down = async (s, at) => { await mouse(s, 'mouseMoved', at, false); await mouse(s, 'mousePressed', at, true); await s.wait(16); };
const moveBy = async (s, [x, y], [dx, dy], steps) => {
  for (let step = 1; step <= steps; step += 1) {
    await mouse(s, 'mouseMoved', [x + (dx * step) / steps, y + (dy * step) / steps], true);
    await s.wait(16);
  }
  return [x + dx, y + dy];
};
const up = async (s, at) => { await mouse(s, 'mouseReleased', at, false); await s.wait(16); };
const pressAt = async (s, at) => { await down(s, at); await up(s, at); };
const drag = async (s, from, by, steps = 8) => { await down(s, from); const to = await moveBy(s, from, by, steps); await up(s, to); };
const trackSize = async (s, track, vertical = false) => { const box = await s.boxOf(track); return vertical ? box.height : box.width; };

export default [
  {
    name: 'Slider starts at its value: Volume 50, Minimum price 20 and Maximum price 80',
    async run(s) {
      await s.tap('page-slider');
      s.equal(await values(s), ['50', '20', '80'], 'the aria-valuenow of Volume, Minimum price and Maximum price');
    },
  },
  {
    name: 'Slider ArrowRight and ArrowUp raise Volume by a step and report volume:52',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      s.equal(await now(s, VOLUME), '51', 'Volume after ArrowRight');
      await chord(s, 'ArrowUp');
      s.equal([await now(s, VOLUME), await s.statusText('Last action')], ['52', 'volume:52'], 'Volume and the last action after ArrowUp');
    },
  },
  {
    name: 'Slider ArrowLeft and ArrowDown lower Volume by a step',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'ArrowLeft');
      s.equal(await now(s, VOLUME), '49', 'Volume after ArrowLeft');
      await chord(s, 'ArrowDown');
      s.equal(await now(s, VOLUME), '48', 'Volume after ArrowDown');
    },
  },
  {
    name: 'Slider Page Up and Page Down move Volume by the large step',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'PageUp');
      s.equal(await now(s, VOLUME), '60', 'Volume after Page Up');
      await chord(s, 'PageDown');
      await chord(s, 'PageDown');
      s.equal(await now(s, VOLUME), '40', 'Volume after Page Down twice');
    },
  },
  {
    name: 'Slider Shift with an arrow key moves Volume by the large step',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'Shift+ArrowRight');
      s.equal(await now(s, VOLUME), '60', 'Volume after Shift+ArrowRight');
      await chord(s, 'Shift+ArrowLeft');
      s.equal(await now(s, VOLUME), '50', 'Volume after Shift+ArrowLeft');
    },
  },
  {
    name: 'Slider Home and End move Volume to its minimum and maximum',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'End');
      s.equal(await now(s, VOLUME), '100', 'Volume after End');
      await chord(s, 'Home');
      s.equal(await now(s, VOLUME), '0', 'Volume after Home');
    },
  },
  {
    name: 'Slider Volume at 99 stops at 100 after two presses of ArrowRight',
    async run(s) {
      await s.tap('page-slider-volume-99');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      await chord(s, 'ArrowRight');
      s.equal(await now(s, VOLUME), '100', 'Volume after ArrowRight twice from 99');
    },
  },
  {
    name: 'Slider Tab from Before reaches Volume, Minimum price and Maximum price in order',
    async run(s) {
      await s.tap('page-slider');
      await s.focus('slider-before');
      const order = [];
      for (let at = 0; at < 3; at += 1) {
        await s.keyAtPage('Tab');
        order.push(await s.focusedId());
      }
      s.equal(order, [VOLUME, LOW, HIGH], 'the focus after each Tab');
    },
  },
  {
    name: 'Slider Home and End move a range thumb only as far as its neighbour',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(HIGH);
      await chord(s, 'Home');
      s.equal(await now(s, HIGH), '20', 'Maximum price after Home');
      await s.focus(LOW);
      await chord(s, 'Home');
      s.equal(await now(s, LOW), '0', 'Minimum price after Home');
      await chord(s, 'End');
      s.equal(await now(s, LOW), '20', 'Minimum price after End, against Maximum price at 20');
    },
  },
  {
    name: 'Slider Minimum price from 49 stops at Maximum price, 51, after four presses of ArrowRight',
    async run(s) {
      await s.tap('page-slider-price-49-51');
      await s.focus(LOW);
      for (let at = 0; at < 4; at += 1) await chord(s, 'ArrowRight');
      s.equal([await now(s, LOW), await now(s, HIGH)], ['51', '51'], 'Minimum and Maximum price');
    },
  },
  {
    name: 'Slider whose caller refuses Volume keeps 50 after ArrowRight and a press on its track',
    async run(s) {
      await s.tap('page-slider-cancel');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      await pressAt(s, await along(s, 'volume-track', 0.9));
      s.equal([await now(s, VOLUME), await s.statusText('Last action'), await s.statusText('Committed')], ['50', '', ''], 'Volume, the last action and the commits');
    },
  },
  {
    name: 'Slider a press a quarter along the track moves Volume to 25, focuses it, reports volume:25 and commits it',
    async run(s) {
      await s.tap('page-slider');
      await pressAt(s, await along(s, 'volume-track', 0.25));
      s.equal([await now(s, VOLUME), await s.statusText('Last action'), await s.statusText('Committed'), await s.focusedId()], ['25', 'volume:25', 'volume:25', VOLUME], 'Volume, the last action, the commits and the focus');
      await pressAt(s, await along(s, 'volume-track', 0.8));
      s.equal([await now(s, VOLUME), await s.focusedId()], ['80', VOLUME], 'Volume and the focus after a press at 80%');
    },
  },
  {
    name: 'Slider a press on the range\'s track moves the nearest thumb, which takes focus',
    async run(s) {
      await s.tap('page-slider');
      await pressAt(s, await along(s, 'price-track', 0.3));
      s.equal([await now(s, LOW), await now(s, HIGH), await s.focusedId()], ['30', '80', LOW], 'the prices and the focus after a press at 30%');
      await pressAt(s, await along(s, 'price-track', 0.7));
      s.equal([await now(s, LOW), await now(s, HIGH), await s.focusedId()], ['30', '70', HIGH], 'the prices and the focus after a press at 70%');
    },
  },
  {
    name: 'Slider dragging Volume\'s thumb a fifth of the track to the right moves it to 70 and commits once as the pointer lifts',
    async run(s) {
      await s.tap('page-slider');
      const from = await center(s, VOLUME);
      await down(s, from);
      const width = await trackSize(s, 'volume-track');
      const half = await moveBy(s, from, [width * 0.1, 0], 4);
      const to = await moveBy(s, half, [width * 0.1, 0], 4);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['70', ''], 'Volume and the commits while the pointer is down');
      await up(s, to);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['70', 'volume:70'], 'Volume and the commits once it lifts');
    },
  },
  {
    name: 'Slider grabbing Volume\'s thumb off center leaves it at 50 until the pointer moves, then keeps the offset',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await down(s, [x + 5, y]);
      s.equal(await now(s, VOLUME), '50', 'Volume after the press');
      const to = await moveBy(s, [x + 5, y], [width * 0.1, 0], 4);
      s.equal(await now(s, VOLUME), '60', 'Volume after moving a tenth of the track');
      await up(s, to);
    },
  },
  {
    name: 'Slider dragging Volume past the end of its track stops at 100',
    async run(s) {
      await s.tap('page-slider');
      await drag(s, await center(s, VOLUME), [400, 0]);
      s.equal(await now(s, VOLUME), '100', 'Volume after a drag 400 px to the right');
    },
  },
  {
    name: 'Slider dragging Volume keeps following the pointer outside the slider',
    async run(s) {
      await s.tap('page-slider');
      const from = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await down(s, from);
      const to = await moveBy(s, from, [width * 0.1, 150], 6);
      s.equal(await now(s, VOLUME), '60', 'Volume after moving 150 px below the track');
      await up(s, to);
    },
  },
  {
    name: 'Slider dragging right from thumbs stacked at 50 moves Maximum price, and dragging left moves Minimum price',
    async run(s) {
      await s.tap('page-slider-price-50-50');
      const width = await trackSize(s, 'price-track');
      await drag(s, await center(s, LOW), [width * 0.2, 0]);
      s.equal([await now(s, LOW), await now(s, HIGH), await s.focusedId()], ['50', '70', HIGH], 'the prices and the focus after dragging right');
      await s.tap('slider-reset');
      await drag(s, await center(s, HIGH), [-width * 0.2, 0]);
      s.equal([await now(s, LOW), await now(s, HIGH), await s.focusedId()], ['30', '50', LOW], 'the prices and the focus after dragging left');
    },
  },
  {
    name: 'Slider a press on Volume\'s thumb without moving focuses it and commits nothing',
    async run(s) {
      await s.tap('page-slider');
      await pressAt(s, await center(s, VOLUME));
      s.equal([await s.focusedId(), await now(s, VOLUME), await s.statusText('Committed')], [VOLUME, '50', ''], 'the focus, Volume and the commits');
    },
  },
  {
    name: 'Slider thumbs sit at their values along the track, and a range\'s indicator runs between its thumbs',
    async run(s) {
      await s.tap('page-slider');
      const volume = await s.boxOf('volume-track');
      const price = await s.boxOf('price-track');
      const [x] = await center(s, VOLUME);
      const [low] = await center(s, LOW);
      s.equal([Math.abs(x - (volume.x + volume.width / 2)) < 1.5, Math.abs(low - (price.x + price.width * 0.2)) < 1.5], [true, true], 'Volume\'s thumb within 1.5 px of the middle of its track and Minimum price\'s within 1.5 px of 20%');
      const fill = await s.boxOf('price-indicator');
      s.equal([Math.abs(fill.x - (price.x + price.width * 0.2)) < 1, Math.abs(fill.width - price.width * 0.6) < 1], [true, true], 'Price\'s indicator starting within 1 px of 20% and as wide as 60% of its track');
    },
  },
  {
    name: 'Slider a touch drag on Volume\'s thumb moves it, and the control keeps touch from scrolling the page',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="volume-control"]')).touchAction`), 'none', 'the control\'s touch-action');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      for (let step = 1; step <= 4; step += 1) { await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (width * 0.2 * step) / 4, y }] }); await s.wait(16); }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(16);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['70', 'volume:70'], 'Volume and the commits after a touch drag a fifth of the track');
    },
  },
  {
    name: 'Slider a right-button press on the track changes nothing',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await along(s, 'volume-track', 0.9);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 });
      await s.wait(16);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['50', ''], 'Volume and the commits');
    },
  },
  {
    name: 'Slider removed by its caller in the middle of a drag commits nothing',
    async run(s) {
      await s.tap('page-slider-leave');
      const from = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await down(s, from);
      const to = await moveBy(s, from, [width * 0.3, 0], 6);
      s.equal([await s.text('guard-value'), await s.count(`[data-testid="${VOLUME}"]`)], ['70', 0], 'the value its caller holds and whether Volume is still on the page');
      await up(s, to);
      s.equal(await s.statusText('Committed'), '', 'the commits after the pointer lifts');
    },
  },
  {
    name: 'Slider made read-only by its caller in the middle of a drag ends the drag at once, committing where it was before the pointer lifts, and follows no more moves',
    async run(s) {
      await s.tap('page-slider-lock');
      const from = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await down(s, from);
      let to = await moveBy(s, from, [width * 0.3, 0], 6);
      s.equal(await now(s, VOLUME), '60', 'Volume after moving three tenths of the track, made read-only at 60');
      s.equal(await s.statusText('Committed'), 'volume:60', 'the commits while the pointer is still down');
      to = await moveBy(s, to, [-width * 0.4, 0], 4);
      s.equal(await now(s, VOLUME), '60', 'Volume after moving back');
      await up(s, to);
      s.equal(await s.statusText('Committed'), 'volume:60', 'the commits after the pointer lifts');
    },
  },
  {
    name: 'Slider disabled by its caller in the middle of a drag ends the drag at once, committing where it was before the pointer lifts',
    async run(s) {
      await s.tap('page-slider-disable');
      const from = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await down(s, from);
      let to = await moveBy(s, from, [width * 0.3, 0], 6);
      s.equal([await now(s, VOLUME), await s.attribute(VOLUME, 'aria-disabled')], ['60', 'true'], 'Volume and aria-disabled after moving three tenths of the track, disabled at 60');
      s.equal(await s.statusText('Committed'), 'volume:60', 'the commits while the pointer is still down');
      to = await moveBy(s, to, [-width * 0.4, 0], 4);
      await up(s, to);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['60', 'volume:60'], 'Volume and the commits after the pointer lifts');
    },
  },
  {
    name: 'RangeSlider made read-only by its caller in the middle of a drag ends the drag at once, committing where it was before the pointer lifts, and follows no more moves',
    async run(s) {
      await s.tap('page-slider-lock');
      const from = await center(s, HIGH);
      const width = await trackSize(s, 'price-track');
      await down(s, from);
      let to = await moveBy(s, from, [width * 0.3, 0], 6);
      s.equal([await now(s, LOW), await now(s, HIGH)], ['20', '60'], 'Minimum and Maximum price after moving the maximum by three tenths of the track, made read-only at 60');
      s.equal(await s.statusText('Committed'), 'price:20,60', 'the commits while the pointer is still down');
      to = await moveBy(s, to, [width * 0.2, 0], 4);
      s.equal(await now(s, HIGH), '60', 'Maximum price after more moves');
      await up(s, to);
      s.equal(await s.statusText('Committed'), 'price:20,60', 'the commits after the pointer lifts');
    },
  },
  {
    name: 'Slider a touch drag the browser cancels still commits where it got to',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      for (let step = 1; step <= 4; step += 1) { await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (width * 0.2 * step) / 4, y }] }); await s.wait(16); }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await s.wait(16);
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['70', 'volume:70'], 'Volume and the commits after the cancel');
    },
  },
  {
    name: 'Slider a second finger on the track in the middle of a touch drag leaves the value to the first',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      const [far] = await along(s, 'volume-track', 0.9);
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + width * 0.1, y, id: 1 }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width * 0.1, y, id: 1 }, { x: far, y, id: 2 }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + width * 0.1, y, id: 1 }, { x: far + 5, y, id: 2 }] });
      await s.wait(16);
      s.equal(await now(s, VOLUME), '60', 'Volume with the second finger at 90%');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(16);
      s.equal(await s.statusText('Committed'), 'volume:60', 'the commits after both fingers lift');
    },
  },
  {
    name: 'Slider a touch on the track in the middle of a mouse drag leaves the drag to the mouse',
    async run(s) {
      await s.tap('page-slider');
      const from = await center(s, VOLUME);
      const width = await trackSize(s, 'volume-track');
      const [far, y] = await along(s, 'volume-track', 0.9);
      await down(s, from);
      const mid = await moveBy(s, from, [width * 0.1, 0], 2);
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: far, y }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(16);
      s.equal(await now(s, VOLUME), '60', 'Volume after a touch at 90% during the drag');
      const to = await moveBy(s, mid, [width * 0.1, 0], 2);
      s.equal(await now(s, VOLUME), '70', 'Volume after the mouse moves on');
      await up(s, to);
    },
  },
  {
    name: 'Slider vertical says it is vertical, has no findings, and ArrowUp raises Volume and ArrowDown lowers it',
    async run(s) {
      await s.tap('page-slider-vertical');
      s.equal(await s.findings(), [], 'findings');
      s.equal([await s.attribute(VOLUME, 'aria-orientation'), await s.attribute(LOW, 'aria-orientation')], ['vertical', 'vertical'], 'the aria-orientation of Volume and Minimum price');
      await s.focus(VOLUME);
      await chord(s, 'ArrowUp');
      s.equal(await now(s, VOLUME), '51', 'Volume after ArrowUp');
      await chord(s, 'ArrowDown');
      await chord(s, 'ArrowDown');
      s.equal(await now(s, VOLUME), '49', 'Volume after ArrowDown twice');
    },
  },
  {
    name: 'Slider vertical has its minimum at the bottom: a press a quarter up the track moves Volume to 25, and dragging up raises it',
    async run(s) {
      await s.tap('page-slider-vertical');
      await pressAt(s, await along(s, 'volume-track', 0.25, { vertical: true }));
      s.equal(await now(s, VOLUME), '25', 'Volume after a press a quarter up the track');
      const height = await trackSize(s, 'volume-track', true);
      await drag(s, await center(s, VOLUME), [0, -height * 0.2]);
      s.equal(await now(s, VOLUME), '45', 'Volume after dragging up a fifth of the track');
    },
  },
  {
    name: 'Slider value parts show 50 and 20 – 80, and follow ArrowRight to 51',
    async run(s) {
      await s.tap('page-slider');
      s.equal([await s.text('volume-value'), await s.text('price-value')], ['50', '20 – 80'], 'the value parts');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      s.equal(await s.text('volume-value'), '51', 'Volume\'s value part after ArrowRight');
    },
  },
  {
    name: 'Slider in euros reads Minimum price as €20.00 and shows €20.00 – €80.00',
    async run(s) {
      await s.tap('page-slider-currency');
      s.equal([await s.attribute(LOW, 'aria-valuetext'), await s.text('price-value')], ['€20.00', '€20.00 – €80.00'], 'Minimum price\'s value text and the value part');
    },
  },
  {
    name: 'Slider disabled has no findings, and takes no focus from Tab and no change from a press on its track',
    async run(s) {
      await s.tap('page-slider-disabled');
      s.equal(await s.findings(), [], 'findings');
      s.equal([await s.attribute(VOLUME, 'aria-disabled'), (await s.ax(VOLUME))?.states?.disabled ?? null], ['true', true], 'Volume\'s aria-disabled and whether Chrome exposes it disabled');
      await pressAt(s, await along(s, 'volume-track', 0.9));
      s.equal(await now(s, VOLUME), '50', 'Volume after a press at 90%');
      await s.focus('slider-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'slider-save', 'the focus after Tab from Before');
    },
  },
  {
    name: 'Slider read-only keeps Volume focusable and refuses keys and presses on its track',
    async run(s) {
      await s.tap('page-slider-read-only');
      await s.focus('slider-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), VOLUME, 'the focus after Tab from Before');
      await chord(s, 'ArrowRight');
      await pressAt(s, await along(s, 'volume-track', 0.9));
      s.equal([await now(s, VOLUME), await s.statusText('Last action')], ['50', ''], 'Volume and the last action');
    },
  },
  {
    name: 'Slider Save shows the numbers the caller holds, volume=51&price=20%2F80, after ArrowRight on Volume',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      await s.tap('slider-save');
      s.equal(await s.statusText('Submitted'), 'volume=51&price=20%2F80', 'what Save shows');
    },
  },
  {
    name: 'Slider Reset puts back the values its caller started with: Volume 50, Minimum price 20 and Maximum price 80',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'End');
      await pressAt(s, await along(s, 'price-track', 0.5));
      s.equal(await now(s, VOLUME), '100', 'Volume after End');
      await s.tap('slider-reset');
      s.equal(await values(s), ['50', '20', '80'], 'the values after Reset');
    },
  },
  {
    name: 'Slider a dragged Minimum price stops at Maximum price',
    async run(s) {
      await s.tap('page-slider');
      const from = await center(s, LOW);
      const [x] = await along(s, 'price-track', 0.95);
      await drag(s, from, [x - from[0], 0]);
      s.equal([await now(s, LOW), await now(s, HIGH)], ['80', '80'], 'the prices after dragging Minimum price to 95%');
    },
  },
  {
    name: 'Slider each range thumb\'s bounds end at its neighbour, and follow it',
    async run(s) {
      await s.tap('page-slider');
      s.equal([await s.attribute(LOW, 'aria-valuemax'), await s.attribute(HIGH, 'aria-valuemin')], ['80', '20'], 'Minimum price\'s maximum and Maximum price\'s minimum');
      await s.focus(LOW);
      await chord(s, 'ArrowRight');
      s.equal(await s.attribute(HIGH, 'aria-valuemin'), '21', 'Maximum price\'s minimum after ArrowRight on Minimum price');
    },
  },
  {
    name: 'Slider holding ArrowRight on Volume commits once, when the key comes up',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight', { repeat: 3, up: false });
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['53', ''], 'Volume and the commits while the key is held');
      await keyUp(s, 'ArrowRight');
      s.equal(await s.statusText('Committed'), 'volume:53', 'the commits once the key comes up');
    },
  },
  {
    name: 'Slider a press beside thumbs stacked at 50 moves the one on that side, which takes focus',
    async run(s) {
      await s.tap('page-slider-price-50-50');
      await pressAt(s, await along(s, 'price-track', 0.3));
      s.equal([await now(s, LOW), await now(s, HIGH), await s.focusedId()], ['30', '50', LOW], 'the prices and the focus');
    },
  },
  {
    name: 'Slider Page Up moves Minimum price only as close to Maximum price as five steps allow',
    async run(s) {
      await s.tap('page-slider-min-steps');
      await s.focus(LOW);
      await chord(s, 'PageUp');
      s.equal(await now(s, LOW), '25', 'Minimum price after Page Up from 20, against Maximum price at 30');
    },
  },
  {
    name: 'Slider a press on Price\'s label focuses Minimum price, and one on Volume\'s label focuses Volume',
    async run(s) {
      await s.tap('page-slider');
      await s.pressText('Price');
      s.equal(await s.focusedId(), LOW, 'the focus after a press on Price');
      await s.pressText('Volume');
      s.equal(await s.focusedId(), VOLUME, 'the focus after a press on Volume');
    },
  },
  {
    name: 'Slider right to left: ArrowLeft raises Volume and ArrowRight lowers it',
    async run(s) {
      await s.tap('page-slider-rtl');
      await s.focus(VOLUME);
      await chord(s, 'ArrowLeft');
      s.equal(await now(s, VOLUME), '51', 'Volume after ArrowLeft');
      await chord(s, 'ArrowRight');
      await chord(s, 'ArrowRight');
      s.equal(await now(s, VOLUME), '49', 'Volume after ArrowRight twice');
    },
  },
  {
    name: 'Slider right to left has its minimum at the right: a press a quarter from the right moves Volume to 25, and dragging left raises it',
    async run(s) {
      await s.tap('page-slider-rtl');
      const [low] = await center(s, LOW);
      const [high] = await center(s, HIGH);
      s.equal(low > high, true, 'Minimum price to the right of Maximum price');
      const box = await s.boxOf('price-track');
      s.equal(Math.abs(low - (box.x + box.width * 0.8)) < 1.5, true, 'Minimum price within 1.5 px of a fifth of the track from the right');
      await pressAt(s, await along(s, 'volume-track', 0.25, { rtl: true }));
      s.equal(await now(s, VOLUME), '25', 'Volume after a press a quarter from the right');
      const width = await trackSize(s, 'volume-track');
      await drag(s, await center(s, VOLUME), [-width * 0.2, 0]);
      s.equal(await now(s, VOLUME), '45', 'Volume after dragging left a fifth of the track');
    },
  },
  {
    name: 'Slider vertical right to left: ArrowRight still raises Volume',
    async run(s) {
      await s.tap('page-slider-rtl-vertical');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      s.equal(await now(s, VOLUME), '51', 'Volume after ArrowRight');
    },
  },
  {
    name: 'Slider page exposes Volume named by its label and described by its hint, and Price as a group of Minimum price and Maximum price, with no findings',
    async run(s) {
      await s.tap('page-slider');
      const all = await s.elements();
      const of = (testId) => all.find((element) => element.testId === testId && element.via === 'self');
      const inside = (group) => (element) => { for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at === group) return true; return false; };
      const shown = (group) => all.filter((element) => element !== group && inside(group)(element) && ['slider', 'status'].includes(element.role)).map((element) => `${element.role}${element.name ? ` ${element.name}` : ''} ${element.role === 'slider' ? element.value : ''}`.trim());
      const volume = of(VOLUME);
      s.equal([volume?.role, volume?.name, volume?.description ?? null, volume?.value], ['slider', 'Volume', 'How loud the room is.', '50'], 'Volume\'s role, name, description and value');
      s.equal([of('volume')?.role, of('volume')?.name ?? '', shown(of('volume'))], ['group', '', ['status', 'slider Volume 50']], 'Volume\'s group and what it holds');
      s.equal([of('price')?.role, of('price')?.name, shown(of('price'))], ['group', 'Price', ['status', 'slider Minimum price 20', 'slider Maximum price 80']], 'Price\'s group and what it holds');
      s.equal([await s.attribute(VOLUME, 'aria-valuemin'), await s.attribute(VOLUME, 'aria-valuemax'), await s.attribute(LOW, 'aria-valuemax')], ['0', '100', '80'], 'Volume\'s bounds and Minimum price\'s maximum');
      s.equal(await s.findings(), [], 'findings');
      s.equal((await s.named('slider', 'Volume', EXACT)).length, 1, 'sliders named Volume');
    },
  },
  {
    name: 'Slider pure functions follow upstream\'s slider values, gestures and value text over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-slider-corpus');
      const answers = [];
      for (let start = 0; start < CORPUS.cases.length; start += 50) {
        const chunk = CORPUS.cases.slice(start, start + 50);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="slider-corpus"]'), ${JSON.stringify(chunk.map((row) => `${row[0]};${row[1]}`).join('\n'))})`);
        const found = await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        equal(found.length, chunk.length, `the answers from row ${start}`);
        answers.push(...found);
      }
      const wrong = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row[2]).map(([row, answer]) => `${row[0]} ${row[1]} gave ${answer}, expected ${row[2]}`);
      equal(wrong, [], `answers that differ from upstream's, of ${CORPUS.cases.length}`);
      const single = CORPUS.cases.filter((row) => row[0] === 'key' && row[1].split('|')[1].split(',').length === 1 && row[2] !== '-');
      const resnapped = single.filter((row) => { const [target, moved] = row[2].split('/'); return String(Number(target)) !== moved; }).map((row) => `${row[1]} gave ${row[2]}`);
      equal([single.length > 20, resnapped], [true, []], 'single-thumb key rows whose upstream move changes the key\'s target, which Slider uses without snapping it again');
    },
  },
  {
    name: 'Slider kitchen-sink cards each render, show their value, step and commit from the keyboard where they can, and reset, rendered under a for',
    async run(s) {
      await s.tap('page-slider-kitchen-sink');
      const cards = await s.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((el) => el.dataset.testid).filter((id) => !/-(commit|reset)$/.test(id))`);
      s.equal(cards.length, 22, 'the number of cards');
      const failures = [];
      for (const card of cards) {
        const name = card.slice('card-'.length);
        const read = await s.evaluate(`((card) => { const thumbs = [...card.querySelectorAll('[role="slider"]')]; const last = thumbs.at(-1); return { group: Boolean(card.querySelector('[role="group"]')), value: card.querySelector('[role="status"]')?.textContent ?? '', last: last?.dataset.testid ?? null, disabled: last?.getAttribute('aria-disabled') === 'true' }; })(document.querySelector('[data-testid="${card}"]'))`);
        if (!read.group || read.value === '' || read.last === null) { failures.push(`${name} renders ${JSON.stringify(read)}`); continue; }
        if (!read.disabled) {
          await s.focus(read.last);
          await chord(s, 'ArrowRight');
          if ((await s.text(`${card}-commit`)) === 'none') failures.push(`${name} commits nothing after ArrowRight`);
        }
        await s.tap(`${card}-reset`);
        if ((await s.text(`${card}-commit`)) !== 'none') failures.push(`${name} keeps its commit after Reset`);
      }
      s.equal(failures, [], 'cards that failed');
      s.equal(await s.pageErrors(), [], 'console errors and uncaught exceptions');
    },
  },
  {
    name: 'Slider page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-slider');
      s.equal(await s.largestText('the slider page'), [], 'largest text size findings on the slider page');
    },
  },
  {
    name: 'WebKit: slider moves Volume on a press on its track and on ArrowRight',
    engine: 'webkit',
    async run({ pageAt, key, focusedId, equal }) {
      const page = await pageAt('page-slider');
      const box = await page.locator('[data-testid="volume-track"]').boundingBox();
      await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2);
      await page.waitForTimeout(150);
      const value = () => page.locator(`[data-testid="${VOLUME}"]`).getAttribute('aria-valuenow');
      equal([await value(), await focusedId(page)], ['25', VOLUME], 'Volume and the focus after a press a quarter along');
      await key(page, 'ArrowRight');
      equal(await value(), '26', 'Volume after ArrowRight');
    },
  },
  {
    name: 'Slider an arrow with Alt or Control steps Volume as it does without',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'Alt+ArrowRight');
      s.equal(await now(s, VOLUME), '51', 'Volume after Alt+ArrowRight');
      await chord(s, 'Control+ArrowLeft');
      s.equal(await now(s, VOLUME), '50', 'Volume after Control+ArrowLeft');
    },
  },
  {
    name: 'Slider draws the thumb moved last above the other',
    async run(s) {
      await s.tap('page-slider');
      const layer = (testId) => s.evaluate(`Number(getComputedStyle(document.querySelector('[data-testid="${testId}"]')).zIndex)`);
      await s.focus(HIGH);
      await chord(s, 'ArrowLeft');
      s.equal((await layer(HIGH)) > (await layer(LOW)), true, 'Maximum price above Minimum price after ArrowLeft on it');
      await s.focus(LOW);
      await chord(s, 'ArrowRight');
      s.equal((await layer(LOW)) > (await layer(HIGH)), true, 'Minimum price above Maximum price after ArrowRight on it');
    },
  },
  {
    name: 'Slider prevents the arrows and Page keys it handles, so they do not scroll the page',
    async run(s) {
      await s.tap('page-slider');
      await s.evaluate(`window.__prevented = []; addEventListener('keydown', (event) => { window.__prevented.push(event.key + ':' + event.defaultPrevented); })`);
      await s.focus(VOLUME);
      for (const key of ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp', 'End', 'Home']) await chord(s, key);
      await s.focus(LOW);
      await chord(s, 'ArrowDown');
      s.equal(await s.evaluate('window.__prevented'), ['ArrowDown:true', 'PageDown:true', 'ArrowUp:true', 'PageUp:true', 'End:true', 'Home:true', 'ArrowDown:true'], 'each key and whether its default was prevented');
    },
  },
  {
    name: 'Slider commits a held key as focus leaves the thumb, and not again as the key comes up',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight', { repeat: 3, up: false });
      s.equal(await s.statusText('Committed'), '', 'the commits while the key is held');
      await s.focus('slider-after');
      s.equal(await s.statusText('Committed'), 'volume:53', 'the commits once focus leaves');
      await keyUp(s, 'ArrowRight');
      s.equal(await s.statusText('Committed'), 'volume:53', 'the commits once the key comes up');
    },
  },
  {
    name: 'Slider draws values outside the bounds clamped and a range\'s values sorted',
    async run(s) {
      await s.tap('page-slider-outside');
      s.equal(await values(s), ['100', '20', '100'], 'the aria-valuenow of Volume, Minimum price and Maximum price from 150 and from 120 and 20');
      s.equal([await s.text('volume-value'), await s.text('price-value')], ['100', '20 – 100'], 'the value parts');
    },
  },
  {
    name: 'Slider holding ArrowRight on Minimum price commits once, when the key comes up',
    async run(s) {
      await s.tap('page-slider');
      await s.focus(LOW);
      await chord(s, 'ArrowRight', { repeat: 3, up: false });
      s.equal([await now(s, LOW), await s.statusText('Committed')], ['23', ''], 'Minimum price and the commits while the key is held');
      await keyUp(s, 'ArrowRight');
      s.equal(await s.statusText('Committed'), 'price:23,80', 'the commits once the key comes up');
    },
  },
  {
    name: 'Slider value text shows a fine step\'s decimals for one thumb and for each thumb of a range',
    async run(s) {
      await s.tap('page-slider-fine');
      s.equal([await s.attribute('share-thumb', 'aria-valuetext'), await s.text('share-value')], ['0.5%', '0.5%'], 'Share\'s value text and value part');
      s.equal([await s.attribute('spread-thumb-0', 'aria-valuetext'), await s.attribute('spread-thumb-1', 'aria-valuetext'), await s.text('spread-value')], ['25.5%', '75.5%', '25.5% – 75.5%'], 'Spread\'s value texts and value part');
    },
  },
  {
    name: 'Slider a press on Minimum price\'s thumb without moving focuses it and commits nothing',
    async run(s) {
      await s.tap('page-slider');
      await pressAt(s, await center(s, LOW));
      s.equal([await s.focusedId(), await now(s, LOW), await s.statusText('Committed')], [LOW, '20', ''], 'the focus, Minimum price and the commits');
    },
  },
  {
    name: 'WebKit: slider ignores a press on its track until the page\'s geometry code has loaded, then takes one',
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
        await page.locator('[data-testid="page-slider"]').click();
        await page.waitForTimeout(300);
        equal(held.length, 1, 'geometry code requests held');
        const read = async () => [await page.locator('[data-testid="volume-thumb"]').getAttribute('aria-valuenow'), await page.locator('[data-testid="price-thumb-1"]').getAttribute('aria-valuenow'), await page.locator('[data-testid="committed"]').textContent()];
        const press = async (track, share) => { const box = await page.locator(`[data-testid="${track}"]`).boundingBox(); await page.mouse.click(box.x + box.width * share, box.y + box.height / 2); await page.waitForTimeout(150); };
        await press('volume-track', 0.75);
        await press('price-track', 0.6);
        equal(await read(), ['50', '80', ''], 'Volume, Maximum price and the commits after presses at 75% and 60% before the geometry code loads');
        for (const route of held) await route.continue();
        held = [];
        await page.waitForTimeout(500);
        await press('volume-track', 0.75);
        await press('price-track', 0.6);
        equal(await read(), ['75', '60', 'volume:75 price:20,60'], 'Volume, Maximum price and the commits after presses at 75% and 60% once it has loaded');
      } finally {
        await context.close();
      }
    },
  },
  {
    name: 'Slider a drag released on its control presses nothing around it, while a press without a drag, the next click and a drag released outside the slider do',
    async run(s) {
      await s.tap('page-slider-card');
      const width = await trackSize(s, 'volume-track');
      await drag(s, await center(s, VOLUME), [width * 0.25, 0], 4);
      s.equal([await now(s, VOLUME), await s.text('opens')], ['75', '0'], 'Volume and the card\'s presses after a drag released on the track');
      await drag(s, await center(s, HIGH), [-width * 0.2, 0], 4);
      s.equal([await now(s, HIGH), await s.text('opens')], ['60', '0'], 'Maximum price and the card\'s presses after a drag of the range');
      await pressAt(s, await along(s, 'volume-track', 0.25));
      s.equal([await now(s, VOLUME), await s.text('opens')], ['25', '1'], 'Volume and the card\'s presses after a press on the track without a drag');
      await pressAt(s, await center(s, VOLUME));
      s.equal(await s.text('opens'), '2', 'the card\'s presses after a press on the thumb without a drag');
      const from = await center(s, VOLUME);
      const card = await s.boxOf('card');
      await drag(s, from, [width * 0.1, card.y + card.height - 4 - from[1]], 4);
      s.equal([await now(s, VOLUME), await s.text('opens')], ['35', '3'], 'Volume and the card\'s presses after a drag released on the card below the slider, which still presses it');
    },
  },
  {
    name: 'Slider a pen drag on Volume\'s thumb moves it and commits once',
    async run(s) {
      await s.tap('page-slider');
      const [x, y] = await center(s, VOLUME);
      const [to] = await along(s, 'volume-track', 0.7);
      for (const [type, at, buttons] of [['mousePressed', x, 1], ['mouseMoved', (x + to) / 2, 1], ['mouseMoved', to, 1], ['mouseReleased', to, 0]]) {
        await s.carrierCall('Input.dispatchMouseEvent', { type, x: at, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, pointerType: 'pen', clickCount: 1 });
        await s.wait(32);
      }
      s.equal([await now(s, VOLUME), await s.statusText('Committed')], ['70', 'volume:70'], 'Volume and the commits after a pen drag to 70%');
    },
  },
  {
    name: 'Slider thumbs and indicators carry upstream\'s position variables and follow the value',
    async run(s) {
      await s.tap('page-slider');
      const read = (testId, name) => s.evaluate(`getComputedStyle(document.querySelector('[data-testid="${testId}"]')).getPropertyValue('${name}').trim()`);
      const all = async () => [await read(VOLUME, '--slider-thumb-position'), await read('volume-indicator', '--slider-indicator-start'), await read('volume-indicator', '--slider-indicator-size'), await read(HIGH, '--slider-thumb-position'), await read('price-indicator', '--slider-indicator-start'), await read('price-indicator', '--slider-indicator-size')];
      s.equal(await all(), ['50%', '0%', '50%', '80%', '20%', '60%'], 'the variables at first');
      await s.focus(VOLUME);
      await chord(s, 'ArrowRight');
      s.equal((await all()).slice(0, 3), ['51%', '0%', '51%'], 'Volume\'s variables after ArrowRight');
    },
  },
  {
    name: 'Slider IDs the README lists resolve as element IDs',
    async run(s) {
      await s.tap('page-slider');
      const ids = ['volume', 'volume-label', 'volume-value', 'volume-control', 'volume-track', 'volume-indicator', 'volume-hint', 'volume-thumb', 'price', 'price-label', 'price-value', 'price-control', 'price-track', 'price-indicator', 'price-thumb-0', 'price-thumb-1'];
      s.equal(await s.evaluate(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`), [], 'documented IDs with no element');
    },
  },
  {
    name: 'Slider made read-only mid-drag ends the drag with the pointer down while the intersection observer code has not loaded',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const first = await pageAt(null);
      const context = await first.context().browser().newContext({ viewport: { width: 1000, height: 900 } });
      try {
        await context.route(/intersect-glue/, () => {});
        const page = await context.newPage();
        await page.goto(first.url(), { waitUntil: 'commit' });
        await page.locator('[data-testid="page-root"]').waitFor();
        await page.locator('[data-testid="page-slider-lock"]').click();
        await page.waitForTimeout(400);
        const width = (await page.locator('[data-testid="volume-track"]').boundingBox()).width;
        const box = await page.locator('[data-testid="volume-thumb"]').boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let step = 1; step <= 6; step += 1) { await page.mouse.move(x + (width * 0.3 * step) / 6, y); await page.waitForTimeout(16); }
        await page.waitForTimeout(300);
        const during = await page.locator('[data-testid="committed"]').textContent();
        await page.mouse.up();
        equal(during, 'volume:60', 'the completed change while the pointer is still down, with the intersection observer code held');
      } finally {
        await context.close();
      }
    },
  },
];
