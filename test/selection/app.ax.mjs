import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./selection-corpus.json', import.meta.url), 'utf8'));

export default [
  {
    name: 'Selection chooses a file with a click or a touch, toggles one with Control+click, and Control+A selects every file that can be chosen, then clears them',
    async run({ tap, tapWith, touchTap, key, text, equal }) {
      await tap('page-selection');
      await tap('files-photo.png');
      equal(await text('files-value'), 'photo.png', 'the value after a click on the photo');
      await tapWith('files-report.pdf', ['Control']);
      equal(await text('files-value'), 'photo.png, report.pdf', 'the value after Control+click on the report');
      await tapWith('files-photo.png', ['Control']);
      equal(await text('files-value'), 'report.pdf', 'the value after Control+click on the photo again');
      await key('files-photo.png', 'Control+a');
      equal(await text('files-value'), 'report.pdf, notes.txt, photo.png, video.mov', 'the value after Control+A, without the locked song');
      await key('files-photo.png', 'Control+a');
      equal(await text('files-value'), '', 'the value after a second Control+A');
      await touchTap('files-video.mov');
      equal(await text('files-value'), 'video.mov', 'the value after a touch on the video');
      await tap('files-song.mp3');
      equal(await text('files-value'), 'video.mov', 'the value after a click on the locked song');
    },
  },
  {
    name: 'Selection ranges start at the anchor, keep what it held, pass over a locked file and shrink, or replace the selection when asked',
    async run({ tap, tapWith, text, equal }) {
      await tap('page-selection');
      await tap('files-notes.txt');
      await tapWith('files-report.pdf', ['Control']);
      await tapWith('files-video.mov', ['Shift']);
      equal(await text('files-value'), 'notes.txt, report.pdf, video.mov', 'the value after Shift+click from the report to the video');
      equal(await text('files-anchor'), 'report.pdf', 'the anchor stays on the report');
      await tapWith('files-notes.txt', ['Shift']);
      equal(await text('files-value'), 'notes.txt, report.pdf, photo.png', 'the value once the range runs back to the notes');
      await tap('files-replace');
      await tapWith('files-video.mov', ['Shift']);
      equal(await text('files-value'), 'report.pdf, video.mov', 'the value when a range replaces the selection');
    },
  },
  {
    name: 'Selection keeps its anchor when the caller hands the value back in another order',
    async run({ tap, tapWith, text, equal }) {
      await tap('page-selection');
      await tap('files-sorted');
      await tapWith('files-notes.txt', ['Control']);
      await tapWith('files-photo.png', ['Control']);
      equal(await text('files-value'), 'photo.png, notes.txt', 'the value as the caller sorts it');
      equal(await text('files-anchor'), 'photo.png', 'the anchor on the photo');
      await tapWith('files-video.mov', ['Shift']);
      equal(await text('files-value'), 'video.mov, report.pdf, photo.png, notes.txt', 'the value after Shift+click on the video, the range starting at the photo');
    },
  },
  {
    name: 'Selection starts ranges over after a value set from outside, and a change the caller refuses moves no anchor',
    async run({ tap, tapWith, text, equal }) {
      await tap('page-selection');
      await tap('files-notes.txt');
      equal(await text('files-anchor'), 'notes.txt', 'the anchor after a click');
      await tap('files-outside');
      equal(await text('files-value'), 'video.mov', 'the value set from outside');
      equal(await text('files-anchor'), '-', 'no anchor once the value came from outside');
      await tap('files-refuse');
      const changes = await text('files-changes');
      await tap('files-photo.png');
      equal(await text('files-value'), 'video.mov', 'the value after a refused click');
      equal(await text('files-anchor'), '-', 'still no anchor after the refused click');
      equal(await text('files-changes'), changes, 'no change kept');
      await tap('files-refuse');
      await tapWith('files-report.pdf', ['Shift']);
      equal(await text('files-value'), 'video.mov, photo.png, report.pdf', 'the range starts at the file focus was on, the refused click\'s, and keeps the value from outside');
    },
  },
  {
    name: 'Selection with a refused change keeps the anchor it had, so the next range starts there',
    async run({ tap, tapWith, text, equal }) {
      await tap('page-selection');
      await tap('files-photo.png');
      await tap('files-refuse');
      await tapWith('files-video.mov', ['Control']);
      equal(await text('files-value'), 'photo.png', 'the value after a refused Control+click');
      equal(await text('files-anchor'), 'photo.png', 'the anchor stays on the photo');
      await tap('files-refuse');
      await tapWith('files-report.pdf', ['Shift']);
      equal(await text('files-value'), 'photo.png, report.pdf', 'the range from the photo');
    },
  },
  {
    name: 'Selection in single mode chooses with Shift+click, leaves Control+A alone, and Space on the chosen plan clears it',
    async run({ tap, tapWith, key, text, equal }) {
      await tap('page-selection-plans');
      await tapWith('plans-Team', ['Shift']);
      equal(await text('plans-value'), 'Team', 'the plan after Shift+click');
      await key('plans-Team', 'Control+a');
      equal(await text('plans-value'), 'Team', 'the plan after Control+A');
      await key('plans-Team', ' ');
      equal(await text('plans-value'), '', 'the plan after Space on it');
      await key('plans-Team', ' ');
      equal(await text('plans-value'), 'Team', 'the plan after Space again');
    },
  },
  {
    name: 'Selection arrows move focus and the anchor without selecting, so Shift with an arrow extends from where focus is',
    async run({ tap, key, text, focusedId, equal }) {
      await tap('page-selection');
      await tap('files-notes.txt');
      await key('files-notes.txt', 'ArrowDown');
      await key('files-photo.png', 'ArrowDown');
      equal(await focusedId(), 'files-report.pdf', 'focus after two arrows');
      equal(await text('files-value'), 'notes.txt', 'the value after the arrows');
      equal(await text('files-anchor'), 'report.pdf', 'the anchor follows focus');
      await key('files-report.pdf', 'Shift+ArrowDown');
      equal(await text('files-value'), 'notes.txt, report.pdf', 'the value after Shift+Down onto the locked song');
      await key('files-song.mp3', 'Shift+ArrowDown');
      equal(await text('files-value'), 'notes.txt, report.pdf, video.mov', 'the value after Shift+Down onto the video');
      equal(await text('files-anchor'), 'report.pdf', 'the anchor stays where the range started');
    },
  },
  {
    name: 'Selection starts a Shift+click range from the file focus reached by the keyboard',
    async run({ tap, focus, tapWith, text, equal }) {
      await tap('page-selection');
      await focus('files-notes.txt');
      await tapWith('files-report.pdf', ['Shift']);
      equal(await text('files-value'), 'notes.txt, photo.png, report.pdf', 'the range from the file focus entered on to the one Shift+clicked');
      equal(await text('files-anchor'), 'notes.txt', 'the range is anchored where focus entered');
    },
  },
  {
    name: 'Selection gives the Tab stop to a file that is still there when the caller removes the one that held it',
    async run({ tap, evaluate, equal }) {
      await tap('page-selection');
      await tap('files-notes.txt');
      const stops = () => evaluate(`[...document.querySelectorAll('[data-testid="files"] [role=option]')].filter((el) => el.tabIndex === 0).map((el) => el.textContent)`);
      equal(await stops(), ['notes.txt'], 'the clicked file holds the stop');
      await evaluate(`document.querySelector('[data-testid="files-remove-first"]').click()`);
      equal(await stops(), ['photo.png'], 'the first file left holds the stop once the clicked one is removed');
    },
  },
  {
    name: 'Selection Space toggles the focused file once, and Enter changes nothing',
    async run({ tap, key, text, equal }) {
      await tap('page-selection');
      await tap('files-notes.txt');
      const before = Number(await text('files-changes'));
      await key('files-notes.txt', 'ArrowDown');
      await key('files-photo.png', ' ');
      equal(await text('files-value'), 'notes.txt, photo.png', 'the value after Space');
      equal(Number(await text('files-changes')), before + 1, 'one change for one Space');
      await key('files-photo.png', 'Enter');
      equal(await text('files-value'), 'notes.txt, photo.png', 'the value after Enter');
      equal(Number(await text('files-changes')), before + 1, 'no change for Enter');
    },
  },
  {
    name: 'Selection Control+A leaves a locked member selected while it selects the others and clears them',
    async run({ tap, key, text, equal }) {
      await tap('page-selection-members');
      await key('members-Ada Byrne', 'Control+a');
      equal(await text('members-value'), 'Hollis Grant, Ada Byrne, Mira Okafor, Theo Lund', 'the members after Control+A');
      await key('members-Ada Byrne', 'Control+a');
      equal(await text('members-value'), 'Hollis Grant', 'the members after a second Control+A');
    },
  },
  {
    name: 'Selection of 2,000 files selects them all with Control+A and again clears them, and a Shift+click selects the range across them',
    async run({ tap, tapWith, key, text, equal }) {
      await tap('page-selection-large');
      await key('large-file-0', 'Control+a');
      equal(await text('large-count'), '1999', 'the files after Control+A, without the locked one');
      await key('large-file-0', 'Control+a');
      equal(await text('large-count'), '0', 'the files after a second Control+A');
      await tap('large-file-0');
      await tapWith('large-file-1999', ['Shift']);
      equal(await text('large-count'), '1999', 'the files after a Shift+click on the last');
      await tapWith('large-file-1000', ['Shift']);
      equal(await text('large-count'), '1000', 'the files once the range shrinks to the middle');
    },
  },
  {
    name: 'Selection chooses, toggles, extends, selects all and keeps or drops its anchor as upstream\'s createSelection over every sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-selection-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="selection-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 5).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="selection-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[5]) wrong.push(`${row.slice(0, 5).join(' | ')}: ${got[i]} where upstream gives ${row[5]}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Selection pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-selection');
      await tap('files-photo.png');
      equal(await findings(), [], 'findings on the files page');
      equal(await largestText('the selection files page'), [], 'largest text size findings on the files page');
    },
  },
  {
    name: 'WebKit: Selection chooses with a click, toggles with Meta+click and extends with Shift+click',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-selection');
      const value = () => page.locator('[data-testid="files-value"]').textContent();
      await click(page, 'files-notes.txt');
      await click(page, 'files-report.pdf', { modifiers: ['Meta'] });
      equal(await value(), 'notes.txt, report.pdf', 'the value after Meta+click');
      await click(page, 'files-video.mov', { modifiers: ['Shift'] });
      equal(await value(), 'notes.txt, report.pdf, video.mov', 'the value after Shift+click');
    },
  },
];
