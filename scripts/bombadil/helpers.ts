import type { ActionGenerator } from '@antithesishq/bombadil';
import {
  actions,
  extract,
  getFingerprint,
  weighted,
  type ActionTemplate,
  type Fingerprint,
  type Point,
} from '@antithesishq/bombadil/browser';
import { inputs, reload, scroll, waitOnce } from '@antithesishq/bombadil/browser/defaults/actions';

export const KEY_CODES = {
  Backspace: 8,
  Tab: 9,
  Enter: 13,
  Escape: 27,
  Space: 32,
  PageUp: 33,
  PageDown: 34,
  End: 35,
  Home: 36,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  F6: 117,
} as const;

export const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="link"]',
  '[tabindex="0"]',
].join(', ');

export type ClickTarget = {
  point: Point;
  fingerprint: Fingerprint;
  disabled: boolean;
  isPageSwitcher: boolean;
};

export interface SdkActionOptions {
  /** Optional allowlist for `data-testid="page-*"` fixture switcher buttons. */
  pageButtonPattern?: RegExp;
  /** Extra key codes to include in keyboard exploration. */
  keys?: readonly number[];
  /** Extra Regexp patterns to type into focused inputs via Bombadil's Regexp generator. */
  textPatterns?: readonly string[];
  /** Weight for `Reload` so multi-page fixtures visit multiple sub-variants. */
  reloadWeight?: number;
}

export function isElementVisible(win: Window, el: Element): boolean {
  if (el.hasAttribute('hidden') || el.closest('[data-exiting]') !== null) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= win.innerHeight || rect.left >= win.innerWidth) {
    return false;
  }
  const style = win.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

export function isElementHiddenOrInert(win: Window, el: Element): boolean {
  let cur: Element | null = el;
  while (cur !== null) {
    if (cur.hasAttribute('hidden') || cur.hasAttribute('inert') || cur.hasAttribute('data-exiting')) return true;
    const style = win.getComputedStyle(cur);
    if (style.display === 'none' || style.visibility === 'hidden') return true;
    cur = cur.parentElement;
  }
  return false;
}

export function clickablePoint(doc: Document, win: Window, el: Element): Point | null {
  const rect = el.getBoundingClientRect();
  const x = Math.min(Math.max(rect.left + rect.width / 2, 1), win.innerWidth - 1);
  const y = Math.min(Math.max(rect.top + rect.height / 2, 1), win.innerHeight - 1);
  const hit = doc.elementFromPoint(x, y);
  if (!hit) return null;
  if (hit === el || el.contains(hit) || hit.contains(el)) {
    return { x, y };
  }
  return null;
}

export function isControlDisabled(el: Element): boolean {
  return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
}

export function collectTargets(
  doc: Document,
  win: Window,
  pageButtonPattern?: RegExp,
): { enabledClicks: ClickTarget[]; disabledClicks: ClickTarget[]; pageClicks: ClickTarget[] } {
  const enabledClicks: ClickTarget[] = [];
  const disabledClicks: ClickTarget[] = [];
  const pageClicks: ClickTarget[] = [];

  for (const el of Array.from(doc.querySelectorAll(INTERACTIVE_SELECTOR))) {
    if (!isElementVisible(win, el)) continue;
    const testId = el.getAttribute('data-testid') ?? '';
    const isPageSwitcher = testId.startsWith('page-');
    if (isPageSwitcher && pageButtonPattern && !pageButtonPattern.test(testId)) continue;

    const pt = clickablePoint(doc, win, el);
    if (!pt) continue;

    const disabled = isControlDisabled(el);
    const target: ClickTarget = { point: pt, fingerprint: getFingerprint(el), disabled, isPageSwitcher };
    if (isPageSwitcher) {
      pageClicks.push(target);
    } else if (disabled) {
      disabledClicks.push(target);
    } else {
      enabledClicks.push(target);
    }
  }

  return {
    enabledClicks: enabledClicks.slice(0, 60),
    disabledClicks: disabledClicks.slice(0, 15),
    pageClicks: pageClicks.slice(0, 40),
  };
}

export function findDuplicateIds(doc: Document): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const el of Array.from(doc.querySelectorAll('[id]'))) {
    if (el.closest('[data-exiting]') !== null) continue;
    const id = el.getAttribute('id');
    if (!id) continue;
    if (seen.has(id)) duplicates.add(id);
    else seen.add(id);
  }
  return [...duplicates].sort();
}

const IDREF_ATTRS = ['aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-activedescendant'] as const;

export function findBrokenAriaRefs(doc: Document, win: Window): string[] {
  const broken: string[] = [];
  const selector = IDREF_ATTRS.map((attr) => `[${attr}]`).join(', ');
  for (const el of Array.from(doc.querySelectorAll(selector))) {
    if (!isElementVisible(win, el)) continue;
    const owner = el.getAttribute('data-testid') ?? el.id ?? el.tagName.toLowerCase();
    for (const attr of IDREF_ATTRS) {
      const raw = el.getAttribute(attr);
      if (raw === null || raw.trim() === '') continue;
      for (const token of raw.trim().split(/\s+/)) {
        if (!doc.getElementById(token)) {
          broken.push(`${owner}.${attr}->${token}`);
        }
      }
    }
  }
  return broken.slice(0, 10);
}

export function findExpandedWithoutVisibleTarget(doc: Document, win: Window): string[] {
  const issues: string[] = [];
  for (const el of Array.from(doc.querySelectorAll('[aria-expanded="true"][aria-controls]'))) {
    if (!isElementVisible(win, el)) continue;
    const raw = (el.getAttribute('aria-controls') ?? '').trim();
    if (!raw) continue;
    for (const id of raw.split(/\s+/)) {
      const target = doc.getElementById(id);
      if (!target || isElementHiddenOrInert(win, target)) {
        const owner = el.getAttribute('data-testid') ?? el.id ?? el.tagName.toLowerCase();
        issues.push(`${owner}->${id}`);
      }
    }
  }
  return issues.slice(0, 10);
}

export function isActiveElementInvalid(doc: Document, win: Window): boolean {
  const active = doc.activeElement;
  if (!active || active === doc.body || active === doc.documentElement) return false;
  if (!active.isConnected) return true;
  return isElementHiddenOrInert(win, active);
}

export function openDialogs(doc: Document, win: Window): Element[] {
  return Array.from(doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')).filter(
    (el) => isElementVisible(win, el),
  );
}

export function dialogIsInteractiveOrFocusable(dlg: Element): boolean {
  if (dlg.hasAttribute('tabindex')) return true;
  return (
    dlg.querySelector(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="button"], [tabindex]',
    ) !== null
  );
}

export function hasAccessibleName(doc: Document, el: Element): boolean {
  const ariaLabel = (el.getAttribute('aria-label') ?? '').trim();
  if (ariaLabel.length > 0) return true;
  const labelledBy = (el.getAttribute('aria-labelledby') ?? '').trim();
  if (labelledBy.length > 0) {
    return labelledBy.split(/\s+/).some((id) => {
      const ref = doc.getElementById(id);
      return ref !== null && (ref.textContent ?? '').trim().length > 0;
    });
  }
  if (el.id) {
    const label = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label && (label.textContent ?? '').trim().length > 0) return true;
  }
  return el.closest('label') !== null;
}

const DEFAULT_KEYS: readonly number[] = [
  KEY_CODES.Tab,
  KEY_CODES.Enter,
  KEY_CODES.Space,
  KEY_CODES.Escape,
  KEY_CODES.ArrowDown,
  KEY_CODES.ArrowUp,
  KEY_CODES.ArrowLeft,
  KEY_CODES.ArrowRight,
  KEY_CODES.Home,
  KEY_CODES.End,
  KEY_CODES.Backspace,
];

export function createSdkActions(options: SdkActionOptions = {}): ActionGenerator<ActionTemplate> {
  const keys = options.keys ?? DEFAULT_KEYS;
  const textPatterns = options.textPatterns ?? [];
  const reloadWeight = options.reloadWeight ?? 2;

  const targetState = extract((state) => {
    const { enabledClicks, disabledClicks, pageClicks } = collectTargets(
      state.document,
      state.window,
      options.pageButtonPattern,
    );
    const active = state.document.activeElement;
    const isTextFocused =
      active !== null && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
    return { enabledClicks, disabledClicks, pageClicks, isTextFocused };
  });

  const enabledClickGen = actions(() =>
    targetState.current.enabledClicks.map(
      (target): ActionTemplate => ({ Click: { fingerprint: target.fingerprint, point: target.point } }),
    ),
  );

  const pageClickGen = actions(() =>
    targetState.current.pageClicks.map(
      (target): ActionTemplate => ({ Click: { fingerprint: target.fingerprint, point: target.point } }),
    ),
  );

  const disabledClickGen = actions(() =>
    targetState.current.disabledClicks.map(
      (target): ActionTemplate => ({ Click: { fingerprint: target.fingerprint, point: target.point } }),
    ),
  );

  const keyGen = actions(() => keys.map((code): ActionTemplate => ({ PressKey: { code } })));

  const extraTextGen = actions(() =>
    targetState.current.isTextFocused
      ? textPatterns.map((pattern): ActionTemplate => ({ TypeText: { text: { Regexp: pattern } } }))
      : [],
  );

  const weightedPairs: [number, ActionTemplate | ActionGenerator<ActionTemplate>][] = [
    [14, enabledClickGen],
    [10, pageClickGen],
    [8, keyGen],
    [3, disabledClickGen],
    [3, inputs],
    [2, scroll],
    [reloadWeight, reload],
    [1, waitOnce],
  ];
  if (textPatterns.length > 0) {
    weightedPairs.push([4, extraTextGen]);
  }
  return weighted(weightedPairs);
}
