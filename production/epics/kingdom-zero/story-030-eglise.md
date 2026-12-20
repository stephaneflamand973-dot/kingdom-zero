# Story 030: L'Église

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 4 des dix : une carrière d'Église (sacristain, clerc, curé, abbé : dîme, sermons sur la grogne, mariages,
asile des hors-la-loi, école), qui s'appuie sur la grogne des localités et les chapelles des fiefs.
**Design**: `design/gdd/eglise.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Sur la place d'une localité, le joueur (14 ans, non recherché) entre au service de son église comme sacristain ;
  rien ne change dans le monde tant qu'il n'y entre pas (simulation identique).
- [x] Servir à l'église fait monter le service ; à 40, le joueur devient clerc, annoncé une fois.
- [x] Un clerc écrit pour les gens (les 3 habitants les plus aisés paient 2 d chacun, une fois par jour) et fait l'école
  (les enfants de 6 à 13 ans apprennent la gestion, un parent par enfant paie 1 d).
- [x] Un clerc non marié qui a 200 de service reçoit la cure (le prieuré pour une femme) ; un curé ne peut plus se
  marier.
- [x] Chaque lundi, la dîme : 2 % de la bourse de chaque adulte, arrondi en dessous, au plus 2 d.
- [x] Le dimanche matin, le sermon : la paix baisse la grogne de la semaine, la colère l'attise et fâche le seigneur.
- [x] Le curé bénit les noces de sa paroisse (5 d, estime des époux, dit dans la chronique), fait l'aumône aux plus
  pauvres et donne asile à un recherché, que les gardes n'arrêtent plus dans la localité pendant 7 jours.
- [x] Un curé depuis un an, avec 600 de service et l'appui du seigneur, devient abbé : la dîme et le sermon valent sur
  toutes les terres de ce seigneur.
- [x] L'argent total ne change jamais (dîme, écrits, école, noces, aumône).
- [x] Mesuré avant livraison : une carrière de 224 jours sur 3 graines (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/eglise.ts (nouveau)
- src/engine/types.ts
- src/engine/nobility.ts
- src/engine/justice.ts
- src/engine/family.ts
- src/engine/playerPower.ts
- src/engine/sim.ts
- src/engine/index.ts
- src/ui/ActionPanel.tsx
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- tests/eglise.test.ts (nouveau)
- design/gdd/eglise.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/eglise.md`, section 8. En bref : `simulate.ts 1792 42` identique ; sur 224 jours et 3 graines, clerc
au 9e jour, curé au 36e, abbé au 148e quand le seigneur l'estime ; +327 à +407 d nets ; grogne de la paroisse en
baisse de 2 à 6 points ; faim et défauts de paiement inchangés à la marge (132 défauts contre 131).

Premier essai non retenu : avec des seuils de 20, 60 et 150, le joueur était curé au 14e jour ; seuils relevés à 40,
200 et 600. Il n'y a pas d'enfant de 6 à 13 ans en début de partie : l'écritoire a été ajoutée pour que le clerc ait
un revenu dès le premier jour.

---

## Test Evidence

**Story Type**: Logic

- `tests/eglise.test.ts` : 20 tests. 34 mutations du code, 33 attrapées. La dernière (la dîme refusée sous le rang 2
  au lieu de 3) ne change rien : la liste des paroisses est déjà vide sous le rang de curé. Trois mutations ont
  d'abord survécu (seuil du clerc, rang exigé pour l'école, âge de la dîme) ; les tests ont été renforcés et revus en
  échec. Le seuil de bourse de la dîme (30 d) était sans effet avec 2 % arrondis en dessous ; il a été retiré.
- Dans le jeu construit : `production/qa/evidence/story-030-clergesse.png` (l'écritoire, « une lettre pour Agnès, un
  compte pour Mathilde, un contrat pour Gautier. 6 d. »), `story-030-prieure.png` (le prieuré reçu, les boutons du
  curé), `story-030-sermon.png` (« la grogne baissera de 6 à Valcendre »), `story-030-asile.png` (Odon, recherché :
  affinité +15, « déjà sous la protection de l'église »), `story-030-mobile.png` (390 × 844).
