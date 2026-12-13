# Story 013: Le moteur des affaires, et La dette

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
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

- [x] Une affaire « La dette » naît quand un PNJ manque pour la première fois une échéance due à un autre PNJ, si le créancier n'est pas hostile au joueur (ou si le joueur a un nom dans sa localité) ; jamais sur une dette du joueur.
- [x] Étape 1, chez le créancier : récupérer la dette contre une part de 20 %, racheter la créance pour la moitié du restant dû, ou refuser. Étape 2, face au débiteur : exiger son dû, prendre en nature, ou accorder un délai. Étape 3 : ce qu'il est advenu.
- [x] Chaque choix agit par le moteur : argent et objets transférés entre personnes réelles, prêt mis à jour, relations et réputation locale modifiées. Aucun denier ni objet créé : l'invariant d'intégrité reste à 0.
- [x] Délais : sans action avant l'échéance suivante, l'affaire se dénoue sans le joueur (le moteur suit son cours) et la carte de dénouement le dit.
- [x] Limites : 3 affaires en cours au plus, 1 nouvelle carte par jour au plus, un donneur refusé ne revient pas avant 14 jours.
- [x] Les réglages (part, rachat, délais, limites) sont regroupés dans un objet de configuration exporté.
- [x] Mesuré par simulation sur 16 ans (graines 42, 7, 11) : nombre d'affaires proposées par saison, intégrité 0, argent et objets exacts, temps par jour simulé sous le budget.
- [x] Une ancienne sauvegarde se charge et vit 14 jours sans erreur.

---

## Files

- src/engine/affaires.ts
- src/engine/finance.ts
- src/engine/types.ts
- src/engine/sim.ts
- src/engine/index.ts
- tests/affaires-dette.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
