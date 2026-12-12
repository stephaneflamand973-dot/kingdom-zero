// Story 006 (production/epics/kingdom-zero/story-006-reputation-ouvre-des-portes.md) :
// une réputation locale ouvre ou ferme des portes.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, modifyRelation, getRelation, localReputation, jobOffer, signContract, socialHour,
  businessesIn, journeymanSkill, WORK_SKILL, REP_FIRST_IMPRESSION, REP_GOOD, REP_BAD, liveDays, settlementIdOf,
} from '../src/engine';
import type { Business, Character, GameState } from '../src/engine';

/** Donne au joueur, auprès de dix habitants d'une localité (hors `except`), l'opinion `v`. */
function setReputation(s: GameState, sid: string, v: number, except: string[] = []): void {
  const p = player(s);
  for (const c of residents(s, sid).filter(c => c.alive && !except.includes(c.id)).slice(0, 10)) modifyRelation(s, c.id, p.id, v, v);
}

/** Un atelier de Valcendre dont le patron, vivant, ne connaît pas le joueur ; le joueur a l'expérience d'un compagnon. */
function hiringScene(seed = 42): { s: GameState; b: Business; owner: Character } {
  const s = createWorld(seed);
  const p = player(s);
  const b = businessesIn(s, 'valcendre').find(x => x.kind !== 'market' && x.kind !== 'manor' && x.ownerId && s.characters[x.ownerId].alive)!;
  const owner = s.characters[b.ownerId!];
  delete owner.relations[p.id];
  p.skills[WORK_SKILL[b.kind]] = journeymanSkill(b);
  b.treasury = 5000;
  b.employees = [];
  return { s, b, owner };
}

describe('Story 006 : une réputation locale ouvre ou ferme des portes', () => {
  it('un habitant qui rencontre le joueur part d’une part de sa réputation dans sa localité', () => {
    const s = createWorld(42);
    const p = player(s);
    setReputation(s, 'valcendre', 60);
    const score = localReputation(s, p.id, 'valcendre').score;
    const stranger = residents(s, 'valcendre').find(c => c.alive && !c.relations[p.id])!;
    const r = modifyRelation(s, stranger.id, p.id, 0, 0);
    expect(r.affinity).toBe(Math.round(REP_FIRST_IMPRESSION * score));
    expect(r.affinity).toBeGreaterThan(0);
    // ailleurs, où personne ne le connaît, on part de zéro
    const far = residents(s, 'portmorin').find(c => c.alive && !c.relations[p.id])!;
    expect(modifyRelation(s, far.id, p.id, 0, 0).affinity).toBe(0);
  });

  it('une mauvaise réputation précède aussi le joueur', () => {
    const s = createWorld(42);
    const p = player(s);
    setReputation(s, 'valcendre', -60);
    const stranger = residents(s, 'valcendre').find(c => c.alive && !c.relations[p.id])!;
    expect(modifyRelation(s, stranger.id, p.id, 0, 0).trust).toBeLessThan(0);
  });

  it('entre PNJ, une première rencontre part toujours de zéro', () => {
    const s = createWorld(42);
    const [a, b] = residents(s, 'valcendre').filter(c => c.alive && !c.isPlayer);
    delete a.relations[b.id];
    // b est bien vu partout : cela ne lui sert de rien auprès de a
    for (const c of residents(s, 'valcendre').filter(c => c.id !== a.id && c.id !== b.id).slice(0, 10)) modifyRelation(s, c.id, b.id, 60, 60);
    expect(modifyRelation(s, a.id, b.id, 0, 0).affinity).toBe(0);
  });

  it('sans réputation, un patron qui ne connaît pas le joueur refuse une place de compagnon', () => {
    const { s, b, owner } = hiringScene();
    const o = jobOffer(s, b, player(s));
    expect(o.ok).toBe(false);
    expect(o.reason).toContain(`${owner.firstName} ne te connaît pas assez`);
  });

  it('« Apprécié » dans la localité suffit pour être engagé, et le message dit que c’est la réputation', () => {
    const { s, b, owner } = hiringScene();
    const p = player(s);
    setReputation(s, 'valcendre', 30, [owner.id]);
    expect(localReputation(s, p.id, 'valcendre').score).toBeGreaterThanOrEqual(REP_GOOD);
    const o = jobOffer(s, b, p);
    expect(o.ok).toBe(true);
    expect(o.byReputation).toMatch(/Tu es (apprécié|respecté)e? à Valcendre : .* t'engage sur ta réputation\./);
    p.locationId = b.locationId;
    const r = signContract(s, b.id);
    expect(r.ok).toBe(true);
    expect(r.message).toContain('sur ta réputation');
  });

  it('« Mal vu » dans la localité fait refuser, et le message dit que c’est la réputation', () => {
    const { s, b, owner } = hiringScene();
    const p = player(s);
    p.sex = 'F';
    setReputation(s, 'valcendre', -18, [owner.id]);
    expect(localReputation(s, p.id, 'valcendre').score).toBeLessThanOrEqual(REP_BAD);
    const o = jobOffer(s, b, p);
    expect(o.ok).toBe(false);
    expect(o.reason).toBe(`À Valcendre, tu es mal vue : ${owner.firstName} ne veut pas t'engager sur ta réputation.`);
  });

  it('à l’auberge, le joueur au pilote bavarde avec son voisin ; hors pilote, il n’agit que par ses actions', () => {
    const s = createWorld(42);
    const p = player(s);
    const n = residents(s, settlementIdOf(s, p.homeId)).find(c => c.alive && !c.isPlayer && !c.relations[p.id])!;
    n.activity = { kind: 'socialize', locationId: p.locationId, since: s.time };
    socialHour(s, [p, n]);
    expect(n.relations[p.id]).toBeUndefined();
    s.autopilotUntil = s.time + 600;
    socialHour(s, [p, n]);
    expect(n.relations[p.id]).toBeDefined();
    expect(getRelation(s, n.id, p.id).lastInteraction).toBe(s.time);
  });

  it('au pilote, le joueur se fait connaître dans sa localité en deux semaines', () => {
    const s = createWorld(42);
    const p = player(s);
    for (let d = 0; d < 14; d++) { if (s.encounter) s.encounter = undefined; liveDays(s, 1); }
    // constat C121 : 1 à 2 connaissances après un mois avant la story
    expect(localReputation(s, p.id, settlementIdOf(s, p.homeId)).known).toBeGreaterThanOrEqual(8);
  }, 60_000);
});
