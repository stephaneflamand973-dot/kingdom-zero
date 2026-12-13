// Story 015 (production/epics/kingdom-zero/story-015-affaires-pilote-lignee.md) : les affaires, le pilote
// automatique et la lignée.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, recordIOU, ensureRelation, liveDays, dailyAffairs,
  pendingAffairCard, chooseAffair, advanceTime,
} from '../src/engine';
import type { Character, GameState } from '../src/engine';

/** Un matin à Valcendre : une dette entre deux habitants, un créancier qui apprécie le joueur. */
function scene(): { s: GameState; p: Character; lender: Character; borrower: Character } {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  const [lender, borrower] = residents(s, sid).filter(c => c.alive && !c.isPlayer && c.age >= 20);
  for (const l of s.loans) l.status = 'repaid';
  const loan = recordIOU(s, lender, borrower, 20, 'pour un prêt')!;
  loan.missed = 1;
  loan.nextDueDay = toDate(s.time).day + 6;
  const r = ensureRelation(s, lender.id, p.id); r.affinity = 20; r.trust = 15;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return { s, p, lender, borrower };
}

describe('Story 015 : les affaires et le pilote automatique', () => {
  it('« Vivre une semaine » s\'arrête sur une offre qui attend une décision, et le dit', () => {
    // Arrange
    const { s } = scene();
    dailyAffairs(s);
    // Act
    const r = liveDays(s, 7);
    // Assert
    expect(r.message).toContain('Une affaire t’attend');
    expect(r.minutes).toBeLessThan(7 * 1440);
    expect(pendingAffairCard(s)).toBeDefined();
  });

  it('il ne s\'arrête qu\'une fois par jour pour une affaire, et ne tranche jamais à la place du joueur', () => {
    // Arrange : un premier arrêt a déjà eu lieu
    const { s } = scene();
    dailyAffairs(s);
    liveDays(s, 7);
    const day = toDate(s.time).day;
    // Act : on relance sans répondre, jusqu'au lendemain (le pilote peut s'arrêter pour d'autres raisons)
    const stopsSameDay: string[] = [];
    for (let i = 0; i < 10 && toDate(s.time).day === day; i++) {
      const m = liveDays(s, 1).message;
      if (m.includes('Une affaire t’attend') && toDate(s.time).day === day) stopsSameDay.push(m);
    }
    // Assert : pas de second arrêt pour une affaire ce jour-là (le lendemain, un nouvel arrêt est permis),
    // et l'offre n'a pas été tranchée
    expect(stopsSameDay).toEqual([]);
    expect(toDate(s.time).day).toBeGreaterThan(day);
    expect(s.affairs![0].choices).toEqual([]);
  });
});

describe('Story 015 : les affaires et la lignée', () => {
  it('à la succession, l\'affaire suit l\'héritier que le donneur connaît, et s\'annule sinon', () => {
    // Arrange : une affaire acceptée, puis le joueur change de personnage
    const { s, lender, borrower } = scene();
    dailyAffairs(s);
    const a = s.affairs![0];
    chooseAffair(s, a.id, 'mandat');
    const sid = settlementIdOf(s, lender.locationId);
    const heir = residents(s, sid).find(c => c.alive && !c.isPlayer && c.id !== lender.id && c.id !== borrower.id && c.age >= 18)!;
    s.characters[s.playerId].isPlayer = false; heir.isPlayer = true; s.playerId = heir.id;
    // Act + Assert : le donneur connaît l'héritier, l'affaire passe à lui
    const r = ensureRelation(s, lender.id, heir.id); r.affinity = 10;
    dailyAffairs(s);
    expect(a.playerId).toBe(heir.id);
    expect(a.step).toBe('recouvrer');
    // un autre héritier qu'il ne connaît pas : l'affaire est annulée sans reproche
    const other = residents(s, sid).find(c => c.alive && !c.isPlayer && c.id !== lender.id && c.id !== borrower.id && c.age >= 18)!;
    delete lender.relations[other.id];
    heir.isPlayer = false; other.isPlayer = true; s.playerId = other.id;
    dailyAffairs(s);
    expect(a.step).toBe('close');
    advanceTime(s, 60);
  });
});
