// Story 034 — le prêt de guerre : prêter à une maison en guerre, être remboursé, gagner un titre si elle l'emporte.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, checkIntegrity, createWorld, lendForWar, MIN_PER_DAY, moneyBalance, PRET_GUERRE, settleWarLoan, totalMoney,
  soldiersOf, warLoanRefusal, warLoanRemaining, warLoans, warLoanWeek, weeklyGovernance, type GameState, type War,
} from '../src/engine';

/** Une guerre de la Roche contre Delaval, le joueur riche devant le seigneur de Delaval, éveillé. */
function scene(seed = 3401, money = 900) {
  const s = createWorld(seed);
  const p = s.characters.player;
  p.money += money;
  const war: War = { id: 'w_t', attackerId: 'h_roche', defenderId: 'h_delaval', targetSettlementId: 'valcendre', startDay: 0, victories: { attacker: 0, defender: 0 }, battles: 0, status: 'active' };
  s.wars.push(war);
  const house = s.orgs.h_delaval;
  const lord = s.characters[house.leaderId!];
  lord.locationId = p.locationId;
  lord.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' };
  lord.relations[p.id] = { affinity: 10, trust: 10, lastInteraction: 0 };
  return { s, p, war, house, lord };
}
/** Avance d'une semaine sans toucher au reste du monde. */
function week(s: GameState) { s.time += 7 * MIN_PER_DAY; }

describe('Prêter à une maison en guerre', () => {
  it('l’argent passe au trésor de la maison ; elle devra un quart de plus', () => {
    const { s, p, war, house, lord } = scene();
    const m0 = totalMoney(s), pm = p.money, t0 = house.treasury, a0 = lord.relations[p.id].affinity;
    const r = lendForWar(s, lord.id, 200);
    expect(r.ok).toBe(true);
    expect(r.message).toContain('250 d');
    expect(p.money).toBe(pm - 200);
    expect(house.treasury).toBe(t0 + 200);
    expect(totalMoney(s)).toBe(m0);
    expect(war.loan).toMatchObject({ lenderId: p.id, houseId: house.id, amount: 200, due: 250, paid: 0, status: 'active' });
    expect(war.loan!.dueDay - war.loan!.grantedDay).toBe(PRET_GUERRE.weeks * 7);
    expect(lord.relations[p.id].affinity).toBeGreaterThan(a0);
    expect(warLoans(s).map(x => x.loan)).toEqual([war.loan]);
    expect(s.events.some(e => e.text.includes('prête 200 d') && e.text.includes('pour sa guerre'))).toBe(true);
  });

  it('refus : pas de guerre, somme hors liste, bourse trop maigre, déjà prêté, seigneur absent, camp d’en face, seigneur hostile', () => {
    const { s, p, war, lord } = scene();
    expect(warLoanRefusal(s, lord.id, 150)).toContain('invalide');
    expect(warLoanRefusal(s, lord.id, 400)).toBeUndefined();
    p.money = 399;
    expect(warLoanRefusal(s, lord.id, 400)).toContain('400 d');
    p.money = 1000;
    lord.relations[p.id].affinity = -1;
    expect(warLoanRefusal(s, lord.id, 100)).toContain('ne veut pas');
    lord.relations[p.id].affinity = 0;
    expect(warLoanRefusal(s, lord.id, 100)).toBeUndefined();
    const enemy = s.orgs.h_roche;
    enemy.members.push(p.id); enemy.roles[p.id] = 'soldat';
    expect(warLoanRefusal(s, lord.id, 100)).toContain('d’en face');
    enemy.members.pop(); delete enemy.roles[p.id];
    lord.locationId = 'nulle_part';
    expect(warLoanRefusal(s, lord.id, 100)).toContain('pas là');
    lord.locationId = p.locationId;
    expect(lendForWar(s, lord.id, 100).ok).toBe(true);
    expect(warLoanRefusal(s, lord.id, 100)).toContain('déjà prêté');
    war.status = 'ended';
    expect(warLoanRefusal(s, lord.id, 100)).toContain('pas en guerre');
    war.status = 'active';
    s.orgs.h_roche.leaderId = p.id; // le joueur à la tête de la maison d'en face
    expect(warLoanRefusal(s, p.id, 100)).toContain('propre maison');
  });
});

describe('Le remboursement', () => {
  it('rien tant que dure la guerre ; ensuite, ce que le trésor peut donner chaque lundi, au-delà de sa réserve', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 200);
    house.treasury = 300;
    week(s); warLoanWeek(s);
    expect(war.loan!.paid).toBe(0);
    war.status = 'ended';
    house.treasury = PRET_GUERRE.keep + 90;
    const pm = p.money;
    warLoanWeek(s);
    expect(war.loan!.paid).toBe(90);
    expect(p.money).toBe(pm + 90);
    expect(house.treasury).toBe(PRET_GUERRE.keep);
    expect(war.loan!.status).toBe('active');
    house.treasury = 500;
    warLoanWeek(s);
    expect(war.loan!.paid).toBe(250);
    expect(war.loan!.status).toBe('repaid');
    expect(p.money).toBe(pm + 250);
    expect(s.events.some(e => e.text.includes('rendu') && e.text.includes('250 d'))).toBe(true);
  });

  it('l’échéance passée, la maison paie même en guerre ; sans rien payer quatre semaines plus tard, elle renie sa dette', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 100);
    house.treasury = PRET_GUERRE.keep + 10;
    for (let w = 0; w < PRET_GUERRE.weeks; w++) { week(s); warLoanWeek(s); }
    expect(war.status).toBe('active');
    expect(war.loan!.paid).toBe(10);
    for (let w = 0; w < PRET_GUERRE.graceWeeks - 1; w++) { week(s); warLoanWeek(s); }
    expect(war.loan!.status).toBe('active');
    const t0 = p.relations[lord.id]?.trust ?? 0;
    week(s); warLoanWeek(s);
    expect(war.loan!.status).toBe('defaulted');
    expect(p.relations[lord.id].trust).toBeLessThan(t0);
    expect(s.events.some(e => e.text.includes('renie sa dette') && e.text.includes('115 d'))).toBe(true);
    house.treasury = 900;
    week(s); warLoanWeek(s);
    expect(war.loan!.paid).toBe(10);
  });

  it('un prêteur mort : la dette s’éteint, la maison ne paie personne', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 100);
    war.status = 'ended';
    p.alive = false;
    const t0 = house.treasury;
    warLoanWeek(s);
    expect(war.loan!.status).toBe('defaulted');
    expect(house.treasury).toBe(t0);
  });

  it('une maison sans seigneur : la dette est perdue', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 100);
    house.leaderId = null;
    warLoanWeek(s);
    expect(war.loan!.status).toBe('defaulted');
    expect(s.events.some(e => e.actorId === p.id && e.text.includes('perdus'))).toBe(true);
  });
});

describe('La récompense', () => {
  it('200 d et la victoire : le seigneur fait du prêteur un écuyer de sa maison', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 200);
    settleWarLoan(s, war, house.id);
    expect(p.title).toBe('ecuyer');
    expect(house.members).toContain(p.id);
    expect(house.roles[p.id]).toBe('vassal');
    expect(war.loan!.reward).toBe('écuyer');
    expect(war.loan!.fee).toBe(PRET_GUERRE.squireFee);
    expect(warLoanRemaining(war.loan!)).toBe(250 - PRET_GUERRE.squireFee); // les droits sont pris sur la dette
    expect((s.chronicle ?? []).some(c => c.text.includes('écuyer') && c.text.includes('200 d de droits'))).toBe(true);
    const r0 = { ...lord.relations[p.id] };
    settleWarLoan(s, war, house.id); // une seule fois
    expect(p.title).toBe('ecuyer');
    expect(war.loan!.reward).toBe('écuyer');
    expect(lord.relations[p.id]).toEqual(r0);
  });

  it('400 d, déjà écuyer de la maison : conseiller ; 100 d : seulement la reconnaissance', () => {
    const a = scene();
    a.p.title = 'ecuyer'; a.house.members.push(a.p.id); a.house.roles[a.p.id] = 'vassal';
    lendForWar(a.s, a.lord.id, 400);
    settleWarLoan(a.s, a.war, a.house.id);
    expect(a.p.title).toBe('conseiller');
    expect(a.house.roles[a.p.id]).toBe('conseiller');
    expect(warLoanRemaining(a.war.loan!)).toBe(500 - PRET_GUERRE.councilFee);
    const b = scene();
    lendForWar(b.s, b.lord.id, 100);
    const r0 = { ...b.lord.relations[b.p.id] };
    settleWarLoan(b.s, b.war, b.house.id);
    expect(b.p.title).toBeUndefined();
    expect(b.war.loan!.reward).toBe('reconnaissance');
    expect(warLoanRemaining(b.war.loan!)).toBe(125);
    expect(b.lord.relations[b.p.id].affinity).toBe(r0.affinity + PRET_GUERRE.gratitude);
    expect(b.lord.relations[b.p.id].trust).toBe(r0.trust + PRET_GUERRE.gratitude);
  });

  it('écuyer d’une autre maison, ou 200 d sans être écuyer d’ici : pas de conseil, la reconnaissance', () => {
    const { s, p, war, house, lord } = scene();
    p.title = 'ecuyer';
    lendForWar(s, lord.id, 400);
    settleWarLoan(s, war, house.id);
    expect(p.title).toBe('ecuyer');
    expect(war.loan!.reward).toBe('reconnaissance');
  });

  it('après le titre, la maison ne rend que le reste ; l’argent est conservé', () => {
    const { s, p, war, house, lord } = scene();
    lendForWar(s, lord.id, 200);
    settleWarLoan(s, war, house.id);
    war.status = 'ended';
    const m0 = totalMoney(s), pm = p.money;
    warLoanWeek(s);
    expect(p.money).toBe(pm + 50);
    expect(war.loan!.status).toBe('repaid');
    expect(totalMoney(s)).toBe(m0);
    expect(s.events.some(e => e.text.includes('les 50 d') && e.text.includes('droits du titre déduits'))).toBe(true);
  });

  it('la maison perd : aucun titre, la dette reste due', () => {
    const { s, p, war, lord } = scene();
    lendForWar(s, lord.id, 400);
    settleWarLoan(s, war, 'h_roche');
    expect(p.title).toBeUndefined();
    expect(war.loan!.reward).toBe('défaite');
    expect(war.loan!.status).toBe('active');
  });

  it('l’assaillant financé prend la localité : son seigneur fait du prêteur un écuyer', () => {
    const { s, p, war } = scene(3403);
    const att = s.orgs.h_roche, def = s.orgs.h_delaval;
    const lord = s.characters[att.leaderId!];
    lord.locationId = p.locationId;
    lord.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' };
    lord.relations[p.id] = { affinity: 10, trust: 10, lastInteraction: 0 };
    expect(lendForWar(s, lord.id, 200).ok).toBe(true);
    for (const c of soldiersOf(s, def)) c.jailedUntil = s.time + 30 * MIN_PER_DAY; // personne pour défendre
    expect(soldiersOf(s, att).length).toBeGreaterThan(0);
    war.victories.attacker = 1;
    weeklyGovernance(s);
    expect(war.status).toBe('ended');
    expect(war.outcome).toContain('empare');
    expect(war.loan!.reward).toBe('écuyer');
    expect(p.title).toBe('ecuyer');
    expect(att.members).toContain(p.id);
  });

  it('une vraie guerre jusqu’au bout : le prêt est réglé à la fin, sans incohérence ni argent créé', () => {
    const { s, p, war, lord } = scene(3402);
    expect(lendForWar(s, lord.id, 200).ok).toBe(true);
    const m0 = totalMoney(s);
    for (let d = 0; d < 7 * 14 && !s.pendingSuccession && !s.gameOver; d++) {
      if (p.alive) { p.needs.hunger = 20; p.needs.energy = 80; p.health = Math.max(p.health, 60); }
      s.encounter = undefined;
      advanceTime(s, MIN_PER_DAY);
    }
    expect(war.status).toBe('ended');
    expect(war.loan!.reward).toBeDefined();
    expect(war.loan!.status).not.toBe('active');
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
  }, 30000);
});
