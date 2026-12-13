# Story 014: La carte de décision, et Journal → Affaires

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md` (fiche validée par Stéphane le 13/12/2026)
**Requirement**: Brief feature 13

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md`, scoped to this story:*

- [x] Une carte s'affiche quand une affaire attend une décision : titre, 2 à 4 phrases, 2 ou 3 boutons, chacun avec son prix visible (deniers, risque, relation) ; un bouton désactivé dit pourquoi.
- [x] « Plus tard » met la carte de côté sans arrêter le délai ; la mise de côté survit au rechargement ; elle se rouvre depuis Journal → Affaires.
- [x] Journal → Affaires liste les affaires en cours (étape, délai, ce qu'il faut faire et où) et les dernières terminées.
- [x] Tous les textes s'accordent au sexe du joueur, du donneur et de la cible.
- [x] Sur un écran de 390 × 844, la carte tient sans défiler ni créer de défilement horizontal ; correcte aussi en 1280 × 800.
- [x] Une capture mobile et une capture ordinateur de chaque écran touché sont conservées dans `production/qa/evidence/`.

---

## Files

- src/ui/AffairCard.tsx
- src/ui/App.tsx
- src/ui/SidePanels.tsx
- src/ui/styles.css
- src/ui/HelpModal.tsx
- src/ui/useGame.ts
- src/engine/enterprise.ts
- src/engine/quests.ts
- production/qa/evidence/affaire-*.png
- production/qa/evidence/onglet-biens-*.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
