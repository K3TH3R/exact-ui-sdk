import { always, eventually, next } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';
import { lastAction } from '@antithesishq/bombadil/browser/defaults/actions';

import {
  createSdkActions,
  hasAccessibleName,
  KEY_CODES,
  openDialogs,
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

export const dialogActions = createSdkActions({
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.Escape,
    KEY_CODES.ArrowDown,
    KEY_CODES.ArrowUp,
    KEY_CODES.ArrowLeft,
    KEY_CODES.ArrowRight,
  ],
  textPatterns: ['[A-Za-z ]{1,10}', '[0-9]{1,6}', '[0-9]{3}-[0-9]{3}'],
});

const dialogState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const dialogs = openDialogs(doc, win);
  const modalDialogs = dialogs.filter(
    (d) => d.getAttribute('aria-modal') === 'true' || d.tagName === 'DIALOG',
  );
  const top = dialogs.at(-1) ?? null;
  const topModal = modalDialogs.at(-1) ?? null;
  const active = doc.activeElement;
  const activeOnPage = active === null || active === doc.body || active === doc.documentElement;
  const focusStrictlyInsideTop = top !== null && active !== null && (active === top || top.contains(active));
  const focusInsideTopModalOrBody =
    topModal === null || activeOnPage || (active !== null && (active === topModal || topModal.contains(active)));
  return {
    openDialogIds: dialogs.map((d) => d.id || d.getAttribute('data-testid') || d.tagName),
    allHaveAccessibleName: dialogs.every((d) => hasAccessibleName(doc, d)),
    focusStrictlyInsideTop,
    focusInsideTopModalOrBody,
  };
});

/** Every open modal or non-modal Dialog / AlertDialog is named by its title. */
export const openDialogsNamed = always(() => {
  const s = dialogState.current;
  return s.openDialogIds.length === 0 || s.allHaveAccessibleName;
});

/** While a modal dialog is open, focus never escapes to a background element outside the top modal dialog. */
export const openDialogKeepsFocusInside = always(() => dialogState.current.focusInsideTopModalOrBody);

/** Pressing Escape while focus is inside an open dialog closes that dialog (even if onClose opens another). */
export const escapeClosesTopDialog = always(() => {
  const s = dialogState.current;
  const openTop = s.openDialogIds.at(-1);
  if (openTop === undefined || !s.focusStrictlyInsideTop) return true;
  return next(() => {
    const act = lastAction.current;
    if (act !== null && typeof act === 'object' && 'PressKey' in act && act.PressKey.code === KEY_CODES.Escape) {
      return eventually(() => !dialogState.current.openDialogIds.includes(openTop)).within(2, 'seconds');
    }
    return true;
  });
});
