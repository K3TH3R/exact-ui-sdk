const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A TimeInput bundle carries no calendar date logic',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '`minute`') > 0], [true, true], 'the app bundle was read, and it holds the component');
      equal(['%400==0', '=9999;'].map((pattern) => count(text, pattern)), [0, 0], 'leap year tests, and the largest year');
    },
  },
];
