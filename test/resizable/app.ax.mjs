import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./resizable-corpus.json', import.meta.url), 'utf8'));
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, Enter: 13, Escape: 27, Tab: 9 };
const MODIFIERS = { Shift: ['ShiftLeft', 16, 8], Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Meta: ['MetaLeft', 91, 4] };
const SPACE = 798;
const SIDEBAR = 'editor-handle-0';
const PREVIEW = 'editor-handle-1';
const TERMINAL = 'main-area-handle-0';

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
const keys = async (s, testId, list) => { await s.focus(testId); for (const key of list) await chord(s, key); };
const now = (s, testId) => s.attribute(testId, 'aria-valuenow');
const width = async (s, testId) => (await s.boxOf(testId)).width;
const height = async (s, testId) => (await s.boxOf(testId)).height;
const near = (s, actual, expected, what, tolerance = 1) => s.equal(Math.abs(actual - expected) <= tolerance, true, `${what}: ${actual}, expected ${expected} within ${tolerance}`);
const center = async (s, testId) => { const box = await s.boxOf(testId); return [box.x + box.width / 2, box.y + box.height / 2]; };
const mouse = (s, type, [x, y], held, button = 'left') => s.carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : button, buttons: held ? { left: 1, right: 2, middle: 4 }[button] : 0, clickCount: 1 });
const down = async (s, at, button = 'left') => { await mouse(s, 'mouseMoved', at, false); await mouse(s, 'mousePressed', at, true, button); await s.wait(16); };
const moveTo = async (s, [x, y], [tx, ty], steps = 8, button = 'left') => {
  for (let step = 1; step <= steps; step += 1) {
    await mouse(s, 'mouseMoved', [x + ((tx - x) * step) / steps, y + ((ty - y) * step) / steps], true, button);
    await s.wait(16);
  }
  return [tx, ty];
};
const up = async (s, at, button = 'left') => { await mouse(s, 'mouseReleased', at, false, button); await s.wait(16); };
const drag = async (s, from, [dx, dy], { steps = 8, button = 'left' } = {}) => { await down(s, from, button); const to = await moveTo(s, from, [from[0] + dx, from[1] + dy], steps, button); await up(s, to, button); };
const last = (s) => s.text('last-action');
const tokens = (text) => String(text).split(/([,/:#| ])/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (token !== '' && b[i] !== '' && Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && Math.abs(Number(token) - Number(b[i])) <= 1e-7));
};
const corpusChunks = (size) => Array.from({ length: Math.ceil(CORPUS.cases.length / size) }, (_, i) => CORPUS.cases.slice(i * size, i * size + size));
const committed = (s) => s.text('committed');

export default [
  {
    name: 'Resizable starts at each panel default size, and panels without one share the rest',
    async run(s) {
      await s.tap('page-resizable');
      s.equal([await now(s, SIDEBAR), await now(s, PREVIEW), await now(s, TERMINAL)], ['25', '50', '70'], 'aria-valuenow of Resize sidebar, Resize preview and Resize terminal');
      near(s, await width(s, 'sidebar'), SPACE / 4, 'the sidebar width');
      near(s, await width(s, 'main'), SPACE / 2, 'the main panel width');
      s.equal(await last(s), '', 'no change reported at the start');
    },
  },
  {
    name: 'Resizable ArrowRight grows the panel before the handle by one step and reports it, and ArrowLeft shrinks it',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal([await now(s, SIDEBAR), await last(s)], ['26', 'editor:26,49,25:step-key'], 'the value and the last change after ArrowRight');
      await keys(s, SIDEBAR, ['ArrowLeft', 'ArrowLeft']);
      s.equal(await now(s, SIDEBAR), '24', 'the value after two ArrowLeft');
    },
  },
  {
    name: 'Resizable Shift with an arrow key moves by the large step, and arrows across the axis or with Alt, Control or Meta do nothing',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, SIDEBAR, ['ArrowUp', 'ArrowDown', 'Alt+ArrowRight', 'Control+ArrowRight', 'Meta+ArrowRight']);
      s.equal([await now(s, SIDEBAR), await last(s)], ['25', ''], 'the value after arrows across the axis and with Alt, Control or Meta');
      await keys(s, SIDEBAR, ['Shift+ArrowRight']);
      s.equal(await now(s, SIDEBAR), '35', 'the value after Shift+ArrowRight');
    },
  },
  {
    name: 'Resizable ArrowDown and ArrowUp move a vertical group handle',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, TERMINAL, ['ArrowDown']);
      s.equal(await now(s, TERMINAL), '71', 'Resize terminal after ArrowDown');
      await keys(s, TERMINAL, ['ArrowUp', 'ArrowUp', 'ArrowLeft']);
      s.equal(await now(s, TERMINAL), '69', 'Resize terminal after two ArrowUp and an ArrowLeft');
    },
  },
  {
    name: 'Resizable Home collapses a collapsible panel and End grows it to its maximum, and Home stops at the minimum of a panel that cannot collapse',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, SIDEBAR, ['Home']);
      s.equal(await now(s, SIDEBAR), '0', 'Resize sidebar after Home');
      await keys(s, SIDEBAR, ['End']);
      s.equal(await now(s, SIDEBAR), '40', 'Resize sidebar after End');
      await keys(s, PREVIEW, ['Home']);
      s.equal(await now(s, PREVIEW), '30', 'Resize preview after Home');
    },
  },
  {
    name: 'Resizable Enter collapses the panel before the handle and restores its size, reporting the collapse reason',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, SIDEBAR, ['Shift+ArrowRight', 'Enter']);
      s.equal([await now(s, SIDEBAR), await last(s)], ['0', 'editor:0,75,25:collapse'], 'the value and the last change after Enter');
      s.equal((await committed(s)).split(' ').slice(-1)[0], 'editor:0,75,25:collapse', 'the last completed change');
      await keys(s, SIDEBAR, ['Enter']);
      s.equal(await now(s, SIDEBAR), '35', 'the value after a second Enter');
    },
  },
  {
    name: 'Resizable Enter collapses the panel after the handle when only that one can collapse, and restores it',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, TERMINAL, ['Enter']);
      s.equal(await now(s, TERMINAL), '100', 'Resize terminal after Enter');
      await keys(s, TERMINAL, ['Enter']);
      s.equal(await now(s, TERMINAL), '70', 'Resize terminal after a second Enter');
    },
  },
  {
    name: 'Resizable one step past a collapsible panel minimum collapses it, and one step out opens it at its minimum',
    async run(s) {
      await s.tap('page-resizable-15-60-25');
      await keys(s, SIDEBAR, ['ArrowLeft']);
      s.equal(await now(s, SIDEBAR), '0', 'Resize sidebar after ArrowLeft at its minimum');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal(await now(s, SIDEBAR), '15', 'Resize sidebar after ArrowRight');
    },
  },
  {
    name: 'Resizable panel at its minimum passes the rest on to the next one, and End stops where the panels bounds meet',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, PREVIEW, ['Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft']);
      s.equal([await now(s, PREVIEW), await now(s, SIDEBAR)], ['30', '15'], 'Resize preview and Resize sidebar after three Shift+ArrowLeft');
      await keys(s, PREVIEW, ['End']);
      near(s, await width(s, 'preview'), 120, 'the preview width after End, its 120 px minimum');
    },
  },
  {
    name: 'Resizable keys pressed without waiting all land, and a held key completes once as it comes up',
    async run(s) {
      await s.tap('page-resizable');
      await s.focus(SIDEBAR);
      await chord(s, 'ArrowRight', { repeat: 2, up: false });
      s.equal(await committed(s), '', 'nothing completed while the key is down');
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await s.wait(0);
      s.equal(await committed(s), 'editor:27,48,25:step-key', 'the completed change after the key comes up');
      for (let k = 0; k < 3; k += 1) await chord(s, 'ArrowRight');
      s.equal(await now(s, SIDEBAR), '30', 'Resize sidebar after three more presses');
    },
  },
  {
    name: 'Resizable step and large step set how far keys move',
    async run(s) {
      await s.tap('page-resizable-steps');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal(await now(s, SIDEBAR), '30', 'after ArrowRight by 5');
      await keys(s, SIDEBAR, ['Shift+ArrowLeft']);
      s.equal(await now(s, SIDEBAR), '18', 'after Shift+ArrowLeft by 12');
    },
  },
  {
    name: 'Resizable caller that refuses a change keeps the layout, and nothing completes',
    async run(s) {
      await s.tap('page-resizable-cancel');
      await keys(s, SIDEBAR, ['ArrowRight', 'Enter']);
      s.equal([await now(s, SIDEBAR), await committed(s)], ['25', ''], 'the value and the completed changes');
      near(s, await width(s, 'sidebar'), SPACE / 4, 'the sidebar width');
    },
  },
  {
    name: 'Resizable caller that ignores changes is asked once for each, its handle keeps the value, and nothing completes',
    async run(s) {
      await s.tap('page-resizable-ignore');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal([await last(s), await now(s, SIDEBAR), await committed(s)], ['editor:26,49,25:step-key', '25', ''], 'the last change asked for, the value and the completed changes');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal([await last(s), await now(s, SIDEBAR)], ['editor:26,49,25:step-key', '25'], 'a second ArrowRight asks for the same step again');
      await drag(s, await center(s, SIDEBAR), [80, 0]);
      s.equal([await last(s), await now(s, SIDEBAR), await committed(s)], ['editor:35,40,25:drag', '25', ''], 'the last change a drag asked for, the value and the completed changes');
      await keys(s, PREVIEW, ['ArrowRight']);
      s.equal([await last(s), await now(s, PREVIEW), await committed(s)], ['editor:25,51,24:step-key', '50', ''], 'the change ArrowRight on Resize preview asked for, its value and the completed changes after the key comes up');
    },
  },
  {
    name: 'Resizable disabled handle stops a move from the next one, so the panels past it keep their sizes',
    async run(s) {
      await s.tap('page-resizable-locked');
      s.equal([await s.attribute(PREVIEW, 'aria-valuemin'), await s.attribute(SIDEBAR, 'aria-disabled'), await s.attribute(SIDEBAR, 'tabindex')], ['30', 'true', '-1'], 'Resize preview minimum and the disabled Resize sidebar');
      await keys(s, PREVIEW, ['Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft']);
      s.equal([await now(s, PREVIEW), await now(s, SIDEBAR)], ['30', '25'], 'the values after four Shift+ArrowLeft');
      const before = await width(s, 'sidebar');
      await drag(s, await center(s, PREVIEW), [-Math.round(SPACE / 2), 0]);
      s.equal([await now(s, PREVIEW), await now(s, SIDEBAR)], ['30', '25'], 'the values after a drag past the disabled handle');
      await drag(s, await center(s, SIDEBAR), [60, 0]);
      near(s, await width(s, 'sidebar'), before, 'the sidebar width after a drag on the disabled handle');
    },
  },
  {
    name: 'Resizable orientation that is neither horizontal nor vertical lays the group out horizontally',
    async run(s) {
      await s.tap('page-resizable-typo');
      s.equal([await s.attribute(SIDEBAR, 'aria-orientation'), (await s.boxOf('main')).x > (await s.boxOf('sidebar')).x], ['vertical', true], 'Resize sidebar orientation and the main panel right of the sidebar');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal(await now(s, SIDEBAR), '26', 'Resize sidebar after ArrowRight');
    },
  },
  {
    name: 'Resizable starting layout sets where the panels start',
    async run(s) {
      await s.tap('page-resizable-20-50-30');
      s.equal([await now(s, SIDEBAR), await now(s, PREVIEW)], ['20', '50'], 'the values');
    },
  },
  {
    name: 'Resizable disabled group handles leave the tab order and ignore keys and drags',
    async run(s) {
      await s.tap('page-resizable-disabled');
      s.equal([await s.attribute(SIDEBAR, 'tabindex'), await s.attribute(SIDEBAR, 'aria-disabled')], ['-1', 'true'], 'Resize sidebar tabindex and aria-disabled');
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'sidebar-action', 'focus after Tab from Before');
      await drag(s, await center(s, SIDEBAR), [80, 0]);
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal([await now(s, SIDEBAR), await last(s)], ['25', ''], 'the value and the last change');
    },
  },
  {
    name: 'Resizable dragging a handle moves it with the pointer, reports each move with the drag reason and completes once',
    async run(s) {
      await s.tap('page-resizable');
      const before = await width(s, 'sidebar');
      await drag(s, await center(s, SIDEBAR), [60, 0]);
      near(s, await width(s, 'sidebar'), before + 60, 'the sidebar width');
      near(s, await width(s, 'main'), SPACE / 2 - 60, 'the main panel width');
      s.equal((await committed(s)).split(' ').length, 1, 'one completed change');
    },
  },
  {
    name: 'Resizable drag of a tenth of the space reports 35, 40 and 25 as its last move and its completion',
    async run(s) {
      await s.tap('page-resizable');
      await drag(s, await center(s, SIDEBAR), [Math.round(SPACE / 10), 0]);
      s.equal([await last(s), await committed(s)], ['editor:35,40,25:drag', 'editor:35,40,25:drag'], 'the last change and the completed changes');
    },
  },
  {
    name: 'Resizable dragging a vertical group handle moves it up and down',
    async run(s) {
      await s.tap('page-resizable');
      const before = await height(s, 'code');
      await drag(s, await center(s, TERMINAL), [0, -40]);
      near(s, await height(s, 'code'), before - 40, 'the code panel height');
    },
  },
  {
    name: 'Resizable dragging past half a collapsible panel minimum collapses it, and back opens it at its minimum',
    async run(s) {
      await s.tap('page-resizable');
      const start = await center(s, SIDEBAR);
      const step = SPACE / 100;
      await down(s, start);
      let at = await moveTo(s, start, [start[0] - 9 * step, start[1]], 4);
      s.equal(await now(s, SIDEBAR), '16', 'at 16 percent');
      at = await moveTo(s, at, [start[0] - 19 * step, start[1]], 4);
      s.equal(await now(s, SIDEBAR), '0', 'past half the way to collapsed');
      at = await moveTo(s, at, [start[0] - 15 * step, start[1]], 4);
      s.equal(await now(s, SIDEBAR), '15', 'back past half the way');
      await up(s, at);
      s.equal(await committed(s), 'editor:15,60,25:drag', 'the completed change');
    },
  },
  {
    name: 'Resizable drag stops at the panels bounds',
    async run(s) {
      await s.tap('page-resizable');
      await drag(s, await center(s, SIDEBAR), [300, 0]);
      s.equal(await now(s, SIDEBAR), '40', 'Resize sidebar after a drag of 300 px');
    },
  },
  {
    name: 'Resizable Escape on the focused handle during a drag puts the panels back, and the release completes nothing',
    async run(s) {
      await s.tap('page-resizable');
      await s.focus(SIDEBAR);
      const start = await center(s, SIDEBAR);
      await down(s, start);
      const at = await moveTo(s, start, [start[0] + 60, start[1]], 4);
      s.equal((await now(s, SIDEBAR)) !== '25', true, 'the drag moved the handle');
      await chord(s, 'Escape');
      s.equal(await now(s, SIDEBAR), '25', 'Resize sidebar after Escape');
      const end = await moveTo(s, at, [start[0] + 120, start[1]], 4);
      await up(s, end);
      s.equal([await now(s, SIDEBAR), await committed(s)], ['25', ''], 'the value and the completed changes after the release');
    },
  },
  {
    name: 'Resizable double-click on a handle collapses its panel and completes the collapse once the pointer moves on, and another restores it',
    async run(s) {
      await s.tap('page-resizable');
      await s.doubleClick(SIDEBAR);
      s.equal(await now(s, SIDEBAR), '0', 'Resize sidebar after a double-click');
      await s.hover('before');
      s.equal(await committed(s), 'editor:0,75,25:collapse', 'the completed changes once the pointer has left the handle');
      await s.doubleClick(SIDEBAR);
      s.equal(await now(s, SIDEBAR), '25', 'Resize sidebar after a second double-click');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal(await committed(s), 'editor:0,75,25:collapse editor:25,50,25:collapse editor:26,49,25:step-key', 'the completed changes after the second double-click and a key');
    },
  },
  {
    name: 'Resizable double-click that the caller refuses completes nothing, even once the pointer moves on',
    async run(s) {
      await s.tap('page-resizable-cancel');
      await s.doubleClick(SIDEBAR);
      await s.hover('before');
      s.equal([await now(s, SIDEBAR), await last(s), await committed(s)], ['25', 'editor:0,75,25:collapse', ''], 'the value, the change asked for and the completed changes after a refused double-click');
    },
  },
  {
    name: 'Resizable held Enter that collapses and restores a panel completes each, as the repeat and the key coming up follow them',
    async run(s) {
      await s.tap('page-resizable');
      await s.focus(SIDEBAR);
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 0 });
      await s.wait(0);
      const first = [await now(s, SIDEBAR), await committed(s)];
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 0, autoRepeat: true });
      await s.wait(0);
      const repeat = [await now(s, SIDEBAR), await committed(s)];
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 0 });
      await s.wait(0);
      s.equal([first, repeat, await committed(s)], [['0', ''], ['25', 'editor:0,75,25:collapse'], 'editor:0,75,25:collapse editor:25,50,25:collapse'], 'the value and completions after the first Enter, after its repeat, and after the key comes up');
    },
  },
  ...[false, true].flatMap((accepted) => ['double-click', 'Enter'].map((gesture) => ({
    name: `Resizable ${gesture} collapse that the caller ${accepted ? 'keeps' : 'refuses'}, followed by a resize of its own before the handle settles, completes ${accepted ? 'the collapse it asked for' : 'nothing'}`,
    async run(s) {
      await s.tap(accepted ? 'page-resizable' : 'page-resizable-ignore');
      if (gesture === 'Enter') { await s.focus(SIDEBAR); await chord(s, 'Enter', { up: false }); } else await s.doubleClick(SIDEBAR);
      s.equal([await last(s), await now(s, SIDEBAR)], ['editor:0,75,25:collapse', accepted ? '0' : '25'], 'the collapse asked for and the value');
      await s.evaluate(`document.querySelector('[data-testid="resize-preview-small"]').click()`);
      await s.wait(32);
      s.equal(await now(s, PREVIEW) === (accepted ? '83' : '58'), true, 'the main panel after the resize of its own');
      if (gesture === 'Enter') await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      else await s.hover('before');
      await s.wait(32);
      s.equal((await committed(s)).split(' ').filter((entry) => entry.endsWith(':collapse')), accepted ? ['editor:0,75,25:collapse'] : [], 'the collapses completed after the resize');
    },
  }))),
  {
    name: 'Resizable Escape during a mouse drag puts the panels back while focus stays outside the handle, and the release completes nothing',
    async run(s) {
      await s.tap('page-resizable');
      await s.focus('before');
      const start = await center(s, SIDEBAR);
      await down(s, start);
      const at = await moveTo(s, start, [start[0] + 60, start[1]], 4);
      const moved = await now(s, SIDEBAR);
      const focused = await s.focusedId();
      await chord(s, 'Escape');
      const restored = await now(s, SIDEBAR);
      await up(s, at);
      s.equal([moved !== '25', focused, restored, await now(s, SIDEBAR), await committed(s)], [true, 'before', '25', '25', ''], 'the drag moved the handle with focus on Before, Escape put it back, and the release completed nothing');
    },
  },
  {
    name: 'Resizable press just beside the thin handle drags it, and a press farther away does not',
    async run(s) {
      await s.tap('page-resizable');
      const box = await s.boxOf(SIDEBAR);
      await drag(s, [box.x + box.width + 3, box.y + 100], [40, 0]);
      near(s, await width(s, 'sidebar'), SPACE / 4 + 40, 'the sidebar width after a drag from 3 px beside the handle');
      const moved = await s.boxOf(SIDEBAR);
      await drag(s, [moved.x + moved.width + 12, moved.y + 100], [40, 0]);
      near(s, await width(s, 'sidebar'), SPACE / 4 + 40, 'the sidebar width after a drag from 12 px beside the handle');
    },
  },
  {
    name: 'Resizable only the main button drags',
    async run(s) {
      await s.tap('page-resizable');
      for (const button of ['right', 'middle']) await drag(s, await center(s, SIDEBAR), [40, 0], { steps: 4, button });
      s.equal(await now(s, SIDEBAR), '25', 'Resize sidebar after right and middle button drags');
    },
  },
  {
    name: 'Resizable focus stays where it was during a drag',
    async run(s) {
      await s.tap('page-resizable');
      await s.focus('before');
      await drag(s, await center(s, SIDEBAR), [40, 0]);
      s.equal([await now(s, SIDEBAR), await s.focusedId()], ['30', 'before'], 'the value and the focus after the drag');
    },
  },
  {
    name: 'Resizable handle cursor shows the axis, and at a limit the only way the handle can go',
    async run(s) {
      await s.tap('page-resizable');
      const cursor = (testId) => s.evaluate(`getComputedStyle(document.querySelector('[data-testid="${testId}"]')).cursor`);
      s.equal([await cursor(SIDEBAR), await cursor(TERMINAL)], ['ew-resize', 'ns-resize'], 'the cursors at rest');
      await keys(s, SIDEBAR, ['End']);
      s.equal(await cursor(SIDEBAR), 'w-resize', 'the cursor at the maximum');
      await keys(s, SIDEBAR, ['Home']);
      s.equal(await cursor(SIDEBAR), 'e-resize', 'the cursor collapsed');
    },
  },
  {
    name: 'Resizable caller collapses and expands a panel and resizes one to a size in pixels, with the imperative reason',
    async run(s) {
      await s.tap('page-resizable');
      await s.tap('collapse-sidebar');
      s.equal([await now(s, SIDEBAR), await last(s)], ['0', 'editor:0,75,25:imperative'], 'the value and the last change after Collapse sidebar');
      await s.tap('expand-sidebar');
      s.equal(await now(s, SIDEBAR), '25', 'the value after Expand sidebar');
      await s.tap('resize-preview');
      near(s, await width(s, 'preview'), 200, 'the preview width after Resize preview');
    },
  },
  {
    name: 'Resizable panel with a minimum in pixels keeps it as the group shrinks, reporting the resize reason, and panels keep their share as it grows',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, PREVIEW, ['End']);
      near(s, await width(s, 'preview'), 120, 'the preview width after End');
      await s.tap('editor-600');
      await s.wait(32);
      near(s, await width(s, 'preview'), 120, 'the preview width at 600 px');
      s.equal((await last(s)).endsWith(':resize'), true, `the last change, ${await last(s)}`);
      await s.tap('editor-1000');
      await s.wait(32);
      near(s, await width(s, 'preview'), (998 * 120) / 598, 'the preview width at 1000 px, keeping its share');
    },
  },
  {
    name: 'Resizable caller that raises a panel minimum past its size through resizablePanels grows it, the others giving way',
    async run(s) {
      await s.tap('page-resizable');
      await s.tap('raise-sidebar-minimum');
      s.equal([await now(s, SIDEBAR), await last(s)], ['30', 'editor:30,45,25:panels'], 'the value and the last change after the sidebar minimum rose to 30');
    },
  },
  {
    name: 'Resizable panels keep their share as the group grows',
    async run(s) {
      await s.tap('page-resizable');
      await s.tap('editor-1000');
      await s.wait(32);
      near(s, await width(s, 'sidebar'), (1000 - 2) / 4, 'the sidebar width at 1000 px');
    },
  },
  {
    name: 'Resizable handle is a separator that runs across its group and controls the panel before it, its value that panel size',
    async run(s) {
      await s.tap('page-resizable');
      s.equal([await s.attribute(SIDEBAR, 'aria-orientation'), await s.attribute(TERMINAL, 'aria-orientation')], ['vertical', 'horizontal'], 'aria-orientation of Resize sidebar and Resize terminal');
      s.equal([await s.attribute(SIDEBAR, 'aria-controls'), await s.attribute(SIDEBAR, 'aria-valuemin'), await s.attribute(SIDEBAR, 'aria-valuemax'), await s.attribute(PREVIEW, 'aria-valuemin')], ['sidebar', '0', '40', '30'], 'aria-controls, aria-valuemin and aria-valuemax');
      s.equal(await s.one('separator', 'Resize sidebar', { exact: true }), SIDEBAR, 'the separator named Resize sidebar');
      s.equal([await s.attribute(PREVIEW, 'aria-disabled'), await s.attribute(PREVIEW, 'tabindex'), await s.attribute('sidebar', 'inert')], ['false', '0', null], 'an enabled handle says aria-disabled false and is a Tab stop, and an open panel is not inert');
      s.equal(await s.one('group', 'Sidebar', { exact: true }), 'sidebar', 'the group named Sidebar');
      const tree = (await s.elements()).filter((element) => ['group', 'separator', 'button'].includes(element.role) && element.via === 'self' && /^(sidebar|main|code|terminal|preview|editor-handle|main-area-handle|sidebar-action)/.test(element.testId ?? '')).map((element) => `${element.role} ${element.name}`);
      s.equal(tree, ['group Sidebar', 'button Sidebar action', 'separator Resize sidebar', 'group Main', 'group Code', 'separator Resize terminal', 'group Terminal', 'separator Resize preview', 'group Preview'], 'the groups, separators and the button in the accessibility tree, in order');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'Resizable collapsed panel content leaves the tab order',
    async run(s) {
      await s.tap('page-resizable');
      await keys(s, SIDEBAR, ['Enter']);
      s.equal(await now(s, SIDEBAR), '0', 'collapsed');
      await s.focus('before');
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await s.attribute('sidebar', 'inert')], [SIDEBAR, ''], 'focus after Tab from Before, and the sidebar inert');
      s.equal(await s.findings(), [], 'accessibility findings with the panel collapsed');
    },
  },
  {
    name: 'Resizable right to left by its direction prop, on a page that runs left to right, puts the first panel on the right, ArrowLeft grows it and a drag to the left grows it',
    async run(s) {
      await s.tap('page-resizable-rtl');
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="editor-frame"]')).direction`), 'ltr', 'the page around the group');
      s.equal((await s.boxOf('sidebar')).x > (await s.boxOf('main')).x, true, 'the sidebar right of the main panel');
      await keys(s, SIDEBAR, ['ArrowLeft']);
      s.equal(await now(s, SIDEBAR), '26', 'after ArrowLeft');
      await keys(s, SIDEBAR, ['ArrowRight', 'ArrowRight']);
      s.equal(await now(s, SIDEBAR), '24', 'after two ArrowRight');
      const before = await width(s, 'sidebar');
      await drag(s, await center(s, SIDEBAR), [-60, 0]);
      near(s, await width(s, 'sidebar'), before + 60, 'the sidebar width after a drag to the left');
    },
  },
  {
    name: 'Resizable left to right by its direction prop keeps the first panel on the left, ArrowRight growing it and a drag to the right growing it, after the page around it turns right to left',
    async run(s) {
      await s.tap('page-resizable');
      await s.evaluate(`document.querySelector('[data-testid="turn-page-rtl"]').click()`);
      await s.wait(32);
      s.equal(await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="editor-frame"]')).direction`), 'rtl', 'the page around the group');
      s.equal((await s.boxOf('sidebar')).x < (await s.boxOf('main')).x, true, 'the sidebar left of the main panel');
      await keys(s, SIDEBAR, ['ArrowRight']);
      s.equal(await now(s, SIDEBAR), '26', 'after ArrowRight');
      const before = await width(s, 'sidebar');
      await s.evaluate(`document.querySelector('[data-testid="${SIDEBAR}"]').scrollIntoView({ block: 'center', inline: 'center' })`);
      await drag(s, await center(s, SIDEBAR), [60, 0]);
      near(s, await width(s, 'sidebar'), before + 60, 'the sidebar width after a drag to the right');
    },
  },
  {
    name: 'Resizable vertical and disabled group has no accessibility findings',
    async run(s) {
      await s.tap('page-resizable-vertical-disabled');
      s.equal(/^\d+$/.test(await now(s, SIDEBAR)), true, 'Resize sidebar has a value');
      s.equal(await s.findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'Resizable sizes, bounds, fitted, starting and carried layouts, moves, resizes toward a size, handle bounds, toggle targets, key steps and sequences of keys, double-clicks, drags, measurements and caller changes follow upstream over every case in the recorded corpus',
    async run(s) {
      await s.tap('page-resizable-corpus');
      const answers = [];
      for (const chunk of corpusChunks(100)) {
        await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="resizable-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, -1).join(';')).join('\n'))})`);
        await s.wait(0);
        const found = await s.evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        answers.push(...found);
      }
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => !agrees(answer, row.at(-1))).map(([row, answer]) => `${row.slice(0, -1).join(';')} gave ${answer}, expected ${row.at(-1)}`);
      s.equal(mismatches.slice(0, 8), [], `cases that differ from upstream, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Resizable layer above a handle keeps its presses',
    async run(s) {
      await s.tap('page-resizable');
      const at = await center(s, SIDEBAR);
      await s.evaluate(`(() => { const layer = document.createElement('div'); layer.style.cssText = 'position:fixed;inset:0;z-index:10;background:rgb(0 0 0 / 0.1)'; document.body.append(layer); })()`);
      await drag(s, at, [40, 0]);
      s.equal(await now(s, SIDEBAR), '25', 'Resize sidebar after a drag on the layer');
    },
  },
  {
    name: 'Resizable press beside a handle drags the handle and does not click what is under it, which a press farther in still clicks',
    async run(s) {
      await s.tap('page-resizable');
      await s.evaluate(`(() => { const main = document.querySelector('[data-testid="main"]'); main.style.position = 'relative'; const button = document.createElement('button'); button.textContent = 'Edge'; button.dataset.testid = 'edge'; button.style.cssText = 'position:absolute;left:0;top:0;width:20px;height:200px'; button.addEventListener('click', () => { button.dataset.clicked = ''; }); main.append(button); })()`);
      const box = await s.boxOf(SIDEBAR);
      await s.mouseClickAt(box.x + box.width + 3, box.y + 50);
      s.equal(await s.attribute('edge', 'data-clicked'), null, 'the Edge button after a press 3 px beside the handle');
      await s.mouseClickAt(box.x + box.width + 15, box.y + 50);
      s.equal(await s.attribute('edge', 'data-clicked'), '', 'the Edge button after a press 15 px beside the handle');
    },
  },
  {
    name: 'Resizable touch drag on a handle resizes without scrolling the page',
    async run(s) {
      await s.tap('page-resizable');
      await s.evaluate(`document.body.style.minHeight = '4000px'`);
      const before = Number(await now(s, TERMINAL));
      const [x, y] = await center(s, TERMINAL);
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 1, radiusY: 1 }] });
      for (let step = 1; step <= 12; step += 1) {
        await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (80 * step) / 12, radiusX: 1, radiusY: 1 }] });
        await s.wait(16);
      }
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(16);
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      const after = Number(await now(s, TERMINAL));
      s.equal([before - after > 10, await s.evaluate('window.scrollY')], [true, 0], `Resize terminal from ${before} to ${after}, and the page scroll`);
    },
  },
  {
    name: 'Resizable caller that disables the group mid-drag ends the drag at once, completing where it got to before the pointer lifts, and the drag follows no more moves',
    async run(s) {
      await s.tap('page-resizable-lock');
      const start = await center(s, SIDEBAR);
      await down(s, start);
      let at = await moveTo(s, start, [start[0] + 12 * (SPACE / 100), start[1]], 6);
      s.equal([await now(s, SIDEBAR), await s.attribute(SIDEBAR, 'aria-disabled')], ['35', 'true'], 'the value and aria-disabled once the caller disabled the group');
      s.equal(await committed(s), 'editor:35,40,25:drag', 'the change completed while the pointer is still down');
      at = await moveTo(s, at, [start[0] + 40, start[1]], 4);
      s.equal(await now(s, SIDEBAR), '35', 'the value after more moves');
      await up(s, at);
      s.equal(await committed(s), 'editor:35,40,25:drag', 'the completed changes after the release');
    },
  },
  {
    name: 'Resizable caller that disables a plain handle mid-drag ends the drag at once, completing where it got to before the pointer lifts, and the drag follows no more moves',
    async run(s) {
      await s.tap('page-resizable-lock-handle');
      await s.evaluate(`document.querySelector('[data-testid="${PREVIEW}"]').scrollIntoView({ block: 'center', inline: 'center' })`);
      const start = await center(s, PREVIEW);
      await down(s, start);
      let at = await moveTo(s, start, [start[0] - 12 * (SPACE / 100), start[1]], 6);
      s.equal([await now(s, PREVIEW), await s.attribute(PREVIEW, 'aria-disabled')], ['40', 'true'], 'the value and aria-disabled once the caller disabled Resize preview');
      s.equal(await committed(s), 'editor:25,40,35:drag', 'the change completed while the pointer is still down');
      at = await moveTo(s, at, [start[0] - 200, start[1]], 4);
      s.equal(await now(s, PREVIEW), '40', 'the value after more moves');
      await up(s, at);
      s.equal(await committed(s), 'editor:25,40,35:drag', 'the completed changes after the release');
    },
  },
  {
    name: 'Resizable group its caller removes mid-drag completes nothing',
    async run(s) {
      await s.tap('page-resizable-remove');
      const start = await center(s, SIDEBAR);
      await down(s, start);
      const at = await moveTo(s, start, [start[0] + 12 * (SPACE / 100), start[1]], 6);
      s.equal(await s.visible('removed'), true, 'the caller removed the group');
      await up(s, at);
      s.equal(await committed(s), '', 'the completed changes');
    },
  },
  {
    name: 'Resizable kitchen sink cards each complete a key step and report a drag along their own axis, and a disabled card takes neither',
    async run(s) {
      await s.tap('page-resizable-kitchen-sink');
      const cards = await s.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((card) => card.dataset.testid.slice(5))`);
      s.equal(cards.length, 16, 'the number of cards');
      const failures = [];
      for (const id of cards) {
        const handle = await s.evaluate(`document.querySelector('[data-testid="card-${id}"] [role="separator"]')?.dataset.testid ?? null`);
        const vertical = (await s.attribute(handle, 'aria-orientation')) === 'horizontal';
        await s.focus(handle);
        await chord(s, vertical ? 'ArrowDown' : 'ArrowRight');
        const box = await s.boxOf(handle);
        const from = [box.x + Math.min(box.width / 2, 12), box.y + Math.min(box.height / 2, 12)];
        await drag(s, from, [vertical ? 0 : -20, vertical ? -20 : 0], { steps: 4 });
        const result = [await s.text(`commit-${id}`), await s.text(`change-${id}`)];
        const ok = id === 'disabled' ? result[0] === 'none' && result[1] === 'none' : result[0] !== 'none' && result[1].endsWith(':drag');
        if (!ok) failures.push(`${id}: ${result.join(' / ')}`);
      }
      s.equal(failures, [], 'cards whose key step or drag did not land');
      s.equal(await s.findings(), [], 'accessibility findings on the kitchen sink page');
    },
  },
  {
    name: 'Resizable group filling the window width, nested and with a collapsed panel, has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-resizable-fluid');
      s.equal(await s.largestText('the fluid resizable page'), [], 'largest text size findings');
    },
  },
  {
    name: 'Resizable kitchen sink page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-resizable-kitchen-sink');
      s.equal(await s.largestText('the resizable kitchen sink page'), [], 'largest text size findings');
    },
  },
  {
    name: 'Resizable moves a handle by a key and by a drag in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-resizable');
      await w.focus(page, SIDEBAR);
      await w.key(page, 'ArrowRight');
      w.equal(await page.locator(`[data-testid="${SIDEBAR}"]`).getAttribute('aria-valuenow'), '26', 'Resize sidebar after ArrowRight');
      const box = await page.locator(`[data-testid="${SIDEBAR}"]`).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      w.equal(await page.locator(`[data-testid="${SIDEBAR}"]`).getAttribute('aria-valuenow'), '36', 'Resize sidebar after a drag of 80 px');
    },
  },
  {
    name: 'WebKit: Resizable ignores a drag on a handle until the page geometry code has loaded, then takes one',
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
        await page.locator('[data-testid="page-resizable"]').click();
        await page.waitForTimeout(300);
        equal(held.length, 1, 'geometry code requests held');
        const read = async () => [await page.locator(`[data-testid="${SIDEBAR}"]`).getAttribute('aria-valuenow'), await page.locator('[data-testid="committed"]').textContent()];
        const dragBy = async (dx) => { const box = await page.locator(`[data-testid="${SIDEBAR}"]`).boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(150); };
        await dragBy(80);
        equal(await read(), ['25', ''], 'Resize sidebar and the completed changes after a drag of 80 px before the geometry code loads');
        for (const route of held) await route.continue();
        held = [];
        await page.waitForTimeout(500);
        await dragBy(80);
        equal(await read(), ['35', 'editor:35,40,25:drag'], 'Resize sidebar and the completed changes after a drag of 80 px once it has loaded');
      } finally {
        await context.close();
      }
    },
  },
  {
    name: 'Resizable group of 128 panels, collapsible at both ends, takes End, Home, an arrow and a drag across it, and completes each',
    async run(s) {
      await s.tap('page-resizable-many-128');
      const mid = 'many-handle-64';
      const seen = [await now(s, mid)];
      for (const key of ['End', 'Home', 'ArrowRight']) { await keys(s, mid, [key]); seen.push(await now(s, mid)); }
      await s.evaluate('scrollTo(0, scrollY)');
      await drag(s, await center(s, 'many-handle-0'), [300, 0]);
      seen.push(await now(s, 'many-handle-0'), await s.text('many-commits'));
      s.equal(seen, ['1', '19', '1', '2', '11', '4'], 'the middle handle at the start and after End, Home and ArrowRight, then the first handle after a drag of 300 px, and the completed changes');
    },
  },
  {
    name: 'Resizable group disabled mid-drag ends the drag with the pointer down while the intersection observer code has not loaded',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const first = await pageAt(null);
      const context = await first.context().browser().newContext({ viewport: { width: 1000, height: 900 } });
      try {
        await context.route(/intersect-glue/, () => {});
        const page = await context.newPage();
        await page.goto(first.url(), { waitUntil: 'commit' });
        await page.locator('[data-testid="page-root"]').waitFor();
        await page.locator('[data-testid="page-resizable-lock"]').click();
        await page.waitForTimeout(400);
        const width = 798;
        const box = await page.locator('[data-testid="editor-handle-0"]').boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let step = 1; step <= 6; step += 1) { await page.mouse.move(x + (width * 0.12 * step) / 6, y); await page.waitForTimeout(16); }
        await page.waitForTimeout(300);
        const during = await page.locator('[data-testid="committed"]').textContent();
        await page.mouse.up();
        equal(during, 'editor:35,40,25:drag', 'the completed change while the pointer is still down, with the intersection observer code held');
      } finally {
        await context.close();
      }
    },
  },
];
