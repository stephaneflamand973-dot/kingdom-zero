# Story 002: Le joueur s'engage comme escorte d'un convoi

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: M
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

*From `design/game-brief.md` (Keep : « la possibilité d'évoluer » ; Core loop : travailler ou rendre service → deniers, compétences, réputation), scoped to this story:*

- [x] Quand un convoi de grain ou une caravane marchande va partir de la localité où se trouve le joueur, celui-ci peut s'engager comme escorte : la solde et la destination sont annoncées avant d'accepter. *(Caravanes ajoutées par Stéphane le 12/12/2026 : les convois de grain seuls partent 2 à 4 fois en deux ans dans tout le royaume.)*
- [x] Engagé, le joueur fait la route avec le convoi (même durée de trajet) et arrive à destination avec lui.
- [x] S'il y a une embuscade, elle se joue avec le combat existant (fenêtre d'embuscade et alliés), et le joueur compte parmi les gardes.
- [x] Convoi sauvé : la solde est payée par la caisse qui affrète le convoi (argent exact), le combat progresse, la réputation monte dans la localité secourue. Convoi perdu ou abandonné : pas de solde, et le récit le dit.
- [x] « Vivre une semaine » et « Vivre une saison » n'engagent jamais le joueur à sa place ; une escorte en cours arrête le pilote, comme les autres imprévus.
- [x] Une partie sauvegardée pendant l'escorte se recharge au même point.

---

## Implementation Notes

- S'appuyer sur ce qui existe : rencontres et embuscades du joueur (`src/engine/playerPower.ts`, `src/ui/EncounterModal.tsx`), bande et hommes d'armes (`src/engine/warband.ts`).
- Le texte s'accorde au sexe du personnage (série C107-C119).

---

## Out of Scope

- Story 001 : le pillage lui-même, côté monde.
- Story 003 : la présentation sur mobile.

---

## Files

- src/engine/escort.ts (nouveau : offres, escorte, solde, perte du convoi)
- src/engine/playerPower.ts (fin de rencontre : sort du convoi et solde)
- src/engine/gangs.ts (les embuscades PNJ laissent au joueur le convoi qu'il escorte)
- src/engine/types.ts (`EscortRef`, `Encounter.convoy`)
- src/engine/index.ts
- src/ui/ActionPanel.tsx (bouton « Escorter… », version minimale ; la présentation est la story 003)
- tests/convois-escorte.test.ts

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Test: waived at qa.level minimal (advisory). Prévu quand même : `tests/convois-escorte.test.ts` et un essai en jeu.

**Status**: [x] Created — `tests/convois-escorte.test.ts` (10 tests) ; 299/299 au total ; 3 simulations de 16 ans
(0 mort de faim, argent et objets exacts, 29,2 ms par jour) ; vieille sauvegarde chargée ; essai dans le navigateur,
mobile et ordinateur, sur une partie mise en scène (convoi au départ de Saint-Aubin) : `production/qa/evidence/story-002-*.png`.

---

## Dependencies

- Depends on: `production/epics/kingdom-zero/story-001-pillage-des-convois.md`
- Unlocks: `production/epics/kingdom-zero/story-003-convois-sur-mobile.md`
