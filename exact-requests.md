# Requests for the Exact team

These are changes to Exact that would close gaps in this SDK and in the apps built on it. They are held here until the UI SDK primitives are done. Then they are filed together upstream at [expo/exact](https://github.com/expo/exact) as issues or pull requests, after the author approves each one.

How to use this list:
- When a batch finds an Exact limit that a change to Exact would remove, add a row here in the same change.
- The explanation lives in its [knowledge entry](../knowledge/exact.md) or its README section. Link to it, and don't repeat it here.
- Delete a row once it is filed, refused or no longer needed. A filed row moves to "Filed" with its link until upstream resolves it.
- Keep anything about this repository, its product or its people out of what is filed.
- File each issue with a standalone reproduction, as [UpstreamReports](../../AGENTS.md) requires.

Every row was observed on the JS web target at the pinned Exact commit in [exact.json](../../tooling/exact.json) unless it says otherwise.

## Accessibility attributes

| Request | What it would close here | Evidence |
| --- | --- | --- |
| Map `aria-multiselectable`. The compiler's WAI-ARIA lint lists it, but `contract/lower/src/tags.rs` has no mapping, so it is refused (`lower-unknown-attr`). | Multiple-choice Listbox, VirtualizedListbox and Combobox, and later Select, can't tell a screen reader they take several choices | exact.md ListboxKeys |
| Map `aria-autocomplete`, which the lint also lists. | Combobox and Autocomplete can't say their list autocompletes, or that Autocomplete completes inline | exact.md FieldPopup |
| Map `aria-posinset` and `aria-setsize`, which the lint also lists. | A virtualized list can't give each option its place in the whole list, as upstream's item `index` does | exact.md VirtualizedLists |
| Let an author set the role of a virtualized list's row wrapper, or leave it without one. `host/web-js/list.js` writes `role="listitem"` on every row. | Chrome exposes VirtualizedListbox's options as generic, so assistive technology finds a listbox with no options | exact.md VirtualizedLists |
| Accept `"mixed"` for `aria-checked`, and set a native checkbox's `indeterminate`. Today the prop is bool-only. | Checkbox can't show a partly checked parent, so CheckboxGroup writes an "N of M selected" description instead | exact.md AriaChecked |
| Map `aria-readonly`. | No read-only Listbox | SDK README, Listbox |
| Carry the `hidden` attribute, including `hidden="until-found"`. | Collapsible and Accordion can't let find in page or a link reveal closed content | exact.md RangesAndDisclosure |
| Leave out an ARIA attribute bound to an empty string, or give authors a way to remove it. Today it is written as an empty attribute. | Chrome reads an empty `aria-valuenow` as 0. Listbox writes `aria-activedescendant` as empty instead of removing it | exact.md RangesAndDisclosure, SDK README Listbox |

## Focus and events

| Request | What it would close here | Evidence |
| --- | --- | --- |
| Give `focus(id)` a `preventScroll` option (`host/web-js/commands.js` calls `.focus()` with no options). | Listbox's keys in its default focus mode also scroll the page or form around the list | SDK README, Listbox |
| Tell a `focusout` handler whether focus stayed inside an element, even when the new target has no ID. Today `relatedTarget` is `some("")` then. | Popover counts focus as inside only by an `<id>-` ID-prefix rule plus a press guard | exact.md PopoverFocus |
| Let a component hear its props change, or allow a keyed `change` task in a component used under a `for` over data. Today that is refused (`type-child-resource`). | Listbox keeps an old Tab stop after the value is cleared and restored. AvatarDelayed can't be used in lists. Focus parts can't react when their key changes | exact.md FocusCommand, Notifications |
| Give a key handler's `KeyboardEvent` the focused field's `selectionStart` and `selectionEnd`, as `InputEvent` has; it carries the key, modifiers, `code`, `repeat` and `isComposing` alone (contract/types/src/selection.rs:277). | Combobox can't move to the last chip on ArrowLeft from the start of text that is not empty, as upstream's does. Toolbar keeps each field's last reported caret in its own state to decide whether an arrow leaves the field, so two arrows that arrive before the field reports the first decide on the caret from before (8 of 8 native two-key bursts from the second position stayed in the field, where upstream's left it) | SDK README Combobox, exact.md RovingParts |
| Give a key handler's `KeyboardEvent` the DOM's `defaultPrevented`. | Toolbar moves focus on a key a handler around it already prevented in its capture phase, where upstream's leaves it | exact.md RovingParts |
| Make `stopPropagation()` in a key action also stop the DOM event, or say that it stops only Exact's handlers. Today it sets Exact's own `$stopped` mark (host/web-js/commands.js). | Toolbar keeps a disabled item's refused keys from the caller's Contract key handlers, as upstream does, but a page script's own DOM listener above it still hears them | exact.md RovingParts |
| Write `role` on a `link` whose `href` is empty, or keep one element as a `link`'s `href` empties and fills. Today a `link` without an `href` loses the link role and the authored `role` is not written. | A disabled toolbar link is another element than the enabled one, so a focused one that becomes enabled loses focus in WebKit 2388 and is refocused as a new element in Chromium, where upstream keeps its one element | exact.md RovingParts |
| Let a component hear a press outside its manual popover, or let `showPopover`'s `source` count as inside an auto popover for light dismiss. | Combobox and Autocomplete stay open after a press outside on a control that keeps focus in the field, where upstream's close | exact.md FieldPopup |
| Let a slot's fill read what the receiving component provides, or let a component declare named parts its caller fills. Today the fill keeps its caller's providers alone. | Toolbar takes its items only as data, so it can't hold the caller's own controls or a `Menu` or `Select` trigger, and a `Toggle` can't join a `ToggleGroup` placed around it | exact.md RovingParts, BehaviorPort |
| Give `PointerEvent` a `target`, as `FocusEvent` has. | Combobox can't tell a press on the empty space around its chips, which upstream turns into focus on the input, from a press on a chip | exact.md FieldPopup |
| Let a component's action scroll a virtualized list whose `id` comes from a prop. The list form of `scrollIntoView` needs a literal (`type-scroll-into-view`). | A caller-rendered virtualized list, as upstream's pattern, can't be scrolled by the component | exact.md VirtualizedLists |

## Runtime and compiler

| Request | What it would close here | Evidence |
| --- | --- | --- |
| Make `derive` inside a component evaluate once per change of what it reads, as `docs/contract-grammar.md` says, or correct the docs. Today it runs at every read. | Listbox's first render was quadratic until it moved its work into the `for` source | exact.md DeriveReads |
| Report a list-step trap where the author sees it, and don't poison the whole page when a `for` subject traps. Today a trapped action is refused silently (only the driver journal shows it), and a trap in a `for` subject stops every later commit. | Large lists fail with nothing on the page. The SDK's test harness reads the journal to catch it | exact.md EvaluationBudget |
| Make a handler's captured arguments current during a view transition. A commit that starts a transition leaves its tree update queued, so a key handled meanwhile reads a `for` item from before the commit. | VirtualizedListbox checks its captured index on every action and rebuilds it, which limits keys during a transition to 4,500 options | exact.md EvaluationBudget |
| Write a field's bound `value` into it when an action assigns it again, even unchanged, or give actions a command that does. Today the field keeps the text typed since the value last changed. | Autocomplete writes an inline completion its caller already holds with `setRangeText`; a refused change leaves the typed text in Autocomplete's field and the refused option in Select | exact.md FieldPopup, SDK README Select |
| Warn whenever an action reads a state write through an action it calls. At this pin `analyze-read-after-assign` fires for a direct read and for action props a component calls in turn, but an action that set a state and then called a second action reading it went without one. | An action that read a write through a called action sent the wrong request, with no warning | exact.md ActionWrites |

## Test driver

| Request | What it would close here | Evidence |
| --- | --- | --- |
| Let a test hold a reply back before its `then` runs. | Tests can't observe a sending state between two presses, so Studio's double-send test is a race | exact.md StalePress |
| Judge the screen under an app's own `alertdialog`: `largestText` returns null while one is open. | The SDK's harness has to hide the alert from `largestText` to judge AlertDialog's text | exact.md SystemAlert |
| Keep the driver's agent adapter when the page follows a link to a fragment of itself, and keep the page's route and query when a development page follows one. Today the driver's next step fails with "the page has no agent adapter" and the run ends, and in WebKit 2388 Enter on a `#help` link of a development page at `/settings?view=editor` loaded the build's base path with `#help`, dropping the route and the query. | The SDK's checks can't follow a toolbar link and read the page's hash, so they hold the link's click and read its href | exact.md RovingParts |
| Let a test's `request` step carry a cookie. | A test's `request` step can't reach an endpoint that needs the session cookie | exact.md TestServer |
| Give a Rust data source's `Request` a credentials setting. | A Rust data source can't keep Studio's session in a Contract test | exact.md RustRequests (read in the code, not run) |

## Filed

| Request | Link | Next step |
| --- | --- | --- |
| A driver clock jump shows the page every frame or only the end, depending on whether the app holds a symbol image | [expo/exact#1283](https://github.com/expo/exact/issues/1283) | When it's resolved, drop the SDK's 16 ms step workaround if jumps become consistent. Then delete the repro repository and its deploy key (exact.md AgentClockFrames) |
