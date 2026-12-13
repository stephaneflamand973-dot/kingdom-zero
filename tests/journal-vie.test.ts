// Cycle du 13/12/2026, limite connue de la story 021 (design/gdd/quetes-en-cartes.md § v1.6, risques) : le journal
// « Ma vie » listait chaque louange du lundi et chaque prime de contremaître, un tiers de ses lignes. Il les regroupe
// désormais en une ligne par patron et par affaire, avec le nombre de semaines, la date de la première et, pour les
// primes, leur total. Les louanges qui sont des nouvelles (première bonne semaine, retour après un avertissement)
// gardent leur ligne. Le journal du moteur ne change pas : c'est l'affichage qui regroupe.
import { describe, expect, it } from 'vitest';
import { createWorld, player, logEvent, lifeJournal, allBusinesses, fullName, formatDate, MIN_PER_DAY } from '../src/engine';
import type { Business, Character, GameState } from '../src/engine';

interface Scene { s: GameState; p: Character; boss: Character; shop: Business }

function scene(): Scene {
  const s = createWorld(42, { firstName: 'Aélis', lastName: 'Garnier', sex: 'F', age: 22, perks: [] });
  const shop = allBusinesses(s).find(b => b.ownerId && !s.characters[b.ownerId].isPlayer)!;
  return { s, p: player(s), boss: s.characters[shop.ownerId!], shop };
}

/** Une semaine plus tard, puis la louange du lundi (week : rang de la bonne semaine ; after : avertissements). */
function praise(sc: Scene, week: number, after = 0, shop = sc.shop) {
  sc.s.time += 7 * MIN_PER_DAY;
  return logEvent(sc.s, { type: 'work_praise', actorId: sc.p.id, targetId: shop.ownerId ?? undefined, businessId: shop.id, importance: 2, data: { week, after },
    text: `${fullName(sc.s.characters[shop.ownerId!])} se dit satisfaite du travail d’${fullName(sc.p)} au ${shop.name}.` });
}

function prime(sc: Scene, amount: number) {
  return logEvent(sc.s, { type: 'dividend', actorId: sc.p.id, businessId: sc.shop.id, importance: 2, data: { amount },
    text: `Prime de contremaître : ${amount} d sur les bénéfices du ${sc.shop.name}.` });
}

function other(sc: Scene, text: string) {
  sc.s.time += 60;
  return logEvent(sc.s, { type: 'gift', actorId: sc.p.id, targetId: sc.boss.id, importance: 2, text });
}

const day = (t: number): string => formatDate(t).split(' ').slice(1).join(' ');

describe('Le journal « Ma vie » regroupe la routine', () => {
  it('les louanges ordinaires d’une même place tiennent en une ligne, la plus récente, avec leur nombre et leur début', () => {
    const sc = scene();
    praise(sc, 1);
    const first = praise(sc, 2);
    praise(sc, 3); other(sc, 'Un cadeau.'); praise(sc, 4);
    const last = praise(sc, 5);
    const rows = lifeJournal(sc.s);
    const routine = rows.filter(r => r.e.type === 'work_praise' && r.e.data?.week !== 1);
    expect(routine).toHaveLength(1);
    expect(routine[0].e.id).toBe(last.id);
    expect(routine[0].note).toBe(`4 semaines, depuis le ${day(first.time)}`);
  });

  it('la première bonne semaine et le retour après un avertissement gardent leur ligne', () => {
    const sc = scene();
    const a = praise(sc, 1); praise(sc, 2); praise(sc, 3);
    const b = praise(sc, 4, 1); praise(sc, 5);
    const ids = lifeJournal(sc.s).map(r => r.e.id);
    expect(ids).toContain(a.id);
    expect(ids).toContain(b.id);
    expect(lifeJournal(sc.s).filter(r => r.e.type === 'work_praise')).toHaveLength(3);
  });

  it('les primes se regroupent avec leur total', () => {
    const sc = scene();
    praise(sc, 7); const p1 = prime(sc, 4);
    praise(sc, 8); prime(sc, 7);
    praise(sc, 9); const p3 = prime(sc, 5);
    const rows = lifeJournal(sc.s).filter(r => r.e.type === 'dividend');
    expect(rows).toHaveLength(1);
    expect(rows[0].e.id).toBe(p3.id);
    expect(rows[0].note).toBe(`3 primes, 16 d en tout, depuis le ${day(p1.time)}`);
  });

  it('deux places, deux lignes ; une ligne seule n’a pas de compte', () => {
    const sc = scene();
    const other2 = allBusinesses(sc.s).find(b => b.ownerId && b.id !== sc.shop.id && !sc.s.characters[b.ownerId].isPlayer)!;
    praise(sc, 3); praise(sc, 4); praise(sc, 3, 0, other2);
    const rows = lifeJournal(sc.s).filter(r => r.e.type === 'work_praise');
    expect(rows).toHaveLength(2);
    expect(rows.find(r => r.e.businessId === other2.id)!.note).toBeUndefined();
  });

  it('les autres faits restent tous, du plus récent au plus ancien, et le journal du moteur ne change pas', () => {
    const sc = scene();
    const g1 = other(sc, 'Un.'); praise(sc, 2); praise(sc, 3); const g2 = other(sc, 'Deux.');
    const n = sc.s.events.length;
    const rows = lifeJournal(sc.s);
    expect(rows[0].e.id).toBe(g2.id);
    expect(rows.map(r => r.e.id)).toContain(g1.id);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].e.time).toBeGreaterThanOrEqual(rows[i].e.time);
    expect(sc.s.events.length).toBe(n);
  });

  it('le journal garde au plus 80 lignes', () => {
    const sc = scene();
    for (let i = 0; i < 120; i++) other(sc, `Fait ${i}.`);
    const rows = lifeJournal(sc.s);
    expect(rows).toHaveLength(80);
    expect(rows[0].e.text).toBe('Fait 119.');
  });

  it('patronne, la joueuse voit les louanges de chaque ouvrier regroupées, une ligne par ouvrier', () => {
    const sc = scene();
    const [w1, w2] = Object.values(sc.s.characters).filter(c => c.alive && !c.isPlayer && c.id !== sc.boss.id).slice(0, 2);
    for (let i = 3; i < 7; i++) {
      sc.s.time += 7 * MIN_PER_DAY;
      for (const w of [w1, w2]) logEvent(sc.s, { type: 'work_praise', actorId: w.id, targetId: sc.p.id, businessId: sc.shop.id, importance: 2, data: { week: i, after: 0 },
        text: `${fullName(sc.p)} se dit satisfaite du travail de ${fullName(w)} au ${sc.shop.name}.` });
    }
    const rows = lifeJournal(sc.s).filter(r => r.e.type === 'work_praise');
    expect(rows.map(r => r.e.actorId).sort()).toEqual([w1.id, w2.id].sort());
    expect(rows.every(r => r.note?.startsWith('4 semaines'))).toBe(true);
  });

  it('les louanges d’un autre habitant ne sont pas dans « Ma vie »', () => {
    const sc = scene();
    logEvent(sc.s, { type: 'work_praise', actorId: sc.boss.id, businessId: sc.shop.id, importance: 2, data: { week: 3, after: 0 }, text: 'Autre.' });
    expect(lifeJournal(sc.s).some(r => r.e.text === 'Autre.')).toBe(false);
  });
});
