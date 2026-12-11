# Adoption Plan

> **Generated**: 2026-12-11
> **Project phase**: Production (inferred: 69 source files in `src/`; no `project.stage` yet)
> **Engine**: Not configured (Web reference docs present in `docs/engine-reference/web/`)
> **Template version**: v1.3.0
> **Workflow tier**: minimal (default — `modes.rigor` unset)

Work through these steps in order. Check off each item as you complete it.
Re-run `/adopt` anytime to check remaining gaps.

Note: the skill's inline config prefetch did not run in this session (repository
not trusted for inline shell); values were read directly from `project.yaml`
and `.claude/docs/technical-preferences.md`.

---

## Step 1: Fix Blocking Gaps

None. `project.yaml` exists and `migrate-v1-config.sh --dry-run` reports no legacy config.

---

## Step 2: Fix High-Priority Gaps

### 2a. Engine not configured
**Problem**: `engine.name` / version / language are unset in `project.yaml` and
`[TO BE CONFIGURED]` in `technical-preferences.md`, so engine-aware skills
(`/dev-story`, `/code-review`, `/architecture-decision`) cannot route to the Web specialist.
**Fix**: `/setup-engine web` (Vite 5 + React 18 + TypeScript strict; existing project, no starter).
**Time**: 5 min
- [ ] Engine recorded as Web

### 2b. No game brief (`design/game-brief.md`)
**Problem**: at the minimal tier the brief is the design record; it is missing.
Kingdom Zero's design lives in `README.md` (roadmap, phases, playtests).
**Fix**: `/reverse-document brief .` — write the one-page brief from the code and README,
without changing the README.
**Time**: 30 min
- [ ] `design/game-brief.md` written and reviewed by Stéphane

---

## Step 3: Bootstrap Infrastructure

Not on the minimal path — the brief's build order is the plan. Next:
`/create-stories` (or `/dev-story` once stories exist). The daily development
cycle keeps following the README roadmap until the brief exists.

---

## Step 4: Medium-Priority Gaps

### 4a. Naming conventions and performance budgets unset
**Problem**: `naming.*` and `performance.*` are unset; skills cannot check them.
Kingdom Zero already has one budget in practice: a simulated day must stay under 40 ms.
**Fix**: `/project-settings performance.<key>=…` and `naming.<key>=…`
(proposed: simulated-day budget 40 ms; existing camelCase TS / PascalCase React components).
**Time**: 15 min
- [ ] Performance budget recorded
- [ ] Naming conventions recorded

---

## Step 5: Optional Improvements

### 5a. Forbidden patterns / allowed libraries empty
**Problem**: `technical-preferences.md` lists none (empty by design).
**Fix**: fill when a rule emerges (e.g. no network service, `@fontsource` fonts only).
**Time**: 5 min
- [ ] Reviewed

---

## What to Expect from Existing Stories

No stories exist yet. Nothing to migrate.

---

## Re-run

Run `/adopt` again after completing Step 2 to verify all high gaps are resolved.
Review mode resolves to the `modes.rigor` default (minimal → solo), unless something pins it.
