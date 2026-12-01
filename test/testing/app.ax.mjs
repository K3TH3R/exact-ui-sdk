export default [
  {
    name: 'Testing two mute buttons: the accessibility tree names each and reports the pressed one pressed and the other not, with no findings, right to left too, and at the largest text size',
    async run({ tap, ax, findings, largestText, evaluate, equal }) {
      equal([(await ax('mute')).role, (await ax('mute')).name, (await ax('mute')).states.pressed], ['button', 'Mute', false], 'a button named Mute, not pressed');
      await tap('mute');
      equal([(await ax('mute')).name, (await ax('mute')).states.pressed, (await ax('mute-voice')).states.pressed], ['Unmute', true, false], 'pressed once pressed, and the other not');
      equal(await evaluate(`[...document.querySelectorAll('button')].map((el) => el.id)`), ['mute', 'mute-voice'], 'each with its own id');
      equal(await findings(), [], 'no findings');
      await evaluate(`document.documentElement.dir = 'rtl'`);
      equal(await findings(), [], 'no findings right to left');
      equal(await largestText('the mute button'), [], 'no layout finding at the largest text size');
    },
  },
];
