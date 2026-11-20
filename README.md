# Exact UI SDK

A workspace package for developers building [UI SDK](https://ui-sdk.dev/) interactions in Expo Exact. Look up an upstream name in the [compatibility catalog](CATALOG.md) to find its Contract implementation or native recipe and the specific interactions tested on web.

## Submit a text field

`Field` composes `Label` and `Input` into a controlled text field with a visible label and a description. Pressing the label focuses the input. A validation error marks the input invalid and joins the hint in its accessible description. `Button` uses a native button and disables activation when either `disabled` or `pending` is true. While pending, the button keeps keyboard focus and exposes its busy state. Contract binds `aria-busy` and `aria-disabled` as booleans, so once the request settles they read `false` where upstream removes them. Keep its label stable and announce progress in a separate status region. The caller owns request state, so a failed request leaves no error state on the button. Give each control a unique ID.

```contract
use Button from "exact-ui-sdk"
use Field from "exact-ui-sdk"

component Search
  props
    query: string
    error: string
    pending: bool
    onEdit: action
    onSearch: action
  action submit
    if not pending
      onSearch(query)
  view
    column
      Field(id="query", label="Search", hint="Enter a search term.", error=error, value=query, autocomplete="off", inputMode="search", onInput=onEdit, onSubmit=submit)
      Button(id="search", label="Search", disabled=false, pending=pending, onPress=submit)
```

Both Return and the button call `submit`. The caller owns the field value, validation error and request state. Set pending when dispatching the request and clear it when the request settles. Contract has no form element, so native constraint validation, field names, submit and reset buttons and `required` do not apply.

Not implemented in `Field`:

- field sets
- labels wrapping fields
- field parts used outside a field
- fields around controls other than text inputs
- a disabled field
- a control's own description
- required marking
- custom rendering
- data attributes
- server rendering
- errors routed by field name
- a read-only field
- input types other than text
- cancelable changes
- a controller
- a `debug` option that logs each change
- fields around input groups

Not implemented in `Button`:

- an error state from a failed press
- pending from a returned Promise
- aria-busy and aria-disabled written as false rather than removed
- data attributes
- a Loading announcement after a second
- focusable-when-disabled buttons
- the press source
- rendering as a link
- rendering as another element
- server rendering
- disabling by a field set

## Label a control

`Label` names a control by its ID. Put the label's ID in the control's `aria-labelledby`. Pressing the label focuses the control, whether by a tap, a mouse click or a click with no pointer events, such as a script's `click()`; a right click or a press that starts elsewhere does not, and each tap acts once. The label acts on the `click` a press delivers. The checks verify a tap under emulated touch in Chromium and in Playwright's pinned WebKit 2388. In WebKit 2370 a tap on a label delivers no `click`, so it does nothing. Physical iOS Safari is unverified, so a tap there is a known risk; verifying it on a real iOS device is a follow-up. The label is focusable without being a Tab stop, so when something focuses the label itself, as a dialog opening on it does, it passes the focus on to the control. A pressable label is at least 24 px tall, the smallest target `verify` accepts. Pass the control's disabled state as `disabled`: a disabled label is plain text that takes no focus and moves none, so a dialog opening on a disabled control focuses the next one instead of the label. Pressing the label of a disabled control leaves focus where it was. Because the label looks up the control when pressed, the control may render after it. For a radio group, pass the checked radio's ID so that the press reaches it. `Input` is a controlled native input that takes its name, description, invalid state, `disabled` and `readOnly` from the caller. `InputClear` appears while its input holds text and is neither disabled nor read-only. Pressing it calls `onClear` and returns focus to the input.

```contract
use Input, InputClear, Label from "exact-ui-sdk"

component Website
  props
    url: string
    onEdit: action
    onClear: action
    onSave: action
  view
    column
      Label(id="website-label", control="website", label="Website", disabled=false)
      row
        Input(id="website", value=url, type="url", autocomplete="url", inputMode="url", labelledBy="website-label", describedBy="", invalid=false, disabled=false, readOnly=false, onInput=onEdit, onSubmit=onSave)
        InputClear(id="website-clear", control="website", value=url, label="Clear website", disabled=false, readOnly=false, onClear=onClear)
```

Use `Field` when the control also needs a hint and an error. Exact keeps typed text in a field whose bound value does not change, so `Input` never waits for the caller's value.

Not implemented in `Label`:

- toggling a checkbox or switch from its label
- wrapping a control inside a label
- data attributes
- server rendering

Not implemented in `Input`:

- required marking
- change reasons
- cancelable changes
- a `debug` option that logs each change
- field sets
- a controller
- adornment text in an input group
- custom rendering
- right-to-left layout
- data attributes
- server rendering
- disabling by a field set

## Enter a one-time code

`OTPInput` shows one slot per character. The slots draw the value of a single native input with `autocomplete="one-time-code"` and a numeric keyboard for digits. Assistive technology meets one text box named by the visible label, and the slots are hidden from it. The code takes one tab stop. `length` is required because Contract props have no defaults. It is rounded down, and a value below 1 counts as 1. Typing fills the slots in order, and the input drops characters that `pattern` (`digits`, `letters` or `alphanumeric`) rejects. Pasting `123-456`, or inserting a whole code at once as autofill does, removes whitespace (including thin and no-break spaces) and dashes, turns full-width letters and digits into ASCII, and fills the slots. A paste is applied at the `beforeinput` the browser sends for it, from that event's selection and text, as upstream's `insertCode` computes it, so a selection a `selectionchange` has not reported yet still counts. A paste that leaves the code unchanged writes nothing and keeps the selection and its direction; one that changes it reaches `onChange` once, already cleaned and cut to `length`, with at most one `onComplete`, and no `input` listener sees a longer or unclean value. A paste whose result does not depend on the selection, a code at least `length` long, any code into an empty field, or text the pattern rejects, is applied at the paste event itself, which also covers a paste a script dispatches and one an earlier listener cancels but lets through; the browser's insertion is cancelled, so it is applied once; a synthetic `insertFromPaste` a script sends after it, which no browser does, counts as a second paste. Contract gives a paste event no selection and a library component no deferred task, so a shorter code pasted into a non-empty field waits for the browser's `beforeinput`: when none follows, because a script dispatched the paste or an earlier listener cancelled it, it inserts nothing, where upstream inserts it at the selection. While an input method composes, Exact holds a written value until the composition ends, so the field shows the composing text until then. The Exact driver's `type <id> paste <text>` inserts the text after an uncancelled paste event, which the component takes as an insertion of several characters. A paste holding any other character changes nothing. The arrow keys, Home and End move between slots. When the browser collapses the selection to a caret inside the code, the slot after it is selected, or the one before it when the caret moved back from a selected slot, with that selection direction, as upstream does. Pressing a slot selects it. Typing replaces the selected character, including in a full code. Backspace deletes. While the code has focus, the active slot draws an outline, and an empty active slot also draws a caret. The slots and the native field show `value` filtered by `pattern` and cut to `length`, as upstream does, without calling the caller back. If the caller changes `value`, the active slot moves to the end of the new code. While an input method composes, a candidate that already fits the pattern is accepted at once and can complete the code before the composition ends, as upstream does. A candidate that needs cleaning, such as full-width digits, reaches `onChange` cleaned at once, and `onComplete` waits until the composition ends or a fitting candidate replaces it. A cancelled composition does not complete. Pressing a disabled code moves no focus, and a disabled code refuses every paste, insertion and `input`.

```contract
use OTPInput from "exact-ui-sdk"

component Verify
  props
    code: string
    error: string
    onEdit: action
    onVerify: action
  view
    OTPInput(id="code", label="Verification code", hint="Enter the 6-digit code we sent.", error=error, value=code, length=6, pattern="digits", disabled=false, onChange=onEdit, onComplete=onVerify)
```

The caller owns the code, delivery, verification and the error. `onChange` receives each accepted code. `onComplete` runs after `onChange` whenever a change fills every slot, whether by typing, paste, autofill or replacing a character in a full code. Deleting a character does not run it. An error marks the input invalid and joins the hint in its description, as in `Field`. When verification fails, set the error, set `value` to `""` and call `focus(id)` to return to the code. Contract has no form element, so form `name`, `required`, `form`, reset and constraint validation do not apply.

Not implemented in `OTPInput`:

- custom patterns
- overrides of `inputMode` or `autocomplete`
- a `textAlign` option
- a `debug` option that logs each change
- a controller
- cancelable changes with reasons
- read-only state
- groups or separators
- custom slot rendering
- data attributes
- password-manager badge spacing
- right-to-left arrows
- server rendering
- undo after a paste
- a partial paste into a non-empty code that no browser insertion follows
- disabling by a field set

Normalization covers only full-width ASCII letters and digits, because Contract has no `normalize`; other forms that upstream's NFKC maps, such as `①②③④⑤⑥`, are rejected. Composed text that the pattern rejects stays visible until the next edit, because Contract has no `compositionend` handler. On touch hosts, a tap selects the slot when the finger lifts, and the input's own long-press paste menu is not offered. Touch on the slots, autofill and native hosts have no recorded tests. Composition has one, in Chromium on the web only: the paste check composes `に` in the empty code through the DevTools protocol's `Input.imeSetComposition`, pastes `2` at the caret, checks that the caller receives `2` once and no `input` listener sees the composing text, then ends the composition with `Input.insertText` and checks that the field shows `2`. Other input methods, other browsers and mobile keyboards are unverified.

## Use a confirmation dialog

Declare `exact-ui-sdk` as a dependency. Within this workspace the version is `workspace:*`. The caller owns the session and the action that ends it.

```contract
use AlertDialog from "exact-ui-sdk"

component ConfirmationExample
  state answer = ""
  action confirm
    answer = "Applied"
  action keep
    answer = "Kept"
  view
    column
      button "Review" commandfor="review" command="show-modal"
      AlertDialog(id="review", title="Continue?", description="Apply this change?", confirmLabel="Apply", cancelLabel="Cancel", destructive=false, onConfirm=confirm, onCancel=keep)
      text answer
```

Give each instance a unique dialog ID. It opens with focus on Cancel, and Tab and Shift+Tab move between its two actions, also after a press beside it has put focus on the dialog itself. Cancel and Escape dismiss it and call `onCancel` once it has closed, and a press beside it does nothing. It can open over another modal dialog. Confirm closes it and then calls `onConfirm`, never `onCancel`. Both run after the dialog has closed and focus has returned, so either can change the question and call `showModal(id)` to ask the next one at once; a caller that asks several questions keeps its own queue that way. Focus returns to what opened it, whether a press, a key or an action's `showModal(id)`. If a confirmation removes the opener, the caller chooses a surviving focus target. An AlertDialog left open on a route that another route covers stays over the new route, so close it before navigating. Native hosts remain unverified.

Not implemented in `AlertDialog`:

- asynchronous actions
- a controller with payloads
- a queue of questions
- open from the start
- focus return beyond the opener
- hiding with a covered route
- an entrance animation

## Ask for something in a dialog

`Dialog` is a modal dialog around any content: a field, an `OTPInput`, a `RadioGroup` or another `Dialog`. It is a native modal `dialog` with the `dialog` role and `aria-modal`, named by its title and described by its description. `DialogTrigger` opens it and says it has a dialog popup, with no `aria-expanded`; an action can open it with `showModal(id)` instead. Opening focuses the first focusable element in it, as the browser does: a `Label` there passes that focus on to its control, so a `RadioGroup` opens on its checked radio, and a dialog with nothing focusable focuses itself. While it is open the rest of the page leaves the accessibility tree. Tab and Shift+Tab move through its controls in the browser's order, and at either end they move to the dialog itself, which is focusable but no Tab stop, and from there on to the other end, a checked radio included, passing over disabled and removed controls; Tab and Shift+Tab never take focus out of it. A focused control that is disabled or removed while the dialog is open leaves focus on the page, as the browser does, and no event reaches the dialog until focus comes back. After a removal, the next Tab or Shift+Tab continues from where the control was, in Chromium and WebKit alike. After disabling, Chromium also continues from where the control was, so after the last control the first Tab leaves focus on the page and the second reaches the first control, and before the first Shift+Tab does the same in reverse, while WebKit's next Tab reaches the first control and its next Shift+Tab the last, wherever the disabled control was. A caller that disables the focused control, such as an `OTPInput` while a code is checked, can call `focus(id)` to place focus itself. Escape and `DialogClose` close it, and so does a press outside when `closeOnOutsidePress` is true; a press that starts or ends inside it, a right click, or an Escape an input method is composing leaves it open. Focus returns to the trigger, or to whatever had focus when an action opened it.

```contract
use Dialog, DialogClose, DialogTrigger, OTPInput from "exact-ui-sdk"

component Confirm
  props
    code: string
    onEdit: action
    onCode: action
    onDone: action
  view
    column
      DialogTrigger(id="confirm-trigger", dialog="confirm", label="Confirm it is you")
      Dialog(id="confirm", title="Confirm it is you", description="Enter the code we sent.", closeOnOutsidePress=false, onClose=onDone)
        OTPInput(id="confirm-code", label="Verification code", hint="", error="", value=code, length=6, pattern="digits", disabled=false, onChange=onEdit, onComplete=onCode)
        DialogClose(id="confirm-cancel", dialog="confirm", label="Cancel")
```

Give the dialog a unique ID. `onClose` runs once the dialog has closed and focus has returned, however it closed: Escape, a Close button, a press outside or `close(id)` from an action. So it can open the next dialog at once, and that one returns focus to the trigger. The caller owns what the dialog asks; to close it from an action, such as after `onComplete`, call `close(id)`. A `Dialog` inside another's content opens over it, and Escape, its Close button and a press outside close only the top one. Contract binds `aria-describedby`, so a dialog without a description has it empty rather than removed. Native hosts remain unverified.

Not implemented in `Dialog`:

- a controller with payloads
- open from the start
- a non-modal dialog
- refusing dismissal while a form is dirty
- open-change reasons and return values
- asynchronous close actions
- focus return beyond the opener
- initial and final focus options
- a dialog named by its trigger
- scroll locking
- persistent elements outside the dialog
- keyboard shortcuts on triggers
- entrance and exit animations
- sheet presentation
- rendering into a container or inline
- hiding with a covered route
- custom rendering
- data attributes
- server rendering
- Tab and Shift+Tab wrapping straight between the last control and the first
- keeping focus in the dialog when its focused control is disabled or removed
- a positive tabindex in the dialog's Tab order
- an iframe at an edge of the dialog's Tab order
- a radio group whose checked radio is behind the dialog
- focusing the dialog itself on a touch press
- Escape marked as handled for an ancestor
- aria-describedby written empty rather than removed
- closing nested dialogs with their parent
- Android's back gesture
- a `debug` option that logs each change

## Choose an action from a menu

`Menu` renders its trigger, a button that says it has a menu popup and whether it is expanded, and a native popover with the `menu` role named by the trigger, below the trigger and lined up with its left edge. Put `MenuItem`, `MenuCheckboxItem`, `MenuRadioItem`, `MenuGroup` and `MenuSeparator` inside. Exact's web host gives the rows the `menuitem` role, focuses the first item as the menu opens and returns focus to the trigger as it closes, moves between items with the arrow keys, wrapping, and with Home and End, skipping group labels and separators, and moves to the next item whose name starts with what was typed. Enter, Space and ArrowDown on the trigger open the menu on its first item, and ArrowUp on its last. Escape, a press outside, a second press on the trigger, Tab and Shift+Tab close it. Escape returns focus to the trigger, Tab and Shift+Tab then move on from it, and a press outside leaves focus where the press put it.

```contract
use Menu, MenuItem, MenuSeparator from "exact-ui-sdk"

component RowActions
  props
    onRemove: action
    onMakeOwner: action
    canRemove: bool
  view
    Menu(id="row-actions", label="Actions", disabled=false)
      MenuItem(id="row-owner", menu="row-actions", label="Make owner", disabled=false, onSelect=onMakeOwner)
      MenuSeparator()
      MenuItem(id="row-remove", menu="row-actions", label="Remove", disabled=(not canRemove), onSelect=onRemove)
```

Give each item its menu's ID. Choosing a `MenuItem` with a press or Enter closes the menu and then runs `onSelect`, once focus is back on the trigger, so an item that calls `showModal(id)` opens a dialog that returns focus to the trigger. A disabled item has `aria-disabled`, and pressing it does nothing and leaves the menu open; Exact's arrow keys and typeahead pass over it, where upstream lets it take focus. `MenuCheckboxItem` and `MenuRadioItem` are controlled: they pass the new state to `onChange`, keep the menu open and show what the caller holds. `MenuGroup` names its rows by a visible label. A disabled trigger is a disabled button. Exact places a popover only by physical areas (`lower-css-position-area`), so the menu does not follow the text direction. Native hosts remain unverified.

Not implemented in `Menu`:

- submenus
- disabled items the arrow keys and typeahead reach
- an outside press that only closes the menu
- a press on a scrollbar outside that keeps the menu open
- context menus
- a controller with payloads and triggers outside the menu
- a controlled open state
- open from the start
- menus as data, with registered shortcuts
- shortcut hints
- item icons
- asynchronous actions
- items that keep the menu open after choosing
- open-change and value-change reasons, and canceling them
- refusing dismissal
- a modal menu, or one whose outside press reaches the page
- arrow keys that stop at the ends
- placement options, right-to-left placement and flipping
- a typeahead label apart from the item text
- a disabled trigger that stays focusable
- press, drag and release to choose an item
- closing when the window loses focus
- focus return beyond the trigger
- content rendered only while the menu is open
- sheet presentation
- entrance and exit animations
- rendering into a container
- custom rendering and links
- data attributes
- server rendering
- a `debug` option that logs each change

## Choose one option

`RadioGroup` is a labelled `radiogroup` of native radios, one per `RadioOption`, each named by its own label and described by its description when it has one. The group is described by its hint. The browser gives the group one Tab stop: its checked radio, or with nothing checked its first enabled radio when Tab enters the group and its last when Shift+Tab does. A checked radio that is disabled leaves the group's keyboard order, and the enabled radios are then a group with nothing checked, so they keep the Tab stop in Chromium and WebKit alike; the arrow keys move to the next or previous enabled radio and check it, wrapping, with Left and Right mirrored right to left; Space checks the focused radio and Enter checks nothing. Pressing an option's label checks it and focuses its radio, and pressing the group's label focuses the checked radio, or the first enabled one.

```contract
use RadioGroup, RadioOption from "exact-ui-sdk"

component InviteRole
  props
    role: string
    onRole: action
  view
    RadioGroup(id="invite-role", label="Role", hint="", value=role, options=[RadioOption(value="member", label="Member", description="Can use the workspace.", disabled=false), RadioOption(value="owner", label="Owner", description="Can also manage members.", disabled=false)], disabled=false, onChange=onRole)
```

The caller owns `value` and receives each choice in `onChange`; a caller that keeps the old value keeps the old radio checked. `disabled` disables the group and every radio in it, and an option's `disabled` disables that radio, which then gives up the Tab stop. Each radio's ID is the group's ID and the option's value joined by a hyphen, so give options unique values that make valid IDs. Contract has no form element, so `name` submission, `required`, reset and constraint validation do not apply. Contract does not carry `aria-readonly`, so there is no read-only group. Native hosts remain unverified.

Not implemented in `RadioGroup`:

- a read-only group
- required marking
- a radio indicator and its animation
- a controller
- change reasons and canceling them
- arrow keys that stop at the ends
- disabling by a field set
- radios with content beyond a label and a description
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Check compatibility

From the monorepo root, after installing workspace dependencies and setting up the pinned Exact toolchain, run the SDK fixture and its Calliope consumer:

```sh
export EXACT="$(node product/tooling/exact.mjs path)"
pnpm --filter exact-ui-sdk run test:web
pnpm --filter @musefunnel/calliope run test:web
```

For a standalone SDK checkout, set `EXACT` to the prepared Expo Exact checkout and run `bun test-web.mjs` from the package directory. Each fixture imports its subject by package name in an isolated temporary app.

Two kinds of test run: the web tests in [test/app.test.contract](test/app.test.contract), and the accessibility checks in [test/app.ax.mjs](test/app.ax.mjs). The layout checks run Exact's own largest-text pass (`largestText` in scripts/verify.mjs, the one `verify` runs: a 390×844 window at a 53 px root font, iOS's body at its largest) with each component open, an AlertDialog, a Dialog with a field, a nested Dialog or an `OTPInput`, a Menu, a RadioGroup, the first screen and the single-fixture pages, and fail on any clipped, overflowing, overlapping or squeezed text it reports, except where an open menu or a nested dialog lies over the page or dialog under it, as they are meant to; the Menu check also requires the menu to fit the window's width. Exact's `verify` itself reports these findings without failing, takes about five minutes over this fixture, and reported none at the largest size and none at the default size other than the fixture's page-by-state warning when last run; it is not part of `test:web`. The checks named `WebKit:` drive the same build in Playwright's WebKit, the one Exact's Playwright pins, with touch where they say so; they need it installed once with `node $EXACT/node_modules/playwright-core/cli.js install webkit`, and fail on any console error or uncaught exception in their pages. `EXACT_UI_SDK_WEBKIT_CLIENTS`, a colon-separated list of other `playwright-core` directories, runs them again in each one's WebKit, such as Playwright 1.64.1's WebKit 2370 installed outside the repository, where the label tap checks fail as described under Label. The checks drive the same fixture app and read Chrome's accessibility tree through the Exact driver's `tree --ax`, plus DOM attributes on web. Some checks find controls by role and accessible name and press, focus or type into them; a lookup matches names as Playwright's `getByRole` does, a case-insensitive substring unless upstream asks for the exact name, and counts every match in the tree, with or without a test ID. A press on a label's text finds it as `getByText` with `exact: true` does, and requires exactly one match; text lookups, error filters and accessible names are normalized as Playwright 1.65.1 does, dropping soft hyphens and zero-width spaces and collapsing whitespace, and text lookups reach into open shadow roots. On the OTP Input page, keys that upstream types into whatever has focus go through the DevTools protocol's key events with no wait between them, and a code's slots are found by DOM order inside the scope upstream names. A key sent to the focused element fails unless the element upstream sends it to has focus. The Dialog, Menu and Radio checks press keys where upstream's `page.keyboard` does, at whatever has focus, through the driver's DevTools key events; where focus may be on the page itself, as after a focused control is disabled or removed, they send the key from there, and otherwise a key fails if nothing with a test ID has focus; a page check that upstream runs as a script, such as a focus listener or a script click, runs as the same script in the page. The kitchen-sink check drives 29 of upstream's 32 OTP Input variants; a custom pattern, cancelled changes and read-only state have no card. Each card takes its variant's length, pattern, starting value and disabled or invalid state, and a card whose variant sets an option this package lacks (groups, `inputMode`, `textAlign`, masked slots, debug logging, a controller, a field set or form attributes) is a plain card without it. For each card the check types upstream's characters one key at a time into the input inside that card, unless the input is disabled or upstream types nothing, then reads that input's value and the joined characters of its slots. It also presses the controlled card's clear and set buttons, presses Backspace in the form-default card and reads the verify card's invalid state, and fails on any console error or uncaught exception in its own session. The fixture can also show one of upstream's single-fixture pages on its own (the label, forms, form, form kitchen-sink, OTP Input, dialog, dialog patterns, menu, menu cases and field radios fixtures, and the forms and dialog pages in the URL options their specs use), so a check that counts across the page sees only that configuration; the forms page holds the Airplane mode switch, the Plan radio group and the Email field from upstream's, without its checkboxes, the dialog patterns and menu cases pages hold only the menus and dialogs their ported cases use, and the menu page lacks upstream's Share submenu; the form kitchen-sink page has a card for 19 of upstream's 29 text-field variants, and its check fills each editable one and fails on any console error or uncaught exception in its own session. The last check fails on any the driver recorded in any check's session. `test:web` runs both.

[compatibility.json](compatibility.json) pins both upstream revisions. For each implemented component it lists `tests`, the web tests and accessibility checks that exercise it, and `upstream`, which maps each of the component's upstream test cases, by file and title, to one of these:

- some of those tests;
- a partial, for a case the tests cover only in part: `{ "tests": [...] }` with a `"gap"`, an `"inapplicable"` or both, where each is one reason string or a non-empty list of reason strings, written without the `gap: ` or `inapplicable: ` prefix, for example `{ "tests": [...], "gap": ["a controller", "cancelable changes"], "inapplicable": "its Reset press needs a form element" }`;
- `gap: <what>`, behavior this package does not implement, where `<what>` is a bullet of that component's "Not implemented in" list in this README;
- `inapplicable: <why>`, a case Exact web cannot express, such as a form, a JavaScript-only API, or a check the Exact driver cannot make;
- `unrelated: <why>`, a case the rule below selects that is about something else.

A case maps to tests alone only when each assertion it makes, every `expect`, snapshot line or count, has a step in those tests that fails when the assertion regresses. Otherwise it is a partial whose gaps and inapplicable reasons account for every assertion no step catches, and a case none of whose assertions a step catches maps to its main reason. A driving action the package cannot reproduce, such as an awaitable `confirm()`, counts as an assertion for this rule.

[upstream-inventory.json](upstream-inventory.json) holds every test case in upstream's `tests/specs` and `packages/core/test`, nested folders included, grouped by file. Each case is named by its title, with describe titles joined by ` › `; `.each` tables and `for … of` loops are expanded with their values, and the ` @enhancement` runner tag is dropped. A loop key `" "` reads as `Space`. Upstream's docs read titles the same way. Docs tests in `tests/docs/` and the framework adapter tests in `packages/react`, `packages/svelte` and the other adapters are excluded. The reader parses files with the TypeScript compiler API and evaluates only literals, constants and simple helpers; it never runs upstream code. An unresolvable title or table, a duplicate title or a file with no cases fails the refresh.

The inventory also records what each case uses. A core case is a list of components: those whose imports from `src/components/` its body, the local helpers it calls and its `.each` or loop rows reach, where a `find` or `filter` on a table with a literal predicate reaches only the entries it picks. A spec case is `{ "fixtures": [...], "names": [...] }`. `fixtures` lists the playground fixtures it opens through `open("<fixture>")` or a `?fixture=` URL in the test or the helpers it calls, else those the file opens; a URL template is read up to its first span the reader cannot resolve. `names` lists components its code names in string literals: a `ui-<name>` tag, or a multi-word name written whole or without hyphens, such as `alertdialog`. An `open()` or `fixture=` the reader cannot resolve fails the refresh. For each fixture the inventory records `components`, those its files import from `@ui-sdk/<adapter>/<name>`, and `variants`, those its variant objects (objects with a string `id`) name: an `id` equal to the name, starting with `<name>-` or ending with `-<name>`; a property named after the component in camelCase set to `true`, such as `field: true`; or a `section` that reads as the name or starts with it as a whole word, so "Toggle Group" names Toggle.

A component's cases are those in its own files (`tests/specs/<name>.spec.ts`, `tests/specs/<name>.<topic>.spec.ts` or `packages/core/test/<name>.test.ts`) or topic files (`tests/specs/<other>.<name>.spec.ts`), and those that use it. A core case uses the components it lists. A spec case uses its fixtures' components and its names, narrowed when the fixtures hold more than one component:

1. A kitchen-sink fixture keeps the file's own component, the components its variants name that its files also import, and the case's names; if none, all its components.
2. Any other fixture keeps the file's own component, those whose name a describe title or the title mentions (camelCase and hyphens read as spaces) and the case's names.
3. If that keeps none, the component the fixture is named after, else all of them.

A component's `include` list in compatibility.json adds cases usage cannot attribute, such as an alert dialog built by a preset in another module; each must exist in the inventory and must not already be selected.

Before implementing a component, read its cases. Port every case that applies to Exact web and is in scope as a named test, and map the rest. Mark a case inapplicable only when Exact or its driver cannot express it, never because porting it is work.

`catalog:check`, which the pre-push Bazel test also runs offline, applies the rule to the checked-in inventory. It fails when an implemented component leaves a selected case unmapped, maps a case the rule does not select, lists an `include` the inventory lacks or usage already selects, names a test missing from `tests` or from both test files, gives a reason without its prefix, or names a gap that is not a bullet of the component's list in this README. It also regenerates the catalog in memory and compares it with CATALOG.md. The offline check trusts the checked-in inventory; `catalog:check` with the clone's path is the authority, because it reads upstream again and fails when the inventory differs. After a local coverage change, run these in this directory:

```sh
pnpm run catalog:update
pnpm run catalog:check
```

To refresh or verify the upstream inventory, pass a local clone of `vercel-labs/ui` containing the pinned commit:

```sh
pnpm run catalog:update /path/to/vercel-labs-ui
pnpm run catalog:check /path/to/vercel-labs-ui
```

On a revision change, use `git diff <old> <new> -- packages/core tests/specs apps/docs/content/docs` in that clone to find behavior changes even when names stay the same. Review the affected entries, update their tests, and rerun them before recording coverage. Initial verification targets web. Extraction depends on behavior coverage for the agreed hosts at the selected revision.
