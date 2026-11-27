export default [
  {
    name: 'ImageCropper README data module that saves a crop with transformImage builds and type-checks as an app\'s app.ts, with its typed storage and flip',
    async run({ until, text, equal }) {
      await until(() => text('label'), 'saveCrop builds', 'the data module answered');
      equal(await text('width'), '10', 'the edit the page made');
    },
  },
];
