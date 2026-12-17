import { readFileSync } from 'node:fs';

const CARDS = JSON.parse(readFileSync(new URL('./hover-card-corpus.json', import.meta.url), 'utf8'));
const cardLines = (c) => ['reset', ...c.steps.map(([at, kind, id]) => [at, kind, id || '-', id ? c.delay[id] : 0, id ? c.closeDelay[id] : 0].join(' '))];
const cardMismatches = (answers) => CARDS.cases.flatMap((c, n) => c.steps.map(([at, kind, id, expected], i) => [n, i, at, kind, id, expected, answers[n][i]]).filter(([, , , , , expected, answer]) => answer !== expected).slice(0, 1).map(([n, i, at, kind, id, expected, answer]) => `case ${n} step ${i} (${at} ms ${kind} ${id}) gave ${answer}, expected ${expected}`));
const away = (s) => s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, button: 'none' });
const holdLinks = (s) => s.evaluate(`(() => { window.__followed = []; if (window.__holding) return; window.__holding = true; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { window.__followed.push(a.getAttribute('data-exact-href') ?? a.getAttribute('href')); e.preventDefault(); } }, true); })()`);
const followed = (s) => s.evaluate('window.__followed');
const state = (s) => s.text('hover-card-state');
const shown = async (s, id = 'ada') => [await s.visible(`${id}-card`), await s.exposed(`${id}-bio`)];

export default [
  {
    name: 'HoverCard opens when the pointer rests on its link for its delay, and not before',
    async run(s) {
      await s.tap('page-hover-card-500');
      await s.hover('ada-trigger');
      await s.wait(480);
      s.equal(await shown(s), [false, false], 'the card 480 ms after the pointer came onto @ada');
      await s.wait(48);
      s.equal(await shown(s), [true, true], 'the card once its 500 ms delay ended');
      s.equal(await state(s), 'ada|hover||', 'the shared state once the card opened');
    },
  },
  {
    name: 'HoverCard closes its close delay after the pointer leaves the link and the card, and the pointer moving into the card keeps it open',
    async run(s) {
      await s.tap('page-hover-card-close-400');
      await s.hover('ada-trigger');
      await s.wait(150);
      s.equal(await shown(s), [true, true], 'the card after the pointer rested on @ada');
      await s.hover('ada-profile');
      await s.wait(600);
      s.equal(await shown(s), [true, true], 'the card 600 ms after the pointer moved onto View profile inside it');
      await away(s);
      await s.wait(370);
      s.equal(await shown(s), [true, true], 'the card 370 ms after the pointer left');
      await s.wait(48);
      s.equal(await shown(s), [false, false], 'the card once its 400 ms close delay ended');
      await s.hover('ada-trigger');
      await s.wait(150);
      await away(s);
      await s.wait(200);
      await s.hover('ada-trigger');
      await s.wait(500);
      s.equal(await shown(s), [true, true], 'the card after the pointer came back within its close delay and rested');
    },
  },
  {
    name: 'HoverCard opening on hover leaves focus where it was',
    async run(s) {
      await s.tap('page-hover-card');
      await s.focus('before');
      await s.hover('ada-trigger');
      await s.wait(150);
      s.equal([await shown(s), await s.focusedId()], [[true, true], 'before'], 'the card and the focus after the pointer rested on @ada');
      await s.keyAtPage('Escape');
      s.equal([await shown(s), await s.focusedId()], [[false, false], 'before'], 'Escape closes the card the pointer opened and leaves focus where it was');
    },
  },
  {
    name: 'HoverCard link follows its address on a click and on Enter, and a click that focuses it opens nothing from the focus',
    async run(s) {
      await s.tap('page-hover-card-2000');
      await holdLinks(s);
      await s.mouseClickOn('ada-trigger');
      await s.wait(300);
      s.equal([await followed(s), await s.focusedId(), await shown(s)], [['#ada'], 'ada-trigger', [false, false]], 'the followed address, the focus and the card 300 ms after a click on @ada');
      await s.tap('hover-card-back');
      await s.tap('page-hover-card');
      await holdLinks(s);
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Enter');
      s.equal(await followed(s), ['#ada'], 'the address Enter on @ada followed');
    },
  },
  {
    name: 'HoverCard opens its delay after keyboard focus reaches its link and keeps focus on the link, and focus leaving before the delay opens nothing',
    async run(s) {
      await s.tap('page-hover-card-500');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(480);
      s.equal([await s.focusedId(), await shown(s)], ['ada-trigger', [false, false]], 'the focus and the card 480 ms after Tab reached @ada');
      await s.wait(48);
      s.equal([await s.focusedId(), await shown(s), await state(s)], ['ada-trigger', [true, true], 'ada|focus||'], 'the focus, the card and the state once the delay ended');
      await s.keyAtPage('Escape');
      await s.tap('hover-card-back');
      await s.tap('page-hover-card');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      await s.wait(300);
      s.equal([await s.focusedId(), await shown(s), await state(s)], ['after', [false, false], '|||'], 'the focus, the card and the state 300 ms after Tab passed @ada for After');
    },
  },
  {
    name: 'HoverCard closes on Escape with focus left on its link, from keyboard focus and from the pointer',
    async run(s) {
      await s.tap('page-hover-card');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(150);
      s.equal(await shown(s), [true, true], 'the card keyboard focus opened');
      await s.keyAtPage('Escape');
      s.equal([await shown(s), await s.focusedId()], [[false, false], 'ada-trigger'], 'the card and the focus after Escape');
      await s.blur();
      await s.hover('ada-trigger');
      await s.wait(150);
      s.equal(await shown(s), [true, true], 'the card the pointer opened');
      await s.keyAtPage('Escape');
      s.equal(await shown(s), [false, false], 'the card the pointer opened, after Escape');
    },
  },
  {
    name: 'HoverCard follows its link in the Tab order: Tab enters the open card, Shift+Tab returns to the link, Tab past the card moves on to After and closes it, and Escape inside returns focus to the link',
    async run(s) {
      await s.tap('page-hover-card');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(150);
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await shown(s)], ['ada-profile', [true, true]], 'the focus and the card after Tab from the open card\'s link');
      await s.keyAtPage('Shift+Tab');
      s.equal([await s.focusedId(), await shown(s)], ['ada-trigger', [true, true]], 'the focus and the card after Shift+Tab from View profile');
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await shown(s)], ['after', [false, false]], 'the focus and the card after Tab past View profile');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(150);
      await s.keyAtPage('Tab');
      await s.keyAtPage('Escape');
      s.equal([await s.focusedId(), await shown(s)], ['ada-trigger', [false, false]], 'the focus and the card after Escape on View profile');
    },
  },
  {
    name: 'HoverCard stays open while focus is inside it, even when the pointer leaves',
    async run(s) {
      await s.tap('page-hover-card');
      await s.hover('ada-trigger');
      await s.wait(150);
      await s.hover('ada-profile');
      await s.focus('ada-profile');
      await away(s);
      await s.wait(400);
      s.equal([await shown(s), await s.focusedId()], [[true, true], 'ada-profile'], 'the card and the focus 400 ms after the pointer left with focus on View profile');
      await s.focus('after');
      s.equal(await shown(s), [false, false], 'the card once focus moved to After');
    },
  },
  {
    name: 'HoverCard closes on a press outside and stays open on a press on its text',
    async run(s) {
      await s.tap('page-hover-card');
      await s.hover('ada-trigger');
      await s.wait(150);
      await s.mouseClickOn('ada-bio');
      s.equal(await shown(s), [true, true], 'the card after a press on its text');
      await s.mouseClickOn('before');
      s.equal(await shown(s), [false, false], 'the card after a press on Before');
    },
  },
  {
    name: 'HoverCard opens below its link, and to its right on request',
    async run(s) {
      await s.tap('page-hover-card');
      await s.hover('ada-trigger');
      await s.wait(150);
      const link = await s.boxOf('ada-trigger');
      const below = await s.boxOf('ada-card');
      s.equal([below.y >= link.y + link.height - 1, below.y - (link.y + link.height)], [true, 4], 'the card\'s top against the link\'s bottom');
      await s.keyAtPage('Escape');
      await s.tap('hover-card-back');
      await s.tap('page-hover-card-right');
      await s.hover('ada-trigger');
      await s.wait(150);
      const right = await s.boxOf('ada-card');
      const anchor = await s.boxOf('ada-trigger');
      s.equal(right.x >= anchor.x + anchor.width - 1, true, `the card's left (${right.x}) at or past the link's right (${anchor.x + anchor.width})`);
    },
  },
  {
    name: 'HoverCard in a right-to-left layout lines its card up with the link\'s right edge when aligned to the end',
    async run(s) {
      await s.tap('page-hover-card-rtl');
      await s.hover('ada-trigger');
      await s.wait(150);
      const link = await s.boxOf('ada-trigger');
      const card = await s.boxOf('ada-card');
      s.equal(Math.abs(card.x + card.width - (link.x + link.width)) <= 1, true, `the card's right (${card.x + card.width}) against the link's right (${link.x + link.width})`);
    },
  },
  {
    name: 'HoverCard on a touch screen follows its link on a tap without opening the card',
    async run(s) {
      await s.tap('page-hover-card-0');
      await holdLinks(s);
      await s.touchTap('ada-trigger');
      await s.wait(200);
      s.equal([await followed(s), await shown(s)], [['#ada'], [false, false]], 'the followed address and the card 200 ms after a tap on @ada');
    },
  },
  {
    name: 'HoverCard that is disabled opens on neither hover nor focus, and its link still works',
    async run(s) {
      await s.tap('page-hover-card-off');
      await holdLinks(s);
      await s.hover('ada-trigger');
      await s.wait(300);
      s.equal(await shown(s), [false, false], 'the disabled card after the pointer rested on @ada');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(300);
      s.equal([await s.focusedId(), await shown(s)], ['ada-trigger', [false, false]], 'the focus and the disabled card after Tab');
      await s.keyAtPage('Enter');
      s.equal(await followed(s), ['#ada'], 'the address Enter on the disabled card\'s link followed');
    },
  },
  {
    name: 'HoverCard link stays a plain link without popup state, its card is out of sight and of the accessibility tree while closed, and the open card exposes its text and link',
    async run(s) {
      await s.tap('page-hover-card');
      const link = await s.ax('ada-trigger');
      s.equal([link.role, link.name], ['link', '@ada'], 'the trigger\'s role and name');
      s.equal([await s.evaluate(`(() => { const a = document.querySelector('[data-testid="ada-trigger"]'); return a.getAttribute('data-exact-href') ?? a.getAttribute('href'); })()`), await s.attribute('ada-trigger', 'aria-haspopup'), await s.attribute('ada-trigger', 'aria-expanded')], ['#ada', null, null], 'the trigger\'s address and popup attributes');
      s.equal([await shown(s), await s.exposed('ada-profile')], [[false, false], false], 'the closed card');
      s.equal(await s.findings(), [], 'findings while the card is closed');
      await s.hover('ada-trigger');
      await s.wait(150);
      const names = (await s.elements()).filter((e) => ['ada-name', 'ada-bio', 'ada-profile'].includes(e.testId) && e.via === 'self').map((e) => [e.role, e.name]);
      s.equal(names, [['paragraph', ''], ['paragraph', ''], ['link', 'View profile']], 'the open card\'s paragraphs and link');
      s.equal([await s.text('ada-name'), await s.text('ada-bio')], ['Ada Lovelace', 'Wrote the first program for the Analytical Engine.'], 'the open card\'s text');
      s.equal(await s.findings(), [], 'findings while the card is open');
    },
  },
  {
    name: 'HoverCard cards in a list under a for open one at a time, and a tooltip inside a card opens without closing it',
    async run(s) {
      await s.tap('page-hover-card-list');
      await s.hover('grace-trigger');
      await s.wait(150);
      s.equal([await shown(s, 'grace'), await shown(s, 'alan')], [[true, true], [false, false]], 'Grace\'s and Alan\'s cards after the pointer rested on @grace');
      await s.hover('grace-follow');
      await s.wait(150);
      s.equal([await shown(s, 'grace'), await s.visible('grace-follow-tip')], [[true, true], true], 'Grace\'s card and its Follow tooltip after the pointer rested on Follow');
      await away(s);
      await s.wait(200);
      await s.hover('alan-trigger');
      await s.wait(150);
      s.equal([await shown(s, 'grace'), await shown(s, 'alan'), await s.visible('grace-follow-tip')], [[false, false], [true, true], false], 'the cards and the tooltip after the pointer moved on to @alan');
      await s.keyAtPage('Escape');
      s.equal(await shown(s, 'alan'), [false, false], 'Alan\'s card after Escape');
    },
  },
  {
    name: 'HoverCard open state follows upstream\'s hover card over every pointer sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-hover-card-replay');
      const answers = [];
      for (const c of CARDS.cases) {
        answers.push(await evaluate(`((el, out, lines) => lines.map((line) => { el.value = line; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); return out.textContent; }).slice(1))(document.querySelector('[data-testid="hover-card-replay"]'), document.querySelector('[data-testid="hover-card-replay-result"]'), ${JSON.stringify(cardLines(c))})`));
      }
      equal(cardMismatches(answers), [], `cases whose open card differs from upstream's, first step each, of ${CARDS.cases.length}`);
    },
  },
  {
    name: 'HoverCard page has no layout finding at the largest text size, with its card open, other than the card lying over the page',
    async run(s) {
      await s.tap('page-hover-card');
      await s.hover('ada-trigger');
      await s.wait(150);
      const lines = await s.largestText('the hover card page with its card open');
      s.equal(lines.filter((line) => !/ada-(card|content|name|bio|profile)/.test(line)), [], 'largest text size findings on the hover card page, other than the open card over the page');
    },
  },
  {
    name: 'WebKit: hover card opens after its delay on hover, closes after its close delay once the pointer leaves, and opens on keyboard focus',
    engine: 'webkit',
    async run({ pageAt, hoverOn, moveAway, advance, focus, key, focusedId, equal }) {
      const page = await pageAt('page-hover-card', { clock: 'playwright' });
      const card = () => page.locator('[data-testid="ada-card"]').isVisible();
      await hoverOn(page, 'ada-trigger');
      equal(await card(), false, 'the card just after the pointer came onto @ada');
      await advance(page, 150);
      equal(await card(), true, 'the card once its delay ended');
      await moveAway(page);
      await advance(page, 150);
      equal(await card(), false, 'the card once its close delay ended');
      await focus(page, 'before');
      await key(page, 'Tab');
      await advance(page, 150);
      equal([await focusedId(page), await card()], ['ada-trigger', true], 'the focus and the card after Tab reached @ada');
      await key(page, 'Escape');
      equal([await focusedId(page), await card()], ['ada-trigger', false], 'the focus and the card after Escape');
    },
  },
  {
    name: 'HoverCard opens above its link on request',
    async run(s) {
      await s.tap('page-hover-card-top');
      await s.hover('ada-trigger');
      await s.wait(150);
      const link = await s.boxOf('ada-trigger');
      const card = await s.boxOf('ada-card');
      s.equal([await shown(s), card.y + card.height <= link.y + 1], [[true, true], true], `the card's bottom (${card.y + card.height}) at or above the link's top (${link.y})`);
    },
  },
  {
    name: 'HoverCard ignores the pointer over its link for a second after a tap on it, and opens on hover after that',
    async run(s) {
      await s.tap('page-hover-card-0');
      await holdLinks(s);
      await s.touchTap('ada-trigger');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await away(s);
      await s.hover('ada-trigger');
      await s.wait(50);
      s.equal(await shown(s), [false, false], 'the card 50 ms after the pointer came onto @ada just after a tap on it');
      await away(s);
      await s.wait(1100);
      await s.hover('ada-trigger');
      await s.wait(50);
      s.equal(await shown(s), [true, true], 'the card once the pointer came onto @ada more than a second after the tap');
    },
  },

  {
    name: 'HoverCard keyboard focus still opens the card after its delay when the pointer passes over the link and leaves meanwhile',
    async run(s) {
      await s.tap('page-hover-card-500');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(100);
      await s.hover('ada-trigger');
      await s.wait(100);
      await away(s);
      await s.wait(330);
      s.equal([await s.focusedId(), await shown(s), await state(s)], ['ada-trigger', [true, true], 'ada|focus||'], 'the focus, the card and the state 530 ms after Tab reached @ada');
    },
  },
  {
    name: 'HoverCard opened by the pointer stays open when keyboard focus reaches its link during its close delay',
    async run(s) {
      await s.tap('page-hover-card-close-400');
      await s.hover('ada-trigger');
      await s.wait(150);
      await away(s);
      await s.wait(50);
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(600);
      s.equal([await s.focusedId(), await shown(s), await state(s)], ['ada-trigger', [true, true], 'ada|focus||'], 'the focus, the card and the state 600 ms after focus reached @ada in the close delay');
    },
  },
  {
    name: 'HoverCard stays closed after Escape returns focus from inside it to its link, past its delay',
    async run(s) {
      await s.tap('page-hover-card');
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(150);
      await s.keyAtPage('Tab');
      await s.keyAtPage('Escape');
      await s.wait(400);
      s.equal([await s.focusedId(), await shown(s), await state(s)], ['ada-trigger', [false, false], '|||'], 'the focus, the card and the state 400 ms after Escape on View profile');
    },
  },
  {
    name: 'HoverCard opens only over its link in a column that stretches it, and a press beside the link closes it',
    async run(s) {
      await s.tap('page-hover-card-stretch');
      const link = await s.boxOf('ada-trigger');
      const y = link.y + link.height / 2;
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y, button: 'none' });
      await s.wait(300);
      s.equal(await shown(s), [false, false], 'the card 300 ms after the pointer came to rest beside the link');
      await s.hover('ada-trigger');
      await s.wait(150);
      s.equal(await shown(s), [true, true], 'the card after the pointer rested on the link');
      await s.mouseClickAt(400, y);
      s.equal(await shown(s), [false, false], 'the card after a press beside the link');
    },
  },
  {
    name: 'HoverCard keeps its card open on a press or a tap on its text, opened by the pointer or by keyboard focus, and a tap on a link inside it follows that link',
    async run(s) {
      await s.tap('page-hover-card');
      await holdLinks(s);
      await s.focus('before');
      await s.keyAtPage('Tab');
      await s.wait(150);
      await s.mouseClickOn('ada-bio');
      await s.wait(300);
      s.equal(await shown(s), [true, true], 'the card keyboard focus opened, 300 ms after a press on its text');
      await s.touchTap('ada-bio');
      await s.wait(300);
      s.equal(await shown(s), [true, true], 'the card 300 ms after a tap on its text');
      await s.touchTap('ada-profile');
      s.equal(await followed(s), ['#profile'], 'the address a tap on View profile followed');
    },
  },
  {
    name: 'HoverCard keyboard focus on one link still opens its card when the pointer passes over another\'s, and a press on blank space before the delay cancels it',
    async run(s) {
      await s.tap('page-hover-card-list');
      await s.focus('list-before');
      await s.keyAtPage('Tab');
      await s.wait(30);
      await s.hover('alan-trigger');
      await s.wait(30);
      await away(s);
      await s.wait(100);
      s.equal([await s.focusedId(), await shown(s, 'grace'), await shown(s, 'alan')], ['grace-trigger', [true, true], [false, false]], 'the focus and the cards after the pointer passed over @alan while focus rested on @grace');
      await s.keyAtPage('Escape');
      await s.focus('list-before');
      await s.keyAtPage('Tab');
      await s.wait(30);
      await s.mouseClickAt(400, 700);
      await s.wait(200);
      s.equal([await s.evaluate('document.activeElement === document.body'), await shown(s, 'grace')], [true, [false, false]], 'the focus and Grace\'s card after a press on blank space before the delay');
    },
  },
  {
    name: 'HoverCard plays entrance and exit animations when opening and closing, and settles cleanly after its exit completes',
    async run(s) {
      await s.tap('page-hover-card');
      await s.hover('ada-trigger');
      await s.wait(150);
      const opened = await s.evaluate(`(() => { const el = document.querySelector('[data-testid="ada-content"]'); return { open: el.matches(':popover-open'), anim: getComputedStyle(el).animationName }; })()`);
      s.equal([opened.open, opened.anim !== 'none'], [true, true], 'hover card opens with an entrance animation');
      await s.keyAtPage('Escape');
      await s.wait(140);
      s.equal(await shown(s), [false, false], 'hover card settles closed after its exit animation');
    },
  },
];
