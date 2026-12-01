const uncovered = async (evaluate) => {
  const point = await evaluate(`(() => { const under = document.getElementById('task-under').getBoundingClientRect(); const content = document.querySelector('[data-testid="task-content"]')?.getBoundingClientRect(); const x = content ? Math.max(content.right + 8, under.left + 4) : under.left + under.width / 2; return [Math.min(x, under.right - 4), under.top + under.height / 2]; })()`);
  return point;
};

export default [
  {
    name: 'Task recipe: its caller hears each change it asks for with its reason, a press of the trigger, Done, Escape and a press outside, and a caller that refuses keeps it closed',
    async run({ tap, mouseClickOn, mouseClickAt, keyAtFocus, focusedId, evaluate, visible, text, equal }) {
      await tap('page-popup-task');
      await mouseClickOn('task-trigger');
      equal([await visible('task-content'), await focusedId()], [true, 'task-name'], 'the popup and the focus after a press on its trigger');
      await mouseClickOn('task-done');
      equal([await visible('task-content'), await focusedId()], [false, 'task-trigger'], 'the popup and the focus after Done');
      await mouseClickOn('task-trigger');
      await keyAtFocus('Escape');
      equal([await visible('task-content'), await focusedId()], [false, 'task-trigger'], 'the popup and the focus after Escape');
      await mouseClickOn('task-trigger');
      await mouseClickOn('task-trigger');
      await mouseClickOn('task-trigger');
      await mouseClickAt(...(await uncovered(evaluate)));
      equal([await visible('task-content'), await text('task-hits'), await focusedId()], [false, '1', 'task-under'], 'the popup, the presses on the page button and the focus after a press on it');
      equal(await text('task-heard'), 'open trigger-press;closed close-press;open trigger-press;closed escape-key;open trigger-press;closed trigger-press;open trigger-press;closed outside-press;', 'what its caller heard');
      await mouseClickOn('task-lock');
      await mouseClickOn('task-trigger');
      equal([await visible('task-content'), (await text('task-heard')).endsWith('closed outside-press;open trigger-press;')], [false, true], 'the popup and what its caller heard after a press on its trigger while its caller refuses');
    },
  },
  {
    name: 'Task recipe: its modality changes while it is open, keeping focus where it was, making the page inert, stopping its scroll and taking presses outside only while modal, and keeping Tab inside while modal or trapping focus',
    async run({ tap, mouseClickOn, mouseClickAt, keyAtFocus, focusedId, evaluate, visible, text, equal }) {
      await tap('page-popup-task');
      const keys = { none: 'F1', modal: 'F2', trap: 'F3' };
      let hits = 0;
      let transitions = 0;
      for (const from of Object.keys(keys)) for (const to of Object.keys(keys)) {
        if (from === to) continue;
        await mouseClickOn('task-trigger');
        await keyAtFocus(keys[from]);
        await evaluate(`window.__taskField = document.activeElement; true`);
        await keyAtFocus(keys[to]);
        const live = await evaluate(`(() => { const page = document.getElementById('task-page'), content = document.getElementById('task-content'); return [content.matches(':popover-open'), document.activeElement === window.__taskField, document.activeElement.id, page.inert, getComputedStyle(page).overflowY, content.getAttribute('aria-modal') === 'true']; })()`);
        equal(live, [true, true, 'task-name', to === 'modal', to === 'modal' ? 'hidden' : 'auto', to === 'modal'], `the popup, the focus, the page and aria-modal from ${from} to ${to}`);
        if (to !== 'none') {
          await keyAtFocus('Shift+Tab');
          const back = await focusedId();
          await keyAtFocus('Tab');
          equal([back, await focusedId()], ['task-done', 'task-name'], `Shift+Tab and Tab wrapping inside it once ${to}`);
        }
        await mouseClickAt(...(await uncovered(evaluate)));
        if (to !== 'modal') hits += 1;
        transitions += 1;
        equal([await visible('task-content'), await text('task-hits')], [false, String(hits)], `the popup and the presses on the page button after a press on it once ${to}`);
        await keyAtFocus('F1');
      }
      equal(transitions, 6, 'the changes of modality tried');
    },
  },
  {
    name: 'Task recipe: Tab passes out of it while it neither is modal nor traps focus',
    async run({ tap, mouseClickOn, keyAtFocus, focusedId, equal }) {
      await tap('page-popup-task');
      await mouseClickOn('task-trigger');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'task-trigger', 'the focus after Shift+Tab from its field');
    },
  },
  {
    name: 'Task recipe opened from the start is open and focused on its field as the page appears, and closes by Escape with focus on its trigger',
    async run({ tap, keyAtFocus, focusedId, visible, evaluate, equal }) {
      await tap('page-popup-task-open');
      equal([await visible('task-content'), await evaluate(`document.getElementById('task-content').matches(':popover-open')`), await focusedId()], [true, true, 'task-name'], 'the popup and the focus once the page appears');
      await keyAtFocus('Escape');
      equal([await visible('task-content'), await focusedId()], [false, 'task-trigger'], 'the popup and the focus after Escape');
    },
  },
  {
    name: 'WebKit: the task recipe plays its exit after Escape, modal or not, and a press on the page under it while it leaves reaches the page',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const modal of [false, true]) {
        const page = await pageAt('page-popup-task', { clock: 'real' });
        await click(page, 'task-trigger');
        if (modal) await page.keyboard.press('F2');
        await page.waitForTimeout(250);
        const inertBefore = await page.evaluate(() => document.getElementById('task-page').inert);
        await page.evaluate(() => {
          window.__taskExit = [];
          document.addEventListener('animationstart', (e) => { if (e.animationName === 'popupOut') { e.target.getAnimations().forEach((a) => { a.playbackRate = 0.1; }); window.__taskExit.push(['start', performance.now()]); } }, true);
          const watch = () => { if (document.querySelector('[data-testid="task-content"]')) requestAnimationFrame(watch); else window.__taskExit.push(['gone', performance.now()]); };
          document.addEventListener('animationstart', (e) => { if (e.animationName === 'popupOut') requestAnimationFrame(watch); }, true);
          document.addEventListener('pointerdown', () => window.__taskExit.push(['press', performance.now()]), true);
        });
        const box = await page.locator('#task-content').boundingBox();
        const under = await page.locator('#task-under').boundingBox();
        const x = Math.max(box.x, under.x) + 6;
        const y = Math.max(box.y, under.y) + 6;
        await page.keyboard.press('Escape');
        await page.waitForTimeout(100);
        const leaving = await page.evaluate(([x, y]) => { const content = document.querySelector('[data-testid="task-content"]'); return [!!content, content?.matches(':popover-open') ?? false, content ? Number(getComputedStyle(content).opacity) < 1 : null, document.getElementById('task-page').inert, document.elementFromPoint(x, y)?.closest('button')?.id ?? null]; }, [x, y]);
        await page.mouse.click(x, y);
        await page.waitForTimeout(1800);
        const order = await page.evaluate(() => window.__taskExit.map(([what]) => what));
        const heard = await page.evaluate(() => [document.querySelector('[data-testid="task-hits"]').textContent, !!document.querySelector('[data-testid="task-content"]')]);
        equal([inertBefore, leaving, order, heard], [modal, [true, true, true, false, 'task-under'], ['start', 'press', 'gone'], ['1', false]], `the page before Escape, the popup as it leaves, the order of its exit, the press and its removal, and what the page heard, ${modal ? 'modal' : 'not modal'}`);
      }
    },
  },
  {
    name: 'People recipe: one popup for two triggers opens on the trigger the pointer rests on, after its delay, with that person in it and beside that trigger, and a press keeps it open after the pointer leaves',
    async run({ tap, evaluate, carrierCall, wait, visible, mouseClickOn, text, equal }) {
      await tap('page-popup-people');
      const move = async (testId) => { const [x, y] = await evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector('[data-testid="${testId}"]').getBoundingClientRect())`); await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); };
      const away = async () => { const [x, y] = await evaluate('[innerWidth - 4, innerHeight - 4]'); await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); };
      const place = () => evaluate(`(({ left, top }) => [Math.round(left), Math.round(top)])(document.getElementById('people-card').getBoundingClientRect())`);
      await move('people-Ada');
      await wait(150);
      equal(await visible('people-card'), false, 'the popup before the delay');
      await wait(250);
      equal([await visible('people-card'), await text('people-name')], [true, 'Ada'], 'the popup and its person after the delay over Ada');
      const ada = await place();
      await move('people-Bea');
      await wait(450);
      const bea = await place();
      equal([await visible('people-card'), await text('people-name'), bea[0] > ada[0], bea[1] === ada[1]], [true, 'Bea', true, true], `the popup, its person and its place over Bea, ${JSON.stringify(bea)} after ${JSON.stringify(ada)}`);
      await away();
      await wait(450);
      equal(await visible('people-card'), false, 'the popup once the pointer has left Bea');
      await mouseClickOn('people-Ada');
      await away();
      await wait(450);
      equal([await visible('people-card'), await text('people-name')], [true, 'Ada'], 'the popup after a press on Ada and the pointer leaving');
      await mouseClickOn('people-Ada');
      equal(await visible('people-card'), false, 'the popup after a second press on Ada');
      equal(await text('people-heard'), 'open trigger-hover;open trigger-hover;closed trigger-hover;open trigger-press;closed trigger-press;', 'what its caller heard');
    },
  },
  {
    name: 'People recipe: the popup closes when the window loses focus, and its caller hears why, and hears no reason for Escape, which the browser handles',
    async run({ tap, mouseClickOn, keyAtFocus, prefer, visible, text, equal }) {
      await tap('page-popup-people');
      await mouseClickOn('people-Bea');
      equal(await visible('people-card'), true, 'the popup after a press on Bea');
      await prefer({ 'has-focus': 'false' });
      equal([await visible('people-card'), (await text('people-heard')).endsWith('closed window-blur;')], [false, true], 'the popup and what its caller heard once the window lost focus');
      await prefer({ 'has-focus': 'true' });
      await mouseClickOn('people-Bea');
      await keyAtFocus('Escape');
      equal([await visible('people-card'), (await text('people-heard')).endsWith('open trigger-press;closed ;')], [false, true], 'the popup and what its caller heard after Escape, which the browser handles');
    },
  },
  {
    name: 'Task recipe page has no findings, closed or open, and no layout finding at the largest text size',
    async run({ tap, mouseClickOn, keyAtFocus, findings, largestText, equal }) {
      await tap('page-popup-task');
      equal(await findings(), [], 'findings on the task recipe page');
      equal(await largestText('the task recipe page'), [], 'largest text size findings on the task recipe page');
      await mouseClickOn('task-trigger');
      equal(await findings(), [], 'findings with the task popup open');
      await keyAtFocus('F2');
      equal(await findings(), [], 'findings with the task popup open and modal');
    },
  },
  {
    name: 'Player recipe: a player outside a modal task stays usable while the task is open, in the accessibility tree and above its backdrop, a press on it reaches it without closing the task, and verify finds it outside the dialog marked aria-modal',
    async run({ tap, mouseClickOn, evaluate, visible, text, ax, findings, equal }) {
      await tap('page-popup-player');
      await mouseClickOn('listen-trigger');
      equal([await visible('listen-content'), await evaluate(`document.getElementById('listen-page').inert`), await evaluate(`document.getElementById('player').closest('[inert]') === null`)], [true, true, true], 'the task open, the page it wraps inert and the player not');
      equal(await evaluate(`(() => { const box = document.getElementById('player-play').getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('#player-play') !== null; })()`), true, 'the player\'s button uppermost at its middle, above the backdrop');
      const play = await ax('player-play');
      equal([play.role, play.name], ['button', 'Play'], 'the player\'s button in the accessibility tree while the task is modal');
      await mouseClickOn('player-play');
      equal([await text('player-state'), await visible('listen-content'), await text('listen-heard')], ['Playing', true, 'open trigger-press;'], 'the player, the task and what the task\'s caller heard after a press on the player');
      const found = await findings();
      equal(found.map((finding) => `${finding.kind} ${finding.detail}`), ['outside-modal region "Player"', 'outside-modal generic ""', 'outside-modal StaticText "Playing"', 'outside-modal button "Pause"', 'outside-modal StaticText "Pause"'], 'the findings with the task open: the player, outside the dialog marked aria-modal, and nothing else');
    },
  },
  {
    name: 'Player recipe: Escape closes the open task once, from the player as from inside the task, and leaves a queue opened over it to the browser',
    async run({ tap, mouseClickOn, keyAtFocus, focus, evaluate, visible, text, equal }) {
      await tap('page-popup-player');
      await mouseClickOn('listen-trigger');
      await mouseClickOn('player-play');
      equal([await evaluate('document.activeElement.id'), await visible('listen-content')], ['player-play', true], 'the focus on Play and the task open after a press on Play');
      await keyAtFocus('Escape');
      equal([await visible('listen-content'), await evaluate('document.activeElement.id'), await text('listen-heard')], [false, 'player-play', 'open trigger-press;closed escape-key;'], 'the task, the focus and what the task\'s caller heard after Escape on Play');
      await mouseClickOn('listen-trigger');
      await keyAtFocus('Escape');
      equal([await visible('listen-content'), await text('listen-heard')], [false, 'open trigger-press;closed escape-key;open trigger-press;closed escape-key;'], 'the task and what its caller heard after Escape in its field');
      await mouseClickOn('listen-trigger');
      await evaluate(`document.getElementById('queue').showPopover()`);
      await focus('player-play');
      await keyAtFocus('Escape');
      equal([await evaluate(`document.getElementById('queue').matches(':popover-open')`), await visible('listen-content'), (await text('listen-heard')).endsWith('closed escape-key;open trigger-press;')], [false, true, true], 'the queue, the task and what its caller heard after Escape on Play with the queue open over the task');
    },
  },
  {
    name: 'Player recipe: a player shown again as a window-sized popover opens stays uppermost above it, and a press on it plays and closes that popover',
    async run({ tap, mouseClickOn, evaluate, visible, text, equal }) {
      await tap('page-popup-player');
      await mouseClickOn('queue-trigger');
      equal([await visible('queue'), await evaluate(`document.getElementById('queue').matches(':popover-open')`)], [true, true], 'the queue open in the top layer');
      equal(await evaluate(`(() => { const box = document.getElementById('player-play').getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('#player-play') !== null; })()`), true, 'the player\'s button uppermost at its middle, above the queue opened after it');
      await mouseClickOn('player-play');
      equal([await text('player-state'), await evaluate(`document.getElementById('queue').matches(':popover-open')`)], ['Playing', false], 'the player plays, and the browser closes the queue on the press outside it');
    },
  },
  {
    name: 'People recipe page has no findings, closed or open, and no layout finding at the largest text size',
    async run({ tap, mouseClickOn, findings, largestText, equal }) {
      await tap('page-popup-people');
      equal(await findings(), [], 'findings on the people recipe page');
      equal(await largestText('the people recipe page'), [], 'largest text size findings on the people recipe page');
      await mouseClickOn('people-Ada');
      equal(await findings(), [], 'findings with the people popup open');
    },
  },
];
