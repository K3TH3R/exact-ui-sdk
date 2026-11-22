const EXACT = { exact: true };
const listenEnter = "window.__enter = []; addEventListener('keydown', (e) => { if (e.key === 'Enter') window.__enter.push(['Shift', 'Control', 'Meta', 'Alt'].filter((_, at) => [e.shiftKey, e.ctrlKey, e.metaKey, e.altKey][at]).concat('Enter').join('+') + ':' + (e.defaultPrevented ? 'cancelled' : 'kept')); });";
const heardEnter = 'window.__enter';
const height = (testId) => `document.querySelector('[data-testid="${testId}"]').getBoundingClientRect().height`;

export default [
  {
    name: 'Textarea named Bio is labelled by its label and described by its hint',
    async run({ tap, one, ax, attribute, findings, equal }) {
      await tap('page-form');
      equal(await one('textbox', 'Bio', EXACT), 'bio', 'the textbox named Bio');
      const bio = await ax('bio');
      equal([bio.role, bio.name, bio.description, bio.native?.class], ['textbox', 'Bio', 'A few words about you.', 'textarea'], 'the textarea named Bio');
      equal([await attribute('bio', 'aria-labelledby'), await attribute('bio', 'aria-describedby'), await attribute('bio', 'aria-invalid')], ['bio-label', 'bio-hint', 'false'], 'its label, description and invalid state');
      equal(await findings(), [], 'findings on the form page');
    },
  },
  {
    name: 'Textarea named Bio takes Tab from Before',
    async run({ tap, focusNamed, keyFocused, focusedId, equal }) {
      await tap('page-form');
      await focusNamed('button', 'Before');
      await keyFocused('form-before', 'Tab');
      equal(await focusedId(), 'bio', 'the focus after Tab from Before');
    },
  },
  {
    name: 'Textarea label Bio focuses the textarea when pressed',
    async run({ tap, pressText, focusedId, equal }) {
      await tap('page-form');
      await pressText('Bio');
      equal(await focusedId(), 'bio', 'the focus after a press on the label Bio');
    },
  },
  {
    name: 'Textarea with auto resize grows with its text and shrinks back',
    async run({ tap, forceInput, evaluate, until, equal }) {
      await tap('page-form');
      const empty = await evaluate(height('bio'));
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="bio"]')).fieldSizing`), 'content', 'the field sizing of Bio');
      await forceInput('bio', 'One\nTwo\nThree');
      const grown = await evaluate(height('bio'));
      equal(grown > empty + 30, true, `the height of Bio with three lines, ${grown}, against its empty height, ${empty}`);
      await forceInput('bio', '');
      await until(() => evaluate(height('bio')), empty, 'the height of Bio once emptied');
    },
  },
  {
    name: 'Textarea with auto resize stops at its max height and scrolls',
    async run({ tap, forceInput, evaluate, until, equal }) {
      await tap('page-form');
      await forceInput('bio', Array.from({ length: 20 }, (_, index) => `Line ${index}`).join('\n'));
      await until(() => evaluate(height('bio')), 110, 'the height of Bio with 20 lines');
      equal(await evaluate(`(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight)(document.querySelector('[data-testid="bio"]'))`), true, 'whether Bio scrolls');
    },
  },
  {
    name: 'Textarea with auto resize follows text its caller writes and text a script writes, and shrinks back when its caller empties it',
    async run({ tap, evaluate, realWait, until, equal }) {
      await tap('page-form');
      const empty = await evaluate(height('bio'));
      await tap('bio-write');
      const written = await evaluate(height('bio'));
      equal([await evaluate(`document.querySelector('[data-testid="bio"]').value`), written > empty + 30], ['One\nTwo\nThree', true], `the value of Bio and whether its height, ${written}, grew past ${empty} + 30 once its caller writes three lines`);
      await tap('bio-clear');
      await until(() => evaluate(height('bio')), empty, 'the height of Bio once its caller empties it');
      await evaluate(`document.querySelector('[data-testid="bio"]').value = 'One\\nTwo\\nThree'`);
      await realWait(50);
      const scripted = await evaluate(height('bio'));
      equal(scripted > empty + 30, true, `the height of Bio, ${scripted}, once a script writes three lines, against ${empty}`);
    },
  },
  {
    name: 'Textarea that stops resizing goes back to its rows, and resizing again fits its text, in the same element',
    async run({ tap, forceInput, evaluate, until, equal }) {
      await tap('page-form');
      const empty = await evaluate(height('bio'));
      await forceInput('bio', 'One\nTwo\nThree');
      await evaluate(`document.querySelector('[data-testid="bio"]').__kept = true`);
      await tap('bio-grow');
      await until(() => evaluate(height('bio')), empty, 'the height of Bio with three lines once it stops resizing');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="bio"]')).fieldSizing`), 'fixed', 'the field sizing of Bio once it stops resizing');
      await tap('bio-grow');
      const grown = await evaluate(height('bio'));
      equal([grown > empty + 30, await evaluate(`document.querySelector('[data-testid="bio"]').__kept === true`)], [true, true], `whether Bio, ${grown} tall, grew past ${empty} + 30 once it resizes again, and is the same element`);
    },
  },
  {
    name: 'Textarea given the enter shortcut after it renders submits on the next Enter',
    async run({ tap, focus, key, value, text, equal }) {
      await tap('page-form');
      await focus('bio');
      await key('bio', 'Enter');
      equal([await value('bio'), await text('saves')], ['\n', '0'], 'the value of Bio and the saves after Enter with no shortcut');
      await tap('bio-enter');
      await focus('bio');
      await key('bio', 'Enter');
      equal([await value('bio'), await text('saves')], ['\n', '1'], 'the value of Bio and the saves after Enter once the shortcut is set');
    },
  },
  {
    name: 'Textarea kitchen-sink cards render and take text where editable',
    async run({ tap, visible, forceInput, value, text, ax, evaluate, equal }) {
      await tap('page-textarea-kitchen-sink');
      for (const [card, id] of [['textarea-default', 'kitchen-default'], ['textarea-auto', 'kitchen-auto'], ['textarea-auto-value', 'kitchen-auto-value'], ['textarea-controlled', 'kitchen-controlled'], ['textarea-disabled', 'kitchen-disabled']]) {
        equal(await visible(card), true, `the ${card} card, visible`);
        if ((await ax(id)).states.disabled) {
          equal(await value(id), 'Ada', `the value of the disabled ${card} card`);
          continue;
        }
        await forceInput(id, 'Ada');
        equal(await value(id), 'Ada', `the value of the ${card} card after a fill`);
      }
      equal(await text('kitchen-controlled-value'), 'Ada', 'what the caller of the controlled card holds');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="kitchen-auto-value"]')).fieldSizing`), 'content', 'the field sizing of the auto resize card with a long default');
    },
  },
  {
    name: 'Textarea with auto resize and a minimum height stays at that height until its text is taller, then grows to its maximum and scrolls',
    async run({ tap, forceInput, evaluate, until, equal }) {
      await tap('page-textarea-states');
      const scrolls = `(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight)(document.querySelector('[data-testid="summary"]'))`;
      equal(await evaluate(height('summary')), 84, 'the height of Summary while empty');
      await forceInput('summary', 'One\nTwo');
      equal(await evaluate(height('summary')), 84, 'the height of Summary with two lines');
      await forceInput('summary', Array.from({ length: 20 }, (_, index) => `Line ${index}`).join('\n'));
      await until(() => evaluate(height('summary')), 110, 'the height of Summary with 20 lines');
      equal(await evaluate(scrolls), true, 'whether Summary scrolls with 20 lines');
      await forceInput('summary', '');
      await until(() => evaluate(height('summary')), 84, 'the height of Summary once emptied');
    },
  },
  {
    name: 'Textarea without auto resize keeps its height as its text grows',
    async run({ tap, forceInput, evaluate, equal }) {
      await tap('page-textarea-states');
      const before = await evaluate(height('message'));
      await forceInput('message', 'One\nTwo\nThree\nFour\nFive\nSix');
      equal(await evaluate(height('message')), before, 'the height of Message with six lines');
    },
  },
  {
    name: 'Textarea without a submit shortcut starts a new line on Enter and submits nothing',
    async run({ tap, focus, key, value, text, evaluate, equal }) {
      await tap('page-form');
      await evaluate(listenEnter);
      await focus('bio');
      await key('bio', 'Enter');
      equal([await value('bio'), await text('saves')], ['\n', '0'], 'the value of Bio and the saves after Enter');
      await key('bio', 'Control+Enter');
      equal([await value('bio'), await text('saves')], ['\n', '0'], 'the value of Bio and the saves after Control+Enter');
      equal(await evaluate(heardEnter), ['Enter:kept', 'Control+Enter:kept'], 'whether the page saw each Enter cancelled');
    },
  },
  {
    name: 'Textarea with the enter shortcut submits on Enter, keeps its text, and starts a new line on Shift+Enter',
    async run({ tap, type, key, insertText, value, text, statusText, evaluate, equal }) {
      await tap('page-form-enter');
      await evaluate(listenEnter);
      await type('bio', 'Hi');
      await key('bio', 'Shift+Enter');
      await insertText('there');
      equal([await value('bio'), await text('saves')], ['Hi\nthere', '0'], 'the value of Bio and the saves after Hi, Shift+Enter and there');
      await key('bio', 'Control+Enter');
      await key('bio', 'Alt+Enter');
      equal(await text('saves'), '0', 'the saves after Control+Enter and Alt+Enter');
      await key('bio', 'Enter');
      equal([await statusText('Submitted'), await text('saves'), await value('bio')], ['bio=Hi%0Athere', '1', 'Hi\nthere'], 'what was submitted, the saves and the value of Bio after Enter');
      equal(await evaluate(heardEnter), ['Shift+Enter:kept', 'Control+Enter:kept', 'Alt+Enter:kept', 'Enter:cancelled'], 'whether the page saw each Enter cancelled');
    },
  },
  {
    name: 'Textarea with the mod+enter shortcut starts a new line on Enter and submits on Control+Enter or Meta+Enter',
    async run({ tap, type, key, insertText, value, text, statusText, evaluate, equal }) {
      await tap('page-form-mod-enter');
      await evaluate(listenEnter);
      await type('bio', 'Hi');
      await key('bio', 'Enter');
      await insertText('there');
      equal([await value('bio'), await text('saves')], ['Hi\nthere', '0'], 'the value of Bio and the saves after Hi, Enter and there');
      await key('bio', 'Control+Shift+Enter');
      equal(await text('saves'), '0', 'the saves after Control+Shift+Enter');
      await key('bio', 'Control+Enter');
      equal([await statusText('Submitted'), await text('saves')], ['bio=Hi%0Athere', '1'], 'what was submitted and the saves after Control+Enter');
      await key('bio', 'Meta+Enter');
      equal(await text('saves'), '2', 'the saves after Meta+Enter');
      equal(await evaluate(heardEnter), ['Enter:kept', 'Shift+Control+Enter:kept', 'Control+Enter:cancelled', 'Meta+Enter:cancelled'], 'whether the page saw each Enter cancelled');
    },
  },
  {
    name: 'Textarea with the enter shortcut submits nothing on Enter while an input method composes',
    async run({ tap, focus, compose, keyAtFocus, insertText, value, text, evaluate, equal }) {
      await tap('page-form-enter');
      await evaluate(listenEnter);
      await focus('bio');
      await compose('に');
      await keyAtFocus('Enter');
      await insertText('日本');
      equal([(await value('bio')).startsWith('日本'), await text('saves'), await evaluate(heardEnter)], [true, '0', ['Enter:kept']], 'whether Bio starts with the composed text, the saves, and whether the page saw the Enter cancelled');
    },
  },
  {
    name: 'Textarea disabled keeps its value, takes no typing and is no Tab stop',
    async run({ tap, ax, focusNamed, keyFocused, focusedId, value, pressText, lastAction, equal }) {
      await tap('page-textarea-states');
      equal([(await ax('reply')).states.disabled, await value('reply')], [true, 'Thanks, see you then.'], 'the textarea named Reply');
      await pressText('Reply');
      equal([await focusedId() === 'reply', await lastAction()], [false, ''], 'whether Reply has focus, and the last action, after a press on its label');
      await focusNamed('button', 'Before');
      await keyFocused('states-before', 'Tab');
      equal(await focusedId(), 'notes', 'the focus after Tab from Before, past Reply');
    },
  },
  {
    name: 'Textarea read-only takes focus and keeps its value when typed into',
    async run({ tap, pressText, focusedId, key, value, attribute, lastAction, equal }) {
      await tap('page-textarea-states');
      await pressText('Notes');
      equal([await focusedId(), await attribute('notes', 'readonly')], ['notes', ''], 'the focus after a press on the label Notes, and its readonly attribute');
      await key('notes', 'x');
      equal([await value('notes'), await lastAction()], ['Synced from your calendar.', ''], 'the value of Notes and the last action after typing');
    },
  },
  {
    name: 'Textarea field with an error is invalid and described by its hint and error until an edit clears it',
    async run({ tap, ax, attribute, forceInput, findings, equal }) {
      await tap('page-textarea-states');
      equal([(await ax('review')).description, await attribute('review', 'aria-invalid'), await attribute('review', 'aria-describedby')], ['Tell others what you thought. Write at least 20 characters.', 'true', 'review-hint review-error'], 'the textarea named Review with its error');
      equal(await findings(), [], 'findings with the error showing');
      await forceInput('review', 'A lovely place to stay.');
      equal([(await ax('review')).description, await attribute('review', 'aria-invalid')], ['Tell others what you thought.', 'false'], 'the textarea once an edit clears the error');
    },
  },
  {
    name: 'Textarea pages expose their textboxes with no findings',
    async run({ tap, one, ax, findings, equal }) {
      await tap('page-textarea-states');
      for (const [name, id] of [['Reply', 'reply'], ['Notes', 'notes'], ['Review', 'review'], ['Message', 'message']]) equal([await one('textbox', name, EXACT), (await ax(id)).role], [id, 'textbox'], `the textbox named ${name}`);
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Textarea pages have no layout finding at the largest text size',
    async run({ tap, forceInput, largestText, equal }) {
      await tap('page-form');
      await forceInput('bio', 'One\nTwo\nThree');
      equal(await largestText('the form page with a three-line bio'), [], 'largest text size findings on the form page');
    },
  },
  {
    name: 'Largest text size: the textarea states page has no layout finding',
    async run({ tap, largestText, equal }) {
      await tap('page-textarea-states');
      equal(await largestText('the textarea states page'), [], 'largest text size findings on the textarea states page');
    },
  },
  {
    name: 'WebKit: textarea with auto resize grows with its text, stops and scrolls at its max height, shrinks back and keeps its minimum height',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-form');
      const bio = page.locator('[data-testid="bio"]');
      const tall = () => bio.evaluate((el) => el.getBoundingClientRect().height);
      const empty = await tall();
      await bio.fill('One\nTwo\nThree');
      const grown = await tall();
      equal(grown > empty + 30, true, `the height of Bio with three lines, ${grown}, against ${empty}`);
      await bio.fill(Array.from({ length: 20 }, (_, index) => `Line ${index}`).join('\n'));
      equal([await tall(), await bio.evaluate((el) => el.scrollHeight > el.clientHeight)], [110, true], 'the height of Bio with 20 lines, and whether it scrolls');
      await bio.fill('');
      equal(await tall(), empty, 'the height of Bio once emptied');
      const states = await pageAt('page-textarea-states');
      const summary = states.locator('[data-testid="summary"]');
      const summaryHeight = () => summary.evaluate((el) => el.getBoundingClientRect().height);
      equal(await summaryHeight(), 84, 'the height of Summary, with its 84 px minimum, while empty');
      await summary.fill(Array.from({ length: 20 }, (_, index) => `Line ${index}`).join('\n'));
      equal([await summaryHeight(), await summary.evaluate((el) => el.scrollHeight > el.clientHeight)], [110, true], 'the height of Summary with 20 lines, and whether it scrolls');
      await summary.fill('');
      equal(await summaryHeight(), 84, 'the height of Summary once emptied');
    },
  },
  {
    name: 'WebKit: textarea with the enter shortcut submits on Enter and starts a new line on Shift+Enter',
    engine: 'webkit',
    async run({ pageAt, focus, key, equal }) {
      const page = await pageAt('page-form-enter');
      await focus(page, 'bio');
      await page.keyboard.type('Hi');
      await key(page, 'Shift+Enter');
      await page.keyboard.type('there');
      const read = (testId) => page.locator(`[data-testid="${testId}"]`);
      equal([await read('bio').inputValue(), await read('saves').textContent()], ['Hi\nthere', '0'], 'the value of Bio and the saves after Hi, Shift+Enter and there');
      await key(page, 'Enter');
      equal([await read('submitted').textContent(), await read('saves').textContent()], ['bio=Hi%0Athere', '1'], 'what was submitted and the saves after Enter');
    },
  },
];
