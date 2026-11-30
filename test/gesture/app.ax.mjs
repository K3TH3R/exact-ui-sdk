import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./gesture-corpus.json', import.meta.url), 'utf8'));
const tokens = (text) => String(text).split(/([,;])/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && token !== '' && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const answered = async ({ tap, evaluate }, rows) => {
  await tap('page-gesture-corpus');
  const answers = [];
  for (let at = 0; at < rows.length; at += 100) {
    const chunk = rows.slice(at, at + 100);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="gesture-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
    answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
  }
  return answers;
};
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse' });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(16); };
const moveTo = async ({ carrierCall, wait }, x, y, ms = 16) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(ms); };
const lift = async ({ carrierCall, wait }, x, y, ms = 16) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(ms); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const center = async ({ boxOf }, id) => { const b = await boxOf(id); return [b.x + b.width / 2, b.y + b.height / 2]; };
const fanAt = async ({ boxOf }) => { const track = await boxOf('fan-track'); const thumb = await boxOf('fan-thumb'); return { offset: thumb.x - track.x, span: track.width - thumb.width, right: track.x + track.width - (thumb.x + thumb.width) }; };
const pulled = async ({ boxOf }) => Math.round(((await boxOf('inbox-list')).y - (await boxOf('inbox-frame')).y) * 10) / 10;
const near = (a, b, within = 1.5) => Math.abs(a - b) <= within;

const kinds = (...names) => CORPUS.cases.filter(([inputs]) => names.includes(inputs.split('\u001f')[0]));
const differing = (rows, answers) => rows.map((row, i) => [row, answers[i]]).filter(([row, answer]) => !agrees(answer, row[1])).map(([row, answer]) => `${row[0].replaceAll('\u001f', ' ; ').slice(0, 200)} gave ${answer}, expected ${row[1]}`);

export default [
  {
    name: 'Gesture fan control: a slow drag lands on the nearest speed and asks once, and a quick flick of the same length travels farther and settles there by a spring',
    async run(t) {
      const { tap, text, wait, equal } = t;
      await tap('page-fan');
      const { span } = await fanAt(t);
      const [x, y] = await center(t, 'fan-thumb');
      await press(t, x, y);
      for (let i = 1; i <= 4; i += 1) await moveTo(t, x + (span * 0.45 * i) / 4, y, 80);
      await wait(80);
      await lift(t, x + span * 0.45, y);
      await wait(1200);
      equal([await text('fan-speed'), await text('fan-calls')], ['1', '1'], 'a slow drag 0.45 of the way, held before the lift, lands on Low and asks once');
      equal(near((await fanAt(t)).offset, span / 3), true, 'the thumb rests a third of the way');
      const [x2, y2] = await center(t, 'fan-thumb');
      await press(t, x2, y2);
      await moveTo(t, x2 + span * 0.07, y2, 16);
      await moveTo(t, x2 + span * 0.14, y2, 16);
      await moveTo(t, x2 + span * 0.2, y2, 1);
      await lift(t, x2 + span * 0.2, y2, 1);
      const early = (await fanAt(t)).offset;
      await wait(120);
      const later = (await fanAt(t)).offset;
      equal([await text('fan-speed'), await text('fan-calls')], ['3', '2'], 'a flick of 0.2 of the way from Low, which a slow drag would land on Medium, travels on to High and asks once');
      equal([early < later, later < span], [true, true], `the thumb was still moving toward High after the release: ${early}, then ${later} of ${span}`);
      await wait(1200);
      equal(near((await fanAt(t)).offset, span), true, 'the spring settled the thumb at the end');
    },
  },
  {
    name: 'Gesture fan control: Left, Right, Home and End step the speed and ask once each, a step past the end asks nothing, and right to left flips the arrows',
    async run({ tap, key, text, equal }) {
      await tap('page-fan');
      await key('fan-thumb', 'ArrowRight');
      await key('fan-thumb', 'End');
      await key('fan-thumb', 'ArrowRight');
      equal([await text('fan-speed'), await text('fan-calls')], ['3', '2'], 'Right then End asked twice, and Right at High asked nothing');
      await key('fan-thumb', 'ArrowLeft');
      await key('fan-thumb', 'Home');
      equal([await text('fan-speed'), await text('fan-calls')], ['0', '4'], 'Left and Home asked once each');
      await tap('fan-flip');
      await key('fan-thumb', 'ArrowLeft');
      equal(await text('fan-speed'), '1', 'in right to left, Left raises the speed');
    },
  },
  {
    name: 'Gesture fan control: Escape mid-drag puts the thumb back and asks nothing, and a caller that refuses a throw has the thumb settle back on its speed',
    async run(t) {
      const { tap, text, wait, keyAtPage, equal } = t;
      await tap('page-fan');
      const { span } = await fanAt(t);
      const [x, y] = await center(t, 'fan-thumb');
      await press(t, x, y);
      await moveTo(t, x + span * 0.5, y, 80);
      await keyAtPage('Escape');
      await lift(t, x + span * 0.5, y);
      await wait(200);
      equal([await text('fan-speed'), await text('fan-calls'), near((await fanAt(t)).offset, 0)], ['0', '0', true], 'Escape left Off and the thumb at the start, asking nothing');
      await tap('fan-refuse');
      await press(t, x, y);
      for (let i = 1; i <= 3; i += 1) await moveTo(t, x + (span * 0.7 * i) / 3, y, 80);
      await wait(80);
      await lift(t, x + span * 0.7, y);
      await wait(150);
      const turned = (await fanAt(t)).offset;
      await wait(1350);
      equal([await text('fan-speed'), await text('fan-calls'), turned > 0.5 && turned < span * 0.5, near((await fanAt(t)).offset, 0)], ['0', '1', true, true], `the refused throw asked once, and the spring turned the thumb back toward Off, ${turned} of ${span} along 150 ms after the release, and settled it there`);
    },
  },
  {
    name: 'Gesture fan control follows a finger and leaves a second finger alone, and with reduced motion a throw jumps to its speed with no spring',
    async run(t) {
      const { tap, text, wait, prefer, carrierCall, equal } = t;
      await tap('page-fan');
      const { span } = await fanAt(t);
      const [x, y] = await center(t, 'fan-thumb');
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(16);
      await touch(carrierCall, 'touchMove', [{ x: x + span * 0.2, y, id: 1 }]);
      await wait(80);
      await touch(carrierCall, 'touchStart', [{ x: x + span * 0.2, y, id: 1 }, { x: x + span, y: y + 60, id: 2 }]);
      await wait(16);
      await touch(carrierCall, 'touchMove', [{ x: x + span * 0.66, y, id: 1 }, { x: x - 200, y: y + 60, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchEnd', [{ x: x - 200, y: y + 60, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchEnd', [{ x: x + span * 0.66, y, id: 1 }]);
      await wait(1200);
      equal([await text('fan-speed'), await text('fan-calls')], ['2', '1'], 'the first finger, held before it lifted, set Medium once, whatever the second did');
      await prefer({ 'prefers-reduced-motion': 'reduce' });
      const [x2, y2] = await center(t, 'fan-thumb');
      await press(t, x2, y2);
      await moveTo(t, x2 + span * 0.1, y2, 16);
      await moveTo(t, x2 + span * 0.2, y2, 1);
      await lift(t, x2 + span * 0.2, y2, 1);
      const offsets = [];
      for (const ms of [1, 16, 50, 100]) { await wait(ms); offsets.push((await fanAt(t)).offset); }
      equal([await text('fan-speed'), offsets.every((offset) => near(offset, span))], ['3', true], `the flick landed on High and the thumb was there at once and stayed: ${offsets.join(', ')} of ${span}`);
    },
  },
  {
    name: 'Gesture inbox: a long pull resists, refreshes once and springs back, and a short pull held still before the release returns without refreshing',
    async run(t) {
      const { tap, text, wait, equal } = t;
      await tap('page-inbox');
      const [x, y] = await center(t, 'inbox-list');
      await press(t, x, y);
      for (let i = 1; i <= 4; i += 1) await moveTo(t, x, y + 50 * i, 80);
      const shown = await pulled(t);
      const height = (await t.boxOf('inbox-list')).height;
      equal(near(shown, (1 - 1 / ((200 * 0.55) / height + 1)) * height, 1), true, `a 200 px pull shows as rubberBand(200, ${height}) gives: ${shown}`);
      await wait(80);
      await lift(t, x, y + 200);
      equal([await text('inbox-status'), await t.attribute('inbox-list', 'aria-busy')], ['Refreshing…', 'true'], 'the release past the hold refreshes, and the list says it is busy');
      await wait(1600);
      equal([await text('inbox-refreshes'), await text('inbox-status'), await pulled(t)], ['1', 'Pull to refresh', 0], 'it refreshed once and sprang back');
      await press(t, x, y);
      await moveTo(t, x, y + 15, 8);
      await moveTo(t, x, y + 30, 8);
      await moveTo(t, x, y + 45, 1);
      await wait(80);
      await lift(t, x, y + 45);
      await wait(1200);
      equal([await text('inbox-refreshes'), await pulled(t)], ['1', 0], 'the quick 45 px pull that refreshes by its speed, held still before the release, went back without refreshing');
    },
  },
  {
    name: 'Gesture inbox: a short quick pull refreshes by its speed, the Refresh button refreshes once however often it is pressed, and Escape mid-pull refreshes nothing',
    async run(t) {
      const { tap, text, wait, keyAtPage, equal } = t;
      await tap('page-inbox');
      const [x, y] = await center(t, 'inbox-list');
      await press(t, x, y);
      await moveTo(t, x, y + 15, 8);
      await moveTo(t, x, y + 30, 8);
      await moveTo(t, x, y + 45, 1);
      await lift(t, x, y + 45, 1);
      equal(await text('inbox-status'), 'Refreshing…', 'a quick 45 px pull, short of the hold, refreshed by its speed');
      await wait(1600);
      await tap('inbox-refresh');
      await tap('inbox-refresh');
      await wait(1600);
      equal(await text('inbox-refreshes'), '2', 'the button refreshed once for two presses during one refresh');
      await press(t, x, y);
      for (let i = 1; i <= 3; i += 1) await moveTo(t, x, y + 60 * i, 80);
      await keyAtPage('Escape');
      await lift(t, x, y + 180);
      await wait(1200);
      equal([await text('inbox-refreshes'), await pulled(t)], ['2', 0], 'Escape let the pull go back with no refresh');
    },
  },
  {
    name: 'Gesture reactions: a stroke from the handle toward a reaction chooses it once and grows it while pointed at, a short stroke or Escape chooses nothing, and a press or Enter on a reaction chooses it',
    async run(t) {
      const { tap, text, wait, key, keyAtPage, evaluate, equal } = t;
      await tap('page-reactions');
      const [x, y] = await center(t, 'reaction-handle');
      const scale = (name) => evaluate(`getComputedStyle(document.querySelector('[data-testid="reaction-${name}"]')).scale`);
      await press(t, x, y);
      await moveTo(t, x + 30, y, 16);
      await moveTo(t, x + 60, y + 2, 16);
      equal(await scale('Celebrate'), '1.2', 'the reaction to the right grows while the stroke points at it');
      await lift(t, x + 60, y + 2);
      equal([await text('picked'), await text('picks'), await t.attribute('reaction-Celebrate', 'aria-pressed'), await scale('Celebrate')], ['Celebrate', '1', 'true', '1'], 'the stroke chose Celebrate once');
      await press(t, x, y);
      await moveTo(t, x - 10, y - 10, 16);
      await lift(t, x - 10, y - 10);
      await press(t, x, y);
      await moveTo(t, x, y - 70, 16);
      await keyAtPage('Escape');
      await lift(t, x, y - 70);
      equal([await text('picked'), await text('picks')], ['Celebrate', '1'], 'a stroke inside the dead zone and one Escape cancelled chose nothing');
      await tap('reaction-Love');
      await key('reaction-Sad', 'Enter');
      await wait(16);
      equal([await text('picked'), await text('picks')], ['Sad', '3'], 'a press on Love and Enter on Sad chose each once');
    },
  },
  {
    name: 'Gesture reactions: a finger\'s stroke chooses the reaction it points at',
    async run(t) {
      const { tap, text, wait, carrierCall, equal } = t;
      await tap('page-reactions');
      const [x, y] = await center(t, 'reaction-handle');
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(16);
      await touch(carrierCall, 'touchMove', [{ x: x - 40, y: y + 50, id: 1 }]);
      await wait(16);
      await touch(carrierCall, 'touchEnd', [{ x: x - 40, y: y + 50, id: 1 }]);
      await wait(16);
      equal(await text('picked'), 'Fire', 'down and to the left is Fire');
    },
  },
  {
    name: 'Gesture fan page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-fan');
      equal(await findings(), [], 'findings on the fan page');
      equal(await largestText('the fan page'), [], 'largest text size findings on the fan page');
    },
  },
  {
    name: 'Gesture inbox page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-inbox');
      equal(await findings(), [], 'findings on the inbox page');
      equal(await largestText('the inbox page'), [], 'largest text size findings on the inbox page');
    },
  },
  {
    name: 'Gesture reactions page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-reactions');
      equal(await findings(), [], 'findings on the reactions page');
      equal(await largestText('the reactions page'), [], 'largest text size findings on the reactions page');
    },
  },
  {
    name: 'Gesture velocity tracking, its fit, projectDistance, solveSpring, rubberBand and sectorOf answer as upstream\'s over every case in the recorded corpus',
    async run(s) {
      const rows = kinds('track', 'add', 'fit', 'project', 'spring', 'rest', 'min', 'band', 'sector');
      const wrong = differing(rows, await answered(s, rows));
      s.equal(wrong.slice(0, 20), [], `cases that differ from upstream's, of ${rows.length} (${wrong.length} in all)`);
    },
  },
  {
    name: 'Gesture exp stays within 4 units in the last place of Math.exp from -700 to 709.78, is Infinity above it as Math.exp is, and is 0 below -700, over every case in the recorded corpus',
    async run(s) {
      const rows = kinds('exp');
      const answers = await answered(s, rows);
      const ulp = (x) => (x === 0 ? Number.MIN_VALUE : 2 ** (Math.floor(Math.log2(Math.abs(x))) - 52));
      const x = (row) => Number(row[0].split('\u001f')[1]);
      const wrong = rows.map((row, i) => [row, Number(answers[i])]).filter(([row, got]) => (x(row) < -700 ? got !== 0 : Number.isFinite(Number(row[1])) ? !(Math.abs(got - Number(row[1])) <= 4 * ulp(Number(row[1]))) : got !== Number(row[1]))).map(([row, got]) => `exp(${x(row)}) gave ${got}, Math.exp ${row[1]}`);
      s.equal(wrong, [], `values more than 4 ulps from Math.exp from -700 to 709.78, other than Infinity above it or other than 0 below -700, of ${rows.length}`);
    },
  },
  {
    name: 'WebKit: Gesture fan control a slow mouse drag lands on the nearest speed and asks once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-fan', { clock: 'real' });
      const track = await page.locator('[data-testid="fan-track"]').boundingBox();
      const thumb = await page.locator('[data-testid="fan-thumb"]').boundingBox();
      const span = track.width - thumb.width;
      const x = thumb.x + thumb.width / 2;
      const y = thumb.y + thumb.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 4; i += 1) { await page.mouse.move(x + (span * 0.7 * i) / 4, y); await page.waitForTimeout(80); }
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(1300);
      const after = await page.locator('[data-testid="fan-thumb"]').boundingBox();
      equal([await page.locator('[data-testid="fan-speed"]').textContent(), await page.locator('[data-testid="fan-calls"]').textContent(), Math.abs(after.x - track.x - (span * 2) / 3) <= 1.5], ['2', '1', true], 'a slow drag 0.7 of the way landed on Medium, asked once and rests two thirds of the way');
    },
  },
  {
    name: 'Gesture fan control: a key the fan acts on goes no further than the fan, and one it leaves reaches the control around it',
    async run({ tap, key, text, equal }) {
      await tap('page-fan');
      await key('fan-thumb', 'ArrowRight');
      await key('fan-thumb', 'End');
      equal([await text('fan-speed'), await text('fan-calls'), await text('fan-host-keys')], ['3', '2', '0'], 'Right and End stepped the fan once each and the enclosing handler heard neither');
      await key('fan-thumb', 'ArrowRight');
      await key('fan-thumb', 'ArrowUp');
      equal([await text('fan-calls'), await text('fan-host-keys')], ['2', '1'], 'Right at High, which the fan still acts on, stayed with it, and Up, which it leaves, reached the enclosing handler');
    },
  },
  {
    name: 'Gesture two fan controls of different widths each measure their own track, and two inboxes each resist by their own height',
    async run(t) {
      const { tap, text, wait, boxOf, equal } = t;
      await tap('page-twins');
      const track = await boxOf('wide-fan-track');
      const thumb = await boxOf('wide-fan-thumb');
      const span = track.width - thumb.width;
      const [x, y] = await center(t, 'wide-fan-thumb');
      await press(t, x, y);
      for (let i = 1; i <= 4; i += 1) await moveTo(t, x + (span * 0.36 * i) / 4, y, 80);
      await wait(80);
      await lift(t, x + span * 0.36, y);
      await wait(1200);
      equal(await text('fan-speed'), '1', `a slow drag 0.36 of the wide fan's ${span} px lands on Low, as its own track gives`);
      const [lx, ly] = await center(t, 'long-inbox-list');
      const height = (await boxOf('long-inbox-list')).height;
      await press(t, lx, ly);
      for (let i = 1; i <= 4; i += 1) await moveTo(t, lx, ly + 50 * i, 80);
      const shown = (await boxOf('long-inbox-list')).y - (await boxOf('long-inbox-frame')).y;
      equal(near(shown, (1 - 1 / ((200 * 0.55) / height + 1)) * height, 1), true, `a 200 px pull on the second inbox shows as rubberBand(200, ${height}) of its own list gives: ${shown}`);
      await lift(t, lx, ly + 200);
    },
  },
  {
    name: 'Gesture inbox: a list the caller shortens mid-pull resists by its height at each move, so a pull that now shows less than the hold does not refresh',
    async run(t) {
      const { tap, text, wait, evaluate, boxOf, equal } = t;
      await tap('page-inbox');
      const [x, y] = await center(t, 'inbox-list');
      await press(t, x, y);
      await moveTo(t, x, y + 30);
      await evaluate(`document.querySelector('[data-testid="inbox-shrink"]').click()`);
      await wait(32);
      await moveTo(t, x, y + 180, 80);
      const height = (await boxOf('inbox-list')).height;
      const shown = await pulled(t);
      await lift(t, x, y + 180);
      await wait(1600);
      equal([near(shown, (1 - 1 / ((180 * 0.55) / height + 1)) * height, 1), shown < 48, await text('inbox-refreshes')], [true, true, '0'], `a 180 px pull over the shortened ${height} px list showed ${shown} px, as rubberBand of its current height gives, and did not refresh`);
    },
  },
  {
    name: 'Gesture reactions: a stroke whose picker scrolls under it points from where the handle now is, with a second picker on the page',
    async run(t) {
      const { tap, text, wait, evaluate, equal } = t;
      await tap('page-reactions-scroll');
      const [x, y] = await center(t, 'scrolled-reaction-handle');
      await press(t, x, y);
      await moveTo(t, x + 15, y);
      await evaluate(`document.querySelector('[data-testid="reaction-port"]').scrollTop = 100`);
      await wait(50);
      const [tx, ty] = await center(t, 'scrolled-reaction-Celebrate');
      await moveTo(t, tx, ty);
      await lift(t, tx, ty);
      equal([y - ty > 80, await text('picked'), await text('picks')], [true, 'Celebrate', '1'], `the picker scrolled up ${y - ty} px under the stroke, and the stroke onto Celebrate, to the right of the handle as it now is, chose it once`);
    },
  },
];
