# Story 036: L'ombre (filer, faire chanter, vendre ses secrets)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 8 des dix, « l'ombre » : secrets et rumeurs vendus aux seigneurs, chantage. Le recel et la contrebande ne sont pas
dans cette story : le monde ne marque pas les objets volés et ne taxe pas les marchandises qui passent (voir la fiche).
**Design**: `design/gdd/ombre.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Filer un habitant adulte (3 h, une fois par semaine la même personne) : réussi, ses crimes connus, sa bande et
  ses larcins sans témoin vont au dossier du joueur, et le joueur finit où la cible est allée dans la localité ; raté,
  la cible le remarque et l'estime moins.
- [x] Faire chanter l'auteur d'un secret peu connu : il paie le prix du plus grave (complot 120, embuscade 60, racket
  40, bande 30, larcin 20), plafonné à sa bourse, ou refuse s'il est colérique ou rancunier (une fois sur deux) ; un
  secret payé ne sert plus.
- [x] Vendre ses secrets au seigneur : la moitié de la valeur, sur son trésor au-delà de 40 d, avec avis de recherche
  des coupables ; la dénonciation gratuite reprend aussi le dossier.
- [x] Le dossier se voit dans l'onglet Pouvoir ; les gestes dans le dialogue de l'habitant et du seigneur.
- [x] L'argent total ne change jamais ; sans ombre, rien ne change (simulation identique).
- [x] Mesuré avant livraison (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/ombre.ts (nouveau)
- src/engine/playerPower.ts
- src/engine/social.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- tests/ombre.test.ts (nouveau)
- design/gdd/ombre.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/ombre.md`, section 8. En bref : `simulate.ts 1792 42` identique. Sur 20 graines et 224 jours, un
joueur qui file un habitant par jour gagne 183 d par le chantage, 77 d par la vente, 125 d en mêlant les deux, sans
graine en perte. Faim, grogne et morts ne bougent pas ; la vente ajoute 1 à 2 séjours en prison. Les vols varient
beaucoup d'une graine à l'autre, autant qu'avec un simple tirage au hasard de plus par jour (témoin) : pas d'effet
propre de l'ombre.

## Evidence

- production/qa/evidence/story-036-filer.png (ordinateur, dialogue d'un membre de bande)
- production/qa/evidence/story-036-suivi.png (ordinateur, après la filature : suivi jusqu'à la ferme, « Faire chanter »)
- production/qa/evidence/story-036-chantage.png (ordinateur, après le chantage)
- production/qa/evidence/story-036-vente-offre.png (ordinateur, « Vendre tes secrets » chez le seigneur)
- production/qa/evidence/story-036-vente.png (ordinateur, après la vente)
- production/qa/evidence/story-036-dossier-mobile.png (téléphone, onglet Pouvoir, « Ton dossier »)
