const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A plain Calendar bundle carries no range Escape check and no state for ignored hovers',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, '`Escape`') > 0], [true, true], 'the app bundle was read, and it holds the component');
      equal(['===`Escape`;.{0,85}?\\[3\\]!==``', 'idle#'].map((pattern) => count(text, pattern)), [0, 0], 'range Escape checks that read the anchor, and idle state');
    },
  },
];
