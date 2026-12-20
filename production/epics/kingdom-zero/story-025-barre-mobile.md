# Story 025: La barre du bas sur téléphone

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Vas y fais les trois » (Stéphane, 20/12/2026), en réponse aux trois grosses améliorations proposées
le 19/12/2026 ; la première : « Une barre en bas de l'écran sur téléphone ».
**Mesure de départ** (19/12/2026, 390 × 844, trois parties) : la page faisait 3 442 à 3 742 px de haut (4 à 4,5
écrans) ; les actions commençaient à 1 588–1 828 px, les onglets à 2 131–2 412 px. Chaque repas, nuit ou « Vivre une
semaine » demandait de faire défiler deux écrans, puis de remonter à la carte.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Sous 1 180 px de large (la page en une colonne), une barre fixe en bas de l'écran offre quatre vues : Lieu (la
  carte et le lieu), Actions (le récit et les actions), Moi (les onglets du personnage), Journal.
- [x] Une seule vue est montrée à la fois ; la vue ouverte est marquée dans la barre et survit au rechargement.
- [x] Le bouton Lieu dit combien de personnes sont présentes.
- [x] Ouvrir l'onglet Journal depuis Moi marque Journal dans la barre ; Moi rouvre le dernier onglet hors Journal.
- [x] Les notifications se posent au-dessus de la barre ; les cartes d'affaire et les fenêtres passent par-dessus.
- [x] Sur ordinateur (plus de 1 180 px), rien ne change.
- [x] Captures retenues au téléphone, sur tablette et sur ordinateur.

Écart à la proposition : elle annonçait cinq boutons (Carte · Ici · Actions · Moi · Journal). En jeu, la carte seule
laissait la moitié de l'écran vide : Carte et Ici forment une seule vue, « Lieu ».

---

## Files

- src/ui/MobileNav.tsx (nouveau)
- src/ui/App.tsx
- src/ui/styles.css
- README.md

---

## Test Evidence

**Story Type**: UI

- Au téléphone (390 × 844) : `production/qa/evidence/story-025-lieu-trajet-mobile.png` (trajet vers le Fournil depuis la
  carte, la notification au-dessus de la barre), `story-025-actions-mobile.png` (les actions visibles sans défiler,
  à 440 px du haut au lieu de 1 588 à 1 828 px), `story-025-moi-mobile.png`, `story-025-journal-mobile.png` (l'onglet
  Journal ouvert depuis Moi, Journal marqué dans la barre).
- Tablette (900 × 1 200) : `story-025-tablette.png`. Ordinateur (1 280 × 800) : `story-025-ordinateur-inchange.png`.
- Une carte d'affaire au téléphone passe par-dessus la barre (vérifié avec la commande de la story 024).
- `tsc` propre ; suite complète verte (le moteur n'a pas changé).
