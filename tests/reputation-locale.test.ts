// Story 004 (production/epics/kingdom-zero/story-004-reputation-par-localite.md) :
// la réputation se compte par localité.
import { describe, expect, it } from 'vitest';
import {
  createWorld, reputation, reputationLabel, localReputation, reputationByPlace, socialRank, escortConvoy,
  player, qty, businessesIn, residents, serialize, deserialize, modifyRelation,
} from '../src/engine';
import type { GameState, GrainConvoy } from '../src/engine';

/** Le joueur à Saint-Aubin, un convoi de grain qui part pour Valcendre par une route calme (cf. story 002). */
function escortScene(seed = 42): { s: GameState; cv: GrainConvoy } {
  const s = createWorld(seed);
  const p = player(s);
  p.locationId = s.settlements.staubin.squareId;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  const market = businessesIn(s, 'valcendre').find(b => b.kind === 'market')!;
  const farm = Object.values(s.businesses).find(b => qty(b.stock, 'grain') >= 20)!;
  farm.stock.grain = qty(farm.stock, 'grain') - 20;
  const cv: GrainConvoy = { id: 'cv_rep', from: 'staubin', to: 'valcendre', marketId: market.id, cargo: { grain: 20 }, departTime: s.time, arriveTime: s.time + 300, urgent: false };
  s.convoys = [cv];
  s.orgs.b_loups.heat = 90;
  return { s, cv };
}

describe('Story 004 : la réputation se compte par localité', () => {
  it('la réputation d’une localité se calcule sur l’opinion de ses seuls habitants, avec les paliers habituels', () => {
    const s = createWorld(42);
    const p = player(s);
    // dix habitants de Port-Morin l'apprécient beaucoup ; personne ailleurs ne bouge
    for (const c of residents(s, 'portmorin').slice(0, 10)) modifyRelation(s, c.id, p.id, 60, 60);
    const pm = localReputation(s, p.id, 'portmorin');
    expect(pm.known).toBeGreaterThanOrEqual(10);
    expect(reputationLabel(pm.score, pm.known, p.sex)).toMatch(/^Respecté/);
    // la formule est celle de `reputation`, restreinte aux habitants
    let sum = 0, n = 0;
    for (const c of residents(s, 'portmorin')) { const r = c.relations[p.id]; if (r && c.alive) { sum += (r.affinity + r.trust) / 2; n++; } }
    expect(pm.score).toBe(n ? Math.round(sum / Math.max(n, 10)) : 0);
    expect(localReputation(s, p.id, 'portmorin').known).toBe(n);
  });

  it('un convoi escorté jusqu’à Valcendre fait monter la réputation de Valcendre, pas celle de Port-Morin', () => {
    const { s, cv } = escortScene();
    const p = player(s);
    const v0 = localReputation(s, p.id, 'valcendre'), pm0 = localReputation(s, p.id, 'portmorin');
    expect(escortConvoy(s, cv.id).ok).toBe(true);
    const v1 = localReputation(s, p.id, 'valcendre'), pm1 = localReputation(s, p.id, 'portmorin');
    expect(v1.score).toBeGreaterThan(v0.score);
    expect(pm1).toEqual(pm0);
  });

  it('une ligne par localité, dans l’ordre du royaume', () => {
    const s = createWorld(42);
    const list = reputationByPlace(s, s.playerId);
    expect(list.map(x => x.settlementId)).toEqual(s.settlementOrder);
    for (const x of list) {
      expect(x.name).toBe(s.settlements[x.settlementId].name);
      expect(x.label).toBe(reputationLabel(x.score, x.known, player(s).sex));
    }
  });

  it('la réputation d’ensemble et le rang social ne changent pas', () => {
    const s = createWorld(42);
    const before = { rep: reputation(s, s.playerId), rank: socialRank(s) };
    reputationByPlace(s, s.playerId);
    localReputation(s, s.playerId, 'valcendre');
    expect(reputation(s, s.playerId)).toEqual(before.rep);
    expect(socialRank(s)).toEqual(before.rank);
  });

  it('rien de nouveau n’est sauvegardé : une partie rechargée donne les mêmes réputations locales', () => {
    const { s, cv } = escortScene();
    escortConvoy(s, cv.id);
    const back = deserialize(serialize(s)).state!;
    expect(reputationByPlace(back, back.playerId)).toEqual(reputationByPlace(s, s.playerId));
  });
});
