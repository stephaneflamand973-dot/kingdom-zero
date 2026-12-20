# La compagnie franche

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-035-compagnie-franche.md`
> **Code** : `src/engine/compagnie.ts`, `src/engine/warband.ts` (`musteredFor`, `afterBattle`) · **Tests** : `tests/compagnie.test.ts`

## 1. Overview

Le joueur qui mène au moins deux hommes d'armes peut louer sa compagnie au seigneur d'une maison en guerre, pour
toute la guerre. Lui et ses hommes combattent alors à chaque bataille sans avoir à promettre leur épée chaque semaine.
Après chaque bataille, la maison paie une solde de bataille : 40 d pour le capitaine et 30 d par homme encore debout,
la moitié en plus si la bataille est gagnée. Une bataille gagnée rapporte aussi des prisonniers, que la maison vaincue
rachète 20 d chacun. La maison paie sur ce que son trésor a au-delà de 40 d ; si elle ne peut plus rien payer, la
compagnie reprend sa liberté. Le contrat finit avec la guerre. C'est l'idée 7 des dix, « compagnie franche » ; la
conquête d'une terre existait déjà (fonder sa maison, déclarer la guerre).

## 2. Player Fantasy

« Je suis capitaine d'une compagnie qu'on s'arrache quand le canon tonne. » Le joueur fait métier de la guerre des
autres :
- il engage des hommes quand une guerre éclate et les congédie à la paix ;
- il choisit le camp qui paie et qui gagne : une victoire paie la moitié en plus et rapporte des rançons ;
- une maison à sec ne le paie plus, et ses hommes peuvent tomber.

La promesse d'épée pour une seule bataille (60 d si elle est gagnée, 20 sinon, sans compter les hommes) reste pour le
combattant seul.

## 3. Detailed Rules

1. **Louer.** Pendant une guerre, dans le dialogue du seigneur de l'une des deux maisons, présent et éveillé, le
   joueur loue sa compagnie en 30 minutes. Il faut mener au moins `minMen` (2) hommes d'armes en état de combattre
   (pas en prison, santé au-dessus de 25). Une seule compagnie et un seul contrat à la fois.
2. **Qui ne peut pas.** Une maison dont le trésor n'a pas, au-delà de `keep`, de quoi payer la part du capitaine
   (`captainPay`) ; le seigneur de la maison (ses hommes la servent déjà) ; un membre de la maison d'en face ; un
   joueur recherché ; une compagnie déjà louée.
3. **Combattre.** Tant que la guerre dure, le joueur et ses hommes sont comptés dans le camp de la maison à chaque
   bataille, comme s'il avait promis son épée chaque lundi. Une promesse d'épée en cours pour cette maison est
   remplacée par le contrat. Une compagnie louée ne se bat que pour la maison qui la paie : promettre son épée à une
   autre maison est refusé tant que le contrat dure, et une promesse ancienne n'y compte plus.
4. **Solde de bataille.** Après chaque bataille, si le joueur est vivant et libre : la maison doit
   `battlePay(hommes debout, victoire)`. Elle paie `min(dû, trésor − keep)`. Le seigneur gagne +6 d'affinité et +6 de
   confiance pour le joueur.
5. **Rançons.** Après une victoire, chaque homme debout ramène un prisonnier, `maxPrisoners` (4) au plus. La maison
   vaincue paie `ransom` (30 d) par prisonnier, sur ce que son trésor a au-delà de `keep`.
6. **Rupture.** Si la maison ne paie rien après une bataille, le contrat prend fin : la compagnie reprend sa liberté.
7. **Fin.** Le contrat s'arrête avec la guerre (prise de la localité ou paix). Les hommes restent au service du
   joueur, à sa solde de chaque jour (6 d par homme) : c'est au joueur de les congédier.
8. **Ce que le joueur voit.** Dans le dialogue du seigneur, « Louer ta compagnie pour la guerre » annonce la solde de
   bataille (avec et sans victoire) ; grisé, il dit pourquoi. L'onglet Pouvoir dit, pendant une guerre, comment louer
   sa compagnie ; une fois louée : la maison servie, les batailles, la solde et les rançons reçues, la prochaine solde.

## 4. Formulas

| Grandeur | Formule | Exemples |
|---|---|---|
| Solde de bataille | `battlePay(n, perdue) = captainPay + manPay × n` | 2 hommes : 100 d ; 4 : 160 d |
| Solde d'une victoire | `round(battlePay × (1 + winBonus))` | 2 hommes : 150 d ; 4 : 240 d |
| Payé | `min(dû, max(0, trésor − keep))` | trésor 120, dû 150 → 80 |
| Prisonniers | `min(maxPrisoners, n)` | 2 hommes : 2 ; 4 : 4 |
| Rançons | `min(prisonniers × ransom, max(0, trésor vaincu − keep))` | 2 prisonniers : 60 d |
| Entretien des hommes | `RETINUE_PAY × n` par jour (règle existante) | 2 hommes : 84 d par semaine |

Une semaine de guerre gagnée avec 2 hommes : 150 + 60 = 210 d reçus contre 84 d de solde versée. Une semaine perdue :
100 d contre 84 d. Mais une guerre ne dure souvent que deux ou trois batailles, et la première tombe la semaine où elle
est déclarée, avant qu'on ait pu signer : un contrat paie en moyenne un peu moins de deux batailles (section 8).

## 5. Edge Cases

- **Le joueur est en prison ou mort le jour de la bataille** : il ne combat pas et n'est pas payé ; le contrat court
  encore s'il est en prison.
- **Des hommes tombent** : seuls les hommes debout après la bataille comptent dans la solde ; une compagnie réduite à
  un homme reste sous contrat jusqu'à la fin de la guerre, mais on ne peut pas en signer un nouveau.
- **La maison vaincue est à sec** : pas de rançon.
- **La maison qui loue est à sec** : elle refuse le contrat tant que son trésor ne peut pas payer le capitaine ; si
  elle ne paie plus rien après une bataille, le contrat est rompu.
- **Le joueur fonde sa maison pendant le contrat** : ses hommes deviennent ses soldats ; la compagnie n'a plus
  d'hommes, la solde se limite au capitaine.
- **Le seigneur meurt** : son héritier honore le contrat (c'est la maison qui paie).
- **Promesse et contrat** : on ne peut pas promettre son épée à une maison qu'on sert déjà sous contrat (le bouton
  disparaît) ; une promesse faite à l'autre camp ne compte pas, la compagnie se bat pour sa maison.
- **Sauvegardes anciennes** : `condotta` est optionnel ; une ancienne partie n'a aucun contrat.

## 6. Dependencies

- **Hommes d'armes** (`warband.ts`) : `retinue`, la solde de chaque jour (`RETINUE_PAY`), les mercenaires de passage à
  l'auberge. `musteredFor` compte la compagnie louée ; `afterBattle` règle le contrat au lieu de la promesse.
- **Guerres** (`nobility.ts`, `warWeek`) : une bataille par semaine ; le trésor de chaque maison paie la solde et les
  rançons, ce qui raccourcit la guerre d'un assaillant qui tombe à sec (trésor < 20 : paix).
- **Le prêt de guerre** (story 034) : l'autre façon de faire son affaire d'une guerre ; les deux se cumulent.

## 7. Tuning Knobs

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `minMen` | 2 | 1–4 | à partir de quand on parle d'une compagnie |
| `captainPay` | 40 | 20–60 | gain du joueur seul ; plus haut que la promesse (20/60) pour le distinguer |
| `manPay` | 30 | 15–45 | à 50, la moitié des maisons en guerre n'a plus de quoi payer (mesuré, section 8) |
| `winBonus` | 0,5 | 0–1 | prime à choisir le bon camp |
| `keep` | 40 | 20–100 | ce que la maison garde ; plus bas, elle s'épuise plus vite |
| `ransom`, `maxPrisoners` | 30, 4 | 10–40, 1–5 | ce que coûte une défaite à la maison vaincue ; ce qui paie une grosse compagnie |
| `esteem` | 6 | 0–12 | estime du seigneur par bataille (comme la promesse) |

## 8. Acceptance Criteria

- [x] Pendant une guerre, le joueur qui mène au moins 2 hommes d'armes valides loue sa compagnie au seigneur de l'une
  des deux maisons, pour toute la guerre ; refus pour sa propre maison, la maison d'en face, un recherché, un seigneur
  absent, une compagnie déjà louée, un trésor vide (tests).
- [x] La compagnie combat à chaque bataille sans promesse ; elle ne peut pas se battre aussi pour l'autre camp (tests).
- [x] Après chaque bataille : solde du capitaine et de chaque homme debout, la moitié en plus en cas de victoire, sur
  ce que le trésor a au-delà de 40 d ; rançons d'un prisonnier par homme (4 au plus) payées par la maison vaincue ;
  contrat rompu si la maison ne paie rien (tests).
- [x] Une vraie guerre jouée de bout en bout : argent conservé, intégrité du monde intacte (test).
- [x] `simulate.ts 1792 42` identique (le monde sans contrat ne change pas).
- [x] Tests : 7, dont toutes les mutations du module et des points d'entrée (28 sur 28) attrapées.
- [x] Mesuré avant livraison (ci-dessous).

### Mesure (20 graines × 448 jours, 3000 d de départ, vie frugale)

Le joueur engage N hommes au début de chaque guerre (15 d de prime chacun) et les congédie à la paix ; il paie leur
solde de 6 d par jour. « Promesse » : il promet son épée au camp le plus fort chaque semaine (règle existante, 60 d
gagnée, 20 d perdue). « Fort » et « défenseur » : il loue sa compagnie au camp le plus fort ou au défenseur.

| Mode | Contrats | Batailles payées | Solde | Rançons | Gain net (vs sans rien) | Graines en perte |
|---|---|---|---|---|---|---|
| Promesse, 2 hommes | — | — | — | — | −128 d | 20/20 |
| Fort, 2 hommes | 1,7 | 1,8 | 212 d | 55 d | **+42 d** | 7/20 |
| Fort, 4 hommes | 1,8 | 1,9 | 303 d | 98 d | −26 d | 11/20 |
| Défenseur, 2 hommes | 0,9 | 1,6 | 202 d | 72 d | −22 d | 11/20 |

Le monde : faim 23,0 à 23,6 (sans rien : 23,7), grogne 36,3 à 36,7 (36,2), soldats 9,4 à 10,2 (9,7), aucune incohérence.
Conquêtes 1,8 (fort) et 1,1 (défenseur) contre 1,5 : la compagnie pèse vraiment sur l'issue. Trésors des maisons en fin
de partie : −7 % (fort, 2 hommes), −13 % (défenseur), −26 % (fort, 4 hommes) ; c'est l'argent qui va au joueur.

Lecture : pour un joueur qui a déjà ses hommes, un contrat rapporte 270 à 400 d de solde et de rançons sur deux
guerres ; engager des hommes pour une seule guerre ne paie qu'avec une petite compagnie du côté du plus fort. C'est ce
que dit l'onglet Pouvoir.

Deux réglages essayés et écartés :
- **Première version** (prisonniers `⌈(n + 1) / 2⌉`, 20 d, pas de refus) : fort 2 hommes +44 d, mais fort 4 hommes
  −47 d, et défenseur −217 d. La maison défendue tombait à sec, rompait le contrat et le joueur le resignait aussitôt :
  0,8 rupture et 4,6 contrats par partie.
- **Solde à 50 d par homme et refus si le trésor ne couvre pas une bataille entière** : la moitié des contrats étaient
  refusés (maisons en guerre trop pauvres), fort 2 hommes −12 d, fort 4 hommes −163 d.
