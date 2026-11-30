const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(20); };
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const open = (evaluate, testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').matches(':popover-open')`);

export default [
  {
    name: 'Drag preview a copy of the dragged tag follows the pointer above the page, hidden from assistive technology and the pointer, while the tag stays where it was',
    async run(t) {
      const { tap, boxOf, attribute, evaluate, exposed, equal } = t;
      await tap('page-drag-preview');
      const tag = await boxOf('tag-Urgent');
      const x = tag.x + 10;
      const y = tag.y + 10;
      await press(t, x, y);
      equal(await open(evaluate, 'tag-copy'), false, 'no copy before the drag passes the threshold');
      await moveTo(t, x + 30, y + 10);
      equal(await open(evaluate, 'tag-copy'), true, 'the copy is open in the top layer');
      const copy = await boxOf('tag-copy');
      equal([Math.round(copy.x - tag.x), Math.round(copy.y - tag.y), Math.round(copy.width)], [30, 10, Math.round(tag.width)], 'the copy starts at the tag\'s place, as wide as it, and has moved as far as the pointer');
      equal([await attribute('tag-copy', 'aria-hidden'), await exposed('tag-copy'), await evaluate(`(() => { const el = document.querySelector('[data-testid="tag-copy"]'); return [el.inert, getComputedStyle(el).pointerEvents, el.querySelectorAll('[id]').length, el.hasAttribute('tabindex'), el.textContent]; })()`)], ['true', false, [true, 'none', 0, false, 'Urgent']], 'hidden from assistive technology, inert, passed over by the pointer, with nothing inside it that has an id or takes focus');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="tag-copy"]')).backgroundColor === getComputedStyle(document.querySelector('[data-testid="tag-Urgent"]')).backgroundColor`), true, 'the copy looks like the tag');
      const after = await boxOf('tag-Urgent');
      equal([after.x, after.y], [tag.x, tag.y], 'the tag stays where it was');
      await lift(t, x + 30, y + 10);
      equal(await open(evaluate, 'tag-copy'), false, 'the copy goes when the pointer lifts');
    },
  },
  {
    name: 'Drag preview a tag released over the note is added once, the copy shows it is over the note, and Escape or a release elsewhere adds nothing',
    async run(t) {
      const { tap, boxOf, text, evaluate, focus, key, equal } = t;
      await tap('page-drag-preview');
      const tag = await boxOf('tag-Idea');
      const note = await boxOf('note');
      await press(t, tag.x + 10, tag.y + 10);
      await moveTo(t, note.x + 40, note.y + 40);
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="tag-copy"]')).borderTopColor !== 'rgba(0, 0, 0, 0)'`), true, 'over the note the copy is outlined');
      await lift(t, note.x + 40, note.y + 40);
      equal(await text('note-tags'), 'Idea', 'released over the note, the tag is added');
      await press(t, tag.x + 10, tag.y + 10);
      await moveTo(t, note.x + 40, note.y + 40);
      await rawKey(t, 'Escape', 27);
      equal(await open(evaluate, 'tag-copy'), false, 'Escape took the copy away');
      await lift(t, note.x + 40, note.y + 40);
      const later = await boxOf('tag-Later');
      await press(t, later.x + 10, later.y + 10);
      await moveTo(t, later.x + 10, note.y + note.height + 80);
      await lift(t, later.x + 10, note.y + note.height + 80);
      equal(await text('note-tags'), 'Idea', 'nothing added after Escape or a release away from the note');
      await focus('tag-Later');
      await key('tag-Later', 'Enter');
      equal(await text('note-tags'), 'Idea, Later', 'Enter on a tag adds it');
    },
  },
  {
    name: 'Drag preview a reordered track drags a copy with the count of the tracks that move together, while the tracks show where they would drop, and the copy goes on the drop',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-drag-preview-playlist');
      const intro = await boxOf('track-Intro');
      const chorus = await boxOf('track-Chorus');
      const x = intro.x + 20;
      const y = intro.y + intro.height / 2;
      await press(t, x, y);
      await moveTo(t, x + 20, chorus.y + chorus.height / 2 + 4);
      equal([await open(evaluate, 'track-copy'), await text('track-copy-count'), await t.attribute('track-copy', 'aria-hidden')], [true, '2', 'true'], 'the copy is open, counts the two tracks and is hidden from assistive technology');
      const copy = await boxOf('track-copy');
      equal([Math.round(copy.x - intro.x), Math.round(copy.y - intro.y)], [20, Math.round(chorus.y + chorus.height / 2 + 4 - y)], 'the copy moved as far as the pointer');
      equal(await evaluate(`[...document.querySelectorAll('[role="listitem"]')].map((el) => el.textContent).join(', ')`), 'Chorus, Intro, Verse, Outro', 'the tracks show where they would drop');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="track-Intro"]')).translate`), 'none', 'the track itself is not moved under the pointer');
      await lift(t, x + 20, chorus.y + chorus.height / 2 + 4);
      equal([await text('playlist-value'), await open(evaluate, 'track-copy')], ['Chorus, Intro, Verse, Outro 1', false], 'one change, and the copy is gone');
    },
  },
  {
    name: 'Drag preview another pointer\'s press or cancel leaves a tag\'s drag to the pointer that started it',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-drag-preview');
      const tag = await boxOf('tag-Idea');
      const note = await boxOf('note');
      await press(t, tag.x + 10, tag.y + 10);
      await moveTo(t, note.x + 40, note.y + 40);
      await evaluate(`(() => { const el = document.querySelector('[data-testid="tag-Idea"]'); for (const type of ['pointerdown', 'pointercancel']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: false, pointerId: 7, pointerType: 'touch', button: 0, buttons: type === 'pointerdown' ? 1 : 0 })); })()`);
      await moveTo(t, note.x + 44, note.y + 40);
      equal(await open(evaluate, 'tag-copy'), true, 'the copy still follows the mouse');
      await lift(t, note.x + 44, note.y + 40);
      equal(await text('note-tags'), 'Idea', 'the mouse released the tag over the note, which added it');
    },
  },
  {
    name: 'Drag preview pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-drag-preview');
      equal(await findings(), [], 'findings on the tags page');
      equal(await largestText('the drag preview page'), [], 'largest text size findings on the tags page');
    },
  },
  {
    name: 'WebKit: Drag preview a tag dragged onto the note is added',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-drag-preview');
      const tag = await page.locator('[data-testid="tag-Urgent"]').boundingBox();
      const note = await page.locator('[data-testid="note"]').boundingBox();
      await page.mouse.move(tag.x + 10, tag.y + 10);
      await page.mouse.down();
      await page.mouse.move(note.x + 40, note.y + 40, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="note-tags"]').textContent(), 'Urgent', 'the note after the drag');
    },
  },
];
