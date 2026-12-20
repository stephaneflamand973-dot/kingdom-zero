// ─────────────────────────────────────────────────────────────
// Le guérisseur (story 029) : la médecine est une compétence du joueur. Il cueille des simples aux champs et au bois
// et en fait des remèdes ; un remède et une heure soignent un malade ou un blessé (lui-même compris). La fièvre tombe,
// la santé remonte ; le patient et sa famille s'en souviennent ; on peut demander un prix. Avec la pratique viennent
// les grades : rebouteux, guérisseur, médecin. Les habitants dont un proche a la fièvre viennent le chercher.
// Fiche : design/gdd/guerisseur.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { logEvent } from './events';
import { kin } from './family';
import { finish, guard } from './kernel';
import { deLieu, ouLieu } from './grammaire';
import { chance, randInt } from './rng';
import { gainXp } from './skills';
import { orgList } from './orgs';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import type { ActionResult, Character, GameState } from './types';
import { aliveCharacters, fullName, player, settlementIdOf } from './util';

/** Réglages du guérisseur (valeurs de jeu, regroupées ici). */
export const MEDECINE = {
  /** Lieux où l'on cueille les simples. */
  gatherKinds: ['farm', 'woodlot'] as string[],
  /** Remèdes par heure de cueillette : base + agriculture / agriDiv + médecine / medDiv, puis × saison. */
  gatherBase: 0.3, gatherAgriDiv: 300, gatherMedDiv: 150,
  /** Saisons : printemps, été, automne, hiver. */
  gatherSeason: [1, 1.3, 0.9, 0.25] as const,
  gatherXp: 0.8,
  /** Santé en dessous de laquelle un habitant est un blessé à soigner. */
  wounded: 70,
  /** Durée d'un soin. */
  treatMinutes: 60,
  /** Chance de réussite : base + médecine / 100, plafonnée. */
  successBase: 0.45, successMax: 0.95,
  /** Réussite : il reste cette part de la fièvre ; la santé gagne healBase + médecine × healPerSkill. */
  feverLeft: 0.3, healBase: 10, healPerSkill: 0.2,
  /** Échec : la santé gagne tout de même un peu. */
  failHeal: 3,
  xpSuccess: 3, xpFail: 1.5,
  /** Contagion au chevet d'un fiévreux : contagion × (1 − médecine / 100), moitié pour un robuste. */
  contagion: 0.1,
  /** Gratitude du patient (soin gratuit ; moitié si payé), et de sa famille proche dans la localité. */
  affinity: 6, trust: 4, kinAffinity: 3,
  /** Prix demandé : feeBase + médecine × feePerSkill, sans dépasser la bourse du patient. */
  feeBase: 3, feePerSkill: 0.1,
  /** Grades : compétence minimale. */
  ranks: { rebouteux: 10, guerisseur: 30, medecin: 60 },
  /** Médecin d'une maison : grade exigé (le seuil du médecin), estime du seigneur, gages hebdomadaires sur son trésor. */
  physicianAffinity: 20, retainer: 40,
  /** La gratitude (patient, famille, rumeur) ne compte qu'une fois par patient sur ce délai (heures) : pas de soins à la chaîne. */
  gratitudeHours: 24,
  /** Un proche ne revient chercher le joueur pour le même malade qu'après ce délai (heures). */
  callCooldownHours: 24,
} as const;

/** Le grade du guérisseur, ou undefined s'il n'en a pas encore. */
export function healerTitle(c: Character): string | undefined {
  const m = c.skills.medecine ?? 0, f = c.sex === 'F';
  if (m >= MEDECINE.ranks.medecin) return 'Médecin';
  if (m >= MEDECINE.ranks.guerisseur) return f ? 'Guérisseuse' : 'Guérisseur';
  if (m >= MEDECINE.ranks.rebouteux) return f ? 'Rebouteuse' : 'Rebouteux';
  return undefined;
}

/** A-t-il besoin de soins ? (fièvre, ou santé sous le seuil des blessés) */
export function needsCare(c: Character): boolean {
  return c.alive && (c.sick > 0 || c.health < MEDECINE.wounded);
}

/** Les malades et blessés qui se trouvent dans la localité où est le joueur (lui excepté). */
export function patientsNear(state: GameState): Character[] {
  const p = player(state);
  const sid = settlementIdOf(state, p.locationId);
  return aliveCharacters(state)
    .filter(c => !c.isPlayer && needsCare(c) && settlementIdOf(state, c.locationId) === sid && (c.jailedUntil ?? 0) <= state.time)
    .sort((a, b) => Number(b.sick > 0) - Number(a.sick > 0) || a.health - b.health || (a.id < b.id ? -1 : 1));
}

/** Le prix qu'on peut demander à ce patient. */
export function careFee(p: Character, patient: Character): number {
  return Math.max(0, Math.min(patient.money, Math.round(MEDECINE.feeBase + (p.skills.medecine ?? 0) * MEDECINE.feePerSkill)));
}

/** Chance de réussir un soin. */
export function careChance(p: Character): number {
  return Math.min(MEDECINE.successMax, MEDECINE.successBase + (p.skills.medecine ?? 0) / 100);
}

/** Remèdes cueillis par heure, là et à ce moment. */
export function herbRate(state: GameState, p: Character): number {
  const season = toDate(state.time).season;
  return (MEDECINE.gatherBase + p.skills.agriculture / MEDECINE.gatherAgriDiv + (p.skills.medecine ?? 0) / MEDECINE.gatherMedDiv) * MEDECINE.gatherSeason[season];
}

/** Gagne de la médecine et annonce un grade atteint pour la première fois. */
function practise(state: GameState, p: Character, xp: number): string {
  const before = healerTitle(p);
  gainXp(state, p, 'medecine', xp);
  const after = healerTitle(p);
  if (!after || after === before) return '';
  logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: p.locationId, witnesses: [],
    text: `${fullName(p)} est désormais ${after.toLowerCase()} : on vient ${p.sex === 'F' ? 'la' : 'le'} chercher pour les fièvres et les plaies.` });
  return ` Tu es désormais ${after.toLowerCase()}.`;
}

/** Cueillir des simples pendant quelques heures, aux champs ou au bois. */
export function gatherHerbs(state: GameState, hours: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
  if (!MEDECINE.gatherKinds.includes(state.locations[p.locationId]?.kind)) return no('Les simples se cueillent aux champs et au bois.');
  const d = toDate(state.time);
  if (d.hour < 6 || d.hour >= 20) return no('Il fait trop sombre pour reconnaître les plantes.');
  if (p.needs.energy < 15) return no(`Tu es trop épuisé${p.sex === 'F' ? 'e' : ''}.`);
  const h = Math.max(1, Math.min(Math.floor(hours), 20 - d.hour));
  const rate = herbRate(state, p);
  p.activity = { kind: 'train', locationId: p.locationId, since: state.time, note: 'Cueille des simples' };
  const total = (p.herbProgress ?? 0) + rate * h;
  const got = Math.floor(total);
  p.herbProgress = total - got;
  p.remedies = (p.remedies ?? 0) + got;
  const rank = practise(state, p, MEDECINE.gatherXp * h);
  finish(state, p, h * 60);
  const what = got ? `de quoi préparer ${got} remède${got > 1 ? 's' : ''} (tu en as ${p.remedies})` : 'presque rien d’utile';
  return { ok: true, message: `Tu cueilles des simples pendant ${h} h : ${what}.${d.season === 3 ? ' L’hiver, les plantes se cachent.' : ''}${rank}`, minutes: h * 60 };
}

/** Pourquoi le joueur ne peut pas soigner ce patient (undefined s'il le peut). */
export function careRefusal(state: GameState, patientId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const c = state.characters[patientId];
  if (!c?.alive) return 'Il n’y a plus personne à soigner.';
  if (!needsCare(c)) return `${c.isPlayer ? 'Tu te portes' : `${c.firstName} se porte`} bien.`;
  if (!c.isPlayer && c.locationId !== p.locationId) return `${c.firstName} n’est pas là : ${c.sex === 'F' ? 'elle' : 'il'} est ${ouLieu(state.locations[c.locationId])}.`;
  if ((p.remedies ?? 0) < 1) return 'Il te faut un remède : cueille des simples aux champs ou au bois.';
  return undefined;
}

/**
 * Soigner un malade ou un blessé (le joueur lui-même si `patientId` est le sien) : un remède, une heure.
 * `paid` : demander le prix (seulement si le soin réussit ; la gratitude est alors moitié moindre).
 */
export function treat(state: GameState, patientId: string, paid = false): ActionResult {
  const why = careRefusal(state, patientId);
  if (why) return { ok: false, message: why, minutes: 0 };
  const p = player(state);
  const c = state.characters[patientId];
  const self = c.id === p.id;
  const wasSick = c.sick > 0;
  p.remedies = (p.remedies ?? 0) - 1;
  const success = chance(state, careChance(p));
  const healed = success ? Math.round(MEDECINE.healBase + (p.skills.medecine ?? 0) * MEDECINE.healPerSkill) : MEDECINE.failHeal;
  if (success && wasSick) c.sick = Math.round(c.sick * MEDECINE.feverLeft);
  c.health = Math.min(100, c.health + healed);
  const rank = practise(state, p, success ? MEDECINE.xpSuccess : MEDECINE.xpFail);
  let tail = '';
  if (!self) {
    const fee = paid && success ? careFee(p, c) : 0;
    if (fee > 0) transferMoney(state, P.c(c.id), P.c(p.id), fee);
    const k = fee > 0 ? 0.5 : 1;
    const cared = state.caredAt ??= {};
    const grateful = state.time - (cared[c.id] ?? -Infinity) >= MEDECINE.gratitudeHours * 60;
    if (grateful) {
      cared[c.id] = state.time;
      modifyRelation(state, c.id, p.id, Math.round(MEDECINE.affinity * k * (success ? 1 : 0.5)), Math.round(MEDECINE.trust * k * (success ? 1 : 0.5)));
    }
    const sid = settlementIdOf(state, c.homeId);
    const family = success && grateful ? aliveCharacters(state).filter(x => !x.isPlayer && x.id !== c.id && (kin(state, x, c) || x.spouseId === c.id)).filter(x => settlementIdOf(state, x.homeId) === sid) : [];
    for (const x of family) modifyRelation(state, x.id, p.id, MEDECINE.kinAffinity, 0);
    if (fee > 0) tail += ` ${c.firstName} te paie ${fee} d.`;
    if (wasSick && p.sick <= 0) {
      const risk = MEDECINE.contagion * (1 - Math.min(100, p.skills.medecine ?? 0) / 100) * (p.perks?.includes('robuste') ? 0.5 : 1);
      if (chance(state, risk)) {
        p.sick = randInt(state, 12, 30);
        tail += ' Au sortir de la chambre, tu frissonnes : tu as pris sa fièvre.';
      }
    }
    if (grateful) logEvent(state, { type: 'help', actorId: p.id, targetId: c.id, importance: 2, locationId: p.locationId,
      witnesses: [c.id, ...family.map(x => x.id)],
      text: success ? `Tu soignes ${fullName(c)} : ${wasSick ? 'la fièvre tombe' : 'la plaie se referme'}.` : `Tu soignes ${fullName(c)}, sans grand effet.` });
  }
  p.activity = { kind: 'train', locationId: p.locationId, since: state.time, note: self ? 'Se soigne' : `Soigne ${c.firstName}` };
  finish(state, p, MEDECINE.treatMinutes);
  const who = self ? 'Tu te soignes' : `Tu soignes ${c.firstName}`;
  const result = success
    ? `${who} : ${wasSick ? 'la fièvre tombe' : 'la plaie est propre'}, santé +${healed}.`
    : `${who}, sans grand effet : santé +${healed}. La médecine s’apprend.`;
  return { ok: true, message: `${result}${tail}${rank} Il te reste ${p.remedies} remède${p.remedies > 1 ? 's' : ''}.`, minutes: MEDECINE.treatMinutes };
}

/**
 * Un proche malade de cet habitant, que le joueur pourrait aller soigner (pour qu'il vienne le chercher), ou undefined.
 * Le joueur doit avoir un grade de guérisseur ; on ne vient pas deux fois dans la journée pour le même malade.
 */
export function sickRelativeOf(state: GameState, n: Character): Character | undefined {
  const p = player(state);
  if (!healerTitle(p)) return undefined;
  const sid = settlementIdOf(state, n.homeId);
  const calls = state.healerCalls ?? {};
  return aliveCharacters(state).find(x => !x.isPlayer && x.id !== n.id && x.sick > 0 && x.locationId !== p.locationId
    && (kin(state, n, x) || n.spouseId === x.id) && settlementIdOf(state, x.locationId) === sid
    && state.time - (calls[x.id] ?? -Infinity) >= MEDECINE.callCooldownHours * 60);
}

/** La maison noble que ce seigneur dirige, ou undefined. */
function houseOfLord(state: GameState, lordId: string) {
  return orgList(state, 'house').find(h => h.leaderId === lordId && !h.dissolved);
}

/** Pourquoi ce seigneur ne prend pas le joueur pour médecin (undefined s'il le prend). */
export function physicianRefusal(state: GameState, lordId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const lord = state.characters[lordId];
  const house = houseOfLord(state, lordId);
  if (!house || !lord?.alive) return 'Seul un seigneur prend un médecin à son service.';
  if (p.physicianOf === house.id) return `Tu es déjà médecin ${deLieu(house.name)}.`;
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return `${lord.firstName} n’est pas là pour t’entendre.`;
  if ((p.skills.medecine ?? 0) < MEDECINE.ranks.medecin) return `Il faut être médecin (médecine ${MEDECINE.ranks.medecin} ; tu en es à ${p.skills.medecine ?? 0}).`;
  const r = getRelation(state, lord.id, p.id);
  if (r.affinity < MEDECINE.physicianAffinity) return `${lord.firstName} ne te connaît pas assez (affinité ${r.affinity}/${MEDECINE.physicianAffinity}).`;
  return undefined;
}

/** Entrer au service d'un seigneur comme médecin de sa maison : gages chaque lundi, sur son trésor. */
export function becomePhysician(state: GameState, lordId: string): ActionResult {
  const why = physicianRefusal(state, lordId);
  if (why) return { ok: false, message: why, minutes: 0 };
  const p = player(state);
  const lord = state.characters[lordId];
  const house = houseOfLord(state, lordId)!;
  p.physicianOf = house.id;
  modifyRelation(state, lord.id, p.id, 3, 5);
  logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 3, locationId: p.locationId, witnesses: [lord.id],
    text: `${fullName(p)} devient médecin ${deLieu(house.name)}.` });
  finish(state, p, 30);
  return { ok: true, message: `${lord.firstName} te prend à son service : tu es médecin ${deLieu(house.name)}, ${MEDECINE.retainer} d chaque lundi sur le trésor de la maison.`, minutes: 30 };
}

/** Chaque lundi : le médecin d'une maison reçoit ses gages, si la maison existe encore et peut payer. */
export function physicianWeek(state: GameState): void {
  const p = state.characters[state.playerId];
  if (!p?.alive || !p.physicianOf) return;
  const house = state.orgs[p.physicianOf];
  if (!house || house.dissolved) {
    p.physicianOf = undefined;
    logEvent(state, { type: 'title', actorId: p.id, importance: 2, witnesses: [], text: 'La maison que tu servais n’est plus : tu n’es plus médecin de personne.' });
    return;
  }
  if (house.treasury >= MEDECINE.retainer) transferMoney(state, P.o(house.id), P.c(p.id), MEDECINE.retainer);
  else logEvent(state, { type: 'unpaid', actorId: house.leaderId ?? undefined, targetId: p.id, importance: 2, witnesses: [],
    text: `Le trésor ${deLieu(house.name)} est vide : pas de gages de médecin cette semaine.` });
}
