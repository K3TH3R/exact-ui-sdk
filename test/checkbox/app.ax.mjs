import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./checkbox-corpus.json', import.meta.url), 'utf8'));
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / 25) }, (_, i) => CORPUS.cases.slice(i * 25, i * 25 + 25));
const corpusMismatches = (answers) => CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.slice(4).join(';')).map(([row, answer]) => `${row.slice(0, 4).join(';')} gave ${answer}, expected ${row.slice(4).join(';')}`);

export default [
  {
    name: 'Checkbox named Accept the terms starts unchecked, a click checks it and reports true, and a second click unchecks it and reports false',
    async run({ tap, mouseClickOn, one, ax, attribute, lastAction, text, equal }) {
      await tap('page-forms');
      const terms = await one('checkbox', 'Accept the terms', EXACT);
      equal([terms, (await ax(terms)).states.checked ?? false, await attribute(terms, 'aria-checked')], ['terms', false, 'false'], 'the checkbox named Accept the terms and its aria-checked at first');
      await mouseClickOn(terms);
      equal([(await ax(terms)).states.checked, await attribute(terms, 'aria-checked'), await lastAction(), await text('terms-value')], [true, 'true', 'terms:true', 'true'], 'the checkbox, its aria-checked, the last action and what its caller holds after a click');
      await mouseClickOn(terms);
      equal([(await ax(terms)).states.checked ?? false, await attribute(terms, 'aria-checked'), await lastAction(), await text('terms-value')], [false, 'false', 'terms:false', 'false'], 'the checkbox, its aria-checked, the last action and what its caller holds after a second click');
    },
  },
  {
    name: 'Checkbox label Accept the terms checks its checkbox and focuses it when clicked',
    async run({ tap, pressText, ax, focusedId, lastAction, equal }) {
      await tap('page-forms');
      await pressText('Accept the terms');
      equal([(await ax('terms')).states.checked, await focusedId(), await lastAction()], [true, 'terms', 'terms:true'], 'the checkbox named Accept the terms, the focus and the last action after a click on its label');
    },
  },
  {
    name: 'Checkbox option label Mushrooms toggles its checkbox once per click',
    async run({ tap, pressText, ax, text, equal }) {
      await tap('page-forms');
      await pressText('Mushrooms');
      equal([(await ax('toppings-option-mushrooms')).states.checked, await text('toppings-value')], [true, 'cheese,mushrooms'], 'the checkbox named Mushrooms and the group value after a click on its label');
      await pressText('Mushrooms');
      equal([(await ax('toppings-option-mushrooms')).states.checked ?? false, await text('toppings-value')], [false, 'cheese'], 'the checkbox named Mushrooms and the group value after a second click on its label');
    },
  },
  {
    name: 'Checkbox label activates once per touch, mouse click or script click',
    async run({ tap, mouseAt, boxOf, evaluate, text, equal }) {
      await tap('page-forms-cancel');
      await tap('terms-label');
      equal(await text('forms-changes'), '1', 'the changes reported after one touch on the label Accept the terms');
      const box = await boxOf('terms-label');
      await mouseAt(box.x + 2, box.y + box.height / 2);
      equal(await text('forms-changes'), '2', 'the changes reported after one mouse click on it');
      await evaluate(`document.querySelector('[data-testid="terms-label"]').click()`);
      equal(await text('forms-changes'), '3', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'Checkbox Space toggles the focused checkbox, and Enter never does',
    async run({ tap, focusNamed, keyAtFocus, ax, focusedId, text, equal }) {
      await tap('page-forms');
      await focusNamed('checkbox', 'Accept the terms', EXACT);
      await keyAtFocus(' ');
      equal([await focusedId(), (await ax('terms')).states.checked], ['terms', true], 'the checkbox named Accept the terms after Space');
      await keyAtFocus(' ');
      equal((await ax('terms')).states.checked ?? false, false, 'the checkbox after a second Space');
      await focusNamed('checkbox', 'Olives', EXACT);
      await keyAtFocus('Enter');
      equal([await focusedId(), (await ax('toppings-option-olives')).states.checked ?? false, await text('toppings-value')], ['toppings-option-olives', false, 'cheese'], 'the checkbox named Olives and the group value after Enter');
      await keyAtFocus(' ');
      equal([(await ax('toppings-option-olives')).states.checked, await text('toppings-value')], [true, 'cheese,olives'], 'the checkbox named Olives and the group value after Space');
    },
  },
  {
    name: 'Checkbox Tab moves from Before to Accept the terms, All toppings and Cheese in order',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('button', 'Before');
      await keyFocused('forms-before', 'Tab');
      equal([await one('checkbox', 'Accept the terms', EXACT), await focusedId()], ['terms', 'terms'], 'the focus after Tab from Before');
      await keyAtFocus('Tab');
      equal([await one('checkbox', 'All toppings', EXACT), await focusedId()], ['toppings-all', 'toppings-all'], 'the focus after a second Tab');
      await keyAtFocus('Tab');
      equal([await one('checkbox', 'Cheese', EXACT), await focusedId()], ['toppings-option-cheese', 'toppings-option-cheese'], 'the focus after a third Tab');
    },
  },
  {
    name: 'Checkbox whose caller refuses the change stays unchecked after a click, Space or a press on its label',
    async run({ tap, mouseClickOn, pressText, keyAtFocus, ax, lastAction, text, equal }) {
      await tap('page-forms-cancel');
      await mouseClickOn('terms');
      equal([(await ax('terms')).states.checked ?? false, await lastAction()], [false, 'terms:true'], 'the checkbox named Accept the terms and the reported change after a click');
      await keyAtFocus(' ');
      equal([(await ax('terms')).states.checked ?? false, await text('forms-changes')], [false, '2'], 'the checkbox and the changes reported after Space');
      await pressText('Accept the terms');
      equal([(await ax('terms')).states.checked ?? false, await text('forms-changes')], [false, '3'], 'the checkbox and the changes reported after a press on its label');
    },
  },
  {
    name: 'Checkbox is described by its hint, then also by its error and invalid until checking it clears the error',
    async run({ tap, mouseClickOn, ax, attribute, findings, equal }) {
      await tap('page-forms');
      equal([(await ax('terms')).description, await attribute('terms', 'aria-invalid')], ['You must accept them to continue.', 'false'], 'the checkbox named Accept the terms at first');
      await tap('forms-continue');
      equal([(await ax('terms')).description, await attribute('terms', 'aria-invalid'), await attribute('terms', 'aria-describedby'), await attribute('terms-error', 'aria-live')], ['You must accept them to continue. Accept the terms to continue.', 'true', 'terms-hint terms-error', 'polite'], 'the checkbox after Continue while unchecked');
      equal(await findings(), [], 'findings with the error showing');
      await mouseClickOn('terms');
      equal([(await ax('terms')).description, await attribute('terms', 'aria-invalid')], ['You must accept them to continue.', 'false'], 'the checkbox once checking it clears the error');
    },
  },
  {
    name: 'Checkbox disabled stays checked and takes no focus from Tab, a click or its label',
    async run({ tap, mouseClickOn, pressText, focusNamed, keyFocused, ax, focusedId, lastAction, equal }) {
      await tap('page-checkbox-disabled');
      equal([(await ax('alerts')).states.checked, (await ax('alerts')).states.disabled], [true, true], 'the checkbox named Security alerts');
      await mouseClickOn('alerts');
      await pressText('Security alerts');
      equal([(await ax('alerts')).states.checked, await focusedId() === 'alerts', await lastAction()], [true, false, ''], 'the checkbox, whether it has focus, and the last action after a click on it and on its label');
      await focusNamed('button', 'Before');
      await keyFocused('disabled-before', 'Tab');
      equal(await focusedId(), 'folders-all', 'the focus after Tab from Before, past the disabled checkbox and the disabled group');
    },
  },
  {
    name: 'Checkbox group named Toppings is a group that starts on Cheese, and a click on an option adds its value in option order and reports it',
    async run({ tap, one, ax, mouseClickOn, lastAction, text, equal }) {
      await tap('page-forms');
      equal([await one('group', 'Toppings', EXACT), (await ax('toppings')).role], ['toppings', 'group'], 'the group named Toppings');
      const checked = async () => Promise.all(['Cheese', 'Mushrooms', 'Olives'].map(async (name) => (await ax(await one('checkbox', name, EXACT))).states.checked ?? false));
      equal(await checked(), [true, false, false], 'Cheese, Mushrooms and Olives at first');
      await mouseClickOn('toppings-option-olives');
      equal([await checked(), await lastAction()], [[true, false, true], 'toppings:cheese,olives'], 'the options and the reported value after a click on Olives');
      await mouseClickOn('toppings-option-mushrooms');
      equal(await lastAction(), 'toppings:cheese,mushrooms,olives', 'the reported value after a click on Mushrooms, in option order');
      await mouseClickOn('toppings-option-cheese');
      equal([await checked(), await lastAction()], [[false, true, true], 'toppings:mushrooms,olives'], 'the options and the reported value after a click on Cheese');
    },
  },
  {
    name: 'Checkbox group parent All toppings checks every option from a partly checked group, then unchecks them all',
    async run({ tap, ax, attribute, mouseClickOn, text, findings, equal }) {
      await tap('page-forms');
      const states = async () => Promise.all(['toppings-all', 'toppings-option-cheese', 'toppings-option-mushrooms', 'toppings-option-olives'].map(async (id) => (await ax(id)).states.checked ?? false));
      equal(await states(), [false, true, false, false], 'All toppings, Cheese, Mushrooms and Olives at first');
      await mouseClickOn('toppings-all');
      equal([await states(), await attribute('toppings-all', 'aria-checked'), await text('toppings-value')], [[true, true, true, true], 'true', 'cheese,mushrooms,olives'], 'the checkboxes, the aria-checked of All toppings and the group value after a click on All toppings');
      equal(await findings(), [], 'findings with every topping checked');
      await mouseClickOn('toppings-all');
      equal([await states(), await attribute('toppings-all', 'aria-checked'), await text('toppings-value')], [[false, false, false, false], 'false', ''], 'the checkboxes, the aria-checked of All toppings and the group value after a second click');
      await mouseClickOn('toppings-option-cheese');
      equal(await states(), [false, true, false, false], 'the checkboxes after a click on Cheese');
      await mouseClickOn('toppings-option-cheese');
      equal(await states(), [false, false, false, false], 'the checkboxes after a second click on Cheese');
    },
  },
  {
    name: 'Checkbox group parent All toppings is checked once every option is',
    async run({ tap, ax, attribute, mouseClickOn, equal }) {
      await tap('page-forms');
      await mouseClickOn('toppings-option-mushrooms');
      equal([(await ax('toppings-all')).states.checked ?? false, await attribute('toppings-all', 'aria-checked')], [false, 'false'], 'All toppings while two of three are checked');
      await mouseClickOn('toppings-option-olives');
      equal([(await ax('toppings-all')).states.checked, await attribute('toppings-all', 'aria-checked')], [true, 'true'], 'All toppings once Mushrooms and Olives are checked too');
    },
  },
  {
    name: 'Checkbox group parent All toppings is described by how many options are checked while partly checked, and by nothing once none or all are',
    async run({ tap, ax, attribute, mouseClickOn, text, exposed, visible, equal }) {
      await tap('page-forms');
      const summary = async () => [(await ax('toppings-all')).description ?? '', await attribute('toppings-all', 'aria-describedby'), await exposed('toppings-all-summary') ? await text('toppings-all-summary') : null];
      equal([...(await summary()), await visible('toppings-all-summary')], ['1 of 3 selected', 'toppings-all-summary', '1 of 3 selected', true], 'the description of All toppings, its aria-describedby and its visible summary with Cheese checked');
      await mouseClickOn('toppings-option-mushrooms');
      equal(await summary(), ['2 of 3 selected', 'toppings-all-summary', '2 of 3 selected'], 'the summary with Cheese and Mushrooms checked');
      await mouseClickOn('toppings-option-olives');
      equal(await summary(), ['', null, null], 'the summary with every topping checked');
      await mouseClickOn('toppings-all');
      equal(await summary(), ['', null, null], 'the summary with no topping checked');
    },
  },
  {
    name: 'Checkbox group parent summary counts a checked disabled option, and a group with no summary template has none while partly checked',
    async run({ tap, ax, mouseClickOn, text, exposed, equal }) {
      await tap('page-checkbox-disabled');
      equal([(await ax('folders-all')).description, await text('folders-all-summary')], ['1 of 3 synced', '1 of 3 synced'], 'the summary of Select all with only the disabled Desktop checked');
      await mouseClickOn('folders-option-documents');
      equal([(await ax('folders-all')).description, await text('folders-all-summary')], ['2 of 3 synced', '2 of 3 synced'], 'the summary of Select all with Desktop and Documents checked');
      equal([(await ax('backups-option-daily')).states.checked ?? false, (await ax('backups-option-weekly')).states.checked ?? false, (await ax('backups-all')).description ?? '', await exposed('backups-all-summary')], [true, false, '', false], 'Daily and Weekly, and the description and summary of All backups, partly checked with an empty summary template');
    },
  },
  {
    name: 'Checkbox group parent All toppings controls the options by ID',
    async run({ tap, attribute, equal }) {
      await tap('page-forms');
      equal([await attribute('toppings-all', 'aria-controls'), await attribute('toppings-option-cheese', 'aria-controls')], ['toppings-option-cheese toppings-option-mushrooms toppings-option-olives', ''], 'aria-controls on All toppings, and the empty one Contract writes on Cheese');
    },
  },
  {
    name: 'Checkbox group whose caller refuses a change keeps its checkboxes after a click on an option, its label or the parent',
    async run({ tap, ax, mouseClickOn, pressText, lastAction, text, equal }) {
      await tap('page-forms-toppings-cancel');
      const states = async () => Promise.all(['toppings-all', 'toppings-option-cheese', 'toppings-option-mushrooms', 'toppings-option-olives'].map(async (id) => (await ax(id)).states.checked ?? false));
      await mouseClickOn('toppings-option-olives');
      equal([await states(), await lastAction()], [[false, true, false, false], 'toppings:cheese,olives'], 'the checkboxes and the reported value after a click on Olives');
      await mouseClickOn('toppings-option-cheese');
      equal([await states(), await lastAction()], [[false, true, false, false], 'toppings:'], 'the checkboxes and the reported value after a click on Cheese');
      await pressText('Mushrooms');
      equal([await states(), await lastAction()], [[false, true, false, false], 'toppings:cheese,mushrooms'], 'the checkboxes and the reported value after a press on the label Mushrooms');
      await mouseClickOn('toppings-all');
      equal([await states(), await lastAction(), await text('toppings-value')], [[false, true, false, false], 'toppings:cheese,mushrooms,olives', 'cheese'], 'the checkboxes, the reported value and what the caller holds after a click on All toppings');
    },
  },
  {
    name: 'Checkbox group disabled marks every checkbox disabled and changes nothing on a click, a label press or the parent',
    async run({ tap, ax, attribute, mouseClickOn, pressText, lastAction, focusedId, findings, equal }) {
      await tap('page-checkbox-disabled');
      equal([(await ax('backups')).states.disabled ?? false, await attribute('backups', 'aria-disabled')], [true, 'true'], 'the group named Backups, disabled');
      equal([(await ax('folders')).states.disabled ?? false, await attribute('folders', 'aria-disabled')], [false, 'false'], 'the group named Sync folders, enabled');
      for (const id of ['backups-all', 'backups-option-daily', 'backups-option-weekly']) equal((await ax(id)).states.disabled, true, `${id}, disabled`);
      equal(await findings(), [], 'findings on the disabled checkboxes page');
      equal((await ax('backups')).description, 'Your plan sets these.', 'the group named Backups, described by its hint');
      await mouseClickOn('backups-option-weekly');
      await pressText('Daily');
      await mouseClickOn('backups-all');
      equal([(await ax('backups-option-daily')).states.checked, (await ax('backups-option-weekly')).states.checked ?? false, await lastAction(), ['backups-option-daily', 'backups-option-weekly', 'backups-all'].includes(await focusedId())], [true, false, '', false], 'Daily, Weekly, the last action and whether a checkbox has focus after a click on Weekly, the label Daily and All backups');
    },
  },
  {
    name: 'Checkbox group parent Select all checks and unchecks the enabled options and leaves the disabled Desktop as it is',
    async run({ tap, ax, mouseClickOn, text, equal }) {
      await tap('page-checkbox-disabled');
      equal([(await ax('folders-option-desktop')).states.disabled, (await ax('folders-option-desktop')).states.checked, (await ax('folders-option-desktop')).description], [true, true, 'Always synced.'], 'the disabled Desktop, checked and described');
      await mouseClickOn('folders-all');
      equal([(await ax('folders-all')).states.checked, await text('folders-value')], [true, 'desktop,documents,downloads'], 'Select all and the group value after a click on Select all');
      await mouseClickOn('folders-all');
      equal([(await ax('folders-all')).states.checked ?? false, await text('folders-value')], [false, 'desktop'], 'Select all and the group value after a second click, Desktop kept');
      await mouseClickOn('folders-option-documents');
      await mouseClickOn('folders-option-downloads');
      equal([(await ax('folders-all')).states.checked, await text('folders-value')], [true, 'desktop,documents,downloads'], 'Select all once Documents and Downloads are checked');
      await mouseClickOn('folders-all');
      equal(await text('folders-value'), 'desktop', 'the group value after Select all from all checked');
    },
  },
  {
    name: 'Checkbox group named Toppings exposes its parent and its options, with no findings',
    async run({ tap, one, ax, elements, findings, equal }) {
      await tap('page-forms');
      const group = await ax(await one('group', 'Toppings', EXACT));
      const all = await elements();
      const inside = (element) => { for (let at = all.find((other) => other.i === element.parent); at; at = all.find((other) => other.i === at.parent)) if (at.i === group.i) return true; return false; };
      equal(all.filter((element) => inside(element) && element.role === 'checkbox').map((element) => [element.name, element.states?.checked ?? false]), [['All toppings', false], ['Cheese', true], ['Mushrooms', false], ['Olives', false]], 'the checkboxes in the group named Toppings');
      equal([(await ax('toppings-option-olives')).description, (await ax('toppings-option-cheese')).description ?? ''], ['Kalamata.', ''], 'the description of Olives, and of Cheese, which has none');
      equal([(await ax(await one('checkbox', 'Accept the terms', EXACT))).role, (await ax('terms')).name], ['checkbox', 'Accept the terms'], 'the checkbox named Accept the terms');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Checkbox group whose option values look like its own IDs keeps every ID unique, its description, each name and each label press',
    async run({ tap, one, ax, pressText, focusedId, text, evaluate, equal }) {
      await tap('page-checkbox-tricky');
      equal(await evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((el) => el.id); return ids.filter((id, at) => ids.indexOf(id) !== at); })()`), [], 'IDs used more than once on the page');
      equal([await one('group', 'Tricky values', { exact: true }), (await ax('tricky')).description], ['tricky', "Values that look like the group's own IDs."], 'the group named Tricky values and its description');
      const options = [['', 'Empty value'], ['label', 'Label value'], ['hint', 'Hint value'], ['all', 'All value'], ['all-label', 'All-label value'], ['x', 'X value'], ['x-label', 'X-label value'], ['label-x', 'Label-x value'], ['option-x', 'Option-x value'], ['description-x', 'Description-x value']];
      equal(await evaluate(`document.querySelector('[data-testid="tricky-all"]').getAttribute('aria-controls').split(' ').map((id) => document.getElementById(id)?.getAttribute('aria-labelledby') ?? null)`), options.map(([value]) => `tricky-label-${value}`), 'the label of each checkbox the parent controls, by its aria-controls');
      equal([(await ax('tricky-option-x')).description, (await ax('tricky-option-x-label')).description], ['Plain.', 'Ends like a label.'], 'the descriptions of X value and X-label value');
      for (const [count, [value, name]] of options.entries()) {
        equal(await one('checkbox', name, { exact: true }), `tricky-option-${value}`, `the checkbox named ${name}`);
        await pressText(name);
        equal([await focusedId(), (await ax(`tricky-option-${value}`)).states.checked, (await text('tricky-value')).split(':')[0]], [`tricky-option-${value}`, true, String(count + 1)], `the focus, the checkbox named ${name} and the number of values after a press on its label`);
      }
    },
  },
  {
    name: 'Checkbox group value and parent state follow upstream\'s checkbox group over every press in the recorded corpus',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-checkbox-corpus');
      const answers = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="checkbox-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 4).join(';')).join('\n'))})`);
        const found = (await text('checkbox-answers')).split('\n');
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0].slice(0, 4).join(';'))}`);
        answers.push(...found);
      }
      equal(corpusMismatches(answers), [], `presses whose value, change or parent state differs from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Checkbox and checkbox group have no layout finding at the largest text size',
    async run({ tap, text, largestText, equal }) {
      await tap('page-forms');
      await tap('forms-continue');
      equal(await text('toppings-all-summary'), '1 of 3 selected', 'the summary of All toppings, shown');
      equal(await largestText('the forms page with the terms error and the toppings summary'), [], 'largest text size findings on the forms page');
    },
  },
  {
    name: 'Largest text size: the disabled checkboxes page has no layout finding',
    async run({ tap, largestText, equal }) {
      await tap('page-checkbox-disabled');
      equal(await largestText('the disabled checkboxes page'), [], 'largest text size findings on the disabled checkboxes page');
    },
  },
  {
    name: 'WebKit: checkbox and option labels toggle once per touch tap, mouse click and script click',
    engine: 'webkit',
    async run({ pageAt, checked, focusedId, tapOn, click, scriptClick, equal }) {
      for (const [how, options, press] of [['touch tap', { touch: true }, tapOn], ['mouse click', {}, click], ['script click', {}, scriptClick]]) {
        const page = await pageAt('page-forms', options);
        await press(page, 'terms-label');
        equal([await checked(page, 'terms'), await focusedId(page)], [true, 'terms'], `the checkbox named Accept the terms after a ${how} on its label`);
        await press(page, 'toppings-label-mushrooms');
        equal(await checked(page, 'toppings-option-mushrooms'), true, `the checkbox named Mushrooms after a ${how} on its label`);
        await press(page, 'toppings-label-mushrooms');
        equal(await checked(page, 'toppings-option-mushrooms'), false, `the checkbox named Mushrooms after a second ${how} on its label`);
      }
    },
  },
  {
    name: 'WebKit: checkbox and checkbox group whose callers refuse changes keep their state after a click and Space',
    engine: 'webkit',
    async run({ pageAt, checked, click, key, equal }) {
      const terms = await pageAt('page-forms-cancel');
      await click(terms, 'terms');
      equal(await checked(terms, 'terms'), false, 'the checkbox named Accept the terms after a click');
      await key(terms, ' ');
      equal(await checked(terms, 'terms'), false, 'the checkbox after Space');
      const toppings = await pageAt('page-forms-toppings-cancel');
      await click(toppings, 'toppings-option-olives');
      await click(toppings, 'toppings-all');
      equal([await checked(toppings, 'toppings-all'), await checked(toppings, 'toppings-option-cheese'), await checked(toppings, 'toppings-option-olives')], [false, true, false], 'All toppings, Cheese and Olives after a click on Olives and on All toppings');
    },
  },
  {
    name: 'WebKit: checkbox group parent All toppings checks every option, then unchecks them all',
    engine: 'webkit',
    async run({ pageAt, checked, click, equal }) {
      const page = await pageAt('page-forms');
      const states = () => Promise.all(['toppings-all', 'toppings-option-cheese', 'toppings-option-mushrooms', 'toppings-option-olives'].map((id) => checked(page, id)));
      await click(page, 'toppings-all');
      equal(await states(), [true, true, true, true], 'the checkboxes after a click on All toppings');
      await click(page, 'toppings-all');
      equal(await states(), [false, false, false, false], 'the checkboxes after a second click');
    },
  },
];
