import { always, eventually } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

import {
  createSdkActions,
  dialogIsInteractiveOrFocusable,
  findBrokenAriaRefs,
  findDuplicateIds,
  findExpandedWithoutVisibleTarget,
  isActiveElementInvalid,
  openDialogs,
} from './helpers.ts';

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from '@antithesishq/bombadil/browser/defaults/properties';

const sdkState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const bodyText = (doc.body?.innerText ?? '').trim();
  const dialogs = openDialogs(doc, win);
  return {
    bodyLength: bodyText.length,
    domNodes: state.resources.dom_nodes,
    duplicateIds: findDuplicateIds(doc),
    brokenAriaRefs: findBrokenAriaRefs(doc, win),
    expandedMissingTargets: findExpandedWithoutVisibleTarget(doc, win),
    activeElementInvalid: isActiveElementInvalid(doc, win),
    openDialogCount: dialogs.length,
    openDialogsInteractive: dialogs.every(dialogIsInteractiveOrFocusable),
  };
});

export const sdkActions = createSdkActions();

export const pageRendersContent = always(() =>
  eventually(() => sdkState.current.bodyLength > 0).within(8, 'seconds'),
);

export const domNodesBounded = always(() => sdkState.current.domNodes < 100_000);

export const noDuplicateIds = always(() => sdkState.current.duplicateIds.length === 0);

export const ariaRefsValid = always(() => sdkState.current.brokenAriaRefs.length === 0);

export const expandedTargetsVisible = always(() => sdkState.current.expandedMissingTargets.length === 0);

export const noFocusOnHiddenOrInert = always(() => !sdkState.current.activeElementInvalid);

export const openDialogsAreInteractive = always(() => {
  const s = sdkState.current;
  return s.openDialogCount === 0 || s.openDialogsInteractive;
});
