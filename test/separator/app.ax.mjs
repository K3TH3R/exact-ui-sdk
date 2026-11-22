const axNode = async (carrierCall, testId) => {
  const { root } = await carrierCall('DOM.getDocument', { depth: 0 });
  const { nodeId } = await carrierCall('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` });
  if (!nodeId) throw new Error(`no element with the test ID ${testId}`);
  const { nodes } = await carrierCall('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  const node = nodes[0];
  return { role: node.role?.value ?? null, ignored: node.ignored === true, orientation: node.properties?.find((p) => p.name === 'orientation')?.value?.value ?? null };
};
const separators = async (elements) => (await elements()).filter((element) => element.role === 'separator').map((element) => element.testId);

export default [
  {
    name: 'Separator page exposes two separators, the vertical one first and the horizontal one last, and hides the decorative one',
    async run({ tap, elements, attribute, carrierCall, count, equal }) {
      await tap('page-toggle');
      equal(await separators(elements), ['rule-vertical', 'rule'], 'the separators in the accessibility tree, in order');
      equal([await attribute('rule-vertical', 'role'), await attribute('rule-vertical', 'aria-orientation'), (await axNode(carrierCall, 'rule-vertical')).orientation], ['separator', 'vertical', 'vertical'], 'the first separator: its role, aria-orientation and the orientation Chrome exposes');
      equal([await attribute('rule', 'role'), await attribute('rule', 'aria-orientation'), (await axNode(carrierCall, 'rule')).orientation], ['separator', 'horizontal', 'horizontal'], 'the last separator: its role, aria-orientation and the orientation Chrome exposes');
      equal([await attribute('rule-decorative', 'role'), await attribute('rule-decorative', 'aria-orientation'), (await axNode(carrierCall, 'rule-decorative')).ignored], ['none', null, true], 'the decorative separator: role none, no aria-orientation, and ignored by Chrome');
      equal(await count('[role="none"]'), 1, 'the elements with role none on the page');
      equal(await count('[role="separator"]'), 2, 'the elements with the separator role on the page');
    },
  },
  {
    name: 'Separator takes no focus: none has a tabindex, and Tab passes every separator',
    async run({ tap, attribute, focus, keyAtFocus, focusedId, equal }) {
      await tap('page-toggle');
      equal(await Promise.all(['rule-vertical', 'rule', 'rule-decorative'].map((id) => attribute(id, 'tabindex'))), [null, null, null], 'the tabindex of each separator');
      await focus('align-right');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'format-bold', 'the focus after Tab from Right, across the vertical separator');
      await focus('format-italic');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'toggle-after', 'the focus after Tab from Italic, across the horizontal and decorative separators');
    },
  },
  {
    name: 'Separator kitchen-sink cards draw a horizontal, a vertical and a decorative separator between Blog and Docs, the decorative one with no separator role',
    async run({ tap, evaluate, visible, equal }) {
      await tap('page-separator-kitchen-sink');
      const inCard = (card) => evaluate(`(() => { const card = document.querySelector('[data-testid="${card}"]'); return { separators: card.querySelectorAll('[role="separator"]').length, none: card.querySelectorAll('[role="none"]').length, text: card.textContent }; })()`);
      equal(await inCard('ks-separator'), { separators: 1, none: 0, text: 'HorizontalBlogDocs' }, 'the horizontal card');
      equal(await inCard('ks-separator-vertical'), { separators: 1, none: 0, text: 'VerticalBlogDocs' }, 'the vertical card');
      equal(await inCard('ks-separator-decorative'), { separators: 0, none: 1, text: 'decorativeBlogDocs' }, 'the decorative card');
      equal(await Promise.all(['ks-separator-rule', 'ks-separator-vertical-rule', 'ks-separator-decorative-rule'].map(visible)), [true, true, true], 'whether each card draws its line');
    },
  },
  {
    name: 'Separator follows a new orientation, then a new decorative value',
    async run({ tap, attribute, carrierCall, elements, equal }) {
      await tap('page-separator-changes');
      equal([await attribute('rule-change', 'role'), await attribute('rule-change', 'aria-orientation')], ['separator', 'horizontal'], 'the separator at first');
      await tap('make-vertical');
      equal([await attribute('rule-change', 'role'), await attribute('rule-change', 'aria-orientation'), (await axNode(carrierCall, 'rule-change')).orientation], ['separator', 'vertical', 'vertical'], 'the separator once its orientation is vertical');
      await tap('make-decorative');
      equal([await attribute('rule-change', 'role'), await attribute('rule-change', 'aria-orientation'), await separators(elements)], ['none', null, []], 'the separator once it is decorative, and the separators in the tree');
    },
  },
  {
    name: 'Separator vertical one spans its row\'s height, and a horizontal one its column\'s width',
    async run({ tap, boxOf, equal }) {
      await tap('page-toggle');
      const row = await boxOf('toggle-groups');
      const vertical = await boxOf('rule-vertical');
      equal([Math.round(vertical.height), vertical.width > 0 && vertical.width <= 2], [Math.round(row.height), true], 'the vertical separator\'s height against its row\'s, and its thin width');
      const column = await boxOf('toggle-rules');
      const horizontal = await boxOf('rule');
      equal([Math.round(horizontal.width), horizontal.height > 0 && horizontal.height <= 2], [Math.round(column.width), true], 'the horizontal separator\'s width against its column\'s, and its thin height');
    },
  },
  {
    name: 'Separator toggle page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-toggle');
      equal(await largestText('the toggle page'), [], 'largest text size findings on the toggle page');
    },
  },
  {
    name: 'Separator kitchen-sink page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-separator-kitchen-sink');
      equal(await largestText('the separator kitchen-sink page'), [], 'largest text size findings on the separator kitchen-sink page');
    },
  },
];
