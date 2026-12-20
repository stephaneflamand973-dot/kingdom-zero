# L'ombre : filer, faire chanter, vendre ses secrets

> **Version** : 1.0 (20/12/2026) · **Story** : `production/epics/kingdom-zero/story-036-ombre.md`
> **Code** : `src/engine/ombre.ts`, `src/engine/playerPower.ts` (`denounce`), `src/engine/social.ts` (`applyBeliefEffect`) · **Tests** : `tests/ombre.test.ts`

## 1. Overview

Le monde a déjà ses crimes cachés : des habitants entrent en secret dans une bande, d'autres volent sans être vus,
rackettent un voisin, tendent une embuscade sur la route, et un héritier peut payer des assassins. Jusqu'ici le joueur
n'apprenait ces choses que par hasard, en bavardant, et ne pouvait qu'aller les dénoncer gratuitement au seigneur.
L'ombre lui donne trois gestes. **Filer** quelqu'un pendant trois heures pour découvrir ses secrets. **Faire chanter**
celui dont il connaît un secret : il paie pour qu'on se taise. **Vendre ses secrets** au seigneur : la maison paie
chaque crime qu'on lui apprend, au lieu de la simple reconnaissance d'une dénonciation. C'est l'idée 8 des dix.

Le recel et la contrebande, prévus dans l'idée, ne sont pas faits : le monde ne marque pas les objets volés (tout se
vend au même prix, d'où qu'il vienne) et ne taxe pas les marchandises qui passent (l'impôt porte sur la caisse des
ateliers et sur les foyers). Il n'y aurait rien à cacher ; il faudrait d'abord un octroi ou des biens marqués.

## 2. Player Fantasy

« Je sais des choses. » Le joueur discret, qui n'a ni épée ni fortune, vit de ce qu'il voit : il suit le meunier à la
nuit tombée et le voit rejoindre la bande, puis choisit quoi en faire :
- se taire contre de l'argent, en se faisant un ennemi ;
- vendre le nom au seigneur, qui le fait rechercher ;
- se taire tout court.

Le chantage rapporte plus que la vente, mais il coûte des amitiés, et certains refusent de payer.

## 3. Detailed Rules

1. **Un secret.** Un crime que le joueur connaît (dans ses `knownEvents`) : embuscade, racket, vol pris sur le fait,
   complot, entrée dans une bande, ou un larcin découvert en filant. Son auteur est vivant, n'est pas le joueur, n'est
   pas déjà recherché, et le secret n'a pas encore servi (vendu ou payé).
2. **Filer.** Dans le dialogue d'un habitant adulte (le seigneur compris), éveillé, au même endroit : « Filer
   (3 h) ». Une fois par personne et par semaine (`tailCooldownDays`, 7). La réussite dépend de la discrétion et de la
   perception du joueur contre la perception de la cible. Réussi, le joueur finit là où la cible est allée (sauf
   au milieu d'une route) et apprend :
   - tous les crimes de la cible que quelqu'un connaît déjà ;
   - son appartenance à une bande, s'il ne la connaissait pas (un fait « X fait partie en secret de la bande Y »,
     connu du seul joueur) ;
   - ses larcins sans témoin encore en mémoire (un fait « larcin », connu du seul joueur).
   Si la cible n'a rien à cacher, le dialogue le dit. Raté, la cible le remarque : −8 d'affinité, −10 de confiance.
   Dans les deux cas, le joueur gagne un peu de discrétion.
3. **Faire chanter.** Dans le dialogue de l'auteur d'un secret, présent et éveillé : « Faire chanter ». Il faut que
   le secret soit peu connu (moins de `maxKnowers`, 6, personnes le savent) ; un vol pris sur le fait est déjà public
   et ne compte pas. Le prix est celui du secret le plus grave (`blackmailValue`), plafonné à ce que la cible a sur
   elle. Une cible courageuse ou rancunière refuse une fois sur deux (« Dénonce-moi si tu l'oses ») : elle ne paie rien,
   −15 d'affinité, et le secret reste utilisable. Sinon elle paie : −25 d'affinité, −30 de confiance, le secret est
   tenu (on ne peut plus le vendre ni le dénoncer). Un fait « chantage » est connu des deux seuls ; s'il se répand, ceux
   qui l'apprennent estiment moins le joueur. 30 minutes. Une cible qui n'a pas `minPurse` (5 d) n'a rien à donner.
4. **Vendre ses secrets.** Dans les requêtes d'un seigneur : « Vendre tes secrets ». Pour chaque secret dont l'auteur
   n'est pas ce seigneur, la maison paie la moitié de sa valeur (`saleShare`), sur ce que son trésor a au-delà de
   `keep` (40 d), et fait rechercher l'auteur comme pour une dénonciation. Le seigneur gagne +2 de confiance (moins
   que la dénonciation gratuite, +3 d'affinité et +6 de confiance). 20 minutes.
5. **Dénoncer** reste gratuit. Un secret tenu par chantage n'est plus dénoncé : le joueur a donné sa parole.
6. **Ce que le joueur voit.** Le dialogue d'un habitant montre « Filer » (avec la chance de réussite) et, s'il y a de
   quoi, « Faire chanter » (avec le prix). L'onglet Pouvoir liste les secrets connus et ce qu'ils valent.

## 4. Formulas

- `tailChance = clamp(0.5 + discrétion / 150 + perception × 0.03 − perceptionCible × 0.03, 0.1, 0.9)`.
  Exemple : discrétion 10, perception 5, cible 5 → 0.5 + 0.067 = 57 %.
- `blackmailValue` : complot 120, embuscade 60, racket 40, bande 30, larcin 20 (vol pris sur le fait : 20 à la vente,
  rien au chantage).
- `prixChantage = min(valeur du secret le plus grave, argent de la cible)`.
- `prixVente = min(Σ arrondi(valeur × saleShare), trésor − keep)` avec `saleShare = 0.5`.

## 5. Edge Cases

- **La cible est le seigneur.** On peut le filer et le faire chanter (un complot d'héritier ne le vise pas, il en est
  la victime) ; on ne lui vend pas ses propres secrets.
- **Le trésor est vide.** La vente paie ce qu'elle peut ; les avis de recherche sont quand même affichés.
- **La cible meurt ou est arrêtée.** Ses secrets ne comptent plus.
- **Le joueur est recherché.** Il ne peut pas vendre au seigneur (comme les autres requêtes, il risque l'arrestation) ;
  il peut filer et faire chanter.
- **Un larcin oublié.** Les événements trop anciens sortent de la mémoire du monde : un larcin oublié ne se découvre
  plus.

## 6. Dependencies

- Crimes : `crime.ts` (vols sans témoin, `data.culprit`), `gangs.ts` (bandes, entrées), `nobility.ts` (complots).
- Justice : `addWanted` (avis de recherche), `petition('denounce')` dans `playerPower.ts`.
- Rumeurs : `learnEvent`, `applyBeliefEffect` dans `social.ts`.
- Compétences : discrétion (`gainXp`).

## 7. Tuning Knobs

`OMBRE = { tailMinutes: 180, tailCooldownDays: 7, tailBase: 0.5, maxKnowers: 6, minPurse: 5, keep: 40,
saleShare: 0.5, refuseChance: 0.5, values: { plot: 120, ambush: 60, racket: 40, recruit: 30, larcin: 20,
theft_caught: 20 } }`. Monter les valeurs rend le chantage plus rentable que le travail ; la mesure (section 8) dit
où il se situe.

## 8. Acceptance Criteria

- [x] Filer un habitant adulte, éveillé, au même endroit, prend 3 h ; réussi, le dossier reçoit ses crimes connus, sa
  bande et ses larcins sans témoin, et le joueur finit où la cible est allée (dans la localité) ; raté, la cible le
  remarque ; pas deux fois la même personne dans la semaine (tests).
- [x] Faire chanter : la cible paie le secret le plus grave, plafonné à sa bourse ; refus d'une cible colérique ou
  rancunière une fois sur deux ; rien pour un secret trop connu, un vol déjà puni, une bourse vide ; un secret payé ne
  se vend ni ne se dénonce plus (tests).
- [x] Vendre ses secrets : la moitié de la valeur du crime le plus grave de chaque coupable, sur le trésor au-delà de
  40 d, avec avis de recherche ; pas les secrets du seigneur lui-même ; un coupable relâché ne se revend pas (tests).
- [x] La dénonciation gratuite reprend aussi les secrets du dossier ; un homme déjà recherché n'est plus un secret.
- [x] L'argent total ne change jamais ; `simulate.ts 1792 42` identique.
- [x] Tests : 10 ; toutes les mutations du module et de ses points d'entrée attrapées (36 sur 36).
- [x] Mesuré avant livraison (ci-dessous).

### Mesure (20 graines × 224 jours, 2000 d de départ, vie frugale)

Chaque jour à 10 h, le joueur file un habitant adulte de sa localité, éveillé, pris dans l'ordre (200 filatures en 224
jours, 3 h chacune). « Chantage » : il fait chanter tous ceux qu'il peut. « Vente » : il vend ses secrets au seigneur
chaque semaine. « Les deux » : chantage d'abord, vente du reste.

| Mode | Filatures réussies | Secrets trouvés | Chantages payés (refus) | Ventes, avis | Gain net |
|---|---|---|---|---|---|
| Chantage | 153 | 38 | 6,8 (4,4) | — | **+183 d** (0 graine en perte) |
| Vente | 154 | 42 | — | 3,8 ventes, 3,8 avis | **+77 d** (0 graine en perte) |
| Les deux | 154 | 46 | 2,2 (1,2) | 3,1 ventes, 3,4 avis | **+125 d** (0 graine en perte) |

Les secrets trouvés : rackets (15 à 18 par partie), larcins (8 à 15), vols pris sur le fait (6 à 8), embuscades (5),
bandes (2), complots (rares). C'est un revenu d'appoint : 200 filatures de 3 h pour 183 d au mieux. La discrétion du
joueur monte en route, et avec elle ses chances.

Le monde : faim 25,9 à 26,0 (sans rien : 25,8), grogne 29,2 à 30,8 (31,0), morts 0,9 à 1,2 (0,9), aucune incohérence.
La vente ajoute 1 à 2 séjours en prison par partie (10,8 et 11,4 contre 9,7 pour le témoin). Le nombre de vols bouge de
−372 à +263 selon la graine (médiane +27 à +41, sur 137). Deux témoins tranchent : un joueur qui passe les mêmes 3 h
ailleurs sans filer ne change rien (médiane 0), et un seul tirage au hasard par jour, sans rien faire d'autre, déplace
les vols autant que l'ombre (médiane +32, de −222 à +236). Ce mouvement est donc le hasard du monde qui diverge, pas
un effet de l'ombre.
