// ─────────────────────────────────────────────────────────────
// L'échevinage (story 032) : dans chaque localité, les notables (patrons d'un atelier ou d'un commerce, maîtres d'une
// guilde) élisent trois échevins, dont le premier est maire. L'échevinage naît quand le joueur le brigue ; ensuite
// l'élection revient chaque année. Le joueur fait campagne en recevant les notables ; maire, il distribue le pain,
// paie la corvée des chemins, sur la caisse de l'intendance tant qu'elle garde sa réserve, sinon de sa poche.
// (Une supplique au seigneur, essayée puis mesurée, appauvrissait les maisons nobles : retirée, voir la fiche.)
// Fiche : design/gdd/echevinage.md.
// ─────────────────────────────────────────────────────────────
import { askPrice, P, transferItem, transferMoney } from './economy';
import { logEvent } from './events';
import { finish, guard } from './kernel';
import { getRelation, modifyRelation } from './social';
import { toDate, DAYS_PER_YEAR } from './time';
import type { ActionResult, Business, Character, Council, GameState, Settlement } from './types';
import { businessesIn, fullName, manorOf, player, residents, settlementIdOf } from './util';

/** Réglages de l'échevinage. */
export const ECHEVINAGE = {
  /** Sièges d'échevins (le premier est maire), âge minimum d'un notable, durée du mandat, délai avant la première élection. */
  seats: 3, minAge: 18, termDays: DAYS_PER_YEAR, firstDelayDays: 7,
  /** Banquet des notables : prix par convive (à l'auberge), estime gagnée, durée, heures. */
  banquetPerGuest: 3, banquetAffinity: 4, banquetMinutes: 120, banquetFrom: 17, banquetTo: 22,
  /** Gages hebdomadaires du maire, versés si la caisse de l'intendance garde au moins payReserve (le seuil du tribut). */
  mayorPay: 5, payReserve: 300,
  /** L'intendance ne paie le pain et la corvée du maire que sur ce qu'elle a au-delà de townReserve (au-delà, elle verse
   *  un tribut au seigneur) ; en dessous, sa caisse sert à la soupe et aux gardes, et le maire paie de sa poche. */
  townReserve: 300,
  /** Distribution de pain : au plus breadPeople habitants de moins de breadPoor d, breadLoaves miches chacun. */
  breadPeople: 6, breadLoaves: 2, breadPoor: 15, breadHunger: 30, breadAffinity: 3, breadAbundance: 2,
  /** Corvée payée : au plus corveeWorkers habitants sans emploi, corveePay d chacun, chemins + corveeInfra chacun. */
  corveeWorkers: 6, corveePay: 2, corveeInfra: 2, corveeAffinity: 2, corveeEnergy: 10,
  /** Heures où le maire agit sur la place. */
  officeFrom: 7, officeTo: 19,
} as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** La localité où le joueur habite. */
function homeOf(state: GameState, c: Character): Settlement { return state.settlements[settlementIdOf(state, c.homeId)]; }

/** Un notable d'une localité : adulte qui y habite et y tient un atelier ou un commerce, ou maître d'une guilde. */
export function isNotable(state: GameState, c: Character, sid: string): boolean {
  if (!c?.alive || c.age < ECHEVINAGE.minAge || settlementIdOf(state, c.homeId) !== sid) return false;
  if (businessesIn(state, sid).some(b => b.ownerId === c.id && b.kind !== 'manor')) return true;
  return state.orgOrder.some(id => { const o = state.orgs[id]; return o.kind === 'guild' && !o.dissolved && (o.roles[c.id] === 'chef' || o.roles[c.id] === 'conseiller'); });
}

/** Les notables d'une localité (joueur compris s'il en est un). */
export function notablesOf(state: GameState, sid: string): Character[] {
  const p = player(state);
  return [...residents(state, sid), p].filter((c, i, a) => a.indexOf(c) === i && isNotable(state, c, sid));
}

/** L'échevinage d'une localité, s'il existe. */
export function councilOf(state: GameState, sid: string): Council | undefined { return state.settlements[sid]?.council; }

/** Le titre municipal d'un personnage (maire, échevin), s'il en a un. */
export function councilTitle(state: GameState, c: Character): string | undefined {
  const st = homeOf(state, c);
  const k = st?.council;
  if (!k || !k.members.includes(c.id)) return undefined;
  return k.mayorId === c.id ? `maire de ${st.name}` : `${c.sex === 'F' ? 'échevine' : 'échevin'} de ${st.name}`;
}

/** Le premier lundi au moins `delay` jours après aujourd'hui. */
function mondayAfter(state: GameState, delay: number): number {
  const d = toDate(state.time);
  const day = d.day + delay;
  return day + ((7 - ((d.weekday + delay) % 7)) % 7);
}

/** Pourquoi le joueur ne peut pas briguer l'échevinage de sa localité (undefined s'il le peut). */
export function standRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const st = homeOf(state, p);
  if (p.locationId !== st.squareId) return `On brigue l'échevinage sur la place de ${st.name}, où tu habites.`;
  if (!isNotable(state, p, st.id)) return 'Seuls les notables votent et sont élus : il faut tenir un atelier ou un commerce ici, ou être maître d’une guilde.';
  if (st.council?.candidates.includes(p.id)) return 'Tu es déjà candidat.';
  return undefined;
}

/** Briguer l'échevinage : l'échevinage naît s'il n'existait pas, l'élection a lieu un lundi, au moins 7 jours plus tard. */
export function standForCouncil(state: GameState): ActionResult {
  const why = standRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = homeOf(state, p);
  if (!st.council) st.council = { members: [], mayorId: null, nextElection: mondayAfter(state, ECHEVINAGE.firstDelayDays), candidates: [] };
  st.council.candidates.push(p.id);
  const days = st.council.nextElection - toDate(state.time).day;
  logEvent(state, { type: 'election', actorId: p.id, locationId: st.squareId, importance: 2, witnesses: notablesOf(state, st.id).map(c => c.id),
    text: `${fullName(p)} brigue l'échevinage de ${st.name}.` });
  finish(state, p, 30);
  return { ok: true, message: `Tu brigues l'échevinage de ${st.name}. Les ${notablesOf(state, st.id).length} notables votent dans ${days} jours, un lundi : chacun pour celui qu'il estime le plus. Les ${ECHEVINAGE.seats} premiers sont échevins, le premier est maire.`, minutes: 30 };
}

/** Ne plus briguer (le joueur garde son siège jusqu'à l'élection). */
export function withdrawCandidacy(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const k = homeOf(state, p).council;
  if (!k?.candidates.includes(p.id)) return no('Tu n’es pas candidat.');
  k.candidates = k.candidates.filter(id => id !== p.id);
  return { ok: true, message: 'Tu ne te représenteras pas.', minutes: 0 };
}

/** Les voix à l'élection : chaque notable (hors joueur) vote pour le candidat, autre que lui, qu'il estime le plus. */
export function councilVotes(state: GameState, sid: string): Record<string, number> {
  const k = councilOf(state, sid);
  const notables = notablesOf(state, sid);
  const candidates = notables.filter(c => !c.isPlayer || k?.candidates.includes(c.id)).map(c => c.id);
  const votes: Record<string, number> = Object.fromEntries(candidates.map(id => [id, 0]));
  for (const v of notables) {
    if (v.isPlayer) continue;
    const pick = candidates.filter(id => id !== v.id).map(id => ({ id, a: getRelation(state, v.id, id).affinity }))
      .sort((x, y) => y.a - x.a || (x.id < y.id ? -1 : 1))[0];
    if (pick) votes[pick.id]++;
  }
  return votes;
}

/** Le classement d'une élection : voix, puis les sortants, puis l'identifiant. */
export function councilRanking(state: GameState, sid: string): string[] {
  const k = councilOf(state, sid);
  const votes = councilVotes(state, sid);
  const sitting = (id: string) => (k?.mayorId === id ? 2 : k?.members.includes(id) ? 1 : 0);
  return Object.keys(votes).sort((a, b) => votes[b] - votes[a] || sitting(b) - sitting(a) || (a < b ? -1 : 1));
}

/** L'élection : les premiers du classement sont échevins, le premier est maire. */
export function councilElection(state: GameState, sid: string): void {
  const st = state.settlements[sid];
  const k = st.council!;
  const votes = councilVotes(state, sid);
  const ranked = councilRanking(state, sid);
  const before = k.mayorId;
  k.members = ranked.slice(0, ECHEVINAGE.seats);
  k.mayorId = k.members[0] ?? null;
  const p = player(state);
  const names = k.members.map(id => `${fullName(state.characters[id])} (${votes[id]})`);
  logEvent(state, { type: 'election', actorId: k.mayorId ?? undefined, locationId: st.squareId, importance: k.members.includes(p.id) || before === p.id ? 3 : 2,
    witnesses: residents(state, sid).map(c => c.id).concat(k.members.includes(p.id) ? [p.id] : []),
    text: `Les notables de ${st.name} élisent leurs échevins : ${names.join(', ')}. ${k.mayorId ? `${fullName(state.characters[k.mayorId])} est maire.` : ''}` });
}

/** Chaque lundi : l'élection quand son jour est venu, un maire mort ou parti remplacé, les gages du maire. */
export function councilWeek(state: GameState): void {
  const day = toDate(state.time).day;
  for (const sid of state.settlementOrder) {
    const st = state.settlements[sid];
    const k = st.council;
    if (!k) continue;
    if (day >= k.nextElection) { councilElection(state, sid); k.nextElection += ECHEVINAGE.termDays; }
    k.members = k.members.filter(id => isNotable(state, state.characters[id], sid));
    if (!k.mayorId || !k.members.includes(k.mayorId)) k.mayorId = k.members[0] ?? null;
    const manor = manorOf(state, sid);
    if (k.mayorId && manor.treasury >= ECHEVINAGE.payReserve + ECHEVINAGE.mayorPay) transferMoney(state, P.b(manor.id), P.c(k.mayorId), ECHEVINAGE.mayorPay);
  }
}

/** Jours avant la prochaine élection de la localité du joueur. */
export function daysToCouncilElection(state: GameState): number | undefined {
  const k = homeOf(state, player(state)).council;
  return k ? k.nextElection - toDate(state.time).day : undefined;
}

// ── La campagne ───────────────────────────────────────────────

/** Pourquoi le joueur ne peut pas recevoir les notables (undefined s'il le peut). */
export function banquetRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const st = homeOf(state, p);
  const k = st.council;
  if (!k || (!k.candidates.includes(p.id) && !k.members.includes(p.id))) return 'Il faut d’abord briguer l’échevinage.';
  const loc = state.locations[p.locationId];
  if (loc.kind !== 'tavern' || loc.settlementId !== st.id) return `On reçoit les notables dans une auberge de ${st.name}.`;
  const h = toDate(state.time).hour;
  if (h < ECHEVINAGE.banquetFrom || h >= ECHEVINAGE.banquetTo) return `Un banquet se donne le soir, de ${ECHEVINAGE.banquetFrom} h à ${ECHEVINAGE.banquetTo} h.`;
  if (k.banquetDay !== undefined && toDate(state.time).day - k.banquetDay < 7) return 'Tu as reçu les notables cette semaine.';
  const cost = banquetCost(state);
  if (p.money < cost) return `Le banquet coûte ${cost} d.`;
  return undefined;
}

/** Prix du banquet : chaque notable autre que le joueur est un convive. */
export function banquetCost(state: GameState): number {
  const p = player(state);
  return notablesOf(state, homeOf(state, p).id).filter(c => !c.isPlayer).length * ECHEVINAGE.banquetPerGuest;
}

/** Recevoir les notables à l'auberge : chacun t'estime un peu plus. */
export function holdBanquet(state: GameState): ActionResult {
  const why = banquetRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = homeOf(state, p);
  const guests = notablesOf(state, st.id).filter(c => !c.isPlayer);
  const cost = banquetCost(state);
  const tavern = businessesIn(state, st.id).find(b => b.locationId === p.locationId && b.kind === 'tavern');
  if (cost > 0) transferMoney(state, P.c(p.id), tavern ? P.b(tavern.id) : P.b(manorOf(state, st.id).id), cost);
  for (const c of guests) modifyRelation(state, c.id, p.id, ECHEVINAGE.banquetAffinity, 1);
  st.council!.banquetDay = toDate(state.time).day;
  logEvent(state, { type: 'festival', actorId: p.id, locationId: p.locationId, importance: 2, witnesses: guests.map(c => c.id),
    text: `${fullName(p)} reçoit les notables de ${st.name} à sa table.` });
  finish(state, p, ECHEVINAGE.banquetMinutes);
  return { ok: true, message: `Tu reçois ${guests.length} notables (${cost} d) : ${guests.map(c => c.firstName).join(', ')}. Ils t'en savent gré.`, minutes: ECHEVINAGE.banquetMinutes };
}

// ── Le maire ──────────────────────────────────────────────────

/** Ce qui empêche le joueur d'agir comme maire maintenant (undefined s'il le peut). */
function mayorRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const st = homeOf(state, p);
  if (st.council?.mayorId !== p.id) return 'Seul le maire le peut.';
  if (p.locationId !== st.squareId) return `Le maire agit sur la place de ${st.name}.`;
  const h = toDate(state.time).hour;
  if (h < ECHEVINAGE.officeFrom || h >= ECHEVINAGE.officeTo) return `Le maire agit de jour (${ECHEVINAGE.officeFrom} h à ${ECHEVINAGE.officeTo} h).`;
  return undefined;
}

/** Qui paie une dépense du maire : l'intendance tant qu'elle garde sa réserve, sinon le maire lui-même, sinon personne. */
function townPayer(state: GameState, sid: string, cost: number): 'manor' | 'mayor' | undefined {
  if (manorOf(state, sid).treasury - cost >= ECHEVINAGE.townReserve) return 'manor';
  if (player(state).money >= cost) return 'mayor';
  return undefined;
}

/** Le pain qu'un fournil a en abondance : au-delà de breadAbundance fois son stock voulu. Le maire n'achète que celui-là,
 *  pour ne prendre ni le pain des clients ni les invendus que les fournils donnent aux affamés (voir la fiche, section 8). */
export function breadAbundance(b: Business): number {
  return (b.stock.bread ?? 0) - Math.ceil((b.targets.bread ?? 0) * ECHEVINAGE.breadAbundance);
}

/** Les habitants qui recevraient du pain : les moins de 15 d qui ont faim, les plus affamés d'abord. */
export function breadRecipients(state: GameState, sid: string): Character[] {
  return residents(state, sid).filter(c => c.money < ECHEVINAGE.breadPoor && c.needs.hunger >= ECHEVINAGE.breadHunger)
    .sort((a, b) => b.needs.hunger - a.needs.hunger || (a.id < b.id ? -1 : 1)).slice(0, ECHEVINAGE.breadPeople);
}

/** Pourquoi le maire ne peut pas distribuer le pain. */
export function breadRefusal(state: GameState): string | undefined {
  const why = mayorRefusal(state); if (why) return why;
  const st = homeOf(state, player(state));
  if (st.council!.breadDay !== undefined && toDate(state.time).day - st.council!.breadDay < 7) return 'Le pain a été distribué cette semaine.';
  if (!breadRecipients(state, st.id).length) return 'Personne n’a faim sans le sou.';
  return undefined;
}

/** Le maire fait distribuer du pain aux pauvres qui ont faim, acheté par l'intendance au fournil le moins cher. */
export function distributeBread(state: GameState): ActionResult {
  const why = breadRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = homeOf(state, p);
  const manor = manorOf(state, st.id);
  let fed = 0, spent = 0, own = 0;
  for (const c of breadRecipients(state, st.id)) {
    const seller = businessesIn(state, st.id).filter(b => b.kind !== 'manor' && b.sells.includes('bread') && breadAbundance(b) >= ECHEVINAGE.breadLoaves)
      .sort((a, b) => askPrice(state, a, 'bread') - askPrice(state, b, 'bread') || (a.id < b.id ? -1 : 1))[0];
    if (!seller) break;
    const cost = askPrice(state, seller, 'bread') * ECHEVINAGE.breadLoaves;
    const payer = townPayer(state, st.id, cost);
    if (!payer) break;
    transferMoney(state, payer === 'manor' ? P.b(manor.id) : P.c(p.id), P.b(seller.id), cost);
    if (payer === 'mayor') own += cost;
    transferItem(state, P.b(seller.id), P.c(c.id), 'bread', ECHEVINAGE.breadLoaves);
    modifyRelation(state, c.id, p.id, ECHEVINAGE.breadAffinity, 1);
    fed++; spent += cost;
  }
  if (!fed) return no(`Ni l’intendance (qui garde ${ECHEVINAGE.townReserve} d pour sa soupe, ses gardes et le tribut) ni ta bourse n’ont de quoi acheter le pain, ou les fournils n’en ont pas en abondance.`);
  st.council!.breadDay = toDate(state.time).day;
  logEvent(state, { type: 'help', actorId: p.id, locationId: st.squareId, importance: 2, witnesses: residents(state, st.id).map(c => c.id),
    text: `${fullName(p)}, maire de ${st.name}, fait distribuer du pain à ${fed} habitant${fed > 1 ? 's' : ''}.` });
  finish(state, p, 60);
  return { ok: true, message: `Le pain est distribué à ${fed} habitant${fed > 1 ? 's' : ''} (${spent} d, dont ${own ? `${own} de ta poche` : 'rien de ta poche'} ; l’intendance garde ${manor.treasury} d).`, minutes: 60 };
}

/** Les habitants qu'une corvée payée embaucherait : adultes valides sans emploi. */
export function corveeCrew(state: GameState, sid: string): Character[] {
  return residents(state, sid).filter(c => !c.employerId && c.age >= 16 && c.age < 60 && c.health > 50 && c.sick === 0 && c.profession !== 'seigneur'
    && (c.jailedUntil ?? 0) <= state.time).sort((a, b) => a.money - b.money || (a.id < b.id ? -1 : 1)).slice(0, ECHEVINAGE.corveeWorkers);
}

/** Pourquoi le maire ne peut pas payer la corvée. */
export function corveeRefusal(state: GameState): string | undefined {
  const why = mayorRefusal(state); if (why) return why;
  const st = homeOf(state, player(state));
  if (st.council!.corveeDay !== undefined && toDate(state.time).day - st.council!.corveeDay < 7) return 'Les chemins ont eu leur corvée cette semaine.';
  if (st.infrastructure >= 100) return 'Les chemins sont en parfait état.';
  if (!corveeCrew(state, st.id).length) return 'Personne n’est sans emploi pour la corvée.';
  if (!townPayer(state, st.id, ECHEVINAGE.corveePay)) return `Ni l’intendance (qui garde ${ECHEVINAGE.townReserve} d pour sa soupe, ses gardes et le tribut) ni ta bourse n’ont de quoi payer la corvée.`;
  return undefined;
}

/** Le maire paie les sans-emploi pour remettre les chemins en état. */
export function payCorvee(state: GameState): ActionResult {
  const why = corveeRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = homeOf(state, p);
  const manor = manorOf(state, st.id);
  let n = 0, own = 0;
  for (const c of corveeCrew(state, st.id)) {
    const payer = townPayer(state, st.id, ECHEVINAGE.corveePay);
    if (!payer) break;
    transferMoney(state, payer === 'manor' ? P.b(manor.id) : P.c(p.id), P.c(c.id), ECHEVINAGE.corveePay);
    if (payer === 'mayor') own += ECHEVINAGE.corveePay;
    c.needs.energy = Math.max(0, c.needs.energy - ECHEVINAGE.corveeEnergy);
    modifyRelation(state, c.id, p.id, ECHEVINAGE.corveeAffinity, 1);
    n++;
  }
  const before = Math.round(st.infrastructure);
  st.infrastructure = Math.min(100, st.infrastructure + n * ECHEVINAGE.corveeInfra);
  st.council!.corveeDay = toDate(state.time).day;
  logEvent(state, { type: 'work', actorId: p.id, locationId: st.squareId, importance: 2, witnesses: residents(state, st.id).map(c => c.id),
    text: `Le maire de ${st.name} paie ${n} habitant${n > 1 ? 's' : ''} pour la corvée des chemins.` });
  finish(state, p, 120);
  return { ok: true, message: `${n} habitant${n > 1 ? 's' : ''} sans emploi remet${n > 1 ? 'tent' : ''} les chemins en état (${n * ECHEVINAGE.corveePay} d, dont ${own} de ta poche) : chemins ${before} → ${Math.round(st.infrastructure)}.`, minutes: 120 };
}
