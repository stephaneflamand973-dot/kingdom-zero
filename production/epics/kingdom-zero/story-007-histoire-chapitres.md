# Story 007: L'histoire de « de Nulle-Part » : chapitres, déclencheurs et choix

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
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

*From `design/game-brief.md` (References : Kingdom Come, « l'histoire et l'évolution du personnage » ; Keep : « la possibilité d'évoluer »), scoped to this story:*

- [x] Le passé du personnage se dévoile en quatre chapitres, chacun ouvert une seule fois et dans l'ordre, par une étape de vie qui existe déjà : un premier salaire ; une place sous contrat ; un toit à soi (loué ou acheté) ; un foyer (mariage) ou le grade de maître. Un chapitre attend au moins deux jours après le précédent.
- [x] Chaque chapitre met en scène des personnes et des lieux réels de la partie (un ancien de la localité, un homme d'une maison noble existante, le seigneur de cette maison), et propose deux ou trois choix.
- [x] Chaque choix a des effets réels et comptés : relations, réputation locale, argent pris sur une caisse existante (rien n'est créé ni détruit), et la suite du récit tient compte des choix précédents.
- [x] Le personnage est accordé au sexe dans tous les textes.
- [x] Rien ne s'ouvre pour un PNJ ni en mode observateur ; l'état de l'histoire se sauvegarde, et une partie d'avant la story se charge (son histoire commence au chapitre 1).
- [x] Tests unitaires : déclenchement et ordre, un seul chapitre ouvert à la fois, effets de chaque choix, économie fermée (argent et objets exacts).

---

## Implementation Notes

- Module `src/engine/story.ts` ; état optionnel `state.story` (chapitre atteint, chapitre ouvert, choix faits).
- Les gains d'argent passent par `transferMoney` depuis une caisse existante (trésor de la maison, marché).
- Valeurs de réglage (délai entre chapitres, sommes) en constantes exportées et commentées, comme `ESCORT_*`.

---

## Out of Scope

- Story 008 : la fenêtre et la relecture.
- Story 009 : le pilote automatique et l'héritier.

---

## Files

- src/engine/story.ts
- src/engine/types.ts
- src/engine/index.ts
- tests/histoire.test.ts
- src/engine/sim.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: Test: `tests/histoire.test.ts` — doit passer.

**Status**: [x] Created — `tests/histoire.test.ts` (8 tests)

---

## Dependencies

- Depends on: None
- Unlocks: story 008, story 009
