import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./accordion-corpus.json', import.meta.url), 'utf8'));
const NAMES = ['Shipping', 'Returns', 'Warranty', 'Support'];
const trigger = (name) => `faq-trigger-${name.toLowerCase()}`;
const panel = (name) => `faq-panel-${name.toLowerCase()}`;

const regions = async (elements) => (await elements()).filter((element) => element.role === 'region').map((element) => element.name);
const expanded = (attribute, names) => Promise.all(names.map((name) => attribute(trigger(name), 'aria-expanded')));
const rawKey = async (carrierCall, key) => {
  const [code, windowsVirtualKeyCode] = { Enter: ['Enter', 13], ' ': ['Space', 32] }[key];
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text: key === 'Enter' ? '\r' : ' ' });
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
};
const heights = (evaluate, testId) => evaluate(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); return [Math.round(el.getBoundingClientRect().height), el.scrollHeight]; })()`);

export default [
  {
    name: 'Accordion default item is expanded and shows its panel, the only region',
    async run({ tap, attribute, elements, visible, equal }) {
      await tap('page-accordion');
      equal([await expanded(attribute, NAMES), await visible(panel('Shipping')), await regions(elements)], [['true', 'false', 'false', 'false'], true, ['Shipping']], 'each trigger\'s aria-expanded, whether Shipping\'s panel shows, and the regions');
    },
  },
  {
    name: 'Accordion click on a collapsed trigger expands it and collapses the open one, reporting the new value',
    async run({ tap, mouseClickOn, attribute, elements, lastAction, equal }) {
      await tap('page-accordion');
      await mouseClickOn(trigger('Returns'));
      equal([await expanded(attribute, ['Returns', 'Shipping']), await regions(elements), await lastAction()], [['true', 'false'], ['Returns'], 'returns'], 'Returns and Shipping expanded, the regions and the last action');
    },
  },
  {
    name: 'Accordion click on an expanded trigger collapses it',
    async run({ tap, mouseClickOn, attribute, elements, lastAction, equal }) {
      await tap('page-accordion');
      await mouseClickOn(trigger('Shipping'));
      equal([await attribute(trigger('Shipping'), 'aria-expanded'), await regions(elements), await lastAction()], ['false', [], 'none'], 'Shipping expanded, the regions and the last action');
    },
  },
  {
    name: 'Accordion click on a disabled trigger does nothing',
    async run({ tap, mouseClickOn, attribute, visible, lastAction, equal }) {
      await tap('page-accordion');
      await mouseClickOn(trigger('Warranty'));
      equal([await attribute(trigger('Warranty'), 'aria-expanded'), await visible(panel('Shipping')), await lastAction()], ['false', true, ''], 'Warranty expanded, Shipping\'s panel and the last action');
    },
  },
  {
    name: 'Accordion whose caller refuses opening Returns keeps Shipping, and still opens Support',
    async run({ tap, mouseClickOn, attribute, visible, equal }) {
      await tap('page-accordion-cancel');
      await mouseClickOn(trigger('Returns'));
      equal([await attribute(trigger('Returns'), 'aria-expanded'), await visible(panel('Shipping'))], ['false', true], 'Returns expanded and Shipping\'s panel after a click on Returns');
      await mouseClickOn(trigger('Support'));
      equal(await visible(panel('Support')), true, 'Support\'s panel after a click on Support');
    },
  },
  {
    name: 'Accordion without a value starts with every item collapsed',
    async run({ tap, attribute, elements, equal }) {
      await tap('page-accordion-none');
      equal([await expanded(attribute, NAMES), await regions(elements)], [['false', 'false', 'false', 'false'], []], 'each trigger\'s aria-expanded and the regions');
    },
  },
  {
    name: 'Accordion multiple can start with several items expanded',
    async run({ tap, elements, equal }) {
      await tap('page-accordion-multiple-two');
      equal(await regions(elements), ['Shipping', 'Support'], 'the regions');
    },
  },
  {
    name: 'Accordion multiple expands and collapses items independently',
    async run({ tap, mouseClickOn, attribute, elements, visible, lastAction, equal }) {
      await tap('page-accordion-multiple');
      await mouseClickOn(trigger('Returns'));
      equal([await expanded(attribute, ['Shipping', 'Returns']), (await regions(elements)).length, await lastAction()], [['true', 'true'], 2, 'shipping,returns'], 'Shipping and Returns expanded, the regions and the last action');
      await mouseClickOn(trigger('Shipping'));
      equal([await attribute(trigger('Shipping'), 'aria-expanded'), await visible(panel('Returns')), await lastAction()], ['false', true, 'returns'], 'Shipping expanded, Returns\' panel and the last action');
    },
  },
  {
    name: 'Accordion multiple can expand every enabled item at once',
    async run({ tap, mouseClickOn, elements, equal }) {
      await tap('page-accordion-multiple');
      await mouseClickOn(trigger('Returns'));
      await mouseClickOn(trigger('Support'));
      equal(await regions(elements), ['Shipping', 'Returns', 'Support'], 'the regions');
    },
  },
  {
    name: 'Accordion disabled item\'s trigger says it is disabled and stays focusable',
    async run({ tap, focus, focusedId, attribute, ax, equal }) {
      await tap('page-accordion');
      await focus(trigger('Warranty'));
      equal([await attribute(trigger('Warranty'), 'aria-disabled'), (await ax(trigger('Warranty'))).states.disabled, await focusedId()], ['true', true, trigger('Warranty')], 'Warranty\'s aria-disabled, whether Chrome exposes it disabled, and the focus');
    },
  },
  {
    name: 'Accordion disabled disables every trigger and opens nothing',
    async run({ tap, mouseClickOn, attribute, visible, equal }) {
      await tap('page-accordion-disabled');
      equal(await Promise.all(NAMES.map((name) => attribute(trigger(name), 'aria-disabled'))), ['true', 'true', 'true', 'true'], 'each trigger\'s aria-disabled');
      await mouseClickOn(trigger('Returns'));
      equal([await attribute(trigger('Returns'), 'aria-expanded'), await visible(panel('Shipping'))], ['false', true], 'Returns expanded and Shipping\'s panel after a click on Returns');
    },
  },
  {
    name: 'Accordion Tab moves through every trigger in order, the disabled one included, then leaves',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-accordion');
      await focus('accordion-before');
      const seen = [];
      for (let k = 0; k < 5; k += 1) {
        await keyAtPage('Tab');
        seen.push(await focusedId());
      }
      equal(seen, [...NAMES.map(trigger), 'accordion-after'], 'the focus after each Tab from Before');
    },
  },
  {
    name: 'Accordion Enter and Space each toggle the focused trigger\'s panel, keeping focus on it',
    async run({ tap, focus, keyAtFocus, attribute, visible, focusedId, lastAction, equal }) {
      await tap('page-accordion');
      await focus(trigger('Returns'));
      for (const key of ['Enter', ' ']) {
        await keyAtFocus(key);
        equal([await attribute(trigger('Returns'), 'aria-expanded'), await visible(panel('Returns')), await lastAction()], ['true', true, 'returns'], `Returns expanded, its panel and the last action after ${JSON.stringify(key)}`);
        await keyAtFocus(key);
        equal([await attribute(trigger('Returns'), 'aria-expanded'), await focusedId(), await lastAction()], ['false', trigger('Returns'), 'none'], `Returns expanded, the focus and the last action after a second ${JSON.stringify(key)}`);
      }
    },
  },
  {
    name: 'Accordion Enter on a disabled trigger does nothing',
    async run({ tap, focus, keyAtFocus, attribute, visible, equal }) {
      await tap('page-accordion');
      await focus(trigger('Warranty'));
      await keyAtFocus('Enter');
      equal([await attribute(trigger('Warranty'), 'aria-expanded'), await visible(panel('Shipping'))], ['false', true], 'Warranty expanded and Shipping\'s panel');
    },
  },
  {
    name: 'Accordion Tab moves from an expanded trigger into its panel, and on to the next trigger',
    async run({ tap, mouseClickOn, focus, keyAtPage, focusedId, one, equal }) {
      await tap('page-accordion');
      await mouseClickOn(trigger('Returns'));
      await focus(trigger('Returns'));
      await keyAtPage('Tab');
      equal(await focusedId(), await one('textbox', 'Order number', EXACT), 'the focus after Tab from Returns');
      await keyAtPage('Tab');
      equal(await focusedId(), trigger('Warranty'), 'the focus after a second Tab');
    },
  },
  {
    name: 'Accordion keys pressed in quick succession are never lost',
    async run({ tap, focus, carrierCall, wait, attribute, visible, equal }) {
      await tap('page-accordion');
      await focus(trigger('Returns'));
      await rawKey(carrierCall, 'Enter');
      await rawKey(carrierCall, 'Enter');
      await rawKey(carrierCall, ' ');
      await wait(0);
      equal([await attribute(trigger('Returns'), 'aria-expanded'), await visible(panel('Returns'))], ['true', true], 'Returns expanded and its panel after Enter, Enter and Space with no waits');
    },
  },
  {
    name: 'Accordion arrow keys, Home and End leave focus where it is',
    async run({ tap, focus, keyAtFocus, focusedId, equal }) {
      await tap('page-accordion');
      await focus(trigger('Returns'));
      const seen = [];
      for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
        await keyAtFocus(key);
        seen.push(await focusedId());
      }
      equal(seen, [trigger('Returns'), trigger('Returns'), trigger('Returns'), trigger('Returns')], 'the focus after ArrowDown, ArrowUp, Home and End');
    },
  },
  {
    name: 'Accordion triggers each sit in a level 3 heading named by the trigger',
    async run({ tap, elements, equal }) {
      await tap('page-accordion');
      const all = await elements();
      const found = NAMES.map((name) => {
        const heading = all.find((element) => element.role === 'heading' && element.name === name);
        const button = all.find((element) => element.role === 'button' && element.name === name);
        return heading && button ? `${heading.states.level} ${all.some((element) => element === button && element.parent === heading.i) || button.parent === heading.i}` : 'missing';
      });
      equal(found, ['3 true', '3 true', '3 true', '3 true'], 'each heading\'s level and whether its trigger sits in it');
    },
  },
  {
    name: 'Accordion trigger takes focus when a script clicks it, which focuses no button, as Safari\'s click does not',
    async run({ tap, focus, evaluate, focusedId, attribute, equal }) {
      await tap('page-accordion');
      await focus('accordion-before');
      await evaluate(`document.querySelector('[data-testid="${trigger('Returns')}"]').click()`);
      equal([await attribute(trigger('Returns'), 'aria-expanded'), await focusedId()], ['true', trigger('Returns')], 'Returns expanded and the focus after a script click on Returns');
    },
  },
  {
    name: 'Accordion trigger controls its panel by ID, and the panel is labelled by its trigger',
    async run({ tap, attribute, equal }) {
      await tap('page-accordion');
      const triggerId = await attribute(trigger('Shipping'), 'id');
      const panelId = await attribute(panel('Shipping'), 'id');
      equal([Boolean(triggerId), Boolean(panelId), await attribute(trigger('Shipping'), 'aria-controls'), await attribute(panel('Shipping'), 'aria-labelledby')], [true, true, panelId, triggerId], 'the IDs, the trigger\'s aria-controls and the panel\'s aria-labelledby');
    },
  },
  {
    name: 'Accordion collapsed panels leave the page',
    async run({ tap, mouseClickOn, count, visible, equal }) {
      await tap('page-accordion');
      equal(await count('[role="region"]'), 1, 'the regions in the page');
      await mouseClickOn(trigger('Returns'));
      equal([await count('[role="region"]'), await visible(panel('Returns'))], [1, true], 'the regions in the page and Returns\' panel after a click on Returns');
    },
  },
  {
    name: 'Accordion kept mounted keeps its collapsed panels in the page, hidden, and shows one on a click',
    async run({ tap, mouseClickOn, count, elements, visible, equal }) {
      await tap('page-accordion-keep-mounted');
      equal([await count('[role="region"]'), await regions(elements), await visible(panel('Returns'))], [4, ['Shipping'], false], 'the regions in the page, those exposed, and whether Returns\' panel shows');
      await mouseClickOn(trigger('Returns'));
      equal([await visible(panel('Returns')), await visible(panel('Shipping'))], [true, false], 'Returns\' and Shipping\'s panels after a click on Returns');
    },
  },
  {
    name: 'Accordion kept mounted stays hidden under a page rule that sets its display, and takes that display once open',
    async run({ tap, evaluate, mouseClickOn, equal }) {
      await tap('page-accordion-keep-mounted');
      await evaluate(`(() => { const style = document.createElement('style'); style.textContent = '[role="region"] { display: flex }'; document.head.append(style); })()`);
      const display = (name) => evaluate(`getComputedStyle(document.querySelector('[data-testid="${panel(name)}"]')).display`);
      equal(await display('Returns'), 'none', 'Returns\' collapsed panel\'s display under the page\'s rule');
      await mouseClickOn(trigger('Returns'));
      equal([await display('Returns'), await display('Warranty')], ['flex', 'none'], 'Returns\' and Warranty\'s panels\' display after a click on Returns');
    },
  },
  {
    name: 'Accordion open from the start shows its panel at full height at once',
    async run({ tap, evaluate, attribute, visible, equal }) {
      await tap('page-accordion');
      const [height, full] = await heights(evaluate, panel('Shipping'));
      equal([await visible(panel('Shipping')), await attribute(panel('Shipping'), 'data-starting-style'), height], [true, null, full], 'the panel, its data-starting-style, and its height against its content\'s');
    },
  },
  {
    name: 'Accordion open panel grows with content added to it, and shows it in full',
    async run({ tap, evaluate, equal }) {
      await tap('page-accordion');
      const [before] = await heights(evaluate, panel('Shipping'));
      await evaluate(`(() => { const line = document.createElement('p'); line.textContent = 'Another line'; document.querySelector('[data-testid="${panel('Shipping')}"]').append(line); })()`);
      const [height, full] = await heights(evaluate, panel('Shipping'));
      equal([height > before, height], [true, full], 'whether the panel grew, and its height against its content\'s');
    },
  },
  {
    name: 'Accordion switching items quickly leaves one panel open',
    async run({ tap, mouseClickOn, attribute, elements, equal }) {
      await tap('page-accordion');
      await mouseClickOn(trigger('Returns'));
      await mouseClickOn(trigger('Support'));
      await mouseClickOn(trigger('Shipping'));
      equal([await attribute(trigger('Shipping'), 'aria-expanded'), await regions(elements)], ['true', ['Shipping']], 'Shipping expanded and the regions');
    },
  },
  ...[['with the default item expanded', 'page-accordion'], ['with every item collapsed', 'page-accordion-none'], ['with several items expanded', 'page-accordion-multiple-three'], ['with collapsed panels kept mounted', 'page-accordion-keep-mounted'], ['with the whole accordion disabled', 'page-accordion-disabled'], ['with focus on a disabled trigger', 'page-accordion']].map(([state, page]) => ({
    name: `Accordion ${state} has no findings`,
    async run({ tap, focus, focusedId, findings, equal }) {
      await tap(page);
      if (state.includes('focus')) {
        await focus(trigger('Warranty'));
        equal(await focusedId(), trigger('Warranty'), 'the focus');
      }
      equal(await findings(), [], 'findings');
    },
  })),
  {
    name: 'Accordion panels are each named by their trigger',
    async run({ tap, one, equal }) {
      await tap('page-accordion-multiple-named');
      equal([await one('region', 'Shipping', EXACT), await one('region', 'Returns', EXACT)], [panel('Shipping'), panel('Returns')], 'the regions named Shipping and Returns');
    },
  },
  {
    name: 'Accordion page exposes Before, the headings with their triggers, Shipping\'s region and text, After and the status, in order',
    async run({ tap, elements, text, equal }) {
      await tap('page-accordion');
      const found = [];
      const all = await elements();
      for (const element of all) {
        const parent = all.find((other) => other.i === element.parent);
        if (element.role === 'heading') found.push(`heading ${element.name} [level=${element.states.level}]`);
        else if (element.role === 'button' && ['Before', 'After', ...NAMES].includes(element.name)) found.push(`${parent?.role === 'heading' ? '  ' : ''}button ${element.name}${element.states.expanded ? ' [expanded]' : ''}${element.states.disabled ? ' [disabled]' : ''}`);
        else if (element.role === 'region') found.push(`region ${element.name}: ${await text(element.testId)}`);
        else if (element.role === 'status') found.push(`status ${element.name}`);
      }
      equal(found, ['button Before', 'heading Shipping [level=3]', '  button Shipping [expanded]', 'region Shipping: We ship worldwide within five business days.', 'heading Returns [level=3]', '  button Returns', 'heading Warranty [level=3]', '  button Warranty [disabled]', 'heading Support [level=3]', '  button Support', 'button After', 'status Last action'], 'the accessibility tree, in order, a trigger indented inside its heading');
    },
  },
  {
    name: 'Accordion that keeps one open marks the open trigger disabled and keeps it open until another opens',
    async run({ tap, mouseClickOn, attribute, visible, equal }) {
      await tap('page-accordion-not-collapsible');
      equal(await attribute(trigger('Shipping'), 'aria-disabled'), 'true', 'Shipping\'s aria-disabled');
      await mouseClickOn(trigger('Shipping'));
      equal([await attribute(trigger('Shipping'), 'aria-expanded'), await visible(panel('Shipping'))], ['true', true], 'Shipping expanded and its panel after a click on Shipping');
      await mouseClickOn(trigger('Returns'));
      equal([await attribute(trigger('Shipping'), 'aria-disabled'), await attribute(trigger('Returns'), 'aria-disabled'), await visible(panel('Returns'))], ['false', 'true', true], 'Shipping\'s and Returns\' aria-disabled and Returns\' panel after a click on Returns');
    },
  },
  {
    name: 'Accordion Done inside a panel that holds focus closes it and moves focus to its trigger',
    async run({ tap, focus, keyAtFocus, attribute, focusedId, lastAction, equal }) {
      await tap('page-accordion-support');
      await focus('support-done');
      await keyAtFocus('Enter');
      equal([await attribute(trigger('Support'), 'aria-expanded'), await focusedId(), await lastAction()], ['false', trigger('Support'), 'none'], 'Support expanded, the focus and the last action after Enter on Done');
    },
  },
  {
    name: 'Accordion opens an item its caller opens from outside it',
    async run({ tap, press, attribute, visible, lastAction, equal }) {
      await tap('page-accordion');
      await press('button', 'Show support', EXACT);
      equal([await attribute(trigger('Support'), 'aria-expanded'), await visible(panel('Support')), await lastAction()], ['true', true, 'support'], 'Support expanded, its panel and the last action');
    },
  },
  {
    name: 'Accordion in a right-to-left layout expands and collapses on a click',
    async run({ tap, mouseClickOn, attribute, visible, equal }) {
      await tap('page-accordion-rtl');
      await mouseClickOn(trigger('Returns'));
      equal([await visible(panel('Returns')), await attribute(trigger('Shipping'), 'aria-expanded')], [true, 'false'], 'Returns\' panel and Shipping expanded');
    },
  },
  {
    name: 'Accordion in a right-to-left layout works the same from the keyboard',
    async run({ tap, focus, keyAtPage, keyAtFocus, attribute, focusedId, equal }) {
      await tap('page-accordion-rtl');
      await focus('accordion-before');
      await keyAtPage('Tab');
      equal(await focusedId(), trigger('Shipping'), 'the focus after Tab from Before');
      await keyAtFocus('Enter');
      equal(await attribute(trigger('Shipping'), 'aria-expanded'), 'false', 'Shipping expanded after Enter');
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), trigger('Shipping'), 'the focus after ArrowLeft');
    },
  },
  {
    name: 'Accordion in a right-to-left layout opens panels at their full width, ending where the trigger ends',
    async run({ tap, boxOf, equal }) {
      await tap('page-accordion-rtl');
      const [head, region] = [await boxOf(trigger('Shipping')), await boxOf(panel('Shipping'))];
      equal(Math.round(region.x + region.width), Math.round(head.x + head.width), 'the panel\'s right edge against the trigger\'s');
    },
  },
  {
    name: 'Accordion used from the keyboard: Tab reaches Shipping expanded and controlling one panel, Returns, Enter expands it, Tab reaches Order number, then Warranty disabled, and Space collapses Returns',
    async run({ tap, focus, keyAtPage, keyAtFocus, focusedId, ax, attribute, carrierCall, equal }) {
      await tap('page-accordion');
      await focus('accordion-before');
      const at = async () => { const id = await focusedId(); const node = await ax(id); return `${node.role}, ${node.name}${node.states.disabled ? ', disabled' : ''}${node.states.expanded === true ? ', expanded' : node.states.expanded === false ? ', not expanded' : ''}`; };
      const controls = async (testId) => { const { root } = await carrierCall('DOM.getDocument', { depth: 0 }); const { nodeId } = await carrierCall('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` }); const { nodes } = await carrierCall('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false }); return nodes[0].properties?.find((p) => p.name === 'controls')?.value?.relatedNodes?.length ?? 0; };
      const seen = [];
      await keyAtPage('Tab');
      seen.push(`${await at()} ${await controls(trigger('Shipping'))}`);
      await keyAtPage('Tab');
      seen.push(await at());
      await keyAtFocus('Enter');
      await keyAtPage('Tab');
      seen.push(await at());
      await keyAtPage('Tab');
      seen.push(await at());
      await keyAtPage('Shift+Tab');
      seen.push(await at());
      await keyAtPage('Shift+Tab');
      seen.push(`${await at()} ${await controls(trigger('Returns'))}`);
      await keyAtFocus(' ');
      seen.push(await attribute(trigger('Returns'), 'aria-expanded'));
      equal(seen, ['button, Shipping, expanded 1', 'button, Returns, not expanded', 'textbox, Order number', 'button, Warranty, disabled, not expanded', 'textbox, Order number', 'button, Returns, expanded 1', 'false'], 'what each step reaches');
    },
  },
  {
    name: 'Accordion kitchen-sink cards each open and close, refuse what their callers refuse, expand and collapse all, nest and grow, rendered under a for',
    async run({ tap, evaluate, mouseClickOn, attribute, visible, boxOf, text, equal }) {
      await tap('page-accordion-kitchen-sink');
      const triggers = () => evaluate(`[...document.querySelectorAll('[data-testid="accordion-kitchen"] button[aria-expanded]')].filter((el) => !el.closest('[role="region"] [role="region"]') && !el.dataset.testid.startsWith('ks-nested-inner')).map((el) => el.dataset.testid)`);
      const all = await triggers();
      for (const id of all) {
        const before = await attribute(id, 'aria-expanded');
        const blocked = (await attribute(id, 'aria-disabled')) === 'true' || (id === 'ks-cancel-accordion-trigger-b' && before === 'false');
        await evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn(id);
        const after = blocked ? before : before === 'true' ? 'false' : 'true';
        equal(await attribute(id, 'aria-expanded'), after, `${id} after a click`);
        if (after === 'true') equal(await visible(await attribute(id, 'aria-controls')), true, `the panel ${id} controls`);
      }
      const click = async (id) => { await evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center' })`); await mouseClickOn(id); };
      equal(all.length, 68, 'the triggers of the cards');
      await click('ks-expand-all-expand');
      equal(await Promise.all(['a', 'b', 'c', 'd'].map((v) => attribute(`ks-expand-all-accordion-trigger-${v}`, 'aria-expanded'))), ['true', 'true', 'true', 'true'], 'the expand-all card after Expand all');
      await click('ks-expand-all-collapse');
      equal(await Promise.all(['a', 'b', 'c', 'd'].map((v) => attribute(`ks-expand-all-accordion-trigger-${v}`, 'aria-expanded'))), ['false', 'false', 'false', 'false'], 'the expand-all card after Collapse all');
      equal(await text('ks-controlled-state'), 'a,b,c', 'the controlled card\'s value as its caller shows it, after each trigger was pressed once');
      await click('ks-controlled-accordion-trigger-a');
      await click('ks-controlled-open-first');
      equal([await text('ks-controlled-state'), await attribute('ks-controlled-accordion-trigger-a', 'aria-expanded')], ['b,c,a', 'true'], 'the controlled card\'s value and its first trigger after closing the first and Open the first');
      if ((await attribute('ks-nested-accordion-trigger-a', 'aria-expanded')) !== 'true') await click('ks-nested-accordion-trigger-a');
      await click('ks-nested-inner-trigger-invoices');
      equal([await attribute('ks-nested-inner-trigger-invoices', 'aria-expanded'), await attribute('ks-nested-accordion-trigger-a', 'aria-expanded')], ['true', 'true'], 'the inner Invoices and the outer item after a click on Invoices');
      if ((await attribute('ks-grow-accordion-trigger-b', 'aria-expanded')) !== 'true') await click('ks-grow-accordion-trigger-b');
      const height = (await boxOf('ks-grow-accordion-panel-b')).height;
      await click('ks-grow-add');
      await click('ks-grow-add');
      equal([(await text('ks-grow-accordion-panel-b')).includes('Line 3'), (await boxOf('ks-grow-accordion-panel-b')).height > height], [true, true], 'the growing panel shows Line 3 and grew');
    },
  },
  {
    name: 'Accordion trigger state, reported values and panels follow upstream\'s accordion, and accordionOpenAll, accordionCloseAll and accordionSet its openAll, closeAll and setValue, over every event sequence in the recorded corpus',
    async run({ tap, evaluate, mouseClickOn, equal }) {
      await tap('page-accordion-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="accordion-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 3).join(';')).join('\n'))})`);
      const read = (i, values) => evaluate(`(() => {
        const VISIBLE = (el) => Boolean(el) && el.checkVisibility() && el.getBoundingClientRect().height > 0;
        const state = ${JSON.stringify(values)}.map((value) => {
          const trigger = document.querySelector('[data-testid="corpus-${i}-trigger-' + value + '"]');
          const panel = document.querySelector('[data-testid="corpus-${i}-panel-' + value + '"]');
          return [trigger.getAttribute('aria-expanded') === 'true' ? 'e' : '', trigger.getAttribute('aria-disabled') === 'true' ? 'd' : '', (trigger.getAttribute('aria-controls') ?? '') === 'corpus-${i}-panel-' + value ? 'c' : '', panel ? 'p' : '', VISIBLE(panel) ? 's' : ''].join('');
        });
        return [document.querySelector('[data-testid="corpus-${i}-asks"]').textContent, document.querySelector('[data-testid="corpus-${i}-last"]').textContent, state];
      })()`);
      const mismatches = [];
      for (const [i, row] of CORPUS.cases.entries()) {
        const values = row[0].split('|').map((cell) => cell.split(':')[0]);
        let asks = '0';
        const got = [];
        for (const event of row[3].split(',')) {
          const [kind, key] = event.split('/');
          if (['all', 'none', 'set'].includes(kind)) await evaluate(`document.querySelector('[data-testid="corpus-${i}-${kind}"]').click()`);
          else {
            const id = kind === 'p' ? `corpus-${i}-trigger-${key}` : `corpus-${i}-close-${key}`;
            const shown = await evaluate(`(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el || !el.checkVisibility()) return false; el.scrollIntoView({ block: 'center' }); return true; })()`);
            if (shown) await mouseClickOn(id);
          }
          const [count, last, state] = await read(i, values);
          got.push([count !== asks ? last : '-', ...state].join('/'));
          asks = count;
        }
        if (got.join(',') !== row[4]) mismatches.push(`${row.slice(0, 4).join(';')} gave ${got.join(',')}, expected ${row[4]}`);
      }
      equal(mismatches, [], `event sequences whose steps differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Accordion headings take the level each item gives, and each holds its trigger',
    async run({ tap, elements, evaluate, equal }) {
      await tap('page-accordion-ids');
      const all = await elements();
      const found = ['Two words', 'Half price'].map((name) => {
        const heading = all.find((element) => element.role === 'heading' && element.name === name);
        const button = all.find((element) => element.role === 'button' && element.name === name);
        return [heading?.testId, heading?.states.level, Boolean(heading && button && button.parent === heading.i)];
      });
      equal(found, [['ids-header-two%20words', 2, true], ['ids-header-50%25%20off', 3, true]], 'each heading, its level and whether it holds its trigger');
      const ids = await evaluate(`['ids-header-two%20words', 'ids-header-50%25%20off', 'ids-item-two%20words', 'ids-trigger-two%20words', 'ids-panel-two%20words'].map((id) => document.getElementById(id)?.dataset.testid ?? null)`);
      equal(ids, ['ids-header-two%20words', 'ids-header-50%25%20off', 'ids-item-two%20words', 'ids-trigger-two%20words', 'ids-panel-two%20words'], 'the element each advertised ID names');
    },
  },
  {
    name: 'Accordion values with spaces and percent signs still make valid ID references',
    async run({ tap, evaluate, mouseClickOn, one, equal }) {
      await tap('page-accordion-ids');
      await mouseClickOn(await one('button', 'Half price', EXACT));
      const refs = await evaluate(`[...document.querySelectorAll('[role="region"]')].map((panel) => { const trigger = document.getElementById(panel.getAttribute('aria-labelledby')); return [panel.id, /\\s/.test(panel.id) || /\\s/.test(trigger?.id ?? ' '), trigger?.getAttribute('aria-controls') === panel.id, trigger?.textContent]; })`);
      equal(refs, [['ids-panel-two%20words', false, true, 'Two words'], ['ids-panel-50%25%20off', false, true, 'Half price']], 'each panel\'s ID, whether an ID holds whitespace, whether its trigger controls it, and the trigger\'s text');
      equal([await one('region', 'Two words', EXACT), await one('region', 'Half price', EXACT)], ['ids-panel-two%20words', 'ids-panel-50%25%20off'], 'the regions named by their triggers');
    },
  },
  {
    name: 'Accordion page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-accordion-multiple-three');
      equal(await largestText('the accordion page'), [], 'largest text size findings on the accordion page');
    },
  },
  {
    name: 'Accordion kitchen-sink page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-accordion-kitchen-sink');
      equal(await largestText('the accordion kitchen-sink page'), [], 'largest text size findings on the accordion kitchen-sink page');
    },
  },
  {
    name: 'WebKit: accordion trigger takes focus on a click, toggles on Enter and Space, and Done returns focus to it',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-accordion');
      const expandedOf = (name) => page.locator(`[data-testid="${trigger(name)}"]`).getAttribute('aria-expanded');
      await click(page, trigger('Support'));
      equal([await expandedOf('Support'), await expandedOf('Shipping'), await focusedId(page)], ['true', 'false', trigger('Support')], 'Support, Shipping and the focus after a click on Support');
      await key(page, 'Enter');
      equal([await expandedOf('Support'), await focusedId(page)], ['false', trigger('Support')], 'Support and the focus after Enter');
      await key(page, ' ');
      equal(await expandedOf('Support'), 'true', 'Support after Space');
      await click(page, 'support-done');
      equal([await expandedOf('Support'), await focusedId(page)], ['false', trigger('Support')], 'Support and the focus after a click on Done');
    },
  },
];
