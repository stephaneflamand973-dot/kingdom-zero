# Story 040: Rangement et fluidité

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-22

## Context

**Requirement**: « Vas y fais toutes les améliorations de rangement étudie tout le jeu pour vérifier si c'est bien
fluide » (Stéphane, 22/12/2026).

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Tous les écrans sont mesurés au téléphone (longueur, ouverture, débordement), avant et après.
- [x] Les longs onglets se replient en sections : le titre et l'essentiel restent lisibles fermés, ce qui presse s'ouvre
  de soi-même, le choix du joueur est retenu.
- [x] Aucune information ni aucune action ne disparaît.
- [x] « Vivre une semaine » ou « une saison » ne fige plus l'écran : un compteur avance et l'on peut s'arrêter.
- [x] Le monde ne change pas : même partie heure par heure ou d'un trait, simulation de 16 ans identique.
- [x] Utilisable au clavier et avec un stockage de navigateur absent ou abîmé.
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/ui/Section.tsx, src/ui/folds.ts, src/ui/slices.ts, src/ui/DaysPass.tsx (nouveaux)
- src/ui/App.tsx, src/ui/useGame.ts, src/ui/a11y.ts, src/ui/ActionPanel.tsx, src/ui/TopBar.tsx
- src/ui/SidePanels.tsx, src/ui/Couronne.tsx, src/ui/LocationPanel.tsx, src/ui/NpcDialog.tsx
- src/ui/Sellswords.tsx, src/ui/Departures.tsx, src/ui/styles.css
- src/engine/playerPower.ts (jours vécus par tranches), src/engine/util.ts, src/engine/npc.ts (calculs épargnés)
- src/engine/complots.ts (un libellé)
- tests/rangement.test.ts (nouveau)
- README.md, design/game-brief.md

---

## Evidence

- production/qa/evidence/story-040-pouvoir-mobile.png, -biens-mobile.png, -famille-mobile.png (onglets repliés)
- production/qa/evidence/story-040-semaine-mobile.png (les jours passent)
- production/qa/evidence/story-040-complot-mobile.png (dialogue défilé : croix visible, complot en tête)
- production/qa/evidence/story-040-ordinateur.png
