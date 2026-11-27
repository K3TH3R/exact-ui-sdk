const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Alert Dialog named Delete project? is a modal alertdialog named by its heading, described by its message, with its actions in order',
    async run({ ax, one, press, text, attribute, equal, findings, elements }) {
      const trigger = () => one('button', 'Delete project');
      equal([(await trigger()), pick(await ax((await trigger())), ['role', 'name'])], ['open-project', { role: 'button', name: 'Delete project' }], 'the trigger');
      await press('button', 'Delete project');
      const id = () => one('alertdialog', 'Delete project?');
      const dialog = await ax((await id()));
      equal([(await id()), pick(dialog, ['role', 'name', 'description'])], ['project', { role: 'alertdialog', name: 'Delete project?', description: 'This permanently deletes the project and its files.' }], 'the alert dialog');
      equal(dialog.states.modal, true, 'modal');
      equal(await attribute((await id()), 'role'), 'alertdialog', 'the role attribute');
      equal(await attribute((await id()), 'aria-modal'), 'true', 'aria-modal');
      equal([(await ax('project-description')).role, await text('project-description')], ['paragraph', 'This permanently deletes the project and its files.'], 'the message role');
      equal(pick(await ax('project-title'), ['role', 'name']), { role: 'heading', name: 'Delete project?' }, 'the title');
      equal((await ax('project-title')).states.level, 2, 'the title level');
      equal([await one('button', 'Cancel'), pick(await ax('project-cancel'), ['role', 'name'])], ['project-cancel', { role: 'button', name: 'Cancel' }], 'the cancel action');
      equal([await one('button', 'Delete', EXACT), pick(await ax('project-confirm'), ['role', 'name'])], ['project-confirm', { role: 'button', name: 'Delete' }], 'the confirm action');
      const all = await elements();
      const own = (testId) => all.find((element) => element.testId === testId && element.via === 'self');
      const inside = (element) => {
        for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at.i === dialog.i) return true;
        return false;
      };
      const parts = ['project-title', 'project-description', 'project-cancel', 'project-confirm'].map(own);
      equal(parts.map((part) => Boolean(part) && inside(part)), [true, true, true, true], 'the parts inside the alert dialog');
      equal(parts.every(Boolean) && parts.map((part) => part.i).every((index, k, list) => k === 0 || list[k - 1] < index), true, 'the parts in order: heading, message, cancel, confirm');
      equal(await findings(), [], 'findings while open');
    },
  },
  {
    name: 'Alert Dialog leaves the accessibility tree and the page once Escape, Cancel or its action closes it, and the modal under it stays',
    async run({ ax, tap, keyFocused, exposed, visible, equal }) {
      const shown = async (testId) => [await exposed(testId), await visible(testId)];
      equal(await shown('review'), [false, false], 'the alert dialog before it opens');
      await tap('open');
      equal(await shown('review'), [true, true], 'the alert dialog once opened');
      await keyFocused('review-cancel', 'Escape');
      equal(await shown('review'), [false, false], 'the alert dialog after Escape');
      await tap('open');
      await tap('review-cancel');
      equal(await shown('review'), [false, false], 'the alert dialog after Cancel');
      await tap('open');
      await tap('review-confirm');
      equal(await shown('review'), [false, false], 'the alert dialog after its action');
      await tap('open-settings');
      await tap('open-nested');
      equal([...(await shown('nested')), ...(await shown('settings'))], [true, true, false, true], 'the nested alert dialog once opened, over the modal under it, which stays visible while the open one hides it from the tree');
      equal([pick(await ax('nested-cancel'), ['role', 'name']), pick(await ax('nested-confirm'), ['role', 'name'])], [{ role: 'button', name: 'Keep' }, { role: 'button', name: 'Delete' }], 'the nested alert dialog actions');
      await tap('nested-confirm');
      equal([...(await shown('nested')), ...(await shown('settings'))], [false, false, true, true], 'the nested alert dialog and the modal under it after its action');
    },
  },
  {
    name: 'Alert Dialog driven by role and name opens on Cancel, answers each button and Escape, and returns focus',
    async run({ press, focusNamed, keyFocused, exposed, visible, text, focusedId, equal }) {
      const shown = async (testId) => [await exposed(testId), await visible(testId)];
      await press('button', 'Review');
      equal([...(await shown('review')), await focusedId()], [true, true, 'review-cancel'], 'opened by the trigger named Review');
      await press('button', 'Continue');
      equal([...(await shown('review')), await text('dialog-last'), await focusedId()], [false, false, 'confirmed', 'open'], 'after the button named Continue');
      await press('button', 'Review');
      equal(await shown('review'), [true, true], 'opened a second time by the trigger named Review');
      await press('button', 'Cancel');
      equal([...(await shown('review')), await text('dialog-last'), await focusedId()], [false, false, 'declined', 'open'], 'after the button named Cancel');
      await press('button', 'Review');
      equal(await shown('review'), [true, true], 'opened a third time by the trigger named Review');
      await keyFocused('review-cancel', 'Escape');
      equal([...(await shown('review')), await text('cancels'), await focusedId()], [false, false, '2', 'open'], 'after Escape');
      await focusNamed('button', 'Review');
      await keyFocused('open', 'Enter');
      equal(await focusedId(), 'review-cancel', 'Enter on the focused trigger named Review');
      await keyFocused('review-cancel', 'Tab');
      equal(await focusedId(), 'review-confirm', 'Tab to the button named Continue');
      await keyFocused('review-confirm', 'Shift+Tab');
      equal(await focusedId(), 'review-cancel', 'Shift+Tab to the button named Cancel');
      await keyFocused('review-cancel', 'Enter');
      equal([...(await shown('review')), await text('cancels'), await focusedId()], [false, false, '3', 'open'], 'Enter on the button named Cancel');
      await press('button', 'Settings');
      await press('button', 'Delete account');
      equal([...(await shown('nested')), ...(await shown('settings')), await focusedId()], [true, true, false, true, 'nested-cancel'], 'the nested question opened by the button named Delete account, over the visible modal it hides from the tree');
      await press('button', 'Delete');
      equal([...(await shown('nested')), ...(await shown('settings')), await text('confirmations'), await focusedId()], [false, false, true, true, '2', 'open-nested'], 'after the nested button named Delete');
      await press('button', 'Ask after blur');
      equal(await focusedId(), 'nested-cancel', 'the nested question asked with nothing focused');
      await press('button', 'Delete');
      equal([...(await shown('settings')), await text('confirmations')], [true, true, '3'], 'after the button named Delete over a blurred dialog');
      await press('button', 'Done');
      await press('button', 'Open both dialogs');
      equal(await focusedId(), 'nested-cancel', 'the nested question opened with the dialog under it');
      await press('button', 'Delete');
      equal([...(await shown('settings')), await text('confirmations')], [true, true, '4'], 'after the button named Delete over a dialog opened with it');
    },
  },
  {
    name: 'Alert Dialog named Delete project? opens with focus on its least destructive action',
    async run({ press, one, visible, focusedId, equal }) {
      await press('button', 'Delete project');
      const alert = () => one('alertdialog', 'Delete project?');
      equal([(await alert()), await visible((await alert()))], ['project', true], 'the alert dialog named Delete project?, visible');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel, focused');
    },
  },
  {
    name: 'Alert Dialog opened by a DialogTrigger, which says it opens a dialog, opens on its least destructive action',
    async run({ one, attribute, press, visible, focusedId, equal }) {
      const trigger = await one('button', 'Open with a dialog trigger');
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded')], ['project-trigger', 'dialog', null], 'the trigger, its popup kind and its expanded state');
      await press('button', 'Open with a dialog trigger');
      const alert = await one('alertdialog', 'Delete project?');
      equal([alert, await visible(alert), await focusedId()], ['project', true, 'project-cancel'], 'the alert dialog, visible, with focus on Cancel');
    },
  },
  {
    name: 'Alert Dialog named Delete project? is described by its message',
    async run({ press, one, ax, equal }) {
      await press('button', 'Delete project');
      equal((await ax(await one('alertdialog', 'Delete project?'))).description, 'This permanently deletes the project and its files.', 'the description of the alert dialog named Delete project?');
    },
  },
  {
    name: 'Alert Dialog named Delete project? stays open after a press outside it',
    async run({ press, one, visible, mouseClickAt, wait, equal }) {
      await press('button', 'Delete project');
      const alert = () => one('alertdialog', 'Delete project?');
      equal(await visible((await alert())), true, 'the alert dialog named Delete project? once opened');
      await mouseClickAt(5, 5);
      await wait(100);
      equal([await one('alertdialog', 'Delete project?'), await visible((await alert()))], ['project', true], 'the alert dialog named Delete project? after a press at 5, 5');
    },
  },
  {
    name: 'Alert Dialog named Delete project? closes on Escape and returns focus to its trigger',
    async run({ focusNamed, keyFocused, one, named, visible, focusedId, equal }) {
      await focusNamed('button', 'Delete project');
      await keyFocused('open-project', 'Enter');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Enter on the trigger');
      await keyFocused('project-cancel', 'Escape');
      equal([await named('alertdialog', 'Delete project?'), await visible('project')], [[], false], 'the alert dialog named Delete project? after Escape');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after Escape');
    },
  },
  {
    name: 'Alert Dialog named Delete project? cycles Tab between its actions',
    async run({ press, keyFocused, one, focusedId, equal }) {
      await press('button', 'Delete project');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel once opened');
      await keyFocused('project-cancel', 'Tab');
      equal([await one('button', 'Delete', EXACT), await focusedId()], ['project-confirm', 'project-confirm'], 'the button named exactly Delete after Tab');
      await keyFocused('project-confirm', 'Tab');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after another Tab');
    },
  },
  {
    name: 'Alert Dialog named Delete project? reports its action and closes',
    async run({ press, one, named, visible, lastAction, focusedId, equal }) {
      await press('button', 'Delete project');
      await press('button', 'Delete', EXACT);
      equal([await named('alertdialog', 'Delete project?'), await visible('project')], [[], false], 'the alert dialog named Delete project? after the button named exactly Delete');
      equal(await lastAction(), 'delete', 'the last action after the button named exactly Delete');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after the action');
    },
  },
  {
    name: 'Alert Dialog named Delete project? used from the keyboard moves focus through its actions and back to its trigger',
    async run({ focusNamed, keyFocused, one, focusedId, equal }) {
      await focusNamed('button', 'Delete project');
      await keyFocused('open-project', 'Enter');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Enter on the trigger');
      await keyFocused('project-cancel', 'Tab');
      equal([await one('button', 'Delete', EXACT), await focusedId()], ['project-confirm', 'project-confirm'], 'the button named exactly Delete after Tab');
      await keyFocused('project-confirm', 'Shift+Tab');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Shift+Tab');
      await keyFocused('project-cancel', 'Enter');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after Enter on Cancel');
    },
  },
  {
    name: 'Alert Dialog has no layout finding at the largest text size',
    async run({ tap, focus, keyAtFocus, largestText, equal }) {
      await tap('open');
      equal(await largestText('the alert dialog Continue?'), [], 'largest text size findings with the alert dialog Continue? open');
      await keyAtFocus('Escape');
      await tap('open-project');
      equal(await largestText('the alert dialog Delete project?'), [], 'largest text size findings with the alert dialog Delete project? open');
    },
  },
];
