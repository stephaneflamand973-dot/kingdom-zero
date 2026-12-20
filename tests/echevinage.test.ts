// Story 032 (production/epics/kingdom-zero/story-032-echevinage.md) : l'échevinage.
// Les notables élisent trois échevins, dont le maire ; campagne, gages, pain, corvée, supplique. Fiche : design/gdd/echevinage.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, settlementIdOf, getRelation, ensureRelation, totalMoney, checkIntegrity, toDate, START_OFFSET_MIN, hourTick,
  ECHEVINAGE, isNotable, notablesOf, standRefusal, standForCouncil, withdrawCandidacy, councilVotes, councilRanking, councilElection, councilWeek,
  councilTitle, breadAbundance, banquetRefusal, banquetCost, holdBanquet, breadRecipients, breadRefusal, distributeBread, corveeCrew, corveeRefusal, payCorvee,
  manorOf, residents, businessesIn, P, transferMoney,
} from '../src/engine';
import type { Character, GameState, Settlement } from '../src/engine';

/** Saute dans le temps sans simuler les heures sautées. */
function jump(s: GameState, minutes: number): void {
  s.time += minutes;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
}
/** Saute à une heure donnée (le jour même ou le lendemain). */
function at(s: GameState, hour: number): void { jump(s, ((hour - toDate(s.time).hour + 24) % 24) * 60 - toDate(s.time).minute); }

interface Scene { s: GameState; p: Character; st: Settlement }

/** Graine 42 : le joueur tient un atelier de sa localité (notable), sur la place, 9 h. */
function scene(notable = true): Scene {
  const s = createWorld(42);
  const p = player(s);
  const st = s.settlements[settlementIdOf(s, p.homeId)];
  if (notable) {
    const b = businessesIn(s, st.id).find(x => x.kind !== 'manor' && x.ownerId && x.ownerId !== p.id)!;
    const old = s.characters[b.ownerId!];
    b.ownerId = p.id;
    if (old.employerId === b.id && !b.employees.includes(old.id)) b.employees.push(old.id); // l'ancien patron y reste ouvrier
  }
  p.age = Math.max(p.age, 20);
  p.locationId = st.squareId;
  p.money = 300;
  at(s, 9);
  return { s, p, st };
}
/** Le joueur candidat, aimé de tous les notables : il sera élu maire. */
function mayor(): Scene {
  const sc = scene();
  standForCouncil(sc.s);
  for (const c of notablesOf(sc.s, sc.st.id)) if (!c.isPlayer) { ensureRelation(sc.s, c.id, sc.p.id); sc.s.characters[c.id].relations[sc.p.id].affinity = 90; }
  councilElection(sc.s, sc.st.id);
  sc.p.locationId = sc.st.squareId;
  at(sc.s, 9);
  return sc;
}
/** Un fournil de la localité regorge de pain (au-delà de deux fois son stock voulu). */
function plenty(s: GameState, st: Settlement): void {
  const b = businessesIn(s, st.id).find(x => x.kind === 'bakery')!;
  b.stock.bread = Math.ceil((b.targets.bread ?? 0) * ECHEVINAGE.breadAbundance) + 40;
}

describe('briguer l’échevinage', () => {
  it('le notable brigue sur sa place : l’échevinage naît, l’élection est un lundi, au moins 7 jours plus tard', () => {
    const { s, p, st } = scene();
    expect(st.council).toBeUndefined();
    expect(isNotable(s, p, st.id)).toBe(true);
    const day = toDate(s.time).day;
    const r = standForCouncil(s);
    expect(r.ok, r.message).toBe(true);
    const k = st.council!;
    expect(k.candidates).toEqual([p.id]);
    expect(k.nextElection - day).toBeGreaterThanOrEqual(ECHEVINAGE.firstDelayDays);
    expect(k.nextElection - day).toBeLessThan(ECHEVINAGE.firstDelayDays + 7);
    expect((toDate(s.time).weekday + (k.nextElection - toDate(s.time).day)) % 7).toBe(0);
    expect(standRefusal(s)).toMatch(/déjà candidat/);
    expect(s.events.some(e => e.type === 'election' && /brigue/.test(e.text))).toBe(true);
  });

  it('brigué un mercredi, l’élection tombe encore un lundi', () => {
    const { s, p, st } = scene();
    jump(s, ((2 - toDate(s.time).weekday + 7) % 7) * 24 * 60);
    p.locationId = st.squareId;
    expect(toDate(s.time).weekday).toBe(2);
    standForCouncil(s);
    const diff = st.council!.nextElection - toDate(s.time).day;
    expect((2 + diff) % 7).toBe(0);
    expect(diff).toBeGreaterThanOrEqual(ECHEVINAGE.firstDelayDays);
  });

  it('il faut être notable et sur la place de sa localité', () => {
    const a = scene(false);
    expect(standRefusal(a.s)).toMatch(/notables/);
    expect(standForCouncil(a.s).ok).toBe(false);
    expect(a.st.council).toBeUndefined();
    const b = scene();
    b.p.locationId = businessesIn(b.s, b.st.id).find(x => x.kind === 'tavern')!.locationId;
    expect(standRefusal(b.s)).toMatch(/place/);
  });

  it('un notable est un adulte de la localité qui y tient un atelier ou qui est maître d’une guilde', () => {
    const { s, st } = scene();
    const owners = residents(s, st.id).filter(c => c.age >= ECHEVINAGE.minAge && businessesIn(s, st.id).some(b => b.ownerId === c.id && b.kind !== 'manor'));
    const npcNotables = notablesOf(s, st.id).filter(c => !c.isPlayer);
    expect(npcNotables.map(c => c.id).sort()).toEqual(owners.map(c => c.id).sort());
    const other = residents(s, st.id).find(c => !owners.includes(c) && c.age >= 18)!;
    expect(isNotable(s, other, st.id)).toBe(false);
    s.orgs.g_test = { id: 'g_test', name: 'Guilde test', kind: 'guild', leaderId: other.id, members: [other.id], roles: { [other.id]: 'chef' },
      treasury: 0, stash: {}, seatId: st.id, founded: 0, relations: {}, heat: 0, dues: 1, patrolRoads: [], service: {} };
    s.orgOrder.push('g_test');
    expect(isNotable(s, other, st.id)).toBe(true);
    other.age = 15;
    expect(isNotable(s, other, st.id)).toBe(false);
    // tenir l'intendance ne fait pas un notable
    const clerk = residents(s, st.id).find(c => c.age >= 18 && !isNotable(s, c, st.id))!;
    manorOf(s, st.id).ownerId = clerk.id;
    expect(isNotable(s, clerk, st.id)).toBe(false);
  });
});

describe('l’élection', () => {
  it('chaque notable vote pour le candidat qu’il estime le plus ; le joueur ne vote pas, et n’est candidat que s’il brigue', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    withdrawCandidacy(s);
    expect(councilVotes(s, st.id)[p.id]).toBeUndefined();
    standForCouncil(s);
    const n = notablesOf(s, st.id).filter(c => !c.isPlayer);
    for (const c of n) { ensureRelation(s, c.id, p.id); s.characters[c.id].relations[p.id].affinity = 95; }
    const v = councilVotes(s, st.id);
    expect(v[p.id]).toBe(n.length);
    expect(Object.values(v).reduce((a, b) => a + b, 0)).toBe(n.length);
  });

  it('les trois premiers sont échevins, le premier maire ; titre et chronique', () => {
    const { s, p, st } = mayor();
    const k = st.council!;
    expect(k.members.length).toBe(ECHEVINAGE.seats);
    expect(k.mayorId).toBe(p.id);
    expect(k.members[0]).toBe(p.id);
    expect(councilTitle(s, p)).toBe(`maire de ${st.name}`);
    expect(councilTitle(s, s.characters[k.members[1]])).toMatch(/^échevin/);
    expect(s.events.some(e => e.type === 'election' && /est maire/.test(e.text))).toBe(true);
  });

  it('nul ne vote pour soi : chacun choisit le moins détesté des autres', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    const n = notablesOf(s, st.id).filter(c => !c.isPlayer);
    for (const v of n) for (const c of [...n, p]) if (c !== v) { ensureRelation(s, v.id, c.id); s.characters[v.id].relations[c.id].affinity = c === p ? -40 : -50; }
    expect(councilVotes(s, st.id)[p.id]).toBe(n.length);
  });

  it('à égalité de voix, le sortant passe devant ; sans sortant, l’identifiant départage', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    const n = notablesOf(s, st.id).filter(c => !c.isPlayer).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const v of n) for (const c of [...n, p]) if (c !== v) { ensureRelation(s, v.id, c.id); s.characters[v.id].relations[c.id].affinity = 0; }
    const A = n[0];
    const like = (v: Character, c: Character) => { s.characters[v.id].relations[c.id].affinity = 90; };
    like(A, p);
    const others = n.slice(1);
    let list = others;
    if (others.length % 2 === 0) { like(others[1], others[0]); list = others.filter((_, i) => i !== 1); }
    list.forEach((v, i) => like(v, i % 2 === 0 ? A : p));
    const v = councilVotes(s, st.id);
    expect(v[A.id]).toBe(v[p.id]);
    expect(v[A.id]).toBeGreaterThanOrEqual(2);
    const k = st.council!;
    k.members = [p.id, A.id]; k.mayorId = p.id;
    expect(councilRanking(s, st.id)[0]).toBe(p.id);
    k.members = [A.id, p.id]; k.mayorId = A.id;
    expect(councilRanking(s, st.id)[0]).toBe(A.id);
    k.members = []; k.mayorId = null;
    expect(councilRanking(s, st.id)[0]).toBe([A.id, p.id].sort()[0]);
  });

  it('l’élection revient chaque année ; le maire touche 5 d si l’intendance garde de quoi', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    for (const c of notablesOf(s, st.id)) if (!c.isPlayer) { ensureRelation(s, c.id, p.id); s.characters[c.id].relations[p.id].affinity = 90; }
    const k = st.council!;
    jump(s, (k.nextElection - toDate(s.time).day) * 24 * 60);
    const first = k.nextElection;
    const total0 = totalMoney(s);
    const m0 = p.money;
    councilWeek(s);
    expect(k.mayorId).toBe(p.id);
    expect(k.nextElection).toBe(first + ECHEVINAGE.termDays);
    expect(p.money - m0).toBe(ECHEVINAGE.mayorPay);
    expect(totalMoney(s)).toBe(total0);
    const manor = manorOf(s, st.id);
    transferMoney(s, P.b(manor.id), P.c(p.id), manor.treasury - (ECHEVINAGE.payReserve + ECHEVINAGE.mayorPay - 1));
    const m1 = p.money;
    jump(s, 7 * 24 * 60);
    councilWeek(s);
    expect(p.money).toBe(m1);
    expect(k.nextElection).toBe(first + ECHEVINAGE.termDays);
    expect(checkIntegrity(s), JSON.stringify(checkIntegrity(s))).toEqual([]);
  });

  it('le lundi à 7 h, la journée du monde tient l’élection', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    for (const c of notablesOf(s, st.id)) if (!c.isPlayer) { ensureRelation(s, c.id, p.id); s.characters[c.id].relations[p.id].affinity = 90; }
    jump(s, (st.council!.nextElection - 1 - toDate(s.time).day) * 24 * 60);
    at(s, 7);
    expect([toDate(s.time).weekday, toDate(s.time).hour]).toEqual([0, 7]);
    hourTick(s);
    expect(st.council!.mayorId).toBe(p.id);
  });

  it('un maire qui n’est plus notable cède la place au premier échevin', () => {
    const { s, p, st } = mayor();
    const second = st.council!.members[1];
    for (const id of s.businessOrder) if (s.businesses[id].ownerId === p.id) s.businesses[id].ownerId = second;
    councilWeek(s);
    expect(st.council!.mayorId).toBe(second);
    expect(st.council!.members).not.toContain(p.id);
  });
});

describe('la campagne', () => {
  it('le banquet des notables, le soir à l’auberge : 3 d par convive à l’aubergiste, l’estime de chacun', () => {
    const { s, p, st } = scene();
    standForCouncil(s);
    const tavern = businessesIn(s, st.id).find(b => b.kind === 'tavern')!;
    p.locationId = tavern.locationId;
    expect(banquetRefusal(s)).toMatch(/soir/);
    at(s, 18);
    p.locationId = tavern.locationId;
    const guests = notablesOf(s, st.id).filter(c => !c.isPlayer);
    guests.forEach(c => ensureRelation(s, c.id, p.id));
    const a0 = guests.map(c => getRelation(s, c.id, p.id).affinity);
    const cost = banquetCost(s);
    expect(cost).toBe(guests.length * ECHEVINAGE.banquetPerGuest);
    const m0 = p.money, t0 = tavern.treasury, total0 = totalMoney(s);
    const r = holdBanquet(s);
    expect(r.ok, r.message).toBe(true);
    expect(m0 - p.money).toBe(cost);
    expect(tavern.treasury - t0).toBeGreaterThanOrEqual(cost - 0);
    expect(totalMoney(s)).toBe(total0);
    guests.forEach((c, i) => expect(getRelation(s, c.id, p.id).affinity).toBeGreaterThanOrEqual(a0[i] + ECHEVINAGE.banquetAffinity - 1));
    at(s, 18);
    p.locationId = tavern.locationId;
    expect(banquetRefusal(s)).toMatch(/cette semaine/);
  });

  it('pas de banquet sans briguer, hors d’une auberge, ou sans l’argent', () => {
    const { s, p, st } = scene();
    const tavern = businessesIn(s, st.id).find(b => b.kind === 'tavern')!;
    at(s, 18);
    p.locationId = tavern.locationId;
    expect(banquetRefusal(s)).toMatch(/briguer/);
    p.locationId = st.squareId;
    standForCouncil(s);
    at(s, 18);
    p.locationId = st.squareId;
    expect(banquetRefusal(s)).toMatch(/auberge/);
    p.locationId = tavern.locationId;
    p.money = banquetCost(s) - 1;
    expect(banquetRefusal(s)).toMatch(/coûte/);
    p.money = 300;
    withdrawCandidacy(s);
    expect(banquetRefusal(s)).toMatch(/briguer/);
  });
});

describe('le maire', () => {
  it('n’achète que le pain en abondance : ni celui des clients, ni les invendus donnés aux affamés', () => {
    const { s, st } = mayor();
    for (const c of residents(s, st.id).filter(c => c.age >= 16).slice(0, 3)) c.needs.hunger = 70;
    const b = businessesIn(s, st.id).find(x => x.kind === 'bakery')!;
    for (const x of businessesIn(s, st.id)) if (x.sells.includes('bread')) x.stock.bread = Math.ceil((x.targets.bread ?? 0) * ECHEVINAGE.breadAbundance) + 1;
    expect(breadAbundance(b)).toBe(1);
    const before = b.stock.bread;
    expect(distributeBread(s).ok).toBe(false);
    expect(b.stock.bread).toBe(before);
  });

  it('distribue le pain aux pauvres qui ont faim, sur la caisse de l’intendance, une fois par semaine', () => {
    const { s, p, st } = mayor();
    plenty(s, st);
    const poor = residents(s, st.id).filter(c => c.age >= 16).slice(0, 3);
    for (const c of poor) { transferMoney(s, P.c(c.id), P.c(p.id), Math.max(0, c.money - 2)); c.needs.hunger = 70; }
    const rec = breadRecipients(s, st.id);
    expect(rec.length).toBeGreaterThan(0);
    expect(rec.every(c => c.money < ECHEVINAGE.breadPoor && c.needs.hunger >= ECHEVINAGE.breadHunger)).toBe(true);
    const bread0 = rec.map(c => c.inventory.bread ?? 0);
    const manor = manorOf(s, st.id), m0 = manor.treasury, total0 = totalMoney(s);
    const r = distributeBread(s);
    expect(r.ok, r.message).toBe(true);
    // chacun reçoit deux miches ; l'heure de la distribution passée, il a pu en manger une
    expect(r.message).toMatch(new RegExp(`à ${rec.length} habitant`));
    rec.forEach((c, i) => expect((c.inventory.bread ?? 0) - bread0[i]).toBeGreaterThanOrEqual(ECHEVINAGE.breadLoaves - 1));
    expect(manor.treasury).toBeLessThan(m0);
    expect(manor.treasury).toBeGreaterThanOrEqual(ECHEVINAGE.townReserve);
    expect(totalMoney(s)).toBe(total0);
    at(s, 9);
    p.locationId = st.squareId;
    expect(breadRefusal(s)).toMatch(/cette semaine/);
    expect(checkIntegrity(s), JSON.stringify(checkIntegrity(s))).toEqual([]);
  });

  it('l’intendance garde sa réserve (la soupe, les gardes) : au-delà, le maire paie de sa poche, ou rien', () => {
    const { s, p, st } = mayor();
    plenty(s, st);
    for (const c of residents(s, st.id).filter(c => c.age >= 16).slice(0, 5)) { transferMoney(s, P.c(c.id), P.c(p.id), Math.max(0, c.money - 2)); c.needs.hunger = 70; }
    const manor = manorOf(s, st.id);
    transferMoney(s, P.b(manor.id), P.c(p.id), manor.treasury - ECHEVINAGE.townReserve);
    const m0 = p.money;
    const r = distributeBread(s);
    expect(r.ok, r.message).toBe(true);
    expect(manor.treasury).toBe(ECHEVINAGE.townReserve);
    expect(p.money).toBeLessThan(m0);
    expect(r.message).toContain(`dont ${m0 - p.money} de ta poche`);
    // sans le sou, et l'intendance à sa réserve : rien
    st.council!.breadDay = undefined;
    at(s, 9); p.locationId = st.squareId;
    for (const c of residents(s, st.id).filter(c => c.age >= 16).slice(0, 5)) c.needs.hunger = 70;
    transferMoney(s, P.c(p.id), P.b(manor.id), p.money);
    transferMoney(s, P.b(manor.id), P.c(st.council!.members[1]), manor.treasury - ECHEVINAGE.townReserve);
    expect(distributeBread(s).ok).toBe(false);
    expect(manor.treasury).toBe(ECHEVINAGE.townReserve);
    st.infrastructure = 40;
    expect(corveeRefusal(s)).toMatch(/Ni l’intendance/);
  });

  it('paie la corvée des chemins aux sans-emploi : 2 d chacun, les chemins remontent', () => {
    const { s, p, st } = mayor();
    st.infrastructure = 40;
    const crew = corveeCrew(s, st.id);
    expect(crew.length).toBeGreaterThan(0);
    const money0 = crew.map(c => c.money), total0 = totalMoney(s);
    const r = payCorvee(s);
    expect(r.ok, r.message).toBe(true);
    crew.forEach((c, i) => expect(c.money - money0[i]).toBe(ECHEVINAGE.corveePay));
    expect(st.infrastructure).toBe(40 + crew.length * ECHEVINAGE.corveeInfra);
    expect(totalMoney(s)).toBe(total0);
    at(s, 9);
    p.locationId = st.squareId;
    expect(corveeRefusal(s)).toMatch(/cette semaine/);
  });

  it('seul le maire, sur la place et de jour, agit', () => {
    const { s, p, st } = mayor();
    at(s, 21);
    p.locationId = st.squareId;
    expect(corveeRefusal(s)).toMatch(/de jour/);
    at(s, 9);
    p.locationId = businessesIn(s, st.id).find(b => b.kind === 'tavern')!.locationId;
    expect(breadRefusal(s)).toMatch(/place/);
    p.locationId = st.squareId;
    st.council!.mayorId = st.council!.members[1];
    expect(breadRefusal(s)).toMatch(/Seul le maire/);
  });
});
