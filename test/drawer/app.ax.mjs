import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./drawer-corpus.json', import.meta.url), 'utf8'));
const HEIGHT = 900;
const WIDTH = 420;
const rect = (s, id = 'goal') => s.evaluate(`(() => { const r = document.querySelector('[data-testid="${id}-panel"]').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: r.height, width: r.width }; })()`);
const log = (s) => s.text('drawer-log');
const open = async (s, page, { wait = 700 } = {}) => {
  await s.tap(page);
  await s.tap('goal-trigger');
  await s.wait(wait);
};
const settled = (s) => s.wait(900);
const drag = async (s, from, { dx = 0, dy = 0, steps = 10, interval = 16, pointer = 'mouse' } = {}) => {
  const box = await s.boxOf(from);
  const x = box.x + Math.min(20, box.width / 2);
  const y = box.y + box.height / 2;
  const base = Date.now() / 1000;
  const at = (k) => base + (k * interval) / 1000;
  if (pointer === 'touch') {
    await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp: at(0) });
    for (let k = 1; k <= steps; k += 1) await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * k) / steps, y: y + (dy * k) / steps }], timestamp: at(k) });
    await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: at(steps) });
  } else {
    await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', timestamp: at(0) });
    await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, timestamp: at(0) });
    for (let k = 1; k <= steps; k += 1) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + (dx * k) / steps, y: y + (dy * k) / steps, button: 'left', buttons: 1, timestamp: at(k) });
    await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1, timestamp: at(steps) });
  }
  await s.wait(16);
};
const isOpen = (s, id = 'goal') => s.evaluate(`document.querySelector('[data-testid="${id}"]').open`);
const replay = (s, lines) => s.evaluate(`((el, out, lines) => lines.map((line) => { el.value = line; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); return out.textContent; }))(document.querySelector('[data-testid="drawer-replay"]'), document.querySelector('[data-testid="drawer-replay-result"]'), ${JSON.stringify(lines)})`);
const near = (a, b) => Math.abs(a - b) <= 1e-6;

export default [
  {
    name: 'Drawer trigger advertises a dialog and opens a modal dialog named by its title and described by its description, with focus inside',
    async run(s) {
      await s.tap('page-drawer');
      s.equal(await s.attribute('goal-trigger', 'aria-haspopup'), 'dialog', 'the trigger\'s popup');
      await s.focus('goal-trigger');
      await s.keyFocused('goal-trigger', 'Enter');
      await s.wait(700);
      const dialog = (await s.elements()).find((e) => e.role === 'dialog');
      s.equal([dialog.role, dialog.name, dialog.description, await s.attribute('goal', 'aria-modal')], ['dialog', 'Move goal', 'Set your daily activity goal.', 'true'], 'the open drawer');
      s.equal(await s.focusedId(), 'goal-backdrop', 'the focus once Enter opened the drawer, on its own backdrop inside it');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'goal-submit', 'the focus after Tab, on its first control');
      s.equal(await s.findings(), [], 'findings while the drawer is open');
    },
  },
  {
    name: 'Drawer closes on Escape, its Close button and a press on the page beside it, returning focus to its trigger and calling onClose once it has closed, and buttons inside it work without closing it',
    async run(s) {
      await open(s, 'page-drawer');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await s.focusedId(), await log(s)], [false, 'goal-trigger', 'closed'], 'the drawer, the focus and the log after Escape');
      await s.tap('goal-trigger');
      await s.wait(700);
      await s.tap('goal-submit');
      s.equal([await isOpen(s), await s.text('last-action')], [true, 'submit'], 'the drawer and the last action after Submit');
      await s.tap('goal-cancel');
      s.equal([await isOpen(s), await s.focusedId(), await log(s)], [false, 'goal-trigger', 'closed closed'], 'the drawer, the focus and the log after Cancel');
      await s.tap('goal-trigger');
      await s.wait(700);
      await s.mouseClickAt(200, 40);
      s.equal([await isOpen(s), await log(s)], [false, 'closed closed closed'], 'the drawer and the log after a press above it');
    },
  },
  {
    name: 'Drawer keeps Tab and Shift+Tab inside it, and hides the page behind from assistive technology while open without restyling or scrolling the page',
    async run(s) {
      await s.tap('page-drawer');
      const page = () => s.evaluate('[document.documentElement.style.cssText, document.body.style.cssText, scrollY]');
      const before = await page();
      s.equal(await s.exposed('after'), true, 'After before the drawer opens');
      await s.tap('goal-trigger');
      await s.wait(700);
      s.equal(await s.exposed('after'), false, 'After while the drawer is open');
      const inside = () => s.evaluate('Boolean(document.activeElement && document.activeElement.closest(\'[data-testid="goal"]\'))');
      for (let k = 0; k < 5; k += 1) {
        await s.keyAtPage('Tab');
        s.equal(await inside(), true, `focus after Tab ${k + 1}`);
      }
      for (let k = 0; k < 5; k += 1) {
        await s.keyAtPage('Shift+Tab');
        s.equal(await inside(), true, `focus after Shift+Tab ${k + 1}`);
      }
      await s.keyAtPage('Escape');
      s.equal([await s.exposed('after'), await page()], [true, before], 'After and the page\'s styles and scroll once the drawer closed');
    },
  },
  {
    name: 'Drawer opens from an action\'s showModal and returns focus to what had it',
    async run(s) {
      await s.tap('page-drawer');
      await s.tap('open-action');
      await s.wait(700);
      s.equal(await isOpen(s), true, 'the drawer an action opened');
      await s.keyAtPage('Escape');
      s.equal(await s.focusedId(), 'open-action', 'the focus once the drawer closed');
    },
  },
  {
    name: 'Drawer rises from the bottom and rests against it at its own size, or at its first snap point, a fraction of the screen',
    async run(s) {
      await open(s, 'page-drawer');
      const own = await rect(s);
      s.equal([own.bottom, own.top > 0], [HEIGHT, true], 'the drawer at its own size');
      await s.keyAtPage('Escape');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-snap');
      s.equal((await rect(s)).top, Math.round(HEIGHT * 0.75), 'the drawer\'s top at its first snap point, 0.25');
    },
  },
  {
    name: 'Drawer settles a slow drag on the nearest snap point and reports it, and a fling up from the smallest can pass the middle one',
    async run(s) {
      await open(s, 'page-drawer-snap');
      await drag(s, 'goal-title', { dy: -HEIGHT * 0.22, steps: 20, interval: 30 });
      await settled(s);
      s.equal([(await rect(s)).top, await log(s)], [Math.round(HEIGHT * 0.5), 'snap:0.5'], 'the drawer\'s top and the log after a slow drag up');
      await s.keyAtPage('Escape');
      await s.tap('goal-trigger');
      await s.wait(700);
      await drag(s, 'goal-title', { dy: -200, steps: 5, interval: 8 });
      await settled(s);
      const top = (await rect(s)).top;
      s.equal(top < HEIGHT * 0.25, true, `the drawer's top (${top}) after a fling up, above a quarter of the screen`);
    },
  },
  {
    name: 'Drawer closes on a drag down past its smallest snap point and on a short fast flick, settles back after the same distance slowly, and stays open after a short drag',
    async run(s) {
      await open(s, 'page-drawer');
      const { height } = await rect(s);
      await drag(s, 'goal-title', { dy: height * 0.8, steps: 20, interval: 30 });
      s.equal([await isOpen(s), await log(s), await s.focusedId()], [false, 'closed', 'goal-trigger'], 'the drawer, the log and the focus after a drag down');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-half');
      const top = (await rect(s)).top;
      await drag(s, 'goal-title', { dy: 80, steps: 20, interval: 40 });
      await settled(s);
      s.equal([await isOpen(s), (await rect(s)).top], [true, top], 'the drawer after a slow 80 px drag down');
      await drag(s, 'goal-title', { dy: 80, steps: 6, interval: 8 });
      s.equal([await isOpen(s), await log(s)], [false, 'closed'], 'the drawer and the log after a fast 80 px flick down');
      await s.tap('drawer-back');
      await open(s, 'page-drawer');
      await drag(s, 'goal-title', { dy: 20, steps: 10, interval: 30 });
      await settled(s);
      s.equal([await isOpen(s), (await rect(s)).bottom], [true, HEIGHT], 'the drawer after a short drag down');
    },
  },
  {
    name: 'Drawer presses a button inside it on a click without moving, and a drag that starts on that button moves the drawer without pressing it',
    async run(s) {
      await open(s, 'page-drawer');
      const top = (await rect(s)).top;
      await s.mouseClickOn('goal-submit');
      s.equal([await s.text('last-action'), (await rect(s)).top], ['submit', top], 'the last action and the drawer\'s top after a click on Submit');
      await s.keyAtPage('Escape');
      await s.tap('drawer-back');
      await open(s, 'page-drawer');
      const { height } = await rect(s);
      await drag(s, 'goal-submit', { dy: height * 0.8, steps: 20, interval: 30 });
      s.equal([await isOpen(s), await log(s), await s.text('last-action')], [false, 'closed', ''], 'the drawer, the log and the last action after a drag down from Submit');
    },
  },
  {
    name: 'Drawer rests against the top, left or right edge on request, and a drag toward its edge closes it',
    async run(s) {
      for (const [side, page, check] of [['top', 'page-drawer-top', (r) => r.top === 0], ['left', 'page-drawer-left', (r) => r.left === 0], ['right', 'page-drawer-right', (r) => r.right === WIDTH]]) {
        await open(s, page);
        const r = await rect(s);
        s.equal(check(r), true, `the ${side} drawer's box ${JSON.stringify(r)}`);
        await s.keyAtPage('Escape');
        await s.tap('drawer-back');
      }
      await open(s, 'page-drawer-left');
      await drag(s, 'goal-title', { dx: -240, steps: 20, interval: 30 });
      s.equal([await isOpen(s), await log(s)], [false, 'closed'], 'the left drawer and the log after a drag toward the left');
    },
  },
  {
    name: 'Drawer closes on a touch drag down from its title',
    async run(s) {
      await open(s, 'page-drawer');
      const { height } = await rect(s);
      await drag(s, 'goal-title', { dy: height, steps: 16, interval: 16, pointer: 'touch' });
      s.equal([await isOpen(s), await log(s)], [false, 'closed'], 'the drawer and the log after a touch drag down');
    },
  },
  {
    name: 'Drawer handle is a button that controls the drawer, a press moves to the next snap point and wraps, arrow keys step without wrapping, and Home and End go to the ends',
    async run(s) {
      await open(s, 'page-drawer-snap');
      const handle = await s.ax('goal-handle');
      s.equal([handle.role, handle.name, await s.attribute('goal-handle', 'aria-controls')], ['button', 'Resize', 'goal'], 'the handle');
      await s.tap('goal-handle');
      await s.tap('goal-handle');
      await s.tap('goal-handle');
      s.equal(await log(s), 'snap:0.5 snap:1 snap:0.25', 'the log after three presses of the handle');
      await s.keyAtPage('Escape');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-snap');
      await s.focus('goal-handle');
      for (const key of ['ArrowUp', 'End', 'ArrowUp', 'Home', 'ArrowDown']) await s.keyAtPage(key);
      s.equal(await log(s), 'snap:0.5 snap:1 snap:0.25', 'the log after ArrowUp, End, ArrowUp, Home and ArrowDown on the handle');
      await s.keyAtPage('End');
      await settled(s);
      const r = await rect(s);
      s.equal([r.bottom, r.height > HEIGHT * 0.75, await s.focusedId()], [HEIGHT, true, 'goal-handle'], 'the drawer at its largest snap point, and the focus');
    },
  },
  {
    name: 'Drawer that is not dismissible reports Escape, a press beside it and a swipe down as attempts and stays open, springing back after the swipe',
    async run(s) {
      await open(s, 'page-drawer-kept');
      const bottom = (await rect(s)).bottom;
      await s.keyAtPage('Escape');
      await s.mouseClickAt(200, 40);
      await drag(s, 'goal-title', { dy: 300, steps: 20, interval: 30 });
      await settled(s);
      s.equal([await isOpen(s), (await rect(s)).bottom, await s.text('drawer-attempts')], [true, bottom, 'attempt:escape-key attempt:outside-press attempt:swipe'], 'the drawer, its bottom and the attempts it reported');
    },
  },
  {
    name: 'Drawer opened from inside another opens over it, and Escape closes only the drawer on top',
    async run(s) {
      await open(s, 'page-drawer-nested');
      await s.tap('options-trigger');
      await s.wait(700);
      s.equal([await isOpen(s), await isOpen(s, 'options'), (await s.elements()).filter((e) => e.role === 'dialog').map((e) => e.name).join(',')], [true, true, 'More options'], 'both drawers, and the dialog the accessibility tree exposes');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await isOpen(s, 'options'), await s.focusedId(), await log(s)], [true, false, 'options-trigger', 'nested closed'], 'the drawers, the focus and the log after Escape');
    },
  },
  {
    name: 'Drawer resting at its own size follows its content as it grows',
    async run(s) {
      await open(s, 'page-drawer-grow');
      const before = await rect(s);
      await s.tap('goal-more');
      await s.wait(100);
      const after = await rect(s);
      s.equal([after.bottom, after.height > before.height], [HEIGHT, true], `the drawer after its content grew from ${before.height} to ${after.height}`);
    },
  },
  {
    name: 'Drawer exposes a dialog holding its handle, title, description and actions in order, and has no findings closed, open or with a nested drawer open',
    async run(s) {
      await s.tap('page-drawer-snap');
      s.equal(await s.findings(), [], 'findings while the drawer is closed');
      await s.tap('goal-trigger');
      await s.wait(700);
      const inside = await s.evaluate(`((d) => [...d.querySelectorAll('button, [role="heading"], [role="paragraph"]')].filter((el) => el.closest('[role="list"]') === null).map((el) => el.dataset.testid))(document.querySelector('[data-testid="goal"]'))`);
      s.equal(inside, ['goal-handle', 'goal-title', 'goal-description', 'goal-submit', 'goal-cancel'], 'the parts inside the drawer, in order');
      const named = (await s.elements()).filter((e) => ['goal-handle', 'goal-title', 'goal-submit', 'goal-cancel'].includes(e.testId) && e.via === 'self').map((e) => [e.role, e.name]);
      s.equal(named, [['button', 'Resize'], ['heading', 'Move goal'], ['button', 'Submit'], ['button', 'Cancel']], 'the roles and names of the drawer\'s parts');
      s.equal(await s.findings(), [], 'findings while the drawer is open');
      await s.keyAtPage('Escape');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-nested');
      await s.tap('options-trigger');
      await s.wait(700);
      s.equal(await s.findings(), [], 'findings while the nested drawer is open');
    },
  },
  {
    name: 'Drawer snap points, drags, handle steps and handle keys follow upstream\'s drawer over the recorded corpus',
    async run(s) {
      await s.tap('page-drawer-replay');
      const failures = [];
      const resolved = await replay(s, CORPUS.resolves.map((c) => `resolve|${c.container}|${c.content}|${c.rem}|${c.points.join('~')}`));
      CORPUS.resolves.forEach((c, n) => {
        const ours = resolved[n] === '' ? [] : resolved[n].split(';').map((entry) => entry.split(':'));
        const same = ours.length === c.resolved.length && ours.every(([id, extent, ids], k) => id === c.resolved[k][0] && near(Number(extent), c.resolved[k][1]) && ids === c.resolved[k][2].join('+'));
        if (!same) failures.push(`resolve ${n} ${JSON.stringify(c.points)}: ${resolved[n]}, expected ${JSON.stringify(c.resolved)}`);
      });
      for (const [n, c] of CORPUS.drags.entries()) {
        const lines = [`down|${c.dismissible ? 1 : 0}|${c.pointer === 'mouse' ? 4 : 8}|${c.extents[c.startIndex]}|${c.extents.join('~')}`, ...c.moves.map(([x, y]) => `move|${x}|${y}`), `up|${c.velocity}`];
        const answers = (await replay(s, lines)).slice(1);
        const moves = answers.slice(0, -1);
        const bad = c.moves.findIndex(([, , expected], k) => (typeof expected === 'number' ? !near(Number(moves[k]), expected) : moves[k] !== expected));
        const expectedUp = c.settled === 'none' ? 'none:' : `${c.settled}:${c.outcome}`;
        if (bad >= 0) failures.push(`drag ${n} move ${bad}: ${moves[bad]}, expected ${c.moves[bad][2]}`);
        else if (answers.at(-1) !== expectedUp) failures.push(`drag ${n} release: ${answers.at(-1)}, expected ${expectedUp}`);
      }
      const refusals = await replay(s, CORPUS.refusals.map(([reason, dismissible, outside]) => `refusal|${reason}|${dismissible}|${outside}`));
      CORPUS.refusals.forEach(([reason, dismissible, outside, expected], n) => { if (refusals[n] !== expected) failures.push(`refusal of ${reason} with dismissible ${dismissible} and closeOnOutsidePress ${outside}: ${refusals[n]}, expected ${expected}`); });
      const steps = await replay(s, CORPUS.steps.map(([index, count, action]) => `step|${index}|${count}|${action}`));
      CORPUS.steps.forEach(([index, count, action, expected], n) => { if (Number(steps[n]) !== expected) failures.push(`step ${index} of ${count} ${action}: ${steps[n]}, expected ${expected}`); });
      const keys = await replay(s, CORPUS.keys.map(([side, key]) => `key|${side}|${key}`));
      CORPUS.keys.forEach(([side, key, expected], n) => { if (keys[n] !== expected) failures.push(`key ${key} on ${side}: ${keys[n]}, expected ${expected}`); });
      s.equal(failures.slice(0, 8), [], `answers that differ from upstream's (${failures.length})`);
    },
  },
  {
    name: 'Drawer page has no layout finding at the largest text size, with the drawer open at its own size',
    async run(s) {
      await open(s, 'page-drawer');
      s.equal(await s.largestText('the drawer page with the drawer open'), [], 'largest text size findings with the drawer open');
    },
  },
  {
    name: 'WebKit: drawer opens on its trigger at its first snap point without scrolling the page, settles a slow drag on the next snap point, and Escape closes it with focus back on the trigger',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-drawer-snap', { clock: 'real' });
      await click(page, 'goal-trigger');
      await page.waitForTimeout(1500);
      const top = async () => Math.round((await page.locator('[data-testid="goal-panel"]').boundingBox()).y);
      const scroll = () => page.evaluate(() => [scrollY, document.scrollingElement.scrollHeight <= innerHeight]);
      equal([await focusedId(page), await top(), await scroll()], ['goal-backdrop', 675, [0, true]], 'the focus, the drawer\'s top and the page\'s scroll once it opened');
      const title = await page.locator('[data-testid="goal-title"]').boundingBox();
      await page.mouse.move(title.x + 10, title.y + 5);
      await page.mouse.down();
      for (let k = 1; k <= 20; k += 1) {
        await page.mouse.move(title.x + 10, title.y + 5 - 10 * k);
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(200);
      await page.mouse.up();
      await page.waitForTimeout(1500);
      equal([await top(), await page.locator('[data-testid="drawer-log"]').textContent()], [450, 'snap:0.5'], 'the drawer\'s top and the log after a slow drag up');
      await key(page, 'Escape');
      await page.waitForTimeout(250);
      equal(await focusedId(page), 'goal-trigger', 'the focus after Escape');
    },
  },

  {
    name: 'Drawer used under a for opens from its row at its own size, where its snap points larger than its content share one place, and closes on Escape',
    async run(s) {
      await s.tap('page-drawer-list');
      await s.tap('row-second-trigger');
      await s.wait(700);
      const r = await rect(s, 'row-second');
      s.equal([await isOpen(s, 'row-second'), await isOpen(s, 'row-first'), r.bottom, r.height < HEIGHT * 0.5], [true, false, HEIGHT, true], 'the drawers and the second one\'s box once its trigger opened it');
      await s.tap('row-second-handle');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s, 'row-second'), await log(s), await s.focusedId()], [false, 'second closed', 'row-second-trigger'], 'the drawer, the log and the focus after the handle and Escape');
    },
  },
  {
    name: 'Drawer resting at a snap point, a fraction, pixels or rem, leaves the page unscrolled and unscrollable, and a wheel over the page beside it moves neither',
    async run(s) {
      const page = () => s.evaluate('[scrollY, document.scrollingElement.scrollHeight <= innerHeight]');
      for (const [button, top] of [['page-drawer-snap', 675], ['page-drawer-px', HEIGHT - 320], ['page-drawer-rem', HEIGHT - 320]]) {
        await open(s, button, { wait: 900 });
        s.equal([(await rect(s)).top, await page()], [top, [0, true]], `the drawer's top and the page's scroll on ${button}`);
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 200, y: 200, deltaX: 0, deltaY: 400, button: 'none' });
        await s.wait(300);
        s.equal([(await rect(s)).top, await page()], [top, [0, true]], `the drawer's top and the page's scroll after a wheel beside it on ${button}`);
        await s.keyAtPage('Escape');
        await s.tap('drawer-back');
      }
    },
  },
  {
    name: 'Drawer places a rem snap point at the root font size from its first opening',
    async run(s) {
      await s.evaluate(`document.documentElement.style.fontSize = '20px'`);
      await open(s, 'page-drawer-rem', { wait: 900 });
      s.equal((await rect(s)).top, HEIGHT - 400, 'the drawer\'s top at 20rem with a 20 px root font, as it first opens');
      await s.keyAtPage('Escape');
      await s.tap('goal-trigger');
      await s.wait(900);
      s.equal((await rect(s)).top, HEIGHT - 400, 'the drawer\'s top at 20rem as it opens again');
      await s.evaluate(`document.documentElement.style.fontSize = ''`);
    },
  },
  {
    name: 'Drawer that is not dismissible reports no attempt for presses and Escape that a nested drawer or a popover inside it takes',
    async run(s) {
      await open(s, 'page-drawer-kept-layers');
      await s.tap('options-trigger');
      await s.wait(700);
      await s.mouseClickOn('options-title');
      s.equal([await isOpen(s, 'options'), await s.text('drawer-attempts')], [true, ''], 'the nested drawer and the attempts after a press on its title');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await isOpen(s, 'options'), await s.text('drawer-attempts'), await log(s)], [true, false, '', 'nested closed'], 'the drawers, the attempts and the log after Escape closed the nested drawer');
      await s.tap('goal-pop-trigger');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await s.text('drawer-attempts'), await log(s)], [true, '', 'nested closed popover:true popover:false'], 'the drawer, the attempts and the log after Escape closed the popover');
      await s.focus('goal-combo');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await s.text('drawer-attempts')], [true, ''], 'the drawer and the attempts after Escape closed the combobox\'s list');
      await s.tap('goal-menu-trigger');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await s.text('drawer-attempts')], [true, ''], 'the drawer and the attempts after Escape closed the menu');
      await s.keyAtPage('Escape');
      await s.mouseClickAt(200, 40);
      s.equal([await isOpen(s), await s.text('drawer-attempts')], [true, 'attempt:escape-key attempt:outside-press'], 'the drawer and the attempts after Escape and a press beside it');
      await s.tap('goal-gone');
      s.equal(await s.evaluate('document.activeElement === document.body'), true, 'the focus on the page once the focused button removed itself');
      await s.keyAtPage('Escape');
      s.equal([await isOpen(s), await s.text('drawer-attempts')], [true, 'attempt:escape-key attempt:outside-press attempt:escape-key'], 'the drawer and the attempts after Escape with focus on the page');
    },
  },
  {
    name: 'Drawer opens at its default snap point each time, wherever it was when it closed, and at a defaultSnapPoint of its own',
    async run(s) {
      await open(s, 'page-drawer-snap');
      await s.tap('goal-handle');
      await settled(s);
      s.equal((await rect(s)).top, HEIGHT / 2, 'the drawer\'s top after the handle moved it to 0.5');
      await s.keyAtPage('Escape');
      await s.tap('goal-trigger');
      await s.wait(900);
      s.equal((await rect(s)).top, Math.round(HEIGHT * 0.75), 'the drawer\'s top as it opens again, at 0.25');
      await s.keyAtPage('Escape');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-default', { wait: 900 });
      s.equal([(await rect(s)).top, await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="goal-panel"]')).translate`)], [HEIGHT / 2, '0px 402px'], 'the drawer at its defaultSnapPoint of 0.5');
      await s.tap('goal-handle');
      s.equal(await log(s), 'snap:1', 'the log after the handle moved it on from 0.5');
    },
  },
  {
    name: 'Drawer moves and closes on a drag that starts on a hover card\'s link inside it, which follows nothing',
    async run(s) {
      await s.tap('page-drawer-card');
      await s.tap('card-trigger');
      await s.wait(700);
      await s.evaluate(`(() => { window.__followed = []; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { window.__followed.push(a.getAttribute('href')); e.preventDefault(); } }, true); })()`);
      const { height } = await rect(s, 'card');
      await drag(s, 'ada-trigger', { dy: height * 0.9, steps: 20, interval: 30 });
      s.equal([await isOpen(s, 'card'), await log(s), await s.evaluate('window.__followed')], [false, 'closed', []], 'the drawer, the log and the followed links after a drag down from @ada');
    },
  },
  {
    name: 'Drawer takes a mouse drag past the mouse\'s 4 px slop from a hover card\'s link after a touch elsewhere on it',
    async run(s) {
      await s.tap('page-drawer-card');
      await s.tap('card-trigger');
      await s.wait(700);
      await s.touchTap('card-title');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      const box = await s.boxOf('ada-trigger');
      const x = box.x + 5;
      const y = box.y + box.height / 2;
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      for (const dy of [2, 4, 6]) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + dy, button: 'left', buttons: 1 });
      await s.wait(32);
      const moved = await s.evaluate(`getComputedStyle(document.querySelector('[data-testid="card-panel"]')).translate`);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y + 6, button: 'left', buttons: 0, clickCount: 1 });
      await s.wait(900);
      s.equal([moved !== '0px' && moved !== 'none', await isOpen(s, 'card')], [true, true], `the drawer's translate (${moved}) during a 6 px mouse drag from @ada, and the drawer after it`);
    },
  },
  {
    name: 'Drawer opened at the top of a page taller than the window leaves the page there, and a wheel over the page beside it or over its title scrolls nothing, while one over its content scrolls the content',
    async run(s) {
      await s.tap('page-drawer-tall');
      const page = () => s.evaluate('[scrollY, document.scrollingElement.scrollHeight > innerHeight]');
      s.equal(await page(), [0, true], 'the page before the drawer opens');
      await s.tap('goal-trigger');
      await s.wait(900);
      s.equal([(await rect(s)).top, await page()], [HEIGHT / 2, [0, true]], 'the drawer\'s top and the page once the drawer opened');
      const wheel = async (x, y) => { await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 210, button: 'none' }); await s.wait(300); };
      await wheel(200, 150);
      const title = await s.boxOf('goal-title');
      await wheel(title.x + 10, title.y + 5);
      s.equal([(await rect(s)).top, await page()], [HEIGHT / 2, [0, true]], 'the drawer\'s top and the page after a wheel beside the drawer and over its title');
      await wheel(200, 800);
      s.equal([await s.evaluate(`document.querySelector('[data-testid="goal-body"]').scrollTop > 0`), await page()], [true, [0, true]], 'the drawer\'s content and the page after a wheel over the content');
    },
  },
  {
    name: 'Drawer opened on a page scrolled down shows on the screen and leaves the page where it was',
    async run(s) {
      await s.tap('page-drawer-tall');
      await s.evaluate('scrollTo(0, 800)');
      await s.wait(16);
      s.equal(await s.evaluate('scrollY'), 800, 'the page\'s scroll before the drawer opens');
      await s.evaluate(`void document.querySelector('[data-testid="goal-trigger"]').click()`);
      await s.wait(900);
      const r = await rect(s);
      s.equal([r.top, await s.evaluate('scrollY')], [HEIGHT / 2, 800], 'the drawer\'s top and the page\'s scroll once the drawer opened');
    },
  },
  {
    name: 'Drawer closes on a press beside it only when the press also ends beside it without dragging, and reports a press beside it that closeOnOutsidePress refuses',
    async run(s) {
      const press = async (from, to, steps = 6) => {
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from[0], y: from[1], button: 'none' });
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: from[0], y: from[1], button: 'left', buttons: 1, clickCount: 1 });
        for (let k = 1; k <= steps; k += 1) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from[0] + ((to[0] - from[0]) * k) / steps, y: from[1] + ((to[1] - from[1]) * k) / steps, button: 'left', buttons: 1 });
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to[0], y: to[1], button: 'left', buttons: 0, clickCount: 1 });
        await s.wait(100);
      };
      await open(s, 'page-drawer');
      const top = (await rect(s)).top;
      await press([200, top - 20], [200, top + 20]);
      s.equal([await isOpen(s), await log(s)], [true, ''], 'the drawer after a press beside it released on it 40 px away');
      await press([200, 100], [200, 19]);
      s.equal([await isOpen(s), await log(s)], [true, ''], 'the drawer after a press beside it dragged 81 px');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 200 }] });
      for (let k = 1; k <= 9; k += 1) await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 200 - 9 * k }] });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await s.wait(100);
      s.equal([await isOpen(s), await log(s)], [true, ''], 'the drawer after an 81 px touch drag beside it');
      await s.mouseClickAt(200, 40);
      s.equal([await isOpen(s), await log(s)], [false, 'closed'], 'the drawer after a press beside it');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-kept');
      const keptTop = (await rect(s)).top;
      await press([200, keptTop - 20], [200, keptTop + 20]);
      s.equal(await s.text('drawer-attempts'), '', 'the attempts of a drawer that is not dismissible after a press beside it released on it');
      await s.tap('goal-cancel');
      await s.tap('drawer-back');
      await open(s, 'page-drawer-keep');
      await s.mouseClickAt(200, 40);
      s.equal([await isOpen(s), await s.text('drawer-attempts')], [true, 'attempt:outside-press'], 'a dismissible drawer that keeps presses beside it, and its attempts, after one');
      await s.keyAtPage('Escape');
      s.equal(await isOpen(s), false, 'the same drawer after Escape');
    },
  },
  {
    name: 'WebKit: drawer opened at the top of a page taller than the window leaves the page there, and a wheel over the page beside it scrolls nothing',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-drawer-tall', { clock: 'real' });
      await click(page, 'goal-trigger');
      await page.waitForTimeout(1500);
      const where = async () => [await page.evaluate(() => scrollY), Math.round((await page.locator('[data-testid="goal-panel"]').boundingBox()).y)];
      equal(await where(), [0, 450], 'the page\'s scroll and the drawer\'s top once it opened');
      await page.mouse.move(450, 150);
      await page.mouse.wheel(0, 210);
      await page.waitForTimeout(550);
      equal(await where(), [0, 450], 'the page\'s scroll and the drawer\'s top after a wheel beside the drawer');
    },
  },
  {
    name: 'WebKit: drawer stays open after a press beside it released on it within the slop, and closes on a press beside it',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-drawer', { clock: 'real' });
      await click(page, 'goal-trigger');
      await page.waitForTimeout(1500);
      const open = () => page.locator('[data-testid="goal"]').evaluate((el) => el.open);
      const top = (await page.locator('[data-testid="goal-panel"]').boundingBox()).y;
      await page.mouse.move(300, top - 3);
      await page.mouse.down();
      await page.mouse.move(300, top + 4);
      await page.mouse.up();
      await page.waitForTimeout(200);
      equal(await open(), true, 'the drawer after a press 3 px beside it released 4 px on it');
      await page.mouse.click(300, 40);
      await page.waitForTimeout(200);
      equal(await open(), false, 'the drawer after a press beside it');
    },
  },
];
