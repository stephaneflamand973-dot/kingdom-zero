# Story 008: Le chapitre s'ouvre en fenêtre, et « Ton histoire » se relit

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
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

*From `design/game-brief.md` (Who it's for : un joueur sur mobile ; References : BitLife, une interface simple), scoped to this story:*

- [x] Quand un chapitre s'ouvre, une fenêtre le raconte en quelques phrases et propose ses choix en boutons d'au moins 44 px ; choisir ferme la fenêtre et dit, en une phrase, ce que le choix a changé.
- [x] La fenêtre se ferme au clavier et se joue au clavier comme au toucher ; elle ne s'affiche pas par-dessus une rencontre ou une succession.
- [x] L'onglet Journal montre « Ton histoire » : les chapitres déjà vécus, chacun avec le choix fait.
- [x] Sur un écran de 390 × 844, rien ne déborde ni ne crée de défilement horizontal ; le même écran reste correct en 1280 × 800.
- [x] Une capture mobile et une capture ordinateur de chaque écran touché sont conservées dans `production/qa/evidence/`.

---

## Implementation Notes

- Même structure que `SuccessionModal.tsx` (fenêtre) ; la relecture dans `SidePanels.tsx` (Journal).

---

## Out of Scope

- Story 007 : le récit et ses effets.

---

## Files

- src/ui/StoryModal.tsx
- src/ui/App.tsx
- src/ui/SidePanels.tsx
- src/ui/styles.css
- production/qa/evidence/histoire-chapitre-390x844.png
- production/qa/evidence/histoire-chapitre-1280x800.png
- production/qa/evidence/histoire-journal-390x844.png
- production/qa/evidence/histoire-journal-1280x800.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
**Required evidence**: une capture conservée de chaque écran touché, dans `production/qa/evidence/` (exigée même au niveau QA minimal).

**Status**: [x] Created — `production/qa/evidence/histoire-chapitre-{390x844,1280x800}.png`, `histoire-journal-{390x844,1280x800}.png`

---

## Dependencies

- Depends on: story 007
- Unlocks: None
