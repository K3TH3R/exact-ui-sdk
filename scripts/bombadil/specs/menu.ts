import { always, eventually, next } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { lastAction } from '@antithesishq/bombadil/browser/defaults/actions';

import {
  createSdkActions,
  hasAccessibleName,
  isControlDisabled,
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

export const menuActions = createSdkActions({
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.Escape,
    KEY_CODES.ArrowDown,
    KEY_CODES.ArrowUp,
    KEY_CODES.Home,
    KEY_CODES.End,
  ],
});

const menuState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const openMenus = Array.from(doc.querySelectorAll('[role="menu"]')).filter((el) => isElementVisible(win, el));
  const disabledExpandedTriggers = Array.from(doc.querySelectorAll('[aria-haspopup="menu"]')).filter(
    (el) => isControlDisabled(el) && el.getAttribute('aria-expanded') === 'true',
  );
  const radioViolations = openMenus.flatMap((menu) =>
    Array.from(menu.querySelectorAll('[role="group"]')).filter((group) => {
      const checked = Array.from(group.querySelectorAll('[role="menuitemradio"][aria-checked="true"]'));
      return checked.length > 1;
    }),
  );
  return {
    openMenuCount: openMenus.length,
    openMenusNamed: openMenus.every((menu) => hasAccessibleName(doc, menu)),
    disabledExpandedCount: disabledExpandedTriggers.length,
    radioViolationCount: radioViolations.length,
  };
});

/** At most one menu popover is open at once. */
export const atMostOneOpenMenu = always(() => menuState.current.openMenuCount <= 1);

/** Every open menu has an accessible name from its trigger. */
export const openMenusAreNamed = always(() => menuState.current.openMenuCount === 0 || menuState.current.openMenusNamed);

/** A disabled menu trigger never reports aria-expanded="true". */
export const disabledMenuTriggerNeverExpands = always(() => menuState.current.disabledExpandedCount === 0);

/** Within any menu radio group, at most one menuitemradio is checked at a time. */
export const menuRadioGroupSingleSelection = always(() => menuState.current.radioViolationCount === 0);

/** Pressing Escape while a menu is open dismisses it within 2 seconds. */
export const escapeClosesMenu = always(() => {
  if (menuState.current.openMenuCount === 0) return true;
  return next(() => {
    const act = lastAction.current;
    if (act !== null && typeof act === 'object' && 'PressKey' in act && act.PressKey.code === KEY_CODES.Escape) {
      return eventually(() => menuState.current.openMenuCount === 0).within(2, 'seconds');
    }
    return true;
  });
});
