import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const CORPUS = JSON.parse(readFileSync(new URL('./image-cropper-corpus.json', import.meta.url), 'utf8'));
const CODES = { ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'], Escape: [27, 'Escape'], Tab: [9, 'Tab'], '+': [187, 'Equal'], '=': [187, 'Equal'], '-': [189, 'Minus'], _: [189, 'Minus'], r: [82, 'KeyR'], R: [82, 'KeyR'] };
const MODIFIERS = { Shift: ['ShiftLeft', 16, 8], Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Meta: ['MetaLeft', 91, 4] };
const HOLD_MS = 600000;

const chord = async (s, text) => {
  const plus = text.endsWith('++');
  const parts = plus ? [...text.slice(0, -2).split('+'), '+'] : text.length > 1 && text.includes('+') ? text.split('+') : [text];
  const key = parts.pop();
  const held = parts;
  let modifiers = 0;
  for (const name of held) {
    const [code, keyCode, bit] = MODIFIERS[name];
    modifiers |= bit;
    await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: keyCode, modifiers });
  }
  const [keyCode, code] = CODES[key];
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers });
  for (const name of [...held].reverse()) {
    const [heldCode, heldKey, bit] = MODIFIERS[name];
    modifiers &= ~bit;
    await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: heldCode, windowsVirtualKeyCode: heldKey, modifiers });
  }
  await s.wait(32);
};
const keys = async (s, list) => { for (const key of list) await chord(s, key); };
const mouse = (s, type, [x, y], held) => s.carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: 1 });
const down = async (s, at) => { await mouse(s, 'mouseMoved', at, false); await mouse(s, 'mousePressed', at, true); await s.wait(16); };
const moveTo = async (s, [x, y], [tx, ty], steps = 5) => {
  for (let step = 1; step <= steps; step += 1) {
    await mouse(s, 'mouseMoved', [x + ((tx - x) * step) / steps, y + ((ty - y) * step) / steps], true);
    await s.wait(16);
  }
  return [tx, ty];
};
const up = async (s, at) => { await mouse(s, 'mouseReleased', at, false); await s.wait(32); };
const center = async (s, testId) => { const box = await s.boxOf(testId); return [box.x + box.width / 2, box.y + box.height / 2]; };
const valueText = (s, testId = 'photo-selection') => s.attribute(testId, 'aria-valuetext');
const last = (s) => s.text('last-action');
const committed = (s) => s.text('committed');
const counts = (s) => s.text('counts');
const widen = (s) => s.carrierCall('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const open = async (s, page) => {
  await widen(s);
  await s.tap(page);
  await s.until(async () => (await s.text('facts'))?.startsWith('loaded') ?? false, true, 'the image loaded');
  await s.wait(32);
};
const wheel = (s, [x, y], deltaY, modifiers = 0) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers });
const prevented = (s) => s.evaluate(`(() => { window.__prevented = []; window.addEventListener('keydown', (event) => window.__prevented.push(event.key + ':' + event.defaultPrevented)); return true; })()`);
const heardKeys = (s) => s.evaluate('window.__prevented');

const colourAt = async (s, x, y) => {
  const shot = await s.carrierCall('Page.captureScreenshot', { format: 'png', clip: { x: x - 2 + (await s.evaluate('scrollX')), y: y - 2 + (await s.evaluate('scrollY')), width: 4, height: 4, scale: 1 } });
  const bytes = Buffer.from(shot.data, 'base64');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20), channels = bytes[25] === 6 ? 4 : 3;
  const chunks = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at), type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') chunks.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, rows = [];
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)], line = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1)), above = rows[row - 1] ?? Buffer.alloc(stride), out = Buffer.alloc(stride);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= channels ? out[i - channels] : 0, b = above[i], c = i >= channels ? above[i - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
    rows.push(out);
  }
  const middle = rows[Math.floor(height / 2)], at = Math.floor(width / 2) * channels;
  return [middle[at], middle[at + 1], middle[at + 2]];
};
const hue = ([r, g, b]) => (r > 2 * b && g > 2 * b && r > 0.6 * g && g > 0.6 * r ? 'yellow' : r > 1.6 * g && r > 1.6 * b ? 'red' : g > 1.6 * r && g > 1.6 * b ? 'green' : b > 1.6 * r && b > 1.6 * g ? 'blue' : `?${r},${g},${b}`);
const turnedGrid = (rotation, flipX, flipY) => {
  let grid = [['red', 'green'], ['blue', 'yellow']];
  for (let turn = 0; turn < rotation / 90; turn += 1) grid = [[grid[1][0], grid[0][0]], [grid[1][1], grid[0][1]]];
  if (flipX) grid = grid.map((row) => [row[1], row[0]]);
  if (flipY) grid = [grid[1], grid[0]];
  return grid.flat();
};
const shownGrid = async (s) => {
  const box = await s.boxOf('photo-viewport');
  const facts = await s.evaluate(`(() => { const img = document.querySelector('[data-testid="photo-image"]'); const r = img.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
  const [left, top, width, height] = facts;
  const found = [];
  for (const [fx, fy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) found.push(hue(await colourAt(s, Math.max(box.x + 2, Math.min(box.x + box.width - 2, left + width * fx)), Math.max(box.y + 2, Math.min(box.y + box.height - 2, top + height * fy)))));
  return found;
};

const tokens = (text) => String(text).split(/([,|; ])/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (token !== '' && b[i] !== '' && Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const bundle = (s) => s.evaluate(`(async () => { const url = [...document.scripts].map((el) => el.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const corpusChunks = (size) => Array.from({ length: Math.ceil(CORPUS.cases.length / size) }, (_, i) => CORPUS.cases.slice(i * size, i * size + size));

export default [
  {
    name: 'ImageCropper starts its crop once the image loads, four fifths of the largest at the ratio, as one image-load change and commit, with the selection placed on the image',
    async run(s) {
      await open(s, 'page-square');
      s.equal(await s.attribute('photo', 'aria-busy'), 'false', 'aria-busy once loaded');
      s.equal(await valueText(s), '240 by 240 pixels, at 80, 30', 'the selection text');
      s.equal([await last(s), await committed(s), await counts(s)], ['80,30,240,240 r0:image-load', '80,30,240,240 r0:image-load', '1 changes, 1 commits, 0 loads'], 'the change and the commit the load reported');
      const selection = await s.boxOf('photo-selection');
      const viewport = await s.boxOf('photo-viewport');
      s.equal([Math.round(selection.x - viewport.x), Math.round(selection.width)], [80, 240], 'the selection left of the viewport and its width');
      s.equal([await s.attribute('photo-selection', 'role'), await s.attribute('photo-selection', 'tabindex'), await s.attribute('photo-selection', 'aria-valuenow'), await s.attribute('photo-selection', 'aria-valuemax'), await s.attribute('photo-selection', 'aria-valuemin')], ['slider', '0', '80', '160', '0'], 'the selection slider attributes');
    },
  },
  {
    name: 'ImageCropper shows no crop while a new image loads, then starts the new image its own crop, and a given crop is kept with no change',
    async run(s) {
      await s.carrierCall('Network.enable', {});
      await s.carrierCall('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [{ urlPattern: 'http://127.0.0.1:*/*/assets/wide*.svg', latency: HOLD_MS, downloadThroughput: -1, uploadThroughput: -1 }] });
      await open(s, 'page-given');
      s.equal([await last(s), await committed(s), await counts(s), await valueText(s)], ['', '', '0 changes, 0 commits, 1 loads', '100 by 100 pixels, at 100, 50'], 'a given crop loads with no change and no commit, and the load reported once');
      await s.tap('other-image');
      await s.wait(100);
      s.equal([await s.attribute('photo', 'aria-busy'), await s.text('facts'), await s.visible('photo-selection')], ['true', 'loading 0x0 zoom 1', false], 'busy, loading and no selection while the next image is held');
      s.equal(await s.exposed('photo-selection'), false, 'the hidden selection in the accessibility tree');
      await s.carrierCall('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [] });
      await s.until(async () => s.text('facts'), 'loaded 200x100 zoom 1.25', 'the next image loaded at its own size');
      await s.wait(32);
      s.equal([await last(s), await committed(s), await s.attribute('photo', 'aria-busy')], ['20,10,160,80 r0:image-load', '20,10,160,80 r0:image-load', 'false'], 'the new image\'s own crop');
    },
  },
  {
    name: 'ImageCropper a frame starts with the largest crop, and a box never starts below its minimum',
    async run(s) {
      await open(s, 'page-frame');
      s.equal(await last(s), '50,0,300,300 r0:image-load', 'a square frame on a 400 by 300 image');
      await s.tap('home');
      await open(s, 'page-min');
      s.equal(await last(s), '10,8,380,285 r0:image-load', 'a box at least 380 wide');
    },
  },
  {
    name: 'ImageCropper a drag moves the selection over the image and commits once, as the pointer lifts',
    async run(s) {
      await open(s, 'page-given');
      s.equal(await s.attribute('photo-selection', 'aria-valuenow'), '100', 'the selection at first');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 50, from[1] + 30]);
      s.equal([await last(s), await committed(s)], ['150,80,100,100 r0:drag', ''], 'the change and no commit while held');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="photo-grid"]').firstElementChild).width`), '1px', 'the grid lines show during the drag');
      await up(s, to);
      s.equal([await committed(s), await counts(s)], ['150,80,100,100 r0:drag', '5 changes, 1 commits, 1 loads'], 'one commit as the pointer lifts, one change a move');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="photo-grid"]').firstElementChild).width`), '0px', 'the grid lines hide after the drag');
    },
  },
  {
    name: 'ImageCropper a press that moves less than 3 pixels changes nothing, and a drag past the image stops at its edge and continues off the cropper',
    async run(s) {
      await open(s, 'page-given');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      await moveTo(s, from, [from[0] + 2, from[1] - 2], 2);
      await up(s, [from[0] + 2, from[1] - 2]);
      s.equal([await last(s), await committed(s), await counts(s)], ['', '', '0 changes, 0 commits, 1 loads'], 'a press within the threshold');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 600, from[1] + 500], 6);
      await up(s, to);
      s.equal([await committed(s), await valueText(s)], ['300,200,100,100 r0:drag', '100 by 100 pixels, at 300, 200'], 'the crop stops in the bottom right corner, released far off the cropper');
    },
  },
  {
    name: 'ImageCropper a handle resizes from its corner within the image, and Shift on a corner keeps the ratio',
    async run(s) {
      await open(s, 'page-given');
      let from = await center(s, 'photo-handle-se');
      await down(s, from);
      let to = await moveTo(s, from, [from[0] + 40, from[1] + 20]);
      await up(s, to);
      s.equal([await valueText(s), await committed(s)], ['140 by 120 pixels, at 100, 50', '100,50,140,120 r0:drag'], 'the bottom right corner dragged by 40 and 20');
      from = await center(s, 'photo-handle-nw');
      await down(s, from);
      to = await moveTo(s, from, [from[0] - 150, from[1] - 60]);
      await up(s, to);
      s.equal(await valueText(s), '240 by 170 pixels, at 0, 0', 'the top left corner dragged past the image');
      from = await center(s, 'photo-handle-se');
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 8 });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: from[0], y: from[1], button: 'left', buttons: 1, clickCount: 1, modifiers: 8 });
      await s.wait(16);
      for (let step = 1; step <= 4; step += 1) {
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from[0] - 12 * step, y: from[1], button: 'left', buttons: 1, modifiers: 8 });
        await s.wait(16);
      }
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: from[0] - 48, y: from[1], button: 'left', buttons: 0, clickCount: 1, modifiers: 8 });
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
      await s.wait(32);
      s.equal(await valueText(s), '192 by 136 pixels, at 0, 0', 'Shift on the corner keeps 240 by 170');
    },
  },
  {
    name: 'ImageCropper each handle sits on its edge or corner of the selection, and follows it',
    async run(s) {
      await open(s, 'page-given');
      const spots = async () => {
        const box = await s.boxOf('photo-selection');
        const [cx, cy] = await center(s, 'photo-handle-se');
        const [ex, ey] = await center(s, 'photo-handle-e');
        return [Math.round(cx - (box.x + box.width)), Math.round(cy - (box.y + box.height)), Math.round(ex - (box.x + box.width)), Math.round(ey - (box.y + box.height / 2))];
      };
      s.equal(await spots(), [0, 0, 0, 0], 'the handles at first');
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      await s.focus('photo-handle-e');
      await chord(s, 'ArrowRight');
      s.equal(await spots(), [0, 0, 0, 0], 'the handles after a move and a resize');
      s.equal(await valueText(s), '101 by 100 pixels, at 101, 50', 'the crop after both');
    },
  },
  {
    name: 'ImageCropper at a ratio, an edge handle keeps it about the middle',
    async run(s) {
      await open(s, 'page-square-given');
      const from = await center(s, 'photo-handle-e');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 50, from[1]]);
      await up(s, to);
      s.equal(await valueText(s), '150 by 150 pixels, at 100, 25', 'the right edge dragged by 50 at a square ratio');
    },
  },
  {
    name: 'ImageCropper Escape during a drag puts the selection back wherever focus is, commits nothing, and the rest of the drag moves nothing',
    async run(s) {
      await open(s, 'page-given');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      let to = await moveTo(s, from, [from[0] + 50, from[1] + 30]);
      await s.evaluate(`document.querySelector('[data-testid="after"]').focus()`);
      await chord(s, 'Escape');
      s.equal([await valueText(s), await last(s)], ['100 by 100 pixels, at 100, 50', '100,50,100,100 r0:drag'], 'the crop after Escape, reported as the drag');
      to = await moveTo(s, to, [to[0] + 40, to[1]]);
      await up(s, to);
      s.equal([await valueText(s), await committed(s), await s.focusedId()], ['100 by 100 pixels, at 100, 50', '', 'after'], 'no move and no commit after Escape, and focus where it was');
      const again = await center(s, 'photo-selection');
      await down(s, again);
      to = await moveTo(s, again, [again[0] - 30, again[1]]);
      await up(s, to);
      s.equal(await committed(s), '70,50,100,100 r0:drag', 'the next drag moves and commits');
    },
  },
  {
    name: 'ImageCropper a drag or a pan stops where it is once the caller disables the cropper, with one commit',
    async run(s) {
      for (const page of ['page-given', 'page-frame-given']) {
        if (page !== 'page-given') await s.tap('home');
        await open(s, page);
        const from = await center(s, page === 'page-given' ? 'photo-selection' : 'photo-viewport');
        await down(s, from);
        let to = await moveTo(s, from, [from[0] + 20, from[1]], 4);
        const held = await valueText(s);
        s.equal(held === '100 by 100 pixels, at 100, 100' || held === '100 by 100 pixels, at 100, 50', false, `${page}: the crop moved`);
        await s.evaluate(`document.querySelector('[data-testid="toggle-disabled"]').click()`);
        await s.wait(48);
        s.equal(await s.text('counts').then((t) => t.split(', ')[1]), '1 commits', `${page}: one commit once disabled`);
        to = await moveTo(s, to, [to[0] + 50, to[1]], 4);
        await up(s, to);
        s.equal([await valueText(s), await s.text('counts').then((t) => t.split(', ')[1])], [held, '1 commits'], `${page}: the crop stays and nothing more commits`);
      }
    },
  },
  {
    name: 'ImageCropper arrows move the selection, ten times as far with Shift, and each press commits',
    async run(s) {
      await open(s, 'page-given');
      await s.focus('before');
      await chord(s, 'Tab');
      s.equal(await s.focusedId(), 'photo-selection', 'Tab from Before');
      await keys(s, ['ArrowRight', 'Shift+ArrowDown']);
      s.equal([await valueText(s), await committed(s), await counts(s)], ['100 by 100 pixels, at 101, 60', '101,60,100,100 r0:step-key', '2 changes, 2 commits, 1 loads'], 'after ArrowRight and Shift+ArrowDown');
      for (let k = 0; k < 11; k += 1) await chord(s, 'Shift+ArrowLeft');
      s.equal([await valueText(s), await counts(s)], ['100 by 100 pixels, at 0, 60', '13 changes, 13 commits, 1 loads'], 'eleven Shift+ArrowLeft reach the left edge, each a change and a commit');
      await keys(s, ['Shift+ArrowLeft', 'ArrowLeft']);
      s.equal([await valueText(s), await counts(s)], ['100 by 100 pixels, at 0, 60', '13 changes, 13 commits, 1 loads'], 'moves past the left edge change nothing and commit nothing');
    },
  },
  {
    name: 'ImageCropper leaves Alt, Control and Meta with an arrow to the page, and keys it does not use',
    async run(s) {
      await open(s, 'page-given');
      await prevented(s);
      await s.focus('photo-selection');
      await keys(s, ['Alt+ArrowRight', 'Control+ArrowRight', 'Meta+ArrowRight']);
      await chord(s, 'Tab');
      s.equal([await valueText(s), await counts(s)], ['100 by 100 pixels, at 100, 50', '0 changes, 0 commits, 1 loads'], 'no change');
      s.equal((await heardKeys(s)).filter((k) => !/^(Alt|Control|Meta)/.test(k)), ['ArrowRight:false', 'ArrowRight:false', 'ArrowRight:false', 'Tab:false'], 'the modified arrows and Tab not prevented');
    },
  },
  {
    name: 'ImageCropper arrows on a handle move its edges, an edge handle only along its axis, and the next Tab after the selection reaches the first handle',
    async run(s) {
      await open(s, 'page-given');
      await s.focus('photo-selection');
      await chord(s, 'Tab');
      s.equal(await s.focusedId(), 'photo-handle-nw', 'Tab from the selection');
      await s.focus('photo-handle-e');
      await keys(s, ['Shift+ArrowRight', 'ArrowDown']);
      s.equal([await valueText(s), await committed(s)], ['110 by 100 pixels, at 100, 50', '100,50,110,100 r0:step-key'], 'the right edge after Shift+ArrowRight and ArrowDown');
      s.equal([await s.attribute('photo-handle-e', 'aria-valuenow'), await s.attribute('photo-handle-e', 'aria-valuemin'), await s.attribute('photo-handle-e', 'aria-valuemax'), await s.attribute('photo-handle-e', 'aria-orientation'), await s.attribute('photo-handle-e', 'aria-label')], ['110', '40', '400', 'horizontal', 'Right edge'], 'the right edge handle\'s values');
    },
  },
  {
    name: 'ImageCropper plus and minus zoom about the middle, R turns the image clockwise and Shift with R back',
    async run(s) {
      await open(s, 'page-square');
      await s.focus('photo-selection');
      await chord(s, 'Shift++');
      s.equal([await valueText(s), await s.attribute('photo-zoom', 'aria-valuetext'), await committed(s)], ['192 by 192 pixels, at 104, 54', '156%', '104,54,192,192 r0:zoom-key'], 'after plus');
      await chord(s, '-');
      s.equal(await valueText(s), '240 by 240 pixels, at 80, 30', 'after minus');
      await chord(s, 'r');
      s.equal([await last(s), await committed(s)], ['30,80,240,240 r90:rotate-key', '30,80,240,240 r90:rotate-key'], 'after R');
      await chord(s, 'Shift+R');
      s.equal(await last(s), '80,30,240,240 r0:rotate-key', 'after Shift with R');
      await chord(s, '-');
      s.equal([await valueText(s), await counts(s)], ['300 by 300 pixels, at 50, 0', '6 changes, 6 commits, 0 loads'], 'minus to the widest crop');
      await chord(s, '-');
      s.equal(await counts(s), '6 changes, 6 commits, 0 loads', 'minus at the widest crop changes nothing');
    },
  },
  {
    name: 'ImageCropper zoom shrinks the crop about its middle, from 1 to maxZoom, and reads it back',
    async run(s) {
      await open(s, 'page-zoom-3');
      s.equal(await s.text('facts'), 'loaded 400x300 zoom 1.25', 'the zoom at first');
      await s.tap('zoom-2');
      s.equal(await valueText(s), '150 by 150 pixels, at 125, 75', 'zoom to 2');
      await s.tap('zoom-8');
      s.equal(await valueText(s), '100 by 100 pixels, at 150, 100', 'zoom past 3 stops at 3');
      await s.focus('photo-selection');
      await chord(s, '-');
      s.equal(await s.text('facts'), 'loaded 400x300 zoom 2.4', 'minus from 3');
      await s.tap('zoom-half');
      s.equal(await s.text('facts'), 'loaded 400x300 zoom 1', 'zoom below 1 stops at 1');
    },
  },
  {
    name: 'ImageCropper a quarter turn turns the crop with the image and swaps the flips, and at a fixed ratio keeps its zoom and shape',
    async run(s) {
      await open(s, 'page-wide-given');
      await s.tap('photo-rotate');
      s.equal(await committed(s), '250,0,50,100 r90:rotate-press', 'a turn of 0,0,100,50');
      await s.focus('photo-selection');
      await chord(s, 'Shift+R');
      s.equal(await last(s), '0,0,100,50 r0:rotate-key', 'and back');
      await s.tap('photo-flip');
      s.equal(await committed(s), '300,0,100,50 r0 fx:flip-press', 'mirrored left to right');
      await s.tap('photo-rotate');
      s.equal(await committed(s), '250,300,50,100 r90 fy:rotate-press', 'the turn makes the left-to-right mirror a top-to-bottom one');
      await s.focus('photo-selection');
      await chord(s, 'Shift+R');
      s.equal(await last(s), '300,0,100,50 r0 fx:rotate-key', 'and the turn back makes it left to right again');
      await s.tap('home');
      await open(s, 'page-four-three');
      await s.tap('zoom-2');
      await s.tap('photo-rotate');
      const [x, y, w, h, r] = (await last(s)).split(/[, :]/);
      s.equal([r, Math.abs(Number(w) / Number(h) - 4 / 3) < 0.05, Number(x) + Number(w) <= 300], ['r90', true, true], 'the turned crop keeps 4:3 inside the turned image');
      s.equal(Math.abs(Number((await s.text('facts')).split(' zoom ')[1]) - 2) < 0.05, true, 'the zoom stays 2');
      await s.tap('home');
      await open(s, 'page-four-three-min');
      for (let k = 0; k < 8; k += 1) { await s.focus('photo-selection'); await chord(s, 'Shift++'); }
      await s.tap('photo-rotate');
      s.equal((await last(s)).split(' ')[0].split(',').slice(2).join(','), '100,75', 'a turn at the minimum keeps 100 by 75');
    },
  },
  {
    name: 'ImageCropper rotate turns the image a quarter clockwise and flip mirrors it, and the image shows each turn and mirror',
    async run(s) {
      await open(s, 'page-wide-given');
      s.equal(await shownGrid(s), turnedGrid(0, false, false), 'the image at first');
      await s.tap('photo-rotate');
      s.equal(await committed(s), '250,0,50,100 r90:rotate-press', 'the commit of Rotate');
      s.equal(await shownGrid(s), turnedGrid(90, false, false), 'the image turned');
      await s.tap('photo-flip');
      s.equal(await committed(s), '0,0,50,100 r90 fx:flip-press', 'the commit of Flip');
      s.equal(await shownGrid(s), turnedGrid(90, true, false), 'the image turned and mirrored');
      s.equal(await s.evaluate(`(() => { const cs = getComputedStyle(document.querySelector('[data-testid="photo-image"]')); return [cs.rotate, cs.scale]; })()`), ['90deg', '1 -1'], 'the image rotation and scale');
      for (const [press, rotation, flipX, flipY] of [['photo-flip-vertical', 90, true, true], ['photo-rotate', 180, true, true], ['photo-flip', 180, false, true], ['photo-rotate', 270, true, false], ['photo-flip-vertical', 270, true, true], ['photo-flip', 270, false, true], ['photo-rotate', 0, true, false], ['photo-flip', 0, false, false]]) {
        await s.tap(press);
        const shown = (await committed(s)).match(/ (r\d+)/)[1];
        s.equal(shown, `r${rotation}`, `the rotation after ${press}`);
        s.equal(await shownGrid(s), turnedGrid(rotation, flipX, flipY), `the image at ${rotation} with flips ${flipX} ${flipY}`);
      }
    },
  },
  {
    name: 'ImageCropper the zoom input zooms the crop and commits as it changes',
    async run(s) {
      await open(s, 'page-square');
      s.equal([await s.attribute('photo-zoom', 'type'), await s.attribute('photo-zoom', 'min'), await s.attribute('photo-zoom', 'max'), await s.attribute('photo-zoom', 'step'), await s.attribute('photo-zoom', 'aria-label')], ['range', '1', '10', 'any', 'Zoom'], 'the zoom input');
      await s.evaluate(`((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-testid="photo-zoom"]'))`);
      await s.wait(32);
      s.equal([await valueText(s), await last(s), await committed(s), await s.value('photo-zoom'), await s.attribute('photo-zoom', 'aria-valuetext')], ['150 by 150 pixels, at 125, 75', '125,75,150,150 r0:zoom-input', '125,75,150,150 r0:zoom-input', '2', '200%'], 'zoomed to 2 by the input');
      await s.focus('photo-zoom');
      await chord(s, 'ArrowRight');
      s.equal((await committed(s)).endsWith(':zoom-input'), true, 'an arrow on the input commits');
    },
  },
  {
    name: 'ImageCropper a crop the caller sets moves the cropper without a change, and a refused change keeps the crop, commits nothing and blocks no later change',
    async run(s) {
      await open(s, 'page-box');
      await s.tap('use-corner');
      s.equal([await valueText(s), await counts(s)], ['100 by 100 pixels, at 0, 0', '1 changes, 1 commits, 0 loads'], 'the caller\'s corner crop, with no report');
      await s.tap('home');
      await open(s, 'page-refuse');
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      s.equal([await valueText(s), await s.text('asked'), await committed(s)], ['100 by 100 pixels, at 100, 50', '101,50,100,100 r0:step-key', ''], 'a refused arrow: asked, not kept, not committed');
      await s.tap('use-corner');
      await s.wait(32);
      s.equal([await valueText(s), await committed(s)], ['100 by 100 pixels, at 0, 0', ''], 'the caller\'s own write commits nothing held');
      await s.tap('photo-rotate');
      s.equal([await committed(s), await s.text('asked')], ['', '200,0,100,100 r90:rotate-press'], 'a refused press');
      await s.tap('accept');
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      s.equal([await valueText(s), await committed(s)], ['100 by 100 pixels, at 1, 0', '1,0,100,100 r0:step-key'], 'a change kept after the refusals');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 30, from[1]]);
      await up(s, to);
      s.equal(await committed(s), '31,0,100,100 r0:drag', 'a kept drag commits');
    },
  },
  {
    name: 'ImageCropper a refused drag commits nothing, and a refused drag that the caller kept in part commits the part it kept',
    async run(s) {
      await open(s, 'page-refuse');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      let to = await moveTo(s, from, [from[0] + 30, from[1]]);
      await up(s, to);
      s.equal([await valueText(s), await committed(s), (await s.text('asked')).endsWith(':drag')], ['100 by 100 pixels, at 100, 50', '', true], 'a refused drag');
      await down(s, from);
      to = await moveTo(s, from, [from[0] + 20, from[1]], 2);
      await s.evaluate(`document.querySelector('[data-testid="accept"]').click()`);
      to = await moveTo(s, to, [to[0] + 10, to[1]], 1);
      await up(s, to);
      s.equal([await valueText(s), await committed(s)], ['100 by 100 pixels, at 130, 50', '130,50,100,100 r0:drag'], 'the drag commits what the caller kept');
    },
  },
  {
    name: 'ImageCropper disabled, nothing takes focus or changes, and its buttons and zoom are disabled',
    async run(s) {
      await open(s, 'page-disabled');
      s.equal([await s.evaluate(`document.querySelector('[data-testid="photo-rotate"]').disabled`), await s.evaluate(`document.querySelector('[data-testid="photo-flip"]').disabled`), await s.evaluate(`document.querySelector('[data-testid="photo-zoom"]').disabled`), await s.attribute('photo-selection', 'aria-disabled'), await s.attribute('photo-selection', 'tabindex')], [true, true, true, 'true', '-1'], 'the disabled parts');
      await s.focus('before');
      await chord(s, 'Tab');
      s.equal(await s.focusedId(), 'after', 'Tab from Before reaches After');
      await s.focus('photo-selection');
      await keys(s, ['ArrowRight', 'r', 'Shift++']);
      const from = await center(s, 'photo-selection');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 30, from[1]]);
      await up(s, to);
      s.equal([await valueText(s), await counts(s)], ['320 by 240 pixels, at 40, 30', '1 changes, 1 commits, 0 loads'], 'nothing changed but the load');
    },
  },
  {
    name: 'ImageCropper frame keeps the selection still while a drag pans the image under it, and commits as the pointer lifts',
    async run(s) {
      await open(s, 'page-frame');
      s.equal([await s.attribute('photo-selection', 'aria-valuenow'), await s.exposed('photo-handle-e')], ['50', false], 'the frame and no handles');
      const before = await s.boxOf('photo-selection');
      const from = await center(s, 'photo-viewport');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 40, from[1]]);
      s.equal([await last(s), await committed(s)], ['10,0,300,300 r0:drag', '50,0,300,300 r0:image-load'], 'the pan while held');
      await up(s, to);
      s.equal([await committed(s), await s.boxOf('photo-selection')], ['10,0,300,300 r0:drag', before], 'the commit, and the selection in place');
      const at = await center(s, 'photo-viewport');
      await down(s, at);
      const off = await moveTo(s, at, [at[0] + 900, at[1] + 400], 4);
      await up(s, off);
      s.equal(await committed(s), '0,0,300,300 r0:drag', 'a pan carried off the cropper stops at the image\'s edge');
    },
  },
  {
    name: 'ImageCropper Escape during a pan puts the image back',
    async run(s) {
      await open(s, 'page-frame');
      const from = await center(s, 'photo-viewport');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] + 40, from[1]]);
      await chord(s, 'Escape');
      await up(s, to);
      s.equal([await s.attribute('photo-selection', 'aria-valuenow'), await committed(s)], ['50', '50,0,300,300 r0:image-load'], 'the frame after Escape');
    },
  },
  {
    name: 'ImageCropper the wheel zooms a frame at the pointer and commits once, 300 ms after the last wheel, and a Control-held wheel, as a trackpad pinch, zooms the same way',
    async run(s) {
      await open(s, 'page-frame');
      const box = await s.boxOf('photo-viewport');
      await mouse(s, 'mouseMoved', [box.x + 50, box.y + 150], false);
      await wheel(s, [box.x + 50, box.y + 150], -50);
      await s.wait(16);
      s.equal(/^50,\d+,\d+,\d+ r0:wheel$/.test(await last(s)), true, `the wheel zoomed at the pointer: ${await last(s)}`);
      s.equal(await valueText(s) === '300 by 300 pixels, at 50, 0', false, 'the crop changed');
      await s.wait(200);
      await wheel(s, [box.x + 50, box.y + 150], -50);
      await s.wait(250);
      s.equal(await committed(s), '50,0,300,300 r0:image-load', 'no commit 250 ms after the second wheel');
      await s.wait(80);
      s.equal([/:wheel$/.test(await committed(s)), (await counts(s)).split(', ')[1]], [true, '2 commits'], 'one commit after the pause');
      const before = await last(s);
      await wheel(s, [box.x + 200, box.y + 150], 30, 2);
      await s.wait(16);
      s.equal([await last(s) !== before, (await last(s)).endsWith(':wheel'), await s.evaluate('visualViewport.scale')], [true, true, 1], 'a Control-held wheel zoomed the crop and not the page');
    },
  },
  {
    name: 'ImageCropper has no accessibility findings with the crop and its handles shown, and its parts carry their IDs and names',
    async run(s) {
      await open(s, 'page-given');
      s.equal(await s.findings(), [], 'accessibility findings');
      const named = (await s.elements()).filter((e) => e.via === 'self' && /^photo/.test(e.testId ?? '')).map((e) => [e.role, e.name, e.testId]);
      s.equal(named, [['group', 'Photo', 'photo'], ['generic', '', 'photo-viewport'], ['image', 'Four colored squares', 'photo-image'], ['slider', 'Crop', 'photo-selection'], ['generic', '', 'photo-parts'], ['slider', 'Top left corner', 'photo-handle-nw'], ['slider', 'Top right corner', 'photo-handle-ne'], ['slider', 'Bottom right corner', 'photo-handle-se'], ['slider', 'Bottom left corner', 'photo-handle-sw'], ['slider', 'Right edge', 'photo-handle-e'], ['slider', 'Zoom', 'photo-zoom'], ['button', 'Rotate', 'photo-rotate'], ['button', 'Flip', 'photo-flip'], ['button', 'Flip vertically', 'photo-flip-vertical']], 'the exposed parts in order');
      const ids = await s.evaluate(`[...document.querySelectorAll('[id^="photo"]')].map((el) => el.id)`);
      s.equal(ids, ['photo', 'photo-viewport', 'photo-selection', 'photo-handle-nw', 'photo-handle-ne', 'photo-handle-se', 'photo-handle-sw', 'photo-handle-e', 'photo-zoom', 'photo-rotate', 'photo-flip', 'photo-flip-vertical'], 'the IDs, each once');
      s.equal([await s.attribute('photo-selection', 'aria-roledescription'), await s.attribute('photo-handle-nw', 'aria-roledescription')], ['crop area', 'resize handle'], 'the role descriptions');
    },
  },
  {
    name: 'ImageCropper has no layout findings at the largest text size, on the cropper page and the examples page',
    async run(s) {
      await open(s, 'page-given');
      await s.carrierCall('Emulation.clearDeviceMetricsOverride', {});
      await s.wait(32);
      s.equal(await s.largestText('the image cropper page'), [], 'largest text size findings on the cropper page');
      await s.tap('home');
      await s.tap('page-examples');
      await s.wait(200);
      s.equal(await s.largestText('the image cropper examples'), [], 'largest text size findings on the examples page');
    },
  },
  {
    name: 'ImageCropper examples: a box at a chosen ratio shows its crop, flips both ways, and a frame zoomed to 2 shows the avatar it makes',
    async run(s) {
      await s.tap('page-examples');
      await s.until(async () => s.attribute('basic-selection', 'aria-valuetext'), '512 by 336 pixels, at 64, 42', 'the basic example once loaded');
      await s.focus('aspect-ratio');
      await chord(s, 'ArrowDown');
      s.equal(await s.attribute('basic-selection', 'aria-valuetext'), '336 by 336 pixels, at 152, 42', 'the square crop');
      await s.tap('basic-crop');
      s.equal([await s.visible('basic-result'), (await s.elements()).some((e) => e.role === 'image' && e.name === 'Your crop')], [true, true], 'the crop shown');
      const result = await s.boxOf('basic-result');
      s.equal([Math.round(result.width), Math.round(result.height)], [128, 128], 'the square crop at 128 px');
      await s.tap('ratio-square');
      s.equal(await s.attribute('pressed-selection', 'aria-valuetext'), '336 by 336 pixels, at 152, 42', 'the aspect ratio example at Square');
      await s.tap('pressed-flip-vertical');
      s.equal(await s.attribute('pressed-selection', 'aria-valuetext'), '336 by 336 pixels, at 152, 42', 'the square crop mirrored top to bottom about the middle');
      await s.until(async () => s.attribute('avatar-selection', 'aria-valuetext'), '420 by 420 pixels, at 110, 0', 'the avatar frame once loaded');
      await s.evaluate(`((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-testid="avatar-zoom"]'))`);
      await s.wait(32);
      s.equal(await s.attribute('avatar-selection', 'aria-valuetext'), '210 by 210 pixels, at 215, 105', 'the avatar zoomed to 2');
      await s.tap('avatar-save');
      s.equal([(await s.elements()).some((e) => e.role === 'image' && e.name === 'Your new avatar'), await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="avatar-result"]')).borderRadius`), await s.text('avatar-edit')], [true, '50%', '0 none 215 105 210 210'], 'the avatar shown round, and the edit for transformImage');
    },
  },
  {
    name: 'ImageCropper and its parts build and run around a caller whose actions are named text, key, value, next, item, index, e, id, query, sizes, top and left',
    async run(s) {
      await s.tap('page-names');
      await s.until(async () => s.attribute('named-selection', 'aria-valuetext'), '320 by 240 pixels, at 40, 30', 'the named cropper loaded');
      await s.focus('named-selection');
      await chord(s, 'ArrowRight');
      s.equal(await s.text('heard'), 'key step-key', 'onCommit after a key');
      await s.focus('named-handle-se');
      await chord(s, 'ArrowLeft');
      s.equal([await s.text('heard'), await s.attribute('named-handle-se', 'aria-label')], ['key step-key', 'Resize from the corner'], 'the handle commit and its caller\'s label');
      await s.tap('named-rotate');
      s.equal(await s.text('heard'), 'sizes rotate-press', 'the rotate commit');
      await s.tap('named-flip');
      s.equal(await s.text('heard'), 'left flip-press', 'the flip commit');
      await s.focus('named-frame-selection');
      await chord(s, 'ArrowRight');
      s.equal(await s.text('heard'), 'item step-key', 'the frame commit');
    },
  },
  {
    name: 'ImageCropper works under a for over data, each cropper with its own crop',
    async run(s) {
      await s.tap('page-list');
      await s.until(async () => [await s.attribute('list-0-selection', 'aria-valuetext'), await s.attribute('list-1-selection', 'aria-valuetext'), await s.attribute('list-2-selection', 'aria-valuetext')], ['320 by 240 pixels, at 40, 30', '240 by 240 pixels, at 80, 30', '512 by 336 pixels, at 64, 42'], 'the three croppers loaded');
      await s.focus('list-1-selection');
      await chord(s, 'ArrowRight');
      s.equal([await s.attribute('list-1-selection', 'aria-valuetext'), await s.attribute('list-0-selection', 'aria-valuetext'), await s.text('list-heard')], ['240 by 240 pixels, at 82, 30', '320 by 240 pixels, at 40, 30', '1:82,30,240,240 r0:step-key committed'], 'the second cropper moved alone, by two image pixels, one screen pixel at half scale');
    },
  },
  {
    name: 'ImageCropper geometry, the caller\'s operations, the zoom input\'s step and cropImageEdit follow upstream\'s, and the keys, the wheel and the slider values the croppers show follow upstream\'s primitive, over every case in the recorded corpus',
    async run(s) {
      await widen(s);
      await s.tap('page-corpus');
      const wrong = [];
      for (const chunk of corpusChunks(100)) {
        await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="image-cropper-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
        await s.wait(64);
        const rows = chunk.map(([inputs]) => inputs.split(';'));
        const prevented = await s.evaluate(`((rows) => rows.map((c, i) => {
          if (c[0] === 'key') {
            const el = document.querySelector('[data-testid="cc-' + i + '-' + (c[20] === 'move' ? 'selection' : 'handle-' + c[20]) + '"]');
            if (!el) return 'missing';
            el.focus();
            return !el.dispatchEvent(new KeyboardEvent('keydown', { key: c[19], shiftKey: c[21] === '1', altKey: c[22] === 'alt', ctrlKey: c[22] === 'ctrl', metaKey: c[22] === 'meta', bubbles: true, cancelable: true }));
          }
          if (c[0] === 'wheel') {
            const el = document.querySelector('[data-testid="cc-' + i + '-viewport"]');
            if (!el) return 'missing';
            const r = el.getBoundingClientRect(), pad = Number(c[17]);
            return !el.dispatchEvent(new WheelEvent('wheel', { deltaY: Number(c[19]), deltaMode: Number(c[20]), clientX: r.left + Number(c[21]) + pad, clientY: r.top + Number(c[22]) + pad, bubbles: true, cancelable: true }));
          }
          if (c[0] === 'text') {
            const at = (suffix, name) => document.querySelector('[data-testid="cc-' + i + '-' + suffix + '"]')?.getAttribute(name) ?? 'missing';
            return [at('selection', 'aria-valuenow'), at('selection', 'aria-valuemax'), at('selection', 'aria-valuetext'), at('handle-' + c[19], 'aria-valuenow'), at('handle-' + c[19], 'aria-valuemin'), at('handle-' + c[19], 'aria-valuemax'), at('handle-' + c[19], 'aria-valuetext')].join('|');
          }
          return null;
        }))(${JSON.stringify(rows)})`);
        await s.wait(48);
        const shown = await s.evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        const found = rows.map((c, i) => (c[0] === 'key' || c[0] === 'wheel' ? `${prevented[i] === true ? 1 : prevented[i] === false ? 0 : prevented[i]}|${shown[i]}` : c[0] === 'text' ? prevented[i] : shown[i]));
        chunk.forEach(([inputs, expected], i) => { if (!agrees(found[i], expected)) wrong.push(`${inputs} => ${found[i]}, upstream ${expected}`); });
      }
      s.equal(wrong.slice(0, 12), [], `${wrong.length} of ${CORPUS.cases.length} corpus answers differ`);
    },
  },
  {
    name: 'ImageCropper app bundle holds the frame cropper\'s wheel, the zoom input, rotate and flip buttons, the grid and the preview, which the image-cropper-alone check finds absent from a plain cropper',
    async run(s) {
      const text = await bundle(s);
      s.equal([text.length > 200000, ...['wheel', 'zoom-input', 'rotate-press', 'flip-press', '33.333,66.667', '-picture'].map((pattern) => text.replaceAll('data-exact-picture', '').split(pattern).length - 1 > 0)], [true, true, true, true, true, true, true], 'the bundle was read, and each pattern is in it');
    },
  },
  {
    name: 'WebKit: ImageCropper drags its selection and a handle, steps on an arrow key and turns the image on Rotate',
    engine: 'webkit',
    async run({ pageAt, key, equal }) {
      const page = await pageAt('page-given');
      const text = () => page.locator('[data-testid="photo-selection"]').getAttribute('aria-valuetext');
      for (let wait = 0; wait < 50 && (await text()) !== '100 by 100 pixels, at 100, 50'; wait += 1) await page.waitForTimeout(100);
      equal(await text(), '100 by 100 pixels, at 100, 50', 'the given crop once loaded');
      const drag = async (testId, dx, dy) => {
        const box = await page.locator(`[data-testid="${testId}"]`).boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 5 });
        await page.mouse.up();
        await page.waitForTimeout(150);
      };
      await drag('photo-selection', 50, 30);
      equal([await text(), await page.locator('[data-testid="committed"]').textContent()], ['100 by 100 pixels, at 150, 80', '150,80,100,100 r0:drag'], 'the selection dragged by 50 and 30');
      await drag('photo-handle-se', 40, 20);
      equal(await text(), '140 by 120 pixels, at 150, 80', 'the bottom right corner dragged by 40 and 20');
      await page.locator('[data-testid="photo-selection"]').focus();
      await key(page, 'ArrowRight');
      equal([await text(), await page.locator('[data-testid="committed"]').textContent()], ['140 by 120 pixels, at 151, 80', '151,80,140,120 r0:step-key'], 'ArrowRight and its commit');
      await page.locator('[data-testid="photo-rotate"]').click();
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid="committed"]').textContent(), await page.locator('[data-testid="photo-image"]').evaluate((el) => getComputedStyle(el).rotate)], ['100,151,120,140 r90:rotate-press', '90deg'], 'Rotate and the image turned');
    },
  },
  {
    name: 'ImageCropper zoom input shows the zoom its crop has after every input: back where the crop is after a refused input, with no commit, and at the furthest zoom the minimums allow past it',
    async run(s) {
      const input = (v, change) => s.evaluate(`((el) => { el.value = '${v}'; el.dispatchEvent(new Event('input', { bubbles: true })); ${change ? "el.dispatchEvent(new Event('change', { bubbles: true }));" : ''} })(document.querySelector('[data-testid="photo-zoom"]'))`);
      await open(s, 'page-refuse');
      await input(2, false);
      await s.wait(48);
      const during = await s.value('photo-zoom');
      await s.evaluate(`document.querySelector('[data-testid="photo-zoom"]').dispatchEvent(new Event('change', { bubbles: true }))`);
      await s.wait(48);
      s.equal([during, await s.value('photo-zoom'), await s.attribute('photo-zoom', 'aria-valuetext'), (await s.text('asked')).endsWith(':zoom-input'), await counts(s)], ['3', '3', '300%', true, '1 changes, 0 commits, 1 loads'], 'a refused input on a crop at zoom 3: the range at the crop\'s own zoom, the change asked and nothing committed');
      await s.tap('home');
      await open(s, 'page-min');
      await input(5, true);
      await s.wait(48);
      s.equal([Math.abs(Number(await s.value('photo-zoom')) - 400 / 380) < 1e-12, await s.attribute('photo-zoom', 'aria-valuetext'), await last(s)], [true, '105%', '10,8,380,285 r0:image-load'], 'an input past the zoom a 380 px minimum allows: the range at the crop\'s zoom and no change');
      await s.tap('home');
      await open(s, 'page-square');
      await input(2.5, true);
      await s.wait(48);
      s.equal([await s.value('photo-zoom'), await committed(s)], ['2.5', '140,90,120,120 r0:zoom-input'], 'an accepted input');
    },
  },
  {
    name: 'ImageCropper parts removed and shown again commit nothing for a change their caller refuses, and commit one it keeps',
    async run(s) {
      await open(s, 'page-box');
      await s.tap('photo-rotate');
      s.equal(await counts(s), '2 changes, 2 commits, 0 loads', 'the load and an accepted turn');
      await s.tap('put-back');
      s.equal(await valueText(s), '320 by 240 pixels, at 40, 30', 'the caller put back the first crop, keeping the turn\'s request');
      await s.tap('remount');
      await s.tap('show-parts');
      await s.wait(100);
      await s.tap('refuse');
      await s.tap('photo-rotate');
      await s.tap('photo-flip');
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      await s.evaluate(`((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-testid="photo-zoom"]'))`);
      await s.wait(48);
      s.equal(await counts(s), '6 changes, 2 commits, 0 loads', 'refused turn, flip, arrow and zoom asked after the parts came back, and none committed');
      await s.tap('accept');
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      s.equal([await counts(s), await committed(s)], ['7 changes, 3 commits, 0 loads', '41,30,320,240 r0:step-key'], 'a kept arrow commits');
    },
  },
  {
    name: 'ImageCropper inside an ancestor scaled to half reads its image at its own size, on the first load and after a change to an image of the same size and of another',
    async run(s) {
      await open(s, 'page-scaled');
      s.equal([await s.text('facts'), await last(s)], ['loaded 400x300 zoom 1.25', '40,30,320,240 r0:image-load'], 'the first image');
      await s.tap('same-size');
      await s.until(async () => (await last(s)), '40,30,320,240 r0:image-load', 'the same-size image');
      await s.wait(100);
      s.equal([await s.text('facts'), await counts(s)], ['loaded 400x300 zoom 1.25', '2 changes, 2 commits, 0 loads'], 'the same-size image measured and given its own crop');
      await s.tap('other-image');
      await s.until(async () => s.text('facts'), 'loaded 200x100 zoom 1.25', 'the other image');
    },
  },
  {
    name: 'ImageCropper leaves nothing disabled after a drag, so later presses reach the cropper\'s content',
    async run(s) {
      await open(s, 'page-given');
      const wrapper = `document.querySelector('[data-testid="photo-viewport"]').parentElement`;
      const before = await s.evaluate(`${wrapper}.hasAttribute('disabled')`);
      const from = await center(s, 'photo-selection');
      await down(s, from);
      const to = await moveTo(s, from, [from[0] - 20, from[1]], 4);
      const during = await s.evaluate(`${wrapper}.hasAttribute('disabled')`);
      await up(s, to);
      await s.wait(48);
      s.equal([before, during, await s.evaluate(`${wrapper}.hasAttribute('disabled')`), await committed(s)], [false, true, false, '80,50,100,100 r0:drag'], 'the wrapper before, during and after the drag');
    },
  },
  {
    name: 'ImageCropper an arrow key during a drag commits once, as the key, and the drag that goes on commits nothing more',
    async run(s) {
      await open(s, 'page-given');
      const from = await center(s, 'photo-selection');
      await down(s, from);
      let to = await moveTo(s, from, [from[0] + 20, from[1]], 4);
      await chord(s, 'ArrowDown');
      s.equal([await committed(s), await counts(s)], ['120,51,100,100 r0:step-key', '5 changes, 1 commits, 1 loads'], 'the key during the drag');
      to = await moveTo(s, to, [to[0] + 10, to[1]], 2);
      await up(s, to);
      s.equal([await committed(s), (await counts(s)).split(', ')[1], await valueText(s)], ['120,51,100,100 r0:step-key', '1 commits', '100 by 100 pixels, at 130, 50'], 'the drag went on from where it began and committed nothing');
    },
  },
  {
    name: 'FrameImageCropper works under a for over data, its wheel commits timed by one FrameImageCropperClock outside it',
    async run(s) {
      await widen(s);
      await s.tap('page-list');
      await s.until(async () => [await s.attribute('frames-0-selection', 'aria-valuetext'), await s.attribute('frames-1-selection', 'aria-valuetext')], ['300 by 300 pixels, at 50, 0', '420 by 420 pixels, at 110, 0'], 'the two frames loaded');
      const box = await s.boxOf('frames-1-viewport');
      await wheel(s, [box.x + 100, box.y + 100], -40);
      await s.wait(16);
      const changed = await s.text('frames-heard');
      s.equal(/^1:\d+,\d+,\d+,\d+ r0:wheel$/.test(changed), true, `the second frame zoomed: ${changed}`);
      await s.wait(250);
      s.equal(await s.text('frames-heard'), changed, 'no commit 250 ms after the wheel');
      await s.wait(100);
      s.equal([await s.text('frames-heard'), await s.attribute('frames-0-selection', 'aria-valuetext')], [`${changed} committed 1 wheel`, '300 by 300 pixels, at 50, 0'], 'the clock committed the second frame alone');
      await s.wait(200);
      s.equal(await s.text('frames-heard'), `${changed} committed 1 wheel`, 'and only once');
    },
  },
  {
    name: 'FrameImageCropperClock commits a wheel once by its request, not by the cropper\'s place, so a list item removed before it repeats nothing',
    async run(s) {
      await widen(s);
      await s.tap('page-list');
      await s.until(() => s.attribute('frames-1-selection', 'aria-valuetext'), '420 by 420 pixels, at 110, 0', 'the second frame loaded');
      const box = await s.boxOf('frames-1-viewport');
      await wheel(s, [box.x + 100, box.y + 100], -40);
      await s.wait(350);
      const once = await s.text('frames-heard');
      s.equal(once.endsWith(' committed 1 wheel'), true, `the wheel committed: ${once}`);
      await s.tap('remove-first');
      await s.wait(400);
      s.equal(await s.text('frames-heard'), once, 'nothing more after the first frame left the list');
    },
  },
  {
    name: 'FrameImageCropperClock commits each wheel gesture after its own pause, a second one that zooms back out included',
    async run(s) {
      await widen(s);
      await s.tap('page-list');
      await s.until(() => s.attribute('frames-1-selection', 'aria-valuetext'), '420 by 420 pixels, at 110, 0', 'the second frame loaded');
      const box = await s.boxOf('frames-1-viewport');
      const heard = [];
      for (const delta of [-40, 50]) {
        await wheel(s, [box.x + 100, box.y + 100], delta);
        await s.wait(500);
        heard.push(await s.text('frames-heard'));
      }
      s.equal([heard[0].endsWith(' committed 1 wheel'), heard[1].endsWith(' committed 1 wheel'), heard[0] !== heard[1]], [true, true, true], `each gesture committed: ${JSON.stringify(heard)}`);
    },
  },
  {
    name: 'ImageCropper parts commit the crop the caller accepted when the caller replaces it before the commit comes, for Rotate and for a frame\'s wheel',
    async run(s) {
      await open(s, 'page-box');
      await s.evaluate(`(() => { const el = document.querySelector('[data-testid="last-action"]'); const watch = new MutationObserver(() => { if (!el.textContent.includes('rotate-press')) return; watch.disconnect(); document.querySelector('[data-testid="use-corner"]').click(); }); watch.observe(el, { subtree: true, characterData: true, childList: true }); document.querySelector('[data-testid="photo-rotate"]').click(); })()`);
      await s.wait(150);
      s.equal([await committed(s), await valueText(s), await counts(s)], ['30,40,240,320 r90:rotate-press', '100 by 100 pixels, at 0, 0', '2 changes, 2 commits, 0 loads'], 'the turn the caller accepted commits after the caller set its own crop');
      await s.tap('home');
      await open(s, 'page-frame-given');
      const box = await s.boxOf('photo-viewport');
      await wheel(s, [box.x + 100, box.y + 100], -35);
      await s.wait(80);
      const accepted = (await last(s)).replace(':wheel', '');
      await s.tap('use-corner');
      await s.wait(350);
      s.equal([await committed(s), accepted !== '0,0,100,100 r0'], [`${accepted}:wheel`, true], 'the wheel the caller accepted commits after the caller set its own crop');
    },
  },
  {
    name: 'ImageCropper asks with a request of its own for every change, also for two changes refused on either side of a remount',
    async run(s) {
      await open(s, 'page-refuse');
      await s.focus('photo-selection');
      await chord(s, 'ArrowLeft');
      const first = await s.text('asked-token');
      await s.tap('remount');
      await s.tap('show-parts');
      await s.wait(100);
      await s.focus('photo-selection');
      await chord(s, 'ArrowRight');
      const second = await s.text('asked-token');
      s.equal([first !== '', second !== '', first !== second, await counts(s)], [true, true, true, '2 changes, 0 commits, 1 loads'], `the requests ${first} and ${second}`);
    },
  },
  {
    name: 'ImageCropper uses touch-action auto when disabled and none when interactive',
    async run(s) {
      await open(s, 'page-disabled');
      const disabledTouch = await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="photo-selection"]')).touchAction`);
      await s.tap('home');
      await open(s, 'page-box');
      const activeTouch = await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="photo-selection"]')).touchAction`);
      s.equal([disabledTouch, activeTouch], ['auto', 'none'], 'touch-action on selection when disabled vs interactive');
    },
  },
];
