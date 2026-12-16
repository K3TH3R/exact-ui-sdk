# Requests for the Exact team

These are changes to Exact that would close gaps in this SDK and in the apps built on it. The rows were filed upstream at [expo/exact](https://github.com/expo/exact) on 2026-12-02, grouped by theme as the Exact team asked in expo/exact#2698: one issue for each defect theme, one for each design request, and the inline expansion measurement as a comment on expo/exact#1110. A new row is filed the same way, after the author approves it. The standalone reproductions are public in the [examples repository](https://github.com/K3TH3R/exact-ui-sdk-gap-report), one folder under `repros/` for each issue.

How to use this list:
- When a batch finds an Exact limit that a change to Exact would remove, add a row here in the same change.
- The explanation lives in its README section. Link to it, and don't repeat it here.
- Delete a row once it is filed, refused or no longer needed. A filed row moves to "Filed" with its link until upstream resolves it.
- When Exact provides what a row asks for, move it to "Resolved upstream" with the Exact commit, and delete it once the SDK uses what Exact provides.
- File each issue with a standalone reproduction.

Every row was observed on the JS web target at the pinned Exact commit in [compatibility.json](compatibility.json) unless it says otherwise.

## Resolved upstream

Exact provides these at the pin (`5a5f6815`, on `expo/exact`'s `exact2-release` branch; Exact 3 on `main` introduces Contract Slate v1 syntax and currently refuses `-exact-exit-animation` and web `atoms`/`atomFaces`, tracked separately for the Exact 3 migration). Each was read in Exact's code and docs at the pin or at the commit it names; a row that says so was also run in a probe, and one the SDK already gets says which components get it and what still has to change before the row is deleted.

| Request | What it would close here | Resolved by |
| --- | --- | --- |
| Let a modal `dialog` play an exit animation when `close(id)`, Escape, `closedby` or a `command="close"` button closes it, as `-exact-exit-animation` does for an element an `if` removes. | Drawer, SnapDrawer, and Dialog now play `-exact-exit-animation` on close (AlertDialog stays instant for synchronous confirmation flows) | [856746450](https://github.com/expo/exact/commit/856746450) "Keep web dialogs modal through their exit animation", plus Apple and painted `dialog cancel preventDefault()` ([a7ef29b44](https://github.com/expo/exact/commit/a7ef29b44), [1c8d7f5fd](https://github.com/expo/exact/commit/1c8d7f5fd)) |
| Let a test hold a reply back before its `then` runs. | Tests can't observe a sending state between two presses, so Studio's double-send test is a race | [82be4bdc8](https://github.com/expo/exact/commit/82be4bdc8) (`answer fetch … after <ms>`) |
| Leave out a branch whose condition is constant where a component is used, such as an `if` on a prop its caller passes as a literal. | NumberInputScrubbed, SnapDrawer, and ImageCropperGrid can merge back once measured and refactored | [eee709cfe](https://github.com/expo/exact/commit/eee709cfe) over [832db236c](https://github.com/expo/exact/commit/832db236c) (closed `expo/exact#2279`) |
| Keep a component's own `let`/parameter names apart from caller-bound action props, and infer task-only action prop captures when the owner has props (`expo/exact#2784`, closed). | `CarouselRotation` dropped its hidden `resize=` workaround in `0.3.0`; Resizable and TokenInput can drop binding prefixes once refactored | [7d0303689](https://github.com/expo/exact/commit/7d0303689) (closed `expo/exact#2784`) |
| Let a component's `slot` expose bindings to its fill without overriding caller providers (`expo/exact#2777`, closed; follow-ups on `expo/exact#3272`). | Toolbar, ToggleGroup, HoverCard, Drawer, NavigationMenu, Timeline, Resizable, and `pageLocale` can adopt explicit `slot` exposures once library lint follow-ups settle | [70bb610cc](https://github.com/expo/exact/commit/70bb610cc) (closed `expo/exact#2777`; follow-ups on `expo/exact#3272`) |
| Give `press` `MouseEvent.detail` and `MouseEvent.pointerType`, give `PointerEvent.isPrimary`, keep mouse drags alive past the window edge on web, and keep stable-ancestor drags alive across web, painted, and Apple hosts (`expo/exact#2778`, closed). | Slider, Resizable, and RepeatButton guard `isPrimary`, and mouse drags survive past the window edge automatically; remaining pointer widgets can adopt `detail`/`isPrimary` once refactored | [6cd8ef2b0](https://github.com/expo/exact/commit/6cd8ef2b0), [2dd450fef](https://github.com/expo/exact/commit/2dd450fef), [dc3258283](https://github.com/expo/exact/commit/dc3258283), [76e190030](https://github.com/expo/exact/commit/76e190030), [a56401c72](https://github.com/expo/exact/commit/a56401c72), [8564e20a9](https://github.com/expo/exact/commit/8564e20a9), and [d08d56095](https://github.com/expo/exact/commit/d08d56095) (closed `expo/exact#2778`) |
| Accept a computed list ID in keyed `scrollIntoView(listId, key, …)`, answer `scrollMetrics(id)`, scroll the document with `scrollBy(x, y)`, and clamp virtualized list height cleanly (`expo/exact#2785`, closed). | ScrollArea uses `scrollMetrics(id)` and VirtualizedListbox now uses keyed `scrollIntoView(listId, key)` without its height probe; virtualized comboboxes and document `scrollBy(x, y)` remain optional refactors | [809b38af0b](https://github.com/expo/exact/commit/809b38af0b) through [e53d2b080](https://github.com/expo/exact/commit/e53d2b080) (closed `expo/exact#2785`) |
| Admit `visibility` in `transition` and `@keyframes` and viewport units in `translate` (`expo/exact#2788`, closed). | ScrollArea hide delays can move into CSS `visibility` transitions once refactored | [41653c8ce](https://github.com/expo/exact/commit/41653c8ce) and [16e2f04c1](https://github.com/expo/exact/commit/16e2f04c1) (closed `expo/exact#2788`) |

## Filed

| Request | Link | Next step |
| --- | --- | --- |
| Finish unifying caret preservation across all `atomFaces` changes (withdrawn pills, styled joins) after plain-text `atoms`, `role="none"`, and unified caret authority (`26b316fcc`) landed. | https://github.com/expo/exact/issues/2789 | When fixed, TokenInput and TokenInputMenu can remove `tokenInputKept` face retention; see exact.md TokenInputParts |
| Settle library lint and `describe` follow-ups for `slot` exposures (`expo/exact#2777`; library anatomy checks, slot-exposure diagnostics, and Lean slot exposures landed in `fdd772320` and `e2b25178e`). | https://github.com/expo/exact/issues/3272 | When fixed, Toolbar, ToggleGroup, HoverCard, Drawer, NavigationMenu, Timeline, Resizable, and `pageLocale` can adopt `slot` exposures cleanly |
