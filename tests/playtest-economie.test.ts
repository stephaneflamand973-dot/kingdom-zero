// Playtest du 5 décembre (C75) : le joueur en pilote automatique vivait en vagabond et thésaurisait
// jusqu'au tiers de la monnaie du royaume ; son train de vie suit désormais sa bourse.
import { describe, expect, it } from 'vitest';
import { createWorld, eat, feastDrink, purchaseOffer, settlementIdOf, toDate } from '../src/engine';
import { AUTO_LIFE, autoLifestyle, lifestyleCost, setLifestyle } from '../src/engine/gear';
import { gradeWage } from '../src/engine/career';

describe('Train de vie à la mesure de la bourse (C75)', () => {
  it('monte avec l’épargne, ne redescend qu’aux trois cinquièmes du seuil', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.money = 100; expect(autoLifestyle(p)).toBeUndefined(); expect(p.lifestyle ?? 'frugal').toBe('frugal');
    p.money = AUTO_LIFE.aise; expect(autoLifestyle(p)).toBe('aise');
    p.money = AUTO_LIFE.aise - 100; expect(autoLifestyle(p)).toBeUndefined(); // 400 ≥ 0,6 × 500
    p.money = 250; expect(autoLifestyle(p)).toBe('modeste');
  });

  it('un train de vie choisi par le joueur n’est jamais changé, et « à la mesure de ta bourse » le rend au pilote', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    setLifestyle(s, 'frugal');
    p.money = 5000;
    expect(autoLifestyle(p)).toBeUndefined();
    expect(lifestyleCost(p)).toBe(0);
    setLifestyle(s, 'auto');
    expect(autoLifestyle(p)).toBe('fastueux');
    // largesses : 2 % par jour de ce qui dépasse le seuil du train fastueux
    expect(lifestyleCost(p)).toBe(32 + Math.floor((5000 - AUTO_LIFE.fastueux) * 0.02));
  });

  it('un contremaître gagne à peu près le double d’un compagnon débutant, pas le triple', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const b = Object.values(s.businesses).find(x => x.kind === 'bakery')!;
    b.wage = 5;
    p.skills.artisanat = 20; const debut = gradeWage(b, p, 'compagnon');
    p.skills.artisanat = 70; const chef = gradeWage(b, p, 'contremaitre');
    expect(chef / debut).toBeGreaterThan(1.8);
    expect(chef / debut).toBeLessThan(2.6);
  });
});

describe('Manger depuis la besace (C76)', () => {
  it('mange l’aliment choisi, pas forcément le pain', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.inventory = { bread: 1, grain: 1 };
    p.needs.hunger = 80;
    const r = eat(s, 'grain');
    expect(r.ok).toBe(true);
    expect(p.inventory.bread).toBe(1);
    expect(p.inventory.grain ?? 0).toBe(0);
    expect(eat(s).message).toMatch(/miche de pain/);
  });
});

describe('Fête de saison quand la bière offerte est bue (C77)', () => {
  it('on se joint une fois à la fête sans chope, pas deux', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const tavern = Object.values(s.businesses).find(b => b.kind === 'tavern' && settlementIdOf(s, b.locationId) === settlementIdOf(s, p.locationId))!;
    p.locationId = tavern.locationId;
    const d = toDate(s.time);
    s.time += Math.max(0, (19 - d.hour) * 60);
    s.festivals.push({ day: toDate(s.time).day, alePaid: 0, name: 'Fête du Printemps', settlementId: settlementIdOf(s, tavern.locationId) });
    const r1 = feastDrink(s);
    expect(r1.ok).toBe(true);
    expect(r1.message).toMatch(/déjà toutes bues/);
    expect(feastDrink(s).ok).toBe(false);
  });
});

describe('Racheter l’affaire de sa patronne (C79)', () => {
  it('ne traite pas sa propre compagnonne d’« inconnue »', () => {
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const b = Object.values(s.businesses).find(x => x.kind === 'bakery' && x.ownerId)!;
    const owner = s.characters[b.ownerId!];
    owner.traits = owner.traits.filter(t => t !== 'ambitieux');
    expect(purchaseOffer(s, b, p).reason).toMatch(/inconnu/);
    p.employerId = b.id;
    expect(purchaseOffer(s, b, p).reason).toMatch(/vraie confiance/);
  });
});
