# Story 034: Le prêt de guerre (financer une maison pour un titre)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 6 des dix, « banquier », seconde moitié : financer la guerre d'un seigneur pour obtenir un titre. La première
moitié, le comptoir de prêt, est la story 033.
**Design**: `design/gdd/pret-de-guerre.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Pendant une guerre, le joueur prête 100, 200 ou 400 d au seigneur de l'une des deux maisons, présent et éveillé ;
  un prêt par guerre ; refus pour sa propre maison, la maison d'en face, un recherché, un seigneur hostile, une
  bourse trop maigre.
- [x] L'argent va au trésor de la maison ; elle doit un quart de plus, rendu chaque lundi sur ce que son trésor peut
  donner au-delà de 40 d, dès la paix ou après 8 semaines ; quatre semaines après l'échéance, elle renie le reste.
- [x] Si la maison financée gagne : écuyer (200 d), conseiller (400 d, déjà écuyer de la maison), sinon la
  reconnaissance du seigneur ; une seule fois ; rien si elle perd.
- [x] Un prêteur mort éteint la dette ; une maison sans seigneur la perd.
- [x] La créance se voit dans le dialogue du seigneur et dans « On te doit ».
- [x] L'argent total ne change jamais ; sans prêt, rien ne change (simulation identique).
- [x] Mesuré avant livraison (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/pretguerre.ts (nouveau)
- src/engine/nobility.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- tests/pretguerre.test.ts (nouveau)
- design/gdd/pret-de-guerre.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/pret-de-guerre.md`, section 8. En bref : `simulate.ts 1792 42` identique. Sur 20 graines et 448
jours, un prêt de 200 d à chaque guerre fait le joueur écuyer dans 20 graines (en finançant l'assaillant ou le plus
fort) ou 14 (le défenseur), pour 125 à 135 d net ; 400 d au plus fort le font conseiller dans 14 graines pour 306 d
net. Faim, grogne, soldats et conquêtes ne bougent pas. La mesure a fait prendre les droits du titre sur la dette :
sans cela, le titre était gratuit et rapportait de l'argent.

## Evidence

- production/qa/evidence/story-034-offre.png (ordinateur, dialogue du seigneur en guerre)
- production/qa/evidence/story-034-pret.png (ordinateur, après le prêt)
- production/qa/evidence/story-034-creance-mobile.png (téléphone, « On te doit »)
