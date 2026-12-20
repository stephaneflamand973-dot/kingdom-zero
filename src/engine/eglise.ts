// ─────────────────────────────────────────────────────────────
// L'Église (story 030) : une carrière au service de la paroisse. Sacristain d'abord (servir à l'église),
// clerc ensuite (faire l'école aux enfants du lieu), curé enfin (dîme, sermon du dimanche, mariages bénis,
// aumône, asile), et abbé au sommet (la dîme et le sermon sur toutes les terres du seigneur).
// Rien ne change dans le monde tant que le joueur n'est pas entré au service de l'Église.
// Fiche : design/gdd/eglise.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { logEvent } from './events';
import { finish, guard } from './kernel';
import { gainXp } from './skills';
import { getRelation, modifyRelation } from './social';
import { MIN_PER_DAY, toDate } from './time';
import type { ActionResult, Character, GameState, Settlement } from './types';
import { aliveCharacters, fullName, player, residents, settlementIdOf } from './util';

/** Réglages de l'Église (valeurs de jeu, regroupées ici). */
export const EGLISE = {
  /** Âge minimal pour entrer au service de l'Église. */
  minAge: 14,
  /** Service gagné par heure à servir à l'église ; durée d'un service. */
  servePerHour: 2, serveHours: 2,
  /** Service exigé pour chaque rang ; jours de cure avant de prétendre à l'abbaye ; estime du seigneur exigée. */
  ranks: { clerc: 40, cure: 200, abbe: 600 }, abbeDays: 112, abbeAffinity: 30,
  /** École : âges des écoliers, gestion gagnée par chacun, écolage payé par un parent qui a au moins parentMinMoney. */
  childMinAge: 6, childMaxAge: 13, schoolXp: 2, schoolFee: 1, parentMinMoney: 5, parentAffinity: 2, schoolService: 3, schoolMinutes: 120,
  /** Écrivain public (clerc ou plus, une fois par jour, 2 h) : les writingClients habitants les plus aisés (au moins
   *  writingMin d) paient writingFee chacun pour une lettre, un compte, un contrat. */
  writingClients: 3, writingFee: 2, writingMin: 30, writingAffinity: 1, writingService: 2, writingMinutes: 120,
  /** Dîme du lundi : titheRate de la bourse, arrondi en dessous et plafonné, pour chaque adulte d'au moins titheAge ans
   *  (1 d dès 50 d en bourse, 2 d dès 100 d : les pauvres ne paient rien). */
  titheRate: 0.02, titheCap: 2, titheAge: 16,
  /** Sermon du dimanche (8 h à 12 h) : effet sur la grogne pendant sermonDays jours = base + charisme × perCharisme. */
  sermonBase: 3, sermonPerCharisme: 0.5, sermonDays: 7, sermonMinutes: 60, sermonService: 4,
  /** Sermon de paix : +1 d'affinité des habitants ; sermon contre les puissants : +2 des habitants, −10 du seigneur. */
  peaceAffinity: 1, angryAffinity: 2, angryLord: -10,
  /** Mariage béni par le curé de la paroisse : casuel payé par le plus aisé, estime des époux. */
  weddingFee: 5, weddingAffinity: 3,
  /** Aumône : somme donnée, part par pauvre, bourse sous laquelle on est pauvre, estime gagnée, service. */
  almsAmount: 10, almsShare: 2, almsPoor: 10, almsAffinity: 4, almsService: 2,
  /** Asile : jours de protection, estime perdue du seigneur, estime et confiance gagnées du réfugié. */
  asylumDays: 7, asylumLord: -8, asylumAffinity: 15, asylumTrust: 10,
} as const;

/** Rangs : 1 sacristain, 2 clerc, 3 curé (prieure pour une femme), 4 abbé (abbesse). */
export type ChurchRank = 1 | 2 | 3 | 4;

/** Le titre d'église d'un personnage, ou undefined. */
export function churchTitle(c: Character): string | undefined {
  const r = c.church?.rank, f = c.sex === 'F';
  if (!r) return undefined;
  return [f ? 'Sacristine' : 'Sacristain', f ? 'Clergesse' : 'Clerc', f ? 'Prieure' : 'Curé', f ? 'Abbesse' : 'Abbé'][r - 1];
}

/** « la cure » ou « le prieuré » : la charge de rang 3. */
export function cureName(c: Character): string {
  return c.sex === 'F' ? 'le prieuré' : 'la cure';
}

/** La paroisse du joueur (localité), s'il sert l'Église. */
export function parishOf(state: GameState, c: Character): Settlement | undefined {
  return c.church ? state.settlements[c.church.parishId] : undefined;
}

/** Les localités où s'exerce la charge : la paroisse ; pour un abbé, toutes les terres du seigneur de la paroisse. */
export function churchLands(state: GameState, c: Character): Settlement[] {
  const st = parishOf(state, c);
  if (!st || (c.church?.rank ?? 0) < 3) return [];
  if (c.church!.rank < 4) return [st];
  return state.settlementOrder.map(id => state.settlements[id]).filter(s => s.lordHouseId === st.lordHouseId);
}

/** Le joueur est-il sur la place de sa paroisse ? */
function atParishSquare(state: GameState, c: Character): boolean {
  const st = parishOf(state, c);
  return !!st && c.locationId === st.squareId;
}

/** Ajoute du service et annonce le passage au rang de clerc (automatique). */
function addService(state: GameState, p: Character, n: number): string {
  const ch = p.church!;
  ch.service += n;
  if (ch.rank === 1 && ch.service >= EGLISE.ranks.clerc) {
    ch.rank = 2;
    logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: p.locationId, witnesses: [],
      text: `${fullName(p)} devient ${churchTitle(p)!.toLowerCase()} de ${parishOf(state, p)!.name} : ${p.sex === 'F' ? 'elle' : 'il'} sait lire et écrire.` });
    return ` Tu es désormais ${churchTitle(p)!.toLowerCase()} : tu peux écrire pour les gens et faire l’école aux enfants.`;
  }
  return '';
}

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Pourquoi le joueur ne peut pas entrer au service de l'Église ici (undefined s'il le peut). */
export function joinRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const st = state.settlements[settlementIdOf(state, p.locationId)];
  if (p.church) return `Tu sers déjà l’Église à ${parishOf(state, p)?.name}.`;
  if (!st || p.locationId !== st.squareId) return 'On entre au service de l’Église sur la place, devant l’église.';
  if (p.age < EGLISE.minAge) return `Il faut avoir ${EGLISE.minAge} ans.`;
  if (state.wanted.some(w => w.characterId === p.id)) return 'Un homme recherché ne sert pas la messe.';
  return undefined;
}

/** Entrer au service de l'église de la localité où l'on se trouve, comme sacristain. */
export function joinChurch(state: GameState): ActionResult {
  const why = joinRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = state.settlements[settlementIdOf(state, p.locationId)];
  p.church = { rank: 1, parishId: st.id, service: 0, since: toDate(state.time).day };
  logEvent(state, { type: 'title', actorId: p.id, importance: 2, locationId: p.locationId, witnesses: [],
    text: `${fullName(p)} entre au service de l’église de ${st.name}.` });
  finish(state, p, 30);
  return { ok: true, message: `Tu entres au service de l’église de ${st.name} : ${churchTitle(p)!.toLowerCase()}. Sers à l’église pour apprendre ; à ${EGLISE.ranks.clerc} de service, tu seras ${p.sex === 'F' ? 'clergesse' : 'clerc'}.`, minutes: 30 };
}

/** Quitter le service de l'Église (le rang est perdu). */
export function leaveChurch(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if (!p.church) return no('Tu ne sers pas l’Église.');
  const st = parishOf(state, p)!;
  const was = churchTitle(p)!.toLowerCase();
  p.church = undefined;
  logEvent(state, { type: 'title', actorId: p.id, importance: 2, locationId: p.locationId, witnesses: [],
    text: `${fullName(p)} quitte l’église de ${st.name}, où ${p.sex === 'F' ? 'elle' : 'il'} était ${was}.` });
  return { ok: true, message: `Tu quittes le service de l’église de ${st.name}.`, minutes: 0 };
}

/** Servir à l'église (2 h, de jour, sur la place de sa paroisse) : le service monte. */
export function serveChurch(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if (!p.church) return no('Tu ne sers pas l’Église.');
  if (!atParishSquare(state, p)) return no(`Ton église est sur la place de ${parishOf(state, p)!.name}.`);
  const h = toDate(state.time).hour;
  if (h < 6 || h >= 20) return no('L’église est fermée la nuit.');
  const hours = Math.min(EGLISE.serveHours, 20 - h);
  p.activity = { kind: 'train', locationId: p.locationId, since: state.time, note: 'Sert à l’église' };
  gainXp(state, p, 'diplomatie', 0.5 * hours);
  const gain = EGLISE.servePerHour * hours;
  const rank = addService(state, p, gain);
  finish(state, p, hours * 60);
  return { ok: true, message: `Tu sers à l’église pendant ${hours} h : cierges, nappes, cloches. Service +${gain} (${p.church.service}).${rank}`, minutes: hours * 60 };
}

/** Les enfants en âge d'aller à l'école dans une localité. */
export function pupilsOf(state: GameState, settlementId: string): Character[] {
  return residents(state, settlementId).filter(c => c.age >= EGLISE.childMinAge && c.age <= EGLISE.childMaxAge);
}

/** Faire l'école (2 h, une fois par jour, clerc ou plus) : les enfants apprennent à lire et compter ; un parent paie. */
export function holdSchool(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if ((p.church?.rank ?? 0) < 2) return no(`Il faut être ${p.sex === 'F' ? 'clergesse' : 'clerc'} pour faire l’école.`);
  if (!atParishSquare(state, p)) return no(`L’école se tient à l’église de ${parishOf(state, p)!.name}.`);
  const d = toDate(state.time);
  if (d.hour < 7 || d.hour >= 17) return no('L’école se tient de jour, de 7 h à 17 h.');
  if (p.church!.schoolDay === d.day) return no('Tu as déjà fait l’école aujourd’hui.');
  const kids = pupilsOf(state, p.church!.parishId);
  if (!kids.length) return no('Il n’y a pas d’enfant en âge d’aller à l’école ici.');
  p.church!.schoolDay = d.day;
  let paid = 0;
  const payers = new Set<string>();
  for (const k of kids) {
    gainXp(state, k, 'gestion', EGLISE.schoolXp);
    const parent = k.parentIds.map(id => state.characters[id]).find(x => x?.alive && !x.isPlayer && x.money >= EGLISE.parentMinMoney);
    if (!parent) continue;
    transferMoney(state, P.c(parent.id), P.c(p.id), EGLISE.schoolFee);
    paid += EGLISE.schoolFee;
    if (!payers.has(parent.id)) modifyRelation(state, parent.id, p.id, EGLISE.parentAffinity, 0);
    payers.add(parent.id);
  }
  p.activity = { kind: 'work', locationId: p.locationId, since: state.time, note: 'Fait l’école' };
  gainXp(state, p, 'gestion', 1);
  const rank = addService(state, p, EGLISE.schoolService);
  finish(state, p, EGLISE.schoolMinutes);
  return { ok: true, message: `Tu fais l’école à ${kids.length} enfant${kids.length > 1 ? 's' : ''} : lettres et chiffres. ${paid ? `Les parents te donnent ${paid} d.` : 'Personne n’a de quoi payer.'}${rank}`, minutes: EGLISE.schoolMinutes };
}

/** Écrire pour les gens (2 h, une fois par jour, clerc ou plus) : lettres, comptes et contrats des habitants aisés. */
export function writeLetters(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if ((p.church?.rank ?? 0) < 2) return no(`Il faut savoir lire et écrire : être ${p.sex === 'F' ? 'clergesse' : 'clerc'}.`);
  if (!atParishSquare(state, p)) return no(`On vient te trouver à l’église de ${parishOf(state, p)!.name}.`);
  const d = toDate(state.time);
  if (d.hour < 7 || d.hour >= 19) return no('On vient te trouver de jour, de 7 h à 19 h.');
  if (p.church!.writingDay === d.day) return no('Tu as déjà tenu l’écritoire aujourd’hui.');
  const clients = residents(state, p.church!.parishId).filter(c => c.age >= 16 && c.money >= EGLISE.writingMin && (c.jailedUntil ?? 0) <= state.time)
    .sort((a, b) => b.money - a.money || (a.id < b.id ? -1 : 1)).slice(0, EGLISE.writingClients);
  if (!clients.length) return no('Personne n’a de quoi payer un écrit en ce moment.');
  p.church!.writingDay = d.day;
  for (const c of clients) {
    transferMoney(state, P.c(c.id), P.c(p.id), EGLISE.writingFee);
    modifyRelation(state, c.id, p.id, EGLISE.writingAffinity, EGLISE.writingAffinity);
  }
  p.activity = { kind: 'work', locationId: p.locationId, since: state.time, note: 'Écrit pour les gens' };
  gainXp(state, p, 'gestion', 1);
  const rank = addService(state, p, EGLISE.writingService);
  finish(state, p, EGLISE.writingMinutes);
  const what = ['une lettre', 'un compte', 'un contrat'];
  return { ok: true, message: `Tu tiens l’écritoire : ${clients.map((c, i) => `${what[i % 3]} pour ${c.firstName}`).join(', ')}. ${clients.length * EGLISE.writingFee} d.${rank}`, minutes: EGLISE.writingMinutes };
}

/** Pourquoi le joueur ne peut pas recevoir la cure (undefined s'il le peut). */
export function cureRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const ch = p.church;
  if (!ch || ch.rank !== 2) return `Il faut d’abord être ${p.sex === 'F' ? 'clergesse' : 'clerc'}.`;
  if (!atParishSquare(state, p)) return `On demande ${cureName(p)} à l’église de ${parishOf(state, p)!.name}.`;
  if (ch.service < EGLISE.ranks.cure) return `Il faut ${EGLISE.ranks.cure} de service (tu en as ${ch.service}).`;
  const spouse = p.spouseId ? state.characters[p.spouseId] : undefined;
  if (spouse?.alive) return `${p.sex === 'F' ? 'Une prieure' : 'Un curé'} ne peut pas être marié${p.sex === 'F' ? 'e' : ''}.`;
  return undefined;
}

/** Recevoir la cure de sa paroisse (le prieuré pour une femme) : dîme, sermon, mariages, aumône, asile. */
export function takeCure(state: GameState): ActionResult {
  const why = cureRefusal(state); if (why) return no(why);
  const p = player(state);
  const st = parishOf(state, p)!;
  p.church!.rank = 3;
  p.church!.cureDay = toDate(state.time).day;
  logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: st.squareId, witnesses: residents(state, st.id).map(c => c.id),
    text: `${fullName(p)} reçoit ${cureName(p)} de ${st.name}.` });
  finish(state, p, 60);
  return { ok: true, message: `Tu reçois ${cureName(p)} de ${st.name}. Chaque lundi, la dîme ; le dimanche matin, le sermon ; tu bénis les mariages, fais l’aumône et peux donner asile.`, minutes: 60 };
}

/** Pourquoi le joueur ne peut pas devenir abbé (undefined s'il le peut). */
export function abbeyRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const ch = p.church;
  if (!ch || ch.rank !== 3) return `Il faut d’abord tenir ${cureName(p)}.`;
  if (!atParishSquare(state, p)) return `On demande l’abbaye à l’église de ${parishOf(state, p)!.name}.`;
  const days = toDate(state.time).day - (ch.cureDay ?? 0);
  if (days < EGLISE.abbeDays) return `Il faut ${EGLISE.abbeDays} jours de ${p.sex === 'F' ? 'prieuré' : 'cure'} (tu en as ${days}).`;
  if (ch.service < EGLISE.ranks.abbe) return `Il faut ${EGLISE.ranks.abbe} de service (tu en as ${ch.service}).`;
  const house = state.orgs[parishOf(state, p)!.lordHouseId];
  const lord = house?.leaderId ? state.characters[house.leaderId] : undefined;
  if (!lord?.alive) return 'Il faut l’appui d’un seigneur, et la paroisse n’en a pas.';
  if (lord.isPlayer) return undefined;
  const a = getRelation(state, lord.id, p.id).affinity;
  if (a < EGLISE.abbeAffinity) return `Il faut l’appui de ${fullName(lord)} (affinité ${a}/${EGLISE.abbeAffinity}).`;
  return undefined;
}

/** Devenir abbé (abbesse) : la dîme et le sermon s'étendent à toutes les terres du seigneur de la paroisse. */
export function takeAbbey(state: GameState): ActionResult {
  const why = abbeyRefusal(state); if (why) return no(why);
  const p = player(state);
  p.church!.rank = 4;
  const lands = churchLands(state, p);
  logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: p.locationId, witnesses: aliveCharacters(state).map(c => c.id),
    text: `${fullName(p)} est fait${p.sex === 'F' ? 'e abbesse' : ' abbé'} : ${lands.length} paroisse${lands.length > 1 ? 's' : ''} relèvent de ${p.sex === 'F' ? 'elle' : 'lui'}.` });
  finish(state, p, 60);
  return { ok: true, message: `Te voilà ${churchTitle(p)!.toLowerCase()}. La dîme et le sermon valent désormais pour ${lands.map(s => s.name).join(', ')}.`, minutes: 60 };
}

/** Pourquoi le joueur ne peut pas prêcher maintenant (undefined s'il le peut). */
export function sermonRefusal(state: GameState): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  if ((p.church?.rank ?? 0) < 3) return `Seul${p.sex === 'F' ? 'e' : ''} ${p.sex === 'F' ? 'une prieure' : 'un curé'} prêche.`;
  if (!atParishSquare(state, p)) return `On prêche à l’église de ${parishOf(state, p)!.name}.`;
  const d = toDate(state.time);
  if (d.weekday !== 6 || d.hour < 8 || d.hour >= 12) return 'On prêche le dimanche matin, de 8 h à midi.';
  if (p.church!.sermonDay === d.day) return 'Tu as déjà prêché ce dimanche.';
  return undefined;
}

/** Force d'un sermon sur la grogne. */
export function sermonPower(p: Character): number {
  return Math.round(EGLISE.sermonBase + p.attributes.charisme * EGLISE.sermonPerCharisme);
}

/** Prêcher le dimanche : la paix (la grogne baisse) ou contre les puissants (la grogne monte, le seigneur s'en souvient). */
export function preach(state: GameState, kind: 'paix' | 'colere'): ActionResult {
  const why = sermonRefusal(state); if (why) return no(why);
  const p = player(state);
  const day = toDate(state.time).day;
  const power = sermonPower(p) * (kind === 'paix' ? 1 : -1);
  p.church!.sermonDay = day;
  const lands = churchLands(state, p);
  for (const st of lands) {
    st.sermon = { day, power };
    for (const c of residents(state, st.id)) modifyRelation(state, c.id, p.id, kind === 'paix' ? EGLISE.peaceAffinity : EGLISE.angryAffinity, 0);
  }
  const lords = new Set(lands.map(s => state.orgs[s.lordHouseId]?.leaderId).filter((x): x is string => !!x && x !== p.id));
  if (kind === 'colere') for (const id of lords) modifyRelation(state, id, p.id, EGLISE.angryLord, EGLISE.angryLord);
  gainXp(state, p, 'diplomatie', 2);
  const rank = addService(state, p, EGLISE.sermonService);
  logEvent(state, { type: 'sermon', actorId: p.id, importance: 2, locationId: p.locationId, witnesses: lands.flatMap(s => residents(state, s.id).map(c => c.id)),
    text: kind === 'paix' ? `${fullName(p)} prêche la patience et la paix.` : `${fullName(p)} tonne en chaire contre les puissants qui pressurent les pauvres.` });
  finish(state, p, EGLISE.sermonMinutes);
  const where = lands.length > 1 ? `dans ${lands.length} paroisses` : `à ${lands[0].name}`;
  return { ok: true, message: kind === 'paix'
    ? `Tu prêches la paix : la grogne baissera de ${Math.abs(power)} ${where} cette semaine.${rank}`
    : `Tu tonnes contre les puissants : la grogne montera de ${Math.abs(power)} ${where} cette semaine. Les petites gens t’aiment ; le seigneur, moins.${rank}`, minutes: EGLISE.sermonMinutes };
}

/** Ce que le sermon de la semaine retranche à la grogne (négatif s'il l'attise). Utilisé par computeUnrest. */
export function sermonRelief(state: GameState, st: Settlement): number {
  if (!st.sermon) return 0;
  return toDate(state.time).day - st.sermon.day < EGLISE.sermonDays ? st.sermon.power : 0;
}

/** Faire l'aumône (sur la place de sa paroisse) : quelques deniers aux plus pauvres. */
export function giveAlms(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  if ((p.church?.rank ?? 0) < 3) return no(`L’aumône de la paroisse est l’affaire ${p.sex === 'F' ? 'de la prieure' : 'du curé'}.`);
  if (!atParishSquare(state, p)) return no(`On fait l’aumône sur la place de ${parishOf(state, p)!.name}.`);
  if (p.money < EGLISE.almsAmount) return no(`Il te faut ${EGLISE.almsAmount} d.`);
  const poor = residents(state, p.church!.parishId).filter(c => c.money < EGLISE.almsPoor && (c.jailedUntil ?? 0) <= state.time)
    .sort((a, b) => b.needs.hunger - a.needs.hunger || a.money - b.money || (a.id < b.id ? -1 : 1))
    .slice(0, Math.floor(EGLISE.almsAmount / EGLISE.almsShare));
  if (!poor.length) return no('Personne n’est dans le besoin ici en ce moment.');
  for (const c of poor) {
    transferMoney(state, P.c(p.id), P.c(c.id), EGLISE.almsShare);
    modifyRelation(state, c.id, p.id, EGLISE.almsAffinity, EGLISE.almsAffinity);
  }
  const rank = addService(state, p, EGLISE.almsService);
  logEvent(state, { type: 'help', actorId: p.id, importance: 2, locationId: p.locationId, witnesses: poor.map(c => c.id),
    text: `${fullName(p)} fait l’aumône à ${poor.length} pauvre${poor.length > 1 ? 's' : ''} sur la place.` });
  finish(state, p, 30);
  return { ok: true, message: `Tu donnes ${poor.length * EGLISE.almsShare} d à ${poor.map(c => c.firstName).join(', ')}.${rank}`, minutes: 30 };
}

/** Pourquoi le joueur ne peut pas donner asile à cet habitant (undefined s'il le peut). */
export function asylumRefusal(state: GameState, npcId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const n = state.characters[npcId];
  if ((p.church?.rank ?? 0) < 3) return `Seul${p.sex === 'F' ? 'e' : ''} ${p.sex === 'F' ? 'une prieure' : 'un curé'} donne asile.`;
  if (!n?.alive || n.locationId !== p.locationId) return 'Cette personne n’est pas là.';
  if (!state.wanted.some(w => w.characterId === n.id)) return `${n.firstName} n’est pas recherché${n.sex === 'F' ? 'e' : ''}.`;
  const lands = churchLands(state, p);
  if (!lands.some(s => s.id === settlementIdOf(state, p.locationId))) return 'Tu ne peux donner asile que dans ta paroisse.';
  if ((n.sanctuaryUntil ?? 0) > state.time) return `${n.firstName} est déjà sous la protection de l’église.`;
  return undefined;
}

/** Donner asile à un recherché : les gardes ne l'arrêtent pas dans la localité pendant une semaine. */
export function grantAsylum(state: GameState, npcId: string): ActionResult {
  const why = asylumRefusal(state, npcId); if (why) return no(why);
  const p = player(state);
  const n = state.characters[npcId];
  const sid = settlementIdOf(state, p.locationId);
  n.sanctuaryUntil = state.time + EGLISE.asylumDays * MIN_PER_DAY;
  n.sanctuaryAt = sid;
  modifyRelation(state, n.id, p.id, EGLISE.asylumAffinity, EGLISE.asylumTrust);
  const lord = state.orgs[state.settlements[sid].lordHouseId]?.leaderId;
  if (lord && lord !== p.id) modifyRelation(state, lord, p.id, EGLISE.asylumLord, EGLISE.asylumLord);
  logEvent(state, { type: 'asylum', actorId: p.id, targetId: n.id, importance: 2, locationId: p.locationId, witnesses: residents(state, sid).map(c => c.id),
    text: `${fullName(p)} donne asile à ${fullName(n)}, que les gardes recherchent.` });
  finish(state, p, 15);
  return { ok: true, message: `Tu donnes asile à ${n.firstName} : pendant ${EGLISE.asylumDays} jours, les gardes ne l’arrêteront pas à ${state.settlements[sid].name}. Le seigneur ne l’apprécie pas.`, minutes: 15 };
}

/** Un habitant est-il protégé par l'asile de l'église là où il se trouve ? (utilisé par la justice) */
export function inSanctuary(state: GameState, c: Character): boolean {
  return (c.sanctuaryUntil ?? 0) > state.time && c.sanctuaryAt === settlementIdOf(state, c.locationId);
}

/** Mariage dans la paroisse d'un curé joueur : il le bénit, reçoit le casuel du plus aisé. Texte à ajouter, ou ''. */
export function churchWedding(state: GameState, a: Character, b: Character, sid: string): string {
  if (a.isPlayer || b.isPlayer) return '';
  const p = state.characters[state.playerId];
  if (!p?.alive || !churchLands(state, p).some(s => s.id === sid)) return '';
  const rich = a.money >= b.money ? a : b;
  const fee = Math.min(EGLISE.weddingFee, rich.money);
  if (fee > 0) transferMoney(state, P.c(rich.id), P.c(p.id), fee);
  for (const c of [a, b]) modifyRelation(state, c.id, p.id, EGLISE.weddingAffinity, 0);
  return ` ; ${fullName(p)} bénit leur union${fee ? ` (${fee} d)` : ''}`;
}

/** Chaque lundi : la dîme des paroisses du joueur curé ou abbé (un peu de la bourse des adultes aisés). */
export function titheWeek(state: GameState): void {
  const p = state.characters[state.playerId];
  if (!p?.alive || (p.church?.rank ?? 0) < 3) return;
  let total = 0, payers = 0;
  for (const st of churchLands(state, p)) for (const c of residents(state, st.id)) {
    if (c.age < EGLISE.titheAge) continue;
    const t = Math.min(EGLISE.titheCap, Math.floor(c.money * EGLISE.titheRate));
    if (t <= 0) continue;
    transferMoney(state, P.c(c.id), P.c(p.id), t);
    total += t; payers++;
  }
  if (total) logEvent(state, { type: 'tithe', actorId: p.id, importance: 1, witnesses: [],
    text: `La dîme de la semaine : ${total} d, versés par ${payers} paroissien${payers > 1 ? 's' : ''}.` });
}
