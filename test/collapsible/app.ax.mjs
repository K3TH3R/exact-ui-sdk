import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./collapsible-corpus.json', import.meta.url), 'utf8'));
const INPUTS = 5;
const CONTENT = 'Shipped on March 3 from the Lisbon warehouse.';

const axTrigger = async (carrierCall, testId) => {
  const { root } = await carrierCall('DOM.getDocument', { depth: 0 });
  const { nodeId } = await carrierCall('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` });
  if (!nodeId) throw new Error(`no element with the test ID ${testId}`);
  const { nodes } = await carrierCall('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  const node = nodes[0];
  const prop = (name) => node.properties?.find((p) => p.name === name)?.value;
  return { role: node.role?.value ?? null, name: node.name?.value ?? null, expanded: prop('expanded')?.value ?? null, controls: prop('controls')?.relatedNodes?.length ?? 0, disabled: prop('disabled')?.value ?? false };
};
const shown = async ({ count, visible }) => [await count('[data-testid="order-panel"]'), await visible('order-content')];

export default [
  {
    name: 'Collapsible starts closed, with its panel out of the page',
    async run({ tap, one, attribute, count, visible, equal }) {
      await tap('page-collapsible');
      equal(await one('button', 'Order details', EXACT), 'order-trigger', 'the button named Order details');
      equal([await attribute('order-trigger', 'id'), await attribute('order-trigger', 'type'), await attribute('order-trigger', 'aria-expanded')], ['order-trigger', 'button', 'false'], 'the trigger\'s id, type and aria-expanded');
      equal(await shown({ count, visible }), [0, false], 'the panels in the page and whether its content shows');
    },
  },
  {
    name: 'Collapsible trigger opens its panel on a click and closes it on a second, reporting each to its caller',
    async run({ tap, mouseClickOn, attribute, count, visible, lastAction, equal }) {
      await tap('page-collapsible');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible })), await lastAction()], ['true', 1, true, 'open'], 'the trigger, the panel, its content and the last action after a click');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible })), await lastAction()], ['false', 0, false, 'closed'], 'the trigger, the panel, its content and the last action after a second click');
    },
  },
  {
    name: 'Collapsible trigger controls its panel by ID while the panel is in the page, and nothing while it is not',
    async run({ tap, mouseClickOn, attribute, carrierCall, equal }) {
      await tap('page-collapsible-open');
      equal([await attribute('order-panel', 'id'), await attribute('order-trigger', 'aria-controls'), (await axTrigger(carrierCall, 'order-trigger')).controls], ['order-panel', 'order-panel', 1], 'the panel\'s id, the open trigger\'s aria-controls and the panels Chrome says it controls');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-controls'), (await axTrigger(carrierCall, 'order-trigger')).controls], ['', 0], 'the closed trigger\'s aria-controls and the panels Chrome says it controls');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-controls'), await attribute('order-panel', 'id'), (await axTrigger(carrierCall, 'order-trigger')).controls], ['order-panel', 'order-panel', 1], 'the trigger once a click mounts the panel again');
    },
  },
  {
    name: 'Collapsible can start open, reporting nothing as it mounts',
    async run({ tap, attribute, count, visible, lastAction, equal }) {
      await tap('page-collapsible-open');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible })), await lastAction()], ['true', 1, true, ''], 'the trigger, the panel, its content and the last action at first');
    },
  },
  {
    name: 'Collapsible whose caller refuses an opening stays closed after a click',
    async run({ tap, mouseClickOn, attribute, count, visible, equal }) {
      await tap('page-collapsible-cancel-open');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible }))], ['false', 0, false], 'the trigger, the panel and its content after a click');
    },
  },
  {
    name: 'Collapsible disabled does not open on a click, Enter or Space',
    async run({ tap, mouseClickOn, focus, keyAtFocus, attribute, count, visible, lastAction, equal }) {
      await tap('page-collapsible-disabled');
      await mouseClickOn('order-trigger');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible }))], ['false', 0, false], 'the trigger, the panel and its content after a click');
      await focus('order-trigger');
      await keyAtFocus('Enter');
      await keyAtFocus(' ');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible })), await lastAction()], ['false', 0, false, ''], 'the trigger, the panel, its content and the last action after Enter and Space');
    },
  },
  {
    name: 'Collapsible disabled trigger stays focusable and says it is disabled',
    async run({ tap, focusNamed, focusedId, attribute, carrierCall, equal }) {
      await tap('page-collapsible-disabled');
      await focusNamed('button', 'Order details', EXACT);
      equal([await focusedId(), await attribute('order-trigger', 'aria-disabled'), await attribute('order-trigger', 'disabled'), (await axTrigger(carrierCall, 'order-trigger')).disabled], ['order-trigger', 'true', null, true], 'the focus, the trigger\'s aria-disabled and disabled, and whether Chrome exposes it disabled');
    },
  },
  {
    name: 'Collapsible opens and closes from a button outside it that toggles its caller\'s state',
    async run({ tap, press, count, visible, equal }) {
      await tap('page-collapsible');
      await press('button', 'Toggle details', EXACT);
      equal(await shown({ count, visible }), [1, true], 'the panel and its content after Toggle details');
      await press('button', 'Toggle details', EXACT);
      equal(await shown({ count, visible }), [0, false], 'the panel and its content after a second press on Toggle details');
    },
  },
  {
    name: 'Collapsible Enter toggles the panel and keeps focus on the trigger',
    async run({ tap, focusNamed, keyAtFocus, attribute, count, visible, focusedId, equal }) {
      await tap('page-collapsible');
      await focusNamed('button', 'Order details', EXACT);
      await keyAtFocus('Enter');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible }))], ['true', 1, true], 'the trigger, the panel and its content after Enter');
      await keyAtFocus('Enter');
      equal([await attribute('order-trigger', 'aria-expanded'), await focusedId()], ['false', 'order-trigger'], 'the trigger and the focus after a second Enter');
    },
  },
  {
    name: 'Collapsible Space toggles the panel and keeps focus on the trigger',
    async run({ tap, focusNamed, keyAtFocus, attribute, count, visible, focusedId, equal }) {
      await tap('page-collapsible');
      await focusNamed('button', 'Order details', EXACT);
      await keyAtFocus(' ');
      equal([await attribute('order-trigger', 'aria-expanded'), ...(await shown({ count, visible }))], ['true', 1, true], 'the trigger, the panel and its content after Space');
      await keyAtFocus(' ');
      equal([await attribute('order-trigger', 'aria-expanded'), await focusedId()], ['false', 'order-trigger'], 'the trigger and the focus after a second Space');
    },
  },
  {
    name: 'Collapsible Tab moves from the open trigger into the panel\'s field',
    async run({ tap, focusNamed, keyFocused, one, focusedId, equal }) {
      await tap('page-collapsible-open');
      await focusNamed('button', 'Order details', EXACT);
      await keyFocused('order-trigger', 'Tab');
      equal(await focusedId(), await one('textbox', 'Delivery note', EXACT), 'the focus after Tab from the open trigger');
    },
  },
  {
    name: 'Collapsible Tab skips a closed panel kept in the page',
    async run({ tap, focusNamed, keyFocused, focusedId, count, equal }) {
      await tap('page-collapsible-keep-mounted');
      equal(await count('[data-testid="order-note"]'), 1, 'the panel\'s field in the page');
      await focusNamed('button', 'Order details', EXACT);
      await keyFocused('order-trigger', 'Tab');
      equal(await focusedId(), 'collapsible-after', 'the focus after Tab from the closed trigger');
    },
  },
  {
    name: 'Collapsible kept mounted keeps its closed panel in the page, hidden, and shows it on a click',
    async run({ tap, mouseClickOn, visible, count, exposed, equal }) {
      await tap('page-collapsible-keep-mounted');
      equal([await count('[data-testid="order-panel"]'), await visible('order-panel'), await exposed('order-content')], [1, false, false], 'the panels in the page, whether the closed one shows, and whether its content is in the accessibility tree');
      await mouseClickOn('order-trigger');
      equal([await visible('order-content'), await exposed('order-content')], [true, true], 'the content after a click');
    },
  },
  {
    name: 'Collapsible kept mounted stays hidden under a page rule that sets its display, and takes that display once open',
    async run({ tap, evaluate, mouseClickOn, visible, equal }) {
      await tap('page-collapsible-keep-mounted');
      await evaluate(`(() => { const style = document.createElement('style'); style.textContent = '[data-testid="order-panel"] { display: flex }'; document.head.append(style); })()`);
      const display = () => evaluate(`getComputedStyle(document.querySelector('[data-testid="order-panel"]')).display`);
      equal(await display(), 'none', 'the closed panel\'s display under the page\'s rule');
      await mouseClickOn('order-trigger');
      equal([await visible('order-content'), await display()], [true, 'flex'], 'the content and the panel\'s display once open');
    },
  },
  {
    name: 'Collapsible Done inside the open panel closes it and moves focus to the trigger',
    async run({ tap, focusNamed, keyAtFocus, count, visible, focusedId, equal }) {
      await tap('page-collapsible-open');
      await focusNamed('button', 'Done', EXACT);
      await keyAtFocus('Enter');
      equal([...(await shown({ count, visible })), await focusedId()], [0, false, 'order-trigger'], 'the panel, its content and the focus after Enter on Done');
    },
  },
  {
    name: 'Collapsible open page exposes Before, the expanded trigger, the panel\'s paragraph, label, field and Done, After, the status and Toggle details in order',
    async run({ tap, elements, text, equal }) {
      await tap('page-collapsible-open');
      const found = [];
      for (const element of await elements()) {
        if (['button', 'textbox', 'status'].includes(element.role)) found.push(`${element.role} ${element.name}${element.states.expanded ? ' expanded' : ''}`);
        else if (element.role === 'paragraph') found.push(`paragraph ${await text(element.testId)}`);
        else if (element.role === 'StaticText' && element.testId === 'order-note-label') found.push(`text ${element.name}`);
      }
      equal(found, ['button Before', 'button Order details expanded', `paragraph ${CONTENT}`, 'text Delivery note', 'textbox Delivery note', 'button Done', 'button After', 'status Last action', 'button Toggle details'], 'the accessibility tree, in order');
    },
  },
  ...[['closed', 'page-collapsible'], ['open', 'page-collapsible-open'], ['disabled', 'page-collapsible-disabled'], ['closed and kept mounted', 'page-collapsible-keep-mounted']].map(([state, page]) => ({
    name: `Collapsible ${state} has no findings`,
    async run({ tap, one, visible, findings, equal }) {
      await tap(page);
      equal([await one('button', 'Order details', EXACT), await visible('order-trigger')], ['order-trigger', true], 'the trigger');
      equal(await findings(), [], 'findings');
    },
  })),
  {
    name: 'Collapsible in a right-to-left layout opens on a click and closes on Enter, keeping focus',
    async run({ tap, mouseClickOn, keyAtFocus, attribute, count, visible, focusedId, equal }) {
      await tap('page-collapsible-rtl');
      await mouseClickOn('order-trigger');
      equal(await shown({ count, visible }), [1, true], 'the panel and its content after a click');
      await keyAtFocus('Enter');
      equal([await attribute('order-trigger', 'aria-expanded'), await focusedId()], ['false', 'order-trigger'], 'the trigger and the focus after Enter');
    },
  },
  {
    name: 'Collapsible used from the keyboard: Tab reaches it unexpanded, Enter opens it, Tab reaches Delivery note, Shift+Tab returns to it expanded and controlling one panel, and Space closes it',
    async run({ tap, focusNamed, keyFocused, keyAtPage, keyAtFocus, carrierCall, focusedId, visible, attribute, equal }) {
      await tap('page-collapsible');
      await focusNamed('button', 'Before', EXACT);
      await keyFocused('collapsible-before', 'Tab');
      equal([await focusedId(), await axTrigger(carrierCall, 'order-trigger')], ['order-trigger', { role: 'button', name: 'Order details', expanded: false, controls: 0, disabled: false }], 'the focus and the trigger after Tab from Before');
      await keyAtFocus('Enter');
      equal(await visible('order-content'), true, 'the content after Enter');
      await keyFocused('order-trigger', 'Tab');
      equal(await focusedId(), 'order-note', 'the focus after Tab from the open trigger');
      await keyAtPage('Shift+Tab');
      equal([await focusedId(), await axTrigger(carrierCall, 'order-trigger')], ['order-trigger', { role: 'button', name: 'Order details', expanded: true, controls: 1, disabled: false }], 'the focus and the trigger after Shift+Tab');
      await keyAtFocus(' ');
      equal(await attribute('order-trigger', 'aria-expanded'), 'false', 'the trigger after Space');
    },
  },
  {
    name: 'Collapsible keeps the text typed into its kept panel while it closes and opens again',
    async run({ tap, mouseClickOn, type, value, equal }) {
      await tap('page-collapsible-keep-mounted');
      await mouseClickOn('order-trigger');
      await type('order-note', 'Leave it at the door');
      await mouseClickOn('order-trigger');
      await mouseClickOn('order-trigger');
      equal(await value('order-note'), 'Leave it at the door', 'the note once the panel opens again');
    },
  },
  {
    name: 'Collapsible open from the start shows its panel at full height at once',
    async run({ tap, evaluate, visible, attribute, equal }) {
      await tap('page-collapsible-open');
      equal([await visible('order-content'), await attribute('order-panel', 'data-starting-style')], [true, null], 'the content at first, and the panel\'s data-starting-style');
      const [height, full] = await evaluate(`(() => { const el = document.querySelector('[data-testid="order-panel"]'); return [el.getBoundingClientRect().height, el.scrollHeight]; })()`);
      equal(Math.round(height), full, 'the panel\'s height against its content\'s');
    },
  },
  {
    name: 'Collapsible open panel grows with content added to it, and shows it in full',
    async run({ tap, evaluate, equal }) {
      await tap('page-collapsible-open');
      const measure = `(() => { const el = document.querySelector('[data-testid="order-panel"]'); return [el.getBoundingClientRect().height, el.scrollHeight]; })()`;
      const [before] = await evaluate(measure);
      await evaluate(`(() => { const line = document.createElement('p'); line.textContent = 'Another line'; document.querySelector('[data-testid="order-content"]').append(line); })()`);
      const [height, full] = await evaluate(measure);
      equal([height > before, Math.round(height)], [true, full], 'whether the panel grew, and its height against its content\'s');
    },
  },
  {
    name: 'Collapsible kitchen-sink cards each open and close, refuse what their callers refuse, follow their controlled buttons and grow with their content',
    async run({ tap, evaluate, boxOf, mouseClickOn, attribute, visible, press, text, equal }) {
      await tap('page-collapsible-kitchen-sink');
      const triggers = () => evaluate(`[...document.querySelectorAll('[data-testid="collapsible-kitchen"] button[aria-expanded]')].map((el) => el.dataset.testid)`);
      const cards = await evaluate(`document.querySelector('[data-testid="collapsible-kitchen"]').querySelectorAll('[data-testid^="ks-"][data-testid$="-box"], [data-testid="ks-tree-ui-sdk"]').length`);
      let pressed = 0;
      for (let index = 0; index < (await triggers()).length; index += 1) {
        const trigger = (await triggers())[index];
        const before = await attribute(trigger, 'aria-expanded');
        const blocked = (await attribute(trigger, 'aria-disabled')) === 'true' || (trigger === 'ks-cancel-open-box-trigger' && before === 'false') || (trigger === 'ks-cancel-close-box-trigger' && before === 'true');
        await evaluate(`document.querySelector('[data-testid="${trigger}"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn(trigger);
        pressed += 1;
        const after = blocked ? before : before === 'true' ? 'false' : 'true';
        equal(await attribute(trigger, 'aria-expanded'), after, `trigger ${index}, ${trigger}, after a click`);
        if (after === 'true') equal(await visible(await attribute(trigger, 'aria-controls')), true, `the panel trigger ${index}, ${trigger}, controls`);
      }
      equal([cards, pressed > cards], [17, true], 'the cards, and whether more triggers were pressed than there are cards');
      for (const [name, expanded] of [['Open', 'true'], ['Close', 'false'], ['Toggle', 'true'], ['Toggle', 'false']]) {
        await press('button', name, EXACT);
        equal(await attribute('ks-controlled-box-trigger', 'aria-expanded'), expanded, `the controlled card after ${name}`);
      }
      equal(await attribute('ks-grow-box-trigger', 'aria-expanded'), 'true', 'the growing card, left open');
      const height = (await boxOf('ks-grow-box-panel')).height;
      await press('button', 'Add a line', EXACT);
      await press('button', 'Add a line', EXACT);
      equal([await text('ks-grow-box-panel').then((t) => t.includes('Line 3')), (await boxOf('ks-grow-box-panel')).height > height], [true, true], 'the growing card shows Line 3 and grew');
    },
  },
  {
    name: 'Collapsible trigger state, reported changes and panel follow upstream\'s collapsible over every press sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-collapsible-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="collapsible-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 4).join(';')).join('\n'))})`);
      for (const [i, row] of CORPUS.cases.entries()) {
        for (let k = 0; k < Number(row[4]); k += 1) await tap(`corpus-${i}-trigger`);
      }
      const answers = await evaluate(`(() => {
        const VISIBLE = (el) => Boolean(el) && el.checkVisibility() && el.getBoundingClientRect().height > 0;
        return Array.from({ length: ${CORPUS.cases.length} }, (_, i) => {
          const trigger = document.querySelector('[data-testid="corpus-' + i + '-trigger"]');
          const panel = document.querySelector('[data-testid="corpus-' + i + '-panel"]');
          const bit = (flag) => (flag ? '1' : '0');
          return [document.querySelector('[data-testid="corpus-' + i + '-reported"]').textContent, trigger.getAttribute('aria-expanded'), bit((trigger.getAttribute('aria-controls') ?? '') === 'corpus-' + i + '-panel'), bit(trigger.getAttribute('aria-disabled') === 'true'), bit(panel), bit(VISIBLE(panel))].join(';');
        });
      })()`);
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.slice(INPUTS).join(';')).map(([row, answer]) => `${row.slice(0, INPUTS).join(';')} gave ${answer}, expected ${row.slice(INPUTS).join(';')}`);
      equal(mismatches, [], `press sequences whose reports, trigger or panel differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Collapsible open page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-collapsible-open');
      equal(await largestText('the open collapsible page'), [], 'largest text size findings on the open collapsible page');
    },
  },
  {
    name: 'Collapsible kitchen-sink page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-collapsible-kitchen-sink');
      equal(await largestText('the collapsible kitchen-sink page'), [], 'largest text size findings on the collapsible kitchen-sink page');
    },
  },
  {
    name: 'WebKit: collapsible trigger takes focus on a click, toggles on Enter and Space, and Done returns focus to it',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-collapsible');
      const expanded = () => page.locator('[data-testid="order-trigger"]').getAttribute('aria-expanded');
      await click(page, 'order-trigger');
      equal([await expanded(), await focusedId(page)], ['true', 'order-trigger'], 'the trigger and the focus after a click');
      await key(page, 'Enter');
      equal([await expanded(), await focusedId(page)], ['false', 'order-trigger'], 'the trigger and the focus after Enter');
      await key(page, ' ');
      equal([await expanded(), await focusedId(page)], ['true', 'order-trigger'], 'the trigger and the focus after Space');
      await click(page, 'order-done');
      equal([await expanded(), await focusedId(page), await page.locator('[data-testid="order-panel"]').count()], ['false', 'order-trigger', 0], 'the trigger, the focus and the panel after a click on Done');
    },
  },
];
