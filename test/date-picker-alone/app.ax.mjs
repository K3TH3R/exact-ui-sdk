const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A plain DatePicker bundle carries no range commit, no preset buttons or preset closing, no Clear receiver and no AM or PM editing',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '`input-commit`') > 0, count(text, '`item-press`') > 0], [true, true, true], 'the app bundle was read, and it holds the component');
      equal(['`both`', '`one`', 'aria-pressed', 'preset-press', 'clear-press', '[!=]==`insertReplacementText`', '[!=]==`dayPeriod`', '!==`pm`'].map((pattern) => count(text, pattern)), [0, 0, 0, 0, 0, 0, 0, 0], 'range commits, preset buttons and their closing reason, a Clear receiver, comparisons with dayPeriod and choices of PM');
    },
  },
];
