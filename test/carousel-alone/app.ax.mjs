const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);

export const OPTIONAL = ["`timeout`", "`focus-in`", "`toggle-press`", "`item-press`", "`tablist`", "-recentering", "-turning"];

export default [
  {
    name: 'A plain Carousel bundle carries no rotation, play toggle, indicators or seamless loop code',
    async run({ evaluate, text, tap, wait, equal }) {
      const source = await bundle(evaluate);
      equal([source.length > 50000, source.includes('`next-press`'), source.includes('-viewport')], [true, true, true], 'the app bundle was read, and it holds the carousel');
      equal(OPTIONAL.map((pattern) => source.split(pattern).length - 1), OPTIONAL.map(() => 0), 'the reasons, roles and boxes only rotation, the play toggle, the indicators and the loop write, which the carousel app\'s bundle check finds in a bundle that holds them');
      await tap('plain-next');
      await wait(600);
      equal(await text('heard'), 'rested 2', 'the plain carousel pages');
    },
  },
];
