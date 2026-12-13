// ─────────────────────────────────────────────────────────────
// Escorter un convoi (story 002, epic « Convois de grain à escorter ») : au départ d'un convoi de grain
// ou d'une caravane marchande, le joueur s'engage comme garde, fait la route avec lui et le défend
// avec le combat existant. Solde payée par la caisse qui affrète le convoi, s'il arrive entier.
// ─────────────────────────────────────────────────────────────
import { advanceTime, finish, guard } from './kernel';
import { ITEM_IDS, ITEMS } from './data';
import { P, recordPrices, transferMoney } from './economy';
import { logEvent } from './events';
import { ambushRisk, convoyRoad, freeMembers, gangsOnRoad, GRAIN_CONVOY_GUARD_DETERRENCE, GRAIN_CONVOY_LOOT_SHARE, GRAIN_CONVOY_MIN_RISK_SHARE, GRAIN_CONVOY_RISK_FACTOR } from './gangs';
import { gainXp } from './skills';
import { modifyRelation } from './social';
import { rand } from './rng';
import { marketOf } from './trade';
import { formatDuration } from './time';
import type { ActionResult, Caravan, Character, EscortRef, GameState, GrainConvoy, Organization, Road } from './types';
import { isJailed, orgsOf } from './orgs';
import { addItem, de, fullName, player, qty, residents, roadPath, settlementIdOf } from './util';
import { alliesAtHand } from './warband';
import { leLieu } from './grammaire';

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
  /** Les habitants qui escortent déjà ce convoi (story 010). */
  escorts?: string[];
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
  // les habitants déjà engagés comptent parmi les gardes, et le joueur voit leurs noms (story 010)
  const risky = (cv: GrainConvoy | Caravan, kind: 'grain' | 'caravan') => {
    const npc = npcEscortsOf(state, cv);
    const risk = tripRisk(state, cv, kind, guards + npc.length);
    return { risk, danger: dangerOf(risk), escorts: npc.map(c => fullName(c)) };
  };
  for (const cv of state.convoys ?? []) {
    if (cv.pending || !fresh(cv)) continue;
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
  // le risque affiché compte les habitants déjà engagés : on le dit avec eux (playtest du 13 décembre, C3 et C4)
  if (o.escorts?.length) {
    const e = o.kind === 'caravan' ? 'e' : '';
    return `${who} part pour ${o.toName}\u00a0: ${nb(`${o.pay} d`)} de solde, ${nb(formatDuration(o.minutes))} de route. Déjà escorté${e} par ${o.escorts.join(' et ')}\u00a0: avec ${o.escorts.length > 1 ? 'eux' : nb(o.escorts[0])} et toi, route ${nb(o.danger)}.`;
  }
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
  const npc = npcEscortsOf(state, cv);
  const guards = 1 + allies.length + npc.length;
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
      for (const c of npc) { c.locationId = road.locationId; c.activity.locationId = road.locationId; }
      const side = npc.length ? ` ${npc.map(c => c.firstName).join(' et ')} ${npc.length > 1 ? 'tirent' : 'tire'} l’épée à tes côtés.` : '';
      const demand = Math.max(10, Math.floor(p.money * 0.6));
      state.encounter = {
        kind: 'bandits', enemies: bandits.map(b => b.id), hp: Object.fromEntries(bandits.map(b => [b.id, Math.round(b.health)])),
        demand, orgId: gang.id, destination: destSquare, remainingMinutes: Math.max(0, cv.arriveTime - state.time), roadId: road.locationId,
        convoy: ref,
        log: [`Sur ${leLieu(state.locations[road.locationId].name)}, ${bandits.length} brigands masqués surgissent devant ${offer.label} : « Laissez la cargaison, ou payez ${demand} deniers ! »${side}`], round: 0,
      };
      return { ok: true, message: `Tu pars avec ${offer.label}. Embuscade sur ${leLieu(state.locations[road.locationId].name)} !`, minutes: until };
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

// ── Story 010 : des habitants s'engagent comme escortes ─────────
/** Au plus tant d'habitants escortent un même convoi. */
export const NPC_ESCORT_MAX = 2;
/** Pratique du combat minimale pour qu'un habitant s'engage. */
export const NPC_ESCORT_MIN_COMBAT = 15;
/** Ce que garde celui qui paie : le marché, de quoi commercer ; le marchand, de quoi manger en route. */
const NPC_ESCORT_MARKET_KEEP = 60, NPC_ESCORT_PURSE_KEEP = 20;

/** Les habitants d'une localité prêts à s'engager : adultes en forme, sans place ni capitaine, aptes au combat. */
/** Sans place ce jour-là, ou homme d'armes hors service (garde qui n'est pas à son poste, soldat qui ne patrouille pas). */
function offDuty(c: Character): boolean {
  if (c.profession === 'garde') return c.activity.kind !== 'work';
  if (c.profession === 'soldat') return c.activity.kind !== 'patrol';
  return !c.employerId;
}

export function npcEscortCandidates(state: GameState, sid: string): Character[] {
  return residents(state, sid)
    .filter(c => c.alive && !c.isPlayer && c.age >= 18 && c.age <= 55 && offDuty(c) && !c.captainId && !c.mercenary && !c.departed && c.profession !== 'seigneur'
      && c.health > 60 && c.skills.combat >= NPC_ESCORT_MIN_COMBAT && !isJailed(state, c)
      && c.activity.kind !== 'sleep' && c.activity.kind !== 'travel' && c.activity.kind !== 'ambush'
      && settlementIdOf(state, c.locationId) === sid && !orgsOf(state, c.id, 'gang').length)
    .sort((a, b) => b.skills.combat - a.skills.combat || (a.id < b.id ? -1 : 1));
}

/**
 * Au départ d'un convoi de grain ou d'une caravane marchande sur une route qui n'est pas sûre, un ou deux habitants
 * de la localité de départ s'engagent comme escorte. Celui qui paie (le marché pour le grain, le marchand pour sa
 * caravane) leur verse la solde offerte au joueur, s'il en a les moyens. Ils font la route avec le convoi
 * (`moveNpcEscorts`), puis rentrent chez eux. Renvoie leurs identifiants.
 */
export function hireNpcEscorts(state: GameState, cv: GrainConvoy | Caravan, kind: 'grain' | 'caravan'): string[] {
  if (tripRisk(state, cv, kind, 0) < ESCORT_SAFE_RISK) return [];
  const pay = payFor(cv.arriveTime - state.time);
  const payer = kind === 'grain' ? P.b((cv as GrainConvoy).marketId) : P.c((cv as Caravan).merchantId);
  const funds = () => kind === 'grain' ? (state.businesses[(cv as GrainConvoy).marketId]?.treasury ?? 0) - NPC_ESCORT_MARKET_KEEP
    : (state.characters[(cv as Caravan).merchantId]?.money ?? 0) - NPC_ESCORT_PURSE_KEEP;
  const hired: Character[] = [];
  const back = roadPath(state, cv.to, cv.from)?.hours ?? 0;
  for (const c of npcEscortCandidates(state, cv.from)) {
    if (hired.length >= NPC_ESCORT_MAX || funds() < pay) break;
    if (!transferMoney(state, payer, P.c(c.id), pay)) break;
    hired.push(c);
    // l'aller avec le convoi, puis le retour à la maison : le voyageur arrive chez lui à `until` (trade.ts)
    const road = roadPath(state, cv.from, cv.to)!.roads[0];
    c.locationId = road.locationId;
    c.activity = { kind: 'travel', locationId: road.locationId, since: state.time, until: cv.arriveTime + back * 60, targetId: c.homeId,
      note: `Escorte ${kind === 'grain' ? 'un convoi de grain' : 'une caravane'} vers ${state.settlements[cv.to].name}` };
  }
  if (!hired.length) return [];
  cv.escortIds = [...(cv.escortIds ?? []), ...hired.map(c => c.id)];
  const what = kind === 'grain' ? `le convoi de grain ${de(state.settlements[cv.from].name)}` : `la caravane ${de(fullName(state.characters[(cv as Caravan).merchantId]))}`;
  logEvent(state, { type: 'caravan', locationId: state.settlements[cv.from].squareId, importance: 1,
    text: `${hired.map(fullName).join(' et ')} ${hired.length > 1 ? 's’engagent' : 's’engage'} pour escorter ${what} jusqu’à ${state.settlements[cv.to].name} (${pay} d de solde${hired.length > 1 ? ' chacun' : ''}).`,
    witnesses: hired.map(c => c.id) });
  return hired.map(c => c.id);
}

/** Les habitants qui escortent le convoi de la rencontre en cours et se tiennent sur la même route que le joueur. */
export function encounterEscorts(state: GameState): Character[] {
  const ref = state.encounter?.convoy;
  const cv = ref ? findConvoy(state, ref) : undefined;
  const p = player(state);
  return cv ? npcEscortsOf(state, cv).filter(c => c.locationId === p.locationId && c.health > 25 && !isJailed(state, c)) : [];
}

/** Les habitants qui escortent un convoi (sans le joueur), vivants. */
export function npcEscortsOf(state: GameState, cv: { escortIds?: string[] }): Character[] {
  return (cv.escortIds ?? []).filter(id => id !== state.playerId).map(id => state.characters[id])
    .filter(c => c?.alive && !c.isPlayer && !c.captainId);
}

/** Chaque heure : l'escorte d'un convoi de grain suit le convoi de route en route jusqu'à l'arrivée. */
export function moveNpcEscorts(state: GameState): void {
  for (const cv of state.convoys ?? []) {
    if (!cv.escortIds?.length || cv.arriveTime <= state.time) continue;
    const road = convoyRoad(state, cv);
    if (!road) continue;
    for (const c of npcEscortsOf(state, cv)) if (c.activity.kind === 'travel' && !isJailed(state, c)) { c.locationId = road.locationId; c.activity.locationId = road.locationId; }
  }
}
