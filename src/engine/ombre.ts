// ─────────────────────────────────────────────────────────────
// L'ombre (story 036) : le joueur file un habitant pour découvrir ses crimes cachés (bande, larcins, embuscades,
// complots), fait chanter celui dont il connaît un secret, ou vend ses secrets au seigneur, qui paie chaque crime
// qu'on lui apprend et fait rechercher son auteur. Les secrets découverts vont au dossier du joueur, qui ne s'efface
// pas comme sa mémoire des rumeurs. Fiche : design/gdd/ombre.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { getEvent, learnEvent, logEvent } from './events';
import { finish, guard } from './kernel';
import { addWanted, wantedFor } from './justice';
import { orgList } from './orgs';
import { chance } from './rng';
import { gainXp } from './skills';
import { modifyRelation } from './social';
import { toDate } from './time';
import type { ActionResult, Character, GameState, Secret, SecretKind, Shadow } from './types';
import { clamp, fullName, hasTrait, player, settlementIdOf } from './util';
import { aLieu, deLieu } from './grammaire';
import { overhearPlot } from './complots';

/** Réglages de l'ombre. */
export const OMBRE = {
  /** Filer quelqu'un prend trois heures ; pas plus d'une fois par semaine la même personne. */
  tailMinutes: 180, tailCooldownDays: 7,
  /** Chance de base de filer sans être vu (s'ajoutent discrétion et perception, se retranche celle de la cible). */
  tailBase: 0.5,
  /** Au-delà de ce nombre de gens qui savent, un secret n'en est plus un : personne ne paie pour lui. */
  maxKnowers: 6,
  /** Une cible qui a moins que cela sur elle n'a rien à donner. */
  minPurse: 5,
  /** Ce que la maison garde dans son trésor avant de payer un indicateur. */
  keep: 40,
  /** Part de la valeur d'un secret que paie le seigneur. */
  saleShare: 0.5,
  /** Une cible colérique ou rancunière refuse de payer une fois sur deux. */
  refuseChance: 0.5,
  /** Ce que vaut chaque secret (prix du chantage ; la vente en paie `saleShare`). */
  values: { plot: 120, ambush: 60, racket: 40, recruit: 30, larcin: 20, theft_caught: 20 } as Record<SecretKind, number>,
} as const;

/** Les crimes du monde qui font des secrets (le type d'événement porte le genre du secret). */
const SECRET_TYPES = ['ambush', 'racket', 'theft_caught', 'plot', 'recruit'] as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const today = (state: GameState) => toDate(state.time).day;

function shadow(state: GameState): Shadow {
  return state.shadow ??= { dossier: [], spent: [], tailed: {} };
}

/** Ce que la justice reproche à l'auteur d'un secret, et la prime affichée. */
export function crimeOf(kind: SecretKind): { reason: string; bounty: number } {
  if (kind === 'plot') return { reason: 'complot', bounty: 100 };
  if (kind === 'recruit') return { reason: 'appartenance à une bande', bounty: 40 };
  if (kind === 'larcin') return { reason: 'vol', bounty: 20 };
  return { reason: 'brigandage', bounty: 40 };
}

function secretFromEvent(state: GameState, id: string): Secret | undefined {
  const ev = getEvent(state, id);
  if (!ev || !ev.actorId) return undefined;
  const kind = ev.type === 'secret' ? ev.data?.kind as SecretKind | undefined : (SECRET_TYPES as readonly string[]).includes(ev.type) ? ev.type as SecretKind : undefined;
  if (!kind) return undefined;
  return { id: ev.id, kind, actorId: ev.actorId, text: ev.text, day: Math.floor(ev.time / 1440) };
}

/**
 * Les secrets dont le joueur peut se servir : les crimes qu'il connaît (sa mémoire, puis son dossier), dont l'auteur
 * est vivant, n'est pas lui, n'est pas recherché, et qui n'ont pas encore servi.
 */
export function playerSecrets(state: GameState, p: Character = player(state)): Secret[] {
  const spent = new Set(state.shadow?.spent ?? []);
  const seen = new Set<string>();
  const out: Secret[] = [];
  const add = (s: Secret | undefined) => {
    if (!s || seen.has(s.id)) return;
    seen.add(s.id);
    if (spent.has(s.id) || s.actorId === p.id) return;
    const a = state.characters[s.actorId];
    if (!a?.alive || wantedFor(state, a.id)) return;
    out.push(s);
  };
  for (const id of p.knownEvents) add(secretFromEvent(state, id));
  for (const s of state.shadow?.dossier ?? []) add(s);
  return out;
}

/** Combien de personnes vivantes savent ce secret. */
export function knowersOf(state: GameState, eventId: string): number {
  let n = 0;
  for (const id of state.characterOrder) { const c = state.characters[id]; if (c.alive && c.knownEvents.includes(eventId)) n++; }
  return n;
}

/** Les secrets de cette personne qui valent un chantage (peu connus, et pas un vol déjà puni en public). */
export function blackmailable(state: GameState, npcId: string): Secret[] {
  return playerSecrets(state).filter(s => s.actorId === npcId && s.kind !== 'theft_caught' && knowersOf(state, s.id) < OMBRE.maxKnowers);
}

/** Chance de filer cette personne sans être vu. */
export function tailChance(state: GameState, targetId: string, p: Character = player(state)): number {
  const t = state.characters[targetId];
  return clamp(OMBRE.tailBase + p.skills.discretion / 150 + p.attributes.perception * 0.03 - (t?.attributes.perception ?? 5) * 0.03, 0.1, 0.9);
}

/** Pourquoi le joueur ne peut pas filer cette personne (undefined s'il le peut). */
export function tailRefusal(state: GameState, targetId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const t = state.characters[targetId];
  if (!t?.alive || t.id === p.id || t.age < 16) return 'Personne à filer.';
  if (t.locationId !== p.locationId || t.activity.kind === 'sleep') return `${t.firstName} n’est pas là.`;
  const last = state.shadow?.tailed[targetId];
  if (last !== undefined && today(state) - last < OMBRE.tailCooldownDays) return `Tu as filé ${t.firstName} il y a peu : ${t.sex === 'F' ? 'elle' : 'il'} se méfierait.`;
  return undefined;
}

/** Filer quelqu'un trois heures : ses crimes cachés vont au dossier du joueur, s'il ne se fait pas remarquer. */
export function tail(state: GameState, targetId: string): ActionResult {
  const why = tailRefusal(state, targetId); if (why) return no(why);
  const p = player(state);
  const t = state.characters[targetId];
  const sh = shadow(state);
  sh.tailed[targetId] = today(state);
  gainXp(state, p, 'discretion', 3);
  const elle = t.sex === 'F';
  if (!chance(state, tailChance(state, targetId, p))) {
    modifyRelation(state, t.id, p.id, -8, -10);
    finish(state, p, OMBRE.tailMinutes);
    return { ok: true, message: `${t.firstName} te remarque dans son dos et te jette un regard noir. Tu n’apprends rien.`, minutes: OMBRE.tailMinutes };
  }
  const found: Secret[] = [];
  const file = (s: Secret | undefined) => {
    if (!s || sh.dossier.some(x => x.id === s.id)) return;
    sh.dossier.push(s);
    found.push(s);
  };
  // ses crimes que quelqu'un connaît déjà
  for (const ev of state.events) {
    if (ev.actorId !== t.id || !(SECRET_TYPES as readonly string[]).includes(ev.type)) continue;
    learnEvent(state, p.id, ev.id);
    file(secretFromEvent(state, ev.id));
  }
  // son appartenance à une bande
  const gang = orgList(state, 'gang').find(g => g.members.includes(t.id) && g.leaderId !== p.id && !g.members.includes(p.id));
  const known = [...sh.dossier, ...playerSecrets(state)];
  if (gang && !known.some(s => s.actorId === t.id && s.kind === 'recruit')) {
    const ev = logEvent(state, { type: 'secret', actorId: t.id, locationId: t.locationId, importance: 1, data: { kind: 'recruit' },
      text: `${fullName(t)} fait partie en secret ${deLieu(gang.name)}.` });
    learnEvent(state, p.id, ev.id);
    file(secretFromEvent(state, ev.id));
  }
  // ses larcins sans témoin encore en mémoire
  for (const ev of state.events) {
    if (ev.type !== 'theft' || ev.data?.culprit !== t.id) continue;
    if (sh.dossier.some(s => s.kind === 'larcin' && s.text.endsWith(`(${ev.id})`))) continue;
    const sec = logEvent(state, { type: 'secret', actorId: t.id, locationId: ev.locationId, importance: 1, data: { kind: 'larcin' },
      text: `${fullName(t)} est ${elle ? 'l’autrice' : 'l’auteur'} d’un larcin : « ${ev.text} » (${ev.id})` });
    learnEvent(state, p.id, sec.id);
    file(secretFromEvent(state, sec.id));
  }
  const court = overhearPlot(state, t.id); // story 039 : un seigneur filé peut livrer un complot
  finish(state, p, OMBRE.tailMinutes);
  const where = follow(state, p, t);
  if (court && !found.length) return { ok: true, message: `Tu suis ${t.firstName} trois heures${where}.${court.replace('bien davantage', 'une conversation')}`, minutes: OMBRE.tailMinutes };
  if (!found.length) return { ok: true, message: `Tu suis ${t.firstName} trois heures${where} : ${elle ? 'elle' : 'il'} mène une vie sans histoire.`, minutes: OMBRE.tailMinutes };
  const what = found.map(s => KIND_LABEL[s.kind]).filter((x, i, a) => a.indexOf(x) === i).join(', ');
  const after = wantedFor(state, t.id) ? `Mais ${t.firstName} est déjà recherché${elle ? 'e' : ''} : personne ne paiera pour ses secrets.` : 'C’est dans ton dossier.';
  return { ok: true, message: `Tu suis ${t.firstName} sans être vu${where} : ${what}. ${after}${court}`, minutes: OMBRE.tailMinutes };
}

/**
 * Le joueur a suivi sa cible : il finit là où elle est allée, dans la même localité (pas au milieu d'une route ni
 * dans une autre localité, qu'on ne rejoint pas à pied en trois heures). Renvoie « jusqu'à … » pour le message.
 */
export function follow(state: GameState, p: Character, t: Character): string {
  const loc = state.locations[t.locationId];
  if (!p.alive || !t.alive || state.encounter || !loc || loc.kind === 'road' || t.locationId === p.locationId) return '';
  if (settlementIdOf(state, t.locationId) !== settlementIdOf(state, p.locationId)) return '';
  p.locationId = t.locationId;
  p.activity = { kind: 'idle', locationId: p.locationId, since: state.time, note: 'Libre' };
  return ` jusqu’${aLieu(loc.name)}`;
}

/** Le genre de chaque secret, en clair. */
export const KIND_LABEL: Record<SecretKind, string> = {
  plot: 'un complot', ambush: 'une embuscade', racket: 'un racket', recruit: 'une bande', larcin: 'un larcin', theft_caught: 'un vol',
};

/** Ce que coûterait le silence du joueur à cette personne. */
export function blackmailPrice(state: GameState, npcId: string): number {
  const t = state.characters[npcId];
  const secrets = blackmailable(state, npcId);
  if (!t || !secrets.length) return 0;
  return Math.min(Math.max(...secrets.map(s => OMBRE.values[s.kind])), Math.floor(t.money));
}

/** Pourquoi le joueur ne peut pas faire chanter cette personne (undefined s'il le peut). */
export function blackmailRefusal(state: GameState, npcId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const t = state.characters[npcId];
  if (!t?.alive || t.id === p.id) return 'Personne à faire chanter.';
  if (!blackmailable(state, npcId).length) return `Tu ne sais rien sur ${t.firstName} qu’${t.sex === 'F' ? 'elle' : 'il'} paierait pour cacher.`;
  if (t.locationId !== p.locationId || t.activity.kind === 'sleep') return `${t.firstName} n’est pas là.`;
  if (t.money < OMBRE.minPurse) return `${t.firstName} n’a rien à te donner.`;
  return undefined;
}

/** Faire chanter : la cible paie pour le silence du joueur, ou refuse (colérique, rancunière). */
export function blackmail(state: GameState, npcId: string): ActionResult {
  const why = blackmailRefusal(state, npcId); if (why) return no(why);
  const p = player(state);
  const t = state.characters[npcId];
  const secrets = blackmailable(state, npcId);
  const worst = secrets.slice().sort((a, b) => OMBRE.values[b.kind] - OMBRE.values[a.kind])[0];
  finish(state, p, 30);
  if ((hasTrait(t, 'colerique') || hasTrait(t, 'rancunier')) && chance(state, OMBRE.refuseChance)) {
    modifyRelation(state, t.id, p.id, -15, 0);
    return { ok: true, message: `${t.firstName} te toise : « Dénonce-moi si tu l’oses. » ${t.sex === 'F' ? 'Elle' : 'Il'} ne paiera pas.`, minutes: 30 };
  }
  const price = blackmailPrice(state, npcId);
  transferMoney(state, P.c(t.id), P.c(p.id), price);
  modifyRelation(state, t.id, p.id, -25, -30);
  const sh = shadow(state);
  for (const s of secrets) sh.spent.push(s.id);
  logEvent(state, { type: 'blackmail', actorId: p.id, targetId: t.id, locationId: p.locationId, importance: 2, data: { amount: price },
    text: `${fullName(p)} fait chanter ${fullName(t)} : ${price} d pour taire ${KIND_LABEL[worst.kind]}.`, witnesses: [p.id, t.id] });
  return { ok: true, message: `${t.firstName} te glisse ${price} d sans un mot. Tu tairas ${KIND_LABEL[worst.kind]}.`, minutes: 30 };
}

/** Les secrets que ce seigneur paierait (pas les siens), et ce qu'ils vaudraient. */
export function secretSaleOffer(state: GameState, lordId: string): { secrets: Secret[]; value: number } {
  // un avis par coupable, comme la dénonciation : on vend son crime le plus grave
  const best = new Map<string, Secret>();
  for (const s of playerSecrets(state)) {
    if (s.actorId === lordId) continue;
    const cur = best.get(s.actorId);
    if (!cur || OMBRE.values[s.kind] > OMBRE.values[cur.kind]) best.set(s.actorId, s);
  }
  const secrets = [...best.values()];
  return { secrets, value: secrets.reduce((n, s) => n + Math.round(OMBRE.values[s.kind] * OMBRE.saleShare), 0) };
}

/** Pourquoi le joueur ne peut pas vendre ses secrets à ce seigneur (undefined s'il le peut). */
export function saleRefusal(state: GameState, lordId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const lord = state.characters[lordId];
  const house = orgList(state, 'house').find(o => o.leaderId === lordId);
  if (!house || !lord?.alive) return 'Seul un seigneur achète des secrets.';
  if (wantedFor(state, p.id)) return 'On te recherche : tu n’as rien à vendre ici.';
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return `${lord.firstName} n’est pas là pour t’entendre.`;
  if (!secretSaleOffer(state, lordId).secrets.length) return 'Tu ne sais rien que la justice ignore.';
  return undefined;
}

/** Vendre ses secrets : la maison paie chaque crime appris et fait rechercher les coupables. */
export function sellSecrets(state: GameState, lordId: string): ActionResult {
  const why = saleRefusal(state, lordId); if (why) return no(why);
  const p = player(state);
  const lord = state.characters[lordId];
  const house = orgList(state, 'house').find(o => o.leaderId === lordId)!;
  const { secrets, value } = secretSaleOffer(state, lordId);
  const sid = settlementIdOf(state, p.locationId);
  const sh = shadow(state);
  const names: string[] = [];
  // tous les secrets des coupables vendus servent : on ne revend pas un homme relâché
  const sold = new Set(secrets.map(s => s.actorId));
  sh.spent.push(...playerSecrets(state).filter(x => sold.has(x.actorId)).map(x => x.id));
  for (const s of secrets) {
    const crime = crimeOf(s.kind);
    if (addWanted(state, s.actorId, sid, crime.reason, crime.bounty)) names.push(fullName(state.characters[s.actorId]));
  }
  const pay = Math.min(value, Math.max(0, Math.floor(house.treasury) - OMBRE.keep));
  if (pay > 0) transferMoney(state, P.o(house.id), P.c(p.id), pay);
  modifyRelation(state, lord.id, p.id, 0, 2);
  finish(state, p, 20);
  const paid = pay > 0 ? `${lord.firstName} te paie ${pay} d${pay < value ? ` (son trésor n’en a pas plus ; ils en valaient ${value})` : ''}` : `${lord.firstName} n’a pas de quoi te payer`;
  return { ok: true, message: `${paid}, et fait afficher des avis de recherche : ${names.join(', ') || 'personne de plus'}.`, minutes: 20 };
}
