// ─────────────────────────────────────────────────────────────
// Commerce régional (phase 3) : caravanes marchandes entre localités.
// Les marchands n'achètent que s'ils espèrent une marge, d'après les derniers prix
// connus de la destination (relevés hebdomadaires : l'information a du retard).
// La cargaison existe physiquement pendant le trajet et figure dans le bilan matière.
// ─────────────────────────────────────────────────────────────
import { hireNpcEscorts } from './escort';
import { CARAVAN_CAPACITY, ITEMS, ITEM_IDS, TRANSPORT_COST, WEIGHT } from './data';
import { askPrice, bidPrice, outputCap, P, reserveFor, trade, transferMoney, type Party } from './economy';
import { settleDelivery } from './contracts';
import { logEvent } from './events';
import { ambushRisk } from './gangs';
import type { Business, Caravan, Character, GameState, Inventory, ItemId } from './types';
import { isJailed } from './orgs';
import { toDate, WEEKDAYS } from './time';
import { addItem, businessesIn, de, fullName, inventoryText, newId, npcs, qty, residents, roadPath, settlementIdOf } from './util';
import { aLieu } from './grammaire';

export function weightOf(inv: Inventory): number {
  let w = 0;
  for (const it of ITEM_IDS) w += qty(inv, it) * WEIGHT[it];
  return w;
}

export const CART_CAPACITY = 90; // une charrette louée (phase 15)
export function carryCapacity(c: Character): number {
  return 40 + c.attributes.force * 4 + (c.cart ? CART_CAPACITY : 0);
}

/** Prix connus d'une localité : dernier relevé hebdomadaire, à défaut l'état du jour (début de partie). */
export function knownPrices(state: GameState, settlementId: string): Partial<Record<ItemId, number>> {
  const h = state.settlements[settlementId].history;
  if (h.length) return h[h.length - 1].prices;
  const out: Partial<Record<ItemId, number>> = {};
  for (const it of ITEM_IDS) {
    const prices = businessesIn(state, settlementId).filter(b => b.sells.includes(it) && qty(b.stock, it) > 0).map(b => askPrice(state, b, it));
    if (prices.length) out[it] = Math.min(...prices);
  }
  return out;
}

export function marketOf(state: GameState, merchant: Character): Business | undefined {
  return businessesIn(state, settlementIdOf(state, merchant.homeId)).find(b => b.kind === 'market' && b.ownerId === merchant.id)
    ?? Object.values(state.businesses).find(b => b.kind === 'market' && b.ownerId === merchant.id);
}

interface Lot { source: Business; item: ItemId; n: number; price: number; own?: boolean }

/** Ce qu'une localité peut absorber d'un bien, d'après ce que l'on sait de ses établissements. */
export function demandEstimate(state: GameState, settlementId: string, item: ItemId): number {
  let d = 0;
  for (const b of businessesIn(state, settlementId)) {
    if (!b.buys.includes(item)) continue;
    d += Math.round((b.targets[item] ?? 0) * (b.kind === 'market' ? 2 : 1));
  }
  return d;
}

/** Prix de vente espéré : l'expérience du marchand d'abord, sinon le prix connu décoté, sinon le prix de base. */
export function expectedSale(state: GameState, to: string, item: ItemId, merchantId?: string): number {
  const mem = merchantId ? state.tradeMemory[`${merchantId}:${to}:${item}`] : undefined;
  if (mem !== undefined) return mem;
  const k = knownPrices(state, to)[item];
  return Math.round(k ? k * 0.68 : ITEMS[item].base * 0.9); // on revend au prix d'achat des établissements, sous leur prix affiché
}

/**
 * Planificateur de chargement (phase 15), commun au joueur et aux marchands : pour chaque bien, la courbe
 * « gain selon la quantité » (recette espérée − coût d'achat − transport), puis on remplit la charrette par
 * paliers, au meilleur gain à la livre. Un palier peut sauter plusieurs unités (un acheteur plein fait chuter
 * le prix d'un coup) et doit rapporter au moins 10 % de ce qu'il coûte : les prix auront bougé à l'arrivée.
 * `cost(it, n)` : coût d'achat de n unités ; `revenue(it, n)` : recette espérée ; `cap(it)` : quantité disponible.
 */
export function planCargo(opts: {
  cap: (it: ItemId) => number; cost: (it: ItemId, n: number) => number; revenue: (it: ItemId, n: number) => number;
  perUnit: (it: ItemId) => number; room: number; budget: number;
  /** ce qui sort vraiment de la caisse (par défaut le coût) : un marchand ne paie pas sa propre marchandise */
  spend?: (it: ItemId, n: number) => number;
}): { order: Partial<Record<ItemId, number>>; gain: number; weight: number; cost: number } {
  let room = opts.room, money = opts.budget;
  const curves: { it: ItemId; g: number[]; c: number[]; m: number[]; k: number }[] = [];
  for (const it of ITEM_IDS) {
    const cap = Math.min(opts.cap(it), Math.floor(Math.max(0, room) / WEIGHT[it]));
    if (cap <= 0) continue;
    const t = opts.perUnit(it);
    const g = [0], cs = [0];
    for (let n = 1; n <= cap; n++) cs.push(opts.cost(it, n));
    for (let n = 1; n <= cap; n++) g.push(opts.revenue(it, n) - cs[n] - t * n);
    const ms = opts.spend ? [0, ...Array.from({ length: cap }, (_, i) => opts.spend!(it, i + 1))] : cs;
    if (g.some(x => x > 0)) curves.push({ it, g, c: cs, m: ms, k: 0 });
  }
  let gain = 0;
  for (;;) {
    let best: { c: typeof curves[number]; n: number; ratio: number } | undefined;
    for (const c of curves) {
      const w = WEIGHT[c.it];
      for (let n = c.k + 1; n < c.g.length && (n - c.k) * w <= room && c.m[n] - c.m[c.k] <= money; n++) {
        const dg = c.g[n] - c.g[c.k];
        if (dg < 0.1 * (c.c[n] - c.c[c.k])) continue;
        const ratio = dg / ((n - c.k) * w);
        if (!best || ratio > best.ratio) best = { c, n, ratio };
      }
    }
    if (!best) break;
    room -= (best.n - best.c.k) * WEIGHT[best.c.it];
    money -= best.c.m[best.n] - best.c.m[best.c.k];
    gain += best.c.g[best.n] - best.c.g[best.c.k];
    best.c.k = best.n;
  }
  const order: Partial<Record<ItemId, number>> = {};
  let weight = 0, cost = 0;
  for (const c of curves) if (c.k > 0) { order[c.it] = c.k; weight += c.k * WEIGHT[c.it]; cost += c.c[c.k]; }
  return { order, gain: Math.round(gain), weight, cost };
}

/** Risque d'embuscade sur la route `from` → `to` (chaque homme d'escorte retire un cinquième du risque, au plus les deux tiers). */
export function pathRisk(state: GameState, from: string, to: string, escorts = 0): number {
  const path = roadPath(state, from, to);
  if (!path) return 0;
  const f = Math.max(0.35, 1 - 0.2 * escorts);
  let safe = 1;
  for (const road of path.roads) safe *= Math.pow(1 - Math.min(1, ambushRisk(state, road) * f), road.hours);
  return 1 - safe;
}

/** Ce que rapporteraient `n` unités livrées à `to`, après les caravanes déjà en route vers là-bas. */
export function netSale(state: GameState, to: string, it: ItemId, n: number): number {
  return netSaleCurve(state, to, it, n)[n];
}

/**
 * `netSale` pour toutes les quantités de 0 à `maxN` d'un coup : `curve[n]` = ce que rapporteraient n unités livrées
 * à `to`, après les caravanes déjà en route. Mêmes nombres que `netSale`, en un seul passage sur les acheteurs
 * (le planificateur des marchands en demande jusqu'à 40 par bien et par destination).
 */
export function netSaleCurve(state: GameState, to: string, it: ItemId, maxN: number): number[] {
  let ahead = 0;
  // une charrette en chargement compte déjà : elle part à midi (story 012)
  for (const cv of state.caravans) if (cv.status !== 'arrived' && !cv.returning && cv.to === to) ahead += qty(cv.cargo, it);
  const total = saleCurve(state, to, it, ahead + maxN);
  const out: number[] = [];
  for (let n = 0; n <= maxN; n++) out.push(total[ahead + n] - total[ahead]);
  return out;
}

/** `simulateSale(state, sid, it, k).revenue` pour k de 0 à `maxN`, en un seul passage sur les acheteurs. */
function saleCurve(state: GameState, settlementId: string, it: ItemId, maxN: number): number[] {
  const rev = [0];
  let revenue = 0;
  for (const b of buyersOf(state, settlementId, it)) {
    if (rev.length > maxN) break;
    const price = bidPrice(state, b, it);
    const k = Math.min(buyerRoom(b, it), Math.floor(b.treasury / price));
    for (let i = 0; i < k && rev.length <= maxN; i++) { revenue += price; rev.push(revenue); }
  }
  while (rev.length <= maxN) rev.push(revenue);
  return rev;
}

/** Les lots qu'un marchand peut prendre ici pour un bien, du moins cher au plus cher (sa halle garde un tiers, les autres la moitié). */
function lotsFor(state: GameState, fund: Business, from: string, it: ItemId): Lot[] {
  const out: Lot[] = [];
  for (const s of businessesIn(state, from)) {
    if (!s.sells.includes(it)) continue;
    const keep = s.id === fund.id ? Math.ceil((s.targets[it] ?? 0) / 3) : Math.ceil((s.targets[it] ?? 0) / 2);
    const n = qty(s.stock, it) - keep;
    // sa propre marchandise compte à sa valeur de gros (sans la marge de la halle) et ne sort pas de la caisse
    if (n > 0) out.push(s.id === fund.id ? { source: s, item: it, n, price: Math.max(1, Math.round(askPrice(state, s, it) / 1.15)), own: true } : { source: s, item: it, n, price: askPrice(state, s, it) });
  }
  // il vide d'abord ses propres rayons (rien à débourser), puis achète chez les moins chers
  return out.sort((a, b) => Number(!!b.own) - Number(!!a.own) || a.price - b.price || (a.source.id < b.source.id ? -1 : 1));
}
const lotsCost = (lots: Lot[], n: number, cashOnly = false) => { let left = n, c = 0; for (const l of lots) { if (left <= 0) break; const k = Math.min(left, l.n); if (!(cashOnly && l.own)) c += k * l.price; left -= k; } return c; };

/** Le meilleur voyage d'un marchand depuis sa halle : destination, cargaison et gain espéré (phase 15). */
function merchantPlan(state: GameState, fund: Business, from: string, to: string, room = CARAVAN_CAPACITY): { order: Partial<Record<ItemId, number>>; gain: number } {
  const path = roadPath(state, from, to);
  if (!path) return { order: {}, gain: 0 };
  const keep = 1 - 0.5 * pathRisk(state, from, to, 0);
  const lots = Object.fromEntries(ITEM_IDS.map(it => [it, lotsFor(state, fund, from, it)])) as Record<ItemId, Lot[]>;
  const cap = (it: ItemId) => Math.min(40, lots[it].reduce((t, l) => t + l.n, 0));
  const curves: Partial<Record<ItemId, number[]>> = {};
  const plan = planCargo({
    cap,
    cost: (it, n) => lotsCost(lots[it], n),
    spend: (it, n) => lotsCost(lots[it], n, true),
    revenue: (it, n) => (curves[it] ??= netSaleCurve(state, to, it, cap(it)))[n] * keep,
    perUnit: it => TRANSPORT_COST * path.hours * WEIGHT[it],
    room,
    budget: Math.max(0, fund.treasury - Math.floor(reserveFor(fund) / 2)),
  });
  return { order: plan.order, gain: plan.gain };
}

/** Achète une cargaison décidée d'avance, lot par lot chez les moins chers (sa propre halle : pris sur le stock). */
function buyOrder(state: GameState, fund: Business, from: string, order: Partial<Record<ItemId, number>>): { cargo: Inventory; cost: number } {
  const cargo: Inventory = {};
  let cost = 0;
  for (const [it, want] of Object.entries(order) as [ItemId, number][]) {
    let left = want;
    for (const l of lotsFor(state, fund, from, it)) {
      if (left <= 0) break;
      const n = Math.min(left, l.n);
      if (l.source.id !== fund.id && !transferMoney(state, P.b(fund.id), P.b(l.source.id), n * l.price)) continue;
      cost += n * l.price;
      addItem(l.source.stock, it, -n);
      addItem(cargo, it, n);
      left -= n;
      state.stats.trades += 1;
    }
  }
  return { cargo, cost };
}

/** Un marchand libre de partir de sa halle (ni en route, ni en train de charger). */
function merchantReady(state: GameState, m: Character): { market: Business; home: string } | undefined {
  if (m.profession !== 'marchand' || m.sick > 0 || !m.alive || isJailed(state, m)) return undefined;
  if (state.caravans.some(c => c.status !== 'arrived' && c.merchantId === m.id)) return undefined;
  const market = marketOf(state, m);
  if (!market) return undefined;
  const home = settlementIdOf(state, market.locationId);
  if (settlementIdOf(state, m.locationId) !== home) return undefined;
  return { market, home };
}

/** Un voyage doit valoir la peine : au moins une journée de gages de charretier. */
export const TRIP_MIN_GAIN = 12;
/** Heure à laquelle les marchands se décident et chargent leur charrette. */
export const TRIP_PLAN_HOUR = 7;
/** Heure du départ des caravanes chargées le matin (story 012 : l'auberge l'annonce entre-temps). */
export const TRIP_DEPART_HOUR = 12;

/** Chaque matin, les marchands disponibles décident d'un voyage, achètent la cargaison et la chargent : départ à midi. */
export function merchantsPlanTrips(state: GameState): void {
  const d = toDate(state.time);
  for (const m of npcs(state)) {
    const ready = merchantReady(state, m);
    if (!ready) continue;
    const { market, home } = ready;
    // le marchand engage ses deniers personnels dans l'expédition (au-delà de sa réserve)
    if (m.money > 80) transferMoney(state, P.c(m.id), P.b(market.id), m.money - 80);
    // destination la plus prometteuse : la meilleure cargaison planifiée d'après ce que les acheteurs de là-bas
    // prendraient vraiment (caisse, place, caravanes déjà en route ou en chargement), le coût réel et le risque de la route (phase 15)
    let best: { to: string; hours: number; order: Partial<Record<ItemId, number>>; gain: number } | undefined;
    for (const to of state.settlementOrder) {
      if (to === home) continue;
      const path = roadPath(state, home, to);
      if (!path) continue;
      const plan = merchantPlan(state, market, home, to);
      if (plan.gain > 0 && (!best || plan.gain > best.gain)) best = { to, hours: path.hours, ...plan };
    }
    if (!best || best.gain < TRIP_MIN_GAIN) continue;
    const { cargo, cost } = buyOrder(state, market, home, best.order);
    if (weightOf(cargo) < 10) { // trop peu trouvé en route vers la charrette : on remet en rayon
      for (const it of ITEM_IDS) if (qty(cargo, it)) addItem(market.stock, it, qty(cargo, it));
      continue;
    }
    const departTime = state.time + Math.max(0, TRIP_DEPART_HOUR - d.hour) * 60 - d.minute;
    state.caravans.push({
      id: newId(state, 'v'), merchantId: m.id, from: home, to: best.to, cargo, cost, departTime,
      arriveTime: departTime + best.hours * 60, status: 'loading', returning: false,
    });
  }
}

/** À midi, les charrettes chargées le matin prennent la route ; celle d'un marchand mort ou en geôle est déchargée à sa halle. */
export function departLoadedCaravans(state: GameState): void {
  for (const cv of state.caravans.slice()) {
    if (cv.status !== 'loading' || cv.departTime > state.time) continue;
    state.caravans.splice(state.caravans.indexOf(cv), 1);
    const m = state.characters[cv.merchantId];
    const path = roadPath(state, cv.from, cv.to);
    if (m?.alive && !isJailed(state, m) && path) { depart(state, m, cv.from, cv.to, path.hours, cv.cargo, cv.cost, false); continue; }
    const market = businessesIn(state, cv.from).find(b => b.kind === 'market');
    const into = market ? market.stock : state.characters[cv.merchantId]?.inventory;
    if (into) for (const it of ITEM_IDS) if (qty(cv.cargo, it)) addItem(into, it, qty(cv.cargo, it));
  }
}

/** Départ annoncé à l'auberge (story 012) : une charrette chargée ou un convoi de grain commandé, qui partira sans faute. */
export interface AnnouncedDeparture { kind: 'caravan' | 'grain'; id: string; who: string; to: string; toName: string; departTime: number; cargo: string }
/** Ce qui partira de cette localité : charrettes chargées le matin (midi), convois de grain commandés le samedi (lundi). */
export function announcedDepartures(state: GameState, sid: string): AnnouncedDeparture[] {
  const out: AnnouncedDeparture[] = state.caravans.filter(cv => cv.status === 'loading' && cv.from === sid).map(cv => ({
    kind: 'caravan' as const, id: cv.id, who: fullName(state.characters[cv.merchantId]), to: cv.to,
    toName: state.settlements[cv.to].name, departTime: cv.departTime, cargo: inventoryText(cv.cargo, ITEMS),
  }));
  for (const cv of state.convoys ?? []) if (cv.pending && cv.from === sid) out.push({
    kind: 'grain', id: cv.id, who: 'Convoi de grain', to: cv.to, toName: state.settlements[cv.to].name, departTime: cv.departTime,
    cargo: `${inventoryText(cv.cargo, ITEMS)}, commandés par ${state.settlements[cv.to].name}`,
  });
  return out.sort((a, b) => a.departTime - b.departTime || (a.id < b.id ? -1 : 1));
}

/** Ce que le comptoir sait des marchands de la localité, quand rien n'est annoncé pour eux (playtest du 13 décembre, C1) :
 *  des faits du moment, jamais une promesse. */
export function localMerchantsNews(state: GameState, sid: string): string[] {
  const out: string[] = [];
  const d = toDate(state.time);
  const day = (t: number) => { const x = toDate(t); return x.day === d.day ? 'aujourd’hui' : x.day === d.day + 1 ? 'demain' : WEEKDAYS[x.weekday].toLowerCase(); };
  for (const m of npcs(state)) {
    if (m.profession !== 'marchand') continue;
    const market = marketOf(state, m);
    if (!market || settlementIdOf(state, market.locationId) !== sid) continue;
    const cv = state.caravans.find(c => c.merchantId === m.id && c.status !== 'arrived' && !c.ownerId);
    if (cv?.status === 'loading') continue; // déjà annoncé
    const who = fullName(m);
    const il = m.sex === 'F' ? 'elle' : 'il', Il = m.sex === 'F' ? 'Elle' : 'Il', e = m.sex === 'F' ? 'e' : '';
    if (cv && cv.returning) out.push(`${who} revient de ${state.settlements[cv.from].name} : de retour ${day(cv.arriveTime)} vers ${toDate(cv.arriveTime).hour} h.`);
    else if (cv) out.push(`${who} est parti${e} pour ${state.settlements[cv.to].name} : ${il} y arrive ${day(cv.arriveTime)}, puis rentrera.`);
    else if (isJailed(state, m)) out.push(`${who} est en geôle : pas de départ.`);
    else if (m.sick > 0) out.push(`${who} est malade : pas de départ tant qu’${il} n’est pas remis${e}.`);
    else if (settlementIdOf(state, m.locationId) !== sid) out.push(`${who} n’est pas en ville.`);
    else if (d.hour >= TRIP_PLAN_HOUR) out.push(`${who} est en ville et ne part pas aujourd’hui. ${Il} se décidera demain vers ${TRIP_PLAN_HOUR} h.`);
    else out.push(`${who} est en ville : ${il} se décidera vers ${TRIP_PLAN_HOUR} h.`);
  }
  return out;
}

/** Provisions de route : environ une miche par demi-journée de marche. */
function buyProvisions(state: GameState, m: Character, settlementId: string, hours: number): void {
  const need = Math.ceil(hours / 10) + 1 - qty(m.inventory, 'bread') - qty(m.inventory, 'grain');
  if (need <= 0) return;
  const seller = businessesIn(state, settlementId).filter(b => b.sells.includes('bread') && qty(b.stock, 'bread') >= need)
    .sort((a, b) => askPrice(state, a, 'bread') - askPrice(state, b, 'bread'))[0];
  if (seller) trade(state, P.c(m.id), P.b(seller.id), 'bread', need, askPrice(state, seller, 'bread'));
}

export function depart(state: GameState, m: Character, from: string, to: string, hours: number, cargo: Inventory, cost: number, returning: boolean, owner?: { ownerId: string; escortIds: string[]; routeId?: string }): Caravan {
  const path = roadPath(state, from, to)!;
  buyProvisions(state, m, from, hours);
  const cv: Caravan = {
    id: newId(state, 'v'), merchantId: m.id, from, to, cargo, cost, departTime: state.time,
    arriveTime: state.time + hours * 60, status: 'en_route', returning,
  };
  if (owner) { cv.ownerId = owner.ownerId; cv.escortIds = owner.escortIds.slice(); if (owner.routeId) cv.routeId = owner.routeId; }
  state.caravans.push(cv);
  m.locationId = path.roads[0].locationId;
  m.activity = { kind: 'travel', locationId: m.locationId, since: state.time, until: cv.arriveTime, targetId: state.settlements[to].squareId,
    note: owner ? `Mène la charrette ${de(fullName(state.characters[owner.ownerId]))} vers ${state.settlements[to].name}` : `Mène une caravane vers ${state.settlements[to].name}` };
  for (const id of cv.escortIds ?? []) {
    const e = state.characters[id];
    if (!e?.alive) continue;
    e.locationId = m.locationId;
    e.activity = { kind: 'travel', locationId: m.locationId, since: state.time, until: cv.arriveTime, targetId: state.settlements[to].squareId, note: `Escorte une charrette vers ${state.settlements[to].name}` };
  }
  const desc = ITEM_IDS.filter(it => qty(cargo, it)).map(it => `${qty(cargo, it)} ${ITEMS[it].plural}`).join(', ');
  if (owner) return cv; // le joueur reçoit son propre récit (charter.ts)
  hireNpcEscorts(state, cv, 'caravan'); // story 010 : des habitants de la localité de départ peuvent l'escorter
  logEvent(state, {
    type: 'caravan', actorId: m.id, locationId: state.settlements[from].squareId, importance: returning ? 1 : 2,
    text: returning
      ? `${fullName(m)} reprend la route de ${state.settlements[to].name}${desc ? ` avec ${desc}` : ' à vide'}.`
      : `${fullName(m)} part pour ${state.settlements[to].name} avec une caravane : ${desc}.`,
    witnesses: residents(state, from).filter(c => c.locationId === state.settlements[from].squareId).map(c => c.id),
    data: { caravan: cv.id },
  });
  return cv;
}

/** Les acheteurs d'un bien dans une localité, dans l'ordre où une caravane les démarche (producteurs, puis marché). */
function buyersOf(state: GameState, settlementId: string, it: ItemId, exclude?: string): Business[] {
  return businessesIn(state, settlementId)
    .filter(b => b.id !== exclude && b.buys.includes(it))
    .sort((a, b) => Number(a.kind === 'market') - Number(b.kind === 'market') || bidPrice(state, b, it) - bidPrice(state, a, it));
}
function buyerRoom(b: Business, it: ItemId): number {
  return (b.kind === 'market' ? outputCap(b, it) : (b.targets[it] ?? 0) * 2) - qty(b.stock, it);
}

/** Ce que rapporterait aujourd'hui la vente de `n` unités dans une localité (sans rien vendre), et combien trouveraient preneur. */
export function simulateSale(state: GameState, settlementId: string, it: ItemId, n: number): { revenue: number; sold: number } {
  let left = n, revenue = 0;
  for (const b of buyersOf(state, settlementId, it)) {
    if (left <= 0) break;
    const price = bidPrice(state, b, it);
    const k = Math.min(left, buyerRoom(b, it), Math.floor(b.treasury / price));
    if (k <= 0) continue;
    left -= k; revenue += k * price;
  }
  return { revenue, sold: n - left };
}

/** Vend une cargaison dans une localité : producteurs qui en manquent d'abord, puis le marché. */
export function sellCargo(state: GameState, cv: Caravan, settlementId: string, payTo: Party, exclude?: string): number {
  let revenue = 0;
  for (const it of ITEM_IDS) {
    let left = qty(cv.cargo, it);
    if (!left) continue;
    const start = left, rev0 = revenue;
    for (const b of buyersOf(state, settlementId, it, exclude)) {
      if (left <= 0) break;
      const price = bidPrice(state, b, it);
      const room = buyerRoom(b, it);
      const n = Math.min(left, room, Math.floor(b.treasury / price));
      if (n <= 0) continue;
      transferMoney(state, P.b(b.id), payTo, n * price);
      addItem(cv.cargo, it, -n);
      addItem(b.stock, it, n);
      left -= n;
      revenue += n * price;
      state.stats.trades += 1;
    }
    // le marchand retient ce qu'il a réellement obtenu (les invendus comptent pour rien)
    state.tradeMemory[`${cv.ownerId ?? cv.merchantId}:${settlementId}:${it}`] = Math.floor((revenue - rev0) / start);
  }
  return revenue;
}

/** Chaque heure : arrivées des caravanes et des voyageurs. */
export function processCaravans(state: GameState): void {
  for (const cv of state.caravans) {
    if (cv.status !== 'en_route' || cv.arriveTime > state.time) continue;
    if (cv.ownerId) { charterArrives(state, cv); continue; }
    const m = state.characters[cv.merchantId];
    const dest = state.settlements[cv.to];
    const market = m.alive ? marketOf(state, m) : undefined;
    cv.status = 'arrived';
    if (!m.alive || !market) {
      // marchand mort en route : la cargaison échoit à l'intendance du lieu d'arrivée
      for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(state.businesses[dest.manorId].stock, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
      continue;
    }
    m.locationId = dest.squareId;
    m.activity = { kind: 'idle', locationId: dest.squareId, since: state.time, note: `Vient d’arriver de ${state.settlements[cv.from].name}` };
    if (cv.returning) {
      // retour au pays : la marchandise rejoint la halle
      for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(market.stock, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
      logEvent(state, { type: 'caravan', actorId: m.id, locationId: dest.squareId, importance: 1, text: `${fullName(m)} rentre à ${dest.name} et décharge sa caravane ${aLieu(market.name)}.` });
      continue;
    }
    const revenue = sellCargo(state, cv, cv.to, P.b(market.id), market.id);
    const profit = revenue - cv.cost;
    logEvent(state, {
      type: 'caravan', actorId: m.id, locationId: dest.squareId, importance: 2,
      text: `La caravane ${de(fullName(m))} arrive à ${dest.name} : ${revenue} d de ventes pour ${cv.cost} d d'achats (${profit >= 0 ? 'bénéfice' : 'perte'} de ${Math.abs(profit)} d).`,
      witnesses: residents(state, cv.to).filter(c => c.locationId === dest.squareId).map(c => c.id), data: { revenue, profit },
    });
    // Retour : les invendus, plus ce qui se revendra au pays, planifié comme l'aller (phase 15) dans la place
    // que laissent les invendus — même calcul de marge, de risque et de budget
    const path = roadPath(state, cv.to, cv.from)!;
    const plan = merchantPlan(state, market, cv.to, cv.from, Math.max(0, CARAVAN_CAPACITY - weightOf(cv.cargo)));
    const back = buyOrder(state, market, cv.to, plan.order);
    for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(back.cargo, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
    depart(state, m, cv.to, cv.from, path.hours, back.cargo, back.cost, true);
  }
  // Voyageurs isolés (déménagements) : arrivée à destination
  for (const id of state.characterOrder) {
    const c = state.characters[id];
    if (!c.alive || c.isPlayer || c.activity.kind !== 'travel' || !c.activity.until || c.activity.until > state.time) continue;
    if ((c.jailedUntil ?? 0) > state.time) continue;
    if (state.caravans.some(v => v.status === 'en_route' && (v.merchantId === c.id || v.escortIds?.includes(c.id)))) continue;
    const to = c.activity.targetId ?? c.homeId;
    c.locationId = to;
    c.activity = { kind: 'idle', locationId: to, since: state.time, note: 'Arrive de voyage' };
  }
  if (state.caravans.length > 40) state.caravans = state.caravans.filter((v, i) => v.status !== 'arrived' || i >= state.caravans.length - 20);
}

/** Charrette affrétée par le joueur (phase 15) : vente à l'arrivée au profit du joueur, puis retour à vide ou avec les invendus. */
function charterArrives(state: GameState, cv: Caravan): void {
  const d = state.characters[cv.merchantId];
  const owner = state.characters[cv.ownerId!];
  const dest = state.settlements[cv.to];
  cv.status = 'arrived';
  const escorts = (cv.escortIds ?? []).map(id => state.characters[id]).filter(e => e?.alive);
  for (const e of escorts) { e.locationId = dest.squareId; e.activity = { kind: 'idle', locationId: dest.squareId, since: state.time, note: `Arrive de ${state.settlements[cv.from].name}` }; }
  const cargoText = (inv: Inventory) => inventoryText(inv, ITEMS);
  if (!d.alive) {
    // charretier mort en route : l'intendance du lieu d'arrivée saisit la charrette abandonnée
    for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(state.businesses[dest.manorId].stock, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
    logEvent(state, { type: 'caravan', targetId: owner.id, locationId: dest.squareId, importance: 2, text: `Ta charrette arrive à ${dest.name} sans son charretier : l'intendance du seigneur saisit la cargaison.` });
    return;
  }
  d.locationId = dest.squareId;
  d.activity = { kind: 'idle', locationId: dest.squareId, since: state.time, note: `Vient d’arriver de ${state.settlements[cv.from].name}` };
  if (cv.returning) {
    // retour : les invendus rentrent au logis du joueur (son coffre, à défaut sa besace)
    const left = cargoText(cv.cargo);
    const home = state.properties.find(pr => pr.tenantId === owner.id) ?? state.properties.find(pr => pr.ownerId === owner.id);
    for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(home && owner.alive ? home.storage : owner.inventory, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
    d.activity.note = 'Rentre de voyage';
    logEvent(state, { type: 'caravan', actorId: d.id, targetId: owner.id, locationId: dest.squareId, importance: 2,
      text: left ? `${fullName(d)} ramène ta charrette à ${dest.name} avec les invendus (${left}), déposés ${home ? 'dans ton coffre' : 'dans ta besace'}.` : `${fullName(d)} ramène ta charrette vide à ${dest.name}. Le voyage est terminé.` });
    return;
  }
  const loaded = cargoText(cv.cargo);
  // les commandes prises par le joueur dans cette localité sont livrées d'abord, au prix convenu (phase 15)
  let contracted = 0;
  const notes: string[] = [];
  if (owner.alive) for (const o of state.orders) {
    if (o.status !== 'taken' || o.takerId !== owner.id) continue;
    const b = state.businesses[o.businessId];
    if (!b || settlementIdOf(state, b.locationId) !== cv.to) continue;
    const n = Math.min(o.qty - o.delivered, qty(cv.cargo, o.item));
    if (n <= 0) continue;
    addItem(cv.cargo, o.item, -n);
    addItem(b.stock, o.item, n);
    const note = settleDelivery(state, o, owner, n);
    contracted += n * o.unitPrice; // payé comptant ou reconnu en dette
    notes.push(`${n} ${n > 1 ? ITEMS[o.item].plural : ITEMS[o.item].name} livrés ${aLieu(b.name)} (${note}${(o.status as string) === 'done' ? ', commande honorée' : `, reste ${o.qty - o.delivered}`})`);
  }
  const revenue = contracted + (owner.alive ? sellCargo(state, cv, cv.to, P.c(owner.id)) : 0); // créances comprises
  const profit = revenue - cv.cost;
  const left = cargoText(cv.cargo);
  const route = cv.routeId ? state.tradeRoutes?.find(r => r.id === cv.routeId) : undefined;
  if (route) route.profit += profit;
  logEvent(state, {
    type: 'caravan', actorId: d.id, targetId: owner.id, locationId: dest.squareId, importance: 3,
    text: (notes.length ? `Commande : ${notes.join(' ; ')}. ` : '') + (left
      ? `Ta charrette arrive à ${dest.name} (${loaded}) : ${revenue} d de ventes${contracted ? ` (dont ${contracted} d de commande, payés ou reconnus en dette)` : ""}, pour ${cv.cost} d engagés (marchandise et frais). Les acheteurs n’ont pas tout pris : ${left} reviennent avec la charrette.`
      : `Ta charrette arrive à ${dest.name} (${loaded}) : ${revenue} d de ventes${contracted ? ` (dont ${contracted} d de commande, payés ou reconnus en dette)` : ""}, pour ${cv.cost} d engagés (marchandise et frais) — ${profit >= 0 ? 'bénéfice' : 'perte'} de ${Math.abs(profit)} d.`),
    witnesses: residents(state, cv.to).filter(c => c.locationId === dest.squareId).map(c => c.id), data: { revenue, profit },
  });
  const path = roadPath(state, cv.to, cv.from)!;
  const back: Inventory = {};
  for (const it of ITEM_IDS) if (qty(cv.cargo, it)) { addItem(back, it, qty(cv.cargo, it)); delete cv.cargo[it]; }
  depart(state, d, cv.to, cv.from, path.hours, back, 0, true, { ownerId: owner.id, escortIds: escorts.map(e => e.id), routeId: cv.routeId });
}
