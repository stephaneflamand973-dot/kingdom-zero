// ─────────────────────────────────────────────────────────────
// Les petites affaires (story 016, fiche design/gdd/quetes-en-cartes.md, § v1.1).
// Certains jours, un fait réel autour du joueur devient une carte à une seule étape : un patron à court d'argent,
// un affamé, un débiteur qui manque son échéance, une dispute, des noces, un deuil, une requête, une partie de dés,
// un ennemi qui cherche querelle, un atelier qui se cède. Chaque choix agit par le moteur (argent, prêts, objets,
// relations, rachat, bagarre) : rien n'est créé de rien. La fréquence se règle ici (MOMENTS) et se mesure par
// simulation : une à deux décisions par semaine vécue, sans jamais en empiler.
// Les aléas du monde (story 018, § v1.3) en ajoutent trois : un voisin qui grelotte sans bois en hiver, un atelier qui a
// brûlé, un fermier qui cherche des bras pendant une sécheresse ou une belle récolte.
// Le racket (story 019, § v1.4) en chaîne deux : un voisin rançonné par une bande, puis, si tu as porté plainte, les
// représailles du chef.
// ─────────────────────────────────────────────────────────────
import { autoBattle, fighterOf } from './combat';
import { gearBonus } from './gear';
import { ITEMS, RECIPES, SKILL_NAMES, WORK_SKILL } from './data';
import { askPrice, fireEmployee, isHiring, hireBest, outputCap, P, reserveFor, sellersOf, trade, transferItem, transferMoney } from './economy';
import { businessesForSale, maxWorkersFor } from './enterprise';
import { activeContract } from './contracts';
import { chronicle, logEvent } from './events';
import { kin } from './family';
import { activeLoans, businessInTrouble, createLoan, debtOf, MAX_DEBT, ownedBusinesses, SEIZE_BUSINESS_MIN, transferBusiness } from './finance';
import { accord, aLieu, deLieu, leLieu, LeLieu, ouLieu } from './grammaire';
import { chooseEcho, consumeTraces, echoCard, echoSeeds, expireEcho, markChoice, NUMBERS, pruneTraces, que, remember } from './echos';
import { eatFood, finish, guard } from './kernel';
import { keepCompany } from './npc';
import { canWork, dayWageOffer, moveTo, work } from './player';
import { addWanted, wantedFor } from './justice';
import { houseOf, isJailed, orgList } from './orgs';
import { acceptedQuests, acceptQuest, declineQuest, openOffers, QUEST_NAMES } from './quests';
import { chance, randInt } from './rng';
import { gainXp } from './skills';
import { applyBeliefEffect, localReputation, modifyRelation, REP_GOOD } from './social';
import { MIN_PER_DAY, START_OFFSET_MIN, START_YEAR, toDate, WEEKDAYS } from './time';
import type { DecisionCard } from './affaires';
import type { ActionResult, Affair, Business, Character, GameState, Incident, IncidentKind, ItemId, Loan, MomentKind, MomentThreat, MomentTrace, Organization, SkillId, WorldEvent } from './types';
import { addItem, businessesIn, charactersAt, clamp, de, fullName, hasTrait, newId, player, qty, residents, settlementIdOf } from './util';

/** Réglages des petites affaires (story 016) : valeurs mesurées par simulation, voir la fiche § v1.1. */
export const MOMENTS = {
  /** Chance qu'un jour sans autre affaire apporte une petite affaire (s'il y a matière). */
  dailyChance: 0.3,
  /** Au plus ce nombre de petites affaires sur sept jours (la fiche : « 1 ou 2 cartes par semaine vécue, pas plus »). */
  weeklyMax: 2,
  /** Une même personne ne revient pas avant ce nombre de jours. */
  npcCooldownDays: 14,
  /** Une même sorte de carte ne revient pas avant ce nombre de jours. */
  kindCooldownDays: { pret: 14, aumone: 6, creance: 0, querelle: 4, noces: 0, deuil: 0, requete: 3, des: 16, rixe: 7, cession: 21, salaire: 6, renvoi: 6, malade: 6, fete: 0, merci: 7, rancune: 10, froid: 10, incendie: 7, champs: 10, racket: 28, represailles: 7, invitation: 10, lecon: 14, commande: 10, apprenti: 14 } as Record<MomentKind, number>,
  /** Un fait (dispute, noces, décès) n'est plus d'actualité après ce nombre de jours. */
  freshDays: 2,
  /** Prêt demandé par un patron à court : bornes, et taux de 5 % par semaine sur 4 semaines (comme `lendMoney`). */
  loan: { min: 30, max: 150, weeks: 4, rate: 0.05, maxShareOfPurse: 0.5 },
  /** Présents : aumône, noces, deuil (pauvre / aisé), et la part donnée au lieu d'un prêt. */
  gifts: { alms: 5, wedding: 10, mourning: 10, mourningPoor: 20, loanGiftShare: 0.25 },
  /** Mises aux dés. */
  dice: { small: 5, big: 20, partnerMin: 25 },
  /** Gages avancés à un ouvrier impayé : au plus cette somme, sans intérêt, sur 2 semaines. */
  wageAdvanceMax: 20,
  /** Veiller un malade : chance d'attraper sa fièvre, et part de sa maladie que tes soins abrègent. */
  sickbed: { contagion: 1 / 6, relief: 0.25 },
  /** Tournée à la fête : au plus ce nombre de chopes payées. */
  roundMax: 12,
  /**
   * La fête raconte la saison (story 020) : elle rappelle le fait marquant des `factDays` derniers jours (la saison
   * écoulée) et ne pleure que les défunts d'au moins `mournAge` ans.
   */
  feast: { factDays: 28, mournAge: 14 },
  /** Un foyer sans feu (story 018) : fagots portés ou achetés pour le voisin, pièces données. */
  cold: { wood: 2, coins: 10 },
  /** Un atelier brûlé (story 018) : heures passées à déblayer (et l'énergie qu'elles coûtent), somme donnée pour rebâtir. */
  fire: { hours: 3, coins: 15, energy: 18 },
  /** Les travaux des champs (story 018) : heures de travail proposées, boisseaux de grain ajoutés aux gages d'une belle récolte. */
  fields: { hours: 6, harvestGift: 2 },
  /**
   * Le racket (story 019) : la prime d'une plainte (celle d'une dénonciation au seigneur) ; les représailles viennent
   * entre `minDays` et `maxDays` après la plainte, tant que le joueur a la santé de se battre (`minHealth`) ; la paix
   * s'achète `peace` deniers, et un chef vainqueur se sert dans la bourse du joueur, `robMax` au plus.
   */
  racket: { bounty: 40, minDays: 3, maxDays: 28, peace: 20, robMax: 20, minHealth: 40 },
  /**
   * Une invitation (story 023, § v1.8) : un habitant qui t'apprécie au moins `affinity` vient te proposer une chope ;
   * l'heure passée ensemble (`minutes`) rend `social` de compagnie. Trinquer : +`cheers` d'affinité et +`trust` de
   * confiance de part et d'autre ; payer les deux chopes : +`treat` pour lui.
   */
  invite: { affinity: 25, social: 20, minutes: 60, cheers: 4, treat: 7, trust: 2, treatTrust: 3 },
  /**
   * Un tour de main (story 023) : un habitant qui t'apprécie au moins `affinity` et te dépasse de `gap` points dans une
   * compétence te la montre (`xp` points d'expérience en `minutes`) ; si tu le dépasses de `teachGap` ailleurs, vous
   * pouvez échanger (`swapMinutes`, +`swapAffinity` / +`swapTrust` pour lui).
   */
  lesson: { affinity: 25, gap: 25, teachGap: 15, xp: 16, minutes: 120, swapMinutes: 180, swapAffinity: 5, swapTrust: 3 },
  /**
   * Une commande (story 024, § v1.9) : un habitant qui te connaît et t'apprécie au moins `affinity` commande `qty`
   * pièces de ce que produit ton atelier. Soigner l'ouvrage : `hours` heures de travail, ta part (`tip` du prix, au moins
   * `minTip` d), +`careful` / +`carefulTrust` pour lui, +`boss` / +`boss` pour le patron ; au comptoir : +`quick` / +1.
   */
  order: { affinity: 10, qty: { bread: 4, ale: 4, grain: 4, wood: 4, iron: 2, tools: 1 } as Partial<Record<ItemId, number>>, hours: 3, tip: 0.25, minTip: 2, careful: 6, carefulTrust: 3, boss: 2, quick: 2 },
  /**
   * Un apprenti d'un jour (story 024) : à `minSkill` dans ton métier, un jeune de `minAge` à `maxAge` ans qui en sait
   * `gap` points de moins vient apprendre, confié par un parent qui t'apprécie (`parentAffinity`), ou seul dès qu'il te
   * connaît (`youthMin`). Le prendre avec toi :
   * `hours` heures de travail, `xp` points pour lui, `teachXp` en gestion pour toi, +`youthAffinity` / +3 pour lui,
   * +`parentThanks` / +3 pour le parent ; lui montrer les gestes : une heure, `showXp` points, +3 / +1.
   */
  apprentice: { minSkill: 40, gap: 30, minAge: 12, maxAge: 19, parentAffinity: 15, youthMin: 5, hours: 3, xp: 24, teachXp: 4, youthAffinity: 6, parentThanks: 5, showXp: 8 },
  /** Un voisin hostile au-delà de ce seuil ne vient pas demander d'aide (aumône, froid, incendie, champs). */
  helpAffinity: -10,
  /** Hostilité à partir de laquelle un habitant cherche querelle. */
  rixeAffinity: -20,
  /** Temps passé (minutes) selon le choix. */
  minutes: { short: 10, talk: 20, dice: 30, brawl: 20, feast: 120 },
  /** Heure à laquelle chaque sorte de carte se présente. */
  hour: { pret: 8, aumone: 12, creance: 8, querelle: 10, noces: 11, deuil: 10, requete: 9, des: 19, rixe: 18, cession: 9, salaire: 13, renvoi: 9, malade: 16, fete: 18, merci: 17, rancune: 12, froid: 9, incendie: 8, champs: 7, racket: 10, represailles: 18, invitation: 18, lecon: 17, commande: 9, apprenti: 13 } as Record<MomentKind, number>,
  /** Délai de réponse : jusqu'à ce soir (0) ou ce nombre de jours de plus. */
  extraDays: { pret: 1, aumone: 0, creance: 6, querelle: 0, noces: 0, deuil: 1, requete: 1, des: 0, rixe: 0, cession: 2, salaire: 1, renvoi: 1, malade: 1, fete: 0, merci: 2, rancune: 1, froid: 1, incendie: 1, champs: 1, racket: 1, represailles: 0, invitation: 0, lecon: 1, commande: 0, apprenti: 1 } as Record<MomentKind, number>,
} as const;

/** Le nom de chaque sorte, pour la carte et le Journal. */
export const MOMENT_NAMES: Record<MomentKind, string> = {
  pret: 'Un prêt', aumone: 'L’aumône', creance: 'Une échéance manquée', querelle: 'Une querelle', noces: 'Des noces',
  deuil: 'Un deuil', requete: 'Une requête', des: 'Une partie de dés', rixe: 'Une provocation', cession: 'Un atelier à céder',
  salaire: 'Des gages impayés', renvoi: 'Une place perdue', malade: 'Un malade', fete: 'La fête',
  merci: 'Un bienfait rendu', rancune: 'Une vieille rancune',
  froid: 'Un foyer sans feu', incendie: 'Un incendie', champs: 'Les travaux des champs',
  racket: 'Un voisin rançonné', represailles: 'Les représailles',
  invitation: 'Une invitation', lecon: 'Un tour de main',
  commande: 'Une commande', apprenti: 'Un apprenti d’un jour',
};

const ok = (message: string, minutes: number): ActionResult => ({ ok: true, message, minutes });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
const today = (state: GameState): number => toDate(state.time).day;
const il = (c: Character) => (c.sex === 'F' ? 'elle' : 'il');
const Il = (c: Character) => (c.sex === 'F' ? 'Elle' : 'Il');
const le = (c: Character) => (c.sex === 'F' ? 'la' : 'le');
const e = (c: Character) => (c.sex === 'F' ? 'e' : '');
const lui = (c: Character) => (c.sex === 'F' ? 'elle' : 'lui');
/** « s’il », mais « si elle » : « si » ne s’élide que devant « il ». */
const si = (c: Character) => (c.sex === 'F' ? 'si elle' : 's’il');
const Si = (c: Character) => (c.sex === 'F' ? 'Si elle' : 'S’il');
const Le = (c: Character) => (c.sex === 'F' ? 'La' : 'Le');
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** « le », « la », « les » : le pronom qui reprend un nom d'établissement (le Fournil, la Forge, les Mines). */
const pro = (name: string) => ({ '': 'le', e: 'la', s: 'les', es: 'les' } as Record<string, string>)[accord(name)] ?? 'le';
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** « lundi », « demain »… : le jour d'une échéance, vu d'aujourd'hui (aussi pour La dette). */
export function dayName(state: GameState, day: number): string {
  const d = day - today(state);
  if (d <= 0) return 'aujourd’hui';
  if (d === 1) return 'demain';
  // au-delà d'une semaine, un nom de jour tromperait (« mardi » pour un délai de deux semaines, playtest C4)
  if (d >= 7) return `dans ${d} jours`;
  return WEEKDAYS[day % 7].toLowerCase();
}

/** Un délai : « d’ici mardi », « d’ici demain », « d’ici 12 jours », « aujourd’hui même » (jamais « avant dans 12 jours », C4). */
export function byDay(state: GameState, day: number): string {
  const n = dayName(state, day);
  return n === 'aujourd’hui' ? 'aujourd’hui même' : `d’ici ${n.replace(/^dans /, '')}`;
}

/**
 * Hasard des naissances, tiré d'un hachage (graine, jour, sel) et non du générateur du monde : une carte proposée
 * ne change rien au cours du monde tant que le joueur n'a pas choisi.
 */
function hashRand(state: GameState, day: number, salt: number): number {
  let t = (state.seed ^ Math.imul(day + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Rang du texte d'une carte qui naît : chaque sorte fait tourner ses textes (le premier tiré au hasard des
 * naissances), si bien que deux cartes de même sorte ne s'ouvrent jamais de suite sur les mêmes mots (playtest du
 * 13 décembre, story 017, C2 : trois défis aux dés sur cinq cartes, deux fois la même phrase). Le rang reste sous
 * 12, multiple du nombre de textes de chaque sorte (2 ou 4), pour que le tour ne saute pas en recommençant.
 */
function nextVariant(state: GameState, kind: MomentKind, day: number): number {
  const turns = (state.momentMemo ??= { kinds: {}, npcs: {} }).turns ??= {};
  const v = turns[kind] ?? Math.floor(hashRand(state, day, 3) * 12);
  turns[kind] = (v + 1) % 12;
  return v;
}

// ── Naissance ────────────────────────────────────────────────

interface Seed { kind: MomentKind; giver: Character; target: Character; amount?: number; businessId?: string; questId?: string; loanId?: string; echo?: MomentTrace }

/** Les faits récents (depuis hier) de ce type dans la localité, du plus récent au plus ancien. */
function recentEvents(state: GameState, type: WorldEvent['type'], sid: string, day: number): WorldEvent[] {
  const since = dayStart(day - MOMENTS.freshDays + 1);
  const out: WorldEvent[] = [];
  for (let i = state.events.length - 1; i >= 0; i--) {
    const ev = state.events[i];
    if (ev.time < since) break;
    if (ev.type === type && ev.locationId && settlementIdOf(state, ev.locationId) === sid) out.push(ev);
  }
  return out;
}

/** Le dernier fait qui répond au critère, parmi ceux survenus depuis ce moment. */
function findSince(state: GameState, since: number, pred: (ev: WorldEvent) => boolean): WorldEvent | undefined {
  for (let i = state.events.length - 1; i >= 0 && state.events[i].time >= since; i--) if (pred(state.events[i])) return state.events[i];
  return undefined;
}

/** Les habitants qui peuvent venir te trouver : vivants, adultes, ni en prison ni sur la route. */
function localsOf(state: GameState, sid: string): Character[] {
  return residents(state, sid).filter(c => c.alive && c.age >= 16 && (c.jailedUntil ?? 0) <= state.time && c.activity.kind !== 'travel');
}

/** L'aléa de cette sorte en cours dans la localité ce jour-là (story 018). */
function incidentOn(state: GameState, sid: string, kind: IncidentKind, day: number): Incident | undefined {
  return (state.incidents ?? []).find(i => i.kind === kind && i.settlementId === sid && i.fromDay <= day && i.toDay >= day);
}

/** L'hiver, ou un grand froid en cours : le froid blesse qui dort sans feu (sim.ts, chauffage). */
function freezingOn(state: GameState, sid: string, day: number): boolean {
  return toDate(dayStart(day)).season === 3 || !!incidentOn(state, sid, 'grand_froid', day);
}

/** Ceux qui ont grelotté sans feu depuis ce moment. Le froid ne dit pas où il frappe : on le lit par personne. */
function coldSince(state: GameState, since: number): Set<string> {
  const out = new Set<string>();
  for (let i = state.events.length - 1; i >= 0 && state.events[i].time >= since; i--) {
    const ev = state.events[i];
    if (ev.type === 'cold' && ev.actorId) out.add(ev.actorId);
  }
  return out;
}

/** La sécheresse ou la belle récolte en cours ce jour-là dans la localité, s'il y en a une. */
function fieldIncident(state: GameState, sid: string, day: number): Incident | undefined {
  return incidentOn(state, sid, 'secheresse', day) ?? incidentOn(state, sid, 'recolte', day);
}

/** Une ferme qui pourrait payer un journalier de plus : sa caisse tient quatre heures de gages, ses greniers ne débordent pas. */
function needsHands(state: GameState, b: Business, p: Character): boolean {
  const outputs = Object.keys(RECIPES[b.kind]?.outputs ?? {}) as ItemId[];
  return b.treasury >= dayWageOffer(state, b, p) * 4 && !outputs.every(it => qty(b.stock, it) >= outputCap(b, it));
}

/** Où acheter des fagots pour un voisin : le vendeur ouvert le moins cher de la localité, s'il en a assez. */
function woodShop(state: GameState, p: Character): { b: Business; price: number } | undefined {
  return sellersOf(state, 'wood', toDate(state.time).hour, p).find(x => qty(x.b.stock, 'wood') >= MOMENTS.cold.wood);
}

/** Ce que pense cette personne du joueur (0 si elle ne le connaît pas). */
const aff = (c: Character, p: Character): number => c.relations[p.id]?.affinity ?? 0;
/** Connaît-elle le joueur, en bien ? */
const knowsWell = (c: Character, p: Character, min = 5): boolean => !!c.relations[p.id] && aff(c, p) >= min;

/** La bande d'un chef : celle que nomme le racket, sinon celle qu'il mène (story 019). */
function gangOf(state: GameState, boss: Character, gangId?: string | number): Organization | undefined {
  const g = typeof gangId === 'string' ? state.orgs[gangId] : undefined;
  return g?.kind === 'gang' ? g : orgList(state, 'gang').find(o => o.leaderId === boss.id || o.members.includes(boss.id));
}
/** La somme exigée par un racket : notée avec le fait, sinon lue dans son texte (rackets d'avant la story 019). */
function demandOf(ev: WorldEvent): number {
  const d = ev.data?.demand;
  return typeof d === 'number' ? d : Number(/exige (\d+) d/.exec(ev.text)?.[1] ?? 0);
}
/** La menace née de la plainte de ce joueur contre ce chef, s'il y en a une. */
function threatOf(state: GameState, bossId: string, playerId: string): MomentThreat | undefined {
  return state.momentMemo?.threats?.find(t => t.npcId === bossId && t.playerId === playerId);
}
/** Un homme de main qui accompagne le chef : un membre libre de sa bande, s'il y en a un. */
function cronyOf(state: GameState, gang: Organization | undefined, boss: Character): Character | undefined {
  return gang?.members.map(id => state.characters[id]).find(c => c?.alive && c.id !== boss.id && !c.isPlayer && !isJailed(state, c) && c.activity.kind !== 'travel');
}
/** Un geste fait contre le chef et sa bande : ceux qui l'apprennent par la rumeur le prennent mal (voir `applyBeliefEffect`). */
function against(boss: Character, gang: Organization | undefined): Record<string, string> {
  return gang ? { against: boss.id, gang: gang.id } : { against: boss.id };
}
/** La menace s'éteint : le chef a eu sa revanche, sa paix, ou le joueur a filé. */
function endThreat(state: GameState, bossId: string, playerId: string): void {
  const memo = state.momentMemo;
  if (memo?.threats) memo.threats = memo.threats.filter(t => !(t.npcId === bossId && t.playerId === playerId));
}

/** Les candidats du jour, par sorte : chacun repose sur un fait réel du moteur. */
export function momentCandidates(state: GameState, p: Character, sid: string, day: number): Seed[] {
  const out: Seed[] = [];
  const locals = localsOf(state, sid);
  const good = localReputation(state, p.id, sid).score >= REP_GOOD;
  // 1. un prêt : un patron qui te connaît et dont la caisse ne paie plus les ouvriers
  for (const n of locals) {
    if (!(knowsWell(n, p) || (good && aff(n, p) >= 0)) || n.money >= 50 || kin(state, p, n)) continue;
    const b = ownedBusinesses(state, n).find(x => x.kind !== 'manor' && businessInTrouble(x));
    if (!b || activeLoans(state, { borrowerId: n.id, lenderId: p.id }).length) continue;
    const need = b.wage * 8 * Math.max(1, b.employees.length) * 5 - b.treasury;
    const amount = Math.min(MOMENTS.loan.max, round5(need), Math.floor(p.money * MOMENTS.loan.maxShareOfPurse / 5) * 5);
    if (amount < MOMENTS.loan.min || debtOf(state, n.id) + Math.round(amount * (1 + MOMENTS.loan.rate * MOMENTS.loan.weeks)) > MAX_DEBT) continue;
    out.push({ kind: 'pret', giver: n, target: n, amount, businessId: b.id });
  }
  // 2. l'aumône : un habitant sans le sou, le ventre vide, et rien à manger sur lui
  for (const n of locals) {
    if (n.money >= 10 || n.needs.hunger < 55 || qty(n.inventory, 'bread') + qty(n.inventory, 'grain') > 0 || kin(state, p, n) || aff(n, p) < MOMENTS.helpAffinity) continue;
    if (p.money < MOMENTS.gifts.alms && qty(p.inventory, 'bread') === 0) continue;
    out.push({ kind: 'aumone', giver: n, target: n });
  }
  // 3. une querelle d'hier : l'un des deux, qui t'apprécie, vient te prendre à témoin
  for (const ev of recentEvents(state, 'argument', sid, day)) {
    const a = ev.actorId ? state.characters[ev.actorId] : undefined, b = ev.targetId ? state.characters[ev.targetId] : undefined;
    if (!a?.alive || !b?.alive || a.isPlayer || b.isPlayer || a.age < 16 || b.age < 16) continue;
    const [giver, other] = aff(a, p) >= aff(b, p) ? [a, b] : [b, a];
    if (!knowsWell(giver, p, 0) || !locals.includes(giver)) continue;
    out.push({ kind: 'querelle', giver, target: other });
  }
  // 4. des noces : l'un des époux te connaît et t'invite
  for (const ev of recentEvents(state, 'wedding', sid, day)) {
    const a = ev.actorId ? state.characters[ev.actorId] : undefined, b = ev.targetId ? state.characters[ev.targetId] : undefined;
    if (!a?.alive || !b?.alive || a.isPlayer || b.isPlayer) continue;
    const [giver, other] = aff(a, p) >= aff(b, p) ? [a, b] : [b, a];
    if (!knowsWell(giver, p)) continue;
    out.push({ kind: 'noces', giver, target: other, amount: MOMENTS.gifts.wedding });
  }
  // 5. un deuil : le veuf, la veuve ou l'aîné du défunt reçoit ceux qui viennent
  for (const ev of recentEvents(state, 'death', sid, day)) {
    const dead = ev.actorId ? state.characters[ev.actorId] : undefined;
    if (!dead || dead.alive || dead.isPlayer) continue;
    const widow = findSince(state, ev.time, x => x.type === 'widowhood' && x.targetId === dead.id)?.actorId;
    const family = [widow, ...dead.childIds].map(id => (id ? state.characters[id] : undefined))
      .filter((c): c is Character => !!c?.alive && !c.isPlayer && c.age >= 16 && settlementIdOf(state, c.homeId) === sid);
    const giver = family[0];
    if (!giver || kin(state, p, giver) || !(knowsWell(giver, p, 0) || knowsWell(dead, p))) continue;
    const poor = giver.money < 30;
    out.push({ kind: 'deuil', giver, target: dead, amount: poor ? MOMENTS.gifts.mourningPoor : MOMENTS.gifts.mourning });
  }
  // 6. une requête (phase 7) : le donneur vient la proposer en personne, au lieu d'attendre dans l'onglet
  const surfaced = new Set((state.affairs ?? []).map(a => a.questId).filter(Boolean));
  if (acceptedQuests(state).length < 3) {
    for (const q of openOffers(state)) {
      const n = state.characters[q.giverId];
      if (!n?.alive || surfaced.has(q.id) || q.offeredDay < day - 1 || q.deadlineDay <= day || !locals.includes(n)) continue;
      out.push({ kind: 'requete', giver: n, target: q.targetId ? state.characters[q.targetId] ?? n : n, questId: q.id });
    }
  }
  // 7. une partie de dés : un habitant qui a de quoi miser te défie, le soir
  if (p.money >= MOMENTS.dice.small) {
    for (const n of locals) {
      if (n.money < MOMENTS.dice.partnerMin || aff(n, p) < -5 || n.age > 65 || kin(state, p, n)) continue;
      if (!(hasTrait(n, 'sociable') || hasTrait(n, 'bavard') || hasTrait(n, 'ambitieux') || hasTrait(n, 'malhonnete'))) continue;
      out.push({ kind: 'des', giver: n, target: n });
    }
  }
  // 8. une provocation : un habitant qui te hait te barre le chemin
  if (p.health >= 40) {
    for (const n of locals) {
      if (aff(n, p) > MOMENTS.rixeAffinity || n.age > 60 || n.health < 40 || kin(state, p, n)) continue;
      out.push({ kind: 'rixe', giver: n, target: n });
    }
  }
  // 9. un atelier qui se cède : son patron (âgé, ou ruiné) te l'offre, et tu as de quoi
  for (const o of businessesForSale(state, p)) {
    const s = o.seller ? state.characters[o.seller] : undefined;
    if (!s?.alive || s.isPlayer || settlementIdOf(state, o.b.locationId) !== sid || o.price > p.money || aff(s, p) < 0) continue;
    out.push({ kind: 'cession', giver: s, target: s, amount: o.price, businessId: o.b.id });
  }
  // 10. des gages impayés : un ouvrier n'a pas été payé ; il vient te voir s'il te connaît, ou parce que c'est toi
  //     qui le paies (son patron peut être un habitant, l'intendance, ou toi)
  for (const ev of recentEvents(state, 'unpaid', sid, day)) {
    const w = ev.targetId ? state.characters[ev.targetId] : undefined, boss = ev.actorId ? state.characters[ev.actorId] : undefined;
    if (!w?.alive || w.isPlayer || w.unpaidWages <= 0 || w.employerId !== ev.businessId || kin(state, p, w)) continue;
    if (!(boss?.isPlayer || knowsWell(w, p)) || (boss && !boss.alive)) continue;
    if (out.some(x => x.kind === 'salaire' && x.giver.id === w.id)) continue;
    out.push({ kind: 'salaire', giver: w, target: boss ?? w, businessId: ev.businessId, amount: w.unpaidWages });
  }
  // 11. une place perdue : un habitant qui te connaît vient d'être renvoyé et cherche de l'ouvrage
  for (const ev of recentEvents(state, 'fire', sid, day)) {
    const w = ev.targetId ? state.characters[ev.targetId] : undefined;
    if (!w?.alive || w.isPlayer || w.employerId || !knowsWell(w, p) || kin(state, p, w) || w.age >= 65) continue;
    if (out.some(x => x.kind === 'renvoi' && x.giver.id === w.id)) continue;
    const boss = ev.actorId ? state.characters[ev.actorId] : undefined;
    out.push({ kind: 'renvoi', giver: w, target: boss?.alive && !boss.isPlayer ? boss : w, businessId: ev.businessId });
  }
  // 12. un malade : quelqu'un qui te connaît est cloué au lit par la fièvre
  for (const ev of recentEvents(state, 'sickness', sid, day)) {
    const c = ev.actorId ? state.characters[ev.actorId] : undefined;
    if (!c?.alive || c.isPlayer || c.sick <= 0 || !knowsWell(c, p) || kin(state, p, c)) continue;
    if (out.some(x => x.kind === 'malade' && x.giver.id === c.id)) continue;
    out.push({ kind: 'malade', giver: c, target: c });
  }
  // 13. un écho (story 017) : quelqu'un que tu as aidé ou blessé, il y a des semaines, s'en souvient
  out.push(...echoSeeds(state, p, day, locals));
  // 14. un foyer sans feu (story 018) : en hiver ou par grand froid, un habitant a grelotté depuis hier, faute de bois
  if (freezingOn(state, sid, day)) {
    const cold = coldSince(state, dayStart(day - MOMENTS.freshDays + 1));
    for (const n of locals) {
      if (!cold.has(n.id) || qty(n.inventory, 'wood') > 0 || kin(state, p, n) || aff(n, p) < MOMENTS.helpAffinity) continue;
      out.push({ kind: 'froid', giver: n, target: n });
    }
  }
  // 15. les travaux des champs (story 018) : une sécheresse ou une belle récolte, et un fermier qui cherche des bras
  if (fieldIncident(state, sid, day)) {
    for (const b of businessesIn(state, sid)) {
      const o = b.kind === 'farm' && b.ownerId ? state.characters[b.ownerId] : undefined;
      if (!o || o.isPlayer || !locals.includes(o) || kin(state, p, o) || aff(o, p) < MOMENTS.helpAffinity || p.employerId === b.id) continue;
      if (needsHands(state, b, p)) out.push({ kind: 'champs', giver: o, target: o, businessId: b.id });
    }
  }
  // 16. un voisin rançonné (story 019) : une bande a rançonné, hier ou aujourd'hui, l'atelier d'un habitant qui
  // t'apprécie ; le chef est libre, et tu n'es pas de sa bande
  const since = dayStart(day - MOMENTS.freshDays + 1);
  for (let i = state.events.length - 1; i >= 0 && state.events[i].time >= since; i--) {
    const ev = state.events[i];
    if (ev.type !== 'racket') continue;
    const b = state.businesses[ev.businessId ?? ''];
    const o = ev.targetId ? state.characters[ev.targetId] : undefined, boss = ev.actorId ? state.characters[ev.actorId] : undefined;
    if (!b || !o || !boss || o.isPlayer || boss.isPlayer || !boss.alive || isJailed(state, boss) || settlementIdOf(state, b.locationId) !== sid) continue;
    if (!locals.includes(o) || kin(state, p, o) || aff(o, p) < 0 || gangOf(state, boss, ev.data?.gang)?.members.includes(p.id)) continue;
    out.push({ kind: 'racket', giver: o, target: boss, businessId: b.id, amount: demandOf(ev) });
  }
  // 17. une invitation (story 023) : un habitant qui t'apprécie te propose une chope à l'auberge, et a de quoi payer la
  // sienne ; ni ta famille, ni ton conjoint, ni l'aubergiste
  const tavern = businessesIn(state, sid).find(b => b.kind === 'tavern' && qty(b.stock, 'ale') >= 2);
  if (tavern) {
    const price = alePrice(state, tavern);
    for (const n of locals) {
      if (aff(n, p) < MOMENTS.invite.affinity || !knowsWell(n, p) || kin(state, p, n) || n.id === p.spouseId || n.id === tavern.ownerId || n.money < price) continue;
      out.push({ kind: 'invitation', giver: n, target: n, businessId: tavern.id });
    }
  }
  // 18. un tour de main (story 023) : un habitant qui t'apprécie te dépasse nettement dans une compétence
  for (const n of locals) {
    if (aff(n, p) < MOMENTS.lesson.affinity || !knowsWell(n, p) || kin(state, p, n) || !lessonSkill(n, p)) continue;
    out.push({ kind: 'lecon', giver: n, target: n });
  }
  // 19 et 20. on vient te trouver à l'atelier (story 024) : celui où tu as ta place, ou une affaire à toi, ici
  const w = workshopOf(state, p, sid);
  if (w) {
    const ware = orderWare(w);
    if (ware) {
      const price = askPrice(state, w, ware.item), cost = ware.n * price + orderTip(ware.n * price);
      for (const n of locals) {
        if (aff(n, p) < MOMENTS.order.affinity || !knowsWell(n, p) || kin(state, p, n) || n.id === p.spouseId || n.id === w.ownerId || w.employees.includes(n.id) || n.money < cost) continue;
        out.push({ kind: 'commande', giver: n, target: n, businessId: w.id });
      }
    }
    const A = MOMENTS.apprentice, k = WORK_SKILL[w.kind];
    if (p.skills[k] >= A.minSkill) {
      // les jeunes de 12 à 15 ans ne sont pas des « habitants » pour les autres cartes : on les compte ici
      const young = residents(state, sid).filter(c => c.alive && !c.isPlayer && (c.jailedUntil ?? 0) <= state.time && c.activity.kind !== 'travel');
      for (const y of young) {
        if (y.age < A.minAge || y.age > A.maxAge || kin(state, p, y) || w.employees.includes(y.id) || y.id === w.ownerId || p.skills[k] - (y.skills[k] ?? 0) < A.gap) continue;
        // son père ou sa mère te le confie ; à défaut, il vient seul s'il t'apprécie
        const parent = y.parentIds.map(id => state.characters[id]).find(c => c?.alive && locals.includes(c) && !kin(state, p, c) && aff(c, p) >= A.parentAffinity && knowsWell(c, p));
        const giver = parent ?? (knowsWell(y, p, A.youthMin) ? y : undefined);
        if (giver) out.push({ kind: 'apprenti', giver, target: y, businessId: w.id });
      }
    }
  }
  return out;
}

/**
 * L'atelier du joueur dans cette localité (story 024) : celui où il a sa place, sinon une affaire à lui ; ni un
 * comptoir, ni une intendance, qui ne façonnent rien.
 */
function workshopOf(state: GameState, p: Character, sid: string): Business | undefined {
  const crafts = (b?: Business): b is Business => !!b && b.kind !== 'market' && b.kind !== 'manor' && !!RECIPES[b.kind] && settlementIdOf(state, b.locationId) === sid;
  const k = activeContract(state, p.id);
  const job = k ? state.businesses[k.businessId] : undefined;
  if (crafts(job)) return job;
  return ownedBusinesses(state, p).find(crafts);
}

/** Ce que l'atelier vend de sa production, et combien en commande un habitant, s'il en a assez en stock. */
function orderWare(w: Business): { item: ItemId; n: number } | undefined {
  for (const item of Object.keys(RECIPES[w.kind]?.outputs ?? {}) as ItemId[]) {
    const n = MOMENTS.order.qty[item];
    if (n && w.sells.includes(item) && qty(w.stock, item) >= n) return { item, n };
  }
  return undefined;
}

/** « une miche de pain », « quatre miches de pain ». */
function amount(item: ItemId, n: number): string {
  return n === 1 ? ITEMS[item].one : `${NUMBERS[n] ?? n} ${ITEMS[item].plural}`;
}

/** Ta part d'une commande soignée : un quart du prix, au moins 2 d. */
function orderTip(total: number): number {
  return Math.max(MOMENTS.order.minTip, Math.round(MOMENTS.order.tip * total));
}

/** Le prix d'une chope au comptoir de cette auberge (au moins 1 d). */
function alePrice(state: GameState, tavern: Business): number {
  return Math.max(1, askPrice(state, tavern, 'ale'));
}

/** La compétence où `from` dépasse le plus `to`, si l'avance atteint `min` (story 023) ; `except` est écartée. */
function lessonSkill(from: Character, to: Character, min: number = MOMENTS.lesson.gap, except?: SkillId): SkillId | undefined {
  let best: SkillId | undefined, gap = min - 1;
  for (const k of Object.keys(SKILL_NAMES) as SkillId[]) {
    if (k === except) continue;
    const d = (from.skills[k] ?? 0) - (to.skills[k] ?? 0);
    if (d > gap) { best = k; gap = d; }
  }
  return best;
}

/**
 * Un atelier de la localité a brûlé depuis hier (story 018) : son patron, un habitant, vient sans tirage (un incendie
 * ne se rate pas), mais sous le plafond de la semaine et les délais de retour de la sorte et de la personne.
 */
function fireSeed(state: GameState, p: Character, sid: string, day: number): Seed | undefined {
  const memo = state.momentMemo ??= { kinds: {}, npcs: {} };
  const k = memo.kinds.incendie;
  if (k !== undefined && day - k < MOMENTS.kindCooldownDays.incendie) return undefined;
  for (const i of state.incidents ?? []) {
    if (i.kind !== 'incendie' || i.settlementId !== sid || i.fromDay > day || i.fromDay < day - MOMENTS.freshDays + 1) continue;
    const b = state.businesses[i.businessId ?? ''];
    const o = b?.ownerId ? state.characters[b.ownerId] : undefined;
    if (!o || o.isPlayer || !localsOf(state, sid).includes(o) || kin(state, p, o) || aff(o, p) < MOMENTS.helpAffinity) continue;
    const n = memo.npcs[o.id];
    if (n !== undefined && day - n < MOMENTS.npcCooldownDays) continue;
    return { kind: 'incendie', giver: o, target: o, businessId: b.id };
  }
  return undefined;
}

/**
 * Les représailles (story 019) : un chef dénoncé par le joueur, libre et dans la localité, vient se venger entre
 * `racket.minDays` et `racket.maxDays` après la plainte. Comme l'incendie : sans tirage, sous le plafond de la semaine.
 */
function revengeSeed(state: GameState, p: Character, sid: string, day: number): Seed | undefined {
  const memo = state.momentMemo ??= { kinds: {}, npcs: {} };
  const k = memo.kinds.represailles;
  if (k !== undefined && day - k < MOMENTS.kindCooldownDays.represailles) return undefined;
  if (p.health < MOMENTS.racket.minHealth) return undefined;
  for (const t of memo.threats ?? []) {
    const age = day - t.day;
    if (t.playerId !== p.id || t.settlementId !== sid || age < MOMENTS.racket.minDays || age > MOMENTS.racket.maxDays) continue;
    const boss = state.characters[t.npcId], owner = state.characters[t.ownerId];
    if (!boss?.alive || !owner || !localsOf(state, sid).includes(boss) || kin(state, p, boss)) continue;
    const n = memo.npcs[boss.id];
    if (n !== undefined && day - n < MOMENTS.npcCooldownDays) continue;
    return { kind: 'represailles', giver: boss, target: owner };
  }
  return undefined;
}

/**
 * Chaque jour (story 019) : les menaces trop anciennes s'éteignent ; quand le guet arrête un chef dénoncé par le
 * joueur, celui-ci l'apprend dans son Journal, et la chronique le garde. La menace reste : à sa sortie de prison, le
 * chef peut encore venir se venger, tant que la plainte a moins de `racket.maxDays` jours.
 */
export function followThreats(state: GameState, day: number): void {
  const memo = state.momentMemo;
  if (!memo?.threats?.length) return;
  memo.threats = memo.threats.filter(t => day - t.day <= MOMENTS.racket.maxDays && state.characters[t.npcId]?.alive);
  for (const t of memo.threats) {
    const boss = state.characters[t.npcId], p = state.characters[t.playerId];
    if (t.jailed || !isJailed(state, boss)) continue;
    t.jailed = true;
    if (!p?.alive) continue;
    const gang = t.gangId ? state.orgs[t.gangId] : undefined;
    logEvent(state, { type: 'jail', actorId: boss.id, targetId: p.id, importance: 2, witnesses: [p.id],
      text: `${fullName(boss)} est en prison : ta plainte a porté.` });
    chronicle(state, `Sur la plainte ${de(fullName(p))}, ${fullName(boss)}${gang ? `, chef ${deLieu(gang.name)},` : ''} est jeté${e(boss)} en prison.`);
  }
}

/** La fête de saison (premier jour de chaque saison, le soir) : le tavernier t'y attend. Elle revient à date fixe. */
function feastSeed(state: GameState, sid: string, day: number): Seed | undefined {
  if (toDate(dayStart(day)).dayOfSeason !== 1) return undefined;
  const tavern = businessesIn(state, sid).find(b => b.kind === 'tavern');
  const host = tavern?.ownerId ? state.characters[tavern.ownerId] : undefined;
  return tavern && host?.alive && !host.isPlayer ? { kind: 'fete', giver: host, target: host, businessId: tavern.id } : undefined;
}

/** Une créance du joueur dont l'échéance vient d'être manquée (prêt accordé par une carte, ou au comptoir). */
function missedCredit(state: GameState, p: Character, day: number): Seed | undefined {
  const known = new Set((state.affairs ?? []).map(a => a.loanId).filter(Boolean));
  for (const loan of state.loans) {
    if (loan.lenderId !== p.id || loan.status !== 'active' || loan.missed !== 1 || loan.nextDueDay <= day + 1 || known.has(loan.id)) continue;
    const b = state.characters[loan.borrowerId];
    if (!b?.alive || b.isPlayer) continue;
    return { kind: 'creance', giver: b, target: b, loanId: loan.id, amount: loan.remaining };
  }
  return undefined;
}

/**
 * Les affaires nées pour ce joueur sur les sept derniers jours : petites affaires, échos et offres de La dette, qui
 * partagent le même plafond (`weeklyMax`, story 017).
 */
export function bornThisWeek(state: GameState, playerId: string, day: number): number {
  return (state.affairs ?? []).filter(a => a.playerId === playerId && toDate(a.createdTime).day > day - 7).length;
}

/**
 * Chaque jour, après La dette : peut-être une petite affaire. Une créance manquée et la fête de saison viennent
 * d'abord (une conséquence, une date fixe), puis un incendie ou des représailles (sans tirage, sous le plafond de la
 * semaine) ; sinon, une chance par jour (`roll`, tiré par hachage, peut être imposé),
 * une seule carte en attente à la fois, au plus `weeklyMax` sur sept jours, et parmi les sortes qui ont matière,
 * la moins récente. Renvoie l'affaire née, s'il y en a une.
 */
export function bornMoment(state: GameState, day: number, roll = hashRand(state, day, 1)): Affair | undefined {
  const p = player(state);
  if (!p?.alive || p.age < 16 || state.observer) return undefined;
  const all = state.affairs ??= [];
  if (all.some(a => a.kind !== 'dette' && a.playerId === p.id && a.step === 'offre')) return undefined;
  if (state.locations[p.locationId]?.kind === 'road') return undefined;
  const sid = settlementIdOf(state, p.locationId);
  const memo = state.momentMemo ??= { kinds: {}, npcs: {} };
  pruneTraces(state, day);
  // une créance manquée (conséquence d'un prêt) et la fête de saison (date fixe) viennent sans tirage
  let seed = missedCredit(state, p, day) ?? (memo.kinds.fete === day ? undefined : feastSeed(state, sid, day));
  if (!seed) {
    if (bornThisWeek(state, p.id, day) >= MOMENTS.weeklyMax) return undefined;
    // un incendie (story 018) et les représailles d'une bande (story 019) viennent sans tirage, mais sous le plafond
    seed = fireSeed(state, p, sid, day) ?? revengeSeed(state, p, sid, day);
  }
  if (!seed) {
    if (roll >= MOMENTS.dailyChance) return undefined;
    const fresh = momentCandidates(state, p, sid, day).filter(s => {
      const k = memo.kinds[s.kind], n = memo.npcs[s.giver.id];
      return (k === undefined || day - k >= MOMENTS.kindCooldownDays[s.kind]) && (n === undefined || day - n >= MOMENTS.npcCooldownDays);
    });
    if (!fresh.length) return undefined;
    // la sorte la moins récente d'abord (jamais vue avant tout), puis un tirage parmi ses candidats
    const kinds = [...new Set(fresh.map(s => s.kind))].sort((a, b) => (memo.kinds[a] ?? -1e9) - (memo.kinds[b] ?? -1e9) || (a < b ? -1 : 1));
    const pool = fresh.filter(s => s.kind === kinds[0]);
    seed = pool[Math.floor(hashRand(state, day, 2) * pool.length)];
  }
  const hour = MOMENTS.hour[seed.kind];
  const loan = seed.loanId ? state.loans.find(l => l.id === seed!.loanId) : undefined;
  const a: Affair = {
    id: newId(state, 'af'), kind: seed.kind, giverId: seed.giver.id, targetId: seed.target.id, settlementId: sid, playerId: p.id,
    step: 'offre', createdTime: state.time, choices: [], amount: seed.amount, businessId: seed.businessId, questId: seed.questId, loanId: seed.loanId,
    showFrom: dayStart(day) + hour * 60,
    deadline: loan ? dayStart(loan.nextDueDay) : dayStart(day + MOMENTS.extraDays[seed.kind]) + 22 * 60,
    variant: nextVariant(state, seed.kind, day), echo: seed.echo,
  };
  if (seed.echo) consumeTraces(state, seed.echo);
  all.push(a);
  memo.kinds[seed.kind] = day;
  memo.npcs[seed.giver.id] = day;
  for (const [id, d] of Object.entries(memo.npcs)) if (day - d > 60) delete memo.npcs[id]; // la mémoire n'a pas à grossir
  return a;
}

/** Une petite affaire devient sans objet (personne disparue, requête retirée, délai passé) : elle se referme sans reproche. */
export function advanceMoment(state: GameState, a: Affair): void {
  if (a.step !== 'offre') return;
  const giver = state.characters[a.giverId];
  const gone = !giver?.alive || a.playerId !== state.playerId || state.time >= a.deadline
    || (a.kind === 'requete' && (state.quests ?? []).find(q => q.id === a.questId)?.status !== 'offerte')
    || (a.kind === 'creance' && state.loans.find(l => l.id === a.loanId)?.status !== 'active')
    || (a.kind === 'cession' && state.businesses[a.businessId ?? '']?.ownerId !== a.giverId)
    || !momentCard(state, a); // plus rien à décider (gages payés, fièvre tombée…)
  if (!gone) return;
  // une rancune sans réponse se dit quand même (story 017) ; le reste se perd sans reproche
  const said = state.time >= a.deadline && a.playerId === state.playerId ? expireEcho(state, a) : undefined;
  a.step = 'close'; a.later = undefined; a.outcome = { ok: false, text: said ?? 'L’occasion est passée.', time: state.time };
}

// ── Cartes ───────────────────────────────────────────────────

/** Les termes d'un prêt accordé par le joueur sur une carte (4 semaines à 5 %). */
function loanDue(amount: number): { totalDue: number; installment: number } {
  const totalDue = Math.round(amount * (1 + MOMENTS.loan.rate * MOMENTS.loan.weeks));
  return { totalDue, installment: Math.ceil(totalDue / MOMENTS.loan.weeks) };
}
/** Chance de réconcilier deux fâchés, ou d'apaiser un furieux : diplomatie et charisme. */
export function peaceChance(p: Character): number {
  return clamp(0.3 + p.skills.diplomatie / 150 + (p.attributes.charisme - 5) * 0.05, 0.15, 0.85);
}
/** Chance qu'un patron écoute le joueur plaider pour un ouvrier : ce qu'il pense de lui, et sa diplomatie. */
export function pleaChance(p: Character, boss: Character): number {
  const r = boss.relations[p.id];
  return clamp(0.25 + ((r?.affinity ?? 0) + (r?.trust ?? 0)) / 150 + p.skills.diplomatie / 200, 0.1, 0.85);
}
/** Chance qu'un patron embauche sur la recommandation du joueur. */
export function recChance(state: GameState, p: Character, b: Business): number {
  const r = b.ownerId ? state.characters[b.ownerId]?.relations[p.id] : undefined;
  return clamp(0.3 + (r?.trust ?? 0) / 100 + (r?.affinity ?? 0) / 200, 0.1, 0.9);
}
/** Un atelier du joueur, dans la localité, qui peut prendre un ouvrier de plus. */
function myOpening(state: GameState, p: Character, sid: string): Business | undefined {
  return ownedBusinesses(state, p).find(b => b.kind !== 'manor' && settlementIdOf(state, b.locationId) === sid && b.employees.length < maxWorkersFor(b.kind));
}
/** L'atelier de la localité où le joueur travaille, tenu par un habitant. */
function myWorkplace(state: GameState, p: Character, sid: string): Business | undefined {
  const b = p.employerId ? state.businesses[p.employerId] : undefined;
  if (!b || b.kind === 'manor' || !b.ownerId || b.ownerId === p.id || settlementIdOf(state, b.locationId) !== sid) return undefined;
  return b;
}
/** Le même atelier, s'il embauche. */
function myRecommendation(state: GameState, p: Character, sid: string): Business | undefined {
  const b = myWorkplace(state, p, sid);
  return b && isHiring(state, b) ? b : undefined;
}
/** Une tournée : une chope par personne présente à la taverne (le joueur compris), au prix du comptoir. */
function roundCost(state: GameState, tavern: Business): { n: number; cost: number } {
  const n = Math.min(MOMENTS.roundMax, charactersAt(state, tavern.locationId).length + 1, qty(tavern.stock, 'ale'));
  return { n, cost: n * Math.max(1, askPrice(state, tavern, 'ale')) };
}

/** Quelqu'un à faire danser aux noces : un ou une célibataire d'âge voisin, qui n'est pas de ta famille. */
function partnerAt(state: GameState, p: Character, sid: string, except: string[]): Character | undefined {
  if (p.spouseId && state.characters[p.spouseId]?.alive) return undefined;
  return residents(state, sid)
    .filter(c => c.alive && !except.includes(c.id) && c.sex !== p.sex && !c.spouseId && Math.abs(c.age - p.age) <= 10 && c.age >= 16 && !kin(state, p, c))
    .sort((x, y) => aff(y, p) - aff(x, p) || (x.id < y.id ? -1 : 1))[0];
}

// ── La fête de saison (story 020) ────────────────────────────

/**
 * Les mots de la fête (story 020, fiche § v1.5) : pour chaque saison (printemps, été, automne, hiver) et chaque année
 * de jeu, une scène, une soirée écourtée, un lieu de danse et un vœu de tournée, qui ne reviennent qu'au bout de trois
 * ans ; puis la saison d'un fait (« mort en hiver »).
 */
const FEAST = {
  scenes: [
    ['Les aubépines sont en fleur, et l’on a planté sur la place un mai tout enrubanné.',
      'Les semailles sont faites, et les filles ont tressé des couronnes de primevères pour les danseurs.',
      'Les hirondelles sont revenues, les agneaux gambadent dans les prés, et l’on a sorti les tables au soleil couchant.'],
    ['On a dressé le grand feu de la Saint-Jean sur la place, et les jeunes gens s’apprêtent à sauter par-dessus.',
      'Les foins sont rentrés, la soirée est chaude, et l’on a pendu des lanternes aux branches du tilleul.',
      'Le soleil se couche à peine sur les blés, et l’on a dressé les tables dehors, sous la treille.'],
    ['On a mis en perce le cidre nouveau, et l’odeur des pommes pressées flotte jusque sur la place.',
      'Le bois est rentré pour l’hiver, les feuilles roussissent, et l’on a pendu une gerbe de blé au-dessus des portes.',
      'Les nuits fraîchissent ; on a sorti les noix et le fromage, et les anciens racontent les histoires d’autrefois.'],
    ['Le froid est tombé, mais on se serre autour de l’âtre, où grillent les châtaignes.',
      'Il a gelé cette nuit, les toits sont blancs, et le grand feu crépite : on chante les vieilles chansons d’hiver.',
      'La neige couvre les toits, mais on entend chanter jusque dans la rue.'],
  ],
  home: [
    ['Tu rentres tôt. Par la fenêtre ouverte, tu entends encore chanter autour du mai.',
      'Tu rentres tôt. On chante encore quand tu t’endors.',
      'Tu rentres tôt. Des rires montent encore de la place quand tu souffles la chandelle.'],
    ['Tu rentres tôt. Tard dans la nuit, les lueurs du feu de la Saint-Jean dansent encore sur les murs.',
      'Tu rentres tôt. La nuit est chaude, et la musique te berce jusqu’au sommeil.',
      'Tu rentres tôt. Les grillons et les chansons se répondent jusqu’à minuit.'],
    ['Tu rentres tôt, l’odeur des pommes pressées dans tes habits. Les chansons te suivent jusqu’à ta porte.',
      'Tu rentres tôt. Le vent fait claquer les volets, et couvre à peine les chansons.',
      'Tu rentres tôt. Des éclats de rire te parviennent encore, étouffés par la pluie.'],
    ['Tu rentres tôt dans le froid. Sous ta couverture, tu entends encore chanter, au loin.',
      'Tu rentres tôt, les pieds gelés. Les chansons d’hiver résonnent tard dans la nuit.',
      'Tu rentres tôt, tes pas crissent dans la neige. La fête continue sans toi.'],
  ],
  dance: [
    ['autour du mai', 'en ronde sur la place', 'entre les tables'],
    ['autour du feu', 'sous les lanternes', 'sous la treille'],
    ['entre les tonneaux', 'sur l’aire de battage', 'au coin du feu'],
    ['près de l’âtre', 'autour du grand feu', 'dans la salle bondée'],
  ],
  cheers: [
    ['au printemps qui revient', 'aux semailles', 'aux beaux jours'],
    ['au feu de la Saint-Jean', 'aux foins rentrés', 'aux blés qui mûrissent'],
    ['au cidre nouveau', 'aux récoltes rentrées', 'à la santé des anciens'],
    ['au retour des beaux jours', 'au printemps qui viendra', 'à la fonte des neiges'],
  ],
  seasonIn: ['au printemps', 'en été', 'en automne', 'en hiver'],
} as const;

/** La saison d'une fête et son année de jeu (0 pour 1247). */
function feastTurn(time: number): { season: number; year: number } {
  const d = toDate(time);
  return { season: d.season, year: d.year - START_YEAR };
}

/** Les mots de l'année dans une liste : chaque liste tourne sur sa propre longueur (on peut en allonger une seule). */
function ofYear<T>(list: readonly T[], year: number): T {
  return list[year % list.length];
}

/** « ton père », « ta sœur »… : le lien de `c` avec le joueur, s'il est de sa famille proche. */
function kinWord(p: Character, c: Character): string | undefined {
  const f = c.sex === 'F';
  if (p.parentIds.includes(c.id)) return f ? 'ta mère' : 'ton père';
  if (c.parentIds.includes(p.id)) return f ? 'ta fille' : 'ton fils';
  if (p.spouseId === c.id || c.spouseId === p.id) return f ? 'ta femme' : 'ton mari';
  if (c.parentIds.some(id => p.parentIds.includes(id))) return f ? 'ta sœur' : 'ton frère';
  return undefined;
}

/**
 * Le fait marquant de la saison écoulée dans la localité, s'il y en a un, et un seul, dans cet ordre : un deuil (on ne
 * pleure ni un enfant ni qui est tombé sous tes coups), des noces, une naissance, puis le plus récent des aléas.
 */
function feastFact(state: GameState, p: Character, sid: string, day: number): string | undefined {
  const since = dayStart(day - MOMENTS.feast.factDays + 1);
  const when = (time: number) => (toDate(time).day === day ? 'aujourd’hui même' : FEAST.seasonIn[toDate(time).season]);
  const who = (id?: string): Character | undefined => (id ? state.characters[id] : undefined);
  const home = (c?: Character): c is Character => !!c && settlementIdOf(state, c.homeId) === sid;
  const death = findSince(state, since, ev => {
    const d = ev.type === 'death' ? who(ev.actorId) : undefined;
    return home(d) && !d.alive && d.age >= MOMENTS.feast.mournAge && !ev.text.includes(`par ${fullName(p)}`);
  });
  if (death) {
    const d = who(death.actorId)!, k = kinWord(p, d);
    return `On boit à la mémoire ${k ? `de ${k}, ${fullName(d)}` : de(fullName(d))}, mort${e(d)} ${when(death.time)}.`;
  }
  const wedding = findSince(state, since, ev => ev.type === 'wedding' && !!ev.locationId && settlementIdOf(state, ev.locationId) === sid
    && !!who(ev.actorId)?.alive && !!who(ev.targetId)?.alive);
  if (wedding) {
    const a = who(wedding.actorId)!, b = who(wedding.targetId)!;
    if (a.id === p.id || b.id === p.id) return `On boit encore à tes noces avec ${(a.id === p.id ? b : a).firstName}, célébrées ${when(wedding.time)}.`;
    return `On boit encore à la santé ${de(a.firstName)} et ${b.firstName}, marié${a.sex === 'F' && b.sex === 'F' ? 'es' : 's'} ${when(wedding.time)}.`;
  }
  const birth = findSince(state, since, ev => ev.type === 'birth' && !!who(ev.actorId)?.alive && home(who(ev.targetId)) && who(ev.targetId)!.alive);
  if (birth) {
    const child = who(birth.actorId)!, mother = who(birth.targetId)!;
    const born = `${child.firstName}, né${e(child)} ${when(birth.time)}`;
    if (child.parentIds.includes(p.id)) return `Tout le monde veut voir ${child.sex === 'F' ? 'ta fille' : 'ton fils'}, ${born}.`;
    return `${mother.firstName} montre à tous ${child.sex === 'F' ? 'sa fille' : 'son fils'}, ${born}.`;
  }
  const inc = (state.incidents ?? []).filter(i => i.settlementId === sid && i.fromDay <= day && i.toDay > day - MOMENTS.feast.factDays)
    .sort((x, y) => y.fromDay - x.fromDay)[0];
  return inc && incidentFact(state, inc, day);
}

/** Ce qu'on dit à la fête d'un aléa de la saison, fini ou encore en cours. */
function incidentFact(state: GameState, inc: Incident, day: number): string | undefined {
  const town = state.settlements[inc.settlementId].name, on = inc.toDay >= day;
  switch (inc.kind) {
    case 'incendie': {
      const b = state.businesses[inc.businessId ?? ''];
      return b && `On parle encore de l’incendie ${deLieu(b.name)}, et de la chaîne des seaux jusqu’au puits.`;
    }
    case 'epidemie': return on ? `La fièvre court encore à ${town}, et l’on boit à la santé des malades.` : `La fièvre a quitté ${town} : on boit à ceux qu’elle a épargnés.`;
    case 'grand_froid': return on ? `Le grand froid ne lâche pas ${town} : on boit pour se réchauffer.` : 'On se remet à peine du grand froid, qui a gelé jusqu’aux puits.';
    case 'secheresse': return on ? 'La sécheresse dure encore, et l’on ne parle que du prix du grain.'
      : `On parle encore de la sécheresse, qui a brûlé les champs ${FEAST.seasonIn[toDate(dayStart(inc.fromDay)).season]}.`;
    case 'recolte': return 'On fête aussi la belle récolte : pour une fois, les greniers sont pleins.';
    case 'foire': return on ? 'La foire bat son plein, et des marchands venus de loin se mêlent à la fête.' : 'On parle encore de la foire, et des marchands venus de loin.';
  }
}

/**
 * Un voisin à qui tu as rendu service cette saison, et qui t'en sait encore gré, lève sa chope vers toi (pas un parent :
 * la famille ne trinque pas à un voisin) ; si c'est l'hôte de la fête, on ne le renomme pas. La tournée de la fête
 * d'avant, offerte il y a une saison pile, n'en est pas.
 */
function feastToast(state: GameState, p: Character, host: Character, sid: string, day: number): string | undefined {
  const ev = findSince(state, dayStart(day - MOMENTS.feast.factDays + 1), x => {
    if ((x.type !== 'help' && x.type !== 'gift') || x.actorId !== p.id) return false;
    const n = state.characters[x.targetId ?? ''];
    return !!n?.alive && !n.isPlayer && n.age >= 16 && settlementIdOf(state, n.homeId) === sid && !kin(state, p, n) && aff(n, p) > 0;
  });
  if (!ev) return undefined;
  const n = state.characters[ev.targetId!];
  return `${n.id === host.id ? Il(n) : n.firstName} lève déjà sa chope vers toi : « À ${p.firstName}, ${ev.type === 'gift' ? 'qui a le cœur sur la main' : 'qui ne laisse pas tomber ses voisins'} ! »`;
}

/** La carte d'une petite affaire en attente. */
export function momentCard(state: GameState, a: Affair): DecisionCard | undefined {
  const g = state.characters[a.giverId], t = state.characters[a.targetId];
  const p = player(state);
  // une personne morte entre-temps ne vient plus te trouver, et l'on ne prend pas parti pour un mort (playtest du
  // 13 décembre, story 017, C1 : une miche portée au chevet d'un mort) ; le deuil, lui, parle d'un défunt
  const withTarget = a.kind === 'querelle' || a.kind === 'noces' || a.kind === 'salaire' || a.kind === 'racket';
  if (!g?.alive || !t || (withTarget && !t.alive) || a.step !== 'offre') return undefined;
  const kicker = `Une affaire · ${MOMENT_NAMES[a.kind as MomentKind]}`;
  const v = a.variant ?? 0;
  const card = (title: string, text: string, options: DecisionCard['options']): DecisionCard => ({ affairId: a.id, kicker, title, text, options });
  switch (a.kind) {
    case 'merci': case 'rancune': {
      const c = echoCard(state, a);
      return c && card(c.title, c.text, c.options);
    }
    case 'pret': {
      const b = state.businesses[a.businessId ?? ''], amount = a.amount ?? 0;
      if (!b) return undefined;
      const { totalDue } = loanDue(amount);
      const gift = round5(amount * MOMENTS.gifts.loanGiftShare);
      const text = v % 2 === 0
        ? `${fullName(g)} vient te trouver, le bonnet à la main. ${LeLieu(b.name)} n’a plus de quoi payer ses ouvriers cette semaine. « Prête-moi ${amount} d : je t’en rendrai ${totalDue} en quatre semaines, sur ma parole. »`
        : `« Je ne te le demanderais pas si j’avais le choix. » ${fullName(g)} te montre la caisse ${deLieu(b.name)}, presque vide : il lui faut ${amount} d pour tenir. ${Il(g)} t’en rendrait ${totalDue} en quatre semaines.`;
      return card(`${g.firstName} a besoin d’argent`, text, [
        { id: 'preter', label: `Prêter ${amount} d`, detail: `${totalDue} d te reviendront en quatre semaines. ${Si(g)} fait défaut, ses biens seront saisis pour toi${amount >= SEIZE_BUSINESS_MIN ? `, jusqu’${aLieu(b.name)} s’il le faut` : ''}.`, disabled: p.money < amount ? `Il te faut ${amount} d.` : undefined },
        { id: 'donner', label: `Lui donner ${gift} d, sans retour`, detail: `${Il(g)} ne l’oubliera pas, et on le saura.`, disabled: p.money < gift ? `Il te faut ${gift} d.` : undefined },
        { id: 'refuser', label: 'Refuser', detail: `${Il(g)} ira frapper à une autre porte.` },
      ]);
    }
    case 'aumone': {
      const bread = qty(p.inventory, 'bread') > 0;
      const text = v % 2 === 0
        ? `${fullName(g)} t’arrête au coin de la rue. ${Il(g)} n’a pas mangé depuis hier, et sa bourse est vide. « Ce que tu pourras, ${p.firstName}. Dieu te le rendra. »`
        : `Tu reconnais ${fullName(g)}, assis${e(g)} contre un mur, les traits tirés par la faim. ${Il(g)} te regarde passer sans oser rien demander.`;
      return card(`${g.firstName} a faim`, text, [
        { id: 'pain', label: 'Lui donner une miche', detail: 'De quoi tenir la journée.', disabled: bread ? undefined : 'Tu n’as pas de pain sur toi.' },
        { id: 'pieces', label: `Lui donner ${MOMENTS.gifts.alms} d`, detail: 'De quoi s’acheter du pain.', disabled: p.money < MOMENTS.gifts.alms ? `Il te faut ${MOMENTS.gifts.alms} d.` : undefined },
        { id: 'rien', label: 'Passer ton chemin', detail: 'Tu as tes propres soucis.' },
      ]);
    }
    case 'creance': {
      const loan = state.loans.find(l => l.id === a.loanId);
      if (!loan) return undefined;
      return card(`L’échéance ${de(g.firstName)}`, `${fullName(g)} n’a pas pu te verser son échéance. ${Il(g)} te doit encore ${loan.remaining} d. Prochaine échéance ${dayName(state, loan.nextDueDay)} : ${si(g)} la manque aussi, ses biens seront saisis pour toi${loan.remaining >= SEIZE_BUSINESS_MIN && ownedBusinesses(state, g).some(b => b.kind !== 'manor') ? ', et son atelier avec' : ''}.`, [
        { id: 'reclamer', label: 'Aller lui réclamer ton dû', detail: `${Il(g)} est en ce moment ${ouLieu(state.locations[g.locationId])}. Les témoins s’en souviendront.` },
        { id: 'delai', label: 'Lui accorder 14 jours', detail: `${Il(g)} s’en souviendra.` },
        { id: 'attendre', label: 'Attendre l’échéance', detail: 'La loi fera le reste, s’il le faut.' },
      ]);
    }
    case 'querelle': {
      const text = v % 2 === 0
        ? `${fullName(g)} et ${fullName(t)} se sont disputé${g.sex === 'F' && t.sex === 'F' ? 'es' : 's'}, et tout le quartier l’a entendu. ${g.firstName} vient te prendre à témoin : « Dis-${le(t)}, toi, qui a raison ! » ${t.firstName} attend ta réponse, les bras croisés.`
        : `On ne parle que de la brouille entre ${fullName(g)} et ${fullName(t)}. ${g.firstName} t’attrape par la manche : « Toi, on t’écoute. Dis-${le(t)} devant tout le monde, qui a raison. »`;
      return card(`${g.firstName} contre ${t.firstName}`, text, [
        { id: 'pour', label: `Donner raison à ${g.firstName}`, detail: `${t.firstName} ne te le pardonnera pas de sitôt.` },
        { id: 'contre', label: `Donner raison à ${t.firstName}`, detail: `${g.firstName} se sentira trahi${e(g)}.` },
        { id: 'paix', label: 'Tenter de les réconcilier', detail: `Il faut du tact (${Math.round(peaceChance(p) * 100)} % de chances). Raté, tu les fâches tous les deux.` },
      ]);
    }
    case 'noces': {
      const gift = a.amount ?? MOMENTS.gifts.wedding;
      const partner = partnerAt(state, p, a.settlementId, [g.id, t.id]);
      const text = v % 2 === 0
        ? `${fullName(g)} épouse ${fullName(t)}. On danse déjà sur la place, et ${g.firstName} t’a fait dire que tu serais ${p.sex === 'F' ? 'la bienvenue' : 'le bienvenu'} au banquet.`
        : `Les cloches sonnent pour ${g.firstName} et ${t.firstName}. Une place t’attend à leur table, si tu veux bien la prendre.`;
      return card(`Les noces ${de(g.firstName)} et ${t.firstName}`, text, [
        { id: 'present', label: `Y aller avec un présent (${gift} d)`, detail: 'Deux heures de fête. Les mariés s’en souviendront, et les invités aussi.', disabled: p.money < gift ? `Il te faut ${gift} d.` : undefined },
        { id: 'danser', label: 'Y aller les mains vides', detail: partner ? `Deux heures de fête. ${partner.firstName} y sera aussi…` : 'Deux heures de fête, à danser et à boire.' },
        { id: 'excuser', label: 'T’excuser', detail: 'Le travail n’attend pas.' },
      ]);
    }
    case 'deuil': {
      const gift = a.amount ?? MOMENTS.gifts.mourning;
      const who = t.childIds.includes(g.id) ? (g.sex === 'F' ? 'sa fille' : 'son fils') : (g.sex === 'F' ? 'sa veuve' : 'son veuf');
      const poor = g.money < 30;
      return card(`Le deuil ${de(g.firstName)}`, `${fullName(t)} est mort${e(t)}. ${g.firstName}, ${who}, reçoit ceux qui viennent ${le(t)} pleurer${poor ? ' ; on dit qu’il ne reste presque rien au foyer' : ''}.`, [
        { id: 'aider', label: `Aider la famille (${gift} d)`, detail: poor ? 'Ce sera du pain sur la table.' : 'Un geste qu’on n’oublie pas.', disabled: p.money < gift ? `Il te faut ${gift} d.` : undefined },
        { id: 'condoleances', label: 'Présenter tes condoléances', detail: 'Une demi-heure, quelques mots.' },
        { id: 'passer', label: 'Passer ton chemin', detail: `Tu connaissais à peine ${t.firstName}.` },
      ]);
    }
    case 'requete': {
      const q = (state.quests ?? []).find(x => x.id === a.questId);
      if (!q) return undefined;
      const full = acceptedQuests(state).length >= 3;
      return card(`${QUEST_NAMES[q.kind]} : ${g.firstName}`, `${fullName(g)} vient te trouver. ${q.text}`, [
        { id: 'accepter', label: 'Accepter', detail: `Tu t’y engages, à tenir ${byDay(state, q.deadlineDay)} ; Requêtes te dira où aller.`, disabled: full ? 'Tu as déjà trois engagements en cours.' : undefined },
        { id: 'refuser', label: 'Refuser poliment', detail: `${g.firstName} trouvera quelqu’un d’autre.` },
      ]);
    }
    case 'des': {
      const { small, big } = MOMENTS.dice;
      // quatre façons de proposer la partie : la carte la plus fréquente avec la fête (story 017, C2)
      const text = [
        `La journée finie, ${fullName(g)} sort trois dés de sa bourse et te défie : « Une partie, pour voir si la chance t’aime ? »`,
        `« Tu as l’air d’avoir la main heureuse ce soir. » ${fullName(g)} fait rouler ses dés sur la table et pose une pièce à côté.`,
        `${fullName(g)} secoue trois dés dans un gobelet de corne, l’air de s’ennuyer ferme. « Personne ne veut jouer avec moi ce soir. Toi, peut-être ? »`,
        `Des éclats de rire montent d’un coin où l’on joue. ${fullName(g)} te fait signe d’approcher et pousse les dés vers toi : « À toi de lancer, si tu as du cran. »`,
      ][v % 4];
      return card(`${g.firstName} te défie aux dés`, text, [
        { id: 'petite', label: `Miser ${small} d`, detail: 'Le plus gros total gagne la mise.', disabled: p.money < small ? `Il te faut ${small} d.` : undefined },
        { id: 'grosse', label: `Miser ${big} d`, detail: hasTrait(g, 'colerique') ? `${g.firstName} n’aime pas perdre.` : 'Gros jeu, grosse prise.', disabled: p.money < big ? `Il te faut ${big} d.` : g.money < big ? `${g.firstName} n’a pas de quoi miser autant.` : undefined },
        { id: 'decliner', label: 'Décliner', detail: 'Le jeu, c’est pour les fous.' },
      ]);
    }
    case 'rixe': {
      const text = v % 2 === 0
        ? `${fullName(g)} te barre le chemin, les poings serrés. « Toi… ça fait longtemps que j’attends ça. » Les badauds s’arrêtent pour voir.`
        : `${fullName(g)} a bu, et ${il(g)} t’a vu${e(p)}. ${Il(g)} crache par terre devant toi et lance, assez fort pour que tout le monde entende : « Alors, on fait moins ${p.sex === 'F' ? 'la fière' : 'le fier'} ? »`;
      return card(`${g.firstName} te cherche`, text, [
        { id: 'battre', label: 'Lui faire face', detail: `Une bagarre à mains nues : on n’y meurt pas, mais on y laisse des plumes (ta force ${p.attributes.force}, la sienne ${g.attributes.force}).` },
        { id: 'apaiser', label: `${Le(g)} calmer`, detail: `Avec des mots (${Math.round(peaceChance(p) * 100)} % de chances). Raté, ${il(g)} frappe le premier.` },
        { id: 'partir', label: 'Passer ton chemin', detail: 'On te verra filer.' },
      ]);
    }
    case 'salaire': {
      const b = state.businesses[a.businessId ?? ''];
      if (!b || g.unpaidWages <= 0 || g.employerId !== b.id) return undefined;
      const advance = Math.min(MOMENTS.wageAdvanceMax, g.unpaidWages);
      if (t.id === p.id) {
        // c'est toi le patron : ton ouvrier vient réclamer son dû
        return card(`${g.firstName} réclame ses gages`, `${fullName(g)} t’attend devant ${leLieu(b.name)}. La caisse est vide, et tu lui dois ${g.unpaidWages} d de gages. « J’ai une famille à nourrir, moi. »`, [
          { id: 'payer', label: `${Le(g)} payer de ta bourse (${g.unpaidWages} d)`, detail: `${Il(g)} retournera au travail le cœur léger.`, disabled: p.money < g.unpaidWages ? `Il te faut ${g.unpaidWages} d.` : undefined },
          { id: 'promettre', label: 'Lui promettre pour la semaine prochaine', detail: `${Il(g)} attendra… peut-être.` },
          { id: 'renvoyer', label: `${Le(g)} renvoyer`, detail: `Une bouche de moins à payer ; l’arriéré est perdu pour ${lui(g)}.` },
        ]);
      }
      if (t.id === g.id) {
        // l'intendance (personne à qui plaider) ne paie plus ses journaliers
        return card(`Les gages ${de(g.firstName)}`, `${fullName(g)} travaille pour ${leLieu(b.name)}, mais le trésor est vide : on lui doit ${g.unpaidWages} d de gages. « Je n’ai plus de quoi manger, ${p.firstName}. Rien qu’en attendant qu’on me paie. »`, [
          { id: 'avancer', label: `Lui avancer ${advance} d`, detail: `Sans intérêt : ${il(g)} te les rendra en deux semaines, une fois payé${e(g)}.`, disabled: p.money < advance ? `Il te faut ${advance} d.` : undefined },
          { id: 'donner', label: `Lui donner ${MOMENTS.gifts.alms} d`, disabled: p.money < MOMENTS.gifts.alms ? `Il te faut ${MOMENTS.gifts.alms} d.` : undefined },
          { id: 'rien', label: 'Ne pas t’en mêler', detail: 'Ce n’est pas toi qui le paies.' },
        ]);
      }
      return card(`Les gages ${de(g.firstName)}`, `${fullName(g)} n’a pas été payé${e(g)} depuis des jours : la caisse ${deLieu(b.name)} est vide, et ${t.firstName} lui doit ${g.unpaidWages} d. « ${t.firstName} t’écoutera peut-être, toi. Moi, je n’ai plus de quoi manger. »`, [
        { id: 'plaider', label: `Parler à ${t.firstName} en sa faveur`, detail: `${t.firstName} a ${t.money >= g.unpaidWages ? 'de quoi payer sur sa bourse' : t.money > 0 ? 'peu d’argent sur lui' : 'les poches vides'}, ${si(t)} veut bien t’écouter (${Math.round(pleaChance(p, t) * 100)} %).` },
        { id: 'avancer', label: `Lui avancer ${advance} d`, detail: `Sans intérêt : ${il(g)} te les rendra en deux semaines, une fois payé${e(g)}.`, disabled: p.money < advance ? `Il te faut ${advance} d.` : undefined },
        { id: 'rien', label: 'Ne pas t’en mêler', detail: `C’est l’affaire ${de(t.firstName)}.` },
      ]);
    }
    case 'renvoi': {
      const old = state.businesses[a.businessId ?? ''];
      const mine = myOpening(state, p, a.settlementId), work = myWorkplace(state, p, a.settlementId), rec = myRecommendation(state, p, a.settlementId);
      const opts: DecisionCard['options'] = [];
      if (mine) opts.push({ id: 'embaucher', label: `L’embaucher ${aLieu(mine.name)}`, detail: `${mine.wage} d de l’heure, sur la caisse ${deLieu(mine.name)}.`, disabled: mine.treasury < reserveFor(mine) * 1.2 ? 'La caisse ne paierait pas un ouvrier de plus.' : undefined });
      else if (rec) opts.push({ id: 'recommander', label: `${Le(g)} recommander à ${state.characters[rec.ownerId!].firstName}`, detail: `${cap(aLieu(rec.name))}, on embauche : ${Math.round(recChance(state, p, rec) * 100)} % de chances qu’on ${le(g)} prenne sur ta parole.` });
      // l'atelier où tu travailles n'embauche pas : l'option reste visible, grisée, et dit pourquoi (playtest C5)
      else if (work) opts.push({ id: 'recommander', label: `${Le(g)} recommander à ${state.characters[work.ownerId!].firstName}`, disabled: `${LeLieu(work.name)} n’embauche pas en ce moment.` });
      opts.push({ id: 'donner', label: `Lui donner ${MOMENTS.gifts.alms} d pour tenir`, disabled: p.money < MOMENTS.gifts.alms ? `Il te faut ${MOMENTS.gifts.alms} d.` : undefined });
      opts.push({ id: 'rien', label: 'Lui souhaiter bonne chance' });
      return card(`${g.firstName} a perdu sa place`, `${old ? `${t.id !== g.id ? fullName(t) : 'On'} a renvoyé ${fullName(g)} ${deLieu(old.name)}` : `${fullName(g)} a perdu sa place`}. ${Il(g)} cherche de l’ouvrage, n’importe lequel, et vient te demander si tu sais où frapper.`, opts);
    }
    case 'malade': {
      if (g.sick <= 0) return undefined;
      const bread = qty(p.inventory, 'bread') > 0;
      const alone = !g.spouseId && !g.childIds.some(id => state.characters[id]?.alive && state.characters[id].age >= 14);
      return card(`${g.firstName} est malade`, `${fullName(g)} est cloué${e(g)} au lit par la fièvre. ${alone ? 'Personne ne passe ' + le(g) + ' voir.' : 'Les siens se relaient à son chevet, épuisés.'}`, [
        { id: 'veiller', label: `${Le(g)} veiller une soirée`, detail: `Tes soins abrégeront sa fièvre, mais elle se prend (une chance sur ${Math.round(1 / MOMENTS.sickbed.contagion)}).` },
        { id: 'pain', label: 'Lui porter une miche', detail: 'Sans t’attarder.', disabled: bread ? undefined : 'Tu n’as pas de pain sur toi.' },
        { id: 'rien', label: 'Garder tes distances', detail: 'La fièvre ne pardonne pas.' },
      ]);
    }
    case 'fete': {
      const tavern = state.businesses[a.businessId ?? ''];
      if (!tavern) return undefined;
      const round = roundCost(state, tavern);
      const fest = state.festivals.find(f => f.day === today(state) && f.settlementId === a.settlementId);
      // story 020 : la scène de la saison, le fait marquant de la saison écoulée, et un voisin qui te sait gré
      const { season, year } = feastTurn(a.createdTime), day = toDate(a.createdTime).day;
      const text = [`C’est jour de fête à ${state.settlements[a.settlementId].name}.`, ofYear(FEAST.scenes[season], year), feastFact(state, p, a.settlementId, day),
        `${fullName(g)} a sorti les tonneaux ${aLieu(tavern.name)}${fest?.alePaid ? ', et l’intendance offre la bière' : ''}.`,
        feastToast(state, p, g, a.settlementId, day) ?? 'On te fait signe d’entrer.'].filter(Boolean).join(' ');
      return card(fest?.name ?? 'La fête de saison', text, [
        { id: 'tournee', label: `Payer une tournée (${round.cost} d)`, detail: `${round.n} chope${round.n > 1 ? 's' : ''} pour l’assistance : on boira à ta santé.`, disabled: round.n === 0 ? 'Les tonneaux sont vides.' : p.money < round.cost ? `Il te faut ${round.cost} d.` : undefined },
        { id: 'danser', label: 'Danser et chanter', detail: 'Deux heures de fête, sans dépenser un denier.' },
        { id: 'rentrer', label: 'Rentrer tôt', detail: 'Demain, on travaille.' },
      ]);
    }
    case 'invitation': {
      const tavern = state.businesses[a.businessId ?? ''];
      if (!tavern || qty(tavern.stock, 'ale') < 2) return undefined;
      const price = alePrice(state, tavern);
      const text = [
        `${fullName(g)} te tape sur l’épaule : « La journée est finie. Une chope ${aLieu(tavern.name)}, toi et moi ? »`,
        `« Je t’ai gardé une place près du feu. » ${fullName(g)} t’attend devant ${leLieu(tavern.name)}, l’air content de te voir.`,
        `${fullName(g)} passe la tête par la porte : « On ne te voit plus ! Viens boire un coup ${aLieu(tavern.name)}, ce soir. »`,
        `« Ça fait trop longtemps qu’on n’a pas parlé, toi et moi. » ${fullName(g)} te propose une chope ${aLieu(tavern.name)}.`,
      ][v % 4];
      return card(`${g.firstName} t’invite à boire`, text, [
        { id: 'trinquer', label: `Trinquer avec ${g.firstName}`, detail: `Une heure ${aLieu(tavern.name)} ; ta chope : ${price} d, ${il(g)} paie la sienne.`, disabled: p.money < price ? `Il te faut ${price} d.` : undefined },
        { id: 'payer', label: `Payer les deux chopes (${2 * price} d)`, detail: `${g.firstName} s’en souviendra.`, disabled: p.money < 2 * price ? `Il te faut ${2 * price} d.` : undefined },
        { id: 'decliner', label: 'Pas ce soir', detail: `${Il(g)} haussera les épaules.` },
      ]);
    }
    case 'lecon': {
      const k = lessonSkill(g, p);
      if (!k) return undefined;
      const name = SKILL_NAMES[k], back = lessonSkill(p, g, MOMENTS.lesson.teachGap, k);
      const text = v % 2 === 0
        ? `${fullName(g)} te regarde faire et sourit : « Pas comme ça. Viens ce soir, je vais te montrer. » En ${name.toLowerCase()}, ${il(g)} en sait bien plus long que toi.`
        : `« Tu veux apprendre ? Je n’ai pas toujours su, moi non plus. » ${fullName(g)}, qui n’a pas son pareil en ${name.toLowerCase()}, te propose de te montrer ses gestes.`;
      return card(`${g.firstName} te montre un tour de main`, text, [
        { id: 'apprendre', label: `Apprendre (${MOMENTS.lesson.minutes / 60} h)`, detail: `${name} : autant qu’en quatre heures de pratique.` },
        { id: 'echanger', label: `Échanger vos savoirs (${MOMENTS.lesson.swapMinutes / 60} h)`, detail: back ? `Tu lui montres ce que tu sais en ${SKILL_NAMES[back].toLowerCase()} : chacun y gagne.` : undefined,
          disabled: back ? undefined : 'Tu n’as rien à lui apprendre en retour.' },
        { id: 'decliner', label: 'Décliner', detail: 'Une autre fois.' },
      ]);
    }
    case 'commande': {
      const w = state.businesses[a.businessId ?? ''];
      const ware = w && orderWare(w);
      // l'atelier n'a plus de quoi le servir, ou il n'a plus de quoi payer : plus rien à décider
      if (!w || !ware) return undefined;
      const price = askPrice(state, w, ware.item), total = ware.n * price, tip = orderTip(total);
      if (g.money < total + tip) return undefined;
      const what = amount(ware.item, ware.n);
      const chk = canWork(state, w, { ...p, locationId: w.locationId });
      const text = [
        `${fullName(g)} pousse la porte ${deLieu(w.name)} : « On fête des noces chez mes cousins, samedi. Il me faudrait ${what} de ta main, ${p.firstName}, pas d’un autre. »`,
        `${fullName(g)} t’attend devant ${leLieu(w.name)} : « J’ai du monde à la maison ce soir. Tu me prépares ${what} ? On dit que tu as la main. »`,
        `« Je prends la route demain, et il me faut ${what} qui tiennent le voyage. » ${fullName(g)} a pensé à toi, et à personne d’autre.`,
      ][v % 3];
      return card(`${g.firstName} te passe commande`, text, [
        { id: 'soigner', label: `Soigner l’ouvrage (${MOMENTS.order.hours} h)`, detail: `Tu travailles ${MOMENTS.order.hours} h ${aLieu(w.name)}, payé${e(p)} comme d’habitude ; ${il(g)} paie ${total} d à la caisse et te laisse ${tip} d pour ta peine.`, disabled: chk.ok ? (chk.maxHours < MOMENTS.order.hours ? 'La journée de travail touche à sa fin.' : undefined) : chk.reason },
        { id: 'comptoir', label: 'Le servir au comptoir', detail: `${cap(what)} pour ${total} d, sans plus.` },
        { id: 'refuser', label: 'Pas le temps', detail: `${Il(g)} ira voir ailleurs.` },
      ]);
    }
    case 'apprenti': {
      const w = state.businesses[a.businessId ?? ''];
      if (!w || !t?.alive) return undefined;
      const k = WORK_SKILL[w.kind], name = SKILL_NAMES[k];
      const chk = canWork(state, w, { ...p, locationId: w.locationId });
      const fils = t.sex === 'F' ? 'sa fille' : 'son fils';
      const text = g.id === t.id
        ? (v % 2 === 0
          ? `${fullName(t)}, ${t.age} ans, traîne devant ${leLieu(w.name)} depuis le matin. ${Il(t)} finit par oser : « Je voudrais apprendre. Tu me prendrais avec toi, rien qu’une journée ? » En ${name.toLowerCase()}, ${il(t)} ne sait presque rien.`
          : `« On dit que personne ne travaille comme toi. » ${fullName(t)}, ${t.age} ans, voudrait te donner un coup de main ${aLieu(w.name)}, pour voir comment tu t’y prends.`)
        : (v % 2 === 0
          ? `${fullName(g)} vient avec ${fils}, ${t.firstName}, ${t.age} ans : « ${Il(t)} ne tient pas en place à la maison. Prends-${le(t)} avec toi une journée ${aLieu(w.name)}, ${il(t)} apprendra plus qu’avec moi. »`
          : `« ${t.firstName} ne parle que de ton métier. » ${fullName(g)} te pousse ${fils}, ${t.age} ans, devant ${leLieu(w.name)} : « Tu veux bien ${le(t)} prendre à l’essai, cet après-midi ? »`);
      return card(`${t.firstName} veut apprendre`, text, [
        { id: 'former', label: `${Le(t)} prendre avec toi (${MOMENTS.apprentice.hours} h)`, detail: `Tu travailles ${MOMENTS.apprentice.hours} h ${aLieu(w.name)}, payé${e(p)} comme d’habitude, et ${t.firstName} apprend à tes côtés (${name}).`, disabled: chk.ok ? (chk.maxHours < MOMENTS.apprentice.hours ? 'La journée de travail touche à sa fin.' : undefined) : chk.reason },
        { id: 'montrer', label: 'Lui montrer les gestes (1 h)', detail: `Une heure à ${lui(t)} expliquer, sans travailler.` },
        { id: 'refuser', label: 'Pas aujourd’hui', detail: g.id === t.id ? `${Il(t)} reviendra peut-être.` : `${g.firstName} comprendra.` },
      ]);
    }
    case 'froid': {
      // il a trouvé du bois entre-temps : plus rien à décider
      if (qty(g.inventory, 'wood') > 0) return undefined;
      const { wood, coins } = MOMENTS.cold;
      const bitter = !!incidentOn(state, a.settlementId, 'grand_froid', today(state));
      // un fagot brûle chaque nuit par grand froid, un pour deux nuits le reste de l'hiver (sim.ts, chauffage)
      const fire = `de quoi faire du feu ${NUMBERS[wood * (bitter ? 1 : 2)]} jours`;
      const poor = g.money < 20;
      const opening = bitter ? `Le grand froid s’est abattu sur ${state.settlements[a.settlementId].name}. ` : '';
      const text = v % 2 === 0
        ? `${opening}Pas un filet de fumée ne monte de chez ${fullName(g)}. Par la porte entrouverte, tu ${le(g)} vois emmitouflé${e(g)} dans une couverture, à souffler sur ses doigts : plus un fagot dans l’âtre${poor ? `, et ${il(g)} garde ses derniers deniers pour le pain` : ''}.`
        : `${opening}${fullName(g)} t’arrête, les lèvres bleues de froid. « Plus un fagot à la maison depuis deux nuits, ${p.firstName}${poor ? ', et pas de quoi en acheter' : ''}. On gèle, chez moi. »`;
      const shop = woodShop(state, p);
      const bois: DecisionCard['options'][number] = qty(p.inventory, 'wood') >= wood
        ? { id: 'bois', label: `Lui porter ${NUMBERS[wood]} de tes fagots`, detail: `${cap(fire)}.` }
        : shop
          ? { id: 'bois', label: `Lui acheter ${NUMBERS[wood]} fagots (${wood * shop.price} d)`, detail: `${cap(aLieu(shop.b.name))}, ${shop.price} d le fagot : ${fire}.`, disabled: p.money < wood * shop.price ? `Il te faut ${wood * shop.price} d.` : undefined }
          : { id: 'bois', label: `Lui porter ${NUMBERS[wood]} fagots`, disabled: 'Tu n’as pas de bois, et personne n’en vend en ce moment.' };
      return card(`${g.firstName} grelotte`, text, [
        bois,
        { id: 'pieces', label: `Lui donner ${coins} d`, detail: 'De quoi acheter du bois sans toucher à son pain.', disabled: p.money < coins ? `Il te faut ${coins} d.` : undefined },
        { id: 'rien', label: 'Passer ton chemin', detail: 'Sans feu, le froid lui rongera la santé.' },
      ]);
    }
    case 'incendie': {
      const b = state.businesses[a.businessId ?? ''];
      if (!b || b.ownerId !== g.id) return undefined;
      const { hours, coins } = MOMENTS.fire;
      const many = /s$/.test(accord(b.name));
      // ce qui reste après le feu : on ne voit pas de poutres dans un bois (playtest du 13 décembre, story 018)
      const ruins = b.kind === 'woodlot' ? 'les souches noircies' : b.kind === 'farm' ? 'la grange noircie' : b.kind === 'mine' ? 'les étais noircis' : 'les poutres noircies';
      const text = v % 2 === 0
        ? `Le feu a pris ${aLieu(b.name)} cette nuit : une bonne part des réserves est partie en fumée. ${fullName(g)} contemple ${ruins}, les mains sur la tête, pendant que les voisins font encore la chaîne avec des seaux.`
        : `Au petit jour, ${leLieu(b.name)} ${many ? 'fument' : 'fume'} encore. ${fullName(g)} fouille les cendres pour sauver ce qui peut l’être, et les voisins déblaient à mains nues. ${Il(g)} lève les yeux vers toi sans rien dire.`;
      return card(`${LeLieu(b.name)} ${many ? 'ont' : 'a'} brûlé`, text, [
        { id: 'deblayer', label: `Aider à déblayer (${hours} h)`, detail: `${g.firstName} ne l’oubliera pas, ni ceux qui déblaieront avec toi.`, disabled: p.needs.energy < 15 ? `Tu es trop épuisé${e(p)}.` : undefined },
        { id: 'donner', label: `Donner ${coins} d pour rebâtir`, detail: `Versés dans la caisse ${deLieu(b.name)}.`, disabled: p.money < coins ? `Il te faut ${coins} d.` : undefined },
        { id: 'rien', label: 'Passer ton chemin', detail: 'Les voisins se débrouilleront sans toi.' },
      ]);
    }
    case 'champs': {
      const b = state.businesses[a.businessId ?? ''];
      const inc = fieldIncident(state, a.settlementId, today(state));
      // l'aléa a pris fin, ou la ferme a changé de mains : plus rien à décider
      if (!b || b.ownerId !== g.id || !inc) return undefined;
      const harvest = inc.kind === 'recolte';
      // les conditions d'une journée de travail, comme si tu étais déjà sur place (le chemin se fait en acceptant)
      const chk = canWork(state, b, { ...p, locationId: b.locationId });
      const h = Math.max(1, Math.min(MOMENTS.fields.hours, chk.maxHours));
      const gift = harvest ? MOMENTS.fields.harvestGift : 0;
      const text = harvest
        ? (v % 2 === 0
          ? `Jamais les blés ${deLieu(b.name)} n’ont été si lourds. ${fullName(g)} cherche des bras pour rentrer la moisson avant l’orage : « Je paie la journée, ${p.firstName}, et il y aura du grain pour toi. »`
          : `${fullName(g)} n’a jamais vu pareille moisson : ${il(g)} manque de faucilles et de bras. « Viens m’aider à rentrer les gerbes, ${p.firstName}. Tu ne repartiras pas les mains vides. »`)
        : (v % 2 === 0
          ? `La sécheresse grille les blés ${deLieu(b.name)}. ${fullName(g)} cherche des bras pour porter l’eau du puits jusqu’aux sillons : « Je paie la journée, ${p.firstName}, et je n’oublierai pas. »`
          : `Les épis ${deLieu(b.name)} jaunissent sur pied. ${fullName(g)}, le front brûlé de soleil, t’interpelle : « Il me faudrait une paire de bras pour arroser, rien qu’une journée. Je paie, bien sûr. »`);
      return card(harvest ? `La moisson ${de(g.firstName)}` : `Les blés ${de(g.firstName)} ont soif`, text, [
        { id: 'travailler', label: `Travailler aux champs (${h} h)`, detail: `${chk.wage} d de l’heure, payés par la caisse ${deLieu(b.name)}${gift ? `, et ${NUMBERS[gift]} ${gift > 1 ? ITEMS.grain.plural : ITEMS.grain.name} en plus` : ''}.`, disabled: chk.ok ? undefined : chk.reason },
        { id: 'refuser', label: 'Refuser', detail: `${g.firstName} trouvera d’autres bras.` },
      ]);
    }
    case 'racket': {
      // g : le voisin rançonné ; t : le chef de la bande (story 019)
      const b = state.businesses[a.businessId ?? ''];
      const amount = a.amount ?? 0;
      if (!b || isJailed(state, t)) return undefined;
      const gang = gangOf(state, t);
      const boss = `${fullName(t)}${gang ? `, ${t.sex === 'F' ? 'la meneuse' : 'le meneur'} ${deLieu(gang.name)},` : ''}`;
      const text = v % 2 === 0
        ? `${fullName(g)} referme la caisse ${deLieu(b.name)}, les mains tremblantes. ${boss} est passé${e(t)} « protéger » ${leLieu(b.name)} : ${amount} d, ou tout serait saccagé. « Ils reviendront la semaine prochaine, et celle d’après. Si personne ne leur tient tête… »`
        : `${fullName(g)} t’attire à l’écart. « ${t.firstName} est encore passé${e(t)}, avec ses hommes. ${amount} d pour qu’il n’arrive rien ${aLieu(b.name)}… » ${Il(g)} jette un regard inquiet vers la rue. « Personne n’ose porter plainte. »`;
      const { bounty } = MOMENTS.racket;
      return card(`${LeLieu(b.name)} rançonné${accord(b.name)}`, text, [
        { id: 'plainte', label: `Porter plainte contre ${t.firstName}`, detail: `Un avis de recherche, ${bounty} d de prime : le guet l’arrêtera s’il ${le(t)} croise. ${t.firstName} saura qui l’a dénoncé${e(t)}.`, disabled: houseOf(state, a.settlementId) ? undefined : 'Personne ici pour recevoir ta plainte.' },
        { id: 'rendre', label: `Lui rendre ses ${amount} d`, detail: `De ta bourse à la sienne : ${il(g)} ne perdra rien cette semaine.`, disabled: p.money < amount ? `Il te faut ${amount} d.` : undefined },
        { id: 'rien', label: 'Ne pas t’en mêler', detail: `${gang ? cap(leLieu(gang.name)) : 'Ils'} reviendront la semaine prochaine.` },
      ]);
    }
    case 'represailles': {
      // g : le chef dénoncé ; t : le voisin que tu as défendu (story 019)
      const threat = threatOf(state, g.id, p.id);
      if (!threat || isJailed(state, g)) return undefined;
      const gang = gangOf(state, g, threat.gangId);
      const crony = cronyOf(state, gang, g);
      const { peace } = MOMENTS.racket;
      const who = threat.jailed ? `À peine sorti${e(g)} de prison, ${fullName(g)}` : `Au détour d’une ruelle, ${fullName(g)}`;
      const text = v % 2 === 0
        ? `${who} te barre le chemin${crony ? `, ${crony.firstName} dans son dos` : ''}. « Alors comme ça, on court se plaindre au seigneur ? » ${Il(g)} fait craquer ses doigts. « On va régler ça entre nous. »`
        : `${fullName(g)} t’attendait au coin de la place${crony ? `, avec ${crony.firstName}` : ''}. « On n’aime pas les mouchards, ${p.firstName}. Tu as voulu jouer ${p.sex === 'F' ? 'les protectrices' : 'les protecteurs'} pour ${t.firstName} ? »${threat.jailed ? ` La prison ne l’a pas calmé${e(g)}.` : ''}`;
      return card(`${g.firstName} règle ses comptes`, text, [
        { id: 'tenir', label: 'Faire front', detail: `Seul à seul contre ${g.firstName}, à mains nues${crony ? ` : ${crony.firstName} ne s’en mêlera pas` : ''}. ${Si(g)} a le dessus, ${il(g)} se servira dans ta bourse.`, disabled: p.health < MOMENTS.racket.minHealth ? 'Tu es trop mal en point.' : undefined },
        { id: 'payer', label: `Acheter la paix (${peace} d)`, detail: `Versés ${gang ? aLieu(gang.name) : `à ${g.firstName}`} : ${g.firstName} te laissera tranquille.`, disabled: p.money < peace ? `Il te faut ${peace} d.` : undefined },
        { id: 'fuir', label: 'Prendre la fuite', detail: 'Pas un coup, pas un denier : seulement des rires dans ton dos.' },
      ]);
    }
    case 'cession': {
      const b = state.businesses[a.businessId ?? ''], price = a.amount ?? 0;
      if (!b) return undefined;
      const why = g.age >= 62 ? `se fait vieu${g.sex === 'F' ? 'ille' : 'x'} et n’a plus la force de tenir` : `n’a plus de quoi faire tourner`;
      return card(`${LeLieu(b.name)} à céder`, `${fullName(g)} ${why} ${leLieu(b.name)}. « À toi, je ${pro(b.name)} laisserais pour ${price} d. » ${b.employees.length} ouvrier${b.employees.length > 1 ? 's' : ''}, ${b.treasury} d en caisse.`, [
        { id: 'acheter', label: `Racheter ${leLieu(b.name)} (${price} d)`, detail: `Un contremaître ${pro(b.name)} fera tourner ; à toi les bénéfices, et les soucis.`, disabled: p.money < price ? `Il te faut ${price} d.` : undefined },
        { id: 'refuser', label: 'Refuser', detail: `${g.firstName} cherchera un autre acheteur.` },
      ]);
    }
  }
  return undefined;
}

// ── Choix ────────────────────────────────────────────────────

/** Les témoins présents (le joueur exclu) apprennent un geste et en jugent son auteur. */
function witnessed(state: GameState, ev: WorldEvent, except: string[]): void {
  for (const w of ev.witnesses) if (!except.includes(w)) applyBeliefEffect(state, w, ev);
}

/**
 * Une petite affaire se tranche : le choix agit, la carte se referme et reste au Journal. Un choix réussi laisse une
 * trace chez la personne qu'il touche, qui pourra revenir en écho (story 017).
 */
export function chooseMoment(state: GameState, a: Affair, optionId: string): ActionResult {
  const r = settleMoment(state, a, optionId);
  if (r.ok) markChoice(state, a, optionId);
  return r;
}

function settleMoment(state: GameState, a: Affair, optionId: string): ActionResult {
  const gd = guard(state); if (gd) return gd;
  const card = momentCard(state, a);
  const opt = card?.options.find(o => o.id === optionId);
  if (!card || !opt) return no('Ce choix n’existe pas.');
  if (opt.disabled) return no(opt.disabled);
  const p = player(state), g = state.characters[a.giverId], t = state.characters[a.targetId];
  const here = charactersAt(state, p.locationId).map(c => c.id);
  const done = (message: string, minutes: number, good = true): ActionResult => {
    a.choices.push(opt.label);
    a.step = 'close';
    a.later = undefined;
    a.outcome = { ok: good, text: message, time: state.time };
    if (minutes > 0) finish(state, p, minutes);
    return ok(message, minutes);
  };
  switch (a.kind) {
    case 'merci': case 'rancune': return chooseEcho(state, a, optionId, done);
    case 'pret': {
      const b = state.businesses[a.businessId ?? ''], amount = a.amount ?? 0;
      if (optionId === 'preter') {
        const { totalDue, installment } = loanDue(amount);
        const loan = createLoan(state, p, g, { ok: true, amount, weeklyRate: MOMENTS.loan.rate, weeks: MOMENTS.loan.weeks, totalDue, installment }, `pour renflouer ${leLieu(b.name)}`, here);
        if (!loan) return no(`Il te faut ${amount} d.`);
        transferMoney(state, P.c(g.id), P.b(b.id), Math.min(g.money, amount));
        modifyRelation(state, g.id, p.id, 6, 6);
        return done(`Tu prêtes ${amount} d à ${g.firstName}, qui file payer ses ouvriers. ${Il(g)} te versera ${installment} d chaque semaine (${totalDue} d en tout) ; ${si(g)} manque une échéance, tu en seras averti${e(p)}.`, MOMENTS.minutes.short);
      }
      if (optionId === 'donner') {
        const gift = round5(amount * MOMENTS.gifts.loanGiftShare);
        if (!transferMoney(state, P.c(p.id), P.c(g.id), gift)) return no(`Il te faut ${gift} d.`);
        transferMoney(state, P.c(g.id), P.b(b.id), Math.min(g.money, gift));
        modifyRelation(state, g.id, p.id, 12, 8);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu donnes ${gift} d à ${fullName(g)} pour ${leLieu(b.name)}, sans rien demander en retour.` });
        witnessed(state, ev, [g.id]);
        return done(`Tu donnes ${gift} d à ${g.firstName}, sans rien demander. ${Il(g)} serre ta main longtemps.`, MOMENTS.minutes.short);
      }
      modifyRelation(state, g.id, p.id, -3, 0);
      return done(`Tu refuses. ${g.firstName} baisse les yeux et s’en va frapper à une autre porte.`, 0, false);
    }
    case 'aumone': {
      if (optionId === 'pain') {
        if (!transferItem(state, P.c(p.id), P.c(g.id), 'bread', 1)) return no('Tu n’as pas de pain sur toi.');
        eatFood(state, g);
        modifyRelation(state, g.id, p.id, 14, 8);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu donnes une miche de pain à ${fullName(g)}, qui avait faim.` });
        witnessed(state, ev, [g.id]);
        return done(`Tu tends une miche à ${g.firstName}, qui la dévore sur place.`, MOMENTS.minutes.short);
      }
      if (optionId === 'pieces') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), MOMENTS.gifts.alms)) return no(`Il te faut ${MOMENTS.gifts.alms} d.`);
        modifyRelation(state, g.id, p.id, 8, 5);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu fais l’aumône à ${fullName(g)}.` });
        witnessed(state, ev, [g.id]);
        return done(`Tu glisses ${MOMENTS.gifts.alms} d dans la main ${de(g.firstName)}. ${Il(g)} court chez le boulanger.`, MOMENTS.minutes.short);
      }
      modifyRelation(state, g.id, p.id, -2, 0);
      return done(`Tu passes ton chemin. ${g.firstName} ne dit rien.`, 0, false);
    }
    case 'creance': {
      const loan = state.loans.find(l => l.id === a.loanId) as Loan;
      if (optionId === 'reclamer') {
        // l'affaire devient La dette, côté créancier : la carte « Face à … » s'ouvrira devant le débiteur
        a.choices.push(opt.label);
        a.kind = 'dette'; a.mode = 'rachat'; a.step = 'recouvrer'; a.giverId = p.id; a.later = undefined;
        a.deadline = Math.max(a.deadline, state.time + 60);
        return ok(`Va trouver ${fullName(g)} ${byDay(state, loan.nextDueDay)}. ${Il(g)} est en ce moment ${ouLieu(state.locations[g.locationId])} ; Requêtes → Affaires t’y mène.`, 0);
      }
      if (optionId === 'delai') {
        loan.nextDueDay += 14; loan.finalDueDay += 14; loan.missed = 0;
        modifyRelation(state, g.id, p.id, 10, 8);
        a.choices.push(opt.label);
        a.kind = 'dette'; a.mode = 'rachat'; a.step = 'attente'; a.giverId = p.id; a.delayDueDay = loan.nextDueDay; a.later = undefined;
        logEvent(state, { type: 'loan', actorId: p.id, targetId: g.id, importance: 1, locationId: p.locationId,
          text: `Tu accordes 14 jours à ${fullName(g)} pour sa dette.`, witnesses: [g.id] });
        return ok(`Tu fais dire à ${g.firstName} que tu attendras quatorze jours. ${Il(g)} viendra te remercier.`, 0);
      }
      return done(`Tu laisses courir. ${g.firstName} doit toujours ${loan.remaining} d ; l’échéance de ${dayName(state, loan.nextDueDay)} dira le reste.`, 0);
    }
    case 'querelle': {
      gainXp(state, p, 'diplomatie', optionId === 'paix' ? 2 : 1);
      if (optionId === 'pour' || optionId === 'contre') {
        const [win, lose] = optionId === 'pour' ? [g, t] : [t, g];
        modifyRelation(state, win.id, p.id, 10, 5);
        modifyRelation(state, lose.id, p.id, -12, -6);
        logEvent(state, { type: 'argument', actorId: p.id, targetId: lose.id, locationId: p.locationId, importance: 1, witnesses: [...here, win.id, lose.id],
          text: `Tu donnes raison à ${fullName(win)} contre ${fullName(lose)}.` });
        return done(`Tu donnes raison à ${win.firstName}. ${win.firstName} te serre l’épaule ; ${lose.firstName} tourne les talons sans un mot.`, MOMENTS.minutes.talk);
      }
      if (chance(state, peaceChance(p))) {
        modifyRelation(state, g.id, t.id, 20, 10); modifyRelation(state, t.id, g.id, 20, 10);
        modifyRelation(state, g.id, p.id, 6, 5); modifyRelation(state, t.id, p.id, 6, 5);
        gainXp(state, p, 'diplomatie', 2);
        const ev = logEvent(state, { type: 'help', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: [...here, g.id, t.id],
          text: `Tu réconcilies ${fullName(g)} et ${fullName(t)}.` });
        witnessed(state, ev, [g.id, t.id]);
        chronicle(state, `${fullName(p)} réconcilie ${fullName(g)} et ${fullName(t)}.`);
        return done(`Tu trouves les mots. ${g.firstName} et ${t.firstName} finissent par se serrer la main, et on t’en sait gré.`, MOMENTS.minutes.talk);
      }
      modifyRelation(state, g.id, p.id, -4, -2); modifyRelation(state, t.id, p.id, -4, -2);
      modifyRelation(state, g.id, t.id, -5, 0); modifyRelation(state, t.id, g.id, -5, 0);
      return done(`Tes paroles tombent à plat : ${g.firstName} et ${t.firstName} s’en prennent à toi, puis l’un à l’autre de plus belle.`, MOMENTS.minutes.talk, false);
    }
    case 'noces': {
      if (optionId === 'excuser') {
        modifyRelation(state, g.id, p.id, -2, 0);
        return done(`Tu fais porter tes vœux à ${g.firstName} et ${t.firstName}, sans y aller.`, 0, false);
      }
      const gift = a.amount ?? MOMENTS.gifts.wedding;
      const guests = [...new Set([...here, g.id, t.id])];
      let text: string;
      if (optionId === 'present') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), gift)) return no(`Il te faut ${gift} d.`);
        modifyRelation(state, g.id, p.id, 10, 5); modifyRelation(state, t.id, p.id, 8, 4);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: guests,
          text: `Tu offres ${gift} d aux noces ${deNom(g)} et ${fullName(t)}.` });
        witnessed(state, ev, [g.id, t.id]);
        text = `Tu offres ${gift} d aux mariés. ${g.firstName} t’embrasse, et on boit à ta santé.`;
      } else {
        modifyRelation(state, g.id, p.id, 4, 2); modifyRelation(state, t.id, p.id, 3, 1);
        text = `Tu danses et tu bois aux noces ${de(g.firstName)} et ${t.firstName}.`;
      }
      p.needs.social = clamp(p.needs.social + 30, 0, 100);
      const partner = partnerAt(state, p, a.settlementId, [g.id, t.id]);
      if (partner) {
        modifyRelation(state, partner.id, p.id, 8, 3); modifyRelation(state, p.id, partner.id, 8, 3);
        text += ` ${fullName(partner)} ne te lâche pas de la soirée.`;
      }
      return done(text, MOMENTS.minutes.feast);
    }
    case 'deuil': {
      if (optionId === 'aider') {
        const gift = a.amount ?? MOMENTS.gifts.mourning;
        if (!transferMoney(state, P.c(p.id), P.c(g.id), gift)) return no(`Il te faut ${gift} d.`);
        modifyRelation(state, g.id, p.id, 14, 8);
        const ev = logEvent(state, { type: 'help', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu aides la famille de feu ${fullName(t)} (${gift} d).` });
        witnessed(state, ev, [g.id]);
        return done(`Tu laisses ${gift} d à ${g.firstName}, qui ne trouve pas ses mots.`, 30);
      }
      if (optionId === 'condoleances') {
        modifyRelation(state, g.id, p.id, 6, 3);
        return done(`Tu restes un moment auprès ${de(g.firstName)}. ${Il(g)} te remercie d’être venu${e(p)}.`, 30);
      }
      modifyRelation(state, g.id, p.id, -1, 0);
      return done(`Tu passes ton chemin.`, 0, false);
    }
    case 'requete': {
      const q = (state.quests ?? []).find(x => x.id === a.questId);
      if (!q) return no('Cette requête n’est plus d’actualité.');
      if (optionId === 'accepter') {
        const r = acceptQuest(state, q.id);
        if (!r.ok) return r;
        a.choices.push(opt.label); a.step = 'close'; a.later = undefined; a.outcome = { ok: true, text: r.message, time: state.time };
        return { ...r, message: `${r.message} Requêtes te dira où aller.` };
      }
      declineQuest(state, q.id);
      return done(`Tu déclines poliment. ${g.firstName} trouvera quelqu’un d’autre.`, 0, false);
    }
    case 'des': {
      if (optionId === 'decliner') return done(`Tu déclines. ${g.firstName} hausse les épaules et cherche un autre joueur.`, 0, false);
      const stake = optionId === 'grosse' ? MOMENTS.dice.big : MOMENTS.dice.small;
      const roll = () => randInt(state, 1, 6) + randInt(state, 1, 6) + randInt(state, 1, 6);
      let mine = roll(), theirs = roll();
      if (mine === theirs) { mine = roll(); theirs = roll(); }
      if (mine === theirs) return done(`${mine} partout, deux fois de suite : ${g.firstName} éclate de rire et reprend ses dés. Partie nulle.`, MOMENTS.minutes.dice);
      if (mine > theirs) {
        const paid = Math.min(stake, g.money);
        if (paid > 0) transferMoney(state, P.c(g.id), P.c(p.id), paid);
        if (stake === MOMENTS.dice.big && hasTrait(g, 'colerique') && chance(state, 0.5)) {
          modifyRelation(state, g.id, p.id, -10, -6);
          logEvent(state, { type: 'argument', actorId: g.id, targetId: p.id, locationId: p.locationId, importance: 2, witnesses: here,
            text: `${fullName(g)} t’accuse d’avoir triché aux dés.` });
          remember(state, a, g, -1, 'tricheur');
          return done(`Tes ${mine} contre ses ${theirs} : tu gagnes ${paid} d. ${g.firstName} renverse la table et t’accuse d’avoir triché devant tout le monde.`, MOMENTS.minutes.dice);
        }
        modifyRelation(state, g.id, p.id, -2, 0);
        return done(`Tes ${mine} contre ses ${theirs} : tu ramasses ${paid} d. ${g.firstName} grimace et réclame sa revanche pour une autre fois.`, MOMENTS.minutes.dice);
      }
      transferMoney(state, P.c(p.id), P.c(g.id), stake);
      modifyRelation(state, g.id, p.id, 3, 0);
      return done(`Ses ${theirs} contre tes ${mine} : ${g.firstName} empoche tes ${stake} d en riant.`, MOMENTS.minutes.dice, false);
    }
    case 'rixe': {
      if (optionId === 'partir') {
        modifyRelation(state, g.id, p.id, -2, 0);
        for (const w of here) if (w !== g.id) modifyRelation(state, w, p.id, -1, 0);
        return done(`Tu passes ton chemin sous les quolibets. ${g.firstName} crie victoire.`, 0, false);
      }
      if (optionId === 'apaiser' && chance(state, peaceChance(p))) {
        modifyRelation(state, g.id, p.id, 15, 5);
        gainXp(state, p, 'diplomatie', 2);
        return done(`Tu parles calmement, longtemps. ${g.firstName} finit par baisser les poings et s’en va en grommelant.`, MOMENTS.minutes.talk);
      }
      // la bagarre : à mains nues, la moitié des coups portent vraiment, et personne n'y meurt
      const me = fighterOf(p), him = fighterOf(g);
      for (const f of [me, him]) f.attack -= gearBonus(state.characters[f.id]).attack; // à mains nues : pas d'armes
      const r = autoBattle(state, [me], [him], 4);
      const lost = (c: Character, f: typeof me) => Math.round((c.health - f.hp) / 2);
      const myLoss = lost(p, me), hisLoss = lost(g, him);
      p.health = Math.max(15, p.health - myLoss);
      g.health = Math.max(15, g.health - hisLoss);
      gainXp(state, p, 'combat', 2);
      const won = r.winner === 'a' || (r.winner === 'none' && hisLoss > myLoss);
      const opened = optionId === 'apaiser' ? `Tes mots ne servent à rien : ${g.firstName} frappe le premier. ` : '';
      logEvent(state, { type: 'argument', actorId: g.id, targetId: p.id, locationId: p.locationId, importance: 2, witnesses: here,
        text: won ? `Tu rosses ${fullName(g)}, qui t’avait provoqué${e(p)}.` : `${fullName(g)} te rosse devant tout le monde.` });
      if (won) {
        modifyRelation(state, g.id, p.id, -3, 6);
        remember(state, a, g, -1, 'rosse');
        for (const w of here) if (w !== g.id) modifyRelation(state, w, p.id, 1, 2);
        return done(`${opened}Les coups pleuvent. ${g.firstName} finit au sol, et les badauds t’applaudissent (santé −${myLoss}).`, MOMENTS.minutes.brawl);
      }
      modifyRelation(state, g.id, p.id, 5, 0);
      return done(`${opened}Les coups pleuvent, et ${g.firstName} a le dessus. Tu te relèves en crachant du sang (santé −${myLoss}).`, MOMENTS.minutes.brawl, false);
    }
    case 'salaire': {
      const b = state.businesses[a.businessId ?? ''];
      if (optionId === 'payer') {
        const due = g.unpaidWages;
        if (!transferMoney(state, P.c(p.id), P.c(g.id), due)) return no(`Il te faut ${due} d.`);
        g.unpaidWages = 0;
        modifyRelation(state, g.id, p.id, 8, 10);
        return done(`Tu verses ${due} d à ${g.firstName}, qui retourne au travail.`, MOMENTS.minutes.short);
      }
      if (optionId === 'promettre') {
        modifyRelation(state, g.id, p.id, -3, -6);
        return done(`${g.firstName} repart sans un mot. ${Il(g)} attendra, pour l’instant.`, MOMENTS.minutes.short, false);
      }
      if (optionId === 'renvoyer') {
        fireEmployee(state, b, g, 'la caisse ne permet plus de payer');
        return done(`Tu renvoies ${g.firstName}. ${Il(g)} part sans ses gages, et sans te saluer.`, MOMENTS.minutes.short, false);
      }
      if (optionId === 'donner') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), MOMENTS.gifts.alms)) return no(`Il te faut ${MOMENTS.gifts.alms} d.`);
        modifyRelation(state, g.id, p.id, 6, 4);
        return done(`Tu donnes ${MOMENTS.gifts.alms} d à ${g.firstName}, de quoi manger quelques jours.`, MOMENTS.minutes.short);
      }
      if (optionId === 'plaider') {
        gainXp(state, p, 'diplomatie', 1);
        if (!chance(state, pleaChance(p, t))) {
          modifyRelation(state, t.id, p.id, -6, -3); modifyRelation(state, g.id, p.id, 3, 2);
          return done(`${t.firstName} t’écoute à peine : « Mêle-toi de tes affaires. » ${g.firstName} te remercie quand même d’avoir essayé.`, MOMENTS.minutes.talk, false);
        }
        const paid = Math.min(t.money, g.unpaidWages);
        if (paid <= 0) {
          modifyRelation(state, g.id, p.id, 4, 3);
          return done(`${t.firstName} retourne ses poches devant toi : pas un denier. « Dès que la caisse se remplit, ${g.firstName} sera payé${e(g)} le premier. »`, MOMENTS.minutes.talk, false);
        }
        transferMoney(state, P.c(t.id), P.c(g.id), paid);
        g.unpaidWages -= paid;
        modifyRelation(state, g.id, p.id, 10, 6); modifyRelation(state, t.id, p.id, -2, 1);
        const ev = logEvent(state, { type: 'help', actorId: p.id, targetId: g.id, businessId: b?.id, locationId: p.locationId, importance: 2, witnesses: [...here, g.id, t.id],
          text: `Tu obtiens ${de(fullName(t))} qu’${il(t)} paie ${paid} d de gages à ${fullName(g)}.` });
        witnessed(state, ev, [g.id, t.id]);
        return done(`${t.firstName} grommelle, puis sort ${paid} d de sa bourse pour ${g.firstName}${g.unpaidWages > 0 ? ` (il lui en doit encore ${g.unpaidWages})` : ''}.`, MOMENTS.minutes.talk);
      }
      if (optionId === 'avancer') {
        const advance = Math.min(MOMENTS.wageAdvanceMax, g.unpaidWages);
        const loan = createLoan(state, p, g, { ok: true, amount: advance, weeklyRate: 0, weeks: 2, totalDue: advance, installment: Math.ceil(advance / 2) }, 'en attendant ses gages', here);
        if (!loan) return no(`Il te faut ${advance} d.`);
        modifyRelation(state, g.id, p.id, 8, 6);
        return done(`Tu avances ${advance} d à ${g.firstName}, qui te les rendra en deux semaines.`, MOMENTS.minutes.short);
      }
      return done(`Tu ne t’en mêles pas.`, 0, false);
    }
    case 'renvoi': {
      if (optionId === 'embaucher') {
        const b = myOpening(state, p, a.settlementId);
        if (!b) return no('Ton atelier ne peut plus prendre personne.');
        if (b.maxWorkers <= b.employees.length) b.maxWorkers = b.employees.length + 1;
        const hired = hireBest(state, b, [g]);
        if (!hired) return no(`${g.firstName} ne peut pas entrer ${aLieu(b.name)}.`);
        modifyRelation(state, g.id, p.id, 14, 10);
        return done(`${g.firstName} entre ${aLieu(b.name)} dès demain, à ${b.wage} d de l’heure. ${Il(g)} ne l’oubliera pas.`, MOMENTS.minutes.short);
      }
      if (optionId === 'recommander') {
        const b = myRecommendation(state, p, a.settlementId);
        if (!b) return no('On n’embauche plus.');
        const boss = state.characters[b.ownerId!];
        if (chance(state, recChance(state, p, b)) && hireBest(state, b, [g])) {
          modifyRelation(state, g.id, p.id, 12, 8);
          return done(`${boss.firstName} prend ${g.firstName} ${aLieu(b.name)} sur ta parole. Vous voilà compagnons d’atelier.`, MOMENTS.minutes.talk);
        }
        modifyRelation(state, g.id, p.id, 4, 2);
        return done(`${boss.firstName} secoue la tête : « Pas en ce moment. » ${g.firstName} te remercie d’avoir essayé.`, MOMENTS.minutes.talk, false);
      }
      if (optionId === 'donner') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), MOMENTS.gifts.alms)) return no(`Il te faut ${MOMENTS.gifts.alms} d.`);
        modifyRelation(state, g.id, p.id, 6, 4);
        return done(`Tu donnes ${MOMENTS.gifts.alms} d à ${g.firstName} pour tenir jusqu’à sa prochaine place.`, MOMENTS.minutes.short);
      }
      return done(`Tu souhaites bonne chance à ${g.firstName}.`, 0, false);
    }
    case 'malade': {
      if (optionId === 'veiller') {
        g.sick = Math.max(1, Math.round(g.sick * (1 - MOMENTS.sickbed.relief)));
        modifyRelation(state, g.id, p.id, 12, 8);
        let caught = '';
        if (p.sick <= 0 && chance(state, MOMENTS.sickbed.contagion * (p.perks?.includes('robuste') ? 0.5 : 1))) {
          p.sick = randInt(state, 18, 40);
          logEvent(state, { type: 'sickness', actorId: p.id, importance: 3, locationId: p.locationId, witnesses: [],
            text: `Tu as pris la fièvre au chevet ${deNom(g)}.` });
          caught = ' Au matin, tu frissonnes : tu as pris sa fièvre.';
        }
        return done(`Tu passes la soirée au chevet ${de(g.firstName)}, à changer les linges et à lui faire boire du bouillon.${caught}`, MOMENTS.minutes.feast, !caught);
      }
      if (optionId === 'pain') {
        if (!transferItem(state, P.c(p.id), P.c(g.id), 'bread', 1)) return no('Tu n’as pas de pain sur toi.');
        modifyRelation(state, g.id, p.id, 8, 4);
        return done(`Tu laisses une miche au chevet ${de(g.firstName)}.`, MOMENTS.minutes.short);
      }
      return done(`Tu gardes tes distances.`, 0, false);
    }
    case 'fete': {
      const { season, year } = feastTurn(a.createdTime);
      if (optionId === 'rentrer') return done(ofYear(FEAST.home[season], year), 0, false);
      const tavern = state.businesses[a.businessId ?? ''];
      if (tavern && p.locationId !== tavern.locationId) { const r = moveTo(state, tavern.locationId); if (!r.ok) return r; }
      p.needs.social = clamp(p.needs.social + 30, 0, 100);
      const crowd = charactersAt(state, p.locationId).map(c => c.id);
      if (optionId === 'tournee' && tavern) {
        const round = roundCost(state, tavern);
        if (!round.n || !transferMoney(state, P.c(p.id), P.b(tavern.id), round.cost)) return no(`Il te faut ${round.cost} d.`);
        // la bière de la tournée est bue, et comptée comme telle (comme au comptoir, npc.ts) : sans quoi le bilan matière
        // du monde perdait ces chopes (story 020)
        const drunk = Math.min(round.n, qty(tavern.stock, 'ale'));
        addItem(tavern.stock, 'ale', -drunk);
        addItem(state.ledger.consumed, 'ale', drunk);
        for (const c of crowd) modifyRelation(state, c, p.id, 3, 1);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: crowd,
          text: `Tu paies une tournée ${aLieu(tavern.name)} pour la fête.` });
        witnessed(state, ev, []);
        return done(`Tu paies ${round.n} chope${round.n > 1 ? 's' : ''} (${round.cost} d). ${crowd.length > 1 ? 'Toute la salle' : g.sex === 'F' ? 'La tavernière' : 'Le tavernier'} boit à ta santé, et ${ofYear(FEAST.cheers[season], year)}.`, MOMENTS.minutes.feast);
      }
      for (const c of crowd.slice(0, 4)) modifyRelation(state, c, p.id, 2, 0);
      const partner = partnerAt(state, p, a.settlementId, [g.id]);
      if (partner) { modifyRelation(state, partner.id, p.id, 6, 2); modifyRelation(state, p.id, partner.id, 6, 2); }
      return done(`Tu danses et tu chantes ${ofYear(FEAST.dance[season], year)} jusqu’à la nuit${partner ? `, et ${fullName(partner)} danse surtout avec toi` : ''}.`, MOMENTS.minutes.feast);
    }
    case 'invitation': {
      if (optionId === 'decliner') return done(`Tu remercies ${g.firstName} : pas ce soir. ${Il(g)} hausse les épaules et s’en va boire sans toi.`, 0, false);
      const tavern = state.businesses[a.businessId ?? ''];
      if (!tavern || qty(tavern.stock, 'ale') < 2) return no('L’auberge n’a plus de bière.');
      const price = alePrice(state, tavern), treat = optionId === 'payer';
      if (p.money < (treat ? 2 : 1) * price) return no(`Il te faut ${(treat ? 2 : 1) * price} d.`);
      if (p.locationId !== tavern.locationId) { const r = moveTo(state, tavern.locationId); if (!r.ok) return r; }
      // deux chopes bues, payées au comptoir (comme une tournée, story 020) : rien n'est créé de rien
      transferMoney(state, P.c(p.id), P.b(tavern.id), treat ? 2 * price : price);
      if (!treat) transferMoney(state, P.c(g.id), P.b(tavern.id), price);
      addItem(tavern.stock, 'ale', -2);
      addItem(state.ledger.consumed, 'ale', 2);
      const I = MOMENTS.invite;
      // il passe l'heure à l'auberge avec toi (playtest du 19/12, C1 : on trinquait avec un ami resté ailleurs)
      keepCompany(state, g, tavern.locationId, `Trinque avec ${p.firstName} ${aLieu(tavern.name)}`, I.minutes, tavern.id);
      p.needs.social = clamp(p.needs.social + I.social, 0, 100);
      modifyRelation(state, g.id, p.id, treat ? I.treat : I.cheers, treat ? I.treatTrust : I.trust);
      modifyRelation(state, p.id, g.id, I.cheers, I.trust);
      return done(treat
        ? `Tu paies les deux chopes. ${g.firstName} lève la sienne : « À toi, ${p.firstName} ! La prochaine est pour moi. »`
        : `Vous trinquez ${aLieu(tavern.name)}. ${g.firstName} te raconte sa semaine, tu lui racontes la tienne ; l’heure passe vite.`, I.minutes);
    }
    case 'lecon': {
      if (optionId === 'decliner') return done(`Tu remercies ${g.firstName} : une autre fois.`, 0, false);
      const k = lessonSkill(g, p);
      if (!k) return no('Ce choix n’existe pas.');
      const L = MOMENTS.lesson, name = SKILL_NAMES[k].toLowerCase();
      gainXp(state, p, k, L.xp);
      if (optionId === 'echanger') {
        const back = lessonSkill(p, g, L.teachGap, k);
        if (!back) return no('Tu n’as rien à lui apprendre en retour.');
        gainXp(state, g, back, L.xp);
        modifyRelation(state, g.id, p.id, L.swapAffinity, L.swapTrust);
        return done(`Tu apprends ${de(g.firstName)} en ${name}, et ${il(g)} apprend de toi en ${SKILL_NAMES[back].toLowerCase()} : trois heures passent sans qu’on les voie.`, L.swapMinutes);
      }
      return done(`${g.firstName} te montre ses gestes deux heures durant et reprend tes erreurs sans se moquer. Tu y vois plus clair en ${name}.`, L.minutes);
    }
    case 'commande': {
      const w = state.businesses[a.businessId ?? ''];
      if (optionId === 'refuser') {
        modifyRelation(state, g.id, p.id, -1, 0);
        return done(`Tu n’as pas le temps. ${g.firstName} ira voir ailleurs.`, 0, false);
      }
      const ware = w && orderWare(w);
      if (!w || !ware) return no(`${w ? LeLieu(w.name) : 'L’atelier'} n’a plus de quoi te servir.`);
      const price = askPrice(state, w, ware.item), total = ware.n * price, tip = orderTip(total);
      const what = amount(ware.item, ware.n);
      if (optionId === 'comptoir') {
        if (!trade(state, P.c(g.id), P.b(w.id), ware.item, ware.n, price)) return no(`${g.firstName} n’a plus de quoi payer.`);
        modifyRelation(state, g.id, p.id, MOMENTS.order.quick, 1);
        return done(`Tu sers ${g.firstName} au comptoir : ${what}, ${total} d à la caisse. ${Il(g)} repart content${e(g)}.`, MOMENTS.minutes.short);
      }
      // la carte se referme avant le travail : les heures qui passent ne doivent pas la retirer en chemin
      if (g.money < total + tip) return no(`${g.firstName} n’a plus de quoi payer.`);
      a.step = 'close';
      let walk = 0;
      if (p.locationId !== w.locationId) {
        const r = moveTo(state, w.locationId);
        if (!r.ok) { a.step = 'offre'; return r; }
        walk = r.minutes;
      }
      const chk = canWork(state, w, p);
      if (!chk.ok || chk.maxHours < MOMENTS.order.hours) { a.step = 'offre'; return no(chk.reason ?? 'La journée de travail touche à sa fin.'); }
      // il paie l'ouvrage avant que tu t'y mettes : les pièces sortent du stock, l'argent va à la caisse, ta part à toi
      if (!trade(state, P.c(g.id), P.b(w.id), ware.item, ware.n, price)) { a.step = 'offre'; return no(`${g.firstName} n’a plus de quoi payer.`); }
      transferMoney(state, P.c(g.id), P.c(p.id), tip);
      const r = work(state, w.id, MOMENTS.order.hours);
      modifyRelation(state, g.id, p.id, MOMENTS.order.careful, MOMENTS.order.carefulTrust);
      if (w.ownerId && w.ownerId !== p.id) modifyRelation(state, w.ownerId, p.id, MOMENTS.order.boss, MOMENTS.order.boss);
      const res = done(`${r.ok ? `${r.message} ` : ''}${g.firstName} emporte ${what} et te glisse ${tip} d : « Je savais que je pouvais compter sur toi. »`, 0);
      return { ...res, minutes: walk + (r.ok ? r.minutes : 0) };
    }
    case 'apprenti': {
      if (optionId === 'refuser') return done(g.id === t.id ? `Pas aujourd’hui. ${t.firstName} repart, un peu déçu${e(t)}.` : `Pas aujourd’hui. ${g.firstName} repart avec ${t.firstName}.`, 0, false);
      const w = state.businesses[a.businessId ?? ''];
      if (!w || !t?.alive) return no('Ce choix n’existe pas.');
      const A = MOMENTS.apprentice, k = WORK_SKILL[w.kind], name = SKILL_NAMES[k].toLowerCase();
      if (optionId === 'montrer') {
        gainXp(state, t, k, A.showXp);
        modifyRelation(state, t.id, p.id, 3, 1);
        return done(`Une heure durant, tu montres tes gestes à ${t.firstName}, qui ouvre de grands yeux. ${Il(t)} en sait un peu plus en ${name}.`, 60);
      }
      a.step = 'close';
      let walk = 0;
      if (p.locationId !== w.locationId) {
        const r = moveTo(state, w.locationId);
        if (!r.ok) { a.step = 'offre'; return r; }
        walk = r.minutes;
      }
      const chk = canWork(state, w, p);
      if (!chk.ok || chk.maxHours < A.hours) { a.step = 'offre'; return no(chk.reason ?? 'La journée de travail touche à sa fin.'); }
      // il reste à tes côtés le temps du travail, puis rentre
      keepCompany(state, t, w.locationId, `Apprend le métier avec ${p.firstName} ${aLieu(w.name)}`, A.hours * 60, w.id);
      const r = work(state, w.id, A.hours);
      if (!r.ok) { a.step = 'offre'; return r; }
      gainXp(state, t, k, A.xp);
      gainXp(state, p, 'gestion', A.teachXp);
      modifyRelation(state, t.id, p.id, A.youthAffinity, 3);
      if (g.id !== t.id) modifyRelation(state, g.id, p.id, A.parentThanks, 3);
      const res = done(`${r.message} ${t.firstName} ne te quitte pas d’une semelle, pose mille questions et finit par tenir l’ouvrage presque seul${e(t)}.`, 0);
      return { ...res, minutes: walk + r.minutes };
    }
    case 'froid': {
      const { wood, coins } = MOMENTS.cold;
      if (optionId === 'bois') {
        let how: string;
        if (qty(p.inventory, 'wood') >= wood) {
          if (!transferItem(state, P.c(p.id), P.c(g.id), 'wood', wood)) return no('Tu n’as pas assez de bois.');
          how = `Tu portes ${NUMBERS[wood]} fagots chez ${g.firstName}`;
        } else {
          // tu les achètes au vendeur le moins cher, qui les lui porte : ton argent passe au vendeur, son bois au voisin
          const shop = woodShop(state, p);
          if (!shop) return no('Personne ne vend de bois en ce moment.');
          if (!trade(state, P.c(p.id), P.b(shop.b.id), 'wood', wood, shop.price)) return no(`Il te faut ${wood * shop.price} d.`);
          transferItem(state, P.c(p.id), P.c(g.id), 'wood', wood);
          how = `Tu achètes ${NUMBERS[wood]} fagots ${aLieu(shop.b.name)} et tu les portes chez ${g.firstName}`;
        }
        modifyRelation(state, g.id, p.id, 12, 8);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu portes du bois à ${fullName(g)}, qui grelottait sans feu.` });
        witnessed(state, ev, [g.id]);
        return done(`${how}. Bientôt, une flamme danse dans l’âtre, et ${il(g)} te remercie en claquant des dents.`, MOMENTS.minutes.talk);
      }
      if (optionId === 'pieces') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), coins)) return no(`Il te faut ${coins} d.`);
        modifyRelation(state, g.id, p.id, 8, 5);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu donnes ${coins} d à ${fullName(g)} pour se chauffer.` });
        witnessed(state, ev, [g.id]);
        return done(`Tu glisses ${coins} d dans la main ${de(g.firstName)}. « Ce soir, il y aura du feu. »`, MOMENTS.minutes.short);
      }
      modifyRelation(state, g.id, p.id, -2, 0);
      return done(`Tu passes ton chemin. Ce soir encore, pas de fumée chez ${g.firstName}.`, 0, false);
    }
    case 'incendie': {
      const b = state.businesses[a.businessId ?? ''];
      const { hours, coins, energy } = MOMENTS.fire;
      if (optionId === 'deblayer') {
        if (p.locationId !== b.locationId) { const r = moveTo(state, b.locationId); if (!r.ok) return r; }
        // les voisins qui déblaient avec toi te voient à l'œuvre
        const crowd = [...new Set([...charactersAt(state, b.locationId).map(c => c.id), g.id])].filter(id => id !== p.id);
        p.needs.energy = clamp(p.needs.energy - energy, 0, 100);
        modifyRelation(state, g.id, p.id, 12, 10);
        const ev = logEvent(state, { type: 'help', actorId: p.id, targetId: g.id, businessId: b.id, locationId: b.locationId, importance: 2, witnesses: crowd,
          text: `Tu aides ${fullName(g)} à déblayer ${leLieu(b.name)} après l’incendie.` });
        witnessed(state, ev, [g.id]);
        // le texte dit qui t'a vu : personne d'autre que le patron, un voisin, ou plusieurs (playtest du 13 décembre)
        const others = crowd.filter(id => id !== g.id).map(id => state.characters[id]);
        const seen = others.length === 0 ? '' : others.length === 1 ? ` ; ${fullName(others[0])} t’a vu${e(p)} à l’œuvre` : ` ; ${NUMBERS[others.length] ?? others.length} voisins t’ont vu${e(p)} à l’œuvre`;
        return done(others.length
          ? `Tu passes ${NUMBERS[hours]} heures à sortir les gravats et à faire la chaîne avec les voisins. ${g.firstName} te serre la main sans un mot${seen}.`
          : `Tu passes ${NUMBERS[hours]} heures à sortir les gravats aux côtés ${de(g.firstName)}, qui te serre la main sans un mot.`, hours * 60);
      }
      if (optionId === 'donner') {
        if (!transferMoney(state, P.c(p.id), P.b(b.id), coins)) return no(`Il te faut ${coins} d.`);
        modifyRelation(state, g.id, p.id, 10, 8);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, businessId: b.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu donnes ${coins} d pour rebâtir ${leLieu(b.name)}.` });
        witnessed(state, ev, [g.id]);
        return done(`Tu laisses ${coins} d à ${g.firstName} pour rebâtir ${leLieu(b.name)}. ${Il(g)} ne trouve pas ses mots.`, MOMENTS.minutes.short);
      }
      modifyRelation(state, g.id, p.id, -1, 0);
      return done(`Tu passes ton chemin. Les voisins se débrouilleront sans toi.`, 0, false);
    }
    case 'champs': {
      const b = state.businesses[a.businessId ?? ''];
      if (optionId === 'refuser') {
        modifyRelation(state, g.id, p.id, -1, 0);
        return done(`Tu as d’autres chats à fouetter. ${g.firstName} trouvera d’autres bras.`, 0, false);
      }
      const harvest = fieldIncident(state, a.settlementId, today(state))?.kind === 'recolte';
      // la carte se referme avant le travail : les heures qui passent ne doivent pas la retirer en chemin
      a.step = 'close';
      let walk = 0;
      if (p.locationId !== b.locationId) {
        const r = moveTo(state, b.locationId);
        if (!r.ok) { a.step = 'offre'; return r; }
        walk = r.minutes;
      }
      const r = work(state, b.id, MOMENTS.fields.hours);
      if (!r.ok) { a.step = 'offre'; return r; }
      modifyRelation(state, g.id, p.id, 6, 4);
      let extra = '';
      if (harvest) {
        // une belle récolte : le fermier ajoute du grain de son grenier (s'il lui en reste)
        const n = Math.min(MOMENTS.fields.harvestGift, qty(b.stock, 'grain'));
        if (n > 0 && transferItem(state, P.b(b.id), P.c(p.id), 'grain', n)) extra = ` ${g.firstName} y ajoute ${NUMBERS[n]} ${n > 1 ? ITEMS.grain.plural : ITEMS.grain.name} de son grenier.`;
      }
      const res = done(`${r.message}${extra} ${g.firstName} te remercie : « Sans toi, ${harvest ? 'la moitié des gerbes serait restée aux champs' : 'les blés auraient séché sur pied'}. »`, 0);
      return { ...res, minutes: walk + r.minutes };
    }
    case 'racket': {
      const b = state.businesses[a.businessId ?? ''];
      const amount = a.amount ?? 0;
      const gang = gangOf(state, t);
      if (optionId === 'plainte') {
        const before = wantedFor(state, t.id);
        const w = addWanted(state, t.id, a.settlementId, 'racket', MOMENTS.racket.bounty);
        if (!w) return no('Personne ici pour recevoir ta plainte.');
        modifyRelation(state, g.id, p.id, 8, 10);
        modifyRelation(state, t.id, p.id, -30, -40);
        const ev = logEvent(state, { type: 'help', actorId: p.id, targetId: g.id, businessId: b?.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu portes plainte contre ${fullName(t)}, qui rançonne ${b ? leLieu(b.name) : fullName(g)}.`, data: against(t, gang) });
        witnessed(state, ev, [g.id, t.id]); // la bande, elle, le prend mal (`against`)
        // le chef saura qui l'a dénoncé : la menace court jusqu'à ce qu'il se venge, ou que la plainte soit trop vieille
        endThreat(state, t.id, p.id);
        ((state.momentMemo ??= { kinds: {}, npcs: {} }).threats ??= []).push({ npcId: t.id, playerId: p.id, day: today(state), settlementId: a.settlementId, ownerId: g.id, gangId: gang?.id });
        const notice = before ? `La prime sur sa tête monte à ${w.bounty} d.` : `Un avis de recherche est cloué sur la place : ${w.bounty} d de prime.`;
        return done(`Tu portes plainte contre ${fullName(t)}. ${notice} ${g.firstName} te serre le bras : « Que Dieu te garde. » ${t.firstName}, ${lui(t)}, ne l’oubliera pas.`, MOMENTS.minutes.talk);
      }
      if (optionId === 'rendre') {
        if (!transferMoney(state, P.c(p.id), P.c(g.id), amount)) return no(`Il te faut ${amount} d.`);
        modifyRelation(state, g.id, p.id, 10, 8);
        const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: g.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu rends à ${fullName(g)} les ${amount} d ${que(fullName(t))} lui avait extorqués.`, data: against(t, gang) });
        witnessed(state, ev, [g.id]);
        return done(`Tu glisses ${amount} d dans la main ${de(g.firstName)}. « Tu n’étais pas obligé${e(p)}… » ${Il(g)} détourne les yeux, ému${e(g)}.`, MOMENTS.minutes.short);
      }
      modifyRelation(state, g.id, p.id, -2, 0);
      return done(`Tu baisses les yeux. ${g.firstName} soupire : « Je comprends. Personne ne veut d’ennuis avec ${gang ? leLieu(gang.name) : t.firstName}. »`, 0, false);
    }
    case 'represailles': {
      const threat = threatOf(state, g.id, p.id);
      const gang = gangOf(state, g, threat?.gangId);
      const crony = cronyOf(state, gang, g);
      const purse = gang ? P.o(gang.id) : P.c(g.id);
      if (optionId === 'payer') {
        const { peace } = MOMENTS.racket;
        if (!transferMoney(state, P.c(p.id), purse, peace)) return no(`Il te faut ${peace} d.`);
        modifyRelation(state, g.id, p.id, 10, 5);
        endThreat(state, g.id, p.id);
        return done(`Tu lâches ${peace} d. ${g.firstName} les fait sauter dans sa main : « Voilà qui est raisonnable. Tâche de t’en souvenir. »`, MOMENTS.minutes.short, false);
      }
      if (optionId === 'fuir') {
        for (const w of here) if (w !== g.id) modifyRelation(state, w, p.id, -1, 0);
        endThreat(state, g.id, p.id);
        return done(`Tu tournes les talons et tu détales sous ${crony ? 'leurs' : 'ses'} rires.`, 0, false);
      }
      // faire front : seul à seul et à mains nues, comme une provocation ; personne n'y meurt
      const me = fighterOf(p), him = fighterOf(g);
      for (const f of [me, him]) f.attack -= gearBonus(state.characters[f.id]).attack;
      const r = autoBattle(state, [me], [him], 4);
      const lost = (c: Character, f: typeof me) => Math.round((c.health - f.hp) / 2);
      const myLoss = lost(p, me), hisLoss = lost(g, him);
      p.health = Math.max(15, p.health - myLoss);
      g.health = Math.max(15, g.health - hisLoss);
      gainXp(state, p, 'combat', 2);
      endThreat(state, g.id, p.id);
      const won = r.winner === 'a' || (r.winner === 'none' && hisLoss > myLoss);
      if (won) {
        modifyRelation(state, g.id, p.id, -5, 6);
        for (const w of here) if (w !== g.id) modifyRelation(state, w, p.id, 1, 2);
        logEvent(state, { type: 'argument', actorId: g.id, targetId: p.id, locationId: p.locationId, importance: 2, witnesses: here,
          text: `Tu rosses ${fullName(g)}, venu${e(g)} se venger d’une plainte.` });
        return done(`Les coups pleuvent. ${g.firstName} finit au sol${crony ? `, et ${crony.firstName} l’emmène en jurant` : ''}. ${gang ? `${cap(leLieu(gang.name))} te laisseront` : `${Il(g)} te laissera`} tranquille (santé −${myLoss}).`, MOMENTS.minutes.brawl);
      }
      const robbed = Math.min(MOMENTS.racket.robMax, p.money);
      if (robbed > 0) transferMoney(state, P.c(p.id), purse, robbed);
      logEvent(state, { type: 'argument', actorId: g.id, targetId: p.id, locationId: p.locationId, importance: 2, witnesses: here,
        text: `${fullName(g)} te rosse${robbed ? ` et te prend ${robbed} d` : ''}.` });
      return done(`Les coups pleuvent, et ${g.firstName} a le dessus. ${Il(g)} te laisse dans la boue${robbed ? `, ta bourse allégée de ${robbed} d` : ''} : « La prochaine fois, tiens ta langue. » (santé −${myLoss})`, MOMENTS.minutes.brawl, false);
    }
    case 'cession': {
      const b = state.businesses[a.businessId ?? ''], price = a.amount ?? 0;
      if (optionId === 'refuser') {
        return done(`Tu déclines. ${g.firstName} cherchera un autre acheteur.`, 0, false);
      }
      if (!transferMoney(state, P.c(p.id), P.c(g.id), price)) return no(`Il te faut ${price} d.`);
      transferBusiness(state, b, p, g);
      logEvent(state, { type: 'sale', actorId: p.id, targetId: g.id, businessId: b.id, locationId: b.locationId, importance: 3,
        text: `${fullName(g)} vend ${leLieu(b.name)} à ${fullName(p)} pour ${price} d.`,
        witnesses: residents(state, a.settlementId).map(c => c.id) });
      chronicle(state, `${fullName(p)} rachète ${leLieu(b.name)} à ${fullName(g)}.`);
      return done(`Marché conclu : ${g.firstName} te remet les clés ${deLieu(b.name)} (${price} d). Un contremaître ${pro(b.name)} fera tourner ; l’onglet Biens te ${pro(b.name)} montre.`, 30);
    }
  }
  return no('Ce choix n’existe pas.');
}

/** « de Jeanne Moreau », « d’Odon Ferrand » : le complément de nom d'une personne. */
function deNom(c: Character): string {
  return de(fullName(c));
}

// ── Journal ──────────────────────────────────────────────────

/** Le titre et l'état d'une petite affaire, pour le Journal. */
export function momentJournal(state: GameState, a: Affair): { title: string; status: string; hint?: string; done: boolean; later?: boolean; goId?: string } {
  const g = state.characters[a.giverId];
  const name = MOMENT_NAMES[a.kind as MomentKind];
  const title = `${name} — ${g ? fullName(g) : '…'}`;
  if (a.step === 'offre') {
    return { title, status: `${g?.firstName ?? '…'} attend ta réponse`, hint: `À trancher ${byDay(state, toDate(a.deadline).day)}, à ${state.settlements[a.settlementId].name}.`, done: false, later: a.later };
  }
  return { title, status: a.choices.length ? `Choix : ${a.choices[a.choices.length - 1]}` : 'Laissée passer', hint: a.outcome?.text, done: true };
}

