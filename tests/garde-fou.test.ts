// Le garde-fou des tests (tests/setup.ts) : avancer une partie terminée fait échouer le test.
import { describe, expect, it } from 'vitest';
import { advanceTime, createWorld, MIN_PER_DAY } from '../src/engine';

describe('Garde-fou', () => {
  it('avancer une partie terminée est signalé ; une partie en cours avance normalement', () => {
    const s = createWorld(1570);
    expect(advanceTime(s, 60)).toBe(1);
    s.gameOver = 'Tu meurs de faim, à 24 ans.';
    expect(() => advanceTime(s, MIN_PER_DAY)).toThrow(/monde est figé/);
    expect(advanceTime(s, 0)).toBe(0); // avancer de zéro minute reste permis
  });
});
