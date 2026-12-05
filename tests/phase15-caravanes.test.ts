// Phase 15, deuxième étape — les caravanes affrétées par le joueur.
import { describe, expect, it } from 'vitest';
import {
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
    const l = q?.lines[0];
    if (l && (!best || l.margin > best.m)) best = { to, item: l.item, n: Math.min(l.avail, Math.floor(40 / l.weight), 12), m: l.margin };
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
    advanceTime(s, 4 * MIN_PER_DAY);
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
