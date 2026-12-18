import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('shortcuts-corpus.mjs');
const { pins, src, done } = upstreamTree('shortcuts', checkout);
const { ariaKeyshortcuts, formatShortcut, matchesShortcut } = await import(src('foundation/platform/platform.ts'));
done();

const { pick, chance, int } = seeded(20261130);
const recase = (text) => [...text].map((c) => (chance(0.25) ? (chance(0.5) ? c.toUpperCase() : c.toLowerCase()) : c)).join('');
const MODIFIERS = ['mod', 'cmd', 'command', 'meta', 'ctrl', 'control', 'alt', 'option', 'opt', 'shift'];
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGITS = '0123456789'.split('');
const NAMED = ['esc', 'escape', 'enter', 'return', 'tab', 'space', 'backspace', 'delete', 'del', 'up', 'down', 'left', 'right', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'home', 'end', 'pageup', 'pagedown', 'f1', 'f5', 'f12', 'insert'];
const MARKS = ['/', '.', ',', ';', '[', ']', '=', '-', '`', '?', '\\', "'"];
const SHIFTED = { 1: '!', 2: '@', 3: '#', 4: '$', 5: '%', 6: '^', 7: '&', 8: '*', 9: '(', 0: ')' };
const OPTION = { a: 'å', b: '∫', c: 'ç', d: '∂', e: 'Dead', f: 'ƒ', g: '©', h: '˙', i: 'Dead', j: '∆', k: '˚', l: '¬', m: 'µ', n: '˜', o: 'ø', p: 'π', q: 'œ', r: '®', s: 'ß', t: '†', u: 'Dead', v: '√', w: '∑', x: '≈', y: '¥', z: 'Ω', 1: '¡', 2: '™', 3: '£', 4: '¢', 5: '∞', 6: '§', 7: '¶', 8: '•', 9: 'ª', 0: 'º' };
const CYRILLIC = { a: 'ф', b: 'и', c: 'с', d: 'в', e: 'у', f: 'а', g: 'п', h: 'р', i: 'ш', j: 'о', k: 'л', l: 'д', m: 'ь', n: 'т', o: 'щ', p: 'з', q: 'й', r: 'к', s: 'ы', t: 'е', u: 'г', v: 'м', w: 'ц', x: 'ч', y: 'н', z: 'я' };
const AZERTY = { a: 'q', q: 'a', z: 'w', w: 'z', m: ',' };
const NAMED_EVENT = { esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', tab: 'Tab', space: ' ', backspace: 'Backspace', delete: 'Delete', del: 'Delete', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', f1: 'F1', f5: 'F5', f12: 'F12', insert: 'Insert' };
const MARK_CODE = { '/': 'Slash', '.': 'Period', ',': 'Comma', ';': 'Semicolon', '[': 'BracketLeft', ']': 'BracketRight', '=': 'Equal', '-': 'Minus', '`': 'Backquote', '?': 'Slash', '\\': 'Backslash', "'": 'Quote' };

function shortcutOf() {
  const mods = [];
  for (let k = int(0, 3); k > 0; k -= 1) mods.push(pick(MODIFIERS));
  const key = chance(0.45) ? pick(LETTERS) : chance(0.35) ? pick(DIGITS) : chance(0.6) ? pick(NAMED) : pick(MARKS);
  return { text: [...new Set(mods)].map(recase).concat(recase(key)).join('+'), key: key.toLowerCase() };
}

function eventFor(shortcut, key, apple) {
  const parts = ariaKeyshortcuts(shortcut, apple).split('+');
  const own = { meta: parts.includes('Meta'), ctrl: parts.includes('Control'), alt: parts.includes('Alt'), shift: parts.includes('Shift') };
  const held = chance(0.55) ? own : { meta: chance(0.3), ctrl: chance(0.3), alt: chance(0.25), shift: chance(0.2) };
  let typed;
  let code = '';
  if (/^[a-z]$/.test(key)) {
    code = `Key${key.toUpperCase()}`;
    typed = held.alt && apple && chance(0.6) ? OPTION[key] : chance(0.15) ? CYRILLIC[key] : chance(0.1) && AZERTY[key] ? AZERTY[key] : held.shift ? key.toUpperCase() : key;
    if (chance(0.1)) code = `Key${pick(LETTERS).toUpperCase()}`;
  } else if (/^[0-9]$/.test(key)) {
    code = `Digit${key}`;
    typed = held.shift ? SHIFTED[key] : held.alt && apple && chance(0.6) ? OPTION[key] : key;
  } else if (key in NAMED_EVENT) {
    typed = NAMED_EVENT[key];
    code = typed === ' ' ? 'Space' : typed;
  } else {
    typed = key;
    code = MARK_CODE[key] ?? '';
  }
  if (chance(0.12)) {
    typed = pick([...LETTERS, ...DIGITS, 'Escape', 'Enter', ' ', 'ArrowUp', 'т', 'ñ', 'Dead', '/', 'é']);
    code = pick(['', 'KeyA', 'KeyN', 'Digit1', 'Space', 'Slash', 'Escape']);
  }
  return { key: typed, code, ...held };
}

const rows = [];
const seen = new Set();
const add = (shortcut, apple, event) => {
  const id = JSON.stringify([shortcut, apple, event]);
  if (seen.has(id)) return;
  seen.add(id);
  const keyboardEvent = { key: event.key, code: event.code, metaKey: event.meta, ctrlKey: event.ctrl, altKey: event.alt, shiftKey: event.shift };
  rows.push([shortcut, apple, event.key, event.code, event.meta, event.ctrl, event.alt, event.shift, ariaKeyshortcuts(shortcut, apple), formatShortcut(shortcut, apple), matchesShortcut(keyboardEvent, shortcut, apple)]);
};
const ev = (key, code, held = {}) => ({ key, code, meta: !!held.meta, ctrl: !!held.ctrl, alt: !!held.alt, shift: !!held.shift });
add('mod+n', true, ev('n', 'KeyN', { meta: true }));
add('mod+shift+n', false, ev('N', 'KeyN', { ctrl: true, shift: true }));
add('mod+k', true, ev('k', 'KeyK', { meta: true }));
add('mod+k', false, ev('k', 'KeyK', { meta: true }));
add('mod+k', false, ev('k', 'KeyK', { ctrl: true }));
add('mod+k', true, ev('k', 'KeyK', { ctrl: true }));
add('alt+n', true, ev('˜', 'KeyN', { alt: true }));
add('alt+n', true, ev('Dead', 'KeyN', { alt: true }));
add('alt+1', true, ev('¡', 'Digit1', { alt: true }));
add('mod+n', false, ev('т', 'KeyN', { ctrl: true }));
add('mod+a', false, ev('q', 'KeyA', { ctrl: true }));
add('mod+a', false, ev('a', 'KeyQ', { ctrl: true }));
add('shift+1', false, ev('!', 'Digit1', { shift: true }));
add('mod+backspace', true, ev('Backspace', 'Backspace', { meta: true }));
add('esc', true, ev('Escape', ''));
add('alt+up', true, ev('ArrowUp', '', { alt: true }));
add('ctrl+space', true, ev(' ', 'Space', { ctrl: true }));
add('mod+/', true, ev('/', 'Slash', { meta: true }));
add('mod+n', true, ev('n', 'KeyN', { meta: true, shift: true }));
add('mod+n', true, ev('n', 'KeyN'));
add('mod+n', true, ev('m', 'KeyM', { meta: true }));
add('mod+z', true, ev('z', '', { meta: true }));
add('mod+z', false, ev('z', '', { ctrl: true }));
add('mod+z', false, ev('z', '', { ctrl: true, shift: true }));
for (const [shortcut, apple] of [['mod+shift+n', true], ['alt+n', true], ['delete', true], ['shift+enter', true], ['ctrl+tab', true], ['mod+down', true], ['mod+left', true], ['mod+right', true], ['mod+backspace', false], ['delete', false], ['shift+enter', false], ['esc', false], ['ctrl+tab', false], ['alt+up', false], ['ctrl+space', false], ['option+esc', false], ['cmd+up', false], ['shift+space', true]]) add(shortcut, apple, ev('x', 'KeyX'));
while (rows.length < 700) {
  const apple = chance(0.5);
  const { text, key } = shortcutOf();
  add(text, apple, eventFor(text, key, apple));
}

writeCorpus(mode, 'test/shortcuts/shortcuts-corpus.json', { upstream: pins.upstream, columns: ['shortcut', 'apple', 'key', 'code', 'meta', 'ctrl', 'alt', 'shift', 'ariaKeyshortcuts', 'formatShortcut', 'matchesShortcut'], cases: rows }, 'shortcuts:update');
console.log(`${rows.length} shortcuts and key presses, answered by upstream's ariaKeyshortcuts, formatShortcut and matchesShortcut`);
