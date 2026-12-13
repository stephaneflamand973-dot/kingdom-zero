// Phase 15, deuxième étape — les caravanes affrétées par le joueur.
import { describe, expect, it } from 'vitest';
import { businessesIn,
  advanceTime, allBusinesses, charterCaravan, charterFees, charterQuote, checkIntegrity, convoyGuards, createWorld, escortCandidates,
  hireManAtArms, itemBalance, MIN_PER_DAY, moneyBalance, P, playerCaravans, qty, roadPath, settlementIdOf, totalItems, totalMoney,
  transferMoney, type GameState, type ItemId,
} from '../src/engine';

function fund(s: GameState, amount: number) {
  const p = s.characters.player;
  for (const b of allBusinesses(s).slice().sort((a, b) => b.treasury - a.treasury)) {
    const take = Math.min(Math.max(0, b.treasury - 60), amount - p.money);
    if (take > 0) transferMoney(s, P.b(b.id), P.c(p.id), take);
  }
  return p;
}

/** La meilleure destination et une cargaison raisonnable d'après le devis. */
function bestTrip(s: GameState): { to: string; order: Partial<Record<ItemId, number>> } {
  const p = s.characters.player;
  const from = settlementIdOf(s, p.locationId);
  let best: { to: string; item: ItemId; n: number; m: number } | undefined;
  for (const to of s.settlementOrder) {
    if (to === from) continue;
    const q = charterQuote(s, to);
    const l = q?.lines.find(x => x.advised > 0) ?? q?.lines[0];
    if (l && (!best || l.margin > best.m)) best = { to, item: l.item, n: Math.min(l.advised || l.avail, l.avail, Math.floor(40 / l.weight), 12), m: l.margin };
  }
  return { to: best!.to, order: { [best!.item]: best!.n } };
}

describe('Charrettes affrétées par le joueur', () => {
  it('achat réel, voyage, vente au profit du joueur, retour de la charrette : comptes exacts', () => {
    const s = createWorld(1520);
    const p = fund(s, 600);
    const m0 = totalMoney(s), i0 = totalItems(s);
    const { to, order } = bestTrip(s);
    const from = settlementIdOf(s, p.locationId);
    const hours = roadPath(s, from, to)!.hours;
    const money0 = p.money;
    const r = charterCaravan(s, to, order);
    expect(r.ok, r.message).toBe(true);
    const [cv] = playerCaravans(s);
    expect(cv.ownerId).toBe(p.id);
    expect(cv.merchantId).not.toBe(p.id);
    const carter = s.characters[cv.merchantId];
    expect(carter.activity.kind).toBe('travel');
    expect(p.money).toBe(money0 - cv.cost);
    expect(cv.cost).toBeGreaterThan(charterFees(hours).cart + charterFees(hours).carter);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
    // arrivée : la recette va au joueur, la charrette repart vers chez elle
    const before = p.money;
    advanceTime(s, hours * 60 + 60);
    const sale = s.events.find(e => e.type === 'caravan' && e.targetId === p.id && e.text.startsWith('Ta charrette arrive'));
    expect(sale).toBeTruthy();
    expect(p.knownEvents).toContain(sale!.id);
    const revenue = (sale!.data as { revenue: number }).revenue;
    expect(revenue).toBeGreaterThan(0);
    expect(p.money).toBeGreaterThanOrEqual(before + revenue - 40); // le joueur a pu dépenser un peu entre-temps (repas)
    const back = playerCaravans(s)[0];
    expect(back?.returning).toBe(true);
    // retour au point de départ
    advanceTime(s, hours * 60 + 60);
    expect(playerCaravans(s)).toEqual([]);
    expect(settlementIdOf(s, carter.locationId)).toBe(from);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 30000);

  it('les hommes d’armes escortent la charrette, la défendent et reviennent', () => {
    const s = createWorld(1521);
    const p = fund(s, 800);
    const from = settlementIdOf(s, p.locationId);
    const hire = Object.values(s.characters).filter(x => !x.isPlayer && x.alive && x.age >= 18 && x.age < 50 && !x.employerId && x.profession !== 'seigneur'
      && !allBusinesses(s).some(b => b.ownerId === x.id) && !s.orgOrder.some(id => s.orgs[id].members.includes(x.id)) && settlementIdOf(s, x.homeId) === from).slice(0, 2);
    for (const c of hire) { c.locationId = p.locationId; c.health = 100; c.sick = 0; expect(hireManAtArms(s, c.id).ok).toBe(true); }
    const ids = escortCandidates(s).map(c => c.id);
    expect(ids.length).toBeGreaterThan(0);
    const { to, order } = bestTrip(s);
    const r = charterCaravan(s, to, order, ids);
    expect(r.ok, r.message).toBe(true);
    const cv = playerCaravans(s)[0];
    expect(cv.escortIds).toEqual(ids);
    expect(convoyGuards(s, cv).map(c => c.id)).toEqual(ids);
    advanceTime(s, 60);
    // en route, l'escorte reste avec la charrette au lieu de suivre le joueur
    for (const id of ids) expect(s.characters[id].locationId).toBe(s.characters[cv.merchantId].locationId);
    expect(escortCandidates(s)).toEqual([]);
    for (let d = 0; d < 4; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    expect(s.gameOver).toBeUndefined();
    expect(playerCaravans(s)).toEqual([]);
    for (const id of ids) if (s.characters[id].alive) expect(s.characters[id].activity.kind).not.toBe('travel');
    expect(checkIntegrity(s)).toEqual([]);
  }, 30000);

  it('refus clairs : rien à charger, trop lourd, pas assez d’argent, destination identique', () => {
    const s = createWorld(1522);
    const p = s.characters.player;
    const from = settlementIdOf(s, p.locationId);
    const to = s.settlementOrder.find(id => id !== from && roadPath(s, from, id))!;
    expect(charterCaravan(s, to, {}).ok).toBe(false);
    expect(charterCaravan(s, from, { grain: 1 }).message).toContain('autre localité');
    expect(charterCaravan(s, to, { iron: 500 }).message).toMatch(/Trop lourd|ne trouve/);
    p.money = 0;
    const line = charterQuote(s, to)!.lines[0];
    expect(charterCaravan(s, to, { [line.item]: 1 }).message).toContain('Il te faut');
    expect(playerCaravans(s)).toEqual([]);
  });

  it('le devis donne prix d’achat, prix espéré et frais', () => {
    const s = createWorld(1523);
    const from = settlementIdOf(s, s.characters.player.locationId);
    const to = s.settlementOrder.find(id => id !== from)!;
    const q = charterQuote(s, to)!;
    expect(q.hours).toBe(roadPath(s, from, to)!.hours);
    expect(q.lines.length).toBeGreaterThan(0);
    for (const l of q.lines) { expect(l.buy).toBeGreaterThan(0); expect(l.avail).toBeGreaterThan(0); expect(qty({ [l.item]: 1 }, l.item)).toBe(1); }
    expect(q.fees.cart).toBeGreaterThan(0);
  });
});

describe('Tes propres biens, tes tournées, ta charrette', () => {
  it('on charge ses biens de la besace et du coffre : rien n’est acheté pour eux', async () => {
    const { ownQuote, ownStock } = await import('../src/engine');
    const s = createWorld(1530);
    const p = fund(s, 400);
    const from = settlementIdOf(s, p.locationId);
    const m0 = totalMoney(s), i0 = totalItems(s);
    // un bien que l'une des destinations achète
    let to = '', item: ItemId = 'wood';
    for (const id of s.settlementOrder) if (id !== from && roadPath(s, from, id)) {
      const keep = { ...p.inventory };
      p.inventory.wood = 30; p.inventory.bread = 30;
      const l = ownQuote(s, from, id)[0];
      p.inventory = keep;
      if (l) { to = id; item = l.item; break; }
    }
    expect(to).not.toBe('');
    // le joueur « trouve » 20 unités : on les prend sur une échoppe pour garder le bilan exact
    const src = allBusinesses(s).find(b => qty(b.stock, item) >= 20)!;
    src.stock[item]! -= 20; p.inventory[item] = (p.inventory[item] ?? 0) + 20;
    expect(qty(ownStock(s, from), item)).toBeGreaterThanOrEqual(20);
    const money0 = p.money;
    const r = charterCaravan(s, to, {}, [], { [item]: 20 });
    expect(r.ok, r.message).toBe(true);
    const cv = playerCaravans(s)[0];
    const fees = charterFees(roadPath(s, from, to)!.hours);
    expect(money0 - p.money).toBe(fees.cart + fees.carter); // seuls les frais sont payés
    expect(qty(cv.cargo, item)).toBe(20);
    expect(charterCaravan(s, to, {}, [], { [item]: 999 }).ok).toBe(false);
    advanceTime(s, 2 * MIN_PER_DAY);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 30000);

  it('une tournée repart chaque semaine sans le joueur, et s’arrête sur demande', async () => {
    const { createTradeRoute, stopTradeRoute, tradeRoutes } = await import('../src/engine');
    const s = createWorld(1531);
    // laisser les prix s'écarter d'une ville à l'autre : l'intendant exige 10 % de marge
    for (let d = 0; d < 10; d++) { s.characters.player.needs.hunger = 0; s.characters.player.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    const p = fund(s, 1500);
    // un écart de prix sûr, pour que le test ne dépende pas des marges du moment (le monde a changé à la story 012) :
    // la ville du joueur regorge d'outils, Saint-Aubin n'en a plus
    const here = settlementIdOf(s, p.locationId);
    for (const b of businessesIn(s, here)) if (b.sells.includes('tools')) b.stock.tools = 40;
    for (const b of businessesIn(s, 'staubin')) delete b.stock.tools;
    // le grand livre compte depuis la création du monde : on ramène les totaux à ce point de départ
    const L = s.ledger;
    const m0 = totalMoney(s) - L.externalMoneyIn + L.externalMoneyOut;
    const i0 = Object.fromEntries(Object.entries(totalItems(s)).map(([it, n]) => [it, (n ?? 0) - (L.produced[it as ItemId] ?? 0) + (L.consumed[it as ItemId] ?? 0) - (L.externalItemsIn[it as ItemId] ?? 0) + (L.removedItems[it as ItemId] ?? 0)]));
    const { to, order } = bestTrip(s);
    const r = createTradeRoute(s, to, order);
    expect(r.ok, r.message).toBe(true);
    const route = tradeRoutes(s)[0];
    expect(route.runs).toBe(1);
    // le joueur s'en va ailleurs : la tournée continue
    p.locationId = s.settlements[to].squareId;
    for (let d = 0; d < 21; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    const tried = s.events.filter(e => e.targetId === p.id && e.text.startsWith('Tournée'));
    expect(route.runs + tried.filter(e => e.text.includes('pas de départ')).length).toBeGreaterThanOrEqual(3);
    expect(route.runs).toBeGreaterThanOrEqual(1); // l’intendant ne lance pas un voyage à perte : il prévient
    expect(stopTradeRoute(s, route.id).ok).toBe(true);
    expect(tradeRoutes(s)).toEqual([]);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 60000);

  it('mener soi-même une charrette : charge augmentée, location quotidienne, saisie faute de paiement', async () => {
    const { rentCart, returnCart, carryCapacity, CART_DAY_FEE, weightOf } = await import('../src/engine');
    const s = createWorld(1532);
    const p = fund(s, 100);
    const m0 = totalMoney(s), i0 = totalItems(s);
    const base = carryCapacity(p);
    expect(rentCart(s).ok).toBe(true);
    expect(carryCapacity(p)).toBe(base + 90);
    const src = allBusinesses(s).slice().sort((a, b) => qty(b.stock, 'wood') - qty(a.stock, 'wood'))[0];
    const n = Math.min(qty(src.stock, 'wood'), Math.ceil((base + 10) / 2));
    src.stock.wood! -= n; p.inventory.wood = (p.inventory.wood ?? 0) + n;
    expect(weightOf(p.inventory)).toBeGreaterThan(base);
    expect(returnCart(s).ok).toBe(false); // trop chargé pour la rendre
    const before = p.money;
    p.needs.hunger = 0;
    advanceTime(s, MIN_PER_DAY);
    expect(before - p.money).toBeGreaterThanOrEqual(CART_DAY_FEE);
    // plus un sou : l'intendance reprend la charrette et garde l'excédent
    transferMoney(s, P.c(p.id), P.b(src.id), p.money);
    p.needs.hunger = 0;
    advanceTime(s, MIN_PER_DAY);
    expect(p.cart).toBeFalsy();
    expect(weightOf(p.inventory)).toBeLessThanOrEqual(carryCapacity(p));
    expect(s.events.some(e => e.targetId === p.id && e.text.includes('reprend ta charrette'))).toBe(true);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 30000);

  it('sur une route, aucune action de charrette ne plante : on est hors de toute localité', async () => {
    const { rentCart, createTradeRoute } = await import('../src/engine');
    const s = createWorld(1533);
    const p = fund(s, 200);
    p.locationId = s.roads[0].locationId;
    expect(rentCart(s).ok).toBe(false);
    expect(charterCaravan(s, 'staubin', { wood: 1 }).ok).toBe(false);
    expect(createTradeRoute(s, 'staubin', { wood: 1 }).ok).toBe(false);
    expect(charterQuote(s, 'staubin')).toBeUndefined();
  });
});
