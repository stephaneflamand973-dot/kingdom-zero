// Playtest du 5 décembre, douzième boucle : « …de discuter. le brigand au foulard touche… » (C33).
import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/engine';
import { exchange, type Fighter } from '../src/engine/combat';

describe('Récit du combat', () => {
  it('chaque phrase commence par une majuscule, même pour « le brigand au foulard »', () => {
    const s = createWorld(1234);
    const log: string[] = [];
    const a: Fighter[] = [{ id: 'b1', name: 'le brigand au foulard', hp: 100, attack: 8, defense: 5 }];
    const b: Fighter[] = [{ id: 'b2', name: 'le brigand balafré', hp: 100, attack: 8, defense: 5 }];
    for (let i = 0; i < 10; i++) exchange(s, a, b, log);
    expect(log.length).toBeGreaterThan(5);
    for (const l of log) expect(l[0]).toBe(l[0].toUpperCase());
  });
});

describe('Accords au féminin (C39)', () => {
  it('une femme engagée comme homme d’armes « te suit » au féminin', async () => {
    const { hireManAtArms, recruitsHere } = await import('../src/engine');
    for (const seed of [1234, 2024, 42, 5, 7, 99]) {
      const s = createWorld(seed);
      const p = s.characters[s.playerId];
      p.money = 500; // de quoi payer la prime, pour le seul besoin du test
      // on place le joueur là où se trouve une femme prête à s'engager
      const w = Object.values(s.characters).find(c => {
        if (c.sex !== 'F' || !c.alive) return false;
        p.locationId = c.locationId;
        return recruitsHere(s).some(x => x.id === c.id);
      });
      if (!w) continue;
      const r = hireManAtArms(s, w.id);
      expect(r.ok).toBe(true);
      expect(r.message).toMatch(/Elle te suit/);
      return;
    }
    throw new Error('aucune recrue féminine trouvée');
  });
});
