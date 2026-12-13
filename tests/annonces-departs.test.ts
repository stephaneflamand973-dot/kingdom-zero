import { describe, expect, it } from 'vitest';
import { advanceTime, announcedDepartures, createWorld, itemBalance, settlementIdOf, toDate, totalItems, TRIP_DEPART_HOUR } from '../src/engine';

// Story 012 : l'auberge n'annonce que des départs que le moteur tiendra.
describe('Départs annoncés à l’auberge (story 012)', () => {
  it('chaque charrette annoncée le matin part à midi, avec la destination et la cargaison annoncées', () => {
    let announced = 0, kept = 0, unloaded = 0;
    for (const seed of [42, 7]) {
      const s = createWorld(seed); s.observer = true;
      for (let h = 0; h < 30 * 24; h++) {
        advanceTime(s, 60);
        if (toDate(s.time).hour !== TRIP_DEPART_HOUR - 1) continue;
        const due = s.settlementOrder.flatMap(sid => announcedDepartures(s, sid).map(a => ({ ...a, from: sid, cargo: { ...s.caravans.find(c => c.id === a.caravanId)!.cargo } })));
        advanceTime(s, 60); h++;
        for (const a of due) {
          announced++;
          const cv = s.caravans.find(c => c.merchantId === a.merchantId && c.status === 'en_route' && c.departTime === s.time);
          const m = s.characters[a.merchantId];
          if (cv && cv.from === a.from && cv.to === a.to && JSON.stringify(cv.cargo) === JSON.stringify(a.cargo)) kept++;
          else if (!m.alive || (m.jailedUntil ?? 0) > s.time) unloaded++; // seule excuse : mort ou en geôle
        }
        expect(s.caravans.some(c => c.status === 'loading')).toBe(false);
      }
    }
    expect(announced).toBeGreaterThan(20);
    expect(kept + unloaded).toBe(announced);
    expect(kept).toBeGreaterThan(announced * 0.9);
  });

  it('une annonce donne le marchand, la destination et l’heure, puis disparaît au départ', () => {
    const s = createWorld(42); s.observer = true;
    let found: ReturnType<typeof announcedDepartures>[number] | undefined, sid = '';
    for (let h = 0; h < 7 * 24 && !found; h++) {
      advanceTime(s, 60);
      for (const id of s.settlementOrder) { const a = announcedDepartures(s, id)[0]; if (a) { found = a; sid = id; break; } }
    }
    expect(found).toBeDefined();
    expect(toDate(found!.departTime).hour).toBe(TRIP_DEPART_HOUR);
    expect(found!.toName).toBe(s.settlements[found!.to].name);
    expect(found!.cargo.length).toBeGreaterThan(3);
    while (s.time < found!.departTime) advanceTime(s, 60);
    expect(announcedDepartures(s, sid).some(a => a.caravanId === found!.caravanId)).toBe(false);
  });

  it('la cargaison d’une charrette dont le marchand meurt avant midi retourne à la halle, sans rien perdre', () => {
    const s = createWorld(42); s.observer = true;
    const i0 = totalItems(s); // le bilan matière se compte depuis la création du monde
    while (!s.caravans.some(c => c.status === 'loading')) advanceTime(s, 60);
    const cv = s.caravans.find(c => c.status === 'loading')!;
    const market = s.businesses[Object.keys(s.businesses).find(id => s.businesses[id].kind === 'market' && settlementIdOf(s, s.businesses[id].locationId) === cv.from)!];
    s.characters[cv.merchantId].alive = false;
    advanceTime(s, Math.max(0, cv.departTime - s.time) - 1); // juste avant midi
    const stock = { ...market.stock };
    advanceTime(s, 1);
    expect(s.caravans.includes(cv)).toBe(false);
    expect(s.caravans.some(c => c.merchantId === cv.merchantId && c.status === 'en_route')).toBe(false);
    for (const [k, v] of Object.entries(cv.cargo)) expect(market.stock[k as keyof typeof stock] ?? 0).toBe((stock[k as keyof typeof stock] ?? 0) + (v ?? 0));
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  });
});
