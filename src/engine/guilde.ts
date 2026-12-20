// ─────────────────────────────────────────────────────────────
// Les guildes de métier (story 031) : une guilde par métier (boulangers, forgerons, aubergistes, laboureurs,
// bûcherons, mineurs), créée le jour où le joueur la rejoint ; les patrons du métier en sont les maîtres.
// Le joueur y entre compagnon, devient maître par un chef-d'œuvre jugé par les maîtres, et peut être élu
// maître de la guilde (chaque année, par les membres). La guilde lève une cotisation et secourt les ateliers
// de ses membres en difficulté (comme la guilde des marchands). Fiche : design/gdd/guilde.md.
// ─────────────────────────────────────────────────────────────
import { WORK_SKILL } from './data';
import { P, transferMoney } from './economy';
import { logEvent } from './events';
import { finish, guard } from './kernel';
import { journeymanSkill, MASTER_SKILL } from './career';
import { chance } from './rng';
import { gainXp } from './skills';
import { getRelation, modifyRelation } from './social';
import { toDate, DAYS_PER_YEAR } from './time';
import type { ActionResult, Business, BusinessKind, Character, GameState, Organization } from './types';
import { fullName, player, settlementIdOf } from './util';

/** Réglages des guildes de métier. */
export const GUILDE = {
  /** Nom de chaque guilde de métier. */
  names: {
    bakery: 'Guilde des boulangers', forge: 'Guilde des forgerons', tavern: 'Guilde des aubergistes',
    farm: 'Confrérie des laboureurs', woodlot: 'Confrérie des bûcherons', mine: 'Confrérie des mineurs',
  } as Partial<Record<BusinessKind, string>>,
  /** Droit d'entrée (à la caisse de la guilde) et cotisation hebdomadaire de chaque membre. */
  entryFee: 10, dues: 2,
  /** Chef-d'œuvre : heures de travail, droit de présentation, jours de guilde avant de le présenter, délai après un échec. */
  workHours: 4, masterpieceHours: 12, masterpieceFee: 30, minDays: 28, retryDays: 14,
  /** Jugement : base + (compétence − seuil du maître) / skillDiv + estime moyenne des maîtres / affinityDiv, borné. */
  juryBase: 0.3, jurySkillDiv: 40, juryAffinityDiv: 100, juryMin: 0.1, juryMax: 0.95,
  /** Élection du maître de la guilde : tous les electionDays jours (un lundi). */
  electionDays: DAYS_PER_YEAR,
  /** Gages hebdomadaires du joueur maître de la guilde, sur la caisse ; cotisation réglable entre ces bornes. */
  chefPay: 5, duesMin: 1, duesMax: 5,
} as const;

/** Les métiers qui ont une guilde ouverte au joueur. */
export const CRAFT_KINDS = Object.keys(GUILDE.names) as BusinessKind[];

/** La guilde d'un métier, si elle existe déjà. */
export function craftGuild(state: GameState, kind: BusinessKind): Organization | undefined {
  const g = state.orgs[`g_${kind}`];
  return g && !g.dissolved ? g : undefined;
}

/** L'atelier du joueur (celui où il travaille, sinon le premier qu'il possède) dont le métier a une guilde. */
export function craftOf(state: GameState, p: Character): Business | undefined {
  const job = p.employerId ? state.businesses[p.employerId] : undefined;
  if (job && CRAFT_KINDS.includes(job.kind)) return job;
  return state.businessOrder.map(id => state.businesses[id]).find(b => b.ownerId === p.id && CRAFT_KINDS.includes(b.kind));
}

/** La guilde de métier dont le joueur est membre, et son métier. */
export function playerGuild(state: GameState): Organization | undefined {
  const p = player(state);
  return CRAFT_KINDS.map(k => craftGuild(state, k)).find(g => g?.members.includes(p.id));
}

/** Les maîtres d'une guilde (maître juré ou maître de la guilde). */
export function mastersOf(g: Organization): string[] {
  return g.members.filter(id => g.roles[id] === 'conseiller' || g.roles[id] === 'chef');
}

/** Le titre du joueur dans sa guilde. */
export function guildTitle(state: GameState, c: Character): string | undefined {
  const g = CRAFT_KINDS.map(k => craftGuild(state, k)).find(x => x?.members.includes(c.id));
  if (!g) return undefined;
  const f = c.sex === 'F';
  const r = g.roles[c.id];
  return r === 'chef' ? `${f ? 'maîtresse' : 'maître'} de la ${g.name.toLowerCase()}` : r === 'conseiller' ? `${f ? 'maîtresse' : 'maître'} juré${f ? 'e' : ''}` : f ? 'compagnonne de guilde' : 'compagnon de guilde';
}

/** Crée la guilde d'un métier : les patrons du métier en sont les maîtres, le plus habile la mène. */
function foundGuild(state: GameState, kind: BusinessKind): Organization {
  const skill = WORK_SKILL[kind];
  const owners = [...new Set(state.businessOrder.map(id => state.businesses[id]).filter(b => b.kind === kind && b.ownerId)
    .map(b => b.ownerId!))].map(id => state.characters[id]).filter(c => c?.alive && !c.isPlayer)
    .sort((a, b) => b.skills[skill] - a.skills[skill] || (a.id < b.id ? -1 : 1));
  const seat = state.businessOrder.map(id => state.businesses[id]).find(b => b.kind === kind)!;
  const g: Organization = {
    id: `g_${kind}`, name: GUILDE.names[kind]!, kind: 'guild', leaderId: owners[0]?.id ?? null,
    members: owners.map(c => c.id), roles: Object.fromEntries(owners.map((c, i) => [c.id, i === 0 ? 'chef' : 'conseiller'])),
    treasury: 0, stash: {}, seatId: settlementIdOf(state, seat.locationId), founded: toDate(state.time).day,
    relations: {}, heat: 0, dues: GUILDE.dues, patrolRoads: [], service: {},
  };
  state.orgs[g.id] = g;
  state.orgOrder.push(g.id);
  return g;
}

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Pourquoi le joueur ne peut pas entrer dans la guilde de son métier (undefined s'il le peut). */
export function joinGuildRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  if (playerGuild(state)) return `Tu es déjà de la ${playerGuild(state)!.name.toLowerCase()}.`;
  const b = craftOf(state, p);
  if (!b) return 'Il faut travailler dans un atelier ou tenir une affaire : ferme, bois, mine, fournil, forge ou auberge.';
  if (p.locationId !== b.locationId) return `On demande à entrer dans la guilde à ${b.name}.`;
  const need = journeymanSkill(b), have = p.skills[WORK_SKILL[b.kind]];
  if (have < need) return `Il faut être compagnon du métier (${need} ; tu en es à ${have}).`;
  if (p.money < GUILDE.entryFee) return `Le droit d’entrée est de ${GUILDE.entryFee} d.`;
  return undefined;
}

/** Entrer dans la guilde de son métier comme compagnon (droit d'entrée à la caisse). */
export function joinGuild(state: GameState): ActionResult {
  const why = joinGuildRefusal(state); if (why) return no(why);
  const p = player(state);
  const b = craftOf(state, p)!;
  const g = craftGuild(state, b.kind) ?? foundGuild(state, b.kind);
  transferMoney(state, P.c(p.id), P.o(g.id), GUILDE.entryFee);
  g.members.push(p.id);
  g.roles[p.id] = 'membre';
  p.guildSince = toDate(state.time).day;
  p.masterpiece = 0;
  logEvent(state, { type: 'title', actorId: p.id, importance: 2, locationId: p.locationId, witnesses: g.members.slice(),
    text: `${fullName(p)} entre dans la ${g.name.toLowerCase()}.` });
  finish(state, p, 30);
  const masters = mastersOf(g).filter(id => id !== p.id).map(id => state.characters[id].firstName);
  return { ok: true, message: `Tu entres dans la ${g.name.toLowerCase()} (${GUILDE.entryFee} d). Maîtres : ${masters.join(', ') || 'aucun'}. Cotisation : ${g.dues} d par semaine ; la guilde secourt les ateliers de ses membres.`, minutes: 30 };
}

/** Quitter sa guilde. */
export function leaveGuild(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = player(state);
  const g = playerGuild(state);
  if (!g) return no('Tu n’es d’aucune guilde.');
  g.members = g.members.filter(id => id !== p.id);
  const wasChef = g.leaderId === p.id;
  delete g.roles[p.id];
  if (wasChef) {
    const next = mastersOf(g)[0] ?? g.members[0] ?? null;
    g.leaderId = next;
    if (next) g.roles[next] = 'chef';
  }
  p.guildSince = undefined; p.masterpiece = undefined; p.masterpieceTry = undefined;
  return { ok: true, message: `Tu quittes la ${g.name.toLowerCase()}.`, minutes: 0 };
}

/** Pourquoi le joueur ne peut pas travailler à son chef-d'œuvre (undefined s'il le peut). */
export function masterpieceRefusal(state: GameState): string | undefined {
  const g0 = guard(state); if (g0) return g0.message;
  const p = player(state);
  const g = playerGuild(state);
  if (!g) return 'Il faut d’abord entrer dans une guilde.';
  if (g.roles[p.id] !== 'membre') return 'Tu es déjà maître.';
  const b = craftOf(state, p);
  if (!b || g.id !== `g_${b.kind}`) return `Le chef-d’œuvre se fait dans un atelier du métier de la ${g.name.toLowerCase()}.`;
  if (p.locationId !== b.locationId) return 'Le chef-d’œuvre se fait à ton atelier.';
  const have = p.skills[WORK_SKILL[b.kind]];
  if (have < MASTER_SKILL) return `Il faut le savoir d’un maître (${MASTER_SKILL} ; tu en es à ${have}).`;
  const h = toDate(state.time).hour;
  if (h < 6 || h >= 20) return 'L’atelier est fermé la nuit.';
  return undefined;
}

/** Travailler à son chef-d'œuvre (4 h, à son atelier). */
export function workMasterpiece(state: GameState): ActionResult {
  const why = masterpieceRefusal(state); if (why) return no(why);
  const p = player(state);
  const b = craftOf(state, p)!;
  if ((p.masterpiece ?? 0) >= GUILDE.masterpieceHours) return no('Ton chef-d’œuvre est prêt : présente-le au jury.');
  p.masterpiece = Math.min(GUILDE.masterpieceHours, (p.masterpiece ?? 0) + GUILDE.workHours);
  p.activity = { kind: 'work', locationId: p.locationId, since: state.time, note: 'Travaille à son chef-d’œuvre' };
  gainXp(state, p, WORK_SKILL[b.kind], 1);
  finish(state, p, GUILDE.workHours * 60);
  return { ok: true, message: p.masterpiece >= GUILDE.masterpieceHours
    ? `Ton chef-d’œuvre est achevé. Présente-le au jury de la guilde (${GUILDE.masterpieceFee} d).`
    : `Tu travailles à ton chef-d’œuvre : ${p.masterpiece} h sur ${GUILDE.masterpieceHours}.`, minutes: GUILDE.workHours * 60 };
}

/** Chance que le jury reçoive le chef-d'œuvre du joueur. */
export function juryChance(state: GameState): number {
  const p = player(state);
  const g = playerGuild(state);
  const b = craftOf(state, p);
  if (!g || !b) return 0;
  const masters = mastersOf(g).filter(id => id !== p.id);
  const esteem = masters.length ? masters.reduce((s, id) => s + getRelation(state, id, p.id).affinity, 0) / masters.length : 0;
  const v = GUILDE.juryBase + (p.skills[WORK_SKILL[b.kind]] - MASTER_SKILL) / GUILDE.jurySkillDiv + esteem / GUILDE.juryAffinityDiv;
  return Math.max(GUILDE.juryMin, Math.min(GUILDE.juryMax, v));
}

/** Pourquoi le joueur ne peut pas présenter son chef-d'œuvre (undefined s'il le peut). */
export function presentRefusal(state: GameState): string | undefined {
  const why = masterpieceRefusal(state); if (why) return why;
  const p = player(state);
  if ((p.masterpiece ?? 0) < GUILDE.masterpieceHours) return `Ton chef-d’œuvre n’est pas fini (${p.masterpiece ?? 0} h sur ${GUILDE.masterpieceHours}).`;
  const day = toDate(state.time).day;
  if (day - (p.guildSince ?? day) < GUILDE.minDays) return `Il faut ${GUILDE.minDays} jours de guilde (tu en as ${day - (p.guildSince ?? day)}).`;
  if (p.masterpieceTry !== undefined && day - p.masterpieceTry < GUILDE.retryDays) return `Le jury ne te reverra pas avant ${GUILDE.retryDays - (day - p.masterpieceTry)} jours.`;
  if (p.money < GUILDE.masterpieceFee) return `Le droit de présentation est de ${GUILDE.masterpieceFee} d.`;
  return undefined;
}

/** Présenter son chef-d'œuvre aux maîtres : reçu, on devient maître juré ; refusé, l'ouvrage est à refaire. */
export function presentMasterpiece(state: GameState): ActionResult {
  const why = presentRefusal(state); if (why) return no(why);
  const p = player(state);
  const g = playerGuild(state)!;
  const odds = juryChance(state);
  transferMoney(state, P.c(p.id), P.o(g.id), GUILDE.masterpieceFee);
  p.masterpieceTry = toDate(state.time).day;
  const masters = mastersOf(g).filter(id => id !== p.id);
  if (chance(state, odds)) {
    g.roles[p.id] = 'conseiller';
    p.masterpiece = undefined;
    for (const id of masters) modifyRelation(state, id, p.id, 3, 3);
    logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: p.locationId, witnesses: g.members.slice(),
      text: `Les maîtres de la ${g.name.toLowerCase()} reçoivent le chef-d’œuvre de ${fullName(p)}, qui devient ${p.sex === 'F' ? 'maîtresse jurée' : 'maître juré'}.` });
    finish(state, p, 120);
    return { ok: true, message: `Le jury reçoit ton chef-d’œuvre : te voilà ${p.sex === 'F' ? 'maîtresse jurée' : 'maître juré'} de la guilde. Tu voteras pour le maître de la guilde, et tu pourras l’être.`, minutes: 120 };
  }
  p.masterpiece = 0;
  finish(state, p, 120);
  return { ok: true, message: `Le jury refuse ton chef-d’œuvre (${Math.round(odds * 100)} % de chances). Il faudra en faire un autre, et attendre ${GUILDE.retryDays} jours.`, minutes: 120 };
}

/** Les voix de chaque maître à l'élection : chaque membre vote pour le maître (autre que lui) qu'il estime le plus. */
export function guildVotes(state: GameState, g: Organization): Record<string, number> {
  const masters = mastersOf(g).filter(id => state.characters[id]?.alive);
  const votes: Record<string, number> = Object.fromEntries(masters.map(id => [id, 0]));
  for (const voter of g.members) {
    if (voter === state.playerId || !state.characters[voter]?.alive) continue;
    const pick = masters.filter(id => id !== voter)
      .map(id => ({ id, a: getRelation(state, voter, id).affinity }))
      .sort((x, y) => y.a - x.a || (x.id < y.id ? -1 : 1))[0];
    if (pick) votes[pick.id]++;
  }
  return votes;
}

/** Élection du maître de la guilde : le maître qui a le plus de voix ; à égalité, le maître sortant garde sa place. */
export function guildElection(state: GameState, g: Organization): string | null {
  const votes = guildVotes(state, g);
  const ids = Object.keys(votes);
  if (!ids.length) return g.leaderId;
  const best = Math.max(...ids.map(id => votes[id]));
  const winners = ids.filter(id => votes[id] === best).sort();
  const winner = g.leaderId && winners.includes(g.leaderId) ? g.leaderId : winners[0];
  if (winner !== g.leaderId) {
    if (g.leaderId && g.members.includes(g.leaderId)) g.roles[g.leaderId] = 'conseiller';
    g.leaderId = winner;
    g.roles[winner] = 'chef';
  }
  const w = state.characters[winner];
  logEvent(state, { type: 'title', actorId: winner, importance: winner === state.playerId ? 3 : 2, witnesses: g.members.slice(),
    text: `${fullName(w)} est élu${w.sex === 'F' ? 'e' : ''} ${w.sex === 'F' ? 'maîtresse' : 'maître'} de la ${g.name.toLowerCase()} (${best} voix sur ${g.members.length - (g.members.includes(state.playerId) ? 1 : 0)}).` });
  return winner;
}

/** Chaque lundi : gages du joueur maître de sa guilde ; chaque année, l'élection. (La cotisation et le secours sont ceux de toutes les guildes.) */
export function craftGuildWeek(state: GameState): void {
  const day = toDate(state.time).day;
  for (const k of CRAFT_KINDS) {
    const g = craftGuild(state, k);
    if (!g) continue;
    if (day > 0 && day % GUILDE.electionDays === 0) guildElection(state, g);
    if (g.leaderId === state.playerId && g.treasury >= GUILDE.chefPay) transferMoney(state, P.o(g.id), P.c(state.playerId), GUILDE.chefPay);
  }
}

/** Le joueur maître de la guilde fixe la cotisation hebdomadaire. */
export function setGuildDues(state: GameState, dues: number): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const g = playerGuild(state);
  if (!g || g.leaderId !== state.playerId) return no('Seul le maître de la guilde fixe la cotisation.');
  const v = Math.max(GUILDE.duesMin, Math.min(GUILDE.duesMax, Math.round(dues)));
  const before = g.dues;
  g.dues = v;
  const p = player(state);
  // une cotisation plus lourde déplaît aux maîtres, une plus légère leur plaît
  for (const id of g.members) if (id !== p.id) modifyRelation(state, id, p.id, Math.sign(before - v) * 2, 0);
  return { ok: true, message: `La cotisation passe de ${before} à ${v} d par semaine.`, minutes: 0 };
}

/** Jours avant la prochaine élection du maître de la guilde. */
export function daysToElection(state: GameState): number {
  const day = toDate(state.time).day;
  return GUILDE.electionDays - (day % GUILDE.electionDays);
}

/** Les guildes de métier qui existent (pour l'affichage). */
export function craftGuilds(state: GameState): Organization[] {
  return CRAFT_KINDS.map(k => craftGuild(state, k)).filter((g): g is Organization => !!g);
}

/** Les membres vivants d'une guilde (pour l'affichage). */
export function guildMembers(state: GameState, g: Organization): Character[] {
  return g.members.map(id => state.characters[id]).filter(c => c?.alive);
}

