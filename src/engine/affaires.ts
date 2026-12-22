// ─────────────────────────────────────────────────────────────
// Affaires en cartes de décision (story 013, fiche design/gdd/quetes-en-cartes.md).
// Une affaire naît d'un fait du moteur, avance par étapes, et chaque étape se joue sur une carte
// à 2 ou 3 choix. Chaque choix agit par le moteur (argent, objets, prêts, relations) : rien n'est créé.
// « La dette » (story 013) : un habitant manque sa première échéance envers un autre. Les petites affaires
// (story 016, moments.ts) tiennent sur une seule carte ; elles naissent ici, après La dette.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { markChoice } from './echos';
import { collectDebt, collectInKind, inKindValue, recordIOU, SEIZE_BUSINESS_MIN } from './finance';
import { finish, guard } from './kernel';
import { chance } from './rng';
import { localReputation, modifyRelation, REP_GOOD } from './social';
import { MIN_PER_DAY, START_OFFSET_MIN, formatDuration, toDate } from './time';
import type { ActionResult, Affair, Character, GameState, Loan } from './types';
import { charactersAt, de, fullName, hasTrait, newId, player, settlementIdOf } from './util';
import { ouLieu } from './grammaire';
import { choosePlot, pendingPlotCard, PLOT_CARD, plotJournal, setPlotLater } from './complots';
import { advanceMoment, bornMoment, bornThisWeek, byDay, chooseMoment, dayName, followThreats, momentCard, momentJournal, MOMENTS } from './moments';

/** Réglages des affaires : valeurs de départ de la fiche, mesurées par simulation (story 013). */
export const AFFAIRS = {
  /** Affaires acceptées et pas encore dénouées, au plus. */
  maxActive: 3,
  /** Offres en attente de réponse, au plus. */
  maxOffers: 2,
  /** Un donneur refusé ne revient pas avant ce nombre de jours. */
  refusalCooldownDays: 14,
  /** Part du joueur sur ce qu'il rapporte au créancier (mandat). */
  debtShare: 0.2,
  /** Prix de rachat d'une créance, en part du restant dû. */
  buyoutRate: 0.5,
  /** Délai accordé au débiteur, en jours. */
  delayDays: 14,
  /** Probabilité qu'un débiteur colérique envoie promener celui qui exige. */
  angryRefusal: 0.4,
  /** « Vivre une semaine » s'arrête quand l'échéance d'une affaire acceptée tombe dans moins de ce nombre d'heures
   *  (la veille au matin : l'échéance tombe à minuit). Playtest du 18/12/2026, C4 ; règle 8 de la fiche, v1.7. */
  warnHours: 18,
  /** Une affaire close reste au Journal ce nombre de jours. */
  keepDoneDays: 28,
  /** Temps passé (minutes) : écouter une offre, exiger, compter des marchandises, accorder un délai. */
  minutes: { offer: 5, demand: 20, inKind: 40, delay: 15 },
} as const;

/** Une carte de décision : ce que l'interface affiche, et les choix à passer à `chooseAffair`. */
export interface DecisionCard {
  affairId: string;
  kicker: string;
  title: string;
  text: string;
  options: { id: string; label: string; detail?: string; disabled?: string }[];
}

const ok = (message: string, minutes: number): ActionResult => ({ ok: true, message, minutes });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
const today = (state: GameState): number => toDate(state.time).day;
const il = (c: Character) => (c.sex === 'F' ? 'elle' : 'il');
const Il = (c: Character) => (c.sex === 'F' ? 'Elle' : 'Il');
/** « s’il », mais « si elle » : « si » ne s’élide que devant « il ». */
const si = (c: Character) => (c.sex === 'F' ? 'si elle' : 's’il');
const e = (c: Character) => (c.sex === 'F' ? 'e' : '');

export function affairsOf(state: GameState): Affair[] { return (state.affairs ?? []).filter(a => a.playerId === state.playerId); }
/** Les affaires acceptées et pas encore dénouées. */
export function activeAffairs(state: GameState): Affair[] { return affairsOf(state).filter(a => a.step === 'recouvrer' || a.step === 'attente'); }
const loanOf = (state: GameState, a: Affair): Loan | undefined => state.loans.find(l => l.id === a.loanId);

// ── Naissance et échéances (une fois par jour, après les prêts) ─────────────

/** Le créancier vient-il trouver le joueur ? Il ne lui est pas hostile, et le connaît ou a entendu son nom. */
function willAsk(state: GameState, giver: Character, p: Character, sid: string): boolean {
  const r = giver.relations[p.id];
  if (r && (r.affinity < -10 || r.trust < -15)) return false;
  if (r && r.affinity >= 0) return true;
  return localReputation(state, p.id, sid).score >= REP_GOOD;
}

/** Chaque jour : les affaires avancent avec le monde, puis une nouvelle peut naître (une par jour au plus). */
export function dailyAffairs(state: GameState): void {
  state.affairs ??= [];
  const day = today(state);
  const p = player(state);
  for (const a of state.affairs) advanceAffair(state, a, day);
  state.affairs = state.affairs.filter(a => a.step !== 'close' || day - toDate(a.outcome?.time ?? a.createdTime).day < AFFAIRS.keepDoneDays);
  // story 019 : une plainte qui a porté (le chef dénoncé est en prison) s'apprend le jour même
  followThreats(state, day);
  if (!p?.alive || state.observer || state.affairOfferDay === day) return;
  const known = new Set(state.affairs.map(a => a.loanId));
  if (affairsOf(state).filter(a => a.kind === 'dette' && a.step === 'offre').length >= AFFAIRS.maxOffers) { if (bornMoment(state, day)) state.affairOfferDay = day; return; }
  // story 017 : La dette partage le plafond des petites affaires (au plus `weeklyMax` nouvelles sur sept jours) ;
  // l'offre n'est pas perdue, elle peut naître un autre jour tant que l'échéance reste manquée
  if (bornThisWeek(state, p.id, day) >= MOMENTS.weeklyMax) { if (bornMoment(state, day)) state.affairOfferDay = day; return; }
  const busy = new Set(state.affairs.filter(a => a.step !== 'close').map(a => a.giverId));
  for (const loan of state.loans) {
    if (loan.status !== 'active' || loan.missed !== 1 || loan.nextDueDay <= day + 1 || known.has(loan.id)) continue;
    const giver = state.characters[loan.lenderId], target = state.characters[loan.borrowerId];
    if (!giver?.alive || !target?.alive || giver.isPlayer || target.isPlayer || giver.age < 16 || target.age < 16) continue;
    if (busy.has(giver.id) || (giver.jailedUntil ?? 0) > state.time) continue;
    const refused = state.affairRefusals?.[giver.id];
    if (refused !== undefined && day - refused < AFFAIRS.refusalCooldownDays) continue;
    const sid = settlementIdOf(state, giver.homeId ?? giver.locationId);
    if (!willAsk(state, giver, p, sid)) continue;
    state.affairs.push({
      id: newId(state, 'af'), kind: 'dette', giverId: giver.id, targetId: target.id, loanId: loan.id, settlementId: sid,
      playerId: p.id, step: 'offre', deadline: dayStart(loan.nextDueDay), createdTime: state.time, choices: [],
    });
    state.affairOfferDay = day;
    return;
  }
  // story 016 : sans dette à proposer aujourd'hui, peut-être une petite affaire
  if (bornMoment(state, day)) state.affairOfferDay = day;
}

function close(a: Affair): void { a.step = 'close'; a.later = undefined; }
function conclude(state: GameState, a: Affair, okFor: boolean, text: string): void {
  a.step = 'fin';
  a.later = undefined;
  a.outcome = { ok: okFor, text, time: state.time };
}

function advanceAffair(state: GameState, a: Affair, day: number): void {
  if (a.step === 'close' || a.step === 'fin') return;
  if (a.kind !== 'dette') { advanceMoment(state, a); return; }
  const giver = state.characters[a.giverId], target = state.characters[a.targetId], loan = loanOf(state, a);
  // succession (story 015) : l'affaire suit l'héritier si le donneur le connaît ; une créance rachetée s'éteint
  // avec son acquéreur (règle des prêts), et une offre ne se transmet pas
  if (a.playerId !== state.playerId) {
    const heirKnown = giver?.alive && (giver.relations[state.playerId]?.affinity ?? -1) >= 0;
    if (a.step === 'offre' || a.mode === 'rachat' || !heirKnown) { close(a); return; }
    a.playerId = state.playerId;
  }
  // donneur ou cible morts, prêt disparu : l'affaire est annulée sans reproche
  if (!giver?.alive || !target?.alive || !loan) { close(a); return; }
  if (a.step === 'offre') {
    if (state.time >= a.deadline || loan.status !== 'active') close(a);
    return;
  }
  if (a.step === 'recouvrer' && state.time >= a.deadline) {
    const what = loan.status === 'defaulted'
      ? `${fullName(target)} n’a pas payé, et ${a.mode === 'rachat' ? 'tu as' : `${fullName(giver)} a`} fait saisir ce qu’${il(target)} avait.`
      : loan.status === 'repaid' ? `${fullName(target)} a fini par payer sans toi.`
      : `${fullName(target)} a versé de quoi tenir une semaine de plus.`;
    if (a.mode === 'mandat') modifyRelation(state, giver.id, state.playerId, -6, -10);
    conclude(state, a, false, `Tu n’es pas allé${e(player(state))} trouver ${target.firstName} à temps. ${what}${a.mode === 'mandat' ? ` ${giver.firstName} comptait sur toi.` : ''}`);
    return;
  }
  if (a.step === 'attente' && day >= (a.delayDueDay ?? 0)) {
    const kept = loan.status === 'repaid' || (loan.status === 'active' && loan.missed === 0);
    const creditor = a.mode === 'rachat' ? 'toi' : giver.firstName;
    if (kept) {
      modifyRelation(state, target.id, state.playerId, 6, 8);
      const paidWhat = loan.status === 'repaid' ? 'ce qu’' + il(target) + ' devait' : 'son échéance';
      conclude(state, a, true, `${fullName(target)} a tenu parole : ${a.mode === 'rachat' ? `${il(target)} t’a payé ${paidWhat}` : `${il(target)} a payé ${paidWhat} à ${creditor}`}. ${Il(target)} n’oublie pas les deux semaines que tu lui as données.`);
      chronicle(state, `${fullName(player(state))} accorde un délai à ${fullName(target)}, qui tient parole.`);
    } else {
      conclude(state, a, false, `${fullName(target)} n’a pas pu payer, même avec le délai. ${loan.status === 'defaulted' ? `${a.mode === 'rachat' ? 'Tu as' : `${giver.firstName} a`} fait saisir ce qu’${il(target)} avait.` : ''}`.trim());
    }
  }
}

// ── Cartes ───────────────────────────────────────────────────

/** Le joueur peut-il recevoir une carte maintenant (ni en route, ni endormi, ni en pleine rencontre) ? */
function free(state: GameState, p: Character): boolean {
  if (!p.alive || state.gameOver || state.encounter || state.pendingSuccession) return false;
  if (p.activity.kind === 'travel' || p.activity.kind === 'sleep' || p.activity.kind === 'jailed') return false;
  return state.locations[p.locationId]?.kind !== 'road';
}

/** La carte d'une affaire, si elle attend quelque chose du joueur (sans tenir compte du lieu). */
export function affairCard(state: GameState, a: Affair): DecisionCard | undefined {
  if (a.kind !== 'dette') return momentCard(state, a);
  const giver = state.characters[a.giverId], target = state.characters[a.targetId], loan = loanOf(state, a);
  const p = player(state);
  if (!giver || !target) return undefined;
  const kicker = 'Une affaire · La dette';
  if (a.step === 'fin') return { affairId: a.id, kicker, title: 'Ce qu’il est advenu', text: a.outcome?.text ?? '', options: [{ id: 'lu', label: 'Compris' }] };
  if (!loan) return undefined;
  if (a.step === 'offre') {
    const price = Math.ceil(loan.remaining * AFFAIRS.buyoutRate);
    const share = Math.round(loan.remaining * AFFAIRS.debtShare);
    const tooBig = loan.remaining >= SEIZE_BUSINESS_MIN ? `Dette trop lourde : un défaut coûterait son affaire à ${target.firstName}.` : undefined;
    return {
      affairId: a.id, kicker, title: `La dette ${de(target.firstName)}`,
      text: `${fullName(giver)} vient te trouver. ${fullName(target)} lui doit ${loan.remaining} d et n’a pas payé son échéance. « Toi, on t’écoute. Va lui parler, il y aura quelque chose pour toi. » Prochaine échéance ${dayName(state, loan.nextDueDay)} : ${si(target)} manque encore, ce sera la saisie.`,
      options: [
        { id: 'mandat', label: 'Aller réclamer son dû', detail: `Ta part : ${Math.round(AFFAIRS.debtShare * 100)} % de ce que tu rapportes (${share} d si tout est payé).` },
        { id: 'rachat', label: `Racheter la créance (${price} d)`, detail: `Ce que paiera ${target.firstName} sera pour toi, en entier.`, disabled: tooBig ?? (p.money < price ? `Il te faut ${price} d.` : undefined) },
        { id: 'refuser', label: 'Refuser', detail: `${giver.firstName} s’adressera à d’autres.` },
      ],
    };
  }
  if (a.step === 'recouvrer') {
    const to = a.mode === 'rachat' ? 'à toi' : `à ${giver.firstName}`;
    const kind = inKindValue(state, loan);
    return {
      affairId: a.id, kicker, title: `Face à ${target.firstName}`,
      text: `${fullName(target)} doit encore ${loan.remaining} d ${to}. ${Il(target)} te voit venir et devine pourquoi.`,
      options: [
        { id: 'exiger', label: 'Exiger son dû, haut et fort', detail: `Sa bourse, puis sa caisse. Les témoins s’en souviendront, et ${il(target)} peut mal le prendre.` },
        { id: 'nature', label: 'Prendre en marchandises', detail: 'Au prix du marché, sur ce qu’' + il(target) + ' a.', disabled: kind <= 0 ? `${Il(target)} n’a rien à céder.` : undefined },
        { id: 'delai', label: `Lui accorder ${AFFAIRS.delayDays} jours`, detail: a.mode === 'rachat' ? `Tu attends ; ${il(target)} s’en souviendra.` : `${giver.firstName} attendait son argent.` },
      ],
    };
  }
  return undefined;
}

/** La carte à montrer maintenant, s'il y en a une : dénouements d'abord, puis la cible devant toi, puis les offres. */
export function pendingAffairCard(state: GameState): DecisionCard | undefined {
  const p = player(state);
  if (!p || !free(state, p)) return undefined;
  const court = pendingPlotCard(state); // story 039 : les complots de la cour passent avant les affaires du village
  if (court) return court;
  const mine = affairsOf(state).filter(a => !a.later);
  const fin = mine.find(a => a.step === 'fin');
  if (fin) return affairCard(state, fin);
  const face = mine.find(a => a.step === 'recouvrer' && state.characters[a.targetId]?.locationId === p.locationId);
  if (face) return affairCard(state, face);
  const sid = settlementIdOf(state, p.locationId);
  const offers = mine.filter(a => a.step === 'offre' && a.settlementId === sid && (a.showFrom ?? 0) <= state.time)
    .sort((x, y) => (x.kind === 'dette' ? 0 : 1) - (y.kind === 'dette' ? 0 : 1));
  for (const offer of offers) { const c = affairCard(state, offer); if (c) return c; }
  return undefined;
}

/** Une carte qui demande une vraie décision (pas un simple dénouement) attend le joueur : le pilote s'arrête (story 015). */
export function affairDecisionWaiting(state: GameState): boolean {
  const c = pendingAffairCard(state);
  return !!c && !c.options.some(o => o.id === 'lu');
}

/**
 * L'échéance d'une affaire acceptée approche et le joueur n'a pas encore été prévenu : le pilote automatique
 * s'arrête une fois, la veille (playtest du 18/12/2026, C4). Renvoie le message à afficher et marque l'affaire
 * comme prévenue ; relancer « Vivre une semaine » laisse alors filer, et l'affaire échoue comme avant.
 */
export function warnAffairDue(state: GameState): string | undefined {
  const p = player(state);
  if (!p?.alive) return undefined;
  const a = affairsOf(state).find(x => x.kind === 'dette' && x.step === 'recouvrer' && !x.warned
    && x.deadline > state.time && x.deadline - state.time <= AFFAIRS.warnHours * 60);
  if (!a) return undefined;
  a.warned = true;
  const target = state.characters[a.targetId];
  if (!target) return undefined;
  const title = affairJournal(state).find(j => j.id === a.id)?.title ?? `La dette de ${target.firstName}`;
  // une créance réclamée (story 016) peut tomber à toute heure : « cette nuit à minuit » seulement si c'est vrai
  const left = a.deadline - state.time;
  const when = toDate(a.deadline).hour === 0 && toDate(a.deadline).minute === 0 && left <= MIN_PER_DAY ? 'cette nuit à minuit' : `dans ${formatDuration(left)}`;
  return `L’échéance de « ${title} » tombe ${when} : va trouver ${fullName(target)}, qui est en ce moment ${ouLieu(state.locations[target.locationId])} (Requêtes → Affaires t’y mène). Le cours des jours s’arrête ; relance-le pour laisser filer.`;
}

/** Met une carte de côté (« Plus tard ») ou la rouvre (Journal → Affaires). Le délai court toujours. */
export function setAffairLater(state: GameState, affairId: string, later: boolean): void {
  if (affairId === PLOT_CARD) { setPlotLater(state, later); return; }
  const a = (state.affairs ?? []).find(x => x.id === affairId);
  if (a) a.later = later || undefined;
}

// ── Choix ────────────────────────────────────────────────────

/** Le joueur tranche une carte. */
export function chooseAffair(state: GameState, affairId: string, optionId: string): ActionResult {
  if (affairId === PLOT_CARD) return choosePlot(state, optionId);
  const a = (state.affairs ?? []).find(x => x.id === affairId);
  if (!a || a.playerId !== state.playerId) return no('Cette affaire n’est plus d’actualité.');
  if (a.step === 'fin' && optionId === 'lu') { close(a); return ok('', 0); }
  if (a.kind !== 'dette') return a.step === 'offre' ? chooseMoment(state, a, optionId) : no('Cette affaire n’est plus d’actualité.');
  const g = guard(state); if (g) return g;
  const card = affairCard(state, a);
  const opt = card?.options.find(o => o.id === optionId);
  if (!card || !opt) return no('Ce choix n’existe pas.');
  if (opt.disabled) return no(opt.disabled);
  const p = player(state);
  const giver = state.characters[a.giverId], target = state.characters[a.targetId], loan = loanOf(state, a)!;
  a.later = undefined;
  a.choices.push(opt.label);
  if (a.step === 'offre') {
    if (optionId === 'refuser') {
      (state.affairRefusals ??= {})[giver.id] = today(state);
      close(a);
      return ok(`Tu déclines. ${giver.firstName} s’adressera à d’autres.`, 0);
    }
    if (activeAffairs(state).length >= AFFAIRS.maxActive) return no(`Tu as déjà ${AFFAIRS.maxActive} affaires en cours : mène-les d’abord à leur terme.`);
    if (optionId === 'rachat') {
      const price = Math.ceil(loan.remaining * AFFAIRS.buyoutRate);
      if (!transferMoney(state, P.c(p.id), P.c(giver.id), price)) return no(`Il te faut ${price} d.`);
      loan.lenderId = p.id;
      modifyRelation(state, giver.id, p.id, 4, 4);
      logEvent(state, { type: 'loan', actorId: p.id, targetId: giver.id, importance: 2, locationId: p.locationId,
        text: `Tu rachètes à ${fullName(giver)} la créance sur ${fullName(target)} (${loan.remaining} d) pour ${price} d.`, witnesses: [giver.id] });
      a.mode = 'rachat';
    } else {
      modifyRelation(state, giver.id, p.id, 2, 2);
      a.mode = 'mandat';
    }
    a.step = 'recouvrer';
    if (a.mode === 'mandat') logEvent(state, { type: 'contract', actorId: p.id, targetId: giver.id, importance: 1, locationId: p.locationId,
      text: `Tu promets à ${fullName(giver)} d’aller réclamer à ${fullName(target)} les ${loan.remaining} d qu’${il(target)} lui doit.`, witnesses: [giver.id] });
    finish(state, p, AFFAIRS.minutes.offer);
    // dire où aller (playtest du 13 décembre, C1 : le joueur cherchait le débiteur dans trois onglets)
    const whereNow = `${Il(target)} est en ce moment ${ouLieu(state.locations[target.locationId])} ; Requêtes → Affaires t’y mène.`;
    return ok(a.mode === 'rachat'
      ? `La créance est à toi : ${fullName(target)} te doit ${loan.remaining} d. Va ${target.sex === 'F' ? 'la' : 'le'} trouver ${byDay(state, loan.nextDueDay)}. ${whereNow}`
      : `Marché conclu avec ${giver.firstName}. Va trouver ${fullName(target)} ${byDay(state, loan.nextDueDay)}. ${whereNow}`, AFFAIRS.minutes.offer);
  }
  // étape « recouvrer » : le joueur est face au débiteur
  const lender = state.characters[loan.lenderId];
  const witnesses = charactersAt(state, p.locationId).filter(c => c.id !== target.id).map(c => c.id);
  const payShare = (value: number): string => {
    if (a.mode !== 'mandat' || value <= 0) return '';
    const share = Math.round(value * AFFAIRS.debtShare);
    const cash = Math.min(share, giver.money);
    if (cash > 0) transferMoney(state, P.c(giver.id), P.c(p.id), cash);
    const owed = share > cash ? recordIOU(state, p, giver, share - cash, 'pour ta part sur une dette recouvrée') : undefined;
    modifyRelation(state, giver.id, p.id, 8, 10);
    return ` ${giver.firstName}, prévenu${e(giver)}, te fait porter ta part : ${cash} d${owed ? `, et te doit encore ${share - cash} d` : ''}.`;
  };
  if (optionId === 'exiger') {
    if (hasTrait(target, 'colerique') && chance(state, AFFAIRS.angryRefusal)) {
      modifyRelation(state, target.id, p.id, -12, -6);
      logEvent(state, { type: 'argument', actorId: target.id, targetId: p.id, importance: 2, locationId: p.locationId,
        text: `${fullName(target)} t’envoie promener devant tout le monde : tu venais réclamer une dette.`, witnesses });
      conclude(state, a, false, `${fullName(target)} t’envoie promener devant tout le monde et ne lâche pas un denier. ${a.mode === 'rachat' ? 'La créance reste à toi : l’échéance dira le reste.' : `${giver.firstName} devra s’en remettre à l’échéance.`}`);
      markChoice(state, a, optionId); // story 017 : le débiteur s'en souviendra
      finish(state, p, AFFAIRS.minutes.demand);
      return ok(`${target.firstName} t’envoie promener.`, AFFAIRS.minutes.demand);
    }
    const before = loan.remaining;
    const paid = collectDebt(state, loan);
    modifyRelation(state, target.id, p.id, -15, -8);
    for (const w of witnesses) if (w !== lender.id) modifyRelation(state, w, p.id, -2, 0);
    logEvent(state, { type: 'loan', actorId: p.id, targetId: target.id, importance: 2, locationId: p.locationId,
      text: `Tu réclames haut et fort à ${fullName(target)} ce qu’${il(target)} ${loan.lenderId === p.id ? 'te doit' : `doit à ${fullName(lender)}`} : ${paid} d.`, witnesses });
    const rest = before - paid;
    const shareText = payShare(paid);
    const text = paid === 0
      ? `${fullName(target)} vide ses poches devant toi : rien. ${Il(target)} t’en veut d’avoir été humilié${e(target)} pour rien.`
      : `${fullName(target)} paie ${paid} d${rest > 0 ? ` et doit encore ${rest} d` : ', tout ce qu’' + il(target) + ' devait'}.${shareText} ${Il(target)} ne te salue plus.`;
    conclude(state, a, paid > 0, text);
    markChoice(state, a, optionId);
    if (paid >= 30) chronicle(state, `${fullName(p)} fait payer à ${fullName(target)} une dette de ${paid} d.`);
    finish(state, p, AFFAIRS.minutes.demand);
    return ok(paid ? `${target.firstName} paie ${paid} d.` : `${target.firstName} n’a rien.`, AFFAIRS.minutes.demand);
  }
  if (optionId === 'nature') {
    const { value, goods } = collectInKind(state, loan);
    modifyRelation(state, target.id, p.id, -6, -2);
    const shareText = payShare(value);
    logEvent(state, { type: 'loan', actorId: p.id, targetId: target.id, importance: 2, locationId: p.locationId,
      text: `${fullName(target)} cède ${goods.join(', ')} pour sa dette envers ${loan.lenderId === p.id ? 'toi' : fullName(lender)}.`, witnesses });
    conclude(state, a, value > 0, `${fullName(target)} cède ${goods.join(', ')}, pour ${value} d${loan.remaining > 0 ? ` ; ${il(target)} doit encore ${loan.remaining} d` : ''}.${shareText}`);
    markChoice(state, a, optionId);
    finish(state, p, AFFAIRS.minutes.inKind);
    return ok(`${target.firstName} cède ${goods.join(', ')}.`, AFFAIRS.minutes.inKind);
  }
  if (optionId === 'delai') {
    loan.nextDueDay += AFFAIRS.delayDays;
    loan.finalDueDay += AFFAIRS.delayDays;
    loan.missed = 0;
    a.delayDueDay = loan.nextDueDay;
    a.step = 'attente';
    modifyRelation(state, target.id, p.id, 10, 8);
    if (a.mode === 'mandat') modifyRelation(state, giver.id, p.id, -4, -4);
    logEvent(state, { type: 'loan', actorId: p.id, targetId: target.id, importance: 1, locationId: p.locationId,
      text: `Tu accordes ${AFFAIRS.delayDays} jours à ${fullName(target)} pour sa dette.`, witnesses });
    markChoice(state, a, optionId);
    finish(state, p, AFFAIRS.minutes.delay);
    return ok(`Tu accordes ${AFFAIRS.delayDays} jours à ${target.firstName}. ${Il(target)} te remercie, les yeux baissés.`, AFFAIRS.minutes.delay);
  }
  return no('Ce choix n’existe pas.');
}

// ── Journal ──────────────────────────────────────────────────

/** Une ligne de Journal par affaire : où elle en est, ce qu'il faut faire, et où. */
export function affairJournal(state: GameState): { id: string; title: string; status: string; hint?: string; done: boolean; later?: boolean; goId?: string }[] {
  const rows = affairsOf(state).slice().reverse().map(a => {
    if (a.kind !== 'dette') return { id: a.id, ...momentJournal(state, a) };
    const giver = state.characters[a.giverId], target = state.characters[a.targetId], loan = loanOf(state, a);
    // une créance du joueur (story 016) : c'est lui le créancier
    const own = a.giverId === a.playerId;
    const title = own ? `Ce que te doit ${target?.firstName ?? '…'}` : `La dette de ${target?.firstName ?? '…'} (${giver?.firstName ?? '…'})`;
    const by = loan ? byDay(state, toDate(a.deadline).day) : '';
    switch (a.step) {
      case 'offre': return { id: a.id, title, status: `${giver.firstName} attend ta réponse`, hint: `Réponds-lui à ${state.settlements[a.settlementId].name}, ${by}.`, done: false, later: a.later, goId: giver.id };
      case 'recouvrer': return { id: a.id, title, status: own ? 'Ta créance : à recouvrer' : a.mode === 'rachat' ? 'Créance rachetée : à recouvrer' : 'À recouvrer pour ' + giver.firstName,
        hint: `Va trouver ${fullName(target)}, ${by}. ${Il(target)} est en ce moment ${ouLieu(state.locations[target.locationId])}.`, done: false, later: a.later, goId: target.id };
      case 'attente': return { id: a.id, title, status: `Délai accordé : on saura ${dayName(state, a.delayDueDay ?? 0)} si ${target.firstName} paie`, done: false };
      case 'fin': return { id: a.id, title, status: 'Dénouement à lire', hint: a.outcome?.text, done: false, later: a.later };
      default: return { id: a.id, title, status: a.outcome ? (a.outcome.ok ? 'Réussie' : 'Manquée') : 'Close', hint: a.outcome?.text, done: true };
    }
  });
  return [...plotJournal(state), ...rows];
}
