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

## 2. Exact 3 Web Runtime Status (Upstream)

Initial blockers assessed at `expo/exact@e4fd9cbfee498c45341e78d144c39624d40dfc93` have largely landed on Exact 3 `main`:

1. **Resolved — `-exact-exit-animation` web beta waiver (`expo/exact#7836`, closed)**: Exact 3 `main` now accepts `-exact-exit-animation` and layout transitions on the web without playback, unblocking compilation of `Dialog`, `Drawer`, `SnapDrawer`, `HoverCard`, `Menu`, `Popover`, and `Tooltip`.
2. **Resolved — plain-text `textarea` `atoms`/`atomFaces` + `role="none"` (`expo/exact#2789`, closed)**: Exact 3 `main` supports plain-text `textarea` `atoms`/`atomFaces` and `role="none"`, unblocking `TokenInput` and `TokenInputMenu`.
3. **Resolved — `slot:` binding blocks (`expo/exact#3272`, closed)**: Exact 3 `main` supports `slot:` binding blocks for compound part exposures.
4. **Remaining — Web session virtual clock**: `exact clock web +<ms>` is refused by the web host (`session/web/src/lib.rs:199`), whereas timer-driven accessibility checks (`Tooltip`, `HoverCard`, `Toast`, `AvatarDelayed`, `Announcements`, `Hold`) require deterministic virtual time (workable via `globalThis.exactClock` injection in Playwright).

## 3. Test Harness & Setup Porting

Exact 3 replaces Exact 2's `scripts/agent.mjs`, `scripts/app-cli.mjs`, `scripts/app.mjs`, and `scripts/agent-launch.mjs` with the Rust `exact` CLI (`cargo build --bin exact`):

- **`scripts/setup-exact.mjs`**: extend beyond `bun install` to build `exact-cli` with Rust `1.100.1`.
- **`test-web.mjs` & `scripts/test-properties.mjs`**: build fixtures with `exact --static-web build <dir> --out <dist> --dev --json`, serve `<dist>` over loopback HTTP, run authored tests via `exact test`, and drive Chromium/WebKit accessibility checks directly via `playwright-core` (reusing Exact 3's `tools/browser/launch.mjs` and `globalThis.exactClock`).
- **`scripts/fuzz-ui.mjs`**: build pilot fixtures with `exact build web` instead of `scripts/app-cli.mjs`.

## Sequence to Land Exact 3

1. Convert `.contract` sources and `test/` fixtures to Slate v1 and verify `exact check web` across all 135 fixtures (upstream web blockers `#2789`, `#3272`, and `#7836` have now landed on Exact 3 `main`).
2. Port `scripts/setup-exact.mjs`, `test-web.mjs`, `scripts/test-properties.mjs`, and `scripts/fuzz-ui.mjs` to the Exact 3 CLI + Playwright driver (with `globalThis.exactClock` injection for timer-driven checks).
3. Re-verify full web, WebKit, PBT, and Bombadil suites, then bump `compatibility.json` `"exact"` to Exact 3 `main` in the next release.
