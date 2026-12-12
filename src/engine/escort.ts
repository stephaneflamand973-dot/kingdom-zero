// ─────────────────────────────────────────────────────────────
// Escorter un convoi (story 002, epic « Convois de grain à escorter ») : au départ d'un convoi de grain
// ou d'une caravane marchande, le joueur s'engage comme garde, fait la route avec lui et le défend
// avec le combat existant. Solde payée par la caisse qui affrète le convoi, s'il arrive entier.
// ─────────────────────────────────────────────────────────────
import { advanceTime, finish, guard } from './kernel';
import { ITEM_IDS, ITEMS } from './data';
import { P, recordPrices, transferMoney } from './economy';
import { logEvent } from './events';
import { ambushRisk, freeMembers, gangsOnRoad, GRAIN_CONVOY_GUARD_DETERRENCE, GRAIN_CONVOY_LOOT_SHARE, GRAIN_CONVOY_MIN_RISK_SHARE, GRAIN_CONVOY_RISK_FACTOR } from './gangs';
import { gainXp } from './skills';
import { modifyRelation } from './social';
import { rand } from './rng';
import { marketOf } from './trade';
import { formatDuration } from './time';
import type { ActionResult, Caravan, EscortRef, GameState, GrainConvoy, Organization, Road } from './types';
import { addItem, de, fullName, player, qty, residents, roadPath, settlementIdOf } from './util';
import { alliesAtHand } from './warband';

/** On rattrape un convoi parti depuis au plus ce délai (minutes) : au-delà, il est trop loin. */
export const ESCORT_OFFER_WINDOW_MIN = 120;
/** Il faut qu'il reste au moins ce trajet (minutes) pour qu'une escorte ait un sens. */
export const ESCORT_MIN_LEG_MIN = 60;
/** Solde : deniers par heure de route, avec un minimum par voyage (une journée de charretier vaut ~12 d). */
export const ESCORT_PAY_PER_HOUR = 1.5;
export const ESCORT_PAY_MIN = 6;
/** Pratique du combat gagnée par un convoi mené à bon port. */
export const ESCORT_COMBAT_XP = 1;
/** Gratitude de chaque habitant de la localité secourue (affinité, confiance). */
export const ESCORT_GRATITUDE = 4;
/** Risque d'une caravane marchande par rapport à la route (le grain, lui, a GRAIN_CONVOY_RISK_FACTOR). */
export const CARAVAN_RISK_FACTOR = 1;
/** Annonce du danger (story 003) : probabilité d'embuscade sur le trajet sous laquelle la route est « sûre »,
 *  et au-delà de laquelle elle est « dangereuse » (entre les deux : « peu sûre »). */
export const ESCORT_SAFE_RISK = 0.05;
export const ESCORT_DANGER_RISK = 0.2;

/** Une escorte proposée au joueur : ce qu'il sait avant d'accepter. */
export interface EscortOffer {
  kind: 'grain' | 'caravan';
  id: string;
  /** Ce que l'on escorte, en clair (« le convoi de grain de Saint-Aubin »). */
  label: string;
  /** La cargaison (« 20 boisseaux de grain »). */
  cargo: string;
  to: string;
  toName: string;
  minutes: number;
  pay: number;
  payerId: string;
  /** Probabilité d'embuscade sur le reste du trajet, avec le joueur et ses hommes comme gardes. */
  risk: number;
  danger: 'sûre' | 'peu sûre' | 'dangereuse';
}

function riskFactor(kind: 'grain' | 'caravan'): number {
  return kind === 'grain' ? GRAIN_CONVOY_RISK_FACTOR : CARAVAN_RISK_FACTOR;
}

/** Risque horaire d'embuscade d'un convoi escorté par le joueur sur une route (0 sur le terrain de sa propre bande). */
function escortRoadRisk(state: GameState, road: Road, kind: 'grain' | 'caravan', guards: number): number {
  const gangs = gangsOnRoad(state, road);
  if (gangs.length > 0 && gangs.every(gg => gg.members.includes(state.playerId))) return 0;
  return ambushRisk(state, road) * riskFactor(kind) * Math.max(GRAIN_CONVOY_MIN_RISK_SHARE, 1 - GRAIN_CONVOY_GUARD_DETERRENCE * guards);
}

/** Les routes qui restent à parcourir, avec les heures de chacune encore devant le convoi. */
function legsLeft(state: GameState, cv: { from: string; to: string; departTime: number }): { road: Road; start: number; hoursLeft: number }[] {
  const out: { road: Road; start: number; hoursLeft: number }[] = [];
  let start = cv.departTime;
  for (const road of roadPath(state, cv.from, cv.to)?.roads ?? []) {
    const end = start + road.hours * 60;
    out.push({ road, start, hoursLeft: Math.min(road.hours, (end - state.time) / 60) });
    start = end;
  }
  return out;
}

function tripRisk(state: GameState, cv: { from: string; to: string; departTime: number }, kind: 'grain' | 'caravan', guards: number): number {
  let safe = 1;
  for (const l of legsLeft(state, cv)) if (l.hoursLeft > 0) safe *= Math.pow(1 - escortRoadRisk(state, l.road, kind, guards), l.hoursLeft);
  return 1 - safe;
}

function dangerOf(risk: number): EscortOffer['danger'] {
  return risk < ESCORT_SAFE_RISK ? 'sûre' : risk < ESCORT_DANGER_RISK ? 'peu sûre' : 'dangereuse';
}

function payFor(minutes: number): number {
  return Math.max(ESCORT_PAY_MIN, Math.round((minutes / 60) * ESCORT_PAY_PER_HOUR));
}

function cargoText(cargo: Record<string, number | undefined>): string {
  return ITEM_IDS.filter(it => (cargo[it] ?? 0) > 0).map(it => { const n = cargo[it]!; return n > 1 ? `${n} ${ITEMS[it].plural}` : ITEMS[it].one; }).join(', ');
}

/** Le joueur escorte-t-il ce convoi (les embuscades horaires des PNJ l'ignorent alors) ? */
export function escortedByPlayer(state: GameState, cv: { escortIds?: string[] }): boolean {
  return !!cv.escortIds?.includes(state.playerId);
}

/** Les convois et caravanes qui partent de la localité où se trouve le joueur, et qu'il peut encore rejoindre. */
export function escortOffers(state: GameState): EscortOffer[] {
  if (state.encounter || state.gameOver || state.observer) return [];
  const p = player(state);
  if (!p.alive || (p.jailedUntil ?? 0) > state.time) return [];
  const sid = settlementIdOf(state, p.locationId);
  if (state.locations[p.locationId]?.kind === 'road') return [];
  const fresh = (c: { from: string; departTime: number; arriveTime: number; ambushed?: boolean }) =>
    c.from === sid && !c.ambushed && state.time - c.departTime <= ESCORT_OFFER_WINDOW_MIN && c.arriveTime - state.time >= ESCORT_MIN_LEG_MIN;
  const out: EscortOffer[] = [];
  const guards = 1 + alliesAtHand(state).length;
  const risky = (cv: { from: string; to: string; departTime: number }, kind: 'grain' | 'caravan') => { const risk = tripRisk(state, cv, kind, guards); return { risk, danger: dangerOf(risk) }; };
  for (const cv of state.convoys ?? []) {
    if (!fresh(cv)) continue;
    const market = state.businesses[cv.marketId];
    const minutes = cv.arriveTime - state.time;
    const pay = payFor(minutes);
    if (!market || market.treasury < pay) continue;
    out.push({ kind: 'grain', id: cv.id, label: `le convoi de grain ${de(state.settlements[cv.from].name)}`, cargo: cargoText(cv.cargo), to: cv.to, toName: state.settlements[cv.to].name, minutes, pay, payerId: market.id, ...risky(cv, 'grain') });
  }
  for (const cv of state.caravans) {
    // la charrette d'un particulier (charte) a ses propres gardes ; on n'escorte que les caravanes des halles
    if (cv.status !== 'en_route' || cv.ownerId || !fresh(cv)) continue;
    const m = state.characters[cv.merchantId];
    const market = m?.alive ? marketOf(state, m) : undefined;
    const minutes = cv.arriveTime - state.time;
    const pay = payFor(minutes);
    if (!market || market.treasury < pay) continue;
    out.push({ kind: 'caravan', id: cv.id, label: `la caravane ${de(fullName(m))}`, cargo: cargoText(cv.cargo), to: cv.to, toName: state.settlements[cv.to].name, minutes, pay, payerId: market.id, ...risky(cv, 'caravan') });
  }
  return out.sort((a, b) => a.minutes - b.minutes || (a.id < b.id ? -1 : 1));
}

function findConvoy(state: GameState, ref: { kind: 'grain' | 'caravan'; id: string }): GrainConvoy | Caravan | undefined {
  return ref.kind === 'grain' ? (state.convoys ?? []).find(c => c.id === ref.id) : state.caravans.find(c => c.id === ref.id);
}

/** L'offre en une phrase (story 003) : destination, solde, durée et danger de la route, avant d'accepter. */
export function escortOfferText(o: EscortOffer): string {
  const who = o.label.charAt(0).toUpperCase() + o.label.slice(1);
  // espaces insécables : « 8 d », « 5 h » et « peu sûre » ne se coupent pas en fin de ligne sur téléphone
  const nb = (t: string) => t.replace(/ /g, '\u00a0');
  return `${who} part pour ${o.toName}\u00a0: ${nb(`${o.pay} d`)} de solde, ${nb(formatDuration(o.minutes))} de route, route ${nb(o.danger)}.`;
}

/**
 * S'engager comme escorte : le joueur (et ses hommes d'armes) fait la route avec le convoi. Une embuscade
 * se tire route par route avec le risque du convoi, réduit par ses gardes ; elle se joue alors au tour par tour.
 */
export function escortConvoy(state: GameState, id: string): ActionResult {
  const g = guard(state); if (g) return g;
  const offer = escortOffers(state).find(o => o.id === id);
  if (!offer) return { ok: false, message: 'Ce convoi est déjà loin, ou il n’a pas besoin de toi.', minutes: 0 };
  const cv = findConvoy(state, offer)!;
  const p = player(state);
  const allies = alliesAtHand(state);
  cv.escortIds = [...(cv.escortIds ?? []), p.id];
  const ref: EscortRef = { kind: offer.kind, id: offer.id, pay: offer.pay, payerId: offer.payerId, to: offer.to, label: offer.label };
  const destSquare = state.settlements[offer.to].squareId;
  const guards = 1 + allies.length;
  p.activity = { kind: 'travel', locationId: p.locationId, since: state.time, until: cv.arriveTime, targetId: destSquare, note: `Escorte ${offer.label}` };
  for (const { road, start, hoursLeft } of legsLeft(state, cv)) {
    const risk = escortRoadRisk(state, road, offer.kind, guards);
    const gang = gangsOnRoad(state, road).find(gg => freeMembers(state, gg).length >= 2);
    if (hoursLeft > 0 && risk > 0 && gang && rand(state) < 1 - Math.pow(1 - risk, hoursLeft)) {
      // le convoi atteint le milieu de cette route (ou la rejoint déjà engagé dessus)
      const until = Math.max(0, Math.round(start + road.hours * 30 - state.time));
      advanceTime(state, until);
      const bandits = freeMembers(state, gang).slice(0, 3);
      p.locationId = road.locationId;
      for (const b of bandits) { b.locationId = road.locationId; b.activity = { kind: 'ambush', locationId: road.locationId, since: state.time, note: 'Guette sur la route' }; }
      for (const a of allies) { a.locationId = road.locationId; a.activity = { kind: 'patrol', locationId: road.locationId, since: state.time, note: `Escorte ${fullName(p)}` }; }
      const demand = Math.max(10, Math.floor(p.money * 0.6));
      state.encounter = {
        kind: 'bandits', enemies: bandits.map(b => b.id), hp: Object.fromEntries(bandits.map(b => [b.id, Math.round(b.health)])),
        demand, orgId: gang.id, destination: destSquare, remainingMinutes: Math.max(0, cv.arriveTime - state.time), roadId: road.locationId,
        convoy: ref,
        log: [`Sur ${state.locations[road.locationId].name}, ${bandits.length} brigands masqués surgissent devant ${offer.label} : « Laissez la cargaison, ou payez ${demand} deniers ! »`], round: 0,
      };
      return { ok: true, message: `Tu pars avec ${offer.label}. Embuscade sur ${state.locations[road.locationId].name} !`, minutes: until };
    }
  }
  // route sans encombre : on arrive avec le convoi
  const minutes = cv.arriveTime - state.time;
  p.locationId = destSquare;
  finish(state, p, minutes);
  for (const a of allies) if (a.alive) { a.locationId = destSquare; a.activity = { kind: 'idle', locationId: destSquare, since: state.time, note: `Escorte ${fullName(p)}` }; }
  recordPrices(state, offer.to);
  const note = settleEscort(state, ref, true);
  return { ok: true, message: `Tu escortes ${offer.label} jusqu'à ${offer.toName} : ${formatDuration(minutes)}, sans encombre. ${note}`, minutes };
}

/**
 * Le convoi est perdu (le joueur fuit, se rend ou tombe) : les brigands emportent la moitié de la cargaison
 * (et, pour une caravane, la moitié de la bourse du marchand). Renvoie la phrase du récit.
 */
export function loseEscortedConvoy(state: GameState, ref: EscortRef, gang: Organization, roadId?: string): string {
  const cv = findConvoy(state, ref);
  if (cv) {
    cv.ambushed = true;
    cv.escortIds = (cv.escortIds ?? []).filter(x => x !== state.playerId);
  }
  const loot: string[] = [];
  if (cv) for (const it of ITEM_IDS) {
    const n = Math.floor(qty(cv.cargo, it) * GRAIN_CONVOY_LOOT_SHARE);
    if (n > 0) { addItem(cv.cargo, it, -n); addItem(gang.stash, it, n); loot.push(n > 1 ? `${n} ${ITEMS[it].plural}` : ITEMS[it].one); }
  }
  if (cv && ref.kind === 'caravan') {
    const m = state.characters[(cv as Caravan).merchantId];
    const cash = Math.floor(m.money / 2);
    if (cash > 0 && transferMoney(state, P.c(m.id), P.o(gang.id), cash)) loot.push(`${cash} d`);
  }
  gang.heat += 20;
  if (ref.kind === 'grain') {
    // une localité qui attendait un convoi d'urgence pourra en redemander un tout de suite
    const g = cv as GrainConvoy | undefined;
    if (g?.urgent) state.settlements[ref.to].convoyDay = undefined;
  }
  const what = loot.join(', ') || 'presque rien';
  const p = player(state);
  // told : déjà dit au joueur dans le récit, pas de notification en double (story 003)
  logEvent(state, { type: 'ambush', targetId: p.id, locationId: roadId, importance: 3, data: { gang: gang.id, told: 1 },
    text: `Des brigands pillent ${ref.label}, que ${fullName(p)} escortait vers ${state.settlements[ref.to].name} : ils emportent ${what}.`,
    witnesses: [p.id, ...residents(state, ref.to).map(c => c.id)] });
  return `Le convoi est perdu : les brigands emportent ${what}. Pas de solde.`;
}

/** Convoi tiré d'affaire : plus d'autre attaque sur ce trajet (comme un convoi qui a repoussé des brigands). */
export function convoyRepelled(state: GameState, ref: EscortRef): void {
  const cv = findConvoy(state, ref);
  if (cv) { cv.ambushed = true; cv.escortIds = (cv.escortIds ?? []).filter(x => x !== state.playerId); }
}

/**
 * Arrivée d'un convoi sauvé : solde versée par la caisse qui l'affrète (au plus ce qu'elle contient),
 * pratique du combat, gratitude des habitants secourus. Renvoie la phrase du récit.
 */
export function settleEscort(state: GameState, ref: EscortRef, saved: boolean): string {
  const p = player(state);
  const cv = findConvoy(state, ref);
  if (cv) cv.escortIds = (cv.escortIds ?? []).filter(x => x !== p.id);
  if (!saved || !p.alive) return '';
  const payer = state.businesses[ref.payerId];
  const pay = payer ? Math.min(ref.pay, payer.treasury) : 0;
  if (pay > 0) transferMoney(state, P.b(payer.id), P.c(p.id), pay);
  gainXp(state, p, 'combat', ESCORT_COMBAT_XP);
  const town = residents(state, ref.to).filter(c => c.id !== p.id);
  for (const c of town) modifyRelation(state, c.id, p.id, ESCORT_GRATITUDE, ESCORT_GRATITUDE);
  const st = state.settlements[ref.to];
  logEvent(state, { type: 'caravan', actorId: p.id, locationId: st.squareId, importance: 2, data: { told: 1 },
    text: `${fullName(p)} mène ${ref.label} à bon port à ${st.name}.`, witnesses: town.map(c => c.id) });
  return `${payer ? payer.name : 'La caisse'} te verse ${pay} d${pay < ref.pay ? ` sur ${ref.pay} promis (caisse vide)` : ''}. ${st.name} t'en sait gré.`;
}
