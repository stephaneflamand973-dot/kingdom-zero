// Story 038 — la couronne : un roi élu par les seigneurs, la campagne (plaider, acheter des voix), le bailli du
// soutien vainqueur, les décrets et les baillis du roi joueur.
import { describe, expect, it } from 'vitest';
import {
  _crown, addWanted, appointBailli, appointRefusal, buyVote, canvass, canvassRefusal, computeUnrest, COURONNE, createWorld,
  dailyChronicle, declareWar, electorHouses, getRelation, holdElection, issueDecree, decreeRefusal, kingsPeace, modifyRelation,
  preference, rangMot, settlementIdOf, supportCandidate, supportRefusal, tally, totalMoney, voteOf, weeklyCrown, weeklyGovernance,
  type GameState,
} from '../src/engine';
import { toDate } from '../src/engine/time';

/** Le monde de la graine 42 : Delaval (2 terres), Morin (2 terres), Roche et Clairval (1 terre chacune). */
function world() {
  const s = createWorld(42);
  const p = s.characters.player;
  p.perks = []; // pas de beau parleur : les gains d'estime sont ceux du réglage
  p.money = 1000;
  const H = { delaval: s.orgs.h_delaval, roche: s.orgs.h_roche, morin: s.orgs.h_morin, clairval: s.orgs.h_clairval };
  const L = {
    delaval: s.characters[H.delaval.leaderId!], roche: s.characters[H.roche.leaderId!],
    morin: s.characters[H.morin.leaderId!], clairval: s.characters[H.clairval.leaderId!],
  };
  for (const l of Object.values(L)) l.perks = [];
  return { s, p, H, L };
}

/** Estime nulle entre toutes les maisons et tous les seigneurs : seules comptent les terres (et l'argent). */
function flatten(s: GameState) {
  const houses = electorHouses(s);
  for (const a of houses) for (const b of houses) if (a !== b) {
    a.relations[b.id] = 0;
    modifyRelation(s, a.leaderId!, b.leaderId!, 0, 0).affinity = 0;
  }
}

/** Le joueur rejoint un seigneur (même lieu, éveillé). */
function meet(s: GameState, lordId: string) {
  const p = s.characters.player, l = s.characters[lordId];
  p.locationId = l.locationId;
  l.activity = { kind: 'idle', locationId: l.locationId, since: s.time, note: 'Libre' };
}

/** Le joueur devient seigneur de la Maison de Morin, et roi. */
function crownPlayer(s: GameState) {
  weeklyCrown(s);
  const p = s.characters.player, h = s.orgs.h_morin;
  h.leaderId = p.id; h.members.push(p.id); h.roles[p.id] = 'seigneur';
  s.crown!.kingId = p.id; s.crown!.houseId = h.id;
  return h;
}

const today = (s: GameState) => toDate(s.time).day;

describe('La couronne naît et passe d’une maison à l’autre', () => {
  it('le premier lundi, le seigneur de la maison la plus puissante règne et l’élection est dans deux ans', () => {
    const { s, L } = world();
    expect(s.crown).toBeUndefined();
    weeklyCrown(s);
    // Delaval et Morin ont deux terres chacune ; Delaval a la plus forte garnison
    expect(s.crown!.kingId).toBe(L.delaval.id);
    expect(s.crown!.houseId).toBe('h_delaval');
    expect(s.crown!.nextElection).toBe(today(s) + COURONNE.firstElectionDays);
    expect(s.crown!.reigns).toHaveLength(1);
  });

  it('seules les maisons qui tiennent une terre élisent : nul ne vote pour sa propre maison', () => {
    const { s } = world();
    weeklyCrown(s);
    const { ballots, votes } = tally(s);
    expect(Object.keys(ballots).sort()).toEqual(['h_clairval', 'h_delaval', 'h_morin', 'h_roche']);
    for (const [voter, choice] of Object.entries(ballots)) expect(choice).not.toBe(voter);
    expect(Object.values(votes).reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('à estime égale, chacun vote pour la maison qui a le plus de terres, puis la plus forte', () => {
    const { s, H } = world();
    weeklyCrown(s); flatten(s);
    expect(preference(s, H.roche, H.morin)).toBe(2 * COURONNE.landWeight);
    expect(voteOf(s, H.delaval)!.id).toBe('h_morin');
    expect(voteOf(s, H.morin)!.id).toBe('h_delaval');
    expect(voteOf(s, H.roche)!.id).toBe('h_delaval'); // égalité de terres : la plus forte garnison
    const t = tally(s);
    expect(t.votes).toEqual({ h_delaval: 3, h_roche: 0, h_morin: 1, h_clairval: 0 });
    expect(t.winner!.id).toBe('h_delaval');
  });

  it('à l’échéance, on élit, et le prochain scrutin est dans 16 ans', () => {
    const { s, H, L } = world();
    weeklyCrown(s); flatten(s);
    H.morin.relations.h_roche = 60; H.roche.relations.h_morin = 60;
    H.morin.relations.h_clairval = 60; H.clairval.relations.h_morin = 60;
    s.crown!.nextElection = today(s);
    weeklyCrown(s);
    expect(s.crown!.kingId).toBe(L.morin.id);
    expect(s.crown!.nextElection).toBe(today(s) + COURONNE.reignDays);
    expect(s.crown!.reigns).toHaveLength(2);
    expect(s.crown!.reigns[0].to).toBe(today(s));
    expect(s.crown!.reigns[1].votes).toEqual({ h_delaval: 0, h_roche: 1, h_morin: 3, h_clairval: 0 }); // Morin, en bons termes avec Roche, vote pour elle
  });

  it('avant l’échéance, pas d’élection', () => {
    const { s, L } = world();
    weeklyCrown(s);
    s.crown!.nextElection = today(s) + 1;
    weeklyCrown(s);
    expect(s.crown!.kingId).toBe(L.delaval.id);
    expect(s.crown!.reigns).toHaveLength(1);
  });

  it('le roi mort, le trône reste vacant quatre semaines et les baillis perdent leur charge', () => {
    const { s, p, L } = world();
    weeklyCrown(s);
    s.crown!.baillis.valcendre = p.id;
    L.delaval.alive = false;
    weeklyCrown(s);
    expect(s.crown!.kingId).toBeNull();
    expect(s.crown!.nextElection).toBe(today(s) + COURONNE.interregnumDays);
    expect(s.crown!.baillis).toEqual({});
    expect(s.crown!.reigns[0].to).toBe(today(s));
  });

  it('un roi qui n’est plus seigneur de sa maison perd la couronne', () => {
    const { s, H, L } = world();
    weeklyCrown(s);
    H.delaval.leaderId = L.roche.id;
    weeklyCrown(s);
    expect(s.crown!.kingId).toBeNull();
  });
});

describe('Qui élit', () => {
  it('une maison qui a perdu sa dernière terre n’élit plus et ne peut être élue', () => {
    const { s } = world();
    weeklyCrown(s);
    s.settlements.hautepierre.lordHouseId = 'h_delaval'; // Roche n'a plus de terre
    expect(electorHouses(s).map(h => h.id).sort()).toEqual(['h_clairval', 'h_delaval', 'h_morin']);
    expect(Object.keys(tally(s).ballots)).not.toContain('h_roche');
    expect(supportRefusal(s, 'h_roche')).toMatch(/ne tient pas de terre/);
  });

  it('l’estime de l’électeur pour le seigneur candidat compte', () => {
    const { s, H, L } = world();
    weeklyCrown(s); flatten(s);
    modifyRelation(s, L.roche.id, L.morin.id, 0, 0).affinity = 30;
    expect(preference(s, H.roche, H.morin)).toBe(2 * COURONNE.landWeight + 30);
    expect(voteOf(s, H.roche)!.id).toBe('h_morin');
  });
});

describe('La campagne du joueur', () => {
  it('on ne soutient qu’une maison qui tient une terre', () => {
    const { s, H } = world();
    weeklyCrown(s);
    H.roche.leaderId = null;
    expect(supportRefusal(s, 'h_roche')).toMatch(/ne tient pas de terre|ne peut être élue/);
    expect(supportCandidate(s, 'h_morin').ok).toBe(true);
    expect(s.crown!.supportId).toBe('h_morin');
  });

  it('plaider une heure : l’électeur estime davantage le seigneur candidat (3 + diplomatie / 10), une fois par semaine', () => {
    const { s, p, L } = world();
    weeklyCrown(s); flatten(s);
    supportCandidate(s, 'h_morin');
    p.skills.diplomatie = 20;
    expect(canvassRefusal(s, L.roche.id)).toMatch(/pas là/);
    meet(s, L.roche.id);
    const t0 = s.time;
    const r = canvass(s, L.roche.id);
    expect(r.ok).toBe(true);
    expect(getRelation(s, L.roche.id, L.morin.id).affinity).toBe(COURONNE.canvassBase + 2);
    expect(s.time - t0).toBe(COURONNE.canvassMinutes);
    meet(s, L.roche.id); // l'heure a passé : on la rejoint
    expect(canvassRefusal(s, L.roche.id)).toMatch(/déjà plaidé/);
    s.crown!.canvassed[L.roche.id] = today(s) - COURONNE.canvassEveryDays;
    expect(canvassRefusal(s, L.roche.id)).toBeUndefined();
  });

  it('on ne plaide pas auprès du seigneur de la maison qu’on soutient', () => {
    const { s, L } = world();
    weeklyCrown(s);
    supportCandidate(s, 'h_morin');
    meet(s, L.morin.id);
    expect(canvassRefusal(s, L.morin.id)).toMatch(/propre maison/);
  });

  it('sans maison soutenue, pas de campagne', () => {
    const { s, L } = world();
    weeklyCrown(s);
    meet(s, L.roche.id);
    expect(canvassRefusal(s, L.roche.id)).toMatch(/Choisis d’abord/);
  });

  it('acheter une voix : l’argent passe à l’électeur et pèse un point par 10 d (×1,5 pour un avare)', () => {
    const { s, p, H, L } = world();
    weeklyCrown(s); flatten(s);
    supportCandidate(s, 'h_morin');
    const before = totalMoney(s);
    meet(s, L.roche.id);
    expect(buyVote(s, L.roche.id, 100).ok).toBe(true);
    expect(preference(s, H.roche, H.morin)).toBe(2 * COURONNE.landWeight + 10);
    meet(s, L.clairval.id); // Héloïse est avare
    const purse = L.clairval.money;
    expect(buyVote(s, L.clairval.id, 100).ok).toBe(true);
    expect(L.clairval.money).toBe(purse + 100);
    expect(preference(s, H.clairval, H.morin)).toBe(2 * COURONNE.landWeight + 15);
    expect(p.money).toBe(800);
    expect(totalMoney(s)).toBe(before);
    // Roche et Clairval votent désormais pour Morin, qui l'emporte
    const t = tally(s);
    expect(t.votes.h_morin).toBe(3);
    expect(t.winner!.id).toBe('h_morin');
  });

  it('un électeur honnête refuse l’argent et s’en offense', () => {
    const { s, p, L } = world();
    weeklyCrown(s); flatten(s);
    supportCandidate(s, 'h_morin');
    meet(s, L.delaval.id); // Guérin est honnête
    const r = buyVote(s, L.delaval.id, 100);
    expect(r.ok).toBe(false);
    expect(p.money).toBe(1000);
    expect(getRelation(s, L.delaval.id, p.id).affinity).toBe(COURONNE.honestAffront);
    expect(s.crown!.bribes[L.delaval.id]).toBeUndefined();
  });

  it('une somme hors barème ou une bourse vide est refusée', () => {
    const { s, p, L } = world();
    weeklyCrown(s);
    supportCandidate(s, 'h_morin');
    meet(s, L.roche.id);
    expect(buyVote(s, L.roche.id, 75).ok).toBe(false);
    p.money = 40;
    expect(buyVote(s, L.roche.id, 50).message).toMatch(/Il te faut 50 d/);
  });

  it('le joueur seigneur d’une terre vote pour la maison qu’il soutient', () => {
    const { s, p, H } = world();
    weeklyCrown(s);
    H.clairval.leaderId = p.id;
    supportCandidate(s, 'h_roche');
    expect(tally(s).ballots.h_clairval).toBe('h_roche');
  });

  it('si la maison soutenue perd sa dernière terre, la campagne s’arrête', () => {
    const { s, L } = world();
    weeklyCrown(s);
    supportCandidate(s, 'h_roche');
    meet(s, L.morin.id);
    expect(canvassRefusal(s, L.morin.id)).toBeUndefined();
    s.settlements.hautepierre.lordHouseId = 'h_delaval';
    expect(canvassRefusal(s, L.morin.id)).toMatch(/n’a plus de terre/);
  });

  it('l’argent et la campagne sont remis à zéro à chaque élection', () => {
    const { s, L } = world();
    weeklyCrown(s);
    supportCandidate(s, 'h_morin');
    meet(s, L.roche.id);
    buyVote(s, L.roche.id, 50);
    holdElection(s);
    expect(s.crown!.bribes).toEqual({});
    expect(s.crown!.canvassed).toEqual({});
    expect(s.crown!.supportId).toBeUndefined();
  });
});

describe('Le bailli', () => {
  it('si la maison soutenue l’emporte, son seigneur fait le joueur bailli de sa localité, payé chaque lundi', () => {
    const { s, p, H, L } = world();
    weeklyCrown(s); flatten(s);
    supportCandidate(s, 'h_delaval');
    holdElection(s);
    const sid = settlementIdOf(s, p.homeId)!;
    expect(s.crown!.baillis[sid]).toBe(p.id);
    expect(getRelation(s, L.delaval.id, p.id).affinity).toBe(COURONNE.supporterEsteem);
    const money = p.money, treasury = H.delaval.treasury, total = totalMoney(s);
    weeklyCrown(s);
    expect(p.money).toBe(money + COURONNE.bailliPay);
    expect(H.delaval.treasury).toBe(treasury - COURONNE.bailliPay);
    expect(totalMoney(s)).toBe(total);
  });

  it('la nomination n’entre qu’une fois dans la chronique', () => {
    const { s, p } = world();
    weeklyCrown(s); flatten(s);
    supportCandidate(s, 'h_delaval');
    holdElection(s);
    dailyChronicle(s);
    const lines = (s.chronicle ?? []).filter(c => c.text.includes('bailli') && c.text.includes(p.firstName));
    expect(lines).toHaveLength(1);
  });

  it('si la maison soutenue perd, pas de charge (et les baillis du règne fini perdent la leur)', () => {
    const { s, p } = world();
    weeklyCrown(s); flatten(s);
    s.crown!.baillis.valcendre = p.id;
    supportCandidate(s, 'h_clairval');
    holdElection(s);
    expect(s.crown!.baillis).toEqual({});
  });

  it('un bailli apaise la grogne de sa localité', () => {
    const { s, p } = world();
    weeklyCrown(s);
    const sid = settlementIdOf(s, p.homeId)!;
    const st = s.settlements[sid];
    st.taxRate = 0.2;
    const before = computeUnrest(s, st);
    s.crown!.baillis[sid] = p.id;
    expect(computeUnrest(s, st)).toBe(before - COURONNE.bailliRelief);
  });

  it('un trésor royal vide ne paie pas le bailli', () => {
    const { s, p, H } = world();
    weeklyCrown(s);
    s.crown!.baillis.valcendre = p.id;
    H.delaval.treasury = COURONNE.bailliPay - 1;
    const money = p.money;
    weeklyCrown(s);
    expect(p.money).toBe(money);
  });
});

describe('Le roi joueur', () => {
  it('seul le roi rend des décrets et nomme des baillis', () => {
    const { s, p } = world();
    weeklyCrown(s);
    expect(decreeRefusal(s)).toMatch(/Seul le roi/);
    expect(issueDecree(s, 'grace').ok).toBe(false);
    expect(appointRefusal(s, 'valcendre', p.id)).toMatch(/Seul le roi/);
  });

  it('paix du roi : un an sans guerre déclarée, ni par les seigneurs ni par le joueur', () => {
    const control = world(), peace = world();
    for (const w of [control, peace]) {
      crownPlayer(w.s);
      // Delaval revendique Hautepierre et hait Roche : sans paix, il lui déclare la guerre
      w.H.delaval.claimId = 'hautepierre';
      w.H.delaval.relations.h_roche = -90; w.H.roche.relations.h_delaval = -90;
    }
    expect(issueDecree(peace.s, 'paix').ok).toBe(true);
    expect(kingsPeace(peace.s)).toBe(true);
    expect(peace.s.crown!.peaceUntil).toBe(today(peace.s) + COURONNE.peaceDays);
    weeklyGovernance(control.s); weeklyGovernance(peace.s);
    expect(control.s.wars.filter(w => w.status === 'active')).toHaveLength(1);
    expect(peace.s.wars).toHaveLength(0);
    expect(declareWar(peace.s, 'hautepierre').message).toMatch(/paix du roi/);
  });

  it('taille : 10 % du trésor de chaque autre maison (200 d au plus), argent conservé, estime perdue', () => {
    const { s, H } = world();
    const royal = crownPlayer(s);
    H.roche.treasury = 5000;
    const before = totalMoney(s), t0 = royal.treasury;
    const rel = H.delaval.relations.h_morin ?? 0;
    expect(issueDecree(s, 'taille').ok).toBe(true);
    expect(H.roche.treasury).toBe(5000 - COURONNE.tailleCap);
    expect(H.delaval.treasury).toBe(400 - 40);
    expect(H.clairval.treasury).toBe(480 - 48);
    expect(royal.treasury).toBe(t0 + 200 + 40 + 48);
    expect(totalMoney(s)).toBe(before);
    expect(H.delaval.relations.h_morin).toBe(rel + COURONNE.tailleRelation);
  });

  it('grâce : tous les avis de recherche sont levés', () => {
    const { s, p } = world();
    crownPlayer(s);
    addWanted(s, p.id, 'valcendre', 'vol', 20);
    expect(s.wanted.length).toBeGreaterThan(0);
    issueDecree(s, 'grace');
    expect(s.wanted).toEqual([]);
  });

  it('franchise : l’impôt baisse d’un point partout, sans descendre sous 2 %', () => {
    const { s, H } = world();
    crownPlayer(s);
    s.settlements.valcendre.taxRate = 0.05;
    s.settlements.staubin.taxRate = 0.02;
    const rel = H.roche.relations.h_morin ?? 0;
    issueDecree(s, 'franchise');
    expect(s.settlements.valcendre.taxRate).toBe(0.04);
    expect(s.settlements.staubin.taxRate).toBe(0.02);
    expect(H.roche.relations.h_morin).toBe(rel + COURONNE.franchiseRelation);
  });

  it('un décret par saison', () => {
    const { s } = world();
    crownPlayer(s);
    expect(issueDecree(s, 'grace').ok).toBe(true);
    expect(decreeRefusal(s)).toMatch(/Un décret par saison/);
    s.crown!.lastDecreeDay = today(s) - COURONNE.decreeEveryDays;
    expect(decreeRefusal(s)).toBeUndefined();
  });

  it('nommer un bailli : un habitant de la localité, qui en estime davantage le roi', () => {
    const { s, p } = world();
    crownPlayer(s);
    const resident = s.characterOrder.map(id => s.characters[id])
      .find(c => c.alive && !c.isPlayer && c.age >= 16 && settlementIdOf(s, c.homeId) === 'boisnoir')!;
    const stranger = s.characterOrder.map(id => s.characters[id])
      .find(c => c.alive && !c.isPlayer && c.age >= 16 && settlementIdOf(s, c.homeId) === 'valcendre')!;
    expect(appointRefusal(s, 'boisnoir', stranger.id)).toMatch(/n’habite pas/);
    const aff = getRelation(s, resident.id, p.id).affinity;
    expect(appointBailli(s, 'boisnoir', resident.id).ok).toBe(true);
    expect(s.crown!.baillis.boisnoir).toBe(resident.id);
    expect(getRelation(s, resident.id, p.id).affinity).toBe(aff + COURONNE.appointEsteem);
    expect(appointRefusal(s, 'boisnoir', resident.id)).toMatch(/déjà bailli/);
  });

  it('les baillis du roi joueur sont payés sur le trésor de sa maison', () => {
    const { s } = world();
    const royal = crownPlayer(s);
    const resident = s.characterOrder.map(id => s.characters[id])
      .find(c => c.alive && !c.isPlayer && c.age >= 16 && settlementIdOf(s, c.homeId) === 'boisnoir')!;
    appointBailli(s, 'boisnoir', resident.id);
    const m = resident.money, t = royal.treasury;
    weeklyCrown(s);
    expect(resident.money).toBe(m + COURONNE.bailliPay);
    expect(royal.treasury).toBe(t - COURONNE.bailliPay);
  });
});

describe('Classement', () => {
  it('à voix égales : terres, puis force, puis roi sortant', () => {
    const { s, H } = world();
    weeklyCrown(s);
    expect(_crown.rank(s, H.delaval, H.roche)).toBeLessThan(0); // plus de terres
    expect(_crown.rank(s, H.delaval, H.morin)).toBeLessThan(0); // même terres, plus forte
    expect(_crown.rank(s, H.morin, H.delaval)).toBeGreaterThan(0);
    // les terres passent avant la force : Roche (2 terres, faible) devance Morin (1 terre, plus forte)
    s.settlements.boisnoir.lordHouseId = 'h_roche';
    expect(_crown.rank(s, H.roche, H.morin)).toBeLessThan(0);
  });
});

// Playtest du 21/12 (joueuse, profil casseur) : « Héloïse…, seigneur…, est élu roi », « fait Aélis… bailli »
describe('Une femme élue, une femme nommée : les textes s’accordent', () => {
  it('une dame élue est « élue reine » et fait la joueuse « baillive »', () => {
    const { s, p, H, L } = world();
    weeklyCrown(s); flatten(s);
    p.sex = 'F'; L.clairval.sex = 'F';
    for (const h of [H.delaval, H.roche, H.morin]) { h.relations.h_clairval = 60; H.clairval.relations[h.id] = 60; }
    supportCandidate(s, 'h_clairval');
    expect(holdElection(s)?.id).toBe('h_clairval');
    const texts = s.events.map(e => e.text).join(' | ');
    expect(texts).toContain(`${L.clairval.firstName} ${L.clairval.lastName}, dame de la Maison de Clairval, est élue reine`);
    expect(texts).toMatch(new RegExp(`fait ${p.firstName}[^|]* baillive de `));
    expect(texts).not.toMatch(/est élu roi| bailli de /);
  });

  it('un seigneur élu reste « élu roi » et fait le joueur « bailli »', () => {
    const { s, p, H, L } = world();
    weeklyCrown(s); flatten(s);
    p.sex = 'M'; L.clairval.sex = 'M';
    for (const h of [H.delaval, H.roche, H.morin]) { h.relations.h_clairval = 60; H.clairval.relations[h.id] = 60; }
    supportCandidate(s, 'h_clairval');
    holdElection(s);
    const texts = s.events.map(e => e.text).join(' | ');
    expect(texts).toContain('seigneur de la Maison de Clairval, est élu roi');
    expect(texts).toMatch(/ bailli de /);
  });

  it('une reine rend ses décrets et nomme ses baillis en reine', () => {
    const { s, p } = world();
    p.sex = 'F';
    crownPlayer(s);
    expect(issueDecree(s, 'paix').message).toMatch(/^La reine .* proclame la paix de la reine/);
    const resident = s.characterOrder.map(id => s.characters[id])
      .find(c => c.alive && !c.isPlayer && c.age >= 16 && c.sex === 'F' && settlementIdOf(s, c.homeId) === 'boisnoir')!;
    expect(appointBailli(s, 'boisnoir', resident.id).message).toMatch(/^La reine .* fait .* baillive de /);
    expect(appointRefusal(s, 'boisnoir', resident.id)).toMatch(/déjà baillive/);
  });
});

describe('Le rang affiché s’accorde (playtest du 21/12)', () => {
  it('une femme est « dame », « héritière », « vassale », « conseillère » ; un homme garde le masculin', () => {
    expect(rangMot('seigneur', 'F')).toBe('dame');
    expect(rangMot('heritier', 'F')).toBe('héritière');
    expect(rangMot('vassal', 'F')).toBe('vassale');
    expect(rangMot('conseiller', 'F')).toBe('conseillère');
    expect(rangMot('seigneur', 'M')).toBe('seigneur');
    expect(rangMot('heritier', 'M')).toBe('héritier');
    expect(rangMot('membre', 'F')).toBe('membre');
  });
});
