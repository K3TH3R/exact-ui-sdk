const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => text.split(pattern).length - 1;

export default [
  {
    name: 'A plain Waterfall bundle carries no header row, axis, ticks or marks, and the waterfall works in it',
    async run({ evaluate, mouseClickOn, focus, keyAtFocus, focusedId, text: textOf, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '--waterfall-start') > 0, count(text, 'treegrid') > 0], [true, true, true], 'the app bundle was read, and it holds the waterfall');
      equal(['--waterfall-tick', '--waterfall-mark', 'columnheader'].map((pattern) => count(text, pattern)), [0, 0, 0], 'the tick and mark variables and the column header role, which the waterfall app\'s bundle check finds in a bundle that holds them');
      await mouseClickOn('requests-indicator-document');
      await focus('requests-row-document');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      equal([await focusedId(), await textOf('heard')], ['requests-row-styles', 'selected styles'], 'the focus and what the caller heard after expanding GET /, ArrowDown and Enter');
    },
  },
];
