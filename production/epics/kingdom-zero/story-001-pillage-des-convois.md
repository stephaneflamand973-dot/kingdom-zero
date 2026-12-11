# Story 001: Les brigands peuvent piller les convois de grain

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-11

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

- [x] Un convoi de grain en route (`state.convoys`) peut être attaqué par une bande de brigands présente sur sa route, avec le même calcul de risque que les caravanes (`ambushRisk`, `src/engine/gangs.ts`).
- [x] Le grain pillé passe de la cargaison au butin de la bande : la somme de grain du monde reste exacte (contrôle d'intégrité à 0).
- [x] Un convoi peut partir avec des gardes ; des gardes en nombre réduisent le risque ou repoussent l'attaque, comme pour les caravanes (`convoyGuards`).
- [x] Un pillage est un fait du journal, avec témoins, et la localité qui attendait le grain le sait (nouvelles, rumeurs).
- [x] Un convoi d'urgence pillé laisse la localité en manque, et un nouveau convoi peut repartir ; sur 3 simulations de 16 ans (graines différentes), aucun mort de faim, argent et objets exacts.
- [x] Le temps moyen par jour simulé reste sous le budget de `performance.sim_day_budget_ms` (40 ms) sur ces simulations.
- [x] Une sauvegarde d'avant ce changement se charge sans erreur, ses convois en route compris.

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

- src/engine/gangs.ts (`grainConvoyAmbushes`, `convoyRoad`, `grainConvoyGuards`, constantes `GRAIN_CONVOY_*`)
- src/engine/sim.ts (appel horaire)
- src/engine/types.ts (`GrainConvoy.ambushed`, `GrainConvoy.escortIds`, facultatifs : aucune migration)
- src/engine/playerPower.ts (`autoSteward` : la solde de l'escorte du joueur passe avant la réserve de son affaire ; régression révélée par `tests/phase13.test.ts`)
- tests/convois-pillage.test.ts (6 tests)
- tests/phase14.test.ts (mesure sur 18 mondes au lieu de 9)
- README.md

Vérification (2026-12-11) : `npx tsc --noEmit -p .`, `npm test` (289 sur 289) ; 3 simulations de 16 ans (graines 42, 7, 11) : 9 pillages sur 45 convois, 0 mort de faim, argent et objets exacts, intégrité 0, 25,5 à 26,9 ms par jour simulé ; sauvegarde faite avec le code d'avant (convoi en route) rechargée puis jouée 30 jours sans erreur ; navigateur mobile 390×844 et ordinateur : partie, « Vivre une saison », rechargement, aucune erreur console.

Remarque sur le critère 3 : le mécanisme d'escorte est en place et testé (`escortIds`), mais aujourd'hui seuls les patrouilles et, à la story 002, le joueur défendent les convois ; aucun PNJ n'est engagé comme garde.

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: Test: waived at qa.level minimal (advisory). Prévu quand même : `tests/convois-pillage.test.ts`, et le bilan des simulations de 16 ans dans le README.

**Status**: [x] `tests/convois-pillage.test.ts` (6 tests, vus en échec sans le changement)

---

## Dependencies

- Depends on: None
- Unlocks: `production/epics/kingdom-zero/story-002-escorter-un-convoi.md`
