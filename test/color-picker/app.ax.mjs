import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./color-picker-corpus.json', import.meta.url), 'utf8'));
const tokens = (text) => String(text).split(/([,|:/ ()]|%)/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (token !== '' && b[i] !== '' && Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, PageUp: 33, PageDown: 34, Home: 36, End: 35, Enter: 13, Escape: 27, Tab: 9 };
const press = async (s, key, shift = false) => {
  if (shift) await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 8 });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers: shift ? 8 : 0 });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers: shift ? 8 : 0 });
  if (shift) await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
  await s.wait(0);
};
const mouse = (s, type, [x, y], held) => s.carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: 1 });
const down = async (s, at) => { await mouse(s, 'mouseMoved', at, false); await mouse(s, 'mousePressed', at, true); await s.wait(16); };
const move = async (s, at) => { await mouse(s, 'mouseMoved', at, true); await s.wait(16); };
const up = async (s, at) => { await mouse(s, 'mouseReleased', at, false); await s.wait(16); };
const keyOf = (s, type, key, modifiers = 0) => s.carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: CODES[key], modifiers });
const altArrow = async (s) => { await keyOf(s, 'rawKeyDown', 'ArrowRight', 1); await keyOf(s, 'keyUp', 'ArrowRight', 1); await s.wait(0); };
const hover = async (s, id) => { const b = await s.boxOf(id); await mouse(s, 'mouseMoved', [b.x + b.width / 2 + 1, b.y + b.height / 2], false); await s.wait(16); };
const valuetext = (s, id) => s.attribute(id, 'aria-valuetext');
const now = (s, id) => s.attribute(id, 'aria-valuenow');
const fill = async (s, id, text) => {
  await s.focus(id);
  await s.evaluate(`document.querySelector('[data-testid="${id}"]').select()`);
  await s.insertText(text);
};
const worded = (expected) => expected.replace(/(^|[^0-9.])1 degrees/g, '$11 degree');
const WIDE = ['`magenta`', '% opaque`', '`display-p3`', '`oklch`', '281474976710656', '1.0001706246042001'];

export default [
  {
    name: 'Color picker parsing, formatting, conversions, keys, presses, gradients, swatch selection and colour names, in HSV, HSL, sRGB and OKLCH, follow upstream\'s colour functions and color picker over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const answers = [];
      for (let at = 0; at < CORPUS.cases.length; at += 100) {
        const chunk = CORPUS.cases.slice(at, at + 100);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="color-picker-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
        answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
      }
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => !agrees(answer, worded(row[1]))).map(([row, answer]) => `${row[0].replaceAll('\u001f', ' ; ')} gave ${answer}, expected ${row[1]}`);
      equal(mismatches.slice(0, 20), [], `cases that differ from upstream's, of ${CORPUS.cases.length} (${mismatches.length} in all)`);
    },
  },
  {
    name: 'ColorPicker starts black, written as hex in HSV, and is a group named by its label with its colour as --color-picker-color',
    async run(s) {
      await s.tap('page-picker');
      const group = await s.ax('brand');
      s.equal([group?.role, group?.name], ['group', 'Brand color'], 'the picker group');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="brand"]')).getPropertyValue('--color-picker-color')`), 'hsl(217.22 91.22% 59.8%)', 'the colour variable');
      s.equal(await s.value('brand-input'), '#3b82f6', 'the input shows the value as given');
      s.equal(await s.text('black-value'), '#000000', 'a picker with no value starts black, written as hex');
      s.equal(await s.text('black-css'), 'hsl(0 0% 0%)', 'its colour variable');
    },
  },
  {
    name: 'ColorPicker parts show the starting value: the hue slider in degrees and the area thumb naming both channels',
    async run(s) {
      await s.tap('page-picker');
      s.equal(await valuetext(s, 'brand-hue-thumb'), '217 degrees', 'the hue slider');
      const area = await s.ax('brand-area-thumb');
      s.equal([area?.role, area?.name], ['slider', 'Saturation and brightness'], 'the area thumb');
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 76%, Brightness 96%', 'its value text');
      s.equal([await s.attribute('brand-area-thumb', 'aria-valuemin'), await s.attribute('brand-area-thumb', 'aria-valuemax')], ['0', '100'], 'its x bounds');
      const hue = await s.ax('brand-hue-thumb');
      s.equal([hue?.role, hue?.name, await s.attribute('brand-hue-thumb', 'aria-valuemax'), await s.attribute('brand-hue-thumb', 'aria-orientation')], ['slider', 'Hue', '360', 'horizontal'], 'the hue thumb');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'ColorPicker slider arrows step by one, Shift by ten, End and Home jump to the ends, and each key commits',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('brand-hue-thumb');
      await press(s, 'ArrowRight');
      s.equal(await now(s, 'brand-hue-thumb'), '218', 'ArrowRight');
      s.equal(await s.text('committed'), '#3b80f6:step-key', 'the key committed');
      await press(s, 'ArrowLeft', true);
      s.equal(await now(s, 'brand-hue-thumb'), '208', 'Shift+ArrowLeft');
      await press(s, 'ArrowUp', true);
      s.equal(await now(s, 'brand-hue-thumb'), '218', 'Shift+ArrowUp');
      await press(s, 'PageUp');
      s.equal(await now(s, 'brand-hue-thumb'), '254', 'PageUp moves a tenth of the range');
      await press(s, 'End');
      s.equal(await now(s, 'brand-hue-thumb'), '360', 'End');
      await press(s, 'Home');
      s.equal(await now(s, 'brand-hue-thumb'), '0', 'Home');
      s.equal(await s.text('committed').then((t) => t.split(' ').length), 5, 'one commit for each key that changed the value: Home from 360 to 0 writes the same hex and commits nothing');
    },
  },
  {
    name: 'ColorPicker area arrows move its thumb on both axes, Shift by ten, and right to left by the picker\'s own direction',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('brand-area-thumb');
      await press(s, 'ArrowUp');
      await press(s, 'ArrowLeft');
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 75%, Brightness 97%', 'after ArrowUp and ArrowLeft');
      await press(s, 'ArrowDown', true);
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 75%, Brightness 87%', 'after Shift+ArrowDown');
      await press(s, 'End');
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 100%, Brightness 87%', 'End goes to the end of x');
      await s.tap('page-root');
    },
  },
  {
    name: 'ColorPicker right to left reverses the area, slider and swatch keys and presses by its direction prop inside a left-to-right page',
    async run(s) {
      await s.tap('page-picker-rtl');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="brand-area-control"]')).direction`), 'rtl', 'the area lays itself out right to left');
      await s.focus('brand-hue-thumb');
      await press(s, 'ArrowLeft');
      s.equal(await now(s, 'brand-hue-thumb'), '218', 'ArrowLeft raises the hue right to left');
      await s.focus('brand-area-thumb');
      await press(s, 'ArrowLeft');
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 77%, Brightness 96%', 'ArrowLeft raises the saturation right to left');
      const box = await s.boxOf('brand-area');
      await down(s, [box.x + 2, box.y + box.height / 2]);
      await up(s, [box.x + 2, box.y + box.height / 2]);
      s.equal((await valuetext(s, 'brand-area-thumb')).startsWith('Saturation 99%') || (await valuetext(s, 'brand-area-thumb')).startsWith('Saturation 100%'), true, `a press at the left edge is full saturation: ${await valuetext(s, 'brand-area-thumb')}`);
      s.equal(await s.evaluate(`document.querySelector('[data-testid="brand-area"]').style.backgroundImage.includes('to left')`), true, 'the area draws its gradient right to left');
      await s.focus('brand-presets-0');
      const from = await s.evaluate(`document.querySelector('[data-testid="brand-presets-0"]').getBoundingClientRect().left`);
      await press(s, 'ArrowLeft');
      const to = await s.focusedId();
      const at = await s.evaluate(`document.querySelector('[data-testid="${to}"]').getBoundingClientRect().left`);
      s.equal([to, at < from], ['brand-presets-1', true], 'ArrowLeft moves to the swatch that lies to the left, the swatches laid out right to left');
    },
  },
  {
    name: 'ColorPicker a press on the area moves the colour there, focuses the thumb and commits as the pointer lifts',
    async run(s) {
      await s.tap('page-picker');
      const box = await s.boxOf('brand-area');
      await down(s, [box.x + 1, box.y + 1]);
      s.equal(await s.text('last-action').then((t) => t.endsWith(':track-press')), true, 'the press reported a change');
      s.equal(await s.text('committed'), '', 'nothing committed before the lift');
      await up(s, [box.x + 1, box.y + 1]);
      s.equal(/^Saturation [0-2]%, Brightness (9[89]|100)%$/.test(await valuetext(s, 'brand-area-thumb')), true, `the thumb is at the corner: ${await valuetext(s, 'brand-area-thumb')}`);
      s.equal(await s.text('committed').then((t) => t.endsWith(':track-press')), true, 'committed with the press as its reason');
      s.equal(await s.focusedId(), 'brand-area-thumb', 'focus is on the thumb');
    },
  },
  {
    name: 'ColorPicker a drag along a slider follows the pointer, past the track too, and commits once as it lifts',
    async run(s) {
      await s.tap('page-picker');
      const track = await s.boxOf('brand-hue');
      const y = track.y + track.height / 2;
      await down(s, [track.x + 2, y]);
      for (let k = 1; k <= 4; k += 1) await move(s, [track.x + 2 + ((track.width / 3 - 2) * k) / 4, y]);
      s.equal(/^1[12]\d$/.test(await now(s, 'brand-hue-thumb')), true, `the hue after a third of the track: ${await now(s, 'brand-hue-thumb')}`);
      s.equal(await s.text('committed'), '', 'nothing committed during the drag');
      await move(s, [track.x + track.width + 60, y + 80]);
      s.equal(await now(s, 'brand-hue-thumb'), '360', 'past the end of the track');
      await up(s, [track.x + track.width + 60, y + 80]);
      s.equal((await s.text('committed')).endsWith(':drag'), true, 'one commit, for the drag');
      s.equal((await s.text('committed')).split(' ').length, 1, 'one commit');
    },
  },
  {
    name: 'ColorPicker vertical slider grows upward and a press near its bottom sets a low value',
    async run(s) {
      await s.tap('page-picker');
      s.equal(await s.attribute('brand-saturation-thumb', 'aria-orientation'), 'vertical', 'its orientation');
      const track = await s.boxOf('brand-saturation');
      await down(s, [track.x + track.width / 2, track.y + track.height - 2]);
      await up(s, [track.x + track.width / 2, track.y + track.height - 2]);
      s.equal(Number(await now(s, 'brand-saturation-thumb')) <= 2, true, `saturation near the bottom: ${await now(s, 'brand-saturation-thumb')}`);
      await s.focus('brand-saturation-thumb');
      await press(s, 'ArrowUp');
      s.equal(Number(await now(s, 'brand-saturation-thumb')) <= 3, true, 'ArrowUp raises it');
    },
  },
  {
    name: 'ColorPicker under a half-scale ancestor follows the pointer where it is on screen',
    async run(s) {
      await s.tap('page-picker-scaled');
      const box = await s.boxOf('brand-area');
      await down(s, [box.x + box.width / 2, box.y + box.height / 2]);
      await up(s, [box.x + box.width / 2, box.y + box.height / 2]);
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 50%, Brightness 50%', 'a press at the middle of the scaled area');
    },
  },
  {
    name: 'ColorPicker a drag that ends over a pressable card around the area presses nothing, and a plain press does',
    async run(s) {
      await s.tap('page-picker-card');
      const box = await s.boxOf('card-area');
      await down(s, [box.x + 10, box.y + 10]);
      await move(s, [box.x + 60, box.y + 40]);
      await up(s, [box.x + 60, box.y + 40]);
      s.equal(await s.text('opens'), '0', 'the drag pressed nothing');
      await down(s, [box.x + 30, box.y + 30]);
      await up(s, [box.x + 30, box.y + 30]);
      s.equal(await s.text('opens'), '1', 'a press on the area still reaches the card');
    },
  },
  {
    name: 'ColorPicker text input reads any CSS colour on Enter, and text that is not one goes back as focus leaves',
    async run(s) {
      await s.tap('page-picker');
      await fill(s, 'brand-input', 'rebeccapurple');
      await press(s, 'Enter');
      s.equal(await s.value('brand-input'), '#663399', 'Enter read the named colour');
      s.equal(await s.text('committed'), '#663399:input-commit', 'and committed it');
      await fill(s, 'brand-input', 'not a color');
      await s.focus('brand-hue-thumb');
      s.equal(await s.value('brand-input'), '#663399', 'text that is no colour went back');
      await fill(s, 'brand-input', 'hsl(120 100% 50%)');
      await press(s, 'Escape');
      s.equal(await s.value('brand-input'), '#663399', 'Escape put the value back');
      s.equal((await s.text('committed')).split(' ').length, 1, 'one commit');
    },
  },
  {
    name: 'ColorPicker channel input sets its channel in its own units, and alpha writes an eight-digit hex',
    async run(s) {
      await s.tap('page-picker');
      const alpha = await s.ax('brand-alpha-input');
      s.equal([alpha?.role, alpha?.name, await s.value('brand-alpha-input')], ['spinbutton', 'Alpha', '100'], 'the alpha input');
      await fill(s, 'brand-alpha-input', '50');
      await press(s, 'Enter');
      s.equal(await s.value('brand-input'), '#3b82f680', 'the value with half alpha');
      s.equal(await valuetext(s, 'brand-alpha-thumb'), '50%', 'the alpha slider');
      await fill(s, 'brand-alpha-input', '');
      await s.focus('brand-hue-thumb');
      s.equal(await s.value('brand-alpha-input'), '50', 'an empty number goes back');
    },
  },
  {
    name: 'ColorPicker channel inputs edit red, green and blue in sRGB from 0 to 255, on Return and on a step of their arrows, and hue in degrees',
    async run(s) {
      await s.tap('page-srgb');
      const red = await s.ax('label-red');
      s.equal([red?.role, red?.name, await s.value('label-red'), await s.attribute('label-red', 'max'), await s.attribute('label-red', 'type')], ['spinbutton', 'Red', '10', '255', 'number'], 'the red input');
      await fill(s, 'label-red', '255');
      await press(s, 'Enter');
      s.equal(await s.text('value'), 'rgb(255 20 30)', 'red set');
      s.equal([await s.attribute('hue-input', 'step'), await s.value('hue-input')], ['1', '217'], 'the hue input');
      await fill(s, 'label-green', '400');
      await press(s, 'Enter');
      s.equal([await s.text('value'), await s.value('label-green')], ['rgb(255 255 30)', '255'], 'a number past the range is clamped');
      await s.focus('label-blue');
      await press(s, 'ArrowUp');
      s.equal([await s.text('value'), await s.value('label-blue')], ['rgb(255 255 31)', '31'], 'a step of the number field\'s arrows sets the channel');
    },
  },
  {
    name: 'ColorPicker swatches are one Tab stop, arrows move between them, a press picks one and the selected one takes the stop',
    async run(s) {
      await s.tap('page-picker');
      const list = await s.ax('brand-presets');
      s.equal([list?.role, list?.name], ['listbox', 'Presets'], 'the swatch list');
      const red = await s.ax('brand-presets-0');
      s.equal([red?.role, red?.name, await s.attribute('brand-presets-0', 'aria-selected')], ['option', 'vivid red', 'false'], 'the red swatch');
      await s.focus('brand-presets-0');
      await press(s, 'ArrowRight');
      s.equal(await s.focusedId(), 'brand-presets-1', 'ArrowRight moved to green');
      await s.key('brand-presets-1', 'Enter');
      s.equal([await s.attribute('brand-presets-1', 'aria-selected'), await s.value('brand-input'), await s.text('last-action')], ['true', '#22c55e', '#22c55e:item-press'], 'Enter picked green');
      s.equal([await s.attribute('brand-presets-0', 'tabindex'), await s.attribute('brand-presets-1', 'tabindex')], ['-1', '0'], 'the selected swatch holds the stop');
      await press(s, 'End');
      s.equal(await s.focusedId(), 'brand-presets-7', 'End');
      await press(s, 'Home');
      s.equal(await s.focusedId(), 'brand-presets-0', 'Home');
      await press(s, 'ArrowLeft');
      s.equal(await s.focusedId(), 'brand-presets-0', 'ArrowLeft at the start stays');
      await s.mouseClickOn('brand-presets-0');
      s.equal(await s.value('brand-input'), '#ef4444', 'a press picked red');
    },
  },
  {
    name: 'ColorPicker swatch is selected by the colour it shows whatever it is written in, and one that is no colour selects nothing and paints no colour',
    async run(s) {
      await s.tap('page-srgb');
      await s.mouseClickOn('label-presets-1');
      s.equal(await s.attribute('label-presets-1', 'aria-selected'), 'true', 'green selected in the sRGB picker');
      s.equal(await s.text('value'), 'rgb(34 197 94)', 'its value written as rgb()');
      s.equal(await s.attribute('label-presets-7', 'aria-selected'), 'false', 'the swatch that is no colour');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="label-presets-7"]')).getPropertyValue('--color-picker-color')`), 'transparent', 'it paints no colour of its text');
      s.equal(await s.attribute('label-presets-7', 'aria-label'), 'red;position:fixed;inset:0', 'it is named by its text');
    },
  },
  {
    name: 'ColorPicker a slider track draws its channel as a gradient, and the alpha track keeps the colour\'s transparency',
    async run(s) {
      await s.tap('page-picker');
      const hue = await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="brand-hue"]')).getPropertyValue('--color-slider-background')`);
      s.equal(hue.startsWith('linear-gradient(to right, hsl(0 91.22% 59.8%), hsl(30 91.22% 59.8%)'), true, `the hue track: ${hue}`);
      const alpha = await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="brand-alpha"]')).getPropertyValue('--color-slider-background')`);
      s.equal(alpha, 'linear-gradient(to right, hsl(217.22 91.22% 59.8% / 0), hsl(217.22 91.22% 59.8%))', 'the alpha track');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="brand-area"]')).getPropertyValue('--color-area-background')`), 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(217.22 100% 50%))', 'the area');
    },
  },
  {
    name: 'ColorPicker keeps the hue while the colour turns gray and back',
    async run(s) {
      await s.tap('page-picker-gray');
      await s.focus('brand-area-thumb');
      await press(s, 'Home');
      s.equal(await valuetext(s, 'brand-area-thumb'), 'Saturation 0%, Brightness 75%', 'gray after Home');
      s.equal(await s.value('brand-input'), '#bfbfbf', 'the value is gray');
      await press(s, 'End');
      s.equal([await now(s, 'brand-hue-thumb'), await valuetext(s, 'brand-hue-thumb')], ['200', '200 degrees'], 'the hue survived');
    },
  },
  {
    name: 'ColorPicker a value its caller hands back as the parts wrote it keeps their colour, and another value is read anew',
    async run(s) {
      await s.tap('page-picker-controlled');
      await s.focus('brand-area-thumb');
      await press(s, 'Home');
      s.equal(await s.text('last-action'), '#bfbfbf:step-key', 'gray');
      await press(s, 'End');
      s.equal(await s.text('last-action'), '#bf6000:step-key', 'the hue came back through the kept colour');
      await s.tap('use-purple');
      s.equal([await s.value('brand-input'), await valuetext(s, 'brand-hue-thumb')], ['#663399', '270 degrees'], 'a value from the caller is read anew');
      s.equal(await s.text('changes'), '2', 'a value from the caller reports no change');
    },
  },
  {
    name: 'ColorPicker commits a key, a swatch and typed text once its caller keeps each change, with the part\'s next event',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('brand-hue-thumb');
      await press(s, 'ArrowRight', true);
      await s.mouseClickOn('brand-presets-1');
      await fill(s, 'brand-input', '#0000ff');
      await press(s, 'Enter');
      s.equal(await s.text('committed'), '#3b64f6:step-key #22c55e:item-press #0000ff:input-commit', 'the commits');
    },
  },
  {
    name: 'ColorPicker caller that refuses every change keeps the value and the parts as they were, and a refused key, swatch, text or drag commits nothing',
    async run(s) {
      await s.tap('page-picker-cancel');
      await s.focus('brand-hue-thumb');
      await press(s, 'End');
      s.equal([await s.value('brand-input'), await valuetext(s, 'brand-hue-thumb')], ['#3b82f6', '217 degrees'], 'the value and the hue');
      const track = await s.boxOf('brand-hue');
      const y = track.y + track.height / 2;
      await down(s, [track.x + 4, y]);
      await move(s, [track.x + 40, y]);
      await up(s, [track.x + 40, y]);
      s.equal(await now(s, 'brand-hue-thumb'), '217.2193', 'a refused drag left the hue');
      await s.mouseClickOn('brand-presets-1');
      await fill(s, 'brand-input', '#0000ff');
      await press(s, 'Enter');
      await s.focus('brand-area-thumb');
      await press(s, 'ArrowUp');
      await press(s, 'Tab');
      s.equal([await s.text('committed'), await s.value('brand-input')], ['', '#3b82f6'], 'nothing committed for the refused key, drag, swatch, text and area key');
    },
  },
  {
    name: 'ColorPicker a controller value from the caller sets the parts without a change, and its format can change',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('use-purple');
      s.equal([await s.value('brand-input'), await s.text('changes'), await s.text('committed')], ['#663399', '0', ''], 'set without a change or a commit');
      await s.tap('write-hsl');
      s.equal(/^hsl\(270 /.test(await s.value('brand-input')), true, `written as hsl(): ${await s.value('brand-input')}`);
    },
  },
  {
    name: 'ColorPicker disabled leaves the Tab order, says it is disabled and changes nothing on keys, presses or typing',
    async run(s) {
      await s.tap('page-picker-disabled');
      s.equal([await s.attribute('brand-hue-thumb', 'tabindex'), await s.attribute('brand-hue-thumb', 'aria-disabled'), await s.attribute('brand-area-thumb', 'tabindex')], ['-1', 'true', '-1'], 'the thumbs');
      const box = await s.boxOf('brand-area');
      await down(s, [box.x + 1, box.y + 1]);
      await up(s, [box.x + 1, box.y + 1]);
      await s.focus('brand-hue-thumb');
      await press(s, 'End');
      await s.mouseClickOn('brand-presets-0');
      s.equal([await s.value('brand-input'), await s.text('last-action')], ['#3b82f6', ''], 'nothing changed');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="brand-input"]').disabled`), true, 'the input is disabled');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'ColorPicker read-only keeps the thumbs in the Tab order and changes nothing',
    async run(s) {
      await s.tap('page-picker-read-only');
      s.equal([await s.attribute('brand-area-thumb', 'tabindex'), await s.attribute('brand-hue-thumb', 'tabindex')], ['0', '0'], 'the thumbs stay Tab stops');
      await s.focus('brand-hue-thumb');
      await press(s, 'End');
      await s.mouseClickOn('brand-presets-1');
      const box = await s.boxOf('brand-area');
      await down(s, [box.x + 1, box.y + 1]);
      await up(s, [box.x + 1, box.y + 1]);
      s.equal([await s.value('brand-input'), await s.text('last-action')], ['#ff0000', ''], 'nothing changed');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="brand-input"]').readOnly`), true, 'the input is read-only');
    },
  },
  {
    name: 'ColorPicker a drag ends once its caller turns the picker read-only, committing what it had changed at once, and changes nothing more as the pointer moves and lifts',
    async run(s) {
      await s.tap('page-picker-lock');
      const held = [];
      for (const [id, testId] of [['area', 'brand-area'], ['hue', 'brand-hue']]) {
        if (held.length > 0) await s.tap('unlock');
        const box = await s.boxOf(testId);
        const y = box.y + box.height / 2;
        await down(s, [box.x + box.width * 0.2, y]);
        held.push(await s.text('value'));
        await move(s, [box.x + box.width * 0.9, y]);
        await up(s, [box.x + box.width * 0.9, y]);
        s.equal(await s.text('value'), held.at(-1), `the ${id} drag kept the value it had as the picker turned read-only`);
      }
      s.equal((await s.text('committed')).split(' ').filter(Boolean), held.map((v) => `${v}:track-press`), 'one commit for each drag, of the value its press set, with the press\'s reason');
    },
  },
  {
    name: 'ColorPicker a drag its caller locks at the first change and unlocks while the pointer is still held stays ended, as upstream cancels it when the lock lands',
    async run(s) {
      await s.tap('page-picker-pause');
      const box = await s.boxOf('brand-hue');
      const y = box.y + box.height / 2;
      await down(s, [box.x + box.width * 0.2, y]);
      const held = await s.text('value');
      await s.wait(500);
      await move(s, [box.x + box.width * 0.8, y]);
      await up(s, [box.x + box.width * 0.8, y]);
      s.equal([await s.text('value'), await s.text('changes'), await s.text('committed')], [held, '1', `${held}:track-press`], 'the move after the unlock changed nothing and the press committed once');
    },
  },
  {
    name: 'ColorPicker a drag whose moves its caller refuses commits with the reason of the last change it kept',
    async run(s) {
      await s.tap('page-picker-presses');
      const box = await s.boxOf('brand-hue');
      const y = box.y + box.height / 2;
      await down(s, [box.x + box.width * 0.2, y]);
      const held = await s.text('value');
      await move(s, [box.x + box.width * 0.8, y]);
      await up(s, [box.x + box.width * 0.8, y]);
      s.equal([await s.text('value'), await s.text('committed')], [held, `${held}:track-press`], 'the refused move left the value and the reason of the press');
    },
  },
  {
    name: 'ColorPicker a refused swatch or key commits nothing when its caller later sets the colour it asked for itself',
    async run(s) {
      await s.tap('page-picker-refresh');
      await s.mouseClickOn('brand-presets-0');
      await s.wait(350);
      await hover(s, 'brand-presets-1');
      s.equal([await s.text('value'), await s.text('committed')], ['#ef4444', ''], 'the caller set red itself after refusing the swatch, and the pointer moving over the list commits nothing');
      await s.focus('brand-hue-thumb');
      await keyOf(s, 'rawKeyDown', 'ArrowRight');
      const asked = (await s.text('last-action')).replace(/:step-key$/, '');
      await s.wait(350);
      await keyOf(s, 'keyUp', 'ArrowRight');
      await s.wait(0);
      s.equal([await s.text('value'), await s.text('committed')], [asked, ''], 'the caller set the stepped colour itself after refusing the key, and the key coming up commits nothing');
    },
  },
  {
    name: 'ColorChannelInput focus passing through without typing, or typing the number it shows, changes nothing at a fractional alpha',
    async run(s) {
      await s.tap('page-picker-alpha');
      await s.focus('brand-alpha-input');
      await press(s, 'Tab');
      await s.focus('brand-alpha-input');
      await press(s, 'Enter');
      await fill(s, 'brand-alpha-input', '50');
      await press(s, 'Tab');
      s.equal([await s.text('value'), await s.text('changes'), await s.text('committed')], ['rgb(51 102 153 / 50.4%)', '0', ''], 'the value, the changes and the commits');
    },
  },
  {
    name: 'ColorSwatches leave Alt with an arrow to the browser, as upstream\'s roving focus does',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('brand-presets-0');
      await altArrow(s);
      s.equal(await s.focusedId(), 'brand-presets-0', 'Alt+ArrowRight moved nothing');
    },
  },
  {
    name: 'ColorPicker in a popover edits the colour its swatch beside the trigger shows',
    async run(s) {
      await s.tap('page-popover');
      await s.tap('background-popover-trigger');
      s.equal(await s.value('background-popover-input'), '#22c55e', 'the hex input in the popover');
      await s.focus('background-popover-hue-thumb');
      await press(s, 'Home');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="background-swatch"]')).backgroundColor`), 'rgb(197, 34, 34)', 'the swatch shows the new colour');
      const swatch = await s.ax('background-swatch');
      s.equal([swatch?.role, swatch?.name], ['image', 'Background color'], 'the swatch is a named image, which Chrome reports as image');
      s.equal(await s.largestText('the popover color picker open'), [], 'largest text size findings with the popover open');
    },
  },
  {
    name: 'ColorPicker has no layout findings at the largest text size',
    async run(s) {
      await s.tap('page-picker');
      s.equal(await s.largestText('the color picker page'), [], 'largest text size findings on the color picker page');
    },
  },
  {
    name: 'WebKit: ColorPicker moves the colour on a press on its area, focuses its thumb, and steps the hue on an arrow key',
    engine: 'webkit',
    async run({ pageAt, key, focusedId, equal }) {
      const page = await pageAt('page-picker');
      const box = await page.locator('[data-testid="brand-area"]').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid="brand-area-thumb"]').getAttribute('aria-valuetext'), await focusedId(page)], ['Saturation 50%, Brightness 50%', 'brand-area-thumb'], 'the area thumb and the focus after a press at the middle');
      await page.locator('[data-testid="brand-hue-thumb"]').focus();
      await key(page, 'ArrowRight');
      equal(await page.locator('[data-testid="brand-hue-thumb"]').getAttribute('aria-valuenow'), '218', 'the hue after ArrowRight');
    },
  },
  {
    name: 'ColorPicker bundle holds the text input and swatch list patterns the alone fixture checks are absent from a plain picker',
    async run(s) {
      const text = await s.evaluate(`(async () => { const url = [...document.scripts].map((x) => x.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
      s.equal(['`input-commit`', '`item-press`', '`listbox`'].map((pattern) => text.split(pattern).length - 1 > 0), [true, true, true], 'each pattern occurs in a bundle that holds the parts');
      s.equal(WIDE.map((pattern) => text.split(pattern).length - 1 > 0), WIDE.map(() => true), `the OKLCH, wide-format, gamut-mapping and colour-name patterns ${WIDE.join(', ')}, which the alone fixture checks are absent from a plain picker`);
    },
  },
  {
    name: 'OklchColorPicker starts at its value: the area thumb names chroma and lightness, the sliders read the hue in degrees and chroma to three places, and the swatch names the colour',
    async run(s) {
      await s.tap('page-oklch');
      const area = await s.ax('accent-area-thumb');
      s.equal([area?.role, area?.name, await valuetext(s, 'accent-area-thumb'), await s.attribute('accent-area-thumb', 'aria-valuemax')], ['slider', 'Chroma and lightness', 'Chroma 0.19, Lightness 62%', '0.4'], 'the area thumb');
      s.equal([await valuetext(s, 'accent-hue-thumb'), await valuetext(s, 'accent-chroma-thumb'), await valuetext(s, 'accent-alpha-thumb')], ['259 degrees', '0.19', '100%'], 'the hue, chroma and alpha sliders');
      const swatch = await s.ax('accent-swatch');
      s.equal(swatch?.name, 'blue', 'the swatch is named by its colour, as upstream\'s describeColor names it');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="accent"]')).getPropertyValue('--color-picker-color')`), 'oklch(0.62 0.19 259)', 'the colour variable');
      s.equal([await s.value('accent-lightness'), await s.value('accent-chroma-input'), await s.value('accent-input'), await s.text('gamut')], ['62', '0.19', 'oklch(0.62 0.19 259)', 'inside'], 'the channel inputs, the text input and the gamut state');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'OklchColorSlider hue ArrowRight steps one degree, and the key commits as it comes up',
    async run(s) {
      await s.tap('page-oklch');
      await s.focus('accent-hue-thumb');
      await press(s, 'ArrowRight');
      s.equal([await s.text('value'), await valuetext(s, 'accent-hue-thumb'), await s.text('committed')], ['oklch(0.62 0.19 260)', '260 degrees', 'oklch(0.62 0.19 260):step-key'], 'the value, the hue and the commit');
    },
  },
  {
    name: 'OklchColorArea End maps the colour into sRGB by lowering its chroma as upstream\'s toGamut does, and the thumb moves to the mapped chroma once the key commits',
    async run(s) {
      await s.tap('page-oklch');
      await s.focus('accent-area-thumb');
      await press(s, 'End');
      s.equal([await s.text('value'), await valuetext(s, 'accent-area-thumb'), await s.text('gamut'), await s.text('committed')], ['oklch(0.6099 0.213 257.72)', 'Chroma 0.213, Lightness 61%', 'inside', 'oklch(0.6099 0.213 257.72):step-key'], 'the mapped value, the fitted thumb, the gamut state and the commit');
    },
  },
  {
    name: 'OklchColorSlider drag past the sRGB edge holds the colour outside the gamut while the pointer is down, writes the mapped value, and fits the colour as the pointer lifts',
    async run(s) {
      await s.tap('page-oklch');
      const box = await s.boxOf('accent-chroma');
      await down(s, [box.x + box.width / 2, box.y + box.height / 2]);
      s.equal([/^oklch\(0\.62 0\.(19\d?|2|20\d) 259\)$/.test(await s.text('value')), await s.text('gamut')], [true, 'inside'], `a press at the middle of the track sets chroma near 0.2: ${await s.text('value')}`);
      await move(s, [box.x + box.width + 40, box.y + box.height / 2]);
      s.equal([await s.text('value'), await valuetext(s, 'accent-chroma-thumb'), await s.text('gamut')], ['oklch(0.6099 0.213 257.72)', '0.4', 'outside'], 'past the end the thumb holds chroma 0.4 outside the gamut and the value is the mapped colour');
      await up(s, [box.x + box.width + 40, box.y + box.height / 2]);
      s.equal([await valuetext(s, 'accent-chroma-thumb'), await s.text('gamut'), await s.text('committed')], ['0.213', 'inside', 'oklch(0.6099 0.213 257.72):drag'], 'as the pointer lifts the colour fits the gamut and the drag commits');
    },
  },
  {
    name: 'OklchColorArea drag to the vivid edge holds the colour outside the gamut while the pointer is down, and fits its chroma as the pointer lifts',
    async run(s) {
      await s.tap('page-oklch-green');
      const box = await s.boxOf('accent-area');
      const y = box.y + box.height * 0.3;
      await down(s, [box.x + box.width / 4, y]);
      for (let k = 1; k <= 3; k += 1) await move(s, [box.x + box.width / 4 + ((box.width * 3) / 4 - 2) * (k / 3), y]);
      s.equal(await s.text('gamut'), 'outside', 'the colour under the pointer is outside sRGB during the drag');
      await up(s, [box.x + box.width - 2, y]);
      s.equal([await s.text('gamut'), Number(await now(s, 'accent-area-thumb')) < 0.3, (await s.text('committed')).endsWith(':drag')], ['inside', true, true], `once the pointer lifts the colour is inside, the thumb's chroma ${await now(s, 'accent-area-thumb')} is below 0.3, and the drag commits`);
    },
  },
  {
    name: 'OklchColorInput reads lab() and the other wide formats on Return and writes the colour in OKLCH',
    async run(s) {
      await s.tap('page-oklch');
      await fill(s, 'accent-input', 'lab(50 40 -20)');
      await press(s, 'Enter');
      s.equal([await s.text('value'), (await s.ax('accent-swatch'))?.name, await s.text('last-action')], ['oklch(0.5854 0.1324 335.46)', 'magenta', 'oklch(0.5854 0.1324 335.46):input-commit'], 'the value, the swatch name and the change');
    },
  },
  {
    name: 'OklchColorChannelInput sets chroma to a thousandth and lightness to a tenth of a percent',
    async run(s) {
      await s.tap('page-oklch');
      await fill(s, 'accent-chroma-input', '0.1');
      await press(s, 'Enter');
      s.equal(await s.text('value'), 'oklch(0.62 0.1 259)', 'chroma 0.1');
      await fill(s, 'accent-lightness', '45.55');
      await press(s, 'Enter');
      s.equal([await s.text('value'), await s.value('accent-lightness'), await s.attribute('accent-lightness', 'step')], ['oklch(0.456 0.1 259)', '45.6', '0.1'], 'lightness 45.55 snaps to 45.6');
    },
  },
  {
    name: 'OklchColorSwatches names swatches with no label by their colour, and a swatch outside sRGB is selected once it is chosen',
    async run(s) {
      await s.tap('page-oklch');
      s.equal(await Promise.all([0, 1, 2].map(async (i) => (await s.ax(`accent-presets-${i}`))?.name)), ['vivid red', 'vivid green', 'Sky'], 'the swatch names');
      s.equal(await s.attribute('accent-presets-1', 'aria-selected'), 'false', 'the vivid green swatch before it is chosen');
      await s.tap('accent-presets-1');
      s.equal([await s.attribute('accent-presets-1', 'aria-selected'), await s.text('value')], ['true', 'oklch(0.7091 0.2103 147.07)'], 'once chosen it is selected and the value is its mapped colour');
    },
  },
  {
    name: 'OklchColorPicker with no gamut writes any colour: the area\'s End reaches chroma 0.4',
    async run(s) {
      await s.tap('page-oklch-free');
      await s.focus('accent-area-thumb');
      await press(s, 'End');
      s.equal([await s.text('value'), await s.text('gamut')], ['oklch(0.7 0.4 150)', 'inside'], 'the value and the gamut state');
    },
  },
  {
    name: 'OklchColorPicker hue slider edits the hue, and at its end the swatch is named pink',
    async run(s) {
      await s.tap('page-oklch-free');
      await s.focus('accent-hue-thumb');
      await press(s, 'ArrowRight');
      s.equal(await s.text('value'), 'oklch(0.7 0.1 151)', 'ArrowRight');
      await press(s, 'End');
      s.equal([await s.text('value'), (await s.ax('accent-swatch'))?.name], ['oklch(0.7 0.1 360)', 'pink'], 'End');
    },
  },
  {
    name: 'OklchColorSlider a drag its caller locks at the first change and unlocks while the pointer is still held stays ended',
    async run(s) {
      await s.tap('page-oklch-pause');
      const box = await s.boxOf('accent-hue');
      const y = box.y + box.height / 2;
      await down(s, [box.x + box.width * 0.2, y]);
      const held = await s.text('value');
      s.equal(await s.text('lock-state'), 'locked', 'the caller locked the picker at the press');
      await s.wait(500);
      s.equal(await s.text('lock-state'), 'free', 'and unlocked it');
      await move(s, [box.x + box.width * 0.8, y]);
      await up(s, [box.x + box.width * 0.8, y]);
      s.equal([await s.text('value'), await s.text('committed')], [held, `${held}:track-press`], 'the value and the one commit');
    },
  },
  {
    name: 'OklchColorSlider a drag whose moves its caller refuses commits with the reason of the last change it kept',
    async run(s) {
      await s.tap('page-oklch-presses');
      const box = await s.boxOf('accent-hue');
      const y = box.y + box.height / 2;
      await down(s, [box.x + box.width * 0.2, y]);
      const held = await s.text('value');
      await move(s, [box.x + box.width * 0.8, y]);
      await up(s, [box.x + box.width * 0.8, y]);
      s.equal([await s.text('value'), await s.text('committed')], [held, `${held}:track-press`], 'the value and the one commit');
    },
  },
  {
    name: 'OklchColorSwatches and OklchColorSlider keys refused and then set to the colour they asked for by the caller itself commit nothing, and Alt with an arrow is left to the browser',
    async run(s) {
      await s.tap('page-oklch-refresh');
      await s.mouseClickOn('accent-presets-2');
      const swatch = (await s.text('last-action')).replace(/:item-press$/, '');
      await s.wait(350);
      await hover(s, 'accent-presets-1');
      s.equal([await s.text('value'), await s.text('committed')], [swatch, ''], 'the swatch');
      await s.focus('accent-hue-thumb');
      await keyOf(s, 'rawKeyDown', 'ArrowRight');
      const asked = (await s.text('last-action')).replace(/:step-key$/, '');
      await s.wait(350);
      await keyOf(s, 'keyUp', 'ArrowRight');
      await s.wait(0);
      s.equal([await s.text('value'), await s.text('committed')], [asked, ''], 'the key');
      await s.focus('accent-presets-0');
      await altArrow(s);
      s.equal(await s.focusedId(), 'accent-presets-0', 'Alt+ArrowRight moved nothing');
    },
  },
  {
    name: 'OklchColorChannelInput focus passing through, or typing the number it shows, changes nothing at a fractional lightness',
    async run(s) {
      await s.tap('page-oklch-fraction');
      await fill(s, 'accent-lightness', '62');
      await press(s, 'Tab');
      await s.focus('accent-lightness');
      await press(s, 'Enter');
      s.equal([await s.text('value'), await s.text('changes'), await s.text('committed')], ['oklch(0.6204 0.19 259)', '0', ''], 'the value, the changes and the commits');
    },
  },
  {
    name: 'OklchColorSwatches renders the 286 colours of the Tailwind v4 palette, grows to them while mounted, and a press on each selects it and gives it the Tab stop, in sRGB and P3',
    async run(s) {
      await s.tap('page-oklch-palette');
      const options = () => s.evaluate(`document.querySelectorAll('[role=option]').length`);
      s.equal(await options(), 22, 'the first 22');
      await s.tap('palette-grow');
      s.equal(await options(), 286, 'all 286 once the list grows');
      for (const gamut of ['srgb', 'p3']) {
        await s.tap(`palette-${gamut}`);
        const bad = [];
        for (let i = 0; i < 286; i += 1) {
          await s.evaluate(`document.querySelector('[data-testid="palette-${i}"]').click()`);
          await s.wait(0);
          const st = await s.evaluate(`(() => { const o = [...document.querySelectorAll('[role=option]')]; return [o.length, o.findIndex((e) => e.getAttribute('aria-selected') === 'true'), o.findIndex((e) => e.getAttribute('tabindex') === '0'), o[${i}].getAttribute('aria-selected')]; })()`);
          if (st[0] !== 286 || st[3] !== 'true' || st[1] !== st[2]) bad.push([i, st]);
        }
        s.equal(bad, [], `${gamut}: swatches whose press left it unselected or the Tab stop elsewhere than the first selected swatch`);
      }
    },
  },
  {
    name: 'ColorSwatches names a swatch with no label by its colour and selects one within 0.002 in Oklab of the picker, as upstream does, and NamedColorSwatch names the picker colour',
    async run(s) {
      await s.tap('page-named');
      s.equal((await s.ax('named-swatch'))?.name, 'blue', 'the named swatch');
      s.equal(await Promise.all([0, 1, 2].map(async (i) => (await s.ax(`named-presets-${i}`))?.name)), ['vivid red', 'green', 'white, 50% opaque'], 'the swatch names');
      s.equal([await s.attribute('named-presets-3', 'aria-selected'), await s.attribute('named-presets-4', 'aria-selected')], ['true', 'false'], 'one 8-bit step of blue from the picker is selected, three are not');
    },
  },
];
