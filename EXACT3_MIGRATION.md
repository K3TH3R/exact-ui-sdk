# Exact 3 (`main`) Migration Readiness Plan

As of `v0.9.0`, `@k3th3r/exact-ui-sdk` pins `expo/exact`'s `exact2-release` branch (`83a3c4f89a4629112ce03d86db538dfdd53f6eab`), where all 95 `.contract` modules, 2,912 verified web/accessibility checks, and 22 PBT properties pass cleanly.

Upstream `expo/exact` has switched `main` to **Exact 3** (assessed at `e4fd9cbfee498c45341e78d144c39624d40dfc93`). Full migration to Exact 3 requires resolving three categories of breaking changes and runtime gaps:

## 1. Contract Slate v1 Syntax Migration (`LLP 1248`)

Exact 3's `exact check` retires legacy Exact 2 syntax across all 95 `.contract` modules and 135 `test/` fixtures:

| Legacy Exact 2 syntax | Exact 3 Slate v1 syntax | Diagnostic code |
| --- | --- | --- |
| `shape Name` (indented fields) | `type Name = { field: Type, ... }` | `syntax-legacy-shape` |
| `fn name(args): RetType = ...` | `fn name(args) -> RetType = ...` | `syntax-legacy-fn-return` |
| `and` / `or` / `not` | `&&` / `\|\|` / `!` | `syntax-legacy-boolean-op` |

Run `EXACT3_BIN=/path/to/exact node scripts/check-exact3.mjs` to measure exact per-file diagnostic counts against any Exact 3 build. Baseline at `e4fd9cbfe` across all 95 `.contract` modules (`0/95` passing):

- `2282` `syntax-legacy-fn-return`
- `686` `syntax-legacy-shape`
- `152` `syntax-legacy-boolean-op`
- `22` `analyze-no-component` (library modules without a root `component` checked standalone)
- `10` `lower-unknown-attr`
- `8` `syntax-children-without-slot`
- `4` `syntax-legacy-else-if`
- `4` `analyze-root-props`
- `2` `type-each-list`

## 2. Exact 3 Web Runtime Blockers (Upstream)

Assessed at `expo/exact@e4fd9cbfee498c45341e78d144c39624d40dfc93`:

1. **`-exact-exit-animation` refused on web** (`web/ELEMENTS-AND-STYLES.md:79`): blocks exit animations currently adopted by `Dialog`, `Drawer`, `SnapDrawer`, `HoverCard`, `Menu`, `Popover`, and `Tooltip`.
2. **`atoms` / `atomFaces` restricted & refused on web** (`contract/lower/src/atoms.rs:17`, `web/src/props.rs:312`): compiler requires literal `markup="markdown"` and the web projector refuses atom behavior, blocking `TokenInput` and `TokenInputMenu`.
3. **Web session virtual clock refused** (`session/web/src/lib.rs:199`): `exact clock web +<ms>` is explicitly refused by the web host, whereas timer-driven accessibility checks (`Tooltip`, `HoverCard`, `Toast`, `AvatarDelayed`, `Announcements`, `Hold`) require deterministic virtual time (workable via `globalThis.exactClock` injection in Playwright).
4. **Slot exposures** (`contract/syntax/src/parser/component.rs:237`): plain and named `slot` work, while Exact 2's slot-exposure provider block (`expo/exact#3272`) is not yet present.

## 3. Test Harness & Setup Porting

Exact 3 replaces Exact 2's `scripts/agent.mjs`, `scripts/app-cli.mjs`, `scripts/app.mjs`, and `scripts/agent-launch.mjs` with the Rust `exact` CLI (`cargo build --bin exact`):

- **`scripts/setup-exact.mjs`**: extend beyond `bun install` to build `exact-cli` with Rust `1.100.1`.
- **`test-web.mjs` & `scripts/test-properties.mjs`**: build fixtures with `exact --static-web build <dir> --out <dist> --dev --json`, serve `<dist>` over loopback HTTP, run authored tests via `exact test`, and drive Chromium/WebKit accessibility checks directly via `playwright-core` (reusing Exact 3's `tools/browser/launch.mjs` and `globalThis.exactClock`).
- **`scripts/fuzz-ui.mjs`**: build pilot fixtures with `exact build web` instead of `scripts/app-cli.mjs`.

## Sequence to Land Exact 3

1. Track upstream resolution of web `-exact-exit-animation` and web `atoms`/`atomFaces` (or design lossless fallback behavior).
2. Convert `.contract` sources and `test/` fixtures to Slate v1 and verify `exact check web` across all 135 fixtures.
3. Port `scripts/setup-exact.mjs`, `test-web.mjs`, `scripts/test-properties.mjs`, and `scripts/fuzz-ui.mjs` to the Exact 3 CLI + Playwright driver.
4. Re-verify full web, WebKit, PBT, and Bombadil suites, then bump `compatibility.json` `"exact"` to Exact 3 `main` in the next release.
