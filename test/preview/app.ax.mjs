const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, held = true) => { await mouse(carrierCall, 'mouseMoved', x, y, { held }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(20); };
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const centre = async ({ boxOf }, id) => { const b = await boxOf(id); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="preview-announcements-polite"]')?.textContent ?? ''`); };

export default [
  {
    name: 'Preview a press on a font previews it, sliding over the others previews each, and releasing over one chooses it once',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-preview');
      const [sx, sy] = await centre(t, 'fonts-Sans');
      const [mx, my] = await centre(t, 'fonts-Mono');
      const [lx, ly] = await centre(t, 'fonts-Slab');
      await press(t, sx, sy);
      equal(await text('preview-shown'), 'Sans', 'the press previews Sans');
      await moveTo(t, mx, my);
      equal(await text('preview-shown'), 'Mono', 'sliding over Mono previews it');
      await moveTo(t, lx, ly);
      await lift(t, lx, ly);
      equal([await text('preview-shown'), await text('preview-chosen'), await text('preview-reasons')], ['Slab', 'Slab', 'Sans:item-hover Mono:item-hover Slab:item-hover clear:item-press'], 'releasing over Slab chose it once and cleared the preview');
      equal(await heard(t), '', 'pointer previews announce nothing');
    },
  },
  {
    name: 'Preview a release outside the fonts, Escape during a slide or a cancel puts the chosen font back and chooses nothing',
    async run(t) {
      const { tap, text, boxOf, evaluate, equal } = t;
      await tap('page-preview');
      const [sx, sy] = await centre(t, 'fonts-Sans');
      const away = await boxOf('preview-sample');
      await press(t, sx, sy);
      await moveTo(t, away.x + 10, away.y + away.height / 2);
      equal(await text('preview-shown'), 'Serif', 'off the fonts the chosen font shows');
      await lift(t, away.x + 10, away.y + away.height / 2);
      await press(t, sx, sy);
      await rawKey(t, 'Escape', 27);
      equal(await text('preview-shown'), 'Serif', 'Escape put the chosen font back');
      await lift(t, sx, sy);
      await press(t, sx, sy);
      await evaluate(`void document.querySelector('[data-testid="fonts-Sans"]').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: -1, buttons: 0, clientX: ${sx}, clientY: ${sy} }))`);
      await t.wait(20);
      await lift(t, sx, sy);
      equal([await text('preview-shown'), await text('preview-chosen')], ['Serif', ''], 'nothing was chosen');
    },
  },
  {
    name: 'Preview arrows preview the next font and say so, Enter keeps it, Space keeps the focused one, Escape puts the chosen one back, and focus leaving the group clears it',
    async run(t) {
      const { tap, focus, key, text, focusedId, equal } = t;
      await tap('page-preview');
      await focus('fonts-Serif');
      await key('fonts-Serif', 'ArrowRight');
      equal([await focusedId(), await text('preview-shown'), await text('preview-chosen')], ['fonts-Sans', 'Sans', ''], 'Right moved focus to Sans and previewed it without choosing');
      equal(await heard(t), 'Previewing Sans. Enter to keep it.', 'the keyboard preview is announced');
      await key('fonts-Sans', 'Enter');
      equal([await text('preview-shown'), await text('preview-chosen'), await text('preview-reasons')], ['Sans', 'Sans', 'Sans:list-navigation clear:item-press'], 'Enter kept it');
      await key('fonts-Sans', 'ArrowRight');
      await key('fonts-Mono', 'Escape');
      equal([await text('preview-shown'), await text('preview-chosen')], ['Sans', 'Sans'], 'Escape put Sans back');
      await key('fonts-Mono', 'ArrowRight');
      await focus('preview-beside');
      equal(await text('preview-shown'), 'Sans', 'focus leaving the group cleared the preview');
      await focus('fonts-Mono');
      await key('fonts-Mono', ' ');
      equal(await text('preview-chosen'), 'Sans Mono', 'Space chose the focused font');
    },
  },
  {
    name: 'Preview hovering a theme previews it and leaving puts it back, a click keeps it once, and the chosen and disabled themes preview as nothing',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-preview');
      const [dx, dy] = await centre(t, 'themes-Dark');
      const [cx, cy] = await centre(t, 'themes-Contrast');
      const [lx, ly] = await centre(t, 'themes-Light');
      await moveTo(t, dx, dy, false);
      equal(await text('preview-theme'), 'Dark Light', 'hovering Dark previews it');
      await moveTo(t, cx, cy, false);
      equal(await text('preview-theme'), 'Light Light', 'the disabled Contrast previews nothing');
      await moveTo(t, lx, ly, false);
      equal(await text('preview-theme'), 'Light Light', 'the chosen Light previews nothing');
      await moveTo(t, dx, dy, false);
      await press(t, dx, dy);
      await lift(t, dx, dy);
      equal(await text('preview-theme'), 'Dark Dark', 'a click kept Dark');
      await press(t, cx, cy);
      await lift(t, cx, cy);
      equal(await text('preview-theme'), 'Dark Dark', 'a click on the disabled theme keeps nothing');
    },
  },
  {
    name: 'Preview a finger slides across the fonts and lifts on one to choose it',
    async run(t) {
      const { tap, text, carrierCall, wait, equal } = t;
      await tap('page-preview');
      const [sx, sy] = await centre(t, 'fonts-Sans');
      const [lx, ly] = await centre(t, 'fonts-Slab');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
      await wait(20);
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: lx, y: ly, id: 1 }] });
      await wait(20);
      equal(await text('preview-shown'), 'Slab', 'the finger previews what it is over');
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(30);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('preview-chosen'), 'Slab', 'lifting on Slab chose it once');
    },
  },
  {
    name: 'Preview a keyboard preview the caller refuses says nothing, and one it shows is said once',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-preview');
      await tap('preview-refuse');
      await focus('fonts-Serif');
      await key('fonts-Serif', 'ArrowRight');
      equal([await text('preview-shown'), await heard(t), await text('preview-says')], ['Serif', '', '0'], 'the caller left the preview empty and nothing was said');
      await tap('preview-refuse');
      await focus('fonts-Sans');
      await key('fonts-Sans', 'ArrowRight');
      equal([await text('preview-shown'), await heard(t), await text('preview-says')], ['Mono', 'Previewing Mono. Enter to keep it.', '1'], 'a preview the caller showed was said once');
    },
  },
  {
    name: 'Preview a font the caller removes while a finger slides on it ends the slide, so the next finger chooses',
    async run(t) {
      const { tap, evaluate, wait, text, carrierCall, equal } = t;
      await tap('page-preview');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await wait(40);
      const [sx, sy] = await centre(t, 'fonts-Sans');
      const finger = async (type, points) => { await carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points }); await wait(40); };
      await finger('touchStart', [{ x: sx, y: sy, id: 1 }]);
      await finger('touchMove', [{ x: sx + 2, y: sy, id: 1 }]);
      await evaluate(`document.querySelector('[data-testid="preview-remove-sans"]').click()`);
      await wait(40);
      await finger('touchEnd', []);
      equal([await text('preview-shown'), await text('preview-chosen')], ['Serif', ''], 'the slide ended with the chosen font back and nothing chosen');
      const [mx, my] = await centre(t, 'fonts-Mono');
      await finger('touchStart', [{ x: mx, y: my, id: 2 }]);
      await finger('touchEnd', []);
      equal(await text('preview-chosen'), 'Mono', 'the next finger chose Mono');
    },
  },
  {
    name: 'Preview page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-preview');
      equal(await findings(), [], 'findings on the preview page');
      equal(await largestText('the preview page'), [], 'largest text size findings on the preview page');
    },
  },
  {
    name: 'WebKit: Preview a press on a font slid to another chooses that one',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-preview');
      const from = await page.locator('[data-testid="fonts-Sans"]').boundingBox();
      const to = await page.locator('[data-testid="fonts-Mono"]').boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="preview-chosen"]').textContent(), 'Mono', 'the font chosen after the slide');
    },
  },
];
