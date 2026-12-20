// ─────────────────────────────────────────────────────────────
// La transmission (story 028) : un vieux maître cède son atelier à un ouvrier qui sait le métier. Son enfant ou
// son frère le reçoit ; un autre le rachète avec ses économies, au moins la moitié de ce qu'il vaut. Si le joueur
// est le repreneur possible, le maître l'attend et le lui propose. L'atelier, sa caisse et ses ouvriers restent :
// seul le patron change, et l'argent passe du repreneur au cédant.
// Fiche : design/gdd/transmission.md.
// ─────────────────────────────────────────────────────────────
import { WORK_SKILL } from './data';
import { activeContract } from './contracts';
import { P, transferMoney } from './economy';
import { logEvent } from './events';
import { kin } from './family';
import { businessValue, ownedBusinesses, transferBusiness } from './finance';
import { finish, guard } from './kernel';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import { leLieu } from './grammaire';
import type { ActionResult, Business, Character, GameState } from './types';
import { aliveCharacters, allBusinesses, fullName, player, settlementIdOf } from './util';

/** Réglages de la transmission (valeurs de jeu, regroupées ici). */
export const TRANSMISSION = {
  /** Âge où un maître cherche à qui céder son atelier. */
  age: 58,
  /** Compétence du métier qu'il exige du repreneur. */
  minSkill: 30,
  /** Âges du repreneur. */
  minAge: 18, maxAge: 55,
  /** Part de la valeur de l'atelier qu'un repreneur hors de la famille doit pouvoir payer. */
  minShare: 0.5,
  /** Ce que le repreneur garde en poche. */
  keep: 20,
  /** Sympathie du maître pour un repreneur hors de la famille. */
  minAffinity: 10,
  /** Sympathie gagnée par le cédant pour le repreneur, et inversement. */
  thanks: 10,
} as const;

/** Les ouvriers de l'atelier, joueur compris s'il y travaille (place ou contrat). */
function workersOf(state: GameState, b: Business): Character[] {
  const ids = new Set(b.employees);
  const p = player(state);
  if (activeContract(state, p.id)?.businessId === b.id) ids.add(p.id);
  return [...ids].map(id => state.characters[id]).filter(c => c?.alive);
}

/** Le maître pense-t-il à transmettre ? (vivant, pas le joueur, en âge, un atelier qui a des ouvriers) */
export function wantsToHandOver(state: GameState, b: Business): boolean {
  if (b.kind === 'manor' || !b.ownerId) return false;
  const o = state.characters[b.ownerId];
  return !!o && o.alive && !o.isPlayer && o.age >= TRANSMISSION.age;
}

/**
 * Ce que le repreneur paie : rien pour la famille ; sinon ce qu'il peut, jusqu'à la valeur de l'atelier, ou
 * undefined s'il ne peut pas en payer la moitié (ou si le maître ne l'apprécie pas assez).
 */
export function handOverPrice(state: GameState, b: Business, c: Character): number | undefined {
  const owner = state.characters[b.ownerId!];
  if (kin(state, owner, c)) return 0;
  if (getRelation(state, owner.id, c.id).affinity < TRANSMISSION.minAffinity) return undefined;
  const value = businessValue(state, b);
  const can = Math.min(value, c.money - TRANSMISSION.keep);
  return can >= Math.ceil(value * TRANSMISSION.minShare) ? can : undefined;
}

/** Un ouvrier peut-il reprendre l'atelier ? Renvoie le prix, ou undefined. */
function eligible(state: GameState, b: Business, c: Character): number | undefined {
  if (c.id === b.ownerId || c.age < TRANSMISSION.minAge || c.age > TRANSMISSION.maxAge) return undefined;
  if (c.skills[WORK_SKILL[b.kind]] < TRANSMISSION.minSkill) return undefined;
  if (!c.isPlayer && ownedBusinesses(state, c).length) return undefined;
  return handOverPrice(state, b, c);
}

/** Le repreneur que le maître choisit : la famille d'abord, puis le plus habile (le joueur compris). */
export function successorFor(state: GameState, b: Business): { c: Character; price: number } | undefined {
  if (!wantsToHandOver(state, b)) return undefined;
  const owner = state.characters[b.ownerId!];
  const skill = WORK_SKILL[b.kind];
  return workersOf(state, b)
    .map(c => ({ c, price: eligible(state, b, c) }))
    .filter((x): x is { c: Character; price: number } => x.price !== undefined)
    .sort((x, y) => Number(kin(state, owner, y.c)) - Number(kin(state, owner, x.c)) || y.c.skills[skill] - x.c.skills[skill] || (x.c.id < y.c.id ? -1 : 1))[0];
}

/** Le maître cède l'atelier : le repreneur paie, devient patron, le cédant reste à l'atelier s'il y a de la place. */
export function handOver(state: GameState, b: Business, c: Character, price: number): void {
  const owner = state.characters[b.ownerId!];
  const family = kin(state, owner, c);
  if (price > 0) transferMoney(state, P.c(c.id), P.c(owner.id), price);
  transferBusiness(state, b, c, owner);
  modifyRelation(state, owner.id, c.id, TRANSMISSION.thanks, TRANSMISSION.thanks);
  modifyRelation(state, c.id, owner.id, TRANSMISSION.thanks, TRANSMISSION.thanks);
  const sid = settlementIdOf(state, b.locationId);
  const verb = family ? 'transmet' : 'cède';
  const paid = price > 0 ? ` pour ${price} d` : '';
  logEvent(state, {
    type: 'sale', actorId: owner.id, targetId: c.id, businessId: b.id, locationId: b.locationId, importance: 3,
    text: c.isPlayer
      ? `${fullName(owner)}, ${owner.age} ans, te ${verb} ${leLieu(b.name)}${paid}.`
      : `${fullName(owner)}, ${owner.age} ans, ${verb} ${leLieu(b.name)} à ${fullName(c)}${family ? '' : `, ${c.sex === 'F' ? 'son ouvrière' : 'son ouvrier'}${paid ? ',' : ''}`}${paid}.`,
    witnesses: aliveCharacters(state).filter(x => settlementIdOf(state, x.homeId) === sid).map(x => x.id),
  });
}

/** Hebdomadaire (le lundi) : chaque vieux maître transmet à son repreneur, sauf s'il attend le joueur. */
export function weeklyTransmissions(state: GameState): void {
  const day = toDate(state.time).day;
  for (const b of allBusinesses(state)) {
    const s = successorFor(state, b);
    if (!s) continue;
    if (s.c.isPlayer) {
      // le maître attend le joueur ; il le lui dit une fois
      if (b.handOverOffered === undefined) {
        b.handOverOffered = day;
        const owner = state.characters[b.ownerId!];
        logEvent(state, {
          type: 'approach', actorId: owner.id, targetId: s.c.id, businessId: b.id, locationId: b.locationId, importance: 2,
          text: `${fullName(owner)}, ${owner.age} ans, cherche à qui céder ${leLieu(b.name)} : c'est à toi qu'${owner.sex === 'F' ? 'elle' : 'il'} pense (${s.price ? `${s.price} d` : 'sans rien te demander'}). Va lui en parler.`,
          witnesses: [owner.id, s.c.id],
        });
      }
      continue;
    }
    handOver(state, b, s.c, s.price);
  }
}

/** L'atelier que ce maître propose au joueur, avec son prix, ou undefined. */
export function takeoverOffer(state: GameState, ownerId: string): { b: Business; price: number } | undefined {
  for (const b of allBusinesses(state)) {
    if (b.ownerId !== ownerId) continue;
    const s = successorFor(state, b);
    if (s?.c.isPlayer) return { b, price: s.price };
  }
  return undefined;
}

/** Le joueur reprend l'atelier que le maître lui propose. */
export function takeOver(state: GameState, ownerId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const offer = takeoverOffer(state, ownerId);
  if (!offer) return { ok: false, message: 'Personne ne te propose de reprendre son affaire.', minutes: 0 };
  const owner = state.characters[ownerId];
  const p = player(state);
  if (p.locationId !== owner.locationId) return { ok: false, message: `${owner.firstName} n’est pas là.`, minutes: 0 };
  const { b, price } = offer;
  handOver(state, b, p, price);
  finish(state, p, 30);
  const stays = owner.employerId === b.id ? `${owner.firstName} reste à l’atelier, à ton service.` : `${owner.firstName} se retire : l’atelier n’a plus de place.`;
  return { ok: true, message: `${owner.firstName} te remet les clés : ${leLieu(b.name)} est à toi${price ? `, pour ${price} d` : ''}. ${stays} Ton affaire est dans l’onglet Biens.`, minutes: 30 };
}
