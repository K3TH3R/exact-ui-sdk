# AGENTS.md — `@k3th3r/exact-ui-sdk`

Concise operating instructions for coding agents working in `K3TH3R/exact-ui-sdk` (Expo Exact `.contract` UI SDK + Astro docs site in `docs/`).

For review-only quality, accessibility, WebKit, CSS cascade, and DOM XSS standards, read [CODING_STANDARDS.md](CODING_STANDARDS.md). For multi-model delegation and review routing, read [.agents/skills/model-guidelines/SKILL.md](.agents/skills/model-guidelines/SKILL.md).

## First-Time Setup

```bash
npm install --no-package-lock
npm --prefix docs ci
npm run exact:setup                 # Clones & pins .exact/checkout to compatibility.json#exact
git config core.hooksPath .githooks # Enables the pre-push verification hook
```

## Core Commands

| Task | Command |
| --- | --- |
| Catalog & README snippet parity | `npm run catalog:check` / `npm run catalog:update` |
| Docs generated data sync | `npm run docs:check` / `npm run docs:sync` |
| Docs links, anchors, export parity & preview chunks | `npm run docs:verify` |
| Build component previews (+ auto-copy sidecars) | `EXACT=.exact/checkout npm run docs:previews` (`-- --only dialog,tabs`) |
| Full docs preview + verify + build + typecheck | `EXACT=.exact/checkout npm run docs:verify-and-preview` (`-- --skip-previews`, `-- --serve`) |
| Astro static build & typecheck | `npm run docs:build && npx tsc -p docs/tsconfig.json --noEmit` |
| Module boundary & acyclic dep check | `npm run boundary:check` |
| Whole-repo tracked secret scan | `npm run secret:check` |
| Tooling unit tests | `npm run test:unit` (`node --test scripts/*.test.mjs`) |
| Bombadil TypeScript check | `npm run bombadil:check` |
| Pure-helper property-based tests (PBT) | `EXACT=.exact/checkout npm run test:pbt` |
| Web & a11y fixture tests (single / Chromium-only / all) | `EXACT=.exact/checkout bun test-web.mjs --fixture test/dialog` (`--chromium-only`) |
| Bombadil UI fuzzer (single / pilot suite) | `EXACT=.exact/checkout npm run fuzz:ui -- --fixture test/dialog --time 15s` / `-- --suite pilot` |

## Branching, PR, & Release Discipline

- **Never push directly to `main`.** Always create a feature branch and open a pull request.
- **Use Conventional Commits for all commits and PR titles:** `<type>[optional (scope)][!]: <short summary>` (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`, `style`, `revert`), enforced by [.githooks/commit-msg](.githooks/commit-msg).
- **Always include a commit body and avoid empty PR descriptions:** Include a short bulleted body (`What changed` / `Verification`) on commits, prefer a single squashed commit for small PRs so GitHub auto-fills the PR title and body, and when providing a manual GitHub PR link, use `https://github.com/K3TH3R/exact-ui-sdk/compare/main...<branch>?expand=1&title=<urlencoded>&body=<urlencoded>` so the PR opens pre-populated (fallback template: [.github/pull_request_template.md](.github/pull_request_template.md)).
- **Never push any `v*` tag without explicit owner approval.** Pushing a `v*` tag triggers [release.yml](.github/workflows/release.yml) and auto-publishes `@k3th3r/exact-ui-sdk` to npm via OIDC Trusted Publishing.
- **Never hand-copy preview chunks** (`*-glue-*.js`, `*.mjs`, `*.wasm`) into `docs/public/previews/`. Run `npm run docs:previews` (or `npm run docs:verify-and-preview`), which copies sidecar chunks and verifies zero dangling references automatically.
- After editing any `.contract` example, `docs/REFERENCE.md`, or `compatibility.json`, run `npm run catalog:update` + `npm run docs:sync` and verify `npm run catalog:check` and `npm run docs:check` pass.
- Check [exact-requests.md](exact-requests.md) before adding heavy workarounds for upstream Expo Exact gaps.

## Rule-to-Enforcer Table

Every non-negotiable repo invariant is backed by a deterministic automated enforcer:

| Rule | Enforcer | Where It Runs |
| --- | --- | --- |
| Text inputs/textareas use `-exact-system-gray` (≥3:1), never `-exact-separator` | `npm run catalog:check` ([catalog.mjs](catalog.mjs)) | Pre-push, CI, Release |
| `CATALOG.md`, `compatibility.json`, reference snippets & `package.json` exports stay in sync | `npm run catalog:check` ([catalog.mjs](catalog.mjs)) | Pre-push, CI, Release |
| Generated Astro docs data (`docs/src/data/generated/*.json`) stays in sync | `npm run docs:check` ([docs/scripts/sync-docs-data.mjs](docs/scripts/sync-docs-data.mjs)) | Pre-push, CI |
| Every exported `.contract` has a docs page; zero broken cross-links, anchors, or `src/index.contract` symbols | `npm run docs:verify` ([scripts/check-docs.mjs](scripts/check-docs.mjs)) | Pre-push, CI |
| Zero dangling `--inline` preview dynamic chunks (`*-glue-*.js`, `*.mjs`, `*.wasm`) | `npm run docs:previews:check` ([docs/scripts/build-previews.mjs](docs/scripts/build-previews.mjs)) & `npm run docs:verify` | Pre-push, CI |
| Zero cross-package deep imports and zero circular runtime / Contract dependencies | `npm run boundary:check` ([scripts/check-boundaries.mjs](scripts/check-boundaries.mjs)) | Pre-push, CI |
| Zero private keys, tokens, or tracked credential files | `npm run secret:check` ([scripts/check-secrets.mjs](scripts/check-secrets.mjs)) | Pre-push, CI, Release |
| Pure Contract helpers satisfy algebraic/boundary properties with zero runtime traps | `npm run test:pbt` ([scripts/test-properties.mjs](scripts/test-properties.mjs)) | Pre-push, CI, Release, Nightly |
| Bombadil spec type-safety & tooling invariants | `npm run bombadil:check` & `npm run test:unit` | Pre-push, CI, Nightly |
| Interactive web & ARIA behavior (Chromium smoke in CI; Chromium + WebKit locally) | `bun test-web.mjs` ([test-web.mjs](test-web.mjs)) | CI smoke, local dev |
| Astro docs static build & TypeScript strictness | `npm run docs:build` & `npx tsc -p docs/tsconfig.json --noEmit` | CI, Pages deploy |
| Conventional Commits subject format (`type(scope): summary`) | [.githooks/commit-msg](.githooks/commit-msg) | Local commit |
| No unapproved `main` or `v*` tag pushes; release tags match `package.json` version | [.githooks/pre-push](.githooks/pre-push) & [.github/workflows/release.yml](.github/workflows/release.yml) | Local push, Release |
