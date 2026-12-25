# Exact 3 (`main`) Migration Readiness Plan

As of `v0.10.0`, `@k3th3r/exact-ui-sdk` pins `expo/exact`'s `exact2-release` branch (`83a3c4f89a4629112ce03d86db538dfdd53f6eab`), where all 96 `.contract` modules, 2,935 verified web/accessibility checks, and 22 PBT properties pass cleanly.

Upstream `expo/exact` `main` (**Exact 3**) was most recently empirically assessed at [`0b814053b9465f0a89621426402d376f9eb82156`](https://github.com/expo/exact/commit/0b814053b9465f0a89621426402d376f9eb82156) (up from [`722a96c9ef`](https://github.com/expo/exact/commit/722a96c9efebf3ef4374f93725d057b6c26d398d) and [`7190a9c6a7`](https://github.com/expo/exact/commit/7190a9c6a7715574d03480812f9c7f5ea0d40d41)) using the built `exact` binary (`cargo build --bin exact`), `exact migrate --write`, `exact check`, and `exact --static-web build` across all 96 `src/` modules, `scripts/pbt/app.contract`, and all 136 `test/` fixtures.

## 1. Previously Tracked Blockers — Resolved Upstream (`7190a9c6a7` → `0b814053b9`)

The following blockers are now **verified resolved** on `expo/exact@0b814053b9`:

1. **`atoms` / `atomFaces` / `role="none"` on plain-text `textarea` (`expo/exact#7668` closed for web; `#2789` reopened for native iOS/macOS `atomFaces`)**: verified passing on web for `TokenInput` (`src/components/token-input.contract`).
2. **`slot:` binding blocks (`expo/exact#3272`, `LLP 1035.005.000 D9`)**: verified supported by the Exact 3 parser/lowerer.
3. **`-exact-exit-animation` on `<dialog>` and popovers (`expo/exact#7667`, closed in [`b3f271a4b0`](https://github.com/expo/exact/commit/b3f271a4b0d2c8ab6601e7c514eba09614ab8961))**: full web playback landed and empirically verified (**0** `web.motion-ignored` or exit-animation warnings across all 136 fixtures and standalone `<dialog>` + `popover="auto"` probe).
4. **WAI-ARIA attributes (`expo/exact#9771`)**: `aria-multiselectable`, `aria-readonly`, `aria-posinset`, `aria-setsize` (plus grid/carousel ARIA attrs) — **0 remaining errors**.
5. **`FocusEvent.within` (`expo/exact#9772`)**: verified on web across `focusin`/`focusout`/`focus`/`blur` — **0 remaining errors**.
6. **Layout/CSS attributes & scoped custom properties (`expo/exact#9773` closed, follow-up [`e216825bf9`](https://github.com/expo/exact/commit/e216825bf90e464b329637e1b9155d5ab11d8e5a) / `#2788`)**: `position="fixed"`, `min-width="max-content"`, logical spacing/inset properties (`padding-inline-*`, `margin-inline-*`, `inset-inline-*`), `exact migrate --write` preservation of `--*` / `var(--*)`, and standalone component `var(--*)` checks (`ImageCropperGrid`) all landed (**all 16 previously refused `--*` files migrate cleanly**; `#2788` remains open only for logical popover `position-area="block-end span-inline-end"`).
7. **Math & locale stdlib + web `fn` outlining (`expo/exact#9774`, closed)**: `sqrt`, `cbrt`, `sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `formatDate(..., 0, "month" | "month-short" | "weekday-short" | "weekday" | "weekday-narrow")` ([`9cadb4733b`](https://github.com/expo/exact/commit/9cadb4733b)), `formatShortcut("Mod+...")`, `aria-keyshortcuts="Mod+..."`, and web `fn` outlining all verified with **0 remaining errors** across all 136 fixtures (`test/calendar-alone` and `test/undo` now pass, and `scripts/pbt/app.contract` no longer hits the 32,768-step cap).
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

Running `exact migrate --write` across all 320 `.contract` files (`src/`, `test/`, `docs/previews/`, `scripts/pbt/`) at `0b814053b9` succeeded on **319/320** files (up from **303/320** at `722a96c9ef`; only `persist window` in `test/preferences/app.contract` remains refused).

Mechanical Exact 3 renames also required across `.contract` files:
- Element event `key=` → `keydown=` (LLP 1017 §8.1; 153 sites)
- Removed `pointercancel=` attribute (covered by `pointerup`; 61 sites)
- Legacy record copy `TypeName(base, k=v)` → `(base with { k: v })` (LLP 1249; 668–707 sites across ~55 files; not yet rewritten by `exact migrate`)
- Literal arguments required for `.toFixed(N)` (0–100) and `formatNumber(..., "currency", "USD")` / `formatNumber(..., "decimal", N)`

## 3. Remaining Exact 3 Blockers (`0b814053b9`)

After running `exact migrate --write` and the mechanical renames above, scanning all 136 `test/` fixtures with `exact --static-web build` passes **14/136** fixtures (up from **12/136** at `722a96c9ef` and **3/136** at `7190a9c6a7`: `calendar-alone`, `drag`, `focus`, `focus-server`, `history-corpus`, `popover-server`, `popup-recipes`, `preferences-server`, `scroll-lock`, `selection`, `separator`, `spatial`, `testing`, `undo`).

### Still Open on Filed Issues

| # | Exact 3 Refusal / Gap | Fixtures Hit | Upstream Issue | Details |
| --- | --- | --- | --- | --- |
| 1 | **`press` refused on non-roled `text` / `row`** | 27 fixtures (`23` `text`, `6` `row`/`group`) | [`#9771`](https://github.com/expo/exact/issues/9771) | Clickable label `text` (`label.contract`, `radio.contract`) and tooltip wrapper `row press=activated` (`tooltip.contract`). |
| 2 | **`foldAccents` missing from stdlib** | 21 fixtures | [`#9681`](https://github.com/expo/exact/issues/9681) | Blocks `text-match` and search/filter widgets. |
| 3 | **`compositionstart` removed on `input` / `textarea`** | 15 fixtures (`15` `input`, `9` `textarea`) | [`#9772`](https://github.com/expo/exact/issues/9772) | `input` and `textarea` still reject `compositionstart`. |
| 4 | **`persist window` parse error & root-only `exactTime`** | 3 fixtures | [`#7777`](https://github.com/expo/exact/issues/7777) | `persist window` fails in `test/preferences/app.contract`; `exactTime` restricted to root (`test/date`, `test/locale`). |
| 5 | **SDK-side adaptations** | 18 + 5 + 4 + 2 fixtures | SDK-side | Literal `.toFixed(N)` (`18`) & literal currency arg in `formatNumber`, stricter a11y lints (`5`), strict `aria-disabled` `bool` (`4`), and `FileInput` `Picked[]` vs `string[]` (`2`). |

### Newly Unmasked Static-Web Blockers (`0b814053b9`)

Clearing `#9773` and `#9774` surfaced the full next layer of Exact 3 static-web gaps (to triage/file once `#9771`/`#9772`/`#9681` land):

- **Dynamic/conditional/duplicate `id` references** (15 fixtures): `announce`, `attrs`, `carousel-alone`, `date-picker-alone`, `grid-focus`, `input-hints`, `popover`, `toast`, etc.
- **Enclosing-arm task/action capture** (14 fixtures): `Task ... reads ..., which belongs to an enclosing arm` (`avatar`, `carousel`, `change`, `connect`, `hold`, `image-cropper`, `sortable`, `transfer`, etc.).
- **Missing static-web host resources/commands & DOM events**: `ElementFromPoint` / `ElementsFromPoint` (6), `stopPropagation` / `preventDefault` web lowering (5), `scrollMetrics` missing from stdlib (3: `scroll-area*`), `ImageLoadEvent` / `load=` payload (3: `image-cropper*`), handler census mismatch (3), `copy`/`paste` + `clipboard.write` (3), `scrollFollowEnd`/`scrollStart`/`estimatedItemWidth` (2), `App source ... cannot be specialised` (2), `value needs finite constant alternatives` (2), action-chain state read-after-write (2), `PointerEvent.isPrimary` / `scale="1 1"` (`hold`), `intersect` windowed-list requirement (`carousel-alone`), `FormatDecimal` (`long-lists`), `dblclick` (`readme-lists`), dynamic `input` `type` (`input-history`).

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
