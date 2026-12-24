# Exact 3 (`main`) Migration Readiness Plan

As of `v0.10.0`, `@k3th3r/exact-ui-sdk` pins `expo/exact`'s `exact2-release` branch (`83a3c4f89a4629112ce03d86db538dfdd53f6eab`), where all 96 `.contract` modules, 2,935 verified web/accessibility checks, and 22 PBT properties pass cleanly.

Upstream `expo/exact` `main` (**Exact 3**) was empirically assessed at [`7190a9c6a7715574d03480812f9c7f5ea0d40d41`](https://github.com/expo/exact/commit/7190a9c6a7715574d03480812f9c7f5ea0d40d41) using the built `exact` binary (`cargo build --bin exact`), `exact migrate --write`, `exact check`, and `exact --static-web build` across all 96 `src/` modules, `scripts/pbt/app.contract`, and all 136 `test/` fixtures.

## 1. Previously Tracked Blockers — Resolved Upstream (`7190a9c6a7`)

All three original Exact 3 blockers are now **resolved** on `expo/exact@7190a9c6a7`:

1. **`atoms` / `atomFaces` / `role="none"` on plain-text `textarea` (`expo/exact#2789`)**: verified passing on `TokenInput` (`src/components/token-input.contract`).
2. **`slot:` binding blocks (`expo/exact#3272`, `LLP 1035.005.000 D9`)**: verified supported by the Exact 3 parser/lowerer.
3. **`-exact-exit-animation` on `<dialog>` (`expo/exact#7836`)**: verified accepted on web without refusal for `Dialog` and `Drawer` (web beta waiver emits non-blocking `MOTION_IGNORED`; nodes unmount immediately without playback).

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

Running `exact migrate --write` across all 289 non-test `.contract` files (`src/`, `test/`, `docs/previews/`, `scripts/pbt/`) succeeded on **272/289** files (`16` refused on `[migrate-scoped-property]`, `1` refused on `persist window` in `test/preferences/app.contract`).

Mechanical Exact 3 renames also required across `.contract` files:
- Element event `key=` → `keydown=` (LLP 1017 §8.1; 151 sites across 73 files)
- Removed `pointercancel=` attribute (covered by `pointerup`; 61 sites)
- Legacy record copy `TypeName(base, k=v)` → `base with { k: v }` (LLP 1249; not yet rewritten by `exact migrate`)
- Literal arguments required for `.toFixed(N)` (0–100) and `formatNumber(..., "currency", "USD")` / `formatNumber(..., "decimal", N)`

## 3. Newly Discovered Exact 3 Blockers (`7190a9c6a7`)

After running `exact migrate --write` and the mechanical renames above, scanning all 136 `test/` fixtures and `scripts/pbt/app.contract` with `exact --static-web build` passed **3/136** fixtures (`test/popover-server`, `test/preferences-server`, `test/testing`) and revealed **9 concrete upstream compiler/runtime gaps** that currently block a full green migration:

| # | Exact 3 Refusal / Gap | Scope Hit | Upstream Issue | Details |
| --- | --- | --- | --- | --- |
| 1 | **Scoped CSS custom properties (`--*`) removed** | 8 core components + 8 test fixtures (`carousel`, `color-picker`, `image-cropper`, `rating`, `resizable`, `scroll-area`, `slider`, `waterfall`) | [`#9773`](https://github.com/expo/exact/issues/9773) | `[migrate-scoped-property]` and `` `box` has no attribute `--*` ``. Tests assert runtime `getComputedStyle(el).getPropertyValue(...)` for `--rating-fill`, `--carousel-progress`, `--color-picker-color`, `--slider-thumb-position`, `--scroll-area-overflow-*`, etc. |
| 2 | **Missing WAI-ARIA attributes** | 26 fixtures (`listbox`, `tree`, `waterfall`, multi-select pickers) | [`#9771`](https://github.com/expo/exact/issues/9771) | `` `column` has no attribute `aria-multiselectable` `` ("Contract does not carry it yet"), `` `column` has no attribute `aria-readonly` ``, `` `row` has no attribute `aria-posinset` `` / `aria-setsize`. |
| 3 | **`compositionstart` removed on `input` / `textarea`** | 15 fixtures (`trigger-menu`, `combobox`, `token-input`, etc.) | [`#9772`](https://github.com/expo/exact/issues/9772) | `` `input` has no attribute `compositionstart` `` / `` `textarea` has no attribute `compositionstart` ``. |
| 4 | **`FocusEvent.within` removed** | 10 fixtures (`dialog`, `drawer`, `menu`, `popover`, `navigation-menu`, etc.) | [`#9772`](https://github.com/expo/exact/issues/9772) | `` `FocusEvent` has no field `within`; available fields: `target`, `relatedTarget` ``. |
| 5 | **`press` refused on ARIA-roled `text` / `row`** | 26 fixtures | [`#9771`](https://github.com/expo/exact/issues/9771) | `` `press` on a `text`/`row`, which is no control `` even when explicit ARIA roles (`option`, `treeitem`, `gridcell`, `menuitem`) are set. |
| 6 | **Math / string / locale stdlib removed + 32768-step inline `fn` expansion cap** | Blocks `npm run test:pbt` (`color-math`, `gesture`, `viewport`, `shortcuts`, `text-match`, `date`) | [`#9774`](https://github.com/expo/exact/issues/9774), [`#9681`](https://github.com/expo/exact/issues/9681) | `sqrt`, `cbrt`, `sin`, `cos`, `atan2`, `exp`, `formatShortcut`, `foldAccents` (`#9681`), and `formatDate(..., "weekday"\|"month")` were removed from Contract stdlib. Even with pure-Contract Newton/Taylor replacements, Exact 3 inlines every `fn` call and `src/core/utilities/color-math.contract` exceeds the `32768`-step inline expansion limit. |
| 7 | **Removed layout/CSS attributes** | 10+ fixtures | [`#9773`](https://github.com/expo/exact/issues/9773) | `position="fixed"` refused (6 fixtures), `min-width="max-content"` refused (2 fixtures), logical CSS properties (`margin-inline-start`, `padding-inline-start`, `padding-inline-end`, `inset-inline-start`) refused. |
| 8 | **Per-request SSR & `persist window` & child `exactTime`** | 8 `*server*` fixtures + `preferences` + 2 timer fixtures | [`#7777`](https://github.com/expo/exact/issues/7777) (`persist window`) | Exact 2 `host/web-js/render.mjs` (including `Sec-CH-Prefers-Color-Scheme` per-request rendering) is replaced by static pre-rendering (`--static-web`); `persist window` fails to parse; `exactTime` is restricted to the root component. |
| 9 | **`FileInput` picker event type & strict `aria-disabled` bool** | 6 fixtures (`file-input`, etc.) | SDK-side adaptation | `fiTake` / `fileInputFromPicked` expect `Picked[]` where Exact 3 passes `string[]` (or vice versa); `aria-disabled` strictly requires `bool`. |

## 4. Test Harness & Setup Porting (Ready Once Blockers Clear)

Exact 3 replaces Exact 2's `scripts/agent.mjs`, `scripts/app-cli.mjs`, `scripts/app.mjs`, and `scripts/agent-launch.mjs` with the Rust `exact` CLI (`cargo build --bin exact` with `CARGO_NET_GIT_FETCH_WITH_CLI=true`):

- **`docs/scripts/sync-docs-data.mjs`**: already updated to parse both Exact 2 (`shape` / `: RetType`) and Exact 3 Slate v1 (`type Name = { ... }` / `-> RetType`) syntax.
- **`scripts/setup-exact.mjs`**: extend to build `exact` with Rust `1.100.1` (`CARGO_NET_GIT_FETCH_WITH_CLI=true cargo build --bin exact`) and run `bun install --frozen-lockfile`.
- **`test-web.mjs`, `scripts/test-properties.mjs`, `scripts/fuzz-ui.mjs`, `docs/scripts/build-previews.mjs`**: build apps with `exact --static-web build <dir> --out <dist> [--dev] --json`, serve `<dist>` over loopback HTTP, run authored tests via `exact test`, and drive Chromium/WebKit checks via `tools/browser/launch.mjs` (`cdpBrowser()`) + `globalThis.exactClock` virtual time.
- **`.github/workflows/{ci,fuzz-ui,release}.yml`**: replace `bun .exact/checkout/scripts/exact.mjs setup --platform web` with Exact 3 CLI build + Playwright Chromium install.

## Sequence to Land Exact 3

1. Track upstream resolution for the filed Exact 3 blockers (`expo/exact#9771`, `#9772`, `#9773`, `#9774`, plus `#9681` and `#7777`).
2. Re-run `EXACT3_BIN=/path/to/exact node scripts/check-exact3.mjs --fixtures` against future `expo/exact` `main` commits.
3. Once blockers clear, run `exact migrate --write`, apply the mechanical renames (`key=` → `keydown=`, remove `pointercancel=`, `with { ... }`), port the test/preview harnesses and workflows (with `globalThis.exactClock` injection for timer-driven checks), verify all gates (`catalog:check`, `docs:check`, `docs:verify`, `test:pbt`, `test-web.mjs`, `docs:build`), and bump `compatibility.json` `"exact"`.
