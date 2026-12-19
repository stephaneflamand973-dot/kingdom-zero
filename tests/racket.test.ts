// Story 019 (production/epics/kingdom-zero/story-019-racket.md) : Le racket. Une bande rançonne un atelier de la
// localité ; le patron, qui t'apprécie, vient te trouver. Si tu portes plainte, le chef peut venir se venger.
// Fiche : design/gdd/quetes-en-cartes.md, § v1.4.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, settlementIdOf, getRelation, modifyRelation, checkIntegrity, businessesIn,
  logEvent, bornMoment, momentCandidates, momentCard, chooseAffair, kin, echoMemory, wantedFor, jail, dailyAffairs, applyBeliefEffect,
  MIN_PER_DAY, START_OFFSET_MIN, MOMENTS,
} from '../src/engine';
import type { Affair, Business, Character, GameState, MomentKind } from '../src/engine';

const KINDS: MomentKind[] = ['pret', 'aumone', 'creance', 'querelle', 'noces', 'deuil', 'requete', 'des', 'rixe', 'cession', 'salaire', 'renvoi', 'malade', 'fete', 'merci', 'rancune', 'froid', 'incendie', 'champs', 'racket', 'represailles', 'invitation', 'lecon', 'commande', 'apprenti'];
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
/** « s’elle », « à le », « de le », « de Odon », « que Aude », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|\bque [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;
/** Le chef des Loups de la Combe (graine 42), et la bande. */
const LEADER = 'raoul', GANG = 'b_loups';

interface Scene { s: GameState; p: Character; sid: string; day: number; b: Business; owner: Character; leader: Character }

/**
 * Un matin à Valcendre (graine 42), au jour voulu : le joueur libre sur la place, 500 d en poche, en bonne santé. Un
 * atelier tenu par un habitant qui apprécie le joueur ; le chef des Loups, libre. L'horloge saute sans simuler
 * l'entre-deux (comme dans aleas.test.ts).
 */
function scene(day = 30, hour = 10): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  s.wanted = [];
  s.time = dayStart(day) + hour * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  p.money = 500;
  p.health = 100;
  p.needs.energy = 100; p.needs.hunger = 0;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  const gang = s.orgs[GANG];
  const b = businessesIn(s, sid).find(x => x.kind !== 'manor' && x.ownerId && !s.characters[x.ownerId].isPlayer
    && !kin(s, p, s.characters[x.ownerId]) && !gang.members.includes(x.ownerId))!;
  const owner = s.characters[b.ownerId!];
  modifyRelation(s, owner.id, p.id, 10 - getRelation(s, owner.id, p.id).affinity, 0);
  const leader = s.characters[LEADER];
  modifyRelation(s, leader.id, p.id, 0, 0); // la relation naît de la réputation : la créer avant de la lire
  leader.jailedUntil = undefined;
  leader.activity = { kind: 'idle', locationId: leader.locationId, since: s.time };
  return { s, p, sid, day, b, owner, leader };
}

/** Seule cette sorte peut naître aujourd'hui : les autres viennent « d'être vues ». */
function only(s: GameState, kind: MomentKind, day: number): void {
  s.momentMemo = { ...s.momentMemo, kinds: Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day])), npcs: {} };
}

/** Le chef est passé ce matin « protéger » l'atelier : le patron a payé, comme dans gangs.ts. */
function racket(sc: Scene, demand = 35): void {
  logEvent(sc.s, {
    type: 'racket', actorId: sc.leader.id, targetId: sc.owner.id, businessId: sc.b.id, importance: 2,
    text: `${sc.leader.firstName} exige ${demand} d de ${sc.owner.firstName} ; ${sc.owner.firstName} paie, la peur au ventre.`,
    witnesses: [sc.owner.id, sc.leader.id], data: { gang: GANG, demand },
  });
}

/** Le lendemain matin (ou n jours plus tard), sans simuler les heures entre deux. */
function later(sc: Scene, days: number, hour = 10): void {
  sc.day += days;
  sc.s.time = dayStart(sc.day) + hour * 60;
  sc.s.processedHours = Math.floor((sc.s.time + START_OFFSET_MIN) / 60);
  sc.p.activity = { kind: 'idle', locationId: sc.p.locationId, since: sc.s.time };
  sc.leader.activity = { kind: 'idle', locationId: sc.leader.locationId, since: sc.s.time };
}

/** Le racket d'aujourd'hui, la carte née, la plainte portée. */
function complain(sc: Scene): Affair {
  racket(sc);
  only(sc.s, 'racket', sc.day);
  const a = bornMoment(sc.s, sc.day, 0)!;
  expect(chooseAffair(sc.s, a.id, 'plainte').ok).toBe(true);
  return a;
}

const texts = (s: GameState, a: Affair): string => {
  const c = momentCard(s, a)!;
  return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].filter(Boolean).join(' | ');
};

describe('Story 019 : un voisin rançonné', () => {
  it('le racket de ce matin chez un voisin qui t\'apprécie devient une carte ; pas chez un voisin hostile, ni si le chef est en prison', () => {
    const sc = scene();
    racket(sc);
    const kinds = () => momentCandidates(sc.s, sc.p, sc.sid, sc.day).filter(x => x.kind === 'racket');
    expect(kinds().map(x => [x.giver.id, x.target.id])).toEqual([[sc.owner.id, sc.leader.id]]);
    sc.leader.jailedUntil = sc.s.time + 7 * MIN_PER_DAY;
    expect(kinds()).toEqual([]);
    sc.leader.jailedUntil = undefined;
    modifyRelation(sc.s, sc.owner.id, sc.p.id, -40, 0);
    expect(kinds()).toEqual([]);
  });

  it('un racket d\'avant-hier n\'est plus d\'actualité, et un joueur de la bande ne reçoit pas la carte', () => {
    const sc = scene();
    racket(sc);
    later(sc, 2);
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).filter(x => x.kind === 'racket')).toEqual([]);
    const sc2 = scene();
    racket(sc2);
    sc2.s.orgs[GANG].members.push(sc2.p.id);
    expect(momentCandidates(sc2.s, sc2.p, sc2.sid, sc2.day).filter(x => x.kind === 'racket')).toEqual([]);
  });

  it('porter plainte : un avis de recherche contre le chef, le voisin t\'en sait gré, le chef t\'en veut, et le voisin s\'en souviendra', () => {
    const sc = scene();
    const before = { owner: getRelation(sc.s, sc.owner.id, sc.p.id).affinity, leader: getRelation(sc.s, sc.leader.id, sc.p.id).affinity };
    const a = complain(sc);
    expect(wantedFor(sc.s, sc.leader.id)?.bounty).toBe(MOMENTS.racket.bounty);
    expect(getRelation(sc.s, sc.owner.id, sc.p.id).affinity).toBeGreaterThan(before.owner);
    expect(getRelation(sc.s, sc.leader.id, sc.p.id).affinity).toBeLessThanOrEqual(before.leader - 30);
    expect(sc.s.momentMemo?.threats?.map(t => [t.npcId, t.playerId, t.day])).toEqual([[sc.leader.id, sc.p.id, sc.day]]);
    const tr = sc.s.momentMemo?.traces?.find(t => t.npcId === sc.owner.id)!;
    expect([tr.kind, tr.choice, tr.sign]).toEqual(['racket', 'plainte', 1]);
    expect(echoMemory(sc.s, tr)).toContain(`plainte contre ${sc.leader.firstName}`);
    expect(a.outcome?.text).toContain(sc.leader.firstName);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('la nouvelle de la plainte, ou de la somme rendue, ne réjouit ni le chef ni sa bande ; un voisin quelconque t\'en estime davantage', () => {
    for (const choice of ['plainte', 'rendre']) {
      const sc = scene();
      racket(sc);
      only(sc.s, 'racket', sc.day);
      const a = bornMoment(sc.s, sc.day, 0)!;
      expect(chooseAffair(sc.s, a.id, choice).ok).toBe(true);
      const ev = sc.s.events.filter(e => e.actorId === sc.p.id && e.targetId === sc.owner.id).at(-1)!;
      // la rumeur arrive au chef, à un homme de la bande, et à un habitant sans lien avec l'affaire
      const crony = sc.s.orgs[GANG].members.find(id => id !== LEADER)!;
      const other = Object.values(sc.s.characters).find(c => c.alive && !c.isPlayer && c.homeId && settlementIdOf(sc.s, c.homeId) === sc.sid
        && ![sc.owner.id, ...sc.s.orgs[GANG].members].includes(c.id))!;
      for (const id of [LEADER, crony, other.id]) modifyRelation(sc.s, id, sc.p.id, 0, 0);
      const before = (id: string) => getRelation(sc.s, id, sc.p.id).affinity;
      const was = { leader: before(LEADER), crony: before(crony), other: before(other.id) };
      for (const id of [LEADER, crony, other.id]) applyBeliefEffect(sc.s, id, ev);
      expect(before(LEADER), choice).toBeLessThan(was.leader);
      expect(before(crony), choice).toBeLessThan(was.crony);
      expect(before(other.id), choice).toBeGreaterThan(was.other);
    }
  });

  it('lui rendre ce qu\'on lui a pris : la somme passe de ta bourse à la sienne, au denier près', () => {
    const sc = scene();
    racket(sc, 35);
    only(sc.s, 'racket', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const mine = sc.p.money, his = sc.owner.money;
    expect(momentCard(sc.s, a)!.options.find(o => o.id === 'rendre')!.label).toContain('35 d');
    expect(chooseAffair(sc.s, a.id, 'rendre').ok).toBe(true);
    expect(sc.p.money).toBe(mine - 35);
    expect(sc.owner.money).toBe(his + 35);
    expect(wantedFor(sc.s, sc.leader.id)).toBeUndefined();
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('sans le sou, l\'option de rendre la somme reste visible, grisée, et dit pourquoi', () => {
    const sc = scene();
    racket(sc, 35);
    only(sc.s, 'racket', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    sc.p.money = 10;
    expect(momentCard(sc.s, a)!.options.find(o => o.id === 'rendre')!.disabled).toBe('Il te faut 35 d.');
  });

  it('ne pas t\'en mêler : ni plainte ni menace, un peu de déception', () => {
    const sc = scene();
    racket(sc);
    only(sc.s, 'racket', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const aff = getRelation(sc.s, sc.owner.id, sc.p.id).affinity;
    expect(chooseAffair(sc.s, a.id, 'rien').ok).toBe(true);
    expect(wantedFor(sc.s, sc.leader.id)).toBeUndefined();
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
    expect(getRelation(sc.s, sc.owner.id, sc.p.id).affinity).toBe(aff - 2);
  });
});

describe('Story 019 : les représailles', () => {
  it('trois jours après ta plainte, le chef vient se venger, sans tirage ; pas avant, ni s\'il est en prison, ni après quatre semaines', () => {
    const sc = scene();
    complain(sc);
    const born = (): Affair | undefined => { only(sc.s, 'represailles', sc.day); return bornMoment(sc.s, sc.day, 0.99); };
    later(sc, MOMENTS.racket.minDays - 1);
    expect(born()).toBeUndefined();
    later(sc, 1);
    sc.leader.jailedUntil = sc.s.time + MIN_PER_DAY;
    expect(born()).toBeUndefined();
    sc.leader.jailedUntil = undefined;
    const a = born()!;
    expect([a.kind, a.giverId, a.targetId]).toEqual(['represailles', sc.leader.id, sc.owner.id]);
    // une autre plainte, trop ancienne : plus de vengeance
    const sc2 = scene();
    complain(sc2);
    later(sc2, MOMENTS.racket.maxDays + 1);
    only(sc2.s, 'represailles', sc2.day);
    expect(bornMoment(sc2.s, sc2.day, 0.99)).toBeUndefined();
  });

  it('les représailles restent sous le plafond de la semaine', () => {
    const sc = scene();
    complain(sc);
    later(sc, MOMENTS.racket.minDays);
    only(sc.s, 'represailles', sc.day);
    for (let i = 0; i < MOMENTS.weeklyMax; i++) {
      sc.s.affairs!.push({ id: `x${i}`, kind: 'aumone', giverId: sc.owner.id, targetId: sc.owner.id, settlementId: sc.sid, playerId: sc.p.id, step: 'close', deadline: 0, createdTime: sc.s.time - MIN_PER_DAY, choices: [] });
    }
    expect(bornMoment(sc.s, sc.day, 0.99)).toBeUndefined();
  });

  it('faire front et l\'emporter : le chef finit au sol, la menace s\'éteint, et personne n\'y meurt', () => {
    const sc = scene();
    complain(sc);
    later(sc, MOMENTS.racket.minDays);
    only(sc.s, 'represailles', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    sc.p.skills.combat = 100; sc.p.attributes.force = 10; sc.p.attributes.agilite = 10;
    sc.leader.skills.combat = 0; sc.leader.attributes.force = 1; sc.leader.health = 60;
    const money = sc.p.money;
    expect(chooseAffair(sc.s, a.id, 'tenir').ok).toBe(true);
    expect(a.outcome?.text).toContain('au sol');
    expect(sc.p.money).toBe(money);
    expect(sc.leader.alive && sc.p.alive).toBe(true);
    expect(sc.leader.health).toBeGreaterThanOrEqual(15);
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
  });

  it('faire front et perdre : il se sert dans ta bourse, au plus 20 d, versés à la bande ; tu te relèves', () => {
    const sc = scene();
    complain(sc);
    later(sc, MOMENTS.racket.minDays);
    only(sc.s, 'represailles', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    sc.p.skills.combat = 0; sc.p.attributes.force = 1; sc.p.attributes.agilite = 1; sc.p.health = 45;
    sc.leader.skills.combat = 100; sc.leader.attributes.force = 10; sc.leader.health = 100;
    const money = sc.p.money, chest = sc.s.orgs[GANG].treasury;
    expect(chooseAffair(sc.s, a.id, 'tenir').ok).toBe(true);
    expect(sc.p.money).toBe(money - MOMENTS.racket.robMax);
    expect(sc.s.orgs[GANG].treasury).toBe(chest + MOMENTS.racket.robMax);
    expect(sc.p.health).toBeGreaterThanOrEqual(15);
    expect(sc.p.alive).toBe(true);
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('acheter la paix : la somme passe de ta bourse à la caisse de la bande, et la menace s\'éteint', () => {
    const sc = scene();
    complain(sc);
    later(sc, MOMENTS.racket.minDays);
    only(sc.s, 'represailles', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    const money = sc.p.money, chest = sc.s.orgs[GANG].treasury;
    expect(chooseAffair(sc.s, a.id, 'payer').ok).toBe(true);
    expect(sc.p.money).toBe(money - MOMENTS.racket.peace);
    expect(sc.s.orgs[GANG].treasury).toBe(chest + MOMENTS.racket.peace);
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('prendre la fuite : pas un coup, pas un denier, et la menace s\'éteint', () => {
    const sc = scene();
    complain(sc);
    later(sc, MOMENTS.racket.minDays);
    only(sc.s, 'represailles', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    const money = sc.p.money, health = sc.p.health;
    expect(chooseAffair(sc.s, a.id, 'fuir').ok).toBe(true);
    expect([sc.p.money, sc.p.health]).toEqual([money, health]);
    expect(sc.s.momentMemo?.threats ?? []).toEqual([]);
  });

  it('quand le guet arrête le chef, ton Journal dit que ta plainte a porté, et la chronique le garde', () => {
    const sc = scene();
    complain(sc);
    later(sc, 1);
    jail(sc.s, sc.leader, sc.sid, 7, 'racket');
    dailyAffairs(sc.s);
    const news = sc.s.events.filter(ev => ev.targetId === sc.p.id && /plainte a porté/.test(ev.text));
    expect(news.length).toBe(1);
    expect(news[0].text).toContain(sc.leader.firstName);
    expect((sc.s.chronicle ?? []).some(c => c.text.includes(sc.leader.lastName) && /plainte/.test(c.text))).toBe(true);
    dailyAffairs(sc.s);
    expect(sc.s.events.filter(ev => ev.targetId === sc.p.id && /plainte a porté/.test(ev.text)).length).toBe(1);
  });
});

describe('Story 019 : la langue et le hasard', () => {
  it('chaque carte du racket se lit sans faute, pour un homme ou une femme, sur ses deux textes', () => {
    for (const sex of ['M', 'F'] as const) {
      for (let v = 0; v < 2; v++) {
        const sc = scene();
        sc.p.sex = sex;
        racket(sc);
        only(sc.s, 'racket', sc.day);
        const a = bornMoment(sc.s, sc.day, 0)!;
        a.variant = v;
        const t = texts(sc.s, a);
        expect(t).not.toMatch(BAD);
        expect(t).toContain(sc.owner.firstName);
        expect(t).toContain(sc.leader.firstName);
        expect(t).toContain('35 d');
        expect(chooseAffair(sc.s, a.id, 'plainte').ok).toBe(true);
        later(sc, MOMENTS.racket.minDays);
        only(sc.s, 'represailles', sc.day);
        const r = bornMoment(sc.s, sc.day, 0.99)!;
        r.variant = v;
        const t2 = texts(sc.s, r);
        expect(t2).not.toMatch(BAD);
        expect(t2).toContain(sc.leader.firstName);
        expect(t2).toContain(`${MOMENTS.racket.peace} d`);
      }
    }
  });

  it('les dénouements du racket et des représailles se lisent sans faute, et les nouvelles qu\'ils font aussi', () => {
    // un chef et une patronne aux prénoms en voyelle : « qu’Enguerran », « d’Aude »
    const names = (sc: Scene, vowel: boolean) => { if (vowel) { sc.leader.firstName = 'Enguerran'; sc.owner.firstName = 'Aude'; sc.owner.sex = 'F'; } };
    const news = (sc: Scene, from: number) => sc.s.events.slice(from).map(e => e.text).join(' | ');
    for (const sex of ['M', 'F'] as const) for (const vowel of [false, true]) {
      for (const id of ['plainte', 'rendre', 'rien']) {
        const sc = scene();
        sc.p.sex = sex;
        names(sc, vowel);
        racket(sc);
        only(sc.s, 'racket', sc.day);
        const a = bornMoment(sc.s, sc.day, 0)!;
        const from = sc.s.events.length;
        expect(chooseAffair(sc.s, a.id, id).ok).toBe(true);
        expect(a.outcome!.text).not.toMatch(BAD);
        expect(news(sc, from)).not.toMatch(BAD);
      }
      for (const id of ['tenir', 'payer', 'fuir']) {
        const sc = scene();
        sc.p.sex = sex;
        names(sc, vowel);
        complain(sc);
        later(sc, MOMENTS.racket.minDays);
        only(sc.s, 'represailles', sc.day);
        const a = bornMoment(sc.s, sc.day, 0.99)!;
        const from = sc.s.events.length;
        expect(chooseAffair(sc.s, a.id, id).ok).toBe(true);
        expect(a.outcome!.text).not.toMatch(BAD);
        expect(news(sc, from)).not.toMatch(BAD);
      }
    }
  });

  it('la naissance d\'une carte du racket ou des représailles ne touche pas au hasard du monde', () => {
    const sc = scene();
    racket(sc);
    only(sc.s, 'racket', sc.day);
    const rng = sc.s.rng;
    expect(bornMoment(sc.s, sc.day, 0)).toBeDefined();
    expect(sc.s.rng).toBe(rng);
    const sc2 = scene();
    complain(sc2);
    later(sc2, MOMENTS.racket.minDays);
    only(sc2.s, 'represailles', sc2.day);
    const rng2 = sc2.s.rng;
    expect(bornMoment(sc2.s, sc2.day, 0.99)).toBeDefined();
    expect(sc2.s.rng).toBe(rng2);
  });
});
