// Playtest du 13 décembre, C2 : « Il est en ce moment à Halle du Marché » — l'article manquait devant les noms de
// lieux, d'établissements et de routes, partout dans le jeu. Grammaire : src/engine/grammaire.ts.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, recordIOU, ensureRelation, dailyAffairs, chooseAffair,
  moveTo, buy, wait, aLieu, deLieu, leLieu, LeLieu, accord, formeDuNom,
} from '../src/engine';
import type { GameState } from '../src/engine';

describe('C2 : les articles devant les noms', () => {
  it.each([
    // nom, « à … », « de … », dans la phrase, en début de phrase
    ['Halle du Marché', 'à la Halle du Marché', 'de la Halle du Marché', 'la Halle du Marché', 'La Halle du Marché'],
    ['Fournil de Perrine', 'au Fournil de Perrine', 'du Fournil de Perrine', 'le Fournil de Perrine', 'Le Fournil de Perrine'],
    ['Auberge du Sanglier Gris', 'à l’Auberge du Sanglier Gris', 'de l’Auberge du Sanglier Gris', 'l’Auberge du Sanglier Gris', 'L’Auberge du Sanglier Gris'],
    ['Hostellerie du Lion d’Or', 'à l’Hostellerie du Lion d’Or', 'de l’Hostellerie du Lion d’Or', 'l’Hostellerie du Lion d’Or', 'L’Hostellerie du Lion d’Or'],
    ['Hutte de rondins', 'à la Hutte de rondins', 'de la Hutte de rondins', 'la Hutte de rondins', 'La Hutte de rondins'],
    ['Essarts', 'aux Essarts', 'des Essarts', 'les Essarts', 'Les Essarts'],
    ['Le Chêne Creux', 'au Chêne Creux', 'du Chêne Creux', 'le Chêne Creux', 'Le Chêne Creux'],
    ['Les Loups de la Combe', 'aux Loups de la Combe', 'des Loups de la Combe', 'les Loups de la Combe', 'Les Loups de la Combe'],
    ['Grand Chemin', 'au Grand Chemin', 'du Grand Chemin', 'le Grand Chemin', 'Le Grand Chemin'],
    ['Valcendre', 'à Valcendre', 'de Valcendre', 'Valcendre', 'Valcendre'],
    ['Port-Morin', 'à Port-Morin', 'de Port-Morin', 'Port-Morin', 'Port-Morin'],
  ])('%s', (name, a, de, le, Le) => {
    expect([aLieu(name), deLieu(name), leLieu(name), LeLieu(name)]).toEqual([a, de, le, Le]);
  });

  it('accorde un participe avec le nom (« la Halle du Marché est fermée »)', () => {
    expect(['Halle du Marché', 'Fournil de Perrine', 'Essarts', 'Terrasses', 'Valcendre'].map(n => `fermé${accord(n)}`))
      .toEqual(['fermée', 'fermé', 'fermés', 'fermées', 'fermé']);
  });

  it('connaît chaque nom commun du monde : seuls les noms de localités restent sans article', () => {
    const s = createWorld(42);
    const proper = new Set([...Object.values(s.settlements).map(x => x.name), 'Château-Bas']);
    const names = [
      ...Object.values(s.locations).map(l => l.name),
      ...Object.values(s.businesses).map(b => b.name),
      ...Object.values(s.orgs).map(o => o.name),
    ];
    const missing = [...new Set(names)].filter(n => !proper.has(n) && formeDuNom(n).article === '');
    expect(missing).toEqual([]);
  });
});

/** Le joueur, nourri et reposé, attend sur place jusqu'à l'heure dite. */
function waitUntilHour(s: GameState, hour: number): void {
  const p = player(s);
  while (toDate(s.time).hour !== hour) { p.needs.hunger = 0; p.needs.energy = 100; wait(s, 30); }
}

describe('C2 : les messages du jeu disent l’article', () => {
  it('« Tu achètes … au Fournil de Perrine »', () => {
    const s = createWorld(1);
    const p = player(s);
    p.money = 50;
    expect(moveTo(s, 'bakery').ok).toBe(true);
    waitUntilHour(s, 10);
    const r = buy(s, 'b_bakery', 'bread', 1);
    expect(r.ok, r.message).toBe(true);
    expect(r.message).toContain('au Fournil de Perrine');
  });

  it('« La Halle du Marché est fermée » le soir', () => {
    const s = createWorld(1);
    player(s).money = 50;
    expect(moveTo(s, 'market').ok).toBe(true);
    waitUntilHour(s, 21);
    const r = buy(s, 'b_market', 'bread', 1);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('La Halle du Marché est fermée');
  });

  it('l’affaire dit où est le débiteur : « en ce moment à la Halle du Marché »', () => {
    const s = createWorld(42);
    const p = player(s);
    const sid = settlementIdOf(s, p.locationId);
    const [lender, borrower] = residents(s, sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && !c.traits.includes('colerique'));
    for (const l of s.loans) l.status = 'repaid';
    const loan = recordIOU(s, lender, borrower, 20, 'pour un prêt')!;
    loan.missed = 1;
    loan.nextDueDay = toDate(s.time).day + 6;
    const r0 = ensureRelation(s, lender.id, p.id); r0.affinity = 20; r0.trust = 15;
    p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
    lender.locationId = p.locationId;
    dailyAffairs(s);
    borrower.locationId = 'market';
    const r = chooseAffair(s, s.affairs![0].id, 'mandat');
    expect(r.ok, r.message).toBe(true);
    expect(r.message).toContain('en ce moment à la Halle du Marché');
  });
});
