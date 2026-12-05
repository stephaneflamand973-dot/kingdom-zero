// ─────────────────────────────────────────────────────────────
// Phase 15, deuxième étape — les caravanes affrétées par le joueur.
// Le joueur loue une charrette à l'intendance du lieu, engage un charretier
// parmi les gens sans emploi, achète sa cargaison aux échoppes de la localité
// (au prix affiché, en vrais deniers) et peut la faire escorter par ses hommes
// d'armes. À l'arrivée, le charretier vend aux producteurs puis au marché ;
// la recette revient au joueur (lettre de change). La charrette rentre ensuite
// avec les invendus, qui sont déposés dans le coffre du joueur.
// Les brigands peuvent attaquer le convoi : l'escorte le défend.
// ─────────────────────────────────────────────────────────────
import { CARAVAN_CAPACITY, ITEM_IDS, ITEMS, TRANSPORT_COST, WEIGHT } from './data';
import { askPrice, P, transferMoney } from './economy';
import { logEvent } from './events';
import { finish, guard } from './kernel';
import { isJailed } from './orgs';
import { ambushRisk } from './gangs';
import { carryCapacity, depart, simulateSale, weightOf } from './trade';
import type { ActionResult, Business, Caravan, Character, GameState, Inventory, ItemId, TradeRoute } from './types';
import { addItem, businessesIn, fullName, inventoryText, jobless, newId, qty, roadPath, settlementIdOf } from './util';
import { MIN_PER_DAY, toDate, WEEKDAYS } from './time';
import { retinue } from './warband';

/** La localité où se trouve le joueur, ou rien s'il est sur une route. */
function townOf(state: GameState, locationId: string): string | undefined {
  const sid = settlementIdOf(state, locationId);
  return state.settlements[sid] && state.locations[locationId]?.kind !== 'road' ? sid : undefined;
}

const ok = (message: string, minutes: number): ActionResult => ({ ok: true, message, minutes });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

export const CART_FEE_PER_HOUR = 2;   // location de la charrette et de la mule, par heure de route (aller)
export const CARTER_PAY_PER_DAY = 5;  // gages du charretier, par jour entamé (aller et retour)
export const MAX_CHARTERS = 3;        // charrettes en route en même temps

/** Les charrettes du joueur encore en route (aller ou retour). */
export function playerCaravans(state: GameState): Caravan[] {
  return state.caravans.filter(cv => cv.status === 'en_route' && cv.ownerId === state.playerId);
}

/** Frais fixes d'un voyage : charrette (payée à l'intendance) et charretier (payé d'avance). */
export function charterFees(hours: number): { cart: number; carter: number } {
  return { cart: CART_FEE_PER_HOUR * hours, carter: CARTER_PAY_PER_DAY * Math.max(1, Math.ceil((hours * 2) / 24)) };
}

/**
 * Le charretier : un adulte valide sans emploi de la localité ; à défaut, l'intendance prête un ouvrier
 * (un employé du domaine, d'une ferme ou d'un bois), qui garde sa place et reprendra le travail au retour.
 */
export function carterFor(state: GameState, settlementId: string): Character | undefined {
  const free = (c: Character) => c.alive && !c.isPlayer && !c.captainId && !c.masterId && c.health > 50 && c.sick === 0 && c.age >= 16 && c.age < 60
    && c.activity.kind !== 'travel' && !isJailed(state, c) && !state.caravans.some(cv => cv.status === 'en_route' && cv.merchantId === c.id);
  const byForce = (a: Character, b: Character) => b.attributes.force - a.attributes.force || (a.id < b.id ? -1 : 1);
  const idle = jobless(state, settlementId).filter(free).sort(byForce)[0];
  if (idle) return idle;
  const rank = (b: Business) => (b.kind === 'manor' ? 0 : b.kind === 'farm' || b.kind === 'woodlot' ? 1 : 9);
  return businessesIn(state, settlementId)
    .filter(b => rank(b) < 9 && b.employees.length >= 2) // jamais le dernier ouvrier d'un établissement
    .sort((a, b) => rank(a) - rank(b) || b.employees.length - a.employees.length || (a.id < b.id ? -1 : 1))
    .flatMap(b => b.employees.map(id => state.characters[id]).filter(c => c && free(c) && c.profession !== 'soldat' && c.profession !== 'seigneur' && b.ownerId !== c.id).sort(byForce))[0];
}

/** Hommes d'armes du joueur disponibles pour une escorte (présents dans la localité, valides). */
export function escortCandidates(state: GameState): Character[] {
  const p = state.characters[state.playerId];
  const sid = townOf(state, p.locationId);
  return retinue(state, p).filter(c => !isJailed(state, c) && c.health > 25 && c.activity.kind !== 'travel'
    && settlementIdOf(state, c.locationId) === sid);
}

interface Offer { item: ItemId; price: number; avail: number; sellers: { b: Business; n: number; price: number }[] }

/** Ce que les échoppes d'ici peuvent céder d'un bien (elles gardent un fond de rayon), du moins cher au plus cher. */
function offer(state: GameState, from: string, item: ItemId): Offer {
  const sellers = businessesIn(state, from)
    .filter(b => b.sells.includes(item))
    .map(b => ({ b, n: qty(b.stock, item) - Math.ceil((b.targets[item] ?? 0) / 3), price: askPrice(state, b, item) }))
    .filter(s => s.n > 0)
    .sort((a, b) => a.price - b.price || (a.b.id < b.b.id ? -1 : 1));
  return { item, price: sellers[0]?.price ?? 0, avail: sellers.reduce((t, s) => t + s.n, 0), sellers };
}

export interface CharterLine {
  item: ItemId; weight: number;
  buy: number; avail: number;     // prix du moins cher ici, et quantité à vendre (fond de rayon gardé)
  demand: number;                 // ce qui trouverait preneur là-bas aujourd'hui, commandes du joueur comprises
  sale: number;                   // prix moyen obtenu là-bas pour la quantité conseillée (ou une unité)
  contract: number; contractPrice: number; // commandes prises par le joueur là-bas pour ce bien
  advised: number; gain: number;  // quantité la plus rentable et bénéfice attendu (transport compris, frais fixes non)
  margin: number;                 // bénéfice attendu par unité à cette quantité
  known: boolean;                 // prix sûr (commande) plutôt qu'estimé
}

/**
 * La quantité la plus rentable (jusqu'à `maxN`) et le bénéfice attendu, transport compris. `keep` : la part de
 * la cargaison qu'on espère garder face aux brigands. On exige 10 % de marge sur l'achat : les prix bougent.
 */
function bestQty(state: GameState, o: Offer, to: string, it: ItemId, transportPerUnit: number, maxN: number, keep = 1): { n: number; gain: number } {
  let best = 0, bestN = 0;
  for (let n = 1; n <= Math.min(maxN, o.avail); n++) {
    const c = costOf(o, n);
    const g = saleValue(state, to, it, n).revenue * keep - c - transportPerUnit * n;
    if (g > best && g >= 0.1 * c) { best = g; bestN = n; }
  }
  return { n: bestN, gain: Math.round(best) };
}

/** Coût d'achat de `n` unités ici, lot par lot chez les échoppes les moins chères (Infinity si introuvable). */
export function purchaseCost(state: GameState, from: string, item: ItemId, n: number): number {
  const o = offer(state, from, item);
  return o.avail < n ? Infinity : costOf(o, n);
}

/** Ce que rapporteraient `n` unités livrées à `to` aujourd'hui : commandes du joueur d'abord, au prix convenu, puis les acheteurs. */
export function saleValue(state: GameState, to: string, item: ItemId, n: number): { revenue: number; sold: number } {
  const c = contractedAt(state, to, item);
  const k = Math.min(n, c.n);
  // les caravanes déjà en route vers là-bas arriveront avant : elles servent les acheteurs d'abord
  const ahead = inbound(state, to, item);
  const before = ahead ? simulateSale(state, to, item, ahead) : { revenue: 0, sold: 0 };
  const all = simulateSale(state, to, item, ahead + n - k);
  return { revenue: k * c.price + all.revenue - before.revenue, sold: k + all.sold - before.sold };
}

/** Marchandise déjà en route vers `to` (caravanes des marchands et charrettes du joueur, à l'aller). */
export function inbound(state: GameState, to: string, item: ItemId): number {
  let n = 0;
  for (const cv of state.caravans) if (cv.status === 'en_route' && !cv.returning && cv.to === to) n += qty(cv.cargo, item);
  return n;
}

/**
 * Risque qu'une charrette soit attaquée sur le trajet `from` → `to`, selon le nombre d'hommes d'escorte
 * (même règle que les embuscades : chaque homme retire un cinquième du risque, au plus les deux tiers).
 * Une patrouille présente aujourd'hui sur une route la rend plus sûre ; demain, elle aura pu partir.
 */
export function routeRisk(state: GameState, from: string, to: string, escorts = 0): number {
  const path = roadPath(state, from, to);
  if (!path) return 0;
  const f = Math.max(0.35, 1 - 0.2 * escorts);
  let safe = 1;
  for (const road of path.roads) safe *= Math.pow(1 - Math.min(1, ambushRisk(state, road) * f), road.hours);
  return 1 - safe;
}

/**
 * Le chargement le plus rentable d'une charrette partant d'ici vers `to` : on répartit le poids libre entre les
 * biens, par gain marginal à la livre (un palier peut sauter plusieurs unités, car un acheteur qui n'a plus de
 * place fait chuter le prix d'un coup). `own` : tes biens déjà chargés (ils occupent le poids et se vendent en
 * premier). `budget` : l’argent disponible pour les achats (par défaut ta bourse, frais déduits). Les frais fixes (charrette, charretier) ne sont pas comptés : à comparer au gain total.
 */
export function bestLoad(state: GameState, to: string, own: Partial<Record<ItemId, number>> = {}, budget?: number): { order: Partial<Record<ItemId, number>>; gain: number; weight: number; cost: number } {
  const p = state.characters[state.playerId];
  const from = townOf(state, p.locationId);
  const path = from && from !== to ? roadPath(state, from, to) : undefined;
  const order: Partial<Record<ItemId, number>> = {};
  if (!path || !from) return { order, gain: 0, weight: 0, cost: 0 };
  let money = budget ?? p.money - (() => { const f = charterFees(path.hours); return f.cart + f.carter; })();
  const keep = 1 - 0.5 * routeRisk(state, from, to, 0);
  let room = CARAVAN_CAPACITY - ITEM_IDS.reduce((t, it) => t + (own[it] ?? 0) * WEIGHT[it], 0);
  const curves: { it: ItemId; g: number[]; c: number[]; k: number }[] = [];
  for (const it of ITEM_IDS) {
    const o = offer(state, from, it);
    const cap = Math.min(o.avail, Math.floor(Math.max(0, room) / WEIGHT[it]));
    if (cap <= 0) continue;
    const base = own[it] ? saleValue(state, to, it, own[it]!).revenue : 0;
    const t = TRANSPORT_COST * path.hours * WEIGHT[it];
    const g = [0], cs = [0];
    for (let n = 1; n <= cap; n++) cs.push(costOf(o, n));
    // recette espérée : une embuscade réussie emporte la moitié de la cargaison
    for (let n = 1; n <= cap; n++) g.push((saleValue(state, to, it, (own[it] ?? 0) + n).revenue - base) * keep - cs[n] - t * n);
    if (g.some(x => x > 0)) curves.push({ it, g, c: cs, k: 0 });
  }
  let gain = 0;
  for (;;) {
    let best: { c: typeof curves[number]; n: number; ratio: number } | undefined;
    for (const c of curves) {
      const w = WEIGHT[c.it];
      for (let n = c.k + 1; n < c.g.length && (n - c.k) * w <= room && c.c[n] - c.c[c.k] <= money; n++) {
        const dg = c.g[n] - c.g[c.k];
        // chaque palier doit rapporter au moins 10 % de ce qu'il coûte : les prix de là-bas auront bougé
        if (dg < 0.1 * (c.c[n] - c.c[c.k])) continue;
        const ratio = dg / ((n - c.k) * w);
        if (!best || ratio > best.ratio) best = { c, n, ratio };
      }
    }
    if (!best) break;
    room -= (best.n - best.c.k) * WEIGHT[best.c.it];
    money -= best.c.c[best.n] - best.c.c[best.c.k];
    gain += best.c.g[best.n] - best.c.g[best.c.k];
    best.c.k = best.n;
  }
  let weight = 0, cost = 0;
  for (const c of curves) if (c.k > 0) { order[c.it] = c.k; weight += c.k * WEIGHT[c.it]; cost += c.c[c.k]; }
  return { order, gain: Math.round(gain), weight, cost };
}

/** Combien de ce bien trouverait preneur à `to` aujourd'hui (commandes comprises), dans la limite d'une charrette. */
export function sellableAt(state: GameState, to: string, item: ItemId): number {
  return saleValue(state, to, item, Math.floor(CARAVAN_CAPACITY / WEIGHT[item])).sold;
}

/**
 * Devis : pour chaque bien vendu ici et acheté là-bas, le prix d'achat, ce qui trouverait preneur,
 * la quantité la plus rentable et le bénéfice attendu. Les prix de là-bas sont ceux d'aujourd'hui :
 * ils auront pu changer à l'arrivée (autres caravanes, consommation).
 */
export function charterQuote(state: GameState, to: string): { lines: CharterLine[]; hours: number; fees: { cart: number; carter: number } } | undefined {
  const p = state.characters[state.playerId];
  const from = townOf(state, p.locationId);
  const path = from && from !== to ? roadPath(state, from, to) : undefined;
  if (!path || !from) return undefined;
  const lines: CharterLine[] = [];
  const keep = 1 - 0.5 * routeRisk(state, from, to, 0);
  for (const it of ITEM_IDS) {
    const o = offer(state, from, it);
    if (!o.avail) continue;
    const c = contractedAt(state, to, it);
    const cap = Math.min(o.avail, Math.floor(CARAVAN_CAPACITY / WEIGHT[it]));
    const demand = saleValue(state, to, it, cap).sold;
    if (demand <= 0) continue; // personne n'en prendrait là-bas
    // quantité la plus rentable : on ajoute unité par unité tant que la marginale rapporte
    const transport = TRANSPORT_COST * path.hours * WEIGHT[it];
    const { n: advised, gain } = bestQty(state, o, to, it, transport, demand, keep);
    const n1 = Math.max(1, advised);
    const sale = Math.round(saleValue(state, to, it, n1).revenue / n1);
    lines.push({ item: it, weight: WEIGHT[it], buy: o.price, avail: o.avail, demand, sale, contract: c.n, contractPrice: c.price,
      advised, gain, margin: Math.round((advised ? gain / advised : sale - o.price - transport) * 10) / 10, known: c.n > 0 && c.n >= n1 });
    void p;
  }
  lines.sort((a, b) => b.gain - a.gain || b.margin / b.weight - a.margin / a.weight);
  return { lines, hours: path.hours, fees: charterFees(path.hours) };
}

/** Les biens du joueur disponibles au départ de `from` : sa besace s'il est là, et les coffres de ses logis du lieu. */
export function ownStock(state: GameState, from: string, withBag = true): Inventory {
  const p = state.characters[state.playerId];
  const out: Inventory = {};
  if (withBag && townOf(state, p.locationId) === from) for (const it of ITEM_IDS) if (qty(p.inventory, it)) addItem(out, it, qty(p.inventory, it));
  for (const pr of homesIn(state, from)) for (const it of ITEM_IDS) if (qty(pr.storage, it)) addItem(out, it, qty(pr.storage, it));
  return out;
}
function homesIn(state: GameState, from: string) {
  return state.properties.filter(pr => pr.settlementId === from && (pr.tenantId === state.playerId || pr.ownerId === state.playerId));
}

/** Pour les biens du joueur : prix espéré et débouché à destination (ceux que personne n'achète là-bas sont omis). */
export function ownQuote(state: GameState, from: string, to: string, withBag = true): { item: ItemId; have: number; sale: number; known: boolean; demand: number; weight: number; contract: number }[] {
  const have = ownStock(state, from, withBag);
  return ITEM_IDS.filter(it => qty(have, it) > 0).map(it => {
    const c = contractedAt(state, to, it);
    const demand = saleValue(state, to, it, Math.min(qty(have, it), Math.floor(CARAVAN_CAPACITY / WEIGHT[it]))).sold;
    const n1 = Math.max(1, demand);
    return { item: it, have: qty(have, it), sale: Math.round(saleValue(state, to, it, n1).revenue / n1), known: c.n > 0 && c.n >= n1, demand, weight: WEIGHT[it], contract: c.n };
  }).filter(l => l.demand > 0);
}

/** Commandes prises par le joueur auprès d'établissements de `to`, pour ce bien : quantité restant due et prix (le plus bas). */
export function contractedAt(state: GameState, to: string, item: ItemId): { n: number; price: number } {
  let n = 0, price = Infinity;
  for (const o of state.orders) {
    if (o.status !== 'taken' || o.takerId !== state.playerId || o.item !== item) continue;
    const b = state.businesses[o.businessId];
    if (!b || settlementIdOf(state, b.locationId) !== to) continue;
    n += o.qty - o.delivered; price = Math.min(price, o.unitPrice);
  }
  return { n, price: n ? price : 0 };
}

type Qty = Partial<Record<ItemId, number>>;
const clean = (q: Qty = {}) => ITEM_IDS.map(it => [it, Math.max(0, Math.floor(q[it] ?? 0))] as const).filter(([, n]) => n > 0);

/**
 * Lance une charrette de `from` vers `to` : achats `order`, biens du joueur `own`, escorte `escortIds`.
 * Sans vérifier où se trouve le joueur (les tournées partent sans lui) ; tout est payé de sa bourse.
 */
function launchCharter(state: GameState, from: string, to: string, order: Qty, own: Qty, escortIds: string[], routeId?: string): ActionResult & { hours?: number } {
  const p = state.characters[state.playerId];
  if (!state.settlements[from] || !state.settlements[to]) return no('Destination inconnue.');
  if (from === to) return no('La charrette doit partir vers une autre localité.');
  const path = roadPath(state, from, to);
  if (!path) return no(`Aucune route ne mène de ${state.settlements[from].name} à ${state.settlements[to].name}.`);
  if (playerCaravans(state).length >= MAX_CHARTERS) return no(`Tu as déjà ${MAX_CHARTERS} charrettes sur les routes : attends qu’une rentre.`);
  const want = clean(order), mine = clean(own);
  if (!want.length && !mine.length) return no('La charrette est vide : choisis ce que tu veux y charger.');
  const load: Inventory = {};
  for (const [it, n] of [...want, ...mine]) addItem(load, it, n);
  if (weightOf(load) > CARAVAN_CAPACITY) return no(`Trop lourd : ${weightOf(load)} livres pour une charrette qui en porte ${CARAVAN_CAPACITY}.`);
  const stock = ownStock(state, from, !routeId);
  for (const [it, n] of mine) if (qty(stock, it) < n) return no(`Tu n’as que ${qty(stock, it)} ${ITEMS[it].plural} ici (besace et coffre).`);
  const carter = carterFor(state, from);
  if (!carter) return no(`Personne n’est libre à ${state.settlements[from].name} pour mener une charrette (ni sans-emploi, ni ouvrier que l’intendance puisse prêter).`);
  const free = new Set(escortCandidates(state).map(c => c.id));
  const escorts = [...new Set(escortIds)];
  for (const id of escorts) if (!free.has(id)) return no(`${state.characters[id] ? fullName(state.characters[id]) : 'Cet homme'} ne peut pas escorter la charrette (absent, blessé ou déjà en route).`);
  // ce que coûterait la cargaison, lot par lot, chez les échoppes les moins chères
  const plan: { b: Business; it: ItemId; n: number; price: number }[] = [];
  let goods = 0;
  for (const [it, n] of want) {
    const o = offer(state, from, it);
    if (o.avail < n) return no(`On ne trouve que ${o.avail} ${ITEMS[it].plural} à vendre à ${state.settlements[from].name}.`);
    let left = n;
    for (const s of o.sellers) {
      if (left <= 0) break;
      const k = Math.min(left, s.n);
      plan.push({ b: s.b, it, n: k, price: s.price });
      goods += k * s.price;
      left -= k;
    }
  }
  const fees = charterFees(path.hours);
  const total = goods + fees.cart + fees.carter;
  if (p.money < total) return no(`Il te faut ${total} d (marchandise ${goods} d, charrette ${fees.cart} d, charretier ${fees.carter} d) ; tu n’en as que ${p.money}.`);
  // paiements réels : les échoppes, l'intendance (charrette), le charretier (gages d'avance)
  const cargo: Inventory = {};
  for (const l of plan) {
    transferMoney(state, P.c(p.id), P.b(l.b.id), l.n * l.price);
    addItem(l.b.stock, l.it, -l.n);
    addItem(cargo, l.it, l.n);
    state.stats.trades += 1;
  }
  // les biens du joueur : la besace d'abord (s'il est là), puis le coffre
  const here = !routeId && townOf(state, p.locationId) === from;
  for (const [it, n] of mine) {
    let left = n;
    if (here) { const k = Math.min(left, qty(p.inventory, it)); if (k > 0) { addItem(p.inventory, it, -k); left -= k; } }
    for (const pr of homesIn(state, from)) { if (left <= 0) break; const k = Math.min(left, qty(pr.storage, it)); if (k > 0) { addItem(pr.storage, it, -k); left -= k; } }
    addItem(cargo, it, n);
  }
  transferMoney(state, P.c(p.id), P.b(state.settlements[from].manorId), fees.cart);
  transferMoney(state, P.c(p.id), P.c(carter.id), fees.carter);
  if (!carter.employerId) carter.goal = { kind: 'trouver_emploi' };
  depart(state, carter, from, to, path.hours, cargo, total, false, { ownerId: p.id, escortIds: escorts, routeId });
  const desc = inventoryText(cargo, ITEMS);
  const esc = escorts.map(id => state.characters[id].firstName);
  logEvent(state, {
    type: 'caravan', actorId: routeId ? undefined : p.id, targetId: routeId ? p.id : carter.id, locationId: state.settlements[from].squareId, importance: 2,
    text: routeId
      ? `Tournée : ta charrette quitte ${state.settlements[from].name} pour ${state.settlements[to].name}, menée par ${fullName(carter)} : ${desc} (${total} d engagés).`
      : `${fullName(p)} affrète une charrette pour ${state.settlements[to].name}, menée par ${fullName(carter)}${esc.length ? ` et escortée par ${esc.join(', ')}` : ''} : ${desc}.`,
    witnesses: [carter.id, ...escorts],
  });
  return { ...ok(`La charrette part pour ${state.settlements[to].name} (${path.hours} h de route), menée par ${carter.firstName}${esc.length ? `, avec ${esc.join(' et ')} en escorte` : ', sans escorte'} : ${desc}. Coût : ${goods} d de marchandise, ${fees.cart} d de charrette, ${fees.carter} d de gages. La recette te sera versée à l’arrivée ; la charrette rentrera ensuite avec les invendus.`, 0), hours: path.hours };
}

/**
 * Affréter une charrette depuis la localité où l'on se trouve, vers `to` : achats `order`,
 * biens de sa besace ou de son coffre `own`, escorte `escortIds`.
 */
export function charterCaravan(state: GameState, to: string, order: Qty, escortIds: string[] = [], own: Qty = {}): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const from = townOf(state, p.locationId);
  if (!from) return no('Rends-toi dans une localité pour affréter une charrette.');
  const r = launchCharter(state, from, to, order, own, escortIds);
  if (!r.ok) return r;
  finish(state, p, 30);
  return ok(r.message, 30);
}

// ── Tournées confiées à l'intendant ──────────────────────────

export const MAX_ROUTES = 3;

export function tradeRoutes(state: GameState) { return state.tradeRoutes ?? []; }

/** Établir une tournée : la même charrette partira chaque semaine, ce jour-là à 7 h, sans toi. */
export function createTradeRoute(state: GameState, to: string, order: Qty, own: Qty = {}): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const from = townOf(state, p.locationId);
  if (!from || !roadPath(state, from, to) || from === to) return no('Choisis une destination reliée par la route.');
  if (tradeRoutes(state).length >= MAX_ROUTES) return no(`Tu as déjà ${MAX_ROUTES} tournées : arrêtes-en une.`);
  if (!clean(order).length && !clean(own).length) return no('Une tournée sans rien à charger ne sert à rien.');
  const ownOk = Object.fromEntries(clean(own)) as Qty;
  const route: TradeRoute = { id: newId(state, 'tr'), from, to, order: Object.fromEntries(clean(order)) as Qty, own: ownOk, weekday: toDate(state.time).weekday, runs: 0, profit: 0 };
  (state.tradeRoutes ??= []).push(route);
  // premier départ tout de suite, avec ce qui est là
  const first = runRoute(state, route);
  finish(state, p, 20);
  return ok(`L’intendant prend note : chaque ${WEEKDAYS[route.weekday].toLowerCase()}, une charrette partira de ${state.settlements[from].name} pour ${state.settlements[to].name}, payée de ta bourse.${clean(own).length ? ' Tes biens seront pris dans ton coffre d’ici.' : ''} ${first}`, 20);
}

export function stopTradeRoute(state: GameState, id: string): ActionResult {
  const r = tradeRoutes(state).find(x => x.id === id);
  if (!r) return no('Tournée inconnue.');
  state.tradeRoutes = tradeRoutes(state).filter(x => x.id !== id);
  return ok(`Tournée ${state.settlements[r.from].name} → ${state.settlements[r.to].name} arrêtée (${r.runs} voyage${r.runs > 1 ? 's' : ''}, bilan ${r.profit >= 0 ? '+' : ''}${r.profit} d). Les charrettes en route finiront leur voyage.`, 0);
}

/** Lance un voyage d'une tournée, réduit à ce qui se trouve (marchandise, coffre, débouché, bourse). */
function runRoute(state: GameState, r: TradeRoute): string {
  const p = state.characters[state.playerId];
  r.lastDay = Math.floor(state.time / MIN_PER_DAY);
  const order: Qty = {}, own: Qty = {};
  const stock = ownStock(state, r.from, false);
  let weight = 0;
  for (const [it, n] of clean(r.own)) {
    const k = Math.min(n, qty(stock, it), Math.floor((CARAVAN_CAPACITY - weight) / WEIGHT[it]));
    if (k > 0) { own[it] = k; weight += k * WEIGHT[it]; }
  }
  let budget = p.money - charterFees(roadPath(state, r.from, r.to)?.hours ?? 0).cart - charterFees(roadPath(state, r.from, r.to)?.hours ?? 0).carter;
  for (const [it, n] of clean(r.order)) {
    const o = offer(state, r.from, it);
    // l'intendant n'achète que ce qui doit rapporter, d'après les prix du jour là-bas
    const hours = roadPath(state, r.from, r.to)?.hours ?? 0;
    const advised = bestQty(state, o, r.to, it, TRANSPORT_COST * hours * WEIGHT[it], sellableAt(state, r.to, it), 1 - 0.5 * routeRisk(state, r.from, r.to, 0)).n;
    let k = Math.min(n, o.avail, advised, Math.floor((CARAVAN_CAPACITY - weight) / WEIGHT[it]));
    // budget : au prix du lot le plus cher qu'il faudra prendre (prudence)
    while (k > 0 && costOf(o, k) > budget) k--;
    if (k > 0) { order[it] = k; weight += k * WEIGHT[it]; budget -= costOf(o, k); }
  }
  const res = launchCharter(state, r.from, r.to, order, own, [], r.id);
  if (res.ok) { r.runs += 1; return `Premier départ : ${res.message}`; }
  logEvent(state, { type: 'caravan', targetId: p.id, locationId: state.settlements[r.from].squareId, importance: 2,
    text: `Tournée ${state.settlements[r.from].name} → ${state.settlements[r.to].name} : pas de départ cette semaine. ${res.message}` });
  return `Pas de départ aujourd’hui : ${res.message}`;
}
function costOf(o: Offer, n: number): number {
  let left = n, c = 0;
  for (const s of o.sellers) { if (left <= 0) break; const k = Math.min(left, s.n); c += k * s.price; left -= k; }
  return c;
}

/** Chaque heure : à 7 h, les tournées du jour partent. */
export function hourlyTradeRoutes(state: GameState): void {
  if (!state.tradeRoutes?.length || state.gameOver) return;
  const d = toDate(state.time);
  if (d.hour !== 7) return;
  const day = Math.floor(state.time / MIN_PER_DAY);
  for (const r of state.tradeRoutes.slice()) if (r.weekday === d.weekday && r.lastDay !== day) runRoute(state, r);
}

// ── Mener soi-même une charrette ─────────────────────────────

export const CART_DAY_FEE = 6; // location d'une charrette et de sa mule, par jour

/** Louer une charrette à l'intendance : ta charge augmente de 90 livres. Payée chaque jour tant que tu la gardes. */
export function rentCart(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const sid = townOf(state, p.locationId);
  if (!sid) return no('On loue une charrette dans une localité.');
  if (p.cart) return no('Tu mènes déjà une charrette.');
  if (p.money < CART_DAY_FEE) return no(`Il faut ${CART_DAY_FEE} d pour la première journée.`);
  transferMoney(state, P.c(p.id), P.b(state.settlements[sid].manorId), CART_DAY_FEE);
  p.cart = true;
  finish(state, p, 15);
  return ok(`L’intendance te loue une charrette et sa mule (${CART_DAY_FEE} d par jour, prélevés chaque matin). Tu peux porter ${carryCapacity(p)} livres. Une charrette chargée attire davantage les brigands. Rends-la dans n’importe quelle localité.`, 15);
}

export function returnCart(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  if (!p.cart) return no('Tu ne mènes aucune charrette.');
  if (!townOf(state, p.locationId)) return no('On rend la charrette dans une localité.');
  const base = carryCapacity({ ...p, cart: false });
  if (weightOf(p.inventory) > base) return no(`Décharge d’abord : sans charrette tu ne portes que ${base} livres (tu en as ${weightOf(p.inventory)}).`);
  p.cart = false;
  finish(state, p, 10);
  return ok('Tu rends la charrette à l’intendance.', 10);
}

/** Chaque matin : la location du jour. Faute de paiement, l'intendance reprend la charrette et saisit ce qui dépasse. */
export function dailyCart(state: GameState): void {
  const p = state.characters[state.playerId];
  if (!p?.alive || !p.cart) return;
  const sid = townOf(state, p.locationId) ?? townOf(state, p.homeId) ?? state.settlementOrder[0];
  const manor = state.businesses[state.settlements[sid].manorId];
  if (transferMoney(state, P.c(p.id), P.b(manor.id), CART_DAY_FEE)) return;
  p.cart = false;
  const base = carryCapacity(p);
  const seized: Inventory = {};
  for (const it of [...ITEM_IDS].sort((a, b) => WEIGHT[b] - WEIGHT[a])) {
    while (weightOf(p.inventory) > base && qty(p.inventory, it) > 0) { addItem(p.inventory, it, -1); addItem(manor.stock, it, 1); addItem(seized, it, 1); }
  }
  const lost = inventoryText(seized, ITEMS);
  logEvent(state, { type: 'caravan', targetId: p.id, importance: 3, locationId: p.locationId,
    text: `Faute de ${CART_DAY_FEE} d pour la journée, l’intendance reprend ta charrette${lost ? ` et garde ce que tu ne peux pas porter : ${lost}` : ''}.` });
}
