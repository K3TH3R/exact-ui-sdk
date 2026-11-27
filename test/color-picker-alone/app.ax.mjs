const bundle = (evaluate) => evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
const count = (text, pattern) => [...text.matchAll(new RegExp(pattern, 'g'))].length;

export default [
  {
    name: 'A ColorPicker with an area, a slider and a swatch carries none of the text input, channel input or swatch list code',
    async run({ evaluate, attribute, equal }) {
      const text = await bundle(evaluate);
      equal([text.length > 50000, count(text, 'step-key') > 0, count(text, 'track-press') > 0, count(text, 'linear-gradient') > 0], [true, true, true, true], 'the app bundle was read, and it holds the area and the slider, with the reasons its caller reads');
      equal(['`input-commit`', '`item-press`', '`listbox`'].map((pattern) => text.split(pattern).length - 1), [0, 0, 0], 'the reasons of the text and channel inputs and the swatch list and its role, which the color-picker app\'s bundle check finds in a bundle that holds them');
      equal(await attribute('brand-hue-thumb', 'aria-valuetext'), '217 degrees', 'the hue slider');
    },
  },
  {
    name: 'A ColorPicker with an area, a slider and a swatch carries none of the OKLCH, wide-format, gamut-mapping or colour-name code',
    async run({ evaluate, equal }) {
      const text = await bundle(evaluate);
      const wide = ['`magenta`', '% opaque`', '`display-p3`', '`oklch`', '281474976710656', '1.0001706246042001'];
      equal([text.length > 50000, count(text, 'step-key') > 0], [true, true], 'the app bundle was read, and it holds the parts');
      equal(wide.map((pattern) => text.split(pattern).length - 1), wide.map(() => 0), 'the hue-name and opacity words of colour names, the display-p3 and oklch spaces, the cube root\'s range reduction and the gamut search\'s linear bound, which the color-picker app\'s bundle check finds in a bundle that holds them');
    },
  },
];
