# Story 010: Des habitants s'engagent comme escortes

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-12

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 11

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Keep : « le monde qui vit sans le joueur » ; Challenge : « un bon équilibre »), scoped to this story:*

- [x] Quand un convoi de grain ou une caravane marchande part d'une localité, un ou deux habitants aptes au combat et sans travail ce jour-là (garde ou soldat hors service, journalier sans place) peuvent s'engager comme escorte, si celui qui paie (le marché pour le grain, le marchand pour sa caravane) en a les moyens.
- [x] L'escorte est payée au départ, d'une caisse à une bourse (rien n'est créé ni détruit), selon la même solde que celle offerte au joueur (`ESCORT_PAY_PER_HOUR`, `ESCORT_PAY_MIN`).
- [x] L'escorte voyage vraiment avec le convoi : elle est sur la route du convoi à chaque heure du trajet, se bat en cas d'embuscade (elle réduit déjà le risque, `GRAIN_CONVOY_GUARD_DETERRENCE`), puis rentre chez elle.
- [x] Un convoi que le joueur escorte peut aussi avoir des escortes PNJ ; le joueur voit leurs noms dans l'offre et dans le récit de l'embuscade.
- [x] Tests unitaires : engagement, paiement exact, présence sur la route, retour au foyer, et aucune escorte si le payeur n'a pas de quoi.

---

## Implementation Notes

- `escortIds` existe déjà sur les convois et caravanes ; `grainConvoyGuards` et `convoyGuards` (`src/engine/gangs.ts`) les comptent quand ils sont sur la route.
- Le déplacement peut suivre `convoyRoad` heure par heure.

---

## Out of Scope

- Story 011 : la mesure d'équilibrage et le récit dans les nouvelles.

---

## Files

- src/engine/escort.ts
- src/engine/incidents.ts
- src/engine/trade.ts
- src/engine/sim.ts
- src/engine/playerPower.ts
- tests/escortes-habitants.test.ts
- tests/playtest-intendant.test.ts (fixture : argent de fondation garanti, le monde diverge)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: Test: `tests/escortes-habitants.test.ts` — doit passer.

**Status**: [x] Créé — 5 tests, passent (suite complète : 334/334)

---

## Dependencies

- Depends on: story 002 (escorte du joueur)
- Unlocks: story 011
