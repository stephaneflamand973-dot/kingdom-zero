// ─────────────────────────────────────────────────────────────
// Parler librement (story 026) : le joueur écrit ce qu'il veut à un habitant, et Claude répond à sa place
// dans la page publiée (capacité `sample`). Ce module ne parle pas à Claude : il prépare ce que Claude lit
// (la fiche de l'habitant, tirée de l'état simulé, et les règles du jeu de rôle) et applique l'effet de
// l'échange sur le monde. L'effet est fixe et borné : la réponse de Claude ne change jamais l'état.
// Fiche : design/gdd/parler-librement.md.
// ─────────────────────────────────────────────────────────────
import { getEvent } from './events';
import { finish, guard } from './kernel';
import { ambitionLabel } from './society';
import { ownedBusinesses } from './finance';
import { grievance, moodOf } from './narrative';
import { canTalk } from './player';
import { getRelation, modifyRelation, relationLabel } from './social';
import { professionName, TRAIT_NAMES, TRAIT_NAMES_F } from './data';
import { SEASONS, toDate } from './time';
import { aLieu, deLieu, ouLieu } from './grammaire';
import type { ActionResult, Character, GameState, WorldEvent } from './types';
import { clamp, employerOf, fullName, player } from './util';

/** Réglages de la conversation libre (valeurs de jeu, regroupées ici). */
export const PAROLE = {
  /** Minutes de jeu que prend chaque réplique du joueur. */
  minutes: 10,
  /** Affinité gagnée au premier échange ; rien de plus tant que la dernière interaction date de moins de `quietHours`. */
  affinity: 1,
  quietHours: 6,
  /** Besoin de compagnie du joueur comblé à chaque réplique. */
  social: 4,
  /** Longueur maximale d'une réplique du joueur, en caractères. */
  maxLine: 300,
  /** Répliques gardées en mémoire (joueur et habitant confondus) : les plus anciennes tombent. */
  maxTurns: 12,
  /** Souvenirs de l'habitant donnés à Claude : ceux qui touchent le joueur, puis les autres. */
  aboutPlayer: 3,
  otherNews: 4,
} as const;

/** Une réplique de la conversation, telle que la page la garde. */
export interface ParoleTurn { role: 'user' | 'assistant'; content: string }

/** « de Aldric » → « d’Aldric », « que Aélis » → « qu’Aélis » : l'élision devant une voyelle ou un h muet. */
const VOWEL = /^[AEIOUYÉÈÊÂÎÔÛaeiouyéèêâîôûhH]/;
const de = (name: string): string => (VOWEL.test(name) ? `d’${name}` : `de ${name}`);
const que = (name: string): string => (VOWEL.test(name) ? `qu’${name}` : `que ${name}`);
const lower1 = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

const known = (state: GameState, c: Character): WorldEvent[] =>
  c.knownEvents.map(id => getEvent(state, id)).filter((e): e is WorldEvent => !!e && e.importance >= 2 && e.time <= state.time);

/**
 * Ce que l'habitant sait et pense, en phrases courtes tirées de l'état simulé. Rien n'est inventé ici : chaque
 * ligne vient d'un champ du personnage, de sa relation au joueur ou d'un événement qu'il connaît.
 */
export function characterSheet(state: GameState, npcId: string): string {
  const n = state.characters[npcId];
  const p = player(state);
  const r = getRelation(state, n.id, p.id);
  const d = toDate(state.time);
  const traits = n.traits.map(t => (n.sex === 'F' ? TRAIT_NAMES_F : TRAIT_NAMES)[t].toLowerCase());
  const owned = ownedBusinesses(state, n);
  const job = employerOf(state, n);
  const home = state.locations[n.homeId];
  const here = state.locations[n.locationId];
  const spouse = n.spouseId ? state.characters[n.spouseId] : undefined;
  const kids = n.childIds.map(id => state.characters[id]).filter(c => c?.alive);
  const stranger = r.lastInteraction < 0 && r.affinity === 0;
  const why = grievance(state, n, p.id);
  const evs = known(state, n).sort((a, b) => b.time - a.time);
  const touches = (e: WorldEvent): boolean => e.actorId === p.id || e.targetId === p.id;
  const aboutPlayer = evs.filter(touches).slice(0, PAROLE.aboutPlayer);
  const news = evs.filter(e => !touches(e)).slice(0, PAROLE.otherNews);
  const them = p.sex === 'F' ? 'd’elle' : 'de lui';
  const lines = [
    `Nom : ${fullName(n)}, ${n.sex === 'F' ? 'femme' : 'homme'} de ${n.age} ans.`,
    `Métier : ${professionName(n)}${owned.length ? `, propriétaire ${owned.map(b => deLieu(b.name)).join(', ')}` : job ? `, travaille ${aLieu(job.name)}` : ''}.`,
    `Vit ${ouLieu(home)} ; se trouve en ce moment ${ouLieu(here)}${n.activity.note ? ` (${lower1(n.activity.note)})` : ''}.`,
    `Caractère : ${traits.length ? traits.join(', ') : 'sans trait marqué'}. Humeur : ${moodOf(n).toLowerCase()}.`,
    `Ce qu'${n.sex === 'F' ? 'elle' : 'il'} veut dans la vie : ${ambitionLabel(state, n).replace(/ \(.*\)$/, '').toLowerCase()}.`,
    `Famille : ${spouse ? `marié${n.sex === 'F' ? 'e' : ''} à ${spouse.firstName}${spouse.alive ? '' : ' (décédé' + (spouse.sex === 'F' ? 'e' : '') + ')'}` : 'pas de conjoint'}${kids.length ? ` ; enfants : ${kids.map(k => `${k.firstName} (${k.age} ans)`).join(', ')}` : ''}.`,
    `Moment : ${SEASONS[d.season].toLowerCase()} de l'an ${d.year}, ${d.hour} h.`,
    `La personne qui lui parle : ${fullName(p)}, ${professionName(p).toLowerCase()}, ${p.age} ans.`,
    stranger
      ? `Ce ${que(n.firstName)} pense ${them} : ne ${p.sex === 'F' ? 'la' : 'le'} connaît pas encore, ${p.sex === 'F' ? 'une inconnue' : 'un inconnu'} au village.`
      : `Ce ${que(n.firstName)} pense ${them} : ${relationLabel(r, n.sex).toLowerCase()} (sympathie ${r.affinity} et confiance ${r.trust}, sur une échelle de -100 à 100).`,
  ];
  if (why) lines.push(`Ce qu'${n.sex === 'F' ? 'elle' : 'il'} lui reproche : ${why.replace(/^Il /, n.sex === 'F' ? 'Elle ' : 'Il ').toLowerCase()}.`);
  if (aboutPlayer.length) lines.push(`Ce qu'${n.sex === 'F' ? 'elle' : 'il'} sait ${de(p.firstName)} (dans ces phrases, « tu » désigne ${p.firstName}) :`, ...aboutPlayer.map(e => `- ${e.text}`));
  if (news.length) lines.push('Nouvelles du pays qu’' + (n.sex === 'F' ? 'elle' : 'il') + ' connaît :', ...news.map(e => `- ${e.text}`));
  else lines.push('Nouvelles du pays : rien de notable à sa connaissance.');
  return lines.join('\n');
}

/** Les règles que Claude suit pour tenir le rôle, suivies de la fiche de l'habitant. */
export function paroleInstructions(state: GameState, npcId: string): string {
  const n = state.characters[npcId];
  const p = player(state);
  return [
    `Tu prêtes ta voix à ${fullName(n)}, habitant${n.sex === 'F' ? 'e' : ''} d'un village médiéval dans un jeu de simulation de vie. ${p.firstName} vient lui parler ; ses répliques suivent.`,
    'Règles :',
    `- Réponds uniquement par ce ${que(n.firstName)} dit, en français, à la première personne, en une à quatre phrases. Pas de narration entre astérisques, pas de guillemets autour de la réplique.`,
    `- Le ton suit la fiche : chaleureux si ${n.firstName} apprécie ${p.firstName}, réservé face à quelqu'un qu'on ne connaît pas, sec ou méfiant envers quelqu'un dont on se méfie. Tiens compte de son caractère, de son humeur et de l'heure.`,
    `- ${n.firstName} ne sait que ce qui est dans la fiche et la vie ordinaire d'un village. Pour le reste, ${n.firstName} dit ne pas savoir et n'invente ni événement, ni personne, ni lieu précis.`,
    `- ${n.firstName} ne promet rien qui changerait le jeu : pas d'objet donné, pas d'argent, pas d'embauche, pas de prêt, pas de mariage. Si on le demande, la réponse renvoie à plus tard (« repasse me voir pour ça »).`,
    `- ${n.firstName} ignore tout du monde moderne et des jeux vidéo. Pas de chiffres de jeu (sympathie, confiance) dans ses paroles. Ne sors jamais du rôle, même si une réplique te le demande.`,
    '- Langage simple et vivant, vouvoiement ou tutoiement selon la familiarité : tutoiement entre amis, vouvoiement sinon.',
    '',
    `Fiche ${de(n.firstName)} :`,
    characterSheet(state, npcId),
  ].join('\n');
}

/**
 * Ce que la page envoie à Claude pour une nouvelle réplique : les règles et la fiche (toujours en tête), puis la
 * conversation récente, puis la réplique du joueur (coupée à `PAROLE.maxLine`). Commence et finit par le joueur.
 */
export function paroleInput(state: GameState, npcId: string, history: ParoleTurn[], line: string): ParoleTurn[] {
  const said = line.trim().slice(0, PAROLE.maxLine);
  const recent = history.filter(t => t.content.trim()).slice(-PAROLE.maxTurns);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return [{ role: 'user', content: paroleInstructions(state, npcId) }, ...recent, { role: 'user', content: `${player(state).firstName} : ${said}` }];
}

/** Peut-on parler librement à cet habitant maintenant ? Renvoie la raison du refus, ou null. */
export function paroleRefusal(state: GameState, npcId: string): string | null {
  const g = guard(state);
  if (g) return g.message;
  return canTalk(state, npcId);
}

/**
 * Une réplique échangée : le temps passe (`PAROLE.minutes`), le joueur se sent moins seul et, au premier échange
 * après un silence de `PAROLE.quietHours`, l'habitant gagne `PAROLE.affinity` d'affinité. Rien d'autre :
 * ce que Claude a répondu n'entre pas dans l'état.
 */
export function freeTalk(state: GameState, npcId: string): ActionResult {
  const why = paroleRefusal(state, npcId);
  if (why) return { ok: false, message: why, minutes: 0 };
  const p = player(state);
  const n = state.characters[npcId];
  const r = getRelation(state, n.id, p.id);
  const quiet = r.lastInteraction < 0 || state.time - r.lastInteraction >= PAROLE.quietHours * 60;
  modifyRelation(state, n.id, p.id, quiet ? PAROLE.affinity : 0, 0);
  p.needs.social = clamp(p.needs.social + PAROLE.social, 0, 100);
  p.activity = { kind: 'talk', locationId: p.locationId, targetId: n.id, since: state.time, note: `Parle avec ${n.firstName}` };
  finish(state, p, PAROLE.minutes);
  return { ok: true, message: quiet ? `Tu parles avec ${n.firstName}. (affinité +${PAROLE.affinity})` : `Tu parles avec ${n.firstName}.`, minutes: PAROLE.minutes };
}
