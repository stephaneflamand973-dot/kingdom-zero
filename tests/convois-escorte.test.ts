// Story 002 (production/epics/kingdom-zero/story-002-escorter-un-convoi.md) :
// le joueur escorte un convoi de grain ou une caravane marchande.
import { describe, expect, it } from 'vitest';
import {
  createWorld, escortOffers, escortOfferText, escortConvoy, encounterAction, grainConvoyAmbushes, liveDays,
  checkIntegrity, serialize, deserialize, qty, residents, player, marketOf, businessesIn,
  ESCORT_PAY_MIN, ESCORT_PAY_PER_HOUR, ESCORT_OFFER_WINDOW_MIN, GRAIN_CONVOY_LOOT_SHARE,
} from '../src/engine';
import type { Caravan, GameState, GrainConvoy } from '../src/engine';

const HOURS = 5;
const PAY = Math.max(ESCORT_PAY_MIN, Math.round(HOURS * ESCORT_PAY_PER_HOUR));

/** Le joueur sur la place de Saint-Aubin, et un convoi de grain qui part à l'instant pour Valcendre (route des Loups). */
function setup(seed = 42, grain = 20): { s: GameState; cv: GrainConvoy } {
  const s = createWorld(seed);
  const p = player(s);
  p.locationId = s.settlements.staubin.squareId;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  const market = businessesIn(s, 'valcendre').find(b => b.kind === 'market')!;
  // la cargaison vient d'un stock existant : le total du monde ne change pas
  const farm = Object.values(s.businesses).find(b => qty(b.stock, 'grain') >= grain)!;
  farm.stock.grain = qty(farm.stock, 'grain') - grain;
  const cv: GrainConvoy = { id: 'cv_test', from: 'staubin', to: 'valcendre', marketId: market.id, cargo: { grain }, departTime: s.time, arriveTime: s.time + HOURS * 60, urgent: true };
  s.convoys = [cv];
  return { s, cv };
}

/** Route calme : la bande des Loups, trop recherchée, se terre. */
function calm(s: GameState): void { s.orgs.b_loups.heat = 90; }

/** Cherche un tirage où les brigands attaquent le convoi escorté (même monde, graine du hasard différente). */
function ambushed(seed = 42): { s: GameState; cv: GrainConvoy } {
  for (let r = 1; r < 5000; r++) {
    const { s, cv } = setup(seed);
    s.orgs.b_loups.heat = 0;
    s.rng = r * 7919;
    const res = escortConvoy(s, cv.id);
    if (s.encounter) { expect(res.ok).toBe(true); return { s, cv }; }
  }
  throw new Error('aucune embuscade trouvée');
}

describe('Story 002 : escorter un convoi de grain ou une caravane marchande', () => {
  it('un convoi qui part de la localité du joueur lui est proposé, solde et destination annoncées', () => {
    const { s, cv } = setup();
    const offers = escortOffers(s);
    expect(offers).toHaveLength(1);
    const o = offers[0];
    expect(o).toMatchObject({ kind: 'grain', id: cv.id, to: 'valcendre', toName: 'Valcendre', minutes: HOURS * 60, pay: PAY });
    expect(escortOfferText(o)).toContain(`${PAY}\u00a0d`);
    expect(escortOfferText(o)).toContain('Valcendre');
  });

  // Story 003 : l'offre en une phrase dit aussi le danger de la route
  it('l’offre se lit en une phrase : destination, solde, durée et danger de la route', () => {
    const a = setup();
    calm(a.s);
    expect(escortOfferText(escortOffers(a.s)[0]).replace(/\u00a0/g, ' ')).toBe(`Le convoi de grain de Saint-Aubin-sur-Loue part pour Valcendre : ${PAY} d de solde, 5 h de route, route sûre.`);
    const b = setup();
    b.s.orgs.b_loups.heat = 0;
    const o = escortOffers(b.s)[0];
    expect(o.risk).toBeGreaterThan(0);
    expect(o.danger).not.toBe('sûre');
    expect(escortOfferText(o).replace(/\u00a0/g, ' ')).toMatch(/route (peu sûre|dangereuse)\.$/);
  });

  it('un pillage qui touche la localité du joueur lui est signalé', () => {
    const { s, cv } = setup();
    const p = player(s);
    p.locationId = s.settlements.valcendre.squareId; // le joueur est là où le grain est attendu
    s.orgs.b_loups.heat = 0;
    for (let i = 0; i < 20000 && !cv.ambushed; i++) grainConvoyAmbushes(s);
    const ev = s.events.find(e => /convoi de grain/.test(e.text))!;
    expect(ev.witnesses).toContain(p.id);
    expect(p.knownEvents).toContain(ev.id);
    expect(ev.importance).toBeGreaterThanOrEqual(2);
  });

  it('pas d’offre ailleurs, ni pour un convoi trop loin ou déjà attaqué', () => {
    const a = setup();
    player(a.s).locationId = a.s.settlements.valcendre.squareId;
    expect(escortOffers(a.s)).toHaveLength(0);
    const b = setup();
    b.cv.departTime -= ESCORT_OFFER_WINDOW_MIN + 1;
    expect(escortOffers(b.s)).toHaveLength(0);
    const c = setup();
    c.cv.ambushed = true;
    expect(escortOffers(c.s)).toHaveLength(0);
  });

  it('une caravane marchande qui part aussi peut être escortée ; c’est sa halle qui paie', () => {
    const { s } = setup();
    s.convoys = [];
    const m = Object.values(s.characters).find(c => c.alive && !c.isPlayer && marketOf(s, c))!;
    const cv: Caravan = { id: 'v_test', merchantId: m.id, from: 'staubin', to: 'valcendre', cargo: { tools: 4 }, cost: 20, departTime: s.time, arriveTime: s.time + HOURS * 60, status: 'en_route', returning: false };
    s.caravans.push(cv);
    const o = escortOffers(s);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ kind: 'caravan', id: 'v_test', pay: PAY, payerId: marketOf(s, m)!.id });
  });

  it('sur une route calme, le joueur arrive avec le convoi et touche la solde exacte de la caisse du marché', () => {
    const { s, cv } = setup();
    calm(s);
    const p = player(s);
    const money0 = p.money, xp0 = p.skills.combat * 1000 + (p.skillXp.combat ?? 0);
    const town = residents(s, 'valcendre');
    const aff0 = town.map(c => c.relations[p.id]?.affinity ?? 0);
    const res = escortConvoy(s, cv.id);
    expect(res.ok).toBe(true);
    expect(res.message).toContain(`te verse ${PAY} d`);
    expect(s.time).toBe(cv.arriveTime);
    expect(p.locationId).toBe(s.settlements.valcendre.squareId);
    expect(p.money).toBe(money0 + PAY);
    expect(p.skills.combat * 1000 + (p.skillXp.combat ?? 0)).toBeGreaterThan(xp0); // le combat progresse
    town.forEach((c, i) => expect(c.relations[p.id].affinity).toBeGreaterThan(aff0[i]));
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('pendant l’escorte, les embuscades horaires des PNJ laissent le convoi au joueur', () => {
    const { s, cv } = setup();
    cv.escortIds = [s.playerId];
    for (let i = 0; i < 20000; i++) grainConvoyAmbushes(s);
    expect(cv.ambushed).toBeFalsy();
  });

  it('une embuscade se joue au tour par tour : le joueur est sur la route avec le convoi', () => {
    const { s, cv } = ambushed();
    const e = s.encounter!;
    expect(e.kind).toBe('bandits');
    expect(e.convoy).toMatchObject({ kind: 'grain', id: cv.id, pay: PAY });
    expect(player(s).locationId).toBe('road_v_sa');
    expect(e.destination).toBe(s.settlements.valcendre.squareId);
    expect(e.log[0]).toContain('convoi de grain');
  });

  it('brigands repoussés : le grain arrive entier, la solde est versée', () => {
    const { s, cv } = ambushed();
    const p = player(s);
    p.health = 100; p.attributes.force = 10; p.attributes.agilite = 10; p.attributes.endurance = 10; p.skills.combat = 100;
    for (const id of s.encounter!.enemies) s.encounter!.hp[id] = 3;
    const money0 = p.money, stash0 = qty(s.orgs.b_loups.stash, 'grain');
    let last = '';
    for (let i = 0; i < 30 && s.encounter; i++) last = encounterAction(s, 'fight').message;
    expect(s.encounter).toBeUndefined();
    expect(last).toContain('Les brigands s\'enfuient');
    expect(last).toContain('te verse');
    // rien n'est pillé : le grain arrive entier (livré au marché à l'arrivée)
    expect(qty(s.orgs.b_loups.stash, 'grain')).toBe(stash0);
    expect(s.events.some(e => /pillent/.test(e.text))).toBe(false);
    expect(s.events.some(e => e.text.includes('à bon port'))).toBe(true);
    expect(p.money).toBeGreaterThanOrEqual(money0 + PAY);
    expect(s.time).toBe(cv.arriveTime);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('se rendre abandonne le convoi : la moitié du grain part aux brigands, pas de solde, et le récit le dit', () => {
    const { s } = ambushed();
    const p = player(s);
    const stash0 = qty(s.orgs.b_loups.stash, 'grain');
    const r = encounterAction(s, 'surrender');
    expect(r.message).toContain('Le convoi est perdu');
    expect(r.message).toContain('Pas de solde');
    const taken = Math.floor(20 * GRAIN_CONVOY_LOOT_SHARE);
    expect(qty(s.orgs.b_loups.stash, 'grain')).toBe(stash0 + taken);
    expect(s.events.some(e => /pillent le convoi de grain/.test(e.text) && e.text.includes('que tu escortais'))).toBe(true);
    expect(p.money).toBe(0); // les brigands ont pris la bourse, personne n'a payé de solde
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('le pilote n’engage jamais le joueur, et une escorte en cours l’arrête', () => {
    const { s, cv } = setup();
    // un convoi part chaque jour sous ses yeux : le pilote ne s'engage pas
    const r = liveDays(s, 3);
    expect(r.ok).toBe(true);
    expect(cv.escortIds ?? []).not.toContain(s.playerId);
    expect(s.events.some(e => e.text.includes('escortait') || e.text.includes('à bon port'))).toBe(false);
    const b = ambushed();
    const t0 = b.s.time;
    const r2 = liveDays(b.s, 7);
    expect(r2.ok).toBe(false);
    expect(b.s.time).toBe(t0);
  });

  it('une partie sauvegardée pendant l’escorte se recharge au même point', () => {
    const { s } = ambushed();
    const back = deserialize(serialize(s));
    expect(back.error).toBeUndefined();
    const t = back.state!;
    expect(t.encounter).toEqual(s.encounter);
    expect(t.time).toBe(s.time);
    expect(t.convoys?.[0].escortIds).toContain(t.playerId);
    const r = encounterAction(t, 'surrender');
    expect(r.message).toContain('Le convoi est perdu');
    expect(checkIntegrity(t)).toEqual([]);
  });
});
