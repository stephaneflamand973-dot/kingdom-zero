// Story 018 (production/epics/kingdom-zero/story-018-aleas-en-cartes.md) : les aléas du monde en cartes. Un voisin
// qui grelotte sans bois en hiver, un atelier qui a brûlé, un fermier qui cherche des bras pendant une sécheresse ou
// une belle récolte. Fiche : design/gdd/quetes-en-cartes.md, § v1.3.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, getRelation, checkIntegrity, businessesIn,
  logEvent, bornMoment, momentCandidates, momentCard, chooseAffair, kin, echoMemory, sellersOf, qty, transferBusiness,
  MIN_PER_DAY, START_OFFSET_MIN, MOMENTS,
} from '../src/engine';
import type { Affair, Business, Character, GameState, IncidentKind, MomentKind } from '../src/engine';

const KINDS: MomentKind[] = ['pret', 'aumone', 'creance', 'querelle', 'noces', 'deuil', 'requete', 'des', 'rixe', 'cession', 'salaire', 'renvoi', 'malade', 'fete', 'merci', 'rancune', 'froid', 'incendie', 'champs', 'racket', 'represailles', 'invitation', 'lecon', 'commande', 'apprenti'];
/** Le premier jour de l'hiver de 1247 (saison 3) ; le jour suivant n'est pas jour de fête. */
const WINTER = 85;
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
/** « s’elle », « à le », « de le », « de Odon », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;

interface Scene { s: GameState; p: Character; sid: string; day: number }

/**
 * Un matin à Valcendre (graine 42), ce jour-là à cette heure : le joueur libre sur la place, 500 d en poche. L'horloge
 * saute jusqu'au jour voulu sans simuler l'entre-deux (les heures simulées suivent, comme dans phase6.test.ts).
 */
function scene(day: number, hour = 10): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  s.time = dayStart(day) + hour * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  p.money = 500;
  p.needs.energy = 100; p.needs.hunger = 0;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return { s, p, sid, day };
}

/** Seule cette sorte peut naître aujourd'hui : les autres viennent « d'être vues ». */
function only(s: GameState, kind: MomentKind, day: number): void {
  s.momentMemo = { kinds: Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day])), npcs: {}, turns: s.momentMemo?.turns };
}

/** Un habitant adulte qui n'est pas de la famille du joueur. */
function neighbour(sc: Scene, i = 0): Character {
  return residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && c.age < 60 && !kin(sc.s, sc.p, c) && c.activity.kind !== 'travel')[i];
}

/** Il a grelotté cette nuit : plus de bois, presque plus d'argent. */
function freezing(sc: Scene, n: Character): void {
  n.inventory = {};
  n.money = 6;
  logEvent(sc.s, { type: 'cold', actorId: n.id, importance: 1, text: `${n.firstName} grelotte sans feu dans l'âtre.` });
}

function incident(sc: Scene, kind: IncidentKind, businessId?: string, days = 10): void {
  (sc.s.incidents ??= []).push({ id: `inc-${kind}`, kind, settlementId: sc.sid, fromDay: sc.day, toDay: sc.day + days - 1, businessId });
}

/** Un atelier de la place tenu par un habitant, qui n'est pas la ferme. */
function workshop(sc: Scene): Business {
  return businessesIn(sc.s, sc.sid).find(b => b.kind !== 'manor' && b.kind !== 'farm' && b.ownerId && !sc.s.characters[b.ownerId].isPlayer && !kin(sc.s, sc.p, sc.s.characters[b.ownerId]))!;
}

/** La ferme de Valcendre, sa caisse pleine, ses greniers loin d'être pleins. */
function farm(sc: Scene): Business {
  const b = businessesIn(sc.s, sc.sid).find(x => x.kind === 'farm' && x.ownerId && !sc.s.characters[x.ownerId].isPlayer)!;
  b.treasury = 2000;
  b.stock.grain = 10;
  return b;
}

const texts = (s: GameState, a: Affair): string => {
  const c = momentCard(s, a)!;
  return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].filter(Boolean).join(' | ');
};

describe('Story 018 : un foyer sans feu', () => {
  it('en hiver, un voisin qui a grelotté cette nuit et n\'a plus de bois devient une carte ; avec du bois, ou au printemps, non', () => {
    // Arrange
    const sc = scene(WINTER);
    const n = neighbour(sc);
    freezing(sc, n);
    // Act / Assert : le fait (le froid, l'âtre vide) fait le candidat
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'froid' && c.giver.id === n.id)).toBe(true);
    // un fagot dans sa besace : il a de quoi faire du feu
    n.inventory.wood = 1;
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'froid' && c.giver.id === n.id)).toBe(false);
    // au printemps, le même fait ne compte pas (on ne gèle pas en avril) ; par grand froid, si
    const spring = scene(40);
    const m = neighbour(spring);
    freezing(spring, m);
    expect(momentCandidates(spring.s, spring.p, spring.sid, spring.day).some(c => c.kind === 'froid')).toBe(false);
    incident(spring, 'grand_froid', undefined, 6);
    expect(momentCandidates(spring.s, spring.p, spring.sid, spring.day).some(c => c.kind === 'froid' && c.giver.id === m.id)).toBe(true);
  });

  it('lui porter deux de tes fagots : le bois passe de ta besace à son âtre, au fagot près', () => {
    // Arrange
    const sc = scene(WINTER);
    const n = neighbour(sc);
    freezing(sc, n);
    sc.p.inventory.wood = 3;
    only(sc.s, 'froid', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'froid', giverId: n.id });
    // Act
    const r = chooseAffair(sc.s, a.id, 'bois');
    // Assert
    expect(r.ok).toBe(true);
    expect(sc.p.inventory.wood).toBe(1);
    expect(qty(n.inventory, 'wood')).toBe(2);
    expect(a.step).toBe('close');
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('sans bois sur toi, tu les lui achètes : ton argent va au vendeur, deux fagots de son stock vont chez ton voisin', () => {
    // Arrange : le joueur n'a pas de bois ; le marchand le moins cher est ouvert à 10 h
    const sc = scene(WINTER);
    const n = neighbour(sc);
    freezing(sc, n);
    sc.p.inventory.wood = 0;
    only(sc.s, 'froid', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const seller = sellersOf(sc.s, 'wood', 10, sc.p).find(x => qty(x.b.stock, 'wood') >= 2)!;
    const cost = 2 * seller.price;
    const bois = momentCard(sc.s, a)!.options.find(o => o.id === 'bois')!;
    expect(bois.disabled).toBeUndefined();
    expect(bois.label).toContain(`${cost} d`);
    const purse = sc.p.money, till = seller.b.treasury, stock = qty(seller.b.stock, 'wood');
    // Act
    expect(chooseAffair(sc.s, a.id, 'bois').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - cost);
    expect(seller.b.treasury).toBe(till + cost);
    expect(qty(seller.b.stock, 'wood')).toBe(stock - 2);
    expect(qty(n.inventory, 'wood')).toBe(2);
    expect(qty(sc.p.inventory, 'wood')).toBe(0);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('lui donner des pièces : la somme passe de ta bourse à la sienne, et il s\'en souviendra (un écho possible)', () => {
    // Arrange
    const sc = scene(WINTER);
    const n = neighbour(sc);
    freezing(sc, n);
    only(sc.s, 'froid', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const purse = sc.p.money, his = n.money;
    // Act
    expect(chooseAffair(sc.s, a.id, 'pieces').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - MOMENTS.cold.coins);
    expect(n.money).toBe(his + MOMENTS.cold.coins);
    const tr = sc.s.momentMemo!.traces!.find(t => t.npcId === n.id)!;
    expect(tr).toMatchObject({ kind: 'froid', choice: 'pieces', sign: 1 });
    expect(echoMemory(sc.s, tr)).toContain('grelott');
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('un voisin qui a trouvé du bois entre-temps ne vient plus : la carte se retire', () => {
    const sc = scene(WINTER);
    const n = neighbour(sc);
    freezing(sc, n);
    only(sc.s, 'froid', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    n.inventory.wood = 3;
    expect(momentCard(sc.s, a)).toBeUndefined();
  });
});

describe('Story 018 : un atelier qui a brûlé', () => {
  it('l\'incendie vient sans tirage, porté par le patron de l\'atelier ; mais pas au-delà de deux cartes sur sept jours', () => {
    // Arrange : le feu a pris cette nuit dans un atelier de la place
    const sc = scene(WINTER);
    const b = workshop(sc);
    incident(sc, 'incendie', b.id, 1);
    only(sc.s, 'incendie', sc.day);
    // Act : le tirage du jour échoue, la carte vient quand même
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    // Assert
    expect(a).toMatchObject({ kind: 'incendie', giverId: b.ownerId, businessId: b.id });
    // le plafond de la semaine tient : deux affaires nées cette semaine, et le feu d'un autre atelier ne fait pas de carte
    const sc2 = scene(WINTER);
    const b2 = workshop(sc2);
    incident(sc2, 'incendie', b2.id, 1);
    only(sc2.s, 'incendie', sc2.day);
    sc2.s.affairs = [0, 1].map(i => ({ id: `old${i}`, kind: 'des', giverId: neighbour(sc2, i).id, targetId: neighbour(sc2, i).id, settlementId: sc2.sid, playerId: sc2.p.id, step: 'close', createdTime: sc2.s.time - 600, choices: [], deadline: sc2.s.time } as Affair));
    expect(bornMoment(sc2.s, sc2.day, 0.99)).toBeUndefined();
  });

  it('un feu d\'avant-hier n\'est plus d\'actualité, et un feu chez le joueur ne fait pas de carte', () => {
    const sc = scene(WINTER);
    const b = workshop(sc);
    (sc.s.incidents ??= []).push({ id: 'inc-old', kind: 'incendie', settlementId: sc.sid, fromDay: sc.day - 2, toDay: sc.day - 2, businessId: b.id });
    only(sc.s, 'incendie', sc.day);
    expect(bornMoment(sc.s, sc.day, 0.99)).toBeUndefined();
    // l'atelier du joueur brûle cette nuit : la nouvelle le dit, mais personne ne vient le lui demander
    transferBusiness(sc.s, b, sc.p, sc.s.characters[b.ownerId!]);
    incident(sc, 'incendie', b.id, 1);
    expect(bornMoment(sc.s, sc.day, 0.99)).toBeUndefined();
  });

  it('donner pour rebâtir : la somme va à la caisse de l\'atelier brûlé, au denier près', () => {
    // Arrange
    const sc = scene(WINTER);
    const b = workshop(sc);
    incident(sc, 'incendie', b.id, 1);
    only(sc.s, 'incendie', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    const purse = sc.p.money, till = b.treasury;
    // Act
    expect(chooseAffair(sc.s, a.id, 'donner').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - MOMENTS.fire.coins);
    expect(b.treasury).toBeGreaterThanOrEqual(till + MOMENTS.fire.coins - b.wage * b.employees.length); // au plus une heure de gages versée depuis
    expect(sc.s.momentMemo!.traces!.find(t => t.npcId === b.ownerId)).toMatchObject({ kind: 'incendie', choice: 'donner', sign: 1 });
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('aider à déblayer : tu y passes trois heures, sur place, et le patron t\'en sait gré', () => {
    // Arrange
    const sc = scene(WINTER);
    const b = workshop(sc);
    const o = sc.s.characters[b.ownerId!];
    incident(sc, 'incendie', b.id, 1);
    only(sc.s, 'incendie', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    const t0 = sc.s.time, before = getRelation(sc.s, o.id, sc.p.id).affinity;
    // Act
    const r = chooseAffair(sc.s, a.id, 'deblayer');
    // Assert
    expect(r.ok).toBe(true);
    expect(sc.p.locationId).toBe(b.locationId);
    expect(sc.s.time - t0).toBeGreaterThanOrEqual(MOMENTS.fire.hours * 60);
    expect(getRelation(sc.s, o.id, sc.p.id).affinity).toBeGreaterThan(before);
    expect(a.step).toBe('close');
  });
});

describe('Story 018 : l\'incendie dit vrai (playtest du 13 décembre)', () => {
  it('déblayer seul avec le patron ne prétend pas que tout le quartier t\'a vu ; avec deux voisins, le texte les compte', () => {
    // Arrange : le Bois de la Combe a brûlé ; personne d'autre que son patron n'y est
    const sc = scene(WINTER);
    const b = businessesIn(sc.s, sc.sid).find(x => x.kind === 'woodlot' && x.ownerId && !sc.s.characters[x.ownerId].isPlayer)!;
    const o = sc.s.characters[b.ownerId!];
    for (const c of Object.values(sc.s.characters)) if (c.id !== o.id && c.locationId === b.locationId) c.locationId = sc.p.locationId;
    o.locationId = b.locationId;
    incident(sc, 'incendie', b.id, 1);
    only(sc.s, 'incendie', sc.day);
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    // Assert : pas de poutres dans un bois, sur aucun des deux textes de la carte
    for (const v of [0, 1]) { a.variant = v; expect(texts(sc.s, a)).not.toContain('poutres'); }
    // Act
    expect(chooseAffair(sc.s, a.id, 'deblayer').ok).toBe(true);
    // Assert : personne d'autre ne t'a vu
    expect(a.outcome!.text).not.toMatch(/quartier|voisins? t’ont vu|t’a vu/);
    expect(a.outcome!.text).toContain(`aux côtés ${o.firstName.match(/^[AEIOUYÉÈÊÂÎÔÛ]/) ? 'd’' : 'de '}${o.firstName}`);
    // Arrange / Act : un autre jour, deux voisins déblaient aussi
    const sc2 = scene(WINTER);
    const b2 = businessesIn(sc2.s, sc2.sid).find(x => x.kind === 'woodlot')!;
    for (const c of Object.values(sc2.s.characters)) if (c.id !== b2.ownerId && c.locationId === b2.locationId) c.locationId = sc2.p.locationId;
    sc2.s.characters[b2.ownerId!].locationId = b2.locationId;
    const helpers = residents(sc2.s, sc2.sid).filter(c => c.alive && !c.isPlayer && c.id !== b2.ownerId && c.age >= 16).slice(0, 2);
    for (const c of helpers) { c.locationId = b2.locationId; c.activity = { kind: 'idle', locationId: b2.locationId, since: sc2.s.time }; }
    incident(sc2, 'incendie', b2.id, 1);
    only(sc2.s, 'incendie', sc2.day);
    const a2 = bornMoment(sc2.s, sc2.day, 0.99)!;
    expect(chooseAffair(sc2.s, a2.id, 'deblayer').ok).toBe(true);
    expect(a2.outcome!.text).toContain('deux voisins t’ont vu');
  });
});

describe('Story 018 : les travaux des champs', () => {
  it('pendant une sécheresse, le fermier cherche des bras ; sans aléa, il ne demande rien', () => {
    const sc = scene(WINTER, 8);
    const b = farm(sc);
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'champs')).toBe(false);
    incident(sc, 'secheresse');
    const seed = momentCandidates(sc.s, sc.p, sc.sid, sc.day).find(c => c.kind === 'champs');
    expect(seed).toMatchObject({ businessId: b.id });
    expect(seed!.giver.id).toBe(b.ownerId);
  });

  it('travailler aux champs : des heures de vrai travail, payées par la caisse de la ferme au salaire annoncé', () => {
    // Arrange
    const sc = scene(WINTER, 8);
    const b = farm(sc);
    incident(sc, 'secheresse');
    only(sc.s, 'champs', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'champs', businessId: b.id });
    const opt = momentCard(sc.s, a)!.options.find(o => o.id === 'travailler')!;
    expect(opt.disabled).toBeUndefined();
    const purse = sc.p.money, worked = sc.p.hoursWorkedToday;
    // Act
    const r = chooseAffair(sc.s, a.id, 'travailler');
    // Assert : le salaire annoncé, heure par heure, et le temps a passé
    expect(r.ok).toBe(true);
    const h = sc.p.hoursWorkedToday - worked;
    expect(h).toBe(MOMENTS.fields.hours);
    const ev = [...sc.s.events].reverse().find(e => e.type === 'work' && e.businessId === b.id)!;
    expect(ev.data).toMatchObject({ hours: h });
    expect(sc.p.money).toBe(purse + (ev.data as { earned: number }).earned);
    expect((ev.data as { earned: number }).earned).toBeGreaterThan(0);
    expect(opt.detail).toContain(`${(ev.data as { earned: number }).earned / h} d de l’heure`);
    expect(a.step).toBe('close');
    expect(a.outcome?.ok).toBe(true);
    // on sait qui parle (playtest du 13 décembre : la phrase du fermier n'était attribuée à personne)
    expect(a.outcome!.text).toContain(`${sc.s.characters[b.ownerId!].firstName} te remercie : « Sans toi`);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('une belle récolte : le fermier ajoute du grain de son grenier à tes gages', () => {
    // Arrange
    const sc = scene(WINTER, 8);
    const b = farm(sc);
    incident(sc, 'recolte');
    only(sc.s, 'champs', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    sc.p.inventory.grain = 0;
    // Act
    expect(chooseAffair(sc.s, a.id, 'travailler').ok).toBe(true);
    // Assert
    expect(qty(sc.p.inventory, 'grain')).toBe(MOMENTS.fields.harvestGift);
    expect(checkIntegrity(sc.s)).toEqual([]);
    expect(b.stock.grain).toBeGreaterThanOrEqual(0);
  });

  it('épuisé, tu ne peux pas aller aux champs : l\'option reste visible, grisée, et dit pourquoi ; la carte attend', () => {
    const sc = scene(WINTER, 8);
    farm(sc);
    incident(sc, 'secheresse');
    only(sc.s, 'champs', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    sc.p.needs.energy = 5;
    const opt = momentCard(sc.s, a)!.options.find(o => o.id === 'travailler')!;
    expect(opt.disabled).toContain('épuisé');
    expect(chooseAffair(sc.s, a.id, 'travailler').ok).toBe(false);
    expect(a.step).toBe('offre');
  });

  it('quand l\'aléa prend fin, la carte se retire sans reproche', () => {
    const sc = scene(WINTER, 8);
    farm(sc);
    incident(sc, 'secheresse', undefined, 1);
    only(sc.s, 'champs', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    sc.s.time = dayStart(sc.day + 1) + 8 * 60;
    expect(momentCard(sc.s, a)).toBeUndefined();
  });
});

describe('Story 018 : la langue et le hasard', () => {
  it('chaque carte d\'aléa se lit sans faute, pour un homme ou une femme, sur ses deux textes', () => {
    for (const sex of ['M', 'F'] as const) {
      for (const variant of [0, 1]) {
        // froid (et par grand froid)
        for (const cold of [false, true]) {
          const sc = scene(WINTER);
          const n = neighbour(sc);
          n.sex = sex; sc.p.sex = sex;
          n.firstName = sex === 'F' ? 'Aude' : 'Odon';
          freezing(sc, n);
          if (cold) incident(sc, 'grand_froid', undefined, 6);
          for (const wood of [0, 2]) {
            sc.p.inventory.wood = wood;
            only(sc.s, 'froid', sc.day);
            sc.s.affairs = [];
            const a = bornMoment(sc.s, sc.day, 0)!;
            a.variant = variant;
            expect(texts(sc.s, a)).not.toMatch(BAD);
          }
        }
        // incendie
        {
          const sc = scene(WINTER);
          const b = workshop(sc);
          const o = sc.s.characters[b.ownerId!];
          o.sex = sex; sc.p.sex = sex;
          incident(sc, 'incendie', b.id, 1);
          only(sc.s, 'incendie', sc.day);
          const a = bornMoment(sc.s, sc.day, 0.99)!;
          a.variant = variant;
          expect(texts(sc.s, a)).not.toMatch(BAD);
          chooseAffair(sc.s, a.id, variant === 0 ? 'deblayer' : 'donner');
          expect(a.outcome!.text).not.toMatch(BAD);
        }
        // champs (sécheresse et récolte)
        for (const kind of ['secheresse', 'recolte'] as const) {
          const sc = scene(WINTER, 8);
          const b = farm(sc);
          const o = sc.s.characters[b.ownerId!];
          o.sex = sex; sc.p.sex = sex;
          incident(sc, kind);
          only(sc.s, 'champs', sc.day);
          const a = bornMoment(sc.s, sc.day, 0)!;
          a.variant = variant;
          expect(texts(sc.s, a)).not.toMatch(BAD);
          chooseAffair(sc.s, a.id, 'travailler');
          expect(a.outcome!.text).not.toMatch(BAD);
        }
      }
    }
  });

  it('les dénouements du foyer sans feu se lisent sans faute', () => {
    for (const id of ['bois', 'pieces', 'rien']) {
      for (const sex of ['M', 'F'] as const) {
        const sc = scene(WINTER);
        const n = neighbour(sc);
        n.sex = sex; sc.p.sex = sex;
        freezing(sc, n);
        sc.p.inventory.wood = 2;
        only(sc.s, 'froid', sc.day);
        const a = bornMoment(sc.s, sc.day, 0)!;
        expect(chooseAffair(sc.s, a.id, id).ok).toBe(true);
        expect(a.outcome!.text).not.toMatch(BAD);
      }
    }
  });

  it('un incendie ou un aléa des champs ne touche pas au hasard du monde tant que le joueur n\'a pas choisi', () => {
    // Arrange
    const sc = scene(WINTER, 8);
    const b = workshop(sc);
    farm(sc);
    incident(sc, 'incendie', b.id, 1);
    incident(sc, 'secheresse');
    sc.s.momentMemo = { kinds: { fete: sc.day }, npcs: {} };
    let born = 0;
    for (let d = sc.day; d < sc.day + 10; d++) {
      // Act
      const rng = sc.s.rng;
      const a = bornMoment(sc.s, d);
      // Assert
      expect(sc.s.rng).toBe(rng);
      if (a) { born++; a.step = 'close'; }
    }
    expect(born).toBeGreaterThan(0);
  });
});
