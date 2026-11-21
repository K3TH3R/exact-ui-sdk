const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Label on the label page names an input, a slider with its value, a radio group and its checked radio, a disabled radio group and an input rendered later',
    async run({ ax, pressText, press, named, tap, one, visible, focusedId, value, attribute, equal }) {
      await tap('page-label');
      equal(pick(await ax('label-email'), ['role', 'name']), { role: 'textbox', name: 'Email' }, 'the input');
      equal(await attribute('label-email-label', 'id'), 'label-email-label', 'the label id');
      await pressText('Email');
      const email = () => one('textbox', 'Email');
      equal([(await email()), await focusedId()], ['label-email', 'label-email'], 'the textbox named Email after a press on its label');
      equal(pick(await ax('volume'), ['role', 'name', 'value']), { role: 'slider', name: 'Volume', value: '40' }, 'the slider');
      await pressText('Volume');
      const slider = () => one('slider', 'Volume');
      equal([(await slider()), await focusedId()], ['volume', 'volume'], 'the slider named Volume after a press on its label');
      equal([(await ax((await slider()))).value, await value((await slider()))], ['40', '40'], 'the slider value after the press on its label');
      equal(pick(await ax('plan-group'), ['role', 'name']), { role: 'radiogroup', name: 'Plan' }, 'the radio group');
      const plan = () => one('radiogroup', 'Plan');
      equal([(await plan()), await visible((await plan()))], ['plan-group', true], 'the one radio group named Plan, visible');
      await pressText('Plan');
      const pro = () => one('radio', 'Pro');
      equal([(await pro()), await focusedId()], ['plan-pro', 'plan-pro'], 'the radio named Pro after a press on the Plan label');
      equal(pick(await ax('region-group'), ['role', 'name']), { role: 'radiogroup', name: 'Region' }, 'the disabled radio group');
      const region = () => one('radiogroup', 'Region');
      equal([(await region()), await visible((await region()))], ['region-group', true], 'the one radio group named Region, visible');
      await pressText('Region');
      const east = () => one('radio', 'East');
      equal([(await east()), await focusedId()], ['region-east', 'plan-pro'], 'the radio named East after a press on the Region label, with focus left where it was');
      equal((await ax('region-east')).states.disabled, true, 'the disabled group\'s radio');
      equal(pick(await ax('plan-pro'), ['role', 'name']), { role: 'radio', name: 'Pro' }, 'the checked radio');
      equal(await named('textbox', 'Quantity'), [], 'no textbox named Quantity before the button named Show quantity');
      await press('button', 'Show quantity');
      await pressText('Quantity');
      const quantity = () => one('textbox', 'Quantity');
      equal([(await quantity()), await focusedId()], ['quantity', 'quantity'], 'the textbox named Quantity after the button named Show quantity and a press on its label');
    },
  },
  {
    name: 'Label text is not selected by a double click',
    async run({ tap, doubleClickText, selection, equal }) {
      await tap('page-label');
      await doubleClickText('Plan');
      equal(await selection(), '', 'the selection after a double click on the label');
    },
  },
  {
    name: 'Largest text size: the label page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-label');
      equal((await largestText('the label page')), [], 'largest text size findings on the label page');
    },
  },
];
