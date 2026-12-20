// ─────────────────────────────────────────────────────────────
// Élever ses enfants (story 037). De 6 à 13 ans, le joueur choisit la voie de chacun de ses enfants (ou de ses
// pupilles) : rester au foyer, entrer en apprentissage chez un maître, servir comme page chez un seigneur, être confié
// à l'Église ou aller à l'école. Chaque voie coûte une pension par semaine, payée le lundi au maître, à la maison ou à
// l'intendance, et fait apprendre à l'enfant les compétences de cette voie. Le temps que le joueur passe avec l'enfant
// compte aussi : à 14 ans, un enfant bien entouré perd un défaut ou prend la qualité de sa voie, un enfant délaissé
// peut prendre un défaut. Le joueur peut enfin fiancer un enfant : il paie une dot à la famille de l'autre, et les
// noces ont lieu quand les deux ont 16 ans. Un héritier qui reprend la lignée commence avec tout cela.
// Rien ne change dans le monde tant que le joueur n'a pas placé ou fiancé un enfant. Fiche : design/gdd/education.md.
// ─────────────────────────────────────────────────────────────
import { SKILL_NAMES, TRAIT_NAMES, TRAIT_NAMES_F, WORK_SKILL } from './data';
import { journeymanSkill } from './career';
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { ADULT_AGE, kin, wed } from './family';
import { EGLISE } from './eglise';
import { finish, guard } from './kernel';
import { joinOrg, orgList, orgsOf } from './orgs';
import { wantedFor } from './justice';
import { chance, pick } from './rng';
import { gainXp } from './skills';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import type { ActionResult, Business, Character, GameState, Organization, SkillId, TraitId, Upbringing, UpbringingPath } from './types';
import { clamp, de, fullName, manorOf, player, settlementIdOf } from './util';
import { aLieu, deLieu } from './grammaire';

/** Réglages de l'éducation (valeurs de jeu, regroupées ici). */
export const EDUCATION = {
  /** Âge minimal pour chaque voie ; la voie prend fin à la majorité (ADULT_AGE). */
  minAge: { foyer: 0, apprentissage: 8, page: 7, eglise: 6, ecole: 6 } as Record<UpbringingPath, number>,
  /** Pension payée chaque lundi (d) : au maître (caisse de l'atelier), à la maison du seigneur, à l'intendance. */
  pension: { foyer: 0, apprentissage: 3, page: 6, eglise: 1, ecole: 2 } as Record<UpbringingPath, number>,
  /** Ce que l'enfant apprend par jour dans sa voie (points d'expérience, avant le facteur d'intelligence).
   *  L'apprentissage enseigne la compétence du métier de l'atelier, notée `metier`. */
  xpPerDay: {
    foyer: {},
    apprentissage: { metier: 0.5, commerce: 0.1 },
    page: { combat: 0.35, commandement: 0.15, diplomatie: 0.15 },
    eglise: { gestion: 0.3, medecine: 0.15, diplomatie: 0.1 },
    ecole: { gestion: 0.3, commerce: 0.25 },
  } as Record<UpbringingPath, Partial<Record<SkillId | 'metier', number>>>,
  /** Estime du seigneur pour le joueur exigée pour prendre son enfant comme page (ou être membre de sa maison). */
  pageAffinity: 20,
  /** Le maître ne prend pas l'enfant de quelqu'un qu'il n'apprécie pas (affinité minimale). */
  masterAffinity: 0,
  /** Passer du temps avec un enfant (une fois par jour, au même endroit) : durée, estime gagnée des deux côtés. */
  careMinutes: 60, careAffinity: 3, careSocial: 10,
  /** À la majorité : au moins `careGood` moments passés ensemble corrigent un défaut (ou donnent la qualité de la
   *  voie) ; moins de `careLow` laissent l'enfant prendre un défaut avec la chance `neglectChance`. Entre les deux,
   *  l'enfant prend la qualité de sa voie avec la chance `virtueChance`. */
  careGood: 24, careLow: 6, neglectChance: 0.5, virtueChance: 0.5,
  /** Estime gagnée à la majorité auprès du maître ou du seigneur qui a élevé l'enfant. */
  mentorEsteem: 20,
  /** Le page qui sait se battre (combat au moins `squireCombat`) est fait écuyer de la maison à sa majorité. */
  squireCombat: 25,
  /** L'oblat qui sait lire (gestion au moins `clercGestion`) devient clerc à sa majorité ; sinon sacristain. */
  clercGestion: 20,
  /** Fiançailles : âge minimal de l'enfant, écart d'âge maximal, âge des noces, estime exigée du chef de famille
   *  de l'autre, dot (base + part de la bourse de ce chef, plafonnée, + supplément pour une maison noble). */
  betrothMinAge: 8, betrothMaxGap: 6, weddingAge: 16, consentAffinity: 15,
  dowryBase: 20, dowryShare: 0.1, dowryCap: 150, dowryNoble: 100, dowryKeep: 10,
  /** Estime gagnée par la famille de l'autre aux fiançailles ; perdue si le joueur les rompt. */
  betrothEsteem: 10, breakEsteem: -20,
  /** Nombre de partis proposés au joueur pour un enfant. */
  matchCount: 6,
} as const;

export const PATH_NAMES: Record<UpbringingPath, string> = {
  foyer: 'Au foyer', apprentissage: 'Apprentissage', page: 'Page', eglise: 'Confié à l’Église', ecole: 'École',
};

/** Le défaut ou la qualité que chaque voie donne volontiers. */
const PATH_VIRTUE: Record<UpbringingPath, TraitId | undefined> = {
  foyer: undefined, apprentissage: 'travailleur', page: 'loyal', eglise: 'honnete', ecole: 'prudent',
};
/** Les défauts qu'une enfance délaissée donne, et qu'une enfance entourée corrige. */
export const FLAWS: TraitId[] = ['paresseux', 'colerique', 'malhonnete', 'rancunier', 'avare'];
/** Défaut contraire à une qualité (un enfant ne peut pas être les deux). */
const OPPOSITE: Partial<Record<TraitId, TraitId>> = { travailleur: 'paresseux', paresseux: 'travailleur', honnete: 'malhonnete', malhonnete: 'honnete', genereux: 'avare', avare: 'genereux' };

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const day = (state: GameState) => toDate(state.time).day;

/** Les enfants dont le joueur décide : ses enfants et ses pupilles, vivants. */
export function myChildren(state: GameState, p: Character = player(state)): Character[] {
  const ids = new Set(p.childIds);
  for (const id of state.characterOrder) if (state.characters[id].guardianId === p.id) ids.add(id);
  return [...ids].map(id => state.characters[id]).filter(c => c?.alive && !c.isPlayer);
}

/** Le joueur décide-t-il de cet enfant ? */
function isMine(state: GameState, c: Character | undefined): c is Character {
  return !!c && myChildren(state).some(x => x.id === c.id);
}

/** L'éducation de l'enfant (créée au besoin : au foyer, sans rien payer). */
function upbringingOf(state: GameState, c: Character): Upbringing {
  if (!c.upbringing) c.upbringing = { path: 'foyer', since: day(state), care: 0, weeks: 0 };
  return c.upbringing;
}

/** Ce qui accueille l'enfant dans sa voie : l'atelier, la maison, ou l'intendance de sa localité. */
function placeOf(state: GameState, u: Upbringing): { business?: Business; house?: Organization } {
  if (u.path === 'apprentissage') return { business: u.placeId ? state.businesses[u.placeId] : undefined };
  if (u.path === 'page') return { house: u.placeId ? state.orgs[u.placeId] : undefined };
  return {};
}

/** Le maître de l'atelier ou le seigneur de la maison, s'il est toujours là. */
function mentorOf(state: GameState, u: Upbringing): Character | undefined {
  const { business, house } = placeOf(state, u);
  const id = business?.ownerId ?? house?.leaderId;
  const m = id ? state.characters[id] : undefined;
  return m?.alive ? m : undefined;
}

/** Le nom de la voie de l'enfant, avec le lieu : « Apprenti à la Forge », « Page de la maison de Valmont ». */
export function pathLabel(state: GameState, c: Character): string {
  const u = c.upbringing;
  if (!u || u.path === 'foyer') return PATH_NAMES.foyer;
  const f = c.sex === 'F';
  const { business, house } = placeOf(state, u);
  if (u.path === 'apprentissage' && business) return `${f ? 'Apprentie' : 'Apprenti'} ${aLieu(business.name)}`;
  if (u.path === 'page' && house) return `${f ? 'Demoiselle d’honneur' : 'Page'} ${deLieu(house.name)}`;
  if (u.path === 'eglise') return `${f ? 'Oblate' : 'Oblat'} à l’église de ${state.settlements[settlementIdOf(state, c.homeId)].name}`;
  if (u.path === 'ecole') return `À l’école de ${state.settlements[settlementIdOf(state, c.homeId)].name}`;
  return PATH_NAMES[u.path];
}

/** Une voie possible pour un enfant, avec ce qu'elle coûte, ou la raison pour laquelle elle est fermée. */
export interface PlacementOption { path: UpbringingPath; placeId?: string; label: string; pension: number; teaches: string; refusal?: string }

function teaches(path: UpbringingPath, b?: Business): string {
  const xp = EDUCATION.xpPerDay[path];
  return Object.keys(xp).map(k => SKILL_NAMES[k === 'metier' ? WORK_SKILL[b!.kind] : k as SkillId]).join(', ');
}

/** Toutes les voies que le joueur peut choisir pour cet enfant (fermées comprises, avec leur raison). */
export function placementOptions(state: GameState, childId: string): PlacementOption[] {
  const c = state.characters[childId];
  if (!isMine(state, c) || c.age >= ADULT_AGE) return [];
  const p = player(state);
  const sid = settlementIdOf(state, c.homeId);
  const town = state.settlements[sid].name;
  const young = (path: UpbringingPath) => c.age < EDUCATION.minAge[path] ? `${c.firstName} est trop jeune (${EDUCATION.minAge[path]} ans).` : undefined;
  const out: PlacementOption[] = [{ path: 'foyer', label: 'Au foyer', pension: 0, teaches: '' }];
  // apprentissage : les ateliers de la localité de l'enfant, chez un maître qui n'est pas le joueur
  for (const b of Object.values(state.businesses)) {
    if (b.kind === 'manor' || settlementIdOf(state, b.locationId) !== sid || !b.ownerId) continue;
    const master = state.characters[b.ownerId];
    if (!master?.alive || master.isPlayer) continue;
    const taken = myChildren(state).some(k => k.id !== c.id && k.upbringing?.path === 'apprentissage' && k.upbringing.placeId === b.id && k.age < ADULT_AGE);
    const refusal = young('apprentissage')
      ?? (getRelation(state, master.id, p.id).affinity < EDUCATION.masterAffinity ? `${master.firstName} ne veut pas de l’enfant de quelqu’un qu’${master.sex === 'F' ? 'elle' : 'il'} n’apprécie pas.` : undefined)
      ?? (taken ? `${master.firstName} a déjà un de tes enfants en apprentissage.` : undefined);
    out.push({ path: 'apprentissage', placeId: b.id, label: `Apprentissage ${aLieu(b.name)} (${master.firstName})`, pension: EDUCATION.pension.apprentissage, teaches: teaches('apprentissage', b), refusal });
  }
  // page : chez un seigneur qui estime le joueur, ou dont le joueur est membre de la maison
  for (const h of orgList(state, 'house')) {
    if (h.dissolved || !h.leaderId) continue;
    const lord = state.characters[h.leaderId];
    if (!lord?.alive || lord.isPlayer) continue;
    const member = h.members.includes(p.id);
    const refusal = young('page')
      ?? (!member && getRelation(state, lord.id, p.id).affinity < EDUCATION.pageAffinity ? `${lord.firstName} ne prend comme page que l’enfant de quelqu’un qu’${lord.sex === 'F' ? 'elle' : 'il'} estime (affinité ${EDUCATION.pageAffinity}).` : undefined);
    out.push({ path: 'page', placeId: h.id, label: `Page ${deLieu(h.name)} (${lord.firstName})`, pension: EDUCATION.pension.page, teaches: teaches('page'), refusal });
  }
  out.push({ path: 'eglise', label: `Confier à l’église de ${town}`, pension: EDUCATION.pension.eglise, teaches: teaches('eglise'), refusal: young('eglise') });
  out.push({ path: 'ecole', label: `L’école de ${town}`, pension: EDUCATION.pension.ecole, teaches: teaches('ecole'), refusal: young('ecole') });
  return out;
}

/** Le joueur choisit la voie de l'enfant (30 min : il va parler au maître, au seigneur ou au curé). */
export function placeChild(state: GameState, childId: string, path: UpbringingPath, placeId?: string): ActionResult {
  const g = guard(state); if (g) return g;
  const c = state.characters[childId];
  if (!isMine(state, c)) return no('Tu ne décides que de tes enfants et de tes pupilles.');
  if (c.age >= ADULT_AGE) return no(`${c.firstName} est majeur${c.sex === 'F' ? 'e' : ''} : ${c.sex === 'F' ? 'elle' : 'il'} choisit sa vie.`);
  const opt = placementOptions(state, childId).find(o => o.path === path && o.placeId === placeId);
  if (!opt) return no('Cette voie n’est pas ouverte à cet enfant.');
  if (opt.refusal) return no(opt.refusal);
  const p = player(state);
  if (opt.pension > p.money) return no(`Il faut pouvoir payer la première semaine (${opt.pension} d).`);
  const u = upbringingOf(state, c);
  if (u.path === path && u.placeId === placeId) return no(`${c.firstName} suit déjà cette voie.`);
  u.path = path; u.placeId = placeId; u.payerId = p.id; u.since = day(state);
  const mentor = mentorOf(state, u);
  if (mentor) modifyRelation(state, mentor.id, c.id, 5, 5);
  finish(state, p, 30);
  const label = pathLabel(state, c);
  if (path === 'foyer') return { ok: true, message: `${c.firstName} reste au foyer : tu ne paies rien, mais ${c.sex === 'F' ? 'elle' : 'il'} n’apprend que ce que tu lui montres.`, minutes: 30 };
  logEvent(state, { type: 'work', actorId: p.id, targetId: c.id, importance: 2, witnesses: [p.id, c.id, ...(mentor ? [mentor.id] : [])],
    text: `${fullName(p)} place ${fullName(c)} : ${label.charAt(0).toLowerCase()}${label.slice(1)}.` });
  chronicle(state, `${fullName(c)}, ${c.age} ans : ${label.charAt(0).toLowerCase()}${label.slice(1)}.`);
  return { ok: true, message: `${c.firstName} : ${label.charAt(0).toLowerCase()}${label.slice(1)}. ${opt.pension} d de pension chaque lundi ; ${c.sex === 'F' ? 'elle' : 'il'} y apprend ${opt.teaches.toLowerCase()}. ${pathGoal(path, c.sex)} Passe du temps avec ${c.sex === 'F' ? 'elle' : 'lui'} : à 14 ans, cela décide de ses défauts.`, minutes: 30 };
}

/** Ce que la voie peut donner à 14 ans, dit au joueur quand il la choisit. */
export function pathGoal(path: UpbringingPath, sex: 'M' | 'F'): string {
  const il = sex === 'F' ? 'elle' : 'il', e = sex === 'F' ? 'e' : '';
  switch (path) {
    case 'apprentissage': return `À 14 ans, ${il} sortira ${sex === 'F' ? 'compagnonne' : 'compagnon'} s’${il} a le niveau du métier.`;
    case 'page': return `À 14 ans, avec ${EDUCATION.squireCombat} en combat, ${il} sera fait${e} ${sex === 'F' ? 'écuyère' : 'écuyer'} (placé${e} avant 9 ans, c’est presque sûr).`;
    case 'eglise': return `À 14 ans, avec ${EDUCATION.clercGestion} en gestion, ${il} sera ${sex === 'F' ? 'clergesse' : 'clerc'} (placé${e} avant 9 ans, c’est presque sûr).`;
    case 'ecole': return `À 14 ans, ${il} gagnera un point d’intelligence.`;
    default: return '';
  }
}

/** Pourquoi le joueur ne peut pas passer du temps avec cet enfant maintenant (undefined s'il le peut). */
export function childTimeRefusal(state: GameState, childId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const c = state.characters[childId];
  if (!isMine(state, c)) return 'Ce n’est pas ton enfant.';
  if (c.age >= ADULT_AGE) return `${c.firstName} est majeur${c.sex === 'F' ? 'e' : ''}.`;
  if (c.locationId !== player(state).locationId) return `${c.firstName} n’est pas ici.`;
  if (c.upbringing?.careDay === day(state)) return `Tu as déjà passé du temps avec ${c.firstName} aujourd’hui.`;
  return undefined;
}

/** Passer une heure avec un enfant : jeux, leçons, histoires. Une fois par jour et par enfant. */
export function spendTime(state: GameState, childId: string): ActionResult {
  const why = childTimeRefusal(state, childId); if (why) return no(why);
  const c = state.characters[childId];
  const p = player(state);
  const u = upbringingOf(state, c);
  u.care += 1; u.careDay = day(state);
  modifyRelation(state, p.id, c.id, EDUCATION.careAffinity, EDUCATION.careAffinity);
  modifyRelation(state, c.id, p.id, EDUCATION.careAffinity, EDUCATION.careAffinity);
  p.needs.social = clamp(p.needs.social + EDUCATION.careSocial, 0, 100);
  finish(state, p, EDUCATION.careMinutes);
  const f = c.sex === 'F';
  const txt = c.age < 6 ? (f ? 'tu la berces, tu joues avec elle' : 'tu le berces, tu joues avec lui')
    : u.path === 'foyer' ? 'tu lui montres ton ouvrage' : `${f ? 'elle' : 'il'} te raconte sa semaine`;
  const left = Math.max(0, EDUCATION.careGood - u.care);
  return { ok: true, message: `Une heure avec ${c.firstName} : ${txt}. ${left ? `Encore ${left} moment${left > 1 ? 's' : ''} comme celui-ci avant ses 14 ans pour corriger un défaut.` : `Tu as été très présent${p.sex === 'F' ? 'e' : ''} : cela se verra à sa majorité.`}`, minutes: EDUCATION.careMinutes };
}

/** Qui paie la pension : celui qui a placé l'enfant ; s'il est mort, le joueur s'il est de la famille. */
function payerOf(state: GameState, c: Character, u: Upbringing): Character | undefined {
  const first = u.payerId ? state.characters[u.payerId] : undefined;
  if (first?.alive) return first;
  const p = player(state);
  return p.alive && (kin(state, p, c) || c.guardianId === p.id) ? p : undefined;
}

/** L'enfant revient au foyer (pension impayée, maître ou maison disparus). */
function backHome(state: GameState, c: Character, u: Upbringing, why: string): void {
  u.path = 'foyer'; u.placeId = undefined; u.since = day(state);
  logEvent(state, { type: 'work', actorId: c.id, importance: 2, witnesses: [c.id, ...c.parentIds, ...(u.payerId ? [u.payerId] : [])],
    text: `${fullName(c)} revient au foyer : ${why}.` });
}

/** La majorité : le maître ou le seigneur garde l'enfant en estime, la voie donne son rang, l'enfance ses traits. */
export function concludeUpbringing(state: GameState, c: Character): string {
  const u = upbringingOf(state, c);
  const notes: string[] = [];
  const mentor = mentorOf(state, u);
  if (mentor) modifyRelation(state, mentor.id, c.id, EDUCATION.mentorEsteem, EDUCATION.mentorEsteem);
  const { business, house } = placeOf(state, u);
  if (u.path === 'apprentissage' && business) {
    const skill = WORK_SKILL[business.kind];
    const grade = c.skills[skill] >= journeymanSkill(business) ? 'compagnon' : 'apprenti';
    c.gradeHeld = { ...(c.gradeHeld ?? {}), [skill]: grade };
    notes.push(`${SKILL_NAMES[skill].toLowerCase()} ${c.skills[skill]}, ${grade === 'compagnon' ? (c.sex === 'F' ? 'compagnonne' : 'compagnon') : (c.sex === 'F' ? 'apprentie' : 'apprenti')}`);
  }
  if (u.path === 'page' && house && !house.dissolved) {
    if (c.skills.combat >= EDUCATION.squireCombat && !c.title) {
      c.title = 'ecuyer';
      joinOrg(state, house, c, 'vassal');
      notes.push(`combat ${c.skills.combat}, ${c.sex === 'F' ? 'faite écuyère' : 'fait écuyer'} ${deLieu(house.name)}`);
    } else notes.push(`combat ${c.skills.combat}`);
  }
  if (u.path === 'eglise') {
    const rank = c.skills.gestion >= EDUCATION.clercGestion ? 2 : 1;
    c.church = { rank, parishId: settlementIdOf(state, c.homeId), service: rank === 2 ? EGLISE.ranks.clerc : Math.floor(EGLISE.ranks.clerc / 2), since: state.time };
    notes.push(`gestion ${c.skills.gestion}, ${rank === 2 ? (c.sex === 'F' ? 'clergesse' : 'clerc') : (c.sex === 'F' ? 'sacristine' : 'sacristain')}`);
  }
  if (u.path === 'ecole') {
    c.attributes.intelligence = clamp(c.attributes.intelligence + 1, 1, 10);
    notes.push(`gestion ${c.skills.gestion}, commerce ${c.skills.commerce}, intelligence ${c.attributes.intelligence}`);
  }
  // les traits : l'attention reçue décide
  const names = c.sex === 'F' ? TRAIT_NAMES_F : TRAIT_NAMES;
  const virtue = PATH_VIRTUE[u.path];
  const addTrait = (t: TraitId) => {
    if (c.traits.includes(t)) return false;
    const opp = OPPOSITE[t];
    if (opp) c.traits = c.traits.filter(x => x !== opp);
    c.traits.push(t);
    return true;
  };
  if (u.care >= EDUCATION.careGood) {
    const flaw = c.traits.find(t => FLAWS.includes(t));
    if (flaw) { c.traits = c.traits.filter(t => t !== flaw); notes.push(`n’est plus ${names[flaw].toLowerCase()}`); }
    else if (virtue && addTrait(virtue)) notes.push(`devient ${names[virtue].toLowerCase()}`);
  } else if (u.care < EDUCATION.careLow) {
    const open = FLAWS.filter(t => !c.traits.includes(t));
    if (open.length && chance(state, EDUCATION.neglectChance)) {
      const flaw = pick(state, open);
      addTrait(flaw);
      notes.push(`délaissé${c.sex === 'F' ? 'e' : ''}, devient ${names[flaw].toLowerCase()}`);
    }
  } else if (virtue && chance(state, EDUCATION.virtueChance) && addTrait(virtue)) notes.push(`devient ${names[virtue].toLowerCase()}`);
  u.done = true;
  u.outcome = `${pathLabel(state, c)}${u.path !== 'foyer' ? ` pendant ${Math.max(1, Math.round(u.weeks / 16))} an${u.weeks >= 24 ? 's' : ''}` : ''}${notes.length ? ` : ${notes.join(' ; ')}` : ''}.`;
  return u.outcome;
}

/** Chaque lundi : pensions, leçons de la semaine, majorités ; fiançailles qui aboutissent. */
export function weeklyUpbringing(state: GameState): void {
  for (const id of state.characterOrder) {
    const c = state.characters[id];
    const u = c.upbringing;
    if (!c.alive || !u || u.done) continue;
    if (c.age >= ADULT_AGE) {
      const out = concludeUpbringing(state, c);
      logEvent(state, { type: 'coming_of_age', actorId: c.id, importance: 2, witnesses: [c.id, ...c.parentIds],
        text: `${fullName(c)} a ${ADULT_AGE} ans. ${out}` });
      if (c.parentIds.includes(state.playerId) || c.guardianId === state.playerId) chronicle(state, `${fullName(c)} a ${ADULT_AGE} ans. ${out}`);
      continue;
    }
    if (u.path === 'foyer') continue;
    const payer = payerOf(state, c, u);
    const { business, house } = placeOf(state, u);
    if (u.path === 'apprentissage' && (!business || !mentorOf(state, u) || state.characters[business.ownerId!]?.isPlayer)) { backHome(state, c, u, 'son maître n’est plus là'); continue; }
    if (u.path === 'page' && (!house || house.dissolved || !mentorOf(state, u) || state.characters[house.leaderId!]?.isPlayer)) { backHome(state, c, u, 'la maison qui l’élevait n’est plus'); continue; }
    const pension = EDUCATION.pension[u.path];
    if (!payer || payer.money < pension) { backHome(state, c, u, `personne n’a pu payer sa pension de ${pension} d`); continue; }
    const to = business ? P.b(business.id) : house ? P.o(house.id) : P.b(manorOf(state, settlementIdOf(state, c.homeId)).id);
    if (pension > 0) transferMoney(state, P.c(payer.id), to, pension);
    for (const [k, v] of Object.entries(EDUCATION.xpPerDay[u.path])) {
      const skill = k === 'metier' ? WORK_SKILL[business!.kind] : k as SkillId;
      gainXp(state, c, skill, (v ?? 0) * 7);
    }
    u.weeks += 1;
  }
  weeklyBetrothals(state);
}

// ── Fiançailles ─────────────────────────────────────────────

/** Le chef de famille qui décide pour ce parti : lui-même s'il a l'âge des noces, sinon un parent ou son tuteur. */
export function headOf(state: GameState, c: Character): Character | undefined {
  if (c.age >= EDUCATION.weddingAge) return c;
  const ids = [...c.parentIds, ...(c.guardianId ? [c.guardianId] : [])];
  return ids.map(id => state.characters[id]).filter(x => x?.alive && !x.isPlayer)
    .sort((a, b) => b.money - a.money || (a.id < b.id ? -1 : 1))[0];
}

/** La dot que le joueur verse à la famille de ce parti. */
export function dowryFor(state: GameState, partner: Character): number {
  const head = headOf(state, partner);
  const noble = orgsOf(state, partner.id, 'house').length > 0 || (head ? orgsOf(state, head.id, 'house').length > 0 : false);
  return EDUCATION.dowryBase + Math.min(EDUCATION.dowryCap, Math.round((head?.money ?? 0) * EDUCATION.dowryShare)) + (noble ? EDUCATION.dowryNoble : 0);
}

/** Pourquoi on ne peut pas fiancer cet enfant à ce parti (undefined si on le peut). */
export function betrothRefusal(state: GameState, childId: string, partnerId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const c = state.characters[childId], o = state.characters[partnerId];
  const p = player(state);
  if (!isMine(state, c)) return 'Tu ne fiances que tes enfants et tes pupilles.';
  if (!o?.alive || o.isPlayer || o.id === c.id) return 'Ce parti n’est pas possible.';
  if (c.spouseId || c.betrothedTo) return `${c.firstName} est déjà ${c.spouseId ? 'marié' : 'promis'}${c.sex === 'F' ? 'e' : ''}.`;
  if (c.age < EDUCATION.betrothMinAge) return `${c.firstName} est trop jeune pour être promis${c.sex === 'F' ? 'e' : ''} (${EDUCATION.betrothMinAge} ans).`;
  if (c.age >= ADULT_AGE && getRelation(state, c.id, p.id).affinity < 0) return `${c.firstName} est majeur${c.sex === 'F' ? 'e' : ''} et ne t’écoute plus.`;
  if (o.sex === c.sex) return 'Il faut un parti de l’autre sexe pour des noces.';
  if (o.spouseId || o.betrothedTo) return `${o.firstName} est déjà ${o.spouseId ? 'marié' : 'promis'}${o.sex === 'F' ? 'e' : ''}.`;
  if (kin(state, c, o) || kin(state, p, o)) return `${o.firstName} est de ta famille.`;
  if (Math.abs(o.age - c.age) > EDUCATION.betrothMaxGap) return `Trop d’écart d’âge (${EDUCATION.betrothMaxGap} ans au plus).`;
  if (o.age < EDUCATION.betrothMinAge) return `${o.firstName} est trop jeune.`;
  if (wantedFor(state, o.id)) return `${o.firstName} est recherché${o.sex === 'F' ? 'e' : ''} par la justice.`;
  const head = headOf(state, o);
  if (!head) return `${o.firstName} n’a personne pour donner sa parole.`;
  const aff = getRelation(state, head.id, p.id).affinity;
  if (aff < EDUCATION.consentAffinity) return `${head.id === o.id ? o.firstName : `${head.firstName}, qui décide pour ${o.firstName},`} ne t’estime pas assez (affinité ${aff}/${EDUCATION.consentAffinity}).`;
  const dowry = dowryFor(state, o);
  if (p.money < dowry + EDUCATION.dowryKeep) return `La dot est de ${dowry} d : tu ne l’as pas.`;
  return undefined;
}

/** Les meilleurs partis pour cet enfant : maisons nobles d'abord, puis les familles les plus aisées. */
export function matchCandidates(state: GameState, childId: string): Character[] {
  const c = state.characters[childId];
  if (!isMine(state, c) || c.spouseId || c.betrothedTo) return [];
  const p = player(state);
  return state.characterOrder.map(id => state.characters[id])
    .filter(o => o.alive && !o.isPlayer && o.id !== c.id && o.sex !== c.sex && !o.spouseId && !o.betrothedTo && !o.departed
      && o.age >= EDUCATION.betrothMinAge && Math.abs(o.age - c.age) <= EDUCATION.betrothMaxGap && !kin(state, c, o) && !kin(state, p, o) && headOf(state, o))
    .map(o => ({ o, noble: orgsOf(state, o.id, 'house').length > 0, wealth: headOf(state, o)!.money }))
    .sort((a, b) => Number(b.noble) - Number(a.noble) || b.wealth - a.wealth || (a.o.id < b.o.id ? -1 : 1))
    .slice(0, EDUCATION.matchCount).map(x => x.o);
}

/** Fiancer un enfant : le joueur verse la dot au chef de famille de l'autre ; les noces auront lieu à 16 ans. */
export function betroth(state: GameState, childId: string, partnerId: string): ActionResult {
  const why = betrothRefusal(state, childId, partnerId); if (why) return no(why);
  const c = state.characters[childId], o = state.characters[partnerId];
  const p = player(state);
  const head = headOf(state, o)!;
  const dowry = dowryFor(state, o);
  transferMoney(state, P.c(p.id), P.c(head.id), dowry);
  c.betrothedTo = o.id; o.betrothedTo = c.id;
  modifyRelation(state, head.id, p.id, EDUCATION.betrothEsteem, EDUCATION.betrothEsteem);
  modifyRelation(state, p.id, head.id, EDUCATION.betrothEsteem, EDUCATION.betrothEsteem);
  finish(state, p, 60);
  const when = Math.max(0, EDUCATION.weddingAge - Math.min(c.age, o.age));
  logEvent(state, { type: 'courtship', actorId: c.id, targetId: o.id, importance: 3, witnesses: [p.id, c.id, o.id, head.id],
    text: `${fullName(c)} et ${fullName(o)} sont promis l’un à l’autre ; ${fullName(p)} verse ${dowry} d de dot.` });
  chronicle(state, `Fiançailles ${de(fullName(c))} et ${de(fullName(o))} (dot de ${dowry} d).`);
  return { ok: true, message: `${c.firstName} et ${o.firstName} sont promis. Tu verses ${dowry} d de dot à ${head.id === o.id ? o.firstName : head.firstName}. ${!when ? 'Les noces auront lieu lundi.' : `Les noces auront lieu quand ${c.age < EDUCATION.weddingAge && o.age < EDUCATION.weddingAge ? `les deux auront ${EDUCATION.weddingAge} ans` : `${(c.age < o.age ? c : o).firstName} aura ${EDUCATION.weddingAge} ans`} (dans ${when} an${when > 1 ? 's' : ''} environ).`}`, minutes: 60 };
}

/** Rompre des fiançailles : la dot est perdue et la famille de l'autre s'en souvient. */
export function breakBetrothal(state: GameState, childId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const c = state.characters[childId];
  if (!isMine(state, c) || !c.betrothedTo) return no('Cet enfant n’est promis à personne.');
  const o = state.characters[c.betrothedTo];
  c.betrothedTo = undefined;
  if (o) o.betrothedTo = undefined;
  const head = o ? headOf(state, o) : undefined;
  if (head) modifyRelation(state, head.id, player(state).id, EDUCATION.breakEsteem, EDUCATION.breakEsteem);
  finish(state, player(state), 30);
  return { ok: true, message: `Tu romps la promesse ${de(c.firstName)}${o ? ` et ${de(o.firstName)}` : ''}. La dot reste à la famille${head ? ` ${de(fullName(head))}, qui ne te le pardonne pas` : ''}.`, minutes: 30 };
}

/** Chaque lundi : les promis qui ont l'âge se marient ; une promesse dont l'un est mort ou marié tombe. */
export function weeklyBetrothals(state: GameState): void {
  for (const id of state.characterOrder) {
    const c = state.characters[id];
    if (!c.betrothedTo) continue;
    const o = state.characters[c.betrothedTo];
    if (!c.alive || !o?.alive || o.betrothedTo !== c.id || c.spouseId || o.spouseId) {
      c.betrothedTo = undefined;
      if (o?.betrothedTo === c.id) o.betrothedTo = undefined;
      continue;
    }
    if (c.age < EDUCATION.weddingAge || o.age < EDUCATION.weddingAge || c.isPlayer || o.isPlayer) continue;
    if ((c.jailedUntil ?? 0) > state.time || (o.jailedUntil ?? 0) > state.time) continue;
    c.betrothedTo = undefined; o.betrothedTo = undefined;
    wed(state, c, o);
    if (c.parentIds.includes(state.playerId) || o.parentIds.includes(state.playerId)) chronicle(state, `Noces ${de(fullName(c))} et ${de(fullName(o))}, promis l’un à l’autre.`);
  }
}

/** Le bilan d'une enfance pour l'écran de succession : la voie suivie et ce qu'elle a donné. */
export function upbringingSummary(state: GameState, c: Character): string | undefined {
  const u = c.upbringing;
  if (!u) return undefined;
  if (u.outcome) return u.outcome;
  return u.path === 'foyer' ? undefined : `${pathLabel(state, c)} depuis ${Math.max(1, Math.round(u.weeks / 16))} an${u.weeks >= 24 ? 's' : ''}.`;
}

