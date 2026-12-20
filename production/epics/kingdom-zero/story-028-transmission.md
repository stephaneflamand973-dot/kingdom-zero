# Story 028: La transmission des ateliers

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-20

## Context

**Requirement**: « Vas y fais les trois » (Stéphane, 20/12/2026), troisième des trois grosses améliorations proposées
le 19/12/2026 : un village qui change sans le joueur. Le premier essai (story 027, des ouvriers aisés qui fondent un
atelier) n'a pas été livré : une fondation tous les 25 ans de jeu et des défauts de paiement presque doublés (branche
`claude/village-qui-change-essai`). Après « Continue » (20/12/2026), la piste retenue est la transmission : les vieux
patrons cèdent leur atelier à un ouvrier, joueur compris.
**Design**: `design/gdd/transmission.md` v1.0.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED

---

## Acceptance Criteria

- [x] Chaque lundi, un patron de 58 ans ou plus (pas le joueur, pas une intendance) cède son affaire à un ouvrier
  qui y travaille : âgé de 18 à 55 ans, au moins 30 dans la compétence du métier, sans autre affaire.
- [x] Sa famille proche la reçoit gratuitement et passe en premier ; un autre ouvrier doit être apprécié du patron
  (affinité ≥ 10) et payer ce qu'il peut, au moins la moitié de la valeur, en gardant 20 d.
- [x] La caisse, le stock et les autres ouvriers restent ; le cédant reste ouvrier s'il y a de la place ; l'argent
  total ne change pas.
- [x] La cession se lit dans la chronique de la localité.
- [x] Si le joueur est le repreneur choisi, le patron l'attend, le lui dit une fois dans le journal, et sa fenêtre
  propose « Reprendre <l'affaire> » avec le prix ; il faut être sur place.
- [x] L'affaire du joueur n'est jamais cédée à sa place.
- [x] Mesuré sur 10 parties de 8 ans avant livraison : intégrité 0, bilan d'argent 0, chômage, faim et défauts de
  paiement inchangés à la marge.
- [x] Captures retenues sur ordinateur et au téléphone.

---

## Files

- src/engine/transmission.ts (nouveau)
- src/engine/types.ts
- src/engine/sim.ts
- src/engine/index.ts
- src/ui/NpcDialog.tsx
- tests/transmission.test.ts (nouveau)
- design/gdd/transmission.md (nouveau)
- README.md

---

## Measurements

10 parties (graines 1, 2, 3, 4, 5, 6, 8, 9, 10 et 13), 896 jours (8 ans), comparées au code d'avant (c29c3be).

| Mesure | Avant | Avec la transmission |
|---|---|---|
| Transmissions par partie | — | 2,4 (1 à 4) |
| Intégrité / bilan d'argent | 0 / 0 | 0 / 0 |
| Sans emploi, moyenne | 11,87 | 11,69 |
| Faim moyenne | 23,99 | 23,93 |
| Défauts de paiement, total des 10 parties | 1 254 | 1 263 (+0,7 %) |
| Défauts de paiement d'un repreneur | — | 0 |
| Habitants vivants à 8 ans, moyenne | 104,6 | 102,9 |

Les défauts liés à la transmission viennent des cédants : avec l'argent de la vente, ils prêtent à des habitants
pauvres, et certains ne remboursent pas (35 cas sur 1 263). Le premier compte (8,6 → 9,9 défauts par partie) ne
regardait que les événements encore en mémoire en fin de partie ; le compte complet, jour par jour, est celui du
tableau.

Exemples : « Aubin Lessart, 58 ans, cède les Essarts à Mainard Cognée, son ouvrier, pour 549 d. » ; « Basile
Arcade, 58 ans, cède le Fournil des Arcades à Agathe Drapier, son ouvrière, pour 1075 d. » ; « Hugo Daubenton,
58 ans, transmet le Grand Domaine des Prés à Pernelle Daubenton. »

---

## Test Evidence

**Story Type**: Logic

- `tests/transmission.test.ts` : 9 tests. 11 mutations du code, chacune attrapée par au moins un test : moitié du
  prix non exigée, famille payante, âge du cédant, compétence, sympathie, âge maximum, annonce répétée chaque
  semaine, reprise à distance, affaire du joueur cédée, famille non prioritaire, joueur non attendu. Le test « jamais
  cédée à sa place » ne l'attrapait pas d'abord (l'ouvrier n'avait plus d'argent) ; il a été corrigé puis revu en
  échec.
- Dans le jeu construit, à partir d'une partie où le joueur travaille au Fournil de Perrine (Perrine Fournier mise
  à 58 ans) : `production/qa/evidence/story-028-journal.png` (l'annonce dans « Ma vie »),
  `story-028-proposition.png` (la section « Son affaire », 880 d), `story-028-reprise.png` (« Perrine te remet les
  clés… », affinité +35 → +45, Perrine ouvrière), `story-028-ton-affaire.png` (« Tenu par Aélis Garnier », caisse et
  2 ouvriers gardés, 20 d en poche), `story-028-mobile.png` (390 × 844).
