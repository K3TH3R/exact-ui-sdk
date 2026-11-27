export default [
  {
    name: 'TriggerMenu builds and chooses with caller actions bound under the names of its own parameters, lets, states, actions and view variables, and other common names',
    async run({ focus, rawType, mouseClickOn, text, value, equal }) {
      await focus('names-1');
      await rawType('@b');
      await mouseClickOn('names-1-option-bob');
      equal([await value('names-1'), await text('heard')], ['@Bob Jones ', 'item'], 'the text and the last caller action heard after choosing Bob Jones');
    },
  },
];
