// Story 029 (production/epics/kingdom-zero/story-029-guerisseur.md) : le guérisseur.
// Cueillir des simples, soigner (gratuit ou payé), grades, proches qui viennent chercher le joueur.
// Fiche : design/gdd/guerisseur.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, npcs, settlementIdOf, getRelation, ensureRelation, totalMoney, checkIntegrity, toDate, repairState,
  MEDECINE, gatherHerbs, treat, careRefusal, careFee, healerTitle, sickRelativeOf, patientsNear, xpForNextLevel,
  becomePhysician, physicianRefusal, physicianWeek, npcApproaches, orgList,
} from '../src/engine';
import type { Character, GameState } from '../src/engine';
import { nextRandom } from '../src/engine/rng';

/** Un état du tirage dont le prochain nombre vérifie `ok` (puis le suivant `ok2`, s'il est donné). */
function rngWhere(ok: (x: number) => boolean, ok2: (x: number) => boolean = () => true): number {
  for (let r = 1; r < 100000; r++) {
    const s = { rng: r } as GameState;
    if (ok(nextRandom(s)) && ok2(nextRandom(s))) return r;
  }
  throw new Error('aucun tirage');
}

interface Scene { s: GameState; p: Character; patient: Character; child: Character }

/** Valcendre (graine 42) : un habitant fiévreux, chez lui, dont l'enfant vit au village ; le joueur à son chevet. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.homeId);
  const patient = npcs(s).find(c => settlementIdOf(s, c.homeId) === sid && c.childIds.some(id => s.characters[id]?.alive && settlementIdOf(s, s.characters[id].homeId) === sid))!;
  const child = s.characters[patient.childIds.find(id => s.characters[id]?.alive && settlementIdOf(s, s.characters[id].homeId) === sid)!];
  patient.sick = 40; patient.health = 60; patient.money = 100;
  p.locationId = patient.locationId;
  p.remedies = 3;
  p.skills.medecine = 20;
  return { s, p, patient, child };
}

describe('cueillir des simples', () => {
  it('donne des remèdes selon l’agriculture, la médecine et la saison, et garde la part entamée', () => {
    const s = createWorld(42);
    const p = player(s);
    p.locationId = Object.values(s.locations).find(l => l.kind === 'farm')!.id;
    s.time += 28 * 24 * 60 + 8 * 60; // l'été, 14 h
    p.skills.agriculture = 40; p.skills.medecine = 15;
    expect(toDate(s.time).season).toBe(1);
    const season = toDate(s.time).season;
    const rate = (MEDECINE.gatherBase + 40 / MEDECINE.gatherAgriDiv + 15 / MEDECINE.gatherMedDiv) * MEDECINE.gatherSeason[season];
    const res = gatherHerbs(s, 2);
    expect(res.ok, res.message).toBe(true);
    expect(p.remedies).toBe(Math.floor(rate * 2));
    expect(p.herbProgress).toBeCloseTo(rate * 2 - Math.floor(rate * 2), 6);
    expect((p.skillXp.medecine ?? 0) > 0 || p.skills.medecine > 15).toBe(true);
  });

  it('ne se fait qu’aux champs et au bois', () => {
    const s = createWorld(42);
    const p = player(s);
    p.locationId = Object.values(s.locations).find(l => l.kind === 'square')!.id;
    expect(gatherHerbs(s, 2).ok).toBe(false);
    expect(p.remedies ?? 0).toBe(0);
  });
});

describe('soigner', () => {
  it('un soin réussi fait tomber la fièvre, rend de la santé et attache le patient et sa famille', () => {
    const { s, p, patient, child } = scene();
    // l'enfant est ailleurs dans le village : seule la nouvelle du soin change son avis
    child.locationId = Object.keys(s.locations).find(id => id !== patient.locationId && settlementIdOf(s, id) === settlementIdOf(s, patient.locationId))!;
    child.activity = { kind: 'idle', locationId: child.locationId, since: s.time };
    ensureRelation(s, child.id, p.id); ensureRelation(s, patient.id, p.id);
    const k0 = getRelation(s, child.id, p.id).affinity;
    const a0 = getRelation(s, patient.id, p.id).affinity, t0 = getRelation(s, patient.id, p.id).trust;
    const time0 = s.time;
    s.rng = rngWhere(x => x < 0.05, x => x > 0.5);
    const res = treat(s, patient.id);
    expect(res.ok, res.message).toBe(true);
    expect(p.remedies).toBe(2);
    expect(patient.sick).toBeLessThanOrEqual(Math.round(40 * MEDECINE.feverLeft));
    expect(patient.health).toBeGreaterThanOrEqual(60 + MEDECINE.healBase + 20 * MEDECINE.healPerSkill - 2);
    expect(getRelation(s, patient.id, p.id).affinity).toBe(a0 + MEDECINE.affinity);
    expect(getRelation(s, patient.id, p.id).trust).toBe(t0 + MEDECINE.trust);
    expect(getRelation(s, child.id, p.id).affinity).toBe(k0 + MEDECINE.kinAffinity);
    expect(s.time - time0).toBe(MEDECINE.treatMinutes);
    expect(s.events.some(e => e.type === 'help' && e.actorId === p.id && e.targetId === patient.id)).toBe(true);
  });

  it('un soin payé rapporte son prix, moitié moins de gratitude, sans créer d’argent', () => {
    const { s, p, patient } = scene();
    const fee = careFee(p, patient);
    expect(fee).toBe(Math.round(MEDECINE.feeBase + 20 * MEDECINE.feePerSkill));
    ensureRelation(s, patient.id, p.id);
    const m0 = totalMoney(s), pm = p.money, a0 = getRelation(s, patient.id, p.id).affinity;
    s.rng = rngWhere(x => x < 0.05, x => x > 0.5);
    treat(s, patient.id, true);
    expect(p.money).toBe(pm + fee);
    expect(getRelation(s, patient.id, p.id).affinity).toBe(a0 + Math.round(MEDECINE.affinity / 2));
    expect(totalMoney(s)).toBe(m0);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('un soin manqué soulage à peine, et ne se paie pas', () => {
    const { s, p, patient } = scene();
    const pm = p.money;
    s.rng = rngWhere(x => x > 0.99, x => x > 0.5);
    const h0 = patient.health;
    treat(s, patient.id, true);
    expect(patient.sick).toBe(40 - MEDECINE.treatMinutes / 60); // seule l'heure écoulée l'a fait baisser
    expect(patient.health).toBeLessThanOrEqual(h0 + MEDECINE.failHeal);
    expect(p.money).toBe(pm);
    expect(p.remedies).toBe(2);
  });

  it('un second soin le même jour soigne encore, sans nouvelle gratitude ni rumeur', () => {
    const { s, p, patient } = scene();
    ensureRelation(s, patient.id, p.id);
    s.rng = rngWhere(x => x < 0.05, x => x > 0.5);
    treat(s, patient.id);
    const a1 = getRelation(s, patient.id, p.id).affinity;
    const helps = () => s.events.filter(e => e.type === 'help' && e.targetId === patient.id).length;
    expect(helps()).toBe(1);
    patient.sick = 20;
    s.rng = rngWhere(x => x < 0.05, x => x > 0.5);
    treat(s, patient.id);
    expect(patient.sick).toBeLessThan(20);
    expect(getRelation(s, patient.id, p.id).affinity).toBe(a1);
    expect(helps()).toBe(1);
  });

  it('au chevet d’un fiévreux, on peut prendre sa fièvre', () => {
    const { s, p, patient } = scene();
    s.rng = rngWhere(x => x < 0.05, x => x < 0.01);
    treat(s, patient.id);
    expect(p.sick).toBeGreaterThan(0);
  });

  it('refuse sans remède, loin du patient, ou s’il se porte bien', () => {
    const none = scene(); none.p.remedies = 0;
    expect(careRefusal(none.s, none.patient.id)).toMatch(/remède/);
    const far = scene(); far.p.locationId = Object.keys(far.s.locations).find(id => id !== far.patient.locationId)!;
    expect(careRefusal(far.s, far.patient.id)).toMatch(/n’est pas là/);
    const well = scene(); well.patient.sick = 0; well.patient.health = 100;
    expect(careRefusal(well.s, well.patient.id)).toMatch(/porte bien/);
    for (const sc of [none, far, well]) {
      const r0 = sc.p.remedies;
      expect(treat(sc.s, sc.patient.id).ok).toBe(false);
      expect(sc.p.remedies).toBe(r0);
    }
  });

  it('le joueur peut se soigner lui-même', () => {
    const { s, p } = scene();
    p.health = 40;
    s.rng = rngWhere(x => x < 0.05);
    const res = treat(s, p.id);
    expect(res.ok, res.message).toBe(true);
    expect(p.health).toBeGreaterThan(40 + MEDECINE.failHeal);
  });
});

describe('les grades et les proches', () => {
  it('donne le grade au seuil, une seule fois dans la chronique', () => {
    const { s, p, patient } = scene();
    p.skills.medecine = MEDECINE.ranks.rebouteux - 1;
    p.skillXp.medecine = xpForNextLevel(p.skills.medecine) - 0.5;
    p.sex = 'F';
    expect(healerTitle(p)).toBeUndefined();
    s.rng = rngWhere(x => x < 0.05, x => x > 0.5);
    treat(s, patient.id);
    expect(healerTitle(p)).toBe('Rebouteuse');
    const titles = () => s.events.filter(e => e.type === 'title' && e.actorId === p.id).length;
    expect(titles()).toBe(1);
    patient.sick = 30;
    treat(s, patient.id);
    expect(titles()).toBe(1);
  });

  it('un proche vient chercher le guérisseur, pas un inconnu du métier, et pas deux fois le même jour', () => {
    const { s, p, patient, child } = scene();
    p.locationId = Object.keys(s.locations).find(id => id !== patient.locationId)!;
    child.locationId = p.locationId;
    expect(sickRelativeOf(s, child)?.id).toBe(patient.id);
    p.skills.medecine = MEDECINE.ranks.rebouteux - 1;
    expect(sickRelativeOf(s, child)).toBeUndefined();
    p.skills.medecine = 20;
    (s.healerCalls ??= {})[patient.id] = s.time;
    expect(sickRelativeOf(s, child)).toBeUndefined();
  });

  it('liste les malades de la localité, les fiévreux d’abord', () => {
    const { s, patient } = scene();
    const hurt = npcs(s).find(c => c.id !== patient.id && settlementIdOf(s, c.locationId) === settlementIdOf(s, patient.locationId))!;
    hurt.health = 30; hurt.sick = 0;
    const list = patientsNear(s).map(c => c.id);
    expect(list.indexOf(patient.id)).toBeLessThan(list.indexOf(hurt.id));
  });

  it('une ancienne partie sans médecine est réparée à zéro', () => {
    const s = createWorld(42);
    const p = player(s);
    delete (p.skills as Partial<Character['skills']>).medecine;
    repairState(s);
    expect(p.skills.medecine).toBe(0);
  });
});

describe('médecin d’une maison', () => {
  /** Un seigneur, le joueur médecin à ses côtés et estimé de lui. */
  function lordScene() {
    const s = createWorld(42);
    const p = player(s);
    const house = orgList(s, 'house').find(h => h.leaderId && s.characters[h.leaderId]?.alive)!;
    const lord = s.characters[house.leaderId!];
    lord.activity = { kind: 'idle', locationId: lord.locationId, since: s.time };
    p.locationId = lord.locationId;
    p.skills.medecine = MEDECINE.ranks.medecin;
    ensureRelation(s, lord.id, p.id).affinity = MEDECINE.physicianAffinity;
    house.treasury = Math.max(house.treasury, 500);
    return { s, p, house, lord };
  }

  it('un médecin estimé entre au service du seigneur et touche ses gages chaque lundi, sans créer d’argent', () => {
    const { s, p, house, lord } = lordScene();
    const res = becomePhysician(s, lord.id);
    expect(res.ok, res.message).toBe(true);
    expect(p.physicianOf).toBe(house.id);
    const m0 = totalMoney(s), pm = p.money, t0 = house.treasury;
    physicianWeek(s);
    expect(p.money).toBe(pm + MEDECINE.retainer);
    expect(house.treasury).toBe(t0 - MEDECINE.retainer);
    expect(totalMoney(s)).toBe(m0);
  });

  it('refuse sous le grade de médecin ou sans l’estime du seigneur', () => {
    const low = lordScene(); low.p.skills.medecine = MEDECINE.ranks.medecin - 1;
    expect(physicianRefusal(low.s, low.lord.id)).toMatch(/médecin/);
    const cold = lordScene(); ensureRelation(cold.s, cold.lord.id, cold.p.id).affinity = MEDECINE.physicianAffinity - 1;
    expect(physicianRefusal(cold.s, cold.lord.id)).toMatch(/affinité/);
    for (const sc of [low, cold]) {
      expect(becomePhysician(sc.s, sc.lord.id).ok).toBe(false);
      expect(sc.p.physicianOf).toBeUndefined();
    }
  });

  it('pas de gages quand le trésor est vide ; plus de charge quand la maison n’est plus', () => {
    const { s, p, house, lord } = lordScene();
    becomePhysician(s, lord.id);
    house.treasury = MEDECINE.retainer - 1;
    const pm = p.money;
    physicianWeek(s);
    expect(p.money).toBe(pm);
    expect(s.events.some(e => e.type === 'unpaid' && e.targetId === p.id)).toBe(true);
    house.dissolved = 1;
    physicianWeek(s);
    expect(p.physicianOf).toBeUndefined();
  });
});

describe('un proche vient chercher le guérisseur', () => {
  it('l’habitant présent dont l’enfant a la fièvre aborde le joueur et dit où le trouver', () => {
    const { s, p, patient, child } = scene();
    // le joueur est avec l'enfant, loin du malade ; l'enfant l'apprécie un peu ; personne d'autre n'est là
    const here = Object.keys(s.locations).find(id => id !== patient.locationId && s.locations[id].kind === 'square' && settlementIdOf(s, id) === settlementIdOf(s, patient.locationId))!;
    for (const c of npcs(s)) if (c.locationId === here) c.locationId = patient.locationId;
    p.locationId = here; p.activity = { kind: 'idle', locationId: here, since: s.time };
    child.locationId = here; child.activity = { kind: 'idle', locationId: here, since: s.time };
    patient.childIds = patient.childIds.filter(id => id === child.id);
    p.needs.social = 100; p.needs.hunger = 0;
    s.lastApproach = undefined;
    s.rng = rngWhere(x => x < 0.1, x => x < 0.5);
    const text = npcApproaches(s);
    expect(text).toMatch(new RegExp(`${patient.firstName}, a la fièvre`));
    expect(s.healerCalls?.[patient.id]).toBe(s.time);
  });
});
