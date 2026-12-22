// ─────────────────────────────────────────────────────────────
// La couronne (story 038) : un roi élu par les seigneurs des maisons qui tiennent une terre. Le premier roi est le
// seigneur de la maison la plus puissante ; on élit son successeur deux ans plus tard, puis tous les 16 ans, ou quatre
// semaines après la mort ou la chute du roi. Chaque électeur vote pour la maison qu'il préfère (jamais la sienne) :
// l'estime entre maisons, l'estime de l'électeur pour le seigneur candidat, les terres du candidat et l'argent reçu.
// Le joueur soutient une maison (ou la sienne, s'il est seigneur d'une maison qui tient une terre), plaide sa cause
// auprès des électeurs et peut acheter des voix. Si sa maison l'emporte, le nouveau roi le fait bailli de sa localité
// (une solde chaque lundi, la grogne apaisée). Roi lui-même, il rend un décret par saison et nomme les baillis.
// Sans le joueur, la couronne ne fait que passer d'une maison à l'autre : elle ne change rien au monde.
// Fiche : design/gdd/couronne.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { finish, guard } from './kernel';
import { weeklyPlot } from './complots';
import { landsOf, militaryStrength } from './nobility';
import { orgList } from './orgs';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import { deLieu, leLieu, LeLieu } from './grammaire';
import type { ActionResult, Character, Crown, CrownDecree, GameState, Organization, Settlement } from './types';
import { aliveCharacters, fullName, hasTrait, player, residents, settlementIdOf } from './util';

/** Réglages de la couronne. */
export const COURONNE = {
  /** Première élection, en jours après la première semaine de la couronne (deux ans). */
  firstElectionDays: 224,
  /** Durée d'un règne avant la prochaine élection (16 ans). */
  reignDays: 1792,
  /** Interrègne : jours entre la mort (ou la chute) du roi et l'élection. */
  interregnumDays: 28,
  /** Poids d'une terre du candidat dans le choix d'un électeur. */
  landWeight: 5,
  /** Deniers reçus pour un point de préférence. */
  bribeDivisor: 10,
  /** Un électeur avare ou malhonnête compte l'argent une fois et demie. */
  greedyBribe: 1.5,
  /** Sommes qu'on peut offrir à un électeur. */
  bribeAmounts: [50, 100, 200] as readonly number[],
  /** Un électeur honnête refuse l'argent et le prend mal. */
  honestAffront: -15,
  /** Plaider auprès d'un électeur : estime gagnée pour le candidat (+ diplomatie / 10), durée, délai. */
  canvassBase: 3, canvassMinutes: 60, canvassEveryDays: 7,
  /** Le roi élu estime celui qui l'a soutenu. */
  supporterEsteem: 10,
  /** Solde hebdomadaire d'un bailli, payée par la maison du roi ; grogne apaisée dans sa localité. */
  bailliPay: 10, bailliRelief: 5,
  /** Estime d'un habitant nommé bailli par le roi joueur. */
  appointEsteem: 20,
  /** Un décret par saison (28 jours). */
  decreeEveryDays: 28,
  /** Paix du roi : jours sans déclaration de guerre. */
  peaceDays: 112,
  /** Taille : part du trésor de chaque autre maison, plafond, estime perdue. */
  tailleShare: 0.1, tailleCap: 200, tailleRelation: -5,
  /** Franchise : baisse de l'impôt de toutes les localités, plancher, estime perdue des seigneurs. */
  franchiseCut: 0.01, franchiseFloor: 0.02, franchiseRelation: -3,
} as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const day = (state: GameState): number => toDate(state.time).day;

/** Les maisons qui élisent le roi (et peuvent être élues) : celles qui tiennent une terre et ont un seigneur vivant. */
export function electorHouses(state: GameState): Organization[] {
  return orgList(state, 'house').filter(h => h.leaderId && state.characters[h.leaderId]?.alive && landsOf(state, h).length > 0);
}

/** Les titres de la couronne accordés au sexe de la personne : le roi ou la reine, le bailli ou la baillive. */
type Sexe = { sex: 'M' | 'F' } | undefined;
export const leRoi = (c: Sexe): string => (c?.sex === 'F' ? 'la reine' : 'le roi');
export const LeRoi = (c: Sexe): string => (c?.sex === 'F' ? 'La reine' : 'Le roi');
export const bailliMot = (c: Sexe): string => (c?.sex === 'F' ? 'baillive' : 'bailli');
export const seigneurMot = (c: Sexe): string => (c?.sex === 'F' ? 'dame' : 'seigneur');

/** Le seigneur (vivant) d'une maison. */
function lordOf(state: GameState, h: Organization): Character | undefined {
  const l = h.leaderId ? state.characters[h.leaderId] : undefined;
  return l?.alive ? l : undefined;
}

/** La maison dont ce personnage est le seigneur. */
function houseLedBy(state: GameState, charId: string): Organization | undefined {
  return orgList(state, 'house').find(h => h.leaderId === charId);
}

/** Classement des maisons quand les voix ou les préférences sont égales : terres, force, roi sortant, nom. */
function rank(state: GameState, a: Organization, b: Organization): number {
  const crown = state.crown;
  return landsOf(state, b).length - landsOf(state, a).length
    || militaryStrength(state, b) - militaryStrength(state, a)
    || (b.id === crown?.houseId ? 1 : 0) - (a.id === crown?.houseId ? 1 : 0)
    || (a.id < b.id ? -1 : 1);
}

/** L'argent qu'un électeur a reçu pour une maison, compté comme il le compte (préférence). */
function bribeWeight(state: GameState, elector: Character, houseId: string): number {
  const d = state.crown?.bribes[elector.id]?.[houseId] ?? 0;
  const greedy = hasTrait(elector, 'avare') || hasTrait(elector, 'malhonnete');
  return d / COURONNE.bribeDivisor * (greedy ? COURONNE.greedyBribe : 1);
}

/** Préférence d'un électeur (sa maison) pour une maison candidate. */
export function preference(state: GameState, voter: Organization, cand: Organization): number {
  const elector = lordOf(state, voter), lord = lordOf(state, cand);
  if (!elector || !lord) return -Infinity;
  return (voter.relations[cand.id] ?? 0) + getRelation(state, elector.id, lord.id).affinity
    + COURONNE.landWeight * landsOf(state, cand).length + bribeWeight(state, elector, cand.id);
}

/** Pour qui vote la maison de cet électeur (le joueur vote pour la maison qu'il soutient). */
export function voteOf(state: GameState, voter: Organization): Organization | undefined {
  const elector = lordOf(state, voter);
  if (!elector) return undefined;
  const cands = electorHouses(state).filter(h => h.id !== voter.id);
  if (elector.isPlayer) return cands.find(h => h.id === state.crown?.supportId);
  return cands.sort((a, b) => preference(state, voter, b) - preference(state, voter, a) || rank(state, a, b))[0];
}

/** Le décompte si l'on votait aujourd'hui : voix par maison, et la maison qui l'emporterait. */
export function tally(state: GameState): { votes: Record<string, number>; ballots: Record<string, string>; winner?: Organization } {
  const votes: Record<string, number> = {}, ballots: Record<string, string> = {};
  const houses = electorHouses(state);
  for (const h of houses) votes[h.id] = 0;
  for (const voter of houses) {
    const v = voteOf(state, voter);
    if (v) { votes[v.id] += 1; ballots[voter.id] = v.id; }
  }
  const winner = houses.slice().sort((a, b) => votes[b.id] - votes[a.id] || rank(state, a, b))[0];
  return { votes, ballots, winner };
}

/** Le roi actuel (undefined pendant l'interrègne). */
export function king(state: GameState): Character | undefined {
  const id = state.crown?.kingId;
  return id ? state.characters[id] : undefined;
}

/** Le joueur est-il roi ? */
export function playerIsKing(state: GameState): boolean { return !!state.crown?.kingId && state.crown.kingId === state.playerId; }

/** Le bailli d'une localité, s'il y en a un. */
export function bailliOf(state: GameState, settlementId: string): Character | undefined {
  const id = state.crown?.baillis[settlementId];
  const c = id ? state.characters[id] : undefined;
  return c?.alive ? c : undefined;
}

/** Grogne retirée par la présence d'un bailli (appelé par computeUnrest). */
export function bailliRelief(state: GameState, st: Settlement): number {
  return bailliOf(state, st.id) ? COURONNE.bailliRelief : 0;
}

/** La paix du roi interdit-elle encore de déclarer la guerre ? */
export function kingsPeace(state: GameState): boolean {
  return (state.crown?.peaceUntil ?? -1) > day(state);
}

/** Crée la couronne : le seigneur de la maison la plus puissante règne, l'élection est dans deux ans. */
function crownWorld(state: GameState): Crown {
  const first = electorHouses(state).sort((a, b) => rank(state, a, b))[0];
  const crown: Crown = {
    kingId: first?.leaderId ?? null, houseId: first?.id ?? null, since: day(state),
    nextElection: day(state) + COURONNE.firstElectionDays, bribes: {}, canvassed: {}, baillis: {}, reigns: [],
  };
  if (first?.leaderId) crown.reigns.push({ kingId: first.leaderId, houseId: first.id, from: day(state), votes: {} });
  return crown;
}

/** Élit le roi : chaque électeur vote, la maison qui a le plus de voix l'emporte. */
export function holdElection(state: GameState): Organization | undefined {
  const crown = state.crown!;
  const { votes, ballots, winner } = tally(state);
  const lord = winner ? lordOf(state, winner) : undefined;
  const d = day(state);
  const last = crown.reigns[crown.reigns.length - 1];
  if (last && last.to === undefined) last.to = d;
  crown.nextElection = d + COURONNE.reignDays;
  const supported = crown.supportId;
  crown.bribes = {}; crown.canvassed = {}; crown.supportId = undefined;
  if (!winner || !lord) { crown.kingId = null; crown.houseId = null; return undefined; }
  const reelected = crown.houseId === winner.id && crown.kingId === lord.id;
  crown.kingId = lord.id; crown.houseId = winner.id; crown.since = d;
  crown.reigns.push({ kingId: lord.id, houseId: winner.id, from: d, votes });
  crown.baillis = {}; // un nouveau règne, de nouveaux baillis
  const n = votes[winner.id];
  const text = reelected
    ? `Les électeurs gardent ${fullName(lord)} sur le trône (${n} voix sur ${Object.keys(ballots).length}).`
    : `${fullName(lord)}, ${seigneurMot(lord)} ${deLieu(winner.name)}, est ${lord.sex === 'F' ? 'élue reine' : 'élu roi'} (${n} voix sur ${Object.keys(ballots).length}).`;
  // une élection où le joueur n'est pour rien va à la chronique, pas au journal : le journal garde un nombre fixe de
  // faits marquants, et un de plus en chasserait un autre de la mémoire des habitants (le monde sans joueur ne serait
  // plus celui d'avant la couronne)
  const p0 = player(state);
  if (lord.id === p0.id || supported !== undefined)
    logEvent(state, { type: 'title', actorId: lord.id, importance: 3, locationId: state.settlements[winner.seatId]?.squareId, text, witnesses: [p0.id] });
  if (lord.id !== p0.id) chronicle(state, text); // sinon le journal du joueur l'y porte (dailyChronicle)
  const p = player(state);
  if (p.alive && supported === winner.id && lord.id !== p.id) rewardSupporter(state, lord, p);
  return winner;
}

/** Un coup de force réussi (story 039) : le chef des conjurés prend la couronne, et on votera plus tôt que prévu. */
export function seizeThrone(state: GameState, house: Organization, lord: Character, daysToElection: number): void {
  const crown = state.crown!;
  const d = day(state);
  const last = crown.reigns[crown.reigns.length - 1];
  if (last && last.to === undefined) last.to = d;
  crown.kingId = lord.id; crown.houseId = house.id; crown.since = d;
  crown.nextElection = d + daysToElection;
  crown.reigns.push({ kingId: lord.id, houseId: house.id, from: d, votes: {}, coup: true });
  crown.baillis = {};
}

/** Le roi élu fait bailli de sa localité celui qui l'a soutenu. */
function rewardSupporter(state: GameState, lord: Character, p: Character): void {
  const sid = settlementIdOf(state, p.homeId);
  modifyRelation(state, lord.id, p.id, COURONNE.supporterEsteem, COURONNE.supporterEsteem);
  if (!sid || !state.settlements[sid]) return;
  state.crown!.baillis[sid] = p.id;
  const text = `${fullName(lord)} fait ${fullName(p)} ${bailliMot(p)} de ${state.settlements[sid].name}, pour son soutien.`;
  logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 3, locationId: state.settlements[sid].squareId, text, witnesses: residents(state, sid).map(c => c.id) });
}

/** Chaque lundi : la couronne naît, le roi mort ou déchu laisse place à l'interrègne, on élit, on paie les baillis. */
export function weeklyCrown(state: GameState): void {
  if (!state.crown) { state.crown = crownWorld(state); return; }
  const crown = state.crown;
  const d = day(state);
  const house = crown.houseId ? state.orgs[crown.houseId] : undefined;
  const k = king(state);
  if (crown.kingId && (!k?.alive || !house || house.dissolved || house.leaderId !== k.id)) {
    const last = crown.reigns[crown.reigns.length - 1];
    if (last && last.to === undefined) last.to = d;
    crown.kingId = null;
    crown.nextElection = Math.min(crown.nextElection, d + COURONNE.interregnumDays);
    crown.baillis = {};
    const text = `Le trône est vacant : ${k ? fullName(k) : 'le roi'} n’est plus. Les électeurs éliront son successeur dans ${COURONNE.interregnumDays / 7} semaines.`;
    if (k?.isPlayer || crown.supportId) logEvent(state, { type: 'succession', importance: 3, text, witnesses: [state.playerId] }); // voir holdElection
    chronicle(state, text);
  }
  if (d >= crown.nextElection) holdElection(state);
  weeklyPlot(state); // story 039 : les complots de la cour
  // les baillis touchent leur solde sur le trésor de la maison du roi
  const royal = crown.houseId ? state.orgs[crown.houseId] : undefined;
  for (const [sid, cid] of Object.entries(crown.baillis)) {
    const b = state.characters[cid];
    if (!b?.alive) { delete crown.baillis[sid]; continue; }
    if (royal && royal.leaderId !== cid && royal.treasury >= COURONNE.bailliPay) transferMoney(state, P.o(royal.id), P.c(cid), COURONNE.bailliPay);
  }
}

// ── Actions du joueur ───────────────────────────────────────

/** La maison que le joueur peut soutenir ou non (undefined s'il le peut). */
export function supportRefusal(state: GameState, houseId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  if (!state.crown) return 'Il n’y a pas encore de couronne.';
  if (!electorHouses(state).some(h => h.id === houseId)) return 'Cette maison ne tient pas de terre : elle ne peut être élue.';
  return undefined;
}

/** Le joueur soutient une maison pour la prochaine élection (la sienne s'il en est le seigneur). */
export function supportCandidate(state: GameState, houseId: string): ActionResult {
  const why = supportRefusal(state, houseId); if (why) return no(why);
  state.crown!.supportId = houseId;
  const h = state.orgs[houseId];
  const own = h.leaderId === state.playerId;
  return { ok: true, minutes: 0, message: own
    ? `Tu brigues la couronne pour ${leLieu(h.name)}. Les autres seigneurs votent ; plaide auprès d’eux, ou paie-les.`
    : `Tu soutiens ${leLieu(h.name)}. Si elle l’emporte, ${state.characters[h.leaderId ?? '']?.sex === 'F' ? 'sa dame' : 'son seigneur'} te fera ${bailliMot(player(state))} de ta localité.` };
}

/** Le seigneur que le joueur peut approcher comme électeur (sa maison), ou la raison du refus. */
function electorFor(state: GameState, lordId: string): { voter?: Organization; cand?: Organization; why?: string } {
  const g = guard(state); if (g) return { why: g.message };
  const crown = state.crown;
  if (!crown) return { why: 'Il n’y a pas encore de couronne.' };
  const p = player(state);
  const lord = state.characters[lordId];
  const voter = houseLedBy(state, lordId);
  if (!lord?.alive || !voter || !electorHouses(state).some(h => h.id === voter.id)) return { why: 'Seuls les seigneurs qui tiennent une terre élisent le roi.' };
  if (lord.id === p.id) return { why: 'C’est toi.' };
  const cand = crown.supportId ? state.orgs[crown.supportId] : undefined;
  if (!cand) return { why: 'Choisis d’abord la maison que tu soutiens (Pouvoir → La couronne).' };
  if (!electorHouses(state).some(h => h.id === cand.id)) return { why: `${LeLieu(cand.name)} n’a plus de terre : elle ne peut plus être élue. Soutiens-en une autre.` };
  if (cand.id === voter.id) return { why: `${lord.firstName} ne votera pas pour sa propre maison : nul ne s’élit lui-même.` };
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return { why: `${lord.firstName} n’est pas là pour t’entendre.` };
  return { voter, cand };
}

/** Pourquoi le joueur ne peut pas plaider auprès de cet électeur (undefined s'il le peut). */
export function canvassRefusal(state: GameState, lordId: string): string | undefined {
  const r = electorFor(state, lordId);
  if (r.why) return r.why;
  const last = state.crown!.canvassed[lordId];
  if (last !== undefined && day(state) - last < COURONNE.canvassEveryDays) return `Tu as déjà plaidé auprès de ${state.characters[lordId].firstName} cette semaine.`;
  return undefined;
}

/** Une heure à plaider la cause de la maison soutenue auprès d'un électeur : il estime davantage son seigneur. */
export function canvass(state: GameState, lordId: string): ActionResult {
  const why = canvassRefusal(state, lordId); if (why) return no(why);
  const { cand } = electorFor(state, lordId);
  const p = player(state);
  const lord = state.characters[lordId];
  const candLord = lordOf(state, cand!)!;
  const gain = COURONNE.canvassBase + Math.floor(p.skills.diplomatie / 10);
  const before = getRelation(state, lord.id, candLord.id).affinity;
  modifyRelation(state, lord.id, candLord.id, gain, 0);
  const after = getRelation(state, lord.id, candLord.id).affinity;
  state.crown!.canvassed[lordId] = day(state);
  finish(state, p, COURONNE.canvassMinutes);
  const who = candLord.id === p.id ? 'toi' : candLord.firstName;
  return { ok: true, minutes: COURONNE.canvassMinutes, message: `Tu plaides une heure la cause ${deLieu(cand!.name)} auprès de ${lord.firstName}. Son estime pour ${who} passe de ${before} à ${after}.` };
}

/** Pourquoi le joueur ne peut pas offrir cette somme à cet électeur (undefined s'il le peut). */
export function bribeRefusal(state: GameState, lordId: string, amount: number): string | undefined {
  const r = electorFor(state, lordId);
  if (r.why) return r.why;
  if (!COURONNE.bribeAmounts.includes(amount)) return 'Somme invalide.';
  if (player(state).money < amount) return `Il te faut ${amount} d en bourse.`;
  return undefined;
}

/** Offre de l'argent à un électeur pour sa voix. Un honnête homme refuse et s'en offense. */
export function buyVote(state: GameState, lordId: string, amount: number): ActionResult {
  const why = bribeRefusal(state, lordId, amount); if (why) return no(why);
  const { cand } = electorFor(state, lordId);
  const p = player(state);
  const lord = state.characters[lordId];
  finish(state, p, 15);
  if (hasTrait(lord, 'honnete')) {
    modifyRelation(state, lord.id, p.id, COURONNE.honestAffront, COURONNE.honestAffront);
    return { ok: false, minutes: 15, message: `${lord.firstName} repousse ta bourse : « Ma voix n’est pas à vendre. » Son estime pour toi baisse.` };
  }
  transferMoney(state, P.c(p.id), P.c(lord.id), amount);
  const crown = state.crown!;
  crown.bribes[lordId] ??= {};
  crown.bribes[lordId][cand!.id] = (crown.bribes[lordId][cand!.id] ?? 0) + amount;
  const greedy = hasTrait(lord, 'avare') || hasTrait(lord, 'malhonnete');
  return { ok: true, minutes: 15, message: `${lord.firstName} empoche tes ${amount} d${greedy ? ' avec un sourire qui en dit long' : ''}. Sa voix penche vers ${leLieu(cand!.name)}.` };
}

/** Les décrets du roi. */
export const DECREES: { id: CrownDecree; label: string; hint: string }[] = [
  { id: 'paix', label: 'Paix du roi', hint: `aucune maison ne déclare de guerre pendant un an (${COURONNE.peaceDays} jours)` },
  { id: 'taille', label: 'Taille royale', hint: `chaque autre maison verse ${COURONNE.tailleShare * 100} % de son trésor (${COURONNE.tailleCap} d au plus) à la tienne ; leurs seigneurs t’en veulent` },
  { id: 'grace', label: 'Grâce royale', hint: 'tous les avis de recherche sont levés' },
  { id: 'franchise', label: 'Franchise', hint: `l’impôt de chaque localité baisse d’un point (${COURONNE.franchiseFloor * 100} % au moins) ; la grogne retombe, les seigneurs perdent un revenu` },
];

/** Pourquoi le joueur ne peut pas rendre de décret (undefined s'il le peut). */
export function decreeRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  if (!playerIsKing(state)) return 'Seul le roi rend des décrets.';
  const last = state.crown!.lastDecreeDay;
  if (last !== undefined && day(state) - last < COURONNE.decreeEveryDays) return `Un décret par saison : le prochain dans ${COURONNE.decreeEveryDays - (day(state) - last)} jours.`;
  return undefined;
}

/** Rapproche ou éloigne deux maisons (−100 à 100, des deux côtés). */
export function shiftRelation(a: Organization, b: Organization, dv: number): void {
  const v = Math.max(-100, Math.min(100, Math.round((a.relations[b.id] ?? 0) + dv)));
  a.relations[b.id] = v; b.relations[a.id] = v;
}

/** Le roi joueur rend un décret. */
export function issueDecree(state: GameState, kind: CrownDecree): ActionResult {
  const why = decreeRefusal(state); if (why) return no(why);
  const crown = state.crown!;
  const p = player(state);
  const royal = state.orgs[crown.houseId!];
  const others = orgList(state, 'house').filter(h => h.id !== royal.id && h.leaderId);
  const d = day(state);
  let text: string;
  if (kind === 'paix') {
    crown.peaceUntil = d + COURONNE.peaceDays;
    text = `${LeRoi(p)} ${fullName(p)} proclame la paix ${p.sex === 'F' ? 'de la reine' : 'du roi'} : nulle guerre pendant un an.`;
  } else if (kind === 'taille') {
    let total = 0;
    for (const h of others) {
      const t = Math.min(COURONNE.tailleCap, Math.floor(Math.max(0, h.treasury) * COURONNE.tailleShare));
      if (t > 0) { transferMoney(state, P.o(h.id), P.o(royal.id), t); total += t; }
      shiftRelation(h, royal, COURONNE.tailleRelation);
    }
    text = `${LeRoi(p)} ${fullName(p)} lève la taille : ${total} d entrent au trésor ${deLieu(royal.name)}.`;
  } else if (kind === 'grace') {
    const n = state.wanted.length;
    state.wanted = [];
    text = n ? `${LeRoi(p)} ${fullName(p)} accorde sa grâce : ${n} avis de recherche ${n > 1 ? 'sont levés' : 'est levé'}.` : `${LeRoi(p)} ${fullName(p)} accorde sa grâce, mais nul n’était recherché.`;
  } else if (kind === 'franchise') {
    for (const sid of state.settlementOrder) {
      const st = state.settlements[sid];
      st.taxRate = Math.max(COURONNE.franchiseFloor, Math.round((st.taxRate - COURONNE.franchiseCut) * 100) / 100);
    }
    for (const h of others) shiftRelation(h, royal, COURONNE.franchiseRelation);
    text = `${LeRoi(p)} ${fullName(p)} accorde une franchise : l’impôt baisse d’un point dans tout le royaume.`;
  } else return no('Décret inconnu.');
  crown.lastDecreeDay = d;
  crown.decrees = [...(crown.decrees ?? []), { day: d, kind }].slice(-12);
  logEvent(state, { type: 'title', actorId: p.id, importance: 3, text, witnesses: aliveCharacters(state).map(c => c.id) });
  finish(state, p, 60);
  return { ok: true, minutes: 60, message: text };
}

/** Pourquoi le roi joueur ne peut pas faire de cette personne le bailli de cette localité (undefined s'il le peut). */
export function appointRefusal(state: GameState, settlementId: string, charId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  if (!playerIsKing(state)) return 'Seul le roi nomme les baillis.';
  const st = state.settlements[settlementId];
  const c = state.characters[charId];
  if (!st) return 'Localité inconnue.';
  if (!c?.alive || c.age < 16) return 'Il faut un adulte vivant.';
  if (c.id !== state.playerId && settlementIdOf(state, c.homeId) !== settlementId) return `${c.firstName} n’habite pas ${st.name}.`;
  if (state.crown!.baillis[settlementId] === c.id) return `${c.firstName} est déjà ${bailliMot(c)} de ${st.name}.`;
  return undefined;
}

/** Le roi joueur nomme un bailli (le remplace s'il y en avait un) : solde du trésor royal, estime gagnée. */
export function appointBailli(state: GameState, settlementId: string, charId: string): ActionResult {
  const why = appointRefusal(state, settlementId, charId); if (why) return no(why);
  const p = player(state);
  const c = state.characters[charId];
  const st = state.settlements[settlementId];
  state.crown!.baillis[settlementId] = c.id;
  if (c.id !== p.id) modifyRelation(state, c.id, p.id, COURONNE.appointEsteem, COURONNE.appointEsteem);
  const text = `${LeRoi(p)} ${fullName(p)} fait ${fullName(c)} ${bailliMot(c)} de ${st.name}.`;
  logEvent(state, { type: 'title', actorId: p.id, targetId: c.id, importance: 2, locationId: st.squareId, text, witnesses: residents(state, st.id).map(x => x.id) });
  finish(state, p, 30);
  return { ok: true, minutes: 30, message: `${text} ${COURONNE.bailliPay} d par semaine sur le trésor ${deLieu(state.orgs[state.crown!.houseId!].name)}.` };
}

/** Ce que le panneau de la couronne affiche. */
export function crownView(state: GameState) {
  const crown = state.crown;
  if (!crown) return undefined;
  const t = tally(state);
  const houses = electorHouses(state);
  const k = king(state);
  return {
    king: k, house: crown.houseId ? state.orgs[crown.houseId] : undefined,
    daysToElection: Math.max(0, crown.nextElection - day(state)),
    interregnum: !crown.kingId,
    supportId: crown.supportId,
    candidates: houses.map(h => ({ house: h, lord: lordOf(state, h)!, lands: landsOf(state, h).length, votes: t.votes[h.id] ?? 0 })),
    electors: houses.map(h => ({ house: h, lord: lordOf(state, h)!, vote: t.ballots[h.id] ? state.orgs[t.ballots[h.id]] : undefined, bribed: Object.values(crown.bribes[h.leaderId!] ?? {}).reduce((a, b) => a + b, 0) })),
    leader: t.winner,
    baillis: Object.entries(crown.baillis).map(([sid, cid]) => ({ settlement: state.settlements[sid], bailli: state.characters[cid] })).filter(b => b.settlement && b.bailli?.alive),
    peaceDays: Math.max(0, (crown.peaceUntil ?? 0) - day(state)),
    reigns: crown.reigns,
  };
}

/** Le texte d'un règne pour la chronique (« Maison X, 3 voix »). */
export function reignLabel(state: GameState, r: Crown['reigns'][number]): string {
  const k = state.characters[r.kingId], h = state.orgs[r.houseId];
  const v = r.votes[r.houseId];
  return `${k ? fullName(k) : '?'} ${h ? `(${h.name})` : ''}${r.coup ? ', par la force' : v !== undefined && Object.keys(r.votes).length ? `, ${v} voix` : ''}`;
}

/** Utilitaires exportés pour les tests. */
export const _crown = { crownWorld, rank, lordOf, houseLedBy };
