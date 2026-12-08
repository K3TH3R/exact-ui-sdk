import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./timeline-corpus.json', import.meta.url), 'utf8'));
const item = (value) => `orders-item-${value}`;
const TITLES = ['Order placed', 'Packed', 'Shipped', 'Delivered'];
const VALUES = ['placed', 'packed', 'shipped', 'delivered'];
const stops = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid="orders"] [tabindex="0"]')].map((el) => el.dataset.testid)`);
const connectors = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid^="orders-item-"]')].filter((el) => /^orders-item-[^-]+$/.test(el.dataset.testid)).map((el) => Boolean(el.querySelector('[data-testid^="orders-connector-"]')))`);
const order = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid^="orders-item-"]')].map((el) => el.dataset.testid.slice('orders-item-'.length))`);

export default [
  {
    name: 'Timeline is a list named Order history of one list item for each event',
    async run({ tap, one, named, ax, attribute, equal }) {
      await tap('page-timeline');
      equal(await one('list', 'Order history', EXACT), 'orders', 'the list named Order history');
      equal(await named('listitem', ''), VALUES.map(item), 'its list items');
      equal((await ax(item('shipped')))?.role, 'listitem', 'the role of the event Shipped');
      equal(await attribute('orders', 'aria-busy'), null, 'aria-busy on the list, which takes no busy');
    },
  },
  {
    name: 'Timeline names each event by its title and describes it by its time and description',
    async run({ tap, ax, attribute, equal }) {
      await tap('page-timeline');
      const shipped = await ax(item('shipped'));
      equal([shipped?.name, shipped?.description], ['Shipped', 'Nov 3 On its way with the carrier.'], 'the name and description Chrome exposes for Shipped');
      equal([await attribute(item('shipped'), 'aria-labelledby'), await attribute(item('shipped'), 'aria-describedby')], ['orders-title-shipped', 'orders-time-shipped orders-description-shipped'], 'what names and describes it');
    },
  },
  {
    name: 'Timeline takes Tab to the current event, then to the link inside it, then out',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline');
      await focus('timeline-before');
      await keyAtPage('Tab');
      equal(await focusedId(), item('shipped'), 'the focus after Tab from Before');
      await keyAtPage('Tab');
      equal(await focusedId(), 'orders-link-shipped', 'the focus after a second Tab');
      await keyAtPage('Tab');
      equal(await focusedId(), 'timeline-after', 'the focus after a third Tab');
    },
  },
  {
    name: 'Timeline marks the current event as the current step',
    async run({ tap, attribute, equal }) {
      await tap('page-timeline');
      equal([await attribute(item('shipped'), 'aria-current'), await attribute(item('packed'), 'aria-current')], ['step', null], 'aria-current on Shipped and on Packed');
    },
  },
  {
    name: 'Timeline draws each event\'s marker by its status, filled once complete or current and hollow while upcoming',
    async run({ tap, evaluate, equal }) {
      await tap('page-timeline');
      const fills = await evaluate(`${JSON.stringify(VALUES)}.map((value) => getComputedStyle(document.querySelector('[data-testid="orders-marker-' + value + '"]')).backgroundColor !== 'rgba(0, 0, 0, 0)')`);
      equal(fills, [true, true, true, false], 'whether each event\'s marker is filled');
    },
  },
  {
    name: 'Timeline moves between events with ArrowDown and ArrowUp, and ArrowLeft and ArrowRight do nothing in a vertical list',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline');
      await focus(item('placed'));
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('packed'), 'the focus after ArrowDown from Order placed');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('shipped'), 'the focus after a second ArrowDown');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('packed'), 'the focus after ArrowUp');
      await keyAtPage('ArrowRight');
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), item('packed'), 'the focus after ArrowRight and ArrowLeft');
    },
  },
  {
    name: 'Timeline moves to the first and last events on Home and End, and wraps from the last to the first',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline');
      await focus(item('packed'));
      await keyAtPage('End');
      equal(await focusedId(), item('delivered'), 'the focus after End');
      await keyAtPage('Home');
      equal(await focusedId(), item('placed'), 'the focus after Home');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('delivered'), 'the focus after ArrowUp from the first event');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('placed'), 'the focus after ArrowDown from the last event');
    },
  },
  {
    name: 'Timeline leaves arrow keys on a link inside an event to the link, and Page Down does nothing in a list',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline');
      await focus('orders-link-shipped');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), 'orders-link-shipped', 'the focus after ArrowDown on Track package');
      await focus(item('packed'));
      await keyAtPage('PageDown');
      equal(await focusedId(), item('packed'), 'the focus after Page Down on Packed');
    },
  },
  {
    name: 'Timeline takes Tab back to the event focused last, and keeps only that event in the Tab order',
    async run({ tap, focus, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-timeline');
      equal(await stops(evaluate), [item('shipped')], 'the events in the Tab order at first');
      await focus(item('packed'));
      await keyAtPage('ArrowUp');
      await focus('timeline-before');
      await keyAtPage('Tab');
      equal([await focusedId(), await stops(evaluate)], [item('placed'), [item('placed')]], 'the focus after Tab from Before, and the events in the Tab order');
    },
  },
  {
    name: 'Timeline draws a connector after every event but the last, which moves as events are added and change places',
    async run({ tap, focus, keyAtPage, focusedId, evaluate, attribute, equal }) {
      await tap('page-timeline');
      equal(await connectors(evaluate), [true, true, true, false], 'which events draw a connector');
      await tap('timeline-add');
      equal([await order(evaluate), await connectors(evaluate)], [['confirmed', ...VALUES], [true, true, true, true, false]], 'the events and their connectors after an event is added at the top');
      await tap('timeline-reverse');
      equal([await order(evaluate), await connectors(evaluate)], [[...VALUES].reverse().concat(['confirmed']), [true, true, true, true, false]], 'the events and their connectors once reversed');
      equal(await attribute('orders-connector-delivered', 'aria-hidden'), 'true', 'aria-hidden on the connector of Delivered, now first');
      await focus(item('delivered'));
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('shipped'), 'the focus after ArrowDown from Delivered, now first');
    },
  },
  {
    name: 'Timeline moves the Tab stop with the current step until focus has been inside it',
    async run({ tap, attribute, evaluate, equal }) {
      await tap('page-timeline');
      await tap('timeline-advance');
      equal([await attribute(item('delivered'), 'aria-current'), await attribute(item('delivered'), 'tabindex'), await attribute(item('shipped'), 'tabindex')], ['step', '0', '-1'], 'aria-current and tabindex on Delivered, and tabindex on Shipped, after Advance');
      equal(await stops(evaluate), [item('delivered')], 'the events in the Tab order');
    },
  },
  {
    name: 'Timeline event takes focus from a caller outside it by its ID',
    async run({ tap, focusedId, equal }) {
      await tap('page-timeline');
      await tap('timeline-focus-current');
      equal(await focusedId(), item('shipped'), 'the focus after Focus Current');
    },
  },
  {
    name: 'Timeline hides its markers and connectors from assistive technology',
    async run({ tap, attribute, exposed, equal }) {
      await tap('page-timeline');
      equal([await attribute('orders-marker-packed', 'aria-hidden'), await attribute('orders-connector-packed', 'aria-hidden')], ['true', 'true'], 'aria-hidden on the marker and connector of Packed');
      equal([await exposed('orders-marker-packed'), await exposed('orders-connector-packed')], [false, false], 'whether they are exposed');
    },
  },
  {
    name: 'Timeline that doesn\'t loop stops its arrow keys at either end',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline-no-loop');
      await focus(item('delivered'));
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('delivered'), 'the focus after ArrowDown on the last event');
      await keyAtPage('Home');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('placed'), 'the focus after Home and ArrowUp');
    },
  },
  {
    name: 'Timeline horizontal moves with ArrowRight and ArrowLeft and ignores ArrowDown and ArrowUp',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline-horizontal');
      await focus(item('placed'));
      await keyAtPage('ArrowRight');
      equal(await focusedId(), item('packed'), 'the focus after ArrowRight');
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), item('placed'), 'the focus after ArrowLeft');
      await keyAtPage('ArrowDown');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('placed'), 'the focus after ArrowDown and ArrowUp');
    },
  },
  {
    name: 'Timeline horizontal and right to left moves to the next event with ArrowLeft, and vertical keeps Down and Up',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline-horizontal-rtl');
      await focus(item('packed'));
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), item('shipped'), 'the focus after ArrowLeft from Packed');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), item('packed'), 'the focus after ArrowRight');
      await tap('timeline-back');
      await tap('page-timeline-rtl');
      await focus(item('packed'));
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('shipped'), 'the focus after ArrowDown in a right-to-left vertical timeline');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('packed'), 'the focus after ArrowUp');
    },
  },
  {
    name: 'TimelineFeed is a feed named Order history of one article for each event, not busy until told',
    async run({ tap, one, named, attribute, equal }) {
      await tap('page-timeline-feed');
      equal(await one('feed', 'Order history', EXACT), 'orders', 'the feed named Order history');
      equal(await named('article', ''), VALUES.map(item), 'its articles');
      equal(await named('article', 'Shipped', EXACT), [item('shipped')], 'the article named Shipped');
      equal(await attribute('orders', 'aria-busy'), 'false', 'aria-busy on the feed');
      equal(await Promise.all(VALUES.map(async (v) => [await attribute(item(v), 'aria-posinset'), await attribute(item(v), 'aria-setsize')])), [['1', '4'], ['2', '4'], ['3', '4'], ['4', '4']], 'aria-posinset and aria-setsize on every feed article');
    },
  },
  {
    name: 'TimelineFeed moves between articles with Page Down and Page Up, also from a link inside one, and stays on the last',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline-feed');
      await focus(item('placed'));
      await keyAtPage('PageDown');
      equal(await focusedId(), item('packed'), 'the focus after Page Down from Order placed');
      await keyAtPage('PageUp');
      equal(await focusedId(), item('placed'), 'the focus after Page Up');
      await focus('orders-link-shipped');
      await keyAtPage('PageDown');
      equal(await focusedId(), item('delivered'), 'the focus after Page Down on Track package');
      await keyAtPage('PageDown');
      equal(await focusedId(), item('delivered'), 'the focus after Page Down on the last article');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), item('shipped'), 'the focus after ArrowUp on Delivered');
    },
  },
  {
    name: 'TimelineFeed that is busy says so, and Chrome exposes it as busy',
    async run({ tap, attribute, carrierCall, equal }) {
      await tap('page-timeline-feed-busy');
      equal(await attribute('orders', 'aria-busy'), 'true', 'aria-busy on the feed');
      await carrierCall('Accessibility.enable', {});
      const { nodes } = await carrierCall('Accessibility.getFullAXTree', {});
      const feed = nodes.find((node) => node.role?.value === 'feed');
      equal(Boolean((feed?.properties ?? []).find((property) => property.name === 'busy')?.value?.value), true, 'the busy property of the feed in Chrome\'s accessibility tree');
    },
  },
  {
    name: 'Timeline of 300 events takes Tab to its current event and moves to either end with End and Home',
    async run({ tap, focus, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-timeline-long');
      equal(await evaluate(`document.querySelectorAll('[data-testid^="long-item-"]').length`), 300, 'the events rendered');
      equal(await evaluate(`[...document.querySelectorAll('[data-testid="long"] [tabindex="0"]')].map((el) => el.dataset.testid)`), ['long-item-e150'], 'the event in the Tab order');
      await focus('long-item-e150');
      await keyAtPage('End');
      equal(await focusedId(), 'long-item-e299', 'the focus after End');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), 'long-item-e0', 'the focus after ArrowDown from the last event');
      await keyAtPage('ArrowUp');
      await keyAtPage('Home');
      equal(await focusedId(), 'long-item-e0', 'the focus after ArrowUp and Home');
    },
  },
  {
    name: 'Timeline writes no empty reference: an event without a title, a time or a description points only at parts in the page, and is named and described by the text it has',
    async run({ tap, evaluate, ax, equal }) {
      await tap('page-timeline-sparse');
      const refs = await evaluate(`[...document.querySelectorAll('[data-testid^="sparse-item-"]')].map((el) => ['aria-labelledby', 'aria-describedby'].map((name) => { const value = el.getAttribute(name); return value === null ? 'none' : value.trim() === '' ? 'empty' : value.split(/\\s+/).every((ref) => document.getElementById(ref)) ? 'resolves' : 'missing'; }).join(' '))`);
      equal(refs, ['resolves resolves', 'resolves resolves', 'resolves resolves'], 'each event\'s aria-labelledby and aria-describedby');
      const untitled = await ax('sparse-item-untitled');
      const bare = await ax('sparse-item-bare');
      const dated = await ax('sparse-item-dated');
      equal([untitled?.name ?? '', untitled?.description, bare?.name, bare?.description ?? '', dated?.name, dated?.description], ['', 'A note without a title.', 'Bare', '', 'Dated', 'Nov 9'], 'the names and descriptions Chrome exposes');
    },
  },
  {
    name: 'TimelineFeed horizontal and right to left moves to the next article with ArrowLeft, and Page Down still moves to the next',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-timeline-feed-horizontal-rtl');
      await focus(item('packed'));
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), item('shipped'), 'the focus after ArrowLeft from Packed');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), item('packed'), 'the focus after ArrowRight');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), item('packed'), 'the focus after ArrowDown in a horizontal feed');
      await keyAtPage('PageDown');
      equal(await focusedId(), item('shipped'), 'the focus after Page Down');
    },
  },
  {
    name: 'Timeline exposes its list of events named by their titles with no findings, as a list and as a feed',
    async run({ tap, elements, findings, equal }) {
      await tap('page-timeline');
      const found = (await elements()).filter((element) => element.via === 'self' && ['list', 'listitem', 'link'].includes(element.role) && (element.testId?.startsWith('orders') ?? false)).map((element) => `${element.role} ${element.name}`);
      equal(found, ['list Order history', ...TITLES.flatMap((title) => (title === 'Shipped' ? ['listitem Shipped', 'link Track package'] : [`listitem ${title}`]))], 'the list, its events and the link');
      equal(await findings(), [], 'tree --ax findings for the list');
      await tap('timeline-back');
      await tap('page-timeline-feed-busy');
      const feed = (await elements()).filter((element) => element.via === 'self' && ['feed', 'article'].includes(element.role)).map((element) => `${element.role} ${element.name}`);
      equal(feed, ['feed Order history', ...TITLES.map((title) => `article ${title}`)], 'the feed and its articles');
      equal(await findings(), [], 'tree --ax findings for the busy feed');
    },
  },
  {
    name: 'Timeline has no layout finding at the largest text size, vertical, horizontal or as a feed, with focus on an event',
    async run({ tap, focus, largestText, equal }) {
      await tap('page-timeline');
      await focus(item('shipped'));
      equal(await largestText('the timeline page'), [], 'largest text size findings on the timeline page');
      await tap('timeline-back');
      await tap('page-timeline-horizontal');
      equal(await largestText('the horizontal timeline page'), [], 'largest text size findings on the horizontal timeline page');
      await tap('timeline-back');
      await tap('page-timeline-feed-busy');
      equal(await largestText('the busy feed page'), [], 'largest text size findings on the busy feed page');
    },
  },
  {
    name: 'Timeline and TimelineFeed focus, Tab stop and prevented keys follow upstream\'s timeline over every sequence in the recorded corpus, driven through the components themselves',
    async run({ tap, evaluate, equal }) {
      await tap('page-timeline-replay');
      const mismatches = [];
      for (const c of CORPUS.cases) {
        const got = await evaluate(`((reset, steps) => {
          const area = document.querySelector('[data-testid="timeline-replay"]');
          for (const value of ['', reset]) {
            area.value = value;
            area.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
          }
          const read = (prevented) => {
            const active = document.activeElement?.dataset?.testid ?? '';
            const focused = active.startsWith('replay-item-') ? active.slice('replay-item-'.length) : active.startsWith('replay-link-') ? 'link:' + active.slice('replay-link-'.length) : '-';
            const stop = [...document.querySelectorAll('[data-testid^="replay-item-"][tabindex="0"]')].map((el) => el.dataset.testid.slice('replay-item-'.length)).join('+');
            return focused + '/' + stop + '/' + (prevented ? 1 : 0);
          };
          return steps.map((step) => {
            const [kind, name, mods = ''] = step.split(' ');
            let prevented = false;
            if (kind === 'tab') document.querySelector('[data-testid^="replay-item-"][tabindex="0"]')?.focus();
            else if (kind === 'leave') document.querySelector('[data-testid="replay-outside"]').focus();
            else if (kind === 'link') document.querySelector('[data-testid="replay-link-' + name + '"]').focus();
            else {
              const target = document.activeElement;
              if (target?.dataset?.testid?.startsWith('replay-')) {
                const event = new KeyboardEvent('keydown', { key: name, shiftKey: mods.includes('S'), altKey: mods.includes('A'), ctrlKey: mods.includes('C'), metaKey: mods.includes('M'), bubbles: true, cancelable: true });
                target.dispatchEvent(event);
                prevented = event.defaultPrevented;
              }
            }
            return read(prevented);
          });
        })(${JSON.stringify(c.reset)}, ${JSON.stringify(c.steps.map(([step]) => step))})`);
        const want = c.steps.map(([, answer]) => answer);
        if (JSON.stringify(got) !== JSON.stringify(want)) mismatches.push(`${c.reset} ${c.steps.map(([step]) => step).join(', ')}: ${got.join(' ')}, expected ${want.join(' ')}`);
      }
      equal(mismatches.slice(0, 5), [], `sequences whose focus, Tab stop or prevented keys differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Timeline takes Tab to the current event and moves with the arrow keys in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-timeline');
      await w.focus(page, 'timeline-before');
      await w.key(page, 'Tab');
      w.equal(await w.focusedId(page), 'orders-item-shipped', 'the focus after Tab from Before');
      await w.key(page, 'ArrowDown');
      w.equal(await w.focusedId(page), 'orders-item-delivered', 'the focus after ArrowDown');
      await w.key(page, 'Home');
      w.equal(await w.focusedId(page), 'orders-item-placed', 'the focus after Home');
    },
  },
  {
    name: 'Timeline followed link inside an event arrives at its target in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-timeline');
      await w.click(page, 'orders-link-shipped');
      w.equal([await page.evaluate(() => location.hash), await page.evaluate(() => !!document.getElementById('track'))], ['#track', true], 'the location and its target after a click on Track package');
    },
  },
  {
    name: 'Timeline fragment links all have their target in the page, and its IDs are unique',
    async run(s) {
      await s.tap('page-timeline');
      const found = await s.evaluate(`(() => { const root = document.getElementById('orders'); const ids = [root, ...root.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...root.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice under the component, and fragment links whose target is missing');
    },
  },
];
