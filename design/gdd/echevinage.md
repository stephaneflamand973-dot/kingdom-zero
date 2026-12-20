# L'échevinage

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-032-echevinage.md`
> **Code** : `src/engine/echevinage.ts` · **Tests** : `tests/echevinage.test.ts`

## 1. Overview

Dans chaque localité, les notables élisent trois échevins, et le premier d'entre eux est maire. Les notables sont les
patrons d'un atelier ou d'un commerce et les maîtres d'une guilde. Le joueur notable peut briguer l'échevinage de la
localité où il habite. L'échevinage naît à ce moment ; la première élection a lieu un lundi, au moins 7 jours plus
tard, puis chaque année. Pour faire campagne, le joueur reçoit les notables à l'auberge. Une fois maire, il peut :
- faire distribuer le pain aux pauvres qui ont faim ;
- payer la corvée des chemins aux sans-emploi.

L'intendance paie tant qu'elle garde sa réserve ; au-delà, le maire paie de sa poche. Sans le joueur, il n'y a pas
d'échevinage : le monde reste celui d'avant.

## 2. Player Fantasy

« Je tiens la ferme des Lebrun ; cette année, c'est moi que les notables élisent maire. » C'est la deuxième moitié de
l'idée « guilde et ville » : après le métier, la cité. On ne gagne pas l'élection par le mérite seul, il faut l'estime
des autres notables, et elle se cultive autour d'une table. Une fois maire, le joueur a des leviers visibles : des
pauvres nourris et des chemins réparés. Chacun de ces gestes coûte quelque chose : la caisse de la ville, ou sa propre
bourse quand la caisse doit garder sa réserve.

## 3. Detailed Rules

1. **Notable.** Est notable d'une localité un adulte (18 ans ou plus, `minAge`) qui y habite et qui remplit l'une de
   ces conditions :
   - il y tient un atelier ou un commerce (pas l'intendance) ;
   - il est maître ou conseiller d'une guilde.
2. **Briguer.** Le joueur notable brigue l'échevinage de sa localité depuis la place, en 30 minutes. Si l'échevinage
   n'existait pas, il naît. La première élection a lieu le premier lundi au moins `firstDelayDays` (7) jours plus
   tard. La candidature est inscrite dans la chronique.
3. **Candidats.** Tous les notables non joueurs sont candidats d'office. Le joueur ne l'est que s'il a brigué. « Ne
   plus briguer » le retire ; il garde son siège jusqu'à l'élection.
4. **Vote.** Chaque notable non joueur vote pour le candidat, autre que lui-même, qu'il estime le plus. À estime
   égale, c'est l'identifiant qui départage. Le joueur ne vote pas.
5. **Classement.** Les candidats sont classés :
   - d'abord par nombre de voix ;
   - à égalité, le sortant passe devant (le maire, puis les échevins) ;
   - ensuite, c'est l'identifiant qui départage.

   Les trois premiers (`seats`) deviennent échevins, et le premier est maire. L'élection est inscrite dans la
   chronique avec le nombre de voix de chacun.
6. **Chaque lundi à 7 h** (`councilWeek`, dans la journée du monde) :
   - l'élection a lieu si son jour est venu, et la suivante est fixée un an plus tard (`termDays`, 112 jours) ;
   - un échevin qui n'est plus notable (mort, parti, sans atelier) perd son siège ; si c'était le maire, le premier
     échevin restant le remplace ;
   - le maire touche ses gages (`mayorPay`, 5 d) de la caisse de l'intendance, si elle garde au moins `payReserve`
     (300 d) après ce versement.
7. **Banquet des notables.** Un candidat ou un échevin reçoit les notables dans une auberge de sa localité, entre 17 h
   et 22 h, une fois par semaine. Le banquet dure 2 h et coûte 3 d par notable invité (`banquetPerGuest`), payés à
   l'auberge. Chaque convive gagne `banquetAffinity` (4) d'estime pour lui.
8. **Le maire agit sur la place, de 7 h à 19 h**, et chaque action ne revient qu'une fois par semaine.
9. **Qui paie.** Le pain et la corvée sont payés par l'intendance tant que sa caisse garde `townReserve` (300 d) après
   la dépense. Ce seuil est celui où commence le tribut au seigneur : en dessous, la caisse sert à la soupe populaire
   et aux gardes. Au-delà de cette réserve, le maire paie de sa poche ; s'il n'a pas l'argent, rien n'est fait. Le
   message dit combien il a payé de sa poche.
10. **Distribuer le pain (1 h).**
    - Les bénéficiaires sont au plus 6 habitants (`breadPeople`) qui ont moins de 15 d (`breadPoor`) et une faim
      d'au moins 30 (`breadHunger`). Les plus affamés passent en premier.
    - Chacun reçoit 2 miches (`breadLoaves`), achetées au fournil le moins cher qui a du pain **en abondance**,
      c'est-à-dire au-delà de deux fois son stock voulu (`breadAbundance`).
    - Ainsi le maire ne prend ni le pain des clients ni les invendus que les fournils donnent aux affamés.
    - Chaque bénéficiaire gagne +3 d'estime pour le maire.
11. **Payer la corvée des chemins (2 h).**
    - Les travailleurs sont au plus 6 sans-emploi valides (16 à 59 ans, santé > 50, pas malades, pas en prison, pas
      seigneurs). Les plus pauvres passent en premier.
    - Chacun touche 2 d, perd 10 d'énergie et gagne +2 d'estime pour le maire.
    - Les chemins gagnent 2 par travailleur, jusqu'à 100. La corvée est refusée si les chemins sont déjà à 100.
12. **Titre.** Le joueur élu porte « maire de X » ou « échevin(e) de X » dans l'en-tête de sa fiche.

## 4. Formulas

- **Coût du banquet** = `banquetPerGuest` × (nombre de notables non joueurs). Avec 7 notables : 3 × 6 = 18 d.
- **Pain en abondance** d'un fournil = stock de pain − ⌈`breadAbundance` × stock voulu⌉. Le fournil vend au maire tant
  que ce reste est d'au moins `breadLoaves`.
  - Exemple : avec un stock voulu de 35 et 104 miches, l'abondance vaut 104 − 70 = 34, de quoi servir 6 personnes à
    2 miches.
- **Payeur** d'une dépense *c* :
  - l'intendance si sa caisse − *c* ≥ `townReserve` ;
  - sinon le maire si son argent ≥ *c* ;
  - sinon personne.
- **Chemins** après la corvée = min(100 ; chemins + *n* × `corveeInfra`), où *n* est le nombre de travailleurs.

## 5. Edge Cases

- **Le joueur n'est plus notable** (il vend son atelier) : il perd son siège le lundi suivant. S'il était maire, le
  premier échevin restant le devient.
- **Tous les autres notables ont la même estime** pour deux candidats : l'identifiant départage. À égalité de voix, le
  sortant garde sa place, qu'il soit le joueur ou non.
- **Personne ne vote pour le joueur** : il n'est pas élu, et peut rester candidat pour l'année suivante.
- **Brigue un mercredi** : l'élection tombe tout de même un lundi, au moins 7 jours plus tard.
- **Intendance à sa réserve et maire sans le sou** : le pain et la corvée sont refusés avec un message qui le dit.
- **Les fournils n'ont pas de pain en abondance** : la distribution est refusée, sans rien acheter.
- **Personne de pauvre et d'affamé**, ou **personne sans emploi** : la distribution, ou la corvée, est refusée.
- **Un mineur** n'est jamais notable, même s'il hérite d'un atelier.
- **L'intendance** n'est pas l'atelier d'un notable : son tenancier ne compte pas.

## 6. Dependencies

- **Économie** (`economy.ts`) : `transferMoney` et `transferItem` conservent l'argent et les biens, et `askPrice`
  donne le prix du pain.
- **Relations** (`social.ts`) : l'estime décide des votes, et le maire la gagne ou la perd par ses actions.
- **Noblesse** (`nobility.ts`) : la réserve `townReserve` est le seuil du tribut que l'intendance verse au seigneur.
- **Guildes** (`guilde.ts`, story 031) : les maîtres et les conseillers d'une guilde sont notables.
- **Monde** (`sim.ts`) : `councilWeek` tourne chaque lundi à 7 h, après la semaine des guildes.
- **Interface** : `ActionPanel` (bloc « L'échevinage », sur la place et à l'auberge) et `SidePanels` (le titre).

## 7. Tuning Knobs

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `seats` | 3 | 1–5 | Nombre d'échevins ; plus il y en a, plus il est facile d'avoir un siège. |
| `termDays` | 112 j | 56–224 | Durée d'un mandat (une année). |
| `firstDelayDays` | 7 j | 7–28 | Temps de campagne avant la première élection. |
| `banquetPerGuest` / `banquetAffinity` | 3 d / +4 | 2–6 / 2–6 | Prix et effet de la campagne. |
| `mayorPay` / `payReserve` | 5 d / 300 d | 2–10 / ≥ 300 | Gages du maire ; sous 300, l'intendance ne doit pas les verser. |
| `townReserve` | 300 d | ≥ 300 | Ce que l'intendance garde pour la soupe et les gardes ; plus bas, elle se vide (section 8). |
| `breadAbundance` | 2 | ≥ 1,5 | Le maire ne prend que le pain au-delà de ce multiple du stock voulu. |
| `breadPeople`, `breadLoaves` | 6, 2 | 3–10, 1–3 | Ampleur d'une distribution. |
| `corveeWorkers`, `corveePay`, `corveeInfra` | 6, 2 d, 2 | 3–10, 1–4, 1–3 | Ampleur et coût d'une corvée. |

## 8. Acceptance Criteria

1. Un notable (atelier ou commerce dans la localité, ou maître d'une guilde, 18 ans au moins) brigue l'échevinage
   depuis la place ; l'élection a lieu un lundi, au moins 7 jours plus tard. Un non-notable, ou un joueur loin de la
   place, est refusé.
2. Chaque notable non joueur vote pour le candidat qu'il estime le plus, jamais pour lui-même ; à égalité, le
   sortant passe, puis l'identifiant. Les 3 premiers sont échevins, le premier est maire, et la chronique le dit.
3. L'élection revient tous les 112 jours, un lundi à 7 h, dans la journée du monde ; le maire touche 5 d par semaine
   si l'intendance garde 300 d ; un échevin qui n'est plus notable perd son siège.
4. Le banquet (auberge de la localité, 17 h à 22 h, une fois par semaine) coûte 3 d par notable invité, payés à
   l'auberge, et donne +4 d'estime à chacun.
5. Le maire distribue le pain une fois par semaine, sur la place et de jour, aux pauvres affamés : 2 miches chacun,
   achetées seulement au-delà de deux fois le stock voulu d'un fournil. L'intendance ne descend jamais sous 300 d ;
   au-delà, le maire paie de sa poche, et le message dit combien.
6. La corvée paie 2 d à chacun des 6 sans-emploi au plus, et les chemins gagnent 2 par travailleur.
7. L'argent total ne change jamais, et l'intégrité du monde reste sans erreur.
8. `simulate.ts 1792 42` est identique : il n'y a pas d'échevinage sans le joueur.

**Mesure (20/12/2026)** : `.tmpmesure/eche32.mts`, 224 jours, 45 graines (1 à 44 et 42). Le joueur tient la ferme
des Lebrun à Valcendre et en retire les bénéfices chaque semaine. Il est sur la place à 9 h et à l'auberge le soir.
Les quatre variantes :
- **témoin** : il ne brigue pas ;
- **neutre** : il ne brigue pas, mais va à l'auberge comme le maire ;
- **maire** : il brigue, reçoit les notables chaque semaine, puis, élu, distribue le pain et paie la corvée dès qu'il
  le peut ;
- **maire + supplique** : le même, avec en plus une supplique au seigneur tous les 28 jours, pour 60 d d'aide prise au
  trésor de sa maison.

La faim est relevée chaque jour à 9 h ; les crimes comptent les vols, rackets, vandalismes et embuscades dans
Valcendre.

| Moyenne sur 45 graines | Témoin | Neutre | **Maire (livré)** | Maire + supplique (retirée) |
|---|---|---|---|---|
| Élu maire au 7e jour et réélu au 119e | — | — | 45 / 45 | 45 / 45 |
| Distributions de pain / corvées / banquets | — | — | 30 / 26 / 32 | 30 / 26 / 32 |
| Chemins de Valcendre | 56,3 | 56,3 | **90,4** | 91,2 |
| Prospérité | 75,1 | 75,1 | **79,5** | 78,9 |
| Grogne | 29,2 | 29,1 | **27,5** | 29,5 |
| Faim | 22,2 | 22,2 | 22,2 | 22,4 |
| Crimes (moyenne) | 13,9 | 14,0 | **11,6** | 23,3 |
| Graines où les vols s'emballent (plus de 100) | 3 | 3 | **3** | 6 |
| Caisse de l'intendance | 106 | 94 | 98 | 98 |
| Trésor de la maison seigneuriale | 375 | 383 | **379** | 329 |
| Défauts de paiement | 45,2 | 46,2 | 45,6 | 44,0 |
| Argent du joueur | +1 070 | +1 071 | +779 | +708 |

Ce qui a été essayé et retiré, mesure à l'appui :
- **Le pain et la corvée payés sur l'intendance, avec une réserve de 30 puis de 120 d.** L'intendance se vidait, sa
  soupe populaire s'arrêtait et les pauvres volaient. La réserve vaut maintenant 300 d, le seuil du tribut.
- **Une supplique qui baissait l'impôt.** Elle privait l'intendance de ses recettes.
- **Une supplique qui demandait au seigneur une aide pour l'intendance** (colonne de droite). Elle prenait en moyenne
  46 d au trésor de la maison seigneuriale, et les vols s'emballaient dans deux fois plus de graines.
- **Le pain acheté à n'importe quel fournil.** Le maire prenait le surplus que les fournils donnent aux mendiants :
  il n'achète plus qu'au-delà de deux fois le stock voulu.

**Une fragilité qui existait avant cette story.** Dans les graines où les vols s'emballent, le voleur est presque
toujours Gaucher, l'héritier de la maison Delaval (malhonnête, ambitieux). Il dépense environ 50 d par semaine et n'en
reçoit que 25 de sa maison, puis vole du pain en boucle. Cela arrive sans joueur (3 graines sur 45 ici, 4 sur 15 dans
le monde entier) ; le moindre changement redistribue les graines où cela arrive. Deux corrections ont été essayées et
abandonnées : relever son train de vie, ou le laisser demander 10 d à sa maison. Toutes deux vidaient de moitié le
trésor des maisons. Cette décision d'équilibrage revient à Stéphane.
