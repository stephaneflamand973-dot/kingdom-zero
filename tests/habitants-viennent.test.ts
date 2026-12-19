// Story 023 (production/epics/kingdom-zero/story-023-habitants-viennent.md) : les habitants viennent te trouver.
// Un ami t'invite à boire, un habitant plus habile te montre un tour de main. Fiche : design/gdd/quetes-en-cartes.md,
// § v1.8.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, checkIntegrity, businessesIn, bornMoment, momentCandidates, momentCard,
  chooseAffair, kin, ensureRelation, fullName, getRelation, qty, askPrice, MIN_PER_DAY, START_OFFSET_MIN, MOMENTS, MOMENT_NAMES,
} from '../src/engine';
import type { Affair, Business, Character, GameState, MomentKind, SkillId } from '../src/engine';

const KINDS = Object.keys(MOMENT_NAMES) as MomentKind[];
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
/** « s’elle », « à le », « de le », « de Odon », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;

interface Scene { s: GameState; p: Character; sid: string; day: number; tavern: Business }

/** Un soir à Valcendre (graine 42), jour 10, 18 h : le joueur libre, 100 d en poche ; l'auberge a de la bière. */
function scene(day = 10, hour = 18): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  s.time = dayStart(day) + hour * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  p.money = 100;
  p.needs.energy = 100; p.needs.hunger = 0; p.needs.social = 40;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  const tavern = businessesIn(s, sid).find(b => b.kind === 'tavern')!;
  tavern.stock.ale = 20;
  // personne ne connaît encore le joueur : chaque test choisit qui l'apprécie
  for (const c of Object.values(s.characters)) if (!c.isPlayer) delete c.relations[p.id];
  return { s, p, sid, day, tavern };
}

/** Seule cette sorte peut naître aujourd'hui : les autres viennent « d'être vues ». */
function only(s: GameState, kind: MomentKind, day: number): void {
  s.momentMemo = { kinds: Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day])), npcs: {}, turns: s.momentMemo?.turns };
}

/** Un habitant adulte qui n'est pas de la famille du joueur, et qui l'apprécie autant qu'on veut. */
function friend(sc: Scene, affinity = 30, i = 0): Character {
  const n = residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && c.age < 60 && !kin(sc.s, sc.p, c) && c.activity.kind !== 'travel' && c.id !== sc.tavern.ownerId)[i];
  const r = ensureRelation(sc.s, n.id, sc.p.id); r.affinity = affinity; r.trust = 10;
  n.money = 50;
  return n;
}

const texts = (s: GameState, a: Affair): string => {
  const c = momentCard(s, a)!;
  return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].filter(Boolean).join(' | ');
};
const aff = (s: GameState, from: Character, to: Character) => getRelation(s, from.id, to.id).affinity;

describe('Story 023 : une invitation', () => {
  it('un habitant qui t\'apprécie (25 ou plus) t\'invite ; à 24, ou de ta famille, non ; sans bière, non plus', () => {
    // Arrange
    const sc = scene();
    const n = friend(sc, 24);
    // Act + Assert
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'invitation')).toBe(false);
    ensureRelation(sc.s, n.id, sc.p.id).affinity = MOMENTS.invite.affinity;
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'invitation' && c.giver.id === n.id)).toBe(true);
    sc.tavern.stock.ale = 0;
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'invitation')).toBe(false);
    sc.tavern.stock.ale = 20;
    const mother = residents(sc.s, sc.sid).find(c => !c.isPlayer && c.alive && kin(sc.s, sc.p, c));
    if (mother) { ensureRelation(sc.s, mother.id, sc.p.id).affinity = 80; expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'invitation' && c.giver.id === mother.id)).toBe(false); }
  });

  it('elle vient à 18 h, se répond jusqu\'à 22 h, et dit le prix de ta chope', () => {
    // Arrange
    const sc = scene(10, 8);
    const n = friend(sc);
    only(sc.s, 'invitation', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Assert
    expect(a).toMatchObject({ kind: 'invitation', giverId: n.id, businessId: sc.tavern.id });
    expect(a.showFrom).toBe(dayStart(sc.day) + 18 * 60);
    expect(a.deadline).toBe(dayStart(sc.day) + 22 * 60);
    const price = Math.max(1, askPrice(sc.s, sc.tavern, 'ale'));
    const t = texts(sc.s, a);
    expect(t).toContain(n.firstName);
    expect(t).toContain(`${price} d`);
    expect(t).not.toMatch(BAD);
  });

  it('trinquer : une heure à l\'auberge, deux chopes bues, chacun paie la sienne, et l\'on s\'apprécie un peu plus', () => {
    // Arrange
    const sc = scene();
    const n = friend(sc);
    only(sc.s, 'invitation', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const price = Math.max(1, askPrice(sc.s, sc.tavern, 'ale'));
    // la caisse et le stock de l'auberge bougent aussi pendant l'heure simulée (d'autres clients) : on suit les chopes
    // bues au registre du monde, et l'intégrité dit qu'aucun denier ni aucune chope ne naît de rien
    const purse = sc.p.money, his = n.money, drunk = qty(sc.s.ledger.consumed, 'ale');
    const mine = aff(sc.s, sc.p, n), theirs = aff(sc.s, n, sc.p), t0 = sc.s.time, social = sc.p.needs.social;
    // Act
    const r = chooseAffair(sc.s, a.id, 'trinquer');
    // Assert
    expect(r.ok).toBe(true);
    expect(sc.p.locationId).toBe(sc.tavern.locationId);
    // playtest du 19/12, C1 : on trinquait avec un ami resté ailleurs ; il passe l'heure à l'auberge avec toi
    expect(n.locationId).toBe(sc.tavern.locationId);
    expect(n.activity.note).toContain(sc.p.firstName);
    expect(sc.p.money).toBe(purse - price);
    expect(n.money).toBe(his - price);
    expect(qty(sc.s.ledger.consumed, 'ale')).toBeGreaterThanOrEqual(drunk + 2);
    expect(aff(sc.s, n, sc.p)).toBe(theirs + 4);
    expect(aff(sc.s, sc.p, n)).toBe(mine + 4);
    expect(sc.s.time - t0).toBeGreaterThanOrEqual(MOMENTS.invite.minutes);
    expect(sc.p.needs.social).toBeGreaterThan(social);
    expect(a.step).toBe('close');
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('payer les deux chopes : il t\'en sait plus gré ; « pas ce soir » ne change rien', () => {
    // Arrange
    const sc = scene();
    const n = friend(sc);
    only(sc.s, 'invitation', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const price = Math.max(1, askPrice(sc.s, sc.tavern, 'ale'));
    const purse = sc.p.money, his = n.money, theirs = aff(sc.s, n, sc.p);
    // Act
    expect(chooseAffair(sc.s, a.id, 'payer').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - 2 * price);
    expect(n.money).toBe(his);
    expect(aff(sc.s, n, sc.p)).toBe(theirs + 7);
    expect(checkIntegrity(sc.s)).toEqual([]);
    // Arrange + Act : un autre soir, on décline
    const sc2 = scene();
    const m = friend(sc2);
    only(sc2.s, 'invitation', sc2.day);
    const b = bornMoment(sc2.s, sc2.day, 0)!;
    const purse2 = sc2.p.money, before = aff(sc2.s, m, sc2.p);
    expect(chooseAffair(sc2.s, b.id, 'decliner').ok).toBe(true);
    // Assert
    expect(sc2.p.money).toBe(purse2);
    expect(aff(sc2.s, m, sc2.p)).toBe(before);
    expect(b.step).toBe('close');
  });

  it('deux invitations de suite ne s\'ouvrent pas sur les mêmes mots', () => {
    // Arrange : deux amis ; le premier invite ce soir
    const sc = scene();
    const n1 = friend(sc, 30, 0), n2 = friend(sc, 30, 1);
    only(sc.s, 'invitation', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const unnamed = (t: string) => t.split(fullName(n1)).join('X').split(fullName(n2)).join('X');
    const first = unnamed(momentCard(sc.s, a)!.text);
    chooseAffair(sc.s, a.id, 'decliner');
    // Act : le lendemain soir, l'autre ami (le premier ne revient pas avant 14 jours)
    const day = sc.day + 1;
    sc.s.time = dayStart(day) + 18 * 60;
    sc.s.momentMemo!.kinds = Object.fromEntries(KINDS.filter(k => k !== 'invitation').map(k => [k, day]));
    const b = bornMoment(sc.s, day, 0)!;
    // Assert
    expect(b.giverId).not.toBe(a.giverId);
    expect(unnamed(momentCard(sc.s, b)!.text)).not.toBe(first);
  });
});

describe('Story 023 : un tour de main', () => {
  /** L'ami dépasse le joueur de `gap` points en commerce ; le joueur le dépasse de `back` en combat. */
  function skilled(sc: Scene, gap: number, back = 0): Character {
    const n = friend(sc);
    for (const k of Object.keys(n.skills) as SkillId[]) { n.skills[k] = 10; sc.p.skills[k] = 10; }
    n.skills.commerce = 10 + gap;
    sc.p.skills.combat = 10 + back;
    return n;
  }

  it('un habitant qui t\'apprécie et te dépasse de 25 points dans une compétence vient te la montrer ; à 24, non', () => {
    // Arrange
    const sc = scene(10, 9);
    const n = skilled(sc, MOMENTS.lesson.gap - 1);
    // Act + Assert
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'lecon')).toBe(false);
    n.skills.commerce += 1;
    only(sc.s, 'lecon', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'lecon', giverId: n.id });
    expect(a.showFrom).toBe(dayStart(sc.day) + 17 * 60);
    expect(texts(sc.s, a)).toContain('Commerce');
    expect(texts(sc.s, a)).not.toMatch(BAD);
  });

  it('apprendre : deux heures, et la compétence progresse par la pratique (gainXp)', () => {
    // Arrange
    const sc = scene(10, 17);
    const n = skilled(sc, 40);
    only(sc.s, 'lecon', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const xp0 = (sc.p.skillXp.commerce ?? 0) + 100 * sc.p.skills.commerce, t0 = sc.s.time;
    // Act
    const r = chooseAffair(sc.s, a.id, 'apprendre');
    // Assert
    expect(r.ok).toBe(true);
    expect((sc.p.skillXp.commerce ?? 0) + 100 * sc.p.skills.commerce).toBeGreaterThan(xp0);
    expect(sc.s.time - t0).toBeGreaterThanOrEqual(MOMENTS.lesson.minutes);
    expect(r.message).toContain(n.firstName);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('échanger vos savoirs : fermé, et dit pourquoi, si tu n\'as rien à lui apprendre ; sinon chacun progresse', () => {
    // Arrange : rien à lui apprendre
    const sc = scene(10, 17);
    skilled(sc, 40, MOMENTS.lesson.teachGap - 1);
    only(sc.s, 'lecon', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Assert
    expect(momentCard(sc.s, a)!.options.find(o => o.id === 'echanger')!.disabled).toMatch(/rien à lui apprendre/);
    // Arrange : un vrai échange
    const sc2 = scene(10, 17);
    const m = skilled(sc2, 40, MOMENTS.lesson.teachGap + 10);
    only(sc2.s, 'lecon', sc2.day);
    const b = bornMoment(sc2.s, sc2.day, 0)!;
    const mine = (sc2.p.skillXp.commerce ?? 0) + 100 * sc2.p.skills.commerce, his = (m.skillXp.combat ?? 0) + 100 * m.skills.combat;
    const theirs = aff(sc2.s, m, sc2.p), t0 = sc2.s.time;
    // Act
    expect(chooseAffair(sc2.s, b.id, 'echanger').ok).toBe(true);
    // Assert
    expect((sc2.p.skillXp.commerce ?? 0) + 100 * sc2.p.skills.commerce).toBeGreaterThan(mine);
    expect((m.skillXp.combat ?? 0) + 100 * m.skills.combat).toBeGreaterThan(his);
    expect(aff(sc2.s, m, sc2.p)).toBe(theirs + 5);
    expect(sc2.s.time - t0).toBeGreaterThanOrEqual(MOMENTS.lesson.swapMinutes);
    expect(checkIntegrity(sc2.s)).toEqual([]);
  });
});
