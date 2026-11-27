export default [
  {
    name: 'Carousel parts build and run under a root whose actions are named after builtins, commands, record fields, props and common short names',
    async run(s) {
      await s.wait(400);
      await s.tap('c-next');
      await s.wait(700);
      const afterNext = await s.text('state');
      await s.tap('c-previous');
      await s.wait(700);
      await s.tap('c-previous');
      await s.wait(700);
      const wrapped = await s.text('state');
      await s.tap('c-indicator-2');
      await s.wait(700);
      await s.focus('c-body-1');
      await s.key('c-body-1', 'ArrowRight');
      await s.wait(700);
      const keyed = await s.text('state');
      await s.tap('c-toggle');
      await s.wait(50);
      await s.tap('d-next');
      await s.wait(700);
      s.equal([afterNext !== '', wrapped !== afterNext, keyed !== wrapped, await s.text('heard')], [true, true, true, ''], 'the carousel paged, wrapped and took a key, and no caller action named like one of the parts\' own names ran');
    },
  },
];
