const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const click = async ({ carrierCall, wait, boxOf }, id) => { const b = await boxOf(id); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await mouse(carrierCall, 'mouseReleased', x, y); await wait(40); };
const KEYS = { Enter: 13, ' ': 32, ArrowRight: 39 };
const key = async ({ carrierCall, wait }, k) => { await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: KEYS[k] }); if (k === 'Enter') await carrierCall('Input.dispatchKeyEvent', { type: 'char', key: k, text: '\r' }); await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: KEYS[k] }); await wait(40); };
const entries = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[data-testid^="observe-entry-"]')].map((e) => e.textContent)`);
const drag = async ({ carrierCall, wait, boxOf, text }, steps, held) => {
  const track = await boxOf('volume-track');
  const thumb = await boxOf('volume-thumb');
  const [x, y] = [thumb.x + thumb.width / 2, thumb.y + thumb.height / 2];
  await mouse(carrierCall, 'mouseMoved', x, y);
  await mouse(carrierCall, 'mousePressed', x, y);
  await wait(30);
  for (const fraction of steps) { await mouse(carrierCall, 'mouseMoved', track.x + track.width * fraction, y, { held: true }); await wait(30); }
  if (held) held.push(await text('observe-count'));
  await mouse(carrierCall, 'mouseReleased', track.x + track.width * steps.at(-1), y);
  await wait(60);
};

export default [
  {
    name: 'Observe a press on a checkbox is logged once with its label, its key and the value before and after',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-observe');
      await click(t, 'digest');
      equal(await entries(t), ['Send a weekly digest: checked false to true (-, -)'], 'one entry for one press');
    },
  },
  {
    name: 'Observe a slider drag is one entry when it commits, from the value before the drag, and with every step reported each step is one entry and the commit none',
    async run(t) {
      const { tap, focus, evaluate, carrierCall, wait, equal } = t;
      await tap('page-observe');
      const held = [];
      await drag(t, [0.3, 0.5, 0.6], held);
      equal(held, ['0'], 'nothing while the pointer is down');
      equal(await entries(t), ['Volume: value 20 to 60 (-, -)'], 'one entry, from 20 before the drag');
      await drag(t, [0.4], held);
      equal(await entries(t), ['Volume: value 20 to 60 (-, -)', 'Volume: value 60 to 40 (-, -)'], 'the next drag starts from what the last committed');
      await focus('volume-thumb');
      await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await wait(40);
      await evaluate(`document.querySelector('[data-testid="observe-fifty"]').click()`);
      await wait(40);
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await wait(60);
      equal((await entries(t)).slice(2), ['Volume: value 41 to 50 (imperative, programmatic)', 'Volume: value 50 to 50 (-, -)'], 'a value set from code while an arrow is held is an entry from the value the arrow stepped to, and the arrow\'s commit as it lifts is an entry from the value set');
      await drag(t, [0.55]);
      equal((await entries(t)).slice(2), ['Volume: value 41 to 50 (imperative, programmatic)', 'Volume: value 50 to 50 (-, -)', 'Volume: value 50 to 55 (-, -)'], 'the next drag starts from the value set from code');
      await tap('observe-live');
      await drag(t, [0.7, 0.8]);
      equal((await entries(t)).slice(5), ['Volume: value 55 to 70 (-, -)', 'Volume: value 70 to 80 (-, -)'], 'each step, and no commit');
    },
  },
  {
    name: 'Observe a change the caller refuses is not logged, and the log stops while stopped',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-observe');
      await tap('observe-lock');
      await click(t, 'digest');
      equal(await text('observe-count'), '0', 'a refused change is left out');
      await tap('observe-lock');
      await tap('observe-stop');
      await click(t, 'digest');
      equal(await text('observe-count'), '0', 'nothing is logged while stopped');
      await tap('observe-stop');
      await click(t, 'digest');
      equal(await entries(t), ['Send a weekly digest: checked true to false (-, -)'], 'the log starts again from the value the change found');
    },
  },
  {
    name: 'Observe a password field is logged with its value and the value before as [redacted]',
    async run(t) {
      const { tap, focus, carrierCall, wait, equal } = t;
      await tap('page-observe');
      await focus('password');
      await carrierCall('Input.insertText', { text: 'hunter2' });
      await wait(60);
      equal(await entries(t), ['Password: value [redacted] to [redacted] (-, -)'], 'one entry for one input, and it shows no password');
    },
  },
  {
    name: 'Observe a field inside a region marked secret is logged with its value and the value before as [redacted], and as typed once the region is unmarked',
    async run(t) {
      const { tap, focus, evaluate, carrierCall, wait, equal } = t;
      await tap('page-observe');
      await focus('tax');
      await carrierCall('Input.insertText', { text: '12-345' });
      await wait(60);
      equal(await entries(t), ['Tax ID: value [redacted] to [redacted] (-, -)'], 'one redacted entry inside the marked region');
      await tap('observe-mark');
      await focus('tax');
      await evaluate(`document.getElementById('tax').setSelectionRange(6, 6)`);
      await carrierCall('Input.insertText', { text: '6' });
      await wait(60);
      equal((await entries(t)).slice(1), ['Tax ID: value 12-345 to 12-3456 (-, -)'], 'the unmarked region logs the values');
    },
  },
  {
    name: 'Observe a value set from code that the slider already has is not logged again',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-observe');
      await tap('observe-fifty');
      await tap('observe-fifty');
      equal(await entries(t), ['Volume: value 20 to 50 (imperative, programmatic)'], 'the second set changes nothing and logs nothing');
    },
  },
  {
    name: 'Observe a toggle of the page\'s own reports its reason and the source of its press, the keyboard or a mouse',
    async run(t) {
      const { tap, focus, equal } = t;
      await tap('page-observe');
      await focus('notify');
      await key(t, 'Enter');
      await click(t, 'notify');
      equal(await entries(t), ['Notify me: pressed false to true (press, keyboard)', 'Notify me: pressed true to false (press, mouse)'], 'each press with how it was pressed');
    },
  },
  {
    name: 'Observe the status a save sets after its wait reports the source of the press that started it, and a change made meanwhile keeps its own',
    async run(t) {
      const { tap, focus, text, wait, equal } = t;
      await tap('page-observe');
      await focus('save');
      await key(t, 'Enter');
      await click(t, 'notify');
      await wait(400);
      equal(await text('observe-status'), 'Saved', 'the save finished');
      equal(await entries(t), ['Status: value Not saved to Saving (press, keyboard)', 'Notify me: pressed false to true (press, mouse)', 'Status: value Saving to Saved (save, keyboard)'], 'the later status keeps the keyboard, the toggle its mouse');
    },
  },
  {
    name: 'Observe Show on an entry brings its component\'s element into view and focuses it',
    async run(t) {
      const { tap, focusedId, equal } = t;
      await tap('page-observe');
      await click(t, 'notify');
      await click(t, 'save');
      await t.wait(400);
      await tap('observe-fifty');
      equal((await entries(t)).map((e) => e.split(':')[0]), ['Notify me', 'Status', 'Status', 'Volume'], 'a toggle, the two statuses of a save and a volume set from code');
      const shows = [];
      for (const i of [0, 1, 3]) {
        await tap(`observe-show-${i}`);
        shows.push(await focusedId());
      }
      equal(shows, ['notify', 'observe-status', 'volume-thumb'], 'Show focuses Notify me, the status text and the volume\'s thumb');
    },
  },
  {
    name: 'Observe with only the settings logged, a change elsewhere on the page is left out',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-observe');
      await tap('observe-within');
      await drag(t, [0.4]);
      await click(t, 'notify');
      equal(await entries(t), ['Notify me: pressed false to true (press, mouse)'], 'the volume, outside the settings, is left out');
    },
  },
  {
    name: 'Observe page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-observe');
      equal(await findings(), [], 'findings on the observe page');
      equal(await largestText('the observe page'), [], 'largest text size findings on the observe page');
    },
  },
];
