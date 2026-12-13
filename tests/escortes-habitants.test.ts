// Story 010 (production/epics/kingdom-zero/story-010-escortes-habitants.md) :
// des habitants s'engagent comme escortes des convois et des caravanes.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, qty, businessesIn, residents, hireNpcEscorts, npcEscortsOf, npcEscortCandidates, advanceTime,
  convoyRoad, settlementIdOf, escortOffers, escortOfferText, encounterEscorts, totalMoney, ESCORT_PAY_MIN, ESCORT_PAY_PER_HOUR,
} from '../src/engine';
import type { Character, GameState, GrainConvoy } from '../src/engine';

/** Un convoi de grain qui part de Saint-Aubin pour Valcendre, sur une route que les Loups rendent dangereuse
 *  (une bande sans notoriété, heat 0, attaque ; à 90, elle se terre). */
function scene(seed = 42): { s: GameState; cv: GrainConvoy; recruit: Character } {
  const s = createWorld(seed);
  const market = businessesIn(s, 'valcendre').find(b => b.kind === 'market')!;
  market.treasury = 1000;
  const farm = Object.values(s.businesses).find(b => qty(b.stock, 'grain') >= 20)!;
  farm.stock.grain = qty(farm.stock, 'grain') - 20;
  const cv: GrainConvoy = { id: 'cv_esc', from: 'staubin', to: 'valcendre', marketId: market.id, cargo: { grain: 20 }, departTime: s.time, arriveTime: s.time + 300, urgent: false };
  s.convoys = [cv];
  s.orgs.b_loups.heat = 0;
  // un habitant de Saint-Aubin sans place, rompu au combat, sur la place
  const recruit = residents(s, 'staubin').find(c => c.alive && !c.isPlayer && c.age >= 20 && c.age <= 50 && c.profession !== 'seigneur')!;
  recruit.employerId = undefined; recruit.captainId = undefined; recruit.skills.combat = 60; recruit.health = 100;
  recruit.locationId = s.settlements.staubin.squareId;
  recruit.activity = { kind: 'idle', locationId: recruit.locationId, since: s.time };
  return { s, cv, recruit };
}
const pay = (minutes: number) => Math.max(ESCORT_PAY_MIN, Math.round((minutes / 60) * ESCORT_PAY_PER_HOUR));

describe('Story 010 : des habitants s’engagent comme escortes', () => {
  it('au départ d’un convoi sur une route dangereuse, un habitant apte s’engage, payé par le marché', () => {
    const { s, cv, recruit } = scene();
    const market = s.businesses[cv.marketId];
    const m0 = totalMoney(s), t0 = market.treasury, r0 = recruit.money;
    const hired = hireNpcEscorts(s, cv, 'grain');
    expect(hired).toContain(recruit.id);
    expect(hired.length).toBeLessThanOrEqual(2);
    expect(recruit.money).toBe(r0 + pay(300));
    expect(market.treasury).toBe(t0 - hired.length * pay(300));
    expect(totalMoney(s)).toBe(m0);
    expect(cv.escortIds).toEqual(hired);
    expect(recruit.activity.kind).toBe('travel');
  });

  it('personne ne s’engage si le marché n’a pas de quoi payer', () => {
    const { s, cv } = scene();
    s.businesses[cv.marketId].treasury = 10;
    expect(hireNpcEscorts(s, cv, 'grain')).toEqual([]);
    expect(cv.escortIds ?? []).toEqual([]);
  });

  it('un seigneur, un employé ou un dormeur ne s’engagent pas', () => {
    const { s, recruit } = scene();
    recruit.activity = { kind: 'sleep', locationId: recruit.homeId, since: s.time };
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).not.toContain(recruit.id);
    recruit.activity = { kind: 'idle', locationId: s.settlements.staubin.squareId, since: s.time };
    recruit.employerId = businessesIn(s, 'staubin')[0].id;
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).not.toContain(recruit.id);
    recruit.employerId = undefined; recruit.profession = 'seigneur';
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).not.toContain(recruit.id);
  });

  it('l’escorte fait la route avec le convoi, heure par heure, puis rentre chez elle', () => {
    const { s, cv, recruit } = scene();
    s.orgs.b_loups.heat = 0;
    hireNpcEscorts(s, cv, 'grain');
    s.observer = true;
    const home = recruit.homeId;
    let onRoad = 0;
    while (s.time < cv.arriveTime - 60) {
      advanceTime(s, 60);
      if (!recruit.alive || cv.ambushed) break;
      expect(recruit.locationId).toBe(convoyRoad(s, cv)!.locationId);
      onRoad++;
    }
    expect(onRoad).toBeGreaterThan(0);
    advanceTime(s, 24 * 60);
    // rentré chez lui, il a repris sa vie dans sa localité
    if (recruit.alive) { expect(settlementIdOf(s, recruit.locationId)).toBe(settlementIdOf(s, home)); expect(recruit.activity.kind).not.toBe('travel'); }
  });

  it('le joueur voit qui escorte déjà le convoi, et ces habitants se battent à ses côtés', () => {
    const { s, cv, recruit } = scene();
    hireNpcEscorts(s, cv, 'grain');
    const p = player(s);
    p.locationId = s.settlements.staubin.squareId;
    p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
    const offer = escortOffers(s).find(o => o.id === cv.id)!;
    expect(offer.escorts).toContain(`${recruit.firstName} ${recruit.lastName}`);
    expect(escortOfferText(offer)).toContain('Déjà escorté par');
    expect(escortOfferText(offer).replace(/\u00a0/g, ' ')).toMatch(/: avec (eux|.+) et toi, route (sûre|peu sûre|dangereuse)\.$/);
    // une caravane se dit au féminin (playtest C3)
    expect(escortOfferText({ ...offer, kind: 'caravan', label: 'la caravane de Tancrède' })).toContain('Déjà escortée par');
    // une embuscade sur la route du convoi : l'escorte présente compte dans le combat
    p.locationId = recruit.locationId;
    s.encounter = { kind: 'bandits', enemies: [], hp: {}, demand: 10, destination: s.settlements.valcendre.squareId, remainingMinutes: 100,
      convoy: { kind: 'grain', id: cv.id, pay: 6, payerId: cv.marketId, to: 'valcendre', label: 'le convoi' }, log: [], round: 0 } as GameState['encounter'];
    expect(encounterEscorts(s).map(c => c.id)).toContain(recruit.id);
    expect(npcEscortsOf(s, cv).length).toBeGreaterThan(0);
  });
  it('un garde du manoir hors service peut s’engager, pas celui qui est à son poste', () => {
    const { s, recruit } = scene();
    const manor = s.businesses[s.settlements.staubin.manorId];
    recruit.profession = 'garde'; recruit.employerId = manor.id;
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).toContain(recruit.id);
    recruit.activity = { kind: 'work', locationId: recruit.locationId, since: s.time };
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).not.toContain(recruit.id);
    // un ouvrier qui a une place n'est pas libre, même en dehors de ses heures
    recruit.profession = 'journalier'; recruit.employerId = businessesIn(s, 'staubin').find(b => b.kind !== 'manor')!.id;
    recruit.activity = { kind: 'idle', locationId: recruit.locationId, since: s.time };
    expect(npcEscortCandidates(s, 'staubin').map(c => c.id)).not.toContain(recruit.id);
  });
});
