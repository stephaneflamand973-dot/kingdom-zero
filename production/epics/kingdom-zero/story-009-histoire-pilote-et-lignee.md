# Story 009: L'histoire, le pilote automatique et la lignée

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-12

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

- [x] Au pilote automatique, un chapitre qui s'ouvre arrête le cours des jours, comme une rencontre, et le bilan le dit.
- [x] Après une succession, l'héritier ne rouvre pas l'histoire de son parent : elle reste lisible dans « Ton histoire », marquée comme celle de la génération précédente.
- [x] Sur 3 simulations de 16 ans, aucun mort de faim, argent et objets exacts, intégrité 0, temps sous 40 ms par jour simulé.
- [x] Une partie d'avant la story se charge et continue sans erreur, au pilote comme à la main.
- [x] Un essai en jeu (navigateur) mène au moins jusqu'au deuxième chapitre.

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
- tests/phase5.test.ts
- tests/mercenaires.test.ts
- production/qa/evidence/histoire-essai-chapitre1-390x844.png
- production/qa/evidence/histoire-essai-chapitre2-390x844.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Integration — `tests/histoire.test.ts` et un essai en jeu documenté (README).

**Status**: [x] Created — `tests/histoire.test.ts` (3 tests de la story 009, dont un vu échouer sans l'arrêt du pilote) ; essai en jeu jusqu'au chapitre 2 (`production/qa/evidence/histoire-essai-chapitre{1,2}-390x844.png`) ; simulations et vieille partie (README)

---

## Dependencies

- Depends on: story 007, story 008
- Unlocks: None
