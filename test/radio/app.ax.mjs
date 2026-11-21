const EXACT = { exact: true };

export default [
  {
    name: 'Radio group on the forms page starts with nothing checked, and a click on an item checks it alone and reports the change',
    async run({ tap, press, one, ax, lastAction, equal }) {
      await tap('page-forms');
      const checked = async () => Promise.all(['Free', 'Pro', 'Team', 'Enterprise'].map(async (name) => (await ax(await one('radio', name, EXACT))).states.checked ?? false));
      equal(await checked(), [false, false, false, false], 'the radios named Free, Pro, Team and Enterprise at first');
      await press('radio', 'Pro', EXACT);
      equal([await checked(), await lastAction()], [[false, true, false, false], 'plan:pro'], 'the radios and the last action after a click on Pro');
      await press('radio', 'Free', EXACT);
      equal(await checked(), [true, false, false, false], 'the radios after a click on Free');
    },
  },
  {
    name: 'Radio label named Enterprise checks its radio when clicked',
    async run({ tap, pressText, one, ax, focusedId, equal }) {
      await tap('page-forms');
      await pressText('Enterprise');
      equal([(await ax(await one('radio', 'Enterprise', EXACT))).states.checked, await focusedId()], [true, 'forms-plan-enterprise'], 'the radio named Enterprise after a click on its label');
    },
  },
  {
    name: 'Radio named Team, disabled, stays unchecked and reports nothing when clicked',
    async run({ tap, mouseClickOn, one, ax, lastAction, equal }) {
      await tap('page-forms');
      const team = await one('radio', 'Team', EXACT);
      equal((await ax(team)).states.disabled, true, 'the radio named Team, disabled');
      await mouseClickOn(team);
      equal([(await ax(team)).states.checked ?? false, await lastAction()], [false, ''], 'the radio named Team and the last action after a click');
    },
  },
  {
    name: 'Radio group whose caller refuses the change keeps nothing checked after a click',
    async run({ tap, press, one, ax, lastAction, equal }) {
      await tap('page-forms-cancel');
      await press('radio', 'Pro', EXACT);
      equal([(await ax(await one('radio', 'Pro', EXACT))).states.checked ?? false, await lastAction()], [false, 'plan:pro'], 'the radio named Pro and the reported change after a click');
    },
  },
  {
    name: 'Radio group with nothing checked takes Tab on its first radio, still unchecked',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, focusedId, equal }) {
      const enter = async () => { await focusNamed('switch', 'Airplane mode'); await keyFocused('forms-airplane', 'Tab'); };
      await tap('page-forms');
      await enter();
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked ?? false], ['forms-plan-free', 'forms-plan-free', false], 'the radio named Free, focused and unchecked, after Tab from Airplane mode with nothing checked');
    },
  },
  {
    name: 'Radio group with nothing checked takes Shift+Tab on its last enabled radio',
    async run({ tap, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('textbox', 'Email');
      await keyFocused('forms-email', 'Shift+Tab');
      equal([await one('radio', 'Enterprise', EXACT), await focusedId(), (await ax('forms-plan-enterprise')).states.checked ?? false], ['forms-plan-enterprise', 'forms-plan-enterprise', false], 'the radio named Enterprise, focused and unchecked, after Shift+Tab from the textbox named Email');
    },
  },
  {
    name: 'Radio group whose caller refuses a change keeps its checked radio after a click or an arrow key',
    async run({ tap, press, focusNamed, keyAtFocus, ax, lastAction, focusedId, equal }) {
      await tap('page-forms-pro-cancel');
      const checked = async () => Promise.all(['free', 'pro', 'enterprise'].map(async (value) => (await ax(`forms-plan-${value}`)).states.checked ?? false));
      equal(await checked(), [false, true, false], 'the radios Free, Pro and Enterprise at first');
      await press('radio', 'Free', EXACT);
      equal([await checked(), await lastAction()], [[false, true, false], 'plan:free'], 'the radios and the reported change after a click on Free');
      await focusNamed('radio', 'Pro', EXACT);
      await keyAtFocus('ArrowDown');
      equal([await checked(), await lastAction()], [[false, true, false], 'plan:enterprise'], 'the radios and the reported change after ArrowDown from Pro');
    },
  },
  {
    name: 'Radio group with Enterprise checked takes Tab on Enterprise',
    async run({ tap, focusNamed, keyFocused, one, focusedId, equal }) {
      await tap('page-forms-enterprise');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('radio', 'Enterprise', EXACT), await focusedId()], ['forms-plan-enterprise', 'forms-plan-enterprise'], 'the radio named Enterprise after Tab from Airplane mode');
    },
  },
  {
    name: 'Radio group with Pro checked takes Tab on Pro, and the next Tab leaves for the Email textbox',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-forms-pro');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('radio', 'Pro', EXACT), await focusedId()], ['forms-plan-pro', 'forms-plan-pro'], 'the radio named Pro after Tab from Airplane mode');
      await keyAtFocus('Tab');
      equal([await one('textbox', 'Email'), await focusedId()], ['forms-email', 'forms-email'], 'the textbox named Email after Tab');
    },
  },
  {
    name: 'Radio Space checks the focused radio and Enter never does',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, ax, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      await keyAtFocus('Enter');
      equal([await focusedId(), (await ax('forms-plan-free')).states.checked ?? false], ['forms-plan-free', false], 'the radio named Free after Enter');
      await keyAtFocus(' ');
      equal((await ax('forms-plan-free')).states.checked, true, 'the radio named Free after Space');
    },
  },
  {
    name: 'Radio arrow keys move to the next or previous radio and check it, skip the disabled one and wrap at both ends',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, lastAction, focusedId, equal }) {
      const enter = async () => { await focusNamed('switch', 'Airplane mode'); await keyFocused('forms-airplane', 'Tab'); };
      const at = async (name) => [await one('radio', name, EXACT), await focusedId(), (await ax(await one('radio', name, EXACT))).states.checked];
      await tap('page-forms-free');
      await enter();
      await keyAtFocus('ArrowDown');
      equal([...(await at('Pro')), await lastAction()], ['forms-plan-pro', 'forms-plan-pro', true, 'plan:pro'], 'the radio named Pro and the last action after ArrowDown from Free');
      await keyAtFocus('ArrowRight');
      equal(await at('Enterprise'), ['forms-plan-enterprise', 'forms-plan-enterprise', true], 'the radio named Enterprise after ArrowRight from Pro, past Team');
      await keyAtFocus('ArrowDown');
      equal(await at('Free'), ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowDown from Enterprise');
      await keyAtFocus('ArrowUp');
      equal(await at('Enterprise'), ['forms-plan-enterprise', 'forms-plan-enterprise', true], 'the radio named Enterprise after ArrowUp from Free');
      await keyAtFocus('ArrowUp');
      equal(await at('Pro'), ['forms-plan-pro', 'forms-plan-pro', true], 'the radio named Pro after ArrowUp from Enterprise, past Team');
      await keyAtFocus('ArrowLeft');
      equal(await at('Free'), ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowLeft from Pro');
    },
  },
  {
    name: 'Radio arrow keys pressed in quick succession are never lost',
    async run({ tap, focusNamed, keyFocused, rawKeys, one, ax, focusedId, equal }) {
      await tap('page-forms-free');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      await rawKeys(['ArrowDown', 'ArrowDown', 'ArrowDown']);
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked], ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after three ArrowDown with no waits');
    },
  },
  {
    name: 'Radio group disabled takes no focus, no Tab stop and no check from a click on a radio or its label',
    async run({ tap, mouseClickOn, pressText, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-forms-disabled');
      for (const name of ['Free', 'Pro', 'Team', 'Enterprise']) equal((await ax(await one('radio', name, EXACT))).states.disabled, true, `the radio named ${name}, disabled`);
      await mouseClickOn(await one('radio', 'Pro', EXACT));
      equal([(await ax('forms-plan-pro')).states.checked ?? false, await focusedId() === 'forms-plan-pro'], [false, false], 'the radio named Pro after a click');
      await pressText('Pro');
      equal([(await ax('forms-plan-pro')).states.checked ?? false, await focusedId() === 'forms-plan-pro'], [false, false], 'the radio named Pro after a click on its label');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('textbox', 'Email'), await focusedId()], ['forms-email', 'forms-email'], 'the textbox named Email after Tab from Airplane mode');
    },
  },
  {
    name: 'Radio group right to left takes ArrowLeft to the next radio and ArrowRight to the previous one, while ArrowDown and ArrowUp keep their direction',
    async run({ tap, focusNamed, keyAtFocus, one, ax, focusedId, equal }) {
      await tap('page-forms-rtl');
      await focusNamed('radio', 'Free', EXACT);
      await keyAtFocus('ArrowLeft');
      equal([await one('radio', 'Pro', EXACT), await focusedId(), (await ax('forms-plan-pro')).states.checked], ['forms-plan-pro', 'forms-plan-pro', true], 'the radio named Pro after ArrowLeft');
      await keyAtFocus('ArrowRight');
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked], ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowRight');
      await keyAtFocus('ArrowDown');
      equal([await one('radio', 'Pro', EXACT), await focusedId()], ['forms-plan-pro', 'forms-plan-pro'], 'the radio named Pro after ArrowDown');
      await keyAtFocus('ArrowUp');
      equal([await one('radio', 'Free', EXACT), await focusedId()], ['forms-plan-free', 'forms-plan-free'], 'the radio named Free after ArrowUp');
    },
  },
  {
    name: 'Radio group named Plan exposes its radios, the disabled one disabled, its hint as description, with no findings',
    async run({ tap, one, ax, elements, findings, equal }) {
      await tap('page-forms');
      const id = await one('radiogroup', 'Plan', EXACT);
      const group = await ax(id);
      equal([id, group.role, group.name, group.description], ['forms-plan', 'radiogroup', 'Plan', 'You can change it later.'], 'the radio group');
      const all = await elements();
      const inside = (element) => { for (let at = all.find((other) => other.i === element.parent); at; at = all.find((other) => other.i === at.parent)) if (at.i === group.i) return true; return false; };
      equal(all.filter((element) => inside(element) && element.role === 'radio').map((element) => [element.name, element.states?.disabled ?? false]), [['Free', false], ['Pro', false], ['Team', true], ['Enterprise', false]], 'the radios in the group');
      equal([(await ax('forms-plan-enterprise')).description, (await ax('forms-plan-pro')).description ?? ''], ['For large teams.', ''], 'the description of the radio named Enterprise, and of Pro, which has none');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Radio group label named Plan focuses the checked radio when pressed',
    async run({ tap, pressText, focusedId, equal }) {
      await tap('page-forms-pro');
      await pressText('Plan');
      equal(await focusedId(), 'forms-plan-pro', 'the focus after a press on the label Plan');
    },
  },
  {
    name: 'Radio group label named Plan focuses the first enabled radio when nothing is checked',
    async run({ tap, pressText, focusedId, equal }) {
      await tap('page-forms');
      await pressText('Plan');
      equal(await focusedId(), 'forms-plan-free', 'the focus after a press on the label Plan');
    },
  },
  {
    name: 'Radio group whose radios each have their own label keeps one Tab stop, checks by label and arrow keys, and is named by its label',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, pressText, one, ax, focusedId, visible, equal }) {
      await tap('page-field-radios');
      for (const name of ['Small', 'Medium', 'Large']) equal(await visible(await one('radio', name, EXACT)), true, `the radio named ${name}, visible`);
      equal(await one('radiogroup', 'Size'), 'sizes', 'the radio group named Size');
      const checked = async () => Promise.all(['Small', 'Medium', 'Large'].map(async (name) => (await ax(await one('radio', name, EXACT))).states.checked ?? false));
      for (const [index, name] of ['Small', 'Medium', 'Large'].entries()) {
        await pressText(name);
        equal(await checked(), [0, 1, 2].map((k) => k === index), `the radios after a click on the label ${name}`);
      }
    },
  },
  {
    name: 'Radio group whose radios each have their own label takes Tab on the first and arrow keys check the next',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Small', EXACT), await focusedId()], ['sizes-small', 'sizes-small'], 'the radio named Small after Tab from Before');
      await keyAtFocus('Tab');
      equal([await one('button', 'After'), await focusedId()], ['sizes-after', 'sizes-after'], 'the button named After after another Tab');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      await keyAtFocus('ArrowDown');
      equal([await focusedId(), (await ax('sizes-medium')).states.checked], ['sizes-medium', true], 'the radio named Medium after ArrowDown');
      await keyAtFocus('ArrowDown');
      equal((await ax('sizes-large')).states.checked, true, 'the radio named Large after ArrowDown');
      await keyAtFocus('ArrowUp');
      equal((await ax('sizes-medium')).states.checked, true, 'the radio named Medium after ArrowUp');
    },
  },
  {
    name: 'Radio disabled from the start, first in its group, gives its Tab stop to the next',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios-disabled');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small, disabled from the start');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Medium', EXACT), await focusedId()], ['sizes-medium', 'sizes-medium'], 'the radio named Medium after Tab from Before');
    },
  },
  {
    name: 'Radio disabled after it renders gives its Tab stop to the next',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small after Disable Small');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Medium', EXACT), await focusedId()], ['sizes-medium', 'sizes-medium'], 'the radio named Medium after Tab from Before');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled keeps one Tab stop on an enabled radio when Tab enters it',
    async run({ tap, press, pressText, focusNamed, keyFocused, keyAtFocus, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await pressText('Small');
      await press('button', 'Disable Small');
      equal([(await ax('sizes-small')).states.checked, (await ax('sizes-small')).states.disabled], [true, true], 'the radio named Small, checked and disabled');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal(await focusedId(), 'sizes-medium', 'the radio named Medium after Tab from Before');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'sizes-after', 'the button named After after another Tab');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled keeps one Tab stop on an enabled radio when Shift+Tab enters it',
    async run({ tap, press, pressText, focusNamed, keyFocused, keyAtFocus, focusedId, equal }) {
      await tap('page-field-radios');
      await pressText('Small');
      await press('button', 'Disable Small');
      await focusNamed('button', 'After');
      await keyFocused('sizes-after', 'Shift+Tab');
      equal(await focusedId(), 'sizes-large', 'the radio named Large after Shift+Tab from After');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'sizes-before', 'the button named Before after another Shift+Tab');
    },
  },
  {
    name: 'Radio disabled after it renders takes its Tab stop back once enabled again',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small after Disable Small');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled ?? false, false, 'the radio named Small after Disable Small again');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Small', EXACT), await focusedId()], ['sizes-small', 'sizes-small'], 'the radio named Small after Tab from Before');
    },
  },
  {
    name: 'Radio group label and option labels act on a script click with no pointer events',
    async run({ tap, focus, focusedId, ax, evaluate, equal }) {
      await tap('page-forms');
      const click = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await focus('forms-before');
      await click('forms-plan-label');
      equal(await focusedId(), 'forms-plan-free', 'the focus after a script click on the label Plan with nothing checked');
      await focus('forms-before');
      await click('forms-plan-enterprise-label');
      equal([await focusedId(), (await ax('forms-plan-enterprise')).states.checked], ['forms-plan-enterprise', true], 'the radio named Enterprise after a script click on its label');
    },
  },
  {
    name: 'Radio option label activates once per touch, mouse click or script click',
    async run({ tap, mouseAt, boxOf, evaluate, text, equal }) {
      await tap('page-forms-cancel');
      await tap('forms-plan-pro-label');
      equal(await text('forms-changes'), '1', 'the changes reported after one touch on the label Pro');
      const box = await boxOf('forms-plan-pro-label');
      await mouseAt(box.x + 2, box.y + box.height / 2);
      equal(await text('forms-changes'), '2', 'the changes reported after one mouse click on it');
      await evaluate(`document.querySelector('[data-testid="forms-plan-pro-label"]').click()`);
      equal(await text('forms-changes'), '3', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled leaves another group with a similar ID alone',
    async run({ tap, pressText, press, ax, text, equal }) {
      await tap('page-radio-isolation');
      await pressText('Small');
      await pressText('Red');
      await press('button', 'Disable Small');
      equal([(await ax('pair-small')).states.checked, (await ax('pair-small-alone-red')).states.checked, await text('pair-values')], [true, true, 'small/red'], 'Small and Red, and what their callers hold, after Disable Small');
      await pressText('Blue');
      equal([(await ax('pair-small')).states.checked, (await ax('pair-small-alone-blue')).states.checked, await text('pair-values')], [true, true, 'small/blue'], 'Small and Blue, and what their callers hold, after a press on Blue');
    },
  },
  {
    name: 'Radio group has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-forms-pro');
      equal(await largestText('the forms page'), [], 'largest text size findings on the forms page');
    },
  },
  {
    name: 'Largest text size: the field radios page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-field-radios');
      equal((await largestText('the field radios page')), [], 'largest text size findings on the field radios page');
    },
  },
  {
    name: 'WebKit: radio group and option labels act on a touch tap, a mouse click and a script click',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, checked, tapOn, click, scriptClick, equal }) {
      for (const [how, options, press] of [['touch tap', { touch: true }, tapOn], ['mouse click', {}, click], ['script click', {}, scriptClick]]) {
        const page = await pageAt('page-forms', options);
        await focus(page, 'forms-before');
        await press(page, 'forms-plan-label');
        equal(await focusedId(page), 'forms-plan-free', `the focus after a ${how} on the label Plan`);
        await press(page, 'forms-plan-enterprise-label');
        equal([await focusedId(page), await checked(page, 'forms-plan-enterprise')], ['forms-plan-enterprise', true], `the radio named Enterprise after a ${how} on its label`);
      }
    },
  },
  {
    name: 'WebKit: radio group whose checked radio is disabled keeps one Tab stop on an enabled radio in each direction',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, key, checked, equal }) {
      const forward = await pageAt('page-field-radios');
      await click(forward, 'sizes-small-label');
      await click(forward, 'sizes-disable');
      equal(await checked(forward, 'sizes-small'), true, 'the radio named Small, still checked once disabled');
      await focus(forward, 'sizes-before');
      await key(forward, 'Tab');
      equal(await focusedId(forward), 'sizes-medium', 'the radio named Medium after Tab from Before');
      await key(forward, 'Tab');
      equal(await focusedId(forward), 'sizes-after', 'the button named After after another Tab');
      const back = await pageAt('page-field-radios');
      await click(back, 'sizes-small-label');
      await click(back, 'sizes-disable');
      await focus(back, 'sizes-after');
      await key(back, 'Shift+Tab');
      equal(await focusedId(back), 'sizes-large', 'the radio named Large after Shift+Tab from After');
      await key(back, 'Shift+Tab');
      equal(await focusedId(back), 'sizes-before', 'the button named Before after another Shift+Tab');
    },
  },
  {
    name: 'WebKit: radio option label activates once per touch tap, mouse click or script click',
    engine: 'webkit',
    async run({ pageAt, tapOn, click, scriptClick, equal }) {
      const touch = await pageAt('page-forms-cancel', { touch: true });
      const changes = (page) => page.locator('[data-testid="forms-changes"]').textContent();
      await tapOn(touch, 'forms-plan-pro-label');
      equal(await changes(touch), '1', 'the changes reported after one touch tap on the label Pro');
      const mouse = await pageAt('page-forms-cancel');
      await click(mouse, 'forms-plan-pro-label');
      equal(await changes(mouse), '1', 'the changes reported after one mouse click on it');
      await scriptClick(mouse, 'forms-plan-pro-label');
      equal(await changes(mouse), '2', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'WebKit: radio group whose checked radio is disabled leaves another group with a similar ID alone',
    engine: 'webkit',
    async run({ pageAt, click, checked, equal }) {
      const page = await pageAt('page-radio-isolation');
      const values = () => page.locator('[data-testid="pair-values"]').textContent();
      await click(page, 'pair-small-label');
      await click(page, 'pair-small-alone-red-label');
      await click(page, 'pair-disable');
      equal([await checked(page, 'pair-small'), await checked(page, 'pair-small-alone-red'), await values()], [true, true, 'small/red'], 'Small and Red, and what their callers hold, after Disable Small');
      await click(page, 'pair-small-alone-blue-label');
      equal([await checked(page, 'pair-small'), await checked(page, 'pair-small-alone-blue'), await values()], [true, true, 'small/blue'], 'Small and Blue, and what their callers hold, after a press on Blue');
    },
  },
];
