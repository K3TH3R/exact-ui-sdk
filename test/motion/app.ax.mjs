const q = (id) => `document.querySelector('[data-testid="${id}"]')`;
const notes = (evaluate) => evaluate(`[...document.querySelectorAll('[role="status"][data-testid^="note-"]')].map((el) => [el.dataset.testid, el.getAnimations().map((a) => a.animationName).join('/'), el.inert])`);
const panel = (evaluate, key) => evaluate(`(() => { const el = ${q(`faq-${key}-panel`)}; return el ? [Math.round(el.getBoundingClientRect().height), el.getAnimations().map((a) => a.transitionProperty).join('/'), el.inert] : null; })()`);
const recording = `(() => { if (window.motionLog) return; window.motionLog = []; for (const type of ['transitionrun', 'animationstart']) document.addEventListener(type, (e) => window.motionLog.push([e.target.dataset?.testid ?? e.target.closest?.('[data-testid]')?.dataset.testid ?? '', type === 'transitionrun' ? e.propertyName : e.animationName]), true); })()`;
const motions = async (evaluate) => { const log = await evaluate('window.motionLog.splice(0)'); return log; };
const content = (evaluate, key) => evaluate(`Math.round(${q(`faq-${key}-panel`)}.firstElementChild.getBoundingClientRect().height)`);

export default [
  {
    name: 'Presence recipe: Save adds a message that plays its entrance, and Dismiss keeps it in the page, inert, while it fades out, then removes it with focus on Save',
    async run({ tap, focus, evaluate, wait, equal }) {
      await evaluate(recording);
      await tap('page-presence');
      await tap('save');
      await wait(300);
      equal(await motions(evaluate), [['note-1', 'noteIn']], 'the new message played noteIn as it mounted');
      await tap('save');
      await wait(300);
      await focus('note-1-dismiss');
      equal(await evaluate(`(${q('note-1-dismiss')}.click(), [...document.querySelectorAll('[role="status"]')].map((el) => [el.dataset.testid, el.inert]))`), [['note-1', true], ['note-2', false]], 'the dismissed message stays, inert, while it fades');
      await wait(300);
      equal([await notes(evaluate), await evaluate('document.activeElement?.dataset?.testid ?? null'), await motions(evaluate)], [[['note-2', '', false]], 'save', [['note-2', 'noteIn'], ['note-1', 'opacity']]], 'once its fade ends it has left the page, focus is on Save, and only the entrance and the fade ran');
    },
  },
  {
    name: 'Presence recipe: with reduced motion a message comes and goes at once, and bringing back one that is there adds nothing',
    async run({ tap, prefer, evaluate, wait, equal }) {
      await prefer({ 'prefers-reduced-motion': 'reduce' });
      await evaluate(recording);
      await tap('page-presence');
      await tap('save');
      await tap('restore');
      equal(await notes(evaluate), [['note-1', '', false]], 'the new message is there once, after bringing back a message that is there');
      equal(await evaluate(`(${q('note-1-dismiss')}.click(), document.querySelectorAll('[role="status"]').length)`), 0, 'the dismissed message left in the same commit');
      await wait(50);
      equal(await motions(evaluate), [], 'neither an entrance nor a fade ran');
    },
  },
  {
    name: 'Presence recipe: a message brought back during its fade is the same element taken back, not a new copy, and bringing back one that is there adds nothing',
    async run({ tap, evaluate, wait, equal }) {
      await evaluate(recording);
      await tap('page-presence');
      await tap('save');
      await wait(300);
      await tap('restore');
      await wait(50);
      equal(await notes(evaluate), [['note-1', '', false]], 'bringing back a message that is there leaves one row');
      await evaluate(`(${q('note-1')}.dataset.kept = 'yes', window.motionLog.splice(0), ${q('note-1-dismiss')}.click(), getComputedStyle(${q('note-1')}).opacity)`);
      equal(await evaluate(`(${q('restore')}.click(), [...document.querySelectorAll('[role="status"]')].map((el) => [el.dataset.testid, el.dataset.kept ?? '', el.inert]))`), [['note-1', 'yes', false]], 'brought back during its fade, the leaving row itself is taken back, no longer inert');
      await wait(300);
      equal([await evaluate(`[...document.querySelectorAll('[role="status"]')].map((el) => [el.dataset.kept ?? '', getComputedStyle(el).opacity])`), await motions(evaluate)], [[['yes', '1']], [['note-1', 'opacity']]], 'it stays, fully shown, after its fade began, with no second entrance');
      await tap('note-1-dismiss');
      await wait(300);
      equal(await notes(evaluate), [], 'a later dismissal removes it');
    },
  },
  {
    name: 'WebKit: Presence recipe a message brought back during its fade eases back from where its fade had reached on the same element',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-presence', { clock: 'real' });
      const seen = await page.evaluate(async () => {
        const q = (id) => document.querySelector(`[data-testid="${id}"]`);
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        q('save').click();
        await sleep(300);
        const row = q('note-1');
        const alpha = () => Number(getComputedStyle(row).opacity);
        q('note-1-dismiss').click();
        await sleep(75);
        const fading = [alpha(), row.inert];
        q('restore').click();
        const back = alpha();
        await sleep(35);
        const rising = alpha();
        await sleep(270);
        const kept = [row === q('note-1'), document.querySelectorAll('[role="status"]').length, alpha(), row.inert];
        q('note-1-dismiss').click();
        await sleep(310);
        return { fading, back, rising, kept, gone: !q('note-1') };
      });
      equal([seen.fading[0] > 0 && seen.fading[0] < 1, seen.fading[1], Math.abs(seen.back - seen.fading[0]) < 0.15, seen.rising > seen.back, seen.kept, seen.gone], [true, true, true, true, [true, 1, 1, false], true], `the row faded to ${seen.fading[0]}, eased back from ${seen.back} to ${seen.rising} as the same element, ended shown and alone, and a later dismissal removed it`);
    },
  },
  {
    name: 'Panel recipe: a question opens by its height from 0 to its content and closes back to 0, staying in the page, and its trigger says whether it is open',
    async run({ tap, evaluate, wait, attribute, text, equal }) {
      await evaluate(recording);
      await tap('page-faq');
      await wait(50);
      equal([await panel(evaluate, 'returns'), await panel(evaluate, 'shipping'), await motions(evaluate)], [[await content(evaluate, 'returns'), '', false], [0, '', true], []], 'the panel open at mount shows its content with no transition, and a closed one is 0 high and inert');
      await tap('faq-shipping-trigger');
      equal(await motions(evaluate), [['faq-shipping-panel', 'height']], 'a press ran one height transition');
      equal(await attribute('faq-shipping-trigger', 'aria-expanded'), 'true', 'the trigger says it is open');
      await wait(300);
      equal([await panel(evaluate, 'shipping'), await text('faq-settled')], [[await content(evaluate, 'shipping'), '', false], 'shipping opened'], 'it ends at its content\'s height and reports that it opened, once');
      equal(await evaluate(`(${q('faq-shipping-trigger')}.click(), ${q('faq-shipping-panel')}.inert)`), true, 'closing, it is inert at once');
      await wait(300);
      equal(await motions(evaluate), [['faq-shipping-panel', 'height']], 'the close ran one height transition');
      equal([await panel(evaluate, 'shipping'), await text('faq-settled')], [[0, '', true], 'shipping opened; shipping closed'], 'it ends at 0, still in the page, and reports each settle once');
    },
  },
  {
    name: 'Panel recipe: a closed panel is out of the Tab order, the accessibility tree and find in page, and an open one is in all three',
    async run({ tap, key, focus, evaluate, exposed, wait, equal }) {
      await tap('page-faq');
      await focus('faq-shipping-trigger');
      await key('faq-shipping-trigger', 'Tab');
      equal([await evaluate('document.activeElement?.dataset?.testid'), await exposed('faq-shipping-panel'), await evaluate(`(getSelection().removeAllRanges(), window.find('Five business days'))`)], ['faq-offline-trigger', false, false], 'closed: Tab skips Got it, and neither the tree nor find in page sees the answer');
      await tap('faq-shipping-trigger');
      await wait(300);
      await focus('faq-shipping-trigger');
      await key('faq-shipping-trigger', 'Tab');
      equal([await evaluate('document.activeElement?.dataset?.testid'), await exposed('faq-shipping-panel'), await evaluate(`(getSelection().removeAllRanges(), window.find('Five business days'))`)], ['faq-shipping-done', true, true], 'open: Tab reaches Got it, and the tree and find in page see the answer');
    },
  },
  {
    name: 'Panel recipe: Open all opens the closed panels at once with no transition and the caller reports each in the same commit, once, a refused Close all reports nothing, and Got it inside a panel closes it with focus on its trigger',
    async run({ tap, evaluate, wait, text, equal }) {
      await evaluate(recording);
      await tap('page-faq');
      const read = (id) => evaluate(`(${q(id)}.click(), [${q('faq-expanded')}.textContent, ${q('faq-settled')}.textContent])`);
      equal(await read('faq-open-all'), ['returns,shipping,offline', 'shipping opened; offline opened'], 'the action that accepted Open all reported both panels it opened');
      await wait(300);
      equal([await text('faq-settled'), await panel(evaluate, 'offline'), await motions(evaluate)], ['shipping opened; offline opened', [await content(evaluate, 'offline'), '', false], []], 'they opened with no transition, and nothing reported them again');
      await tap('faq-refuse');
      equal(await read('faq-close-all'), ['returns,shipping,offline', 'shipping opened; offline opened'], 'a refused Close all reported nothing');
      await wait(300);
      await tap('faq-refuse');
      await tap('faq-offline-done');
      await wait(300);
      equal([await text('faq-expanded'), await evaluate('document.activeElement?.dataset?.testid'), await panel(evaluate, 'offline')], ['returns,shipping', 'faq-offline-trigger', [0, '', true]], 'Got it closed its panel and put focus on its trigger');
    },
  },
  {
    name: 'Panel recipe: a caller that refuses a change keeps the panel as it was and hears no settle, and with reduced motion panels open and close at once',
    async run({ tap, prefer, evaluate, wait, text, equal }) {
      await tap('page-faq');
      await tap('faq-refuse');
      await tap('faq-shipping-trigger');
      await wait(300);
      equal([await text('faq-asked'), await text('faq-expanded'), await panel(evaluate, 'shipping'), await text('faq-settled')], ['1', 'returns', [0, '', true], ''], 'asked once, refused, closed, and no settle');
      await tap('faq-refuse');
      await prefer({ 'prefers-reduced-motion': 'reduce' });
      await evaluate(recording);
      equal(await evaluate(`(${q('faq-shipping-trigger')}.click(), ${q('faq-settled')}.textContent)`), 'shipping opened', 'with reduced motion the action that accepted the open reported it');
      await wait(300);
      equal([await panel(evaluate, 'shipping'), await text('faq-settled'), await motions(evaluate)], [[await content(evaluate, 'shipping'), '', false], 'shipping opened', []], 'it opened at once, with no transition, and was reported once');
      await tap('faq-outside');
      await wait(300);
      equal([await panel(evaluate, 'shipping'), await text('faq-settled'), await motions(evaluate)], [[0, '', true], 'shipping opened; shipping closed', []], 'a close the caller made itself, with reduced motion, came at once and was reported once');
    },
  },
  {
    name: 'Motion presence page has no findings, and no layout finding at the largest text size',
    async run({ tap, wait, findings, largestText, equal }) {
      await tap('page-presence');
      await tap('save');
      await wait(300);
      equal(await findings(), [], 'findings on the presence page');
      equal(await largestText('the presence page'), [], 'largest text size findings on the presence page');
    },
  },
  {
    name: 'Motion FAQ page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-faq');
      equal(await findings(), [], 'findings on the FAQ page');
      equal(await largestText('the FAQ page'), [], 'largest text size findings on the FAQ page');
    },
  },
  {
    name: 'Panel recipe: a panel the caller closes while focus is inside it moves focus to its trigger',
    async run({ tap, focus, evaluate, wait, text, equal }) {
      await tap('page-faq');
      await tap('faq-close-soon');
      await focus('faq-returns-done');
      equal(await evaluate('document.activeElement?.dataset?.testid'), 'faq-returns-done', 'focus is on Got it inside the open panel');
      await wait(600);
      equal([await text('faq-expanded'), await evaluate('document.activeElement?.dataset?.testid ?? document.activeElement?.nodeName'), await panel(evaluate, 'returns')], ['', 'faq-returns-trigger', [0, '', true]], 'the caller closed it, and focus went to its trigger rather than the page');
    },
  },
  {
    name: 'WebKit: Panel recipe a press opens a question by a height transition from 0 to its content and reports it after the transition\'s 200 ms, and another closes it by a height transition, its trigger saying which',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-faq', { clock: 'real' });
      await page.evaluate(() => { window.motionLog = []; document.addEventListener('transitionrun', (e) => window.motionLog.push(e.propertyName), true); });
      const full = await page.locator('[data-testid="faq-shipping-content"]').evaluate((el) => Math.round(el.getBoundingClientRect().height));
      const pressed = () => page.evaluate(async () => { const el = document.querySelector('[data-testid="faq-shipping-panel"]'); const start = performance.now(); document.querySelector('[data-testid="faq-shipping-trigger"]').click(); const seen = []; while (performance.now() - start < 100) { await new Promise((resolve) => requestAnimationFrame(resolve)); seen.push(Math.round(el.getBoundingClientRect().height)); } return [seen, document.querySelector('[data-testid="faq-settled"]').textContent]; });
      const [opening, early] = await pressed();
      await page.waitForTimeout(400);
      const settled = await page.locator('[data-testid="faq-settled"]').textContent();
      const opened = await page.locator('[data-testid="faq-shipping-panel"]').evaluate((el) => [Math.round(el.getBoundingClientRect().height), el.style.height, el.inert]);
      const expanded = await page.locator('[data-testid="faq-shipping-trigger"]').getAttribute('aria-expanded');
      const opens = await page.evaluate(() => window.motionLog.splice(0));
      const [closing] = await pressed();
      await page.waitForTimeout(400);
      const closed = await page.locator('[data-testid="faq-shipping-panel"]').evaluate((el) => [Math.round(el.getBoundingClientRect().height), el.inert]);
      const between = (heights) => heights.some((h) => h > 0 && h < full);
      equal([early, settled, opened, expanded, opens, closed, await page.evaluate(() => window.motionLog)], ['', 'shipping opened', [full, 'auto', false], 'true', ['height'], [0, true], ['height']], 'it opened to its content by a transition, then held auto, reported it once the 200 ms its transition declares had passed, and closed to 0 by a transition');
      equal([full > 0, between(opening), between(closing)], [true, true, true], `the opening (${opening.join(', ')}) and the closing (${closing.join(', ')}) passed through heights between 0 and ${full}`);
    },
  },
  {
    name: 'WebKit: Panel recipe a panel the caller closes while focus is inside it moves focus to its trigger',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-faq', { clock: 'real' });
      await page.evaluate(() => { document.querySelector('[data-testid="faq-close-soon"]').click(); document.querySelector('[data-testid="faq-returns-done"]').focus(); });
      const before = await page.evaluate(() => document.activeElement?.dataset?.testid);
      await page.waitForTimeout(600);
      equal([before, await page.evaluate(() => [document.querySelector('[data-testid="faq-expanded"]').textContent, document.activeElement?.dataset?.testid ?? document.activeElement?.nodeName])], ['faq-returns-done', ['', 'faq-returns-trigger']], 'the caller closed it, and focus went from Got it to its trigger rather than the page');
    },
  },
  {
    name: 'Panel recipe: a change the caller makes itself runs the same height transition each way and reports each settle once',
    async run({ tap, evaluate, wait, attribute, text, equal }) {
      await evaluate(recording);
      await tap('page-faq');
      await tap('faq-outside');
      equal([await motions(evaluate), await attribute('faq-shipping-trigger', 'aria-expanded')], [[['faq-shipping-panel', 'height']], 'true'], 'the caller\'s open ran one height transition');
      await wait(300);
      equal([await panel(evaluate, 'shipping'), await text('faq-settled')], [[await content(evaluate, 'shipping'), '', false], 'shipping opened'], 'it ends at its content\'s height and is reported once');
      await tap('faq-outside');
      await wait(300);
      equal([await motions(evaluate), await panel(evaluate, 'shipping'), await text('faq-settled')], [[['faq-shipping-panel', 'height']], [0, '', true], 'shipping opened; shipping closed'], 'the caller\'s close ran one height transition to 0 and is reported once');
    },
  },
  {
    name: 'Panel recipe: a question removed while its panel closes reports nothing',
    async run({ tap, evaluate, wait, text, equal }) {
      await tap('page-faq');
      await tap('faq-returns-trigger');
      await tap('faq-remove');
      await wait(300);
      equal([await evaluate(`${q('faq-returns-panel')} === null`), await text('faq-expanded'), await text('faq-settled')], [true, '', ''], 'the removed question\'s close was not reported');
    },
  },
  {
    name: 'WebKit: Panel recipe a close the caller refuses while a panel opens leaves the opening to finish and be reported once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-faq', { clock: 'real' });
      const seen = await page.evaluate(async () => {
        const q = (id) => document.querySelector(`[data-testid="${id}"]`);
        q('faq-shipping-trigger').click();
        await new Promise((resolve) => setTimeout(resolve, 65));
        q('faq-refuse').click();
        q('faq-shipping-trigger').click();
        await new Promise((resolve) => setTimeout(resolve, 450));
        return [q('faq-asked').textContent, q('faq-expanded').textContent, q('faq-shipping-panel').style.height, q('faq-settled').textContent];
      });
      equal(seen, ['2', 'returns,shipping', 'auto', 'shipping opened'], 'the close refused 65 ms into the opening left it to end at auto and be reported once');
    },
  },
  {
    name: 'Panel recipe: two FAQs with the same keys each name, label and focus their own parts',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-twins');
      await tap('second-shipping-trigger');
      await wait(300);
      await tap('second-shipping-done');
      await wait(300);
      equal(await evaluate(`[document.activeElement?.dataset?.testid, document.getElementById(${q('second-shipping-trigger')}.getAttribute('aria-controls'))?.dataset.testid, document.getElementById(${q('second-shipping-panel')}.getAttribute('aria-labelledby'))?.dataset.testid, ${q('first-shipping-trigger')}.getAttribute('aria-controls')]`), ['second-shipping-trigger', 'second-shipping-panel', 'second-shipping-trigger', 'first-shipping-panel'], 'Got it in the second FAQ focused its own trigger, which names its own panel, and the first names its own');
    },
  },
  {
    name: 'WebKit: Panel recipe a change the caller makes itself runs a height transition each way, reported after its 200 ms, and a second FAQ with the same keys measures its own panel',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-faq', { clock: 'real' });
      const watched = (id) => page.evaluate(async (id) => { const el = document.querySelector('[data-testid="faq-shipping-panel"]'); const start = performance.now(); document.querySelector(`[data-testid="${id}"]`).click(); const seen = []; while (performance.now() - start < 100) { await new Promise((resolve) => requestAnimationFrame(resolve)); seen.push(Math.round(el.getBoundingClientRect().height)); } return [seen, document.querySelector('[data-testid="faq-settled"]').textContent]; }, id);
      const full = await page.locator('[data-testid="faq-shipping-content"]').evaluate((el) => Math.round(el.getBoundingClientRect().height));
      const [opening, early] = await watched('faq-outside');
      await page.waitForTimeout(400);
      const opened = await page.locator('[data-testid="faq-settled"]').textContent();
      const [closing] = await watched('faq-outside');
      await page.waitForTimeout(400);
      const between = (heights) => heights.some((h) => h > 0 && h < full);
      equal([early, opened, await page.locator('[data-testid="faq-settled"]').textContent(), between(opening), between(closing)], ['', 'shipping opened', 'shipping opened; shipping closed', true, true], `the caller's open (${opening.join(', ')}) and close (${closing.join(', ')}) passed through heights between 0 and ${full}, each reported once after its transition`);
      const twins = await pageAt('page-twins', { clock: 'real' });
      const measured = await twins.evaluate(async () => { const el = (id) => document.querySelector(`[data-testid="${id}"]`); el('second-shipping-trigger').click(); await new Promise((resolve) => requestAnimationFrame(resolve)); return [el('second-shipping-panel').style.height, `${el('second-shipping-content').getBoundingClientRect().height}px`, `${el('first-shipping-content').getBoundingClientRect().height}px`]; });
      equal(measured[0] === measured[1] && measured[1] !== measured[2], true, `the second FAQ's panel opens toward its own content's height: ${measured.join(', ')}`);
    },
  },
];
