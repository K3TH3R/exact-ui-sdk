import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./navigation-menu-corpus.json', import.meta.url), 'utf8'));
const CORPUS_ROWS = [...CORPUS.keys.cases.map((row) => [row.slice(0, 6).join(';'), row.slice(6).join(';')]), ...CORPUS.aims.cases.map((row) => [`aim;${row.slice(0, 8).join(';')}`, row[8]])];
const away = (s) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 600, button: 'none' });
const holdLinks = (s) => s.evaluate(`(() => { window.__followed = []; if (window.__holding) return; window.__holding = true; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { window.__followed.push(e.defaultPrevented ? 'prevented' : (a.getAttribute('data-exact-href') ?? a.getAttribute('href'))); e.preventDefault(); } }); })()`);
const followed = (s) => s.evaluate('window.__followed');
const shown = (s, item) => s.visible(`main-panel-${item}`);
const both = async (s) => [await shown(s, 'products'), await shown(s, 'resources')];
const trigger = (item) => `main-trigger-${item}`;
const link = (item, at) => `main-link-${item}-${at}`;
const move = (s, x, y) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
async function crossResources(s) {
  const from = await s.boxOf(trigger('products'));
  const to = await s.boxOf('main-content-products');
  const other = await s.boxOf(trigger('resources'));
  const start = [from.x + from.width - 6, from.y + 6];
  const end = [to.x + to.width * 0.75, to.y + to.height * 0.8];
  const path = Array.from({ length: 24 }, (_, i) => [start[0] + ((end[0] - start[0]) * (i + 1)) / 24, start[1] + ((end[1] - start[1]) * (i + 1)) / 24]);
  const on = ([x, y]) => x >= other.x && x <= other.x + other.width && y >= other.y && y <= other.y + other.height;
  const lastOn = path.map(on).lastIndexOf(true);
  if (lastOn < 0) throw new Error(`the path does not cross Resources: ${JSON.stringify({ from, to, other })}`);
  await move(s, start[0], start[1]);
  for (const [x, y] of path.slice(0, lastOn + 1)) await move(s, x, y);
  return other;
}
const usableAt = async (s, opener, ids) => {
  await s.evaluate(`document.getElementById(${JSON.stringify(opener)}).scrollIntoView({ block: 'start' })`);
  await s.wait(32);
  return s.evaluate(`${JSON.stringify(ids)}.map((id) => { const el = document.getElementById(id); if (!el) return id + ' missing'; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [id, el.contains(hit), r.x >= -0.5 && r.x + r.width <= innerWidth + 0.5 && r.y >= -0.5 && r.y + r.height <= innerHeight + 0.5].join(' '); })`);
};
const overlaysOnly = (lines, subject) => lines.filter((line) => !new RegExp(`^\\s*overlap\\s+${subject}`).test(line));
const PRODUCTS = [link('products', 0), link('products', 1), link('products', 2)];

export default [
  {
    name: 'NavigationMenu opens a panel when the pointer rests on its trigger, after its delay and not before, saying so on the trigger',
    async run(s) {
      await s.tap('page-menu-400');
      s.equal([await s.count('a[href$="#engagement"]'), await s.visible(link('products', 1))], [1, false], 'the closed Products panel\'s Engagement link, in the page and out of sight');
      await s.hover(trigger('products'));
      await s.wait(380);
      s.equal(await shown(s, 'products'), false, 'the Products panel 380 ms after the pointer came onto its trigger');
      await s.wait(32);
      s.equal([await shown(s, 'products'), await s.attribute(trigger('products'), 'aria-expanded'), await s.attribute(trigger('products'), 'aria-controls')], [true, 'true', 'main-content-products'], 'the panel, aria-expanded and aria-controls once the 400 ms delay ended');
      s.equal(await s.lastAction(), 'products: trigger-hover', 'the reported change');
    },
  },
  {
    name: 'NavigationMenu switches panels at once when the pointer moves to another trigger while one is open',
    async run(s) {
      await s.tap('page-menu-600');
      await s.hover(trigger('products'));
      await s.wait(620);
      s.equal(await shown(s, 'products'), true, 'the Products panel after its delay');
      await s.hover(trigger('resources'));
      await s.wait(32);
      s.equal([await both(s), await s.lastAction()], [[false, true], 'resources: trigger-hover'], 'the panels and the change just after the pointer moved onto Resources');
    },
  },
  {
    name: 'NavigationMenu closes its close delay after the pointer leaves the trigger and the panel, and the pointer moving into the panel keeps it open',
    async run(s) {
      await s.tap('page-menu-close-400');
      await s.hover(trigger('products'));
      await s.wait(80);
      await s.hover(link('products', 2));
      await s.wait(600);
      s.equal(await shown(s, 'products'), true, 'the panel 600 ms after the pointer moved onto Security inside it');
      await away(s);
      await s.wait(380);
      s.equal(await shown(s, 'products'), true, 'the panel 380 ms after the pointer left');
      await s.wait(32);
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: trigger-hover'], 'the panel and the change once the 400 ms close delay ended');
    },
  },
  {
    name: 'NavigationMenu opening on hover leaves focus where it was',
    async run(s) {
      await s.tap('page-menu');
      await s.focus('menu-before');
      await s.hover(trigger('products'));
      await s.wait(80);
      s.equal([await shown(s, 'products'), await s.focusedId()], [true, 'menu-before'], 'the panel and the focus after the pointer rested on Products');
    },
  },
  {
    name: 'NavigationMenu opens a panel on a click on its trigger and closes it on a second click, and a click on a trigger the pointer opened keeps it open',
    async run(s) {
      await s.tap('page-menu-2000');
      await s.mouseClickOn(trigger('products'));
      s.equal([await shown(s, 'products'), await s.lastAction()], [true, 'products: trigger-press'], 'the panel and the change after a click');
      await s.mouseClickOn(trigger('products'));
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: trigger-press'], 'the panel and the change after a second click');
      await s.tap('menu-back');
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      await s.mouseClickOn(trigger('products'));
      await s.wait(200);
      s.equal(await shown(s, 'products'), true, 'the panel the pointer opened, after a click on its trigger');
      await away(s);
      await s.wait(200);
      s.equal(await shown(s, 'products'), true, 'the panel 200 ms after the pointer left, since the click kept it open');
    },
  },
  {
    name: 'NavigationMenu closes its panel on a press outside, and reports it as one',
    async run(s) {
      await s.tap('page-menu-2000');
      await s.mouseClickOn(trigger('products'));
      await s.mouseAt(5, 600);
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: outside-press'], 'the panel and the change after a press outside');
    },
  },
  {
    name: 'NavigationMenu panel the pointer opened closes on Escape and stays closed while the pointer rests on its trigger',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      await s.keyAtPage('Escape');
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: escape-key'], 'the panel and the change after Escape');
      const box = await s.boxOf(trigger('products'));
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + box.width / 2 + 3, y: box.y + box.height / 2, button: 'none' });
      await s.wait(300);
      s.equal(await shown(s, 'products'), false, 'the panel 300 ms after the pointer moved on its trigger');
    },
  },
  {
    name: 'NavigationMenu keeps working after the pointer sweeps across every trigger',
    async run(s) {
      await s.tap('page-menu');
      const first = await s.boxOf(trigger('products'));
      const last = await s.boxOf('main-item-pricing');
      const y = first.y + first.height / 2;
      for (let pass = 0; pass < 3; pass += 1) {
        for (let step = 0; step <= 6; step += 1) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: first.x - 10 + ((last.x + last.width + 20 - first.x) * step) / 6, y, button: 'none' });
        await s.wait(16);
      }
      await away(s);
      await s.wait(200);
      await s.hover(trigger('resources'));
      await s.wait(80);
      s.equal(await both(s), [false, true], 'the panels after the sweeps and a rest on Resources');
      await holdLinks(s);
      await s.mouseClickOn(link('resources', 0));
      s.equal(await followed(s), ['#blog'], 'the address a click on Blog followed');
    },
  },
  {
    name: 'NavigationMenu keeps the open panel while the pointer crosses another trigger on its way to the panel',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      const from = await s.boxOf(trigger('products'));
      const to = await s.boxOf('main-content-products');
      const other = await s.boxOf(trigger('resources'));
      const start = [from.x + from.width - 6, from.y + 6];
      const end = [to.x + to.width * 0.75, to.y + to.height * 0.8];
      const path = Array.from({ length: 24 }, (_, i) => [start[0] + ((end[0] - start[0]) * (i + 1)) / 24, start[1] + ((end[1] - start[1]) * (i + 1)) / 24]);
      s.equal(path.some(([x, y]) => x >= other.x && x <= other.x + other.width && y >= other.y && y <= other.y + other.height), true, `whether the path crosses Resources, ${JSON.stringify({ from, to, other })}`);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: start[0], y: start[1], button: 'none' });
      for (const [x, y] of path) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.wait(32);
      s.equal(await both(s), [true, false], 'the panels after the pointer crossed Resources into the Products panel');
      await s.wait(400);
      s.equal(await both(s), [true, false], 'the panels 400 ms later');
    },
  },
  {
    name: 'NavigationMenu switches to another trigger the pointer rests on, on its way to the open panel',
    async run(s) {
      await s.tap('page-menu');
      const products = await s.boxOf(trigger('products'));
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: products.x + products.width - 6, y: products.y + 6, button: 'none' });
      await s.wait(100);
      s.equal(await both(s), [true, false], 'the panels after the pointer rested on Products');
      const resources = await s.boxOf(trigger('resources'));
      const start = [products.x + products.width - 6, products.y + 6];
      const end = [resources.x + 12, resources.y + resources.height - 4];
      for (let i = 1; i <= 4; i += 1) await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: start[0] + ((end[0] - start[0]) * i) / 4, y: start[1] + ((end[1] - start[1]) * i) / 4, button: 'none' });
      await s.wait(16);
      s.equal(await both(s), [true, false], 'the panels just after the pointer reached Resources on its way to the panel');
      await s.wait(320);
      s.equal([await both(s), await s.lastAction()], [[false, true], 'resources: trigger-hover'], 'the panels and the change once the pointer rested on Resources');
    },
  },
  {
    name: 'NavigationMenu closes a panel the pointer opened after its close delay once the pointer, crossing another trigger toward it, leaves that trigger for the page or out of the navigation',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      await crossResources(s);
      await s.wait(16);
      s.equal(await both(s), [true, false], 'the panels while the pointer is on Resources on its way to the Products panel');
      await away(s);
      await s.wait(400);
      s.equal([await both(s), await s.lastAction()], [[false, false], 'close: trigger-hover'], 'the panels and the change 400 ms after the pointer left Resources for the page');
      await s.hover(trigger('products'));
      await s.wait(400);
      const other = await crossResources(s);
      await move(s, other.x + other.width / 2, Math.max(1, other.y - 30));
      await s.wait(400);
      s.equal(await both(s), [false, false], 'the panels 400 ms after the pointer left Resources upward, out of the navigation');
    },
  },
  {
    name: 'NavigationMenu opens a panel at once within 300 ms of the last one closing, and after its delay once that has passed',
    async run(s) {
      await s.tap('page-menu-400');
      await s.hover(trigger('products'));
      await s.wait(420);
      s.equal(await both(s), [true, false], 'the Products panel after its 400 ms delay');
      await s.keyAtPage('Escape');
      await away(s);
      await s.wait(100);
      await s.hover(trigger('resources'));
      await s.wait(16);
      s.equal(await both(s), [false, true], 'the panels 16 ms after the pointer came onto Resources, 100 ms after Escape closed Products');
      await s.keyAtPage('Escape');
      await away(s);
      await s.wait(500);
      await s.hover(trigger('products'));
      await s.wait(100);
      s.equal(await both(s), [false, false], 'the panels 100 ms after the pointer came onto Products, 500 ms after the last close');
      await s.wait(320);
      s.equal(await both(s), [true, false], 'the panels once the 400 ms delay ended');
    },
  },
  {
    name: 'NavigationMenu closes at once with a close delay of 0',
    async run(s) {
      await s.tap('page-menu-close-0');
      await s.hover(trigger('products'));
      await s.wait(80);
      s.equal(await shown(s, 'products'), true, 'the panel the pointer opened');
      await away(s);
      await s.wait(16);
      s.equal(await shown(s, 'products'), false, 'the panel a frame after the pointer left');
    },
  },
  {
    name: 'NavigationMenu sharing its state with another menu opens the other\'s panel after its delay as the pointer moves onto its trigger, closing the first',
    async run(s) {
      await s.tap('page-menu-for');
      await s.hover('fa-trigger-products');
      await s.wait(80);
      s.equal([await s.visible('fa-panel-products'), await s.visible('fb-panel-products')], [true, false], 'the panels after the pointer rested on the first menu\'s Products');
      await s.hover('fb-trigger-products');
      await s.wait(32);
      s.equal(await s.text('menu-state'), 'fa|products|hover|products|out', 'the shared state just after the pointer came onto the second menu\'s Products');
      await s.wait(570);
      s.equal([await s.visible('fa-panel-products'), await s.visible('fb-panel-products'), await s.text('menu-state')], [false, true, 'fb|products|hover||out'], 'the panels and the state 600 ms later');
      await away(s);
      await s.wait(400);
      s.equal([await s.visible('fb-panel-products'), await s.text('menu-state')], [false, '||||out'], 'the panel and the state 400 ms after the pointer left');
    },
  },
  {
    name: 'NavigationMenu link click reaches the page\'s own click handlers while its panel is still open, then closes the menu, and middle and Meta clicks leave it open',
    async run(s) {
      await s.tap('page-menu-2000');
      await s.mouseClickOn(trigger('products'));
      await s.evaluate(`(() => { window.__seen = []; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { const p = document.querySelector('[data-testid="main-panel-products"]'); window.__seen.push([a.getAttribute('data-exact-href') ?? a.getAttribute('href'), !!p && p.checkVisibility()]); e.preventDefault(); } }); document.addEventListener('auxclick', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { window.__seen.push(['aux', a.getAttribute('data-exact-href') ?? a.getAttribute('href')]); e.preventDefault(); } }); })()`);
      const box = await s.boxOf(link('products', 1));
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      for (const [button, modifiers] of [['middle', 0], ['left', 4]]) {
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'middle' ? 4 : 1, clickCount: 1, modifiers });
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1, modifiers });
        await s.wait(50);
      }
      s.equal(await both(s), [true, false], 'the panels after a middle click and a Meta click on Engagement');
      await s.mouseClickOn(link('products', 1));
      await s.wait(50);
      s.equal([await s.evaluate('window.__seen'), await both(s)], [[['aux', '#engagement'], ['#engagement', true], ['#engagement', true]], [false, false]], 'what the page\'s click handler saw, with the panel still open, and the panels after the plain click');
    },
  },
  {
    name: 'NavigationMenu closes a panel a tap opened on a second tap within a second, and opens nothing from the mouse events after it',
    async run(s) {
      await s.tap('page-menu');
      await s.touchTap(trigger('products'));
      await s.wait(300);
      s.equal(await shown(s, 'products'), true, 'the panel after a tap');
      await s.touchTap(trigger('products'));
      await s.wait(100);
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: trigger-press'], 'the panel and the change after a second tap 300 ms later');
      const box = await s.boxOf(trigger('products'));
      await move(s, box.x + box.width / 2, box.y + box.height / 2);
      await s.wait(300);
      s.equal(await shown(s, 'products'), false, 'the panel 300 ms after a mouse move onto the trigger right after the tap');
    },
  },
  {
    name: 'NavigationMenu opens a panel on a tap on its trigger and closes it on another tap',
    async run(s) {
      await s.tap('page-menu');
      await s.touchTap(trigger('products'));
      await s.wait(100);
      s.equal([await shown(s, 'products'), await s.lastAction()], [true, 'products: trigger-press'], 'the panel and the change after a tap on Products');
      await s.wait(1100);
      await s.touchTap(trigger('products'));
      await s.wait(100);
      s.equal([await shown(s, 'products'), await s.lastAction()], [false, 'close: trigger-press'], 'the panel and the change after a second tap');
      await s.wait(400);
      s.equal(await shown(s, 'products'), false, 'the panel 400 ms after the second tap');
    },
  },
  {
    name: 'NavigationMenu takes Tab through its triggers and links in order while closed',
    async run(s) {
      await s.tap('page-menu');
      await s.focus('menu-before');
      const order = [];
      for (let i = 0; i < 4; i += 1) {
        await s.keyAtPage('Tab');
        order.push(await s.focusedId());
      }
      s.equal(order, [trigger('products'), trigger('resources'), 'main-item-pricing', 'menu-after'], 'the focus after each Tab from Before');
    },
  },
  {
    name: 'NavigationMenu opens a panel on Enter with focus left on its trigger, and Space toggles it',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      s.equal([await shown(s, 'products'), await s.focusedId(), await s.lastAction()], [true, trigger('products'), 'products: trigger-press'], 'the panel, the focus and the change after Enter');
      await s.keyAtFocus(' ');
      s.equal([await shown(s, 'products'), await s.focusedId()], [false, trigger('products')], 'the panel and the focus after Space');
      await s.keyAtFocus(' ');
      s.equal(await shown(s, 'products'), true, 'the panel after a second Space');
    },
  },
  {
    name: 'NavigationMenu switches panels on Enter on another trigger',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      await s.focus(trigger('resources'));
      await s.keyAtFocus('Enter');
      s.equal(await both(s), [false, true], 'the panels after Enter on Resources');
    },
  },
  {
    name: 'NavigationMenu takes Tab from an open trigger into its panel, past its last link to the next item, and Shift+Tab back to its trigger',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), link('products', 0), 'the focus after Tab from the open Products');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), link('products', 1), 'the focus after a second Tab');
      await s.keyAtPage('Shift+Tab');
      await s.keyAtPage('Shift+Tab');
      s.equal([await s.focusedId(), await shown(s, 'products')], [trigger('products'), true], 'the focus and the panel after Shift+Tab twice');
      await s.focus(trigger('resources'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'main-item-pricing', 'the focus after Tab past Guides, the last link of Resources');
    },
  },
  {
    name: 'NavigationMenu takes Shift+Tab from the item after an open panel back into the panel, and Tab from there past the panel out of the navigation, closing it',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('resources'));
      await s.keyAtFocus('Enter');
      await s.focus('main-item-pricing');
      await s.keyAtPage('Shift+Tab');
      s.equal(await s.focusedId(), link('resources', 1), 'the focus after Shift+Tab from Pricing');
      await s.focus('main-item-pricing');
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await shown(s, 'resources'), await s.lastAction()], ['menu-after', false, 'close: focus-out'], 'the focus, the panel and the change after Tab from Pricing');
    },
  },
  {
    name: 'NavigationMenu closes on Escape inside a panel and returns focus to its trigger, and on Escape on an open trigger',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Escape');
      s.equal([await shown(s, 'products'), await s.focusedId(), await s.lastAction()], [false, trigger('products'), 'close: escape-key'], 'the panel, the focus and the change after Escape on Analytics');
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Escape');
      s.equal([await shown(s, 'products'), await s.focusedId()], [false, trigger('products')], 'the panel and the focus after Escape on the open trigger');
    },
  },
  {
    name: 'NavigationMenu closes its panel as focus leaves the navigation',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('resources'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Shift+Tab');
      s.equal([await s.focusedId(), await shown(s, 'resources')], [trigger('products'), true], 'the focus and the panel after Shift+Tab to Products');
      await s.keyAtPage('Shift+Tab');
      s.equal([await s.focusedId(), await shown(s, 'resources'), await s.lastAction()], ['menu-before', false, 'close: focus-out'], 'the focus, the panel and the change after Shift+Tab to Before');
    },
  },
  {
    name: 'NavigationMenu moves between top-level items with ArrowRight and ArrowLeft, stopping at the ends, and leaves modified arrows alone',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), trigger('resources'), 'the focus after ArrowRight');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'main-item-pricing', 'the focus after a second ArrowRight');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'main-item-pricing', 'the focus after ArrowRight on the last item');
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), trigger('resources'), 'the focus after ArrowLeft');
      await s.keyAtPage('Alt+ArrowLeft');
      s.equal(await s.focusedId(), trigger('resources'), 'the focus after Alt+ArrowLeft');
      await s.keyAtPage('Home');
      s.equal(await s.focusedId(), trigger('products'), 'the focus after Home');
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), trigger('products'), 'the focus after ArrowLeft on the first item');
      await s.keyAtPage('End');
      s.equal(await s.focusedId(), 'main-item-pricing', 'the focus after End');
    },
  },
  {
    name: 'NavigationMenu opens a panel on ArrowDown on its trigger and moves focus to its first link, and moves into an open panel on ArrowDown',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtPage('ArrowDown');
      s.equal([await shown(s, 'products'), await s.focusedId()], [true, link('products', 0)], 'the panel and the focus after ArrowDown on Products');
      await s.focus(trigger('products'));
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), link('products', 0), 'the focus after ArrowDown on the open Products');
    },
  },
  {
    name: 'NavigationMenu lands arrow keys pressed without waiting: three ArrowDown from Products reach Security',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.rawKeys(['ArrowDown', 'ArrowDown', 'ArrowDown']);
      s.equal([await shown(s, 'products'), await s.focusedId()], [true, link('products', 2)], 'the panel and the focus after the keys');
    },
  },
  {
    name: 'NavigationMenu moves between the links in a panel with ArrowDown and ArrowUp, Home and End, stopping at the ends',
    async run(s) {
      await s.tap('page-menu');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Tab');
      const seen = [];
      for (const key of ['ArrowDown', 'ArrowUp', 'End', 'ArrowDown', 'Home', 'ArrowUp', 'ArrowRight', 'ArrowLeft']) {
        await s.keyAtPage(key);
        seen.push(PRODUCTS.indexOf(await s.focusedId()));
      }
      s.equal(seen, [1, 0, 2, 2, 0, 0, 1, 0], 'the link focused after each key');
    },
  },
  {
    name: 'NavigationMenu vertical moves between items with ArrowDown and ArrowUp, and opens a panel toward the inline end',
    async run(s) {
      await s.tap('page-menu-vertical');
      await s.focus(trigger('products'));
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), trigger('resources'), 'the focus after ArrowDown');
      await s.keyAtPage('ArrowUp');
      s.equal(await s.focusedId(), trigger('products'), 'the focus after ArrowUp');
      await s.keyAtPage('ArrowRight');
      s.equal([await shown(s, 'products'), await s.focusedId()], [true, link('products', 0)], 'the panel and the focus after ArrowRight');
      const panel = await s.boxOf('main-panel-products');
      const opener = await s.boxOf(trigger('products'));
      s.equal(panel.x >= opener.x + opener.width - 1, true, 'whether the panel opens to the right of its trigger');
    },
  },
  {
    name: 'NavigationMenu right to left moves to the next item with ArrowLeft and lines its panel up with its trigger\'s right edge',
    async run(s) {
      await s.tap('page-menu-rtl');
      await s.focus(trigger('products'));
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), trigger('resources'), 'the focus after ArrowLeft');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), trigger('products'), 'the focus after ArrowRight');
      await s.keyAtFocus('Enter');
      const panel = await s.boxOf('main-panel-products');
      const opener = await s.boxOf(trigger('products'));
      s.equal([Math.abs(panel.x + panel.width - (opener.x + opener.width)) <= 1, panel.y >= opener.y + opener.height - 1], [true, true], 'whether the panel lines up with the trigger\'s right edge, below it');
    },
  },
  {
    name: 'NavigationMenu panel opens below its trigger, lined up with its start',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('resources'));
      await s.wait(80);
      const panel = await s.boxOf('main-panel-resources');
      const opener = await s.boxOf(trigger('resources'));
      s.equal([panel.y >= opener.y + opener.height - 1, Math.abs(panel.x - opener.x) <= 1], [true, true], 'whether the panel is below Resources and lined up with its left edge');
    },
  },
  {
    name: 'NavigationMenu link in a panel follows its address and closes the menu, and Enter on a link follows it',
    async run(s) {
      await s.tap('page-menu-2000');
      await holdLinks(s);
      await s.mouseClickOn(trigger('products'));
      await s.mouseClickOn(link('products', 1));
      await s.wait(32);
      s.equal([await followed(s), await shown(s, 'products'), await s.lastAction()], [['#engagement'], false, 'close: link-press'], 'the followed address, the panel and the change after a click on Engagement');
      await s.focus(trigger('products'));
      await s.keyAtFocus('Enter');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Enter');
      await s.wait(32);
      s.equal([await followed(s), await shown(s, 'products'), await s.focusedId()], [['#engagement', '#analytics'], false, trigger('products')], 'the followed addresses, the panel and the focus after Enter on Analytics');
    },
  },
  {
    name: 'NavigationMenu link pressed with a modifier opens elsewhere and leaves the menu open',
    async run(s) {
      await s.tap('page-menu-2000');
      await holdLinks(s);
      await s.mouseClickOn(trigger('products'));
      await s.tapWith(link('products', 1), ['Control']);
      s.equal([await followed(s), await shown(s, 'products')], [['#engagement'], true], 'the followed address and the panel after Control+click on Engagement');
    },
  },
  {
    name: 'NavigationMenu whose links keep it open follows a link and leaves the panel open',
    async run(s) {
      await s.tap('page-menu-keep');
      await holdLinks(s);
      await s.mouseClickOn(trigger('products'));
      await s.mouseClickOn(link('products', 1));
      await s.wait(32);
      s.equal([await followed(s), await shown(s, 'products')], [['#engagement'], true], 'the followed address and the panel after a click on Engagement');
    },
  },
  {
    name: 'NavigationMenu marks the current page\'s link',
    async run(s) {
      await s.tap('page-menu');
      s.equal([await s.attribute('main-item-pricing', 'aria-current'), await s.attribute(trigger('products'), 'aria-current')], ['page', null], 'aria-current on Pricing and on Products');
      await s.mouseClickOn('spare-trigger-docs');
      s.equal(await s.attribute('spare-link-docs-0', 'aria-current'), 'page', 'aria-current on Start here inside the Docs panel');
    },
  },
  {
    name: 'NavigationMenu without hover opening opens nothing when the pointer rests on a trigger, and a click still opens it',
    async run(s) {
      await s.tap('page-menu-no-hover');
      await s.hover(trigger('products'));
      await s.wait(300);
      s.equal(await shown(s, 'products'), false, 'the panel 300 ms after the pointer came onto Products');
      await s.mouseClickOn(trigger('products'));
      s.equal(await shown(s, 'products'), true, 'the panel after a click');
    },
  },
  {
    name: 'NavigationMenu panel stays open while focus is in it, even when the pointer leaves',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      await s.focus(link('products', 0));
      await away(s);
      await s.wait(300);
      s.equal([await shown(s, 'products'), await s.focusedId()], [true, link('products', 0)], 'the panel and the focus 300 ms after the pointer left');
    },
  },
  {
    name: 'NavigationMenu opens from the start on the item its state holds, its trigger expanded',
    async run(s) {
      await s.tap('page-menu-open');
      s.equal([await shown(s, 'products'), await s.attribute(trigger('products'), 'aria-expanded')], [true, 'true'], 'the Products panel and aria-expanded at first');
    },
  },
  {
    name: 'NavigationMenu opens, switches and closes on its caller\'s state, which reports why',
    async run(s) {
      await s.tap('page-menu');
      await s.focus('menu-set-resources');
      await s.keyAtFocus('Enter');
      s.equal([await both(s), await s.lastAction()], [[false, true], 'resources: imperative'], 'the panels and the change after the caller opens Resources');
      await s.hover(trigger('products'));
      await s.wait(16);
      s.equal([await both(s), await s.lastAction()], [[true, false], 'products: trigger-hover'], 'the panels and the change after the pointer moves onto Products');
      await s.focus('menu-set-close');
      await s.keyAtFocus('Enter');
      s.equal([await both(s), await s.lastAction()], [[false, false], 'close: imperative'], 'the panels and the change after the caller closes the menu');
    },
  },
  {
    name: 'NavigationMenu leaves the menu as it was when its caller refuses a change, and takes the next one',
    async run(s) {
      await s.tap('page-menu-refuse');
      await s.mouseClickOn(trigger('resources'));
      s.equal([await both(s), await s.attribute(trigger('resources'), 'aria-expanded')], [[false, false], 'false'], 'the panels and aria-expanded after a refused click on Resources');
      await s.mouseClickOn(trigger('products'));
      s.equal(await both(s), [true, false], 'the panels after a click on Products');
    },
  },
  {
    name: 'NavigationMenu reports why it opened, switched and closed',
    async run(s) {
      await s.tap('page-menu');
      await s.hover(trigger('products'));
      await s.wait(80);
      s.equal(await s.lastAction(), 'products: trigger-hover', 'the change after the pointer rested on Products');
      await s.hover(trigger('resources'));
      s.equal(await s.lastAction(), 'resources: trigger-hover', 'the change after the pointer moved onto Resources');
      await s.keyAtPage('Escape');
      s.equal(await s.lastAction(), 'close: escape-key', 'the change after Escape');
    },
  },
  {
    name: 'NavigationMenu disabled trigger opens nothing and takes no focus',
    async run(s) {
      await s.tap('page-menu');
      await s.hover('spare-trigger-locked');
      await s.wait(80);
      s.equal([await s.visible('spare-panel-locked'), await s.attribute('spare-trigger-locked', 'disabled')], [false, ''], 'the Locked panel and its trigger\'s disabled attribute');
      await s.focus('spare-trigger-docs');
      await s.keyAtPage('ArrowRight');
      s.equal(await s.focusedId(), 'spare-item-about', 'the focus after ArrowRight from Docs, past Locked');
    },
  },
  {
    name: 'NavigationMenu is a navigation landmark named Main of buttons that say whether their panel is expanded, with no menu roles and no findings',
    async run(s) {
      await s.tap('page-menu');
      s.equal(await s.one('navigation', 'Main', EXACT), 'main', 'the navigation landmark named Main');
      const ax = await s.ax(trigger('products'));
      s.equal([ax?.role, ax?.name, ax?.states?.expanded], ['button', 'Products', false], 'the role, name and expanded state of Products');
      await s.mouseClickOn(trigger('products'));
      const found = (await s.elements()).filter((element) => element.via === 'self' && (element.testId?.startsWith('main') ?? false) && ['button', 'link', 'list', 'navigation', 'menu', 'menuitem'].includes(element.role)).map((element) => `${element.role} ${element.name}${element.states?.expanded ? ' [expanded]' : ''}`.trim());
      s.equal(found, ['navigation Main', 'list', 'button Products [expanded]', 'list', 'link Analytics', 'link Engagement', 'link Security', 'button Resources', 'link Pricing'], 'the navigation and its parts with the Products panel open');
      s.equal(await s.findings(), [], 'tree --ax findings with the panel open');
    },
  },
  {
    name: 'NavigationMenu has no layout finding at the largest text size while closed, and an open panel laid over the page keeps every link inside the window and reachable at the largest text size',
    async run(s) {
      await s.tap('page-menu-no-hover');
      s.equal(await s.largestText('the navigation menu page'), [], 'largest text size findings with the menu closed');
      for (const [item, count] of [['products', 3], ['resources', 2]]) {
        await s.focus(trigger(item));
        await s.keyAtFocus('Enter');
        s.equal(await shown(s, item), true, `the ${item} panel before the largest text size pass`);
        const lines = await s.largestText(`the navigation menu page with ${item} open`);
        s.equal(overlaysOnly(lines, `main-link-${item}-\\d`), [], `largest text size findings with ${item} open, other than its links laid over the page`);
        s.equal(await shown(s, item), true, `the ${item} panel after the pass`);
        const links = [`main-content-${item}`, ...Array.from({ length: count }, (_, at) => link(item, at))];
        s.equal(await usableAt(s, trigger(item), links), links.map((id) => `${id} true true`), `whether each link of the open ${item} panel is the element at its centre and lies inside the window at the largest text size`);
        await s.focus(trigger(item));
        await s.keyAtFocus('Enter');
        s.equal(await shown(s, item), false, `the ${item} panel after Enter on its trigger`);
      }
    },
  },
  {
    name: 'NavigationMenu keys, steps and the pointer\'s path toward an open panel follow upstream\'s listKey, panelKey, stepIndex, isModified and safe area over every case in the recorded corpus',
    async run(s) {
      await s.tap('page-menu-corpus');
      const answers = [];
      for (let i = 0; i < CORPUS_ROWS.length; i += 60) {
        const chunk = CORPUS_ROWS.slice(i, i + 60);
        await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="menu-corpus"]'), ${JSON.stringify(chunk.map(([input]) => input).join('\n'))})`);
        answers.push(...(await s.evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
      }
      const mismatches = CORPUS_ROWS.map(([input, expected], i) => [input, expected, answers[i]]).filter(([, expected, answer]) => answer !== expected).map(([input, expected, answer]) => `${input} gave ${answer}, expected ${expected}`);
      s.equal(mismatches, [], `cases that differ from upstream's, of ${CORPUS_ROWS.length}`);
    },
  },
  {
    name: 'NavigationMenu whose caller refuses a hover opening asks once while the pointer rests, and asks again when the pointer comes back',
    async run(s) {
      await s.tap('page-menu-refuse-hover');
      await s.hover(trigger('resources'));
      await s.wait(400);
      s.equal([await shown(s, 'resources'), (await s.text('menu-counts')).split('|')[0]], [false, '1'], 'the panel and how often the caller was asked to open Resources, 400 ms after the pointer came to rest');
      await away(s);
      await s.wait(100);
      await s.hover(trigger('resources'));
      await s.wait(200);
      s.equal((await s.text('menu-counts')).split('|')[0], '2', 'how often the caller was asked once the pointer came back');
    },
  },
  {
    name: 'NavigationMenu hands its caller a state only when it changes, over a hover, a click, the pointer leaving and Escape',
    async run(s) {
      await s.tap('page-menu-2000');
      await s.hover(trigger('products'));
      await s.wait(50);
      await s.mouseClickOn(trigger('products'));
      await s.hover(link('products', 0));
      await s.wait(32);
      await away(s);
      await s.wait(100);
      await s.keyAtPage('Escape');
      await s.mouseAt(5, 600);
      await s.wait(32);
      s.equal((await s.text('menu-counts')).split('|')[1], '0', 'unchanged states handed to the caller');
    },
  },
  {
    name: 'NavigationMenu opens on a second ArrowDown after its caller refused the first, and moves focus into the panel',
    async run(s) {
      await s.tap('page-menu-refuse-once');
      await s.focus(trigger('resources'));
      await s.keyAtPage('ArrowDown');
      s.equal([await shown(s, 'resources'), await s.focusedId()], [false, trigger('resources')], 'the panel and the focus after a refused ArrowDown');
      await s.wait(120);
      await s.keyAtPage('ArrowDown');
      s.equal([await shown(s, 'resources'), await s.focusedId()], [true, link('resources', 0)], 'the panel and the focus after a second ArrowDown, which the caller takes');
    },
  },
  {
    name: 'NavigationMenu followed link arrives at its target in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-menu-2000', { clock: 'playwright' });
      await w.click(page, 'main-trigger-products');
      await w.advance(page, 32);
      await w.click(page, 'main-link-products-0');
      await w.advance(page, 64);
      w.equal([await page.evaluate(() => location.hash), await page.evaluate(() => !!document.getElementById('analytics'))], ['#analytics', true], 'the location and the element with its fragment as ID after a click on Analytics');
    },
  },
  {
    name: 'NavigationMenu opens on hover after its delay, switches at once, moves into its panel with ArrowDown and takes Tab into it in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-menu-400', { clock: 'playwright' });
      await w.hoverOn(page, 'main-trigger-products');
      await w.advance(page, 380);
      w.equal(await page.locator('[data-testid="main-panel-products"]').isVisible(), false, 'the Products panel 380 ms after the pointer came onto its trigger');
      await w.advance(page, 48);
      w.equal(await page.locator('[data-testid="main-panel-products"]').isVisible(), true, 'the Products panel once its delay ended');
      await w.hoverOn(page, 'main-trigger-resources');
      w.equal([await page.locator('[data-testid="main-panel-products"]').isVisible(), await page.locator('[data-testid="main-panel-resources"]').isVisible()], [false, true], 'the panels after the pointer moved onto Resources');
      await w.focus(page, 'main-trigger-resources');
      await w.key(page, 'ArrowDown');
      w.equal(await w.focusedId(page), 'main-link-resources-0', 'the focus after ArrowDown on Resources');
      await w.key(page, 'Escape');
      w.equal([await page.locator('[data-testid="main-panel-resources"]').isVisible(), await w.focusedId(page)], [false, 'main-trigger-resources'], 'the panel and the focus after Escape');
      await w.key(page, 'Enter');
      await w.key(page, 'Tab');
      w.equal([await page.locator('[data-testid="main-panel-resources"]').isVisible(), await w.focusedId(page)], [true, 'main-link-resources-0'], 'the panel and the focus after Enter and Tab on Resources');
    },
  },
  {
    name: 'NavigationMenu fragment links all have their target in the page, and its IDs are unique',
    async run(s) {
      await s.tap('page-menu');
      const found = await s.evaluate(`(() => { const root = document.getElementById('main'); const ids = [root, ...root.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...root.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice under the component, and fragment links whose target is missing');
    },
  },
];
