# Story 004: La réputation se compte par localité

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-12

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 9

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Keep : « la possibilité d'évoluer » ; References : Kingdom Come, l'évolution du personnage), scoped to this story:*

- [x] La réputation du joueur dans une localité se calcule sur l'opinion de ses habitants, avec la même formule et les mêmes paliers qu'aujourd'hui (« Inconnu », « Ordinaire », « Apprécié », « Respecté », « Mal vu », « Méprisé » ; `reputation`, `reputationLabel`, `src/engine/social.ts`).
- [x] Un service rendu à une localité (convoi escorté jusqu'à elle, aide, commande livrée) fait monter la réputation de cette localité, sans changer celle d'une localité où personne ne l'a su.
- [x] La réputation d'ensemble affichée aujourd'hui et ce qui en dépend (rang « Notable », réputation d'au moins 15) donnent les mêmes résultats qu'avant sur une même partie.
- [x] Rien de nouveau n'est sauvegardé (la réputation se calcule) : une partie d'avant la story se charge et affiche ses réputations locales.
- [x] Le temps moyen par jour simulé reste sous `performance.sim_day_budget_ms` (40 ms) sur 3 simulations de 16 ans.

---

## Implementation Notes

- Les relations portent déjà tout (`Character.relations`, `modifyRelation`) : grouper par localité de résidence (`residents`, `settlementIdOf`), sans nouveau compteur.
- Garder la règle « sous dix connaissances, les autres comptent comme neutres », appliquée localité par localité.

---

## Out of Scope

- Story 005 : l'affichage.
- Story 006 : les effets en jeu (embauche, accueil des inconnus).

---

## Files

- src/engine/social.ts (`localReputation`, `reputationByPlace`)
- tests/reputation-locale.test.ts (5 tests)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: Test: waived at qa.level minimal (advisory). Prévu quand même : `tests/reputation-locale.test.ts`.

**Status**: [x] Created — `tests/reputation-locale.test.ts` (5 tests) ; 307/307 au total ; sauvegarde du code d'avant
la story (28 jours au pilote) chargée ; 3 simulations de 16 ans (graines 42, 7, 11) : 0 mort de faim, argent et
objets exacts, intégrité 0, 33,8 à 36,1 ms par jour (trois simulations en même temps sur la machine).

---

## Dependencies

- Depends on: None
- Unlocks: `production/epics/kingdom-zero/story-005-reputation-a-l-ecran.md`, `production/epics/kingdom-zero/story-006-reputation-ouvre-des-portes.md`
