# Story 001: Les brigands peuvent piller les convois de grain

> **Epic**: Kingdom Zero
> **Status**: Ready
> **Layer**: Core
> **Type**: Logic
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: (set by /dev-story)

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 8

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Challenge : « un bon équilibre » entre la survie et les choix ; Keep : le monde qui vit sans le joueur), scoped to this story:*

- [ ] Un convoi de grain en route (`state.convoys`) peut être attaqué par une bande de brigands présente sur sa route, avec le même calcul de risque que les caravanes (`ambushRisk`, `src/engine/gangs.ts`).
- [ ] Le grain pillé passe de la cargaison au butin de la bande : la somme de grain du monde reste exacte (contrôle d'intégrité à 0).
- [ ] Un convoi peut partir avec des gardes ; des gardes en nombre réduisent le risque ou repoussent l'attaque, comme pour les caravanes (`convoyGuards`).
- [ ] Un pillage est un fait du journal, avec témoins, et la localité qui attendait le grain le sait (nouvelles, rumeurs).
- [ ] Un convoi d'urgence pillé laisse la localité en manque, et un nouveau convoi peut repartir ; sur 3 simulations de 16 ans (graines différentes), aucun mort de faim, argent et objets exacts.
- [ ] Le temps moyen par jour simulé reste sous le budget de `performance.sim_day_budget_ms` (40 ms) sur ces simulations.
- [ ] Une sauvegarde d'avant ce changement se charge sans erreur, ses convois en route compris.

---

## Implementation Notes

- Réutiliser la mécanique des caravanes (`caravanAmbushes`, `ambushRisk`, `convoyGuards` dans `src/engine/gangs.ts`) au lieu d'en écrire une seconde.
- Les convois de grain (`src/engine/incidents.ts`, vers la l. 150-185) n'ont aujourd'hui ni route ni gardes : leur donner ce qu'il faut pour que le calcul s'applique.
- Tout changement d'équilibrage se mesure par simulation avant livraison (règle des cycles).

---

## Out of Scope

- Story 002 : le joueur qui s'engage comme escorte.
- Story 003 : l'affichage sur mobile.

---

## Files

- src/engine/incidents.ts
- src/engine/gangs.ts
- src/engine/types.ts
- src/engine/save.ts (migration, si le format des convois change)
- tests/convois-pillage.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: Test: waived at qa.level minimal (advisory). Prévu quand même : `tests/convois-pillage.test.ts`, et le bilan des simulations de 16 ans dans le README.

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: `production/epics/kingdom-zero/story-002-escorter-un-convoi.md`
