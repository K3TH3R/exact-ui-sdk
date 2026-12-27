# Exact 3 (`main`) Migration Readiness Plan

As of `v0.10.0`, `@k3th3r/exact-ui-sdk` pins `expo/exact`'s `exact2-release` branch (`83a3c4f89a4629112ce03d86db538dfdd53f6eab`), where all 96 `.contract` modules, 2,937 verified web/accessibility checks, and 22 PBT properties pass cleanly.

Upstream `expo/exact` `main` (**Exact 3**) was most recently empirically assessed at [`f01a997ad59bee5933e4c5a09a3d2afb131ad690`](https://github.com/expo/exact/commit/f01a997ad59bee5933e4c5a09a3d2afb131ad690) (up from [`6fc961734c`](https://github.com/expo/exact/commit/6fc961734cfaebb6a451accd5a08c2ef6c9840c8), [`0b814053b9`](https://github.com/expo/exact/commit/0b814053b9465f0a89621426402d376f9eb82156), [`722a96c9ef`](https://github.com/expo/exact/commit/722a96c9efebf3ef4374f93725d057b6c26d398d), and [`7190a9c6a7`](https://github.com/expo/exact/commit/7190a9c6a7715574d03480812f9c7f5ea0d40d41)) using the built `exact` binary (`cargo build --bin exact`), `exact migrate --write`, `exact check`, and `exact --static-web build` across all 96 `src/` modules, `scripts/pbt/app.contract`, and all 136 `test/` fixtures.

## 1. Previously Tracked Blockers — Resolved Upstream (`7190a9c6a7` → `f01a997ad5`)

The following blockers are now **verified resolved** on `expo/exact@f01a997ad5`:

1. **`atoms` / `atomFaces` / `role="none"` / `atompress` on plain-text `textarea` (`expo/exact#7668` closed for web; `#2789` open for Android `textarea` + iOS/macOS VoiceOver)**: verified passing on web for `TokenInput` (`src/components/token-input.contract`).
2. **`slot:` binding blocks (`expo/exact#3272`, `LLP 1035.005.000 D9`)**: verified supported by the Exact 3 parser/lowerer.
3. **`-exact-exit-animation` on `<dialog>` and popovers (`expo/exact#7667`, closed in [`b3f271a4b0`](https://github.com/expo/exact/commit/b3f271a4b0d2c8ab6601e7c514eba09614ab8961))**: full web playback landed and empirically verified (**0** `web.motion-ignored` or exit-animation warnings across all 136 fixtures).
4. **WAI-ARIA attributes & widget-roled `press=` (`expo/exact#9771`)**: all 9 ARIA attributes (`aria-multiselectable`, `aria-readonly`, `aria-posinset`, `aria-setsize`, plus grid/carousel ARIA attrs) and widget-roled `press=` — **0 remaining errors** on web (Android TalkBack & partial Linux also landed).
5. **`FocusEvent.within` & `compositionstart` on `input`/`textarea` (`expo/exact#9772`)**: both verified with **0 remaining errors** on web (`compositionstart` also landed on Android/iOS/macOS; `within` also on Android/Linux; `#9772` stays open only for remaining native hosts).
6. **Layout/CSS attributes, anchor positioning & scoped custom properties (`expo/exact#9773` closed, follow-up [`e216825bf9`](https://github.com/expo/exact/commit/e216825bf90e464b329637e1b9155d5ab11d8e5a) / `#2788`)**: `position="fixed"`, `min-width="max-content"`, logical spacing/inset properties, web/iOS/macOS/Linux/Android CSS `anchor-name`/`position-anchor`, and `exact migrate --write` preservation of `--*`/`var(--*)` all landed (**all 16 previously refused `--*` files migrate cleanly**; `#2788` remains open only for Windows).
7. **Math, locale & accent-folding stdlib + web `fn` outlining (`expo/exact#9774` & `#9681`, both closed)**: `sqrt`, `cbrt`, `sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `formatDate(..., 0, "month" | "month-short" | "weekday-short" | "weekday" | "weekday-narrow")` ([`9cadb4733b`](https://github.com/expo/exact/commit/9cadb4733b)), `formatShortcut`, `aria-keyshortcuts`, `foldAccents` + `normalize("NFKC")` ([`b8b6301955`](https://github.com/expo/exact/commit/b8b630195503fa58543cad901f2aaf6f124fba8d)), and web `fn` outlining all verified with **0 remaining errors** across all 136 fixtures (`test/text-match`, `test/typeahead`, `test/calendar-alone`, and `test/undo` now pass).
8. **Page/locale facts (`expo/exact#2794`, closed in [`d7235be281`](https://github.com/expo/exact/commit/d7235be281ecdc7f438a5c52c1ee111e63a43eac))**: `exactViewport().anyPointer`, `anyHover`, `hover`, throttled `visualViewport`, `exactTime().direction`, non-empty `exactTime().resolvedLocale`, `langOf(id)`, and `canonicalLocale(tag)`.
9. **Keyed `change(action)` tasks in `for` rows (`expo/exact#2776`, closed)**: components with local `state` can now run keyed `change(action)` tasks inside data `for` loops across web and native.
10. **Static-web `scrollMetrics`, `scrollStart`, `scale="1 1"`, `elementFromPoint`, `elementsFromPoint`, and non-windowed `intersect=` (`expo/exact#11293`, closed)**: verified with **0 remaining errors** across all 136 fixtures (`test/auto-scroll`, `test/drag-preview`, `test/lasso`, `test/rating`, `test/scroll-area-alone`, and `test/scroll-area-horizontal-alone` now pass). Note: `elementFromPoint` returns `string?`, and full-width `Carousel` slides use `intersect-margin="0px -50%"`.
11. **Static-web `PointerEvent.isPrimary`, `ImageLoadEvent` on `load=`, and `stopPropagation`/`preventDefault` in focus/copy/helpers (`expo/exact#11294`, closed in [`83dddea1df`](https://github.com/expo/exact/commit/83dddea1df62bc918b2ee0672f8d4be72f90f273))**: verified with **0 remaining errors** (`test/menu` now passes).
12. **Static-web `copy=`, `paste=`, and `cut=` on focusable containers (`expo/exact#11295`, closed in [`83dddea1df`](https://github.com/expo/exact/commit/83dddea1df62bc918b2ee0672f8d4be72f90f273) + Dec 27 `cut=` follow-up)**: verified with **0 remaining errors** (`paste=` takes `ClipboardEvent`; `copyText` uses `"grants": ["clipboard.write"]`; cascading `Handler census` noise eliminated).
13. **Static-web `formatDecimal` & horizontal virtualized lists (`expo/exact#11296`, closed)**: verified with **0 remaining errors** (`formatDecimal` takes integer smallest units; horizontal virtualized lists use `display="flex" flex-direction="row" estimated-item-width=...`).

## 2. Contract Slate v1 Syntax Migration (`LLP 1248` / `LLP 1249`)

Exact 3 ships a built-in AST migrator (`exact migrate <file.contract> --write`) that converts `shape` → `type Name = { ... }`, `: RetType` → `-> RetType`, `and`/`or`/`not` → `&&`/`||`/`!`, and `else if` → `elif`.

Run `EXACT3_BIN=/path/to/exact node scripts/check-exact3.mjs` (or `--fixtures` to probe `exact --static-web build` across `test/*`).

Baseline at `7190a9c6a7` across all 96 `src/**/*.contract` modules (`0/96` passing before migration):

- `2222` `syntax-legacy-fn-return`
- `676` `syntax-legacy-shape`
- `178` `syntax-legacy-boolean-op`
- `22` `analyze-no-component` (library modules checked standalone)
- `10` `syntax-legacy-else-if`
- `10` `contract-use-path`
- `8` `type-handler-action`
- `8` `lower-unknown-attr`
- `6` `syntax-children-without-slot`
- `4` `analyze-root-props`
- `2` `lower-attr-value`
- `2` `type-each-list`

Running `exact migrate --write` across all 320 `.contract` files (`src/`, `test/`, `docs/previews/`, `scripts/pbt/`) at `0b814053b9` succeeded on **319/320** files (up from **303/320** at `722a96c9ef`; only `persist window` in `test/preferences/app.contract` remains refused).

Mechanical Exact 3 renames also required across `.contract` files:
- Element event `key=` → `keydown=` (LLP 1017 §8.1; 153 sites)
- Removed `pointercancel=` attribute (covered by `pointerup`; 61 sites)
- Legacy record copy `TypeName(base, k=v)` → `(base with { k: v })` (LLP 1249; 668–707 sites across ~55 files; not yet rewritten by `exact migrate`)
- Literal arguments required for `.toFixed(N)` (0–100) and `formatNumber(..., "currency", "USD")` / `formatNumber(..., "decimal", N)`

## 3. Remaining Exact 3 Blockers (`f01a997ad5`)

After running `exact migrate --write` (319/320 files succeed; only `persist window` in `test/preferences/app.contract` fails) and the mechanical renames above, scanning all 136 `test/` fixtures with `exact --static-web build` passes **23/136** fixtures (up from **14/136** at `6fc961734c`, **12/136** at `722a96c9ef`, and **3/136** at `7190a9c6a7`: `auto-scroll`, `calendar-alone`, `drag`, `drag-preview`, `focus`, `focus-server`, `history-corpus`, `lasso`, `menu`, `popover-server`, `popup-recipes`, `preferences-server`, `rating`, `scroll-area-alone`, `scroll-area-horizontal-alone`, `scroll-lock`, `selection`, `separator`, `spatial`, `testing`, `text-match`, `typeahead`, `undo`).

### Open Upstream Issues / In-Flight PRs (3 Items)

| # | Exact 3 Refusal / Gap | Fixtures Hit | Upstream Link | Details |
| --- | --- | --- | --- | --- |
| 1 | **`press` refused on non-roled `text` / `row` (and `row role="group"`)** | 29 fixture hits (`23` `text`, `4` `role="group"`, `2` `row`) | [`#9771`](https://github.com/expo/exact/issues/9771) | Clickable label `text` (`label.contract`, `radio.contract`) and tooltip wrapper `row press=activated` (`tooltip.contract`). |
| 2 | **`MouseEvent.pointerType` missing (newly unmasked)** | 16 fixtures | [`#12518`](https://github.com/expo/exact/pull/12518) (Part of [`#2778`](https://github.com/expo/exact/issues/2778)) | Open upstream PR restoring `MouseEvent.pointerType`, `target`, `defaultPrevented`, and `getModifierState`. |
| 3 | **`persist window` parse error & root-only `exactTime`** | 3 fixtures | [`#7777`](https://github.com/expo/exact/issues/7777) | `persist window` (`test/preferences/app.contract`) is scheduled post-beta; `exactTime` restricted to root (`test/date`, `test/locale`). |

*(Note: [`#9772`](https://github.com/expo/exact/issues/9772) remains open only for non-web hosts — web `FocusEvent.within` and `compositionstart` are both resolved with 0 errors.)*

### Intentional Exact 3 Rules — SDK-Side Adaptations

Verified against `expo/exact@f01a997ad5` compiler rules (no upstream issues needed; handle during cutover):

- **Literal `.toFixed(N)` & `formatNumber` currency arg** (20 fixtures + `scripts/pbt/app.contract`): refactor dynamic precision/currency calls in `number.contract`.
- **`focus(id, preventScroll=true)` named argument** (16 fixtures via `listbox.contract`, `slider.contract`, `color-picker.contract`, `test/area`): Exact 3 `focus(id)` takes positional `id` only (`type-named-argument`).
- **Dynamic / conditional / duplicate `id` refs** (15 fixtures): opt in via `"web_mounted_references": true` in `app.json` where intentional, and deduplicate static IDs in `test/grid-focus` & `test/shortcuts`.
- **Enclosing-arm task/action capture** (14 fixtures): hoist state/actions read by `task` timers outside `if`/`for`/`match` arms (root-timer architecture).
- **Stricter a11y lints** (5), **strict `aria-disabled` `bool`** (4), **`clipboard.write` grant** (3 fixtures: add `"grants": ["clipboard.write"]` in `app.json`), **`FileInput` `Picked[]`** (2), **`fieldset disabled=` instead of `column disabled=`** (2).
- **`scrollFollowEnd` literal bool** (2), **action-chain read-after-write** (2: pass `let next = ...`), **finite constant style arms** (2), **pure `app.ts` specialization** (2: no top-level mutable `let`/`var`, valid `.d.ts`), **`dblclick` gesture** (1: add `gesture="tap(taps=2)"`).

## 4. Test Harness & Setup Porting (Ready Once Blockers Clear)

Exact 3 replaces Exact 2's `scripts/agent.mjs`, `scripts/app-cli.mjs`, `scripts/app.mjs`, and `scripts/agent-launch.mjs` with the Rust `exact` CLI (`cargo build --bin exact` with `CARGO_NET_GIT_FETCH_WITH_CLI=true`):

- **`docs/scripts/sync-docs-data.mjs`**: already updated to parse both Exact 2 (`shape` / `: RetType`) and Exact 3 Slate v1 (`type Name = { ... }` / `-> RetType`) syntax.
- **`scripts/setup-exact.mjs`**: extend to build `exact` with Rust `1.100.1` (`CARGO_NET_GIT_FETCH_WITH_CLI=true cargo build --bin exact`) and run `bun install --frozen-lockfile`.
- **`test-web.mjs`, `scripts/test-properties.mjs`, `scripts/fuzz-ui.mjs`, `docs/scripts/build-previews.mjs`**: build apps with `exact --static-web build <dir> --out <dist> [--dev] --json`, serve `<dist>` over loopback HTTP, run authored tests via `exact test`, and drive Chromium/WebKit checks via `tools/browser/launch.mjs` (`cdpBrowser()`) + `globalThis.exactClock` virtual time.
- **`.github/workflows/{ci,fuzz-ui,release}.yml`**: replace `bun .exact/checkout/scripts/exact.mjs setup --platform web` with Exact 3 CLI build + Playwright Chromium install.

## Sequence to Land Exact 3

1. Track upstream resolution for the remaining Exact 3 web blockers (`expo/exact#9771`, `#12518`, `#7777`).
2. Re-run `EXACT3_BIN=/path/to/exact node scripts/check-exact3.mjs --fixtures` against future `expo/exact` `main` commits.
3. Once blockers clear, run `exact migrate --write`, apply the mechanical renames (`key=` → `keydown=`, remove `pointercancel=`, `with { ... }`), port the test/preview harnesses and workflows (with `globalThis.exactClock` injection for timer-driven checks), verify all gates (`catalog:check`, `docs:check`, `docs:verify`, `test:pbt`, `test-web.mjs`, `docs:build`), and bump `compatibility.json` `"exact"`.
