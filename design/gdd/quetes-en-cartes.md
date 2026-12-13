# Affaires en cartes — fiche v1.1

> Statut : **validée** par Stéphane le 13/12/2026 (« Valider »), avec les trois choix proposés :
> les requêtes de la phase 7 seront remplacées par des affaires (plus tard, story 017) ; la fréquence est mesurée
> avant d'écrire ; part de 20 % et rachat à moitié prix, à mesurer par simulation. Stories 013 à 015.
> Demande : « D'accord pour les quêtes en cartes de décision, fais la fiche » (13/12/2026).
> **v1.1 (13/12/2026)** : ajout des *petites affaires* (§ v1.1, story 016) après « le jeu est toujours trop
> monotone ». Décidé sans attendre, sur l'autorisation de Stéphane de décider seul ; **à relire par lui**.
> Base existante : requêtes de la phase 7 (`src/engine/quests.ts`, 5 types en une étape), initiatives des PNJ
> de la phase 6 (`src/engine/approaches.ts`, résolues sans choix du joueur), chapitres de l'histoire
> (`src/engine/story.ts`, `src/ui/StoryModal.tsx`, déjà une carte à choix).

## En une phrase

Le monde simulé fait naître des **affaires** : des petites histoires en 2 à 4 étapes autour d'une personne
nommée (une dette, un fils parti avec une bande, une pénurie disputée, une brouille). Chaque étape arrive sous la
forme d'une **carte** à 2 ou 3 choix, qui se joue du pouce. Le joueur arbitre entre l'argent, l'amitié, la loi,
sa réputation dans la ville et sa propre peau.

## Hypothèses

- Genre et plateforme : simulation de vie médiévale, d'abord sur téléphone (390 × 844), puis sur ordinateur.
- Public : le joueur décrit par Stéphane (« un joueur sur mobile qui aime faire évoluer son joueur dans un monde
  médiéval », BitLife pour l'interface, Kingdom Come pour l'histoire). Sessions courtes de 5 à 15 minutes, souvent
  avec « Vivre une semaine ».
- Le moteur reste l'autorité : une carte ne raconte que ce que l'état du monde contient (personnes, dettes, bandes,
  prix), et chaque choix appelle une vraie action du moteur, aux effets réels et comptés.
- Pas de modèle de langage dans cette version. Les textes sont écrits à la main avec des trous remplis par l'état
  (noms, sommes, lieux). Les dialogues par IA, que Stéphane permet, pourront habiller les cartes plus tard sans
  changer les règles.
- *À confirmer* : les requêtes de la phase 7 deviennent la première étape des affaires correspondantes, au lieu
  d'exister à côté.

## Fantasme du joueur

« Je ne suis pas un héros de légende. Je suis quelqu'un qu'on vient trouver, et mes choix changent la vie de gens
dont je connais le nom. Des semaines plus tard, ils s'en souviennent. »

## Verbes

| Verbe | Ce qu'il fait | Sert le fantasme parce que… |
|---|---|---|
| **Écouter** | Ouvrir la carte : qui, quoi, ce qui est en jeu | On découvre des gens, pas des tâches |
| **Trancher** | Choisir une des 2 ou 3 options de la carte | C'est le cœur : chaque choix coûte quelque chose |
| **Agir** | Faire ce que le choix demande (aller, payer, livrer, se battre), avec les actions qui existent déjà | Le choix se paie en temps et en risque, dans le monde |
| **Laisser filer** | Ne rien faire : l'affaire se règle sans toi | Le monde vit sans toi, et ton absence aussi a des suites |

## Core loop

`une carte arrive → je tranche → j'agis dans le monde → l'étape se dénoue (argent, relations, réputation) → la carte suivante ou la fin de l'affaire`
(durée : 1 à 3 minutes de jeu réel par étape, une affaire s'étale sur 2 à 10 jours de jeu).

Boucles englobantes :
- **Session** : une semaine vécue s'arrête sur 1 ou 2 cartes, pas plus.
- **Méta** : les dénouements laissent des traces : un ami fidèle, un ennemi rancunier, un nom dans la ville, une
  dette. Ces traces font naître les affaires suivantes. La chronique de la lignée garde les plus marquantes.

## Règles

1. **Naissance.** Une affaire naît d'un fait du moteur qui la justifie (tableau ci-dessous), jamais d'un tirage
   abstrait. Elle a un **donneur** (le PNJ qui vient te trouver) et souvent une **cible** (la personne en cause).
2. **Qui vient te trouver.** Le donneur doit te connaître un peu ou avoir entendu ton nom : relation non hostile, ou
   réputation dans sa localité au-dessus d'un seuil. Un inconnu de Valcendre ne reçoit pas les affaires de
   Saint-Aubin.
3. **La carte.** Elle tient sur un écran de téléphone sans défiler : titre court, 2 à 4 phrases, 2 ou 3 boutons.
   Chaque bouton annonce son prix visible : coût en deniers, temps, risque (« route dangereuse », « hors-la-loi »),
   ou relation en jeu. Ce qui reste caché est dit comme incertain (« il se peut que… »).
4. **Étapes.** Une affaire a 2 à 4 étapes. Une étape se déclenche quand une condition du monde est remplie (tu
   arrives au lieu, le délai passe, la cible fait quelque chose). Chaque étape est une nouvelle carte.
5. **Délais.** Chaque étape a un délai en jours. Le dépasser vaut « laisser filer », avec ses suites.
6. **Payeur réel.** Les récompenses sortent de la bourse ou de la caisse du donneur, comme les requêtes de la phase 7.
   Sinon, elles deviennent une dette reconnue (`recordIOU`). Aucun denier n'est créé.
7. **Limites.** Au plus **3 affaires en cours** et **1 nouvelle carte d'affaire par jour**. Une affaire refusée ne
   revient pas du même donneur avant 14 jours.
8. **Pilote automatique.** « Vivre une semaine » s'arrête sur une carte qui demande une décision, comme pour un
   chapitre (story 009), mais **au plus une fois par jour**. Les cartes de simple nouvelle (« ce qu'il est
   advenu ») attendent dans le Journal sans arrêter le pilote. Le pilote ne tranche jamais à la place du joueur :
   si le joueur a lancé une saison, une carte laissée sans réponse expire comme « laisser filer ».
9. **Souvenir.** Chaque dénouement modifie les relations (donneur, cible, témoins), et souvent la réputation dans
   la localité. Les dénouements marquants entrent dans la chronique.
10. **Héritier.** À la succession, les affaires en cours passent à l'héritier si le donneur le connaît, sinon elles
    sont annulées sans reproche.

### Premières affaires (contenu de la v1)

Toutes naissent de faits que le moteur produit déjà.

| Affaire | Naît de | Étapes (choix principaux) | Systèmes touchés |
|---|---|---|---|
| **La dette** | un défaut de paiement entre PNJ (`default`, `finance.ts`) | 1. Le créancier te demande de récupérer son dû : *accepter (part de 20 %)* / *racheter la créance moitié prix* / *refuser*. 2. Le débiteur, face à toi : *menacer* (risque de rixe, réputation) / *accepter un paiement en marchandises* / *lui laisser un délai* (il s'en souviendra). 3. Dénouement : payé, saisie, ou ennemi. | prêts, relations, justice, réputation |
| **Le fils perdu** | un habitant recruté par une bande (`recruit`, `gangs.ts`) dont un parent vit en ville | 1. Le parent te supplie : *chercher* / *prévenir le guet (prime)* / *refuser*. 2. Le jeune, sur la route ou au repaire : *le convaincre* (relation, éloquence) / *le ramener de force* (combat) / *le dénoncer* (prime, parent brisé). 3. La bande se venge peut-être, ou le jeune reprend une place. | bandes, combat, justice, embauche, famille |
| **La pénurie disputée** | une requête de livraison (phase 7) alors qu'un concurrent manque du même bien | 1. Livrer comme promis. 2. En route, l'autre atelier propose plus : *tenir parole* / *vendre au plus offrant* (le premier donneur te le reproche en ville) / *partager*. | commerce, commandes, réputation locale |
| **La brouille** | une réconciliation (phase 7) ou une provocation (`provoke`, `approaches.ts`) | 1. Porter les paroles de paix, ou se laisser provoquer. 2. La cible : *apaiser* / *prendre parti* / *régler ça au poing*. 3. Amitié, rancune durable, ou duel. | relations, combat, réputation |

À ajouter ensuite, quand les quatre premières tiennent : l'expulsion (`eviction`), le voleur pris (`theft_caught`,
témoigner ou non), la veuve (`widowhood`), le procès d'un innocent (`arrest`).

## Décisions intéressantes

| Moment | Options | Compromis |
|---|---|---|
| Une carte arrive | accepter / refuser | le temps (3 affaires au plus, les délais) contre l'argent et les amitiés |
| La dette, face au débiteur | menacer / prendre en nature / accorder un délai | argent vite et risque (rixe, réputation de brute) contre argent incertain et un débiteur reconnaissant |
| Le fils perdu | convaincre / ramener de force / dénoncer | la relation avec le parent, le risque de combat, la prime du guet ; aucune option ne gagne sur tous les plans |
| La pénurie disputée | tenir parole / vendre au plus offrant | le gain immédiat contre la réputation dans la ville du donneur, qui ouvre ou ferme les portes (story 006) |
| Une semaine au pilote | répondre tout de suite / laisser attendre | la carte expire si on la néglige : le monde tranche à ta place |

Garde-fou de conception : si les essais montrent qu'une option est choisie dans plus de 80 % des cas, elle est trop
bonne. On la rééquilibre, ou on retire l'étape.

## Feedback

- **Arrivée** : la carte glisse depuis le bas, avec une cloche discrète (le son « bell » existe). Le pilote dit
  pourquoi il s'arrête (« Arnaud Faure vient te trouver »).
- **Choix** : le bouton choisi reste affiché, et une ligne au récit dit ce qui change tout de suite (deniers,
  temps, relation : « Arnaud te fait confiance »).
- **Progrès** : dans le Journal, un onglet **Affaires** liste les affaires en cours (étape, délai, prochaine chose
  à faire, lieu). Un repère sur la carte du monde marque le lieu de l'étape.
- **Dénouement** : une dernière carte « Ce qu'il est advenu », en 2 phrases, avec les suites (« Le fils de
  Mathilde travaille au fournil. Elle te salue chaque matin. »), et l'entrée dans la chronique si l'affaire est
  marquante.
- **Échec** : la carte de dénouement dit aussi ce qui a mal tourné, sans reproche abstrait : un fait (« Le délai
  est passé. Martin a vendu sa charrette pour payer, il ne te le pardonne pas. »).

## Échec et rattrapage

- Rater ou laisser filer n'arrête jamais la partie : l'affaire se dénoue sans toi, comme elle l'aurait fait si tu
  n'étais pas là (le débiteur paie ou fait faillite, le fils reste dans la bande).
- Le prix d'un échec est social et local : une relation qui baisse, un peu de réputation dans **une** localité.
  On peut le rattraper par d'autres affaires ou en changeant de ville.
- Un échec peut faire naître une affaire nouvelle (un ennemi qui se venge, un parent qui te demande pardon plus
  tard) : l'échec devient une histoire, pas un mur.
- Les combats suivent les règles actuelles : fuir, payer ou se rendre restent possibles, et la mort est
  rarissime (les brigands prennent la bourse).

## Interactions avec les autres systèmes

| Système | Entrée (ce qui fait naître ou avancer) | Sortie (ce que l'affaire change) | À chiffrer dans |
|---|---|---|---|
| Monnaie | défauts de paiement, trésorerie des ateliers | récompenses payées par le donneur, parts de dette, primes du guet | game-economy-balancing (mesure par simulation, règle du cycle) |
| Relations | affinité et confiance donneur/joueur | +/− sur le donneur, la cible et les témoins | réglages de `social.ts` existants |
| Réputation locale | seuil pour être sollicité | gain ou perte dans la localité de l'affaire | stories 004 à 006 |
| Bandes et justice | recrutements, arrestations | un membre de bande en moins, une prime, une rixe | `gangs.ts`, `justice.ts` |
| Combat | choix « de force », « au poing » | rencontre de combat existante | `combat.ts` |
| Pilote automatique | — | arrêt au plus une fois par jour | story 009 |
| Chronique et lignée | — | entrées marquantes ; passage à l'héritier | `quests.ts` (`chronicle`), `family.ts` |

## Exploits et parades

| Abus | Parade |
|---|---|
| Refuser en boucle pour « tirer » une meilleure affaire | une seule carte nouvelle par jour ; un refus bloque le donneur 14 jours ; les affaires naissent de faits, pas d'un tirage à la demande |
| Racheter des créances au rabais puis menacer, en boucle | les défauts de paiement sont rares (0 à 1 saisie de halle en 4 ans) ; la réputation de brute ferme des portes dans la ville (story 006) |
| Dénoncer tous les jeunes des bandes pour les primes | la prime sort du trésor de la maison seigneuriale, qui est réel et limité ; la famille et les amis du dénoncé deviennent hostiles |
| Recharger une sauvegarde pour changer un choix | le jeu est en solo, donc ce n'est pas bloqué. Le hasard est tiré d'une graine fixe, donc refaire le même choix donne la même issue : on ne « relance » pas le dé |
| Laisser le pilote empiler les récompenses | le pilote ne choisit jamais : sans réponse, la carte expire comme « laisser filer » |
| Créer de l'argent par les récompenses | règle 6 : tout est payé par quelqu'un ; l'invariant d'intégrité (`invariants.ts`) le vérifie déjà |

## Grille MDA

| Mécanique | Dynamique attendue | Esthétique visée |
|---|---|---|
| Donneur nommé, né d'un fait réel | le joueur reconnaît les gens, revient les voir | attachement, monde vivant (histoire à la Kingdom Come) |
| 2 ou 3 choix aux prix visibles | il hésite, pèse l'argent contre l'amitié | dilemme, responsabilité |
| Délais et « laisser filer » | il ne peut pas tout faire ; il choisit ses causes | le monde vit sans moi (pilier de Stéphane) |
| Dénouement qui change relations et réputation | ses choix passés reviennent le voir | conséquence, identité du personnage |
| Carte jouable du pouce, pilote qui s'arrête peu | sessions courtes et fluides | simplicité de BitLife |

Vérification : aucune émotion visée n'est sans règle, et aucune règle ne pousse à l'inverse du fantasme. Point à
surveiller : trop de cartes rendraient le jeu bavard, d'où les limites des règles 7 et 8.

## Valeurs de départ (prototype)

| Paramètre | Valeur | Statut |
|---|---|---|
| Affaires en cours au plus | 3 | valeur de départ, à équilibrer |
| Nouvelles cartes d'affaire par jour | 1 | valeur de départ |
| Arrêts du pilote pour une affaire | 1 par jour au plus | valeur de départ |
| Délai d'une étape | 3 à 6 jours (selon la distance) | valeur de départ |
| Blocage d'un donneur après refus | 14 jours | valeur de départ |
| Part du joueur sur une dette récupérée | 20 % | hypothèse, à mesurer par simulation |
| Rachat d'une créance | 50 % du restant dû | hypothèse, à mesurer par simulation |
| Affaires vécues par saison de jeu | 2 à 4 | cible, à mesurer sur les graines 42, 7 et 11 |

Ces valeurs iront dans les données de configuration, pas en dur dans le code (`src/CLAUDE.md`).

## Plan de prototype

- **Hypothèse testée** : choisir entre les options d'une carte est un vrai dilemme, et une affaire en plusieurs
  étapes donne envie de la suivre jusqu'au bout.
- **Contenu minimal** : le composant **carte** (réutilisé ensuite par les chapitres et les initiatives des PNJ), une
  seule affaire complète, **La dette**, en 3 étapes, l'onglet Journal → Affaires, et l'arrêt du pilote.
- **Questions d'observation** (playtest humain, profils débutant puis pressé, sur téléphone) :
  1. Le joueur comprend-il, sans l'aide, ce que coûte chaque option ?
  2. Hésite-t-il (plus de 5 s sur la carte), ou choisit-il toujours la même option ?
  3. Sait-il, après avoir fermé la carte, où aller pour l'étape suivante ?
  4. Le pilote s'arrête-t-il trop souvent (ennui) ou pas assez (affaire ratée sans l'avoir vue) ?
  5. Après le dénouement, retourne-t-il voir le donneur ou le débiteur ?
- **Critères de réussite** :
  - sur 3 parties neuves, au moins 2 des 3 options de l'étape 2 sont choisies au moins une fois ;
  - le joueur mène l'affaire jusqu'au dénouement dans au moins 2 parties sur 3, sans lire l'aide ;
  - en simulation (16 ans, graines 42, 7 et 11) : 2 à 4 affaires proposées par saison au joueur, intégrité 0,
    argent et objets exacts, et le temps d'un jour simulé reste sous 40 ms ;
  - Stéphane, après avoir joué, veut une deuxième affaire.

## Découpage proposé (stories à créer après validation)

| # | Story | Type |
|---|---|---|
| 013 | Le moteur des affaires : naissance d'un fait, étapes, délais, dénouement ; La dette | Logic |
| 014 | La carte de décision sur téléphone, et l'onglet Journal → Affaires | UI |
| 015 | Les affaires et le pilote automatique, la chronique et l'héritier | Integration |
| 016 | Les petites affaires : quatorze cartes à une étape, nées des faits du jour (v1.1) | Logic |
| 017 | Le fils perdu | Logic |
| 018 | La pénurie disputée et la brouille (reprise des requêtes de la phase 7) | Logic |
| 019 | Les chapitres et les initiatives des PNJ passent sur la même carte | UI |

Après 015, on fait un playtest et une mesure. On décide alors de continuer, ou de corriger d'abord. La mesure a
montré un jeu trop calme (§ v1.1) : on a corrigé d'abord, et la numérotation a glissé d'un cran.

## Mesure de la source de « La dette » (13/12/2026)

Avant d'écrire, on a compté sur 16 ans (graines 42, 7, 11, simulation sans joueur) les **premières échéances
manquées** entre PNJ : 3,1 à 4,0 par saison pour tout le royaume (0,4 à 1 par localité), 2 à 5 saisons sur 65
sans aucune. Presque toutes tournent au défaut la semaine suivante : l'enjeu est réel. Restant dû : médiane 22 d,
de 11 d (10 %) à 71 d (90 %). L'affaire naît donc de la première échéance manquée, pas du défaut, pour laisser au
joueur une semaine pour agir (script `freq-dette.mts`, hors dépôt).

## v1.1 — Les petites affaires (13/12/2026)

**Pourquoi.** Après la story 015, Stéphane a trouvé le jeu « toujours trop monotone ». La mesure lui donne raison.
Un joueur qui enchaîne « Vivre une semaine » pendant 2 ans ne reçoit que 0,12 à 0,19 décision par semaine, et 91 à
94 % des semaines passent sans aucune. Les affaires en plusieurs étapes resteront rares, parce que leurs faits
sources le sont (§ Mesure de la source de « La dette »).

**Règle.** Une *petite affaire* est une carte à une seule étape. Elle naît d'un fait du jour autour du joueur, se
tranche en un choix, puis se referme. Elle utilise la même carte, le même Journal → Affaires et le même arrêt du
pilote que La dette. Comme La dette, chaque choix passe par le moteur et a des effets réels et comptés : prêt,
don, embauche, relation, événement vu par les témoins, chronique.

| Petite affaire | Naît de | Choix |
|---|---|---|
| Un prêt | un patron qui connaît le joueur (ou qui sait sa bonne réputation) et dont la caisse ne paie plus les ouvriers | prêter (un vrai prêt du joueur : 5 % par semaine, sur 4 semaines) / donner le quart de la somme / refuser |
| L'aumône | un habitant sans le sou, affamé, sans rien à manger | une miche / 5 d / rien |
| Une échéance manquée | un emprunteur du joueur qui manque une échéance | réclamer (l'affaire devient La dette, côté créancier) / accorder 14 jours / attendre |
| Une querelle | une dispute de la veille entre deux habitants | prendre parti pour l'un / pour l'autre / tenter la paix (la chance dépend de la diplomatie) |
| Des noces | un mariage | offrir un présent / danser / s'excuser |
| Un deuil | un décès qui laisse un conjoint ou un enfant adulte | aider le foyer / présenter ses condoléances / passer son chemin |
| Une requête | une requête de la phase 7 offerte la veille ou le jour même par un habitant | accepter / refuser (comme dans l'onglet Requêtes) |
| Une partie de dés | un habitant joueur (sociable, bavard, ambitieux ou malhonnête) qui a de quoi miser | miser 5 d / 20 d / décliner |
| Une provocation | un habitant qui déteste le joueur (affinité ≤ −20) | partir / apaiser / se battre (à mains nues : personne n'en meurt) |
| Un atelier à céder | un atelier en vente que le joueur peut payer | acheter / refuser |
| Des gages impayés | un ouvrier impayé ; selon qui le paie (un habitant, l'intendance ou le joueur) | payer, promettre ou renvoyer / avancer ou donner / plaider sa cause |
| Une place perdue | un renvoi | embaucher (dans l'atelier du joueur) / recommander (là où le joueur travaille ; grisé, avec la raison, si on n'y embauche pas) / donner 5 d / rien |
| Un malade | un habitant fiévreux qui connaît le joueur | le veiller (la fièvre recule ; une chance sur 6 de l'attraper) / une miche / rien |
| La fête | le premier jour de chaque saison | payer une tournée au prix du comptoir / danser / rentrer tôt |

**Rythme.** Les valeurs sont dans `MOMENTS` (`src/engine/moments.ts`) :

- un tirage par jour, réussi 3 fois sur 10 (`dailyChance` 0,3) ;
- une seule petite affaire en attente à la fois ;
- au plus 2 nées sur 7 jours (`weeklyMax`). Sans ce plafond, la mesure donnait jusqu'à 5 décisions dans une
  semaine : « Vivre une semaine » devenait une suite d'interruptions. Avec lui, on en compte au plus 3 ou 4, chapitres
  et La dette compris ;
- une même sorte ne revient qu'après un délai (`kindCooldownDays`, de 0 à 21 jours), et une même personne après 14
  jours (`npcCooldownDays`). Parmi les sortes possibles, la moins récente passe d'abord ;
- l'échéance manquée et la fête viennent sans tirage, car ce sont une conséquence et une date ;
- la naissance tire au sort avec la graine et le jour, pas avec le hasard du monde. Le monde reste donc identique
  tant que le joueur n'a pas choisi ;
- une carte sans réponse se referme à son délai (« L'occasion est passée »), sans reproche, et reste au Journal.

**Mesure.** Sur 2 ans, le joueur enchaîne « Vivre une semaine » et répond aux cartes en tournant sur leurs options
(graines 42, 7 et 11 ; script `measure2.mts`, hors dépôt) :

| | Avant (v1.0) | Après (v1.1) |
|---|---|---|
| décisions par semaine | 0,12 / 0,15 / 0,19 | 1,19 / 1,38 / 1,41 |
| semaines sans décision | 94 / 91 / 91 % | 25 / 9 / 22 % |
| au plus en une semaine | — | 4 / 3 / 4 |
| intégrité (argent et objets) | 0 | 0 |
| temps d'un jour simulé | 32 à 35 ms | 34 à 35 ms |

Chaque graine a vu 8 ou 9 sortes de cartes, et toutes les options ont été jouées sans refus. Les sommes en jeu
sont petites : un prêt de 30 à 150 d, des dons de 5 à 20 d, des mises de 5 ou 20 d, une tournée au prix du
comptoir. Après 2 ans, la bourse du joueur qui travaille atteint 1 400 à 3 000 d, et aucune pièce n'est créée ni
perdue.

**Playtest (13/12/2026, téléphone, profil débutant).** En 4 semaines de jeu, on a vu 6 sortes de cartes (dés,
prêt, requête, place perdue, La dette, fête) et 2 chapitres. Les constats C1 à C5 ont été corrigés, chacun avec
un test vu en échec avant la correction :

- C1 : le total des dés ne disait pas qui avait gagné (vérifié par les tests, pas rejoué en jeu) ;
- C2 : « s'elle », « jusqu'à le », « de Odon » (« Si elle » et « jusqu'au » revus en jeu ; « d'Odon » par les tests) ;
- C3 : « Ermengarde est mort », « Agnès et Perrine sont devenus amis » (vérifié par les tests, pas revu en jeu) ;
- C4 : « avant dans 10 jours » (revu en jeu : « à tenir d'ici 10 jours ») ;
- C5 : la recommandation disparaissait sans explication (revu en jeu : grisée, avec la raison).

## Risques et questions ouvertes

- **Remplacer ou compléter la phase 7 ?** Je propose de remplacer : les 5 requêtes deviennent des premières étapes
  d'affaires. *Décision de Stéphane.*
- **Fréquence** : si les faits sources sont rares (les défauts de paiement le sont), une affaire comme La dette peut
  ne jamais apparaître dans une partie. Il faudra mesurer par simulation avant d'écrire les textes, et prévoir
  plusieurs sources par affaire.
- **Textes** : chaque étape demande 3 à 6 variantes pour ne pas lasser. C'est le vrai coût de production. Les
  dialogues par IA pourraient le réduire plus tard.
- **Accords** : tous les textes s'accordent au sexe du joueur, du donneur et de la cible. Les playtests ont relevé
  ce défaut plusieurs fois (C2, C119, C3).
- **Performance** : la naissance des affaires se calcule une fois par jour, sur les événements du jour, pas à chaque
  heure.
- **Ce qui relève d'autres fiches** : les montants (parts, primes, rachats) relèvent de l'équilibrage économique et
  seront mesurés par simulation avant livraison, selon la règle du cycle.
