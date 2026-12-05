// Phase 15, quatrième étape — les commandes d'ailleurs, livrées à pied ou par charrette.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, allBusinesses, businessesIn, charterCaravan, charterQuote, checkIntegrity, createWorld, itemBalance, MIN_PER_DAY,
  moneyBalance, ORDER_DAYS, P, postOrder, qty, roadPath, settlementIdOf, takeOrder, toDate, totalItems, totalMoney, transferMoney,
  type GameState, type ItemId,
} from '../src/engine';

function fund(s: GameState, amount: number) {
  const p = s.characters.player;
  for (const b of allBusinesses(s).slice().sort((a, b) => b.treasury - a.treasury)) {
    const take = Math.min(Math.max(0, b.treasury - 60), amount - p.money);
    if (take > 0) transferMoney(s, P.b(b.id), P.c(p.id), take);
  }
  return p;
}

/** Une commande affichée dans une autre localité, pour un bien vendu ici. */
function farOrder(s: GameState) {
  const p = s.characters.player;
  const here = settlementIdOf(s, p.locationId);
  for (const to of s.settlementOrder) {
    if (to === here || !roadPath(s, here, to)) continue;
    for (const b of businessesIn(s, to)) for (const it of b.buys as ItemId[]) {
      if (b.kind === 'market') continue;
      const sold = businessesIn(s, here).some(x => x.sells.includes(it) && qty(x.stock, it) > 10);
      if (!sold) continue;
      if (b.treasury < 300) { const rich = allBusinesses(s).filter(x => x.id !== b.id).sort((x, y) => y.treasury - x.treasury)[0]; transferMoney(s, P.b(rich.id), P.b(b.id), Math.min(300 - b.treasury, rich.treasury - 50)); }
      const o = postOrder(s, b, it);
      if (o) return { o, to, b };
    }
  }
  throw new Error('aucune commande possible');
}

describe('Commandes d’ailleurs', () => {
  it('se prennent depuis une autre place, avec un délai qui tient compte de la route', () => {
    const s = createWorld(1540);
    const p = s.characters.player;
    p.locationId = s.settlements[settlementIdOf(s, p.locationId)].squareId;
    const { o, to } = farOrder(s);
    const here = settlementIdOf(s, p.locationId);
    const r = takeOrder(s, o.id);
    expect(r.ok, r.message).toBe(true);
    expect(o.status).toBe('taken');
    expect(o.deadlineDay - toDate(s.time).day).toBe(ORDER_DAYS + Math.ceil(roadPath(s, here, to)!.hours / 6));
  });

  it('une charrette affrétée livre la commande au prix convenu avant de vendre le reste', () => {
    const s = createWorld(1541);
    const p = fund(s, 600);
    p.locationId = s.settlements[settlementIdOf(s, p.locationId)].squareId;
    const { o, to, b } = farOrder(s);
    const m0 = totalMoney(s), i0 = totalItems(s);
    expect(takeOrder(s, o.id).ok).toBe(true);
    const line = charterQuote(s, to)!.lines.find(l => l.item === o.item)!;
    expect(line.contract).toBe(o.qty);
    expect(line.sale).toBe(o.unitPrice);
    const n = Math.min(o.qty, line.avail);
    const stock0 = qty(b.stock, o.item);
    expect(charterCaravan(s, to, { [o.item]: n }).ok).toBe(true);
    const money1 = p.money;
    for (let d = 0; d < 2; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    expect(o.delivered).toBe(n);
    if (n === o.qty) expect(o.status).toBe('done');
    expect(qty(b.stock, o.item)).toBeGreaterThanOrEqual(stock0 + n - 40); // l'atelier a pu en consommer
    const ev = s.events.find(e => e.targetId === p.id && e.text.startsWith('Commande :'));
    expect(ev, 'récit de livraison').toBeTruthy();
    expect(p.money).toBeGreaterThan(money1); // payé (caisse, bourse du patron ou dette reconnue)
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 30000);

  it('pas plus de trois commandes à la fois', () => {
    const s = createWorld(1542);
    const p = s.characters.player;
    p.locationId = s.settlements[settlementIdOf(s, p.locationId)].squareId;
    const res: boolean[] = [];
    for (let i = 0; i < 4; i++) { const { o } = farOrder(s); res.push(takeOrder(s, o.id).ok); }
    expect(res).toEqual([true, true, true, false]);
  });
});
