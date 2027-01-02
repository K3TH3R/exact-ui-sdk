---
name: model-guidelines
description: >-
  Route @k3th3r/exact-ui-sdk work across Gemini 4 Neon, Gemini Helium / Gemini 4
  Hydrogen, Gemini 4 Carbon, GPT-6.3 Astra (UI/contract architecture, blind PBT
  & a11y tests, read-only audits), and Claude Opus 5.5 via Antigravity (readable
  multi-file build, contract framing, minimal wiring).
---

# Model Guidelines

Gemini 4 Neon, Gemini Helium (with Gemini 4 Hydrogen as fallback where Helium is not advertised), and Claude Opus 5.5 (via Antigravity) co-lead execution for `@k3th3r/exact-ui-sdk` threads. **GPT-6.3 Astra** is the primary engine for **design** (Astro docs/preview UI, diagrams, and pure `.contract` / accessibility state-machine architecture) and **default-on read-only code auditing**; **Claude Opus 5.5** via Antigravity writes clean, readable multi-file `.contract`/Astro/script code, enforces brief adherence, and handles minimal-surface wiring and tunnel-vision breakouts; **Gemini 4 Neon** owns planning, verification, docs prose/guides, audit simplification, and last-mile follow-through; **Gemini Helium** (falling back to **Gemini 4 Hydrogen** on Antigravity pools that do not advertise Helium yet) runs fast, scoped parallel worker steps and serves as Antigravity's Orchestrator executor; **Gemini 4 Carbon** handles deep long-horizon Gemini analysis when a single Gemini seat needs maximum depth.

## Authoritative references

- Operating commands, branching, Conventional Commits, and Rule-to-Enforcer table: [AGENTS.md](../../../AGENTS.md)
- Review-only accessibility, WebKit, CSS cascade, preview-chunk, DOM XSS, and module-boundary standards: [CODING_STANDARDS.md](../../../CODING_STANDARDS.md)
- Upstream Expo Exact gaps and workaround boundaries: [exact-requests.md](../../../exact-requests.md)

## Roster & T3 Code targets

Call `orchestrator_capabilities` once per thread before the first `delegate_task` to confirm active provider IDs, advertised model labels/IDs, and supported options. Use only advertised IDs and option names—never invent model IDs, never pass `xhigh` to `gemini-4-carbon`, never copy Codex/Claude (`effort`/`ultracode`/`fastMode`) options onto Antigravity targets, and never delegate to disabled providers. Treat Antigravity's 3P Claude pool as shared, finite capacity rather than an unlimited direct subscription.

| Role | Model (advertised label) | Target (`provider` / `model`) | Default options |
| :--- | :--- | :--- | :--- |
| **Planner / Verifier / Docs Prose & Audit Triage** | Gemini 4 Neon / Gemini Neon | Active Antigravity provider / `gemini-4-neon` | Current thread or `thought_level: "high"` (earn `"xhigh"` for complex multi-file planning; `"low"` for routing/classification) |
| **Primary Fast Gemini Worker & Orchestrator Executor** | Gemini Helium | Active Antigravity provider advertising `gemini-helium` | `thought_level: "high"` default (`"medium"` on latency-sensitive tool turns; `"low"` for routing/extraction; `"xhigh"` for harder scoped steps) |
| **Fallback Fast Gemini Worker (non-Helium pools)** | Gemini 4 Hydrogen / Gemini Hydrogen | Active Antigravity provider / `gemini-4-hydrogen` (when `gemini-helium` is not advertised) | `thought_level: "high"` default (`"medium"` on latency-sensitive turns; `"low"` for routing/extraction; supports `"xhigh"`) |
| **Deep Long-Horizon Gemini Worker** | Gemini 4 Carbon / Gemini Carbon | Active Antigravity provider / `gemini-4-carbon` | `thought_level: "medium"` default (`"high"` for multi-file architecture/migration/security depth; **no `xhigh`**) |
| **Primary Design / Fast Swarms / Audits** | GPT-6.3 Astra | `codex` / `gpt-6.3-astra` | `reasoningEffort: "high"` + `serviceTier: "priority"` (`"xhigh"` for hard audits/specs; `"low"`/`"medium"` + `"priority"` for pinned parallel swarms) |
| **Co-Lead / Readable Build, Contract Framing & Breakouts** | Claude Opus 5.5 | Active Antigravity provider advertising `claude-opus-5-5` | `thought_level: "high"` (supports `"low"`/`"medium"`/`"high"`; default `"medium"`) |

Other advertised models discovered via `orchestrator_capabilities`—including Antigravity **Orchestrator** presets (`gemini-pro-orchestrator-neon` pairing Neon + Helium/Hydrogen, and `gemini-pro-orchestrator` pairing Carbon + Helium/Hydrogen; no standalone `thought_level` override), `claude-sonnet-5-5` on Antigravity, and `gpt-6.2-sol`/`GPT-6.1 Terra`/`gpt-6-luna` on Codex—may be used when returned by discovery and fit for the task.

## Model strengths, failure modes & cost-per-task

- **Current operating split** *(revisit at the next major model release)*: **Astra** leads design (Astro docs UI/CSS/layout, diagrams, and pure `.contract` / ARIA state-machine design), fast pinned Codex parallel execution (`low`/`medium` + `priority`), and default-on read-only auditing (`high`/`xhigh`); **Claude Opus 5.5** (via Antigravity) sets tight briefs/contracts, writes clean multi-file `.contract`/JS/Astro code, and handles selective minimal-surface glue/breakouts; **Gemini 4 Neon** owns planning/verification, docs prose/guides, large-context research, and audit simplification; **Gemini Helium** (with **Gemini 4 Hydrogen** as fallback on pools that do not advertise Helium yet) handles fast, scoped parallel worker steps (component/corpus mapping, docs maintenance sweeps, bounded slices) and Antigravity Orchestrator execution; **Gemini 4 Carbon** takes deep long-horizon Gemini analysis or serves as deep-reasoning failover.
- **How Gemini Helium and Gemini 4 Hydrogen fit together:** Google launched **Gemini Helium** (Dec 2026) in **Gemini 4 Hydrogen's** efficiency and price tier ($1.50/$7.50 per 1M tokens) as its stronger, faster successor and Antigravity's default Orchestrator executor. At `high`, Helium matches Hydrogen's top intelligence with >40% fewer output tokens; at `xhigh`, it runs up to 2× faster with fewer repeat file reads, reverts, and coding shortcuts. **Prefer `gemini-helium` whenever the target provider advertises it**; **use `gemini-4-hydrogen` on pools where Helium is not advertised yet** or as an alternate Gemini worker pool during cooldowns. Hand each fast worker one scoped step, its allowed files, and an explicit check—never an unconstrained whole task.
- **Real-world failure modes to engineer around:**
  - **GPT-6.3 Astra:** Best-in-class on UI/layout craft, `.contract` algebra/edge cases, DOM XSS, and WebKit/a11y auditing—but invents incompatible symbol/export names when a brief leaves contracts implicit, loses subtle bug-finding depth at `low`/`medium` vs. `high`, writes obscure code, overcomplicates tooling/build wiring, suffers from **tunnel vision** when stuck, leaks internal technical/TODO status text into docs prose and component labels, pads audits with overengineered suggestions, and often pauses before finishing verification/sync commands (`catalog:update`, `docs:sync`).
  - **Claude Opus 5.5 (and Sonnet 5.5 via Antigravity):** Clean, readable `.contract`/Astro/script code and strong brief adherence—but can bloat code with comment walls or low-value tests unless constrained, and can miss subtle WebKit bounding-box, ARIA roving-tabindex, or DOM XSS edge cases that Astra catches.
  - **Gemini 4 Neon & Gemini 4 Carbon:** Proactive, flexible perspective, clean user-facing docs/guides (Neon), and strong at simplifying overcomplicated audits—but slower with larger diffs on direct coding, and shallower on WebKit/ARIA/XSS/Contract edge cases than Astra. Never ship Gemini-written production code without a Lane 4 Astra read-only audit.
  - **Gemini Helium & Gemini 4 Hydrogen (fast scoped workers):** Built for lower latency and parallel subagent execution—still require explicit step/file/check scoping, a **2-failure escalation rule** (stop and report back to the planner if a tool call or check fails twice), and the **same mandatory Lane 4 Astra read-only audit safeguard** whenever they touch production code.
  - **Testing across all models:** No model handles test completeness reliably on its own. Anchor coverage mechanically via `npm run test:pbt`, `bun test-web.mjs` (including WebKit when touching focus/top-layer/pointer geometry), `app.ax.mjs` assertions, `npm run fuzz:ui`, `npm run catalog:check`, `npm run docs:verify`, and `npm run boundary:check`.

## Delegation lanes

### Tier 0 — Solo Fast Ship, Docs Prose & Fast Research (Gemini Neon planner + Helium/Hydrogen workers; no production logic)
Handle documentation prose (`docs/src/content/docs/`), README/migration guides, `exact-requests.md` updates, and pure cosmetic copy edits directly in **Gemini 4 Neon**. Keep everyday docs prose off Astra so internal technical/TODO details never leak into user-facing text. For parallel codebase/corpus mapping or routine mechanical doc sweeps, fan out scoped workers on **Gemini Helium** (or **Gemini 4 Hydrogen** fallback) using `medium` on latency-sensitive turns and `low` for classification/extraction.

- **No solo production code from Gemini:** Do **not** treat `.contract` components/behaviors (`src/`), docs scripts (`docs/scripts/`), Astro runtime scripts, or repo tooling (`scripts/`) as Tier 0. Route implementation through Lanes 1, 3, or 5 and always run a **Lane 4 Astra read-only audit** before merging.

### Lane 1 — Pure `.contract` & ARIA Architecture → Readable Build (`Astra` designs fenced contract → `Opus 5.5` or pinned `Astra` builds → `Astra` audits)
Push pure state-machine, math/color/date, and ARIA keyboard/focus contract design to Astra before implementing components or core behaviors under `src/`. (When a read-only deep architectural/migration comparison in Gemini is preferred, **Gemini 4 Carbon** at `high` is the deep-job seat.)
1. **Frame and fence the brief:** Driving co-lead checks `exact-requests.md`, `CODING_STANDARDS.md`, and `package.json` subpath exports, explicitly pinning exported `.contract` symbol names and acyclic module boundaries.
2. **Delegate design/core logic to Astra (tightly scoped write, `high`/`xhigh`):** grant write access **only** to target `src/**/*.contract` files; forbid unrequested exports, cross-zone deep imports, or docs prose edits.
3. **Implement, sync, verify, and audit:** Implement readable component/fixture code in **Claude Opus 5.5** via Antigravity or pinned **Astra `low`/`medium` (`priority`)** slices. Driving co-lead runs `npm run catalog:update`, `npm run docs:sync`, `npm run catalog:check`, `npm run docs:check`, `npm run docs:verify`, `npm run boundary:check`, `EXACT=.exact/checkout npm run test:pbt`, and `bun test-web.mjs`.

### Lane 2 — Fresh-Context Adversarial, PBT & Accessibility Tests (`Astra` writes blind → mechanical verification)
Use for pure-helper algebraic properties (`test:pbt`), ARIA tree & keyboard traversal (`test/<name>/app.ax.mjs`), Bombadil fuzz specs (`fuzz:ui`), and DOM XSS / `postMessage` boundary tests.
1. **Delegate to Astra (tightly scoped write, blind context):** pass **only** the public component/behavior contract, `CODING_STANDARDS.md`, and target test paths (`test/<name>/`, `scripts/*.test.mjs`). Withhold implementation internals so assertions verify real behavior.
2. **Validate mechanically (driving co-lead):** run `npm run test:pbt`, `npm run bombadil:check`, `npm run test:unit`, and `bun test-web.mjs` (full Chromium + WebKit when touching focus, top-layer, popover anchoring, or pointer geometry).

### Lane 3 — Astro Docs UI, CSS Cascade & Preview Styling (`Astra` with Copy & Preview-Isolation Firewall)
Default to **Astra** for Astro layout/component styling (`docs/src/components/`, `docs/src/styles/global.css`) and visual polish.
1. **Gemini Neon drafts and locks 100% of docs copy first:** author all headings, prose, callouts, and labels before styling work begins.
2. **Delegate layout/CSS/component craft to Astra (tightly scoped write to Astro/CSS files):** pass locked copy verbatim and require `CODING_STANDARDS.md` rules (Tailwind v4 `@layer`, `light-dark(...)`, `-exact-system-gray` ≥3:1 interactive edges, no `button:active` scale transforms on role widgets, zero unsafe HTML sinks).
   - **Hard copy & UI-leak firewall:** forbid Astra from altering prose or leaking internal technical/TODO status text into docs UI.
3. **Build previews and verify (driving co-lead):** never hand-copy preview chunks; run `EXACT=.exact/checkout npm run docs:verify-and-preview` and `npm run docs:build && npx tsc -p docs/tsconfig.json --noEmit`.

### Lane 4 — Default-On Read-Only Code Audits & Audit Simplification (`Astra` audits → `Gemini Neon` simplifies; `Opus 5.5` drift check)
- **Neutral defensive wording:** Frame security and DOM safety reviews around defensive invariants (e.g., "safe DOM node construction", "allowlisted `postMessage` schema", "acyclic module boundaries") rather than exploit/attack framing so read-only Codex (`gpt-6.3-astra`) reviews do not hit cybersecurity false positives.
- **Default-on deep code & standards audit (`Astra` `high`/`xhigh`, strictly `READ-ONLY`):** Run Astra read-only before merge on **all production code changes** (`src/`, `docs/src/`, `docs/scripts/`, `scripts/`, `test-web.mjs`), especially any Gemini-written code (Neon, Helium, Hydrogen, or Carbon). Pass the diff, touched files, and [CODING_STANDARDS.md](../../../CODING_STANDARDS.md). Require no code edits, no full-module rewrites, and at most 8 findings tiered as:
  - `P0` — Concrete bug, DOM XSS / unsafe HTML sink, broken ARIA/focus/IME contract, WebKit hit-testing/transform regression, dangling preview chunk, or leaked secret/token.
  - `P1` — Missing `app.ax.mjs` or PBT coverage, broken export↔docs parity, cross-zone import violation, or `-exact-separator` used on interactive input edges.
  - `P2` — Optional defensive hardening or styling polish (non-blocking).
- **Audit simplification & triage (`Gemini Neon`, escalating conflicts to `Opus 5.5` or user):** Fix every evidence-backed `P0`/`P1`, discard overengineered `P2` suggestions with a one-line rationale, and cap review loops at **two rounds**—if blockers remain after Round 2, escalate directly to the user.

### Lane 5 — Parallel Workers (Astra / Helium / Hydrogen), Deep Jobs (Carbon), Minimal Wiring & Breakouts (`Opus 5.5`)
- **Pinned Parallel Swarms (`codex/gpt-6.3-astra`, `low`/`medium` + `serviceTier: "priority"`):** Fast, lean parallel workers for independent `.contract`/corpus/test slices and mechanical refactors. Always pin exact exported symbol names and file lists in the brief.
- **Scoped Fast Gemini Workers (`gemini-helium` primary; `gemini-4-hydrogen` fallback):** Parallel workers for scoped component/corpus mapping, docs sweeps, and bounded steps (paired with **Gemini 4 Neon** as planner/verifier, or via Antigravity `gemini-pro-orchestrator-neon`). Give each worker one scoped step, its allowed files, and its acceptance check; use `medium` for latency-sensitive turns and `low` for routing/extraction; stop and report after two failed tool calls or checks; always run a Lane 4 Astra read-only audit on any production diff.
- **Deep Long-Horizon Gemini Seat (`gemini-4-carbon`, `medium` default / `high` for deep architecture, no `xhigh`):** Use for complex read-only migration design (such as upstream Exact version upgrades) or deep failover during Codex/Opus cooldowns.
- **Claude Opus 5.5 via Antigravity:** Use for readable multi-file `.contract`/Astro/script builds, tight brief framing, minimal-surface build-script wiring, and tunnel-vision breakouts whenever Astra stalls twice. Keep delegations focused (finite 3P pool, max 2 concurrent per pool), forbid comment walls and junk tests, and follow with a Lane 4 Astra read-only audit.

## Cross-lane guardrails

1. **Brief contract & scope fence:** every `delegate_task` brief must state (a) exact writable file list or `READ-ONLY`, (b) exact exported `.contract`/TS signatures whenever delegating to Astra, (c) one scoped step + explicit acceptance check whenever delegating to fast Gemini workers (`gemini-helium` / `gemini-4-hydrogen`), (d) authoritative repo paths to read, (e) explicit bans (no manual preview-chunk copying; no copy/UI leaks for Astra; no comment walls or junk tests for Claude), and (f) required output format.
2. **Zero Astra prose or UI leaks:** never ship docs prose, component copy, or internal/TODO status text authored by Astra.
3. **Mandatory audit & mechanical verification:** never ship production code (especially Gemini-written code from Neon, Helium, Hydrogen, or Carbon) without a Lane 4 Astra read-only audit and full `.githooks/pre-push` checks (`secret:check`, `boundary:check`, `catalog:check`, `docs:check`, `docs:verify`, `bombadil:check`, `test:unit`, `test:pbt`).
4. **Tunnel-vision & 2-failure circuit breaker:** if Astra or a fast Gemini worker (Helium/Hydrogen) fails the same check twice on one approach, stop iterating immediately—return to the planner (**Gemini 4 Neon**), reframe with **Claude Opus 5.5** (via Antigravity), or escalate to the user.
5. **Branch, Conventional Commit & release discipline:** never push directly to `main`, never push `v*` tags without explicit owner approval (auto-publishes to npm), never bypass `.githooks/pre-push` or `.githooks/commit-msg` (`--no-verify`), and include a bulleted `What changed` / `Verification` commit body.
6. **Fresh re-checks & hard Round-2 escalation:** every review round uses a new `delegate_task` with the updated diff and prior findings. Cap review loops at two rounds and escalate remaining blockers to the user.
7. **429 Cooldown Circuit Breaker & 3P Pool Discipline:** keep concurrent Antigravity 3P Claude delegations modest (at most **2** in flight per pool). On the first HTTP 429 cooldown from any provider/model, skip immediate retries and fail over to `codex/gpt-6.3-astra` (`reasoningEffort: "high"`, `serviceTier: "priority"`) or an available Gemini model (`gemini-4-neon`, `gemini-helium`, `gemini-4-hydrogen`, or `gemini-4-carbon`) discovered via `orchestrator_capabilities`. Never treat a safety/cybersecurity refusal as a quota error or route around one.
