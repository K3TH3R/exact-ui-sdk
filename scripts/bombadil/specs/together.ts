import { createSdkActions, KEY_CODES } from '../helpers.ts';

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

export const togetherActions = createSdkActions({
  pageButtonPattern: /^page-(dialog-patterns|toast)/,
  keys: [
    KEY_CODES.Tab,
    KEY_CODES.Enter,
    KEY_CODES.Space,
    KEY_CODES.Escape,
    KEY_CODES.ArrowDown,
    KEY_CODES.ArrowUp,
    KEY_CODES.ArrowLeft,
    KEY_CODES.ArrowRight,
    KEY_CODES.Backspace,
    KEY_CODES.F6,
  ],
  textPatterns: ['[0-9]{1,6}', '[A-Za-z ]{1,10}'],
});
