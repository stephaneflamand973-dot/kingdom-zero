// Story 024 (production/epics/kingdom-zero/story-024-atelier.md) : on vient te trouver à l'atelier.
// Un habitant te commande l'ouvrage de ta main ; un jeune vient apprendre ton métier une journée.
// Fiche : design/gdd/quetes-en-cartes.md, § v1.9.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, checkIntegrity, businessesIn, bornMoment, momentCandidates, momentCard,
  chooseAffair, kin, ensureRelation, getRelation, qty, signContract, MIN_PER_DAY, START_OFFSET_MIN, MOMENTS, MOMENT_NAMES, ITEMS,
} from '../src/engine';
import type { Affair, Business, Character, GameState, MomentKind } from '../src/engine';

const KINDS = Object.keys(MOMENT_NAMES) as MomentKind[];
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
/** « s’elle », « à le », « de le », « de Odon », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;

interface Scene { s: GameState; p: Character; sid: string; day: number; shop: Business }

/**
 * Valcendre (graine 42), jour 10 : le joueur est compagnon au fournil, sur place, reposé, 100 d en poche ; le
 * fournil a du pain et de quoi payer. Personne ne connaît encore le joueur : chaque test choisit qui l'apprécie.
 */
function scene(day = 10, hour = 9): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  s.time = dayStart(day) + hour * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  const shop = businessesIn(s, sid).find(b => b.kind === 'bakery')!;
  p.money = 100; p.skills.artisanat = 50; p.hoursWorkedToday = 0;
  p.needs.energy = 100; p.needs.hunger = 0; p.needs.social = 60;
  p.locationId = shop.locationId;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  shop.maxWorkers = shop.employees.length + 1;
  shop.treasury = 1000;
  shop.stock.bread = 30;
  const owner = s.characters[shop.ownerId!];
  for (const c of Object.values(s.characters)) if (!c.isPlayer && c !== owner) delete c.relations[p.id];
  const ro = ensureRelation(s, owner.id, p.id); ro.affinity = 30; ro.trust = 30;
  const k = signContract(s, shop.id);
  if (!k.ok) throw new Error(k.message);
  return { s, p, sid, day, shop };
}

/** Seule cette sorte peut naître aujourd'hui : les autres viennent « d'être vues ». */
function only(s: GameState, kind: MomentKind, day: number): void {
  s.momentMemo = { kinds: Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day])), npcs: {}, turns: s.momentMemo?.turns };
}

/** Un habitant adulte, ni de la famille du joueur ni du fournil, qui l'apprécie autant qu'on veut. */
function client(sc: Scene, affinity = 20, i = 0): Character {
  const n = residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && c.age < 60 && !kin(sc.s, sc.p, c)
    && c.activity.kind !== 'travel' && c.id !== sc.shop.ownerId && !sc.shop.employees.includes(c.id))[i];
  const r = ensureRelation(sc.s, n.id, sc.p.id); r.affinity = affinity; r.trust = 10;
  n.money = 200;
  return n;
}

/** Un jeune de 15 ans qui ne sait rien du métier, et son père ou sa mère, qui apprécie le joueur. */
function youth(sc: Scene, parentAffinity = 20): { y: Character; parent: Character } {
  const pool = residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && !kin(sc.s, sc.p, c) && c.activity.kind !== 'travel'
    && c.id !== sc.shop.ownerId && !sc.shop.employees.includes(c.id));
  const parent = pool.find(c => c.age >= 30 && c.age < 60)!;
  const y = pool.find(c => c !== parent && c.age >= 20 && c.age < 60 && !c.employerId)!;
  y.age = 15; y.skills.artisanat = 5; y.parentIds = [parent.id];
  const r = ensureRelation(sc.s, parent.id, sc.p.id); r.affinity = parentAffinity; r.trust = 10;
  return { y, parent };
}

const texts = (s: GameState, a: Affair): string => {
  const c = momentCard(s, a)!;
  return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].filter(Boolean).join(' | ');
};
const aff = (s: GameState, from: Character, to: Character) => getRelation(s, from.id, to.id).affinity;
const xpOf = (c: Character, k: 'artisanat' | 'gestion') => (c.skillXp[k] ?? 0) + 100 * c.skills[k];

describe('Story 024 : une commande', () => {
  it('un habitant qui te connaît (10 ou plus) commande de ton pain ; à 9, de ta famille, sans stock ou sans le sou, non', () => {
    // Arrange
    const sc = scene();
    const n = client(sc, MOMENTS.order.affinity - 1);
    const has = () => momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'commande' && c.giver.id === n.id);
    // Act + Assert
    expect(has()).toBe(false);
    ensureRelation(sc.s, n.id, sc.p.id).affinity = MOMENTS.order.affinity;
    expect(has()).toBe(true);
    sc.shop.stock.bread = MOMENTS.order.qty.bread! - 1;
    expect(has()).toBe(false);
    sc.shop.stock.bread = 30;
    n.money = 1;
    expect(has()).toBe(false);
    n.money = 200;
    const mother = residents(sc.s, sc.sid).find(c => !c.isPlayer && c.alive && kin(sc.s, sc.p, c));
    if (mother) { ensureRelation(sc.s, mother.id, sc.p.id).affinity = 80; mother.money = 200; expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'commande' && c.giver.id === mother.id)).toBe(false); }
  });

  it('sans place ni affaire dans la localité, personne ne vient te commander quoi que ce soit', () => {
    // Arrange
    const sc = scene();
    client(sc);
    sc.p.employerId = undefined;
    for (const k of sc.s.contracts) if (k.workerId === sc.p.id) k.status = 'ended';
    // Act + Assert
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'commande' || c.kind === 'apprenti')).toBe(false);
  });

  it('elle vient à 9 h, se répond jusqu\'à 22 h, et dit ce qu\'il veut et ce qu\'il paie', () => {
    // Arrange
    const sc = scene(10, 7);
    const n = client(sc);
    only(sc.s, 'commande', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Assert
    expect(a).toMatchObject({ kind: 'commande', giverId: n.id, businessId: sc.shop.id });
    expect(a.showFrom).toBe(dayStart(sc.day) + 9 * 60);
    expect(a.deadline).toBe(dayStart(sc.day) + 22 * 60);
    sc.s.time = a.showFrom!;
    const t = texts(sc.s, a);
    expect(t).toContain(ITEMS.bread.plural);
    expect(t).toMatch(/\d+ d/);
    expect(t).not.toMatch(BAD);
    expect(momentCard(sc.s, a)!.options.map(o => o.id)).toEqual(['soigner', 'comptoir', 'refuser']);
  });

  it('soigner l\'ouvrage : trois heures au fournil, quatre pains achetés à la caisse, ta part, et il t\'en sait gré', () => {
    // Arrange
    const sc = scene();
    const n = client(sc);
    only(sc.s, 'commande', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const breads = qty(n.inventory, 'bread'), purse = n.money, mine = sc.p.money, theirs = aff(sc.s, n, sc.p), t0 = sc.s.time;
    const hours = sc.p.hoursWorkedToday;
    // Act
    const r = chooseAffair(sc.s, a.id, 'soigner');
    // Assert
    expect(r.ok).toBe(true);
    expect(qty(n.inventory, 'bread')).toBe(breads + MOMENTS.order.qty.bread!);
    const paid = purse - n.money;
    expect(paid).toBeGreaterThan(0);
    // il a payé les pains et ta part ; toi, tu reçois ta part et le salaire des trois heures
    const tip = Math.max(MOMENTS.order.minTip, Math.round(MOMENTS.order.tip * (paid - MOMENTS.order.minTip)));
    expect(sc.p.money - mine).toBeGreaterThanOrEqual(MOMENTS.order.minTip);
    expect(r.message).toMatch(/\d+ d/);
    expect(tip).toBeGreaterThan(0);
    expect(sc.p.hoursWorkedToday - hours).toBe(MOMENTS.order.hours);
    expect(sc.s.time - t0).toBeGreaterThanOrEqual(MOMENTS.order.hours * 60);
    expect(aff(sc.s, n, sc.p)).toBe(theirs + MOMENTS.order.careful);
    expect(r.message).toContain(n.firstName);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('le servir au comptoir : il achète ses pains en dix minutes, sans part pour toi ; pas le temps : −1', () => {
    // Arrange
    const sc = scene();
    const n = client(sc);
    only(sc.s, 'commande', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const breads = qty(n.inventory, 'bread'), mine = sc.p.money, theirs = aff(sc.s, n, sc.p), t0 = sc.s.time;
    // Act
    expect(chooseAffair(sc.s, a.id, 'comptoir').ok).toBe(true);
    // Assert
    expect(qty(n.inventory, 'bread')).toBe(breads + MOMENTS.order.qty.bread!);
    expect(sc.p.money).toBe(mine);
    expect(sc.s.time - t0).toBeLessThan(60);
    expect(aff(sc.s, n, sc.p)).toBe(theirs + MOMENTS.order.quick);
    expect(checkIntegrity(sc.s)).toEqual([]);
    // Arrange : un autre client, qu'on renvoie
    const sc2 = scene();
    const m = client(sc2);
    only(sc2.s, 'commande', sc2.day);
    const b = bornMoment(sc2.s, sc2.day, 0)!;
    const his = aff(sc2.s, m, sc2.p);
    // Act
    expect(chooseAffair(sc2.s, b.id, 'refuser').ok).toBe(true);
    // Assert
    expect(aff(sc2.s, m, sc2.p)).toBe(his - 1);
  });

  it('soigner l\'ouvrage est fermé, et dit pourquoi, quand le fournil ne peut pas te faire travailler', () => {
    // Arrange
    const sc = scene();
    client(sc);
    only(sc.s, 'commande', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    sc.p.hoursWorkedToday = 10;
    // Act
    const opt = momentCard(sc.s, a)!.options.find(o => o.id === 'soigner')!;
    // Assert
    expect(opt.disabled).toMatch(/assez travaillé/);
    expect(chooseAffair(sc.s, a.id, 'soigner').ok).toBe(false);
  });

  it('deux commandes de suite ne s\'ouvrent pas sur les mêmes mots', () => {
    // Arrange
    const sc = scene();
    client(sc, 20, 0); client(sc, 20, 1);
    only(sc.s, 'commande', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const first = momentCard(sc.s, a)!.text;
    chooseAffair(sc.s, a.id, 'refuser');
    // Act : une autre, onze jours plus tard (délai de retour de la sorte)
    const day = sc.day + MOMENTS.kindCooldownDays.commande + 1;
    sc.s.time = dayStart(day) + 8 * 60;
    sc.s.processedHours = Math.floor((sc.s.time + START_OFFSET_MIN) / 60);
    sc.s.momentMemo!.kinds = { ...Object.fromEntries(KINDS.filter(k => k !== 'commande').map(k => [k, day])), commande: sc.s.momentMemo!.kinds.commande };
    sc.shop.stock.bread = 30;
    const b = bornMoment(sc.s, day, 0)!;
    // Assert
    expect(b?.kind).toBe('commande');
    sc.s.time = b.showFrom!;
    expect(momentCard(sc.s, b)!.text).not.toBe(first);
  });
});

describe('Story 024 : un apprenti d\'un jour', () => {
  it('à 40 en artisanat, le parent d\'un jeune qui ne sait rien te le confie ; à 39, ou si le parent t\'ignore, non', () => {
    // Arrange
    const sc = scene(10, 9);
    const { y, parent } = youth(sc, MOMENTS.apprentice.parentAffinity);
    sc.p.skills.artisanat = MOMENTS.apprentice.minSkill - 1;
    const has = () => momentCandidates(sc.s, sc.p, sc.sid, sc.day).find(c => c.kind === 'apprenti' && c.target.id === y.id);
    // Act + Assert
    expect(has()).toBeUndefined();
    sc.p.skills.artisanat = MOMENTS.apprentice.minSkill;
    expect(has()?.giver.id).toBe(parent.id);
    ensureRelation(sc.s, parent.id, sc.p.id).affinity = MOMENTS.apprentice.parentAffinity - 1;
    expect(has()).toBeUndefined();
    // le jeune lui-même, s'il t'apprécie, vient seul
    ensureRelation(sc.s, y.id, sc.p.id).affinity = MOMENTS.apprentice.parentAffinity;
    expect(has()?.giver.id).toBe(y.id);
    // trop vieux, ou déjà presque aussi habile, non
    y.age = 20;
    expect(has()).toBeUndefined();
    y.age = 15; y.skills.artisanat = MOMENTS.apprentice.minSkill - MOMENTS.apprentice.gap + 1;
    expect(has()).toBeUndefined();
  });

  it('il vient à 13 h et dit qui il est', () => {
    // Arrange
    const sc = scene(10, 8);
    const { y, parent } = youth(sc);
    only(sc.s, 'apprenti', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Assert
    expect(a).toMatchObject({ kind: 'apprenti', giverId: parent.id, targetId: y.id, businessId: sc.shop.id });
    expect(a.showFrom).toBe(dayStart(sc.day) + 13 * 60);
    sc.s.time = a.showFrom!;
    const t = texts(sc.s, a);
    expect(t).toContain(y.firstName);
    expect(t).toContain('Artisanat');
    expect(t).not.toMatch(BAD);
    expect(momentCard(sc.s, a)!.options.map(o => o.id)).toEqual(['former', 'montrer', 'refuser']);
  });

  it('le prendre avec toi : trois heures au fournil, le jeune reste à tes côtés et apprend ; toi, tu apprends à commander', () => {
    // Arrange
    const sc = scene(10, 13);
    const { y, parent } = youth(sc);
    only(sc.s, 'apprenti', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const his = xpOf(y, 'artisanat'), mine = xpOf(sc.p, 'gestion'), hours = sc.p.hoursWorkedToday;
    const yAff = aff(sc.s, y, sc.p), pAff = aff(sc.s, parent, sc.p);
    // Act : on regarde où il est pendant le travail
    const r = chooseAffair(sc.s, a.id, 'former');
    // Assert
    expect(r.ok).toBe(true);
    expect(sc.p.hoursWorkedToday - hours).toBe(MOMENTS.apprentice.hours);
    expect(xpOf(y, 'artisanat')).toBeGreaterThan(his);
    expect(xpOf(sc.p, 'gestion')).toBeGreaterThan(mine);
    expect(y.locationId).toBe(sc.shop.locationId);
    expect(y.activity.note).toContain(sc.p.firstName);
    // trois heures côte à côte rapprochent aussi d'elles-mêmes (la vie sociale ordinaire) : au moins le gain promis
    expect(aff(sc.s, y, sc.p)).toBeGreaterThanOrEqual(yAff + MOMENTS.apprentice.youthAffinity);
    expect(aff(sc.s, parent, sc.p)).toBeGreaterThanOrEqual(pAff + MOMENTS.apprentice.parentThanks);
    expect(r.message).toContain(y.firstName);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('lui montrer les gestes : une heure, sans travailler, et il apprend un peu ; pas aujourd\'hui : rien', () => {
    // Arrange
    const sc = scene(10, 13);
    const { y } = youth(sc);
    only(sc.s, 'apprenti', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const his = xpOf(y, 'artisanat'), hours = sc.p.hoursWorkedToday, t0 = sc.s.time;
    // Act
    expect(chooseAffair(sc.s, a.id, 'montrer').ok).toBe(true);
    // Assert
    expect(xpOf(y, 'artisanat')).toBeGreaterThan(his);
    expect(sc.p.hoursWorkedToday).toBe(hours);
    expect(sc.s.time - t0).toBe(60);
    // Arrange : on le renvoie
    const sc2 = scene(10, 13);
    const { y: y2, parent: p2 } = youth(sc2);
    only(sc2.s, 'apprenti', sc2.day);
    const b = bornMoment(sc2.s, sc2.day, 0)!;
    const before = [aff(sc2.s, y2, sc2.p), aff(sc2.s, p2, sc2.p), xpOf(y2, 'artisanat')];
    // Act
    expect(chooseAffair(sc2.s, b.id, 'refuser').ok).toBe(true);
    // Assert
    expect([aff(sc2.s, y2, sc2.p), aff(sc2.s, p2, sc2.p), xpOf(y2, 'artisanat')]).toEqual(before);
  });
});
