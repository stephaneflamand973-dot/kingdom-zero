// Story 015 (production/epics/kingdom-zero/story-015-affaires-pilote-lignee.md) : les affaires, le pilote
// automatique et la lignée.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, recordIOU, ensureRelation, liveDays, dailyAffairs,
  pendingAffairCard, chooseAffair, advanceTime,
} from '../src/engine';
import type { Character, GameState } from '../src/engine';

/** Un matin à Valcendre : une dette entre deux habitants, un créancier qui apprécie le joueur. */
function scene(): { s: GameState; p: Character; lender: Character; borrower: Character } {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  const [lender, borrower] = residents(s, sid).filter(c => c.alive && !c.isPlayer && c.age >= 20);
  for (const l of s.loans) l.status = 'repaid';
  const loan = recordIOU(s, lender, borrower, 20, 'pour un prêt')!;
  loan.missed = 1;
  loan.nextDueDay = toDate(s.time).day + 6;
  const r = ensureRelation(s, lender.id, p.id); r.affinity = 20; r.trust = 15;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return { s, p, lender, borrower };
}

describe('Story 015 : les affaires et le pilote automatique', () => {
  it('« Vivre une semaine » s\'arrête sur une offre qui attend une décision, et le dit', () => {
    // Arrange
    const { s } = scene();
    dailyAffairs(s);
    // Act
    const r = liveDays(s, 7);
    // Assert
    expect(r.message).toContain('Une affaire t’attend');
    expect(r.minutes).toBeLessThan(7 * 1440);
    expect(pendingAffairCard(s)).toBeDefined();
  });

  it('il ne s\'arrête qu\'une fois par jour pour une affaire, et ne tranche jamais à la place du joueur', () => {
    // Arrange : un premier arrêt a déjà eu lieu
    const { s } = scene();
    dailyAffairs(s);
    liveDays(s, 7);
    const day = toDate(s.time).day;
    // Act : on relance sans répondre, jusqu'au lendemain (le pilote peut s'arrêter pour d'autres raisons)
    const stopsSameDay: string[] = [];
    for (let i = 0; i < 10 && toDate(s.time).day === day; i++) {
      const m = liveDays(s, 1).message;
      if (m.includes('Une affaire t’attend') && toDate(s.time).day === day) stopsSameDay.push(m);
    }
    // Assert : pas de second arrêt pour une affaire ce jour-là (le lendemain, un nouvel arrêt est permis),
    // et l'offre n'a pas été tranchée
    expect(stopsSameDay).toEqual([]);
    expect(toDate(s.time).day).toBeGreaterThan(day);
    expect(s.affairs![0].choices).toEqual([]);
  });
});

// Playtest du 18/12/2026, C4 (règle 8 de la fiche, v1.7, accord de Stéphane le 19/12/2026) : une affaire acceptée
// échouait pendant « Vivre une semaine » sans que le joueur ait eu la main. Le pilote s'arrête la veille de l'échéance.
describe('C4 : le pilote s\'arrête la veille de l\'échéance d\'une affaire acceptée', () => {
  /** L'affaire de la scène, acceptée (« Aller réclamer son dû ») : il faut aller trouver le débiteur. */
  function accepted() {
    const sc = scene();
    dailyAffairs(sc.s);
    const a = sc.s.affairs![0];
    chooseAffair(sc.s, a.id, 'mandat');
    return { ...sc, a };
  }

  it('« Vivre une semaine » rend la main avant l\'échéance, une fois, et dit où trouver le débiteur', () => {
    // Arrange
    const { s, a, borrower } = accepted();
    expect(a.step).toBe('recouvrer');
    // Act : le joueur laisse filer les jours sans aller voir le débiteur (d'autres arrêts sont permis)
    let warn: string | undefined, stop: string | undefined, warnedAt = 0;
    for (let i = 0; i < 20 && a.step === 'recouvrer' && !warn; i++) {
      const r = liveDays(s, 7);
      if (r.message.includes('échéance')) { warn = r.message; stop = r.stop; warnedAt = s.time; }
    }
    // Assert : arrêt la veille, l'affaire toujours ouverte, le message nomme le débiteur
    expect(warn).toBeDefined();
    expect(a.step).toBe('recouvrer');
    expect(warnedAt).toBeLessThan(a.deadline);
    expect(a.deadline - warnedAt).toBeLessThanOrEqual(24 * 60);
    expect(warn).toContain(borrower.firstName);
    expect(warn).toContain('en ce moment');
    // la raison de l'arrêt est aussi donnée à part : la notification du téléphone coupe le récit à trois lignes
    expect(stop).toMatch(/^L’échéance de « La dette de /);
    expect(stop).toContain(borrower.firstName);
  });

  it('relancé, le pilote laisse passer l\'échéance : l\'affaire échoue comme avant, sans rien trancher', () => {
    // Arrange : l'avertissement a eu lieu
    const { s, a } = accepted();
    for (let i = 0; i < 20 && a.step === 'recouvrer' && !a.warned; i++) liveDays(s, 7);
    expect(a.warned).toBe(true);
    // Act : on relance sans aller voir le débiteur
    const msgs: string[] = [];
    for (let i = 0; i < 10 && a.step === 'recouvrer'; i++) msgs.push(liveDays(s, 7).message);
    // Assert : pas de second avertissement, l'affaire est manquée, le seul choix reste celui du joueur
    expect(msgs.filter(m => m.includes('échéance'))).toEqual([]);
    expect(a.step).toBe('fin');
    expect(a.outcome?.text).toContain('à temps');
    expect(a.choices).toEqual(['Aller réclamer son dû']);
  });

  it('déjà à moins d\'un jour de l\'échéance, il s\'arrête tout de suite sans dire « 0 min s\'écoule »', () => {
    // Arrange : l'échéance tombe dans dix heures
    const { s, a } = accepted();
    a.deadline = s.time + 600;
    // Act
    const r = liveDays(s, 7);
    // Assert
    expect(r.minutes).toBe(0);
    expect(r.message).toContain('échéance');
    expect(r.message).not.toMatch(/0 min/);
    expect(a.step).toBe('recouvrer');
  });
});

describe('Story 015 : les affaires et la lignée', () => {
  it('à la succession, l\'affaire suit l\'héritier que le donneur connaît, et s\'annule sinon', () => {
    // Arrange : une affaire acceptée, puis le joueur change de personnage
    const { s, lender, borrower } = scene();
    dailyAffairs(s);
    const a = s.affairs![0];
    chooseAffair(s, a.id, 'mandat');
    const sid = settlementIdOf(s, lender.locationId);
    const heir = residents(s, sid).find(c => c.alive && !c.isPlayer && c.id !== lender.id && c.id !== borrower.id && c.age >= 18)!;
    s.characters[s.playerId].isPlayer = false; heir.isPlayer = true; s.playerId = heir.id;
    // Act + Assert : le donneur connaît l'héritier, l'affaire passe à lui
    const r = ensureRelation(s, lender.id, heir.id); r.affinity = 10;
    dailyAffairs(s);
    expect(a.playerId).toBe(heir.id);
    expect(a.step).toBe('recouvrer');
    // un autre héritier qu'il ne connaît pas : l'affaire est annulée sans reproche
    const other = residents(s, sid).find(c => c.alive && !c.isPlayer && c.id !== lender.id && c.id !== borrower.id && c.age >= 18)!;
    delete lender.relations[other.id];
    heir.isPlayer = false; other.isPlayer = true; s.playerId = other.id;
    dailyAffairs(s);
    expect(a.step).toBe('close');
    advanceTime(s, 60);
  });
});
