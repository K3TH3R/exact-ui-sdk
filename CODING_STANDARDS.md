# CODING_STANDARDS.md — Review Standards for `@k3th3r/exact-ui-sdk`

Review-only engineering standards for pull requests and audits. Day-to-day commands and workflows live in [AGENTS.md](AGENTS.md).

## 1. Accessibility & Visual Contrast

- **Interactive field edges (≥ 3:1 contrast):** Any control a user types into or toggles (`input`, `textarea`, OTP slots, drop zones, drawn checkboxes) must be edged with `-exact-system-gray`. Reserve `-exact-separator` strictly for hairlines, dividers, and panel/card borders (`npm run catalog:check` enforces this for `input`/`textarea`).
- **Complete ARIA state & keyboard contracts:**
  - Modal dialogs use native `<dialog role="dialog" aria-modal="true">`; non-modal triggers expose `aria-expanded` and `aria-controls`.
  - Composite widgets (tabs, menus, listboxes, toolbars, trees, grids) implement roving tabindex and arrow/Home/End navigation without trapping Tab.
  - `Escape` dismissal must never fire during an active IME composition (`isComposing`).
- **Deterministic focus recovery:** Whenever an action disables or unmounts the currently focused control (e.g. disabling an `OTPInput` during submission), call `focus(fallbackId)` explicitly in the same action so focus does not fall back to `document.body`.
- **Browser-verified a11y checks:** Every interactive component change must carry or update `test/<name>/app.ax.mjs` assertions verifying real accessibility tree names, roles, states, and keyboard traversal.

## 2. WebKit Transform & Bounding-Box Traps

- **Transformed ancestors & `getBoundingClientRect()`:** In WebKit, elements inside CSS transforms (`transform: scale(...)`, `translate`, or entry/exit animations) or top-layer `<dialog>` / `[popover]` transitions can report stale or skewed bounding boxes on the first frame. Always wait for layout/animation frames to settle before measuring hitboxes or anchoring popovers, and avoid applying non-identity `scale()` transforms to containers whose descendants are measured for pointer hit-testing.
- **Button active transforms vs. role widgets:** Never apply generic `button:active { transform: scale(...) }` polish to role-bearing composite triggers (`[role="tab"]`, `[role="radio"]`, `[role="switch"]`, `[role="option"]`, `[role="menuitem"]`, `[role="slider"]`, `[role="treeitem"]`), where sub-pixel transform shifts cause flaky WebKit hit-testing and visual jitter.
- **Explicit WebKit parity checks:** When touching focus restoration, top-layer stacking, popover anchoring, or pointer hit geometry, run full `test-web.mjs` (without `--chromium-only`) so `engine: 'webkit'` checks execute.
- **Reduced motion:** Respect `prefers-reduced-motion` for entrance/exit animations and verify animated close transitions keep modal/inert semantics intact until the exit finishes.

## 3. CSS Cascade Layers & Styling Hygiene

- **Layer-aware Tailwind v4 rules (`docs/src/styles/global.css`):** Because `docs/src/styles/global.css` uses `@import "tailwindcss";`, prefer `@layer base`, `@layer components`, and `@utility` for new styling rules so unlayered selectors do not override utility classes unexpectedly. Avoid introducing new `!important` overrides unless matching an existing architectural invariant.
- **Preview stylesheet isolation (`docs/scripts/build-previews.mjs`):** `PREVIEW_STYLE` must be injected *after* Exact's generated `<style>` block and scoped strictly under `#exact-root`, explicitly excluding ARIA role widgets so preview polish never breaks component geometry or focus rings.
- **Color scheme parity:** All docs and preview tokens must use `light-dark(...)` or semantic CSS variables verified in both light and dark modes.

## 4. No Dangling `--inline` Preview Chunks

- Expo Exact's `--production --inline` build inlines the `app-*.js` entrypoint into `index.html`, but still emits lazy dynamic sidecar modules (`documents-glue-*.js`, `picker-glue-*.js`, `sqlite3.mjs`, `sqlite3-worker1.mjs`, host helper `.js`, and `*.wasm`).
- **Rule:** Never manually copy chunks into `docs/public/previews/`, and never commit a preview HTML whose referenced sidecar chunk is absent.
- Always generate previews with `npm run docs:previews` (or `npm run docs:verify-and-preview`), which copies `.js`, `.mjs`, and `.wasm` sidecars, invalidates cache entries with missing sidecars, and fails on any dangling reference (`npm run docs:previews:check` / `npm run docs:verify`).

## 5. Zero DOM XSS (Astro Docs & Scripts)

- **No unsafe HTML sinks:** Never interpolate untrusted, user-typed, query-string, or externally loaded values into `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, or Astro `set:html`.
- **Safe rendering:** Prefer DOM construction (`document.createElement`, `textContent`, `setAttribute`) over HTML string concatenation. When markup highlighting is required (e.g. search `<mark>` snippets), escape text strictly before wrapping or build text/mark nodes programmatically.
- **Strict `postMessage` validation:** Any `window.addEventListener('message', ...)` handler (such as the preview color-scheme bridge) must allowlist exact message types and primitive enum values (`"light" | "dark" | "system"`) and never pass message data into DOM HTML or CSS injection sinks.

## 6. Deep-Module Boundaries & Pure Contracts

- **Acyclic Contract graph:** Root `*.contract` modules must stay pure, self-contained, and acyclic. Test fixtures under `test/` must import `@k3th3r/exact-ui-sdk` or its declared subpath exports—never relative `../../<module>.contract` paths.
- **Isolated architectural zones:** Keep `docs/src/` (Astro app), `docs/scripts/` (docs build scripts), `scripts/` (repo tooling), root `*.mjs` (catalog/corpora), and `test/` decoupled. Cross-zone deep imports and circular runtime imports are rejected by `npm run boundary:check`.
- **Export ↔ documentation symmetry:** Every `package.json` subpath export must have a matching docs page, and every docs page / `<ApiReference>` / `<InstallCommand>` / `<ComponentPreview>` must point to an existing export or preview (`npm run docs:verify`).

## 7. Secret & Release Hygiene

- **Zero secrets in git:** Never commit private keys, `.env` files, `.npmrc` auth tokens, or API/cloud tokens (`npm run secret:check`).
- **Release safety:** Only release via PR-merged `main` commits with explicit owner approval before tagging `v*`; the pre-publish gate in [release.yml](.github/workflows/release.yml) must stay ahead of `npm publish --provenance --access public`.
