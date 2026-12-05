import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CORPUS = JSON.parse(readFileSync(new URL('./file-input-corpus.json', import.meta.url), 'utf8'));
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, Backspace: 8, Delete: 46, Tab: 9 };
const fixture = (name) => join(process.env.EXACT_APP_DIR, 'fixtures', name);
const files = (...names) => names.map(fixture);
const press = async (s, key, modifiers = 0) => {
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key], modifiers });
  await s.wait(0);
};
const tab = async (s, shift = false) => {
  if (shift) await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 8 });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 });
  if (shift) await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
  await s.wait(0);
};
const items = (s) => s.evaluate(`[...document.querySelectorAll('[data-testid^="attached-name-"]')].map((el) => el.textContent)`);
const last = (s) => s.text('last-action');
const ownBundle = (s) => s.evaluate(`(async () => { const url = [...document.scripts].map((x) => x.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const polite = (s) => s.text('said-polite');

export default [
  {
    name: 'File input acceptance, limits, removals, announcements and sizes follow upstream\'s file rules and file input over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const answers = [];
      for (let at = 0; at < CORPUS.cases.length; at += 100) {
        const chunk = CORPUS.cases.slice(at, at + 100);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="file-input-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
        answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
      }
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row[1]).map(([row, answer]) => `${row[0].replaceAll('\u001f', ' ; ')} gave ${answer}, expected ${row[1]}`);
      equal(mismatches.slice(0, 20), [], `cases that differ from upstream's, of ${CORPUS.cases.length} (${mismatches.length} in all)`);
      equal(await evaluate(`document.querySelector('[data-testid="type-png"]').textContent`), 'image/png', 'the type a dropped photo.PNG is given from its extension');
    },
  },
  {
    name: 'FileInput trigger opens the system file picker, and the chosen file joins the list with its name and size',
    async run(s) {
      await s.tap('page-attachments');
      await s.tap('browse');
      await s.pick('browse-input', files('a.png'));
      s.equal(await last(s), 'attachments:picker:a.png|', 'the last change');
      s.equal(await items(s), ['a.png'], 'the files in the list');
      s.equal(await s.text('attached-size-0'), '10 bytes', 'its size, which a picked file carries');
    },
  },
  {
    name: 'FileInput rejects picked files the accept list or the size limit rules out, with every reason',
    async run(s) {
      await s.tap('page-attachments');
      await s.tap('browse');
      await s.pick('browse-input', files('a.png', 'c.txt', 'big.png'));
      s.equal(await last(s), 'attachments:picker:a.png|c.txt(file-type),big.png(file-too-large)', 'the last change and its rejections');
      s.equal(await items(s), ['a.png'], 'the files in the list');
    },
  },
  {
    name: 'FileInput picker cancelled changes nothing, and the next choice is reported',
    async run(s) {
      await s.tap('page-attachments');
      await s.tap('browse');
      await s.pickCancel('browse-input');
      s.equal([await last(s), await s.text('actions')], ['', '0'], 'nothing reported for the cancel');
      await s.tap('browse');
      await s.pick('browse-input', files('a.png'));
      await s.tap('browse');
      await s.pick('browse-input', files('a.png'));
      s.equal(await items(s), ['a.png', 'a.png'], 'the same file chosen twice joins twice, as a new copy each time');
    },
  },
  {
    name: 'FileInput with multiple joins picked files to the ones dropped before',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png'));
      await s.tap('browse');
      await s.pick('browse-input', files('b.pdf'));
      s.equal(await items(s), ['a.png', 'b.pdf'], 'the files in the list');
    },
  },
  {
    name: 'FileInput reports dropped files and their rejections, checking each type by its name',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf', 'c.txt'));
      s.equal(await last(s), 'attachments:drop:a.png,b.pdf|c.txt(file-type)', 'the last change and its rejections');
      s.equal(await items(s), ['a.png', 'b.pdf'], 'the files in the list, in order');
      s.equal(await s.exposed('attached-size-0'), false, 'a dropped file shows no size, which a drop does not carry');
    },
  },
  {
    name: 'FileInput drop zone shows the drag while files are over it and drops the state when they leave',
    async run(s) {
      await s.tap('page-attachments');
      s.equal(await s.exposed('zone-dragging'), false, 'no drag state at first');
      await s.dragFilesOver('zone', files('a.png'));
      s.equal(await s.text('zone-dragging'), 'Release to add', 'the drag label while files are over the zone');
      await s.dragFilesAway('zone');
      s.equal(await s.exposed('zone-dragging'), false, 'no drag state once they leave');
      await s.dragFilesOver('zone', files('a.png'));
      await s.dropFiles('zone', files('a.png'));
      s.equal(await s.exposed('zone-dragging'), false, 'no drag state after the drop');
    },
  },
  {
    name: 'FileInput drop zone takes the first files up to maxFiles and rejects the rest',
    async run(s) {
      await s.tap('page-attachments-two');
      await s.dropFiles('zone', files('c.txt', 'a.png', 'b.png', 'c.png'));
      s.equal(await last(s), 'attachments:drop:a.png,b.png|c.txt(file-type),c.png(too-many-files)', 'the last change and its rejections');
    },
  },
  {
    name: 'FileInput maxFiles counts the files the list already holds',
    async run(s) {
      await s.tap('page-attachments-two');
      await s.dropFiles('zone', files('a.png'));
      await s.dropFiles('zone', files('b.png', 'c.png'));
      s.equal(await last(s), 'attachments:drop:b.png|c.png(too-many-files)', 'the last change and its rejections');
      await s.dropFiles('zone', files('b.pdf'));
      s.equal(await last(s), 'attachments:drop:|b.pdf(too-many-files)', 'a full list takes nothing');
      s.equal(await s.text('actions'), '2', 'the full list reported no change');
    },
  },
  {
    name: 'FileInput without multiple accepts the first file and replaces it with the next one',
    async run(s) {
      await s.tap('page-attachments-single');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      s.equal(await last(s), 'attachments:drop:a.png|b.pdf(too-many-files)', 'the first drop');
      await s.dropFiles('zone', files('b.pdf'));
      s.equal(await last(s), 'attachments:drop:b.pdf,-a.png|', 'the second drop replaces the file');
      await s.dropFiles('zone', files('c.txt'));
      s.equal([await last(s), await items(s)], ['attachments:drop:|c.txt(file-type)', ['b.pdf']], 'a rejected file keeps the one it has');
    },
  },
  {
    name: 'FileInput disabled takes no drops, pastes or picks and shows no drag state',
    async run(s) {
      await s.tap('page-attachments-disabled');
      await s.dragFilesOver('zone', files('a.png'));
      s.equal(await s.exposed('zone-dragging'), false, 'no drag state over a disabled zone');
      await s.dropFiles('zone', files('a.png'));
      await s.focus('note');
      await s.pasteFiles('note', files('a.png'));
      s.equal([await last(s), await items(s)], ['', []], 'nothing taken');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="browse"]').disabled`), true, 'the trigger is disabled');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="browse"]').tabIndex`), 0, 'a disabled native button, which the browser leaves out of the Tab order');
    },
  },
  {
    name: 'FileInput takes files pasted while focus is inside the drop zone and leaves text pastes alone',
    async run(s) {
      await s.tap('page-attachments');
      await s.focus('browse');
      await s.pasteFiles('browse', files('a.png', 'c.txt'));
      s.equal(await last(s), 'attachments:paste:a.png|c.txt(file-type)', 'the pasted files');
      await s.focus('browse');
      await s.type('browse', { clipboard: 'paste', text: 'hello' });
      s.equal(await s.text('actions'), '1', 'a text paste inside the zone changed nothing');
    },
  },
  {
    name: 'FileInput caller takes files pasted into its own field through fileInputReceive, and text still pastes there',
    async run(s) {
      await s.tap('page-attachments');
      await s.focus('note');
      await s.pasteFiles('note', files('a.png'));
      s.equal(await last(s), 'attachments:paste:a.png|', 'the files pasted into the note');
      s.equal(await s.value('note'), '', 'the files inserted no text');
      await s.type('note', { clipboard: 'paste', text: 'hello' });
      s.equal([await s.value('note'), await s.text('actions')], ['hello', '1'], 'a text paste still goes into the note and changes no files');
    },
  },
  {
    name: 'FileInput drop zone is a named group and no Tab stop, and the trigger inside it is the one Tab stop',
    async run(s) {
      await s.tap('page-attachments');
      const zone = await s.ax('zone');
      s.equal([zone?.role, zone?.name], ['group', 'Attachments drop zone'], 'the zone');
      s.equal(await s.attribute('zone', 'tabindex'), '-1', 'the zone takes focus only from a script or a press, never from Tab');
      await s.blur();
      await tab(s);
      s.equal(await s.focusedId(), 'browse', 'Tab reaches the trigger');
      const input = await s.ax('browse-input');
      s.equal(input === undefined || input === null, true, 'the picker input is out of the accessibility tree');
      s.equal(await s.attribute('browse-input', 'tabindex'), '-1', 'the picker input is out of the Tab order');
      const button = await s.ax('browse');
      s.equal([button?.role, button?.name], ['button', 'Browse files'], 'the trigger is a button named by its text');
    },
  },
  {
    name: 'FileInput list is one Tab stop, and arrow keys, Home and End move between items',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf', 'c.png'));
      const list = await s.ax('attached');
      s.equal([list?.role, list?.name], ['list', 'Attached files'], 'the list');
      await s.focus('note');
      await tab(s, true);
      s.equal(await s.focusedId(), 'attached-item-0', 'Shift+Tab from the note reaches the first item');
      await press(s, 'ArrowRight');
      s.equal(await s.focusedId(), 'attached-item-1', 'ArrowRight');
      await press(s, 'ArrowDown');
      s.equal(await s.focusedId(), 'attached-item-2', 'ArrowDown');
      await press(s, 'ArrowDown');
      s.equal(await s.focusedId(), 'attached-item-2', 'ArrowDown at the end stays');
      await press(s, 'Home');
      s.equal(await s.focusedId(), 'attached-item-0', 'Home');
      await press(s, 'End');
      s.equal(await s.focusedId(), 'attached-item-2', 'End');
      await press(s, 'ArrowLeft');
      s.equal(await s.focusedId(), 'attached-item-1', 'ArrowLeft');
      await tab(s);
      s.equal(await s.focusedId() === 'attached-item-1', false, 'Tab leaves the list');
      await tab(s, true);
      s.equal(await s.focusedId(), 'attached-item-1', 'Shift+Tab comes back to the item focused last');
      s.equal(await s.evaluate(`[...document.querySelectorAll('[data-testid^="attached-item-"]')].filter((el) => el.getAttribute('role') === 'listitem').map((el) => el.tabIndex)`), [-1, 0, -1], 'one Tab stop');
    },
  },
  {
    name: 'FileInput arrow keys in a right-to-left list follow its direction prop',
    async run(s) {
      await s.tap('page-attachments-rtl');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      await s.focus('attached-item-0');
      await press(s, 'ArrowLeft');
      s.equal(await s.focusedId(), 'attached-item-1', 'ArrowLeft moves to the next item right to left');
      await press(s, 'ArrowRight');
      s.equal(await s.focusedId(), 'attached-item-0', 'ArrowRight moves back');
    },
  },
  {
    name: 'FileInput Backspace or Delete on a focused item removes it and focuses the next, and the last one sends focus to the trigger',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      await s.focus('attached-item-0');
      await press(s, 'Backspace');
      s.equal([await items(s), await last(s)], [['b.pdf'], 'attachments:remove-press:-a.png|'], 'Backspace removed the focused file');
      s.equal(await s.focusedId(), 'attached-item-0', 'focus is on the next file, b.pdf');
      await press(s, 'Delete');
      s.equal(await items(s), [], 'Delete removed the last file');
      s.equal(await s.focusedId(), 'browse', 'focus went back to the trigger');
    },
  },
  {
    name: 'FileInput removing the last of several items focuses the one before it',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf', 'c.png'));
      await s.focus('attached-item-2');
      await press(s, 'Delete');
      s.equal([await items(s), await s.focusedId()], [['a.png', 'b.pdf'], 'attached-item-1'], 'the list and the focused item');
    },
  },
  {
    name: 'FileInput remove button is named after its file, stays out of the Tab order and removes its file, and the items, names and buttons carry their IDs',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      const button = await s.ax('attached-remove-0');
      s.equal([button?.role, button?.name], ['button', 'Remove a.png'], 'the remove button');
      s.equal(await s.evaluate(`['attached-item-0', 'attached-name-0', 'attached-remove-0', 'attached-item-1', 'attached-name-1'].map((id) => document.getElementById(id)?.dataset.testid ?? null)`), ['attached-item-0', 'attached-name-0', 'attached-remove-0', 'attached-item-1', 'attached-name-1'], 'the item, name and remove button IDs the README promises');
      s.equal(await s.attribute('attached-remove-0', 'tabindex'), '-1', 'out of the Tab order');
      await s.mouseClickOn('attached-remove-0');
      s.equal([await items(s), await last(s)], [['b.pdf'], 'attachments:remove-press:-a.png|'], 'the press removed a.png');
    },
  },
  {
    name: 'FileInput caller that refuses a change keeps the list as it was, and nothing is announced',
    async run(s) {
      await s.tap('page-attachments-cancel');
      await s.dropFiles('zone', files('a.png'));
      s.equal([await last(s), await items(s)], ['attachments:drop:a.png|', []], 'the change was reported and refused');
      await s.wait(200);
      s.equal(await polite(s), '', 'nothing announced');
      await s.dropFiles('zone', files('b.pdf'));
      s.equal(await last(s), 'attachments:drop:b.pdf|', 'a later change is reported from the value the caller kept, not the refused one');
    },
  },
  {
    name: 'FileInput removal its caller ignores keeps the item and its focus',
    async run(s) {
      await s.tap('page-attachments-ignore');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      await s.focus('attached-item-0');
      await press(s, 'Delete');
      s.equal([await items(s), await s.focusedId()], [['a.png', 'b.pdf'], 'attached-item-0'], 'the list and the focus');
      await s.focus('attached-item-1');
      await press(s, 'Delete');
      s.equal([await items(s), await s.focusedId()], [['a.png', 'b.pdf'], 'attached-item-1'], 'the last item and its focus');
      await s.focus('attached-remove-0');
      await s.keyAtPage('Space');
      await s.wait(50);
      s.equal([await items(s), await s.focusedId()], [['a.png', 'b.pdf'], 'attached-remove-0'], 'Space on a remove button its caller ignores leaves focus on the button');
    },
  },
  {
    name: 'FileInput Space on a remove button focuses the item now in its place once the file has gone, and focus in a field whose ID starts with the list\'s stays there',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      await s.focus('attached-remove-0');
      await s.keyAtPage('Space');
      await s.wait(50);
      s.equal([await items(s), await s.focusedId()], [['b.pdf'], 'attached-item-0'], 'the next file took the place and the focus');
      await s.focus('attached-remove-0');
      await s.keyAtPage('Space');
      await s.wait(50);
      s.equal([await items(s), await s.focusedId()], [[], 'browse'], 'the last removal sends focus to the trigger');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      await s.focus('attached-item-0');
      await s.focus('attached-note');
      await s.evaluate(`document.querySelector('[data-testid="attached-remove-0"]').click()`);
      await s.wait(50);
      s.equal([await items(s), await s.focusedId()], [['b.pdf'], 'attached-note'], 'a removal by script while focus is in attached-note leaves it there');
    },
  },
  {
    name: 'FileInput announces accepted, rejected and removed files politely through its caller',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png', 'c.txt'));
      await s.wait(200);
      s.equal(await polite(s), '1 file accepted. 1 file rejected.', 'after the drop');
      await s.mouseClickOn('attached-remove-0');
      await s.wait(200);
      s.equal(await polite(s), 'a.png removed.', 'after the removal');
      await s.dropFiles('zone', files('c.txt'));
      await s.wait(200);
      s.equal(await polite(s), '1 file rejected.', 'a batch with nothing accepted');
      await s.tap('browse');
      await s.pick('browse-input', files('b.pdf'));
      await s.wait(200);
      s.equal(await polite(s), '1 file accepted.', 'a choice from the picker');
    },
  },
  {
    name: 'FileInput page-wide drop zone shows its overlay while files are over the page and takes files dropped anywhere',
    async run(s) {
      await s.tap('page-page-zone');
      s.equal(await s.exposed('anywhere-overlay'), false, 'no overlay at first');
      await s.dragFilesOver('before', files('a.png'));
      const overlay = await s.ax('anywhere-overlay');
      s.equal([overlay?.role, overlay?.name, await s.text('anywhere-overlay')], ['group', 'Drop anywhere', 'Drop to attach'], 'the overlay while files are over the page');
      await s.dragFilesAway('before');
      s.equal(await s.exposed('anywhere-overlay'), false, 'gone once they leave');
      await s.dropFiles('before', files('a.png', 'c.txt'));
      s.equal(await last(s), 'page:drop:a.png,c.txt|', 'the files dropped on the page');
      s.equal(await s.exposed('anywhere-overlay'), false, 'no overlay after the drop');
    },
  },
  {
    name: 'FileInput drop on a zone inside a page-wide zone goes to the inner zone alone, and the overlay hides as the pointer next moves',
    async run(s) {
      await s.tap('page-page-zone');
      await s.dragFilesOver('zone', files('a.png'));
      s.equal(await s.exposed('anywhere-overlay'), true, 'the page overlay shows while files are over the inner zone');
      await s.dropFiles('zone', files('a.png'));
      s.equal(await last(s), 'attachments:drop:a.png|', 'the inner zone took the drop');
      const box = await s.boxOf('before');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + 4, y: box.y + 4, button: 'none', buttons: 0 });
      await s.wait(16);
      s.equal(await s.exposed('anywhere-overlay'), false, 'the overlay hid as the pointer moved');
    },
  },
  {
    name: 'FileInput upload button alone shows the chosen file beside it, and a file accept rules out is rejected',
    async run(s) {
      await s.tap('page-attachments');
      s.equal(await s.text('avatar-name'), 'No file chosen', 'before a choice');
      await s.tap('avatar');
      await s.pick('avatar-input', files('a.png'));
      s.equal(await s.text('avatar-name'), 'a.png', 'after a choice');
      await s.tap('avatar');
      await s.pick('avatar-input', files('b.pdf'));
      s.equal([await s.text('avatar-name'), await last(s)], ['a.png', 'avatar:picker:|b.pdf(file-type)'], 'a PDF is rejected and the photo kept');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="avatar-input"]').multiple`), false, 'one file at a time');
    },
  },
  {
    name: 'FileInput has no accessibility findings at first, while files are dragged over it, with files in the list and when disabled',
    async run(s) {
      await s.tap('page-attachments');
      s.equal(await s.findings(), [], 'findings at first');
      await s.dragFilesOver('zone', files('a.png'));
      s.equal(await s.findings(), [], 'findings while dragging');
      await s.dropFiles('zone', files('a.png', 'b.pdf'));
      s.equal(await s.findings(), [], 'findings with files');
      s.equal(await s.largestText('the attachments page with files'), [], 'largest text size findings with files in the list');
    },
  },
  {
    name: 'FileInput disabled page has no accessibility findings',
    async run(s) {
      await s.tap('page-attachments-disabled');
      s.equal(await s.findings(), [], 'findings when disabled');
    },
  },
  {
    name: 'WebKit: FileInput drop zone takes dropped files, rejecting what accept rules out, and shows the drag until the drop',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-attachments');
      const fire = (type, names) => page.locator('[data-testid="zone"]').evaluate((el, [type, names]) => {
        const data = Object.defineProperty(new DataTransfer(), 'effectAllowed', { value: 'copy' });
        for (const name of names) data.items.add(new File(['xxxxxxxxxx'], name, { type: name.endsWith('.png') ? 'image/png' : 'text/plain' }));
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
      }, [type, names]);
      await fire('dragenter', ['a.png', 'c.txt']);
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="zone-dragging"]').textContent(), 'Release to add', 'the drag label while files are over the zone');
      await fire('dragover', ['a.png', 'c.txt']);
      await fire('drop', ['a.png', 'c.txt']);
      await page.locator('[data-testid="attached-name-0"]').waitFor({ timeout: 5000 });
      equal([await page.locator('[data-testid="attached-name-0"]').textContent(), await page.locator('[data-testid="last-action"]').textContent(), await page.locator('[data-testid="zone-dragging"]').count()], ['a.png', 'attachments:drop:a.png|c.txt(file-type)', 0], 'the dropped files and the drag state after the drop');
    },
  },
  {
    name: 'FileInput picked files carry the size ID the README promises',
    async run(s) {
      await s.tap('page-attachments');
      await s.tap('browse');
      await s.pick('browse-input', files('a.png'));
      s.equal(await s.evaluate(`document.getElementById('attached-size-0')?.textContent ?? null`), '10 bytes', 'the size by its ID');
    },
  },
  {
    name: 'FileInput page-wide zone hides its overlay after a drop on an inner zone as focus moves with Tab or a press lands, before any pointer move',
    async run(s) {
      await s.tap('page-page-zone');
      await s.dragFilesOver('zone', files('a.png'));
      await s.dropFiles('zone', files('a.png'));
      s.equal(await s.exposed('anywhere-overlay'), false, 'the overlay hides right after the inner drop');
      await s.focus('before');
      s.equal(await s.exposed('anywhere-overlay'), false, 'focus moving inside the page keeps it hidden');
      await s.dragFilesOver('zone', files('a.png'));
      await s.dropFiles('zone', files('a.png'));
      const box = await s.boxOf('before');
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x + 4, y: box.y + 4, button: 'left', buttons: 1, clickCount: 1 });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x + 4, y: box.y + 4, button: 'left', buttons: 0, clickCount: 1 });
      await s.wait(16);
      s.equal(await s.exposed('anywhere-overlay'), false, 'a press hides it');
    },
  },
  {
    name: 'FileInput page-wide zone overlay has no layout findings at the largest text size while files are over the page',
    async run(s) {
      await s.tap('page-page-zone');
      await s.dragFilesOver('before', files('a.png'));
      s.equal(await s.exposed('anywhere-overlay'), true, 'the overlay is shown');
      s.equal(await s.largestText('the page-wide zone with its overlay shown'), [], 'largest text size findings with the overlay shown');
    },
  },
  {
    name: 'FileInput a removal after focus went back to the trigger moves no focus once focus is elsewhere',
    async run(s) {
      await s.tap('page-attachments');
      await s.dropFiles('zone', files('a.png'));
      await s.focus('attached-item-0');
      await press(s, 'Delete');
      s.equal(await s.focusedId(), 'browse', 'focus went back to the trigger');
      await s.dropFiles('zone', files('b.pdf'));
      await s.focus('note');
      await s.evaluate(`document.querySelector('[data-testid="attached-remove-0"]').click()`);
      s.equal([await items(s), await s.focusedId()], [[], 'note'], 'a press on a remove button by script removed the file and left focus on the note');
    },
  },
  {
    name: 'FileInput sizes a caller learns for dropped files reject those past maxSize through fileInputResized, which checks the whole batch again so a file the count held back joins',
    async run(s) {
      await s.tap('page-attachments-one');
      await s.dropFiles('zone', files('big.png', 'a.png'));
      s.equal([await items(s), await last(s)], [['big.png'], 'attachments:drop:big.png|a.png(too-many-files)'], 'a drop carries no size, so big.png joins and a.png is past maxFiles');
      await s.tap('learn-sizes');
      s.equal([await items(s), await last(s)], [['a.png'], 'attachments:drop:a.png,-big.png|big.png(file-too-large)'], 'the size the caller learned rejects big.png and a.png takes its place, as upstream, which knows the sizes, accepts it');
    },
  },
  {
    name: 'ImageFileInputTrigger offers the system picker images alone, and a chosen image is reported',
    async run(s) {
      await s.tap('page-attachments');
      s.equal(await s.attribute('photo-input', 'accept'), 'image/*', 'the picker input accepts images');
      await s.tap('photo');
      await s.pick('photo-input', files('a.png'));
      s.equal(await last(s), 'photo:picker:a.png|', 'the chosen image');
    },
  },
  {
    name: 'FileInput bundle holds the drop, paste and removal patterns the alone fixture checks are absent from a plain trigger',
    async run(s) {
      const text = await ownBundle(s);
      s.equal(['`remove-press`', 'Remove ', '-dragging', '-overlay', '`paste`'].map((pattern) => text.split(pattern).length - 1 > 0), [true, true, true, true, true], 'each pattern occurs in a bundle that holds the parts');
    },
  },
  {
    name: 'WebKit: FileInput a removal after focus went back to the trigger moves no focus once focus is elsewhere',
    engine: 'webkit',
    async run({ pageAt, focusedId, key, equal }) {
      const page = await pageAt('page-attachments');
      const drop = (names) => page.locator('[data-testid="zone"]').evaluate((el, names) => {
        for (const type of ['dragenter', 'dragover', 'drop']) {
          const data = Object.defineProperty(new DataTransfer(), 'effectAllowed', { value: 'copy' });
          for (const name of names) data.items.add(new File(['xxxxxxxxxx'], name, { type: 'image/png' }));
          el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
        }
      }, names);
      await drop(['a.png']);
      await page.locator('[data-testid="attached-item-0"]').waitFor({ timeout: 5000 });
      await page.locator('[data-testid="attached-item-0"]').focus();
      await key(page, 'Delete');
      equal(await focusedId(page), 'browse', 'focus went back to the trigger');
      await drop(['b.png']);
      await page.locator('[data-testid="attached-item-0"]').waitFor({ timeout: 5000 });
      await page.locator('[data-testid="note"]').focus();
      await page.locator('[data-testid="attached-remove-0"]').evaluate((el) => el.click());
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid^="attached-name-"]').count(), await focusedId(page)], [0, 'note'], 'the removal left focus on the note');
    },
  },
];
