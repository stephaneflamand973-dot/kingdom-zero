# Kingdom Zero — studio Claude Code (Claude Code Game Studios)

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web (Vite 5.4.11; React 18)
- **Language**: TypeScript strict
- **Version Control**: Git with trunk-based development
- **Build System**: Vite — `npm run build` (the project's own scripts; no single-file build) ; tests `npm test` (Vitest, `tests/**/*.test.ts`)
- **Asset Pipeline**: the project's own, as it is (fonts via `@fontsource`, no external service)

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.


## Kingdom Zero — à lire avant tout

- Le jeu, son lancement, ses commandes et son architecture sont décrits dans `README.md` : il fait foi pour le code existant (`src/engine/` moteur pur, `src/` interface React).
- Le studio (agents, skills, hooks, règles de `.claude/`) vient de Claude Code Game Studios v1.3.0 (MIT, voir `.claude/LICENSE-claude-code-game-studios`). `/adopt` et `/setup-engine web` faits le 11/12/2026 (plan : `docs/adoption-plan-2026-12-11.md`).
- **Tâches planifiées de Stéphane** (« Kingdom Zero – Cycle de développement » et « Kingdom Zero – Playtest de nuit ») : elles tournent sans personne pour répondre, avec l'autorisation explicite de Stéphane (05/12/2026, confirmée le 11/12/2026). Pour elles, leur propre prompt remplace le « Collaboration Protocol » ci-dessous (demande d'accord avant d'écrire, pas de commit sans instruction). Elles gardent leurs propres limites : tests et build verts avant tout commit, aucun secret, aucune sauvegarde de joueur supprimée, aucun autre dépôt touché. Les sessions interactives suivent le protocole normalement.
- Playtests : skill de compte `playtest-humain` (jouer comme un humain, corriger peu, rejouer) ; `/playtest-report` du studio sert au rapport.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->
@docs/engine-reference/web/VERSION.md


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
