// ─────────────────────────────────────────────────────────────
// Actions du joueur. Chaque action : 1) est validée par les règles,
// 2) modifie l'état, 3) consomme du temps simulé (le monde avance).
// Une action refusée ne consomme pas de temps et ne modifie rien.
// ─────────────────────────────────────────────────────────────
import { advanceTime, eatFood, finish, guard, pickFood, travelEncounter } from './kernel';
import { ITEMS, MIN_SKILL_FOR_DAYWORK, RECIPES, WORK_SKILL, SKILL_NAMES } from './data';
import { attemptTheft } from './crime';
import { followsCaptain, retinue, RETINUE_PAY } from './warband';
import { lifestyleCost } from './gear';
import { outputCap, P, priceForCharacter, recordPrices, trade, tradeRefusal, transferItem, transferMoney } from './economy';
import { learnEvent, logEvent } from './events';
import { fem, greeting, refusalText } from './narrative';
import { activeLoans, businessInTrouble, createLoan, loanTerms, ownedBusinesses, repay } from './finance';
import { acceptOrder, activeContract, deliverOrder, resign, signContract } from './contracts';
import { festivalAt, festivalTonight, serveFestivalAle } from './society';
import { carryCapacity, weightOf } from './trade';
import { buyProperty, deposit, hasAccess, leaveProperty, propertiesAt, rentProperty, withdraw } from './property';
import { buyBusinessAsPlayer, foundAsPlayer, manage, sellBusinessAsPlayer, type OwnerOrder } from './enterprise';
import { WEIGHT } from './data';
import { chance, rand, randInt } from './rng';
import { gainXp } from './skills';
import { applyBeliefEffect, getRelation, modifyRelation, shareRumor } from './social';
import { formatDuration, minutesUntilHour, toDate } from './time';
import type { ActionResult, Business, BusinessKind, Character, GameState, ItemId, SkillId } from './types';
import { charactersAt, clamp, fullName, hasTrait, isOpen, player, qty, travelMinutes, businessesAt, businessSettlement, settlementIdOf } from './util';
import { accord, aLieu, leLieu, LeLieu, ouLieu } from './grammaire';

const ok = (message: string, minutes: number, eventIds?: string[]): ActionResult => ({ ok: true, message, minutes, eventIds });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

// ── Déplacement ─────────────────────────────────────────────

export function moveTo(state: GameState, locationId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if (!state.locations[locationId]) return no('Lieu inconnu.');
  if (p.locationId === locationId) return no('Tu y es déjà.');
  const minutes = travelMinutes(state, p.locationId, locationId);
  // Sur les routes, des brigands peuvent surgir (phase 4)
  const ambush = travelEncounter(state, p.locationId, locationId, minutes);
  if (ambush) return ambush;
  p.activity = { kind: 'travel', locationId: p.locationId, since: state.time, note: `En route vers ${leLieu(state.locations[locationId].name)}` };
  const fromSettlement = settlementIdOf(state, p.locationId);
  p.locationId = locationId;
  finish(state, p, minutes);
  recordPrices(state, settlementIdOf(state, locationId)); // on observe les étals en arrivant
  const toSettlement = settlementIdOf(state, locationId);
  // les hommes d'armes disponibles rejoignent le joueur aussitôt, même pour quelques minutes de marche : ils ne le
  // rattrapaient qu'à leur décision de l'heure suivante (playtest, demandé par Stéphane)
  if (!p.alive || state.encounter) { /* rien */ } else {
    const hour = toDate(state.time).hour;
    for (const c of retinue(state, p)) if (settlementIdOf(state, c.locationId) === toSettlement) followsCaptain(state, c, hour);
  }
  // changer de localité mérite d'être dit : « Tu te rends à Grand-Place » ne nommait pas la ville (playtest C57)
  if (toSettlement !== fromSettlement && state.settlements[toSettlement])
    return ok(`Tu arrives à ${state.settlements[toSettlement].name} (${state.locations[locationId].name}) après ${formatDuration(minutes)} de route.`, minutes);
  return ok(`Tu te rends ${aLieu(state.locations[locationId].name)} (${formatDuration(minutes)}).`, minutes);
}

// ── Travail ─────────────────────────────────────────────────

export function dayWageOffer(state: GameState, b: Business, p: Character): number {
  const skill = p.skills[WORK_SKILL[b.kind]];
  const rel = b.ownerId ? getRelation(state, b.ownerId, p.id) : { affinity: 0 };
  return Math.max(2, Math.round(b.wage * (0.55 + skill / 90) + rel.affinity / 40));
}

export interface WorkCheck { ok: boolean; reason?: string; wage: number; maxHours: number }

export function canWork(state: GameState, b: Business, p: Character): WorkCheck {
  const d = toDate(state.time);
  const wage = dayWageOffer(state, b, p);
  const hoursLeftOpen = b.openTo - d.hour - (d.minute > 0 ? 1 : 0);
  const maxHours = Math.max(0, Math.min(10 - p.hoursWorkedToday, hoursLeftOpen));
  const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
  if (p.locationId !== b.locationId) return { ok: false, reason: "Tu n'es pas sur place.", wage, maxHours };
  // Sous contrat : les heures sont garanties au salaire convenu
  const k = activeContract(state, p.id);
  if (k && k.businessId === b.id) {
    if (!isOpen(b, d.hour)) return { ok: false, reason: `${LeLieu(b.name)} est fermé${accord(b.name)} (ouvert de ${b.openFrom}h à ${b.openTo}h).`, wage: k.wage, maxHours };
    if (maxHours <= 0) return { ok: false, reason: p.hoursWorkedToday >= 10 ? "Tu as assez travaillé aujourd'hui." : 'La journée de travail touche à sa fin.', wage: k.wage, maxHours };
    if (p.needs.energy < 15) return { ok: false, reason: `Tu es trop épuisé${p.sex === 'F' ? 'e' : ''} pour travailler.`, wage: k.wage, maxHours };
    return { ok: true, wage: k.wage, maxHours };
  }
  if (b.ownerId === p.id) {
    // Travailler dans sa propre affaire : sans salaire, mais le travail produit
    if (!isOpen(b, d.hour)) return { ok: false, reason: `${LeLieu(b.name)} est fermé${accord(b.name)} (ouvert de ${b.openFrom}h à ${b.openTo}h).`, wage: 0, maxHours };
    if (maxHours <= 0 || p.needs.energy < 15) return { ok: false, reason: p.needs.energy < 15 ? `Tu es trop épuisé${p.sex === 'F' ? 'e' : ''} pour travailler.` : "Assez travaillé pour aujourd'hui.", wage: 0, maxHours };
    if (b.kind === 'market') return { ok: false, reason: 'Un comptoir ne demande pas de main-d’œuvre.', wage: 0, maxHours };
    return { ok: true, wage: 0, maxHours };
  }
  if (!isOpen(b, d.hour)) return { ok: false, reason: `${LeLieu(b.name)} est fermé${accord(b.name)} (ouvert de ${b.openFrom}h à ${b.openTo}h).`, wage, maxHours };
  if (maxHours <= 0) return { ok: false, reason: p.hoursWorkedToday >= 10 ? "Tu as assez travaillé aujourd'hui." : 'La journée de travail touche à sa fin.', wage, maxHours };
  if (p.needs.energy < 15) return { ok: false, reason: `Tu es trop épuisé${p.sex === 'F' ? 'e' : ''} pour travailler.`, wage, maxHours };
  if (b.kind === 'market') return { ok: false, reason: `${owner ? fullName(owner) : 'Le marchand'} ne prend pas de commis.`, wage, maxHours };
  const skill = WORK_SKILL[b.kind];
  if (p.skills[skill] < MIN_SKILL_FOR_DAYWORK[b.kind]) {
    return { ok: false, reason: `${owner ? owner.firstName : "L'intendant"} te juge trop inexpérimenté (${SKILL_NAMES[skill]} ${p.skills[skill]}/${MIN_SKILL_FOR_DAYWORK[b.kind]}).`, wage, maxHours };
  }
  if (owner) {
    const r = getRelation(state, owner.id, p.id);
    if (r.trust <= -25 || r.affinity <= -35) return { ok: false, reason: refusalText(state, owner, "t'embaucher"), wage, maxHours };
  }
  if (b.kind === 'manor') {
    const sid = businessSettlement(state, b).stewardId;
    const steward = sid ? state.characters[sid] : undefined;
    if (steward?.alive && getRelation(state, steward.id, p.id).trust <= -25) return { ok: false, reason: refusalText(state, steward, "t'embaucher pour l'intendance"), wage, maxHours };
  }
  const r = RECIPES[b.kind];
  if (r) {
    const full = (Object.keys(r.outputs) as ItemId[]).every(it => qty(b.stock, it) >= outputCap(b, it));
    if (full) return { ok: false, reason: `${LeLieu(b.name)} croule sous les stocks : pas de travail aujourd'hui.`, wage, maxHours };
  }
  if (b.treasury < wage * Math.min(maxHours, 4)) return { ok: false, reason: `${LeLieu(b.name)} n'a pas de quoi te payer.`, wage, maxHours };
  return { ok: true, wage, maxHours };
}

export function work(state: GameState, businessId: string, hours: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const b = state.businesses[businessId];
  if (!b) return no('Établissement inconnu.');
  const chk = canWork(state, b, p);
  if (!chk.ok) return no(chk.reason!);
  const h = Math.max(1, Math.min(Math.floor(hours), chk.maxHours));
  const before = p.money, unpaidBefore = p.unpaidWages;
  const skill = WORK_SKILL[b.kind];
  const skillBefore = p.skills[skill];
  const workLoc = b.kind === 'manor' ? businessSettlement(state, b).squareId : b.locationId;
  const prevLoc = p.locationId;
  p.locationId = workLoc;
  p.activity = { kind: 'work', locationId: workLoc, targetId: b.id, since: state.time, wage: chk.wage, note: `Travaille ${aLieu(b.name)}` };
  // Le temps avance : chaque heure franchie produit du travail réel et un salaire versé par la caisse.
  // h heures = exactement h frontières d'heure franchies = h heures de travail simulées.
  const minutes = h * 60;
  advanceTime(state, minutes);
  p.locationId = prevLoc;
  if (p.alive) p.activity = { kind: 'idle', locationId: p.locationId, since: state.time, note: 'Libre' };
  const earned = p.money - before;
  const unpaid = p.unpaidWages - unpaidBefore;
  if (b.ownerId) modifyRelation(state, b.ownerId, p.id, 2, 3);
  const ev = logEvent(state, {
    type: 'work', actorId: p.id, businessId: b.id, locationId: b.locationId, importance: 1,
    text: `Tu travailles ${h} h ${aLieu(b.name)} et gagnes ${earned} d.${unpaid ? ` ${unpaid} d restent impayés.` : ''}`,
    data: { hours: h, earned },
  });
  const gained = p.skills[skill] - skillBefore;
  return ok(`Tu travailles ${h} h ${aLieu(b.name)}. Salaire perçu : ${earned} d${unpaid ? ` (${unpaid} d impayés)` : ''}.${gained ? ` ${SKILL_NAMES[skill]} +${gained}.` : ''}`, minutes, [ev.id]);
}

// ── Commerce ────────────────────────────────────────────────

export function buy(state: GameState, businessId: string, item: ItemId, n: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const b = state.businesses[businessId];
  if (!b || p.locationId !== b.locationId) return no("Tu n'es pas sur place.");
  if (!b.sells.includes(item)) return no(`${LeLieu(b.name)} ne vend pas cela.`);
  if (!isOpen(b, toDate(state.time).hour)) return no(`${LeLieu(b.name)} est fermé${accord(b.name)}.`);
  if (tradeRefusal(state, b, p)) return no(refusalText(state, state.characters[b.ownerId!], 'te vendre quoi que ce soit'));
  if (qty(b.stock, item) < n) return no(`Il ne reste que ${qty(b.stock, item)} ${ITEMS[item].plural}.`);
  if (weightOf(p.inventory) + n * WEIGHT[item] > carryCapacity(p)) return no(`Ta besace est pleine (${weightOf(p.inventory)}/${carryCapacity(p)}). Range des biens dans un logement ou vends-en.`);
  const price = priceForCharacter(state, b, p, item, 'buy');
  if (p.money < price * n) return no(`Il te faut ${price * n} d, tu n'as que ${p.money} d.`);
  trade(state, P.c(p.id), P.b(b.id), item, n, price);
  gainXp(state, p, 'commerce', 0.5);
  if (b.ownerId) modifyRelation(state, b.ownerId, p.id, 1, 1);
  const ev = logEvent(state, { type: 'trade', actorId: p.id, businessId: b.id, importance: 1,
    text: `Tu achètes ${n} ${n > 1 ? ITEMS[item].plural : ITEMS[item].name} ${aLieu(b.name)} pour ${price * n} d.` });
  finish(state, p, 5);
  return ok(ev.text, 5, [ev.id]);
}

export function sellOffer(state: GameState, b: Business, p: Character, item: ItemId): number {
  return priceForCharacter(state, b, p, item, 'sell');
}

export function sell(state: GameState, businessId: string, item: ItemId, n: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const b = state.businesses[businessId];
  if (!b || p.locationId !== b.locationId) return no("Tu n'es pas sur place.");
  if (!b.buys.includes(item)) return no(`${LeLieu(b.name)} n'achète pas de ${ITEMS[item].plural}.`);
  if (!isOpen(b, toDate(state.time).hour)) return no(`${LeLieu(b.name)} est fermé${accord(b.name)}.`);
  if (tradeRefusal(state, b, p)) return no(refusalText(state, state.characters[b.ownerId!], 'faire affaire avec toi'));
  if (qty(p.inventory, item) < n) return no("Tu n'as pas cette quantité.");
  if (qty(b.stock, item) + n > outputCap(b, item)) return no(`${LeLieu(b.name)} a déjà assez de ${ITEMS[item].plural}.`);
  const price = sellOffer(state, b, p, item);
  if (b.treasury < price * n) return no(`${LeLieu(b.name)} n'a pas assez d'argent en caisse.`);
  trade(state, P.b(b.id), P.c(p.id), item, n, price);
  gainXp(state, p, 'commerce', 0.5);
  const ev = logEvent(state, { type: 'trade', actorId: p.id, businessId: b.id, importance: 1,
    text: `Tu vends ${n} ${n > 1 ? ITEMS[item].plural : ITEMS[item].name} ${aLieu(b.name)} pour ${price * n} d.` });
  finish(state, p, 5);
  return ok(ev.text, 5, [ev.id]);
}

// ── Soins de soi ────────────────────────────────────────────

export function eat(state: GameState, pick?: ItemId): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const food = pickFood(state, p, pick);
  if (!food) return no("Tu n'as rien à manger.");
  if (p.needs.hunger < 5) return no("Tu n'as pas faim.");
  eatFood(state, p, food);
  finish(state, p, 15);
  return ok(`${food === 'bread' ? 'Tu manges une miche de pain' : 'Tu te prépares une bouillie de grain'}. Faim : ${Math.round(p.needs.hunger)}.`, 15);
}

export function drinkAle(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if (qty(p.inventory, 'ale') < 1) return no("Tu n'as pas de bière.");
  if (p.inventory.ale) { p.inventory.ale -= 1; if (!p.inventory.ale) delete p.inventory.ale; }
  state.ledger.consumed.ale = (state.ledger.consumed.ale ?? 0) + 1;
  p.needs.social = clamp(p.needs.social + 10, 0, 100);
  p.needs.hunger = clamp(p.needs.hunger - 4, 0, 100);
  finish(state, p, 20);
  return ok('Tu bois une chope de bière.', 20);
}

export type SleepMode = 'home' | 'inn' | 'barn' | 'rough';
export const INN_BED_PRICE = 12;

/** Le couchage de la touche D : le premier possible, sauf un lit payant qui entamerait ce que coûte la nuit
 *  (train de vie, solde des hommes d'armes, cette nuit et la suivante) : un joueur à 23 d payait 12 d et perdait son mercenaire (playtest C99). */
export function defaultSleep(state: GameState): SleepMode | undefined {
  const p = player(state);
  const opts = sleepOptions(state).filter(o => o.ok);
  const nightly = lifestyleCost(p) + retinue(state, p).length * RETINUE_PAY;
  // garder de quoi payer cette nuit et la suivante : sans quoi les hommes partent dès le lendemain soir
  const pick = opts.find(o => o.mode !== 'inn' || p.money - INN_BED_PRICE >= 2 * nightly);
  return (pick ?? opts[0])?.mode;
}

export function sleepOptions(state: GameState): { mode: SleepMode; label: string; ok: boolean; reason?: string }[] {
  const p = player(state);
  const loc = state.locations[p.locationId];
  const out: { mode: SleepMode; label: string; ok: boolean; reason?: string }[] = [];
  const home = propertiesAt(state, loc.id).find(pr => hasAccess(pr, p));
  // le foyer : là où l'on vit (celui du conjoint après les noces), même sans bail à son nom
  const spouse = p.spouseId ? state.characters[p.spouseId] : undefined;
  const household = !home && loc.kind !== 'square' && loc.kind !== 'road' && (loc.id === p.homeId || (!!spouse?.alive && loc.id === spouse.homeId));
  if (home) out.push({ mode: 'home', label: `Dormir chez toi (${home.name})`, ok: true });
  else if (household) out.push({ mode: 'home', label: `Dormir au foyer${spouse?.alive ? ` avec ${spouse.firstName}` : ''}`, ok: true });
  const inn = loc.kind === 'tavern' ? businessesAt(state, loc.id).find(b => b.kind === 'tavern') : undefined;
  if (inn && !home && !household) {
    const refuse = tradeRefusal(state, inn, p);
    out.push({ mode: 'inn', label: `Louer un lit (${INN_BED_PRICE} d)`, ok: !refuse && p.money >= INN_BED_PRICE,
      reason: refuse ? refusalText(state, state.characters[inn.ownerId!], 'te louer un lit') : p.money < INN_BED_PRICE ? 'Pas assez d’argent.' : undefined });
  }
  const farm = loc.kind === 'farm' ? businessesAt(state, loc.id).find(b => b.kind === 'farm') : undefined;
  if (farm) {
    const r = farm.ownerId ? getRelation(state, farm.ownerId, p.id) : { affinity: 0, trust: 0 };
    out.push({ mode: 'barn', label: 'Dormir dans la grange', ok: r.affinity > -10 && r.trust > -15,
      reason: r.affinity <= -10 || r.trust <= -15 ? `${farm.ownerId ? state.characters[farm.ownerId].firstName : 'Le fermier'} ne veut pas de toi dans sa grange.` : undefined });
  }
  out.push({ mode: 'rough', label: 'Dormir à la belle étoile', ok: true });
  return out;
}

/**
 * Quand on ne peut dormir que dehors, le lit le plus proche dans la localité : chez soi, sinon l'auberge si l'on a de
 * quoi payer (playtest C115 : arrivée à Saint-Aubin sur le quai, 170 d en poche, nuit à même le sol sans savoir
 * que l'auberge était à quelques minutes).
 */
export function nearbyBed(state: GameState): { locationId: string; name: string; minutes: number; price: number } | undefined {
  const p = player(state);
  if (sleepOptions(state).some(o => o.ok && o.mode !== 'rough')) return undefined;
  const sid = settlementIdOf(state, p.locationId);
  const here = (id: string) => state.locations[id] && id !== p.locationId && settlementIdOf(state, id) === sid;
  const homes = state.properties.filter(pr => hasAccess(pr, p) && here(pr.locationId))
    .map(pr => ({ locationId: pr.locationId, name: pr.name, price: 0 }));
  const inns = p.money >= INN_BED_PRICE ? state.businessOrder.map(id => state.businesses[id])
    .filter(b => b.kind === 'tavern' && here(b.locationId) && !tradeRefusal(state, b, p))
    .map(b => ({ locationId: b.locationId, name: b.name, price: INN_BED_PRICE })) : [];
  const best = [...homes, ...inns].map(x => ({ ...x, minutes: travelMinutes(state, p.locationId, x.locationId) }))
    .sort((a, b) => a.price - b.price || a.minutes - b.minutes)[0];
  return best;
}

/** Durée du sommeil : la nuit entière à partir de 17 h (jusqu'à 6 h), sinon une sieste de 4 heures. */
export function sleepMinutes(state: GameState): number {
  const d = toDate(state.time);
  return d.hour >= 17 || d.hour < 5 ? minutesUntilHour(state.time, 6) : 4 * 60;
}

export function sleep(state: GameState, mode: SleepMode): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const opt = sleepOptions(state).find(o => o.mode === mode);
  if (!opt) return no('Impossible de dormir ainsi ici.');
  if (!opt.ok) return no(opt.reason ?? 'Impossible.');
  if (p.needs.energy >= 95) return no("Tu n'as pas sommeil.");
  const minutes = sleepMinutes(state);
  const quality = mode === 'inn' || mode === 'home' ? 1 : mode === 'barn' ? 0.75 : 0.5;
  let paid = '';
  if (mode === 'inn') {
    const inn = businessesAt(state, p.locationId).find(b => b.kind === 'tavern')!;
    transferMoney(state, P.c(p.id), P.b(inn.id), INN_BED_PRICE);
    paid = ` (${INN_BED_PRICE} d)`;
  }
  p.activity = { kind: 'sleep', locationId: p.locationId, since: state.time, quality, note: 'Dort' };
  const e0 = p.needs.energy;
  finish(state, p, minutes);
  const where = mode === 'home' ? (propertiesAt(state, p.locationId).some(pr => hasAccess(pr, p)) ? 'chez toi' : 'au foyer') : mode === 'inn' ? 'dans un lit de l’auberge' : mode === 'barn' ? 'dans la paille de la grange' : 'à même le sol';
  return ok(`Tu dors ${formatDuration(minutes)} ${where}${paid}. Énergie ${Math.round(e0)} → ${Math.round(p.needs.energy)}.`, minutes);
}

export function wait(state: GameState, minutes: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  p.activity = { kind: 'idle', locationId: p.locationId, since: state.time, note: 'Attend' };
  finish(state, p, minutes);
  return ok(`Tu laisses passer ${formatDuration(minutes)}.`, minutes);
}

/** Où et comment chaque compétence s'exerce (une heure, au lieu qui convient). */
export const PRACTICE: Record<SkillId, { kinds: string[]; note: string; label: string; you: string }> = {
  combat: { kinds: ['square'], note: 'S’entraîne au bâton', label: 'Manier le bâton', you: 'Tu t’entraînes une heure au bâton.' },
  commandement: { kinds: ['square'], note: 'Étudie l’ordre de bataille', label: 'Exercer le commandement', you: 'Tu étudies une heure l’ordre de bataille.' },
  discretion: { kinds: ['square'], note: 'S’exerce à passer inaperçu', label: 'S’exercer à la discrétion', you: 'Tu t’exerces une heure à passer inaperçu dans la foule.' },
  agriculture: { kinds: ['farm', 'woodlot', 'mine'], note: 'S’exerce aux travaux des champs', label: 'S’exercer aux travaux', you: 'Tu t’exerces une heure aux gestes du métier.' },
  artisanat: { kinds: ['forge', 'bakery'], note: 'S’exerce à l’établi', label: 'S’exercer à l’artisanat', you: 'Tu t’exerces une heure à l’établi.' },
  commerce: { kinds: ['market'], note: 'Observe les marchands et leurs comptes', label: 'Étudier le négoce', you: 'Tu observes une heure les marchands et leurs comptes.' },
  gestion: { kinds: ['manor'], note: 'Étudie les registres de l’intendance', label: 'Étudier les registres', you: 'Tu étudies une heure les registres de l’intendance.' },
  medecine: { kinds: ['farm', 'woodlot'], note: 'Étudie les simples', label: 'Étudier les simples', you: 'Tu passes une heure à reconnaître les simples et leurs vertus.' },
  diplomatie: { kinds: ['tavern'], note: 'S’exerce à l’art de la parole', label: 'S’exercer à la parole', you: 'Tu t’exerces une heure à l’art de la parole.' },
};

/** Compétences qu'on peut exercer là où se trouve le joueur. */
export function practicableHere(state: GameState): SkillId[] {
  const kind = state.locations[player(state).locationId]?.kind;
  return (Object.keys(PRACTICE) as SkillId[]).filter(k => PRACTICE[k].kinds.includes(kind));
}

/** S'exercer une heure : toute compétence progresse jusqu'à 100 pour qui s'entraîne assez. */
export function train(state: GameState, skill: SkillId = 'combat'): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const def = PRACTICE[skill];
  if (!def.kinds.includes(state.locations[p.locationId].kind)) {
    return no(skill === 'combat' ? "On s'entraîne aux armes sur la place centrale." : `${SKILL_NAMES[skill]} : cela s'exerce ${def.kinds.map(k => KIND_PLACE[k] ?? k).join(' ou ')}.`);
  }
  if (p.needs.energy < 20) return no(`Tu es trop fatigué${p.sex === 'F' ? 'e' : ''} pour t’entraîner.`);
  if (p.skills[skill] >= 100) return no(`Tu as atteint la maîtrise complète en ${SKILL_NAMES[skill]} (100).`);
  const before = p.skills[skill];
  p.activity = { kind: 'train', locationId: p.locationId, since: state.time, note: def.note };
  gainXp(state, p, skill, 1.6);
  finish(state, p, 60);
  return ok(`${def.you}${p.skills[skill] > before ? ` ${SKILL_NAMES[skill]} ${p.skills[skill]}.` : ''}`, 60);
}
const KIND_PLACE: Record<string, string> = { square: 'sur la place', farm: 'à la ferme', woodlot: 'au bois', mine: 'à la mine', forge: 'à la forge', bakery: 'au fournil', market: 'à la halle', manor: 'à l’intendance', tavern: 'à l’auberge' };

/** Ramasser du bois mort en lisière : maigre revenu mais accessible à tous. */
export function forage(state: GameState, hours: number, item: 'wood' | 'grain' = 'wood'): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if (state.locations[p.locationId].kind !== 'woodlot') return no(item === 'wood' ? 'Le bois mort se ramasse au Bois de la Combe.' : 'Racines et baies se cherchent en forêt.');
  const d = toDate(state.time);
  if (d.hour < 6 || d.hour >= 20) return no('Il fait trop sombre pour ramasser du bois.');
  if (p.needs.energy < 15) return no(`Tu es trop épuisé${p.sex === 'F' ? 'e' : ''}.`);
  const h = Math.max(1, Math.min(Math.floor(hours), 20 - d.hour));
  const before = qty(p.inventory, item);
  p.activity = { kind: 'forage', locationId: p.locationId, since: state.time, note: item === 'wood' ? 'Ramasse du bois mort' : 'Cherche racines et baies', item };
  finish(state, p, h * 60);
  const got = qty(p.inventory, item) - before;
  if (item === 'grain') return ok(`Tu fouilles les sous-bois pendant ${h} h : ${got ? `de quoi faire ${got} ration${got > 1 ? 's' : ''} de bouillie (comptée comme grain)` : 'presque rien, la forêt est avare en cette saison'}.`, h * 60);
  return ok(`Tu ramasses du bois mort pendant ${h} h : ${got} fagot${got > 1 ? 's' : ''}.${got === 0 ? ' Le bois sec se fait rare sous tes doigts inexpérimentés.' : ''}`, h * 60);
}

// ── Interactions sociales ───────────────────────────────────

export type TalkKind = 'chat' | 'news' | 'compliment' | 'insult' | 'gift_bread' | 'gift_coins' | 'ask_help';

export function canTalk(state: GameState, npcId: string): string | null {
  const p = player(state);
  const n = state.characters[npcId];
  if (!n || !n.alive) return "Cette personne n'est plus de ce monde.";
  // dire où la personne est allée : après deux heures de noces, « n'est pas ici » laissait le joueur sans piste (playtest C51)
  if (n.locationId !== p.locationId) return `${n.firstName} n’est plus là : ${n.sex === 'F' ? 'elle' : 'il'} est ${ouLieu(state.locations[n.locationId])}${n.activity.note ? ` (${n.activity.note.charAt(0).toLowerCase()}${n.activity.note.slice(1)})` : ''}.`;
  if (n.activity.kind === 'sleep') return `${n.firstName} dort.`;
  return null;
}

export function talk(state: GameState, npcId: string, kind: TalkKind): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const err = canTalk(state, npcId);
  if (err) return no(err);
  const n = state.characters[npcId];
  const rel = getRelation(state, n.id, p.id);
  const recent = rel.lastInteraction >= 0 && state.time - rel.lastInteraction < 6 * 60;
  const busy = n.activity.kind === 'work';
  const witnesses = charactersAt(state, p.locationId).map(c => c.id);
  let msg = '';
  let minutes = 10;
  const events: string[] = [];

  switch (kind) {
    case 'chat': {
      minutes = 20;
      let delta = (p.attributes.charisme - 5) * 0.8 + p.skills.diplomatie / 20 + (rand(state) * 5 - 1.5) + (festivalTonight(state, p.locationId) && state.locations[p.locationId].kind === 'tavern' ? 3 : 0);
      if (hasTrait(n, 'sociable')) delta += 2;
      if (hasTrait(n, 'timide')) delta -= 1;
      if (hasTrait(n, 'colerique') && chance(state, 0.2)) delta -= 4;
      if (busy) delta -= 1.5;
      if (recent) delta *= 0.4;
      const d = Math.round(delta);
      modifyRelation(state, n.id, p.id, d, d > 0 ? 1 : 0);
      p.needs.social = clamp(p.needs.social + 12, 0, 100);
      gainXp(state, p, 'diplomatie', 1);
      msg = `${greeting(state, n)} ` + (busy ? `${n.firstName} te répond entre deux tâches. ` : '') +
        (d >= 3 ? 'La conversation est chaleureuse.' : d > 0 ? 'Vous échangez quelques mots agréables.' : d === 0 ? 'La conversation reste polie, sans plus.' : 'L’échange tourne court.') +
        ` (affinité ${d >= 0 ? '+' : ''}${d})`;
      break;
    }
    case 'news': {
      minutes = 15;
      const shared = shareRumor(state, n, p);
      if (rel.affinity < -20) msg = fem(n, `${n.firstName} n'a aucune envie de te parler.`);
      else if (shared) { msg = `${n.firstName} te raconte : « ${shared.text} »`; events.push(shared.id); }
      else msg = `${n.firstName} n'a rien de nouveau à t'apprendre.`;
      break;
    }
    case 'compliment': {
      minutes = 5;
      if (recent && chance(state, 0.5)) {
        modifyRelation(state, n.id, p.id, -1, -3);
        msg = `${n.firstName} trouve tes flatteries un peu trop insistantes. (confiance -3)`;
      } else {
        const d = randInt(state, 2, 5) + Math.round(p.attributes.charisme / 4);
        modifyRelation(state, n.id, p.id, d, 0);
        msg = `${n.firstName} accueille ton compliment avec plaisir. (affinité +${d})`;
      }
      break;
    }
    case 'insult': {
      minutes = 5;
      modifyRelation(state, n.id, p.id, -18, -8);
      const ev = logEvent(state, { type: 'insult', actorId: p.id, targetId: n.id, locationId: p.locationId, importance: 2,
        text: `Tu insultes publiquement ${fullName(n)} ${ouLieu(state.locations[p.locationId])}.`, witnesses });
      for (const w of witnesses) if (w !== n.id) applyBeliefEffect(state, w, ev);
      events.push(ev.id);
      msg = `Tu insultes ${n.firstName}. (affinité -18, confiance -8)`;
      if (hasTrait(n, 'colerique') && getRelation(state, n.id, p.id).affinity < -25) {
        const dmg = randInt(state, 4, 9) + Math.max(0, n.attributes.force - p.attributes.force) - Math.floor(p.skills.combat / 20);
        const hurt = Math.max(1, dmg);
        p.health = clamp(p.health - hurt, 0, 100);
        const ev2 = logEvent(state, { type: 'argument', actorId: n.id, targetId: p.id, locationId: p.locationId, importance: 2, causeIds: [ev.id],
          text: `${fullName(n)}, furieu${n.sex === 'F' ? 'se' : 'x'}, te frappe au visage.`, witnesses });
        events.push(ev2.id);
        msg += ` Fou de rage, ${n.firstName} te frappe ! (santé -${hurt})`;
      }
      break;
    }
    case 'gift_bread': {
      minutes = 5;
      if (!transferItem(state, P.c(p.id), P.c(n.id), 'bread', 1)) return no("Tu n'as pas de pain à offrir.");
      const hungry = n.needs.hunger > 50;
      const d = hungry ? 14 : 6;
      modifyRelation(state, n.id, p.id, d, hungry ? 8 : 3);
      const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: n.id, locationId: p.locationId, importance: 2,
        text: `Tu offres une miche de pain à ${fullName(n)}${hungry ? ', qui avait faim' : ''}.`, witnesses });
      events.push(ev.id);
      if (hungry) eatFood(state, n);
      msg = `${n.firstName} accepte ton pain${hungry ? ' et le dévore aussitôt' : ''}. (affinité +${d})`;
      break;
    }
    case 'gift_coins': {
      minutes = 5;
      const amount = 10;
      if (!transferMoney(state, P.c(p.id), P.c(n.id), amount)) return no(`Il te faut ${amount} d.`);
      const poor = n.money < 30;
      const d = poor ? 12 : 4;
      modifyRelation(state, n.id, p.id, d, poor ? 6 : 2);
      const ev = logEvent(state, { type: 'gift', actorId: p.id, targetId: n.id, locationId: p.locationId, importance: 2,
        text: `Tu donnes ${amount} deniers à ${fullName(n)}.`, witnesses });
      events.push(ev.id);
      msg = `${n.firstName} ${poor ? 'te remercie avec émotion' : 'empoche les pièces'}. (affinité +${d})`;
      break;
    }
    case 'ask_help': {
      minutes = 10;
      const generous = hasTrait(n, 'genereux') ? 20 : hasTrait(n, 'avare') ? -30 : 0;
      const score = rel.affinity + rel.trust / 2 + generous + (p.needs.hunger > 60 ? 10 : 0);
      if (score >= 25 && qty(n.inventory, 'bread') >= 2) {
        transferItem(state, P.c(n.id), P.c(p.id), 'bread', 1);
        modifyRelation(state, n.id, p.id, -2, 0);
        const ev = logEvent(state, { type: 'help', actorId: n.id, targetId: p.id, locationId: p.locationId, importance: 2,
          text: `${fullName(n)} te donne une miche de pain.`, witnesses });
        events.push(ev.id);
        modifyRelation(state, p.id, n.id, 10, 8);
        msg = `${n.firstName} te tend une miche de pain. (affinité -2 : un service rendu se paie)`;
      } else if (score >= 25) {
        msg = `${n.firstName} voudrait t'aider, mais n'a pas de pain à partager.`;
      } else {
        modifyRelation(state, n.id, p.id, -3, -1);
        msg = fem(n, `${n.firstName} refuse : il ne te connaît pas assez pour te faire la charité. (affinité -3)`);
      }
      break;
    }
  }
  p.activity = { kind: 'talk', locationId: p.locationId, targetId: n.id, since: state.time, note: `Parle avec ${n.firstName}` };
  finish(state, p, minutes);
  return ok(msg, minutes, events);
}

// ── Argent, contrats et commandes (phase 2) ─────────────────

export function askLoan(state: GameState, npcId: string, amount: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const err = canTalk(state, npcId);
  if (err) return no(err);
  const n = state.characters[npcId];
  const t = loanTerms(state, n, p, amount);
  if (!t.ok) {
    finish(state, p, 10);
    return { ok: false, message: t.reason!, minutes: 10 };
  }
  const loan = createLoan(state, n, p, t, 'pour se lancer', charactersAt(state, p.locationId).map(c => c.id));
  finish(state, p, 15);
  return ok(`${n.firstName} te prête ${amount} d. Tu devras rendre ${t.totalDue} d en ${t.weeks} versements hebdomadaires de ${t.installment} d (${Math.round(t.weeklyRate * 100)} % par semaine). En cas de défaut, ${n.firstName} saisira tes biens.`, 15, loan ? [] : undefined);
}

/** Le joueur prête à un PNJ, à 5 % par semaine sur 4 semaines. Le PNJ n'accepte que s'il en a besoin. */
export function lendMoney(state: GameState, npcId: string, amount: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const err = canTalk(state, npcId);
  if (err) return no(err);
  const n = state.characters[npcId];
  if (p.money < amount) return no(`Il te faut ${amount} d.`);
  const needs = n.money < 30 || ownedBusinesses(state, n).some(b => businessInTrouble(b));
  if (!needs) return no(`${n.firstName} n'a pas besoin d'emprunter.`);
  if (getRelation(state, n.id, p.id).affinity < -10) return no(fem(n, `${n.firstName} préfère ne rien te devoir.`));
  if (activeLoans(state, { borrowerId: n.id, lenderId: p.id }).length) return no(`${n.firstName} te doit déjà de l'argent.`);
  const weeks = 4, rate = 0.05, totalDue = Math.round(amount * (1 + rate * weeks));
  const loan = createLoan(state, p, n, { ok: true, amount, weeklyRate: rate, weeks, totalDue, installment: Math.ceil(totalDue / weeks) }, 'pour joindre les deux bouts');
  if (!loan) return no('Le prêt n’a pas pu être conclu.');
  modifyRelation(state, n.id, p.id, 6, 4);
  finish(state, p, 10);
  return ok(`Tu prêtes ${amount} d à ${n.firstName}, qui te rendra ${totalDue} d en ${weeks} semaines. S'il ne paie pas, tu pourras saisir ses biens.`, 10);
}

export function repayLoan(state: GameState, loanId: string, amount?: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const loan = state.loans.find(l => l.id === loanId);
  if (!loan || loan.status !== 'active' || loan.borrowerId !== p.id) return no('Aucune dette de ce nom.');
  const paid = repay(state, loan, amount ?? loan.remaining);
  if (!paid) return no("Tu n'as pas d'argent à rendre.");
  const lender = state.characters[loan.lenderId];
  finish(state, p, 5);
  return ok((loan.status as string) === 'repaid' ? `Tu soldes ta dette envers ${lender.firstName}. Ta parole est tenue.` : `Tu verses ${paid} d à ${lender.firstName}. Reste dû : ${loan.remaining} d.`, 5);
}

/** Profiter de la fête de saison : chope offerte par l'intendance. */
export function feastDrink(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const tavern = businessesAt(state, p.locationId).find(b => b.kind === 'tavern');
  if (!tavern) return no('La fête a lieu à l’auberge.');
  if (!festivalTonight(state, p.locationId)) return no("Il n'y a pas de fête ce soir.");
  const f = festivalAt(state, tavern.locationId)!;
  const served = serveFestivalAle(state, p, tavern);
  // Les chopes offertes partent vite : qui arrive tard se mêle quand même à la fête, une fois par soir (playtest C77).
  if (!served && f.playerJoined) return no('Les chopes offertes sont toutes servies, et tu as déjà fait le tour des convives.');
  f.playerJoined = true;
  if (served) p.needs.hunger = clamp(p.needs.hunger - 4, 0, 100);
  else p.needs.social = clamp(p.needs.social + 10, 0, 100);
  for (const c of charactersAt(state, p.locationId)) if (c.activity.kind === 'socialize') modifyRelation(state, c.id, p.id, 1, 0);
  finish(state, p, 30);
  return ok(served
    ? `Tu trinques avec le village à la ${f.name.toLowerCase()}. Les convives présents te voient d'un œil plus amical.`
    : `Les chopes offertes sont déjà toutes bues, mais tu te mêles à la ${f.name.toLowerCase()} : chansons, danses et poignées de main. Les convives présents te voient d'un œil plus amical.`, 30);
}

export function applyForJob(state: GameState, businessId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const r = signContract(state, businessId);
  if (r.ok) finish(state, player(state), 15);
  return { ...r, minutes: r.ok ? 15 : 0 };
}

export function quitJob(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  return resign(state);
}

export function takeOrder(state: GameState, orderId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const r = acceptOrder(state, orderId);
  if (r.ok) finish(state, player(state), r.minutes);
  return r;
}

export function deliver(state: GameState, orderId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const r = deliverOrder(state, orderId);
  if (r.ok) finish(state, player(state), r.minutes);
  return r;
}

// ── Logements et entreprises (phase 3) ──────────────────────

/** Enveloppe une action de module : le temps passe seulement si elle réussit. */
function timed(state: GameState, fn: () => ActionResult): ActionResult {
  const g = guard(state); if (g) return g;
  const r = fn();
  if (r.ok && r.minutes > 0) finish(state, player(state), r.minutes);
  return r;
}
export const rentHome = (state: GameState, id: string) => timed(state, () => rentProperty(state, id));
export const leaveHome = (state: GameState, id: string) => timed(state, () => leaveProperty(state, id));
export const buyHome = (state: GameState, id: string) => timed(state, () => buyProperty(state, id));
export const store = (state: GameState, id: string, item: ItemId, n: number) => timed(state, () => deposit(state, id, item, n));
export const takeOut = (state: GameState, id: string, item: ItemId, n: number) => timed(state, () => withdraw(state, id, item, n));
export const purchaseBusiness = (state: GameState, id: string) => timed(state, () => buyBusinessAsPlayer(state, id));
export const ownerOrder = (state: GameState, id: string, order: OwnerOrder) => timed(state, () => manage(state, id, order));
export const sellOwnBusiness = (state: GameState, id: string) => timed(state, () => sellBusinessAsPlayer(state, id));
export const found = (state: GameState, kind: BusinessKind, capital: number) => timed(state, () => foundAsPlayer(state, kind, capital));

// ── Crime ───────────────────────────────────────────────────

export function steal(state: GameState, businessId: string, item: ItemId): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const b = state.businesses[businessId];
  if (!b) return no('Établissement inconnu.');
  const out = attemptTheft(state, p, b, item, 1);
  if ('error' in out) return no(out.error);
  finish(state, p, 10);
  if (out.success) {
    learnEvent(state, p.id, out.event.id);
    return ok(`Personne ne t'a vu${p.sex === 'F' ? 'e' : ''} : tu dérobes ${ITEMS[item].one} ${aLieu(b.name)}.`, 10, [out.event.id]);
  }
  const names = out.detectedBy.map(id => state.characters[id].firstName);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : names[0];
  const seen = `${names.length > 1 ? "t'ont" : "t'a"} vu${p.sex === 'F' ? 'e' : ''}`;
  // playtest C108 : « on te chasse » te met vraiment dehors, sur la place (on restait dans la boutique à revoler)
  if (out.chased) p.locationId = businessSettlement(state, b).squareId;
  const chased = out.fine ? ` Le garde t'inflige ${out.fine} d d'amende.` : out.chased ? ` On te jette dehors sans ménagement (santé -6) : te voilà sur la place, et recherch${p.sex === 'F' ? 'ée' : 'é'} pour vol.` : " Faute d'argent à saisir, le garde te jette une nuit au cachot.";
  return ok(`Pris sur le fait ! ${who} ${seen}.${chased}${out.fired ? ` Tu perds ta place ${aLieu(b.name)}.` : ''}`, 10, [out.event.id]);
}
