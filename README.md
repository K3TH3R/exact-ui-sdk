# `@k3th3r/exact-ui-sdk`

Accessible UI components, core interaction behaviors, and utilities built for [Expo Exact](https://github.com/expo/exact) Contract, modeled after [Vercel UI SDK](https://ui-sdk.dev).

**[Read the Documentation & Live Component Previews →](https://k3th3r.github.io/exact-ui-sdk/)**

---

## Highlights

- **56 accessible components** compiled natively for Expo Exact — dialogs, menus with nested submenus, popovers, drawers, steppers, comboboxes, date/color pickers, trees, carousels, image croppers, and more.
- **39 reusable core modules** — pure Contract state machines and utilities for roving focus, selection, typeahead, drag/reorder, gestures, viewport pan/zoom, color math, and date math.
- **Verified against upstream** — 2,900+ automated web & accessibility checks across Chromium and WebKit, differential corpora against upstream UI SDK, property-based tests (PBT), and Antithesis Bombadil UI fuzzing.
- **Agent-ready docs** — every documentation page ships as raw `.md`, plus concatenated `llms.txt` bundles for coding agents.

## Install

```bash
npm install @k3th3r/exact-ui-sdk
```

Import from the root barrel or from any per-module subpath:

```contract
use Button, Dialog, DialogClose, DialogTrigger, Field from "@k3th3r/exact-ui-sdk"
```

```contract
use Menu, MenuActionItem, MenuSubmenu from "@k3th3r/exact-ui-sdk/menu"
```

## Quick Example

```contract
use Dialog, DialogClose, DialogTrigger, Field from "@k3th3r/exact-ui-sdk"

component RenameAlbum
  state name = "Coastal walks"
  state draft = "Coastal walks"
  action edit(next: string)
    draft = next
  action save
    if draft.trim() != ""
      name = draft.trim()
      close("rename")
  action closed
    draft = name
  view
    column gap=12
      text name font="-exact-headline"
      DialogTrigger(id="rename-trigger", dialog="rename", label="Rename album")
      Dialog(id="rename", title="Rename album", description="Choose a new name for this album.", closeOnOutsidePress=true, onClose=closed)
        Field(id="album-name", label="Album name", hint="", error="", value=draft, autocomplete="off", inputMode="text", onInput=edit, onSubmit=save)
        row gap=8
          DialogClose(id="rename-cancel", dialog="rename", label="Cancel")
          button "Save" press=save
```

## Documentation

| Resource | Description |
| --- | --- |
| **[Docs Website](https://k3th3r.github.io/exact-ui-sdk/)** | Interactive component previews, guides, API reference, and live compatibility matrix |
| **[Machine-Readable Docs (`llms.txt`)](https://k3th3r.github.io/exact-ui-sdk/llms.txt)** | Compact index and section bundles for coding agents |
| **[Compatibility Catalog](CATALOG.md)** | Generated parity table mapping upstream UI SDK cases to verified Exact tests |
| **[Detailed Contract Reference](docs/REFERENCE.md)** | Exhaustive component behavior notes, recipes, and per-component gap lists |
| **[Exact 3 Migration Plan](EXACT3_MIGRATION.md)** | Slate v1 readiness diagnostics and upstream Exact 3 web blockers |
| **[Upstream Exact Requests](exact-requests.md)** | Platform capabilities requested from Expo Exact |

## Repository Layout

```text
.
├── src/
│   ├── index.contract       # Root package barrel export
│   ├── components/          # UI component Contract modules
│   └── core/
│       ├── behaviors/       # Pure interaction state machines
│       └── utilities/       # Color, date, image, locale, number & text-match helpers
├── docs/                    # Astro documentation site, live Exact previews & REFERENCE.md
├── test/                    # Exact web, keyboard & accessibility test fixtures
├── corpus/                  # Differential test corpora against upstream UI SDK
├── scripts/                 # Guardrails, PBT, Bombadil UI fuzzing & docs verification
├── catalog.mjs              # Compatibility catalog & export parity enforcer
├── compatibility.json       # Pinned Exact/UI SDK commits & upstream case mappings
└── test-web.mjs             # Chromium & WebKit web/a11y fixture runner
```

## Development & Verification

```bash
# First-time setup (pins .exact/checkout to compatibility.json#exact)
npm install --no-package-lock
npm --prefix docs ci
npm run exact:setup

# Core checks
npm run catalog:check        # Exports, compatibility.json, CATALOG.md & snippet parity
npm run docs:check           # Sync check for generated Astro docs data
npm run docs:verify          # Export parity, cross-links, anchors & preview chunks
npm run boundary:check       # Module boundaries & acyclic Contract/JS deps
npm run secret:check         # Whole-repo secret scan
npm run test:unit            # Tooling unit tests
npm run bombadil:check       # Bombadil UI fuzzer TypeScript specs

# Browser & property-based verification (requires pinned Exact checkout)
EXACT=.exact/checkout npm run test:pbt
EXACT=.exact/checkout bun test-web.mjs --fixture test/dialog
EXACT=.exact/checkout npm run fuzz:ui -- --fixture test/dialog --time 15s
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) for contribution guidelines and automated invariants.

## License

[MIT](LICENSE)
