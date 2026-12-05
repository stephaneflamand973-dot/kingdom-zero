// Phase 15 — « Remplir au mieux » : le chargement le plus rentable d'une charrette.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, allBusinesses, bestLoad, MIN_PER_DAY, CARAVAN_CAPACITY, charterQuote, createWorld, P, settlementIdOf, transferMoney, WEIGHT, type ItemId,
} from '../src/engine';

describe('Meilleur chargement', () => {
  it('tient dans la charrette, rapporte au moins autant que le meilleur bien seul, reste dans les stocks', () => {
    let loads = 0, maxMs = 0;
    for (const seed of [11, 12, 13]) {
      const s = createWorld(seed);
      const p = s.characters.player;
      for (let d = 0; d < 10; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
      for (const b of allBusinesses(s)) { const t = Math.max(0, b.treasury - 80); if (t) transferMoney(s, P.b(b.id), P.c(p.id), Math.min(t, 100)); }
      const from = settlementIdOf(s, p.locationId);
      for (const to of s.settlementOrder) {
        if (to === from) continue;
        const q = charterQuote(s, to); if (!q) continue;
        const t0 = performance.now();
        const best = bestLoad(s, to);
        maxMs = Math.max(maxMs, performance.now() - t0);
        if (best.weight) loads++;
        const w = Object.entries(best.order).reduce((t, [it, n]) => t + WEIGHT[it as ItemId] * (n ?? 0), 0);
        expect(w).toBe(best.weight);
        expect(w).toBeLessThanOrEqual(CARAVAN_CAPACITY);
        for (const [it, n] of Object.entries(best.order)) {
          const l = q.lines.find(x => x.item === it);
          expect(l, `${it} vers ${to}`).toBeTruthy();
          expect(n!).toBeLessThanOrEqual(l!.avail);
        }
        // une seule ligne conseillée, limitée au poids, ne fait jamais mieux que le chargement combiné
        const single = Math.max(0, ...q.lines.filter(l => l.advised * l.weight <= CARAVAN_CAPACITY).map(l => l.gain));
        expect(best.gain).toBeGreaterThanOrEqual(single - 1);
      }
    }
    expect(loads).toBeGreaterThanOrEqual(5);
    expect(maxMs).toBeLessThan(250);
    console.log('chargements', loads, 'pire temps', Math.round(maxMs), 'ms');
  });

  it('les biens du joueur déjà chargés prennent leur place', () => {
    const s = createWorld(12);
    const p = s.characters.player;
    for (let d = 0; d < 10; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    for (const b of allBusinesses(s)) { const t = Math.max(0, b.treasury - 80); if (t) transferMoney(s, P.b(b.id), P.c(p.id), Math.min(t, 100)); }
    const from = settlementIdOf(s, s.characters.player.locationId);
    const to = s.settlementOrder.find(x => x !== from && bestLoad(s, x).weight > 0)!;
    const free = bestLoad(s, to);
    const full = bestLoad(s, to, { grain: Math.floor((CARAVAN_CAPACITY - 10) / WEIGHT.grain) });
    expect(full.weight).toBeLessThanOrEqual(10);
    expect(free.weight).toBeGreaterThan(0);
    // la bourse borne les achats
    const poor = bestLoad(s, to, {}, 20);
    expect(poor.cost).toBeLessThanOrEqual(20);
    expect(free.cost).toBeLessThanOrEqual(p.money);
  });
});
