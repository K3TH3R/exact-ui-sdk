import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./token-input-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 40;
const ID = 'prompt';
const START = 'Summarize [@a.ts](file:src/a.ts) please';
const TWO = '[@a.ts](file:src/a.ts) and [@b.ts](file:src/b.ts)';
const pageOf = (config) => `page-${config.replaceAll(' ', '_')}`;
const open = (t, config) => t.tap(pageOf(config));
const atoms = (t, id = ID) => t.evaluate(`[...document.querySelectorAll('#${id} .exact-atom')].map((a) => [a.dataset.atomSource, a.textContent, a.getAttribute('aria-label')])`);
const source = (t, id = ID) => t.value(id);
const listShown = (t, id = ID) => t.evaluate(`document.getElementById('${id}-content').matches(':popover-open')`);
const optionNames = (t, id = ID) => t.evaluate(`[...document.querySelectorAll('#${id}-list [role="option"]')].map((el) => el.textContent)`);
const CODES = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, a: 65, b: 66, c: 67, i: 73, v: 86, x: 88, y: 89, z: 90, ' ': 32 };
const COMMANDS = { 'Control+a': ['selectAll'], 'Control+c': ['copy'], 'Control+x': ['cut'], 'Control+v': ['paste'], 'Control+z': ['undo'], 'Control+Shift+z': ['redo'], 'Control+Backspace': ['deleteWordBackward'], 'Control+Delete': ['deleteWordForward'] };
const BITS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
const press = async (t, chord) => {
  const parts = chord.split('+');
  const key = parts.pop();
  if (!(key in CODES)) throw new Error(`press: no key code for ${key}`);
  const modifiers = parts.reduce((bits, name) => bits | BITS[name], 0);
  const code = /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : key;
  const text = key === 'Enter' ? '\r' : key === ' ' && !modifiers ? ' ' : undefined;
  const commands = COMMANDS[chord];
  await t.carrierCall('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: CODES[key], modifiers, ...(text ? { text, unmodifiedText: text } : {}), ...(commands ? { commands } : {}) });
  await t.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: CODES[key], modifiers });
  await t.wait(16);
};
const caretAt = async (t, at, id = ID) => {
  await t.focus(id);
  const where = at === 'end' ? (await source(t, id)).length : at;
  await t.select(id, where, where);
};
const typeIn = (t, text) => t.rawType(text);
const statuses = async (t) => [await t.text('last-action'), await t.text('submitted')];

export default [
  {
    name: 'TokenInput editor is a multiline textbox named by its label, with text and each token as one pill named by its label and type',
    async run(t) {
      await open(t, 'menu start');
      const field = await t.ax(ID);
      t.equal([field.role, field.name, field.value, await t.attribute(ID, 'aria-multiline'), await t.attribute(ID, 'aria-placeholder')], ['textbox', 'Prompt', 'Summarize a.ts please', 'true', 'Ask anything'], 'the role, the name, the value read, aria-multiline and the placeholder of the editor');
      t.equal(await atoms(t), [['[@a.ts](file:src/a.ts)', 'a.ts', 'a.ts file']], 'the token pills, their sources, labels and names');
      t.equal([await source(t), await t.text('value')], [START, START], 'the source the editor holds and the caller\'s value');
    },
  },
  {
    name: 'TokenInput tokens it starts with show their labels once and read as buttons named by label and type',
    async run(t) {
      await open(t, 'menu two');
      t.equal(await atoms(t), [['[@a.ts](file:src/a.ts)', 'a.ts', 'a.ts file'], ['[@b.ts](file:src/b.ts)', 'b.ts', 'b.ts file']], 'the two pills');
      const named = (await t.elements()).filter((e) => e.role === 'button' && e.via === 'ancestor' && e.testId === ID).map((e) => e.name);
      t.equal(named, ['a.ts file', 'b.ts file'], 'the buttons inside the editor');
      t.equal(await source(t), TWO, 'the source');
    },
  },
  {
    name: 'TokenInput read-only stays focusable and refuses typing, and a disabled one leaves the Tab order and changes nothing',
    async run(t) {
      await open(t, 'menu readonly start');
      t.equal([await t.attribute(ID, 'aria-readonly'), await t.attribute(ID, 'contenteditable')], ['true', 'false'], 'aria-readonly and contenteditable when read-only');
      await t.focus('before');
      await press(t, 'Tab');
      t.equal(await t.focusedId(), ID, 'focus after Tab from Before onto a read-only input');
      await caretAt(t, 'end');
      await typeIn(t, 'zz');
      await press(t, 'Backspace');
      t.equal([await source(t), await t.text('last-action')], [START, ''], 'the source and the last action after typing and Backspace in a read-only input');
      await t.tap('back');
      await open(t, 'menu disabled start');
      t.equal([await t.attribute(ID, 'aria-disabled'), await t.attribute(ID, 'contenteditable')], ['true', 'false'], 'aria-disabled and contenteditable when disabled');
      await t.focus('before');
      await press(t, 'Tab');
      t.equal(await t.focusedId() === ID, false, 'whether Tab from Before reaches a disabled input');
      await t.focus(ID);
      await typeIn(t, 'zz');
      t.equal([await source(t), await t.text('last-action')], [START, ''], 'the source and the last action after typing at a disabled input');
    },
  },
  {
    name: 'TokenInput shows its placeholder while empty and reports typing with the input-change reason',
    async run(t) {
      await open(t, 'menu');
      t.equal([await t.attribute(ID, 'aria-placeholder'), await source(t)], ['Ask anything', ''], 'the placeholder and the source of an empty input');
      await t.focus('before');
      await press(t, 'Tab');
      t.equal(await t.focusedId(), ID, 'focus after Tab from Before');
      await typeIn(t, 'hi');
      t.equal([await t.text('last-action'), await t.text('count')], ['input-change:hi', '2'], 'the last action and the number of changes after typing hi');
    },
  },
  {
    name: 'TokenInput typing after a token goes after it, and Shift+Enter starts a new line',
    async run(t) {
      await open(t, 'menu start');
      await caretAt(t, 'end');
      await typeIn(t, 'x');
      t.equal(await source(t), `${START}x`, 'the source after typing at the end');
      await t.tap('back');
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, 'one');
      await press(t, 'Shift+Enter');
      await typeIn(t, 'two');
      t.equal([await source(t), await t.text('value'), await t.text('submitted')], ['one\ntwo', 'one\ntwo', ''], 'the source, the caller\'s value and what was submitted after one, Shift+Enter and two');
    },
  },
  {
    name: 'TokenInputMenu typing @ opens the file list in the field, and Enter inserts the chosen file as a token and a space, the choice heard before the change that inserts it',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, 'see @b');
      t.equal([await listShown(t), await optionNames(t), await t.text('open'), await t.text('query')], [true, ['b.ts'], 'true', 'b'], 'the list, its options and the reported opening and query after see @b');
      t.equal(await t.attribute(ID, 'aria-controls'), `${ID}-list`, 'aria-controls while the list is open');
      await press(t, 'Enter');
      t.equal([await source(t), await t.text('last-action'), await t.text('selected'), await listShown(t), await t.text('submitted')], ['see [@b.ts](file:src/b.ts) ', 'item-press:see [@b.ts](file:src/b.ts) ', 'src/b.ts', false, ''], 'the source, the last action, the chosen value, the list and the submission after Enter');
      t.equal(await atoms(t), [['[@b.ts](file:src/b.ts)', 'b.ts', 'b.ts file']], 'the pill the choice made');
      await typeIn(t, 'now');
      t.equal(await source(t), 'see [@b.ts](file:src/b.ts) now', 'the source after typing now');
      t.equal((await t.text('calls')).split(' ').slice(4), ['open:true', 'query:b', 'select:src/b.ts', 'change:item-press', 'change:input-change', 'change:input-change', 'change:input-change'], 'the last callback the caller heard in each action from @ on, in order');
    },
  },
  {
    name: 'TokenInputMenu a press on an option inserts it and keeps focus and the caret in the field',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, '@');
      t.equal(await optionNames(t), ['a.ts', 'b.ts', 'README.md'], 'the options after @');
      await t.tap(`${ID}-option-README.md`);
      t.equal([await source(t), await t.focusedId(), await t.range(ID)], ['[@README.md](file:README.md) ', ID, [29, 29, 'none']], 'the source, the focus and the caret after a press on README.md');
      t.equal(await t.text('last-action'), 'item-press:[@README.md](file:README.md) ', 'the last action after the press');
    },
  },
  {
    name: 'TokenInputMenu a caller that holds the value takes tokens from the menu, keeps typing in order, and Undo takes back the typing',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, 'see @b');
      await press(t, 'Enter');
      await typeIn(t, 'now');
      t.equal([await source(t), await t.text('value')], ['see [@b.ts](file:src/b.ts) now', 'see [@b.ts](file:src/b.ts) now'], 'the source and the caller\'s value after see @b, Enter and now');
      await press(t, 'Control+z');
      t.equal([await source(t), await t.text('value')], ['see [@b.ts](file:src/b.ts) ', 'see [@b.ts](file:src/b.ts) '], 'the source and the caller\'s value after Control+Z');
    },
  },
  {
    name: 'TokenInputMenu Enter in an open list chooses and does not submit, and Enter with the list closed submits',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, '@a');
      await press(t, 'Enter');
      t.equal([await source(t), await t.text('submitted')], ['[@a.ts](file:src/a.ts) ', ''], 'the source and the submission after @a and Enter');
      await press(t, 'Enter');
      t.equal(await t.text('submitted'), '[@a.ts](file:src/a.ts) ', 'the submission after a second Enter');
    },
  },
  {
    name: 'TokenInputMenu Escape closes the list and keeps the text, and a new trigger opens it again',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, '@a');
      await press(t, 'Escape');
      t.equal([await listShown(t), await source(t), await t.focusedId(), await t.text('open')], [false, '@a', ID, 'false'], 'the list, the source, the focus and the reported opening after Escape');
      await typeIn(t, '.');
      t.equal(await listShown(t), false, 'the list after typing on in the dismissed match');
      await typeIn(t, ' @b');
      t.equal([await listShown(t), await optionNames(t)], [true, ['b.ts']], 'the list and its options after a new trigger');
      await press(t, 'Enter');
      t.equal(await source(t), '@a. [@b.ts](file:src/b.ts) ', 'the source after choosing from the reopened list');
    },
  },
  {
    name: 'TokenInput one Backspace after a token removes all of it, and Backspace removes adjacent tokens one by one',
    async run(t) {
      await open(t, 'menu start');
      await caretAt(t, 32);
      await press(t, 'Backspace');
      t.equal([await source(t), await atoms(t), await t.text('last-action')], ['Summarize  please', [], 'input-change:Summarize  please'], 'the source, the pills and the last action after Backspace after the token');
      await t.tap('back');
      await open(t, 'menu adjacent');
      await caretAt(t, 'end');
      await press(t, 'Backspace');
      t.equal((await atoms(t)).map(([, label]) => label), ['a.ts'], 'the pills after one Backspace');
      await press(t, 'Backspace');
      t.equal([await atoms(t), await source(t)], [[], ''], 'the pills and the source after a second Backspace');
    },
  },
  {
    name: 'TokenInput Delete removes the token after the caret',
    async run(t) {
      await open(t, 'menu two');
      await caretAt(t, 0);
      await press(t, 'Delete');
      t.equal(await source(t), ' and [@b.ts](file:src/b.ts)', 'the source after Delete at the start');
    },
  },
  {
    name: 'TokenInput the caret crosses a token with one arrow press each way and can sit between two adjacent tokens',
    async run(t) {
      await open(t, 'menu start');
      await caretAt(t, 'end');
      for (let k = 0; k < 8; k += 1) await press(t, 'ArrowLeft');
      await typeIn(t, 'x');
      t.equal(await source(t), 'Summarize x[@a.ts](file:src/a.ts) please', 'the source after eight ArrowLeft presses and x');
      await press(t, 'ArrowRight');
      await typeIn(t, 'y');
      t.equal(await source(t), 'Summarize x[@a.ts](file:src/a.ts)y please', 'the source after ArrowRight and y');
      await t.tap('back');
      await open(t, 'menu adjacent');
      await caretAt(t, 'end');
      await press(t, 'ArrowLeft');
      await typeIn(t, '+');
      t.equal(await source(t), '[@a.ts](file:src/a.ts)+[@b.ts](file:src/b.ts)', 'the source after ArrowLeft and + between two tokens');
    },
  },
  {
    name: 'TokenInput a click past the final token puts the caret after it',
    async run(t) {
      await open(t, 'menu two');
      const box = await t.boxOf(ID);
      await t.mouseClickAt(box.x + box.width - 8, box.y + 12);
      await typeIn(t, 'z');
      t.equal(await source(t), `${TWO}z`, 'the source after a click at the end of the line and z');
    },
  },
  {
    name: 'TokenInput word deletion stops at a token and removes just the token when it is next, both ways, with and without a menu',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, 'one ');
      await press(t, 'Control+Backspace');
      await t.tap('write-value');
      await caretAt(t, 'end');
      const written = [];
      for (let k = 0; k < 3; k += 1) { await press(t, 'Control+Backspace'); written.push(await source(t)); }
      t.equal(written, ['Written [@b.ts](file:src/b.ts) ', 'Written [@b.ts](file:src/b.ts)', 'Written '], 'the sources after each Control+Backspace at the end of Written b.ts here');
      for (const kind of ['menu', 'plain']) {
        await t.tap('back');
        await open(t, `${kind} word`);
        await caretAt(t, 'end');
        const seen = [];
        for (let k = 0; k < 3; k += 1) { await press(t, 'Control+Backspace'); seen.push(await source(t)); }
        t.equal(seen, ['one [@a.ts](file:src/a.ts)two ', 'one [@a.ts](file:src/a.ts)', 'one '], `${kind}: the sources after each Control+Backspace on one a.ts two three, as upstream's wordBoundary gives them`);
        t.equal(await t.text('last-action'), 'input-change:one ', `${kind}: the last action`);
        await t.tap('back');
        await open(t, `${kind} ahead`);
        await caretAt(t, 4);
        const ahead = [];
        for (let k = 0; k < 2; k += 1) { await press(t, 'Control+Delete'); ahead.push(await source(t)); }
        t.equal(ahead, ['one [@a.ts](file:src/a.ts) three', 'one  three'], `${kind}: the sources after each Control+Delete before two a.ts`);
        await t.tap('back');
        await open(t, `${kind} two`);
        await caretAt(t, 26);
        await press(t, 'Control+Backspace');
        t.equal(await source(t), '[@a.ts](file:src/a.ts)  [@b.ts](file:src/b.ts)', `${kind}: the source after Control+Backspace after and, which a space keeps apart from a.ts`);
      }
    },
  },
  {
    name: 'TokenInput word deletion after an edit its caller refused works on the text the field shows, with and without a menu',
    async run(t) {
      const seen = [];
      for (const kind of ['plain', 'menu']) {
        await open(t, `${kind} refuse near`);
        await caretAt(t, 0);
        await typeIn(t, 'zz');
        await caretAt(t, 'end');
        await press(t, 'Control+Backspace');
        seen.push([await source(t), await t.text('value'), await t.text('last-action')]);
        await t.tap('back');
        await open(t, `${kind} refuse near`);
        await caretAt(t, 0);
        await typeIn(t, 'zz');
        await caretAt(t, 24);
        await press(t, 'Control+Backspace');
        seen.push([await source(t), await t.text('last-action')]);
        await t.tap('back');
      }
      const ended = ['zz[@a.ts](file:src/a.ts)', '[@a.ts](file:src/a.ts)word', 'input-change:zz[@a.ts](file:src/a.ts)'];
      const beside = ['zzword', 'input-change:zzword'];
      t.equal(seen, [ended, beside, ended, beside], 'plain and menu: the source, the caller\'s value and the last action after zz at the start, refused, then Control+Backspace at the end, and the source and the last action after Control+Backspace just after the token');
    },
  },
  {
    name: 'TokenInput a field whose caller loads one prompt of 200 tokens after another takes an edit after each, with and without a menu',
    async run(t) {
      for (const kind of ['plain', 'menu']) {
        await open(t, `${kind} bank`);
        const edits = [];
        for (let k = 0; k < 4; k += 1) {
          if (k) await t.tap('swap');
          await caretAt(t, 'end');
          await typeIn(t, '!');
          edits.push([await t.text('count'), (await t.text('value')).endsWith('!'), (await atoms(t)).length]);
        }
        t.equal([edits, await t.ownErrors()], [[['1', true, 200], ['2', true, 200], ['3', true, 200], ['4', true, 200]], []], `${kind}: the changes, whether the caller holds the edit and the pills after each of four prompts, and the driver's refusals`);
        await t.tap('back');
      }
    },
  },
  {
    name: 'TokenInputMenu word deletion beside a token follows tokenDeletion select and revert as Backspace and Delete do',
    async run(t) {
      const atom = '[@b.ts](file:src/b.ts)';
      const x = TWO.length - atom.length;
      const seen = [];
      for (const mode of ['select', 'revert']) {
        for (const [key, at] of [['Control+Backspace', 'end'], ['Control+Delete', 0]]) {
          await open(t, `menu ${mode} two`);
          await caretAt(t, at);
          await press(t, key);
          seen.push([mode, key, await source(t), ...(mode === 'select' ? (await t.range(ID)).slice(0, 2) : [])]);
          await t.tap('back');
        }
      }
      t.equal(seen, [['select', 'Control+Backspace', TWO, x, TWO.length], ['select', 'Control+Delete', TWO, 0, 22], ['revert', 'Control+Backspace', `${TWO.slice(0, x)}@b.ts`], ['revert', 'Control+Delete', `@a.ts${TWO.slice(22)}`]], 'the source and the selection after a word deletion beside a token in each mode');
      await open(t, 'menu whole two');
      await caretAt(t, 'end');
      await press(t, 'Control+Backspace');
      t.equal(await source(t), TWO.slice(0, x), 'whole: the source after Control+Backspace after a token');
    },
  },
  {
    name: 'TokenInputMenu word deletion that leaves a trigger before the caret lists what the empty query matches',
    async run(t) {
      await open(t, 'menu two');
      await caretAt(t, 0);
      await typeIn(t, '@b');
      t.equal([await listShown(t), await optionNames(t)], [true, ['b.ts']], 'the list on @b');
      await caretAt(t, 1);
      await press(t, 'Control+Delete');
      t.equal([await source(t), await listShown(t), await optionNames(t), await t.text('last-action'), await t.text('query')], [`@${TWO}`, true, ['a.ts', 'b.ts', 'README.md'], `input-change:@${TWO}`, ''], 'the source, the list, its options, the last action and the query after Control+Delete after @');
    },
  },
  {
    name: 'TokenInputMenu deletion modes treat a link of another scheme as text, as the editor draws it',
    async run(t) {
      const seen = [];
      for (const mode of ['whole', 'select', 'revert']) {
        await open(t, `menu ${mode} url`);
        await caretAt(t, 'end');
        const pills = (await atoms(t)).length;
        await press(t, 'Backspace');
        seen.push([pills, await source(t)]);
        await t.tap('back');
      }
      t.equal(seen[1], seen[0], 'select: the pills and the source after Backspace at the end of an https link, as in whole');
      t.equal(seen[2], seen[0], 'revert: the pills and the source after Backspace at the end of an https link, as in whole');
      t.equal(seen[0][0], 0, 'the pills of an https link');
    },
  },
  {
    name: 'TokenInputMenu option IDs are the value as encodeURIComponent writes it, as tokenInputOptionId gives them',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, '@');
      const ids = await t.evaluate(`[...document.querySelectorAll('#${ID}-list [role="option"]')].map((o) => o.id)`);
      t.equal([ids, await t.text('option-id')], [['prompt-option-src%2Fa.ts', 'prompt-option-src%2Fb.ts', 'prompt-option-README.md'], 'prompt-option-src%2Fa.ts'], 'the option IDs and tokenInputOptionId of src/a.ts');
    },
  },
  {
    name: 'TokenInput a selection across part of a token replaces all of it, and text typed before a token moves it along',
    async run(t) {
      const seen = [];
      for (const kind of ['plain', 'menu']) {
        await open(t, `${kind} start`);
        await t.focus(ID);
        await t.select(ID, 4, 14);
        await typeIn(t, 'X');
        seen.push(await source(t));
        await t.tap('back');
        await open(t, `${kind} start`);
        await caretAt(t, 0);
        await typeIn(t, 'Hi ');
        await caretAt(t, START.length - ' please'.length + 3);
        await press(t, 'Backspace');
        seen.push(await source(t));
        await t.tap('back');
      }
      t.equal(seen, ['SummX please', 'Hi Summarize  please', 'SummX please', 'Hi Summarize  please'], 'plain and menu: the source after typing X over Summarize\'s end and part of the token, and after Hi typed before it and Backspace after the token');
    },
  },
  {
    name: 'TokenInputMenu with tokenDeletion select selects a token on the first Backspace and removes it on the second',
    async run(t) {
      await open(t, 'menu select two');
      await caretAt(t, 'end');
      await press(t, 'Backspace');
      t.equal([await t.range(ID).then(([a, b]) => [a, b]), (await atoms(t)).length, await t.text('count')], [[27, 49], 2, '0'], 'the selection, the pills and the changes after the first Backspace');
      await press(t, 'Backspace');
      t.equal([await source(t), await t.text('last-action')], ['[@a.ts](file:src/a.ts) and ', 'input-change:[@a.ts](file:src/a.ts) and '], 'the source and the last action after the second Backspace');
      await caretAt(t, 22);
      await press(t, 'Delete');
      t.equal(await source(t), '[@a.ts](file:src/a.ts)and ', 'the source after Delete with a space after the caret, which it deletes');
      await caretAt(t, 0);
      await press(t, 'Delete');
      await press(t, 'Delete');
      t.equal(await source(t), 'and ', 'the source after Delete twice before the token');
    },
  },
  {
    name: 'TokenInputMenu deletion modes find tokens in the value the caller wrote last, not the one typing left',
    async run(t) {
      await open(t, 'menu select two');
      await t.tap('write-plain');
      await caretAt(t, 22);
      await press(t, 'Backspace');
      t.equal([await source(t), await t.range(ID)], ['abcdefghijklmnopqrstuwxyz and more', [21, 21, 'none']], 'select: the source and selection after Backspace inside plain text the caller wrote over two tokens');
      await t.tap('write-value');
      await caretAt(t, 30);
      await press(t, 'Backspace');
      t.equal([await source(t), await t.range(ID).then(([a, b]) => [a, b])], ['Written [@b.ts](file:src/b.ts) here', [8, 30]], 'select: the source and selection after Backspace after a token the caller wrote');
      await t.tap('back');
      await open(t, 'menu revert two');
      await t.tap('write-plain');
      await caretAt(t, 22);
      await press(t, 'Backspace');
      t.equal([await source(t), await t.text('value'), await t.text('last-action')], ['abcdefghijklmnopqrstuwxyz and more', 'abcdefghijklmnopqrstuwxyz and more', 'input-change:abcdefghijklmnopqrstuwxyz and more'], 'revert: the source, the caller value and the last action after Backspace inside plain text the caller wrote');
    },
  },
  {
    name: 'TokenInputMenu read-only opens no list on Control+Space and inserts nothing on Enter, which submits',
    async run(t) {
      await open(t, 'menu readonly atplain');
      await caretAt(t, 'end');
      await press(t, 'Control+ ');
      const shown = await listShown(t);
      await press(t, 'Enter');
      t.equal([shown, await source(t), await t.text('last-action'), await t.text('open'), await t.text('submitted')], [false, 'see @b', '', '', 'see @b'], 'the list after Control+Space, then the source, the last action, the open callback and the submission after Enter');
    },
  },
  {
    name: 'TokenInputMenu with tokenDeletion revert turns a token back into its trigger and label, and the list opens on it',
    async run(t) {
      await open(t, 'menu revert');
      await t.focus(ID);
      await typeIn(t, '@b');
      await press(t, 'Enter');
      await press(t, 'Backspace');
      await press(t, 'Backspace');
      t.equal([await source(t), await listShown(t), await optionNames(t), await t.text('last-action')], ['@b.ts', true, ['b.ts'], 'input-change:@b.ts'], 'the source, the list, its options and the last action after Backspace twice');
      await press(t, 'Enter');
      t.equal(await source(t), '[@b.ts](file:src/b.ts) ', 'the source after choosing again');
    },
  },
  {
    name: 'TokenInputMenu Undo and Redo step through edits, a token insertion on its own',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await typeIn(t, 'see ');
      await typeIn(t, '@b');
      await press(t, 'Enter');
      t.equal(await source(t), 'see [@b.ts](file:src/b.ts) ', 'the source after the choice');
      await press(t, 'Control+z');
      t.equal([await source(t), await t.text('last-action')], ['see @b', 'undo:see @b'], 'the source and the last action after Control+Z');
      await press(t, 'Control+Shift+z');
      t.equal([await source(t), await t.text('last-action')], ['see [@b.ts](file:src/b.ts) ', 'redo:see [@b.ts](file:src/b.ts) '], 'the source and the last action after Control+Shift+Z');
    },
  },
  {
    name: 'TokenInput Undo brings back a removed token',
    async run(t) {
      await open(t, 'menu start');
      await caretAt(t, 32);
      await press(t, 'Backspace');
      await press(t, 'Control+z');
      t.equal([await atoms(t), await source(t), await t.text('last-action')], [[['[@a.ts](file:src/a.ts)', 'a.ts', 'a.ts file']], START, `undo:${START}`], 'the pills, the source and the last action after Control+Z');
      await typeIn(t, '!');
      t.equal(await source(t), 'Summarize [@a.ts](file:src/a.ts)! please', 'the source after typing on after Undo');
    },
  },
  {
    name: 'TokenInput copies its tokens as codec text into plain text, and pasting that text back makes tokens',
    async run(t) {
      await open(t, 'menu two');
      await t.focus(ID);
      await press(t, 'Control+a');
      await press(t, 'Control+c');
      await t.focus('scratch');
      await press(t, 'Control+v');
      t.equal(await t.value('scratch'), TWO, 'the plain textarea after pasting what the token input copied');
      await press(t, 'Control+a');
      await press(t, 'Control+c');
      await t.focus(ID);
      await press(t, 'Control+a');
      await press(t, 'Control+x');
      t.equal([await atoms(t), await t.text('last-action')], [[], 'cut:'], 'the pills and the last action after cutting everything');
      await press(t, 'Control+v');
      t.equal([(await atoms(t)).map(([, label]) => label), await source(t), await t.text('last-action')], [['a.ts', 'b.ts'], TWO, `paste:${TWO}`], 'the pills, the source and the last action after pasting back');
      await typeIn(t, '!');
      t.equal(await source(t), `${TWO}!`, 'the source after typing on after pasting tokens the field showed before');
    },
  },
  {
    name: 'TokenInput copy writes the codec text as plain text',
    async run(t) {
      await open(t, 'menu start');
      await t.focus(ID);
      await t.select(ID, 0, START.length);
      const data = await t.evaluate(`(() => { const event = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true }); document.getElementById('${ID}').dispatchEvent(event); return [event.clipboardData.getData('text/plain'), event.clipboardData.getData('text/html')]; })()`);
      t.equal(data, [START, ''], 'the plain text and the HTML a copy writes');
    },
  },
  {
    name: 'TokenInput Enter submits the codec text, and with mod+enter Enter breaks the line and Control+Enter submits',
    async run(t) {
      await open(t, 'menu start');
      await caretAt(t, 'end');
      await press(t, 'Enter');
      t.equal([await t.text('submitted'), await source(t)], [START, START], 'the submission and the source after Enter');
      await t.tap('back');
      await open(t, 'menu modenter');
      await t.focus(ID);
      await typeIn(t, 'a');
      await press(t, 'Enter');
      await typeIn(t, 'b');
      t.equal(await t.text('submitted'), '', 'the submission after Enter with mod+enter');
      await press(t, 'Control+Enter');
      await press(t, 'Shift+Control+Enter');
      t.equal([await t.text('submitted'), await source(t)], ['a\nb', 'a\nb'], 'the submission and the source after Control+Enter and Shift+Control+Enter');
      await t.tap('back');
      await open(t, 'menu nosubmit');
      await t.focus(ID);
      await typeIn(t, 'a');
      await press(t, 'Enter');
      await typeIn(t, 'b');
      t.equal([await t.text('submitted'), await source(t)], ['', 'a\nb'], 'the submission and the source with no shortcut');
    },
  },
  {
    name: 'TokenInput Enter while an input method composes does not submit',
    async run(t) {
      await open(t, 'menu');
      await t.focus(ID);
      await t.compose('に');
      await press(t, 'Enter');
      await t.insertText('日本');
      t.equal([await t.text('submitted'), (await source(t)).includes('日本')], ['', true], 'the submission and the committed text');
      t.equal(await t.text('last-action'), `input-change:${await source(t)}`, 'the last action once the input method commits');
      await caretAt(t, 'end');
      await typeIn(t, 'x');
      t.equal(await t.text('last-action'), `input-change:${await source(t)}`, 'the last action once typing follows the composition');
    },
  },
  {
    name: 'TokenInput without a menu does not submit on Enter while an input method composes',
    async run(t) {
      await open(t, 'plain');
      await t.focus(ID);
      await t.compose('に');
      await press(t, 'Enter');
      await t.insertText('日本');
      t.equal([await t.text('submitted'), (await source(t)).includes('日本')], ['', true], 'the submission and the committed text');
    },
  },
  {
    name: 'TokenInput draws plain text as Markdown, hiding the markers of emphasis and code while the caret is elsewhere, and keeps them in the value',
    async run(t) {
      await open(t, 'plain md');
      await t.focus(ID);
      await typeIn(t, 'say *hi* and `x` ok');
      await t.focus('before');
      const shown = await t.evaluate(`document.getElementById('${ID}').innerText`);
      t.equal([await source(t), shown], ['say *hi* and `x` ok', 'say hi and x ok'], 'the source, and the text shown with the caret elsewhere');
    },
  },
  {
    name: 'TokenInput callers whose actions are named text, key, value, next, item, index, e, id, open, query, sizes, top and left build and hear every callback',
    async run(t) {
      await open(t, 'names');
      await t.focus(ID);
      await typeIn(t, '@b');
      t.equal(await t.text('heard'), 'query:b', 'the query heard');
      await t.tap(`${ID}-option-src%2Fb.ts`);
      t.equal([await t.text('value'), await t.text('heard')], ['[@b.ts](file:src/b.ts) ', 'select:src/b.ts'], 'the value and the choice heard after a press on b.ts');
      await press(t, 'Enter');
      t.equal(await t.text('heard'), 'submit:[@b.ts](file:src/b.ts) ', 'the submission heard');
      await typeIn(t, '@');
      await t.focus('back');
      t.equal(await t.text('heard'), 'open:false', 'the list closing heard as focus leaves');
      await caretAt(t, 'end', 'second');
      await typeIn(t, 'x');
      await press(t, 'Enter');
      t.equal([await t.text('value'), await t.text('heard')], ['[@b.ts](file:src/b.ts) @x', 'plain:[@b.ts](file:src/b.ts) @x'], 'the value and the submission heard after typing and Enter in the plain field');
      const fields = [];
      for (const field of ['third', 'fourth', 'fifth']) {
        await caretAt(t, 'end', field);
        await typeIn(t, 'y');
        const change = await t.text('heard');
        await press(t, 'Enter');
        fields.push([change, await t.text('heard')]);
      }
      t.equal(fields, [['uncontrolled:y', 'uncontrolled submit:y'], ['fourth:y', 'fourth submit:'], ['fifth:y', 'fifth submit:']], 'the change and the submission heard from the uncontrolled field and the two fields whose callers keep no value');
    },
  },
  {
    name: 'TokenInput a value its caller writes shows at once and reports no change',
    async run(t) {
      await open(t, 'menu');
      await t.tap('write-value');
      t.equal([await source(t), (await atoms(t)).map(([, label]) => label), await t.text('count'), await t.text('last-action')], ['Written [@b.ts](file:src/b.ts) here', ['b.ts'], '0', ''], 'the source, the pills, the number of changes and the last action after the caller writes a value');
      await t.tap('back');
      await open(t, 'plain');
      await t.tap('write-value');
      t.equal([await source(t), await t.text('count')], ['Written [@b.ts](file:src/b.ts) here', '0'], 'the plain input after the caller writes a value');
    },
  },
  {
    name: 'TokenInput a caller that refuses edits leaves them showing, hears each once, and takes a later one whole',
    async run(t) {
      await open(t, 'plain refuse start');
      await caretAt(t, 'end');
      await typeIn(t, 'xy');
      t.equal([await t.text('value'), await source(t), await t.text('count'), await t.text('last-action')], [START, `${START}xy`, '2', `input-change:${START}xy`], 'the caller\'s value, the source, the changes and the last action after refused typing');
      await t.tap('accept');
      await caretAt(t, 'end');
      await typeIn(t, 'z');
      t.equal([await t.text('value'), await t.text('count')], [`${START}xyz`, '3'], 'the caller\'s value and the changes once it accepts');
      await t.tap('back');
      await open(t, 'menu refuse');
      await t.focus(ID);
      await typeIn(t, '@a');
      await press(t, 'Enter');
      t.equal([await source(t), await t.text('value'), await t.text('last-action')], ['[@a.ts](file:src/a.ts) ', '', 'item-press:[@a.ts](file:src/a.ts) '], 'the source, the caller\'s value and the last action after a refused choice');
      await t.tap('accept');
      await caretAt(t, 'end');
      await typeIn(t, 'q');
      t.equal([await t.text('value'), (await atoms(t)).map(([, label]) => label)], ['[@a.ts](file:src/a.ts) q', ['a.ts']], 'the caller\'s value and the pill once it accepts');
    },
  },
  {
    name: 'TokenInput without a menu opens no list for @, removes tokens whole and submits on Enter',
    async run(t) {
      await open(t, 'plain start');
      await caretAt(t, 'end');
      await typeIn(t, ' @a');
      t.equal([await t.count('[role="listbox"]'), await t.text('last-action')], [0, `input-change:${START} @a`], 'the lists on the page and the last action after @a');
      await caretAt(t, 32);
      await press(t, 'Backspace');
      t.equal(await source(t), 'Summarize  please @a', 'the source after Backspace after the token');
      await press(t, 'Enter');
      t.equal(await t.text('submitted'), 'Summarize  please @a', 'the submission after Enter');
      await press(t, 'Control+b');
      t.equal(await source(t), 'Summarize  please @a', 'the source after Control+B, which formats nothing');
    },
  },
  {
    name: 'UncontrolledTokenInput starts at its default value, keeps what is typed and reports each change',
    async run(t) {
      await open(t, 'uncontrolled start');
      t.equal(await atoms(t), [['[@a.ts](file:src/a.ts)', 'a.ts', 'a.ts file']], 'the pills it starts with');
      await caretAt(t, 'end');
      await typeIn(t, '!');
      await caretAt(t, 32);
      await press(t, 'Backspace');
      await press(t, 'Control+z');
      t.equal([await source(t), await t.text('last-action'), (await atoms(t)).map(([, label]) => label)], [`${START}!`, `undo:${START}!`, ['a.ts']], 'the source, the last action and the pills after typing, Backspace and Undo');
      await press(t, 'Enter');
      t.equal(await t.text('submitted'), `${START}!`, 'the submission after Enter');
    },
  },
  {
    name: 'TokenInput two on one page keep their own values, and every ID the parts name resolves once',
    async run(t) {
      await open(t, 'twice');
      await caretAt(t, 'end', 'first');
      await typeIn(t, ' @b');
      await press(t, 'Enter');
      await caretAt(t, 'end', 'second');
      await typeIn(t, '!');
      t.equal([await t.text('first-value'), await t.text('second-value')], ['One [@a.ts](file:src/a.ts) [@b.ts](file:src/b.ts) ', 'Two [@b.ts](file:src/b.ts)!'], 'the two values');
      const found = await t.evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); const named = [...document.querySelectorAll('[aria-labelledby], [aria-controls], [aria-activedescendant]')].flatMap((e) => ['aria-labelledby', 'aria-controls', 'aria-activedescendant'].flatMap((a) => (e.getAttribute(a) ?? '').split(' ').filter(Boolean))); return [ids.filter((v, i) => ids.indexOf(v) < i), named.filter((id) => !document.getElementById(id)), [...document.querySelectorAll('a[href^="#"]')].length]; })()`);
      t.equal(found, [[], [], 0], 'IDs used twice, IDs named and missing, and fragment links');
    },
  },
  {
    name: 'TokenInput page has no layout finding at the largest text size, with tokens and with its list open',
    async run(t) {
      await open(t, 'menu two roomy');
      t.equal(await t.largestText('the token input with two tokens'), [], 'largest text size findings with two tokens');
      await caretAt(t, 'end');
      await typeIn(t, ' @');
      t.equal(await listShown(t), true, 'the list before measuring');
      t.equal(await t.largestText('the token input with its list open'), [], 'largest text size findings with the list open');
    },
  },
  {
    name: 'TokenInput codec reads and writes text as upstream\'s fromText, toText and toLabel do, and word deletion removes what upstream\'s wordBoundary gives, over every case in the recorded corpus',
    async run(t) {
      await t.tap('page-corpus');
      const answers = [];
      for (let k = 0; k < CORPUS.cases.length; k += CHUNK) {
        const chunk = CORPUS.cases.slice(k, k + CHUNK);
        await t.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="token-input-corpus"]'), ${JSON.stringify(chunk.map(([input]) => input).join('\u001e'))})`);
        const found = await t.evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        answers.push(...found);
      }
      const mismatches = CORPUS.cases.map(([input, expected], i) => [input, expected, answers[i]]).filter(([, expected, answer]) => expected !== answer).map(([input, expected, answer]) => `${JSON.stringify(input)} gave ${JSON.stringify(answer)}, expected ${JSON.stringify(expected)}`);
      t.equal(mismatches.slice(0, 5), [], `cases that differ from upstream, of ${CORPUS.cases.length} (${mismatches.length} in all)`);
    },
  },
  {
    name: 'TokenInputMenu inserts a chosen file as a token, keeps typing after it and removes it with one Backspace in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('menu'));
      await w.focus(page, ID);
      await page.keyboard.type('see @b');
      await page.waitForTimeout(150);
      const listed = () => page.evaluate(() => (document.getElementById('prompt-content').matches(':popover-open') ? [...document.querySelectorAll('#prompt-list [role="option"]')].map((el) => el.textContent) : null));
      w.equal(await listed(), ['b.ts'], 'the files after see @b');
      await w.key(page, 'Enter');
      await page.keyboard.type('now');
      await page.waitForTimeout(150);
      const pills = () => page.evaluate(() => [...document.querySelectorAll('#prompt .exact-atom')].map((a) => [a.textContent, a.getAttribute('aria-label')]));
      w.equal([await page.evaluate(() => document.getElementById('prompt').value), await pills(), await w.focusedId(page)], ['see [@b.ts](file:src/b.ts) now', [['b.ts', 'b.ts file']], ID], 'the source, the pills and the focus after Enter and now');
      for (let k = 0; k < 5; k += 1) await w.key(page, 'Backspace');
      w.equal([await page.evaluate(() => document.getElementById('prompt').value), await pills()], ['see ', []], 'the source and the pills after five Backspace presses');
      await w.key(page, 'Enter');
      w.equal(await page.locator('[data-testid="submitted"]').textContent(), 'see ', 'the submission after Enter');
    },
  },
];
