// Story 027 (production/epics/kingdom-zero/story-027-village-qui-change.md) : un village qui change sans toi.
// L'occasion fait le larron : un artisan qui a économisé de quoi bâtir l'atelier de son métier veut son propre
// commerce, et le fonde là où son métier manque. Fiche : design/gdd/village-qui-change.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, npcs, businessesIn, settlementIdOf, ownedBusinesses, processAmbitions, wouldGoItAlone, saverTarget,
  tradesOf, npcFounding, foundingCost, SAVER, allBusinesses, inputsMadeIn, businessesForSale,
} from '../src/engine';
import type { Business, Character, GameState } from '../src/engine';

interface Scene { s: GameState; baker: Character; sid: string; bakery: Business }

/** Valcendre (graine 42) au départ : un boulanger salarié, 30 ans, au métier sûr, sans un sou ; ambition « meilleur salaire ». */
function scene(): Scene {
  const s = createWorld(42);
  const baker = npcs(s).find(c => c.profession === 'boulanger' && !ownedBusinesses(s, c).length && c.employerId)!;
  const sid = settlementIdOf(s, baker.homeId);
  const bakery = businessesIn(s, sid).find(b => b.kind === 'bakery')!;
  baker.age = 30; baker.skills.artisanat = 45; baker.money = 0; baker.traits = baker.traits.filter(t => t !== 'ambitieux');
  baker.ambition = { kind: 'meilleur_salaire', since: s.time };
  return { s, baker, sid, bakery };
}

/** Donne au boulanger exactement la somme visée, en la prenant à l'intendance (l'argent ne se crée pas). */
function save(s: GameState, c: Character, amount: number): void {
  const manor = allBusinesses(s).find(b => b.kind === 'manor')!;
  manor.treasury -= amount; c.money += amount;
}

describe('l’envie de se mettre à son compte', () => {
  it('vient à un artisan qui a de quoi bâtir l’atelier de son métier', () => {
    const { s, baker } = scene();
    expect(tradesOf(baker)).toEqual(['bakery']);
    const target = saverTarget(baker)!;
    expect(target).toBe(foundingCost(baker, 'bakery')! + SAVER.cushion);
    save(s, baker, target - 1);
    expect(wouldGoItAlone(s, baker)).toBe(false);
    save(s, baker, 1);
    expect(wouldGoItAlone(s, baker)).toBe(true);
    // pas de pénurie de pain : il garde son envie sans fonder
    processAmbitions(s);
    expect(baker.ambition).toMatchObject({ kind: 'ouvrir_commerce', saved: true, target });
  });

  it('ne vient ni au seigneur, ni au trop jeune, ni au propriétaire, ni à qui ne sait pas le métier', () => {
    const { s, baker } = scene();
    save(s, baker, 2000);
    const young = { ...baker, age: SAVER.minAge - 1 };
    const old = { ...baker, age: SAVER.maxAge + 1 };
    const clumsy = { ...baker, skills: { ...baker.skills, artisanat: SAVER.minSkill - 1 } };
    const lord = { ...baker, profession: 'seigneur' as const };
    for (const c of [young, old, clumsy, lord]) expect(wouldGoItAlone(s, c)).toBe(false);
    const owner = npcs(s).find(c => ownedBusinesses(s, c).some(b => b.kind === 'bakery'))!;
    owner.money = 5000;
    expect(wouldGoItAlone(s, owner)).toBe(false);
  });

  it('s’éteint quand il dépense ses économies', () => {
    const { s, baker } = scene();
    const target = saverTarget(baker)!;
    baker.ambition = { kind: 'ouvrir_commerce', target, since: s.time, saved: true };
    save(s, baker, Math.ceil(target * SAVER.giveUp));
    processAmbitions(s);
    expect(baker.ambition.kind).toBe('ouvrir_commerce');
    baker.money = Math.ceil(target * SAVER.giveUp) - 1;
    processAmbitions(s);
    expect(baker.ambition.kind).not.toBe('ouvrir_commerce');
  });
});

describe('la fondation', () => {
  it('a lieu quand le pain manque au village : le boulanger ouvre son fournil', () => {
    const { s, baker, sid } = scene();
    for (const b of businessesIn(s, sid)) b.stock.bread = 0;
    save(s, baker, saverTarget(baker)!);
    const before = businessesIn(s, sid).filter(b => b.kind === 'bakery').length;
    processAmbitions(s);
    const mine = ownedBusinesses(s, baker);
    expect(mine.map(b => b.kind)).toEqual(['bakery']);
    expect(businessesIn(s, sid).filter(b => b.kind === 'bakery').length).toBe(before + 1);
    expect(baker.employerId).toBe(mine[0].id);
    expect(s.events.some(e => e.type === 'founding' && e.actorId === baker.id)).toBe(true);
  });

  it('se fait dans son métier seulement, même si une autre marchandise manque davantage', () => {
    const { s, baker, sid } = scene();
    for (const b of businessesIn(s, sid)) { b.stock.tools = 0; b.stock.ale = 0; }
    save(s, baker, saverTarget(baker)!);
    baker.ambition = { kind: 'ouvrir_commerce', target: saverTarget(baker), since: s.time, saved: true };
    expect(npcFounding(s, baker)).toBeUndefined();
    expect(ownedBusinesses(s, baker)).toEqual([]);
  });

  it('n’a pas lieu là où les matières premières ne se produisent pas : pas de forge sans mine', () => {
    const { s } = scene();
    const noMine = s.settlementOrder.find(id => !businessesIn(s, id).some(b => b.kind === 'mine'))!;
    const withMine = s.settlementOrder.find(id => businessesIn(s, id).some(b => b.kind === 'mine'))!;
    expect(inputsMadeIn(s, 'forge', noMine)).toBe(false);
    expect(inputsMadeIn(s, 'forge', withMine)).toBe(true);
    expect(inputsMadeIn(s, 'bakery', noMine)).toBe(true);
    const smith = npcs(s).find(c => c.profession === 'forgeron' && !ownedBusinesses(s, c).length)
      ?? npcs(s).find(c => c.profession === 'boulanger' && !ownedBusinesses(s, c).length)!;
    smith.profession = 'forgeron'; smith.age = 30; smith.skills.artisanat = 45;
    smith.homeId = businessesIn(s, noMine)[0].locationId;
    for (const b of businessesIn(s, noMine)) b.stock.tools = 0;
    save(s, smith, 1000);
    smith.ambition = { kind: 'ouvrir_commerce', target: saverTarget(smith), since: s.time, saved: true };
    expect(npcFounding(s, smith)).toBeUndefined();
  });

  it('reste possible pour l’ambitieux d’avant, dans n’importe quel métier', () => {
    const { s, baker, sid } = scene();
    for (const b of businessesIn(s, sid)) b.stock.tools = 0;
    save(s, baker, 800);
    baker.ambition = { kind: 'ouvrir_commerce', target: 350, since: s.time };
    const b = npcFounding(s, baker);
    expect(b).toBeDefined();
  });
});

describe('le rachat', () => {
  /** Le vieux maître du fournil et celui d'une affaire d'un autre métier ont 62 ans : leurs affaires sont à vendre. */
  function forSale(): Scene & { woodlot: Business } {
    const sc = scene();
    const { s, bakery, sid } = sc;
    const woodlot = businessesIn(s, sid).find(b => b.kind === 'woodlot' || b.kind === 'farm')!;
    for (const b of [bakery, woodlot]) s.characters[b.ownerId!].age = 62;
    return { ...sc, woodlot };
  }
  const priceOf = (s: GameState, b: Business, c: Character): number => businessesForSale(s, c).find(o => o.b.id === b.id)!.price;

  it('l’artisan rachète le fournil du vieux maître avec ses économies', () => {
    const { s, baker, bakery } = forSale();
    save(s, baker, Math.max(priceOf(s, bakery, baker), saverTarget(baker)!));
    processAmbitions(s);
    expect(bakery.ownerId).toBe(baker.id);
  });

  it('ne rachète pas l’affaire d’un autre métier, même moins chère', () => {
    const { s, baker, bakery, woodlot } = forSale();
    const owner = bakery.ownerId;
    const cheap = priceOf(s, woodlot, baker);
    save(s, baker, Math.max(cheap, saverTarget(baker)!));
    if (priceOf(s, bakery, baker) > baker.money) {
      processAmbitions(s);
      expect(woodlot.ownerId).not.toBe(baker.id);
      expect(bakery.ownerId).toBe(owner);
    } else {
      processAmbitions(s);
      expect(woodlot.ownerId).not.toBe(baker.id);
    }
  });

  it('n’emprunte pas pour racheter', () => {
    const { s, baker, bakery } = forSale();
    const price = priceOf(s, bakery, baker);
    save(s, baker, Math.max(saverTarget(baker)!, Math.ceil(price * 0.8)));
    if (baker.money >= price) return; // le fournil coûte moins que la somme visée : rien à vérifier ici
    const loans = s.loans.length;
    processAmbitions(s);
    expect(bakery.ownerId).not.toBe(baker.id);
    expect(s.loans.length).toBe(loans);
  });
});
