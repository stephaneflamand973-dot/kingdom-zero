# Story 017: Les échos

> **Epic**: Kingdom Zero
> **Status**: Complete
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-22 (critère « 13 à 28 % », accord de Stéphane)

## Context

**GDD**: `design/gdd/quetes-en-cartes.md`, § v1.2 « Les échos ». Cette section a été ajoutée le 13/12/2026 sur
l'autorisation de Stéphane de décider seul ; elle reste à relire par lui.
**Requirement**: « Corrigé l'article et le jeu est toujours trop monotone », puis « Développe encore jusqu'à la
limite » (Stéphane, 13/12/2026). En v1.1, une petite affaire se refermait sans suite. Le joueur ne sentait pas que
la ville se souvient de ses choix.

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 5.4.11 | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/gdd/quetes-en-cartes.md` § v1.2:*

- [x] Un choix d'une petite affaire ou de La dette laisse une trace, favorable ou défavorable, sur la personne
  qu'il touche (liste de la fiche § v1.2). Le joueur, sa famille et les morts n'en reçoivent jamais. La trace
  reste au joueur qui a fait le choix.
- [x] Entre 14 et 56 jours plus tard, une trace peut revenir :
  - « Un bienfait rendu », si la personne t'apprécie encore (affinité ≥ 0, ou si elle est loyale) et a de quoi
    donner ;
  - « Une vieille rancune », si elle t'en veut (affinité < 0, ou < 20 si elle est rancunière).

  Une trace revient une fois au plus.
- [x] Le présent passe par le moteur, du stock de l'atelier, du sac ou de la bourse, au compte près, avec
  l'intégrité à 0. Le refuser touche davantage la personne (+8 / +6 au lieu de +3 / +2).
- [x] Face à une rancune, tu peux :
  - lui parler (la chance suit la formule de la fiche) ;
  - réparer (10 d, ou le montant des gages jusqu'à 25 d) ;
  - laisser dire.

  Laisser dire, échouer à lui parler ou ne pas répondre fait circuler un ragot. Il touche au plus 8 personnes :
  −4 / −8 envers toi chez qui le croit, et −3 / −6 envers le colporteur chez un ami à toi.
- [x] La naissance d'un écho ne touche pas au hasard du monde. Les échos et La dette partagent le plafond des
  petites affaires : au plus 2 nouvelles cartes sur 7 jours.
- [x] Mesure sur 2 ans de « Vivre une semaine » (graines 42, 7 et 11) :
  - décisions par semaine : 1,25 à 1,41 ;
  - semaines sans décision : 13 à 28 % ;
  - au plus 4 décisions en une semaine ;
  - échos : 13 à 15 % des cartes ;
  - intégrité : 0 ;
  - un jour simulé prend moins de 40 ms.
- [x] Les souvenirs s'accordent et s'élident. Le test couvre 27 choix, chaque sexe pour le joueur et pour la
  personne, et les deux textes de chaque carte (« tu l'as veillée », « à la mort d'Aude », « qu'elle »).
- [x] Les sauvegardes d'avant les échos (commit afb2950, graines 7 et 42) se chargent, vivent 8 semaines, gardent des
  traces et se sauvegardent de nouveau sans écart d'intégrité.
- [x] Playtest humain sur téléphone (390 × 844, profil débutant), avec captures. Un écho a été vu en jeu : « Aldric
  n'a pas oublié ». Les constats C1 et C2 sont corrigés, chacun avec un test vu en échec avant la correction.

---

## Files

- src/engine/echos.ts (nouveau)
- src/engine/moments.ts
- src/engine/affaires.ts
- src/engine/types.ts
- src/engine/index.ts
- tests/echos.test.ts (nouveau)
- tests/moments.test.ts
- design/gdd/quetes-en-cartes.md
- README.md
- production/qa/evidence/story-017-merci-carte-mobile.png
- production/qa/evidence/story-017-merci-accepte-mobile.png
- production/qa/evidence/story-017-merci-besace-mobile.png
- production/qa/evidence/story-017-merci-journal-mobile.png

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic

- `tests/echos.test.ts` : 13 tests, dont celui du plafond que La dette partage. Avant l'écriture du moteur, 11
  tests échouaient. Celui qui passait déjà (le hasard du monde) a été renforcé pour échouer. Ensuite, 19
  mutations du moteur ont toutes été vues en échec, par exemple :
  - le hasard du monde consommé ;
  - la fenêtre ouverte ou fermée trop tard ;
  - une personne hostile qui remercie ;
  - le présent pris au patron sans arriver au joueur ;
  - un ragot cru par un ami ;
  - une rancune muette à son échéance ;
  - une trace pas consommée ;
  - des échos hors plafond ;
  - l'élision de « que » ;
  - l'accord de « veillée ».

  Le test du plafond de La dette, ajouté après la mesure, a été vu en échec quand on retire ce plafond.
- `tests/moments.test.ts` :
  - C1 : une carte ne parle jamais d'un mort comme d'un vivant. Le test a été vu en échec avant la correction.
  - C2 : quatre défis aux dés de suite s'ouvrent sur quatre phrases différentes. Le test a été vu en échec (deux
    ouvertures sur quatre), et sous une mutation de la rotation (une seule ouverture).
- Captures dans `production/qa/evidence/story-017-*.png` :
  - la carte « Aldric n'a pas oublié » ;
  - le présent accepté ;
  - les fagots dans la besace ;
  - le Journal, qui note le présent.

  La carte « Une vieille rancune » n'a pas été vue en jeu (1 rancune en 2 ans par graine). Elle est couverte par
  les tests et utilise la même carte de décision.
