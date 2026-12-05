// Phase 15 — contrepoids : pas de maître unique du royaume.
import { describe, expect, it } from 'vitest';
import { createWorld, dissolve, landsOf, orgList, P, transferMoney, weeklyGovernance, advanceTime, MIN_PER_DAY, checkIntegrity, moneyBalance, totalMoney } from '../src/engine';

describe('Équilibre des maisons', () => {
  it('une maison éteinte lègue ses terres et son trésor à la maison vivante qui a le moins de terres', () => {
    const s = createWorld(1560);
    const m0 = totalMoney(s);
    const houses = orgList(s, 'house').filter(h => h.leaderId && landsOf(s, h).length);
    const big = houses[0], dying = houses[1];
    // big prend toutes les terres sauf celles de dying et d'une troisième maison
    const small = houses.find(h => h !== big && h !== dying)!;
    for (const id of s.settlementOrder) { const st = s.settlements[id]; if (st.lordHouseId !== dying.id && st.lordHouseId !== small.id) st.lordHouseId = big.id; }
    const theirs = landsOf(s, dying).map(x => x.id);
    // l'héritier attendu : la maison vivante, avec un chef, qui a le moins de terres (puis la plus riche)
    const heir = orgList(s, 'house').filter(h => h !== dying && h.leaderId)
      .sort((a, b) => landsOf(s, a).length - landsOf(s, b).length || b.treasury - a.treasury)[0];
    expect(landsOf(s, heir).length).toBeLessThanOrEqual(landsOf(s, small).length);
    expect(heir).not.toBe(big);
    const t0 = heir.treasury + dying.treasury;
    dissolve(s, dying, 'aucun héritier');
    expect(theirs.length).toBeGreaterThan(0);
    for (const id of theirs) expect(s.settlements[id].lordHouseId).toBe(heir.id);
    expect(heir.treasury).toBe(t0);
    expect(moneyBalance(m0, s)).toBe(0);
  });

  it('qui tient la moitié du royaume ne conquiert plus par ambition', () => {
    const s = createWorld(1561);
    s.observer = true; // le monde tourne sans le joueur (sinon il meurt de faim et tout s'arrête)
    const houses = orgList(s, 'house').filter(h => h.leaderId);
    const H = houses[0];
    // H tient la moitié des terres, hait tout le monde, a un chef ambitieux et un trésor plein
    const half = Math.ceil(s.settlementOrder.length / 2);
    let n = landsOf(s, H).length;
    for (const id of s.settlementOrder) if (n < half && s.settlements[id].lordHouseId !== H.id) { s.settlements[id].lordHouseId = H.id; n++; }
    const lord = s.characters[H.leaderId!];
    lord.traits = ['ambitieux', 'colerique'];
    H.claimId = undefined;
    for (const h of houses) if (h !== H) { H.relations[h.id] = -100; h.relations[H.id] = -100; }
    for (const h of houses) if (h !== H && h.treasury > 50) transferMoney(s, P.o(h.id), P.o(H.id), h.treasury - 50);
    for (let w = 0; w < 30; w++) {
      for (const h of houses) if (h !== H) { H.relations[h.id] = -100; h.relations[H.id] = -100; }
      advanceTime(s, 7 * MIN_PER_DAY);
    }
    expect(s.time).toBeGreaterThan(29 * 7 * MIN_PER_DAY); // le monde a bien tourné
    expect(s.wars.filter(w => w.attackerId === H.id)).toEqual([]);
    expect(landsOf(s, H).length).toBe(half);
    expect(checkIntegrity(s)).toEqual([]);
    void weeklyGovernance;
  }, 120000);
});
