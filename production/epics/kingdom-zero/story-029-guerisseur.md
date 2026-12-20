# Story 029: Le guérisseur

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 3 des dix proposées pour élargir l'évolution du personnage : une carrière de guérisseur (compétence de
médecine, remèdes, soins, grades, médecin d'une maison).
**Design**: `design/gdd/guerisseur.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Une compétence « Médecine » existe ; elle commence à 0 pour tout le monde et le monde simulé sans le joueur
  reste identique (mêmes échanges et actions sur `simulate.ts 1792 42`).
- [x] Aux champs et au bois, de jour, le joueur cueille des simples : des remèdes selon son agriculture, sa médecine
  et la saison ; la part entamée est gardée.
- [x] Un remède et une heure soignent un malade ou un blessé présent (ou le joueur) : réussite selon la médecine ;
  la fièvre tombe et la santé remonte, ou un peu de santé en cas d'échec.
- [x] Le patient et sa famille proche de la localité en gardent de l'estime, une fois par jour et par patient ; le
  soin se répand comme un service rendu.
- [x] On peut demander un prix, payé seulement si le soin réussit, contre une gratitude moitié moindre ; l'argent
  total ne change pas.
- [x] Soigner un fiévreux peut donner la fièvre, d'autant moins qu'on est savant.
- [x] Les grades rebouteux (10), guérisseur (30) et médecin (60) s'affichent et s'annoncent une fois.
- [x] Avec un grade, un habitant dont un proche a la fièvre vient chercher le joueur, pas deux fois par jour pour le
  même malade.
- [x] Un médecin estimé d'un seigneur entre au service de sa maison et reçoit 40 d chaque lundi sur son trésor.
- [x] L'onglet Actions liste les malades et blessés de la localité ; la fenêtre d'un habitant propose les soins.
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/medecine.ts (nouveau)
- src/engine/types.ts
- src/engine/data.ts
- src/engine/mastery.ts
- src/engine/player.ts
- src/engine/world.ts
- src/engine/family.ts
- src/engine/sim.ts
- src/engine/warband.ts
- src/engine/save.ts
- src/engine/approaches.ts
- src/engine/index.ts
- src/ui/ActionPanel.tsx
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- tests/medecine.test.ts (nouveau)
- design/gdd/guerisseur.md (nouveau)
- README.md

---

## Measurements

- `simulate.ts 1792 42` : 329 555 échanges et 3 782 001 actions, comme avant ; intégrité vide, bilan d'argent 0.
- Malades dans le monde : environ 2,3 à la fois dans le royaume (1,2 à Valcendre), 83 maladies par an.
- Une année de guérisseur (graines 42, 7 et 11) : 33 à 53 soins, deux tiers réussis ; 81 à 136 d ; rebouteux vers le
  15e jour ; guérisseur au 65e jour sur la graine 7 ; réputation locale de 0 à 12, 24 et 47. Revenu modeste, d'où les
  gages de médecin au sommet. Limite connue : les remèdes s'accumulent (17 à 79 restants), ils n'ont pas d'autre
  usage.

---

## Test Evidence

**Story Type**: Logic

- `tests/medecine.test.ts` : 17 tests. 24 mutations du code, chacune attrapée : taux de cueillette (base,
  agriculture, médecine, saison, part entamée), refus hors des champs, réussite, fièvre restante, santé rendue,
  remède consommé, gratitude du patient, de la famille, moitié si payé, prix seulement si réussi, gratitude une fois
  par jour, contagion, grade annoncé une seule fois, appel d'un proche (grade exigé, délai), ordre des malades,
  réparation de sauvegarde, service de médecin (grade, estime, gages), trésor vide, maison dissoute, texte de
  l'approche.
- Dans le jeu construit : `production/qa/evidence/story-029-malades.png` (la liste des malades),
  `story-029-soins.png` (la section « Soins » d'un habitant), `story-029-soin-paye.png` (« la fièvre tombe, santé
  +16, Hugues te paie 6 d »), `story-029-cueillette.png` (« de quoi préparer 1 remède (tu en as 5) »),
  `story-029-mobile.png` et `story-029-soins-mobile.png` (390 × 844 ; Bertrand soigné, santé 39 → 56).
