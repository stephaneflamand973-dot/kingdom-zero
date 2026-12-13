# Story 016: Les petites affaires

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-13

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.1 « Les petites affaires ». Cette section a été ajoutée le
13/12/2026 sur l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « le jeu est toujours trop monotone » (Stéphane, 13/12/2026)

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.1:*

- [x] Chaque petite affaire naît d'un fait réel du moteur (fiche § v1.1, 14 sortes). Sans ce fait, la carte ne naît pas.
- [x] Une seule petite affaire attend à la fois, et 2 au plus naissent sur 7 jours. L'échéance manquée et la fête de saison viennent sans tirage.
- [x] La naissance ne touche pas au hasard du monde.
- [x] Les choix agissent par le moteur, au denier près : intégrité 0 sur 2 ans de jeu (graines 42, 7 et 11).
- [x] « Vivre une semaine » s'arrête pour une carte au plus une fois par jour et ne tranche jamais. Une carte sans réponse se referme à son délai (« L'occasion est passée ») et reste au Journal.
- [x] Mesure sur 2 ans de « Vivre une semaine » :
  - décisions par semaine : 1,19 à 1,41 (avant : 0,12 à 0,19) ;
  - semaines sans décision : 9 à 25 % (avant : 91 à 94 %) ;
  - un jour simulé prend moins de 40 ms.
- [x] Les textes s'accordent (« si elle », « jusqu'au », « d'Odon », « d'ici 12 jours », « est morte », « devenues amies »).
- [x] Playtest humain sur téléphone (390 × 844, profil débutant), avec captures. Constats C1 à C5 corrigés.

---

## Files

- src/engine/moments.ts (nouveau)
- src/engine/types.ts
- src/engine/affaires.ts
- src/engine/index.ts
- src/engine/sim.ts
- src/engine/social.ts
- src/engine/playerPower.ts
- src/ui/SidePanels.tsx
- tests/moments.test.ts (nouveau)
- tests/accords.test.ts (nouveau)
- tests/affaires-dette.test.ts
- tests/histoire.test.ts
- tests/mercenaires.test.ts
- tests/playtest-intendant.test.ts
- design/gdd/quetes-en-cartes.md
- README.md

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/moments.test.ts` : 18 tests. Les tests clés ont été vus en échec sous 15 mutations du moteur, par exemple sans plafond hebdomadaire, avec plusieurs cartes en attente, avec la fête soumise au tirage, ou avec le hasard du monde consommé.
- `tests/accords.test.ts` : 3 tests, vus en échec avant la correction.
- Captures dans `production/qa/evidence/story-016-*.png` : les cartes des dés, du prêt, de la requête, de la place perdue et de la fête, la tournée payée, puis Journal → Affaires plein et vide.
