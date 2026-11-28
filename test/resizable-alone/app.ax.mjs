const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A plain Resizable group bundle carries no collapse toggle: no collapse reason, no Enter key and no double-click listener',
    async run({ evaluate, attribute, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'step-key') > 0, count(text, '"drag"|`drag`') > 0], [true, true, true], 'the app bundle was read, and it holds the handle');
      equal(['collapse', '`Enter`', '(?<!`contextmenu`,`)dblclick'].map((pattern) => count(text, pattern)), [0, 0, 0], 'the collapse reason, a comparison with the Enter key that collapses and a double-click listener other than the host\'s list of activating events');
      equal(await attribute('split-handle-0', 'aria-valuenow'), '30', 'the handle value');
    },
  },
];
