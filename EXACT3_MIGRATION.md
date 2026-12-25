# Exact 3 (`main`) Migration Readiness Plan

As of `v0.10.0`, `@k3th3r/exact-ui-sdk` pins `expo/exact`'s `exact2-release` branch (`83a3c4f89a4629112ce03d86db538dfdd53f6eab`), where all 96 `.contract` modules, 2,935 verified web/accessibility checks, and 22 PBT properties pass cleanly.

Upstream `expo/exact` `main` (**Exact 3**) was most recently empirically assessed at [`722a96c9efebf3ef4374f93725d057b6c26d398d`](https://github.com/expo/exact/commit/722a96c9efebf3ef4374f93725d057b6c26d398d) (up from [`7190a9c6a7`](https://github.com/expo/exact/commit/7190a9c6a7715574d03480812f9c7f5ea0d40d41)) using the built `exact` binary (`cargo build --bin exact`), `exact migrate --write`, `exact check`, and `exact --static-web build` across all 96 `src/` modules, `scripts/pbt/app.contract`, and all 136 `test/` fixtures.

## 1. Previously Tracked Blockers — Resolved Upstream (`7190a9c6a7` → `722a96c9ef`)

The following blockers are now **verified resolved** on `expo/exact@722a96c9ef`:

1. **`atoms` / `atomFaces` / `role="none"` on plain-text `textarea` (`expo/exact#7668` closed for web; `#2789` reopened for native iOS/macOS `atomFaces`)**: verified passing on web for `TokenInput` (`src/components/token-input.contract`).
2. **`slot:` binding blocks (`expo/exact#3272`, `LLP 1035.005.000 D9`)**: verified supported by the Exact 3 parser/lowerer.
3. **`-exact-exit-animation` on `<dialog>` and popovers (`expo/exact#7667`, closed in [`b3f271a4b0`](https://github.com/expo/exact/commit/b3f271a4b0d2c8ab6601e7c514eba09614ab8961))**: full web playback landed for `Dialog`, `Drawer`, `SnapDrawer`, `HoverCard`, `Menu`, `Popover`, and `Tooltip` (stays modal through the last frame for `<dialog>`, closes immediately for app/input on popovers, supports unequal `scale`, reusable styles, conditional values, reduced motion, and no longer emits `web.motion-ignored`).
4. **WAI-ARIA attributes (`expo/exact#9771`)**: `aria-multiselectable`, `aria-readonly`, `aria-posinset`, `aria-setsize` (plus grid/carousel ARIA attrs) — **0 remaining errors**.
5. **`FocusEvent.within` (`expo/exact#9772`)**: verified on web across `focusin`/`focusout`/`focus`/`blur` — **0 remaining errors**.
6. **Layout/CSS attributes (`expo/exact#9773` / `#2788`)**: `position="fixed"`, `min-width="max-content"`, and logical spacing/inset properties (`padding-inline-*`, `margin-inline-*`, `inset-inline-*`) — **0 remaining errors** (`#2788` remains open only for logical popover `position-area="block-end span-inline-end"`).
7. **Math stdlib (`expo/exact#9774`)**: `sqrt`, `cbrt`, `sin`, `cos`, `atan2`, `exp`, `log`, `pow`, plus `formatDate(..., 0, "weekday" | "weekday-narrow")` and `aria-keyshortcuts="Mod+..."`. An isolated `color-math.contract` app now **passes** under the 32,768-step inline cap.
8. **Keyed `change(action)` tasks in `for` rows (`expo/exact#2776`, closed)**: components with local `state` can now run keyed `change(action)` tasks inside data `for` loops across web and native.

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

Running `exact migrate --write` across all 320 `.contract` files (`src/`, `test/`, `docs/previews/`, `scripts/pbt/`) at `722a96c9ef` succeeded on **303/320** files (`16` refused on `[migrate-scoped-property]`, `1` refused on `persist window` in `test/preferences/app.contract`).

Mechanical Exact 3 renames also required across `.contract` files:
- Element event `key=` → `keydown=` (LLP 1017 §8.1; 153 sites)
- Removed `pointercancel=` attribute (covered by `pointerup`; 61 sites)
- Legacy record copy `TypeName(base, k=v)` → `(base with { k: v })` (LLP 1249; 707 sites across 55 files; not yet rewritten by `exact migrate`)
- Literal arguments required for `.toFixed(N)` (0–100) and `formatNumber(..., "currency", "USD")` / `formatNumber(..., "decimal", N)`

## 3. Remaining Exact 3 Blockers (`722a96c9ef`)

After running `exact migrate --write` and the mechanical renames above, scanning all 136 `test/` fixtures with `exact --static-web build` passes **12/136** fixtures (up from **3/136** at `7190a9c6a7`: `drag`, `focus`, `focus-server`, `history-corpus`, `popover-server`, `popup-recipes`, `preferences-server`, `scroll-lock`, `selection`, `separator`, `spatial`, `testing`).

### Still Open on Filed Issues

| # | Exact 3 Refusal / Gap | Fixtures Hit | Upstream Issue | Details |
| --- | --- | --- | --- | --- |
| 1 | **`exact migrate` refuses `--*` custom properties** | 32 fixtures (16 files) | [`#9773`](https://github.com/expo/exact/issues/9773) | Web compiler now accepts `--*` custom properties on elements, but `exact migrate --write` still refuses all 16 files with `[migrate-scoped-property]`. |
| 2 | **`press` refused on non-roled `text` / `row`** | 22 fixtures (`20` `text`, `2` `row`) | [`#9771`](https://github.com/expo/exact/issues/9771) | Clickable label `text` (`label.contract`, `radio.contract`) and tooltip wrapper `row press=activated` (`tooltip.contract`). |
| 3 | **`foldAccents` missing from stdlib** | 17 fixtures | [`#9681`](https://github.com/expo/exact/issues/9681) | Blocks `text-match` and search/filter widgets. |
| 4 | **`compositionstart` removed on `input` / `textarea`** | 11 fixtures | [`#9772`](https://github.com/expo/exact/issues/9772) | `input` (`11`) and `textarea` (`4`) still reject `compositionstart`. |
| 5 | **`formatDate` missing `"weekday-short"`/`"month"`/`"month-short"` & missing `formatShortcut`** | 9 + 5 fixtures | [`#9774`](https://github.com/expo/exact/issues/9774) | `formatDate` accepts `"weekday"`/`"weekday-narrow"` but not `"weekday-short"`/`"month"`/`"month-short"`; `formatShortcut` still unknown. |
| 6 | **`persist window` parse error & root-only `exactTime`** | 1 + 1 fixtures | [`#7777`](https://github.com/expo/exact/issues/7777) | `persist window` fails in `test/preferences/app.contract`; `exactTime` restricted to root. |
| 7 | **SDK-side adaptations** | 5 + 4 + 2 fixtures | SDK-side | Literal `.toFixed(N)`, strict `aria-disabled` `bool`, `FileInput` `Picked[]` vs `string[]`, and splitting `scripts/pbt/app.contract` `evalColor` out of one giant `evalLine` view expression. |

### Newly Unmasked Static-Web Blockers (`722a96c9ef`)

Clearing `#9771`–`#9774` surfaced the next layer of Exact 3 static-web gaps (to triage/file once `#9771`/`#9772`/`#9774`/`#9681` land):

- **Enclosing-arm task/action capture** (9 fixtures): `Task ... reads ..., which belongs to an enclosing arm`.
- **Dynamic/conditional/duplicate `id` references** (8 fixtures): `announce`, `grid-focus`, `input-hints`, `meter`, `motion`, `progress`, `roving`, `timeline`, `toast`.
- **Missing static-web host resources/commands**: `ElementFromPoint` / `ElementsFromPoint` (4: `auto-scroll`, `cell-range`, `drag-preview`, `lasso`), `stopPropagation` / `preventDefault` web lowering (3: `announce`, `cell-range`, `toast`), `copy`/`paste` + `clipboard.write` (`cell-range`), `FormatDecimal` (1), `estimatedItemWidth`/`scrollFollowEnd`/`scrollStart` (1).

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
