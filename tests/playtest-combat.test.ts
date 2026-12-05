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
