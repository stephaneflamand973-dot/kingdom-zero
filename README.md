# KINGDOM ZERO — Phase 15 (en cours)

Simulation de vie médiévale / RPG sandbox systémique. Le **pays de Valcendre** vit sans le joueur :
six localités reliées par des routes, environ 90 habitants qui travaillent, achètent, mangent, se lient
d’amitié, se disputent, s’endettent, déménagent, montent des caravanes, perdent leur emploi, volent,
tombent malades, meurent et sont remplacés par des migrants. Le joueur arrive **sans un denier**.

## Lancer le jeu

```bash
npm install
```
```bash
npm run dev
```
Puis ouvrir http://localhost:5173 (navigateur de bureau ou mobile).

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm test` | 784 tests automatisés (scénarios A–G, phases 2 à 15, affaires, invariants, fuzz) |
| `node scripts/check-sound.cjs` | vérifie dans un vrai navigateur (Playwright) que le son est produit, se coupe et revient |
| `npx vite-node scripts/generations.ts 1792 42` | 16 ans simulés : population, couples, naissances, majorités |
| `npm run build` | vérification TypeScript stricte + build de production dans `dist/` |
| `npm run demo` | partie scriptée de bout en bout, affichée dans le terminal |
| `npm run sim -- 224 42` | simulation headless : 224 jours, graine 42, bilan économique |
| `npx vite-node scripts/chronicle.ts 224 42 loan default seizure sale` | chronique complète des événements choisis |

Aucune clé API, aucun service externe : tout tourne localement (polices embarquées via `@fontsource`).

## Architecture

```
src/engine/        moteur pur TypeScript — aucune dépendance à React, testable seul
  types.ts         modèles de données (état 100 % JSON sérialisable)
  kernel.ts        noyau : le temps qui passe (advanceTime), la mort (killCharacter), finish/guard des
                   actions, le repas ; sim.ts et playerPower.ts s'y branchent au chargement
  rng.ts           PRNG déterministe (mulberry32), état sauvegardé dans GameState
  time.ts          calendrier : heures, jours, semaines, saisons (28 j), années
  data.ts          tables de règles : biens, recettes, compétences, traits
  world.ts         génération du village (lieux, établissements, habitants, liens)
  sim.ts           boucle temporelle : tick horaire, tick quotidien, mort, migration
  npc.ts           IA des PNJ : besoins → scores d’utilité → action réelle
  economy.ts       prix offre/demande, transactions atomiques, production, salaires, embauche
  social.ts        relations asymétriques, interactions, rumeurs, réputation
  crime.ts         vol, détection par témoins, amendes
  skills.ts        apprentissage par la pratique (rendements décroissants)
  player.ts        actions du joueur, toutes validées par les règles
  narrative.ts     textes générés uniquement à partir de l’état
  events.ts        journal des faits (témoins, causes, connaissance)
  save.ts          sauvegarde versionnée + somme de contrôle + migrations
  invariants.ts    contrôles d’intégrité, bilans monétaire et matière
  finance.ts       prêts, échéances hebdomadaires, défaut, saisie de biens et d’entreprise (phase 2)
  contracts.ts     place salariée du joueur, tableau des commandes (phase 2)
  society.ts       ambitions des PNJ, rachat d’entreprise, mobilité, vengeance, fêtes, réputation (phase 2)
  trade.ts         caravanes marchandes, charge portée, mémoire des prix des marchands (phase 3)
  property.ts      logements : location, achat, coffre, loyers, expulsion (phase 3)
  enterprise.ts    rachat et gestion d’entreprise par le joueur, fondations (phase 3)
  territory.ts     prospérité des localités, relevés hebdomadaires, déménagements (phase 3)
  orgs.ts          organisations : maisons, guilde, bande ; rôles, succession, dissolution (phase 4)
  combat.ts        combat au tour par tour, blessures, issue mortelle ou non (phase 4)
  gangs.ts         brigandage : recrutement secret, embuscades, racket, saccage, recel (phase 4)
  justice.ts       avis de recherche, primes, arrestations, prison (phase 4)
  nobility.ts      tribut, garnison, impôts, grogne, révoltes, diplomatie, guerre, complots (phase 4)
  playerPower.ts   embuscades et arrestations du joueur, requêtes au seigneur, patrouilles ; cour, mariage,
                   vie au jour le jour (phases 4 et 5) ; le récit de la semaine sans redites (story 021)
  family.ts        anniversaires, cour, mariage, naissances, enfance, succession, tutelle, domesticité,
                   lignée du joueur (phase 5) ; dons aux hospices (phase 6)
  incidents.ts     aléas : sécheresse, belle récolte, grand froid, épidémie, incendie, foire ;
                   commerce et convois de grain physiques, gérance des affaires sans maître (phase 6)
  approaches.ts    initiatives des PNJ envers le joueur (phase 6)
  quests.ts        requêtes nées de la simulation, rangs sociaux, chronique de la lignée (phase 7)
  career.ts        carrière : apprentissage, grades, promotions, augmentation (phase 8)
  perks.ts         atouts de départ choisis à la création du personnage (phase 9)
  gear.ts          armes et armures forgées, usure, réparation ; train de vie (phase 10)
  warband.ts       bande du joueur, embuscades de caravanes, hommes d'armes, batailles (phase 11)
  fief.ts          gouverner son fief : impôt, aménagements, audiences ; chantiers des seigneurs (phase 12)
  tourney.ts       tournois de saison, assauts courtois du joueur (phase 12)
  mastery.ts       savoir-faire : effets des compétences du propriétaire, commandement (phase 14)
  affaires.ts      affaires en cartes de décision : naissance, étapes, délais ; La dette (stories 013 à 015)
  moments.ts       petites affaires : 19 cartes à une étape nées des faits du jour, des aléas et du racket ; la fête qui raconte la saison (stories 016, 018 à 020)
  echos.ts         échos : un choix revient des semaines plus tard, en présent ou en rancune (story 017)
src/ui/            interface React (carte SVG, panneaux, dialogues, sauvegarde)
  audio.ts         ambiance sonore procédurale (Web Audio, aucun fichier)
  a11y.ts, prefs.ts  fenêtres accessibles (focus, Échap), préférences (son, texte, mouvement, contraste)
  Toasts.tsx, HelpModal.tsx, ErrorBoundary.tsx  notifications, aide et options, filet anti-plantage
tests/             Vitest
scripts/           demo et simulation headless
```

**Temps.** Chaque action consomme des minutes ; le monde est résolu à chaque frontière d’heure
franchie (`processedHours` empêche tout double calcul). Une action de 10 minutes qui ne franchit
pas d’heure ne déclenche aucune simulation ; 24 × 1 h, 1 × 24 h et 144 × 10 min donnent un état
identique (testé). La simulation est suspendue quand le jeu est fermé.

**Économie fermée.** L’argent n’est jamais créé par un échange : il circule entre bourses et caisses.
Les biens ne naissent que par les recettes (ferme → grain, bois → fagots, mine → fer, fournil :
2 grain + 1 bois → 10 pains, auberge : grain → bière, forge : fer + bois → outil) et disparaissent par
la consommation, l’usure des outils et le pourrissement. Seuls les migrants apportent de l’argent
de l’extérieur, et c’est comptabilisé dans le grand livre. Le bilan est vérifié à 0 près.

**IA des PNJ.** Chaque heure, un PNJ évalue faim, énergie, vie sociale, emploi, argent, saison ;
note les actions faisables (dormir, travailler, acheter du pain ou du grain, du bois de chauffe,
vendre son surplus, chercher un emploi, ramasser du bois mort, aller à la taverne, mendier, voler…)
et exécute la meilleure. L’activité affichée (« Achète 3 pains au Fournil (4 d) ») est la trace de
cette décision, jamais un texte décoratif. Les propriétaires gèrent chaque matin : remboursement des
salaires dus, approvisionnement auprès des autres entreprises, rémunération, embauche/licenciement.

**Connaissance imparfaite.** Un événement n’est connu que de ses témoins ; il circule ensuite par
les conversations de taverne (rumeurs) et modifie l’opinion de ceux qui l’apprennent. Un vol non
repéré est connu du propriétaire comme « marchandise disparue » sans coupable ; le fait réel n’est
visible que dans la Chronique omnisciente (vue de débogage).

## Phase 2 — profondeur sociale

**Endettement.** Les PNJ empruntent à ceux qui ont de l'argent : un patron dont la caisse ne paie plus
ses ouvriers, un affamé sans le sou auprès d'un ami. Le taux dépend du prêteur (avare, généreux,
ambitieux) et de la relation (un ami prête presque sans intérêt). Les échéances sont prélevées chaque
semaine sur la bourse, puis sur la caisse de l'entreprise du débiteur. Deux échéances manquées valent
défaut : le créancier saisit l'argent, les biens, puis l'entreprise si la dette reste lourde. Le débiteur
ruiné peut garder rancune. Le joueur peut emprunter, prêter (et saisir à son tour) et rembourser.

**Contrats.** Après quelques journées de travail, un patron qui te connaît peut t'offrir une place :
salaire garanti, revu à la hausse avec ta compétence, 24 h par semaine au minimum. Chaque lundi, le
patron fait le bilan : éloge (qui se répand), avertissement, puis renvoi. Les entreprises en pénurie
affichent des **commandes** au tableau de la Place du Puits ; livrer à temps rapporte un bon prix, un
impayé devient une reconnaissance de dette, une commande non livrée coûte la confiance du client.
Le marchand honore lui-même les commandes qu'il peut servir.

**Ambitions des PNJ.** Chaque habitant poursuit un but : posséder un commerce (il épargne, se prive de
bière, rachète une affaire à vendre, emprunte le complément), faire fortune, trouver une place mieux
payée (il démissionne quand un établissement qui embauche paie mieux), ou se venger. Un rancunier,
un colérique ou un malhonnête humilié se venge en calomniant sa cible à la taverne ; la calomnie
circule comme une rumeur, mais ceux qui apprécient la cible n'y croient pas et se méfient du calomniateur.

**Personnalités.** Quatre nouveaux traits : rancunier (les rancunes s'apaisent à peine), loyal (ne change
pas de place, tolère plus d'impayés), bavard (colporte deux fois plus), prudent (prête peu, n'emprunte
qu'en dernier recours).

**Vie sociale.** Le premier jour de chaque saison, la fête au Sanglier Gris : l'intendance paie la
bière si le trésor le permet, tout le village s'y rend, les liens se resserrent. Les amitiés et les
rivalités naissent des soirées et sont consignées au journal.

**Réputation par catégories.** Voleur, mauvais payeur, querelleur, calomnié, parole non tenue, généreux,
bon payeur, travailleur : chaque étiquette indique combien d'habitants le savent réellement.

Exemples tirés de la simulation sans le joueur : avec la graine 42, Bertrand emprunte 104 d à Perrine
pour renflouer sa halle, ne rembourse pas, et Perrine saisit la Halle du Marché à l'automne. Avec la
graine 3, Isabeau, ambitieuse, rachète le Bois de la Combe à Renaud, en difficulté, pour 318 d.
Ces trajectoires dépendent de la graine : la plupart des parties n'en voient qu'une ou deux par an.

Format de sauvegarde v2 ; les sauvegardes v1 sont migrées automatiquement (testé).

## Phase 3 — économie et territoires

**Trois localités.** Valcendre (carrefour), Saint-Aubin-sur-Loue (bourg agricole : blé abondant, ni fer
ni forge) et Hautepierre (bourg minier : fer riche, grande forge, terrasses pauvres). Chacune a son
intendance, son impôt, ses chemins, sa garde, sa fête. Routes : Valcendre ↔ Saint-Aubin 5 h,
Valcendre ↔ Hautepierre 7 h ; Saint-Aubin ↔ Hautepierre passe par Valcendre (12 h). Le monde continue
de tourner heure par heure pendant le voyage.

**Commerce local, prix locaux.** Habitants et entreprises n'achètent que dans la localité où ils se
trouvent ; la spécialisation (rendements ×1,5 pour le blé de Saint-Aubin, ×1,8 pour le fer de
Hautepierre) crée de vrais écarts de prix. Le joueur ne connaît les prix d'une localité que par son
dernier passage (onglet Monde → Prix de la région).

**Caravanes.** Les marchands comparent les prix connus de chaque destination (relevés hebdomadaires :
l'information a du retard), achètent une cargaison, partent sur la route (on les voit avancer sur la
carte régionale), vendent à destination, puis rentrent chargés. La cargaison existe physiquement pendant
le trajet. Ils retiennent le prix réellement obtenu et évitent de répéter un voyage perdant. Deux
marchands qui inondent la même localité se font concurrence.

**Charge portée.** 40 + 4 × force unités de poids (le grain pèse 2, le fer 3…). Pour commercer en grand,
il faut un logement avec coffre.

**Logements.** Une chambre se loue à l'auberge, une maison se loue ou s'achète auprès de l'intendance.
On y dort gratuitement et on y entrepose. Le loyer se paie chaque lundi ; impayé, c'est l'expulsion et
la saisie du coffre.

**Entreprises.** Le joueur peut racheter une affaire à vendre (ou faire une offre à un propriétaire qui
le connaît et l'estime), puis la diriger : caisse, salaire, effectif, stocks visés ; un contremaître
achète, vend et embauche selon ces consignes. Il peut aussi fonder un comptoir, une boulangerie, un
cabaret ou une forge depuis une place (travaux payés à l'intendance, fonds de roulement dans la caisse).
Les PNJ ambitieux sans affaire à racheter peuvent fonder là où l'offre manque.

**Territoires vivants.** Chaque lundi, la prospérité de chaque localité est recalculée (emploi, faim,
richesse, chemins, santé des entreprises). Les chômeurs sans perspective déménagent vers une localité
qui embauche ; les migrants extérieurs ne viennent que s'il n'y a pas déjà de chômeurs sur place.
Une soupe populaire nourrit les affamés sans le sou quand le trésor local le permet.

Sur 224 jours simulés sans le joueur (4 graines) : 6 à 11 décès pour environ 48 habitants, 2 à 5
déménagements, 1 à 3 saisies d'entreprise, 0 ou 1 rachat, 7 à 10 expéditions de caravane ; masse
monétaire et bilan matière exacts.

Format de sauvegarde v3 ; les sauvegardes v1 et v2 sont migrées automatiquement (testé) — une partie
v2 voit s'ouvrir les routes vers les deux bourgs.

## Phase 4 — pouvoir et conflits

**Organisations.** Deux maisons nobles (Delaval tient Valcendre et Saint-Aubin, la Maison de Roche tient
Hautepierre), la Guilde des marchands de la Loue et une bande, les Loups de la Combe. Chacune a un chef,
des membres avec un rôle, un trésor, une réserve de biens et des relations. À la mort du chef, l'héritier
ou le membre le plus apte lui succède ; sans successeur, l'organisation disparaît.

**Combat au tour par tour.** Compétence, force, agilité, santé et nombre comptent. Les coups retirent de
vrais points de vie ; un combattant à terre peut mourir. Le même moteur résout les embuscades, les
arrestations, les batailles et les attentats.

**Brigands.** La bande recrute en secret des désespérés malhonnêtes (seuls ses membres le savent), tend des
embuscades aux caravanes et aux voyageurs sur les routes qui partent de son repaire, rançonne les commerces
et saccage ceux qui refusent, puis écoule son butin chez un receleur et partage le trésor. Si le danger
devient trop grand (avis de recherche, patrouilles), elle se terre. Le joueur pris en embuscade choisit
à chaque tour : se battre, fuir, parlementer, payer ou se rendre. Un bandit reconnu est recherché.

**Justice.** Les autorités n'agissent que sur ce qu'elles savent : un vol sans témoin reste impuni, un
voleur surpris qui s'enfuit devient recherché, une victime qui a reconnu son agresseur porte plainte.
Gardes et soldats en service arrêtent les recherchés qu'ils croisent (combat non mortel), la prison dure
des jours, le geôlier achète le pain des prisonniers. Le joueur recherché est interpellé : se rendre,
corrompre (si aucun garde n'est honnête), fuir ou résister.

**Gouvernement.** Chaque semaine, 40 % des impôts remontent à la maison seigneuriale, qui paie ses soldats
(ils désertent sans solde), recrute selon la menace (brigands connus, guerre), envoie des patrouilles sur
les routes infestées, secourt ses localités affamées (sauf un seigneur avare), et ajuste l'impôt selon son
trésor et la grogne. La grogne se calcule sur des faits : faim, impôt, crimes du mois, pauvreté, guerre.
Deux semaines de forte grogne déclenchent une révolte : l'impôt n'est plus perçu pendant deux semaines.

**Diplomatie et guerre.** Les relations entre maisons évoluent selon le caractère des seigneurs. Une maison
rancunière, menée par un chef ambitieux ou colérique et nettement plus forte, déclare la guerre pour une
localité voisine. Une bataille par semaine, avec de vrais morts ; deux victoires de l'assaillant valent
conquête (le tribut change de maître), sinon la paix est signée avec une indemnité.

**Complots.** Un héritier ambitieux et sans scrupule peut payer la bande pour faire assassiner son seigneur.
Si un assassin est capturé, il avoue : le complot devient public et l'héritier est recherché.

**Pour le joueur.** Parler à un seigneur permet de demander le titre d'écuyer (avoir fait ses preuves, ou
payer des droits), puis une charge de conseiller (influence réelle sur l'impôt et la paix), de s'engager
dans la garnison (solde si 12 heures de patrouille par semaine ; en patrouille, on arrête les recherchés et
on touche la prime) et de dénoncer les crimes dont on a connaissance. L'onglet Pouvoir montre les avis de
recherche, les maisons, la grogne, les guerres, la guilde, et des bandes seulement ce que ton personnage en sait.

Sur 224 jours simulés sans le joueur (6 graines) : 9 à 11 décès pour environ 52 habitants, 2 à 7
embuscades, une trentaine de rackets, 1 à 6 emprisonnements, 0 à 5 successions ; un complot contre
Guérin Delaval (graine 7). Aucune guerre ni révolte n'éclate spontanément sur ces graines : la Maison de
Roche, la plus belliqueuse, est aussi la plus pauvre. Les tests les déclenchent en forçant les conditions.

Format de sauvegarde v4 ; les sauvegardes v1 à v3 sont migrées automatiquement (testé).

## Phase 5 — familles et générations

**Âge.** Chacun a une date de naissance et vieillit à son anniversaire. Le grand âge tue.

**Cour et mariage.** Entre adultes libres qui s'apprécient et se font confiance, l'attirance grandit chaque
semaine selon leur entente ; à son comble, c'est le mariage : noce payée par le plus aisé à l'auberge,
foyer commun, ressources en partie mises en commun. Les unions sont libres ; un mariage entre deux maisons
nobles scelle une alliance (relations +35). Le joueur fait sa cour (charme, conversation, entente) puis
demande en mariage ; un refus trop tôt indique ce qui manque.

**Naissances et enfance.** Un couple femme-homme en âge d'avoir des enfants, qui mange à sa faim, peut
concevoir ; grossesse de 70 jours, accouchement risqué. L'enfant hérite du nom, de traits et d'aptitudes
de ses parents. Il dort, joue, aide ses parents au travail dès dix ans ; ce sont ses parents (ou son
tuteur) qui le nourrissent, avec le pain du foyer ou acheté pour lui. À 14 ans, il doit gagner son pain.
Un enfant de maison noble en fait partie ; l'aîné devient héritier si la maison n'en a pas.

**Succession.** À la mort, les créanciers sont payés d'abord sur la succession ; l'argent est partagé
entre les héritiers (enfants adultes, conjoint, enfants mineurs, puis parents, frères et sœurs), et
l'héritier principal reçoit les biens, les maisons, les créances et les entreprises. Le conjoint devient
veuf. Un orphelin mineur est confié à un frère ou une sœur adulte, à un ménage aisé, à un ami de ses
parents, ou devient pupille de l'intendance. Sans famille, l'intendance hérite comme avant.

**La lignée du joueur.** À ta mort, le monde se fige et tu choisis qui reprend le flambeau : un enfant
adulte, ton conjoint, un frère, une sœur, ou un ami fidèle. Tu incarnes ce personnage avec ce qu'il a
hérité ; le royaume n'est pas réinitialisé, et un descendant ouvre une nouvelle génération (onglet
Famille). Sans aucun proche, la partie se termine. Pour voir passer les années, « Vivre une semaine » ou
« Vivre une saison » laissent l'IA conduire ton personnage (travail, repas, sommeil, foyer) ; elle s'arrête
net en cas d'embuscade, d'arrestation ou de décès, et ne commet jamais de crime à ta place.

**Équilibre sur la durée.** Faire vivre le monde des années a révélé de vrais défauts, corrigés :
- une spirale déflationniste (stocks pleins, plus d'embauche, plus de salaires) : une entreprise dont
  la caisse déborde garde désormais du personnel ;
- la richesse figée chez quelques-uns : un habitant aisé prend un chômeur à son service comme domestique ;
- des migrants qui venaient mourir dans une localité en famine : la nouvelle d'une famine les détourne ;
  une localité qui se vide attire plutôt un jeune ménage.

Sur 8 ans simulés (3 graines) : 16 à 26 décès, 8 à 9 naissances, une dizaine de couples, population stable
autour de 50 habitants. Sur 16 ans (graine 42) : 16 naissances, 3 enfants nés pendant la partie devenus
adultes, population entre 51 et 56 habitants dont une douzaine d'enfants ; masse monétaire exacte.

Format de sauvegarde v5 ; les sauvegardes v1 à v4 sont migrées automatiquement (testé).

## Phase 6 — polissage

**Aléas du monde** (`incidents.ts`). Chaque jour, chaque localité peut subir un aléa aux effets mécaniques
réels et d'une durée limitée : *sécheresse* l'été (rendement des fermes −45 %), *belle récolte* l'automne
(+40 %), *grand froid* l'hiver (un fagot par jour et par foyer ; sans feu, la santé baisse), *épidémie*
(risque de maladie ×5, favorisée par les chemins en mauvais état et l'hiver), *incendie* (30 à 60 % des stocks
d'un atelier détruits, enregistrés comme consommés), *foire annuelle* (trois jours, prix de vente −10 %,
affluence à la taverne). Les aléas sont annoncés aux habitants, visibles dans la barre du haut, l'onglet Monde
et l'aide. Sur 8 ans et 3 graines : une foire par localité et par an, 15 à 21 grands froids, 6 à 9 épidémies,
5 à 8 incendies.

**PNJ qui prennent l'initiative** (`approaches.ts`). Un PNJ présent au même endroit que toi peut t'aborder
de lui-même, selon son état et votre relation réelle : un ami te glisse une miche quand tu as faim et rien à
manger (l'objet change vraiment de mains), un créancier te relance après une échéance manquée, un rival
colérique ou rancunier te bouscule devant témoins, un admirateur se déclare, un patron qui embauche te fait
signe, un ami t'invite à t'asseoir le soir. Au plus une initiative toutes les quatre heures.

**Équilibrage.** Faire vivre le monde 16 ans sur six graines a révélé des effondrements (jusqu'à
l'extinction complète) qui existaient déjà avant les aléas. Causes trouvées et corrigées :
- **une fuite d'argent** : une créance héritée par le débiteur lui-même créait un prêt à soi-même, et un
  transfert d'une caisse vers elle-même dupliquait la somme ; la dette s'éteint désormais, et le transfert
  vers soi-même est neutre ;
- **une boucle embauche-démission** : un ouvrier embauché démissionnait dans l'heure à cause d'arriérés dus
  par son *ancien* patron, si bien que l'intendance ne gardait jamais de journalier et que les chemins
  tombaient à 0 ;
- **une incohérence de registre** : un propriétaire saisi qui travaillait ailleurs perdait son emploi sur sa
  fiche sans quitter le registre de son patron ;
- **des puits à argent** : les bénéfices d'une affaire sous tutelle remontent désormais au trésor public ;
  les plus riches entretiennent jusqu'à trois domestiques et font chaque semaine un don aux hospices de la
  localité la plus démunie ;
- **des famines totales** : quand plus rien ne se vend, les affamés cueillent racines, baies et glands en
  forêt (faible rendement, très faible l'hiver ; c'est une production naturelle comme le bois mort) ; une
  localité à court de vivres affrète un convoi de grain d'urgence, payé à une localité voisine qui a un vrai
  surplus (jamais sur ses réserves d'hiver) ;
- **les chemins** : quand ils se dégradent, les adultes sans emploi doivent la corvée (sans salaire, au prix
  de leur fatigue), et l'intendance embauche des journaliers plus tôt.

Résultat mesuré sur 16 ans (graines 42, 7, 1234, 99, 5, 2024) : 40 à 59 habitants à la fin, dont 7 à 13
enfants ; intégrité et bilan monétaire exacts. Les chemins se maintiennent entre 47 et 60. Un débutant laissé
au pilote automatique survit une année entière dans 12 mondes sur 12.

**Stabilité.** Un test « au hasard » joue des actions valides ou absurdes (déplacements, travail, achats,
conversations, insultes, sommeil, rencontres, successions) : 4 graines × 300 actions dans la suite de tests, et
un essai ponctuel de 20 graines × 600 actions (environ 2 500 jours simulés, 21 successions) sans aucune erreur,
fuite d'argent ou d'objet ; la sauvegarde reste fidèle après ce chaos. Côté interface, une erreur du moteur
pendant une action est rattrapée et racontée dans le récit, et une erreur d'affichage montre un écran de
secours au lieu d'une page blanche.

**Ambiance sonore** (`audio.ts`). Tout est synthétisé dans le navigateur, sans aucun fichier : vent filtré
(plus fort l'hiver), oiseaux le jour au printemps et en été, grillons les nuits d'été, rumeur et chopes à la
taverne, enclume à la forge ; petits bruitages pour une action réussie, refusée, une pièce qui change de
main, une cloche pour un fait grave. Le son démarre au premier clic ou à la première touche (règle des
navigateurs) et se coupe d'un clic ou avec la touche S.

**Animations et notifications.** Le pion du joueur glisse d'un lieu à l'autre sur la carte ; les faits qui te
concernent (dont tu es acteur, cible ou témoin) apparaissent en notifications colorées (bonne nouvelle,
mauvaise, fait majeur) qui s'effacent seules. Tout respecte la préférence système « réduire les animations »,
ou le réglage du joueur.

**Ergonomie.** Raccourcis clavier (M manger, B boire, A attendre, J jusqu'à la prochaine étape, D dormir,
V vivre une semaine, 1–8 onglets, S son, P partie, ? aide, Échap fermer), indiqués sur les boutons. Une aide
« Premiers pas » propose huit repères calculés sur l'état réel (premiers deniers, réserves, emploi stable,
un ami, un toit, une autre localité, 100 d d'épargne, un foyer) et l'objectif suivant s'affiche sous les
actions. Nouvelle action : cueillir racines et baies au bois.

**Accessibilité.** Fenêtres modales avec focus initial, piège de tabulation, Échap et retour du focus ;
lien d'évitement vers les actions ; récit et notifications annoncés aux lecteurs d'écran (`aria-live`) ;
jauges exposées comme compteurs ; focus visible au clavier sur la carte et les boutons ; taille du texte
100/115/130 %, contraste renforcé, animations réduites ; plus de défilement horizontal sur téléphone.

**Performances.** Environ 11 à 14 ms par jour simulé (≈ 50 habitants, mesuré sur une machine seule) ; une
saison entière au pilote automatique se calcule en moins d'une demi-seconde.

### Second passage : les limites levées

Les cinq limites restantes de la phase 6 ont été traitées, chacune mesurée avant et après.

- **Les convois voyagent vraiment.** Le grain est payé et retiré du grenier vendeur au départ, existe
  physiquement pendant le trajet (compté dans le bilan des objets, visible sur la carte régionale : charrette
  verte, rouge en cas d'urgence) et n'arrive qu'au bout des heures de route réelles. Le convoi devient aussi
  un commerce régulier : chaque lundi, le marché d'une localité qui manque de vivres en fait venir d'une
  localité qui en a un vrai surplus. Sur 16 ans : 5 à 53 convois arrivés selon le monde.
- **Les morts de faim isolées.** En suivant les victimes heure par heure, trois vraies causes sont apparues :
  des **prisonniers** nourris une seule fois par jour (et qui ne mangeaient pas le pain de leur besace) ;
  la **mendicité** limitée au pain, alors que les greniers débordaient de grain ; des **affamés qui gardaient
  leurs biens** (un homme est mort avec 130 fagots dans sa besace, en continuant d'en ramasser que personne
  n'achetait). Désormais : trois rations par jour en prison, payées par l'intendance, la maison seigneuriale
  ou le prisonnier, ou données par un grenier qui déborde ; on mendie aussi le grain ; un affamé sans le sou
  brade ses biens au demi-prix ; on ne ramasse plus de bois que personne n'achète ; la soupe populaire ne
  ferme plus dès que la caisse baisse ; un contrat prend fin à la mort du salarié (bogue trouvé par le fuzz).
  Résultat à ce stade : 0 à 6 morts de faim en 16 ans selon le monde (contre des dizaines auparavant) ; le
  troisième passage les a fait disparaître.
- **Le chômage.** Les fermes aisées embauchent des **journaliers de moisson** l'été et l'automne (libérés à
  l'hiver, sans rancune) ; une caisse qui déborde sans pouvoir embaucher verse un **dividende** (qui finance
  domestiques et dons aux hospices) ; l'intendance confie toute affaire restée sans maître **en gérance** au
  chômeur le plus capable ; l'intendance embauche des journaliers dès 260 d en caisse. Chômage moyen sur
  16 ans à ce stade : 14 à 25 % selon le monde (≈ 19 % en moyenne), contre 30 à 45 % aux phases précédentes ;
  ramené à 4 à 11 % au troisième passage.
  Les chemins se maintiennent entre 40 et 61 : sous 40, les travailleurs donnent aussi un peu de leur temps.
- **Le débutant au pilote automatique.** Sans place, il fait chaque matin une journée chez le patron qui lui
  fait le plus confiance, puis signe un contrat dès que la confiance est acquise. Sur 12 mondes : 12 survies
  sur une année, 12 contrats signés, et **250 à 1 300 d** d'épargne au bout d'un an (contre 0 à 65 d).
- **Le son est vérifié pour de vrai.** Un analyseur mesure le signal qui sort vers les haut-parleurs ; le
  script `scripts/check-sound.cjs` ouvre le jeu dans Chromium avec la règle réelle des navigateurs et
  constate : silence avant tout geste, ambiance audible (niveau ≈ 0,004), bruitage d'action (≈ 0,006),
  silence une fois coupé (≈ 0,00001), retour une fois rétabli.

### Troisième passage : plus de morts de faim, chômage résiduel

Les deux problèmes restés partiels ont été repris jusqu'à disparition des morts de faim sur toutes les
simulations de référence.

- **Hospice.** Chaque heure, une personne à bout de forces (faim ≥ 85, rien sur elle) reçoit une ration
  tant que sa localité a de quoi manger : d'abord sur la **réserve publique** (les vivres des défunts sans
  héritier recueillis par l'intendance, qui jusque-là dormaient), puis achetée par l'intendance ou la maison
  seigneuriale, et sinon donnée en charité par le stock le mieux garni (y compris le grain d'un fournil).
- **Convois d'urgence qui partent vraiment.** Ils se déclenchent dès que les vivres tombent à deux rations par
  habitant, achètent aussi le pain de garde d'un fournil voisin, et, quand ni le marché, ni l'intendance, ni la
  maison ne peuvent payer, la localité voisine **donne** son surplus (aumône entre paroisses). En urgence, un
  voisin partage dès qu'il lui reste quatre rations par habitant.
- **Ateliers publics.** Chaque lundi, la maison seigneuriale reverse à l'intendance de quoi payer des
  journaliers quand des habitants sont sans travail ; l'intendance les embauche plus tôt. C'est un employeur
  de dernier recours : une ferme ou un atelier peut toujours lui reprendre un journalier pour un vrai emploi
  (sans quoi les moissons manquaient de bras et la nourriture venait à manquer). Les habitants aisés
  entretiennent un domestique dès 220 d.

Résultats mesurés sur **16 ans et 14 mondes** (graines 42, 7, 1234, 99, 5, 2024, 11, 22, 33, 77, puis 3, 8,
13 et 500 jamais utilisées pendant les réglages) : **aucun mort de faim**, chômage moyen de **4 à 11 %**,
48 à 63 habitants à la fin, intégrité et bilans d'argent et d'objets exacts.

Format de sauvegarde v7 ; les sauvegardes v1 à v6 sont migrées automatiquement (testé).

## Phase 7 — la boucle de jeu

**Requêtes nées de la simulation** (`quests.ts`). Chaque jour, des habitants peuvent te demander quelque
chose, mais seulement parce que leur situation réelle l'exige :
- **Livraison** : l'atelier d'un patron vient de tomber en pénurie d'un intrant ; il paie pour qu'on le livre.
- **Réconciliation** : un habitant regrette une brouille réelle et te prie de porter des paroles de paix ;
  les deux relations s'améliorent vraiment.
- **Vengeance** : un rancunier dont l'ambition est de se venger paie pour voir son ennemi humilié devant
  témoins ; l'ennemi, et ceux qui l'apprennent, ne te le pardonnent pas.
- **Nouvelles** : un marchand ou un habitant aisé veut les prix d'une autre localité ; il faut y aller après
  avoir promis, puis revenir lui rendre compte. Il retient les prix rapportés pour ses propres affaires.
- **Secours** : un parent n'a plus rien pour son enfant affamé ; une miche pour l'enfant.

La récompense est payée par le donneur sur ses deniers (ou sur la caisse de son atelier), et réduite s'il
ne peut plus payer. Accepter, c'est donner sa parole : trois engagements au plus, une échéance, et une parole
non tenue fait perdre la confiance du donneur. Décliner est sans conséquence. On ne te demande rien si l'on
ne t'aime pas. Les offres se voient dans l'onglet **Requêtes** (touche 9), avec le lieu où trouver chacun ;
on accepte et on accomplit dans la fenêtre de dialogue.

**Rangs sociaux.** Vagabond, journalier, compagnon (sous contrat), maître de métier (propriétaire),
notable (affaire, maison ou épargne, et bonne réputation), écuyer, conseiller. Le rang se calcule sur l'état
réel ; l'onglet Requêtes affiche ce qu'il faut pour monter d'un cran.

**Chronique de la lignée** (onglet Famille). Les rangs atteints pour la première fois, les noces, naissances,
titres, achats et fondations, les héritages et la mort, les promesses marquantes et toutes les paroles non
tenues y sont consignés, génération après génération.

Mesuré : sur deux ans au pilote automatique, 60 à 120 requêtes apparaissent, de quatre ou cinq types selon le
monde (les vengeances sont les plus rares). Sur une partie de deux ans jouée par un script, des promesses sont
tenues et d'autres non, les bilans d'argent et d'objets restent exacts (13 ms par jour simulé).
Un test au hasard accepte et accomplit des requêtes sans erreur ni fuite.

Format de sauvegarde v8 ; les sauvegardes v1 à v7 sont migrées automatiquement (testé).

## Phase 8 — la carrière

**Le constat.** On ne pouvait pas évoluer dans un métier : les ateliers exigeaient une expérience qu'on ne
pouvait acquérir qu'en y travaillant (artisanat 8 au départ, 12 exigés au fournil, 22 à la forge), le salaire
ne gagnait qu'un ou deux deniers entre un débutant et un expert, et aucun grade ne marquait la progression.

**L'apprentissage** (`career.ts`). Tout atelier tenu par un maître prend un apprenti sans expérience, et sans
le connaître (sauf voleur notoire ou ennemi) : gages réduits de moitié, mais on y apprend 1,5 à 1,8 fois plus
vite. Une place d'apprenti par atelier, en plus du personnel.

**Quatre grades.** Apprenti → compagnon (compétence du métier atteinte) → maître (compétence 45 et quatre
semaines satisfaisantes) → contremaître (compétence 65, dix semaines, gestion 12). La promotion est décidée à
la revue du lundi et annoncée ; les gages suivent, à peu près 3 → 4 → 6 → 9 d de l'heure dans un atelier
ordinaire. Un grade ne redescend pas, et un maître le reste chez un nouveau patron.

**Ce que chaque grade change.**
- Compagnon ou plus : on apprend 1,3 fois plus vite auprès d'un patron qui en sait davantage, et l'on peut
  **demander une augmentation** (en personne, une fois par mois ; les chances dépendent de la confiance du
  patron, de l'ancienneté, de la diplomatie et de la santé de la caisse ; un refus froisse un peu).
- Maître : on seconde le patron et l'on apprend la gestion ; fonder son propre atelier coûte un quart de
  moins ; le patron ne vous renvoie plus parce que « les réserves débordent ».
- Contremaître : prime hebdomadaire sur les bénéfices, et **reprise de l'affaire** si le patron meurt sans
  héritier.
- L'apprenti, peu coûteux, n'est renvoyé que si la caisse est vraiment vide.

L'onglet Biens (autrefois « Affaires ») affiche l'échelle des grades, la barre de progression de la compétence, la vitesse
d'apprentissage et ce qu'il manque pour le grade suivant.

Mesuré sur des carrières simulées (fournil et forge) : apprenti deux à trois semaines, maître vers la
semaine 12, contremaître vers la semaine 27 (une année compte 16 semaines). *Mesure refaite le 5 décembre :
depuis que la courbe d'expérience a été adoucie (compétences sans plafond), un joueur au pilote automatique
passe maître vers la semaine 6 à 9 et contremaître vers la semaine 10 à 15. Il a environ 2 200 à 3 500 d à la
semaine 12, contre 900 à 1 700 d à l'époque.* Les simulations de 16 ans restent
identiques (aucun mort de faim, bilans exacts).

## Phase 9 — ton personnage, ton foyer, ta lignée

**Création du personnage.** Au premier lancement (et à chaque « Nouvelle partie »), on choisit prénom, nom,
sexe, âge (16 à 40 ans) et **autant d'atouts que l'on veut** parmi neuf, chacun avec un effet réel dans le moteur :
- **Esprit vif** : apprend tous les savoir-faire deux fois plus vite ;
- **Robuste** : endurance +2, faim 20 % moins rapide, deux fois moins de maladies ;
- **Beau parleur** : charisme +2, diplomatie +10, les gens s'attachent 50 % plus vite ;
- **Bras solides** : force +3, combat +12 ;
- **Main verte** : agriculture +15 ;
- **Fils d'artisan** : artisanat +12 (compagnon d'emblée dans la plupart des ateliers) ;
- **Petit pécule** : 60 deniers au départ ;
- **Né sous une bonne étoile** : deux fois moins d'embuscades ;
- **Maîtrise double** : gagne les points de compétence deux fois plus vite dans chaque compétence ; cumulé avec
  Esprit vif, quatre fois plus vite.
Une graine facultative permet de rejouer le même monde. Les atouts apparaissent dans l'onglet Personnage.

**Bogue corrigé : le foyer du conjoint.** Un joueur locataire qui épousait l'aubergiste faisait emménager sa
femme dans sa chambre louée ; quand le bail cessait, il devait de nouveau payer un lit. Désormais un joueur
simplement locataire s'installe chez son conjoint (sa chambre est rendue si le coffre est vide), et l'on peut
toujours **dormir gratuitement au foyer** — celui du conjoint compris. Les parties déjà touchées sont réparées.

**Avoir des enfants.** Marié, le soir, au foyer avec son conjoint présent et le ventre plein : « Avoir un
enfant » (onglet Famille), une chance sur trois chaque soir, au plus une fois par jour. La grossesse dure
70 jours ; l'enfant porte le nom de la lignée et apparaît dans la famille. Une joueuse porte l'enfant elle-même.

**Sauvegardes.** La partie se sauvegarde seule chaque matin et dès qu'on quitte ou masque la page. Le bouton
💾 (ou la touche **K**) fait une sauvegarde rapide, que la touche **L** recharge. Le menu Partie (**P**) offre la
sauvegarde automatique, la rapide et six emplacements, chacun avec le nom du personnage, la date de jeu, la bourse
et l'heure d'enregistrement ; on peut les écraser (après confirmation) ou les effacer. **Télécharger le fichier**
enregistre la partie en `.json` (à réimporter sur n'importe quel appareil) ; la copie en texte reste possible.

**Bogue corrigé : fonder son établissement « ne faisait rien ».** L'affaire était bien créée, mais restait
inerte : la réserve de prudence d'une maison établie (156 à 180 d) l'empêchait d'embaucher et d'acheter avec
100 d de fonds. Une jeune affaire a désormais une **période de lancement** de 56 jours (réserve réduite à une
journée de gages) ; les affaires déjà fondées dans une sauvegarde en bénéficient. Une boulangerie fondée avec
100 d embauche deux ouvriers et cuit 440 pains en deux semaines. Les habitants **choisissent leur taverne**
(bière disponible, prix, amitié pour le tenancier, habitudes) au lieu d'aller tous à la première : un second
cabaret trouve sa clientèle. La fiche de fondation affiche la **demande locale** (forte sans concurrent,
moyenne pour le pain et la bière, faible pour les outils et le négoce face à un concurrent), et le message
indique où se trouve l'affaire et comment la diriger.

**Diriger ses affaires depuis l'onglet Biens.** Chaque affaire du joueur y affiche désormais son
**diagnostic** (elle tourne, caisse trop maigre pour embaucher et combien déposer, matière première manquante,
réserves pleines) et ses commandes : gages, effectif et stock visé se règlent à distance ; la caisse se gère sur
place, avec un lien pour s'y rendre et un bouton « déposer le nécessaire ». La fondation affiche un **fonds
conseillé** par type d'affaire (matières premières et trois jours de gages : 225 à 275 d) : une boulangerie
ainsi dotée emploie 2 ouvriers et cuit 790 pains en quatre semaines. Une forge ou un comptoir face à un
concurrent installé restent difficiles à rentabiliser (demande « faible »).

**Reprendre une ancienne partie.** Le chargement refusait toute sauvegarde portant la moindre incohérence —
or une partie jouée avec une version antérieure pouvait en garder de bogues corrigés depuis (contrat resté actif,
registre du personnel faux, propriétaire mort, horloge décalée) ; le jeu affichait alors la création de
personnage comme s'il n'y avait rien. Désormais une telle partie est **réparée au chargement** (et le récit le
signale) ; seule une partie sans joueur reste refusée. Avant qu'une nouvelle partie ne remplace la partie en
cours, celle-ci est copiée dans « Partie précédente ». Une sauvegarde automatique illisible est mise de côté,
jamais écrasée ; le jeu tente alors la sauvegarde rapide puis la copie de sécurité, et l'écran de création
propose « Charger une partie ».

**Testament.** Dans l'onglet Famille, on désigne son héritier parmi sa famille ou ses amis proches : il reçoit
biens, maisons et affaires, et il est le premier proposé pour reprendre la lignée. Le testament s'efface à la
succession : le nouveau chef de lignée rédige le sien.

## Phase 10 — armes, armures et train de vie

**Équipement** (`gear.ts`). Les forges du pays fabriquent trois armes (dague, épée courte, épée longue) et trois
armures (gambison, cotte de mailles, harnois). Chaque pièce est forgée avec le **métal de la forge** : elle
consomme réellement des outils de son stock (1 à 6), comptabilisés comme consommés, et se paie à la forge au
cours de son métal plus la façon. Si la réserve est vide, il faut attendre qu'elle produise. L'équipement
ajoute à l'attaque et à la défense en combat (embuscades, arrestations), **s'use** — l'arme quand on frappe,
l'armure quand on encaisse — se répare à la forge et finit par se briser. Soldats et gardes reçoivent le
fourniment de leur maison. L'onglet Personnage et la fenêtre de rencontre affichent attaque et défense.

**Train de vie.** Frugal, modeste (5 d par jour), aisé (14 d) ou fastueux (32 d) : la somme est versée chaque
jour aux commerçants de la localité où l'on se trouve (l'auberge d'abord), et améliore vie sociale et santé ;
aisé ou fastueux, quelques habitants vous estiment davantage chaque lundi. Une bourse vide ramène à la
frugalité. C'est aussi le remède à la thésaurisation : l'argent du joueur retourne au village.

Les simulations de 16 ans restent sans mort de faim et aux bilans exacts ; le chômage moyen y varie de 4 à
22 % selon le monde (les soldats mieux équipés changent le cours des combats, donc l'histoire de chaque monde).

## Phase 11 — hors-la-loi et hommes d'armes

**Rejoindre la bande** (`warband.ts`). Un membre des Loups qui vous apprécie (affinité 20, confiance 5) peut vous
y faire entrer, depuis sa fenêtre de dialogue ; un homme titré ou un soldat de garnison ne le peut pas. Membre,
on n'est plus rançonné par sa propre bande, on touche chaque lundi sa **part du trésor**, et l'on peut
**guetter la route** six heures depuis la localité du repaire : si une caravane passe sur une route voisine, la
bande l'attaque (combat réel avec deux compagnons contre le marchand et les patrouilles) ; la moitié de la
cargaison part au butin de la bande, la moitié de la bourse du marchand à son trésor, dont 30 % pour vous tout
de suite. Le marchand peut vous **reconnaître** sous le masque : avis de recherche (80 d de prime) et rancune
durable. On peut quitter la bande, au prix de l'estime de ses anciens compagnons.

**Hommes d'armes.** On engage un adulte valide sans emploi présent au même endroit (15 d de prime, puis 6 d par
jour) : deux hommes sans titre, quatre pour un écuyer, six pour un conseiller. Ils suivent leur capitaine tant
qu'ils n'ont ni faim ni sommeil, **dissuadent les brigands** (risque d'embuscade −20 % par homme, jusqu'à −70 %)
et **combattent à ses côtés** lors d'une embuscade, au risque d'y être blessés ou tués. Sans solde, ils s'en vont.

**Se battre pour une maison.** Quand une maison est en guerre, on peut promettre son épée à son seigneur : le
joueur et ses hommes s'ajoutent à la prochaine bataille (avec le risque d'y mourir) ; la maison récompense
ensuite (60 d en cas de victoire, 20 d sinon) et le seigneur s'en souvient. Le fait entre dans la chronique.

Onglet **Pouvoir** : vos hommes d'armes, les habitants prêts à s'engager ici, votre bande et ses actions.

### Phase 11 (suite) — les limites levées

- **Chef de bande.** Membre de la bande, on peut défier son chef en duel (là où il se trouve) : vainqueur, on
  prend la tête (double part du butin, racket hebdomadaire des commerces sur son ordre) ; vaincu, on reste,
  humilié. Le chef déchu reste dans la bande et en garde rancune.
- **Fonder sa maison.** Un écuyer ou un conseiller peut lever bannière (400 d pour le trésor). Ses hommes d'armes
  deviennent les soldats de sa maison (soldés chaque semaine par elle), son conjoint et son héritier en sont
  membres. On verse ou reprend de l'argent au trésor, et l'on **déclare la guerre** pour une localité voisine :
  le joueur, ses soldats et ses hommes d'armes combattent chaque lundi ; deux victoires donnent un **fief** qui
  paie tribut. À la mort du joueur, sa maison passe à celui qui reprend la lignée (dissoute si personne).
- **Équiper ses hommes d'armes.** À l'armurerie, on choisit pour qui l'on fait forger : une épée forgée pour un
  homme d'armes remplace son fourniment de base ; son équipement s'use quand il combat à vos côtés.
- **Guerres moins rares.** Une maison dépossédée **revendique** la terre perdue : elle y lève des partisans, la
  population conquise supporte mal le joug étranger pendant deux ans, et une révolte rappelle l'ancienne maison.
  Elle tente de reconquérir au début d'une saison sur deux environ, après une trêve d'un an. Une bataille
  indécise se juge à qui a le mieux tenu le terrain. Mesuré sur 16 ans (6 mondes) : **3 à 10 guerres** au lieu
  de 1 à 4, sans mort de faim et aux bilans exacts.

## Phase 12 — seigneurie, tournois et escrime

- **Gouverner son fief.** Quand ta maison tient une localité, l'onglet Pouvoir affiche son fief :
  - **l'impôt** se règle point par point (de 2 à 15 %) ; ta maison ne le change plus d'elle-même. Chaque point
    rapporte davantage chaque lundi et ajoute environ 2,5 points de grogne ; les habitants se souviennent
    d'une hausse comme d'une baisse ;
  - **les aménagements** se paient sur le trésor de la maison. L'argent reste dans le pays : la moitié va au
    fournisseur de matériaux (bûcheron, mine ou forge), le reste aux journaliers sans emploi engagés. Il y en a
    quatre : la palissade (+3 en défense pour qui défend la localité), le moulin banal (fermes et fournil
    +15 %), la chapelle (−8 de grogne) et les chemins pavés (usure deux fois plus lente). Chaque chantier dure
    deux à quatre semaines ;
  - **tenir audience** (2 h, à l'intendance, une fois par semaine) : tu arbitres la pire querelle du lieu (la
    diplomatie et le charisme décident si tu réconcilies ou si tu tranches), tu fais l'aumône aux plus pauvres
    sur le trésor, et la grogne s'apaise pendant deux semaines.
- **Lever sa garnison.** Le seigneur d'une maison voit, dans l'onglet Pouvoir, la section « Garnison » :
  - il lève ses soldats parmi les adultes valides de la localité où il se trouve. Ce sont les sans-emploi, ou des
    travailleurs qui ne lui sont pas hostiles et qui quittent alors leur place ;
  - la prime de 15 d et la solde de 40 d par semaine sont payées par le trésor de la maison ;
  - l'effectif est de 4 soldats, plus 2 par terre tenue, 12 au plus. Les gardes de l'intendance restent payés par
    l'intendance ;
  - on peut aussi lever un soldat depuis le dialogue avec un habitant ;
  - un seigneur mène en outre jusqu'à 8 hommes d'armes personnels, payés de sa bourse, titre ou non.
- **Les seigneurs PNJ bâtissent aussi** quand leur trésor déborde : une chapelle contre la grogne, une palissade
  sur une terre revendiquée, des pavés quand les chemins se dégradent, un moulin sinon. Un seul chantier à la
  fois dans la région, et jamais par un seigneur avare.
- **Tournois de saison.** Le jour de la fête, chaque maison qui en a les moyens annonce un tournoi dans sa
  localité-siège pour le dixième jour. Le vainqueur touche une part du trésor (jusqu'à 80 d) plus les droits
  d'inscription (10 d) : c'est de l'argent réel. Les huit meilleurs combattants de la région s'affrontent en
  élimination directe ; les seigneurs président et ne joutent pas. Les duels sont courtois : on perd l'assaut
  quand on a encaissé 25 points, on ne meurt pas en lice, et les armes sont émoussées (la moitié du bonus d'une
  arme forgée compte). Entre 8 h et 13 h, le joueur peut **entrer en lice** et livre lui-même ses assauts. Un
  champion sans titre est armé écuyer par le seigneur au soir du tournoi : c'est une nouvelle voie vers la
  fondation d'une maison. Sans le joueur, le tournoi se joue à 13 h.
- **Postures d'escrime**, en embuscade, en arrestation comme en lice :
  - **frapper** ;
  - **coup puissant** : dégâts ×1,6, moins précis, garde ouverte ;
  - **parer** : on encaisse beaucoup moins, mais on frappe à moitié ;
  - **feinter** : selon l'agilité et l'intelligence, face à l'adversaire le plus aguerri. Réussie, la feinte
    ouvre sa garde ; éventée, elle te laisse sans frapper ce tour-là.
- **Les PNJ s'équipent.** Chaque lundi, les soldats et les gardes qui ont de l'épargne se font forger ce qui leur
  manque : gambison, puis épée, puis cotte. Les marchands achètent une dague. Le métal sort réellement du stock
  de la forge, qui façonne deux pièces par semaine au plus pour les gens du lieu. Le fourniment de la maison ne
  couvre plus que la pièce qu'on n'a pas achetée.
- Sur 16 ans (6 mondes) :
  - entre 60 et 96 tournois ; deux grands rivaux se partagent le plus souvent les victoires ;
  - 6 à 24 pièces forgées pour des PNJ ;
  - 0 à 4 aménagements par localité ;
  - 2 à 13 guerres ;
  - aucun mort de faim, argent et objets exacts, environ 17 à 30 ms par jour simulé.

## Phase 13 — les affaires du joueur et le pilote automatique

**Plus d'affaires conclues avec soi-même.** On pouvait se retrouver en dette envers soi-même de trois façons :
- **livrer la commande de sa propre affaire** : quand sa caisse était vide, le propriétaire (toi) signait une
  reconnaissance de dette… à toi. On ne peut plus prendre les commandes de ses affaires, et une reconnaissance de
  dette envers soi-même est impossible ;
- **racheter l'affaire où l'on travaillait** : le contrat restait actif. Chaque lundi, tu t'avertissais toi-même,
  et tu pouvais finir par te licencier. Le contrat prend désormais fin au rachat ;
- **demander une place dans sa propre affaire** (même comme apprenti) : c'est refusé. Tu y travailles quand tu
  veux, sans contrat ni gages, et ton travail produit.

Les anciennes sauvegardes sont réparées au chargement (dettes annulées, contrats clos), et chaque jour par
précaution.

**Gérer ses affaires.** Le panneau du propriétaire gagne :
- un **livre de comptes** : ventes, achats, gages, impôts et résultat de la semaine, avec les deux semaines
  précédentes, et à part tes apports et tes prélèvements. Chaque denier qui entre ou sort de la caisse est rangé
  selon sa contrepartie. Ce que tu achètes dans ta propre boutique compte comme une vente ;
- un **prélèvement hebdomadaire** réglable (de 0 à 300 d, par pas de 10). Il est versé chaque lundi dans ta
  bourse, où que tu sois, sans jamais entamer la réserve de fonctionnement de l'affaire ;
- la **vente** de l'affaire. Un habitant aisé de la localité la rachète à 90 % de sa valeur ; à défaut,
  l'intendance la reprend à 60 %. Il faut être sur place, et confirmer.

**Vivre une semaine ou une saison : comment le jeu joue à ta place.** Ton personnage est alors conduit, heure par
heure, par la même intelligence que les habitants : il mange, dort, travaille, patrouille et passe ses soirées
à l'auberge. Chaque matin, un « intendant » veille en plus à tes intérêts. Corrections apportées :
- **plus de seigneur ni de soldat qui s'engage comme apprenti boulanger.** Un seigneur, un soldat d'une maison
  ou un propriétaire ne cherche plus de place ;
- **le soldat est payé** : ses patrouilles au pilote automatique comptent enfin pour les 12 heures de service
  exigées chaque semaine ;
- **le propriétaire vit de son affaire** : quand sa bourse passe sous 40 d, l'intendant prélève de quoi vivre
  (jusqu'à 80 d), sans entamer la réserve de la caisse. Avant, il mourait de faim à côté d'une caisse pleine ;
- **la maison du seigneur garde de quoi solder sa garnison quatre semaines** : l'intendant y verse ce qui manque,
  d'abord depuis ta bourse au-delà de 100 d, puis sur les bénéfices de tes affaires. Chaque affaire garde sa
  réserve, plus 50 d, et le livre de comptes inscrit ces versements comme prélèvements. La maison ne lève plus de
  soldats d'elle-même : c'est toi qui décides (onglet Pouvoir, « Garnison ») ;
- **l'escorte est payée** : la bourse garde de quoi solder tes hommes d'armes (6 d par homme et par jour) une
  semaine ;
- **le seigneur tient audience** chaque semaine dans le fief où il se trouve quand la grogne atteint 30 ;
- **le pilote respecte ton train de vie** : en frugal ou modeste, il achète son pain au fournil plutôt qu'à
  l'auberge (5 d au lieu de 9 à 12), ne boit que s'il manque de compagnie, et ne dîne pas à l'auberge. Les
  dépenses courantes sont divisées par deux environ ;
- **un vrai bilan à l'arrivée** : bourse, heures travaillées et place, caisse et ouvriers de chaque affaire,
  trésor et soldats de ta maison, ce qu'a fait l'intendant, santé si elle a baissé, puis les faits marquants
  (sans doublons).

Scénario de référence (testé) : un seigneur tient Valcendre et possède le fournil, avec 3 hommes d'armes et
4 soldats. Sur 16 semaines au pilote automatique et trois mondes, personne ne déserte et la maison reste solvable.
Le fournil dégage 100 à 600 d de résultat par semaine et paie la garnison. Une guerre déclarée en semaine 4 prend
Saint-Aubin-sur-Loue en deux batailles, sans perte.

Ce que le pilote ne fait pas : il ne bâtit rien, ne lève ni ne renvoie de soldats, ne
déclare pas de guerre, n'entre pas en lice, n'accepte pas de requête et ne change pas ton impôt ni tes consignes
d'affaire. Une rencontre (brigands, garde) l'interrompt.

## Compétences sans plafond

Aucune compétence n'est bridée : chacune peut atteindre 100 pour qui s'exerce assez.
- **La courbe s'adoucit.** Le palier suivant coûte 6 + 0,15 × niveau points d'expérience, contre 6 + 0,6 × niveau
  avant. De 99 à 100, il faut 21 points au lieu de 65. Monter de 10 à 100 demande environ 800 heures
  d'entraînement avec une intelligence moyenne, contre 2 200 avant : 130 jours de jeu à six heures par jour,
  la moitié avec l'atout « Maîtrise double ».
- **Chaque compétence s'entraîne** (une heure, au lieu qui lui correspond) :
  - combat, commandement et discrétion sur la place ;
  - agriculture à la ferme, au bois ou à la mine ;
  - artisanat à la forge ou au fournil ;
  - commerce à la halle ;
  - gestion à l'intendance ;
  - diplomatie à l'auberge.
- Les habitants profitent de la même courbe. Sur 16 ans, ils deviennent plus habiles et produisent davantage.
  Le chômage passe de 6 à 16 % à environ 4 %, sans mort de faim, avec des comptes exacts.

## Phase 14 — le savoir-faire compte

Jusqu'ici, la compétence d'un propriétaire ne changeait presque rien à son affaire. Seules les heures qu'il y
travaillait lui-même en profitaient, et le commandement ne servait à rien. Désormais :

- **Métier du propriétaire** (artisanat pour le fournil, l'auberge ou la forge ; agriculture pour la ferme, le bois
  ou la mine) :
  - **rendement de tout l'atelier** : de −8 % pour un novice à +28 % à 100 ;
  - **qualité** : l'ouvrage se vend jusqu'à 12 % plus cher, et à prix voisin les clients vont chez le meilleur
    artisan ;
  - **tour de main** : dès 50, une fournée sur dix donne une pièce de plus, jusqu'à une sur trois à 100.
- **Gestion du propriétaire** : les outils s'usent jusqu'à 35 % moins vite, et les réserves se perdent jusqu'à
  60 % moins (pain rassis, grain charançonné).
- **Commerce du propriétaire** : son affaire vend jusqu'à 5 % plus cher et rachète jusqu'à 5 % moins cher.
- **Commandement** : sous un chef aguerri, les hommes d'armes et les soldats gagnent jusqu'à +5 en attaque et
  +2,5 en défense, en embuscade comme en bataille (pour chaque seigneur). On mène aussi un homme de plus par
  tranche de 25 points, dans l'escorte comme dans la garnison.
- **Forger soi-même** : dès 50 en artisanat, on forge ses armes et ses armures en deux heures, en ne payant que le
  métal et l'usage de la forge ; c'est aussi un exercice d'artisanat.
- **Salaires** :
  - le contremaître ne relève plus d'office les salaires d'une affaire du joueur, que tu fixes toi-même ;
  - une affaire riche ne baisse plus ses gages parce que sa caisse a baissé quelques jours pendant ses achats.
    Avant, des affaires prospères payaient 2 d de l'heure et perdaient leurs ouvriers au profit des concurrents.
- **À l'écran** : le panneau de ton affaire montre « Ton savoir-faire », avec chaque effet chiffré, et ta fiche
  explique à quoi sert chaque compétence.

Mesure sur le fournil de Valcendre (moyenne sur 8 mondes, 16 semaines, salaire identique de 4 d de l'heure) :

| Niveau du propriétaire | Ventes par semaine | Caisse finale |
|---|---|---|
| 10 | 901 d | 855 d |
| 50 | 1 113 d | 1 444 d |
| 100 | 1 142 d | 1 748 d |

Les mêmes règles valent pour les propriétaires PNJ. Sur 16 ans (4 mondes) : aucun mort de faim, chômage de 2 à
8 %, comptes exacts.

## Sauvegarde en ligne

La page publiée garde maintenant chaque emplacement de sauvegarde (automatique, rapide, I à VI, copie de sécurité)
dans l'espace **privé** du joueur, lié à son compte claude.ai (capacité `db`, chemin `data/users/<id>/`). Même le
propriétaire de la page ne peut pas le lire.
- **Ce qui part en ligne.** Toute sauvegarde écrite dans le navigateur, compressée (gzip, environ 40 Ko pour une
  partie de 200 Ko) et découpée en morceaux si elle dépasse 200 000 caractères.
- **Quand.** La sauvegarde automatique part au plus une fois toutes les 45 secondes, et aussitôt quand on quitte
  ou masque la page ; les autres emplacements partent tout de suite.
- **Au démarrage.** Un emplacement plus récent en ligne (ou absent du navigateur) est récupéré ; si la sauvegarde
  automatique en ligne est plus récente, la partie reprend d'elle-même. Si l'on a déjà joué avant la fin de la
  synchronisation, elle est rangée à part (« Sauvegarde en ligne (autre appareil) ») au lieu d'écraser la partie
  en cours. Ce que le serveur n'a pas encore (par exemple les sauvegardes d'avant cette version) y part aussitôt.
- **Effacer un emplacement** l'efface aussi en ligne.
- **Sans espace en ligne** (page ouverte hors de claude.ai, ou visiteur non connecté), tout fonctionne comme avant :
  le menu Partie l'indique. Le fichier téléchargé reste une copie de plus, que l'on garde soi-même.
- Code : `src/ui/cloud.ts` ; tests : `tests/cloud.test.ts`.

## Architecture sans boucle d'imports

Une carte du code a montré que 26 des 39 modules du moteur s'importaient en boucle : chacun pouvait
rejoindre tous les autres. Le jeu fonctionnait, car les fonctions ne s'appellent qu'en cours de partie, mais
l'ordre de chargement était fragile et aucun de ces modules ne se testait seul. Le moteur n'a plus aucune boucle :
chaque module ne dépend que de modules plus bas que lui.

- **Un noyau** (`kernel.ts`) porte ce que tout le monde appelle : `advanceTime`, `killCharacter`, `finish`,
  `guard` et le repas (`eatFood`). Il ne dépend que des types, des données et des utilitaires. La simulation
  (`sim.ts`) y branche au chargement sa boucle horaire et son traitement des décès, et `playerPower.ts` les
  embuscades de voyage. On importe donc le moteur par son index, comme le font déjà l'interface et les tests.
- **Des fonctions rangées à leur place** :
  - `localPrices` et `recordPrices` (relevés de prix) passent dans `economy` ;
  - `chronicle` dans `events` ;
  - `houseOfPlayer` dans `orgs`, et `playerGangShare` dans `gangs` ;
  - `SOLDIER_PAY` dans `data` ;
  - les lectures des aléas (`activeIncidents`, `hasIncident`, `incidentYield`, `incidentPrice`,
    `epidemicFactor`) et `jobless` dans `util` ;
  - `businessesForSale` dans `enterprise`.
- **Rien ne change dans le jeu** : mêmes 202 tests verts, et une simulation de 16 ans donne exactement le même
  monde qu'avant, au chiffre près.

## Phase 15 — un royaume plus vaste (première étape)

Trois villages semblables ne laissaient aucune place au commerce : le pain coûtait le même prix partout, et une
boulangerie de maître ne trouvait pas plus de clients. La région compte désormais **six localités**, dont trois
nouvelles aux besoins opposés, reliées par **cinq nouvelles routes** :

| Localité | Ce qu'elle a | Ce qui lui manque | Seigneur |
|---|---|---|---|
| **Bois-Noir** (hameau forestier) | deux coupes de bois très productives, un comptoir du bois | du grain : quelques essarts seulement | Maison de Morin |
| **Port-Morin** (port fluvial) | une grande brasserie, la Forge des Ancres, une halle de port | du bois (une maigre oseraie) et du fer | Maison de Morin (siège) |
| **Clairmarché** (ville de marché) | deux fournils rivaux, une grande halle, l'Hostellerie du Lion d'Or | du grain et du bois : peu de terres, un petit bosquet | Maison de Clairval |

- **Deux nouvelles maisons nobles**, avec leur seigneur, leur héritier, leurs vassaux et leurs soldats : la Maison
  de Morin (Ysambert et Clémence de Morin) et la Maison de Clairval (Héloïse et Arnoul de Clairval). Les marchands
  des nouvelles villes rejoignent la guilde, et de nouveaux logements sont à louer ou à acheter.
- **Les écarts de prix existent enfin.** Après 112 jours, le grain vaut environ 7 d dans les anciennes localités et
  17 à 18 d dans les nouvelles ; le fer coûte 9 d à Hautepierre et 17 d à Bois-Noir ; certaines localités n'ont
  plus d'outils à vendre.
- **Ta partie en cours accueille les nouvelles localités.** La sauvegarde passe en version 9 au chargement :
  l'argent et les biens des nouveaux venus sont comptés comme entrés de l'extérieur, donc les bilans restent
  exacts, et rien ne change pour ton personnage. Une sauvegarde réelle de la version précédente sert de
  référence dans les tests (`tests/fixtures/sauvegarde-v8.gz.b64`).
- **Deux défauts révélés en chemin, et corrigés** :
  - un soldat en service ou un homme d'armes pouvait être débauché comme domestique : il n'a pas d'employeur
    inscrit, mais il sert. Il ne touchait alors plus sa solde et finissait par « déserter » ;
  - un habitant qui déménageait d'une localité à l'autre ignorait sa capacité d'accueil : une ville pouvait
    tripler sa population et affamer ses habitants. Il respecte désormais la même règle que les migrants venus
    d'ailleurs.
- **Une première version privait Port-Morin et Clairmarché de bois.** Leur fournil s'arrêtait faute de fagots,
  et l'on y mourait de faim (45 à 73 morts en 16 ans). Elles ont maintenant un petit bois peu productif : elles
  restent acheteuses de bois sans en être privées.
- **Sur la carte de la région**, chaque localité a son pictogramme, et le nom d'une route se place là où il ne
  chevauche ni une localité ni une autre route.
- **Mesuré sur 16 ans (6 mondes)** :
  - aucun mort de faim ;
  - chômage de 4 à 15 % ;
  - argent et objets exacts ;
  - 84 à 97 habitants ;
  - de nouveaux champions de tournoi ;
  - 28 à 30 ms par jour simulé, mesurés seuls : une simulation allégée n'est pas nécessaire.
- **À surveiller** : avec quatre maisons nobles, les guerres sont plus fréquentes (12 à 27 en 16 ans, contre 3 à
  13).

## Phase 15 — les caravanes affrétées par le joueur (deuxième étape)

Les écarts de prix entre localités deviennent une affaire pour le joueur. Dans l'onglet **Biens**, section
**Charrettes**, on affrète une charrette depuis la localité où l'on se trouve :

- **Le devis** liste, pour chaque bien vendu ici et acheté là-bas :
  - le prix d'achat ici et la quantité disponible (les échoppes gardent un fond de rayon) ;
  - le prix espéré là-bas : une estimation tirée du dernier relevé des prix, qui a du retard (« ≈ »), puis le prix
    réellement obtenu lors de ta dernière vente ;
  - la marge par unité, transport déduit ;
  - le débouché, c'est-à-dire ce que les acheteurs de là-bas devraient absorber. Le bouton « max » en tient compte,
    ainsi que du poids (90 livres par charrette).
- **Des frais réels** : la charrette se loue à l'intendance (2 d par heure de route) et le charretier est payé
  d'avance (5 d par jour entamé, aller et retour). C'est un habitant sans emploi ; à défaut, l'intendance prête un
  ouvrier du domaine, d'une ferme ou d'un bois, jamais le dernier d'un établissement. Il garde sa place.
- **La marchandise est achetée en vrais deniers** aux échoppes les moins chères. Elle voyage physiquement et
  figure dans le bilan matière.
- **À l'arrivée**, le charretier vend d'abord aux producteurs qui en manquent, puis au marché. La recette est
  versée au joueur, où qu'il soit, par lettre de change. Un récit dans « Ma vie » donne les ventes, la somme
  engagée et le bénéfice ou la perte.
- **Au retour**, la charrette rapporte les invendus, déposés dans le coffre du logis (à défaut, dans la besace).
- **L'escorte** : on coche ses hommes d'armes présents. Ils voyagent avec la charrette au lieu de suivre le joueur,
  et chaque homme réduit d'un cinquième le risque d'embuscade (au plus des deux tiers). Si les brigands attaquent
  quand même, l'escorte combat aux côtés du charretier. Le joueur apprend l'attaque par « Nouvelles de la route ».
  Les brigands emportent la moitié de la cargaison s'ils gagnent.
- **Trois charrettes au plus** en route en même temps. Le joueur brigand ne peut pas guetter sa propre charrette.
- **C'est un commerce risqué, pas une planche à billets.** Les marchands de la guilde font déjà le même métier,
  et les prix connus ont du retard. Mesuré sur 6 mondes après un mois de jeu, avec à chaque fois le bien le plus
  prometteur du devis :
  - 5 voyages sur 6 rapportent de 1 à 64 d de bénéfice, pour 63 à 233 d engagés ;
  - le sixième envoie 12 lingots de fer à Port-Morin, où personne n'en achète ce jour-là. Les 149 d sont engagés
    pour rien : les lingots reviennent, invendus.
- **Vérifié** :
  - 4 tests : comptes exacts sur un aller-retour, escorte, refus, devis ;
  - un fuzz de 1 582 jours simulés, où des affrètements et des embauches sont tentés au hasard ;
  - 4 simulations de 16 ans, identiques à la version précédente ;
  - les 7 anciennes sauvegardes de référence se chargent avec un bilan de 0 ;
  - un essai dans le navigateur : devis, « max », affrètement, carte de la charrette en route.

## Phase 15 — tes biens, tes tournées, ta charrette (troisième étape)

- **Charger tes propres biens** : dans le formulaire d'affrètement, un second tableau, « Tes biens », liste ce que
  tu as dans ta besace et dans les coffres de tes logis du lieu. Seuls apparaissent les biens que la destination
  achète, avec le prix espéré et le débouché. Tu ne paies que les frais de charrette et de charretier.
  C'est le débouché naturel d'un fief ou d'un atelier qui produit plus que son village n'achète.
- **Les tournées confiées à l'intendant** : coche « Répéter chaque … à 7 h ». La charrette part tout de suite,
  puis chaque semaine le même jour, sans toi et payée de ta bourse.
  - Les quantités sont réduites à ce qui est en vente, au débouché, au poids, à ton argent et à ce que contient ton
    coffre du lieu de départ. Ta besace n'est pas utilisée, puisque tu peux être ailleurs.
  - S'il n'y a rien à charger, pas de charretier ou pas assez d'argent, la tournée ne part pas cette semaine et tu
    en es averti.
  - Chaque tournée affiche son nombre de voyages et son bilan cumulé (ventes moins sommes engagées). Tu peux
    l'arrêter à tout moment ; les charrettes déjà en route finissent leur voyage.
  - Trois tournées au plus, sans escorte : les hommes d'armes suivent leur capitaine.
- **Mener toi-même une charrette** : « Louer » dans la section Charrettes. L'intendance te loue une charrette et sa
  mule pour 6 d par jour, prélevés chaque matin. Ta charge augmente de 90 livres : tu achètes ici et tu vends
  ailleurs toi-même.
  - Une charrette chargée, plus de 40 livres, se voit de loin : le risque d'embuscade est multiplié par 1,5.
    Si tu te rends, ou si tu ne peux pas payer toute la rançon, les brigands prennent la moitié de ta charge.
  - Tu la rends dans n'importe quelle localité, à condition de pouvoir porter seul ce qui reste.
  - Faute de pouvoir payer une journée, l'intendance la reprend et garde ce que tu ne peux pas porter, les biens
    les plus lourds d'abord.
- **Un défaut trouvé par le fuzz, et corrigé** : depuis une route (pendant une embuscade, par exemple), louer une
  charrette faisait planter le jeu, car une route n'appartient à aucune localité. Toutes les actions de charrette
  vérifient désormais que tu es dans une localité.
- **Vérifié** :
  - 4 tests de plus : biens du joueur, tournée sur trois semaines, location et saisie, actions depuis une route ;
  - un fuzz de 4 648 jours simulés : 381 affrètements, 147 tournées et 170 locations réussis, comptes exacts ;
  - 2 simulations de 16 ans, identiques à la version précédente ;
  - les 7 anciennes sauvegardes se chargent avec un bilan de 0 ;
  - un essai dans le navigateur : charge de 60 à 150 livres avec la charrette louée, retour à 60 en la rendant,
    tournée établie avec son premier départ.

## Phase 15 — les commandes d'ailleurs (quatrième étape)

Les commandes d'approvisionnement existaient déjà, mais seulement pour la localité où l'on se trouvait. Or les
pénuries sont presque toujours ailleurs : sur 112 jours d'un monde de référence, 57 commandes ont été affichées
(fer pour Port-Morin et Hautepierre, grain pour Bois-Noir et Port-Morin, bois pour Clairmarché…) et 42 ont
expiré sans que personne ne les livre.

- **Chaque place affiche aussi les « commandes d'ailleurs »**, colportées par les marchands. Pour chacune : le
  prix convenu, le prix du même bien ici (le grain se commande à 12 d à Clairmarché et s'achète 6 d à
  Valcendre), le délai et la longueur de la route.
- **Le délai tient compte du voyage** : trois jours, plus un jour par tranche de 6 heures de route.
- **Trois commandes à la fois** au plus, au lieu de deux.
- **Livrer à pied** comme avant, ou **par charrette** : à l'arrivée, le charretier livre d'abord tes commandes
  dans cette localité, au prix convenu, puis vend le reste. Le paiement suit la règle habituelle : la caisse de
  l'établissement, puis la bourse du patron, et le reste en reconnaissance de dette.
- **Le devis de la charrette en tient compte** : la colonne « Là-bas » affiche 📜 et le prix de la commande, et le
  débouché inclut la quantité commandée. Les tournées aussi.
- **Bilan honnête** : une première version comptait la dette reconnue comme de l'argent perdu. Dans un essai,
  une boulangerie de Clairmarché, qui n'avait que 12 d en caisse, avait reconnu 142 d de dette, et le récit
  annonçait « perte de 38 d ». Les sommes dues comptent désormais dans les ventes, avec la mention « payés ou
  reconnus en dette ».
- **Vérifié** :
  - 3 tests : délai, livraison par charrette avec comptes exacts, limite de trois ;
  - un essai dans le navigateur : la commande de grain est acceptée, le devis affiche 📜 12 d, la charrette
    part, et la commande est honorée à l'arrivée.
  - un fuzz de 4 689 jours simulés, avec 331 commandes prises par le joueur, dont 14 honorées, et des comptes
    exacts. Il a tourné avant la correction du bilan ; la suite complète, elle, a été relancée après.

## Phase 15 — un devis honnête, le risque des routes, moins de guerres (cinquième étape)

Un marchand simulé, avec 300 d de mise pendant 8 semaines dans 6 mondes, a d'abord **perdu de l'argent dans
les 6 mondes** en suivant le devis de la charrette. Le devis prenait le prix du vendeur le moins cher pour tout
le lot, et supposait que les acheteurs de là-bas prendraient tout, sans regarder leur stock ni leur caisse.

- **Le devis simule maintenant la vente** : chaque acheteur de la destination, avec sa caisse, sa place en stock
  et un prix qui baisse à mesure qu'il se remplit. Les commandes prises passent en premier, à leur prix. Les
  charrettes déjà en route vers la même ville sont déduites.
- **Le coût d'achat est exact** : on suit les vendeurs du moins cher au plus cher.
- **La colonne « Conseil »** donne la quantité la plus rentable, transport compris, et le gain attendu
  (« 45 → +81 d »). Un clic charge cette quantité. Sinon elle affiche « à perte ».
- **Risque de la route** : une ligne annonce le risque d'embuscade du jour (« Brigands : route sûre
  aujourd'hui », ou un pourcentage). Chaque homme d'escorte le réduit de 20 %, jusqu'à un plancher de 35 %.
- **Résultat du même marchand** : des gains dans les 6 mondes. Selon le monde :

  | Monde | Gain | Dettes reconnues en plus |
  |---|---|---|
  | 11 | +649 d | +159 d |
  | 12 | +201 d | +182 d |
  | 13 | +793 d | — |
  | 14 | +107 d | +52 d |
  | 15 | +147 d | +292 d |
  | 16 | +246 d | +67 d |

  Le revenu prévu est juste à 10–30 % près. Les écarts restants viennent surtout des embuscades sans escorte
  (environ 12 % des voyages, qui perdent la moitié de la cargaison).
- **Moins de guerres** (quatre maisons nobles depuis la première étape) :
  - un repos général de 56 jours suit toute guerre ;
  - une maison qui s'est battue dans les 112 derniers jours n'en déclare pas d'autre ;
  - un prétendant sans au moins 40 d de trésor ne soulève personne.

  Sur 16 ans et 6 mondes, on passe de 12 à 27 guerres par monde à 5 à 9. Il n'y a aucune mort de faim, les
  comptes sont exacts et l'intégrité est intacte.
- **Accords** : « 1 outil » et non « 1 outils », dans les pillages.
- **Vérifié** :
  - 221 tests ;
  - un fuzz de 4 536 jours, avec 276 affrètements, 126 tournées et 330 commandes prises, et des comptes exacts.
    Le fuzz agit au hasard : une seule de ces commandes a été honorée, contre 14 au fuzz précédent.
  - les anciennes sauvegardes se chargent ;
  - dans le navigateur, le devis vers Clairmarché tient dans le panneau, avec les colonnes Preneurs et Conseil
    et la ligne de risque.

## Phase 15 — remplir la charrette au mieux, avec prudence (sixième étape)

Jouée comme un joueur, la charrette montrait deux défauts :

- **Les conseils se prenaient bien par bien.** Cliquer sur chaque conseil remplissait d'abord la charrette de
  grain, et les biens suivants ne trouvaient plus de place.
- **Les conseils étaient trop gourmands.** Ils gardaient des unités qui ne rapportaient presque rien, sans
  compter les brigands.

Les changements :

- **« Remplir au mieux »** : le moteur (`bestLoad`) partage les 90 livres entre les biens, par gain à la livre.
  Un palier peut sauter plusieurs unités, car un acheteur plein fait chuter le prix d'un coup. Le partage tient
  compte de tes biens déjà chargés et de ta bourse, frais déduits. La ligne affiche le chargement et le gain
  espéré, frais payés, et prévient si le voyage ne couvrirait pas les frais.
- **Prudence**, dans ce partage, dans la colonne « Conseil » et pour l'intendant des tournées :
  - la recette tient compte du risque d'embuscade du jour, la moitié de la cargaison étant perdue en cas de
    défaite ;
  - chaque achat doit rapporter au moins 10 % de ce qu'il coûte, parce que les prix de là-bas auront bougé.

  Le premier jour d'une partie, les prix sont encore trop proches d'une ville à l'autre : rien n'est conseillé.
  Des écarts apparaissent ensuite.
- **Le conseil devient un bouton** dans sa colonne (« 45 → +81 d »). Avant, un bouton à part débordait du
  panneau.
- **Le total affiche le solde espéré** (ventes moins achats et frais), en vert ou en rouge.
- **Mesure** : le même marchand, avec 300 d de mise, 8 semaines et un voyage par jour, dans 6 mondes.

  | Monde | Conseils bien par bien, avant | Après, bien par bien | Après, « Remplir au mieux » |
  |---|---|---|---|
  | 11 | +38 d | +939 d | +1 142 d |
  | 12 | +526 d | +799 d | +765 d |
  | 13 | +456 d | +897 d | +1 035 d |
  | 14 | +715 d | +1 578 d | +1 404 d |
  | 15 | +347 d | +1 235 d | +1 081 d |
  | 16 | +915 d | +1 080 d | +762 d |
  | **Total** | **2 997 d** | **6 528 d** | **6 189 d** |

  Une première version de « Remplir au mieux », sans prudence, ne faisait que 2 614 d au total : remplir jusqu'à
  la dernière livre noyait les marchés.
- **Vérifié** :
  - 223 tests, dont 2 nouveaux : le chargement tient dans la charrette, ne dépasse ni les stocks ni la bourse,
    et rapporte au moins autant que le meilleur bien seul, en moins de 3 ms ;
  - un fuzz de 4 866 jours, avec des comptes exacts ;
  - 16 ans sur deux mondes, sans mort de faim, avec un argent et une intégrité exacts ;
  - dans le navigateur, sur la sauvegarde de référence : vers Clairmarché, 36 boisseaux de grain, 12 miches et
    2 outils, pour 465 d de ventes espérées contre 349 d engagés.

## Phase 15 — les PNJ choisissent leur posture en lice (septième étape)

Jusqu'ici, seul le joueur choisissait sa posture (frapper, coup puissant, parer, feinter). Ses adversaires
échangeaient des coups sans jamais varier.

- **Chaque PNJ choisit sa posture à chaque tour**, en lice comme entre deux PNJ :
  - le coléreux et celui qui est mené de plus de 8 points cherchent le coup puissant ;
  - le prudent et celui qui mène se couvrent ;
  - l'agile et le rusé tentent la feinte.

  Une part de hasard reste : même au calme, chacune des quatre postures sort.
- **L'adversaire du joueur montre sa posture** dans le récit de l'assaut (« Gaucher se met en garde. »).
- **Sa carte dit son jeu** : « sanguin, cherche le coup puissant », « prudent, se couvre volontiers », « vif, aime
  feinter », « jeu franc, sans détour ». Au joueur de lire son adversaire.
- **Mesure, honnête** : la part de tournois gagnés par le champion le plus titré de chaque monde ne change pas.
  Elle est de 33 % en moyenne sur 6 mondes et 16 ans, avant comme après (25 à 43 % selon le monde). Les
  meilleurs restent les meilleurs : les postures rendent les assauts lisibles et variés, sans redistribuer les
  titres.
- **Un test fragile réparé** : « un maître fait plus d'argent qu'un novice » se mesurait sur 3 mondes, avec un
  seuil de ×1,3. Or l'écart va de ×0,7 à ×2,6 selon le monde, et vaut ×1,30 en moyenne sur 9 mondes. Le
  moindre changement du hasard le faisait basculer. Il mesure maintenant 9 mondes, avec un seuil de ×1,15.
- **Vérifié** :
  - 225 tests, dont 2 nouveaux : le tempérament oriente la posture, et l'adversaire montre la sienne ;
  - 16 ans sur 6 mondes, sans mort de faim, avec un argent et une intégrité exacts. Les guerres sont entre 6 et
    11 : le hasard a changé de fil, et le monde 99 passe de 5 à 11 guerres. À surveiller.
  - un fuzz de 4 333 jours, avec des comptes exacts ;
  - les anciennes sauvegardes se chargent ;
  - dans le navigateur, un assaut contre Gaucher Delaval : sa carte affiche « jeu franc, sans détour », et le
    récit « Gaucher se met en garde. ».

## Phase 15 — mesurer la vitesse et la gagner sans rien changer (huitième étape)

La feuille de route prévoyait une simulation allégée des localités lointaines si un jour simulé dépassait
40 ms. Les simulations de 16 ans affichaient de 39 à 70 ms par jour, mais ce chiffre trompait :

- six simulations tournaient en même temps sur quatre processeurs ;
- elles passaient par tsx, qui ajoute à chaque appel entre modules un accesseur d'export et un nommage de
  fonction, soit environ 13 % du temps. Le jeu compilé par Vite n'a pas ce surcoût.

**Mesurée comme dans le jeu**, sur un code regroupé en un seul fichier, une simulation seule de 150 jours
coûtait 27 à 29 ms par jour pour environ 98 habitants.

- **Le point chaud** : avant de prêter, chaque PNJ vérifiait si l'emprunteur avait déjà fait défaut. Pour cela,
  il relisait tout ce qu'il savait, des centaines d'événements, pour chaque prêteur possible. Un index des
  défauts par débiteur, refait seulement quand la liste des événements change, donne la même réponse.
- **Résultat** : 20 ms par jour, soit 28 % de moins. La simulation allégée n'est pas nécessaire.
- **Le même monde, à l'octet près** :
  - la somme de contrôle de la sauvegarde est identique après 150 jours, sur deux mondes ;
  - deux simulations de 16 ans donnent exactement le même résultat qu'avant ;
  - le fuzz retrouve les mêmes chiffres, à l'unité.
- **Une piste écartée** : trier autrement les rumeurs à colporter semblait prometteur. Mesuré trois fois, c'était
  plus lent (24 ms contre 21). Abandonné.
- **Vérifié** : 226 tests, dont 1 nouveau. Un défaut se sait dès qu'il est appris, jamais avant, et l'index suit
  les nouveaux événements.

## Phase 15 — pas de maître unique du royaume (neuvième étape)

En comptant les guerres du monde 99 (11 au lieu de 5), on a trouvé un défaut plus grave : l'effet boule de neige.
Une maison qui gagne lève plus de tribut et plus de soldats, et gagne encore. Dans 5 mondes sur 6, une seule
maison régnait sur les 6 localités entre la 8ᵉ et la 12ᵉ année. Le jeu politique s'éteignait : plus de seigneur
rival à servir ni à défier.

- **Satiété** : une maison qui tient déjà la moitié du royaume ne conquiert plus par ambition. Elle ne se bat que
  pour reprendre une terre qu'elle revendique.
- **Coalition** : contre une telle maison, les autres maisons pèsent ensemble au moment de décider d'une guerre.
- **Pas de guerre sans trésor** : une maison sans au moins 40 d ne déclare plus la guerre. C'était déjà la règle
  des soulèvements. Les maisons dépossédées attaquaient chaque année, sans le sou, et étaient repoussées dès la
  première bataille : 6 fois de suite dans un monde.
- **Héritage des maisons éteintes** : les terres et le trésor vont ensemble à la maison vivante qui a le moins de
  terres. Avant, les terres allaient à la plus riche et le trésor à la première de la liste.
- **Mesure** : 6 mondes, 16 ans. Partage des localités entre les maisons, de la plus grande à la plus petite :

  | Monde | Avant, année 8 | Avant, année 16 | Après, année 8 | Après, année 16 |
  |---|---|---|---|---|
  | 1234 | 6 | 6 | 3/2/1 | 3/3 |
  | 2024 | 4/2 | 5/1 | 3/2/1 | 3/3 |
  | 42 | 5/1 | 6 | 3/2/1 | 3/2/1 |
  | 5 | 4/1/1 | 6 | 2/2/2 | 3/2/1 |
  | 7 | 6 | 6 | 3/2/1 | 3/3 |
  | 99 | 4/2 | 6 | 3/2/1 | 2/2/2 |

  On compte 4 à 12 guerres en 16 ans. Les terres changent encore de mains : reconquêtes, extinctions,
  soulèvements.
- **Prix à payer** : un chômage de 8 à 14 %, au lieu de 4 à 13 %. Il y a moins de tribut concentré dans une seule
  maison, donc moins d'ouvrages publics financés.
- **Un piège de test évité** : la première version du test « qui tient la moitié ne conquiert plus » passait même
  sans la règle. Le joueur, jamais nourri, mourait de faim, et le monde s'arrêtait. Le test fait maintenant
  tourner le monde en observateur, vérifie que 29 semaines se sont écoulées, et échoue bien si l'on retire la
  règle.
- **Vérifié** :
  - 228 tests, dont 2 nouveaux ;
  - 16 ans sur 6 mondes, sans mort de faim, avec un argent, des objets et une intégrité exacts ;
  - un fuzz de 4 333 jours, avec des comptes exacts ;
  - les anciennes sauvegardes se chargent ;
  - le jeu tourne dans le navigateur, sans erreur.

## Tests : plus jamais de monde figé (dixième étape)

Une partie se termine à la mort du joueur. Ensuite, faire avancer le temps ne simule plus rien. Un test qui
oublie de nourrir le joueur peut donc passer sur un monde figé, et ne rien prouver.

- **Audit** : une instrumentation provisoire a relevé chaque test qui faisait avancer une partie terminée, ou
  dont la partie s'arrêtait en route.
  - « Les requêtes apparaissent d'elles-mêmes » (phase 7) et « une carrière vécue » (phase 8) se figeaient dès
    la première semaine : 36 et 38 jours simulés pour rien.
  - Le chargement d'une ancienne sauvegarde (phase 15) perdait 497 heures sur 672.
  - L'escorte des charrettes et la réparation d'une sauvegarde perdaient quelques heures.
  - Le fuzz de la phase 6 n'est pas en cause : la mort y fait partie du jeu, et il s'arrête proprement.
- **Corrigés** : chaque test garde le joueur en vie, ou le fait vivre avec le pilote automatique, et vérifie que
  la partie continue. Le test de carrière vérifie maintenant ce que dit son titre : l'apprenti passe compagnon
  (en une semaine au fournil). Avant, il ne vérifiait que l'intégrité.
- **Découverte** : en mode observateur, aucune requête ne naît, car elles s'adressent au joueur. Le test des
  requêtes ne passait que grâce aux quelques jours vécus avant la mort du joueur.
- **Garde-fou permanent** : le moteur appelle un crochet (`kernelHooks.onFrozenAdvance`) quand on fait avancer
  une partie terminée. Dans le jeu, ce crochet est vide. Dans les tests, `tests/setup.ts` fait échouer le test
  avec un message clair, qui conseille de garder le joueur en vie ou de passer en observateur.
- **Vérifié** :
  - 229 tests, dont 1 pour le garde-fou lui-même ;
  - le fuzz complet passe sans déclencher le garde-fou ;
  - les anciennes sauvegardes se chargent.

## Phase 15 — des marchands qui tiennent (onzième étape)

Les maisons de commerce se faisaient saisir pour des dettes minuscules, et leurs voyages ne rapportaient
presque rien. On a trouvé trois causes :

1. **Le capital dormait en rayon.** La halle payait son propre stock comme si elle l'achetait au comptant,
   ce qui épuisait sa trésorerie. Désormais, le planificateur de chargement (le même que le bouton
   « Remplir au mieux » du joueur) prend d'abord le stock de la halle, qui ne coûte rien en argent. Il n'achète
   aux autres boutiques que ce qui reste rentable, à au moins 10 % de marge sur chaque lot.
2. **Une halle entière saisie pour 80 deniers.** Avant de saisir une boutique, le créancier prend d'abord des
   marchandises, à leur prix de référence, jusqu'à hauteur de la dette. La boutique n'est saisie que s'il
   reste plus de 30 deniers dus. Un emprunteur dont la caravane est sur la route n'emprunte plus.
3. **Des héritiers sans métier.** Un héritier qui reprend une boutique et n'a pas d'autre emploi en prend le
   métier, par exemple marchand pour une halle. Avant, une halle de Port-Morin restait aux mains d'un
   « sans emploi » qui ne commerçait jamais.

Mesures sur 6 mondes, 4 ans de simulation :

| | avant | après |
|---|---|---|
| voyages | 31 à 45 | 36 à 121 |
| solde des voyages | +46 à +510 d | +1 349 à +4 612 d |
| halles saisies | 3 à 5 | 0 à 1 |
| halles tenues par un marchand | 1 à 3 sur 6 | 4 à 6 sur 6 |

Les défauts de paiement restent nombreux (13 à 22), mais ils se règlent désormais en marchandises.
Sur 16 ans et 6 mondes, il n'y a eu aucune mort de faim, et le chômage est de 3 à 7 %. Effet secondaire :
le commerce rapporte davantage à tout le monde, si bien que l'écart entre un maître artisan et un novice
s'est réduit de ×1,30 à ×1,15. Le seuil du test a été abaissé à ×1,1 et la mesure réelle est notée.

## Phase 15 — le voyage de retour (douzième étape)

Au retour, les marchands chargeaient encore selon l'ancienne règle. Ils achetaient tout ce qui semblait dégager
1,5 denier de marge, d'après un prix deviné, sans tenir compte de ce que les acheteurs du pays prendraient
vraiment. Désormais, le retour se planifie comme l'aller. On simule la vente au pays, avec le risque de la
route, la règle des 10 % de marge par lot et le budget de la halle. On ne remplit que la place que laissent
les invendus.

Ce changement corrige aussi un bug latent : les invendus s'ajoutaient au chargement sans être comptés. Dans un
scénario de test, une charrette rentrait chargée de 136 livres pour une capacité de 90. Ce cas ne s'est produit
dans aucune simulation de 2 ans, mais un test le garde désormais.

Mesures sur 6 mondes, 4 ans de simulation, avant et après :

| | avant | après |
|---|---|---|
| solde des voyages (total des 6 mondes) | +15 162 d | +18 907 d |
| patrimoine des halles (caisse + stock, total) | 5 702 d | 5 855 d |
| chargement maximal au retour (3 mondes) | 36 à 80 livres | 89 à 90 livres |

L'effet est modeste et varie d'un monde à l'autre : le solde des voyages baisse dans le monde 99 et
augmente dans les autres. Sur 16 ans et 6 mondes, il n'y a eu aucune mort de faim, et le chômage est de 2 à 6 %.

## Phase 15 — les convois de grain pillés (story 001, convois de grain à escorter)

Première des trois stories de `production/epics/kingdom-zero/` (fonctionnalité 8 du brief, `design/game-brief.md`).

- **Les brigands guettent aussi le grain.** Un convoi de grain en route suit le plus court chemin ; à chaque heure, la
  bande qui tient la route peut l'attaquer, avec le même calcul de risque que pour les caravanes, réduit de moitié
  (un convoi de grain rapporte moins). Sans défenseur, les brigands emportent la moitié de la cargaison ; avec une
  escorte ou une patrouille sur la route, un combat se livre, et des défenseurs victorieux sauvent tout le grain.
  Un convoi n'est attaqué qu'une fois par trajet.
- **Rien n'est créé ni perdu** : le grain pillé passe de la cargaison au butin de la bande (`gangs.ts`,
  `grainConvoyAmbushes`).
- **La localité qui attendait le grain l'apprend** (tous ses habitants sont témoins du fait), son seigneur fait
  patrouiller la route, et un convoi d'urgence pillé peut repartir sans attendre le délai habituel de trois jours.
- **L'escorte** : chaque garde d'un convoi réduit le risque d'un cinquième (jusqu'aux deux tiers). Le joueur pourra
  s'engager comme escorte à la story 002.
- **Mesure** (3 simulations de 16 ans, graines 42, 7 et 11) : 9 convois pillés sur 45, 97 rations perdues sur 698,
  un convoi sauvé par une patrouille ; aucune mort de faim, argent et objets exacts, intégrité 0, 25,5 à 26,9 ms
  par jour simulé (budget : 40 ms). Une sauvegarde faite avant ce changement, avec un convoi en route, se charge et
  la partie continue.
- **Le pilote paie d'abord la solde de tes hommes d'armes.** Le scénario « seigneur au pilote automatique » montrait
  qu'un hasard défavorable suffisait à vider la bourse du joueur : ses hommes partaient faute de solde alors que son
  affaire avait encore de l'argent (2 mondes sur 10). Chaque matin, l'intendant garde maintenant dans ta bourse deux
  nuits de solde et de quoi manger, quitte à entamer la réserve de ta caisse ; sur ces 10 mondes, plus personne ne part.
- **Test plus solide** : « un maître fait plus d'argent qu'un novice » se mesure sur 18 mondes au lieu de 9 (×1,19) ;
  sur 9 mondes, un seul convoi pillé près du fournil faisait passer la moyenne de ×1,22 à ×1,08.
- Tests : `tests/convois-pillage.test.ts` (6 tests, qui échouent tous sans le changement).
- Constat vu pendant l'enquête : « donne une miche de pain à Perrine Fournier, affamé ». Corrigé le 12/12 : le message
  d'entraide et l'activité « Affamée et sans le sou » s'accordent au féminin (`npc.ts`, `tests/accords-entraide.test.ts`,
  qui échouait avant la correction).

## Phase 15 — escorter un convoi (story 002, convois de grain à escorter)

Deuxième des trois stories de `production/epics/kingdom-zero/`.

- **S'engager comme escorte.** Quand un convoi de grain ou une caravane marchande part de la localité où tu te
  trouves (depuis moins de 2 h, et s'il reste au moins 1 h de route), un bouton « 🛡 Escorter… vers X » apparaît
  dans les actions, avec la solde et la durée ; l'infobulle donne la cargaison. Les caravanes ont été ajoutées par
  Stéphane : les convois de grain seuls partent 2 à 4 fois en deux ans dans tout le royaume.
- **La route avec le convoi** : même trajet, même heure d'arrivée. Le risque d'embuscade est celui du convoi
  (moitié moindre pour le grain), réduit par ses gardes : toi et tes hommes d'armes. Pendant ce temps, les
  embuscades des PNJ laissent ce convoi de côté (`escort.ts`, `escortConvoy`).
- **L'embuscade se joue au tour par tour**, avec le combat existant et tes hommes d'armes. Brigands mis en fuite,
  rançon payée ou brigand ami qui te reconnaît : le convoi passe. Fuir, se rendre ou tomber : le convoi est perdu,
  les brigands emportent la moitié de la cargaison (et la moitié de la bourse du marchand pour une caravane),
  et le récit dit « Le convoi est perdu… Pas de solde. »
- **Convoi sauvé** : la halle qui affrète le convoi verse la solde (au plus ce que contient sa caisse), le combat
  progresse, et chaque habitant de la localité secourue t'en sait gré (+4 d'affinité et de confiance).
- **Solde** : 1,5 d par heure de route, au moins 6 d (de 6 à 18 d, 9 d en moyenne). Sur 120 jours (graine 42), une
  offre est visible pendant 51 à 83 heures selon la localité, soit environ une fenêtre de 2 h tous les deux jours.
- **Le pilote ne s'engage jamais**, et une escorte en cours (l'embuscade) l'arrête comme les autres imprévus.
  Une partie sauvegardée pendant l'embuscade se recharge au même point.
- **Mesure** : 3 simulations de 16 ans (graines 42, 7 et 11), mêmes résultats que la story 001 (le pilote n'escorte
  pas) : aucune mort de faim, argent et objets exacts, intégrité 0 ; 29,2 ms par jour simulé (graine 42, seule sur
  la machine ; budget : 40 ms). Une sauvegarde d'avant la story, avec une embuscade de voyage en cours, se charge,
  se termine et tourne 30 jours sans écart.
- Tests : `tests/convois-escorte.test.ts` (10 tests ; celui qui protège le convoi des embuscades PNJ échoue sans le
  changement). Captures : `production/qa/evidence/story-002-*.png` (mobile 390 × 844 et ordinateur : offre, arrivée,
  embuscade, issue).
- Constat vu en jouant la scène : un débutant seul contre trois brigands tombe presque toujours ; l'offre ne
  disait rien du danger de la route. Réglé à la story 003 : l'offre annonce « route sûre », « peu sûre » ou « dangereuse ».

## Phase 15 — les convois sur mobile (story 003, convois de grain à escorter)

Troisième et dernière story de `production/epics/kingdom-zero/` : la fonctionnalité 8 du brief est complète.

- **L'offre en une phrase, un seul bouton** (comme « Y aller », C115) : « Le convoi de grain de Saint-Aubin-sur-Loue
  part pour Valcendre : 8 d de solde, 5 h de route, route peu sûre. » puis « 🛡 Escorter ». Le cadre passe au rouge
  quand la route est dangereuse ; la cargaison est dans l'infobulle. Espaces insécables : « 5 h » ne se coupe plus
  en fin de ligne.
- **Le danger de la route** (choix laissé à Claude par Stéphane) : probabilité d'embuscade sur le trajet, avec toi et
  tes hommes d'armes comme gardes ; « sûre » sous 5 %, « dangereuse » au-delà de 20 %. Sur 120 jours (graine 42) :
  74 % des offres sûres, 13 % peu sûres, 13 % dangereuses.
- **Le récit en phrases courtes** : « Tu pars avec le convoi… Embuscade sur … ! », « Le convoi est perdu : les
  brigands emportent 10 boisseaux de grain. Pas de solde. », « Tu escortes le convoi… : 5 h, sans encombre. Halle du
  Marché te verse 8 d. Valcendre t'en sait gré. » La notification « Nouvelle » qui répétait le récit ne s'affiche plus.
- **Un pillage qui touche ta localité t'est signalé** : si tu vis là où le grain était attendu, ou si tu t'y trouves,
  tu es témoin du pillage, et une notification l'annonce.
- Mesures : bouton de 44 px de haut, aucun défilement horizontal en 390 × 844 ni en 1280 × 800, aucune erreur dans
  la console ; 301 tests ; 3 simulations de 16 ans sans écart (0 mort de faim, argent et objets exacts), 30,9 ms par
  jour simulé (graine 42, seule sur la machine). Captures : `production/qa/evidence/convois-sur-mobile-*.png`.
- Idée laissée de côté : annoncer à l'auberge les départs à venir, pour qu'on puisse les attendre (une nouvelle règle,
  à proposer comme fonctionnalité).

## Réputation par localité — le calcul (story 004, fonctionnalité 9 du brief)

Première des trois stories 004 à 006 de `production/epics/kingdom-zero/`.

- **La réputation se compte ville par ville** : `localReputation(state, id, localité)` applique la formule de la
  réputation d'ensemble (moyenne de l'affinité et de la confiance, sous dix connaissances les autres comptent comme
  neutres) aux seuls habitants de la localité ; `reputationByPlace` donne une ligne par localité avec son palier
  accordé au sexe (« Respecté à Valcendre », « Inconnue à Port-Morin »). Rien n'est sauvegardé : tout se calcule.
- **Un service rendu ne compte que là où on l'a su** : un convoi escorté jusqu'à Valcendre fait monter la réputation
  de Valcendre et laisse celle de Port-Morin inchangée.
- La réputation d'ensemble, le rang « Notable » et l'affichage actuel ne changent pas ; l'affichage par localité
  est la story 005, les effets en jeu la story 006.
- Vérifié : `tests/reputation-locale.test.ts` (5 tests) ; une partie du code d'avant la story (28 jours au pilote)
  se charge et affiche ses réputations locales ; 3 simulations de 16 ans (graines 42, 7 et 11) inchangées : aucune
  mort de faim, argent et objets exacts, intégrité 0, 33,8 à 36,1 ms par jour simulé (budget : 40 ms).

### Playtest du 12 décembre — la joueuse sociale (téléphone, 390 × 844)

Profil *social* (méthodique, va vers les gens), joueuse « Beau parleur ».

| ID | Type | Gravité | Ce qui arrive au joueur | Statut |
|---|---|---|---|---|
| C121 | Équilibrage | 2 | Au pilote, on rencontre très peu de monde : 2 connaissances après 9 jours de travail (et « Beau parleur »), 1 seule après 28 jours dans une simulation. La réputation reste « Inconnue » ou « Ordinaire » partout, ce qui viderait de son sens la réputation par localité. Bavarder, lui, marche bien (Perrine passe « Cordiale » en deux échanges). | corrigé (story 006) : 17 à 20 connaissances après un mois de pilote |
| C122 | Confusion | 4 | Choisir « Femme » à la création laisse le prénom par défaut « Aymeric » ; le récit dit « Une nouvelle vie commence… pour Aymeric de Nulle-Part ». | corrigé et vérifié en jeu : un prénom proposé par le jeu suit le sexe choisi (« Aélis »), un prénom tapé reste tel quel (`nameForSex`, `src/ui/CharacterCreation.tsx` ; `tests/creation-prenom.test.ts`) |

Points forts : textes de création au féminin dès qu'on choisit « Femme » ; partie gardée après rechargement ;
aucune erreur dans la console.

## Réputation par localité — à l'écran (story 005)

- **La fiche Personnage** montre, sous la réputation d'ensemble, une ligne par localité où quelqu'un connaît le
  personnage (« **Respectée** à Valcendre · 12 personnes »), accordée au sexe, puis « Inconnue ailleurs » pour le
  reste (« Inconnu partout pour l'instant » quand personne ne le connaît).
- **La barre du haut** montre la réputation dans la localité où l'on se trouve, avec son nom (« Sereine · Mal vue
  à Saint-Aubin-sur-Loue ») ; en route, celle de la localité du domicile.
- Vérifié : 390 × 844 et 1280 × 800 sans défilement horizontal ni erreur de console ; captures
  `production/qa/evidence/reputation-{barre,fiche}-{390x844,1280x800}.png`.

## Une histoire personnelle : le passé de « de Nulle-Part » (stories 007 à 009, fonctionnalité 10 du brief)

- **Quatre chapitres**, ouverts une fois chacun et dans l'ordre, à des étapes de vie qui existent déjà
  (`src/engine/story.ts`) :

| Chapitre | S'ouvre quand… | Choix |
|---|---|---|
| Le médaillon | premiers deniers (20 d, une place ou une journée de travail) | demander à l'ancien ce qu'il sait ; cacher le médaillon ; le vendre au marché (30 d, payés par sa caisse) |
| L'homme qui pose des questions | une place sous contrat | aller à sa rencontre ; le laisser chercher ; payer un gamin pour le suivre (5 d) |
| La lettre de l'hospice | un toit à soi (loué, acheté, ou le foyer du conjoint) | répondre et demander à être reçu ; brûler la lettre ; envoyer 10 d à l'hospice |
| Le sang de Nulle-Part | un foyer (mariage) ou la maîtrise d'un métier | être reconnu par la maison ; garder son nom ; réclamer sa part d'héritage (jusqu'à 80 d, pris sur le trésor de la maison) |

- Le récit met en scène des personnes réelles de la partie : l'habitant le plus âgé de la localité, un
  homme de la maison noble du passé (la plus ancienne maison dont le siège n'est pas la localité du joueur),
  puis son seigneur. Chaque choix a des effets comptés (relations, opinion d'une localité, argent pris sur une
  caisse existante) et la suite du récit s'en souvient (le médaillon vendu, la lettre lue ou brûlée).
- Au moins deux jours entre deux chapitres ; un chapitre ne s'ouvre qu'entre 7 h et 21 h, jamais sur la route,
  en prison, pendant le sommeil, une rencontre ou une succession, ni en mode observateur. Le hasard n'y joue
  aucun rôle : le monde simulé reste le même.
- **À l'écran (story 008)** : le chapitre s'ouvre dans une fenêtre (« Ton histoire · chapitre 1 sur 4 »), ses
  choix en boutons de 44 px ; un choix impossible est grisé avec sa raison. « Plus tard » ou Échap le met de côté :
  Journal → « Ton histoire » le rappelle (« Lire le chapitre ») et relit les chapitres vécus avec le choix fait.
  Vérifié en navigateur à 390 × 844 et 1280 × 800 (captures `production/qa/evidence/histoire-*.png`).
- Vérifié (story 007) : `tests/histoire.test.ts` (8 tests : ordre et délai, effets, économie fermée, accord au
  féminin, sauvegarde, partie sans histoire).
- **Pilote et lignée (story 009)** : au pilote, un chapitre qui s'ouvre arrête le cours des jours, comme une
  rencontre (« Un chapitre de ton histoire s'ouvre : le cours des jours s'arrête pour que tu y répondes. ») ; un
  chapitre mis de côté ne l'arrête plus. L'héritier ne rouvre pas l'histoire de son parent ; elle reste lisible
  dans « Ton histoire », marquée de sa génération. Deux anciens tests qui vivaient une semaine au pilote en
  tiennent compte (`tests/phase5.test.ts`, `tests/mercenaires.test.ts`).
- Vérifié (story 009) : 11 tests dans `tests/histoire.test.ts` ; 3 simulations de 16 ans (graines 42, 7, 11)
  identiques à avant, 31,6 à 32,6 ms par jour ; une partie écrite par le code d'avant la fonctionnalité se
  charge, ouvre le chapitre 1 au pilote, puis continue (intégrité 0) ; en jeu sur téléphone, une nouvelle partie
  au pilote ouvre « Le médaillon » dès la première semaine et « L'homme qui pose des questions » la suivante,
  sans erreur de console.

## Réputation par localité — elle ouvre ou ferme des portes (story 006)

- **Le nom précède le joueur** : un habitant qui le rencontre pour la première fois part de la moitié de sa
  réputation dans sa localité (`REP_FIRST_IMPRESSION`, `ensureRelation`, `src/engine/social.ts`), en bien comme
  en mal. Entre PNJ, rien ne change : on part toujours de zéro.
- **Embauche** : un patron qui ne connaît pas encore le joueur l'engage comme compagnon s'il est « Apprécié » ou
  mieux dans la localité (« Tu es respectée à Valcendre : Gautier t'engage sur ta réputation. ») et le refuse s'il
  y est « Mal vu » ou pire (« À Valcendre, tu es mal vue : … ne veut pas t'engager sur ta réputation. »). L'offre
  le dit avant de signer (« on t'engage sur ta réputation »).
- **Au pilote, on se fait connaître** : une soirée sur trois (`PILOT_TAVERN_EVERY_DAYS`, `src/engine/npc.ts`) le
  joueur passe à l'auberge, et à l'auberge il bavarde avec ses voisins de table selon la règle de l'action
  « Bavarder » (avant, il y restait muet). Mesuré sur 28 jours, graines 42, 7, 11, 3 et 5 : de 2–15 à 17–20
  connaissances ; la réputation reste « Ordinaire » (score 4 à 5). Bourse finale inchangée sur 5 graines sur 6 ;
  la sixième diverge (forge en faillite, renvoi au jour 15 : 452 → 250 d).
- Vérifié : `tests/reputation-portes.test.ts` (8 tests, dont 6 vus échouer sans la story) ; 3 simulations de
  16 ans (graines 42, 7, 11) : aucune mort de faim, argent et objets exacts, intégrité 0, 33,6 à 36,4 ms par jour ;
  une partie écrite par le code d'avant la story se charge et continue 7 jours au pilote (intégrité 0) ; captures
  `production/qa/evidence/reputation-embauche-{,signee-}{390x844,1280x800}.png`, sans défilement horizontal ni
  erreur de console.

## Des habitants s'engagent comme escortes (stories 010 et 011, fonctionnalité 11 du brief)

- **Qui** : au départ d'un convoi de grain ou d'une caravane marchande sur une route qui n'est pas sûre (risque
  ≥ `ESCORT_SAFE_RISK`), un ou deux habitants de la localité s'engagent (`NPC_ESCORT_MAX`, `hireNpcEscorts`,
  `src/engine/escort.ts`). Il leur faut 18 à 55 ans, la santé, un peu de métier des armes
  (`NPC_ESCORT_MIN_COMBAT`) et du temps : sans place ce jour-là, ou garde qui n'est pas à son poste, ou soldat
  qui ne patrouille pas. Personne d'une bande, aucun seigneur.
- **Qui paie** : le marché pour le grain, le marchand pour sa caravane, la même solde que celle offerte au
  joueur, versée au départ, de caisse à bourse. Chacun garde une réserve (`NPC_ESCORT_MARKET_KEEP`,
  `NPC_ESCORT_PURSE_KEEP`).
- **Ils font la route** : heure après heure sur la route du convoi (`moveNpcEscorts`), comptés comme gardes en
  cas d'embuscade, puis ils rentrent chez eux. Si le joueur escorte le même convoi, l'offre le dit (« Déjà escorté
  par … ») et ils se battent à ses côtés dans la rencontre.
- **Mesure (story 011)** : 3 simulations de 16 ans, avant (story 009) → après (stories 010 à 012). Les mondes
  divergent dès le premier engagement : les écarts sont surtout du hasard, pas un effet des escortes.

| Graine | Escortes engagées | Convois de grain pillés | Caravanes pillées | Sans place | Bandes | ms par jour |
|---|---|---|---|---|---|---|
| 42 | 0 → 7 | 2 sur 6 → 2 sur 5 | 4,1 % → 2,7 % | 16,4 % → 14,4 % | 1 → 1 | 25,9 → 34,8 |
| 7 | 0 → 13 | 3 sur 20 → 1 sur 11 | 2,8 % → 2,5 % | 13,8 % → 17,3 % | 1 → 1 | 25,9 → 33,4 |
| 11 | 0 → 7 | 4 sur 19 → 1 sur 3 | 4,1 % → 2,7 % | 14,3 % → 14,2 % | 1 → 1 | 29,2 → 33,5 |

  Aucune mort de faim, argent et objets exacts, intégrité 0, sous le budget de 40 ms par jour. Les habitants
  s'engagent rarement : peu de départs ont lieu sur une route dangereuse, et souvent personne n'est libre ce
  jour-là. La bande garde son butin (une bande sur chaque graine, avant comme après). Le temps par jour monte
  d'environ 6 ms.
- Correctif trouvé pendant la mesure : le premier filtre écartait tout habitant ayant un employeur, donc les gardes
  hors service ; sur la graine 42, personne ne s'engageait en seize ans. Le test « un garde du manoir hors
  service peut s'engager » l'a vu échouer avant correction.
- Vérifié : `tests/escortes-habitants.test.ts` (6 tests) ; une partie d'avant la story se charge et vit 14 jours
  (intégrité 0, argent exact). Test adapté : `tests/playtest-intendant.test.ts` garantit l'argent de la
  fondation, que le pilote gagne moins dans le monde changé.

## L'auberge annonce les départs (story 012, fonctionnalité 12 du brief)

- **Le marchand charge le matin, part à midi** : à 7 h il choisit sa destination et achète sa cargaison comme
  avant (`merchantsPlanTrips`, `src/engine/trade.ts`). La charrette reste en chargement (`status: 'loading'`)
  et prend la route à midi (`TRIP_DEPART_HOUR`, `departLoadedCaravans`). La cargaison chargée compte déjà dans
  le bilan matière et dans les ventes prévues des autres marchands.
- **Le marché commande son grain le samedi** (décision de Stéphane, option 2) : le convoi de routine, qui partait
  le lundi à minuit, est payé et chargé le samedi (`GRAIN_ORDER_WEEKDAY`, `grainConvoy`,
  `src/engine/incidents.ts`) et part le lundi à 7 h (`GRAIN_CONVOY_DEPART_HOUR`, `departOrderedConvoys`). En
  attendant (`pending`), il n'est pas sur la route : ni pillé, ni sur la carte, ni offert à l'escorte, et il ne
  compte pas dans les vivres en route, pour qu'une disette du dimanche déclenche encore un convoi d'urgence. Les
  habitants s'engagent comme escorte au départ. Les convois d'urgence ne s'annoncent pas : on ne les prévoit pas.
- **Ce que dit l'auberge** : « Départs annoncés », une carte sous les mercenaires : charrettes du jour (marchand,
  destination, heure, cargaison) et convois de grain commandés (« Convoi de grain · pour Hautepierre · lundi à
  07h00 · 49 boisseaux de grain, commandés par Hautepierre »), deux jours avant leur départ
  (`announcedDepartures`, `src/ui/Departures.tsx`). Une phrase : « Au départ, tu pourras proposer ton escorte,
  contre une solde. »
- **Rien n'est annoncé qui ne partira pas** : la cargaison est déjà achetée. Seule exception : un marchand mort
  ou en geôle avant midi ; sa charrette est déchargée à sa halle, sans rien perdre.
- **Pourquoi pas la veille pour les caravanes** : une annonce le soir pour le lendemain a été essayée et
  abandonnée. Le soir, les acheteurs de la destination ont plus d'argent qu'à l'aube (108 d contre 84 d pour 12
  boisseaux sur la graine 7) : la moitié des marchands tenus par leur parole partaient à vide.
- **Mesure** (3 simulations de 16 ans, graines 11, 42, 7, avec les commandes du samedi) : aucune mort de faim,
  argent et objets exacts, intégrité 0, 35,2 à 37,8 ms par jour ; 0 à 11 convois de grain en seize ans (dont 1
  pillé sur 11 et 1 sur 7), 17 à 31 engagements d'habitants comme escorte, sans place 14,2 à 16,7 %, une bande
  par graine.
- Vérifié : `tests/annonces-departs.test.ts` (4 tests : chaque charrette annoncée part à midi avec sa destination
  et sa cargaison, sur 2 × 30 jours ; l'annonce disparaît au départ ; un marchand mort laisse sa cargaison à la
  halle ; un convoi commandé le samedi est annoncé, n'est pas pillé avant son départ et part le lundi à 7 h tel
  qu'annoncé). Les variantes cassées ont été vues échouer. Une partie d'avant la story se charge et vit 14 jours
  (intégrité 0, argent exact). Tests adaptés : `tests/phase3.test.ts` attend le départ de midi ;
  `tests/phase15-caravanes.test.ts` organise l'écart de prix de sa tournée au lieu de compter sur celui du
  moment ; `tests/phase15-postures.test.ts` lit aussi le message du dernier tour de l'assaut, qui emportait la
  posture de l'adversaire. Captures `production/qa/evidence/departs-annonces-{390x844,1280x800}.png`, sans
  défilement horizontal ni erreur de console.

## Playtest du 5 décembre — les premières minutes (profil débutant)

On a joué les premières heures d'une partie comme un joueur, à la souris et au clavier, à 1 280 × 720, en
partant de captures d'écran. Le parcours donne ceci : création du personnage, achat de pain, apprentissage
au fournil, 10 heures de travail, une soirée à l'auberge, puis un rechargement de la page.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C1 | Trois achats identiques empilaient trois notifications identiques | 3 | Les notifications identiques n'en font qu'une, avec un compteur « ×3 » | corrigé et vérifié en jeu |
| C2 | À 17 h le premier jour, quatre annonces de tournoi couvraient la moitié de la carte | 3 | Trois annonces ou plus du même genre n'en font qu'une, et la pile reste à trois notifications | corrigé et vérifié en jeu |
| C3 | Durées de route affichées « 7 h 8 » | 4 | Affichées « 7 h 08 » | corrigé et vérifié en jeu |
| C4 | Avec un long nom de lieu, la barre du haut passait sur deux lignes et les boutons sautaient | 3 | La pastille de saison, qui répétait la date, est masquée entre 901 et 1 440 px ; un nom de lieu trop long est coupé | corrigé et vérifié en jeu |
| C5 | Après un rechargement, le récit affichait « Tu arrives au petit matin, sans un denier », quelle que soit l'heure | 4 | Le récit indique la date, l'heure, le lieu et l'argent de la partie reprise | corrigé et vérifié en jeu |

Points forts relevés : l'objectif guide bien les premiers pas (manger, puis apprentissage), la partie est
gardée après un rechargement, et la console n'a affiché aucune erreur.

Reste ouvert : la réputation affichée passe de « Apprécié » à « Ordinaire » juste après avoir trinqué, ce
qui déroute. Ce n'est pas corrigé. *(Réglé depuis : sous dix connaissances, les autres comptent comme neutres ;
voir le commentaire de `reputation`, `src/engine/social.ts`.)*

## Playtest du 5 décembre, deuxième boucle — le joueur pressé

Profil *pressé* : on enchaîne « Vivre une semaine » trois fois, puis « Vivre une saison », sans lire.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C6 | Des nouvelles sans rapport entre elles étaient regroupées « du même genre » sous le titre générique « Nouvelle » | 3 | Les titres génériques (Nouvelle, Fait majeur, C'est fait, Impossible) ne se regroupent plus | corrigé, testé, non revu en jeu |
| C7 | En pilote automatique, on passe maître boulanger en 6 semaines et l'on a 1 500 d au jour 50 | 2 | Aucune correction : c'est une conséquence de la courbe d'expérience adoucie, retrouvée par dichotomie. Décision de Stéphane (5 décembre) : on garde ce rythme. Mesuré alors sur 5 mondes : maître en semaine 7, contremaître en semaine 12 ; exiger 12 et 24 semaines satisfaisantes aurait donné les semaines 13 et 25 | clos, rythme conservé |
| C8 | Trinquer avec vingt inconnus bienveillants faisait tomber la réputation de « Apprécié » à « Ordinaire » | 3 | La réputation compte au moins dix avis : sous dix connaissances, les autres comptent comme neutres | corrigé et testé |

**À décider :** veut-on revenir à un rythme proche de l'ancien (maître vers la semaine 12) ? Par exemple,
en exigeant huit semaines satisfaisantes au lieu de quatre pour passer maître, sans toucher à la courbe
d'expérience.

## Playtest du 5 décembre, troisième boucle — le joueur méthodique et sa première affaire

On reprend la partie du joueur pressé, qui a 1 500 d, et on explore pour savoir quoi faire de cet argent.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C10 | Le cadre « Fonder un établissement » paraissait vide : c'était un panneau repliable sans triangle | 2 | Les panneaux repliables à titre de section ont un triangle ▸/▾ | corrigé et vérifié en jeu |
| C11 | « Tu fondes Boulangerie de Nulle-Part, à Fournil de Perrine » | 4 | « Tu fondes Boulangerie de Nulle-Part à Valcendre, près de Fournil de Perrine » | corrigé, non revu en jeu |
| C12 | Au pilote automatique, la boutique d'un joueur riche se vidait et renvoyait son ouvrière, faute de caisse | 2 | L'intendant renfloue l'affaire de la bourse du joueur, comme le font les patrons PNJ, tant qu'elle se lance (4 semaines) ou qu'elle a gagné de l'argent la semaine passée. Sans ouvrier, il la remonte à 1,3 fois sa réserve, juste assez pour embaucher. Le joueur garde au moins 180 d en poche | corrigé et vérifié en jeu (caisse 44 → 63 d, une ouvrière embauchée) |

Mesure de C12 sur 6 mondes : le joueur vit 6 semaines, fonde une boulangerie, puis vit encore 8 semaines.
À la 8e semaine, les six boutiques sont toujours à lui. Leur caisse totale est de 1 411 d, contre 295 d
sans la règle. Le coût pour la bourse du joueur est d'environ 440 d par monde sur ces 8 semaines. Dans un
bourg où le pain est déjà bien servi, la boutique reste souvent sans ouvrier : c'est le marché, pas un bug.

## Playtest du 5 décembre, quatrième boucle — le casseur sur téléphone (390 × 844)

On joue au doigt sur un écran de téléphone : prénom vidé, prénom à rallonge, tous les atouts, âge maximal,
double-clics, rechargements, et une nouvelle partie lancée en pleine partie.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C13 | Prénom vide : « Commencer » est grisé sans dire pourquoi, et le clic ne fait rien | 3 | Un message sous le bouton dit ce qui manque (prénom, nom, ou les deux), ou propose « Au hasard » | corrigé et vérifié en jeu |
| C14 | Un double-clic sur la carte surlignait en bleu le nom du lieu | 4 | Le texte de la carte n'est plus sélectionnable | corrigé et vérifié en jeu |
| C15 | Sur téléphone, la confirmation de « Nouvelle partie » apparaissait sous le bas de l'écran : le clic semblait sans effet | 3 | La fenêtre défile jusqu'à la confirmation | corrigé et vérifié en jeu |
| C16 | Les notifications passaient au-dessus des fenêtres et cachaient le lien « Annuler » | 4 | Les notifications passent sous les fenêtres, qui affichent déjà leurs propres résultats | corrigé et vérifié en jeu |

Ce qui tient bien : un double-clic ne déplace qu'une fois, un prénom trop long est coupé proprement, la
partie survit aux rechargements, et la nouvelle partie demande une confirmation.

**Cinquième boucle, toujours sur téléphone.**

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| — | La barre du haut occupait près de 40 % de l'écran (320 px) | 3 | Barre compacte : blason et pastille de saison masqués, jauges sur une seule ligne. Elle mesure environ 155 px | corrigé et vérifié en jeu |
| C17 | En-têtes du tableau de marchandises coupés (« STOC », « ACHA ») | 3 | En-têtes resserrés sur téléphone | corrigé et vérifié en jeu |
| C18 | Des boutons coupaient leurs mots en deux (« apprentissa-ge », « Rachet-er »), et « 2 h » passait sur deux lignes | 3 | Les boutons gardent leurs mots entiers | corrigé et vérifié en jeu |

Sixième boucle : la zone tactile de chaque lieu est plus large que son disque (rayon 46 au lieu de 30 sur la
carte locale, sans chevauchement : les deux lieux les plus proches sont à 131 unités). Un tapotement à 15 px
de l'icône mène au lieu. Vérifié en jeu.

## Playtest du 5 décembre, septième boucle — le voyageur

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C19 | Un seul clic sur la carte de la région lançait 6 h de route, sans rien dire du risque ni des heures de travail manquées | 3 | Un voyage vers une autre localité se confirme d'abord. La carte de confirmation indique la durée, le risque d'embuscade et la place qui attendra ; un clic dans la localité reste immédiat. Le risque affiché est calculé par la même fonction que le tirage au sort, et le tirage est inchangé : les simulations de 16 ans sont identiques | corrigé et vérifié en jeu |

## Playtest du 5 décembre, huitième boucle — le négociant

Profil méthodique, à la Halle de Valcendre, avec 204 d en poche.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C20 | Les en-têtes des tableaux de la boutique se coupaient en deux lignes (« Rev/ente ») | 4 | En-têtes sur une ligne, lettres moins espacées | corrigé et vérifié en jeu |
| C21 | Rien à la Halle n'indiquait qu'on peut affréter une charrette ; le formulaire était caché au fond de l'onglet Affaires | 3 | Lien « affréter une charrette vers une autre localité… » sous la Halle : il ouvre l'onglet Affaires sur le formulaire | corrigé et vérifié en jeu |
| C22 | La colonne « Conseil » proposait 45 boisseaux pour +38 d alors que « Remplir au mieux » n'en chargeait que 2, car le conseil ignorait la bourse du joueur | 2 | Le conseil se limite à ce que la bourse paie, frais de charrette et de charretier déduits. Bois-Noir affiche maintenant « 2 → +3 d », comme le chargement proposé | corrigé et vérifié en jeu |

## Playtest du 5 décembre, neuvième boucle — le casseur sur téléphone

Profil casseur, écran de 390 × 844 : prénom trop long, double clic sur « Commencer », rechargement
juste après 8 h de travail, clics répétés sur « Manger », « Vivre une saison » sans provisions.
Points forts : la partie se crée une seule fois, le rechargement garde l'heure et la bourse, « Manger »
se grise dès que la besace est vide, et la confirmation de voyage tient dans l'écran.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C24 | Après « Vivre une saison », trois notifications couvraient 40 % de l'écran du téléphone | 3 | Sur téléphone, deux notifications au plus, plus serrées, et trois lignes de texte chacune (le journal garde tout) | corrigé et vérifié en jeu |
| C25 | Sur téléphone, la carte tient dans un tiers de sa taille : les noms des lieux tombaient à 5 px, illisibles | 3 | Noms grossis sur petit écran (19 unités sur la carte locale, 30 sur la région) ; les noms des routes et des maisons seigneuriales, illisibles à cette taille, sont masqués. Un premier essai plus gros faisait se chevaucher les noms de la carte locale : il a été réduit | corrigé et vérifié en jeu |
| C26 | Sur téléphone, des raccourcis clavier s'affichaient (« touche 9 », « K / L ») | 4 | Retirés de l'objectif ; dans le registre, la mention des touches est masquée sur petit écran | corrigé et vérifié en jeu |

## Playtest du 5 décembre, dixième boucle — le pressé sur téléphone

Profil pressé, même partie (boulanger, 1 080 d) : lots de « Vivre une semaine » enchaînés au même endroit
de l'écran, passage à l'auberge.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C27 | Un lot de 3 × « Vivre une semaine » n'en faisait qu'une : le résumé de la semaine allongeait le récit, les boutons descendaient, et le 2e tapotement mangeait une miche de pain. De même, « Trinquer à la fête » apparaissait en 2e position et décalait tout | 3 | Le récit a une hauteur fixe (200 px, avec défilement) ; les gestes du moment (fête, tournoi, patrouille, bois) viennent après les six boutons fixes. Rejoué : 3 semaines d'affilée, 1 313 → 2 070 d, sans fausse manœuvre | corrigé et vérifié en jeu |
| C28 | À l'auberge, les boutons Acheter et Vendre dépassaient à droite du cadre | 4 | Sur téléphone, les deux boutons s'empilent | corrigé et vérifié en jeu |
| C29 | Le badge « location » d'une chambre se coupait en « locatio / n » | 4 | Le badge reste sur une ligne | corrigé et vérifié en jeu |

## Playtest du 5 décembre, onzième boucle — les requêtes

Même partie, sur téléphone, en suivant l'objectif « Tenir une promesse » jusqu'à l'onglet Requêtes.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C30 | L'onglet Requêtes affichait le rang « Compagnon », puis « pour devenir maître de métier : posséder sa propre affaire », alors que le journal venait d'annoncer que le joueur était passé maître au Fournil. Les deux échelles employaient les mêmes mots | 3 | Le rang social dit « Artisan » puis « Patron » ; « compagnon » et « maître » restent réservés aux grades d'atelier. Les conditions ne changent pas | corrigé et vérifié en jeu |
| C31 | « Parler à Marion Fontaine — Hostellerie du Lion d'Or » : on ne savait pas dans quel village aller, et sur téléphone l'info-bulle n'apparaît pas | 3 | La localité est ajoutée quand ce n'est pas la tienne : « Hostellerie du Lion d'Or, à Clairmarché » | corrigé et vérifié en jeu |

## Playtest du 5 décembre, douzième boucle — la requête de Saint-Aubin

Même partie, sur téléphone : une nuit d'attente, le voyage vers Saint-Aubin (27 % de risque), une embuscade
fuie, puis la requête « Nouvelles » d'Hugo Daubenton acceptée et le départ pour Port-Morin.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C32 | « Jusqu'au matin » (touche J) laisse passer la nuit éveillé : énergie 42 → 12, « Épuisé ». On s'attendait à dormir | 3 | La nuit, le bouton s'appelle « Veiller jusqu'au matin », et son info-bulle renvoie à « Repos » | corrigé et vérifié en jeu |
| C33 | Dans le combat : « Ils n'ont pas envie de discuter. le brigand au foulard touche… » (phrase en minuscule) | 4 | Chaque ligne du combat commence par une majuscule (test `playtest-combat`, qui échoue sans le correctif). Le tirage au sort est inchangé | corrigé ; vérifié par le test, pas encore revu en combat |
| C34 | Pendant l'embuscade, le récit du combat grandissait et poussait les boutons d'environ 225 px : un second tapotement tombe sur un autre geste | 3 | Le résultat du tour et le récit du combat ont une hauteur fixe, avec défilement | corrigé ; vérifié en jeu plus tard (voir sous le tableau) |
| C35 | La requête disait Hugo au Grand Domaine ; le temps d'y aller (17 min), il était parti au Moulin-Fournil. On poursuit les habitants d'un lieu à l'autre | 3 | Dans l'onglet Requêtes, le nom d'une personne de ta localité t'emmène à elle et ouvre la conversation si elle y est encore. Un tapotement sur « Hugo Daubenton » : trajet de 22 min, puis le dialogue s'ouvre et la requête s'accepte | corrigé et vérifié en jeu |

À noter, sans correction : l'objectif affiché retombe sur « Avoir deux repas d'avance » chaque fois que la
besace se vide, même pour un maître boulanger riche de 2 000 d (déjà relevé) ; l'onglet ouvert revient à
« Personnage » après un rechargement.

## Playtest du 5 décembre, treizième boucle — une promesse tenue

Même partie, à Port-Morin : requête « Réconciliation » de Mabile Rame acceptée puis tenue (+15 d,
première promesse tenue), essais de dialogue.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C36 | L'objectif retombait sur « Avoir deux repas d'avance » à chaque besace presque vide, même avec 2 058 d | 3 | L'objectif est atteint avec deux repas en besace ou 200 d en poche. Avec une seule miche, l'objectif affiché reste « Tenir une promesse » | corrigé et vérifié en jeu |
| C37 | Après un rechargement, l'onglet ouvert revenait toujours à « Personnage » | 4 | L'onglet ouvert est retenu dans le navigateur (simple confort ; sans effet si le stockage est refusé) | corrigé et vérifié en jeu |
| C38 | Dans un dialogue, le résultat s'affiche en haut de la fenêtre : après « Porter les paroles de paix », tout en bas, on ne voyait rien, ni la promesse tenue ni les 15 d | 3 | Après chaque geste, la fenêtre défile jusqu'au résultat. Rejoué avec « Faire la cour » tapé en bas : la réponse apparaît en haut de l'écran | corrigé et vérifié en jeu |

## Playtest du 5 décembre, quatorzième boucle — l'escorte

Même partie : retour à Saint-Aubin, requête d'Hugo tenue (+12 d, deuxième promesse tenue), une recrue
engagée comme homme d'armes, retour à Valcendre avec elle (risque affiché 22 % au lieu de 27 % seul).

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C39 | « Pernelle entre à ton service… Il te suit et se battra à tes côtés » | 4 | Accord selon le personnage, ici et dans trois autres messages (le chef de bande défié, le seigneur dont on devient conseiller, la requête d'humiliation). Test dans `playtest-combat` | corrigé et vérifié en jeu pour l'engagement ; les trois autres par lecture du code |

À proposer, sans rien changer : une requête « Nouvelles » rapporte 12 d pour une dizaine d'heures de route et
27 % de risque, quand un maître boulanger gagne environ 60 d par jour. Les requêtes ne valent alors que
pour la réputation et l'objectif. Faut-il indexer leur prime sur la distance ou sur les gages du joueur ?

## Playtest du 5 décembre, quinzième boucle — le tournoi et l'embuscade

Même partie : « Vivre une saison », tournoi de Valcendre (perdu au premier assaut), larcin d'un outil à
la Halle (sans témoin), puis une embuscade sur le Chemin de la Loue, fuie au sixième essai avec l'escorte.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C40 | « Vivre une semaine » passait sur le tournoi annoncé à Valcendre : le joueur le manquait en pétrissant | 3 | Le pilote automatique rend la main à 8 h, le matin d'un tournoi dans ta localité, si tu as de quoi t'inscrire (pas à l'instant du départ, pour pouvoir repartir). Test dans `playtest-combat` ; le test de l'intendant, qui vivait 42 jours d'un bloc, reprend désormais là où le pilote s'arrête | corrigé et vérifié en jeu (« Vivre une saison » s'arrête au matin du tournoi, « Entrer en lice » est proposé) |
| C41 | Le récit du combat, à hauteur fixe (C34), cachait le dernier coup en bas de la zone | 3 | Le récit défile jusqu'au dernier coup ; la zone du résultat est toujours présente (« À toi de jouer. » au besoin), pour que les boutons ne bougent pas après un rechargement | corrigé et vérifié en jeu |
| C42 | À la fin d'un duel, la fenêtre disparaissait d'un coup : le tapotement suivant tombait sur la page et ouvrait le dialogue de l'escorte | 3 | Un récapitulatif « Fin du combat » reste à l'écran jusqu'à « Continuer ». Rejoué : fuite au 5e tapotement sur « Fuir », le suivant tombe sur le récapitulatif | corrigé et vérifié en jeu |
| C43 | L'homme d'armes se bat (« Pernelle Daubenton touche le brigand au foulard ») mais n'apparaît pas parmi les combattants : on ignore sa santé | 3 | Les hommes d'armes présents ont leur carte, avec leurs points de vie, du côté du joueur | corrigé et vérifié en jeu (6 décembre : Foulques Lemoine, mercenaire, a sa carte et ses points de vie pendant l'embuscade de la Route des Crêtes) |

Vérifiés en jeu dans cette embuscade : C33 (« Le brigand balafré touche Pernelle Daubenton ») et C34 (les
boutons ne bougent plus d'un tour à l'autre, en duel comme en embuscade).

## Playtest du 5 décembre, seizième boucle — les blessures

Même partie, après l'embuscade : santé 30, faim autour de 75, nuit à Saint-Aubin puis retour à Valcendre.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C44 | Après le combat, la santé restait à 34 pendant une journée entière sans que rien dise pourquoi : les blessures ne guérissent qu'avec une faim sous 70 et une énergie au-dessus de 20. L'avertissement « affamé » n'apparaissait qu'à 75 et parlait d'un déclin à venir | 3 | Sous 60 de santé, un avertissement dit ce qui empêche de guérir (ventre creux ou manque de repos) ; celui de la faim le dit aussi. Aucune règle ne change | corrigé et vérifié en jeu |

Observé, sans correction : l'homme d'armes ne suit pas la nuit (il dort) et rejoint son capitaine au
matin, en une heure. C'est la règle de la phase 11, et elle se comprend en jeu.

## Playtest du 5 décembre, dix-septième boucle — patron

Même partie : rachat du Fournil de Perrine (1 126 d), le rang social passe à « Patron ».

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C45 | Dans sa propre affaire, une ligne « Place de compagnon : c'est ton affaire… » proposait un bouton « Demander » grisé | 4 | La ligne n'apparaît plus dans une affaire qui t'appartient | corrigé et vérifié en jeu |

Points forts : le rachat se fait en un clic depuis le lieu, la fiche « Ton affaire » explique l'état de la
boutique (« Les réserves sont pleines : la production attend les ventes »), et le rang monte aussitôt.

À proposer, sans rien changer : le patron paie son propre pain au prix de vente (4 d versés à sa propre caisse).
L'argent ne sort pas de ses poches, mais un bouton « Prendre dans le stock » serait plus naturel.

## Playtest du 5 décembre, dix-huitième boucle — un toit

Même partie, à Valcendre : objectif « Dormir sous son propre toit », location de la chambre de l'auberge
(14 d par semaine), rencontre d'un brigand recherché dans la salle.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C46 | L'objectif disait « Loue une chambre (Maisons du village) », mais aucune section ne porte ce nom : les logements s'affichent dans les lieux | 3 | L'indice dit où chercher : chambre à l'auberge, maisons des ruelles et des chaumières, chacune avec « Louer » dans son lieu. Rejoué : chambre louée, l'objectif passe à « Fonder un foyer » et « Dormir chez toi » apparaît | corrigé et vérifié en jeu |
| C47 | Colin Vautrin, recherché (180 d), boit à l'auberge : on cherche comment toucher la prime, mais son dialogue ne propose rien, et les gardes ne l'arrêtent pas (la prime est d'une autre maison) | 3 | Sous « Avis de recherche », une ligne explique la règle : les gardes n'arrêtent que sur les terres de leur maison, la prime revient à qui met le brigand hors d'état de nuire quand il attaque | corrigé et vérifié en jeu (explication seulement) |
| C48 | « Pour devenir notable : … posséder sa maison ou 600 d d'épargne » sans dire que c'était déjà rempli (2 428 d en poche) | 4 | La condition affiche « (c'est fait) », ou ce que tu as | corrigé et vérifié en jeu |

À proposer, sans rien changer : pouvoir saisir soi-même un recherché croisé en ville (combat contre lui,
prime à la clé, avec le risque d'être blessé). C'est une nouvelle action, donc une décision de design.

## Playtest du 5 décembre, dix-neuvième boucle — faire la cour

Même partie : objectif « Fonder un foyer », cour faite à Perrine Fournier, amie de longue date.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C49 | Régression de C38 : la fenêtre de dialogue remontait vers le résultat après chaque geste, et le 2e tapotement d'un lot de « Faire la cour » tombait sur « Demander de l'aide » | 2 | Plus de défilement. Le résultat prend la place du salut, dans un bandeau de hauteur fixe collé en haut de la fenêtre : on le voit où qu'on soit, et les boutons restent en place. Rejoué : 3 × « Faire la cour » au même endroit, attirance 10 → 41, sans fausse manœuvre | corrigé et vérifié en jeu |
| C50 | Le bouton × de la fenêtre de dialogue mordait sur un long nom (« Perrine Fournier ») | 4 | Le titre garde une marge pour le × | corrigé et vérifié en jeu |

## Playtest du 5 décembre, vingtième boucle — les noces

Même partie : cour faite à Perrine Fournier (attirance 73), demande en mariage à l'auberge, acceptée.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C51 | Juste après les noces (deux heures), la fenêtre disait sèchement « Cette personne n'est pas ici. » | 4 | Le message dit où la personne est allée et ce qu'elle y fait : « Perrine n'est plus là : elle est à Fournil de Perrine (vaque à ses occupations) » | corrigé, non revu en jeu (la situation ne s'est pas reproduite) |
| C52 | Le mariage faisait emménager le joueur chez Perrine et rendait sa chambre louée sans le dire ; l'objectif retombait alors sur « Dormir sous son propre toit » | 3 | Le message des noces dit « Tu rends Chambre sous les combles pour t'y installer » ; le foyer d'un conjoint compte comme un toit pour l'objectif. Test dans `playtest-combat`, qui échoue sans le correctif | corrigé et vérifié en jeu (au Fournil : « Dormir au foyer avec Perrine », plus d'objectif régressé) |

Point fort : la cour se fait en quelques gestes (attirance 10 → 41 → 73), la demande est claire (seuils
affichés) et le foyer commun est proposé au coucher. Simulations de 16 ans (graines 1234 et 42) inchangées :
faim 0, intégrité 0, argent 0.

## Playtest du 5 décembre, vingt et unième boucle — la carte, vue par une débutante

Profil débutant, sur ordinateur (1280 × 720), partie neuve.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C53 | Le panneau « Vers Bois-Noir » passait sous le Bois de la Combe ; à Port-Morin, deux panneaux chevauchaient l'Oseraie et le Château | 3 | Un panneau gêné glisse le long du bord, verticalement puis horizontalement, sans couvrir un lieu ni le titre de la carte. Vérifié par script sur les six localités (plus aucun chevauchement) | corrigé et vérifié en jeu (Valcendre) |
| C54 | Sur la carte, l'épingle du joueur à la Place du Puits cachait la fin de « Auberge du Sanglier Gris » | 4 | Les noms des lieux sont dessinés par-dessus les disques et l'épingle (et restent cliquables) | corrigé et vérifié en jeu |

## Playtest du 5 décembre, vingt-deuxième boucle — la première semaine et le premier voyage

Profil débutant, sur ordinateur, même partie neuve : une journée à la ferme, une semaine en pilote automatique (apprenti puis compagnon boulanger), un aller-retour Valcendre ↔ Clairmarché.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C55 | Après un achat, la bourse retombait sous 20 d et l'objectif « Gagner ses premiers deniers » redevenait l'objectif affiché, alors que le joueur venait de toucher son premier salaire | 3 | Un premier salaire touché reste acquis (journal des travaux du joueur) | corrigé ; test qui échouait avant ; vérifié en jeu le 14 décembre (bourse retombée à 11 d après le lit, l'objectif reste « Devenir maître de son métier ») |
| C56 | Compagnon à Valcendre, le joueur loue sans le savoir une chambre à Clairmarché, à 6 h de route de son atelier | 3 | Le message de location prévient : « Attention : ton travail, à Fournil de Perrine, est à Valcendre, dans une autre localité » | corrigé et vérifié en jeu |
| C57 | Au bout de 6 h de route, le récit disait « Tu te rends à Grand-Place (6 h) », sans nommer la ville | 4 | « Tu arrives à Valcendre (Place du Puits) après 6 h 13 de route » | corrigé et vérifié en jeu |
| C58 | Après avoir rendu sa chambre d'auberge, le joueur se voyait offrir « Dormir au foyer », gratuit, à la place du lit payant : le foyer restait à l'auberge | 2 | Rendre son logement ramène le foyer sur la place ; le message dit que la semaine payée n'est pas remboursée | corrigé et vérifié en jeu (« Louer un lit (12 d) » revient) |
| C59 | En rentrant vers son atelier, la fenêtre de départ disait « tes heures à Fournil de Perrine attendront » | 4 | La mention n'apparaît que si l'on s'éloigne de la localité de son travail | corrigé ; vérifié en jeu plus tard (retour de Clairmarché, voir plus bas) |
| C60 | Dans « Premiers pas », les coches se décalaient selon la longueur du conseil | 4 | La coche garde sa largeur | corrigé et vérifié en jeu |

Observé, non changé : le pilote automatique fait entrer en apprentissage puis passer compagnon en une semaine (voir C7, rythme des carrières) ; le joueur est renvoyé quand l'atelier croule sous les stocks, ce qui est logique mais arrive sans signe avant-coureur.

## Playtest du 5 décembre, vingt-troisième boucle — une commande du tableau

Même partie, profil débutant : renvoyé du fournil, le joueur accepte sur la place « 8 fagots pour Fournil de Perrine, 5 d pièce », achète les fagots au Bois de la Combe (3 à 4 d) et les livre : 11 d de bénéfice et « Parole tenue ». Point fort : la boucle acheter-livrer se comprend seule et rapporte.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C61 | Le bouton « Acheter » prend une pièce à la fois : huit clics pour une commande de huit fagots | 3 | Quand une commande acceptée réclame cette marchandise, un bouton « Acheter N » achète d'un coup ce qu'il manque (pièce par pièce en interne : le prix monte comme avant, rien ne change dans l'économie) | corrigé et vérifié en jeu (« Acheter 6 », 23 d, prix passé de 3 à 4 d) |
| C62 | La livraison affichait « Parole tenue », mais l'objectif « Tenir une promesse » restait vide : il ne comptait que les requêtes | 3 | Une commande honorée compte aussi (lu dans le journal, qui n'est pas purgé) ; le conseil le dit | corrigé et vérifié en jeu |

Observé, non changé : le pain coûte 4 d à Valcendre et se vend 16 d à Clairmarché, de quoi nourrir un colporteur ; « Ramasser du bois (3 h) », gratuit, est en haut du panneau d'actions et le débutant ne l'a pas vu avant d'acheter.

## Playtest du 5 décembre, vingt-quatrième boucle — le joueur pressé, sur mobile

Profil pressé, téléphone (390 × 844), partie neuve : Entrée pour commencer, 8 h à la ferme, « Vivre une saison », un tournoi, de nouveau « Vivre une saison ».

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C63 | Sur l'écran de création, Entrée dans le champ Prénom ne faisait rien : il fallait descendre jusqu'à « Commencer » | 4 | Entrée dans un champ texte (prénom, nom, graine) lance la partie si le nom est rempli | corrigé et vérifié en jeu |

Vu et sans souci : le pilote s'arrête au matin du tournoi (C40), la carte de fin de combat (C42) se lit bien sur téléphone. Observé, non changé (décision de design, voir C7) : un mois de pilote automatique rapporte 566 d, plus que la caisse du fournil qui emploie le joueur (453 d) ; et le pilote ne loue jamais de toit, même avec 500 d en poche.

## Playtest du 5 décembre, vingt-cinquième boucle — colporter du pain, sur mobile

Même partie pressée, sur téléphone, avec 566 d en poche : acheter du pain à Valcendre (4 d), le porter à Clairmarché, le revendre.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C64 | Acheter ou vendre se fait pièce par pièce : un lot de 10 tapotements, pendant lequel une cliente arrive et la boutique glisse de 80 px sous le doigt (la moitié des tapotements tombe à côté) | 3 | « ×5 » à côté d'« Acheter », et « Tout (N) » à côté de « Vendre ». Chaque pièce passe encore par un achat ou une vente unitaire : le prix bouge exactement comme avant, l'économie ne change pas. Le message dit pourquoi la vente s'arrête (« a déjà assez de miches ») | corrigé et vérifié en jeu (3 × 5 miches à 20 d ; 10 miches vendues pour 33 d sur 17) |
| C65 | À l'auberge le soir, 14 clients poussaient les échoppes trois écrans plus bas sur téléphone | 3 | Au-delà de six personnes, on n'en montre que cinq (celles que l'on connaît le mieux d'abord) et un bouton « Voir les N autres » | corrigé et vérifié en jeu |

Observé, non changé : le pain valait 16 d à Clairmarché une semaine plus tôt ; à l'arrivée, il était revenu à 4 d. Le colportage est risqué, comme il se doit.

## Playtest du 5 décembre, vingt-sixième boucle — engager un homme d'armes

Profil méthodique, sur téléphone. L'onglet Pouvoir dit : « Engage un adulte sans emploi présent au même endroit que toi ». À l'auberge de Clairmarché, Foulques est « Sans emploi », mais son dialogue n'offre aucun bouton pour l'engager, et rien ne dit pourquoi.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C66 | Un sans-emploi présent qu'on ne peut pas engager : aucun bouton, aucune raison. La règle (habiter la localité, ne servir personne, n'appartenir à aucune maison, etc.) n'était écrite nulle part | 3 | Le dialogue d'un sans-emploi qu'on ne peut pas engager affiche « Engager comme homme d'armes », grisé, avec la raison (« n'habite pas Clairmarché », « sert déjà quelqu'un »…). L'onglet Pouvoir précise « qui habite la localité » et « ouvre son dialogue » | corrigé et vérifié en jeu (« Foulques sert déjà quelqu'un ») |

Non vérifié en jeu à ce moment-là : les cartes d'alliés en combat (C43), faute d'homme d'armes engagé (vérifié le 6 décembre, voir plus bas).

## Playtest du 5 décembre, vingt-septième boucle — l'infobulle de la carte

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C67 | Sur la carte, après avoir touché un lieu, l'infobulle « Grand-Place · Tu es ici » pouvait rester affichée et cacher la Grande Halle et l'Hôtel de Clairval | 4 | L'infobulle ne s'ouvre qu'au survol d'une vraie souris, et se ferme quand on choisit un lieu | corrigé ; vérifié avec l'outil de test (souris) ; un tapotement émulé ne la faisait déjà pas apparaître, le cas « doigt » n'est donc pas reproduit |

## Playtest du 5 décembre, vingt-huitième boucle — une embuscade sur téléphone

Même partie, sur téléphone : retour de Clairmarché, trois brigands masqués réclament 311 d. Au passage, C59 est vérifié : en rentrant vers son atelier, la fenêtre de départ ne dit plus « tes heures attendront ».

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C68 | Sur téléphone, la fenêtre d'embuscade ne montrait que « Frapper » : Fuir, Parlementer, Payer et Se rendre étaient sous le pli, derrière quatre cartes de combattants et deux encadrés de texte de hauteur fixe. Un débutant se battait à un contre trois sans savoir qu'il pouvait payer | 2 | Sur petit écran : adversaires sur deux colonnes, encadrés plus bas, actions sur deux colonnes. Les huit actions tiennent dans l'écran | corrigé et vérifié en jeu (parlementer, fuir, payer) |

## Playtest du 5 décembre, vingt-neuvième boucle — « Sans emploi », mais domestique

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C69 | Une fiche disait « Sans emploi · Sert chez Agnès Corbin » : un domestique s'affichait sans emploi, et le joueur ne comprenait pas pourquoi il ne pouvait pas l'engager | 3 | Le métier affiché devient « Domestique » ; le refus d'engagement dit « Odon est domestique chez Agnès Corbin » | corrigé et vérifié en jeu |

Observé, non changé : Colin Vautrin, recherché pour brigandage (240 d de prime), vaque tranquillement à ses occupations aux Chaumières du Ruisseau ; rien ne permet au joueur de le dénoncer ou de l'arrêter (proposition déjà notée : capturer un recherché croisé en ville).

## Playtest du 5 décembre, trentième boucle — où trouver un homme d'armes ?

Même partie, sur téléphone. Le joueur veut une escorte après l'embuscade, et visite les lieux un à un pour trouver un sans-emploi à engager.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C70 | On cherchait à l'aveugle qui pouvait s'engager : l'onglet Pouvoir ne listait que les gens présents au même endroit | 3 | Quand personne n'est prêt ici, l'onglet liste ceux qui le sont ailleurs dans la localité, avec « Y aller » ; s'il n'y a personne, il le dit (« Personne, dans cette localité, n'est libre de s'engager pour l'instant… ») | corrigé ; la phrase « personne » est vérifiée en jeu (Valcendre) ; la liste « ailleurs » est vérifiée par un test seulement |

## Playtest du 5 décembre, trente et unième boucle — le casseur, sur ordinateur

Profil casseur, partie neuve : champ Prénom vidé puis Entrée, prénom trop long, tous les atouts, double clic sur un lieu, clic sur un départ puis rechargement de la page dans la fenêtre de confirmation.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C71 | Prénom vidé puis Entrée : rien ne se passait, sans un mot (le bouton « Commencer », grisé, est hors de l'écran) | 4 | « Il te faut un prénom pour commencer. » sous le champ vide (de même pour le nom), sans étirer le champ voisin | corrigé et vérifié en jeu |

Vu et sans souci : le prénom est coupé à 24 caractères ; un double clic sur un lieu ne fait qu'un trajet ; recharger la page dans la fenêtre de départ ne fait pas partir et reprend la partie à l'identique (« La partie reprend… »).

## Playtest du 5 décembre, trente-deuxième boucle — Jeanne

Même partie de casseur, avec une joueuse : sauvegarde rapide (K), un repas (M), chargement rapide (L) : la partie revient bien avant le repas, sans erreur.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C72 | Jeanne lisait « Journalière » sur sa fiche, mais « Journalier » et « Pour devenir artisan » dans l'onglet Requêtes | 4 | Les rangs sociaux s'accordent : Vagabonde, Journalière, Artisane, Patronne, Notable, Écuyère, Conseillère | corrigé et vérifié en jeu |

## Playtest du 5 décembre, trente-troisième boucle — Jeanne s'engage

Même partie : Jeanne signe comme compagnon au Fournil de Perrine (l'atout « Fils d'artisan » la dispense d'apprentissage).

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C73 | Pour une joueuse, des messages restaient au masculin : « Te voilà engagé », « Jeanne… est engagé comme compagnon », « Tu es affamé », « Tu es éliminé », « Tu es marié », « te voilà vassal », « Te voilà équipé », « tu seras recherché », « t'a reconnu » | 4 | Ces neuf messages, et la chronique d'une embuscade reconnue, s'accordent au féminin | corrigé ; « Te voilà engagée » et la nouvelle vérifiés en jeu, les autres par relecture et un test |

## Playtest du 5 décembre, trente-quatrième boucle — où se loger ?

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C74 | L'onglet Affaires disait « une maison s'achète auprès de l'intendance » : on cherchait l'intendant, alors que les maisons se louent et s'achètent sur place (Chaumières, Rue des Drapiers…) | 3 | « Une chambre se loue à l'auberge ; une maison (chaumières, ruelles) se loue ou s'achète sur place : chaque logement libre s'affiche dans son lieu, avec « Louer » et « Acheter ». » | corrigé et vérifié en jeu |

Vu et clair : la progression de compagnon vers maître (« Artisanat 24/45 · semaines satisfaisantes 0/4 », revue du lundi). Observé, non changé : les grades d'atelier (Apprenti, Compagnon, Maître, Contremaître) restent au masculin pour une joueuse ; décision de Stéphane : on les garde ainsi.

## Économie — le joueur ne thésaurise plus la monnaie du royaume (C75)

Décision de Stéphane : « il faut trouver une solution » au constat de la vingt-quatrième boucle, où un mois de pilote automatique rapportait plus que la caisse du fournil employeur.

**Diagnostic, mesuré.** L'écart ne venait pas d'abord du salaire : le joueur dépensait presque rien. Il dormait dehors, vivait en frugal à 0 d par jour et ne louait jamais de logement, alors qu'un salarié PNJ dépense environ 90 % de ce qu'il gagne (famille, table, loyer). L'économie étant fermée, chaque denier gardé par le joueur manquait ailleurs :

| Monde, semaine | Témoin sans joueur : patron + caisse, médian | Avant : part de la monnaie détenue par le joueur | Avant : patron + caisse | Après : part du joueur | Après : patron + caisse |
|---|---|---|---|---|---|
| 1234, sem. 26 | 203 d | 18 % | 84 d | 10 % | 253 d |
| 7, sem. 26 | 290 d | 33 % | 106 d | 10 % | 248 d |
| 1234, sem. 52 | 221 d | — | — | 12 % | 239 d |
| 7, sem. 52 | 169 d | — | — | 11 % | 180 d |
| 42, sem. 52 | 250 d | 37 % (après la seule correction des salaires) | 121 d | 9 % | 132 d |

**Ce qui change.**
- **Train de vie à la mesure de la bourse** (comme tout habitant) : modeste dès 150 d d'épargne, aisé dès 500 d, fastueux dès 1 500 d ; on ne redescend qu'aux trois cinquièmes du seuil. Au-delà de 1 500 d, la table ouverte coûte 2 % par jour de ce qui dépasse : la fortune trouve son équilibre au lieu de croître sans fin. L'argent va aux commerçants du lieu (auberge, boulangerie, marché), donc revient dans l'économie. Le récit du pilote et le journal signalent chaque changement.
- **Le choix du joueur prime** : choisir un train de vie dans l'onglet Personnage le fixe ; « À la mesure de ta bourse » le rend au jeu. Les anciennes sauvegardes démarrent « à la mesure de la bourse ».
- **Salaires de grade** : la courbe suit son intention écrite (« à peu près le double entre le compagnon débutant et le contremaître ») ; elle triplait. Un contremaître de la boulangerie passe d'environ 15 à 11 d de l'heure ; un compagnon débutant ne change pas.
- **Premier mois** : le joueur finit avec 270 à 500 d (au lieu de 430 à 780), moins que la caisse de son fournil dans 4 mondes sur 5.

**Le cas du monde 42, élucidé** : à un an, la médiane « patron + caisse » y tombe à 132 d contre 250 d sans joueur, mais le total des patrons et de leurs caisses est le même (13 012 d contre 13 088 d) : l'argent s'est réparti autrement entre les affaires, les patrons ne sont pas plus pauvres. Les 2 017 d du joueur viennent surtout des salariés (−1 363 d) et des caisses (−1 072 d), les bourses des patrons montant de 996 d. La médiane seule trompait ; le total est la bonne mesure. La vitesse de carrière (C7) est conservée telle quelle, par décision de Stéphane.

**Vérifié** : 257 tests (3 nouveaux), contrôles navigateur, ancienne sauvegarde, fuzz, 16 ans de simulation sur deux mondes sans famine ; en jeu, l'onglet Personnage et le récit du pilote (« Train de vie : aisé, à la mesure de ta bourse »).

## Playtest du 5 décembre, trente-cinquième boucle — manger ce qu'on porte, fêter en retard, boutons qui débordent

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C76 | Dans la Besace, cliquer sur une miche de pain ne faisait rien : il fallait trouver « Manger » parmi les Actions, qui choisit toujours le pain avant le grain | 3 | Bouton « Manger » sur chaque nourriture de la Besace (grisé sans faim), qui mange celle-là ; « Boire » sur la bière | corrigé et vérifié en jeu, sur ordinateur et sur téléphone |
| C77 | Fête du Printemps annoncée à 18 h 56 (« la bière est offerte ») ; arrivé à l'auberge à 19 h 16, « Trinquer à la fête » répondait « Les chopes offertes sont toutes servies » : les habitants, attablés dès 17 h, avaient tout bu | 2 | Qui arrive tard « se joint à la fête » une fois par soir : chansons et poignées de main, mêmes liens avec les convives, sans la chope ; le bouton change de nom quand la bière est bue et se grise ensuite (pas de relations à volonté) | corrigé et vérifié en jeu |
| C78 | Dans la table des marchandises de l'auberge, sur ordinateur, « Acheter ×5 » et « Acheter Vendre Tout (3) » sortaient du cadre de l'échoppe et le nom « chope de bière » passait sur deux lignes : la cellule des boutons, en flex, sortait du calcul des colonnes | 3 | La cellule redevient une cellule de tableau ; les boutons passent à la ligne au lieu de déborder, le nom de la marchandise reste sur une ligne | corrigé et vérifié en jeu, sur ordinateur et sur téléphone (boutons l'un sous l'autre) |
| C79 | Compagnon au fournil depuis une semaine, et Perrine, satisfaite de mon travail, refusait de me céder l'affaire « avec un inconnu » | 4 | Pour son employé, ou qui la connaît un peu : « Perrine ne cède pas son affaire sans une vraie confiance : gagne d'abord son amitié. » « Inconnu » reste pour les vrais inconnus | corrigé et vérifié en jeu |
| C80 | Promu compagnon au fournil, semaine jugée satisfaisante, puis renvoyé sans un mot le mercredi : « les réserves débordent, le travail manque » (91 miches en stock). Le dernier embauché part le premier, c'était le joueur | 2 | Pour le joueur seulement, et seulement quand ce sont les réserves qui débordent (pas quand la caisse ne peut plus payer) : un préavis de trois jours, annoncé par la patronne (« Cherche une autre place, ou vends pour ton compte ») et rappelé en rouge dans Affaires ; renvoi si les réserves débordent encore ensuite. Les PNJ ne changent pas (16 ans de simulation, monde 1234 : chômage 2 %, intégrité 0) | corrigé, non vérifié en jeu (le renvoi avait déjà eu lieu) ; test du préavis puis du renvoi |
| C81 | Onglet Personnage : « 1 personne te connaissent » ; dans le journal, « 1 habitant sans emploi remettent les chemins en état » | 4 | « 1 personne te connaît » (et « Personne ne te connaît encore ») ; « remet » au singulier | corrigé et vérifié en jeu (réputation, sur téléphone) |
| C82 | Une commande d'ailleurs annonçait « 12 d pièce (ici 7 d) » : à la Halle aux Grains, le grain coûtait 10 d ; les 7 d étaient au Grand Domaine des Prés, qu'il fallait deviner | 3 | Le lieu du meilleur prix suit : « (ici 7 d, Grand Domaine des Prés) » | corrigé et vérifié en jeu (« ici 3 d, Saulaie ») |
| C83 | À la brasserie qui attendait ma commande, la ligne du grain proposait « Vendre » et « Tout (9) » à 10 d, juste au-dessus de « Livrer » à 12 d, plus bas dans la fiche : un clic trop vite et la commande était perdue | 2 | Tant qu'une commande acceptée attend cette marchandise ici, la ligne montre « Livrer 2 × 12 d » à la place de « Vendre » et « Tout » | corrigé et vérifié en jeu (livraison du reste, « Parole tenue ») |

Vu en jeu et plaisant : une commande colportée de Saint-Aubin à Port-Morin (9 boisseaux achetés 7 d, livrés 12 d : 45 d de bénéfice pour 4 h de route). Vu en jeu, sans changement : le tournoi de Valcendre (inscription dans Actions de 8 h à 13 h, n'importe où dans la localité ; éliminé au premier tour par Arnoul de Clairval, combat 34 ; les coups sont choisis en même temps, on lit l'adversaire à son tempérament). Vérifié en jeu au passage : C70, la liste « Prêts à s'engager, ailleurs dans la localité » avec « Y aller » (Isabeau Merle, aux Chaumières du Ruisseau), puis le message « Personne, dans cette localité, n'est libre » quand elle a trouvé un maître dans la journée. La sauvegarde survit au rechargement de la page. C43 (alliés en combat) reste non vérifié en jeu : la recrue n'était plus libre.

## Mercenaires de passage (décision de Stéphane : option 1)

Constat du 5 décembre : avec 2 à 4 % de chômage, presque personne n'était libre de s'engager comme homme d'armes ; un joueur pouvait chercher des jours sans en trouver un. Stéphane a choisi l'option 1 : des mercenaires à louer dans chaque auberge.

- **Où** : une carte « Mercenaires de passage » dans l'auberge de chaque localité, et la même liste dans l'onglet Pouvoir (avec « Y aller » quand on n'y est pas). Un ou deux par auberge, renouvelés chaque lundi.
- **Ce qu'ils valent** : combat 25 à 45 et force 5 à 8, plus aguerris que les habitants (combat 0 à 15 à l'arrivée), d'où une prime plus haute : **30 d** (15 d pour un habitant), puis 6 d par jour comme tout homme d'armes.
- **Congédiés ou sans solde**, ils reprennent la route avec leur bourse : l'argent sort du monde comme celui des migrants y entre, compté dans le grand livre (bilan monétaire et matière à zéro, testé).
- **Sans effet sur le monde tant qu'on n'en engage pas** : les offres sont tirées d'un hachage (localité, semaine), pas du générateur aléatoire de la simulation ; une partie sans mercenaire est identique à avant (testé). 16 ans de simulation, monde 7 : chômage 4 %, intégrité 0, bilans à zéro.

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C84 | Arrivé à Bois-Noir avec 4 d et un mercenaire à 6 d par jour : rien ne prévenait qu'il partirait à minuit faute de solde | 2 | À 18 h, avertissement en rouge : « La solde de minuit est de 6 d et ta bourse n'en tient que 4 d : Foulques partira si tu ne trouves pas l'argent ce soir. » | corrigé et vérifié en jeu (puis départ à minuit, « reprend la route ») |
| C85 | « Foulques Lemoine quitte le service de Aymeric de Nulle-Part » : ni élision, ni tutoiement | 4 | « quitte ton service » pour le joueur, « le service d'Aymeric » pour les autres | corrigé, non revu en jeu |

**Vérifié en jeu** : la carte dans l'auberge de Valcendre (Sibylle Garnier, combat 44 ; Foulques Vasseur, combat 38), un autre mercenaire la semaine suivante (Foulques Lemoine, combat 40), l'engagement (« Marché conclu… congédié, il reprendra la route »), la carte qui dit ensuite « il en passe d'autres chaque lundi », et le mercenaire qui escorte le joueur de Valcendre à Hautepierre et retour. Deux trajets de 7 h sans embuscade : les cartes d'alliés en combat (C43) restent à voir en jeu.

## Playtest du 6 décembre — l'embuscade avec un mercenaire

Nouvelle partie : une semaine de travail (67 d), Foulques Lemoine engagé à l'auberge (30 d), route de Hautepierre. Embuscade au premier trajet, sur la Route des Crêtes. **C43 vérifié en jeu** : la carte de Foulques, « ton homme d'armes », s'affiche à côté de celle du joueur, et ses points de vie suivent les coups (96 → 89 → 83 PV).

| ID | Constat | Gravité | Correction | Statut |
|---|---|---|---|---|
| C86 | Les trois cartes ennemies disaient toutes « Brigand masqué », alors que le journal nomme « le brigand au foulard », « le brigand balafré », « le brigand à la hache » : impossible de savoir lequel était blessé | 3 | Chaque carte porte le surnom du journal : « Brigand au foulard », « Brigand balafré », « Brigand à la hache » | corrigé et vérifié en jeu |
| C87 | Sur un écran d'ordinateur de 720 px de haut, avec un homme d'armes et trois brigands, la fenêtre de combat dépassait l'écran : il fallait la faire défiler pour atteindre les boutons, puis remonter pour voir les points de vie | 2 | Sur les écrans bas : trois cartes par ligne, récit et journal plus courts (le journal complet reste défilable) ; tout tient, de l'en-tête au dernier bouton | corrigé et vérifié en jeu (1280 × 720) |
| C88 | Dans « Charrettes », le tableau des biens à charger dépassait à droite : la colonne « Charger » était coupée et il fallait deviner où taper la quantité | 3 | La colonne « Preneurs » rejoint la ligne sous chaque bien (« 11 dispo · 6 preneurs · 3 lb ») ; le tableau tient dans le panneau | corrigé et vérifié en jeu (1280 × 720) |
| C89 | Le « Conseil » d'un bien annonçait un gain, mais la meilleure charge affichait un gain plus faible : on ne voyait pas que la charrette et le charretier étaient déduits | 3 | En-tête « Conseil / avant frais », et la meilleure charge précise « une fois payés les X d de charrette et de charretier » | corrigé et vérifié en jeu : charge annoncée +17 d, arrivée à Bois-Noir 86 d de ventes, bénéfice 17 d |
| C90 | Dans « Pouvoir », un seul clic sur « Congédier » renvoyait l'homme d'armes, même un mercenaire engagé une minute plus tôt pour 30 d de prime | 3 | Le congé se confirme, comme la démission : « Il reprendra la route, prime perdue. Congédier ? Oui / Non », sur sa propre ligne | corrigé et vérifié en jeu (« Non » garde Arnaud) ; C85 vu en jeu : « Foulques Lemoine quitte ton service (congédié) » |
| C91 | Une commande d'ailleurs annonçait « ici 16 d, Comptoir du Bois » ; acceptée pour 6 lingots, le comptoir n'en avait que 2 | 2 | La ligne dit combien on en trouve dans la localité : « 32 en vente ici », ou en rouge « seulement 2 en vente ici » quand il en manque | corrigé et vérifié en jeu (Bois-Noir) |
| C92 | Après une nuit avec un mercenaire, la bourse perdait 11 d sans explication : la solde (6 d) s'ajoute en silence au train de vie (5 d) | 3 | Sous le train de vie (Personnage) : « Chaque nuit à minuit : 5 d de train de vie + 6 d de solde (Arnaud) = 11 d », dès qu'on a des hommes d'armes | corrigé et vérifié en jeu |
| C93 | Requête de livraison tenue (6 boisseaux, 49 d d'achat) : Gervaise n'a versé que 6 d sur les 86 d promis, et le reste était perdu sans trace | 2 | Le donneur paie de sa bourse, puis de la caisse de son affaire ; le reste devient une dette reconnue (« On te doit », deux semaines), comme pour les commandes. Le message le dit | corrigé, couvert par un test, et vérifié en jeu : Gervaise (42 d en caisse) verse 62 d et « te doit encore 10 d », la dette s'affiche dans sa fiche |
| C94 | Avec du grain promis dans la besace, « Manger » (et le pilote automatique) pouvait l'entamer et faire échouer la livraison | 3 | Sans choix explicite, le joueur mange d'abord ce qui n'est promis à personne ; s'il n'a plus que la marchandise promise, il la mange plutôt que de jeûner | corrigé, couvert par un test, et vérifié en jeu : « Manger » avec 3 miches et 5 boisseaux promis mange une miche, les 5 boisseaux sont livrés |
| C95 | Les hommes d'armes ne suivaient d'un lieu à l'autre d'une même localité qu'à leur décision de l'heure suivante : Arnaud restait à la Clairière pendant qu'on allait au comptoir ou à l'auberge | 3 | Décision de Stéphane : ils doivent suivre. À l'arrivée, chaque homme d'armes disponible (ni affamé, ni de nuit, ni en escorte de charrette) rejoint aussitôt le joueur. Le rapport précédent proposait aussi d'afficher la caisse de l'acheteur sur les commandes d'ailleurs : refusé, le jeu reste plus fluide ainsi | corrigé et vérifié en jeu (Foulques suit à la Halle, puis à la forge) |
| C96 | Profil casseur, sur téléphone : avec un prénom très long (24 lettres d'un seul mot), l'en-tête de l'onglet Personnage repoussait la réputation hors de l'écran (« Incon… ») | 3 | Le nom se coupe sur plusieurs lignes et la réputation garde sa place. Vu aussi : un prénom vide est refusé, « Nouvelle partie » se confirme et garde une copie de sécurité, deux semaines enchaînées puis un rechargement reprennent à la sauvegarde du matin | corrigé et vérifié en jeu (390 × 844) |
| C97 | « Démissionner » se confirmait sur la carte de l'atelier (C3), mais pas dans l'onglet Affaires : un seul tap y faisait perdre sa place | 3 | Même confirmation « Quitter ta place ? Oui / Non » dans Affaires | corrigé et vérifié en jeu (390 × 844, « Non » garde la place) |
| C98 | Duel de tournoi sur téléphone : l'adversaire, seul, n'occupait qu'une demi-largeur, et sa ligne commençait par un « · » orphelin (« · combat 32 / jeu franc, sans / détour ») | 4 | L'adversaire seul prend toute la largeur ; « combat 32 · jeu franc, sans détour » sous son nom. Vu aussi : un duel en cours reprend après un rechargement | corrigé et vérifié en jeu (390 × 844) |
| C99 | À l'auberge avec 23 d et un mercenaire, la touche D louait un lit à 12 d : le lendemain soir, la bourse ne couvrait plus la solde et le mercenaire allait partir | 2 | D (et son badge) ne choisit le lit payant que s'il reste de quoi payer cette nuit et la suivante (train de vie et solde) ; sinon la belle étoile. Le bouton « Louer un lit » reste là pour qui le veut. Vu aussi en jeu : l'avertissement de solde de 18 h (C84) | corrigé et vérifié en jeu (15 d : D dort à la belle étoile, la solde est payée, Foulques reste) |
| C100 | Au moment d'une embuscade sur le Sentier des Charbonniers, le mercenaire Foulques n'avait plus que 47 PV, sans qu'aucun récit ne dise pourquoi. Cause : les tournois tirent leurs jouteurs dans toute la région ; un homme d'armes (soldat) y était choisi, jouait des assauts dans d'autres villes sans y être, parfois plusieurs le même jour, et revenait blessé (100 → 20 en simulation, sur 5 graines sur 5) | 2 | Un homme d'armes qui escorte son capitaine n'est plus choisi pour les tournois. Test qui échouait avant la correction. Les soldats des maisons et les gardes joutent comme avant (longue simulation identique). Vu aussi en jeu : le préavis de renvoi en rouge dans Affaires (C80) et son avertissement dans le journal ; l'embuscade avec Foulques à mes côtés, réglée en payant 11 d | corrigé et vérifié en jeu (une semaine avec un tournoi à Valcendre : Foulques reste à 100) |
| C101 | Foulques, à mes côtés et payé chaque jour, est passé de « Cordial » à « Neutre » en une semaine : la solde ne comptait pas comme un contact, et l'amitié s'usait comme avec un inconnu jamais revu | 3 | La solde reçue entretient le lien (le compteur d'usure repart chaque jour payé) ; elle ne fait pas monter l'amitié pour autant | corrigé, couvert par un test (14 jours : affinité inchangée) ; non vérifié en jeu (il faut plusieurs semaines) |
| C102 | « Fonder un établissement » : avec 79 d, tous les boutons « Fonder » étaient grisés sans dire pourquoi ; il fallait additionner soi-même travaux et fonds de roulement | 3 | Chaque ligne donne le total (« 220 d de travaux + 250 d = 470 d ») et, en rouge, « il te manque 391 d » | corrigé et vérifié en jeu |
| C103 | En tête de l'onglet Requêtes, « Artisan » et une barre de segments, sans dire ce que c'était (titre de métier ? progression ?) | 4 | Surtitre « Ton rang dans la société · 3 sur 7 » au-dessus du rang | corrigé et vérifié en jeu |
| C104 | Monde › Prix de la région : le tableau défilait à l'horizontale sans le montrer, la sixième localité (Clairmarché) était cachée hors du panneau | 3 | La colonne des biens ne garde que l'icône (le nom en infobulle), en-têtes resserrés : les six localités tiennent dans le panneau | corrigé et vérifié en jeu (1280 × 720) |
| C105 | « Vivre une saison » avec un mercenaire : le bilan disait « Bourse 91 → 188 d » et 134 h de travail, sans un mot des quelque 120 d de solde versés pendant ces 20 jours | 3 | Le bilan ajoute « Solde de tes hommes d’armes : N d », comptée à chaque minuit pour les hommes encore à ton service. Vu aussi : Gervaise a remboursé d’elle-même sa dette de 10 d (C93), Foulques est resté toute la saison | corrigé et vérifié en jeu (une semaine : « 42 d ») |
| C106 | Le badge d’incident en haut (« Épidémie »…) n’expliquait son effet qu’au survol : rien au clic ni au toucher | Le badge s’ouvre au clic : effet et jours restants | corrigé, vérifié en jeu |
| C107 | « Perrine Fournier se dit satisfait du travail de Héloïse » : accord au masculin pour une patronne, et « de » non élidé devant une voyelle ou un h (23 phrases du récit) | « satisfaite » selon le sexe ; toutes les phrases « de ${fullName(…)} » passent par l’élision `de()` ; « repart mécontente » | corrigé, vérifié en jeu |
| C108 | Prise à voler sa propre patronne, Héloïse restait compagnon, restait dans la boutique malgré « on te chasse » et revolait aussitôt ; « t’a vu » au masculin, « est surpris » | Renvoi immédiat (« Tu perds ta place »), mise dehors sur la place, « t’ont vue », « surprise » ; garde sans amende possible : message du cachot (il disait « on te chasse ») | corrigé, vérifié en jeu (mobile) |
| C109 | Après s’être rendue aux gardes, la fenêtre titrait « Fin du combat » sans combat ; « Hugues Malestroit te barrent la route » | Titre « Dénouement » ; « te barre » avec un seul garde | corrigé ; « Dénouement » vérifié en jeu, le singulier seulement par test |
| C110 | Héloïse « Content · Mal vu », PNJ « un étranger au village » pour une joueuse ; et un bug caché : la relation neutre partagée pouvait être écrite (déclaration à un inconnu), rendant ensuite tous les inconnus « tout sourire » | Humeurs, réputation et accueil accordés au féminin ; `getRelation` renvoie une copie, « déclarer » crée la vraie relation | corrigé, vérifié en jeu (mobile) |
| C111 | Se rendre aux gardes vidait la bourse (238 → 200 d) et la besace (6 miches) sans un chiffre : « ta dette envers la justice est réglée » | Le message donne l’amende, les vivres mangés en prison et « Bourse X → Y d » ; « jetée en prison » au féminin | corrigé, vérifié par test seulement (pas de nouvelle reddition en jeu) |
| C112 | « Bertrand ne traite pas d’une telle affaire avec un inconnu » : faux pour une joueuse, et faux pour la voleuse qu’il vient de faire mettre à l’amende | « une inconnue » ; « Bertrand se méfie de toi » quand la relation est négative | corrigé, vérifié en jeu (mobile) |
| C113 | Fiche d’Héloïse : « Voleur · 15 », « Travailleur · 7 » ; Perrine « Généreux », « Rival », « Méfiant » ; sur mobile, la liste « Train de vie » débordait de sa carte | Étiquettes de réputation, traits et relation accordés au féminin ; listes déroulantes limitées à la largeur de leur carte | corrigé, vérifié en jeu (mobile) |
| C114 | Recherche systématique des messages au joueur restés au masculin : « Tu es trop épuisé / fatigué », « plus recherché que jamais », « fiévreux… tombé malade », « humilié », « est expulsé de », et « tu es éliminé » en duel | Accordés au sexe du personnage ; « tu perds l’assaut » en duel ; élision devant le nom du logement | corrigé, vérifié par test seulement |
| C115 | Arrivée à Saint-Aubin sur le quai à la nuit, 170 d en poche : « Dormir » ne proposait que la belle étoile, sans dire que l’auberge était à quelques minutes | Sous « Repos », quand on ne peut dormir que dehors : le lit le plus proche de la localité (chez soi, sinon l’auberge si l’on peut payer), sa distance et un bouton « Y aller » | corrigé, vérifié dans le navigateur (Valcendre, place → auberge) |
| C116 | Après un rechargement, l’onglet Monde revenait toujours à « Habitants », même si l’on consultait « Prix de la région » | La sous-vue de Monde est retenue dans le navigateur, comme l’onglet (C37) ; sans effet si le stockage est refusé | corrigé, vérifié dans le navigateur |
| C117 | Sur téléphone, les noms de lieux grossis (C25) se chevauchaient : « Fournil de Perrine » mordait sur « Rue des Tisserands » | Sur téléphone seulement, les noms longs passent sur deux lignes, coupés au blanc le plus proche du milieu ; l’ordinateur garde une ligne | corrigé, vérifié dans le navigateur (mobile et ordinateur) ; reste : l’icône de la Maison de l’Intendant passe à moitié sous le sélecteur Localité / Région sur mobile |
| C118 | Visuel | 3 | Sur mobile, le sélecteur Localité / Région flottait sur la carte et cachait la Maison de l'Intendant | Sous 760 px, le sélecteur passe au-dessus de la carte, aligné à droite (`styles.css`) ; vérifié par capture mobile et bureau, vues Localité et Région | corrigé, vérifié en navigateur |
| C119 | Visuel | 4 | Profil méthodique, personnage féminin : les atouts de départ restaient au masculin (« Fils d’artisan », « Né sous une bonne étoile », « s’attachent à lui », « un bon journalier ») | Chaque atout a sa forme féminine, affichée à la création et dans la fiche Personnage (`perkText`, `perks.ts`) ; l’identifiant sauvegardé ne change pas, donc les anciennes parties s’affichent juste | corrigé, couvert par un test, vérifié en navigateur |
| C120 | Visuel | 4 | Profil pressé (« Vivre une semaine » enchaîné) : chaque bilan commençait par « 7 jours passent au fil des jours », une redite | Le bilan dit « 7 jours s’écoulent. » (singulier sous 2 h) ; vu aussi : la touche S coupe le son, « Vivre une saison » n’a pas de raccourci | corrigé, couvert par un test, vérifié en navigateur |

Vu, sans changement : « Payer » avec 8 d quand ils en réclament 10 donne tout ce qu'on porte (« Tu paies 8 d et abandonnes 2 miches de pain, 1 fagot de bois »), et c'est dit clairement. Les brigands choisissent leur cible au hasard : le mercenaire (combat 40) esquive presque tout, le joueur débutant (défense 5) encaisse ; c'est cohérent, l'escorte sert surtout à frapper et à dissuader.

## Playtest du 13 décembre — les départs annoncés, sur mobile

Profil débutant, écran 390 × 844, une partie neuve (Aélis). On suit le premier chapitre, on regarde le tableau
« Départs annoncés » de l'auberge, puis on escorte une caravane jusqu'à Bois-Noir (« sans encombre, Comptoir du
Bois te verse 6 d »).

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Confusion | 2 | Le tableau était souvent vide, sans un mot : à Valcendre, un matin sur trois seulement a une annonce | Sous la liste, l'auberge dit où en sont les marchands de la ville : en route et jusqu'à quand, en geôle, malades, absents, ou « en ville : il se décidera vers 7 h » (`localMerchantsNews`, `trade.ts`) | corrigé, couvert par un test, vérifié en jeu |
| C2 | Confusion | 4 | « Plus tard » sur un chapitre du récit ne survit pas à un rechargement de la page | La mise de côté est gardée dans la partie (`story.later`, `setChapterLater`), donc dans la sauvegarde ; « Lire le chapitre » du Journal la lève, le chapitre suivant s'ouvre normalement | corrigé, couvert par un test, vérifié dans le navigateur |
| C3 | Visuel | 4 | « Déjà escorté » pour une caravane | « Déjà escortée » quand c'est une caravane | corrigé, couvert par un test, vérifié dans le navigateur (scène préparée) |
| C4 | Confusion | 3 | « route sûre » à côté d'escortes déjà engagées : sûre avec ou sans elles ? | « Déjà escortée par X : avec X et toi, route sûre » | corrigé, couvert par un test, vérifié dans le navigateur (scène préparée) |
| C5 | Visuel | 3 | Le soir, l'auberge disait encore « il se décidera ce matin » | Après 7 h : « est en ville et ne part pas aujourd'hui. Il se décidera demain vers 7 h. » | corrigé, vérifié en jeu |

Preuves : `production/qa/evidence/playtest-2026-12-13-C3C4-offre-390x844.png` (et 1280x800) ;
`production/qa/evidence/playtest-2026-12-13-C2-plus-tard-recharge.png` et `…-C2-rouvert.png` ;
`production/qa/evidence/playtest-2026-12-13-nouvelles-marchand.png` (au réveil à l'auberge du Chêne Creux,
« Tancrède Lebois est en ville : il se décidera vers 7 h »).

## Affaires en cartes de décision — La dette (stories 013 à 015, 13 décembre)

Fiche validée par Stéphane : `design/gdd/quetes-en-cartes.md`. Une **affaire** naît d'un fait du monde et se
joue sur des **cartes** à 2 ou 3 choix ; chaque choix agit par le moteur (argent, objets, prêt, relations), rien
n'est créé. Première affaire, **La dette** (`src/engine/affaires.ts`) :

1. Un habitant manque sa première échéance envers un autre. Si le créancier connaît le joueur (ou si son nom
   court dans la ville), il vient le trouver : *aller réclamer son dû* (part de 20 %), *racheter la créance* (moitié
   du restant dû ; pas au-delà de 30 d, seuil où un défaut coûte au débiteur son affaire), ou *refuser*.
2. Face au débiteur : *exiger son dû* (sa bourse puis sa caisse ; les témoins s'en souviennent, un colérique peut
   envoyer promener), *prendre en marchandises* (au prix de référence), ou *lui accorder 14 jours*.
3. « Ce qu'il est advenu » : une carte de dénouement. Sans rien faire avant l'échéance, le moteur suit son cours.

Limites : 3 affaires en cours, 1 nouvelle par jour, un donneur refusé ne revient pas avant 14 jours. « Vivre une
semaine » s'arrête sur une carte qui demande une décision, au plus une fois par jour, et ne tranche jamais. Les
affaires se suivent dans **Requêtes → Affaires** (avec un bouton qui mène à la personne) et dans **Journal →
Affaires**. À la succession, une affaire suit l'héritier si le donneur le connaît.

**Mesures.** Avant d'écrire : 3,1 à 4,0 premières échéances manquées par saison dans le royaume (graines 42, 7,
11, 16 ans). Avec un joueur qui vit 16 ans au pilote et tranche chaque carte : 0,37 à 0,82 offre par saison
(24 à 53 en 16 ans), intégrité 0 sur les trois graines, 23,9 à 26,1 ms par jour en jouant. En observateur, le monde
est inchangé (mêmes caravanes et escortes sur la graine 42) et tourne à 20,9 ms par jour. Une ancienne sauvegarde se
charge et vit 14 jours sans erreur. *La dette seule reste rare* (une offre par saison au plus, souvent aucune) : la
cible de la fiche, 2 à 4 affaires par saison, demandera les affaires suivantes (16, 17).

### Playtest du 13 décembre, La dette — profil débutant, téléphone

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Confusion | 2 | Après « Aller réclamer son dû », le joueur ne sait pas où trouver le débiteur : il essaie l'onglet Affaires (ses entreprises), puis Requêtes (« aucune promesse en cours »), puis le Journal ; 9 actions | Le message dit où est le débiteur ; Requêtes affiche les affaires en tête, avec « Aller à … » ; « Ma vie » garde la promesse | corrigé, couvert par un test, vérifié en jeu (3 actions) |
| C2 | Visuel | 4 | « Il est en ce moment à Halle du Marché » : l'article manque | Une petite grammaire des noms (`src/engine/grammaire.ts` : genre et nombre lus sur le premier mot, élision, « au », « aux », « du », accord de « fermée ») ; environ 220 phrases du moteur et de l'interface s'en servent (« à la Halle du Marché », « au Fournil de Perrine », « pour la Forge d'Aldric », « La Halle du Marché est fermée », « déclare la guerre à la Maison de Clairval »). Les noms de localités restent sans article. Textes de 2 ans simulés relus sur les graines 42, 7 et 11 (62 000 textes) : aucun nom commun sans article | corrigé, couvert par des tests (`tests/articles.test.ts`), vérifié en jeu |
| C3 | Visuel | 4 | Le créancier, resté sur la place, « te verse ta part » sur-le-champ | « Odon, prévenu, te fait porter ta part » | corrigé, vérifié en jeu |
| C4 | Confusion | 3 | Après un délai de 14 jours, le Journal dit « on saura mardi » | Au-delà d'une semaine : « dans 14 jours » ; une seule notification au lieu de deux | corrigé, couvert par un test |
| — | Point fort | — | La carte s'ouvre d'elle-même en arrivant devant le débiteur ; trois choix qui font hésiter ; après « exiger », il passe à « Méfiant » | — | — |

Nom de l'onglet (décidé avec Stéphane le 13 décembre) : l'onglet **Affaires** (emploi, logement, entreprises, charrettes,
dettes) portait le même nom que ces affaires. Il s'appelle désormais **Biens** ; « affaires » reste le nom des histoires
en cartes de décision (Requêtes → Affaires, Journal → Affaires). Seul l'affichage change : l'identifiant interne de
l'onglet reste `affaires`, aucune sauvegarde n'est touchée. L'aide (touche ?), le message de fondation d'un établissement
et celui d'une promesse payée en partie (« Biens, « On te doit » ») disent « Biens ». Les tableaux de playtest plus haut
gardent l'ancien nom, celui que voyaient les joueurs. Preuve : `production/qa/evidence/onglet-biens-390x844.png` et
`onglet-biens-1280x800.png`.

Preuves de C2 : `production/qa/evidence/articles-requetes-*.png`, `articles-commandes-390x844.png`.

Preuves : `production/qa/evidence/affaire-carte-offre-*.png`, `affaire-carte-face-*.png`, `affaire-carte-fin-*.png`,
`affaire-requetes-*.png`, `affaire-journal-*.png` (390 × 844 et 1280 × 800).

## Les petites affaires (story 016, 13 décembre)

Demande de Stéphane : « le jeu est toujours trop monotone ». La mesure lui donnait raison. Un joueur qui enchaîne
« Vivre une semaine » pendant 2 ans ne recevait que 0,12 à 0,19 décision par semaine, et 91 à 94 % des semaines
passaient sans aucune.

Les **petites affaires** (`src/engine/moments.ts`, fiche `design/gdd/quetes-en-cartes.md` § v1.1) sont des cartes
à une seule étape. Chacune naît d'un fait du jour autour du joueur, puis se tranche en un choix. Il y en a 14 :

- un patron à court qui demande un prêt (un vrai prêt du joueur, à 5 % par semaine) ;
- un affamé qui demande l'aumône ;
- une échéance manquée envers le joueur ;
- une querelle à trancher ;
- des noces ;
- un deuil ;
- une requête apportée en personne ;
- une partie de dés ;
- une provocation (la bagarre se fait à mains nues, personne n'en meurt) ;
- un atelier à céder ;
- des gages impayés ;
- une place perdue ;
- un malade à veiller ;
- la fête du premier jour de chaque saison.

Chaque choix passe par le moteur, et rien n'est créé. Elles utilisent la même carte, le même Journal → Affaires
et le même arrêt de « Vivre une semaine » que La dette.

**Rythme** (valeurs dans `MOMENTS`) :

- une seule petite affaire attend à la fois, et 2 au plus naissent sur 7 jours ;
- un tirage par jour, réussi 3 fois sur 10 ;
- une même sorte revient après un délai, et une même personne après 14 jours ;
- l'échéance manquée et la fête viennent sans tirage ;
- la naissance ne touche pas au hasard du monde ;
- une carte sans réponse se referme à son délai (« L'occasion est passée ») et reste au Journal.

**Mesures** (2 ans de « Vivre une semaine », réponses en tournant sur les options, graines 42, 7 et 11) :

- décisions par semaine : **1,19 / 1,38 / 1,41**, contre 0,12 / 0,15 / 0,19 avant ;
- semaines sans décision : **25 / 9 / 22 %**, contre 94 / 91 / 91 % ;
- 3 ou 4 décisions au plus en une semaine, chapitres et La dette compris. Sans le plafond de 2 petites affaires
  par semaine, on montait à 5 ;
- intégrité 0, et 34 à 35 ms par jour simulé (32 à 35 ms avant) ;
- 8 ou 9 sortes de cartes par graine. Après 2 ans, la bourse du joueur atteint 1 400 à 3 000 d.

Quatre anciens tests supposaient une semaine sans arrêt, ou un onglet Affaires sans autre carte que La dette. Leur
mise en place a été adaptée, sans changer ce qu'ils vérifient : `affaires-dette`, `histoire`, `mercenaires` et
`playtest-intendant`.

### Playtest du 13 décembre, petites affaires — profil débutant, téléphone

En 4 semaines de jeu, le joueur a vu 2 chapitres et 6 sortes de cartes :

- « Odon te défie aux dés » ;
- « Perrine a besoin d'argent » (prêt de 65 d) ;
- une requête de réconciliation ;
- « Martin a perdu sa place » ;
- La dette ;
- la fête de l'été (tournée de 36 d).

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Confusion | 3 | « 14 contre 12 : Odon empoche tes 5 d » : quel total est le mien ? | « Ses 14 contre tes 12 », « Tes 14 contre ses 12 » | corrigé, couvert par un test (vu en échec), pas rejoué en jeu |
| C2 | Visuel | 3 | « S'elle fait défaut », « jusqu'à le Fournil de Perrine » ; le test trouve aussi « L'échéance de Odon » | « Si elle », « jusqu'au Fournil », « d'Odon », y compris dans La dette publiée | corrigé, couvert par des tests (vus en échec) ; « Si elle » et « jusqu'au » vérifiés en jeu |
| C3 | Visuel | 4 | « Ermengarde Vasseur est mort de vieillesse », « Agnès Corbin et Perrine Fournier sont devenus amis » | « est morte », « morte assassinée », « devenues amies » | corrigé, couvert par un test (vu en échec), pas revu en jeu |
| C4 | Visuel | 3 | « Tu t'y engages (avant dans 10 jours) » ; La dette disait aussi « avant dans 20 jours » après un délai | « à tenir d'ici 10 jours », « d'ici mardi », « aujourd'hui même » | corrigé, couvert par un test (vu en échec), vérifié en jeu |
| C5 | Confusion | 3 | Martin demande « où frapper », mais rien ne permet de le recommander à la ferme où je travaille | L'option reste visible, grisée : « La Ferme des Lebrun n'embauche pas en ce moment. » | corrigé, couvert par un test (vu en échec), vérifié en jeu |
| — | Point fort | — | La fête arrive le soir du premier jour de l'été, avec une tournée que toute la salle boit ; une carte de prêt où il faut peser 65 d sur 147 | — | — |

Preuves : `production/qa/evidence/story-016-*.png` (390 × 844) : les cartes des dés, du prêt, de la requête, de la
place perdue et de la fête, le choix du prêt, la tournée, puis Journal → Affaires plein et vide.

## Les échos (story 017, 13 décembre)

En v1.1, une petite affaire se refermait sans suite : prêter ou refuser ne changeait rien à ce qui venait ensuite.
Avec les **échos** (`src/engine/echos.ts`, fiche `design/gdd/quetes-en-cartes.md` § v1.2), la ville se souvient.

- Un choix laisse une **trace** sur la personne qu'il touche. Elle est favorable si tu as prêté, donné, accordé un
  délai, veillé un malade… Elle est défavorable si tu as refusé un prêt, exigé ta créance, donné tort à quelqu'un,
  rossé quelqu'un…
- Entre 14 et 56 jours plus tard, la trace peut revenir en carte :
  - « **Un bienfait rendu** » : la personne t'apporte ce que produit son atelier, quelque chose de son sac ou
    quelques pièces, pour environ 15 d. Tu l'acceptes, ou tu la remercies sans rien prendre, ce qui la touche
    davantage ;
  - « **Une vieille rancune** » : elle raconte partout que tu es « un usurier », « une brute »… Tu peux lui
    parler (selon ta diplomatie et ton charisme), réparer (10 à 25 d) ou laisser dire. Laissé à lui-même, le
    ragot touche jusqu'à 8 de ses proches. Tes amis n'y croient pas, et c'est le colporteur qu'ils estiment moins.
- Une trace ne revient qu'une fois. Les échos et La dette entrent dans le plafond des petites affaires : au plus 2
  nouvelles cartes sur 7 jours. Leur naissance ne touche pas au hasard du monde.

**Mesures** (2 ans, graines 42, 7 et 11) :

- décisions par semaine : 1,25 / 1,41 / 1,31 ;
- semaines sans décision : 16 / 13 / 28 % ;
- au plus 3 à 4 décisions en une semaine. Avant que La dette partage le plafond, la graine 11 montait à 7 ;
- échos : 13 à 15 % des cartes. Ce sont surtout des bienfaits, avec 1 rancune en 2 ans ;
- intégrité 0, et 27,4 ms par jour simulé (30,2 ms sans les échos, graine 42).

Les sauvegardes d'avant les échos se chargent et continuent sans écart.

### Playtest du 13 décembre, échos — profil débutant, téléphone

Aélis prête 35 d à Aldric Ferrand pour sa forge. Seize jours plus tard, la carte « Aldric n'a pas oublié » s'ouvre :
« Il y a deux semaines, tu lui as prêté 35 d quand il ne pouvait plus payer ses ouvriers… » Aldric apporte deux
fagots de bois. Elle les accepte, ils arrivent dans sa besace, et le Journal note le présent.

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Bug | 2 | La carte « Bertrand est malade » s'ouvre après la mort de Bertrand. Aélis laisse une miche « à son chevet » | Une carte ne s'ouvre plus si la personne venue te trouver est morte, ni, pour une querelle, des noces ou des gages, si l'autre personne l'est | corrigé, couvert par un test (vu en échec), pas rejoué en jeu |
| C2 | Ennui | 3 | 3 cartes de dés sur 5, deux fois avec la même phrase d'ouverture | Quatre ouvertures pour les dés. Chaque sorte fait tourner ses textes : deux cartes de même sorte ne s'ouvrent jamais de suite sur les mêmes mots | corrigé, couvert par un test (vu en échec), pas revu en jeu ; mesure inchangée |
| — | Point fort | — | Le prêt revient deux semaines plus tard sous forme de présent, et la carte rappelle le geste | — | — |

La besace montrait 4 fagots : le pilote en avait acheté 2, parce qu'il achète du bois quand le sac est vide
(vérifié par simulation). Ce n'est pas un bug.

Preuves : `production/qa/evidence/story-017-*.png` (390 × 844) : la carte d'Aldric, le présent accepté, la besace
et le Journal.

## Les aléas du monde en cartes (story 018, 13 décembre)

Les aléas du monde (grand froid, incendie, sécheresse, belle récolte) n'étaient qu'une ligne du Journal. Trois
petites affaires en naissent désormais (`src/engine/moments.ts`, fiche `design/gdd/quetes-en-cartes.md` § v1.3) :

- « **Un foyer sans feu** » : en hiver ou par grand froid, un voisin grelotte, faute de bois. Tu lui portes deux
  fagots (de ton sac, ou achetés pour lui au vendeur le moins cher), tu lui donnes 10 d, ou tu passes ton chemin ;
- « **Un incendie** » : l'atelier d'un voisin a brûlé dans la nuit. Tu aides à déblayer (3 heures sur place), tu
  donnes 15 d pour rebâtir, ou tu passes ton chemin. Un incendie vient sans tirage, mais sous le plafond de la
  semaine ;
- « **Les travaux des champs** » : pendant une sécheresse ou une belle récolte, le fermier cherche des bras. Tu
  travailles 6 heures, payées par sa ferme comme une journée ordinaire, avec deux boisseaux de grain en plus après
  une belle récolte. Ou tu refuses.

Chaque aide passe par le moteur (bois, pièces, énergie, heures, gages) et laisse une trace que les échos peuvent
faire revenir : « tu lui as porté du bois quand il grelottait sans feu ». La fièvre a déjà sa carte, « Un malade ».

**Mesures** (2 ans, graines 42, 7 et 11) :

- décisions par semaine : 1,28 / 1,51 / 1,38 (1,25 / 1,41 / 1,31 avant) ;
- semaines sans décision : 16 / 12 / 19 % (16 / 13 / 28 % avant) ;
- au plus 3 à 4 décisions en une semaine, comme avant ;
- 5 cartes d'aléas en 2 ans, pour chaque graine ;
- intégrité 0, et 25,0 à 27,4 ms par jour simulé (23,6 à 27,9 ms avant, graine 42).

### Playtest du 13 décembre, aléas — téléphone

Les trois cartes ont été jouées au doigt dans le jeu construit. Chaque partie avait vécu au pilote (graine 42)
jusqu'à ce que la carte attende. Gaucher grelotte le 9 Hiver : sans bois sur soi, on lui achète deux fagots (6 d).
Le Bois de la Combe brûle le 8 Été : déblayer prend trois heures sur place. Pendant la sécheresse du 18 Été 1248,
six heures aux champs rapportent 12 d.

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Bug | 3 | L'incendie du Bois de la Combe parle de « poutres noircies » dans un bois, et le dénouement dit « tout le quartier t'a vue à l'œuvre » alors que le patron était seul | Ce qui reste dépend de l'atelier (souches, grange, étais, poutres), et le dénouement dit qui t'a vu : personne d'autre, un voisin nommé ou le nombre de voisins | corrigé, couvert par un test (vu en échec), revu en jeu |
| C2 | Confusion | 4 | Après la journée aux champs, le remerciement vient entre guillemets sans dire qui parle | « Gautier te remercie : « Sans toi, les blés auraient séché sur pied. » » | corrigé, couvert par un test (vu en échec), revu en jeu |
| — | Équilibrage | 4 | 12 d pour 6 heures : la paie ordinaire d'un débutant à la ferme, à peine plus que les 10 d qu'on donne d'un geste | aucune : c'est l'économie du travail, à décider par Stéphane | ouvert |

Preuves : `production/qa/evidence/story-018-*.png` (390 × 844) : les trois cartes, l'achat des fagots, le Journal,
le déblaiement et la journée aux champs.

## Le racket en cartes (story 019, 13 décembre)

La bande de Valcendre rançonne les ateliers de la localité 7 à 15 fois par an, et le joueur ne le voyait jamais.
Deux petites affaires en chaîne en naissent désormais (`src/engine/moments.ts`, fiche
`design/gdd/quetes-en-cartes.md` § v1.4) :

- « **Un voisin rançonné** » : un habitant qui t'apprécie vient de payer la bande. Tu portes plainte contre le chef
  (un avis de recherche, 40 d de prime), tu lui rends la somme de ta bourse, ou tu ne t'en mêles pas ;
- « **Les représailles** » : 3 à 28 jours après ta plainte, le chef te barre la route. Tu fais front, seul à seul et
  à mains nues (s'il gagne, il prend jusqu'à 20 d dans ta bourse), tu achètes la paix pour 20 d, ou tu prends la
  fuite. Quelle que soit l'issue, il ne revient pas pour cette plainte.

Si le guet arrête le chef pendant ce temps, tu l'apprends dans ton Journal : « ta plainte a porté ». Plainte et
somme rendue laissent une trace que les échos peuvent faire revenir. La pénurie disputée et la brouille, prévues
d'abord sous ce numéro, attendent une source suffisante : mesurées, elles n'arrivent presque jamais dans la
localité du joueur.

**Mesures** (2 ans, graines 42, 7 et 11) :

- décisions par semaine : 1,34 / 1,50 / 1,47 (1,28 / 1,51 / 1,38 avant) ;
- semaines sans décision : 16 / 9 / 13 % (16 / 12 / 19 % avant) ;
- au plus 3 à 4 décisions en une semaine, comme avant ;
- 2 à 4 voisins rançonnés en 2 ans, et 0 à 1 représailles en répondant au hasard ;
- un joueur qui porte plainte à chaque fois subit des représailles après 50 à 100 % de ses plaintes, et gagne
  4 bagarres sur 7 ;
- intégrité 0, et 27,0 à 33,4 ms par jour simulé (31,0 à 35,2 ms avant, mesurés en alternance, graine 42).

Le guet arrête rarement les bandes : une seule plainte sur neuf a mené à une arrestation. La carte promet donc
seulement que le guet arrêtera le chef « s'il le croise ».

### Playtest du 13 décembre, racket — téléphone

Les deux cartes ont été jouées au doigt dans le jeu construit, sur des parties vécues au pilote. Graine 42 :
plainte contre Raoul pour l'Auberge du Sanglier Gris. Trois jours plus tard, Raoul et Colin barrent la ruelle, et
Raoul finit au sol (santé −11). Graine 7 : les 40 d rendus à Aldric passent de bourse à bourse. Un double clic sur
« Acheter la paix » ne paie qu'une fois, et la carte ne revient pas après un rechargement.

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Bug | 3 | Après la plainte, Raoul pense de mieux en mieux du joueur (−28, puis −23 trois jours plus tard) : il apprend la plainte par la rumeur, qui la compte comme un service rendu à l'aubergiste | Un geste fait contre quelqu'un nomme sa cible et sa bande, qui le prennent mal ; les autres habitants l'apprécient toujours | corrigé, couvert par un test (vu en échec), revu en jeu : Raoul « Rival » à −33 |
| — | Équilibrage | 4 | Le guet arrête rarement le chef : la plainte rapporte surtout l'estime du voisin et des témoins | aucune : la ronde du guet relève de la justice, à décider par Stéphane | ouvert |

Preuves : `production/qa/evidence/story-019-*.png` (390 × 844) : les deux cartes, la plainte, la bagarre dans le
récit, le Journal, Raoul dans les relations, les 40 d rendus et la paix achetée.

## La fête raconte la saison (story 020, 13 décembre)

Mesurée après la story 019, la fête de saison faisait presque toutes les redites : quatre fois par an la même carte,
le même paragraphe et les mêmes dénouements. Elle a maintenant ses mots (`src/engine/moments.ts`, fiche
`design/gdd/quetes-en-cartes.md` § v1.5), et ses effets ne changent pas :

- une **scène de saison** : le mai enrubanné, le feu de la Saint-Jean, le cidre nouveau, les châtaignes sous la
  neige… Il y en a trois par saison, choisies par l'année : la même ne revient qu'au bout de trois ans. « Rentrer
  tôt », le lieu de la danse et le vœu de la tournée changent de la même façon ;
- au plus **un fait de la saison écoulée** dans la localité : un deuil (« On boit à la mémoire d'Ermengarde
  Vasseur, morte au printemps. »), des noces, une naissance, ou un aléa (« Le grand froid ne lâche pas Valcendre :
  on boit pour se réchauffer. »). La famille du joueur est dite comme la sienne (« ta mère », « tes noces »,
  « ton fils ») ;
- **un voisin que tu as aidé** cette saison, et qui t'apprécie encore, lève sa chope vers toi : « À Aélis, qui ne
  laisse pas tomber ses voisins ! ».

En passant, la bière de la tournée est désormais comptée comme bue. Avant, elle sortait du tonneau sans être comptée,
et le bilan matière du monde perdait 48 à 60 chopes en 2 ans. Ce registre ne sert qu'aux contrôles.

**Mesures** (2 ans au pilote, graines 42, 7 et 11) :

- cartes relues mot pour mot : 0 / 0 / 1 (3 / 3 / 5 avant), dont la fête : 0 (3 / 3 / 4 avant) ;
- dénouements relus mot pour mot : 1 / 2 / 1 (6 / 5 / 7 avant), dont la fête : 0 (5 / 3 / 6 avant) ;
- bourse du joueur à la fin identique au denier près : le monde suit le même cours qu'avant ;
- bilan matière juste sur les trois graines.

### Playtest du 13 décembre, fêtes — téléphone

Deux fêtes jouées au doigt dans le jeu construit, sur des parties vécues au pilote (graine 42). À la fête de l'été,
on boit à la mémoire d'Ermengarde Vasseur, et l'aubergiste Mathilde trinque à Aélis : au printemps, Aélis lui avait
rendu les 30 d qu'un chef de bande lui avait extorqués. La danse se fait « autour du feu », avec Clément Ancelin, et
le Journal → Affaires la garde. Au printemps 1248, la carte dit le grand froid, que l'en-tête affiche aussi, et
Bertrand trinque ; la tournée de 12 chopes coûte 36 d. Après un rechargement, la carte ne revient pas. Aucune erreur
dans la console.

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| — | Point fort | — | La fête rappelle ce que le joueur a fait (l'argent rendu à l'aubergiste) et ce qu'a vécu le village (un deuil, le grand froid) | — | — |
| — | Lisibilité | 4 | Pendant la fête d'été, une épidémie était en cours, mais la carte parle du deuil, qui passe avant : la fête ne dit qu'un fait | aucune : c'est la règle ; à revoir si un joueur le trouve étrange | ouvert |

Preuves : `production/qa/evidence/story-020-*.png` (390 × 844) : les deux fêtes, la danse, la tournée, le Journal et
le rechargement.

## Le récit de la semaine sans redites (story 021, 13 décembre)

Une fois les cartes variées, le texte le plus relu était le récit de « Vivre une semaine ». Chaque lundi, il redisait
« Perrine Fournier se dit satisfaite du travail d'Aélis Garnier au Fournil de Perrine. » (25 à 29 fois en 2 ans) et
la prime de contremaître (20 à 22 fois), qui prenaient la place des vrais faits. Désormais
(`weekFacts`, `src/engine/playerPower.ts` ; fiche `design/gdd/quetes-en-cartes.md` § v1.6) :

- le patron dit qu'il est satisfait **à la première bonne semaine** d'une place, puis **après un avertissement**, en
  te tutoyant (« Perrine Fournier se dit satisfaite de ton travail au Fournil de Perrine. ») ;
- la **prime** rejoint la ligne du travail : « 48 h de travail (contremaître au Fournil de Perrine), et 7 d de
  prime. » ;
- les **tournois** annoncés ensemble tiennent en une phrase : « Trois tournois sont annoncés pour dans neuf jours, au
  matin : à Valcendre (80 d au vainqueur), à Hautepierre (65 d) et à Port-Morin (18 d) ; inscription : 10 d. » ;
- une place qui vient de changer n'est nommée qu'une fois.

Le journal des faits et la simulation ne changent pas : la louange et la prime y restent, la réputation
« Travailleuse » les compte toujours.

**Mesures** (2 ans au pilote, graines 42, 7 et 11) :

- « satisfaite » dans le récit : 1 / 1 / 1 (29 / 25 / 25 avant) ; phrase de prime parmi les faits : 0 ;
- phrases de faits relues, chiffres à part : 10 / 20 / 21 (65 / 69 / 66 avant) ;
- faits d'importance 3 ou plus montrés : 13 / 12 / 14 (9 / 9 / 12 avant). Une déclaration de guerre, la prise de
  Clairmarché, un débiteur qui fait défaut : la routine les cachait ;
- en contrepartie, plus de semaines sans fait marquant (26 à 39 sur 62 à 69, contre 20 à 31) ;
- bourse finale, hasard et nombre de faits du monde identiques.

### Playtest du 13 décembre, récit de la semaine — téléphone

Sept semaines vécues au doigt dans le jeu construit, depuis une partie préparée au pilote (graine 42, semaine 17).
Une semaine ordinaire ne parle plus de la satisfaction du patron, ni dans le récit ni en notification. La promotion
au grade de contremaître donne « 41 h de travail, et 4 d de prime. Nouvelle place : contremaître au Fournil de
Perrine. ». À la fête de l'Hiver, deux tournois tiennent en une phrase. Aucune erreur dans la console.

| ID | Type | Gravité | Ce qui arrive au joueur | Correction | Statut |
|---|---|---|---|---|---|
| C1 | Lisibilité | 4 | La semaine de la promotion nommait trois fois « contremaître au Fournil de Perrine » | la ligne du travail ne répète pas une place qui vient de changer | corrigé et vérifié en jeu |
| — | Ennui | 4 | Une semaine calme ne dit plus rien du monde | aucune pour l'instant (fiche § v1.6, risques) | ouvert |

Preuves : `production/qa/evidence/story-021-*.png` (390 × 844).

## « Ma vie » regroupe la routine (cycle du 13 décembre)

Le journal « Ma vie » listait chaque louange du lundi et chaque prime de contremaître : un tiers de ses lignes. Il
les regroupe désormais en une ligne par affaire, la plus récente, avec le compte et la date de la première
(`lifeJournal`, `src/engine/playerPower.ts` ; limite connue de la story 021, fiche § v1.6) :

- « Perrine Fournier se dit satisfaite du travail d'Aélis Garnier au Fournil de Perrine. · 13 semaines, depuis le
  8 Automne 1247 » ;
- « Prime de contremaître : 5 d sur les bénéfices du Fournil de Perrine. · 11 primes, 60 d en tout, depuis le 22
  Automne 1247 » ;
- patron d'une affaire, le joueur voit les louanges de ses ouvriers regroupées, une ligne par ouvrier ;
- une louange qui est une nouvelle (première bonne semaine, retour après un avertissement) garde sa ligne.

Le journal du moteur ne change pas : c'est l'affichage qui regroupe. Les autres onglets (Nouvelles apprises,
Chronique) sont inchangés.

Vérifié : 8 tests (vus en échec d'abord ; le cas du patron a été trouvé par une mutation qui survivait), 11
mutations tuées ; 483 tests, fuzz et migrations compris ; 16 ans simulés (graine 42 : intégrité, argent et objets
exacts, aucune mort de faim ; graine 7 : 26,7 ms par jour simulé, sous le budget de 40 ms). Joué au doigt (390 × 844)
et sur ordinateur (1280 × 720), profil débutant, sur une partie de 40 semaines au fournil : le journal se lit comme
une vie (dettes, plainte, maladie, promotion) ; une carte « La dette » et un rechargement en pleine partie se passent
sans erreur. Preuves : `production/qa/evidence/cycle-2026-12-13-ma-vie-*.png`.

## Une compagne de métier, pas un compagnon (cycle du 14 décembre)

Toutes les stories du plan étant livrées, ce cycle a repris les constats restés « non vérifiés en jeu » du README :
C34, C43 et C59 avaient en fait été vérifiés plus tard (cases du tableau mises à jour) ; seul C55 restait à voir.
Partie neuve sur téléphone (390 × 844), profil casseur : prénom vide refusé avec un message clair, double clic sur
« Au hasard », « Commencer » et « Louer un lit » sans double effet (le lit n'est payé qu'une fois), rechargement en
pleine partie qui reprend à l'identique, aucune erreur dans la console.

- **C55 vérifié en jeu** : après le premier salaire (18 d) et 5 d gagnés aux dés, le lit à 12 d fait retomber la
  bourse à 11 d ; l'objectif affiché reste « Devenir maître de son métier ».
- **C1 (lisibilité, gravité 3) — corrigé et vérifié en jeu** : le récit de la semaine disait « Nouvelle place :
  apprenti au Fournil de Perrine » et « (apprenti au …) » pour une joueuse. La place s'accorde désormais
  (`GRADE_LABEL_F`, `src/engine/playerPower.ts`) : « apprentie », « compagnonne », « maîtresse »,
  « contremaîtresse ». Test ajouté dans `tests/recit.test.ts`, vu en échec avant la correction. Vu en jeu : « Nouvelle
  place : apprentie au Fournil de Perrine. » (téléphone) et « 48 h de travail (maîtresse au Fournil de Perrine) »
  (ordinateur, 1280 × 720).
- **C2 (confusion, gravité 4) — ouvert, noté** : juste après l'embauche, à 0 d, l'objectif passe à « Avoir deux repas
  d'avance », car avoir un patron compte comme « Gagner ses premiers deniers » (`goals()`, `src/ui/HelpModal.tsx`).
  C'est voulu dans le code ; laissé tel quel.
- Reste au masculin ailleurs (fait le 15 décembre, section suivante) : les noms de grade de `career.ts` (« au grade de compagnon », « Ta place ·
  Contremaître »). Suite possible, hors de ce cycle.

Vérifié : 483 tests (fuzz et migrations compris) ; 16 ans simulés (graine 42 : intégrité, argent et objets exacts,
aucune mort de faim ; graine 7 : 27,8 ms par jour simulé, sous le budget de 40 ms). Preuves :
`production/qa/evidence/cycle-2026-12-14-*.png`.

## Les grades au féminin, et le récit sans ligne vide (cycle du 15 décembre)

Suite de C1 du 14 décembre : une joueuse n'est plus « compagnon » ni « contremaître » ailleurs que dans le récit. Le
grade s'accorde partout où il nomme une personne (`gradeName`, `src/engine/career.ts`) :

- la promotion (« … élève Aélis Garnier au grade de compagnonne au Fournil de Perrine »), pour la joueuse comme pour
  les habitantes ;
- l'embauche (« engagée comme compagnonne ») et l'apprentissage (« À Artisanat 17, tu passeras compagnonne. ») ;
- la prime (« Prime de contremaîtresse : 4 d sur les bénéfices… ») ;
- l'onglet Biens : « Ta place · Contremaîtresse », « Place de compagnonne », l'échelle Apprentie · Compagnonne ·
  Maîtresse · Contremaîtresse et « Pour passer maîtresse ».

Les montants, les grades et les règles ne changent pas : 16 ans simulés donnent les mêmes 330 775 échanges que la
veille.

Playtest du jour, sur la partie d'Aélis après 40 semaines (contremaîtresse au fournil), profil méthodique, téléphone
puis ordinateur :

| ID | Type | Gravité | Constat | Statut |
|---|---|---|---|---|
| C1 | visuel / lisibilité | 3 | Sur téléphone, « Contremaîtresse », plus long que « Contremaître », faisait déborder la carte de carrière : la jauge et le bouton « Demander une augmentation » étaient coupés à droite | corrigé : l'échelle passe sur deux lignes quand elle ne tient pas (`.grades`, `src/ui/styles.css`) ; vérifié en jeu (téléphone : deux lignes ; ordinateur : une ligne) |
| C2 | lisibilité | 4 | La carte de carrière disait « ton patron », « si le patron meurt » alors que Perrine est une patronne | corrigé : « ta patronne », « si la patronne meurt » ; vérifié en jeu |
| C3 | visuel | 3 | « Compris » sous la fin d'une affaire ajoutait au récit une ligne vide (l'heure seule), depuis la story 014 | corrigé : le récit ignore un résultat sans texte (`feedWith`, `src/ui/useGame.ts`), test vu en échec ; vérifié en jeu en rejouant la même scène |
| C4 | frustration | 3 | Après avoir accepté d'aller réclamer la dette de Gilles, « Vivre une semaine » laisse passer les 7 jours sans prévenir ; l'affaire échoue (« Tu n'es pas allée trouver Gilles à temps ») | ouvert : à décider (arrêter les jours ou prévenir avant l'échéance d'une affaire acceptée) |

Vérifié : 490 tests (6 sur les grades et 1 sur le récit, vus en échec d'abord ; fuzz et migrations compris) ; 16 ans
simulés (graine 42 : intégrité, argent et objets exacts, aucune mort de faim ; graine 7 : 19,7 ms par jour simulé, sous
le budget de 40 ms). Preuves : `production/qa/evidence/cycle-2026-12-15-*.png`.

## La patronne, et une seule notification à l'embauche (cycle du 16 décembre)

Toutes les stories sont livrées. C4 (une affaire acceptée échoue pendant « Vivre une semaine ») touche la règle 8 de
la fiche validée (`design/gdd/quetes-en-cartes.md`, « le pilote s'arrête sur une carte qui demande une décision ») :
il attend la décision de Stéphane et n'est pas changé ici.

Partie neuve sur ordinateur (1280 × 720), profil pressé : une joueuse « Fille d'artisan » se fait embaucher au
Fournil de Perrine dès la première heure, travaille 8 h, vend le médaillon du chapitre 1 (le chapitre 2 suit : « il
cherche qui a vendu un médaillon »), puis vit une semaine. Puis, au téléphone, la partie d'Aélis devenue maîtresse.

| ID | Type | Gravité | Constat | Statut |
|---|---|---|---|---|
| C1 | lisibilité | 4 | L'atout « Fille d'artisan » disait « entre directement comme compagnon » | corrigé (`perks.ts`) ; vérifié en jeu |
| C2 | lisibilité | 4 | « Tes heures ne dépendent plus du bon vouloir du patron » chez Perrine ; « s'apprend en secondant le patron, une fois maître » pour une joueuse | corrigé : « de la patronne », « en secondant la patronne, une fois maîtresse » (`contracts.ts`, `career.ts`) ; vérifié en jeu (ordinateur, puis téléphone) |
| C3 | ennui | 4 | L'embauche s'affichait deux fois : « C'est fait » puis « Nouvelle », le même fait en d'autres mots | corrigé : une action ne notifie plus son propre événement, que son message vient de dire (`withoutEcho`, `src/ui/useGame.ts`) ; vérifié en jeu |
| — | point fort | — | Les chapitres suivent le choix précédent (vendre le médaillon amène Arnoul à chercher le vendeur) | — |

Vu en jeu au passage : « Place de compagnonne », « Ta place · Compagnonne », « engagée comme compagnonne » et
« (compagnonne au Fournil de Perrine) » sur ordinateur (corrections du 15 décembre).

Vérifié : 494 tests (4 nouveaux, vus en échec d'abord ; fuzz et migrations compris) ; 16 ans simulés (graine 42 :
intégrité, argent et objets exacts, aucune mort de faim, mêmes 330 775 échanges ; graine 7 : 27,6 ms par jour simulé,
sous le budget de 40 ms). Preuves : `production/qa/evidence/cycle-2026-12-16-*.png`.

## La nouvelle place dite une seule fois (cycle du 17 décembre)

Toutes les stories sont livrées ; C4 attend toujours la décision de Stéphane (règle 8 de la fiche validée).

Partie neuve au téléphone (390 × 844), profil débutant : un garçon avec le « Petit pécule » regarde la Halle fermée à
6 h puis ouverte à 7 h, la carte de la Région (« risque d'embuscade 31 % »), loue puis rend une charrette, travaille
8 h à la ferme, puis vit une semaine.

| ID | Type | Gravité | Constat | Statut |
|---|---|---|---|---|
| C1 | ennui | 4 | Le récit de la semaine disait l'embauche deux fois : « Nouvelle place : apprenti au Fournil de Perrine » puis, dans les faits marquants, « Aymeric de Nulle-Part entre en apprentissage au Fournil de Perrine… » | corrigé : quand la place change, la ligne « Nouvelle place » la dit et le fait d'embauche du pilote n'est plus repris (`weekFacts(…, { placeSaid })`, `src/engine/playerPower.ts`) ; la ligne est écrite même quand le train de vie ne change pas, si le joueur n'a pas encore travaillé ; vérifié en jeu (graine 42, téléphone puis ordinateur) |
| — | point fort | — | Le conseil de la charrette est clair : « Aucun achat d'ici ne rapporterait là-bas aujourd'hui », chaque ligne « à perte » (voulu en début de partie) | — |
| — | point fort | — | Le chapitre 2 suit le choix du chapitre 1 | — |

Une embauche que la ligne « Nouvelle place » ne dit pas (celle d'un autre habitant, ou une semaine sans changement
de place) reste un fait marquant.

Vérifié : 496 tests (2 nouveaux, vus en échec d'abord) ; 16 ans simulés (graine 42 : intégrité, argent et objets
exacts, aucune mort de faim, mêmes 330 775 échanges ; graine 7 : 25,7 ms par jour simulé, sous le budget de 40 ms).
Preuves : `production/qa/evidence/cycle-2026-12-17-*.png` (dont l'avant, « avant-embauche-redite »).

## « Ma vie » tutoie le joueur (cycle du 18 décembre)

Toutes les stories sont livrées ; C4 attend toujours la décision de Stéphane.

Partie d'Aélis, contremaîtresse (1978 d), sur ordinateur, profil méthodique : lire chaque onglet (Monde, Pouvoir,
Journal), accepter « La dette de Gilles », vivre une semaine ; puis, au téléphone, la partie d'Aélis maîtresse.

| ID | Type | Gravité | Constat | Statut |
|---|---|---|---|---|
| C1 | lisibilité | 3 | « Ma vie », le journal du joueur, le nommait à la troisième personne entre deux lignes qui le tutoient : « Ta compétence Gestion progresse », puis « Aélis Garnier promet à Perrine Fournier… », « Jeanne Fournier fait défaut sur sa dette envers Aélis Garnier ». Mesuré sur 2 ans de vie (4 parties) : 422 des 1 285 faits du joueur le nommaient ainsi | corrigé : chaque fait qui concerne le joueur le tutoie à la source (« Tu portes du bois à… », « …t'emprunte 40 d », « …fait défaut sur sa dette envers toi », « Perrine Fournier t'élève au grade de… », « …se dit satisfaite de ton travail »), comme la maladie, la mort ou le tournoi le faisaient déjà ; 0 fait nommé sur la même mesure ; vérifié en jeu (ordinateur et téléphone) |
| C4 | frustration | 3 | Revu : « Va trouver Gilles d'ici 7 jours », puis une pression sur « Vivre une semaine », et l'affaire échoue | corrigé le 19 décembre, sur décision de Stéphane, et vérifié en jeu (« Le pilote prévient la veille d'une échéance ») |
| — | point fort | — | L'onglet Pouvoir explique pourquoi personne ne peut s'engager (« les sans-emploi ont tous un maître… ») et montre le mercenaire de l'auberge | — |

La chronique de la famille, qui traverse les générations, garde la troisième personne : la promotion, l'entrée en
apprentissage et la parole manquée y sont écrites à part. Les faits recopiés tels quels par la chronique (titre,
vente, arrestation, mariage, naissance, mort) ne changent pas. Une ancienne sauvegarde garde le texte de ses faits
passés : seuls les faits nouveaux sont tutoyés (aucune sauvegarde n'est réécrite). La « Prime de contremaître » vue
au début de la session était l'un de ces anciens faits ; la prime suivante dit bien « Prime de contremaîtresse ».

Vérifié : 499 tests (3 nouveaux, vus en échec d'abord ; 3 tests adaptés à la deuxième personne, même intention) ;
16 ans simulés (graine 42 : intégrité, argent et objets exacts, aucune mort de faim, mêmes 330 775 échanges : seuls
des textes changent ; graine 7 : 24,9 ms par jour simulé, sous le budget de 40 ms). Preuves :
`production/qa/evidence/cycle-2026-12-18-*.png` (dont l'avant, « avant-ma-vie-troisieme-personne »).

## « Devenir maîtresse de son métier » (cycle du 19 décembre)

Toutes les stories sont livrées ; C4 attend toujours la décision de Stéphane.

Partie neuve au téléphone (390 × 844), profil casseur : prénom vidé, nom de famille trop long, double-clic sur
« Commencer » puis sur « Le vendre au marchand », « Vivre une semaine » relancée puis page rechargée en pleine
action, V martelé pendant qu'un chapitre est ouvert, Échap, nouveau rechargement.

| ID | Type | Gravité | Constat | Statut |
|---|---|---|---|---|
| C1 | lisibilité | 4 | L'objectif d'une joueuse disait « Devenir maître de son métier. Apprenti, compagnon, maître, contremaître : … », au milieu d'un jeu qui l'appelle déjà « compagnonne » | corrigé : « Devenir maîtresse de son métier. Apprentie, compagnonne, maîtresse, contremaîtresse : … » (`gradeName`, `src/ui/HelpModal.tsx`), inchangé pour un joueur ; vérifié en jeu (téléphone, puis ordinateur dans « Tous les repères ») |
| — | point fort | — | Le casseur ne casse rien : prénom vide refusé (« Il te faut un prénom pour commencer »), nom long coupé, une seule partie pour deux clics, 30 d une seule fois pour le médaillon, la semaine et le chapitre retrouvés après rechargement, V sans effet tant qu'une carte attend une réponse ; aucune erreur dans la console | — |
| — | point fort | — | Sur une partie neuve, « Ma vie » est tutoyée de bout en bout (« Tu entres en apprentissage… », « Perrine Fournier t'élève au grade de compagnonne… ») : correction du 18 décembre revue | — |

Vérifié : 500 tests (1 nouveau, vu en échec d'abord) ; 16 ans simulés (graine 42 : intégrité, argent et objets
exacts, aucune mort de faim, mêmes 330 775 échanges ; graine 7 : 20,6 ms par jour simulé, sous le budget de 40 ms).
Preuves : `production/qa/evidence/cycle-2026-12-19-*.png` (dont l'avant, « avant-objectif-maitre »).

## Le pilote prévient la veille d'une échéance (C4, cycle du 19 décembre)

Décision de Stéphane du 19/12/2026 (« Oui aux deux questions ») : règle 8 de la fiche des affaires, v1.7
(`design/gdd/quetes-en-cartes.md`). Une affaire acceptée échouait pendant « Vivre une semaine » sans que le joueur ait
eu la main : « Va trouver Gilles d'ici 7 jours », une pression sur V, et c'était manqué.

- La veille de l'échéance (moins de 18 h avant, `AFFAIRS.warnHours`), « Vivre une semaine » s'arrête **une fois par
  affaire** : « L'échéance de « La dette de Gilles (Perrine) » tombe cette nuit à minuit : va trouver Gilles Marchais,
  qui est en ce moment au Faubourg du Port… » (`warnAffairDue`, `src/engine/affaires.ts`).
- Relancer laisse filer : l'affaire échoue alors comme avant. Le pilote ne va jamais trouver le débiteur à ta place.
- Déjà à moins d'un jour au départ, l'arrêt est immédiat et le message ne dit pas « 0 min s'écoule ».
- Sur téléphone, la notification coupait le récit à trois lignes et cachait justement la raison de l'arrêt : la
  raison passe maintenant dans sa propre notification, « Le cours des jours s'arrête », lue en entière
  (`ActionResult.stop`, `src/ui/useGame.ts`). Cela vaut aussi pour un tournoi, un chapitre ou une affaire à décider.

Vérifié dans le jeu, avec la partie d'Aélis contremaîtresse, au téléphone et sur ordinateur : affaire acceptée le
jeudi 11 à 6 h 32, arrêt le mercredi 17 à 6 h 32, puis, en relançant, « Ce qu'il est advenu : Tu n'es pas allée
trouver Gilles à temps… ». 503 tests (3 nouveaux, vus en échec d'abord) ; 16 ans simulés (graine 42 : intégrité,
argent et objets exacts, mêmes 330 775 échanges ; graine 7 : 19,4 ms par jour simulé). Preuves :
`production/qa/evidence/cycle-2026-12-19-c4-*.png`.

## Les chapitres sur la carte des affaires (story 022, cycle du 19 décembre)

Un chapitre de l'histoire de « de Nulle-Part » s'ouvre maintenant sur la même carte qu'une affaire : par le bas sur
téléphone, centrée sur ordinateur, « Ton histoire · chapitre N sur 4 » en haut. Chaque choix dit son prix sur une
seconde ligne, comme l'exige la règle 3 de la fiche (§ v1.7) : « 30 d tout de suite ; le médaillon ne sera plus à
toi. », « Héloïse de Clairval devient ton alliée ; chez toi, on te regardera autrement. », « 80 d tout de suite ;
Héloïse de Clairval ne te le pardonnera pas de sitôt. ». Ce qui reste caché se dit incertain (« tu sauras peut-être
d'où tu viens »). Les choix ont les mêmes effets qu'avant.

- Un seul composant, `DecisionSheet` (`src/ui/AffairCard.tsx`), sert les affaires et les chapitres.
- La carte colle les signes doubles au mot par une espace insécable (`insecables`, `src/engine/grammaire.ts`) : le
  « » » de fin ne tombe plus seul sur sa ligne (capture « avant-guillemet-seul »).
- Les initiatives des habitants restent hors carte : elles se règlent sans choix du joueur, et n'arrivent toujours
  pas au pilote (0 en 2 ans sur trois graines, mesuré le 19/12/2026).

Vérifié : 507 tests (4 nouveaux, vus en échec d'abord) ; 16 ans simulés (graine 42 : intégrité, argent et objets exacts, mêmes 330 775 échanges ; graine 7 : 19,5 ms par jour simulé) ; dans le jeu construit, au téléphone et sur ordinateur,
« Plus tard », Échap, la réouverture depuis Journal → Ton histoire, un choix payé, une carte d'affaire et son
dénouement. Preuves : `production/qa/evidence/story-022-*.png`.

## Les habitants viennent te trouver (story 023, cycle du 19 décembre)

Jusqu'ici, toutes les cartes naissaient d'un ennui : une dette, un malade, un incendie, une querelle. Deux petites
affaires naissent maintenant de l'amitié, dans le même cadre que les autres (une chance par jour, au plus 2 par
semaine, une personne pas plus d'une fois en 14 jours). Elles prennent la place de cartes plus sombres, sans en
ajouter. Règles et chiffres : fiche `design/gdd/quetes-en-cartes.md`, § v1.8.

- **Une invitation** (18 h, jusqu'à 22 h) : un habitant de ta localité qui t'apprécie, ni de ta famille ni ton
  conjoint, te propose une chope à l'auberge. « Trinquer » : une heure, chacun paie la sienne, +4 / +2 de part et
  d'autre, compagnie +20 ; il reste à l'auberge avec toi pendant cette heure (« Trinque avec … »). « Payer les deux
  chopes » : il t'en sait plus gré. « Pas ce soir » ne change rien.
- **Un tour de main** (17 h, jusqu'au lendemain soir) : un habitant qui t'apprécie et te dépasse de 25 points dans
  une compétence te montre ses gestes. « Apprendre » : 2 h, autant qu'en quatre heures de pratique. « Échanger vos
  savoirs » : 3 h, chacun apprend de l'autre, si tu le dépasses de 15 points ailleurs ; sinon le choix dit pourquoi.
- Rien n'est créé de rien : la bière sort du stock de l'auberge, les deniers changent de bourse, l'expérience passe
  par `gainXp`.

Mesuré au pilote, 2 ans, graines 42 / 7 / 11 : 3 à 4 invitations et 3 à 4 tours de main par graine ; 1,41 à 1,47
décision par semaine (avant : 1,34 à 1,53), 4 au pire ; intégrité exacte ; 33,0 ms par jour simulé (graine 7).
Vérifié : 515 tests (8 nouveaux, vus en échec d'abord) ; 16 ans simulés (graine 42 : intégrité, argent et objets
exacts, mêmes 330 775 échanges) ; dans le jeu construit, au téléphone et sur ordinateur, les trois choix de
l'invitation et l'échange de savoirs. Preuves : `production/qa/evidence/story-023-*.png`.

## On vient te trouver à l'atelier (story 024, cycle du 19 décembre)

Au pilote, ton personnage passe toutes ses semaines dans un atelier, mais aucune carte ne naissait de son métier.
Deux petites affaires en naissent maintenant, là où tu as ta place ou une affaire à toi (fiche § v1.9) :

- **Une commande** (9 h, jusqu'à 22 h) : un habitant qui te connaît veut quatre pièces de ta main (miches au fournil,
  outils à la forge…). « Soigner l'ouvrage » : trois heures de travail payées comme d'habitude ; il paie la caisse et
  te laisse ta part, un quart du prix. « Le servir au comptoir » : il paie, sans plus. « Pas le temps » le froisse un
  peu.
- **Un apprenti d'un jour** (13 h, jusqu'au lendemain soir) : à 40 dans ton métier, un parent te confie son fils ou
  sa fille de 12 à 19 ans, ou le jeune vient seul. « Le prendre avec toi » : trois heures de travail, et il reste à
  tes côtés et apprend ; toi, tu gagnes un peu en gestion. « Lui montrer les gestes » : une heure, sans travailler.
- L'habitant qui tient compagnie au joueur (une invitation, un apprenti) reste jusqu'à l'heure de la fin comprise.

Mesuré au pilote, 2 ans, graines 42 / 7 / 11 : 3 à 4 commandes et 1 à 3 apprentis par graine ; 1,31 à 1,56 décision
par semaine, 4 au pire ; intégrité exacte ; 25,1 ms par jour simulé (graine 7). Vérifié : 526 tests (11 nouveaux) ;
16 ans simulés identiques (graine 42) ; dans le jeu construit, au téléphone et sur ordinateur, la commande soignée, le
comptoir et l'apprenti. Preuves : `production/qa/evidence/story-024-*.png`.

## La barre du bas sur téléphone (story 025, 20 décembre)

Sur téléphone et tablette, la page faisait 4 à 4,5 écrans de haut : les actions commençaient deux écrans sous la
carte. Une barre fixe en bas de l'écran montre maintenant une vue à la fois :
- **Lieu** : la carte et le lieu où tu es, avec le nombre de personnes présentes sur le bouton ;
- **Actions** : le récit et les actions ;
- **Moi** : les onglets de ton personnage ;
- **Journal**.

La vue ouverte survit au rechargement, et les notifications se posent au-dessus de la barre. Sur ordinateur, rien ne
change. Preuves : `production/qa/evidence/story-025-*.png`.

## Parler librement aux habitants (story 026, 20 décembre)

Dans la fenêtre d'un habitant, la zone « Parler librement » te laisse écrire ce que tu veux. Claude répond à sa
place, dans la page ouverte sur claude.ai, avec ton compte Claude (il te demande ton accord la première fois). Il
lit une fiche tirée du jeu : le métier, le caractère, l'humeur et la famille de l'habitant, ce qu'il pense de toi et
ce qu'il sait (rien de ce qu'il ignore). Il ne peut rien promettre qui change le jeu.
- Chaque réplique prend 10 minutes ; tu te sens un peu moins seul ; l'habitant gagne +1 d'affinité si vous ne vous
  étiez pas parlé depuis six heures. Rien d'autre : la réponse de Claude ne change jamais la partie.
- « Arrêter » coupe une réponse ; une réplique coupée ou échouée ne coûte rien. Fermer la fenêtre efface la
  conversation.
- Hors de claude.ai, ou si tu refuses l'accès à Claude, la zone n'apparaît pas.

Fiche : `design/gdd/parler-librement.md`. Vérifié : 537 tests (11 nouveaux, chacun vu en échec) ; 16 ans simulés
identiques (graine 42) ; dans le jeu construit, sur ordinateur et au téléphone, avec une fausse réponse de Claude
injectée par le navigateur de test. Une vraie réponse ne se voit que dans la page publiée. Preuves :
`production/qa/evidence/story-026-*.png`.

## La transmission des ateliers (story 028, 20 décembre)

Les patrons vieillissent. À 58 ans, un patron cède son atelier à quelqu'un qui y travaille et sait le métier
(18 à 55 ans, au moins 30 dans la compétence du métier). Son enfant, son père ou son frère le reçoit pour rien. Un
autre ouvrier, s'il est apprécié du patron, le rachète avec ses économies : tout ce qu'il peut payer jusqu'à la valeur
de l'atelier, en gardant 20 d, et au moins la moitié de cette valeur. L'atelier garde sa caisse, son stock et ses
ouvriers ; l'ancien patron y reste comme ouvrier s'il y a de la place. La chronique le raconte : « Aubin Lessart,
58 ans, cède les Essarts à Mainard Cognée, son ouvrier, pour 549 d. »
- Si c'est à toi que le patron pense (tu travailles chez lui, tu sais le métier, il t'apprécie et tu as de quoi
  payer), il t'attend et te le dit dans le journal. Dans sa fenêtre, « Son affaire » propose « Reprendre … » avec
  le prix, souvent bien moins cher qu'un rachat. Il faut être avec lui.
- Ton affaire à toi n'est jamais cédée à ta place.

Fiche : `design/gdd/transmission.md`. Vérifié : 546 tests (9 nouveaux, 11 mutations du code toutes attrapées) ;
10 parties de 8 ans comparées à l'ancienne version (2,4 transmissions par partie ; chômage, faim et défauts de
paiement inchangés à la marge ; intégrité et bilan d'argent à 0) ; 16 ans simulés sur les graines 42, 7 et 11
(intégrité et bilan à 0) ; reprise jouée dans le jeu construit, sur ordinateur et au téléphone. Preuves :
`production/qa/evidence/story-028-*.png`.

## Le guérisseur (story 029, 20 décembre)

Une nouvelle voie : soigner. La compétence **Médecine** part de 0. Aux champs et au bois, de jour, « 🌿 Cueillir des
simples (2 h) » donne des remèdes (plus en été, presque rien l'hiver ; l'agriculture aide). Un remède et une heure
soignent un malade ou un blessé (santé sous 70) : l'onglet Actions liste ceux de la localité (« Malades et blessés
ici », avec « Y aller »), et la fenêtre de l'habitant a une section « Soins », même s'il dort. « 🩹 Te soigner »
soigne le joueur.
- Le soin réussit de 45 % (débutant) à 95 % : la fièvre tombe, la santé remonte de 10 à 30. Raté, il rend 3 de santé.
- Le patient et sa famille de la localité s'en souviennent (une fois par jour et par patient), et le bruit court.
  « Soigner contre N d » rapporte quelques deniers si le soin réussit, contre moitié moins de gratitude.
- Au chevet d'un fiévreux, on peut prendre sa fièvre (10 % au début, moins avec le savoir).
- Grades : rebouteux (10), guérisseur (30), médecin (60), affichés dans l'onglet Personnage et dans la chronique.
  Dès le premier, les habitants dont un proche a la fièvre viennent te chercher.
- Médecin, et estimé d'un seigneur (affinité 20) : « Proposer tes services de médecin » dans sa fenêtre ; 40 d
  chaque lundi sur le trésor de sa maison.

Fiche : `design/gdd/guerisseur.md`. Vérifié : 563 tests (17 nouveaux, 24 mutations du code toutes attrapées) ;
`simulate.ts 1792 42` identique à avant (la compétence n'est pas tirée au hasard, rien ne change sans le joueur) ;
une année de guérisseur mesurée sur 3 graines (33 à 53 soins, 81 à 136 d, réputation locale jusqu'à 47) ; soins,
cueillette et prix joués dans le jeu construit, sur ordinateur et au téléphone. Preuves :
`production/qa/evidence/story-029-*.png`.

## L'Église (story 030, 20 décembre)

Sur la place, « ⛪ L'église de … » propose d'**entrer au service de l'église**. Quatre rangs : sacristain (sacristine),
clerc (clergesse), curé (prieure), abbé (abbesse). Le service monte avec chaque tâche.
- **Sacristain** : « Servir à l'église (2 h) ». À 40 de service, on devient clerc.
- **Clerc** : « Écrire pour les gens (2 h) », une fois par jour : les 3 habitants les plus aisés paient 2 d chacun.
  « Faire l'école » quand il y a des enfants de 6 à 13 ans (pas au début d'une partie : ce sont les enfants nés en jeu).
- **Curé** (200 de service, ne pas être marié, et on ne se marie plus ensuite) : la dîme chaque lundi (1 d par 50 d de
  bourse de chaque adulte, au plus 2 d) ; le dimanche matin, « Prêcher la paix » (la grogne baisse de 4 à 8 pour la
  semaine) ou « Prêcher contre les puissants » (elle monte, le peuple t'aime, le seigneur moins) ; les noces de la
  paroisse bénies (5 d) ; l'aumône (10 d aux cinq plus pauvres) ; « Donner asile » à un recherché, dans sa fiche :
  7 jours sans arrestation dans la localité.
- **Abbé** (un an de cure, 600 de service, affinité 30 du seigneur) : la dîme et le sermon sur toutes ses terres.

Fiche : `design/gdd/eglise.md`. Vérifié : 583 tests (20 nouveaux, 34 mutations du code, 33 attrapées et une sans effet) ;
`simulate.ts 1792 42` identique ; une carrière de 224 jours sur 3 graines (curé au 36e jour, +327 à +407 d, grogne en
baisse de 2 à 6 points, faim et défauts de paiement inchangés à la marge) ; écritoire, prieuré, sermon, asile joués
dans le jeu construit, sur ordinateur et au téléphone. Preuves : `production/qa/evidence/story-030-*.png`.

## Les guildes de métier (story 031, 20 décembre)

À son atelier (fournil, forge, auberge, ferme, bois, mine), « ⚒ La guilde des … » propose d'**entrer dans la guilde**
(10 d, savoir d'un compagnon). La guilde naît alors : les patrons du métier en sont les maîtres, le plus habile la mène.
- **Compagnon** : cotisation chaque semaine (2 d), et la guilde renfloue l'atelier d'un membre en difficulté.
- **Le chef-d'œuvre** (savoir 45) : 3 séances de 4 h, puis « Présenter au jury » après 28 jours de guilde (30 d).
  La chance est affichée : elle suit le savoir et l'estime des maîtres. Refusé, il est à refaire, 14 jours plus tard.
- **Maître juré** : on vote, et on peut être élu. Chaque année, un lundi, les membres élisent le maître qu'ils
  estiment le plus ; à égalité, le sortant reste.
- **Maître de la guilde** : 5 d de gages par semaine sur la caisse ; la cotisation se règle de 1 à 5 d (la baisser
  plaît, la monter déplaît).

Fiche : `design/gdd/guilde.md`. Vérifié : 601 tests (18 nouveaux, 36 mutations du code, 35 attrapées et une sans effet) ;
`simulate.ts 1792 42` identique ; 224 jours sur 5 graines avec et sans guilde (maître juré au 28e jour, argent et
défauts de paiement inchangés à la marge, deux fois plus de secours de guilde) ; entrée, jury, maîtresse de la guilde
joués dans le jeu construit, sur ordinateur et au téléphone. Preuves : `production/qa/evidence/story-031-*.png`.

## L'échevinage (story 032, 20 décembre)

Les notables d'une localité élisent trois échevins, dont le premier est maire. Sont notables les patrons d'un atelier
ou d'un commerce et les maîtres d'une guilde. Sur la place, « 🏛 L'échevinage de … » permet de **briguer** : l'élection
a lieu un lundi, au moins 7 jours plus tard, puis chaque année. Chaque notable vote pour celui qu'il estime le plus.
- **Campagne** : « Recevoir les notables » à l'auberge, le soir, une fois par semaine (3 d par convive, +4 d'estime).
- **Maire** : 5 d de gages par semaine ; « Distribuer le pain » aux pauvres qui ont faim (pris au pain en trop des
  fournils) et « Payer la corvée des chemins » aux sans-emploi, une fois par semaine chacun. L'intendance paie tant
  qu'elle garde 300 d (sa soupe, ses gardes) ; au-delà, c'est de ta poche.
- Le titre « maire de … » ou « échevin(e) de … » s'affiche dans l'en-tête.

Fiche : `design/gdd/echevinage.md`. Vérifié : 619 tests (18 nouveaux ; toutes les mutations du code attrapées) ;
`simulate.ts 1792 42` identique ; 224 jours sur 45 graines avec et sans maire (chemins 56 → 90, prospérité 75 → 79,5,
grogne 29,2 → 27,5, faim et crimes inchangés). Une supplique au seigneur, essayée puis mesurée, a été retirée : elle
appauvrissait la maison seigneuriale. Preuves : `production/qa/evidence/story-032-*.png`.

## Le comptoir de prêt (story 033, 20 décembre)

Sur la place de sa localité, avec au moins 200 d, « 🏦 Ouvrir le comptoir » (30 d de licence à l'intendance). Le
joueur affiche un **taux par semaine** (2 à 10 %) et une **réserve** qu'il garde toujours en bourse (0 à 400 d). Les
patrons de la localité et des localités voisines (une route) qui doivent renflouer leur atelier empruntent chez lui
quand son taux vaut au plus celui du meilleur autre prêteur, ou quand personne d'autre ne veut d'eux. Le comptoir
refuse les mauvais payeurs connus et ceux qui lui doivent déjà. Qui ne paie pas perd son argent, ses biens, puis son
atelier, au profit du joueur : un mauvais payeur rembourse souvent en marchandises.

Fiche : `design/gdd/banque.md`. Vérifié : 629 tests (10 nouveaux ; toutes les mutations utiles attrapées) ;
`simulate.ts 1792 42` identique ; 20 graines × 224 jours à 3, 5 et 10 % avec 3 000 d de capital : 20 à 30 prêts,
un sur cinq en défaut, gain prudent +260 à +320 d surtout en nature ; faim, grogne et ateliers en difficulté
inchangés. Les lettres de change sont remises à plus tard. Preuves : `production/qa/evidence/story-033-*.png`.

## Le prêt de guerre (story 034, 20 décembre)

Pendant une guerre, le dialogue d'un seigneur des deux camps propose « Financer la guerre » : **prêter 100, 200 ou
400 d** au trésor de sa maison (soldes, recrues). La maison rend un quart de plus à la paix ou au plus tard 8 semaines
après, chaque lundi sur ce que son trésor peut donner ; quatre semaines de retard après l'échéance, elle renie le
reste. Si elle gagne, son seigneur fait du prêteur un **écuyer** (prêt de 200 d) ou un **conseiller** (400 d, déjà
écuyer de la maison), et les droits du titre (200 ou 400 d) sont pris sur la dette. La créance s'affiche dans
l'onglet Biens, « On te doit ».

Fiche : `design/gdd/pret-de-guerre.md`. Vérifié : 642 tests (13 nouveaux ; toutes les mutations attrapées) ;
`simulate.ts 1792 42` identique ; 20 graines × 448 jours : écuyer dans 20 graines sur 20 en finançant le plus fort,
14 en finançant le défenseur, pour 125 à 135 d net ; conseiller dans 14 graines pour 306 d net ; faim, grogne et
soldats inchangés. Preuves : `production/qa/evidence/story-034-*.png`.

## La compagnie franche (story 035, 20 décembre)

Pendant une guerre, un joueur qui mène au moins deux hommes d'armes peut **louer sa compagnie** au seigneur de l'un des
deux camps, pour toute la guerre (« Louer ta compagnie pour la guerre », dans son dialogue). La compagnie se bat à
chaque bataille sans promesse ; après chacune, la maison paie 40 d pour le capitaine et 30 d par homme debout, la
moitié en plus si elle gagne, et la maison vaincue rachète un prisonnier par homme (30 d, quatre au plus). Une maison
dont le trésor est vide refuse ; une maison qui ne paie plus perd sa compagnie. L'onglet Pouvoir suit le contrat.

Fiche : `design/gdd/compagnie-franche.md`. Vérifié : 7 tests (toutes les mutations attrapées) ; `simulate.ts 1792 42`
identique ; 20 graines × 448 jours : +42 d au camp le plus fort avec 2 hommes engagés pour la guerre (promettre son
épée chaque semaine en perd 128), 270 à 400 d de solde et de rançons pour qui a déjà ses hommes ; faim, grogne et
soldats inchangés. Preuves : `production/qa/evidence/story-035-*.png`.

## L'ombre (story 036, 20 décembre)

Dans le dialogue d'un habitant, **filer** (3 h) révèle ses crimes cachés : sa bande, ses larcins sans témoin, ses
rackets et embuscades. Ils vont au **dossier** (onglet Pouvoir). On peut alors **faire chanter** l'auteur (il paie
pour le silence, ou refuse s'il est colérique ou rancunier) ou **vendre ses secrets** au seigneur (la moitié de leur
valeur, et les coupables sont recherchés). La dénonciation reste gratuite. Le recel et la contrebande ne sont pas
faits : le monde ne marque pas les objets volés et ne taxe pas les marchandises.

Fiche : `design/gdd/ombre.md`. Vérifié : 659 tests (10 nouveaux ; toutes les mutations attrapées) ;
`simulate.ts 1792 42` identique ; 20 graines × 224 jours, une filature par jour : +183 d par le chantage, +77 d par la
vente, aucune graine en perte ; faim, grogne et morts inchangées. Preuves : `production/qa/evidence/story-036-*.png`.

## Élever ses enfants (story 037, 20 décembre)

Dans l'onglet **Famille**, la section « Élever tes enfants » donne, pour chaque enfant de 6 à 13 ans, une **voie** :
au foyer (rien à payer), **apprentissage** chez un maître de la localité (3 d par semaine, le métier de l'atelier),
**page** chez un seigneur qui t'estime (6 d, combat et commandement ; écuyer à 14 ans avec 25 en combat), **Église**
(1 d, lettres et médecine ; clerc à 14 ans avec 20 en gestion) ou **école** (2 d, gestion et commerce ; +1
d'intelligence). **Passer une heure** avec un enfant, une fois par jour : 24 moments avant ses 14 ans corrigent un
défaut, moins de 6 peuvent lui en donner un. Dès 8 ans, on **fiance** un enfant à un parti contre une dot ; les noces
ont lieu quand les deux ont 16 ans. L'écran de succession montre ce que l'enfance de chaque héritier a donné.

Fiche : `design/gdd/education.md`. Vérifié : 685 tests (26 nouveaux ; 44 mutations sur 44 attrapées) ;
`simulate.ts 1792 42` identique ; 20 graines × 448 jours : argent exact, faim et grogne inchangées ; placés à 7 ans,
8 pages sur 8 faits écuyers et 8 oblats sur 8 clercs. Preuves : `production/qa/evidence/story-037-*.png`.

## La couronne (story 038, 20 décembre)

Un **roi** règne sur les quatre maisons, élu par les seigneurs des maisons qui tiennent une terre (nul ne vote pour la
sienne). Le premier est le seigneur le plus puissant. On élit son successeur deux ans plus tard, puis tous les 16 ans,
ou quatre semaines après sa mort. Dans l'onglet **Pouvoir**, « La couronne » montre le roi, la date du scrutin et le
vote de chaque électeur s'il avait lieu aujourd'hui. On y **soutient** une maison, ou l'on brigue la couronne pour la
sienne. Dans le dialogue d'un seigneur électeur, on **plaide** une heure pour sa maison (une fois par semaine) ou l'on
**achète** sa voix (50, 100 ou 200 d ; un honnête homme refuse et s'en offense). Si la maison soutenue l'emporte, le roi
fait de toi le **bailli** de ta localité : 10 d par semaine, la grogne apaisée. Roi, tu rends un **décret** par saison
(paix du roi, taille, grâce, franchise) et tu nommes les baillis.

Fiche : `design/gdd/couronne.md`. Vérifié : 718 tests (33 nouveaux ; 54 mutations sur 55 attrapées, la dernière
équivalente) ; `simulate.ts 1792 42` identique, 25,7 ms par jour simulé ; 8 graines : une élection disputée coûte
environ 400 d de voix ; la paix du roi supprime les guerres (2,1 → 0), la franchise baisse la grogne (37,7 → 31,5), et
un roi qui lève la taille chaque saison n'est jamais réélu. Preuves : `production/qa/evidence/story-038-*.png`.

## Les complots de la cour (story 039, 22 décembre)

Une maison qui hait le roi peut **comploter** : elle rallie des alliés en secret et tente de le déposer six semaines
plus tard. Tout se joue sur des cartes, une toutes les deux semaines, avec les chances écrites. **Roi**, tu entends des
murmures : fais parler les gens, donne un festin ou double ta garde ; le nom trouvé, achète le chef ou accuse-le, puis
juge-le (grâce, amende, terre). **Estimé d'un conjuré**, tu reçois une lettre sans sceau : jure, dénonce ou tais-toi.
**Seigneur** d'une maison qui tient une terre, tu peux « Ourdir un complot » (onglet Pouvoir) et prendre la couronne.
Perdre ne termine pas la partie : un roi renversé garde sa maison, un conjuré vaincu est recherché.

Fiche : `design/gdd/complots.md`. Vérifié : 759 tests (37 nouveaux ; 50 mutations, toutes attrapées après le
renforcement de 4 tests) ; `simulate.ts 1792 42` identique ; sans joueur, un complot tous les 2,6 ans, 2 réussis sur 14.
Preuves : `production/qa/evidence/story-039-*.png`.

## Rangement et fluidité (story 040, 22 décembre)

Les longs onglets sont rangés en **sections repliables** : fermée, une section dit l'essentiel (« 3 · 1006 d en caisse »,
« grogne 54 » en rouge) ; ce qui presse s'ouvre tout seul, et ton choix est retenu sur l'appareil. Les explications sont
derrière « Comment ça marche ? ». « **Vivre une semaine** » et « **une saison** » montrent les jours qui passent, avec
« S'arrêter là » (ou Échap) pour reprendre la main. Au téléphone, l'en-tête est plus court, les onglets restent en haut
et la croix des fenêtres reste visible quand on défile.

Mesuré sur une partie de 8 ans (dame, 2 terres, 3 ateliers, 7 enfants), téléphone 390 × 844, processeur ralenti 4 fois :

| | Avant | Après |
|---|---|---|
| Pouvoir | 6,1 écrans | 1,0 |
| Biens | 3,7 écrans | 0,7 |
| Famille | 3,7 écrans | 1,5 |
| Relations | 1,8 écran | 0,2 |
| Monde | 2,3 écrans | 1,2 |
| Auberge (le lieu le plus long) | 2,8 écrans | 2,1 |
| « Vivre une semaine » : plus long gel | 1 300 ms | 146 ms |

Une reine garde un onglet Pouvoir de 1,9 écran, et un atelier à soi 2,3 écrans. Moteur : `src/ui/slices.ts` découpe les jours
en tranches de 40 ms (`liveDaysSteps`) ; `src/ui/Section.tsx` ne construit pas une section fermée. Vérifié : 784 tests
(25 nouveaux, 16 mutations sur 16 attrapées) ; `simulate.ts 1792 42` et cinq empreintes de parties identiques.
Preuves : `production/qa/evidence/story-040-*.png`.

## Playtests

Le jeu est aussi joué comme le ferait un humain (écran, souris, clavier), avec le skill « playtest-humain » :
on joue, on note, on corrige peu à la fois, puis on rejoue pour vérifier. Un testeur de nuit fait de même chaque
nuit et propose ses corrections dans une pull request `playtest/…`.

- **5 décembre 2026, profil Débutant, création du personnage et premières heures** : 6 corrections, toutes
  vérifiées en rejouant une partie neuve.
  - **C1** : l'atout « Fils d'artisan » ouvre enfin la place de compagnon qu'il promet. Avant, il rendait le
    joueur trop qualifié pour l'apprentissage mais encore trop inconnu pour être compagnon : la porte du fournil
    restait fermée.
  - **C2** : accords au féminin (« pour elle », Boulangère, Forgeronne…).
  - **C3** : démissionner se confirme. Le bouton prenait la place de « Entrer en apprentissage » et gardait le
    focus du clavier : une touche Entrée suffisait à quitter sa place.
  - **C4** : « jusqu'à 10 h » devient « 10 h possibles aujourd'hui ».
  - **C5** : les notifications ne cachent plus le panneau d'actions.
  - **C7** : plus d'erreur 404 au chargement.
  - Corrigés ensuite (5 décembre, cycle de la phase 15), vérifiés dans le navigateur sur un écran de téléphone :
    - **C6** : les exercices d'entraînement sont regroupés dans une section repliable, « S'entraîner ici
      (3 exercices, 1 h chacun) », au lieu d'encombrer les actions courantes ;
    - **C8** : quand le récit n'est pas à l'écran (onglet Affaires, page défilée), le résultat d'une action
      s'affiche aussi en notification, « C'est fait » ou « Impossible » ;
    - **C9** : la nuit complète commence à 17 h au lieu de 18 h, et la durée du sommeil est écrite sous les boutons
      (« Une nuit complète : jusqu'à 6 h », ou « Une sieste de 4 heures : la nuit complète commence à 17 h »).

- **21 décembre 2026, profil Casseur, joué avec une joueuse (Aélis Garnier), la couronne de la story 038** :
  ordinateur 1280 × 1400 et téléphone 390 × 844, une élection gagnée par une dame et une partie où la joueuse est
  reine. Deux des quatre seigneurs sont des dames, et les textes de la couronne parlaient tous au masculin.
  - **C1** (gravité 3) : « Héloïse de Clairval, seigneur de la Maison de Clairval, est élu roi » devient « …, dame de la
    Maison de Clairval, est élue reine ». Corrigé et vu en jeu.
  - **C2** (gravité 3) : « fait Aélis Garnier bailli » devient « baillive » ; de même pour les nominations de la
    reine et le bouton « Nommer · baillive de Valcendre ». Corrigé et vu en jeu. Le refus « est déjà baillive » est
    corrigé aussi, mais seulement testé.
  - **C3** (gravité 3) : les décrets d'une reine disaient « Le roi Aélis Garnier proclame la paix du roi » ; ils disent
    « La reine Aélis Garnier proclame la paix de la reine », et le bouton devient « Paix de la reine ». Corrigé et vu
    en jeu, sur téléphone et sur ordinateur.
  - **C4** (gravité 3) : l'onglet Pouvoir affichait « Ton rang : seigneur de Maison de Morin » (masculin, sans
    article) ; il affiche « dame de la Maison de Morin » (et « héritière », « vassale », « conseillère »). Corrigé et
    vu en jeu.
  - Gestes de casseur sans défaut : le double-clic sur un décret n'en rend qu'un (le second est refusé, les boutons
    se grisent) ; recharger la page juste après un décret le garde, sans erreur dans la console.
  - **C5** (gravité 4) : la reine peut se nommer elle-même baillive. Elle n'est pas payée (la règle de la story 038 le
    dit, le code aussi) : rien à trancher. Une première version de cette note disait l'inverse, à tort.
  - Tests : 4 nouveaux (37 pour la couronne) : deux vus en échec avant la correction, un vérifié ensuite par mutation, et
    un témoin au masculin qui n'avait pas à échouer ; simulation de 16 ans identique.

- **22 décembre 2026, profil Méthodique, les complots de la cour (story 039)** : téléphone 390 × 844 (une boulangère
  approchée, une reine menacée) et ordinateur 1280 × 1400 (une dame qui ourdit son complot et prend la couronne).
  - **C1** (gravité 3) : la lettre voulait « déposer Guérin Delaval » sans dire qu'il est le roi. Corrigé et vu.
  - **C2** (gravité 4) : « le coup est pour dans 5 semaines » devient « aura lieu dans 5 semaines ». Corrigé et vu.
  - **C3** (gravité 3) : le complot était enterré sous 3 000 pixels ; il passe en tête de l'onglet Pouvoir. Corrigé et vu.
  - **C4** (gravité 3) : la carte répétait la réponse donnée deux semaines plus tôt. Corrigé et vu.
  - **C5, C6** (gravité 4) : le nom du chef était dit deux fois, et « de le juger » visait une dame. Corrigés et vus.
  - **C7** (gravité 2, plus ancien que la story) : la touche V faisait passer le temps derrière une carte de décision
    ouverte. Les raccourcis du jeu sont inactifs tant qu'une carte est à l'écran. Corrigé et vu.
  - **C8** (gravité 3) : rien ne disait qu'un jugement remis à plus tard expire ; le Journal le dit. Corrigé, testé, non
    revu en jeu.
  - Points forts : le jugement de la reine, et la nuit du coup (72 % de chances, gagnée). Entre deux cartes de cour, la
    vie du village continue (fête, dette, apprenti, prêt).

- **22 décembre 2026, profil Pressé, rangement et fluidité (story 040)** : téléphone 390 × 844 (une boulangère, une
  dame qui complote, une reine qui juge) ; à l'ordinateur, captures et mesures seulement, pas de partie jouée.
  - **C1** (gravité 2) : la croix d'un dialogue disparaissait en défilant ; le clic à sa place ne faisait rien. Elle
    reste visible dans toutes les fenêtres. Corrigé et vu.
  - **C2** (gravité 3) : « mettre dans le secret » était tout en bas du dialogue ; complot, soins et asile passent juste
    après les paroles. Corrigé et vu pour le complot ; soins et asile non revus en jeu.
  - **C3** (gravité 3) : un premier rangement coupait le bilan de la semaine dans le Récit. Hauteur d'origine rendue.
  - **C4** (gravité 4) : après une filature, la carte proposait de « brûler la lettre » sans lettre : « Garder ça pour
    toi ». « Le mettre dans le secret » s'accorde à une dame. Corrigés, testés ; l'accord seul est revu en jeu.
  - Vus en jeu, ce qui manquait à la story 039 : rallier une dame en face à face, la filature qui livre un complot, la
    confiscation d'une terre (parties préparées pour ces scènes, puis jouées à l'écran).
  - Points forts : Pouvoir se lit d'un regard ; la semaine passe sans gel, même en double-cliquant.

## État réel du développement

### Implémenté et testé
- Six localités (64 lieux, dont 11 à Valcendre), 44 établissements (fermes, bois, mines, fournils, auberges, forges,
  halles, intendances…), 87 habitants au départ, quatre maisons nobles, une guilde et une bande.
- Calendrier complet, cycle jour/nuit affiché sur la carte, saisons influant sur les récoltes et le froid.
- Besoins (faim, énergie, vie sociale), santé, maladie, mort de faim/froid/vieillesse.
- Économie : production, intrants, pénuries tracées, prix dynamiques, salaires, dette salariale,
  démissions, licenciements, ajustement hebdomadaire des salaires, impôts, aumônes de l’intendance.
- Joueur : déplacement, travail journalier (salaire selon compétence et relation, seuils de
  compétence), achat/vente, manger, boire, dormir (auberge payante / grange / dehors), attendre,
  s’entraîner, ramasser du bois, dialogues (bavarder, nouvelles, compliment, cadeau, aide, insulte), vol.
- Relations affinité/confiance asymétriques, influence sur les prix, refus de commercer motivés
  par des faits connus (« Aldric Ferrand refuse… Depuis que tu l’as insulté… »), apaisement avec le temps.
- Succession économique : à la mort d’un propriétaire, l’employé le plus compétent reprend l’affaire.
- Affaires en cartes de décision : La dette (stories 013 à 015), 14 petites affaires nées des faits du jour
  (story 016), leurs échos des semaines plus tard, en présent ou en rancune (story 017), et trois cartes nées des
  aléas du monde : le froid, l'incendie, les champs (story 018), et le racket avec ses représailles (story 019).
  Cela fait 1,34 à 1,50 décision par semaine au pilote automatique. La fête de saison raconte la saison écoulée,
  avec d'autres mots chaque saison et chaque année (story 020).
- Sauvegarde : six emplacements, une sauvegarde rapide et une automatique quotidienne, export/import JSON, versionnement, somme de
  contrôle, contrôle d’intégrité au chargement.
- Déterminisme complet (même graine + mêmes actions = même monde, testé).

### Partiel
- Les ambitions se limitent à cinq types ; les PNJ ne cherchent pas activement à se marier ou à avoir
  des enfants (cela découle de leurs relations), ni à transmettre un métier à leurs enfants.
- Le monde de départ compte plus d'hommes que de femmes jeunes : peu de foyers peuvent avoir des enfants
  au début ; les jeunes ménages qui s'installent rééquilibrent peu à peu.
- Les PNJ peuvent fonder une affaire, mais les conditions (épargne, pénurie locale) sont rarement réunies :
  aucune fondation spontanée sur les simulations de référence.
- Niveaux de détail : la centaine d'habitants des six localités sont tous simulés finement à l'heure, pour
  environ 20 ms par jour simulé dans le jeu compilé (mesure de la huitième étape de la phase 15). Les simulations
  de 16 ans lancées hors du navigateur (`tsx`) donnent 26 à 38 ms par jour (cycles des 9 au 11 décembre), puis
  35 à 38 ms après les escortes des habitants et les départs annoncés (stories 010 à 012, 13 décembre), sous le
  budget de 40 ms par jour simulé (`performance.sim_day_budget_ms` dans `project.yaml`). Le 13 décembre, le
  planificateur des marchands calcule sa courbe de vente d'un seul passage (`netSaleCurve`) au lieu de rejouer la
  vente pour chaque quantité : sur les graines 42, 7 et 11, mesurées l'une après l'autre sur la même machine, on
  passe de 25,0–26,5 à 20,8–21,3 ms par jour (−17 à −21 %), avec des résultats identiques à l'unité près (convois,
  caravanes, escortes, intégrité 0). Les mesures absolues varient d'une session à l'autre ; seule la comparaison
  sur la même machine compte.

### Prévu (phases suivantes)
Suite de la phase 15 (à définir au prochain cycle) ; intégration optionnelle d'un modèle de langage pour les dialogues (le
moteur restera l'autorité sur les faits).

### Limites connues
- L’argent tend encore à se concentrer chez les épargnants ; dividendes, domesticité et dons aux hospices le
  font recirculer, sans investissement à proprement parler. Les salaires glissent vers le plancher.
- Les vivres de disette (racines, baies) sont comptés comme du grain. Les convois de grain peuvent être pillés
  (story 001) ; le joueur peut les escorter (story 002), et des habitants s'engagent aussi (stories 010–011),
  mais rarement : 7 à 13 fois en seize ans sur les graines mesurées.
- Le son est volontairement simple (synthèse) ; la vérification mesure qu'un signal est produit, pas sa
  qualité à l'oreille.
- Les reconquêtes des maisons exilées échouent le plus souvent (peu de partisans, pas de tribut). On compte 4 à 12
  guerres en 16 ans. Leur nombre reste sensible au hasard ; aucune maison ne tient plus de la moitié du royaume.
- Les tournois couronnent souvent les deux mêmes rivaux, les gardes les mieux équipés de la région : le
  champion le plus titré gagne un tiers des tournois. Les postures des PNJ n'y ont rien changé. Décision du
  5 décembre : on le garde, c'est une gloire locale.
- En début de partie, la charrette ne conseille rien pendant quelques jours, le temps que les prix s'écartent
  d'une ville à l'autre. Décision du 5 décembre : c'est voulu.
- Le joueur ne tient audience que dans ses propres terres. Un conseiller pèse toujours sur l'impôt d'un
  seigneur PNJ par ses requêtes.
- Carrière : seul le joueur a des grades (les PNJ gardent un salaire unique par atelier). Un joueur qui
  thésaurise sans rien dépenser finit par assécher les caisses des ateliers, qui ne peuvent plus le payer :
  c'est la conséquence de l'économie fermée, visible surtout au pilote automatique.
- Un chômage résiduel de 8 à 14 % subsiste : des jeunes entre deux places, des ateliers publics limités par
  ce que la maison seigneuriale peut financer.
- L'hospice et l'aumône entre localités garantissent la survie sans enquête de mérite : un tricheur ou un
  voleur affamé est nourri comme les autres.
- Beaucoup de démissions viennent de salaires impayés : les petites entreprises vivent au jour le jour.
- Le trésor du village est souvent trop maigre pour offrir la bière des fêtes.
- Le commerce régional reste modeste : l'écart entre prix d'achat et prix de vente des établissements
  est large, les caravanes ne partent que lorsqu'une pénurie creuse les prix.
- Les marchands font encore souvent défaut. Ils remboursent alors en marchandises, et la saisie d'une
  halle est devenue rare (0 à 1 en 4 ans).
- Une mort de faim reste théoriquement possible si toute la région manque de vivres en même temps, ou pour
  un voyageur bloqué sur la route ; cela n'est arrivé dans aucune des 14 simulations de 16 ans.
