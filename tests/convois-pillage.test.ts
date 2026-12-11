// Story 001 (production/epics/kingdom-zero/story-001-pillage-des-convois.md) :
// les brigands peuvent piller les convois de grain.
import { describe, expect, it } from 'vitest';
import {
  createWorld, grainConvoyAmbushes, convoyRoad, totalItems, checkIntegrity, serialize, deserialize,
  GRAIN_CONVOY_LOOT_SHARE, residents, qty,
} from '../src/engine';
import type { GameState, GrainConvoy } from '../src/engine';

/** Un convoi de grain de Saint-Aubin vers Valcendre (route road_v_sa, sur le terrain des Loups). */
function withConvoy(s: GameState, grain = 20, urgent = true, fromStock = true): GrainConvoy {
  const market = Object.values(s.businesses).find(b => b.kind === 'market' && s.locations[b.locationId] && b.locationId.startsWith('v'))
    ?? Object.values(s.businesses).find(b => b.kind === 'market')!;
  // la cargaison est prise d'un stock existant : le total du monde ne change pas
  if (fromStock) {
    const farm = Object.values(s.businesses).find(b => qty(b.stock, 'grain') >= grain)!;
    farm.stock.grain = qty(farm.stock, 'grain') - grain;
  }
  const cv: GrainConvoy = { id: 'cv_test', from: 'staubin', to: 'valcendre', marketId: market.id, cargo: { grain }, departTime: s.time, arriveTime: s.time + 5 * 60, urgent };
  s.convoys = [cv];
  return cv;
}

/** Relance le tirage d'embuscade jusqu'à ce qu'il tombe (au plus n essais). */
function untilAmbushed(s: GameState, cv: GrainConvoy, n = 20000): void {
  for (let i = 0; i < n && !cv.ambushed; i++) grainConvoyAmbushes(s);
}

describe('Story 001 : les brigands peuvent piller les convois de grain', () => {
  it('le convoi suit sa route : à mi-chemin, il est sur le chemin de Saint-Aubin', () => {
    const s = createWorld(42);
    const cv = withConvoy(s);
    expect(convoyRoad(s, cv)?.locationId).toBe('road_v_sa');
  });

  it('un convoi sans escorte peut être pillé ; le grain passe au butin de la bande, sans rien créer ni perdre', () => {
    const s = createWorld(42);
    const cv = withConvoy(s, 20, true);
    s.settlements.valcendre.convoyDay = 0;
    const gang = s.orgs.b_loups;
    const total0 = totalItems(s), stash0 = qty(gang.stash, 'grain');
    untilAmbushed(s, cv);
    expect(cv.ambushed).toBe(true);
    const taken = Math.floor(20 * GRAIN_CONVOY_LOOT_SHARE);
    expect(qty(cv.cargo, 'grain')).toBe(20 - taken);
    expect(qty(gang.stash, 'grain')).toBe(stash0 + taken);
    expect(totalItems(s)).toEqual(total0);
    expect(checkIntegrity(s)).toEqual([]);
    // la localité qui attendait le grain le sait, et un convoi d'urgence peut repartir
    const ev = s.events.find(e => /pillent le convoi de grain/.test(e.text))!;
    expect(ev.text).toContain('Valcendre');
    for (const c of residents(s, 'valcendre')) expect(ev.witnesses).toContain(c.id);
    expect(s.settlements.valcendre.convoyDay).toBeUndefined();
  });

  it('un convoi déjà attaqué ne l’est pas deux fois pendant le même trajet', () => {
    const s = createWorld(42);
    const cv = withConvoy(s);
    untilAmbushed(s, cv);
    const left = qty(cv.cargo, 'grain'), n = s.events.length;
    for (let i = 0; i < 2000; i++) grainConvoyAmbushes(s);
    expect(qty(cv.cargo, 'grain')).toBe(left);
    expect(s.events.length).toBe(n);
  });

  it('une forte escorte repousse les brigands : le grain arrive entier', () => {
    const s = createWorld(42);
    const cv = withConvoy(s);
    const road = convoyRoad(s, cv)!;
    const guards = Object.values(s.characters).filter(c => c.alive && !c.isPlayer && !s.orgs.b_loups.members.includes(c.id) && c.age >= 20).slice(0, 6);
    for (const g of guards) {
      g.locationId = road.locationId; g.health = 100;
      g.attributes.force = 10; g.attributes.agilite = 10; g.attributes.endurance = 10;
      g.skills.combat = 100;
    }
    cv.escortIds = guards.map(g => g.id);
    untilAmbushed(s, cv);
    expect(cv.ambushed).toBe(true);
    expect(qty(cv.cargo, 'grain')).toBe(20);
    expect(s.events.some(e => /repousse des brigands/.test(e.text) && e.text.includes('escorté par'))).toBe(true);
  });

  it('l’escorte dissuade : à tirages égaux, un convoi escorté est attaqué moins souvent', () => {
    const count = (escort: boolean) => {
      const s = createWorld(42);
      let hits = 0;
      for (let i = 0; i < 3000; i++) {
        const cv = withConvoy(s, 2, true, false); // ce test ne compte que les attaques, pas les stocks
        if (escort) {
          const road = convoyRoad(s, cv)!;
          const g = Object.values(s.characters).filter(c => c.alive && !c.isPlayer && !s.orgs.b_loups.members.includes(c.id)).slice(0, 4);
          for (const x of g) { x.locationId = road.locationId; x.health = 100; }
          cv.escortIds = g.map(x => x.id);
        }
        const free = s.orgs.b_loups.members.map(id => s.characters[id]);
        for (const b of free) { b.health = 100; b.locationId = b.homeId; b.activity = { kind: 'idle', locationId: b.homeId, since: s.time }; b.alive = true; }
        s.orgs.b_loups.heat = 0;
        grainConvoyAmbushes(s);
        if (cv.ambushed) hits++;
        s.convoys = [];
      }
      return hits;
    };
    expect(count(true)).toBeLessThan(count(false));
  });

  it('une sauvegarde d’avant la story, avec un convoi en route, se charge et la partie continue', () => {
    const s = createWorld(42);
    const cv = withConvoy(s);
    delete (cv as Partial<GrainConvoy>).ambushed;
    delete (cv as Partial<GrainConvoy>).escortIds;
    const back = deserialize(serialize(s));
    expect(back.error).toBeUndefined();
    expect(back.state!.convoys?.[0].cargo.grain).toBe(20);
    grainConvoyAmbushes(back.state!);
    expect(checkIntegrity(back.state!)).toEqual([]);
  });
});
