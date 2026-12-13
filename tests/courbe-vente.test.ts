// Performance du planificateur des marchands : la courbe de vente calculée d'un coup
// donne exactement ce que donnent les ventes simulées une à une.
import { describe, expect, it } from 'vitest';
import { createWorld, advanceTime, netSale, netSaleCurve, simulateSale, qty, ITEM_IDS } from '../src/engine';

describe('Courbe de vente des marchands', () => {
  it('donne pour chaque quantité exactement la recette des ventes simulées une à une, caravanes en route comprises', () => {
    // Arrange : un monde qui a vécu un mois, avec des caravanes en route et des acheteurs entamés
    const s = createWorld(42);
    s.observer = true;
    for (let h = 0; h < 24 * 30 + 9; h++) advanceTime(s, 60);
    let compared = 0;
    for (const to of s.settlementOrder) {
      for (const it of ITEM_IDS) {
        // Act
        const curve = netSaleCurve(s, to, it, 40);
        // Assert : référence indépendante, deux ventes simulées après ce qui est déjà en route
        let ahead = 0;
        for (const cv of s.caravans) if (cv.status !== 'arrived' && !cv.returning && cv.to === to) ahead += qty(cv.cargo, it);
        const before = simulateSale(s, to, it, ahead).revenue;
        for (let n = 0; n <= 40; n++) expect(curve[n]).toBe(simulateSale(s, to, it, ahead + n).revenue - before);
        expect(netSale(s, to, it, 17)).toBe(curve[17]);
        if (curve[40] > 0) compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(10);
  });
});
