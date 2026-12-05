const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => text.split(pattern).length - 1;

export default [
  {
    name: 'A plain ImageCropper with its handles carries no frame panning or wheel, zoom input, rotate or flip button, grid or preview code',
    async run({ evaluate, text: textOf, until, equal }) {
      await until(async () => textOf('heard'), 'image-load 40,30,320,240 committed image-load', 'the cropper loaded and reported its crop');
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'step-key') > 0, count(text, 'Top left corner') > 0], [true, true, true], 'the app bundle was read, and it holds the cropper and its handles');
      const stripped = text.replaceAll('data-exact-picture', '');
      equal(['wheel', 'zoom-input', 'rotate-press', 'flip-press', '33.333,66.667', '-picture'].map((pattern) => count(stripped, pattern)), [0, 0, 0, 0, 0, 0], 'the wheel, the zoom input\'s, rotate\'s and flip\'s reasons, the grid\'s lines and the preview\'s picture, which the image-cropper app\'s bundle check finds in a bundle that holds them');
    },
  },
];
