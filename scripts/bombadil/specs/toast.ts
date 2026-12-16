import { always } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

import { createSdkActions, isElementVisible, KEY_CODES } from '../helpers.ts';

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

export const toastActions = createSdkActions({
  pageButtonPattern: /^page-toast/,
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.Escape,
    KEY_CODES.F6,
  ],
});

const toastState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const region = doc.getElementById('toasts');
  const polite = doc.getElementById('toasts-polite');
  const assertive = doc.getElementById('toasts-assertive');
  const list = doc.getElementById('toasts-list');
  const items = list ? Array.from(list.querySelectorAll('[id^="toasts-toast-"]')) : [];
  const visibleItems = items.filter((item) => isElementVisible(win, item));
  const regionRole = region?.getAttribute('role') ?? null;

  // Per README: non-dismissible toast ("Required") must not render a Dismiss button.
  const nonDismissibleHasClose = visibleItems.some((item) => {
    const text = (item.textContent ?? '').trim();
    if (!text.startsWith('Required')) return false;
    return item.querySelector('[id^="toasts-close-"]') !== null;
  });

  // Live regions exist outside the visible toast list when ToastRegion is mounted.
  const regionMounted = region !== null;
  const liveRegionsPresentAndOutsideList =
    !regionMounted
    || (polite !== null
      && assertive !== null
      && (list === null || (!list.contains(polite) && !list.contains(assertive))));

  // Per WAI-ARIA, role="region" is a landmark iff it has a non-empty accessible name.
  // README spec: ToastRegion is a landmark only while it holds at least one visible toast.
  const isLandmark =
    regionRole === 'region' && (region?.getAttribute('aria-label') ?? '').trim().length > 0;
  const landmarkMatchesItems =
    !regionMounted || (visibleItems.length > 0 ? isLandmark : !isLandmark);

  return {
    visibleToastCount: visibleItems.length,
    liveRegionsPresentAndOutsideList,
    landmarkMatchesItems,
    nonDismissibleHasClose,
  };
});

/** Both polite and assertive live regions exist outside the visible toast list while ToastRegion is mounted. */
export const toastLiveRegionsValid = always(() => toastState.current.liveRegionsPresentAndOutsideList);

/** ToastRegion is exposed as a landmark role="region" only while holding visible toasts. */
export const toastLandmarkMatchesQueue = always(() => toastState.current.landmarkMatchesItems);

/** Visible toast count never exceeds the fixture's maximum queue size (6). */
export const toastCountBounded = always(() => toastState.current.visibleToastCount <= 6);

/** A non-dismissible toast never renders a Dismiss button. */
export const nonDismissibleToastOmitsClose = always(() => !toastState.current.nonDismissibleHasClose);
