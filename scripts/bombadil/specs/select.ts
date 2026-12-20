import { always } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

import { createSdkActions, hasAccessibleName, isElementVisible, KEY_CODES } from '../helpers.ts';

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

export const selectActions = createSdkActions({
  // Exclude `page-select-cancel`, whose caller intentionally refuses every `onChange` so
  // `value` stays `""` (keeping the disabled placeholder) while the native `<select>` retains
  // the refused choice until `value` changes (see `test/select/app.ax.mjs`).
  pageButtonPattern: /^page-select(?:-banana|-grape|-disabled)?$/,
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

const selectState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const selects = Array.from(doc.querySelectorAll('select')).filter((el) => isElementVisible(win, el));
  const summary = selects.map((el) => {
    const options = Array.from(el.options);
    const values = options.map((opt) => opt.value);
    const hasEmptyDisabledPlaceholder = options.some((opt) => opt.value === '' && opt.disabled);
    return {
      id: el.id || el.getAttribute('data-testid') || 'select',
      value: el.value,
      disabled: el.disabled,
      named: hasAccessibleName(doc, el),
      valueInOptions: values.includes(el.value),
      placeholderWhileNonEmpty: el.value !== '' && hasEmptyDisabledPlaceholder,
    };
  });
  return { summary };
});

/** Every visible Select has an accessible name via its Label. */
export const selectsAreNamed = always(() => selectState.current.summary.every((s) => s.named));

/** Every visible Select holds a value present in its rendered options list. */
export const selectValueExistsInOptions = always(() =>
  selectState.current.summary.every((s) => s.valueInOptions),
);

/** Per README spec: once a non-empty value is chosen, the disabled empty placeholder leaves the options list. */
export const selectPlaceholderAbsentWhenChosen = always(() =>
  selectState.current.summary.every((s) => !s.placeholderWhileNonEmpty),
);
