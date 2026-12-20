// Story 035 — la compagnie franche : louer ses hommes d'armes à une maison en guerre, solde de bataille, rançons.
import { describe, expect, it } from 'vitest';
import {
  activeCondotta, advanceTime, afterBattle, battlePay, checkIntegrity, COMPAGNIE, companyMen, condottaRefusal, createWorld,
  hireOutCompany, MIN_PER_DAY, moneyBalance, muster, musteredFor, orgList, settleCondottaBattle, totalMoney, type GameState, type War,
} from '../src/engine';

/** Trois hommes d'armes valides qui suivent le joueur. */
function giveMen(s: GameState, n = 3) {
  const p = s.characters.player;
  const busy = new Set(orgList(s).flatMap(o => o.members));
  const men = s.characterOrder.map(id => s.characters[id])
    .filter(c => c.alive && !c.isPlayer && c.age >= 18 && c.age < 45 && !busy.has(c.id) && !c.employerId).slice(0, n);
  for (const c of men) { c.captainId = p.id; c.health = 90; }
  return men;
}
/** Guerre de la Roche contre Delaval ; le joueur, riche, devant le seigneur de Delaval avec trois hommes. */
function scene(seed = 3501, n = 3) {
  const s = createWorld(seed);
  const p = s.characters.player;
  p.money += 500;
  const war: War = { id: 'w_t', attackerId: 'h_roche', defenderId: 'h_delaval', targetSettlementId: 'valcendre', startDay: 0, victories: { attacker: 0, defender: 0 }, battles: 0, status: 'active' };
  s.wars.push(war);
  const house = s.orgs.h_delaval, enemy = s.orgs.h_roche;
  const lord = s.characters[house.leaderId!];
  lord.locationId = p.locationId;
  lord.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' };
  const men = giveMen(s, n);
  house.treasury = Math.max(house.treasury, 600); // de quoi payer la compagnie
  return { s, p, war, house, enemy, lord, men };
}

describe('Louer sa compagnie', () => {
  it('le contrat est signé pour la guerre ; la compagnie combat sans promesse chaque semaine', () => {
    const { s, p, war, house, lord, men } = scene();
    s.muster = { houseId: house.id, day: 0 };
    const r = hireOutCompany(s, lord.id);
    expect(r.ok).toBe(true);
    expect(r.message).toContain(`${battlePay(3, false)} d (${battlePay(3, true)} d si vous gagnez)`);
    expect(activeCondotta(s)).toMatchObject({ houseId: house.id, warId: war.id, battles: 0, earned: 0, ransoms: 0 });
    expect(s.muster).toBeUndefined();
    s.time += 30 * MIN_PER_DAY; // bien après le délai d'une promesse
    expect(musteredFor(s, house.id).map(c => c.id).sort()).toEqual([p.id, ...men.map(c => c.id)].sort());
    expect(musteredFor(s, 'h_roche')).toEqual([]);
    expect(s.events.some(e => e.text.includes('loue sa compagnie de 3 hommes'))).toBe(true);
    // pas question de se battre des deux côtés
    expect(muster(s, 'h_roche').ok).toBe(false);
    s.muster = { houseId: 'h_roche', day: Math.floor(s.time / MIN_PER_DAY) };
    expect(musteredFor(s, 'h_roche')).toEqual([]);
  });

  it('refus : moins de deux hommes, pas de guerre, seigneur absent, camp d’en face, sa propre maison, déjà louée', () => {
    const { s, p, war, house, enemy, lord, men } = scene();
    men[0].captainId = undefined; men[1].health = 20;
    expect(condottaRefusal(s, lord.id)).toContain('tu en as 1');
    men[1].health = 90;
    expect(condottaRefusal(s, lord.id)).toBeUndefined();
    const t0 = house.treasury;
    house.treasury = COMPAGNIE.keep + COMPAGNIE.captainPay - 1;
    expect(condottaRefusal(s, lord.id)).toContain('est vide');
    house.treasury = COMPAGNIE.keep + COMPAGNIE.captainPay;
    expect(condottaRefusal(s, lord.id)).toBeUndefined();
    house.treasury = t0;
    lord.locationId = 'nulle_part';
    expect(condottaRefusal(s, lord.id)).toContain('pas là');
    lord.locationId = p.locationId;
    enemy.members.push(p.id); enemy.roles[p.id] = 'vassal';
    expect(condottaRefusal(s, lord.id)).toContain('d’en face');
    enemy.members.pop(); delete enemy.roles[p.id];
    expect(hireOutCompany(s, lord.id).ok).toBe(true);
    expect(condottaRefusal(s, lord.id)).toContain('sert déjà');
    enemy.leaderId = p.id;
    expect(condottaRefusal(s, p.id)).toContain('propre maison');
    war.status = 'ended';
    expect(activeCondotta(s)).toBeUndefined();
    expect(condottaRefusal(s, lord.id)).toContain('pas en guerre');
    expect(house.id).toBe('h_delaval');
  });
});

describe('Après la bataille', () => {
  it('victoire : la solde et la moitié en plus, les rançons de la maison vaincue ; l’argent est conservé', () => {
    const { s, p, house, enemy, lord } = scene();
    hireOutCompany(s, lord.id);
    house.treasury = 1000; enemy.treasury = 1000;
    const m0 = totalMoney(s), pm = p.money, a0 = lord.relations[p.id]?.affinity ?? 0;
    settleCondottaBattle(s, house.id, true);
    const pay = Math.round((COMPAGNIE.captainPay + 3 * COMPAGNIE.manPay) * (1 + COMPAGNIE.winBonus));
    const ransom = 3 * COMPAGNIE.ransom; // un prisonnier par homme debout
    expect(battlePay(3, true)).toBe(pay);
    expect(p.money).toBe(pm + pay + ransom);
    expect(house.treasury).toBe(1000 - pay);
    expect(enemy.treasury).toBe(1000 - ransom);
    expect(totalMoney(s)).toBe(m0);
    expect(activeCondotta(s)).toMatchObject({ battles: 1, earned: pay, ransoms: ransom });
    expect(lord.relations[p.id].affinity).toBe(a0 + COMPAGNIE.esteem);
    expect((s.chronicle ?? []).some(c => c.text.includes('partage la victoire') && c.text.includes('rançons'))).toBe(true);
  });

  it('défaite : la solde seule ; au plus quatre prisonniers après une victoire', () => {
    const a = scene(3502, 3);
    hireOutCompany(a.s, a.lord.id);
    a.house.treasury = 1000; a.enemy.treasury = 1000;
    const pm = a.p.money;
    settleCondottaBattle(a.s, a.house.id, false);
    expect(a.p.money).toBe(pm + COMPAGNIE.captainPay + 3 * COMPAGNIE.manPay);
    expect(a.enemy.treasury).toBe(1000);
    const b = scene(3503, 6);
    hireOutCompany(b.s, b.lord.id);
    b.house.treasury = 1000; b.enemy.treasury = 1000;
    settleCondottaBattle(b.s, b.house.id, true);
    expect(b.enemy.treasury).toBe(1000 - COMPAGNIE.maxPrisoners * COMPAGNIE.ransom);
  });

  it('la maison paie ce qu’elle peut au-delà de sa réserve ; si elle ne paie plus rien, la compagnie s’en va', () => {
    const { s, p, house, enemy, lord } = scene();
    hireOutCompany(s, lord.id);
    house.treasury = COMPAGNIE.keep + 50; enemy.treasury = COMPAGNIE.keep;
    const pm = p.money;
    settleCondottaBattle(s, house.id, true);
    expect(p.money).toBe(pm + 50); // et pas de rançon : la maison vaincue est à sec
    expect(activeCondotta(s)).toBeDefined();
    settleCondottaBattle(s, house.id, false);
    expect(activeCondotta(s)).toBeUndefined();
    expect(s.condotta).toBeUndefined();
    expect(s.events.some(e => e.text.includes('ne paie plus'))).toBe(true);
    expect(musteredFor(s, house.id)).toEqual([]);
  });

  it('afterBattle paie selon le contrat, pas selon la promesse ; rien pour l’autre maison ni pour un joueur en prison', () => {
    const { s, p, house, lord } = scene();
    hireOutCompany(s, lord.id);
    house.treasury = 1000;
    const pm = p.money;
    afterBattle(s, 'h_roche', true);
    expect(p.money).toBe(pm);
    afterBattle(s, house.id, false);
    expect(p.money).toBe(pm + battlePay(3, false));
    p.jailedUntil = s.time + MIN_PER_DAY;
    settleCondottaBattle(s, house.id, false);
    expect(p.money).toBe(pm + battlePay(3, false));
    expect(companyMen(s).length).toBe(3);
  });

  it('une vraie guerre : la compagnie se bat chaque lundi jusqu’à la fin, sans incohérence ni argent créé', () => {
    const { s, p, war, lord } = scene(3504);
    expect(hireOutCompany(s, lord.id).ok).toBe(true);
    const c = s.condotta!;
    const m0 = totalMoney(s);
    for (let d = 0; d < 7 * 8 && war.status === 'active' && !s.pendingSuccession && !s.gameOver; d++) {
      if (p.alive) { p.needs.hunger = 20; p.needs.energy = 80; p.health = Math.max(p.health, 60); p.money = Math.max(p.money, 200); }
      s.encounter = undefined;
      advanceTime(s, MIN_PER_DAY);
    }
    expect(war.status).toBe('ended');
    expect(c.battles).toBeGreaterThan(0);
    expect(c.earned).toBeGreaterThan(0);
    expect(activeCondotta(s)).toBeUndefined();
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
  }, 30000);
});
