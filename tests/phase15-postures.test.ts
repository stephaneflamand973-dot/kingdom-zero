// Phase 15 — les PNJ choisissent leur posture en lice.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, createWorld, encounterAction, enterTourney, MIN_PER_DAY, npcStance, P, stanceTendency, toDate, transferMoney,
  upcomingTourney, type GameState, type Stance,
} from '../src/engine';

function rest(s: GameState, until: (s: GameState) => boolean) {
  const p = s.characters.player;
  for (let i = 0; i < 24 * 200 && !until(s); i++) { p.needs.hunger = 0; p.needs.energy = 100; advanceTime(s, 60); }
}

describe('Postures des PNJ', () => {
  it('le tempérament oriente la posture : le coléreux frappe fort, le prudent se couvre, le mené se découvre', () => {
    const s = createWorld(1540);
    const c = Object.values(s.characters).find(x => !x.isPlayer)!;
    const count = (behind: number, traits: string[]) => {
      c.traits = traits as never;
      const n: Record<Stance, number> = { fight: 0, strike: 0, guard: 0, feint: 0 };
      for (let i = 0; i < 2000; i++) n[npcStance(s, c, behind)]++;
      return n;
    };
    const calm = count(0, []), hot = count(0, ['colerique']), wary = count(0, ['prudent']);
    expect(hot.strike).toBeGreaterThan(calm.strike * 1.5);
    expect(wary.guard).toBeGreaterThan(calm.guard * 1.5);
    const behind = count(20, []), ahead = count(-20, []);
    expect(behind.strike).toBeGreaterThan(calm.strike);
    expect(ahead.guard).toBeGreaterThan(calm.guard);
    for (const k of ['fight', 'strike', 'guard', 'feint'] as Stance[]) expect(calm[k]).toBeGreaterThan(0); // jamais tout à fait prévisible
    c.traits = ['colerique'] as never;
    expect(stanceTendency(c)).toMatch(/coup puissant/);
  });

  it('en lice, l’adversaire du joueur montre sa posture', () => {
    const s = createWorld(1541);
    const p = s.characters.player;
    rest(s, x => !!upcomingTourney(x));
    const t = upcomingTourney(s)!;
    rest(s, x => toDate(x.time).day === t.day && toDate(x.time).hour === 9);
    p.locationId = s.settlements[t.settlementId].squareId;
    p.skills.combat = 60; p.health = 100;
    if (p.money < 20) transferMoney(s, P.b(s.settlements[t.settlementId].manorId), P.c(p.id), 20);
    expect(enterTourney(s).ok).toBe(true);
    const seen: string[] = [];
    let n = 0;
    // le message de chaque tour compte aussi : le dernier tour clôt l'assaut et emporte son journal
    while (s.encounter && n++ < 200) { const r = encounterAction(s, 'guard'); seen.push(r.message, ...(s.encounter?.log ?? [])); }
    expect(t.status).toBe('done');
    expect(seen.join(' ') + s.events.slice(-30).map(e => e.text).join(' ')).toMatch(/se met en garde|arme un coup puissant|tente une feinte|feinte/);
    void MIN_PER_DAY;
  });
});
