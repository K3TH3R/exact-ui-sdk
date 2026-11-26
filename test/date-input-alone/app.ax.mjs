const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A date-only DateInput bundle carries no AM or PM editing',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '`month`') > 0], [true, true], 'the app bundle was read, and it holds the component');
      equal(['[!=]==`dayPeriod`', '!==`pm`'].map((pattern) => count(text, pattern)), [0, 0], 'comparisons with dayPeriod, and choices of PM');
    },
  },
];
