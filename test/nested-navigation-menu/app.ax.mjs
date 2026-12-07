const EXACT = { exact: true };
const away = (s) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 600, button: 'none' });
const holdLinks = (s) => s.evaluate(`(() => { window.__followed = []; if (window.__holding) return; window.__holding = true; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { window.__followed.push(a.getAttribute('data-exact-href') ?? a.getAttribute('href')); e.preventDefault(); } }); })()`);
const panel = (s, item) => s.visible(`main-panel-${item}`);
const sub = (s, value) => s.visible(`main-subpanel-resources-${value}`);
const usableAt = async (s, opener, ids) => {
  await s.evaluate(`document.getElementById(${JSON.stringify(opener)}).scrollIntoView({ block: 'start' })`);
  await s.wait(32);
  return s.evaluate(`${JSON.stringify(ids)}.map((id) => { const el = document.getElementById(id); if (!el) return id + ' missing'; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [id, el.contains(hit), r.x >= -0.5 && r.x + r.width <= innerWidth + 0.5 && r.y >= -0.5 && r.y + r.height <= innerHeight + 0.5].join(' '); })`);
};
const overlaysOnly = (lines) => lines.filter((line) => !/^\s*overlap\s+main-(link-resources|subtrigger-resources|subitem-resources|sublink-resources)-/.test(line));
const learn = 'main-subtrigger-resources-learn';
const community = 'main-subtrigger-resources-community';

export default [
  {
    name: 'NestedNavigationMenu opens a submenu\'s panel on a click on its trigger inside the open panel, both panels shown, and closes it on a second click',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      s.equal([await panel(s, 'resources'), await sub(s, 'learn'), await s.attribute(learn, 'aria-expanded'), await s.attribute(learn, 'aria-controls')], [true, true, 'true', 'main-subcontent-resources-learn'], 'the Resources panel, the Learn panel and the Learn trigger\'s state after clicks on Resources and on Learn');
      await s.mouseClickOn(learn);
      s.equal([await panel(s, 'resources'), await sub(s, 'learn')], [true, false], 'the panels after a second click on Learn');
    },
  },
  {
    name: 'NestedNavigationMenu opens a submenu\'s panel at its trigger\'s inline end, to the right left to right and to the left right to left',
    async run(s) {
      for (const [page, rtl] of [['page-nested-2000', false], ['page-nested-rtl', true]]) {
        await s.tap(page);
        await s.mouseClickOn('main-trigger-resources');
        await s.mouseClickOn(learn);
        const box = await s.boxOf('main-subpanel-resources-learn');
        const opener = await s.boxOf(learn);
        s.equal(rtl ? box.x + box.width <= opener.x + 1 : box.x >= opener.x + opener.width - 1, true, `whether the Learn panel lies at the inline end of its trigger${rtl ? ', right to left' : ''}`);
        await s.tap('menu-back');
      }
    },
  },
  {
    name: 'NestedNavigationMenu link in a submenu\'s panel follows its address and closes every menu',
    async run(s) {
      await s.tap('page-nested-2000');
      await holdLinks(s);
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.mouseClickOn('main-sublink-resources-learn-1');
      await s.wait(32);
      s.equal([await s.evaluate('window.__followed'), await panel(s, 'resources'), await sub(s, 'learn'), await s.lastAction()], [['#courses'], false, false, 'close: link-press'], 'the followed address, both panels and the change after a click on Courses');
      await s.mouseClickOn('main-trigger-resources');
      s.equal([await panel(s, 'resources'), await sub(s, 'learn')], [true, false], 'the panels when Resources opens again');
    },
  },
  {
    name: 'NestedNavigationMenu closes only the submenu\'s panel on Escape, returning focus to its trigger, then the outer panel on a second Escape',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.focus('main-sublink-resources-learn-0');
      await s.keyAtPage('Escape');
      s.equal([await panel(s, 'resources'), await sub(s, 'learn'), await s.focusedId()], [true, false, learn], 'the panels and the focus after Escape on Tutorials');
      await s.keyAtPage('Escape');
      s.equal([await panel(s, 'resources'), await s.focusedId(), await s.lastAction()], [false, 'main-trigger-resources', 'close: escape-key'], 'the outer panel, the focus and the change after a second Escape');
    },
  },
  {
    name: 'NestedNavigationMenu adds no second navigation landmark, and its submenu triggers are buttons that say whether their panel is expanded, with no menu roles and no findings',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      const found = (await s.elements()).filter((element) => element.via === 'self' && (element.testId?.startsWith('main') ?? false) && ['button', 'link', 'navigation', 'menu', 'menuitem'].includes(element.role)).map((element) => `${element.role} ${element.name}${element.states?.expanded ? ' [expanded]' : ''}`.trim());
      s.equal(found, ['navigation Main', 'button Products', 'button Resources [expanded]', 'link Blog', 'link Guides', 'button Learn [expanded]', 'link Tutorials', 'link Courses', 'button Community', 'link Changelog', 'link Pricing'], 'the navigation and its parts with Resources and Learn open');
      s.equal(await s.findings(), [], 'tree --ax findings with the submenu open');
    },
  },
  {
    name: 'NestedNavigationMenu opens a submenu\'s panel when the pointer rests on its trigger, switches to another submenu the pointer rests on, and closes after the pointer leaves both',
    async run(s) {
      await s.tap('page-nested');
      await s.hover('main-trigger-resources');
      await s.wait(80);
      await s.hover(learn);
      await s.wait(32);
      s.equal(await sub(s, 'learn'), false, 'the Learn panel 32 ms after the pointer came onto Learn');
      await s.wait(48);
      s.equal([await panel(s, 'resources'), await sub(s, 'learn')], [true, true], 'the panels once the 50 ms delay ended');
      await s.hover(community);
      await s.wait(16);
      s.equal([await sub(s, 'learn'), await sub(s, 'community')], [true, false], 'the submenu panels just after the pointer moved onto Community, inside the triangle toward the Learn panel');
      await s.wait(320);
      s.equal([await sub(s, 'learn'), await sub(s, 'community')], [false, true], 'the submenu panels once the pointer rested on Community for 300 ms');
      await s.hover('main-link-resources-0');
      await s.wait(200);
      s.equal([await panel(s, 'resources'), await sub(s, 'community')], [true, false], 'the panels 200 ms after the pointer moved back onto Blog');
      await away(s);
      await s.wait(200);
      s.equal(await panel(s, 'resources'), false, 'the outer panel 200 ms after the pointer left the menu');
    },
  },
  {
    name: 'NestedNavigationMenu closes a submenu\'s panel as the outer menu switches to another item',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.mouseClickOn('main-trigger-products');
      await s.wait(32);
      s.equal([await panel(s, 'products'), await panel(s, 'resources'), await sub(s, 'learn'), await s.text('menu-state')], [true, false, false, 'main|products|press|||'], 'the panels and the state after a click on Products');
      await s.mouseClickOn('main-trigger-resources');
      s.equal(await sub(s, 'learn'), false, 'the Learn panel when Resources opens again');
    },
  },
  {
    name: 'NestedNavigationMenu moves from the outer panel\'s links to its submenu triggers with ArrowDown, opens a submenu with ArrowRight into its first link, and moves in it with ArrowDown and ArrowUp',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.focus('main-trigger-resources');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), 'main-link-resources-0', 'the focus after ArrowDown on Resources');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), learn, 'the focus after two more ArrowDown');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('End');
      s.equal(await s.focusedId(), 'main-subitem-resources-changelog', 'the focus after ArrowDown and End');
      await s.keyAtPage('Home');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('ArrowRight');
      s.equal([await sub(s, 'learn'), await s.focusedId()], [true, 'main-sublink-resources-learn-0'], 'the Learn panel and the focus after ArrowRight on Learn');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), 'main-sublink-resources-learn-1', 'the focus after ArrowDown in the Learn panel');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), 'main-sublink-resources-learn-1', 'the focus after ArrowDown on the last link');
      await s.keyAtPage('ArrowUp');
      s.equal(await s.focusedId(), 'main-sublink-resources-learn-0', 'the focus after ArrowUp');
    },
  },
  {
    name: 'NestedNavigationMenu takes Tab from an open submenu trigger into its panel and past it to the next item, and Enter on a submenu link closes every menu',
    async run(s) {
      await s.tap('page-nested-2000');
      await holdLinks(s);
      await s.mouseClickOn('main-trigger-resources');
      await s.focus(learn);
      await s.keyAtFocus('Enter');
      s.equal(await sub(s, 'learn'), true, 'the Learn panel after Enter on Learn');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'main-sublink-resources-learn-0', 'the focus after Tab from Learn');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), community, 'the focus after Tab past the Learn panel');
      await s.keyAtPage('Shift+Tab');
      await s.keyAtPage('Enter');
      await s.wait(32);
      s.equal([await s.evaluate('window.__followed'), await panel(s, 'resources'), await sub(s, 'learn'), await s.focusedId()], [['#courses'], false, false, 'main-trigger-resources'], 'the followed address, the panels and the focus after Enter on Courses');
    },
  },
  {
    name: 'NestedNavigationMenu closes every panel on a press outside',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.mouseAt(5, 600);
      await s.wait(32);
      s.equal([await panel(s, 'resources'), await sub(s, 'learn'), await s.lastAction(), await s.text('menu-state')], [false, false, 'close: outside-press', '|||||'], 'the panels, the change and the state after a press outside');
      await s.mouseClickOn('main-trigger-resources');
      s.equal(await sub(s, 'learn'), false, 'the Learn panel when Resources opens again');
    },
  },
  {
    name: 'NestedNavigationMenu has no layout finding at the largest text size while closed, and its open panels, laid over the page, keep every part inside the window and reachable, the submenu\'s panel clear of its trigger, which a second click closes',
    async run(s) {
      await s.tap('page-nested-2000');
      s.equal(await s.largestText('the nested navigation menu page'), [], 'largest text size findings with the menu closed');
      await s.focus('main-trigger-resources');
      await s.keyAtFocus('Enter');
      await s.focus(learn);
      await s.keyAtFocus('Enter');
      s.equal([await panel(s, 'resources'), await sub(s, 'learn')], [true, true], 'the panels before the largest text size pass');
      const lines = await s.largestText('the nested navigation menu page with Resources and Learn open');
      s.equal(overlaysOnly(lines), [], 'largest text size findings other than the open panels\' parts laid over the page');
      const parts = ['main-content-resources', 'main-link-resources-0', 'main-link-resources-1', learn, community, 'main-subitem-resources-changelog', 'main-subcontent-resources-learn', 'main-sublink-resources-learn-0', 'main-sublink-resources-learn-1'];
      const learnIndex = parts.indexOf(learn);
      const seen = await usableAt(s, 'main-trigger-resources', parts);
      s.equal(seen.filter((_, i) => i !== parts.indexOf(community) && i !== parts.indexOf('main-subitem-resources-changelog')), parts.filter((id) => id !== community && id !== 'main-subitem-resources-changelog').map((id) => `${id} true true`), 'whether each part of the open panels is the element at its centre and inside the window, the Learn trigger included');
      s.equal(seen[learnIndex], `${learn} true true`, 'the Learn trigger, clear of its panel');
      await s.mouseClickOn(learn);
      s.equal([await panel(s, 'resources'), await sub(s, 'learn')], [true, false], 'the panels after a second click on Learn at the largest text size');
    },
  },
  {
    name: 'NestedNavigationMenu keeps a submenu\'s panel while the pointer crosses a sibling submenu trigger toward it, and closes after the pointer leaves',
    async run(s) {
      await s.tap('page-nested');
      await s.mouseClickOn('main-trigger-resources');
      await s.hover(learn);
      await s.wait(80);
      const l = await s.boxOf(learn);
      const c = await s.boxOf(community);
      const p = await s.boxOf('main-subcontent-resources-learn');
      const start = [l.x + 5, l.y + l.height - 2];
      const end = [c.x + c.width * 0.44, c.y + 2];
      const t = (end[0] - start[0]) / (p.x - start[0]);
      s.equal(end[1] < start[1] + t * (p.y + p.height + 8 - start[1]) && end[1] > start[1] + t * (p.y - 8 - start[1]), true, 'whether the path ends inside the triangle toward the Learn panel');
      const move = (x, y) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await move(...start);
      for (let i = 1; i <= 20; i += 1) await move(start[0] + ((end[0] - start[0]) * i) / 20, start[1] + ((end[1] - start[1]) * i) / 20);
      s.equal(await s.evaluate(`document.elementFromPoint(${end[0]}, ${end[1]}).closest('button')?.id`), community, 'the trigger under the pointer at the end of the path');
      await s.wait(16);
      s.equal([await sub(s, 'learn'), await sub(s, 'community')], [true, false], 'the submenu panels while the pointer crosses Community');
      await away(s);
      await s.wait(360);
      s.equal([await sub(s, 'learn'), await sub(s, 'community')], [false, false], 'the submenu panels after the pointer left');
    },
  },
  {
    name: 'NestedNavigationMenu passes a disabled submenu trigger by with ArrowDown and ArrowUp',
    async run(s) {
      await s.tap('page-nested-disabled');
      await s.mouseClickOn('main-trigger-resources');
      await s.focus('main-link-resources-1');
      await s.keyAtPage('ArrowDown');
      s.equal(await s.focusedId(), community, 'the focus after ArrowDown from Guides, past the disabled Learn');
      await s.keyAtPage('ArrowUp');
      s.equal(await s.focusedId(), 'main-link-resources-1', 'the focus after ArrowUp from Community');
    },
  },
  {
    name: 'NestedNavigationMenu closes a submenu\'s panel the pointer opened once focus and the pointer have both left it',
    async run(s) {
      await s.tap('page-nested');
      await s.mouseClickOn('main-trigger-resources');
      await s.hover(learn);
      await s.wait(90);
      await s.focus('main-sublink-resources-learn-0');
      await s.hover('main-link-resources-0');
      await s.wait(96);
      s.equal(await sub(s, 'learn'), true, 'the Learn panel while focus holds Tutorials');
      await s.focus('main-link-resources-0');
      await s.wait(100);
      s.equal([await sub(s, 'learn'), await s.focusedId()], [false, 'main-link-resources-0'], 'the Learn panel and the focus once focus moved to Blog too');
    },
  },
  {
    name: 'NestedNavigationMenu opens another submenu at once within 300 ms of the last one closing',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.keyAtPage('Escape');
      await s.hover(community);
      await s.wait(32);
      s.equal(await sub(s, 'community'), true, 'the Community panel 32 ms after the pointer came onto it, right after Escape closed Learn');
      await s.keyAtPage('Escape');
      await away(s);
      await s.wait(500);
      await s.hover(learn);
      await s.wait(100);
      s.equal(await sub(s, 'learn'), false, 'the Learn panel 100 ms after the pointer came onto it, 500 ms after the last close, with a delay of 2000 ms');
    },
  },
  {
    name: 'NestedNavigationMenu gives distinct IDs to an item and submenu whose values join the same way with a hyphen',
    async run(s) {
      await s.tap('page-nested-pairs');
      const repeated = await s.evaluate(`[...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, i, all) => all.indexOf(id) < i)`);
      s.equal(repeated, [], 'IDs used twice');
      await s.mouseClickOn('main-trigger-resources');
      await s.focus('main-subtrigger-resources-community%2Dlearn');
      await s.keyAtFocus('Enter');
      s.equal([await s.visible('main-subpanel-resources-community%2Dlearn'), await s.text('main-sublink-resources-community%2Dlearn-0')], [true, 'Forum'], 'the Community learn panel and its link after Enter on its trigger');
    },
  },
  {
    name: 'NestedNavigationMenu hands its caller a state only when it changes, over clicks, a pointer entering a submenu panel and leaving',
    async run(s) {
      await s.tap('page-nested-2000');
      await s.mouseClickOn('main-trigger-resources');
      await s.mouseClickOn(learn);
      await s.hover('main-sublink-resources-learn-0');
      await s.wait(32);
      await s.hover('menu-after');
      await s.wait(64);
      s.equal(await s.text('menu-noops'), '0/0', 'unchanged outer and submenu states handed to the caller');
    },
  },
  {
    name: 'NestedNavigationMenu opens a submenu on a second ArrowRight after its caller refused the first, and moves focus into it',
    async run(s) {
      await s.tap('page-nested-refuse-once');
      await s.mouseClickOn('main-trigger-resources');
      await s.focus(learn);
      await s.keyAtPage('ArrowRight');
      s.equal([await sub(s, 'learn'), await s.focusedId()], [false, learn], 'the Learn panel and the focus after a refused ArrowRight');
      await s.wait(120);
      await s.keyAtPage('ArrowRight');
      s.equal([await sub(s, 'learn'), await s.focusedId()], [true, 'main-sublink-resources-learn-0'], 'the Learn panel and the focus after a second ArrowRight');
    },
  },
  {
    name: 'NestedNavigationMenu followed submenu link arrives at its target in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-nested-2000', { clock: 'playwright' });
      await w.click(page, 'main-trigger-resources');
      await w.advance(page, 32);
      await w.click(page, 'main-subtrigger-resources-learn');
      await w.advance(page, 32);
      await w.click(page, 'main-sublink-resources-learn-1');
      await w.advance(page, 64);
      w.equal([await page.evaluate(() => location.hash), await page.evaluate(() => !!document.getElementById('courses'))], ['#courses', true], 'the location and the element with its fragment as ID after a click on Courses');
    },
  },
  {
    name: 'NestedNavigationMenu opens a submenu on hover and closes inner then outer on Escape in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-nested', { clock: 'playwright' });
      const shownIn = (testId) => page.locator(`[data-testid="${testId}"]`).isVisible();
      await w.hoverOn(page, 'main-trigger-resources');
      await w.advance(page, 80);
      await w.hoverOn(page, 'main-subtrigger-resources-learn');
      await w.advance(page, 80);
      w.equal([await shownIn('main-panel-resources'), await shownIn('main-subpanel-resources-learn')], [true, true], 'the panels after the pointer rested on Resources and on Learn');
      await w.key(page, 'Escape');
      w.equal([await shownIn('main-panel-resources'), await shownIn('main-subpanel-resources-learn')], [true, false], 'the panels after Escape');
      await w.key(page, 'Escape');
      w.equal(await shownIn('main-panel-resources'), false, 'the outer panel after a second Escape');
    },
  },
  {
    name: 'NestedNavigationMenu fragment links all have their target in the page, and its IDs are unique',
    async run(s) {
      await s.tap('page-nested-2000');
      const found = await s.evaluate(`(() => { const root = document.getElementById('main'); const ids = [root, ...root.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...root.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice under the component, and fragment links whose target is missing');
    },
  },
];
