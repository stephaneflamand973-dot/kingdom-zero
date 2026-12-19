# Affaires en cartes — fiche v1.9

> Statut : **validée** par Stéphane le 13/12/2026 (« Valider »), avec les trois choix proposés :
> les requêtes de la phase 7 seront remplacées par des affaires (plus tard, story 017) ; la fréquence est mesurée
> avant d'écrire ; part de 20 % et rachat à moitié prix, à mesurer par simulation. Stories 013 à 015.
> Demande : « D'accord pour les quêtes en cartes de décision, fais la fiche » (13/12/2026).
> **v1.1 (13/12/2026)** : ajout des *petites affaires* (§ v1.1, story 016) après « le jeu est toujours trop
> monotone ». Décidé sans attendre, sur l'autorisation de Stéphane de décider seul ; **à relire par lui**.
> **v1.2 (13/12/2026)** : ajout des *échos* (§ v1.2, story 017) : un choix revient des semaines plus tard, en
> présent ou en rancune. Décidé seul, sur la même autorisation ; **à relire par Stéphane**.
> **v1.3 (13/12/2026)** : ajout des *aléas du monde en cartes* (§ v1.3, story 018) : un foyer sans feu, un
> incendie, les travaux des champs. Décidé seul, sur la même autorisation ; **à relire par Stéphane**.
> **v1.4 (13/12/2026)** : la story 019 devient *Le racket* (§ v1.4) : un voisin rançonné par une bande, puis les
> représailles du chef si tu as porté plainte. La pénurie disputée et la brouille attendent une source suffisante
> (mesure au § v1.4). Décidé seul, sur la même autorisation ; **à relire par Stéphane**.
> **v1.5 (13/12/2026)** : la story 020 devient *La fête raconte la saison* (§ v1.5) : la fête de saison, presque
> seule source de textes relus mot pour mot, change de mots avec la saison et l'année, dit le fait marquant de la
> saison écoulée, et un voisin aidé trinque au joueur. Ses effets ne changent pas. Les chapitres et les initiatives
> passent à la story 021. Décidé seul, sur la même autorisation ; **à relire par Stéphane**.
> **v1.6 (13/12/2026)** : la story 021 devient *Le récit de la semaine sans redites* (§ v1.6) : le récit de « Vivre
> une semaine » ne redit plus chaque lundi la satisfaction du patron ni la prime de contremaître, et les tournois
> annoncés ensemble tiennent en une phrase. Texte seul, simulation inchangée. Les chapitres et les initiatives
> passent à la story 022. Décidé seul, sur la même autorisation ; **à relire par Stéphane**.
> **v1.7 (19/12/2026)** : règle 8 complétée : la veille de l'échéance d'une affaire acceptée, « Vivre une semaine »
> s'arrête une fois et dit où trouver le débiteur (playtest du 18/12/2026, C4 : l'affaire échouait sans que le
> joueur ait eu la main). **Approuvé par Stéphane** le 19/12/2026 (« Oui aux deux questions »), comme la story 022.
> Le même jour, § v1.7 : la story 022 met les chapitres de l'histoire sur la carte des affaires, chaque choix avec
> son prix visible ; les initiatives des habitants restent hors carte (toujours 0 au pilote en 2 ans).
> **v1.8 (19/12/2026)** : *Les habitants viennent te trouver* (§ v1.8, story 023) : un ami t'invite à boire, un
> habitant plus habile te montre un tour de main. Demandé par Stéphane le 19/12/2026 (« Oui fais la fiche et continue
> le développement ») ; les règles et les chiffres sont décidés seuls, sur son autorisation ; **à relire par lui**.
> **v1.9 (19/12/2026)** : *On vient te trouver à l'atelier* (§ v1.9, story 024) : une commande de ta main, un
> apprenti d'un jour. Demandé par Stéphane le 19/12/2026 (« Oui fais ça », en réponse à « Je fais aussi venir les
> habitants à ton atelier, pour une commande ou un coup de main ? ») ; règles et chiffres décidés seuls, sur son
> autorisation ; **à relire par lui**.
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
   *v1.7* : une affaire acceptée dont l'échéance tombe dans moins de 18 h (la veille au matin, `AFFAIRS.warnHours`)
   arrête aussi le pilote, **une seule fois** par affaire : le message dit l'échéance et où se trouve le débiteur.
   Relancer « Vivre une semaine » laisse filer ; l'affaire échoue alors comme avant (« Tu n'es pas allé trouver… »).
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
| 017 | Les échos : un choix revient des semaines plus tard, en présent ou en rancune (v1.2) | Logic |
| 018 | Les aléas du monde en cartes : un foyer sans feu, un incendie, les travaux des champs (v1.3 ; la fièvre a déjà « Un malade ») | Logic |
| 019 | Le racket : un voisin rançonné, puis les représailles du chef (v1.4 ; la pénurie disputée et la brouille attendent une source suffisante) | Logic |
| 020 | La fête raconte la saison : ses mots changent avec la saison et l'année, elle dit le fait marquant de la saison écoulée, un voisin aidé trinque au joueur (v1.5 ; effets inchangés) | Logic |
| 021 | Le récit de la semaine sans redites : le patron ne redit pas chaque lundi qu'il est satisfait, la prime rejoint la ligne du travail, les tournois tiennent en une phrase (v1.6 ; simulation inchangée) | Logic |
| 022 | Les chapitres de l'histoire passent sur la carte des affaires, chaque choix avec son prix visible (v1.7 ; les initiatives des habitants restent hors carte, 0 au pilote) | UI |
| 023 | Les habitants viennent te trouver : une invitation à boire, un tour de main (v1.8) | Logic |
| 024 | On vient te trouver à l'atelier : une commande, un apprenti d'un jour (v1.9) | Logic |
| — | Le fils perdu : en attente d'une source assez fréquente (§ v1.2) | Logic |

Après 015, on fait un playtest et une mesure. On décide alors de continuer, ou de corriger d'abord. La mesure a
montré un jeu trop calme (§ v1.1) : on a corrigé d'abord, et la numérotation a glissé d'un cran. Les échos (v1.2)
l'ont fait glisser d'un cran encore, puis la fête (v1.5) et le récit de la semaine (v1.6).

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

## v1.2 — Les échos (13/12/2026)

**Pourquoi.** En v1.1, chaque petite affaire se referme sur elle-même : prêter, refuser ou tricher aux dés ne
change rien à ce qui vient ensuite. Le joueur ne sent pas que la ville se souvient de lui. Les échos font revenir
un choix des semaines plus tard, en bien ou en mal, sous la forme d'une nouvelle carte (story 017).

**Règles.**

- Un choix laisse une **trace** sur la personne qu'il touche. Elle est **favorable** si tu as prêté, donné,
  accordé un délai, fait l'aumône, apporté un présent aux noces, aidé un endeuillé, payé ou avancé des gages,
  obtenu d'un patron qu'il les paie, embauché quelqu'un qui avait perdu sa place (ou l'as fait embaucher, ou
  aidé), veillé un malade, donné raison à quelqu'un, ou réconcilié deux voisins. Elle est **défavorable** si tu
  as refusé un prêt, exigé ta créance ou l'as saisie en nature, donné tort à quelqu'un, promis des gages sans les
  payer, renvoyé un ouvrier qui réclamait, rossé quelqu'un dans une bagarre, ou gagné gros aux dés contre un
  colérique qui t'a accusé d'avoir triché. La personne touchée est le débiteur pour La dette, celui qui t'est venu
  trouver pour les autres cartes ; une querelle marque les deux voisins, chacun selon le parti que tu as pris.
- La personne doit être en vie, habiter ta localité et ne pas être de ta famille. La trace reste attachée au
  joueur qui a fait le choix ; ton héritier n'en hérite pas.
- Entre **14 et 56 jours** plus tard, une trace peut revenir :
  - « **Un bienfait rendu** », si la personne t'apprécie encore (affinité ≥ 0, ou si elle est loyale) et a de quoi
    donner. Elle t'offre un présent qui vaut environ **15 d** (× 1,5 si elle est généreuse, × 0,5 si elle est
    avare). Elle le prend dans cet ordre :
    1. ce que produit son atelier, s'il ne vaut pas plus de deux fois la valeur visée ;
    2. son sac, en gardant 2 miches et 2 boisseaux de grain ;
    3. sa bourse : le présent visé arrondi à 5 d (10, 15 ou 25 d), sans dépasser le quart de sa bourse, si elle a
       60 d ou plus ; 5 d si elle a 20 d ou plus ; sinon ses derniers deniers, 3 au plus.

    Tu acceptes le présent, et les objets ou les pièces changent de mains. Tu peux aussi la remercier sans rien
    prendre, et ce refus la touche davantage.
  - « **Une vieille rancune** », si elle t'en veut (affinité < 0, ou < 20 si elle est rancunière). Elle raconte
    partout que tu es « un usurier », « une brute », « vendu à Untel »… Tu choisis :
    - lui parler : la chance est calculée par une formule (voir plus bas). Si tu échoues, la dispute repart et le
      ragot circule ;
    - réparer : 10 d, ou le montant des gages perdus jusqu'à 25 d ;
    - laisser dire : le ragot circule.

    Une carte laissée sans réponse fait circuler le ragot.
- Un **ragot** touche au plus **8 proches** de la personne. Ceux qui le croient perdent 4 d'affinité et 8 de
  confiance envers toi. Un ami à toi (affinité ≥ 30) n'y croit pas, et c'est le colporteur qu'il estime moins
  (−3 / −6).
- Une trace ne revient qu'une fois. Les traces s'effacent après 56 jours ; on en garde au plus 40, et les plus
  anciennes s'effacent d'abord. Un écho ne revient pas plus d'une fois en 7 jours (merci) ou en 10 jours (rancune).
  Il se montre à 17 h (merci) ou à midi (rancune). Il reste ouvert jusqu'au surlendemain soir (merci) ou au
  lendemain soir (rancune).
- Les échos **comptent dans le plafond** des petites affaires : au plus 2 nouvelles cartes sur 7 jours.
  **La dette partage désormais ce plafond.** La mesure a montré une semaine à 7 décisions sur la graine 11, quand
  La dette naissait sans plafond (jours 217 à 223 : cinq étapes de La dette, un écho et la fête). Une Dette qui ne
  peut pas naître n'est pas perdue : elle naît un autre jour, tant que l'échéance reste manquée.
- Comme toutes les naissances de cartes, celle d'un écho ne touche pas au hasard du monde : elle est tirée d'un
  hachage. Seul un choix du joueur peut changer le cours du monde.

**Formules.**

| Valeur | Formule | Bornes | Exemple |
|---|---|---|---|
| présent visé | `15 × (1,5 généreux ; 0,5 avare ; 1 sinon)` | 7,5 à 22,5 d | généreux : 22,5 d |
| pièces rendues | `min(max(5, arrondi à 5 du présent visé), ⌊bourse / 4⌋)` si bourse ≥ 60 ; `5` si ≥ 20 ; `min(bourse, 3)` sinon | 1 à 25 d | bourse 80 d : min(15, 20) = 15 d ; généreux, bourse 200 d : min(25, 50) = 25 d |
| chance de « lui parler » | `clamp(0,25 + diplomatie / 150 + (charisme − 5) × 0,05 − 0,15 si rancunier, 0,1, 0,85)` | 10 à 85 % | diplomatie 30, charisme 6, pas rancunier : 0,25 + 0,2 + 0,05 = 50 % |
| réparation | `10`, ou `clamp(arrondi à 5 des gages, 5, 25)` pour des gages | 5 à 25 d | gages de 18 d : 20 d |
| âge du souvenir dit | `clamp(arrondi(jours écoulés / 7), 2, 8)` | « Il y a deux semaines » … « huit » | 16 jours : arrondi(2,3) = « deux semaines » |

**Leviers** (`ECHOS`, `src/engine/echos.ts`) :

- `minDays` et `maxDays` (14 et 56 jours) : fenêtre de retour. En dessous de 14 jours, ce n'est plus un souvenir.
- `giftValue` (15 d, plage sûre 5 à 30) : valeur d'un présent, petite devant une bourse de 1 400 à 3 000 d.
- `thanks`, `reconcile`, `quarrel` et `slander` : effets sur les relations, de l'ordre de ceux de `trySlander`.
- `listeners` (8) : portée d'un ragot.
- `kindCooldownDays.merci` et `kindCooldownDays.rancune` (7 et 10 jours, dans `MOMENTS`).

**Mesure.** Comme en v1.1 : 2 ans, « Vivre une semaine » en boucle, réponses en tournant sur les options (graines 42,
7 et 11 ; `measure2.mts`, hors dépôt).

| | v1.1 | v1.2 (échos, plafond partagé) |
|---|---|---|
| décisions par semaine | 1,19 / 1,38 / 1,41 | 1,25 / 1,41 / 1,31 |
| semaines sans décision | 25 / 9 / 22 % | 16 / 13 / 28 % |
| au plus en une semaine | 4 / 3 / 4 | 3 / 3 / 4 |
| échos | — | 5 merci / 5 merci et 1 rancune / 5 merci et 1 rancune (13 à 15 % des cartes) |
| intégrité (argent et objets) | 0 | 0 |
| temps d'un jour simulé | 30,2 ms (graine 42) | 27,4 ms (graine 42, mesuré à la suite) |

Ces chiffres sont ceux du code livré, avec C1 et C2. La graine 11 donnait 1,34 décision par semaine et 25 % de
semaines calmes avant C1 : une carte « Un malade » s'y ouvrait pour un malade déjà mort (vérifié en annulant C2
seul, qui ne change rien à la mesure).

Les rancunes sont rares (1 en 2 ans), parce que la plupart des personnes lésées gardent une affinité positive. Si
les playtests montrent que le joueur ne sent jamais le poids d'un refus, on pourra élargir la condition, par
exemple à une affinité < 10 au lieu de < 0, en le mesurant d'abord. Les sauvegardes d'avant les échos (commit
afb2950, graines 7 et 42) se chargent, vivent 8 semaines, gardent des traces, et se sauvegardent de nouveau sans
écart d'intégrité.

**Playtest (13/12/2026, téléphone 390 × 844, profil débutant).** Personnage : Aélis, avec l'atout « Petit pécule ».
Le 27 Printemps, elle prête 35 d à Aldric Ferrand pour sa forge. Seize jours plus tard, la carte « Aldric n'a pas
oublié » s'ouvre : « Il y a deux semaines, tu lui as prêté 35 d quand il ne pouvait plus payer ses ouvriers… » Aldric
lui apporte deux fagots de bois. Elle les accepte. Les fagots sont dans sa besace, et le Journal note « Aldric
Ferrand offre deux fagots de bois à Aélis de Nulle-Part, en souvenir d'un service rendu ». La besace en montre
quatre : le pilote en avait acheté deux, parce qu'il achète du bois quand le sac est vide (vérifié par simulation
sur 3 graines). Constats :

- **C1 (bug, gravité 2)** : la carte « Bertrand est malade » s'est ouverte après la mort de Bertrand, et Aélis a
  laissé une miche à son chevet. *Corrigé* : une carte ne s'ouvre plus si la personne venue te trouver est morte,
  ni, pour une querelle, des noces ou des gages, si l'autre personne l'est. Test vu en échec avant la correction ;
  la situation n'a pas été rejouée en jeu.
- **C2 (ennui, gravité 3)** : 3 cartes de dés sur 5, deux fois avec la même phrase d'ouverture. *Corrigé* : les
  dés ont maintenant quatre ouvertures. Chaque sorte fait tourner ses textes, si bien que deux cartes de même sorte
  ne s'ouvrent jamais de suite sur les mêmes mots. Test vu en échec (2 ouvertures différentes sur 4 défis) ; la
  mesure est identique au chiffre près, puisque seul le texte change. Pas revu en jeu. La fréquence des dés (6 à 8
  en 2 ans, autant que la fête) n'a pas changé ; elle reste à surveiller.
- Revus en jeu, venant de la v1.1 : le total des dés dit qui gagne (« Ses 12 contre tes 10 : Mathilde
  empoche… ») ; « Ermengarde Vasseur est morte de vieillesse » ; « tu en seras avertie ».

**« Le fils perdu » : la source mesurée est trop rare.** Avant d'écrire cette affaire, on a compté sa source : un
habitant recruté par une bande alors qu'un de ses parents vit dans la même localité. Sur 16 ans, sans joueur, on
trouve 0, 1 et 0 cas (graines 42, 7 et 11), soit 63 à 64 saisons sur 64 sans aucun. On a donc compté, par saison et
pour tout le royaume, ce qui arrive aux jeunes de 16 à 30 ans qui ont un parent en ville (`freq-jeunes.mts`, hors
dépôt) :

| | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| renvoyé de sa place | 0,61 | 0,27 | 0,41 |
| quitte sa place | 0,27 | 0,25 | 0,20 |
| gages impayés | 1,13 | — | 0,14 |
| ne rembourse pas une dette | 0,16 | 0,08 | 0,30 |
| prend part à une dispute | 0,08 | 0,23 | 0,14 |

Décision : « Le fils perdu » devient la story 018 et naîtra de ces sources plus larges. C'est le parent qui vient
trouver le joueur, et la bande n'est plus qu'une issue possible. Les montants et la fréquence seront mesurés avant
livraison. La numérotation glisse encore d'un cran : 019 pour la pénurie disputée et la brouille, 020 pour les
chapitres et les initiatives.

**Mesure complémentaire, le même jour : la source reste trop rare.** Même élargie, elle manque là où vit le joueur.
On a compté les jeunes de 16 à 30 ans de Valcendre, avec un parent à Valcendre, sans ouvrage depuis 7 jours : 1, 1
et 2 cas en 8 ans (graines 42, 7 et 11). Les jeunes retrouvent vite une place (`freq-fils2.mts`, hors dépôt).

Les initiatives des habitants (phase 6) ne passeront pas en cartes pour l'instant non plus. Au pilote, leurs
conditions ne se réunissent jamais : 0 initiative en 2 ans sur les trois graines (`approches.mts`, hors dépôt).

Décision : « Le fils perdu » attend une source suffisante. La story 018 fait naître des cartes des aléas du monde
(§ v1.3). Ils arrivent 3 à 4 fois par an dans la localité du joueur.

## v1.3 — Les aléas du monde en cartes (13/12/2026)

**Pourquoi.** Les aléas du monde de la phase 6 (grand froid, incendie, sécheresse, belle récolte, épidémie, foire)
ne passaient que par le Journal : une ligne, rien à décider. Ils arrivent pourtant 3 à 4 fois par an dans la
localité du joueur (8 ans, monde sans joueur, graines 42, 7 et 11 ; `freq-aleas.mts`, hors dépôt), et l'hiver
revient chaque année. La story 018 en fait naître trois petites affaires de plus : le monde frappe un voisin, et
le joueur choisit s'il l'aide.

**Règles.** Ce sont des petites affaires (§ v1.1) : même carte, même Journal → Affaires, même tirage, même plafond.
Chacune naît d'un fait réel du moteur, et chaque choix passe par lui : le bois, les pièces, l'énergie, les heures,
les gages et le grain changent vraiment de mains.

| Carte | Naît de | Choix |
|---|---|---|
| Un foyer sans feu | en hiver ou par grand froid, un habitant qui a grelotté sans feu depuis la veille et n'a plus un fagot | lui porter deux fagots (de ton sac ; sinon achetés pour lui au vendeur ouvert le moins cher, qui reçoit ton argent) / lui donner 10 d / passer ton chemin |
| Un incendie | l'atelier d'un habitant de la localité a brûlé la veille ou le jour même | aider à déblayer (3 h sur place, 18 d'énergie) / donner 15 d pour rebâtir, versés dans la caisse de l'atelier / passer ton chemin |
| Les travaux des champs | pendant une sécheresse ou une belle récolte, la ferme d'un habitant, si sa caisse tient quatre heures de gages et que ses greniers ne débordent pas | travailler 6 h aux champs, aux gages qu'offre la ferme ; en belle récolte, deux boisseaux de grain en plus, pris à son grenier / refuser |

- Comme pour l'aumône, la personne qui vient te trouver est un habitant adulte de ta localité. Elle n'est ni de ta
  famille, ni en prison, ni sur la route, et ne t'est pas hostile (affinité ≥ −10, `helpAffinity`). Pour les champs,
  tu ne travailles pas déjà dans cette ferme.
- **L'incendie vient sans tirage**, comme la fête : un incendie ne se rate pas. Il reste pourtant sous le plafond de
  2 cartes sur 7 jours, et sous les délais de retour de la sorte (7 jours) et de la personne (14 jours). Le froid et
  les champs passent par le tirage du jour, comme les autres petites affaires.
- Une carte se retire d'elle-même quand il n'y a plus rien à décider : le voisin a trouvé du bois, la sécheresse ou
  la récolte a pris fin, l'atelier ou la ferme a changé de mains.
- Une option impossible reste visible, grisée, avec sa raison : pas assez d'argent, personne ne vend de bois, trop
  épuisé pour déblayer (énergie < 15), ou ce qui empêche une journée aux champs (la même raison que dans l'onglet
  Travail). Une carte des champs grisée reste ouverte jusqu'à son délai.
- Déblayer et travailler aux champs **t'emmènent sur place** et prennent le temps réel du chemin et du travail. Une
  journée aux champs est une journée de travail ordinaire dans cette ferme : mêmes gages (`dayWageOffer`), payés par
  sa caisse, et elle s'arrête plus tôt si la ferme ferme avant les 6 heures.
- Ce que la personne pense de toi (affinité / confiance) : bois +12 / +8, pièces +8 / +5, déblayer +12 / +10, donner
  +10 / +8, travailler +6 / +4. Passer ton chemin coûte −2 d'affinité pour le froid, −1 pour l'incendie, et refuser les
  champs −1. Chaque aide est un événement vu par les témoins. Pour l'incendie, les voisins qui déblaient avec toi en
  font partie, et le dénouement dit qui t'a vu : personne d'autre que le patron, un voisin nommé, ou le nombre de
  voisins.
- Ces cinq aides laissent une **trace favorable** (§ v1.2). La personne peut revenir des semaines plus tard avec
  « Un bienfait rendu » : « tu lui as porté du bois quand il grelottait sans feu », « tu es venu lui prêter tes bras
  aux champs »… Passer son chemin ne laisse pas de rancune : on n'en veut pas longtemps à un voisin de n'avoir pas
  aidé.
- **La fièvre n'a pas de carte nouvelle.** « Un malade » (v1.1) la couvre déjà, et une épidémie multiplie par 5 le
  risque de tomber malade (`incidents.ts`), donc les occasions de cette carte. La foire, qui n'est pas un malheur,
  reste une nouvelle du Journal.

**Formules.**

| Valeur | Formule | Exemple |
|---|---|---|
| fagots achetés pour le voisin | `2 × prix du vendeur ouvert le moins cher qui en a au moins 2` | Bois de la Combe à 3 d : 6 d |
| durée du feu annoncée | `2 fagots × 2 nuits` l'hiver, `2 fagots × 1 nuit` par grand froid (`sim.ts`, chauffage) | « de quoi faire du feu quatre jours » |
| heures aux champs | `clamp(heures possibles aujourd'hui, 1, 6)` | arrivée à 7 h dans une ferme ouverte de 6 h à 18 h : 6 h |
| gages aux champs | `heures × max(2, arrondi(gages de la ferme × (0,55 + métier / 90) + affinité du fermier / 40))` | ferme à 4 d, débutant, affinité 0 : 6 × 2 = 12 d |

**Leviers** (`MOMENTS`, `src/engine/moments.ts`) :

- `cold` (2 fagots, 10 d) : deux fagots tiennent quatre nuits d'hiver ; 10 d en achètent trois au Bois de la Combe
  (3 d le fagot). Plage sûre : 1 à 3 fagots, 5 à 15 d.
- `fire` (3 h, 15 d, 18 d'énergie) : le prix de l'entraide, une demi-journée et un peu de fatigue. Plage sûre : 2 à 4 h,
  10 à 30 d.
- `fields` (6 h, 2 boisseaux) : une journée aux champs, et le grain d'une belle récolte. Plage sûre : 4 à 8 h, 0 à 4
  boisseaux.
- `helpAffinity` (−10) : seuil sous lequel un voisin ne vient plus demander d'aide (l'aumône le partage).
- `kindCooldownDays` : froid 10 jours, incendie 7, champs 10. Le froid a matière presque tous les jours d'hiver : c'est
  son délai qui le tient (voir la mesure).
- `hour` (9 h, 8 h, 7 h) et `extraDays` (1) : chaque carte se montre le matin et reste ouverte jusqu'au lendemain soir.

**Mesure de la source, avant d'écrire.** Sur 2 ans, un joueur vit au pilote et répond aux cartes en tournant sur
les options. On compte chaque jour s'il y a matière à chacune des trois cartes, dans sa localité (graines 42, 7 et
11 ; `sources18.mts`, hors dépôt) :

| | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| un foyer sans feu | 56 jours d'hiver sur 56 (6 habitants) | 56 sur 56 (8 habitants) | 56 sur 56 (6 habitants) |
| un incendie | 0 jour | 2 jours (1 patron) | 0 jour |
| les travaux des champs | 23 jours sur 34 de sécheresse ou de récolte (1 fermier) | aucun jour de sécheresse ni de récolte | 12 sur 12 (1 fermier) |

Chaque hiver, des voisins grelottent tous les jours, parce que les habitants pauvres n'achètent pas de bois (voir
§ Risques). Les incendies sont rares et varient d'une partie à l'autre : 0,13 à 0,75 par an sur 8 ans dans la
localité. Les champs dépendent d'une seule ferme.

**Rythme**, mesuré comme en v1.1 et v1.2 (2 ans, « Vivre une semaine » en boucle, réponses en tournant sur les
options, graines 42, 7 et 11 ; `approches.mts`, hors dépôt) :

| | v1.2 | v1.3 (aléas) |
|---|---|---|
| décisions par semaine | 1,25 / 1,41 / 1,31 | 1,28 / 1,51 / 1,38 |
| semaines sans décision | 16 / 13 / 28 % | 16 / 12 / 19 % |
| au plus en une semaine | 3 / 3 / 4 | 3 / 3 / 4 |
| cartes d'aléas en 2 ans | — | 5 / 5 / 5 (2 incendies, 2 foyers sans feu, 1 champs ; idem ; 4 foyers sans feu, 1 champs) |
| intégrité (argent et objets) | 0 | 0 |
| temps d'un jour simulé (graine 42, trois mesures, seul sur la machine) | 23,6 à 27,9 ms | 25,0 à 27,4 ms |

Le plafond tient : pas plus de décisions dans la pire semaine. La graine 11, la plus calme, passe de 28 à 19 % de
semaines sans décision. Le temps d'un jour ne bouge pas au-delà du bruit de mesure ; un premier chiffre à 36 ms venait
de trois mesures lancées en même temps. Les habitants n'ont pris aucune initiative en 2 ans, comme en v1.2.

**Playtest (13/12/2026, téléphone 390 × 844).** Pour voir chaque carte sans attendre des mois de jeu, une partie a
vécu au pilote (graine 42) jusqu'à ce que la carte attende. On l'a chargée dans le jeu construit, puis jouée au
doigt, écran par écran.

- *Un foyer sans feu*, le 9 Hiver 1247 à 9 h 16 : Gaucher Delaval grelotte. Le joueur n'a pas de bois et achète deux
  fagots pour lui (6 d), et l'affaire est au Journal → Affaires. Les tests vérifient au denier près la bourse du
  joueur, la caisse et le stock du vendeur, et le sac du voisin.
- *Un incendie*, le 8 Été 1247 : le Bois de la Combe a brûlé. « Aider à déblayer » emmène le joueur sur place et
  prend 3 heures.
- *Les travaux des champs*, le 18 Été 1248, pendant une sécheresse : 6 heures à la ferme des Lebrun rapportent 12 d
  (2 d de l'heure).

Constats :

- **C1 (bug de texte, gravité 3)** : l'incendie du Bois de la Combe parlait de « poutres noircies » dans un bois. Le
  dénouement disait « tout le quartier t'a vue à l'œuvre » alors que le patron était seul. *Corrigé* : ce qui reste
  dépend de l'atelier (souches, grange, étais ou poutres), et le dénouement dit qui t'a vu. Test vu en échec avant la
  correction ; revu en jeu : « …aux côtés de Renaud, qui te serre la main sans un mot. »
- **C2 (confusion, gravité 4)** : après la journée aux champs, le remerciement du fermier venait entre guillemets
  sans dire qui parlait. *Corrigé* : « Gautier te remercie : « Sans toi, les blés auraient séché sur pied. » » Test
  vu en échec ; revu en jeu.
- **Ouvert (équilibrage, gravité 4)** : 12 d pour 6 heures aux champs, c'est peu à côté des 10 d qu'on donne d'un geste
  au voisin transi. C'est la paie ordinaire d'un débutant dans cette ferme, que la story 018 ne change pas (§ Risques).

## v1.4 — Le racket (13/12/2026)

**Pourquoi.** La story 019 devait reprendre la pénurie disputée et la brouille. Leurs sources ont été mesurées avant
d'écrire, et elles manquent là où vit le joueur. Mesure sur 2 ans au pilote, par an, dans la localité du joueur
(graines 42, 7 et 11 ; `sources19.mts` et `racket19.mts`, hors dépôt) :

| par an, dans la localité du joueur | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| requêtes de livraison | 0,5 | 1,5 | 3,5 |
| … dont un concurrent local manque du même bien (la pénurie disputée) | 0 | 0 | 0 |
| réconciliations demandées par un habitant (la brouille) | 1,5 | 1,5 | 0 |
| disputes entre habitants | 2,5 | 6,5 | 1,5 |
| rackets d'une bande | 15 | 15 | 7,5 |

La pénurie disputée n'a aucune source. La brouille en a une ou deux par an, et aucune dans la graine 11. Le racket,
lui, frappe la localité 7 à 15 fois par an, et le joueur ne le voyait jamais : le patron paie et le Journal ne dit
rien. C'est toujours un habitant qui paie, et presque toujours quelqu'un qui apprécie le joueur. Les rackets chez
un patron d'affinité ≥ 5 sont 13,5 / 13,5 / 6,5 par an, chez 7, 7 et 5 patrons différents. L'atelier du joueur n'a
jamais été rançonné. Les sommes exigées vont de 30 à 45 d, et aucun refus n'a mené à un saccage.

Décision : la story 019 fait du racket deux petites affaires en chaîne. La pénurie disputée et la brouille attendent
une source suffisante, comme « Le fils perdu ».

**Règles.** Ce sont des petites affaires (§ v1.1) : même carte, même Journal → Affaires, même plafond.

| Carte | Naît de | Choix |
|---|---|---|
| Un voisin rançonné | une bande a rançonné, hier ou aujourd'hui, l'atelier d'un habitant de ta localité ; il ne t'est pas hostile (affinité ≥ 0) et n'est pas de ta famille ; le chef est libre et tu n'es pas de sa bande | porter plainte contre le chef / lui rendre la somme extorquée / ne pas t'en mêler |
| Les représailles | ta plainte a entre 3 et 28 jours ; le chef est libre, dans ta localité, et tu as au moins 40 de santé | faire front (seul à seul, à mains nues) / acheter la paix (20 d) / prendre la fuite |

- Le voisin rançonné passe par le tirage du jour, comme les autres petites affaires. Son délai de retour est de
  28 jours : une fois par mois au plus.
- **Porter plainte** affiche un avis de recherche contre le chef, au nom du seigneur de la localité. La prime est de
  40 d, comme une dénonciation au seigneur (`denounce`, `playerPower.ts`). Si le chef est déjà recherché, sa prime
  monte, jusqu'à 300 d. Le guet l'arrêtera s'il le croise. Le voisin t'en sait gré (affinité / confiance +8 / +10).
  Le chef t'en veut (−30 / −40) et saura qui l'a dénoncé.
- **Rendre la somme** fait passer l'argent de ta bourse à celle du voisin, au denier près (+10 / +8). **Ne pas t'en
  mêler** coûte 2 points d'affinité, sans laisser de trace.
- La plainte et la somme rendue sont des gestes vus par les témoins, puis colportés. Ceux qui les apprennent t'en
  estiment davantage (+4 / +3), sauf le chef et sa bande, qui le prennent mal (−4 / −3 ; voir le constat C1).
- Les deux laissent une **trace favorable** (§ v1.2) : « tu as porté plainte contre Raoul, qui le rançonnait »,
  « tu lui as rendu les 35 d que Raoul lui avait extorqués ».
- **Les représailles viennent sans tirage**, comme l'incendie. Elles restent sous le plafond de 2 cartes sur 7 jours
  et sous le délai de retour de la personne (14 jours). Une nouvelle plainte contre le même chef remplace la menace
  en cours.
- Si le chef est en prison, les représailles attendent sa sortie (« À peine sorti de prison… »), tant que la plainte
  a moins de 28 jours. Passé ce délai, la menace s'éteint.
- **Faire front** est une bagarre comme celle de la provocation (v1.1) : seul à seul, à mains nues (les armes ne
  comptent pas), en 4 passes. Chacun perd la moitié des points de vie perdus au combat, sans descendre sous 15 de
  santé. Si tu gagnes, le chef finit au sol : il t'aime encore moins mais te respecte un peu (−5 / +6), et les
  témoins t'en estiment (+1 / +2). Si tu perds, il prend jusqu'à 20 d dans ta bourse, versés au trésor de sa bande.
  Dans les deux cas, le combat rapporte 2 points d'expérience.
- **Acheter la paix** verse 20 d au trésor de la bande, et le chef s'adoucit (+10 / +5). **Prendre la fuite** ne
  coûte rien, mais les témoins te jugent (−1).
- Quelle que soit l'issue, la menace s'éteint : le chef ne revient pas pour cette plainte.
- **Si le guet arrête le chef** pendant que la menace court, le joueur l'apprend le jour même dans son Journal
  (« Raoul Cassegrain est en prison : ta plainte a porté. »), et la chronique le garde.
- Le racket du monde ne change pas (`gangs.ts`). Le fait garde maintenant la bande et la somme exigée (`data`), que
  la carte lit.

**Formules.**

| Valeur | Formule | Exemple |
|---|---|---|
| somme exigée | `10 + 5 × membres libres de la bande` (`gangs.ts`, inchangé) | 4 membres libres : 30 d |
| prime de la plainte | `racket.bounty` (40 d) ; si le chef est déjà recherché, `min(300, prime + 40)` | Raoul déjà à 50 d : 90 d |
| fenêtre des représailles | `racket.minDays ≤ jours depuis la plainte ≤ racket.maxDays` | plainte le 15 : du 18 au 43 |
| santé perdue en faisant front | `arrondi((santé avant − points de vie après le combat) / 2)`, santé finale ≥ 15 | 8 à 14 au pilote |
| bourse prise par un chef vainqueur | `min(racket.robMax, bourse du joueur)` | 20 d |

**Leviers** (`MOMENTS.racket`, `src/engine/moments.ts`) :

- `bounty` (40 d) : la même prime qu'une dénonciation au seigneur. Plage sûre : 20 à 80 d.
- `minDays` / `maxDays` (3 / 28 jours) : le temps que met le chef à venir, et combien de temps il garde sa rancune.
  Plage sûre : 2 à 7 / 14 à 42 jours.
- `peace` (20 d) : moins que la somme rendue (30 à 45 d), pour que la paix reste une vraie option. Plage sûre : 10 à
  40 d.
- `robMax` (20 d) : ce que coûte une défaite. Plage sûre : 10 à 40 d.
- `minHealth` (40) : sous ce seuil, ni représailles ni bagarre. Plage sûre : 30 à 60.
- `kindCooldownDays` : racket 28 jours, représailles 7. `hour` : 10 h et 18 h. `extraDays` : 1 et 0.

**Le combat, mesuré avant d'écrire** (`fight19.mts`, hors dépôt). Un joueur du pilote (combat 10, force 5) affronte
Raoul à mains nues. Seul à seul, il gagne dans 26 % des cas (graine 42), 31 à 51 % (graine 7) et 39 % (graine 11),
pour 10 à 13 points de santé. Contre Raoul et Colin ensemble, il gagne dans 0 à 3 % des cas. Décision : les
représailles se règlent seul à seul, et l'homme de main regarde.

**Rythme**, mesuré comme en v1.3 :

| | v1.3 | v1.4 (racket) |
|---|---|---|
| décisions par semaine | 1,28 / 1,51 / 1,38 | 1,34 / 1,50 / 1,47 |
| semaines sans décision | 16 / 12 / 19 % | 16 / 9 / 13 % |
| au plus en une semaine | 3 / 3 / 4 | 3 / 3 / 4 |
| cartes du racket en 2 ans | — | 2 / 2 / 4 voisins rançonnés ; 1 / 1 / 0 représailles |
| intégrité (argent et objets) | 0 | 0 |
| temps d'un jour simulé (graine 42, trois mesures en alternance, seul sur la machine) | 31,0 à 35,2 ms | 27,0 à 33,4 ms |

Le plafond tient. Le temps d'un jour ne bouge pas au-delà du bruit de mesure : les deux versions ont été mesurées en
alternance, le même jour. Quand aucune carte du racket ne naît, le monde reste identique à la v1.3 : même bourse au
denier près après 2 ans, avec la source coupée.

**Un joueur qui porte plainte à chaque fois.** Sur 2 ans, il porte plainte à chaque racket et fait front aux
représailles ; pour le reste, il répond en tournant sur les options (`plainte19.mts`, hors dépôt) :

| | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| plaintes | 3 | 2 | 4 |
| représailles (jours après la plainte) | 3 (3, 10, 11) | 2 (5, 3) | 2 (8, 8) |
| bagarres gagnées / perdues | 2 / 1 | 1 / 1 | 1 / 1 |
| arrestations apprises | 1 | 0 | 0 |

Les représailles suivent 50 à 100 % des plaintes, 3 à 11 jours plus tard. Le joueur du pilote a gagné 4 bagarres
sur 7. Dans la graine 42, Raoul a été arrêté le jour même de la troisième plainte, et il est venu se venger
11 jours plus tard.

**Le guet arrête rarement les bandes.** Une seule plainte sur neuf a mené à une arrestation. Le guet patrouille la
place et la halle ; le chef travaille, dort et boit ailleurs. Dans le monde observé sans joueur (2 ans, graines 42 et
7), il y a eu 0 à 5 mises en prison en tout, presque toutes d'un même brigand. Les chefs de bande restent recherchés,
et leur prime monte jusqu'à 300 d. La carte ne promet donc que « s'il le croise ». Un joueur soldat peut lui-même
arrêter un recherché croisé en patrouille et toucher la prime (`patrol`, `playerPower.ts`).

**Playtest (13/12/2026, téléphone 390 × 844).** Les parties ont été préparées au pilote, puis chargées dans le jeu
construit et jouées au doigt. Graine 42 : le racket de l'Auberge du Sanglier Gris, le 15 Printemps 1247. Graine 7 :
la Forge d'Aldric, le 9 Été 1247.

- *Débutant* (graine 42) : plainte contre Raoul. L'avis de recherche est à 40 d, et la nouvelle circule. « Vivre une
  semaine » s'arrête trois jours plus tard : Raoul et Colin barrent la ruelle. Faire front : « Raoul finit au sol, et
  Colin l'emmène en jurant » (santé −11). Le Journal garde la plainte et la bagarre, et l'onglet Affaires les deux
  cartes.
- *Pressé* (graine 7) : « Lui rendre ses 40 d » fait passer la bourse de 495 à 455 d.
- *Casseur* (graine 42) : un double clic sur « Acheter la paix » ne paie qu'une fois (324 → 304 d) ; le second clic
  ouvre la fiche de la personne qui était sous la carte. Après un rechargement, la carte ne revient pas. Deux
  semaines plus tard, Raoul non plus.

Constats :

- **C1 (bug, gravité 3)** : après la plainte, Raoul pensait de mieux en mieux du joueur : −28 le jour même, −23 trois
  jours plus tard. Il apprenait la plainte par la rumeur, et la règle des rumeurs la lisait comme un service rendu à
  l'aubergiste (+4 / +3 à quiconque l'apprend). *Corrigé* : un geste fait contre quelqu'un nomme sa cible
  (`data.against`) et sa bande (`data.gang`), et elles le prennent mal (−4 / −3 ; `applyBeliefEffect`,
  `social.ts`). Aucun autre événement ne porte ces champs : rien ne change ailleurs. Le test a été vu en échec avant
  la correction. Revu en jeu : Raoul finit « Rival » à −33, au lieu de « Méfiant » à −28.
- **Point fort** : la chaîne se lit comme une histoire. La plainte, la nouvelle, la ruelle trois jours plus tard,
  puis le Journal.
- **Ouvert (gravité 4)** : le guet arrête rarement le chef (voir plus haut). La plainte rapporte surtout l'estime du
  voisin et des témoins.

## v1.5 — La fête raconte la saison (13/12/2026)

**Pourquoi.** Après la story 019, j'ai mesuré ce que le joueur relit mot pour mot (`redites.mts`, hors dépôt : 2 ans
de « Vivre une semaine » au pilote, réponses en tournant, graines 42, 7 et 11). Presque toutes les redites venaient
de la fête de saison : quatre fois par an la même carte, le même paragraphe et les mêmes dénouements.

| sur 2 ans, avant la story 020 | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| cartes relues mot pour mot, toutes sortes | 3 sur 41 | 3 sur 46 | 5 sur 45 |
| … dont la fête | 3 sur 7 | 3 sur 7 | 4 sur 8 |
| dénouements relus mot pour mot, toutes sortes | 6 | 5 | 7 |
| … dont la fête | 5 sur 7 | 3 sur 7 | 6 sur 8 |

J'ai aussi compté les faits de chaque saison écoulée dans la localité du joueur (`faits-saison.mts`, hors dépôt, 8
fêtes par graine) : 0 ou 1 noces, 0 ou 1 deuil, aucune naissance, et un aléa dans 1 à 3 fêtes sur 8. La plupart des
fêtes n'ont pas de grand fait : le changement doit d'abord venir de la saison elle-même.

Décision : la story 020 donne ses mots à la fête. Ses effets ne changent pas. Les chapitres et les initiatives des
PNJ, prévus sous ce numéro, passent à la story 021.

**Règles.** La carte se lit dans cet ordre :

1. « C'est jour de fête à Valcendre. »
2. La scène de la saison : trois par saison, choisies par l'année de jeu. La même saison ne revient avec les mêmes
   mots qu'au bout de trois ans. « Rentrer tôt », le lieu de la danse et le vœu de la tournée suivent la même règle
   (douze de chaque).
3. Au plus un fait de la saison écoulée, dans la localité, dans cet ordre :

| Fait | Ce qui compte | Ce qu'on en dit |
|---|---|---|
| un deuil | un habitant mort depuis la fête d'avant, d'au moins 14 ans, qui n'est pas tombé sous les coups du joueur | « On boit à la mémoire d'Ermengarde Vasseur, morte au printemps. » ; pour la famille : « … de ta mère, … » |
| des noces | célébrées sur la place de la localité ; les deux époux sont vivants | « On boit encore à la santé d'Aude et Enguerran, mariés en été. » ; « … à tes noces avec … » |
| une naissance | la mère habite la localité ; la mère et l'enfant sont vivants | « Agnès montre à tous sa fille, Jeanne, née en hiver. » ; « Tout le monde veut voir ton fils, … » |
| un aléa | le plus récent de la saison, fini ou encore en cours | « La fièvre court encore à Valcendre, et l'on boit à la santé des malades. » ; « On parle encore de l'incendie de la Ferme des Lebrun… » |

4. L'hôte, qui a sorti les tonneaux, et l'intendance, si elle offre la bière.
5. Un voisin qui trinque : le dernier habitant de la localité à qui le joueur a rendu service (un fait « aide » ou
   « don ») depuis la fête d'avant. Il est vivant, a au moins 16 ans, n'est pas de la famille du joueur, et l'apprécie
   encore (affinité > 0) : « Bertrand lève déjà sa chope vers toi : « À Aélis, qui ne laisse pas tomber ses
   voisins ! » ». Pour un don, il dit « qui a le cœur sur la main ». Si c'est l'hôte, la carte dit « Elle » ou « Il »
   sans le renommer. Sans voisin : « On te fait signe d'entrer. »

- Le fait et le voisin se lisent dans le journal des faits, sans tirage : la carte ne touche pas au hasard du monde.
- Les effets ne changent pas : la tournée (prix, chopes, relations, fait « don »), la danse (deux heures, une
  partenaire ou un partenaire), « Rentrer tôt » (rien).
- Une correction en passant : la bière de la tournée est désormais comptée comme bue, comme au comptoir. Avant, elle
  sortait du tonneau sans être comptée, et le bilan matière du monde perdait 48 à 60 chopes en 2 ans. Ce registre ne
  sert qu'aux contrôles : rien ne change dans le jeu.

**Formules.**

- Fenêtre des faits : du jour de la fête − 27 au jour de la fête (`factDays` = 28, une saison). La tournée de la fête
  d'avant, offerte 28 jours plus tôt, n'en fait donc pas partie.
- Tour de l'année : `tour = (année − 1247) mod 3` ; la scène est `scènes[saison][tour]`, de même pour « Rentrer tôt »,
  la danse et le vœu. Exemple : la fête du printemps 1248 prend le tour 1, celle de 1249 le tour 2, celle de 1250 le
  tour 0.
- Deuil : âge au décès ≥ `mournAge` (14).
- Saison d'un fait : celle de son jour (« au printemps », « en été », « en automne », « en hiver »), ou « aujourd'hui
  même » s'il date du jour de la fête.

**Leviers** (`MOMENTS.feast`, `src/engine/moments.ts`) :

- `factDays` (28) : plus court, la fête oublie le début de la saison ; plus long, elle reparle de la saison d'avant.
- `mournAge` (14) : en dessous, un décès n'est pas porté à la fête.
- Les textes sont dans `FEAST`, à côté. On peut en ajouter pour chaque saison : le tour suit leur nombre.

**Mesure** (`redites.mts` et `fetes20.mts`, hors dépôt ; 2 ans au pilote, graines 42, 7 et 11) :

| sur 2 ans | avant (story 019) | après (story 020) |
|---|---|---|
| cartes relues mot pour mot | 3 / 3 / 5 | 0 / 0 / 1 (une aumône) |
| … dont la fête | 3 / 3 / 4 | 0 / 0 / 0 |
| dénouements relus mot pour mot | 6 / 5 / 7 | 1 / 2 / 1 |
| … dont la fête | 5 / 3 / 6 | 0 / 0 / 0 |
| bourse du joueur à la fin | 2121 / 1809 / 2031 d | identique |
| bilan matière du monde | bière −60 / −48 / −48 | juste |

La bourse est la même au denier près : à choix égaux, le monde suit le même cours qu'avant.

**Playtest (13/12/2026, téléphone 390 × 844).** Profil méthodique. Les parties ont été préparées au pilote (graine
42), puis chargées dans le jeu construit :

- Fête de l'Été 1247 : le grand feu de la Saint-Jean, le deuil d'Ermengarde Vasseur, et l'aubergiste Mathilde
  Ancelin qui trinque à Aélis. Au printemps, Aélis lui avait rendu les 30 d qu'un chef de bande lui avait extorqués :
  le Journal le montre. « Danser et chanter » : « autour du feu », avec Clément Ancelin. Journal → Affaires garde le
  choix et son dénouement. Après un rechargement, la carte ne revient pas.
- Fête du Printemps 1248 : le grand froid, que l'en-tête affiche aussi, et Bertrand qui trinque. « Payer une
  tournée » : 12 chopes, 36 d, « et aux semailles ».
- Aucune erreur dans la console. Un constat mineur (gravité 4) : pendant la fête d'été, une épidémie était en cours
  (l'en-tête l'affiche), mais la carte parle du deuil, qui passe avant. C'est la règle d'un seul fait ; voir les
  risques.

## v1.6 — Le récit de la semaine sans redites (13/12/2026)

**Pourquoi.** Après la story 020, les cartes ne se répètent presque plus. Le texte que le joueur lit le plus souvent
est alors le récit de « Vivre une semaine » : la bourse, les heures, puis au plus trois « faits marquants ». J'ai
mesuré ce récit tel qu'il s'affiche (`recit.mts` et `recit2.mts`, hors dépôt ; 2 ans au pilote, graines 42, 7 et 11).
Deux phrases de routine y prenaient la place des vrais faits :

| sur 2 ans, avant la story 021 | graine 42 | graine 7 | graine 11 |
|---|---|---|---|
| récits de semaine | 63 | 69 | 62 |
| « Perrine Fournier se dit satisfaite du travail d'Aélis Garnier au Fournil de Perrine. » | 29 | 25 | 25 |
| « Prime de contremaître : # d sur les bénéfices du Fournil de Perrine. » | 22 | 21 | 20 |
| phrases d'annonce de tournoi (deux à quatre à chaque fête de saison) | 17 | 18 | 20 |
| semaines aux mêmes faits qu'une semaine d'avant (chiffres à part) | 14 | 11 | 10 |

La louange du patron vient de la revue de chaque lundi, dès que le joueur a fait ses heures : c'est l'état normal
d'un bon ouvrier, pas une nouvelle. Elle parlait aussi du joueur à la troisième personne, avec son nom complet.

**Règles.** Le récit garde la même forme : la bourse, les heures, la place, puis les faits marquants (importance 2
ou plus, nés pendant la semaine, dont le joueur est acteur ou cible ou qu'il connaît ; trois au plus, les derniers,
une fois chacun). Trois faits changent de traitement :

1. **La satisfaction du patron** ne se dit qu'à la première bonne semaine d'une place, et à la première après un
   avertissement. Elle tutoie le joueur : « Perrine Fournier se dit satisfaite de ton travail au Fournil de
   Perrine. », puis « … est de nouveau satisfaite de ton travail … ». Les autres lundis, elle ne prend pas de place.
2. **La prime de contremaître** n'est plus un fait : elle rejoint la ligne du travail, « 48 h de travail
   (contremaître au Fournil de Perrine), et 7 d de prime. ». Sans heure dans la semaine : « Prime de contremaître :
   7 d. ». La part d'un butin de bande reste un fait.
3. **Les tournois annoncés ensemble** tiennent en une phrase qui nomme chaque ville et sa bourse : « Trois tournois
   sont annoncés pour dans neuf jours, au matin : à Valcendre (80 d au vainqueur), à Hautepierre (65 d) et à
   Port-Morin (18 d) ; inscription : 10 d. ». Le délai est compté au jour du récit (« dans sept jours »,
   « demain »). Un tournoi annoncé seul garde sa phrase.

Et une retouche : quand la place vient de changer, le récit ne la nomme plus deux fois (« 41 h de travail, et 4 d de
prime. Nouvelle place : contremaître au Fournil de Perrine. »).

- Le journal des faits ne change pas : la louange et la prime y restent, la réputation « Travailleur » les compte
  toujours, et un habitant qui les apprend s'en souvient comme avant.
- Les faits tus ou redits par le récit ne sont pas notifiés une seconde fois.
- Le récit ne tire aucun dé : à choix égaux, le monde suit le même cours qu'avant.
- Pour le savoir sans relire le texte, la revue du lundi note dans le fait le rang de la bonne semaine et
  l'avertissement qui la précède, la prime son montant, et l'annonce son tournoi. Une sauvegarde plus ancienne n'a
  pas ces notes : sa louange compte comme ordinaire, sa prime se lit dans le texte, et ses annonces gardent leur
  phrase.

**Formules.** Aucune nouvelle. La louange est une nouvelle si `rang = 1` ou `avertissements avant > 0` ;
`prime de la semaine = somme des primes de contremaître de la semaine` ; jours d'un tournoi = jour du tournoi − jour
du récit (0 : « aujourd'hui », 1 : « demain », sinon en toutes lettres jusqu'à neuf).

**Leviers.** Aucun nouveau. Le nombre de faits montrés (3) n'a pas changé.

**Mesure** (`recit2.mts` et `caches.mts`, hors dépôt ; 2 ans au pilote, graines 42, 7 et 11) :

| sur 2 ans | avant (story 020) | après (story 021) |
|---|---|---|
| « … se dit satisfaite … » dans le récit | 29 / 25 / 25 | 1 / 1 / 1 |
| phrase « Prime de contremaître » parmi les faits | 22 / 21 / 20 | 0 / 0 / 0 (la prime est dans la ligne du travail) |
| phrases de tournoi | 17 / 18 / 20 | 9 / 9 / 9 |
| phrases de faits relues (chiffres à part) | 65 / 69 / 66 | 10 / 20 / 21 |
| semaines aux mêmes faits qu'une semaine d'avant | 14 / 11 / 10 | 3 / 2 / 2 |
| faits d'importance 3 ou plus montrés | 9 / 9 / 12 | 13 / 12 / 14 |
| semaines sans fait marquant | 23 / 31 / 20 | 35 / 39 / 26 |
| longueur moyenne du récit | 316 / 311 / 391 signes | 253 / 260 / 336 |
| bourse finale, hasard, nombre de faits du monde | — | identiques |

Les faits importants que la routine poussait hors des trois montrés reviennent : une déclaration de guerre, la prise
de Clairmarché, un débiteur du joueur qui fait défaut, la maladie du joueur. En contrepartie, plus de semaines
n'ont aucun fait marquant : la routine les remplissait. Une semaine calme se lit désormais comme telle.

**Playtest (13/12/2026, téléphone 390 × 844).** Profil méthodique, puis pressé. Partie préparée au pilote (graine
42, semaine 17), chargée dans le jeu construit, sept semaines vécues :

- Semaine ordinaire : « 48 h de travail (maître au Fournil de Perrine). Faits marquants : Le Fournil de Perrine
  réduit ses salaires… ». La louange n'apparaît ni dans le récit ni en notification.
- Promotion : « 41 h de travail (contremaître au Fournil de Perrine), et 4 d de prime. Nouvelle place : contremaître
  au Fournil de Perrine. Faits marquants : Perrine Fournier élève Aélis Garnier… ». La place était nommée trois fois
  (constat de gravité 4) : corrigé, puis revu dans le jeu reconstruit.
- Fête de l'Hiver : « Deux tournois sont annoncés pour dans neuf jours, au matin : à Valcendre (43 d au vainqueur)
  et à Hautepierre (32 d) ; inscription : 10 d. ».
- Après un rechargement, la réputation « Travailleuse » est toujours là. Aucune erreur dans la console.

## v1.7 — Les chapitres sur la carte des affaires (19/12/2026)

**Pourquoi.** Stéphane a accepté le 19/12/2026 de créer la story 022 prévue au découpage. Deux sortes de cartes
coexistent dans le jeu. La carte des affaires arrive par le bas sur téléphone, et chaque choix y dit son prix sur
une seconde ligne (règle 3). La fenêtre des chapitres (story 008) est centrée : on y lit trois boutons nus, comme
« Le cacher et ne rien dire », sans savoir ce qu'il en coûte. Le chapitre est pourtant la décision la plus lourde
de la partie : il oriente l'histoire de « de Nulle-Part », et le dernier peut fâcher le chef d'une maison.

**Règles.**

1. Un chapitre s'ouvre sur **la même carte** qu'une affaire, avec le même composant : par le bas sur téléphone,
   centrée sur ordinateur. Sa ligne du haut reste « Ton histoire · chapitre N sur 4 ».
2. Chaque choix des quatre chapitres a **sa seconde ligne** : ce qu'il coûte ou rapporte (deniers, une personne
   qui s'en souviendra, ce que pensera la localité). Ce qui reste caché se dit comme incertain (« il se peut
   que… »). Un choix impossible dit pourquoi à la place.
3. « Plus tard » et Échap mettent le chapitre de côté comme avant, et Journal → Ton histoire le rouvre.
4. **Rien d'autre ne change** : les choix ont les mêmes effets, et la simulation suit le même cours.
5. **Les initiatives des habitants** (phase 6, `src/engine/approaches.ts`) restent hors carte. Elles se règlent
   sans choix du joueur, et elles n'arrivent toujours pas au pilote : 0 en 2 ans sur les graines 42, 7 et 11,
   mesuré à nouveau le 19/12/2026 (`appr.ts`, hors dépôt ; le même compteur voit bien les 104 louanges du patron).
   En faire des cartes demanderait d'abord une source assez fréquente, comme pour « Le fils perdu ».

**Les secondes lignes**, valeurs des constantes de `src/engine/story.ts` :

| chapitre | choix | seconde ligne |
|---|---|---|
| Le médaillon | Lui demander ce qu'elle sait | Elle t'en saura gré ; tu sauras peut-être d'où tu viens. |
| | Le cacher et ne rien dire | Rien ne change pour l'instant : le secret reste le tien. |
| | Le vendre au marchand (30 d) | 30 d tout de suite ; le médaillon ne sera plus à toi. |
| L'homme qui pose des questions | Aller à sa rencontre | Il saura qui tu es, et s'en souviendra. |
| | Le laisser chercher | Rien à payer ; il repartira sans réponse. |
| | Payer un gamin pour le suivre (5 d) | 5 d ; tu sauras peut-être ce qu'il cherche, sans te montrer. |
| La lettre de l'hospice | Répondre et demander à être reçu | Le chef de la maison apprendra ton nom, et t'en saura gré. |
| | Brûler la lettre | Tu ne dois rien à personne ; la maison n'en saura pas plus. |
| | Envoyer quelques deniers à l'hospice (10 d) | 10 d ; on parlera de toi avec reconnaissance dans la ville de la maison. |
| Le sang de Nulle-Part | Être reconnu par la maison | Le chef de la maison devient un allié ; chez toi, on te regardera autrement. |
| | Garder ton nom : de Nulle-Part | Chez toi, on admirera que tu ne doives rien à personne. |
| | Réclamer ta part d'héritage (N d) | N d tout de suite ; le chef de la maison ne te le pardonnera pas de sitôt. |

**Critère de taille.** Comme une affaire (règle 3), la carte tient sur un écran de téléphone de 390 × 844 sans
défiler, pour le plus long des quatre chapitres.

## v1.8 — Les habitants viennent te trouver (19/12/2026)

**Pourquoi.** Stéphane a répondu « Oui fais la fiche » à la question « Je fais une fiche pour que les habitants viennent
te trouver plus souvent, en cartes ? ». Deux mesures du 19/12/2026 cadrent la réponse.

- **Les initiatives de la phase 6 ne se déclenchent jamais au pilote** : 0 en 2 ans sur trois graines. Elles visent un
  joueur en peine : affamé sans pain, débiteur en retard, détesté, amoureux, sans place, ou seul le soir. Or le
  joueur du pilote mange, travaille et voit du monde. Sur un an (`cond.ts`, hors dépôt), il a faim 1 à 46 heures,
  manque de compagnie 8 heures, n'a ni ennemi ni dette en retard. En revanche, un habitant qui l'apprécie
  (affinité ≥ 25) est près de lui 944 à 1 350 heures éveillées, et quelqu'un de libre le soir 1 072 à 1 121 heures.
- **Les cartes ne manquent pas, leur ton si** (`measure2.mts`, 2 ans au pilote) : 1,34 à 1,53 décision par
  semaine, 9 à 13 % de semaines sans décision, au plus 3 ou 4 dans une semaine. Mais toutes naissent d'un ennui :
  dette, malade, incendie, querelle, aumône. Personne ne vient te trouver juste parce qu'il t'apprécie.

La réponse : deux petites affaires nées de l'amitié, dans le même cadre que les autres (§ v1.1 : une chance par
jour, au plus 2 par semaine, une personne pas plus d'une fois en 14 jours, la sorte la moins récente d'abord). Elles
ne s'ajoutent pas au plafond : elles prennent la place de cartes plus sombres. Les initiatives de la phase 6
restent telles quelles, pour le joueur en peine.

**Règles.**

1. **Une invitation** (`invitation`). Un habitant de ta localité t'apprécie (affinité ≥ 25), n'est ni de ta famille
   ni ton conjoint, et l'auberge a de la bière. Il vient à 18 h ; on répond jusqu'à 22 h.
   - *Trinquer avec lui* : une heure à l'auberge. Ta chope au prix du comptoir ; il paie la sienne (il n'invite que s'il a de quoi payer sa chope).
     Vous vous appréciez un peu plus (+4 d'affinité, +2 de confiance, de part et d'autre), et la compagnie te
     fait du bien (+20).
   - *Payer les deux chopes* : la même heure, deux chopes. Lui t'en sait plus gré (+7, +3).
   - *Pas ce soir* : rien ne change ; il haussera les épaules.
2. **Un tour de main** (`lecon`). Un habitant qui t'apprécie (affinité ≥ 25) te dépasse d'au moins 25 points dans une
   compétence (la plus grande avance). Il vient à 17 h ; on répond jusqu'au lendemain soir.
   - *Apprendre* : deux heures. La compétence progresse comme en quatre heures de travail (16 points d'expérience,
     modulés par l'intelligence et les atouts, comme toute pratique).
   - *Échanger vos savoirs* : trois heures, si tu le dépasses d'au moins 15 points dans une autre compétence. Chacun
     apprend de l'autre, et vous vous appréciez un peu plus (+5, +3). Sinon, ce choix dit pourquoi il est fermé.
   - *Décliner* : rien ne change.
3. Les deux sortes reviennent au plus une fois en 10 jours (l'invitation) et en 14 jours (le tour de main).
4. Rien n'est créé de rien : la bière vient du stock de l'auberge et se compte comme bue, les deniers passent
   d'une bourse à l'autre, l'expérience passe par `gainXp`.
5. Les textes tournent (deux à quatre par sorte), comme pour les autres cartes (story 017).

**Réglages** (`MOMENTS.invite`, `MOMENTS.lesson`, `src/engine/moments.ts`) : affinité 25, compagnie +20, une heure ;
écart 25, écart pour échanger 15, 16 points d'expérience, deux heures, trois heures pour l'échange ; délais de retour
10 et 14 jours.

**Critères d'acceptation** (story 023). Au pilote, 2 ans, graines 42, 7 et 11 :
- chaque graine voit au moins 3 invitations et au moins 1 tour de main ;
- les décisions par semaine restent entre 1,2 et 1,8, et la pire semaine ne dépasse pas 4 décisions ;
- intégrité exacte (argent et objets), et moins de 40 ms par jour simulé (graine 7, mesure seule).

## v1.9 — On vient te trouver à l'atelier (19/12/2026)

**Le constat.** Le joueur passe sa vie à l'atelier : au pilote, 2 ans sur les graines 42, 7 et 11, il travaille au
fournil toutes les semaines, d'apprenti à contremaître, et finit à 100 en artisanat (mesure du 19/12/2026,
`semaines par place` : 66 semaines sur 66 dans un fournil). Pourtant, aucune carte ne naît de son métier : on ne
vient jamais lui demander son ouvrage, et ce qu'il sait ne sert à personne d'autre.

La réponse : deux petites affaires nées de l'atelier, dans le même cadre que les autres (§ v1.1). L'atelier est
celui où tu as une place, ou une affaire à toi, dans ta localité.

**Règles.**

1. **Une commande** (`commande`). Un habitant qui te connaît bien et t'apprécie (affinité ≥ 10) vient te demander
   quatre pièces de ce que produit ton atelier (pain au fournil, outils à la forge, grain à la ferme…). L'atelier
   doit les avoir en stock, et l'habitant de quoi les payer, plus ta part. Ni ta famille, ni ton conjoint, ni le
   patron de l'atelier. Il vient à 9 h ; on répond jusqu'à 22 h.
   - *Soigner l'ouvrage* : trois heures de travail à l'atelier, payées comme d'habitude. Il achète les quatre pièces
     au prix du comptoir (l'argent va à la caisse) et te laisse ta part : un quart du prix, au moins 2 d. Il t'en
     sait gré (+6 d'affinité, +3 de confiance) ; le patron, s'il n'est pas toi, aussi (+2, +2). Fermé, avec la
     raison, si l'atelier ne peut pas te faire travailler (fermé, plus de quoi payer, stocks pleins).
   - *Le servir au comptoir* : dix minutes. Il achète les quatre pièces, sans part pour toi (+2, +1).
   - *Pas le temps* : il ira voir ailleurs (−1 d'affinité).
2. **Un apprenti d'un jour** (`apprenti`). Ta compétence de métier atteint 40. Un jeune de ta localité (12 à 19 ans,
   pas de ta famille, sans place dans ton atelier) en sait au moins 30 points de moins. Son père ou sa mère, qui
   t'apprécie (≥ 15), te demande de le prendre avec toi ; à défaut, le jeune lui-même, dès qu'il te connaît (≥ 5 :
   à 15, la graine 11 n'en voyait aucun en 2 ans, mesure du 19/12/2026). Il vient à
   13 h ; on répond jusqu'au lendemain soir.
   - *Le prendre avec toi* : trois heures de travail à l'atelier, payées comme d'habitude ; le jeune reste à tes
     côtés et gagne 24 points d'expérience dans ton métier. Il t'en sait gré (+6, +3), son parent aussi (+5, +3), et
     tu gagnes 4 points en gestion. Fermé, avec la raison, si l'atelier ne peut pas te faire travailler.
   - *Lui montrer les gestes* : une heure, sans travailler. Le jeune gagne 8 points (+3, +1).
   - *Pas aujourd'hui* : rien ne change.
3. Les deux sortes reviennent au plus une fois en 10 jours (la commande) et en 14 jours (l'apprenti).
4. Rien n'est créé de rien : les pièces sortent du stock de l'atelier et passent chez l'acheteur, les deniers vont
   d'une bourse à une caisse ou à une autre bourse, le travail passe par « Travailler », l'expérience par `gainXp`.
5. Les textes tournent (trois variantes pour la commande, deux pour l'apprenti).

**Réglages** (`MOMENTS.order`, `MOMENTS.apprentice`, `src/engine/moments.ts`) : affinité 10, quatre pièces, part
d'un quart (au moins 2 d), trois heures, +6/+3 ; compétence 40, écart 30, âge 12 à 19, affinité du parent 15, du jeune venu seul 5,
24 et 8 points d'expérience, 4 points de gestion ; délais de retour 10 et 14 jours.

**Mesure** (19/12/2026, pilote, 2 ans, graines 42 / 7 / 11) : commandes 4 / 4 / 3, apprentis 1 / 3 / 1 ; décisions
par semaine 1,31 / 1,53 / 1,56 (1,47 / 1,41 / 1,44 avant) ; pire semaine 3 / 3 / 4 ; intégrité 0 ; 25,1 ms par jour
(graine 7 seule). En 2 ans, il n'y a qu'environ 35 occasions de carte, partagées à tour de rôle entre une vingtaine
de sortes : chaque sorte nouvelle en prend 2 à 4, au détriment des autres. Ajouter des sortes varie les semaines, mais
n'en rend aucune plus fréquente.

**Critères d'acceptation** (story 024). Au pilote, 2 ans, graines 42, 7 et 11 :
- chaque graine voit au moins 3 commandes et au moins 1 apprenti ;
- les décisions par semaine restent entre 1,2 et 1,8, et la pire semaine ne dépasse pas 4 décisions ;
- intégrité exacte (argent et objets), et moins de 40 ms par jour simulé (graine 7, mesure seule).

## Risques et questions ouvertes

- **Remplacer ou compléter la phase 7 ?** Je propose de remplacer : les 5 requêtes deviennent des premières étapes
  d'affaires. *Décision de Stéphane.*
- **Fréquence** : si les faits sources sont rares (les défauts de paiement le sont), une affaire comme La dette peut
  ne jamais apparaître dans une partie. Il faudra mesurer par simulation avant d'écrire les textes, et prévoir
  plusieurs sources par affaire.
- **Textes** : chaque étape demande 3 à 6 variantes pour ne pas lasser. C'est le vrai coût de production. Les
  dialogues par IA pourraient le réduire plus tard. Depuis la v1.2, chaque sorte fait tourner ses textes : deux
  cartes de même sorte ne se suivent jamais avec les mêmes mots. Les dés en ont quatre, les autres sortes deux au
  plus ; ce sont les prochaines à enrichir si un playtest les trouve répétitives.
- **Présents et pilote** : le pilote achète du bois quand le sac est vide. Dès 4 fagots, il les revend tous sauf
  un, comme un habitant (lu dans `npc.ts`, pas observé en jeu). Un présent en fagots peut donc repartir au marché
  à la prochaine semaine vécue au pilote. C'est un détail (gravité 4) ; on le laisse tant qu'aucun joueur ne s'en
  plaint.
- **Accords** : tous les textes s'accordent au sexe du joueur, du donneur et de la cible. Les playtests ont relevé
  ce défaut plusieurs fois (C2, C119, C3).
- **Performance** : la naissance des affaires se calcule une fois par jour, sur les événements du jour, pas à chaque
  heure.
- **Ce qui relève d'autres fiches** : les montants (parts, primes, rachats) relèvent de l'équilibrage économique et
  seront mesurés par simulation avant livraison, selon la règle du cycle.
- **Le froid revient chaque hiver (v1.3)** : il y a matière à « Un foyer sans feu » tous les jours d'hiver, avec 6
  à 8 habitants transis par partie. Un habitant n'achète du bois que s'il lui reste 12 d de plus que son prix
  (`npc.ts`) : les plus pauvres gèlent tout l'hiver alors que le marché en vend. La carte est tenue par son délai (10
  jours) et le plafond : 2 à 4 cartes en 2 ans. Si un playtest la trouve trop fréquente, on allonge le délai. Si
  l'on trouve que les voisins gèlent trop, c'est la règle d'achat des habitants qu'il faut revoir, et cela relève
  de l'économie.
- **Les champs dépendent d'une ferme (v1.3)** : Valcendre n'en a qu'une (graine 42 : la ferme des Lebrun). Si son
  fermier est de ta famille, t'est hostile, ou si tu y travailles déjà, la carte ne naît pas. Sans sécheresse ni
  belle récolte en 2 ans (graine 7), elle ne naît pas non plus.
- **Les gages d'un débutant aux champs (v1.3)** : 2 d de l'heure, soit 12 d pour 6 heures. C'est la paie ordinaire
  d'un novice dans cette ferme (`dayWageOffer`), pas un choix de la carte. Un joueur peut trouver qu'une journée de
  travail rapporte à peine plus que les 10 d qu'il donnerait d'un geste. Une prime de saison changerait l'économie
  du travail : *décision de Stéphane*, à mesurer d'abord.
- **Le guet et les bandes (v1.4)** : les gardes patrouillent la place et la halle, où les chefs de bande ne passent
  guère. Ils restent recherchés, et leur prime monte jusqu'à 300 d. Pour que les plaintes portent plus souvent, il
  faudrait revoir la ronde du guet, ce qui relève de la justice et se mesure d'abord : *décision de Stéphane*.
- **Le racket ne compte pas dans l'agitation (v1.4)** : `computeUnrest` (`nobility.ts`) compte les rackets qui ont un
  lieu dans la localité. Le fait de racket n'en a pas, donc il ne pèse jamais. Lui en donner un ajouterait 1,5 point
  d'agitation par racket des 28 derniers jours, soit 7 à 15 rackets par an à Valcendre. C'est un changement
  d'équilibre, à mesurer d'abord : *décision de Stéphane*. La story 019 ne l'a pas fait.
- **La fête ne dit qu'un fait (v1.5)** : un deuil, des noces ou une naissance passent avant un aléa, même en cours.
  Au playtest, une épidémie en cours n'a pas été dite, parce qu'un deuil passait avant. Si un joueur le trouve
  étrange, on peut faire passer un aléa en cours avant les faits passés. La carte gagnerait une phrase dans les
  rares fêtes qui ont les deux.
- **Le bilan matière (v1.5)** : la tournée de la fête tirait ses chopes du tonneau sans les compter comme bues. Elle
  les compte depuis la story 020 ; le bilan de 2 ans au pilote est juste sur trois graines. Les autres cartes passent
  par les échanges du moteur (`transferItem`, `trade`) et n'avaient pas ce défaut.
- **Des semaines sans fait (v1.6)** : sans la routine, 26 à 39 récits sur 62 à 69 n'ont aucun fait marquant en 2 ans
  (20 à 31 avant). Le récit est plus court, mais une semaine calme ne dit rien du monde. Si un joueur trouve ces
  semaines vides, on pourrait y dire un fait de la localité qu'il a appris, ou ce que devient un proche. Il faut
  mesurer d'abord : ce serait un nouveau texte qui revient chaque semaine.
- **Le journal garde la routine (v1.6)** : « Ma vie » listait encore chaque louange et chaque prime (un tiers de ses
  lignes). *Traité au cycle du 13/12/2026* : le journal les regroupe en une ligne par affaire (et par ouvrier, pour un
  patron), avec le compte et la date de la première ; le journal du moteur ne change pas (README).
