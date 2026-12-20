# Le comptoir de prêt

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-033-banque.md`
> **Code** : `src/engine/banque.ts`, `src/engine/finance.ts` (`npcBorrowing`) · **Tests** : `tests/banque.test.ts`

## 1. Overview

Le joueur qui a 200 d peut ouvrir un comptoir de prêt sur la place de sa localité, contre une licence de 30 d versée à
l'intendance. Il y affiche un taux par semaine et une réserve qu'il garde toujours en bourse. Les patrons de la
localité et des localités à une route qui doivent renflouer leur atelier y empruntent dans deux cas : quand son taux
vaut au plus celui que leur ferait un autre prêteur, ou quand personne d'autre ne veut leur prêter. Les prêts suivent
les règles de toujours : échéances chaque semaine, et en cas de défaut, saisie de l'argent, des biens, puis de
l'atelier, au profit du joueur. Sans comptoir, rien ne change.

## 2. Player Fantasy

« Je suis le banquier du pays. » L'argent travaille pour le joueur pendant qu'il fait autre chose. Le taux est une
vraie décision :
- **bas**, il prend les clients des autres prêteurs : des patrons fiables, peu de risque, un petit gain ;
- **haut**, il ne prête qu'à ceux dont personne ne veut : plus d'intérêts, mais des défauts, et parfois un atelier
  saisi.

La réserve protège la bourse du joueur. Chaque prêt, chaque défaut et chaque saisie est raconté dans la chronique.

## 3. Detailed Rules

1. **Ouvrir.** Sur la place de la localité où il habite, avec au moins `openMin` (200) d en bourse, le joueur ouvre le
   comptoir en 30 minutes. La licence (`licence`, 30 d) va à la caisse de l'intendance. Le taux affiché vaut alors
   `defaultRate` (5 %) et la réserve `defaultReserve` (100 d). L'ouverture est inscrite dans la chronique. On n'a
   qu'un comptoir.
2. **Régler.** Le taux se choisit parmi 2, 3, 4, 5, 6, 8 et 10 % par semaine, et la réserve parmi 0, 50, 100, 200 et
   400 d. Le réglage est immédiat.
3. **Qui peut emprunter.** Chaque jour, les patrons dont l'atelier est à sec cherchent un prêt (`npcBorrowing`, règle
   inchangée : caisse sous une journée de gages et moins de 50 d en poche). Le comptoir sert ceux qui habitent sa
   localité ou une localité à au plus `reach` (1) route. Valcendre est le carrefour de la région : depuis elle, toutes
   les localités sont à une route.
4. **Conditions du comptoir.** Les durées sont celles des autres prêteurs : 2 semaines jusqu'à 40 d, 4 jusqu'à 100 d,
   6 au-delà. Le taux est le taux affiché ; l'intérêt est simple. Le comptoir refuse :
   - le mauvais payeur que le joueur connaît (il a été témoin d'un de ses défauts ou en a entendu parler) ;
   - celui qui lui doit déjà de l'argent ;
   - celui dont la dette totale dépasserait 220 d (`MAX_DEBT`) ;
   - tout prêt qui ferait passer la bourse du joueur sous sa réserve.
5. **Le choix du patron.** Le patron cherche d'abord un prêteur parmi les autres habitants, comme avant. Il prend le
   comptoir si celui-ci accepte et que son taux n'est pas plus haut que celui de ce prêteur, ou s'il n'a trouvé
   personne. À taux égal, il prend le comptoir.
6. **Le prêt.** L'argent passe de la bourse du joueur à celle du patron, qui le verse aussitôt à la caisse de son
   atelier. La chronique note « X t'emprunte N d ». Le comptoir compte les prêts et les deniers prêtés.
7. **Les échéances et le défaut** suivent `processLoans` et `defaultLoan`, sans changement :
   - le débiteur paie chaque semaine, d'abord de sa poche, puis de la caisse de ses ateliers ;
   - deux échéances manquées, ou une dette impayée une semaine après son terme, font défaut ;
   - le joueur saisit alors l'argent, puis les biens, puis la marchandise des ateliers du débiteur ;
   - s'il reste au moins 30 d dus, il saisit l'atelier lui-même.
8. **Fermer.** Fermer le comptoir arrête les nouveaux prêts ; les prêts en cours courent jusqu'à leur terme.

## 4. Formulas

- **Durée** *w* (semaines) = 2 si *a* ≤ 40, 4 si *a* ≤ 100, sinon 6, où *a* est le montant prêté.
- **Dû total** = round(*a* × (1 + *r* × *w*)), où *r* est le taux par semaine. **Échéance** = ⌈dû total / *w*⌉.
  - Exemple : 100 d à 4 % sur 4 semaines donnent 116 d dus, soit 29 d par semaine.
- **Plafond** : dette totale du patron + dû total ≤ 220. À 4 % sur 6 semaines, on prête au plus 177 d
  (177 × 1,24 = 219,5).
- **Réserve** : on ne prête que si bourse − *a* ≥ réserve.
- **Choix** : le patron prend le comptoir si *r* ≤ *r'*, où *r'* est le taux du premier autre prêteur qui accepte ;
  s'il n'y en a pas, il le prend toujours. Les autres prêteurs prêtent à 5 % (+4 s'il est avare, +2 s'il est
  ambitieux, −3 s'il est généreux), et ce taux est multiplié par 0,6 ou 0,25 si le prêteur estime bien l'emprunteur.
- **Montant demandé** par le patron = borne(40 ; gages d'une semaine − caisse ; 200), règle inchangée.

## 5. Edge Cases

- **Le joueur meurt** : les prêts dont il est le créancier s'éteignent, selon la règle de toujours (« créance éteinte
  avec le créancier »). Le comptoir passe à l'héritier, qui prête sur sa propre bourse, avec le même taux et la même
  réserve.
- **Le joueur est en prison ou en voyage** : le comptoir prête quand même, et les échéances tombent.
- **La bourse descend sous la réserve** (le joueur a dépensé) : le comptoir ne prête plus jusqu'à ce qu'elle remonte.
- **Le comptoir est fermé avec des prêts en cours** : les prêts courent jusqu'à leur terme, et le défaut saisit
  toujours au profit du joueur.
- **Le débiteur a déjà fait défaut devant le joueur** : refusé, comme chez tout prêteur averti.
- **L'atelier saisi** devient un atelier du joueur : ses ouvriers restent, l'ancien patron y travaille s'il y a de la
  place (`transferBusiness`).
- **Un taux de 10 %** : le patron ne vient au comptoir que si personne d'autre ne lui prête (aucun prêteur ordinaire
  ne demande 10 %, sauf l'avare ambitieux qui n'estime pas l'emprunteur : 11 %).

## 6. Dependencies

- **Finance** (`finance.ts`) : `loanTerms`, `createLoan`, `processLoans`, `defaultLoan`, `transferBusiness`,
  `knownBadDebtor`, `MAX_DEBT`. `npcBorrowing` consulte le comptoir (`bankOffer`) et le prend s'il convient.
- **Économie** (`economy.ts`) : `transferMoney` conserve l'argent. La licence va à l'intendance.
- **Routes** (`util.ts`, `roadPath`) : la portée du comptoir.
- **Chronique** : ouverture, prêts, défauts et saisies.
- **Interface** : `ActionPanel`, bloc « 🏦 » sur la place de la localité du joueur.

## 7. Tuning Knobs

| Réglage | Valeur | Plage sûre | Effet |
|---|---|---|---|
| `openMin` | 200 d | 100–500 | Seuil d'entrée dans le métier. |
| `licence` | 30 d | 0–100 | Coût d'ouverture, versé à l'intendance. |
| `rates` | 2 à 10 % | — | Les choix du joueur ; au-delà de 10 %, on ne prête qu'aux désespérés. |
| `defaultRate` | 5 % | — | Le taux ordinaire des prêteurs. |
| `reserves` / `defaultReserve` | 0 à 400 / 100 d | — | Ce que le joueur protège. |
| `reach` | 1 route | 0–2 | Portée du comptoir (0 : sa seule localité). |

## 8. Acceptance Criteria

Critères (tests `tests/banque.test.ts`, 10 tests, vus en échec par 22 mutations sur 22 utiles) :

- Ouvrir coûte 30 d de licence versés à l'intendance, sur la place de sa localité, avec au moins 200 d ; l'argent du monde ne change pas.
- Le taux et la réserve ne prennent que les valeurs de la liste ; fermer le comptoir ne touche pas aux prêts en cours.
- Le comptoir ne sert que les localités à une route au plus ; il refuse le mauvais payeur connu, celui qui doit déjà au joueur, la dette trop lourde (220 d) et tout prêt qui ferait passer la bourse sous la réserve.
- Un patron qui doit renflouer son atelier emprunte au comptoir si son taux vaut au plus celui du meilleur prêteur qui veut de lui, ou si personne ne veut de lui ; à 10 % un prêteur ami à 1,25 % passe devant.
- Sans comptoir, le joueur ne prête à personne (le monde est celui d'avant : `simulate.ts 1792 42` identique, 329 555 échanges).
- Un défaut se règle comme tout défaut : argent, biens, marchandises, puis l'atelier, au profit du joueur.

### Mesure (20 graines × 224 jours, joueur frugal sur la place chaque jour, capital 3 000 d, réserve 100 d)

| | Sans comptoir | 3 % | 5 % | 10 % |
|---|---|---|---|---|
| prêts du comptoir | 0 | 30,1 | 28,6 | 19,5 |
| argent prêté | 0 | 3 000 | 2 794 | 1 778 |
| défauts envers le joueur | 0 | 5,8 | 6,2 | 5,3 |
| ateliers saisis par le joueur | 0 | 0,7 | 0,8 | 1,2 |
| pièces gagnées (bourse + encours) | 0 | −406 | −258 | −202 |
| défauts dans le monde | 16,9 | 17,9 | 21,6 | 18,4 |
| emprunts dans le monde | 33,0 | 33,7 | 37,3 | 36,3 |
| faim moyenne | 23,6 | 23,4 | 23,5 | 23,4 |
| grogne moyenne | 34,3 | 33,8 | 34,8 | 34,3 |
| ateliers en difficulté | 13,3 | 13,0 | 12,8 | 12,8 |
| incohérences | 0 | 0 | 0 | 0 |

Les pièces baissent parce qu'un prêteur de dernier recours prête à des ateliers qui vont mal : environ un prêt sur cinq finit en défaut. Mais la saisie couvre presque tout (7 d en moyenne restent perdus) et arrive **en nature**. Sur 8 graines, en comptant la fortune entière :

| | 5 % | 10 % |
|---|---|---|
| marchandises saisies (prix de référence) | 596 | 550 |
| ateliers repris (valeur de reprise) | 427 | 526 |
| ce qu'un acheteur en offre aujourd'hui | 78 | 134 |
| gain prudent (pièces + 70 % des marchandises + offre d'achat) | **+261** | **+319** |
| graines en perte (gain prudent) | 1 / 8 (−71) | 2 / 8 (−23 au pire) |

Le comptoir rapporte donc environ 9 à 11 % du capital en 32 semaines, surtout en marchandises qu'il faut revendre ; le jeu le dit au joueur avant l'ouverture. Le monde ne bouge pas (faim, grogne, ateliers en difficulté dans le bruit) ; les défauts montent un peu à 5 % parce qu'il y a plus d'emprunts (des patrons qu'aucun prêteur ne servait).

Une première mesure, joueur au train de vie « à la mesure de sa bourse », avait le joueur dépensant son capital : 4 à 6 prêts, +12 à +18 d. Le comptoir n'a de sens qu'avec un capital qu'on ne dépense pas.

Les **lettres de change** (l'idée 6 de départ) ne sont pas faites : elles demandent des marchands qui voyagent avec de l'argent, ce que le monde ne simule pas encore.
