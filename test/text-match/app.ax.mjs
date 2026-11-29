const marks = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid^="text-match-result-"]')].map((row) => [...row.children].map((piece) => (getComputedStyle(piece).fontWeight === '700' ? '[' + piece.textContent + ']' : piece.textContent)).join(''))`);

export default [
  {
    name: 'Text match entry ranks and marks upstream\'s examples: Settings before Open settings, the start of Settings, the letters of Git push and the first contained match',
    async run({ tap, text, equal }) {
      await tap('page-text-match');
      equal(await text('text-match-ranked'), 'Settings / Open settings', 'the commands that score above zero for set, best first');
      equal((await text('text-match-marked')).split(' / '), ['[Set]tings', '[G]it [p]ush', 'Pine[ap]ple', '  [Ap]ple', 'Apple'], 'the marked text of each example');
    },
  },
  {
    name: 'Text match marks what each mode matched in the results, keeping the original text',
    async run({ tap, type, evaluate, equal }) {
      await tap('page-text-match');
      await type('text-match-query', 'set');
      equal(await marks(evaluate), ['[Set]tings', 'Quick [set]up', 'Open [set]tings'], 'the fuzzy marks for set');
      await tap('mode-startsWith');
      equal(await marks(evaluate), ['[Set]tings', 'Quick setup', 'Open settings'], 'the startsWith marks for set');
      await tap('mode-contains');
      await type('text-match-query', 'résu');
      equal(await marks(evaluate), ['[Résu]mé'], 'the contains marks for résu, in the text\'s own case and accents');
    },
  },
  {
    name: 'Text match page names its field and results and has no findings',
    async run({ tap, ax, findings, equal }) {
      await tap('page-text-match');
      equal([(await ax('text-match-query'))?.name, (await ax('text-match-results'))?.name], ['Search commands', 'Results'], 'the field and the results list');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Text match page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-text-match');
      equal(await largestText('the text match page'), [], 'largest text size findings on the text match page');
    },
  },
];
