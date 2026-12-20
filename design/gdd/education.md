# Élever ses enfants : la voie, le temps passé ensemble, les fiançailles

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-037-education.md`
> **Code** : `src/engine/education.ts`, `src/engine/family.ts` (`eligible`), `src/engine/playerPower.ts` (`proposeMarriage`),
> `src/engine/sim.ts` (le lundi) · **Interface** : `src/ui/SidePanels.tsx` (onglet Famille), `src/ui/SuccessionModal.tsx`
> · **Tests** : `tests/education.test.ts`

## 1. Overview

Jusqu'ici, un enfant du joueur naissait, mangeait le pain du foyer et devenait adulte à 14 ans sans que rien de ce que
faisait le joueur ne compte. L'héritier qui reprenait la lignée partait de zéro. Désormais, de 6 à 13 ans, le joueur
choisit la **voie** de chacun de ses enfants (et de ses pupilles) : rester au foyer, entrer en **apprentissage** chez un
maître de la localité, servir comme **page** dans la maison d'un seigneur, être **confié à l'Église** ou aller à
l'**école**. Chaque voie coûte une pension payée le lundi et apprend à l'enfant les compétences de cette voie. Le
**temps passé avec l'enfant** décide de ses défauts à sa majorité. Dès 8 ans, le joueur peut **fiancer** un enfant à
un parti contre une dot ; les noces ont lieu quand les deux ont 16 ans. Un héritier qui reprend la lignée commence avec
tout cela : ses compétences, son grade, son titre, son rang d'Église, ses traits et son conjoint.

## 2. Player Fantasy

« Je prépare la génération suivante. » Le joueur pense au-delà de sa propre vie : il paie l'apprentissage de l'aîné à
la forge pour qu'il reprenne un métier, il place la cadette comme page chez le seigneur dont il a gagné l'estime pour
qu'elle soit faite écuyère, il passe une heure le soir avec le petit colérique pour le corriger, et il promet sa fille
à l'héritier d'une maison voisine contre une grosse dot. Quand il meurt, il choisit un héritier qui a déjà une place
dans le monde, et la chronique de la lignée raconte pourquoi.

## 3. Detailed Rules

1. **Qui.** Le joueur décide de ses enfants vivants et de ses pupilles (`guardianId`), jusqu'à leur majorité pour la
   voie, tant qu'ils ne sont pas mariés pour les fiançailles. Rien ne change pour un enfant que le joueur ne place pas,
   ni pour les enfants des habitants.
2. **Les voies** (une à la fois ; choisir ou changer de voie prend 30 minutes, et il faut avoir en poche la pension
   d'une semaine) :
   - **Au foyer** (par défaut) : rien à payer, rien d'appris en plus.
   - **Apprentissage** (dès 8 ans) : dans un atelier de la localité où vit l'enfant, chez un maître vivant qui n'est pas
     le joueur et qui ne le déteste pas (affinité au moins 0). Un maître ne prend qu'un enfant du joueur à la fois.
     Pension 3 d par semaine à la caisse de l'atelier. Apprend la compétence du métier de l'atelier (0,5 par jour) et
     un peu de commerce (0,1).
   - **Page** (dès 7 ans ; « demoiselle d'honneur » pour une fille) : dans une maison noble dont le seigneur vivant
     estime le joueur (affinité au moins 20) ou dont le joueur est membre. Pension 6 d par semaine au trésor de la
     maison. Apprend le combat (0,35), le commandement (0,15) et la diplomatie (0,15).
   - **Confié à l'Église** (oblat, dès 6 ans) : pension 1 d par semaine à l'intendance de la localité. Apprend la
     gestion (les lettres, 0,3), la médecine (0,15) et la diplomatie (0,1).
   - **École** (dès 6 ans) : pension 2 d par semaine à l'intendance. Apprend la gestion (0,3) et le commerce (0,25).
3. **Le lundi.** Pour chaque enfant dans une voie : la pension passe de celui qui l'a placé (ou, s'il est mort, du
   joueur s'il est de la famille) au maître, à la maison ou à l'intendance ; puis l'enfant reçoit sept jours de leçons
   (par `gainXp`, avec le facteur d'intelligence habituel). L'enfant revient au foyer si personne ne peut payer, si son
   atelier n'a plus de patron vivant (ou si c'est le joueur), ou si la maison est dissoute ou perd son seigneur.
4. **Passer une heure avec un enfant** (de tout âge avant 14 ans, au même endroit que le joueur, une fois par jour et
   par enfant) : +3 d'affinité et de confiance des deux côtés, +10 de besoin social pour le joueur, un moment compté.
5. **La majorité** (le premier lundi après ses 14 ans, pour un enfant qui a une éducation enregistrée) :
   - le maître ou le seigneur qui l'a élevé gagne +20 d'affinité et de confiance envers lui ;
   - l'apprenti sort **compagnon** de son métier s'il atteint la compétence d'un compagnon de cet atelier, sinon
     **apprenti** (le grade suit l'héritier comme le reste) ;
   - le page qui a au moins 25 en combat est fait **écuyer** de la maison et en devient vassal ;
   - l'oblat qui a au moins 20 en gestion devient **clerc** de sa paroisse (avec le service d'un clerc), sinon
     **sacristain** (avec la moitié de ce service) ;
   - l'écolier gagne **+1 d'intelligence** (au plus 10) ;
   - **les traits** : au moins 24 moments passés ensemble corrigent un défaut (paresseux, colérique, malhonnête,
     rancunier, avare) ou, s'il n'en a pas, donnent la qualité de sa voie (apprentissage : travailleur ; page : loyal ;
     Église : honnête ; école : prudent). Moins de 6 moments : une chance sur deux de prendre un défaut qu'il n'a pas.
     Entre les deux : une chance sur deux de prendre la qualité de sa voie. Une qualité chasse son contraire.
   - le bilan s'écrit dans la chronique et s'affiche à l'écran de succession.
6. **Fiancer** (enfant de 8 ans au moins, non marié, non promis ; s'il est majeur, il ne doit pas détester le joueur) :
   - le parti est de l'autre sexe, a au moins 8 ans, au plus 6 ans d'écart, n'est ni marié ni promis, n'est pas de la
     famille de l'enfant ni du joueur, n'est pas recherché ;
   - décide pour lui son **chef de famille** : lui-même s'il a 16 ans, sinon le plus aisé de ses parents ou son tuteur
     (pas le joueur) ; il doit estimer le joueur (affinité au moins 15) ;
   - le joueur verse la **dot** au chef de famille et doit garder 10 d ; le chef de famille et le joueur gagnent +10
     d'affinité et de confiance l'un pour l'autre ;
   - les promis ne se font plus courtiser par d'autres, et le joueur ne peut pas demander un promis en mariage ;
   - le premier lundi où les deux ont 16 ans (et ne sont pas en prison), les noces ont lieu comme toutes les noces du
     jeu (`wed` : foyer commun, festin, alliance si deux maisons s'unissent) ;
   - **rompre** : la dot reste à l'autre famille, son chef perd 20 d'affinité et de confiance pour le joueur.
   - Le joueur voit au plus 6 partis : les membres d'une maison noble d'abord, puis les familles les plus aisées.

## 4. Formulas

- **Leçons d'une semaine** : `xp = taux × 7`, puis `gainXp` (× `0,6 + intelligence × 0,08`, × 2 par atout « esprit
  vif »). Un niveau coûte `6 + 0,15 × niveau` points. Exemple : un apprenti d'intelligence 5 placé à 10 ans reçoit
  0,5 × 7 = 3,5 points par semaine, 224 points en 4 ans (64 semaines) : niveau 27 environ (`6L + 0,075 L² = 224`). Placé
  à 8 ans : 384 points, niveau 41 environ.
- **Coût d'une voie** : pension × semaines. 4 ans (64 semaines) : apprentissage 192 d, page 384 d, Église 64 d, école
  128 d. De 6 à 14 ans (128 semaines), le double.
- **Dot** : `20 + min(150, arrondi(0,1 × bourse du chef de famille)) + 100 si le parti ou son chef est d'une maison
  noble`. Exemples : une fille de journalier dont le père a 60 d : 26 d ; un fils de marchand dont la mère a 900 d :
  110 d ; l'héritier d'une maison dont le père a 3 000 d : 270 d.

## 5. Edge Cases

- **Le joueur meurt** pendant que l'enfant est dans une voie : la pension est prise sur le nouveau joueur s'il est de
  la famille de l'enfant (frère, sœur, parent) ou son tuteur ; sinon l'enfant revient au foyer au lundi suivant.
- **L'enfant devient le joueur** (il reprend la lignée) : il garde tout ce que son enfance lui a donné ; ses propres
  fiançailles tiennent mais les noces n'ont pas lieu seules (un joueur se marie par la demande en mariage), le
  joueur peut rompre.
- **Le maître vend ou cède l'atelier** : l'enfant reste à l'atelier, chez le nouveau patron. Si le patron meurt sans
  successeur ou si le joueur devient le patron, l'enfant revient au foyer (on ne se paie pas sa propre pension).
- **Pupilles** : un orphelin recueilli par le joueur se place comme ses enfants.
- **Un promis meurt, se marie ou rompt** : la promesse tombe au lundi suivant ; la dot n'est pas rendue.
- **L'enfant n'a jamais été ni placé ni visité** : il n'a pas d'éducation enregistrée et rien ne se passe à sa
  majorité (pas de tirage) ; c'est ce qui garde le monde des habitants identique.
- **Deux enfants du joueur promis l'un à l'autre** : impossible (famille).

## 6. Dependencies

- **Famille** (`family.ts`) : enfants, majorité à 14 ans, tutelle, noces (`wed`), cour hebdomadaire (les promis n'y
  sont plus éligibles). La fiche des familles reste valable ; celle-ci s'y ajoute.
- **Carrière** (`career.ts`) : `journeymanSkill` décide du grade de l'apprenti ; `gradeHeld` le garde.
- **Église** (story 030, `eglise.ts`) : rang et service d'un clerc ; l'école que le joueur clerc fait aux enfants du
  lieu reste à part et s'ajoute aux leçons de l'école.
- **Noblesse** : maisons, seigneurs, titre d'écuyer et vassaux (`joinOrg`).
- **Succession** : l'écran de succession montre le bilan de l'enfance des candidats.

## 7. Tuning Knobs

Tout est dans `EDUCATION` (`src/engine/education.ts`).

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `minAge` | foyer 0, apprentissage 8, page 7, Église 6, école 6 | 5–10 | quand une voie s'ouvre |
| `pension` | 0 / 3 / 6 / 1 / 2 d | 0–10 | coût hebdomadaire de chaque voie |
| `xpPerDay` | métier 0,5 ; combat 0,35 ; gestion 0,3… | 0,1–1 | niveau atteint à 14 ans |
| `pageAffinity` | 20 | 10–40 | difficulté de placer un page |
| `masterAffinity` | 0 | −20–20 | un maître refuse l'enfant d'un ennemi |
| `careGood` / `careLow` | 24 / 6 | 12–48 / 0–12 | moments qu'il faut pour corriger un défaut |
| `neglectChance` / `virtueChance` | 0,5 / 0,5 | 0–1 | chance d'un défaut ou d'une qualité |
| `mentorEsteem` | 20 | 0–40 | estime du maître ou du seigneur à la majorité |
| `squireCombat` / `clercGestion` | 25 / 20 | 15–40 | seuil d'écuyer et de clerc |
| `betrothMinAge`, `betrothMaxGap`, `weddingAge` | 8, 6, 16 | — | âges des fiançailles et des noces |
| `consentAffinity` | 15 | 0–40 | estime exigée de l'autre famille |
| `dowryBase`, `dowryShare`, `dowryCap`, `dowryNoble` | 20, 0,1, 150, 100 | — | la dot |
| `breakEsteem` | −20 | −40–0 | ce que coûte une rupture |

## 8. Acceptance Criteria

- Un enfant de 5 ans ne peut que rester au foyer ; on ne place que ses enfants et ses pupilles.
- Apprentissage : la pension va chaque lundi à la caisse de l'atelier (16 semaines : 16 × 3 d), l'enfant apprend le
  métier, l'argent total ne change pas ; un maître qui n'apprécie pas le joueur refuse ; un seul enfant par maître.
- Sans pension, ou sans maître, l'enfant revient au foyer.
- Page : refusé sous 20 d'affinité du seigneur ; la pension va au trésor de la maison ; à 14 ans avec 25 de combat,
  écuyer et vassal de la maison, le seigneur gagne +20 d'estime ; sinon pas de titre.
- Église : clerc à 20 de gestion, sacristain en dessous ; école : +1 d'intelligence ; apprentissage : compagnon s'il a le
  niveau.
- Traits : 24 moments corrigent un défaut ou donnent la qualité de la voie ; moins de 6 donnent un défaut une fois sur
  deux ; 6 et plus n'en donnent jamais.
- Passer une heure : une fois par jour, au même endroit, le temps avance d'une heure, l'estime grandit.
- Fiançailles : refusées sous 15 d'estime de l'autre famille ; la dot va au chef de famille, plafonnée, +100 pour une
  maison noble ; les promis ne se marient pas ailleurs ; noces au lundi où les deux ont 16 ans ; rompre coûte 20
  d'estime et la dot.
- Sans enfant placé ni fiancé, la simulation est identique (`simulate.ts 1792 42`).

### Mesure (20 graines × 448 jours, joueur marié, cinq enfants)

Script : un joueur marié reçoit cinq enfants, quatre de 10 ans et une de 12 ans. Il ne travaille pas ; sa bourse est
remise à 500 d chaque jour (le complément est compté à part comme argent venu de dehors), pour que les pensions ne
tombent pas faute d'argent : sans ce complément, nourrir cinq enfants vide 2 000 d en moins de 448 jours et tous les
enfants reviennent au foyer, ce qui ne mesurait rien. Trois modes : **témoin** (personne n'est placé ni fiancé),
**voies** (un enfant par voie, la fille de 12 ans fiancée au meilleur parti, une heure avec chacun tous les sept jours),
**délaissés** (mêmes voies et fiançailles, jamais une heure ensemble).

| | témoin | voies | délaissés |
|---|---|---|---|
| Intégrité, bilan d'argent | 0, 0 | 0, 0 | 0, 0 |
| Population, faim moyenne, grogne | 105 · 26,9 · 35,1 | 105,9 · 26,7 · 34,5 | 104,3 · 26,7 · 33,4 |
| Apprenti à 14 ans | — | compagnon 20 sur 20 (compétence 23 à 31) | compagnon 20 sur 20 |
| Page à 14 ans (combat) | — | 19 à 23, écuyer 0 sur 20 | idem |
| Oblat à 14 ans (gestion) | — | 15 à 26, clerc 3 sur 20 | idem |
| Écolier à 14 ans | — | gestion 15 à 20, +1 intelligence | idem |
| Défauts des quatre enfants placés (avant → après) | 18 → 18 | 18 → 0 | 18 → 57 |
| Fiançailles (consentement forcé) | — | 8 graines sur 20 avaient un parti, 8 noces, dot médiane 22 d | idem |

Placés à 10 ans, page et oblat n'atteignent pas les seuils d'écuyer (25 en combat) et de clerc (20 en gestion). Une
seconde mesure les place à **7 ans** (8 graines × 790 jours) : **8 pages sur 8 faits écuyers** (combat 30 à 36) et **8
oblats sur 8 clercs** (gestion 26 à 32) ; intégrité et bilan d'argent nuls. Les seuils restent donc à 25 et 20 : ils
récompensent le joueur qui place tôt, et le message de placement le dit (« placé avant 9 ans, c'est presque sûr »).
L'apprentissage ne s'ouvre qu'à 8 ans : un enfant de 7 ans reste au foyer dans ce second passage, comme prévu.
L'atelier choisi par le script est toujours une ferme (seuil de compagnon : 5) ; à la forge (seuil 27), un apprenti
placé à 10 ans avec 23 à 31 sortirait compagnon un peu plus d'une fois sur deux, et presque toujours placé à 8 ans
(environ 40, voir la section 4).

Sans enfant placé ni fiancé, `simulate.ts 1792 42` est identique à avant (Intégrité [], bilan 0, 329 555 échanges,
3 782 001 actions) : un enfant d'habitant n'a jamais d'éducation enregistrée et ne tire aucun dé.
