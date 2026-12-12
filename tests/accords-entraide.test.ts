// Constat ouvert du README (story 001) : « donne une miche de pain à Perrine Fournier, affamé ».
// Le message d'entraide et l'activité d'une affamée s'accordent au féminin.
import { describe, expect, it } from 'vitest';
import { createWorld, modifyRelation, settlementIdOf } from '../src/engine';
import { npcDecide } from '../src/engine/npc';
import type { Character, GameState } from '../src/engine';

/** Une habitante sans le sou ni pain, très affamée, et une amie de la même localité qui a du pain. */
function hungryWoman(s: GameState): { her: Character; friend: Character } {
  const npcs = Object.values(s.characters).filter(c => c.alive && !c.isPlayer && c.age >= 18);
  const her = npcs.find(c => c.sex === 'F')!;
  const friend = npcs.find(c => c.id !== her.id && settlementIdOf(s, c.homeId) === settlementIdOf(s, her.homeId))!;
  her.money = 0; her.inventory = {}; her.needs.hunger = 85; her.employerId = undefined;
  friend.inventory = { bread: 5 }; friend.locationId = her.locationId;
  modifyRelation(s, her.id, friend.id, 60, 60);
  modifyRelation(s, friend.id, her.id, 60, 60);
  return { her, friend };
}

describe('Accords : l’entraide envers une affamée', () => {
  it('le message dit « affamée » quand c’est une femme qui reçoit du pain', () => {
    const s = createWorld(42);
    const { her } = hungryWoman(s);
    // midi : les étals sont ouverts, mais elle n'a pas de quoi payer
    for (let i = 0; i < 20 && !s.events.some(e => e.type === 'help' && e.targetId === her.id); i++) npcDecide(s, her, 12, 1);
    const ev = s.events.find(e => e.type === 'help' && e.targetId === her.id);
    expect(ev, 'aucune aide reçue').toBeDefined();
    expect(ev!.text).toMatch(/, affamée\.$/);
  });
});
