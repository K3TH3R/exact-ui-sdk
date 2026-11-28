const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, part) => text.split(part).length - 1;
const BS = '\\';

export default [
  {
    name: 'A plain TokenInput bundle carries no suggestion list, no menu insertion or deletion modes, and no codec reader or writer',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '`input-change`') > 0, count(text, 'mention:') > 0], [true, true, true], 'the app bundle was read, and it holds the component');
      equal(['`item-press`', 'showPopover', '`setSelectionRange`', '`revert`', `\`${BS}\`,\`${BS}${BS}\``, '/1024'].map((part) => count(text, part)), [0, 0, 0, 0, 0, 0], 'the menu\'s choice reason, the popover command, the selection command by name, the revert mode, the codec writer\'s escape and the codec reader\'s scan');
      equal(count(text, 'setRangeText') > 0, true, 'the word deletion\'s range command, which a plain TokenInput holds');
    },
  },
];
