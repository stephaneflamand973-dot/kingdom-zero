# Story 038: La couronne (élection, campagne, décrets, baillis)

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-21

## Context

**Requirement**: « Commence le développement ok commence par le 3 et on va jusqu'au 10 » (Stéphane, 20/12/2026).
Idée 10 des dix, « la couronne » : un roi électif parmi les maisons, choisi à la mort du roi ou tous les 16 ans ;
campagne, achat de voix, décrets, nomination des baillis.
**Design**: `design/gdd/couronne.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Un roi règne, élu par les seigneurs des maisons qui tiennent une terre (nul ne vote pour sa maison) : premier roi
  la maison la plus puissante, élection deux ans plus tard puis tous les 16 ans, ou quatre semaines après la mort ou la
  chute du roi.
- [x] Le joueur voit le roi, la date du scrutin et le vote de chaque électeur s'il avait lieu aujourd'hui ; il soutient
  une maison (ou brigue la couronne pour la sienne).
- [x] Campagne : plaider une heure auprès d'un électeur (une fois par semaine) ; acheter sa voix (50, 100 ou 200 d), ce
  qu'un honnête homme refuse en s'en offensant.
- [x] Si la maison soutenue l'emporte, le roi fait le joueur bailli de sa localité : 10 d par semaine du trésor royal,
  grogne apaisée.
- [x] Roi, le joueur rend un décret par saison (paix, taille, grâce, franchise) et nomme les baillis.
- [x] Sans le joueur, rien ne change au monde (simulation identique).
- [x] Mesuré avant livraison (voir la fiche, section 8).
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/couronne.ts (nouveau)
- src/engine/types.ts
- src/engine/sim.ts
- src/engine/nobility.ts
- src/engine/warband.ts
- src/engine/index.ts
- src/engine/grammaire.ts (21/12 : rang accordé, playtest casseur)
- src/ui/Couronne.tsx (nouveau)
- src/ui/SidePanels.tsx
- src/ui/NpcDialog.tsx
- tests/couronne.test.ts (nouveau)
- design/gdd/couronne.md (nouveau)
- README.md

---

## Measurements

Voir `design/gdd/couronne.md`, section 8. En bref : `simulate.ts 1792 42` identique (25,7 ms par jour simulé). Sans
joueur, 3 règnes en 16 ans. Une élection disputée coûte environ 400 d en voix achetées (le prix a été doublé après la
première mesure). La paix du roi supprime les guerres (2,1 → 0). La franchise baisse la grogne (37,7 → 31,5). Un roi
qui lève la taille chaque saison n'est jamais réélu (0 sur 8).

## Evidence

- production/qa/evidence/story-038-campagne.png (ordinateur : la dame de Roche empoche 100 d, sa voix penche)
- production/qa/evidence/story-038-couronne.png (ordinateur : la couronne dans l'onglet Pouvoir)
- production/qa/evidence/story-038-roi-mobile.png (téléphone : le roi joueur, ses décrets)
- production/qa/evidence/story-038-bailli-mobile.png (téléphone : un bailli nommé)
