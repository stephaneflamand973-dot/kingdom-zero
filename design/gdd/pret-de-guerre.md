# Le prêt de guerre

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-034-pret-de-guerre.md`
> **Code** : `src/engine/pretguerre.ts`, `src/engine/nobility.ts` (`warWeek`, `weeklyGovernance`) · **Tests** : `tests/pretguerre.test.ts`

## 1. Overview

Pendant une guerre entre deux maisons, le joueur peut prêter 100, 200 ou 400 d au seigneur de l'une d'elles. L'argent
va droit au trésor de la maison : elle paie ses soldats plus longtemps, en lève de nouveaux, et un assaillant ne
s'arrête plus faute d'argent. La maison rend la somme et un quart d'intérêts quand la paix est faite, ou au plus tard
huit semaines après le prêt, sur ce que son trésor peut donner chaque lundi. Si elle n'a toujours pas tout payé quatre
semaines après l'échéance, elle renie sa dette : on ne saisit pas un seigneur. Si la maison financée gagne la guerre,
son seigneur fait du prêteur un écuyer (prêt de 200 d ou plus) ou un conseiller (prêt de 400 d, s'il est déjà écuyer
de la maison), et les droits du titre (200 ou 400 d) sont pris sur ce que la maison doit ; sinon il lui garde sa
reconnaissance. C'est la seconde moitié de l'idée 6, « banquier » ; la première
est le comptoir de prêt (story 033).

## 2. Player Fantasy

« J'ai acheté mon titre avec de l'or, pas avec mon épée. » Le joueur riche qui ne sait pas se battre a une autre
voie vers la noblesse : parier sur la bonne maison. Le titre coûte le même prix qu'ailleurs (200 d l'écuyer, comme en
requête), mais on ne le paie que si la maison gagne, et la charge de conseiller, qu'aucune bourse n'achète en temps
de paix, devient à vendre. C'est un pari :
- il faut choisir le camp qui gagnera, sans le savoir ;
- l'argent prêté aide vraiment ce camp, donc le pari se gagne aussi en payant ;
- une maison qui perd peut ne jamais rendre l'argent.

## 3. Detailed Rules

1. **Quand.** Une guerre est en cours (`activeWar`) et elle n'a pas encore de prêt (un prêt par guerre). Le joueur
   parle au seigneur de l'une des deux maisons, éveillé, au même endroit que lui.
2. **Qui ne peut pas.** Le seigneur de la maison (il verse à son propre trésor) ; un membre de la maison d'en face ;
   un joueur recherché ; un joueur que le seigneur n'estime pas (affinité sous `minAffinity`, 0) ; une bourse qui n'a
   pas la somme.
3. **Prêter.** Le joueur choisit 100, 200 ou 400 d (`amounts`). La somme passe de sa bourse au trésor de la maison. La
   maison devra `due = arrondi(somme × (1 + interest))`, soit 125, 250 ou 500 d. L'échéance tombe `weeks` (8)
   semaines plus tard. Le seigneur gagne +5 d'affinité et +5 de confiance. Le prêt est raconté et prend 30 minutes.
4. **La guerre finit.** Dès qu'une guerre se termine, `settleWarLoan` regarde le camp gagnant :
   - l'assaillant gagne en prenant la localité ; le défenseur gagne quand la paix est faite (deux victoires, six
     batailles ou un assaillant à sec) ;
   - **maison financée perdante** : pas de titre (la dette reste due) ;
   - **gagnante, joueur sans titre, prêt ≥ `squireMin` (200)** : le joueur devient écuyer et vassal de la maison ;
     les droits, `squireFee` (200 d), sont retranchés de ce que la maison doit (`fee`) ;
   - **gagnante, joueur écuyer et membre de la maison, prêt ≥ `councilMin` (400)** : il devient conseiller ; les
     droits, `councilFee` (400 d), sont retranchés de la dette ;
   - **sinon** (prêt de 100 d, écuyer d'une autre maison, déjà conseiller) : +15 d'affinité et +15 de confiance
     (`gratitude`) ;
   - la récompense n'est donnée qu'une fois.
5. **Remboursement.** Chaque lundi, après les batailles, pour chaque prêt en cours :
   - le prêteur est mort : la dette s'éteint (même règle que les prêts entre habitants) ;
   - la maison n'a plus de seigneur : la dette est perdue ;
   - la guerre dure encore et l'échéance n'est pas passée : rien ;
   - sinon la maison verse `min(reste dû, trésor − keep)` (elle garde 40 d pour ses soldes) ;
   - tout est payé : le prêt est rendu ;
   - rien de complet `graceWeeks` (4) semaines après l'échéance : la maison renie sa dette, le joueur perd le reste et
     son estime pour le seigneur baisse (−20 d'affinité, −30 de confiance).
6. **Ce que le joueur voit.** Dans le dialogue du seigneur, sous les requêtes, « Financer la guerre » explique le
   marché et propose trois boutons « Prêter 100 / 200 / 400 d » avec la somme rendue ; un bouton grisé dit pourquoi.
   La créance s'affiche dans le dialogue du seigneur et dans l'onglet Biens, « On te doit ».

## 4. Formulas

| Grandeur | Formule | Valeurs |
|---|---|---|
| Somme due | `due = round(amount × (1 + interest))` | 100 → 125, 200 → 250, 400 → 500 |
| Droits du titre | `fee = min(squireFee ou councilFee, due − paid)` | écuyer 200, conseiller 400 |
| Reste dû | `due − paid − fee` | 200 d prêtés, écuyer : 50 d rendus |
| Échéance | `dueDay = jour du prêt + weeks × 7` | jour + 56 |
| Versement du lundi | `pay = min(due − paid, max(0, trésor − keep))` | trésor 130, reste 250 → 90 |
| Reniement | lundi où `jour ≥ dueDay + graceWeeks × 7` et `paid < due` | jour + 84 |

Exemple : 200 d prêtés le jour 10, la paix le jour 31 avec 130 d au trésor ; le lundi suivant la maison verse 90 d,
garde 40 d ; elle verse les 160 d restants dès que son trésor le permet, au plus tard avant le jour 94.

## 5. Edge Cases

- **Le seigneur meurt pendant la guerre** : son héritier mène la maison ; la dette reste celle de la maison. La
  récompense vient du nouveau seigneur. Sans héritier, la maison disparaît et la dette est perdue.
- **Le joueur meurt** : la dette s'éteint ; son héritier n'hérite ni de la créance ni du titre promis.
- **Le joueur est déjà conseiller** : la victoire ne lui vaut que la reconnaissance.
- **Le joueur devient lui-même seigneur d'une des maisons** : il ne peut plus prêter à sa propre maison (il verse au
  trésor) ; un prêt déjà fait reste dû.
- **La guerre est une révolte** (une maison dépossédée qui reprend sa terre) : même règle, c'est une guerre.
- **Égalité** : il n'y a pas d'égalité ; une guerre finit toujours sur la prise de la localité ou sur la paix.
- **Sauvegardes anciennes** : `War.loan` est optionnel ; une ancienne partie n'a aucun prêt.

## 6. Dependencies

- **Noblesse et guerres** (`nobility.ts`) : `warWeek` appelle `settleWarLoan` aux deux fins de guerre ;
  `weeklyGovernance` appelle `warLoanWeek` après `warWeek`. Le trésor sert aux soldes (désertion faute de solde), aux
  recrues (`affordable`) et décide si un assaillant continue (trésor < 20 : paix).
- **Titres** (`playerPower.ts`) : les mêmes titres que la requête au seigneur (`p.title`, rôle `vassal` ou
  `conseiller`) ; un écuyer peut ensuite fonder sa maison.
- **Relations** (`social.ts`) : affinité et confiance du seigneur.
- **Le comptoir de prêt** (story 033, `banque.ts`) : l'autre moitié du métier de banquier ; les deux sont
  indépendants.

## 7. Tuning Knobs

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `amounts` | 100, 200, 400 | 50–800 | poids du prêt dans une guerre (trésors de 100 à 600 d) |
| `interest` | 0,25 | 0,1–0,4 | gain du prêteur ; plus haut, plus de maisons renient |
| `weeks` | 8 | 4–12 | plus court, la maison paie en pleine guerre et s'affaiblit |
| `graceWeeks` | 4 | 2–8 | patience avant le reniement |
| `keep` | 40 | 20–100 | ce que la maison garde avant de payer (soldes) |
| `minAffinity` | 0 | −20–20 | qui peut prêter |
| `squireMin`, `councilMin` | 200, 400 | — | prêt qui vaut un titre ; au moins les droits |
| `squireFee`, `councilFee` | 200, 400 | = prix en requête | prix du titre, pris sur la dette ; à 0, le titre serait gratuit (mesuré : voir 8) |
| `gratitude` | 15 | 5–25 | ce que vaut une victoire sans titre |

## 8. Acceptance Criteria

Critères (tests `tests/pretguerre.test.ts`, 13 tests, vus en échec par 35 mutations sur 35) :

- Pendant une guerre, prêter 100, 200 ou 400 d au seigneur présent et éveillé d'une des deux maisons ; refus pour sa
  propre maison, la maison d'en face, un recherché, un seigneur qui ne t'estime pas, une bourse trop maigre, une somme
  hors liste, une guerre qui a déjà son prêt.
- L'argent passe de la bourse au trésor ; la maison doit `due` ; l'argent du monde ne change jamais.
- Rien n'est rendu tant que dure la guerre avant l'échéance ; ensuite la maison verse chaque lundi ce que son trésor
  a au-delà de 40 d ; au bout de quatre semaines de retard, elle renie le reste et le joueur lui en veut.
- Un prêteur mort éteint la dette ; une maison sans seigneur la perd.
- La maison gagne (prise de la localité ou paix) : écuyer pour 200 d, conseiller pour 400 d (déjà écuyer de la
  maison), droits pris sur la dette ; sinon la reconnaissance ; une seule fois ; rien si elle perd.
- Sans prêt, rien ne change : `simulate.ts 1792 42` identique (329 555 échanges).

### Mesure (20 graines × 448 jours, joueur frugal avec 1 500 d en plus, un prêt à chaque guerre)

Le joueur prête 200 d à chaque guerre : à l'assaillant, au défenseur, ou au camp le plus fort (armée + trésor / 100) ;
puis 400 d au plus fort. « Coût net » : ce que le joueur a de moins en bourse que sans prêter.

| | Sans prêt | Assaillant | Défenseur | Le plus fort | Le plus fort, 400 d |
|---|---|---|---|---|---|
| guerres | 2,30 | 2,05 | 2,25 | 2,05 | 2,10 |
| conquêtes | 1,50 | 1,60 | 1,50 | 1,55 | 1,70 |
| batailles | 5,15 | 4,45 | 5,15 | 4,50 | 4,70 |
| prêts | 0 | 1,85 | 2,20 | 1,90 | 2,05 |
| guerres gagnées par la maison financée | — | 1,40 | 0,75 | 1,50 | 1,85 |
| graines où le joueur finit écuyer | 0 | 20 | 14 | 20 | 20 |
| graines où il finit conseiller | 0 | 0 | 0 | 0 | 14 |
| prêts reniés | 0 | 0,05 | 0,95 | 0,05 | 0,15 |
| droits pris sur la dette | 0 | 200 | 140 | 200 | 480 |
| coût net en bourse | 0 | 125 | 135 | 123 | 306 |
| trésors des maisons | 573 | 554 | 590 | 529 | 471 |
| soldats | 9,7 | 9,7 | 9,5 | 9,7 | 10,3 |
| faim moyenne | 23,7 | 23,1 | 22,9 | 23,1 | 23,0 |
| grogne moyenne | 36,2 | 36,1 | 36,2 | 36,2 | 36,5 |
| incohérences | 0 | 0 | 0 | 0 | 0 |

Ce que la mesure a changé : une première version donnait le titre **en plus** du remboursement. L'assaillant gagne 9
guerres sur 10 quand on le finance ; le joueur devenait écuyer dans les 20 graines en **gagnant** 90 d, et conseiller
pour un bénéfice de 180 d. Un titre gratuit et sans risque : les droits sont désormais pris sur la dette. Un titre
coûte alors 125 d net à qui parie sur le bon camp (moins que les 200 d de la requête, le prix du risque), et le
défenseur, qui ne gagne qu'une guerre sur trois, renie près d'un prêt sur deux. Le monde ne bouge pas : un peu plus de
conquêtes quand on finance l'assaillant (1,5 → 1,6), des trésors de maisons dans le bruit, faim et grogne inchangées.
