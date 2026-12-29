import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./shortcuts-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 100;
const BITS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const HELD = { alt: ['Alt', 'AltLeft', 18], ctrl: ['Control', 'ControlLeft', 17], meta: ['Meta', 'MetaLeft', 91], shift: ['Shift', 'ShiftLeft', 16] };

async function chord(carrierCall, key, code, held = []) {
  const modifiers = held.reduce((bits, name) => bits | BITS[name], 0);
  for (const name of held) await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: HELD[name][0], code: HELD[name][1], windowsVirtualKeyCode: HELD[name][2], modifiers });
  await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, modifiers });
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers });
  for (const name of [...held].reverse()) await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: HELD[name][0], code: HELD[name][1], windowsVirtualKeyCode: HELD[name][2], modifiers: 0 });
}

async function heard({ carrierCall, wait, text }, key, code, held) {
  await chord(carrierCall, key, code, held);
  await wait(16);
  return { key: await text('heard-key'), apple: (await text('heard-apple')).split(' ').filter(Boolean), other: (await text('heard-other')).split(' ').filter(Boolean) };
}

async function shortcutsPage(t) {
  await t.tap('page-shortcuts');
  await t.tap('shortcut-field');
}

async function pressAtField(t, key, code, held) {
  await t.tap('native-field');
  await chord(t.carrierCall, key, code, held);
  await t.wait(16);
  return Number(await t.text('search-presses'));
}

async function layerCounts(t, key, code) {
  await chord(t.carrierCall, key, code, ['ctrl']);
  await t.wait(16);
  return t.text('layers-counts');
}

async function sameChordCounts(t, key, code) {
  await chord(t.carrierCall, key, code, ['ctrl']);
  await t.wait(16);
  return t.text('same-chord-counts');
}

const TYPED = { find: ['k', 'KeyK', ['ctrl']], palette: ['P', 'KeyP', ['ctrl', 'shift']], slash: ['/', 'Slash', []], shiftG: ['G', 'KeyG', ['shift']], altN: ['n', 'KeyN', ['alt']], escape: ['Escape', 'Escape', []] };

async function typedAt(t, where, names) {
  for (const name of names) {
    if (where) await t.tap(where);
    else await t.evaluate('document.activeElement?.blur(), true');
    await chord(t.carrierCall, ...TYPED[name]);
  }
  await t.wait(16);
  return t.text('typing-counts');
}

export default [
  {
    name: 'Shortcuts formatShortcut shows glyphs on Apple platforms, with modifiers in Apple order ⌃⌥⇧⌘',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal((await text('labels-apple')).split(' '), ['⇧⌘N', '⌘N', '⌥N', '⌘⌫', '⌦', '⇧↩', '⎋', '⌃⇥', '⌥↑', '⌘↓', '⌘←', '⌘→', '⌃␣'], 'labels of mod+shift+n, mod+n, alt+n, mod+backspace, delete, shift+enter, esc, ctrl+tab, alt+up, mod+down, mod+left, mod+right and ctrl+space on an Apple platform');
    },
  },
  {
    name: 'Shortcuts formatShortcut shows readable names joined by + on other platforms',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal((await text('labels-other')).split(' '), ['Ctrl+N', 'Ctrl+Backspace', 'Del', 'Shift+Enter', 'Esc', 'Ctrl+Tab', 'Alt+Up', 'Ctrl+Space'], 'labels of mod+n, mod+backspace, delete, shift+enter, esc, ctrl+tab, alt+up and ctrl+space elsewhere');
    },
  },
  {
    name: 'Shortcuts formatShortcut wraps its text in a left-to-right isolate',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal((await text('labels-isolated')).split(' '), ['\u2066⌘N\u2069', '\u2066Ctrl+N\u2069'], 'the labels of mod+n on an Apple platform and elsewhere, with their isolates');
    },
  },
  {
    name: 'Shortcuts ariaKeyshortcuts writes standard key names, and exactShortcut keeps mod for Exact to resolve',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal((await text('aria-examples')).split(' '), ['Meta+Backspace', 'Alt+Escape', 'Meta+ArrowUp', 'Shift+Space'], 'ariaKeyshortcuts of mod+backspace on an Apple platform, option+esc, cmd+up elsewhere and shift+space on an Apple platform');
      equal((await text('exact-examples')).split(' '), ['Mod+Shift+N', 'Meta+K', 'Alt+Escape'], 'exactShortcut of mod+shift+n, cmd+k and option+esc');
    },
  },
  {
    name: 'Shortcuts formatShortcut shows a sequence with spaces, ariaKeyshortcuts leaves it out, and matchesShortcut never matches a sequence on a single press',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal(await text('sequence-examples'), 'G I|G I||Meta+I|false|true', 'sequence hint, ariaKeyshortcuts omitting sequences, and single-press matching');
    },
  },
  {
    name: 'Shortcuts shortcutApple reads this Linux Chromium as another platform, through Exact\'s own formatShortcut',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts');
      equal(await text('this-platform'), 'false Control+K Ctrl+K', 'shortcutApple, and mod+k\'s chord and label for it');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches a letter by the key it types, whatever its case',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, 'n', 'KeyN', ['meta'])).apple, ['mod+n'], 'shortcuts an Apple platform hears from Command+N');
      t.equal((await heard(t, 'N', 'KeyN', ['ctrl', 'shift'])).other, ['mod+shift+n'], 'shortcuts another platform hears from Control+Shift+N typing N');
    },
  },
  {
    name: 'Shortcuts matchesShortcut takes mod as Command on Apple platforms and as Control elsewhere, not both',
    async run(t) {
      await shortcutsPage(t);
      const command = await heard(t, 'k', 'KeyK', ['meta']);
      t.equal([command.apple.includes('mod+k'), command.other.includes('mod+k')], [true, false], 'mod+k on an Apple platform and elsewhere, from Command+K');
      const control = await heard(t, 'k', 'KeyK', ['ctrl']);
      t.equal([control.apple.includes('mod+k'), control.other.includes('mod+k')], [false, true], 'mod+k on an Apple platform and elsewhere, from Control+K');
    },
  },
  {
    name: 'Shortcuts functions called with a platform that reads the caller\'s own k keep their own key names apart from it',
    async run(t) {
      await shortcutsPage(t);
      await heard(t, 'k', 'KeyK', ['meta']);
      t.equal(await t.text('heard-spelled'), 'Meta+K ⌘K true', 'mod+k spelled, labelled and matched for a platform the key handler\'s k chose');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches Option shortcuts on a Mac by the physical key',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, '˜', 'KeyN', ['alt'])).apple, ['alt+n'], 'an Apple platform hearing Option+N typing ˜');
      t.equal((await heard(t, 'Dead', 'KeyN', ['alt'])).apple, ['alt+n'], 'an Apple platform hearing Option+N as a dead key');
      t.equal((await heard(t, '¡', 'Digit1', ['alt'])).apple, ['alt+1'], 'an Apple platform hearing Option+1 typing ¡');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches another alphabet\'s letter by the physical key',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, 'т', 'KeyN', ['ctrl'])).other, ['mod+n'], 'another platform hearing Control with the Russian т on the N key');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches a Latin letter by what it types, so another layout keeps its letters',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, 'q', 'KeyA', ['ctrl'])).other.includes('mod+a'), false, 'mod+a from AZERTY\'s Q in QWERTY\'s A place');
      t.equal((await heard(t, 'a', 'KeyQ', ['ctrl'])).other.includes('mod+a'), true, 'mod+a from AZERTY\'s A in QWERTY\'s Q place');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches a shifted digit by the physical key',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, '!', 'Digit1', ['shift'])).other, ['shift+1'], 'another platform hearing Shift+1 typing !');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches other keys by name, with their aliases',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, 'Backspace', 'Backspace', ['meta'])).apple, ['mod+backspace'], 'Command+Backspace on an Apple platform');
      t.equal((await heard(t, 'Escape', '', [])).apple, ['esc'], 'Escape on an Apple platform');
      t.equal((await heard(t, 'ArrowUp', '', ['alt'])).apple, ['alt+up'], 'Option+ArrowUp on an Apple platform');
      t.equal((await heard(t, ' ', 'Space', ['ctrl'])).apple, ['ctrl+space'], 'Control+Space on an Apple platform');
      t.equal((await heard(t, '/', 'Slash', ['meta'])).apple, ['mod+/'], 'Command+/ on an Apple platform');
    },
  },
  {
    name: 'Shortcuts matchesShortcut needs exactly the shortcut\'s modifiers and key',
    async run(t) {
      await shortcutsPage(t);
      t.equal((await heard(t, 'n', 'KeyN', ['meta', 'shift'])).apple, ['mod+shift+n'], 'an Apple platform hearing Command+Shift+N');
      t.equal((await heard(t, 'n', 'KeyN', [])).apple, [], 'an Apple platform hearing N alone');
      t.equal((await heard(t, 'm', 'KeyM', ['meta'])).apple, [], 'an Apple platform hearing Command+M');
    },
  },
  {
    name: 'Shortcuts matchesShortcut matches mod+z per platform, and not with Shift held',
    async run(t) {
      await t.tap('page-shortcuts');
      t.equal((await t.text('undo-examples')).split(' '), ['true', 'true', 'false'], 'mod+z from Command+Z on an Apple platform, Control+Z elsewhere and Control+Shift+Z elsewhere');
      await t.tap('shortcut-field');
      const undo = await heard(t, 'z', 'KeyZ', ['ctrl']);
      t.equal([undo.apple.includes('mod+z'), undo.other.includes('mod+z')], [false, true], 'mod+z on an Apple platform and elsewhere, from Control+Z');
      t.equal((await heard(t, 'Z', 'KeyZ', ['ctrl', 'shift'])).other.includes('mod+z'), false, 'mod+z elsewhere from Control+Shift+Z');
    },
  },
  {
    name: 'Shortcuts ariaKeyshortcuts, formatShortcut and matchesShortcut answer as upstream\'s over every shortcut and key press in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-shortcuts-corpus');
      const wrong = [];
      const yes = (b) => (b ? '1' : '0');
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        const lines = chunk.map(([shortcut, apple, key, code, meta, ctrl, alt, shift]) => [shortcut, yes(apple), key, code, yes(meta), yes(ctrl), yes(alt), yes(shift)].join('\u001f'));
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="shortcuts-corpus"]'), ${JSON.stringify(lines.join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="shortcuts-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from row ${at}`);
        chunk.forEach((row, i) => {
          const expected = [row[8], row[9], yes(row[10])].join('\u001f');
          if (got[i] !== expected) wrong.push(`${JSON.stringify(row.slice(0, 8))} gave ${JSON.stringify(got[i])}, expected ${JSON.stringify(expected)}`);
        });
      }
      equal(wrong, [], `rows whose answers differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Shortcuts trigger with no chord takes no key press, and Exact writes no chord for it',
    async run(t) {
      await t.tap('page-shortcuts-native');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="search-trigger"]').getAttribute('aria-keyshortcuts') || ''`), '', 'the trigger\'s aria-keyshortcuts');
      t.equal(await pressAtField(t, 'k', 'KeyK', ['ctrl']), 0, 'presses after Control+K');
    },
  },
  {
    name: 'Shortcuts trigger takes its chord once a render gives it, the new one once a render changes it, and none once a render drops it',
    async run(t) {
      await t.tap('page-shortcuts-native');
      await t.tap('give-chord');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="search-trigger"]').getAttribute('aria-keyshortcuts')`), 'Control+K', 'the chord Exact resolves for mod+k on Linux');
      t.equal(await pressAtField(t, 'k', 'KeyK', ['ctrl']), 1, 'presses after Control+K');
      await t.tap('change-chord');
      t.equal(await pressAtField(t, 'k', 'KeyK', ['ctrl']), 1, 'presses after Control+K once the chord is mod+j');
      t.equal(await pressAtField(t, 'j', 'KeyJ', ['ctrl']), 2, 'presses after Control+J');
      await t.tap('drop-chord');
      t.equal(await pressAtField(t, 'j', 'KeyJ', ['ctrl']), 2, 'presses after Control+J once the chord is dropped');
    },
  },
  {
    name: 'Shortcuts trigger the page removes takes its chord no more, and takes it again once shown',
    async run(t) {
      await t.tap('page-shortcuts-native');
      await t.tap('give-chord');
      await t.tap('toggle-trigger');
      t.equal(await pressAtField(t, 'k', 'KeyK', ['ctrl']), 0, 'presses after Control+K with the trigger removed');
      await t.tap('toggle-trigger');
      t.equal(await pressAtField(t, 'k', 'KeyK', ['ctrl']), 1, 'presses after Control+K with the trigger back');
    },
  },
  {
    name: 'Shortcuts Exact\'s formatShortcut shows an exactShortcut chord in this platform\'s notation',
    async run({ tap, text, equal }) {
      await tap('page-shortcuts-native');
      equal(await text('exact-cap'), 'Ctrl+Shift+O', 'formatShortcut(exactShortcut("mod+shift+o")) on Linux');
    },
  },
  {
    name: 'Shortcuts trigger takes its chord on the page until a modal opens, then only in the frontmost modal and the popovers above it',
    async run(t) {
      await t.tap('page-shortcuts-layers');
      t.equal(await layerCounts(t, 'k', 'KeyK'), '1 0 0 0 0', 'counts after Control+K with no modal open, as the page\'s shortcut runs');
      await t.tap('layers-open-outer');
      t.equal(await layerCounts(t, 'k', 'KeyK'), '1 0 0 0 0', 'counts after Control+K with the dialog open, as the page\'s shortcut waits behind it');
      t.equal(await layerCounts(t, 'j', 'KeyJ'), '1 0 1 0 0', 'counts after Control+J, the dialog\'s own shortcut');
      await t.tap('layers-open-above');
      t.equal(await layerCounts(t, 'o', 'KeyO'), '1 0 1 1 0', 'counts after Control+O, a shortcut in a popover opened above the dialog');
      await t.evaluate(`document.querySelector('[data-testid="layers-above"]').hidePopover(), true`);
      await t.tap('layers-open-inner');
      t.equal(await layerCounts(t, 'j', 'KeyJ'), '1 0 1 1 0', 'counts after Control+J with the inner dialog open, as the outer dialog\'s shortcut waits behind it');
      t.equal(await layerCounts(t, 'l', 'KeyL'), '1 0 1 1 1', 'counts after Control+L, the inner dialog\'s own shortcut');
    },
  },
  {
    name: 'Shortcuts trigger in a closed popover takes no chord, and takes it once the popover opens',
    async run(t) {
      await t.tap('page-shortcuts-layers');
      t.equal(await layerCounts(t, 'p', 'KeyP'), '0 0 0 0 0', 'counts after Control+P with the popover closed but in the page');
      t.equal(await t.evaluate(`!!document.querySelector('[data-testid="layers-popover-trigger"]')`), true, 'the closed popover\'s trigger is in the page');
      await t.tap('layers-open-popover');
      t.equal(await layerCounts(t, 'p', 'KeyP'), '0 1 0 0 0', 'counts after Control+P with the popover open');
    },
  },
  {
    name: 'Shortcuts trigger in an open popover takes a chord the page also binds only while the page gives its own trigger none',
    async run(t) {
      await t.tap('page-shortcuts-same-chord');
      t.equal(await sameChordCounts(t, 'k', 'KeyK'), '1 0 0 0', 'counts after Control+K with the popover closed, as the page\'s trigger runs');
      await t.tap('same-both-open');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="same-both-popover"]').matches(':popover-open')`), true, 'whether the popover holding the same chord is open');
      t.equal(await sameChordCounts(t, 'k', 'KeyK'), '1 1 0 0', 'counts after Control+K with that popover open: Exact runs the topmost layer trigger');
      await t.evaluate(`document.querySelector('[data-testid="same-both-popover"]').hidePopover(), true`);
      await t.wait(16);
      t.equal(await sameChordCounts(t, 'j', 'KeyJ'), '1 1 1 0', 'counts after Control+J with the recipe\'s popover closed, as the page\'s trigger runs');
      await t.tap('same-recipe-trigger');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="same-recipe-page"]').getAttribute('aria-keyshortcuts') || ''`), '', 'the page trigger\'s chord while the recipe\'s popover is open');
      t.equal(await sameChordCounts(t, 'j', 'KeyJ'), '1 1 1 1', 'counts after Control+J with the recipe\'s popover open, as the popover\'s trigger runs');
      await t.evaluate(`document.querySelector('[data-testid="same-recipe-content"]').hidePopover(), true`);
      await t.wait(16);
      t.equal(await sameChordCounts(t, 'j', 'KeyJ'), '1 1 2 1', 'counts after Control+J once the recipe\'s popover closed, as the page\'s trigger runs again');
    },
  },
  {
    name: 'Shortcuts trigger takes Control chords in a text field and no plain key but Escape, and drops Alt chords there',
    async run(t) {
      await t.tap('page-shortcuts-typing');
      const names = ['find', 'palette', 'slash', 'shiftG', 'altN', 'escape'];
      t.equal(await typedAt(t, 'typing-text', names), '1 1 0 0 0 1', 'counts after Control+K, Control+Shift+P, /, Shift+G, Alt+N and Escape in a text field: Exact drops Alt+N, which upstream runs, and runs Escape, which upstream leaves to the field');
      t.equal(await typedAt(t, 'typing-button', names), '2 2 1 1 1 2', 'counts after the same on a button, where every one runs');
    },
  },
  {
    name: "Shortcuts trigger's plain key runs on a button and on the page, not in a text, search or multi-line field, in editable content, nor on a checkbox",
    async run(t) {
      await t.tap('page-shortcuts-typing');
      t.equal(await typedAt(t, 'typing-text', ['slash']), '0 0 0 0 0 0', 'counts after / in a text field');
      t.equal(await typedAt(t, 'typing-search', ['slash']), '0 0 0 0 0 0', 'counts after / in a search field');
      t.equal(await typedAt(t, 'typing-area', ['slash']), '0 0 0 0 0 0', 'counts after / in a multi-line field');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="typing-editable"]').isContentEditable`), true, 'whether the formatted field is editable content');
      t.equal(await typedAt(t, 'typing-editable', ['slash']), '0 0 0 0 0 0', 'counts after / in editable content');
      t.equal(await typedAt(t, 'typing-check', ['slash']), '0 0 1 0 0 0', 'counts after / on a checkbox, where Exact runs the shortcut as upstream does');
      t.equal(await typedAt(t, 'typing-button', ['slash']), '0 0 2 0 0 0', 'counts after / on a button');
      t.equal(await typedAt(t, null, ['slash']), '0 0 3 0 0 0', 'counts after / with nothing focused');
    },
  },
  {
    name: 'Shortcuts trigger runs once for a held key, and takes its repeats',
    async run(t) {
      await t.tap('page-shortcuts-typing');
      await t.tap('typing-button');
      await t.evaluate(`window.addEventListener('keydown', e => { if (e.repeat) setTimeout(() => { window.__shortcutRepeats = (window.__shortcutRepeats ?? []).concat(e.defaultPrevented); }); }, true), true`);
      const modifiers = BITS.ctrl;
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: HELD.ctrl[0], code: HELD.ctrl[1], windowsVirtualKeyCode: HELD.ctrl[2], modifiers });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'k', code: 'KeyK', modifiers });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'k', code: 'KeyK', modifiers, autoRepeat: true });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'k', code: 'KeyK', modifiers, autoRepeat: true });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'k', code: 'KeyK', modifiers });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: HELD.ctrl[0], code: HELD.ctrl[1], windowsVirtualKeyCode: HELD.ctrl[2], modifiers: 0 });
      await t.wait(16);
      t.equal(await t.text('typing-counts'), '1 0 0 0 0 0', 'counts after Control+K held through two repeats');
      t.equal(await t.evaluate('window.__shortcutRepeats ?? []'), [true, true], 'whether each repeat was prevented: Exact takes them, where upstream leaves a repeat to the page for a shortcut that does not opt into it');
    },
  },
  {
    name: 'Shortcuts pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-shortcuts');
      equal(await findings(), [], 'findings on the shortcuts page');
      equal(await largestText('the shortcuts page'), [], 'largest text size findings on the shortcuts page');
    },
  },
  {
    name: 'WebKit: shortcuts match Control+K in a field, and an exactShortcut trigger takes it',
    engine: 'webkit',
    async run({ pageAt, click, key, focus, equal }) {
      const page = await pageAt('page-shortcuts');
      await click(page, 'shortcut-field');
      await key(page, 'Control+k');
      equal(await page.locator('[data-testid="heard-other"]').textContent(), 'mod+k', 'shortcuts another platform hears from Control+K');
      const native = await pageAt('page-shortcuts-native');
      await click(native, 'give-chord');
      await focus(native, 'native-field');
      await key(native, 'Control+k');
      equal(await native.locator('[data-testid="search-presses"]').textContent(), '1', 'presses after Control+K');
    },
  },
];
