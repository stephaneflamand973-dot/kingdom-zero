import { describe, expect, it } from 'vitest';
import { advanceTime, announcedDepartures, localMerchantsNews, marketOf, businessesIn, createWorld, GRAIN_CONVOY_DEPART_HOUR, GRAIN_ORDER_WEEKDAY, itemBalance, residents, settlementIdOf, toDate, totalItems, TRIP_DEPART_HOUR } from '../src/engine';

// Story 012 : l'auberge n'annonce que des départs que le moteur tiendra.
describe('Départs annoncés à l’auberge (story 012)', () => {
  it('chaque charrette annoncée le matin part à midi, avec la destination et la cargaison annoncées', () => {
    let announced = 0, kept = 0, unloaded = 0;
    for (const seed of [42, 7]) {
      const s = createWorld(seed); s.observer = true;
      for (let h = 0; h < 30 * 24; h++) {
        advanceTime(s, 60);
        if (toDate(s.time).hour !== TRIP_DEPART_HOUR - 1) continue;
        const due = s.settlementOrder.flatMap(sid => announcedDepartures(s, sid).filter(a => a.kind === 'caravan').map(a => { const c = s.caravans.find(x => x.id === a.id)!; return { ...a, from: sid, merchantId: c.merchantId, cargo: { ...c.cargo } }; }));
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
      for (const id of s.settlementOrder) { const a = announcedDepartures(s, id).find(x => x.kind === 'caravan'); if (a) { found = a; sid = id; break; } }
    }
    expect(found).toBeDefined();
    expect(toDate(found!.departTime).hour).toBe(TRIP_DEPART_HOUR);
    expect(found!.toName).toBe(s.settlements[found!.to].name);
    expect(found!.cargo.length).toBeGreaterThan(3);
    while (s.time < found!.departTime) advanceTime(s, 60);
    expect(announcedDepartures(s, sid).some(a => a.id === found!.id)).toBe(false);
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
  it('un convoi de grain commandé le samedi est annoncé, ni pillé ni sur la route, et part lundi à 7 h tel qu’annoncé', () => {
    const s = createWorld(643); s.observer = true;
    // vendredi, 23 h : Hautepierre est juste (ni disette ni faim), Saint-Aubin regorge de grain
    while (!(toDate(s.time).weekday === GRAIN_ORDER_WEEKDAY - 1 && toDate(s.time).hour === 23)) advanceTime(s, 60);
    const pop = residents(s, 'hautepierre').length;
    for (const b of businessesIn(s, 'hautepierre')) { delete b.stock.bread; delete b.stock.grain; }
    const market = businessesIn(s, 'hautepierre').find(b => b.kind === 'market')!;
    const farm = businessesIn(s, 'staubin').find(b => b.kind === 'farm')!;
    market.stock.grain = pop * 4; farm.stock.grain = 400;
    market.treasury += 2000; s.ledger.externalMoneyIn += 2000;
    for (const c of residents(s, 'hautepierre')) c.needs.hunger = Math.min(c.needs.hunger, 30);
    advanceTime(s, 60); // samedi, minuit : la commande
    const board = announcedDepartures(s, 'staubin').filter(a => a.kind === 'grain' && a.to === 'hautepierre');
    expect(board.length).toBeGreaterThan(0);
    const a = board[0];
    const cv = s.convoys!.find(c => c.id === a.id)!;
    const cargo = JSON.stringify(cv.cargo);
    expect(toDate(a.departTime).weekday).toBe(0); // lundi
    expect(toDate(a.departTime).hour).toBe(GRAIN_CONVOY_DEPART_HOUR);
    expect(a.departTime - s.time).toBeGreaterThanOrEqual(24 * 60); // annoncé plus d'un jour avant
    expect(a.departTime - s.time).toBeLessThanOrEqual(3 * 24 * 60); // dans les trois jours
    expect(a.cargo).toMatch(/grain/);
    s.orgs.b_loups.heat = 0; // une bande qui attaque : un convoi commandé n'est pourtant pas sur la route
    while (s.time < a.departTime - 60) {
      advanceTime(s, 60);
      expect(cv.ambushed).toBeFalsy();
      expect(announcedDepartures(s, 'staubin').some(x => x.id === a.id)).toBe(true);
    }
    advanceTime(s, 60); // lundi, 7 h : départ
    expect(cv.pending).toBeFalsy();
    expect(cv.departTime).toBe(s.time);
    expect(JSON.stringify(cv.cargo)).toBe(cargo);
    expect(announcedDepartures(s, 'staubin').some(x => x.id === a.id)).toBe(false);
  });
  it('quand rien n’est annoncé, le comptoir dit où en est le marchand du lieu, sans rien promettre (playtest C1)', () => {
    const s = createWorld(42); s.observer = true;
    const seen = { away: 0, back: 0, idle: 0 };
    for (let h = 0; h < 30 * 24; h++) {
      advanceTime(s, 60);
      if (toDate(s.time).hour !== 9 && toDate(s.time).hour !== 15) continue; // le matin, et l'après-midi quand on rentre
      for (const sid of s.settlementOrder) {
        const news = localMerchantsNews(s, sid).join(' ');
        for (const m of Object.values(s.characters).filter(c => c.alive && c.profession === 'marchand' && marketOf(s, c) && settlementIdOf(s, marketOf(s, c)!.locationId) === sid)) {
          const cv = s.caravans.find(c => c.merchantId === m.id && c.status !== 'arrived' && !c.ownerId);
          const name = `${m.firstName} ${m.lastName}`;
          if (cv?.status === 'loading') { expect(news).not.toContain(name); continue; } // déjà au tableau
          expect(news).toContain(name);
          if (cv && !cv.returning) { seen.away++; expect(news).toContain(`pour ${s.settlements[cv.to].name}`); }
          else if (cv) { seen.back++; expect(news).toContain(`revient de ${s.settlements[cv.from].name}`); }
          else if (m.sick === 0 && settlementIdOf(s, m.locationId) === sid) { seen.idle++; expect(news).toMatch(/est en ville et ne part pas aujourd’hui/); }
        }
      }
    }
    expect(seen.away).toBeGreaterThan(0);
    expect(seen.back).toBeGreaterThan(0);
    expect(seen.idle).toBeGreaterThan(0);
  });
});
