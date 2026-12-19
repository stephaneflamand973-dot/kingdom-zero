# Story 024: On vient te trouver à l'atelier

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-19

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.9 « On vient te trouver à l'atelier ». Les règles et les chiffres ont
été décidés le 19/12/2026 sur l'autorisation de Stéphane de décider seul ; ils restent à relire par lui.
**Requirement**: « Oui fais ça » (Stéphane, 19/12/2026), en réponse à « Je fais aussi venir les habitants à ton
atelier, pour une commande ou un coup de main ? ». Au pilote, le joueur passe 66 semaines sur 66 dans un atelier,
et aucune carte ne naît de son métier.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.9:*

- [x] Une commande naît d'un habitant de ta localité qui te connaît bien et t'apprécie (≥ 10), ni de ta famille, ni
  ton conjoint, ni le patron, quand ton atelier a quatre pièces de sa production en stock et que l'habitant peut les
  payer avec ta part ; elle vient à 9 h et se répond jusqu'à 22 h.
- [x] « Soigner l'ouvrage » : trois heures de travail à l'atelier, l'achat des quatre pièces au comptoir, ta part
  (un quart, au moins 2 d), +6 / +3 ; fermé avec la raison si l'atelier ne peut pas te faire travailler. « Le servir
  au comptoir » : l'achat seul, +2 / +1. « Pas le temps » : −1.
- [x] Un apprenti d'un jour naît quand ta compétence de métier atteint 40 et qu'un jeune de 12 à 19 ans, sans place
  dans ton atelier ni lien de famille, en sait 30 points de moins, et que son parent (≥ 15) ou lui-même t'apprécie.
- [x] « Le prendre avec toi » : trois heures de travail, le jeune reste à l'atelier et gagne 24 points, +6 / +3 pour
  lui, +5 / +3 pour son parent, 4 points de gestion pour toi. « Lui montrer les gestes » : une heure, 8 points.
  « Pas aujourd'hui » : rien.
- [x] Rien n'est créé de rien : pièces du stock de l'atelier, deniers transférés, travail par « Travailler »,
  expérience par `gainXp`.
- [x] Les deux sortes passent par le cadre des petites affaires (délais de retour 10 et 14 jours) ; leurs textes
  tournent.
- [x] Mesure au pilote, 2 ans, graines 42, 7 et 11 : au moins 3 commandes et 1 apprenti par graine ; décisions par
  semaine entre 1,2 et 1,8 ; pire semaine ≤ 4 ; intégrité exacte ; < 40 ms par jour simulé.
- [x] Playtest sur téléphone (390 × 844) dans le jeu construit, avec captures.

---

## Files

- src/engine/moments.ts
- src/engine/types.ts
- src/engine/npc.ts (l'habitant qui tient compagnie au joueur reste jusqu'à l'heure de la fin comprise)
- tests/atelier.test.ts (nouveau)
- tests/aleas.test.ts, tests/echos.test.ts, tests/fete.test.ts, tests/moments.test.ts, tests/racket.test.ts
  (liste des sortes complétée, pour que `only()` isole toujours une sorte)
- design/gdd/quetes-en-cartes.md
- production/epics/kingdom-zero/EPIC.md
- README.md

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/atelier.test.ts` : 11 tests, vus en échec avant le code (sortes absentes). Le test « sans place ni affaire »,
  qui passait d'emblée, a été vu en échec sous mutation (l'atelier pris n'importe où dans la localité). Le test « le
  jeune reste à tes côtés » a été vu en échec (« expected 'square' to be 'bakery' ») avant que `npcDecide` garde
  l'habitant jusqu'à l'heure de la fin comprise. Suite complète : 526 tests, verts ; `tsc` propre.
- Réglage mesuré : le jeune venu seul vient dès qu'il te connaît (affinité ≥ 5) ; à 15, la graine 11 ne voyait aucun
  apprenti en 2 ans (4 jours possibles sur 249).
- Mesure au pilote, 2 ans (`measure2`), graines 42 / 7 / 11 : commandes 4 / 4 / 3, apprentis 1 / 3 / 1 ; décisions par
  semaine 1,31 / 1,53 / 1,56 ; semaines sans décision 16 / 3 / 13 % ; pire semaine 3 / 3 / 4 ; intégrité 0 ; graine 7
  seule : 25,1 ms par jour simulé.
- 16 ans simulés : graine 42, intégrité, argent et objets exacts, mêmes 330 775 échanges et 3 800 865 actions ;
  `generations 1792 7` : 24,1 ms par jour. Deux anciennes sauvegardes chargées et vécues 8 semaines : intégrité 0.
- Playtest dans le jeu construit : `production/qa/evidence/story-024-commande-mobile.png`,
  `story-024-commande-soignee-mobile.png` (3 h au fournil, 15 d de salaire, 5 d de part), `story-024-apprenti-mobile.png`,
  `story-024-apprenti-a-cote-mobile.png` (Martin au fournil : « Apprend le métier avec Aélis »),
  `story-024-comptoir-desktop.png` (« Le servir au comptoir », sur ordinateur).
