import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./tree-reorder-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { pointerType }); await mouse(carrierCall, 'mousePressed', x, y, { pointerType }); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true, pointerType }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseReleased', x, y, { pointerType }); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const outline = (evaluate, id) => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [role="treeitem"]')].map((el) => [Number(getComputedStyle(el).order), el.textContent + ':' + (Number(el.getAttribute('aria-level')) - 1)]).sort((a, b) => a[0] - b[0]).map(([, row]) => row).join(' ')`);
const centre = async (boxOf, testId) => { const b = await boxOf(testId); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = (evaluate) => evaluate(`document.querySelector('[data-testid="tree-announcements-assertive"]')?.textContent ?? ''`);
const click = (evaluate, testId) => evaluate(`void document.querySelector('[data-testid="${testId}"]').click()`);
const NOTES = 'inbox:0 projects:0 site:1 copy:2 app:1 archive:0';

export default [
  {
    name: 'Tree reorder Up and Down move a row with its children between the rows, and Space drops it in one change that names its parent and place',
    async run(t) {
      const { tap, focus, key, text, attribute, evaluate, wait, equal } = t;
      await tap('page-tree-reorder');
      await focus('notes-site');
      await key('notes-site', ' ');
      equal([await attribute('notes-site', 'aria-selected'), await attribute('notes-copy', 'aria-selected')], ['true', 'true'], 'the row and its child are picked up');
      await wait(150);
      equal(await heard(evaluate), 'Picked up site, level 2 in projects, position 1 of 2.', 'the pickup names the level, the parent and the place');
      await key('notes-site', 'ArrowDown');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 app:1 site:1 copy:2 archive:0', 'past app, still under projects');
      equal(await text('notes-value'), `${NOTES} | 0 `, 'nothing asked while it moves');
      await key('notes-site', ' ');
      equal(await text('notes-value'), 'inbox:0 projects:0 app:1 site:1 copy:2 archive:0 | 1 move-key site projects 1', 'one change, with the parent and the place among its children');
      equal(await attribute('notes-site', 'aria-selected'), 'false', 'nothing is held after the drop');
    },
  },
  {
    name: 'Tree reorder Left and Right take a row out a level and in one as far as the rows around it allow, and Escape puts every row back',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-tree-reorder');
      await focus('notes-app');
      await key('notes-app', ' ');
      await key('notes-app', 'ArrowLeft');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 app:0 archive:0', 'Left took app out to the top level');
      await key('notes-app', 'ArrowLeft');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 app:0 archive:0', 'no level above the top');
      for (let i = 0; i < 3; i += 1) await key('notes-app', 'ArrowRight');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 app:3 archive:0', 'after copy, as deep as a child of copy and no deeper');
      await key('notes-app', 'Escape');
      equal([await outline(evaluate, 'notes'), await text('notes-value'), await text('notes-escapes')], [NOTES, `${NOTES} | 0 `, '0'], 'Escape put it back, asked nothing and kept the key from the page');
    },
  },
  {
    name: 'Tree reorder a row never takes another\'s children: above a deeper row it goes in as deep, and a pass through a deeper branch comes back out at the level it aimed for',
    async run({ tap, focus, key, evaluate, equal }) {
      await tap('page-tree-reorder');
      await focus('notes-inbox');
      await key('notes-inbox', ' ');
      await key('notes-inbox', 'ArrowDown');
      equal(await outline(evaluate, 'notes'), 'projects:0 inbox:1 site:1 copy:2 app:1 archive:0', 'below projects and above site, inbox goes in as deep as site');
      await key('notes-inbox', 'ArrowDown');
      equal(await outline(evaluate, 'notes'), 'projects:0 site:1 inbox:2 copy:2 app:1 archive:0', 'above copy it goes in as deep as copy');
      await key('notes-inbox', 'ArrowLeft');
      equal(await outline(evaluate, 'notes'), 'projects:0 site:1 inbox:2 copy:2 app:1 archive:0', 'Left would give copy a new parent, so it stays');
      for (let i = 0; i < 3; i += 1) await key('notes-inbox', 'ArrowDown');
      equal(await outline(evaluate, 'notes'), 'projects:0 site:1 copy:2 app:1 archive:0 inbox:0', 'at the end it comes back out to the top level it started at');
      await key('notes-inbox', 'Escape');
    },
  },
  {
    name: 'Tree reorder rows inside a collapsed item are skipped, and dropping into it goes after its children',
    async run({ tap, focus, key, evaluate, equal }) {
      await tap('page-tree-reorder');
      await tap('notes-collapse');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 archive:0', 'the rows under projects are not on screen');
      await focus('notes-inbox');
      await key('notes-inbox', ' ');
      await key('notes-inbox', 'ArrowDown');
      await key('notes-inbox', 'ArrowRight');
      await tap('notes-collapse');
      equal(await outline(evaluate, 'notes'), 'projects:0 site:1 copy:2 app:1 inbox:1 archive:0', 'inbox went into projects after its children');
      await focus('notes-inbox');
      await key('notes-inbox', 'Escape');
    },
  },
  {
    name: 'Tree reorder a maximum depth caps how deep a row goes, counting the rows under it, and a row that can\'t be picked up stays',
    async run({ tap, focus, key, attribute, evaluate, equal }) {
      await tap('page-tree-reorder-limits');
      await focus('folders-Archive');
      await key('folders-Archive', ' ');
      await key('folders-Archive', 'ArrowRight');
      await key('folders-Archive', 'ArrowRight');
      equal(await outline(evaluate, 'folders'), 'Inbox:0 Work:0 Plans:1 Home:0 Bills:1 Archive:1', 'Archive goes one level in and no further');
      await key('folders-Archive', 'Escape');
      await focus('folders-Work');
      await key('folders-Work', ' ');
      await key('folders-Work', 'End');
      await key('folders-Work', 'ArrowRight');
      equal(await outline(evaluate, 'folders'), 'Inbox:0 Home:0 Bills:1 Archive:0 Work:0 Plans:1', 'Work and Plans under it would go past the limit, so Work stays at the top');
      await key('folders-Work', 'Escape');
      await focus('folders-Inbox');
      await key('folders-Inbox', ' ');
      equal(await attribute('folders-Inbox', 'aria-selected'), 'false', 'Inbox can\'t be picked up');
    },
  },
  {
    name: 'Tree reorder a move from code commits at once and reports the new parent, and a move into a row\'s own branch asks nothing',
    async run({ tap, text, evaluate, wait, equal }) {
      await tap('page-tree-reorder-limits');
      await tap('indent-Archive');
      equal(await text('folders-value'), 'Inbox:0 Work:0 Plans:1 Home:0 Bills:1 Archive:1 | imperative Archive Home 1', 'Archive went under Home, after Bills');
      await wait(150);
      equal(await heard(evaluate), 'Dropped Archive at level 2 in Home, position 2 of 2.', 'the move is announced');
      await tap('indent-Home');
      equal(await text('folders-value'), 'Inbox:0 Work:0 Plans:1 Home:0 Bills:1 Archive:1 | none', 'Home with its children can\'t go a level in under the limit');
    },
  },
  {
    name: 'Tree reorder a drag moves by the rows\' middles and goes in a level for every indent it goes sideways, and drops in one change',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-tree-reorder');
      const archive = await boxOf('notes-archive');
      const copy = await boxOf('notes-copy');
      const app = await boxOf('notes-app');
      const x = archive.x + 30;
      const y = archive.y + archive.height / 2;
      const between = (copy.y + copy.height / 2 + app.y + app.height / 2) / 2;
      await press(t, x, y);
      await moveTo(t, x + 48, between);
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 archive:2 app:1', 'past copy\'s middle and two indents right: a child of site');
      await t.wait(150);
      equal(await heard(evaluate), 'archive, level 3 in site, position 2 of 2.', 'a first move that already places the row is heard as the move, as upstream\'s live region reads its pickup and move');
      await moveTo(t, x + 24, between);
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 archive:1 app:1', 'one indent back left: after site, before app');
      await lift(t, x + 24, between);
      equal(await text('notes-value'), 'inbox:0 projects:0 site:1 copy:2 archive:1 app:1 | 1 drag archive projects 1', 'one change from the drag');
    },
  },
  {
    name: 'Tree reorder Escape during a drag puts the rows back wherever focus is, and a touch drags a row',
    async run(t) {
      const { tap, boxOf, text, carrierCall, wait, evaluate, equal } = t;
      await tap('page-tree-reorder');
      const inbox = await boxOf('notes-inbox');
      const app = await boxOf('notes-app');
      await press(t, inbox.x + 20, inbox.y + inbox.height / 2);
      await moveTo(t, inbox.x + 20, app.y + app.height / 2 + 2);
      equal(await outline(evaluate, 'notes') === NOTES, false, 'the drag moved inbox');
      await t.focus('notes-refuse');
      await rawKey(t, 'Escape', 27);
      await lift(t, inbox.x + 20, app.y + app.height / 2 + 2);
      equal([await outline(evaluate, 'notes'), await text('notes-value'), await text('notes-escapes')], [NOTES, `${NOTES} | 0 `, '0'], 'Escape put every row back, the lift asked nothing and the page did not hear the key');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await wait(20);
      const a = await boxOf('notes-inbox');
      const b = await boxOf('notes-projects');
      await touch(carrierCall, 'touchStart', [{ x: a.x + 20, y: a.y + a.height / 2, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: a.x + 20, y: b.y + b.height / 2 + 4, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: a.x + 20, y: b.y + b.height / 2 + 4, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('notes-value'), 'projects:0 inbox:1 site:1 copy:2 app:1 archive:0 | 1 drag inbox projects 0', 'a touch dragged inbox below projects, in as deep as site');
    },
  },
  {
    name: 'Tree reorder right to left Left takes a row in a level and Right out one',
    async run({ tap, focus, key, evaluate, equal }) {
      await tap('page-tree-reorder');
      await tap('notes-rtl');
      await focus('notes-archive');
      await key('notes-archive', ' ');
      await key('notes-archive', 'ArrowLeft');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 app:1 archive:1', 'Left went a level in');
      await key('notes-archive', 'ArrowRight');
      equal(await outline(evaluate, 'notes'), NOTES, 'Right came back out');
      await key('notes-archive', 'Escape');
    },
  },
  {
    name: 'Tree reorder rows the owner changes mid-move stay changed: a row dropped where it was asks nothing, a moved row lands where the user put it, and a row the owner deletes ends the move',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-tree-reorder');
      await focus('notes-site');
      await key('notes-site', ' ');
      await click(evaluate, 'notes-remove');
      equal(await outline(evaluate, 'notes'), 'projects:0 site:1 copy:2 app:1 archive:0', 'the owner\'s rows show under the held row');
      await key('notes-site', ' ');
      equal(await text('notes-value'), 'projects:0 site:1 copy:2 app:1 archive:0 | 0 ', 'a drop where it was asks nothing');
      await focus('notes-app');
      await key('notes-app', ' ');
      await key('notes-app', 'Home');
      await click(evaluate, 'notes-add');
      equal(await outline(evaluate, 'notes'), 'app:0 projects:0 site:1 copy:2 archive:0 todo:0', 'app stays where the user put it among the owner\'s rows');
      await key('notes-app', ' ');
      equal(await text('notes-value'), 'app:0 projects:0 site:1 copy:2 archive:0 todo:0 | 1 move-key app - 0', 'the drop commits it there');
      await focus('notes-site');
      await key('notes-site', ' ');
      await key('notes-site', 'Home');
      await click(evaluate, 'notes-delete');
      equal(await outline(evaluate, 'notes'), 'app:0 projects:0 archive:0 todo:0', 'the deleted row\'s move ended');
      await focus('notes-app');
      await key('notes-app', ' ');
      await key('notes-app', 'Escape');
      equal(await text('notes-value'), 'app:0 projects:0 archive:0 todo:0 | 1 move-key app - 0', 'nothing was asked for the deleted row');
    },
  },
  {
    name: 'Tree reorder a row picked up and moved nowhere follows the owner\'s new rows, as upstream\'s unmoved draft does',
    async run({ tap, focus, key, evaluate, equal }) {
      await tap('page-tree-reorder');
      await focus('notes-archive');
      await key('notes-archive', ' ');
      await key('notes-archive', 'ArrowDown');
      await click(evaluate, 'notes-add');
      equal(await outline(evaluate, 'notes'), 'inbox:0 projects:0 site:1 copy:2 app:1 archive:0 todo:0', 'archive, which an ArrowDown at the end left where it was, stays before the row the owner added');
      await key('notes-archive', 'Escape');
    },
  },
  {
    name: 'Tree reorder a fast touch past the last row drops once, and a second finger or a mouse press during it leaves the drag to the first finger',
    async run(t) {
      const { tap, boxOf, text, evaluate, carrierCall, wait, equal } = t;
      await tap('page-tree-reorder');
      const cases = [['inbox', 'archive', 'none', 'projects:0 site:1 copy:2 app:1 archive:0 inbox:0 | 1 drag inbox - 2'], ['archive', 'inbox', 'finger', 'projects:0 site:1 copy:2 app:1 inbox:0 archive:0 | 2 drag archive - 2'], ['projects', 'archive', 'mouse', 'inbox:0 archive:0 projects:0 site:1 copy:2 app:1 | 3 drag projects - 2']];
      for (const [held, past, second, after] of cases) {
        await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
        await wait(30);
        const [x, y] = await centre(boxOf, `notes-${held}`);
        const [px, py] = await centre(boxOf, `notes-${past}`);
        const at = { x, y: py + 4, id: 1 };
        await evaluate(`(() => { window.__pointer = []; for (const type of ['lostpointercapture', 'pointerup']) document.addEventListener(type, (e) => window.__pointer.push(type + ' ' + e.pointerType), true); })()`);
        await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
        await wait(30);
        await touch(carrierCall, 'touchMove', [at]);
        await wait(30);
        const [ox, oy] = await centre(boxOf, 'notes-site');
        if (second === 'finger') await touch(carrierCall, 'touchStart', [at, { x: ox, y: oy, id: 2 }]);
        if (second === 'mouse') await mouse(carrierCall, 'mousePressed', ox, oy);
        await wait(30);
        await touch(carrierCall, 'touchEnd', []);
        await wait(30);
        if (second === 'mouse') await lift(t, ox, oy);
        await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
        equal([await text('notes-value'), (await evaluate('window.__pointer'))[0]], [after, 'pointerup touch'], `the finger dropped ${held} past ${past} once, its lift before any lost capture, with ${second === 'none' ? 'no second pointer' : `a second ${second}`}`);
      }
    },
  },
  {
    name: 'Tree reorder removing the held row mid-drag ends the drag, and the next Escape reaches the page',
    async run(t) {
      const { tap, boxOf, text, focus, key, evaluate, wait, equal } = t;
      await tap('page-tree-reorder');
      const [x, y] = await centre(boxOf, 'notes-site');
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      await click(evaluate, 'notes-delete');
      await wait(40);
      await lift(t, x + 8, y);
      await focus('notes-remove');
      await key('notes-remove', 'Escape');
      equal([await text('notes-escapes'), await text('notes-value')], ['1', 'inbox:0 projects:0 app:1 archive:0 | 0 '], 'the first Escape after the lift reached the page, and nothing was asked');
    },
  },
  {
    name: 'Tree reorder picks up, places and drops as upstream\'s createTreeReorder over every session in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tree-reorder-corpus');
      const wrong = [];
      const CHUNK = 50;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="tree-reorder-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 6).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="tree-reorder-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[6]) wrong.push(`${JSON.stringify(row.slice(0, 6))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[6])}`); });
      }
      equal(wrong.slice(0, 5), [], `sessions that differ from upstream's, ${wrong.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Tree reorder picks up, moves and drops a row in an outline of 1,000 rows with the keyboard and with a mouse',
    async run(t) {
      const { tap, focus, key, text, boxOf, equal } = t;
      await tap('page-tree-reorder-size');
      await tap('tree-size-build');
      await focus('big-n0');
      await key('big-n0', ' ');
      await key('big-n0', 'End');
      await key('big-n0', ' ');
      equal(await text('tree-size-value'), '1000 996 top', 'the keyboard moved n0 and its branch to the end');
      const a = await boxOf('big-n4');
      const b = await boxOf('big-n8');
      await press(t, a.x + 20, a.y + a.height / 2);
      await moveTo(t, a.x + 20, b.y + b.height / 2 + 2);
      await lift(t, a.x + 20, b.y + b.height / 2 + 2);
      equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="big"] [role="treeitem"]')].slice(0, 6).map((el) => el.textContent).join(',')`), 'n8,n4,n5,n6,n7,n9', 'the mouse moved n4 and its branch below n8, and nothing was refused');
    },
  },
  {
    name: 'Tree reorder pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-tree-reorder');
      equal(await findings(), [], 'findings on the notes page');
      equal(await largestText('the tree reorder page'), [], 'largest text size findings on the notes page');
    },
  },
  {
    name: 'WebKit: Tree reorder a mouse drag moves a row and drops it in one change',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-tree-reorder');
      const a = await page.locator('[data-testid="notes-inbox"]').boundingBox();
      const b = await page.locator('[data-testid="notes-projects"]').boundingBox();
      await page.mouse.move(a.x + 20, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + 20, b.y + b.height / 2 + 4, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="notes-value"]').textContent(), 'projects:0 inbox:1 site:1 copy:2 app:1 archive:0 | 1 drag inbox projects 0', 'the rows after the drag');
    },
  },
];
