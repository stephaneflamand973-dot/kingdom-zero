// Story 036 — l'ombre : filer un habitant, faire chanter, vendre ses secrets au seigneur.
import { describe, expect, it } from 'vitest';
import {
  blackmail, blackmailable, follow, settlementIdOf, blackmailPrice, blackmailRefusal, createWorld, getRelation, KIND_LABEL, logEvent, moneyBalance,
  OMBRE, petition, playerSecrets, secretSaleOffer, sellSecrets, tail, tailChance, tailRefusal, totalMoney,
  wantedFor, type Character, type GameState,
} from '../src/engine';
import { nextRandom } from '../src/engine/rng';

/** Place l'état du hasard pour que le prochain tirage tombe sous (ou au-dessus de) `p`. */
function nextRoll(s: GameState, below: boolean, p: number) {
  for (let k = 1; k < 100000; k++) {
    const probe = { rng: k } as GameState;
    if ((nextRandom(probe) < p) === below) { s.rng = k; return; }
  }
  throw new Error('aucun tirage');
}

/** Le joueur et deux habitants adultes, éveillés, au même endroit ; une bande dont le premier fait partie. */
function scene(seed = 3601) {
  const s = createWorld(seed);
  const p = s.characters.player;
  const busy = new Set(Object.values(s.orgs).flatMap(o => o.members));
  const [a, b] = s.characterOrder.map(id => s.characters[id])
    .filter(c => c.alive && !c.isPlayer && c.age >= 18 && !busy.has(c.id)).slice(0, 2);
  for (const c of [a, b]) {
    c.locationId = p.locationId;
    c.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' };
    c.traits = ['travailleur'];
    c.money = 200;
  }
  s.orgs.g_ombre = { id: 'g_ombre', name: 'Bande des Corbeaux', kind: 'gang', leaderId: null, members: [a.id], roles: { [a.id]: 'membre' },
    treasury: 0, stash: {}, seatId: s.settlementOrder[0], founded: 0, relations: {}, heat: 0, dues: 0, patrolRoads: [], service: {} };
  s.orgOrder.push('g_ombre');
  const house = Object.values(s.orgs).find(o => o.kind === 'house' && o.leaderId && s.characters[o.leaderId]?.alive)!;
  const lord = s.characters[house.leaderId!];
  lord.locationId = p.locationId;
  lord.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' };
  cast.set(s, [a, b, lord]);
  return { s, p, a, b, house, lord };
}

/** Ramène ces personnes près du joueur, éveillées (filer prend trois heures : chacun a vaqué à ses affaires). */
const cast = new WeakMap<GameState, Character[]>();
function meet(s: GameState) {
  const p = s.characters.player;
  for (const c of cast.get(s) ?? []) { c.locationId = p.locationId; c.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: '' }; }
}

/** Un larcin sans témoin commis par `c`, tel que crime.ts l'écrit. */
function larcin(s: GameState, c: Character) {
  return logEvent(s, { type: 'theft', locationId: c.locationId, importance: 2, text: 'Un pain a disparu du fournil. Personne n\'a rien vu.', witnesses: [], data: { item: 'bread', n: 1, culprit: c.id } });
}

describe('Filer quelqu’un', () => {
  it('réussi, le dossier reçoit la bande et le larcin ; puis il faut attendre une semaine', () => {
    const { s, p, a, b } = scene();
    larcin(s, a);
    larcin(s, b); // le larcin d'un autre ne va pas au dossier de celui-ci
    logEvent(s, { type: 'racket', actorId: a.id, importance: 2, text: `${a.firstName} rançonne un voisin.`, witnesses: [b.id] });
    nextRoll(s, true, tailChance(s, a.id));
    const t0 = s.time, xp0 = p.skills.discretion * 1000 + (p.skillXp.discretion ?? 0);
    const r = tail(s, a.id);
    // le joueur a suivi sa cible : il est là où elle est allée
    if (s.locations[a.locationId].kind !== 'road') expect(p.locationId).toBe(a.locationId);
    meet(s);
    expect(r.ok).toBe(true);
    expect(r.message).toContain(KIND_LABEL.recruit);
    expect(r.message).toContain(KIND_LABEL.larcin);
    expect(r.message).toContain('dossier');
    expect(s.time - t0).toBe(OMBRE.tailMinutes);
    const mine = playerSecrets(s).filter(x => x.actorId === a.id).map(x => x.kind).sort();
    expect(mine).toEqual(['larcin', 'racket', 'recruit']);
    expect(p.skills.discretion * 1000 + (p.skillXp.discretion ?? 0)).toBeGreaterThan(xp0);
    // le fait n'est connu que du joueur : la cible ne le colporte pas
    const fact = s.shadow!.dossier.find(x => x.kind === 'recruit')!;
    expect(a.knownEvents).not.toContain(fact.id);
    expect(tailRefusal(s, a.id)).toContain('il y a peu');
    s.time += OMBRE.tailCooldownDays * 1440;
    expect(tailRefusal(s, a.id)).toBeUndefined();
    // filer à nouveau ne double pas le dossier
    nextRoll(s, true, tailChance(s, a.id));
    expect(tail(s, a.id).message).toContain('sans histoire');
    expect(s.shadow!.dossier.length).toBe(3);
  });

  it('le joueur suit sa cible dans la localité, pas sur la route ni dans une autre localité', () => {
    const { s, p, a } = scene();
    const sid = settlementIdOf(s, p.locationId);
    const here = Object.values(s.locations).find(l => l.kind !== 'road' && l.id !== p.locationId && settlementIdOf(s, l.id) === sid)!;
    const far = Object.values(s.locations).find(l => l.kind !== 'road' && settlementIdOf(s, l.id) !== sid)!;
    const road = Object.values(s.locations).find(l => l.kind === 'road')!;
    const start = p.locationId;
    for (const l of [far, road]) { a.locationId = l.id; expect(follow(s, p, a)).toBe(''); expect(p.locationId).toBe(start); }
    a.locationId = here.id;
    expect(follow(s, p, a)).toContain('jusqu’');
    expect(p.locationId).toBe(here.id);
    expect(p.activity.locationId).toBe(here.id);
  });

  it('un homme déjà recherché : ses secrets ne valent plus rien, le message le dit', () => {
    const { s, a, house } = scene();
    s.wanted.push({ characterId: a.id, houseId: house.id, reason: 'brigandage', bounty: 60, sinceDay: 0 });
    nextRoll(s, true, tailChance(s, a.id));
    expect(tail(s, a.id).message).toContain('déjà recherché');
    expect(playerSecrets(s)).toEqual([]);
  });

  it('raté, la cible le remarque ; sans rien à cacher, le dialogue le dit', () => {
    const { s, p, a, b } = scene();
    nextRoll(s, false, tailChance(s, a.id));
    const r0 = getRelation(s, a.id, p.id);
    const aff = r0.affinity, tr = r0.trust;
    expect(tail(s, a.id).message).toContain('te remarque');
    meet(s);
    expect(getRelation(s, a.id, p.id).affinity).toBe(aff - 8);
    expect(getRelation(s, a.id, p.id).trust).toBe(tr - 10);
    expect(playerSecrets(s)).toEqual([]);
    nextRoll(s, true, tailChance(s, b.id));
    expect(tail(s, b.id).message).toContain('sans histoire');
    b.activity = { kind: 'sleep', locationId: b.locationId, since: s.time, note: '' };
    expect(tailRefusal(s, b.id)).toContain('pas là');
  });
});

describe('Faire chanter', () => {
  it('la cible paie le secret le plus grave, une fois ; le secret ne se vend ni ne se dénonce plus', () => {
    const { s, p, a, lord } = scene();
    larcin(s, a);
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    const m0 = totalMoney(s);
    const pm = p.money, am = a.money;
    expect(blackmailPrice(s, a.id)).toBe(OMBRE.values.recruit);
    const r = blackmail(s, a.id);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(pm + OMBRE.values.recruit);
    expect(a.money).toBe(am - OMBRE.values.recruit);
    expect(getRelation(s, a.id, p.id).trust).toBeLessThanOrEqual(-30);
    expect(blackmailable(s, a.id)).toEqual([]);
    expect(blackmailRefusal(s, a.id)).toContain('Tu ne sais rien');
    expect(secretSaleOffer(s, lord.id).secrets).toEqual([]);
    petition(s, lord.id, 'denounce');
    expect(wantedFor(s, a.id)).toBeUndefined();
    expect(moneyBalance(m0, s)).toBe(0);
    // le chantage est un secret à deux ; qui l'apprend estime moins le joueur
    const ev = s.events.find(e => e.type === 'blackmail')!;
    expect(ev.witnesses.sort()).toEqual([p.id, a.id].sort());
    expect(lord.knownEvents).not.toContain(ev.id);
  });

  it('le prix ne dépasse pas la bourse ; refus : bourse vide, secret trop connu, vol déjà puni', () => {
    const { s, a, b } = scene();
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    a.money = 12;
    expect(blackmailPrice(s, a.id)).toBe(12);
    a.money = OMBRE.minPurse - 1;
    expect(blackmailRefusal(s, a.id)).toContain('rien à te donner');
    a.money = 200;
    const fact = s.shadow!.dossier[0];
    const others = s.characterOrder.map(id => s.characters[id]).filter(c => c.alive && !c.isPlayer && c.id !== a.id).slice(0, OMBRE.maxKnowers);
    for (const c of others) c.knownEvents.push(fact.id);
    expect(blackmailRefusal(s, a.id)).toContain('Tu ne sais rien');
    // un vol pris sur le fait est déjà public : il se vend, il ne se monnaie pas
    logEvent(s, { type: 'theft_caught', actorId: b.id, importance: 3, text: `${b.firstName} est surpris à voler.`, witnesses: [s.playerId] });
    expect(playerSecrets(s).some(x => x.actorId === b.id && x.kind === 'theft_caught')).toBe(true);
    expect(blackmailable(s, b.id)).toEqual([]);
  });

  it('une cible colérique peut refuser : rien payé, le secret reste', () => {
    const { s, p, a } = scene();
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    a.traits = ['colerique'];
    const pm = p.money;
    nextRoll(s, true, OMBRE.refuseChance);
    expect(blackmail(s, a.id).message).toContain('Dénonce-moi');
    expect(p.money).toBe(pm);
    expect(blackmailable(s, a.id).length).toBe(1);
    nextRoll(s, false, OMBRE.refuseChance);
    blackmail(s, a.id);
    expect(p.money).toBe(pm + OMBRE.values.recruit);
  });
});

describe('Vendre ses secrets', () => {
  it('la maison paie la moitié de chaque secret, un avis par coupable, et pas deux fois', () => {
    const { s, p, a, b, house, lord } = scene();
    larcin(s, a);
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    // le larcin d'abord dans la mémoire : la vente prend quand même le crime le plus grave
    s.shadow!.dossier.reverse(); p.knownEvents.reverse();
    logEvent(s, { type: 'plot', actorId: b.id, targetId: lord.id, importance: 3, text: `${b.firstName} paie des assassins.`, witnesses: [b.id, p.id] });
    logEvent(s, { type: 'plot', actorId: lord.id, importance: 3, text: `${lord.firstName} complote.`, witnesses: [lord.id, p.id] });
    house.treasury = 1000;
    const m0 = totalMoney(s);
    const pm = p.money;
    const offer = secretSaleOffer(s, lord.id);
    expect(offer.secrets.map(x => x.actorId).sort()).toEqual([a.id, b.id].sort());
    const want = Math.max(OMBRE.values.recruit, OMBRE.values.larcin) * OMBRE.saleShare + OMBRE.values.plot * OMBRE.saleShare;
    expect(offer.value).toBe(want);
    const tr = getRelation(s, lord.id, p.id).trust;
    expect(sellSecrets(s, lord.id).ok).toBe(true);
    expect(p.money).toBe(pm + want);
    expect(house.treasury).toBe(1000 - want);
    expect(getRelation(s, lord.id, p.id).trust).toBe(tr + 2);
    expect(wantedFor(s, b.id)?.reason).toBe('complot');
    expect(wantedFor(s, a.id)).toBeDefined();
    expect(wantedFor(s, lord.id)).toBeUndefined();
    expect(moneyBalance(m0, s)).toBe(0);
    // relâchés, les coupables ne se revendent pas
    s.wanted = [];
    expect(secretSaleOffer(s, lord.id).secrets).toEqual([]);
  });

  it('un trésor maigre paie ce qu’il peut ; refus pour un joueur recherché ou sans secret', () => {
    const { s, p, a, house, lord } = scene();
    expect(sellSecrets(s, lord.id).ok).toBe(false);
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    house.treasury = OMBRE.keep + 5;
    s.wanted.push({ characterId: p.id, houseId: house.id, reason: 'vol', bounty: 10, sinceDay: 0 });
    expect(sellSecrets(s, lord.id).message).toContain('On te recherche');
    s.wanted = [];
    const pm = p.money;
    expect(sellSecrets(s, lord.id).message).toContain('son trésor n’en a pas plus');
    expect(p.money).toBe(pm + 5);
    expect(house.treasury).toBe(OMBRE.keep);
  });

  it('la dénonciation gratuite reprend les secrets du dossier', () => {
    const { s, a, lord } = scene();
    nextRoll(s, true, tailChance(s, a.id));
    tail(s, a.id);
    meet(s);
    // la mémoire des rumeurs s'efface ; le dossier reste
    s.characters.player.knownEvents = [];
    petition(s, lord.id, 'denounce');
    expect(wantedFor(s, a.id)?.reason).toBe('appartenance à une bande');
    // un coupable recherché n'est plus un secret
    expect(playerSecrets(s).some(x => x.actorId === a.id)).toBe(false);
    expect(blackmailRefusal(s, a.id)).toContain('Tu ne sais rien');
  });
});
