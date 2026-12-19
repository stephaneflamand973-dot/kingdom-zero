// Story 016 (production/epics/kingdom-zero/story-016-petites-affaires.md) : les petites affaires, des cartes à une
// seule étape nées des faits du jour autour du joueur. Fiche : design/gdd/quetes-en-cartes.md, § v1.1.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, ensureRelation, getRelation, checkIntegrity, advanceTime,
  businessesIn, liveDays, logEvent, createLoan, transferBusiness, bornMoment, momentCandidates, momentCard, recordIOU, fireEmployee,
  pendingAffairCard, chooseAffair, affairJournal, dailyAffairs, killCharacter, kin, fullName, MOMENTS, STORY_CHAPTERS,
} from '../src/engine';
import type { Affair, Business, Character, GameState, MomentKind } from '../src/engine';

const KINDS: MomentKind[] = ['pret', 'aumone', 'creance', 'querelle', 'noces', 'deuil', 'requete', 'des', 'rixe', 'cession', 'salaire', 'renvoi', 'malade', 'fete', 'merci', 'rancune', 'froid', 'incendie', 'champs', 'racket', 'represailles', 'invitation', 'lecon', 'commande', 'apprenti'];

interface Scene { s: GameState; p: Character; sid: string; day: number }

/** Le premier matin à Valcendre : aucune dette ni requête en cours, le joueur libre sur la place, 500 d en poche. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  p.money = 500;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return { s, p, sid, day: toDate(s.time).day };
}

/** Seule cette sorte peut naître aujourd'hui : les autres viennent « d'être vues » (délai de retour en cours) ;
 *  la rotation des textes, elle, se poursuit. */
function only(s: GameState, kind: MomentKind, day: number): void {
  s.momentMemo = { kinds: Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day])), npcs: {}, turns: s.momentMemo?.turns };
}

/** Un patron de la place, dont la caisse ne paie plus les ouvriers, qui connaît le joueur et l'apprécie. */
function troubledOwner(sc: Scene): { b: Business; o: Character } {
  const b = businessesIn(sc.s, sc.sid).find(x => x.kind !== 'manor' && x.ownerId && !sc.s.characters[x.ownerId].isPlayer && x.employees.length > 0)!;
  const o = sc.s.characters[b.ownerId!];
  b.treasury = 0;
  o.money = 10;
  const r = ensureRelation(sc.s, o.id, sc.p.id); r.affinity = 10; r.trust = 10;
  return { b, o };
}

const lastOption = (s: GameState, a: Affair): string => momentCard(s, a)!.options.filter(o => !o.disabled).slice(-1)[0].id;

describe('Story 016 : chaque petite affaire naît d\'un fait réel', () => {
  it('un patron à court qui t\'apprécie demande un prêt ; un inconnu, ou une caisse pleine, non', () => {
    // Arrange
    const sc = scene();
    const { b, o } = troubledOwner(sc);
    // Act / Assert : le fait (caisse vide, patron qui te connaît) fait le candidat
    const seed = momentCandidates(sc.s, sc.p, sc.sid, sc.day).find(c => c.kind === 'pret' && c.giver.id === o.id);
    expect(seed?.businessId).toBe(b.id);
    expect(seed!.amount).toBeGreaterThanOrEqual(MOMENTS.loan.min);
    expect(seed!.amount).toBeLessThanOrEqual(MOMENTS.loan.max);
    // sans ce fait, rien
    getRelation(sc.s, o.id, sc.p.id).affinity = -20;
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'pret' && c.giver.id === o.id)).toBe(false);
    getRelation(sc.s, o.id, sc.p.id).affinity = 10;
    b.treasury = 100_000;
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day).some(c => c.kind === 'pret' && c.giver.id === o.id)).toBe(false);
  });

  it('une naissance ne touche pas au hasard du monde : tant que le joueur n\'a pas choisi, le monde suit son cours', () => {
    // Arrange : de la matière tous les jours (un patron à court), le tirage du jour laissé au moteur
    const sc = scene();
    troubledOwner(sc);
    let born = 0;
    for (let d = sc.day; d < sc.day + 28; d++) {
      // Act
      const rng = sc.s.rng;
      const a = bornMoment(sc.s, d);
      // Assert : le hasard du monde n'a pas bougé, qu'une carte soit née ou non
      expect(sc.s.rng).toBe(rng);
      if (a) { born++; a.step = 'close'; }
    }
    expect(born).toBeGreaterThan(1);
  });

  it('un ouvrier impayé de ton propre atelier vient réclamer ses gages, et les payer règle l\'arriéré au denier près', () => {
    // Arrange : l'atelier est à toi, sa caisse est vide, un ouvrier attend 12 d
    const sc = scene();
    const b = businessesIn(sc.s, sc.sid).find(x => x.kind !== 'manor' && x.ownerId && x.employees.length >= 1)!;
    transferBusiness(sc.s, b, sc.p, sc.s.characters[b.ownerId!]);
    const w = sc.s.characters[b.employees.find(id => !sc.s.characters[id].isPlayer)!];
    w.unpaidWages = 12;
    b.treasury = 0;
    logEvent(sc.s, { type: 'unpaid', actorId: sc.p.id, targetId: w.id, businessId: b.id, locationId: b.locationId, importance: 2, text: 'La caisse est vide.' });
    only(sc.s, 'salaire', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'salaire', giverId: w.id, targetId: sc.p.id });
    expect(momentCard(sc.s, a)!.options.map(o => o.id)).toEqual(['payer', 'promettre', 'renvoyer']);
    const purse = sc.p.money, wage = w.money;
    expect(chooseAffair(sc.s, a.id, 'payer').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - 12);
    expect(w.money).toBeGreaterThanOrEqual(wage + 12 - 5); // (il peut s'acheter à manger dans les dix minutes)
    expect(w.unpaidWages).toBe(0);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('une place perdue : si ton atelier n\'embauche pas, la recommandation reste visible, grisée, et dit pourquoi (C5)', () => {
    // Arrange : le joueur travaille dans un atelier plein, tenu par un habitant ; un voisin qui le connaît vient d'être renvoyé
    const sc = scene();
    const [b, b2] = businessesIn(sc.s, sc.sid).filter(x => x.kind !== 'manor' && x.ownerId && !sc.s.characters[x.ownerId].isPlayer && x.employees.length > 0);
    sc.p.employerId = b.id; b.employees.push(sc.p.id);
    b.maxWorkers = b.employees.length; // plein : on n'embauche pas
    const w = sc.s.characters[b2.employees.find(id => !sc.s.characters[id].isPlayer && sc.s.characters[id].age < 65)!];
    const r = ensureRelation(sc.s, w.id, sc.p.id); r.affinity = 10; r.trust = 10;
    fireEmployee(sc.s, b2, w, 'pour essai');
    only(sc.s, 'renvoi', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Assert
    expect(a).toMatchObject({ kind: 'renvoi', giverId: w.id });
    const rec = momentCard(sc.s, a)!.options.find(o => o.id === 'recommander');
    expect(rec?.disabled).toContain('n’embauche pas en ce moment');
    expect(chooseAffair(sc.s, a.id, 'recommander').ok).toBe(false);
    // dès que l'atelier embauche, la recommandation s'ouvre
    b.maxWorkers = b.employees.length + 2;
    b.lastStaffChangeDay = sc.day - 10;
    b.treasury = 100_000; // une caisse qui déborde fait embaucher
    expect(momentCard(sc.s, a)!.options.find(o => o.id === 'recommander')?.disabled).toBeUndefined();
  });

  it('une requête vient en personne : l\'accepter t\'engage, comme depuis l\'onglet Requêtes', () => {
    const sc = scene();
    const giver = residents(sc.s, sc.sid).find(c => c.alive && !c.isPlayer && c.age >= 20 && c.activity.kind !== 'travel')!;
    const far = sc.s.settlementOrder.find(x => x !== sc.sid)!;
    sc.s.quests = [{ id: 'q-test', kind: 'nouvelles', giverId: giver.id, settlementId: far, reward: 12, text: 'Va relever les prix et reviens.', offeredDay: sc.day, deadlineDay: sc.day + 12, status: 'offerte' }];
    only(sc.s, 'requete', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'requete', questId: 'q-test', giverId: giver.id });
    expect(chooseAffair(sc.s, a.id, 'accepter').ok).toBe(true);
    expect(sc.s.quests[0].status).toBe('acceptee');
    expect(a.step).toBe('close');
  });
});

describe('Story 016 : les choix agissent par le moteur, au denier près', () => {
  it('prêter : la somme passe du joueur à la caisse du patron, et le prêt est au nom du joueur', () => {
    // Arrange
    const sc = scene();
    const { b, o } = troubledOwner(sc);
    only(sc.s, 'pret', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const amount = a.amount!;
    const purse = sc.p.money, till = b.treasury;
    // Act
    expect(chooseAffair(sc.s, a.id, 'preter').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(purse - amount);
    expect(b.treasury).toBeGreaterThanOrEqual(till + amount - b.wage * b.employees.length); // au plus une heure de gages versée depuis
    const loan = sc.s.loans.find(l => l.lenderId === sc.p.id && l.borrowerId === o.id)!;
    expect(loan).toMatchObject({ principal: amount, totalDue: Math.round(amount * 1.2), status: 'active', missed: 0 });
    expect(a.step).toBe('close');
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('donner plutôt que prêter : le quart de la somme part, et les témoins l\'apprennent', () => {
    const sc = scene();
    const { o } = troubledOwner(sc);
    const w = residents(sc.s, sc.sid).find(c => c.alive && !c.isPlayer && c.id !== o.id && c.age >= 16)!;
    w.locationId = sc.p.locationId; w.activity = { kind: 'idle', locationId: sc.p.locationId, since: sc.s.time };
    const r = ensureRelation(sc.s, w.id, sc.p.id); r.affinity = 0; r.trust = 0;
    only(sc.s, 'pret', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    const gift = Math.max(5, Math.round(a.amount! * MOMENTS.gifts.loanGiftShare / 5) * 5);
    chooseAffair(sc.s, a.id, 'donner');
    expect(sc.p.money).toBe(500 - gift);
    expect(getRelation(sc.s, w.id, sc.p.id).affinity).toBeGreaterThanOrEqual(4);
  });

  it('une échéance manquée envers le joueur revient en carte sans tirage ; un délai repousse l\'échéance de 14 jours', () => {
    // Arrange : le joueur a prêté 40 d, l'emprunteur vient de manquer son échéance
    const sc = scene();
    const { o } = troubledOwner(sc);
    const loan = createLoan(sc.s, sc.p, o, { ok: true, amount: 40, weeklyRate: 0.05, weeks: 4, totalDue: 48, installment: 12 }, 'pour essai')!;
    loan.missed = 1;
    loan.nextDueDay = sc.day + 6;
    // Act : le tirage du jour échoue, la créance vient quand même
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    expect(a).toMatchObject({ kind: 'creance', giverId: o.id, loanId: loan.id });
    chooseAffair(sc.s, a.id, 'delai');
    // Assert : le délai est accordé, et l'affaire devient « La dette », côté créancier
    expect(loan.nextDueDay).toBe(sc.day + 20);
    expect(loan.missed).toBe(0);
    expect(a).toMatchObject({ kind: 'dette', step: 'attente', mode: 'rachat', giverId: sc.p.id });
    expect(affairJournal(sc.s).find(x => x.id === a.id)!.title).toBe(`Ce que te doit ${o.firstName}`);
  });

  it('les dés : la mise change de main (ou personne ne gagne), rien ne se crée', () => {
    const sc = scene();
    only(sc.s, 'des', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a.kind).toBe('des');
    const purse = sc.p.money;
    expect(chooseAffair(sc.s, a.id, 'petite').ok).toBe(true);
    expect([purse - MOMENTS.dice.small, purse, purse + MOMENTS.dice.small]).toContain(sc.p.money);
    expect(checkIntegrity(sc.s)).toEqual([]);
  });

  it('une bagarre à mains nues laisse des plumes, mais personne n\'y meurt', () => {
    const sc = scene();
    const n = residents(sc.s, sc.sid).find(c => c.alive && !c.isPlayer && c.age >= 18 && c.age <= 60 && c.activity.kind !== 'travel')!;
    ensureRelation(sc.s, n.id, sc.p.id).affinity = -40;
    only(sc.s, 'rixe', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a).toMatchObject({ kind: 'rixe', giverId: n.id });
    sc.p.health = 18; n.health = 18; // déjà mal en point tous les deux : le plancher doit tenir
    expect(chooseAffair(sc.s, a.id, 'battre').ok).toBe(true);
    expect(sc.p.alive && n.alive).toBe(true);
    expect(sc.p.health).toBeGreaterThanOrEqual(15);
    expect(n.health).toBeGreaterThanOrEqual(15);
  });
});

describe('Story 016 : la langue des cartes (playtest du 13 décembre, C1 et C2)', () => {
  /** « s’elle » (on écrit « si elle »), « à le », « de le », « à les », « de les », « de Odon » : jamais. */
  const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]/;
  const texts = (s: GameState, a: Affair): string => {
    const c = momentCard(s, a) ?? pendingAffairCard(s);
    return [c!.title, c!.text, ...c!.options.flatMap(o => [o.label, o.detail ?? ''])].join(' | ');
  };

  it('le prêt demandé par une patronne : « si elle », et « jusqu’au » devant l’atelier', () => {
    // Arrange : la patronne d'un atelier qui porte l'article « le » (le Fournil…, le Moulin…)
    const sc = scene();
    const b = businessesIn(sc.s, sc.sid).find(x => x.kind !== 'manor' && x.ownerId && !sc.s.characters[x.ownerId].isPlayer && x.employees.length > 0)!;
    const o = sc.s.characters[b.ownerId!];
    o.sex = 'F';
    b.name = 'Fournil de Perrine';
    b.treasury = 0; o.money = 10;
    const r = ensureRelation(sc.s, o.id, sc.p.id); r.affinity = 10; r.trust = 10;
    only(sc.s, 'pret', sc.day);
    // Act
    const a = bornMoment(sc.s, sc.day, 0)!;
    const all = texts(sc.s, a);
    // Assert
    expect(all).not.toMatch(BAD);
    expect(all).toContain('Si elle fait défaut');
    expect(all).toContain('jusqu’au Fournil de Perrine');
    chooseAffair(sc.s, a.id, 'preter');
    expect(a.outcome!.text).not.toMatch(BAD);
    expect(a.outcome!.text).toContain('si elle manque une échéance');
  });

  it('une emprunteuse en retard, envers le joueur ou envers un autre : « si elle la manque », « si elle manque encore »', () => {
    // Arrange : le joueur a prêté à une femme, qui manque son échéance
    const sc = scene();
    const [w1, w2, lender] = residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && c.activity.kind !== 'travel');
    w1.sex = 'F'; w2.sex = 'F';
    w1.firstName = 'Aude'; w2.firstName = 'Isabeau'; // des prénoms qui s'élident : « d’Aude », « d’Isabeau »
    const mine = createLoan(sc.s, sc.p, w1, { ok: true, amount: 40, weeklyRate: 0.05, weeks: 4, totalDue: 48, installment: 12 }, 'pour essai')!;
    mine.missed = 1; mine.nextDueDay = sc.day + 6;
    // Act / Assert : la créance du joueur
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    expect(a.kind).toBe('creance');
    expect(texts(sc.s, a)).not.toMatch(BAD);
    expect(texts(sc.s, a)).toContain('si elle la manque aussi');
    expect(momentCard(sc.s, a)!.title).toBe('L’échéance d’Aude');
    // Act / Assert : La dette, quand un créancier vient demander au joueur d'aller réclamer
    sc.s.affairs = []; sc.s.momentMemo = undefined; mine.status = 'repaid';
    const loan = recordIOU(sc.s, lender, w2, 20, 'pour un prêt')!;
    loan.missed = 1; loan.nextDueDay = sc.day + 6;
    const rl = ensureRelation(sc.s, lender.id, sc.p.id); rl.affinity = 20; rl.trust = 15;
    dailyAffairs(sc.s);
    const d = sc.s.affairs!.find(x => x.kind === 'dette')!;
    const card = pendingAffairCard(sc.s)!;
    expect(card.affairId).toBe(d.id);
    expect(card.text).not.toMatch(BAD);
    expect(card.text).toContain('si elle manque encore');
    expect(card.title).toBe('La dette d’Isabeau');
  });

  it('les délais se disent « d’ici » : « d’ici 12 jours », jamais « avant dans 12 jours » (C4)', () => {
    // Arrange : une requête à rendre dans 12 jours
    const sc = scene();
    const [giver, lender, debtor] = residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && c.activity.kind !== 'travel');
    const far = sc.s.settlementOrder.find(x => x !== sc.sid)!;
    sc.s.quests = [{ id: 'q-test', kind: 'nouvelles', giverId: giver.id, settlementId: far, reward: 12, text: 'Va relever les prix et reviens.', offeredDay: sc.day, deadlineDay: sc.day + 12, status: 'offerte' }];
    only(sc.s, 'requete', sc.day);
    // Act / Assert : la carte et le Journal
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(texts(sc.s, a)).toContain('d’ici 12 jours');
    expect(texts(sc.s, a)).not.toMatch(/avant (dans|aujourd)/);
    expect(affairJournal(sc.s).find(x => x.id === a.id)!.hint).not.toMatch(/avant (dans|aujourd)/);
    // Arrange : La dette, quand la prochaine échéance est loin (un délai a déjà été accordé)
    chooseAffair(sc.s, a.id, 'refuser');
    const loan = recordIOU(sc.s, lender, debtor, 20, 'pour un prêt')!;
    loan.missed = 1; loan.nextDueDay = sc.day + 20;
    const rl = ensureRelation(sc.s, lender.id, sc.p.id); rl.affinity = 20; rl.trust = 15;
    dailyAffairs(sc.s);
    const d = sc.s.affairs!.find(x => x.kind === 'dette')!;
    // Act / Assert
    expect(affairJournal(sc.s).find(x => x.id === d.id)!.hint).toContain('d’ici 20 jours');
    const r = chooseAffair(sc.s, d.id, 'rachat');
    expect(r.ok).toBe(true);
    expect(r.message).toContain('d’ici 20 jours');
    expect(r.message).not.toMatch(/avant (dans|aujourd)/);
  });

  it('les dés disent quel total est le tien', () => {
    // Arrange / Act : plusieurs parties, contre des adversaires différents (les jours passent entre deux)
    const sc = scene();
    const seen: string[] = [];
    for (let d = sc.day; d < sc.day + 40 && seen.length < 4; d++) {
      only(sc.s, 'des', d);
      sc.s.affairs = [];
      const a = bornMoment(sc.s, d, 0);
      if (!a) continue;
      seen.push(chooseAffair(sc.s, a.id, 'petite').message);
    }
    // Assert
    expect(seen.length).toBeGreaterThan(1);
    for (const m of seen) expect(m).toMatch(/^(Tes \d+ contre ses \d+ : tu|Ses \d+ contre tes \d+ : |\d+ partout)/);
  });

  it('quatre défis aux dés de suite s\'ouvrent sur quatre phrases différentes (playtest du 13 décembre, story 017, C2)', () => {
    // Arrange : des défis qui se suivent, lancés par des joueurs différents
    const sc = scene();
    const openings: string[] = [];
    // Act
    for (let d = sc.day; d < sc.day + 60 && openings.length < 4; d++) {
      only(sc.s, 'des', d);
      sc.s.affairs = [];
      const a = bornMoment(sc.s, d, 0);
      if (!a) continue;
      expect(texts(sc.s, a)).not.toMatch(BAD);
      const g = sc.s.characters[a.giverId];
      openings.push(momentCard(sc.s, a)!.text.split(fullName(g)).join('X').replace(/\b(Il|Elle|il|elle)\b/g, '·'));
    }
    // Assert : le même défi ne revient pas avant les trois autres
    expect(openings).toHaveLength(4);
    expect(new Set(openings).size).toBe(4);
  });
});

describe('Story 016 : le rythme (fiche § v1.1)', () => {
  it('une seule petite affaire en attente à la fois, et au plus deux sur sept jours', () => {
    // Arrange : de la matière pour plusieurs sortes (un patron à court, un affamé, des joueurs de dés)
    const sc = scene();
    troubledOwner(sc);
    const poor = residents(sc.s, sc.sid).find(c => c.alive && !c.isPlayer && c.age >= 16 && c.activity.kind !== 'travel' && !c.employerId)!;
    poor.money = 0; poor.needs.hunger = 80; poor.inventory = {};
    sc.s.momentMemo = { kinds: { fete: sc.day }, npcs: {} };
    // Act / Assert : une carte en attente bloque la suivante
    const first = bornMoment(sc.s, sc.day, 0)!;
    expect(first).toBeDefined();
    expect(bornMoment(sc.s, sc.day + 1, 0)).toBeUndefined();
    // on répond aussitôt (refus) : il en naît encore une, puis plus rien de la semaine
    let born = 1;
    for (let d = sc.day + 1; d < sc.day + 7; d++) {
      for (const a of sc.s.affairs!) if (a.step === 'offre') chooseAffair(sc.s, a.id, lastOption(sc.s, a));
      if (bornMoment(sc.s, d, 0)) born++;
    }
    expect(born).toBe(MOMENTS.weeklyMax);
  });

  it('la fête de saison vient à date fixe, sans tirage, et se montre le soir', () => {
    const sc = scene();
    expect(toDate(sc.s.time).dayOfSeason).toBe(1); // le premier jour du printemps
    const a = bornMoment(sc.s, sc.day, 0.99)!;
    expect(a.kind).toBe('fete');
    expect(pendingAffairCard(sc.s)).toBeUndefined(); // le matin, pas encore
    while (toDate(sc.s.time).hour < 18) { sc.p.needs.hunger = 0; sc.p.needs.energy = 100; advanceTime(sc.s, 60); }
    expect(pendingAffairCard(sc.s)?.affairId).toBe(a.id);
    // un autre jour, sans fait ni tirage réussi, rien ne naît
    chooseAffair(sc.s, a.id, 'rentrer');
    expect(bornMoment(sc.s, sc.day + 3, 0.99)).toBeUndefined();
  });

  it('une carte laissée sans réponse se referme à son délai, sans reproche, et reste au Journal', () => {
    const sc = scene();
    only(sc.s, 'des', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    while (toDate(sc.s.time).day <= sc.day) { sc.p.needs.hunger = 0; sc.p.needs.energy = 100; advanceTime(sc.s, 60); }
    expect(a.step).toBe('close');
    expect(a.outcome?.text).toBe('L’occasion est passée.');
    expect(affairJournal(sc.s).find(x => x.id === a.id)).toMatchObject({ done: true, status: 'Laissée passer' });
  });

  it('« Vivre une semaine » s\'arrête pour une petite affaire avant son délai, et ne tranche pas à ta place', () => {
    const sc = scene();
    troubledOwner(sc);
    only(sc.s, 'pret', sc.day);
    sc.s.affairs = [];
    // le récit du joueur est déjà achevé : aucun chapitre ne s'intercale (il arrêterait le pilote, lui aussi)
    sc.s.story = { heroId: sc.p.id, houseId: '', next: STORY_CHAPTERS, lastDay: 0, choices: [], flags: [] };
    const a = bornMoment(sc.s, sc.day, 0)!;
    dailyAffairs(sc.s); // (rien d'autre ne naît : une carte attend déjà)
    const r = liveDays(sc.s, 7);
    expect(r.message).toContain('Une affaire t’attend');
    expect(sc.s.time).toBeLessThan(a.deadline);
    expect(a.choices).toEqual([]);
    expect(pendingAffairCard(sc.s)?.affairId).toBe(a.id);
  });
});

describe('Story 016 : une carte ne parle jamais d\'un mort comme d\'un vivant (playtest du 13 décembre, story 017, C1)', () => {
  it('un malade mort avant que sa carte s\'ouvre : plus de carte, plus d\'arrêt du pilote, et la miche reste dans ta besace', () => {
    // Arrange : un voisin qui t'apprécie a la fièvre ; la carte « X est malade » est née ce matin
    const sc = scene();
    const n = residents(sc.s, sc.sid).find(c => c.alive && !c.isPlayer && c.age >= 18 && c.age < 60 && !kin(sc.s, sc.p, c))!;
    n.sick = 30;
    ensureRelation(sc.s, n.id, sc.p.id).affinity = 10;
    logEvent(sc.s, { type: 'sickness', actorId: n.id, locationId: sc.p.locationId, importance: 1, witnesses: [], text: 'fièvre' });
    sc.p.inventory.bread = 2;
    only(sc.s, 'malade', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a.kind).toBe('malade');
    expect(momentCard(sc.s, a)).toBeDefined();
    // Act : la fièvre l'emporte avant le soir
    killCharacter(sc.s, n, 'de maladie');
    sc.s.time = a.showFrom!;
    // Assert
    expect(momentCard(sc.s, a)).toBeUndefined();
    expect(pendingAffairCard(sc.s)?.affairId).not.toBe(a.id);
    expect(chooseAffair(sc.s, a.id, 'pain').ok).toBe(false);
    expect(sc.p.inventory.bread).toBe(2);
  });
});
