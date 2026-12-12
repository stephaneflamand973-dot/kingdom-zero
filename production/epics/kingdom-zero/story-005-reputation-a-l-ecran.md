# Story 005: La réputation de chaque localité, sur la fiche et en haut de l'écran

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: S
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

*From `design/game-brief.md` (Who it's for : un joueur sur mobile ; References : BitLife, une interface simple d'utilisation), scoped to this story:*

- [x] La fiche Personnage montre la réputation dans chaque localité où quelqu'un connaît le joueur, une ligne par localité (« Respecté à Valcendre »), accordée au sexe du personnage ; les localités où personne ne le connaît se résument en une ligne (« Inconnu ailleurs »).
- [x] La barre du haut montre la réputation dans la localité où se trouve le joueur, avec son nom (« Apprécié à Saint-Aubin »).
- [x] Sur un écran de 390 × 844, rien ne déborde ni ne crée de défilement horizontal ; le même écran reste correct en 1280 × 800.
- [x] Une capture mobile et une capture ordinateur de chaque écran touché sont conservées dans `production/qa/evidence/`.

---

## Implementation Notes

- `src/ui/SidePanels.tsx` (fiche, bloc « Réputation ») et `src/ui/TopBar.tsx` lisent aujourd'hui la réputation d'ensemble.
- Une phrase par ligne, pas de tableau : même esprit que l'offre d'escorte (story 003).

---

## Out of Scope

- Story 004 : le calcul.
- Story 006 : les effets en jeu.

---

## Files

- src/ui/SidePanels.tsx
- src/ui/TopBar.tsx
- src/ui/styles.css
- production/qa/evidence/reputation-barre-390x844.png
- production/qa/evidence/reputation-barre-1280x800.png
- production/qa/evidence/reputation-fiche-390x844.png
- production/qa/evidence/reputation-fiche-1280x800.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
**Required evidence**: une capture conservée de chaque écran touché, dans `production/qa/evidence/` (exigée même au niveau QA minimal).

**Status**: [x] Created — `production/qa/evidence/reputation-barre-390x844.png`, `reputation-barre-1280x800.png`, `reputation-fiche-390x844.png`, `reputation-fiche-1280x800.png`

---

## Dependencies

- Depends on: `production/epics/kingdom-zero/story-004-reputation-par-localite.md`
- Unlocks: None
