// ─────────────────────────────────────────────────────────────
// Noyau du moteur : le temps qui passe, la mort, les gardes des actions, le repas.
// Ces fonctions sont appelées par presque tous les modules ; elles vivent ici, sans
// dépendre d'eux, pour que le moteur ne forme plus une seule grande boucle d'imports.
// La simulation (sim.ts) branche au chargement sa boucle horaire et son traitement des
// décès : ce sont les seules choses que le noyau délègue.
// ─────────────────────────────────────────────────────────────
import { FOODS, ITEMS } from './data';
import { MIN_PER_HOUR, START_OFFSET_MIN } from './time';
import type { ActionResult, Character, GameState, ItemId } from './types';
import { addItem, clamp, player, qty } from './util';

type HourTick = (state: GameState) => void;
type Travel = (state: GameState, from: string, to: string, minutes: number) => ActionResult | undefined;
let travel: Travel | undefined;

/** Branche les rencontres de voyage (embuscades), au chargement de playerPower.ts. */
export function registerTravel(fn: Travel): void { travel = fn; }

/** Un voyage peut être interrompu par une rencontre ; sans rencontre, renvoie undefined. */
export function travelEncounter(state: GameState, from: string, to: string, minutes: number): ActionResult | undefined {
  return travel?.(state, from, to, minutes);
}
type Death = (state: GameState, c: Character, cause: string) => void;
let hourTick: HourTick | undefined;
let death: Death | undefined;

/** Branche la simulation (appelé une fois, au chargement de sim.ts). */
export function registerSimulation(tick: HourTick, die: Death): void { hourTick = tick; death = die; }

function needSim(): never { throw new Error('Moteur incomplet : sim.ts n’est pas chargé (importer le moteur par son index).'); }

export function absoluteHour(time: number): number {
  return Math.floor((time + START_OFFSET_MIN) / MIN_PER_HOUR);
}

/** Avance le temps de `minutes` et simule chaque heure franchie une seule fois. */
/**
 * Crochet de diagnostic : appelé quand on fait avancer une partie déjà terminée (le monde ne bouge plus).
 * Les tests s'en servent pour ne jamais passer sur un monde figé.
 */
export const kernelHooks: { onFrozenAdvance?: (state: GameState, minutes: number) => void } = {};

export function advanceTime(state: GameState, minutes: number): number {
  if (minutes < 0) throw new Error('Le temps ne recule pas');
  if (state.gameOver && minutes > 0) kernelHooks.onFrozenAdvance?.(state, minutes);
  const tick = hourTick ?? needSim();
  const end = state.time + minutes;
  let ticks = 0;
  while (!state.gameOver && !state.pendingSuccession) {
    const nextBoundary = (state.processedHours + 1) * MIN_PER_HOUR - START_OFFSET_MIN;
    if (nextBoundary > end) break;
    state.time = nextBoundary;
    state.processedHours += 1;
    tick(state);
    ticks++;
  }
  if (!state.gameOver && !state.pendingSuccession) state.time = end;
  return ticks;
}

/** Un personnage meurt : héritage, organisations, succession du joueur (traité par la simulation). */
export function killCharacter(state: GameState, c: Character, cause: string): void {
  (death ?? needSim())(state, c, cause);
}

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Fin d'une action du joueur : le temps passe, puis il est libre. */
export function finish(state: GameState, p: Character, minutes: number): void {
  advanceTime(state, minutes);
  if (p.alive) p.activity = { kind: 'idle', locationId: p.locationId, since: state.time, note: 'Libre' };
}

/** Le joueur peut-il agir ? (partie finie, succession, rencontre, prison) */
export function guard(state: GameState): ActionResult | null {
  if (state.gameOver) return no('La partie est terminée.');
  if (state.pendingSuccession) return no('Choisis d’abord qui reprend le flambeau.');
  if (state.encounter) return no('Tu dois d’abord régler la rencontre en cours.');
  const p = player(state);
  if ((p.jailedUntil ?? 0) > state.time) return no('Tu es en prison.');
  return null;
}

/** Manger ce qu'on a sur soi (pain d'abord, sinon grain en bouillie). */
/** Ce que le joueur s'est engagé à livrer : commandes acceptées et requêtes de livraison en cours. */
export function promisedQty(state: GameState, item: ItemId): number {
  let n = 0;
  for (const o of state.orders) if (o.status === 'taken' && o.takerId === state.playerId && o.item === item) n += o.qty - o.delivered;
  for (const q of state.quests ?? []) if (q.status === 'acceptee' && q.kind === 'livraison' && q.item === item) n += q.count ?? 0;
  return n;
}

/** L'aliment à manger : le choix explicite, sinon le premier de FOODS ; le joueur épargne d'abord ce qu'il a promis
 *  (commande, requête) tant qu'il lui reste autre chose, y compris en pilote automatique (playtest C94). */
export function pickFood(state: GameState, c: Character, pick?: ItemId): ItemId | undefined {
  if (pick && FOODS.includes(pick) && qty(c.inventory, pick) > 0) return pick;
  if (c.id === state.playerId) {
    const spare = FOODS.find(f => qty(c.inventory, f) > promisedQty(state, f));
    if (spare) return spare;
  }
  return FOODS.find(f => qty(c.inventory, f) > 0);
}

export function eatFood(state: GameState, c: Character, pick?: ItemId): boolean {
  const food = pickFood(state, c, pick);
  if (!food) return false;
  addItem(c.inventory, food, -1);
  addItem(state.ledger.consumed, food, 1);
  c.needs.hunger = clamp(c.needs.hunger - (ITEMS[food].food ?? 30), 0, 100);
  c.lastMealTime = state.time;
  return true;
}
