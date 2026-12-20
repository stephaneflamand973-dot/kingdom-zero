// ─────────────────────────────────────────────────────────────
// Finance : prêts entre personnes, échéances, défaut de paiement, saisies.
// Tout transfert passe par transferMoney / transferItem : la masse monétaire reste constante.
// ─────────────────────────────────────────────────────────────
import { ITEMS, ITEM_IDS, PROFESSION_BY_BUSINESS } from './data';
import { P, referencePrice, reserveFor, transferItem, transferMoney, type Party } from './economy';
import { logEvent } from './events';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import type { Business, Character, GameState, Inventory, ItemId, Loan } from './types';
import { allBusinesses, charactersAt, fullName, hasTrait, newId, npcs, qty, de } from './util';
import { aLieu, leLieu } from './grammaire';
import { bankOffer, bankRecord } from './banque';

export const MAX_DEBT = 220;

export function lenderReserve(c: Character): number {
  return hasTrait(c, 'prudent') ? 120 : 60;
}

export function activeLoans(state: GameState, opts: { borrowerId?: string; lenderId?: string } = {}): Loan[] {
  return state.loans.filter(l => l.status === 'active'
    && (!opts.borrowerId || l.borrowerId === opts.borrowerId)
    && (!opts.lenderId || l.lenderId === opts.lenderId));
}

export function debtOf(state: GameState, id: string): number {
  return activeLoans(state, { borrowerId: id }).reduce((s, l) => s + l.remaining, 0);
}

/** L'observateur sait-il (par témoignage ou rumeur) que la personne a déjà fait défaut ? */
export function knownBadDebtor(state: GameState, observer: Character, targetId: string): boolean {
  const ids = defaultsBy(state).get(targetId);
  return !!ids && ids.some(id => observer.knownEvents.includes(id));
}

// Index des défauts de paiement par débiteur, refait seulement quand la liste des événements change
// (ajout ou élagage). Les défauts sont rares : on évite de parcourir tout ce que sait chaque prêteur.
const defaultIndex = new WeakMap<GameState, { key: string; map: Map<string, string[]> }>();
function defaultsBy(state: GameState): Map<string, string[]> {
  const ev = state.events;
  const key = `${ev.length}:${ev[0]?.id ?? ''}:${ev[ev.length - 1]?.id ?? ''}`;
  const hit = defaultIndex.get(state);
  if (hit && hit.key === key) return hit.map;
  const map = new Map<string, string[]>();
  for (const e of ev) if (e.type === 'default' && e.actorId) { const l = map.get(e.actorId); if (l) l.push(e.id); else map.set(e.actorId, [e.id]); }
  defaultIndex.set(state, { key, map });
  return map;
}

export interface LoanTerms {
  ok: boolean;
  reason?: string;
  amount: number;
  weeklyRate: number;
  weeks: number;
  totalDue: number;
  installment: number;
}

/** Conditions auxquelles `lender` accepterait de prêter `amount` à `borrower`. */
export function loanTerms(state: GameState, lender: Character, borrower: Character, amount: number): LoanTerms {
  const weeks = amount <= 40 ? 2 : amount <= 100 ? 4 : 6;
  let rate = 0.05;
  if (hasTrait(lender, 'avare')) rate += 0.04;
  if (hasTrait(lender, 'ambitieux')) rate += 0.02;
  if (hasTrait(lender, 'genereux')) rate -= 0.03;
  const rel = getRelation(state, lender.id, borrower.id);
  if (rel.affinity >= 40) rate *= 0.25;
  else if (rel.affinity >= 20) rate *= 0.6;
  rate = Math.max(0, Math.round(rate * 100) / 100);
  const totalDue = Math.round(amount * (1 + rate * weeks));
  const installment = Math.ceil(totalDue / weeks);
  const base = { amount, weeklyRate: rate, weeks, totalDue, installment };
  const refuse = (reason: string): LoanTerms => ({ ok: false, reason, ...base });
  if (!lender.alive || !borrower.alive || lender.id === borrower.id) return refuse('Prêt impossible.');
  if (!Number.isInteger(amount) || amount <= 0) return refuse('Montant invalide.');
  const you = borrower.isPlayer;
  const L = lender.firstName;
  if (knownBadDebtor(state, lender, borrower.id)) return refuse(you ? `${L} sait que tu n’as pas remboursé une dette.` : `${L} sait que ${borrower.firstName} n’a pas remboursé une dette.`);
  if (activeLoans(state, { borrowerId: borrower.id, lenderId: lender.id }).length) return refuse(`${L} attend d’abord le remboursement du prêt en cours.`);
  if (debtOf(state, borrower.id) + totalDue > MAX_DEBT) return refuse(you ? 'Ta dette totale serait trop lourde.' : 'Sa dette totale serait trop lourde.');
  if (rel.trust < -5) return refuse(you ? `${L} ne te fait pas confiance.` : `${L} ne lui fait pas confiance.`);
  if (amount > 30 && rel.trust < 10 && rel.affinity < 15) return refuse(you ? `${L} ne te connaît pas assez pour prêter autant.` : `${L} ne le connaît pas assez pour prêter autant.`);
  if (lender.money - lenderReserve(lender) < amount) return refuse(`${L} n’a pas ${amount} d à prêter.`);
  if (hasTrait(lender, 'prudent') && amount > (lender.money - lenderReserve(lender)) / 2) return refuse(`${L}, prudent, ne risquerait pas une telle somme.`);
  return { ok: true, ...base };
}

/**
 * Un fait de dette raconté au joueur à la deuxième personne s'il en est l'une des parties, sinon avec les noms
 * (playtest du 18 décembre, C1 : « Ma vie » tutoie le joueur).
 */
function voix(borrower: Character, lender: Character, asBorrower: string, asLender: string, plain: string): string {
  return borrower.isPlayer ? asBorrower : lender.isPlayer ? asLender : plain;
}

/** Signe un prêt : l'argent passe immédiatement du prêteur à l'emprunteur. */
export function createLoan(state: GameState, lender: Character, borrower: Character, terms: LoanTerms, purpose: string, witnesses: string[] = []): Loan | undefined {
  if (!terms.ok) return undefined;
  if (!transferMoney(state, P.c(lender.id), P.c(borrower.id), terms.amount)) return undefined;
  const day = toDate(state.time).day;
  const loan: Loan = {
    id: newId(state, 'l'), lenderId: lender.id, borrowerId: borrower.id, principal: terms.amount,
    totalDue: terms.totalDue, remaining: terms.totalDue, installment: terms.installment, weeklyRate: terms.weeklyRate,
    createdDay: day, nextDueDay: day + 7, finalDueDay: day + 7 * terms.weeks, missed: 0, status: 'active', purpose,
  };
  state.loans.push(loan);
  modifyRelation(state, borrower.id, lender.id, 4, 3);
  logEvent(state, {
    type: 'loan', actorId: borrower.id, targetId: lender.id, locationId: borrower.locationId, importance: 2,
    text: voix(borrower, lender, `Tu empruntes ${terms.amount} d à ${fullName(lender)}`, `${fullName(borrower)} t’emprunte ${terms.amount} d`, `${fullName(borrower)} emprunte ${terms.amount} d à ${fullName(lender)}`)
      + ` (${Math.round(terms.weeklyRate * 100)} %/semaine, ${terms.totalDue} d à rendre en ${terms.weeks} semaines) ${purpose}.`,
    witnesses: [lender.id, borrower.id, ...witnesses], data: { loan: loan.id, amount: terms.amount },
  });
  return loan;
}

/** Reconnaissance de dette sans versement (marchandise livrée non payée), sans intérêt, 2 semaines. */
export function recordIOU(state: GameState, creditor: Character, debtor: Character, amount: number, purpose: string): Loan | undefined {
  if (creditor.id === debtor.id) return undefined; // on ne se doit rien à soi-même
  const day = toDate(state.time).day;
  const loan: Loan = {
    id: newId(state, 'l'), lenderId: creditor.id, borrowerId: debtor.id, principal: amount, totalDue: amount, remaining: amount,
    installment: Math.ceil(amount / 2), weeklyRate: 0, createdDay: day, nextDueDay: day + 7, finalDueDay: day + 14,
    missed: 0, status: 'active', purpose,
  };
  state.loans.push(loan);
  logEvent(state, {
    type: 'loan', actorId: debtor.id, targetId: creditor.id, importance: 2,
    text: `${voix(debtor, creditor, `Tu reconnais devoir ${amount} d à ${fullName(creditor)}`, `${fullName(debtor)} reconnaît te devoir ${amount} d`, `${fullName(debtor)} reconnaît devoir ${amount} d à ${fullName(creditor)}`)} ${purpose}.`,
    witnesses: [creditor.id, debtor.id], data: { loan: loan.id, amount },
  });
  return loan;
}

/** Fonds mobilisables par le débiteur : sa bourse, puis la caisse de son affaire. */
function payFrom(state: GameState, borrower: Character, to: Character, amount: number): number {
  let paid = 0;
  const own = Math.min(amount, borrower.money);
  if (own > 0 && transferMoney(state, P.c(borrower.id), P.c(to.id), own)) paid += own;
  if (paid < amount) {
    for (const b of ownedBusinesses(state, borrower)) {
      const take = Math.min(amount - paid, b.treasury);
      if (take > 0 && transferMoney(state, P.b(b.id), P.c(to.id), take)) paid += take;
      if (paid >= amount) break;
    }
  }
  return paid;
}

export function ownedBusinesses(state: GameState, c: Character): Business[] {
  return allBusinesses(state).filter(b => b.ownerId === c.id);
}

/** Remboursement volontaire (anticipé ou partiel). Renvoie la somme versée. */
export function repay(state: GameState, loan: Loan, amount: number): number {
  if (loan.status !== 'active') return 0;
  const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
  const n = Math.min(amount, loan.remaining, borrower.money);
  if (n <= 0 || !transferMoney(state, P.c(borrower.id), P.c(lender.id), n)) return 0;
  loan.remaining -= n;
  if (loan.remaining === 0) closeRepaid(state, loan);
  return n;
}

function closeRepaid(state: GameState, loan: Loan): void {
  const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
  loan.status = 'repaid';
  modifyRelation(state, loan.lenderId, loan.borrowerId, 3, 10);
  logEvent(state, {
    type: 'loan_repaid', actorId: borrower.id, targetId: lender.id, importance: 2,
    text: `${voix(borrower, lender, `Tu as remboursé ta dette envers ${fullName(lender)}`, `${fullName(borrower)} a remboursé sa dette envers toi`, `${fullName(borrower)} a remboursé sa dette envers ${fullName(lender)}`)} (${loan.totalDue} d).`,
    witnesses: [lender.id, borrower.id],
  });
}

/**
 * Répare les affaires conclues avec soi-même (anciennes sauvegardes) : reconnaissance de dette
 * envers soi, contrat de travail dans sa propre affaire, propriétaire inscrit parmi ses ouvriers.
 */
export function cleanSelfDealings(state: GameState): string[] {
  const fixed: string[] = [];
  for (const l of state.loans) if (l.status === 'active' && l.lenderId === l.borrowerId) { l.status = 'repaid'; l.remaining = 0; fixed.push(`dette envers soi-même annulée (${l.totalDue} d)`); }
  for (const k of state.contracts ?? []) {
    const b = state.businesses[k.businessId];
    if (k.status === 'active' && b?.ownerId === k.workerId) { k.status = 'ended'; k.endReason = 'devient propriétaire'; fixed.push(`contrat avec sa propre affaire (${b.name}) clos`); }
  }
  for (const b of allBusinesses(state)) {
    if (b.ownerId && b.employees.includes(b.ownerId)) { b.employees = b.employees.filter(id => id !== b.ownerId); fixed.push(`${b.name} : le propriétaire n'est plus compté parmi ses ouvriers`); }
  }
  const p = state.characters[state.playerId];
  if (p && p.unpaidWages > 0 && p.employerId && state.businesses[p.employerId]?.ownerId === p.id) { p.unpaidWages = 0; fixed.push('salaires « impayés » envers soi-même effacés'); }
  return fixed;
}

/** Restant dû à partir duquel un défaut coûte au débiteur son affaire (saisie de l'établissement). */
export const SEIZE_BUSINESS_MIN = 30;

/**
 * Encaisse jusqu'à `amount` sur un prêt, comme une échéance : bourse du débiteur, puis caisse de son affaire,
 * versées au prêteur (story 013, « exiger son dû »). Le prêt est soldé s'il ne reste rien. Renvoie la somme versée.
 */
export function collectDebt(state: GameState, loan: Loan, amount = loan.remaining): number {
  if (loan.status !== 'active') return 0;
  const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
  const paid = payFrom(state, borrower, lender, Math.min(amount, loan.remaining));
  loan.remaining -= paid;
  if (loan.remaining <= 0) { loan.remaining = 0; closeRepaid(state, loan); }
  return paid;
}

/** Ce que le débiteur pourrait céder en nature (sur lui, puis dans son affaire), au prix de référence. */
export function inKindValue(state: GameState, loan: Loan): number {
  const borrower = state.characters[loan.borrowerId];
  let v = 0;
  const stocks = [borrower.inventory, ...ownedBusinesses(state, borrower).filter(b => b.kind !== 'manor').map(b => b.stock)];
  for (const inv of stocks) for (const it of ITEM_IDS) v += qty(inv, it) * (referencePrice(state, it) ?? ITEMS[it].base);
  return Math.min(v, loan.remaining);
}

/**
 * Paiement en nature (story 013) : le débiteur cède ses marchandises, sur lui puis dans son affaire, au prix de
 * référence, jusqu'à couvrir le restant dû. Le prêteur les range dans son établissement s'il en a un. Renvoie la
 * valeur cédée et la liste lisible des biens.
 */
export function collectInKind(state: GameState, loan: Loan): { value: number; goods: string[] } {
  if (loan.status !== 'active') return { value: 0, goods: [] };
  const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
  const shop = ownedBusinesses(state, lender).find(b => b.kind !== 'manor');
  const to = shop ? P.b(shop.id) : P.c(lender.id);
  const got: Partial<Record<ItemId, number>> = {};
  let value = 0;
  const sources: [Party, Inventory][] = [[P.c(borrower.id), borrower.inventory], ...ownedBusinesses(state, borrower).filter(b => b.kind !== 'manor').map(b => [P.b(b.id), b.stock] as [Party, Inventory])];
  for (const [from, inv] of sources) {
    for (const it of ITEM_IDS) {
      if (loan.remaining <= 0) break;
      const price = referencePrice(state, it) ?? ITEMS[it].base;
      const n = Math.min(qty(inv, it), Math.ceil(loan.remaining / price));
      if (n > 0 && transferItem(state, from, to, it, n)) {
        const v = Math.min(loan.remaining, n * price);
        loan.remaining -= v; value += v;
        got[it] = (got[it] ?? 0) + n;
      }
    }
  }
  if (loan.remaining <= 0) { loan.remaining = 0; closeRepaid(state, loan); }
  const goods = (Object.entries(got) as [ItemId, number][]).map(([it, n]) => `${n} ${n > 1 ? ITEMS[it].plural : ITEMS[it].name}`);
  return { value, goods };
}

/** Échéances du jour : appelé une fois par jour. */
export function processLoans(state: GameState): void {
  const day = toDate(state.time).day;
  cleanSelfDealings(state);
  for (const loan of state.loans) {
    if (loan.status !== 'active' || loan.nextDueDay > day) continue;
    const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
    if (!lender.alive) {
      // Créance éteinte avec le créancier (pas encore de succession familiale)
      loan.status = 'repaid';
      continue;
    }
    if (!borrower.alive) { defaultLoan(state, loan, 'le débiteur est mort'); continue; }
    const due = Math.min(loan.installment, loan.remaining);
    const paid = payFrom(state, borrower, lender, due);
    loan.remaining -= paid;
    if (loan.remaining <= 0) { loan.remaining = 0; closeRepaid(state, loan); continue; }
    if (paid * 2 < due) {
      loan.missed += 1;
      modifyRelation(state, lender.id, borrower.id, -4, -12);
      logEvent(state, {
        type: 'loan', actorId: borrower.id, targetId: lender.id, importance: 2,
        text: voix(borrower, lender, `Tu ne peux verser que ${paid} d sur les ${due} d dus à ${fullName(lender)}.`, `${fullName(borrower)} ne peut te verser que ${paid} d sur les ${due} d dus.`,
          `${fullName(borrower)} ne peut verser que ${paid} d sur les ${due} d dus à ${fullName(lender)}.`),
        // (une échéance payée à moitié au moins n'est pas comptée comme manquée)
        witnesses: [lender.id, borrower.id], data: { loan: loan.id, missed: loan.missed },
      });
    }
    loan.nextDueDay += 7;
    if (loan.missed >= 2 || (day >= loan.finalDueDay + 7 && loan.remaining > 0)) defaultLoan(state, loan, 'échéances impayées');
  }
  // Archives : on ne garde qu'un historique raisonnable
  if (state.loans.length > 80) state.loans = state.loans.filter((l, i) => l.status === 'active' || i >= state.loans.length - 60);
}

/** Valeur de reprise d'une entreprise : caisse + stocks + fonds de commerce. */
export function businessValue(state: GameState, b: Business): number {
  let v = b.treasury + 150;
  for (const it of ITEM_IDS) v += qty(b.stock, it) * (referencePrice(state, it) ?? ITEMS[it].base);
  return Math.round(v);
}

/** Défaut : le créancier saisit l'argent, les biens, puis l'entreprise du débiteur. */
export function defaultLoan(state: GameState, loan: Loan, why: string): void {
  const borrower = state.characters[loan.borrowerId], lender = state.characters[loan.lenderId];
  loan.status = 'defaulted';
  const seized: string[] = [];
  if (borrower.alive) {
    const cash = Math.min(borrower.money, loan.remaining);
    if (cash > 0 && transferMoney(state, P.c(borrower.id), P.c(lender.id), cash)) { loan.remaining -= cash; seized.push(`${cash} d`); }
    for (const it of ITEM_IDS) {
      if (loan.remaining <= 0) break;
      const price = referencePrice(state, it) ?? ITEMS[it].base;
      const n = Math.min(qty(borrower.inventory, it), Math.ceil(loan.remaining / price));
      if (n > 0 && transferItem(state, P.c(borrower.id), P.c(lender.id), it, n)) {
        loan.remaining = Math.max(0, loan.remaining - n * price);
        seized.push(`${n} ${n > 1 ? ITEMS[it].plural : ITEMS[it].name}`);
      }
    }
  }
  const ev = logEvent(state, {
    type: 'default', actorId: borrower.id, targetId: lender.id, locationId: borrower.locationId, importance: 3,
    text: `${voix(borrower, lender, `Tu fais défaut sur ta dette envers ${fullName(lender)}`, `${fullName(borrower)} fait défaut sur sa dette envers toi`, `${fullName(borrower)} fait défaut sur sa dette envers ${fullName(lender)}`)} (${why}).${seized.length ? ` Saisie : ${seized.join(', ')}.` : ''}`,
    witnesses: [lender.id, borrower.id, ...charactersAt(state, borrower.locationId).map(c => c.id)],
    data: { loan: loan.id },
  });
  // Avant l'affaire elle-même, sa marchandise (phase 15) : une petite dette ne coûte pas une halle pleine.
  // Le créancier range ce qu'il saisit dans son propre établissement s'il en a un, sinon il l'emporte.
  if (borrower.alive && loan.remaining > 0) {
    const shop = ownedBusinesses(state, lender)[0];
    const to = shop ? P.b(shop.id) : P.c(lender.id);
    for (const b of ownedBusinesses(state, borrower)) {
      if (b.kind === 'manor') continue;
      const taken: string[] = [];
      for (const it of ITEM_IDS) {
        if (loan.remaining <= 0) break;
        const price = referencePrice(state, it) ?? ITEMS[it].base;
        const n = Math.min(qty(b.stock, it), Math.ceil(loan.remaining / price));
        if (n > 0 && transferItem(state, P.b(b.id), to, it, n)) {
          loan.remaining = Math.max(0, loan.remaining - n * price);
          taken.push(`${n} ${n > 1 ? ITEMS[it].plural : ITEMS[it].name}`);
        }
      }
      if (taken.length) logEvent(state, {
        type: 'seizure', actorId: lender.id, targetId: borrower.id, businessId: b.id, locationId: b.locationId, importance: 2,
        text: voix(borrower, lender, `${fullName(lender)} saisit ${aLieu(b.name)} ${taken.join(', ')} pour couvrir ta dette.`, `Tu saisis ${aLieu(b.name)} ${taken.join(', ')} pour couvrir la dette ${de(fullName(borrower))}.`,
          `${fullName(lender)} saisit ${aLieu(b.name)} ${taken.join(', ')} pour couvrir la dette ${de(fullName(borrower))}.`),
        witnesses: [lender.id, borrower.id, ...b.employees], causeIds: [ev.id],
      });
      if (loan.remaining <= 0) break;
    }
  }
  // Saisie de l'entreprise si la dette reste importante
  const biz = borrower.alive ? ownedBusinesses(state, borrower)[0] : undefined;
  if (biz && loan.remaining >= SEIZE_BUSINESS_MIN && biz.kind !== 'manor') {
    transferBusiness(state, biz, lender, borrower);
    logEvent(state, {
      type: 'seizure', actorId: lender.id, targetId: borrower.id, businessId: biz.id, locationId: biz.locationId, importance: 3,
      text: voix(borrower, lender, `${fullName(lender)} saisit ${leLieu(biz.name)} pour couvrir ta dette.`, `Tu saisis ${leLieu(biz.name)} pour couvrir la dette ${de(fullName(borrower))}.`,
        `${fullName(lender)} saisit ${leLieu(biz.name)} pour couvrir la dette ${de(fullName(borrower))}.`),
      witnesses: [...new Set([lender.id, borrower.id, ...biz.employees, ...charactersAt(state, biz.locationId).map(c => c.id)])],
      causeIds: [ev.id],
    });
    loan.remaining = 0;
  }
  modifyRelation(state, lender.id, borrower.id, -15, -40);
  if (borrower.alive) {
    modifyRelation(state, borrower.id, lender.id, -40, -20);
    considerVengeance(state, borrower, lender.id);
  }
}

/** Change le propriétaire d'une entreprise ; l'ancien reste comme ouvrier s'il y a de la place. */
export function transferBusiness(state: GameState, b: Business, newOwner: Character, oldOwner?: Character): void {
  // (un acquéreur employé ailleurs y reste : il devient propriétaire absent)
  if (b.employees.includes(newOwner.id)) {
    b.employees = b.employees.filter(id => id !== newOwner.id);
    if (newOwner.employerId === b.id) newOwner.employerId = undefined;
  }
  // un contrat de travail du nouveau propriétaire dans cette affaire prend fin : on ne s'emploie pas soi-même
  for (const k of state.contracts ?? []) if (k.status === 'active' && k.workerId === newOwner.id && k.businessId === b.id) { k.status = 'ended'; k.endReason = 'devient propriétaire'; }
  b.ownerId = newOwner.id;
  if (newOwner.isPlayer) b.books = undefined; // nouveaux comptes
  if (!newOwner.employerId) newOwner.employerId = b.id; // un propriétaire déjà employé ailleurs devient rentier
  // sans autre emploi, il tient lui-même l'affaire et en prend le métier (phase 15) : un repreneur de halle
  // devient marchand et part sur les routes, au lieu de laisser dormir la marchandise
  if (!newOwner.isPlayer && newOwner.employerId === b.id && b.kind !== 'manor' && newOwner.profession !== 'seigneur' && newOwner.profession !== 'soldat') newOwner.profession = PROFESSION_BY_BUSINESS[b.kind];
  if (!newOwner.isPlayer) newOwner.ambition = { kind: 'faire_fortune', since: state.time };
  // un ancien propriétaire salarié ailleurs garde ce travail-là (sinon fiche et registre du patron divergent)
  if (oldOwner && oldOwner.alive && (!oldOwner.employerId || oldOwner.employerId === b.id)) {
    oldOwner.employerId = undefined;
    oldOwner.profession = 'sans_emploi';
    oldOwner.goal = { kind: 'trouver_emploi' };
    if (!oldOwner.isPlayer && b.employees.length < b.maxWorkers && getRelation(state, newOwner.id, oldOwner.id).affinity > -40) {
      b.employees.push(oldOwner.id);
      oldOwner.employerId = b.id;
      oldOwner.profession = PROFESSION_BY_BUSINESS[b.kind];
      oldOwner.goal = { kind: 'epargner' };
    }
  }
  b.lastStaffChangeDay = toDate(state.time).day;
}

/** Un ressentiment profond peut devenir une vengeance chez les tempéraments concernés. */
export function considerVengeance(state: GameState, c: Character, targetId: string): void {
  if (c.isPlayer || c.ambition.kind === 'vengeance') return;
  const r = getRelation(state, c.id, targetId);
  const prone = hasTrait(c, 'rancunier') || hasTrait(c, 'colerique') || hasTrait(c, 'malhonnete');
  if (r.affinity <= -55 && prone) {
    c.ambition = { kind: 'vengeance', targetId, since: state.time, count: 0 };
    logEvent(state, {
      type: 'rivalry', actorId: c.id, targetId, importance: 2,
      text: `${fullName(c)} jure de faire payer ${fullName(state.characters[targetId])}.`,
      witnesses: charactersAt(state, c.locationId).map(x => x.id),
    });
  }
}

/** Les PNJ cherchent un prêteur quand leur affaire ne peut plus payer ses ouvriers. */
export function npcBorrowing(state: GameState): void {
  for (const owner of npcs(state)) {
    if (activeLoans(state, { borrowerId: owner.id }).length) continue;
    // un marchand dont la caravane est en route n'est pas à court : son argent voyage avec la marchandise (phase 15)
    if (state.caravans.some(cv => cv.status !== 'arrived' && cv.merchantId === owner.id && !cv.ownerId)) continue;
    for (const b of ownedBusinesses(state, owner)) {
      const weekWages = b.wage * 8 * Math.max(1, b.employees.length) * 5;
      if (b.treasury >= b.wage * 8 * Math.max(1, b.employees.length) || owner.money >= 50) continue;
      if (hasTrait(owner, 'prudent') && b.treasury > 0) continue;
      const amount = Math.max(40, Math.min(200, weekWages - b.treasury));
      const lenders = npcs(state).filter(l => l.id !== owner.id).sort((a, z) => z.money - a.money || (a.id < z.id ? -1 : 1));
      let lender: Character | undefined, terms: LoanTerms | undefined;
      for (const l of lenders) {
        const t = loanTerms(state, l, owner, amount);
        if (t.ok) { lender = l; terms = t; break; }
      }
      // le comptoir du joueur (story 033), s'il n'est pas plus cher, ou si personne d'autre ne prête
      const bank = bankOffer(state, owner, amount, terms);
      if (bank) { lender = state.characters[state.playerId]; terms = bank; }
      if (lender && terms) {
        const loan = createLoan(state, lender, owner, terms, `pour renflouer ${leLieu(b.name)}`);
        if (loan) {
          if (bank) bankRecord(state, loan);
          transferMoney(state, P.c(owner.id), P.b(b.id), Math.min(owner.money, terms.amount));
        }
      }
    }
  }
}

/** Petit prêt d'un ami à un affamé sans le sou (avant de mendier). */
export function friendlyLoan(state: GameState, c: Character): Loan | undefined {
  const friends = Object.entries(c.relations)
    .filter(([id, r]) => r.affinity >= 10 && state.characters[id]?.alive && !state.characters[id].isPlayer)
    .map(([id]) => state.characters[id])
    .sort((a, z) => z.money - a.money || (a.id < z.id ? -1 : 1));
  for (const f of friends) {
    const t = loanTerms(state, f, c, 20);
    if (t.ok) return createLoan(state, f, c, t, 'pour manger');
  }
  return undefined;
}

export function businessInTrouble(b: Business): boolean {
  return b.treasury < reserveFor(b) / 2;
}
