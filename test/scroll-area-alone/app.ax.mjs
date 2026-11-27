const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A plain ScrollArea bundle carries no end following, no jump button, no horizontal scrollbar and no corner',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'notes-thumb') > 0, count(text, 'scroll-area-thumb-height') > 0], [true, true, true], 'the app bundle was read, and it holds the component');
      equal(['scrollFollowEnd', 'notes-jump', 'notes-scrollbar-x', 'notes-track-x', 'notes-corner', 'scroll-area-thumb-width', 'scroll-area-overflow-x', 'scroll-area-corner-width'].map((pattern) => count(text, pattern)), [0, 0, 0, 0, 0, 0, 0, 0], 'end following, the jump button, the horizontal scrollbar, its variables and the corner');
    },
  },
];
