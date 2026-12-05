// Phase 15 — des marchands qui tiennent : plan honnête, marchandise propre, saisie mesurée, repreneur marchand.
import { describe, expect, it } from 'vitest';
import { CARAVAN_CAPACITY, weightOf, depart, marketOf, roadPath, businessesIn, settlementIdOf, advanceTime, allBusinesses, createWorld, MIN_PER_DAY, npcs, planCargo, transferBusiness, checkIntegrity, moneyBalance, totalMoney, type ItemId } from '../src/engine';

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

  it('le retour se charge comme l’aller : jamais au-delà de la charrette, et des achats qui se revendent au pays', () => {
    const s = createWorld(7);
    s.observer = true;
    const m0 = totalMoney(s);
    let backs = 0, loaded = 0;
    const seen = new Set<string>();
    for (let h = 0; h < 24 * 90; h++) {
      advanceTime(s, 60);
      for (const cv of s.caravans) {
        if (!cv.returning || cv.ownerId || seen.has(cv.id)) continue;
        seen.add(cv.id);
        backs++;
        expect(weightOf(cv.cargo)).toBeLessThanOrEqual(CARAVAN_CAPACITY);
        if (cv.cost > 0) loaded++;
      }
    }
    expect(backs).toBeGreaterThan(5);
    expect(loaded).toBeGreaterThan(0); // des retours achètent bel et bien quelque chose
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
  });

  it('une charrette pleine d’invendus ne se surcharge pas au retour', () => {
    const s = createWorld(1234);
    s.observer = true;
    for (let d = 0; d < 10; d++) advanceTime(s, MIN_PER_DAY);
    const m = npcs(s).find(c => c.profession === 'marchand' && marketOf(s, c) && !s.caravans.some(v => v.status === 'en_route' && v.merchantId === c.id))!;
    const home = settlementIdOf(s, marketOf(s, m)!.locationId);
    const to = s.settlementOrder.find(x => x !== home && roadPath(s, home, x))!;
    // personne là-bas n'a de quoi acheter : tout revient ; et les échoppes y regorgent de marchandise
    for (const b of businessesIn(s, to)) { b.treasury = 0; for (const it of Object.keys(b.targets) as ItemId[]) b.stock[it] = (b.stock[it] ?? 0) + 60; }
    const cv = depart(s, m, home, to, roadPath(s, home, to)!.hours, { iron: 28 }, 0, false);
    for (let h = 0; h < 200 && cv.status === 'en_route'; h++) advanceTime(s, 60);
    const back = s.caravans.find(v => v.returning && v.merchantId === m.id && v.status === 'en_route')!;
    expect(back.cargo.iron ?? 0).toBeGreaterThan(0); // des invendus reviennent (l'ancien chargement montait à 136 livres)
    expect(weightOf(back.cargo)).toBeLessThanOrEqual(CARAVAN_CAPACITY);
  });
});
