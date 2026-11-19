# Compatibility catalog

UI SDK 0.1.0-beta.11 at [the pinned revision](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/README.md). Exact [runtime revision](https://github.com/expo/exact/tree/7fe31c322b76af27a60224ec04ffb2180bf20757).

Web evidence covers only the named interaction. An em dash means the entry is tracked and has no recorded compatibility test. Native hosts are unassessed.

## Components (55)

| Component | Exact implementation or recipe | Web evidence |
| --- | --- | --- |
| [Accordion](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/accordion.mdx) | — | — |
| [Alert Dialog](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/alert-dialog.mdx) | [Contract](alert-dialog.contract) | [Alert Dialog cancellation and confirmation are independent](test/app.test.contract) |
| [Autocomplete](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/autocomplete.mdx) | — | — |
| [Avatar](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/avatar.mdx) | — | — |
| [Button](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/button.mdx) | [Contract](button.contract) | [Pending Button keeps keyboard focus and ignores repeat activation](test/app.test.contract) |
| [Calendar](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/calendar.mdx) | — | — |
| [Carousel](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/carousel.mdx) | — | — |
| [Checkbox](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/checkbox.mdx) | — | — |
| [Collapsible](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/collapsible.mdx) | — | — |
| [Color Picker](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/color-picker.mdx) | — | — |
| [Combobox](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/combobox.mdx) | — | — |
| [Command](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/command.mdx) | — | — |
| [Date Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/date-input.mdx) | — | — |
| [Date Picker](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/date-picker.mdx) | — | — |
| [Dialog](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/dialog.mdx) | — | — |
| [Drawer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/drawer.mdx) | — | — |
| [Field](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/field.mdx) | [Contract](field.contract) | [Field focuses from its label and keeps the hint alongside validation errors](test/app.test.contract) |
| [File Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/file-input.mdx) | — | — |
| [Hover Card](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/hover-card.mdx) | — | — |
| [Image Cropper](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/image-cropper.mdx) | — | — |
| [Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/input.mdx) | — | — |
| [Label](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/label.mdx) | — | — |
| [Listbox](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/listbox.mdx) | — | — |
| [Menu](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/menu.mdx) | — | — |
| [Menubar](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/menubar.mdx) | — | — |
| [Meter](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/meter.mdx) | — | — |
| [Navigation Menu](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/navigation-menu.mdx) | — | — |
| [Number Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/number-input.mdx) | — | — |
| [OTP Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/otp-input.mdx) | — | — |
| [Pagination](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/pagination.mdx) | — | — |
| [Password Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/password-input.mdx) | — | — |
| [Popover](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/popover.mdx) | — | — |
| [Preferences](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/preferences.mdx) | — | — |
| [Progress](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/progress.mdx) | — | — |
| [Radio](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/radio.mdx) | — | — |
| [Rating](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/rating.mdx) | — | — |
| [Resizable](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/resizable.mdx) | — | — |
| [Scroll Area](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/scroll-area.mdx) | — | — |
| [Segmented Control](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/segmented-control.mdx) | — | — |
| [Select](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/select.mdx) | — | — |
| [Separator](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/separator.mdx) | — | — |
| [Slider](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/slider.mdx) | — | — |
| [Switch](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/switch.mdx) | — | — |
| [Tabs](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/tabs.mdx) | — | — |
| [Textarea](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/textarea.mdx) | — | — |
| [Time Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/time-input.mdx) | — | — |
| [Timeline](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/timeline.mdx) | — | — |
| [Toast](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/toast.mdx) | — | — |
| [Toggle](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/toggle.mdx) | — | — |
| [Token Input](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/token-input.mdx) | — | — |
| [Toolbar](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/toolbar.mdx) | — | — |
| [Tooltip](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/tooltip.mdx) | — | — |
| [Tree](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/tree.mdx) | — | — |
| [Trigger Menu](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/trigger-menu.mdx) | — | — |
| [Waterfall](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/react/components/waterfall.mdx) | — | — |

## Named helpers (134)

| Helper | Exact implementation or recipe | Web evidence |
| --- | --- | --- |
| [createRovingFocus](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#roving-focus) | — | — |
| [createGridFocus](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#grids) | — | — |
| [byCell](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#one-tab-stop-in-a-grid) | — | — |
| [spatialMove](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#spatial-focus) | — | — |
| [nearestInDirection](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#choose-a-target-without-moving-focus) | — | — |
| [createTypeahead](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#typeahead) | — | — |
| [createFocusRecovery](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#focus-recovery) | — | — |
| [keepFocus](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#focus-that-follows-a-move) | — | — |
| [inputHints](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/focus.mdx#input-hints) | — | — |
| [createInputHistory](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#bring-back-earlier-messages) | — | — |
| [isTypeaheadKey](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#find-an-item-by-typing) | — | — |
| [labelOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#what-an-item-is-called) | — | — |
| [isComposing](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#properly-handle-input-method-editors) | — | — |
| [pageLocale](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#the-pages-language) | — | — |
| [userLocale](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#the-pages-language) | — | — |
| [toLocale](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#tags-from-elsewhere) | — | — |
| [fuzzyScore](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#rank-what-someone-searches-for) | — | — |
| [matchRanges](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#highlight-what-matched) | — | — |
| [matchSegments](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/text.mdx#highlight-what-matched) | — | — |
| [createSelection](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#selecting-items) | — | — |
| [createLasso](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#rectangle-selection) | — | — |
| [createCellRange](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#ranges-of-cells) | — | — |
| [byCellRange](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#select-a-block) | — | — |
| [cellRangeMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#selecting-from-code) | — | — |
| [cellsToText](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#copy-and-paste) | — | — |
| [textToCells](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/selection.mdx#copy-and-paste) | — | — |
| [bindDrag](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#pointer-drags) | — | — |
| [dragThreshold](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#follow-a-pointer) | — | — |
| [createReorder](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#reordering) | — | — |
| [createTreeReorder](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#reordering-a-tree) | — | — |
| [createTransfer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#moving-between-lists) | — | — |
| [bindDragPreview](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#dragging-a-copy) | — | — |
| [createAutoScroll](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#scrolling-while-dragging) | — | — |
| [settleDraft](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#keeping-focus-and-the-draft) | — | — |
| [reorderMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#whats-read-out) | — | — |
| [subtreeEnd](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#limits-and-moving-from-code) | — | — |
| [treeReorderMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#limits-and-moving-from-code) | — | — |
| [transferMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/drag-and-drop.mdx#a-board-with-rules) | — | — |
| [createMove](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#moving-in-two-dimensions) | — | — |
| [createResize](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#resizing-boxes) | — | — |
| [createSwipeActions](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#swiping-rows-aside) | — | — |
| [bindHold](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#pressing-and-holding) | — | — |
| [bindRepeat](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#repeat-while-held) | — | — |
| [createArea](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#two-dimensional-values) | — | — |
| [createSpans](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#ranges-on-tracks) | — | — |
| [stackSpans](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#days-that-run-down) | — | — |
| [createPreview](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#previews) | — | — |
| [moveMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#several-at-once) | — | — |
| [resizeMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#several-boxes-and-from-code) | — | — |
| [isSpanFree](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#changing-ranges-from-code) | — | — |
| [spansMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/direct-manipulation.mdx#changing-ranges-from-code) | — | — |
| [createListbox](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/lists.mdx#options-you-search) | — | — |
| [createVirtualizer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/lists.mdx#long-lists) | — | — |
| [createStickToBottom](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/lists.mdx#logs-that-follow-their-end) | — | — |
| [bindScrollPicker](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/lists.mdx#wheels-you-scroll-to-pick-from) | — | — |
| [createInlineEdit](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/lists.mdx#editing-in-place) | — | — |
| [createTreeCollection](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#a-trees-shape) | — | — |
| [treeDataNodes](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#tree-data-and-file-paths) | — | — |
| [treeFromPaths](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#tree-data-and-file-paths) | — | — |
| [visibleTreeRows](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#flat-rows) | — | — |
| [treeCheckedStates](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#check-a-branch) | — | — |
| [toggleTreeChecked](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/trees.mdx#check-a-branch) | — | — |
| [bindPanel](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#panels-and-presence) | — | — |
| [hiddenAttrs](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#find-in-page-and-opening-at-once) | — | — |
| [bindFindable](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#find-in-page-on-its-own) | — | — |
| [supportsHiddenUntilFound](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#find-in-page-on-its-own) | — | — |
| [animateIn](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#entering-and-leaving) | — | — |
| [animateOut](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#entering-and-leaving) | — | — |
| [createVelocityTracker](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#throws-and-springs) | — | — |
| [projectDistance](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#throws-and-springs) | — | — |
| [solveSpring](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#throws-and-springs) | — | — |
| [rubberBand](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#past-an-edge) | — | — |
| [sectorOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/motion.mdx#which-way-a-stroke-points) | — | — |
| [createPopup](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#make-your-own) | — | — |
| [popupState](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#a-popup-of-your-own) | — | — |
| [popupTrigger](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#a-popup-of-your-own) | — | — |
| [popupContent](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#a-popup-of-your-own) | — | — |
| [popupClose](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#a-popup-of-your-own) | — | — |
| [popupTitle](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#one-popup-many-triggers) | — | — |
| [popupDescription](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#one-popup-many-triggers) | — | — |
| [popupArrow](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#one-popup-many-triggers) | — | — |
| [popupBackdrop](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#every-part-and-parts-of-your-own) | — | — |
| [popupViewport](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#every-part-and-parts-of-your-own) | — | — |
| [popupSlots](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#every-part-and-parts-of-your-own) | — | — |
| [position](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#placing-a-popup) | — | — |
| [bindLayer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#layers-of-your-own) | — | — |
| [bindPersistentLayer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#modal-layers-and-what-stays-usable) | — | — |
| [isDismissal](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#modal-layers-and-what-stays-usable) | — | — |
| [supportsTopLayer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/popups.mdx#types-and-the-top-layer) | — | — |
| [createPreference](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/preferences.mdx#create-a-preference) | — | — |
| [createColorScheme](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/preferences.mdx#choose-a-color-scheme) | — | — |
| [colorSchemeOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/preferences.mdx#browser-preferences-on-the-server) | — | — |
| [preferencesScript](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/preferences.mdx#server-rendering) | — | — |
| [createPointerKind](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/mobile.mdx#pointer-kind) | — | — |
| [pointerKindOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/mobile.mdx#render-on-the-server) | — | — |
| [createLocalStorage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/storage.mdx#keep-a-value) | — | — |
| [createSessionStorage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/storage.mdx#keep-a-value) | — | — |
| [createCookieStorage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/storage.mdx#read-a-cookie-on-the-server) | — | — |
| [createViewport](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/canvas.mdx#panning-and-zooming) | — | — |
| [createConnect](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/canvas.mdx#connections) | — | — |
| [connectMessage](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/behaviors/canvas.mdx#snapping-words-and-code) | — | — |
| [announce](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#announcements) | — | — |
| [prepareAnnouncements](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#urgent-announcements) | — | — |
| [isRTL](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#direction) | — | — |
| [matchesShortcut](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#shortcuts) | — | — |
| [formatShortcut](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#shortcuts) | — | — |
| [ariaKeyshortcuts](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/platform.mdx#shortcuts) | — | — |
| [bindViewport](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/mobile.mdx#follow-the-viewport) | — | — |
| [bindAvoidKeyboard](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/mobile.mdx#keep-a-bar-above-the-keyboard) | — | — |
| [createChange](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#changes) | — | — |
| [createCommit](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#commits) | — | — |
| [dispatch](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#events-that-arent-state) | — | — |
| [createUndoStack](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#undo) | — | — |
| [createController](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#controllers) | — | — |
| [sourceOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#how-people-are-working) | — | — |
| [isFocusFromKeyboard](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#how-people-are-working) | — | — |
| [observe](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/observe.mdx#listen-for-changes) | — | — |
| [elementOf](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/observe.mdx#find-the-element) | — | — |
| [withSource](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/observe.mdx#keep-the-source-after-an-await) | — | — |
| [definePrimitive](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/define-a-primitive.mdx#defineprimitive) | — | — |
| [idPart](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/define-a-primitive.mdx#parts-that-come-and-go) | — | — |
| [elements](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/define-a-primitive.mdx#reading-parts-in-the-api) | — | — |
| [openAttrs](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/define-a-primitive.mdx#naming) | — | — |
| [checkedAttrs](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/define-a-primitive.mdx#naming) | — | — |
| [css](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/style-a-component.mdx#pass-values-as-css-variables) | — | — |
| [live](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#live-state) | — | — |
| [selects](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#live-state) | — | — |
| [direct](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/core/kernel/handle-changes.mdx#attributes-kept-current) | — | — |
| [createAgent](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/reference.mdx#createagentoptions) | — | — |
| [agentTools](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/reference.mdx#agenttools) | — | — |
| [registerTools](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/webmcp.mdx#register-the-tools) | — | — |
| [createHistory](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/history-and-undo.mdx#start-recording) | — | — |
| [describeEntry](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/history-and-undo.mdx#read-the-history) | — | — |
| [stageChanges](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/apps/docs/content/docs/agents/connect-an-agent/history-and-undo.mdx#try-a-suggestion) | — | — |

## Other core package entry points

These exports also belong to the pinned release. Their individual functions have no recorded compatibility tests here.

- [@ui-sdk/core](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/index.ts)
- [@ui-sdk/core/overlays](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/page/overlays/overlays.ts)
- [@ui-sdk/core/shortcuts](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/page/shortcuts/shortcuts.ts)
- [@ui-sdk/core/async-options](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/lists/async-options.ts)
- [@ui-sdk/core/text-match](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/text/text-match.ts)
- [@ui-sdk/core/date](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/date/date.ts)
- [@ui-sdk/core/number](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/number/number.ts)
- [@ui-sdk/core/color](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/color/color.ts)
- [@ui-sdk/core/image](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/image/image.ts)
- [@ui-sdk/core/agent](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/page/agent/agent.ts)
- [@ui-sdk/core/observe](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/page/observe/observe.ts)
- [@ui-sdk/core/history](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/page/history/history.ts)
- [@ui-sdk/core/gesture](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/foundation/motion/gesture.ts)
- [@ui-sdk/core/renderer](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/renderer.ts)
- [@ui-sdk/core/testing](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/testing.ts)
- [@ui-sdk/core/internal/*](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/package.json)
- [@ui-sdk/core/web.css](https://github.com/vercel-labs/ui/blob/ab55044caee66cc8228fa7ed3525088a1b7b5af7/packages/core/src/web.css)
