// ─────────────────────────────────────────────────────────────
// La banque (story 033) : le joueur ouvre un comptoir de prêt dans la localité où il habite. Il y affiche un taux et
// une réserve. Les patrons de la localité et des localités voisines (une route) qui doivent renflouer leur atelier
// y empruntent quand son taux vaut au plus celui que leur ferait un autre prêteur, ou quand personne d'autre ne veut
// leur prêter. Un taux bas attire les bons payeurs ; un taux haut ne prend que ceux dont personne ne veut, qui font
// plus souvent défaut. Le défaut suit la règle de toujours : saisie de l'argent, des biens, puis de l'atelier.
// Fiche : design/gdd/banque.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { activeLoans, debtOf, knownBadDebtor, MAX_DEBT, type LoanTerms } from './finance';
import { logEvent } from './events';
import { finish, guard } from './kernel';
import { toDate } from './time';
import type { ActionResult, Character, GameState, Loan, PlayerBank } from './types';
import { fullName, manorOf, player, residents, roadPath, settlementIdOf } from './util';

/** Réglages de la banque. */
export const BANQUE = {
  /** Argent qu'il faut avoir pour ouvrir le comptoir, et licence versée à l'intendance de la localité. */
  openMin: 200, licence: 30,
  /** Taux qu'on peut afficher (par semaine), et ceux d'ouverture. */
  rates: [0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1] as readonly number[],
  defaultRate: 0.05,
  /** Réserves qu'on peut garder en bourse, et celle d'ouverture. */
  reserves: [0, 50, 100, 200, 400] as readonly number[],
  defaultReserve: 100,
  /** Portée du comptoir : localités à au plus `reach` routes. */
  reach: 1,
} as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Le comptoir du joueur, s'il en a un. */
export function bankOf(state: GameState): PlayerBank | undefined { return state.bank; }

/** Pourquoi le joueur ne peut pas ouvrir de comptoir (undefined s'il le peut). */
export function openBankRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const st = state.settlements[settlementIdOf(state, p.homeId)];
  if (state.bank) return 'Ton comptoir est déjà ouvert.';
  if (p.locationId !== st.squareId) return `Le comptoir s'ouvre sur la place de ${st.name}, où tu habites.`;
  if (p.money < BANQUE.openMin) return `Pour inspirer confiance, il faut ${BANQUE.openMin} d en bourse (la licence en coûte ${BANQUE.licence}).`;
  return undefined;
}

/** Ouvre le comptoir de prêt : la licence va à l'intendance de la localité. */
export function openBank(state: GameState): ActionResult {
  const why = openBankRefusal(state); if (why) return no(why);
  const p = player(state);
  const sid = settlementIdOf(state, p.homeId);
  const st = state.settlements[sid];
  transferMoney(state, P.c(p.id), P.b(manorOf(state, sid).id), BANQUE.licence);
  state.bank = { settlementId: sid, rate: BANQUE.defaultRate, reserve: BANQUE.defaultReserve, openedDay: toDate(state.time).day, loans: 0, lent: 0 };
  logEvent(state, { type: 'work', actorId: p.id, locationId: st.squareId, importance: 2, witnesses: residents(state, sid).map(c => c.id),
    text: `${fullName(p)} ouvre un comptoir de prêt à ${st.name}.` });
  finish(state, p, 30);
  return { ok: true, message: `Ton comptoir est ouvert (${BANQUE.licence} d de licence à l'intendance). Les patrons de ${st.name} et des environs qui doivent renflouer leur atelier viendront t'emprunter si ton taux vaut au plus celui des autres prêteurs, ou si personne d'autre ne veut d'eux. Taux affiché : ${pct(BANQUE.defaultRate)} par semaine ; tu gardes toujours ${BANQUE.defaultReserve} d en bourse.`, minutes: 30 };
}

/** Change le taux affiché (une des valeurs de BANQUE.rates). */
export function setBankRate(state: GameState, rate: number): ActionResult {
  if (!state.bank) return no('Tu n’as pas de comptoir.');
  if (!BANQUE.rates.includes(rate)) return no('Taux invalide.');
  state.bank.rate = rate;
  return { ok: true, message: `Ton comptoir prête désormais à ${pct(rate)} par semaine.`, minutes: 0 };
}

/** Change la réserve gardée en bourse (une des valeurs de BANQUE.reserves). */
export function setBankReserve(state: GameState, reserve: number): ActionResult {
  if (!state.bank) return no('Tu n’as pas de comptoir.');
  if (!BANQUE.reserves.includes(reserve)) return no('Réserve invalide.');
  state.bank.reserve = reserve;
  return { ok: true, message: `Ton comptoir ne prêtera plus en dessous de ${reserve} d en bourse.`, minutes: 0 };
}

/** Ferme le comptoir : les prêts en cours courent jusqu'à leur terme. */
export function closeBank(state: GameState): ActionResult {
  if (!state.bank) return no('Tu n’as pas de comptoir.');
  state.bank = undefined;
  return { ok: true, message: 'Ton comptoir est fermé. Les prêts en cours seront remboursés à leur terme.', minutes: 0 };
}

/** Le comptoir sert-il cet emprunteur (il habite la localité du comptoir ou une localité à au plus `reach` routes) ? */
export function bankServes(state: GameState, c: Character): boolean {
  const b = state.bank;
  if (!b) return false;
  const sid = settlementIdOf(state, c.homeId);
  const path = roadPath(state, b.settlementId, sid);
  return !!path && path.roads.length <= BANQUE.reach;
}

/** Les conditions du comptoir pour ce prêt (mêmes durées que les autres prêteurs, au taux affiché). */
export function bankTerms(state: GameState, borrower: Character, amount: number): LoanTerms {
  const b = state.bank;
  const p = player(state);
  const weeks = amount <= 40 ? 2 : amount <= 100 ? 4 : 6;
  const rate = b?.rate ?? BANQUE.defaultRate;
  const totalDue = Math.round(amount * (1 + rate * weeks));
  const base = { amount, weeklyRate: rate, weeks, totalDue, installment: Math.ceil(totalDue / weeks) };
  const refuse = (reason: string): LoanTerms => ({ ok: false, reason, ...base });
  if (!b) return refuse('Pas de comptoir.');
  if (!p.alive || !borrower.alive || borrower.isPlayer) return refuse('Prêt impossible.');
  if (!bankServes(state, borrower)) return refuse('Trop loin du comptoir.');
  if (knownBadDebtor(state, p, borrower.id)) return refuse('Tu sais qu’il n’a pas remboursé une dette.');
  if (activeLoans(state, { borrowerId: borrower.id, lenderId: p.id }).length) return refuse('Il te doit déjà de l’argent.');
  if (debtOf(state, borrower.id) + totalDue > MAX_DEBT) return refuse('Sa dette totale serait trop lourde.');
  if (p.money - amount < b.reserve) return refuse('Ta réserve ne le permet pas.');
  return { ok: true, ...base };
}

/**
 * L'offre du comptoir à un patron qui doit emprunter, comparée à celle d'un autre prêteur (s'il y en a une) :
 * le patron prend le comptoir si son taux n'est pas plus haut, ou si personne d'autre ne lui prête.
 */
export function bankOffer(state: GameState, borrower: Character, amount: number, other?: LoanTerms): LoanTerms | undefined {
  if (!state.bank) return undefined;
  const t = bankTerms(state, borrower, amount);
  if (!t.ok) return undefined;
  if (other?.ok && other.weeklyRate < t.weeklyRate) return undefined;
  return t;
}

/** Note un prêt du comptoir dans ses comptes. */
export function bankRecord(state: GameState, loan: Loan): void {
  if (!state.bank) return;
  state.bank.loans += 1;
  state.bank.lent += loan.principal;
}

/** Les prêts en cours du joueur (le comptoir et les autres). */
export function bankLoans(state: GameState): Loan[] {
  return activeLoans(state, { lenderId: state.playerId });
}

/** Ce que les débiteurs du joueur lui doivent encore. */
export function bankOutstanding(state: GameState): number {
  return bankLoans(state).reduce((s, l) => s + l.remaining, 0);
}

function pct(r: number): string { return `${Math.round(r * 100)} %`; }
