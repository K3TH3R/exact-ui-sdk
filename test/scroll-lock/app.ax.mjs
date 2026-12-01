const wheel = async ({ carrierCall, realWait }) => {
  await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 200, y: 400, deltaX: 0, deltaY: 240 });
  await realWait(300);
};
const press = (evaluate, testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);

export default [
  {
    name: 'Document lock recipe: the document scrolls, keeps its place under the modal filters while they are open, whose stylesheet hides its overflow, and scrolls again once they close',
    async run(t) {
      const { evaluate, keyAtFocus, equal } = t;
      equal(await evaluate('document.scrollingElement === document.documentElement && document.documentElement.scrollHeight > innerHeight'), true, 'the document is the page\'s scroller and taller than the window');
      await wheel(t);
      const before = await evaluate('scrollY');
      await press(evaluate, 'filters-trigger');
      const open = await evaluate(`[document.getElementById('filters').matches(':popover-open'), getComputedStyle(document.documentElement).overflowY, document.activeElement.id]`);
      await wheel(t);
      const during = await evaluate('scrollY');
      await keyAtFocus('Escape');
      const closed = await evaluate(`[document.getElementById('filters').matches(':popover-open'), getComputedStyle(document.documentElement).overflowY, document.activeElement.id, scrollY]`);
      await wheel(t);
      const after = await evaluate('scrollY');
      equal([before > 0, open, during, closed.slice(0, 3), after > closed[3]], [true, [true, 'hidden', 'filters-done'], before, [false, 'visible', 'filters-trigger'], true], `the scroll before, while and once the filters close, and after a wheel then: ${before}, ${during}, ${closed[3]}, ${after}`);
    },
  },
  {
    name: 'Document lock recipe page has no findings, closed or open',
    async run({ evaluate, findings, equal }) {
      equal(await findings(), [], 'findings with the filters closed');
      await press(evaluate, 'filters-trigger');
      equal(await findings(), [], 'findings with the filters open');
    },
  },
];
