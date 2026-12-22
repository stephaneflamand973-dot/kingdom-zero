// ─────────────────────────────────────────────────────────────
// Les complots de la cour (story 039) : une maison qui hait le roi rassemble des alliés en secret et, six semaines plus
// tard, tente de le déposer par la force. Roi, le joueur entend des murmures, enquête, gagne ou confond le chef, double
// sa garde, puis juge les vaincus. Bien vu d'un seigneur (ou seigneur lui-même), il peut être du complot, le trahir ou
// s'en tenir à l'écart. Seigneur d'une maison qui tient une terre, il peut ourdir le sien et prendre la couronne.
// Tout se joue sur les cartes de décision (affaires.ts les montre). Les tirages viennent de la graine et du jour, jamais
// du hasard du monde ; un complot où le joueur n'est pour rien ne change que la couronne et la chronique.
// Fiche : design/gdd/complots.md.
// ─────────────────────────────────────────────────────────────
import type { DecisionCard } from './affaires';
import { fighterOf, strength } from './combat';
import { electorHouses, king, leRoi, LeRoi, bailliMot, playerIsKing, preference, seizeThrone, shiftRelation } from './couronne';
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { aLieu, deLieu, leLieu, LeLieu } from './grammaire';
import { addWanted } from './justice';
import { finish, guard } from './kernel';
import { landsOf, militaryStrength } from './nobility';
import { joinOrg, lordOf } from './orgs';
import { getRelation, modifyRelation } from './social';
import { MIN_PER_DAY, toDate } from './time';
import type { ActionResult, Character, CrownPlot, GameState, Organization, PlotCardKind } from './types';
import { aliveCharacters, clamp, de, fullName, hasTrait, manorOf, player, settlementIdOf } from './util';
import { retinue } from './warband';

/** Réglages des complots. */
export const COMPLOT = {
  /** Du serment au coup de force, en semaines ; le joueur décide aux semaines 1, 3 et 5. */
  weeks: 6,
  /** Un roi règne au moins ce nombre de jours avant qu'on complote contre lui. */
  graceDays: 56,
  /** Jours entre la fin d'un complot et le suivant (les maisons, puis le joueur). */
  cooldownDays: 224, playerCooldownDays: 112,
  /** Rancune (estime perdue envers le roi, plus le caractère) à partir de laquelle un seigneur complote. */
  grudge: 40, temper: 10,
  /** Un chef dont la rancune retombe sous ce seuil renonce. */
  forgive: 15,
  /** Chance par semaine qu'une rancune devienne un complot. */
  birth: 0.15,
  /** Une maison se joint au complot si elle préfère le chef au roi de ce nombre de points. */
  joinGap: 10,
  /** Forces : base d'une maison (au-delà de sa garnison) ; part que prête une maison loyale au roi, et l'estime qu'il faut. */
  baseForce: 20, loyalShare: 0.5, loyalEsteem: 25,
  /** Les gardes du trône : ils se battent pour celui qui règne, quel qu'il soit. */
  crownGuard: 15,
  /** Le complot s'évente : chance de base par semaine, ajout par ralliement réussi, par ralliement manqué. */
  leak: 0.05, leakRally: 0.02, leakFail: 0.06,
  /** Roi : enquêter (coût, chance de base), festin (coût, estime), garde (coût, forces), gagner le chef (coût), l'accuser (chance de base). */
  probeCost: 40, probeBase: 0.4, feastCost: 60, feastEsteem: 15, guardCost: 60, guardForce: 30, goldCost: 100, accuseBase: 0.25,
  /** Conjuré : louer des épées (coût, forces). */
  swordCost: 100, swordForce: 20,
  /** Un seigneur qui estime au moins autant le joueur lui propose d'en être. */
  trust: 15,
  /** Dénoncer : récompense du roi, son estime, la haine des conjurés. */
  reward: 100, rewardEsteem: 20, traitorHate: -40,
  /** Après un coup réussi : part du joueur qui a marché, estime du nouveau roi. */
  spoils: 100, spoilsEsteem: 25,
  /** Prime sur la tête d'un conjuré vaincu, santé perdue par celui qui a marché en vain. */
  bounty: 80, wound: 20,
  /** Jugement : grâce (estime gagnée), amende (part du trésor, plafond, estime), confiscation (estime perdue chez tous). */
  mercy: 40, fineShare: 0.3, fineCap: 250, fineEsteem: -10, seizeEsteem: -10,
  /** Un jugement qui n'est pas rendu dans ce délai (jours) ne l'est plus. */
  judgeDays: 14,
  /** Celui qui a pris la couronne par la force remet son règne au vote après ce nombre de jours (quatre ans). */
  usurperDays: 448,
  /** Minutes : ourdir un complot, rallier un seigneur en personne, une décision à la cour. */
  minutes: { start: 60, rally: 60, court: 30 },
  /** Rallier un seigneur soi-même vaut mieux qu'un émissaire ; une fois par semaine et par seigneur. */
  inPerson: 0.15, rallyEveryDays: 7,
} as const;

/** L'identifiant de la carte du complot (il n'y en a qu'un à la fois). */
export const PLOT_CARD = 'complot';

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const day = (state: GameState): number => toDate(state.time).day;
const pct = (x: number): string => `${Math.round(x * 100)} %`;
const il = (c: Character) => (c.sex === 'F' ? 'elle' : 'il');
const Il = (c: Character) => (c.sex === 'F' ? 'Elle' : 'Il');
const e = (c: Character) => (c.sex === 'F' ? 'e' : '');
const contre = (c: Character) => `contre ${leRoi(c)}`;

/** Tirage propre aux complots : il ne dépend que de la graine, du jour et d'un numéro (rejouer ne change rien). */
function roll(state: GameState, salt: number): number {
  let t = (state.seed ^ Math.imul(day(state) + 11, 0x9e3779b1) ^ Math.imul(salt + 391, 0x85ebca6b)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ── Rancunes et forces ──────────────────────────────────────

/** La rancune d'une maison envers le roi : l'estime perdue, plus le caractère de son seigneur. */
export function grudgeOf(state: GameState, h: Organization): number {
  const k = king(state), royal = state.crown?.houseId ? state.orgs[state.crown.houseId] : undefined;
  const lord = lordOf(state, h);
  if (!k || !royal || !lord || h.id === royal.id) return 0;
  const temper = ['ambitieux', 'colerique', 'rancunier'].filter(t => hasTrait(lord, t as Parameters<typeof hasTrait>[1])).length * COMPLOT.temper;
  return -((h.relations[royal.id] ?? 0) + getRelation(state, lord.id, k.id).affinity) + temper;
}

/** Ce qu'une maison met en ligne : sa garnison et les gens du seigneur. */
function houseForce(state: GameState, h: Organization): number { return COMPLOT.baseForce + militaryStrength(state, h); }

/** Le joueur et ses hommes d'armes. */
function playerForce(state: GameState): number { return strength([player(state), ...retinue(state)].map(fighterOf)); }

/** Les maisons qui se battront pour le roi si l'on frappe. */
export function loyalHouses(state: GameState, plot: CrownPlot): Organization[] {
  const royal = state.orgs[state.crown?.houseId ?? ''];
  const k = king(state);
  if (!royal || !k) return [];
  return electorHouses(state).filter(h => h.id !== royal.id && !plot.members.includes(h.id) && h.leaderId !== state.playerId
    && (h.relations[royal.id] ?? 0) + getRelation(state, h.leaderId!, k.id).affinity >= COMPLOT.loyalEsteem);
}

/** Les forces en présence, et la chance que le coup réussisse. */
export function plotOdds(state: GameState, plot: CrownPlot): { plot: number; crown: number; chance: number } {
  const royal = state.orgs[state.crown?.houseId ?? ''];
  const inPlot = plot.members.map(id => state.orgs[id]).filter(h => h && !h.dissolved);
  const a = inPlot.reduce((s, h) => s + houseForce(state, h), 0) + plot.swords + (plot.role && plot.march ? playerForce(state) : 0);
  const b = (royal ? houseForce(state, royal) : 0) + COMPLOT.crownGuard + plot.guard + (playerIsKing(state) ? playerForce(state) : 0)
    + loyalHouses(state, plot).reduce((s, h) => s + houseForce(state, h) * COMPLOT.loyalShare, 0);
  return { plot: Math.round(a), crown: Math.round(b), chance: clamp((a * a) / (a * a + b * b || 1), 0.05, 0.95) };
}

/** Le complot en cours (pas celui dont il ne reste qu'une carte à lire). */
export function activePlot(state: GameState): CrownPlot | undefined {
  const p = state.crown?.plot;
  return p && !p.over ? p : undefined;
}

/** Ce que le joueur sait du complot : ce qu'il en montre à l'écran (undefined s'il n'en sait rien). */
export function plotView(state: GameState): { plot: CrownPlot; members: Organization[]; loyal: Organization[]; odds: ReturnType<typeof plotOdds>; daysLeft: number; full: boolean } | undefined {
  const plot = activePlot(state);
  if (!plot || plot.playerId !== state.playerId) return undefined;
  const isKing = playerIsKing(state);
  if (!(plot.role || (isKing && plot.known))) return undefined;
  return {
    plot, members: plot.members.map(id => state.orgs[id]).filter(Boolean), loyal: loyalHouses(state, plot),
    odds: plotOdds(state, plot), daysLeft: Math.max(0, plot.coupDay - day(state)), full: !!plot.role || plot.known === 'chef',
  };
}

// ── Le cours d'un complot ───────────────────────────────────

/** Le joueur est-il mêlé à ce complot (comme roi, chef ou complice) ? */
function involved(state: GameState, plot: CrownPlot): boolean {
  return plot.playerId === state.playerId && (!!plot.role || plot.kingId === state.playerId);
}

/** Les faits vont au journal si le joueur est concerné, et toujours à la chronique (une seule fois : voir dailyChronicle). */
function tell(state: GameState, plot: CrownPlot, text: string, all = false): void {
  const p = player(state);
  if (involved(state, plot)) {
    logEvent(state, { type: 'title', actorId: p.id, importance: 3, text, witnesses: all ? aliveCharacters(state).map(c => c.id) : [p.id] });
    if (state.observer) chronicle(state, text);
  } else chronicle(state, text);
}

/** Le complot est fini : la couronne peut souffler ; il reste au joueur mêlé une carte à lire (ou à juger). */
function endPlot(state: GameState, plot: CrownPlot, card: PlotCardKind | undefined, outcome?: CrownPlot['outcome']): void {
  const crown = state.crown!;
  crown.lastPlotDay = day(state);
  if (!card || plot.playerId !== state.playerId || state.observer) { crown.plot = undefined; return; }
  plot.over = true; plot.overDay = day(state); plot.card = card; plot.later = undefined; plot.outcome = outcome;
}

function show(plot: CrownPlot, card: PlotCardKind | undefined): void { plot.card = card; plot.later = undefined; }

/** Le joueur compte-t-il assez aux yeux du chef pour qu'on lui propose d'en être ? */
function wouldApproach(state: GameState, plot: CrownPlot): boolean {
  const p = player(state);
  if (state.observer || !p.alive || p.age < 16 || p.id === plot.kingId || plot.role || plot.approached) return false;
  const leads = electorHouses(state).find(h => h.leaderId === p.id);
  if (leads) return true;
  const chief = state.orgs[plot.leaderHouseId];
  const royal = state.orgs[state.crown!.houseId!];
  if (royal?.members.includes(p.id)) return false; // l'homme du roi : on ne lui dit rien
  return chief.members.includes(p.id) || getRelation(state, plot.leaderId, p.id).affinity >= COMPLOT.trust;
}

function newPlot(state: GameState, house: Organization, lord: Character): CrownPlot {
  const d = day(state);
  return { playerId: state.playerId, leaderHouseId: house.id, leaderId: lord.id, kingId: state.crown!.kingId!, since: d,
    coupDay: d + COMPLOT.weeks * 7, members: [house.id], guard: 0, swords: 0, leak: COMPLOT.leak };
}

/** Chaque lundi (après l'élection) : un complot naît, rallie, s'évente, ou frappe. */
export function weeklyPlot(state: GameState): void {
  const crown = state.crown;
  if (!crown) return;
  const d = day(state);
  const plot = crown.plot;
  if (plot?.over) {
    // un jugement qui traîne n'est plus rendu ; une carte lue par un autre que l'intéressé n'a plus de sens
    if (plot.playerId !== state.playerId || (plot.card === 'jugement' && (d - (plot.overDay ?? d) >= COMPLOT.judgeDays || !playerIsKing(state)))) crown.plot = undefined;
    return;
  }
  if (!plot) { birthOfPlot(state); return; }
  const house = state.orgs[plot.leaderHouseId];
  const lord = state.characters[plot.leaderId];
  const k = king(state);
  // le roi visé n'est plus roi, ou le chef n'est plus en état de frapper : le complot n'a plus d'objet
  if (!k || crown.kingId !== plot.kingId || !lord?.alive || !house || house.dissolved || house.leaderId !== lord.id || !electorHouses(state).some(h => h.id === house.id)) {
    const text = !k || crown.kingId !== plot.kingId ? 'Le trône a changé de mains sans vous : le complot n’a plus d’objet.' : `Le complot a perdu sa tête : ${lord ? fullName(lord) : 'son chef'} ne peut plus le mener.`;
    endPlot(state, plot, involved(state, plot) && plot.role ? 'fin' : undefined, { ok: false, title: 'Le complot se défait', text });
    return;
  }
  if (plot.playerId !== state.playerId) { plot.playerId = state.playerId; plot.role = undefined; plot.march = undefined; plot.known = undefined; show(plot, undefined); plot.approached = undefined; }
  const isKing = plot.kingId === state.playerId;
  // le chef renonce si sa rancune est retombée (un roi habile y travaille)
  if (plot.role !== 'chef' && grudgeOf(state, house) < COMPLOT.forgive) {
    const text = `${fullName(lord)} n’en veut plus assez ${k.sex === 'F' ? 'à la reine' : 'au roi'} pour risquer sa tête : le complot ${deLieu(house.name)} s’éteint de lui-même.`;
    if (isKing && plot.known) tell(state, plot, text);
    endPlot(state, plot, (isKing && plot.known) || plot.role ? 'fin' : undefined, { ok: isKing, title: 'Le complot s’éteint', text });
    return;
  }
  if (d >= plot.coupDay) { strike(state, plot); return; }
  // les maisons se rangent d'elles-mêmes : l'une rejoint, une autre se retire
  const royal = state.orgs[crown.houseId!];
  const gap = (h: Organization) => preference(state, h, house) - preference(state, h, royal);
  plot.members = plot.members.filter(id => {
    const h = state.orgs[id];
    return id === house.id || (h && !h.dissolved && electorHouses(state).some(x => x.id === id) && (h.leaderId === state.playerId || plot.sworn?.includes(id) || gap(h) > 0));
  });
  const next = electorHouses(state).find(h => h.id !== royal.id && !plot.members.includes(h.id) && h.leaderId !== state.playerId && gap(h) >= COMPLOT.joinGap);
  if (next) plot.members.push(next.id);
  // le secret : un roi du pays finit parfois par l'apprendre seul ; un roi joueur a ses cartes pour cela
  if (!isKing && d > plot.since + 7 && roll(state, 2) < plot.leak) { exposed(state, plot); return; }
  const week = Math.round((d - plot.since) / 7);
  if (state.observer || (week !== 1 && week !== 3 && week !== 5)) return;
  if (isKing) { plot.known ??= 'murmures'; show(plot, 'conseil'); }
  else if (plot.role) show(plot, week === 5 ? 'nuit' : 'serment');
  else if (week < 5 && wouldApproach(state, plot)) { plot.approached = true; show(plot, 'offre'); }
  else if (plot.card === 'offre') show(plot, undefined); // l'offre restée sans réponse : on ne la refait pas
}

/** Une rancune mûrit en complot : la maison qui hait le plus le roi, s'il règne depuis assez longtemps. */
function birthOfPlot(state: GameState): void {
  const crown = state.crown!;
  const d = day(state);
  if (!crown.kingId || !king(state)?.alive || d - crown.since < COMPLOT.graceDays) return;
  if (crown.lastPlotDay !== undefined && d - crown.lastPlotDay < COMPLOT.cooldownDays) return;
  if (crown.nextElection - d <= COMPLOT.weeks * 7) return; // on vote bientôt : à quoi bon
  const plotter = electorHouses(state).filter(h => h.id !== crown.houseId && h.leaderId !== state.playerId)
    .map(h => ({ h, g: grudgeOf(state, h) })).filter(x => x.g >= COMPLOT.grudge)
    .sort((a, b) => b.g - a.g || (a.h.id < b.h.id ? -1 : 1))[0];
  if (!plotter || roll(state, 1) >= COMPLOT.birth) return;
  crown.plot = newPlot(state, plotter.h, lordOf(state, plotter.h)!);
}

/** Le complot est éventé avant l'heure : le roi (un habitant) en punit le chef, et le joueur s'il en était. */
function exposed(state: GameState, plot: CrownPlot): void {
  const p = player(state), k = king(state)!, lord = state.characters[plot.leaderId];
  const house = state.orgs[plot.leaderHouseId];
  const mine = plot.role === 'chef';
  const text = mine
    ? `Le complot ${de(fullName(p))} ${contre(k)} ${fullName(k)} est éventé avant d’avoir frappé.`
    : `${fullName(k)} évente un complot mené par ${fullName(lord)}, ${lord.sex === 'F' ? 'dame' : 'seigneur'} ${deLieu(house.name)}.`;
  tell(state, plot, text, true);
  if (plot.role) {
    punishPlayer(state, plot, k);
    endPlot(state, plot, 'fin', { ok: false, title: 'Le complot est éventé', text: `Quelqu’un a parlé. ${fullName(k)} sait tout, et ton nom est sur la liste : te voilà recherché${e(p)} pour complot, ${COMPLOT.bounty} d de prime. Fais-toi oublier, ou va te livrer.` });
  } else endPlot(state, plot, undefined);
}

/** Le roi vaincu en apparence se venge du joueur conjuré : avis de recherche, haine. */
function punishPlayer(state: GameState, plot: CrownPlot, k: Character): void {
  const p = player(state);
  const royal = state.orgs[state.crown!.houseId!];
  modifyRelation(state, k.id, p.id, COMPLOT.traitorHate, COMPLOT.traitorHate);
  const own = electorHouses(state).find(h => h.leaderId === p.id);
  if (own && royal && own.id !== royal.id) shiftRelation(own, royal, COMPLOT.traitorHate);
  if (plot.role) addWanted(state, p.id, royal?.seatId ?? settlementIdOf(state, p.homeId) ?? state.settlementOrder[0], 'complot', COMPLOT.bounty);
}

/** Le lundi du coup : les deux camps se comptent. */
function strike(state: GameState, plot: CrownPlot): void {
  const p = player(state), k = king(state)!;
  const house = state.orgs[plot.leaderHouseId], lord = state.characters[plot.leaderId];
  const royal = state.orgs[state.crown!.houseId!];
  const isKing = k.id === p.id;
  const odds = plotOdds(state, plot);
  const won = roll(state, 3) < odds.chance;
  const bailli = Object.values(state.crown!.baillis).includes(p.id);
  if (won) {
    const text = lord.id === p.id
      ? `${fullName(p)} renverse ${fullName(k)} et prend la couronne par la force.`
      : `${fullName(lord)}, à la tête ${deLieu(house.name)}, renverse ${fullName(k)} et prend la couronne par la force.`;
    tell(state, plot, text, true);
    seizeThrone(state, house, lord, COMPLOT.usurperDays);
    if (plot.role === 'chef') {
      shiftRelation(house, royal, -30);
      endPlot(state, plot, 'fin', { ok: true, title: 'La couronne est à toi', text: `À l’aube, les portes cèdent. ${fullName(k)} s’enfuit, et l’on te porte la couronne encore tiède. Te voilà ${p.sex === 'F' ? 'reine' : 'roi'}, par la force : les électeurs diront dans ${COMPLOT.usurperDays / 112} ans s’ils te gardent. ${LeLieu(royal.name)} n’oubliera pas, et tout se passe désormais dans Pouvoir → La couronne.` });
    } else if (plot.role === 'complice') {
      endPlot(state, plot, 'fin', { ok: true, title: 'Le trône a changé de mains', text: rewardAccomplice(state, plot, lord, house) });
    } else if (isKing) {
      endPlot(state, plot, 'fin', { ok: false, title: 'Tu perds la couronne', text: `Ils sont venus avant l’aube, ${odds.plot} contre ${odds.crown}. ${fullName(lord)} s’assied sur ton trône. Tu gardes ta maison et tes terres : on revotera dans ${COMPLOT.usurperDays / 112} ans, et rien ne t’interdit de comploter à ton tour.` });
    } else endPlot(state, plot, undefined);
    if (!plot.role && !isKing && bailli) logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 2, text: `${fullName(lord)} règne : ${fullName(p)} perd sa charge de ${bailliMot(p)}.`, witnesses: [p.id] });
    return;
  }
  const text = lord.id === p.id
    ? `${fullName(p)} tente de renverser ${fullName(k)} et échoue devant ses portes.`
    : `${fullName(lord)}, à la tête ${deLieu(house.name)}, tente de renverser ${fullName(k)} et échoue.`;
  tell(state, plot, text, true);
  if (isKing) {
    endPlot(state, plot, 'jugement', { ok: true, title: 'Le coup a échoué', text: `Ils sont venus avant l’aube, ${odds.plot} contre ${odds.crown}, et tes portes ont tenu.` });
    return;
  }
  if (!plot.role) { endPlot(state, plot, undefined); return; }
  const seen = plot.role === 'chef' || plot.march;
  if (plot.march) p.health = Math.max(5, p.health - COMPLOT.wound);
  if (seen) punishPlayer(state, plot, k);
  endPlot(state, plot, 'fin', { ok: false, title: 'Le coup a échoué', text: seen
    ? `Les portes n’ont pas cédé. ${plot.march ? 'Tu t’en tires avec une vilaine blessure, et ' : ''}${fullName(k)} connaît ton nom : te voilà recherché${e(p)} pour complot, ${COMPLOT.bounty} d de prime.`
    : `Les portes n’ont pas cédé. Tu dormais chez toi cette nuit-là, et personne n’a prononcé ton nom. ${fullName(lord)}, ${lord.sex === 'F' ? 'elle' : 'lui'}, sait qui n’est pas venu.` });
  if (!seen) modifyRelation(state, lord.id, p.id, -15, -15);
}

/** Le nouveau roi paie ceux qui l'ont fait : un titre à qui n'en a pas, une charge, de l'argent. Renvoie le récit. */
function rewardAccomplice(state: GameState, plot: CrownPlot, lord: Character, house: Organization): string {
  const p = player(state);
  if (!plot.march) {
    modifyRelation(state, lord.id, p.id, 5, 0);
    return `${fullName(lord)} règne. ${Il(lord)} te remercie du bout des lèvres : tes hommes et toi étiez restés au lit.`;
  }
  modifyRelation(state, lord.id, p.id, COMPLOT.spoilsEsteem, COMPLOT.spoilsEsteem);
  const got: string[] = [];
  const cash = Math.min(COMPLOT.spoils, Math.max(0, house.treasury));
  if (cash > 0) { transferMoney(state, P.o(house.id), P.c(p.id), cash); got.push(`${cash} d`); }
  const sid = settlementIdOf(state, p.homeId);
  if (sid && state.settlements[sid]) { state.crown!.baillis[sid] = p.id; got.push(`la charge de ${bailliMot(p)} de ${state.settlements[sid].name}`); }
  const own = electorHouses(state).find(h => h.leaderId === p.id);
  if (own) { shiftRelation(own, house, 30); got.push(`l’amitié ${deLieu(house.name)}`); }
  else if (!p.title) { p.title = 'ecuyer'; if (!house.members.includes(p.id)) joinOrg(state, house, p, 'vassal'); got.push(`un titre : te voilà ${p.sex === 'F' ? 'écuyère' : 'écuyer'} ${deLieu(house.name)}`); }
  else if (p.title === 'ecuyer' && house.members.includes(p.id)) { p.title = 'conseiller'; house.roles[p.id] = 'conseiller'; got.push(`une place ${aLieu(house.name)} : tu entres au conseil`); }
  return `À l’aube, les portes cèdent. ${fullName(lord)} prend la couronne et n’oublie pas qui marchait à ses côtés. Tu reçois ${got.join(', ')}.`;
}

// ── Cartes ──────────────────────────────────────────────────

/** Le roi paie sur le trésor de sa maison, sinon de sa bourse. Renvoie qui paie, ou undefined si nul ne le peut. */
function purseOf(state: GameState, cost: number): 'trésor' | 'bourse' | undefined {
  const p = player(state);
  const royal = playerIsKing(state) ? state.orgs[state.crown!.houseId!] : undefined;
  if (royal && royal.treasury >= cost) return 'trésor';
  return p.money >= cost ? 'bourse' : undefined;
}

/** Paie une dépense de cour : l'argent va à l'intendance de la localité (il ne disparaît pas), ou à la personne visée. */
function pay(state: GameState, cost: number, to?: string): boolean {
  const from = purseOf(state, cost);
  if (!from) return false;
  const p = player(state);
  const sid = settlementIdOf(state, p.locationId) ?? settlementIdOf(state, p.homeId) ?? state.settlementOrder[0];
  return transferMoney(state, from === 'trésor' ? P.o(state.crown!.houseId!) : P.c(p.id), to ? P.c(to) : P.b(manorOf(state, sid).id), cost);
}
const price = (state: GameState, cost: number): string => `${cost} d${purseOf(state, cost) === 'trésor' ? ' du trésor' : ''}`;
const broke = (state: GameState, cost: number): string | undefined => (purseOf(state, cost) ? undefined : `Il te faut ${cost} d${playerIsKing(state) ? ', au trésor ou en bourse' : ''}.`);

/** Chance que l'enquête du roi donne le nom du chef : ses yeux, ses baillis, ce qu'il a déjà appris. */
export function probeChance(state: GameState): number {
  const p = player(state), plot = activePlot(state);
  const eyes = Object.values(state.crown?.baillis ?? {}).filter(id => id !== p.id && state.characters[id]?.alive).length;
  return clamp(COMPLOT.probeBase + p.attributes.perception * 0.03 + eyes * 0.1 + (plot?.probes ?? 0) * 0.15, 0.1, 0.95);
}

/** Chance que l'or du roi retourne le chef : une vieille haine se vend mal, un avare se vend mieux. */
export function goldChance(state: GameState, plot: CrownPlot): number {
  const lord = state.characters[plot.leaderId];
  if (hasTrait(lord, 'honnete')) return 0.1;
  return clamp(0.75 - grudgeOf(state, state.orgs[plot.leaderHouseId]) / 250 + (hasTrait(lord, 'avare') || hasTrait(lord, 'malhonnete') ? 0.2 : 0), 0.05, 0.85);
}

/** Chance de confondre le chef devant la cour : l'éloquence, et ce que l'enquête a établi. */
export function accuseChance(state: GameState, plot: CrownPlot): number {
  return clamp(COMPLOT.accuseBase + player(state).skills.diplomatie / 150 + (plot.probes ?? 0) * 0.15 + (plot.members.length - 1) * 0.1, 0.1, 0.9);
}

/** La maison la plus facile à rallier, et la chance d'y parvenir par un émissaire. */
export function rallyTarget(state: GameState, plot: CrownPlot): { house: Organization; chance: number } | undefined {
  return electorHouses(state).filter(h => h.id !== state.crown!.houseId && !plot.members.includes(h.id) && h.leaderId !== state.playerId)
    .map(house => ({ house, chance: rallyChance(state, plot, house) })).sort((a, b) => b.chance - a.chance || (a.house.id < b.house.id ? -1 : 1))[0];
}

/** Chance de gagner cette maison au complot. */
export function rallyChance(state: GameState, plot: CrownPlot, h: Organization, inPerson = false): number {
  const p = player(state);
  const gap = preference(state, h, state.orgs[plot.leaderHouseId]) - preference(state, h, state.orgs[state.crown!.houseId!]);
  return clamp(0.4 + gap / 200 + p.skills.diplomatie / 150 + getRelation(state, h.leaderId!, p.id).affinity / 200 + (inPerson ? COMPLOT.inPerson : 0), 0.05, 0.9);
}

function secrecy(plot: CrownPlot): string {
  return plot.leak < 0.09 ? 'Le secret est bien gardé.' : plot.leak < 0.2 ? 'On commence à chuchoter.' : 'Trop de gens savent : cela peut s’ébruiter d’un jour à l’autre.';
}

/** « Forces : 104 contre 95 (la Maison Delaval défend le roi). » */
function forcesLine(state: GameState, plot: CrownPlot, side: 'roi' | 'conjurés'): string {
  const o = plotOdds(state, plot), loyal = loyalHouses(state, plot), k = king(state)!;
  const [mine, theirs] = side === 'roi' ? [o.crown, o.plot] : [o.plot, o.crown];
  const help = loyal.length ? ` ${loyal.map(h => LeLieu(h.name)).join(' et ')} ${loyal.length > 1 ? 'défendraient' : 'défendrait'} ${side === 'roi' ? 'ton trône' : leRoi(k)}.` : '';
  return `Forces : ${side === 'roi' ? 'les tiennes' : 'les vôtres'}, ${mine} ; ${side === 'roi' ? 'les leurs' : `celles ${side === 'conjurés' && k.sex === 'F' ? 'de la reine' : 'du roi'}`}, ${theirs}.${help}`;
}

function membersText(state: GameState, plot: CrownPlot): string {
  const others = plot.members.slice(1).map(id => leLieu(state.orgs[id].name));
  return others.length ? ` Avec ${il(state.characters[plot.leaderId]) === 'elle' ? 'elle' : 'lui'} : ${others.join(' et ')}.` : '';
}

/** La carte que le complot présente au joueur, ou undefined. */
export function plotCard(state: GameState): DecisionCard | undefined {
  const plot = state.crown?.plot;
  if (!plot?.card || plot.playerId !== state.playerId) return undefined;
  const k = state.characters[plot.kingId], lord = state.characters[plot.leaderId];
  const house = state.orgs[plot.leaderHouseId];
  if (!k || !lord || !house) return undefined;
  const base = { affairId: PLOT_CARD, kicker: 'La cour · Le complot' };
  const told = plot.told ?? ''; // ce que l'enquête vient d'apprendre, si la carte revient aussitôt
  const weeks = Math.max(1, Math.round((plot.coupDay - day(state)) / 7));
  const inWeeks = weeks === 1 ? 'lundi prochain' : `dans ${weeks} semaines`;
  switch (plot.card) {
    case 'fin': return { ...base, title: plot.outcome?.title ?? 'Le complot', text: plot.outcome?.text ?? '', options: [{ id: 'lu', label: 'Compris' }] };
    case 'jugement': {
      const fine = fineOf(house), lands = landsOf(state, house);
      return { ...base, title: `Que faire ${de(lord.firstName)} ?`,
        text: `${plot.outcome?.text ?? ''} ${fullName(lord)} attend ta sentence, à genoux, et ne baisse pas les yeux. Toute la cour regarde.`,
        options: [
          { id: 'grace', label: 'Faire grâce', detail: `${LeLieu(house.name)} t’en voudra bien moins, et les autres seigneurs t’en estimeront.` },
          { id: 'amende', label: `Une lourde amende (${fine} d)`, detail: `Pour ton trésor. ${Il(lord)} ruminera.`, disabled: fine <= 0 ? 'Son coffre est vide.' : undefined },
          { id: 'terre', label: lands.length > 1 ? `Confisquer ${lands[lands.length - 1].name}` : 'Confisquer une terre', detail: 'La terre passe à ta maison. Les siens la réclameront un jour, et les autres s’inquiètent.',
            disabled: lands.length < 2 ? `${LeLieu(house.name)} n’a qu’une terre : la coutume l’interdit.` : undefined },
        ] };
    }
    case 'conseil': {
      const knows = plot.known === 'chef';
      const text = knows
        ? `${told || `${fullName(lord)}, ${lord.sex === 'F' ? 'dame' : 'seigneur'} ${deLieu(house.name)}, complote contre toi.`}${membersText(state, plot)} Ils frapperont ${inWeeks}. ${forcesLine(state, plot, 'roi')}`
        : `${weeks >= 5 ? 'Un page t’a glissé un mot : dans une des maisons du royaume, on parle de te déposer.' : weeks >= 3 ? 'Les murmures enflent. Des messagers passent la nuit d’un château à l’autre, et l’on se tait quand tu entres.' : 'Ta porte a été forcée cette nuit, sans rien prendre : on comptait tes gardes.'} Personne ne veut dire de nom.`;
      const options: DecisionCard['options'] = knows ? [
        { id: 'or', label: `Acheter sa loyauté (${price(state, COMPLOT.goldCost)})`, detail: `${pct(goldChance(state, plot))} de chances qu’${il(lord)} renonce. Sinon, ${il(lord)} garde ton or.`, disabled: broke(state, COMPLOT.goldCost) },
        { id: 'confondre', label: 'L’accuser devant la cour', detail: `${pct(accuseChance(state, plot))} de chances de l’emporter, et de ${lord.sex === 'F' ? 'la' : 'le'} juger. Sinon, ${il(lord)} frappera plus tôt.` },
        { id: 'garde', label: `Doubler ta garde (${price(state, COMPLOT.guardCost)})`, detail: `+${COMPLOT.guardForce} de forces, et tu les attends.`, disabled: broke(state, COMPLOT.guardCost) },
      ] : [
        { id: 'enquete', label: `Faire parler les gens (${price(state, COMPLOT.probeCost)})`, detail: `${pct(probeChance(state))} de chances d’avoir le nom du meneur.`, disabled: broke(state, COMPLOT.probeCost) },
        { id: 'festin', label: `Donner un festin à la cour (${price(state, COMPLOT.feastCost)})`, detail: `Chaque seigneur t’estime un peu plus (+${COMPLOT.feastEsteem}).`, disabled: broke(state, COMPLOT.feastCost) },
        { id: 'garde', label: `Doubler ta garde (${price(state, COMPLOT.guardCost)})`, detail: `+${COMPLOT.guardForce} de forces le jour venu.`, disabled: broke(state, COMPLOT.guardCost) },
      ];
      if (options.every(o => o.disabled)) options.push({ id: 'attendre', label: 'Attendre, faute de mieux' });
      return { ...base, kicker: 'La cour · Ton trône', title: knows ? `${lord.firstName} veut ta couronne` : weeks >= 5 ? 'On murmure à la cour' : 'Les murmures enflent', text, options };
    }
    case 'offre': return { ...base, title: plot.surprised ? 'Tu en sais trop' : 'Une lettre sans sceau',
      text: plot.surprised
        ? `Tu as entendu ce qu’il ne fallait pas : ${fullName(lord)} veut déposer ${leRoi(k)} ${fullName(k)}.${membersText(state, plot)} Le coup aura lieu ${inWeeks}. Que fais-tu de ce secret ?`
        : `Un inconnu te remet une lettre, attend que tu l’aies lue, puis la brûle. ${fullName(lord)}, ${lord.sex === 'F' ? 'dame' : 'seigneur'} ${deLieu(house.name)}, veut déposer ${leRoi(k)} ${fullName(k)} et cherche des gens sûrs.${membersText(state, plot)} Le coup aura lieu ${inWeeks}.`,
      options: [
        { id: 'jurer', label: 'Prêter serment', detail: `Forces : ${plotOdds(state, plot).plot} contre ${plotOdds(state, plot).crown}. Une charge et de l’argent si vous gagnez ; ta tête mise à prix sinon.` },
        { id: 'denoncer', label: `Tout dire ${k.sex === 'F' ? 'à la reine' : 'au roi'}`, detail: `Jusqu’à ${COMPLOT.reward} d, et ${k.sex === 'F' ? 'la reine' : 'le roi'} s’en souviendra. ${lord.firstName} aussi.` },
        { id: 'taire', label: plot.surprised ? 'Garder ça pour toi' : 'Brûler la lettre et se taire', detail: 'Tu n’as rien vu.' },
      ] };
    case 'serment': {
      const target = rallyTarget(state, plot);
      const chef = plot.role === 'chef';
      return { ...base, title: chef ? 'Ton complot' : `Avec ${lord.firstName}, dans l’ombre`,
        text: `${chef ? 'On se retrouve chez toi, volets clos.' : `${fullName(lord)} te fait entrer par la porte des cuisines.`}${chef ? membersText(state, plot).replace(/ Avec (elle|lui) :/, ' Avec toi :') : membersText(state, plot)} Le coup aura lieu ${inWeeks}. ${forcesLine(state, plot, 'conjurés')} ${secrecy(plot)}`,
        options: [
          { id: 'rallier', label: target ? `Envoyer un émissaire ${aLieu(target.house.name)}` : 'Rallier une autre maison', detail: target ? `${pct(target.chance)} de chances. Un refus, et la langue peut se délier. Tu peux aussi aller lui parler toi-même.` : undefined, disabled: target ? undefined : 'Il n’y a plus personne à rallier.' },
          { id: 'epees', label: `Louer des épées (${COMPLOT.swordCost} d)`, detail: `+${COMPLOT.swordForce} de forces.`, disabled: player(state).money < COMPLOT.swordCost ? `Il te faut ${COMPLOT.swordCost} d.` : undefined },
          chef ? { id: 'renoncer', label: 'Tout arrêter', detail: 'Chacun rentre chez soi et oublie.' } : { id: 'denoncer', label: `Trahir : tout dire ${k.sex === 'F' ? 'à la reine' : 'au roi'}`, detail: `Jusqu’à ${COMPLOT.reward} d. Les conjurés te haïront.` },
        ] };
    }
    case 'nuit': {
      const withMe = plotOdds(state, { ...plot, march: true }), without = plotOdds(state, { ...plot, march: false });
      const chef = plot.role === 'chef';
      return { ...base, title: 'La nuit du coup', text: `Tout est prêt pour ${inWeeks}. ${secrecy(plot)} ${chef ? 'Tes gens attendent un mot de toi.' : `${lord.firstName} te regarde : « Tu seras là ? »`}`,
        options: [
          { id: 'marcher', label: 'Marcher en tête', detail: `Toi et tes hommes : ${pct(withMe.chance)} de chances. Un échec te vaudrait une blessure et un avis de recherche.` },
          { id: 'rester', label: 'Rester chez toi cette nuit-là', detail: `${pct(without.chance)} de chances. ${chef ? 'On saura quand même que c’était toi.' : 'Peu de gratitude, mais nul ne t’aura vu.'}` },
          ...(chef ? [{ id: 'renoncer', label: 'Tout arrêter', detail: 'Il est encore temps.' }] : []),
        ] };
    }
  }
}

/** La carte du complot à montrer maintenant (mise de côté : rien). */
export function pendingPlotCard(state: GameState): DecisionCard | undefined {
  return state.crown?.plot?.later ? undefined : plotCard(state);
}

/** Met la carte du complot de côté, ou la rouvre (Journal → Affaires). */
export function setPlotLater(state: GameState, later: boolean): void {
  if (state.crown?.plot) state.crown.plot.later = later || undefined;
}

function fineOf(h: Organization): number { return Math.min(COMPLOT.fineCap, Math.floor(Math.max(0, h.treasury) * COMPLOT.fineShare)); }

// ── Choix ───────────────────────────────────────────────────

/** Le joueur tranche la carte du complot. */
export function choosePlot(state: GameState, optionId: string): ActionResult {
  const plot = state.crown?.plot;
  const card = plotCard(state);
  if (!plot || !card) return no('Cette affaire n’est plus d’actualité.');
  if (plot.card === 'fin') { state.crown!.plot = undefined; return { ok: true, message: '', minutes: 0 }; }
  const g = guard(state); if (g) return g;
  const opt = card.options.find(o => o.id === optionId);
  if (!opt) return no('Ce choix n’existe pas.');
  if (opt.disabled) return no(opt.disabled);
  const p = player(state), k = state.characters[plot.kingId], lord = state.characters[plot.leaderId];
  const house = state.orgs[plot.leaderHouseId];
  const step = plot.card!;
  show(plot, undefined);
  const done = (message: string, minutes: number = COMPLOT.minutes.court): ActionResult => {
    plot.told = undefined;
    finish(state, p, minutes);
    return { ok: true, message, minutes };
  };
  if (step === 'jugement') return judge(state, plot, lord, house, optionId, done);
  switch (optionId) {
    // ── le roi joueur
    case 'enquete': {
      if (!pay(state, COMPLOT.probeCost)) return no('L’argent manque.');
      const found = roll(state, 4) < probeChance(state);
      plot.probes = (plot.probes ?? 0) + 1;
      if (!found) return done('Les langues se délient, puis se taisent. On t’a parlé d’un grand nom, rien de plus. Ce que tu sais t’aidera la prochaine fois.');
      plot.known = 'chef';
      const r = done(`Un palefrenier a parlé : c’est ${fullName(lord)}, ${lord.sex === 'F' ? 'dame' : 'seigneur'} ${deLieu(house.name)}.`);
      if (state.crown?.plot === plot && !plot.over) { plot.told = r.message; show(plot, 'conseil'); } // on ne laisse pas un nom sans suite
      return r;
    }
    case 'festin': {
      if (!pay(state, COMPLOT.feastCost)) return no('L’argent manque.');
      for (const h of electorHouses(state)) if (h.leaderId !== p.id) modifyRelation(state, h.leaderId!, p.id, COMPLOT.feastEsteem, 0);
      return done('On rôtit deux bœufs, on chante jusqu’au matin. Les seigneurs repartent mieux disposés envers toi, le traître compris.');
    }
    case 'garde': {
      if (!pay(state, COMPLOT.guardCost)) return no('L’argent manque.');
      plot.guard += COMPLOT.guardForce;
      return done('Des hommes à chaque porte, des torches toute la nuit. Qu’ils viennent.');
    }
    case 'attendre': return done('Tu dors mal, la main près de ta lame.', 0);
    case 'or': {
      const chance = goldChance(state, plot);
      if (!pay(state, COMPLOT.goldCost, lord.id)) return no('L’argent manque.');
      if (roll(state, 5) >= chance) return done(`${lord.firstName} pèse ta bourse, sourit, et la garde. Rien n’a changé dans son regard.`);
      shiftRelation(house, state.orgs[state.crown!.houseId!], 30);
      modifyRelation(state, lord.id, p.id, 20, 10);
      const text = `${fullName(lord)} accepte l’or ${de(fullName(p))} et renonce à son complot.`;
      tell(state, plot, text);
      endPlot(state, plot, undefined);
      return done(`${lord.firstName} referme la main sur ta bourse. « Parlons d’autre chose, veux-tu ? » Le complot est mort, et ${il(lord)} te regarde autrement.`);
    }
    case 'confondre': {
      if (roll(state, 6) < accuseChance(state, plot)) {
        const text = `${LeRoi(p)} ${fullName(p)} confond ${fullName(lord)} devant toute la cour : le complot est démasqué.`;
        tell(state, plot, text, true);
        endPlot(state, plot, 'jugement', { ok: true, title: 'Démasqué', text: 'Tu as nommé les lieux, les nuits, les messagers. Personne n’a pris sa défense.' });
        return done(`Tu nommes les lieux, les nuits, les messagers. ${lord.firstName} blêmit : la cour te croit.`);
      }
      modifyRelation(state, lord.id, p.id, -15, -10);
      const before = plot.coupDay;
      plot.coupDay = Math.max(day(state) + 7 - toDate(state.time).weekday, plot.coupDay - 7);
      return done(`${lord.firstName} rit, demande tes preuves, et la cour baisse les yeux. ${Il(lord)} sait maintenant que tu sais${plot.coupDay < before ? ' : le coup viendra plus tôt' : ''}.`);
    }
    // ── le joueur approché
    case 'jurer': {
      plot.role = 'complice';
      const own = electorHouses(state).find(h => h.leaderId === p.id);
      if (own && !plot.members.includes(own.id)) plot.members.push(own.id);
      modifyRelation(state, lord.id, p.id, 10, 15);
      return done(`Tu poses la main sur l’épée et tu jures. ${own ? `${LeLieu(own.name)} est du complot.` : 'Tu es des leurs.'} Le détail est dans l’onglet Pouvoir.`);
    }
    case 'taire': {
      modifyRelation(state, lord.id, p.id, -3, 0);
      return done('La lettre se tord dans la flamme. Tu n’as rien vu, et l’on saura que tu sais te taire.', 5);
    }
    case 'denoncer': return denounce(state, plot, k, lord, done);
    // ── le joueur conjuré
    case 'rallier': return rally(state, plot, rallyTarget(state, plot)!.house, false, done);
    case 'epees': {
      if (!pay(state, COMPLOT.swordCost)) return no('L’argent manque.');
      plot.swords += COMPLOT.swordForce;
      return done('Des hommes sans maître prennent ton argent sans demander contre qui.');
    }
    case 'renoncer': {
      endPlot(state, plot, undefined);
      return done('Tu renvoies chacun chez soi. Personne ne s’est jamais réuni ici.', 5);
    }
    case 'marcher': plot.march = true; return done('Tu aiguises ta lame. Lundi, à l’aube.');
    case 'rester': plot.march = false; return done('Tu souffles la chandelle. Lundi, tu dormiras.');
  }
  return no('Ce choix n’existe pas.');
}

/** Le roi joueur juge le chef vaincu ou démasqué. */
function judge(state: GameState, plot: CrownPlot, lord: Character, house: Organization, optionId: string, done: (m: string, min?: number) => ActionResult): ActionResult {
  const p = player(state), royal = state.orgs[state.crown!.houseId!];
  const others = electorHouses(state).filter(h => h.id !== royal.id && h.id !== house.id);
  const end = (text: string, message: string) => { tell(state, plot, text, true); state.crown!.plot = undefined; return done(message); };
  if (optionId === 'grace') {
    shiftRelation(house, royal, COMPLOT.mercy);
    modifyRelation(state, lord.id, p.id, COMPLOT.mercy, 10);
    for (const h of others) modifyRelation(state, h.leaderId!, p.id, 5, 5);
    return end(`${LeRoi(p)} ${fullName(p)} fait grâce à ${fullName(lord)}, qui complotait sa perte.`, `Tu relèves ${lord.firstName}. ${Il(lord)} ne trouve rien à dire. On racontera ce geste.`);
  }
  if (optionId === 'amende') {
    const fine = fineOf(house);
    transferMoney(state, P.o(house.id), P.o(royal.id), fine);
    shiftRelation(house, royal, COMPLOT.fineEsteem);
    return end(`${LeRoi(p)} ${fullName(p)} condamne ${leLieu(house.name)} à ${fine} d d’amende pour complot.`, `${fine} d entrent à ton trésor. ${lord.firstName} signe sans un mot.`);
  }
  const lands = landsOf(state, house), land = lands[lands.length - 1];
  land.lordHouseId = royal.id;
  house.claimId = land.id; // comme après une guerre perdue : elle réclamera sa terre
  if (royal.claimId === land.id) royal.claimId = undefined;
  shiftRelation(house, royal, -40);
  for (const h of others) shiftRelation(h, royal, COMPLOT.seizeEsteem);
  return end(`${LeRoi(p)} ${fullName(p)} confisque ${land.name} ${aLieu(house.name)} pour prix de son complot.`, `${land.name} est à ta maison. ${lord.firstName} crache à terre en sortant, et les autres seigneurs ont compté leurs terres.`);
}

/** Le joueur dit tout au roi : le complot tombe, le roi paie, les conjurés n'oublient pas. */
function denounce(state: GameState, plot: CrownPlot, k: Character, lord: Character, done: (m: string, min?: number) => ActionResult): ActionResult {
  const p = player(state);
  const royal = state.orgs[state.crown!.houseId!], house = state.orgs[plot.leaderHouseId];
  const text = `${fullName(p)} révèle ${k.sex === 'F' ? 'à la reine' : 'au roi'} ${fullName(k)} le complot ${de(fullName(lord))}.`;
  logEvent(state, { type: 'title', actorId: p.id, targetId: k.id, importance: 3, text, witnesses: aliveCharacters(state).map(c => c.id) });
  for (const id of plot.members) { const h = state.orgs[id]; if (h.leaderId && h.leaderId !== p.id) modifyRelation(state, h.leaderId, p.id, COMPLOT.traitorHate, COMPLOT.traitorHate); }
  modifyRelation(state, k.id, p.id, COMPLOT.rewardEsteem, COMPLOT.rewardEsteem);
  const fine = fineOf(house);
  if (fine > 0) transferMoney(state, P.o(house.id), P.o(royal.id), fine); // le roi se paie sur le traître
  const cash = Math.min(COMPLOT.reward, Math.max(0, royal.treasury));
  if (cash > 0) transferMoney(state, P.o(royal.id), P.c(p.id), cash);
  const sid = settlementIdOf(state, p.homeId);
  const office = sid && state.settlements[sid] && !state.crown!.baillis[sid];
  if (office) state.crown!.baillis[sid] = p.id;
  endPlot(state, plot, undefined);
  return done(`${fullName(k)} t’écoute sans t’interrompre, puis fait appeler sa garde. ${cash > 0 ? `Tu reçois ${cash} d` : 'Son trésor est vide : tu n’as que sa parole'}${office ? `${cash > 0 ? ' et' : ', mais aussi'} la charge de ${bailliMot(p)} de ${state.settlements[sid].name}` : ''}. ${lord.firstName} sait d’où vient le coup.`);
}

function rally(state: GameState, plot: CrownPlot, h: Organization, inPerson: boolean, done: (m: string) => ActionResult): ActionResult {
  const target = lordOf(state, h)!;
  const ok = roll(state, 20 + state.orgOrder.indexOf(h.id)) < rallyChance(state, plot, h, inPerson);
  if (ok) { plot.members.push(h.id); (plot.sworn ??= []).push(h.id); plot.leak += COMPLOT.leakRally; return done(`${fullName(target)} se tait longtemps, puis hoche la tête. ${LeLieu(h.name)} est du complot.`); }
  plot.leak += COMPLOT.leakFail;
  return done(`${fullName(target)} refuse : « Je n’ai rien entendu. » ${Il(target)} l’a pourtant entendu, et ${il(target)} pourrait parler.`);
}

// ── Actions hors cartes ─────────────────────────────────────

/** Pourquoi le joueur ne peut pas ourdir un complot (undefined s'il le peut). */
export function schemeRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const crown = state.crown;
  const k = king(state);
  if (!crown || !k) return 'Il n’y a personne sur le trône.';
  if (k.id === state.playerId) return 'C’est toi qui règnes.';
  if (!electorHouses(state).some(h => h.leaderId === state.playerId)) return 'Il faut être à la tête d’une maison qui tient une terre.';
  if (crown.plot && !crown.plot.over) return crown.plot.role ? 'Tu es déjà d’un complot.' : 'Trop d’yeux surveillent la cour en ce moment. Attends quelques semaines.';
  const left = crown.lastPlotDay === undefined ? 0 : COMPLOT.playerCooldownDays - (day(state) - crown.lastPlotDay);
  if (left > 0) return `La cour est encore sur ses gardes : attends ${left} jours.`;
  if (crown.nextElection - day(state) <= COMPLOT.weeks * 7) return 'On vote dans quelques semaines : gagne plutôt des voix.';
  return undefined;
}

/** Le joueur, seigneur d'une maison qui tient une terre, ourdit un complot pour prendre la couronne. */
export function startPlot(state: GameState): ActionResult {
  const why = schemeRefusal(state); if (why) return no(why);
  const p = player(state), k = king(state)!;
  const own = electorHouses(state).find(h => h.leaderId === p.id)!;
  const plot = newPlot(state, own, p);
  plot.role = 'chef';
  plot.since -= toDate(state.time).weekday; // les semaines se comptent de lundi en lundi
  plot.coupDay = plot.since + COMPLOT.weeks * 7;
  show(plot, 'serment');
  state.crown!.plot = plot;
  finish(state, p, COMPLOT.minutes.start);
  return { ok: true, minutes: COMPLOT.minutes.start, message: `Tu réunis tes fidèles, volets clos. Dans ${COMPLOT.weeks} semaines, ${fullName(k)} ne régnera plus, ou ta tête sera mise à prix.` };
}

/** Pourquoi le joueur ne peut pas rallier ce seigneur en personne (undefined s'il le peut). */
export function rallyRefusal(state: GameState, lordId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const plot = activePlot(state), p = player(state), lord = state.characters[lordId];
  if (!plot?.role) return 'Tu n’es d’aucun complot.';
  const h = electorHouses(state).find(x => x.leaderId === lordId);
  if (!h || !lord?.alive) return 'Seul un seigneur qui tient une terre compte.';
  if (h.id === state.crown!.houseId) return `Parler de complot ${lord.sex === 'F' ? 'à la reine' : 'au roi'} ? Non.`;
  if (plot.members.includes(h.id)) return `${lord.firstName} est déjà des vôtres.`;
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return `${lord.firstName} n’est pas là pour t’entendre.`;
  const last = plot.rallied?.[h.id];
  if (last !== undefined && day(state) - last < COMPLOT.rallyEveryDays) return `Tu lui en as parlé cette semaine : n’insiste pas.`;
  return undefined;
}

/** Une heure, seul à seul, pour gagner un seigneur au complot. */
export function rallyLord(state: GameState, lordId: string): ActionResult {
  const why = rallyRefusal(state, lordId); if (why) return no(why);
  const plot = activePlot(state)!;
  const h = electorHouses(state).find(x => x.leaderId === lordId)!;
  (plot.rallied ??= {})[h.id] = day(state);
  return rally(state, plot, h, true, m => { finish(state, player(state), COMPLOT.minutes.rally); return { ok: true, message: m, minutes: COMPLOT.minutes.rally }; });
}

/**
 * Le joueur vient de filer cette personne sans être vu (ombre.ts) : si c'est un seigneur du complot, il l'apprend.
 * Renvoie la phrase à ajouter au récit, ou une chaîne vide.
 */
export function overhearPlot(state: GameState, targetId: string): string {
  const plot = activePlot(state);
  if (!plot || state.observer || plot.role || !plot.members.some(id => state.orgs[id]?.leaderId === targetId)) return '';
  const lord = state.characters[plot.leaderId];
  if (plot.kingId === state.playerId) {
    if (plot.known === 'chef') return '';
    plot.known = 'chef'; plot.probes = (plot.probes ?? 0) + 1; show(plot, 'conseil');
    return ` Tu surprends bien davantage : c’est ${fullName(lord)} qui complote contre toi.`;
  }
  plot.approached = true; plot.surprised = true; show(plot, 'offre');
  return ` Tu surprends bien davantage : on complote ${contre(state.characters[plot.kingId])}.`;
}

/** La ligne du complot au Journal → Affaires, s'il concerne le joueur. */
export function plotJournal(state: GameState): { id: string; title: string; status: string; hint?: string; done: boolean; later?: boolean }[] {
  const plot = state.crown?.plot;
  if (!plot || plot.playerId !== state.playerId || !(plot.card || plotView(state))) return [];
  const k = state.characters[plot.kingId];
  const title = plot.kingId === state.playerId ? 'Un complot contre toi' : `Un complot ${contre(k)}`;
  if (plot.over) return [{ id: PLOT_CARD, title, status: plot.card === 'jugement' ? 'On attend ta sentence' : 'Dénouement à lire',
    hint: plot.card === 'jugement' ? `Sans sentence d’ici ${Math.max(1, COMPLOT.judgeDays - (day(state) - (plot.overDay ?? day(state))))} jours, ${state.characters[plot.leaderId]?.firstName ?? 'le coupable'} repartira libre.` : undefined, done: false, later: plot.later }];
  const left = Math.max(0, plot.coupDay - day(state));
  const status = plot.role === 'chef' ? 'Tu le mènes' : plot.role ? 'Tu en es' : plot.kingId === state.playerId ? (plot.known === 'chef' ? `Mené par ${fullName(state.characters[plot.leaderId])}` : 'On ne sait pas encore qui le mène') : 'On attend ta réponse';
  return [{ id: PLOT_CARD, title, status, hint: plotView(state) && (plot.role || plot.known === 'chef') ? `Le coup aura lieu ${left <= 7 ? 'lundi' : `dans ${left} jours`}. Détails : onglet Pouvoir.` : undefined, done: false, later: plot.later }];
}

/** Temps d'une semaine, pour les tests et la mesure. */
export const PLOT_WEEK = 7 * MIN_PER_DAY;

/** Utilitaires exportés pour les tests. */
export const _complots = { roll, houseForce, playerForce, strike, exposed, birthOfPlot, newPlot, fineOf };
