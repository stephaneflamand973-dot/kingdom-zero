# Story 037: Élever ses enfants (la voie, le temps passé ensemble, les fiançailles)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 9 des dix, « élever ses enfants » : choisir la voie de l'enfant (apprentissage, page, Église, école), ses
compétences et ses défauts, les mariages arrangés ; l'héritier commence avec cet investissement.
**Design**: `design/gdd/education.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] De 6 à 13 ans, le joueur choisit la voie de ses enfants et de ses pupilles : foyer, apprentissage chez un maître
  de la localité (dès 8 ans), page chez un seigneur qui l'estime (dès 7 ans), Église ou école (dès 6 ans).
- [x] Chaque lundi, la pension passe au maître, à la maison ou à l'intendance et l'enfant apprend les compétences de sa
  voie ; sans pension ou sans maître, il revient au foyer. L'argent total ne change jamais.
- [x] Passer une heure avec un enfant (une fois par jour, au même endroit) ; à 14 ans, 24 moments corrigent un défaut ou
  donnent la qualité de la voie, moins de 6 peuvent donner un défaut.
- [x] À 14 ans : l'apprenti sort compagnon s'il a le niveau, le page qui sait se battre est fait écuyer, l'oblat qui sait
  lire devient clerc, l'écolier gagne un point d'intelligence ; le bilan va à la chronique et à l'écran de succession.
- [x] Fiancer un enfant dès 8 ans contre une dot au chef de famille de l'autre, qui doit estimer le joueur ; noces quand
  les deux ont 16 ans ; les promis ne se marient pas ailleurs ; rompre coûte la dot et l'estime.
- [x] Sans enfant placé ni fiancé, rien ne change (simulation identique).
- [x] Mesuré avant livraison (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/education.ts (nouveau)
- src/engine/family.ts
- src/engine/playerPower.ts
- src/engine/sim.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/SidePanels.tsx
- src/ui/SuccessionModal.tsx
- src/ui/styles.css
- tests/education.test.ts (nouveau)
- design/gdd/education.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/education.md`, section 8. En bref : `simulate.ts 1792 42` identique. Sur 20 graines et 448 jours,
argent et intégrité exacts ; faim, grogne et population inchangées. Placés à 10 ans : apprenti compagnon 20 fois sur
20 (dans une ferme), page 19 à 23 en combat (pas écuyer), oblat clerc 3 fois sur 20. Placés à 7 ans (8 graines) : 8
écuyers sur 8, 8 clercs sur 8. Une heure par semaine avec chaque enfant efface tous les défauts (18 → 0) ; jamais
d'heure ensemble en ajoute (18 → 57 sur 80 enfants).

## Evidence

- production/qa/evidence/story-037-voie.png (ordinateur : choisir la voie, page de la maison Delaval)
- production/qa/evidence/story-037-place.png (ordinateur : demoiselle d'honneur placée, nouvelle)
- production/qa/evidence/story-037-parti-mobile.png (téléphone : un parti et sa dot)
- production/qa/evidence/story-037-promise-mobile.png (téléphone : promise, message)
- production/qa/evidence/story-037-heure-mobile.png (téléphone : une heure avec l'enfant)
