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

export const menubarActions = createSdkActions({
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.Escape,
    KEY_CODES.ArrowLeft,
    KEY_CODES.ArrowRight,
    KEY_CODES.ArrowUp,
    KEY_CODES.ArrowDown,
    KEY_CODES.Home,
    KEY_CODES.End,
    KEY_CODES.PageUp,
    KEY_CODES.PageDown,
  ],
});

const menubarState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const bars = Array.from(doc.querySelectorAll('[role="menubar"]')).filter((el) => isElementVisible(win, el));
  const openMenus = Array.from(doc.querySelectorAll('[role="menu"]')).filter((el) => isElementVisible(win, el));

  const barChecks = bars.map((bar) => {
    const orientation = bar.getAttribute('aria-orientation');
    const triggers = Array.from(bar.querySelectorAll('[role="menuitem"][aria-haspopup="menu"]'));
    const tabStops = triggers.filter((t) => t.getAttribute('tabindex') === '0').length;
    const expandedTriggers = triggers.filter((t) => t.getAttribute('aria-expanded') === 'true');
    const disabledExpanded = expandedTriggers.filter((t) => isControlDisabled(t)).length;
    return {
      named: hasAccessibleName(doc, bar),
      validOrientation: orientation === 'horizontal' || orientation === 'vertical',
      singleTabStop: triggers.length === 0 || tabStops === 1,
      atMostOneExpanded: expandedTriggers.length <= 1,
      disabledExpanded,
    };
  });

  const radioViolations = openMenus.flatMap((menu) =>
    Array.from(menu.querySelectorAll('[role="group"]')).filter((group) => {
      const checked = Array.from(group.querySelectorAll('[role="menuitemradio"][aria-checked="true"]'));
      return checked.length > 1;
    }),
  );

  return {
    barChecks,
    openMenuCount: openMenus.length,
    radioViolationCount: radioViolations.length,
  };
});

/** Every visible menubar is named and has a valid aria-orientation. */
export const menubarHasNameAndOrientation = always(() =>
  menubarState.current.barChecks.every((b) => b.named && b.validOrientation),
);

/** Each menubar maintains a single roving tab stop (tabindex="0"). */
export const menubarSingleTabStop = always(() =>
  menubarState.current.barChecks.every((b) => b.singleTabStop),
);

/** At most one menu is open in the menubar at any time, and disabled triggers never expand. */
export const menubarAtMostOneOpenAndNoDisabledExpand = always(() =>
  menubarState.current.openMenuCount <= 1
  && menubarState.current.barChecks.every((b) => b.atMostOneExpanded && b.disabledExpanded === 0),
);

/** Within any open menubar radio group, at most one item is checked. */
export const menubarRadioGroupSingleSelection = always(() => menubarState.current.radioViolationCount === 0);

/** Pressing Escape closes any open menubar menu within 2 seconds. */
export const escapeClosesMenubarMenu = always(() => {
  if (menubarState.current.openMenuCount === 0) return true;
  return next(() => {
    const act = lastAction.current;
    if (act !== null && typeof act === 'object' && 'PressKey' in act && act.PressKey.code === KEY_CODES.Escape) {
      return eventually(() => menubarState.current.openMenuCount === 0).within(2, 'seconds');
    }
    return true;
  });
});
