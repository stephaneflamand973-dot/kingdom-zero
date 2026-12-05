// Phase 15 — des marchands qui tiennent : plan honnête, marchandise propre, saisie mesurée, repreneur marchand.
import { describe, expect, it } from 'vitest';
import { advanceTime, allBusinesses, createWorld, MIN_PER_DAY, npcs, planCargo, transferBusiness, checkIntegrity, moneyBalance, totalMoney, type ItemId } from '../src/engine';

describe('Marchands', () => {
  it('le repreneur sans emploi d’une halle devient marchand et repart sur les routes', () => {
    const s = createWorld(1580);
    s.observer = true;
    const m0 = totalMoney(s);
    const hall = allBusinesses(s).find(b => b.kind === 'market')!;
    const old = s.characters[hall.ownerId!];
    const heir = npcs(s).find(c => !c.employerId && c.age >= 20 && c.profession === 'sans_emploi' && c.homeId && s.locations[c.homeId].settlementId === s.locations[hall.locationId].settlementId)!;
    expect(heir).toBeTruthy();
    transferBusiness(s, hall, heir, old);
    expect(heir.profession).toBe('marchand');
    for (let d = 0; d < 30; d++) advanceTime(s, MIN_PER_DAY);
    const trips = s.events.filter(e => e.type === 'caravan' && e.actorId === heir.id && e.data?.revenue !== undefined);
    expect(trips.length).toBeGreaterThan(0);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
  }, 60000);

  it('caisse vide : le plan charge ce qui ne coûte rien à débourser (sa propre marchandise), et rien d’autre', () => {
    // deux biens rentables : le grain est à acheter ailleurs, le pain est déjà en rayon
    const base = {
      cap: (it: ItemId) => (it === 'grain' || it === 'bread' ? 20 : 0),
      cost: (_: ItemId, n: number) => 5 * n,
      revenue: (_: ItemId, n: number) => 9 * n,
      perUnit: () => 0, room: 90,
    };
    const broke = planCargo({ ...base, budget: 0, spend: (it, n) => (it === 'bread' ? 0 : 5 * n) });
    expect(broke.order).toEqual({ bread: 20 });
    expect(planCargo({ ...base, budget: 0 }).order).toEqual({}); // sans distinction, rien ne part
    const rich = planCargo({ ...base, budget: 1000, spend: (it, n) => (it === 'bread' ? 0 : 5 * n) });
    expect(rich.order).toEqual({ bread: 20, grain: 20 });
    // marge exigée : 10 % de ce que coûte chaque palier
    expect(planCargo({ ...base, budget: 1000, revenue: (_: ItemId, n: number) => 5.4 * n }).order).toEqual({});
  });
});
