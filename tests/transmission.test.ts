// Story 028 (production/epics/kingdom-zero/story-028-transmission.md) : la transmission des ateliers.
// Un vieux maître cède son atelier à un ouvrier qui sait le métier ; sa famille le reçoit, un autre le rachète.
// Fiche : design/gdd/transmission.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, npcs, businessesIn, settlementIdOf, ownedBusinesses, ensureRelation, businessValue, checkIntegrity,
  totalMoney, weeklyTransmissions, successorFor, takeoverOffer, takeOver, TRANSMISSION, signContract,
} from '../src/engine';
import type { Business, Character, GameState } from '../src/engine';

interface Scene { s: GameState; b: Business; owner: Character; worker: Character }

/** Le fournil de Valcendre (graine 42) : sa patronne a 58 ans ; un ouvrier de 30 ans, habile, l'a servie, et a de l'argent. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.homeId);
  const b = businessesIn(s, sid).find(x => x.kind === 'bakery')!;
  const owner = s.characters[b.ownerId!];
  owner.age = TRANSMISSION.age;
  for (const id of b.employees) { const c = s.characters[id]; c.employerId = undefined; }
  b.employees = [];
  const worker = npcs(s).find(c => c.id !== owner.id && c.age >= 20 && c.age <= 50 && !ownedBusinesses(s, c).length && !owner.parentIds.includes(c.id) && !c.parentIds.includes(owner.id) && !c.parentIds.some(x => owner.parentIds.includes(x)))!;
  if (worker.employerId) { const prev = s.businesses[worker.employerId]; if (prev) prev.employees = prev.employees.filter(id => id !== worker.id); }
  worker.employerId = b.id; worker.profession = 'boulanger'; b.employees.push(worker.id);
  worker.age = 30; worker.skills.artisanat = 45;
  moveMoney(s, worker, 2000);
  const r = ensureRelation(s, owner.id, worker.id); r.affinity = 20;
  return { s, b, owner, worker };
}

/** Donne de l'argent en le prenant aux autres habitants, les plus riches d'abord (l'argent ne se crée pas). */
function moveMoney(s: GameState, c: Character, amount: number): void {
  const others = Object.values(s.characters).filter(x => x.id !== c.id && x.alive).sort((a, b) => b.money - a.money);
  for (const o of others) {
    if (amount <= 0) break;
    const take = Math.min(amount, Math.max(0, o.money - 50));
    o.money -= take; c.money += take; amount -= take;
  }
}

describe('le vieux maître cède son atelier', () => {
  it('à son ouvrier, qui le rachète à sa valeur ; le cédant reste à l’atelier', () => {
    const { s, b, owner, worker } = scene();
    const value = businessValue(s, b);
    const m0 = totalMoney(s), wm = worker.money, om = owner.money, till = b.treasury;
    const other = npcs(s).find(c => c.profession === 'sans_emploi' && c.age >= 18 && c.age <= 50 && !ownedBusinesses(s, c).length)!;
    other.employerId = b.id; other.profession = 'boulanger'; b.employees.push(other.id);
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(worker.id);
    expect(b.treasury).toBe(till);
    expect(b.employees).toContain(other.id);
    expect(b.employees).not.toContain(worker.id);
    expect(worker.money).toBe(wm - value);
    expect(owner.money).toBe(om + value);
    expect(b.employees).toContain(owner.id);
    expect(owner.employerId).toBe(b.id);
    expect(totalMoney(s)).toBe(m0);
    expect(checkIntegrity(s)).toEqual([]);
    expect(s.events.some(e => e.type === 'sale' && e.actorId === owner.id && e.targetId === worker.id && e.text.includes('cède'))).toBe(true);
  });

  it('pour ce que l’ouvrier peut payer, s’il en paie au moins la moitié', () => {
    const { s, b, owner, worker } = scene();
    const value = businessValue(s, b);
    worker.money = Math.ceil(value * TRANSMISSION.minShare) + TRANSMISSION.keep;
    const om = owner.money;
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(worker.id);
    expect(worker.money).toBe(TRANSMISSION.keep);
    expect(owner.money).toBe(om + Math.ceil(value * TRANSMISSION.minShare));
  });

  it('ne cède pas à qui ne peut pas en payer la moitié', () => {
    const { s, b, owner, worker } = scene();
    worker.money = Math.ceil(businessValue(s, b) * TRANSMISSION.minShare) + TRANSMISSION.keep - 1;
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(owner.id);
  });

  it('transmet gratuitement à son enfant, préféré à un ouvrier plus habile', () => {
    const { s, b, owner, worker } = scene();
    worker.skills.artisanat = 90;
    const child = npcs(s).find(c => c.id !== worker.id && c.id !== owner.id && c.age >= 20 && c.age <= 50 && !ownedBusinesses(s, c).length)!;
    if (child.employerId) { const prev = s.businesses[child.employerId]; if (prev) prev.employees = prev.employees.filter(id => id !== child.id); }
    child.parentIds = [owner.id]; owner.childIds.push(child.id);
    child.employerId = b.id; child.profession = 'boulanger'; b.employees.push(child.id);
    child.age = 25; child.skills.artisanat = TRANSMISSION.minSkill; child.money = 0;
    const om = owner.money;
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(child.id);
    expect(owner.money).toBe(om);
    expect(s.events.some(e => e.type === 'sale' && e.targetId === child.id && e.text.includes('transmet'))).toBe(true);
  });

  it('attend l’âge, un ouvrier qui sait le métier et qu’il apprécie', () => {
    const young = scene(); young.owner.age = TRANSMISSION.age - 1;
    const clumsy = scene(); clumsy.worker.skills.artisanat = TRANSMISSION.minSkill - 1;
    const disliked = scene(); ensureRelation(disliked.s, disliked.owner.id, disliked.worker.id).affinity = TRANSMISSION.minAffinity - 1;
    const old = scene(); old.worker.age = TRANSMISSION.maxAge + 1;
    for (const sc of [young, clumsy, disliked, old]) {
      weeklyTransmissions(sc.s);
      expect(sc.b.ownerId).toBe(sc.owner.id);
    }
  });
});

describe('le joueur repreneur', () => {
  /** Le joueur travaille au fournil sous contrat, plus habile que l'ouvrier, avec de quoi payer. */
  function playerScene(): Scene & { p: Character } {
    const sc = scene();
    const { s, b, owner } = sc;
    const p = player(s);
    const rp = ensureRelation(s, owner.id, p.id); rp.affinity = 30; rp.trust = 30;
    p.skills.artisanat = 60; p.age = 30; p.locationId = b.locationId;
    p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
    const res = signContract(s, b.id);
    expect(res.ok, res.message).toBe(true);
    moveMoney(s, p, 2000);
    return { ...sc, p };
  }

  it('le maître l’attend, le lui dit une fois et lui propose l’atelier', () => {
    const { s, b, owner, p } = playerScene();
    expect(successorFor(s, b)?.c.id).toBe(p.id);
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(owner.id);
    const told = s.events.filter(e => e.type === 'approach' && e.actorId === owner.id && e.targetId === p.id);
    expect(told.length).toBe(1);
    weeklyTransmissions(s);
    expect(s.events.filter(e => e.type === 'approach' && e.actorId === owner.id && e.targetId === p.id).length).toBe(1);
    expect(takeoverOffer(s, owner.id)?.b.id).toBe(b.id);
  });

  it('reprend l’atelier en payant ; l’argent ne se crée ni ne se perd', () => {
    const { s, b, owner, p } = playerScene();
    const m0 = totalMoney(s);
    const price = takeoverOffer(s, owner.id)!.price;
    const pm = p.money;
    const res = takeOver(s, owner.id);
    expect(res.ok, res.message).toBe(true);
    expect(b.ownerId).toBe(p.id);
    expect(p.money).toBe(pm - price);
    expect(totalMoney(s)).toBe(m0);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('ne reprend l’atelier qu’auprès du maître, sur place', () => {
    const { s, b, owner, p } = playerScene();
    p.locationId = Object.keys(s.locations).find(id => id !== owner.locationId)!;
    const res = takeOver(s, owner.id);
    expect(res.ok).toBe(false);
    expect(b.ownerId).toBe(owner.id);
  });

  it('l’atelier du joueur n’est jamais cédé à sa place', () => {
    const { s, b, p, worker } = playerScene();
    takeOver(s, b.ownerId!);
    p.age = 70;
    ensureRelation(s, p.id, worker.id).affinity = 50;
    moveMoney(s, worker, 3000);
    weeklyTransmissions(s);
    expect(b.ownerId).toBe(p.id);
  });
});
