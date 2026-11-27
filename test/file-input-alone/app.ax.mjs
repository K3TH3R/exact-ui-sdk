const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A FileInputTrigger alone carries none of the drop zone, page-wide zone or file list code',
    async run({ evaluate, text: textOf, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'picker') > 0, count(text, 'file-type') > 0], [true, true, true], 'the app bundle was read, and it holds the trigger and its checks');
      equal(['`remove-press`', 'Remove ', '-dragging', '-overlay', '`paste`'].map((pattern) => text.split(pattern).length - 1), [0, 0, 0, 0, 0], 'the reasons and the remove label of the parts left out, which the file-input app\'s bundle check finds in a bundle that holds them');
      equal(await textOf('resume-name'), 'No file chosen', 'the caller shows the chosen file');
    },
  },
];
