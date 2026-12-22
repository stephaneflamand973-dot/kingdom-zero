// Story 039 — les complots de la cour : naissance d'une rancune, ralliements, secret, coup de force ; le roi joueur
// enquête et juge, le joueur approché jure, trahit ou se tait, le seigneur joueur ourdit le sien.
import { describe, expect, it } from 'vitest';
import {
  _complots, activePlot, affairDecisionWaiting, affairJournal, chooseAffair, COMPLOT, createWorld, dailyChronicle, electorHouses,
  deserialize, getRelation, grudgeOf, goldChance, serialize, loyalHouses, militaryStrength, modifyRelation, overhearPlot,
  pendingAffairCard, PLOT_CARD, plotOdds, plotView, probeChance, rallyLord, rallyRefusal, schemeRefusal, setAffairLater, startPlot,
  totalMoney, wantedFor, weeklyCrown, weeklyPlot, type CrownPlot, type GameState,
} from '../src/engine';
import { MIN_PER_DAY, toDate } from '../src/engine/time';

const today = (s: GameState) => toDate(s.time).day;
/** Saute des jours sans les simuler (les heures sautées ne sont pas rattrapées ensuite). */
const later = (s: GameState, days: number) => { s.time += days * MIN_PER_DAY; s.processedHours += days * 24; };

/** Graine 42, Delaval règne ; estimes à zéro partout, bourse pleine. */
function world() {
  const s = createWorld(42);
  weeklyCrown(s);
  const p = s.characters.player;
  p.perks = []; p.money = 1000;
  const H = { delaval: s.orgs.h_delaval, roche: s.orgs.h_roche, morin: s.orgs.h_morin, clairval: s.orgs.h_clairval };
  const all = Object.values(H);
  for (const a of all) { s.characters[a.leaderId!].perks = []; for (const b of all) if (a !== b) { a.relations[b.id] = 0; modifyRelation(s, a.leaderId!, b.leaderId!, 0, 0).affinity = 0; } }
  return { s, p, H, king: s.characters[H.delaval.leaderId!], roche: s.characters[H.roche.leaderId!] };
}
type W = ReturnType<typeof world>;

/** Un complot de Roche en cours, né aujourd'hui. */
function plotOf(w: W, extra: Partial<CrownPlot> = {}): CrownPlot {
  w.H.roche.relations.h_delaval = -80; w.H.delaval.relations.h_roche = -80;
  const plot = Object.assign(_complots.newPlot(w.s, w.H.roche, w.roche), extra);
  w.s.crown!.plot = plot;
  return plot;
}

/** Le joueur devient seigneur d'une maison ; roi si c'est celle qui règne. */
function lead(w: W, h: W['H'][keyof W['H']], crowned = false) {
  h.leaderId = w.p.id; if (!h.members.includes(w.p.id)) h.members.push(w.p.id); h.roles[w.p.id] = 'seigneur';
  if (crowned) { w.s.crown!.kingId = w.p.id; w.s.crown!.houseId = h.id; h.treasury = 500; }
}

/** Avance au premier jour (à partir de `from`) où le tirage de ce numéro tombe du côté voulu. */
function luckyDay(s: GameState, salt: number, test: (r: number) => boolean) {
  for (let i = 0; i < 2000 && !test(_complots.roll(s, salt)); i++) later(s, 1);
  expect(test(_complots.roll(s, salt))).toBe(true);
}
const pick = (s: GameState, id: string) => chooseAffair(s, PLOT_CARD, id);

describe('Un complot naît d’une rancune', () => {
  it('la rancune vient de l’estime perdue et du caractère', () => {
    const w = world();
    expect(grudgeOf(w.s, w.H.roche)).toBe(2 * COMPLOT.temper); // ambitieuse et colérique
    w.H.roche.relations.h_delaval = -30; modifyRelation(w.s, w.roche.id, w.king.id, 0, 0).affinity = -10;
    expect(grudgeOf(w.s, w.H.roche)).toBe(40 + 2 * COMPLOT.temper);
    expect(grudgeOf(w.s, w.H.delaval)).toBe(0); // la maison du roi
  });

  it('personne ne complote sans grande rancune, ni contre un roi tout neuf, ni juste après un complot, ni à la veille du vote', () => {
    const tries = (setup: (w: W) => void) => { const w = world(); setup(w); for (let i = 0; i < 40; i++) { later(w.s, 7); if (w.s.crown!.nextElection - today(w.s) < 0) break; setup(w); weeklyPlot(w.s); if (w.s.crown!.plot) return true; } return false; };
    const hate = (w: W) => { w.H.roche.relations.h_delaval = -80; };
    expect(tries(hate)).toBe(true);
    expect(tries(() => {})).toBe(false);
    expect(tries(w => { hate(w); w.s.crown!.since = today(w.s); })).toBe(false);
    expect(tries(w => { hate(w); w.s.crown!.lastPlotDay = today(w.s) - 1; })).toBe(false);
    expect(tries(w => { hate(w); w.s.crown!.nextElection = today(w.s) + 30; })).toBe(false);
  });

  it('une maison qui préfère le chef au roi le rejoint, et se retire si elle change d’avis', () => {
    const w = world(); const plot = plotOf(w, { leak: 0 });
    w.H.morin.relations.h_roche = 60; w.H.morin.relations.h_delaval = -20;
    w.H.clairval.relations.h_delaval = 60;
    later(w.s, 7); weeklyPlot(w.s);
    expect(plot.members).toEqual(['h_roche', 'h_morin']);
    w.H.morin.relations.h_roche = -60;
    later(w.s, 7); weeklyPlot(w.s);
    expect(plot.members).toEqual(['h_roche']);
  });

  it('un chef apaisé renonce', () => {
    const w = world(); plotOf(w, { leak: 0 });
    w.H.roche.relations.h_delaval = 40;
    later(w.s, 7); weeklyPlot(w.s);
    expect(w.s.crown!.plot).toBeUndefined();
    expect(w.s.crown!.lastPlotDay).toBe(today(w.s));
  });

  it('si le roi visé n’est plus roi, le complot n’a plus d’objet', () => {
    const w = world(); plotOf(w, { leak: 0 });
    w.s.crown!.kingId = w.H.morin.leaderId; w.s.crown!.houseId = 'h_morin';
    later(w.s, 7); weeklyPlot(w.s);
    expect(w.s.crown!.plot).toBeUndefined();
  });
});

describe('Le coup de force', () => {
  it('les forces : maisons conjurées d’un côté, maison du roi, garde et moitié des loyaux de l’autre', () => {
    const w = world(); const plot = plotOf(w, { guard: 30, swords: 25 });
    const f = (h: W['H']['roche']) => COMPLOT.baseForce + militaryStrength(w.s, h);
    expect(loyalHouses(w.s, plot)).toEqual([]);
    w.H.clairval.relations.h_delaval = COMPLOT.loyalEsteem;
    expect(loyalHouses(w.s, plot).map(h => h.id)).toEqual(['h_clairval']);
    const o = plotOdds(w.s, plot);
    expect(o.plot).toBe(Math.round(f(w.H.roche) + 25));
    expect(o.crown).toBe(Math.round(f(w.H.delaval) + COMPLOT.crownGuard + 30 + f(w.H.clairval) * COMPLOT.loyalShare));
    expect(o.chance).toBeCloseTo(o.plot ** 2 / (o.plot ** 2 + o.crown ** 2), 2);
  });

  it('réussi : le chef règne, le règne est clos, on revotera plus tôt ; loin du joueur, seule la chronique en parle, une fois', () => {
    const w = world(); const plot = plotOf(w, { swords: 5000 });
    later(w.s, 42); luckyDay(w.s, 3, r => r < 0.95);
    const m = totalMoney(w.s), ev = w.s.events.length;
    _complots.strike(w.s, plot);
    const c = w.s.crown!;
    expect([c.kingId, c.houseId, c.nextElection]).toEqual([w.roche.id, 'h_roche', today(w.s) + COMPLOT.usurperDays]);
    expect(c.reigns.at(-2)!.to).toBe(today(w.s));
    expect(c.reigns.at(-1)!.coup).toBe(true);
    expect(c.plot).toBeUndefined();
    expect(w.s.events.length).toBe(ev); // rien au journal du monde
    dailyChronicle(w.s);
    expect(w.s.chronicle!.filter(x => /par la force/.test(x.text))).toHaveLength(1);
    expect(totalMoney(w.s)).toBe(m);
  });

  it('manqué : le roi reste', () => {
    const w = world(); const plot = plotOf(w, { guard: 5000 });
    luckyDay(w.s, 3, r => r >= 0.05);
    _complots.strike(w.s, plot);
    expect(w.s.crown!.kingId).toBe(w.king.id);
    expect(w.s.crown!.plot).toBeUndefined();
  });

  it('le complot attend son jour, puis frappe', () => {
    const w = world(); plotOf(w, { leak: 0, swords: 5000 });
    later(w.s, 35); weeklyPlot(w.s); expect(w.s.crown!.plot).toBeDefined();
    later(w.s, 7); weeklyPlot(w.s); expect(w.s.crown!.plot).toBeUndefined();
  });
});

describe('Le joueur règne', () => {
  function reign(extra: Partial<CrownPlot> = {}) {
    const w = world(); lead(w, w.H.delaval, true);
    const plot = plotOf(w, { leak: 0, ...extra });
    modifyRelation(w.s, w.roche.id, w.p.id, 0, 0).affinity = 0;
    return { ...w, plot };
  }

  it('première semaine : la carte des murmures, sans nom, et le pilote s’arrête', () => {
    const w = reign(); later(w.s, 7); weeklyPlot(w.s);
    const card = pendingAffairCard(w.s)!;
    expect(card.affairId).toBe(PLOT_CARD);
    expect(card.options.map(o => o.id)).toEqual(['enquete', 'festin', 'garde']);
    expect(card.text + card.title).not.toMatch(/Roche/);
    expect(affairDecisionWaiting(w.s)).toBe(true);
    expect(plotView(w.s)!.full).toBe(false);
  });

  it('« Plus tard » range la carte dans le journal, qui la rouvre', () => {
    const w = reign(); later(w.s, 7); weeklyPlot(w.s);
    setAffairLater(w.s, PLOT_CARD, true);
    expect(pendingAffairCard(w.s)?.affairId).not.toBe(PLOT_CARD);
    expect(affairJournal(w.s)[0]).toMatchObject({ id: PLOT_CARD, later: true });
    setAffairLater(w.s, PLOT_CARD, false);
    expect(pendingAffairCard(w.s)?.affairId).toBe(PLOT_CARD);
  });

  it('enquêter coûte au trésor, sans perdre d’argent ; trouver le nom ouvre aussitôt la suite', () => {
    const w = reign(); later(w.s, 7); weeklyPlot(w.s);
    luckyDay(w.s, 4, r => r < probeChance(w.s));
    const m = totalMoney(w.s), t = w.H.delaval.treasury;
    expect(pick(w.s, 'enquete').ok).toBe(true);
    expect(w.H.delaval.treasury).toBe(t - COMPLOT.probeCost);
    expect(totalMoney(w.s)).toBe(m);
    const card = pendingAffairCard(w.s)!;
    expect(card.text).toMatch(/Roche/);
    expect(card.text.match(/Aliénor/g)).toHaveLength(1); // le nom une seule fois (playtest C5)
    expect(card.options[1].detail).toMatch(/de la juger/);
    expect(card.options.map(o => o.id)).toEqual(['or', 'confondre', 'garde']);
  });

  it('une enquête manquée rend la suivante plus sûre', () => {
    const w = reign(); later(w.s, 7); weeklyPlot(w.s);
    luckyDay(w.s, 4, r => r >= probeChance(w.s));
    const before = probeChance(w.s);
    pick(w.s, 'enquete');
    expect(w.plot.known).toBe('murmures');
    expect(probeChance(w.s)).toBeCloseTo(Math.min(0.95, before + 0.15));
    expect(pendingAffairCard(w.s)?.affairId).not.toBe(PLOT_CARD); // une décision par rendez-vous
  });

  it('le festin gagne tous les seigneurs, la garde ajoute des forces', () => {
    const w = reign({ card: 'conseil', known: 'murmures' });
    pick(w.s, 'festin');
    for (const h of [w.H.roche, w.H.morin, w.H.clairval]) expect(getRelation(w.s, h.leaderId!, w.p.id).affinity).toBeGreaterThanOrEqual(COMPLOT.feastEsteem);
    w.plot.card = 'conseil';
    pick(w.s, 'garde');
    expect(w.plot.guard).toBe(COMPLOT.guardForce); // la garnison, elle, bouge pendant la demi-heure
  });

  it('sans un sou, on peut encore attendre', () => {
    const w = reign({ card: 'conseil', known: 'murmures' });
    w.H.delaval.treasury = 0; w.p.money = 0;
    const card = pendingAffairCard(w.s)!;
    expect(card.options.filter(o => !o.disabled).map(o => o.id)).toEqual(['attendre']);
    expect(pick(w.s, 'garde').ok).toBe(false);
    expect(pick(w.s, 'attendre').ok).toBe(true);
  });

  it('l’or retourne le chef, ou il le garde', () => {
    for (const win of [true, false]) {
      const w = reign({ card: 'conseil', known: 'chef' });
      const chance = goldChance(w.s, w.plot);
      luckyDay(w.s, 5, r => (r < chance) === win);
      const m = totalMoney(w.s), purse = w.roche.money;
      pick(w.s, 'or');
      expect(w.roche.money).toBeGreaterThanOrEqual(purse + COMPLOT.goldCost - 5);
      expect(totalMoney(w.s)).toBe(m);
      expect(!!activePlot(w.s)).toBe(!win);
    }
  });

  it('confondre le chef mène au jugement ; se tromper avance le coup', () => {
    for (const win of [true, false]) {
      const w = reign({ card: 'conseil', known: 'chef' });
      luckyDay(w.s, 6, r => (win ? r < 0.25 : r > 0.9));
      w.plot.coupDay = today(w.s) + 35;
      const day0 = w.plot.coupDay;
      pick(w.s, 'confondre');
      if (win) expect(pendingAffairCard(w.s)!.options.map(o => o.id)).toEqual(['grace', 'amende', 'terre']);
      else expect(w.plot.coupDay).toBe(day0 - 7);
    }
  });

  const judged = () => reign({ over: true, card: 'jugement', outcome: { ok: true, title: 'x', text: 'Le coup a échoué.' } });

  it('grâce : l’estime revient, partout', () => {
    const w = judged(); w.plot.overDay = today(w.s);
    pick(w.s, 'grace');
    expect(w.H.roche.relations.h_delaval).toBe(-80 + COMPLOT.mercy);
    expect(getRelation(w.s, w.H.morin.leaderId!, w.p.id).affinity).toBeGreaterThanOrEqual(5);
    expect(w.s.crown!.plot).toBeUndefined();
  });

  it('amende : une part du trésor passe à celui du roi', () => {
    const w = judged(); w.plot.overDay = today(w.s); w.H.roche.treasury = 200;
    const t = w.H.delaval.treasury, m = totalMoney(w.s);
    pick(w.s, 'amende');
    expect([w.H.roche.treasury, w.H.delaval.treasury]).toEqual([140, t + 60]);
    expect(totalMoney(w.s)).toBe(m);
  });

  it('confisquer : impossible pour une seule terre ; sinon la terre change de maison et le vaincu la réclame', () => {
    const w = judged(); w.plot.overDay = today(w.s);
    expect(pendingAffairCard(w.s)!.options[2].disabled).toBeTruthy();
    expect(pick(w.s, 'terre').ok).toBe(false);
    w.s.settlements.boisnoir.lordHouseId = 'h_roche';
    expect(pick(w.s, 'terre').ok).toBe(true);
    const lost = w.H.roche.claimId!;
    expect(w.s.settlements[lost].lordHouseId).toBe('h_delaval');
    expect(electorHouses(w.s).some(h => h.id === 'h_roche')).toBe(true);
  });

  it('un jugement qui traîne n’est plus rendu', () => {
    const w = judged(); w.plot.overDay = today(w.s);
    expect(affairJournal(w.s)[0].hint).toMatch(/14 jours, Aliénor repartira libre/);
    later(w.s, COMPLOT.judgeDays - 1); weeklyPlot(w.s); expect(w.s.crown!.plot).toBeDefined();
    later(w.s, 1); weeklyPlot(w.s); expect(w.s.crown!.plot).toBeUndefined();
  });

  it('renversé, il garde sa maison et ses terres, et peut comploter à son tour', () => {
    const w = reign({ swords: 5000, known: 'chef' });
    luckyDay(w.s, 3, r => r < 0.9);
    _complots.strike(w.s, w.plot);
    expect(w.s.crown!.kingId).toBe(w.roche.id);
    expect(w.H.delaval.leaderId).toBe(w.p.id);
    expect(pendingAffairCard(w.s)!.title).toBe('Tu perds la couronne');
    dailyChronicle(w.s);
    expect(w.s.chronicle!.filter(x => /par la force/.test(x.text))).toHaveLength(1); // une seule ligne, pas deux
    pick(w.s, 'lu');
    expect(w.s.crown!.plot).toBeUndefined();
    later(w.s, COMPLOT.playerCooldownDays);
    expect(schemeRefusal(w.s)).toBeUndefined();
  });
});

describe('Le joueur est approché', () => {
  function letter(affinity: number = COMPLOT.trust) {
    const w = world(); const plot = plotOf(w, { leak: 0 });
    modifyRelation(w.s, w.roche.id, w.p.id, 0, 0).affinity = affinity;
    later(w.s, 7); weeklyPlot(w.s);
    return { ...w, plot };
  }

  it('seul celui que le chef estime reçoit la lettre, et l’homme du roi jamais', () => {
    expect(pendingAffairCard(letter().s)?.title).toBe('Une lettre sans sceau');
    expect(pendingAffairCard(letter(COMPLOT.trust - 1).s)?.affairId).not.toBe(PLOT_CARD);
    const w = world(); plotOf(w, { leak: 0 });
    modifyRelation(w.s, w.roche.id, w.p.id, 0, 0).affinity = 90; w.H.delaval.members.push(w.p.id);
    later(w.s, 7); weeklyPlot(w.s);
    expect(pendingAffairCard(w.s)?.affairId).not.toBe(PLOT_CARD);
  });

  it('dénoncer : le complot tombe, le roi paie, le chef hait ; l’argent est exact', () => {
    const w = letter(); w.H.delaval.treasury = 300; w.H.roche.treasury = 0;
    const m = totalMoney(w.s), purse = w.p.money;
    pick(w.s, 'denoncer');
    expect(w.p.money).toBe(purse + COMPLOT.reward);
    expect(totalMoney(w.s)).toBe(m);
    expect(getRelation(w.s, w.roche.id, w.p.id).affinity).toBeLessThanOrEqual(COMPLOT.trust + COMPLOT.traitorHate);
    expect(getRelation(w.s, w.king.id, w.p.id).affinity).toBeGreaterThan(0);
    expect(w.s.crown!.plot).toBeUndefined();
  });

  it('se taire : rien de plus, et la lettre ne revient pas', () => {
    const w = letter(60); pick(w.s, 'taire');
    later(w.s, 14); weeklyPlot(w.s);
    expect(pendingAffairCard(w.s)?.affairId).not.toBe(PLOT_CARD);
    expect(plotView(w.s)).toBeUndefined();
  });

  it('jurer, louer des épées, marcher et gagner : un titre, une charge, de l’argent', () => {
    const w = letter(); w.H.roche.treasury = 500;
    pick(w.s, 'jurer');
    expect(plotView(w.s)!.full).toBe(true);
    later(w.s, 14); weeklyPlot(w.s);
    pick(w.s, 'epees');
    expect(w.plot.swords).toBe(COMPLOT.swordForce);
    later(w.s, 14); weeklyPlot(w.s);
    expect(pendingAffairCard(w.s)!.title).toBe('La nuit du coup');
    pick(w.s, 'marcher');
    w.plot.swords = 5000; luckyDay(w.s, 3, r => r < 0.95);
    const purse = w.p.money, m = totalMoney(w.s);
    _complots.strike(w.s, w.plot);
    expect(w.p.money).toBe(purse + COMPLOT.spoils);
    expect(totalMoney(w.s)).toBe(m);
    expect(w.p.title).toBe('ecuyer');
    expect(Object.values(w.s.crown!.baillis)).toContain(w.p.id);
    expect(pendingAffairCard(w.s)!.text).toMatch(/écuy/);
  });

  it('échouer : celui qui a marché est recherché et blessé, celui qui est resté chez lui ne l’est pas', () => {
    for (const march of [true, false]) {
      const w = letter(); pick(w.s, 'jurer');
      w.plot.march = march; w.plot.guard = 5000; luckyDay(w.s, 3, r => r >= 0.05);
      const hp = w.p.health;
      _complots.strike(w.s, w.plot);
      expect(!!wantedFor(w.s, w.p.id)).toBe(march);
      expect(w.p.health).toBe(march ? hp - COMPLOT.wound : hp);
    }
  });

  it('éventé : le roi met la tête du conjuré à prix', () => {
    const w = letter(); pick(w.s, 'jurer');
    w.plot.leak = 1; later(w.s, 14); weeklyPlot(w.s);
    expect(wantedFor(w.s, w.p.id)).toBeDefined();
    expect(pendingAffairCard(w.s)!.title).toBe('Le complot est éventé');
  });

  it('filer un conjuré livre le complot : au passant la lettre, au roi le nom', () => {
    const w = world(); plotOf(w);
    expect(overhearPlot(w.s, w.king.id)).toBe('');
    expect(overhearPlot(w.s, w.roche.id)).not.toBe('');
    expect(pendingAffairCard(w.s)!.title).toBe('Tu en sais trop');
    const k = world(); lead(k, k.H.delaval, true); const plot = plotOf(k);
    expect(overhearPlot(k.s, k.roche.id)).toMatch(/Roche/);
    expect(plot.known).toBe('chef');
  });

  it('un héritier n’hérite pas du serment', () => {
    const w = letter(); pick(w.s, 'jurer');
    const heir = w.s.characters[w.s.characterOrder.find(id => id !== w.p.id && w.s.characters[id].alive && !w.s.characters[id].title)!];
    w.s.playerId = heir.id;
    expect(plotView(w.s)).toBeUndefined();
    expect(affairJournal(w.s).some(r => r.id === PLOT_CARD)).toBe(false);
  });
});

describe('Le joueur ourdit son complot', () => {
  function schemer() { const w = world(); lead(w, w.H.morin); return w; }

  it('il faut tenir une terre et ne pas régner', () => {
    const w = world();
    expect(schemeRefusal(w.s)).toMatch(/à la tête d’une maison/);
    lead(w, w.H.morin); expect(schemeRefusal(w.s)).toBeUndefined();
    lead(w, w.H.delaval, true); expect(schemeRefusal(w.s)).toMatch(/toi qui règnes/);
  });

  it('il réunit les siens, la première carte vient aussitôt, et on n’en ourdit pas deux', () => {
    const w = schemer(); later(w.s, 2); // un mercredi : le coup tombe quand même un lundi
    expect(startPlot(w.s).ok).toBe(true);
    expect(pendingAffairCard(w.s)!.title).toBe('Ton complot');
    expect(startPlot(w.s).ok).toBe(false);
    expect(toDate(activePlot(w.s)!.coupDay * MIN_PER_DAY).weekday).toBe(0);
  });

  it('rallier un seigneur en personne : sur place, une fois par semaine ; il tient parole', () => {
    const w = schemer(); startPlot(w.s); const plot = activePlot(w.s)!; plot.leak = 0;
    expect(rallyRefusal(w.s, w.king.id)).toMatch(/Non/);
    expect(rallyRefusal(w.s, w.roche.id)).toMatch(/n’est pas là/);
    const meet = () => { w.p.locationId = w.roche.locationId; w.roche.activity = { kind: 'idle', locationId: w.roche.locationId, since: w.s.time, note: 'Libre' }; };
    const salt = 20 + w.s.orgOrder.indexOf('h_roche');
    modifyRelation(w.s, w.roche.id, w.p.id, 0, 0).affinity = 60;
    luckyDay(w.s, salt, r => r > 0.92); plot.coupDay = today(w.s) + 60; meet();
    expect(rallyLord(w.s, w.roche.id).message).toMatch(/refuse/);
    expect(plot.leak).toBeCloseTo(COMPLOT.leakFail);
    meet(); expect(rallyRefusal(w.s, w.roche.id)).toMatch(/cette semaine/);
    later(w.s, 7); luckyDay(w.s, salt, r => r < 0.3); meet();
    expect(rallyLord(w.s, w.roche.id).message).toMatch(/est du complot/);
    w.H.roche.relations.h_morin = -95; plot.leak = 0; plot.coupDay = today(w.s) + 60; plot.since = today(w.s);
    later(w.s, 7); weeklyPlot(w.s);
    expect(plot.members).toContain('h_roche');
  });

  it('gagner le fait roi ; tout arrêter ne coûte rien', () => {
    const w = schemer(); startPlot(w.s); const plot = activePlot(w.s)!;
    plot.swords = 5000; luckyDay(w.s, 3, r => r < 0.95);
    _complots.strike(w.s, plot);
    expect([w.s.crown!.kingId, w.s.crown!.houseId]).toEqual([w.p.id, 'h_morin']);
    expect(pendingAffairCard(w.s)!.title).toBe('La couronne est à toi');
    const v = schemer(); startPlot(v.s); pick(v.s, 'renoncer');
    expect(v.s.crown!.plot).toBeUndefined();
    expect(wantedFor(v.s, v.p.id)).toBeUndefined();
  });

  it('échouer, même au lit, met sa tête à prix', () => {
    const w = schemer(); startPlot(w.s); const plot = activePlot(w.s)!;
    plot.march = false; plot.guard = 5000; luckyDay(w.s, 3, r => r >= 0.05);
    _complots.strike(w.s, plot);
    expect(wantedFor(w.s, w.p.id)?.reason).toBe('complot');
    expect(w.H.morin.leaderId).toBe(w.p.id); // la maison reste
  });
});

describe('Sauvegardes et accords', () => {
  it('un complot en cours survit à la sauvegarde ; une couronne d’avant la story se joue sans rien', () => {
    const w = world(); lead(w, w.H.morin); startPlot(w.s);
    const back = deserialize(serialize(w.s, 'x'));
    expect(back.state!.crown!.plot).toEqual(w.s.crown!.plot);
    const old = world(); delete old.s.crown!.plot; delete old.s.crown!.lastPlotDay;
    later(old.s, 7); expect(() => weeklyPlot(old.s)).not.toThrow();
  });

  it('contre une reine, on parle d’une reine', () => {
    const w = world(); w.king.sex = 'F'; plotOf(w, { leak: 0 });
    modifyRelation(w.s, w.roche.id, w.p.id, 0, 0).affinity = 30;
    later(w.s, 7); weeklyPlot(w.s);
    const label = pendingAffairCard(w.s)!.options[1].label;
    expect(label).toBe('Tout dire à la reine');
    pick(w.s, 'jurer');
    w.s.crown!.plot!.card = 'serment';
    expect(pendingAffairCard(w.s)!.text).toMatch(/celles de la reine/);
    expect(affairJournal(w.s)[0].title).toBe('Un complot contre la reine');
  });
});
