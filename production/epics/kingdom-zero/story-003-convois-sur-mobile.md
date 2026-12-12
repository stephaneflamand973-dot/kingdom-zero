# Story 003: L'offre d'escorte et le sort des convois, sur mobile

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-12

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

*From `design/game-brief.md` (Who it's for : un joueur sur mobile ; References : BitLife, une interface simple d'utilisation), scoped to this story:*

- [x] Sur un écran de 390 × 844, l'offre d'escorte se lit en une phrase (destination, solde, durée) avec un seul bouton pour accepter, sans défilement horizontal.
- [x] Le départ, l'embuscade, le pillage et l'arrivée d'un convoi apparaissent dans le récit en phrases courtes ; un pillage qui touche la localité du joueur est signalé.
- [x] Les boutons gardent une cible tactile d'au moins 44 px, et rien ne masque la carte ni les actions (cf. C117-C118).
- [x] Le même écran reste correct sur ordinateur (1280 × 800).
- [x] Une capture mobile et une capture ordinateur sont conservées dans `production/qa/evidence/`.

---

## Implementation Notes

- Suivre la présentation des commandes du tableau et du bouton « Y aller » (C115) : une phrase, un bouton.

---

## Out of Scope

- Story 001 et Story 002 : les règles du pillage et de l'escorte.

---

## Files

- src/ui/ActionPanel.tsx (offre en une phrase, un bouton)
- src/ui/styles.css (`.escort-offer`)
- src/ui/useGame.ts (pas de notification en double pour ce que le récit a déjà dit)
- src/engine/escort.ts (phrase de l'offre avec le danger de la route, récit raccourci)
- src/engine/gangs.ts (le joueur témoin d'un pillage qui touche sa localité)
- tests/convois-escorte.test.ts (2 tests de plus)
- production/qa/evidence/convois-sur-mobile-390x844.png
- production/qa/evidence/convois-sur-mobile-1280x800.png
- production/qa/evidence/convois-sur-mobile-*-route-sure.png, -recit-arrivee.png, -recit-embuscade.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
**Required evidence**: une capture conservée de chaque écran touché, dans `production/qa/evidence/` (exigée même au niveau QA minimal).

**Status**: [x] Created — captures 390 × 844 et 1280 × 800 dans `production/qa/evidence/convois-sur-mobile-*.png` (partie mise en scène : convoi au départ de Saint-Aubin).

---

## Dependencies

- Depends on: `production/epics/kingdom-zero/story-002-escorter-un-convoi.md`
- Unlocks: None
