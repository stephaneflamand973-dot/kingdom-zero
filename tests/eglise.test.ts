// Story 030 (production/epics/kingdom-zero/story-030-eglise.md) : l'Église.
// Sacristain, clerc (école), curé (dîme, sermon, mariages, aumône, asile), abbé. Fiche : design/gdd/eglise.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, npcs, residents, settlementIdOf, getRelation, ensureRelation, totalMoney, checkIntegrity, toDate,
  EGLISE, writeLetters, joinChurch, joinRefusal, serveChurch, holdSchool, pupilsOf, takeCure, cureRefusal, takeAbbey, abbeyRefusal,
  preach, sermonRelief, sermonPower, computeUnrest, giveAlms, grantAsylum, asylumRefusal, titheWeek, churchWedding,
  churchTitle, churchLands, leaveChurch, proposeMarriage, wed, hourlyJustice, addWanted, wantedFor, MIN_PER_DAY, START_OFFSET_MIN,
} from '../src/engine';
import type { Character, GameState, Settlement } from '../src/engine';

interface Scene { s: GameState; p: Character; st: Settlement }

/** Valcendre (graine 42), lundi 8 h : le joueur sur la place de son village. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const st = s.settlements[settlementIdOf(s, p.homeId)];
  p.locationId = st.squareId;
  jump(s, 2 * 60); // 8 h
  return { s, p, st };
}

/** Le joueur au rang demandé, dans sa paroisse (curé depuis aujourd'hui pour le rang 3). */
function ranked(rank: 1 | 2 | 3 | 4, service = 0): Scene {
  const sc = scene();
  sc.p.church = { rank, parishId: sc.st.id, service, since: 0, cureDay: rank >= 3 ? toDate(sc.s.time).day : undefined };
  return sc;
}

/** Trois enfants de la localité en âge d'aller à l'école (9 ans). */
function withPupils(s: GameState, st: Settlement): void {
  residents(s, st.id).filter(c => c.parentIds.some(id => s.characters[id]?.alive) && c.age < 30).slice(0, 3).forEach(c => { c.age = 9; });
}

/** Saute dans le temps sans simuler les heures sautées (les heures traitées suivent l'horloge). */
function jump(s: GameState, minutes: number): void {
  s.time += minutes;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
}

/** Avance au dimanche suivant, 9 h. */
function toSunday(s: GameState): void {
  const d = toDate(s.time);
  jump(s, ((6 - d.weekday + 7) % 7 || 7) * MIN_PER_DAY + (9 - d.hour) * 60);
}

describe('entrer au service de l’Église et servir', () => {
  it('on entre sur la place, comme sacristain de la localité', () => {
    const { s, p, st } = scene();
    p.locationId = Object.values(s.locations).find(l => l.kind === 'farm' && l.settlementId === st.id)!.id;
    expect(joinChurch(s).ok).toBe(false);
    p.locationId = st.squareId;
    const r = joinChurch(s);
    expect(r.ok, r.message).toBe(true);
    expect(p.church).toMatchObject({ rank: 1, parishId: st.id, service: 0 });
    expect(churchTitle(p)).toBe(p.sex === 'F' ? 'Sacristine' : 'Sacristain');
  });

  it('un recherché ne peut pas entrer au service', () => {
    const { s, p, st } = scene();
    addWanted(s, p.id, st.id, 'vol', 10);
    expect(joinRefusal(s)).toMatch(/recherché/);
  });

  it('servir fait monter le service ; à 20, le sacristain devient clerc, annoncé une fois', () => {
    const { s, p } = ranked(1, EGLISE.ranks.clerc - 3);
    const r = serveChurch(s);
    expect(r.ok, r.message).toBe(true);
    expect(p.church!.service).toBe(EGLISE.ranks.clerc - 3 + EGLISE.servePerHour * EGLISE.serveHours);
    expect(p.church!.rank).toBe(2);
    expect(r.message).toMatch(/désormais/);
    const titles = () => s.events.filter(e => e.type === 'title' && e.actorId === p.id).length;
    const n = titles();
    serveChurch(s);
    expect(titles()).toBe(n);
  });

  it('sous 20 de service, on reste sacristain', () => {
    const { s, p } = ranked(1, 0);
    expect(serveChurch(s).ok).toBe(true);
    expect(p.church!.rank).toBe(1);
  });

  it('on ne sert pas la nuit, ni loin de sa paroisse', () => {
    const { s, p, st } = ranked(1);
    jump(s, 14 * 60); // 22 h
    expect(serveChurch(s).ok).toBe(false);
    jump(s, 10 * 60); // 8 h le lendemain
    p.locationId = Object.values(s.locations).find(l => l.kind === 'square' && l.settlementId !== st.id)!.id;
    expect(serveChurch(s).ok).toBe(false);
    expect(p.church!.service).toBe(0);
  });

  it('quitter l’Église fait perdre le rang', () => {
    const { s, p } = ranked(3, 80);
    expect(leaveChurch(s).ok).toBe(true);
    expect(p.church).toBeUndefined();
  });
});

describe('l’école du clerc', () => {
  it('les enfants apprennent la gestion, un parent par enfant paie, l’argent ne se crée pas', () => {
    const { s, p, st } = ranked(2, 20);
    withPupils(s, st);
    const kids = pupilsOf(s, st.id);
    expect(kids.length).toBeGreaterThan(0);
    for (const k of kids) for (const id of k.parentIds) if (s.characters[id]) s.characters[id].money = Math.max(s.characters[id].money, 50);
    const xp0 = kids.map(k => (k.skillXp.gestion ?? 0) + k.skills.gestion * 1000);
    const m0 = p.money, total0 = totalMoney(s);
    const r = holdSchool(s);
    expect(r.ok, r.message).toBe(true);
    kids.forEach((k, i) => expect((k.skillXp.gestion ?? 0) + k.skills.gestion * 1000).toBeGreaterThan(xp0[i]));
    const payers = kids.filter(k => k.parentIds.some(id => s.characters[id]?.alive && !s.characters[id].isPlayer)).length;
    expect(p.money - m0).toBe(payers * EGLISE.schoolFee);
    expect(totalMoney(s)).toBe(total0);
    expect(p.church!.service).toBe(20 + EGLISE.schoolService);
  });

  it('une fois par jour, et pas pour un sacristain', () => {
    const { s, st } = ranked(2, 20);
    withPupils(s, st);
    expect(holdSchool(s).ok).toBe(true);
    expect(holdSchool(s).ok).toBe(false);
    const b = ranked(1, 0);
    withPupils(b.s, b.st);
    expect(holdSchool(b.s).message).toMatch(/Il faut être/);
  });
});

describe('l’écritoire du clerc', () => {
  it('les trois habitants les plus aisés paient chacun 2 d, une fois par jour ; pas pour un sacristain', () => {
    const { s, p, st } = ranked(2, 40);
    const pop = residents(s, st.id).filter(c => c.age >= 16);
    pop.forEach((c, i) => { c.money = i < 4 ? 100 + i : 10; });
    const rich = pop.slice(1, 4); // les trois plus riches : 101, 102, 103
    const m0 = p.money, total0 = totalMoney(s);
    const before = rich.map(c => c.money);
    const r = writeLetters(s);
    expect(r.ok, r.message).toBe(true);
    expect(p.money - m0).toBe(EGLISE.writingClients * EGLISE.writingFee);
    expect(totalMoney(s)).toBe(total0);
    expect(s.events.some(e => e.type === 'title')).toBe(false);
    // le message nomme les trois clients : les plus riches, pas le quatrième (100 d)
    rich.forEach(c => expect(r.message).toContain(`pour ${c.firstName}`));
    if (!rich.some(c => c.firstName === pop[0].firstName)) expect(r.message).not.toContain(`pour ${pop[0].firstName}`);
    expect(before.length).toBe(3);
    expect(writeLetters(s).ok).toBe(false);
    const b = ranked(1, 0);
    expect(writeLetters(b.s).message).toMatch(/clerc|clergesse/);
  });
});

describe('la cure', () => {
  it('exige le service et le célibat ; ensuite, plus de mariage', () => {
    const { s, p } = ranked(2, EGLISE.ranks.cure - 1);
    expect(cureRefusal(s)).toMatch(/service/);
    p.church!.service = EGLISE.ranks.cure;
    const spouse = npcs(s).find(c => !c.spouseId && c.age > 20 && c.sex !== p.sex)!;
    p.spouseId = spouse.id;
    expect(cureRefusal(s)).toMatch(/marié/);
    p.spouseId = undefined;
    const r = takeCure(s);
    expect(r.ok, r.message).toBe(true);
    expect(p.church!.rank).toBe(3);
    spouse.locationId = p.locationId;
    expect(proposeMarriage(s, spouse.id).message).toMatch(/ne se marie pas/);
  });
});

describe('la dîme du lundi', () => {
  it('chaque adulte aisé de la paroisse verse 2 % de sa bourse, au plus 2 d ; rien pour un clerc', () => {
    const { s, p, st } = ranked(3, 60);
    const minor = residents(s, st.id)[0];
    minor.age = EGLISE.titheAge - 4; minor.money = 200;
    const adults = residents(s, st.id).filter(c => c.age >= EGLISE.titheAge);
    adults.forEach((c, i) => { c.money = [10, 49, 60, 200][i % 4]; });
    const due = adults.reduce((t, c) => t + Math.min(EGLISE.titheCap, Math.floor(c.money * EGLISE.titheRate)), 0);
    expect(due).toBeGreaterThan(0);
    const m0 = p.money, total0 = totalMoney(s);
    titheWeek(s);
    expect(p.money - m0).toBe(due);
    expect(minor.money).toBe(200);
    expect(totalMoney(s)).toBe(total0);
    p.church!.rank = 2;
    const m1 = p.money;
    titheWeek(s);
    expect(p.money).toBe(m1);
  });
});

describe('le sermon du dimanche', () => {
  it('prêcher la paix fait baisser la grogne de la semaine ; une fois par dimanche', () => {
    const { s, p, st } = ranked(3, 60);
    expect(preach(s, 'paix').ok).toBe(false); // lundi
    toSunday(s);
    const before = computeUnrest(s, st);
    const r = preach(s, 'paix');
    expect(r.ok, r.message).toBe(true);
    const power = sermonPower(p);
    expect(sermonRelief(s, st)).toBe(power);
    expect(before).toBeGreaterThan(power);
    expect(Math.abs(computeUnrest(s, st) - (before - power))).toBeLessThanOrEqual(1); // arrondi de la grogne
    expect(preach(s, 'paix').ok).toBe(false);
    jump(s, EGLISE.sermonDays * MIN_PER_DAY);
    expect(sermonRelief(s, st)).toBe(0);
  });

  it('prêcher contre les puissants attise la grogne et fâche le seigneur', () => {
    const { s, p, st } = ranked(3, 60);
    toSunday(s);
    const lord = s.orgs[st.lordHouseId].leaderId!;
    ensureRelation(s, lord, p.id);
    const a0 = getRelation(s, lord, p.id).affinity;
    expect(preach(s, 'colere').ok).toBe(true);
    expect(sermonRelief(s, st)).toBe(-sermonPower(p));
    // une heure passe pendant le sermon : l'avis du seigneur peut bouger d'un ou deux points
    expect(getRelation(s, lord, p.id).affinity).toBeLessThanOrEqual(a0 + EGLISE.angryLord + 2);
  });

  it('un clerc ne prêche pas', () => {
    const { s } = ranked(2, 40);
    toSunday(s);
    expect(preach(s, 'paix').ok).toBe(false);
  });
});

describe('les mariages, l’aumône, l’asile', () => {
  it('le curé bénit les noces de sa paroisse et reçoit le casuel ; pas un clerc', () => {
    const { s, p, st } = ranked(3, 60);
    const [a, b] = residents(s, st.id).filter(c => !c.spouseId && c.age >= 18);
    a.money = 80; b.money = 20;
    const m0 = p.money;
    expect(churchWedding(s, a, b, st.id)).toMatch(/bénit/);
    expect(p.money - m0).toBe(EGLISE.weddingFee);
    p.church!.rank = 2;
    expect(churchWedding(s, a, b, st.id)).toBe('');
    expect(p.money - m0).toBe(EGLISE.weddingFee);
  });

  it('les noces d’habitants de la paroisse le disent dans la chronique', () => {
    const { s, st } = ranked(3, 60);
    const [a, b] = residents(s, st.id).filter(c => !c.spouseId && c.age >= 18 && c.sex === 'M').concat(residents(s, st.id).filter(c => !c.spouseId && c.age >= 18 && c.sex === 'F')).filter((_, i, arr) => i === 0 || i === arr.length - 1);
    wed(s, a, b);
    expect(s.events.find(e => e.type === 'wedding')!.text).toMatch(/bénit leur union/);
  });

  it('l’aumône donne 2 d à cinq pauvres au plus, qui s’en souviennent', () => {
    const { s, p, st } = ranked(3, 60);
    p.money = 50;
    residents(s, st.id).forEach(c => { c.money = Math.max(c.money, EGLISE.almsPoor); });
    const poor = residents(s, st.id).slice(0, 7);
    poor.forEach(c => { c.money = 0; ensureRelation(s, c.id, p.id); });
    const total0 = totalMoney(s);
    const r = giveAlms(s);
    expect(r.ok, r.message).toBe(true);
    expect(p.money).toBe(50 - EGLISE.almsAmount);
    const helped = s.events.find(e => e.type === 'help' && e.actorId === p.id)!.witnesses;
    expect(helped.length).toBe(EGLISE.almsAmount / EGLISE.almsShare);
    expect(helped.every(id => poor.some(c => c.id === id))).toBe(true);
    for (const id of helped) expect(getRelation(s, id, p.id).affinity).toBeGreaterThanOrEqual(EGLISE.almsAffinity - 1);
    expect(totalMoney(s)).toBe(total0);
  });

  it('l’asile protège un recherché des gardes pendant une semaine', () => {
    const run = (asylum: boolean) => {
      const { s, p, st } = ranked(3, 60);
      const outlaw = residents(s, st.id).find(c => c.profession !== 'garde' && c.profession !== 'soldat' && c.age >= 18)!;
      const guard = npcs(s).find(c => c.profession === 'garde' || c.profession === 'soldat')!;
      outlaw.locationId = p.locationId; outlaw.health = 20;
      addWanted(s, outlaw.id, st.id, 'vol', 10);
      if (asylum) expect(grantAsylum(s, outlaw.id).ok).toBe(true);
      guard.locationId = p.locationId; guard.health = 100;
      guard.activity = { kind: 'work', locationId: p.locationId, since: s.time };
      hourlyJustice(s);
      return { s, outlaw };
    };
    const shielded = run(true);
    expect(wantedFor(shielded.s, shielded.outlaw.id)).toBeDefined();
    expect(shielded.outlaw.jailedUntil ?? 0).toBe(0);
    expect(shielded.s.events.some(e => (e.type === 'jail' || e.type === 'arrest') && e.actorId === shielded.outlaw.id)).toBe(false);
    const exposed = run(false);
    expect(exposed.s.events.some(e => (e.type === 'jail' || e.type === 'arrest') && e.actorId === exposed.outlaw.id)).toBe(true);
  });

  it('l’asile fâche le seigneur et n’est donné qu’à un recherché', () => {
    const { s, p, st } = ranked(3, 60);
    const n = residents(s, st.id).find(c => c.age >= 18)!;
    n.locationId = p.locationId;
    expect(asylumRefusal(s, n.id)).toMatch(/recherché/);
    addWanted(s, n.id, st.id, 'vol', 10);
    const lord = s.orgs[st.lordHouseId].leaderId!;
    ensureRelation(s, lord, p.id);
    const a0 = getRelation(s, lord, p.id).affinity;
    expect(grantAsylum(s, n.id).ok).toBe(true);
    expect(getRelation(s, lord, p.id).affinity).toBe(a0 + EGLISE.asylumLord);
    n.locationId = p.locationId;
    expect(asylumRefusal(s, n.id)).toMatch(/déjà/);
  });
});

describe('l’abbaye', () => {
  it('exige un an de cure, 150 de service et l’appui du seigneur ; la dîme vaut alors pour toutes ses terres', () => {
    const { s, p, st } = ranked(3, EGLISE.ranks.abbe);
    expect(abbeyRefusal(s)).toMatch(/jours/);
    p.church!.cureDay = toDate(s.time).day - EGLISE.abbeDays;
    const lord = s.orgs[st.lordHouseId].leaderId!;
    ensureRelation(s, lord, p.id);
    s.characters[lord].relations[p.id].affinity = EGLISE.abbeAffinity - 1;
    expect(abbeyRefusal(s)).toMatch(/appui/);
    s.characters[lord].relations[p.id].affinity = EGLISE.abbeAffinity;
    const r = takeAbbey(s);
    expect(r.ok, r.message).toBe(true);
    const lands = churchLands(s, p);
    expect(lands.length).toBe(s.settlementOrder.filter(id => s.settlements[id].lordHouseId === st.lordHouseId).length);
    const other = lands.find(x => x.id !== st.id);
    if (other) {
      const c = residents(s, other.id).find(x => x.age >= EGLISE.titheAge)!;
      c.money = 100;
      const m0 = c.money;
      titheWeek(s);
      expect(c.money).toBe(m0 - EGLISE.titheCap);
    }
    expect(checkIntegrity(s)).toEqual([]);
  });
});
