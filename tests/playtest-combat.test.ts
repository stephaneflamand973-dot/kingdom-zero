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

describe('Accords au féminin (C39)', () => {
  it('une femme engagée comme homme d’armes « te suit » au féminin', async () => {
    const { hireManAtArms, recruitsHere } = await import('../src/engine');
    for (const seed of [1234, 2024, 42, 5, 7, 99]) {
      const s = createWorld(seed);
      const p = s.characters[s.playerId];
      p.money = 500; // de quoi payer la prime, pour le seul besoin du test
      // on place le joueur là où se trouve une femme prête à s'engager
      const w = Object.values(s.characters).find(c => {
        if (c.sex !== 'F' || !c.alive) return false;
        p.locationId = c.locationId;
        return recruitsHere(s).some(x => x.id === c.id);
      });
      if (!w) continue;
      const r = hireManAtArms(s, w.id);
      expect(r.ok).toBe(true);
      expect(r.message).toMatch(/Elle te suit/);
      return;
    }
    throw new Error('aucune recrue féminine trouvée');
  });
});

describe('Pilote automatique et tournoi (C40)', () => {
  it('« Vivre une semaine » s’arrête au matin d’un tournoi de ta localité, et repart ensuite', async () => {
    const { liveDays, upcomingTourney, tourneyOpen, toDate } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    let t = upcomingTourney(s);
    for (let i = 0; i < 30 && !t; i++) { liveDays(s, 7); t = upcomingTourney(s); }
    expect(t).toBeDefined();
    p.money = Math.max(p.money, 50); // de quoi s'inscrire
    p.locationId = s.settlements[t!.settlementId].squareId; // le joueur attend le tournoi sur place
    let r = liveDays(s, 7);
    for (let i = 0; i < 6 && !/lices du tournoi/.test(r.message); i++) { p.locationId = s.settlements[t!.settlementId].squareId; r = liveDays(s, 7); }
    expect(r.message).toMatch(/lices du tournoi/);
    expect(toDate(s.time).hour).toBe(8);
    expect(tourneyOpen(s, t!)).toBe(true);
    // relancé à 8 h pile, le pilote ne s'arrête pas aussitôt : il repart
    const r2 = liveDays(s, 1);
    expect(r2.message).not.toMatch(/lices du tournoi/);
    expect(r2.minutes).toBeGreaterThan(60);
  });
});

describe('Mariage et logement (C52)', () => {
  it('le joueur qui loue une chambre et épouse une personne logée la rend, le dit, et garde un toit pour l’objectif', async () => {
    const { proposeMarriage, rentProperty, getRelation, kin } = await import('../src/engine');
    const { goals } = await import('../src/ui/HelpModal');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.money = 500;
    const room = s.properties.find(pr => !pr.tenantId && pr.ownerId !== p.id)!;
    p.locationId = room.locationId;
    expect(rentProperty(s, room.id).ok).toBe(true);
    const n = Object.values(s.characters).find(c => c.alive && !c.isPlayer && !c.spouseId && c.age >= 18 && !kin(s, p, c)
      && s.locations[c.homeId]?.kind !== 'square')!;
    p.locationId = n.locationId;
    const r = getRelation(s, n.id, p.id); r.romance = 80; r.affinity = 60; r.trust = 50;
    const res = proposeMarriage(s, n.id);
    expect(res.message).toMatch(/accepte/);
    expect(res.message).toMatch(/Tu rends/);
    expect(room.tenantId).toBeUndefined();
    expect(goals(s).find(g => g.label.startsWith('Dormir'))!.done).toBe(true);
  });
});
