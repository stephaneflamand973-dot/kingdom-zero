# Story 022: Les chapitres sur la carte des affaires

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: UI
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-19

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.7 « Les chapitres sur la carte des affaires », et la ligne 022 du
découpage.
**Requirement**: « Oui aux deux questions continue le développement » (Stéphane, 19/12/2026), en réponse à la
question « Créer la story 022 (chapitres et initiatives des PNJ sur la même carte) ? ». La mesure du même jour
garde les initiatives des habitants hors carte : 0 en 2 ans au pilote sur trois graines.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.7:*

- [x] Un chapitre s'ouvre sur la même carte qu'une affaire, avec le même composant : par le bas sur téléphone,
  centrée sur ordinateur, avec « Ton histoire · chapitre N sur 4 » en haut.
- [x] Chaque choix des quatre chapitres a une seconde ligne qui dit ce qu'il coûte ou rapporte. Les sommes sont
  celles des constantes de `src/engine/story.ts`, et ce qui reste caché se dit comme incertain. Un choix impossible
  dit pourquoi à la place.
- [x] « Plus tard » et Échap mettent le chapitre de côté, et Journal → Ton histoire le rouvre, comme avant.
- [x] Les choix ont les mêmes effets : simulation de 16 ans identique (mêmes échanges, intégrité exacte).
- [x] La carte tient sur un écran de 390 × 844 sans défiler, pour le plus long des quatre chapitres.
- [x] Les initiatives des habitants restent hors carte : 0 en 2 ans au pilote, graines 42, 7 et 11 (fiche § v1.7).
- [x] Playtest sur téléphone (390 × 844) et sur ordinateur, dans le jeu construit, avec captures.

---

## Files

- src/engine/story.ts
- src/ui/StoryModal.tsx
- src/ui/AffairCard.tsx
- src/engine/grammaire.ts
- src/ui/styles.css
- tests/story-cartes.test.ts (nouveau)
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-022-avant-guillemet-seul.png
- production/qa/evidence/story-022-chapitre-3-mobile.png
- production/qa/evidence/story-022-choix-paye-mobile.png
- production/qa/evidence/story-022-chapitre-4-ordinateur.png
- production/qa/evidence/story-022-affaire-inchangee-mobile.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI

- `tests/story-cartes.test.ts` : 4 tests. Les deux premiers ont été écrits avant le code et échouaient (aucune
  seconde ligne ; « expected '' to contain '30 d' »). Le test des espaces insécables a été vu en échec avec une
  fonction qui ne change rien ; l'accord « ton alliée » a été vu en échec (« ton allié ») avant sa correction. Le
  test du choix impossible garde un comportement qui existait déjà.
- Taille : le plus long chapitre (« La lettre de l'hospice », 306 signes de récit, 573 avec les choix) tient sur
  390 × 844 sans défiler (capture `story-022-chapitre-3-mobile.png`). Les parties des captures 3 et 4 ont été
  fabriquées par script pour ouvrir ces chapitres ; le chapitre 1 a été vu sur une partie neuve.
- Jeu construit : « Plus tard », Échap, Journal → Ton histoire → « Lire le chapitre », un choix payé (200 → 190 d) ;
  une carte d'affaire et son dénouement (Échap) se comportent comme avant.
- Initiatives des habitants : 0 en 2 ans au pilote, graines 42, 7 et 11 (le même compteur voit 104 louanges).
