# Story 012: L'auberge annonce les départs

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/game-brief.md`
**Requirement**: Brief MVP feature 12

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Who it's for : un joueur sur mobile ; idée laissée de côté le 12/12 (README, story 003)), scoped to this story:*

- [x] À l'auberge, un tableau « Départs annoncés » dit quels convois de grain et caravanes partiront de la localité dans les trois jours qui viennent, avec leur destination et le jour, quand ils sont prévisibles (convois de routine du lundi, caravanes dont le marchand est en ville et prépare son départ).
- [x] Rien n'est annoncé qui ne partira pas : chaque départ annoncé correspond à une règle du moteur, et un test le vérifie sur plusieurs jours de simulation.
- [x] L'annonce dit, en une phrase, qu'on pourra proposer son escorte au départ.
- [x] Sur un écran de 390 × 844, rien ne déborde ni ne crée de défilement horizontal ; le même écran reste correct en 1280 × 800.
- [x] Une capture mobile et une capture ordinateur de chaque écran touché sont conservées dans `production/qa/evidence/`.

---

## Implementation Notes

- Les convois de routine partent le lundi (`grainConvoy(state, sid, true)`, `src/engine/incidents.ts`).

---

## Out of Scope

- Prévoir les convois d'urgence (ils dépendent de la faim du jour).

---

## Files

- src/engine/trade.ts
- src/engine/types.ts
- src/engine/sim.ts
- src/engine/economy.ts
- src/engine/charter.ts
- src/engine/finance.ts
- src/ui/Departures.tsx
- src/ui/LocationPanel.tsx
- tests/annonces-departs.test.ts
- tests/phase3.test.ts (départ à midi)
- src/engine/incidents.ts
- src/engine/gangs.ts
- src/engine/escort.ts
- src/ui/VillageMap.tsx
- tests/phase15-caravanes.test.ts
- tests/phase15-postures.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
**Required evidence**: une capture conservée de chaque écran touché, dans `production/qa/evidence/` ; `tests/annonces-departs.test.ts`.

**Status**: [x] Créé — 4 tests, passent ; captures `departs-annonces-{390x844,1280x800}.png`

---

## Dependencies

- Depends on: story 002
- Unlocks: None
