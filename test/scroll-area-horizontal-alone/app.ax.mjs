const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A plain HorizontalScrollArea bundle carries no vertical scrollbar, no corner and no end following',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'strip-thumb-x') > 0, count(text, 'scroll-area-thumb-width') > 0], [true, true, true], 'the app bundle was read, and it holds the component');
      equal(['strip-scrollbar-y', 'strip-track-y', 'strip-thumb-y', 'strip-corner', 'scroll-area-thumb-height', 'scroll-area-overflow-y', 'scroll-area-corner-width', 'scrollFollowEnd'].map((pattern) => count(text, pattern)), [0, 0, 0, 0, 0, 0, 0, 0], 'the vertical scrollbar, its variables, the corner and end following');
    },
  },
];
