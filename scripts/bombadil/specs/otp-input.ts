import { always } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

import {
  createSdkActions,
  hasAccessibleName,
  isElementVisible,
  KEY_CODES,
} from '../helpers.ts';

export {
  ariaRefsValid,
  domNodesBounded,
  expandedTargetsVisible,
  noConsoleErrors,
  noDuplicateIds,
  noFocusOnHiddenOrInert,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
  openDialogsAreInteractive,
  pageRendersContent,
} from '../sdk-base.ts';

export const otpActions = createSdkActions({
  pageButtonPattern: /^page-otp-input/,
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Backspace,
    KEY_CODES.ArrowLeft,
    KEY_CODES.ArrowRight,
    KEY_CODES.Home,
    KEY_CODES.End,
    KEY_CODES.Enter,
    KEY_CODES.Escape,
  ],
  textPatterns: ['[0-9]{1,8}', '[0-9]{3}-[0-9]{3}', '[0-9]{2} [0-9]{2} [0-9]{2}', '[A-Za-z]{1,6}', '[A-Za-z0-9]{1,8}', '[!@#?]{1,4}'],
});

const otpState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const inputs = Array.from(doc.querySelectorAll('input[autocomplete="one-time-code"]')).filter(
    (el): el is HTMLInputElement => el.tagName === 'INPUT' && isElementVisible(win, el),
  );

  const checks = inputs.map((input) => {
    const wrapper = input.parentElement;
    const slotRow = wrapper?.firstElementChild ?? null;
    const slots = slotRow ? Array.from(slotRow.children) : [];
    const slotText = slots.map((slot) => slot.textContent ?? '').join('');
    const activeSlots = slots.filter((slot) => slot.querySelector('[data-testid*="-active-"]') !== null).length;
    const focused = doc.activeElement === input;
    const slotsHiddenFromAt =
      slotRow?.getAttribute('aria-hidden') === 'true'
      || slots.every((slot) => slot.getAttribute('aria-hidden') === 'true');
    return {
      named: hasAccessibleName(doc, input),
      slotCount: slots.length,
      valueLengthValid: input.value.length <= slots.length,
      slotsMatchValue: slotText === input.value,
      activeSlotCountValid: focused ? activeSlots <= 1 : activeSlots === 0,
      disabledNotFocused: !input.disabled || !focused,
      slotsHiddenFromAt,
    };
  });

  return { checks };
});

/** Every OTPInput exposes a named native text box with AT-hidden slots. */
export const otpAccessibleStructure = always(() =>
  otpState.current.checks.every((c) => c.named && c.slotCount >= 1 && c.slotsHiddenFromAt),
);

/** Rendered OTP slots never exceed slot count and always match the native input value. */
export const otpSlotsMatchInputValue = always(() =>
  otpState.current.checks.every((c) => c.valueLengthValid && c.slotsMatchValue),
);

/** Active slot indicator shows at most one slot and only while the OTP input holds focus; disabled codes never focus. */
export const otpFocusAndActiveSlotIntegrity = always(() =>
  otpState.current.checks.every((c) => c.activeSlotCountValid && c.disabledNotFocused),
);
