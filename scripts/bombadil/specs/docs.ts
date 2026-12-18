import { always, eventually } from '@antithesishq/bombadil';
import {
  actions,
  extract,
  getFingerprint,
  weighted,
  type ActionTemplate,
  type Point,
} from '@antithesishq/bombadil/browser';
import { inputs, scroll, waitOnce } from '@antithesishq/bombadil/browser/defaults/actions';

import {
  clickablePoint,
  findBrokenAriaRefs,
  findDuplicateIds,
  isActiveElementInvalid,
  isControlDisabled,
  isElementVisible,
  KEY_CODES,
} from '../helpers.ts';

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from '@antithesishq/bombadil/browser/defaults/properties';

const DOCS_INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'summary',
  'input',
  '[role="tab"]',
  '[role="button"]',
].join(', ');

function isSameOriginInternalLink(win: Window, el: Element): boolean {
  if (el.tagName !== 'A') return true;
  const href = el.getAttribute('href');
  if (!href) return false;
  if (href.startsWith('mailto:') || href.startsWith('javascript:')) return false;
  if (el.getAttribute('target') === '_blank') return false;
  try {
    const url = new URL(href, win.location.href);
    return url.origin === win.location.origin;
  } catch {
    return false;
  }
}

const docsTargets = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const points: Array<{ point: Point; fingerprint: ReturnType<typeof getFingerprint> }> = [];

  for (const el of Array.from(doc.querySelectorAll(DOCS_INTERACTIVE_SELECTOR))) {
    if (!isElementVisible(win, el) || isControlDisabled(el)) continue;
    if (!isSameOriginInternalLink(win, el)) continue;
    const pt = clickablePoint(doc, win, el);
    if (!pt) continue;
    points.push({ point: pt, fingerprint: getFingerprint(el) });
  }
  return points;
});

const docsState = extract((state) => {
  const doc = state.document;
  const win = state.window;
  const bodyText = (doc.body?.innerText ?? '').trim();
  const brokenImages = Array.from(doc.querySelectorAll('img')).filter((img) => {
    if (!isElementVisible(win, img)) return false;
    const el = img as HTMLImageElement;
    return el.complete && el.naturalWidth === 0;
  });
  const emptyHeadings = Array.from(doc.querySelectorAll('h1, h2, h3')).filter((h) => {
    if (!isElementVisible(win, h)) return false;
    return (h.textContent ?? '').trim().length === 0;
  });
  const overflowPx = Math.max(0, (doc.documentElement?.scrollWidth ?? 0) - win.innerWidth);
  const openSearchModals = Array.from(doc.querySelectorAll('[data-search-modal]')).filter((el) =>
    isElementVisible(win, el),
  );
  const searchModalValid = openSearchModals.every(
    (modal) =>
      modal.getAttribute('role') === 'dialog' &&
      modal.querySelector('input[type="search"], input[type="text"], input:not([type])') !== null,
  );

  return {
    bodyLength: bodyText.length,
    domNodes: state.resources.dom_nodes,
    duplicateIds: findDuplicateIds(doc),
    brokenAriaRefs: findBrokenAriaRefs(doc, win),
    activeElementInvalid: isActiveElementInvalid(doc, win),
    brokenImageCount: brokenImages.length,
    emptyHeadingCount: emptyHeadings.length,
    overflowPx,
    searchModalValid,
  };
});

export const docsActions = weighted([
  [
    5,
    actions(() =>
      docsTargets.current.map((t): ActionTemplate => ({
        Click: {
          point: t.point,
          fingerprint: t.fingerprint,
        },
      })),
    ),
  ],
  [
    2,
    actions(() =>
      [KEY_CODES.Tab, KEY_CODES.Enter, KEY_CODES.Escape, KEY_CODES.ArrowDown, KEY_CODES.ArrowUp].map(
        (code): ActionTemplate => ({ PressKey: { code } }),
      ),
    ),
  ],
  [2, inputs],
  [1, scroll],
  [1, waitOnce],
]);

export const pageRendersContent = always(() =>
  eventually(() => docsState.current.bodyLength > 0).within(8, 'seconds'),
);

export const domNodesBounded = always(() => docsState.current.domNodes < 100_000);

export const noDuplicateIds = always(() => docsState.current.duplicateIds.length === 0);

export const ariaRefsValid = always(() => docsState.current.brokenAriaRefs.length === 0);

export const noFocusOnHiddenOrInert = always(() => !docsState.current.activeElementInvalid);

export const noBrokenImages = always(() => docsState.current.brokenImageCount === 0);

export const noEmptyHeadings = always(() => docsState.current.emptyHeadingCount === 0);

export const noHorizontalOverflow = always(() => docsState.current.overflowPx <= 4);

export const searchModalAccessible = always(() => docsState.current.searchModalValid);
