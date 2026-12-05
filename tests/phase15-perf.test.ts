// Phase 15 — index des défauts de paiement : même réponse qu'un parcours complet, mis à jour à chaque événement.
import { describe, expect, it } from 'vitest';
import { createWorld, knownBadDebtor, learnEvent, logEvent } from '../src/engine';

describe('Mauvais payeurs connus', () => {
  it('un défaut se sait dès qu’il est appris, pas avant ; l’index suit les nouveaux événements', () => {
    const s = createWorld(1550);
    const [a, b, c] = Object.values(s.characters).filter(x => !x.isPlayer && x.alive);
    expect(knownBadDebtor(s, a, b.id)).toBe(false);
    const e = logEvent(s, { type: 'default', actorId: b.id, targetId: c.id, locationId: b.locationId, importance: 3, text: 'défaut' } as never);
    expect(knownBadDebtor(s, a, b.id)).toBe(false); // a ne le sait pas encore
    learnEvent(s, a.id, e.id);
    expect(knownBadDebtor(s, a, b.id)).toBe(true);
    expect(knownBadDebtor(s, a, c.id)).toBe(false); // le créancier n'est pas un mauvais payeur
    // un autre événement ne fait pas d'un innocent un mauvais payeur
    const e2 = logEvent(s, { type: 'theft', actorId: c.id, locationId: c.locationId, importance: 3, text: 'vol' } as never);
    learnEvent(s, a.id, e2.id);
    expect(knownBadDebtor(s, a, c.id)).toBe(false);
    const e3 = logEvent(s, { type: 'default', actorId: c.id, targetId: b.id, locationId: c.locationId, importance: 3, text: 'défaut' } as never);
    learnEvent(s, a.id, e3.id);
    expect(knownBadDebtor(s, a, c.id)).toBe(true);
  });
});
