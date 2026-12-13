// Playtest du 13 décembre 2026 (C3) : les nouvelles du monde s'accordaient toutes au masculin
// (« Ermengarde Vasseur est mort de vieillesse », « Agnès Corbin et Perrine Fournier sont devenus amis »).
import { describe, expect, it } from 'vitest';
import { createWorld, ensureRelation, killCharacter, player, residents, settlementIdOf, socialHour } from '../src/engine';
import type { Character, GameState, WorldEvent } from '../src/engine';

/** Trois habitants adultes de la localité du joueur. */
function neighbours(s: GameState): [Character, Character, Character] {
  const sid = settlementIdOf(s, player(s).locationId);
  const [a, b, c] = residents(s, sid).filter(x => x.alive && !x.isPlayer && x.age >= 16);
  return [a, b, c];
}

const lastOf = (s: GameState, type: WorldEvent['type']): WorldEvent => [...s.events].reverse().find(e => e.type === type)!;

describe('Playtest du 13 décembre (C3) : les nouvelles s’accordent au féminin', () => {
  it('une femme meurt : « est morte de vieillesse », « morte assassinée », « morte tuée par »', () => {
    // Arrange
    const s = createWorld(42);
    const [a, b, c] = neighbours(s);
    a.sex = 'F'; b.sex = 'F'; c.sex = 'F';
    // Act / Assert
    killCharacter(s, a, 'de vieillesse');
    expect(lastOf(s, 'death').text).toMatch(/ est morte de vieillesse, à \d+ ans\.$/);
    expect(a.activity.note).toBe('Morte de vieillesse');
    killCharacter(s, b, 'assassiné');
    expect(lastOf(s, 'death').text).toContain(' est morte assassinée, à ');
    expect(b.activity.note).toBe('Morte assassinée');
    killCharacter(s, c, 'tué par Raoul');
    expect(lastOf(s, 'death').text).toContain(' est morte tuée par Raoul, à ');
  });

  it('un homme meurt : le texte ne change pas', () => {
    const s = createWorld(42);
    const [a] = neighbours(s);
    a.sex = 'M';
    killCharacter(s, a, 'tué par Raoul');
    expect(lastOf(s, 'death').text).toContain(' est mort tué par Raoul, à ');
    expect(a.activity.note).toBe('Mort tué par Raoul');
  });

  it('deux femmes deviennent amies ; une femme et un homme deviennent amis', () => {
    for (const [sa, sb, want] of [['F', 'F', 'sont devenues amies'], ['F', 'M', 'sont devenus amis'], ['M', 'M', 'sont devenus amis']] as const) {
      // Arrange : deux voisins presque amis, une soirée très chaleureuse
      const s = createWorld(42);
      const [a, b] = neighbours(s);
      a.sex = sa; b.sex = sb;
      ensureRelation(s, a.id, b.id).affinity = 29;
      ensureRelation(s, b.id, a.id).affinity = 29;
      // Act
      socialHour(s, [a, b], undefined, 10);
      // Assert
      expect(lastOf(s, 'friendship').text, `${sa}/${sb}`).toContain(want);
    }
  });
});
