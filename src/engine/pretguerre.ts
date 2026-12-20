// ─────────────────────────────────────────────────────────────
// Le prêt de guerre (story 034) : pendant une guerre, le joueur peut prêter à l'une des deux maisons. L'argent va
// droit au trésor : la maison paie ses soldats plus longtemps, en lève de nouveaux, et un assaillant qui ne tombe pas
// à sec tient jusqu'au bout. La maison rembourse le prêt et un quart d'intérêts quand la guerre finit ou à
// l'échéance (8 semaines), sur ce que son trésor peut donner chaque lundi. Une maison qui n'a toujours rien payé
// quatre semaines après l'échéance renie sa dette : on ne saisit pas un seigneur. Si la maison financée gagne, son
// seigneur fait du prêteur un écuyer (prêt de 200 d ou plus) ou un conseiller (400 d, s'il est déjà écuyer de la
// maison), et les droits du titre (200 ou 400 d, comme en requête) sont pris sur la dette ; sinon il lui garde sa
// reconnaissance. Fiche : design/gdd/pret-de-guerre.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { finish, guard } from './kernel';
import { activeWar } from './nobility';
import { joinOrg, orgsOf } from './orgs';
import { wantedFor } from './justice';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import { aLieu, deLieu, LeLieu } from './grammaire';
import type { ActionResult, GameState, Organization, War, WarLoan } from './types';
import { de, fullName, player } from './util';

/** Réglages du prêt de guerre. */
export const PRET_GUERRE = {
  /** Sommes qu'on peut prêter. */
  amounts: [100, 200, 400] as readonly number[],
  /** Intérêts sur toute la durée (un quart, soit environ 3 % par semaine sur huit semaines). */
  interest: 0.25,
  /** Échéance, en semaines après le prêt. */
  weeks: 8,
  /** Semaines de retard après l'échéance avant que la maison renie sa dette. */
  graceWeeks: 4,
  /** Ce que la maison garde dans son trésor avant de rembourser (soldes, impôts). */
  keep: 40,
  /** Estime minimale du seigneur pour accepter l'argent. */
  minAffinity: 0,
  /** Prêt minimal pour être fait écuyer, puis conseiller, si la maison gagne. */
  squireMin: 200, councilMin: 400,
  /** Droits du titre, pris sur ce que la maison doit (l'écuyer coûte autant qu'en requête au seigneur). */
  squireFee: 200, councilFee: 400,
  /** Reconnaissance du seigneur (affinité, confiance) quand il n'y a pas de titre à donner. */
  gratitude: 15,
} as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** La guerre en cours de la maison, et son camp. */
function warOf(state: GameState, house: Organization): War | undefined { return activeWar(state, house.id); }

/** Tous les prêts de guerre du joueur (en cours et passés), du plus récent au plus ancien. */
export function warLoans(state: GameState): { war: War; loan: WarLoan }[] {
  return state.wars.filter(w => w.loan && w.loan.lenderId === state.playerId).map(w => ({ war: w, loan: w.loan! })).reverse();
}

/** Ce qui reste dû sur un prêt de guerre. */
export function warLoanRemaining(loan: WarLoan): number { return Math.max(0, loan.due - loan.paid - (loan.fee ?? 0)); }

/** Pourquoi le joueur ne peut pas prêter cette somme à la maison de ce seigneur (undefined s'il le peut). */
export function warLoanRefusal(state: GameState, lordId: string, amount: number): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const lord = state.characters[lordId];
  const house = Object.values(state.orgs).find(o => o.kind === 'house' && o.leaderId === lordId);
  if (!house || !lord?.alive) return 'Seul un seigneur emprunte pour sa guerre.';
  if (house.leaderId === p.id) return 'C’est ta propre maison : verse plutôt à son trésor.';
  const war = warOf(state, house);
  if (!war) return `${lord.firstName} n’est pas en guerre.`;
  if (war.loan) return war.loan.lenderId === p.id ? 'Tu as déjà prêté pour cette guerre.' : 'Cette guerre a déjà son prêteur.';
  const enemy = war.attackerId === house.id ? war.defenderId : war.attackerId;
  if (orgsOf(state, p.id, 'house').some(h => h.id === enemy)) return 'Tu sers la maison d’en face.';
  if (wantedFor(state, p.id)) return 'On te recherche : le seigneur ne prendra pas ton argent.';
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return `${lord.firstName} n’est pas là pour t’entendre.`;
  if (!PRET_GUERRE.amounts.includes(amount)) return 'Somme invalide.';
  if (p.money < amount) return `Il te faut ${amount} d en bourse.`;
  if (getRelation(state, lord.id, p.id).affinity < PRET_GUERRE.minAffinity) return `${lord.firstName} ne veut pas de ton argent.`;
  return undefined;
}

/** Prête `amount` au trésor de la maison de ce seigneur, pour la guerre en cours. */
export function lendForWar(state: GameState, lordId: string, amount: number): ActionResult {
  const why = warLoanRefusal(state, lordId, amount); if (why) return no(why);
  const p = player(state);
  const lord = state.characters[lordId];
  const house = Object.values(state.orgs).find(o => o.kind === 'house' && o.leaderId === lordId)!;
  const war = warOf(state, house)!;
  const day = toDate(state.time).day;
  const due = Math.round(amount * (1 + PRET_GUERRE.interest));
  transferMoney(state, P.c(p.id), P.o(house.id), amount);
  war.loan = { lenderId: p.id, houseId: house.id, amount, due, paid: 0, grantedDay: day, dueDay: day + PRET_GUERRE.weeks * 7, status: 'active' };
  modifyRelation(state, lord.id, p.id, 5, 5);
  const text = `${fullName(p)} prête ${amount} d ${aLieu(house.name)} pour sa guerre.`;
  logEvent(state, { type: 'work', actorId: p.id, targetId: lord.id, importance: 2, text, witnesses: [lord.id, p.id] });
  finish(state, p, 30);
  const reward = amount >= PRET_GUERRE.councilMin ? `te faire écuyer, ou conseiller si tu l’es déjà (${PRET_GUERRE.squireFee} ou ${PRET_GUERRE.councilFee} d de droits, pris sur sa dette)` : amount >= PRET_GUERRE.squireMin ? `te faire écuyer (${PRET_GUERRE.squireFee} d de droits, pris sur sa dette)` : 's’en souvenir';
  return { ok: true, minutes: 30, message: `${lord.firstName} prend tes ${amount} d pour sa guerre. ${LeLieu(house.name)} te devra ${due} d d’ici ${PRET_GUERRE.weeks} semaines au plus tard. Si elle l’emporte, ${lord.sex === 'F' ? 'elle' : 'il'} promet de ${reward}.` };
}

/** Fin d'une guerre : si la maison financée l'a emporté, son seigneur récompense le prêteur. Appelé par warWeek. */
export function settleWarLoan(state: GameState, war: War, winnerId: string): void {
  const loan = war.loan;
  if (!loan || loan.status === 'defaulted' || loan.reward) return;
  const p = state.characters[loan.lenderId];
  const house = state.orgs[loan.houseId];
  const lord = house?.leaderId ? state.characters[house.leaderId] : undefined;
  if (!p?.alive || !house || !lord?.alive || lord.id === p.id) return;
  if (winnerId !== house.id) {
    loan.reward = 'défaite';
    logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 2, text: `${LeLieu(house.name)} a perdu sa guerre : ${fullName(p)} n’y gagne aucun titre.`, witnesses: [p.id] });
    return;
  }
  let text: string;
  if (!p.title && loan.amount >= PRET_GUERRE.squireMin) {
    p.title = 'ecuyer';
    if (!house.members.includes(p.id)) joinOrg(state, house, p, 'vassal');
    loan.reward = 'écuyer';
    loan.fee = Math.min(PRET_GUERRE.squireFee, warLoanRemaining(loan));
    text = `${fullName(lord)} fait ${de(fullName(p))} un écuyer ${deLieu(house.name)}, pour l’argent de la victoire (${loan.fee} d de droits pris sur sa dette).`;
  } else if (p.title === 'ecuyer' && house.members.includes(p.id) && loan.amount >= PRET_GUERRE.councilMin) {
    p.title = 'conseiller';
    house.roles[p.id] = 'conseiller';
    loan.reward = 'conseiller';
    loan.fee = Math.min(PRET_GUERRE.councilFee, warLoanRemaining(loan));
    text = `${fullName(p)} entre au conseil ${de(fullName(lord))}, pour l’argent de la victoire (${loan.fee} d de droits pris sur sa dette).`;
  } else {
    modifyRelation(state, lord.id, p.id, PRET_GUERRE.gratitude, PRET_GUERRE.gratitude);
    loan.reward = 'reconnaissance';
    text = `${fullName(lord)} remercie ${fullName(p)} : son argent a payé la victoire.`;
  }
  logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 3, text, witnesses: [lord.id, p.id] });
  chronicle(state, text);
}

/** Chaque lundi : les maisons remboursent leurs prêts de guerre (la guerre finie, ou passé l'échéance), ou les renient. */
export function warLoanWeek(state: GameState): void {
  const day = toDate(state.time).day;
  for (const war of state.wars) {
    const loan = war.loan;
    if (!loan || loan.status !== 'active') continue;
    const lender = state.characters[loan.lenderId];
    const house = state.orgs[loan.houseId];
    if (!lender?.alive) { loan.status = 'defaulted'; continue; } // un prêteur mort : la dette s'éteint
    const lord = house?.leaderId ? state.characters[house.leaderId] : undefined;
    if (!house || !lord) {
      loan.status = 'defaulted';
      logEvent(state, { type: 'work', actorId: lender.id, importance: 2, text: `La maison à qui ${fullName(lender)} avait prêté n’est plus : ${warLoanRemaining(loan)} d perdus.`, witnesses: [lender.id] });
      continue;
    }
    if (war.status === 'active' && day < loan.dueDay) continue;
    const pay = Math.min(warLoanRemaining(loan), Math.max(0, house.treasury - PRET_GUERRE.keep));
    if (pay > 0) { transferMoney(state, P.o(house.id), P.c(lender.id), pay); loan.paid += pay; }
    if (warLoanRemaining(loan) === 0) {
      loan.status = 'repaid';
      logEvent(state, { type: 'work', actorId: lender.id, targetId: lord.id, importance: 2, text: `${LeLieu(house.name)} a rendu à ${fullName(lender)} les ${loan.paid} d de son prêt de guerre${loan.fee ? `, les droits du titre déduits` : ''}.`, witnesses: [lender.id, lord.id] });
    } else if (day >= loan.dueDay + PRET_GUERRE.graceWeeks * 7) {
      loan.status = 'defaulted';
      modifyRelation(state, lender.id, lord.id, -20, -30);
      logEvent(state, { type: 'work', actorId: lender.id, targetId: lord.id, importance: 3, text: `${fullName(lord)} renie sa dette : ${fullName(lender)} perd ${warLoanRemaining(loan)} d de son prêt de guerre.`, witnesses: [lender.id, lord.id] });
    }
  }
}
