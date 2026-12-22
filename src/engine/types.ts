// ─────────────────────────────────────────────────────────────
// KINGDOM ZERO — Modèles de données du moteur
// Tout l'état du jeu est du JSON pur (aucune classe, aucune Map)
// afin d'être sérialisable, comparable et reproductible.
// ─────────────────────────────────────────────────────────────

export type ItemId = 'grain' | 'bread' | 'ale' | 'wood' | 'iron' | 'tools';
export type Inventory = Partial<Record<ItemId, number>>;

export type AttrId = 'force' | 'endurance' | 'agilite' | 'intelligence' | 'charisme' | 'perception' | 'volonte';
export type SkillId =
  | 'agriculture' | 'artisanat' | 'commerce' | 'combat'
  | 'diplomatie' | 'discretion' | 'gestion' | 'commandement' | 'medecine';

export type TraitId =
  | 'travailleur' | 'paresseux' | 'avare' | 'genereux' | 'colerique'
  | 'sociable' | 'timide' | 'honnete' | 'malhonnete' | 'ambitieux'
  | 'rancunier' | 'loyal' | 'bavard' | 'prudent';

export type ProfessionId =
  | 'fermier' | 'bucheron' | 'mineur' | 'boulanger' | 'aubergiste'
  | 'forgeron' | 'marchand' | 'garde' | 'intendant' | 'journalier' | 'sans_emploi' | 'soldat' | 'seigneur';

export type LocationKind = 'square' | 'farm' | 'market' | 'tavern' | 'forge' | 'bakery' | 'woodlot' | 'mine' | 'houses' | 'manor' | 'road';

export interface Location {
  id: string;
  settlementId: string; // localité (ou 'road' pour une route)
  name: string;
  kind: LocationKind;
  x: number; // coordonnées carte (0..1000)
  y: number; // (0..640)
  description: string;
}

export interface Relation {
  affinity: number; // -100..100 : amitié / hostilité
  trust: number;    // -100..100 : confiance
  lastInteraction: number; // minute de jeu
  romance?: number;        // attirance 0..100 (phase 5)
}

export interface Needs {
  hunger: number; // 0 rassasié → 100 affamé
  energy: number; // 0 épuisé → 100 reposé
  social: number; // 0 isolé → 100 comblé
}

export type ActivityKind =
  | 'sleep' | 'work' | 'eat' | 'shop' | 'socialize' | 'manage'
  | 'idle' | 'seekJob' | 'patrol' | 'travel' | 'talk' | 'train' | 'forage' | 'dead' | 'jailed' | 'ambush';

export interface Activity {
  kind: ActivityKind;
  locationId: string;
  targetId?: string; // entreprise ou personnage visé
  since: number;     // minute de début
  note?: string;     // raison lisible (dérivée de la décision)
  wage?: number;     // salaire horaire négocié (journalier)
  until?: number;    // fin d'une activité longue (voyage)
  quality?: number;  // qualité du repos (0..1) pour le sommeil
  item?: ItemId;     // cueillette : bois mort (défaut) ou vivres de disette (phase 6)
}

export type GoalKind = 'trouver_emploi' | 'epargner' | 'prosperer' | 'survivre' | 'servir';
export interface Goal { kind: GoalKind; target?: number }

/** Ambition de long terme d'un PNJ (phase 2). Pilote des décisions réelles, pas un texte décoratif. */
export type AmbitionKind = 'ouvrir_commerce' | 'faire_fortune' | 'meilleur_salaire' | 'vengeance' | 'vie_paisible';
export interface Ambition {
  kind: AmbitionKind;
  target?: number;     // somme visée
  targetId?: string;   // personne visée (vengeance)
  since: number;       // minute de début
  count?: number;      // actes accomplis (calomnies…)
  lastDay?: number;    // jour du dernier acte
}

export interface Character {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  sex: 'M' | 'F';
  isPlayer: boolean;
  alive: boolean;
  deathTime?: number;
  profession: ProfessionId;
  homeId: string;           // location
  employerId?: string;      // business
  locationId: string;
  money: number;            // pièces de cuivre (entier)
  inventory: Inventory;
  health: number;           // 0..100
  sick: number;             // heures de maladie restantes
  needs: Needs;
  attributes: Record<AttrId, number>; // 1..10
  skills: Record<SkillId, number>;    // 0..100
  skillXp: Partial<Record<SkillId, number>>;
  /** Remèdes préparés avec les simples cueillis (story 029, le guérisseur) ; `herbProgress` : la part d'un remède en cours. */
  remedies?: number;
  /** Story 029 : la maison dont le joueur est le médecin (gages chaque lundi). */
  physicianOf?: string;
  /** Story 030 : le service de l'Église (rang, paroisse, service accumulé, dernier jour d'école, de sermon, de cure). */
  church?: { rank: 1 | 2 | 3 | 4; parishId: string; service: number; since: number; schoolDay?: number; writingDay?: number; sermonDay?: number; cureDay?: number };
  /** Story 030 : asile de l'église (minute de fin, localité où il protège). */
  sanctuaryUntil?: number;
  sanctuaryAt?: string;
  /** Story 031 : jour d'entrée dans sa guilde de métier ; heures de chef-d'œuvre faites ; jour du dernier jury. */
  guildSince?: number;
  masterpiece?: number;
  masterpieceTry?: number;
  herbProgress?: number;
  /** Plus haut grade obtenu par métier (phase 8) : un maître le reste chez un nouveau patron. */
  gradeHeld?: Partial<Record<SkillId, 'apprenti' | 'compagnon' | 'maitre' | 'contremaitre'>>;
  traits: TraitId[];
  perks?: PerkId[];
  gear?: Partial<Record<GearSlot, { id: GearId; wear: number }>>; // armes et armures (phase 10)
  captainId?: string;      // homme d'armes au service de ce capitaine (phase 11)
  mercenary?: boolean;     // mercenaire de passage, engagé à l'auberge : il reprend la route une fois congédié
  departed?: boolean;      // a quitté la région (n'est pas mort)
  cart?: boolean;          // le joueur mène une charrette louée (phase 15) : sa charge augmente
  lifestyle?: Lifestyle;
  lifestyleChosen?: boolean; // le joueur a choisi lui-même son train de vie : le pilote automatique n'y touche plus   // train de vie du joueur (phase 10)        // atouts de départ du joueur (phase 9)
  goal: Goal;
  relations: Record<string, Relation>;
  knownEvents: string[];    // ids d'événements que ce personnage connaît (croyances)
  activity: Activity;
  unpaidWages: number;      // dette salariale due par l'employeur
  hoursWorkedToday: number;
  lastMealTime: number;
  forageProgress: number;  // fraction de fagot ramassé
  ambition: Ambition;
  jobSince?: number;      // jour d'embauche dans l'emploi actuel
  title?: 'ecuyer' | 'conseiller'; // titre accordé par un seigneur (phase 4)
  jailedUntil?: number;   // minute de libération
  // Famille (phase 5)
  birthDay: number;       // jour absolu de naissance (négatif pour les personnages nés avant la partie)
  spouseId?: string;
  parentIds: string[];
  childIds: string[];
  guardianId?: string;    // tuteur d'un orphelin mineur
  pregnantUntil?: number; // jour de l'accouchement
  pregnancyFather?: string;
  masterId?: string;      // domestique au service de ce maître (phase 5)
  /** Story 037 : la voie de l'enfant (élevé par le joueur), le temps passé avec lui, le bilan à sa majorité. */
  upbringing?: Upbringing;
  /** Story 037 : promis à ce personnage ; les noces ont lieu quand les deux ont 16 ans. */
  betrothedTo?: string;
}

/** Story 037 : la voie d'un enfant de 6 à 13 ans. */
export type UpbringingPath = 'foyer' | 'apprentissage' | 'page' | 'eglise' | 'ecole';

/** Story 037 : l'éducation d'un enfant du joueur. */
export interface Upbringing {
  path: UpbringingPath;
  /** L'atelier (apprentissage) ou la maison (page) qui l'accueille. */
  placeId?: string;
  /** Qui paie la pension (celui qui a placé l'enfant). */
  payerId?: string;
  /** Jour où la voie a commencé. */
  since: number;
  /** Moments passés avec l'enfant ; jour du dernier. */
  care: number;
  careDay?: number;
  /** Semaines payées dans une voie. */
  weeks: number;
  /** La majorité est passée ; `outcome` dit ce que l'enfance a donné. */
  done?: boolean;
  outcome?: string;
}

export type BusinessKind = 'farm' | 'woodlot' | 'mine' | 'bakery' | 'tavern' | 'forge' | 'market' | 'manor';

export interface Recipe {
  inputs: Inventory;
  outputs: Inventory;
  labor: number; // heures de travail nécessaires par lot
  seasonal?: boolean; // rendement modulé par la saison
  usesTools: boolean;
}

/** Livre de comptes d'une affaire du joueur, sur une semaine (phase 13). */
export interface Books { sales: number; purchases: number; wages: number; taxes: number; ownerIn: number; ownerOut: number; other: number; start: number; day: number }

export interface Business {
  /** Jour où le vieux maître a dit au joueur qu'il pense à lui céder l'atelier (story 028). */
  handOverOffered?: number;
  /** Prélèvement hebdomadaire du propriétaire joueur, versé chaque lundi si la caisse le permet (phase 13). */
  ownerDraw?: number;
  /** Tour de main du maître : fraction de pièce en plus accumulée fournée après fournée (phase 14). */
  craftBonus?: number;
  /** Comptes de la semaine en cours et des quatre précédentes (affaires du joueur). */
  books?: { cur: Books; past: Books[] };
  id: string;
  name: string;
  kind: BusinessKind;
  locationId: string;
  ownerId: string | null;   // null = détenu par l'intendance du village
  treasury: number;
  stock: Inventory;
  laborPool: number;        // heures de travail accumulées non converties
  toolWear: number;         // usure accumulée (1 outil consommé tous les TOOL_WEAR_PER_TOOL)
  maxWorkers: number;
  wage: number;             // salaire horaire de base
  employees: string[];
  openFrom: number;         // heure d'ouverture
  openTo: number;
  sells: ItemId[];
  buys: ItemId[];           // biens achetés comme intrants ou pour revente
  targets: Inventory;       // stock souhaité (pilote prix & approvisionnement)
  produced: Inventory;      // compteur cumulatif
  daysInDeficit: number;
  lastTreasury: number;
  lastStaffChangeDay: number;
  startup?: boolean;        // jeune affaire en période de lancement : réserve de prudence réduite
  seasonal?: string[];      // journaliers de moisson, libérés à l'hiver (phase 6)
  lastShortageDay: Partial<Record<ItemId, number>>;
  /** Fondée par un particulier (phase 3) */
  founded?: number;
}

export type EventType =
  | 'work' | 'trade' | 'hire' | 'fire' | 'quit' | 'unpaid' | 'argument' | 'friendship'
  | 'gift' | 'theft' | 'theft_caught' | 'fine' | 'death' | 'arrival' | 'sickness'
  | 'shortage' | 'dividend' | 'tax' | 'insult' | 'compliment' | 'rumor' | 'starving'
  | 'inheritance' | 'production' | 'refusal' | 'chat' | 'help' | 'cold' | 'spoilage'
  | 'loan' | 'loan_repaid' | 'default' | 'seizure' | 'sale' | 'contract' | 'contract_warning'
  | 'work_praise' | 'order_posted' | 'order_done' | 'order_failed' | 'slander' | 'festival' | 'rivalry' | 'secret' | 'blackmail'
  | 'caravan' | 'founding' | 'move' | 'rent' | 'eviction' | 'property'
  | 'ambush' | 'racket' | 'vandalism' | 'recruit' | 'arrest' | 'jail' | 'bounty' | 'tribute' | 'tax_change'
  | 'revolt' | 'war' | 'battle' | 'conquest' | 'peace' | 'plot' | 'assassination' | 'succession' | 'title' | 'combat' | 'diplomacy'
  | 'courtship' | 'wedding' | 'pregnancy' | 'birth' | 'coming_of_age' | 'estate' | 'adoption' | 'widowhood'
  | 'incident' | 'approach' | 'promotion' | 'sermon' | 'asylum' | 'tithe' | 'election';

/** Aléa du monde (phase 6) : météo, épidémie, incendie, foire… */
export type IncidentKind = 'secheresse' | 'recolte' | 'grand_froid' | 'epidemie' | 'incendie' | 'foire';
/** Requête née de la situation réelle d'un PNJ (phase 7). */
export type QuestKind = 'livraison' | 'reconciliation' | 'humiliation' | 'nouvelles' | 'secours';
export interface Quest {
  id: string; kind: QuestKind; giverId: string; targetId?: string; businessId?: string; settlementId?: string;
  item?: ItemId; count?: number; reward: number; text: string;
  offeredDay: number; deadlineDay: number; acceptedTime?: number;
  status: 'offerte' | 'acceptee' | 'reussie' | 'echouee' | 'expiree' | 'refusee' | 'annulee';
}
/**
 * Les affaires (story 013, fiche `design/gdd/quetes-en-cartes.md`). « La dette » se joue en plusieurs étapes ;
 * les petites affaires (story 016) tiennent sur une seule carte, nées d'un fait du jour autour du joueur.
 */
export type AffairKind = 'dette' | MomentKind;
/**
 * Les petites affaires (story 016) : une carte, deux ou trois choix, née d'un fait réel du jour. Les échos (story 017)
 * en sont deux de plus : une personne aidée revient avec un présent (merci), une personne blessée avec des ragots (rancune).
 * Les aléas du monde (story 018) en font trois : un foyer sans feu en hiver (froid), un atelier qui a brûlé (incendie),
 * un fermier qui cherche des bras pendant une sécheresse ou une belle récolte (champs).
 */
export type MomentKind = 'pret' | 'aumone' | 'creance' | 'querelle' | 'noces' | 'deuil' | 'requete' | 'des' | 'rixe' | 'cession'
  | 'salaire' | 'renvoi' | 'malade' | 'fete' | 'merci' | 'rancune' | 'froid' | 'incendie' | 'champs' | 'racket' | 'represailles'
  /** Story 023 : les habitants viennent te trouver, par amitié. */
  | 'invitation' | 'lecon'
  /** Story 024 : on vient te trouver à l'atelier, pour ton ouvrage ou ton savoir. */
  | 'commande' | 'apprenti';
/**
 * Story 019 : une plainte contre le chef d'une bande qui rançonnait un voisin. Entre quelques jours et quatre semaines
 * plus tard, le chef peut venir se venger (« Les représailles ») ; s'il est arrêté entre-temps, le joueur l'apprend.
 */
export interface MomentThreat {
  /** Le chef dénoncé. */
  npcId: string;
  /** Le joueur qui a porté plainte (l'héritier n'hérite pas de la menace). */
  playerId: string;
  day: number;
  settlementId: string;
  /** Le voisin rançonné que le joueur a défendu. */
  ownerId: string;
  /** La bande du chef, au jour de la plainte. */
  gangId?: string;
  /** Le chef a été arrêté depuis la plainte (le joueur en a été averti). */
  jailed?: boolean;
}
/** Story 017 : ce qu'un choix laisse chez quelqu'un. Des semaines plus tard, la trace peut revenir (un écho). */
export interface MomentTrace {
  /** Celui ou celle qui s'en souvient. */
  npcId: string;
  /** Le joueur qui a fait ce choix (l'héritier n'en reçoit pas l'écho). */
  playerId: string;
  /** L'affaire, et ce qui a été fait : l'option choisie, ou « raison », « tort », « paix », « tricheur », « rosse ». */
  kind: AffairKind;
  choice: string;
  /** +1 : un bienfait ; −1 : un tort. */
  sign: 1 | -1;
  day: number;
  settlementId: string;
  /** L'autre personne en jeu : l'adversaire d'une querelle, le défunt d'un deuil, le patron qui a payé. */
  otherId?: string;
  /** La somme en jeu (prêt, présent, gages perdus). */
  amount?: number;
}
/**
 * offre : le donneur attend ta réponse ; recouvrer : il faut aller trouver la cible ; attente : un délai court ;
 * fin : le dénouement attend d'être lu ; close : lu, gardé un temps pour le Journal.
 */
export type AffairStep = 'offre' | 'recouvrer' | 'attente' | 'fin' | 'close';
export interface Affair {
  id: string;
  kind: AffairKind;
  giverId: string;
  targetId: string;
  /** Le prêt en jeu (la dette, une créance du joueur). */
  loanId?: string;
  /** Petites affaires : la somme en jeu (prêt demandé, présent, mise, prix d'un atelier). */
  amount?: number;
  /** Petites affaires : l'établissement en jeu (atelier à renflouer, atelier à céder). */
  businessId?: string;
  /** Petites affaires : la requête (phase 7) que le donneur vient proposer. */
  questId?: string;
  /** Petites affaires : la carte ne se montre pas avant ce moment (le soir pour les dés). */
  showFrom?: number;
  /** Petites affaires : variante du texte, tirée à la naissance. */
  variant?: number;
  /** Échos (story 017) : le souvenir qui ramène cette personne. */
  echo?: MomentTrace;
  /** Localité du donneur : c'est là qu'il vient te trouver. */
  settlementId: string;
  /** Le pilote automatique a déjà prévenu de l'échéance proche (playtest du 18/12/2026, C4) : il ne s'arrête qu'une fois. */
  warned?: boolean;
  /** Le joueur à qui l'affaire est proposée (change à la succession). */
  playerId: string;
  step: AffairStep;
  /** mandat : tu recouvres pour le créancier, contre une part ; rachat : la créance est à toi. */
  mode?: 'mandat' | 'rachat';
  /** L'étape en cours expire à ce moment (temps de jeu). */
  deadline: number;
  createdTime: number;
  /** Jour d'échéance après un délai accordé : l'affaire se dénoue ce jour-là. */
  delayDueDay?: number;
  /** Mise de côté (« Plus tard ») : la carte ne s'affiche plus d'elle-même. */
  later?: boolean;
  /** Dénouement : ce qu'il est advenu, et si c'est une réussite pour le joueur. */
  outcome?: { text: string; ok: boolean; time: number };
  /** Ce que le joueur a choisi à chaque étape, pour le Journal. */
  choices: string[];
}
export interface ChronicleEntry { time: number; generation: number; text: string }
export interface GrainConvoy {
  id: string; from: string; to: string; marketId: string; cargo: Inventory; departTime: number; arriveTime: number; urgent: boolean;
  /** Déjà attaqué par des brigands pendant ce trajet (story 001, convois de grain). */
  ambushed?: boolean;
  /** Escorte du convoi : gardes qui font la route avec lui (le joueur, story 002). */
  escortIds?: string[];
  /** Commandé le samedi, chargé, pas encore parti : il part à `departTime` (story 012). */
  pending?: boolean;
}
export interface Incident { id: string; kind: IncidentKind; settlementId: string; fromDay: number; toDay: number; businessId?: string }

export interface WorldEvent {
  id: string;
  time: number;
  type: EventType;
  actorId?: string;
  targetId?: string;
  businessId?: string;
  locationId?: string;
  text: string;           // texte généré depuis l'état réel au moment de l'événement
  importance: 1 | 2 | 3;  // 1 = routine, 2 = notable, 3 = majeur
  causeIds?: string[];    // traçabilité causale
  witnesses: string[];
  data?: Record<string, number | string>;
}

/** Prêt d'argent entre personnes. Échéances hebdomadaires, intérêt simple fixé à la signature. */
export interface Loan {
  id: string;
  lenderId: string;       // personnage prêteur
  borrowerId: string;     // personnage débiteur
  principal: number;
  totalDue: number;       // capital + intérêts
  remaining: number;
  installment: number;    // montant dû à chaque échéance
  weeklyRate: number;
  createdDay: number;
  nextDueDay: number;
  finalDueDay: number;
  missed: number;
  status: 'active' | 'repaid' | 'defaulted';
  purpose: string;
}

/** Contrat de travail du joueur auprès d'un établissement. */
export type PerkId = 'esprit_vif' | 'robuste' | 'beau_parleur' | 'bras_solides' | 'main_verte' | 'fils_d_artisan' | 'pecule' | 'bonne_etoile' | 'maitrise_double';
export interface PlayerSetup { firstName: string; lastName: string; sex: 'M' | 'F'; age: number; perks: PerkId[] }
export type GearId = 'dague' | 'epee' | 'epee_longue' | 'gambison' | 'cotte' | 'harnois';
export type GearSlot = 'weapon' | 'armor';
export type Lifestyle = 'frugal' | 'modeste' | 'aise' | 'fastueux';
export type Grade = 'apprenti' | 'compagnon' | 'maitre' | 'contremaitre';
export interface JobContract {
  id: string;
  businessId: string;
  workerId: string;
  wage: number;
  hoursPerWeek: number;
  startDay: number;
  hoursThisWeek: number;
  goodWeeks: number;
  strikes: number;
  status: 'active' | 'ended';
  endReason?: string;
  grade?: Grade;          // phase 8 : apprenti, compagnon, maître, contremaître
  raises?: number;        // augmentations négociées (d/h)
  lastRaiseDay?: number;
  noticeDay?: number;     // préavis de renvoi faute de travail (joueur, playtest C80)
}

/** Commande d'approvisionnement affichée au tableau de la place. */
export interface SupplyOrder {
  id: string;
  businessId: string;
  item: ItemId;
  qty: number;
  delivered: number;
  unitPrice: number;
  postedDay: number;
  deadlineDay: number;
  takerId?: string;
  status: 'open' | 'taken' | 'done' | 'failed' | 'expired';
}

// ── Phase 4 : pouvoir et conflits ───────────────────────────

export type OrgKind = 'house' | 'guild' | 'gang';
export type OrgRole = 'seigneur' | 'heritier' | 'soldat' | 'vassal' | 'conseiller' | 'chef' | 'membre';

/** Organisation : maison noble, guilde ou bande. Membres, chef, trésor, réserve et relations réels. */
export interface Organization {
  id: string;
  name: string;
  kind: OrgKind;
  leaderId: string | null;
  members: string[];
  roles: Record<string, OrgRole>;
  treasury: number;
  stash: Inventory;
  seatId: string;                     // localité du siège
  founded: number;
  dissolved?: number;
  relations: Record<string, number>;  // autre organisation → -100..100
  heat: number;                       // bandes : notoriété auprès des autorités ; maisons : menace perçue
  dues: number;                       // cotisation hebdomadaire (guildes) / solde hebdomadaire (soldats)
  hideoutId?: string;                 // bandes : repaire
  patrolRoads: string[];              // maisons : routes patrouillées
  vacantFor?: string;                 // maison du joueur défunt : en attente de son successeur (phase 11)
  claimId?: string;                   // localité revendiquée (terres perdues) (phase 11)
  service: Record<string, number>;    // heures de service de la semaine (soldats)
}

export interface War {
  id: string;
  attackerId: string;
  defenderId: string;
  targetSettlementId: string;
  startDay: number;
  victories: { attacker: number; defender: number };
  battles: number;
  status: 'active' | 'ended';
  outcome?: string;
  endDay?: number;   // fin de la guerre (trêve d'un an ensuite, phase 11)
  /** Story 034 : le prêt du joueur à l'une des deux maisons, s'il en a fait un. */
  loan?: WarLoan;
}

/** Genre d'un secret (story 036) : le type du crime, ou le larcin découvert en filant. */
export type SecretKind = 'plot' | 'ambush' | 'racket' | 'recruit' | 'larcin' | 'theft_caught';
/** Un secret du dossier du joueur : le fait (id de l'événement), son auteur et son texte. */
export interface Secret { id: string; kind: SecretKind; actorId: string; text: string; day: number }
/** L'ombre du joueur (story 036) : son dossier, les secrets qui ont servi, les gens filés (jour). */
export interface Shadow { dossier: Secret[]; spent: string[]; tailed: Record<string, number> }

/** Contrat de compagnie franche (story 035) : la compagnie du joueur sert une maison pour toute une guerre. */
export interface Condotta {
  houseId: string;
  warId: string;
  signedDay: number;
  battles: number;
  earned: number;   // soldes reçues
  ransoms: number;  // rançons reçues
}

/** Prêt de guerre (story 034) : de l'argent prêté au trésor d'une maison en guerre, rendu avec un quart de plus. */
export interface WarLoan {
  lenderId: string;
  houseId: string;
  amount: number;
  due: number;          // capital + intérêts
  paid: number;
  /** Droits du titre gagné, pris sur la dette (la maison ne les verse pas). */
  fee?: number;
  grantedDay: number;
  dueDay: number;       // échéance : la maison paie dès cette date, même en guerre
  status: 'active' | 'repaid' | 'defaulted';
  /** Ce que la fin de la guerre a valu au prêteur (fixé une seule fois). */
  reward?: 'écuyer' | 'conseiller' | 'reconnaissance' | 'défaite';
}

/** Avis de recherche : un fait connu des autorités, une prime. */
export interface Wanted { characterId: string; houseId: string; reason: string; bounty: number; sinceDay: number }

/** Rencontre en cours pour le joueur (embuscade, arrestation) : combat au tour par tour. */
export type WorkId = 'palissade' | 'moulin' | 'chapelle' | 'paves';

/** Tournoi de saison (phase 12) : tableau à élimination, duels courtois. */
export interface Tourney {
  id: string;
  houseId: string;
  settlementId: string;
  day: number;
  fee: number;
  purse: number;                 // part du trésor de la maison promise au vainqueur
  fees: number;                  // droits d'inscription perçus
  status: 'announced' | 'running' | 'done';
  next: string[];                // qualifiés pour le tour suivant (ou inscrits au départ)
  queue: string[][];             // assauts restant à livrer dans le tour en cours
  round: number;
  log: string[];
  championId?: string;
  playerIn?: boolean;
}

/** Le convoi que le joueur escorte pendant une rencontre (story 002). */
export interface EscortRef {
  kind: 'grain' | 'caravan';
  id: string;
  /** Solde promise à l'arrivée, et la caisse (établissement) qui la verse. */
  pay: number;
  payerId: string;
  /** Localité de destination. */
  to: string;
  label: string;
}

export interface Encounter {
  kind: 'bandits' | 'arrest' | 'duel';
  /** Duel de tournoi : points de vie au début de l'assaut (premier qui en perd 25 a perdu). */
  tourneyId?: string;
  duelStart?: Record<string, number>;
  enemies: string[];
  hp: Record<string, number>;
  demand: number;
  orgId?: string;
  houseId?: string;
  destination?: string;
  remainingMinutes: number;
  roadId?: string;
  /** Escorte en cours (story 002) : le convoi défendu, et s'il a été sauvé. */
  convoy?: EscortRef;
  convoySaved?: boolean;
  log: string[];
  round: number;
}

export interface Festival { day: number; alePaid: number; name: string; settlementId: string; playerJoined?: boolean }

/** Localité de la région (phase 3) : son intendance, ses routes, sa prospérité. */
export interface Settlement {
  id: string;
  name: string;
  kind: 'village' | 'bourg';
  x: number; y: number;          // position sur la carte régionale (0..1000 × 0..640)
  squareId: string;              // place centrale
  manorId: string;               // intendance locale
  stewardId: string | null;      // intendant
  taxRate: number;
  infrastructure: number;        // état des chemins (0..100)
  yields: Partial<Record<BusinessKind, number>>; // spécialisation : multiplicateurs de rendement
  specialty: string;
  prosperity: number;            // 0..100, recalculée chaque semaine
  lordHouseId: string;           // maison noble qui tient la localité (phase 4)
  unrest: number;                // grogne 0..100
  unrestWeeks: number;           // semaines consécutives de forte grogne
  revoltUntilDay?: number;       // révolte : l'impôt n'est plus perçu
  popCap: number;                // au-delà, les migrants ne s'installent plus
  convoyDay?: number;            // dernier convoi de grain d'urgence (phase 6)
  works?: { id: WorkId; ready: number }[]; // aménagements commandés par le seigneur (phase 12)
  audienceDay?: number;          // dernière audience tenue par le seigneur (phase 12)
  sermon?: { day: number; power: number }; // dernier sermon du curé joueur (story 030) : grogne − power pendant 7 jours
  council?: Council;              // l'échevinage, né quand le joueur le brigue (story 032)
  history: SettlementSnapshot[];
}

/** L'échevinage d'une localité (story 032) : échevins et maire élus par les notables. */
export interface Council {
  members: string[];             // échevins élus, le maire en tête
  mayorId: string | null;
  nextElection: number;          // jour de la prochaine élection (un lundi)
  candidates: string[];          // candidats déclarés (le joueur ; les notables PNJ sont toujours candidats)
  banquetDay?: number;           // dernier banquet des notables offert par le joueur
  breadDay?: number;             // dernière distribution de pain ordonnée par le maire joueur
  corveeDay?: number;            // dernière corvée payée
}

export interface SettlementSnapshot { day: number; prosperity: number; population: number; employed: number; prices: Partial<Record<ItemId, number>> }

export interface Road { a: string; b: string; hours: number; locationId: string }

/** Caravane marchande : la cargaison existe physiquement pendant le trajet. */
export interface Caravan {
  id: string;
  merchantId: string;
  from: string; to: string;      // localités
  cargo: Inventory;
  cost: number;                  // prix d'achat payé
  departTime: number;
  arriveTime: number;
  status: 'loading' | 'en_route' | 'arrived'; // loading : chargée le matin, part à midi (story 012)
  returning: boolean;
  ambushed?: boolean;            // déjà attaquée pendant ce trajet (phase 4)
  ownerId?: string;              // caravane affrétée par le joueur (phase 15) : merchantId est alors le charretier
  escortIds?: string[];          // hommes d'armes du joueur qui accompagnent le convoi
  routeId?: string;              // lancée par une tournée (phase 15)
}

/** Tournée hebdomadaire d'une charrette du joueur, menée sans lui (phase 15). */
export interface TradeRoute {
  id: string;
  from: string; to: string;
  order: Partial<Record<ItemId, number>>; // achats voulus (réduits au disponible et au débouché)
  own?: Partial<Record<ItemId, number>>;  // biens pris dans le coffre du joueur au départ
  weekday: number;                        // jour de départ (0 = lundi), à 7 h
  lastDay?: number;                       // dernier jour où la tournée a été lancée ou tentée
  runs: number; profit: number;           // voyages lancés, et bilan cumulé (ventes moins sommes engagées)
}

/** Logement : à louer ou à vendre, avec un coffre. */
export interface Property {
  id: string;
  settlementId: string;
  locationId: string;
  name: string;
  price: number;
  weeklyRent: number;
  ownerId: string | null;        // null = intendance locale
  tenantId?: string;
  rentDueDay?: number;
  storage: Inventory;
  storageCap: number;
}

/** Relevé de prix d'une localité tel que le joueur l'a vu. */
export interface PriceRecord { day: number; prices: Partial<Record<ItemId, number>> }

export interface Ledger {
  produced: Inventory;
  consumed: Inventory;
  externalMoneyIn: number; // argent entré de l'extérieur (migrants)
  externalMoneyOut: number;
  externalItemsIn: Inventory;
  removedItems: Inventory; // objets sortis du monde (morts sans héritier, etc.)
}

export interface DailySnapshot {
  day: number;
  prices: Partial<Record<ItemId, number>>;
  totalMoney: number;
  population: number;
  employed: number;
  avgHunger: number;
  villageTreasury: number;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;               // état courant du PRNG
  time: number;              // minutes écoulées depuis le début
  processedHours: number;    // nombre d'heures déjà simulées (anti double calcul)
  locations: Record<string, Location>;
  locationOrder: string[];
  characters: Record<string, Character>;
  characterOrder: string[];
  businesses: Record<string, Business>;
  businessOrder: string[];
  events: WorldEvent[];
  eventSeq: number;
  idSeq: number;
  playerId: string;
  settlements: Record<string, Settlement>;
  settlementOrder: string[];
  roads: Road[];
  caravans: Caravan[];
  properties: Property[];
  priceBook: Record<string, PriceRecord>;
  /** Mémoire des marchands : prix unitaire réellement obtenu, par marchand, destination et bien. */
  tradeMemory: Record<string, number>;
  tradeRoutes?: TradeRoute[];   // tournées de charrettes confiées à l'intendant (phase 15)
  ledger: Ledger;
  history: DailySnapshot[];
  stats: { ticks: number; trades: number; npcActions: number };
  loans: Loan[];
  contracts: JobContract[];
  orders: SupplyOrder[];
  festivals: Festival[];
  orgs: Record<string, Organization>;
  orgOrder: string[];
  wars: War[];
  wanted: Wanted[];
  encounter?: Encounter;
  /** Lignée du joueur (phase 5) : chaque personnage incarné à tour de rôle. */
  dynasty: { name: string; generation: number; heads: { id: string; from: number; to?: number }[]; designatedHeir?: string; lastTryDay?: number };
  /** Le personnage joueur vient de mourir : choix du successeur en attente. */
  pendingSuccession?: { deceasedId: string; candidates: string[]; cause: string };
  /** L'histoire personnelle du joueur (fonctionnalité 10, stories 007 à 009). */
  story?: PlayerStory;
  /** Pilote automatique : l'IA conduit le joueur jusqu'à cette minute. */
  autopilotUntil?: number;
  /** Dernier jour où les anniversaires ont été fêtés (évite un double vieillissement). */
  birthdaysDoneDay?: number;
  gameOver?: string;
  /** Convois de grain en route (phase 6) : la cargaison existe physiquement pendant le trajet. */
  convoys?: GrainConvoy[];
  /** Promesse du joueur de combattre pour une maison à la prochaine bataille (phase 11). */
  muster?: { houseId: string; day: number };
  /** Story 035 : le contrat de la compagnie du joueur avec une maison en guerre. */
  condotta?: Condotta;
  /** L'ombre du joueur (story 036). */
  shadow?: Shadow;
  sellswordsHired?: string[]; // mercenaires de passage déjà engagés (clé localité:semaine:rang)
  /** Tournois de saison (phase 12). */
  tourneys?: Tourney[];
  /** Requêtes des habitants (phase 7). */
  quests?: Quest[];
  /** Affaires en cartes de décision (story 013) : en cours, et terminées depuis peu. */
  affairs?: Affair[];
  /** Donneurs qui ont essuyé un refus : jour du refus (ils ne reviennent pas avant le délai). */
  affairRefusals?: Record<string, number>;
  /** Jour de la dernière affaire proposée (une par jour au plus). */
  affairOfferDay?: number;
  /** Jour du dernier arrêt du pilote automatique pour une affaire (une fois par jour au plus, story 015). */
  affairStopDay?: number;
  /**
   * Petites affaires (story 016) : jour de la dernière carte de chaque sorte, et de chaque personne venue ; et les
   * traces laissées par les choix du joueur, qui peuvent revenir en échos (story 017) ; et le rang du prochain
   * texte de chaque sorte, pour que deux cartes de même sorte ne s'ouvrent jamais de suite sur les mêmes mots
   * (story 017, C2).
   */
  momentMemo?: { kinds: Partial<Record<MomentKind, number>>; npcs: Record<string, number>; traces?: MomentTrace[]; turns?: Partial<Record<MomentKind, number>>; threats?: MomentThreat[] };
  /** Chronique de la lignée du joueur (phase 7). */
  chronicle?: ChronicleEntry[];
  chronicleSeq?: number;
  playerRank?: number;
  questsKept?: number;
  /** Aléas en cours ou récents (phase 6). */
  incidents?: Incident[];
  /** Dernière heure où un PNJ a abordé le joueur de lui-même (phase 6). */
  lastApproach?: number;
  /** Story 029 : quand un proche est venu chercher le joueur pour ce malade (id du malade → minute). */
  healerCalls?: Record<string, number>;
  /** Story 029 : dernier soin du joueur qui a compté pour la gratitude de ce patient (id → minute). */
  caredAt?: Record<string, number>;
  /** Story 033 : le comptoir de prêt du joueur, s'il en a ouvert un. */
  bank?: PlayerBank;
  /** Story 038 : la couronne élective (créée le premier lundi). */
  crown?: Crown;
  /** Mode observateur (tests/simulations) : le joueur n'a ni besoins ni présence. */
  observer?: boolean;
}

/** Le comptoir de prêt du joueur (story 033) : les patrons de la localité et des localités voisines y empruntent. */
export interface PlayerBank {
  settlementId: string;
  /** Taux affiché, par semaine (0,05 = 5 %). */
  rate: number;
  /** Ce que le joueur garde toujours en bourse : le comptoir ne prête pas en dessous. */
  reserve: number;
  openedDay: number;
  /** Prêts consentis et deniers prêtés depuis l'ouverture. */
  loans: number;
  lent: number;
}

/** Le passé du personnage, dévoilé en chapitres (story 007). */
export interface PlayerStory {
  heroId: string;            // le personnage dont c'est l'histoire (un héritier ne la rouvre pas)
  houseId: string;           // la maison noble de son passé
  next: number;              // prochain chapitre à ouvrir (0..4)
  open?: number;             // chapitre ouvert, en attente d'un choix
  openedAt?: number;
  /** Mis de côté (« Plus tard ») : le chapitre ne s'affiche plus de lui-même, il se rouvre depuis le Journal (C2, playtest du 13 décembre). */
  later?: boolean;
  lastDay: number;           // jour du dernier choix
  elderId?: string;
  envoyId?: string;
  flags: string[];
  choices: { chapter: number; title: string; option: string; label: string; text: string; day: number; generation: number }[];
}

export interface ActionResult {
  ok: boolean;
  message: string;
  minutes: number; // temps consommé (0 si refus)
  eventIds?: string[];
  /** « Vivre une semaine » : pourquoi le cours des jours s'est arrêté, en une phrase à montrer seule (la notification
   *  du téléphone coupe le récit à trois lignes ; playtest du 19/12/2026, C4). */
  stop?: string;
}

/** Décrets du roi (story 038). */
export type CrownDecree = 'paix' | 'taille' | 'grace' | 'franchise';

/** La couronne élective (story 038) : le roi, sa maison, l'élection, l'argent des voix, les baillis. */
export interface Crown {
  kingId: string | null;          // null pendant l'interrègne
  houseId: string | null;
  since: number;                  // jour du début du règne
  nextElection: number;           // jour de la prochaine élection
  supportId?: string;             // maison que soutient le joueur
  bribes: Record<string, Record<string, number>>; // électeur → maison → deniers reçus
  canvassed: Record<string, number>; // électeur → jour où le joueur a plaidé
  baillis: Record<string, string>;   // localité → bailli
  peaceUntil?: number;
  lastDecreeDay?: number;
  decrees?: { day: number; kind: CrownDecree }[];
  reigns: { kingId: string; houseId: string; from: number; to?: number; votes: Record<string, number>; coup?: true }[];
  plot?: CrownPlot;               // story 039 : le complot en cours contre le roi (ou sa dernière carte à lire)
  lastPlotDay?: number;           // jour où le dernier complot a pris fin
}

/** La carte qu'un complot présente au joueur (story 039). */
export type PlotCardKind = 'conseil' | 'offre' | 'serment' | 'nuit' | 'jugement' | 'fin';

/** Un complot de cour : une maison qui hait le roi rassemble des alliés pour le déposer (story 039). */
export interface CrownPlot {
  playerId: string;               // le personnage joué à sa naissance (un héritier n'en sait rien)
  leaderHouseId: string;
  leaderId: string;               // le seigneur qui mène le complot
  kingId: string;                 // le roi visé
  since: number;
  coupDay: number;                // le lundi du coup de force
  members: string[];              // maisons conjurées, la première est celle du chef
  guard: number;                  // forces ajoutées au roi (garde doublée)
  swords: number;                 // forces ajoutées aux conjurés (épées louées)
  leak: number;                   // chance par semaine que le complot s'évente
  known?: 'murmures' | 'chef';    // ce que sait le roi joueur
  probes?: number;                // enquêtes du roi joueur
  role?: 'chef' | 'complice';     // le joueur est du complot
  march?: boolean;                // le joueur marche la nuit du coup
  approached?: true;              // le joueur a déjà été approché
  sworn?: string[];               // maisons ralliées par le joueur : elles tiennent parole
  rallied?: Record<string, number>; // maison → jour où le joueur lui en a parlé en personne
  card?: PlotCardKind;
  later?: boolean;
  told?: string;                  // ce que l'enquête vient d'apprendre, dit en tête de la carte qui suit
  surprised?: true;               // le joueur a surpris le complot en filant un conjuré
  over?: true;                    // le complot est fini : il ne reste qu'une carte à lire ou à trancher
  overDay?: number;
  outcome?: { ok: boolean; title: string; text: string };
}
