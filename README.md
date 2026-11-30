# Exact UI SDK

A workspace package for developers building [UI SDK](https://ui-sdk.dev/) interactions in Expo Exact. Look up an upstream name in the [compatibility catalog](CATALOG.md) to find its Contract implementation or native recipe and the specific interactions tested on web.

Changes to Exact that would close this package's gaps are listed in [Requests for the Exact team](exact-requests.md), to be filed upstream together once the primitives are done.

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
      Button(id="search", label="Search", icon="", command="", commandfor="", disabled=false, pending=pending, onPress=submit)
```

Both Return and the button call `submit`. The caller owns the field value, validation error and request state. Set pending when dispatching the request and clear it when the request settles. Contract has no form element, so native constraint validation, field names, submit and reset buttons and `required` do not apply.

`Button` shows `label` as its text. With `icon` set to a symbol, such as `symbol:pencil`, it shows the icon alone and `label` becomes its `aria-label`, which names the button; the symbol adds nothing to that name and is not exposed on its own. An image file as `icon` is shown too, but without the native look, and Chromium exposes it as an unnamed image beside the button's name. `command` and `commandfor` are HTML's invoker command and its target's ID, as upstream passes native button props through: `command="show-modal"` with a dialog's ID opens that dialog when pressed, and the dialog returns focus to the button when it closes. A pending button's `commandfor` is empty, so it opens nothing and keeps focus, and once it settles the command works again; a disabled one is natively disabled. Pass `""` for no icon and no command; a button with no command has no `command` or `commandfor` attribute, while a pending one with a command has an empty `commandfor`, which Contract writes rather than leaving out. Exact gives a `button` its native look only when its content is one plain `text` or `image` and `command` and `commandfor` are bound to a prop or a derive rather than an inline condition, so `Button` renders text and icon forms, with a command or without, as buttons of their own. Changing `pending` or `disabled` keeps the same button, while changing `icon`, `command` or `commandfor` between empty and set replaces it, so a focused button loses focus.

```contract
use AlertDialog, Button from "exact-ui-sdk"

component SessionRow
  props
    onRename: action
    onAsk: action
    onEnd: action
    onKeep: action
  view
    row
      Button(id="rename", label="Rename session", icon="symbol:pencil", command="", commandfor="", disabled=false, pending=false, onPress=onRename)
      Button(id="end", label="End session", icon="", command="show-modal", commandfor="end-session", disabled=false, pending=false, onPress=onAsk)
      AlertDialog(id="end-session", title="End this session?", description="That device will need to sign in again.", confirmLabel="End session", cancelLabel="Cancel", destructive=true, onConfirm=onEnd, onCancel=onKeep)
```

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
- the native look and an unexposed icon for an image file as the icon
- switching between text and icon, or adding or removing a command, without replacing the button
- pending from a returned Promise
- aria-busy and aria-disabled written as false rather than removed
- data attributes
- a Loading announcement after a second
- focusable-when-disabled buttons
- the press source
- rendering as a link
- rendering as another element
- an icon beside the label
- server rendering
- disabling by a field set

## Show a person's picture

`Avatar` shows a picture of a person or a team in a circle `size` across, such as `"2.5rem"`, and its `fallback` text, such as initials, while no picture shows. The picture is a native `img` from the first render, named by `alt` once it has loaded. Until then it is out of sight, 1 px, transparent and absolutely placed, and out of the accessibility tree, and the fallback shows and is read as its text. The image's `load` and `error` events, which Exact sends on every host, decide what shows: a source that loads replaces the fallback, one that fails keeps it, and `""` shows only the fallback. A new source after one that loaded keeps the loaded picture until the new one loads, as browsers draw it, so the fallback does not flash, and if the new source fails the fallback returns. A source given after the caller removed the image shows the fallback until it loads: while the source is `""` the image holds a 1×1 transparent picture, whose `load` tells the avatar the previous picture is gone. `onStatus` receives `"loaded"` or `"error"` each time a source loads or fails. Avatar keeps no task of its own that watches its image source, so a new source starting to load and the image's removal report nothing; a `change` task keyed on the source would make it refused inside a `for` over data, where avatars render.

```contract
use Avatar from "exact-ui-sdk"

component Member
  props
    photo: string
    onPhoto: action
  view
    Avatar(id="member-photo", src=photo, alt="Ada Lovelace", fallback="AL", size="2.5rem", onStatus=onPhoto)
```

Give `alt` the person's name. The fallback is read as its text, so when a visible name beside the avatar already says who it is, give the image an empty `alt`; the initials are then read once more. Wrap the avatar in a `button` with an `aria-label` when pressing it does something. The checks serve images from the fixture's assets, slow ones held by a per-URL latency rule in Chromium (one file, or every avatar image), and a route WebKit holds until the check releases it, and cover http(s) and asset sources on the web. Native hosts remain unverified.

`AvatarDelayed` takes Avatar's props and `fallbackDelay`, the milliseconds to wait before the fallback shows, as upstream's fallback `delay` does, so an image that loads fast appears without the initials flashing first. Until the delay has passed since the avatar mounted, it renders no fallback, whether its image is loading, failed or has no source; after it, it shows what `Avatar` shows, as both draw through one internal view. A `fallbackDelay` of 0 or less shows the fallback at once. The delay runs once per mount and is read as the avatar mounts, as upstream reads it: a later change to `fallbackDelay` moves no deadline, except that a delay of 0 or less shows the fallback at once, and once it has passed, the fallback shows at once whenever `Avatar` would show it, as after the source fails or is removed, rather than waiting again, while a new source after a loaded image keeps that image until it loads, as `Avatar` does; an avatar mounted again waits again. Its clock is a task, as `after` takes only a literal number: it ticks every frame from the mount until the delay has passed, comparing `performanceNow()` with it, and then stops. So use it at a bounded place, such as a profile header or an account menu, never under a `for` over data or in a virtualized list, where Exact refuses it (`type-child-resource`); a list of people renders `Avatar`, whose fallback shows at once.

```contract
use AvatarDelayed from "exact-ui-sdk"

component AccountHeader
  props
    photo: string
    onPhoto: action
  view
    AvatarDelayed(id="account-photo", src=photo, alt="Ada Lovelace", fallback="AL", size="2.5rem", fallbackDelay=600, onStatus=onPhoto)
```

Not implemented in `Avatar`:

- a delay before the fallback shows in an avatar under a `for` over data or in a virtualized list
- knowing a cached image is loaded before the first paint
- image attributes such as `srcSet`, `sizes`, `crossOrigin`, `referrerPolicy` and `loading`
- an image without a source reported as failed
- the loading status reported when a new source starts loading or the image leaves
- status change reasons and events
- a fallback hidden from screen readers
- rendering as a button or another element
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Explain a control on hover and focus

`Tooltip` wraps its trigger, the element with the ID `trigger`, in its slot and shows `label` beside it in the top layer, on its `side`, flipping to the other side when there is no room. The content is a `popover="manual"` with the `tooltip` role and the tooltip's `id`, in the page from the first render and closed, so the trigger can point at it before it opens: put `aria-describedby` with the tooltip's ID on a trigger with a name of its own, or `aria-labelledby` on one without, such as an icon-only button. An SDK `Button` with an icon is already named by its `label`; give its tooltip the same text and no attribute. The tooltip opens when the pointer rests on its trigger for `delay` milliseconds, and at once when keyboard focus reaches it; it never takes focus, and opening on hover leaves focus where it was. The pointer leaving both the trigger and the tooltip closes it after `closeDelay`, 0 for at once, and the pointer may move onto the tooltip without closing it. Focus leaving the trigger closes a tooltip focus opened. Pressing the trigger closes it, and it stays closed until the pointer leaves and comes back; `closeOnPress` false keeps it open. A pointer closes it as it goes down on the trigger. A keyboard or shortcut activation closes it as the trigger's click arrives, which the tooltip hears from a trigger that is neither a link nor has a `press` of its own, so typing into a text field leaves it open. Exact's `press` skips a click that comes from a link inside the element, so Enter on a link trigger leaves its tooltip open, and Space, which activates no link, does too. The tooltip hides itself in that click, before the trigger's own activation opens anything, so a trigger that opens a popover opens it after the tooltip has gone: a popover shown from the trigger while a tooltip shown with that trigger as its `source` is still open loses its place after the trigger in the Tab order once the tooltip hides, in Chromium and WebKit 2388 alike. A click that focuses the trigger opens nothing from that focus. Escape closes the open tooltip wherever focus is, and only the tooltip: a popover around it stays open, as the checks show; a menu or dialog around one is untested. `disabled` stops it from opening on hover or focus, while its trigger keeps working; for a control that is unavailable, give the trigger `aria-disabled` and ignore its presses, so focus can still reach it and its tooltip explains why.

Only one tooltip is open at a time. While one is open, or for 400 ms after the last one closed, the next opens at once without its delay, so moving along a toolbar reads as one tooltip that follows the pointer. `tooltips.instant` says whether the group was warm when the open tooltip opened, as upstream's `instant` does, so a cold tooltip with a `delay` of 0 opens with it false. Touch screens have no hover: a tap on a trigger presses it and leaves its tooltip closed, so keep nothing essential in a tooltip. With `toggleable`, the trigger's completed activation opens and closes the tooltip: a click or tap, Enter or Space, or a keyboard shortcut that clicks it, so a press that leaves the trigger before the release toggles nothing. A press anywhere else, focus leaving the trigger or Escape closes it. Use it for an info button whose only job is the tooltip, and give that button no `press` of its own, because the tooltip hears the click only as it reaches the box around the trigger.

The tooltips of a screen share one `Tooltips` state, which the caller keeps, as it keeps a `ToastQueue`, and one `TooltipGroup` showing that state. Exact refuses a component that owns a task under a `for` over data (`type-child-resource`), where triggers often render, so `Tooltip` owns no task and `TooltipGroup` does: it runs the clock that opens a tooltip after its delay and closes it after its close delay, and shows and hides the content in the top layer whenever the open tooltip, or how it opened, changes, reporting each change through `onChange`. Render the group once, outside any `for` over data, where it stays mounted as long as its tooltips do; it draws nothing. A group that mounts again shows the tooltip `tips.open` names at once, before the clock moves, and opens one whose delay was running when its screen left once that delay ends, counted from when the pointer came onto its trigger, so when the screen holding the tooltips goes away while the state stays, as on a route change with the pointer still on a trigger, set `tips = tooltips()` as it leaves, or keep the state beside the group. The caller hears every press in the page through `pointerdown` on its outermost element, which `tooltipOutside` turns into closing a tooltip a press opened. A toggleable trigger stops its own press there. `now` is always `performanceNow()`.

```contract
use Tooltip, TooltipGroup, Tooltips, tooltipOutside, tooltips from "exact-ui-sdk"

component App
  state tips = tooltips()
  action tipped(next: Tooltips)
    tips = next
  action pressed
    tips = tooltipOutside(tips, performanceNow())
  view
    row pointerdown=pressed
      TooltipGroup(tooltips=tips, onChange=tipped)
      Tooltip(id="rename-tip", trigger="rename", label="Rename session", tooltips=tips, side="top", delay=600, closeDelay=0, disabled=false, toggleable=false, closeOnPress=true, onChange=tipped)
        button id="rename" aria-labelledby="rename-tip"
          image "symbol:pencil"
      Tooltip(id="save-tip", trigger="save", label="Save your changes", tooltips=tips, side="top", delay=600, closeDelay=0, disabled=false, toggleable=false, closeOnPress=true, onChange=tipped)
        button "Save" id="save" aria-describedby="save-tip"
```

A screen below the caller takes `tips` and an action prop for its changes. Give each tooltip a unique ID and its trigger an `id`. The tooltip listens on a box around its trigger, so the pointer is over the trigger while it is over that box; in a parent that stretches its children, the box can be larger than the trigger. Exact places a popover only by physical areas (`lower-css-position-area`), so the side does not follow the text direction. Escape reaches the tooltip as an `aria-keyshortcuts="Escape"` button inside the open content, which Exact's web host presses for Escape anywhere in the page, and by its code (`host/web/input-glue.js`) also while a text field has focus, which is untested, but not from outside an open modal dialog. Exact's web host gives a trigger's `hover` from `pointerenter` and `pointerleave`, with no pointer type, so a touch counts as hover until its press, which closes the tooltip again: with `delay` 0 the checks find a plain tooltip closed after a tap, and whether it shows for a frame first was not measured. Physical iOS and other hosts without a pointer that hovers are unverified; without hover, a tooltip can open only on keyboard focus, or on a press when it is toggleable. In WebKit 2388, after a mouse click on any Exact popover trigger, one without a tooltip included, Tab passes over the popover's controls, while Tab after Enter reaches them, so the WebKit check asserts that the tooltip closes before a click opens the popover and checks Tab only after Enter. Native hosts remain unverified.

`tooltip-corpus.mjs` keeps a test of 200 generated pointer sequences over four tooltips, a plain one, a second plain one, a toggleable one and one with `closeOnPress` false, each with its own delay of 0, 100, 300 or 600 ms and a shared close delay of 0 or 150 ms, entering, leaving, pressing, Escape and waiting, at times that fall just before, on and after each delay and the group's 400 ms. Upstream's `tooltip` primitive from the pinned revision answers each step in Node, under a fake clock, and the checks replay every step through `tooltipHover`, `tooltipPress`, `tooltipClose` and `tooltipTick` and compare the open tooltip and whether it opened at once. Keyboard focus needs a trigger element, which upstream's primitive reads from the page, so the corpus leaves it out and the web tests cover it.

Not implemented in `Tooltip`:

- the trigger's aria-describedby or aria-labelledby written by the tooltip
- guessing whether to name or describe the trigger
- a keyboard shortcut hint
- an arrow
- alignment, offsets and collision padding
- placement that follows the writing direction
- anchoring to an element other than the trigger, or to a point
- a pointer path that leaves the trigger outside the tooltip on its way to it
- telling keyboard focus from focus that a script, a closing popover or the returning window moves
- a tooltip kept open by `closeOnPress` false while its trigger opens a popover, whose controls Tab then passes over once the tooltip hides
- a tooltip disabled while its delay runs, which still opens when the delay ends
- announcing a toggleable tooltip's text when a press opens it
- a toggleable trigger with a press of its own
- closing on a keyboard or shortcut activation of a trigger with a press of its own
- closing on a keyboard activation of a link trigger, or toggling from a link's activation, since Exact's `press` skips a click that comes from a link inside the element
- keyboard focus on one trigger leaving another trigger's pending hover open to run
- a controller with payloads and triggers outside the tooltip
- a controlled open state
- open from the start
- open-change reasons and canceling them
- entrance and exit animations
- rendering into a container
- custom rendering
- data attributes
- server rendering
- development warnings about its trigger
- a `debug` option that logs each change

## Preview a link on hover and focus

`HoverCard` renders a text link showing `label` that follows `href`, and a card of its content beside it in the top layer: a `popover="manual"` that is in the page from the first render, out of sight and out of the accessibility tree while closed, with no role of its own, so what it holds is read as it is. The link stays a plain link, with no popup or open state of its own, and a click, a tap or Enter on it follows it as any link does. The card opens when the pointer rests on the link for `delay` milliseconds, or when keyboard focus stays on it that long, whatever the pointer does over this link or another meanwhile, focus leaving the link, to another element or to the page, cancelling that opening; it never takes focus, so opening on hover leaves focus where it was; a click that focuses the link opens nothing from that focus, and focus leaving the link before the delay ends opens nothing. The pointer leaving both the link and the card closes it after `closeDelay`, 0 for at once, so the pointer may move from the link into the card, and the card stays open while focus is inside it, whatever the pointer does; keyboard focus reaching the link during the close delay keeps the card open as one focus opened, where upstream's closes it and opens it again after its delay. Once open, the card follows its link in the Tab order: Tab from the link moves into it, Shift+Tab from its first control returns to the link, and Tab past its last control moves on to what follows the link and closes it. Focus moving anywhere else closes a card that focus opened or that focus was in. Escape closes the open card, with focus on its link, inside it or on the page, returning focus to the link when it was in the card without opening it again, though not while a text field outside the card has focus, as the [Notifications](../knowledge/exact.md) entry says of `aria-keyshortcuts`; so does a press anywhere outside the link and the card, which the caller hears as for a tooltip below; a press on the link or inside the card keeps it open. A tap on the link on a touch screen follows it without opening the card, and a hover in the second after a tap on that link opens nothing, so the mouse events a browser sends after a tap do not open it; a tap or a press inside the open card, on its text or on a link in it, keeps it open and reaches what it hits. Only the link and the card hear the pointer: in a column or row that stretches the component, the space beside the link opens nothing, and a press there is outside. `disabled` stops the card from opening on hover or focus, while its link keeps working. Upstream's defaults are a `delay` of 600 and a `closeDelay` of 300.

```contract
use HoverCard, HoverCardGroup, HoverCards, hoverCardOutside, hoverCards from "exact-ui-sdk/hover-card"

component Feed
  state cards = hoverCards()
  action changed(next: HoverCards)
    cards = next
  action pressed
    cards = hoverCardOutside(cards)
  view
    column pointerdown=pressed gap=8
      HoverCardGroup(hoverCards=cards, onChange=changed)
      HoverCard(id="ada", label="@ada", href="#ada-page", hoverCards=cards, side="bottom", align="center", sideOffset=4, delay=600, closeDelay=300, disabled=false, onChange=changed)
        text "Ada Lovelace" role="paragraph" font-weight=700
        text "Wrote the first program for the Analytical Engine." role="paragraph"
        link id="ada-profile" href="#ada-profile-page"
          text "View profile"
      text "Ada Lovelace wrote the first program." id="ada-page" role="paragraph"
      text "Ada's profile" id="ada-profile-page" role="paragraph"
```

The card sits on `side` of the link, `top`, `bottom`, `left` or `right`, lined up with its `align` edge, `start`, `center` or `end`, and opens on the other side when that one has no room, as `Popover`'s content does, with the same physical areas: `start` is the left edge above and below the link and the top edge beside it, whatever the text direction, so in a right-to-left layout pass `end` where the link's start edge is meant. `sideOffset` px of transparent space lie between the link and the card on both ends of its axis, part of the card's own box, so a pointer crossing straight from the link to the card stays over one of them, which the checks do not move it across step by step; a path that leaves the link sideways, outside that strip, closes the card once `closeDelay` passes, where upstream keeps it open anywhere inside the hull of the link and the card. The card takes the ID `<id>-content` and its link `<id>-trigger`, which are reserved across the page, and its visible box the test ID `<id>-card`. Contract cannot ask whether one element holds another, so the card counts focus moving to an element whose ID starts with `<id>-` as staying inside it, as `Popover` does, and closes when focus moves to anything else: give every focusable control in the card an ID that starts with `<id>-`, as `ada-profile` above, or Tab reaching it closes the card.

The hover cards of a screen share one `HoverCards` state, which the caller keeps, and one `HoverCardGroup` showing that state, as tooltips share a `Tooltips` and a `TooltipGroup`. Exact refuses a component that owns a task under a `for` over data (`type-child-resource`), and a card's delays need a clock, because Exact neither transitions nor animates `visibility` (`lower-attr-value`, `lower-keyframe-property`), so `HoverCard` owns no task and renders under a `for`, one per row of a feed, and `HoverCardGroup` does: it runs the frame clock that opens a card after its delay and closes it after its close delay, and shows and hides the cards in the top layer as the open one changes, each shown with its link as its `source`, after which the checks find the card after the link in the Tab order. Render the group once, outside any `for` over data, where it stays mounted as long as its cards do; it draws nothing. Only one card is open at a time: one that opens closes the one before, where upstream keeps a card open whose link sits inside it. The caller hears every press in the page through `pointerdown` on its outermost element, which `hoverCardOutside` turns into closing the open card; a press on a link or inside a card first marks itself in the state, through `onChange`, and `hoverCardOutside` then clears the mark and keeps the card open, so the press still reaches what holds the card, such as a drawer it lies in, which can start a drag from it. Build the state with `hoverCards()` and change it only through the SDK's functions: its record gains fields as the component does. `HoverCard` reports no reasons and no open changes: `onChange` hands the caller the next state, and `hoverCards.open` names the open card's ID, `""` for none.

`hover-card-corpus.mjs` keeps a test of 240 generated pointer sequences over three cards, each with its own delay of 0, 100, 300 or 600 ms and close delay of 0, 100 or 300 ms, entering and leaving their links, crossing from a link into its open card, pressing Escape and waiting, at times just before, on and after each delay. Upstream's `hoverCard` primitive from the pinned revision answers each step in Node, under a fake clock, and the checks replay every step through `hoverCardHover`, `hoverCardClose` and `hoverCardTick` and compare the open card. Keyboard focus, touch and the Tab order need a page, so the corpus leaves them out and the web tests cover them. The supported input is a few cards on a screen with delays of whole milliseconds; the checks use one, and three under a `for`. Each use adds about 15 KB to the built app's bundle (`HoverCardParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Exact's web host gives `hover=` no pointer type, so a touch counts as hover until its press; physical touch devices and native hosts remain unverified.

Not implemented in `HoverCard`:

- a trigger other than a text link
- a controller with payloads and triggers outside the card
- a controlled open state
- open from the start
- open-change reasons and canceling them
- more than one card open at once, as a card whose link is inside another card
- a pointer path that leaves the strip between the link and the card
- focus moving between controls in its card whose ID does not start with `<id>-`, which closes it
- a card disabled while its delay runs, which still opens when the delay ends
- a pending opening whose card left the page, which still marks it open
- closing and opening again when keyboard focus reaches its link during its close delay, where it stays open
- closing when the window loses focus
- an arrow
- align offsets and collision padding options
- alignment that follows the writing direction
- entrance and exit animations
- content rendered only while it is open
- rendering into a container
- custom rendering
- data attributes
- server rendering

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

Use `Field` when the control also needs a hint and an error. Exact keeps typed text in a field whose bound value does not change, so `Input` never waits for the caller's value. `Label` only focuses its control; `Checkbox`, `CheckboxGroup` and `Switch` draw labels of their own, which toggle them.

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

## Write several lines

`Textarea` is a controlled native multi-line text field that takes its name, description, invalid state, `disabled` and `readOnly` from the caller, as `Input` does; it stays a `textbox`, and Enter breaks the line. `TextareaField` composes `Label`, `Textarea` and the hint and error of a `Field`: the label names the textarea and focuses it when pressed, the hint describes it, and a validation error marks it invalid and joins the hint in its description. Its `disabled` disables the textarea and makes its label plain text.

```contract
use TextareaField from "exact-ui-sdk"

component Feedback
  props
    message: string
    error: string
    onEdit: action
    onSend: action
  view
    TextareaField(id="message", label="Message", hint="We read every note.", error=error, value=message, rows=2, autoResize=true, minHeight="", maxHeight="12rem", submitShortcut="mod+enter", disabled=false, onInput=onEdit, onSubmit=onSend)
```

`rows` is the textarea's preferred height in lines, HTML's `rows`, while it does not resize. With `autoResize` it grows and shrinks with its text through CSS `field-sizing: content`, which Chromium and WebKit 2388 support, between `minHeight` and `maxHeight`, CSS lengths such as `"110px"` or `"12rem"` or `""` for no bound; past `maxHeight` its text scrolls. It follows text its caller writes into `value` and text a script writes, and turning `autoResize` off or on keeps the same element, so focus and the caret stay. `submitShortcut` is `""`, `"enter"` or `"mod+enter"`. With `"enter"`, Enter calls `onSubmit` with the caller's `value` and Shift+Enter breaks the line; Enter with Control, Command or Alt calls nothing. With `"mod+enter"`, Control+Enter or Command+Enter calls `onSubmit`, with or without Alt, and Enter breaks the line; Shift with them does not submit. With `""`, Enter always breaks the line. The shortcut calls nothing while an input method composes, and the textarea keeps its text after a submit. Changing `submitShortcut` takes effect on the next key press.

Contract has no form element, so a shortcut submits nothing itself: it calls `onSubmit`, and a caller with nothing to submit passes no shortcut. `name` submission, `required`, reset and constraint validation do not apply. `mod` takes Control or Command on every platform, where upstream takes Command on Apple platforms and Control elsewhere: Textarea doesn't read the platform, though [`shortcutApple()`](#show-and-match-keyboard-shortcuts) tells an Apple platform apart. Exact keeps typed text in a field whose bound value does not change, so a caller that refuses an edit leaves the edit showing until `value` changes. The textarea fills its container's width. Native hosts remain unverified.

Not implemented in `Textarea`:

- auto resize in a browser without CSS field-sizing
- mod+enter taking Command alone on Apple platforms and Control alone elsewhere: it takes either on every platform
- an Enter that Safari sends as a composition ends, with key code 229 and isComposing false
- the key press handed to onSubmit
- native attributes beyond rows, such as placeholder and maxLength
- required marking
- errors routed by field name
- field sets
- disabling by a field set
- a controller
- change reasons
- cancelable changes
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Enter a number

`NumberInput` is a text field for a number with a visible `label`, a `hint`, an `error`, and a decrement and an increment button on either side of it, inside a `group`, as upstream's parts are laid out in its fixtures. The caller owns the number: `value` is `some(n)`, or `none` while the field is empty, and `onChange` receives each new value, as a typed number becomes valid within the bounds and on every step, while `onCommit` receives the value once an interaction that changed it ends, as upstream's `onValueCommit` does: typed text committed by Enter or by focus leaving, an arrow key coming up, a step button released, a scrub ending, and the wheel's steps when focus leaves. A caller that keeps its value refuses the change.

```contract
use NumberInput from "exact-ui-sdk/number-input"

component Order
  props
    quantity: option<number>
    amount: option<number>
    onQuantity: action
    onAmount: action
    onSave: action
  view
    column
      NumberInput(id="quantity", label="Quantity", hint="Up to 99.", error="", value=quantity, min=some(1), max=some(99), step=0, largeStep=0, smallStep=0, format="decimal", wheel=false, disabled=false, readOnly=false, decrementLabel="Decrease quantity", incrementLabel="Increase quantity", decrementDisabled=false, incrementDisabled=false, onChange=onQuantity, onCommit=onSave)
      NumberInput(id="amount", label="Amount", hint="", error="", value=amount, min=some(0), max=none, step=0.01, largeStep=0, smallStep=0, format="USD", wheel=false, disabled=false, readOnly=false, decrementLabel="Decrease amount", incrementLabel="Increase amount", decrementDisabled=false, incrementDisabled=false, onChange=onAmount, onCommit=onSave)
```

`min` and `max` are `none` for no bound. `step` is how far one step moves, and `0` takes upstream's default: 1, or 0.01 for a percent. Values snap to steps counted from `min`, or from 0 without one, and the highest value a step reaches is the last step at or below `max`, so End and the increment button stop at 9 on a step of 3 from 0 to 10. `largeStep`, `0` for ten steps, is what Page Up, Page Down and Shift with an arrow key, a button, the wheel or a scrub move; `smallStep`, `0` for a tenth of a step, is what Alt with an arrow key, the wheel or a scrub moves, on a grid of its own. Steps are worked out without floating point noise, as upstream's are: three steps of 0.1 reach 0.3, and a cent added to 98,765,432,101.23 gives .24.

`format` is `"decimal"`, `"percent"`, whose values are fractions, so 0.25 shows as 25%, or the ISO code of one of the 24 currencies Exact's `formatNumber` knows (USD, EUR, GBP, JPY, CNY, INR, CAD, AUD, NZD, HKD, SGD, CHF, SEK, NOK, DKK, PLN, MXN, BRL, KRW, ZAR, TWD, ILS, PHP and VND); any other text shows decimals. The field shows the value in the app's locale, the one its string table names, through Exact's `formatNumber`, with as many decimals as upstream's `displayOptions` give: a decimal shows up to three, or the step's when it has more, without trailing zeros; a percent shows the step's decimals less two; a currency shows its own decimals, or the step's when it has more, as `$1.235` on a step of 0.001. Steps finer than ten decimals show ten. Typing reads the same format back: the locale's digits, its group and decimal separators, read from what `formatNumber` writes in the format's own style, a decimal for 12,345.6, a percent for -123.45 and a currency for -12,345.25, as upstream reads each formatter's own, so Austrian German currency text, grouped with a point where its decimals group with a space, reads back, the format's currency or percent sign, the minus signs U+2212, U+2012, U+2013, U+FE63 and U+FF0D, plus signs, full-width digits, comma and point as East Asian input methods commit them, a negative in parentheses or with its sign last, spaces and no-break spaces, the straight and curly apostrophes of Swiss grouping, and a point as the decimal where the locale does not group with it, as upstream's `parseNumber` reads them; a percent's typed number is divided by 100. Text that could not become a number is refused as it is typed, through `beforeinput`, so a letter changes nothing, and a minus sign only where `min` is below 0 or `none`. Typing follows the value while the text reads as a number within the bounds; Enter, or focus leaving, clamps the typed number, snaps it to the step and shows it formatted, so `150` becomes 99 and `$2,000` becomes `$2,000.00`, while text that is not a number goes back to the value and empty text commits `none`. The field keeps what is typed while the caller keeps its value or takes the typed number. Once the caller's value becomes anything else, by a reset, a scrub or a value of its own, the field shows it and drops the typed text for good, even if the value later returns to the one it had, and focus leaving then commits nothing, as upstream's does; the field learns how its caller answered an edit from the `input` that a `setRangeText` of nothing at the caret fires once the caller's action has committed, as Toolbar does. A new `format` or a new `step` shows the value again, and text typed before it changed is read in the new format as focus leaves, so `25` typed before the format becomes a percent commits 0.25.

ArrowUp and ArrowDown step from the typed number, or from `value`, and from 0 within the bounds while the field is empty; Shift takes the large step and Alt the small one; Page Up and Page Down take the large step; Home and End go to `min` and to the highest value on the grid when there is one, and otherwise move the caret; ArrowLeft and ArrowRight move the caret, in either direction, and a key with Control or Command, Home or End with Alt, and a key an input method is composing with are left to the browser. A key held down steps on each repeat and commits once, as it comes up. The buttons are not Tab stops and point at the field with `aria-controls`. A mouse press steps as the button goes down, puts focus in the field and commits as it comes up; a touch or a pen steps and commits as it lifts on the button, as upstream's does, so a scroll that starts on a button changes nothing, and it leaves focus where it was, so a phone's keyboard stays as it was; a press without a pointer, as a screen reader's, steps and commits the value its caller then holds, nothing where the caller refused the step and its replacement where it put another in place. A touch that moves off a button, as a scroll does, commits text typed before it. A right-button press steps nothing, and a press on one button never takes the place of a press on the other, even when the first reaches its bound. A button is natively disabled, and `aria-disabled`, while the value is at the bound it steps toward, while the field is disabled, or while the caller disables it with `decrementDisabled` or `incrementDisabled`; in a read-only field the buttons stay enabled for focus but are `aria-disabled` and step nothing. `disabled` disables the field and its buttons and makes its label plain text, as `TextareaField`'s does; `readOnly` keeps the field focusable and stops every change. With `wheel`, the mouse wheel steps the field while it has focus, vertical turns only and not a pinch, a turn with Control, so the page still scrolls past it. The field asks for a decimal keypad when the step or the currency has decimals and a numeric one otherwise, as upstream does on a desktop; Contract cannot tell an iPhone from another platform, so where negatives are allowed it asks for the plain keyboard, which has a minus key on every phone, where upstream asks for a numeric pad on Android and the plain keyboard only on an iPhone. It turns off autocomplete, autocorrect and spellcheck.

`NumberScrubArea` is a drag area for a number, such as a letter beside a field or a table header, that a caller places anywhere and drives with the same value, bounds and steps as its `NumberInput`, so any number of them drive one field. Dragging steps by distance, one step for each `pixelsPerStep` CSS pixels moved (`0` for 2), counted across moves so a slow drag steps as far as a fast one; rightward and upward increase, with `orientation` `"horizontal"` or `"vertical"`. Shift takes the large step and Alt the small one, and the drag commits once, as it ends. A press does not move focus or select text; a press that does not move 3 px focuses the field named by `control` with its text selected, ready to type. A disabled or read-only area does nothing. Contract has no pointer lock, so a drag that reaches the edge of the screen stops stepping there, as upstream's does where the browser refuses the lock.

```contract
use NumberInput, NumberScrubArea from "exact-ui-sdk/number-input"

component Width
  props
    width: option<number>
    onWidth: action
    onSave: action
  view
    row gap=8 align-items="center"
      NumberScrubArea(id="width-scrub", label="W", control="width", value=width, min=some(0), max=some(1000), step=0, largeStep=0, smallStep=0, format="decimal", orientation="horizontal", pixelsPerStep=2, disabled=false, readOnly=false, onChange=onWidth, onCommit=onSave)
      NumberInput(id="width", label="Width", hint="", error="", value=width, min=some(0), max=some(1000), step=0, largeStep=0, smallStep=0, format="decimal", wheel=false, disabled=false, readOnly=false, decrementLabel="Decrease width", incrementLabel="Increase width", decrementDisabled=false, incrementDisabled=false, onChange=onWidth, onCommit=onSave)
```

`NumberInputScrubbed` is a `NumberInput` with a drag handle of its own just above its label, as upstream's fixtures place a scrub area before the field's group, named by `scrubLabel`, such as `Drag to adjust`, with `scrubOrientation` and `pixelsPerStep` as `NumberScrubArea` takes them. The field tells the component around it, after each edit, step and commit and as it drops typed text, which text it holds, so a drag starts from the text typed into it, as upstream's starts from the field's text: typed `1010` in a field bounded to 1000 and dragged 20 px left at 2 px a step commits 1000. Otherwise it is the same drag area, through the same code, kept out of the parts `NumberInput` shares so a plain `NumberInput` carries none of it: it steps by distance, Shift and Alt take the large and small steps, a press that does not move focuses the field with its text selected, it commits once as the drag ends, it follows a touch or a pen as a mouse, and it does nothing while the field is disabled or read-only. A standalone `NumberScrubArea` starts from the caller's value, since Contract lets no component read another's typed text; a caller that wants the text's start uses `NumberInputScrubbed`.

```contract
use NumberInputScrubbed from "exact-ui-sdk/number-input"

component Amount
  props
    amount: option<number>
    onAmount: action
    onSave: action
  view
    NumberInputScrubbed(id="amount", label="Amount", hint="", error="", value=amount, min=some(0), max=none, step=0.01, largeStep=0, smallStep=0, format="USD", wheel=false, disabled=false, readOnly=false, decrementLabel="Decrease amount", incrementLabel="Increase amount", decrementDisabled=false, incrementDisabled=false, onChange=onAmount, onCommit=onSave, scrubLabel="Drag to adjust", scrubOrientation="horizontal", pixelsPerStep=2)
```

The field takes the ID `<id>`, its label `<id>-label`, its group `<id>-group`, its buttons `<id>-decrement` and `<id>-increment`, its hint and error `<id>-hint` and `<id>-error`, and `NumberInputScrubbed`'s handle `<id>-scrub`. None of the three components keeps a task, so both render under a `for` over data, as the checks' kitchen-sink cards do; the price is that a step button does not repeat while it is held, which would need a timer, and the wheel's steps commit as focus leaves rather than after a pause. Each use of `NumberInput`, `NumberInputScrubbed` and `NumberScrubArea` added tens of kilobytes to the built app, since Exact expanded what each use reaches; the measured sizes are in `NumberFields` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Contract has no form element, so a field `name`, `required`, form submission and reset do not apply. Native hosts remain unverified.

Not implemented in `NumberInput`:

- Intl.NumberFormat options beyond the style and the currency, such as units, compact notation, a currency shown by name, accounting signs and fraction digits
- a locale of its own or of the page around it, apart from the app's
- repeating the step while a step button is held
- pointer lock and a drawn cursor while scrubbing
- a wheel turn a handler around the field already canceled
- the keyboard each platform needs: a numeric pad with a minus key on Android and the plain keyboard only on an iPhone for a field that takes negatives, where it asks for the plain keyboard everywhere
- an uncontrolled value: a commit by Enter or focus leaving reports the value the field asked for, as upstream's controlled field does, where upstream's uncontrolled field reports the value its onValueChange put in place
- a standalone scrub area that starts from text typed into its field but not yet its value, such as a number past the maximum, where it starts from the caller's value; `NumberInputScrubbed`'s handle does
- a touch or pointer cancelled before it lifts, which a scrub area takes as a release and, when it did not move, as a click that focuses its field
- a pointer press a handler around a step button already canceled, which still steps
- steps from the shown text where a value set from outside has more decimals than the field shows: $1.2345 shown as $1.23 steps down to 1.23, where upstream's steps to 1.22
- change reasons
- a controller
- required marking
- disabling by a field set
- custom rendering
- data attributes
- aria-disabled written false, rather than left out, on a step button that can step
- server rendering

## Choose a value on a track

`Slider` is a drawn `slider` on a track, named by its visible `label` and described by its `hint`, with the value it shows beside the label, inside a `group`, as upstream's fixture lays out a field around its parts. `RangeSlider` is the same slider with one thumb for each number in `value`, such as a price from 20 to 80, each named by its entry in `thumbs`, inside a `group` named by the label; its value part joins the thumbs' values with an en dash. The caller owns the value: `onChange` receives each new value, on every step of a drag or a key, and `onCommit` receives it once the interaction that changed it ends, as upstream's `onValueCommit` does: the pointer lifting, or cancelled, after a drag or a press on the track, or the key coming up, or focus leaving while it is held. A drag its caller makes read-only or disabled ends while the pointer is still down and commits where it got to, as upstream's does: a component hears no change of its props, so the slider shows a 1 px blank image while a locked slider is still held, and the image's `load`, which the browser sends a task after the render that shows it, ends the drag; moves after it change nothing, and the lift commits nothing more. A lock its caller lifts again before that `load` arrives, which takes the image away, leaves the drag going on. A press on a thumb that does not move commits nothing. A caller that keeps its value refuses the change.

```contract
use RangeSlider, Slider from "exact-ui-sdk/slider"

component Room
  props
    volume: number
    price: number[]
    onVolume: action
    onPrice: action
    onSaveVolume: action
    onSavePrice: action
  view
    column gap=16
      Slider(id="volume", label="Volume", hint="How loud the room is.", value=volume, min=0, max=100, step=1, largeStep=0, format="decimal", orientation="horizontal", direction="ltr", disabled=false, readOnly=false, onChange=onVolume, onCommit=onSaveVolume)
      RangeSlider(id="price", label="Price", hint="", value=price, thumbs=["Minimum price", "Maximum price"], min=0, max=100, step=1, largeStep=0, minStepsBetweenThumbs=0, format="EUR", orientation="horizontal", direction="ltr", disabled=false, readOnly=false, onChange=onPrice, onCommit=onSavePrice)
```

`min` and `max` bound the value, `step` is how far one step moves, `0` for 1, on a grid counted from `min`, and the highest value is the last step at or below `max`, as `NumberInput`'s is; `largeStep`, `0` for ten steps, is what Page Up, Page Down and Shift with an arrow key move. A value from outside the bounds is clamped where it is drawn and read, and a range's values sorted, as upstream draws them; the caller's value is not rewritten. ArrowRight and ArrowUp raise the focused thumb and ArrowLeft and ArrowDown lower it, every arrow on either axis, with Left and Right swapped in a horizontal slider whose `direction` is `"rtl"`, as the APG slider's keys go; Home and End move it to its bounds. An arrow with Alt, Control or Command steps as it does without, as upstream's, which reads only Shift; other keys are left to the browser. A held key steps on each repeat and commits once, as it comes up.

A press on the track moves the nearest thumb there, snapped to the grid, focuses it and starts a drag; a press on a thumb grabs it where it was pressed, so it moves only as the pointer does. The drag follows the pointer anywhere on the page until it lifts, with a mouse, a touch or a pen; the control has `touch-action: none`, so a touch drag never scrolls the page, a right-button press does nothing, and a second pointer while one drags is ignored, as upstream's leaves the value to the first. The track's place is read once, as the press lands; until the page's geometry code has loaded after first paint, Exact answers that read as unavailable, as its docs say, and the slider ignores the press, as it does a provisional answer. The drag goes on wherever the pointer goes in the window, but Exact's host ends it as a lift when a mouse or pen leaves the window, where upstream's pointer capture keeps following it; this was read in host/web-js/pointer.js, not reproduced in the driver's headless Chromium. A range's thumbs never pass each other and stay `minStepsBetweenThumbs` steps apart, so a dragged or stepped thumb stops at its neighbour; each thumb's `aria-valuemin` and `aria-valuemax` are where it can go, as the APG's multi-thumb slider says. A press beside thumbs stacked on one value moves the one on that side, and a press on the stack waits for the first move, whose direction picks the thumb, as upstream's does.

`format` is `"decimal"`, `"percent"` or a currency code, as `NumberInput` takes it, and the value text, which each thumb's `aria-valuetext` and the value part show, is `formatNumberText` of the value with the step's decimals, in the app's locale, as upstream's `displayOptions` give them, so a step of 0.0001 shows 0.0004 and a percent on a step of 0.001 shows 0.5%. `orientation` `"vertical"` draws the track 160 px tall with its minimum at the bottom, and every thumb says `aria-orientation`. `disabled` takes the thumbs out of the Tab order with `aria-disabled` and ignores presses; `readOnly` keeps them focusable and refuses keys and presses, though Contract writes no `aria-readonly` to say so. A drag that the caller ends by making the slider read-only or disabled stops following the pointer and commits where it was as the pointer lifts, where upstream's commits at once, since a component cannot hear its props change; one whose slider the caller removes commits nothing.

A drag that moves 3 px, as upstream's drag threshold, presses nothing around the slider as it is released on the slider's control, as upstream swallows the click a drag ends with, so a slider in a pressable card leaves the card alone; the control marks a box around its track `disabled` until the next press, since a disabled box on the way presses nothing in Exact. A press without a drag, on the track or on a thumb, still presses what holds the slider, as upstream's does. Each thumb carries `--slider-thumb-position` and the indicator `--slider-indicator-start` and `--slider-indicator-size`, percentages of the track, as upstream's parts do, for a stylesheet of the caller's own.

The slider takes the ID `<id>`, its label `<id>-label`, its value part `<id>-value`, its control `<id>-control`, its track `<id>-track`, its indicator `<id>-indicator`, its hint `<id>-hint`, and its thumb `<id>-thumb`, or each of a range's `<id>-thumb-<n>` from 0. Neither component keeps a task, so both render under a `for` over data, as the slider kitchen-sink page's 22 cards do. Each use added tens of kilobytes to the built app, `RangeSlider`'s more than `Slider`'s; the measured sizes are in `SliderParts` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). The pure steps are exported: `sliderRange(min, max, step, largeStep, minSteps)` gives a `SliderRange`, `sliderThumbBounds(values, index, range)` where a thumb may go, `sliderMove(values, index, target, range)` a thumb moved, snapped and kept from its neighbours, `sliderKey(key, shiftKey, rtl, orientation, value, bounds, range)` what a key asks, `sliderPress(values, pressed)` the thumb a press on the track moves, `sliderHoldAt` and `sliderHoldTo` a press and a drag on one thumb, `sliderGrab` and `sliderDragTo` on a range, and `sliderPercent`, `sliderFraction` and `sliderValueAt` the positions; the slider corpus compares each with upstream's. The supported input is finite bounds with `min` below `max`, steps of at most ten decimals and a few thumbs; the browser checks use one to three, and the slider corpus up to four. Contract has no form element, so a `name`, `required`, form submission and reset do not apply. Native hosts remain unverified.

Not implemented in `Slider`:

- a controller
- an uncontrolled value
- change reasons and canceling them
- Intl.NumberFormat options beyond the style and the currency, such as units, fraction digits and format functions
- a locale of its own or of the page around it, apart from the app's
- the text direction read from the page, where the caller passes it
- marking it read-only to assistive technology, which needs aria-readonly
- ending a drag at a lock its caller lifts again before the next task
- a value text that follows a change between 0 and -0
- a thumb focused by a press without scrolling the page to it
- a mouse or pen drag that goes on after the pointer leaves the window
- a drag released outside the slider, which still presses what holds both of its ends, where upstream swallows the click the drag ends with
- required marking
- disabling by a field set
- custom rendering
- data attributes
- server rendering

## Enter a password

`PasswordInput` is a password field with a visible `label`, a `hint`, an `error` and a toggle button after it that shows the password as text and hides it again. The field is a native `input` whose `type` is `password` while hidden and `text` while shown, with `autocomplete` `"current-password"` for signing in or `"new-password"` for choosing one, and with spellcheck, autocorrect and autocapitalization turned off, so a shown password is never sent to a spellchecker or corrected. The toggle is a `button` named by `toggleLabel`, such as `Show password`, which keeps its name while the password shows and says whether it is shown with `aria-pressed`, as upstream's toggle button does; it points at the field with `aria-controls`. The caller owns `value`, which `onInput` receives on every edit, and `visible`, which `onVisibleChange` receives with the new visibility on each press; a caller that keeps `visible` refuses the change, and a caller that sets it from elsewhere shows or hides the password, as upstream's controller does. Enter in the field calls `onSubmit`, and never presses the toggle.

```contract
use PasswordInput from "exact-ui-sdk/password-input"

component SignIn
  props
    password: string
    shown: bool
    onPassword: action
    onShown: action
    onSignIn: action
  view
    PasswordInput(id="password", label="Password", hint="At least 8 characters.", error="", value=password, visible=shown, toggleLabel="Show password", autocomplete="current-password", disabled=false, readOnly=false, onInput=onPassword, onVisibleChange=onShown, onSubmit=onSignIn)
```

A press on the toggle with a pointer keeps focus in the field, so the caret and the selection stay where they are and typing goes on there, and switching the type keeps the caret and the selection, in a right-to-left layout too; a pointer press while focus is elsewhere brings it back to the field, where Chromium and WebKit 2388 keep the caret where it last was, so the toggle need not put it back as upstream's does. Space, Enter and a press without a pointer, as a screen reader's, show or hide the password and keep focus on the toggle, which says what it did. `disabled` disables the field, its label and the toggle; `readOnly` makes the field read-only while the toggle still shows and hides it. The field takes the ID `<id>`, its label `<id>-label`, the toggle `<id>-toggle` and its hint and error `<id>-hint` and `<id>-error`. It keeps no task, so it renders under a `for` over data. Contract has no form element, so hiding the password before a form submits or as it resets, the field's `name` and `required` do not apply; a caller that submits sets `visible` to false itself. The component keeps no task, so it does not hear the page being hidden; a caller at a bounded place can hide the password itself as `exactPage().persisted` turns true, with a resource and a `change` task keyed on it, as the checks' page does, which a WebKit 2388 check loaded without the driver's agent confirms for a `pagehide` that says the page is going into the back-forward cache; the agent's page reports no page hide. Contract's key and pointer events carry `shiftKey`, `ctrlKey`, `altKey` and `metaKey` but no `getModifierState`, which upstream asks for Caps Lock, so a Caps Lock warning cannot be shown. A pointer press that leaves the toggle before it lifts counts as no press, so a later key press on the toggle keeps focus there. Native hosts remain unverified.

Not implemented in `PasswordInput`:

- Caps Lock state and its warning
- hiding the password when the page is hidden
- a toggle that shows an icon and is named by aria-label
- change reasons
- a controller
- required marking
- disabling by a field set
- custom rendering
- data attributes
- server rendering

## Enter a one-time code

`OTPInput` shows one slot per character. The slots draw the value of a single native input with `autocomplete="one-time-code"` and a numeric keyboard for digits. Assistive technology meets one text box named by the visible label, and the slots are hidden from it. The code takes one tab stop. `length` is required because Contract props have no defaults. It is rounded down, and a value below 1 counts as 1. Typing fills the slots in order, and the input drops characters that `pattern` (`digits`, `letters` or `alphanumeric`) rejects. Pasting `123-456`, or inserting a whole code at once as autofill does, removes whitespace (including thin and no-break spaces) and dashes, turns full-width letters and digits into ASCII, and fills the slots. A paste is applied at the `beforeinput` the browser sends for it, from that event's selection and text, as upstream's `insertCode` computes it, so a selection a `selectionchange` has not reported yet still counts. A paste that leaves the code unchanged writes nothing and keeps the selection and its direction; one that changes it reaches `onChange` once, already cleaned and cut to `length`, with at most one `onComplete`, and no `input` listener sees a longer or unclean value. A paste whose result does not depend on the selection, a code at least `length` long, any code into an empty field, or text the pattern rejects, is applied at the paste event itself, which also covers a paste a script dispatches and one an earlier listener cancels but lets through; the browser's insertion is cancelled, so it is applied once; a synthetic `insertFromPaste` a script sends after it, which no browser does, counts as a second paste. Contract gives a paste event no selection, and OTPInput keeps no task of its own that defers a paste (one would make it refused inside a `for` over data), so a shorter code pasted into a non-empty field waits for the browser's `beforeinput`: when none follows, because a script dispatched the paste or an earlier listener cancelled it, it inserts nothing, where upstream inserts it at the selection. While an input method composes, Exact holds a written value until the composition ends, so the field shows the composing text until then. The Exact driver's `type <id> paste <text>` inserts the text after an uncancelled paste event, which the component takes as an insertion of several characters. A paste holding any other character changes nothing. The arrow keys, Home and End move between slots. When the browser collapses the selection to a caret inside the code, the slot after it is selected, or the one before it when the caret moved back from a selected slot, with that selection direction, as upstream does. Pressing a slot selects it. Typing replaces the selected character, including in a full code. Backspace deletes. While the code has focus, the active slot draws an outline, and an empty active slot also draws a caret. The slots and the native field show `value` filtered by `pattern` and cut to `length`, as upstream does, without calling the caller back. If the caller changes `value`, the active slot moves to the end of the new code. While an input method composes, a candidate that already fits the pattern is accepted at once and can complete the code before the composition ends, as upstream does. A candidate that needs cleaning, such as full-width digits, reaches `onChange` cleaned at once, and `onComplete` waits until the composition ends or a fitting candidate replaces it. A cancelled composition does not complete. Pressing a disabled code moves no focus, and a disabled code refuses every paste, insertion and `input`.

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

Give each instance a unique dialog ID. A `DialogTrigger` whose `dialog` is that ID opens it too and says it opens a dialog, with `aria-haspopup`. It opens with focus on Cancel, and Tab and Shift+Tab move between its two actions, also after a press beside it has put focus on the dialog itself. Cancel and Escape dismiss it and call `onCancel` once it has closed, and a press beside it does nothing. It can open over another modal dialog. Confirm closes it and then calls `onConfirm`, never `onCancel`. Both run after the dialog has closed and focus has returned, so either can change the question and call `showModal(id)` to ask the next one at once; a caller that asks several questions keeps its own queue that way. Focus returns to what opened it, whether a press, a key or an action's `showModal(id)`. If a confirmation removes the opener, the caller chooses a surviving focus target. An AlertDialog left open on a route that another route covers stays over the new route, so close it before navigating. Native hosts remain unverified.

Not implemented in `AlertDialog`:

- asynchronous actions
- a controller with payloads
- a queue of questions
- open from the start
- focus return beyond the opener
- hiding with a covered route
- an entrance animation: a modal `dialog` plays an `animation` as it opens at the current pin, as the popup recipe's Rename dialog does, but `AlertDialog` takes none from its caller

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
- entrance and exit animations: at the current pin a modal `dialog` plays an `animation` as it opens and stays modal while its `-exact-exit-animation` plays, as the popup recipe's Rename dialog does, but `Dialog` takes neither from its caller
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

## Show a panel from the edge of the screen

`Drawer` is a modal dialog presented as a sheet against an edge of the screen, its `side`, `bottom`, `top`, `left` or `right`, which a drag moves and a drag toward that edge dismisses. It is a native modal `dialog` with the `dialog` role and `aria-modal`, named by its title and described by its description, around any content, as `Dialog` is: `DialogTrigger` opens it and says it has a dialog popup, `DialogClose` closes it, and an action can open it with `showModal(id)` and close it with `close(id)`. Opening focuses the drawer's own backdrop, `<id>-backdrop`, which is focusable but no Tab stop, rather than its first control, since focusing a control the drawer has not yet risen to would scroll the page to it; the first Tab reaches the first control. While it is open the rest of the page leaves the accessibility tree; Tab and Shift+Tab stay inside it, reaching the drawer itself at either end as `Dialog`'s do. Escape and `DialogClose` close it, and so does a primary press that starts and ends on the page beside it, moving no more than 8 px, when `closeOnOutsidePress` is true; a press that ends on the drawer, or a drag across the page beside it, closes nothing. Focus returns to the trigger, or to whatever had focus when an action opened it, and `onClose` runs once it has closed and focus has returned, however it closed. The `dialog` covers the window, transparent and clipping what it holds, over the browser's dim, and the drawer itself is its panel, `<id>-panel`, against the edge, so the part of the panel a snap point leaves below the edge is cut off rather than spilling past the window: on a page at its top, however tall, opening, resting at any snap point, dragging and closing leave the page's styles and scroll as they were, and a wheel or a touch drag over the page beside the drawer or over its title scrolls nothing, while one over its content scrolls the content, which keeps the scroll from passing to the page. At the current Exact pin an open modal `dialog` is `position: fixed`, so it lies against the window wherever the page is scrolled: a drawer or a `Dialog` opened on a page scrolled down to 800 px shows on the screen and leaves the page at 800 px (`DrawerParts` in the [Exact knowledge](../knowledge/exact.md)). A bottom or top drawer is as wide as the window and as tall as its content, at most the window less 48 px, where its content scrolls; a left or right one is as tall as the window and `min(20rem, 100% - 48px)` wide. It rises from its edge with a spring as it opens, and follows its content as the content grows.

```contract
use DialogClose, DialogTrigger from "exact-ui-sdk/dialog"
use Drawer, SnapDrawer from "exact-ui-sdk/drawer"

component Goals
  props
    onSave: action
    onClosed: action
    onPlace: action
    onRefused: action
  view
    column gap=8
      DialogTrigger(id="goal-trigger", dialog="goal", label="Move goal")
      Drawer(id="goal", title="Move goal", description="Set your daily activity goal.", side="bottom", dismissible=true, closeOnOutsidePress=true, onClose=onClosed, onDismissAttempt=onRefused)
        button "Submit" press=onSave
        DialogClose(id="goal-cancel", dialog="goal", label="Cancel")
      DialogTrigger(id="place-trigger", dialog="place", label="Find a place")
      SnapDrawer(id="place", title="Find a place", description="", side="bottom", snapPoints=["0.25", "0.5", "1"], defaultSnapPoint="", handle="Resize", dismissible=true, closeOnOutsidePress=true, onClose=onClosed, onSnapPointChange=onPlace, onDismissAttempt=onRefused)
        text "Nearby" role="heading" aria-level=3
```

A press anywhere on the drawer, a button inside it included, starts a drag once it moves past the slop, 4 px for a mouse and 8 px for a touch or a pen as upstream's are, and the drawer then follows it along its axis wherever the pointer goes, by Exact's `pan`, which captures the pointer; a move that goes more across the axis than along it as it crosses the slop is left to the page, as upstream's is. A press that does not move presses what it lands on, and the click a drag ends with presses nothing, since Exact's `pan` swallows it. The title, the description and the handle take touch drags; the content below them, which scrolls, keeps a touch's vertical drags for its own scrolling (`touch-action="pan-y"`), so a touch drag that starts there is the browser's, which the checks do not drive, where upstream scrolls the content to its top and then hands the drag over. A mouse or a pen drags from anywhere, a button or a hover card's link in the content included, apart from a text field, which keeps its own drags, where upstream's mouse drags only from empty space, text and the handle. Past the largest snap point the drawer stretches less and less, by upstream's rubber band, which stops near 24 px. On release it settles with a spring, seeded with the release velocity through `-exact-translate-velocity`, on the snap point upstream's physics choose from where it is and how fast it moved, as projected by a deceleration rate of 0.99 per ms: a slow release settles on the nearest, a fling can pass over snap points, and one toward the edge past the smallest, or a fast flick even from near it, dismisses the drawer, which closes at once. The release velocity is Exact's, measured over the pan's own samples, where upstream fits its own over the last 70 ms; the decision over a given velocity is upstream's, as the drawer corpus checks.

`SnapDrawer` is the same drawer resting on `snapPoints`, each a string as upstream's attributes write them: a number up to 1 for that fraction of the screen along the drawer's axis, a larger one or `"…px"` for pixels, `"…rem"`, `"…%"` of the screen, or `"content"` for its own size, the default when the list is empty; none rests larger than the drawer, and points within 1 px of each other share one place, compared as upstream's are with the first of a place rounded to hundredths of a pixel. It opens at `defaultSnapPoint`, `""` for the first in the list, each time it opens. The `handle`, a button named by that label above the title and `""` for none, controls the drawer: a press moves to the next larger snap point and wraps to the smallest, as iOS's grabber does; the arrow keys along the drawer's axis toward the middle of the screen and away from it step one without wrapping, ArrowUp and ArrowDown for a bottom drawer, and Home and End go to the smallest and the largest. `onSnapPointChange` hears each new snap point, as its entry in `snapPoints` normalised (`"0.50"` as `"0.5"`), when a drag or the handle moves the drawer to another one, and not when it opens. The snap points are worked out from the drawer's size, the screen's and the root font size, measured with `resize` as the drawer opens and whenever the drawer's size, the screen's or the root font size changes, so a rem snap point follows the page's root font from the first opening; a `snapPoints` list the caller changes while the drawer is open takes effect at the next of those. `Drawer` alone has none of that, so a drawer at its own size costs about half as much.

`dismissible` false refuses every dismissal and reports each as `onDismissAttempt` with its reason: `"escape-key"` for an Escape the browser hands the drawer itself as its close request, wherever focus is, the page included, `"outside-press"` for a primary press that starts and ends on the page beside the drawer, and `"swipe"` for a drag released where it would have dismissed, after which the drawer springs back to its smallest snap point; past that point it stretches as past its largest. A drag released to another snap point and judged an attempt calls `onSnapPointChange` and then `onDismissAttempt`. `closeOnOutsidePress` false refuses a press beside a dismissible drawer the same way, reporting `"outside-press"`, as upstream's refusal rule does. A press on a nested drawer or a popover inside the drawer is not beside it, and an Escape that a layer inside takes, a nested drawer, a popover, a menu, a combobox's list, a select's picker or a hover card, never reaches the drawer and reports nothing, since the browser hands the close request to the top layer and an SDK layer that handles Escape itself prevents the key's default. Exact's `preventDefault()` does not reach a dialog's `cancel`, so a drawer that is not dismissible lets the browser close it and opens it again at once, where it rested, with focus back where it was; in WebKit 2388 one frame shows the page without it, and a press that comes before the next frame, as a script's can, lands while it is closed, which the round-2 review's probe saw in Chromium with no wait after Escape and not with 16 ms. A refused Escape does not nudge the drawer toward closing as upstream's does. A drawer opened from inside another's content opens over it, and Escape closes only the top one, as native modal dialogs do; the one beneath is not pushed back.

The drawer's `dialog` takes the ID `<id>`, its panel `<id>-panel`, its title `<id>-title` and its description `<id>-description`, and its handle the test ID `<id>-handle`; `<id>-end` is reserved. `drawer-corpus.mjs` keeps a test of upstream's snap point resolution over 400 generated lists of written snap points, screens, contents and root font sizes and 12 of points about 1 px apart, of upstream's gesture machine over 600 generated drags, each at its slop, with its moves, its rubber band and its release decision for a velocity, and of upstream's handle steps and handle keys, all answered in Node by upstream's `resolveSnapPoints`, `next`, `stepSnapIndex` and handle key table from the pinned revision; the checks replay them through `drawerResolve`, `drawerDragAt`, `drawerDragTo`, `drawerRelease`, `drawerStep` and `drawerHandleKey`. The supported input is a few snap points on a screen of ordinary size; the merging is upstream's except where three or more points in a row lie each 1 px apart to within 0.005 px, which may merge differently. Each use of `Drawer` adds about 26 KB to the built app's bundle and each `SnapDrawer` about 55 KB (`DrawerParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Neither keeps a task, so both render under a `for`, as the drawer app's list page does with two. The WebKit checks load their pages on the real clock, since the agent's stands still there and Playwright's does not reach the spring Exact plays, and cover opening at a snap point, a drag settling on the next one and Escape, a tall page that stays at its top through opening and a wheel beside the drawer, and a press beside the drawer released on it; physical touch devices and native hosts remain unverified.

Not implemented in `Drawer`:

- a controller with payloads, and triggers and outlets outside the drawer
- a controlled snap point
- open from the start
- open-change and snap point change reasons, and canceling them
- returning a value from the action that closed it
- a non-modal drawer, and modality that follows the snap point
- sides that follow the writing direction
- an exit animation, so a swipe, Escape or a Close button closes it at once: at the current pin a modal `dialog` stays modal while its `-exact-exit-animation` plays, as the popup recipe's Rename dialog does, but `Drawer` writes none
- reduced motion
- the backdrop dimming with the drawer's position
- the scroll-snap driver
- moving the drawer from scrollable content by touch, and handing a drag over between the content and the drawer
- a press that catches it while it settles holding it still under the finger before it moves
- the nudge toward closing on a refused dismissal
- pushing back the drawer beneath a nested one, and background scaling through outlets
- the theme color dimming with it
- keeping iOS Safari's edge swipe from starting on it
- following the on-screen keyboard
- snap points changed while it is open, which take effect at its next resize or opening
- physics options
- Tab and Shift+Tab wrapping straight between the last control and the first
- focus return beyond the opener
- initial and final focus options
- focusing its first control as it opens, where it focuses its own backdrop
- refusing an Escape without closing and opening again, which shows one frame without the drawer in WebKit 2388 and loses a press that comes before the next frame
- scroll locking
- keyboard shortcuts on triggers
- Android's back gesture
- rendering into a container or in place
- hiding with a covered route
- custom rendering
- data attributes
- server rendering

## Edit something beside its trigger

`Popover` renders its trigger, a native button showing `label` that says it has a dialog popup, whether it is expanded and which dialog it controls, and its content, a native `popover="auto"` with the `dialog` role, never modal, named by its `title`, or by its trigger while `title` is `""`, and described by its `description`. A click or tap on the trigger, Enter or Space opens it, and the same again closes it. Opening by a click, a key, a script's or screen reader's click or from an action moves focus to the element whose ID is `initialFocus`, where upstream finds the first focusable element itself, and selects a field's text there, so typing replaces it, as upstream does; `""` focuses the content, and the trigger's own ID leaves focus where it is, as upstream's `"none"` does. A touch press focuses the content itself, so no on-screen keyboard appears. The content follows its trigger in the Tab order: Tab from the trigger enters it, Tab past its last control moves on to what follows the trigger, and Shift+Tab before its first returns to the trigger with the popover still open, since the trigger counts as part of it, as upstream's does. Focus leaving both, by those keys or any other way, closes it, as upstream's non-modal popover does, under the ID rule below: so a further Shift+Tab from the trigger to what comes before it closes it. Escape closes it, and so do a `PopoverClose`, a press outside it, which reaches what it hits, and a second press of its trigger, a script's click included. Escape, a `PopoverClose` and a press on empty space return focus to the trigger when focus was in the popover and the trigger opened it. One opened from an action returns focus, on Escape or a `PopoverClose`, to what had it, as the browser does; after a press on empty space it returns focus to the element focus moved from as the popover took it, when that element has an ID, and otherwise to the trigger. A press on a control outside leaves focus on that control. A press or a click on anything inside keeps it open and reaches what it hits, a button, a `Button` or a link of the caller's whatever its ID, by a mouse or a touch, apart from the presses that move focus a second time listed below, and so does the window losing focus.

```contract
use Popover, PopoverClose from "exact-ui-sdk"

component Profile
  props
    name: string
    onName: action
    onOpen: action
  view
    Popover(id="profile", label="Profile", title="Edit profile", description="Your name appears on your posts.", side="bottom", align="center", sideOffset=8, initialFocus="profile-name", disabled=false, onOpenChange=onOpen)
      text "Display name" id="profile-name-label"
      input id="profile-name" aria-labelledby="profile-name-label" value=name input=onName
      PopoverClose(id="profile-done", popover="profile", label="Done")
```

The content sits in the top layer on `side` of the trigger, `top`, `bottom`, `left` or `right`, lined up with its `align` edge, `start`, `center` or `end`, `sideOffset` px away, and kept 8 px from the window's edges as upstream's default collision padding keeps it, apart from the cases below. When that side has no room it opens on the opposite one. When the `align` edge has no room on either side, as for `start` beside a trigger near the window's bottom, it lines up with the trigger's other edge on the side that has room, where upstream keeps the alignment and moves the content along the trigger to stay 8 px inside the window; and beside a trigger less than 8 px from the window's edge, a `start` or `end` popover lines up with the trigger's edge rather than keeping 8 px off the window's, so it can touch the window's edge. In the review's 60 placements at 1280 by 720, every side and alignment against triggers in the middle, at each corner and near the bottom-left, compared with upstream's placement over the same sizes, the content never covered a trigger that had room on its other side, and ten placements differed from upstream's, each by up to 23 px, by those rules or by the browser moving a shifted popover to the window's edge itself. It follows its trigger as the page scrolls and against it as its content grows. Exact places a popover only by physical areas (`lower-css-position-area`), so `start` is the left edge above and below the trigger and the top edge beside it, whatever the text direction; in a right-to-left layout, pass `end` where the trigger's start edge is meant and `start` for its end edge. Where neither side has room, as on a narrow phone, the browser narrows the content and moves it onto the screen, over its trigger if need be, where upstream keeps its size and lets it run past the window's edge. A `Popover` inside another's content opens as its nested popover: using it keeps both open, Escape closes only the top one and returns focus to its trigger, and a press outside both closes both; a `Menu` inside behaves the same way. `disabled` makes the trigger a disabled button.

`onOpenChange` hears `true` once the popover has opened and `false` once it has closed, however that happened, except that the browser reports the changes one action makes as one: an action that shows the popover and hides it again reports only `false`, where upstream reports `true` and then `false`. The browser keeps whether it is open, so an action opens it with `showPopover("<id>-content", source="<id>-trigger")` and closes it with `hidePopover("<id>-content")`, as a `Dialog` opens with `showModal(id)`, and focus then moves as it does for a press. An `open` prop the popover followed would need a task keyed on it, which Exact refuses under a `for` over data, and could still not take back the browser's own closing on Escape or a press outside; so Popover keeps no task and renders under a `for`, one per row where upstream shares one between the rows' triggers, and its caller hears every change but cannot refuse one. Its content stays in the page while it is closed, out of sight and out of the accessibility tree, so what it holds keeps its state between openings, as upstream's `keepMounted` does, and the trigger's `aria-controls` names it all the while, as `Collapsible`'s does for a kept panel, where upstream names it only while the popover is open.

The popover takes the IDs `<id>-trigger`, `<id>-content`, `<id>-title` and `<id>-description`, which are reserved across the page. Contract cannot ask whether one element holds another, so the popover tells focus that stays inside it from focus that leaves in two ways, where upstream asks the page. The trigger always counts as the popover's own, and so does the element `initialFocus` names. Focus that a press inside gives stays inside, as upstream skips focus that a press inside started: from the press until the focus it moves arrives in the content, a mouse or pen is released, the click lands on an element with no `press` of its own, a key is pressed in the popover or it closes. Any other move, by Tab, Shift+Tab, a later step of the same press or an action's `focus(id)`, counts as inside only on an element whose ID starts with `<id>-`. So for Tab to move through the content and keep the popover open, give every focusable control in it an ID that starts with `<id>-`, a nested popover's and a menu's included, as in `profile-more` and `profile-actions` inside `profile`: Tab reaching a control without one closes the popover and leaves focus on the page, since the browser hides the popover before that control takes focus, and Tab to a control after the popover whose ID lacks the prefix closes it with focus on that control. Presses that move focus a second time follow the same rule: an SDK `Label`, as a `Select` or a `Field` has, passes focus to its control in the click after the press, and a nested `Popover` or a `Menu` moves focus into its content once it has opened, so a click on such a label inside, or on the trigger of a nested popover or menu, closes the popover, the nested layer with it, unless the control or the nested popover's or menu's ID starts with `<id>-`, in Chromium and WebKit 2388 alike. A tap on a control inside that already has focus, whose own action then moves focus out with `focus(id)`, leaves the popover open until Escape or a press outside, since neither that tap nor its click on a control with a `press` of its own ends the press. An element outside the popover whose ID starts with `<id>-` counts as inside, so focus moving there leaves the popover open, until Escape or a press outside closes it; the same holds between popovers one of whose IDs extends the other's with a hyphen, such as `share` and `share-link`, so give popovers IDs that do not, unless one is nested in the other. Contract writes an empty `aria-describedby` without a description, where upstream leaves it out. Focus moving into an iframe gives the content no element to compare, so it leaves the popover open where upstream closes it. Native hosts remain unverified.

Not implemented in `Popover`:

- focusing the first focusable element without naming it
- opening on hover, with delays
- a modal popover, or one that only traps focus
- refusing dismissal
- a controlled open state and canceling changes
- open from the start
- a controller with payloads and triggers outside the popover
- keyboard shortcuts on triggers
- an arrow
- alignment that follows the writing direction
- align offsets and collision padding options
- a popover with no room on either side keeping its size and running past the window's edge
- placement on whole pixels
- CSS variables for the space it has
- the side it landed on, reported to the page
- keyboard and scripted focus moving between controls in its content whose ID does not start with `<id>-`, which closes it
- presses that move focus a second time, through a `Label` or into a nested popover or menu, to a control whose ID does not start with `<id>-`, which close it
- closing when a tap on a control inside that already has focus is followed by its own action moving focus out
- keeping its alignment and moving along the trigger when the `align` edge has no room on either side
- keeping 8 px off the window's edge beside a trigger closer to it than that
- hearing an opening and a closing that one action makes
- restoring the selection of a rich-text editor that focus returns to
- closing when focus moves into an iframe
- a press on a scrollbar outside that keeps the popover open
- Escape marked as handled for an ancestor
- focus return beyond the trigger
- aria-describedby written empty rather than removed
- content rendered only while it is open
- a disabled trigger that stays focusable
- entrance and exit animations
- sheet presentation
- rendering into a container or in place
- hiding with a covered route
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- anchoring to an element other than the trigger
- open-change reasons and return values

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
- PageUp and PageDown to the first and last item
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

## Choose an action from a menu bar

`Menubar` is a `menubar` named by `label`, with its `aria-orientation`, holding one trigger for each `MenubarMenu`: a native button with the `menuitem` role that says it has a menu popup, whether that menu is open and which menu it controls, and the menu itself, a native popover with the `menu` role named by its trigger. Each menu holds the `MenubarItem`s of its menu: an `item` the caller hears in `onSelect(item)`, a `checkbox` whose new state reaches `onCheckedChange(item, checked)`, a `radio` whose choice reaches `onValueChange(group, value)`, or a `separator`. Items that share a `group` sit together in one `group`, placed where the first of them is and holding them all in their order, named by the label its `MenubarGroup` gives, which may be empty, as upstream's radio group is; a separator is an `hr` with the item's ID. The other rows are `Menu`'s own `MenuItem`, `MenuCheckboxItem`, `MenuRadioItem` and `MenuGroup`, so choosing an item, its focus and what checkbox and radio items show behave as in [Choose an action from a menu](#choose-an-action-from-a-menu): choosing an item closes the menu and then reports it, once focus is back on the trigger, and checkbox and radio items keep the menu open and show what the caller holds.

```contract
use Menubar, MenubarGroup, MenubarItem, MenubarMenu from "exact-ui-sdk"

component EditorMenus
  props
    wrap: bool
    onCommand: action
    onWrap: action
  action picked(group: string, value: string)
    onCommand(value)
  view
    Menubar(id="editor", label="Editor", menus=[MenubarMenu(value="file", label="File", disabled=false, shortcut="", items=[MenubarItem(value="new", kind="item", label="New", disabled=false, checked=false, group=""), MenubarItem(value="save", kind="item", label="Save", disabled=false, checked=false, group="")]), MenubarMenu(value="view", label="View", disabled=false, shortcut="Alt+Shift+V", items=[MenubarItem(value="wrap", kind="checkbox", label="Wrap lines", disabled=false, checked=wrap, group="")])], groups=[], orientation="horizontal", direction="ltr", loop=true, disabled=false, onSelect=onCommand, onCheckedChange=onWrap, onValueChange=picked)
```

The menubar is one Tab stop: Tab lands on its first enabled trigger, then on the trigger used last. It handles its triggers' keys itself, since Exact's host gives a menubar none (`MenubarTree` in the [Exact knowledge](../knowledge/exact.md)): ArrowRight and ArrowLeft move between the triggers of a horizontal menubar, swapped with `direction="rtl"`, where upstream reads the direction from the page, and ArrowDown and ArrowUp along a vertical one; Home and End go to the ends; the arrows wrap unless `loop` is false; a letter moves to the next trigger whose label starts with what was typed, as `Listbox`'s typeahead finds it. Moving never opens a menu, unless the trigger moved from had its menu open. ArrowDown, Enter and Space open a horizontal menubar's menu at its first item and ArrowUp at its last, which Exact's host focuses as it opens a menu; ArrowRight opens a vertical menubar's menu, to the trigger's side. Inside an open menu the host moves between items with ArrowUp, ArrowDown, Home, End and typeahead, the menubar moves to the first item with PageUp and the last with PageDown, and it takes ArrowRight and ArrowLeft: in a horizontal menubar they close the menu and open the next or previous one at its first item, wrapping unless `loop` is false, and in a vertical one the arrow back toward the menubar closes the menu and focuses its trigger, while the other does nothing. Escape closes the menu and focuses its trigger, a press outside closes it, and Tab or Shift+Tab closes it and moves past the menubar or before it.

A press on a trigger opens its menu with focus on the menu itself, as upstream opens a menu the pointer opened, so ArrowDown then reaches its first item and ArrowUp its last, and a second press closes it. While a menu is open, pointing at another trigger opens that trigger's menu instead, with focus on the menu and its trigger as the place Escape, choosing an item and Tab return to, and a press on it then keeps it open; pointing at triggers while every menu is closed opens nothing. A press carries no pointer type in Exact, so the menubar takes a press at the point 0, 0, which a key's or an assistive press's is, as a key, opening the menu at its first item, and any other as a pointer's; `hover=` carries none either, so a touch on another trigger while a menu is open counts as pointing at it before its press.

A disabled menu, or every menu of a `disabled` menubar, has a trigger with `aria-disabled` that stays focusable, takes the arrow keys and typeahead, and opens nothing by a key, a press, pointing at it or its shortcut; while a menu is open, pointing at a disabled trigger closes that menu and focuses the trigger, and pointing at another trigger then opens its menu, as upstream's does; an arrow from an open menu onto a disabled one focuses its trigger. A menu's `shortcut`, such as `"Alt+Shift+V"`, is its trigger's `aria-keyshortcuts`, whose chord Exact's host presses for it anywhere on the page, opening the menu or closing it when it is open, however it opened. A disabled item has `aria-disabled` and does nothing when pressed, and Exact's host passes over it with the arrow keys and typeahead, as for `Menu`, where upstream's reach it.

Each trigger's ID is `<id>-trigger-<menu>`, each menu's `<id>-menu-<menu>`, each item's, separators included, `<id>-item-<item>` and each group's `<id>-group-<menu>/<group>/`, each part percent-encoded by `encodeURIComponent`, which leaves no `/` in a part, so give menus distinct values and items values distinct across the whole menubar. When the caller removes the menu that is open, the menubar still counts it open, so pointing at another trigger then opens that trigger's menu, as upstream's web adapter does. The menus and items are data, not controls of the caller's own, for the reason `Toolbar`'s are (`BehaviorPort` in the [Exact knowledge](../knowledge/exact.md)), and the menubar keeps no task, so it renders under a `for` over data. Menus open below their trigger, lined up with its left edge, or its right one with `direction="rtl"`, and to the trigger's side in a vertical menubar; the triggers of a horizontal menubar wrap onto more lines when they do not fit. The roving keys come from [roving.contract](roving.contract), as `Toolbar`'s do. Native hosts remain unverified.

Not implemented in `Menubar`:

- submenus
- disabled items the arrow keys and typeahead reach
- a safe area that keeps the open menu while the pointer crosses another trigger toward it, and a pause before the menu switches
- a controller
- menus that refuse to close, and open-change reasons
- modal menus, and an outside press that only closes the menu
- the text direction read from the page, where the caller passes it
- placement options and flipping
- a press's pointer type: a press at 0, 0 counts as a key's, any other as a pointer's, and a touch on another trigger counts as pointing at it
- controls of the caller's own in a menu, or a `Menu` placed in the menubar, rather than menus and items given as data
- item shortcuts and icons
- entrance and exit animations
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Navigate a site from a menu of links

`NavigationMenu` is a navigation landmark named by `label` holding a list of the top-level `NavigationMenuItem`s of a site, as upstream's disclosure navigation is: an item with `links` is a native button that opens a panel of those links, saying whether its panel is expanded and, while it is, which panel it controls, and an item without `links` is a plain link to its `href`. Nothing in it is a menu: no element takes the `menu` or `menuitem` role, so Tab reaches every trigger and top-level link in order. A panel is a `popover="manual"` in the page from the first render, out of sight while closed, shown with its trigger as its `source`, so it follows its trigger in the Tab order: Tab from an open trigger moves into its panel, Shift+Tab from its first link returns to the trigger, Tab past its last link moves on to the next item, and Shift+Tab from the item after an open panel goes back into it. A link that is the current page, a `NavigationMenuLink` or an item with `current`, says so with `aria-current="page"`. At the largest text size Exact's layout pass reports an open panel's links as overlapping the page beneath them; that is the top layer laid over the page, as a popover is meant to be, and the checks find instead that the open panel and each of its links lie inside the window and are the element at their centre, so a press reaches them, for NavigationMenu's panels and NestedNavigationMenu's alike.

The pointer resting on a trigger opens its panel after `delay` milliseconds, upstream's default being 50, and leaves focus where it was; within 300 ms of the last panel closing the next one opens at once, as upstream's does. While a panel is open, the pointer moving onto another trigger switches panels at once, unless it is crossing that trigger on its way to the open panel: from where it left the open trigger, a move toward the panel inside the triangle that spans the panel's near edge keeps the panel, and resting there for 300 ms switches, as upstream's safe area does. The pointer leaving both the trigger and its panel, or any other trigger of the menu it crossed on the way, closes a panel it opened after `closeDelay` milliseconds, 0 for at once, the pointer moving into the panel keeps it open, and the panel stays open while focus is inside it. A click on a trigger opens its panel and a second closes it; a click on a trigger whose panel the pointer opened keeps it open from then on. Enter and Space on a trigger toggle its panel and leave focus on the trigger. `openOnHover` false opens panels on a press alone. A press anywhere outside the menu closes the open panel, which the caller hears as for a hover card below, and focus moving out of the navigation closes it too; Escape closes it wherever focus is, returning focus to its trigger when it was inside the panel, though not while a text field outside the menu has focus, as the [Notifications](../knowledge/exact.md) entry says of `aria-keyshortcuts`, and a panel the pointer opened stays closed while the pointer rests on its trigger. A disabled item's trigger is natively disabled: it opens nothing, takes no focus and the arrow keys pass it by; a disabled item without links is a `text` with the `link` role and `aria-disabled`.

The arrow keys follow upstream's table, never wrapping, and leave a key with Alt, Control, Meta or Shift to the browser. On a top-level item of a horizontal menu, ArrowRight and ArrowLeft move to the next and previous items, mirrored when `direction` is `"rtl"`, Home and End to the first and last, and ArrowDown opens the trigger's panel and moves focus to its first link; in a vertical menu ArrowDown and ArrowUp move along it and the arrow toward the inline end opens the panel. Inside a panel, ArrowDown and the inline end's arrow move to the next link, ArrowUp and the other to the previous one, and Home and End to the first and last. Panels open below a horizontal menu lined up with their trigger's start, `left` in a left-to-right flow and `right` in a right-to-left one, and beside a vertical menu on its inline end, flipping to the other side when there is no room, with 4 px of transparent space between, part of the panel's box, so the pointer crossing it stays over the panel. A click, a tap or Enter on a link follows its `href` as any link does, the browser's or the app's routes', and closes the menu in the frame after, once the click has reached every handler, returning focus to the trigger when it was inside the panel; `closeOnSelect` false keeps it open, and a click with a modifier key or the middle button, which opens elsewhere, leaves it open.

```contract
use NavigationMenu, NavigationMenuGroup, NavigationMenuItem, NavigationMenuLink, NavigationMenus, navigationMenuOutside, navigationMenus from "exact-ui-sdk/navigation-menu"

component SiteHeader
  state menus = navigationMenus()
  action changed(next: NavigationMenus)
    menus = next
  action pressed
    menus = navigationMenuOutside(menus, performanceNow())
  view
    column pointerdown=pressed
      NavigationMenuGroup(navigationMenus=menus, onChange=changed)
      NavigationMenu(id="site", label="Main", items=[NavigationMenuItem(value="products", label="Products", href="", current=false, disabled=false, links=[NavigationMenuLink(label="Analytics", href="/analytics", description="See how people use your app.", current=false), NavigationMenuLink(label="Security", href="/security", description="", current=false)]), NavigationMenuItem(value="pricing", label="Pricing", href="/pricing", current=true, disabled=false, links=[])], orientation="horizontal", direction="ltr", delay=50, closeDelay=50, openOnHover=true, closeOnSelect=true, navigationMenus=menus, onChange=changed)
```

The navigation menus of a screen share one `NavigationMenus` state, which the caller keeps, and one `NavigationMenuGroup` showing it, as hover cards share a `HoverCards` and a `HoverCardGroup`: the menu owns no task, so it renders anywhere, and the group runs the frame clock that opens a panel after its delay, closes it after its close delay, switches after the pointer rests on another trigger and closes the menu after a link, and shows and hides the panels in the top layer as the open item changes. Render the group once, outside any `for` over data, where it stays mounted as long as its menus do; it draws nothing. Only one panel is open at a time, in any menu that shares the state; a pointer resting on another menu's trigger while one is open opens that menu's panel after its own delay, as the first closes after its close delay. An opening the clock makes is asked of the caller once: a caller that refuses a hover opening is asked again only when the pointer comes back, and the menus hand their callers a state only when it changes. An ArrowDown more than 50 ms after one the caller refused asks again. The caller hears every press in the page through `pointerdown` on its outermost element, which `navigationMenuOutside` turns into closing the open panel; a press inside a menu first marks itself in the state, and `navigationMenuOutside` then clears the mark and keeps the panel open. `onChange` hands the caller the next state each time anything in it changes, in the order the events arrive: `navigationMenus.menu` names the menu holding the open item, `navigationMenus.open` the open item's `value`, `""` for none, and `navigationMenus.reason` why it last opened, switched or closed, as upstream's reasons are: `trigger-hover`, `trigger-press`, `escape-key`, `outside-press`, `focus-out`, `link-press` or `imperative`. A caller that leaves its state as it was, rather than taking `next`, refuses the change, and the menu stays as it was. `navigationMenuSet(navigationMenus, menu, value, performanceNow())` opens an item from outside the menu, or closes it with `""`, with the reason `imperative`, as upstream's controller does, so a state built with it before the screen renders opens that item from the start; a press on a button outside the menu closes the open panel first, with the reason `outside-press`, before the button's own action runs. Build the state with `navigationMenus()` and change it only through the SDK's functions: its record gains fields as the component does.

The menu takes the ID `id` and its parts IDs that start with `<id>-`, reserved across the page: a trigger `<id>-trigger-<value>`, its panel `<id>-content-<value>` and the panel's visible box the test ID `<id>-panel-<value>`, the panel's links `<id>-link-<value>-<n>` from 0, and a top-level link `<id>-item-<value>`, each value through `encodeURIComponent`; a focus move to anything else counts as leaving the navigation. Focus a trigger from outside with `focus("<id>-trigger-<value>")`, as upstream's controller's `focus` does. Give each item a distinct `value` and each link in a panel a distinct `href`, which key them. Panels hold links alone, each with its `label` and an optional `description` beneath it, inside a list.

`navigation-menu-corpus.mjs` keeps a test of upstream's pure keyboard and pointer functions: every key of the table, a few others and each modifier, in both orientations and both directions, answered by upstream's `listKey`, `panelKey`, `stepIndex` and `isModified`, and 300 generated pointer paths of one to eight moves from an apex beside or above a panel, toward it and away, answered by upstream's safe area; the checks answer each with `navigationMenuListKey`, `navigationMenuPanelKey`, `navigationMenuStepIndex`, `navigationMenuModified` and `navigationMenuAims`. The delays, the Tab order, focus and touch need a page, which the web tests drive. The supported input is a menu of up to a dozen top-level items with up to a dozen links in each panel, delays of whole milliseconds, and one or two menus on a screen; the checks use two menus of three items. Each use adds about 40 KB to the built app's bundle (`NavigationMenuParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Exact's web host gives `hover=` no pointer type, so a touch counts as hover until its press: a tap marks its trigger, whose hover the menu then ignores for a second, so the mouse events a browser sends after a tap reopen nothing. Physical touch devices, screen readers and native hosts remain unverified.

`NestedNavigationMenu` takes NavigationMenu's props with `NestedNavigationMenuItem`s, whose panels hold their `links` and then their `submenus`, `NavigationSubmenu`s, as upstream's menu nested inside a panel is: a submenu with `links` is a button inside the panel that opens a panel of its own at its inline end, the right in a left-to-right flow and the left in a right-to-left one, flipping when there is no room, shown with the submenu's trigger as its `source`, so it follows its trigger in the Tab order, and a submenu without `links` is a link to its `href`. The nested menu adds no second navigation landmark, and nothing in it takes a menu role. A submenu's panel opens on a click on its trigger, which a second click closes, on Enter or Space, and after `delay` when the pointer rests on its trigger, switching at once to another submenu of the same panel unless the pointer is crossing it on its way to the open one, with the same safe area as the outer menu; the pointer leaving the submenu's trigger and panel closes one the pointer opened after `closeDelay`. On a submenu trigger ArrowDown, ArrowUp, Home and End move along the panel's links and submenus, and the arrow toward the inline end opens its panel and moves focus to its first link; inside a submenu's panel the arrows move between its links as in any panel. Escape closes only the submenu's panel, returning focus to its trigger when focus was inside, and then the outer one; a link in a submenu's panel closes every menu, as a press outside does, and a submenu's panel closes as its outer menu switches to another item or closes.

```contract
use NavigationMenuGroup, NavigationMenuLink, NavigationMenus, navigationMenuOutside, navigationMenus from "exact-ui-sdk/navigation-menu"
use NavigationSubmenu, NavigationSubmenuGroup, NavigationSubmenus, NestedNavigationMenu, NestedNavigationMenuItem, navigationSubmenus from "exact-ui-sdk/nested-navigation-menu"

component DocsHeader
  state menus = navigationMenus()
  state subs = navigationSubmenus()
  action changed(next: NavigationMenus)
    menus = next
  action subbed(next: NavigationSubmenus)
    subs = next
  action pressed
    menus = navigationMenuOutside(menus, performanceNow())
  view
    column pointerdown=pressed
      NavigationMenuGroup(navigationMenus=menus, onChange=changed)
      NavigationSubmenuGroup(navigationSubmenus=subs, navigationMenus=menus, onChange=subbed)
      NestedNavigationMenu(id="docs", label="Docs", items=[NestedNavigationMenuItem(value="resources", label="Resources", href="", current=false, disabled=false, links=[NavigationMenuLink(label="Blog", href="/blog", description="", current=false)], submenus=[NavigationSubmenu(value="learn", label="Learn", href="", current=false, disabled=false, links=[NavigationMenuLink(label="Tutorials", href="/tutorials", description="", current=false), NavigationMenuLink(label="Courses", href="/courses", description="", current=false)])])], orientation="horizontal", direction="ltr", delay=50, closeDelay=50, openOnHover=true, closeOnSelect=true, navigationMenus=menus, onChange=changed, navigationSubmenus=subs, onSubmenusChange=subbed)
```

The submenus of a screen share one `NavigationSubmenus` state beside the `NavigationMenus` one, which the caller keeps, built with `navigationSubmenus()` and changed only through the SDK's functions, and one `NavigationSubmenuGroup`, rendered once outside any `for` over data, which runs their clock and shows a submenu's panel only while its outer item is the open one; only one submenu's panel is open at a time. `onSubmenusChange` hands the caller the next submenu state, and `navigationSubmenus.open` names the open submenu's `value`. A submenu's trigger takes the ID `<id>-subtrigger-<item>-<submenu>`, its panel `<id>-subcontent-<item>-<submenu>` and the test ID `<id>-subpanel-<item>-<submenu>` for its visible box, its links `<id>-sublink-<item>-<submenu>-<n>`, and a submenu link `<id>-subitem-<item>-<submenu>`, each value through `encodeURIComponent`. NestedNavigationMenu is a component of its own, so a plain NavigationMenu costs nothing for it; each use adds about 95 KB to the built app's bundle and the submenu group about 10 KB once (`NestedNavigationMenuParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). A submenu's panel opens at its trigger's inline end, on the other side when that has no room, and below its trigger when neither side has room, as at the largest text size on a narrow screen, so it never covers its trigger, which a second click still closes. The arrow keys pass a disabled submenu trigger by. Within 300 ms of a submenu's panel closing, the next opens at once on hover, as upstream's does, and focus moving out of the submenus, onto an outer link or out of the menu, closes the open submenu's panel. A submenu's value and its item's are joined with a hyphen after each has its own hyphens written `%2D`, so `resources-community` and `learn` and `resources` and `community-learn` take different IDs.

Not implemented in `NavigationMenu`:

- a viewport that holds the open panel, takes its size and moves between triggers
- an indicator under the open trigger or the current page's link
- entrance and exit animations, and the motion of panels that switch
- a report once the menu has finished opening or closing
- content other than links in a panel
- closed panels found by find in page
- closed panels left out of the page until they open, where every panel stays in the page out of sight
- a link's own choice of whether it closes the menu
- panel placement options
- link icons
- more than one panel open at once across the menus that share a state
- a trigger disabled while its delay runs, which still opens when the delay ends
- a writing direction read from the page rather than the `direction` prop
- a submenu nested inside a submenu
- closing on a link a script activates with `click()`, which sends no pointer or key event the menu hears
- an Escape and an ArrowDown pressed in one frame, which reopens the panel without moving focus into it
- rendering into a container
- data attributes
- custom rendering
- server rendering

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
- checking an option by a press on its description, which upstream's choice cards do

## Choose one of a few views

`SegmentedControl` is a `radiogroup` named by `label`, with `aria-orientation`, drawn as a row of buttons, one `radio` for each `SegmentedItem`, named by its label, and an indicator behind the checked one. The caller owns `value`, the checked item's value or `""` for none, and receives each choice in `onValueChange`; a caller that keeps the old value refuses it. A click or tap checks an item, and a press on the checked one changes nothing.

```contract
use SegmentedControl, SegmentedItem from "exact-ui-sdk/segmented-control"

component Views
  props
    view: string
    onView: action
  view
    SegmentedControl(id="view", label="View", value=view, items=[SegmentedItem(value="list", label="List", disabled=false), SegmentedItem(value="grid", label="Grid", disabled=false), SegmentedItem(value="board", label="Board", disabled=true)], orientation="horizontal", direction="ltr", loop=true, disabled=false, readOnly=false, onValueChange=onView)
```

The control is one Tab stop, on the checked item, or with nothing checked on the first enabled one, and Tab leaves it from any item. The arrow keys on both axes move to the next or previous enabled item and check it, as WAI-ARIA's radio group says, with Left and Right swapped when `direction` is `"rtl"`, where upstream reads the direction from the page, wrapping unless `loop` is false; a move onto the item already checked reports nothing. Space checks the focused item and Enter checks nothing; Home, End and an arrow with Alt, Control or Command are left to the browser. Exact's host moves a `radiogroup`'s choice on any arrow key that no handler prevented, Shift with an arrow included, so the control prevents Shift with an arrow and does nothing with it, where upstream leaves it to the browser, which may scroll the page. An item's `disabled` disables its button natively, so the arrows pass over it and a press does nothing; `disabled` makes every item `aria-disabled` and takes the control out of the Tab order; `readOnly` lets the arrows move focus without checking anything and ignores presses. A horizontal control wraps its items onto more rows when they do not fit, as at the largest text size.

The indicator is a box filling the checked item, with the ID `<id>-indicator`, so it covers the item exactly whatever its size, fractional widths and a scaled ancestor included; with nothing checked there is none. It moves to the newly checked item at once, where upstream's measures both and lets a stylesheet slide it between them and says which way it went. The control takes the ID `<id>` and each item `<id>-item-<value>`, with the value percent-encoded by `encodeURIComponent`, so give items distinct, non-empty values. The control keeps no task, so it renders under a `for` over data, as the kitchen-sink page's seven cards do. Contract has no form element, so a `name`, `required`, submission and reset do not apply. Native hosts remain unverified.

Not implemented in `SegmentedControl`:

- a controller
- change reasons and canceling them
- an indicator that slides between items and says which way it moved
- Shift with an arrow key left to the browser
- the text direction read from the page, where the caller passes it
- required marking
- disabling by a field set
- custom rendering
- data attributes
- server rendering

## Rate something

`Rating` is a `radiogroup` named by `label`, with a star for each point of `max`, `0` for 5, and one `radio` for each score a star holds: one per star, or with `step` 0.5 two halves side by side, each its own radio, as upstream splits a star, so 2.5 is the first half of the third star. Each radio is named by its score, `1 star` or `2.5 stars`, or by the entry of `labels` at its place among the scores, lowest first, for a caller that names them in its own words; `ratingScores(max, step)` lists the scores and `ratingItemValues(index, step)` those of one star. The caller owns `value`, `some(score)` or `none` before anyone rates, and receives each new score in `onValueChange`; a caller that keeps its value refuses it. A star is drawn full up to the score and partly filled where the score ends inside it. With `deselectable`, a press on the checked radio, or Space on it, clears the score.

```contract
use Rating from "exact-ui-sdk/rating"

component Review
  props
    quality: option<number>
    onQuality: action
  view
    column gap=8
      Rating(id="quality", label="Quality", value=quality, max=5, step=0.5, deselectable=true, disabled=false, readOnly=false, loop=false, direction="ltr", labels=[], valueLabel="", onValueChange=onQuality)
      Rating(id="average", label="", value=some(4.2), max=5, step=1, deselectable=false, disabled=false, readOnly=true, loop=false, direction="ltr", labels=[], valueLabel="Average rating: 4.2 out of 5", onValueChange=onQuality)
```

A mouse or pen over a radio previews its score, filling the stars as far as it, and the preview follows the radio under the pointer, with a button held too, until the pointer leaves the rating, as upstream's reads the element under each move; a touch previews nothing, as upstream's. The rating is one Tab stop, on the checked radio, or on the first, and the arrow keys on both axes move to the next or previous score and check it, as a radio group's do, stopping at the ends unless `loop` is true, with Left and Right swapped when `direction` is `"rtl"`, which also fills a partial star from its right edge. Enter checks nothing, and Home, End, Shift with an arrow and an arrow with Alt, Control or Command are left to the browser, as upstream leaves them; Exact's host gives its own arrow keys only to radios directly inside a `radiogroup`, and Rating's sit inside their stars. `disabled` makes every radio `aria-disabled`, out of the Tab order, ignoring presses and previews. `readOnly` draws the stars alone as one `img` named by `valueLabel`, or by the score's own name, such as `4.2 stars`, with no radios, so it shows any score, such as an average of 4.2 filling a fifth of the fifth star; upstream keeps its radios hidden under the image. Give `max` a whole number and `step` a fraction of a star that divides it, such as 0.5 or 0.25, as upstream rounds the parts per star; scores are worked out to four decimals, as upstream's are.

The rating takes the ID `<id>`, each star `<id>-item-<n>`, which carries upstream's `--rating-fill`, how much of it is filled from 0 to 1, its fill `<id>-fill-<n>` and each radio `<id>-radio-<score>`. It keeps no task, so it renders under a `for` over data, as the corpus page's 300 ratings do. The layout check of the rating page leaves out a partial star's fill cutting its glyph, which is how the fill is drawn. Contract has no form element, so a `name`, `required`, submission and reset do not apply. Native hosts remain unverified.

Not implemented in `Rating`:

- a controller
- change reasons and canceling them
- the text direction read from the page, where the caller passes it
- required marking
- disabling by a field set
- custom rendering
- data attributes
- server rendering

## Choose one option from a list

`Select` is Exact's native `select`: a combobox named by its visible `Label` that shows the chosen option's label, with one option for each `SelectOption`. It is the host's own picker, so how it looks and opens follows each host: on the web the browser's select and its popup list, on iOS and macOS a pop-up button with its menu, as Exact draws a `select` there. This package builds it on that picker, not on a popup list of its own like `Menu`, because the ordinary job, one value from a short list by mouse, keyboard, touch or a screen reader, is what every host's picker already does, accessibly, and a list of this package's own would rebuild that on each host. What upstream adds beyond such a picker is listed below.

```contract
use Select, SelectOption from "exact-ui-sdk"

component InviteRole
  props
    role: string
    error: string
    onRole: action
  view
    Select(id="invite-role", label="Role", hint="Owners can manage members.", error=error, placeholder="Choose a role", value=role, options=[SelectOption(value="member", label="Member", disabled=false), SelectOption(value="admin", label="Admin", disabled=false), SelectOption(value="owner", label="Owner", disabled=false)], disabled=false, onChange=onRole)
```

The caller owns `value` and receives each choice in `onChange`. Set `value` to `""` or the value of an option, and give options unique values. While `value` is `""`, the select shows `placeholder` as a disabled first option, which the open list also holds; once something is chosen it leaves the list, and a `value` set back to `""` brings it back. A disabled option shows in the list and cannot be chosen, and a disabled option set as `value` still shows. `hint` and `error` describe the select as they do a `Field`, and an error marks it invalid. Pressing the label focuses the select without opening it. `disabled` disables the select, and its label then moves no focus. Contract has no form element, so `name` submission, `required`, reset and constraint validation do not apply, and a native select has no read-only state.

Exact keeps a select's choice until its bound `value` changes, as it keeps typed text in a field (`docs/contract-for-agents.md` at the Exact pin), so a caller that keeps the old value does not refuse the change: the select shows the refused option until `value` changes.

On the web the checks show this. In Chromium a click, Space or Alt+ArrowDown opens the list on the chosen option, or on the placeholder while nothing is chosen, with focus kept on the select and the highlighted option its active option. The arrow keys, Home and End move the highlight, passing over disabled options, and typed letters move it to the next option they start. Enter or Alt+ArrowUp chooses the highlighted option, closes the list and keeps focus on the select. Escape, a second click on the select or a click beside it closes the list; the page hears no Escape. Once the highlight has moved, Chromium on Linux chooses the highlighted option on Escape and on Tab too, and Tab leaves focus on the select. Enter opens the list, as Space does and as upstream's Enter does: the select app's check sends Chromium a Return with its character, and a review's probe saw an operating system's Return open it in headed Chromium and WebKitGTK, where Playwright's headless WebKit opens no list for any key. On a closed select typed letters choose the next option they start, passing over disabled options, in Chromium and in Playwright's WebKit 2388, and in both ArrowDown on a closed select chooses the next enabled option too. WebKit 2388 sends no `input` or `change` for some of these changes, such as a second ArrowDown or the same letter typed again, so the select shows an option its caller has not heard of. A tap on the label focuses the select in WebKit with touch. The checks cannot reach the browser's popup with a pointer or measure it, and a click that opens WebKit's list is unverified. Safari, physical iOS and native hosts remain unverified.

Not implemented in `Select`:

- multiple selection, select all and a summary of the chosen labels
- groups and separators
- item icons
- custom rendering
- a search field in the list, with recent items, result counts and asynchronous results
- a clear button
- a read-only select
- required marking
- disabling by a field set
- a list exposed as a listbox, advertised by the trigger and named by the select's label
- focus on the highlighted option, where each host keeps focus on the select
- a placeholder kept out of the open list
- opening the list on its first option while nothing is chosen, where the host opens it on the placeholder
- opening the list on the first enabled option when the value is disabled
- keys each host's list takes its own way: Enter and ArrowDown opening it, Space choosing in it, Ctrl+N, Ctrl+P and Cmd with an arrow
- Escape and Tab that leave the value unchanged after the highlight moved, where Chromium chooses the highlighted option
- Tab in the open list moving focus on from the select
- keyboard changes on a closed select that WebKit 2388 sends no input or change for, such as a second ArrowDown or a repeated letter
- refusing a change, which leaves the refused option showing until the value changes
- items that change while the list is open
- placement, alignment and an arrow for the list, and the chosen option over the trigger
- sheet presentation
- a controller with payloads and triggers outside the select
- a controlled open state
- open from the start
- value-change and open-change reasons
- refusing dismissal
- modal and non-modal lists
- object values
- a virtualized list
- a typeahead label apart from the option label
- focus return beyond the select
- rendering into a container
- data attributes
- server rendering
- a `debug` option that logs each change

## Choose from a list that stays in view

`Listbox` is a list of options that stays in view, for choosing one or several, as upstream's `Listbox` is: a `listbox` named by `label`, with one `option` for each `ListboxOption`, named by its label. Options that share a `group` sit together in a `group` named by the label its `ListboxGroup` gives, shown above them, and a line with the `none` role, hidden from the accessibility tree as upstream's separator is, divides each run of options from the one before. Each option says whether it is selected with `aria-selected` `true` or `false`, and a disabled option, or every option of a disabled list, has `aria-disabled`. `indicator`, such as `"✓"`, shows beside each selected option, hidden from the accessibility tree, so it stays out of the option's name; `""` shows none.

```contract
use Listbox, ListboxGroup, ListboxOption from "exact-ui-sdk"

component Toppings
  props
    chosen: string[]
    onChoose: action
  view
    Listbox(id="toppings", label="Toppings", value=chosen, options=[ListboxOption(value="basil", label="Basil", disabled=false, group="herbs"), ListboxOption(value="garlic", label="Garlic", disabled=false, group="herbs"), ListboxOption(value="olive", label="Olive", disabled=true, group="vegetables"), ListboxOption(value="onion", label="Onion", disabled=false, group="vegetables")], groups=[ListboxGroup(value="herbs", label="Herbs"), ListboxGroup(value="vegetables", label="Vegetables")], multiple=true, activation="manual", orientation="vertical", direction="ltr", loop=true, deselectable=false, virtualFocus=false, disabled=false, indicator="✓", maxHeight="320px", onChange=onChoose)
```

The caller owns `value`, the values of the selected options, and receives each new value in `onChange`; a caller that keeps the old value keeps the selection as it was, which is how it refuses a change. A single list, with `multiple` false, holds at most one value: a press, Space or Enter chooses an option, and choosing the selected one again keeps it, or empties the value with `deselectable`. A multiple list's value is in the order its options were chosen, as upstream's is: an option toggled on goes at the end and one toggled off leaves, a Shift range adds its enabled options in list order to what was selected when its anchor was set, and Control or Command with A adds every enabled option missing, in list order, or removes them all once every one is selected. A disabled option is never chosen, and a `disabled` list changes nothing. `listboxSelectAll(value, options)` gives the value with every enabled option added, as upstream's controller's `selectAll` does, for a caller's own select-all button.

The options take real focus, and the list is one Tab stop, as upstream's is by default: Tab lands on the option focused last while it is still in the list, else on the first enabled option that is selected, else on the first enabled one, else on the first, and Tab or Shift+Tab leaves the list from any option. A press focuses the option pressed, a press on the list's padding focuses the option that holds the Tab stop, and the list itself is never a Tab stop of its own. With `virtualFocus` the list is the Tab stop and keeps focus, as upstream's is with it: keys move a highlight, which the list names with `aria-activedescendant` and draws with a background; a press highlights and chooses an option while focus stays on the list; the pointer moving over an enabled option moves the highlight once one shows; and focus leaving the list clears it. When the caller removes the highlighted option, the list points at nothing, and Space or Enter acts on the option that holds the Tab stop, as upstream's does. A disabled list is no Tab stop, and a press on one of its options leaves focus where it was and changes nothing, as upstream's does; its options keep `tabindex=-1`, where upstream's have none.

Keys follow `orientation`: ArrowDown and ArrowUp move along a vertical list, and ArrowRight and ArrowLeft along a horizontal one, swapped with `direction="rtl"`, where upstream reads the direction from the page; the other axis's arrows do nothing. Home and End move to the first and last enabled option, and PageDown and PageUp ten enabled options, stopping at the ends, while the arrows wrap unless `loop` is false. Keys and typeahead pass over disabled options, and from a disabled option a press focused, a step counts from where it sits. A printable character typed without Control, Command or Alt moves to the next enabled option whose label starts with what was typed within 500 ms of the key before, ignoring case; the same letter typed again steps through the options that start with it, unless a label starts with the repeated letters, and Space continues a search while it still matches. With `activation="automatic"` the option the keys move to is selected: a single list chooses it, and a multiple list's selection becomes that option, while Control or Command with an arrow only moves focus. With `"manual"` the keys only move focus, and Space or Enter chooses the focused option in a single list and toggles it in a multiple one. Upstream chooses `automatic` for a single list and `manual` for a multiple one when it is left out; here the caller passes it. In a multiple list, Shift with an arrow, Home or End selects the range from the anchor, the option chosen last without Shift, to the option it moves to, and never wraps; Shift with Space or Enter selects the range to the focused option. A range adds to what was selected when the anchor was set with manual activation or with Control or Command held, as Control or Command with Shift and Home or End does, and otherwise replaces the selection. Control or Command with A selects every enabled option, and pressed again unselects them. A single list leaves Control or Command with A to the page, and every list leaves it Escape and any key with Alt.

In a multiple list a mouse press toggles its option with manual activation, and with automatic activation the selection becomes that option, unless Control or Command is held, which toggles it; Shift with a press selects the range from the anchor to the option pressed, by the rule above, and selects no text on the page. A touch tap, and a press with no pointer behind it, such as a screen reader's, toggles its option whatever the activation, as upstream's do; a script's click does the same here, where upstream's replaces the selection as a mouse press does.

The list scrolls inside itself once it grows taller than `maxHeight`, a CSS length such as `"320px"`, or `"none"` for no limit. With `virtualFocus` the keys scroll the list itself to show the option they highlight, by its own offset alone, leaving a scrolling page or form around it where it was, as upstream's do. Without it, the option they move to takes focus, and the browser scrolls it into view as focus arrives: Exact's `focus(id)` gives no `preventScroll`, so a page or form around the list scrolls too when the option lies outside it, where upstream's scrolls only the list. Listbox keeps no task: its typeahead compares `performanceNow()` with the time of the key before, where upstream runs a reset timer, so it renders under a `for` over data, as the fourteen lists of the kitchen-sink page do.

The list's own ID is `id`. Each option takes `<id>-option-<value>` and its indicator `<id>-check-<value>`, and each group `<id>-group-<group>` and its label `<id>-grouplabel-<group>`, with the value or the group percent-encoded by `encodeURIComponent`, so `New York` gives `<id>-option-New%20York`; upstream encodes only whitespace and `%`, so values with other characters that encoding changes have other IDs here. Each kind of part has its own prefix, so no value gives two parts one ID. The IDs are reserved across the page: focus moving to an element whose ID starts with `<id>-option-` counts as staying in the list, so give no other element an ID that starts with the list's ID and a hyphen. Give options distinct, non-empty values, any strings, and keep the options of each group together, since a group that comes twice gives two groups one ID. Typeahead compares labels in lowercase, as upstream does for ASCII text, without upstream's folding of accents and of the letters its collator treats alike in the user's language, so the supported labels are those whose letters lowercase to what is typed, with single spaces between words. Each render works out every option's row, whether it is selected and whether it holds the Tab stop, once for the whole list, and its groups' labels by one sort of the groups with the runs, and a change finds which options the value holds by sorting the two together rather than searching one in the other, so both grow about linearly with the options, the value and the groups. Exact limits one evaluation to 65,536 list steps, which sets the size a list supports. Measured in the driver's Chromium, with times that include the driver's settling: a list of 1000 options, all selected, renders in 0.32 s, one of 2000, all selected, in 0.5 s, and one of 5000 with one selected in 0.8 s; with 2000 options every key, press and Control+A, and a caller's `listboxSelectAll`, takes under 0.7 s. Every operation works on lists of up to 2000 options, in as many as 250 groups, with a value of up to 4000 values, the options a caller shows and those it keeps selected without showing them, and on single lists of up to 5000 options. Past that an evaluation runs out of list steps: with 3000 options, Control+A, a Shift range or a step on a multiple list with nearly every option selected changes nothing, and no error reaches the page; a multiple list of 5000 options with all of them selected, and any list of 10000, renders no options, with an error in the console.

Contract does not carry `aria-multiselectable` (`lower-unknown-attr`), so a multiple list cannot say that it holds several, where upstream's says so, and Contract writes `aria-activedescendant` empty while nothing is highlighted, where upstream removes it. A focused option that the caller removes, or moves to another place in the list, leaves focus on the page, where upstream hands focus back to the list or keeps it on the moved option. A component hears no event when its props change, and the `change` task that would hear one is refused under a `for`, so the list learns of a caller's change only when it next renders or hears an event: a value that the caller changes and changes back while focus is outside, such as clearing it and setting it again, keeps the option focused last as the Tab stop, where upstream forgets it. Contract has no form element, so `name`, `form`, `required`, reset and restore do not apply, and it does not carry `aria-readonly`, so there is no read-only list. Native hosts remain unverified.

Not implemented in `Listbox`:

- change reasons and canceling them
- a controller
- a multiple listbox that says so with aria-multiselectable
- aria-activedescendant written empty rather than removed
- an activation that follows multiple when left out
- the text direction read from the page, where the caller passes it
- a read-only listbox
- required marking
- disabling by a field set
- a Field label and description around the list
- object values
- a group without a label
- item icons
- an indicator kept in the page while its option is unselected
- options rendered as links
- tabindex written as -1 on the options of a disabled listbox rather than left out
- lists of more than 2000 options or 4000 values, or more than 5000 options in a single list
- focus moving to an option without scrolling the list's ancestors
- forgetting the option focused last when the caller changes the value and changes it back while focus is outside the list
- a script's click that replaces the selection as a mouse press does
- scrolling the selected option into view when the list first shows
- keeping the focused option clear of the list's scroll padding
- focus handed back to the list when its focused option leaves it
- focus kept on an option the caller moves
- the highlighted option reported to the caller of a list that is not virtualized
- no highlight reported when the caller removes the highlighted option of a virtualized list
- a typeahead label apart from the option label
- typeahead that folds accents as the user's language does
- options of a virtualized list that assistive technology finds as options, with their place in the whole list
- groups in a virtualized list
- a horizontal virtualized list
- scrolling only a virtualized list, not the page around it, to an option highlighted with virtual focus
- virtualized lists of more than 10,922 options that can all be selected, or of more than 16,000 options, or 21,845 options and values together
- keys in a virtualized list of more than 4,500 options while a view transition defers its update
- loading more options as the highlight reaches the last one
- a wheel that picks the option at its centre as the list scrolls
- focus kept by typing to an option far out of the page of a virtualized list whose labels wrap onto a second line, where focus can fall to the page, in Chromium and WebKit 2388, at c7111804 and at the current pin
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Choose from a long list

`VirtualizedListbox` is `Listbox` for long lists, as upstream's `Listbox` is with `items`, `onHighlight` and each item's `index`: the caller passes every option as data, and the component puts its options in Exact's virtualized `list`, which mounts only the rows near the list's port, so a list of 10,000 options holds about 24 in the page, while the keys, typeahead and selection reach every option.

```contract
use VirtualizedListbox, ListboxOption from "exact-ui-sdk"

component Recipients
  props
    people: ListboxOption[]
    chosen: string[]
    onChoose: action
  state shown = ""
  action follow(value: string, index: number)
    shown = `${index + 1} of ${people.length}`
  view
    column gap=8
      VirtualizedListbox(id="recipients", label="Recipients", value=chosen, options=people, multiple=true, activation="manual", loop=true, deselectable=false, virtualFocus=false, disabled=false, indicator="✓", height="320px", onChange=onChoose, onHighlight=follow)
      text shown
```

It takes `Listbox`'s props apart from `groups`, `orientation`, `direction` and `maxHeight`, and every rule above for its value, keys, typeahead, presses, Tab stop, `virtualFocus`, IDs and supported values holds for it, with its options in one vertical list: an option's `group` is ignored, and `height`, a CSS length such as `"320px"`, bounds the list, as Exact's virtualized list needs (`lower-collection-unbounded`). `onHighlight(value, index)` hears each option that a key, typeahead, or with `virtualFocus` a press or the pointer highlights, with its index among all the options, as upstream's `onHighlight(value, { index })` does, and not focus arriving by Tab or a press without `virtualFocus`, as upstream's does not. Upstream leaves the windowing to the caller, who renders the visible rows with a virtualizer, gives each its `index` and scrolls to the highlight from `onHighlight`; here Exact's list does both, so `onHighlight` is the caller's to use or ignore. The list keeps the option holding the Tab stop and the highlighted one mounted (`keep-mounted`), so the option a key moves to is in the page when it takes focus, and focus scrolls the list to it; the list estimates each option at the height of one line of its text with the option's padding, measured from a hidden sample beside the list (`resize`), since Exact leaves the option focus scrolled to at the end short of it when the rows mounted around it are shorter than the estimate (`VirtualizedLists` in the [Exact knowledge](../knowledge/exact.md)); an option whose label wraps is taller than that estimate, and the list also scrolls the option a key focuses into view at the nearer edge, since WebKit 2388 otherwise left the list at its end after End and then Home over options whose labels wrap at a 24 px root; with `virtualFocus` the list scrolls the highlighted option into view at the nearer edge (`scrollIntoView` with `block="nearest"`), which, as focus does, also scrolls a page or form around the list when the option lies outside it. Scrolling the list away from the focused option keeps that option in the page, so focus stays and the keys go on from it. The list inside the listbox is `<id>-list`, an element with the `none` role that scrolls; it has `tabindex=-1`, so it is never a Tab stop of its own, which Chrome would otherwise make a scroller, and focus reaching it, as from a press on its empty space, goes to the option holding the Tab stop, or with `virtualFocus` to the listbox, keeping the highlight; focus moving onto it counts as staying in the list, so give no other element that ID. When one key both highlights and selects an option, `onHighlight` comes before `onChange`, as upstream calls them. A disabled list takes no highlight and reports none, whether focus reaches it from a press on its empty space or the pointer moves over its options.

Exact wraps each row of a virtualized list in a `div` with `role="listitem"` and its own `aria-posinset` and `aria-setsize`, which a component cannot change, and an option inside a list item is outside the listbox ARIA requires around it: Chrome's accessibility tree holds the listbox named by `label` with each option a generic node, without its name or selected state, whatever role the list itself has, though the elements carry `role="option"`, `aria-selected` and `aria-disabled` as `Listbox`'s do. Contract carries neither `aria-owns`, which could hand the options back to the listbox, nor `aria-posinset` and `aria-setsize` on the options, where upstream's tell the place of each in the whole list. So assistive technology in Chrome finds no options in the list; no screen reader was run, and WebKit's tree was not read. Find in page sees only the options in the page.

Exact limits one evaluation to 65,536 list steps, and an action and the actions it calls share one, so the list works out what its keys and presses need, the options' keys, the enabled options, which options the value selects, which enabled ones it misses and the Tab stop, in a chain of stages, each evaluated on its own when the options, the value or the list's memory change, and its actions read the result through their handlers. The first stage reads `options` and `value` once, so options and a value computed where the list is used, such as `rows.map(…)` and `chosen.map(…)`, are worked out once a change there, and once more in each key, press, pointer or focus action, which compares them with the ones the stages saw: such inputs worked at every size below, keys included; a computation dearer than a step an item takes those sizes down by its cost, so hold large options and values in state. The dearest stages take four list steps an option, or three for each option and each value together, so every operation works on single lists of up to 16,000 options, renders 16,384 with one selected, and works on multiple lists holding up to 21,845 options and values together, so up to 10,922 options where every option can be selected, as Control+A does; past those sizes a stage runs out of list steps and Exact stops the page (`Poisoned` in the driver's journal), as 16,385 options, 10,000 options with 11,846 values and Control+A over 11,000 options did. Measured in the driver's Chromium, with times that include the driver's settling of about 0.1 s: a list of 10,000 options renders in 0.21 s, End takes 0.15 s, and Control+A selects all of them in 0.17 s and clears them in 0.15 s.

A caller's `listboxSelectAll` runs in the caller's own action, where it takes about three list steps an option from an empty value, eight with one value held, then one more an option for each further value up to four, and about thirteen an option and four a held value past four: measured, it works up to 21,845 options from an empty value, 8,100 holding one, 7,200 holding two, 6,500 holding three, 5,900 holding four, 5,000 holding ten and 4,000 holding 3,000, each failing 100 to 200 options further, where its action runs out of list steps and changes nothing. What it returns selects every enabled option, so for the list it feeds the 10,922 above holds too: from an empty value the helper fits a larger list than the list can hold selected, and Control+A in the list itself selects every option up to 10,922.

The list's handlers read the stages of the last tree update. A view transition, which a change of a `sharedElement` starts, defers that update, so a key in the same moment, such as a parent's `keycapture` that writes the value as it starts one, finds stages older than the props; the action then compares them and works them out again inside itself, which takes about fourteen list steps an option: measured, a list of 4,500 options did so, and one of 5,000 refused the key, leaving the value as the parent wrote it, after which a Space or Enter the list did not handle presses the focused option as its own press would.

Inside a flex column shorter than `height`, the list shrinks to the room left, as a scroller does, so what follows it stays in view.

## Render a long list

Upstream's `createVirtualizer` works out which rows to render and where; Exact's `list virtualized=true` does that itself. Give it one keyed `for` and a bound on its height, and it mounts only the rows near its port, in a scroller as tall as every row: of a ledger of 10,000 rows of 32 px, fewer than 60 are in the page at once, and those of wherever it scrolls ([VirtualizedLists](../knowledge/exact.md)). `estimated-item-height` is the estimate, and the list measures each row it mounts and keeps the measured size with the row's key, so rows of any height and rows the caller re-sorts stay in place without a `measure` call. `keep-mounted=[key]` keeps a row in the page wherever the window is, such as the row that holds focus; `scrollIntoView("list-id", key, block=…)` brings a row to the `start`, `center` or `end` of the port or only as far as it shows with `"nearest"`, upstream's `auto`; `reachend=` asks for more as the end comes near, once for each count, since the end it reaches moves away with the rows it adds; and a horizontal list, with `display="flex"`, a `height` and `estimated-item-width`, mounts only the cards near its port too.

```contract
component Contacts
  state count = 100
  state focused: option<number> = none
  action more()
    count = count + 30
  action held(n: number)
    focused = some(n)
  action middle()
    scrollIntoView("contacts", 49, block="center", behavior="instant")
  view
    column gap=8
      button "Center 50" press=middle
      list virtualized=true id="contacts" aria-label="Contacts" appearance="none" height=240 estimated-item-height=40 reachend=more keep-mounted=[focused]
        for n in range(count) key=n
          row height=40 align-items="center"
            button `Contact ${n + 1}` focus=held(n)
```

A header laid over the list, as upstream's `scrollMargin` serves, is a sibling positioned over its top, with the list's `padding-top` and `scroll-padding-top` set to its height, so a row brought to the start sits below it; Exact refuses a sticky row inside the list (`lower-collection-fixed-flow`). The long-lists app checks each of these, the ledger with a row's start where its index puts it, notes of different heights in either order, four rows with one measured taller, each row's start and the scroller's height following it in either order, the contacts, a strip of 365 days and rows under a header.

Not implemented in `createVirtualizer`:

- find in page reaching the rows that aren't mounted, which Exact's list leaves out of the page
- an overscan the caller sets: the list decides how many rows it mounts beyond its port
- each row's place in the whole list as aria-posinset and aria-setsize the caller writes, where Exact's row wrappers carry their own

## Follow the end of a log

Upstream's `createStickToBottom` follows new content while the reader is at the end. Exact's list does with `scroll-start="end"` and `scrollFollowEnd=true`: it opens at the end, follows rows that arrive and text that grows while it rests there, stops following once the reader scrolls up, and keeps the rows in view where they are as rows above them are added or removed, as CSS scroll anchoring does, which is what upstream's `prepend()` arranges before older messages load. The `scroll` event's `ScrollEvent` says whether the reader is at the end: as upstream's does, the caller stops following when a scroll moves up away from the end and follows again when one reaches it, a reader's own scroll back down included, and `scrollIntoView("log-id", lastKey, block="end", behavior="smooth")` takes them back there. Turning `scrollFollowEnd` off is upstream's `release()`. Content that arrives below a reader who is away sends no `scroll`, since the offset stays, so the caller marks it unseen as it adds it.

```contract
shape Line
  id: number
  text: string

component Log
  state lines: Line[] = []
  state next = 0
  state following = true
  state away = false
  state unseen = false
  state lastTop = 0
  action moved(x: number, y: number, e: ScrollEvent)
    away = e.scrollHeight - e.scrollTop - e.clientHeight > 8
    if e.scrollHeight - e.scrollTop - e.clientHeight <= 8
      unseen = false
      following = true
    else if e.scrollTop < lastTop - 1
      following = false
    lastTop = e.scrollTop
  action arrived()
    lines = lines.concat([Line(id=next, text=`Line ${next}`)])
    next = next + 1
    if not following
      unseen = true
      away = true
  action latest()
    following = true
    unseen = false
    match lines.at(-1)
      case some(l)
        scrollIntoView("log", l.id, block="end", behavior="smooth")
      case none
        unseen = false
  view
    column gap=8
      list virtualized=true id="log" role="log" aria-label="Log" appearance="none" height=240 estimated-item-height=32 scroll-start="end" scrollFollowEnd=following scroll=moved
        for l in lines key=l.id
          text l.text padding=6
      button "Add a line" press=arrived
      if unseen
        button "Jump to latest" press=latest
```

The long-lists app checks the chat it builds this way: it opens at the end, a scroll up stops it following and a new message then leaves the reader where they are and is unseen, Jump to latest takes them back and the list follows again, a message that grows is followed, letting go at the end leaves new messages unseen, a scroll back to the end after letting go follows again, a message that grows below a reader who scrolled up is unseen and shows Jump to latest, and ten older messages loaded above and two removed leave the rows in view still, as does a message arriving at the end, which is unseen, and more older messages after it.

Not implemented in `createStickToBottom`:

- content that grows by itself below a reader who is away, such as an image that loads, counted as unseen without the caller marking it
- the place kept as the page itself scrolls while a row arrives, and near the end as rows above are removed, which the checks leave to Exact's scroll anchoring unexercised

## Move a highlight through options

Upstream's `createListbox` is the behaviour under its Listbox and Combobox: one highlighted option, the arrows and Page keys moving it, typing filtering the options or finding one. In this SDK that is [Combobox](#search-a-list-and-choose), whose input keeps focus and names the highlighted option with `aria-activedescendant` while its `filter` matches the options by their labels as someone types, [Listbox](#choose-from-a-list-that-stays-in-view), whose options take real focus and whose Home, End and typing find options, and [VirtualizedListbox](#choose-from-a-long-list), whose `onHighlight` reports each highlight with its index, so a caller loads the next page once the index is the last option's, as upstream's `onEnd` does. Choosing the highlighted option is each component's, where upstream leaves it to the caller. Upstream's filter function, which scores each option and hides those scoring 0, is the caller's own in Exact: it works its options out from the query that `onQueryChange` reports, scored, filtered and sorted best first with `sortBy(…, score, "desc")`, and passes them to Combobox with `filter="none"`, which shows them as given.

```contract
use ListboxOption, VirtualizedListbox from "exact-ui-sdk/listbox"

fn items(count: number): ListboxOption[] = range(count).map(i => ListboxOption(value=`item-${i}`, label=`Item ${i + 1}`, disabled=false, group=""))

component Paged
  state count = 20
  state value: string[] = []
  action chose(next: string[])
    value = next
  action heard(key: string, at: number)
    if at == count - 1
      count = count + 20
  view
    VirtualizedListbox(id="paged", label="Items", value=value, options=items(count), multiple=false, activation="manual", loop=false, deselectable=false, virtualFocus=true, disabled=false, indicator="", height="12rem", onChange=chose, onHighlight=heard)
```

The listbox-recipes app checks the parts of upstream's behaviour those components give: options carrying their IDs, role and tab index once the list shows and a disabled option saying so, the arrows moving a combobox's highlight past a disabled option while focus stays in its input, wrapping or stopping at the ends, ArrowUp from no highlight reaching the last option, typing filtering the options with the highlight leaving with its option, options the caller scores shown best first with those scoring 0 left out, clearing the query showing them all, a query that matches nothing highlighting nothing so Enter chooses nothing, real focus moving with the keys and starting from an option focus reached another way, and the index reported with each highlight that loads the next page.

Not implemented in `createListbox`:

- matching that folds accents as the user's language does
- a count of the options that match, beside the empty text Combobox shows when none do
- Space left to the caller with real focus, where Listbox chooses the option
- the highlight a list takes as it gains focus reported to `onHighlight`
- a highlight that leaves with its option reported to `onHighlight`
- focus going back to the list when the focused option leaves it
- `aria-activedescendant` left out while nothing is highlighted, where Combobox writes it empty

## Pick by scrolling a wheel

Upstream's `bindScrollPicker` turns a scrolling listbox into a wheel whose centre option is its value. In Exact the wheel is a scroller with `scroll-snap-type="y mandatory"`, room above and below for the first and last options to reach the centre, and options of one height with `scroll-snap-align="center"`, so the browser snaps it. Its `scroll` action works out the centre option from `scrollTop` and the option's height and chooses it as it passes, its `scrollend` action settles on the nearest option that is enabled, leaning toward the way it was moving, as upstream's `nearestEnabled` does, and the keys, Home, End and the Page keys, and a press choose an option and glide to it with `scrollIntoView(…, block="center", behavior="smooth")` while a latch keeps the scroll from choosing the options it passes. A page is the options that fit in the list less one, `round(height / spacing) - 1`, as upstream's measures it: the key's action reads the list's and the first and last options' boxes with `frame()`, so a list of 180 px over options of 36 px pages by four. Under the reduced-motion preference, which `exactViewport().prefersReducedMotion` reads, the wheel jumps there with `behavior="instant"`, as upstream's does. A keyed task on the value glides to a value set from outside without reporting a change, and a task on mount centres the chosen option. Each option's `--picker-offset` is its distance from the centre in options, for CSS to draw the wheel.

```contract
shape Motion
  prefersReducedMotion: bool

component Wheel
  props
    id: string
    options: string[]
    value: string
    onChange: action
  state top = 0
  state size = 36
  state target = -1
  resource motion = exactViewport() as shape Motion
  action glide(to: number)
    if motion.prefersReducedMotion
      scrollIntoView(`${id}-${to}`, block="center", behavior="instant")
    else
      scrollIntoView(`${id}-${to}`, block="center", behavior="smooth")
  action place()
    scrollIntoView(`${id}-${options.indexOf(value)}`, block="center", behavior="instant")
  action scrolled(x: number, y: number, e: ScrollEvent)
    let step = options.length > 1 ? max(1, (e.scrollHeight - e.clientHeight) / (options.length - 1)) : 36
    top = e.scrollTop
    size = step
    if target < 0 and options.indexOf(value) != max(0, min(options.length - 1, round(e.scrollTop / step)))
      onChange(match options.at(max(0, min(options.length - 1, round(e.scrollTop / step)))) { case some(o) => o, case none => value })
  action settled()
    target = -1
  action go(to: number)
    if to >= 0 and to < options.length and to != options.indexOf(value)
      target = to
      onChange(match options.at(to) { case some(o) => o, case none => value })
      glide(to)
  action keyed(k: string)
    let box = frame(id)
    let first = frame(`${id}-0`)
    let last = frame(`${id}-${options.length - 1}`)
    let spacing = options.length > 1 ? (last.y + last.height / 2 - first.y - first.height / 2) / (options.length - 1) : 0
    let page = spacing > 0 ? max(1, round(box.height / spacing) - 1) : 1
    let at = options.indexOf(value)
    if k == "ArrowDown" or k == "ArrowUp" or k == "PageDown" or k == "PageUp"
      preventDefault()
      go(max(0, min(options.length - 1, at + (k == "ArrowDown" ? 1 : k == "ArrowUp" ? -1 : k == "PageDown" ? page : 0 - page))))
  task start key=true
    change(place)
  view
    column id=id role="listbox" aria-label="Hour" aria-activedescendant=`${id}-${options.indexOf(value)}` tabindex=0 height="11.25rem" overflow="auto" padding-top="4.5rem" padding-bottom="4.5rem" box-sizing="border-box" scroll-snap-type="y mandatory" scroll=scrolled scrollend=settled key=keyed
      for o, i in options key=o
        text o id=`${id}-${i}` role="option" aria-selected=(o == value) height="2.25rem" line-height="2.25rem" text-align="center" flex-shrink=0 scroll-snap-align="center" press=go(i) --picker-offset=(i - top / size)
```

The option's height comes from the scroll range, `(scrollHeight - clientHeight) / (count - 1)`, which a transform around the list doesn't scale, and sizes in `rem` keep the wheel whole at the largest text size. The list-editing app checks an hour wheel built this way, with 03 and 04 disabled: the chosen hour centred from the start with nothing chosen, the offsets, a mouse wheel choosing the hour it stops on, a scroll that stops on a disabled hour settling on the nearest enabled one, the keys and a press each choosing once and gliding there, past disabled hours, with every hour each key reported listed, Page Down from 07 landing on 11, a jump under reduced motion, in Chromium by the scroll it asks for and in WebKit 2388 by every offset the wheel passes, a value set from outside gliding there with no change reported, and a minute wheel inside a scaled box centring its minute.

Options of different heights, and a horizontal strip, which right-to-left text runs from the right, take the same scroller with `scroll-snap-type="x mandatory"` for a strip: the `scroll` action reads the list's box and each option's with `frame()` and chooses the option whose centre is nearest the list's, as upstream's measures their centres, and the arrows along the strip move one option, Left moving on in right-to-left text, with `inline="center"` for a strip. The list-editing app's `Strip` checks a column of options of 20, 80, 32, 60 and 20 px, each scroll choosing the option centred where it stops, and a right-to-left strip of 24 chapters, ArrowLeft moving to the next, ArrowRight back and a press centring one.

Not implemented in `bindScrollPicker`:

- real focus on the options, where the wheel's list keeps focus and names its option with `aria-activedescendant`
- centring the chosen option in a wheel mounted while hidden, once it shows
- a mouse drag that scrolls the wheel
- the Page keys, disabled options and each option's `--picker-offset` in a strip of options of different sizes or a horizontal one, which the list-editing app's strip leaves out

## Edit a value in place

Upstream's `createInlineEdit` runs an editing session over items. In Exact the session is the caller's state: the key of the record being edited, never its place in the list, and the text typed. An item's Enter or F2, a double click or a character typed on it starts editing, the field rendered in the item's place in the same action that `focus` reaches and whose text `setSelectionRange` selects, or that holds the typed character with the caret after it. Enter or F2 with Control, Alt or Meta held starts nothing. In the field, no key acts while an input method is composing (`e.isComposing`); otherwise Enter saves, Escape puts the text back and, with `stopPropagation()`, keeps the press from a popup around the list, as upstream's does, and Tab and focus leaving save, Tab moving on to the next field and Shift+Tab back to the one before; the caller's own check keeps the editor open by not ending the session, text left as it was ends it without saving, and after Enter or Escape focus goes back to the item, or, when a Rename button that started editing has gone, to the focusable row around the field, as upstream's falls back to the focusable element around its input. The session ends in the action that saves, so the `focusout` the field sends as it leaves the page finds nothing to save twice. Rows the caller adds or removes around the record leave the session on it, and when the caller removes the record itself, the field leaves the page and its `focusout` ends the session without saving, as upstream's input leaves with its item; a key that finds the record gone starts a new session.

```contract
shape Playlist
  id: number
  name: string

fn nameOf(list: Playlist[], id: number): string = match list.filter(p => p.id == id).at(0) { case some(p) => p.name, case none => "" }
fn holds(list: Playlist[], id: number): bool = id >= 0 and list.filter(p => p.id == id).length > 0

component Playlists
  props
    playlists: Playlist[]
    onRename: action
  state editing = -1
  state draft = ""
  action began(id: number)
    editing = id
    draft = nameOf(playlists, id)
    focus("rename")
    setSelectionRange("rename", 0, -1)
  action ended(back: bool)
    let id = editing
    if not holds(playlists, id)
      editing = -1
    else if draft.trim() != ""
      if draft != nameOf(playlists, id)
        onRename(id, draft)
      editing = -1
      if back
        focus(`playlist-${id}`)
  action itemKey(id: number, k: string, e: KeyboardEvent)
    if not holds(playlists, editing) and (k == "Enter" or k == "F2") and not e.ctrlKey and not e.metaKey and not e.altKey
      preventDefault()
      began(id)
  action typed(next: string)
    draft = next
  action fieldKey(k: string, e: KeyboardEvent)
    if k == "Enter" and not e.isComposing
      preventDefault()
      ended(true)
    else if k == "Escape" and not e.isComposing
      let id = editing
      preventDefault()
      stopPropagation()
      editing = -1
      if holds(playlists, id)
        focus(`playlist-${id}`)
  action left(e: FocusEvent)
    if editing >= 0
      ended(false)
  view
    column role="list" aria-label="Playlists"
      for p in playlists key=p.id
        row role="listitem"
          if editing == p.id
            input id="rename" aria-label=`Rename ${p.name}` value=draft input=typed key=fieldKey focusout=left
          else
            text p.name id=`playlist-${p.id}` tabindex=0 key=itemKey(p.id) dblclick=began(p.id)
```

The list-editing app checks a playlist and a product's fields built this way: Enter starts with the text selected and Enter saves once with focus back on the item, Enter or F2 with a modifier starting nothing, an input method's Enter saving nothing and its Escape and Tab keeping the editor open with the text, a typed character starting over, Escape that the page around the list does not hear, a double click, a row removed above the record being edited leaving Enter to save that record, the record itself removed ending the session with nothing saved, blank text that keeps editing even through Tab, unchanged text, focus leaving saving once without pulling focus back, Rename that leaves while it edits, with Enter and Escape then focusing the row around the field, Tab saving and moving on to the next field and Shift+Tab back to the one before, a price that must be a number and a read-only value.

Not implemented in `createInlineEdit`:

- Safari's key that ends a composition, an Enter, Escape or Tab with key code 229 and `isComposing` false, which upstream also treats as composing: Contract's `KeyboardEvent` carries no `keyCode`

## Page through results

`Pagination` is a navigation landmark named by `label` holding a list of the pages around the current one, as native buttons, between First and Previous steps before them and Next and Last steps after, each step a button named by its label (`firstLabel`, `previousLabel`, `nextLabel`, `lastLabel`) showing «, ‹, › or », and each gap an ellipsis hidden from assistive technology. The caller keeps the page: `page` is the current page, brought within 1 and `pageCount` as upstream's `clampPage` does, and the current page's button says so with `aria-current="page"`. A press on a page or a step, by a click, a tap, Enter or Space, calls `onChange(page, reason)` once with the page it goes to and why, `item-press`, `previous-press`, `next-press`, `first-press` or `last-press`, as upstream's reasons are; the caller moves there by setting `page`, or refuses the change by leaving `page` as it is. A press on the current page, on a step at its end or on any part while `disabled` calls nothing. A step at its end says it is disabled with `aria-disabled` and stays in the Tab order, and `disabled` makes every page and step say so, while the caller can still set `page`. A step whose label is `""` is left out, so `firstLabel=""` and `lastLabel=""` give Previous and Next alone.

```contract
use Pagination from "exact-ui-sdk/pagination"

component Results
  state page = 1
  action moved(next: number, reason: string)
    page = next
  view
    Pagination(id="results", label="Results pages", page=page, pageCount=10, siblings=1, boundaries=1, disabled=false, firstLabel="First page", previousLabel="Previous page", nextLabel="Next page", lastLabel="Last page", onChange=moved)
```

The pages shown are upstream's `paginationRange`, which `paginationRange(page, pageCount, siblings, boundaries)` returns as `PaginationEntry`s, a page or an ellipsis, keyed `ellipsis-start` or `ellipsis-end`, with a `page` of 0: `boundaries` pages at each end, `siblings` pages on each side of the current one and an ellipsis for each gap, so `1 … 4 5 6 … 10` on page 5 of 10. The list has the same length on every page of a count, so nothing shifts under the pointer, and a gap of a single page shows that page. Fractions and negatives are made whole and at least 0, and a value that is not a finite number falls back to 1, as upstream's are; a page count below 1 shows one page. `pageCountOf(total, pageSize)` gives the pages `total` items fill, as upstream's does, for a caller that counts items. The pages are keyed by number, so a pressed page keeps focus while the range moves around it, and a step keeps focus as it reaches its end and becomes disabled. Contract writes `aria-current=""` on the other pages and `aria-disabled="false"` on enabled parts, where upstream leaves both out, as the Button section says of booleans. The list takes the ID `<id>-list`, the pages `<id>-page-<n>` and the steps `<id>-first`, `<id>-previous`, `<id>-next` and `<id>-last`.

`UncontrolledPagination` takes Pagination's props with `defaultPage` in place of `page`: it keeps its page itself, starting on `defaultPage` as it mounts, as upstream's uncontrolled pagination does, and on each press it moves to the page and then calls `onChange(page, reason)`, which can't refuse it. `PaginationLinks` takes Pagination's props and `hrefPrefix`, and renders its pages and steps as links to `<hrefPrefix><page>`, as upstream's `getHref` does, so a page opens in a new tab with a modifier key or the middle button, which calls nothing and leaves the page as it is. Exact makes a link with a press the app's own navigation: a plain click, a tap or Enter calls `onChange` and the browser follows nothing, so the caller moves its router to the page, `nav = push(nav, …)`, or refuses by doing nothing. A step at its end, and every part while `disabled`, is a `text` with the `link` role, `aria-disabled` and no `href`, out of the Tab order, as upstream's link loses its `href`; when a focused step link becomes disabled, Chromium moves focus to the element that replaces it, and WebKit 2388 leaves focus on the page.

```contract
use PaginationLinks from "exact-ui-sdk/pagination"

component SearchPages
  props
    page: number
    onPage: action
  view
    PaginationLinks(id="search-pages", label="Search pages", page=page, pageCount=24, siblings=1, boundaries=1, disabled=false, hrefPrefix="/search?page=", firstLabel="", previousLabel="Previous page", nextLabel="Next page", lastLabel="", onChange=onPage)
```

`pagination-corpus.mjs` keeps a test of 709 cases: every page of every count from 0 to 10, every third page and the last of 16 and of 37 pages with each of the twelve mixes of 0 to 3 siblings and 0 to 2 boundaries, then 400 generated pages, counts up to 2,000, siblings, boundaries, item totals and page sizes, some fractional, negative or not finite, and a page of a million, answered by upstream's `paginationRange`, `clampPage` and `pageCountOf` from the pinned revision in Node; the pagination app's corpus page answers each with the functions of the same name. The supported input is page counts up to a million and a few pagination parts on a screen; the checks use counts of 0 to 20. Each use adds about 10 KB to the built app's bundle, `UncontrolledPagination` about 11 KB and `PaginationLinks` about 20 KB (`PaginationParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). The parts own no task, so they render anywhere, under a `for` over data included.

Not implemented in `Pagination`:

- a page count worked out from `total` and `pageSize` props, which the caller passes as `pageCountOf(total, pageSize)`
- a controller with page methods and their return values
- refusing a change to an `UncontrolledPagination`
- following a pressed link's address, which `PaginationLinks` leaves to the caller
- an address other than a prefix followed by the page number
- keeping focus on a step link that becomes disabled in WebKit 2388
- aria-current and aria-disabled left out rather than written empty and false
- the steps' and ellipses' own content
- data attributes
- custom rendering
- server rendering

## Browse items in a tree

`Tree` is a `tree` named by `label`, holding a `treeitem` for each of its `items` that shows: a top-level item, or one whose ancestors are all in `expanded`. A Contract shape cannot hold itself, so a tree's items are not nested data as upstream's are but its outline: every item in reading order, parents before their children, each with its `level` from 1, as upstream's `visibleTreeRows` lists them and its tree reorder reads them. An item is a branch when the item after it is deeper, or when its `branch` is true, for a branch whose children are not known yet; give every top-level item level 1, let each level rise by at most one from the item before it, give items distinct values, and make each value well-formed text, which `encodeURIComponent` takes, since the IDs and `visibleTreeRows` encode values with it. Each item shows an indicator when it is a branch, a checkbox with `checkable`, and its `label`, which is a link to its `href` when that is not empty. The caller owns `value`, `expanded` and `checked`, and hears their changes in `onValueChange(value)`, `onExpandedChange(expanded)` and `onCheckedChange(checked)`, so a caller that keeps the old lists refuses the change; `onAction(item)` hears an item pressed or Enter on it, after its selection and expansion.

```contract
use Tree, TreeItem from "exact-ui-sdk"

component Files
  props
    open: string[]
    chosen: string[]
    onOpen: action
    onChoose: action
    onOpenFile: action
  view
    Tree(id="files", label="Files", items=[TreeItem(value="src", label="src", level=1, branch=false, disabled=false, href=""), TreeItem(value="index.ts", label="index.ts", level=2, branch=false, disabled=false, href=""), TreeItem(value="README.md", label="README.md", level=1, branch=false, disabled=false, href="")], mode="single", value=chosen, expanded=open, checkable=false, checked=[], checkStrategy="leaf", activation="manual", expandOnPress=true, current="", disabled=false, focusableWhenDisabled=true, direction="ltr", onValueChange=onChoose, onExpandedChange=onOpen, onCheckedChange=onChoose, onAction=onOpenFile)
```

The tree is one Tab stop: the item focused last while it shows, else the first enabled item that is `current` or selected, else the first enabled item. It handles its keys itself, since Exact's host gives a tree none (`MenubarTree` in the [Exact knowledge](../knowledge/exact.md)): ArrowDown and ArrowUp move between the items that show, stopping at the ends, Home and End go to the first and last, ArrowRight expands a collapsed branch and then moves to its first child, ArrowLeft collapses an expanded branch and then moves to its parent, both swapped with `direction="rtl"`, where upstream reads the direction from the page; Alt with ArrowRight or ArrowLeft expands or collapses a branch and every branch in it, `*` expands every branch beside the focused item, and a letter moves to the next item that shows whose label starts with what was typed, as `Listbox`'s typeahead finds it, without opening a branch to look. `mode` is `"none"`, `"single"` or `"multiple"`; the value is a list either way, of at most one item with `"single"`. A press or Enter focuses an item, selects it, expands or collapses it when it is a branch and `expandOnPress` holds, and runs `onAction`; with `"multiple"` a press or Space toggles an item, Shift with a press, Space or an arrow selects the range from the anchor the last choice without Shift set, else from the item focused before, as upstream's does, and Control or Command with A selects every enabled item that shows, or clears them when all are selected; with `activation="automatic"` and one item selectable, every key that moves focus selects, while Tab into the tree focuses its stop without selecting it, as upstream's does. A press on a branch's indicator expands or collapses it, every branch in it with Alt, without selecting it. A disabled item, or every item of a `disabled` tree, has `aria-disabled` and takes focus, and its own keys and presses never select, check, expand, collapse or run it, though Alt with ArrowRight on an enabled branch around it expands the disabled branches inside, as upstream's does; with `focusableWhenDisabled` false the arrow keys and Tab pass over it. `current` marks its item with `aria-current="page"`. Space on an item never scrolls the page, since Exact's host would otherwise press the item, where upstream's leaves a Space it does not use to the browser.

With `checkable` each item has a checkbox, apart from the selection, and Space checks the focused item. `checkStrategy` decides what `checked` lists, as upstream's does: `"leaf"` the checked leaves, `"trunk"` the outermost fully checked items, `"branch"` every fully checked item, and `"independent"` each item on its own. Checking a branch checks everything in it but the disabled items and what lies under them, and pressing a fully checked branch unchecks what it can. A branch whose items are only partly checked shows `–` in its checkbox, but Exact's `aria-checked` takes only true or false, so its item says it is unchecked; see `AriaChecked` in the [Exact knowledge](../knowledge/exact.md).

The helpers take the same outline: `visibleTreeRows(items, expanded)` lists the rows that show with each one's parent, level and place, as upstream's does over nested data; `treeCheckedStates(items, checked, strategy)` gives each item's checkbox, 0 unchecked, 1 checked and 2 partly checked, as upstream's answers for each key; `toggleTreeChecked(items, checked, item, strategy, refused)` is the checked value after an item's checkbox is pressed, with the `refused` items, such as disabled ones, kept as they are, as upstream's `checkable` option refuses them; `subtreeEnd(items, index)` is the index past the last item under the one at `index`, as upstream's is for its reorder rows; `treeBranches(items)` lists every branch, for a caller's "Expand all" as upstream's controller's `expandAll` opens them; and `treeAncestors(items, item)` lists an item's ancestors, outermost first, for a caller that reveals an item by adding them to `expanded` and focusing `<id>-item-<item>`, as upstream's controller's `reveal` does.

Items render flat, in reading order, each indented by its level, with `aria-level`: no `group` wraps a branch's children, and since Contract carries no `aria-posinset` and `aria-setsize` and Chrome works out no place for flat tree items, an item does not say its place among its siblings, where upstream's do. Each item's ID is `<id>-item-<item>`, its label's `<id>-label-<item>`, its indicator's `<id>-indicator-<item>` and its checkbox's `<id>-check-<item>`, each value percent-encoded by `encodeURIComponent`, so distinct values give distinct IDs. When the caller collapses a branch around the focused item, the item leaves the page and focus with it, where upstream's moves focus to the collapsed branch: a component hears no event when a prop changes (`FocusCommand` in the [Exact knowledge](../knowledge/exact.md)), so a caller that collapses from outside also calls `focus(id)` with the branch's item ID. Hold the items in state, or in data the caller already has, rather than computing them where the tree is used: a prop bound to an expression is worked out again at each read (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)). The tree keeps no task, so it renders under a `for` over data.

Exact limits one evaluation to 65,536 list steps, and the tree works its outline out in about linear list steps, as `MenubarTree` in the [Exact knowledge](../knowledge/exact.md) describes, in a chain of stages each evaluated on its own: the outline, its branch ends, the items that show and the Tab stop's candidates, the selection, the checked items' marks, their checkboxes' states, and the rows; a checkbox press reuses the marks stage, so its own action takes about linear list steps. Its actions read those stages through their handlers and compare them with the props, working a stage out again inside the action when it is older, as it is when a parent's key capture changes the value and starts a view transition. Items may be up to 1,500 levels deep: a chain of 1,500 levels with its third collapsed rendered and expanded, and one of 2,000 stopped the page. Measured in the driver's Chromium with items four levels deep, a tree of 3,000 items with every branch expanded and multiple selection rendered in about 0.9 s and took End, Control+A over all 3,000, Home and Enter; one of 3,500 stopped the page. With checkboxes, 3,000 items four levels deep rendered in about 1.4 s and took Space on the root, checking everything under it and unchecking it again, by every check strategy, and 3,500 stopped the page. `visibleTreeRows` answers in one evaluation, wherever it is called, in about six list steps an item, one more for each doubling of the depth and two for each expanded value: it finds each item's parent by searching a text of the outline's levels written backwards, and whether a branch is expanded by searching one text of the expanded values, since a search within text takes no list steps (`ListHelpers` in the [Exact knowledge](../knowledge/exact.md)), and then doubles along the parents. Measured in the driver's Chromium, it answered for 6,000 items four levels deep with every branch expanded, 5,000 ten levels deep and a chain of 2,500 levels, and gave nothing in a text binding for 7,000 items four levels deep, 6,000 ten levels deep and a chain of 4,000; it supports outlines of up to 5,000 items ten levels deep, and chains of up to 2,500 levels. The supported input is the Tree's outline, with whole levels from 1: for an outline whose levels rise by more than one, or that repeats a value, which the Tree does not support, its parents can differ from the Tree's, as for levels 1, 2, 1, 3, whose last item's parent it gives as the second item, and so can those of `treeDataNodes` and `visibleWaterfallRows`, which call it. Native hosts remain unverified.

Not implemented in `Tree`:

- nested item data, which a Contract shape cannot hold, where the caller passes the outline
- items composed as nested parts rather than given as data
- items from file paths (`treeFromPaths`)
- groups around a branch's children, kept mounted or findable while collapsed
- each item's place among its siblings (aria-posinset and aria-setsize)
- a partly checked branch exposed as mixed to assistive technology
- telling assistive technology a tree takes several choices (aria-multiselectable)
- expanding the current page's ancestors on its own, where the caller expands them with `treeAncestors`
- children loaded when a branch first expands, with a loading and a failed state
- announcements of expanding, collapsing and loading
- a pending state while an action runs
- Enter on a link item following its link, and a press on its link selecting the item
- virtualized rendering, with a highlight callback for rows not rendered
- reordering and nesting items by dragging or with the keyboard, which an outline beside the tree does with tree-reorder.contract, as [Reorder a tree](#reorder-a-tree) shows
- a controller
- cancelable changes with reasons
- the text direction read from the page, where the caller passes it
- disabling by a field set
- a development warning when checkboxes and a selection are both on
- trees of more than 3,000 items, or more than 1,500 levels deep
- moving focus to a branch the caller collapses around the focused item
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Work with a tree's shape

[tree-collection.contract](tree-collection.contract) is upstream's `createTreeCollection` as a value. `createTreeCollection(nodes)` takes `TreeNode`s, each a `key`, its `parent` (`none` at the top) and `branch`, true for an empty folder or children loaded later, and answers a `TreeCollection`. The first node of each key counts, children may come before their parent, and a node whose parent the collection doesn't hold sits at the top. `treeCollectionParent`, `treeCollectionChildren` (`none` for the top level), `treeCollectionLevel` and `treeCollectionPosition`, both counted from one as `aria-level`, `aria-posinset` and `aria-setsize` count, `treeCollectionAncestors` from the outermost in, `treeCollectionDescendants`, `treeCollectionIsBranch`, `treeCollectionHas`, `treeCollectionSize` and `treeCollectionKeys`, every key in tree order, read it, and `treeCollectionVisible(collection, expanded)` lists the keys whose ancestors are all expanded. An unknown key answers no parent, no children, level 1 and place 0 of 0. The collection's `outline` is the same tree as [Tree](#browse-items-in-a-tree) takes it, every node in tree order with its level, so it renders a `Tree` and goes to `treeCheckedStates` and `toggleTreeChecked` as it is.

```contract
use Tree from "exact-ui-sdk/tree"
use TreeNode, createTreeCollection, treeCollectionLevel, treeCollectionVisible from "exact-ui-sdk/tree-collection"

fn node(key: string, parent: string, branch: bool): TreeNode = TreeNode(key=key, parent=(parent == "" ? none : some(parent)), branch=branch)

component Guide
  state expanded: string[] = []
  state value: string[] = []
  action opened(next: string[])
    expanded = next
  action chose(next: string[])
    value = next
  action acted(key: string)
    expanded = expanded
  view
    column
      for guide in [createTreeCollection([node("basics", "", false), node("setup", "basics", false), node("hello", "basics", false), node("extras", "", true)])] key=0
        column gap=8
          Tree(id="guide", label="Guide", items=guide.outline, mode="single", value=value, expanded=expanded, checkable=false, checked=[], checkStrategy="leaf", activation="manual", expandOnPress=true, current="", disabled=false, focusableWhenDisabled=true, direction="ltr", onValueChange=chose, onExpandedChange=opened, onCheckedChange=chose, onAction=acted)
          text `${treeCollectionVisible(guide, expanded).length} showing, hello at level ${treeCollectionLevel(guide, "hello")}`
```

A Contract shape cannot hold itself (`type-shape-recursive`), so nested item data, which upstream's `treeDataNodes` turns into nodes, has no Contract form: the SDK's trees are outlines. `treeDataNodes(items)` turns an outline of `TreeItem`s, as [Tree](#browse-items-in-a-tree) takes it, into the nodes of the same tree, each with its parent and with a branch for an item that has children or is marked as one, and `treeFromPaths(paths)` builds the outline of a list of file paths: folders before files at each level, each in the order it first appears, the full path as its value and the last segment as its label, a path ending in `/` an empty folder and a path listed twice one item.

The collection is worked out by sorting rather than by walking, since Contract has no loops: a sort finds each key's first node, a sort of keys and parents together finds each parent, a sort by parent numbers the siblings, and doubling rounds along the parents give each node its level, its place in tree order and its ancestors, one round for each doubling of the tree's depth; `treeCollectionVisible` doubles along the parents the same way. That takes about 55 list steps a node in one evaluation ([ListHelpers](../knowledge/exact.md)), so one `createTreeCollection` holds 1,000 nodes and not 1,200; built in two stages, `treeCollectionLinks(nodes)` in one `for` and `treeCollectionLinked(links)` in the next, each its own evaluation, it holds 2,000 and not 2,400, and the tree-collection app checks both, with a tree five levels deep whose visible keys it lists with 3 and 300 branches open. `treeFromPaths` takes about 25 list steps a segment: 800 paths of three segments and not 900. The supported input is nodes whose parents form no cycle, with keys of any text, since the collection keeps each node's ancestors as their places rather than their keys, as the tree-collection app checks with keys that hold U+001F and a comma, and paths whose segments aren't empty and of which none is both a file and a folder; the collection, `treeDataNodes` and `treeFromPaths` answer as upstream's do over recorded corpora of generated nodes, with repeated keys, parents listed after their children and parents the collection doesn't hold, nested data and lists of paths.

Not implemented in `createTreeCollection`:

- the same list returned for the same expanded list, which upstream keeps
- parents that form a cycle

Not implemented in `treeDataNodes`:

- nested item data, which a Contract shape cannot hold, where it takes the outline

Not implemented in `treeFromPaths`:

- nested item data, which a Contract shape cannot hold, where it answers the outline
- a path that is both a file and a folder

## Show spans on a time axis

`Waterfall` shows a trace or a page's requests as rows of spans on one time axis, as upstream's `Waterfall` does: a WAI-ARIA `treegrid` named by its `label`, holding a `row` for each span that shows, with a `rowheader` naming the span, a `gridcell` for each of the caller's cells and a `gridcell` holding the span's bar. Upstream's Waterfall is this trace waterfall, not a masonry layout. A Contract shape cannot hold itself, so the spans are not nested data as upstream's are but their outline, as `Tree`'s items are: every `WaterfallItem` in reading order, parents before their children, each with its `level` from 1. A span is a branch when the span after it is deeper, or when its `branch` is true, as upstream's is when it has `children`, even none. Give every top-level span level 1, let each level rise by at most one from the span before it, and give spans distinct values.

```contract
use Waterfall, WaterfallAxis, WaterfallHeaderRow, WaterfallItem, WaterfallMark, waterfallFormat, waterfallRange from "exact-ui-sdk/waterfall"

component Requests
  state spans = [WaterfallItem(value="document", label="GET /", start=0, duration=1000, level=1, branch=false, cells=["200"], barLabel=""), WaterfallItem(value="styles", label="GET /app.css", start=120, duration=340, level=2, branch=false, cells=["200"], barLabel=""), WaterfallItem(value="font", label="GET /font.woff2", start=1000, duration=1000, level=1, branch=false, cells=["200"], barLabel="")]
  state chosen = ""
  state open: string[] = []
  action chose(next: string)
    chosen = next
  action opened(next: string[])
    open = next
  action highlighted(span: string, index: number)
    chosen = chosen
  view
    Waterfall(id="requests", label="Requests", items=spans, range=[], value=chosen, expanded=open, format=waterfallFormat(), template="9rem 3rem 1fr", pageSize=0, direction="ltr", onValueChange=chose, onExpandedChange=opened, onHighlight=highlighted)
      WaterfallHeaderRow(template="9rem 3rem 1fr", columns=["Name", "Status"], timeline="Timeline")
        WaterfallAxis(range=waterfallRange(spans), maxTicks=6, format=waterfallFormat(), direction="ltr")
        WaterfallMark(time=820, range=waterfallRange(spans), label="DOMContentLoaded", direction="ltr")
```

Each span has its `value`, its `label`, which the row header shows and typeahead reads, its `start` and `duration` in milliseconds on one clock, its `cells`, the texts of the columns between the row header and the bar, and its `barLabel`, the bar's accessible name, which upstream's `getBarLabel` gives: an empty `barLabel` names the bar `Starts at 120 ms, lasts 340 ms`, in English as upstream's default does, and a caller's own text, such as `waterfallTimeText(span.start, format)` in a sentence of its language, replaces it. `waterfallItem(value, label, start, duration, level)` makes a span with no cells and the default bar label. `range` is the stretch of time the axis shows, `[start, end]` in milliseconds, or `[]` for the earliest start to the latest end, `waterfallRange(items)`; a bar outside it shrinks to its edge. Every row sets `--waterfall-level`, `--waterfall-start` and `--waterfall-size`, the span's level and where its bar begins and how much of the axis it covers as percentages, as upstream's do, and draws the bar there itself, from the right with `direction="rtl"`. `template` is the rows' `grid-template-columns`, one track for the row header, one for each cell and one for the bar.

`format` is a `WaterfallFormat`: `waterfallFormat()` reads times in milliseconds, seconds or minutes, whichever upstream's would pick, as `340 ms`, `1.25 sec` and `1.5 min`, with the decimals upstream's would show; a format of `unit` `"millisecond"`, `"second"` or `"minute"`, `minDigits` and `maxDigits` reads every time in that unit with at least and at most that many decimals (`maxDigits` -1 for three), as upstream's `format` with Intl's millisecond unit does, and stands in for a format function that divides into seconds or minutes. `ms`, `s` and `min` are the words written after the number, with their spacing: `" ms"`, `" sec"` and `" min"` by default, as Intl's English short units, `"ms"` for its narrow one. Numbers format in the app's locale, as Exact's `formatNumber` does (`Formatting by locale` in Exact's grammar), so a German app reads `1,5 sec` unless its caller passes German words such as `" Sek."`.

The caller owns `value`, the selected span or `""` for none, and `expanded`, the spans whose children show, and hears their changes in `onValueChange(value)` and `onExpandedChange(expanded)`, so a caller that keeps the old value refuses the change. A key or a press reports a change only when it changes something, as upstream's does: the expanded spans it reports are the caller's list with the span added or removed, where upstream's also drops a value the caller's own list repeats. The keyboard follows the treegrid pattern as upstream's does. ArrowDown and ArrowUp move to the next and previous row that shows, keeping the column when a cell has focus, Home and End to the first and last row, or, in a cell, to the row's first and last cell, and with Control or Command to the first and last row in the same column, and Page Down and Page Up `pageSize` rows, 10 when it is 0, all stopping at the ends; upstream's measures that page from the scroller around the rows, which Exact gives a component no way to find, so the caller passes it as a prop. ArrowRight expands a collapsed span and otherwise moves into the row's cells, one at a time, stopping at the bar. ArrowLeft moves back through them to the row, then collapses an expanded span, then moves to its parent. With `direction="rtl"` the two are swapped. Enter, and Space unless a search is being typed, select the focused row. Space while a search is being typed goes on with the search, as upstream's does, but upstream leaves its default to the browser where Exact's host prevents it on a row that takes a press and presses the row, a press the waterfall ignores. A printable key moves to the next row that shows whose label starts with what was typed, as `Listbox`'s typeahead finds it. Alt with any of them does nothing, and Control or Command with an arrow does nothing, as upstream's leave them to the page, while Shift with an arrow moves as the arrow does. A press on a row selects it and focuses the row, or the cell pressed. A press on a branch's indicator, the triangle in its row header, expands or collapses it without selecting it and focuses its row. The order of the calls is upstream's: a key that moves calls `onHighlight(value, index)` with the row it moves to and its place among the rows that show, then moves focus, then the change, `onExpandedChange` before `onValueChange`; a move into or along a row's cells calls no `onHighlight`. A press focuses first and then calls `onValueChange`; an indicator focuses its row and then calls `onExpandedChange`.

The waterfall is one Tab stop: the row or the cell focused last while it shows, else the selected row, else the first. When the caller collapses the span around the row with the stop, the stop goes to the outermost collapsed span around it, and focus with it when focus was in that row, as upstream's does: a component hears no change of its props, so a 1 px box the waterfall shows while the stop's row is hidden tells it, from its `intersect=` handler, once the browser first reports the box (`WaterfallParts` in the [Exact knowledge](../knowledge/exact.md)). Before anything has had focus the stop is the selected row, else the first, and the waterfall records it the same way, so a caller's collapse around the selected row then also moves the stop to the collapsed span, as upstream's remembered stop does. A row removed with focus and a row that focus left for nothing, as a script's `blur()` or a press on the page where nothing takes focus leaves it, both give the waterfall a `focusout` with no other element, so it takes the second for the first when the collapse comes within 100 ms of it and moves focus to the collapsed span then; a collapse later than that leaves focus where it is, and so does every later collapse until focus comes back into the waterfall. The 100 ms run from focus leaving to the browser's first report of the loss box, not to the removal itself, so a report delayed past them, by a long task or a throttled observer, leaves focus on the page's body after a removal too in Chromium (200 ms delays in the round-2 review's probes); WebKit fires no `focusout` for a removed row and moves focus however late the report comes. A caller expands every span with `waterfallBranches(items)`, collapses them all with `[]`, and reveals a span by adding `waterfallAncestors(items, value)` to `expanded` and focusing `waterfallRowId(id, value)` in the same action, where upstream's controller's `expandAll`, `collapseAll` and `reveal` do. `visibleWaterfallRows(items, expanded)` lists the rows that show, each with its parent, level and place, as upstream's does over nested data.

The parts' IDs are `<id>-row-<value>` for a row, `<id>-cell-<value>-<n>` for its cells, the row header first at 1, the caller's cells after it and the bar last, and `<id>-indicator-<value>` for a branch's indicator, each value percent-encoded by `encodeURIComponent`, so distinct values give distinct IDs, where upstream's encodes them with its own `idPart`; `waterfallRowId` and `waterfallCellId` write them. The names the waterfall binds inside its actions, which Exact expands into its caller's (`ResizableParts` in the [Exact knowledge](../knowledge/exact.md)), all begin with `wfall`, so a caller's actions may take any name that does not. Rows inside a collapsed span leave the page rather than staying with `hidden`, and every row says whether it is selected, `aria-selected` false where upstream leaves the attribute out. Contract carries no `aria-posinset`, `aria-setsize`, `aria-rowcount` or `aria-rowindex` ([Requests for the Exact team](exact-requests.md)), so a row does not say its place among its siblings.

`WaterfallHeaderRow(template, columns, timeline)`, placed in the waterfall's slot, is the row of column headers: one for each of `columns`, and a last one named `timeline` that holds its own slot, where `WaterfallAxis(range, maxTicks, format, direction)` shows ticks at round times, at most `maxTicks` of them, hidden from screen readers, each setting `--waterfall-tick`, and `WaterfallMark(time, range, label, direction)` shows a moment such as DOMContentLoaded, setting `--waterfall-mark`; a caller that renders ticks of its own lists them with `waterfallTicks(range, maxTicks, format)`, as upstream's `WaterfallAxis` takes a function of its ticks. They are components of their own, so a waterfall without them carries none of their code, which `test/waterfall-alone` checks in its bundle. Their range is the waterfall's: pass the same `range`, or `waterfallRange(items)` for `[]`. Up to 64 ticks are placed as upstream's running sum of steps places them; past 64 their times are worked out by multiplication, which can differ from upstream's in the last bits.

Supported input: an outline as above of up to 6,000 spans, every one showing, and about 300 for keys that stay responsive; times and durations of finite milliseconds, a duration below 0 counting as 0, as upstream's does; a range whose end is after its start, or `[]`. Exact limits one evaluation to 65,536 list steps (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)), and the waterfall works the outline out in about linear list steps, in a chain of stages each evaluated on its own, as `Tree` does, reusing its outline functions. Measured in the driver's Chromium, a trace of 2,000 requests of three spans each, all 6,000 showing, rendered in about 4.4 s and took End, Home, ArrowDown, Enter and ArrowRight; one of 9,000 spans stopped the page. Every key renders each row's Tab stop again, where upstream's changes only the two rows it moves between, so a key took about 118 ms at 30 spans showing, 208 ms at 300, 529 ms at 1,500 and 1.9 s at 6,000, settling included: the waterfall stays responsive to about 300 spans showing, and takes keys to 6,000. A key that arrives while a view transition elsewhere in the page still holds back the commit before it would read the rows from before that commit (`EvaluationBudget`), so the waterfall ignores it rather than work the outline out again inside the key's action, which would add about 47% to each use's code. The waterfall keeps no task, so it renders under a `for` over data. Costs are in `WaterfallParts` in the [Exact knowledge](../knowledge/exact.md). Native hosts remain unverified.

Not implemented in `Waterfall`:

- nested span data, which a Contract shape cannot hold, where the caller passes the outline
- a format function, or Intl options other than a millisecond unit and its digits; a WaterfallFormat record of a unit, its digits and its words stands in
- unit names in the locale's own words, which the caller passes, English by default
- a locale of its own or the page's language; times format in the app's locale
- a bar label function; each span's barLabel holds the caller's text
- each row's place among its siblings (aria-posinset and aria-setsize)
- rendering only the rows in view, with the rows' count and each row's index in the whole trace (aria-rowcount and aria-rowindex), for traces of more than 6,000 spans
- aria-selected left out of rows that are not selected, where every row says whether it is selected
- rows inside a collapsed span kept in the page with hidden, where they leave it
- arrow keys and selection that do no work growing with the span count; each key renders every row's Tab stop again
- a controller; the caller changes its own value and expanded spans, with waterfallBranches and waterfallAncestors
- the text direction read from the page, where the caller passes it
- custom rendering
- server rendering
- defaultValue and defaultExpanded, where the caller holds both
- Page Up and Page Down moving by what the scroller around the rows shows; the caller passes `pageSize`, 10 rows by default
- upstream's IDs, which encode a value with its `idPart`, where these use `encodeURIComponent`
- Space's default left to the browser while a search is being typed, which Exact's host prevents on a pressable row
- a value the caller's own expanded list repeats, dropped from the list a change reports
- telling a blur to nothing from the removal of the focused row: a collapse within 100 ms of focus leaving a row for nothing moves focus as if the row had been removed, and a removal whose loss box the browser reports more than 100 ms later leaves focus on the page's body in Chromium
- cancelable changes with reasons
- a key that arrives while a view transition still holds back the commit before it, which is ignored rather than worked out again
- data attributes

## Search a list and choose

`Combobox` is a text input that narrows a list of options as someone types, for choosing one option or, with `multiple`, several, as upstream's `Combobox` is. The input has the `combobox` role and is named by its visible `Label`; it says whether its list is expanded, controls the list, a `listbox` named by the same label, and, while the list is open, names the highlighted option with `aria-activedescendant`, so focus stays in the input while the arrow keys move the highlight. Each `ComboboxOption` is an `option` named by its `label` that says whether it is selected, and a disabled option, or any option a full `maxSelected` blocks, has `aria-disabled`; `indicator`, such as `"✓"`, shows beside each selected option, hidden from the accessibility tree. Options that share a `group` sit in a `group` named by its `ListboxGroup` label, as in `Listbox`, and a group with no match hides while filtering. While nothing matches, `empty` shows in a `status` region in the list.

```contract
use Combobox, ComboboxOption from "exact-ui-sdk"

component ShipTo
  props
    country: string[]
    onCountry: action
  state search = ""
  state listOpen = false
  action chose(next: string[])
    onCountry(next)
  action typed(text: string)
    search = text
  action opened(open: bool)
    listOpen = open
  view
    Combobox(id="ship-to", label="Country", placeholder="", value=country, options=[ComboboxOption(value="fr", label="France", keywords=[], disabled=false, group=""), ComboboxOption(value="de", label="Germany", keywords=["deutschland"], disabled=false, group=""), ComboboxOption(value="dk", label="Denmark", keywords=[], disabled=true, group="")], groups=[], multiple=false, filter="contains", autoHighlight="none", loop=true, keepQuery=false, maxSelected=0, disabled=false, readOnly=false, direction="ltr", empty="No countries found", triggerLabel="Show countries", clearLabel="Clear", indicator="✓", side="bottom", align="start", maxHeight="240px", onChange=chose, onQueryChange=typed, onOpenChange=opened)
```

The caller owns `value`, the values of the chosen options, at most one without `multiple`, and receives each new value in `onChange`; a caller that keeps the old value refuses the change. Without `multiple`, the input shows the chosen option's label until someone types: the text then filters the list, Enter or a press on an option chooses it, puts its label in the input and closes the list, and closing the list any other way puts the chosen option's label back. Deleting all the text empties the value at once, and Escape while the list is still open brings it back; a refused choice closes the list and leaves the label of the value the caller kept. With `multiple`, choosing toggles an option, keeps the list open and empties the text unless `keepQuery` is set, whatever the caller then does with the value, as upstream's does for a caller that holds its value itself; each value shows as a chip, a `group` named by its label with a Remove button, inside a `toolbar` named by the label; Backspace in the empty input removes the last chip, ArrowLeft from the empty input, or ArrowRight with `direction="rtl"`, moves focus to the last chip, where upstream's also does from the start of text that is not empty, since a key's action cannot read the caret, the arrows move between chips and back to the input, Backspace or Delete on a chip removes it and focuses its neighbour, and Escape returns to the input. So a caller that refuses a multiple choice sees no new chip, the list still open and the text emptied, where upstream's canceled choice keeps the text, and one that accepts it but stores the values in another order, such as the options', or changes the value later, keeps the text empty too. `maxSelected`, when above 0, blocks the unchosen options once that many are chosen: they stay reachable by the keys and cannot be chosen. A label the caller's options no longer hold, such as after a search replaced them, is the one remembered when it was chosen, else the value itself.

Typing opens the list. `filter` is `"contains"`, upstream's default, which keeps options whose label or one of whose `keywords` holds the trimmed text, `"startsWith"`, which keeps those that start with it, or `"none"`, for options a caller already filtered, such as a server's results it fetched in `onQueryChange`; an empty text keeps every option. ArrowDown and ArrowUp open a closed list on its first or last enabled option and move the highlight in an open one, passing over disabled options and wrapping unless `loop` is false; PageDown and PageUp move ten options and stop at the ends, Command with an arrow moves to the first or last option, Alt with ArrowDown opens the list without moving the highlight and Alt with ArrowUp closes it. Home and End are left to the input's caret. Enter chooses the highlighted option, or the option whose label is the text, ignoring case and surrounding spaces. Escape, Tab, a press outside and focus moving anywhere outside the combobox, by a script too, close the list, and so does the window losing focus, which gives the input a `focusout` with no related target, so the list closes and the text goes back as for any close, as upstream's does; the checks drive that path with a press on empty space and a script's `focus()`, not with the window itself. A press outside on a control that keeps focus where it was, such as a button with `retainFocus`, leaves the list open, where upstream's closes it and puts the text back: a manual popover hears no press outside it, and an auto one closes on a press on the input itself. A press on the label keeps an open list open. Escape while an input method composes text is left to it, unprevented, and the list stays open, as upstream's does; Enter and the arrows act as they otherwise do, as upstream's do. The pointer moving over an enabled option highlights it; a touch does not. `autoHighlight` is upstream's: `"typing"` (upstream's `true`) highlights the first enabled match from the first keystroke, so Enter chooses it, `"always"` also highlights the chosen option or the first one as the list opens, `"selected"` highlights only the chosen option as the list opens, and `"none"` highlights nothing of its own; a highlight it placed follows the options as they change, as when results arrive, while one the keys or the pointer moved stays while its option is there. Options the caller changes while the list is open show at once in their new order, the keys follow it, and the highlight and the value stay on their options; when the highlighted option leaves, nothing is highlighted and `aria-activedescendant` is empty. The keys scroll the list to keep the highlighted option in view (`scrollIntoView` with `block="nearest"`).

`triggerLabel` adds a button with that name, out of the Tab order, that opens and closes the list and keeps focus in the input, where ArrowDown and ArrowUp open the list on its first or last option, as upstream's does; `clearLabel` adds a Clear button, shown while there is a value or text, that empties both and keeps focus in the input. A press on the label focuses the input and leaves the list closed, and a press on the input opens it. `disabled` disables the input and its buttons, and `readOnly` makes the input read-only: neither opens the list or changes the value. `onQueryChange` hears each text the combobox puts in the input, in the order upstream's reports it beside the other callbacks, which a check traces: the typed text, before the empty value that deleting all the text asks for and before the opening; a chosen option's label after the value and before the closing; the empty text after a multiple choice and after Clear, each after the value; and the text closing puts back, after the closing and the value Escape brings back. It hears each as the combobox asks for its change, so a caller that refuses a single choice or Clear hears the chosen label or the empty text while the input shows the label of the value it kept; a label the input shows because the caller itself changed the value is not reported, where upstream's reports it. A caller that filters on a server passes `filter="none"` and serves the options for the text `onQueryChange` hands it. `onOpenChange` hears `true` as the combobox opens the list and `false` as it closes it. All three run inside the action that heard the person, so a handler that writes state another handler of the same action wrote reads it from before that action, as Exact's `analyze-read-after-assign` warning says (ActionWrites in the [Exact knowledge](../knowledge/exact.md)): a caller that keeps the value and the text in one record, written by both handlers, loses one of them, so keep the selection and the query in separate state. A caller that removes the highlighted option and puts it back between two of the combobox's events, with no event of the combobox's in between, finds it highlighted again, since the combobox learns of its options only as it renders or hears an event and a render does not change its memory, where upstream's forgets the highlight once the option leaves.

The list is a `popover="manual"` in the top layer, below the field with `side="bottom"` or above it with `"top"`, lined up with its `align` edge and kept 4 px from it, flipping as `Popover`'s placement does through the same position-area functions, which Exact places by physical areas only (`lower-css-position-area`), so `start` is the left edge in either direction. It shows while open and holds its options only then. The parts take IDs that start with `id` and a hyphen: `<id>-label`, `<id>-field`, `<id>-chips`, `<id>-trigger`, `<id>-clear`, `<id>-content`, `<id>-list`, `<id>-empty`, each option `<id>-option-<value>`, each chip `<id>-chip-<value>` and its button `<id>-remove-<value>`, with the value percent-encoded as `Listbox` encodes it, and each group as `Listbox`'s are. Focus moving to an element whose ID starts with `<id>-` counts as staying in the combobox, so give no other element such an ID. Combobox keeps no task, so it renders under a `for` over data, as the kitchen-sink page's 25 comboboxes do.

The supported input is option labels, keywords and typed text whose letters lowercase to what upstream's folding gives: the text compares in lowercase, which is upstream's folding for ASCII text, without its folding of accents and of the letters the user's language treats alike, so `FRÁ` finds no France here. Give options distinct, non-empty values. Each render works out its memory, the options that match, the chips, which options are chosen, the rows and groups, and the input's text in stages, each an evaluation of its own within the 65,536 list steps one evaluation may take, and each key or press works out the options that match again in its own evaluation, a few list steps an option, a chip's label being found by one sort of the options with the value once more than four are chosen. Measured in the driver's Chromium over each `autoHighlight` mode, a press on the trigger, ArrowDown, a typed filter, ArrowDown and Enter, with options in the caller's state, plain or with two keywords an option and a group for every twenty: every operation worked on single comboboxes of up to 10,000 plain options and of 6,000, the largest measured, with keywords and groups, with no value or one; and on multiple ones of up to 4,000 options, plain or with keywords and groups, with none, 1, 30, 100 or half of them chosen. Past those an evaluation runs out: a single combobox of 13,000 plain options refused a typed letter; multiple ones of 7,000 plain options with 30 or 100 chosen refused the trigger's opening with `autoHighlight="always"`, one of 10,000 with 30 chosen stopped the page as it opened (`Poisoned` in the driver's journal), as half of 7,000 chosen did, and with keywords and groups, 30 or 100 chosen of 6,000 refused a key; a refused action changes nothing and shows nothing on the page (`refused action: Trap(` in the journal). Opening a list of 2,000 plain options and running that sequence took about 1.5 s, and of 10,000 4 to 5 s, with the driver's settling, since the list renders every option that matches; keep lists to a few thousand options and filter larger collections on a server with `filter="none"`.

Contract does not carry `aria-autocomplete` or `aria-multiselectable` (`lower-unknown-attr`), so the input cannot say its list autocompletes and a multiple list cannot say it holds several, and it writes `aria-activedescendant` empty while nothing is highlighted, where upstream removes it. Exact's host gives no listbox keys of its own (ListboxKeys in the [Exact knowledge](../knowledge/exact.md)). Contract has no form element, so `name`, `required`, reset and restore do not apply. A component hears no event when its props change, so the highlight settles on a caller's new options when the combobox next renders. A `PointerEvent` carries no target, so a press on the empty space around the chips does not focus the input, where upstream's does. Native hosts remain unverified.

The combobox's logic is folded through the same events upstream's `combobox` primitive answers in Node, over a recorded corpus; the [Check compatibility](#check-compatibility) section describes it.

Not implemented in `Combobox`:

- change reasons and canceling them
- a controller
- a controlled open state
- a controlled query
- open from the start
- refusing dismissal
- aria-autocomplete, which Contract does not carry
- a multiple combobox that says so with aria-multiselectable
- aria-activedescendant written empty rather than removed
- matching that folds accents as the user's language does
- a filter function as a prop; the caller scores and sorts the options itself and passes them with `filter="none"`
- text typed that matches no option kept as the value
- keeping the text after a refused multiple choice
- labels the caller's own value changes put in the input reported to onQueryChange
- a create option
- select-all options
- chips that collapse into an overflow count, and a summary of the chosen labels
- a press on the empty space around the chips focusing the input
- ArrowLeft reaching the last chip from the start of text that is not empty
- item icons and a value icon
- marks on the text that matched
- options rendered as links
- object values, and labels for values whose options have not arrived
- options shown while the text is empty
- asynchronous results, a loading status and loading more at the end
- result counts announced once typing pauses, and removed chips announced
- a virtualized list
- lists of more than 10,000 options, 6,000 with keywords and groups, or 4,000 in a multiple combobox
- a highlight from code
- placement beside the input, on its left or right
- alignment that follows the writing direction
- the side it landed on, reported to the page
- align offsets and collision padding options
- an arrow
- a modal list, or one whose outside press only dismisses it
- closing on a press outside on a control that keeps focus in the input
- keyboard modality reported on the content
- Ctrl+N and Ctrl+P on Apple platforms
- real focus moved into the list for a touch screen reader
- an input named by an aria-label or other elements instead of its label
- a label wrapping the input
- a group without a label
- required marking
- disabling by a field set
- sheet presentation
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- an input inside the popup, opened by a button that shows the chosen label

## Suggest text as someone types

`Autocomplete` is a text field with suggestions, as upstream's `Autocomplete` is: the text is the value, and a suggestion only fills it in, so any text is valid. The field has the `combobox` role and is named by its visible `Label`, and its suggestions are a `listbox` named by the same label, in the same top-layer list as `Combobox`'s, with the same keys, pointer, groups, empty message, trigger, Clear button, placement, IDs and supported input; the highlighted suggestion is the selected one, as the APG's list autocomplete marks it.

```contract
use Autocomplete, ComboboxOption from "exact-ui-sdk"

component FruitSearch
  props
    text: string
    onText: action
    onSearch: action
  state listOpen = false
  action edited(next: string)
    onText(next)
  action searched(next: string)
    onSearch(next)
  action opened(open: bool)
    listOpen = open
  view
    Autocomplete(id="fruit", label="Fruit", placeholder="", value=text, options=[ComboboxOption(value="apple", label="Apple", keywords=[], disabled=false, group=""), ComboboxOption(value="mango", label="Mango", keywords=[], disabled=false, group="")], groups=[], filter="contains", autoHighlight=false, inlineComplete=true, openOnFocus=false, submitOnSelect=false, loop=true, disabled=false, readOnly=false, empty="No fruits found", triggerLabel="Show fruits", clearLabel="Clear", side="bottom", align="start", maxHeight="240px", onChange=edited, onSubmit=searched, onOpenChange=opened)
```

The caller owns `value`, the text, and receives each change in `onChange`; a value it sets from outside also becomes what filters. Typing filters and opens the suggestions; Enter or a press on a suggestion fills in its label and closes them, and Enter with nothing highlighted closes them and calls `onSubmit` with the text, as upstream's does before a form submits; `submitOnSelect` also calls it when a suggestion is chosen. Escape closes the suggestions and keeps the text; while an input method composes text it is left to it, as `Combobox`'s is. When the caller removes the highlighted suggestion, nothing is highlighted, so Enter then closes the suggestions and submits the text. `autoHighlight` highlights the first match while there is text. `inlineComplete` fills in the rest of the first suggestion that starts with what was typed at the end of the text, keeping the typed letters' case, with the added text selected, and highlights it; Backspace takes it out without completing again, ArrowRight or End accepts it, Escape takes it back out, and the arrow keys fill in the suggestion they highlight, with what was not typed selected. A completion whose text the caller already holds, as when the next typed letter matches it, is written into the field with `setRangeText`, since a value unchanged leaves the typed text in place (FieldPopup in the [Exact knowledge](../knowledge/exact.md)). `openOnFocus` opens the suggestions that match the field's text as it takes focus, every suggestion while it is empty, as upstream's does, and a press on the field opens them again after Escape. A caller that changes the text it is handed, such as uppercasing it, hears one change for a completion and shows its own text, as upstream's does; one that refuses keeps the typed letters in the field, without the completion. Clear shows while there is text.

Measured as for `Combobox`, with plain suggestions: keys, typing and choices worked on up to 10,000 suggestions and up to 5,000 with `inlineComplete`, and past that an evaluation runs out of list steps and Exact refuses the key, the typed letter or the choice, with nothing on the page (`refused action: Trap(` in the driver's journal), as at 11,000 and, completing inline, 6,000; a list of 20,000 still rendered every suggestion. Keywords and groups lower these limits, as they do `Combobox`'s, and were not measured here. Contract carries no `aria-autocomplete`, so the field cannot say it completes inline. A caller that refuses a typed change leaves the typed text in the field until its value changes, as Exact keeps a field's typed text, and the suggestions open as for an accepted change, where upstream's stay closed. Contract has no form element, so `name`, `required` and reset do not apply. Native hosts remain unverified.

Not implemented in `Autocomplete`:

- change reasons and canceling them
- a controller
- a controlled open state
- open from the start
- refusing dismissal
- aria-autocomplete, which Contract does not carry
- aria-activedescendant written empty rather than removed
- matching that folds accents as the user's language does
- a fuzzy filter, and a filter function that scores and ranks suggestions
- marks on the text that matched
- item icons
- suggestions rendered as links
- suggestions shown while the text is empty
- asynchronous results, a loading status and loading more at the end
- result counts announced once typing pauses
- a virtualized list
- lists of more than 10,000 suggestions, or 5,000 completing inline
- a highlight from code
- a refused text change, which leaves the refused text in the field and opens the suggestions
- placement beside the field, on its left or right
- alignment that follows the writing direction
- the side it landed on, reported to the page
- align offsets and collision padding options
- an anchor other than the field
- an arrow
- a modal list, or one whose outside press only dismisses it
- real focus moved into the list for a touch screen reader
- a field named by an aria-label or other elements instead of its label
- required marking
- disabling by a field set
- rendering into a container
- entrance and exit animations
- sheet presentation
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- a callback once the list has finished opening or closing
- the highlighted suggestion reported to the caller

## Search and run commands

`Command` is a search field over a list of commands that stays open, for a command palette or a launcher, as upstream's `Command` is. The field is a `combobox` named by `label` through `aria-label`, which always says it is expanded and controls the list, a `listbox` named by the same label rather than by the text typed. Focus stays in the field while the keys move a highlight, which the field names with `aria-activedescendant` and which is the list's selected option, as the APG's list autocomplete marks it. Each `CommandItem` is an `option` named by its `label`, and a disabled command has `aria-disabled`. Commands that share a `group` sit together in a `group` named by its `ListboxGroup` label, and a line hidden from the accessibility tree divides each section from the one before it. While nothing matches, `empty` shows in a `status` region.

```contract
use Command, CommandItem, Dialog, DialogTrigger, ListboxGroup from "exact-ui-sdk"

component Palette
  props
    onRun: action
  state seen = ""
  state closes = 0
  action ran(value: string)
    close("palette")
    onRun(value)
  action heard(value: string)
    seen = value
  action paged(pages: string[])
    seen = pages.join(",")
  action closed
    closes = closes + 1
  view
    column
      DialogTrigger(id="palette-trigger", dialog="palette", label="Search")
      Dialog(id="palette", title="Command palette", description="", closeOnOutsidePress=true, onClose=closed)
        Command(id="palette-search", label="Search commands", placeholder="Type a command", items=[CommandItem(value="profile", label="Profile", keywords=["account"], disabled=false, group="settings", shortcut="Mod+P", page=""), CommandItem(value="theme", label="Change theme…", keywords=[], disabled=false, group="settings", shortcut="", page=""), CommandItem(value="dark", label="Dark", keywords=[], disabled=false, group="", shortcut="", page="theme"), CommandItem(value="light", label="Light", keywords=[], disabled=false, group="", shortcut="", page="theme")], groups=[ListboxGroup(value="settings", label="Settings")], filter="fuzzy", autoHighlight=true, loop=true, defaultValue="", empty="No results found.", direction="ltr", maxHeight="320px", onAction=ran, onHighlight=heard, onQueryChange=heard, onPagesChange=paged)
```

Typing filters the commands of the page shown. `filter` is `"fuzzy"`, upstream's default, which keeps the commands whose label or one of whose `keywords` holds the typed letters in order, spaces in the text only separating words, and ranks them by `fuzzyScore`, a keyword counting 0.95 of the label: best first within each group, and the groups and the commands outside groups among one another by their best command, equal scores keeping their order. Once the ranking moves a section, the lines between sections go, as upstream drops its separators. `"contains"` and `"startsWith"` keep the commands whose label or a keyword holds or starts with the trimmed text, in their order, and `"none"` keeps them all, for results a server already filtered. With `autoHighlight` the first enabled command is highlighted at first and the best match as the text changes, so Enter runs it; without it nothing is highlighted until a key moves the highlight. A highlight the caller's new commands still hold stays on its command, and one they drop goes to the first enabled command.

ArrowDown and ArrowUp move the highlight, passing over disabled commands and wrapping unless `loop` is false; PageDown and PageUp move ten and stop at the ends, Command with an arrow moves to the last or first command, and Home, End, ArrowLeft and ArrowRight are left to the caret, in either `direction`. The pointer over an enabled command highlights it, and a touch does not. Enter or a press runs the highlighted or pressed command, keeping focus in the field, and a disabled command does not run: `onAction(value)` hears it. A command on whose page other commands sit, those whose `page` is its value, opens that page instead: the field empties and the page's commands show, its first highlighted. Backspace in the empty field goes back a page and puts back the text typed there, and Escape empties the text, then goes back a page, then is left to the page, so a `Dialog` around the command closes on it. `onPagesChange(pages)` hears the stack of pages opened, `onQueryChange(text)` each new text and `onHighlight(value)` each highlight after the first, `""` for none. Opening a page with text in the field reports its first command once the text has emptied, where upstream first reports what the old text finds on the new page.

A command's `shortcut` is an Exact chord, such as `"Mod+P"` or `"Control+P"`: its option carries it as `aria-keyshortcuts` and shows it, hidden from the accessibility tree, and a hidden button with that chord runs the command wherever focus is on the page, whatever page or text hides the command, as Exact's `aria-keyshortcuts` buttons hear their chords before any key handler; inside a modal `Dialog` it works only while the dialog is open. Exact resolves `Mod` to Meta on an Apple platform and to Control elsewhere, so `"Mod+P"`, or `exactShortcut("mod+p")` from [shortcuts.contract](shortcuts.contract), runs the command on Command+P on a Mac and on Control+P on Linux, as upstream's `mod+p` does, and the option carries `Meta+P` or `Control+P`; the option shows the chord as written, `Mod+P`, so a caller who wants the platform's own keys there writes the chord `shortcutApple()` picks, `ariaKeyshortcuts("mod+p", shortcutApple())` ([Show and match keyboard shortcuts](#show-and-match-keyboard-shortcuts)). A disabled command's shortcut runs nothing.

The commands are data, a flat list where upstream nests a page's commands in the command that opens it: each `CommandItem` names the `page` it sits on, `""` for the first, and the `group` it sits in, `""` for none. Keep each group's commands together on one page, and the commands outside groups of a page together too: a page's commands outside groups show as one section wherever they sit, where upstream divides sections of its data by its separators. Give commands distinct, non-empty values, and pages values no command outside them shares. The field takes the ID `id`, and the parts IDs that start with it: `<id>-root`, `<id>-list`, `<id>-empty`, each option `<id>-option-<value>`, each group `<id>-group-<group>` and its label `<id>-grouplabel-<group>`, and each shortcut's button `<id>-shortcut-<value>`, the values and groups percent-encoded as `Listbox` encodes them. Command keeps no task, so it renders under a `for` over data, as the kitchen-sink page's 17 commands do.

The supported input is labels, keywords and typed text whose letters lowercase to what upstream's folding gives, as for `Combobox`: the text compares in lowercase, without upstream's folding of accents, so `CALÉ` finds `Calendar` there and not here; each letter lowercases on its own, as upstream's does, so a capital sigma at the end of a word compares as `σ`, and the `startsWith` filter skips only the characters up to and including a space that start a label, as upstream's does, so a label that starts with a no-break space does not start with its first word. Contract has no loop or fold, so `fuzzyScore` follows the typed letters one by one through 32 unrolled steps: text of more than 32 letters that is not itself in a label matches nothing here, where upstream follows any number. Each render ranks the page's commands in stages, each its own evaluation: the ranking, the highlight, the rows and the sections; each typed change ranks them again in its action, which is one evaluation however it is split, as an action and the functions it calls share one (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)), to highlight and report the best match; a key, a press or the pointer acts on the ranking the render made, which its handlers capture, and a key that arrives before the render of the change it follows, as while a parent's view transition defers the update (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)), is left to the field. A page whose commands sit outside groups ranks them by one sort; a page with groups also sorts its sections. Measured in the driver's Chromium with the commands in the caller's state, typing a letter in the middle of a word, two letters in the middle of a word or a prefix, the keys and Enter worked over up to 9,000 plain commands and 4,500 with two keywords on a third of them, a group for every twenty and a command outside groups between them, each of the three queries alike; at 10,000 and 5,000 the typed change runs out of the 65,536 list steps an evaluation may take, and Exact refuses that action (`refused action: Trap(` in the driver's journal): the typed letter stays in the field, since Exact keeps a field's typed text while its bound value is unchanged, while the list, the highlight and what the caller heard stay as they were before the letter, and the next change that fits applies. Commands computed where `Command` is used, rather than held in state, are worked out again at each read and lower these sizes (`EvaluationBudget`): 4,000 such commands with a keyword on a third and a group for every twenty worked and 5,500 did not. The list renders every command that matches, so keep palettes to a few thousand commands and filter larger collections on a server with `filter="none"`. A second use adds about 118 KB to the built app (`CommandParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Contract does not carry `aria-autocomplete` (`lower-unknown-attr`), so the field cannot say its list autocompletes, and it writes `aria-activedescendant` and a command's `aria-keyshortcuts` empty where upstream removes them. A component hears no event when its props change, so the highlight settles on a caller's new commands when the command next renders, and reports nothing for it. Native hosts remain unverified.

The command's logic is folded through the same events upstream's `command` primitive answers in Node, over a recorded corpus; the [Check compatibility](#check-compatibility) section describes it.

`fuzzyScore(text, query)` gives how well `text` matches `query`, from 0, no match, to 1, the same text, as upstream's does: a prefix scores above a word that starts with the text, which scores above a part of a word, which scores above the letters in order, each letter scoring more at the start of a word or right after the one before, so `gp` finds `Git push`. `matchRanges(text, query, mode)` lists the `MatchRange`s of `text` the query matched, with `mode` `"contains"`, `"startsWith"` or `"fuzzy"`, and `matchSegments(text, ranges)` splits the text into `MatchSegment`s, the parts matched and the parts between, for a caller that marks what matched in its own list. Both compare in lowercase, as `Command` does. The three live in [text-match.contract](text-match.contract), upstream's `@ui-sdk/core/text-match`, which [Rank and highlight what someone searches for](#rank-and-highlight-what-someone-searches-for) shows on its own.

Not implemented in `Command`:

- change reasons and the highlighted command's index
- a controlled highlight
- a controlled query and pages, and starting text or pages
- a controller
- a pending state while a command's action runs, with its error
- an item's own onSelect that can cancel its action
- results loading, with a busy list and a status
- loading more at the end
- result counts announced once typing pauses
- suggestions shown while the first page's text is empty
- plain strings as commands
- a filter function that scores and ranks commands
- matching that folds accents as the user's language does
- scattered letters in text of more than 32 letters
- marks on the text that matched
- item icons
- commands rendered as links
- separators placed as data, rather than between sections
- a page's commands outside groups divided into sections
- the highlight the old text finds on a new page, reported before the text empties
- aria-autocomplete, which Contract does not carry
- aria-activedescendant and aria-keyshortcuts written empty rather than removed
- a shortcut hint in the platform's own notation for a `Mod` chord: the option shows the chord as written
- a field named by other elements instead of its label
- a virtualized list
- lists of more than 9,000 commands, or 4,500 with keywords and groups
- Ctrl+N and Ctrl+P on Apple platforms
- a development warning for two commands with one value
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

Not implemented in `fuzzyScore`:

- folding accents as the user's language does
- scattered letters in text of more than 32 letters

Not implemented in `matchRanges`:

- folding accents as the user's language does
- scattered letters in text of more than 32 letters

## Suggest text after a trigger

`TriggerMenu` is a text field that suggests what to insert after a trigger, such as `@` for people, `/` for commands or `#` for channels, as upstream's `TriggerMenu` is. The field is a `textarea` with `multiline`, which stays a textbox, says it has a `listbox` popup and controls the list while it is open, or else an `input` with the `combobox` role, which says whether its list is expanded; either is named by its visible `Label`. The list is a `listbox` named by the same label, in a manual popover, and each `TriggerMenuItem` is an `option` named by its label, the highlighted one selected; items that share a `group` sit in a `group` named by its `ListboxGroup` label.

```contract
use ListboxGroup, TriggerMenu, TriggerMenuItem, TriggerRule from "exact-ui-sdk"

component Composer
  props
    text: string
    onText: action
  state chosen = ""
  state query = ""
  state shown = false
  action picked(value: string)
    chosen = value
  action queried(next: string)
    query = next
  action opened(open: bool)
    shown = open
  view
    TriggerMenu(id="composer", label="Message", placeholder="Type @ to mention someone", value=text, multiline=true, triggers=[TriggerRule(char="@", boundary="word", spaces=0, maxLength=50, filter="contains"), TriggerRule(char="/", boundary="start", spaces=0, maxLength=50, filter="startsWith")], items=[TriggerMenuItem(value="alice", label="Alice Smith", keywords=[], disabled=false, group="", trigger="@"), TriggerMenuItem(value="bob", label="Bob Jones", keywords=[], disabled=false, group="", trigger="@"), TriggerMenuItem(value="clear", label="clear", keywords=[], disabled=false, group="", trigger="/")], groups=[], autoHighlight=true, loop=true, empty="", disabled=false, onChange=onText, onSelect=picked, onQueryChange=queried, onOpenChange=opened)
```

Each `TriggerRule` is a trigger: its `char`, one character or several such as `[[`; its `boundary`, `"word"` after the start, whitespace or an opening bracket or quote, `"start"` at the start of the text only, so a leading space escapes it, `"line"` at the start of any line, or `"anywhere"`, mid-word too; its `spaces`, `0` for a query without spaces, a number of words it may hold, or `-1` for any number, two spaces in a row ending it either way; its `maxLength`; and its `filter`, `"contains"`, upstream's default, `"startsWith"` or `"none"`. An item lists under the trigger whose `char` is its `trigger`. A person's own typing, a paste or text an input method commits opens the list when the text before the caret ends in a trigger at its boundary and a query of letters, digits, marks, `_`, `-` and `.`, the nearest trigger before the caret winning, as upstream's `findTriggerMatch` finds it; a space, a new line or punctuation ends the query and closes the list, and so does a query no item matches, unless `empty` names a message to show instead, until Backspace brings a match back. Text the caller writes, focus arriving and the caret moving into a match open nothing. The first item that matches is highlighted with `autoHighlight`, a disabled one only when none other matches, and the arrow keys move the highlight, wrapping unless `loop` is false, to disabled items too, as upstream's do; PageDown and PageUp move ten. The field names the highlighted option with `aria-activedescendant` once a key has moved it, until the next edit.

Enter or Tab inserts the highlighted item, and a press inserts the pressed one, keeping focus and the caret in the field: the trigger and the query give way to the trigger, the label and a space, so `hi @car` becomes `hi @Carol White `, and the text after the caret stays where it was. A disabled item is not inserted. `onSelect(value)` hears the item, and then the field writes the insertion itself with `setRangeText`, which puts the caret after it, and `onChange(text)` hears the new text, as it hears every edit, in upstream's order. Escape closes the list and keeps the text and focus, and that match stays closed through caret moves, typing in it and presses until its trigger is deleted or typed again, or Control+Space opens it again; a new trigger after it opens. Moving the caret out of the match, Home, End, a press outside that moves focus and focus leaving close the list. A manual popover hears no press outside it, so a press on a control outside that keeps focus in the field, such as a button with `retainFocus`, leaves the list open, where upstream's closes it, as for `Combobox`. `onQueryChange(query)` hears the text after the trigger as it changes while a match is open, and `onOpenChange(open)` each opening and closing.

In a textarea the list opens at the trigger: as the match starts, the menu measures the trigger's line with `rangeFrame` and the field with `frame`, places a hidden anchor box over that line inside the field, and anchors the list to it, below the line and lined up with the trigger, flipping above the line where the window has no room below and to the trigger's other side where it has none beside, and kept 8 px from the window's edges, as `Combobox`'s list is placed; it stays there as the query grows and follows the field as the page scrolls. Where that geometry is `unavailable` or `provisional`, as in an `input`, which `rangeFrame` does not measure, the list is anchored to the field instead, below it and lined up with its start. The menu measures the line again as the textarea is resized or scrolls inside itself, so the list moves with the trigger; text before the trigger that wraps differently without a resize, such as after a font loads, leaves the anchor where it was until the next resize or scroll. Exact places a popover only by physical areas (`lower-css-position-area`) and the menu takes no `direction`, so in right-to-left text the list's left edge sits at the caret before the trigger and the list runs to the right of it, where upstream's lines up its start edge, the right one, with the trigger. The parts take IDs that start with `id` and a hyphen: the field `id`, `<id>-root`, `<id>-label`, `<id>-field`, `<id>-anchor`, `<id>-content`, `<id>-list`, `<id>-empty`, each option `<id>-option-<value>`, the value percent-encoded as `Listbox` encodes it, and each group as `Listbox`'s are; focus moving to the field, its label, the list, its empty message or an option counts as staying in the menu, and focus moving anywhere else, a field beside it whose ID starts with `id` included, closes it. TriggerMenu keeps no task, so it renders under a `for` over data.

The supported input is items and queries whose letters lowercase to what upstream's folding gives, as for `Combobox`: `@JOS` finds `José García` here and `@jose` does not. Contract has no regular expressions, so a query's letters are told apart from what ends it by a list rather than by Unicode's categories: whitespace, ASCII punctuation but `_`, `-` and `.`, U+FFFC, the replacement character a surrogate half reads as, and the common punctuation and symbols of Latin and CJK text (quotes, dashes, the ellipsis, the bullet, `、`, `。`, `「`, `」` and full-width punctuation among them) end a query, and every other character counts as a letter, where upstream ends a query at any character outside its letters, digits and marks. Text with emoji or other astral characters before the caret ends the query there, as upstream's does. Contract has no composition events, and a `selectionchange` carries no composing flag, so the menu matches text an input method composes once a selection change follows its last composing edit, which is how a commit arrives; in Chromium a selection change can also come mid-composition, so the list can filter on text still being composed. Measured in the driver's Chromium, a menu of up to 20,000 items opened, filtered and inserted; at 22,000 the opening refused the edit that typed the trigger. A further use adds about 118 KB to the built app, a single-line menu as much (`TriggerMenuParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Contract does not carry `aria-autocomplete`, and it writes `aria-controls` and `aria-activedescendant` empty while the list is closed or nothing was moved to, where upstream leaves them out. Upstream writes a choice as one step of the field's undo history, so Control+Z brings the query back; Exact's `setRangeText` on a plain field leaves the history alone, so undo after a choice in the driver's Chromium changed nothing, while it took back typed text (`TriggerMenuParts` in the [Exact knowledge](../knowledge/exact.md)). Native hosts remain unverified.

The menu's matching and its edits are folded through the same events upstream's `triggerMenu` primitive answers in Node, over a recorded corpus; the [Check compatibility](#check-compatibility) section describes it.

Not implemented in `TriggerMenu`:

- reporting the choice of an option whose value is empty to onSelect, as upstream's onSelect("") does
- change and open-change reasons
- a controlled open state
- a controller
- commands that ask for arguments, with a hint
- items that submit their form once inserted, or continue with another trigger
- items loaded for the query, with a loading state
- a status that says the count and the keys once typing pauses
- a choice its caller refuses or replaces with other text
- inserting into a token input
- a field the caller renders, such as the SDK's Textarea, or another editor
- undo of a choice, which brings the query back
- matching that folds accents as the user's language does
- query letters told apart from symbols by Unicode's categories
- a pattern of the characters a query may hold
- a filter function that scores and ranks suggestions
- a shortcut other than Control+Space to open a dismissed match again
- side, alignment and offset options for the list
- the list following the trigger when text before it wraps differently without a resize or a scroll of the textarea
- alignment that follows the writing direction
- closing on a press outside on a control that keeps focus in the field
- telling a selection change during a composition from its end, so the list can filter on text still being composed
- Ctrl+N and Ctrl+P on Apple platforms
- the list at the caret in a single-line input, where it opens below the field
- aria-autocomplete, which Contract does not carry
- aria-controls and aria-activedescendant written empty rather than removed
- options with IDs of their own
- a group without a label
- item icons
- marks on the text that matched
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- a callback once the list has finished opening or closing

## Mix text and tokens in a field

`TokenInput` is upstream's Token Input: a text field that holds tokens alongside the text, such as the files attached to a prompt, each of which moves, deletes and copies as one piece. It is Exact's Markdown editor, a `textarea` with `markup="markdown"`, which the web draws as a `textbox` with `aria-multiline`, its `placeholder` as `aria-placeholder`, named by its visible `Label`, as upstream's editor is. Its value is the text upstream's default codec writes, `[@label](type:value)` for a token and the text around it as it is, so `Summarize [@a.ts](file:src/a.ts) please` holds one file token; that is what upstream's form submits and its clipboard carries. Each token is one of Exact's inline atoms: a pill showing its label, named by its label and its type, `a.ts file`, which a caret never enters. `TokenInputMenu` is the same field with a [Trigger Menu](#suggest-text-after-a-trigger) inside it, as upstream composes them: typing a trigger such as `@` lists the items for that trigger, and choosing one inserts it as a token and a space. `UncontrolledTokenInput` keeps its own value, starting at `defaultValue`.

```contract
use TokenInput, TokenInputMenu, TokenTrigger, UncontrolledTokenInput from "exact-ui-sdk/token-input"
use TriggerMenuItem, TriggerRule from "exact-ui-sdk/trigger-menu"

component Composer
  state prompt = "Summarize [@a.ts](file:src/a.ts) please"
  state sent = ""
  state picked = ""
  state shown = false
  action changed(next: string, reason: string)
    prompt = next
  action send(text: string)
    sent = text
  action chose(value: string)
    picked = value
  action queried(query: string)
    picked = ""
  action opened(open: bool)
    shown = open
  view
    column gap=16
      TokenInputMenu(id="prompt", label="Prompt", placeholder="Ask anything", value=prompt, triggers=[TokenTrigger(rule=TriggerRule(char="@", boundary="word", spaces=0, maxLength=50, filter="contains"), type="file"), TokenTrigger(rule=TriggerRule(char="/", boundary="start", spaces=0, maxLength=50, filter="contains"), type="skill")], items=[TriggerMenuItem(value="src/a.ts", label="a.ts", keywords=[], disabled=false, group="", trigger="@"), TriggerMenuItem(value="search", label="search", keywords=[], disabled=false, group="", trigger="/")], groups=[], autoHighlight=true, loop=true, empty="", tokenDeletion="whole", submitShortcut="enter", disabled=false, readOnly=false, onValueChange=changed, onSubmit=send, onSelect=chose, onQueryChange=queried, onOpenChange=opened)
      TokenInput(id="note", label="Note", placeholder="", value=prompt, submitShortcut="mod+enter", disabled=false, readOnly=false, onValueChange=changed, onSubmit=send)
      UncontrolledTokenInput(id="draft", label="Draft", placeholder="", defaultValue="Explain [@routes.ts](file:src/routes.ts)", submitShortcut="enter", disabled=false, readOnly=false, onValueChange=changed, onSubmit=send)
```

The caller owns the value of `TokenInput` and `TokenInputMenu`. `onValueChange(text, reason)` hears the field's text after each edit, with upstream's reason: `"input-change"` for typing, deletion, a line break and a token turned back into text, `"paste"`, `"drop"`, `"cut"`, `"undo"` and `"redo"` for those edits, and `"item-press"` for a menu choice, whether by Enter, Tab or a press; an edit that leaves the caller's value as it was, and a value the caller writes, report nothing. Text an input method composes is reported once it commits, when the selection next changes. Exact keeps typed text in a field whose bound value does not change, so a caller that refuses an edit leaves it showing until `value` changes, and its next edit reports the whole text shown, as for [Textarea](#write-several-lines). Exact lands a state write when the action ends, so callbacks heard in one action, such as `onOpenChange(false)` and `onSelect` as Enter chooses an item, each see the state from before it.

`submitShortcut` is `"enter"`, `"mod+enter"` or `""`, as `Textarea` takes it: with `"enter"`, Enter calls `onSubmit` with the caller's `value` and Shift+Enter breaks the line; with `"mod+enter"`, Control+Enter or Command+Enter calls it and Enter breaks the line; with `""` Enter always breaks the line. Nothing submits while an input method composes, a disabled field submits nothing, and in `TokenInputMenu` Enter in an open list chooses the highlighted item instead of submitting. Control or Command with B, I or U does nothing, as upstream keeps formatting out of plain text. `disabled` takes the field out of the Tab order with `aria-disabled` and changes nothing; `readOnly` keeps it focusable, says `aria-readonly` and refuses edits: a read-only `TokenInputMenu` opens no list, Control+Space included, and inserts nothing, while Enter still submits.

Exact's editor does the editing: Backspace after a token or Delete before it removes all of it in one press, the arrow keys cross a token in one press each way, the caret can stand between two adjacent tokens, a click past the last token puts the caret after it, Undo and Redo step through edits and bring a removed token back, and a menu choice is an undo step of its own. Word deletion, Control or Alt with Backspace or Delete, is the field's own, as upstream's is: it removes what upstream's `wordBoundary` gives, the white space beside the caret, then the word, every character JavaScript's `\s` matches ending a word, a line break ending the deletion and a token a word of its own, so it stops at a token and removes just the token when it is next; the field removes that range with `setRangeText`, reported with `"input-change"`, each deletion an undo step of its own. It works on the text the field shows, which after an edit its caller refused is that edit's text, not the caller's value. Command with Backspace deletes to the start of the line as the editor does. Copying writes the codec text as plain text, and pasting codec text, from this field or another app, makes tokens again. Exact's editor loses the caret when a token's label arrives after the editor drew it without one: so that a menu choice, Undo of a removal or a paste of a token the field held before keeps the caret where it was, each field gives labels to the tokens it shows and keeps those of the last 150 tokens an edit removed from it, and the menu those of the items it lists, while a paste of a token the field never held, or Undo that brings back a token removed more than 150 removals before, puts the caret at the start of the field, as observed in the driver's Chromium (`TokenInputParts` in the [Exact knowledge](../knowledge/exact.md)).

`TokenInputMenu` takes `triggers`, each a `TokenTrigger` of a `TriggerRule`, as `TriggerMenu` takes them, and the token `type` its items insert, and `items`, each a `TriggerMenuItem` whose `value` is the token's value and whose `label` its label, listed under the trigger whose `char` is its `trigger`, with `groups`, `autoHighlight`, `loop` and `empty` as `TriggerMenu`'s; the matching, the highlight, Escape, Control+Space, the list's place and `onQueryChange` and `onOpenChange` are `TriggerMenu`'s. A choice calls `onSelect(value)`, then the field replaces the trigger and the query with the item's codec text and a space, and `onValueChange` hears the new text with `"item-press"`. `tokenDeletion` is upstream's, and finds the token beside the caret in the text the field shows: `"whole"` leaves Backspace and Delete to the editor; `"select"` selects the token beside the caret on the first press and removes it on the second; `"revert"` turns it back into its trigger and label, `@b.ts` for a file token from `@`, and the list opens on it again, as upstream's does for a token its menu inserted. Word deletion beside a token follows the same mode, as upstream's does, and a word deletion that leaves a trigger before the caret updates the query and the list as typing does. A `TokenInputMenu` with no triggers is a token input with those deletion modes.

The token types are the atom kinds this package declares, `file`, `mention` and `skill`, upstream's example types: Exact resolves an `atoms` list in the file that holds the editor, so a caller cannot add its own. Text in another type, such as `[@Alice](https://example.org/alice)`, reads as a Markdown link, not a token, and Backspace, Delete, word deletion and the deletion modes treat it as the text it is. Exact's editor draws Markdown, so plain text that Markdown styles shows styled, and its markers are hidden while the caret is elsewhere, as the editor hides Markdown syntax away from the caret: `*hi*` reads as `hi` in italics and a code span shows without its backticks until the caret comes back to them, a line starting with `# ` shows as a heading, and a line starting with `- ` continues as a list on Shift+Enter, while the value keeps every character; a label or a value with a line break is no token there. The supported input is a value of up to 200 tokens, counting every `[@` in it, through any number of values the caller loads one after another, measured in the driver's Chromium: a field took an edit after each of four prompts of 200 tokens, with and without a menu, and of 202 after each of five, while at 204 its first render passed Exact's 65,536 list steps and stopped the page. A menu of 16,000 file items opened on `@` and inserted the first. The parts take IDs that start with `id` and a hyphen: the field `id`, `<id>-root` and `<id>-label`, and in `TokenInputMenu` also `<id>-field`, `<id>-anchor`, `<id>-content`, `<id>-list`, `<id>-empty`, each option `<id>-option-<value>`, the value as `encodeURIComponent` writes it, so `src/a.ts` is `prompt-option-src%2Fa.ts` in a field whose `id` is `prompt`, which `tokenInputOptionId(id, value)` gives, and each group as `TriggerMenu`'s are. Every name the components bind inside starts with `tokenInput`, so a caller's action may take any other name, such as `text`, `key`, `value`, `next` or `open`. A second use adds about 15 KB to the built app, `UncontrolledTokenInput` about 16 KB and `TokenInputMenu` about 135 KB (`TokenInputParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

The codec is exported: `tokenInputFormat(type, value, label)` writes one token, `tokenInputToText(pieces)` writes a list of `TokenInputPiece`s, each either text or a token, as codec text, `tokenInputFromText(text)` reads codec text back, merging adjacent text and dropping empty text, and `tokenInputToLabel(pieces)` gives what people read, each token's label; the corpus compares them with upstream's `toText`, `fromText` and `toLabel`, and the range `tokenInputWordSpan` gives a word deletion with what upstream's `wordBoundary` removes. They count Exact's list steps by the text's backslashes and tokens, so a run of thousands of backslashes, which upstream's handles at 200,000, is past them. Contract has no form element, so `name`, `form`, `required` and form submission do not apply. Native hosts remain unverified.

Not implemented in `TokenInput`:

- a remove button on each token
- tokens read as text, where Exact draws each as a button
- token types other than file, mention and skill
- labels or values with a line break
- plain text shown as typed, markers included, where Markdown styles it and hides its markers away from the caret
- the caret after pasting a token the field never showed
- deletion to the start of the line checked against upstream's
- consecutive word deletions grouped into one undo step, as upstream groups them
- announcing a token's removal or selection
- pending tokens and their loading state
- a controller
- token ids
- a custom codec
- a run of thousands of backslashes
- copying labels as plain text
- HTML on the clipboard
- a paste event a script dispatches
- change reasons for a remove button, a form reset, a restored draft and a controller
- canceling a change, and the removed tokens in its details
- a token description of the caller's own
- undo history options
- mod+enter taking Command alone on Apple platforms and Control alone elsewhere: it takes either on every platform
- disabling by a field set
- custom rendering
- data attributes
- server rendering

Not implemented in `TokenInputMenu`, beyond those of `TokenInput` and `TriggerMenu`:

- an uncontrolled value
- reverting a token to its trigger only when the menu inserted it, where it reverts any token whose type a trigger inserts

## Check options

`Checkbox` is a native checkbox named by its own `label`, beside it, and described by its `hint` and then its `error`, as a `Field` describes its input; an error also marks it invalid. A click or tap on the box, Space while it has focus, or a press on its label toggles it, and a press on the label also focuses it; Enter toggles nothing. The caller owns `checked` and receives each change in `onChange`. A caller that keeps the old value keeps the box as it was: Exact puts a native checkbox's state back when its bound value does not change, in Chromium and WebKit 2388 alike. `disabled` disables the box, which is then no Tab stop and ignores presses, and its label becomes plain text that moves no focus.

```contract
use Checkbox from "exact-ui-sdk"

component Terms
  props
    accepted: bool
    error: string
    onAccept: action
  view
    Checkbox(id="terms", label="Accept the terms", hint="You must accept them to continue.", error=error, checked=accepted, disabled=false, onChange=onAccept)
```

`CheckboxGroup` keeps one list of checked values: a `group` named by its visible `label` and described by its `hint`, with one native checkbox for each `CheckboxOption`, named by the option's label and described by its description when it has one. A press on an option, on its label or Space on it reports through `onChange` the value with that option added or removed, in the order of `options`, followed by any value no option has, as upstream's group orders its value. With `parentLabel` set, a parent checkbox comes first: it is checked while every option is checked; a press on it checks every enabled option, or unchecks every enabled one once they are all checked, and a disabled option keeps its state either way. It points at the options with `aria-controls` and has no value of its own. `disabled` disables every checkbox in the group, the parent included, and marks the group itself `aria-disabled`, and an option's `disabled` disables that checkbox alone. A press that would leave the value as it is reports nothing. As with `Checkbox`, a caller that keeps the old value keeps every box as it was.

```contract
use CheckboxGroup, CheckboxOption from "exact-ui-sdk"

component Toppings
  props
    chosen: string[]
    onChoose: action
  view
    CheckboxGroup(id="toppings", label="Toppings", hint="", parentLabel="All toppings", parentSummary="{count} of {total} selected", value=chosen, options=[CheckboxOption(value="cheese", label="Cheese", description="", disabled=false), CheckboxOption(value="olives", label="Olives", description="Kalamata.", disabled=false)], disabled=false, onChange=onChoose)
```

Upstream's parent checkbox is mixed, `aria-checked="mixed"`, while some options are checked, and its single checkbox can be indeterminate. Exact's `aria-checked` takes only a bool, and Contract has no way to set a native checkbox's `indeterminate` (`AriaChecked` in the [Exact knowledge](../knowledge/exact.md)), so a partly checked group's parent shows and is read as unchecked, and a press on it checks every enabled option, or unchecks them when only disabled ones are left unchecked, as upstream's press on a mixed parent does; a `Checkbox` is checked or unchecked. `checkboxState(value, all)` gives `"true"`, `"false"` or `"mixed"` as upstream's `groupChecked` does, for the caller's own use. `checkboxToggle(value, all, item)` and `checkboxPress(value, all, disabled)` give the value an option's press and the parent's press report, where `all` lists every option's value in order and `disabled` the values of the disabled options. A value lists distinct values; with a value repeated, the result is unspecified. A press compares the value it reports, in option order, with the caller's value as given, so when that value is out of order and every option is disabled, a parent press reports the reordered value where upstream reports nothing.

`parentSummary` is this package's own addition, standing in for the mixed state Exact lacks; upstream has no such summary. It is a template in the app's language, such as `"{count} of {total} selected"`, whose `{count}` becomes the number of checked options and `{total}` the number of options: this package has no localisation, so the caller supplies the words, as it does a toast's `dismissLabel`. While the group is partly checked, when `checkboxState` gives `"mixed"`, the parent shows the filled-in text under its label, and the text is its accessible description, through `aria-describedby`. While no option or every option is checked, it shows and is described by nothing, and `""` gives no summary at all. Both counts take every option, disabled ones included, as the boxes show them, so a checked disabled option counts as checked; values no option has do not count. That is the count `checkboxState` uses, so the summary shows exactly when some options, but not all, are checked. `checkboxSummary(template, value, all)` gives the same text, or `""`, for a summary the caller shows elsewhere.

The group's parts take IDs that start with the group's ID and a hyphen: `<id>-label` and `<id>-hint` for its label and hint, `<id>-all`, `<id>-all-label` and `<id>-all-summary` for the parent, its label and its summary, and for each option `<id>-option-<value>` for its checkbox, `<id>-label-<value>` for its label and `<id>-description-<value>` for its description. Each kind of part has its own prefix, so no value gives two parts one ID, `all`, `label`, `hint`, a hyphenated value and the empty value included. Give options distinct values without whitespace, and give no other element on the page an ID that starts with the group's ID and a hyphen. Contract writes an empty `aria-controls` on each option, and an empty `aria-describedby` on the parent while it shows no summary and on an option or a group with no description, where upstream leaves them out; they name nothing, so the accessible description stays empty. A label too long for its row moves under its box. Contract has no form element, so `name` and `value` submission, `required`, reset and constraint validation do not apply. Contract does not carry `aria-readonly`, so there is no read-only checkbox or group. Native hosts remain unverified.

Not implemented in `Checkbox`:

- an indeterminate state exposed as mixed
- read-only checkboxes and groups
- required marking
- a validation error for a group
- a parent checkbox placed apart from its group, such as in a table header
- a checkbox in a group with a change callback of its own
- an indicator part and its animation
- a controller
- change reasons and canceling them
- a development warning for options that share a value
- disabling by a field set
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Turn a setting on or off

`Switch` is a native switch, `input type="checkbox" switch`, which Exact gives the `switch` role, named by its own `label` beside it and described by its `hint` and `error` as a `Checkbox` is. A click or tap on it, Space while it has focus, or a press on its label turns it on or off, and a press on the label also focuses it; Enter does nothing. The caller owns `checked` and receives each change in `onChange`; a caller that keeps the old value keeps the switch as it was, as with `Checkbox`. `disabled` disables it and makes its label plain text. On the web Exact draws the switch, its track and thumb, in Chromium and WebKit alike (`host/web/neutral.css` at the Exact pin), except in a route presented as a modal sheet (`navigationPresentation="modal"`), where Exact draws it as a checkbox before its label; this package's `Dialog` is not such a sheet. Under forced colours it is the browser's own control.

```contract
use Switch from "exact-ui-sdk"

component Connectivity
  props
    wifi: bool
    onWifi: action
  view
    Switch(id="wifi", label="Wi-Fi", hint="", error="", checked=wifi, disabled=false, onChange=onWifi)
```

Keep the label the same in both states: it says what the setting is, and the switch shows whether it is on. The drawn switch includes its thumb, so there is no thumb part to style. Contract has no form element, so `name` and `value` submission, `required`, reset and constraint validation do not apply, and it does not carry `aria-readonly`, so there is no read-only switch. Native hosts remain unverified.

Not implemented in `Switch`:

- a thumb part
- a read-only switch
- required marking
- the input source of a change
- a controller
- change reasons and canceling them
- disabling by a field set
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- aria-busy while the caller saves a change

## Keep a button pressed

`Toggle` is a native button that stays pressed until it is pressed again, named by `label` and saying whether it is pressed with `aria-pressed`. A click or tap, Enter or Space reports the other state through `onPressedChange`. The caller owns `pressed`, so a caller that keeps the old value refuses the change, as upstream's canceled one, and any other control that changes `pressed` presses or unpresses it. Keep the label the same in both states, since a screen reader says whether it is pressed. `disabled` makes it a natively disabled button, out of the Tab order, and with `focusableWhenDisabled` it stays a Tab stop that reports `aria-disabled` and ignores presses.

`ToggleGroup` is a `group` named by `label` holding one toggle for each `ToggleItem`, named by its label. The caller owns `value`, the values of the pressed toggles, and receives each new value in `onValueChange`; a caller that keeps the old value refuses the change. Without `multiple`, a press makes the value that toggle alone, and a press on the pressed toggle empties it unless `deselectable` is false, which keeps one toggle pressed once any is. With `multiple`, a press adds or removes its toggle, and the value lists the pressed toggles in the order the toggles appear, with values no toggle has kept at the end, as upstream's is. A disabled toggle, or every toggle of a `disabled` group, has `aria-disabled`, stays reachable with the arrow keys and ignores presses. `toggleGroupSet(value, multiple, order)` gives the value that upstream's controller's `setValue` sets: the first value alone without `multiple`, and with it the values in the order of `order`, the toggles' values, with values no toggle has kept at the end; the toggle corpus compares it with upstream's. Contract writes `aria-disabled="false"` on an enabled toggle, where upstream leaves it out.

```contract
use Toggle, ToggleGroup, ToggleItem from "exact-ui-sdk"

component Formatting
  props
    starred: bool
    formats: string[]
    onStar: action
    onFormats: action
  view
    row gap=8
      Toggle(id="star", label="Star", pressed=starred, disabled=false, focusableWhenDisabled=false, onPressedChange=onStar)
      ToggleGroup(id="format", label="Text formatting", value=formats, toggles=[ToggleItem(value="bold", label="Bold", disabled=false), ToggleItem(value="italic", label="Italic", disabled=false)], multiple=true, deselectable=true, disabled=false, orientation="horizontal", direction="ltr", loop=true, onValueChange=onFormats)
```

The group is one Tab stop and the group itself is never one: Tab lands on the toggle focused last while it is still in the group, else on the first enabled pressed toggle, else on the first enabled one, else on the first, and Tab or Shift+Tab leaves the group from any toggle. Exact's host gives a group of buttons no keys of its own, so the group handles them: ArrowRight and ArrowLeft move along a horizontal group, swapped with `direction="rtl"`, where upstream reads the direction from the page, and ArrowDown and ArrowUp along a vertical one; Home and End move to the first and last toggle; the arrows wrap unless `loop` is false. The arrows move focus without pressing, and Space or Enter presses the focused toggle. An arrow key with Shift, Alt, Control or Command is left to the browser. A press focuses the toggle it presses, as upstream's does because Safari does not focus a button it clicks. Each toggle's ID is `<id>-toggle-<value>`, with the value percent-encoded by `encodeURIComponent`, so give toggles distinct, non-empty values and give no other element an ID that starts with the group's ID and `-toggle-`.

The group keeps no task, so it renders under a `for` over data, as the toggle kitchen-sink page's fifteen cards do. Each render works out which toggles are pressed by sorting the value with the toggles rather than searching one in the other, and a press puts the value in the toggles' order the same way, so both grow about linearly. Exact limits one evaluation to 65,536 list steps: measured in the driver's Chromium, a group of 6,000 toggles with one pressed rendered in 0.8 s and took End and a press, and one of 3,000 with every toggle pressed did the same, while 7,000 toggles, or 4,000 all pressed, stopped the page with an error in the console. `toggleGroupSet` over 3,000 values and 3,000 toggles took 0.4 s. Past that, what fails depends on the caller: one that builds 4,000 values in the action that calls it has that action refused, with nothing on the page, while one that holds the values and the order in its state commits the 4,000 values, and then the group's next render, which shows at most 3,000 pressed toggles, stops the page with an error in the console. Values must not repeat in the value or the order: upstream's `setValue` puts a repeated value beside its first place, and `toggleGroupSet` puts it at the end, as a value no toggle has. Native hosts remain unverified.

Not implemented in `Toggle`:

- toggle icons
- change reasons and canceling them
- a toggle's own `onPressedChange` inside a group
- a controller
- the input source of a change
- the text direction read from the page, where the caller passes it
- disabling by a field set
- toggle groups of more than 6,000 toggles, or of more than 3,000 with every toggle pressed
- `toggleGroupSet` over more than 3,000 values, for any caller
- repeated values given to `toggleGroupSet`, which go to the end where upstream's sort beside their first
- aria-disabled written false, rather than left out, on enabled toggles
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Group controls in a toolbar

`Toolbar` is a `toolbar` named by `label`, with its `aria-orientation`, holding one control for each `ToolbarItem`, in order: a `button` the caller hears in `onPress`, a `toggle`, a `link` to its `href`, a text `input` showing its `text` whose edits reach `onInput`, or a `separator`, which runs across the toolbar. Items that share a `group` sit together in a `group` named by the label its `ToolbarGroup` gives. A group whose `toggles` is `"single"` or `"multiple"` is a toggle group, and a press on one of its toggles reports the group's new value through `onValueChange(group, value)`, by `ToggleGroup`'s rules, its `deselectable` included; any other toggle reports its new state through `onPressedChange(item, pressed)`. The caller owns every `pressed` and every `text`, so a caller that keeps them refuses the change. A field shows its caller's `text`: after each edit the toolbar compares the field with the text its caller then holds, through the `input` that a `setRangeText` of nothing at the caret fires once the caller's action has committed, and writes the caller's text into the field with `setRangeText` when they differ, putting the caret at its end, so an edit the caller refuses leaves the old text and one it normalises shows the caller's form; an edit an input method is still composing is left as typed until the field's next edit. Items keep their elements, and so their focus, when the caller adds or removes other items beside them, since each group is keyed by its value and each run of items outside groups by the group that follows it; a group the caller adds or removes renders the run of items before it anew.

```contract
use Toolbar, ToolbarGroup, ToolbarItem from "exact-ui-sdk"

component EditorBar
  props
    formats: string[]
    find: string
    onFormats: action
    onFind: action
    onCommand: action
    onToggle: action
  view
    Toolbar(id="editor", label="Formatting", items=[ToolbarItem(value="bold", kind="toggle", label="Bold", disabled=false, focusableWhenDisabled=true, pressed=formats.includes("bold"), group="style", href="", text=""), ToolbarItem(value="italic", kind="toggle", label="Italic", disabled=false, focusableWhenDisabled=true, pressed=formats.includes("italic"), group="style", href="", text=""), ToolbarItem(value="rule", kind="separator", label="", disabled=false, focusableWhenDisabled=true, pressed=false, group="", href="", text=""), ToolbarItem(value="find", kind="input", label="Find", disabled=false, focusableWhenDisabled=true, pressed=false, group="", href="", text=find), ToolbarItem(value="undo", kind="button", label="Undo", disabled=false, focusableWhenDisabled=true, pressed=false, group="", href="", text="")], groups=[ToolbarGroup(value="style", label="Text style", disabled=false, toggles="multiple", deselectable=true)], orientation="horizontal", direction="ltr", loop=true, disabled=false, onPress=onCommand, onPressedChange=onToggle, onValueChange=onFormats, onInput=onFind)
```

The toolbar is one Tab stop: Tab lands on its first enabled item, then on the item focused last while it can still take focus, and the next Tab leaves the toolbar; a pressed toggle does not take the stop. The toolbar handles its keys itself, as Exact's host gives a toolbar none: ArrowRight and ArrowLeft move along a horizontal toolbar, swapped with `direction="rtl"`, where upstream reads the direction from the page, and ArrowDown and ArrowUp along a vertical one, into toggle groups and out of them; Home and End move to the first and last item; the arrows wrap unless `loop` is false. Moving never presses a toggle, and Space or Enter presses the focused button or toggle and Enter follows a link. An arrow with Shift, Alt, Control or Command is left to the browser. A text field keeps Home and End, and an arrow while text is selected or while the caret is not at the end the arrow points to, so its text can be edited; an arrow that moves focus into a field puts its caret at the far end in that direction, so the same arrow again leaves it. The toolbar reads the caret the field last reported in its `selectionchange`, since a key handler's `KeyboardEvent` carries no selection, so two arrows that arrive before the field reports the first decide on the caret from before: in 8 of 8 native bursts of two ArrowLefts from the second position of Comment, the second stayed in the field where upstream's leaves it. A key that comes while an input method composes text in a field is left to the input method, as upstream leaves every composing key. A key that a handler around the toolbar already prevented in its capture phase still moves focus, where upstream's leaves it, since the key record carries no `defaultPrevented`.

A disabled item, an item in a `disabled` group, or every item of a `disabled` toolbar has `aria-disabled`, stays reachable with the arrow keys and ignores presses and edits, a field becoming read only; a disabled button, link or field also takes Enter, Space and the arrow keys from the browser, apart from a field's arrows that move its caret, as upstream's refuses them. With `focusableWhenDisabled` false a disabled button or field is natively disabled instead and the arrow keys and Tab pass over it; toggles and links are always reachable. The keys a disabled button, link or field takes from the browser are also kept from the key handlers of the caller's components around the toolbar with `stopPropagation()`, as upstream stops them, though a page script's own DOM listener above it still hears them, since Exact's `stopPropagation()` stops only Exact's handlers. A disabled link has no `href`, so it follows nothing, with the `link` role and `aria-disabled`. Exact writes no `role` on a `link` without an `href`, so the disabled link is another element than the enabled one: when a focused disabled link becomes enabled, the toolbar hears the old element's `focusout` and focuses the new one in Chromium, while WebKit 2388 sends no `focusout` for a removed element and leaves focus on the page, where upstream keeps its one element focused. When the item holding the Tab stop can no longer take focus, the stop moves by the rule above.

Each item's ID is `<id>-item-<value>` and each group's `<id>-group-<group>`, percent-encoded by `encodeURIComponent`, so give items distinct, non-empty values, keep the items of each group together, and give no other element an ID that starts with the toolbar's ID and `-item-` or `-group-`. The items are data, not controls of the caller's own: a slot's fill keeps its caller's providers (`BehaviorPort` in the [Exact knowledge](../knowledge/exact.md)), so the toolbar could not hand its tab stop to controls placed in its slot, and a `Menu` trigger or a `Select` cannot join it. The toolbar keeps no task, so it renders under a `for` over data. Each render and each key works out the items' groups, disabled states and tab stop in about linear list steps, sorting the groups with the runs of items rather than searching one in the other. Measured in the driver's Chromium, a toolbar of 4,500 buttons rendered in 1.6 s and took End and a press, one of 3,000 buttons in groups of four, and one of 3,000 toggles in one multiple group with every toggle pressed did the same, while 5,000 buttons, or 4,000 in groups of four, stopped the page with an error in the console, and with 4,000 toggles all pressed a press changed nothing, with no error on the page.

The pure steps of the roving focus are in [roving.contract](roving.contract), which `Menubar` and `Tree` use too: `rovingStop` picks the Tab stop from `RovingItem`s that say which are disabled, focusable and preferred, as upstream's `rovingStop` does, `rovingStep` names the move a key asks for in an orientation, `rovingKey` gives the item a key moves to, and `rovingFieldKeeps` says whether a text field keeps a key for its caret. Native hosts remain unverified.

Not implemented in `Toolbar`:

- menu, select and number field triggers rendered through a toolbar item
- controls of the caller's own in the toolbar, rather than items given as data
- a toggle group inside a disabled toolbar group
- refused keys kept from a page script's own DOM listeners, which still hear them
- a focused disabled link keeping its element as it becomes enabled, and its focus in WebKit 2388
- keys an ancestor already prevented in its capture phase left alone
- arrows that arrive before a field reports the caret the arrow before moved
- a caller's refusal of text an input method composed, shown before the field's next edit
- a controller
- the text direction read from the page, where the caller passes it
- aria-disabled written false, rather than left out, on enabled items
- item icons
- disabling by a field set
- toolbars of more than 4,500 items, of more than 3,000 in groups of four, or with more than 3,000 toggles pressed in one group
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change
- a link press its caller handles in place of following the link

## Switch between panels

`Tabs` renders a `tablist` named by `label`, with one `tab` for each `TabsTab`, and its slot holds a `TabsPanel` for each tab. The caller owns `value` and receives each choice in `onChange`; `tabsSelected(tabs, value)` is the tab shown, `value` when it names an enabled tab and otherwise the first enabled one, so pass it to each panel as `selected`. Only the selected panel renders. Each tab's ID is `<id>-tab-<part>` and its panel's `<id>-panel-<part>`, where `<part>` is `idPart(value)` ([Make an ID from a value](#make-an-id-from-a-value)), so the value `100%` makes `members-tab-100%25` and `two words` makes `members-tab-two%20words`; a value with no `%` and no white space is its own part. The tab labels its panel. Only the selected tab names its panel in `aria-controls`, since only that panel is in the page; the others have an empty `aria-controls`, which Contract writes rather than leaving out. The keys are Exact's web host's: the tab list is one Tab stop, the selected tab, and the arrow keys move focus along it, Left and Right (mirrored right to left), or Up and Down with `orientation="vertical"`, wrapping at both ends, with Home and End to the ends. With `activation="automatic"` a tab that takes focus is selected, as upstream selects on the arrow keys, and a pointer press that focuses a tab asks once, for the press, so each choice reaches `onChange` once, refused or not; with `"manual"` the arrow keys only move focus and Enter or Space selects. A disabled tab has `aria-disabled`, and a press on it does nothing; Exact's arrow keys pass over it, where upstream lets it take focus. Exact also moves focus on Shift with an arrow key, where upstream leaves an arrow key with a modifier to the browser; an arrow key with Alt is left to it. A panel with `tabStop` true is a Tab stop after the tab list; pass false for a panel that holds a control, so Tab goes to the control, as upstream decides by itself. Native hosts remain unverified.

```contract
use Tabs, TabsPanel, TabsTab, tabsSelected from "exact-ui-sdk"

component Members
  props
    tab: string
    onTab: action
  derive tabs = [TabsTab(value="people", label="People", disabled=false), TabsTab(value="invitations", label="Pending invitations", disabled=false)]
  view
    Tabs(id="members", label="Members", value=tab, tabs=tabs, orientation="horizontal", activation="automatic", onChange=onTab)
      TabsPanel(tabs="members", value="people", selected=tabsSelected(tabs, tab), tabStop=true)
        text "Everyone in this organization."
      TabsPanel(tabs="members", value="invitations", selected=tabsSelected(tabs, tab), tabStop=true)
        text "Invitations not yet accepted."
```

Give tabs unique values, and focus a tab from outside by its escaped ID, `` focus(`members-tab-${idPart(value)}`) ``. Give the Tabs an ID that no other element ID in the page extends with `-tab-` or `-panel-`. A caller that keeps the old value refuses the change, and setting `value` from anywhere selects that tab.

Not implemented in `Tabs`:

- disabled tabs the arrow keys reach
- Shift with an arrow key left to the browser
- arrow keys that stop at the ends
- panels kept mounted while hidden
- an indicator
- the activation direction
- panel animations
- a controller
- change reasons and canceling them
- tabs rendered as links
- tab icons
- find in page
- scrolling a tab selected from outside into view
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Show and hide a panel

`Collapsible` is a disclosure: a native button, its trigger, that shows and hides the panel its slot holds. The trigger shows `label`, says whether the panel is open through `aria-expanded`, and names the panel in `aria-controls` while the panel is in the page. A click or tap on the trigger, or Enter or Space while it has focus, reports the other state through `onOpenChange`, and focus stays on the trigger: the press focuses it, as upstream does because Safari does not focus a button it clicks. The caller owns `open`, so a caller that keeps the old value refuses the change, as upstream's canceled one, and any other control that changes `open` opens or closes it, as upstream's controller does. A closed panel leaves the page, so Tab skips what it holds and state kept by a component inside it starts again when it reopens; a field whose value the caller holds, as most do, reopens showing that value. With `keepMounted` the closed panel stays in the page as `display: none`, out of sight, out of the accessibility tree and out of the Tab order, and keeps what it holds; the display is the element's own inline style, so a page rule that sets the panel's display does not show it while it is closed unless the rule is `!important`, which shows it and puts what it holds back in the accessibility tree and the Tab order, where upstream's rule for its `hidden` panel still hides it. `disabled` stops the trigger from opening or closing the panel while it stays a Tab stop and reports `aria-disabled`, and the caller can still change `open`.

```contract
use Collapsible, CollapsibleClose from "exact-ui-sdk"

component Order
  props
    expanded: bool
    onExpand: action
  view
    Collapsible(id="order", label="Order details", open=expanded, disabled=false, keepMounted=false, onOpenChange=onExpand)
      text "Shipped on March 3 from the Lisbon warehouse." role="paragraph"
      CollapsibleClose(id="order-done", collapsible="order", label="Done", onOpenChange=onExpand)
```

`CollapsibleClose` is a button for inside the panel: a press reports `false` through the `onOpenChange` it is given and moves focus to the trigger of the collapsible named by `collapsible`, so closing the panel from inside it does not leave focus on the page, as upstream moves focus out of a panel that closes around it. It moves focus whether or not the caller closes the panel, so a caller that refuses that close, where upstream leaves focus on the button, moves it to the trigger anyway. Nothing else moves focus there, because Collapsible keeps no task that watches `open`, which would make it refused under a `for` over data, where file trees and lists of questions render it: a caller that closes the panel another way while focus is inside it calls `focus("<id>-trigger")` in that action.

The collapsible takes the ID `<id>`, its trigger `<id>-trigger` and its panel `<id>-panel`, as upstream's parts take them. Contract writes an empty `aria-controls` while the panel is out of the page and `aria-disabled="false"` while the trigger is enabled, where upstream leaves both out; an empty `aria-controls` names nothing. The panel shows and hides at once, without an animation; [Animate a panel open and closed](#animate-a-panel-open-and-closed) animates a panel of one's own. Contract has no `hidden` attribute, and find in page skips content under `display: none`, so neither find in page nor a link into a closed panel can open it, as upstream's `hiddenUntilFound` lets them. The trigger sits directly above its panel, so it cannot sit inside a heading of the caller's. Native hosts remain unverified.

Not implemented in `Collapsible`:

- animating the panel as it opens and closes
- a callback once the panel has finished opening or closing
- find in page opening a closed panel
- the hidden attribute on a closed kept panel
- aria-controls written empty, rather than left out, while the panel is out of the page
- a trigger placed apart from its panel, or without one
- returning focus to the trigger when the caller closes the panel another way while focus is inside it
- leaving focus where it is when the caller refuses the close a `CollapsibleClose` press asks for
- a controller
- change reasons and canceling them
- the input source of a change
- disabling by a field set
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Show and hide sections

`Accordion` holds the `AccordionItem`s its slot holds. Each item renders a heading at its `level` holding its trigger, a native button showing `label` that says whether its panel is open with `aria-expanded` and names the panel in `aria-controls` while the panel is in the page, and then its panel, a `region` labelled by the trigger that holds the item's slot. The caller owns the open items' values and hands every item the same `AccordionState`, the values with `multiple`, `collapsible`, `disabled` and `keepMounted`. A click or tap on a trigger, or Enter or Space while it has focus, reports the new values through the item's `onValueChange` and focuses the trigger, as upstream's does because Safari does not focus a button it clicks: without `multiple` opening an item closes the others and pressing the open one closes it; with `multiple` an opened item goes at the end of the values and a closed one leaves them. A caller that keeps the old values refuses the change, and any other control that changes them opens or closes items, as upstream's controller does.

```contract
use Accordion, AccordionClose, AccordionItem, AccordionState from "exact-ui-sdk"

component Questions
  props
    open: string[]
    onOpen: action
  derive faq = AccordionState(value=open, multiple=false, collapsible=true, disabled=false, keepMounted=false)
  view
    Accordion(id="faq")
      AccordionItem(accordion="faq", value="shipping", label="Shipping", level=3, state=faq, disabled=false, onValueChange=onOpen)
        text "We ship worldwide within five business days." role="paragraph"
      AccordionItem(accordion="faq", value="support", label="Support", level=3, state=faq, disabled=false, onValueChange=onOpen)
        text "Write to us any time." role="paragraph"
        AccordionClose(id="faq-support-done", accordion="faq", value="support", label="Done", state=faq, onValueChange=onOpen)
```

With `collapsible` false and without `multiple`, the open item stays open until another replaces it, and its trigger reports `aria-disabled` while it is open, as upstream's does. A disabled item, or every item of a `disabled` accordion, has a trigger that stays a Tab stop, reports `aria-disabled` and ignores presses. Tab moves through the triggers and into each open panel in page order; the arrow keys, Home and End do nothing, as upstream's leave them since the APG removed them from the pattern. A closed panel leaves the page, so Tab skips what it holds; with `keepMounted` closed panels stay in the page as `display: none`, out of the accessibility tree and the Tab order, keeping what they hold, as `Collapsible`'s kept panel does, under a page rule that sets their display too. `AccordionClose` is a button for inside a panel: a press closes its item, unless it is the one that must stay open, and moves focus to that item's trigger, as upstream moves focus out of a panel that closes around it; nothing else moves focus there, as for `CollapsibleClose`. `accordionNext`, `accordionSet`, `accordionOpenAll` and `accordionCloseAll` give the values a press, a replacement, an "Expand all" and a "Collapse all" make, as upstream's controller's `open` and `close`, `setValue`, `openAll` and `closeAll` do: `accordionSet` keeps the first value alone without `multiple`; `accordionOpenAll` adds the enabled values it is given that are not open, in their order, and changes nothing without `multiple` or in a disabled accordion; `accordionCloseAll` keeps the open item that must stay open and the open values it is given as disabled, and every value of a disabled accordion. Each returns the values unchanged when nothing would change, where upstream reports no change, so a caller that reports changes compares first. The accordion corpus compares the last three with upstream's controller. They find which values are open by sorting the two lists together once, so they grow about linearly with the items and the open values together. Measured in the driver's Chromium with the caller building the item values in the same action: "Expand all" with nothing open costs a list step an item and worked on every size tried, up to 20,000, as did "Collapse all" with nothing open; with values open it worked on 5,000 items with 4,999 open and 6,000 with 3,000, and was refused, with nothing on the page, at 6,000 with 5,999 and 8,000 with 4,000. "Collapse all", given half the items as disabled, worked on 6,000 items with 5,999 open and 8,000 with 4,000, and was refused at 8,000 with 7,999 and 10,000 with 5,000. `accordionSet` takes one slice of the values. Values must not repeat in the open values or the enabled list: upstream's `openAll` drops repeated open values, as a set does, and these keep them.

Each item takes the IDs `<accordion>-item-<value>`, `<accordion>-header-<value>`, `<accordion>-trigger-<value>` and `<accordion>-panel-<value>`, with the value percent-encoded by `encodeURIComponent`, where upstream encodes only whitespace and `%`; give items distinct, non-empty values. Contract writes an empty `aria-controls` while a panel is out of the page and `aria-disabled="false"` on an enabled trigger, where upstream leaves both out. The items keep no task and no state, so they render under a `for` over data, as the accordion kitchen-sink page's twenty cards and their items do. Each item reads its own value against the open values in evaluations of its own, so no evaluation grows with the number of items, but each grows with the open values: a press finds its item and the values without it in one pass, a list step an open value, and closed an item with 65,535 open values (and with 32,769, which the previous two passes could not). Rendering many items grows the time: measured in the driver's Chromium, 6,000 items all open rendered in 3.1 s, and 8,000 with one open in 2.5 s. The panel shows and hides at once, without an animation; [Animate a panel open and closed](#animate-a-panel-open-and-closed) animates panels of one's own. Contract has no `hidden` attribute, and find in page skips content under `display: none`, so neither find in page nor a link into a closed panel can open it. Native hosts remain unverified.

Not implemented in `Accordion`:

- animating panels as they open and close
- a callback once a panel has finished opening or closing
- find in page and links opening a closed panel
- the hidden attribute on a closed kept panel
- one panel kept mounted or findable apart from the others
- a trigger disabled apart from its item
- aria-controls written empty, rather than left out, while the panel is out of the page
- aria-disabled written false, rather than left out, on an enabled trigger
- returning focus to the trigger when the caller closes a panel another way while focus is inside it
- a controller
- change reasons and canceling them
- an item's index
- "Expand all" over more than 5,000 items with values open, or "Collapse all" over more than 6,000 items with values open
- a press on an item while more than 65,535 values are open
- repeated open values, which "Expand all" keeps where upstream's drops them
- disabling by a field set
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Show a task's progress

`Progress` draws a bar with the `progressbar` role, named by its visible `label` through `aria-labelledby`, with the value it shows beside the label and a track the indicator fills from its start, the right edge in a right-to-left layout. `value` is `some(n)` for a task under way and `none` while how far it has come is unknown, which makes the bar indeterminate. `min` and `max` bound it, and a `max` below `min` counts as `min`; a value outside them is clamped for the fill, the percentage and `aria-valuenow`. The bar carries `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext`, which Exact writes on a drawn `role="progressbar"`, so all four are upstream's; an indeterminate bar has no `aria-valuenow`, and no `aria-valuetext` unless `valueLabel` gives one, so a screen reader announces it busy in its own words. The label and the shown value sit inside the bar, as upstream's parts do; ARIA makes a progress bar's content presentational, though Chrome still lists that text in its accessibility tree, and what a screen reader speaks is unverified.

```contract
use Progress from "exact-ui-sdk"

component Upload
  props
    sent: option<number>
  view
    Progress(id="upload", label="Uploading photos", value=sent, min=0, max=100, text="", valueLabel="")
```

The shown value is the value's place between `min` and `max` as a whole percentage in the app's locale, `formatNumber(share / 100, "percent")`, as upstream's default `{ style: "percent" }` gives it: 40 of 0 to 100 shows `40%` and 3 of 0 to 12 `25%`, a half rounding away from zero, as Intl rounds. `text` replaces it, shown and read, as a `format` function does upstream: give text built with Exact's `formatNumber`, such as `formatNumber(40, "currency", "USD")` for `$40.00`, or words such as `3 of 12 files`, and `""` for the percentage. `valueLabel` replaces what screen readers hear and keeps the shown value, as upstream's `getValueLabel` does, and `""` reads the shown value. Contract takes no function as a prop, so both are text the caller computes from the value it already holds. An indeterminate bar shows no value and ignores `text`, as upstream does. Contract has no `Intl.NumberFormat`: Exact's `formatNumber` takes grouped decimals, a literal number of fraction digits, a whole percentage and a list of currencies in the locale of the app's string table, so unit styles, percentages with decimals and other Intl options are no `format` here, and a bar has no locale of its own or of the page around it.

`progressPercent(value, min, max)` gives the value's place between the bounds from 0 to 100, `none` while indeterminate; `progressStatus(value, min, max)` gives `"indeterminate"`, `"progressing"` or `"complete"`, once the value reaches `max`, as upstream's status does, for the caller to style the states that upstream marks with data attributes; `progressText(value, min, max)` gives the shown percentage, `""` while indeterminate, for a value label that includes it. The bar takes the ID `<id>`, its label `<id>-label`, its shown value `<id>-value`, its track `<id>-track` and, while it has a value, its indicator `<id>-indicator`. An indeterminate bar draws its track without an indicator; Exact's own `progress` without a value is the platform's spinner, for a task with neither a value nor a label. Give `value`, `min` and `max` finite numbers. Native hosts remain unverified.

Not implemented in `Progress`:

- Intl.NumberFormat options as the format
- a locale of its own or of the page around it, apart from the app's
- a value, min or max that is not a finite number
- a bar named by aria-label without a visible label
- the --progress-value CSS variable
- custom rendering
- data attributes
- server rendering

## Show a measurement

`Meter` draws a reading within known bounds, such as storage used or a score, with the `meter` role, named by its visible `label` through `aria-labelledby`, with the value it shows beside the label and a track the indicator fills from its start, the right edge in a right-to-left layout. It is `Progress`'s bar for a value that is not a task's progress, as upstream builds both on one gauge: `value` is always a number, so there is no indeterminate state, and a value that is not a finite number reads as `min`. `min` and `max` bound it, a `max` below `min` counts as `min`, and a value outside them is clamped for the fill, the percentage and `aria-valuenow`. The meter carries `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext`, which Chrome exposes as the meter's value and bounds. Upstream's meter has no low, high or optimum regions, so neither does this one; a caller that colours a reading by its region compares the value it holds.

```contract
use Meter from "exact-ui-sdk/meter"

component Storage
  props
    used: number
  view
    Meter(id="storage", label="Storage", value=used, min=0, max=100, text="", valueLabel="")
```

The shown value is the value's place between `min` and `max` as a whole percentage in the app's locale, as upstream's default `{ style: "percent" }` gives it: 60 of 0 to 100 shows `60%` and 3 of 1 to 5 `50%`. `text` replaces it, shown and read, as a `format` does upstream, such as `128 GB` built with Exact's `formatNumber`, and `valueLabel` replaces what screen readers hear and keeps the shown value, as upstream's `getValueLabel` does, such as `750 of 1000 requests`; `""` keeps the percentage for either. Contract takes no function as a prop, so both are text the caller computes from the value it holds; `meterPercent(value, min, max)` gives where the value sits from 0 to 100 and `meterText(value, min, max)` the shown percentage, for a value label that includes it. The meter takes the ID `<id>`, its label `<id>-label`, its shown value `<id>-value`, its track `<id>-track` and its indicator `<id>-indicator`, drawn by Progress's parts. It keeps no task, so it renders under a `for` over data. Give `min` and `max` finite numbers. Native hosts remain unverified.

Not implemented in `Meter`:

- Intl.NumberFormat options as the format
- a locale of its own or of the page around it, apart from the app's
- a meter named by aria-label without a visible label
- the --meter-value CSS variable
- custom rendering
- data attributes
- server rendering

## Show a sequence of events

`Timeline` shows `events`, a list of `TimelineEvent`s, as a list named by `label` with one list item for each event: a marker and a connector to the next event, both hidden from assistive technology, its `title`, its `time`, its `description` and, when `linkHref` is not `""`, one link showing `linkLabel`. Each event is named by its title and described by its time and its description, as upstream's are, pointing at its title, time and description parts whether or not they hold text, so it writes no empty reference: an event without a title is named by nothing, and one without a time or description is described by what it has, and its `status`, `"complete"`, `"current"`, `"upcoming"` or `""`, shows in its marker, filled once complete or current and hollow while upcoming; the current event says it is the current step with `aria-current="step"`. The connector is drawn after every event but the last, so it follows the events as they are added or change places. The events are one Tab stop, as upstream's roving focus is: Tab reaches the current event until focus has been inside the timeline, then the event focused last, and then the link inside it, if any. On an event, ArrowDown and ArrowUp move between events in a vertical timeline and ArrowRight and ArrowLeft in a horizontal one, mirrored when `direction` is `"rtl"`, Home and End move to the first and last events, and `loop` true wraps from either end; a key with Alt, Control, Meta or Shift is left to the browser, and keys on the link inside an event are the link's.

```contract
use Timeline, TimelineEvent from "exact-ui-sdk/timeline"

component OrderHistory
  view
    Timeline(id="orders", label="Order history", events=[TimelineEvent(value="placed", title="Order placed", time="Nov 1", description="We received your order.", status="complete", linkLabel="", linkHref=""), TimelineEvent(value="shipped", title="Shipped", time="Nov 3", description="On its way with the carrier.", status="current", linkLabel="Track package", linkHref="/orders/1042/tracking"), TimelineEvent(value="delivered", title="Delivered", time="Nov 5", description="Expected by Thursday.", status="upcoming", linkLabel="", linkHref="")], orientation="vertical", direction="ltr", loop=true)
```

`TimelineFeed` takes the same events as a feed named by `label`, upstream's `feed` option, with one article for each event, `busy` as its `aria-busy`, and `orientation` and `direction` as a timeline takes them, for a timeline that loads more as people scroll: Page Down and Page Up move to the next and previous articles from anywhere inside one, a link included, and stop at either end, and the arrow keys move between them as in a timeline of its orientation. A horizontal timeline lays its events out in a row that scrolls sideways when they don't fit, each at least 8rem wide.

An event takes the ID `<id>-item-<value>`, its title `<id>-title-<value>`, its time `<id>-time-<value>`, its description `<id>-description-<value>` and its link `<id>-link-<value>`, each value through `encodeURIComponent`, and its marker and connector the test IDs `<id>-marker-<value>` and `<id>-connector-<value>`; give each event a distinct `value`, which keys it. Focus an event from outside the timeline, as upstream's controller does, with `focus("<id>-item-<value>")`. The timeline owns no task, so it renders anywhere, under a `for` over data included.

`timeline-corpus.mjs` keeps a test of 300 generated sequences of two to nine steps on timelines of one to seven events, some with a current one and some without, a list or a feed, vertical or horizontal, left to right or right to left, looping or not: Tab into the timeline, focus on the link inside an event, focus leaving, and every arrow, Home, End, Page Down and Page Up, some with a modifier. Upstream's `timeline` primitive from the pinned revision answers each step in Node, its events bound to stand-in elements from [corpus-stand.mjs](corpus-stand.mjs), and the timeline app's replay page renders a `Timeline` or a `TimelineFeed` of the same events, each with a link inside, and drives it as the page would, focusing the event with the Tab stop, the link inside an event or a button outside, and dispatching each key on the focused element, comparing the focused event, the Tab stop and whether the key was prevented, so the components' own actions answer every step. The supported input is up to a few hundred events with distinct values; the checks use four, five and 300. Each use adds about 16 KB to the built app's bundle and a `TimelineFeed` about 18 KB (`TimelineParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Not implemented in `Timeline`:

- a feed's article positions, `aria-posinset` and `aria-setsize`, which Exact does not map
- each event's place as CSS custom properties
- a machine-readable date on an event's time
- content other than a title, a time, a description and one link in an event
- aria-current and aria-busy left out rather than written empty and false
- an event without a title pointing at no element, where Timeline points at its empty title
- a writing direction read from the page rather than the `direction` prop
- development warnings about an unnamed feed
- data attributes
- custom rendering
- server rendering

## Show slides one page at a time

`Carousel` shows one page of slides at a time in a native scroller with CSS scroll snap, as upstream's `Carousel` does: `CarouselViewport` is the scroller, each `CarouselItem` one slide holding the caller's content, `CarouselPrevious` and `CarouselNext` the buttons that page it, and `CarouselIndicatorGroup` with one `CarouselIndicator` for each page its tablist. `LoopCarouselViewport` is the viewport of a carousel that goes round, seamlessly, by laying its slides out again with CSS `order`; `RotatingCarousel`, `CarouselPlayToggle` and `CarouselRotation` add rotation. Each is a component of its own, so a carousel without them carries none of their code. Contract slots do not forward, so the parts cannot share their state among themselves: the caller keeps the carousel as a `CarouselValue` record, made by `carouselValue`, passes it to every part, and keeps each new record they hand back.

```contract
use Carousel, CarouselChange, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPrevious, CarouselValue, CarouselViewport, carouselValue from "exact-ui-sdk/carousel"

component Featured
  state featured: CarouselValue = CarouselValue(carouselValue("featured", 5), align="center")
  state rested = 0
  action measured(next: CarouselValue)
    featured = next
  action changed(next: CarouselValue, change: CarouselChange)
    featured = next
  action played(next: CarouselValue, reason: string)
    featured = next
  action completed(page: number)
    rested = page
  view
    column width=300 gap=8
      Carousel(value=featured, label="Featured products")
        CarouselViewport(value=featured, gap=8, height="160px", onMeasure=measured, onPageChange=changed, onPlayingChange=played, onPageChangeComplete=completed)
          for n in range(5) key=n
            CarouselItem(value=featured, index=n, label="", basis="80%", onMeasure=measured)
              text `Product ${n + 1}` height=120
        row gap=4
          CarouselPrevious(id="featured-previous", label="Previous slide", value=featured, onPageChange=changed, onPlayingChange=played)
            text "‹"
          CarouselNext(id="featured-next", label="Next slide", value=featured, onPageChange=changed, onPlayingChange=played)
            text "›"
        CarouselIndicatorGroup(value=featured, label="Choose a slide", onPageChange=changed, onPlayingChange=played)
          for n in range(5) key=n
            CarouselIndicator(value=featured, page=n + 1, label=`Slide ${n + 1}`, onPageChange=changed, onPlayingChange=played)
              text `${n + 1}`
```

`carouselValue(id, count)` makes the record of a carousel of `count` slides, on page 1, one slide a page, horizontal, aligned at the start, left to right, draggable and not rotating; set upstream's options on it as fields, `CarouselValue(carouselValue("photos", 6), page=3, perPage=2, align="end", orientation="vertical", direction="rtl", loop=true, skipSnaps=true, dragFree=true, drag=false, playing=true, interval=4000)`. `page` counts from 1; `perPage` is upstream's `slidesPerPage`, a number of slides, floored and at least 1, or `0` for upstream's `"auto"`, as many as the viewport shows, where upstream's `0` means 1; `align` is `"start"`, `"center"` or `"end"`; an `orientation` other than `"vertical"` is horizontal, as upstream's typo is; `direction` is `"rtl"` in right-to-left text, which the caller passes, as for `Slider`, and the root and the viewport write it as their own CSS `direction`, so the slides lie and page in that order whatever the page around them says, also after the page turns. `loop` makes Previous and Next wrap; seamless going round needs `LoopCarouselViewport`, while `CarouselViewport` with `loop` rewinds, scrolling back across the slides, as upstream does when its track cannot go round. The record also carries what the parts measure and share: `pageCount`, 0 until the viewport has measured its slides, where upstream says null; `pageOf`, each slide's page from 0; `inView`, whether at least half of each slide shows, as upstream counts it; `progress`, upstream's `--carousel-progress`, from 0 on the first page to 1 on the last, or round a looping track by page, rounded to ten-thousandths; `focused`, the slide holding focus; and `first`, the slide a looping track shows first.

The caller sets the page itself, as upstream's controller does, with `carouselSetPage(value, page)`, clamped to the pages there are, `carouselNext(value)` and `carouselPrevious(value)`, which wrap with `loop` and, before the slides are measured, step freely forward and down to the first page, and `carouselSetPlaying(value, playing)`, each giving the next record, unchanged when there is no page that way; `carouselCanStep(value, 1)` and `carouselCanStep(value, -1)` are upstream's `canNext` and `canPrevious`, true forward before measuring, and none of these stops rotation, as a controller's paging does not. `carouselActive(value, index)` says whether a slide belongs to the current page, so a slide's content, or a button's label, can show the state upstream hands its render functions: a Next that reads "No more photos" once `carouselCanStep(value, 1)` is false.

Each change reaches the caller as the next record, in the order upstream's callbacks give it: a part's `onMeasure(next)` for what it measured or learned, which the caller always keeps, then, when the change is the person's (a press of Previous, Next or an indicator, an arrow key, a drag or a swipe, a wheel or another scroll) and the carousel is rotating, `onPlayingChange(next, reason)` with rotation stopped and the same reason, then `onPageChange(next, change)`, with `change.page`, `change.from` and `change.reason`: `"previous-press"`, `"next-press"`, `"item-press"`, `"list-navigation"`, `"swipe"` for a mouse, pen or finger, `"scroll"` for a wheel, a trackpad, the keyboard's own scrolling or focus bringing a slide in, `"timeout"` for rotation and `"content-resize"` when the slides change size and the current page no longer exists. Each record a part hands over in one action builds on the one before, so a caller that keeps every one ends with all of them, and one that keeps a list of carousels, as a page of cards does, can write each to its place. A caller that keeps the record accepts the change; one that keeps its old record from `onPageChange` refuses it, as upstream's `details.cancel()` does, and the slides go back to the page the caller kept, while the rotation stop from `onPlayingChange` stays, as upstream's does. The viewport learns what its caller kept only from the record it is next handed, so it compares that record's page with the page it asked for, a box it shows while it waits telling it when the caller has answered: a refused change is never committed later, by a scroll or a measurement, and a later change goes through. A press, a key or a drag that changes nothing hands over nothing. `onPageChangeComplete(page)` follows once each change the caller kept has come to rest, with its slide in place, also when changes there and back end on the page reported before; never as the carousel mounts or mounts again, or after a refused change, and not for a rest no change led to, where upstream's reports every rest. An arrow key that pages moves focus to the incoming page's first slide once the change is kept.

`CarouselViewport(value, gap, height, onMeasure, onPageChange, onPlayingChange, onPageChangeComplete)` lays its slides in a row, or a column `height` tall when vertical, `gap` px apart, with `scroll-snap-type` mandatory along its axis, each slide snapping by `align` with `scroll-snap-stop` always unless `skipSnaps`, or, with several slides a page, each page's first slide snapping at its start with a scroll margin that lines the page up, as upstream writes them; `dragFree` turns snapping off, and `drag` false hides the scroller's overflow, so only the parts and the keys page it. Every `CarouselItem(value, index, label, basis, onMeasure)` is one slide, from index 0 to `count - 1` in order, `basis` its CSS `flex-basis`, such as `"100%"`, `"calc((100% - 16px) / 3)"` or `"120px"`; it is a `group` named by `label`, or `"2 of 5"` when `label` is `""`, as upstream labels slides, and while it is out of view it is `inert` and `aria-hidden`, so Tab and assistive technology reach only the slides in view, except one that holds focus, until focus leaves it. The viewport measures its slides with `frame()` once it has a size, again when it or a slide resizes and when the record's slide count, grouping, alignment, orientation, direction or loop changes, dividing by its own laid-out size, so a scaled ancestor does not skew it, and it works the pages out as upstream's `carouselPages` does; until the page's geometry code has loaded after first paint it waits and measures again. It scrolls with `scrollLeft` or `scrollTop` bound to where it aims, and `scroll-behavior` smooth for its own moves, so the browser glides there, instantly under the test driver's clock. Arrow keys along its axis, mirrored right to left, page from anywhere inside it, Home and End go to the first and last pages, and with Alt, Control, Meta or Shift a key is left to the browser; the viewport is `tabindex="-1"`, so it takes focus from a script, as the thumbnails example's does, and Tab passes it. A mouse or pen drag past Exact's 4 px slop follows the pointer through `pan=`, past either end on a rubber band, and its release picks a page from Exact's release velocity by upstream's sheet projection, at most one page a fling unless `skipSnaps`, or, with `dragFree`, coasts to where the velocity carries it; a mouse or pen drag that Exact ends without a lift, as the window loses focus or the pointer leaves it, settles back to the page it started from with no change, as upstream's drag, which follows the pointer outside the window until it lifts, changes nothing there when the pointer comes back to its start, while a touch the browser cancels is released where it is, with no velocity, as upstream's `pointercancel` is; a drag that starts on a link or a button presses nothing, and one across the axis is left alone, while a finger is left to the browser's own scrolling, as upstream leaves it. `LoopCarouselViewport` takes the same props: at rest it rotates the slides' `order` so the current page has slides on both sides, keeping the same slides in view, and before a step past either end it rotates again, so Next on the last page carries on forward to the first and a wheel or a drag back from the first page reaches the last, as upstream's do; a track it cannot go round, two slides one to a page, or slides whose gaps are uneven, rewinds instead, as upstream's does.

`Carousel(value, label)` is the region around the parts, named by `label`, writing `--carousel-progress` and `--carousel-interval` on itself; `RotatingCarousel(value, label, onMeasure, onPlayingChange)` is the same root for a rotating carousel, which pauses rotation while the pointer is over it or it is out of view, by `intersect=`, and stops it, with the reason `"focus-in"`, when keyboard focus moves into it from outside, where a press inside it that moved focus stands for a pointer. `CarouselPlayToggle(id, label, value, onPlayingChange)` starts and stops rotation (`"toggle-press"`), and its content, such as `text (featured.playing ? "Stop slide rotation" : "Start slide rotation")`, says which; the slides are a polite live region only while not rotating, as the carousel pattern asks. Rotation needs a timer, which Exact refuses to a component under a `for`, so `CarouselRotation(carousels, onRotate)`, outside any `for`, keeps one clock for a list of carousels, as `TooltipGroup` does for tooltips: each rotating carousel gets its full `interval` on each page, a pause keeps the time left on the page, pauses stack (the pointer over it, the page hidden, out of view and a finger or a drag on it), and when the time is up `onRotate(index, next, change)` hands the caller the next page of carousel `index`, wrapping, with the reason `"timeout"`, in the first display frame at or after the due time; a caller with one carousel passes `[featured]`. `CarouselPrevious(id, label, value, onPageChange, onPlayingChange)` and `CarouselNext` are buttons that control the slides (`aria-controls` names the content) and say `aria-disabled` where there is no page that way, staying focusable, so Next keeps focus at the last page; they need no place inside the root, so a Next in a page header steps the same carousel. `CarouselIndicatorGroup(value, label, onPageChange, onPlayingChange)` is a `tablist` named by `label` with one Tab stop, the current page's indicator; arrow keys of both axes, mirrored right to left, move between the indicators and show their page, wrapping, and Home and End go to the ends; each `CarouselIndicator(value, page, label, onPageChange, onPlayingChange)` is a `tab` named by `label`, selected on its page, controlling that page's slides, and hidden past the page count. IDs: the root takes the record's `id`, the viewport `<id>-viewport`, the content `<id>-content`, each slide `<id>-slide-<index>` from 0, each indicator `<id>-indicator-<page>` from 1 and the group `<id>-indicators`; Previous, Next and the toggle take the `id` the caller gives them, so a second Next for the same carousel takes an ID of its own. Exact expands each part's actions into its caller's, so the parts' own names all begin with `cz`; the carousel app binds actions named `text`, `key`, `value`, `next`, `item`, `index`, `e`, `id`, `open`, `query`, `sizes`, `top` and `left` to every part from its root, and the carousel-names app binds about a hundred more, named after Contract's builtins and commands, the record's fields, the parts' props and short names such as `x`, `i` and `at`.

The supported input is one `CarouselItem` for each index from 0 to `count - 1`, rendered in order inside the viewport, laid out in a row or column without overlapping, as upstream's slides are, and at most 256 slides grouped as they fit; a looping carousel goes round seamlessly up to 170 pages and 513 slides and rewinds past either, as one whose track cannot go round does: past 170 pages working out its rotation would pass Exact's evaluation budget, and past 513 slides the track's offsets are no longer exact, so the check that its slides sit where the track puts them refuses the loop (measured: 513 slides four to a page go round, 514 rewind, and 512 two or one to a page rewind at the page limit first); pages that would rest less than 1 px apart merge with the page before, where upstream merges along a run until it spans 1 px. In the driver's Chromium a carousel of 300 slides rendered and measured in under 2 s and took presses and keys, a looping one of 170 pages went round, and one of 185 rewound; one of 1,000 slides took about 14 s to render, and one of 2,000 did not render within 15 s, so 300 slides is the supported size. A field or another control that keeps its own arrow keys inside a slide keeps them when its caller stops them going further, `key=keep` with `action keep(k: string)` calling `stopPropagation()`; upstream's carousel finds such controls itself. A rotating carousel's parts and a looping viewport added tens of kilobytes to the built app a use; the measured sizes are in `CarouselParts` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Contract has no custom rendering or server rendering. Native hosts remain unverified.

Not implemented in `Carousel`:

- aria-roledescription, which Contract refuses
- the springs that carry the slides after a press, a key or a drag, where the browser's smooth scroll carries them
- a drag that catches the slides while they move, where a drag starts from where they are
- starting rotation, and paging without motion, by the person's reduced-motion preference
- a field or a composite widget inside a slide keeping its arrow keys without its caller stopping them
- the text direction read from the page, where the caller passes it
- the viewport as a Tab stop of its own when its slides hold nothing focusable
- scroll padding on the viewport, which its caller cannot set
- indicators that take their page from their order, where each indicator names its page
- indicators rendered as links that follow themselves
- a pen drag's 8 px threshold, where every mouse or pen drag starts past Exact's 4 px
- the release velocity of upstream's own pointer tracker, where Exact's pan tracker measures it
- pausing rotation for the mouse alone, where a touch counts as hovering until it lifts
- keyboard focus told from pointer focus by the last input, where a press inside the carousel before the focus stands for a pointer
- a page that rests less than 1 px from the page before it but 1 px or more from the first page of their run, which upstream starts a new page with
- grouping as slides fit past 256 slides, and going round seamlessly past 170 pages or 513 slides, where the carousel rewinds
- `onPageChangeComplete` for a rest that changed no page, which upstream reports after every rest
- a rest found without the browser's `scrollend`, where upstream waits 120 ms with no scroll
- the carousel's own scrolls told from the person's while they run, where a smooth scroll of its own that another interrupts and that comes to rest between pages is read as the person's scroll
- custom rendering
- server rendering
- data attributes

## Divide content

`Separator` draws a hairline in Exact's separator colour between groups of content: across its column, or with `orientation="vertical"` down its row at the row's full height. It has the `separator` role and its `aria-orientation`, and it never takes focus, so Tab passes it. With `decorative` it is a line alone, `role="none"` with no `aria-orientation`, which assistive technology skips; use it only where the content around it already says the groups are apart, such as the word "or" between two ways to sign in.

```contract
use Separator from "exact-ui-sdk"

component Links
  view
    row gap=8 align-items="stretch"
      text "Privacy"
      Separator(id="links-rule-1", orientation="vertical", decorative=false)
      text "Terms"
```

`orientation` is an enum, so the compiler refuses any other value, where upstream reads an unknown one as horizontal. A new `orientation` updates the same element, while changing `decorative` replaces it. Exact's `hr` is also a horizontal separator, with no vertical or decorative form. Native hosts remain unverified.

Not implemented in `Separator`:

- custom rendering
- data attributes

## Resize panels

`Resizable` lays a group of panels out in a row, or a column when its `orientation` is `"vertical"`, as upstream's `Resizable` does: each `ResizablePanel` is one panel, holding the caller's content, and each `ResizableHandle` between two panels is a drawn `separator` that moves the edge between them with the pointer and with the keys of the WAI-ARIA window splitter. `CollapsibleResizableHandle` is the same handle that also collapses and restores a collapsible panel beside it with Enter or a double-click; it is a component of its own so that a group without collapsing carries none of that code. Contract slots do not forward, so the parts cannot share a layout among themselves: the caller keeps the group as a `ResizableGroup` record, made by `resizableGroup`, passes it to every part, and keeps each new record they hand back.

```contract
use CollapsibleResizableHandle, Resizable, ResizableGroup, ResizableHandle, ResizablePanel, ResizablePanelSpec, resizableGroup from "exact-ui-sdk/resizable"

component Editor
  state group = resizableGroup("editor", [ResizablePanelSpec(id="files", defaultSize="25", minSize="15", maxSize="40", collapsible=true, collapsedSize=""), ResizablePanelSpec(id="code", defaultSize="", minSize="30", maxSize="", collapsible=false, collapsedSize=""), ResizablePanelSpec(id="outline", defaultSize="", minSize="120px", maxSize="", collapsible=false, collapsedSize="")], [], "horizontal", "ltr", 1, 10)
  action measured(next: ResizableGroup)
    group = next
  action changed(next: ResizableGroup, reason: string)
    group = next
  action saved(next: ResizableGroup, reason: string)
  view
    column height=400
      Resizable(group=group, onMeasure=measured, onChange=changed)
        ResizablePanel(group=group, index=0, label="Files")
          text "Files"
        CollapsibleResizableHandle(group=group, index=0, label="Resize files", onChange=changed, onCommit=saved)
        ResizablePanel(group=group, index=1, label="Code")
          text "Code"
        ResizableHandle(group=group, index=1, label="Resize code", onChange=changed, onCommit=saved)
        ResizablePanel(group=group, index=2, label="Outline")
          text "Outline"
```

`resizableGroup(id, panels, layout, orientation, direction, step, largeStep)` makes the record. Each `ResizablePanelSpec` has the panel's `id`, which its element takes, and its sizes as text: `"30"` or `"30%"` is a percentage of the space the panels share, `"240px"` pixels and `"16rem"` root font sizes, which hold as the group changes size, and `""` says none. `defaultSize` is where the panel starts, and panels without one share what is left evenly; `minSize` is the smallest it gets while open, 0 unsaid, and `maxSize` the largest, 100% unsaid; `collapsible` lets it collapse below its minimum to `collapsedSize`, 0 unsaid. `layout` is the starting layout, one percentage per panel, such as upstream's `defaultLayout` or a saved layout, fitted to the panels' bounds as upstream fits it, or `[]` for the panels' defaults. `orientation` is `"horizontal"` or `"vertical"`, and any other value lays the group out horizontally, as upstream does with a typo; `direction` is `"rtl"` in right-to-left text, which the caller passes, as for `Slider`, and the group writes it as the CSS `direction` of its own element, so its panels lie in that order and the keys and drags follow it whatever the page around it says, also after the page turns direction, while the content of its panels inherits it; `step` and `largeStep` are how far an arrow key and Shift with one move a handle, in percent: upstream's defaults are 1 and 10. `ResizableGroup(group, disabled=true)` disables every handle, and `locked`, a list of flags by handle index, disables single handles, as upstream's handle `disabled` does: a move from another handle stops at a disabled one, so the panels past it keep their sizes. A drag whose group or handle its caller disables ends while the pointer is still down and completes where it got to, as upstream's does, by a 1 px blank image the handle shows while it is held disabled, whose `load`, a task after the render that shows it, ends the drag, so the moves after it change nothing; a disabling its caller lifts again before that `load` arrives leaves the drag going on.

Each change reaches the caller as the next record and a reason, in the order upstream's `onLayoutChange` and `onLayoutCommit` give them: a handle's `onChange(next, reason)` on every move of a drag (`"drag"`), on every key (`"step-key"`) and, from a `CollapsibleResizableHandle`, on Enter or a double-click that collapses or restores a panel (`"collapse"`); then its `onCommit(next, reason)` once, as the interaction ends: the pointer lifting, or the browser cancelling it, after a drag, the key coming up, or focus leaving while it is held, after arrow keys, Home and End, and for Enter or a double-click with the handle's next event: the key coming up, a held Enter's repeat, another key, a press, the pointer moving over the handle or leaving it, or focus leaving. A caller that keeps the record accepts the change; one that keeps its old record refuses it, as upstream's `details.cancel()` does, and a refused change completes nothing, because the handle compares the record it holds as the interaction ends with the one it started from: a drag the caller refused throughout, or a key, commits nothing. A drag works out each move from where it began, so a refused move never blocks the next one. Upstream's complete Enter and a double-click at once; since a component hears no change of its props, these complete with the handle's next event instead. The handle keeps the record the collapse asked for and, at that next event, completes that record if the panel it toggled still has the size the collapse gave it, so a collapse the caller refused completes nothing, even after a change of the caller's own, such as `resizableResize`, has moved the panels in between, and one the caller kept completes as it was asked, even after such a change, which is a change of its own; a held Enter whose repeat restores the panel completes the collapse as the repeat comes and the restore as the key comes up.

`Resizable` measures its space with Exact's `resize=` on a hidden box the size of the group, whose 1rem left padding hands the same action the root font size: the space is the group's width, or height, less 1 px for each handle, and `onMeasure(next)` hands the caller the record with that space and with pixel and rem bounds resolved. The first measurement also lays the panels out at their start with those bounds, with no change reported, as upstream starts; a later one that moves panels sized in pixels or rem, as the group shrinks or grows, hands `onMeasure` the new bounds and then `onChange(next, "resize")` the fitted layout, and commits nothing, as upstream reports a resize. A press reads the panels' boxes with `frame()` and drags against their sum; until the page's geometry code has loaded after first paint `frame` answers zeros marked unavailable, and the handle ignores the press, as it does a provisional answer. Panels share the space with `flex-grow` set to their percentages, so the group itself needs a size, as upstream's does; a group inside a panel, with its own record, is a nested group. A caller that changes a panel's sizes passes the new specs through `resizablePanels(group, panels)`, which fits the layout to them, or carries the panels that stay when panels come and go, as upstream does, and keeps the result without a change being reported.

The handle's arrow keys along the group's axis move it by `step`, with Shift by `largeStep`, ArrowLeft and ArrowRight in a horizontal group, swapped right to left, and ArrowUp and ArrowDown in a vertical one; the arrows across the axis do nothing. Home shrinks the panel before the handle to its minimum, or collapses it if it can, End grows it to its maximum, and with Alt, Control or Command the arrows are left to the browser. A move grows the panel on one side and shrinks the other side from the handle outward, so a panel at its minimum passes the rest on to the next one, up to a disabled handle; one step past a collapsible panel's minimum collapses it and one step out opens it at its minimum. On a `CollapsibleResizableHandle`, Enter collapses the panel before the handle, or the one after when only that one is collapsible, and restores the size it had before it collapsed, else its default or its minimum; on a `ResizableHandle` Enter does nothing. A press with the main button on a handle, or within 4.5 px of either side of it, which `-exact-hit-slop` gives it so that the 1 px line has a 10 px hit area, starts a drag: the handle calls `preventDefault()`, so focus stays where it was and no text is selected, and the drag follows the pointer anywhere on the page by Exact's pointer hold until it lifts, with a mouse, a touch or a pen; the handle has `touch-action: none`, so a touch drag never scrolls the page. Dragging past half the way from a collapsible panel's minimum to its collapsed size collapses it, and back past the same point opens it at its minimum. Escape during a drag puts the panels back where the drag began, wherever focus is, and its release completes nothing: while the drag lasts the handle holds a hidden button with `aria-keyshortcuts="Escape"`, as `ScrollArea`'s thumb does, which Exact presses on Escape. A double-click on a `CollapsibleResizableHandle` collapses or restores, as Enter does. The handle's cursor shows its axis, or at a limit the one way it can go, as upstream's; it is the handle's own, not the page's.

Each handle is a `separator` named by its `label`, running across the group, so a horizontal group's handle says `aria-orientation` vertical, with `aria-valuenow` the size of the panel before it, rounded, `aria-valuemin` and `aria-valuemax` how far it can go from there, as upstream's are, and `aria-controls` that panel's ID; a disabled one says `aria-disabled` and leaves the Tab order. Contract writes `aria-disabled` false on an enabled handle and `tabindex` -1 on a disabled one, where upstream leaves both out. Each panel is a `group` named by its `label`, as upstream's fixture names them, where upstream's panel has no role of its own, carries upstream's `--resizable-panel-size`, a percentage, for a stylesheet of the caller's own, clips its content, and is inert while it is collapsed to 0, so its content leaves the Tab order and the accessibility tree. The group takes the ID `<id>` given to `resizableGroup`, each panel the `id` of its spec, each handle `<id>-handle-<n>` from 0, and the measuring box the test ID `<id>-measure`; panel IDs must be unique on the page. Exact expands each part's actions into its caller's, so a caller action named like one of the parts' own names is captured by it and the build fails pointing into this package; those names all begin with `rz`, such as `rzNext`, and the resizable app's root component binds actions named `text`, `key`, `value`, `next`, `item`, `index`, `e`, `id`, `open`, `query`, `sizes`, `top` and `left` to every part, as a capture there would fail its build.

A caller keeps a layout between visits by keeping its sizes in a persisted root state, `state saved: number[] = [] persist`, assigning `next.sizes` to it in `onCommit`, and passing it as the starting `layout`; Exact reads the store before the first frame, so the saved layout is there as the group first lays out. A caller resizes the group itself, as upstream's controller does, with `resizableCollapse(group, index)`, `resizableExpand(group, index)`, which restores the size before the collapse, `resizableResize(group, index, size)`, with a size as text such as `"200px"`, and `resizableSetLayout(group, layout)`, each giving the next record, unchanged when nothing can move, and `resizableCollapsed(group, index)` says whether a panel is collapsed. No part keeps a task, so they render under a `for` over data, as the kitchen sink page's 16 cards do.

The pure steps are exported and the resizable corpus compares them with upstream's: `resizablePercent(size, space, rem)` a size as a percentage, `resizableBoundsOf(spec, space, rem)` a panel's bounds, `resizableFit(layout, bounds)`, `resizableInitial(bounds)` and `resizableCarry(ids, sizes, nextIds, bounds)` the layouts upstream's `fitLayout`, `initialLayout` and `carryLayout` give, `resizableMove(layout, bounds, handle, delta, threshold, locked)` a handle moved, `resizableToward(layout, bounds, index, target, threshold, locked)` a panel resized toward a size, `resizableHandleView(group, index)` and `resizableToggleView(group, index)` everything a handle shows and each of its keys and its toggle would do, `resizableKeyPick(key, shift, vertical, rtl)` which key it is, `resizableToggleTarget(bounds, handle)` the panel Enter toggles, `resizableDragDelta(moved, space, rtl, vertical)` a pointer's move as a percentage, and `resizableRequest(group, next, base)` the record after a change, remembering the size of each panel it collapses. The supported input is sizes written as a decimal numeral, alone or followed by `%`, `px` or `rem`; bounds that can all hold at once at the space measured, minimums adding to at most 100% and maximums to at least 100%, where upstream gives the last panel whatever is left over; at most three collapsible panels in a group; and one handle between each pair of panels. Upstream works a move's cascade out panel by panel in a loop, and Contract has no loop, so a move here works it out in three stages, one for each panel on the side it shrinks that is collapsible or larger than its maximum, each of those panels settling as upstream's loop settles it while the panels between them give what is left down to their minimums; that is upstream's answer while the side a move shrinks holds at most three such panels, and a fourth would give the panels past it nothing. A group of 128 panels collapsible at both ends took keys and drags in the driver's Chromium; one of 144 stopped the page at its first render, past Exact's evaluation budget. Where panels are narrower than a handle's 10 px hit area, a press reaches the handle drawn above it, the next one, as it does upstream. Each group added tens of kilobytes to the built app, a `CollapsibleResizableHandle` a few more than a `ResizableHandle`; the measured sizes are in `ResizableParts` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Contract has no form element, server rendering or custom rendering. Native hosts remain unverified.

Not implemented in `Resizable`:

- a layout the group keeps itself, where its caller holds the group record
- a controller
- saving under an autoSaveId to a storage the group chooses
- a saved layout for each set of panels
- a change to a panel's bounds reported as a resize change, where the caller applies resizablePanels
- fitting the layout to bounds that change during a drag as the drag ends
- ending a drag at a disabling its caller lifts again before the next task
- the drag cursor over the whole page, with text selection and iframes held off
- a drag that goes on over an iframe
- a mouse or pen drag that goes on after the pointer leaves the window
- one drag moving two handles where they meet
- a 24 px hit area for a touch
- leaving tabindex out of a disabled handle, which Contract writes as -1
- completing a double-click or an Enter at once, where its completion comes with the handle's next event
- work per move that stays the same whatever the panel count
- disabling by a field set
- data attributes
- custom rendering
- server rendering

## Scroll content with styled scrollbars

`ScrollArea` is a native scroll container with a scrollbar of its own drawn over its edge, as upstream's `ScrollArea` is: its viewport is a `region` named by `label`, holding the component's content, and the browser still does the scrolling, so the wheel, touch, keys and find in page scroll it as they would any scroller. `height` sizes it and the content scrolls inside. Its native scrollbar is hidden with `scrollbar-width: none`, and its own vertical scrollbar, hidden from assistive technology with its thumb, sits along its right edge, or its left one when `direction` is `"rtl"`. `HorizontalScrollArea` is the same area with a scrollbar along its bottom edge for content wider than it, such as a row of swatches, whose content grows as wide as it needs instead of wrapping; `BothAxesScrollArea` has both scrollbars, each stopping short of the corner where they meet while both show, which a corner box hidden from assistive technology fills. `StickyScrollArea` is a vertical area that keeps its end in view as its content grows, like a chat or streamed output, upstream's `stickToEnd`, with a jump button labelled `jumpLabel`, `""` for none, upstream's `ScrollAreaScrollToEnd`.

```contract
use BothAxesScrollArea, HorizontalScrollArea, ScrollArea, StickyScrollArea from "exact-ui-sdk/scroll-area"

component Inbox
  props
    tags: string[]
    messages: string[]
    colors: string[]
  view
    column gap=16
      ScrollArea(id="tags", label="Tags", type="hover", height="200px", direction="ltr", hideDelay=2000)
        for tag in tags key=tag
          text tag padding=4
      StickyScrollArea(id="chat", label="Messages", type="auto", height="240px", direction="ltr", hideDelay=600, jumpLabel="Jump to latest")
        for message in messages key=message
          text message padding=4
      HorizontalScrollArea(id="palette", label="Palette", type="auto", height="80px", direction="ltr", hideDelay=600)
        row gap=8
          for color in colors key=color
            text color width="5rem" flex-shrink=0
      BothAxesScrollArea(id="releases", label="Releases", type="always", height="240px", direction="ltr", hideDelay=600)
        for tag in tags key=tag
          text `${tag} ${messages.join(" ")}` white-space="nowrap" padding=4
```

The thumb is as long as the visible share of the content along its track, and never shorter than 16 px, and it moves along the rest of the track as the content scrolls, as upstream's `thumbGeometry` places it; a position past either end, as a rubber band gives, keeps it in the track. `type` says when a scrollbar shows, as upstream's does: `"hover"` while the pointer is over the area or its axis scrolls, `"scroll"` only while its own axis scrolls or its thumb is dragged, `"auto"` whenever its axis overflows, and `"always"` even when the content fits, with no thumb then. A scrollbar whose axis does not overflow takes no room unless `type` is `"always"`; one that should not show is transparent and lets presses through to the content under it. A scroll ends at the browser's `scrollend`, and a scroll that moves only the other axis, as a wide line scrolled across, shows no vertical scrollbar. A `"hover"` or `"scroll"` scrollbar that nothing asks for any more stays for `hideDelay` milliseconds, upstream's `scrollHideDelay`, which defaults to 600 there and which the caller passes here, `600` for upstream's default, and then fades out over 100 ms, a keyframe animation the area starts as it hides with the delay as its own, and shows again at once when something asks for it; one that has not shown since its content last fitted stays hidden with no fade, and `"auto"` and `"always"` scrollbars hide at once, as upstream's do. Exact cannot animate `pointer-events`, and it has no timer for a component that renders under a `for`, so a hiding scrollbar takes no presses from the start of its delay, where upstream's takes them until it hides: a press there reaches the content under it. A `"hover"` scrollbar shows again as the pointer comes back over the area, so this matters for a `"scroll"` one, whose thumb can then be grabbed only while the area is still scrolling, which makes it hard to grab once a scroll stops.

Dragging the thumb, with the mouse, a touch or a pen, scrolls the content as far along the content as the thumb moves along its track, and stops at either end; text is not selected, and the drag follows the pointer anywhere on the page until it lifts. Escape during the drag puts the content back where the drag began and ends it, and a pointer that then moves or lifts changes nothing more; a new press ends a drag that missed its release where it got to. A press on the track before or after the thumb pages that way by seven eighths of the viewport, as upstream's `pageLength` and Chrome's scrollbars do, once per press, and a press on the thumb does not page; with Alt held, the press centres the thumb on the pointer and drags from there, as macOS does. Pressing a scrollbar never moves focus. A wheel over a scrollbar scrolls the viewport as far as it would over the content, both of its deltas, as upstream's does, so a diagonal wheel over a vertical scrollbar also scrolls across, and lets the page scroll once the viewport cannot go further either way; a single-axis area knows how far its other axis can go only from its scroll events, so before its first scroll a wheel over its scrollbar that its own axis cannot take goes to the page. The track's place is read with `frame` as a press lands, and a press while Exact still answers it as unavailable or provisional, before its geometry code has loaded after first paint, does nothing; in WebKit 2388 with that code held back, Exact delivered no `resize` either, so a scrollbar first showed with the area's first scroll. Under an ancestor scaled by a transform, the press and the drag divide the pointer's distance by the scale the track's drawn box and its laid-out length give, as upstream's do, so the thumb follows the pointer.

Keys scroll a focused viewport natively. A viewport that scrolls and holds nothing focusable is a Tab stop, and one that holds a link or a control, or does not scroll, is not, in the driver's Chromium, which makes such a scroller keyboard focusable itself; the area adds no `tabindex`, so a browser that does not leaves the viewport out of the Tab order, where upstream makes it a Tab stop itself. Focusing content scrolls it into view. Each area writes upstream's variables for a stylesheet of the caller's own: the root carries `--scroll-area-overflow-y-start` and `--scroll-area-overflow-y-end`, how far the content reaches past each edge, and `--scroll-area-progress-y`, from 0 to 1, with their `x` versions in a horizontal area and `--scroll-area-corner-width` and `--scroll-area-corner-height` in one of both axes; each scrollbar carries `--scroll-area-thumb-height` or `--scroll-area-thumb-width` and `--scroll-area-thumb-offset`.

`StickyScrollArea` starts at the end and keeps it in view as messages arrive, words stream into the last one or content grows late, as an image does once it loads, through Exact's `scrollFollowEnd`, which follows the end of an ordinary scroller while the reader is there, without scrolling the page and without showing a `"hover"` or `"scroll"` scrollbar for its own scrolls. Any scroll that moves the view away from the end, a wheel, PageUp, a drag of the thumb or the app's own, lets go, and growth no longer moves the view; scrolling back to the end follows again. Exact decides by where the viewport comes to rest, where upstream lets go as soon as input toward the start begins. The jump button is inert and transparent at the end and shows once the view moves away; pressing it moves focus to the viewport, so focus never drops to the page as the button goes inert, and moves to the end at once, where upstream's eases there, after which the end is followed again. At the largest text size the jump button covers the messages behind it, as upstream's floats over them.

Each area sets its own `direction` from the prop on its root, so its content, its viewport's `scrollLeft` and its scrollbars follow the prop whatever the elements around it say. In a right-to-left area the vertical scrollbar sits on the left, and the horizontal thumb starts at the right end of its track and moves left as the view scrolls toward the inline end, where `scrollLeft` is negative; dragging the thumb left and pressing the track left of it scroll toward the inline end. A page or a container whose direction changes after the area mounts leaves the area as the prop says, where upstream's follows the page: the caller passes `direction`.

The parts take IDs that start with `id`: the root `<id>`, the viewport `<id>-viewport`, the content `<id>-content`, the scrollbar `<id>-scrollbar`, its track `<id>-track` and its thumb `<id>-thumb`; in a horizontal area `<id>-scrollbar-x`, `<id>-track-x` and `<id>-thumb-x`, and in one of both axes also `<id>-scrollbar-y`, `<id>-track-y`, `<id>-thumb-y` and the corner `<id>-corner`; a sticky area's jump button is `<id>-jump`. A caller scrolls an area by its viewport's ID, as with `scrollBy("<id>-viewport", 0, 120)`. No component keeps a task, so each renders under a `for` over data, as the scroll area kitchen-sink page's four cards do. None takes an action prop, so none reports anything to its caller, and no name in the caller's own actions can meet one of the area's: the scroll area app binds actions named `text`, `key`, `value`, `next`, `item`, `index`, `e`, `id`, `open`, `query`, `sizes`, `top` and `left` inside each area. The supported input is content of any size that Exact lays out in a `column`, with the viewport's own padding left at zero; each scroll event costs one action whatever the content holds, and the checks use up to 50 rows, 36 links and ten swatches. Each further use of a `ScrollArea` adds about 12 KB to the built app's bundle, a `StickyScrollArea` or a `HorizontalScrollArea` about 14 KB and a `BothAxesScrollArea` about 24 KB (`ScrollAreaParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). The scroll area model's pure steps are exported and compared with upstream's: `scrollAreaThumb(position, client, scroll, track)` gives a `ScrollAreaThumb`, `scrollAreaEdges(position, client, scroll)` a `ScrollAreaEdges`, `scrollAreaDragged`, `scrollAreaPositionAt`, `scrollAreaPageDirection`, `scrollAreaPage`, `scrollAreaWheel`, `scrollAreaShown`, `scrollAreaFollows`, `scrollAreaTowardStart`, `scrollAreaMainAxis` and `scrollAreaOverflows`. Contract writes no data attributes, so the root's state, such as whether it overflows, is at an edge or is scrolling, is not on the page. Native hosts remain unverified.

Not implemented in `ScrollArea`:

- presses on a scrollbar during its hide delay, which pass through to the content
- paging again while a press on the track is held
- the scrolling state ending 150 ms after the last scroll, where it ends at the browser's scrollend
- leaving a touch out of hovering
- a controller that scrolls to the start or the end and reads where the view is
- the browser's own scrollbars with the area's tracking, when no custom scrollbar is rendered
- a viewport made a Tab stop by the component in a browser that does not make a scroller with nothing focusable one
- the text direction read from the page, where the caller passes it
- scroll snapping paused during a thumb drag
- scrollbar thickness and padding of the caller's own
- the root's variables kept from inheriting into the content, which would take CSS.registerProperty
- the horizontal variables on a vertical area's root, and the vertical ones on a horizontal area's
- letting go of the end as input toward the start begins, rather than where the viewport comes to rest
- holding the end still while text is being selected in the content
- easing to the end, where the jump button moves there at once
- data attributes
- custom rendering
- server rendering

Not implemented in `StickyScrollArea`, beyond those of `ScrollArea`:

- letting go of the end as input toward the start begins, rather than where the viewport comes to rest
- holding the end still while text is being selected in the content
- easing to the end, where the jump button moves there at once
- a stickToEnd that the caller turns on and off

Not implemented in `HorizontalScrollArea` and `BothAxesScrollArea`, beyond those of `ScrollArea`:

- the text direction read from the page, where the caller passes it, so an area stays in the direction its prop gives when the page around it turns
- the main axis upstream's controller scrolls along, the horizontal one when only it overflows

## Show a notification

`ToastRegion` shows a queue the caller keeps in state, a `ToastQueue` from `toastQueue(max)`, as a list in a region named by `label`, newest first. Each toast is a list item named by its title, described by its description and a Tab stop, with its action button when `action` is set and a button named `dismissLabel` when it is dismissible. Up to `max` toasts show; the others wait, with all their time, until one before them closes. The region is a manual popover in the top layer on its `side` and `align`, and a landmark only while it holds a toast. Announcements follow upstream's: a toast that shows, or shows again after an update, joins a batch for its live region, polite or, for the type `error`, assertive. A toast added less than 100 ms after the batch's last one, and less than 400 ms after its first, by the times passed to the functions, joins it; any other starts the next batch, which the toasts after it join by the same rule, so the grouping never depends on when frames run. When the batch closes the region is cleared, and 100 ms later the title and description of each of its toasts still shown then, newest first and joined by full stops, are written, so the same text is read again, an update is read with its new text, and a toast dismissed or expired before the write is not read. A batch never clears text written less than 100 ms before, so a toast that comes later replaces the text written before it only after that. A toast waiting beyond `max` is announced when it shows. Both live regions exist before the first toast, outside the visible region, which is no live region itself.

`toastAdd(queue, toast, now)` puts a toast first, or replaces the one with its ID in place and restarts its time. `toastUpdate` does that only while the toast is still there, `toastHas` says whether it is, and `toastDismiss` and `toastDismissAll` close one or every toast. A toast leaves after `duration` milliseconds of showing; a `duration` of 0, or the type `loading`, keeps it until it is dismissed or updated. The time runs only while no pause holds: the pointer over the region, focus in it, or the page being away. The region reports each change to the queue through `onChange`: a pointer entering or leaving, focus entering or leaving, Escape on a focused toast, which a toast that is not dismissible ignores, and a Dismiss press. Its action button closes the toast and calls `onAction` with the toast's ID and the queue without it. The `shortcut`, an `aria-keyshortcuts` chord such as `F6`, moves focus to the newest toast and, pressed again, back where it came from, and the region names it in `aria-keyshortcuts`; `""` turns it off. After the shortcut brings focus in, Tab past the last toast's last button, or Shift+Tab before the first toast, goes back too. When the focused toast closes, focus moves to the next toast in the list as it is once that toast is gone, so a waiting toast it reveals counts, or to the one before it after the last, or back where it came from. That holds for Escape, Dismiss and the action button, and also when the caller's own change takes the focused toast out of view, by `toastDismiss`, `toastAdd` pushing it past `max`, or expiry: the queue then names the toast to focus and that toast takes focus as it renders, in Chromium and WebKit. The queue names it only until its next change, so a further change in the same update, as in `toastUpdate(toastDismiss(queue, id, now), toast, now)`, leaves focus on the page; make the dismissal its own update. When no toast is left to take it, as after `toastDismissAll` or the last toast's dismissal by the caller, focus goes back where it came from in Chromium; WebKit sends no event when a focused element is removed, so there it is left on the page. Either way a toast that leaves the view while it has focus no longer pauses the others. Contract moves focus only to an element by its ID, so focus goes back only to an element with an `id`. The region's elements have IDs `<id>-toast-<toast id>`, `<id>-title-…`, `<id>-description-…`, `<id>-action-…` and `<id>-close-…`, beside `<id>-list`, `<id>-shortcut`, `<id>-polite` and `<id>-assertive`, so no toast ID makes one twice; the region takes focus as inside it only on those, so give no other element an ID that starts with `<id>-toast-`, `<id>-action-` or `<id>-close-`.

`ToastRegion` runs the queue's clock and reports each step through `onChange`: while a toast counts down or an announcement waits (`toastRunning`) it ticks every frame, as `after` takes only a literal number, and expires the toasts and writes the announcements that `toastDue` says are due, through `toastExpire`; it tells the queue whether the window has focus and the page is visible, from `exactPage()`, through `toastAway`; and it shows itself in the top layer once, as it mounts. So it is used outside any `for` over data (`type-child-resource`), and the caller writes no task for it. Render one region per queue: Exact keeps a covered screen or a hidden tab mounted, so a region in each tab on one queue runs two clocks and repeats the toasts' IDs. A region that mounts again clears the hover and focus its last instance left in the queue, keeping each toast's remaining time and the page-away pause, so a toast its old instance paused under the pointer runs again. The region expires a toast in its own frame task: in one probe at Exact c7111804 an app frame task that read `toastHas` at a toast's deadline still saw it, the region expiring it later that frame, so an app reading the queue at a deadline may see a toast one frame longer than the region shows it. Its clock runs only while the region is mounted, so keep it mounted while its toasts should count down: a region that mounts again closes at once a toast whose time ran out while it was gone, through the time its mount hands `toastElapse`, before the clock moves and without waiting for a frame; its first render still holds that toast for one commit, which a mutation watcher in the page saw inserted before that report removed it. `now` is always `performanceNow()`.

```contract
use Toast, ToastQueue, ToastRegion, toastAdd, toastQueue from "exact-ui-sdk"

component App
  state toasts = toastQueue(3)
  action sent
    toasts = toastAdd(toasts, Toast(id="code-sent", title="Code sent", description="Check your email.", type="success", action="", duration=5000, dismissible=true), performanceNow())
  action changed(next: ToastQueue)
    toasts = next
  action acted(id: string, next: ToastQueue)
    toasts = next
  view
    column
      button "Send code" press=sent
      ToastRegion(id="toasts", label="Notifications", dismissLabel="Dismiss", queue=toasts, side="bottom", align="end", shortcut="F6", onChange=changed, onAction=acted)
```

Upstream's `toast()` works from anywhere through a shared toaster; here the queue is the caller's state, and the functions return the next queue. Exact offers no clean way to add to a queue the region kept: a component's `provide` reaches its own view but not the content a caller fills its slot with (Exact docs/contract-for-agents.md, at the pin), so the queue stays the caller's state, where the caller can also read it, as `toastHas` does. Exact keeps everything outside an open modal dialog inert, so while a `Dialog` or `AlertDialog` is open the region stays under it and out of the accessibility tree, whether it showed before the dialog or after, and so do the live regions beside it. A toast added meanwhile shows once the dialog closes. Its text is written 200 ms after it was added: if the dialog has closed by then, the live regions are back in the accessibility tree when it is written; if the dialog is still open, it is written while they are out of the tree and is already there when they come back, so the checks find no change to announce then. A mutation watcher and the accessibility tree are all the checks read; what a screen reader speaks is unverified. A caller that opens its own dialog can hold announcements meanwhile: `toastHold(queue, true, now)` from the opening action, such as a `Button`'s `onPress` beside its `command="show-modal"`, and `toastHold(queue, false, now)` from the dialog's `onClose`, so the waiting batch is written after the dialog closes. Exact's web host also hears no shortcut from outside an open modal dialog (`host/web/input-glue.js`). Exact's web host hears no shortcut without Control or Meta while a text field has focus, so F6 does nothing there. The live regions are visually hidden, so Exact's layout check reports their text as clipped; an app that runs `verify` accepts `clipped` on `<id>-polite` and `<id>-assertive`. Native hosts remain unverified.

Not implemented in `ToastRegion`:

- a global toaster function
- promise toasts
- asynchronous actions
- a Loading announcement while an action is pending
- a cancel button with its own label and action
- actions rendered as links
- dismiss reasons and keeping a toast open
- a priority apart from the type
- toasts above a modal dialog
- announcing a toast added while a modal dialog it does not hold for is open
- focus return to the opener when the caller removes the last focused toast, in WebKit
- focus handoff when the caller changes the queue again in the update that took the focused toast out of view
- the shortcut from a text field
- aria-keyshortcuts written empty rather than removed
- swiping to dismiss
- a collapsed stack and its expansion
- stack height and offset variables
- alignment that follows the writing direction
- entrance and exit animations
- an overlay host with confirm questions
- the press source
- custom rendering
- data attributes
- server rendering
- a `debug` option that logs each change

## Announce a change

`announce(announcer, text, priority, now)` asks screen readers to read `text`, politely once they are idle, or at once with `"assertive"`, as upstream's `announce` does. The caller keeps an `Announcer` from `announcer()` in its state. `Announcements` renders its two visually hidden live regions, a polite `status` and an assertive `alert`, both atomic. They are there from the first render, which is what upstream's `prepareAnnouncements` makes sure of. `announce` empties that priority's region and writes the text 100 ms later, so the same text twice is read twice. A newer text at the same priority replaces one still waiting and starts the 100 ms again, and an empty text changes nothing. `Announcements` runs the clock, as `ToastRegion` does: while a text waits (`announcing`) it ticks every frame and reports through `onChange` the announcer with what `announceDue` says is due written by `announceWrite`. So it is used outside any `for` over data (`type-child-resource`), and the caller writes no task for it. `now` is always `performanceNow()`.

```contract
use Announcements, Announcer, announce, announcer from "exact-ui-sdk"

component App
  state said = announcer()
  action copied
    said = announce(said, "Copied", "polite", performanceNow())
  action heard(next: Announcer)
    said = next
  view
    column
      button "Copy" press=copied
      Announcements(id="announcements", announcer=said, onChange=heard)
```

A screen below the caller passes its text and priority to the caller through an action prop, and the caller announces it. A text is written only while an `Announcements` showing its announcer is mounted. Exact keeps everything outside an open modal dialog inert and out of the accessibility tree, live regions included, where upstream's regions stay live over modals. So put another `Announcements`, with the same announcer, the same `onChange` and its own ID, inside each `Dialog` that announces while it is open. Each runs the clock and writes the same text from the same announcer, so which writes it does not matter; the announcement checks run with both the page's and the dialog's regions mounted. A closed dialog's content is out of the accessibility tree, and so is everything around an open one, so one pair of regions is exposed at a time. `AlertDialog` takes no content, so nothing is announced while one is open. The checks read the regions with a mutation watcher and the accessibility tree; what a screen reader speaks is unverified. The regions are visually hidden. With text in them, Exact's layout check at the largest text size reported the regions inside the dialog as clipped, as it does a toast region's, and those on the page not; an app that runs `verify` accepts `clipped` on `<id>-polite` and `<id>-assertive`. Native hosts remain unverified.

Not implemented in `announce`:

- a shared announcer called from anywhere, without the caller's state
- live regions that stay live over a modal dialog without regions inside it
- announcing while an `AlertDialog` is open
- announcing into another document, such as a frame's
- an announcer replaced for unit tests

## Show an inline notice

Upstream has no notice component. This recipe builds one on `announce`: the screen shows the status or error where it happened and announces the same text, assertively for an error. The visible text is no live region, so a screen reader hears it once, through the announcement.

```contract
component CodeNotice
  props
    onSay: action
  state notice = ""
  state failed = false
  action show(text: string, error: bool)
    notice = text
    failed = error
    onSay(text, error)
  view
    column
      button "Send code" press=show("Code sent. Check your email.", false)
      if notice != ""
        text notice color=(failed ? "-exact-system-red" : "-exact-label")
```

The root binds `onSay` to an action that calls `announce(said, text, (error ? "assertive" : "polite"), performanceNow())`. Inside a `Dialog`, render the notice and the dialog's own `Announcements` there.

## Recover focus

`FocusRecoveryPart` wraps each part that may leave the page while it holds focus, such as a row, and keeps the caller's `FocusRecovery`, from `focusRecovery()`, naming the part that holds focus. `ids` lists the IDs of the part's own elements that take focus. Focus entering the part reports through `onChange` that the part holds focus, focus leaving it reports that none does, and focus moving between two elements in `ids` reports nothing. A Contract focus handler learns only the other element's ID, not whether the part contains it, so a move between an element in `ids` and one of the part's elements left out of it reports that focus left and came back. Any string is a key, `""` included; give each part its own. FocusRecoveryPart keeps no task of its own that watches its key, so a part whose key changes while it holds focus stays the holder under its old key. A `change` task keyed on a prop, as TooltipGroup keys one, would watch it, but a component with a task is refused under a `for` over data (`type-child-resource`), where parts render as rows: the action that changes the key calls `focusRekey(recovery, from, to)`. If the change also gives the part's `for` item a new `key`, Exact renders that item anew and its focused control loses focus, so that action also calls `focus(id)` with the replacement control's ID. In the action that removes a part, `focusHeld(recovery, key)` says whether that part holds focus. If it does, call `focus(id)` with the element to focus instead, as upstream's `fallback` chooses one. `focusReplacement(keys, key)` picks the part that takes its place in `keys`, the parts before the removal, or else the new last part, and gives `none` when no part remains. `focus(id)` runs after the render that removes the part. When focus moved elsewhere first, `focusHeld` is false and focus stays where it is.

```contract
use FocusRecovery, FocusRecoveryPart, focusHeld, focusRecovery, focusReplacement from "exact-ui-sdk"

component Devices
  state sessions = ["laptop", "phone", "tablet"]
  state recovery = focusRecovery()
  action recovered(next: FocusRecovery)
    recovery = next
  action ended(id: string)
    if focusHeld(recovery, id)
      match focusReplacement(sessions, id)
        case some(next)
          focus(`end-${next}`)
        case none
          focus("devices-heading")
    sessions = sessions.filter(s => s != id)
  view
    column
      text "Devices" id="devices-heading" role="heading" aria-level=2 tabindex=-1
      for s in sessions key=s
        FocusRecoveryPart(part=s, ids=[`end-${s}`], onChange=recovered)
          row
            text s
            button `End ${s}` id=`end-${s}` press=ended(s)
```

Exact moves focus only to an element by its ID, so each target and the fallback need one. Upstream recovers whenever a bound part leaves. Here recovery happens only in an action of the caller's that removes the part, such as the `then` of the request that ended a session, so a part that leaves any other way, such as in a resource refresh, leaves focus on the page. Chromium sends `focusout` when the focused part is removed, which clears the holder. WebKit 2388 sends none, so the holder keeps the removed part's key until focus enters another part, and a new part given that key before then counts as holding focus. When parts nest, each listing only its own elements in `ids`, the outermost one holds focus in Chromium, where upstream gives it to the innermost; WebKit is untested for nesting.

A part that moves to another list renders as a new element, which loses focus. In the action that moves it, call `focus(id)` with the new element's ID when `focusHeld` says the part holds focus, as `keepFocus` does: the move renders first, so focus reaches the new element. An action that disables the focused control, or makes it inert, can move focus on the same way, as `keepFocus` moves it off a disabled or inert element. For example, a `Dialog` that disables its code field while it checks a code can focus its Cancel button. Upstream's `keepFocus` decides from where focus is whether to move it, and tries again a task later. Here the caller decides, with `focusHeld` or from what the action did.

Not implemented in `createFocusRecovery`:

- recovery when a part leaves outside an action of the caller's, such as in a resource refresh
- clearing the holder when the focused part is removed, in WebKit
- the innermost of nested parts holding focus
- noticing by itself that a focused part's key changed

Not implemented in `keepFocus`:

- deciding from where focus is whether to move it
- a second try a task later, for frameworks that render late

## Move focus with the arrow keys

[roving.contract](roving.contract) gives a group one tab stop and moves focus between its items with the arrow keys, Home and End, as upstream's `createRovingFocus` does. The group's items are the caller's data, one `RovingItem` each, with its `key`, whether it is `disabled` (it can still take focus, but the stop goes to an enabled item first), `focusable` (an item that can't take focus is skipped) and `preferred` (the selected tab or the checked radio). `rovingStop(items, remembered)` is the item with the stop: the remembered one while it can take focus, else the first preferred enabled one, else the first enabled one, else the first, else `""`. `rovingKey(items, from, key, orientation, rtl, loop, alt, mod)` is where a key moves focus from the item `from`, or `""` for a key the group leaves alone: `orientation` is `"vertical"` for Up and Down, `"horizontal"` for Left and Right, swapped when `rtl`, or `"both"` for all four, `loop` wraps past either end, and Alt, Control or Command leaves every key alone. A caller that wants another shape, such as a grid or a page turn, works its target out itself and moves focus the same way.

```contract
use RovingItem, rovingKey, rovingStop from "exact-ui-sdk/roving"

component Tags
  props
    tags: string[]
  state remembered = ""
  action moved(at: string, k: string, e: KeyboardEvent)
    let to = rovingKey(tags.map(t => RovingItem(key=t, disabled=false, focusable=true, preferred=false)), at, k, "horizontal", false, false, e.altKey, e.ctrlKey or e.metaKey)
    if to != ""
      preventDefault()
      focus(`tag-${to}`)
  action entered(at: string)
    remembered = at
  view
    row role="toolbar" aria-label="Tags"
      for stop in [rovingStop(tags.map(t => RovingItem(key=t, disabled=false, focusable=true, preferred=false)), remembered)] key=0
        for t in tags key=t
          button t id=`tag-${t}` tabindex=(stop == t ? 0 : -1) key=moved(t) focus=entered(t)
```

Work the stop out once in the expression the items render from, as here, rather than in a `derive` each item reads ([DeriveReads](../knowledge/exact.md)). A focus handler that remembers the item focused last keeps the stop on it, as upstream's group does by default; a group that should return to its selected item, as tabs do, passes no remembered item and marks that item `preferred`. Remembering an item without moving focus, as upstream's `remember` does for a toolbar action a shortcut used, is a write of that key alone. Exact's `focus(id)` reaches an element the same action renders ([FocusCommand](../knowledge/exact.md)), so a move to an item the key itself brings in, such as the first day of next month, needs nothing more. Upstream's group waits for an item it hasn't bound only until the next task, since a framework renders a key's update before then, and an item that binds later never takes focus: the stop goes back to the group's rules. For a move to an item that is not rendered yet, keep the target and the item focus left, render the target as the stop while it waits, so no rendered item has it, as upstream does, and run a task `after(1, …)`, Exact's soonest timer, which runs after the commit that armed it as the web's `setTimeout(f, 0)` does: there `rovingLands(items, pending, from, focused)` says whether focus should follow, which it does when the item has rendered and focus is still on `from` or on the page, and otherwise the stop goes back to the group's rules, and an item that renders after that deadline leaves focus and the stop where they are. The [test app](test/roving/app.contract) does this. An action that changes the key of an item whose row stays, such as a rename in a group keyed by name, moves `remembered` to the new key with it, so the stop stays on the row focus is on, as upstream's group does for an element bound again under a new key; a group keyed by something its items keep, such as their IDs, needs nothing. Toolbar, Menubar and Tree rove the same way, each with its own items.

The supported input is groups of items with distinct, non-empty keys. Upstream's group binds the elements its caller renders, and reports items as they join or leave; a Contract component cannot hand its tab stop to controls its caller places in its slot ([RovingParts](../knowledge/exact.md)), so the group's items are data and its caller already knows when they change. A key handler's `KeyboardEvent` does not say whether a handler before it prevented the key, and an action cannot read the writing direction from the page, so the caller passes `rtl`, as Menubar and Tree do.

Not implemented in `createRovingFocus`:

- a group that holds controls its caller places in a slot
- reporting items as they join or leave, since they are the caller's data
- the writing direction read from the page
- leaving alone a key a handler before it prevented
- a move that waits for its item by itself, without the caller's timer
- server rendering

## Move focus by where items are drawn

[spatial.contract](spatial.contract) moves focus to the nearest item on screen in an arrow's direction, as upstream's `spatialMove` does, for a board of cards placed anywhere, a ring of actions or a dashboard. `spatialMove(key, e, from, items)` takes each item's key and its box, a `SpatialItem` with a `SpatialRect`, and gives the key to focus, or `none` to leave the key alone: an arrow goes to the nearest box in its direction, Home and End to the first and last item, and Alt, Control or Command with any key does nothing. Directions are as drawn, so Left is left in either reading direction. Read the boxes in the key's action with `frame(id)`, which `spatialRectOf` turns into a `SpatialRect`:

```contract
use SpatialItem, spatialMove, spatialRectOf from "exact-ui-sdk/spatial"

shape Card
  name: string
  x: number
  y: number

component Board
  props
    cards: Card[]
  action moved(at: string, k: string, e: KeyboardEvent)
    let to = match spatialMove(k, e, at, cards.map(c => SpatialItem(key=c.name, rect=spatialRectOf(frame(`card-${c.name}`))))) { case some(t) => t, case none => "" }
    if to != ""
      preventDefault()
      focus(`card-${to}`)
  view
    column position="relative" width="20rem" height="12rem" role="group" aria-label="Board"
      for c in cards key=c.name
        button c.name id=`card-${c.name}` key=moved(c.name) position="absolute" left=`${c.x}rem` top=`${c.y}rem`
```

Each card is placed where the board's data puts it, here in rem from the board's corner, so `Board(cards=[Card(name="A", x=0, y=0), Card(name="B", x=12, y=0), Card(name="C", x=1, y=9)])` sends Down from A to C and Right from C to B.

A caller that already knows where its items are, such as a zoomed canvas or a layout worked out from angles, passes those boxes instead, in the same units for every item, `y` growing downwards. `nearestInDirection(from, candidates, dx, dy)` is the search alone, for a caller that chooses a target without moving focus, such as a map whose arrows choose a city while focus stays on the map: `dx` and `dy` are `1, 0` for right and `0, -1` for up. Boxes inside a 45° cone ahead come first, and distance to the side counts double, so a box straight ahead beats a closer one off to the side; `none` means nothing lies that way. `spatialMoveWith(key, modified, from, items)` is the same move for a caller that has no `KeyboardEvent`. The supported input is finite boxes; the search and the move answer as upstream's do over a recorded corpus.

Not implemented in `spatialMove`:

- measuring the items itself, which the caller does with `frame` in its key action

## Move through a grid

[grid-focus.contract](grid-focus.contract) gives a grid one tab stop and moves it by row and column, as upstream's `createGridFocus` does. A `GridCell` is a zero-based `row` and `col`. `gridKey(active, key, e, rtl, rows, cols, pageSize, disabled)` answers a key pressed in the grid with a `GridMove`: `handled` when the key is the grid's, so the caller prevents its default, and `moves` with the cell `to` focus when that cell can take it, and `shift` when Shift was held, so a grid can extend a range from its anchor. `active` is `none` before the grid is entered, and the keys then start from `gridFirst(rows, cols, disabled)`, the first cell that isn't disabled, row by row, which also has the tab stop until then. Arrows move a cell, past disabled cells and with Left and Right swapped when `rtl`; Home and End go to the row's ends, and with Control or Command to the first cell of the first column and the last of the last column that can take focus; Page Up and Page Down move `pageSize` rows; Alt leaves every key alone.

```contract
use GridCell, gridCell, gridFirst, gridKey, gridTabIndex from "exact-ui-sdk/grid-focus"

component Seats
  props
    taken: GridCell[]
  state active: option<GridCell> = none
  action moved(row: number, col: number, k: string, e: KeyboardEvent)
    let move = gridKey(active, k, e, false, 3, 6, 10, taken)
    if move.handled
      preventDefault()
    if move.moves
      active = some(move.to)
      focus(`seat-${move.to.row}-${move.to.col}`)
  action pressed(row: number, col: number)
    if taken.filter(t => t.row == row and t.col == col).length == 0
      active = some(gridCell(row, col))
  view
    for first in [gridFirst(3, 6, taken)] key=0
      column role="grid" aria-label="Seats"
        for r in range(3) key=r
          row role="row"
            for c in range(6) key=c
              text `${r}:${c}` role="gridcell" id=`seat-${r}-${c}` tabindex=gridTabIndex(active, first, gridCell(r, c)) key=moved(r, c) press=pressed(r, c)
```

`gridTabIndex(active, first, cell)` is the cell's `tabindex` and `gridIsActive(active, cell)` whether it is the active one, which keeps the active cell marked once focus leaves the grid. A press on a cell that isn't disabled makes it active in the caller's own action, as `pressed` does above and upstream's grid does on a press, so the arrows start from the cell pressed. A large grid that renders only some rows reveals the target in the key's action before it calls `focus(id)`, which reaches the cell the same action renders, as upstream's `reveal` does. `gridKeyWith(active, key, ctrl, alt, shift, rtl, rows, cols, pageSize, disabled)` takes the modifiers as flags, with Command counted as Control. The supported input is a grid's size and its disabled cells as data, a list of `GridCell`s; the keys, the tab stop and the moves answer as upstream's do over a recorded corpus.

Not implemented in `createGridFocus`:

- disabled cells told by a callback rather than listed
- the writing direction read from the page
- leaving alone a key a handler before it prevented
- server rendering

### Update only the cells a move reaches

Upstream's `byCell` lets a move notify only the cell it leaves and the one it lands on, so a grid of thousands of cells stays fast. Exact needs no selector for this: work each cell's state out where the cell renders, from the grid's state, as `gridTabIndex(active, first, gridCell(r, c))` does above, and work list-wide values such as `first` out once in the expression the cells render from. Exact evaluates every cell's bindings again on a change, which costs a pass over the cells, and writes only the bindings whose values changed, so a move changes the elements of the cell it leaves and the one it lands on, where the cells read only the active cell, as the grid app checks in grids of 10, 500 and 2000 cells. A cell that also reads other state changes with that state: in a grid that marks a range selected from an anchor, as the grid app's seats do, a plain arrow that collapses a 2×2 range rewrites every cell whose `aria-selected` changes, five there.

## Select items and ranges

[selection.contract](selection.contract) is upstream's `createSelection` as values: choosing one item, toggling one, a Shift range from an anchor and selecting everything, over a value of keys the caller owns. Keep a `SelectionState` from `selectionFresh()` beside the value. Each call takes the value and that state and answers a `SelectionStep`: the `value` to ask for, the `selection` to keep, and `changed`, whether to ask at all, since upstream asks for no change that keeps the keys as they are. `selectionChoose(value, selection, key, locked)` selects only `key`; `selectionToggle(value, selection, key, multiple, locked)` adds or removes it, and in single mode chooses it or clears it; `selectionExtend(value, selection, key, from, additive, multiple, order, locked)` selects from the anchor to `key` in `order`, keeping what was selected when the anchor was set unless `additive` is false, starting at `from`, the item focus was on, when there is no anchor, and in single mode chooses `key`; `selectionToggleAll(value, selection, multiple, order, locked)` selects every key in `order` that isn't `locked`, or clears them once they all are, and leaves the locked ones as they were. `locked` lists the keys that can't be chosen, toggled or added to a range. Every choice without Shift moves the anchor, and `selectionSetAnchor(selection, value, key)` moves it without selecting, for arrows that move focus alone, or clears it with `none`; `selectionAnchorKey(selection, value)` is the anchor's key.

```contract
use SelectionState, SelectionStep, selectionChoose, selectionExtend, selectionFresh, selectionMarked, selectionToggle, selectionToggleAll from "exact-ui-sdk/selection"

component Files
  props
    files: string[]
    value: string[]
    onChange: action
  state sel: SelectionState = selectionFresh()
  state focused = ""
  state prior: option<string> = none
  action asked(step: SelectionStep)
    sel = step.selection
    if step.changed
      onChange(step.value)
  action down(e: PointerEvent)
    prior = some(focused)
  action entered(key: string)
    focused = key
  action pressed(key: string, e: MouseEvent)
    let from = match prior { case some(p) => p, case none => focused }
    prior = none
    focused = key
    asked(e.shiftKey ? selectionExtend(value, sel, key, (from == "" ? none : some(from)), true, true, files, []) : (e.ctrlKey or e.metaKey) ? selectionToggle(value, sel, key, true, []) : selectionChoose(value, sel, key, []))
  action keyed(key: string, k: string, e: KeyboardEvent)
    if (e.ctrlKey or e.metaKey) and k.toLowerCase() == "a"
      preventDefault()
      asked(selectionToggleAll(value, sel, true, files, []))
    else if k == " "
      preventDefault()
      asked(selectionToggle(value, sel, key, true, []))
  view
    column
      for marks in [selectionMarked(files, value)] key=0
        column role="listbox" aria-label="Files"
          for stop in [files.includes(focused) ? focused : (match files.at(0) { case some(f) => f, case none => "" })] key=0
            for f, i in files key=f
              text f role="option" aria-selected=(match marks.at(i) { case some(m) => m, case none => false }) tabindex=(f == stop ? 0 : -1) pointerdown=down focus=entered(f) press=pressed(f) key=keyed(f)
```

Focus reaching an option, by the keyboard or a script, makes it where a Shift range starts when there is no anchor, as upstream's roving focus tells its selection; a press reads where focus was at its `pointerdown`, since the press's own focus has moved it by the time `press` runs. The option focus was on keeps the Tab stop, and when the caller removes it, the first option left takes it. A component can't see whether its caller kept a change, so the state remembers the anchor it had before the last change it asked for, and each call works out which anchor holds from the value it is given: the newest while the value holds the members it asked for, in any order, the one before it while the value is still what it was, so a refused change moves no anchor, and none once a value from outside, with other members, has replaced it, as upstream's subscription to the store starts ranges over. `selectionMarked(order, value)` says whether each key of `order` is selected, worked out once for the rows, as the example's one-item `for` does, where a row's own `value.includes(key)` would scan the value for every row ([DeriveReads](../knowledge/exact.md)). The calls compare lists by sorting them, about five list steps a key of the lists they compare, so within Exact's budget of 65,536 a single action selects every key of a list of 4,000 with Control+A and clears them again, where the second Control+A over 5,000 is refused, and selects a Shift range across 5,000 keys and not 6,000 ([ListHelpers](../knowledge/exact.md)); the selection app checks a list of 2,000 files, a Shift+click after focus entered the list by the keyboard and the Tab stop moving on when the caller removes its option. The supported input is an order and a value of keys that each list holds once; the calls answer as upstream's `createSelection` does over a recorded corpus of chooses, toggles, ranges, select-alls, anchors moved by hand, refused changes and values set from outside.

Not implemented in `createSelection`:

- a value set from outside that brings back the members of a change the caller refused, or of the value before the last change, which keeps that change's anchor where upstream starts ranges over
- keys that can't be selected told by a callback rather than listed
- aria-multiselectable on a list that takes several, which Contract does not carry
- the reason and event of each change handed to the caller's change, which the caller passes to `changeDetails` itself

## Select with a rectangle

[lasso.contract](lasso.contract) selects the items a rectangle drawn on a surface touches, as upstream's `createLasso` does. On the surface's `pointerdown`, when the press lands on the surface itself, start a `LassoDrag` with `lassoStart(x, y, pointerId, base, items, locked)`: the point from the surface's corner, the pointer, the keys Shift adds to (the selection, or none), and each item as a `LassoItem` from `lassoItem(key, left, top, width, height)`, its box from the surface's corner, read once with `frame()` as upstream reads each box once. On each `pointermove` of that pointer, `lassoPast(drag, x, y)` says whether it has moved 3 px either way, upstream's `dragThreshold`; from then on, keep `lassoMoved(drag)` and the `LassoDraft` of `lassoDraft(drag, x, y)`: the rectangle from the press to the pointer and the keys it touches, after the base, each once. `lassoTouched(draft, key)` marks an item the rectangle touches, for a `data-lassoed` highlight. On the lift, ask for the draft's keys once, and once the caller keeps them announce `lassoMessage(count)`, upstream's English text, or a text of the caller's own. Escape before the lift, wherever focus is, or a `pointercancel`, lets go and keeps the selection: while a rectangle is drawn the surface renders a hidden button with `aria-keyshortcuts="Escape"`, which Exact's web host presses for Escape wherever focus is in the page, unless a modal dialog the surface is not inside is open, as upstream's listens on the document during a drag, and which takes the key, so nothing around the surface hears it.

```contract
use LassoDraft, LassoDrag, lassoDraft, lassoItem, lassoMoved, lassoPast, lassoStart, lassoTouched from "exact-ui-sdk/lasso"

component Board
  props
    cards: string[]
    value: string[]
    onChange: action
  state drag: option<LassoDrag> = none
  state draft: option<LassoDraft> = none
  action down(e: PointerEvent)
    let box = frame("board")
    if e.button == 0 and elementFromPoint(e.clientX, e.clientY) == some("board")
      drag = some(lassoStart(e.clientX - box.x, e.clientY - box.y, e.pointerId, (e.shiftKey ? value : []), cards.map(c => frame(`card-${c}`)).map((g, i) => lassoItem(match cards.at(i) { case some(c) => c, case none => "" }, g.x - box.x, g.y - box.y, g.width, g.height)), []))
      focus("board")
  action moved(e: PointerEvent)
    let box = frame("board")
    match drag
      case some(d)
        if d.pointer == e.pointerId and lassoPast(d, e.clientX - box.x, e.clientY - box.y)
          drag = some(lassoMoved(d))
          draft = some(lassoDraft(d, e.clientX - box.x, e.clientY - box.y))
      case none
        drag = none
  action lifted(e: PointerEvent)
    let last = draft
    drag = none
    draft = none
    match last
      case some(d)
        onChange(d.keys)
      case none
        drag = none
  action canceled()
    drag = none
    draft = none
  view
    column
      column id="board" tabindex=-1 position="relative" height=220 touch-action="none" user-select="none" pointerdown=down pointermove=moved pointerup=lifted pointercancel=canceled
        for c, i in cards key=c
          text c id=`card-${c}` position="absolute" left=(i * 64 + 8) top=8 width=56 height=40 background-color=(lassoTouched(draft, c) ? "Highlight" : "Canvas")
        for d in (match draft { case some(x) => [x], case none => [] }) key=0
          column aria-hidden=true position="absolute" pointer-events="none" left=d.left top=d.top width=(d.right - d.left) height=(d.bottom - d.top) border="1px dashed AccentColor"
      if draft != none
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=canceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

The surface holds the pointer from its `pointerdown`, so its moves follow the pointer wherever it goes and the press on a card, which has its own `id`, starts nothing. Exact hands the surface none of a second touch's events while the first is down, a pointer that isn't primary, so a second finger leaves the rectangle to the first, as the lasso app's two-finger check shows, and a new press after a lift that went missing starts a rectangle of its own, as upstream's does. The rectangle is a part rendered while a draft exists, positioned from the surface's padding box and taking no pointer (`pointer-events="none"`), as upstream's style positions it; the lasso app checks both, that a second finger's lift changes nothing and the first finger's lift makes one change, and that Escape lets go after Tab has moved focus off the surface mid-rectangle. `lassoStart` leaves the locked items out by searching one text of their keys, each encoded with `encodeURIComponent` and set between `|`s, since a search within text takes no list steps, and the hit test filters the items once a move, a list step an item ([ListHelpers](../knowledge/exact.md)): one action that starts over 10,000 items with 1,000 locked and works out a draft holds within Exact's budget of 65,536 list steps, and one over 12,000 is refused, which the lasso app checks at 10,000. The supported input is up to 10,000 items whose keys each appear once and are well-formed text, which `encodeURIComponent` takes, and whose boxes don't move while a rectangle is drawn; the drafts, the keys a lift asks for and what it announces answer as upstream's `createLasso` does over a recorded corpus of drags, with Shift, locked items, refused changes, Escape and cancelled pointers.

Not implemented in `createLasso`:

- items read from a slot's parts, where the caller lists them with their boxes

## Select a block of cells

[cell-range.contract](cell-range.contract) selects a rectangle of grid cells, as upstream's `createCellRange` does, beside [grid focus](#move-through-a-grid), which keeps the active cell. A `CellRange` is the cell it started at, its `anchor`, and the cell it reaches, its `end`; keep `option<CellRange>` in state, `none` while only the active cell is selected. `cellRangeKey(range, active, key, e, rtl, rows, cols, page, disabled)` answers a key pressed in the grid with a `CellRangeKey`: Shift with an arrow grows the range a cell from the active cell, with Control to the grid's edge, and with Home or End to the row's ends; Shift with Space takes the range's rows, Control with Space its columns and Control or Command with A every cell; Escape drops the range; any other key the grid takes moves the active cell, as `gridKey` does, and drops the range. `prevent` says to prevent the key's default, `changes` and `range` the range to keep, `moves` and `to` the cell to make active and focus, and `message` what to announce once the range changes from the keyboard, `cellRangeMessage(bounds)`, upstream's English text, which a caller may replace with its own. `cellRangeKeyWith(range, active, key, ctrl, alt, shift, rtl, rows, cols, page, disabled)` takes the modifiers as flags. Focus stays on the active cell as the range grows.

`cellRangeBounds(range, active)` is the selected rows and columns as `CellBounds`, inclusive from 0, the active cell's alone without a range, `none` before the grid is entered; `cellRangeContains(range, active, cell)` reads the same rule. `cellRangeAttrs(range, cell)` gives a cell's `selected`, for `aria-selected`, `marked` for `data-selected`, and `edge`, the sides of the range the cell sits on, such as `top left`, for `data-range-edge`. `cellRangeSelect(range, next, rows, cols)` selects a range from code, kept inside the grid, `cellRangeRows`, `cellRangeColumns` and `cellRangeAll` select whole rows, columns or every cell, and each answers a `CellRangeChange`, which changes nothing when the range is the same. On a cell's `pointerdown`, `cellRangePressed(range, active, cell, shift)` stretches the range from the active cell with Shift, with `prevent` saying to prevent the press's default so focus stays on the active cell, or makes the pressed cell active and starts a drag, and on each `pointermove` the cell under the pointer, from `elementFromPoint`, gives `cellRangePainted(range, start, hit)`.

```contract
use GridCell, gridCell, gridFirst, gridTabIndex from "exact-ui-sdk/grid-focus"
use CellRange, cellRangeAttrs, cellRangeKey, cellRangePainted, cellRangePressed from "exact-ui-sdk/cell-range"

fn cellOf(hit: option<string>): option<GridCell> = match hit { case some(h) => (h.startsWith("cell-") ? some(gridCell(match parseNumber(match h.split("-").at(1) { case some(r) => r, case none => "" }) { case some(r) => r, case none => -1 }, match parseNumber(match h.split("-").at(2) { case some(c) => c, case none => "" }) { case some(c) => c, case none => -1 })) : none), case none => none }

component Sheet
  props
    onSay: action
  state active: option<GridCell> = none
  state cells: option<CellRange> = none
  state drag: option<GridCell> = none
  action keyed(r: number, c: number, k: string, e: KeyboardEvent)
    let step = cellRangeKey(cells, active, k, e, false, 5, 4, 10, [])
    if step.prevent
      preventDefault()
    if step.changes
      cells = step.range
    if step.moves
      active = some(step.to)
      focus(`cell-${step.to.row}-${step.to.col}`)
    if step.message != ""
      onSay(step.message)
  action down(r: number, c: number, e: PointerEvent)
    if e.button == 0
      let press = cellRangePressed(cells, active, gridCell(r, c), e.shiftKey)
      if press.prevent
        preventDefault()
      if press.changes
        cells = press.range
      if press.focus
        active = some(gridCell(r, c))
      drag = press.drag ? some(gridCell(r, c)) : none
  action moved(r: number, c: number, e: PointerEvent)
    match drag
      case some(start)
        match cellOf(elementFromPoint(e.clientX, e.clientY))
          case some(hit)
            cells = cellRangePainted(cells, start, hit).range
          case none
            drag = drag
      case none
        drag = none
  action lifted(r: number, c: number)
    drag = none
  view
    column
      for first in [gridFirst(5, 4, [])] key=0
        column role="grid" aria-label="Sheet" touch-action="none" user-select="none"
          for r in range(5) key=r
            row role="row"
              for c in range(4) key=c
                for at in [cellRangeAttrs(cells, gridCell(r, c))] key=0
                  text `${r * 4 + c}` role="gridcell" id=`cell-${r}-${c}` tabindex=gridTabIndex(active, first, gridCell(r, c)) aria-selected=at.selected key=keyed(r, c) pointerdown=down(r, c) pointermove=moved(r, c) pointerup=lifted(r, c) pointercancel=lifted(r, c)
```

The pressed cell holds the pointer, so its moves follow the pointer across the grid, and `elementFromPoint` names the cell under it. `data-selected` and `data-range-edge` are written once the app declares the words in its app.json `data` list ([KernelHelpers](../knowledge/exact.md)). A large grid that renders only some rows reveals the cell a key's range reaches, `range.end`, in that action, as grid focus does. The supported input is a grid's size and its disabled cells as data, as for grid focus; the keys, the ranges selected from code, the bounds, every cell's marks, the announcements and the text answer as upstream's `createCellRange` does over a recorded corpus of key sequences and ranges selected from code on generated grids.

Not implemented in `createCellRange`:

- scrolling the grid as a drag nears its edges
- the writing direction read from the page
- leaving alone a key a handler before it prevented
- aria-multiselectable on the grid, which Contract does not carry
- the reason and event of each change handed to the caller's change, which the caller passes to `changeDetails` itself

### Update only the cells a range change reaches

Upstream's `byCellRange` lets a range change reach only the cells that join or leave it and the cells on the sides that move. Exact needs no selector for this either: work each cell's marks out where it renders, from the range, as the example's one-item `for` does with `cellRangeAttrs`, and Exact writes only the bindings whose values changed, as for [a move](#update-only-the-cells-a-move-reaches). In grids of 10, 500 and 2,000 cells, the cell range app checks that a plain move rewrites the cell it leaves and the one it lands on, a range growing by a row rewrites that row and the row that was its bottom edge, and an arrow that drops a range rewrites the range's cells and the cell it lands on; and that through a sequence of ranges, grown, moved, swapped, whole columns and rows, every cell and none, every cell's marks match the range. Every cell's bindings are evaluated again at each change, which costs a pass over the cells.

### Copy and paste cells

`cellRangeText(range, active, cells)` is the selected cells as text with tabs between cells and newlines between rows, quoting a value that holds a tab, a newline, a carriage return or a quote, as spreadsheets copy it; `cells` is the grid's values, a `string[]` a row. Write it to the clipboard with `copyText` in the grid's `copy` action, and in its `paste` action read the `ClipboardEvent`'s `text` with `textToCells(text)`, the rows of cells it holds, and write them into the grid from the range's top left cell, stopping at the grid's edges. `cellsToText(rows)` is the text of any rows, a whole sheet's say. Copy and paste work from the active cell and the range, so the grid keeps both: focus reaching a cell, by a press or the keyboard, makes it active, and a press with Shift stretches the range from it, as above.

```contract
use CellBounds, CellRange, cellRangeBounds, cellRangePressed, cellRangeText, textToCells from "exact-ui-sdk/cell-range"
use GridCell, gridCell from "exact-ui-sdk/grid-focus"

fn cellAt(rows: string[][], r: number, c: number): string = match rows.at(r) { case some(row) => (match row.at(c) { case some(v) => v, case none => "" }), case none => "" }
fn widthAt(rows: string[][], r: number): number = match rows.at(r) { case some(row) => row.length, case none => 0 }
fn pastedInto(values: string[][], b: CellBounds, rows: string[][]): string[][] = values.map((row, r) => row.map((v, c) => (r >= b.top and c >= b.left and r - b.top < rows.length and c - b.left < widthAt(rows, r - b.top)) ? cellAt(rows, r - b.top, c - b.left) : v))
fn stopAt(active: option<GridCell>, r: number, c: number): number = match active { case some(a) => (a.row == r and a.col == c ? 0 : -1), case none => (r == 0 and c == 0 ? 0 : -1) }

component PasteSheet
  state values: string[][] = [["1", "2"], ["3", "4"]]
  state active: option<GridCell> = none
  state cells: option<CellRange> = none
  action entered(r: number, c: number)
    active = some(gridCell(r, c))
  action down(r: number, c: number, e: PointerEvent)
    if e.button == 0
      let press = cellRangePressed(cells, active, gridCell(r, c), e.shiftKey)
      if press.prevent
        preventDefault()
      if press.changes
        cells = press.range
      if press.focus
        active = some(gridCell(r, c))
  action copied(e: ClipboardEvent)
    preventDefault()
    copyText(cellRangeText(cells, active, values))
  action pasted(e: ClipboardEvent)
    preventDefault()
    match cellRangeBounds(cells, active)
      case some(b)
        values = pastedInto(values, b, textToCells(e.text))
      case none
        values = values
  view
    column role="grid" aria-label="Sheet" copy=copied paste=pasted
      for row, r in values key=r
        row role="row"
          for v, c in row key=c
            text v role="gridcell" tabindex=stopAt(active, r, c) focus=entered(r, c) pointerdown=down(r, c)
```

`textToCells` reads text as upstream's does, character by character in effect: a quote opens a quoted value only at the start of a cell, two quotes inside one are a quote, and a newline that ends the text is not another row. Without loops it splits the text at its quotes and works out, for every quote, which of five states the reading is in, by composing the state changes of the pieces before it in doubling rounds, a list step a quote a round, so a paste of 800 rows of two cells, one of them quoted over two lines, 1,600 quotes in all, reads in one evaluation and one of 1,600 rows is past the budget ([ListHelpers](../knowledge/exact.md)). The supported input is text that holds neither U+F8FE nor U+F8FF, the private-use characters it marks cells and rows with; over a recorded corpus of texts of letters, tabs, newlines, carriage returns and quotes, and of copies of generated grids, both functions answer as upstream's do.

Not implemented in `textToCells`:

- text that holds U+F8FE or U+F8FF, which it marks cells and rows with

## Follow a dragged pointer

[drag.contract](drag.contract) follows the pointer that pressed an element, as upstream's `bindDrag` does while the pointer stays in the window, as a value the component keeps in state. On the element's `pointerdown`, keep `dragPress(x, y, pointerId, pointerType, threshold, checked)`, a `DragPointer`: where the press was, and `threshold`, how far the pointer moves along either axis before the drag starts, `dragThreshold()` (3 px, upstream's) or 0 to start at once; `checked` is true when the component decides at the start, as upstream's `onStart` does, so the first move past the threshold is `dragStarts(d, x, y)` and the component may let the drag go there. Exact gives the moves to the element that heard the press wherever the pointer goes in the window (docs/contract-grammar.md, Pointer): the first move of a frame at once, then the latest of the rest at the next frame, or before the lift when it comes first, so a frame can bring two reports where upstream's `onMove` brings one, the latest, at the frame ([DragHelpers](../knowledge/exact.md)); on each `pointermove` of the same pointer, `dragOwns(d, pointerId)`, `dragReaches(d, x, y)` says whether the drag has started or passes the threshold now, `dragMovementX` and `dragMovementY` the movement since the last report, and `dragFollowed(d, x, y)` is the `DragPointer` from then on, `dragged` once it has moved 3 px from the press, upstream's `isDrag`. A mouse move with no button held, `dragLost(pointerType, buttons)`, is a lift the page missed, which upstream also ends the drag at. While an element holds a pointer, Exact's web host hands it no other pointer's press, lift or cancel ([DragHelpers](../knowledge/exact.md)), so a second finger or a pointer of another kind leaves its drag alone, as upstream's drag session refuses them, and the splitter, which one element holds, needs nothing more. Where each part hears its own presses, as a list's rows do, another pointer's press or cancel on another part reaches the component, so it asks `dragTakes(drag, pointerId, pointerType)` at a press, true when nothing is held, for the pointer it holds, and for a new mouse or pen press, which upstream also takes as a missed lift, and ends a drag at a `pointercancel` only for `dragOwns`. The lift is `pointerup`; an end that is not a lift, a cancel, the window's `blur`, the pointer leaving the window or a lost capture, comes to `pointercancel` ([PointerEnds](../knowledge/exact.md)), so a drag binds both. Once the drag listens, `dragListens(d)`, Escape ends it as cancelled: while it does, the component renders a hidden button with `aria-keyshortcuts="Escape"`, as [Select with a rectangle](#select-with-a-rectangle) does, which takes the key wherever focus is, so nothing around it hears that Escape.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"

component Splitter
  props
    width: number
    onChange: action
  state drag: option<DragPointer> = none
  state draft = -1
  action down(e: PointerEvent)
    if e.button == 0 and drag == none
      drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
  action moved(e: PointerEvent)
    match drag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          lifted(e)
        else if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          drag = some(dragFollowed(d, e.clientX, e.clientY))
          draft = max(120, min(300, width + e.clientX - d.x))
      case none
        drag = none
  action lifted(e: PointerEvent)
    let kept = draft
    match drag
      case some(d)
        if dragOwns(d, e.pointerId)
          drag = none
          draft = -1
          if kept >= 0 and kept != width
            onChange(kept)
      case none
        drag = none
  action canceled()
    drag = none
    draft = -1
  action keyed(k: string, e: KeyboardEvent)
    if k == "ArrowLeft" or k == "ArrowRight"
      preventDefault()
      onChange(max(120, min(300, width + (k == "ArrowLeft" ? 0 - 10 : 10))))
  view
    row height=120 position="relative"
      column width=(draft >= 0 ? draft : width) testId="splitter-panel" aria-hidden=true background-color="-exact-fill"
      column id="splitter" testId="splitter" role="separator" aria-label="Sidebar width" aria-orientation="vertical" aria-valuenow=round(draft >= 0 ? draft : width) aria-valuemin=120 aria-valuemax=300 tabindex=0 width=8 align-self="stretch" background-color="-exact-separator" touch-action="none" user-select="none" pointerdown=down pointermove=moved pointerup=lifted pointercancel=canceled key=keyed
      if (match drag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=canceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

A press that ends where it began sends that element its `press` after a drag too, where upstream swallows the click a drag's release sends ([DragHelpers](../knowledge/exact.md)), so an element that both drags and presses guards its `press` as upstream's `swallowNextClick` does: at a lift after a drag it keeps `d.dragged`, which takes the click of that release, and a task `after(1, …)`, Exact's soonest timer, clears it; at Escape it keeps the pointer that dragged, `d.pointer`, and arms the guard only at that pointer's own `pointerup`, so a tap of another pointer goes through, a key such as Shift leaves the guard as it is, the click of that release is taken, and the same task clears a guard whose release sent no click, so a later click from a script or assistive technology goes through; its `pointerdown` and Enter or Space clear the guard too. The drag app's card does this, and its checks press it after a drag, after a drag that Escape cancelled, with Shift pressed before the release, with a finger's tap while the mouse is still held, with a script's click after a release away from the card and with the keyboard. The splitter follows a mouse, a touch and a pen, puts the width back on Escape after Tab has moved focus away and on the window's `blur` or the pointer leaving the window, asks for the width once at the lift and moves 10 px for each arrow. Its follow, start, end and cancel answer as upstream's `bindDrag` does over a recorded corpus of presses, moves, Escapes, lifts and cancels with thresholds of 0, 3, 4 and 10 px and with an `onStart` that accepts or refuses.

Not implemented in `bindDrag`:

- locking the pointer, `lock`, so a scrub goes on past the edge of the screen
- a mouse or pen drag that goes on after the pointer leaves the window
- one report a frame: Exact sends a frame's first move at once and the latest of the rest at the next frame or before the lift, so two moves and a lift in one frame report twice where upstream's `onMove` reports once
- a new touch taken as the lift of a touch drag that missed its own, where upstream takes a primary touch as one; Exact's `PointerEvent` says nothing of `isPrimary`, so `dragTakes` leaves a held touch to its finger and Exact's own ends of a touch, as a lost capture, come to `pointercancel`

## Reorder a list

[reorder.contract](reorder.contract) is upstream's `createReorder` as values: a list of keys the caller owns, a `ReorderDraft` the component keeps while an item moves, and pure steps. `reorderGrab(value, key, group, disabled, pointer)` picks up an item, `none` for one that isn't in the value or is disabled, with every key of `group` that isn't disabled gathered into one block where the item is, in list order: pass the selection when it holds the item, else `[key]`, as upstream's `group` does. The draft's `order` is the order to render while it moves, `keys` the keys that move, `pointer` whether a pointer drags it, `moved` whether a move has changed its order and `base` the value it was taken from. `reorderTo(draft, index)` moves the block to `index` among the other items. `reorderKey(draft, key, modified, orientation, rtl, columns)` says what a key does, as upstream's `keydown` does: `kind` is `"pass"` for a key the roving focus takes, `"grab"` for Space or Enter on an item nothing holds, then `"move"` to `index` for the arrows, Home and End (Left and Right in a horizontal list, swapped right to left, and a row of `columns` for Up and Down in a grid, where a row past either end stays), `"drop"` for Space or Enter, `"cancel"` for Escape, `"tab"` for Tab, which puts the item back and lets focus move on, and `"stay"` for every other key, which nothing else hears while an item is up; `prevent` says whether to prevent the key. `reorderColumns(tops)` counts a grid's columns from its items' tops. For a pointer, `reorderIndexAt(rects, x, y, orientation, rtl)` is where the block goes among the other items, `ReorderRect`s read with `frame()`: after every item whose middle it has passed, or in a grid after every row above it and the passed middles on its row. `reorderCurrent(draft, value)` and `reorderOrder(draft, value)` hold the draft against the caller's value: one that changed mid-move takes the item from it again, keeps a moved item where the user put it among the owner's items, and lets go when the item is gone, as upstream's draft follows its value. `reorderMove(value, key, index)` is a move from code, such as Move to top, `none` where nothing would change. `reorderPlaces(value, order)` is where each key of `value` stands in `order`, for drawing an order without moving the elements, as a pointer's drag below does. `reorderSaid(type, key, label, order, count)` is the `ReorderMessage` for a pickup, a move, a drop or a return, and `reorderMessage(message)` upstream's English text for it; a caller with its own words writes them from the record, as upstream's `message` does.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragStarts, dragTakes, dragThreshold from "exact-ui-sdk/drag"
use ReorderDraft, ReorderRect, reorderColumns, reorderCurrent, reorderGrab, reorderHas, reorderIndexAt, reorderKey, reorderMarks, reorderMessage, reorderNumberAt, reorderOrder, reorderPlaces, reorderSaid, reorderTo from "exact-ui-sdk/reorder"
use RovingItem, rovingKey, rovingStop from "exact-ui-sdk/roving"

shape SortableRun
  order: string[]
  moving: string
  stop: string
  picked: string
  off: string

fn sortableId(id: string, key: string): string = `${id}-${encodeURIComponent(key)}`
fn sortableGroup(group: string[], key: string): string[] = group.includes(key) ? group : [key]
fn sortableShown(draft: option<ReorderDraft>, settling: option<ReorderDraft>, value: string[], before: string[]): string[] = match settling { case some(s) => (draft == none and value == before ? s.order : reorderOrder(draft, value)), case none => reorderOrder(draft, value) }
fn sortableRun(order: string[], draft: option<ReorderDraft>, focused: string, group: string[], disabled: string[]): SortableRun = SortableRun(order=order, moving=(match draft { case some(d) => reorderMarks(d.keys), case none => "" }), stop=rovingStop(order.map(k => RovingItem(key=k, disabled=false, focusable=true, preferred=false)), focused), picked=reorderMarks(group), off=reorderMarks(disabled))

component Sortable
  props
    id: string
    label: string
    value: string[]
    orientation: enum<"vertical", "horizontal", "grid">
    direction: enum<"ltr", "rtl">
    group: string[]
    disabled: string[]
    checkable: bool
    onChange: action
    onCheck: action
    onSay: action
  state draft: option<ReorderDraft> = none
  state settling: option<ReorderDraft> = none
  state before: string[] = []
  state drag: option<DragPointer> = none
  state pressed: option<ReorderDraft> = none
  state dragKey = ""
  state focused = ""
  state startX = 0
  state startY = 0
  state lastX = 0
  state lastY = 0
  state dx = 0
  state dy = 0
  action say(type: enum<"grab", "move", "drop", "cancel">, d: ReorderDraft, order: string[])
    onSay(reorderMessage(reorderSaid(type, d.key, d.key, order, d.keys.length)))
  action dropped(d: ReorderDraft, reason: string)
    draft = none
    drag = none
    dx = 0
    dy = 0
    if d.order == value
      say("drop", d, d.order)
    else
      settling = some(d)
      before = value
      onChange(d.order, reason)
  action settled()
    match settling
      case some(s)
        settling = none
        if value != before
          say("drop", s, s.order)
        else
          say("cancel", s, value)
      case none
        settling = none
  action canceled(d: ReorderDraft)
    draft = none
    drag = none
    dx = 0
    dy = 0
    say("cancel", d, value)
  action moveTo(d: ReorderDraft, index: number)
    let next = reorderTo(d, index)
    draft = some(next)
    if next.order != d.order
      say("move", next, next.order)
  action keyed(k: string, name: string, e: KeyboardEvent)
    let cur = reorderCurrent(draft, value)
    let order = reorderOrder(draft, value)
    let r = reorderKey(cur, name, e.altKey or e.ctrlKey or e.metaKey, orientation, direction == "rtl", (orientation == "grid" ? reorderColumns(order.map(x => frame(sortableId(id, x)).y)) : 1))
    if r.prevent
      preventDefault()
    if r.kind == "pass"
      let to = rovingKey(order.map(x => RovingItem(key=x, disabled=false, focusable=true, preferred=false)), k, name, (orientation == "vertical" ? "vertical" : "horizontal"), direction == "rtl", false, e.altKey, e.ctrlKey or e.metaKey)
      if to != ""
        preventDefault()
        focused = to
        focus(sortableId(id, to))
    else if r.kind == "grab"
      match reorderGrab(value, k, sortableGroup(group, k), disabled, false)
        case some(g)
          preventDefault()
          draft = some(g)
          say("grab", g, g.order)
        case none
          draft = none
    else
      match cur
        case some(d)
          if r.kind == "move"
            moveTo(d, r.index)
            focus(sortableId(id, d.key))
          else if r.kind == "drop"
            dropped(d, "move-key")
            focus(sortableId(id, d.key))
          else if r.kind == "cancel"
            stopPropagation()
            canceled(d)
            focus(sortableId(id, d.key))
          else if r.kind == "tab"
            canceled(d)
        case none
          draft = none
  action down(k: string, e: PointerEvent)
    let cur = reorderCurrent(draft, value)
    let started = match drag { case some(p) => p.started, case none => false }
    if e.button == 0 and dragTakes(drag, e.pointerId, e.pointerType) and reorderOrder(draft, value).includes(k)
      if cur == none or started
        let at = frame(sortableId(id, k))
        match cur
          case some(d)
            say("cancel", d, value)
          case none
            dragKey = k
        draft = none
        dx = 0
        dy = 0
        drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), true))
        pressed = reorderGrab(value, k, sortableGroup(group, k), disabled, true)
        dragKey = k
        startX = at.x
        startY = at.y
      else
        drag = none
  action track(d: ReorderDraft, p: DragPointer, x: number, y: number, first: bool)
    let marks = reorderMarks(d.keys)
    let rects = d.order.filter(k => not reorderHas(marks, k)).map(k => frame(sortableId(id, k))).map(g => ReorderRect(left=g.x, top=g.y, right=g.x + g.width, bottom=g.y + g.height))
    let at = frame(sortableId(id, d.key))
    let next = reorderTo(d, reorderIndexAt(rects, x, y, orientation, direction == "rtl"))
    drag = some(dragFollowed(p, x, y))
    lastX = x
    lastY = y
    dx = x - p.x - (at.x - dx - startX)
    dy = y - p.y - (at.y - dy - startY)
    draft = some(next)
    if next.order != d.order
      say("move", next, next.order)
    else if first
      say("grab", d, d.order)
  action moved(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId) and dragLost(e.pointerType, e.buttons)
          lifted(k, e)
        else if dragOwns(p, e.pointerId) and dragStarts(p, e.clientX, e.clientY)
          match reorderCurrent(pressed, value)
            case some(g)
              track(g, p, e.clientX, e.clientY, true)
            case none
              drag = none
        else if dragOwns(p, e.pointerId) and dragReaches(p, e.clientX, e.clientY)
          match reorderCurrent(draft, value)
            case some(d)
              track(d, p, e.clientX, e.clientY, false)
            case none
              drag = some(dragFollowed(p, e.clientX, e.clientY))
      case none
        drag = none
  action placed()
    match drag
      case some(p)
        let at = frame(sortableId(id, dragKey))
        dx = lastX - p.x - (at.x - dx - startX)
        dy = lastY - p.y - (at.y - dy - startY)
      case none
        drag = none
  action lifted(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          drag = none
          dx = 0
          dy = 0
          match reorderCurrent(draft, value)
            case some(d)
              if p.started
                dropped(d, "drag")
            case none
              drag = none
      case none
        drag = none
  action ended(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          escaped()
      case none
        drag = none
  action escaped()
    match drag
      case some(p)
        drag = none
        dx = 0
        dy = 0
        match reorderCurrent(draft, value)
          case some(d)
            if p.started
              canceled(d)
          case none
            drag = none
      case none
        drag = none
  action rebased()
    let gone = drag != none and not value.includes(dragKey)
    draft = reorderCurrent(draft, value)
    pressed = (drag != none and not gone ? reorderCurrent(pressed, value) : none)
    if gone
      drag = none
      dx = 0
      dy = 0
  action held(e: PointerEvent)
    stopPropagation()
  action kept(name: string, e: KeyboardEvent)
    if name == " "
      stopPropagation()
  action checked(k: string, on: bool)
    onCheck(k, on)
  action focusedOn(k: string)
    focused = k
  task settle when settling != none
    after(1, settled)
  task rebase key=value.join("\u{1f}")
    change(rebased)
  task place key=reorderOrder(draft, value).join("\u{1f}")
    change(placed)
  view
    column gap=4
      text label id=`${id}-label`
      text "Press Space or Enter to pick an item up, the arrows to move it, Space or Enter to drop it and Escape to put it back." id=`${id}-help` font-size="-exact-footnote"
      for run in [sortableRun(sortableShown(draft, settling, value, before), draft, focused, group, disabled)] key=0
        for places in [(drag != none ? reorderPlaces(value, run.order) : [])] key=0
          row id=id testId=id role="listbox" aria-labelledby=`${id}-label` aria-orientation=(orientation == "vertical" ? "vertical" : "horizontal") direction=direction flex-direction=(orientation == "vertical" ? "column" : "row") flex-wrap=(orientation == "grid" ? "wrap" : "nowrap") gap=4
            for k, i in (drag != none ? value : run.order) key=k
              row id=sortableId(id, k) testId=sortableId(id, k) role="option" order=(drag != none ? reorderNumberAt(places, i) : i) aria-selected=reorderHas(run.moving, k) aria-disabled=reorderHas(run.off, k) aria-describedby=`${id}-help` tabindex=(k == run.stop ? 0 : -1) gap=8 align-items="center" padding=8 min-width="min(8rem, 100%)" box-sizing="border-box" border="1px solid -exact-separator" background-color=(reorderHas(run.moving, k) ? "-exact-fill" : "-exact-background") position="relative" z-index=(drag != none and k == dragKey ? 1 : 0) translate=(drag != none and k == dragKey ? `${dx}px ${dy}px` : "0px 0px") touch-action="none" user-select="none" key=keyed(k) focus=focusedOn(k) pointerdown=down(k) pointermove=moved(k) pointerup=lifted(k) pointercancel=ended(k)
                if checkable
                  input type="checkbox" aria-label=`Check ${k}` checked=reorderHas(run.picked, k) change=checked(k) pointerdown=held key=kept
                text k
      if (match drag { case some(p) => dragListens(p), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=escaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

The items are a `listbox` of `option`s with `aria-selected` on the moving ones and a help text each describes, which upstream's demo also uses; the roving focus moves with the arrows until an item is picked up, the moved item keeps focus, which Exact keeps on a keyed element its `for` moves, and Sortable focuses it again after a move, a drop and Escape, as upstream's `keepFocus` does. Each item holds the pointer it pressed, and Exact ends a drag as cancelled once a touch's capture is lost, which a row the `for` moves in the document loses ([DragHelpers](../knowledge/exact.md)), so while a pointer drags, Sortable keeps its rows in the value's order and draws them in the draft's with `order`, from `reorderPlaces`, and its moves follow the pointer while the list reorders around it; the keyboard's moves, which hold no pointer, move the rows themselves. During a pointer drag assistive technology reads the rows in the value's order, where upstream renders the draft's, since Exact carries no `aria-posinset` (`lower-unknown-attr`); the announcements say where the item is. `frame()` reads each other item as drawn, and the dragged item's `translate` keeps it under the pointer, worked out again by a `change` task once the new order renders, as upstream's `--drag-x` and `--drag-y` are. A checkbox inside an item stops its `pointerdown` and its Space, so its press and Space check it without picking the item up, where upstream's handlers skip a press or key something already prevented and its group demo's checkbox takes no focus. Escape during a drag puts the item back wherever focus is, as do a `pointercancel` of the pointer it holds, the window's `blur` and the pointer leaving the window; an owner's value without the held item ends the drag, and with it the Escape shortcut, and a second finger or a mouse press during a touch drag leaves the drag to the finger. Sortable picks the item up, with the selection it gathers, at the press, so the move that starts a drag only finds its place, which reads one `frame()` an item and takes about 9 list steps an item in one evaluation ([EvaluationBudget](../knowledge/exact.md)): a pointer drag near the top of the list worked at 7,250 items, with one item or two selected, and was refused at 7,500, and a drag further down takes up to two more steps an item; the keyboard worked at 16,250 items, and at 13,000 with two selected. Membership in the moving keys, the selection and the disabled keys is one text each, every key encoded with `encodeURIComponent`, searched with `includes`, which takes no list steps. The supported input is up to 6,000 items whose keys each appear once and are well-formed text, laid out vertically, in a row or in a grid that wraps; the reorder app checks a pointer drag of one item and of two selected, and the keyboard, at 6,000. Sortable's picks, moves, drops, returns and announcements answer as upstream's `createReorder` does over a recorded corpus of sessions of keys, staged calls, moves from code, owner changes and pointer drags over vertical, horizontal and grid layouts, right to left included, with groups, disabled items and refused changes. After each step the corpus keeps the announcement upstream's live region reads, the step's last, since upstream's `announce` replaces a text still waiting at the same priority, so a drag's first move that already reorders is heard as the move alone, as Sortable says it. The corpus calls upstream's `grab`, `moveTo`, `drop` and `cancel` directly, which Sortable has no surface for, so the reorder app replays it through pure functions that take Sortable's steps in Sortable's order, and its own checks drive Sortable, a first move that already reorders included.

### Keep a dropped order until the caller's value arrives

Upstream's `settleDraft` keeps a dropped draft on screen until the owner's new value arrives or a task passes, so a controlled list never shows its old order between the drop and its new value. Sortable keeps the dropped draft in `settling`, with the value from before the drop, and shows its order while the value is still that one, so a caller that sets its value in its change callback, which lands in the same commit as the drop ([ActionWrites](../knowledge/exact.md)), and one that sets it after that commit, from a keyed `change` task, both show the dropped order throughout, as the reorder app checks with a MutationObserver; a caller whose value drops an item as well shows the new value at once. A task `after(1, …)`, Exact's soonest timer, settles it, as upstream's task does: it announces the drop when the value changed, and when the caller kept its old value it shows that value again and announces that the item moved back; a value later than that task, such as one set 50 ms on, shows the old order until it lands and is announced as a return, as upstream's draft gives way a task after the drop. Upstream announces a drop that the owner keeps out of by holding its old value as a drop, and a cancel only for a change cancelled in its callback; Sortable, which can't tell the two apart, says the item moved back for both.

Not implemented in `createReorder`:

- items read from a slot's parts, where the caller lists its keys, which items are disabled and the boxes `frame()` reads
- the rows in the draft's order for assistive technology during a pointer drag, where Sortable keeps them in the value's order, drawn in the draft's, so the pressed row keeps its pointer
- a mouse or pen drag that goes on after the pointer leaves the window
- a copy of the item dragged above the page, `preview`, and scrolling near a scroller's edge during a drag, `createAutoScroll`, which a caller adds as [Drag a copy of an item](#drag-a-copy-of-an-item) and [Scroll while dragging](#scroll-while-dragging) show

## Reorder a tree

[tree-reorder.contract](tree-reorder.contract) is upstream's `createTreeReorder` over an outline of `TreeReorderRow`s, `treeReorderRow(key, depth)` with the depth from 0, in reading order, a row's children the deeper rows after it. `treeReorderGrab(rows, key, disabled, pointer)` picks up a row with every row under it, `treeReorderPlace(draft, slot, depth, hidden, maxDepth)` moves the block to `slot` among the other rows on screen, the rows `hidden` under closed branches skipped, as near `depth` as the rows around allow: no deeper than a child of the row above, and no shallower than the row below, which would adopt it, nor past `maxDepth` with the rows under it (-1 for no limit). `treeReorderKey(draft, key, modified, rtl, hidden, aim)` says what a key does, as upstream's `keydown`: Up and Down to the next slot at the depth the keyboard aims for, `aim`, which is where the row started or where Left and Right last put it (`aims` says to update it to `treeReorderAim(next)`), so a pass through a deeper branch comes back out; Left and Right a level out and in, swapped right to left; Home and End; Space, Enter, Escape and Tab as a list's. A drag's slot is `reorderDropIndex` of the other rows' middles, and `treeReorderSideways(startDepth, dx, rtl, indent)` its depth, a level for every `indent` it goes sideways. `treeReorderCurrent(draft, rows, maxDepth)` and `treeReorderRows` hold the draft against the owner's rows, and `treeReorderRebase(draft, rows, maxDepth)` is that hold done now, which upstream does after every move too. `treeReorderMove(rows, key, before, depth, maxDepth)` is a move from code before the row `before` (`none` for the end), `treeReorderParent` and `treeReorderPosition` the new parent and place a change reports, `treeReorderPlaceOf(rows, index)` upstream's `placeOf`, `treeReorderEnd(rows, index)` the row past a row's branch, as `subtreeEnd` is for a [Tree](#browse-items-in-a-tree)'s outline, and `treeReorderSaid(type, key, rows)` the `TreeReorderMessage`, with keys as names, that `treeReorderMessage` reads in upstream's English; a caller with other names writes them into the record first.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragStarts, dragTakes, dragThreshold from "exact-ui-sdk/drag"
use reorderDropIndex, reorderHas, reorderMarks, reorderNumberAt, reorderPlaces from "exact-ui-sdk/reorder"
use TreeReorderDraft, TreeReorderMessage, TreeReorderRow, treeReorderAim, treeReorderCurrent, treeReorderGrab, treeReorderIndex, treeReorderKey, treeReorderMessage, treeReorderParent, treeReorderPlace, treeReorderPosition, treeReorderRebase, treeReorderRows, treeReorderSaid, treeReorderSideways, treeReorderSlots from "exact-ui-sdk/tree-reorder"
use RovingItem, rovingKey, rovingStop from "exact-ui-sdk/roving"

shape OutlineRun
  rows: TreeReorderRow[]
  moving: string
  stop: string

shape OutlinePlaced
  rows: TreeReorderRow[]
  places: number[]

fn outlineId(id: string, key: string): string = `${id}-${encodeURIComponent(key)}`
fn outlineSay(m: option<TreeReorderMessage>): string = match m { case some(x) => treeReorderMessage(x), case none => "" }
fn outlineRun(rows: TreeReorderRow[], hidden: string, draft: option<TreeReorderDraft>, focused: string): OutlineRun = OutlineRun(rows=rows.filter(r => not reorderHas(hidden, r.key)), moving=(match draft { case some(d) => reorderMarks(d.keys), case none => "" }), stop=rovingStop(rows.filter(r => not reorderHas(hidden, r.key)).map(r => RovingItem(key=r.key, disabled=false, focusable=true, preferred=false)), focused))
fn outlineShown(draft: option<TreeReorderDraft>, settling: option<TreeReorderDraft>, rows: TreeReorderRow[], before: TreeReorderRow[], maxDepth: number): TreeReorderRow[] = match settling { case some(s) => (draft == none and rows == before ? s.rows : treeReorderRows(draft, rows, maxDepth)), case none => treeReorderRows(draft, rows, maxDepth) }
fn outlinePlacedIn(shown: TreeReorderRow[], places: number[]): OutlinePlaced = OutlinePlaced(rows=places.map(p => match shown.at(p) { case some(r) => r, case none => TreeReorderRow(key="", depth=0) }), places=places)
fn outlinePlaced(held: bool, rows: TreeReorderRow[], hidden: string, shown: TreeReorderRow[]): OutlinePlaced = held ? outlinePlacedIn(shown, reorderPlaces(rows.filter(r => not reorderHas(hidden, r.key)).map(r => r.key), shown.map(r => r.key))) : OutlinePlaced(rows=shown, places=[])

component Outline
  props
    id: string
    label: string
    rows: TreeReorderRow[]
    hidden: string[]
    maxDepth: number
    disabled: string[]
    direction: enum<"ltr", "rtl">
    onChange: action
    onSay: action
  state draft: option<TreeReorderDraft> = none
  state settling: option<TreeReorderDraft> = none
  state before: TreeReorderRow[] = []
  state drag: option<DragPointer> = none
  state dragKey = ""
  state startDepth = 0
  state aim = 0
  state focused = ""
  action say(type: enum<"grab", "move", "drop", "cancel">, key: string, shown: TreeReorderRow[])
    onSay(outlineSay(treeReorderSaid(type, key, shown)))
  action dropped(d: TreeReorderDraft, reason: string)
    draft = none
    drag = none
    if d.rows == rows
      say("drop", d.key, d.rows)
    else
      settling = some(d)
      before = rows
      onChange(d.rows, reason, d.key, treeReorderParent(d.rows, d.key), treeReorderPosition(d.rows, d.key))
  action settled()
    match settling
      case some(s)
        settling = none
        if rows != before
          say("drop", s.key, s.rows)
        else
          say("cancel", s.key, rows)
      case none
        settling = none
  action canceled(d: TreeReorderDraft)
    draft = none
    drag = none
    say("cancel", d.key, rows)
  action keyed(k: string, name: string, e: KeyboardEvent)
    let cur = treeReorderCurrent(draft, rows, maxDepth)
    let step = treeReorderKey(cur, name, e.altKey or e.ctrlKey or e.metaKey, direction == "rtl", hidden, aim)
    if step.kind == "pass"
      let shown = rows.filter(r => not hidden.includes(r.key))
      let to = rovingKey(shown.map(r => RovingItem(key=r.key, disabled=false, focusable=true, preferred=false)), k, name, "vertical", false, false, e.altKey, e.ctrlKey or e.metaKey)
      if to != ""
        preventDefault()
        focused = to
        focus(outlineId(id, to))
    else if step.kind == "grab"
      match treeReorderGrab(rows, k, disabled, false)
        case some(g)
          preventDefault()
          draft = some(g)
          aim = treeReorderAim(g)
          say("grab", g.key, g.rows)
        case none
          draft = none
    else
      match cur
        case some(d)
          if step.kind == "place"
            preventDefault()
            let next = treeReorderPlace(d, step.slot, step.depth, hidden, maxDepth)
            draft = (next.rows != d.rows ? treeReorderRebase(next, rows, maxDepth) : some(next))
            if next.rows != d.rows
              say("move", next.key, next.rows)
              if step.aims
                aim = treeReorderAim(next)
            focus(outlineId(id, d.key))
          else if step.kind == "drop"
            preventDefault()
            dropped(d, "move-key")
            focus(outlineId(id, d.key))
          else if step.kind == "cancel"
            preventDefault()
            stopPropagation()
            canceled(d)
            focus(outlineId(id, d.key))
          else if step.kind == "tab"
            canceled(d)
        case none
          draft = none
  action down(k: string, e: PointerEvent)
    let cur = treeReorderCurrent(draft, rows, maxDepth)
    let started = match drag { case some(p) => p.started, case none => false }
    if e.button == 0 and dragTakes(drag, e.pointerId, e.pointerType)
      if cur == none or started
        match cur
          case some(d)
            say("cancel", d.key, rows)
          case none
            dragKey = k
        draft = none
        drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), true))
        dragKey = k
      else
        drag = none
  action track(d: TreeReorderDraft, p: DragPointer, x: number, y: number, first: bool, from: number)
    let middles = treeReorderSlots(d, hidden).others.map(r => frame(outlineId(id, r.key))).map(g => g.y + g.height / 2)
    let next = treeReorderPlace(d, reorderDropIndex(middles, y, false), treeReorderSideways(from, x - p.x, direction == "rtl", 24), hidden, maxDepth)
    drag = some(dragFollowed(p, x, y))
    draft = (next.rows != d.rows ? treeReorderRebase(next, rows, maxDepth) : some(next))
    if next.rows != d.rows
      say("move", next.key, next.rows)
    else if first
      say("grab", d.key, d.rows)
  action moved(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId) and dragLost(e.pointerType, e.buttons)
          lifted(k, e)
        else if dragOwns(p, e.pointerId) and dragStarts(p, e.clientX, e.clientY)
          match treeReorderGrab(rows, dragKey, disabled, true)
            case some(g)
              startDepth = treeReorderAim(g)
              aim = treeReorderAim(g)
              track(g, p, e.clientX, e.clientY, true, treeReorderAim(g))
            case none
              drag = none
        else if dragOwns(p, e.pointerId) and dragReaches(p, e.clientX, e.clientY)
          match treeReorderCurrent(draft, rows, maxDepth)
            case some(d)
              track(d, p, e.clientX, e.clientY, false, startDepth)
            case none
              drag = some(dragFollowed(p, e.clientX, e.clientY))
      case none
        drag = none
  action lifted(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          drag = none
          match treeReorderCurrent(draft, rows, maxDepth)
            case some(d)
              if p.started
                dropped(d, "drag")
            case none
              drag = none
      case none
        drag = none
  action ended(k: string, e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          escaped()
      case none
        drag = none
  action escaped()
    match drag
      case some(p)
        drag = none
        match treeReorderCurrent(draft, rows, maxDepth)
          case some(d)
            if p.started
              canceled(d)
          case none
            drag = none
      case none
        drag = none
  action rebased()
    let gone = drag != none and treeReorderIndex(rows, dragKey) < 0
    draft = treeReorderCurrent(draft, rows, maxDepth)
    if gone
      drag = none
  action focusedOn(k: string)
    focused = k
  task settle when settling != none
    after(1, settled)
  task rebase key=rows.map(r => `${r.key}:${r.depth}`).join("\u{1f}")
    change(rebased)
  view
    column gap=4
      text label id=`${id}-label`
      text "Press Space or Enter to pick a row up with its children, Up and Down to move it, Left and Right to change its level, Space or Enter to drop it and Escape to put it back." id=`${id}-help` font-size="-exact-footnote"
      for run in [outlineRun(outlineShown(draft, settling, rows, before, maxDepth), reorderMarks(hidden), draft, focused)] key=0
        for placed in [outlinePlaced(drag != none, rows, reorderMarks(hidden), run.rows)] key=0
          column id=id testId=id role="tree" aria-labelledby=`${id}-label` direction=direction gap=2
            for r, i in placed.rows key=r.key
              row id=outlineId(id, r.key) testId=outlineId(id, r.key) role="treeitem" order=(drag != none ? reorderNumberAt(placed.places, i) : i) aria-level=r.depth + 1 aria-selected=reorderHas(run.moving, r.key) aria-disabled=disabled.includes(r.key) aria-describedby=`${id}-help` tabindex=(r.key == run.stop ? 0 : -1) padding-top=4 padding-bottom=4 padding-left=(direction == "rtl" ? 8 : 8 + r.depth * 24) padding-right=(direction == "rtl" ? 8 + r.depth * 24 : 8) background-color=(reorderHas(run.moving, r.key) ? "-exact-fill" : "-exact-background") touch-action="none" user-select="none" key=keyed(r.key) focus=focusedOn(r.key) pointerdown=down(r.key) pointermove=moved(r.key) pointerup=lifted(r.key) pointercancel=ended(r.key)
                text r.key
      if (match drag { case some(p) => dragListens(p), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=escaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

The rows are `treeitem`s of a `tree`, with `aria-level`, `aria-selected` on the moving block and the roving focus of a list; Exact's host gives a tree no keys of its own ([MenubarTree](../knowledge/exact.md)). The change Outline asks for carries the reason, the row that moved, its new parent (`none` at the top) and its place among the parent's children, as upstream's details do, and the drop is announced once its value answers, as [Sortable's](#keep-a-dropped-order-until-the-callers-value-arrives) is. With a maximum depth, a row held at the top by the limit above a deeper row adopts that row, as upstream's range allows, and upstream's hold after the move then takes the row back from a later move that would carry the adopted row away; Outline does the same, so its rows answer as upstream's. Its steps search the outline several times a move, between 44 and 65 list steps a row in one evaluation, so a keyboard move and a drag hold 1,000 rows and are refused at 1,500, which the tree-reorder app checks at 1,000. While a pointer drags, Outline keeps its rows in the value's order and draws them in the draft's with `order`, as [Sortable](#reorder-a-list) does, so a touch keeps its row through a fast move; a value without the held row ends the drag, and with it the Escape shortcut, and a second finger or a mouse press during a touch drag leaves it to the finger. The supported input is up to 1,000 rows whose keys each appear once and are well-formed text, with depths from 0 that grow by at most one from each row to the next; its picks, places, drops, returns and announcements answer as upstream's `createTreeReorder` does over a recorded corpus of sessions with closed branches, maximum depths, right to left, a row that can't be picked up, owner changes, moves from code and pointer drags, which the tree-reorder app replays as [Sortable's](#reorder-a-list) is, with the announcement the live region reads.

Not implemented in `createTreeReorder`:

- rows read from the rendered elements, where the caller lists the rows it doesn't render under closed branches
- the rows in the draft's order for assistive technology during a pointer drag, where Outline keeps them in the value's order, drawn in the draft's, so the pressed row keeps its pointer
- a mouse or pen drag that goes on after the pointer leaves the window
- a copy of the row dragged above the page, `preview`, and scrolling near a scroller's edge, `createAutoScroll`, which a caller adds as [Drag a copy of an item](#drag-a-copy-of-an-item) and [Scroll while dragging](#scroll-while-dragging) show

## Move items between lists

[transfer.contract](transfer.contract) is upstream's `createTransfer` over `TransferList`s, `transferList(key, items)` each, in the order Left and Right go through them, every item key in one list. `transferGrab(lists, key, disabled, pointer)` picks up an item, `transferMoveTo(draft, list, index, accepting)` moves it to `index` in `list` when the list is the one it is in or among `accepting`, the lists that take it now, which the caller works out from its own rule, as upstream's `accepts` answers, `none` where nothing would change. `transferKey(draft, key, modified, rtl, order, accepting)` says what a key does: Up, Down, Home and End within the list, Left and Right to the next list in `order` that takes it at about the same place, swapped right to left, and Space, Enter, Escape and Tab as a list's. `transferListAt(rects, x, y)` is the list under a pointer, or the nearest one across. `transferCurrent(draft, lists, accepting)` and `transferLists` hold the draft against the owner's lists: a card the owner deletes, or a list it fills so that it no longer takes the card, ends the move. `transferMove(lists, key, list, index, accepts)` is a move from code, into a list the lists lack too, which it adds after them, as upstream's `move` does, `transferTo` and `transferIndex` the list and place a drop reports, and `transferSaid(type, key, lists)` the `TransferMessage`, with keys as names, that `transferMessage` reads in upstream's English.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragStarts, dragThreshold from "exact-ui-sdk/drag"
use reorderDropIndex from "exact-ui-sdk/reorder"
use TransferDraft, TransferList, TransferRect, transferCurrent, transferGrab, transferIn, transferIndex, transferInserted, transferItems, transferKey, transferListAt, transferListWith, transferLists, transferMessage, transferMoveTo, transferSaid, transferTo from "exact-ui-sdk/transfer"

fn boardId(id: string, key: string): string = `${id}-${encodeURIComponent(key)}`
fn boardAccepting(lists: TransferList[], key: string, limited: string[], limit: number): string[] = lists.filter(l => not limited.includes(l.key) or l.items.filter(k => k != key).length < limit).map(l => l.key)
shape BoardCard
  key: string
  card: string
  ghost: bool
  source: bool

fn boardCardsOf(l: TransferList, key: string, from: string, original: TransferList[]): BoardCard[] = l.key == from and not l.items.includes(key) ? transferInserted(l.items, key, transferItems(original, from).indexOf(key)).map(k => BoardCard(key=k, card=k, ghost=false, source=(k == key))) : l.items.map(k => BoardCard(key=(l.key != from and k == key ? `${k}\u{1f}` : k), card=k, ghost=(l.key != from and k == key), source=false))
fn boardCards(l: TransferList, dragging: bool, key: string, from: string, original: TransferList[]): BoardCard[] = dragging ? boardCardsOf(l, key, from, original) : l.items.map(k => BoardCard(key=k, card=k, ghost=false, source=false))
fn boardShown(draft: option<TransferDraft>, settling: option<TransferDraft>, lists: TransferList[], before: TransferList[], accepting: string[]): TransferList[] = match settling { case some(s) => (draft == none and lists == before ? s.lists : transferLists(draft, lists, accepting)), case none => transferLists(draft, lists, accepting) }
fn boardAcceptingFor(draft: option<TransferDraft>, value: TransferList[], limited: string[], limit: number): string[] = match draft { case some(d) => boardAccepting(value, d.key, limited, limit), case none => [] }

component Board
  props
    id: string
    label: string
    lists: TransferList[]
    limited: string[]
    limit: number
    disabled: string[]
    direction: enum<"ltr", "rtl">
    onChange: action
    onDone: action
    onSay: action
  state draft: option<TransferDraft> = none
  state settling: option<TransferDraft> = none
  state before: TransferList[] = []
  state drag: option<DragPointer> = none
  state dragKey = ""
  state focusedHandle = false
  state refocus = false
  state startX = 0
  state startY = 0
  state width = 0
  state lastX = 0
  state lastY = 0
  action say(type: enum<"grab", "move", "drop", "cancel">, key: string, shown: TransferList[])
    onSay(transferMessage(transferSaid(type, key, shown)))
  action dropped(d: TransferDraft, reason: string)
    draft = none
    drag = none
    hidePopover(`${id}-copy`)
    if d.lists == lists
      say("drop", d.key, d.lists)
    else
      settling = some(d)
      before = lists
      refocus = not d.pointer or focusedHandle
      onChange(d.lists, reason, d.key, d.from, transferTo(d), transferIndex(d))
  action settled()
    match settling
      case some(s)
        settling = none
        if lists != before
          say("drop", s.key, s.lists)
        else
          say("cancel", s.key, lists)
          if refocus
            focus(`${boardId(id, s.key)}-handle`)
      case none
        settling = none
  action canceled(d: TransferDraft)
    draft = none
    drag = none
    hidePopover(`${id}-copy`)
    say("cancel", d.key, lists)
  action keyed(k: string, name: string, e: KeyboardEvent)
    let cur = transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
    let step = transferKey(cur, name, e.altKey or e.ctrlKey or e.metaKey, direction == "rtl", lists.map(l => l.key), (match cur { case some(d) => boardAccepting(lists, d.key, limited, limit), case none => [] }))
    if step.prevent
      preventDefault()
    if step.kind == "grab"
      match transferGrab(lists, k, disabled, false)
        case some(g)
          preventDefault()
          draft = some(g)
          say("grab", g.key, g.lists)
        case none
          draft = none
    else
      match cur
        case some(d)
          if step.kind == "move"
            match transferMoveTo(d, step.list, step.index, boardAccepting(lists, d.key, limited, limit))
              case some(next)
                draft = some(next)
                say("move", next.key, next.lists)
              case none
                draft = some(d)
            focus(`${boardId(id, d.key)}-handle`)
          else if step.kind == "drop"
            dropped(d, "move-key")
            focus(`${boardId(id, d.key)}-handle`)
          else if step.kind == "cancel"
            stopPropagation()
            canceled(d)
            focus(`${boardId(id, d.key)}-handle`)
          else if step.kind == "tab"
            canceled(d)
        case none
          draft = none
  action down(e: PointerEvent)
    let cur = transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
    let started = match drag { case some(p) => p.started, case none => false }
    let hit = match elementFromPoint(e.clientX, e.clientY) { case some(h) => h, case none => "" }
    let k = match lists.map(l => l.items).flat().filter(c => `${boardId(id, c)}-handle` == hit).at(0) { case some(c) => c, case none => "" }
    if e.button == 0 and k != ""
      if cur == none or started
        let at = frame(boardId(id, k))
        match cur
          case some(d)
            say("cancel", d.key, lists)
          case none
            dragKey = k
        draft = none
        drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), true))
        dragKey = k
        startX = at.x
        startY = at.y
        width = at.width
      else
        drag = none
  action track(d: TransferDraft, p: DragPointer, x: number, y: number, first: bool)
    let rects = lists.map(l => frame(`${id}-list-${encodeURIComponent(l.key)}`)).map((g, i) => TransferRect(list=(match lists.at(i) { case some(l) => l.key, case none => "" }), left=g.x, top=g.y, right=g.x + g.width, bottom=g.y + g.height))
    let list = match transferListAt(rects, x, y) { case some(l) => l, case none => transferIn(d) }
    let middles = transferItems(d.lists, list).filter(k => k != d.key).map(k => frame(boardId(id, k))).map(g => g.y + g.height / 2)
    let next = transferMoveTo(d, list, reorderDropIndex(middles, y, false), boardAccepting(lists, d.key, limited, limit))
    drag = some(dragFollowed(p, x, y))
    lastX = x
    lastY = y
    match next
      case some(n)
        draft = some(n)
        say("move", n.key, n.lists)
      case none
        draft = some(d)
        if first
          say("grab", d.key, d.lists)
  action moved(e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId) and dragLost(e.pointerType, e.buttons)
          lifted(e)
        else if dragOwns(p, e.pointerId) and dragStarts(p, e.clientX, e.clientY)
          match transferGrab(lists, dragKey, disabled, true)
            case some(g)
              showPopover(`${id}-copy`)
              track(g, p, e.clientX, e.clientY, true)
            case none
              drag = none
        else if dragOwns(p, e.pointerId) and dragReaches(p, e.clientX, e.clientY)
          match transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
            case some(d)
              track(d, p, e.clientX, e.clientY, false)
            case none
              drag = some(dragFollowed(p, e.clientX, e.clientY))
      case none
        drag = none
  action lifted(e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          drag = none
          match transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
            case some(d)
              if p.started
                dropped(d, "drag")
                if focusedHandle
                  focus(`${boardId(id, d.key)}-handle`)
            case none
              hidePopover(`${id}-copy`)
      case none
        drag = none
  action ended(e: PointerEvent)
    match drag
      case some(p)
        if dragOwns(p, e.pointerId)
          escaped()
      case none
        drag = none
  action escaped()
    match drag
      case some(p)
        drag = none
        match transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
          case some(d)
            if p.started
              canceled(d)
          case none
            hidePopover(`${id}-copy`)
      case none
        drag = none
  action rebased()
    let cur = transferCurrent(draft, lists, boardAcceptingFor(draft, lists, limited, limit))
    let vanished = (draft != none and cur == none) or transferListWith(lists, dragKey) == none
    draft = cur
    if drag != none and vanished
      drag = none
      hidePopover(`${id}-copy`)
  action handleFocus(on: bool)
    focusedHandle = on
  action handleBlurred(e: FocusEvent)
    focusedHandle = false
  task settle when settling != none
    after(1, settled)
  task rebase key=lists.map(l => `${l.key}=${l.items.join(",")}`).join("\u{1f}")
    change(rebased)
  view
    column gap=8 position="relative"
      text label id=`${id}-label`
      text "Press Space or Enter on a card's handle to pick it up, Up and Down to move it in its list, Left and Right to move it to the next list, Space or Enter to drop it and Escape to put it back." id=`${id}-help` font-size="-exact-footnote"
      row id=id testId=id role="group" aria-labelledby=`${id}-label` direction=direction gap=8 flex-wrap="wrap" align-items="flex-start" pointerdown=down pointermove=moved pointerup=lifted pointercancel=ended
        for l in boardShown(draft, settling, lists, before, boardAcceptingFor(draft, lists, limited, limit)) key=l.key
          column id=`${id}-list-${encodeURIComponent(l.key)}` testId=`${id}-list-${encodeURIComponent(l.key)}` role="list" aria-label=l.key gap=4 padding=8 min-width="min(9rem, 100%)" min-height=160 box-sizing="border-box" border="1px solid -exact-separator"
            text l.key font-weight=600
            for c in boardCards(l, (match drag { case some(p) => p.started, case none => false }), dragKey, (match draft { case some(d) => d.from, case none => "" }), lists) key=c.key
              if c.ghost
                row testId=`${boardId(id, c.card)}-drop` aria-hidden=true padding=4 border="1px dashed -exact-separator"
                  text c.card
              else
                row id=boardId(id, c.card) testId=boardId(id, c.card) role="listitem" gap=4 flex-wrap="wrap" align-items="center" padding=4 border="1px solid -exact-separator" opacity=(c.source ? 0.4 : 1)
                  button "⠿" id=`${boardId(id, c.card)}-handle` testId=`${boardId(id, c.card)}-handle` aria-label=`Move ${c.card}` aria-describedby=`${id}-help` aria-disabled=disabled.includes(c.card) touch-action="none" user-select="none" key=keyed(c.card) focus=handleFocus(true) focusout=handleBlurred
                  text c.card testId=`${boardId(id, c.card)}-name` flex-grow=1
                  button "Done" testId=`${boardId(id, c.card)}-done` aria-label=`Move ${c.card} to Done` press=onDone(c.card)
      column id=`${id}-copy` testId=`${id}-copy` popover="manual" aria-hidden=true inert=true left=startX top=startY width=width box-sizing="border-box" margin=0 translate=`${lastX - (match drag { case some(p) => p.x, case none => 0 })}px ${lastY - (match drag { case some(p) => p.y, case none => 0 })}px` pointer-events="none" padding=4 border="1px solid -exact-separator" background-color="-exact-background"
        if (match drag { case some(p) => p.started, case none => false })
          text dragKey
      if (match drag { case some(p) => dragListens(p), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=escaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

Each card has a handle, a `button` with the keys, so focus stays on the handle as the card moves into another list and Board focuses it again there, as upstream's `focusLater` does. The board holds the pointer: its `pointerdown` hears a press on a handle and finds the card from `elementFromPoint`, as [Select with a rectangle](#select-with-a-rectangle) tells a card from empty space. A touch is captured by the element it pressed, and Exact ends a drag whose capture is lost as cancelled ([DragHelpers](../knowledge/exact.md)), so while a pointer drags a card, Board keeps the card in the list it came from, dimmed, and draws a placeholder, hidden from assistive technology, where it would drop, where upstream renders the card itself there; a drop or a cancel renders it in its list again. Where a mouse press focuses the handle it pressed, as Chromium's does, that handle keeps focus through the drag, so the card stays where assistive technology reads it, in the list it came from, until it drops, and the announcements say where it would go. A board could instead render every card in one keyed `for`, each placed in its list's column with `grid-column` and `grid-row`, which keeps a touch through a card's move to another list, since the card stays under the same parent; its cards would then sit outside their lists' `role="list"` elements, and Exact refuses `aria-owns` (`lower-unknown-attr`), which would give each list its cards again, so Board keeps a `for` in each list, and with it the lists assistive technology reads. A copy of the card follows the pointer in the top layer, as [Drag a copy of an item](#drag-a-copy-of-an-item) shows; when the owner's lists drop the card or the list it is over, the drag ends at once, closing the copy and the Escape shortcut, and a second finger or a mouse press during a touch drag leaves the drag to the finger. The drop is announced once its value answers, as Sortable's is, and when the owner keeps its lists, the card goes back with focus on its handle, as upstream's refused drop focuses it; a drop asks once, with the card, the list it came from, the list it went to and its place there. Moving a card reads every card a few times, and Left and Right ask of each list after the card's only whether it takes the card, then move it into the first that does, so 2,000 cards in one list, or in forty lists of fifty, move a card with the keyboard and the mouse, which the transfer app checks; 11,800 cards, in one list or forty, moved a card with the keyboard, as did a mouse in one list, with no step refused. The supported input is up to 2,000 cards in lists whose item keys each appear once, across all lists, and are well-formed text; its picks, moves, drops, returns and announcements answer as upstream's `createTransfer` does over a recorded corpus of sessions with list limits, a card that can't be picked up, right to left, owner changes, moves from code and pointer drags across lists, which the transfer app replays as [Sortable's](#reorder-a-list) is, with the announcement the live region reads.

Not implemented in `createTransfer`:

- the dragged card shown in the list it would drop into while a pointer drags it, where Board keeps it in its own list and draws its place in the other
- a mouse or pen drag that goes on after the pointer leaves the window
- scrolling near a scroller's edge during a drag, `createAutoScroll`, which a caller adds as [Scroll while dragging](#scroll-while-dragging) shows

## Drag a copy of an item

Upstream's `bindDragPreview` clones an element into the page's top layer and moves it with the pointer while the element stays where it would drop. In Exact the copy is a box the component draws from its own data: a `popover="manual"` that the action whose move starts the drag shows with `showPopover` and the end hides, at the element's `frame()` with its width (`box-sizing="border-box"`), moved by `translate` as far as the pointer moved, `aria-hidden`, `inert` and `pointer-events="none"`, so assistive technology skips it and `elementFromPoint` and `elementsFromPoint` see through it to what lies under the pointer. Exact refuses `position="fixed"` (`lower-attr-value`), and the top layer, which a popover joins, places the box against the viewport, outside the boxes around it ([DragHelpers](../knowledge/exact.md)).

```contract
use DragPointer, dragFollowed, dragListens, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"

fn tagId(k: string): string = `tag-${encodeURIComponent(k)}`

component TagNote
  props
    tags: string[]
    added: string[]
    onAdd: action
  state drag: option<DragPointer> = none
  state tag = ""
  state fromX = 0
  state fromY = 0
  state width = 0
  state x = 0
  state y = 0
  state over = false
  action down(k: string, e: PointerEvent)
    let at = frame(tagId(k))
    if e.button == 0 and drag == none
      drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
      tag = k
      fromX = at.x
      fromY = at.y
      width = at.width
      x = e.clientX
      y = e.clientY
  action moved(e: PointerEvent)
    match drag
      case some(d)
        if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          if not d.started
            showPopover("tag-copy")
          drag = some(dragFollowed(d, e.clientX, e.clientY))
          x = e.clientX
          y = e.clientY
          over = elementsFromPoint(e.clientX, e.clientY).includes("note")
      case none
        drag = none
  action lifted(e: PointerEvent)
    let dropped = tag
    let onNote = over
    match drag
      case some(d)
        if dragOwns(d, e.pointerId)
          drag = none
          over = false
          hidePopover("tag-copy")
          if d.started and onNote
            onAdd(dropped)
      case none
        drag = none
  action canceled()
    drag = none
    over = false
    hidePopover("tag-copy")
  action ended(e: PointerEvent)
    canceled()
  action keyed(k: string, name: string, e: KeyboardEvent)
    if name == "Enter" or name == " "
      preventDefault()
      onAdd(k)
  view
    column gap=8 position="relative"
      row gap=8 flex-wrap="wrap"
        for k in tags key=k
          button k id=tagId(k) testId=tagId(k) padding="4px 12px" border-radius=12 color="AccentColorText" background-color="AccentColor" touch-action="none" user-select="none" key=keyed(k) pointerdown=down(k) pointermove=moved pointerup=lifted pointercancel=ended
      column id="note" testId="note" role="region" aria-label="Note" gap=4 padding=12 min-height=120 border-width=2 border-style=(over ? "dashed" : "solid") border-color=(over ? "AccentColor" : "-exact-separator")
        text "Note"
        text (added.length == 0 ? "No tags yet" : added.join(", ")) testId="note-tags"
      column id="tag-copy" testId="tag-copy" popover="manual" aria-hidden=true inert=true pointer-events="none" left=fromX top=fromY width=width box-sizing="border-box" margin=0 translate=`${x - (match drag { case some(d) => d.x, case none => x })}px ${y - (match drag { case some(d) => d.y, case none => y })}px` padding="4px 12px" border-radius=12 border-width=2 border-style="solid" border-color=(over ? "CanvasText" : "transparent") color="AccentColorText" background-color="AccentColor"
        text tag
      if (match drag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=canceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

The copy shows it is over the note with its own border, as upstream's demo toggles `data-over` on its copy, and a tag released over the note is added once; Escape, wherever focus is, or a release elsewhere adds nothing, another pointer's press or cancel leaves the drag to the pointer that started it, and Enter or Space on a tag adds it. A copy drawn from the caller's data carries none of the element's ids or form controls, so upstream's stripping of ids and of named radio groups and `details` from its clone has nothing to do here; a reordered list's copy can show how many items move together, as the drag-preview app's playlist does with upstream's `data-drag-count`, while the items themselves show where they would drop.

Not implemented in `bindDragPreview`:

- a copy of any element as it is rendered, cloned with its computed styles, where the caller draws the copy from its own data and styles

## Scroll while dragging

[auto-scroll.contract](auto-scroll.contract) is upstream's `createAutoScroll` as a step a frame task takes. While a drag runs, an `every(frame, …)` task works out `autoScrollTick(ports, x, y, edge, speed)`: `ports` are the caller's scrollers under the pointer, innermost first, each `autoScrollPort(id, left, top, width, height, scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight)` from its `frame()` and what its `scroll` and `resize` events last said, and the tick names, for each axis, the first that would move and by how much, as upstream walks out from the element under the pointer: `edge` px from an edge it starts (48 upstream), as fast as `speed` px a frame at the edge itself (18 upstream), slower further in, and a scroller already at its end leaves the axis to the next. A right-to-left scroller, whose `scrollLeft` runs from its negative end to 0, is `autoScrollRtl(port)`. The tick works in whole pixels: it rounds where a scroller would go as Chromium sets an offset at a device pixel ratio of 1, so a step under half a pixel, which leaves the scroller where it was, leaves the axis to the next, as upstream, which sees the offset stay, does. `scrollBy(id, dx, dy)` with `autoScrollDx` and `autoScrollDy` applies it; when `autoScrollMoves(tick)` is false nothing would move, so the task stops until the pointer moves again. The scroller's `scroll` event finds the target under the pointer again, as upstream's `onScroll` does. `autoScrollVelocity(at, start, end, edge, speed)` is one axis's speed.

```contract
use DragPointer, dragFollowed, dragListens, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"
use autoScrollDy, autoScrollMoves, autoScrollPort, autoScrollTick from "exact-ui-sdk/auto-scroll"

fn chapterId(c: string): string = `chapter-${encodeURIComponent(c)}`

component Chapters
  props
    chapters: string[]
    marked: string
    onMark: action
  state drag: option<DragPointer> = none
  state fromX = 0
  state fromY = 0
  state x = 0
  state y = 0
  state over = ""
  state top = 0
  state port = 0
  state content = 0
  state scrolling = false
  action aimed(px: number, py: number)
    let hit = match elementFromPoint(px, py) { case some(h) => h, case none => "" }
    over = match chapters.filter(c => chapterId(c) == hit).at(0) { case some(c) => c, case none => "" }
  action down(e: PointerEvent)
    let at = frame("bookmark")
    if e.button == 0 and drag == none
      drag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
      fromX = at.x
      fromY = at.y
      x = e.clientX
      y = e.clientY
  action moved(e: PointerEvent)
    match drag
      case some(d)
        if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          if not d.started
            showPopover("bookmark-copy")
          drag = some(dragFollowed(d, e.clientX, e.clientY))
          x = e.clientX
          y = e.clientY
          scrolling = true
          aimed(e.clientX, e.clientY)
      case none
        drag = none
  action lifted(e: PointerEvent)
    let target = over
    match drag
      case some(d)
        if dragOwns(d, e.pointerId)
          drag = none
          scrolling = false
          over = ""
          hidePopover("bookmark-copy")
          if d.started and target != ""
            onMark(target)
      case none
        drag = none
  action canceled()
    drag = none
    scrolling = false
    over = ""
    hidePopover("bookmark-copy")
  action ended(e: PointerEvent)
    canceled()
  action tick()
    let g = frame("chapters")
    let t = autoScrollTick((elementsFromPoint(x, y).includes("chapters") ? [autoScrollPort("chapters", g.x, g.y, g.width, g.height, 0, top, 0, content, 0, port)] : []), x, y, 48, 16)
    if autoScrollMoves(t)
      scrollBy("chapters", 0, autoScrollDy(t, "chapters"))
    else
      scrolling = false
  action scrolled(sx: number, sy: number, e: ScrollEvent)
    top = e.scrollTop
    content = e.scrollHeight
    port = e.clientHeight
    if drag != none
      aimed(x, y)
  action portSized(w: number, h: number)
    port = h
  action contentSized(w: number, h: number)
    content = h
  task scroll when scrolling
    every(frame, tick)
  view
    column gap=8 position="relative"
      button "Bookmark" id="bookmark" testId="bookmark" touch-action="none" user-select="none" pointerdown=down pointermove=moved pointerup=lifted pointercancel=ended
      column id="chapters" testId="chapters" role="list" aria-label="Chapters" height=240 overflow="auto" border="1px solid -exact-separator" resize=portSized scroll=scrolled
        column resize=contentSized
          for c in chapters key=c
            row id=chapterId(c) testId=chapterId(c) role="listitem" gap=8 align-items="center" flex-wrap="wrap" padding=12 background-color=(c == over ? "-exact-fill" : "-exact-background")
              text `${c}${c == marked ? ", bookmarked" : ""}` flex-grow=1
              button `Bookmark ${c}` testId=`${chapterId(c)}-mark` press=onMark(c)
      column id="bookmark-copy" testId="bookmark-copy" popover="manual" aria-hidden=true inert=true pointer-events="none" left=fromX top=fromY margin=0 translate=`${x - (match drag { case some(d) => d.x, case none => x })}px ${y - (match drag { case some(d) => d.y, case none => y })}px` padding=8 border="1px solid -exact-separator" background-color="-exact-background"
        text "Bookmark"
      if (match drag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=canceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`elementsFromPoint(x, y)` lists the boxes under the pointer front to back, ancestors included, so a scroller is passed only while the pointer is over it, and it passes over the copy, which takes no pointer, as upstream's `ignore` skips the dragged copy. The chapters app checks that a drag held near the bottom edge scrolls a frame at a time, that the chapter the scroll brings under the pointer is the one a lift bookmarks, that the list stops at its end and scrolls back near the top, that it stays still while the pointer is outside it, and that Escape stops it. An app whose page scrolls in a `scroll` of its own passes it as the last port, as upstream falls back to the window. Its ticks answer as upstream's `createAutoScroll` does over a recorded corpus of nested scrollers, right to left among them, scrollers that clip without scrolling, the page, edges, speeds and positions held for up to six frames, whose scrollers round the offsets they are set to as Chromium's do; its checks scroll a right-to-left scroller and hand a step under half a pixel from an inner scroller to the outer one in Chromium and WebKit.

Not implemented in `createAutoScroll`:

- the scrollers under the pointer found from their computed styles, where the caller passes its own
- the document's own scroll, which `scrollBy` reaches only by a scroller's `id`
- steps as WebKit applies them, dropping the fraction toward the start of the axis, where upstream leaves a step of half a pixel to a pixel toward the end to the next scroller and moves the scroller a pixel for a step under half a pixel toward the start; the tick rounds as Chromium does at a device pixel ratio of 1, and a screen of more device pixels keeps finer offsets than either

## Move items on a surface

[move.contract](move.contract) is upstream's `createMove` as values: the caller owns its items' places, a list of `MovePoint`s (`key`, `x`, `y`) in its own units, and the component keeps a `MoveDraft` (the keys that move and their offset) while a pointer drags. `moveBy(points, keys, dx, dy, grid, bounds)` moves the points of `keys` by the offset, each landing on `grid` as upstream's does (`round(v / grid) * grid`: 1 for keys and code, the step for a drop) and held inside its `MoveBounds`: `moveBoundsFor(key, minX, minY, maxX, maxY)` for one key, `moveBounds(minX, minY, maxX, maxY)` for every key, a key's own winning, as upstream's `bounds(key)` gives each key its box; a move finds each key's bounds in one text of the bounds' keys it joins once. A key the points lack joins them at the end, placed from 0, 0 plus the offset, as upstream's `moveBy` starts a missing key at the origin. A move that changes nothing returns an equal list, so the caller asks only when `next != points`, as upstream reports nothing then; `moveTo(points, key, x, y, bounds)` moves one point to a place, on no grid, and adds a key the points lack there. `moveGroup(key, selected, disabled)` is what moves together, upstream's `group`: the selection when it holds the key, else the key, less the disabled keys. `moveNudge(key, altKey, shiftKey, step, largeStep, disabled)` is Alt with an arrow, a step, with Shift `largeStep` (0 for ten steps), refused for a disabled key. A drag follows drag.contract's press past `dragThreshold()`: `moveDraftAt(keys, startX, startY, x, y, scale)` is the offset from the press in the items' units, divided by `scale`, such as a canvas's zoom, `moveTranslate(draft, key)` the `translate` a moving item draws with, `none` for the others, as upstream's `style` gives them none, and at the lift `moveDrops(draft)` says whether it moved, `moveBy(…, step, bounds)` where it lands. `moveMessage(count, label, x, y)` is upstream's `moveMessage` ("Cactus moved to 64, 52.", "2 items moved to 44, 68."), and `moveMessageOf(points, keys, label)` words it from the first key's new place. `moveMoved(before, after, keys)` says whether any of `keys` changed place between two lists of points.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragTakes, dragThreshold from "exact-ui-sdk/drag"
use MoveBounds, MoveDraft, MoveNudge, MovePoint, moveBy, moveDraftAt, moveDrops, moveGroup, moveMessageOf, moveMoved, moveNudge, moveTranslate from "exact-ui-sdk/move"

fn stickerId(key: string): string = `sticker-${encodeURIComponent(key)}`
fn stickerFace(key: string): string = key == "Cactus" ? "🌵" : key == "Lemon" ? "🍋" : key == "Rocket" ? "🚀" : key == "Anchor" ? "⚓" : key.slice(0, 1)
fn stickersHave(points: MovePoint[], key: string): bool = points.filter(p => p.key == key).length > 0
fn stickersMarks(points: MovePoint[]): string = `|${points.map(p => encodeURIComponent(p.key)).join("|")}|`

component Stickers
  props
    label: string
    points: MovePoint[]
    selected: string[]
    disabled: string[]
    step: number
    bounds: MoveBounds[]
    scale: number
    onMove: action
    onPick: action
    onSay: action
  state stDrag: option<DragPointer> = none
  state stDraft: option<MoveDraft> = none
  state stDragKey = ""
  state stSwallow = false
  state stReleased = false
  state stEscapedPointer = 0 - 1
  state stSaid: string[] = []
  state stBefore: MovePoint[] = []
  action stDown(key: string, e: PointerEvent)
    let stTakes = e.button == 0 and dragTakes(stDrag, e.pointerId, e.pointerType)
    let stPicking = stTakes and not selected.includes(key) and not e.shiftKey
    stReleased = false
    stSwallow = stPicking
    if e.pointerId == stEscapedPointer
      stEscapedPointer = 0 - 1
    if stTakes
      stDraft = none
      if stPicking
        onPick(key, false)
      if not disabled.includes(key)
        stDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
        stDragKey = key
  action stMoved(e: PointerEvent)
    match stDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          stLifted(e)
        else if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          stDrag = some(dragFollowed(d, e.clientX, e.clientY))
          stDraft = some(moveDraftAt(match stDraft { case some(m) => m.keys, case none => moveGroup(stDragKey, selected, disabled) }, d.x, d.y, e.clientX, e.clientY, scale))
      case none
        stDrag = none
  action stLifted(e: PointerEvent)
    let stEscapedHere = e.pointerId == stEscapedPointer
    let stWas = stDraft
    stReleased = true
    if stEscapedHere
      stEscapedPointer = 0 - 1
    match stDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          stDrag = none
          stDraft = none
          stSwallow = stSwallow or stEscapedHere or d.dragged
          match stWas
            case some(m)
              if moveDrops(m)
                stDropping(m, stickersMarks(points))
            case none
              stDraft = none
        else
          stSwallow = stSwallow or stEscapedHere
      case none
        stSwallow = stSwallow or stEscapedHere
  action stDropping(m: MoveDraft, marks: string)
    let keys = m.keys.filter(k => marks.includes(`|${encodeURIComponent(k)}|`))
    stDropped(moveBy(points, keys, m.dx, m.dy, step, bounds), keys, "drag")
  action stDropped(next: MovePoint[], keys: string[], reason: string)
    if next != points
      stBefore = points
      stSaid = keys
      onMove(next, reason)
  action stSettled()
    let stMessage = moveMessageOf(points, stSaid, stSaid.length == 1 ? (match stSaid.at(0) { case some(k) => k, case none => "" }) : "")
    if stMessage != "" and moveMoved(stBefore, points, stSaid)
      onSay(stMessage)
    stSaid = []
    stBefore = []
  action stCanceled(e: PointerEvent)
    match stDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          stDrag = none
          stDraft = none
      case none
        stDrag = none
  action stEscaped()
    match stDrag
      case some(d)
        stEscapedPointer = d.dragged ? d.pointer : 0 - 1
      case none
        stEscapedPointer = 0 - 1
    stDrag = none
    stDraft = none
  action stKeyed(key: string, k: string, e: KeyboardEvent)
    let n = moveNudge(k, e.altKey, e.shiftKey, step, 0, disabled.includes(key))
    if n.handled
      preventDefault()
      stNudged(moveGroup(key, selected, disabled), n)
    else if (k == " " or k == "Enter") and not e.repeat
      preventDefault()
      onPick(key, e.shiftKey)
  action stNudged(keys: string[], n: MoveNudge)
    stDropped(moveBy(points, keys, n.dx, n.dy, 1, bounds), keys, "move-key")
  action stPressed(key: string, e: MouseEvent)
    if stSwallow
      stSwallow = false
    else
      onPick(key, e.shiftKey)
  action stCleared()
    stSwallow = false
    stReleased = false
  task stExpire when stReleased and stSwallow
    after(1, stCleared)
  task stGone when stDrag != none and not stickersHave(points, stDragKey)
    after(1, stEscaped)
  task stSettle when stSaid.length > 0
    after(1, stSettled)
  view
    box role="group" aria-label=label position="relative" width=320 height=200 scale=scale transform-origin="0px 0px" border="1px solid -exact-separator" background-color="-exact-fill" touch-action="none" user-select="none"
      for p in points key=p.key
        button stickerFace(p.key) id=stickerId(p.key) aria-label=p.key testId=stickerId(p.key) aria-pressed=selected.includes(p.key) aria-describedby="stickers-hint" position="absolute" left=p.x top=p.y width=48 height=48 padding=0 font-size="min(-exact-title2, 24px)" translate=moveTranslate(stDraft, p.key) opacity=(disabled.includes(p.key) ? 0.6 : 1) touch-action="none" pointerdown=stDown(p.key) pointermove=stMoved pointerup=stLifted pointercancel=stCanceled key=stKeyed(p.key) press=stPressed(p.key)
      text "Alt and an arrow moves the stickers you select, with Shift ten steps." id="stickers-hint" position="absolute" width=1 height=1 overflow="hidden" opacity=0
      if (match stDrag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=stEscaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`Stickers` keeps one drag for all its stickers, as upstream's drag session does, so a second finger on another sticker reaches its press and `dragTakes` turns it down. The stickers that move are the group when the drag passes its threshold, as upstream's `onStart` takes it, so a selection the caller changes mid-drag leaves the drag as it began. A press on a sticker outside the selection selects it alone before the drag, as upstream's group example selects on `pointerdown`, and takes that press's own click, so a click selects once; Shift with a click adds or removes one; Space or Enter selects the focused sticker. A drop's click is taken too, since a button hears its `press` after a drag ([DragHelpers](../knowledge/exact.md)), and so is the release after Escape, which the hidden `aria-keyshortcuts` button takes wherever focus is. Each sticker moves by `translate` while it drags and keeps its element, so it keeps the pointer. A sticker the caller removes mid-drag ends the drag after a task, with no change, and a caller that keeps the old points shows them again at the drop. A drop or a nudge asks once through `onMove` and, a task later, reads the caller's points: if any of the stickers it moved changed place, it says where the first of them is then, as upstream announces only when `set` takes the change, so a refused move says nothing, a caller that stores another place than the one asked is heard saying the place it stored, and a change the caller makes to other stickers in that moment is not taken for the move; a caller that takes a move later than that task is not heard. The stickers are buttons named by their keys, described by a hint that says Alt with an arrow moves them, and draw an emoji at a capped size so the largest text leaves them their place. The move app's checks drag with a mouse, a finger and a pen, nudge with the keyboard, move a selection with a pinned sticker in it, drag on a board drawn at half size, move stickers from code, refuse a move and a nudge and say nothing, refuse a nudge while removing another sticker and say nothing, change the selection mid-drag, drag a selection of 6,000, nudge and drop 5,000 with bounds of their own, place a sticker the points lack, remove a sticker mid-drag, cancel with Escape, the window's `blur` and the pointer leaving the window, and keep a second finger, landing before or after the first has moved, from moving anything. Its moves, keys and drags answer as upstream's `createMove` does over a recorded corpus of 540, with steps of 0.5 to 20, scales of 0.5 to 2, shared and per-key bounds, disabled keys, selections and moves of a key the points lack. The drop finds the dragged keys the points still hold once, in the points' keys joined into one text, and `moveBy` marks the moving keys, the points' keys and the bounds' keys the same way, so a nudge or a drop takes a few list steps for each point, each moving key and each bound: as shown, with one bound for every sticker, a selection of 6,500 stickers nudged and dropped in one evaluation and 7,000 stopped, past the 65,536 list steps one evaluation may take, with nothing moved or said, and with a bound for each sticker 5,000 did and 5,500 stopped (probes, [DirectManipulation](../knowledge/exact.md)).

Not implemented in `createMove`:

- the announcement in the commit that asks: an action prop returns nothing, so `Stickers` says a move a task later, from the caller's points then, and a caller that takes a move later than that task is not heard ([exact-requests](exact-requests.md))

## Resize a box by its edges

[resize.contract](resize.contract) is upstream's `createResize` and `resizeBox` as values: a `ResizeBox` (`x`, `y`, `width`, `height`), `ResizeItem`s (`key`, `box`) the caller owns, and a `ResizeDraft` (the key, the handle and the box shown) while a pointer drags. `resizeBox(from, handle, dx, dy, limits)` moves a box's edges by a handle, `n`, `e`, `s`, `w`, `ne`, `nw`, `se` or `sw`, or the whole box by `move`, inside `ResizeLimits`: `resizeLimits(minWidth, minHeight)`, then `resizeWithin(limits, left, top, right, bottom)`, `resizeAtMost(limits, maxWidth, maxHeight)` and `resizeKeeping(limits, aspect)`, width over height. With an aspect a corner follows the edge that moved further and an edge sets the other side about the box's middle, within the room there and the size limits, as upstream's does. `resizeFitted(from, handle, dx, dy, limits, keepRatio)` keeps the box's own ratio when no aspect is set and `keepRatio` holds, Shift on a drag; `resizeDraftOf(key, handle, from, startX, startY, x, y, scale, limits, shiftKey)` is the draft for a pointer at `x`, `y`, its offset divided by `scale`; `resizeSnapped(box, step)` rounds a dropped box to the step. `resizeNudge(key, handle, shiftKey, altKey, ctrlKey, metaKey, step, largeStep)` is an arrow on a handle, an edge handle along its own axis only. `resizeOf`, `resizeSet` and `resizeShown(draft, key, box)` read and write the keyed boxes, `resizeSet` adding a key the boxes lack, as upstream's `resizeTo` does, `resizeDragging(draft, key)` the handle in use, `resizeCursor(handle)` upstream's cursor, and `resizeMessage(label, handle, box)` upstream's message ("Frame resized to 188 by 84.", "Frame moved to 132, 40.").

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragTakes, dragThreshold from "exact-ui-sdk/drag"
use ResizeBox, ResizeDraft, ResizeItem, ResizeLimits, resizeBoxOf, resizeCursor, resizeDraftOf, resizeDragging, resizeFitted, resizeMessage, resizeNudge, resizeOf, resizeSet, resizeShown, resizeSnapped from "exact-ui-sdk/resize"

fn frameId(key: string): string = `frame-${encodeURIComponent(key)}`
fn frameHandles(): string[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"]
fn frameHandleName(h: string): string = h == "n" ? "top" : h == "s" ? "bottom" : h == "e" ? "right" : h == "w" ? "left" : h == "ne" ? "top right" : h == "nw" ? "top left" : h == "se" ? "bottom right" : "bottom left"
fn frameAt(h: string, side: string, other: string): string = h.includes(side) ? "0%" : h.includes(other) ? "100%" : "50%"

component Frames
  props
    label: string
    items: ResizeItem[]
    limits: ResizeLimits
    disabled: string[]
    step: number
    largeStep: number
    scale: number
    onChange: action
    onSay: action
  state frDrag: option<DragPointer> = none
  state frDraft: option<ResizeDraft> = none
  state frGrabKey = ""
  state frGrabHandle = ""
  state frFrom = resizeBoxOf(0, 0, 0, 0)
  state frSaidKey = ""
  state frSaidHandle = ""
  state frBefore: ResizeItem[] = []
  action frDown(key: string, handle: string, e: PointerEvent)
    if handle != "move"
      stopPropagation()
    if e.button == 0 and dragTakes(frDrag, e.pointerId, e.pointerType) and not disabled.includes(key)
      match resizeOf(items, key)
        case some(b)
          frDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
          frDraft = none
          frGrabKey = key
          frGrabHandle = handle
          frFrom = b
        case none
          frDrag = none
  action frMoved(e: PointerEvent)
    match frDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          frLifted(e)
        else if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          frDrag = some(dragFollowed(d, e.clientX, e.clientY))
          frDraft = some(resizeDraftOf(frGrabKey, frGrabHandle, frFrom, d.x, d.y, e.clientX, e.clientY, scale, limits, e.shiftKey))
      case none
        frDrag = none
  action frLifted(e: PointerEvent)
    let frWas = frDraft
    match frDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          frDrag = none
          frDraft = none
          match frWas
            case some(r)
              frChanged(r.key, r.handle, resizeSnapped(r.box, step), "drag")
            case none
              frDraft = none
      case none
        frDrag = none
  action frChanged(key: string, handle: string, next: ResizeBox, reason: string)
    match resizeOf(items, key)
      case some(b)
        if next != b
          frBefore = items
          frSaidKey = key
          frSaidHandle = handle
          onChange(resizeSet(items, key, next), reason)
      case none
        frDrag = none
  action frCanceled(e: PointerEvent)
    match frDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          frDrag = none
          frDraft = none
      case none
        frDrag = none
  action frEscaped()
    frDrag = none
    frDraft = none
  action frSettled()
    match resizeOf(items, frSaidKey)
      case some(b)
        if resizeOf(frBefore, frSaidKey) != some(b)
          onSay(resizeMessage(frSaidKey, frSaidHandle, b))
      case none
        frBefore = []
    frSaidKey = ""
    frBefore = []
  action frKeyed(key: string, handle: string, k: string, e: KeyboardEvent)
    let n = resizeNudge(k, handle, e.shiftKey, e.altKey, e.ctrlKey, e.metaKey, step, largeStep)
    if handle != "move" and (n.handled or resizeNudge(k, "move", e.shiftKey, e.altKey, e.ctrlKey, e.metaKey, step, largeStep).handled)
      stopPropagation()
    if n.handled
      preventDefault()
      if not disabled.includes(key)
        match resizeOf(items, key)
          case some(b)
            frChanged(key, handle, resizeFitted(b, handle, n.dx, n.dy, limits, false), "resize-key")
          case none
            frDrag = none
  task frSettle when frSaidKey != ""
    after(1, frSettled)
  task frGone when frDrag != none and resizeOf(items, frGrabKey) == none
    after(1, frEscaped)
  view
    box role="group" aria-label=label position="relative" width=320 height=200 scale=scale transform-origin="0px 0px" border="1px solid -exact-separator" background-color="-exact-fill" user-select="none"
      for it in items key=it.key
        for b in [resizeShown(frDraft, it.key, it.box)] key=it.key
          box id=frameId(it.key) testId=frameId(it.key) role="group" aria-label=`${it.key}, ${round(b.width)} by ${round(b.height)}` tabindex=0 position="absolute" --resize-x=(resizeDragging(frDraft, it.key) != "" ? some(`${b.x}px`) : none) --resize-y=(resizeDragging(frDraft, it.key) != "" ? some(`${b.y}px`) : none) --resize-width=(resizeDragging(frDraft, it.key) != "" ? some(`${b.width}px`) : none) --resize-height=(resizeDragging(frDraft, it.key) != "" ? some(`${b.height}px`) : none) left=b.x top=b.y width=b.width height=b.height box-sizing="border-box" border="2px solid AccentColor" opacity=(disabled.includes(it.key) ? 0.6 : 1) cursor="move" touch-action="none" pointerdown=frDown(it.key, "move") pointermove=frMoved pointerup=frLifted pointercancel=frCanceled key=frKeyed(it.key, "move")
            for h in frameHandles() key=h
              button data-resize-handle=h id=`${frameId(it.key)}-${h}` testId=`${frameId(it.key)}-${h}` aria-label=`Resize ${it.key} ${frameHandleName(h)}` position="absolute" left=frameAt(h, "w", "e") top=frameAt(h, "n", "s") translate="-50% -50%" width=14 height=14 padding=0 border="1px solid AccentColor" background-color="-exact-background" cursor=resizeCursor(h) touch-action="none" pointerdown=frDown(it.key, h) pointermove=frMoved pointerup=frLifted pointercancel=frCanceled key=frKeyed(it.key, h)
      if (match frDrag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=frEscaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`Frames` keeps one drag for all its boxes, so a second finger on another box is turned down. Each handle is a button named for its box and corner, such as "Resize Frame bottom right", and carries upstream's `data-resize-handle` with its handle, a word the app declares in its app.json `data` ([KernelHelpers](../knowledge/exact.md)); its `pointerdown` stops at the handle, and so do the keys it acts on and the arrows the box's own move would take, as upstream's box ignores events from the handles inside it, so Escape and other keys reach the page from an idle handle. The box is a focusable group named with its size, and its arrows move it. Each box keeps its element while the draft moves it, so it keeps the pointer, and while it drags it carries the draft as upstream's `style` does, `--resize-x`, `--resize-y`, `--resize-width` and `--resize-height` in pixels; the drop asks once, on the grid, and Escape, the window's `blur` or the pointer leaving the window puts the box back. A box the caller removes mid-drag ends the drag a task later, so another finger can drag the next box. A drop or a key reads the caller's box a task after it asks and, if that box changed, says its size or place then, as upstream announces only when `set` takes the change, so a refused change says nothing and a caller that stores another size than the one asked, such as one snapped to its own grid, is heard saying the size it stored. The resize app's checks resize and move with a mouse, a finger and a pen, keep the ratio with Shift and with 16:9 kept, step with the arrows, refuse a drop and a key and say nothing, say the width a caller snapped, read the custom properties and the handles' words, let Escape reach the page from an idle handle, let a finger drag another window after the caller closes the one held, change a window from code and work on a desktop drawn at three quarters of its size with a locked window. Its resizes, keys and drags answer as upstream's `createResize` does over a recorded corpus of 640, with bounds, minimum and maximum sizes, ratios, steps and scales and boxes set from code, some for a key the boxes lack, and each handle has upstream's cursor.

Not implemented in `createResize`:

- the announcement in the commit that asks: an action prop returns nothing, so `Frames` says a change a task later, from the caller's box then, and a caller that takes a change later than that task is not heard ([exact-requests](exact-requests.md))
- upstream's `boxStyle`, which places a box through `var(--resize-x, …)` and the other custom properties: `Frames` places a dragged box from its draft and writes the properties beside it for a style to read

## Swipe a row to its actions

[swipe-actions.contract](swipe-actions.contract) is upstream's `createSwipeActions` as values: the open row, a `SwipeOpen` (its key and side), and a `SwipeDraft` (the row's offset, the side it shows and whether a release would run its full swipe) while a pointer swipes. `swipeRoom(start, end, row)` holds the widths of the row's start and end actions and of the row, which the component measures with `frame()` at the press. `swipePicks(dx, dy)` waits until the press has moved 8 px and then takes a horizontal move as a swipe and a vertical one as a scroll. `swipePlaced(key, from, dx, room, rtl, fullSwipes, fraction)` places the row from where it started: within its actions it follows the pointer, and past them it moves on toward a full swipe, past `fraction` of the row's width (0.6 upstream), or resists, by UIScrollView's rubber band. `swipeSampled(samples, t, x)` and `swipeVelocity(samples, now)` are upstream's velocity tracker with its defaults, a least-squares fit of the last 70 ms that is quadratic from four samples, stale after 40 ms and held within 8 px/ms, which `swipeVelocity` reads through [gesture.contract](#throw-and-settle-with-a-spring); Contract's `PointerEvent` has no `timeStamp`, so the component samples `performanceNow()` in each action. `swipeSettles(draft, speed, room)` is the release: a flick of 0.3 px/ms or more opens or closes the row the way it went, and slower, past half its actions keeps them open. `swipeRunsFull(draft, canceled, fullSwipes)` says whether the release runs the full swipe. `swipeKey(key, shiftKey, altKey, ctrlKey, metaKey, row, open, at, count, room, rtl, disabled)` is the keyboard: from the row, Left and Right open the actions on that side and focus their first, among them they move focus and back toward the row's content close them, and Escape closes them with focus on the row. `swipeOffset`, `swipeOpenOffset`, `swipeSign`, `swipeSideOf` and `swipeWidth` place a row; `start` actions show when a row moves toward its end, to the right in left to right and to the left in right to left.

```contract
use SwipeDraft, SwipeOpen, SwipeSample, swipeCanStart, swipeKey, swipeOffset, swipeOpenOffset, swipePicks, swipePlaced, swipeRoom, swipeRunsFull, swipeSampled, swipeSettles, swipeSideOf, swipeVelocity, swipeWidth from "exact-ui-sdk/swipe-actions"

shape Message
  key: string
  subject: string
  read: bool
  flagged: bool

fn swipeRowId(key: string): string = `mail-${encodeURIComponent(key)}`
fn swipeEndActions(): string[] = ["Flag", "Archive"]
fn swipeStartActions(): string[] = ["Read"]
fn swipeActionsOf(side: string): string[] = side == "start" ? swipeStartActions() : swipeEndActions()

component SwipeList
  props
    label: string
    messages: Message[]
    disabled: string[]
    direction: enum<"ltr", "rtl">
    onAction: action
    onOpen: action
  state swOpen: option<SwipeOpen> = none
  state swOpenWidth = 0
  state swDraft: option<SwipeDraft> = none
  state swPhase = ""
  state swKey = ""
  state swPointer = 0 - 1
  state swPressX = 0
  state swPressY = 0
  state swFrom = 0
  state swRoom = swipeRoom(0, 0, 1)
  state swSamples: SwipeSample[] = []
  state swSwallow = false
  state swReleased = false
  action swDown(k: string, e: PointerEvent)
    let swR = swipeRoom(frame(`${swipeRowId(k)}-start`).width, frame(`${swipeRowId(k)}-end`).width, frame(swipeRowId(k)).width)
    let swShown = match swOpen { case some(o) => o.key == k, case none => false }
    let swF = swipeOpenOffset(swOpen, k, swipeRoom(swShown ? swOpenWidth : 0, swShown ? swOpenWidth : 0, 1), direction == "rtl")
    swReleased = false
    swSwallow = false
    if swOpen != none and not swShown
      swClosed(false)
    if e.button == 0 and swPhase == "" and not disabled.includes(k) and swipeCanStart(swF, swR)
      swPhase = "wait"
      swKey = k
      swPointer = e.pointerId
      swPressX = e.clientX
      swPressY = e.clientY
      swFrom = swF
      swRoom = swR
      swSamples = swipeSampled([], performanceNow(), e.clientX)
  action swMoved(e: PointerEvent)
    let swNow = performanceNow()
    if e.pointerId == swPointer and swPhase == "wait"
      if swipePicks(e.clientX - swPressX, e.clientY - swPressY) == "scroll"
        swPhase = "scroll"
      else if swipePicks(e.clientX - swPressX, e.clientY - swPressY) == "swipe"
        swPhase = "swipe"
        swSamples = swipeSampled(swSamples, swNow, e.clientX)
        swDraft = some(swipePlaced(swKey, swFrom, e.clientX - swPressX, swRoom, direction == "rtl", true, 0.6))
    else if e.pointerId == swPointer and swPhase == "swipe"
      swSamples = swipeSampled(swSamples, swNow, e.clientX)
      swDraft = some(swipePlaced(swKey, swFrom, e.clientX - swPressX, swRoom, direction == "rtl", true, 0.6))
  action swLifted(e: PointerEvent)
    if e.pointerId == swPointer
      swReleased = true
      if swPhase == "swipe"
        swSwallow = true
        swFinished(false)
      else if swPhase == "wait" and swFrom != 0
        swSwallow = true
        swClosed(false)
      swPhase = ""
      swPointer = 0 - 1
  action swCanceled(e: PointerEvent)
    if e.pointerId == swPointer
      if swPhase == "swipe"
        swFinished(true)
      swPhase = ""
      swPointer = 0 - 1
  action swFinished(swCanceled: bool)
    match swDraft
      case some(d)
        swDraft = none
        if disabled.includes(d.key)
          swOpen = none
        else if swipeRunsFull(d, swCanceled, true)
          swOpen = none
          onAction(d.key, d.side == "start" ? "Read" : "Archive")
        else
          swOpen = swipeSettles(d, swCanceled ? 0 : swipeVelocity(swSamples, performanceNow()), swRoom)
          swOpenWidth = swipeWidth(swRoom, d.side)
      case none
        swDraft = none
  action swClosed(refocus: bool)
    match swOpen
      case some(o)
        swOpen = none
        if refocus
          focus(`${swipeRowId(o.key)}-content`)
      case none
        swOpen = none
  action swKeyed(k: string, at: number, name: string, e: KeyboardEvent)
    let swR = swipeRoom(frame(`${swipeRowId(k)}-start`).width, frame(`${swipeRowId(k)}-end`).width, frame(swipeRowId(k)).width)
    let swStep = swipeKey(name, e.shiftKey, e.altKey, e.ctrlKey, e.metaKey, k, swOpen, at, match swOpen { case some(o) => swipeActionsOf(o.side).length, case none => 0 }, swR, direction == "rtl", disabled.includes(k))
    if swStep.handled
      preventDefault()
      if swStep.act == "open"
        swOpen = some(SwipeOpen(key=k, side=swStep.side))
        swOpenWidth = swipeWidth(swR, swStep.side)
        focus(`${swipeRowId(k)}-${swStep.side}-0`)
      else if swStep.act == "close"
        swClosed(true)
      else if swStep.act == "focus"
        focus(`${swipeRowId(k)}-${swStep.side}-${swStep.focus}`)
  action swPressed(k: string)
    if swSwallow
      swSwallow = false
    else
      onOpen(k)
  action swActed(k: string, name: string)
    swClosed(true)
    onAction(k, name)
  action swCleared()
    swSwallow = false
    swReleased = false
  action swStopped(e: PointerEvent)
    stopPropagation()
  action swDropped()
    swPhase = ""
    swPointer = 0 - 1
    swDraft = none
  task swExpire when swReleased and swSwallow
    after(1, swCleared)
  task swGone when swPhase != "" and messages.filter(m => m.key == swKey).length == 0
    after(1, swDropped)
  view
    column role="list" aria-label=label gap=1 direction=direction
      for m in messages key=m.key
        for x in [swipeOffset(swDraft, swOpen, m.key, swipeRoom(swOpenWidth, swOpenWidth, 1), direction == "rtl")] key=m.key
          box id=swipeRowId(m.key) testId=swipeRowId(m.key) role="listitem" position="relative" overflow="hidden" background-color="-exact-fill"
            for side in ["start", "end"] key=side
              row id=`${swipeRowId(m.key)}-${side}` testId=`${swipeRowId(m.key)}-${side}` data-side=side position="absolute" top=0 bottom=0 left=((side == "start") != (direction == "rtl") ? "0px" : "auto") right=((side == "start") != (direction == "rtl") ? "auto" : "0px") inert=(match swOpen { case some(o) => not (o.key == m.key and o.side == side), case none => true })
                for name, i in swipeActionsOf(side) key=name
                  button name id=`${swipeRowId(m.key)}-${side}-${i}` testId=`${swipeRowId(m.key)}-${side}-${i}` min-width="5rem" padding=8 pointerdown=swStopped key=swKeyed(m.key, i) press=swActed(m.key, name)
            button `${m.subject}${m.read ? "" : ", unread"}${m.flagged ? ", flagged" : ""}` id=`${swipeRowId(m.key)}-content` testId=`${swipeRowId(m.key)}-content` --swipe-x=`${x}px` data-swipe=(x == 0 ? none : some(swipeSideOf(x, direction == "rtl"))) data-swiping=(match swDraft { case some(d) => d.key == m.key ? some("") : none, case none => none }) data-full=(match swDraft { case some(d) => d.key == m.key and d.full ? some("") : none, case none => none }) position="relative" width="100%" box-sizing="border-box" text-align="start" padding=12 background-color="-exact-background" translate=`${x}px 0px` touch-action="pan-y" user-select="none" opacity=(disabled.includes(m.key) ? 0.6 : 1) pointerdown=swDown(m.key) pointermove=swMoved pointerup=swLifted pointercancel=swCanceled key=swKeyed(m.key, 0 - 1) press=swPressed(m.key)
              if (match swDraft { case some(d) => d.key == m.key and d.full, case none => false })
                text (match swDraft { case some(d) => d.side == "start" ? " Release to mark read" : " Release to archive", case none => "" }) testId=`${swipeRowId(m.key)}-full`
```

`SwipeList` keeps one swipe for every row, as upstream's session does, and Exact gives the row holding a finger no other pointer's press, so a second finger on another row leaves the swipe to the first. A row's content is its button, which moves by `translate` and keeps the pointer; a swipe's release and a tap that closes an open row take that button's click, so neither opens the message. The actions on each side are inert unless their side is open. Each action button hears its own keys, with its place, since a key handler can't tell which element a key came from. A press on another row closes the open one; a full swipe runs the first action of its side through `onAction` and closes the row, and a row the caller disables mid-swipe neither runs it nor opens. A row the caller removes while it swipes ends the swipe a task later, as upstream's session lets go of a row it no longer has, so the next press on another row swipes. The content carries upstream's `contentAttrs`, `--swipe-x`, its offset in pixels, `data-swipe`, the side it shows while it is off its rest, `data-swiping` while a pointer moves it and `data-full` while a release would run the full swipe, and each side's actions carry `data-side`, words the app declares in its app.json `data` ([KernelHelpers](../knowledge/exact.md)). The swipe app's checks open and snap back slow swipes, decide flicks both ways, run a full swipe once, keep a pinned row closed, pin a row mid-swipe, remove a row mid-swipe and swipe the next, read the content's attributes, drive the keys, close an open row from another row and by a tap, swipe with a finger while a second finger presses another row, an open row among them, scroll rather than swipe on a vertical drag, work in right to left and settle a swipe the window's `blur` cancels by how far it went, as upstream's cancel does with no speed. Its swipes, flicks, full swipes and keys answer as upstream's `createSwipeActions` does over a recorded corpus of 600, with sampled timestamps.

Not implemented in `createSwipeActions`:

- a press outside the list closing the open row: the component hears presses on its own rows only, so a press on another row, Escape or a tap on the open row closes it
- an `onFullSwipe` that refuses the action and leaves the row to settle as a slower release would: an action prop returns nothing, so a full swipe always closes the row

## Press and hold

[hold.contract](hold.contract) is upstream's `bindHold` as a `HoldState` and transitions, each a `HoldStep` holding the next state and at most one effect: `press`, `hold` with its count, `end` with whether the press was held or cancelled, or `end-click`, a short key press, which clicks as upstream's `el.click()` does. `holdDown(state, button, pointerId, pointerType, x, y, now, allowed)` starts a pointer press with the primary button, `allowed` being the caller's choice by input, as upstream's `onPress`; `holdMove(state, pointerId, pointerType, buttons, x, y, tolerance)` cancels a press that moves more than `tolerance` px before it is held (`holdTolerance()`, 10) and ends one whose mouse came up outside the page; `holdUp` and `holdCancel` end it at a lift or a cancel from the browser; `holdKeyDown(state, key, keys, repeat, altKey, ctrlKey, metaKey, now, allowed)` and `holdKeyUp(state, key)` press with `holdKeys()`, Space and Enter, but not a key's repeats or a key with a modifier; `holdCanceled(state)` is Escape, focus leaving the element or the window losing focus. `holdTick(state, now, delay, repeat, allowed)` holds the press once it has lasted `delay` ms (`holdDelay()`, 500) and then every `repeat` ms, 0 for once; a tick that `allowed` refuses, as a disabled element's, stops the press's holds. `holdSwallows(state)` is upstream's click guard: the click a held pointer press's release sends, or the later release of a pointer whose press was cancelled while it was down, is taken, and `holdSwallowed(state)` takes it.

```contract
use HoldStep, holdCancel, holdCanceled, holdDown, holdHeld, holdIdle, holdInput, holdKeyDown, holdKeys, holdKeyTakes, holdKeyUp, holdMove, holdSwallowed, holdSwallows, holdTick, holdTicking, holdTolerance, holdUp from "exact-ui-sdk/hold"

shape HoldPageFacts
  hasFocus: bool

shape HoldMotion
  prefersReducedMotion: bool

component HoldButton
  props
    id: string
    label: string
    hint: string
    delay: number
    inputs: string[]
    keys: bool
    disabled: bool
    onHold: action
    onEnd: action
    onClick: action
  resource hbPage = exactPage() as shape HoldPageFacts
  resource hbMotion = exactViewport() as shape HoldMotion
  state hbHold = holdIdle()
  state hbReleased = false
  state hbProgress = 0
  action hbDown(e: PointerEvent)
    let hbSt = holdDown(hbHold, e.button, e.pointerId, e.pointerType, e.clientX, e.clientY, performanceNow(), not disabled and inputs.includes(holdInput(e.pointerType)))
    hbHold = hbSt.state
    hbReleased = false
  action hbMoved(e: PointerEvent)
    hbEnded(holdMove(hbHold, e.pointerId, e.pointerType, e.buttons, e.clientX, e.clientY, holdTolerance()))
  action hbLifted(e: PointerEvent)
    hbReleased = true
    hbEnded(holdUp(hbHold, e.pointerId))
  action hbCanceled(e: PointerEvent)
    hbEnded(holdCancel(hbHold, e.pointerId))
  action hbEscaped()
    hbEnded(holdCanceled(hbHold))
  action hbLeft(e: FocusEvent)
    hbEnded(holdCanceled(hbHold))
  action hbKeyed(k: string, e: KeyboardEvent)
    let hbSt = holdKeyDown(hbHold, k, keys ? holdKeys() : [], e.repeat, e.altKey, e.ctrlKey, e.metaKey, performanceNow(), not disabled and inputs.includes("keyboard"))
    if holdKeyTakes(hbHold, k, keys ? holdKeys() : [], not disabled and inputs.includes("keyboard"))
      preventDefault()
    hbHold = hbSt.state
  action hbKeyedUp(k: string, e: KeyboardEvent)
    if holdKeyTakes(hbHold, k, keys ? holdKeys() : [], not disabled and inputs.includes("keyboard"))
      preventDefault()
    hbEnded(holdKeyUp(hbHold, k))
  action hbEnded(hbSt: HoldStep)
    hbHold = hbSt.state
    if hbSt.state.press == none
      hbProgress = 0
    if hbSt.effect == "end" or hbSt.effect == "end-click"
      onEnd(hbSt.held, hbSt.canceled)
    if hbSt.effect == "end-click"
      onClick()
  action hbTicked()
    let hbNow = performanceNow()
    let hbSt = holdTick(hbHold, hbNow, delay, 0, not disabled)
    hbHold = hbSt.state
    hbProgress = match hbSt.state.press { case some(p) => min(1, max(0, (hbNow - p.since) / (delay > 0 ? delay : 1))), case none => 0 }
    if hbSt.effect == "hold"
      onHold(hbSt.count)
  action hbPressed()
    if holdSwallows(hbHold)
      hbHold = holdSwallowed(hbHold)
    else
      onClick()
  action hbForget()
    hbHold = holdSwallowed(hbHold)
    hbReleased = false
  action hbMenu(e: PointerEvent)
    if hbHold.press != none and e.pointerType != "mouse"
      preventDefault()
  action hbSwitched()
    if disabled
      hbEnded(holdCanceled(hbHold))
  task hbRun when holdTicking(hbHold)
    every(frame, hbTicked)
  task hbExpire when hbReleased and holdSwallows(hbHold)
    after(1, hbForget)
  task hbAway when holdTicking(hbHold) and not hbPage.hasFocus
    after(1, hbEscaped)
  task hbOff key=disabled
    change(hbSwitched)
  view
    column position="relative" align-items="start"
      button id=id testId=id data-holding=(hbHold.press != none ? some("") : none) data-held=(holdHeld(hbHold) ? some("") : none) --hold-delay=some(`${delay}ms`) aria-describedby=`${id}-hint` disabled=disabled position="relative" overflow="hidden" touch-action="manipulation" user-select="none" pointerdown=hbDown pointermove=hbMoved pointerup=hbLifted pointercancel=hbCanceled key=hbKeyed keyup=hbKeyedUp focusout=hbLeft press=hbPressed contextmenu=hbMenu
        box testId=`${id}-fill` aria-hidden=true position="absolute" left=0 top=0 bottom=0 width="100%" transform-origin="0% 50%" scale=(hbMotion.prefersReducedMotion ? (holdHeld(hbHold) ? "1 1" : "0 1") : `${hbProgress} 1`) background-color="-exact-fill"
        text (holdHeld(hbHold) ? `${label}, held` : hbHold.press != none ? `${label}, holding` : label) position="relative"
      text hint id=`${id}-hint` testId=`${id}-hint`
      if hbHold.press != none
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=hbEscaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

A task's millisecond interval is a literal (docs/contract-grammar.md, Components and actions), so a delay the caller gives is counted in an `every(frame, …)` task that runs while the button is pressed: a hold comes on the first frame at or after its time, and the fill grows from that task, since a CSS `transition` over the delay moves the driver's clock to its end ([DirectManipulation](../knowledge/exact.md)). Space and Enter keep their keydown's default from the button, so a short key press clicks once through `onClick` when it comes up and a held one doesn't, and Escape, which the hidden `aria-keyshortcuts` button takes wherever focus is while the button is pressed, reaches no key handler around it. `focusout` and `exactPage().hasFocus` going false cancel a press; a `contextmenu` while a finger or a pen presses is prevented, and so is every other the button hears, since Exact's web host prevents each `contextmenu` that reaches a handler (host/web-js/events.js, `onContextmenu`). The button carries upstream's `data-holding` while it is pressed, `data-held` once it holds and `--hold-delay`, its delay, for a style to read, the words declared in the app's app.json `data` ([KernelHelpers](../knowledge/exact.md)). `inputs` names the inputs that may press, as the Photo button takes only touch and pen and lets a mouse click through; `keys=false` leaves Space and Enter to the browser. A disabled button hears no lift, so disabling it ends a press under way as cancelled. The component owns tasks, so it can't be used under a `for` over data (`type-child-resource`). The hold app's checks hold and release with a mouse, a finger and the keyboard, cancel by the tolerance, Escape, focus leaving, the window losing focus and a cancel from the browser, keep the released click of a held or cancelled press from the page, take only touch and pen on one button, disable a button mid-press, read the press and the hold on the button and keep a touch's long press from opening the browser's menu, and the WebKit check holds on Playwright's clock. Its presses answer as upstream's `bindHold` does over a recorded corpus of presses, moves, keys, cancels, waits and clicks with delays of 300, 500 and 800 ms, repeats, tolerances and refused inputs, whose script and assistive clicks follow a wait after a release, since a `press` action can't tell such a click from the release's own ([exact-requests](exact-requests.md)).

Not implemented in `bindHold`:

- `-webkit-touch-callout: none`, which keeps iOS's callout closed during a long press: Exact refuses the property (`lower-unknown-attr`)
- the browser's menu for a mouse's right-click on the button: Exact's web host prevents every `contextmenu` a handler hears, so the button keeps it closed for every input, where upstream keeps it closed only while a finger or a pen presses ([exact-requests](exact-requests.md))
- a keydown another handler prevented, which Exact's `KeyboardEvent` doesn't say
- a touch that isn't the primary one, which upstream ignores and Exact's `PointerEvent` doesn't tell apart while no other pointer is held
- an `onHold` that stops the repeats by returning `false`: an action prop returns nothing, so the caller stops them by disabling the button
- a hold button in each row of a `for` over data, since the component owns tasks

## Repeat while a button is held

hold.contract holds upstream's `bindRepeat` too, as a `RepeatState` over the hold's and transitions that give a `RepeatStep` with its effect, `step`, `end`, `step-end` or `click`, and the count. `repeatDown(state, button, pointerId, pointerType, x, y, now, allowed, bounds)` steps at once for a mouse and waits for a finger or a pen, which step at their lift or once held, so a scroll that starts on the button never steps; `bounds` is the button's `frame()` at the press, from `holdBounds(left, top, width, height)`, and `repeatMove` keeps the repeats waiting while the pointer is off it. `repeatTick(state, now, delay, interval, allowed)` steps once the press has lasted `delay` ms (`repeatDelay()`, 400) and then every `interval` ms (`repeatInterval()`, 60). `repeatKeyDown` steps at once for Space and Enter and repeats at the same pace however fast the keyboard repeats them; `repeatKeyUp`, `repeatUp`, `repeatCancel` and `repeatCanceled` end the press. `repeatClick(state, allowed)` steps once for a press with no pointer or key press behind it, such as a screen reader's or a script's; Contract's press has no `detail`, so `repeatDown` marks a pointer press and the click its release sends doesn't step again, and `repeatForget` clears the mark a task after the release.

```contract
use RepeatState, RepeatStep, holdBounds, holdKeys, holdSwallowed, holdTicking, repeatCancel, repeatCanceled, repeatClick, repeatDown, repeatForget, repeatIdle, repeatKeyDown, repeatKeyUp, repeatMove, repeatTick, repeatUp from "exact-ui-sdk/hold"

component RepeatButton
  props
    id: string
    label: string
    delay: number
    interval: number
    keys: bool
    disabled: bool
    onStep: action
    onEnd: action
  resource rbPage = exactPage() as shape HoldPageFacts
  state rbRep = repeatIdle()
  state rbReleased = false
  action rbDown(e: PointerEvent)
    let rbF = frame(id)
    rbStepped(repeatDown(rbRep, e.button, e.pointerId, e.pointerType, e.clientX, e.clientY, performanceNow(), not disabled, holdBounds(rbF.x, rbF.y, rbF.width, rbF.height)))
    rbReleased = false
  action rbMoved(e: PointerEvent)
    rbStepped(repeatMove(rbRep, e.pointerId, e.pointerType, e.buttons, e.clientX, e.clientY, not disabled))
  action rbLifted(e: PointerEvent)
    rbReleased = true
    rbStepped(repeatUp(rbRep, e.pointerId, not disabled))
  action rbCanceled(e: PointerEvent)
    rbReleased = true
    rbStepped(repeatCancel(rbRep, e.pointerId, not disabled))
  action rbEscaped()
    rbStepped(repeatCanceled(rbRep, not disabled))
  action rbLeft(e: FocusEvent)
    rbStepped(repeatCanceled(RepeatState(rbRep, refusedKey=false), not disabled))
  action rbKeyed(k: string, e: KeyboardEvent)
    if keys and holdKeys().includes(k)
      preventDefault()
      rbStepped(repeatKeyDown(rbRep, k, holdKeys(), e.repeat, e.altKey, e.ctrlKey, e.metaKey, performanceNow(), not disabled))
  action rbKeyedUp(k: string, e: KeyboardEvent)
    if keys and holdKeys().includes(k)
      preventDefault()
      rbStepped(repeatKeyUp(rbRep, k, not disabled))
  action rbStepped(rbSt: RepeatStep)
    rbRep = rbSt.state
    if rbSt.effect == "step" or rbSt.effect == "step-end" or rbSt.effect == "click"
      onStep(rbSt.count, rbSt.input)
    if rbSt.effect == "end" or rbSt.effect == "step-end" or rbSt.effect == "click"
      onEnd(rbSt.count, rbSt.input)
  action rbTicked()
    rbStepped(repeatTick(rbRep, performanceNow(), delay, interval, not disabled))
  action rbPressed()
    rbStepped(repeatClick(rbRep, not disabled))
  action rbForget()
    rbRep = repeatForget(RepeatState(rbRep, hold=holdSwallowed(rbRep.hold)))
    rbReleased = false
  action rbMenu(e: PointerEvent)
    if rbRep.hold.press != none and e.pointerType != "mouse"
      preventDefault()
  action rbSwitched()
    let rbSt = repeatCanceled(rbRep, false)
    if disabled and rbSt.effect == "end"
      rbRep = rbSt.state
      onEnd(rbSt.count, rbSt.input)
  task rbRun when holdTicking(rbRep.hold)
    every(frame, rbTicked)
  task rbExpire when rbReleased and (rbRep.pressed or holdSwallows(rbRep.hold))
    after(1, rbForget)
  task rbAway when holdTicking(rbRep.hold) and not rbPage.hasFocus
    after(1, rbEscaped)
  task rbOff key=disabled
    change(rbSwitched)
  view
    column position="relative" align-items="start"
      button label id=id testId=id data-holding=(rbRep.hold.press != none ? some("") : none) data-held=(holdHeld(rbRep.hold) ? some("") : none) --hold-delay=some(`${delay}ms`) disabled=disabled touch-action="manipulation" user-select="none" pointerdown=rbDown pointermove=rbMoved pointerup=rbLifted pointercancel=rbCanceled key=rbKeyed keyup=rbKeyedUp focusout=rbLeft press=rbPressed contextmenu=rbMenu
      if rbRep.hold.press != none
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=rbEscaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`RepeatButton` is the same component as `HoldButton` around these transitions, with the same `data-holding`, `data-held` and `--hold-delay` and the same `contextmenu` guard, as upstream's `bindRepeat` presses through `bindHold`; `keys=false` leaves Space and Enter to the browser, whose click steps once a press. A first step whose caller moves focus away ends the press at the `focusout` that follows, so it repeats no more. The caller stops the repeats at a bound by disabling the button, as Zoom in does at 400%. NumberInput's step buttons keep stepping once a press ([Enter a number](#enter-a-number)), since a frame task would keep NumberInput out of the rows of a `for` over data. The hold app's checks step and repeat with a mouse, a finger and the keyboard, wait while the pointer is off the button, never step for a cancelled finger or one lifted off the button, stop at the release, at focus leaving, at a first step that moves focus and at the bound, keep a held pen's menu closed, read the press and the hold on the button, take keys left to the browser, step once for a script's click and not for the click after a press, and step for nothing while disabled. Its steps answer as upstream's `bindRepeat` does over the same recorded corpus; each repeat comes on the first frame at or after its time.

Not implemented in `bindRepeat`:

- an `onStep` that stops the repeats by returning `false`: the caller disables the button at its bound instead
- a click another listener prevented, which Exact's press event doesn't say
- repeats at their exact time: each comes on the first frame at or after it, up to a frame late

## Pick a point on a pad

[area.contract](area.contract) is upstream's `createArea` as values: an `AreaValue` (`x`, `y`) the caller owns and an `AreaAxis` (`min`, `max`, `step`, `label`) for each axis, `areaUnit(label)` for upstream's default of 0 to 1 in steps of 0.01. `areaAt(clientX, clientY, left, top, width, height, rtl, x, y)` is the value under a point on the pad, with y from the bottom and x following the writing direction; `areaSnapped(value, x, y)` holds it on each axis's grid without floating point noise, through number.contract's `snapToStep`. `areaKey(key, shiftKey, altKey, ctrlKey, metaKey, rtl, value, x, y)` is the keyboard's target: the arrows step each axis, Shift ten steps, Page Up and Page Down move y by a tenth of its range, and Home and End go to x's ends. `areaFraction(n, axis)` is a value's place on its axis, `areaStart` and `areaTop` the thumb's place as percentages, and `areaText(value, x, y)` upstream's value text, such as "Warmth 30%, Energy 80%".

```contract
use DragPointer, dragOwns, dragPress, dragTakes from "exact-ui-sdk/drag"
use AreaAxis, AreaValue, areaAt, areaFraction, areaKey, areaSnapped, areaStart, areaText, areaTop from "exact-ui-sdk/area"

component Pad
  props
    id: string
    label: string
    value: AreaValue
    x: AreaAxis
    y: AreaAxis
    disabled: bool
    direction: enum<"ltr", "rtl">
    valueText: string
    onChange: action
    onCommit: action
  state pdDrag: option<DragPointer> = none
  state pdReason = "track-press"
  state pdAsked: option<AreaValue> = none
  state pdKeyFrom: option<AreaValue> = none
  action pdDown(e: PointerEvent)
    let pdF = frame(id)
    let pdNext = areaSnapped(areaAt(e.clientX, e.clientY, pdF.x, pdF.y, pdF.width, pdF.height, direction == "rtl", x, y), x, y)
    if e.button == 0 and dragTakes(pdDrag, e.pointerId, e.pointerType) and not disabled
      pdDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, 0, false))
      pdReason = "track-press"
      pdAsked = none
      preventDefault()
      focus(`${id}-thumb`)
      if pdNext != value
        onChange(pdNext, "track-press")
  action pdMoved(e: PointerEvent)
    let pdF = frame(id)
    let pdNext = areaSnapped(areaAt(e.clientX, e.clientY, pdF.x, pdF.y, pdF.width, pdF.height, direction == "rtl", x, y), x, y)
    let pdTaken = match pdAsked { case some(v) => value != v, case none => false }
    match pdDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          if pdTaken
            pdReason = "drag"
          if pdNext != value
            pdAsked = some(value)
            onChange(pdNext, "drag")
          else
            pdAsked = none
      case none
        pdDrag = none
  action pdEnded(e: PointerEvent)
    let pdTaken = match pdAsked { case some(v) => value != v, case none => false }
    match pdDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          pdDrag = none
          pdAsked = none
          onCommit(value, pdTaken ? "drag" : pdReason)
      case none
        pdDrag = none
  action pdStopped()
    let pdTaken = match pdAsked { case some(v) => value != v, case none => false }
    if disabled and pdDrag != none
      pdDrag = none
      pdAsked = none
      onCommit(value, pdTaken ? "drag" : pdReason)
  action pdKeySettled()
    match pdKeyFrom
      case some(v)
        pdKeyFrom = none
        if value != v
          onCommit(value, "step-key")
      case none
        pdKeyFrom = none
  action pdKeyed(k: string, e: KeyboardEvent)
    pdKeySettled()
    if not disabled
      match areaKey(k, e.shiftKey, e.altKey, e.ctrlKey, e.metaKey, direction == "rtl", value, x, y)
        case some(t)
          preventDefault()
          if areaSnapped(t, x, y) != value
            pdKeyFrom = some(value)
            onChange(areaSnapped(t, x, y), "step-key")
        case none
          pdDrag = pdDrag
  task pdDisabling key=disabled
    change(pdStopped)
  task pdKeySettle when pdKeyFrom != none
    after(1, pdKeySettled)
  view
    box id=id testId=id position="relative" width="100%" box-sizing="border-box" height=160 border-radius=6 border="1px solid -exact-separator" background-color="-exact-fill" touch-action="none" user-select="none" pointerdown=pdDown pointermove=pdMoved pointerup=pdEnded pointercancel=pdEnded
      box id=`${id}-thumb` testId=`${id}-thumb` role="slider" tabindex=(disabled ? -1 : 0) aria-label=label aria-valuemin=x.min aria-valuemax=x.max aria-valuenow=value.x aria-valuetext=(valueText == "" ? areaText(value, x, y) : valueText) aria-disabled=disabled key=pdKeyed position="absolute" left=(direction == "rtl" ? "auto" : areaStart(value, x)) right=(direction == "rtl" ? areaStart(value, x) : "auto") top=areaTop(value, y) translate=(direction == "rtl" ? "50% -50%" : "-50% -50%") width=20 height=20 border-radius=10 box-sizing="border-box" border="2px solid Canvas" box-shadow="0px 0px 0px 1px CanvasText" background-color="AccentColor" --area-x=`${areaFraction(value.x, x)}` --area-y=`${areaFraction(value.y, y)}`
```

`Pad` jumps the thumb to a press and focuses it, keeping the press from moving focus elsewhere, follows the drag with no threshold, measuring the pad at each move as upstream's does, so a page scrolled mid-drag keeps the thumb under the pointer, and commits at the lift or a cancel with the reason of the last change the caller took, `track-press` or `drag`, as a slider reports: a drag move counts once the caller's value has changed by the next move or the lift. A key commits its change a task later, and only if the caller's value changed by then, with that value, as upstream commits a key only when `set` takes it. A keyed `change` task on `disabled` ends a drag at once and commits where it was, and a pad that leaves the page mid-drag commits nothing. The thumb is a `slider` named by the caller, reading both axes in its value text. The area app's checks press, drag, step with the keys, clamp, work in right to left with the caller's value text, disable mid-drag, remove the pad mid-drag, refuse a key and a drag and commit neither, drag after the page scrolls, drag with a finger and a pen, end a drag on the window's `blur` and set a value from code. Its keys, presses, drags and values set from code answer as upstream's `createArea` does over a recorded corpus of 500 on axes of different ranges and steps, in both directions.

Not implemented in `createArea`:

- the thumb's `aria-roledescription` "2D slider", which Exact doesn't map ([exact-requests](exact-requests.md))

## Edit ranges on tracks

[spans.contract](spans.contract) is upstream's `createSpans`, `isSpanFree` and `spansMessage` as values: the caller owns its ranges, `Span`s (`id`, `track`, `start`, `end`) in its own units, such as minutes from midnight, and the component keeps a `SpansDraft` (the id, the action, `draw`, `move` or `resize`, and the spans to show) while a pointer drags. `spansGrid(min, max, step, minSize, maxSize)` holds the range, its step, and the shortest and longest span, at least a step and at most the range for 0. `spansSnap(n, grid, mode)` puts a value on the step grid from `min`, by `round`, `floor` or `ceil`, without floating point noise; `spansFit(span, keep, grid)` holds a span in the range and the sizes, keeping its `start`, its `end` or its `size`. `isSpanFree(spans, span)` says whether a span overlaps none other on its track, and `spansAllowed(spans, span, overlap)` whether it may go there. `spansValueAt(frame, axis, rtl, x, y, grid)` is the value under a point on a track, from the track's `SpanTrackFrame`, along `y` or `x`, `x` from the right in right to left, and `spansTrackAt(frames, axis, x, y)` the track under a point, else the nearest across. A draw starts in the slot pressed, `spansDrawStart`, and `spansDrawn(base, at, v, grid)` follows the pointer from there either way; a press with no drag makes a span of the caller's size, `spansClicked`; a move keeps the offset where the span was grabbed, `spansMoved(span, track, v, grabbed, grid)`, and an edge resizes, `spansResized(span, edge, v, grid)`. `spansDrafted(draft, span, overlap)` puts a span in the draft, `none` when it would overlap another, so the draft stays where it was. `spansRebased(draft, now, moved, overlap)` is upstream's answer to the owner changing its spans mid-drag: the held span on the owner's spans, or `none`, ending the drag, when the owner removed it or put another where it would drop. `spansKey(span, key, shiftKey, altKey, ctrlKey, metaKey, axis, rtl, tracks, grid)` is the keyboard: along the track the arrows move a span a step and Shift with them moves its end, across they move it to the track before or after in `tracks`, and Delete or Backspace removes it; `spansKeyMoves` says whether a step changed it. `spanStyle(span, grid, axis, lane, lanes)` is upstream's style text, and `spanAlong`, `spanLength`, `spanAcross` and `spanBreadth` its parts as percentages; `spansLabel(span)` is upstream's default label and `spansMessage(type, label)` its messages ("Added …", "Deleted …", "Put back …").

```contract
use DragPointer, dragFollowed, dragListens, dragOwns, dragPress, dragReaches, dragTakes, dragThreshold from "exact-ui-sdk/drag"
use Span, SpanTrackFrame, SpansDraft, SpansGrid, span, spanAlong, spanLength, spanTrackFrame, spansAllowed, spansClicked, spansDrafted, spansDrawStart, spansDrawn, spansFrameOf, spansKey, spansKeyMoves, spansMessage, spansMoved, spansOf, spansRebased, spansReplaced, spansResized, spansShown, spansTrackAt, spansValueAt from "exact-ui-sdk/spans"

fn bookingId(id: string, s: string): string = `${id}-${encodeURIComponent(s)}`
fn bookingClock(m: number): string = `${floor(m / 60)}:${m - floor(m / 60) * 60 < 10 ? "0" : ""}${m - floor(m / 60) * 60}`
fn bookingName(s: Span): string = `${s.id}, ${s.track} ${bookingClock(s.start)} to ${bookingClock(s.end)}`
fn bookingFrame(frames: SpanTrackFrame[], track: string): SpanTrackFrame = match spansFrameOf(frames, track) { case some(f) => f, case none => spanTrackFrame(track, 0, 0, 0, 0) }
fn bookingAt(tracks: string[], track: string): string = `${max(0, tracks.indexOf(track)) * 100 / (tracks.length > 0 ? tracks.length : 1)}%`
fn bookingBreadth(tracks: string[]): string = `${100 / (tracks.length > 0 ? tracks.length : 1)}%`
fn bookingHint(axis: string): string = axis == "y" ? "Arrows move a booking, Shift with Up and Down moves its end, Left and Right move it to another day, Delete removes it." : "Arrows move a booking, Shift with Left and Right moves its end, Up and Down move it to another row, Delete removes it."
fn bookingText(spans: Span[]): string = spans.map(s => `${s.id}:${s.track}:${s.start}:${s.end}`).join(",")

component Bookings
  props
    id: string
    label: string
    tracks: string[]
    spans: Span[]
    grid: SpansGrid
    size: number
    axis: enum<"x", "y">
    direction: enum<"ltr", "rtl">
    overlap: bool
    locked: string[]
    made: string
    onChange: action
    onSay: action
  state bkDrag: option<DragPointer> = none
  state bkDraft: option<SpansDraft> = none
  state bkMoved = false
  state bkAction = ""
  state bkKey = ""
  state bkEdge = ""
  state bkTrack = ""
  state bkGrabbed = 0
  state bkFrames: SpanTrackFrame[] = []
  state bkBefore: Span[] = []
  state bkFocus = ""
  state bkSaid = ""
  state bkSaidAction = ""
  state bkSaidFrom: Span[] = []
  action bkPress(e: PointerEvent, key: string, action: string, edge: string, track: string)
    let frames = tracks.map(t => spanTrackFrame(t, frame(bookingId(id, t)).x, frame(bookingId(id, t)).y, frame(bookingId(id, t)).width, frame(bookingId(id, t)).height))
    if e.button == 0 and dragTakes(bkDrag, e.pointerId, e.pointerType) and bkDraft == none
      bkDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
      bkMoved = false
      bkAction = action
      bkKey = key
      bkEdge = edge
      bkTrack = track
      bkFrames = frames
      bkBefore = spans
      bkGrabbed = match spansOf(spans, key) { case some(s) => spansValueAt(bookingFrame(frames, s.track), axis, direction == "rtl", e.clientX, e.clientY, grid) - s.start, case none => 0 }
  action bkSpanDown(key: string, edge: string, e: PointerEvent)
    stopPropagation()
    match spansOf(spans, key)
      case some(s)
        if not locked.includes(key)
          bkPress(e, key, edge == "" ? "move" : "resize", edge, s.track)
      case none
        bkDrag = bkDrag
  action bkTrackDown(track: string, e: PointerEvent)
    bkPress(e, made, "draw", "", track)
  action bkMovedTo(e: PointerEvent)
    match bkDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          bkDrag = some(dragFollowed(d, e.clientX, e.clientY))
          bkFollow(match bkDraft { case some(x) => x, case none => SpansDraft(id=bkKey, action=bkAction, spans=spans) }, tracks.map(t => spanTrackFrame(t, frame(bookingId(id, t)).x, frame(bookingId(id, t)).y, frame(bookingId(id, t)).width, frame(bookingId(id, t)).height)), e.clientX, e.clientY, d.x, d.y)
      case none
        bkDrag = none
  action bkFollow(cur: SpansDraft, frames: SpanTrackFrame[], x: number, y: number, px: number, py: number)
    let at = spansDrawStart(bookingFrame(bkFrames, bkTrack), axis, direction == "rtl", px, py, grid)
    let base = span(bkKey, bkTrack, at, at + grid.step)
    let onTrack = match spansTrackAt(frames, axis, x, y) { case some(f) => f.track, case none => bkTrack }
    let next = bkAction == "draw" ? spansDrawn(base, at, spansValueAt(bookingFrame(frames, bkTrack), axis, direction == "rtl", x, y, grid), grid) : match spansOf(spans, bkKey) { case some(s) => bkAction == "resize" ? spansResized(s, bkEdge, spansValueAt(bookingFrame(frames, s.track), axis, direction == "rtl", x, y, grid), grid) : spansMoved(s, onTrack, spansValueAt(bookingFrame(frames, onTrack), axis, direction == "rtl", x, y, grid), bkGrabbed, grid), case none => base }
    match spansDrafted(cur, next, overlap)
      case some(nd)
        bkDraft = some(nd)
        bkMoved = true
      case none
        bkDraft = some(cur)
  action bkLifted(e: PointerEvent)
    let was = bkDraft
    match bkDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          bkDrag = none
          bkDraft = none
          if not d.started
            bkClicked(d)
          else
            match was
              case some(x)
                if bkMoved
                  bkCommit(x.spans, x.id, x.action, "drag")
              case none
                bkDrag = none
      case none
        bkDrag = none
  action bkClicked(d: DragPointer)
    let at = spansDrawStart(bookingFrame(bkFrames, bkTrack), axis, direction == "rtl", d.x, d.y, grid)
    let s = spansClicked(span(bkKey, bkTrack, at, at + grid.step), at, size, grid)
    if bkAction == "draw" and size > 0 and spansAllowed(spansReplaced(spans, s), s, overlap)
      bkCommit(spansReplaced(spans, s), s.id, "draw", "drag")
  action bkCommit(next: Span[], key: string, action: string, reason: string)
    bkSaid = key
    bkSaidAction = action
    bkSaidFrom = spans
    onChange(next, reason, action, key)
  action bkSettled()
    match spansOf(spans, bkSaid)
      case some(s)
        if bkSaidAction != "delete" and spansOf(bkSaidFrom, bkSaid) != some(s)
          onSay(spansMessage(bkSaidAction, bookingName(s)))
      case none
        match spansOf(bkSaidFrom, bkSaid)
          case some(s)
            if bkSaidAction == "delete"
              onSay(spansMessage("delete", bookingName(s)))
          case none
            bkSaid = ""
    bkSaid = ""
    bkSaidFrom = []
  action bkEnded(e: PointerEvent)
    match bkDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          bkCanceled()
      case none
        bkDrag = none
  action bkCanceled()
    match bkDrag
      case some(d)
        if d.started and bkAction != "draw"
          onSay(spansMessage("cancel", match spansOf(bkBefore, bkKey) { case some(s) => bookingName(s), case none => bkKey }))
      case none
        bkDrag = none
    bkDrag = none
    bkDraft = none
  action bkKeyed(key: string, k: string, e: KeyboardEvent)
    match spansOf(spans, key)
      case some(s)
        let step = spansKey(s, k, e.shiftKey, e.altKey, e.ctrlKey, e.metaKey, axis, direction == "rtl", tracks, grid)
        if step.handled and bkDraft == none and not locked.includes(key)
          preventDefault()
          if step.action == "delete"
            bkCommit(spans.filter(o => o.id != key), key, "delete", "remove-press")
          else if spansKeyMoves(step, s) and spansAllowed(spansReplaced(spans, step.span), step.span, overlap)
            bkCommit(spansReplaced(spans, step.span), key, step.action, "move-key")
            if step.span.track != s.track
              bkFocus = key
      case none
        bkDrag = bkDrag
  action bkRefocus()
    if bkFocus != ""
      focus(bookingId(id, `span-${bkFocus}`))
      bkFocus = ""
  action bkRebase()
    match bkDraft
      case some(x)
        match spansRebased(x, spans, bkMoved, overlap)
          case some(nd)
            bkDraft = some(nd)
          case none
            bkDrag = none
            bkDraft = none
      case none
        if bkDrag != none and bkAction != "draw" and not spansHas(spans, bkKey)
          bkDrag = none
  task bkSettle when bkSaid != ""
    after(1, bkSettled)
  task bkRefocusing when bkFocus != ""
    after(1, bkRefocus)
  task bkRebasing key=bookingText(spans)
    change(bkRebase)
  view
    box role="group" aria-label=label direction=direction position="relative"
      box position="relative" height=(axis == "y" ? 600 : tracks.length * 48) touch-action="none" user-select="none"
        for t, i in tracks key=t
          box id=bookingId(id, t) testId=bookingId(id, t) role="group" aria-label=t position="absolute" left=(axis == "y" ? bookingAt(tracks, t) : "0%") width=(axis == "y" ? bookingBreadth(tracks) : "100%") top=(axis == "y" ? 0 : i * 48) height=(axis == "y" ? 600 : 44) box-sizing="border-box" border="1px solid -exact-separator" background-color="-exact-fill" pointerdown=bkTrackDown(t) pointermove=bkMovedTo pointerup=bkLifted pointercancel=bkEnded
        for s in spansShown(spans, bkDraft) key=s.id
          button s.id id=bookingId(id, `span-${s.id}`) aria-label=bookingName(s) testId=bookingId(id, `span-${s.id}`) aria-describedby=bookingId(id, "hint") position="absolute" left=(axis == "y" ? bookingAt(tracks, s.track) : (direction == "rtl" ? "auto" : spanAlong(s, grid))) right=(axis == "y" ? "auto" : (direction == "rtl" ? spanAlong(s, grid) : "auto")) width=(axis == "y" ? bookingBreadth(tracks) : spanLength(s, grid)) top=(axis == "y" ? spanAlong(s, grid) : `${max(0, tracks.indexOf(s.track)) * 48}px`) height=(axis == "y" ? spanLength(s, grid) : "44px") box-sizing="border-box" padding=1 overflow="hidden" font-size="min(-exact-caption2, 11px)" line-height=1.1 text-align="start" opacity=(locked.includes(s.id) ? 0.6 : 1) touch-action="none" pointerdown=bkSpanDown(s.id, "") pointermove=bkMovedTo pointerup=bkLifted pointercancel=bkEnded key=bkKeyed(s.id)
            box testId=bookingId(id, `end-${s.id}`) aria-hidden=true position="absolute" left=(axis == "y" ? "0%" : (direction == "rtl" ? "0px" : "auto")) right=(axis == "y" ? "auto" : (direction == "rtl" ? "auto" : "0px")) bottom=0 top=(axis == "y" ? "auto" : "0px") width=(axis == "y" ? "100%" : "8px") height=(axis == "y" ? "8px" : "100%") cursor=(axis == "y" ? "ns-resize" : "ew-resize") touch-action="none" pointerdown=bkSpanDown(s.id, "end") pointermove=bkMovedTo pointerup=bkLifted pointercancel=bkEnded
      text bookingHint(axis) id=bookingId(id, "hint") position="absolute" width=1 height=1 overflow="hidden" opacity=0
      if (match bkDrag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=bkCanceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`Bookings` draws its tracks side by side, or one under another for a horizontal timeline, and every booking in one keyed `for` placed by its track's place, so a booking moved to another day keeps its element and the pointer it holds ([DragHelpers](../knowledge/exact.md)). A press on a booking stops at it, so its track draws nothing, as upstream's track ignores presses on its spans; its end is a handle of its own. A keyed `change` task on the caller's spans rebases the draft whenever they change. A drop asks once, through `onChange` with its reason, action and id, and a task later reads the caller's spans and says what that booking is then, if it changed: what was added, moved or resized, or that it was deleted, so a refused change says nothing, as upstream announces only when `set` takes it; Escape, from the hidden button, puts a drag back and says so. A drag measures the tracks at each move, as upstream's does, so a page scrolled mid-drag drops where the pointer is, and a press on a booking the caller removes before the drag starts lets go of its pointer, so the next finger can drag. `made` is the id the next drawn booking takes, new for each draw, as upstream's `create` gives each span its own id; the page counts its draws for it. In a horizontal timeline from right to left a booking's end is its left edge, so its end handle sits there, and each timeline's hint names the keys that move along it, Shift with Up and Down on a vertical one and with Left and Right on a horizontal one. A booking moved to another track by the keys keeps focus. Each booking shows its id and reads its whole label. The spans app's checks move a booking across days, resize its end within the limits, cancel with Escape, draw and click to make bookings, step with the keys, refuse an overlap, keep the bookings the caller adds mid-drag, end a drag whose booking the caller removes or whose place it takes, make and say nothing for a press the browser takes over and make one booking for a tap after it, drag with a finger and a pen while a second finger presses, let a finger drag after the caller removes the booking another finger pressed, refuse a delete and a move and say nothing, drop where the pointer is after the page scrolls, make two bookings in an empty room, and make, step and resize bookings on a right-to-left timeline. Its keys, drags, draws, clicks, updates, removals, values and styles answer as upstream's `createSpans` and `isSpanFree` do over a recorded corpus of 700 on vertical and horizontal tracks, in both directions, with and without overlap, owner changes and sizes, and its messages are upstream's. A booking's keyboard move with its overlap test and a drag's step took one evaluation each over 10,000 bookings (probe, [DirectManipulation](../knowledge/exact.md)); the recipe draws every booking, so what the page can draw bounds it first. A drag near a track's edge can scroll it with [auto-scroll.contract](#scroll-while-dragging).

Not implemented in `createSpans`:

- `inset-inline-start` in `spanStyle`'s parts for the page to place a span by its writing direction: Contract refuses logical properties, so `Bookings` places a span from the left or the right by its `direction`
- a key typed in a field inside a span left to the field: a key handler can't tell which element a key came from, so such a field's own key handler stops it

Upstream's `stackSpans` lays overlapping spans side by side: each span takes the lowest lane free at its start, in order of start and, at one start, longest first, so a span that starts where another ends takes its lane, and the spans that overlap one another, directly or through others, share a lane count. Contract has no fold or recursion, so spans.contract works the lanes out in one-item `for` stages, one evaluation each: `spansStack(spans)` sorts the spans by track, start and length, each `spansStackLane(stack, lane)` places one lane, the chain of spans no lower lane takes, found by sorting and pointer jumping, and `spansStacked(stack)` gives each span its `SpanLane` (`id`, `lane`, `lanes`), in the order of the spans given, which `spanLaneAt(lanes, i)` reads and `spanStyle`, `spanAcross` and `spanBreadth` take. `Agenda` draws spans in their lanes that way:

```contract
use Span, SpansGrid, spanAlong, spanLaneAt, spanLength, spansStack, spansStackLane, spansStacked from "exact-ui-sdk/spans"

fn agendaId(id: string, s: string): string = `${id}-${encodeURIComponent(s)}`
fn agendaLeft(tracks: string[], track: string, lane: number, lanes: number): string = `${(max(0, tracks.indexOf(track)) + (lanes > 0 ? lane / lanes : 0)) * 100 / max(1, tracks.length)}%`
fn agendaWidth(tracks: string[], lanes: number): string = `${100 / max(1, tracks.length) / max(1, lanes)}%`

component Agenda
  props
    id: string
    label: string
    tracks: string[]
    spans: Span[]
    grid: SpansGrid
  view
    box role="group" aria-label=label position="relative" height=600
      for t in tracks key=t
        box testId=agendaId(id, t) position="absolute" left=agendaLeft(tracks, t, 0, 0) width=agendaWidth(tracks, 0) top=0 height=600 box-sizing="border-box" border="1px solid -exact-separator"
      for st0 in [spansStack(spans)] key="stack"
        for st1 in [spansStackLane(st0, 0)] key="lane-0"
          for st2 in [spansStackLane(st1, 1)] key="lane-1"
            for st3 in [spansStackLane(st2, 2)] key="lane-2"
              for st4 in [spansStackLane(st3, 3)] key="lane-3"
                for st5 in [spansStackLane(st4, 4)] key="lane-4"
                  for st6 in [spansStackLane(st5, 5)] key="lane-5"
                    for st7 in [spansStackLane(st6, 6)] key="lane-6"
                      for st8 in [spansStackLane(st7, 7)] key="lane-7"
                        for st9 in [spansStackLane(st8, 8)] key="lane-8"
                          for st10 in [spansStackLane(st9, 9)] key="lane-9"
                            for st11 in [spansStackLane(st10, 10)] key="lane-10"
                              for st12 in [spansStackLane(st11, 11)] key="lane-11"
                                for lanes in [spansStacked(st12)] key="lanes"
                                  for s, i in spans key=s.id
                                    text s.id testId=agendaId(id, `span-${s.id}`) position="absolute" left=agendaLeft(tracks, s.track, spanLaneAt(lanes, i).lane, spanLaneAt(lanes, i).lanes) width=agendaWidth(tracks, spanLaneAt(lanes, i).lanes) top=spanAlong(s, grid) height=spanLength(s, grid) box-sizing="border-box" padding=1 overflow="hidden" border="1px solid -exact-separator" background-color="-exact-fill"
```

The supported input is up to 12 lanes on a track, one stage each, and up to 1,400 spans in all, with distinct ids: 1,400 stacked into 12 lanes in a stage each, and 1,600 stopped the page, past the 65,536 list steps one evaluation may take (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)). A span past the twelfth lane gets `lanes` 0, which `spanStyle` and `spanBreadth` read as no lane, so it shows across its track. `Bookings` refuses overlaps and draws no lanes; a calendar whose bookings may overlap wraps its `for` over the shown spans in the same stages. The spans app's checks lay out upstream's example, stack 1,400 overlapping spans into 12 lanes and a row of 1,400 touching ones into one, and show a thirteenth span past the lanes across its track, and its stacks answer as upstream's `stackSpans` does over a recorded corpus of 500, `spans-stack-corpus.mjs`, on one to three tracks, with equal, touching and empty spans, up to 89 spans on one track and up to 12 lanes.

## Preview a choice before keeping it

Upstream's `createPreview` keeps a preview beside the chosen value, so the page shows the preview while there is one and the value otherwise, and choosing is a step of its own. In Exact the caller keeps both, and a component reports each preview through an action prop, as `PreviewPicker` does for a group of radio buttons: `previewShows(key, value, disabled)` is upstream's rule, nothing for the chosen option or a disabled one.

```contract
use DragPointer, dragOwns, dragPress, dragTakes from "exact-ui-sdk/drag"
use RovingItem, rovingKey, rovingStop from "exact-ui-sdk/roving"

fn previewId(id: string, key: string): string = `${id}-${encodeURIComponent(key)}`
fn previewShows(key: string, value: string, disabled: string[]): string = key != "" and not disabled.includes(key) and key != value ? key : ""
fn previewUnder(id: string, options: string[], hit: option<string>): string = match hit { case some(h) => match options.filter(o => previewId(id, o) == h).at(0) { case some(o) => o, case none => "" }, case none => "" }

component PreviewPicker
  props
    id: string
    label: string
    options: string[]
    value: string
    preview: string
    disabled: string[]
    hover: bool
    onPreview: action
    onChoose: action
    onSay: action
  state pvDrag: option<DragPointer> = none
  state pvFocused = ""
  state pvSwallow = false
  state pvReleased = false
  state pvEscapedPointer = 0 - 1
  state pvSaying = false
  state pvKey = ""
  state pvSaidFrom = ""
  action pvShow(key: string, reason: string)
    let next = previewShows(key, value, disabled)
    if next != preview
      pvSaying = next != "" and reason == "list-navigation"
      pvSaidFrom = preview
      onPreview(next, reason)
  action pvSettled()
    if pvSaying and preview != pvSaidFrom and preview != ""
      onSay(`Previewing ${preview}. Enter to keep it.`)
    pvSaying = false
  action pvClear(reason: string)
    if preview != ""
      onPreview("", reason)
  action pvChoose(key: string)
    let target = key == "" ? preview : key
    if target != "" and not disabled.includes(target)
      onChoose(target)
    pvClear("item-press")
  action pvDown(key: string, e: PointerEvent)
    pvReleased = false
    pvSwallow = false
    if e.pointerId == pvEscapedPointer
      pvEscapedPointer = 0 - 1
    if e.button == 0 and dragTakes(pvDrag, e.pointerId, e.pointerType)
      pvDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, 0, false))
      pvKey = key
      pvShow(key, "item-hover")
  action pvMoved(e: PointerEvent)
    let under = previewUnder(id, options, elementFromPoint(e.clientX, e.clientY))
    match pvDrag
      case some(d)
        if dragOwns(d, e.pointerId) and previewShows(under, value, disabled) != preview
          pvShow(under, "item-hover")
      case none
        pvDrag = none
  action pvLifted(e: PointerEvent)
    let landed = previewUnder(id, options, elementFromPoint(e.clientX, e.clientY))
    if e.pointerId == pvEscapedPointer
      pvReleased = true
      pvSwallow = true
      pvEscapedPointer = 0 - 1
    match pvDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          pvDrag = none
          pvReleased = true
          pvSwallow = true
          if landed != "" and landed != value
            pvChoose(landed)
          else
            pvClear(landed != "" ? "item-press" : "focus-out")
      case none
        pvDrag = none
  action pvCanceled(e: PointerEvent)
    match pvDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          pvDrag = none
          pvClear("focus-out")
      case none
        pvDrag = none
  action pvEscaped()
    match pvDrag
      case some(d)
        pvEscapedPointer = d.pointer
      case none
        pvEscapedPointer = 0 - 1
    pvDrag = none
    pvClear("escape-key")
  action pvKeyed(key: string, k: string, e: KeyboardEvent)
    let next = rovingKey(options.map(o => RovingItem(key=o, disabled=false, focusable=true, preferred=false)), key, k, "horizontal", false, false, e.altKey, e.ctrlKey or e.metaKey)
    if k == "Enter" or k == " "
      preventDefault()
      pvChoose(preview != "" ? preview : key)
    else if k == "Escape" and preview != ""
      preventDefault()
      pvClear("escape-key")
    else if next != ""
      preventDefault()
      pvFocused = next
      focus(previewId(id, next))
      pvShow(next, "list-navigation")
  action pvPressed(key: string)
    if pvSwallow
      pvSwallow = false
    else
      pvChoose(key)
  action pvHovered(key: string, on: bool)
    if hover and pvDrag == none
      if on
        pvShow(key, "item-hover")
      else
        pvClear("item-hover")
  action pvLeft(e: FocusEvent)
    if pvDrag == none and not (match e.relatedTarget { case some(t) => t.startsWith(`${id}-`), case none => false })
      pvClear("focus-out")
  action pvDropped()
    pvDrag = none
    pvClear("focus-out")
  action pvForget()
    pvSwallow = false
    pvReleased = false
  task pvExpire when pvReleased and pvSwallow
    after(1, pvForget)
  task pvSettle when pvSaying
    after(1, pvSettled)
  task pvGone when pvDrag != none and not options.includes(pvKey)
    after(1, pvDropped)
  view
    row id=id role="radiogroup" aria-label=label gap=4 flex-wrap="wrap" position="relative" touch-action="none"
      for o in options key=o
        button o id=previewId(id, o) testId=previewId(id, o) role="radio" aria-checked=(o == value) aria-disabled=disabled.includes(o) tabindex=(o == rovingStop(options.map(p => RovingItem(key=p, disabled=false, focusable=true, preferred=(p == value))), pvFocused) ? 0 : -1) user-select="none" pointerdown=pvDown(o) pointermove=pvMoved pointerup=pvLifted pointercancel=pvCanceled key=pvKeyed(o) press=pvPressed(o) hover=pvHovered(o) focusout=pvLeft
      if pvDrag != none
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=pvEscaped position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

A press on an option previews it and the option holds the pointer, so `elementFromPoint` names the option under it as it slides; releasing over one chooses it and takes the click of that release, and releasing off them, Escape from the hidden button or a cancel from the browser puts the chosen one back, the release after Escape clicking nothing. An option the caller removes while a pointer slides from it ends the slide a task later and puts the chosen one back, since its lift no longer reaches the picker, so the next finger can slide. The arrows move focus through roving.contract and preview the option they reach, and a task later, if the caller shows that preview, say "Previewing Sans. Enter to keep it." with what it shows, as upstream announces only the keyboard previews `set` takes; Enter and Space choose the preview or the focused option, Escape clears the preview, and focus leaving the group clears it unless a pointer is sliding. With `hover`, a pointer over an option previews it and leaving puts the chosen one back. The radio buttons handle their own arrows, so the host's moves the choice on none. The preview app's checks slide with a mouse and a finger, cancel three ways, drive the keys, refuse a keyboard preview and say nothing, remove the font a finger slides from and choose with the next finger, hover the themes, and preview and keep nothing for the chosen and the disabled themes.

## Animate something in and out

Upstream's `animateIn` and `animateOut` are a recipe in Exact. An element's entrance is an `animation`, a `keyframes` it plays as it mounts. Its exit is a `transition` the component runs on the element itself: the component keeps the keys it shows in its own state, so a key the caller removes stays in the page, `inert`, while its `opacity` runs to 0, and leaves once a frame task has waited out the 200 ms the transition declares, as upstream's `animateOut` keeps an element with `data-ending-style` and `inert` until its `done` unmounts it. Since the leaving element is the one that was shown, a key the caller brings back during its exit takes it back: its opacity turns around and runs back to 1 from where the exit had reached, as upstream's `animateIn` lets a leaving element ease back. Exact's own `-exact-exit-animation` keeps a leaving element too, but a key brought back while it plays mounts a new copy beside the leaving one ([MotionHelpers](../knowledge/exact.md)), so the recipe keeps the element itself. Keyframes and transitions animate paint and transform properties, such as `opacity`, `translate` and `scale`, not layout ones. `exactViewport().prefersReducedMotion` is the person's reduced-motion preference, which Exact hands the app to honour and does not apply itself: while it holds, the recipe binds the animation and the transition to `"none"` and shows the caller's keys as they are, so an element comes and goes at once, as upstream's reduced-motion rule leaves it.

```contract
keyframes noteIn
  from opacity=0 translate="0px 8px"
  to opacity=1 translate="0px 0px"

shape Motion
  prefersReducedMotion: bool

shape NoteEnd
  key: string
  at: number

component SavedNotes
  props
    notes: string[]
    onDismiss: action
  resource snMotion = exactViewport() as shape Motion
  state snShown: string[] = notes
  state snEnds: NoteEnd[] = []
  derive snRows = snMotion.prefersReducedMotion ? notes : snShown.concat(notes.filter(k => not snShown.includes(k)))
  action snSynced()
    let rows = snRows
    let kept = snEnds.filter(e => not notes.includes(e.key))
    snShown = rows
    snEnds = kept.concat(rows.filter(k => not notes.includes(k) and not kept.map(e => e.key).includes(k)).map(k => NoteEnd(key=k, at=performanceNow() + 200)))
  action snTick()
    let gone = snEnds.filter(e => e.at <= performanceNow()).map(e => e.key)
    snShown = snShown.filter(k => not gone.includes(k))
    snEnds = snEnds.filter(e => not gone.includes(e.key))
  task snWatch key=notes.join("\u{1F}")
    change(snSynced)
  task snEnding when snEnds.length > 0
    every(frame, snTick)
  view
    column gap=8
      for key in snRows key=key
        row testId=key role="status" gap=8 align-items="center" flex-wrap="wrap" padding=8 background-color="-exact-fill" animation=(snMotion.prefersReducedMotion ? "none" : "noteIn 200ms ease-out") opacity=(notes.includes(key) ? 1 : 0) transition=(snMotion.prefersReducedMotion ? "none" : "opacity 200ms ease-in") inert=(not notes.includes(key))
          text "Saved"
          button "Dismiss" testId=`${key}-dismiss` aria-label="Dismiss" press=onDismiss(key)
```

The caller keeps the messages, removes one in `onDismiss` and brings one back by adding its key again. The component shows the keys it kept, a leaving one in its place, followed by any key the caller has added; after each change of the caller's list a keyed `change` task notes each removed key with the time its exit ends, and a frame task removes it then, unless the caller has brought it back. A button that turns inert with focus on it drops focus to the page, so the presence app's caller moves focus to its Save button in the same action, `focus("save")`. Each message is a `status`, so a screen reader reads it as it arrives. Exact tells no handler when a motion starts or ends: `transitionend=` is refused (`lower-unknown-attr`, which says to change state with a gated task's `after(ms, action)` of the length the motion declares), so the frame task waits out the length the transition declares, as [the panel recipe](#animate-a-panel-open-and-closed) reports a settled panel. Keys must not hold U+001F, and a caller holds each key once.

The presence app's checks see each message play `noteIn` as it mounts and an `opacity` transition as it is dismissed, inert during its exit and gone after it, with focus on Save; with reduced motion, neither runs and a dismissed message leaves in the same commit; a message brought back during its exit stays the same element, no longer inert, with no second entrance; and bringing back a message that is there adds nothing. A check in WebKit 2388 on a real clock sees a message brought back 75 ms into its exit turn around on the same element from the opacity it had reached, rising again, end fully shown and alone, and a later dismissal remove it. Under the agent's clock the exit has not moved when a check brings the message back within the same step, so Chromium runs no transition back there, and the turn is checked in WebKit ([MotionHelpers](../knowledge/exact.md)).

Not implemented in `animateOut`:

- an exit for a popover the browser hides, by Escape, a press outside or its invoker, or one `hidePopover` hides, which Exact hides at once ([exact-requests](exact-requests.md))

## Animate a panel open and closed

Upstream's `bindPanel` animates a panel's height between 0 and its content as it opens and closes, keeps it in the page while it closes and moves focus out of a panel that closes around it. In Exact a panel that stays in the page does that with a `transition` on its `height`, the one layout property Exact's transitions animate, between pixel heights, as upstream hands its `size` the measured height while the panel animates and `auto` once it is open: WebKit 2388 runs no transition to `auto`, even with `interpolate-size`. The Faq draws each panel's height from the open keys it last saw, not from `expanded` itself, and a keyed `change` task runs after each commit that changes `expanded`, from the Faq's own request or from the caller, and starts the change of each panel whose key moved: a panel that opens has its `height` bound to its content's height, read with `frame()`, and to `"auto"` once the transition has run, so the open panel follows its content; one that closes has it bound to the panel's own height, read the same way, and a frame later to `"0px"`, so the transition runs from where the panel is, an opening cut short included. So a change the caller makes itself, such as closing every panel from elsewhere, animates and settles as a press does. The panel has `box-sizing="border-box"`, `overflow="hidden"` and a `transition` of `height`, and is `inert` as soon as the caller holds it closed, which takes what it holds out of the Tab order, the accessibility tree and find in page at once, as upstream's `inert` and then its `hidden` do.

```contract
use idPart from "exact-ui-sdk/attrs"

shape Question
  key: string
  question: string
  answer: string

shape PanelSettle
  key: string
  open: bool
  at: number
  px: number

shape PanelMotion
  prefersReducedMotion: bool

fn faqKeys(keys: string[]): string = `\u{1F}${keys.join("\u{1F}")}\u{1F}`
fn faqHas(keys: string, key: string): bool = keys.includes(`\u{1F}${key}\u{1F}`)
fn faqIdle(): PanelSettle = PanelSettle(key="", open=false, at=0, px=0)
fn faqClosing(s: PanelSettle, now: number): PanelSettle = s.key == "" or s.open or s.px <= 0 ? s : PanelSettle(key=s.key, open=false, at=now + 200, px=0)
fn faqKept(s: option<PanelSettle>, key: string): PanelSettle = match s { case some(m) => m.key == key ? m : faqIdle(), case none => faqIdle() }
fn faqHeight(s: option<PanelSettle>, key: string, open: bool): string = match s { case some(m) => m.key == key and m.open == open ? `${m.px}px` : (open ? "auto" : "0px"), case none => open ? "auto" : "0px" }

component Faq
  props
    id: string
    questions: Question[]
    expanded: string[]
    onExpanded: action
    onSettled: action
  resource fqMotion = exactViewport() as shape PanelMotion
  state fqShown = faqKeys(expanded)
  state fqAsked = ""
  state fqInstant = false
  state fqMoving: PanelSettle[] = []
  state fqSizes: PanelSettle[] = []
  action fqToggled(key: string)
    fqAsk(expanded.includes(key) ? expanded.filter(k => k != key) : expanded.concat([key]), false)
  action fqClosed(key: string)
    focus(`${id}-${idPart(key)}-trigger`)
    fqAsk(expanded.filter(k => k != key), false)
  action fqAll(open: bool)
    let had = faqKeys(expanded)
    fqAsk(open ? expanded.concat(questions.map(q => q.key).filter(k => not faqHas(had, k))) : [], true)
  action fqAsk(next: string[], instant: bool)
    let had = faqKeys(expanded)
    let has = faqKeys(next)
    let still = instant or fqMotion.prefersReducedMotion
    let moved = still ? questions.map(q => q.key).filter(k => faqHas(had, k) != faqHas(has, k)) : []
    fqAsked = still ? has : ""
    onExpanded(next, moved.filter(k => faqHas(has, k)), moved.filter(k => not faqHas(has, k)))
  action fqSynced()
    let has = faqKeys(expanded)
    let moved = questions.map(q => q.key).filter(k => faqHas(fqShown, k) != faqHas(has, k))
    let movedKeys = faqKeys(moved)
    let asked = fqAsked != "" and questions.filter(q => faqHas(fqAsked, q.key) != faqHas(has, q.key)).length == 0
    let still = asked or fqMotion.prefersReducedMotion
    let at = performanceNow() + 200
    fqShown = has
    fqAsked = ""
    fqInstant = still
    let sizes = questions.map((q, i) => faqHas(movedKeys, q.key) ? (still ? faqIdle() : PanelSettle(key=q.key, open=faqHas(has, q.key), at=at, px=frame(`${id}-${idPart(q.key)}-${faqHas(has, q.key) ? "content" : "panel"}`).height)) : faqKept(fqSizes.at(i), q.key))
    let moving = fqMoving.filter(s => not faqHas(movedKeys, s.key)).concat(sizes.filter(s => s.key != "" and faqHas(movedKeys, s.key)))
    fqMoving = moving
    fqSizes = moving.length == 0 ? [] : sizes
    if still and not asked and moved.length > 0
      onSettled(moved.filter(k => faqHas(has, k)), moved.filter(k => not faqHas(has, k)))
  action fqTick()
    let now = performanceNow()
    if fqMoving.filter(s => s.at <= now or (not s.open and s.px > 0)).length > 0
      fqStep(now)
  action fqStep(now: number)
    let open = faqKeys(expanded)
    let present = faqKeys(questions.map(q => q.key))
    let due = fqMoving.filter(s => s.at <= now and faqHas(open, s.key) == s.open and faqHas(present, s.key))
    let moving = fqMoving.filter(s => s.at > now).map(s => faqClosing(s, now))
    fqMoving = moving
    fqSizes = moving.length == 0 ? [] : fqSizes.map(s => s.at > now ? faqClosing(s, now) : faqIdle())
    if due.length > 0
      onSettled(due.filter(s => s.open).map(s => s.key), due.filter(s => not s.open).map(s => s.key))
  action fqLeft(key: string, e: FocusEvent)
    let dropped = match e.relatedTarget { case some(t) => false, case none => true }
    if dropped and not expanded.includes(key)
      focus(`${id}-${idPart(key)}-trigger`)
  task fqWatch key=faqKeys(expanded)
    change(fqSynced)
  task fqSettles when fqMoving.length > 0
    every(frame, fqTick)
  view
    column gap=4
      row gap=8
        button "Open all" testId=`${id}-open-all` press=fqAll(true)
        button "Close all" testId=`${id}-close-all` press=fqAll(false)
      for q, i in questions key=q.key
        for part in [`${id}-${idPart(q.key)}`] key=0
          column
            button q.question id=`${part}-trigger` testId=`${part}-trigger` aria-expanded=expanded.includes(q.key) aria-controls=`${part}-panel` text-align="start" press=fqToggled(q.key)
            column id=`${part}-panel` testId=`${part}-panel` role="region" aria-labelledby=`${part}-trigger` height=(fqSizes.length == 0 ? (faqHas(fqShown, q.key) ? "auto" : "0px") : faqHeight(fqSizes.at(i), q.key, faqHas(fqShown, q.key))) box-sizing="border-box" overflow="hidden" transition=(fqInstant or fqMotion.prefersReducedMotion ? "none" : "height 200ms ease-out") inert=(not expanded.includes(q.key)) focusout=fqLeft(q.key)
              column id=`${part}-content` testId=`${part}-content` gap=4 padding=8
                text q.answer role="paragraph"
                button "Got it" testId=`${part}-done` press=fqClosed(q.key)
```

Each question's trigger says whether its panel is open through `aria-expanded` and names it in `aria-controls`, and the panel is a `region` its trigger labels. `id` names the Faq: a question's trigger, panel, content and Got it button are `<id>-<key>-trigger`, `-panel`, `-content` and `-done`, the key escaped by `idPart` ([Make an ID from a value](#make-an-id-from-a-value)), so two FAQs with different IDs and the same keys each measure, label and focus their own; give the Faq an ID that no other element ID in the page extends. The caller keeps which are open and hears each request through `onExpanded(next, opened, closed)`: a caller that accepts it stores `next`, and one that keeps the old list refuses it. Upstream's `opening()` maps to the `transition` the change is made with: a panel open as the page first renders shows open with no transition, since a transition runs only from a style the element already had (`"mount"`); Open all and Close all change their panels with `transition="none"` (`"instant"`); and with reduced motion every change is at once. A request that changes its panels at once has nothing to wait for, so `opened` and `closed` are the panels it opens and closes, settled as soon as the caller stores `next`: a caller that accepts reports them in the same action, as the motion app's caller passes them to its own `onSettled` handler, so they are reported in the commit that shows them, and a caller that refuses reports nothing; for a request that animates both are empty. `onSettled(opened, closed)` is upstream's `settled` for the rest: a frame task waits out the 200 ms the transition declares from the frame it starts and reports the panels whose change has finished, those that finish in the same frame in one call, each only when the caller still holds the state it asked for and still has the question, read as they settle, so a refused request reports nothing and leaves a change still running to finish and be reported; a change at once that the caller makes itself, under reduced motion, is reported through `onSettled` once the Faq's task sees it. Got it closes its own panel and moves focus to its trigger first; it moves focus even when the caller refuses the close, as `CollapsibleClose` does. A panel that closes another way while focus is inside it, as when the caller closes it, moves focus to its trigger too, as upstream moves focus out of any panel closing around it: a panel holding focus that turns `inert` sends `focusout` with no element focus moves to, in Chromium and WebKit 2388, and the panel's `focusout` then focuses its trigger when the caller no longer holds it open. `Faq` keeps a task, so it can't render under a `for` over data (`type-child-resource`).

The recipe tells the open panels apart by joining the open keys into text once and finding each key in it with text `includes`, which takes no list step, so each change costs list steps that grow linearly with the questions: in the driver's Chromium, Open all, a toggle and Close all worked on 8,000 questions, and Open all was refused at 8,500 ([EvaluationBudget](../knowledge/exact.md)). Rendering is what limits a real page sooner: in WebKit 2388 on a real clock, the press that mounted 100, 250 and 500 questions took 0.3, 1.5 and 5.5 s, growing with the square of their number (the recipe before the `id` prop took 0.3, 1.2 and 4.0 s), while with 500 mounted, Open all, Close all and a change of every panel by the caller each took under 0.2 s a frame; so keep an FAQ to a few hundred questions ([MotionHelpers](../knowledge/exact.md)). Keys must not hold U+001F. The motion app's checks see a press run one height transition each way, a panel end at its content's height and at 0, still in the page, and report each settle once; a change the caller makes itself run the same transition each way and report each settle once; a closed panel out of the Tab order, the accessibility tree and `window.find`, and an open one in all three; Open all open its panels with no transition and the caller report them in the action that accepted it, once, and a refused Close all report nothing; Got it close its panel with focus on its trigger; a panel the caller closes while focus is inside it move focus to its trigger, in Chromium and in WebKit 2388; a refused change keep the panel and report nothing; a question removed while its panel closes report nothing; two FAQs with the same keys each focus, name and label their own parts; and reduced motion open a panel at once, reported in the action that accepted it, and close one the caller closes at once, reported once. Checks in WebKit 2388 on a real clock see a press open a panel and another close it, and the caller do the same, each by a height transition through heights between 0 and its content's, the open panel left at `auto`, and each change reported only once the 200 ms have passed, which the agent's clock, running a transition to its end within a step, can't show ([MotionHelpers](../knowledge/exact.md)); a close the caller refuses 65 ms into an opening leave the opening to end at `auto` and be reported once; and a second FAQ with the same keys open its panel toward its own content's height.

Upstream's `hiddenAttrs(shown, findable)` gives a closed panel `hidden=""`, or `hidden="until-found"` when find in page may open it. Contract has no `hidden` attribute (`lower-unknown-attr`): a closed panel that stays in the page is 0 high and `inert`, as above, or `display="none"`, as `Collapsible`'s `keepMounted` panel is, and either keeps it out of the Tab order, the accessibility tree and find in page. Contract has neither `hidden="until-found"` nor `beforematch` (`lower-unknown-attr` for both), so no closed panel stays findable and find in page can't open one: upstream's `bindFindable` and `supportsHiddenUntilFound` have no counterpart ([exact-requests](exact-requests.md)).

Not implemented in `bindPanel`:

- find in page and links opening a closed panel, which upstream's `bindFindable` does for it

Not implemented in `hiddenAttrs`:

- `hidden="until-found"` on a closed panel that find in page may open: Contract has no `hidden` attribute

Not implemented in `bindFindable`:

- keeping a closed panel findable with `hidden="until-found"` and opening it when find in page matches text in it: Contract has neither the attribute nor `beforematch`

Not implemented in `supportsHiddenUntilFound`:

- telling whether the browser supports `hidden="until-found"`: no fact of `exactPage()` or `exactViewport()` says, and Contract can write no such panel

## Throw and settle with a spring

[gesture.contract](gesture.contract) is upstream's `@ui-sdk/core/gesture` as values and pure functions. `createVelocityTracker()` is a `VelocityTracker` with upstream's defaults, a 70 ms horizon, stale after 40 ms, at most 8 px/ms either way and 20 samples, and `velocityTracker(horizon, staleAfter, maxSpeed, capacity)` one with others. `velocityAdd(tracker, time, position)` keeps a sample, dropping one no later than the newest, as upstream's `add` does; `velocityOf(tracker, now)` is upstream's `velocity`, the speed at `now` in px/ms: the slope at the newest sample of a least-squares fit of the samples within the horizon, quadratic from four samples and linear below, held within `maxSpeed`, and 0 once the newest is older than `staleAfter`, so a pointer held still before it lifts reads 0; `velocityReset(tracker)` is `reset`, and `velocityFit(samples)` the fit alone. Contract's `PointerEvent` has no `timeStamp`, so a component samples `performanceNow()` in each action ([DirectManipulation](../knowledge/exact.md)); [swipe-actions.contract](swipe-actions.contract) reads its swipes' speed with the same fit. `projectDistance(velocity, rate)` is how far a throw at `velocity` px/ms travels as it slows by `rate` each millisecond. `solveSpring(response, dampingRatio, displacement, velocity)` is a `Spring`, upstream's analytic damped spring with `response` in seconds, 1 for no bounce and less to bounce: `springPosition(spring, t)` and `springVelocity(spring, t)` at `t` ms after its start, and `springAt(spring, t)` a `SpringAt` of both and `rest`, true within 0.5 px and 0.02 px/ms, the tolerances of upstream's `settleTime`, from one evaluation of each exponential.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"
use SpringAt, createVelocityTracker, projectDistance, solveSpring, springAt, velocityAdd, velocityOf, velocityReset from "exact-ui-sdk/gesture"

shape GestureMotion
  prefersReducedMotion: bool

fn fanSpeeds(): string[] = ["Off", "Low", "Medium", "High"]
fn fanName(speed: number): string = match fanSpeeds().at(speed) { case some(name) => name, case none => "" }
fn fanClamp(v: number): number = max(0, min(1, v))

component FanSpeed
  props
    id: string
    speed: number
    direction: enum<"ltr", "rtl">
    onSpeed: action
  resource fsMotion = exactViewport() as shape GestureMotion
  state fsDrag: option<DragPointer> = none
  state fsFrom = 0
  state fsSpan = 1
  state fsAt = 0 - 1
  state fsTracker = createVelocityTracker()
  state fsSpring = solveSpring(0.4, 0.8, 0, 0)
  state fsGoal = 0
  state fsOffset = 0
  state fsSpeed = 0
  state fsAimed = false
  state fsStart = 0
  state fsSettling = false
  action fsDown(e: PointerEvent)
    if e.button == 0 and fsDrag == none
      fsSettling = false
      fsAt = 0 - 1
      fsSpan = (frame(`${id}-track`).width - frame(`${id}-thumb`).width) * (direction == "rtl" ? 0 - 1 : 1)
      fsFrom = speed / 3
      fsTracker = velocityReset(fsTracker)
      fsDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, dragThreshold(), false))
  action fsMoved(e: PointerEvent)
    match fsDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          fsLifted(e)
        else if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          fsDrag = some(dragFollowed(d, e.clientX, e.clientY))
          fsTracker = velocityAdd(fsTracker, performanceNow(), e.clientX)
          fsAt = fanClamp(fsFrom + (e.clientX - d.x) / fsSpan)
      case none
        fsDrag = none
  action fsLifted(e: PointerEvent)
    match fsDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          fsDrag = none
          if fsAt >= 0
            fsThrown(velocityOf(fsTracker, performanceNow()))
      case none
        fsDrag = none
  action fsThrown(v: number)
    let goal = round(fanClamp(fsAt + projectDistance(v / fsSpan, 0.994)) * 3)
    if goal != speed
      onSpeed(goal)
    fsSettleTo(goal, (fsAt - goal / 3) * fsSpan, v)
  action fsSettleTo(goal: number, offset: number, v: number)
    fsGoal = goal
    fsOffset = offset
    fsSpeed = v
    fsAimed = false
    fsSettling = not fsMotion.prefersReducedMotion
    fsAt = fsMotion.prefersReducedMotion ? 0 - 1 : fsAt
  action fsTick()
    if not fsAimed
      fsAimed = true
      fsSpring = solveSpring(0.4, 0.8, fsOffset, fsSpeed)
      fsStart = performanceNow()
    else
      fsFollowed(springAt(fsSpring, performanceNow() - fsStart), performanceNow() - fsStart)
  action fsFollowed(now: SpringAt, t: number)
    if fsGoal != speed
      fsSettleTo(speed, ((fsGoal - speed) / 3) * fsSpan + now.position, now.velocity)
    else if t > 1000 or now.rest
      fsSettling = false
      fsAt = 0 - 1
    else
      fsAt = fsGoal / 3 + now.position / fsSpan
  action fsCanceled()
    fsDrag = none
    fsSettling = false
    fsAt = 0 - 1
  action fsKeyed(k: string, e: KeyboardEvent)
    let step = k == "Home" ? 0 - 3 : k == "End" ? 3 : k == "ArrowRight" ? (direction == "rtl" ? 0 - 1 : 1) : k == "ArrowLeft" ? (direction == "rtl" ? 1 : 0 - 1) : 0
    if step != 0 and not e.altKey and not e.ctrlKey and not e.metaKey
      preventDefault()
      stopPropagation()
      fsCanceled()
      if max(0, min(3, speed + step)) != speed
        onSpeed(max(0, min(3, speed + step)))
  task fsSettle when fsSettling
    every(frame, fsTick)
  view
    column gap=4 width="100%" max-width="20rem"
      text fanName(speed) testId=`${id}-name` aria-hidden=true
      row id=`${id}-track` testId=`${id}-track` position="relative" height="2.75rem" width="100%" background-color="-exact-fill" border-radius=22 direction=direction
        box id=`${id}-thumb` testId=`${id}-thumb` role="slider" tabindex=0 aria-label="Fan speed" aria-valuemin=0 aria-valuemax=3 aria-valuenow=speed aria-valuetext=fanName(speed) position="absolute" top=0 bottom=0 width="2.75rem" left=(direction == "rtl" ? "auto" : `${(fsAt >= 0 ? fsAt : speed / 3) * 100}%`) right=(direction == "rtl" ? `${(fsAt >= 0 ? fsAt : speed / 3) * 100}%` : "auto") translate=`${(direction == "rtl" ? 1 : 0 - 1) * (fsAt >= 0 ? fsAt : speed / 3) * 100}% 0px` border-radius=22 background-color="AccentColor" touch-action="none" user-select="none" pointerdown=fsDown pointermove=fsMoved pointerup=fsLifted pointercancel=fsCanceled key=fsKeyed
      if (match fsDrag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=fsCanceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`FanSpeed` is upstream's fan control, a slider whose thumb a drag moves along its track and a release throws. At the lift the speed of the drag in track lengths a millisecond goes `projectDistance(…, 0.994)` further, rounds to the nearest speed and asks for it through `onSpeed`, once, and a spring with a 0.4 s response and a damping ratio of 0.8 carries the thumb there from where it was let go at the speed it was let go, in an `every(frame, …)` task, until it rests or 1 s has passed. The spring works in pixels, the track's length from `frame()` at the press, so `springAt`'s rest is upstream's. `id` names the control: its track and thumb are `<id>-track` and `<id>-thumb`, which the press measures, so two fan controls on a page each measure their own. While it settles the thumb follows the caller's speed: a caller that keeps the old speed has the spring turn toward it from where the thumb is, so the thumb ends on the speed the caller holds. With reduced motion the thumb goes there at once. Left and Right step the speed, flipped in right to left, and Home and End go to the ends, each asking once and nothing past an end; the fan stops each of these keys, without Alt, Control or Meta, from reaching a key handler around it (`stopPropagation()`), and leaves every other key to it. Escape, through a hidden button with `aria-keyshortcuts` as [Follow a dragged pointer](#follow-a-dragged-pointer) has, and a cancel put the thumb back and ask nothing, and Exact gives the thumb no other pointer while it holds one.

Contract has no `exp`, so gesture.contract builds it from arithmetic, a Taylor polynomial of the argument less a multiple of ln 2 times that power of two, within 4 units in the last place of `Math.exp` from −700 to 709.78, `Infinity` above that, where `Math.exp` overflows too, and 0 below −700, where `Math.exp` gives values down to 5e-324; a spring read from its start with a positive response and damping ratio only takes the exponential of a number at or below 0, and takes the square root and the arctangent from [color-math.contract](#work-with-colours). Contract expands each function where it is called, so in the app's plan a `solveSpring` costs about 1.9 KB where it is written, a `springAt` about 3.1 KB, a `velocityAdd` with a `velocityOf` about 1.3 KB, `sectorOf` about 0.8 KB and `rubberBand` about 0.1 KB. An action another action calls expands at each call too, so `FanSpeed` and `Inbox` solve their spring once, in the frame task's first tick, after the actions that start a settle leave its start in state: with the spring solved in each of those actions, `FanSpeed`'s plan code was 46 KB, where it is 14 KB. A sample list holds at most `capacity` samples, so a velocity read costs list steps in proportion to it. A spring is supported from 0 ms, with a positive response and damping ratio.

### Resist a pull past an edge

`rubberBand(overshoot, dimension)` is how far a pull `overshoot` px past an edge shows, UIScrollView's rubber band with upstream's coefficient of 0.55, which nears `dimension` and never reaches it, and `rubberBandWith(overshoot, dimension, coefficient)` the same with another coefficient.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"
use SpringAt, rubberBand, solveSpring, springAt, velocityAdd, velocityOf, velocityReset, velocityTracker from "exact-ui-sdk/gesture"

fn inboxHold(): number = 48

component Inbox
  props
    id: string
    messages: string[]
    onRefresh: action
  resource ibMotion = exactViewport() as shape GestureMotion
  state ibDrag: option<DragPointer> = none
  state ibFrom = 0
  state ibPull = 0
  state ibTracker = velocityTracker(70, 40, 4, 20)
  state ibSpring = solveSpring(0.35, 1, 0, 0)
  state ibGoal = 0
  state ibSpeed = 0
  state ibAimed = false
  state ibStart = 0
  state ibSettling = false
  state ibRefreshing = false
  action ibDown(e: PointerEvent)
    if e.button == 0 and ibDrag == none and not ibRefreshing
      ibSettling = false
      ibFrom = ibPull
      ibTracker = velocityReset(ibTracker)
      ibDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, 4, false))
  action ibMoved(e: PointerEvent)
    match ibDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          ibLifted(e)
        else if dragOwns(d, e.pointerId) and dragReaches(d, e.clientX, e.clientY)
          let pull = rubberBand(e.clientY - d.y + ibFrom, frame(`${id}-list`).height)
          ibDrag = some(dragFollowed(d, e.clientX, e.clientY))
          ibPull = pull
          ibTracker = velocityAdd(ibTracker, performanceNow(), pull)
      case none
        ibDrag = none
  action ibLifted(e: PointerEvent)
    match ibDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          ibDrag = none
          ibReleased(velocityOf(ibTracker, performanceNow()))
      case none
        ibDrag = none
  action ibReleased(speed: number)
    if ibPull > inboxHold() or speed > 0.6
      ibRefresh(speed)
    else
      ibSpringTo(0, speed)
  action ibCanceled()
    if ibDrag != none
      ibDrag = none
      ibSpringTo(0, 0)
  action ibRefresh(speed: number)
    if not ibRefreshing
      ibRefreshing = true
      ibSpringTo(inboxHold(), speed)
  action ibPressed()
    ibRefresh(0)
  action ibLoaded()
    ibRefreshing = false
    onRefresh()
    ibSpringTo(0, 0)
  action ibSpringTo(goal: number, speed: number)
    ibGoal = goal
    ibSpeed = speed
    ibAimed = false
    ibSettling = not ibMotion.prefersReducedMotion
    ibPull = ibMotion.prefersReducedMotion ? goal : ibPull
  action ibTick()
    if not ibAimed
      ibAimed = true
      ibSpring = solveSpring(0.35, 1, ibPull - ibGoal, ibSpeed)
      ibStart = performanceNow()
    else
      ibFollowed(springAt(ibSpring, performanceNow() - ibStart), performanceNow() - ibStart)
  action ibFollowed(now: SpringAt, t: number)
    if t > 800 or now.rest
      ibSettling = false
      ibPull = ibGoal
    else
      ibPull = ibGoal + now.position
  task ibSpringing when ibSettling
    every(frame, ibTick)
  task ibLoading when ibRefreshing
    after(800, ibLoaded)
  view
    column gap=8 width="100%" max-width="22rem"
      button "Refresh" testId=`${id}-refresh` press=ibPressed
      text (ibRefreshing ? "Refreshing…" : "Pull to refresh") testId=`${id}-status` role="status"
      column testId=`${id}-frame` overflow="hidden" background-color="-exact-fill"
        column id=`${id}-list` testId=`${id}-list` role="list" aria-label="Inbox" aria-busy=ibRefreshing background-color="-exact-background" translate=`0px ${ibPull}px` touch-action="none" user-select="none" pointerdown=ibDown pointermove=ibMoved pointerup=ibLifted pointercancel=ibCanceled
          for message in messages key=message
            text message role="listitem" padding=12
      if (match ibDrag { case some(d) => dragListens(d), case none => false })
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=ibCanceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`Inbox` is upstream's pull to refresh, with the `GestureMotion` shape above: the list follows a pull down through `rubberBand` of the list's height, read with `frame()` at each move as upstream reads `clientHeight`, so a list the caller shortens or lengthens mid-pull resists by its height then, a tracker of at most 4 px/ms follows the pull it shows, and a release past 48 px or faster than 0.6 px/ms refreshes, springing to 48 px, and back once the refresh ends 800 ms later and `onRefresh` has told the caller. A short pull held still before the release reads 0, since its newest sample is stale, and springs back without refreshing. The Refresh button refreshes too, once however often it is pressed during a refresh, while the list says it is busy and the status says `Refreshing…`. Escape and a cancel spring the list back. `id` names the inbox: its list, the frame around it, its status and its Refresh button are `<id>-list`, `<id>-frame`, `<id>-status` and `<id>-refresh`, so two inboxes on a page each resist by their own list's height.

### Tell which way a stroke points

`sectorOf(dx, dy, count)` is the wedge a stroke points into, from 0 to `count - 1` clockwise from the top, each wedge centred on its direction, or −1 within 18 px of where it started, and `sectorOfWith(dx, dy, count, deadZone, start)` the same with another dead zone and the wedges turned by `start` turns.

```contract
use DragPointer, dragFollowed, dragListens, dragLost, dragOwns, dragPress, dragReaches, dragThreshold from "exact-ui-sdk/drag"
use sectorOfWith from "exact-ui-sdk/gesture"

fn reactionNames(): string[] = ["Like", "Celebrate", "Laugh", "Fire", "Sad", "Love"]
fn reactionGlyphs(): string[] = ["👍", "🎉", "😂", "🔥", "😢", "❤️"]
fn reactionAt(index: number): string = match reactionNames().at(index) { case some(name) => name, case none => "" }
fn reactionGlyph(index: number): string = match reactionGlyphs().at(index) { case some(glyph) => glyph, case none => "" }
fn reactionTurn(index: number): number = (index / 6 + 1 / 12) * 2 * 3.141592653589793

component Reactions
  props
    id: string
    picked: string
    onPick: action
  state rcDrag: option<DragPointer> = none
  state rcPointing = 0 - 1
  state rcX = 0
  state rcY = 0
  action rcDown(e: PointerEvent)
    if e.button == 0 and rcDrag == none
      preventDefault()
      rcX = frame(`${id}-handle`).x
      rcY = frame(`${id}-handle`).y
      rcDrag = some(dragPress(e.clientX, e.clientY, e.pointerId, e.pointerType, 0, false))
  action rcMoved(e: PointerEvent)
    match rcDrag
      case some(d)
        if dragOwns(d, e.pointerId) and dragLost(e.pointerType, e.buttons)
          rcLifted(e)
        else if dragOwns(d, e.pointerId)
          let at = frame(`${id}-handle`)
          rcDrag = some(dragFollowed(d, e.clientX, e.clientY))
          rcPointing = sectorOfWith(e.clientX - d.x - (at.x - rcX), e.clientY - d.y - (at.y - rcY), 6, 24, 1 / 12)
      case none
        rcDrag = none
  action rcLifted(e: PointerEvent)
    let chosen = rcPointing
    match rcDrag
      case some(d)
        if dragOwns(d, e.pointerId)
          rcDrag = none
          rcPointing = 0 - 1
          if chosen != 0 - 1
            onPick(reactionAt(chosen))
      case none
        rcDrag = none
  action rcCanceled()
    rcDrag = none
    rcPointing = 0 - 1
  view
    box position="relative" width="100%" max-width="14rem" aspect-ratio="1"
      for name, i in reactionNames() key=name
        button reactionGlyph(i) testId=`${id}-${name}` aria-label=name aria-pressed=(picked == name) position="absolute" left=`${50 + sin(reactionTurn(i)) * 36}%` top=`${50 - cos(reactionTurn(i)) * 36}%` translate="-50% -50%" font-size="min(-exact-subheadline, 24px)" padding=6 scale=(rcPointing == i ? 1.2 : 1) press=onPick(name)
      box id=`${id}-handle` testId=`${id}-handle` aria-hidden=true position="absolute" left="50%" top="50%" width="3rem" height="3rem" translate="-50% -50%" border-radius=24 background-color="AccentColor" touch-action="none" pointerdown=rcDown pointermove=rcMoved pointerup=rcLifted pointercancel=rcCanceled
      if rcDrag != none
        button aria-keyshortcuts="Escape" aria-hidden=true tabindex=-1 press=rcCanceled position="absolute" width=1 height=1 overflow="hidden" opacity=0 pointer-events="none"
```

`Reactions` is upstream's reaction picker: a press on the handle in the middle and a stroke toward a reaction grows the reaction it points at, and the lift chooses it through `onPick`, once; a stroke within 24 px of the handle or one Escape cancels chooses nothing, and each reaction is also a button a press, Enter or Space chooses. The reactions sit around the handle by `sin` and `cos` of their turn. A stroke is measured from where it started, less how far the handle `<id>-handle` has moved since the press, read with `frame()`, so a picker that scrolls under a stroke points from where the handle now is; upstream's example measures from where the press was alone, so a scroll mid-stroke turns its wedge. `id` names the picker, its handle and its reactions, `<id>-<name>`.

The gesture app's checks throw the fan control slowly and quickly and watch the thumb settle, step it by the keys in both directions, keep the keys it acts on from a key handler around it and pass it the others, cancel a drag by Escape, refuse a throw, follow a finger past a second one, jump with reduced motion and land a drag on a second, wider fan by that fan's own track; pull the inbox far, briefly and quickly, refresh by the button, cancel by Escape, resist by the list's height when the caller shortens it mid-pull and by a second inbox's own height; and stroke to reactions by mouse and finger, short, cancelled and pressed, and onto a reaction of a second picker that scrolls under the stroke. Its pure functions answer as upstream's do, each number within 1e-9 × max(1, |upstream's|) of upstream's, a relative tolerance for numbers above 1 in size, over a recorded corpus of 1,290 cases: velocity tracks of upstream's own test scenarios at 60, 120 and 240 Hz and of generated samples with other options, repeated and earlier timestamps and resets, fits, projections, springs underdamped, critically damped and overdamped at times up to 6 s with their settle times and lowest positions, rubber bands, and sectors through `sectorOf` with its defaults and through `sectorOfWith` with dead zones and starts; and over 190 cases from −745 to 1,000,000 the exponential stays within 4 units in the last place of `Math.exp` from −700 to 709.78, is `Infinity` above that and 0 below −700.

Not implemented in `sectorOf`:

- a stroke whose length is within a millionth of a pixel of the dead zone, which may fall on its other side: the dead zone compares squared lengths where upstream compares `Math.hypot`, and the corpus leaves such strokes out

Not implemented in `solveSpring`:

- a spring read before its start or one whose exponent falls below −700, where Contract's `exp`, which the file builds, gives 0 and `Math.exp` less than 1e-304

## Find an item by typing

[typeahead.contract](typeahead.contract) finds an item as someone types, as upstream's `createTypeahead` does: typed characters build a query, and the next item whose label starts with it is the match. Pressing the same character again steps through the items that start with it, unless a label starts with the repeated characters, such as `Llama` for `ll`. Keep a `Typeahead` from `createTypeahead(timeout)` in state, 500 ms in upstream's default. In the key's action, `typeaheadSearch(typeahead, key, labels, current, performanceNow())` gives a `TypeaheadMatch`, the next `typeahead` to keep and the `index` of the match in `labels`, or -1; `current` is the index of the item focus is on, or -1. The search needs no timer: it compares each key's time with the last one's, so a query has ended once `timeout` has passed ([ListboxKeys](../knowledge/exact.md)). `typeaheadActive(typeahead, performanceNow())` says whether a query is in progress, so Space continues it rather than activating the item, and `typeaheadReset(typeahead)` ends it, for Escape.

```contract
use createTypeahead, isTypeaheadKey, labelOf, typeaheadActive, typeaheadSearch from "exact-ui-sdk/typeahead"

component Fruits
  props
    fruits: string[]
    onPick: action
  state typeahead = createTypeahead(500)
  action typed(at: number, k: string, e: KeyboardEvent)
    if k == "Enter" or (k == " " and not typeaheadActive(typeahead, performanceNow()))
      preventDefault()
      onPick(at)
    else if isTypeaheadKey(k, e)
      if k == " "
        preventDefault()
      let found = typeaheadSearch(typeahead, k, fruits.map(f => labelOf(f, "")), at, performanceNow())
      typeahead = found.typeahead
      if found.index != -1
        focus(`fruit-${found.index}`)
  view
    column role="listbox" aria-label="Fruit"
      for f, i in fruits key=f
        text f role="option" id=`fruit-${i}` tabindex=(i == 0 ? 0 : -1) key=typed(i)
```

`isTypeaheadKey(key, e)` says whether a key types a character a search should take: one character, without Control, Command or Alt, so arrows and shortcuts stay out of it. `labelOf(text, ariaLabel)` is what someone types to find an item: its text, with runs of spaces, tabs, line breaks and no-break spaces collapsed to one space and trimmed, or its `aria-label` when it shows none, as an icon item does. Upstream reads the text from the element, skipping parts marked `aria-hidden` such as a shortcut hint; a Contract component holds its items' labels as data, so pass the text the item shows without its hints. Listbox, VirtualizedListbox, Menubar, Tree and Waterfall run this search, through typeahead.contract, with a `Typeahead` in each one's own state, and Exact's host gives an open menu's items a typeahead of its own ([MenubarTree](../knowledge/exact.md)). The supported input is labels whose letters lowercase to what upstream's folding gives: each letter folds as Unicode's default lowercase of that letter alone, as upstream's does, so a capital sigma is `σ` at the end of a word too, where lowercasing the whole word gives the final `ς`, and `ΩΣ` matches `Ω` then `Σ`; Cyrillic, Greek and other scripts without accents match as upstream's do, final sigma included, while an accented letter matches only itself, so `e` does not find `Éditer` here. The searches, `isTypeaheadKey` and `labelOf` answer as upstream's do over a recorded corpus.

Not implemented in `createTypeahead`:

- folding accents as the user's language does

Not implemented in `labelOf`:

- reading an element's text from the page, skipping what it hides
- collapsing whitespace other than spaces, tabs, line breaks and no-break spaces

## Give a field the right keyboard

[input-hints.contract](input-hints.contract) gives the attributes that suit a kind of field, as upstream's `inputHints` does: a phone's keys and Return key, autofill, and whether to capitalize, correct and mark spelling. `inputHints(kind, enter)` takes one of `"search"`, `"email"`, `"tel"`, `"url"`, `"one-time-code"`, `"numeric"`, `"decimal"`, `"name"`, `"username"`, `"current-password"`, `"new-password"`, `"postal-code"` and `"message"`, and the Return key's label, such as `"next"` while more fields follow and `"done"` on the last one, or `""` for the kind's own. Each field of the `InputHints` it gives is an attribute's value, `""` for one the kind doesn't set:

```contract
use inputHints from "exact-ui-sdk/input-hints"

component EmailField
  state email = ""
  action edited(next: string)
    email = next
  view
    for h in [inputHints("email", "next")] key=0
      input type="email" value=email input=edited aria-label="Email" inputmode=h.inputMode enterkeyhint=h.enterKeyHint autocomplete=h.autoComplete autocapitalize=h.autoCapitalize autocorrect=h.autoCorrect spellcheck=h.spellCheck
```

They are only hints: the field keeps its own `type` and validation. Exact writes an attribute bound to `""` as an empty one rather than leaving it out, so a kind that leaves `spellcheck` to the browser writes `spellcheck=""`, which HTML reads as on, and `enterkeyhint=""` and `autocapitalize=""` read as the browser's default ([HelperParts](../knowledge/exact.md)); bind only the attributes a kind sets where that matters. The hints of every kind with every Return key answer as upstream's do over a recorded corpus.

Not implemented in `inputHints`:

- leaving out the attributes a kind doesn't set, which Exact writes as empty ones
- one object to spread on a field, since each Contract attribute is bound on its own

## Bring back earlier messages

[input-history.contract](input-history.contract) steps through what someone sent before with the arrow keys, as upstream's `createInputHistory` does for a terminal or a chat box: ArrowUp brings back the previous entry, ArrowDown the next one, and ArrowDown past the newest brings back what was being typed. Keep an `InputHistory` from `createInputHistory()` in state. In the field's key action, `inputHistoryKey(history, entries, keys, value, key, e, blocked, atEdge)` gives an `InputHistoryStep`. Keep its `history` after every key, moved or not, since a key that moves nothing still brings the history up to date with the entries, as upstream's does; when it has `moved`, also prevent the key, show its `value` and put the caret at the value's end with `setSelectionRange`. `entries` are the earlier values, oldest first, `value` what the field shows now, `blocked` true while the field is read-only or a popup it opened, such as a suggestion menu, has the arrows, and `atEdge` whether the arrow may leave the text: `inputHistoryRecallable(type)` for an input, which recalls in a `text`, `search`, `url` or `tel` field and leaves a number field its steps, and for a textarea `inputHistoryTextareaEdge(up, value, start, end, sameRow)`, true only on the first line going up or the last going down, with no text selected.

```contract
use createInputHistory, inputHistoryKey, inputHistoryTextareaEdge from "exact-ui-sdk/input-history"

component Composer
  props
    sent: string[]
    onSend: action
  state draft = ""
  state history = createInputHistory()
  state start = 0
  state end = 0
  action edited(next: string, e: InputEvent)
    draft = next
    start = e.selectionStart
    end = e.selectionEnd
  action selected(e: InputEvent)
    start = e.selectionStart
    end = e.selectionEnd
  action keyed(k: string, e: KeyboardEvent)
    let edge = k == "ArrowUp" ? 0 : draft.length
    let step = inputHistoryKey(history, sent, [], draft, k, e, false, inputHistoryTextareaEdge(k == "ArrowUp", draft, start, end, rangeFrame("composer", start, start).y == rangeFrame("composer", edge, edge).y))
    history = step.history
    if step.moved
      preventDefault()
      draft = step.value
      setSelectionRange("composer", step.value.length, step.value.length)
    else if k == "Enter" and not e.shiftKey and not e.isComposing
      preventDefault()
      onSend(draft)
      draft = ""
  view
    textarea id="composer" aria-label="Message" value=draft input=edited selectionchange=selected key=keyed
```

A key handler's `KeyboardEvent` carries no selection, so the caller keeps the caret from the field's `input` and `selectionchange`, as Toolbar does. A long line wraps onto several rows, and only its first row is the edge going up: compare where `rangeFrame` puts the caret and the line's start, as above. Where `rangeFrame` has no reader, such as a browser without `createValueRange`, both answers are unavailable, so the line counts as one row. Edits to a value brought back last while the others are browsed. When the entries change, such as after a send, it starts again from the newest, and `inputHistoryReset(entries, keys)` does the same at once. Entries made again from messages keep their place when `keys` gives each one a key, such as a message's ID: the value brought back stays where it was when a message is edited or a new one arrives. A caller that refuses a value brought back, as upstream's cancelled change does, keeps the step's `synced` instead, the history brought up to date without the move, doesn't show the value and leaves the key to the field. A modifier, an input method composing, a blocked field or a key away from the edge leaves the arrows alone. `inputHistoryKeyWith` takes the modifiers and the composing flag as flags, since Contract cannot build a `KeyboardEvent` ([HelperParts](../knowledge/exact.md)). The supported input is text entries with distinct keys, or none; the recalls, the edits kept, refused writes, entries made again, removed and brought back, and resets answer as upstream's do over a recorded corpus. Following keyed entries that changed takes about six list steps an entry and edit, of the 65,536 one evaluation may take (`EvaluationBudget` in the [Exact knowledge](../knowledge/exact.md)): measured in the driver's Chromium, a history of 10,000 keyed entries with 50 values edited followed a new entry and recalled, and one of 12,000 refused the key; entries and keys a caller maps from its messages in the key's action, as above, take a further step an entry each.

Not implemented in `createInputHistory`:

- entries that are not text, such as lists of tokens
- reading the caret, the field's type and whether it is read-only or has a popup open from the key
- leaving alone a key a handler before it prevented

### Wait for an input method

Chinese, Japanese, Korean and many other languages are typed through an input method, which composes text in steps before it commits it. A field that acts on every key or every edit acts on fragments, so skip the ones that belong to the input method, as upstream's `isComposing(event)` tells them. Exact gives this itself: a `KeyboardEvent` and an `InputEvent` carry `isComposing`, and on the web a keydown with key code 229, Safari's last Enter after it ends a composition, is composing too ([docs/contract-grammar.md](https://github.com/expo/exact/blob/468e246434597a322f6663bf6ff941d73b0b46e5/docs/contract-grammar.md), Modifiers). Check it before Enter sends, as the composer above does, and before a search runs on an edit:

```contract
component Search
  state query = ""
  state searched = ""
  action edited(next: string, e: InputEvent)
    query = next
    if not e.isComposing
      searched = next
  view
    input type="search" aria-label="Search" value=query input=edited
```

Upstream searches once more when the input method commits, on `compositionend`. Contract gives fields no `compositionend`, and the commit arrives as an `input` that is still composing, followed only by `selectionchange`, whose `isComposing` is always false ([Composition, HelperParts](../knowledge/exact.md)), so here the search runs at the next edit after the commit.

Not implemented in `isComposing`:

- searching once the input method commits, on compositionend
- React's events

## Read the page's and the user's language

Exact gives what upstream's `userLocale` and `pageLocale` read. `exactTime().locale` is the user's first preferred language, and `exactTime().resolvedLocale` is the language of the strings table the app shows, which `setLocale` moves and which Exact also writes as the page's `lang`, `""` for an app with no tables. [locale.contract](locale.contract) gives `toLocale(tag)`, which turns a tag from elsewhere, such as `en_US` or `de_DE.UTF-8@euro`, into one `Intl` accepts, `en-US` and `de-DE`, or `""` for a tag it rejects, as upstream's does. Read the user's language through it, since a browser can report a POSIX tag such as `en-US@posix`, and fall back to the user's when the page has none or `toLocale` rejects it, as upstream does:

```contract
use toLocale from "exact-ui-sdk/locale"

shape Time
  locale: string
  resolvedLocale: string

fn userLocaleOf(time: Time): string = toLocale(time.locale)
fn localeOr(page: string, user: string): string = page != "" ? page : user
fn pageLocaleOf(time: Time): string = localeOr(toLocale(time.resolvedLocale), toLocale(time.locale))

component Languages
  resource time = exactTime() as shape Time
  view
    text `${pageLocaleOf(time)} ${userLocaleOf(time)}`
```

Exact's own `formatNumber`, `formatDate` and the other format calls already follow the page's table, so a component formats with them rather than with the locale ([Formatting](../knowledge/exact.md)). `toLocale` drops a POSIX tag's encoding and modifier, turns `_` into `-` and canonicalizes the case of a language, a script, a region and the variants, which it sorts, as `Intl.getCanonicalLocales` does, and gives `""` for a tag that isn't well formed, a variant written twice included. The supported input is language, script, region and variant subtags that CLDR keeps as written; `toLocale` answers as upstream's does over a recorded corpus of such tags and malformed ones.

Not implemented in `pageLocale`:

- the language of an element's section, the nearest lang around it
- the language app.json gives a page with no strings tables

Not implemented in `toLocale`:

- replacing CLDR's aliases, such as iw with he or a posix variant with -u-va-posix
- extension and private-use subtags, such as -u-ca-gregory or -x-foo, which give no tag here

## Rank and highlight what someone searches for

[text-match.contract](text-match.contract) is upstream's `@ui-sdk/core/text-match`: `fuzzyScore`, `matchRanges` and `matchSegments`, which [Search and run commands](#search-and-run-commands) describes and Command uses. Keep the items scoring above zero and put the best first, then mark what matched in the original text:

```contract
use fuzzyScore, matchRanges, matchSegments from "exact-ui-sdk/text-match"

shape Ranked
  text: string
  score: number

fn ranked(items: string[], query: string): string[] = sortBy(items.map(t => Ranked(text=t, score=fuzzyScore(t, query))).filter(r => r.score > 0), r => r.score, "desc").map(r => r.text)

component Results
  props
    query: string
  view
    column role="list" aria-label="Results"
      for t in ranked(["Open settings", "Settings", "Git push"], query) key=t
        row role="listitem"
          for s, k in matchSegments(t, matchRanges(t, query, "fuzzy")) key=k
            text s.text font-weight=(s.match ? 700 : 400)
```

For `set` that ranks `Settings` before `Open settings`, and `gp` finds `Git push`. `sortBy` keeps equal scores in their order, as upstream's example's `sort` does. The supported input is that of `fuzzyScore` and `matchRanges`.

Not implemented in `@ui-sdk/core/text-match`:

- folding accents as the user's language does
- scattered letters in text of more than 32 letters

## Show and match keyboard shortcuts

[shortcuts.contract](shortcuts.contract) is upstream's `@ui-sdk/core/shortcuts` without its registry. Upstream writes a shortcut as `mod+shift+n`, where `mod` is Command on Apple platforms and Control elsewhere; each function takes `apple`, the platform to read it for, as upstream's optional last argument does. `shortcutApple()` reads it from Exact's own `formatShortcut("Mod+A")`, which draws ⌘ on an Apple platform, a Mac or an iPad that reports one, and is empty during server rendering, where it gives false, as upstream's first render assumes.

- `ariaKeyshortcuts(shortcut, apple)` is the standard spelling, `Meta+Shift+N` or `Control+Shift+N`, with upstream's aliases: `cmd`, `option`, `esc`, `up`, `del` and the rest.
- `shortcutLabel(shortcut, apple)` is upstream's `formatShortcut`: glyphs in the order the shortcut is written on an Apple platform, `⌘⇧N`, and names joined by `+` elsewhere, `Ctrl+Shift+N`, inside a left-to-right isolate, so a right-to-left line never reorders it. Exact's own `formatShortcut` takes the name in Contract, and gives the platform's own order, `⇧⌘N`.
- `matchesShortcut(e, shortcut, apple)` says whether a key handler's event is the shortcut: exactly its modifiers, and its key by what the key types, or by the physical key for a letter or a digit that types something else, such as Option+N's `˜` on a Mac, a Russian `т` or a shifted digit's `!`. `matchesShortcutWith(key, code, meta, ctrl, alt, shift, shortcut, apple)` takes the event's fields, for a key a component makes up.
- `exactShortcut(shortcut)` keeps `mod` as Exact's `Mod`, for an `aria-keyshortcuts` button, which hears its chord before any key handler, inside the open modal only and in a field only as the list below says, and which Exact resolves to Command or Control itself.

An `aria-keyshortcuts` button matches its chord by the key value the key types, and by the physical key only for a key that types a letter outside the Latin script with no Option or Alt held (host/web/input-glue.js `physicalKey`, lines 29–34): Control+N with a Russian `т` on the N key runs its `Control+N` button, but Option+N typing `˜` on a Mac, Shift+1 typing `!` and Control with a Latin letter such as `ö` on the N key don't run `Alt+N`, `Shift+1` or `Control+N`. `matchesShortcut` in a key handler matches all of them by the physical key, as upstream's manager does, so a shortcut that must take those keys is matched there rather than given to a button ([Requests for the Exact team](exact-requests.md)).

A button that takes a page-wide shortcut while it is rendered, as upstream's part `shortcut` registers one with its shortcut manager, is Exact's `aria-keyshortcuts` with that chord: it takes none while the chord is `""`, the new chord once a render changes it, and none once the page removes it or while the popover holding it is closed; while a modal is open, only the chords in the frontmost modal and in popovers opened above it run, as upstream's do. Two buttons with the same chord differ from upstream's manager, which runs the one in the topmost layer: Exact runs the first in the page's order (host/web/input-glue.js lines 242–253), so a page's button runs before a button in a popover opened over it. Give the page's button no chord while the popover is open, from the popover's `onOpenChange`, and the popover's runs:

```contract
use Popover from "exact-ui-sdk"
use exactShortcut from "exact-ui-sdk/shortcuts"

component Finder
  props
    onFindPage: action
    onFindHere: action
  state open = false
  action opened(next: bool)
    open = next
  view
    column gap=8
      button "Find" aria-keyshortcuts=(open ? "" : exactShortcut("mod+j")) press=onFindPage
      Popover(id="finder", label="Options", title="Find in the list", description="", side="bottom", align="start", sideOffset=8, initialFocus="find-here", disabled=false, onOpenChange=opened)
        button "Find here" id="find-here" aria-keyshortcuts=exactShortcut("mod+j") press=onFindHere
```

While someone types it differs from upstream's manager, by Exact's rule in host/web/input-glue.js, lines 218–229 ([Requests for the Exact team](exact-requests.md)):

- In a field, Exact runs a chord only if it holds Command or Control, or is Escape. Upstream runs Command, Control and Option chords there and no plain key, Escape included. So Exact drops Alt+N in a text field, which upstream runs, and takes Escape from it, which upstream leaves to the field.
- Exact counts every `input` as a field, a checkbox, a radio button and a range included, and not a `select`. Upstream counts the inputs that take text, a text area, a `select` and editable content. So a plain key such as `/` on a checkbox runs upstream's shortcut and not Exact's, and on a `select` runs Exact's and not upstream's.
- A held key presses the button once and Exact takes its repeats, where upstream leaves them to the page unless the shortcut opts into repeating.

Match a shortcut only while focus is in a component with `matchesShortcut` in the component's key handler. Each call compiles the whole matcher where it stands, about 3.9 KB of plan code for the first and 3.3 KB for each more, so match several shortcuts in one `filter` over a list of them, which compiles it once (`PlatformHelpers` in the [Exact knowledge](../knowledge/exact.md)):

```contract
use exactShortcut, matchesShortcut, shortcutApple, shortcutLabel from "exact-ui-sdk/shortcuts"

component Composer
  props
    onSearch: action
    onSend: action
  action pressed(k: string, e: KeyboardEvent)
    if matchesShortcut(e, "mod+enter", shortcutApple())
      preventDefault()
      onSend()
  view
    column gap=8
      button aria-keyshortcuts=exactShortcut("mod+k") press=onSearch
        text "Search"
        text formatShortcut(exactShortcut("mod+k")) aria-hidden=true
      textarea aria-label="Message" value="" key=pressed
      text shortcutLabel("mod+enter", shortcutApple()) aria-hidden=true
```

The supported input is shortcuts of modifiers and one key that isn't `+`, every part non-empty; the three functions answer as upstream's do over a recorded corpus of such shortcuts on both platforms and of key presses on US, Option, Russian and AZERTY layouts. The web tests read `shortcutApple()` only on Linux, where it is false, and drive the Apple branch through `apple`.

Not implemented in `matchesShortcut`:

- an undo stack of any value to match mod+z against: this package's createUndoStack keeps text, since Contract has no type parameters

Not implemented in `@ui-sdk/core/shortcuts`:

- registerShortcut and the shortcuts registry: scopes, conditions, the list of what would run and its warnings for the same keys registered twice
- the topmost layer's shortcut running before the page's for the same chord: Exact's aria-keyshortcuts runs the first such button in the page's order, so the page gives its own button no chord while the layer is open
- matching an Option chord, a shifted digit or a Latin letter another layout puts on the key by the physical key: Exact's aria-keyshortcuts matches them by the key value, where matchesShortcut in a key handler matches them as upstream's do
- Option chords in a text field, which Exact's aria-keyshortcuts drops there unless they hold Command or Control
- Escape left to a text field, which Exact's aria-keyshortcuts takes there
- a plain key's shortcut on a checkbox or another input that types nothing, which Exact's aria-keyshortcuts drops there as in a text field
- a plain key left to a focused select, where Exact's aria-keyshortcuts runs it
- a shortcut that runs again while its key is held, and a held key's repeats left to the page for one that doesn't: Exact's aria-keyshortcuts runs once and takes them

## Read the writing direction

Upstream's `isRTL(el)` reads the direction an element lays out in from its computed style. A Contract component can't read the direction an element inherits, so this package's components take a `direction` prop from their caller, `"ltr"` or `"rtl"` ([Requests for the Exact team](exact-requests.md)).

The page's own direction is within a root's reach. Exact sets the document's `dir` from the strings table the app shows, right to left for a table whose language CLDR writes that way, and `exactTime().resolvedLocale` names that table, so a root that knows which of its own tables are right to left can pass the page's `direction` down:

```contract
shape Time
  resolvedLocale: string

fn pageDirection(table: string): string = ["ar", "he"].includes(table) ? "rtl" : "ltr"

component App
  resource time = exactTime() as shape Time
  view
    Steps(direction=pageDirection(time.resolvedLocale))

component Steps
  props
    direction: string
  view
    text direction == "rtl" ? "ArrowLeft goes on" : "ArrowRight goes on"
```

A check gives the locale test app an Arabic table and finds the document's `dir` and the direction its component is given turn to `rtl` once `setLocale("ar")` shows it. That gives the page's direction, not an element's: a section with a `dir` of its own, or an app with no strings tables, still needs its caller to say so. This package doesn't ship `pageDirection`, because upstream keeps no list of right-to-left languages to check one against, and matching Exact's rule for every tag would mean carrying CLDR's likely scripts; Exact's runner already works the direction out (`direction` in runner/src/runner/time.rs), and the requests ask for `exactTime()` to answer it ([Requests for the Exact team](exact-requests.md)).

Not implemented in `isRTL`:

- reading the direction an element lays out in, from its computed style

## Keep a setting between visits

Exact keeps a root `state` that ends in `persist` across visits in the page's `localStorage`, as upstream's `createLocalStorage` does, and one that ends in `persist window` in the tab's `sessionStorage`, as `createSessionStorage` does (Exact docs/recipes/persisted-setting.md). The kept value replaces the declared one before the first frame, so the first frame already shows it; every commit that changes the state writes it, and a write another tab makes, or its removal, reaches the state in a commit of its own, the initial value standing for a removed one. That tab takes the value the storage event carries, where upstream's storage reads the store again, so two tabs that write before either hears the other each end on the other's value, where upstream's both end on the last one written ([Requests for the Exact team](exact-requests.md)). Nothing removes a persisted state's value: setting it back to its initial value keeps that value, which the next visit reads, where upstream's `remove()` leaves nothing kept and `get()` then gives null. That is upstream's `createPreference` and `preferencesScript` as well: keep the value in a string state, show only the values the preference allows, and refuse the others in the action that sets it, as upstream refuses a value outside its list:

```contract
fn tones(): string[] = ["default", "light", "medium", "dark"]
fn toneShown(saved: string): string = tones().includes(saved) ? saved : "default"

component App
  state skinTone = "default" persist
  state draft = "" persist window
  action choose(next: string)
    if tones().includes(next)
      skinTone = next
  action write(text: string)
    draft = text
  view
    column gap=8
      row role="radiogroup" aria-label="Skin tone" gap=8
        for t in tones() key=t
          button role="radio" aria-checked=(toneShown(skinTone) == t) press=choose(t)
            text t
      input aria-label="Draft" value=draft input=write
```

A child's state can't persist (`type-persist-child`), so the root keeps the setting and passes it down. The store holds JSON under `exact.state.` and the state's name: a release build, such as `web-build --out`, uses that key alone, so every Exact app served from one origin shares it, and a development build puts its app directory's digest between the two, `exact.state.@<digest>/<name>` (host/web-js/rt.js `Kept`, lines 873–878, and host/web-js/build.mjs line 1084); a persisted state is a number, a string or a bool, or an option or a list of one, at most 16 KB. A value another tab saves that the view doesn't allow shows the default, as upstream's script leaves the server's default for it. A design axis a person picks, such as a density, is Exact's `setMode(axis, value)` over the app's Forma axes ([a brand](https://github.com/expo/exact/blob/468e246434597a322f6663bf6ff941d73b0b46e5/docs/recipes/forma.md)). Upstream's Preferences component, which renders `preferencesScript` before the page, is Exact's own in the same way: its persisted settings, scheme and Forma axes ([UI SDK coverage](../knowledge/ui-sdk-coverage.md)). A page rendered only in the browser, a route's default `render=client`, shows nothing before the app's first frame, so nothing flashes the default first. A page Exact renders ahead does: the server has no `localStorage`, so a `render=build`, `render=request` or `render=cached` route's markup holds the state's initial value, and a returning visitor sees it until the app starts in the browser (Exact docs/recipes/first-launch.md, "one rendered ahead (`render=build`) cannot read it"). The scheme alone is set before then, from Exact's script in the head ([Choose a colour scheme](#choose-a-colour-scheme)). An app's own script in app.json's `host.web.head` runs before the body as well, and one that reads the store can set an attribute on `<html>` there, as upstream's script sets a global preference, but no Contract style reads that attribute and the rendered text still shows the initial value. Keep a setting that must show from the first paint on a browser-rendered route ([Requests for the Exact team](exact-requests.md)).

A browser that refuses a write, being full or blocked, leaves the state as set: Exact logs the failure and writes the value again after the next change.

Not implemented in `createLocalStorage`:

- a value kept under a key of the caller's choosing: a persisted state is kept as JSON under `exact.state.` and its own name, which a release build shares with every Exact app on the origin
- removing the kept value, so that a read finds nothing: a persisted state keeps its initial value in the store in place of a removed one
- reading the store again when another tab writes it: Exact takes the value the storage event carries, so two tabs that write before either hears the other each keep the other's value, and an event that carries none reads as a removal
- a write that reports whether it went through, or whether storage is available: Exact keeps the state and logs a failed write
- the reason a change gives, such as restore or storage-sync
- the kept value on a page Exact renders ahead (`render=build`, `render=request` or `render=cached`), whose markup shows the initial value until the app starts in the browser
- a kept value other than the scheme put on the markup of a page Exact renders ahead before it paints: Exact's head script sets only the scheme, and an app's own script in app.json's `host.web.head` can set `<html>`'s attributes from the store before the body, but no element's, and no Contract style reads them

Not implemented in `createSessionStorage`:

- a write that reports whether it went through, or whether storage is available: Exact keeps the state, logs a failed write and writes it again after the next change
- the kept value on a page Exact renders ahead (`render=build`, `render=request` or `render=cached`), whose markup shows the initial value until the app starts in the browser
- a kept value other than the scheme put on the markup of a page Exact renders ahead before it paints: Exact's head script sets only the scheme, and an app's own script in app.json's `host.web.head` can set `<html>`'s attributes from the store before the body, but no element's, and no Contract style reads them

Not implemented in `createCookieStorage`:

- keeping a value in a cookie, which Contract can neither read nor write
- reading the request's Cookie header on the server, so the first render shows the value

Not implemented in `createPreference`:

- the reason a change gives, such as restore or storage-sync
- a preference kept in a cookie, which Contract can neither read nor write
- the kept value on a page Exact renders ahead (`render=build`, `render=request` or `render=cached`), whose markup shows the initial value until the app starts in the browser
- a kept value other than the scheme put on the markup of a page Exact renders ahead before it paints: Exact's head script sets only the scheme, and an app's own script in app.json's `host.web.head` can set `<html>`'s attributes from the store before the body, but no element's, and no Contract style reads them

Not implemented in `preferencesScript`:

- a preference kept in a cookie, which Contract can neither read nor write
- the kept value on a page Exact renders ahead (`render=build`, `render=request` or `render=cached`), whose markup shows the initial value until the app starts in the browser
- a kept value other than the scheme put on the markup of a page Exact renders ahead before it paints: Exact's head script sets only the scheme, and an app's own script in app.json's `host.web.head` can set `<html>`'s attributes from the store before the body, but no element's, and no Contract style reads them

## Choose a colour scheme

Exact's `setScheme("light" | "dark" | "system")` sets the app's scheme and keeps it, and `exactViewport().prefersColorScheme` is the system's preference, `"light"` or `"dark"`, which a chosen scheme leaves alone. In the browser that is the browser's own preference while app.json's `userInterfaceStyle` is `automatic`, the default, and the style app.json names otherwise, whatever the browser prefers. On a page Exact renders for each request (`render=request`) it is the request's `Sec-CH-Prefers-Color-Scheme` hint, quoted or not, and `"light"` without one, as on a page rendered at build (host/web-js/render.mjs `viewportOf`, lines 552–560). So a page can show the choice, the system's and the scheme they resolve to, as upstream's `createColorScheme` does. Keep the choice in a persisted state, so the page can show it, and set the scheme from that state in a task keyed by it, which runs as the app starts and after each change, so a choice another tab makes reaches this tab's scheme as well as its state and each choice sets the scheme once:

```contract
shape Viewport
  prefersColorScheme: string

fn schemeChoice(saved: string): string = saved == "light" or saved == "dark" ? saved : "system"
fn schemeResolved(choice: string, system: string): string = choice == "system" ? system : choice

component App
  state scheme = "system" persist
  resource viewport = exactViewport() as shape Viewport
  action choose(next: string)
    scheme = next
  action follow
    setScheme(schemeChoice(scheme))
  task followScheme key=scheme
    change(follow)
  view
    column gap=8
      row role="radiogroup" aria-label="Colour scheme" gap=8
        for s in ["light", "dark", "system"] key=s
          button role="radio" aria-checked=(schemeChoice(scheme) == s) press=choose(s)
            text s
      text `Showing ${schemeResolved(schemeChoice(scheme), viewport.prefersColorScheme)}`
```

`light-dark()` tokens and roles follow the scheme with nothing written, and a node's `color-scheme` fixes its subtree in one (Exact docs/recipes/theme.md). On its first render Exact's web page puts a kept light or dark scheme on the document from a script in its head, before the app draws, so a page opened after a dark choice starts dark; `"system"` forgets the choice and follows the browser. A caller that refuses a change leaves the state as it is, so the task doesn't run, and a saved value that is no scheme reads as system.

[preferences.contract](preferences.contract) gives `colorSchemeOf(hint)`, the browser's preference a `Sec-CH-Prefers-Color-Scheme` request header reports, `"light"` or `"dark"`, quoted or not, or `"unknown"`, as upstream's does, for a hint that reaches the app as data, such as from a backend of its own; pass `""` for a missing header. A `render=request` page needs none of it, since `exactViewport()` reads the header there. It answers as upstream's does over a recorded corpus of hints.

Not implemented in `createColorScheme`:

- the reason a change gives, such as item-press, restore or storage-sync, and set's answer of whether the scheme changed
- a choice kept in a cookie, which Contract can neither read nor write, so a server could render it
- an unknown system preference, for a browser without prefers-color-scheme or a request without the Sec-CH-Prefers-Color-Scheme hint, where Exact reads light
- the browser's own preference taking over from the hint a page rendered for the request was drawn with, once the app starts in the browser: not run, since the checks render that page on the server apart from a browser
- reading the store again when another tab writes it: Exact takes the value the storage event carries, so two tabs that write before either hears the other each keep the other's value, and an event that carries none reads as a removal
- the kept choice shown on a page Exact renders ahead (`render=build`, `render=request` or `render=cached`), whose markup shows the initial value until the app starts in the browser; the scheme itself is set from Exact's script in the head
- a kept value other than the scheme put on the markup of a page Exact renders ahead before it paints: Exact's head script sets only the scheme, and an app's own script in app.json's `host.web.head` can set `<html>`'s attributes from the store before the body, but no element's, and no Contract style reads them

## Fit the keyboard, the screen and the pointer

Exact's `exactViewport()` gives what upstream's `bindViewport` writes: `keyboardHeight`, how much of the layout viewport the software keyboard covers, and `safeAreaTop`, `safeAreaRight`, `safeAreaBottom` and `safeAreaLeft`, the safe areas `env()` reports, answered again in the commit that changes them. It gives `pointer` and `hover` as well, the primary input's CSS `pointer` (`fine`, `coarse` or `none`) and `hover` (`hover` or `none`), which change while the app runs, as upstream's `createPointerKind` reads them. Lift what sits at the bottom above the keyboard, as upstream's `bindAvoidKeyboard` does, by padding it with `keyboardHeight`. Padding lifts the controls only while the composer ends at the window's bottom, so lay the screen out as a column the window's height, with a scroller that takes the room left (`flex=1 min-height=0`) and the composer after it: the padding then grows the composer upward and the scroller gives up the room, where a composer that merely follows the page's content grows downward under the keys. A `row role="toolbar" toolbarPlacement="keyboard"` at the composer's end rises with it; Exact's docs say such a row at the bottom of the page sits on the keys on every host (docs/contract-for-agents.md, "keyboardHeight"), which the checks' stand-in keyboard can't show:

```contract
shape Viewport
  pointer: string
  hover: string
  keyboardHeight: number
  safeAreaBottom: number

component Chat
  resource viewport = exactViewport() as shape Viewport
  view
    column height="100dvh"
      column flex=1 min-height=0 overflow="auto" gap=8
        text "Earlier messages"
        if viewport.pointer == "coarse"
          text "Larger targets for a finger"
      column gap=8 flex-shrink=0 padding-bottom=(viewport.keyboardHeight + viewport.safeAreaBottom)
        input aria-label="Message" value=""
        row role="toolbar" aria-label="Formatting" toolbarPlacement="keyboard" gap=8
          button "Bold"
          button "Italic"
```

[preferences.contract](preferences.contract) gives `pointerKindOf(hint)`, upstream's guess from a `Sec-CH-UA-Mobile` request header: a `PointerGuess` of `coarse` and `none` for `?1`, `fine` and `hover` for `?0`, and empty fields otherwise, for a server that hands the hint to the app as data. It answers as upstream's does over a recorded corpus of hints. The web tests read the keyboard through a stand-in for `navigator.virtualKeyboard`, and check that the message field and the toolbar end 300 px higher for keys 300 px tall, above them, and the safe areas through the DevTools protocol's override and a `resize` event, since the driver's Chromium shows no software keyboard, and Exact's `prefer safe-area` in a web test sets CSS's `env()` without the `resize` on which `exactViewport()` reads the safe areas again, so they read 0 there; a device that rotates sends one ([Requests for the Exact team](exact-requests.md)). Neither the keyboard under iOS Safari's page zoom nor its panned visual viewport was run: the driver's Chromium and WebKit on Linux show neither, so those are listed below as not verified.

Not implemented in `bindViewport`:

- the visual viewport's size and offset as CSS variables, and a callback for each change
- the keyboard under iOS Safari's page zoom and panned visual viewport, not verified on iOS Safari: the driver's Chromium and WebKit on Linux show neither

Not implemented in `bindAvoidKeyboard`:

- lifting an inline composer by only the part of it the keyboard covers, measured from its own box
- a lift by translate that keeps the element's own percentages, such as -50% to center it
- measuring again when a container around the element scrolls
- the keyboard under iOS Safari's page zoom and panned visual viewport, not verified on iOS Safari: the driver's Chromium and WebKit on Linux show neither

Not implemented in `createPointerKind`:

- an unknown pointer and hover before the device is read, or the server's guess in their place: Exact reads the device from the first frame
- anyPointer and anyHover, the device's other pointers
- unknown for a browser that knows neither media feature, where Exact reads fine and hover

Not implemented in `pointerKindOf`:

- a pointer kind that starts at the guess, as createPointerKind's initial takes it: Exact reads the device from the first frame

## Write a component the way upstream defines a primitive

Upstream's `definePrimitive` puts a component's options, state, methods and parts in one definition, which an adapter renders in each framework. A Contract component is that definition already, and Exact renders it: each upstream field has a Contract form.

- `options` and their kinds are the component's `props`, each typed; a prop has no default, so the caller passes every one, and a callback is an `action` prop.
- `state` is the component's `state`, and `sync`, `controlled` and `defaultValue` come down to one rule this package follows throughout: the caller owns the value, passes it as a prop and receives each new value through an action prop, as [Report a change and let the caller refuse it](#report-a-change-and-let-the-caller-refuse-it) shows. `context.onOptions` is a `task … key=prop` with `change(action)` in a component used outside a `for` over data; it also runs once after the component's first commit, so the action compares the prop with what it last saw.
- `api` is the component's actions; `context.onDestroy` needs no counterpart, since a component's state and tasks end when it leaves the page.
- Each slot is an element of the view: `attrs` its bound attributes, `press` its `press=`, `on` its other handlers (`key=` for `keydown`), `present` an `if` around it, `role` its `role=`, `focus` its `tabindex` or a `focus(id)` command, and `bind`'s measuring an action's `frame(id)` or `measure(id)`.
- `part.id` is an `id` prop that the component builds its elements' IDs from, so a trigger's `aria-controls` names its panel, as upstream's parts build theirs; `idPart(value)` escapes a value inside one ([Make an ID from a value](#make-an-id-from-a-value)).
- `data-slot` names a part for styling: in Exact a component styles its own elements with attributes and `class`, and a `data-*` word, such as `data-open`, is written only once the app declares it ([Style a part from its state](#style-a-part-from-its-state)).
- The `agent` key has no counterpart: Exact's agent reads the page's accessibility tree and presses what it shows.

The disclosure upstream builds as a primitive, with its trigger, its panel present while open and the IDs that tie them, is this component:

```contract
use openAttrs from "exact-ui-sdk/attrs"

component Disclosure
  props
    id: string
    label: string
    open: bool
    onOpenChange: action
  view
    column gap=4
      for a in [openAttrs(open)] key=0
        button label id=`${id}-trigger` aria-expanded=open aria-controls=(open ? `${id}-panel` : "") data-open=a.open data-closed=a.closed press=onOpenChange(not open)
        if open
          column id=`${id}-panel` role="region" aria-labelledby=`${id}-trigger` data-open=a.open data-closed=a.closed
            text "Two items, ships Monday."
```

The attrs app also holds upstream's copy button, whose press writes the clipboard with Exact's `copyText`, reads Copied until a second after the last copy, through a `task … when copied key=count` whose `after(1000, …)` a further copy re-arms, and goes back at once when its text changes, and its search field, whose Escape clears a query and is left alone on an empty field. A component that renders several of the same part keys each row of a `for` by its item, and each row's handlers capture that item, where upstream keys a part by its `id` or `value` prop.

The supported input is a component written as Contract, with the slots, handlers and attributes above. Some of upstream's primitive has no Contract counterpart, and the catalog maps the cases that test it as inapplicable: the framework adapters that render a primitive and the part objects, listeners and store they read; an author's id written on a part's element, which every reference to the part follows, since a Contract component writes its own elements and makes their ids from its props; features that add slots and methods to an instance once it exists, since a component's elements and actions are fixed as it compiles; and the development warnings for a part's role, focus, keys and ARIA, of which Exact's compiler refuses a literal role that is no WAI-ARIA role as it builds.

### Find a part from an action

Upstream's `elements(context, slot)` lists a slot's bound parts in page order, so a method can find one without an index of its own. A Contract component renders its parts from the caller's data, which is already in page order, so an action finds the part in the data and moves focus to it by the id it renders with, as the attrs app's fields page does for upstream's first-empty-field example:

```contract
use idPart from "exact-ui-sdk/attrs"

shape FieldEntry
  name: string
  label: string
  value: string

component Fields
  props
    fields: FieldEntry[]
    onEdit: action
  action nextEmpty()
    match first(fields.filter(f => f.value == ""))
      case some(f)
        focus(`field-${idPart(f.name)}`)
      case none
        focus("fields-done")
  view
    column gap=4
      for f in fields key=f.name
        input id=`field-${idPart(f.name)}` aria-label=f.label value=f.value input=onEdit(f.name)
      button "Next empty field" press=nextEmpty
      button "Done" id="fields-done"
```

When the caller moves its fields, the next press follows the new order. The supported input is parts rendered from the caller's data in page order, each with an ID the action can name.

Not implemented in `elements`:

- a part's element, for work an action can't do through a command such as `focus(id)` or a read such as `frame(id)`

### Keep a part current while state changes often

Upstream's `live` writes a frequently changing key's attributes straight to the elements, `selects` tells a part only of the changes to the values it compares with its own key, and `direct` keeps chosen attributes from `attrs` current without rendering the part again. Exact needs none of them: a commit evaluates again only the bindings that read state it changed, and writes only the attributes whose values changed, so a text that reads one counter is not evaluated when another counter changes, and a part that compares state with its own item changes only when that comparison does. Rows of a `for` that each compare one shared value with their own item, such as `stHovered == seat`, all read that value, so a commit that changes it evaluates every row's binding, and writes only the rows whose comparison changed. In the attrs app's seats, the pointer moving from one seat to the next changes only those two seats' `data-hovered` and the label that names the seat under the pointer, and choosing a seat changes only that seat's `aria-pressed`, the one chosen before and the status. A filter that hides items by `display` keeps each item's element as it types, and a list its caller starts filtered hides the items that don't match from its first frame:

```contract
use idPart from "exact-ui-sdk/attrs"

component Seats
  props
    seats: string[]
    chosen: string
    onChoose: action
  state stHovered = ""
  action stHover(seat: string, over: bool)
    if over
      stHovered = seat
    else if stHovered == seat
      stHovered = ""
  view
    row role="group" aria-label="Seats" gap=4
      for seat in seats key=seat
        button seat id=`seat-${idPart(seat)}` aria-pressed=(chosen == seat) data-hovered=(stHovered == seat ? some("") : none) hover=stHover(seat) press=onChoose(seat)
```

The cost is a pass over the rows' bindings at each commit that changes the value they share, which upstream's narrowing skips; work a list-wide value out once in the expression the rows render from, as the grid recipe does ([Update only the cells a move reaches](#update-only-the-cells-a-move-reaches)). The supported input is parts that compare state with their own item.

### Style a part from its state

[attrs.contract](attrs.contract) gives `openAttrs(open)` and `checkedAttrs(checked, indeterminate)`, upstream's `data-open` or `data-closed`, and `data-checked`, `data-unchecked` or `data-indeterminate`, as records of `option<string>` fields: `some("")` writes an empty attribute and `none` leaves it out, as upstream's `""` and `undefined` do, so a part is marked one way at a time. Bind each field to its `data-*` attribute, through a one-item `for` that works the record out once. Exact writes a `data-*` word only when the app declares it in app.json, `"data": ["open", "closed"]`, and refuses the build otherwise (`bake-undeclared-data`), so an app that uses these lists the words it binds, and a package can't declare them for it ([Requests for the Exact team](exact-requests.md)). `checkedAttrs` takes `indeterminate` as a flag of its own, where upstream's takes `true`, `false` or `"indeterminate"`, since a Contract parameter has one type; while it is true, the part is `data-indeterminate`. Exact's `aria-checked` takes only a bool, so the attrs app's partly checked checkbox has `aria-checked` false and the accessible description Partly checked, through `aria-describedby`, as CheckboxGroup's parent stands in for mixed with its summary ([Check options](#check-options)).

Upstream's `css(declarations)` builds a `style` attribute's text from declarations and skips the undefined ones. Contract has no style attribute: each declaration is an attribute of its own, so a value is a bound attribute, and a value a stylesheet reads is a custom property such as `--volume`, bound to a percentage, which a length attribute reads with `var(--volume)`. A custom property bound to `none` is left out of the element's style, and one bound to `some(1.5)` writes `--zoom: 1.5`; a literal that is neither a number nor a length is refused (`lower-attr-value`), but a computed text reaches the style unchecked, so a component binds a number or a length, never text. Another property can't be left out (`lower-attr-type`): bind its initial value, such as `top="auto"`.

```contract
component Volume
  props
    volume: number
    zoomed: bool
  view
    column width="200px" height="8px"
      column --volume=`${volume}%` --zoom=(zoomed ? some(1.5) : none) width="var(--volume)" height="8px" background-color="AccentColor"
```

The supported input is a part marked open or closed, and checked, unchecked or partly checked. The two functions answer as upstream's do for every state.

### Make an ID from a value

`idPart(value)` in [attrs.contract](attrs.contract) is upstream's: it escapes `%` and every character JavaScript's `\s` matches, the 25 white space characters, as `encodeURIComponent` does, so a value such as `two words` or `100%` builds an ID with no space in it, `tabs-tab-two%20words`, and two values never share one, since `%` is escaped too. It answers as upstream's does over a recorded corpus of values holding every character it encodes. Tabs and the [panel recipe](#animate-a-panel-open-and-closed)'s `Faq` escape their values with it. Accordion, Autocomplete, Combobox, Command, Listbox, Menubar, NavigationMenu, NestedNavigationMenu, SegmentedControl, Timeline, ToggleGroup, Toolbar, Tree, TriggerMenu and Waterfall escape theirs with `encodeURIComponent`, which escapes more and is also distinct for every value; a component that joins two values with `-` escapes `-` as well, as NestedNavigationMenu does, so two pairs can't join to one ID. RadioGroup and CheckboxGroup put an option's value into its IDs as it is, and Toast a toast's `id`, so give those values with no white space. The supported input is any text.

## Report a change and let the caller refuse it

Upstream's `createChange` makes the `change(key, value, details)` an api calls: it reports the next value through `on<Key>Change` with a `details` record and writes it unless the app controls the key or cancels. This package's components leave the value to their caller, who passes it as a prop and receives each next value through an action prop; a caller that keeps its value refuses the change, and one that writes another, such as a clamp, puts that in its place. [change.contract](change.contract) gives the record such a call carries: `changeDetails(reason, eventSource, cause)` is a `ChangeDetails` of upstream's `reason` and `source`, which `changeSource(reason, eventSource, cause)` works out as upstream's does. A reason upstream's vocabulary calls programmatic, such as `"timeout"` or `"imperative"`, reports `"programmatic"`; otherwise the source of the event behind it, `""` for none, or, without one, `cause`, the source of the change whose callback made this one, else `"programmatic"`; and a cause of `"agent"` reports `"agent"` whatever else holds. Exact has no page-wide cause as upstream's `withSource` keeps, so a callback that changes something in turn passes its details' `source` as `cause`.

```contract
use ChangeDetails, changeDetails, pressInput, pressKeyDown, pressPointerDown, pressSource from "exact-ui-sdk/change"

component MuteButton
  props
    muted: bool
    onMutedChange: action
  state mbPress = pressInput()
  action mbDown(e: PointerEvent)
    mbPress = pressPointerDown(e.pointerType)
  action mbKey(k: string)
    mbPress = pressKeyDown(mbPress, k)
  action mbPressed()
    let source = pressSource(mbPress)
    mbPress = pressInput()
    onMutedChange(not muted, changeDetails("press", source, ""))
  view
    button (muted ? "Unmute" : "Mute") pointerdown=mbDown key=mbKey press=mbPressed
```

A component asks only when the value would change, as upstream's `change` returns false for the value the key already holds, so its caller hears no change that changes nothing; and it asks once for an interaction, so a refused change stays refused until the next one: the change app's confirm button, refused while its caller is locked, asks once for the press and not again by itself. A caller that changes the value from inside its callback stands over the change that called it, a value written back is the same change, and a write to another key leaves the first in place, as upstream's change callbacks do. The supported input is a value the caller owns.

Not implemented in `createChange`:

- cancelable changes to a value the component keeps itself: a Contract action prop returns nothing, so the caller keeps the value and refuses a change by keeping it
- the event behind a change, which details carry as event
- a change's source passed on by itself to the changes its callback makes, as withSource does: the caller passes it as cause

### Commit at the end of an interaction

Upstream's `createCommit` reports a key's value once an interaction that changed it in steps ends, such as a slider's drag, with uncancelable details and whatever else the component gives. A component calls two action props, one at every step and one when the pointer lifts or a key ends, as this package's Slider, Resizable and NumberInput do, and gives the commit the same `changeDetails`; the change app's dial reports each move of a drag and commits once on release with the reason `"drag"`, the source `"mouse"` and its handle, and reports an arrow key's step at once and commits it as the key is released. A commit reports the value the caller holds, its `value` prop by then, as upstream's components pass `createCommit` the value in their store, so a step the caller refused commits the value it kept: the dial's caller that holds its volume at 0 hears ArrowRight ask for 1 and commit 0. The supported input is an interaction that ends with a pointer release or a key's end, as the dial's does.

Not implemented in `createCommit`:

- the event behind a commit, which details carry as event

### Report an event that isn't state

Upstream's `dispatch` calls an option such as `onDelete(file, details)` with a change's details, and returns whether the app canceled it, so the primitive can skip what the event would have done. A Contract component calls its action prop with `changeDetails`, and leaves the work to its caller, who owns the data and does it or refuses it: the change app's file list asks to delete a file with the reason `"delete-press"`, and its caller deletes every file but the readme. The supported input is an event the caller can do or refuse itself, since the component never learns which it chose.

Not implemented in `dispatch`:

- telling the component a callback canceled, so it skips what the event would have done

### Tell how a change was made

Upstream's `sourceOf(event)` says whether a mouse, a finger, a pen, the keyboard, assistive technology or a script caused an event, and `isFocusFromKeyboard()` whether focus just arrived from the keyboard, both from document-wide listeners. In Contract a key handler's event is the keyboard and a pointer handler's `pointerType` its kind, and [change.contract](change.contract) tracks what upstream's listeners do as values:

- `PressInput` is what a pressable element heard before its `press`: `pressPointerDown(e.pointerType)` from its `pointerdown`, `pressKeyDown(press, key)` from its key handler, and `pressSource(press)` in its press action, `"mouse"`, `"touch"` or `"pen"` after a pointer, `"keyboard"` after Enter or Space, and `"virtual"` after neither, as a screen reader's press is; the action then starts again from `pressInput()`.
- `InputModality` is how someone is working now: a root's `keycapture` calls `inputKeyDown(modality, key, e)`, its `pointerdown` `inputPointerDown(modality, e.pointerType)`, and a `task … when not page.hasFocus` with `after(1, …)` `inputWindowLeft(modality)`; `inputSourceNow(modality)` is upstream's `sourceOf()` without an event, and `isFocusFromKeyboard(modality)` its check, which a `focusin` action reads, false once the window lost focus until the next key or pointer; a `focusout` action clears what the `focusin` one showed. Contract has no capture-phase `pointerdown`, so the root hears a pointer only through the bubbling one, and a child whose `pointerdown` calls `stopPropagation()`, as DateInput's segments do, hides that pointer from it: after the keyboard, a press on such a child still reads as the keyboard and focus it takes as from the keyboard, where upstream's capture-phase listener hears the pointer first.

```contract
use InputModality, inputKeyDown, inputModality, inputPointerDown, inputWindowLeft, isFocusFromKeyboard from "exact-ui-sdk/change"

shape PageFacts
  hasFocus: bool

component Saver
  resource facts = exactPage() as shape PageFacts
  state modality = inputModality()
  state hint = false
  action noted(k: string, e: KeyboardEvent)
    modality = inputKeyDown(modality, k, e)
  action pointed(e: PointerEvent)
    modality = inputPointerDown(modality, e.pointerType)
  action left()
    modality = inputWindowLeft(modality)
  action focused()
    hint = isFocusFromKeyboard(modality)
  action blurred()
    hint = false
  task windowLeft when not facts.hasFocus
    after(1, left)
  view
    column keycapture=noted pointerdown=pointed
      button "Save" focusin=focused focusout=blurred
      if hint
        text "Press Enter to save"
```

The functions answer as upstream's do over a recorded corpus of presses by each pointer, Enter and Space, keys with and without modifiers in a field and on the pressed element, pointers elsewhere, presses with nothing behind them and the window losing focus, and of the source every reason, event source and cause gives. The supported input is presses that follow their own pointer press or key, under a root no child of which stops a `pointerdown`: a pointer pressed on an element and released elsewhere leaves its mark until the element's next press or key, so a screen reader's later press of it reads as that pointer, where upstream forgets it after the event's task. A component with several pressable rows keeps the row each mark was made on, so a press of another row with nothing behind it reads as virtual, as the change app's file list does.

Not implemented in `sourceOf`:

- a pointer that assistive technology makes up, with no size and no pressure, told from a finger or a mouse
- an event a script dispatched, told apart as programmatic

Not implemented in `isFocusFromKeyboard`:

- focus a popup moves in or back as it opens or closes, which upstream counts as not from the keyboard
- a pointer pressed on a child that stops its `pointerdown`, such as a DateInput segment, which upstream's capture-phase listener hears before the child does ([Requests for the Exact team](exact-requests.md))

Contract's `PointerEvent` has no `width` and `height` and its events no `isTrusted`, so a press Android's TalkBack or iOS VoiceOver makes up reads as a mouse or a finger, and a script's `click()` as virtual ([Requests for the Exact team](exact-requests.md)).

### Drive a component from outside

Upstream's `createController` is a handle, made outside any component and passed in, whose methods call the attached instance's api, such as a countdown's `start(30)`, `stop()` and `left()`. A Contract caller already holds the state such methods change, so its own actions are the methods, and its state the reads: the change app's countdown shows the `left` and `running` its caller keeps, the caller's Start 30 and Stop buttons set them and its timer ticks them, with the reasons `"imperative"` and `"timeout"`, and a read answers what the caller holds. There is nothing to attach before a method can run or to detach once the component leaves. The supported input is a component whose state its caller holds; one that keeps its own state can't be driven this way.

## Undo and redo

[undo.contract](undo.contract) is upstream's `createUndoStack` as values. An `UndoStack` holds its steps, the one shown and the group of the last edit; `undoStack(initial)` starts one, `undoRecord(stack, state, group, time)` records the state after an edit with upstream's defaults, a limit of 100 steps and a group delay of 500 ms, and `undoRecordWith(stack, state, group, time, limit, groupDelay)` with the caller's, which it reads at each edit, as upstream's options given as a getter are. Edits of one `group` join a step while each comes less than `groupDelay` milliseconds after the last, an edit with the group `""` is a step of its own, and the limit drops the oldest steps. `undoSeal(stack)` ends the group, as a caller does when focus leaves the field; `undoUndo(stack)` and `undoRedo(stack)` step back and forward, and `undoShown(stack)` is the state to show; `undoCanUndo(stack)` and `undoCanRedo(stack)` say whether there is a step to go to, so a caller disables its buttons by them and shows `undoShown` only after a step it could take, as upstream's `undo()` returns `undefined` at the first step. A new edit after undoing drops what was undone. Upstream's `map(update)` is the caller's own copy, `UndoStack(stack, entries=stack.entries.map(e => …))`, which adds no step, and `reset(state)` is `undoStack(state)`.

```contract
use UndoStack, undoCanRedo, undoCanUndo, undoRecordWith, undoRedo, undoSeal, undoShown, undoStack, undoUndo from "exact-ui-sdk/undo"
use matchesShortcut, shortcutApple from "exact-ui-sdk/shortcuts"

component Notes
  state notes = undoStack("")
  state draft = ""
  action typed(next: string)
    draft = next
    notes = undoRecordWith(notes, next, "typing", performanceNow(), 10, 800)
  action shown(next: UndoStack)
    notes = next
    draft = undoShown(next)
  action keyed(k: string, e: KeyboardEvent)
    if matchesShortcut(e, "mod+shift+z", shortcutApple())
      preventDefault()
      shown(undoRedo(notes))
    else if matchesShortcut(e, "mod+z", shortcutApple())
      preventDefault()
      shown(undoUndo(notes))
  action undid()
    shown(undoUndo(notes))
  action redid()
    shown(undoRedo(notes))
  action sealed()
    notes = undoSeal(notes)
  view
    column gap=8
      textarea aria-label="Notes" value=draft input=typed key=keyed focusout=sealed
      row gap=8
        button "Undo" disabled=(not undoCanUndo(notes)) press=undid
        button "Redo" disabled=(not undoCanRedo(notes)) press=redid
```

`time` is the caller's clock, `performanceNow()` in an action, where upstream reads `Date.now()`; only the time between edits counts. The supported input is text states, which a caller makes of what it keeps, and edits whose times go forward; the stack answers as upstream's does over a recorded corpus of records with groups, times, limits and delays, seals, undos, redos, maps and resets.

Not implemented in `createUndoStack`:

- snapshots of any value: Contract has no type parameters, so a stack keeps text, which its caller makes of its state

## Build a popup of your own

Upstream's `createPopup` gives a primitive of your own a popup's opening, closing, placement and focus through a preset, with `popupState` for its state and `popupTrigger`, `popupContent`, `popupClose`, `popupTitle`, `popupDescription`, `popupArrow`, `popupBackdrop` and `popupViewport` for its parts, or `popupSlots` for all of them. In Exact the browser's popover and dialog elements are those parts, and a component writes them:

- `popupState`'s `open` is a `state` that the content's `toggle` action keeps from the `ToggleEvent`'s `newState`. The browser holds whether the popup is shown, so the state follows it rather than drives it, and an action opens and closes it with `showPopover(id, source=…)` and `hidePopover(id)`. A popup that its caller opens and closes renders its content from an `open` prop instead, as Task below does.
- `popupTrigger` is a `button` whose `popovertarget` names the content, with `aria-haspopup`, `aria-expanded` bound to that state and `aria-controls`; a press, Enter or Space opens the popup and closes it again.
- `popupContent` is a `popover="auto"` element with `role="dialog"`, placed beside its trigger by `position-area` and `position-try-fallbacks` ([Place a popup](#place-a-popup)). Escape and a press outside close it, a press outside reaching what it pressed. When focus was inside, Escape returns it to the element that had it before the popup opened, as the browser does: the trigger after a press on it, and the button an action ran from when that action opened the popup with `showPopover(id, source=…)` (`PopoverFocus` in the [Exact knowledge](../knowledge/exact.md)).
- `popupClose` is a `button` with the content's `popovertarget` and `popovertargetaction="hide"`, which returns focus the same way.
- `popupTitle` and `popupDescription` are elements whose IDs the content's `aria-labelledby` and `aria-describedby` name.
- `popupArrow` is an element in the content that an action places from `frame()`, as the arrow recipe does ([Point an arrow at the anchor](#point-an-arrow-at-the-anchor)).
- `popupBackdrop` is a modal `dialog`'s `::backdrop` block, which takes `background-color` alone, and `closedby="any"` closes the dialog on a press on the backdrop, which never reaches the page.
- `popupViewport`, the full-screen box a sheet sits in, is a modal `dialog` the window's size holding the sheet against one of its edges, as `Drawer`'s is ([Show a panel from the edge of the screen](#show-a-panel-from-the-edge-of-the-screen)).

A preset picks the interaction, and in Exact the element does: `popover="auto"` for interactive content beside a trigger, as upstream's `popoverPreset`, a modal `dialog` opened by `showModal(id)` or a `command="show-modal"` button for a modal task, as `dialogPreset`, and a `popover="manual"` that a component shows and hides itself for a popup whose modality, reasons or exit it decides, as Task below. For the rest use the SDK's components: `Dialog`, `AlertDialog`, `Tooltip`, `HoverCard`, `Menu`, `Select`, `Combobox`, `DatePicker`, `Drawer` and `TriggerMenu`, and `Popover` for a popover whose focus rules are already written.

Upstream's invite popover, with its title, description, field and Done button, is this component:

```contract
use popoverArea, popoverFlips, popoverMarginBottom, popoverMarginLeft, popoverMarginRight, popoverMarginTop from "exact-ui-sdk/popover"

component Invite
  props
    id: string
    onOpenChange: action
  state open = false
  state touch = false
  action pointed(e: PointerEvent)
    touch = e.pointerType == "touch"
  action keyed(k: string)
    touch = false
  action toggled(e: ToggleEvent)
    let next = e.newState == "open"
    open = next
    if next and touch
      focus(`${id}-content`)
    else if next
      focus(`${id}-email`)
    touch = false
    onOpenChange(next)
  action left(e: FocusEvent)
    let other = match e.relatedTarget { case some(to) => to, case none => "" }
    if open and other != "" and not other.startsWith(`${id}-`)
      hidePopover(`${id}-content`)
  view
    row
      button "Invite" id=`${id}-trigger` testId=`${id}-trigger` popovertarget=`${id}-content` aria-haspopup="dialog" aria-expanded=open aria-controls=`${id}-content` pointerdown=pointed keycapture=keyed focusout=left
      column id=`${id}-content` testId=`${id}-content` popover="auto" role="dialog" tabindex=-1 aria-labelledby=`${id}-title` aria-describedby=`${id}-description` toggle=toggled focusout=left position-area=popoverArea("bottom", "start") position-try-fallbacks=popoverFlips("bottom", "start") margin=0 margin-top=popoverMarginTop("bottom", "start", 4) margin-bottom=popoverMarginBottom("bottom", "start", 4) margin-left=popoverMarginLeft("bottom", "start", 4) margin-right=popoverMarginRight("bottom", "start", 4) padding=12 gap=8 border-width=1 border-style="solid" border-color="-exact-separator" border-radius=8 background-color="-exact-background"
        text "Invite people" id=`${id}-title` testId=`${id}-title` role="heading" aria-level=2 font="-exact-headline"
        text "They get an email with a link to join." id=`${id}-description` testId=`${id}-description` role="paragraph"
        input id=`${id}-email` testId=`${id}-email` aria-label="Email"
        button "Done" id=`${id}-done` testId=`${id}-done` popovertarget=`${id}-content` popovertargetaction="hide"
```

Its caller hears `true` once it has opened and `false` once it has closed, however that happened, except that the browser reports the changes one action makes as one: an action that calls `showPopover` and then `hidePopover` reports only `false`, as `Popover`'s caller hears ([Edit something beside its trigger](#edit-something-beside-its-trigger)). Focus leaving the popup and its trigger closes it, as upstream's popover preset does: its trigger and every control in it have IDs that start with `<id>-`, so the `focusout` of either hides it when focus moves to an element whose ID does not, and Tab past Done or Shift+Tab before the trigger closes it with focus on where it went, while Tab and Shift+Tab between the trigger and the field keep it open. Focus moving to no element leaves it open. This is `Popover`'s rule cut down to a popup whose controls all carry the prefix; `Popover` also keeps it open for presses on controls of its caller's without one. A touch on the trigger focuses the popup itself, which `tabindex=-1` makes focusable, so no on-screen keyboard appears, as `Popover` does, while a mouse press or Enter focuses the field.

A modal task is a `dialog` of your own, as upstream's `dialogPreset` makes one. Its `animation` plays as it opens, and its `-exact-exit-animation` as Escape, a `command="close"` button, `close(id)` or `closedby` closes it: the dialog stays open and modal, and the page inert, until the exit ends, and its `close` action runs then, with focus back on what opened it. A close by Escape or `closedby` animates only when the browser marks the dialog's `cancel` event cancelable, as Exact's host reads it, and with reduced motion Exact closes it at once. Its controls stay in the page while it leaves, so Rename below takes the first of Save, Cancel and a dismissal for each opening: `settled` refuses a second Save or Enter, and Save after Cancel, Escape or a press on its backdrop, whose close request its `cancel` action hears, until its `close` action clears it. `closedby` takes a binding, so Rename refuses Escape and a press on its backdrop once its field is edited, and then closes only by Save or Cancel, which call `close(id)`, as upstream's preset refuses dismissals while it isn't dismissible. Shift+Tab on its field and Tab on Cancel, its first and last controls, move focus to the other end, so Tab stays inside it as it does in `Dialog`. A dialog with no title is named after its trigger by an `aria-label` holding the trigger's text, as Shortcuts below is:

```contract
keyframes popupIn
  from opacity=0 scale=0.96

keyframes popupOut
  to opacity=0 scale=0.96

component Rename
  props
    id: string
    onRename: action
    onClose: action
  state name = ""
  state dirty = false
  state settled = false
  action edited(value: string)
    name = value
    dirty = true
  action save
    if not settled
      settled = true
      onRename(name)
      close(id)
  action cancel
    if not settled
      settled = true
      close(id)
  action dismissed
    settled = true
  action firstKey(k: string, e: KeyboardEvent)
    if k == "Tab" and e.shiftKey
      preventDefault()
      focus(`${id}-cancel`)
  action lastKey(k: string, e: KeyboardEvent)
    if k == "Tab" and not e.shiftKey
      preventDefault()
      focus(`${id}-name`)
  action closed
    name = ""
    dirty = false
    settled = false
    onClose()
  view
    row
      button "Rename" id=`${id}-trigger` testId=`${id}-trigger` commandfor=id command="show-modal" aria-haspopup="dialog"
      dialog id=id testId=id role="dialog" aria-modal=true aria-labelledby=`${id}-title` closedby=(dirty ? "none" : "any") cancel=dismissed close=closed animation="popupIn 150ms ease-out both" -exact-exit-animation="popupOut 150ms ease-in both"
        ::backdrop
          background-color="rgba(0, 0, 0, 0.4)"
        column gap=8
          text "Rename file" id=`${id}-title` testId=`${id}-title` role="heading" aria-level=2 font="-exact-headline"
          input id=`${id}-name` testId=`${id}-name` aria-label="Name" value=name input=edited keycapture=firstKey
          row gap=8 flex-wrap="wrap"
            button "Save" id=`${id}-save` testId=`${id}-save` press=save
            button "Cancel" id=`${id}-cancel` testId=`${id}-cancel` press=cancel keycapture=lastKey

component Shortcuts
  props
    id: string
    label: string
  view
    row
      button label id=`${id}-trigger` testId=`${id}-trigger` commandfor=id command="show-modal" aria-haspopup="dialog"
      dialog id=id testId=id role="dialog" aria-modal=true aria-label=label closedby="any"
        column gap=8
          text "Press / to search." testId=`${id}-text` role="paragraph"
          button "Done" id=`${id}-done` testId=`${id}-done` commandfor=id command="close"
```

The popup-recipes app holds the three side by side. Its checks open the Invite popup by a press and Enter, close it by Escape, Done, a press outside, a second press of its trigger, Tab past Done and Shift+Tab before its trigger, and find it 4 px below its trigger's start edge; a WebKit 2388 check finds a tap on its trigger focusing the popup and a press and Enter focusing its field. They open Rename, find it labelled by its title's ID with no `aria-label` and its backdrop `rgba(0, 0, 0, 0.4)`, close it by a press on the backdrop that the page never hears and by Escape, and find its entrance played and its exit started while it was still open and modal, before its caller heard the close, after Escape, Cancel, Save and a press on the backdrop; in Chromium the driver's clock runs the exit to its end before the next step, and a WebKit 2388 check on the real clock also finds the exit ending before the close. They find Escape and a press on the backdrop refused once its field is edited, Save handing the name to its caller, and the field empty and the backdrop closing it when it opens again; Tab and Shift+Tab wrapping inside it; and its caller hearing one name after two script clicks on Save in one task in Chromium, and, on WebKit 2388's real clock, after a double click and two Enters on Save, and none after Cancel, Escape or a press on the backdrop followed by Save. They find Shortcuts a modal dialog named after its trigger with no `aria-labelledby`, and focus on each popup's first control and back on its trigger each time.

A popup whose modality, reasons and exit its component decides shows a `popover="manual"` itself. A popover an `if` removes plays its `-exact-exit-animation` and stays in the top layer while it plays, taking no presses, so a press on it reaches the page under it, as upstream's popup animating out lets one through; the browser's own hiding, by Escape, a press outside or an invoker of a `popover="auto"`, or `hidePopover`, hides a popover at once. Task renders its content while its `open` prop is true, and a task keyed on `open` shows it with its trigger as the source and focuses its field. It asks its caller to open or close through `onOpenChange` with a reason, `trigger-press`, `close-press`, `escape-key` or `outside-press`, and changes only as `open` does, so a caller that keeps `open` refuses the change, as upstream's controlled popup's owner does, a caller that starts with `open` true has it open from the start, and a component that needs more details passes its action prop more arguments, as Task passes its reason. Its `modal` prop, `"none"`, `"modal"` or `"trap"`, may change while it is open, and focus stays where it was. While it is `"modal"` the page it wraps, its slot and its trigger, is inert and its scroll stops, its content is `aria-modal`, and a backdrop takes a press outside, which closes it without reaching the page; while it is `"modal"` or `"trap"`, Shift+Tab on its field and Tab on Done keep focus inside; while it is `"none"` or `"trap"`, a press on the page closes it and reaches what it pressed:

```contract
use popoverArea, popoverFlips, popoverMarginBottom, popoverMarginLeft, popoverMarginRight, popoverMarginTop from "exact-ui-sdk/popover"

keyframes popupIn
  from opacity=0 scale=0.96

keyframes popupOut
  to opacity=0 scale=0.96

component Task
  props
    id: string
    open: bool
    modal: string
    onOpenChange: action
  slot
  state returning = false
  state fromTrigger = false
  derive blocking = open and modal == "modal"
  derive trapped = open and modal != "none"
  action follow
    if open
      showPopover(`${id}-content`, source=`${id}-trigger`)
      focus(`${id}-name`)
    else if returning
      returning = false
      focus(`${id}-trigger`)
  task opening key=open
    change(follow)
  action triggerDown
    fromTrigger = true
  action pressed
    fromTrigger = false
    returning = open
    onOpenChange(not open, "trigger-press")
  action pageDown
    if fromTrigger
      fromTrigger = false
    else if open and not blocking
      onOpenChange(false, "outside-press")
  action backdropPressed
    returning = true
    onOpenChange(false, "outside-press")
  action done
    returning = true
    onOpenChange(false, "close-press")
  action keys(k: string)
    if k == "Escape" and open
      returning = true
      onOpenChange(false, "escape-key")
  action firstKey(k: string, e: KeyboardEvent)
    if k == "Tab" and e.shiftKey and trapped
      preventDefault()
      focus(`${id}-done`)
  action lastKey(k: string, e: KeyboardEvent)
    if k == "Tab" and not e.shiftKey and trapped
      preventDefault()
      focus(`${id}-name`)
  view
    column position="relative" keycapture=keys
      column id=`${id}-page` testId=`${id}-page` height="100vh" box-sizing="border-box" overflow=(blocking ? "hidden" : "auto") inert=blocking pointerdown=pageDown padding=24
        column gap=8 flex-shrink=0
          row
            button "New task" id=`${id}-trigger` testId=`${id}-trigger` aria-haspopup="dialog" aria-expanded=open aria-controls=`${id}-content` pointerdown=triggerDown press=pressed
          children
      if blocking
        box testId=`${id}-backdrop` aria-hidden=true position="absolute" inset=0 background-color="rgba(0, 0, 0, 0.4)" press=backdropPressed
      if open
        column id=`${id}-content` testId=`${id}-content` popover="manual" role="dialog" aria-labelledby=`${id}-title` aria-modal=blocking position-area=popoverArea("bottom", "start") position-try-fallbacks=popoverFlips("bottom", "start") margin=0 margin-top=popoverMarginTop("bottom", "start", 4) margin-bottom=popoverMarginBottom("bottom", "start", 4) margin-left=popoverMarginLeft("bottom", "start", 4) margin-right=popoverMarginRight("bottom", "start", 4) padding=12 gap=8 border-width=1 border-style="solid" border-color="-exact-separator" border-radius=8 background-color="-exact-background" animation="popupIn 150ms ease-out both" -exact-exit-animation="popupOut 150ms ease-in both"
          text "New task" id=`${id}-title` testId=`${id}-title` role="heading" aria-level=2 font="-exact-headline"
          input id=`${id}-name` testId=`${id}-name` aria-label="Task name" keycapture=firstKey
          button "Done" id=`${id}-done` testId=`${id}-done` press=done keycapture=lastKey
```

One popup can serve several triggers, each handing it its own content: People below opens one card beside the trigger the pointer rests on for 300 ms, with that person's name in it, moves it to another trigger the pointer rests on, and closes it 300 ms after the pointer leaves both; a press on a trigger keeps it open after the pointer leaves, and a second press closes it. It closes when the window loses focus, which `exactPage().hasFocus` turning false tells it, and tells its caller each change it makes with `trigger-hover`, `trigger-press` or `window-blur`; Escape and a press outside, which the browser handles for a `popover="auto"`, reach its `toggle` with no reason, so its caller hears `""`, as the checks find for Escape:

```contract
use popoverArea, popoverFlips, popoverMarginBottom, popoverMarginLeft, popoverMarginRight, popoverMarginTop from "exact-ui-sdk/popover"

shape PopupAttention
  hasFocus: bool

component People
  props
    id: string
    names: string[]
    onOpenChange: action
  resource page = exactPage() as shape PopupAttention
  state over = ""
  state person = ""
  state held = false
  action hovered(who: string, now: bool)
    if now
      over = who
    else if over == who
      over = ""
  action show(who: string, reason: string)
    if person != ""
      hidePopover(`${id}-card`)
    person = who
    showPopover(`${id}-card`, source=`${id}-${who}`)
    onOpenChange(true, reason)
  action shut(reason: string)
    person = ""
    held = false
    hidePopover(`${id}-card`)
    onOpenChange(false, reason)
  action pressed(who: string)
    if person == who and held
      shut("trigger-press")
    else if person == who
      held = true
    else
      held = true
      show(who, "trigger-press")
  action enter
    if over != "" and over != "card" and over != person
      show(over, "trigger-hover")
  action leave
    if person != "" and not held and over == ""
      shut("trigger-hover")
  action attention
    if person != "" and not page.hasFocus
      shut("window-blur")
  action toggled(e: ToggleEvent)
    if e.newState == "closed" and person != ""
      person = ""
      held = false
      onOpenChange(false, "")
  task hoverOpen when (over != "" and over != "card" and over != person)
    after(300, enter)
  task hoverClose when (over == "" and person != "" and not held)
    after(300, leave)
  task blur key=page.hasFocus
    change(attention)
  view
    row gap=48
      for name in names key=name
        button name id=`${id}-${name}` testId=`${id}-${name}` aria-haspopup="dialog" aria-expanded=(person == name) aria-controls=`${id}-card` hover=hovered(name) press=pressed(name)
      column id=`${id}-card` testId=`${id}-card` popover="auto" role="dialog" aria-labelledby=`${id}-name` hover=hovered("card") toggle=toggled position-area=popoverArea("bottom", "center") position-try-fallbacks=popoverFlips("bottom", "center") margin=0 margin-top=popoverMarginTop("bottom", "center", 4) margin-bottom=popoverMarginBottom("bottom", "center", 4) margin-left=popoverMarginLeft("bottom", "center", 4) margin-right=popoverMarginRight("bottom", "center", 4) padding=12 gap=8 border-width=1 border-style="solid" border-color="-exact-separator" border-radius=8 background-color="-exact-background"
        text person id=`${id}-name` testId=`${id}-name` role="heading" aria-level=2 font="-exact-headline"
        button "Message" id=`${id}-message` testId=`${id}-message`
```

The popup-reasons app's task page wraps a page button and the caller's record of what it heard in Task, and its people page shows People for Ada and Bea. Its checks find Task's caller hearing each reason, open and closed, and a caller that refuses keeping it closed; Task opened from the start open and focused on its field as the page appears; each of the six changes of modality made while it is open keeping focus on its field and setting the page's `inert`, its scroll and `aria-modal`, Tab wrapping inside once it is modal or traps focus and passing out of it otherwise, and a press on the page button consumed by the backdrop while modal and reaching the button otherwise; and, on WebKit 2388's real clock with the exit slowed to 1.5 s, the exit after Escape playing with the popup still shown, and a press on the page button under it reaching the button before it is removed, modal or not. They find People open after the pointer has rested on Ada for 300 ms and not at 150 ms, then beside Bea with Bea in it, closed once the pointer has left, kept open by a press on Ada after the pointer left and closed by a second press, closed by the window losing focus and by Escape, and each reason its caller heard.

A sheet open from the start is a modal `dialog` that a task keyed on `true` opens with `showModal(id)` as its component mounts, against the bottom of the window and marked `data-presentation="sheet"`, as upstream's sheet is marked; the app declares `presentation` in app.json's `data` ([Style a part from its state](#style-a-part-from-its-state)). On a route rendered for each request (`render=request`) its markup holds its role, `aria-modal` and the `aria-labelledby` that names its title, as upstream's server rendering does; it opens once the app starts in the browser:

```contract
component Settings
  props
    id: string
    startOpen: bool
  action enter
    if startOpen
      showModal(id)
  task present key=true
    change(enter)
  view
    row
      button "Settings" id=`${id}-trigger` testId=`${id}-trigger` commandfor=id command="show-modal" aria-haspopup="dialog"
      dialog id=id testId=id role="dialog" aria-modal=true aria-labelledby=`${id}-title` closedby="any" data-presentation="sheet" margin=0 top="auto" bottom=0 left=0 width="100%" max-width="100%" box-sizing="border-box" padding=16 border-width=0 border-top-left-radius=12 border-top-right-radius=12 background-color="-exact-background"
        ::backdrop
          background-color="rgba(0, 0, 0, 0.4)"
        column gap=8
          text "Settings" id=`${id}-title` testId=`${id}-title` role="heading" aria-level=2 font="-exact-headline"
          button "Done" id=`${id}-done` testId=`${id}-done` commandfor=id command="close"
```

The popover-server app renders Settings on such a route. Its checks render the page through Exact's `pageServer` and find the dialog's role, `aria-modal`, `aria-labelledby`, `data-presentation` and its title in the markup, and in the browser find the sheet open and modal across the bottom of the window as the page appears, with focus on Done, closed by Done and opened again by its trigger.

The supported input is a popup written with Exact's popover and dialog elements and opened by a press, a key, the pointer resting on its trigger or an action.

Not implemented in `createPopup`:

- a press that reaches the page while a modal `dialog`'s exit animation plays, and the close heard as the exit starts: Exact keeps the dialog modal and the page inert until the exit ends, and runs its `close` action then; Task's modal popover lets the press through
- an exit animation when the browser hides a popover, by Escape, a press outside, an invoker or `hidePopover`: it hides at once, so a popup animates out only when its own action removes it, as Task's does
- the reason for a change the browser makes itself: a popover's `toggle` hears only its new state, so Invite's caller hears none and People's hears `""` for Escape and a press outside; Task, which opens and closes only by its own actions, names each, and a change its caller makes through `open` comes with none, where upstream's `setOpen` and `close` report `imperative`
- hiding the document's own overflow while modal, as upstream does: Task stops the scroll of the page it wraps
- naming an untitled dialog the way the SDK's `Dialog` does: Shortcuts takes its trigger's text as an `aria-label`, where `Dialog` with an empty `title` keeps an `aria-labelledby` naming its `<id>-title` and writes no `aria-label`
- a popup the pointer opened closing when another popup of one's own opens by hover: People's triggers share one popup, and the SDK's `HoverCard`s in a list open one at a time
- a controller that opens a popup from code and waits for its result

Not implemented in `supportsTopLayer`:

- asking whether the browser has the top layer, as an app with a fallback for browsers without one would: Exact's web host puts every popover and modal dialog in the top layer

### Place a popup

Upstream's `position` places an element beside an anchor, an element, a point or anything with a rectangle, and flips it to the other side when there is no room. Exact places a popover against its invoker, the button whose `popovertarget` opened it or the `source` of `showPopover(id, source=…)`, by its `position-area`, and `position-try-fallbacks` moves it to the other side when there is no room. `popoverArea`, `popoverFlips` and the `popoverMargin…` functions of `exact-ui-sdk/popover` give the area, the fallbacks and the margins `Popover` uses for a `side`, an `align` and a gap, which keep it 8 px from the window's edges; [Edit something beside its trigger](#edit-something-beside-its-trigger) says where that placement differs from upstream's. For a point, such as where a press landed on a map, put a 1 px element at the point with `position="absolute"` inside a box with `position="relative"`, and open the popover with that element as its `source`, as `TriggerMenu` does at the caret. Enter or Space on the map gives no pointer location, `clientX` and `clientY` 0, so PinPage below pins the map's centre then:

```contract
use popoverArea, popoverFlips, popoverMarginBottom, popoverMarginLeft, popoverMarginRight, popoverMarginTop from "exact-ui-sdk/popover"

component PinPage
  state x = 0
  state y = 0
  state shown = false
  state side = "bottom"
  state arrowLeft = 0
  action dropped(e: MouseEvent)
    let map = frame("pin-map")
    let pointed = e.clientX != 0 or e.clientY != 0
    x = pointed ? round(e.clientX - map.x) : round(map.width / 2)
    y = pointed ? round(e.clientY - map.y) : round(map.height / 2)
    showPopover("pin-card", source="pin-anchor")
  action toggled(e: ToggleEvent)
    shown = e.newState == "open"
  action measure
    let anchor = frame("pin-anchor")
    let card = frame("pin-card")
    arrowLeft = max(0, min(card.width - 12, anchor.x + anchor.width / 2 - card.x - 6))
    side = card.y >= anchor.y + anchor.height ? "bottom" : "top"
  task placement when shown
    every(frame, measure)
  view
    column padding=8 gap=8 min-height="100vh" box-sizing="border-box"
      button id="pin-map" testId="pin-map" aria-label="Map" press=dropped position="relative" flex=1 min-height=0 padding=0 border-width=0 background-color="-exact-separator"
        box id="pin-anchor" testId="pin-anchor" aria-hidden=true position="absolute" left=`${x}px` top=`${y}px` width=1 height=1 pointer-events="none"
      column id="pin-card" testId="pin-card" popover="auto" role="dialog" aria-labelledby="pin-title" data-side=side toggle=toggled overflow="visible" position-area=popoverArea("bottom", "center") position-try-fallbacks=popoverFlips("bottom", "center") margin=0 margin-top=popoverMarginTop("bottom", "center", 8) margin-bottom=popoverMarginBottom("bottom", "center", 8) margin-left=popoverMarginLeft("bottom", "center", 8) margin-right=popoverMarginRight("bottom", "center", 8) padding=12 gap=8 border-width=1 border-style="solid" border-color="-exact-separator" border-radius=8 background-color="-exact-background"
        box id="pin-arrow" testId="pin-arrow" aria-hidden=true position="absolute" top=(side == "bottom" ? "-6px" : "auto") bottom=(side == "top" ? "-6px" : "auto") left=`${arrowLeft}px` width=10 height=10 rotate="45deg" background-color="-exact-background" border-color="-exact-separator" border-style="solid" border-width=0 border-top-width=(side == "bottom" ? 1 : 0) border-left-width=(side == "bottom" ? 1 : 0) border-bottom-width=(side == "top" ? 1 : 0) border-right-width=(side == "top" ? 1 : 0)
        text "Pin" id="pin-title" testId="pin-title" role="heading" aria-level=2 font="-exact-headline"
        text `At ${x}, ${y}` testId="pin-at"
        button "Done" id="pin-done" testId="pin-done" popovertarget="pin-card" popovertargetaction="hide"
```

The popup-recipes app's checks press the map at two points and find the card 8 px below the first and centred on it, and 8 px above the second, near the window's bottom, where there is no room below, and find Enter on the map pinning its centre. The anchor is where the action last put it, so a rectangle that moves by itself, such as a text selection's, moves the popover only when an action writes its place again.

#### Point an arrow at the anchor

The browser does not say which side it placed a popover on, and `frame()` does: PinPage's `measure`, which a task runs every frame while the card is open, compares the card's frame with the anchor's and writes `data-side`, `bottom` while the card lies below the anchor and `top` otherwise, and puts its arrow, a 10 px square turned 45°, on that edge under the anchor's centre, kept clear of the card's corners. The card's `overflow="visible"` keeps the arrow's outer half from being clipped, as upstream's popover preset undoes the browser's popover styles for its arrow, and the app declares `side` in app.json's `data`. The checks press the map below its middle, above it near the window's bottom and beside its left edge, where the card moves along the point to stay inside the window, and shrink the window under the open card until it flips above, and find `data-side` naming the card's side and the arrow's centre on that edge, under the point and on its side of the card each time. Once a fallback has placed a popover, Chromium keeps that fallback while it fits, so a card opened again after a flip can stay above a point that has room below, and `data-side` says so.

Not implemented in `position`:

- a virtual anchor read again every frame, such as a text selection's range
- the `--available-width` and `--available-height` room, and `--transform-origin`
- `data-align`, and a `data-side` of `left` or `right`: the arrow recipe tells above from below, the two sides its fallbacks choose between
- a `place()` that measures again at once
- alignment that follows the writing direction, since Exact takes physical `position-area` values alone

### Make a layer of your own

Upstream's `bindLayer` puts an element of your own in the stack its popups share: Escape asks the topmost layer to close, a press outside every layer closes them from the top, and a popup opened from inside a layer counts as inside it. Exact's `popover="auto"` elements are that stack in the browser. A popover opened from a control inside another, as by a `popovertarget` button there, is nested in it, so Escape closes the inner one first, with focus back on its invoker, and then the outer one; a choice that hides the inner one leaves the outer one open, a press inside the outer one closes only the inner one, and a press outside both closes both. The popup-recipes app's layer page, a Share popover holding an Access menu, a `popover="auto" role="menu"` of `button`s whose `popovertargetaction="hide"` closes it, checks each of these. For a layer whose outside presses must not reach the page, a modal `dialog` with `closedby="any"` takes them, as the Rename dialog above shows, and makes the page inert as well, as Task's backdrop does while it is modal. A layer that closes when the window loses focus hears `exactPage().hasFocus`, as People does.

Upstream's `bindPersistentLayer` keeps an element usable across layers, such as a toast region or a player that stays usable while a modal popup is open.

Not implemented in `bindLayer`:

- the reason the browser closes a `popover="auto"` layer, Escape or a press outside: its `toggle` hears only its new state; a layer that closes only by its own actions names them, as Task does
- a modal layer that only stops presses outside it from reaching the page: a modal `dialog` with `closedby="any"` stops them, and also makes the page inert
- a layer that is not a popover, such as an element in the page
- elements counted as inside the layer by a function, beyond the popovers opened from inside it

Not implemented in `bindPersistentLayer`:

- an element outside a modal dialog that stays usable while it is open, such as a toast region or a player: a popover shown before the dialog opens lies under its backdrop, and one shown after paints above the backdrop, but a press on either reaches the dialog and neither is in the accessibility tree while the dialog is open (`Notifications` in the [Exact knowledge](../knowledge/exact.md))

### Tell a dismissal from a choice

`isDismissal(reason)` from `exact-ui-sdk/change` is true for the reasons that dismiss a layer rather than choose something in it, `escape-key`, `outside-press`, `focus-out`, `window-blur`, `back` and `swipe`, as upstream's is, so a caller can ask "Discard changes?" only when its popup was dismissed. Exact's `toggle` and `close` carry no reason, so the reasons come from components that work them out from their own keys, presses and focus, as `Drawer`'s `onDismissAttempt` and `DatePicker`'s `onOpenChange` do; `Drawer` refuses the dismissals `isDismissal` names while it is not dismissible. The change app's check compares it with upstream's over every reason in upstream's vocabulary and some it does not list ([Check compatibility](#check-compatibility)).

## Pick a date from a calendar

`Calendar` shows a month as a `grid` of days under a row of weekday column headers, named by the month as Exact's `formatDate(…, "month-year")` writes it in the app's language, with a heading above it that announces the month shown (`aria-live="polite"`) between Previous and Next buttons. Each day is a `gridcell` named by its date in Exact's `"medium"` form (`Oct 16, 2026`) and showing its day of the month through `formatNumber`, `aria-selected` when it is the value, `aria-current="date"` on `today` and `aria-disabled` when it can't be picked; the days of the months before and after show at the grid's edges, out of the Tab order and without `aria-selected`, unless `showOutsideDays` is false, and `fixedWeeks` keeps six weeks in every month. The grid is one Tab stop, as upstream's roving focus is: the day focused last while it shows, else the selected date, else `today`, else the first date that can be picked. ArrowLeft and ArrowRight move a day, swapped when `direction` is `"rtl"`, ArrowUp and ArrowDown a week, Page Up and Page Down a month and with Shift a year, keeping the day of the month or taking the month's last, and Home and End go to the first and last day of the week; every move stops at `min` and `max`, and one that leaves the months shown turns them, as `onMonthChange(month, "list-navigation")` asks, and focuses the day once its month renders; while the caller keeps its month, focus and the Tab stop stay on the day the key left. A key with Alt, Control or Meta is left to the browser. Enter, Space or a press selects the focused day, as `onValueChange(date, "item-press")` asks, unless the day is unavailable, past `min` or `max`, or the calendar is `readOnly` or `disabled`; a press on the date already selected asks nothing, unless `deselectable` asks for `""`. A press on a day of the month before or after selects it and turns to its month, as `onMonthChange(month, "item-press")` asks after `onValueChange`, and focuses the day once its month renders; while the caller keeps its month, the press selects the day and leaves no day focused, as upstream's does, and a key onto such a day leaves focus where it was. A press on one before `min` or after `max` changes nothing and leaves focus where it was. Previous and Next ask for the month before and after (`"previous-press"`, `"next-press"`), or the page of months before and after when `pageBy` is `"page"`, and are `aria-disabled` at `min` and `max`. `unavailable` dates stay focusable, so keyboard users hear them, but can't be picked. `disabled` leaves no day in the Tab order and picks nothing, while Previous and Next stay in it marked `aria-disabled`, and a press on one of its days takes focus off whatever held it, as upstream's do; `readOnly` moves focus but picks nothing.

The caller holds the value and the month: `value` is an ISO date or `""`, `month` is `YYYY-MM` or `""` for the selected date's month, else `today`'s within `min` and `max`, and a caller that keeps its value or month refuses the change, which the next press or key asks for again, apart from a month or year select's. `UncontrolledCalendar` takes `defaultValue` and `defaultMonth` and holds both itself, still reporting every change. `months` shows that many months side by side, rounded down as upstream's are, and one for a number below 1 or not finite, each its own grid, with the days of the months around them only at the outer edges, so a date shows once, and the heading names the first and last. `MultipleCalendar` selects any number of dates, each press adding or removing one, and reports them sorted. `RangeCalendar` selects a `[start, end]` range in two presses or Enters: the first starts it, a pointer resting on a day, past `min` or `max` too, or a key moving focus previews the end, and the second ends it on either side of its start, which then becomes its end, or on the start itself for a range of one day; Escape drops the start before it closes anything. `minDays` and `maxDays` bound the range's length counting both ends, 0 for no bound, and no range may hold an `unavailable` date unless `allowUnavailable` is true; while a range is being picked, the days that can't end it read as disabled, and a press on one keeps the start. `UncontrolledMultipleCalendar` and `UncontrolledRangeCalendar` hold their values as `UncontrolledCalendar` does. Every variant reports `[]` or `""` for nothing selected. `CalendarMonthSelect` and `CalendarYearSelect` are upstream's month and year selects, apart from the calendar so a plain one pays nothing for them: each is the package's `Select`, the host's own picker with a visible `label`, showing the `month` the calendar shows and asking for another through `onMonthChange(month, "select-change")`, kept between `min` and `max` as upstream's are. The month select offers the twelve `names` its caller passes, January first, and turns off those of the year shown that lie past `min` or `max`; the year select offers the years from `min` to `max`, or ten either side of the year shown without them. Each takes the month the calendar shows, which reads a `month` of `""` as the calendar does: `calendarMonthShown(month, value, today, min, max)` beside a `Calendar`, `calendarMultipleMonthShown` with the same arguments beside a `MultipleCalendar` and `calendarRangeMonthShown` beside a `RangeCalendar`. A select whose month the caller turns down keeps showing the option picked, as the native select upstream's uses does, so picking that option again asks nothing. The selects can't drive an uncontrolled calendar, which keeps its month to itself, so a calendar with selects is one whose caller holds the month.

```contract
use Calendar, calendarLabels from "exact-ui-sdk/calendar"
use matchWeekdays from "exact-ui-sdk/date"

component Booking
  props
    today: string
  state day = ""
  state month = ""
  action chose(next: string, reason: string)
    day = next
  action turned(next: string, reason: string)
    month = next
  view
    Calendar(id="booking", value=day, month=month, today=today, min=today, max="", unavailable=[matchWeekdays([0, 6])], weekStartsOn=0, months=1, pageBy="month", fixedWeeks=false, showOutsideDays=true, disabled=false, readOnly=false, deselectable=false, labels=calendarLabels("Previous month", "Next month", ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]), direction="ltr", headingLevel=2, onValueChange=chose, onMonthChange=turned)
```

Contract has no `Intl`, so the calendar takes what Exact can't give it. `today` is the caller's: `toISODate(time.epochAtZero + performanceNow(), time.utcOffset)` with `exactTime()`, kept in state by a task as the dates recipe shows, or `""` for none. `weekStartsOn` is the first day of the week, 0 for Sunday; pass `firstDayOfWeek(time.formatLocale)` for the viewer's region. `labels` is a `CalendarLabels`: the Previous and Next buttons' names and, Sunday first, each weekday's full name, which names its column header, and the label it shows. `calendarLabels(previous, next, weekdayLabels)` fills the full names from Exact's `formatDay(…, "section")`, `weekdayNames()` in [date.contract](date.contract), which writes them in the app's language with a capital first letter; the shown labels, such as `Sun` or `So`, are the caller's, from its string table. `unavailable` is a list of `DateMatcher`s from [date.contract](date.contract), upstream's matchers as data: `matchDate(date)`, `matchRange(from, to)` inclusive, `matchWeekdays([0, 6])`, `matchBefore(date)` and `matchAfter(date)`. `headingLevel` is the heading's `aria-level`.

A day takes the ID `<id>-day-<date>`, a day of the month before or after `<id>-outside-<date>`, the grids `<id>-grid-<offset>`, the heading `<id>-heading` and the buttons `<id>-previous` and `<id>-next`. Focus a day from outside, as upstream's controller does, by passing its month and calling `focus("<id>-day-<date>")` in the same action, as the calendar app's Show January 5, 2027 button does. The calendar owns no task, so it renders anywhere, under a `for` over data included. At the largest text size a week's days and its weekday headers cap their text, as UIKit's calendar does (`font-size="min(-exact-subheadline, 31px)"` and 20px for the headers), and the cells share the grid's width, so a month fits a phone's width.

The supported input is the Gregorian calendar from year 1 to 9999, apart from the first and last weeks of those years, which `monthGrid` leaves empty ([Work with dates](#work-with-dates)), and a range reaching 9999-12-31, where upstream's range check never returns since its `addDays` stops on that day, one to a few months shown, and a few dozen matchers. `calendar-corpus.mjs` keeps a test of 2,009 cases answered by upstream's calendar model from the pinned revision in Node: 260 month grids of years 1600 to 2400 with every first day of the week, fixed weeks or not, outside days shown or hidden and each grid first or last among those shown; 420 key moves of every key the grid takes and two it ignores, with Shift, right to left, and `min` and `max` near and far; 260 months turned to show a date, by month and by page, one to four months shown; 429 range presses with and without a start, fewest and most days, `allowUnavailable` and up to three matchers of every kind, nine of them in the first and last days of years 1 and 9999; 300 matches; and 340 Tab stops of one to three months in each mode with a value, today, bounds, matchers and a day focused last, answered by upstream's `preferredDate` and roving stop. The calendar app's corpus page answers each case with the calendar's own functions and its checks compare every answer. Each `Calendar` adds about 64 KB to the built app's bundle, a `MultipleCalendar` about 81 KB and a `RangeCalendar` about 95 KB; showing two months costs no more than one, since the months are a `for` over data, and a `CalendarMonthSelect` with a `CalendarYearSelect` about 55 KB a pair, which a calendar without them doesn't pay (`CalendarParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Not implemented in `Calendar`:

- a day named by its long date with its weekday
- a heading of several months in Intl's range form
- short and narrow month names
- a language of its own or of the page around it, apart from the app's
- the first day of the week read from the language, which the caller passes
- the writing direction read from the page, which the caller passes
- a function that names unavailable dates
- month names in the app's language, which the caller passes
- a month or year select named by its aria-label alone, without a visible label
- month and year selects beside an uncontrolled calendar, whose month its caller can't set
- a year select's years in the language's own digits
- a focus change event that can be canceled, and a range start the caller hears
- a controller
- today read from a time zone by name
- aria-multiselectable on the grid, which Exact does not map
- aria-readonly on the grid, which Exact does not map
- aria-selected, aria-current and aria-disabled written false or empty rather than left out
- disabling by a field set
- data attributes
- custom rendering
- server rendering

## Type a date

`DateInput` is a date typed in segments, and `DateTimeInput` a date and time: a `group` named by `label` holding one `input` for each unit, each a `spinbutton` named by its unit with its number, smallest and largest values and its text as `aria-valuetext`, or `Empty` while it holds nothing, when it shows a dash placeholder; the text between segments is hidden from assistive technology. `DateTimeInput`'s `granularity`, `"hour"`, `"minute"` or `"second"`, adds the time down to it, with an AM/PM segment on a 12 hour clock. Typing a digit fills the focused segment and moves on once no other digit could follow, such as 4 for a month or 12 for an hour, and a digit that doesn't fit starts the segment over; a zero waits for the digit after it, and February 29 stays while its leap year is typed. A separator (a space, `/`, `.`, `,`, `:`, `-` or `–`) moves on from a segment with a digit in it, and is skipped after a segment that finished itself, so `12/25/2027` typed over a filled date keeps every segment; a or p picks AM or PM, in the format's names or in English. ArrowUp and ArrowDown step the segment and wrap at its ends without touching the others, Page Up and Page Down take bigger steps (5 years, 3 months, 7 days, 3 hours, 15 minutes or 15 seconds), Home and End go to the segment's smallest and largest values, and an empty year, month or day starts at today's, given by `today`; with `today` `""` or not a date, and in a time segment, an empty segment starts at its first value on ArrowUp and its last on ArrowDown; a day past its month's end becomes the month's last day. ArrowLeft and ArrowRight move between segments, swapped when `direction` is `"rtl"`, and Tab moves through them and out. Backspace removes the last digit typed, then empties the segment, then moves back; Delete empties it. Enter, or focus leaving, keeps a digit still waiting for the next. A paste sets a value the input could hold, cut to its shape: an ISO date, date and time or time, so a `TimeInput` takes the time of `2026-11-02T14:30`, or, in a `DateInput` or a `DateTimeInput`, three numbers in the format's order or with a four-digit year first, which a `DateTimeInput` reads as midnight. A time with AM or PM, or a date in the format's order with a time after it, sets nothing, as upstream's paste does. A press on the box or between segments focuses the segment nearest it across, as upstream's `nearestSegment` measures, once the press ends, unless the input is `readOnly` or `disabled`; a press dragged off the box moves nothing.

The caller holds the value, an ISO date such as `2026-11-02`, a date and time such as `2026-11-02T14:30`, or `""` while any segment is empty: `onChange(value, reason)` reports it once every segment holds something and again with `""` when one is emptied, with the reason `"input-change"`, `"step-key"` or `"paste"`, and never an unchanged value, so typing a year reports 2026 once, not 2, 20 and 202. A value is read in the input's shape, a date and time cut to its smallest unit, so `2026-11-02T14:30` in a date input reads as `2026-11-02`. A caller that keeps its value turns the change down, and the segments go back to what it holds. `UncontrolledDateInput` and `UncontrolledDateTimeInput` take `defaultValue` and hold the value themselves. A value before `min`, after `max` or on an `unavailable` date marks every segment `aria-invalid`; a bound with a date alone takes the whole day. The value is checked as the input shows it, so `14:30:45` in an input to the minute is `14:30`, and a date alone in a `DateTimeInput` is midnight. Every segment writes `aria-invalid` and `aria-required` as `true` or `false`, where upstream leaves out a false one, since Exact writes a bound true-or-false attribute either way. `readOnly` takes focus but changes nothing, and `disabled` disables every segment.

```contract
use DateInput, dateInputEnglishLabels, dateInputFirstSegmentId, localeDateInputFormat from "exact-ui-sdk/date-input"
use Label from "exact-ui-sdk/label"

component StartDate
  props
    today: string
  state start = ""
  derive format = localeDateInputFormat(dateInputEnglishLabels())
  action changed(next: string, reason: string)
    start = next
  view
    column gap=4
      Label(id="start-label", control=dateInputFirstSegmentId("start", format), label="Start date", disabled=false)
      DateInput(id="start", label="Start date", value=start, format=format, today=today, min="", max="", unavailable=[], disabled=false, readOnly=false, required=false, direction="ltr", onChange=changed)
```

Contract has no `Intl.DateTimeFormat`, so `format` is a `DateInputFormat` the caller passes: the segment order (`"mdy"`, `"dmy"` or `"ymd"`), the separators between date segments, between time segments and between the date and the time, the clock (12 or 24 hours), the AM and PM names, whether AM/PM comes before the hour and what stands between it and the time, and the seven segment names, year first, which name the spinbuttons. `localeDateInputFormat(labels)` reads the order, the date separator, the clock, the time separator and the AM and PM names and their place from what Exact's `formatDay(…, "list")` and `formatTime(…, "2-digit")` write in the app's language, as the number functions read a locale's symbols from `formatNumber`: `en` and `en-US` give `mdy`, `/` and a 12 hour clock, `en-GB` `dmy` and 24 hours, `de` `dmy` and `.`, `ja` `ymd`, `ko` `ymd`, `. ` and AM/PM before the hour, and `zh-TW` `ymd` with 上午 and 下午 before it. `dateInputFormatWith(order, separator, hourCycle, labels)` writes one out, and `dateInputEnglishLabels()` gives upstream's English names, `year` to `AM/PM`; the names in another language are the caller's, from its string table. Each segment takes the ID `<id>-<unit>` (`start-month`, `start-dayPeriod`), and `dateInputFirstSegmentId(id, format)` names the first in the format's order, `start-day` in British English, for a `Label`'s `control`; `timeInputFirstSegmentId` does the same for a `TimeInput`.

`date-input-corpus.mjs` keeps a test of 400 generated sequences, each of three to fifteen steps on a date input or a time input of every granularity, a 12 or 24 hour clock, a value or none, a bound or none, weekends unavailable or not, in American English or, in two of five, British English or German, and in one of four with a caller that turns down every second change: focus on a segment, a typed digit, separator, a, p or another letter, each key the segments take, and a paste of an ISO or ordered date, an ISO date and time, an ordered date with a time, a time or a time with PM. Upstream's `dateInput` and `timeInput` primitives from the pinned revision answer each step in Node, bound to stand-in elements from [corpus-stand.mjs](corpus-stand.mjs) with today fixed at October 16, 2026, and the time input app's replay page renders a `DateInput`, a `DateTimeInput` or a `TimeInput` with `dateInputFormatWith`, upstream's layout for that language (`mdy` and `/`, `dmy` and `/`, or `dmy` and `.`), turning down the same changes, and drives it by dispatching each event on the focused segment, comparing what the segments show, the value, the focused segment, the changes reported and whether the value is invalid after every step. The supported input is ISO values and bounds of the shapes above, years 1 to 9999, one character typed at a time or a few digits an input method writes at once, and pasted text of one date or time; a `TimeInput` reads the time after a `T` without checking the date before it, where upstream's refuses a value whose date isn't real. Each `DateInput` adds about 84 KB to the built app's bundle and a `DateTimeInput` about 110 KB (`DateInputParts` in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Not implemented in `DateInput`:

- a language of its own or of the page around it, apart from the app's
- the locale's own separator between a date and a time
- segment names in the app's language, which the caller passes
- AM and PM names of a language whose clock has 24 hours, where English ones stand in
- the writing direction read from the page, which the caller passes
- pasted dates with month names, two-digit years or the locale's own digits
- pasted digits without separators, such as `11022026`, and a pasted date without its year, which upstream completes from today
- an input method's composition, which Exact reports without its end
- an empty segment's aria-valuenow, or a lone 0's, left out, where Exact writes its smallest value
- aria-invalid and aria-required left out while false
- custom rendering of the segments
- today read from the device's clock when the caller gives none
- a partly filled value reported to a form as a bad input
- the browser's own message for a value outside its bounds
- a name, a hidden input and a form's submission, reset and restore
- required marking
- a controller
- data attributes
- server rendering

## Type a time

`TimeInput` is `DateInput` with a time alone, upstream's Time Input: hours and minutes, seconds when `granularity` is `"second"`, the hour alone when it is `"hour"`, and an AM/PM segment on a 12 hour clock, in the order and with the separators its `format` gives, so `localeDateInputFormat` puts AM/PM before the hour in Korean. The value is a time such as `"14:30"` or `"14:30:15"`, or `""`; `min` and `max` are times, and a time outside them is invalid. Typing, keys, paste and the caller's value work as in a date input: `930` on a 24 hour clock is 09:30, `230p` on a 12 hour clock is 14:30, a minute past 59 wraps to 0 without moving the hour, Page Up and Page Down step 3 hours, 15 minutes or 15 seconds, and an empty hour starts at its first value on ArrowUp and its last on ArrowDown. `UncontrolledTimeInput` takes `defaultValue`. Its segments take the IDs `<id>-hour`, `<id>-minute`, `<id>-second` and `<id>-dayPeriod`, and `timeInputFirstSegmentId(id, format)` names the first, `<id>-dayPeriod` where AM/PM comes before the hour.

```contract
use dateInputEnglishLabels, localeDateInputFormat from "exact-ui-sdk/date-input"
use TimeInput from "exact-ui-sdk/time-input"

component MeetingTime
  state time = ""
  action changed(next: string, reason: string)
    time = next
  view
    TimeInput(id="time", label="Meeting time", value=time, granularity="minute", format=localeDateInputFormat(dateInputEnglishLabels()), min="", max="", disabled=false, readOnly=false, required=false, direction="ltr", onChange=changed)
```

TimeInput shares DateInput's segments, so its supported input and corpus are DateInput's. Each `TimeInput` adds about 71 KB to the built app's bundle, with seconds about the same. These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Not implemented in `TimeInput`:

- a language of its own or of the page around it, apart from the app's
- segment names in the app's language, which the caller passes
- AM and PM names of a language whose clock has 24 hours, where English ones stand in
- an input method's composition, which Exact reports without its end
- an empty segment's aria-valuenow, or a lone 0's, left out, where Exact writes its smallest value
- aria-invalid and aria-required left out while false
- custom rendering of the segments
- a name, a hidden input and a form's submission, reset and restore
- required marking
- a controller
- data attributes
- server rendering

## Pick a date in a field

`DatePicker` is upstream's Date Picker: a text field that reads a date typed in the app's date order, and a button beside it that opens a `Calendar` in a dialog. `DateRangePicker` picks a `[start, end]` range with a field for each end and a range calendar. Like upstream's, the field is a plain text input, not `DateInput`'s segments: typing changes nothing until Enter or focus leaving the field commits the text it holds, through the field's `submit` and `blur`, so text a bound turned down commits again once the bound allows it. Text a script writes into the field, as with `setRangeText`, is typed text like any other, for the next commit; a disabled or read-only field puts its own text back. A field emptied by editing loses its invalid mark at once, where upstream's keeps it until the commit. Text that reads as a date that can be picked becomes the value, `onValueChange(date, "input-commit")` asks for it unless it is the date already held, and the field then shows it in the format; text that doesn't, or a date past `min` or `max` or `unavailable`, stays as typed and marks the field `aria-invalid` until a commit fixes it; empty text asks for `""`. A value the caller sets from elsewhere replaces text being typed, as upstream's does. The text is read in `format`'s order (`mdy`, `dmy` or `ymd`): three numbers with ASCII punctuation, spaces or a few other dashes, dots and spaces between them, such as `10/20/2026`, `10-20-26` or `10 20 2026`; two, which take today's year; eight or six digits alone, such as `10202026`; or an ISO date. A year of two digits lands in the hundred years ending 20 years after today's, as upstream's does: `70` is 1970 and `46` 2046 in 2026. The field shows a date with the format's date separator, its month and day in two digits and its year as written, `10/20/2026` in American English, `20/10/2026` in British English and `20.10.2026` in German.

The button is named by `labels.choose` and the date chosen (`Choose date, Oct 20, 2026`, `Choose dates, Oct 20, 2026 to Oct 23, 2026`), says it opens a `dialog` (`aria-haspopup`), whether it is open (`aria-expanded`) and which dialog it controls. A click, a tap, Enter or Space on it, or Alt+ArrowDown in a field, opens the dialog, named by `labels.choose`, on the month of the selected date, kept between `min` and `max`, or with none on the month the picker started on, and moves focus into the calendar on its Tab stop: the selected date, else `today`, else the first date that can be picked, as upstream's does; a touch focuses the dialog itself, so no on-screen keyboard appears. The calendar is the package's `CalendarFrame`, so its keys, months, `min`, `max`, `unavailable` and range picking are `Calendar`'s and `RangeCalendar`'s ([Pick a date from a calendar](#pick-a-date-from-a-calendar)). A press or Enter on a day selects it, `onValueChange(date, "item-press")` unless it is already selected, closes the dialog and returns focus to the button, unless `closeOnSelect` is false. In `DateRangePicker` the first press starts a range and shows its start in the start field, a pointer resting on a day previews it, the second ends it, either way round, and then the dialog closes; `minDays`, `maxDays` and `allowUnavailable` work as `RangeCalendar`'s, and Escape drops a start being picked before it closes anything. A typed start waits in the calendar for its end, and a range typed into the fields is reported once both ends are set; an end before its start, or a range the rules refuse, marks the field typed invalid. Escape closes the dialog and returns focus to the button, and so does a press on empty space; a press on a control outside closes it and leaves focus on that control, the fields included, and Tab out of it closes it, as upstream's non-modal dialog does; a second press on the button closes it. `disabled` disables the fields, the button and the calendar; `readOnly` makes the fields read-only and opens a calendar that picks nothing.

```contract
use DatePicker, DatePickerClear, datePickerHint, datePickerLabels from "exact-ui-sdk/date-picker"
use calendarLabels from "exact-ui-sdk/calendar"
use dateInputEnglishLabels, localeDateInputFormat from "exact-ui-sdk/date-input"

component DueDate
  props
    today: string
  state due = ""
  state format = localeDateInputFormat(dateInputEnglishLabels())
  state labels = datePickerLabels("Choose date", "to", calendarLabels("Previous month", "Next month", ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]))
  action chose(next: string, reason: string)
    due = next
  action turned(month: string, reason: string)
  action opened(open: bool, reason: string)
  action cleared
    due = ""
  view
    row gap=8
      DatePicker(id="due", label="Due date", value=due, today=today, min=today, max="", unavailable=[], format=format, hint=datePickerHint(format), weekStartsOn=0, months=1, pageBy="month", fixedWeeks=false, showOutsideDays=true, disabled=false, readOnly=false, closeOnSelect=true, labels=labels, direction="ltr", headingLevel=2, side="bottom", align="start", sideOffset=4, onValueChange=chose, onMonthChange=turned, onOpenChange=opened)
      DatePickerClear(id="due-clear", picker="due", range=false, label="Clear", disabled=false, onClear=cleared)
```

`format` is a `DateInputFormat`, as `DateInput` takes ([Type a date](#type-a-date)): `localeDateInputFormat` reads the app's order and date separator, and `dateInputFormatWith` writes one out. `hint` is the text under the field that describes it, or `""` for none: `datePickerHint(format)` writes upstream's placeholder, `MM/DD/YYYY`, or `TT.MM.JJJJ` with German segment names, from the first letter of the format's year, month and day names, and `datePickerExample(format, today)` writes December 31 of today's year in the format, `12/31/2026`, for a hint such as `Like 12/31/2026`. `labels` is a `DatePickerLabels` from `datePickerLabels(choose, to, calendar)`: the button's and the dialog's name, the word between a range's dates in the button's name, and the calendar's `CalendarLabels`. `label`, or `startLabel` and `endLabel`, name the fields. The dialog sits on `side` of the button, lined up with its `align` edge, `sideOffset` px away, and flips and moves as `Popover`'s does ([Edit something beside its trigger](#edit-something-beside-its-trigger)); upstream lines it up with the start field, by default below it at its start edge, 4 px away. The other props are `Calendar`'s. Pass `format` and `labels` from state or a constant, as above: bound to expressions where the picker is used, they are worked out again at each read, which costs about 8 KB a use (DeriveReads in the [Exact knowledge](../knowledge/exact.md)). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

The callbacks run in this order. A commit asks `onValueChange(value, "input-commit")`, then, when the month shown must change to show the date, `onMonthChange(month, "input-commit")`, in one action. Opening hears `onOpenChange(true, reason)`, `"trigger-press"` from the button or Alt+ArrowDown and `"imperative"` from an action's `showPopover("<id>-content", source="<id>-trigger")`, then `onMonthChange(month, "imperative")` when the month must change to show the selected date or the first month, in one action. A day pressed asks `onValueChange(value, "item-press")`, and for a day of the month before or after `onMonthChange(month, "item-press")` in the same action; the picker then moves focus to the dialog, and as it arrives closes the dialog, heard as `onOpenChange(false, "item-press")` in an action of its own, when the caller holds the date picked, so upstream hears the closing before that month. A preset asks `onValueChange(value, "preset-press")` unless it is the value held, then `onMonthChange(month, "preset-press")` when its date isn't among the months shown, in one action, and the closing hears `"preset-press"`. Clear calls its `onClear`, and the caller asks for the empty value. Previous, Next and the keys ask `onMonthChange` as `Calendar` does. A closing hears `"escape-key"`, `"outside-press"` for a press outside or for focus a script moves out, `"focus-out"` for Tab out of it, `"trigger-press"` and `"imperative"` for an action's `hidePopover("<id>-content")`. Callbacks of one action run in one evaluation, so a handler that reads state another handler of the same action wrote reads it from before that action (ActionWrites in the [Exact knowledge](../knowledge/exact.md)): keep the value, the month and the open state in separate state.

The caller holds the value, a date or `""`, or `[]` or a `[start, end]` range: a caller that keeps its value turns a change down, and the field goes back to the date it holds; after a picked date or range it turned down the dialog stays open with focus on the day pressed, as upstream's stays open when its `onValueChange` cancels the change (a controlled upstream owner that ignores the change instead closes, with a warning in development). `UncontrolledDatePicker` and `UncontrolledDateRangePicker` take `defaultValue` and hold the value themselves. The picker holds the month itself and follows a value set from elsewhere to its month without reporting it, where upstream's reports it; a month the caller holds, as `Calendar`'s, is not implemented. The browser keeps whether the dialog is open, as for `Popover`, so the caller hears every opening and closing but cannot refuse one. `PresetDatePicker` and `PresetDateRangePicker` are the pickers with a row of `presets` under the calendar, each a `DatePickerPreset` from `datePickerPreset(label, value)` with `[date]`, `[start, end]` or `[]`, give each its own label: a preset is a button that says whether its value is the one selected (`aria-pressed`), is disabled while its value can't be picked, a date past `min` or `max` or `unavailable` or a range the rules refuse, and on a press drops text typed in the fields and a range's waiting start, asks `onValueChange(value, "preset-press")` unless it is the value held, turns the calendar to its date when that date isn't shown, as upstream's does, and closes the dialog with the reason `"preset-press"`. They are made from `DatePicker` and `DateRangePicker` by [date-picker-presets.mjs](date-picker-presets.mjs), which the catalog check runs, since a wrapper whose own action the picker calls copies the wrapper's props into every handler of the picker (`ActionPropCopies` in the [Exact knowledge](../knowledge/exact.md)). `DatePickerClear` is upstream's Clear beside a picker whose `id` it takes as `picker`, with `range` true beside a `DateRangePicker`: a press calls `onClear`, in which the caller empties its value and reports it, writes an empty text into the picker's fields with `setRangeText`, as typing would, and focuses the start field or the field. Text that isn't a date then loses its invalid mark at once, and the next commit, as focus leaves the field, drops a range's waiting start and empties an uncontrolled picker's value, asking `onValueChange("", "input-commit")`, where upstream's Clear does both at once. Pass it the picker's `disabled` or `readOnly` as its `disabled`, as upstream disables Clear with its picker. Anything else the caller puts inside a `DatePicker` or a `DateRangePicker` goes in the dialog after the calendar.

The picker takes the IDs `<id>-input`, or `<id>-start` and `<id>-end`, `<id>-trigger`, `<id>-content`, `<id>-hint`, `<id>-calendar`, which is the calendar's own `id` (its days are `<id>-calendar-day-<date>` and the days of the months around it shown at its edges `<id>-calendar-outside-<date>`), and `<id>-preset-<index>`. As `Popover` does, it tells focus that stays in the dialog by ID: the dialog, IDs starting with `<id>-calendar-` or `<id>-preset-`, and the button, so a control the caller puts in the dialog keeps it open as focus moves there only with an ID starting with `<id>-preset-`. The picker owns no task, so it renders anywhere, under a `for` over data included. At the largest text size the closed fields and the open dialog have no layout finding of their own, though the dialog then covers the page under it and, where neither side has room, its button.

The supported input is ISO values, bounds and `today` of years 1 to 9999, a `today` for a date typed without its year or with two digits, which otherwise reads as no date, where upstream's takes the device's year, and text of ASCII digits in the format's order separated by ASCII characters other than letters or by the dashes, middle dot, bullet, full-width solidus and full stop, ideographic comma and full stop and the spaces `datePickerSeparators()` lists; any other character outside ASCII reads as no date, as upstream reads letters and digits outside ASCII, so a separator outside that list that upstream takes reads as no date here. `date-picker-corpus.mjs` keeps a test of 2,682 cases answered by upstream's date picker from the pinned revision in Node, in American English, British English and German, and Swedish for the year first: 1,085 texts read by upstream's `parseDate`, 900 generated, of every shape above and of numbers out of range, two- and three-digit years, a fourth number, letters, blank text, direction marks and no-break spaces, with today in 1999, 2000, 2026 and 2079, 93 fixed, Arabic-Indic digits, Chinese date words and dashes, dots and spaces outside ASCII among them, and 92 of a date in each of the four locales' orders with a two- or four-digit year, without its year, as digits alone, on February 29 and with an Arabic-Indic digit, with today in 1999, in 2026 and none, 23 of them year first and 20 with no today, where only four-digit years are asked, of which 367 read as no date and 93 as blank; 300 dates written as upstream's field writes them, from years 1 to 9999, and the 3 hints; 569 commits of a typed date in 160 runs of upstream's `datePicker` with and without a value, bounds and up to two matchers, 326 of them refused; and 725 commits of a range's end in 260 runs of its range mode, with fewest and most days, `allowUnavailable` and calendar presses between them, 173 of them with a start waiting and 79 leaving a range whose ends are one day, recording the value, both fields' text, which are invalid, the start waiting and the month after each. The date picker app's corpus page answers each case with the picker's own functions, `datePickerParse`, `datePickerText`, `datePickerHint`, `datePickerCommitted` and `dateRangeCommit`, and its checks compare every answer. Each `DatePicker` adds about 117 KB to the built app's bundle and each `DateRangePicker` about 160 KB, a `DatePickerClear` under 1 KB; `UncontrolledDatePicker` adds about 142 KB, `UncontrolledDateRangePicker` about 192 KB, `PresetDatePicker` about 131 KB and `PresetDateRangePicker` about 189 KB. Exact copies the props of a component whose action an action prop is bound to into every handler of the component that calls it, so the uncontrolled pickers pass their callbacks through where they only forward them (`ActionPropCopies` and `DatePickerParts` in the [Exact knowledge](../knowledge/exact.md)). A plain `DatePicker`'s bundle holds no range commit, preset button, preset closing, Clear receiver or AM and PM editing (`test/date-picker-alone` scans it); the calendar frame it shares with `RangeCalendar` keeps its range marks and checks, about 1.2 KB a use. These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

Upstream has no time in its date picker, so there is no picker for a date and time; `DateTimeInput` types one.

Not implemented in `DatePicker`:

- dates typed with month or weekday names, or in the locale's own or full-width digits
- the format hint's letters in the app's language, which come from the segment names the caller passes
- the locale's own numeric date pattern beyond its order and separator, such as Korean's closing period
- years in a locale's own calendar, such as Thai Buddhist years
- a language of its own or of the page around it, apart from the app's
- a date named by its long date with its weekday
- lining the dialog up with the start input, where it lines up with its trigger
- align offsets and collision padding options
- a controlled open state, open from the start and canceling changes
- the month change that a value set from elsewhere makes, which the calendar follows without reporting it
- a month the caller holds
- presets beside an uncontrolled picker
- opening without moving focus into the dialog, which keeps focus outside it while open, and focus a script moves out keeping it open
- separators outside ASCII other than the dashes, dots and spaces listed
- the words a locale writes between a date's numbers, such as Japanese 年, 月 and 日, which read as no date
- refusing dismissal
- onOpenChangeComplete, which hears an opening or closing once it has finished
- focus return beyond the trigger
- handing focus on to a dialog opened after it, when what had focus can't take it
- Clear reporting through the picker's own onValueChange with the reason clear-press, which the caller's onClear does
- Clear dropping a range's waiting start and an uncontrolled picker's value at once, which the next commit does
- Clear disabled with its picker, which takes the picker's disabled from its caller
- the invalid mark kept on a field emptied by editing until it commits
- a controller
- a name, hidden inputs and a form's submission, reset and restore
- the browser's and a form's message for text that isn't a date
- a Field around it, whose label, description and error join the input's
- disabling by a field set
- aria-invalid written false and aria-describedby written empty rather than left out
- content rendered only while it is open
- sheet presentation
- rendering into a container
- entrance and exit animations
- data attributes
- custom rendering
- server rendering

## Attach files

A file input holds the files a person chooses, drops or pastes, checks them against the caller's rules and hands each change to the caller, as upstream's `FileInput` does; uploading them is the app's. Its parts are separate components, so an upload button carries no drop zone or list: `FileInputTrigger` is a native button that opens the system file picker; `FileInputDropzone` is a `group` named by `label` around the caller's content, which takes files dropped on it and files pasted while focus is inside it; `FileInputPageDropzone` wraps the caller's page and takes files dropped anywhere on it, with an overlay while they are over it; and `FileInputList` is a `list` named by `label`, with an item for each file and a remove button in each. Contract slots do not forward, so the parts share nothing among themselves: the caller keeps the files as a `FileInputFile[]` in its state, passes it as `value` to every part, and keeps each new list they hand back, which is upstream's controlled file input; an uncontrolled one is the caller's `state files: FileInputFile[] = []`, its starting value upstream's `defaultValue`.

```contract
use FileInputChange, FileInputDropzone, FileInputFile, FileInputList, FileInputRejection, FileInputTrigger, fileInputRules from "exact-ui-sdk/file-input"

component Attachments
  state files: FileInputFile[] = []
  state rejected = ""
  action changed(next: FileInputFile[], change: FileInputChange)
    files = next
  action refused(list: FileInputRejection[], reason: string, together: bool)
    rejected = list.map(r => `${r.file.name}: ${r.reasons.join(", ")}`).join("; ")
  view
    column gap=8
      FileInputDropzone(id="attachments-zone", label="Attachments drop zone", dragLabel="Release to add", value=files, rules=fileInputRules("image/*,.pdf", true, some(3), some(5000000), none), disabled=false, onChange=changed, onReject=refused)
        text "Drop files here"
        FileInputTrigger(id="attachments-browse", label="Browse files", value=files, rules=fileInputRules("image/*,.pdf", true, some(3), some(5000000), none), disabled=false, onChange=changed, onReject=refused)
      FileInputList(id="attachments-list", label="Attached files", value=files, trigger="attachments-browse", disabled=false, direction="ltr", onChange=changed)
      text rejected
```

`fileInputRules(accept, multiple, maxFiles, maxSize, minSize)` makes the rules every part takes. `accept` is upstream's: MIME types (`"image/png"`), wildcards (`"image/*"`, `"*"`, `"*/*"`) and extensions (`".pdf"`), comma-separated, trimmed and read in any case; an extension matches the end of the file's name in any case, a type matches the part of the file's type before any `;`, and an empty `accept` takes any file. `multiple` holds several files, new ones joining those held up to `maxFiles` in all; without it a new file replaces the one held, and a batch with nothing accepted keeps it. `maxSize` and `minSize` bound each file's size in bytes, and `none` leaves a bound out. Each file is a `FileInputFile`: the `path` the host gives it, which is its identity, its `name`, its MIME `type` and its `size`, `some(bytes)` or `none`.

Each batch is checked as upstream's `validateFiles` checks it: every file in order gets every reason it fails, `"file-type"` for `accept`, `"file-too-large"` and `"file-too-small"` for the sizes, and the first files that pass those, up to the room the rules leave (`maxFiles` less the files held, or one without `multiple`), are accepted while the rest get `"too-many-files"`; a file already held is not added again. A part then hands the caller, in one action and in upstream's order, `onChange(next, change)` when the list of files changed, with `change` the `FileInputChange` whose `reason` is `"picker"`, `"drop"`, `"paste"` or `"remove-press"` and whose `added`, `removed` and `rejected` say what it did, and then `onReject(rejected, reason, together)` when any file was rejected, even when none was accepted, where `together` says whether `onChange` came first in the same action, since the caller's writes in that action land together (ActionWrites in the [Exact knowledge](../knowledge/exact.md)). A caller that keeps `next` accepts the change; one that keeps its old list refuses it, as upstream's `details.cancel()` does, and the next batch is checked against the list it kept. A disabled part takes nothing: the trigger is a disabled button, the zones take no drops or pastes and show no drag, and the list's remove buttons are disabled. `fileInputReceive(value, files, reason, rules)` gives the `FileInputResult`, the next list with its change and whether it changed, for files the caller has itself, such as a paste into its own field, and `fileInputRemove(value, path, reason)` and `fileInputReplace(value, files, reason)` give the same for a removal and for a list the caller sets, as upstream's controller's `removeFile` and `setValue` do. `fileInputAnnouncement(change)` is upstream's announcement of a change, such as `"2 files accepted. 1 file rejected."` or `"photo.png removed."`, `""` when there is nothing to say; the caller announces it with [`announce`](#announce-a-change) from `onChange` once it keeps the change, and from `onReject` when `together` is false, so a refused change says nothing, as upstream's. `fileInputSize(bytes)` is upstream's `formatFileSize`, `"1.5 kB"` for 1536 bytes, in the app's number format with English units.

What Exact gives for each file: a file chosen in the picker arrives as a copy under `app:/tmp/picked/` with its original name, its type and its size; a file dropped or pasted arrives as a `doc:/<n>/<name>` handle with no type or size, so its `name` is the handle's last part and its `type` is the one its extension names in the web host's own table of common types (an image, a video, audio, PDF, JSON, Markdown, text, CSV, YAML, HTML or XML), empty otherwise, which is this package's inference; its `size` is `none`, so `maxSize` and `minSize` pass it, and the list shows no size for it. A caller that needs the size checks for drops keeps the `change` a drop handed it and learns, in a data module that runs `storage.fs.stat(path)` under `fs.read doc:/`, the sizes of the files `fileInputBatch(change)` lists, those the drop added and then those it held back as `"too-many-files"`, in the drop's order; it hands them to `fileInputResized(value, change, paths, sizes, rules)`, which checks those files again with the sizes, against the files held before the drop, as upstream's `validateFiles` checks a batch whose sizes it knows, and gives the `FileInputResult` from the list the caller holds: a file past `maxSize` or below `minSize` leaves it, rejected with its reasons, and a file the count held back takes its place while there is room, so a drop of a 5,000-byte and then a 10-byte file under a `maxFiles` of one and a `maxSize` of 1,000 ends holding the second, as upstream's does. Its `change` holds what changed from the list the caller holds and the rejections the drop had not reported; a file whose size it is not given keeps passing the size checks. A dropped folder is one handle named after the folder. Reading the bytes is a data module's, under `fs.read app:/tmp/picked` or `fs.read doc:/` (Exact docs/reference.md, "Documents the person chose"). No part keeps a preview URL, as upstream's do not.

`ImageFileInputTrigger` is the same trigger whose picker offers images alone, through the literal `accept="image/*"` Exact admits, for the common image upload; it still checks the caller's rules after the choice. `FileInputTrigger` is a native button with `label` as its text, so Enter and Space press it, and a hidden `input type="file"` with no `accept`, out of the Tab order and the accessibility tree, which its press opens with `showPicker`. Exact takes a file input's `accept` only as a literal bounded to media types (contract/lower/src/controls.rs `file_input`), so the picker offers every file and the trigger rejects what `accept` rules out after the choice; `multiple` is the input's own, so the picker takes one file or several as the rules say. Each choice is a new copy, so the same file chosen twice is two files, as upstream's input emptied after each choice reports it again. `FileInputDropzone` hears `dragenter` and `dragleave`, which Exact sends only for files dragged in from outside the app and which ignore moves between the zone's children, and shows `dragLabel` beside its content while files are over it, with an accent border; a drag carries no files until the drop, so the zone cannot tell whether they will be accepted. It hears `paste` while focus is inside it, and only a paste that carries files is taken and kept from the field, so text still pastes; Exact makes a node with a `paste` handler a Tab stop, so the zone is `tabindex=-1`, leaving the trigger inside it the one Tab stop, and a press on the zone's own background focuses it. A drop on a zone inside a `FileInputPageDropzone` goes to the inner zone alone, as upstream's; since Exact sends the outer one no event for it, the page zone hides its overlay as the pointer next moves, as focus moves inside it or as a press lands, which also clears a zone left showing a drag after a drop on a zone inside it. `FileInputPageDropzone`'s overlay is a `group` named by `label` showing `overlay`, drawn over the page while files are over it and passing presses through. A file dropped outside every zone is the browser's: Exact prevents a drop's default only on a node that takes drops.

`FileInputList` is one Tab stop, the item focused last or else the first; ArrowDown and ArrowRight move to the next item and ArrowUp and ArrowLeft to the one before, ArrowLeft and ArrowRight swapped when `direction` is `"rtl"`, which the list writes as its own CSS direction, Home and End to the ends, without wrapping, and Backspace or Delete removes the focused file, with Alt, Control or Command left to the browser. Each item shows the file's name and, when known, its size, and holds a remove button named `Remove <name>`, in English as upstream's, out of the Tab order. After a removal by key, or by a press while focus was in the list, focus goes to the item now at the removed one's place, which is the next file, or the one before when the last was removed, or the trigger whose ID `trigger` names when none is left, through a hidden element after the last item that passes focus on; after a press it goes once the file has left the list, as upstream's does, which the list learns as a hidden element it shows when the file has gone is first laid out (its `resize`), so a removal the caller refuses leaves the item and focus where they were, on the remove button after a press or Space there. Focus is in the list while it is on one of its items, remove buttons or that hidden element, by their IDs, so a field whose ID only begins with the list's ID is outside it. The items take the IDs `<id>-item-<n>` from 0, the names `<id>-name-<n>`, the sizes `<id>-size-<n>`, the remove buttons `<id>-remove-<n>` and that hidden element `<id>-item-<count>`; the trigger's hidden input is `<id>-input` and the row around both `<id>-root`, the page zone's overlay `<id>-overlay` and a zone's drag label the test ID `<id>-dragging`. Exact expands each part's actions into its caller's, so the parts' own names begin with `fi`, and the file-input-alone app binds actions named `e` and `key` from its root. No part keeps a task, so all of them render under a `for` over data.

The pure steps are exported and the file input corpus compares them with upstream's: `fileInputReceive` against upstream's `addFiles` over 1,500 generated batches, `fileInputRemove` over 200 removals, `fileInputAnnouncement` against `describeChange` over 300 changes, `fileInputSize` against `formatFileSize` in en-US over 400 sizes and `fileInputAccepts` against `acceptsFile` over 600 files, 3,000 distinct cases. The supported input is files with a known size, as upstream's always have, rules whose `maxFiles` is a whole number of at least 0, and the app's `en` number format for sizes. A trigger costs about 11 KB of the built app a use, a drop zone about 32 KB, a page-wide zone about 12 KB and a list about 16 KB, measured in `FileInputParts` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Contract has no form element, server rendering or custom rendering. Native hosts remain unverified.

The list below covers every file input part, `FileInputTrigger`, `ImageFileInputTrigger`, `FileInputDropzone`, `FileInputPageDropzone` and `FileInputList`, under the name of the first.

Not implemented in `FileInputTrigger`:

- size checks on dropped and pasted files, whose size a drop and a paste do not carry, which a caller adds with fileInputResized
- a drop zone with no role of its own, where it is a group named by its label
- filtering the system picker by accept, which Contract takes only as a literal on the picker input
- capture, which opens the camera from the picker
- picking or dropping a folder for the files inside it
- a check of the caller's own (validate)
- a drag's accept and reject state, from the types and count of the files a drag carries
- keeping a file dropped outside every drop zone from opening in the browser
- a paste target the drop zone listens to itself, where its caller hands its own paste event to fileInputReceive
- a page-wide zone that ends its drag state at a drop on a zone inside it, where it ends as the pointer next moves, focus moves inside it or a press lands
- announcing a change by itself, where its caller passes fileInputAnnouncement's text to announce
- a Field around the trigger: its label naming the trigger and opening the picker, its description and its error
- a controller
- a name, hidden inputs and a form's submission
- a form reset
- disabling by a field set
- data attributes
- custom rendering
- server rendering

## Crop an image

An image cropper shows one image and the part of it a person keeps, as upstream's `ImageCropper` does; making the cropped file is the app's. `ImageCropper` is upstream's box mode: the whole image with a selection over it that a pointer drags and the arrow keys move, and handles on its edges and corners that resize it. `FrameImageCropper` is upstream's frame mode, for an avatar: the selection stays as large as it fits and a drag pans the image under it, the wheel zooming it. Their optional parts are components of their own, so a cropper carries only what it shows: `ImageCropperZoom` is a range input for the zoom, `ImageCropperRotate` and `ImageCropperFlip` are buttons that turn the image a quarter clockwise and mirror it, `ImageCropperGrid`, placed in a cropper's slot, draws lines across the selection in thirds while a drag lasts, and `ImageCropperPreview` shows the crop as a picture of its own. Contract slots do not forward, so the parts share nothing among themselves: the caller keeps the cropper as an `ImageCropperValue` record, made by `imageCropperValue`, passes it to every part and keeps each new record they hand back, which is upstream's controlled crop; an uncontrolled one is the caller's `state`, its starting crop upstream's `defaultCrop`.

```contract
use ImageCropper, ImageCropperFlip, ImageCropperGrid, ImageCropperRotate, ImageCropperValue, ImageCropperZoom, imageCropperSetAspectRatio, imageCropperValue from "exact-ui-sdk/image-cropper"

component PhotoEditor
  state cropper = imageCropperValue("assets/photo.jpg", 0, 64, 64, 10, "rectangle", false)
  state saved = ""
  action changed(next: ImageCropperValue, reason: string)
    cropper = next
  action committed(now: ImageCropperValue, reason: string)
    saved = `${now.crop.width} by ${now.crop.height} at ${now.crop.x}, ${now.crop.y}`
  action square
    cropper = imageCropperSetAspectRatio(cropper, 1)
  view
    column gap=8
      button "Square" press=square
      ImageCropper(id="photo", label="Photo", cropLabel="", alt="The photo to crop", value=cropper, width="24rem", height="", handles=["nw", "n", "ne", "e", "se", "s", "sw", "w"], handleLabels=[], onChange=changed, onCommit=committed, onLoad=changed)
        ImageCropperGrid(id="photo", shape="rectangle")
      row gap=8 flex-wrap="wrap"
        ImageCropperZoom(id="photo-zoom", value=cropper, label="", onChange=changed, onCommit=committed)
        ImageCropperRotate(id="photo-rotate", value=cropper, label="Rotate", onChange=changed, onCommit=committed)
        ImageCropperFlip(id="photo-flip", value=cropper, direction="horizontal", label="Flip", onChange=changed, onCommit=committed)
      text saved
```

`imageCropperValue(src, aspectRatio, minWidth, minHeight, maxZoom, shape, disabled)` makes the record for an image's URL, with upstream's options: `aspectRatio` is the crop's width over its height, `0` for a free crop; `minWidth` and `minHeight`, at least 1, bound the crop in image pixels; `maxZoom`, at least 1, bounds how far it magnifies, where 1 is the largest crop the image allows at its ratio; `shape` is `"rectangle"` or `"circle"`, which only rounds the selection, as upstream's, so the crop is still its box; and `disabled` stops every change. The crop is an `ImageCrop`, upstream's: `x`, `y`, `width` and `height` in the image's own pixels, from the top left of the image as it shows once turned and flipped, its `rotation`, 0, 90, 180 or 270 degrees clockwise, and `flipX` and `flipY`, which mirror the turned image; `imageCrop(x, y, width, height)` makes one with no turn or flip. `imageCropperWithCrop(value, crop)` gives the record a crop for its image, kept when the image loads, as upstream's `defaultCrop` or a controlled `crop`; without one the cropper starts its own. The caller's own changes, upstream's controller, are functions of the record it keeps: `imageCropperSetSrc(value, src)` shows another image, which starts its own crop once it loads; `imageCropperSetAspectRatio(value, ratio)` fits the crop to a new ratio about its middle, as large as it was; `imageCropperSetCrop(value, crop)`, `imageCropperRotated(value, direction)` (1 clockwise, -1 back), `imageCropperFlipped(value, direction)` (`"horizontal"` or `"vertical"`) and `imageCropperZoomed(value, zoom)` set the crop as upstream's `setCrop`, `rotate`, `flip` and `setZoom` do, changing nothing while the cropper is disabled or its image has not loaded; and `imageCropperZoomOf(value)` is upstream's `getZoom`. Each part hears no change of its props, so these changes report nothing, where upstream's controller reports them through `onCropChange`. The record also says what the cropper learned: `status`, `"loading"`, `"loaded"` or `"error"`, and the image's `naturalWidth` and `naturalHeight`.

Each part hands the caller `onChange(next, reason)` and `onCommit(value, reason)`, upstream's `onCropChange` and `onCropCommit`, with upstream's reasons, in this order. Once the image loads and its size is known, a cropper with no crop for that image hands `onChange` its starting crop, `"image-load"`, four fifths of the largest crop at the ratio in a box and the largest in a frame, never below the minimums, and then `onCommit`; a cropper given a crop hands `onLoad(next, "image-load")` instead, which carries the status and size with the crop unchanged, and one whose image fails hands `onLoad(next, "image-error")`, so a caller binds `onLoad` to the action it binds `onChange` to. A drag hands `onChange` at each move, `"drag"`, once the pointer has moved 3 px from where it pressed in a box and at once in a frame, and `onCommit` as the pointer lifts; Escape during a drag, wherever focus is, puts the crop back with one more `onChange` and commits nothing, and the rest of the drag moves nothing; a cropper its caller disables during a drag ends the drag where it is, with `onCommit`. A key, `"step-key"`, `"zoom-key"` or `"rotate-key"`, a press on Rotate, `"rotate-press"`, or on Flip, `"flip-press"`, hands `onChange` and then, once the caller's record has rendered, `onCommit`, so each press commits. The zoom input hands `onChange` at each input, `"zoom-input"`, and `onCommit` at its `change`, as a drag on it ends or a key moves it; after each input it shows the zoom the caller's record has once that record has rendered, as upstream's writes the input back, so after a refused input, or one past the zoom the minimums allow, the thumb goes back to the crop's zoom. A frame's wheel hands `onChange` at each wheel that changes the crop, `"wheel"`, and `FrameImageCropperClock` hands `onCommit` 300 ms after the last of them. An arrow or another key during a drag commits as the key, and the drag that goes on commits nothing more as the pointer lifts, as upstream's does. A part asks for nothing that would leave the crop as it is. Each change it asks for carries `request`, `<id>#<asks>.<n>#<crop>` for the part's own ID, the record's count of the changes it kept (`asks`), the part's own count and the crop asked for, which the record also carries as `requestCrop`, so a part removed and shown again asks with requests of its own; a part commits only a change whose request the caller's record still holds when the commit comes, and only when the crop it asked for differs from where the interaction began, and it commits that crop, as upstream commits the crop it accepted, even when the caller has set a crop of its own since: a caller that keeps `next` accepts the change, and one that keeps its old record refuses it, as upstream's `details.cancel()` does, so a refused change is not committed, nor committed later by a write of the caller's own, and the next change goes ahead. A change the caller keeps only later, after a reply from a server, counts as refused, where upstream's commit reports the crop a controlled change asked for before its owner passed it back.

`ImageCropper` is a `group` named by `label`, `aria-busy` while its image loads. Its viewport is `width` wide and `height` tall, or, with `height` `""`, as tall as the image's own ratio as it shows, as upstream's example styles `--image-cropper-aspect-ratio`. The selection is a `slider` named by `cropLabel`, `"Crop"` when it is `""`: one Tab stop, hidden until the image loads, whose value is the crop's `x` from 0 to the room left beside it and whose text is upstream's `"240 by 240 pixels, at 80, 30"`. Its keys are upstream's: the arrows move the crop by one screen pixel, as many image pixels as that takes, and ten with Shift, inside the image; `+` and `=` zoom in by a quarter and `-` and `_` out by a fifth about the crop's middle, within 1 and `maxZoom`; and `r` and `R` turn the image a quarter clockwise, Shift with R back; keys with Alt, Control or Command are left to the browser. `handles` lists the handles the cropper draws, upstream's compass points `n`, `e`, `s`, `w`, `ne`, `nw`, `se` and `sw`, in that order in the Tab order after the selection, each a `slider` beside the selection, since a slider's content is hidden from assistive technology, named in English as upstream's (`"Top left corner"`, `"Right edge"`) unless `handleLabels` gives a name at its place, whose value is the crop's width, or its height for `n` and `s`, from the smallest the crop gets to the image's size, with the text `"240 by 240 pixels"`, and an `n`, `e`, `s` or `w` handle is `aria-orientation` vertical or horizontal. A drag of a handle moves its edges and keeps the opposite ones, within the image and the minimums; Shift on a corner keeps the ratio the crop had, and at an `aspectRatio` an edge grows the other side about the crop's middle; a handle's arrows move its edges, an edge handle only along its own axis, with the selection's other keys. The image is turned and mirrored by the CSS `rotate` property: a quarter turn as `rotate`, and a mirror as a half turn about an axis in the image's plane, since Contract's `scale` takes one factor for both axes, which a check reads back as the colours each corner of the image shows. A disabled cropper keeps its selection and handles out of the Tab order and changes nothing, and its zoom input, Rotate and Flip are disabled. The slot's content, such as `ImageCropperGrid`, lies over the selection under the handles; while a drag lasts the box holding it sets `--image-cropper-dragging` to `1px`, else `0px`, which `ImageCropperGrid` draws its lines with and the caller's own content can read.

`FrameImageCropper` takes the same props without the handles, and `padding`, which keeps the selection off the viewport's edges, with a viewport as tall as it is wide when `height` is `""`. A press anywhere on its viewport pans the image under the selection, which stays still, and the wheel zooms it about the image point under the pointer, as upstream's, its delta in lines or pages read as 16 px a line or the viewport's height a page and held within 50 px a wheel; a trackpad's pinch reaches the page as a Control-held wheel, so it zooms the same way, and the page does not zoom. Each wheel's change carries in the record when its pause ends, `wheelDue`, and the change it belongs to, `wheelRequest` and `wheelFrom`, and `FrameImageCropperClock(croppers, onCommit)`, rendered once outside any `for`, as `CarouselRotation` is, keeps one clock for every frame cropper in `croppers` and hands `onCommit(index, value, "wheel")` for the cropper at `index` in the first display frame 300 ms after its last wheel that changed the crop, when the caller still holds that change, with the crop that change asked for, and once for each change, so a list item removed or added beside it repeats nothing; a wheel after the pause has ended starts a gesture of its own; a caller with one cropper passes `[avatar]`, and a frame cropper without the clock commits its wheels never. `ImageCropperZoom` is a native `input type="range"` named by `label`, `"Zoom"` when it is `""`, from 1 to `maxZoom` with any step, its text the zoom in percent, as upstream's. `ImageCropperRotate` and `ImageCropperFlip` are native buttons with `label` as their text. `ImageCropperPreview(id, value, alt, width)` is an `img` named by `alt`, `width` px wide and as tall as the crop's ratio makes it, round for a circle, showing the crop of the image the record holds: upstream's examples show the file `cropImage` made, which this stands in for on the screen. The file itself is an app's data module's to make, from the crop the caller kept, with `cropImageEdit`, as [Save a cropped image](#save-a-cropped-image) says.

An `image`'s `load` carries no size, so each cropper also holds a hidden copy of its image at its natural size, which it reads with `resize=` and with `frame` as it loads: the natural size in CSS pixels, which is a raster image's own pixels and an SVG's `width` and `height`. Inside a scaled ancestor `frame` gives the copy's size on the screen, so the cropper divides it by its viewport's scale, its `frame` over its measured size, and reads an image that loads before the viewport is measured only from the copy's `resize`. A part learns that its change was kept from a 1 px transparent image it shows with each change it holds, whose `load` comes once the caller's record has rendered, which is when it commits. A drag in a box marks a box around the viewport `disabled`, so the click its release ends with presses nothing, and lifts it with another such image once the drag is over. A drag follows the pointer off the cropper, as Exact's pointer hold carries it, and keeps the crop inside the image; that hold ends as a lift when a mouse leaves the window, and a cancel the browser sends arrives as a lift too, so the drag commits where it got to (SliderParts in the [Exact knowledge](../knowledge/exact.md)); Exact hands a component only the first pointer of several, so a second finger does nothing. The parts take the IDs `<id>`, `<id>-viewport`, `<id>-measure`, `<id>-selection` and `<id>-handle-<position>`, and the test IDs `<id>-image`, `<id>-parts` and `<id>-escape`; `ImageCropperZoom`, `ImageCropperRotate`, `ImageCropperFlip` and `ImageCropperPreview` take the `id` they are given, the preview's picture the test ID `<id>-picture`, and `ImageCropperGrid` the test ID `<id>-grid`. Exact expands each part's actions into its caller's, so the parts' own names begin with `ic`, and the image cropper app binds actions named `text`, `key`, `value`, `next`, `item`, `index`, `e`, `id`, `query`, `sizes`, `top` and `left` from its root, and the image-cropper-names app 85 actions more, from `e`, `next` and `value` to `frame`, `step`, `press` and `performanceNow`, to every part and the clock. Every part is free of tasks and renders under a `for` over data, two `FrameImageCropper`s among them in the image cropper app; only `FrameImageCropperClock` keeps a task, which is why it stands outside the `for` (`Notifications` in the [Exact knowledge](../knowledge/exact.md)).

The geometry and the steps are exported, and the image cropper corpus compares them with upstream's: `imageCropperInitial`, `imageCropperResize`, `imageCropperZoom`, `imageCropperRotate`, `imageCropperFlip`, `imageCropperFit`, `imageCropperLayout`, `imageCropperZoomAt` and `imageCropperSmallest` against upstream's geometry, the zoom input's step and the caller's functions against upstream's primitive, and the keys, the wheels and the sliders' values the croppers themselves show, each case's cropper rendered and sent its key or wheel, against upstream's primitive, with `cropImageEdit` against upstream's `cropImage`, 7,800 distinct cases. The supported input is an image that loads with a natural size of at least 1 by 1 px, a crop inside the image as it shows once turned, an `aspectRatio` above 0 or none, minimums of at least 1 and a `maxZoom` of at least 1, and one pointer at a time. A plain `ImageCropper` with its handles costs about 55 KB of the built app a further use, whatever handles it draws, `FrameImageCropper` about 55 KB, `FrameImageCropperClock` 5 KB, `ImageCropperZoom` about 6 KB, `ImageCropperRotate` 6 KB, `ImageCropperFlip` 4 KB, `ImageCropperPreview` 5 KB and `ImageCropperGrid` under 1 KB, measured in `ImageCropperParts` in the [Exact knowledge](../knowledge/exact.md). These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). Contract has no form element, server rendering or custom rendering. Native hosts remain unverified.

The list below covers every image cropper part, under the name of the first.

Not implemented in `ImageCropper`:

- producing the cropped image as a file, which takes the app's data module
- clipping a circle crop's corners in that file
- a controller
- the change a new aspect ratio reports, where the caller fits the crop with imageCropperSetAspectRatio in its own action
- a commit of a change the caller has not passed back by the next render, which is taken as refused
- a disabled selection that cannot take focus at all, where it keeps a tabindex of -1 and leaves only the Tab order
- the crop put back when the browser takes the pointer from a drag, where the drag commits where it got to
- a pinch of two fingers on a touch screen, where Exact hands a component only the first pointer
- the event that caused a change
- the roles described as crop area and resize handle (aria-roledescription), which Contract refuses
- aria-busy left out once the image has loaded, where it is written as false
- data attributes
- custom rendering
- server rendering

Not implemented in `FrameImageCropper`, beyond those of `ImageCropper`:

- a wheel that changes nothing restarting the pause, where the pause runs from the last wheel that changed the crop
- the wheel's commit without FrameImageCropperClock, which keeps the clock a task needs

## Save a cropped image

Upstream's `@ui-sdk/core/image` exports `cropImage` and the types `CropImageOptions`, `ImageCrop`, `ImageRotation` and `ImageSource`; `image.contract` ports `ImageCrop`, with a rotation in degrees for `ImageRotation`, and adds `imageCrop(x, y, width, height)` of its own to make one. `cropImage` makes a file from a canvas, which only an app's data module has in Exact, so `cropImageEdit(crop, width, height)` gives the `CropImageEdit` that Exact's `storage.fs.transformImage(from, to, options)` takes there (Exact docs/reference.md, "Save an edit of a photo"): `rotate`, the crop's turn, a half turn more when it mirrors both ways; `flip`, `"horizontal"` or `"vertical"` for one mirror and `""` for none; `crop`, the region `{x, y, width, height}` in the turned frame; and `resizeWidth` and `resizeHeight`, the size upstream's `cropImage` gives the output: the crop's own size, rounded, with `width` and `height` both 0, or `width` or `height` with the other following the crop's ratio, as upstream's `width` and `height` options do, at least 1 px; `ok` is false for a crop with no width or height, which upstream refuses with a `RangeError` and `transformImage` with a `TypeError`. `transformImage` refuses a `flip` of `""`, so the data module leaves `flip` out when it is empty; [test/image-cropper-save/app.ts](test/image-cropper-save/app.ts) holds this module, which the image-cropper-save app builds and type-checks:

```ts
import type { Storage } from "./app.contract.d.ts";

export const grants = 'fs.read app:/tmp\nfs.write app:/tmp';

export async function saveCrop(storage: Storage, from: string, to: string, edit: { ok: boolean; rotate: number; flip: "" | "horizontal" | "vertical"; crop: { x: number; y: number; width: number; height: number }; resizeWidth: number; resizeHeight: number }) {
  if (!edit.ok) return null;
  const { rotate, crop, resizeWidth, resizeHeight } = edit;
  return storage.fs.transformImage(from, to, { rotate, crop, resizeWidth, resizeHeight, ...(edit.flip ? { flip: edit.flip } : {}), type: 'image/png' });
}
```

The image cropper corpus checks, for 600 crops of whole pixels inside images of 2 to 1,200 px at each quarter turn with each mirror and at their own size, a width, a height or both, that `transformImage`'s own geometry from the pinned Exact checkout (`geometry` and `resized` in host/web/storage-image.js), given the options `cropImageEdit` makes, maps every source pixel where upstream's `cropImage` draws it, the same transform within one part in 10⁹, onto an output of the same size, and that the crops with no area are refused by both, and the image cropper app's corpus page compares `cropImageEdit` with those options. The source must be an `app:/` file, such as a picked photo's copy, and the web writes the file through a canvas; this package ships no data module and has run `transformImage` itself only in probes, where the files it wrote from 80 of those crops on a 400 by 300 picture matched upstream's `cropImage` within 1 a channel in every pixel in Chromium, and at the crop's own size in WebKit 2388, which resamples an output scaled from the crop its own way, by the picture: 193 of 1.2 million pixels differed on a textured picture and up to 47 on a smooth ramp. `transformImage` rounds a crop's fractional edges to whole pixels before it draws, where upstream draws between pixels, so a crop at 20.5, 30.5, 40.25 by 21.75 px differed in every pixel; the cropper's own changes and `imageCropperSetCrop` give whole pixels, and a caller rounds a crop of its own with `imageCropperRound` first (`ImageCropperParts` in the [Exact knowledge](../knowledge/exact.md)).

Not implemented in `@ui-sdk/core/image`:

- making the file in the component, which takes an app's data module
- clipping a circle crop to the ellipse inside the output
- an output side above 16,384 px, which transformImage refuses
- a source other than an app:/ file, such as an image element, a canvas, a blob or a URL
- a crop that reaches past the image, which transformImage clips to the image where upstream leaves the rest clear
- the same pixels as upstream's in WebKit for an output scaled from the crop, which it resamples its own way by the picture
- a crop with fractional edges, which transformImage rounds to whole pixels before it draws, where upstream draws between them
- the RangeError a crop with no area throws, where cropImageEdit's ok is false and the data module returns null

## Choose a colour

A colour picker edits one colour, written as CSS text, through any of its parts, as upstream's `ColorPicker` does: `ColorArea` edits two channels on a surface, saturation across and brightness up by default, with a thumb that is a `slider`; `ColorSlider` edits one `channel` along a track, such as `"hue"` or `"alpha"`; `ColorInput` reads any CSS colour typed into it; `ColorChannelInput` edits one channel as a number; `ColorSwatch` shows the colour; `ColorSwatches` is a `listbox` of preset colours; `ColorPicker` is a `group` named by `label` around the caller's parts; and `NamedColorSwatch` is a `ColorSwatch` named by its colour. An OKLCH picker uses the parts of the same names with an `Oklch` prefix, `OklchColorPicker`, `OklchColorArea`, `OklchColorSlider`, `OklchColorInput`, `OklchColorChannelInput`, `OklchColorSwatch` and `OklchColorSwatches`, described below. Each part is its own component, so a picker carries only the parts it uses. Contract slots do not forward, so the parts share nothing among themselves: the caller keeps the picker as a `ColorPickerValue` record, made by `colorPickerValue`, passes it to every part, and keeps each new record they hand back. The record holds the colour the parts edit in the picker's space beside the text it is written as, so a hue survives a trip through gray and back, as upstream's does.

```contract
use ColorArea, ColorInput, ColorPicker, ColorPickerValue, ColorSlider, ColorSwatchItem, ColorSwatches, colorPickerValue from "exact-ui-sdk/color-picker"

component BrandColor
  state picker = colorPickerValue("#0ea5e9", "hsv", "", false, false, "ltr")
  state saved = ""
  action changed(next: ColorPickerValue, reason: string)
    picker = next
  action moved(next: ColorPickerValue)
    picker = next
  action committed(next: ColorPickerValue, reason: string)
    saved = next.value
  view
    ColorPicker(id="brand-picker", picker=picker, label="Brand color")
      ColorArea(id="brand-area", picker=picker, x="", y="", label="", onChange=changed, onColorChange=moved, onCommit=committed)
      ColorSlider(id="brand-hue", picker=picker, channel="hue", orientation="horizontal", label="", onChange=changed, onColorChange=moved, onCommit=committed)
      ColorSlider(id="brand-alpha", picker=picker, channel="alpha", orientation="horizontal", label="", onChange=changed, onColorChange=moved, onCommit=committed)
      ColorInput(id="brand-input", picker=picker, label="Hex", onChange=changed, onColorChange=moved, onCommit=committed)
      ColorSwatches(id="brand-presets", picker=picker, label="Presets", items=[ColorSwatchItem(value="#ef4444", label="Red"), ColorSwatchItem(value="#22c55e", label="Green")], onChange=changed, onColorChange=moved, onCommit=committed)
```

`colorPickerValue(text, space, format, disabled, readOnly, direction)` makes the record. `space` is `"hsv"`, the default, whose channels are hue, saturation and brightness, `"hsl"`, with hue, saturation and lightness, or `"srgb"`, with red, green and blue, and every space has alpha; any other value reads as `"hsv"`, as upstream reads a typo. `format` is how the value is written: `"hex"`, `"srgb"` for `rgb()`, `"hsl"` or `"hwb"`, and `""` or any other value gives upstream's default, hex for HSV and the space's own syntax otherwise. `text` is the starting value, kept as written until the first change, as upstream keeps a `defaultValue`; a picker whose text is no colour starts black, and `""` starts black written in the format. `disabled` takes every part out of the Tab order and changes nothing; `readOnly` keeps the thumbs and swatches focusable and changes nothing; `direction` is `"rtl"` in right-to-left text, which the caller passes, as for `Slider`: the area, the sliders and the swatch list write it as their own CSS direction, so they lie, draw their gradients and read their keys and presses in that direction whatever the page around them says. The caller sets the value itself with `colorPickerSetValue(picker, text)`, which keeps the parts' colour, and so its hue, when the text is what they wrote, reads any other colour anew in the picker's space, and keeps text that is no colour with the colour held, as upstream's controlled value and controller do; `colorPickerSetFormat(picker, format)` writes the value in another format, and `colorPickerSetSpace(picker, space)` moves the colour into another space; `ColorPickerValue(picker, disabled=true)` and the other fields copy the record.

An OKLCH picker, upstream's `space: "oklch"`, keeps its picker as an `OklchColorPickerValue` record, made by `oklchColorPickerValue(text, format, gamut, disabled, readOnly, direction)`, and passes it to the `Oklch` parts, which hand back new records with the same `onChange`, `onColorChange` and `onCommit` as the other parts, the same keys, presses, drags, held commits and `direction`. Its channels are upstream's: lightness from 0 to 100 % in steps of 0.1, chroma from 0 to 0.4 in steps of 0.001, hue in degrees and alpha. `OklchColorArea` draws chroma across and lightness up by default and its thumb is a `slider` named `"Chroma and lightness"`, with `aria-valuetext` such as `"Chroma 0.19, Lightness 62%"`; it draws no background, since upstream paints that area on a canvas. `OklchColorSlider` draws its channel with upstream's gradient in `oklch()`. `OklchColorInput` reads any CSS colour, `lab()`, `lch()`, `oklab()`, `oklch()` and `color()` in srgb, srgb-linear, display-p3 and xyz included. `OklchColorChannelInput` shows lightness to a tenth and chroma to a thousandth. `OklchColorSwatch` and `OklchColorSwatches` name a colour as upstream's `describeColor` does, and select a swatch as `ColorSwatches` does. `OklchColorSwatches` works out every swatch's name and whether it is selected in one evaluation and maps into the gamut only a swatch outside it whose lightness lies within 0.03 of the picker's colour and whose line from gray to its chroma at its hue passes within 0.03 of it, as a mapped colour within 0.002 of the picker's must, at an estimated 2,500 list steps each, and maps the swatch pressed in its press. Its supported size, measured in Chromium: the 286 colours of the Tailwind v4 palette, each of them chosen in sRGB and in P3, which `test/color-picker` checks, and about 500 swatches written as `oklch()` while the picker's colour lies far from them, 550 stopping the page (EvaluationBudget in the [Exact knowledge](../knowledge/exact.md)); each swatch outside the gamut near the picker's colour takes the room of about 25 others, and 400 swatches, the palette with its first 114 repeated, stopped the page with the picker at a gray of their lightness. `format` is `""` or `"oklch"` for `oklch()`, the default, or `"oklab"`, `"hex"`, `"srgb"`, `"hsl"`, `"hwb"` or `"display-p3"`. `gamut` is `""` or `"srgb"`, the default, `"p3"`, or `"none"` for upstream's `gamut: false`: the value is the colour fitted into the gamut by upstream's `toGamut`, CSS Color 4's binary search for the chroma that keeps lightness and hue, while the parts may hold a colour outside it during a drag; the record's `out` is true then, where upstream writes `data-out-of-gamut`, and the drag fits the colour as the pointer lifts, as a key, a swatch, typed text and a channel number fit it at once. `shown` holds the fitted colour and `oklchColorPickerCss(picker)` writes it as `oklch()`. `oklchColorPickerSetValue` and `oklchColorPickerSetFormat` work as the HSV ones do.

```contract
use OklchColorArea, OklchColorInput, OklchColorPicker, OklchColorPickerValue, OklchColorSlider, OklchColorSwatch, oklchColorPickerValue from "exact-ui-sdk/color-picker"

component Accent
  state picker = oklchColorPickerValue("oklch(0.62 0.19 259)", "", "", false, false, "ltr")
  action changed(next: OklchColorPickerValue, reason: string)
    picker = next
  action moved(next: OklchColorPickerValue)
    picker = next
  view
    OklchColorPicker(id="accent", picker=picker, label="Accent")
      OklchColorArea(id="accent-area", picker=picker, x="", y="", label="", onChange=changed, onColorChange=moved, onCommit=changed)
      OklchColorSlider(id="accent-hue", picker=picker, channel="hue", orientation="horizontal", label="", onChange=changed, onColorChange=moved, onCommit=changed)
      OklchColorSlider(id="accent-alpha", picker=picker, channel="alpha", orientation="horizontal", label="", onChange=changed, onColorChange=moved, onCommit=changed)
      OklchColorSwatch(id="accent-swatch", picker=picker, label="")
      OklchColorInput(id="accent-input", picker=picker, label="OKLCH", onChange=changed, onColorChange=moved, onCommit=changed)
```

Each part hands the caller a new record, in upstream's order: `onChange(next, reason)` whenever the value text changes, upstream's `onValueChange`, with the reason `"track-press"`, `"drag"`, `"step-key"`, `"input-commit"` or `"item-press"`; `onColorChange(next)` when the colour the parts show moved but writes the same text, which upstream keeps without a callback, as when a step near black writes the same hex; and `onCommit(next, reason)` once an interaction that changed the value ends, upstream's `onValueCommit`: the pointer lifting after a press or a drag, which commits the value the caller kept, with the reason `"drag"` once the caller kept a change a move asked for, or a move changed the colour alone, and `"track-press"` otherwise, as upstream commits with the reason of the last change it accepted; and, for a key, a swatch, typed text or a channel number, with the part's next event: the key coming up, the next key or press, focus leaving the part or the pointer moving over it. That commit asks whether the caller kept the record the change handed it: the part writes into that record a `request` of its own, `<id>:<n>` with `n` counting its changes, and commits when, at its next event, the picker's `request` and `value` are the ones it asked for. So a change the caller refused commits nothing, as upstream's `details.cancel()` cancels its commit, even when the caller sets the same colour itself before that event, with `colorPickerSetValue` or `oklchColorPickerSetValue` or a record of its own, which keep the picker's old `request`; a caller accepts a change by keeping the record or a copy of it. What a part cannot see, since it hears no change of its props: a change the caller kept and then replaced, before the part's next event, by another part's change or one of its own, commits nothing, where upstream committed it as it was kept. Focus leaving a text or channel input after typing commits at once, since the field hears nothing after it. A caller that keeps the record accepts the change; one that keeps its old record refuses it, as upstream's `details.cancel()` does: the parts stay where they were, a drag works each move out from where the pointer is, so a refused move never blocks the next, and a drag the caller refused throughout commits nothing. A picker turned read-only or disabled during a drag ends the drag as the lock lands and commits what it had changed, as upstream cancels the gesture then; the part learns it as a hidden element it shows while it drags a locked picker is first laid out (its `resize`), so a picker unlocked while the pointer is still down changes nothing more. Escape during a drag does nothing, as upstream's color picker does.

`ColorArea`'s `x` and `y` name its channels, `""` for the space's defaults: saturation and brightness in HSV, saturation and lightness in HSL, red and green in sRGB; a channel the space lacks reads as the space's slider channel, as upstream's does. A press with the main button moves the thumb under the pointer, moves focus to the thumb and starts a drag, which Exact's pointer hold carries over the page until the pointer lifts; the area reads its box with `frame()` as the press lands, in the viewport, so it follows the pointer under a scaled or moved ancestor, and ignores a press while the page's geometry code is still loading, when that box is unavailable or provisional (SliderParts). A drag that moves 3 px marks a box around the surface disabled until the next press, as upstream swallows the click a drag ends with, so a pressable card around it hears no click from the drag. On the thumb, ArrowLeft and ArrowRight move x by its step, swapped right to left, ArrowUp and ArrowDown move y, Shift ten steps, PageUp and PageDown a tenth of y's range, and Home and End x's ends; Alt, Control and Command are left to the browser, as is every key while the picker is disabled or read-only. The thumb is a `slider` named by `label`, else `"<x> and <y>"` in English such as `"Saturation and brightness"`, with `aria-valuenow` and its bounds for x and `aria-valuetext` naming both, such as `"Saturation 76%, Brightness 96%"`; the surface draws saturation by brightness or lightness with upstream's two gradients, also written as `--color-area-background`, and other channel pairs draw nothing, since upstream draws those on its area canvas. `ColorSlider` works the same along one channel, with `orientation` `"vertical"` growing upward; its keys are upstream's slider keys, ArrowUp and ArrowRight up a step, ArrowDown and ArrowLeft down, the horizontal arrows swapped right to left, Shift ten steps, PageUp and PageDown a tenth of the range, Home and End the ends; its track draws the channel with upstream's gradient, 13 stops for hue, 5 for other channels and 2 for alpha, which keeps the colour's transparency, also written as `--color-slider-background`, and its thumb is a `slider` named by `label`, else the channel's English name, with `aria-valuetext` such as `"217 degrees"` or `"76%"`. The thumbs carry `--color-slider-thumb-position`, `--area-x` and `--area-y` as upstream's do. Contract writes `aria-disabled` false on an enabled thumb, swatch list and swatch, where upstream leaves it out.

`ColorInput` is a text field named by `label` showing the value, or what is typed until it commits: Return or focus leaving reads the text as a colour, which joins the picker's space, and text that is no colour goes back to the value, as does Escape. `ColorChannelInput` is a number field named by `label`, else the channel's English name, from 0 to the channel's maximum in the units people read it in, 0 to 255 for red and percentages for saturation and alpha, which sets its channel on Return, focus leaving or a step of its arrows once its text differs from the number it shows, so focus passing through it, or typing the number it shows, changes nothing at a value it rounds, such as an alpha of 50.4 %, as upstream's input hears no `change` then; a number past the range is clamped and an empty field goes back. `ColorSwatches` lists `items`, each a `ColorSwatchItem` with a colour `value` and a `label`, as option buttons, the one whose colour the picker shows selected, whatever either is written in: the list is one Tab stop, the selected swatch or else the first, arrows move between them, swapped right to left, without wrapping, Home and End to the ends, and Return, Space or a press picks one; an arrow with Alt is left to the browser, as upstream's roving focus leaves it, while one with Control or Command moves as upstream's does. A swatch is selected when its colour lies within 0.002 of the picker's in Oklab, upstream's ΔEOK, and within 0.005 in alpha, as upstream's `isSameColor` decides. A swatch is named by its `label`, else by its colour as upstream's `describeColor` names one, such as `"vivid red"` or `"dark grayish blue, 50% opaque"`, in English; one whose value is no colour is named by its value, selects nothing and paints no colour. `ColorSwatch` is an image of the colour named by `label`, else by the value; `NamedColorSwatch` names it, else, by its colour as upstream's swatch does, and costs the Oklab conversion that naming needs. `ColorPicker` and `ColorSwatch` write the colour as `--color-picker-color`, in HSL for an HSV picker as upstream's, each swatch of a list writes its own value there, and the area's thumb is filled with the colour. A popover picker is a [`Popover`](#edit-something-beside-its-trigger) holding the parts, with a `ColorSwatch` beside its trigger; the parts' IDs start with the popover's own ID and a dash, which the popover needs to tell focus moving inside it. The area and its thumb take `<id>` and `<id>-thumb`, its pointer surface `<id>-control`; a slider the same; a swatch list's swatches `<id>-<n>` from 0. Exact expands each part's actions into its caller's, so the parts' own names begin with `cp`, and the color-picker-alone app binds actions named `e`, `next` and `k` from its root. No part keeps a task, so they render under a `for` over data.

The pure steps are exported and the color picker corpus compares them with upstream's colour functions and its `colorPicker` primitive: `colorParse` with `colorIn` and `colorFormat` against `parseColor`, `colorIn` and `formatColor` over 1,502 texts in every space and format; `colorFormat` over 600 colours and `colorConvert` against `convertColor` over 400 between HSV, HSL, sRGB and HWB; 1,600 sequences of one or two keys, swatches, typed texts, channel numbers and values from the caller against the primitive's own handlers, reading the value, the callbacks and the thumb; 500 presses and drags; 800 slider and area gradients; 900 swatch selections, 707 of them pairs whose bytes differ by one (232), two (194) or three (191) 8-bit steps in a channel, sometimes with a second channel a step off, or not at all (90), 123 of them with alphas 0.003 to 0.007 apart, each with the swatch's name; 3,000 names of swatches with no label and 400 of `NamedColorSwatch`; and, for the OKLCH parts, 500 starting records, 1,500 sequences, 500 presses and drags, 600 swatches, chosen or not, and 300 gradients, in every format and gamut, 13,102 distinct cases. The supported input of the HSV, HSL and sRGB parts is CSS text in hex, the named colours, `transparent`, `rgb()` and `rgba()`, `hsl()` and `hsla()`, `hwb()` and `color(srgb …)`, in their modern and legacy syntaxes, with `none` only for the first channel, and colours inside sRGB; the OKLCH parts take any CSS colour upstream reads, an area whose two axes are different channels, and a colour whose OKLCH chroma is at most 3.2767 (`@ui-sdk/core/color`'s gamut search, [Work with colours](#work-with-colours)); both read texts of up to 1,000 characters whose numbers a double holds, as [Work with colours](#work-with-colours) says; the corpus checks no other. Upstream's hue value text says `"1 degrees"` at 1; this package says `"1 degree"`, which the corpus check allows. A part costs kilobytes of the built app a use, measured with three uses: an area about 47 KB, a slider about 42 KB, a swatch list about 49 KB, a text input about 59 KB, a channel input about 31 KB, a swatch and the group about 7 KB each, a `NamedColorSwatch` about 17 KB, and each `colorPickerValue` a caller makes about 21 KB; the OKLCH parts cost more, since every move works out the gamut-mapped colour and its text, which Contract expands at each call site: an `OklchColorArea` about 146 KB, an `OklchColorSlider` about 138 KB, an `OklchColorSwatches` about 145 KB, which maps a colour both in its view, for the selection, and in its press, an `OklchColorInput` about 92 KB, an `OklchColorChannelInput` about 66 KB, an `OklchColorSwatch` about 6 KB, an `OklchColorPicker` about 5 KB and each `oklchColorPickerValue` about 88 KB. A component's actions and view are expanded once for each use in the caller's view, not for each item of a `for`, so sliders written under one `for` over their channels, as `for channel in ["hue", "chroma", "alpha"] key=channel`, cost one slider: a picker of an area, three sliders, a channel input, a text input, a swatch list and a swatch built to about 682 KB a use that way and about 955 KB with the three sliders written out. These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)). A picker with an area, a slider and a swatch carries none of the OKLCH, wide-format, gamut-mapping or colour-name code, which `test/color-picker-alone` checks in its bundle. The measured sizes are in `ColorPickerParts` in the [Exact knowledge](../knowledge/exact.md). Contract has no form element, server rendering or custom rendering. Native hosts remain unverified.

Not implemented in `ColorPicker`:

- a value the picker keeps itself, where its caller keeps the picker record
- the lab(), lch(), oklab(), oklch() and color() formats beyond srgb in an HSV, HSL or sRGB picker, which reads them as no colour, where upstream fits them into sRGB; the OKLCH parts read them
- a gamut for an HSV, HSL or sRGB picker, whose colours stay inside sRGB, where upstream's P3 gamut lets them reach P3
- an OKLCH picker's value written as lab(), lch(), color(srgb-linear) or color(xyz…), whose format reads as oklch()
- the area canvas, which paints channels no gradient draws, such as sRGB red by green
- the eye dropper, which needs the browser's EyeDropper API Exact does not offer
- aria-readonly, which Contract does not carry
- aria-roledescription on the area thumb, which Contract does not carry
- committing a key, a swatch, typed text or a channel number in its own event, where it commits with the part's next event once the caller kept the record it asked for
- committing a change its caller kept and then replaced, before the part's next event, by another change, where upstream committed it as it was kept
- reading a text of more than 1,000 characters, which is no colour here, where upstream reads it
- a channel number past what a double holds, such as 1e400 or 1e-400, which is no colour here, where upstream reads it as infinity or zero
- leaving uncommitted a change typed into a text or channel input that focus leaving asked for and its caller refused, which commits the value asked for
- leaving a swatch's colour variable unset when its value is no colour, where it is transparent
- a name, hidden inputs and a form's submission
- a form reset
- disabling by a field set
- data attributes
- custom rendering
- server rendering

## Work with colours

[color-math.contract](color-math.contract) ports upstream's `@ui-sdk/core/color`, CSS colours as plain data, which the OKLCH parts are built on. A colour is a `CssColor`: its `space`, one of upstream's twelve (`"srgb"`, `"srgb-linear"`, `"display-p3"`, `"hsl"`, `"hsv"`, `"hwb"`, `"lab"`, `"lch"`, `"oklab"`, `"oklch"`, `"xyz-d65"` and `"xyz-d50"`), its channels `a`, `b` and `c` in CSS's ranges, `alpha`, and `noneA`, `noneB` and `noneC` for a channel CSS writes `none`, where upstream's is `null`. These behave as upstream's:

- `parseColor(text)`, `some` colour in the space it is written in, or `none`;
- `formatColor(color, format)`, with `""` for the colour's own syntax, and `formatColorWith(color, format, precision)` for upstream's `precision` option;
- `convertColor(color, space)`, along upstream's chain of spaces, so a colour reaches its target through the same steps;
- `isInGamut(color, gamut)` and `toGamut(color, gamut)`, with `gamut` `"srgb"` or `"p3"`;
- `colorDistance(first, second)`, ΔEOK, and `contrastRatio(first, second)`;
- `mixColor(first, second, amount, space, hue)`, with `""` for upstream's defaults, Oklab and the shorter way round.

Contract's numbers have no square root, power, cube root or arctangent, so the file builds them from arithmetic, `floor`, `sin` and `cos`: `colorCbrt`, `colorSqrt` and `colorAtan2`, and the sRGB transfer curves `colorToLinear` and `colorFromLinear`, each a range reduction by powers of two and a few Newton steps, unrolled, as Contract has no loop. Over the corpus they stay within one unit in the last place of `Math.cbrt`, `Math.sqrt` and `Math.atan2`, three of the `**` 2.4 curve and four of its inverse, which writes `x ** (1 / 2.4)` as the twelfth root of `x ** 5`. Every conversion takes upstream's steps in its order with upstream's matrices, but those units grow through the matrices, the roots and the arctangent of a chain: a converted or gamut-mapped channel lies within 2 × 10⁻¹² of upstream's, of the channel's size when it is above 1, which the color math app checks over its conversions and mappings (the worst there 1.8 × 10⁻¹³, and 9.7 × 10⁻¹³ over the review's 1,000 sRGB colours converted to OKLCH, a hue of 1.98° that was 512 units in the last place from upstream's). At the precision upstream writes, five significant digits by default, that changes the text only for a channel within that distance of a rounding boundary. `toGamut` runs upstream's binary search in two stages, each working out the codes of every point of its tree of halvings in one `map`, seven halvings and then eight, and walking them, stopping where upstream's interval is at most 0.0001 wide: upstream's answer for a colour whose OKLCH chroma is at most 3.2767, for which upstream stops within fifteen halvings, which the corpus checks at that chroma too. At 3.2768, and a few units in the last place below it, the interval left after fifteen halvings can still be wider than 0.0001 in floating point, and upstream halves a sixteenth time, which changed 20 of 2,500 mappings in the review's probe; at chromas from 4 to 16, 38 of 70 sampled colours map differently; it tests and clips a colour in linear RGB, where upstream encodes it with the transfer curve first, which gives the same decision except within a few units in the last place of a threshold. Each call site costs kilobytes of the built app, as Contract expands a function's body where it is called: `parseColor` about 17 KB, `convertColor` about 21 KB, `formatColor` about 29 KB, `toGamut` about 87 KB, `colorDistance` about 23 KB, `mixColor` about 26 KB, `contrastRatio` about 22 KB and a cube root about 1.3 KB. These sizes were measured at Exact c7111804 and not again at the current pin, where a further use of a component shares the code compiled for the first and costs several times less (`UseCosts` in the [Exact knowledge](../knowledge/exact.md)).

The color math app's corpus compares them with upstream's colour functions over 9,506 distinct cases, upstream's own test examples among them, and its check compares every answer, numbers to nine significant digits; a second check holds the converted and mapped channels within 2 × 10⁻¹² of upstream's, and a third the roots, the arctangent and the curves to those units in the last place of `Math` over 2,000 inputs. The supported input is what upstream parses, in texts of up to 1,000 characters whose numbers a double holds, and colours whose OKLCH chroma is at most 3.2767 for `toGamut`; the corpus checks no other. A parse looks at each character a few times, in list steps, so a longer text is no colour at once: a text of some 13,000 characters passed Exact's evaluation budget (EvaluationBudget in the [Exact knowledge](../knowledge/exact.md)), and a page that showed its answer went blank, where a parse takes about five list steps a character, by the 12,000-digit text that it still rejected and the 14,000-digit one that it did not; the corpus holds texts of 1,000 characters that parse and texts of 12,000 to 50,000 characters that upstream rejects, upstream's own test of 50,000 digits among them. A number whose value is past a double's range or below its smallest is no number to Exact's `parseNumber`, so `1e400` and `1e-400` are no colour here, where upstream's `Number` reads them as infinity and zero.

Not implemented in `@ui-sdk/core/color`:

- reading a text of more than 1,000 characters, which is no colour here, where upstream reads it
- a channel number past what a double holds, such as 1e400 or 1e-400, which is no colour here, where upstream reads it as infinity or zero
- gamut mapping of a colour whose OKLCH chroma is above 3.2767, where the search stops after fifteen halvings and upstream may halve on
- a precision above 16, which writes at most 15 decimals
- the color picker's data-out-of-gamut attribute, for which the OKLCH picker record has its out field

## Work with dates

`date.contract` ports the arithmetic of upstream's `@ui-sdk/core/date`. A date is an ISO string, `YYYY-MM-DD`, with no time and no time zone, so no time zone moves it a day. `isISODate` says whether a string is a real date, `dateParts` splits one into a `DateParts`, and `isoDate(year, month, day)` joins them. `toISODate(epochMs, utcOffset)` is the date a moment falls on at an offset in minutes east of UTC, Exact's `formatDate(…, "iso")`; with `exactTime()`'s `utcOffset` it is the day the viewer saw, and today is `toISODate(time.epochAtZero + performanceNow(), time.utcOffset)`. These behave as upstream's, for dates between years 1 and 9999:

- `daysInMonth`;
- `addDays`, `addMonths` and `addYears`, which keep the day where the month has it, so January 31 plus a month is February's last day;
- `daysBetween`, and `weekday`, 0 for Sunday;
- `startOfWeek` and `endOfWeek`, given the first day of the week;
- `startOfMonth`, `endOfMonth` and `isSameMonth`;
- `clampDate`, with `""` for a missing bound;
- `monthGrid(month, weekStartsOn, fixedWeeks)`.

`addDays`, `addMonths` and `addYears` stop at 0001-01-01 and 9999-12-31, as upstream's do. A week or a grid can reach past those dates, and there upstream clamps too, which moves days out of their weekday's column: its `endOfWeek("0001-01-01", 0)` is Sunday 0001-01-07 and its January of year 1 puts the first in the Sunday column. Here `startOfWeek` and `endOfWeek` give `""` when the week's first or last day falls outside those years, and a `monthGrid` cell outside them is `""`, so every other day stays in its weekday's column: `endOfWeek("0001-01-01", 0)` is Saturday 0001-01-06, and January of year 1 starts with an empty Sunday.

Contract has no default arguments, so pass every one. It has no exceptions either: where upstream throws for a date that isn't real, a function returns `""` for a date or `none` for a number, as Exact's `formatDate` and `calendarDiff` do; `monthGrid` returns `[]` and `daysInMonth` 0. `firstDayOfWeek(locale)` supports a well-formed ASCII tag of a language, an optional script and an optional two-letter region, with at most one `-u-fw-<day>` and one `-u-rg-<region>zzzz` keyword, such as `en-US`, `zh-Hant-TW` or `de-DE-u-fw-sun-rg-gbzzzz`. For such a tag it gives the `fw` day, else the `rg` region's day, else the region's, from CLDR's week data, the table upstream falls back to, and Monday for a region not listed or a tag without a region. A tag with a character outside ASCII gives Monday. For any other tag the result is unspecified: this package does not reimplement `Intl.Locale`'s validation and alias canonicalization. `week-corpus.mjs` keeps a test of 300 generated tags of the supported form, each answered by upstream's `firstDayOfWeek` from the pinned `week.ts` in Node, and the checks compare this function with every answer. It leaves out tags without a region, unless `fw` or `rg` decides the day, because upstream then reads the engine's likely region. Pass `exactTime()`'s `formatLocale`. On the web that is the browser's language, which often has no region (`ja`, `ar`, `en`), and a tag without a region gives Monday, where upstream infers the likely region (Sunday for `ja` and `en`, Saturday for `ar`).

`matchesDate(date, matchers)` says whether a date is one a list of `DateMatcher`s names, upstream's calendar matchers as data: `matchDate(date)`, `matchRange(from, to)`, both ends included, `matchWeekdays(weekdays)`, 0 for Sunday, `matchBefore(date)` and `matchAfter(date)`; a function matcher has no counterpart, since Contract passes no functions. `matchesDateOn(date, weekday, matchers)` takes the weekday the caller already knows, as a calendar's column does. `monthOf(date)` is a date's `YYYY-MM`, and `isISOMonth` says whether a string is one. `weekdayNames()` gives the seven weekdays' full names, Sunday first, in the app's language, from Exact's `formatDay(…, "section")`, which writes them with a capital first letter.

Contract has no `Intl`, so names and labels come from Exact's own formatters. `formatDate(date, 0, style)` labels an ISO date as `"medium"` (`Oct 16, 2026`), `"month-year"` (`October 2026`) or `"month-day"` (`Oct 16`). `formatDay(then, now, utcOffset, "day")` labels a moment's day as `Today`, `Yesterday`, `Tomorrow` or its medium date. Both follow the string table the app shows, which `setLocale` chooses, rather than the viewer's region: Exact formats as CLDR's locale for that table's tag, the longest prefix of the tag CLDR lists, and as `en` when it lists none. `en` prints the en-US forms, and so does an app with no table. So a `de` table prints `16.10.2026`, `Oktober 2026`, `16. Okt.` and `Heute`, an `en-GB` table `16 Oct 2026`, `October 2026` and `16 Oct`, and an `en` or `en-US` table `Oct 16, 2026` (`contract/lower/src/formats.rs` at the Exact pin). Exact writes every locale's dates in the Gregorian calendar. Upstream has no "last used" label, so this recipe builds one on `formatDay`:

```contract
component DeviceRow
  props
    name: string
    lastUsedAt: number
    now: number
    utcOffset: number
  view
    row
      text name
      text formatDay(lastUsedAt, now, utcOffset, "day")
```

`now` is the root's clock in state, which a `task … every` updates, as Exact's dates recipe shows, and `utcOffset` is `exactTime()`'s. The words around the label, such as "Last used", are the app's own, for its string table. `utcOffset` is the zone's offset now, and `formatDay` uses that one offset for both moments. So within an hour of midnight, a moment on the other side of a daylight-saving change can fall on the neighbouring day, for `toISODate` too.

Not implemented in `@ui-sdk/core/date`:

- one toISODate for strings, records and real dates
- the likely region of a tag without one, such as `ja`
- the long date with its weekday, and Intl's other format options
- years in a locale's own calendar where its months are Gregorian, such as Thai Buddhist years
- date ranges
- month names
- weekday names in short and narrow forms, or starting on a day other than Sunday
- the parts of a formatted date
- a `dateFormatter` of Intl's
- formatting in a locale other than the app's language
- a time zone given by name, other than the viewer's
- a locale's numeric date pattern
- reading a typed date
- tags outside the supported form, region aliases such as numeric `840`, and engine differences in upstream itself such as `en-US-u-rg-aazzzz`

## Work with numbers

[number.contract](number.contract) holds the pure number functions of upstream's `@ui-sdk/core/number` that `NumberInput` is built on, for numeric components of a caller's own. Bounds are options, `none` for no bound, where upstream's are infinities. `clamp(value, lo, hi)` keeps a value within bounds; `decimalsOf(n)` counts decimals, exponents included, so `1e-7` has 7; `roundTo(n, decimals)` rounds with Exact's `toFixed`, as upstream's does, up to 15 decimals, and drops floating point noise; `snapToStep(value, min, max, step)` gives the nearest value on the step grid, which starts at `min` or at 0 without one, within the bounds; `stepValue(value, steps, min, max, step)` moves a signed number of steps, moving an off-grid value onto the grid first, as `stepUp()` does; `maxOnGrid(min, max, step)` is the highest value on the grid, which is `max` only when the grid lands on it; `wrap(value, lo, hi)` keeps a value in a loop, as an angle; `fractionOf(value, lo, hi)` and `valueAt(fraction, lo, hi)` map between values and positions from 0 to 1, evenly; `stepFromKey(key, shiftKey, altKey, isComposing, orientation, dir, arrows)` reads the APG slider and spinbutton keys into a `NumberMove`, a step in a direction by the step, the large step or the small step, or a bound, and `stepBy(value, move, range)` applies one to a `NumberRange`, giving `none` for a bound the range lacks. Steps count without floating point noise: a count of steps within half a unit of its fifteenth significant digit of a whole or a half is that whole or half, as upstream's `toPrecision(15)` makes it, which Contract lacks, so a count of -1e-16 stays below 0.

`formatNumberText(value, format, step)` writes a value as `NumberInput` shows it, in the app's locale, with as many decimals as upstream's `displayOptions` give for the step, `parseNumberText(text, format)` reads typed text back as upstream's `parseNumber` does, and `isPartialNumber(text, format, allowNegative)` says whether typed text could still become a number, for each `format` of `NumberInput`'s: `"decimal"`, `"percent"` or one of its 24 currency codes. They read the locale's digits, separators and signs from what Exact's `formatNumber` writes in it, as upstream learns them from `Intl`, so they follow the app's string tables: the checks read English, German, French and Swiss German numbers and Egyptian Arabic and Persian digits, and compare every answer in English, German, French and Austrian German with upstream's. `numberSymbols(format)` gives those once, and `formatNumberWith`, `parseNumberWith` and `isPartialNumberWith` take them, so a component reads them once for several calls. Exact has no `Intl.NumberFormat`: its `formatNumber` takes a literal style, a literal currency code and a literal number of decimals, so these functions choose among literals for the format and the decimals, and read only what those styles write; units, compact notation, a currency's name, accounting signs, grouping options, words some locales write for a small number and plural names are not read or written. The supported input is a value within about 15 significant digits, steps of at most ten decimals, and text in one of these formats in the app's locale.

Not implemented in `@ui-sdk/core/number`:

- Intl.NumberFormat options beyond the style and the currency, such as units, compact notation, a currency shown by name, accounting signs, fraction digits and grouping
- format functions
- a locale passed to each call, apart from the app's
- the full-width yen sign and other symbols of a locale the app has no table for
- formatNumberRange
- formatNumberToParts
- reading words some locales write alone for a value, and plural unit or currency names
- log and custom scales
- snap points, scrubTo and easing

## Check compatibility

From the monorepo root, after installing workspace dependencies and setting up the pinned Exact toolchain, run the SDK's fixture apps and its Calliope consumer:

```sh
export EXACT="$(node product/tooling/exact.mjs path)"
pnpm --filter exact-ui-sdk run test:web
pnpm --filter @musefunnel/calliope run test:web
```

For a standalone SDK checkout, set `EXACT` to the prepared Expo Exact checkout and run `bun test-web.mjs` from the package directory. Each fixture imports its subject by package name in an isolated temporary app. The harness writes the app's app.json; a fixture that holds an app.json of its own gives it its `data` list, the `data-*` words its pages write, as the attrs app's does. `--fixture <directory>` names the app to run, a directory holding `app.contract`, and defaults to `test`; a directory without one runs, in name order, each directory in it that has one, so the SDK's `test:web` runs every app under [test/](test) and Calliope's runs its one `test` app.

The SDK's tests live in one small Exact app for each component or helper file, `test/<file>/` (accordion, alert-dialog, announce, area, attrs, auto-scroll, autocomplete, avatar, button, calendar, carousel, cell-range, change, checkbox, collapsible, color-math, color-picker, combobox, command, date, date-input, date-picker, dialog, drag, drawer, field, file-input, focus, grid-focus, hold, hover-card, image-cropper, input, input-hints, input-history, label, lasso, listbox, locale, menu, menubar, meter, move, navigation-menu, nested-navigation-menu, number, number-input, otp-input, pagination, password-input, popover, preferences, progress, radio, rating, reorder, resizable, resize, roving, scroll-area, segmented-control, select, selection, separator, shortcuts, slider, spans, spatial, swipe-actions, switch, tabs, text-match, textarea, time-input, timeline, toast, toggle, token-input, toolbar, tooltip, transfer, tree, tree-collection, tree-reorder, trigger-menu, typeahead, undo and waterfall), and in `test/together/`; `test/preferences-server/` holds the colour scheme recipe and `test/popover-server/` the sheet recipe, each on a `render=request` route, which their checks render on the server through Exact's host/web-js/render.mjs `pageServer`, apart from the browser; `test/popup-recipes/` holds the popup, backdrop, position, arrow and layer recipes and `test/popup-reasons/` the task and people recipes, whose callers hear each change with its reason, apart from the popover app so that each app's files stay small; `test/long-lists/` holds the virtualized list and log recipes, `test/listbox-recipes/` the highlight recipe over Combobox, Listbox and VirtualizedListbox, `test/list-editing/` the wheel and editing recipes, `test/drag-preview/` the recipe of a dragged copy, and `test/preview/` the recipe of a preview before a choice. Each app has its own root component holding only its pages' state and their own timers, such as the toast pages' promise that settles after 300 ms, while the SDK's ToastRegion, Announcements, TooltipGroup, HoverCardGroup, NavigationMenuGroup and NavigationSubmenuGroup run their own clocks, plus its web tests in `app.test.contract`, its accessibility checks in `app.ax.mjs` and only the assets, string tables and corpora they use. The apps import the SDK through package subpaths, `exact-ui-sdk/<file>` from the `exports` in [package.json](package.json), so each compiles only the files it reaches; `together` imports 295 names, at least one from every file, from `exact-ui-sdk` itself, so index.contract compiles there and a re-export dropped from among them breaks its build. A test or check lives in the app of the component, helper or entry point that compatibility.json lists it under, or that its name starts with when none does; a recipe's live in the app of the file its section works with, input-history for `isComposing`, grid-focus for `byCell` and locale for `pageLocale` and `userLocale`, preferences for the storage, preference, colour scheme, viewport and pointer kind recipes, attrs for the component, element, live state, direct attribute and CSS recipes, whose examples use attrs.contract's helpers, change for the change, commit, dispatch, source and controller recipes, popup-recipes for the popup, backdrop, position, arrow and layer recipes and popup-reasons for the task and people recipes, whose examples use popover.contract's placement functions, popover-server for the sheet recipe's page rendered for each request, cell-range for `byCellRange`, long-lists for `createVirtualizer` and `createStickToBottom`, listbox-recipes for `createListbox`, list-editing for `bindScrollPicker` and `createInlineEdit`, reorder for `settleDraft`, drag-preview for `bindDragPreview` and preview for `createPreview`; one listed under several lives in the app of the one whose file imports the others' files, as Field imports Input, or in the app of the file that defines them all, and otherwise in `together`. An app holds every page its tests open and compiles whatever those pages render, so toast's app also compiles Dialog and Button, dialog's holds fields, radio groups, alert dialogs and OTP inputs in its dialogs, and the alert-dialog, button, field, input, label and otp-input apps, whose tests start on the first page, render it whole as the single fixture did: every page button, then a question queue, a sign-in form with its dialogs and command buttons, code inputs and labelled controls, then the last action; so those six apps compile the same six files, alert-dialog, button, field, input, label and otp-input, and the field app Radio too. The other apps' first page holds only their own page buttons and the last action. Only the toast app and `together` render the toast region, empty until a toast is shown; the checks and tests of the other apps were read for any outcome an empty region could change (a lookup, a count, a findings or tree read, a Tab sequence or a live-region query), and none was found. `together` holds what reads several components' pages at once: the same whole first page, for the at-rest accessibility check, the largest-text check over it, the Field and OTP Input label checks and Field and Button driven by role; the dialog opened from a menu; and the check of console and page errors. A check's `wait(ms)` moves the driver's clock 16 ms at a time, so successive ticks of one frame task, 1000/60 ms apart, fall in separate steps and reach the page in tasks of their own, as a browser's frames do; writes that different tasks or timers make within one 16 ms step still share a task. One `clock +<ms>` jump commits every tick inside it in one task unless a request in flight makes it wait, as Exact's agent docs say, so a page's MutationObserver sees only the last of the writes within it: with the whole jump taken at once, the toast app's announcement checks, whose region one frame task clears and writes again 100 ms later, heard only the last text, and carousel and waterfall checks failed too (`AgentClockFrames` in the [Exact knowledge](../knowledge/exact.md)).

Some examples in this README are checked as written: an app whose directory holds a `readme-snippets.json`, a list of `{ "section", "block" }` naming a section's heading and the example's place in it from 0, holds each such example's lines, apart from its `use` lines, unchanged in its `app.contract`, with every name the example's `use` lines import, and `catalog:check` refuses a README or an app in which they differ ([readme-snippets.mjs](readme-snippets.mjs)). `test/readme-lists/` holds this way the examples of editing in place, the wheel, a log that follows its end, selection, the lasso, the cell range and copying and pasting cells, and its checks drive them; the drag, reorder, tree-reorder, transfer, auto-scroll, drag-preview, move, resize, swipe-actions, area, spans and preview apps hold the example of their own section, and the hold app those of pressing and holding and of repeating while held, and drive them.

`--grep <text>` (`pnpm --filter exact-ui-sdk run test:web -- --grep select`) runs only the web tests and checks whose names contain the text, ignoring case, in every app the run covers, and fails when none in any of them do; under Bazel each app is its own test, so there an app with no match runs nothing and passes, and a misspelt `--grep` passes every app. A run of part of an app's web tests, by `--grep` or a shard, keeps only the chosen `test` blocks of its `app.test.contract`, so it fails while another `*.test.contract` sits beside that file or a top-level line other than `test` follows its first test; an unfiltered run in one shard leaves every test file to Exact, and an app without one runs no `test web`. From the monorepo root, `pnpm run test:browser` runs each app as its own Bazel test (`//product/runtime/exact-ui-sdk:<app>`, otp-input in three shards and toast in two) and reuses an app's passing result while its declared inputs are unchanged: its directory under `test/`, the .contract files it reaches, package.json, test-web.mjs and the pinned Exact commit, so a change to one component reruns only the apps that compile it, `together` among them. `node product/tooling/bazel.mjs test //product/runtime/exact-ui-sdk:<app>` runs one app, and `--test_arg=--grep --test_arg=<text>` narrows a run the same way; the setup and limits are in the [Bazel design](../../knowledge/bazel-builds.md).

Two kinds of test run: the web tests in each app's `app.test.contract`, and the accessibility checks in its `app.ax.mjs`. The layout checks run Exact's own largest-text pass (`largestText` in scripts/verify.mjs, the one `verify` runs: a 390×844 window at a 53 px root font, iOS's body at its largest) with each component open, an AlertDialog, a Dialog with a field, a nested Dialog or an `OTPInput`, a Menu, a RadioGroup, a Select with an error and with an option chosen, Tabs horizontal and vertical, the checkbox forms page with its terms error and the disabled checkboxes page, the switches with an error, a textarea field holding three lines and the textarea states page, the separator toggle and kitchen-sink pages, the progress page and its kitchen-sink page, the meter page, the number input page and its kitchen-sink page, the password input page and its kitchen-sink page, the slider page, the segmented control page, the rating page, the open collapsible page and its kitchen-sink page, the popover page with its popover open, the popup recipe page and the layer recipe page, the toggle page and its kitchen-sink page, the toolbar page horizontal and vertical, the menubar page closed and with its File menu open, the checkbox tree page, the accordion page with three items open and its kitchen-sink page, the listbox pages with a selection, single and multiple, with groups and horizontal, the combobox page closed with a value, open and with chips, the autocomplete page with a value, the command page with every command and filtered and its palette dialog, the trigger menu page closed and open, toasts of every kind, an inline notice on the page and in a dialog, the first screen of `together`, the focus and date pages, the calendar page with one month, with two months and with a range being picked, the date input page with a date and with a date and time, the time input page on a 12 hour clock and with seconds, the date picker page closed and with its calendar open and the range date picker page with its calendar open, apart from the open dialog lying over the page, the avatar page once its images settle, the tooltip page with a tooltip open, the hover card page with its card open, the drawer page with a snap drawer open at its first snap point, the file input's attachments page with two files in its list, the color picker page, the carousel page sized in rem, whose slide, buttons and indicators wrap, rather than its kitchen sink, whose cards keep upstream's pixel sizes, the image cropper page and its examples page, the waterfall page with every span expanded, its header row, axis and mark, the helpers' pages, roving, spatial, grid focus, typeahead, input hints, input history, locale, text match and shortcuts, the undo notes page, the attribute helpers', seats, fields and ID parts pages, the change pages, the colour scheme page, and the single-fixture pages, and fail on any clipped, overflowing, overlapping or squeezed text it reports, except where an open menu, a nested dialog, a toast, an open tooltip, an open hover card or an open combobox list lies over the page or dialog under it, as they are meant to, the trigger menu's open list lying over the page, the text of the visually hidden live regions of the toast region and of `Announcements`, which that check can report as clipped, and on the rating page a partial star's fill cutting its glyph, which is how the fill is drawn; the Menu check also requires the menu to fit the window's width. Exact's pass judges nothing while a modal AlertDialog is open, which it takes for the host's own alert, so the checks hand it a view of the driver session whose state leaves that alert out, and fail when it still returns no reading; on the web an AlertDialog is this package's own markup, whose title the pass once caught clipping (`SystemAlert` in the [Exact knowledge](../knowledge/exact.md)). Exact's `verify` itself reports these findings without failing and is not part of `test:web`. The checks named `WebKit:` drive the same build in Playwright's WebKit, with touch where they say so, on the driver's agent clock, which stands still there, except the toast, announcement, tooltip and hover card checks, the focus check with a later removal and the listbox typeahead check. Those load the page without the agent, so Exact's own wall clock runs their timers, frames and the components' clock tasks, under Playwright's clock (`pageAt(button, { clock: 'playwright' })`), installed and paused before the page loads: the page's time moves only when the check calls `advance(page, ms)`, which moves it 16 ms at a time, as the Chromium checks' `wait` does (Playwright runs each timer and frame as a task of its own whatever the step), and by one 16 ms step after each input helper, so the page time that passes after an input is only what the check advances, however loaded the machine is, apart from the fixed 150 ms of real time each input helper waits before it steps the clock; the clock is installed and paused before the page is created, so pausing it can no longer fall behind it (`Cannot fast-forward to the past`) and the page's time stays frozen from its creation until a check advances it, though the real time the setup took still shows in its starting `performance.now()`, so a check reads the page's time rather than assuming it. A ToastRegion, TooltipGroup, HoverCardGroup or Announcements clock task acts in the first of Playwright's fake frames at or after its due time, and those frames fall on multiples of 16 ms of the page's `performance.now()`, so each timed check pins its claim to that frame. It records the page time of the input that starts the timer (`stamp`, a one-shot capture listener that reads `performance.now()`), computes the first frame at or after that time plus the duration (`frameAtOrAfter`), and, for a toast's expiry and a tooltip's opening, reads the page 1 ms before that frame and in it (`advanceTo`), while the announcement check timestamps what a MutationObserver hears during one 500 ms advance and compares the page time at which the region's text changes to the announcement with that frame, not checking a repeat write of the same text, and the focus check reads its `after(300, …)` removal 299 and 300 ms after the press. Before the input it moves the paused clock (`alignDeadline`) so that the deadline falls 1 ms after a frame (`early`), where a duration 1 ms shorter would act a frame sooner, or exactly on a frame (`late`), where one 1 ms longer would act a frame later. The 300 ms toast check shows one toast each way, so any other whole-millisecond duration fails it; the 100 ms tooltip check hovers Save once each way, reading the tooltip state in the frame and its popover 1 ms later, when the host's 0 ms timer armed in that frame shows it; and the announcement check presses Copy once each way and requires each write at exactly its frame, with the region emptied at the press itself. The focus page's `after(300, …)` removal fires at its own time, not in a frame, so it has not happened 299 ms after its press and has at 300 ms (`PlaywrightClock` in the [Exact knowledge](../knowledge/exact.md)). The listbox typeahead check reads no frame either, since a `Listbox` compares `performanceNow()` in each key's action with the time of the key before: it stamps its first key and, on one page, types the next 499 ms later, joining the two into one search, and on a fresh page 500 ms later, starting a new one. The drawer's WebKit checks load their pages without the agent and without Playwright's clock (`pageAt(button, { clock: 'real' })`), since the agent's clock stands still in WebKit and the spring Exact plays takes its start from the page's `performance.now()`, which Playwright's clock moves while the document's animation timeline runs on real time, so they wait out the spring in real time (`DrawerParts` in the [Exact knowledge](../knowledge/exact.md)). The avatar check stays on the agent's clock, since images load in real time and a page loaded without the agent reloaded itself just after the avatar page requested its images, which the check could not pass through; `host/web/dev.js` reloads such a page on the dev stream's `fresh` message, and which reload fired was not traced. The WebKit checks need Playwright's WebKit installed once with `node $EXACT/node_modules/playwright-core/cli.js install webkit`, and fail on any console error or uncaught exception in their pages. `EXACT_UI_SDK_WEBKIT_CLIENTS`, a colon-separated list of other `playwright-core` directories, runs them again in each one's WebKit, such as Playwright 1.64.1's WebKit 2370 installed outside the repository, where the label tap checks fail as described under Label. The checks drive their app's build and read Chrome's accessibility tree through the Exact driver's `tree --ax`, plus DOM attributes on web. The Select checks read a select's open list there too, as the select's popup with its options, the highlighted option being the popup's active descendant, and reach that popup by keys alone. Some checks find controls by role and accessible name and press, focus or type into them; a lookup matches names as Playwright's `getByRole` does, a case-insensitive substring unless upstream asks for the exact name, and counts every match in the tree, with or without a test ID. A press on a label's text finds it as `getByText` with `exact: true` does, and requires exactly one match; text lookups, error filters and accessible names are normalized as Playwright 1.65.1 does, dropping soft hyphens and zero-width spaces and collapsing whitespace, and text lookups reach into open shadow roots. On the OTP Input page, keys that upstream types into whatever has focus go through the DevTools protocol's key events with no wait between them, and a code's slots are found by DOM order inside the scope upstream names. A key sent to the focused element fails unless the element upstream sends it to has focus. The Accordion, Autocomplete, Combobox, Command, Dialog, Listbox, Menu, Menubar, Number Input, Password Input, Radio, Rating, Segmented Control, Select, Slider, Tabs, Toast, Toggle, Toolbar, Tree and Trigger Menu checks press keys where upstream's `page.keyboard` does, at whatever has focus, through the driver's DevTools key events, with Alt, Control or Shift held where upstream holds them, Control standing for upstream's ControlOrMeta on Linux; the Listbox checks press options with Shift or Control held through the driver's tap with modifiers, and send the keys upstream presses with no waits between them as DevTools key events with none; where focus may be on the page itself, as after a focused control is disabled or removed, they send the key from there, and otherwise a key fails if nothing with a test ID has focus; a page check that upstream runs as a script, such as a focus listener or a script click, runs as the same script in the page. The kitchen-sink check drives 29 of upstream's 32 OTP Input variants; a custom pattern, cancelled changes and read-only state have no card. Each card takes its variant's length, pattern, starting value and disabled or invalid state, and a card whose variant sets an option this package lacks (groups, `inputMode`, `textAlign`, masked slots, debug logging, a controller, a field set or form attributes) is a plain card without it. For each card the check types upstream's characters one key at a time into the input inside that card, unless the input is disabled or upstream types nothing, then reads that input's value and the joined characters of its slots. It also presses the controlled card's clear and set buttons, presses Backspace in the form-default card and reads the verify card's invalid state, and fails on any console error or uncaught exception in its own session. The apps can also show one of upstream's single-fixture pages on its own (the label, forms, form, form kitchen-sink, OTP Input, dialog, dialog patterns, menu, menu cases, field radios, select, tabs, toast, toggle, toggle kitchen-sink, progress, progress kitchen-sink, collapsible, collapsible kitchen-sink, popover, popover kitchen-sink, listbox, listbox kitchen-sink, accordion, accordion kitchen-sink, toolbar, menubar, tree, tree links, slider, slider kitchen-sink, segmented control and rating fixtures, and the forms, form, dialog, progress, collapsible, popover, listbox, toggle, accordion, toolbar, menubar, tree, slider, segmented control and rating pages in the URL options their specs use), each in the app of the component its checks test, the toggle page in both separator and toggle, the forms pages in field, radio, checkbox and switch, the form page and form kitchen-sink page in textarea too, the dialog patterns page in `together` and the toast pages in both toast and `together`, or one of their own pages for announcements, focus recovery, dates, the tooltip, checkbox, progress, collapsible, popover, listbox, combobox, autocomplete, toggle, accordion, toolbar, tree, slider, segmented control and rating corpora and the tree helpers' examples, which upstream tests in unit tests rather than fixtures, for the disabled checkboxes and groups, switch states and textarea states that upstream's docs show, for checkbox values that look like a group's own IDs, and for a separator whose orientation and then decorative value change, as upstream's unit test changes them. The separator app's toggle page holds upstream's Before and After buttons, its Alignment and Formatting buttons with the vertical separator between them, and its horizontal and decorative separators, without its toggles, form and other buttons, and its kitchen-sink page holds the horizontal, vertical and decorative cards, without the one rendered as `hr`. The progress app's page holds upstream's Uploading, Loading, Files and Disk bars with Advance and Restart, and the same page right to left; Disk shows the caller's `128 GB` where upstream formats a gigabyte unit. Its kitchen-sink page holds the cards Exact can express, with a currency, a unit and a function format as the caller's text, a formatted value label from `progressText` and the steps card, without the percentage with a decimal, the cards with a locale of their own or a page `lang` and the one rendered from state. The collapsible app's pages hold upstream's Order details collapsible, with its paragraph, Delivery note field and Done button, the Toggle details button outside it that toggles its caller's state, and the Last action status, closed, open, disabled, kept mounted, with openings refused and right to left, and its kitchen-sink page holds the cards Exact can express, the nested file tree among them, without the find-in-page, animation, controller, completion, debug and rendering cards. The popover app's pages hold upstream's Before button, Profile popover with its Edit profile title, description, Display name field, Save and Close, After, the Last action status, the Open with controller button, which opens the popover from an action, an Elsewhere button outside it whose ID carries the popover's prefix and, on one page, a rich-text notes editor before Before, at each side, layout and initial focus their specs open, with a nested More popover holding Archive, with an Actions menu holding Duplicate and Rename, without a title and with a button that gives it one, and with a disabled trigger, without the Remove trigger button and the Share trigger outside it, and a second page holds a Share popover whose Copy button, Save draft `Button` and Help link carry no ID with its prefix, as upstream's button inside does, for the checks of presses inside; the page row wraps, which upstream's does not, so it fits Exact's largest text size. Its kitchen-sink page holds the 28 cards Exact can express: every side and alignment, the side offsets of 0 and 16, the three corners, long content, a trigger inside overflow hidden and inside a scroll area, the modal false, no-arrow, initial-focus, untitled, nested and right-to-left cards, without the align-offset, collision-padding, arrow, modal, hover, final-focus, anchor, portal, transform, controlled, controller, debug and animation cards. The listbox app's pages hold upstream's Before button, Toppings list of eight toppings with Olive disabled, each with a check while selected, After and the Last action status, at each value and option its specs open (multiple, activation, orientation, loop, deselectable, the Herbs and Vegetables groups, disabled, refused changes, right to left, virtual focus and a long list of 300 toppings), a list of 2000 toppings all selected, the same with 2000 more selected values that no option shows, 1000 toppings all selected in 250 labelled groups of four, the long list with virtual focus inside a 300 px scrolling page, and one of four cities, New York, York, Washington DC and Washington, whose values hold spaces, without its form, Submit and Reset buttons, Reason and Submitted statuses, item icons and controller, so Tab from the list reaches After where upstream's reaches Submit; an Asks status counts the changes the list reported, Select all and Clear buttons set the caller's value with `listboxSelectAll` and `[]` where upstream's controller does, a Count status shows how many values the caller holds, and buttons remove Cheese, remove every option and bring them back reversed, as upstream's `changeItems` does. Its kitchen-sink page holds the 14 cards Exact can express, rendered under one `for`, without the object values, form, Field, disabled Field, read-only, controller and links cards. Its virtualized pages hold a `VirtualizedListbox` of 10,000 options, Item 1 to Item 10000 with Item 2 and Item 9999 disabled and the 7001st and 7002nd labelled Zebra and Zebu, single, multiple with manual or automatic activation, multiple with virtual focus and multiple and disabled, between Before and After, with Last action, Count, Highlighted (the value and index `onHighlight` reported last), Reports and Last callback (which of `onHighlight` and `onChange` wrote last) statuses and a Clear button; a `VirtualizedListbox` of the five grouped toppings and the disabled Olive, multiple, disabled, and disabled with virtual focus, whose groups it ignores; one of three letters whose parent, in a `keycapture` on Space, writes B and swaps a `sharedElement`, which starts a view transition; and one of 30 options in a form 10 rem tall with a Continue button after it; upstream's listbox specs have no virtualized fixture, so these pages follow its Select virtualization example and its combobox virtualized spec. The combobox app's pages hold upstream's Before button, Country combobox of ten countries with Denmark disabled and Germany found by the keyword deutschland, its Show countries trigger and Clear button, After, and Last action, Query, Open and Asks statuses, at each value and option its specs open (multiple, refused changes, grouped in Americas and Europe, each `autoHighlight`, `maxSelected`, `keepQuery`, disabled, read-only, `startsWith`, right to left, without `loop`, no countries at first, and 300 to 4,000 items), with buttons, pressed by a script's click so the list stays open, that set France as the caller's value, reverse the countries, replace them with upstream's Spain, France, Italy and Brazil, turn `autoHighlight` on and swap in the short fruit lists upstream's highlight tests use, without its form, Submit, Reset and Submitted status; its kitchen-sink page holds 25 cards Exact can express, rendered under one `for`, without the offset, collision, arrow, function filter, custom value, create, async, recent, select-all, overflow, object, form, modal, controlled open and query, controller and debug cards. The autocomplete app's pages hold upstream's Before button, Fruit field of ten fruits with Cherry disabled and Blueberry found by the keyword bilberry, its Show fruits trigger and Clear button, After, Last action, Submitted and Open statuses and a Submit button that shows the caller's text, at each option its specs open (inline completion, `autoHighlight` with and without `loop`, `openOnFocus`, `submitOnSelect`, grouped in Tree fruits, Berries and Tropical, disabled, read-only, `startsWith`, a caller that refuses every change, no fruits at first, right to left and 1,000 or 4,000 items), with buttons that set Pea, reverse the fruits and replace them with upstream's Peach, Banana, Kiwi and Grape, and its kitchen-sink page holds 27 cards under one `for`. The command app's pages hold upstream's Before button, a Search commands command of the Suggestions group, Calendar, Search Emoji found by the keyword smiley and a disabled Calculator, and the Settings group, Profile (Control+P), Billing (Control+B), Change theme…, which opens the theme page of Light, Dark and System, and Settings (Control+S), After, the Last action, Last highlight, Query and Pages statuses and buttons that replace the commands with Gamma and Billing and with Gamma alone, at each option its specs open (without `autoHighlight`, Billing highlighted at first, each filter, without `loop`, right to left and 1,000 commands), and at the stated limits, 9,000 plain commands and 4,500 with keywords and groups, with Control+P, Control+B and `Meta+S Control+S` where upstream's `mod+p`, `mod+b` and `mod+s` take Control off Apple platforms; a palette page holds a Search button that opens a `Dialog` holding the same commands, by a press or Control+K, whose action closes it; its kitchen-sink page holds 17 cards under one `for` and the palette, without the strings, filter function, status, async, starting text and pages, controlled, pending, item `onSelect`, controller and debug cards; and a helpers page shows upstream's examples of `fuzzyScore`, `matchRanges` and `matchSegments`. The trigger menu app's pages hold upstream's Before button, a Message field whose `@` lists Alice Smith, Bob Jones, Carol White, a disabled Dan Brown, José García and 山田太郎, whose `/` at the start lists model, clear, search and send, and whose `#` lists the channels general, random, design and engineering by `startsWith`, as upstream's loader filters them, After, and the Last action, Open, Query and Value statuses with buttons that write `hi  there` and `@al` as the caller's text, at each option its specs open (an input, an empty message, without `autoHighlight`, without `loop`, a second menu named Second, grouped people and disabled), at the bottom of the window and above a page that scrolls, with a Subject field after it whose ID starts with the menu's, without the arguments of upstream's commands, its loader, its form, Send and Submitted status, and its status part. The hover card app's page holds upstream's Before button, the @ada link to `#ada` whose card holds Ada Lovelace's name, her bio and a View profile link to `#profile`, and After, with the shared state written out for the checks to read, at each delay, close delay, side and option their specs ask for (500 ms, a close delay of 400 ms, 2000 ms, at once, above, on the right, right to left with the card aligned to the link's end, and disabled), without its Last action status, which reports upstream's open-change reasons; a list page holds three cards under one `for`, Grace Hopper's, Alan Turing's and Hedy Lamarr's, each holding a Follow button with a tooltip, as upstream's kitchen sink has a card with a tooltip in it, and another holds @ada in a column that stretches it across the window. The drawer app's pages hold upstream's Before button, the Move goal trigger, its drawer of the title Move goal, the description Set your daily activity goal., Submit, which reports `submit`, and Cancel, After, a button that opens the drawer from an action where upstream's opens it through its controller, Page action and the Last action status, with logs of the changes and the refused dismissals the drawer reported, as `Drawer` at its own size, from each side and not dismissible, and as `SnapDrawer` with its Resize handle on the snap points 0.25, 0.5 and 1, on 0.5 and 1, on 320px and 1 and on 20rem and 1, and opening at its middle snap point of 0.25, 0.5 and 1, each over upstream's list of 40 days, with the Goal field, the growing content and the nested More options drawer the spec options ask for, a drawer that is not dismissible holding the nested drawer, a More popover, an Actions menu, a Unit combobox and a Remove me button that removes itself, a dismissible drawer that keeps presses beside it, and a snap drawer on a page 1,800 px taller than the window; a list page holds two snap drawers under one `for`, and a page a drawer holding the @ada hover card. The toggle app's pages hold upstream's Before button, Bookmark toggle, Text alignment group of Left, Center and Right with Left pressed, the vertical separator, Text formatting group of Bold, Italic, Underline and a disabled Strikethrough with Bold pressed, After, the Last action status and a Clear formatting button that empties the caller's value where upstream's controller does, at each option its specs open (Bookmark pressed, a caller that refuses Bookmark or Right, a disabled formatting group, without `loop`, vertical, Right pressed, `deselectable` false and right to left), without its form, Save, Publish and the other buttons and separators that belong to Button and Separator, and a page whose formatting value holds a value no toggle has; its kitchen-sink page holds the 15 toggle and group cards Exact can express, rendered under one `for`, without the controller, span and debug cards and the Button and Separator cards. The accordion app's pages hold upstream's Before button, an accordion of Shipping, Returns with its Order number field, a disabled Warranty and Support with its Done button, After, the Last action status, a Show support button that opens Support where upstream's controller does and a Toggle warranty button, at each value and option its specs open (none open, Support open, multiple with one, two or three open, disabled, a caller that refuses Returns, kept mounted, `collapsible` false and right to left), without find in page, animations and the completion status, and a page of items whose values hold a space and a percent sign; its kitchen-sink page holds the 20 cards Exact can express, rendered under one `for` with their items under another, without the find-in-page, animation, controller, completion, index, item-cancel, per-panel, per-trigger and debug cards. The toolbar app's pages hold upstream's Before button, Formatting toolbar of the Text style toggle group (Bold pressed, Italic, a disabled Underline), the Alignment group (Left pressed, Center, Right), a Font button, Font size and Comment fields, the History group (Undo, a disabled Redo), a Spellcheck toggle and a Help link, After, the Last action status and an Unlock button, horizontal, vertical, without `loop`, disabled, locked, where the Text style group, History, a Locked proofing group around Spellcheck and a Locked help group around Help are disabled until Unlock, and right to left; upstream's Font is a menu trigger and its Font size a number field, which this package cannot render in a toolbar, and the checks hold a link's click and read the href it follows, since following a fragment link leaves the driver's agent page. A second page holds a Message toolbar of Reply, Forward, a disabled Archive, a disabled Delete that cannot take focus and disabled Find and Replace fields, one of each, with a button that disables Reply. The menubar app's pages hold upstream's Before button, Editor menubar of File (New Tab, New Window, Print…), Edit (Undo, a disabled Redo, Cut), View (the Show bookmarks and Show full URLs checkbox items, with the Alt+Shift+V shortcut), Profiles (the Hollis, Inès and Kofi radio items in an unnamed group) and a disabled Help, After and the Last action status, horizontal, vertical, without `loop`, disabled and right to left; upstream's File menu also holds a Share submenu, which this package cannot render. The tree app's pages hold upstream's Before button, Files tree of src (components with button.tsx and dialog.tsx, index.ts and a disabled legacy.ts), docs (intro.md) and package.json, After, the Last action status that reports each change as upstream's fixture does, and the Expand all, Collapse all and Reveal dialog buttons, with the selection, activation, checkboxes, expanded branches, current item, refused branch, disabled states and direction their specs ask for, and upstream's Docs tree of links with the Usage page current; upstream's Reveal dialog keeps collapsed groups mounted, which this package does not have, and its caller expands the ancestors and focuses the item. The number input app's pages hold upstream's Before button, an Order form of the Quantity field (1 to 99, starting at 1, Up to 99.) with its Decrease quantity and Increase quantity buttons, the Drag to adjust scrub area and the Amount field ($1,234.50, cents, not below 0) with its buttons, Save, which shows the numbers the caller holds where upstream's submits its form, and Reset, which puts back the caller's starting values where upstream's resets its form, After and the Last action, Committed and Submitted statuses, with each option its specs open (Quantity at 5 with its increment disabled, the same read-only, empty, the wheel, disabled, read-only, negative amounts, a caller that refuses every quantity, the same with the wheel, a caller that puts 70 in place of 77, German after the index page's Deutsch button and right to left), without a field name, `required` or a controller. Its scrub page holds upstream's Before button, a Tools group with the Toolbar width scrub area, the W scrub area beside the Width field (100, 0 to 1000) and Drag width three columns deep, a Height field with its Drag height handle and its Height saves status, a disabled Depth and a read-only Length field each with a handle, After, and the Last action and Committed statuses, without the table header cell scrub area, and its kitchen-sink page holds 36 cards under one `for`: upstream's that Exact can express, without the unit, German, Arabic, required, field set, outside-the-form, required-field and controller cards, and cards for a currency on whole steps and for the grid, a controlled card with 0, 42, 5 and empty presets, a card whose format becomes a currency or a percent, small-step, percent, empty-with-a-minimum, bounded typing, new-format and clamped-commit cases of upstream's unit tests, each with a Reset button and the value and commits its caller holds. The password input app's pages hold upstream's Before button, a Sign in form of an Account group of the Email field and the Password field (At least 8 characters.) with its Show password toggle, Sign in and Reset, Reveal with controller, which shows and hides the password from outside as upstream's controller does, After and the Last action status, and hides the password as `exactPage()` reports the page going into the back-forward cache, at each option its specs open (shown at first, disabled, read-only, new-password, refused changes and right to left), without Caps Lock and form submission, and its kitchen-sink page holds the ten cards Exact can express under one `for`, without the form, disabled field, controller, Caps Lock and span-toggle cards. The meter app's page holds upstream's Before button, the Storage, Requests, Disk and Score meters, Fill and Reset, the same page right to left, and a line of `meterPercent` and `meterText` answers; Disk shows the caller's `128 GB` where upstream formats a gigabyte unit. The slider app's page holds upstream's Before button, the Volume slider (50, 0 to 100, How loud the room is.) and the Price range (20 to 80, its thumbs Minimum price and Maximum price), each in a column 200 px wide, as upstream's tracks are, Save, which shows the numbers the caller holds where upstream's submits its form, Reset, which puts back the caller's starting values, After and the Last action, Committed and Submitted statuses, with each option its specs open (Volume at 99, prices at 49 and 51, both at 50, five steps apart, Volume at 150 and prices of 120 and 20, out of the bounds and of order, a caller that refuses Volume, euros, vertical, disabled, read-only, right to left and right to left vertically), without a field name, a controller, a page locale or the unit format of its percent option; its checks drag by a share of the track's length, so they hold whatever the track's size, and more pages hold Volume and Price inside a pressable card, a Volume its caller removes at 70, one its caller makes read-only at 60, and a Share slider and a Spread range on percent steps of 0.001. A WebKit check holds the page's geometry code with a route, so a press lands before Exact can read the track. Its kitchen-sink page holds the 22 cards Exact can express under one `for`, without the custom, no-name, unit, function, locale, field set, outside, field, controller and transformed cards; every card's caller holds its value, so the controlled cards are the plain ones. The segmented control app's page holds upstream's Before button, the View control of List, Grid, a disabled Board and Calendar, After, Show calendar, which checks Calendar from outside as upstream's controller does, Turn, which changes its orientation, Save, Reset and the Last action and Submitted statuses, at each option its specs open (Grid, nothing checked, a caller that refuses Grid, vertical, disabled, read-only, without `loop` and right to left), a page of an item valued `grid / list`, whose ID needs encoding, and its kitchen-sink page seven cards under one `for`. The rating app's page holds upstream's Before button, the Quality rating at 3, After, the Value for money rating of half stars that a press on the checked one clears, the read-only Average of 4.2, Save, Reset, Rate five, which sets 5 from outside as upstream's controller does, and the Last action and Submitted statuses, disabled, with a caller that refuses 4 and right to left, and a line of `ratingItemValues` and `ratingScores` answers. The number app's examples page shows the values each upstream assertion of the number functions reads, with buttons that switch the app's locale to English, German, French, Swiss German, Austrian German, Egyptian Arabic and Persian through the app's empty string tables. The driver's Chromium window is 420 px wide, so the check of a popover on the right side first sets upstream's 1280 by 720 viewport through `Emulation.setDeviceMetricsOverride`. The avatar page holds upstream's five avatars, Ada, Grace, Alan, Katherine and Hedy, with buttons that change, remove, restore and break the first one's source; Grace's source is a file that is not an image, so it fails without a 404 in the console, and a check holds every image it reads while loading rather than timing the load: in Chromium a per-URL latency rule (`Network.emulateNetworkConditionsByRule`) of 600 s holds it until the check clears the rules, and in WebKit a route holds the next source until the check has read the page. The Chromium checks wait for each image by the `load` or `error` event its current source has fired since the check's last input, heard by a capture listener on the document before the component's own handler, wait for a colour by polling the drawn pixel, and before reading a held image poll until its source is set and still incomplete, each poll giving up once 5 s of real time have passed after a probe that did not match (`until`, which accepts a match its last probe made even if that probe ended past 5 s); they read the kept picture three times, 200 ms of real time apart, while the next source is held, which load can only lengthen. A second avatar page holds upstream's five avatars with Katherine as an `AvatarDelayed` of 600 ms whose image the same per-URL latency rule keeps loading, as upstream's slow route does (`HoverAndImages` in the [Exact knowledge](../knowledge/exact.md)), and the kitchen sink's fallback-delay cards: a failing image with a delay of 0, 300 and 1000 ms, a fast image with 1000 ms and an image given after the delay with 300 ms. The tooltip pages hold upstream's Save button, Formatting toolbar, Profile popover with its Help button and About billing info button, an icon `Button` named Rename session and, on one page, the aria-disabled Publish button, at each delay, close delay, side and option their specs ask for, with the shared tooltip state written out for the checks to read; two of them, at 100 and 2000 ms, add buttons outside the screen that remove it and its `TooltipGroup` 300 ms after a press, with or without resetting the state, and bring them back. The date page shows the values each upstream date assertion reads, and the date app's empty `strings/en.json` and `strings/de.json` tables let its check switch the labels to German with `setLocale("de")`, so a check that counts across the page sees only that configuration; the forms page holds the Airplane mode switch, the Plan radio group and the Email field from upstream's, without its checkboxes, in the field and radio apps, upstream's Accept the terms checkbox, with a Continue button that shows its error, and its Toppings group with the All toppings parent, without its form, Shipping field set and Newsletter, in the checkbox app, at each refused change its specs open, and the Wi-Fi and Airplane mode switches in the switch app; the textarea app's form page holds upstream's Bio field, with buttons that write and clear its text, stop and restart its resizing and give it the enter shortcut later, at each shortcut its specs open, and its kitchen-sink page the five textarea cards; the dialog patterns and menu cases pages hold only the menus and dialogs their ported cases use, the select pages hold upstream's Before and After buttons and Fruit select, with no value, Banana, the disabled Grape or Banana disabled at first or a caller that refuses every change, without its form, Clear button and controller, and beside it buttons that set Mango and clear the value and a Role select in a field whose Continue button shows its error, and the menu page lacks upstream's Share submenu; the tabs pages hold upstream's Settings tabs, with a field in the Password panel, in each configuration their specs open (manual activation, vertical, right to left, a refused change, no default), and the toast pages hold upstream's buttons and dialog, with a button for each toast a spec shows through `window.showToast`, and the region at each duration, visible count, placement and shortcut their specs ask for, with buttons that remove the region 300 ms after a press and bring it back; the toast checks advance the driver's clock where upstream waits, and stand the driver's `prefer has-focus` and `prefer visibility-state` in for the window and page events upstream dispatches; the form kitchen-sink page has a card for 19 of upstream's 29 text-field variants, and its check fills each editable one and fails on any console error or uncaught exception in its own session. In every app, shard and `--grep` run, a Chromium check whose own session logged a console error or an uncaught exception, or whose driver journal records an action that a trap refused (`refused action: Trap(`), fails, however its steps went; the sessions of Exact's `test web` are not read. `together`'s last check drives its first page once more and fails on any error the driver recorded in any check's session of its run, after the other Chromium checks of every shard and every `--grep` run that selects one. `test:web` runs both kinds.

[compatibility.json](compatibility.json) pins both upstream revisions. For each implemented component, named helper (`helpers`) and core entry point (`entries`, keyed as upstream's package exports name it, such as `./date`) it lists `tests`, the web tests and accessibility checks that exercise it, its `implementation`, the .contract file that holds it, or for a helper or entry point that Exact gives itself its `recipe`, the anchor of the section of this README that shows the Exact way, or for a helper or entry point that is neither its `gap`, the anchor of the section of this README whose "Not implemented in" list names what is missing, with any `tests` that cover part of it, and `upstream`, which maps each of its upstream test cases, by file and title, to one of these:

- some of those tests;
- a partial, for a case the tests cover only in part: `{ "tests": [...] }` with a `"gap"`, an `"inapplicable"` or both, where each is one reason string or a non-empty list of reason strings, written without the `gap: ` or `inapplicable: ` prefix, for example `{ "tests": [...], "gap": ["a controller", "cancelable changes"], "inapplicable": "its Reset press needs a form element" }`;
- `gap: <what>`, behavior this package does not implement, where `<what>` is a bullet of its "Not implemented in" list in this README: a component's list is named after its Contract component, a helper's after upstream's helper (`announce`) and an entry point's after upstream's package name (`@ui-sdk/core/date`);
- `inapplicable: <why>`, a case Exact web cannot express, such as a form, a JavaScript-only API, or a check the Exact driver cannot make;
- `unrelated: <why>`, a case the rule below selects that is about something else.

A case maps to tests alone only when each assertion it makes, every `expect`, snapshot line or count, has a step in those tests that fails when the assertion regresses. Otherwise it is a partial whose gaps and inapplicable reasons account for every assertion no step catches, and a case none of whose assertions a step catches maps to its main reason. A driving action the package cannot reproduce, such as an awaitable `confirm()`, counts as an assertion for this rule.

[upstream-inventory.json](upstream-inventory.json) holds every test case in upstream's `tests/specs` and `packages/core/test`, nested folders included, grouped by file. Each case is named by its title, with describe titles joined by ` › `; `.each` tables and `for … of` loops are expanded with their values, and the ` @enhancement` runner tag is dropped. A loop key `" "` reads as `Space`. Upstream's docs read titles the same way. It also holds the cases of each `tests/docs/<component>.spec.ts` named after an upstream component, the tests of upstream's documentation site, with the cases its `testExamples` helper declares, `every <component> example works in <framework>` for each framework that helper lists; no rule below selects them, so every implemented component that has such a file maps its docs cases by naming them in its `include`; the mappings of the components ported before docs tests joined the inventory were made by an agent's review on 2026-11-27, an inference awaiting the author's review, each naming as a gap only a difference that one of the case's upstream assertions checks. The other docs tests in `tests/docs/` and the framework adapter tests in `packages/react`, `packages/svelte` and the other adapters are excluded. The reader parses files with the TypeScript compiler API and evaluates only literals, constants and simple helpers; it never runs upstream code. An unresolvable title or table, a duplicate title or a file with no cases fails the refresh.

The inventory also records what each case uses. A core case is a list of components: those whose imports from `src/components/` its body, the local helpers it calls and its `.each` or loop rows reach, where a `find` or `filter` on a table with a literal predicate reaches only the entries it picks. A spec case is `{ "fixtures": [...], "names": [...] }`. `fixtures` lists the playground fixtures it opens through `open("<fixture>")` or a `?fixture=` URL in the test or the helpers it calls, else those the file opens; a URL template is read up to its first span the reader cannot resolve. `names` lists components its code names in string literals: a `ui-<name>` tag, or a multi-word name written whole or without hyphens, such as `alertdialog`. An `open()` or `fixture=` the reader cannot resolve fails the refresh. For each fixture the inventory records `components`, those its files import from `@ui-sdk/<adapter>/<name>`, and `variants`, those its variant objects (objects with a string `id`) name: an `id` equal to the name, starting with `<name>-` or ending with `-<name>`; a property named after the component in camelCase set to `true`, such as `field: true`; or a `section` that reads as the name or starts with it as a whole word, so "Toggle Group" names Toggle.

A component's cases are those in its own files (`tests/specs/<name>.spec.ts`, `tests/specs/<name>.<topic>.spec.ts` or `packages/core/test/<name>.test.ts`) or topic files (`tests/specs/<other>.<name>.spec.ts`), and those that use it. A core case uses the components it lists. A spec case uses its fixtures' components and its names, narrowed when the fixtures hold more than one component:

1. A kitchen-sink fixture keeps the file's own component, the components its variants name that its files also import, and the case's names; if none, all its components.
2. Any other fixture keeps the file's own component, those whose name a describe title or the title mentions (camelCase and hyphens read as spaces) and the case's names.
3. If that keeps none, the component the fixture is named after, else all of them.

A core case also records `units`, the named helpers and core entry points it reaches: a name its body, the local helpers it calls or its `.each` or loop rows use, imported from `packages/core/src`, counts for the helper of that name, and for an entry point when the entry point's module exports that name and the import comes from that module or from the module it re-exports the name from. Every entry point CATALOG.md lists under other core package entry points counts, `./renderer` and `./testing` included, except the package's main entry `.`, whose names are the helpers and components, `./internal/*` and `./web.css`; a name an entry point re-exports from a path the reader cannot resolve, such as `#dev`, does not count for it. A dynamic `import()` with a string-literal specifier inside the case's body or a local helper it calls counts for the names its result is destructured into, as in `const { attrs, bind } = await import("../src/foundation/kernel/part")`; one at module scope counts for nothing, nor does one with any other specifier, or whose result is kept whole, as in `const exported = await import(…)`, counts for nothing. A helper's or entry point's cases are the core cases whose `units` name it.

A component's, helper's or entry point's `include` list in compatibility.json adds cases usage cannot attribute, such as an alert dialog built by a preset in another module; each must exist in the inventory and must not already be selected.

Before implementing a component, read its cases. Port every case that applies to Exact web and is in scope as a named test, and map the rest. Mark a case inapplicable only when Exact or its driver cannot express it, never because porting it is work.

`catalog:check`, which the pre-push Bazel test also runs offline, applies the rule to the checked-in inventory. It fails when an implemented component, helper or entry point leaves a selected case unmapped, maps a case the rule does not select, lists an `include` the inventory lacks or usage already selects, names a test missing from `tests` or from every app's test files, names a recipe or a gap that is no section of this README, or a recipe or a gap for a component or beside an implementation, gives a reason without its prefix, or names a gap that is not a bullet of its list in this README. It also fails when two tests or checks in any of the apps share a name, when an app under `test/` lacks `app.contract`, when package.json `exports` is not `.` for index.contract and one subpath for each other .contract file, or when an app or a .contract file imports anything other than `exact-ui-sdk`, its exports or this package's .contract files. It also regenerates, in memory, the catalog and [web_test_inputs.bzl](web_test_inputs.bzl), the pinned Exact commit and each app's .contract files that the Bazel browser tests declare, and compares them with CATALOG.md and that file. The offline check trusts the checked-in inventory; `catalog:check` with the clone's path is the authority, because it reads upstream again and fails when the inventory differs. After a local coverage change, a change to what an app or a .contract file imports, or a new pin, run these in this directory:

```sh
pnpm run catalog:update
pnpm run catalog:check
```

To refresh or verify the upstream inventory, pass a local clone of `vercel-labs/ui` containing the pinned commit:

```sh
pnpm run catalog:update /path/to/vercel-labs-ui
pnpm run catalog:check /path/to/vercel-labs-ui
```

`firstDayOfWeek`'s corpus, [test/date/week-corpus.json](test/date/week-corpus.json), comes from the same clone, through upstream's `week.ts` run in Node; regenerate it, or check that it still matches, with:

```sh
pnpm run week:update /path/to/vercel-labs-ui
pnpm run week:check /path/to/vercel-labs-ui
```

The tooltip corpus, [test/tooltip/tooltip-corpus.json](test/tooltip/tooltip-corpus.json), comes from the same clone too: `tooltip-corpus.mjs` extracts `packages/core` at the pinned revision with `git archive`, loads upstream's `tooltip` primitive in Node through a loader hook that transpiles its TypeScript with this package's `typescript`, and drives it under a fake clock. Regenerate it, or check that it still matches, with:

```sh
pnpm run tooltip:update /path/to/vercel-labs-ui
pnpm run tooltip:check /path/to/vercel-labs-ui
```

The checkbox corpus, [test/checkbox/checkbox-corpus.json](test/checkbox/checkbox-corpus.json), comes from the same clone the same way: `checkbox-corpus.mjs` loads upstream's `checkboxGroup` and `checkbox` primitives in Node and answers 300 generated presses, each an option's press or the parent's, on a group of one to six options in a random order, starting from a value that may hold values no option has, with some options disabled, recording the value the group then holds, whether it reported a change, and `groupChecked` of that value. The checkbox app's corpus page computes each answer with `checkboxToggle`, `checkboxPress` and `checkboxState`, and its check compares every one. Regenerate it, or check that it still matches, with:

```sh
pnpm run checkbox:update /path/to/vercel-labs-ui
pnpm run checkbox:check /path/to/vercel-labs-ui
```

The progress corpus, [test/progress/progress-corpus.json](test/progress/progress-corpus.json), comes from the same clone the same way: `progress-corpus.mjs` loads upstream's `progress` primitive in Node and reads 300 generated bars, each with a value that is absent, at a bound, a whole number or a number with up to three decimals, often outside its bounds, a minimum and a maximum that may lie below it, and, for some, a format function that returns a fixed text and a fixed value label, recording `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and `aria-valuetext` or their absence, the indicator's width, the Value part's text and the status. Upstream formats in `en-US` there, as Exact formats in an app with no string tables. The progress app's corpus page renders one `Progress` for each, with the format as `text` and the value label as `valueLabel`, and `progressStatus` beside it, and its check reads every attribute, width and text from the page and compares them. Regenerate it, or check that it still matches, with:

```sh
pnpm run progress:update /path/to/vercel-labs-ui
pnpm run progress:check /path/to/vercel-labs-ui
```

The meter corpus, [test/meter/meter-corpus.json](test/meter/meter-corpus.json), comes from the same clone the same way: `meter-corpus.mjs` loads upstream's `meter` primitive in Node and reads 300 generated meters, each with a value that is `NaN`, at a bound, a whole number or a number with up to three decimals, often outside its bounds, a minimum and a maximum that may lie below it, and, for some, a format function that returns a fixed text and a fixed value label, recording `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and `aria-valuetext`, the indicator's width, the Value part's text and the percentage the root's state gives. The meter app's corpus page renders one `Meter` for each, with the format as `text` and the value label as `valueLabel`, and `meterPercent` beside it, and its check reads every attribute, width and text from the page and compares them. Regenerate it, or check that it still matches, with:

```sh
pnpm run meter:update /path/to/vercel-labs-ui
pnpm run meter:check /path/to/vercel-labs-ui
```

The number corpus, [test/number/number-corpus.json](test/number/number-corpus.json), comes from the same clone the same way: `number-corpus.mjs` loads upstream's number functions in Node, `parseNumber`, `isPartialNumber`, `formatNumber` with `displayOptions`, `decimalsOf`, `roundTo`, `snapToStep`, `stepValue`, `maxOnGrid`, `wrap`, `stepBy`, `fractionOf`, `valueAt` and `stepFromKey`, and records 2,997 answers: in each of `en-US`, `de-DE`, `fr-FR` and `de-AT`, 120 readings of text, 60 of partial text with or without negatives and 80 formatted values, for decimals, percents and the 24 currencies on steps from 0.0001 to 5, and for each currency four values formatted, read back and half typed, the text made by formatting generated values in that locale and changing them, with symbols stripped, spaces around, full-width digits, each of the five other minus signs, bidirectional marks and the Arabic letter mark, parentheses, a sign last or a plus first, a letter added, a point added, separators removed, half the text cut off, or a fixed set of short texts; and, locale-free, decimals, rounding, halfway cases such as 0.00035 to four places included, snapping, steps, the top of the grid, wraps, moves by key and by step, fractions, positions and keys, over generated values, bounds that may be absent and steps that may be 0. The number app's corpus page answers each row with the function of the same name in the app's locale, `en`, `de`, `fr` or `de-AT` through the app's empty string tables, which Exact formats as CLDR's `en-US`, `de-DE`, `fr-FR` and `de-AT` forms, and its check compares every answer, and a WebKit check the English ones. Regenerate it, or check that it still matches, with:

```sh
pnpm run number:update /path/to/vercel-labs-ui
pnpm run number:check /path/to/vercel-labs-ui
```

The collapsible corpus, [test/collapsible/collapsible-corpus.json](test/collapsible/collapsible-corpus.json), comes from the same clone the same way: `collapsible-corpus.mjs` drives upstream's `collapsible` primitive in Node, controlled, over each of the 48 combinations of starting open or closed, disabled or not, its panel kept mounted or not, a caller that accepts or refuses every change, and no, one or two presses on its trigger, mounting and unmounting the panel through the primitive's own `registerPanel` as its panel part comes and goes and ending each exit at once, since nothing animates. It records the changes the collapsible reported, the trigger's `aria-expanded`, whether its `aria-controls` names the panel, whether it is `aria-disabled`, and whether the panel is in the page and shown. The collapsible app's corpus page renders one `Collapsible` for each, whose caller keeps its own state, and its check presses each trigger as many times and compares what the page then holds; it reads an empty `aria-controls` as naming nothing and `aria-disabled="false"` as not disabled, which are the recorded gaps where upstream leaves them out. Regenerate it, or check that it still matches, with:

```sh
pnpm run collapsible:update /path/to/vercel-labs-ui
pnpm run collapsible:check /path/to/vercel-labs-ui
```

The popover corpus, [test/popover/popover-corpus.json](test/popover/popover-corpus.json), comes from the same clone the same way: `popover-corpus.mjs` drives upstream's `popover` primitive in Node over every sequence of up to four presses on its trigger and its Close part, with the trigger enabled and disabled, 62 in all, pressing Close only while the popover is open, since a closed one has none to press, and records the changes it reported, the trigger's `aria-expanded`, whether its `aria-controls` names the content, whether it is disabled, and whether the content is shown. The popover app's corpus page renders one `Popover` for each, whose caller records each change it hears, and its check clicks each trigger and Close in turn and compares what the page then holds, except that the trigger's `aria-controls` names the content in every row, where upstream names it exactly while the content is shown, which the check also requires of the recorded answers. Escape and a press outside reach upstream's popup layer only through the page, which this Node run has none of, so the web tests cover them. Regenerate it, or check that it still matches, with:

```sh
pnpm run popover:update /path/to/vercel-labs-ui
pnpm run popover:check /path/to/vercel-labs-ui
```

The listbox corpus, [test/listbox/listbox-corpus.json](test/listbox/listbox-corpus.json), comes from the same clone the same way: `listbox-corpus.mjs` drives upstream's `listbox` primitive in Node, controlled and with its options as data, over 700 generated sequences of two to nine events on lists of three to twelve options, some disabled and some whose values hold a space, single or multiple, automatic or manual, vertical, horizontal or right to left, looping or not, deselectable or not, disabled or not, with virtual focus or without, and with a caller that accepts or refuses every change. The events are Tab into the list, focus leaving it, the pointer over an option, a press by mouse, touch or no pointer, with Shift or Control held or neither, and keys: the arrows of both axes, Home, End, PageUp, PageDown, Space, Enter, Escape, Tab, letters and a digit, with Shift, Control, Command or Alt held or none, up to 699 ms apart on a fake clock; the last 100 sequences type letters quickly and repeat them, for typeahead. It stands in for the browser where upstream relies on one: in a list without virtual focus a key that moves the highlight, and a press, focus the option, as the browser's focus does for upstream, and the right-to-left rows read their direction from a stand-in `getComputedStyle`. After each event it records the value the list reported, the highlighted option, the option that holds the Tab stop, whether the key's default was prevented and each value `onHighlight` reported, with its index. The listbox app's corpus page folds the same events through the steps `Listbox` runs, `listboxKey`, `listboxPress` and the focus and pointer steps beside them, and again through `VirtualizedListbox`'s own, `virtualListboxKey`, `virtualListboxPress` and theirs, which build the index its stages build, and its check compares every step of both, the highlight each reports from the option it reveals. After the 700 generated sequences the corpus holds upstream's case of typing from a disabled option, Apple, a disabled Avocado, Banana and Apricot, where `a` from Avocado finds Apricot. Regenerate it, or check that it still matches, with:

```sh
pnpm run listbox:update /path/to/vercel-labs-ui
pnpm run listbox:check /path/to/vercel-labs-ui
```

The combobox and autocomplete corpora, [test/combobox/combobox-corpus.json](test/combobox/combobox-corpus.json) and [test/autocomplete/autocomplete-corpus.json](test/autocomplete/autocomplete-corpus.json), come from the same clone the same way: `combobox-corpus.mjs` drives upstream's `combobox` primitive in Node, with a controlled value, over 500 sequences of two to ten events on lists of three to twenty options, so PageDown and PageUp move a whole page, some disabled and some with keywords, single or multiple, `contains` or `startsWith`, looping or not, with `keepQuery`, each `autoHighlight` and a `maxSelected` of 0 to 2, and a caller that accepts every change or refuses it, a single one by canceling, which keeps the kept value's label in the input as this package's does, and a multiple one by keeping its value, which empties the text after a choice as this package's does; and its `autocomplete` primitive, uncontrolled, over 400 such sequences, with `autoHighlight`, `inlineComplete`, `openOnFocus` and `submitOnSelect` on or off. The events are typed text, generated from the text before, a deleted letter, an option's label or its first letters, a keyword or text that matches nothing; keys, the arrows, PageUp, PageDown, Enter, Escape, Tab, Backspace, ArrowRight and End, some with Alt, Command or Shift; a press on and the mouse over an option the list shows; focus leaving; Clear; the trigger; a press on the field and, for the autocomplete, focus arriving. It stands in for the page where upstream relies on one: Escape closes an open list as upstream's popup layer does, an opening calls the primitive's `initialFocus` as its popup does once it shows, and an autocomplete's typed text arrives in a stand-in field with the caret at its end, whose selection the completion sets. After each event it records the value the combobox reported, its text, whether the list is open, the highlighted option, the options shown and the calls of `onValueChange`, `onQueryChange` and `onOpenChange` in their order, leaving out a refusing single caller's `onQueryChange`, which hears what upstream's cancel leaves while this package reports the label it asked for, and for the autocomplete also the text that filters, the selection a typed completion set and the text submitted. Each app's corpus page folds the same events through the functions the component's actions call, `comboboxTyped`, `comboboxKey` and those beside them, or `autocompleteTyped`, `autocompleteKey` and theirs, and its check compares every step. Upstream's autocomplete hears the mouse over a disabled suggestion in Node, where its adapters pass each suggestion's `disabled`, so the corpus leaves those out. Regenerate both, or check that they still match, with:

```sh
pnpm run combobox:update /path/to/vercel-labs-ui
pnpm run combobox:check /path/to/vercel-labs-ui
```

The command corpus, [test/command/command-corpus.json](test/command/command-corpus.json), comes from the same clone the same way, in two parts. `command-corpus.mjs` loads upstream's `fuzzyScore`, `matchRanges` and `matchSegments` in Node with the match locale set to `en-US` and records 400 answers over labels and keywords of ASCII letters, digits, spaces and the word separators, some with leading spaces, and queries made from them: prefixes, parts, scattered letters, word initials, upper case, reversed letters, blank text and text that matches nothing, in each mode. It adds 60 rows of long labels and queries of 17 to 32 of their letters in order, ten of them exactly 32, since this package's walk stops there. Its labels include `@` and `#` before a word and a label with leading spaces. It then drives upstream's `command` primitive in Node, headless, with its commands as data, over 400 sequences of two to eight events on pages of four to thirteen commands in groups and at most one section outside groups, some disabled and some with keywords, with up to two commands that open a page of two to four more, with the `fuzzy`, `contains`, `startsWith` or no filter, with `autoHighlight` and `loop` on or off: typed text, the arrows, PageDown, PageUp, Command and Alt with the arrows, Enter, Escape and Backspace in the field, and presses on the commands shown. After each event it records the highlighted command, the text, the pages, the commands shown with their groups and separators, and the calls of `onPagesChange`, `onQueryChange`, `onValueChange` and `onAction` in their order, and after a key whether its default was prevented; typed text sometimes holds 17 to 32 letters of a long label in order. The command app's corpus page answers the first part with the helpers and folds each sequence through `commandTyped`, `commandKey` and `commandPress`, one event a stage, writing the text a page change empties or puts back as the field's `setRangeText` would, and its check compares every step, reading upstream's highlight reported while a page opens with text in the field as reported once the text has emptied, as its README section says. Regenerate it, or check that it still matches, with:

```sh
pnpm run command:update /path/to/vercel-labs-ui
pnpm run command:check /path/to/vercel-labs-ui
```

The trigger menu corpus, [test/trigger-menu/trigger-menu-corpus.json](test/trigger-menu/trigger-menu-corpus.json), comes from the same clone the same way. `trigger-menu-corpus.mjs` records upstream's `findTriggerMatch` over 1,000 generated texts of words in Latin, accented Latin and CJK letters, spaces, new lines, openers, punctuation, U+FFFC, U+3000, a no-break space, an emoji and full-width triggers, many ending in a trigger and part of a word, with one to three rules of the triggers `@`, `/`, `#`, `[[`, `:`, `+` and `$` at each boundary, with or without spaces or a number of words and a short or long `maxLength`, and an offset, then the 45 examples of upstream's own tests; and its `mapDismissed` over 300 generated edits and the seven of its tests. It then drives upstream's `triggerMenu` primitive in Node with upstream's own test editor, over 400 sequences of two to eight events, with `@` listing people with or without spaces or a short `maxLength`, `/` at the start listing commands and `#` listing channels by `startsWith`, some disabled, each trigger left out at times, `autoHighlight` and `loop` on or off and an empty part or none: typed text, Backspace, a caret move, the arrows, PageDown, PageUp, Enter, Shift with Enter, Tab, Escape, Control+Space, Alt with ArrowDown, Home and End, presses on the items shown and a press outside. It stands in for the page where upstream relies on one: Escape on an open list is prevented and ends the match as dismissed through the primitive's own `levels.end`, as its popup layer's dismissal does, reached by a hook the loader adds to the primitive's `internal`, and a press outside calls its `close`. After each event it records the text, the caret, whether the list is open, the query, the highlighted item, whether a key moved the highlight, the items shown and after a key whether its default was prevented. The trigger menu app's corpus page answers each match and edit with `findTriggerMatch` and `mapDismissed`, and folds each sequence through `triggerInput`, `triggerSelected`, `triggerKey`, `triggerPress` and `triggerLeave`, writing each choice into its text as the field's `setRangeText` does and answering the field's `input` that follows, and its check compares every answer and step. Regenerate it, or check that it still matches, with:

```sh
pnpm run trigger-menu:update /path/to/vercel-labs-ui
pnpm run trigger-menu:check /path/to/vercel-labs-ui
```

The toggle, accordion and toolbar corpora, [test/toggle/toggle-corpus.json](test/toggle/toggle-corpus.json), [test/accordion/accordion-corpus.json](test/accordion/accordion-corpus.json) and [test/toolbar/toolbar-corpus.json](test/toolbar/toolbar-corpus.json), come from the same clone the same way. `toggle-corpus.mjs` drives upstream's `toggleGroup` and `toggle` primitives in Node, bound to stand-in elements from [corpus-stand.mjs](corpus-stand.mjs) that keep the focused element, fire `focus` and `blur` and order themselves as created, over 300 generated sequences of two to eight events on groups of two to six toggles, some disabled, single or multiple, deselectable or not, disabled or not, horizontal, vertical or right to left, looping or not, with a caller that accepts or refuses every change: Tab into the group, which focuses the toggle holding the Tab stop, focus leaving it, a press, which focuses the toggle first as Chromium's click does, and keys, the arrows of both axes, Home and End with Shift, Alt, Control or Command held or none, Space and Enter, which press the focused toggle when nothing prevented them, as a native button does, and a call of `setValue` with the last toggle's value, a value no toggle has and the first toggle's value, which the corpus page answers with `toggleGroupSet` from a button a script clicks, so focus stays where it was. After each event it records the value the group reported, the focused toggle, the toggle holding the Tab stop, the pressed toggles and whether the key's default was prevented. `accordion-corpus.mjs` drives upstream's `accordion` primitive in Node, controlled, over 300 sequences of one to six events: presses on triggers and on a Close button inside open panels, which calls upstream's `close` as the fixture's Done button does, and calls of upstream's `openAll`, `closeAll` and `setValue` with the last item's value and the first's, which the corpus page answers with `accordionOpenAll`, `accordionCloseAll` and `accordionSet` from buttons a script clicks, on accordions of two to six items, some disabled, single or multiple, collapsible or not, disabled or not, kept mounted or not, with a caller that accepts or refuses every change, mounting and unmounting panels through the primitive's own `registerPanel` and ending each exit at once, and records the value reported and, for each item, whether its trigger is expanded, says it is disabled and controls its panel, and whether its panel is in the page and shown. `toolbar-corpus.mjs` drives upstream's `toolbar` primitive with its button and input parts, standalone toggles and toggle groups joined to it as upstream's adapters join them, over 300 sequences of two to nine events on toolbars of buttons, toggles, text fields, links, separators, plain groups that may be disabled and single or multiple toggle groups, links being disabled only by their group or the toolbar, as upstream's have no `disabled` of their own, and toggles and links carrying a random `focusableWhenDisabled`, which neither upstream's toolbar nor this one reads for them, horizontal, vertical or right to left, looping or not, disabled or not, with a caller that accepts or refuses every change: Tab in, focus leaving, presses, which a disabled item's own capture listeners refuse as upstream's do and which leave the page without focus on an item that cannot take it, as Chromium's click does, a selection set in a focused field, and keys, which reach the item's own listeners and then the toolbar's; a key that leaves a field's caret to the browser is followed by putting the caret at the field's end, on both sides, since the stand-in elements have no caret movement of their own. After each event it records the change reported, a link followed included, which the check holds and reads with a capture listener, the focused item, the item holding the Tab stop, the pressed toggles, whether the key's default was prevented and the focused field's selection. Each app's corpus page renders one component for each sequence, under one `for`, whose caller records each change it hears, and its check drives the real component with the same clicks, DevTools keys and script focus and compares every step. Regenerate them, or check that they still match, with:

```sh
pnpm run toggle:update /path/to/vercel-labs-ui
pnpm run toggle:check /path/to/vercel-labs-ui
pnpm run accordion:update /path/to/vercel-labs-ui
pnpm run accordion:check /path/to/vercel-labs-ui
pnpm run toolbar:update /path/to/vercel-labs-ui
pnpm run toolbar:check /path/to/vercel-labs-ui
```

The tree corpus, [test/tree/tree-corpus.json](test/tree/tree-corpus.json), comes from the same clone the same way, in two parts. `tree-corpus.mjs` builds 400 random nested trees of three to 48 items up to 40 levels deep, every fifth a deep chain, some disabled and some branches with no children, and records, over each tree's outline, upstream's `visibleTreeRows` for a random set of expanded branches, `treeCheckedStates` of every item for a random checked value and strategy, `toggleTreeChecked` of a random item with some items refused, and `subtreeEnd` of every row; the tree app's corpus page answers each with the helper of the same name. It then drives upstream's `tree` primitive in Node with its items as data, controlled, its item parts bound to stand-in elements from [corpus-stand.mjs](corpus-stand.mjs) for the items that show, each ordered by its place in the outline and bound or unbound as branches open and close, under a fake clock, over 500 sequences of two to ten events on trees of three to twelve items up to ten levels deep, with no selection, one or many, checkboxes or none and each check strategy, automatic activation or manual, `expandOnPress` or not, disabled or not, focusable disabled items or not, right to left or not, a current item or none, a starting value, expanded branches and checks, and a caller that accepts or refuses every change: Tab in, which focuses the item holding the Tab stop, keys on the focused item, the arrows, Home, End, `*`, Enter, Space and letters, with Shift, Alt or Control held or none, Control with A included, presses on items with Shift or Control held or none, presses on a branch's indicator, which focus its item first as a click does, with Alt held or not, and presses on a checkbox; presses on a disabled item that cannot take focus are left out, since upstream remembers it as the Tab stop and then gives no item the stop, where this tree gives the stop to the next item that can take it. After each event it records the value, expanded branches and checks reported, the action run, the focused item, the item holding the Tab stop, whether a key's default was prevented and the items that show. The corpus page folds each sequence through the tree's own pure steps, `treeKey`, `treeActivate`, `treeIndicate` and `treeTick`, which its actions apply, one event a stage, since ten steps nested in one expression overflowed the browser's call stack, each stage handed the tree's context worked out by a call of its own, since one step that worked it out in each of its arms outgrew the compiler's `fn` budget (`FnBudget` in the [Exact knowledge](../knowledge/exact.md)). Regenerate it, or check that it still matches, with:

```sh
pnpm run tree:update /path/to/vercel-labs-ui
pnpm run tree:check /path/to/vercel-labs-ui
```

The slider corpus, [test/slider/slider-corpus.json](test/slider/slider-corpus.json), comes from the same clone the same way: `slider-corpus.mjs` loads upstream's slider values, `slider` primitive and `settings` in Node and records 1,067 answers over generated ranges, from 0 to 1000 by tens down to steps of 1e-10, bounds such as 1e-9 to 2e-6 that print with exponents included, with large steps and minimum distances, and sorted values of one to four thumbs, some stacked: where each thumb may go, a thumb moved to a target, the target and the move each key asks for, with Shift, right to left and vertical, a press and up to four moves of a gesture through the primitive's own `begin` and `move`, on the track or on a thumb, giving the values and the active thumb after each, the same for one thumb, giving its value after each, positions as percentages, a point's fraction along a box and the value there, sorted values, and the value text of decimals, percents, US dollars, euros and yen on steps from 1e-10 to 5; then the examples upstream's own unit tests assert. The slider app's corpus page answers each with `sliderThumbBounds`, `sliderMove`, `sliderKey`, `sliderGrab` and `sliderDragTo`, `sliderHoldAt` and `sliderHoldTo`, `sliderPress`, `sliderForDirection`, `sliderPercent`, `sliderFraction`, `sliderValueAt`, `sliderNormal` and `formatNumberText`, and its check compares every answer, and also requires that upstream's move never changes the target a key gives a single thumb, which Slider uses without snapping it again. Regenerate it, or check that it still matches, with:

```sh
pnpm run slider:update /path/to/vercel-labs-ui
pnpm run slider:check /path/to/vercel-labs-ui
```

The segmented control and rating corpora, [test/segmented-control/segmented-control-corpus.json](test/segmented-control/segmented-control-corpus.json) and [test/rating/rating-corpus.json](test/rating/rating-corpus.json), come from the same clone the same way. `segmented-control-corpus.mjs` drives upstream's `segmentedControl` primitive in Node, controlled, its items bound to stand-in elements from [corpus-stand.mjs](corpus-stand.mjs), over 300 generated sequences of two to eight events on controls of two to six items, some disabled, disabled or read-only or neither, vertical or right to left, looping or not, with a caller that accepts or refuses every change: Tab into the control, focus leaving it, a press on an enabled item, which focuses it first as a click does unless the control is disabled, and keys, the arrows of both axes, Home and End with Shift, Alt, Control or Command held or none, and Space and Enter, which press the focused item when nothing prevented them, as a native button does. `rating-corpus.mjs` drives upstream's `rating` primitive the same way over 300 sequences on ratings of one to seven stars by whole, half or quarter steps, starting with no score, a score or one between scores, deselectable or not, disabled or not, right to left or not and looping or not, adding the pointer over a radio, which previews it through the primitive's own `highlight` as its pointer handler does, and the pointer leaving the rating; a press moves the pointer over its radio first, as a mouse does. Both scripts define `HTMLButtonElement` for the stand-ins, so the primitives take them for native buttons. After each event they record the value reported, the focused item, the item holding the Tab stop, the checked item and whether the key's default was prevented, and the rating also how full each star is. Each app's corpus page renders one component for each sequence under one `for`, and its check drives it with clicks, the pointer, DevTools keys and script focus, sending a key only while focus is in that row, puts the row back in view and the pointer back over its radio after each event, as upstream's run keeps them, and compares every step; the segmented control's check expects Shift with an arrow prevented, where upstream leaves it to the browser, as its README section says. Regenerate them, or check that they still match, with:

```sh
pnpm run segmented-control:update /path/to/vercel-labs-ui
pnpm run segmented-control:check /path/to/vercel-labs-ui
pnpm run rating:update /path/to/vercel-labs-ui
pnpm run rating:check /path/to/vercel-labs-ui
```

The pagination, timeline and navigation menu corpora, [test/pagination/pagination-corpus.json](test/pagination/pagination-corpus.json), [test/timeline/timeline-corpus.json](test/timeline/timeline-corpus.json) and [test/navigation-menu/navigation-menu-corpus.json](test/navigation-menu/navigation-menu-corpus.json), come from the same clone the same way, as [Page through results](#page-through-results), [Show a sequence of events](#show-a-sequence-of-events) and [Navigate a site from a menu of links](#navigate-a-site-from-a-menu-of-links) say. Regenerate them, or check that they still match, with:

```sh
pnpm run pagination:update /path/to/vercel-labs-ui
pnpm run pagination:check /path/to/vercel-labs-ui
pnpm run timeline:update /path/to/vercel-labs-ui
pnpm run timeline:check /path/to/vercel-labs-ui
pnpm run navigation-menu:update /path/to/vercel-labs-ui
pnpm run navigation-menu:check /path/to/vercel-labs-ui
```

The calendar, date input and date picker corpora, [test/calendar/calendar-corpus.json](test/calendar/calendar-corpus.json), [test/time-input/date-input-corpus.json](test/time-input/date-input-corpus.json) and [test/date-picker/date-picker-corpus.json](test/date-picker/date-picker-corpus.json), come from the same clone the same way, as [Pick a date from a calendar](#pick-a-date-from-a-calendar), [Type a date](#type-a-date) and [Pick a date in a field](#pick-a-date-in-a-field) say. Regenerate them, or check that they still match, with:

```sh
pnpm run calendar:update /path/to/vercel-labs-ui
pnpm run calendar:check /path/to/vercel-labs-ui
pnpm run date-input:update /path/to/vercel-labs-ui
pnpm run date-input:check /path/to/vercel-labs-ui
pnpm run date-picker:update /path/to/vercel-labs-ui
pnpm run date-picker:check /path/to/vercel-labs-ui
```

The token input corpus, [test/token-input/token-input-corpus.json](test/token-input/token-input-corpus.json), comes from the same clone the same way: `token-input-corpus.mjs` loads upstream's `toText`, `fromText`, `toLabel`, `normalizeValue`, `tokenAt` and `wordBoundary` from `token-input-model.ts` in Node and records 4,983 distinct cases. 641 are values, each written with `toText` and read with `toLabel`: the three values of upstream's own codec tests and a token after 200 backslashes; 25 values with runs of zero to 24 backslashes beside a token; 609 distinct random values of zero to five pieces from 1,500 draws over the alphabet and the types of upstream's round-trip test, `a`, `b`, a space, a new line, brackets, parentheses, `@`, a backslash, `:`, `é`, `山`, `[@` and `\[@`, with the types `mention`, `file`, `skill-run` and `a_b`; and three values of 10, 40 and 120 tokens whose values often hold `[@`. 1,834 are texts, each read with `fromText` and written back with `toText` and `toLabel`: the three malformed or look-alike texts of upstream's tests and 17 of our own, among them empty, unclosed and misplaced links and links whose values hold `[@`; 50 texts with runs of zero to 24 backslashes before a link; the 608 distinct codec texts of the random values; 1,153 distinct random texts from 1,500 draws of one to 14 pieces among `[@`, `](`, brackets, parentheses, single and double backslashes, `:`, type-like words, letters, a space, a new line, `é`, `山`, an emoji and whole links; and the codec texts of the three long values, the longest with 160 `[@`. 2,508 are word deletions, each a value's codec text and a caret in it with a direction, answered with the source range upstream removes there: the token beside the caret when there is one, else the range to `wordBoundary`'s offset, or nothing; they take every caret position, both ways, in six values of our own, upstream's `one `, a mention and `two three` among them, and in 160 random values of one to five pieces, text drawn from letters, `é`, `山`, an emoji, punctuation, Markdown's `*`, a backtick and `#`, spaces, a tab, line breaks, a vertical tab, a no-break space, an ideographic space, a hair space, the line separator and the byte order mark, and tokens of the types `file`, `mention` and `skill`. The token input app's corpus page answers each with `tokenInputToText`, `tokenInputToLabel` and `tokenInputFromText`, or with `tokenInputWordSpan` over the text's tokens, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run token-input:update /path/to/vercel-labs-ui
pnpm run token-input:check /path/to/vercel-labs-ui
```

The resizable corpus, [test/resizable/resizable-corpus.json](test/resizable/resizable-corpus.json), comes from the same clone the same way: `resizable-corpus.mjs` loads upstream's `resizable-layout.ts` functions and its `resizable` primitive in Node and records 5,658 distinct answers, none repeated, over generated groups of one to seven panels whose bounds can all hold, with sizes in percent, pixels and rem, minimums, maximums, collapsed sizes and defaults, up to three collapsible panels and, for the moves, disabled handles: 162 sizes as percentages of spaces from 0 to 1,200 px at root font sizes of 13.5, 16 and 20 px, upstream's own examples among them, 202 panels' bounds, 224 fitted and 219 starting layouts, 79 layouts carried when panels come and go, 1,782 moves of a handle, among them upstream's own examples, moves by up to 100% either way at the pointer's and the keys' thresholds, ten moves of four panels at 25% whose middle two collapse at a 15% minimum, and in all 884 moves that change three panels or more, 106 that collapse or open three panels and 354 that collapse or open two, 857 handles' bounds and 857 toggle targets, 900 panels resized toward a size, 56 keys in both orientations and directions with and without Shift, and 320 sequences of three to eight events on upstream's primitive (keys with Enter among them, double-clicks, presses with drags released or cancelled by Escape, measurements of a new space, and collapsing, expanding, resizing and setting the layout from outside), giving the layout it starts at and each change and completion with its reason; right-to-left keys go to upstream's primitive as their left-to-right mirror, since it reads the direction from the browser. The resizable app's corpus page answers each with `resizablePercent`, `resizableBoundsOf`, `resizableFit`, `resizableInitial`, `resizableCarry`, `resizableMove`, `resizableHandleView`, `resizableToggleTarget`, `resizableToward` and `resizableKeyPick`, and replays each sequence through the functions the handles' and the group's actions call (`resizableToggleView`, `resizableKeyPick`, `resizableMove`, `resizableDragDelta`, `resizableRequest`, `resizableMeasure`, `resizableFit` and the caller's `resizableCollapse`, `resizableExpand`, `resizableResize` and `resizableSetLayout`), and its check compares every number within 1e-7. Regenerate it, or check that it still matches, with:

```sh
pnpm run resizable:update /path/to/vercel-labs-ui
pnpm run resizable:check /path/to/vercel-labs-ui
```

The scroll area corpus, [test/scroll-area/scroll-area-corpus.json](test/scroll-area/scroll-area-corpus.json), comes from the same clone the same way: `scroll-area-corpus.mjs` loads upstream's `scroll-area-model.ts` in Node and records 3,765 answers over generated viewports whose client lengths run from 0 to 900 px, some fractional, and whose content reaches up to 20,000 px past them or not at all, at positions on the range, fractional, at either end or up to 80 px past them as a rubber band gives, on tracks of 0, a negative length or 1 to 900 px: 900 thumb lengths and offsets of `thumbGeometry`, 500 edges of `edgesOf`, 600 drag targets of `draggedPosition`, 400 track points of `positionAt`, 400 page directions of `pageDirection` at points on, just inside and just outside the thumb, 265 page lengths of `pageLength`, 200 wheel deltas of `wheelPixels` in pixels, lines and pages, every combination of `scrollbarShown`'s four types and four signals, 184 answers of `followsEnd`, `scrollsTowardStart` for twelve keys with and without Shift and while editing, every `mainAxis` and 200 answers of `overflows`. The scroll area app's corpus page answers each with `scrollAreaThumb`, `scrollAreaEdges`, `scrollAreaDragged`, `scrollAreaPositionAt`, `scrollAreaPageDirection`, `scrollAreaPage`, `scrollAreaWheel`, `scrollAreaShown`, `scrollAreaFollows`, `scrollAreaTowardStart`, `scrollAreaMainAxis` and `scrollAreaOverflows`, and its check compares every answer, numbers rounded to six decimals. Regenerate it, or check that it still matches, with:

```sh
pnpm run scroll-area:update /path/to/vercel-labs-ui
pnpm run scroll-area:check /path/to/vercel-labs-ui
```

The file input corpus, [test/file-input/file-input-corpus.json](test/file-input/file-input-corpus.json), comes from the same clone the same way: `file-input-corpus.mjs` loads upstream's `fileInput` primitive and its file rules in Node and records 3,000 distinct cases: 1,500 batches of one to seven files, a file the list already holds or the same file twice among them, received by `addFiles` with a picker, drop or paste reason into a list of up to three files under generated rules, an `accept` of types, wildcards and extensions in mixed case and spacing, with or without `multiple`, `maxFiles`, `maxSize` and `minSize`, each file named with a stem and a common or unknown extension and typed by its extension, with no type, a parameter, an upper-case type or a type the extension does not name, recording the value it then holds and each `onValueChange` and `onReject` with what they carry; 200 removals by `removeFile`; 300 changes `describeChange` words; 400 sizes `formatFileSize` writes in en-US, a fixed set at the unit boundaries and generated ones; and 600 files `acceptsFile` judges against generated `accept` lists. The file input app's corpus page answers each with `fileInputReceive`, `fileInputRemove`, `fileInputAnnouncement`, `fileInputSize` and `fileInputAccepts`, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run file-input:update /path/to/vercel-labs-ui
pnpm run file-input:check /path/to/vercel-labs-ui
```

The color picker corpus, [test/color-picker/color-picker-corpus.json](test/color-picker/color-picker-corpus.json), comes from the same clone the same way: `color-picker-corpus.mjs` loads upstream's colour functions and its `colorPicker` primitive in Node, with stand-in elements for the ones a press reads, and records 13,102 distinct cases: 1,500 generated CSS texts and two of 1,000 and 12,010 characters, in hex of every length and some invalid ones, named colours in mixed case, `transparent`, modern and legacy `rgb()`, `rgba()`, `hsl()`, `hsla()` and `hwb()` with numbers, percentages, angle units, `none`, alpha and tabs or wide spaces between channels, `color(srgb …)` and texts no reader takes, each read into a space and written in a format by `colorIn` and `formatColor`; 600 colours of HSV, HSL, sRGB and HWB, in range and past it, written by `formatColor`, and 400 converted by `convertColor`; 1,600 pickers in a space and a format, each starting from a text and taking one or two of an area or slider key with Shift or right to left, a swatch, typed text, a channel number and a value from the caller, recording the value, each `onValueChange` and `onValueCommit` and the thumb's value and text; 500 presses on an area or slider 200 by 100 px, right to left or vertical, with or without one move before the lift; 400 slider gradients and 400 area gradients; 900 swatches, each the picker's colour respelled, another text, or a pair of colours generated one, two or three 8-bit steps apart in a channel, or with alphas 0.003 to 0.007 apart, recording whether the swatch is selected and its name; 3,000 more swatches with no label, recording their names, and 400 pickers' swatch names; and, in OKLCH, 500 pickers in every format and gamut recording the value, the four channels, whether the colour is outside the gamut, the swatch's name and the colour variable, 1,500 sequences and 500 presses as above with the gamut state, 600 swatches, chosen or not, and 300 gradients. Texts outside the supported input are left out by upstream's own parse: for the HSV, HSL and sRGB parts, colours outside sRGB, `none` in a channel other than the first, and spaces other than sRGB, HSL and HWB, as are starting texts that are empty, which upstream keeps as the value, and, for OKLCH presses, an area whose two axes are the same channel. The color picker app's corpus page answers each with `colorParse`, `colorIn`, `colorFormat`, `colorConvert`, the parts' key, press and swatch steps, `colorPickerGradient`, `colorPickerAreaGradient`, `colorPickerSwatches`, `colorPickerName` and their OKLCH counterparts, and its check compares every answer, numbers to nine significant digits and `"1 degrees"` read as `"1 degree"`. Regenerate it, or check that it still matches, with:

```sh
pnpm run color-picker:update /path/to/vercel-labs-ui
pnpm run color-picker:check /path/to/vercel-labs-ui
```

The color math corpus, [test/color-math/color-math-corpus.json](test/color-math/color-math-corpus.json), comes from the same clone the same way: `color-math-corpus.mjs` loads upstream's `@ui-sdk/core/color` in Node and records 9,506 distinct cases: 2,000 inputs to `Math.cbrt`, `Math.sqrt`, `Math.atan2` and upstream's two sRGB transfer curves, 400 each, spread over the magnitudes colour work meets, answered by `Math`; 1,506 texts read by `parseColor`, in every function and `color()` space, with percentages, angle units, `none`, alpha, wide spaces, legacy commas and texts no reader takes, six of them 1,000 to 50,006 characters long, upstream's own test of a long number with a bad suffix among them; 1,200 colours of all twelve spaces, in range, past it and with `none`, written by `formatColor` in every format and 300 with a precision from 0 to 8; 1,500 converted by `convertColor` and 300 converted twice; 300 converted or fitted and then written; 1,000 tested by `isInGamut` and fitted by `toGamut` into sRGB or P3, about half of the first 800 in OKLCH up to chroma 0.5 and the other 200 in OKLCH at chroma 3.2767; 300 pairs measured by `colorDistance` and 300 by `contrastRatio`; and 600 pairs mixed by `mixColor` in ten spaces with every hue method and amounts past the ends, 200 of them then written; with upstream's own test examples among them. Colours whose OKLCH chroma is above 3.2767 are left out of the gamut cases. The color math app's corpus page answers each with the file's functions, and its checks compare every answer to nine significant digits, hold the converted and mapped channels within 2 × 10⁻¹² of upstream's, relative above 1, and hold the roots, the arctangent and the curves within one, one, one, three and four units in the last place of `Math`. Regenerate it, or check that it still matches, with:

```sh
pnpm run color-math:update /path/to/vercel-labs-ui
pnpm run color-math:check /path/to/vercel-labs-ui
```

The carousel corpus, [test/carousel/carousel-corpus.json](test/carousel/carousel-corpus.json), comes from the same clone the same way: `carousel-corpus.mjs` loads upstream's `carousel-layout.ts`, its rotation timer `createAutoplay`, the sheet machine and physics its drags run on, and its focus steps in Node and records 5,899 distinct cases over generated slides of one to twelve whole, half, quarter and hundredth pixels wide, alike or not, with gaps of 0 to 24 px, a leading offset and viewports of 100 to 900 px: 1,400 pages of `carouselPages`, with scroll padding, every alignment and one to four slides a page, 1.5 and `"auto"`, each page's slides, resting place and snap margin, and 302 groupings of `groupSlides`, upstream's two examples among them; 300 tracks `measureTrack` reads, a quarter of them with a slide moved off its place or read from another rotation, and 150 placements of `placeSlides`; 500 looping pages of `loopPages` with `canLoop`, and 900 rotations of `loopRotation`, at rest and toward a page either way, lazy or not, from scroll positions on and between pages; 195 nearest pages, 300 slides `isSlideInView` judges at and around half shown, and 48 steps of `stepPage`; 900 mouse drags through the machine's `down`, one to ten moves, some across the axis, and `up` with a release velocity, on pages of a viewport's size, half of it or other steps, with and without `skipSnapPoints`, recording each move's extent or phase and the page the release settles on, and 200 free releases, `projectDistance` and `nearestPage` as upstream's free drag combines them; 40 viewport keys of `stepFor` and 160 indicator keys of `radioStep` and `moveIndex`; and 504 runs of the rotation timer under a fake clock, starts, stops, restarts, the four pauses and advances of up to two and a half intervals, recording each tick's time, upstream's own examples among them. The carousel app's corpus page answers each with `carouselPages`, `carouselGroups`, `carouselTrack`, `carouselPlacedAll`, `carouselLoopPages`, `carouselCanLoop`, `carouselRotation`, `carouselNearest`, `carouselInView`, `carouselStep`, `carouselDragAt`, `carouselDragTo`, `carouselRelease`, `carouselFreeTarget`, `carouselKeyStep`, `carouselRadioStep` with `carouselIndicatorTarget` and the timer steps `CarouselRotation` runs, and its check compares every answer, numbers within a millionth, relative above 1. Regenerate it, or check that it still matches, with:

```sh
pnpm run carousel:update /path/to/vercel-labs-ui
pnpm run carousel:check /path/to/vercel-labs-ui
```

The image cropper corpus, [test/image-cropper/image-cropper-corpus.json](test/image-cropper/image-cropper-corpus.json), comes from the same clone the same way: `image-cropper-corpus.mjs` loads upstream's `image-cropper-geometry.ts`, its `imageCropper` primitive and its `cropImage` in Node and records 7,800 distinct cases, none repeated, over generated images from 1 by 1 to 4,000 by 4,000 px, crops inside them, whole or fractional, at each quarter turn with or without flips, free or at ratios such as 1, 4:3, 16:9, 3:4 and 2.35, with minimums up to twice the image and zoom limits from 1 to 30: 300 starting crops of `initialCrop` in a box and a frame, 1,600 crops of `resizeCrop` for each handle and the whole crop moved by up to 10,000 px either way, with and without Shift's kept ratio, 600 of `zoomCrop` about the middle and about a point, some past the limits, 500 of `rotateCrop` both ways, 200 of `flipCrop`, 400 of `fitCrop`, 400 layouts of `layoutOf` in a box and a frame, 200 zooms of `zoomOf` and 200 smallest crops of `smallest`; then, on upstream's primitive with a viewport of 40 to 900 px and a padding of 0 to 24 px bound to it, 1,200 keys on the selection or, in a box, a handle (the arrows, `+`, `=`, `-`, `_`, `r`, `R` and keys it leaves alone, with Shift, and some with Alt, Control or Command), recording whether each was prevented and the crop after it, some on a disabled cropper; 400 wheels on a frame at a point of its viewport in pixels, lines or pages; 300 values of its zoom input; 500 calls of its `setZoom`, `rotate`, `flip` and `setCrop`; 400 readings of the selection's and a handle's values and texts; and 600 crops of whole pixels, at each quarter turn with each mirror and at their own size, a width, a height or both, that `cropImage` draws, which the script also checks against Exact's `transformImage` geometry given `cropImageEdit`'s options, as [Save a cropped image](#save-a-cropped-image) says. The image cropper app's corpus page answers the geometry, the zoom input's values and the calls with the function of the same name, `imageCropperZoom`, `imageCropperZoomed`, `imageCropperRotated`, `imageCropperFlipped` and `imageCropperSetCrop`, and the edits with `cropImageEdit`; for each key, wheel and reading it renders an `ImageCropper`, or a `FrameImageCropper` for a frame, with the case's image size, viewport, limits and crop, and its check sends the key to the selection or the handle, or the wheel to the viewport at the case's point, as a script's event, and reads whether it was prevented and the crop the cropper reported, or the slider attributes it shows; it compares every answer, numbers within one part in 10⁹. Regenerate it, or check that it still matches, with:

```sh
pnpm run image-cropper:update /path/to/vercel-labs-ui
pnpm run image-cropper:check /path/to/vercel-labs-ui
```

The waterfall corpus, [test/waterfall/waterfall-corpus.json](test/waterfall/waterfall-corpus.json), comes from the same clone the same way: `waterfall-corpus.mjs` loads upstream's `waterfall-time.ts` and its `waterfall` primitive in Node and records 3,515 distinct helper cases and 600 event sequences. The helper cases are 300 generated traces of up to twelve spans, some starting before 0, some lasting 0 or less, read by `spanRange`, with an empty trace; 500 times placed by `percentAt` and 500 spans by `spanPlacement` on generated ranges, some empty or backwards, inside, at and past their ends; 600 ranges from fractions of a millisecond to an hour, some at 120,000 and 5,000 or negative, given to `tickTimes` with limits of 0 to 20; 500 axes of ticks labelled by `waterfallTicks` in en-US, with upstream's default format or Intl's millisecond unit, short or narrow, with 0 to 6 decimals; 800 times written by `formatTime` with a scale and a step or none; 300 traces of up to twenty spans with some branches expanded, listed by `visibleWaterfallRows`; and upstream's own examples. The sequences run on generated traces of two to 24 spans up to six levels deep, with zero to two cells beside the row header and the bar, right to left or not and with a caller that accepts or refuses every change, starting with a selection and expanded spans or none, as sequences of two to ten events: Tab into the waterfall, focus leaving it, keys at the focused row or cell (the arrows, Home, End, Page Up, Page Down, Enter, Space and letters, with Shift, Alt, Control or Command held or none, up to 600 ms apart on a fake clock), presses on a row or one of its cells, presses on a branch's indicator, and the caller expanding every branch or none. It stands in for the page where upstream relies on one: rows and cells are stand-in elements from [corpus-stand.mjs](corpus-stand.mjs) whose focus calls the primitive's own `focusin`, as a focus moving into a row does, every row is bound as upstream's fixtures render every row, and a press focuses the row or cell first, as a mouse press does. After each event it records the value and the expanded spans reported, the rows `onHighlight` heard with their places, the focused row or cell, the Tab stops, whether a key's default was prevented and the rows that show. The waterfall app's corpus page answers each helper case with `waterfallRange`, `waterfallPercentAt`, `waterfallPlacement`, `waterfallTickTimes`, `waterfallTicks`, `waterfallFormatTime` and `visibleWaterfallRows`, and its replay page plays each sequence on a `Waterfall` itself, whose caller accepts or refuses every change: the check focuses the Tab stop or a button outside, dispatches each key as a `keydown` at the focused row or cell, focuses and clicks a row, a cell or an indicator, as a mouse press does, and presses the caller's buttons that expand every branch or none, all from a script in the page, moving the driver's clock 600 ms where upstream's sequence pauses that long before a key is typed, since only a pause of 500 ms or more changes the typeahead, and it compares every step but one difference: Space while a search is being typed, whose default upstream's leaves to the browser, shows as prevented, since Exact's host prevents it on a row that takes a press. Regenerate it, or check that it still matches, with:

```sh
pnpm run waterfall:update /path/to/vercel-labs-ui
pnpm run waterfall:check /path/to/vercel-labs-ui
```

The roving corpus, [test/roving/roving-corpus.json](test/roving/roving-corpus.json), comes from the same clone the same way, through [upstream-source.mjs](upstream-source.mjs), which the corpora of this paragraph and the eight after it share: `roving-corpus.mjs` loads upstream's `rovingStop`, `stepFor` and `moveIndex` in Node and records 600 groups of up to eight items, some disabled, some that can't take focus and some preferred, with a remembered item that is in the group, gone or none, and one key pressed on an item, sometimes one that is gone, in each orientation, left to right or right to left, with and without wrapping, Alt or Control: the tab stop and where the key moves focus, combined as `createRovingFocus`'s keydown combines them. The roving app's corpus page answers each with `rovingStop` and `rovingKey`, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run roving:update /path/to/vercel-labs-ui
pnpm run roving:check /path/to/vercel-labs-ui
```

The spatial corpus, [test/spatial/spatial-corpus.json](test/spatial/spatial-corpus.json), comes from the same clone the same way: `spatial-corpus.mjs` loads upstream's `nearestInDirection` and `spatialMove` and records 500 searches from a box among up to nine others, of whole and fractional coordinates, some empty, some equal to the one they start from or to each other, in each of the four directions, and 300 key presses on boards of one to eight boxes: the arrows, Home, End and keys the move leaves alone, some with Alt, Control or Command. The spatial app's corpus page answers each with the file's functions, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run spatial:update /path/to/vercel-labs-ui
pnpm run spatial:check /path/to/vercel-labs-ui
```

The grid focus corpus, [test/grid-focus/grid-focus-corpus.json](test/grid-focus/grid-focus-corpus.json), comes from the same clone the same way: `grid-focus-corpus.mjs` drives upstream's `createGridFocus` in Node over 500 grids of up to 14 rows and nine columns, a few of them empty, with none of their cells disabled, some, most or all, disabled cells outside the grid among them, page sizes from 0 to 20, left to right or right to left, entered or not, and records the first tab stop and, after each of one to eight keys, the arrows, Home, End, the page keys and keys the grid leaves alone, some with Control, Command, Alt or Shift, whether the key was prevented, the active cell and the move reported. The grid focus app's corpus page folds each sequence through `gridKeyWith`, one key a stage, and its check compares every step. Regenerate it, or check that it still matches, with:

```sh
pnpm run grid-focus:update /path/to/vercel-labs-ui
pnpm run grid-focus:check /path/to/vercel-labs-ui
```

The typeahead corpus, [test/typeahead/typeahead-corpus.json](test/typeahead/typeahead-corpus.json), comes from the same clone the same way: `typeahead-corpus.mjs` loads upstream's `createTypeahead`, `isTypeaheadKey` and `labelOf` with the match locale set to `en-US` and a virtual clock in place of `setTimeout`, and records 400 sequences of one to eight keys on lists of up to nine labels, English words, Cyrillic ones, repeated letters, a leading space and empty labels among them, from no item or a current one, with timeouts of 120, 500 and 1500 ms and gaps of 0 to 2000 ms between keys, exactly the timeout among them: letters of the labels, repeated keys, Space, letters in upper case, characters no label holds and keys that type nothing. After each key it records the match, the current item and whether a search is in progress. It adds 44 keys with and without Control, Command or Alt for `isTypeaheadKey`, and 80 texts of words, spaces, tabs, line breaks and no-break spaces, with and without an `aria-label`, for `labelOf`. The typeahead app's corpus page folds each sequence through `typeaheadSearch` at the recorded times, one key a stage, and its checks compare every step. Regenerate it, or check that it still matches, with:

```sh
pnpm run typeahead:update /path/to/vercel-labs-ui
pnpm run typeahead:check /path/to/vercel-labs-ui
```

The input hints corpus, [test/input-hints/input-hints-corpus.json](test/input-hints/input-hints-corpus.json), comes from the same clone the same way: `input-hints-corpus.mjs` loads upstream's `inputHints` and records the hints of all 13 kinds with each of the seven Return key labels and none, 104 in all. The input hints app's corpus page answers each with `inputHints`, and its check compares every field. Regenerate it, or check that it still matches, with:

```sh
pnpm run input-hints:update /path/to/vercel-labs-ui
pnpm run input-hints:check /path/to/vercel-labs-ui
```

The input history corpus, [test/input-history/input-history-corpus.json](test/input-history/input-history-corpus.json), comes from the same clone the same way: `input-history-corpus.mjs` drives upstream's `createInputHistory` in Node over 400 sequences of two to ten steps, with up to four earlier messages, keyed by ID or not, and an edge function the steps set: ArrowUp, ArrowDown and Enter, some with a modifier, while composing, away from the edge or with the write refused, typed text, a message sent, the entries made again, a message edited and a reset. After each step it records whether the key moved and was prevented, and the value shown. The input history app's corpus page folds each sequence through `inputHistoryKeyWith`, one step a stage, keeping the history only from steps its caller accepts, and its check compares every step. Regenerate it, or check that it still matches, with:

```sh
pnpm run input-history:update /path/to/vercel-labs-ui
pnpm run input-history:check /path/to/vercel-labs-ui
```

The locale corpus, [test/locale/locale-corpus.json](test/locale/locale-corpus.json), comes from the same clone the same way: `locale-corpus.mjs` loads upstream's `toLocale` and records 598 tags: upstream's own test examples, 40 that Intl rejects, malformed ones and ones cut short among them, and tags made of language, script, region and variant subtags that CLDR keeps as written, which the script checks with `Intl.getCanonicalLocales` subtag by subtag, in mixed case, joined by `-` or `_`, some with a POSIX encoding or modifier and some cut short. It leaves out the two well-formed tags with a singleton subtag that Intl accepts, which are outside the supported input. The locale app's corpus page answers each with `toLocale`, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run locale:update /path/to/vercel-labs-ui
pnpm run locale:check /path/to/vercel-labs-ui
```

The shortcuts corpus, [test/shortcuts/shortcuts-corpus.json](test/shortcuts/shortcuts-corpus.json), comes from the same clone the same way: `shortcuts-corpus.mjs` loads upstream's `ariaKeyshortcuts`, `formatShortcut` and `matchesShortcut` and records 700 shortcuts, upstream's own test examples among them, of up to three modifiers written with each alias in mixed case and a letter, a digit, a named key or a mark, each on an Apple platform or another one, with a key press: often the shortcut's own modifiers, otherwise any, typing the key on a US layout, its Option character or dead key on a Mac, a Russian letter, an AZERTY letter in another key's place, a shifted digit's mark, the key's name, or another key or physical key altogether. For each it records the standard spelling, the label and whether the press matches. The shortcuts app's corpus page answers each with `ariaKeyshortcuts`, `shortcutLabel` and `matchesShortcutWith`, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run shortcuts:update /path/to/vercel-labs-ui
pnpm run shortcuts:check /path/to/vercel-labs-ui
```

The preferences corpus, [test/preferences/preferences-corpus.json](test/preferences/preferences-corpus.json), comes from the same clone the same way: `preferences-corpus.mjs` loads upstream's `colorSchemeOf` and `pointerKindOf` and records 300 request hints: upstream's own examples, the schemes and `?0` and `?1` with other words, cases and digits, in double, single or curly quotes, some unclosed, with spaces, tabs, line breaks, no-break spaces, byte order marks, line separators and ideographic spaces around or inside them. It leaves out a carriage return, which a page's text field turns into a line break. The preferences app's corpus page answers each with both functions, and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run preferences:update /path/to/vercel-labs-ui
pnpm run preferences:check /path/to/vercel-labs-ui
```

The undo corpus, [test/undo/undo-corpus.json](test/undo/undo-corpus.json), comes from the same clone the same way: `undo-corpus.mjs` loads upstream's `createUndoStack` and records 400 sequences of two to ten steps from an empty or a short starting text: upstream's own test examples, then records of texts of letters, a space, `é`, `山` and an emoji in the groups `insert`, `delete` and `typing` or none, at times that stay, step forward by up to 300 ms or pause up to 1.2 s, with limits of 0 to 5 or 100 and group delays of 0 to 800 ms that change between records, as upstream's options given as a getter do, seals, undos, redos, a map that capitalizes every `a` and resets. After each step it records whether a step back and forward remain and what an undo or redo returned, and at the end every state an undo walks back to and a redo walks forward to. The undo app's corpus page replays each with the functions of [undo.contract](undo.contract), and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run undo:update /path/to/vercel-labs-ui
pnpm run undo:check /path/to/vercel-labs-ui
```

The attrs corpus, [test/attrs/attrs-corpus.json](test/attrs/attrs-corpus.json), comes from the same clone the same way: `attrs-corpus.mjs` loads upstream's `idPart`, `openAttrs` and `checkedAttrs`, finds every character outside the surrogates that `idPart` changes, 26 of them, and records 600 values: upstream's own examples, each of those characters between two letters, all of them together, and generated values of letters, digits, punctuation, `%`, `%20`, `%25`, accented, CJK and emoji letters, white space JavaScript's `\s` leaves alone, such as U+0085 and U+200B, and the characters it changes; and the attributes `openAttrs` and `checkedAttrs` give for every state. The attrs app's check hands the page each value, with a carriage return written as U+E000, which the page turns back, since a text field turns a carriage return into a line break, compares every part and requires that no two values share one, and its checks of the two attribute functions compare the attributes the page writes with the recorded ones. Regenerate it, or check that it still matches, with:

```sh
pnpm run attrs:update /path/to/vercel-labs-ui
pnpm run attrs:check /path/to/vercel-labs-ui
```

The change corpus, [test/change/change-corpus.json](test/change/change-corpus.json), comes from the same clone the same way, in three parts. `change-corpus.mjs` loads upstream's `resolveSource` and records the source of each of the reasons upstream's vocabulary lists, with `validation`, `delete-press` and an empty reason, for each event source, none among them, under each cause, none, `touch`, `pen` and `agent` among them, through upstream's `withSource`: 4,032 in all. It records upstream's `isDismissal` for each of those reasons and for `trigger-press`, `close-press`, `item-press`, `imperative` and `action`, which its test names, and for misspellings and spaced forms of a dismissal: 77 in all. It then loads upstream's `sourceOf` and `isFocusFromKeyboard` with stand-ins for the document and the window that keep the listeners they install, and drives them over 400 sequences of one to eight gestures, each event in the task a browser gives it: a press on a button by a mouse, a finger or a pen, a pointer pressed elsewhere, Enter and Space on the button, keys with and without Shift, Control, Alt or Command in a field and on the button, modifier keys alone, a press on the button with no pointer or key behind it and the window losing focus, starting from a mouse's press. After each it records the button's press source, `sourceOf()` and `isFocusFromKeyboard()`. The change app's corpus page answers the first part with `changeSource`, the second with `isDismissal` and replays the third with `InputModality` and `PressInput`, and its checks compare every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run change:update /path/to/vercel-labs-ui
pnpm run change:check /path/to/vercel-labs-ui
```

The selection corpus, [test/selection/selection-corpus.json](test/selection/selection-corpus.json), comes from the same clone the same way: `selection-corpus.mjs` loads upstream's `createSelection` over its own store and records 600 sequences of two to nine steps on lists of one to eight keys, single or multiple, with some keys that can't be selected, from an empty or a generated value: upstream's own test examples, then chooses, toggles, ranges from the anchor or from a focused key, additive or not, select-alls, anchors set or cleared by hand, and values set from outside, some in the same members in another order and some holding a key the list hasn't, with one change in seven refused. A value set from outside never brings back the members of a value the sequence held or a change it refused, the one difference the README lists. After each step it records the value and the anchor's key. The selection app's corpus page replays each with the functions of [selection.contract](selection.contract), and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run selection:update /path/to/vercel-labs-ui
pnpm run selection:check /path/to/vercel-labs-ui
```

The lasso corpus, [test/lasso/lasso-corpus.json](test/lasso/lasso-corpus.json), comes from the same clone the same way: `lasso-corpus.mjs` loads upstream's `createLasso` with stand-ins for the document, the surface and its items that answer their boxes and run each frame's callbacks once a move is handed on, and records 500 drags on surfaces at generated corners with one to ten items of generated boxes, some that can't be selected, a selection before, with or without Shift, a caller that refuses one change in twelve, a press, up to five moves, some under the threshold, and an end that is a lift, Escape or a cancelled pointer. It records the draft after each move, the selection after the end and what was announced. The lasso app's corpus page replays each with the functions of [lasso.contract](lasso.contract), and its check compares every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run lasso:update /path/to/vercel-labs-ui
pnpm run lasso:check /path/to/vercel-labs-ui
```

The cell range corpus, [test/cell-range/cell-range-corpus.json](test/cell-range/cell-range-corpus.json), comes from the same clone the same way, in three parts. `cell-range-corpus.mjs` loads upstream's `createGridFocus` and `createCellRange` over a store of their own, with stand-ins for the document and an announcer that keeps what it hears, and records 700 sequences of one to eight steps on grids of up to seven rows and six columns, some with disabled cells, right to left or not, from an active cell or none: keys, arrows, Home, End, the Page keys, Space, `a`, Escape, Enter and Tab, with Shift, Control, Command and Alt in generated mixes, ranges selected from code, some past the grid, every cell, and whole rows and columns. After each step it records what the key or the call answered, the active cell, the range, its bounds and what was announced, and at the end every cell's marks and the range's text from values that hold tabs and quotes. It then records `cellRangeMessage` for 60 generated bounds, and `textToCells` and `cellsToText` of each other's answer for 600 texts: upstream's own examples, texts of letters, spaces, tabs, newlines, carriage returns, quotes, accented, CJK and emoji letters, and copies of generated grids whose values hold the same, with or without a newline at the end. The cell range app's corpus pages answer each with the functions of [cell-range.contract](cell-range.contract), its check hands the texts with each carriage return written as U+001D, which the page turns back, since a text field turns a carriage return into a line break, and its checks compare every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run cell-range:update /path/to/vercel-labs-ui
pnpm run cell-range:check /path/to/vercel-labs-ui
```

The tree collection corpus, [test/tree-collection/tree-collection-corpus.json](test/tree-collection/tree-collection-corpus.json), comes from the same clone the same way, in three parts. `tree-collection-corpus.mjs` loads upstream's `createTreeCollection`, `treeDataNodes` and `treeFromPaths` and records 400 collections of one to twelve nodes in tree order or shuffled, so that children come before their parents, with branches marked empty, some nodes whose parent the collection doesn't hold and some keys listed twice: for each the size, the keys in tree order and the top level, and for each key and two it doesn't hold, whether it has it, its parent, level, place, whether it is a branch, its children, ancestors and descendants, and the keys that show for three generated expanded lists. It then records `treeDataNodes` for 200 nested lists up to four levels deep, some with an empty children list, handing the page the same tree as its outline, and `treeFromPaths` for 300 lists of up to eight paths of up to four segments, folders ending in `/` and some listed twice, as an outline, leaving out lists where a path is both a file and a folder. The tree collection app's corpus page answers each with the functions of [tree-collection.contract](tree-collection.contract), and its checks compare every answer. Regenerate it, or check that it still matches, with:

```sh
pnpm run tree-collection:update /path/to/vercel-labs-ui
pnpm run tree-collection:check /path/to/vercel-labs-ui
```

On a revision change, use `git diff <old> <new> -- packages/core tests/specs apps/docs/content/docs` in that clone to find behavior changes even when names stay the same. Review the affected entries, update their tests, and rerun them before recording coverage. Initial verification targets web. Extraction depends on behavior coverage for the agreed hosts at the selected revision.
