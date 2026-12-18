/**
 * « Ma vie » tutoie le joueur (playtest du 18 décembre, C1) : le journal de sa vie ne le nomme plus à la troisième
 * personne (« Aélis Garnier porte du bois à… », « …emprunte 40 d à Aélis Garnier »), comme le font déjà la maladie,
 * la mort, le tournoi ou le service (C85). La chronique de la famille, qui traverse les générations, garde la
 * troisième personne.
 */
import { describe, expect, it } from 'vitest';
import {
  createWorld, liveDays, encounterAction, openChapter, chooseStory, pendingAffairCard, chooseAffair, fullName,
  player, createLoan, repay, defaultLoan, recordIOU,
} from '../src/engine';
import type { Character, GameState, WorldEvent } from '../src/engine';

/** Les faits que la chronique de la famille recopie tels quels : ils gardent la troisième personne. */
const CHRONICLED = new Set(['wedding', 'birth', 'title', 'founding', 'sale', 'inheritance', 'succession', 'death', 'arrest', 'jail']);

/** Les faits du joueur qui le nomment encore, hors chronique. */
function named(s: GameState, evs: WorldEvent[]): string[] {
  const p = player(s);
  return evs.filter(e => (e.actorId === p.id || e.targetId === p.id) && !CHRONICLED.has(e.type) && e.text.includes(fullName(p)))
    .map(e => `${e.type} : ${e.text}`);
}

/** Vingt-six semaines au pilote, en répondant aux chapitres et aux affaires (options tour à tour). */
function liveHalfYear(s: GameState): WorldEvent[] {
  const seen = new Map<string, WorldEvent>();
  let n = 0;
  for (let w = 0; w < 26 && !s.gameOver; w++) {
    liveDays(s, 7);
    for (let i = 0; i < 50 && s.encounter; i++) encounterAction(s, i < 2 ? 'pay' : 'surrender');
    const ch = openChapter(s); if (ch?.options?.length) chooseStory(s, (ch.options.find(o => !o.disabled) ?? ch.options[0]).id);
    for (let k = 0; k < 6; k++) { const c = pendingAffairCard(s); if (!c) break; const o = c.options.filter(x => !x.disabled); chooseAffair(s, c.affairId, o[n++ % o.length].id); }
    for (const e of s.events) seen.set(e.id, e);
  }
  return [...seen.values()];
}

describe('« Ma vie » tutoie le joueur', () => {
  it('six mois de vie d’une joueuse ne la nomment jamais à la troisième personne', () => {
    const s = createWorld(42, { firstName: 'Aélis', lastName: 'Garnier', sex: 'F', age: 22, perks: [] });
    expect(named(s, liveHalfYear(s))).toEqual([]);
  });

  it('six mois de vie d’un joueur ne le nomment jamais à la troisième personne', () => {
    const s = createWorld(7, { firstName: 'Aymeric', lastName: 'Garnier', sex: 'M', age: 22, perks: [] });
    expect(named(s, liveHalfYear(s))).toEqual([]);
  });

  it('un prêt du joueur se raconte à la deuxième personne, de l’emprunt au défaut', () => {
    const s = createWorld(42);
    const p = player(s);
    const other = Object.values(s.characters).find(c => c.alive && !c.isPlayer && c.age >= 20) as Character;
    other.money = 500; p.money = 500;
    const terms = (amount: number, totalDue: number) => ({ ok: true, amount, totalDue, installment: totalDue / 4, weeklyRate: 0.05, weeks: 4 }) as Parameters<typeof createLoan>[3];
    const lent = createLoan(s, p, other, terms(40, 48), 'pour voir');
    const borrowed = createLoan(s, other, p, terms(30, 36), 'pour voir');
    expect(lent && borrowed).toBeTruthy();
    repay(s, borrowed!, 36);
    defaultLoan(s, lent!, 'échéances impayées');
    recordIOU(s, other, p, 12, 'pour un service');
    const evs = s.events.filter(e => e.actorId === p.id || e.targetId === p.id);
    expect(named(s, evs)).toEqual([]);
    expect(evs.map(e => e.text)).toEqual(expect.arrayContaining([
      expect.stringMatching(/ t’emprunte 40 d \(/),
      expect.stringMatching(/^Tu empruntes 30 d à /),
      expect.stringMatching(/^Tu as remboursé ta dette envers .+ \(36 d\)\.$/),
      expect.stringMatching(/ fait défaut sur sa dette envers toi \(échéances impayées\)/),
      expect.stringMatching(/^Tu reconnais devoir 12 d à /),
    ]));
  });
});
