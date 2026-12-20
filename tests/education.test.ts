// Story 037 — élever ses enfants : la voie (apprentissage, page, Église, école), la pension, le temps passé
// ensemble, la majorité, les fiançailles et les noces des promis.
import { describe, expect, it } from 'vitest';
import {
  betroth, betrothRefusal, breakBetrothal, concludeUpbringing, createChild, createWorld, dowryFor, EDUCATION, FLAWS,
  getRelation, matchCandidates, modifyRelation, placeChild, placementOptions, settlementIdOf, spendTime, totalMoney,
  weeklyCourtship, weeklyUpbringing, WORK_SKILL, type Character, type GameState,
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

/** Le joueur marié à une habitante, avec un enfant de `age` ans qui vit au foyer de sa mère ; de l'argent en poche. */
function scene(age = 9, seed = 3701) {
  const s = createWorld(seed);
  const p = s.characters.player;
  const busy = new Set(Object.values(s.orgs).flatMap(o => o.members));
  const wife = s.characterOrder.map(id => s.characters[id])
    .find(c => c.alive && !c.isPlayer && c.sex === 'F' && c.age >= 18 && c.age <= 40 && !c.spouseId && !busy.has(c.id))!;
  p.spouseId = wife.id; wife.spouseId = p.id;
  p.homeId = wife.homeId;
  p.locationId = wife.homeId;
  p.money = 500;
  const child = createChild(s, wife, p);
  child.age = age;
  child.locationId = p.locationId;
  child.traits = [];
  return { s, p, wife, child };
}

/** Le premier atelier ouvert à l'enfant (un maître présent dans sa localité). */
function atelier(s: GameState, child: Character) {
  const o = placementOptions(s, child.id).find(x => x.path === 'apprentissage' && !x.refusal)!;
  return { opt: o, b: s.businesses[o.placeId!] };
}

/** Une maison noble dont le seigneur est vivant. */
function houseOf(s: GameState) {
  const h = Object.values(s.orgs).find(o => o.kind === 'house' && o.leaderId && s.characters[o.leaderId]?.alive && !o.dissolved)!;
  return { h, lord: s.characters[h.leaderId!] };
}

/** Fixe l'affinité de `from` pour `to`. */
function setAff(s: GameState, from: string, to: string, v: number) { modifyRelation(s, from, to, 0, 0).affinity = v; }

/** Passe n lundis de pension et de leçons. */
function weeks(s: GameState, n: number) { for (let i = 0; i < n; i++) weeklyUpbringing(s); }

describe('Choisir la voie d’un enfant', () => {
  it('un enfant de 5 ans ne peut que rester au foyer', () => {
    const { s, child } = scene(5);
    const opts = placementOptions(s, child.id);
    expect(opts.find(o => o.path === 'foyer')!.refusal).toBeUndefined();
    for (const o of opts.filter(x => x.path !== 'foyer')) expect(o.refusal).toMatch(/trop jeune/);
  });

  it('on ne place que ses propres enfants', () => {
    const { s } = scene();
    const stranger = s.characterOrder.map(id => s.characters[id]).find(c => c.alive && !c.isPlayer && c.age < 14 && !c.parentIds.includes('player'));
    const other = stranger ?? createChild(s, s.characters[s.characterOrder.find(id => s.characters[id].sex === 'F' && !s.characters[id].isPlayer && s.characters[id].spouseId !== 'player')!]);
    other.age = 9;
    expect(placementOptions(s, other.id)).toEqual([]);
    expect(placeChild(s, other.id, 'ecole').ok).toBe(false);
  });

  it('l’apprenti : la pension va chaque lundi à la caisse de l’atelier, et il apprend le métier', () => {
    const { s, p, child } = scene(9);
    const { opt, b } = atelier(s, child);
    const r = placeChild(s, child.id, 'apprentissage', b.id);
    expect(r.ok).toBe(true);
    const m0 = totalMoney(s), p0 = p.money, t0 = b.treasury;
    const skill = WORK_SKILL[b.kind];
    const k0 = child.skills[skill];
    weeks(s, 16);
    expect(p0 - p.money).toBe(16 * opt.pension);
    expect(b.treasury - t0).toBe(16 * opt.pension);
    expect(totalMoney(s)).toBe(m0);
    expect(child.skills[skill]).toBeGreaterThan(k0 + 3);
    expect(child.upbringing!.weeks).toBe(16);
  });

  it('un maître qui ne t’apprécie pas refuse ton enfant', () => {
    const { s, p, child } = scene(9);
    const { b } = atelier(s, child);
    setAff(s, b.ownerId!, p.id, EDUCATION.masterAffinity - 1);
    expect(placementOptions(s, child.id).find(x => x.placeId === b.id)!.refusal).toMatch(/n’apprécie pas/);
    expect(placeChild(s, child.id, 'apprentissage', b.id).ok).toBe(false);
    setAff(s, b.ownerId!, p.id, EDUCATION.masterAffinity);
    expect(placeChild(s, child.id, 'apprentissage', b.id).ok).toBe(true);
  });

  it('un maître n’a qu’un de tes enfants à la fois', () => {
    const { s, wife, p, child } = scene(9);
    const { b } = atelier(s, child);
    placeChild(s, child.id, 'apprentissage', b.id);
    const second = createChild(s, wife, p);
    second.age = 10;
    const o = placementOptions(s, second.id).find(x => x.placeId === b.id)!;
    expect(o.refusal).toMatch(/déjà un de tes enfants/);
  });

  it('sans pension, l’enfant revient au foyer', () => {
    const { s, p, child } = scene(9);
    placeChild(s, child.id, 'ecole');
    p.money = 1;
    weeks(s, 1);
    expect(child.upbringing!.path).toBe('foyer');
    expect(p.money).toBe(1);
  });

  it('si le maître meurt, l’apprenti revient au foyer', () => {
    const { s, child } = scene(9);
    const { b } = atelier(s, child);
    placeChild(s, child.id, 'apprentissage', b.id);
    s.characters[b.ownerId!].alive = false;
    weeks(s, 1);
    expect(child.upbringing!.path).toBe('foyer');
  });

  it('page : le seigneur exige son estime ; la pension va au trésor de la maison', () => {
    const { s, p, child } = scene(9);
    const { h, lord } = houseOf(s);
    setAff(s, lord.id, p.id, EDUCATION.pageAffinity - 1);
    expect(placeChild(s, child.id, 'page', h.id).ok).toBe(false);
    setAff(s, lord.id, p.id, EDUCATION.pageAffinity);
    expect(placeChild(s, child.id, 'page', h.id).ok).toBe(true);
    const t0 = h.treasury;
    weeks(s, 2);
    expect(h.treasury - t0).toBe(2 * EDUCATION.pension.page);
    expect(child.skillXp.combat ?? 0).toBeGreaterThan(0);
  });
});

describe('La majorité', () => {
  it('le page qui sait se battre devient écuyer de la maison ; le seigneur l’estime', () => {
    const { s, p, child } = scene(13);
    const { h, lord } = houseOf(s);
    setAff(s, lord.id, p.id, 50);
    placeChild(s, child.id, 'page', h.id);
    child.skills.combat = EDUCATION.squireCombat;
    const a0 = getRelation(s, lord.id, child.id).affinity;
    child.age = 14;
    weeks(s, 1);
    expect(child.upbringing!.done).toBe(true);
    expect(child.title).toBe('ecuyer');
    expect(h.members).toContain(child.id);
    expect(getRelation(s, lord.id, child.id).affinity - a0).toBe(EDUCATION.mentorEsteem);
  });

  it('le page qui ne sait pas se battre n’est pas fait écuyer', () => {
    const { s, p, child } = scene(13);
    const { h, lord } = houseOf(s);
    setAff(s, lord.id, p.id, 50);
    placeChild(s, child.id, 'page', h.id);
    child.skills.combat = EDUCATION.squireCombat - 1;
    child.age = 14;
    weeks(s, 1);
    expect(child.title).toBeUndefined();
    expect(h.members).not.toContain(child.id);
  });

  it('l’oblat qui sait lire devient clerc de sa paroisse ; sinon sacristain', () => {
    const a = scene(13);
    placeChild(a.s, a.child.id, 'eglise');
    a.child.skills.gestion = EDUCATION.clercGestion;
    a.child.age = 14;
    weeks(a.s, 1);
    expect(a.child.church?.rank).toBe(2);
    expect(a.child.church?.parishId).toBe(settlementIdOf(a.s, a.child.homeId));
    const b = scene(13);
    placeChild(b.s, b.child.id, 'eglise');
    b.child.skills.gestion = EDUCATION.clercGestion - 1;
    b.child.age = 14;
    weeks(b.s, 1);
    expect(b.child.church?.rank).toBe(1);
  });

  it('l’apprenti qui a le niveau sort compagnon', () => {
    const { s, child } = scene(13);
    const { b } = atelier(s, child);
    placeChild(s, child.id, 'apprentissage', b.id);
    child.skills[WORK_SKILL[b.kind]] = 60;
    child.age = 14;
    weeks(s, 1);
    expect(child.gradeHeld?.[WORK_SKILL[b.kind]]).toBe('compagnon');
  });

  it('l’école ouvre l’esprit : un point d’intelligence', () => {
    const { s, child } = scene(13);
    placeChild(s, child.id, 'ecole');
    child.attributes.intelligence = 5;
    child.age = 14;
    weeks(s, 1);
    expect(child.attributes.intelligence).toBe(6);
  });

  it('un enfant bien entouré perd un défaut', () => {
    const { s, child } = scene(13);
    child.traits = ['colerique'];
    child.upbringing = { path: 'foyer', since: 0, care: EDUCATION.careGood, weeks: 0 };
    concludeUpbringing(s, child);
    expect(child.traits).not.toContain('colerique');
  });

  it('un enfant bien entouré et sans défaut prend la qualité de sa voie', () => {
    const { s, child } = scene(13);
    placeChild(s, child.id, 'apprentissage', atelier(s, child).b.id);
    child.traits = ['paresseux'].filter(() => false) as Character['traits'];
    child.upbringing!.care = EDUCATION.careGood;
    concludeUpbringing(s, child);
    expect(child.traits).toContain('travailleur');
  });

  it('un enfant délaissé peut prendre un défaut ; le tirage décide', () => {
    const a = scene(13);
    a.child.upbringing = { path: 'foyer', since: 0, care: EDUCATION.careLow - 1, weeks: 0 };
    nextRoll(a.s, true, EDUCATION.neglectChance);
    concludeUpbringing(a.s, a.child);
    expect(a.child.traits.some(t => FLAWS.includes(t))).toBe(true);
    const b = scene(13);
    b.child.upbringing = { path: 'foyer', since: 0, care: EDUCATION.careLow - 1, weeks: 0 };
    nextRoll(b.s, false, EDUCATION.neglectChance);
    concludeUpbringing(b.s, b.child);
    expect(b.child.traits.some(t => FLAWS.includes(t))).toBe(false);
  });

  it('un enfant assez entouré (pas délaissé) ne prend pas de défaut', () => {
    const { s, child } = scene(13);
    child.upbringing = { path: 'foyer', since: 0, care: EDUCATION.careLow, weeks: 0 };
    nextRoll(s, true, EDUCATION.neglectChance);
    concludeUpbringing(s, child);
    expect(child.traits.some(t => FLAWS.includes(t))).toBe(false);
  });
});

describe('Passer du temps avec un enfant', () => {
  it('une heure, une fois par jour, au même endroit ; l’estime grandit', () => {
    const { s, p, child } = scene(9);
    const a0 = getRelation(s, child.id, p.id).affinity;
    const t0 = s.time;
    const r = spendTime(s, child.id);
    expect(s.time - t0).toBe(EDUCATION.careMinutes);
    expect(r.ok).toBe(true);
    expect(r.minutes).toBe(EDUCATION.careMinutes);
    expect(child.upbringing!.care).toBe(1);
    expect(getRelation(s, child.id, p.id).affinity).toBeGreaterThan(a0);
    child.locationId = p.locationId;
    expect(spendTime(s, child.id).ok).toBe(false);
    expect(child.upbringing!.care).toBe(1);
  });

  it('pas si l’enfant est ailleurs', () => {
    const { s, child } = scene(9);
    child.locationId = Object.keys(s.locations).find(id => id !== child.locationId)!;
    expect(spendTime(s, child.id).ok).toBe(false);
  });
});

describe('Les fiançailles', () => {
  /** Un parti de l'autre sexe, du même âge, qui n'est pas de la famille, avec un parent qui estime le joueur. */
  function partner(s: GameState, p: Character, child: Character, esteem = 30) {
    const mother = s.characterOrder.map(id => s.characters[id])
      .find(c => c.alive && !c.isPlayer && c.sex === 'F' && c.age >= 20 && c.age <= 40 && c.id !== p.spouseId)!;
    const o = createChild(s, mother);
    o.sex = child.sex === 'F' ? 'M' : 'F';
    o.age = child.age;
    mother.money = 300;
    setAff(s, mother.id, p.id, esteem);
    return { o, mother };
  }

  it('la famille de l’autre doit t’estimer', () => {
    const { s, p, child } = scene(10);
    const { o } = partner(s, p, child, EDUCATION.consentAffinity - 1);
    expect(betrothRefusal(s, child.id, o.id)).toMatch(/ne t’estime pas assez/);
    expect(betroth(s, child.id, o.id).ok).toBe(false);
  });

  it('la dot va au chef de famille ; les deux sont promis', () => {
    const { s, p, child } = scene(10);
    const { o, mother } = partner(s, p, child);
    const dowry = dowryFor(s, o);
    expect(dowry).toBe(EDUCATION.dowryBase + Math.round(300 * EDUCATION.dowryShare) + (Object.values(s.orgs).some(h => h.kind === 'house' && h.members.includes(mother.id)) ? EDUCATION.dowryNoble : 0));
    const p0 = p.money, m0 = mother.money, t0 = totalMoney(s);
    expect(betroth(s, child.id, o.id).ok).toBe(true);
    expect(p0 - p.money).toBe(dowry);
    expect(mother.money - m0).toBe(dowry);
    expect(totalMoney(s)).toBe(t0);
    expect(child.betrothedTo).toBe(o.id);
    expect(o.betrothedTo).toBe(child.id);
  });

  it('la dot est plafonnée et plus chère dans une maison noble', () => {
    const { s, p, child } = scene(10);
    const { o, mother } = partner(s, p, child);
    mother.money = 100000;
    const plain = dowryFor(s, o);
    expect(plain).toBe(EDUCATION.dowryBase + EDUCATION.dowryCap + (Object.values(s.orgs).some(h => h.kind === 'house' && h.members.includes(mother.id)) ? EDUCATION.dowryNoble : 0));
    const { h } = houseOf(s);
    h.members.push(o.id); h.roles[o.id] = 'membre';
    expect(dowryFor(s, o)).toBe(EDUCATION.dowryBase + EDUCATION.dowryCap + EDUCATION.dowryNoble);
  });

  it('les promis ne se marient pas ailleurs ; à 16 ans, ils se marient', () => {
    const { s, p, child } = scene(10);
    const { o } = partner(s, p, child);
    betroth(s, child.id, o.id);
    // un prétendant très épris ne l'emporte pas sur la promesse
    child.age = 16; o.age = 15;
    weeks(s, 1);
    expect(child.spouseId).toBeUndefined();
    const rival = s.characterOrder.map(id => s.characters[id]).find(c => c.alive && !c.isPlayer && c.sex === o.sex && !c.spouseId && c.id !== o.id && c.age >= 16)!;
    rival.age = 18;
    // le témoin : sans la promesse, ce prétendant l'aurait épousé
    const control = scene(10); const cc = control.child; const cr = control.s.characters[rival.id];
    cc.age = 16; cr.age = 18;
    for (const [x, y] of [[cc, cr], [cr, cc]]) { const r = modifyRelation(control.s, x.id, y.id, 90, 90); r.romance = 99; }
    weeklyCourtship(control.s);
    expect(cc.spouseId).toBe(cr.id);
    for (const [x, y] of [[child, rival], [rival, child]]) { const r = modifyRelation(s, x.id, y.id, 90, 90); r.romance = 99; }
    weeklyCourtship(s);
    expect(child.spouseId).toBeUndefined();
    o.age = 16;
    weeks(s, 1);
    expect(child.spouseId).toBe(o.id);
    expect(o.spouseId).toBe(child.id);
    expect(child.betrothedTo).toBeUndefined();
  });

  it('rompre : la dot est perdue et la famille de l’autre s’en souvient', () => {
    const { s, p, child } = scene(10);
    const { o, mother } = partner(s, p, child);
    betroth(s, child.id, o.id);
    const a0 = getRelation(s, mother.id, p.id).affinity, m0 = mother.money;
    expect(breakBetrothal(s, child.id).ok).toBe(true);
    expect(child.betrothedTo).toBeUndefined();
    expect(o.betrothedTo).toBeUndefined();
    expect(getRelation(s, mother.id, p.id).affinity - a0).toBe(EDUCATION.breakEsteem);
    expect(mother.money).toBe(m0);
  });

  it('les partis proposés : l’autre sexe, l’âge proche, pas de la famille', () => {
    const { s, p, child, wife } = scene(10);
    const sibling = createChild(s, wife, p);
    sibling.sex = child.sex === 'F' ? 'M' : 'F'; sibling.age = 10;
    // des partis de toutes sortes chez une famille très riche (en tête de liste)
    const rich = s.characterOrder.map(id => s.characters[id]).find(c => c.alive && !c.isPlayer && c.sex === 'F' && c.age >= 20 && c.id !== p.spouseId)!;
    rich.money = 99999;
    const kids = Array.from({ length: EDUCATION.matchCount + 4 }, () => createChild(s, rich));
    for (const k of kids) { k.sex = child.sex === 'F' ? 'M' : 'F'; k.age = 11; }
    kids[0].sex = child.sex; // même sexe : écarté
    kids[1].age = 10 + EDUCATION.betrothMaxGap + 1; // trop d'écart : écarté
    const list = matchCandidates(s, child.id);
    expect(list.length).toBe(EDUCATION.matchCount);
    for (const o of list) {
      expect(o.sex).not.toBe(child.sex);
      expect(Math.abs(o.age - child.age)).toBeLessThanOrEqual(EDUCATION.betrothMaxGap);
    }
    expect(list.map(o => o.id)).not.toContain(sibling.id);
    expect(list.map(o => o.id)).not.toContain(kids[0].id);
    expect(list.map(o => o.id)).not.toContain(kids[1].id);
    expect(list.map(o => o.id)).toContain(kids[2].id);
  });

  it('un joueur ne demande pas en mariage quelqu’un de promis', async () => {
    const { s, p, child } = scene(10);
    const { o } = partner(s, p, child);
    betroth(s, child.id, o.id);
    const { proposeMarriage } = await import('../src/engine');
    o.age = 20; o.locationId = p.locationId;
    const wifeId = p.spouseId!; s.characters[wifeId].spouseId = undefined; p.spouseId = undefined;
    const r = modifyRelation(s, o.id, p.id, 200, 200); r.romance = 99;
    expect(proposeMarriage(s, o.id).message).toMatch(/impossible/);
  });
});
