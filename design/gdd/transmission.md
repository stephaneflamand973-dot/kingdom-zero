# La transmission des ateliers

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-028-transmission.md`
> **Code** : `src/engine/transmission.ts` · **Tests** : `tests/transmission.test.ts`

## 1. Overview

Un patron qui vieillit cède son atelier à quelqu'un qui y travaille et sait le métier. Son enfant, son père ou son
frère le reçoit pour rien ; un ouvrier qu'il apprécie le lui rachète avec ses économies. Si ce repreneur est le
joueur, le patron l'attend, le lui annonce et lui propose l'affaire dans sa fenêtre. L'atelier ne change pas : même
caisse, mêmes ouvriers, même stock. Seuls le patron et l'argent changent de mains. Le village change ainsi sans le
joueur : on lit dans la chronique qu'Aubin a cédé les Essarts à son ouvrier, et le jour où le joueur travaille chez un
vieux maître, l'atelier peut lui revenir.

## 2. Player Fantasy

« J'ai appris le métier chez elle, et c'est à moi qu'elle laisse le fournil. » Le joueur qui travaille longtemps
au même endroit, qui s'entend bien avec son patron et met de l'argent de côté, se voit proposer l'atelier pour ce
qu'il peut payer : moins cher qu'un rachat, et le patron reste à son service. Les autres habitants vivent la même
histoire sous ses yeux : les patrons vieillissent, les ouvriers deviennent patrons.

## 3. Detailed Rules

1. **Quand.** Chaque lundi (jour de semaine 0, sauf le tout premier jour), après les changements d'emploi de la
   semaine, chaque affaire est examinée une fois.
2. **Qui cède.** Le propriétaire d'une affaire qui n'est pas une intendance, vivant, qui n'est pas le joueur, et qui
   a au moins `age` ans (58). Une affaire du joueur n'est jamais cédée à sa place.
3. **Qui peut reprendre.** Un ouvrier de l'affaire : un salarié de la liste des ouvriers, ou le joueur s'il y a une
   place ou un contrat en cours. Il doit avoir entre `minAge` et `maxAge` ans (18 à 55), au moins `minSkill` (30)
   dans la compétence du métier (`WORK_SKILL` de l'affaire), et, s'il n'est pas le joueur, ne posséder aucune autre
   affaire.
4. **Le prix.**
   - Pour un parent proche du patron (`kin` : son enfant, son père ou sa mère, son frère ou sa sœur), c'est gratuit.
   - Pour un autre, il faut que le patron l'apprécie : affinité du patron envers lui d'au moins `minAffinity` (10).
     Le repreneur paie ce qu'il peut, au plus la valeur de l'affaire, en gardant `keep` deniers (20). Il faut que
     cela fasse au moins `minShare` (la moitié) de la valeur ; sinon il ne peut pas reprendre.
5. **Le choix du patron.** Parmi les ouvriers qui peuvent reprendre : la famille d'abord, puis le plus habile dans le
   métier, puis l'identifiant le plus petit (pour qu'il n'y ait pas de hasard).
6. **Un autre habitant est choisi.** La cession a lieu tout de suite : le repreneur paie le patron
   (`transferMoney`, l'argent ne se crée pas), devient propriétaire (`transferBusiness`), et le patron reste à
   l'atelier comme ouvrier s'il y a de la place, sinon il cherche du travail. Chacun gagne +10 d'affinité et +10 de
   confiance envers l'autre. Un événement « vente » d'importance 3 est vu par tous les habitants de la localité :
   « Aubin Lessart, 58 ans, cède les Essarts à Mainard Cognée, son ouvrier, pour 549 d. » ou « … transmet le Grand
   Domaine des Prés à Pernelle Daubenton. »
7. **Le joueur est choisi.** Le patron l'attend : il ne cède à personne d'autre tant que le joueur reste le
   repreneur choisi. La première fois, un événement d'importance 2 le dit au joueur : « Perrine Fournier, 58 ans,
   cherche à qui céder le Fournil de Perrine : c'est à toi qu'elle pense (880 d). Va lui en parler. » Ce message
   n'est donné qu'une fois par affaire (`handOverOffered`, le jour où il a été donné).
8. **Reprendre.** Dans la fenêtre de ce patron, la section « Son affaire » montre « Reprendre <l'affaire> » avec
   le prix (ou « sans rien payer »). Le bouton n'est actif que si le patron est au même endroit que le joueur. Il
   prend 30 minutes et fait la même cession qu'en 6, puis dit si le patron reste à l'atelier ou se retire.
9. **Le joueur ne suit pas.** S'il quitte l'atelier, n'a plus l'argent, ou si un autre devient plus habile que lui,
   le patron choisit de nouveau la semaine suivante et peut céder à un autre ouvrier.

## 4. Formulas

**Valeur de l'affaire** (`businessValue`, déjà dans `finance.ts`) :

`valeur = caisse + 150 + Σ (stock de chaque marchandise × prix de référence)`

**Prix pour un repreneur hors de la famille** (`handOverPrice`) :

`peut = min(valeur, argent − keep)`

- `prix = peut` si `peut ≥ ⌈valeur × minShare⌉` et que l'affinité du patron envers lui est ≥ `minAffinity` ;
- sinon, pas de reprise.

| Variable | Sens | Valeurs observées |
|---|---|---|
| `valeur` | ce que vaut l'affaire, caisse comprise | 468 (bois) à 690 (forge) au départ, graine 42 ; 1 110 pour le Fournil de Perrine (caisse 652) dans la partie de test |
| `argent` | bourse du repreneur | 0 à environ 1 200 pour un ouvrier aisé |
| `keep` | ce qu'il garde | 20 |
| `minShare` | part minimale | 0,5 |

Exemple (le Fournil de Perrine, vu en jeu). Valeur 1 110, repreneur avec 900 d : `peut = min(1110, 880) = 880` ;
`⌈1110 × 0,5⌉ = 555` ; 880 ≥ 555, donc prix 880 d. Avec 570 d en poche : `peut = 550 < 555`, pas de reprise.

Ce prix est plus bas qu'un rachat (« Racheter l'affaire », 1 554 d pour le même fournil), parce que le patron cède à
quelqu'un qu'il connaît et qui reprend son métier.

## 5. Edge Cases

- **Le patron meurt avant de céder.** L'héritage habituel s'applique ; la transmission ne fait rien.
- **Le joueur est le repreneur mais n'est pas là.** Le bouton est grisé (« va voir Perrine sur place ») et
  `takeOver` refuse sans rien changer.
- **Le joueur est choisi, puis ne l'est plus.** Le patron cède au nouveau repreneur choisi la semaine suivante.
  Le message au joueur ne revient pas (`handOverOffered` reste posé).
- **L'atelier est plein.** Le cédant ne peut pas y rester : il devient sans emploi et cherche du travail, comme
  après une vente.
- **Un repreneur possède déjà une affaire.** Un habitant est écarté ; le joueur, lui, peut posséder plusieurs
  affaires.
- **Le patron est un seigneur ou l'affaire une intendance.** Les intendances ne sont jamais cédées.
- **Le patron a un prêt en cours.** La transmission ne touche pas à ses dettes ni à ses créances ; il garde ses
  échéances et touche l'argent de la vente. Mesuré : sur 10 parties de 8 ans, aucun repreneur ne fait défaut ; les défauts de paiement passent de
  1 254 à 1 263 au total (+0,7 %).
- **Le joueur a une place dans l'atelier.** Elle prend fin quand il devient propriétaire : on ne s'emploie pas
  soi-même (`transferBusiness`).

## 6. Dependencies

- **Finance** (`finance.ts`) : `businessValue`, `transferBusiness`, `ownedBusinesses`.
- **Économie** (`economy.ts`) : `transferMoney`, qui garde le total d'argent constant.
- **Famille** (`family.ts`) : `kin`.
- **Relations** (`social.ts`) : `getRelation`, `modifyRelation`.
- **Contrats** (`contracts.ts`) : `activeContract`, pour compter le joueur parmi les ouvriers.
- **Simulation** (`sim.ts`) : appelle `weeklyTransmissions` chaque lundi, après `jobHopping`.
- **Fenêtre d'un habitant** (`src/ui/NpcDialog.tsx`) : section « Son affaire ».
- Le rachat d'affaire (`businessesForSale`) traite déjà les patrons de 62 ans et plus comme vendeurs. La
  transmission passe avant, dès 58 ans, et seulement avec un ouvrier de l'atelier.

## 7. Tuning Knobs

Toutes dans `TRANSMISSION` (`src/engine/transmission.ts`).

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `age` | 58 | 56–62 | Plus bas : plus de cessions. Les patrons ont 57 ans au plus au départ et 65 ans au plus à 8 ans ; au-delà de 62, presque rien ne se passe en 16 ans. |
| `minSkill` | 30 | 20–50 | Plus haut : seuls les ouvriers aguerris reprennent ; le joueur doit s'être formé. |
| `minAge` / `maxAge` | 18 / 55 | — | Écarte les enfants et les vieux ouvriers. |
| `minShare` | 0,5 | 0,3–1 | Plus haut : moins de reprises hors de la famille, plus d'argent pour le cédant. |
| `keep` | 20 | 0–50 | Ce que le repreneur garde pour manger la semaine suivante. |
| `minAffinity` | 10 | 0–30 | Plus haut : le patron ne cède qu'à un ouvrier qu'il aime bien. |
| `thanks` | 10 | 0–20 | Lien créé entre cédant et repreneur. |

## 8. Acceptance Criteria

1. Un patron de 58 ans cède à son ouvrier habile (compétence ≥ 30, 18–55 ans, apprécié) qui paie au moins la
   moitié de la valeur ; l'argent total ne change pas ; le cédant reste ouvrier s'il y a de la place ; la caisse et
   les autres ouvriers restent (test).
2. Pour son enfant, c'est gratuit, et l'enfant passe devant un ouvrier plus habile (test).
3. Pas de cession avant 58 ans, à un ouvrier sous 30 de compétence, de plus de 55 ans, que le patron n'apprécie pas
   (affinité < 10), ou qui ne peut pas payer la moitié (tests).
4. Le joueur choisi : le patron attend, le dit une seule fois, et le bouton « Reprendre » apparaît dans sa fenêtre ;
   la reprise exige d'être sur place (tests et captures).
5. L'affaire du joueur n'est jamais cédée à sa place (test).
6. Sur 10 parties de 8 ans : intégrité 0, bilan d'argent 0, chômage et faim inchangés à la marge, défauts de
   paiement inchangés à la marge (mesure, voir la story).
