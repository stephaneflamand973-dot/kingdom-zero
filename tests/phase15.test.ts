// Phase 15 — un royaume plus vaste : Bois-Noir, Port-Morin, Clairmarché, les Maisons de Morin et de Clairval,
// et la mise à jour des sauvegardes existantes.
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { describe, expect, it } from 'vitest';
import {
  advanceTime, businessesIn, checkIntegrity, createWorld, deserialize, garrison, itemBalance, MIN_PER_DAY, moneyBalance, orgList,
  residents, roadPath, totalItems, totalMoney, type GameState,
} from '../src/engine';

const NEW = ['boisnoir', 'portmorin', 'clairmarche'];

describe('Un royaume plus vaste', () => {
  it('six localités, cinq routes de plus, quatre maisons nobles', () => {
    const s = createWorld(1500);
    expect(s.settlementOrder).toEqual(['valcendre', 'staubin', 'hautepierre', ...NEW]);
    expect(roadPath(s, 'valcendre', 'boisnoir')!.hours).toBe(4);
    expect(roadPath(s, 'staubin', 'portmorin')!.hours).toBe(4);
    expect(roadPath(s, 'hautepierre', 'clairmarche')!.hours).toBe(5);
    expect(orgList(s, 'house').map(h => h.id).sort()).toEqual(['h_clairval', 'h_delaval', 'h_morin', 'h_roche']);
    expect(s.settlements.portmorin.lordHouseId).toBe('h_morin');
    expect(s.settlements.boisnoir.lordHouseId).toBe('h_morin');
    expect(s.settlements.clairmarche.lordHouseId).toBe('h_clairval');
    expect(garrison(s, s.orgs.h_morin).length + s.orgs.h_morin.members.filter(id => s.orgs.h_morin.roles[id] === 'soldat').length).toBeGreaterThan(0);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('des besoins opposés, mais jamais de pénurie totale : chaque localité a du bois, des champs et un four', () => {
    const s = createWorld(1501);
    for (const sid of NEW) {
      const kinds = businessesIn(s, sid).map(b => b.kind);
      expect(kinds, sid).toContain('woodlot');
      expect(kinds, sid).toContain('farm');
      expect(kinds, sid).toContain('bakery');
      expect(kinds, sid).toContain('market');
    }
    expect(s.settlements.boisnoir.yields.woodlot).toBeGreaterThan(1.5);   // le bois abonde…
    expect(s.settlements.boisnoir.yields.farm).toBeLessThan(0.7);         // … le grain manque
    expect(s.settlements.portmorin.yields.woodlot).toBeLessThan(0.7);     // le port achète son bois
    expect(businessesIn(s, 'clairmarche').filter(b => b.kind === 'bakery').length).toBe(2); // deux fournils rivaux
  });

  it('un an plus tard : personne n’est mort de faim, aucune localité ne déborde, les comptes sont exacts', () => {
    for (const seed of [99, 42]) {
      const s = createWorld(seed);
      s.observer = true;
      const m0 = totalMoney(s), i0 = totalItems(s);
      advanceTime(s, 336 * MIN_PER_DAY);
      expect(s.events.filter(e => e.type === 'death' && e.text.includes('de faim')).length, `monde ${seed}`).toBe(0);
      for (const id of s.settlementOrder) expect(residents(s, id).length, `${id} (monde ${seed})`).toBeLessThanOrEqual(Math.ceil(s.settlements[id].popCap * 1.6));
      expect(checkIntegrity(s)).toEqual([]);
      expect(moneyBalance(m0, s)).toBe(0);
      expect(itemBalance(i0, s, totalItems(s))).toEqual({});
    }
  }, 120000);
});

describe('Mise à jour des sauvegardes (v8 → v9)', () => {
  const text = gunzipSync(Buffer.from(readFileSync(new URL('./fixtures/sauvegarde-v8.gz.b64', import.meta.url), 'utf8'), 'base64')).toString();

  it('une partie de l’ancienne version accueille les trois localités, sans rien perdre et avec des comptes exacts', () => {
    const old = JSON.parse(text) as { version: number; state: GameState };
    expect(old.version).toBe(8);
    expect(old.state.settlementOrder).toEqual(['valcendre', 'staubin', 'hautepierre']);
    // référence au début de la partie : les bilans comptent toutes les entrées et sorties depuis la création du monde
    const L = old.state.ledger;
    const m0 = totalMoney(old.state) - L.externalMoneyIn + L.externalMoneyOut;
    const now0 = totalItems(old.state);
    const i0: Record<string, number> = {};
    for (const it of Object.keys({ ...now0, ...L.produced, ...L.consumed, ...L.externalItemsIn, ...L.removedItems }) as (keyof typeof now0)[]) {
      i0[it] = (now0[it] ?? 0) - (L.produced[it] ?? 0) + (L.consumed[it] ?? 0) - (L.externalItemsIn[it] ?? 0) + (L.removedItems[it] ?? 0);
    }
    const p0 = old.state.characters[old.state.playerId];
    const r = deserialize(text);
    expect(r.error).toBeUndefined();
    const s = r.state!;
    expect(s.version).toBe(9);
    expect(s.settlementOrder).toEqual(['valcendre', 'staubin', 'hautepierre', ...NEW]);
    const p = s.characters[s.playerId];
    expect(p.money).toBe(p0.money);                 // la partie du joueur est intacte
    expect(p.locationId).toBe(p0.locationId);
    expect(s.time).toBe(old.state.time);
    expect(moneyBalance(m0, s)).toBe(0);            // l'argent des nouveaux venus est compté comme entré de l'extérieur
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
    expect(checkIntegrity(s)).toEqual([]);
    // et la partie continue normalement
    for (let d = 0; d < 28; d++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, MIN_PER_DAY); }
    expect(s.gameOver).toBeUndefined();
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
  }, 60000);
});

describe('Garnisons et domesticité', () => {
  it('un soldat en service n’est pas débauché comme domestique', () => {
    const s = createWorld(1510);
    s.observer = true;
    const soldiers = orgList(s, 'house').flatMap(h => h.members.filter(id => h.roles[id] === 'soldat' && s.characters[id]?.profession === 'soldat'));
    advanceTime(s, 120 * MIN_PER_DAY);
    for (const id of soldiers) {
      const c = s.characters[id];
      if (c.alive) expect(c.masterId, c.id).toBeUndefined();
    }
  }, 60000);
});
