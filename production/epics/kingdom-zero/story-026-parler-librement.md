# Story 026: Parler librement aux habitants

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Vas y fais les trois » (Stéphane, 20/12/2026), deuxième des trois grosses améliorations proposées
le 19/12/2026 : parler librement avec les habitants, Claude répondant dans la page.
**Design**: `design/gdd/parler-librement.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Dans la fenêtre d'un habitant qui peut parler, une zone « Parler librement » permet d'écrire une réplique
  (300 caractères au plus) ; la réponse de l'habitant s'écrit au fil de l'eau, avec un bouton « Arrêter ».
- [x] Claude reçoit les règles du rôle et une fiche tirée de l'état : qui est l'habitant, ce qu'il pense du joueur
  (ou « inconnu »), ce qu'il sait ; jamais un événement qu'il ne connaît pas.
- [x] Seules les 12 dernières répliques partent, en commençant par le joueur, et la réplique du joueur termine l'envoi.
- [x] Une réplique réussie : 10 minutes de jeu, compagnie +4, affinité +1 seulement après six heures de silence.
  La réponse de Claude ne change rien d'autre. Une réplique échouée ou arrêtée ne coûte rien.
- [x] Refus sans appel à Claude si l'habitant n'est plus là ou dort, ou si le joueur ne peut pas agir.
- [x] Hors de claude.ai, ou après un refus de l'accès à Claude, la zone n'apparaît pas.
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/parole.ts (nouveau)
- src/engine/index.ts
- src/ui/sample.ts (nouveau)
- src/ui/NpcDialog.tsx
- src/ui/styles.css
- tests/parole.test.ts (nouveau)
- design/gdd/parler-librement.md (nouveau)
- README.md

---

## Test Evidence

**Story Type**: Logic

- `tests/parole.test.ts` : 11 tests. Chacun vu en échec par une mutation du code (affinité à chaque réplique, fiche
  tirée de tous les événements, historique sans limite, réplique non coupée, refus supprimé, inconnu jamais dit).
- Dans le jeu construit, avec une fausse capacité `sample` injectée par le navigateur de test (réponse fixe, en
  flux) : `production/qa/evidence/story-026-reflechit.png` (« Colin réfléchit… »), `story-026-reponse.png` (réponse
  affichée, affinité +3 → +4), `story-026-arreter.png` (réponse coupée, rien compté), `story-026-mobile-accueil.png`
  et `story-026-mobile-conversation.png` (390 × 844), `story-026-refus-cache.png` (accès refusé : la zone disparaît,
  affinité inchangée). Le contenu envoyé à Claude a été relu dans le navigateur : règles et fiche en tête, réplique
  précédente et réponse, puis la nouvelle réplique.
- Hors de claude.ai (aperçu local sans `window.claude`) : la zone n'apparaît pas, aucune erreur.
- Non vérifié : une vraie réponse de Claude. Elle ne peut se voir que dans la page publiée, ouverte par Stéphane.
