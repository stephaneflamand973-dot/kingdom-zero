# La couronne : un roi élu, la campagne, les décrets, les baillis

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-038-couronne.md`
> **Code** : `src/engine/couronne.ts`, `src/engine/sim.ts` (le lundi), `src/engine/nobility.ts` (grogne, paix du roi),
> `src/engine/warband.ts` (`declareWar`) · **Interface** : `src/ui/Couronne.tsx` (onglet Pouvoir, dialogue d'un
> seigneur) · **Tests** : `tests/couronne.test.ts`

## 1. Overview

Les quatre maisons nobles se faisaient la guerre sans que personne ne règne au-dessus d'elles. Désormais, un **roi** est
élu par les seigneurs des maisons qui tiennent une terre. Le premier roi est le seigneur de la maison la plus
puissante. On élit son successeur deux ans plus tard, puis tous les 16 ans, ou quatre semaines après sa mort ou sa
chute. Chaque électeur vote pour la maison qu'il préfère, jamais la sienne. Le joueur **soutient** une maison, ou brigue
la couronne s'il est seigneur d'une maison qui tient une terre. Il **plaide** sa cause auprès des électeurs et peut
**acheter** leur voix. Si la maison qu'il soutient l'emporte, le nouveau roi le fait **bailli** de sa localité. Roi
lui-même, il rend un **décret** par saison (paix, taille, grâce, franchise) et **nomme les baillis**. Sans le joueur, la
couronne passe d'une maison à l'autre sans rien changer au monde.

## 2. Player Fantasy

« Je fais les rois. » Un boulanger qui a de l'argent et du bagout peut peser sur le trône : il voit qui votera pour qui,
va voir la dame de Roche au château pour lui parler de la maison de Morin, glisse cent deniers à la seigneure avare de
Clairval, et le lundi de l'élection son candidat l'emporte. Le roi le remercie d'une charge de bailli. Un seigneur
ambitieux, lui, brigue la couronne pour sa maison, puis règne : il impose la paix aux maisons voisines ou lève la
taille, au risque de ne pas être réélu.

## 3. Detailed Rules

1. **Naissance.** Le premier lundi d'une partie, ou d'une ancienne sauvegarde, la couronne est créée. Le roi est le
   seigneur de la maison la mieux classée : le plus de terres, puis la plus forte garnison. L'élection a lieu 224 jours
   plus tard.
2. **Électeurs et candidats.** Ce sont les maisons qui tiennent au moins une terre et dont le seigneur est vivant. Une
   maison qui perd sa dernière terre n'élit plus et ne peut plus être élue.
3. **Vote d'un électeur.** Il donne sa voix à la maison, autre que la sienne, qu'il préfère le plus (formule en §4). À
   préférence égale, il choisit la mieux classée : terres, force, roi sortant, puis nom.
4. **Vote du joueur.** Seigneur d'une maison électrice, le joueur vote pour la maison qu'il soutient. Il ne vote pas
   s'il soutient la sienne.
5. **Élection.** Elle a lieu le lundi où l'échéance est atteinte. La maison qui a le plus de voix l'emporte, avec le
   même classement en cas d'égalité, et son seigneur est roi. La prochaine élection est dans 1 792 jours. L'argent
   reçu, les plaidoiries de la semaine, la maison soutenue et les baillis sont remis à zéro.
6. **Interrègne.** Si le roi meurt, ou s'il n'est plus seigneur de sa maison, le trône est vacant. Les baillis perdent
   leur charge et l'élection a lieu 28 jours plus tard au plus tard.
7. **Soutenir.** Le joueur choisit une maison électrice, sans coût. Il peut changer d'avis jusqu'au scrutin.
8. **Plaider.** Le joueur doit être au même endroit qu'un électeur éveillé, autre que le seigneur de la maison
   soutenue. Une heure, une fois par semaine pour chaque électeur. L'estime de l'électeur pour le seigneur candidat
   augmente de 3 + diplomatie / 10.
9. **Acheter une voix.** Le joueur offre 50, 100 ou 200 d à un électeur (mêmes conditions que pour plaider). Un
   électeur **honnête** refuse et son estime pour le joueur baisse de 15. Sinon, l'argent passe dans la bourse de
   l'électeur et compte dans sa préférence pour la maison soutenue.
10. **Le bailli du soutien.** Si la maison soutenue l'emporte et que son seigneur n'est pas le joueur, le nouveau roi
    estime davantage le joueur (+10) et le fait bailli de sa localité. Chaque lundi, le bailli reçoit 10 d du trésor
    de la maison du roi, si ce trésor le permet. La grogne de sa localité baisse de 5.
11. **Le roi joueur : décrets.** Un décret par saison (28 jours) :
    - **paix du roi** : aucune guerre ne peut être déclarée pendant 112 jours, ni par une maison, ni par le joueur ;
    - **taille** : chaque autre maison verse 10 % de son trésor (200 d au plus) au trésor du roi, et son estime pour
      la maison du roi baisse de 5 ;
    - **grâce** : tous les avis de recherche sont levés ;
    - **franchise** : l'impôt de chaque localité baisse d'un point (2 % au moins), et l'estime des autres maisons
      baisse de 3.
12. **Le roi joueur : baillis.** Il nomme un bailli dans n'importe quelle localité : un adulte qui y habite, ou
    lui-même. Le nommé l'estime davantage (+20) et reçoit 10 d par semaine du trésor de la maison royale (sauf le roi
    lui-même). Il remplace le bailli précédent.
13. **Sans le joueur.** Une élection où le joueur n'est pour rien va à la chronique, pas au journal. Le journal garde
    un nombre fixe de faits marquants : un de plus en chasserait un autre de la mémoire des habitants, et le monde ne
    serait plus celui d'avant la couronne.

## 4. Formulas

- **Préférence** d'un électeur E pour une maison candidate C :
  `pref = relation(E, C) + affinité(seigneur de E → seigneur de C) + 5 × terres(C) + argent(E, C) / 10 × g`.
  - `relation` va de −100 à 100 ; `affinité` va de −100 à 100 ; `terres` est le nombre de localités tenues (1 à 3).
  - `argent(E, C)` : deniers donnés par le joueur à E pour C depuis la dernière élection.
  - `g` = 1,5 si E est avare ou malhonnête, sinon 1.
  - Exemple : Roche pour Morin, estime 0, Morin a 2 terres, 100 d reçus → 0 + 0 + 10 + 10 = **20**. La même somme
    donnée à Clairval (avare) vaut 15 points.
- **Plaider** : `+3 + ⌊diplomatie / 10⌋` d'affinité pour le seigneur candidat (avec diplomatie 20 : +5).
- **Prix d'une voix** : `(pref(maison actuelle) − pref(maison soutenue) + 1) × 10 / g` deniers.
- **Taille** : `min(200, ⌊10 % × trésor⌋)` par maison.

## 5. Edge Cases

- **Le roi meurt la veille de l'élection** : l'interrègne ne repousse pas une élection déjà due (min de l'échéance et de
  jour + 28).
- **Le candidat soutenu perd sa dernière terre** (une guerre perdue) : il ne peut plus être élu. Les boutons de
  campagne le disent (« … n'a plus de terre : elle ne peut plus être élue. Soutiens-en une autre. »).
- **Égalité de voix** : terres, puis force, puis roi sortant, puis identifiant. Le pronostic l'affiche comme « en tête ».
- **Le joueur brigue sa propre maison** : sa voix ne compte pour personne. La liste des électeurs le dit (« soutiens
  une autre maison pour voter »).
- **Trésor royal vide** : le bailli n'est pas payé cette semaine-là, sans dette.
- **Le roi joueur meurt** : son héritier ne garde pas la couronne. La maison passe à la succession (`vacantFor`), le
  trône est vacant et l'élection a lieu quatre semaines plus tard.
- **Grâce sans avis** : le décret passe (la saison est consommée) et le texte dit que nul n'était recherché.
- **Ancienne sauvegarde** : pas de couronne avant le premier lundi. L'onglet Pouvoir n'affiche rien jusque-là.

## 6. Dependencies

- **Noblesse** (`nobility.ts`) : `landsOf`, `militaryStrength` (classement) ; `computeUnrest` retire `bailliRelief` ;
  `diplomacy` ne déclare pas de guerre pendant la paix du roi.
- **Guerres du joueur** (`warband.ts`, `declareWar`) : refus pendant la paix du roi.
- **Relations** (`social.ts`) : affinité entre personnages ; estime entre maisons (`Organization.relations`).
- **Justice** (`justice.ts`) : la grâce vide `state.wanted`.
- **Organisations** (`orgs.ts`) : la succession d'un seigneur fait tomber un roi.
- **Chronique et journal** (`events.ts`, `quests.ts`) : `dailyChronicle` porte ce qui concerne le joueur ; la couronne
  ne double pas ces lignes.

## 7. Tuning Knobs

Tous dans `COURONNE` (`src/engine/couronne.ts`).

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `firstElectionDays` | 224 | 112–448 | délai avant la première élection (le joueur a le temps de faire campagne) |
| `reignDays` | 1 792 | 896–1 792 | durée d'un règne (16 ans) |
| `interregnumDays` | 28 | 14–56 | fenêtre de campagne après la mort du roi |
| `landWeight` | 5 | 0–15 | poids des terres dans le vote (plus haut : les grandes maisons se partagent le trône) |
| `bribeDivisor` | 10 | 5–20 | deniers par point de préférence (prix des voix) |
| `greedyBribe` | 1,5 | 1–2 | prime des électeurs avares ou malhonnêtes |
| `canvassBase` | 3 | 2–6 | estime gagnée par plaidoirie |
| `bailliPay` | 10 | 5–20 | solde hebdomadaire d'un bailli |
| `bailliRelief` | 5 | 0–10 | grogne retirée par un bailli |
| `peaceDays` | 112 | 56–224 | durée de la paix du roi |
| `tailleShare` / `tailleCap` / `tailleRelation` | 10 % / 200 / −5 | 5–20 % / 100–400 / −2 à −10 | rendement et coût politique de la taille |
| `franchiseCut` / `franchiseRelation` | 1 point / −3 | — | baisse d'impôt et rancune des seigneurs |

## 8. Acceptance Criteria (et mesure)

Critères : voir la story. Mesure du 20/12/2026 (`mesure38/couronne38.mts` dans le dossier de travail, 8 graines) :

- **Monde sans joueur identique** : `simulate.ts 1792 42` donne 329 555 échanges et 3 782 001 actions, intégrité [] et
  bilan 0, en 46 s (25,7 ms par jour simulé, budget 40 ms). Un premier essai, où l'élection allait au journal, changeait
  le monde (344 114 échanges). Le seigneur élu « connaissait » l'événement et en parlait, et l'élagage du journal en
  chassait d'autres. D'où la règle 13.
- **Rythme** (4 graines × 1 792 jours, sans joueur) : 3 règnes par partie (le premier roi, l'élection de l'an 2, puis
  un interrègne après la mort d'un roi). 2 ou 3 maisons différentes règnent. Les règnes durent de 189 à 1 344 jours.
- **Prix d'une élection** (la veille, pour la meilleure perdante) : de 40 à 560 d, médiane 230 d environ. Avec un
  point pour 5 d (premier réglage), une élection disputée coûtait 200 d. La charge de bailli rapporte 160 d par an
  pendant tout le règne, ce qui était trop rentable. Le prix a été doublé (10 d le point), et la même élection en
  coûte 400.
- **Campagne** (8 graines, 300 jours, le joueur soutient la perdante du pronostic 8 semaines avant) : acheter les voix
  la veille fait gagner 5 fois sur 6 (400 d chaque fois). La sixième fois, la maison soutenue avait perdu ses terres
  à la guerre avant le scrutin : on ne pouvait plus voter pour elle. Plaider seul pendant 8 semaines (+3 par semaine) ne renverse pas une haine de −40
  entre maisons : il faut plus d'une saison. Gagner donne la charge de bailli à chaque fois, perdue si le roi meurt.
- **Décrets** (8 graines, 448 jours, roi joueur de Morin, un décret par saison) :

  | Décret | Guerres | Grogne moyenne | Trésor royal | Reste roi |
  |---|---|---|---|---|
  | aucun | 2,1 | 37,7 | −101 | 8/8 |
  | paix | 0 | 35,5 | −2 | 8/8 |
  | franchise | 1,25 | 31,5 | −311 | 8/8 |
  | taille | 2,5 | 36,7 | −46 | **0/8** |

  La taille rapporte 138 d la première saison, puis 27 à 38 d quand les trésors se vident. Huit tailles d'affilée
  font perdre la réélection (−40 d'estime avec chaque maison) : un roi qui pressure ses pairs n'est pas réélu.
  Argent et intégrité exacts partout.
