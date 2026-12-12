# Story 009: L'histoire, le pilote automatique et la lignée

> **Epic**: Kingdom Zero
> **Status**: Ready
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: (set by /dev-story)

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 10

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Keep : « le pilote Vivre une semaine » ; Goal : la lignée continue après la mort), scoped to this story:*

- [ ] Au pilote automatique, un chapitre qui s'ouvre arrête le cours des jours, comme une rencontre, et le bilan le dit.
- [ ] Après une succession, l'héritier ne rouvre pas l'histoire de son parent : elle reste lisible dans « Ton histoire », marquée comme celle de la génération précédente.
- [ ] Sur 3 simulations de 16 ans, aucun mort de faim, argent et objets exacts, intégrité 0, temps sous 40 ms par jour simulé.
- [ ] Une partie d'avant la story se charge et continue sans erreur, au pilote comme à la main.
- [ ] Un essai en jeu (navigateur) mène au moins jusqu'au deuxième chapitre.

---

## Implementation Notes

- `liveDays` (`src/engine/playerPower.ts`) s'interrompt déjà sur `state.encounter` : faire de même pour un chapitre ouvert.

---

## Out of Scope

- Story 007 : le récit.
- Story 008 : l'écran.

---

## Files

- src/engine/playerPower.ts
- src/engine/story.ts
- tests/histoire.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Integration — `tests/histoire.test.ts` et un essai en jeu documenté (README).

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: story 007, story 008
- Unlocks: None
