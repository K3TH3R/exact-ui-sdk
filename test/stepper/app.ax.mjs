const EXACT = { exact: true };

const trigger = (value) => `checkout-trigger-${value}`;
const panel = (value) => `checkout-panel-${value}`;
const tabStops = (evaluate) =>
  evaluate(`[...document.querySelectorAll('[data-testid="checkout-list"] [tabindex="0"]')].map((el) => el.dataset.testid)`);

export default [
  {
    name: 'Stepper renders a group named Checkout with a list of four step buttons named by title, described by description, with Address current and its panel shown',
    async run({ tap, one, named, ax, attribute, visible, exposed, equal }) {
      await tap('page-stepper');
      equal(await one('group', 'Checkout', EXACT), 'checkout', 'the stepper group named Checkout');
      equal(await named('listitem', ''), ['checkout-item-address', 'checkout-item-shipping', 'checkout-item-payment', 'checkout-item-review'], 'the four step list items');
      const address = await ax(trigger('address'));
      equal([address?.role, address?.name, address?.description], ['button', 'Address', 'Where it ships'], 'the Address trigger role, accessible name, and accessible description');
      equal(await attribute(trigger('address'), 'aria-current'), 'step', 'aria-current on Address');
      for (const value of ['shipping', 'payment', 'review']) {
        equal(await attribute(trigger(value), 'aria-current'), null, `aria-current on ${value}`);
      }
      equal([await attribute(trigger('address'), 'aria-labelledby'), await attribute(trigger('address'), 'aria-describedby')], ['checkout-title-address', 'checkout-description-address'], 'aria-labelledby and aria-describedby on Address');
      equal(await visible(panel('address')), true, 'the Address panel shown');
      equal(await one('group', 'Address', EXACT), panel('address'), 'the Address panel named by its title');
      for (const value of ['shipping', 'payment', 'review']) {
        equal(await exposed(panel(value)), false, `the ${value} panel not mounted when keepMounted is false`);
      }
      for (const value of ['address', 'shipping', 'payment', 'review']) {
        equal(await attribute(`checkout-indicator-${value}`, 'aria-hidden'), 'true', `indicator for ${value} hidden from AT`);
        equal(await exposed(`checkout-indicator-${value}`), false, `indicator for ${value} absent from AX tree`);
      }
      for (const value of ['address', 'shipping', 'payment']) {
        equal(await attribute(`checkout-separator-${value}`, 'aria-hidden'), 'true', `separator after ${value} hidden from AT`);
        equal(await exposed(`checkout-separator-${value}`), false, `separator after ${value} absent from AX tree`);
      }
      equal(await attribute('checkout-separator-review', 'aria-hidden'), null, 'no separator after the last step');
    },
  },
  {
    name: 'Stepper keeps a single Tab stop on the current step, then moves Tab out of the list to Back',
    async run({ tap, focusNamed, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-stepper');
      equal(await tabStops(evaluate), [trigger('address')], 'only the current step holds tabindex=0');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), trigger('address'), 'Tab from Before lands on Address');
      await keyAtPage('Tab');
      equal(await focusedId(), 'checkout-previous', 'next Tab leaves the list to Back');
    },
  },
  {
    name: 'Stepper arrow keys move focus across every step including unreachable ones, wrap with loop=true, and Home/End jump to ends',
    async run({ tap, focusNamed, keyAtPage, keyAtFocus, attribute, focusedId, equal }) {
      await tap('page-stepper');
      await focusNamed('button', 'Address', EXACT);
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('shipping'), 'ArrowRight moves focus to Shipping');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('payment'), 'ArrowRight moves focus to unreachable Payment');
      equal(await attribute(trigger('payment'), 'aria-disabled'), 'true', 'Payment exposes aria-disabled="true"');
      await keyAtFocus('Enter');
      equal(await attribute(trigger('address'), 'aria-current'), 'step', 'Enter on unreachable Payment keeps Address current');
      await keyAtFocus(' ');
      equal(await attribute(trigger('address'), 'aria-current'), 'step', 'Space on unreachable Payment keeps Address current');
      await keyAtPage('End');
      equal(await focusedId(), trigger('review'), 'End focuses Review');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('address'), 'ArrowRight from last step wraps to Address when loop=true');
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), trigger('review'), 'ArrowLeft from first step wraps to Review when loop=true');
      await keyAtPage('Home');
      equal(await focusedId(), trigger('address'), 'Home focuses Address');
      await keyAtPage('ArrowDown');
      await keyAtPage('ArrowUp');
      equal(await focusedId(), trigger('address'), 'horizontal stepper ignores ArrowDown and ArrowUp');
      await keyAtPage('Alt+ArrowRight');
      equal(await focusedId(), trigger('address'), 'modified Alt+ArrowRight leaves focus unchanged');
    },
  },
  {
    name: 'Stepper with loop=false stops roving focus at the first and last steps',
    async run({ tap, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-stepper-no-loop');
      await focusNamed('button', 'Address', EXACT);
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), trigger('address'), 'ArrowLeft at first step stops at Address when loop=false');
      await keyAtPage('End');
      equal(await focusedId(), trigger('review'), 'End focuses Review');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('review'), 'ArrowRight at last step stops at Review when loop=false');
    },
  },
  {
    name: 'Stepper activates a reachable step on click, Enter, and Space, updates its panel, and reports item-press',
    async run({ tap, press, focusNamed, keyAtPage, keyAtFocus, attribute, visible, text, equal }) {
      await tap('page-stepper');
      await press('button', 'Shipping', EXACT);
      equal([await attribute(trigger('shipping'), 'aria-current'), await attribute(trigger('address'), 'aria-current')], ['step', null], 'Shipping becomes current after click');
      equal([await visible(panel('shipping')), await text('shipping-form-text'), await text('changes')], [true, 'Shipping form', 'shipping:item-press'], 'Shipping panel shown and item-press reported');
      await keyAtPage('ArrowRight');
      await keyAtFocus('Enter');
      equal([await attribute(trigger('payment'), 'aria-current'), await visible(panel('payment'))], ['step', true], 'Enter activates reachable Payment');
      await keyAtPage('ArrowRight');
      await keyAtFocus(' ');
      equal([await attribute(trigger('review'), 'aria-current'), await visible(panel('review'))], ['step', true], 'Space activates reachable Review');
      equal(await text('changes'), 'shipping:item-press payment:item-press review:item-press', 'recorded item-press changes');
    },
  },
  {
    name: 'Stepper in linear mode keeps out-of-reach steps aria-disabled and ignores clicking them',
    async run({ tap, mouseClickOn, attribute, text, equal }) {
      await tap('page-stepper');
      equal([await attribute(trigger('shipping'), 'aria-disabled'), await attribute(trigger('payment'), 'aria-disabled'), await attribute(trigger('review'), 'aria-disabled')], ['false', 'true', 'true'], 'reachability in linear mode at step 1');
      await mouseClickOn(trigger('payment'));
      equal([await attribute(trigger('address'), 'aria-current'), await text('changes')], ['step', ''], 'clicking unreachable Payment does nothing');
    },
  },
  {
    name: 'Stepper Next and Back move step by step, report next-press and previous-press, disable at ends, and update the Tab stop',
    async run({ tap, press, focusNamed, keyAtPage, attribute, focusedId, text, equal }) {
      await tap('page-stepper');
      equal([await attribute('checkout-previous', 'aria-disabled'), await attribute('checkout-next', 'aria-disabled')], ['true', 'false'], 'Back disabled and Next enabled on step 1');
      await press('button', 'Back', EXACT);
      equal([await attribute(trigger('address'), 'aria-current'), await text('changes')], ['step', ''], 'pressing disabled Back does nothing');
      for (const value of ['shipping', 'payment', 'review']) {
        await press('button', 'Next', EXACT);
        equal(await attribute(trigger(value), 'aria-current'), 'step', `Next advances to ${value}`);
      }
      equal([await attribute('checkout-previous', 'aria-disabled'), await attribute('checkout-next', 'aria-disabled')], ['false', 'true'], 'Back enabled and Next disabled on last step');
      await press('button', 'Next', EXACT);
      equal(await attribute(trigger('review'), 'aria-current'), 'step', 'pressing disabled Next at last step does nothing');
      await press('button', 'Back', EXACT);
      equal(await attribute(trigger('payment'), 'aria-current'), 'step', 'Back returns to Payment');
      equal(await text('changes'), 'shipping:next-press payment:next-press review:next-press payment:previous-press', 'reported next-press and previous-press changes');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), trigger('payment'), 'after Next/Back, Tab from Before lands on the new current step');
    },
  },
  {
    name: 'Stepper external navigation respects stepperReachable and caller refusal keeps the current step',
    async run({ tap, press, attribute, text, equal }) {
      await tap('page-stepper');
      await press('button', 'Go to Review', EXACT);
      equal(await attribute(trigger('address'), 'aria-current'), 'step', 'Go to Review blocked while Review is out of reach');
      await press('button', 'Next', EXACT);
      await press('button', 'Next', EXACT);
      await press('button', 'Go to Review', EXACT);
      equal(await attribute(trigger('review'), 'aria-current'), 'step', 'Go to Review succeeds once Payment is current');
      await tap('stepper-back');
      await tap('page-stepper-cancel');
      await press('button', 'Shipping', EXACT);
      equal([await attribute(trigger('address'), 'aria-current'), await text('changes')], ['step', ''], 'refused step change keeps Address current');
    },
  },
  {
    name: 'Stepper in linear mode lets people jump past explicitly completed steps and skips disabled steps with Next and Back',
    async run({ tap, press, attribute, equal }) {
      await tap('page-stepper-completed');
      equal([await attribute(trigger('payment'), 'aria-disabled'), await attribute(trigger('review'), 'aria-disabled')], ['false', 'true'], 'Payment is reachable past completed Shipping while Review remains blocked');
      await press('button', 'Payment', EXACT);
      equal(await attribute(trigger('payment'), 'aria-current'), 'step', 'clicking Payment succeeds when Shipping is completed');
      await tap('stepper-back');
      await tap('page-stepper-disabled-skip');
      equal([await attribute(trigger('shipping'), 'aria-disabled'), await attribute(trigger('payment'), 'aria-disabled')], ['true', 'false'], 'disabled Shipping is unreachable and Payment is reachable past it');
      await press('button', 'Next', EXACT);
      equal(await attribute(trigger('payment'), 'aria-current'), 'step', 'Next skips disabled Shipping to Payment');
      await press('button', 'Back', EXACT);
      equal(await attribute(trigger('address'), 'aria-current'), 'step', 'Back skips disabled Shipping to Address');
    },
  },
  {
    name: 'Stepper with linear=false reaches any non-disabled step while keeping disabled steps unreachable and skipped by Next/Back',
    async run({ tap, press, mouseClickOn, attribute, equal }) {
      await tap('page-stepper-free');
      equal([await attribute(trigger('payment'), 'aria-disabled'), await attribute(trigger('review'), 'aria-disabled')], ['true', 'false'], 'disabled Payment blocked and Review reachable in non-linear mode');
      await press('button', 'Review', EXACT);
      equal(await attribute(trigger('review'), 'aria-current'), 'step', 'non-linear mode jumps straight to Review');
      await mouseClickOn(trigger('payment'));
      equal(await attribute(trigger('review'), 'aria-current'), 'step', 'clicking disabled Payment does nothing');
      await press('button', 'Back', EXACT);
      equal(await attribute(trigger('shipping'), 'aria-current'), 'step', 'Back from Review skips disabled Payment to Shipping');
      await press('button', 'Next', EXACT);
      equal(await attribute(trigger('review'), 'aria-current'), 'step', 'Next from Shipping skips disabled Payment to Review');
    },
  },
  {
    name: 'Stepper in vertical orientation moves focus with ArrowDown and ArrowUp and ignores ArrowLeft and ArrowRight',
    async run({ tap, focusNamed, keyAtPage, focusedId, attribute, equal }) {
      await tap('page-stepper-vertical');
      equal(await attribute(trigger('shipping'), 'aria-current'), 'step', 'vertical stepper starts on Shipping');
      await focusNamed('button', 'Shipping', EXACT);
      await keyAtPage('ArrowUp');
      equal(await focusedId(), trigger('address'), 'ArrowUp moves to Address');
      await keyAtPage('ArrowDown');
      equal(await focusedId(), trigger('shipping'), 'ArrowDown moves to Shipping');
      await keyAtPage('ArrowLeft');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('shipping'), 'vertical stepper ignores ArrowLeft and ArrowRight');
    },
  },
  {
    name: 'Stepper in RTL swaps ArrowLeft and ArrowRight in horizontal mode and keeps ArrowUp/ArrowDown in vertical mode',
    async run({ tap, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-stepper-rtl');
      await focusNamed('button', 'Address', EXACT);
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), trigger('shipping'), 'ArrowLeft moves forward to Shipping in horizontal RTL');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), trigger('address'), 'ArrowRight moves back to Address in horizontal RTL');
      await tap('stepper-back');
      await tap('page-stepper-vertical-rtl');
      await focusNamed('button', 'Address', EXACT);
      await keyAtPage('ArrowDown');
      equal(await focusedId(), trigger('shipping'), 'ArrowDown moves forward to Shipping in vertical RTL');
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), trigger('shipping'), 'ArrowLeft does nothing in vertical RTL');
    },
  },
  {
    name: 'StepperPanel with keepMounted=true hides inactive panels from view and Tab order while preserving typed input state',
    async run({ tap, press, type, value, visible, exposed, count, focusNamed, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-stepper-keep-mounted');
      equal(await count('[data-testid^="checkout-panel-"]'), 4, 'all four panels are mounted when keepMounted=true');
      await type('address-note', '42 Maple Street');
      await evaluate(`window.__stepperInput = document.querySelector('[data-testid="address-note"]')`);
      await press('button', 'Next', EXACT);
      equal([await visible(panel('address')), await exposed(panel('address')), await visible(panel('shipping'))], [false, false, true], 'Address panel hidden from view and AX tree while Shipping panel is shown');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), trigger('shipping'), 'Tab lands on current Shipping step');
      await keyAtPage('Tab');
      equal(await focusedId(), 'checkout-previous', 'Tab skips hidden kept-mounted Address input and moves to Back');
      await press('button', 'Back', EXACT);
      equal([await visible(panel('address')), await value('address-note'), await evaluate(`document.querySelector('[data-testid="address-note"]') === window.__stepperInput`)], [true, '42 Maple Street', true], 'Address panel returns with the same DOM input and preserved text');
    },
  },
  {
    name: 'Stepper handles step values with spaces and percent signs cleanly in ID references',
    async run({ tap, evaluate, press, equal }) {
      await tap('page-stepper-ids');
      const refs = () =>
        evaluate(`[...document.querySelectorAll('[data-testid^="spaced-trigger-"]')].map((btn) => {
          const titleId = btn.getAttribute('aria-labelledby');
          const descId = btn.getAttribute('aria-describedby');
          return [btn.id, /\\s/.test(btn.id), Boolean(titleId && document.getElementById(titleId)), descId ? Boolean(document.getElementById(descId)) : null];
        })`);
      equal(await refs(), [
        ['spaced-trigger-step%201', false, true, true],
        ['spaced-trigger-100%25', false, true, true],
        ['spaced-trigger-plain', false, true, null],
      ], 'each trigger ID has no whitespace and points to live title/description elements');
      await press('button', 'Full step', EXACT);
      const panelRef = await evaluate(`(() => { const p = document.querySelector('[data-testid="spaced-panel-100%25"]'); return p ? [p.id, document.getElementById(p.getAttribute('aria-labelledby'))?.textContent] : null; })()`);
      equal(panelRef, ['spaced-panel-100%25', 'Full step'], 'panel ID and aria-labelledby resolve cleanly for 100%');
    },
  },
  {
    name: 'Stepper moves focus to the current step trigger when a focused field leaves with its panel, and leaves focus alone when outside',
    async run({ tap, focus, keyAtFocus, press, focusedId, visible, equal }) {
      await tap('page-stepper-focus-recovery');
      await focus('recovery-note');
      await keyAtFocus('Enter');
      equal(await visible('recovery-shipping-text'), true, 'submitting the field advances to Shipping');
      equal(await focusedId(), trigger('shipping'), 'focus moves to the new current step trigger when the focused field leaves with its panel');
      await tap('stepper-back');
      await tap('page-stepper-focus-recovery');
      await focus('recovery-outside');
      await press('button', 'Outside advance', EXACT);
      equal(await visible('recovery-shipping-text'), true, 'Outside advance moves to Shipping');
      equal(await focusedId(), 'recovery-outside', 'focus stays on Outside advance when the leaving panel did not hold focus');
    },
  },
  {
    name: 'Stepper has zero accessibility findings across horizontal, vertical, RTL, non-linear, and keepMounted configurations',
    async run({ tap, findings, equal }) {
      for (const page of ['page-stepper', 'page-stepper-vertical', 'page-stepper-free', 'page-stepper-rtl', 'page-stepper-keep-mounted']) {
        await tap(page);
        equal(await findings(), [], `findings on ${page}`);
        await tap('stepper-back');
      }
    },
  },
  {
    name: 'Stepper has zero layout findings at the largest text size in horizontal and vertical layouts',
    async run({ tap, largestText, equal }) {
      await tap('page-stepper');
      equal(await largestText('horizontal stepper'), [], 'largest text size findings on horizontal stepper');
      await tap('stepper-back');
      await tap('page-stepper-vertical');
      equal(await largestText('vertical stepper'), [], 'largest text size findings on vertical stepper');
    },
  },
  {
    name: 'WebKit: Stepper moves focus with arrows, focuses clicked reachable steps, activates via Enter/Space, ignores unreachable steps, and advances via Next/Back',
    engine: 'webkit',
    async run({ pageAt, focus, click, key, focusedId, equal }) {
      const page = await pageAt('page-stepper');
      const currentStep = () => page.locator('[aria-current="step"]').getAttribute('data-testid');
      await focus(page, trigger('address'));
      await key(page, 'ArrowRight');
      equal([await focusedId(page), await currentStep()], [trigger('shipping'), trigger('address')], 'ArrowRight moves focus to Shipping without changing current');
      await key(page, 'Enter');
      equal([await focusedId(page), await currentStep()], [trigger('shipping'), trigger('shipping')], 'Enter activates Shipping');
      await key(page, 'ArrowRight');
      await key(page, ' ');
      equal([await focusedId(page), await currentStep()], [trigger('payment'), trigger('payment')], 'Space activates Payment');
      await click(page, trigger('address'));
      equal([await focusedId(page), await currentStep()], [trigger('address'), trigger('address')], 'clicking Address focuses it and makes it current in WebKit');
      await click(page, trigger('review'), { force: true });
      equal(await currentStep(), trigger('address'), 'clicking unreachable Review does nothing in WebKit');
      await click(page, 'checkout-next');
      equal(await currentStep(), trigger('shipping'), 'clicking Next advances to Shipping in WebKit');
      await click(page, 'checkout-previous');
      equal(await currentStep(), trigger('address'), 'clicking Back returns to Address in WebKit');
    },
  },
  {
    name: 'WebKit: Stepper RTL reverses horizontal arrows and keepMounted preserves typed input across step switches',
    engine: 'webkit',
    async run({ pageAt, focus, click, key, focusedId, equal }) {
      const rtlPage = await pageAt('page-stepper-rtl');
      await focus(rtlPage, trigger('address'));
      await key(rtlPage, 'ArrowLeft');
      equal(await focusedId(rtlPage), trigger('shipping'), 'ArrowLeft moves forward in WebKit RTL');
      await key(rtlPage, 'ArrowRight');
      equal(await focusedId(rtlPage), trigger('address'), 'ArrowRight moves back in WebKit RTL');

      const keepPage = await pageAt('page-stepper-keep-mounted');
      await keepPage.locator('[data-testid="address-note"]').fill('99 Ocean Ave');
      await click(keepPage, 'checkout-next');
      equal(await keepPage.locator('[data-testid="checkout-panel-address"]').isVisible(), false, 'Address panel hidden in WebKit');
      await click(keepPage, 'checkout-previous');
      equal(await keepPage.locator('[data-testid="address-note"]').inputValue(), '99 Ocean Ave', 'Address input text preserved in WebKit');
    },
  },
];
