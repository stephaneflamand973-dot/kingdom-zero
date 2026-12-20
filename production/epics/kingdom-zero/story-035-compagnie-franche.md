# Story 035: La compagnie franche (contrat de guerre, solde de bataille, rançons)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 7 des dix, « compagnie franche » : louer sa troupe aux maisons en guerre, être payé à la bataille, rançonner les
prisonniers.
**Design**: `design/gdd/compagnie-franche.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Pendant une guerre, le joueur qui mène au moins 2 hommes d'armes valides loue sa compagnie au seigneur de l'une
  des deux maisons, présent et éveillé, pour toute la guerre ; refus pour sa propre maison, la maison d'en face, un
  recherché, une compagnie déjà louée, un trésor qui ne peut pas payer le capitaine.
- [x] La compagnie combat à chaque bataille sans avoir à promettre son épée ; elle ne se bat pas aussi pour l'autre
  camp.
- [x] Après chaque bataille, la maison paie 40 d pour le capitaine et 30 d par homme debout (la moitié en plus en cas de
  victoire), sur ce que son trésor a au-delà de 40 d ; après une victoire, la maison vaincue rachète un prisonnier par
  homme (4 au plus, 30 d chacun) ; une maison qui ne paie plus rien perd sa compagnie.
- [x] Le contrat se voit dans le dialogue du seigneur et dans l'onglet Pouvoir.
- [x] L'argent total ne change jamais ; sans contrat, rien ne change (simulation identique).
- [x] Mesuré avant livraison (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/compagnie.ts (nouveau)
- src/engine/warband.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- tests/compagnie.test.ts (nouveau)
- design/gdd/compagnie-franche.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/compagnie-franche.md`, section 8. En bref : `simulate.ts 1792 42` identique. Sur 20 graines et 448
jours, un joueur qui engage 2 hommes à chaque guerre et loue sa compagnie au camp le plus fort gagne 42 d de plus que
sans rien faire (promettre son épée chaque semaine, la règle existante, en perd 128) ; avec 4 hommes ou au service du
défenseur, il perd 22 à 26 d. Un contrat rapporte 270 à 400 d de solde et de rançons à qui a déjà ses hommes. Faim,
grogne et soldats ne bougent pas ; les trésors des maisons baissent de 7 à 26 %. Deux réglages ont été écartés à la
mesure (voir la fiche).

## Evidence

- production/qa/evidence/story-035-offre.png (ordinateur, dialogue du seigneur en guerre)
- production/qa/evidence/story-035-contrat.png (ordinateur, après la signature)
- production/qa/evidence/story-035-pouvoir-mobile.png (téléphone, onglet Pouvoir)
