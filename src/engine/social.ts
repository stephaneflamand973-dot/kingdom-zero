// ─────────────────────────────────────────────────────────────
// Relations sociales, interactions entre PNJ, circulation des rumeurs, réputation.
// ─────────────────────────────────────────────────────────────
import { getEvent, learnEvent, logEvent } from './events';
import { chance, rand, shuffled } from './rng';
import type { Character, GameState, Relation, WorldEvent } from './types';
import { clamp, fullName, hasTrait, residents, settlementIdOf } from './util';
import { ouLieu } from './grammaire';

const NEUTRAL: Relation = { affinity: 0, trust: 0, lastInteraction: -1 };

/** Paliers « Apprécié » et « Mal vu » de la réputation (story 006 : ils ouvrent ou ferment l'embauche). */
export const REP_GOOD = 12;
export const REP_BAD = -12;
/** Part de la réputation locale du joueur dont part un habitant qui le rencontre pour la première fois (story 006). */
export const REP_FIRST_IMPRESSION = 0.5;

/**
 * Relation de `fromId` envers `toId`, créée si elle n'existe pas. Le nom précède le joueur (story 006) :
 * un habitant qui le rencontre part d'une part de sa réputation dans sa localité ; entre PNJ, on part de zéro.
 */
export function ensureRelation(state: GameState, fromId: string, toId: string, since = -1): Relation {
  const c = state.characters[fromId];
  const had = c.relations[toId];
  if (had) return had;
  let start = 0;
  if (toId === state.playerId && fromId !== toId && !c.isPlayer && c.homeId) {
    start = Math.round(REP_FIRST_IMPRESSION * localReputation(state, toId, settlementIdOf(state, c.homeId)).score);
  }
  return (c.relations[toId] = { affinity: start, trust: start, lastInteraction: since });
}

/** Opinion de `fromId` envers `toId` (asymétrique). */
export function getRelation(state: GameState, fromId: string, toId: string): Relation {
  // une copie : écrire dans la relation « neutre » partagée rendait tous les inconnus amoureux (playtest C110)
  return state.characters[fromId]?.relations[toId] ?? { ...NEUTRAL };
}

export function modifyRelation(state: GameState, fromId: string, toId: string, dAffinity: number, dTrust: number): Relation {
  const c = state.characters[fromId];
  if (!c || fromId === toId) return NEUTRAL;
  const r = ensureRelation(state, fromId, toId);
  // phase 9 : un beau parleur gagne les cœurs plus vite
  if (dAffinity > 0 && state.characters[toId]?.perks?.includes('beau_parleur')) dAffinity *= 1.5;
  r.affinity = Math.round(clamp(r.affinity + dAffinity, -100, 100));
  r.trust = Math.round(clamp(r.trust + dTrust, -100, 100));
  r.lastInteraction = state.time;
  return r;
}

export function relationLabel(r: Relation, sex?: 'M' | 'F'): string {
  // accordé à la personne qui juge (playtest C113 : « Perrine pense de toi : Rival »)
  const e = sex === 'F' ? 'e' : '';
  const a = r.affinity;
  if (a >= 60) return `Ami${e} proche`;
  if (a >= 30) return `Ami${e}`;
  if (a >= 10) return `Cordial${e}`;
  if (a > -10) return 'Neutre';
  if (a > -30) return `Méfiant${e}`;
  if (a > -60) return `Rival${e}`;
  return `Ennemi${e}`;
}

/** Compatibilité de tempérament entre deux personnes (-1..1). */
export function compatibility(a: Character, b: Character): number {
  let s = 0;
  if (hasTrait(a, 'sociable') && hasTrait(b, 'sociable')) s += 0.4;
  if (hasTrait(a, 'colerique') || hasTrait(b, 'colerique')) s -= 0.35;
  if (hasTrait(a, 'honnete') && hasTrait(b, 'malhonnete')) s -= 0.3;
  if (hasTrait(b, 'honnete') && hasTrait(a, 'malhonnete')) s -= 0.3;
  if (hasTrait(a, 'genereux') || hasTrait(b, 'genereux')) s += 0.2;
  if (hasTrait(a, 'travailleur') && hasTrait(b, 'paresseux')) s -= 0.2;
  if (a.profession === b.profession) s += 0.15;
  return clamp(s, -1, 1);
}

/** Effet d'un événement appris sur l'opinion du témoin envers l'acteur. */
/** Le témoin est-il visé par ce geste ? `data.against` nomme la personne visée, `data.gang` sa bande (story 019). */
function isAgainst(state: GameState, knowerId: string, ev: WorldEvent): boolean {
  if (ev.data?.against === knowerId) return true;
  const gang = typeof ev.data?.gang === 'string' ? state.orgs[ev.data.gang] : undefined;
  return !!gang?.members.includes(knowerId);
}

export function applyBeliefEffect(state: GameState, knowerId: string, ev: WorldEvent): void {
  if (!ev.actorId || ev.actorId === knowerId) return;
  switch (ev.type) {
    case 'theft_caught': modifyRelation(state, knowerId, ev.actorId, -10, -22); break;
    case 'help': case 'gift':
      if (ev.targetId === knowerId) break;
      // un geste fait contre quelqu'un (story 019 : une plainte, une somme rendue) : la personne visée et sa bande le prennent mal
      if (isAgainst(state, knowerId, ev)) modifyRelation(state, knowerId, ev.actorId, -4, -3);
      else modifyRelation(state, knowerId, ev.actorId, 4, 3);
      break;
    case 'insult': if (ev.targetId !== knowerId) modifyRelation(state, knowerId, ev.actorId, -3, -1); break;
    case 'fire': modifyRelation(state, knowerId, ev.actorId, -2, -1); break;
    case 'unpaid': modifyRelation(state, knowerId, ev.actorId, -2, -4); break;
    case 'fine': break;
    case 'default': modifyRelation(state, knowerId, ev.actorId, -2, -12); break;
    case 'loan_repaid': if (ev.targetId !== knowerId) modifyRelation(state, knowerId, ev.actorId, 0, 4); break;
    case 'work_praise': case 'order_done': modifyRelation(state, knowerId, ev.actorId, 1, 3); break;
    case 'order_failed': modifyRelation(state, knowerId, ev.actorId, 0, -4); break;
    case 'seizure': if (ev.targetId !== knowerId) modifyRelation(state, knowerId, ev.actorId, -3, 0); break; // on n'aime pas les usuriers
    case 'blackmail': if (ev.targetId !== knowerId) modifyRelation(state, knowerId, ev.actorId, -3, -5); break; // story 036 : un maître chanteur
    case 'slander':
      // rumeur de seconde main : on croit à moitié le colporteur
      if (ev.targetId && ev.targetId !== knowerId && getRelation(state, knowerId, ev.targetId).affinity < 30) modifyRelation(state, knowerId, ev.targetId, -2, -4);
      break;
  }
}

/** Le locuteur transmet une nouvelle que l'auditeur ignore. Renvoie l'événement partagé. */
export function shareRumor(state: GameState, speaker: Character, listener: Character): WorldEvent | undefined {
  const rel = getRelation(state, speaker.id, listener.id);
  if (rel.affinity < -20) return undefined; // on ne se confie pas à un ennemi
  const known = new Set(listener.knownEvents);
  const candidates: WorldEvent[] = [];
  for (const id of speaker.knownEvents) {
    if (known.has(id)) continue;
    const e = getEvent(state, id);
    // ne pas colporter de ragots sur l'auditeur lui-même
    if (e && e.importance >= 2 && e.type !== 'rumor' && (e.actorId !== listener.id || e.type === 'death')) candidates.push(e);
  }
  if (!candidates.length) return undefined;
  // les nouvelles les plus graves et récentes circulent en priorité
  candidates.sort((a, b) => b.importance - a.importance || b.time - a.time);
  const ev = candidates[Math.min(candidates.length - 1, Math.floor(rand(state) * Math.min(3, candidates.length)))];
  if (learnEvent(state, listener.id, ev.id)) {
    applyBeliefEffect(state, listener.id, ev);
    return ev;
  }
  return undefined;
}

/** Interactions des personnes qui se trouvent ensemble à la taverne (ou en conversation). */
export function socialHour(state: GameState, group: Character[], onPair?: (a: Character, b: Character) => void, bonus = 0): void {
  if (group.length < 2) return;
  const order = shuffled(state, group);
  for (let i = 0; i + 1 < order.length; i += 2) {
    const a = order[i], b = order[i + 1];
    // le joueur agit par ses propres actions ; au pilote automatique, il bavarde comme il le ferait (story 006, C121)
    if (a.isPlayer || b.isPlayer) { if (state.autopilotUntil && state.autopilotUntil > state.time) pilotChat(state, a.isPlayer ? a : b, a.isPlayer ? b : a); continue; }
    const comp = compatibility(a, b);
    const roll = rand(state) * 2 - 1;
    const delta = Math.round(3 * comp + 2 * roll + 1 + bonus);
    const before = getRelation(state, a.id, b.id).affinity;
    modifyRelation(state, a.id, b.id, delta, delta > 0 ? 1 : 0);
    modifyRelation(state, b.id, a.id, delta, delta > 0 ? 1 : 0);
    a.needs.social = clamp(a.needs.social + 12, 0, 100);
    b.needs.social = clamp(b.needs.social + 12, 0, 100);
    state.stats.npcActions += 1;
    // Rumeurs (les bavards en colportent davantage)
    shareRumor(state, a, b);
    shareRumor(state, b, a);
    if (hasTrait(a, 'bavard')) shareRumor(state, a, b);
    if (hasTrait(b, 'bavard')) shareRumor(state, b, a);
    onPair?.(a, b);
    onPair?.(b, a);
    const beforeB = before;
    // Dispute : tempéraments explosifs et relation déjà dégradée
    const rab = getRelation(state, a.id, b.id);
    if ((hasTrait(a, 'colerique') || hasTrait(b, 'colerique')) && rab.affinity < -10 && chance(state, 0.25)) {
      modifyRelation(state, a.id, b.id, -10, -5);
      modifyRelation(state, b.id, a.id, -10, -5);
      logEvent(state, {
        type: 'argument', actorId: hasTrait(a, 'colerique') ? a.id : b.id, targetId: hasTrait(a, 'colerique') ? b.id : a.id,
        locationId: a.locationId, importance: 2,
        text: `${fullName(a)} et ${fullName(b)} se disputent violemment ${ouLieu(state.locations[a.locationId])}.`,
        witnesses: group.map(g => g.id),
      });
    } else if (beforeB > -30 && rab.affinity <= -30 && !a.knownEvents.some(id => { const e = getEvent(state, id); return e?.type === 'rivalry' && ((e.actorId === a.id && e.targetId === b.id) || (e.actorId === b.id && e.targetId === a.id)); })) {
      logEvent(state, {
        type: 'rivalry', actorId: a.id, targetId: b.id, locationId: a.locationId, importance: 2,
        text: `${fullName(a)} et ${fullName(b)} ne se supportent plus : une rivalité est née.`,
        witnesses: group.map(g => g.id),
      });
    } else if (before < 30 && rab.affinity >= 30) {
      logEvent(state, {
        type: 'friendship', actorId: a.id, targetId: b.id, locationId: a.locationId, importance: 2,
        text: `${fullName(a)} et ${fullName(b)} sont ${a.sex === 'F' && b.sex === 'F' ? 'devenues amies' : 'devenus amis'} au fil des soirées.`,
        witnesses: group.map(g => g.id),
      });
    }
  }
}

/**
 * Le joueur au pilote automatique bavarde avec un voisin de table : la même règle que l'action « Bavarder »
 * (charisme, diplomatie, tempérament, et moins d'effet si l'on s'est parlé dans les six heures), sans prendre de temps.
 */
export function pilotChat(state: GameState, p: Character, n: Character): void {
  if (!p.alive || !n.alive || n.activity.kind === 'sleep') return;
  const rel = getRelation(state, n.id, p.id);
  const recent = rel.lastInteraction >= 0 && state.time - rel.lastInteraction < 6 * 60;
  let delta = (p.attributes.charisme - 5) * 0.8 + p.skills.diplomatie / 20 + (rand(state) * 5 - 1.5);
  if (hasTrait(n, 'sociable')) delta += 2;
  if (hasTrait(n, 'timide')) delta -= 1;
  if (recent) delta *= 0.4;
  const d = Math.round(delta);
  modifyRelation(state, n.id, p.id, d, d > 0 ? 1 : 0);
  p.needs.social = clamp(p.needs.social + 12, 0, 100);
}

/** Réputation locale : moyenne des opinions de ceux qui connaissent la personne. */
export function reputation(state: GameState, targetId: string): { score: number; known: number } {
  let sum = 0, n = 0;
  for (const id of state.characterOrder) {
    const c = state.characters[id];
    if (!c.alive || id === targetId) continue;
    const r = c.relations[targetId];
    if (!r) continue;
    sum += (r.affinity + r.trust) / 2;
    n++;
  }
  // quelques avis ne font pas une réputation : en dessous de dix connaissances, les autres comptent comme neutres
  // (sinon trinquer avec vingt inconnus bienveillants faisait chuter l'« Apprécié » d'un seul ami — playtest)
  return { score: n ? Math.round(sum / Math.max(n, 10)) : 0, known: n };
}

/**
 * Réputation dans une localité (story 004) : la même formule que `reputation`, sur l'opinion de ses seuls
 * habitants (y compris la règle des dix connaissances, localité par localité). Rien n'est stocké : elle se calcule.
 */
export function localReputation(state: GameState, targetId: string, settlementId: string): { score: number; known: number } {
  let sum = 0, n = 0;
  for (const c of residents(state, settlementId)) {
    if (!c.alive || c.id === targetId) continue;
    const r = c.relations[targetId];
    if (!r) continue;
    sum += (r.affinity + r.trust) / 2;
    n++;
  }
  return { score: n ? Math.round(sum / Math.max(n, 10)) : 0, known: n };
}

/** Une ligne par localité, dans l'ordre du royaume : nom, score, connaissances et palier accordé au sexe. */
export function reputationByPlace(state: GameState, targetId: string): { settlementId: string; name: string; score: number; known: number; label: string }[] {
  const sex = state.characters[targetId]?.sex;
  return state.settlementOrder.map(sid => {
    const r = localReputation(state, targetId, sid);
    return { settlementId: sid, name: state.settlements[sid].name, ...r, label: reputationLabel(r.score, r.known, sex) };
  });
}

export function reputationLabel(score: number, known: number, sex?: 'M' | 'F'): string {
  const e = sex === 'F' ? 'e' : '';
  if (known === 0) return `Inconnu${e}`;
  if (score >= 35) return `Respecté${e}`;
  if (score >= REP_GOOD) return `Apprécié${e}`;
  if (score > REP_BAD) return 'Ordinaire';
  if (score > -35) return `Mal vu${e}`;
  return `Méprisé${e}`;
}
