// ─────────────────────────────────────────────────────────────
// Contrats : place salariée du joueur et commandes d'approvisionnement.
// ─────────────────────────────────────────────────────────────
import { ITEMS, PROFESSION_BY_BUSINESS, SKILL_NAMES, WORK_SKILL } from './data';
import { askPrice, fireEmployee, P, reserveFor, trade, transferItem, transferMoney } from './economy';
import { recordIOU } from './finance';
import { chronicle, getEvent, logEvent } from './events';
import { refusalText } from './narrative';
import { getRelation, localReputation, modifyRelation, reputationLabel, REP_BAD, REP_GOOD } from './social';
import { toDate } from './time';
import type { ActionResult, Business, Character, GameState, Grade, ItemId, JobContract, SupplyOrder } from './types';
import { careerReview, gradeName, gradeWage, hiringGrade, journeymanSkill } from './career';
import { gainXp } from './skills';
import { businessesIn, fullName, newId, player, qty, roadPath, settlementIdOf, de } from './util';
import { aLieu, LeLieu } from './grammaire';

export const CONTRACT_HOURS = 24;

export function activeContract(state: GameState, workerId: string): JobContract | undefined {
  return state.contracts.find(c => c.status === 'active' && c.workerId === workerId);
}

export function contractWage(_state: GameState, b: Business, p: Character): number {
  const skill = p.skills[WORK_SKILL[b.kind]];
  return Math.max(2, Math.round(b.wage * (0.85 + skill / 100)));
}

export interface Offer { ok: boolean; reason?: string; wage: number; hours: number; grade?: Grade; /** story 006 : la réputation du lieu a ouvert la porte */ byReputation?: string }

/** Le propriétaire offrirait-il une place au joueur ? */
export function jobOffer(state: GameState, b: Business, p: Character): Offer {
  const wage = contractWage(state, b, p);
  const no = (reason: string): Offer => ({ ok: false, reason, wage, hours: CONTRACT_HOURS });
  if (activeContract(state, p.id)) return no('Tu as déjà une place. Démissionne d’abord.');
  if (b.ownerId === p.id) return no('C’est ton affaire : tu y travailles quand tu veux, sans contrat ni gages.');
  if (b.kind === 'market') return no('Le marchand ne prend pas de commis.');
  const stewardId = state.settlements[settlementIdOf(state, b.locationId)].stewardId;
  const owner = b.ownerId ? state.characters[b.ownerId] : stewardId ? state.characters[stewardId] : undefined;
  const skill = WORK_SKILL[b.kind];
  // phase 8 : sans l'expérience d'un compagnon, on entre comme apprenti (gages faibles, on apprend vite)
  const apprentice = p.skills[skill] < journeymanSkill(b);
  if (apprentice && b.kind === 'manor') return no(`L'intendance ne forme pas d'apprentis (${SKILL_NAMES[skill]} ${p.skills[skill]}/${journeymanSkill(b)}).`);
  if (owner && owner.alive) {
    const r = getRelation(state, owner.id, p.id);
    const thief = owner.knownEvents.some(id => { const e = getEvent(state, id); return e?.type === 'theft_caught' && e.actorId === p.id; });
    if (thief) return no(refusalText(state, owner, apprentice ? 'te prendre en apprentissage' : "t'engager"));
    // story 006 : un patron qui ne connaît pas encore le joueur s'en remet à ce qu'on dit de lui dans la localité
    const stranger = !owner.relations[p.id] || (r.trust < 8 && r.affinity < 8);
    const sid = settlementIdOf(state, b.locationId);
    const rep = p.isPlayer && stranger ? localReputation(state, p.id, sid) : undefined;
    const town = state.settlements[sid].name;
    const said = rep ? reputationLabel(rep.score, rep.known, p.sex).toLowerCase() : '';
    if (rep && rep.known && rep.score <= REP_BAD) return no(`À ${town}, tu es ${said} : ${owner.firstName} ne veut pas ${apprentice ? 'te prendre en apprentissage' : "t'engager"} sur ta réputation.`);
    if (r.trust < 0 || r.affinity < 0) return no(refusalText(state, owner, apprentice ? 'te prendre en apprentissage' : "t'engager"));
    const vouched = !!rep && rep.score >= REP_GOOD;
    // un maître prend un apprenti sans le connaître ; un compagnon doit d'abord avoir fait ses preuves
    // l'atout « Fils d'artisan » ouvre directement une place de compagnon, comme il le promet (playtest du 05/12, C1)
    if (!apprentice && r.trust < 8 && r.affinity < 8 && !vouched && !p.perks?.includes('fils_d_artisan')) return no(`${owner.firstName} ne te connaît pas assez : travaille d’abord quelques journées pour ${owner.sex === 'F' ? 'elle' : 'lui'}.`);
  }
  if (apprentice && !owner?.alive) return no('Il n’y a pas de maître ici pour te former.');
  // un apprenti s'ajoute au personnel (une place d'apprentissage par atelier)
  const apprenticesHere = state.contracts.filter(k => k.status === 'active' && k.businessId === b.id && k.grade === 'apprenti').length;
  if (apprentice ? apprenticesHere >= 1 || b.employees.length >= b.maxWorkers + 1 : b.employees.length >= b.maxWorkers) return no(apprentice ? `${LeLieu(b.name)} a déjà son apprenti.` : `${LeLieu(b.name)} a déjà tout son personnel.`);
  if (b.treasury < (apprentice ? 40 : reserveFor(b))) return no(`${LeLieu(b.name)} n’a pas les moyens d’embaucher.`);
  const grade: Grade = apprentice ? 'apprenti' : hiringGrade(b, p);
  // la réputation n'est dite que lorsqu'elle a fait la différence (un compagnon inconnu du patron)
  const byOwner = owner?.alive && !apprentice && !p.perks?.includes('fils_d_artisan') ? owner : undefined;
  const r = byOwner ? getRelation(state, byOwner.id, p.id) : undefined;
  const byReputation = byOwner && r && r.trust < 8 && r.affinity < 8
    ? `Tu es ${reputationLabel(localReputation(state, p.id, settlementIdOf(state, b.locationId)).score, 1, p.sex).toLowerCase()} à ${state.settlements[settlementIdOf(state, b.locationId)].name} : ${byOwner.firstName} t'engage sur ta réputation.`
    : undefined;
  return { ok: true, wage: gradeWage(b, p, grade), hours: CONTRACT_HOURS, grade, byReputation };
}

export function signContract(state: GameState, businessId: string): ActionResult {
  const p = player(state);
  const b = state.businesses[businessId];
  if (!b) return { ok: false, message: 'Établissement inconnu.', minutes: 0 };
  if (p.locationId !== b.locationId) return { ok: false, message: "Il faut te présenter sur place.", minutes: 0 };
  const o = jobOffer(state, b, p);
  if (!o.ok) return { ok: false, message: o.reason!, minutes: 0 };
  const day = toDate(state.time).day;
  const c: JobContract = {
    id: newId(state, 'k'), businessId: b.id, workerId: p.id, wage: o.wage, hoursPerWeek: o.hours, startDay: day,
    hoursThisWeek: 0, goodWeeks: 0, strikes: 0, status: 'active', grade: o.grade ?? 'compagnon',
  };
  state.contracts.push(c);
  b.employees.push(p.id);
  p.employerId = b.id;
  p.profession = b.kind === 'manor' ? 'journalier' : PROFESSION_BY_BUSINESS[b.kind];
  p.goal = { kind: 'epargner' };
  const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
  if (owner) modifyRelation(state, owner.id, p.id, 3, 3);
  const ev = logEvent(state, {
    type: 'contract', actorId: p.id, targetId: owner?.id, businessId: b.id, locationId: b.locationId, importance: 2,
    text: o.grade === 'apprenti'
      ? `Tu entres en apprentissage ${aLieu(b.name)}${owner ? ` auprès ${de(fullName(owner))}` : ''} : ${o.wage} d de l'heure.`
      : `Tu es ${p.sex === 'F' ? 'engagée' : 'engagé'} comme ${gradeName(o.grade ?? 'compagnon', p.sex).toLowerCase()} ${aLieu(b.name)} : ${o.wage} d de l'heure, ${o.hours} h par semaine au minimum.`,
    witnesses: owner ? [owner.id] : [],
  });
  if (o.grade === 'apprenti') {
    // la chronique de la famille, qui traverse les générations, garde la troisième personne
    chronicle(state, `${fullName(p)} entre en apprentissage ${aLieu(b.name)}${owner ? ` auprès ${de(fullName(owner))}` : ''} : ${o.wage} d de l'heure.`);
    return { ok: true, message: `Te voilà ${p.sex === 'F' ? 'apprentie' : 'apprenti'} ${aLieu(b.name)} : ${o.wage} d de l’heure seulement, mais tu apprends le métier deux à trois fois plus vite. À ${SKILL_NAMES[WORK_SKILL[b.kind]]} ${journeymanSkill(b)}, tu passeras ${gradeName('compagnon', p.sex).toLowerCase()}.`, minutes: 0, eventIds: [ev.id] };
  }
  return { ok: true, message: `${o.byReputation ? `${o.byReputation} ` : ''}Te voilà ${p.sex === 'F' ? 'engagée' : 'engagé'} ${aLieu(b.name)} : ${o.wage} d de l’heure, au moins ${o.hours} h par semaine. Tes heures ne dépendent plus du bon vouloir ${owner?.sex === 'F' ? 'de la patronne' : 'du patron'}.`, minutes: 0, eventIds: [ev.id] };
}

export function endContract(_state: GameState, c: JobContract, reason: string): void {
  if (c.status !== 'active') return;
  c.status = 'ended';
  c.endReason = reason;
}

export function resign(state: GameState): ActionResult {
  const p = player(state);
  const c = activeContract(state, p.id);
  if (!c) return { ok: false, message: "Tu n'as pas de place à quitter.", minutes: 0 };
  const b = state.businesses[c.businessId];
  fireEmployee(state, b, p, 'il rend son tablier', true);
  return { ok: true, message: `Tu quittes ta place ${aLieu(b.name)}.`, minutes: 0 };
}

/** Bilan hebdomadaire du contrat (chaque lundi). */
export function weeklyContractReview(state: GameState): void {
  const day = toDate(state.time).day;
  for (const c of state.contracts) {
    if (c.status !== 'active') continue;
    const b = state.businesses[c.businessId];
    const w = state.characters[c.workerId];
    const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
    const daysIn = Math.min(7, day - c.startDay);
    const required = Math.floor(c.hoursPerWeek * daysIn / 7);
    if (c.hoursThisWeek < required) {
      c.strikes += 1;
      if (owner) modifyRelation(state, owner.id, w.id, -4, -10);
      if (c.strikes >= 2) {
        fireEmployee(state, b, w, `seulement ${c.hoursThisWeek} h travaillées sur ${required} exigées`);
      } else {
        logEvent(state, {
          type: 'contract_warning', actorId: owner?.id, targetId: w.id, businessId: b.id, importance: 2,
          text: `${owner ? fullName(owner) : "L'intendance"} avertit ${fullName(w)} : ${c.hoursThisWeek} h travaillées sur ${required} exigées cette semaine.`,
          witnesses: owner ? [owner.id] : [],
        });
      }
    } else if (required > 0) {
      c.goodWeeks += 1;
      const after = c.strikes; // story 021 : le récit dit la louange qui suit un avertissement
      c.strikes = 0;
      if (owner) modifyRelation(state, owner.id, w.id, 2, 5);
      logEvent(state, {
        type: 'work_praise', actorId: w.id, targetId: owner?.id, businessId: b.id, importance: 2, data: { week: c.goodWeeks, after },
        text: `${owner ? fullName(owner) : "L'intendance"} se dit satisfait${owner?.sex === 'F' ? 'e' : ''} ${w.isPlayer ? 'de ton travail' : `du travail ${de(fullName(w))}`} ${aLieu(b.name)}.`,
        witnesses: owner ? [owner.id] : [],
      });
      // une semaine bien remplie fait progresser dans le métier, puis vient la revue de carrière
      gainXp(state, w, WORK_SKILL[b.kind], 4);
      careerReview(state, c, b, w, text => chronicle(state, text));
    }
    c.hoursThisWeek = 0;
  }
}

// ── Commandes d'approvisionnement ─────────────────────────────

export const ORDER_DAYS = 3;

export function openOrders(state: GameState, settlementId?: string): SupplyOrder[] {
  return state.orders.filter(o => o.status === 'open' && (!settlementId || settlementIdOf(state, state.businesses[o.businessId].locationId) === settlementId));
}

/** Une entreprise en pénurie affiche une commande au tableau de la place. */
export function postOrder(state: GameState, b: Business, item: ItemId): SupplyOrder | undefined {
  if (state.orders.some(o => o.businessId === b.id && o.item === item && (o.status === 'open' || o.status === 'taken'))) return undefined;
  const qtyNeeded = Math.max(3, (b.targets[item] ?? 6) - qty(b.stock, item));
  const unitPrice = Math.round(ITEMS[item].base * 1.35);
  if (b.treasury < unitPrice * Math.min(qtyNeeded, 3)) return undefined;
  const day = toDate(state.time).day;
  const o: SupplyOrder = { id: newId(state, 'o'), businessId: b.id, item, qty: qtyNeeded, delivered: 0, unitPrice, postedDay: day, deadlineDay: day + ORDER_DAYS, status: 'open' };
  state.orders.push(o);
  logEvent(state, { type: 'order_posted', businessId: b.id, locationId: state.settlements[settlementIdOf(state, b.locationId)].squareId, importance: 1,
    text: `${LeLieu(b.name)} affiche une commande : ${qtyNeeded} ${ITEMS[item].plural} à ${unitPrice} d pièce.` });
  return o;
}

export const MAX_TAKEN_ORDERS = 3;

/** Délai accordé pour une commande prise ailleurs : le voyage s'ajoute aux trois jours (phase 15). */
export function orderDelay(state: GameState, o: SupplyOrder, fromSettlement: string): number {
  const to = settlementIdOf(state, state.businesses[o.businessId].locationId);
  if (to === fromSettlement) return ORDER_DAYS;
  const path = roadPath(state, fromSettlement, to);
  return ORDER_DAYS + Math.ceil((path?.hours ?? 12) / 6);
}

export function acceptOrder(state: GameState, orderId: string): ActionResult {
  const p = player(state);
  const o = state.orders.find(x => x.id === orderId);
  if (!o || o.status !== 'open') return { ok: false, message: 'Cette commande n’est plus disponible.', minutes: 0 };
  if (state.businesses[o.businessId]?.ownerId === p.id) return { ok: false, message: 'C’est la commande de ta propre affaire : vends-lui directement tes marchandises, ou dépose de l’argent pour qu’elle en achète.', minutes: 0 };
  // phase 15 : les marchands colportent les commandes ; chaque place affiche celles de toute la région
  const here = settlementIdOf(state, p.locationId);
  const there = settlementIdOf(state, state.businesses[o.businessId].locationId);
  if (state.locations[p.locationId].kind !== 'square') return { ok: false, message: 'Le tableau des commandes se consulte sur la place d’une localité.', minutes: 0 };
  if (here !== there && !roadPath(state, here, there)) return { ok: false, message: 'Aucune route ne mène là-bas.', minutes: 0 };
  if (state.orders.filter(x => x.takerId === p.id && x.status === 'taken').length >= MAX_TAKEN_ORDERS) return { ok: false, message: `Tu as déjà ${MAX_TAKEN_ORDERS} commandes en cours.`, minutes: 0 };
  const days = orderDelay(state, o, here);
  o.status = 'taken';
  o.takerId = p.id;
  o.deadlineDay = toDate(state.time).day + days;
  const b = state.businesses[o.businessId];
  return { ok: true, message: `Tu t'engages à livrer ${o.qty} ${ITEMS[o.item].plural} ${aLieu(b.name)}${here !== there ? ` (${state.settlements[there].name})` : ''} d'ici ${days} jours (${o.unitPrice} d pièce).${here !== there ? ' Tu peux les porter toi-même, ou les envoyer par charrette : le charretier livrera la commande avant de vendre le reste.' : ''}`, minutes: 5 };
}

/**
 * Paiement d'une livraison de `n` unités (déjà remises au client) : caisse, puis bourse du propriétaire,
 * puis reconnaissance de dette. Clôt la commande quand tout est livré. Renvoie le détail du paiement.
 */
export function settleDelivery(state: GameState, o: SupplyOrder, taker: Character, n: number): string {
  const b = state.businesses[o.businessId];
  const due = n * o.unitPrice;
  const cash = Math.min(due, b.treasury);
  transferMoney(state, P.b(b.id), P.c(taker.id), cash);
  o.delivered += n;
  let note = `${cash} d reçus`;
  const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
  if (cash < due && owner && owner.id !== taker.id) {
    // Le propriétaire signe une reconnaissance de dette, sans intérêt
    const rest = due - cash;
    const fromPurse = Math.min(owner.money, rest);
    transferMoney(state, P.c(owner.id), P.c(taker.id), fromPurse);
    if (fromPurse) note += `, ${fromPurse} d payés par ${owner.firstName} de sa poche`;
    const still = rest - fromPurse;
    if (still > 0) {
      recordIOU(state, taker, owner, still, `pour la commande de ${ITEMS[o.item].plural}`);
      note += `, ${still} d reconnus en dette par ${owner.firstName}`;
    }
  }
  if (o.delivered >= o.qty) {
    o.status = 'done';
    if (owner) modifyRelation(state, owner.id, taker.id, 4, 6);
    logEvent(state, { type: 'order_done', actorId: taker.id, targetId: owner?.id, businessId: b.id, importance: 2,
      text: `${fullName(taker)} livre la commande de ${o.qty} ${ITEMS[o.item].plural} ${aLieu(b.name)}.`, witnesses: owner ? [owner.id] : [] });
  }
  return note;
}

/** Livraison (totale ou partielle). Une caisse insuffisante transforme le reste en créance. */
export function deliverOrder(state: GameState, orderId: string): ActionResult {
  const p = player(state);
  const o = state.orders.find(x => x.id === orderId);
  if (!o || o.status !== 'taken' || o.takerId !== p.id) return { ok: false, message: 'Tu n’as pas cette commande.', minutes: 0 };
  const b = state.businesses[o.businessId];
  if (p.locationId !== b.locationId) return { ok: false, message: `Il faut livrer sur place, ${aLieu(b.name)}.`, minutes: 0 };
  const n = Math.min(o.qty - o.delivered, qty(p.inventory, o.item));
  if (n <= 0) return { ok: false, message: `Tu n'as pas de ${ITEMS[o.item].plural} à livrer.`, minutes: 0 };
  transferItem(state, P.c(p.id), P.b(b.id), o.item, n);
  const note = settleDelivery(state, o, p, n);
  return { ok: true, message: `Tu livres ${n} ${n > 1 ? ITEMS[o.item].plural : ITEMS[o.item].name} ${aLieu(b.name)} : ${note}.${(o.status as string) === 'done' ? ' Commande honorée.' : ` Reste ${o.qty - o.delivered}.`}`, minutes: 10 };
}

/** Le marchand honore lui-même les commandes qu'il peut servir depuis sa halle. */
export function merchantFulfils(state: GameState): void {
  for (const o of openOrders(state)) {
    const b = state.businesses[o.businessId];
    const market = businessesIn(state, settlementIdOf(state, b.locationId)).find(x => x.kind === 'market' && x.ownerId && x.id !== b.id);
    if (!market) continue;
    const n = o.qty - o.delivered;
    if (qty(market.stock, o.item) < n) continue;
    const price = Math.min(o.unitPrice, askPrice(state, market, o.item));
    if (trade(state, P.b(b.id), P.b(market.id), o.item, n, price)) {
      o.delivered = o.qty;
      o.status = 'done';
      o.takerId = market.ownerId!;
      logEvent(state, { type: 'order_done', actorId: market.ownerId!, businessId: b.id, importance: 1,
        text: `${LeLieu(market.name)} livre ${n} ${ITEMS[o.item].plural} ${aLieu(b.name)} (${price} d pièce).` });
    }
  }
}

/** Échéances des commandes (quotidien). */
export function processOrders(state: GameState): void {
  const day = toDate(state.time).day;
  for (const o of state.orders) {
    if (o.status === 'open' && day > o.deadlineDay + 2) o.status = 'expired';
    if (o.status === 'taken' && day > o.deadlineDay) {
      o.status = 'failed';
      const b = state.businesses[o.businessId];
      const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
      const taker = state.characters[o.takerId!];
      if (owner) modifyRelation(state, owner.id, taker.id, -6, -14);
      logEvent(state, { type: 'order_failed', actorId: taker.id, targetId: owner?.id, businessId: b.id, importance: 2,
        text: `${fullName(taker)} n'a pas livré les ${o.qty} ${ITEMS[o.item].plural} promis ${aLieu(b.name)}.`, witnesses: owner ? [owner.id] : [] });
    }
  }
  if (state.orders.length > 50) state.orders = state.orders.filter((o, i) => o.status === 'open' || o.status === 'taken' || i >= state.orders.length - 30);
}
