# Story 015: Les affaires, le pilote automatique et la lignée

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: S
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

- [x] « Vivre une semaine » et « Vivre une saison » s'arrêtent quand une carte d'affaire attend une décision, au plus une fois par jour de jeu ; le bilan dit pourquoi.
- [x] Le pilote ne choisit jamais à la place du joueur : une carte sans réponse expire comme « laisser filer ».
- [x] Les dénouements marquants entrent dans la chronique de la lignée.
- [x] À la succession, une affaire en cours se poursuit si le donneur connaît l'héritier, sinon elle est annulée sans reproche.
- [x] Playtest humain (profil débutant, téléphone) d'une affaire complète, rapporté dans le README, avec captures.

---

## Files

- src/engine/playerPower.ts
- src/engine/affaires.ts
- tests/affaires-pilote.test.ts
- README.md

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
