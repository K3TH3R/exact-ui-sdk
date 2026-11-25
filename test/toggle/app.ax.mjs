import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./toggle-corpus.json', import.meta.url), 'utf8'));
const ALIGN = { Left: 'alignment-toggle-left', Center: 'alignment-toggle-center', Right: 'alignment-toggle-right' };
const FORMAT = { Bold: 'formatting-toggle-bold', Italic: 'formatting-toggle-italic', Underline: 'formatting-toggle-underline', Strikethrough: 'formatting-toggle-strikethrough' };

const pressedStates = (attribute, ids) => Promise.all(ids.map((id) => attribute(id, 'aria-pressed')));
const intoGroup = async ({ tap, focus, keyAtPage, focusedId, equal }, page = 'page-toggle') => {
  await tap(page);
  await focus('bookmark');
  await keyAtPage('Tab');
  equal(await focusedId(), ALIGN.Left, 'the focus after Tab from Bookmark');
};
const rawKey = async (carrierCall, key) => {
  const codes = { ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37], ' ': ['Space', 32] };
  const [code, windowsVirtualKeyCode] = codes[key];
  await carrierCall('Input.dispatchKeyEvent', { type: key === ' ' ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode, ...(key === ' ' ? { text: ' ' } : {}) });
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
};

export default [
  {
    name: 'Toggle starts unpressed',
    async run({ tap, one, attribute, equal }) {
      await tap('page-toggle');
      equal([await one('button', 'Bookmark', EXACT), await attribute('bookmark', 'aria-pressed')], ['bookmark', 'false'], 'the button named Bookmark and its aria-pressed');
    },
  },
  {
    name: 'Toggle presses on a click and unpresses on a second, keeping its name and reporting each to its caller',
    async run({ tap, mouseClickOn, one, attribute, lastAction, equal }) {
      await tap('page-toggle');
      await mouseClickOn('bookmark');
      equal([await one('button', 'Bookmark', EXACT), await attribute('bookmark', 'aria-pressed'), await lastAction()], ['bookmark', 'true', 'bookmark: on'], 'the button named Bookmark, its aria-pressed and the last action after a click');
      await mouseClickOn('bookmark');
      equal([await attribute('bookmark', 'aria-pressed'), await lastAction()], ['false', 'bookmark: off'], 'aria-pressed and the last action after a second click');
    },
  },
  {
    name: 'Toggle Space and Enter each press a focused toggle',
    async run({ tap, focus, keyAtFocus, attribute, equal }) {
      await tap('page-toggle');
      await focus('bookmark');
      await keyAtFocus(' ');
      equal(await attribute('bookmark', 'aria-pressed'), 'true', 'aria-pressed after Space');
      await keyAtFocus('Enter');
      equal(await attribute('bookmark', 'aria-pressed'), 'false', 'aria-pressed after Enter');
    },
  },
  {
    name: 'Toggle can start pressed',
    async run({ tap, attribute, equal }) {
      await tap('page-toggle-pressed');
      equal(await attribute('bookmark', 'aria-pressed'), 'true', 'aria-pressed at first');
    },
  },
  {
    name: 'Toggle whose caller refuses the change stays unpressed after a click',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle-cancel-bookmark');
      await mouseClickOn('bookmark');
      equal([await attribute('bookmark', 'aria-pressed'), await lastAction()], ['false', ''], 'aria-pressed and the last action after a click');
    },
  },
  {
    name: 'ToggleGroup is a named group whose caller\'s value presses its toggle',
    async run({ tap, one, visible, attribute, equal }) {
      await tap('page-toggle');
      const group = await one('group', 'Text alignment', EXACT);
      equal([group, await visible(group), await pressedStates(attribute, Object.values(ALIGN))], ['alignment', true, ['true', 'false', 'false']], 'the group, whether it shows, and Left, Center and Right pressed');
    },
  },
  {
    name: 'ToggleGroup single: pressing a toggle unpresses the others and reports the new value',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle');
      await mouseClickOn(ALIGN.Center);
      equal([await pressedStates(attribute, Object.values(ALIGN)), await lastAction()], [['false', 'true', 'false'], 'alignment: center'], 'Left, Center and Right pressed, and the last action');
    },
  },
  {
    name: 'ToggleGroup single: pressing the pressed toggle unpresses it',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle');
      await mouseClickOn(ALIGN.Left);
      equal([await pressedStates(attribute, Object.values(ALIGN)), await lastAction()], [['false', 'false', 'false'], 'alignment: none'], 'Left, Center and Right pressed, and the last action');
    },
  },
  {
    name: 'ToggleGroup whose caller refuses pressing Right keeps Left, and still takes Center',
    async run({ tap, mouseClickOn, attribute, equal }) {
      await tap('page-toggle-cancel-right');
      await mouseClickOn(ALIGN.Right);
      equal(await pressedStates(attribute, Object.values(ALIGN)), ['true', 'false', 'false'], 'Left, Center and Right pressed after a click on Right');
      await mouseClickOn(ALIGN.Center);
      equal(await pressedStates(attribute, Object.values(ALIGN)), ['false', 'true', 'false'], 'Left, Center and Right pressed after a click on Center');
    },
  },
  {
    name: 'ToggleGroup multiple: pressing toggles adds them to the value and pressing again removes them',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle');
      await mouseClickOn(FORMAT.Italic);
      equal([await pressedStates(attribute, [FORMAT.Bold, FORMAT.Italic]), await lastAction()], [['true', 'true'], 'formatting: bold, italic'], 'Bold and Italic pressed, and the last action');
      await mouseClickOn(FORMAT.Bold);
      equal([await attribute(FORMAT.Bold, 'aria-pressed'), await lastAction()], ['false', 'formatting: italic'], 'Bold pressed, and the last action');
    },
  },
  {
    name: 'ToggleGroup disabled toggle cannot be pressed',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle');
      await mouseClickOn(FORMAT.Strikethrough);
      equal([await attribute(FORMAT.Strikethrough, 'aria-pressed'), await lastAction()], ['false', ''], 'Strikethrough pressed, and the last action');
    },
  },
  {
    name: 'ToggleGroup disabled presses nothing',
    async run({ tap, mouseClickOn, attribute, lastAction, equal }) {
      await tap('page-toggle-disabled');
      await mouseClickOn(FORMAT.Italic);
      equal([await pressedStates(attribute, [FORMAT.Italic, FORMAT.Bold]), await lastAction()], [['false', 'true'], ''], 'Italic and Bold pressed, and the last action');
    },
  },
  {
    name: 'ToggleGroup Tab moves into the group once and out of it, and Shift+Tab comes back',
    async run(s) {
      await intoGroup(s);
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), FORMAT.Bold, 'the focus after Tab from Left');
      await s.keyAtPage('Shift+Tab');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after Shift+Tab from Bold');
    },
  },
  {
    name: 'ToggleGroup has one toggle with tabindex 0, and the group itself has none',
    async run(s) {
      await intoGroup(s);
      s.equal([await s.count('[data-testid="alignment"] [tabindex="0"]'), await s.attribute('alignment', 'tabindex')], [1, null], 'the toggles with tabindex 0 in Text alignment, and the group\'s tabindex');
    },
  },
  {
    name: 'ToggleGroup ArrowRight and ArrowLeft move focus without pressing',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('ArrowRight');
      s.equal([await s.focusedId(), ...(await pressedStates(s.attribute, [ALIGN.Center, ALIGN.Left]))], [ALIGN.Center, 'false', 'true'], 'the focus, Center pressed and Left pressed after ArrowRight');
      await s.keyAtFocus('ArrowLeft');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowLeft');
    },
  },
  {
    name: 'ToggleGroup focus wraps at both ends',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('ArrowLeft');
      s.equal(await s.focusedId(), ALIGN.Right, 'the focus after ArrowLeft from Left');
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowRight from Right');
    },
  },
  {
    name: 'ToggleGroup Home and End move to the first and last toggles',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('End');
      s.equal(await s.focusedId(), ALIGN.Right, 'the focus after End');
      await s.keyAtFocus('Home');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after Home');
    },
  },
  {
    name: 'ToggleGroup ArrowUp and ArrowDown do nothing in a horizontal group',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('ArrowDown');
      await s.keyAtFocus('ArrowUp');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowDown and ArrowUp');
    },
  },
  {
    name: 'ToggleGroup Space and Enter press the focused toggle',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Center, 'the focus after ArrowRight');
      await s.keyAtFocus(' ');
      s.equal(await pressedStates(s.attribute, [ALIGN.Center, ALIGN.Left]), ['true', 'false'], 'Center and Left pressed after Space');
      await s.keyAtFocus('ArrowRight');
      await s.keyAtFocus('Enter');
      s.equal(await pressedStates(s.attribute, [ALIGN.Right, ALIGN.Center]), ['true', 'false'], 'Right and Center pressed after ArrowRight and Enter');
    },
  },
  {
    name: 'ToggleGroup toggle takes focus when a script clicks it, which focuses no button, as Safari\'s click does not',
    async run(s) {
      await s.tap('page-toggle');
      await s.focus('toggle-before');
      await s.evaluate(`document.querySelector('[data-testid="${ALIGN.Center}"]').click()`);
      s.equal([await s.attribute(ALIGN.Center, 'aria-pressed'), await s.focusedId()], ['true', ALIGN.Center], 'Center pressed and the focus after a script click on Center');
    },
  },
  {
    name: 'ToggleGroup Tab returns to the toggle focused last',
    async run(s) {
      await intoGroup(s);
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Center, 'the focus after ArrowRight');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), FORMAT.Bold, 'the focus after Tab');
      await s.keyAtPage('Shift+Tab');
      s.equal(await s.focusedId(), ALIGN.Center, 'the focus after Shift+Tab');
    },
  },
  {
    name: 'ToggleGroup keys pressed without waiting still land',
    async run(s) {
      await intoGroup(s);
      await rawKey(s.carrierCall, 'ArrowRight');
      await rawKey(s.carrierCall, 'ArrowRight');
      await rawKey(s.carrierCall, ' ');
      await s.wait(0);
      s.equal([await s.focusedId(), await s.attribute(ALIGN.Right, 'aria-pressed')], [ALIGN.Right, 'true'], 'the focus and Right pressed after ArrowRight, ArrowRight and Space with no waits');
    },
  },
  {
    name: 'ToggleGroup leaves an arrow key with Alt to the browser',
    async run(s) {
      await intoGroup(s);
      await s.keyAtPage('Alt+ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after Alt+ArrowRight');
    },
  },
  {
    name: 'ToggleGroup with loop off stops the arrows at the ends',
    async run(s) {
      await s.tap('page-toggle-loop-off');
      await s.focus(ALIGN.Left);
      await s.keyAtFocus('ArrowLeft');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowLeft from Left');
      await s.keyAtFocus('End');
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Right, 'the focus after End and ArrowRight');
    },
  },
  {
    name: 'ToggleGroup vertical moves with ArrowDown and ArrowUp, and not ArrowRight',
    async run(s) {
      await s.tap('page-toggle-vertical');
      await s.focus(ALIGN.Left);
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowRight');
      await s.keyAtFocus('ArrowDown');
      s.equal(await s.focusedId(), ALIGN.Center, 'the focus after ArrowDown');
      await s.keyAtFocus('ArrowUp');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowUp');
    },
  },
  {
    name: 'ToggleGroup in a right-to-left layout moves to the next toggle with ArrowLeft and back with ArrowRight',
    async run(s) {
      await s.tap('page-toggle-rtl');
      await s.focus(ALIGN.Left);
      await s.keyAtFocus('ArrowLeft');
      s.equal(await s.focusedId(), ALIGN.Center, 'the focus after ArrowLeft');
      await s.keyAtFocus('ArrowRight');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after ArrowRight');
    },
  },
  {
    name: 'ToggleGroup in a right-to-left layout still goes to the first and last toggles with Home and End',
    async run(s) {
      await s.tap('page-toggle-rtl');
      await s.focus(ALIGN.Left);
      await s.keyAtFocus('End');
      s.equal(await s.focusedId(), ALIGN.Right, 'the focus after End');
      await s.keyAtFocus('Home');
      s.equal(await s.focusedId(), ALIGN.Left, 'the focus after Home');
    },
  },
  {
    name: 'ToggleGroup Tab lands on the pressed toggle the first time',
    async run(s) {
      await s.tap('page-toggle-alignment-right');
      await s.focus('bookmark');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), ALIGN.Right, 'the focus after Tab from Bookmark');
    },
  },
  {
    name: 'ToggleGroup disabled toggle stays reachable with the arrow keys, says it is disabled and ignores Space',
    async run(s) {
      await s.tap('page-toggle');
      await s.focus(FORMAT.Bold);
      await s.keyAtFocus('End');
      s.equal([await s.focusedId(), await s.attribute(FORMAT.Strikethrough, 'aria-disabled'), (await s.ax(FORMAT.Strikethrough)).states.disabled], [FORMAT.Strikethrough, 'true', true], 'the focus, its aria-disabled and whether Chrome exposes it disabled after End');
      await s.keyAtFocus(' ');
      s.equal([await s.attribute(FORMAT.Strikethrough, 'aria-pressed'), await s.lastAction()], ['false', ''], 'Strikethrough pressed and the last action after Space');
    },
  },
  {
    name: 'ToggleGroup disabled keeps its tab stop and says each toggle is disabled',
    async run(s) {
      await s.tap('page-toggle-disabled');
      await s.focus(ALIGN.Right);
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await s.attribute(FORMAT.Bold, 'aria-disabled')], [FORMAT.Bold, 'true'], 'the focus and Bold\'s aria-disabled after Tab from Right');
    },
  },
  {
    name: 'ToggleGroup with deselectable off keeps the pressed toggle pressed until another replaces it',
    async run(s) {
      await s.tap('page-toggle-not-deselectable');
      await s.mouseClickOn(ALIGN.Left);
      s.equal([await s.attribute(ALIGN.Left, 'aria-pressed'), await s.lastAction()], ['true', ''], 'Left pressed and the last action after a click on Left');
      await s.mouseClickOn(ALIGN.Center);
      s.equal(await pressedStates(s.attribute, [ALIGN.Center, ALIGN.Left]), ['true', 'false'], 'Center and Left pressed after a click on Center');
    },
  },
  {
    name: 'ToggleGroup reports pressed values in the order the toggles appear',
    async run(s) {
      await s.tap('page-toggle');
      await s.mouseClickOn(FORMAT.Underline);
      await s.mouseClickOn(FORMAT.Italic);
      s.equal(await s.lastAction(), 'formatting: bold, italic, underline', 'the last action after Underline and then Italic');
    },
  },
  {
    name: 'ToggleGroup keeps values that no toggle has at the end of the value it reports',
    async run({ tap, mouseClickOn, lastAction, equal }) {
      await tap('page-toggle-stray');
      await mouseClickOn(FORMAT.Bold);
      equal(await lastAction(), 'formatting: bold, underline, gone', 'the last action after Bold, from a value of gone and underline');
    },
  },
  {
    name: 'ToggleGroup follows its caller\'s value set from outside it',
    async run(s) {
      await s.tap('page-toggle');
      await s.press('button', 'Clear formatting', EXACT);
      s.equal([await s.attribute(FORMAT.Bold, 'aria-pressed'), await s.lastAction()], ['false', 'formatting: none'], 'Bold pressed and the last action after Clear formatting');
    },
  },
  {
    name: 'ToggleGroup groups are named, and toggles are named by their text',
    async run({ tap, one, visible, equal }) {
      await tap('page-toggle');
      const found = [await one('group', 'Text alignment', EXACT), await one('group', 'Text formatting', EXACT), await one('button', 'Bookmark', EXACT)];
      equal([found, await Promise.all(found.map(visible))], [['alignment', 'formatting', 'bookmark'], [true, true, true]], 'the groups and Bookmark, and whether each shows');
    },
  },
  {
    name: 'ToggleGroup page exposes Bookmark, the alignment group, a separator and the formatting group with their pressed and disabled states, in order',
    async run({ tap, elements, equal }) {
      await tap('page-toggle');
      const found = [];
      for (const element of await elements()) {
        if (['button', 'group', 'separator'].includes(element.role)) found.push(`${element.role}${element.name ? ` ${element.name}` : ''}${element.states.pressed ? ' [pressed]' : ''}${element.states.disabled ? ' [disabled]' : ''}`);
      }
      equal(found, ['button Before', 'button Bookmark', 'group Text alignment', 'button Left [pressed]', 'button Center', 'button Right', 'separator', 'group Text formatting', 'button Bold [pressed]', 'button Italic', 'button Underline', 'button Strikethrough [disabled]', 'button After', 'button Clear formatting'], 'the accessibility tree, in order');
    },
  },
  ...[['at rest', 'page-toggle', null], ['with toggles pressed', 'page-toggle', 'pressed'], ['in vertical groups', 'page-toggle-vertical', null], ['in a disabled group', 'page-toggle-disabled', null], ['with focus on a disabled toggle', 'page-toggle', 'end']].map(([state, page, step]) => ({
    name: `ToggleGroup page ${state} has no findings`,
    async run({ tap, mouseClickOn, focus, keyAtFocus, focusedId, attribute, findings, equal }) {
      await tap(page);
      if (step === 'pressed') {
        await mouseClickOn('bookmark');
        await mouseClickOn(FORMAT.Italic);
        equal(await attribute(FORMAT.Italic, 'aria-pressed'), 'true', 'Italic pressed');
      }
      if (step === 'end') {
        await focus(FORMAT.Bold);
        await keyAtFocus('End');
        equal(await focusedId(), FORMAT.Strikethrough, 'the focus after End');
      }
      equal(await findings(), [], 'findings');
    },
  })),
  {
    name: 'ToggleGroup used from the keyboard: Tab reaches Bookmark unpressed, Space presses it, Tab reaches Left pressed, ArrowRight reaches Center unpressed, Tab reaches Bold pressed',
    async run(s) {
      await s.tap('page-toggle');
      await s.focus('toggle-before');
      const at = async () => { const id = await s.focusedId(); const node = await s.ax(id); return `${node.role} ${node.name} ${node.states.pressed ? 'pressed' : 'not pressed'}`; };
      await s.keyAtPage('Tab');
      s.equal(await at(), 'button Bookmark not pressed', 'after Tab from Before');
      await s.keyAtFocus(' ');
      s.equal(await at(), 'button Bookmark pressed', 'after Space');
      await s.keyAtPage('Tab');
      s.equal(await at(), 'button Left pressed', 'after Tab');
      await s.keyAtFocus('ArrowRight');
      s.equal(await at(), 'button Center not pressed', 'after ArrowRight');
      await s.keyAtPage('Tab');
      s.equal(await at(), 'button Bold pressed', 'after Tab');
    },
  },
  {
    name: 'Toggle kitchen-sink cards each press and unpress, refuse what their callers refuse and follow their controlled buttons, rendered under a for',
    async run({ tap, evaluate, mouseClickOn, attribute, text, equal }) {
      await tap('page-toggle-kitchen-sink');
      const toggles = await evaluate(`[...document.querySelectorAll('[data-testid="toggle-kitchen"] button[aria-pressed]')].map((el) => el.dataset.testid)`);
      let pressed = 0;
      for (const toggle of toggles) {
        const before = await attribute(toggle, 'aria-pressed');
        const card = toggle.replace(/-(toggle|group-toggle-.*)$/, '');
        const blocked = (await attribute(toggle, 'aria-disabled')) === 'true' || card.endsWith('-cancel') || (card === 'ks-group-not-deselectable' && before === 'true');
        await evaluate(`document.querySelector('[data-testid="${toggle}"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn(toggle);
        pressed += 1;
        const after = blocked ? before : before === 'true' ? 'false' : 'true';
        equal(await attribute(toggle, 'aria-pressed'), after, `${toggle} after a click`);
      }
      const click = async (id) => { await evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center' })`); await mouseClickOn(id); };
      equal([toggles.length, pressed], [36, 36], 'the toggles in the cards, and how many were pressed');
      await click('ks-group-controlled-group-toggle-italic');
      equal(await text('ks-group-controlled-state'), 'bold, underline', 'the controlled group\'s value as its caller shows it, after every toggle was pressed once and Italic again');
      await click('ks-group-controlled-clear');
      equal([await text('ks-group-controlled-state'), await attribute('ks-group-controlled-group-toggle-bold', 'aria-pressed')], ['none', 'false'], 'the controlled group\'s value and Bold after Clear');
      await click('ks-toggle-controlled-clear');
      equal([await text('ks-toggle-controlled-state'), await attribute('ks-toggle-controlled-toggle', 'aria-pressed')], ['not pressed', 'false'], 'the controlled toggle after Clear');
    },
  },
  {
    name: 'Toggle disabled is natively disabled and ignores a click, and with focusableWhenDisabled stays focusable, says it is disabled and ignores Space',
    async run({ tap, mouseClickOn, focus, keyAtFocus, focusedId, attribute, equal }) {
      await tap('page-toggle-kitchen-sink');
      const read = (testId) => Promise.all(['type', 'disabled', 'aria-disabled', 'aria-pressed'].map((name) => attribute(testId, name)));
      await mouseClickOn('ks-toggle-disabled-toggle');
      equal(await read('ks-toggle-disabled-toggle'), ['button', '', 'true', 'false'], 'type, disabled, aria-disabled and aria-pressed of the disabled toggle after a click');
      await focus('ks-toggle-focusable-disabled-toggle');
      await keyAtFocus(' ');
      equal([await focusedId(), ...(await read('ks-toggle-focusable-disabled-toggle'))], ['ks-toggle-focusable-disabled-toggle', 'button', null, 'true', 'false'], 'the focus, and type, disabled, aria-disabled and aria-pressed of the focusable disabled toggle after Space');
    },
  },
  {
    name: 'ToggleGroup focus, tab stop, pressed toggles and reported values follow upstream\'s toggle group, and toggleGroupSet its setValue, over every event sequence in the recorded corpus',
    async run({ tap, evaluate, mouseClickOn, keyAtFocus, focus, equal }) {
      await tap('page-toggle-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="toggle-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 3).join(';')).join('\n'))})`);
      await evaluate(`addEventListener('keydown', (event) => { window.__prevented = event.defaultPrevented; })`);
      const read = (i) => evaluate(`(() => {
        const row = document.querySelector('[data-testid="corpus-${i}"]');
        const value = (el) => decodeURIComponent(el.dataset.testid.slice('corpus-${i}-toggle-'.length));
        const active = document.activeElement;
        return [
          document.querySelector('[data-testid="corpus-${i}-asks"]').textContent,
          document.querySelector('[data-testid="corpus-${i}-last"]').textContent,
          active && row.contains(active) && active.dataset.testid?.startsWith('corpus-${i}-toggle-') ? value(active) : '',
          [...row.querySelectorAll('[tabindex="0"]')].map(value).join('+'),
          [...row.querySelectorAll('[aria-pressed="true"]')].map(value).join('+'),
          window.__prevented ? '1' : '0',
        ];
      })()`);
      const mismatches = [];
      for (const [i, row] of CORPUS.cases.entries()) {
        const expected = row[4].split(',');
        let asks = '0';
        const got = [];
        for (const event of row[3].split(',')) {
          const [kind, name, mods = ''] = event.split('/');
          await evaluate('window.__prevented = false');
          if (kind === 'tab') await evaluate(`document.querySelector('[data-testid="corpus-${i}"] [tabindex="0"]')?.focus()`);
          else if (kind === 'set') await evaluate(`document.querySelector('[data-testid="corpus-${i}-set"]').click()`);
          else if (kind === 'leave') await focus('corpus-outside');
          else if (kind === 'p') {
            const id = `corpus-${i}-toggle-${encodeURIComponent(name)}`;
            await evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center' })`);
            await mouseClickOn(id);
          } else {
            const key = name === 'Space' ? ' ' : name;
            const chord = { S: 'Shift', A: 'Alt', C: 'Control', M: 'Meta' }[mods];
            await keyAtFocus(chord ? `${chord}+${key}` : key);
          }
          const [count, last, focused, stop, pressed, prevented] = await read(i);
          got.push([count !== asks ? last : '-', focused, stop, pressed, kind === 'k' ? prevented : '0'].join('/'));
          asks = count;
        }
        if (got.join(',') !== expected.join(',')) mismatches.push(`${row.slice(0, 4).join(';')} gave ${got.join(',')}, expected ${row[4]}`);
      }
      equal(mismatches, [], `event sequences whose steps differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'ToggleGroup page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-toggle');
      equal(await largestText('the toggle page'), [], 'largest text size findings on the toggle page');
    },
  },
  {
    name: 'Toggle kitchen-sink page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-toggle-kitchen-sink');
      equal(await largestText('the toggle kitchen-sink page'), [], 'largest text size findings on the toggle kitchen-sink page');
    },
  },
  {
    name: 'WebKit: toggle group takes focus on a click, moves with the arrow keys and presses on Space',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-toggle');
      const pressed = (id) => page.locator(`[data-testid="${id}"]`).getAttribute('aria-pressed');
      await click(page, ALIGN.Center);
      equal([await pressed(ALIGN.Center), await focusedId(page)], ['true', ALIGN.Center], 'Center and the focus after a click');
      await key(page, 'ArrowRight');
      equal(await focusedId(page), ALIGN.Right, 'the focus after ArrowRight');
      await key(page, ' ');
      equal([await pressed(ALIGN.Right), await pressed(ALIGN.Center)], ['true', 'false'], 'Right and Center after Space');
    },
  },
];
