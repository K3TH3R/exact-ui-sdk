# Exact UI SDK

A workspace package for developers building [UI SDK](https://ui-sdk.dev/) interactions in Expo Exact. Look up an upstream name in the [compatibility catalog](CATALOG.md) to find its Contract implementation or native recipe and the specific interactions tested on web.

## Submit a text field

`Field` renders a controlled text input with a visible label and a description. Pressing the label focuses the input. A validation error marks the input invalid and joins the hint in its accessible description. `Button` uses a native button and disables activation when either `disabled` or `pending` is true. While pending, the button keeps keyboard focus and exposes its busy state. Keep its label stable and announce progress in a separate status region. Give each control a unique ID.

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

Both Return and the button call `submit`. The caller owns the field value, validation error and request state. Set pending when dispatching the request and clear it when the request settles.

## Use a confirmation dialog

Declare `exact-ui-sdk` as a dependency. Within this workspace the version is `workspace:*`. The caller owns the session and the action that ends it.

```contract
use AlertDialog from "exact-ui-sdk"

component ConfirmationExample
  state confirmed = false
  action confirm
    confirmed = true
  view
    column
      button "Review" commandfor="review" command="show-modal"
      AlertDialog(id="review", title="Continue?", description="Apply this change?", confirmLabel="Apply", cancelLabel="Cancel", destructive=false, onConfirm=confirm)
      if confirmed
        text "Applied"
```

Give each instance a unique dialog ID. Cancel and Escape dismiss it. Confirm calls the supplied action and closes immediately. The fixture checks initial focus on Cancel and focus restoration when the trigger stays mounted. If a confirmation removes the trigger, the caller chooses a surviving focus target. Native hosts and asynchronous dismissal remain unverified.

## Check compatibility

From the monorepo root, after installing workspace dependencies and setting up the pinned Exact toolchain, run the SDK fixture and its Calliope consumer:

```sh
export EXACT="$(node product/tooling/exact.mjs path)"
pnpm --filter exact-ui-sdk run test:web
pnpm --filter @musefunnel/calliope run test:web
```

For a standalone SDK checkout, set `EXACT` to the prepared Expo Exact checkout and run `bun test-web.mjs` from the package directory. Each fixture imports its subject by package name in an isolated temporary app.

[compatibility.json](compatibility.json) pins both upstream revisions and records which web tests exercise each implemented entry. The checked-in upstream inventory lets the pre-push Bazel test regenerate the catalog in memory and verify its implementation paths and named tests offline. After a local coverage change, run these in this directory:

```sh
pnpm run catalog:update
pnpm run catalog:check
```

To refresh the upstream inventory, pass a local clone of `vercel-labs/ui` containing the pinned commit:

```sh
pnpm run catalog:update /path/to/vercel-labs-ui
pnpm run catalog:check /path/to/vercel-labs-ui
```

On a revision change, use `git diff <old> <new> -- packages/core tests/specs apps/docs/content/docs` in that clone to find behavior changes even when names stay the same. Review the affected entries, update their tests, and rerun them before recording coverage. Initial verification targets web. Extraction depends on behavior coverage for the agreed hosts at the selected revision.
