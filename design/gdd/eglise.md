# L'Église

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-030-eglise.md`
> **Code** : `src/engine/eglise.ts` · **Tests** : `tests/eglise.test.ts`

## 1. Overview

Le joueur peut entrer au service de l'église de sa localité, sur la place. Il y monte quatre rangs : sacristain
(servir à l'église), clerc (écrire pour les gens, faire l'école aux enfants), curé (la dîme du lundi, le sermon du
dimanche, les mariages bénis, l'aumône, l'asile des recherchés), puis abbé (la dîme et le sermon s'étendent à toutes
les terres du seigneur). Une femme est sacristine, clergesse, prieure, abbesse. Le prix de la cure : on ne peut pas
être marié, ni se marier ensuite. Rien ne change dans le monde tant que le joueur n'est pas curé ou abbé.

## 2. Player Fantasy

« Le dimanche, tout le village m'écoute. » Le joueur n'a pas d'épée ni d'atelier, mais il a la parole. Il peut
apaiser une localité au bord de la révolte, ou l'attiser contre un seigneur qui la pressure. Il protège un homme
traqué. Il vit de la dîme et la rend en aumônes, ou la garde. C'est une voie d'influence, avec un renoncement : pas
de mariage, donc pas d'enfant légitime pour reprendre le flambeau.

## 3. Detailed Rules

1. **Entrer.** Sur la place d'une localité, à partir de 14 ans, si l'on n'est pas recherché : « Entrer au service de
   l'église ». Le joueur devient sacristain de cette paroisse (`church.parishId`). Il ne sert qu'une paroisse.
2. **Le service.** Un compteur `service` monte avec chaque tâche. Le rang de clerc arrive tout seul à `ranks.clerc`
   (40), annoncé une fois dans la chronique. La cure et l'abbaye se demandent.
3. **Servir à l'église** (sacristain et plus) : 2 h, de 6 h à 20 h, sur la place de sa paroisse ; service +4 et un peu
   de diplomatie. Pas d'argent : c'est l'apprentissage.
4. **Écrire pour les gens** (clerc et plus) : 2 h, une fois par jour, de 7 h à 19 h. Les `writingClients` (3) habitants
   les plus aisés de la paroisse (au moins 30 d) paient chacun `writingFee` (2 d) pour une lettre, un compte, un contrat,
   et gagnent +1 d'affinité et de confiance. Service +2.
5. **Faire l'école** (clerc et plus) : 2 h, une fois par jour, de 7 h à 17 h. Chaque enfant de 6 à 13 ans de la paroisse
   gagne 2 points d'expérience en gestion ; pour chacun, un parent qui a au moins 5 d paie 1 d (et gagne +2
   d'affinité, une fois). Service +3. Au début d'une partie, il n'y a pas d'enfant de cet âge : l'école sert quand les
   enfants nés en jeu grandissent.
6. **La cure** (le prieuré pour une femme) : un clerc qui a `ranks.cure` (200) de service et n'est pas marié (ou est
   veuf) la demande à l'église. Il devient curé. Désormais, « Demander en mariage » est refusé.
7. **La dîme** : chaque lundi, chaque adulte (16 ans et plus) des paroisses du joueur verse
   `min(2, floor(bourse × 0,02))` : rien sous 50 d, 1 d de 50 à 99 d, 2 d au-delà. L'argent va au joueur.
8. **Le sermon** : le dimanche de 8 h à midi, une fois, 1 h, sur la place de sa paroisse.
   - « Prêcher la paix » : la grogne de chaque paroisse baisse de `sermonPower` à son prochain calcul (le lundi), pour 7
     jours. Chaque habitant gagne +1 d'affinité envers le joueur.
   - « Prêcher contre les puissants » : la grogne monte d'autant ; les habitants gagnent +2 d'affinité, le seigneur de
     chaque paroisse perd 10 d'affinité et de confiance.
   - Service +4.
9. **Les mariages** : quand deux habitants se marient dans une paroisse du joueur curé, il bénit leur union : le plus
   aisé lui paie `weddingFee` (5 d, au plus ce qu'il a), les deux époux gagnent +3 d'affinité, et la chronique le dit
   (« … ; Aélis Garnier bénit leur union (5 d) »).
10. **L'aumône** : sur la place de sa paroisse, 30 min, 10 d : 2 d à chacun des cinq habitants les plus pauvres (moins
    de 10 d), les plus affamés d'abord ; +4 d'affinité et de confiance chacun. Service +2.
11. **L'asile** : dans la fenêtre d'un habitant recherché, présent, dans une paroisse du joueur curé : « Donner asile ».
    Pendant 7 jours, les gardes ne l'arrêtent pas dans cette localité. Il gagne +15 d'affinité et +10 de confiance ;
    le seigneur de la localité perd 8 d'affinité et de confiance.
12. **L'abbaye** : un curé depuis au moins 112 jours (un an), avec `ranks.abbe` (600) de service et l'appui du
    seigneur de sa paroisse (affinité ≥ 30), la demande à l'église. Abbé, la dîme et le sermon valent pour toutes
    les localités tenues par ce seigneur. Si le joueur est lui-même ce seigneur, son appui va de soi.
13. **Quitter l'Église** : possible à tout moment, le rang est perdu.

## 4. Formulas

Variables : `B` = bourse d'un habitant (d), `C` = charisme du joueur (1 à 10).

1. **Dîme par adulte** : `min(2, floor(0,02 × B))`. 49 d → 0 ; 50 d → 1 ; 120 d → 2.
2. **Force du sermon** : `round(3 + 0,5 × C)`, de 4 (C 1, arrondi de 3,5) à 8 (C 10). Grogne :
   `… − sermonRelief`, où `sermonRelief = ±force` si le sermon a moins de 7 jours, sinon 0.
3. **Écrits** : 3 × 2 d = 6 d par jour au plus.
4. **École** : 1 d par enfant dont un parent a au moins 5 d.
5. **Aumône** : 10 d → 5 × 2 d.

## 5. Edge Cases

- **Joueur marié** : la cure est refusée (« Un curé ne peut pas être marié »). Veuf : permis.
- **Curé qui voudrait se marier** : « Un curé ne se marie pas. » Il peut quitter l'Église d'abord.
- **Joueur recherché** : il ne peut pas entrer au service.
- **Hors de la paroisse** : servir, écrire, l'école, l'aumône et le sermon refusés, avec la raison.
- **Pas d'enfant** : le bouton de l'école est grisé (« Pas d'enfant de 6 à 13 ans ici »).
- **Personne d'assez riche** : l'écritoire est refusée, sans perte de temps.
- **Personne de pauvre** : l'aumône est refusée, sans dépense.
- **Deux sermons le même dimanche** : refusé. Un sermon la semaine précédente n'agit plus.
- **Seigneur absent ou mort** : l'abbaye est refusée faute d'appui.
- **Le joueur seigneur de sa paroisse** : l'asile et le sermon de colère ne lui coûtent pas sa propre estime.
- **Asile d'un recherché qui quitte la localité** : il n'est plus protégé ailleurs.
- **Le joueur quitte l'Église** : la dîme cesse le lundi suivant ; le sermon déjà donné agit jusqu'au bout de sa semaine.

## 6. Dependencies

- **Grogne et gouvernement** (`nobility.ts`, `computeUnrest`) : le sermon est un terme de plus, comme la chapelle et
  l'audience du seigneur (phase 12).
- **Justice** (`justice.ts`, `hourlyJustice`) : l'asile empêche l'arrestation.
- **Famille** (`family.ts`, `wed`) : la bénédiction des noces ; `playerPower.ts` refuse le mariage d'un curé.
- **Économie** (`economy.ts`) : dîme, écrits, école, casuel et aumône passent par `transferMoney`.
- **Relations** (`social.ts`) et **compétences** (`skills.ts` : diplomatie, gestion).
- **Simulation** (`sim.ts`) : la dîme du lundi.

## 7. Tuning Knobs

Tous dans `EGLISE` (`src/engine/eglise.ts`).

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `ranks` | 40 ; 200 ; 600 | — | Vitesse de la carrière |
| `abbeDays`, `abbeAffinity` | 112 ; 30 | 56–224 ; 20–50 | Accès à l'abbaye |
| `servePerHour`, `serveHours` | 2 ; 2 | 1–3 | Service gagné en servant |
| `writingClients`, `writingFee`, `writingMin` | 3 ; 2 ; 30 | 1–5 ; 1–3 ; 20–60 | Revenu du clerc |
| `schoolXp`, `schoolFee` | 2 ; 1 | 1–4 ; 0–2 | École |
| `titheRate`, `titheCap` | 0,02 ; 2 | 0,01–0,05 ; 1–3 | Revenu du curé, poids sur les bourses |
| `sermonBase`, `sermonPerCharisme`, `sermonDays` | 3 ; 0,5 ; 7 | 2–5 ; 0–1 ; 7 | Effet du sermon sur la grogne |
| `angryLord` | −10 | −20 à −5 | Prix d'un sermon de colère |
| `weddingFee` | 5 | 0–10 | Casuel des noces |
| `almsAmount`, `almsShare` | 10 ; 2 | — | Aumône |
| `asylumDays`, `asylumLord` | 7 ; −8 | 3–14 ; −15 à −3 | Asile |

## 8. Acceptance Criteria

Voir la story 030. Mesures faites avant livraison :

- **Monde inchangé** sans le joueur : `simulate.ts 1792 42` donne exactement les mêmes échanges (329 555) et actions
  (3 782 001) qu'avant, intégrité vide, bilan d'argent 0.
- **Une carrière de 224 jours** (script : chaque jour, servir, écrire, l'école si possible, demander la cure puis
  l'abbaye dès que possible ; sermon de paix le dimanche, aumône le mercredi), comparée à un témoin qui passe le même
  temps sur la place sans rien faire, graines 42, 7 et 11 :

| Mesure | Témoin | Avec l'Église |
|---|---|---|
| Rangs | — | clerc au 9e jour, curé au 36e ; abbé au 148e (graines 7 et 11 ; sur la 42, le seigneur n'a pas d'estime) |
| Argent gagné, net (après aumônes et dépenses) | 0 | +327 à +407 d |
| Écrits | — | 1 290 d (6 d par jour) |
| Grogne moyenne de la paroisse | 40,6 / 27,3 / 27,4 | 34,6 / 21,9 / 25,1 |
| Faim moyenne de la paroisse | 24,7 / 24,8 / 24,3 | 24,2 / 23,6 / 24,1 |
| Défauts de paiement, total des 3 parties | 131 | 132 |
| Réputation locale | 0 | 89 à 93 |
| Intégrité | 0 | 0 |

- **L'école** n'a pas d'élève au début d'une partie : le plus jeune habitant a 17 ans. Elle sert quand les enfants nés
  en jeu ont 6 ans ; d'où l'écritoire, le revenu du clerc dès le premier jour.
