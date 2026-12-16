# Contributing to Exact UI SDK

`exact-ui-sdk` ports [UI SDK](https://ui-sdk.dev/) behaviors, accessible components, and native recipes to [Expo Exact](https://github.com/expo/exact) Contract.

## Prerequisites

- **Node.js** 22+ (for catalog and corpus checks)
- **Bun** (for running Exact's web fixture harness `test-web.mjs`)
- **Rust / Cargo** & Playwright browsers (Chromium + WebKit) required by Expo Exact

## Setup

1. Fetch and pin the matching `expo/exact` checkout (commit recorded in `compatibility.json`):

```bash
npm run exact:setup
```

2. Run the catalog & README snippet check (fast, no browser required):

```bash
npm run catalog:check
```

3. Run a single component's web & accessibility tests against the pinned Exact checkout:

```bash
EXACT=.exact/checkout bun test-web.mjs --fixture test/button
```

Or run the entire suite:

```bash
EXACT=.exact/checkout npm run test:web
```

4. Run the property-based test suites (Spec-Driven Bombadil UI fuzzing + Code-Driven pure helper PBT):

```bash
npm run bombadil:check
EXACT=.exact/checkout npm run test:pbt
EXACT=.exact/checkout npm run fuzz:ui -- --fixture test/dialog --time 15s
EXACT=.exact/checkout npm run fuzz:ui -- --suite pilot
```

Bombadil `v0.8.1` is downloaded and SHA-256 verified automatically on first run (override the binary location with `BOMBADIL_BIN`). Evidence reports and traces are written to `.local/bombadil/`.

## Working on components & upstream Exact gaps

- **Upstream requests**: Gaps waiting on changes in `expo/exact` are tracked in [exact-requests.md](exact-requests.md). Before implementing a heavy workaround, check whether an upstream Exact primitive already landed or is tracked there.
- **Port parity**: Aim for parity on realistic supported inputs that Exact's runtime can provide. Document platform gaps concisely in the component's `Not implemented in ...` list in `README.md` and map them in `compatibility.json`.
- **Edges**: A control a person types into or toggles (a text field, a code slot, a drop zone, a drawn checkbox) is edged in `-exact-system-gray`, which keeps at least 3:1 against the page in both schemes. `-exact-separator` is a hairline for dividers and the edges of panels, popups and cards; as a field's only boundary it is under 3:1. `npm run catalog:check` refuses an `input` or `textarea` edged in it.
- **Catalog & snippets**: After changing any `.contract` example, `README.md`, or `compatibility.json`, run `npm run catalog:update` and verify `npm run catalog:check` passes.
