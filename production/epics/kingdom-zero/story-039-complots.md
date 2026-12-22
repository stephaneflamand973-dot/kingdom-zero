# Story 039: Les complots de la cour

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-22

## Context

**Requirement**: « Vas y développe oui fais tout ce que tu veux tant que le jeu est vraiment plaisant à jouer dans nos
critères déjà définis » (Stéphane, 22/12/2026), en réponse à la proposition « Les complots de la cour ».
**Design**: `design/gdd/complots.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Une maison qui hait le roi complote, rallie d'autres maisons et tente de le déposer six semaines plus tard ; elle
  renonce si le roi regagne son estime.
- [x] Roi, le joueur décide sur des cartes à 2 ou 3 choix chiffrés (enquêter, festin, garde, or, accusation), puis juge
  le vaincu (grâce, amende, terre).
- [x] Un joueur que le chef estime reçoit une lettre : jurer, dénoncer ou se taire. Conjuré, il prépare le coup, trahit,
  marche ou reste chez lui.
- [x] Seigneur d'une maison qui tient une terre, le joueur ourdit son complot et peut devenir roi ou reine.
- [x] L'échec est doux : un roi renversé garde sa maison ; un conjuré vaincu est recherché, la partie continue.
- [x] Le pilote s'arrête sur ces cartes, « Plus tard » les range au Journal, l'onglet Pouvoir montre forces et chances.
- [x] Sans le joueur, rien ne change au monde (simulation identique) ; argent et intégrité exacts.
- [x] Mesuré avant livraison (voir la fiche, section 8) ; les anciennes sauvegardes se chargent.
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/complots.ts (nouveau)
- src/engine/couronne.ts
- src/engine/affaires.ts
- src/engine/ombre.ts
- src/engine/types.ts
- src/engine/index.ts
- src/ui/Couronne.tsx
- src/ui/NpcDialog.tsx
- src/ui/SidePanels.tsx
- src/ui/App.tsx (raccourcis inactifs derrière une carte, playtest C7)
- src/ui/styles.css
- tests/complots.test.ts (nouveau)
- design/gdd/complots.md (nouveau)
- design/game-brief.md
- README.md

---

## Evidence

- production/qa/evidence/story-039-lettre-mobile.png (téléphone : la lettre sans sceau)
- production/qa/evidence/story-039-reine-mobile.png (téléphone : la reine connaît le nom)
- production/qa/evidence/story-039-panneau-mobile.png (téléphone : le complot en tête de Pouvoir)
- production/qa/evidence/story-039-jugement-mobile.png (téléphone : le jugement)
- production/qa/evidence/story-039-nuit-ordinateur.png (ordinateur : la nuit du coup, dame de Morin)

Non vu en jeu, seulement testé : rallier un seigneur dans son dialogue, la filature qui livre un complot, la
confiscation d'une terre.
