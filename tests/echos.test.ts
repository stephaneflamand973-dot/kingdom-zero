// Story 017 (production/epics/kingdom-zero/story-017-echos.md) : les échos des petites affaires. Un choix laisse une
// trace chez la personne qu'il touche ; des semaines plus tard, elle revient, reconnaissante (un présent réel) ou
// rancunière (des ragots qui coûtent l'estime de ses proches). Fiche : design/gdd/quetes-en-cartes.md, § v1.2.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, ensureRelation, getRelation, checkIntegrity, businessesIn, logEvent,
  createLoan, bornMoment, momentCandidates, momentCard, chooseAffair, advanceMoment, echoGift, echoMemory, kin, RECIPES, dailyAffairs,
  ECHOS, MOMENTS, totalMoney,
} from '../src/engine';
import type { Affair, Business, Character, GameState, ItemId, MomentKind, MomentTrace } from '../src/engine';

const KINDS: MomentKind[] = ['pret', 'aumone', 'creance', 'querelle', 'noces', 'deuil', 'requete', 'des', 'rixe', 'cession', 'salaire', 'renvoi', 'malade', 'fete', 'merci', 'rancune', 'froid', 'incendie', 'champs', 'racket', 'represailles', 'invitation', 'lecon', 'commande', 'apprenti'];
/** Fautes d'accord ou d'élision déjà relevées en playtest (C2, C3) : aucune ne doit revenir dans un écho. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|\bque [AEIOUYÉÈÊÂÎÔÛ]/;

interface Scene { s: GameState; p: Character; sid: string; day: number }

/** Le premier matin à Valcendre : ni dette ni requête, le joueur libre sur la place, 500 d en poche, sans atout. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  p.money = 500;
  p.perks = [];
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return { s, p, sid, day: toDate(s.time).day };
}

/** Seule cette sorte peut naître ce jour-là : les autres viennent « d'être vues ». */
function only(s: GameState, kind: MomentKind, day: number): void {
  const memo = s.momentMemo ??= { kinds: {}, npcs: {} };
  memo.kinds = Object.fromEntries(KINDS.filter(k => k !== kind).map(k => [k, day]));
  memo.npcs = {};
}

/** Des habitants adultes de la place, ni parents du joueur, ni en route. */
function neighbours(sc: Scene): Character[] {
  return residents(sc.s, sc.sid).filter(c => c.alive && !c.isPlayer && c.age >= 18 && c.age < 60 && !kin(sc.s, sc.p, c) && c.activity.kind !== 'travel');
}

/** Un patron dont la caisse ne paie plus les ouvriers, qui apprécie le joueur ; son atelier a de quoi offrir. */
function troubledOwner(sc: Scene): { b: Business; o: Character; item: ItemId } {
  const b = businessesIn(sc.s, sc.sid).find(x => x.kind !== 'manor' && RECIPES[x.kind] && x.ownerId && !sc.s.characters[x.ownerId].isPlayer && x.employees.length > 0)!;
  const o = sc.s.characters[b.ownerId!];
  b.treasury = 0;
  o.money = 10;
  for (const t of ['genereux', 'avare', 'loyal', 'rancunier'] as const) o.traits = o.traits.filter(x => x !== t);
  const r = ensureRelation(sc.s, o.id, sc.p.id); r.affinity = 10; r.trust = 10;
  const item = Object.keys(RECIPES[b.kind]!.outputs)[0] as ItemId;
  return { b, o, item };
}

const traces = (s: GameState): MomentTrace[] => s.momentMemo?.traces ?? [];
const texts = (s: GameState, a: Affair): string => { const c = momentCard(s, a)!; return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].join(' | '); };

/** Une querelle d'hier entre deux voisins ; le joueur donne raison au second. Renvoie le perdant et le gagnant. */
function sideAgainst(sc: Scene): { loser: Character; winner: Character } {
  const [a, b] = neighbours(sc);
  ensureRelation(sc.s, a.id, sc.p.id).affinity = 5;
  ensureRelation(sc.s, b.id, sc.p.id).affinity = 0;
  for (const c of [a, b]) c.traits = c.traits.filter(x => x !== 'rancunier' && x !== 'loyal');
  logEvent(sc.s, { type: 'argument', actorId: a.id, targetId: b.id, locationId: sc.p.locationId, importance: 1, witnesses: [a.id, b.id], text: 'dispute' });
  only(sc.s, 'querelle', sc.day);
  const q = bornMoment(sc.s, sc.day, 0)!;
  expect(q.kind).toBe('querelle');
  expect(q.giverId).toBe(a.id);
  expect(chooseAffair(sc.s, q.id, 'contre').ok).toBe(true);
  return { loser: a, winner: b };
}

describe('Story 017 : un choix laisse une trace chez la personne qu\'il touche', () => {
  it('prêter laisse un bienfait au patron ; une querelle tranchée laisse un bienfait au gagnant et un tort au perdant', () => {
    // Arrange
    const sc = scene();
    const { o } = troubledOwner(sc);
    only(sc.s, 'pret', sc.day);
    const a = bornMoment(sc.s, sc.day, 0)!;
    // Act
    expect(chooseAffair(sc.s, a.id, 'preter').ok).toBe(true);
    const { loser, winner } = sideAgainst(sc);
    // Assert
    expect(traces(sc.s)).toEqual(expect.arrayContaining([
      expect.objectContaining({ npcId: o.id, sign: 1, kind: 'pret', choice: 'preter', amount: a.amount, day: sc.day, playerId: sc.p.id }),
      expect.objectContaining({ npcId: winner.id, sign: 1, kind: 'querelle', choice: 'raison', otherId: loser.id }),
      expect.objectContaining({ npcId: loser.id, sign: -1, kind: 'querelle', choice: 'tort', otherId: winner.id }),
    ]));
  });

  it('accorder un délai sur une échéance manquée laisse un bienfait au débiteur ; attendre n\'en laisse aucun', () => {
    // Arrange : un voisin te doit de l'argent et vient de manquer son échéance
    const sc = scene();
    const n = neighbours(sc)[0];
    const loan = createLoan(sc.s, sc.p, n, { ok: true, amount: 40, weeklyRate: 0.05, weeks: 4, totalDue: 48, installment: 12 }, 'pour essai', [])!;
    loan.missed = 1;
    loan.nextDueDay = sc.day + 5;
    const a = bornMoment(sc.s, sc.day, 0)!;
    expect(a.kind).toBe('creance');
    // Act
    expect(chooseAffair(sc.s, a.id, 'delai').ok).toBe(true);
    // Assert
    expect(traces(sc.s)).toEqual([expect.objectContaining({ npcId: n.id, sign: 1, kind: 'dette', choice: 'delai' })]);
  });
});

describe('Story 017 : des semaines plus tard, ils s\'en souviennent', () => {
  it('le patron renfloué revient trois semaines plus tard avec ce que produit son atelier, et les objets changent de mains au compte près', () => {
    // Arrange
    const sc = scene();
    const { b, o, item } = troubledOwner(sc);
    b.stock[item] = 40;
    only(sc.s, 'pret', sc.day);
    const loanCard = bornMoment(sc.s, sc.day, 0)!;
    chooseAffair(sc.s, loanCard.id, 'preter');
    const later = sc.day + 21;
    only(sc.s, 'merci', later);
    // Act
    const e = bornMoment(sc.s, later, 0)!;
    // Assert : la carte rappelle le geste, et offre le présent
    expect(e.kind).toBe('merci');
    expect(e.giverId).toBe(o.id);
    expect(e.echo).toMatchObject({ choice: 'preter', sign: 1 });
    const card = momentCard(sc.s, e)!;
    expect(card.text).toContain(`Il y a trois semaines, tu lui as prêté ${loanCard.amount} d`);
    expect(card.options.map(x => x.id)).toEqual(['accepter', 'garder']);
    const gift = echoGift(sc.s, o)!;
    expect(gift).toMatchObject({ item, from: 'stock', businessId: b.id });
    // accepter : le présent passe du stock de l'atelier au sac du joueur
    const mine = sc.p.inventory[item] ?? 0, stock = b.stock[item]!, money = totalMoney(sc.s);
    expect(chooseAffair(sc.s, e.id, 'accepter').ok).toBe(true);
    expect(sc.p.inventory[item]).toBe(mine + gift.qty);
    expect(b.stock[item]).toBe(stock - gift.qty);
    expect(totalMoney(sc.s)).toBe(money);
    expect(checkIntegrity(sc.s)).toEqual([]);
    // la trace a servi : elle ne reviendra pas
    expect(traces(sc.s).some(t => t.npcId === o.id && t.sign === 1)).toBe(false);
  });

  it('pas avant deux semaines, pas après huit, ni si la personne s\'est retournée contre toi depuis', () => {
    // Arrange
    const sc = scene();
    const { b, o, item } = troubledOwner(sc);
    b.stock[item] = 40;
    only(sc.s, 'pret', sc.day);
    chooseAffair(sc.s, bornMoment(sc.s, sc.day, 0)!.id, 'donner');
    const merci = (day: number) => momentCandidates(sc.s, sc.p, sc.sid, day).some(c => c.kind === 'merci' && c.giver.id === o.id);
    // Act / Assert
    expect(merci(sc.day + ECHOS.minDays - 1)).toBe(false);
    expect(merci(sc.day + ECHOS.minDays)).toBe(true);
    expect(merci(sc.day + ECHOS.maxDays)).toBe(true);
    expect(merci(sc.day + ECHOS.maxDays + 1)).toBe(false);
    getRelation(sc.s, o.id, sc.p.id).affinity = -5;
    expect(merci(sc.day + 20)).toBe(false);
    o.traits.push('loyal'); // un loyal n'oublie pas un bienfait, même fâché
    expect(merci(sc.day + 20)).toBe(true);
  });

  it('un pauvre offre ses dernières pièces ; « garde-les » les lui laisse et le touche davantage', () => {
    // Arrange : un affamé reçoit l'aumône ; trois semaines plus tard, il n'a toujours presque rien
    const sc = scene();
    const n = neighbours(sc).find(c => !businessesIn(sc.s, sc.sid).some(b => b.ownerId === c.id))!;
    n.money = 2; n.needs.hunger = 90; n.inventory = {};
    ensureRelation(sc.s, n.id, sc.p.id).affinity = 0;
    for (const t of ['genereux', 'avare'] as const) n.traits = n.traits.filter(x => x !== t);
    only(sc.s, 'aumone', sc.day);
    const alms = bornMoment(sc.s, sc.day, 0)!;
    alms.giverId = n.id; alms.targetId = n.id;
    expect(chooseAffair(sc.s, alms.id, 'pieces').ok).toBe(true);
    n.money = 3; n.inventory = {};
    only(sc.s, 'merci', sc.day + 18);
    const e = bornMoment(sc.s, sc.day + 18, 0)!;
    expect(e.giverId).toBe(n.id);
    const card = momentCard(sc.s, e)!;
    expect(card.text).toContain('tu lui as fait l’aumône');
    expect(card.text).toContain('presque rien');
    expect(card.options[0].label).toBe('Accepter ses 3 d');
    const before = getRelation(sc.s, n.id, sc.p.id).affinity;
    // Act
    expect(chooseAffair(sc.s, e.id, 'garder').ok).toBe(true);
    // Assert
    expect(n.money).toBe(3);
    expect(getRelation(sc.s, n.id, sc.p.id).affinity).toBe(before + ECHOS.thanks.decline[0]);
  });

  it('le perdant d\'une querelle colporte des ragots : « laisser dire » coûte l\'estime de ses proches, au compte près', () => {
    // Arrange : deux proches du perdant, l'un qui ne connaît guère le joueur, l'autre qui l'aime bien
    const sc = scene();
    const { loser, winner } = sideAgainst(sc);
    expect(getRelation(sc.s, loser.id, sc.p.id).affinity).toBeLessThan(0);
    const [c1, c2] = neighbours(sc).filter(c => c.id !== loser.id && c.id !== winner.id);
    ensureRelation(sc.s, c1.id, loser.id).affinity = 95;
    ensureRelation(sc.s, c2.id, loser.id).affinity = 90;
    ensureRelation(sc.s, c1.id, sc.p.id).affinity = 0;
    ensureRelation(sc.s, c2.id, sc.p.id).affinity = 50;
    const later = sc.day + 15;
    only(sc.s, 'rancune', later);
    const r = bornMoment(sc.s, later, 0)!;
    expect(r.kind).toBe('rancune');
    expect(r.giverId).toBe(loser.id);
    const card = momentCard(sc.s, r)!;
    expect(card.text).toContain(`tu as donné raison à ${winner.firstName} contre ${loser.sex === 'F' ? 'elle' : 'lui'}`);
    expect(card.options.map(o => o.id)).toEqual(['parler', 'reparer', 'laisser']);
    const p1 = { ...getRelation(sc.s, c1.id, sc.p.id) }, c2n = { ...getRelation(sc.s, c2.id, loser.id) };
    // Act
    expect(chooseAffair(sc.s, r.id, 'laisser').ok).toBe(true);
    // Assert : un vrai ragot, entendu par ses proches ; qui ne te connaît guère le croit, ton ami s'en prend au colporteur
    const ev = sc.s.events.filter(e => e.type === 'slander' && e.actorId === loser.id && e.targetId === sc.p.id).pop()!;
    expect(ev.witnesses).toEqual(expect.arrayContaining([c1.id, c2.id]));
    expect(ev.witnesses.length).toBeLessThanOrEqual(ECHOS.listeners + 1);
    expect(getRelation(sc.s, c1.id, sc.p.id)).toMatchObject({ affinity: p1.affinity - 4, trust: p1.trust - 8 });
    expect(getRelation(sc.s, c2.id, loser.id)).toMatchObject({ affinity: c2n.affinity - 3, trust: c2n.trust - 6 });
    expect(r.outcome?.ok).toBe(false);
  });

  it('réparer coûte la somme dite, au denier près, et apaise la rancune', () => {
    // Arrange
    const sc = scene();
    const { loser } = sideAgainst(sc);
    only(sc.s, 'rancune', sc.day + 15);
    const r = bornMoment(sc.s, sc.day + 15, 0)!;
    const before = getRelation(sc.s, loser.id, sc.p.id).affinity, mine = sc.p.money, his = loser.money;
    // Act
    expect(chooseAffair(sc.s, r.id, 'reparer').ok).toBe(true);
    // Assert
    expect(sc.p.money).toBe(mine - ECHOS.amends);
    expect(loser.money).toBe(his + ECHOS.amends);
    expect(getRelation(sc.s, loser.id, sc.p.id).affinity).toBe(before + ECHOS.reconcile[0]);
    expect(sc.s.events.some(e => e.type === 'slander' && e.actorId === loser.id)).toBe(false);
  });

  it('une rancune laissée sans réponse se dit quand même : à l\'échéance, les ragots courent', () => {
    // Arrange
    const sc = scene();
    const { loser } = sideAgainst(sc);
    only(sc.s, 'rancune', sc.day + 15);
    const r = bornMoment(sc.s, sc.day + 15, 0)!;
    // Act : le délai passe sans réponse
    sc.s.time = r.deadline;
    advanceMoment(sc.s, r);
    // Assert
    expect(r.step).toBe('close');
    expect(r.outcome?.text).toContain('à qui voulait l’entendre');
    expect(sc.s.events.some(e => e.type === 'slander' && e.actorId === loser.id && e.targetId === sc.p.id)).toBe(true);
  });

  it('une trace ne revient qu\'une fois, et la mémoire ne grossit pas au-delà de huit semaines', () => {
    // Arrange
    const sc = scene();
    const { b, o, item } = troubledOwner(sc);
    b.stock[item] = 40;
    only(sc.s, 'pret', sc.day);
    chooseAffair(sc.s, bornMoment(sc.s, sc.day, 0)!.id, 'donner');
    only(sc.s, 'merci', sc.day + 20);
    const e = bornMoment(sc.s, sc.day + 20, 0)!;
    e.step = 'close';
    // Act / Assert : plus d'écho de ce bienfait, même une fois la personne revenue disponible
    expect(momentCandidates(sc.s, sc.p, sc.sid, sc.day + 40).some(c => c.kind === 'merci' && c.giver.id === o.id)).toBe(false);
    // une vieille trace s'efface à la naissance suivante
    sc.s.momentMemo!.traces!.push({ npcId: o.id, playerId: sc.p.id, kind: 'aumone', choice: 'pain', sign: 1, day: sc.day, settlementId: sc.sid });
    bornMoment(sc.s, sc.day + ECHOS.maxDays + 1, 1);
    expect(traces(sc.s).some(t => t.day === sc.day)).toBe(false);
  });

  it('naître ne touche pas au hasard du monde', () => {
    // Arrange : des bienfaits chez six personnes, le tirage du jour laissé au moteur pendant quatre semaines
    const sc = scene();
    const { b, item } = troubledOwner(sc);
    b.stock[item] = 40;
    only(sc.s, 'pret', sc.day);
    chooseAffair(sc.s, bornMoment(sc.s, sc.day, 0)!.id, 'preter');
    for (const n of neighbours(sc).slice(0, 5)) {
      ensureRelation(sc.s, n.id, sc.p.id).affinity = 20;
      n.money = 200;
      sc.s.momentMemo!.traces!.push({ npcId: n.id, playerId: sc.p.id, kind: 'malade', choice: 'veiller', sign: 1, day: sc.day, settlementId: sc.sid });
    }
    only(sc.s, 'merci', sc.day + 20);
    let echoes = 0;
    for (let d = sc.day + 20; d < sc.day + 48; d++) {
      // Act
      const rng = sc.s.rng;
      const a = bornMoment(sc.s, d);
      // Assert : le hasard du monde n'a pas bougé, qu'un écho soit né ou non
      expect(sc.s.rng).toBe(rng);
      if (a) { if (a.kind === 'merci') echoes++; a.step = 'close'; }
    }
    expect(echoes).toBeGreaterThan(0);
  });
});

describe('Story 017 : les échos parlent juste', () => {
  /** Tous les souvenirs possibles, pour un joueur et une personne de chaque sexe, et un tiers au prénom en voyelle. */
  it('chaque souvenir s\'accorde et s\'élide (« tu l’as veillée », « à la mort d’Aude », « qu’elle »)', () => {
    // Arrange
    const sc = scene();
    const [n, o] = neighbours(sc);
    o.firstName = 'Aude'; o.sex = 'F';
    const choices: [MomentTrace['kind'], string, 1 | -1][] = [
      ['pret', 'preter', 1], ['pret', 'donner', 1], ['pret', 'refuser', -1], ['aumone', 'pain', 1], ['aumone', 'pieces', 1],
      ['dette', 'delai', 1], ['dette', 'exiger', -1], ['dette', 'nature', -1], ['querelle', 'raison', 1], ['querelle', 'tort', -1],
      ['querelle', 'paix', 1], ['noces', 'present', 1], ['deuil', 'aider', 1], ['deuil', 'condoleances', 1], ['des', 'tricheur', -1],
      ['rixe', 'rosse', -1], ['salaire', 'payer', 1], ['salaire', 'donner', 1], ['salaire', 'avancer', 1], ['salaire', 'plaider', 1],
      ['salaire', 'promettre', -1], ['salaire', 'renvoyer', -1], ['renvoi', 'embaucher', 1], ['renvoi', 'recommander', 1],
      ['renvoi', 'donner', 1], ['malade', 'veiller', 1], ['malade', 'pain', 1],
      // story 018 : les aléas du monde
      ['froid', 'bois', 1], ['froid', 'pieces', 1], ['incendie', 'deblayer', 1], ['incendie', 'donner', 1], ['champs', 'travailler', 1],
      // story 019 : le racket (la tierce personne est le chef de la bande)
      ['racket', 'plainte', 1], ['racket', 'rendre', 1],
    ];
    const seen: string[] = [];
    for (const ps of ['M', 'F'] as const) for (const ns of ['M', 'F'] as const) {
      sc.p.sex = ps; n.sex = ns;
      for (const [kind, choice, sign] of choices) for (const variant of [0, 1]) {
        const tr: MomentTrace = { npcId: n.id, playerId: sc.p.id, kind, choice, sign, day: sc.day, settlementId: sc.sid, otherId: o.id, amount: 40 };
        // Act : chacun des deux textes de la carte
        const memory = echoMemory(sc.s, tr);
        const a: Affair = { id: 'test', kind: sign > 0 ? 'merci' : 'rancune', giverId: n.id, targetId: n.id, settlementId: sc.sid, playerId: sc.p.id,
          step: 'offre', deadline: sc.s.time + 9999, createdTime: sc.s.time, choices: [], echo: tr, showFrom: sc.s.time + 28 * 1440, variant };
        n.money = 100;
        const all = `${memory} | ${texts(sc.s, a)}`;
        // Assert
        expect(memory.length).toBeGreaterThan(10);
        expect(all).not.toMatch(BAD);
        seen.push(all);
      }
    }
    const joined = seen.join('\n');
    expect(joined).toContain('tu l’as veillée quand elle avait la fièvre');
    expect(joined).toContain('tu es venue la voir à la mort d’Aude');
    expect(joined).toContain('tu as obtenu d’Aude qu’elle lui paie ses gages');
    expect(joined).toContain('Il y a quatre semaines');
    expect(joined).toContain('que tu es une usurière');
    expect(joined).toContain('tu l’as aidée à se chauffer quand elle grelottait sans feu');
    expect(joined).toContain('tu es venue lui prêter tes bras aux champs');
    expect(joined).toContain('tu as porté plainte contre Aude, qui la rançonnait');
    expect(joined).toContain('tu lui as rendu les 40 d qu’Aude lui avait extorqués');
  });
});

describe('Story 017 : le rythme reste celui des petites affaires', () => {
  it('les échos comptent dans le même plafond : deux nés cette semaine, plus rien ne naît', () => {
    // Arrange : une personne aidée il y a trois semaines attend de te remercier, et deux échos sont déjà nés cette semaine
    const sc = scene();
    const [n, m1, m2] = neighbours(sc);
    ensureRelation(sc.s, n.id, sc.p.id).affinity = 20;
    n.money = 200;
    sc.s.momentMemo = { kinds: {}, npcs: {}, traces: [{ npcId: n.id, playerId: sc.p.id, kind: 'malade', choice: 'veiller', sign: 1, day: sc.day, settlementId: sc.sid }] };
    const day = sc.day + 21, t = day * 1440 - 360;
    only(sc.s, 'merci', day);
    const past = (giver: Character): Affair => ({ id: `vu-${giver.id}`, kind: 'merci', giverId: giver.id, targetId: giver.id, settlementId: sc.sid,
      playerId: sc.p.id, step: 'close', deadline: t, createdTime: t, choices: ['Accepter'] });
    sc.s.affairs = [past(m1), past(m2)];
    expect(MOMENTS.weeklyMax).toBe(2);
    // Act / Assert : le plafond tient
    expect(bornMoment(sc.s, day, 0)).toBeUndefined();
    // et ce n'est pas faute de matière : un seul écho dans la semaine, la carte naît
    sc.s.affairs = [past(m1)];
    expect(bornMoment(sc.s, day, 0)?.kind).toBe('merci');
  });

  it('La dette entre dans le même plafond : deux affaires nées cette semaine, l\'offre attend qu\'une place se libère', () => {
    // Arrange : un créancier qui apprécie le joueur voit une première échéance manquée (la source de La dette)
    const sc = scene();
    const [lender, borrower, m1, m2] = neighbours(sc);
    const loan = createLoan(sc.s, lender, borrower, { ok: true, amount: 20, weeklyRate: 0, weeks: 2, totalDue: 20, installment: 10 }, 'pour un prêt', [])!;
    loan.missed = 1;
    loan.nextDueDay = sc.day + 6;
    const r = ensureRelation(sc.s, lender.id, sc.p.id); r.affinity = 20; r.trust = 15;
    lender.locationId = sc.p.locationId;
    const past = (giver: Character): Affair => ({ id: `vu-${giver.id}`, kind: 'des', giverId: giver.id, targetId: giver.id, settlementId: sc.sid,
      playerId: sc.p.id, step: 'close', deadline: sc.s.time, createdTime: sc.s.time, choices: ['Miser 5 d'] });
    sc.s.affairs = [past(m1), past(m2)];
    sc.s.momentMemo = { kinds: { fete: sc.day }, npcs: {} }; // la fête de saison du premier jour est déjà passée
    // Act / Assert : pas d'offre cette fois
    dailyAffairs(sc.s);
    expect(sc.s.affairs.some(a => a.kind === 'dette')).toBe(false);
    // une place se libère : l'échéance est toujours manquée, l'offre naît
    sc.s.affairs = [past(m1)];
    dailyAffairs(sc.s);
    expect(sc.s.affairs.filter(a => a.kind === 'dette')).toEqual([expect.objectContaining({ step: 'offre', giverId: lender.id, loanId: loan.id })]);
  });
});
