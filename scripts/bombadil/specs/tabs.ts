import { always } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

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

export const tabsActions = createSdkActions({
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.ArrowLeft,
    KEY_CODES.ArrowRight,
    KEY_CODES.ArrowUp,
    KEY_CODES.ArrowDown,
    KEY_CODES.Home,
    KEY_CODES.End,
  ],
});

const tabsState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const lists = Array.from(doc.querySelectorAll('[role="tablist"]')).filter((el) => isElementVisible(win, el));
  const panels = Array.from(doc.querySelectorAll('[role="tabpanel"]')).filter((el) => isElementVisible(win, el));

  const listChecks = lists.map((list) => {
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const enabledTabs = tabs.filter((t) => !isControlDisabled(t));
    const selectedTabs = tabs.filter((t) => t.getAttribute('aria-selected') === 'true');
    const disabledSelected = selectedTabs.filter((t) => isControlDisabled(t)).length;
    const tabStops = tabs.filter((t) => t.getAttribute('tabindex') === '0').length;
    const selectedControlsValidPanel = selectedTabs.every((tab) => {
      const controls = (tab.getAttribute('aria-controls') ?? '').trim();
      if (!controls) return false;
      const panel = doc.getElementById(controls);
      return (
        panel !== null
        && panel.getAttribute('role') === 'tabpanel'
        && isElementVisible(win, panel)
        && panel.getAttribute('aria-labelledby') === tab.id
      );
    });
    const unselectedHaveEmptyControls = tabs
      .filter((t) => t.getAttribute('aria-selected') !== 'true')
      .every((t) => (t.getAttribute('aria-controls') ?? '').trim() === '');

    return {
      named: hasAccessibleName(doc, list),
      selectedCount: selectedTabs.length,
      hasEnabledTabs: enabledTabs.length > 0,
      disabledSelected,
      singleTabStop: tabStops <= 1,
      selectedControlsValidPanel,
      unselectedHaveEmptyControls,
    };
  });

  const totalSelectedTabs = listChecks.reduce((sum, c) => sum + c.selectedCount, 0);
  return {
    listChecks,
    visiblePanelCount: panels.length,
    totalSelectedTabs,
  };
});

/** Every visible tablist is named and selects exactly one enabled tab when enabled tabs exist. */
export const tablistSingleSelectedEnabledTab = always(() =>
  tabsState.current.listChecks.every(
    (c) =>
      c.named
      && c.disabledSelected === 0
      && (c.hasEnabledTabs ? c.selectedCount === 1 : c.selectedCount === 0),
  ),
);

/** Each tablist exposes at most one tab stop (tabindex="0"). */
export const tablistSingleTabStop = always(() =>
  tabsState.current.listChecks.every((c) => c.singleTabStop),
);

/** The selected tab controls its visible tabpanel (with reciprocal aria-labelledby), and only selected panels render. */
export const selectedTabMatchesMountedPanel = always(() =>
  tabsState.current.listChecks.every((c) => c.selectedControlsValidPanel && c.unselectedHaveEmptyControls)
  && tabsState.current.visiblePanelCount === tabsState.current.totalSelectedTabs,
);
