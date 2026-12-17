// Story 021 (production/epics/kingdom-zero/story-021-recit-semaine.md) : le récit de la semaine ne radote plus.
// « Vivre une semaine » ne répète plus chaque lundi la satisfaction du patron ni la prime de contremaître : le patron
// le dit à la première bonne semaine et après un avertissement, la prime rejoint la ligne du travail, et les tournois
// annoncés le même jour tiennent en une phrase. Le journal et la simulation ne changent pas.
// Fiche : design/gdd/quetes-en-cartes.md, § v1.6.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, logEvent, weekFacts, announceTourneys, weeklyContractReview, careerReview, liveDays, allBusinesses,
  aliveCharacters, fullName, encounterAction, openChapter, chooseStory, pendingAffairCard, chooseAffair, reserveFor, aLieu, MIN_PER_DAY,
} from '../src/engine';
import type { Business, Character, GameState, JobContract } from '../src/engine';

/** « de Aude », « undefined », « NaN », deux espaces : jamais. */
const BAD = /\bà le |\bde le |\bde [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;

interface Scene { s: GameState; p: Character; boss: Character; shop: Business; seq0: number }

/** Graine 42, la joueuse et une patronne du pays ; `seq0` marque le début de la semaine racontée. */
function scene(bossSex: 'F' | 'M' = 'F'): Scene {
  const s = createWorld(42, { firstName: 'Aélis', lastName: 'Garnier', sex: 'F', age: 22, perks: [] });
  const p = player(s);
  const shop = allBusinesses(s).find(b => b.ownerId && s.characters[b.ownerId].sex === bossSex && !s.characters[b.ownerId].isPlayer)!;
  return { s, p, boss: s.characters[shop.ownerId!], shop, seq0: s.eventSeq };
}

/** La louange du lundi, telle que la revue hebdomadaire la consigne (week : bonnes semaines ; after : avertissements). */
function praise(sc: Scene, week: number, after = 0) {
  const { s, p, boss, shop } = sc;
  return logEvent(s, { type: 'work_praise', actorId: p.id, targetId: boss.id, businessId: shop.id, importance: 2, data: { week, after },
    text: `${fullName(boss)} se dit satisfait${boss.sex === 'F' ? 'e' : ''} du travail d’${fullName(p)} au ${shop.name}.`, witnesses: [boss.id] });
}

/** Une place au fournil d'une patronne pour la joueuse, commencée il y a une semaine. */
function contract(s: GameState): JobContract {
  const b = allBusinesses(s).find(x => x.ownerId && !s.characters[x.ownerId].isPlayer)!;
  const k: JobContract = { id: 'k_recit', businessId: b.id, workerId: s.playerId, wage: 5, hoursPerWeek: 40, startDay: -7, hoursThisWeek: 0, goodWeeks: 0, strikes: 0, status: 'active' };
  s.contracts.push(k);
  return k;
}

function other(sc: Scene, text: string) {
  return logEvent(sc.s, { type: 'friendship', actorId: sc.p.id, targetId: sc.boss.id, importance: 2, text });
}

describe('Le récit de la semaine (story 021)', () => {
  it('une semaine de travail ordinaire ne redit pas la satisfaction du patron', () => {
    const sc = scene();
    const e = praise(sc, 5);
    const r = weekFacts(sc.s, sc.p, sc.seq0);
    expect(r.facts.join(' ')).not.toMatch(/satisfait/);
    expect(e.data?.told).toBe(1); // et pas de notification à part
  });

  it('la première bonne semaine se dit, en tutoyant, avec l’accord de la patronne ou du patron', () => {
    for (const sex of ['F', 'M'] as const) {
      const sc = scene(sex);
      praise(sc, 1);
      const [f] = weekFacts(sc.s, sc.p, sc.seq0).facts;
      expect(f).toBe(`${fullName(sc.boss)} se dit satisfait${sex === 'F' ? 'e' : ''} de ton travail ${aLieu(sc.shop.name)}.`);
      expect(f).not.toMatch(BAD);
    }
  });

  it('après un avertissement, le patron se dit de nouveau satisfait', () => {
    const sc = scene('M');
    praise(sc, 6, 1);
    const [f] = weekFacts(sc.s, sc.p, sc.seq0).facts;
    expect(f).toMatch(new RegExp(`^${fullName(sc.boss)} est de nouveau satisfait de ton travail `));
  });

  it('la prime de contremaître rejoint la ligne du travail, la part d’un butin reste un fait', () => {
    const sc = scene();
    const prime = logEvent(sc.s, { type: 'dividend', actorId: sc.p.id, businessId: sc.shop.id, importance: 2, data: { amount: 7 }, text: `Prime de contremaître : 7 d sur les bénéfices du ${sc.shop.name}.` });
    logEvent(sc.s, { type: 'dividend', actorId: sc.p.id, importance: 2, text: 'Ta part du butin de la Bande du Gué : 12 d.' });
    const r = weekFacts(sc.s, sc.p, sc.seq0);
    expect(r.bonus).toBe(7);
    expect(r.facts).toEqual(['Ta part du butin de la Bande du Gué : 12 d.']);
    expect(prime.data?.told).toBe(1);
  });

  it('une prime d’une ancienne sauvegarde (sans montant consigné) se lit dans son texte', () => {
    const sc = scene();
    logEvent(sc.s, { type: 'dividend', actorId: sc.p.id, businessId: sc.shop.id, importance: 2, text: `Prime de contremaître : 4 d sur les bénéfices du ${sc.shop.name}.` });
    expect(weekFacts(sc.s, sc.p, sc.seq0).bonus).toBe(4);
  });

  it('les tournois annoncés le même jour tiennent en une phrase qui nomme chaque ville et sa bourse', () => {
    const sc = scene();
    announceTourneys(sc.s);
    const ts = sc.s.tourneys!.filter(t => t.status === 'announced');
    expect(ts.length).toBeGreaterThanOrEqual(2);
    const facts = weekFacts(sc.s, sc.p, sc.seq0).facts;
    expect(facts).toHaveLength(1);
    const f = facts[0];
    for (const t of ts) expect(f).toContain(`${sc.s.settlements[t.settlementId].name} (${t.purse} d`);
    expect(f).toMatch(/^(Deux|Trois|Quatre|Cinq|Six) tournois sont annoncés pour dans neuf jours, au matin : /);
    expect(f).toMatch(/inscription : 10 d\.$/);
    expect(f).not.toMatch(BAD);
    expect(sc.s.events.filter(e => e.type === 'festival').every(e => e.data?.told === 1)).toBe(true);
  });

  it('la phrase des tournois compte les jours qui restent quand la semaine est racontée', () => {
    for (const [later, when] of [[2, 'dans sept jours'], [8, 'demain']] as const) {
      const sc = scene();
      announceTourneys(sc.s);
      sc.s.time += later * MIN_PER_DAY;
      expect(weekFacts(sc.s, sc.p, sc.seq0).facts[0]).toContain(`tournois sont annoncés pour ${when}, au matin`);
    }
  });

  it('un tournoi annoncé seul garde sa phrase', () => {
    const sc = scene();
    announceTourneys(sc.s);
    const [first, ...rest] = sc.s.events.filter(e => e.type === 'festival');
    expect(rest.length).toBeGreaterThan(0);
    sc.p.knownEvents = sc.p.knownEvents.filter(id => !rest.some(e => e.id === id)); // les autres annonces ne lui sont pas parvenues
    expect(weekFacts(sc.s, sc.p, sc.seq0).facts).toEqual([first.text]);
  });

  it('les autres faits gardent leur texte, les trois derniers, sans doublon', () => {
    const sc = scene();
    other(sc, 'Un.'); praise(sc, 3); other(sc, 'Deux.'); other(sc, 'Trois.'); other(sc, 'Deux.'); other(sc, 'Quatre.');
    expect(weekFacts(sc.s, sc.p, sc.seq0).facts).toEqual(['Deux.', 'Trois.', 'Quatre.']);
  });

  it('raconter la semaine ne tire aucun dé et ne touche ni bourse ni relation', () => {
    const sc = scene();
    praise(sc, 1); other(sc, 'Un.');
    const rng = sc.s.rng, money = sc.p.money, rel = JSON.stringify(sc.p.relations);
    weekFacts(sc.s, sc.p, sc.seq0);
    expect([sc.s.rng, sc.p.money, JSON.stringify(sc.p.relations)]).toEqual([rng, money, rel]);
  });

  it('la revue du lundi consigne le rang de la bonne semaine et l’avertissement qui la précède', () => {
    const { s } = scene();
    const k = contract(s);
    k.goodWeeks = 0; k.strikes = 1; k.hoursThisWeek = k.hoursPerWeek;
    weeklyContractReview(s);
    const e = s.events.filter(e => e.type === 'work_praise' && e.actorId === k.workerId).pop()!;
    expect(e.data).toMatchObject({ week: 1, after: 1 });
  });

  it('la prime de contremaître consigne son montant', () => {
    const { s } = scene();
    const k = contract(s);
    const b = s.businesses[k.businessId], w = s.characters[k.workerId];
    k.grade = 'contremaitre'; k.goodWeeks = 40;
    b.treasury = reserveFor(b) * 1.5 + 200;
    const m0 = w.money;
    careerReview(s, k, b, w);
    const e = s.events.filter(e => e.type === 'dividend' && e.actorId === w.id).pop()!;
    expect(e.data?.amount).toBe(w.money - m0);
    expect(w.money - m0).toBe(10);
  });

  it('au fil de vingt-six semaines au fournil, le patron ne se dit satisfait qu’à la première et la prime suit les heures', () => {
    const s = createWorld(42, { firstName: 'Aélis', lastName: 'Garnier', sex: 'F', age: 22, perks: [] });
    const told: string[] = [];
    let n = 0;
    for (let w = 0; w < 26 && !s.gameOver; w++) {
      told.push(liveDays(s, 7).message);
      for (let i = 0; i < 50 && s.encounter; i++) encounterAction(s, i < 2 ? 'pay' : 'surrender');
      const ch = openChapter(s); if (ch?.options?.length) chooseStory(s, (ch.options.find(o => !o.disabled) ?? ch.options[0]).id);
      for (let k = 0; k < 6; k++) { const c = pendingAffairCard(s); if (!c) break; const o = c.options.filter(x => !x.disabled); chooseAffair(s, c.affairId, o[n++ % o.length].id); }
    }
    const all = told.join('\n');
    const praised = s.events.filter(e => e.type === 'work_praise' && e.actorId === s.playerId).length;
    expect(praised).toBeGreaterThanOrEqual(5); // le patron est content chaque semaine…
    expect((all.match(/satisfaite? de ton travail/g) ?? []).length).toBe(1); // … et le récit le dit une fois
    expect(all).not.toMatch(/du travail d’Aélis/);
    expect(s.events.some(e => e.type === 'dividend' && e.actorId === s.playerId && e.businessId)).toBe(true); // contremaître, primée…
    expect(all).toMatch(/ h de travail \(contremaîtresse au [^)]+\), et \d+ d de prime\./); // … et la prime se lit avec les heures
    expect(all).not.toMatch(/Prime de contremaître/);
    expect(told.some(m => /Nouvelle place : /.test(m))).toBe(true); // une promotion en chemin…
    for (const m of told) { // … qui ne nomme pas deux fois la nouvelle place
      const job = /Nouvelle place : ([^.]+)\./.exec(m)?.[1];
      if (job) expect(m).not.toContain(`(${job})`);
    }
    expect(all).not.toMatch(BAD);
    // Aélis est une femme : sa place s'accorde (playtest du 14/12, C1 : « Nouvelle place : apprenti » pour Héloïse)
    expect(all).not.toMatch(/(Nouvelle place : |\()(apprenti|compagnon|maître|contremaître) /);
    expect(all).toMatch(/Nouvelle place : (apprentie|compagnonne|maîtresse|contremaîtresse) au /);
    expect(aliveCharacters(s).length).toBeGreaterThan(0);
  });

  // Playtest du 17/12/2026 (profil débutant, téléphone) : « Nouvelle place : apprenti au Fournil de Perrine », puis
  // parmi les faits marquants « Aymeric … entre en apprentissage au Fournil de Perrine » : la même embauche, deux fois.
  it('la semaine où le pilote trouve une place, le récit la nomme une fois, en tutoyant', () => {
    const s = createWorld(42, { firstName: 'Aymeric', lastName: 'Garnier', sex: 'M', age: 24, perks: ['pecule'] });
    let m = '';
    for (let i = 0; i < 6 && !/Nouvelle place/.test(m); i++) {
      const ch = openChapter(s); if (ch?.options?.length) chooseStory(s, (ch.options.find(o => !o.disabled) ?? ch.options[0]).id);
      m = liveDays(s, 7).message;
    }
    expect(m).toMatch(/Nouvelle place : apprenti au Fournil de Perrine\./);
    expect(m).not.toMatch(/Aymeric Garnier entre en apprentissage/);
    const hire = s.events.find(e => e.type === 'contract' && e.actorId === s.playerId)!;
    expect(hire.data?.told).toBe(1); // et pas de notification à part
  });

  it('une embauche que la ligne de la place ne dit pas reste un fait', () => {
    const sc = scene();
    const k = contract(sc.s);
    const hire = logEvent(sc.s, { type: 'contract', actorId: sc.p.id, businessId: k.businessId, importance: 2, text: 'Aélis Garnier entre en apprentissage au fournil.' });
    expect(weekFacts(sc.s, sc.p, sc.seq0).facts).toContain(hire.text);
    expect(weekFacts(sc.s, sc.p, sc.seq0, { placeSaid: true }).facts).not.toContain(hire.text);
  });
});

