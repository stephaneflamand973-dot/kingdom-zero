// Story 031 (production/epics/kingdom-zero/story-031-guilde.md) : les guildes de métier.
// Entrée comme compagnon, chef-d'œuvre jugé par les maîtres, élection du maître de la guilde. Fiche : design/gdd/guilde.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, settlementIdOf, getRelation, ensureRelation, totalMoney, checkIntegrity, toDate, START_OFFSET_MIN,
  GUILDE, hourTick, joinGuild, joinGuildRefusal, craftGuild, playerGuild, mastersOf, workMasterpiece, presentMasterpiece, presentRefusal,
  juryChance, guildVotes, guildElection, craftGuildWeek, setGuildDues, leaveGuild, guildTitle, MASTER_SKILL, onDeathOrgs, WORK_SKILL, P, transferMoney,
} from '../src/engine';
import type { Business, Character, GameState } from '../src/engine';
import { nextRandom } from '../src/engine/rng';

/** Un état du tirage dont le prochain nombre vérifie `ok`. */
function rngWhere(ok: (x: number) => boolean): number {
  for (let r = 1; r < 100000; r++) { const s = { rng: r } as GameState; if (ok(nextRandom(s))) return r; }
  throw new Error('aucun tirage');
}

/** Saute dans le temps sans simuler les heures sautées. */
function jump(s: GameState, minutes: number): void {
  s.time += minutes;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
}

interface Scene { s: GameState; p: Character; b: Business }

/** Graine 42, 8 h : le joueur compagnon dans un fournil, sur place. */
function scene(skill = 30): Scene {
  const s = createWorld(42);
  const p = player(s);
  const b = s.businessOrder.map(id => s.businesses[id]).find(x => x.kind === 'bakery' && x.ownerId && x.ownerId !== p.id)!;
  p.employerId = b.id;
  if (!b.employees.includes(p.id)) b.employees.push(p.id);
  p.locationId = b.locationId;
  p.skills.artisanat = skill;
  p.money = 200;
  jump(s, 2 * 60);
  return { s, p, b };
}

/** Le joueur membre depuis longtemps, prêt à présenter son chef-d'œuvre. */
function ready(skill = 55): Scene {
  const sc = scene(skill);
  joinGuild(sc.s);
  sc.p.guildSince = toDate(sc.s.time).day - GUILDE.minDays;
  sc.p.masterpiece = GUILDE.masterpieceHours;
  sc.p.locationId = sc.b.locationId;
  return sc;
}

describe('entrer dans la guilde', () => {
  it('le compagnon entre à son atelier ; la guilde naît avec les patrons du métier pour maîtres', () => {
    const { s, p, b } = scene();
    expect(craftGuild(s, 'bakery')).toBeUndefined();
    const total0 = totalMoney(s);
    const r = joinGuild(s);
    expect(r.ok, r.message).toBe(true);
    const g = craftGuild(s, 'bakery')!;
    expect(g.name).toBe(GUILDE.names.bakery);
    const owners = [...new Set(s.businessOrder.map(id => s.businesses[id]).filter(x => x.kind === 'bakery' && x.ownerId && s.characters[x.ownerId].alive && !s.characters[x.ownerId].isPlayer).map(x => x.ownerId!))];
    expect(mastersOf(g).sort()).toEqual(owners.sort());
    const best = owners.map(id => s.characters[id]).sort((x, y) => y.skills.artisanat - x.skills.artisanat || (x.id < y.id ? -1 : 1))[0];
    expect(g.leaderId).toBe(best.id);
    expect(g.roles[p.id]).toBe('membre');
    expect(g.treasury).toBe(GUILDE.entryFee);
    expect(totalMoney(s)).toBe(total0);
    expect(owners).toContain(b.ownerId);
    expect(joinGuildRefusal(s)).toMatch(/déjà/);
    expect(guildTitle(s, p)).toMatch(/compagn/);
  });

  it('il faut être compagnon du métier et être à son atelier', () => {
    const a = scene(5);
    expect(joinGuildRefusal(a.s)).toMatch(/compagnon du métier/);
    const b = scene();
    b.p.locationId = b.s.settlements[settlementIdOf(b.s, b.p.homeId)].squareId;
    expect(joinGuildRefusal(b.s)).toMatch(/On demande/);
    expect(joinGuild(b.s).ok).toBe(false);
    expect(craftGuild(b.s, 'bakery')).toBeUndefined();
    const c = scene();
    c.p.money = GUILDE.entryFee - 1;
    expect(joinGuildRefusal(c.s)).toMatch(/droit d’entrée/);
  });
});

describe('le chef-d’œuvre', () => {
  it('se travaille 4 h par 4 h jusqu’à 12 h, avec le savoir d’un maître', () => {
    const { s, p, b } = scene(MASTER_SKILL - 1);
    joinGuild(s);
    p.locationId = b.locationId;
    expect(workMasterpiece(s).ok).toBe(false);
    p.skills.artisanat = MASTER_SKILL;
    for (let i = 1; i <= 3; i++) {
      p.locationId = b.locationId; p.needs.energy = 90;
      const r = workMasterpiece(s);
      expect(r.ok, r.message).toBe(true);
      expect(p.masterpiece).toBe(Math.min(GUILDE.masterpieceHours, i * GUILDE.workHours));
      jump(s, 24 * 60 - GUILDE.workHours * 60); // le lendemain, même heure
    }
    p.locationId = b.locationId;
    expect(workMasterpiece(s).message).toMatch(/prêt/);
  });

  it('ne dépasse pas 12 h, se fait de jour, et plus du tout une fois maître', () => {
    const { s, p, b } = ready();
    p.masterpiece = GUILDE.masterpieceHours - 2;
    expect(workMasterpiece(s).ok).toBe(true);
    expect(p.masterpiece).toBe(GUILDE.masterpieceHours);
    p.masterpiece = 0;
    p.locationId = b.locationId;
    jump(s, (24 - toDate(s.time).hour + 22) % 24 * 60); // 22 h
    expect(toDate(s.time).hour).toBe(22);
    expect(workMasterpiece(s).message).toMatch(/nuit/);
    playerGuild(s)!.roles[p.id] = 'conseiller';
    jump(s, 10 * 60);
    expect(workMasterpiece(s).message).toMatch(/déjà maître/);
  });

  it('sans atelier du métier (renvoyé, ou passé à la forge), plus de chef-d’œuvre', () => {
    const { s, p, b } = ready();
    const forge = s.businessOrder.map(id => s.businesses[id]).find(x => x.kind === 'forge')!;
    b.employees = b.employees.filter(id => id !== p.id);
    p.employerId = forge.id; forge.employees.push(p.id);
    p.locationId = forge.locationId;
    expect(presentRefusal(s)).toMatch(/atelier du métier/);
    expect(workMasterpiece(s).ok).toBe(false);
  });

  it('ne se présente que fini, et avec de quoi payer le droit', () => {
    const { s, p } = ready();
    p.masterpiece = GUILDE.masterpieceHours - GUILDE.workHours;
    expect(presentRefusal(s)).toMatch(/pas fini/);
    p.masterpiece = GUILDE.masterpieceHours;
    p.money = GUILDE.masterpieceFee - 1;
    expect(presentRefusal(s)).toMatch(/droit de présentation/);
    expect(presentMasterpiece(s).ok).toBe(false);
  });

  it('ne se présente qu’après 28 jours de guilde', () => {
    const { s, p } = ready();
    p.guildSince = toDate(s.time).day - GUILDE.minDays + 1;
    expect(presentRefusal(s)).toMatch(/jours de guilde/);
  });

  it('reçu par le jury : maître juré, droit payé à la guilde, estime des maîtres', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    const masters = mastersOf(g).filter(id => id !== p.id);
    masters.forEach(id => ensureRelation(s, id, p.id));
    const a0 = masters.map(id => getRelation(s, id, p.id).affinity);
    const t0 = g.treasury, m0 = p.money;
    s.rng = rngWhere(x => x < 0.05);
    const r = presentMasterpiece(s);
    expect(r.ok, r.message).toBe(true);
    expect(g.roles[p.id]).toBe('conseiller');
    expect(g.treasury - t0).toBeGreaterThanOrEqual(GUILDE.masterpieceFee - 0);
    expect(m0 - p.money).toBeGreaterThanOrEqual(GUILDE.masterpieceFee);
    masters.forEach((id, i) => expect(getRelation(s, id, p.id).affinity).toBeGreaterThanOrEqual(a0[i] + 2));
    expect(guildTitle(s, p)).toMatch(/juré/);
    expect(s.events.some(e => e.type === 'title' && /chef-d’œuvre/.test(e.text))).toBe(true);
  });

  it('refusé : l’ouvrage est à refaire et le jury ne revient pas avant 14 jours', () => {
    const { s, p } = ready();
    s.rng = rngWhere(x => x > 0.99);
    const r = presentMasterpiece(s);
    expect(r.ok).toBe(true);
    expect(playerGuild(s)!.roles[p.id]).toBe('membre');
    expect(p.masterpiece).toBe(0);
    p.masterpiece = GUILDE.masterpieceHours;
    expect(presentRefusal(s)).toMatch(/ne te reverra pas/);
    p.masterpieceTry = toDate(s.time).day - GUILDE.retryDays;
    expect(presentRefusal(s)).toBeUndefined();
  });

  it('la chance du jury suit la compétence et l’estime des maîtres', () => {
    const { s, p } = ready(55);
    const g = playerGuild(s)!;
    for (const id of mastersOf(g)) { ensureRelation(s, id, p.id); s.characters[id].relations[p.id].affinity = 20; }
    expect(juryChance(s)).toBeCloseTo(GUILDE.juryBase + (55 - MASTER_SKILL) / GUILDE.jurySkillDiv + 20 / GUILDE.juryAffinityDiv, 6);
    for (const id of mastersOf(g)) s.characters[id].relations[p.id].affinity = -100;
    expect(juryChance(s)).toBe(GUILDE.juryMin);
  });
});

describe('le maître de la guilde', () => {
  it('chaque membre vote pour le maître qu’il estime le plus ; le joueur estimé est élu', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    g.roles[p.id] = 'conseiller';
    for (const id of g.members) if (id !== p.id) { ensureRelation(s, id, p.id); s.characters[id].relations[p.id].affinity = 90; }
    const votes = guildVotes(s, g);
    expect(votes[p.id]).toBe(g.members.length - 1);
    expect(guildElection(s, g)).toBe(p.id);
    expect(g.leaderId).toBe(p.id);
    expect(g.roles[p.id]).toBe('chef');
    expect(Object.values(g.roles).filter(r => r === 'chef').length).toBe(1);
  });

  it('à égalité, le maître sortant garde sa place', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    const chef = g.leaderId!;
    g.roles[p.id] = 'conseiller';
    // le chef vote pour l'autre maître (le joueur), un compagnon vote pour le chef : une voix chacun
    const m1 = Object.values(s.characters).find(c => c.alive && !c.isPlayer && !g.members.includes(c.id))!;
    g.members = [chef, p.id, m1.id]; g.roles[m1.id] = 'membre';
    ensureRelation(s, m1.id, chef); ensureRelation(s, m1.id, p.id);
    s.characters[m1.id].relations[chef].affinity = 90; s.characters[m1.id].relations[p.id].affinity = -90;
    expect(guildVotes(s, g)).toEqual({ [chef]: 1, [p.id]: 1 });
    expect(guildElection(s, g)).toBe(chef);
    expect(g.roles[p.id]).toBe('conseiller');
    // même égalité, le joueur sortant garde la place
    g.roles[chef] = 'conseiller'; g.leaderId = p.id; g.roles[p.id] = 'chef';
    expect(guildElection(s, g)).toBe(p.id);
  });

  it('l’élection a lieu chaque année, un lundi ; le joueur maître touche ses gages sur la caisse', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    g.roles[p.id] = 'conseiller';
    for (const id of g.members) if (id !== p.id) { ensureRelation(s, id, p.id); s.characters[id].relations[p.id].affinity = 90; }
    jump(s, (GUILDE.electionDays - toDate(s.time).day) * 24 * 60);
    expect(toDate(s.time).day % GUILDE.electionDays).toBe(0);
    transferMoney(s, P.c(p.id), P.o(g.id), 100 - g.treasury);
    const m0 = p.money;
    craftGuildWeek(s);
    expect(g.leaderId).toBe(p.id);
    expect(p.money - m0).toBe(GUILDE.chefPay);
    jump(s, 7 * 24 * 60);
    craftGuildWeek(s);
    expect(p.money - m0).toBe(2 * GUILDE.chefPay);
    expect(checkIntegrity(s), JSON.stringify(checkIntegrity(s))).toEqual([]);
    // caisse trop maigre : pas de gages
    transferMoney(s, P.o(g.id), P.c(p.id), g.treasury - (GUILDE.chefPay - 1));
    const m1 = p.money;
    jump(s, 7 * 24 * 60);
    craftGuildWeek(s);
    expect(p.money).toBe(m1);
  });

  it('le lundi à 7 h, la journée du monde tient l’élection de la guilde', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    g.roles[p.id] = 'conseiller';
    for (const id of g.members) if (id !== p.id) { ensureRelation(s, id, p.id); s.characters[id].relations[p.id].affinity = 90; }
    jump(s, (GUILDE.electionDays - toDate(s.time).day) * 24 * 60 + (7 - toDate(s.time).hour) * 60);
    const d = toDate(s.time);
    expect([d.day % GUILDE.electionDays, d.weekday, d.hour]).toEqual([0, 0, 7]);
    hourTick(s);
    expect(g.leaderId).toBe(p.id);
  });

  it('pas d’élection hors de la date', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    g.roles[p.id] = 'conseiller';
    for (const id of g.members) if (id !== p.id) { ensureRelation(s, id, p.id); s.characters[id].relations[p.id].affinity = 90; }
    const chef = g.leaderId;
    craftGuildWeek(s);
    expect(g.leaderId).toBe(chef);
  });

  it('le maître de la guilde fixe la cotisation, entre 1 et 5 d', () => {
    const { s, p } = ready();
    const g = playerGuild(s)!;
    expect(setGuildDues(s, 4).ok).toBe(false);
    g.roles[g.leaderId!] = 'conseiller'; g.leaderId = p.id; g.roles[p.id] = 'chef';
    expect(setGuildDues(s, 9).ok).toBe(true);
    expect(g.dues).toBe(GUILDE.duesMax);
    setGuildDues(s, 0);
    expect(g.dues).toBe(GUILDE.duesMin);
    // relever la cotisation déplaît aux autres membres
    const other = g.members.find(id => id !== p.id)!;
    ensureRelation(s, other, p.id);
    const a0 = getRelation(s, other, p.id).affinity;
    setGuildDues(s, 3);
    expect(getRelation(s, other, p.id).affinity).toBeLessThan(a0);
  });

  it('le joueur qui quitte la guilde ou meurt en étant maître laisse la place à un autre', () => {
    const a = ready();
    const g = playerGuild(a.s)!;
    g.roles[g.leaderId!] = 'conseiller'; g.leaderId = a.p.id; g.roles[a.p.id] = 'chef';
    // un simple compagnon en tête de liste : la place va quand même à un maître
    const m1 = Object.values(a.s.characters).find(c => c.alive && !c.isPlayer && !g.members.includes(c.id))!;
    g.members.unshift(m1.id); g.roles[m1.id] = 'membre';
    const masters = mastersOf(g).filter(id => id !== a.p.id);
    expect(leaveGuild(a.s).ok).toBe(true);
    expect(g.leaderId).not.toBe(a.p.id);
    expect(masters).toContain(g.leaderId);
    expect(g.roles[g.leaderId!]).toBe('chef');
    const b = ready();
    const h = playerGuild(b.s)!;
    h.roles[h.leaderId!] = 'conseiller'; h.leaderId = b.p.id; h.roles[b.p.id] = 'chef';
    onDeathOrgs(b.s, b.p);
    expect(h.leaderId).not.toBe(b.p.id);
    expect(h.vacantFor).toBeUndefined();
  });
});

describe('les métiers', () => {
  it('chaque métier à guilde a sa compétence de travail', () => {
    for (const k of Object.keys(GUILDE.names)) expect(WORK_SKILL[k as Business['kind']]).toBeDefined();
  });
});
