// Playtest du 5 décembre (C12) : le pilote automatique laissait mourir la boutique d'un joueur riche.
import { describe, expect, it } from 'vitest';
import { autoSteward, createWorld, found, liveDays, ownedBusinesses, reserveFor, settlementIdOf, toDate, totalMoney } from '../src/engine';

describe('Intendant du joueur', () => {
  it('renfloue une jeune affaire tombée sous sa réserve, mais pas une affaire qui perd après son lancement', () => {
    const s = createWorld(2);
    const p = s.characters[s.playerId];
    // 42 jours, quitte à reprendre : le pilote rend la main au matin d'un tournoi (C40)
    const until = s.time + 42 * 24 * 60;
    while (s.time < until) liveDays(s, Math.max(1, Math.round((until - s.time) / (24 * 60))));
    p.locationId = s.settlements[settlementIdOf(s, p.homeId || p.locationId)].squareId;
    // le test vise l'intendant, pas l'épargne : de quoi fonder la boulangerie et la renflouer, quoi qu'ait gagné le
    // pilote (story 010 ; depuis la story 016, ses arrêts pour les petites affaires changent un peu son parcours)
    if (p.money < 600) { s.ledger.externalMoneyIn += 600 - p.money; p.money = 600; }
    expect(found(s, 'bakery', 250).ok).toBe(true);
    const m0 = totalMoney(s);
    const b = ownedBusinesses(s, p).find(x => x.kind === 'bakery')!;
    const before = p.money;
    // jeune affaire, caisse vidée : l'intendant la remet à sa réserve
    const drained = b.treasury; b.treasury = 0; p.money += drained; // on déplace l'argent sans en créer
    const lines = autoSteward(s, p);
    const want = b.employees.length ? reserveFor(b) : Math.ceil(reserveFor(b) * 1.3); // sans ouvrier : de quoi embaucher
    expect(b.treasury).toBe(want);
    expect(lines.join(' ')).toMatch(/versés à la caisse/);
    expect(p.money).toBe(before + drained - want);
    // vieille affaire en perte la semaine passée : rien
    b.founded = toDate(s.time).day - 60;
    b.books = { cur: b.books!.cur, past: [{ ...b.books!.cur, sales: 0, purchases: 50, wages: 40 }] };
    const t = b.treasury; b.treasury = 0; p.money += t;
    autoSteward(s, p);
    expect(b.treasury).toBe(0);
    expect(totalMoney(s)).toBe(m0); // l'intendant déplace l'argent, il n'en crée pas
  });
});

import { playerTravelRisk } from '../src/engine';
describe('Confirmation de voyage (C19)', () => {
  it('le risque affiché est nul dans une même localité et reste une probabilité', () => {
    const s = createWorld(3);
    const here = s.characters[s.playerId].locationId;
    const st = s.settlements[settlementIdOf(s, here)];
    expect(playerTravelRisk(s, here, st.squareId)).toBe(0);
    for (const sid of s.settlementOrder) {
      const r = playerTravelRisk(s, here, s.settlements[sid].squareId);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
  });
});
