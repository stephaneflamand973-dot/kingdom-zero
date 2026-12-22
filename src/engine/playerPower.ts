// ─────────────────────────────────────────────────────────────
// Actions de pouvoir du joueur (phase 4) : embuscades et arrestations au tour par tour,
// requêtes auprès des seigneurs, service dans la garnison, dénonciations.
// ─────────────────────────────────────────────────────────────
import { affairDecisionWaiting, pendingAffairCard, warnAffairDue } from './affaires';
import { advanceTime, finish, guard, killCharacter, registerTravel } from './kernel';
import { weightOf } from './trade';
import { applyStance, applyWounds, exchange, fighterOf, type Fighter, type Stance } from './combat';
import { boutAction, TOURNEY_FEE, tourneyOpen, upcomingTourney } from './tourney';
import { commandBonus } from './mastery';
import { FOODS, ITEM_IDS, ITEMS, SOLDIER_PAY } from './data';
import { P, recordPrices, transferItem, transferMoney } from './economy';
import { logEvent } from './events';
import { crimeOf, playerSecrets } from './ombre';
import { ambushRisk, freeMembers, gangsOnRoad } from './gangs';
import { addWanted, arrestNpc, jail, payBounty, wantedFor } from './justice';
import { activeWar } from './nobility';
import { houseOf, joinOrg, orgList, orgsOf } from './orgs';
import { canWork, dayWageOffer, work } from './player';
import { chance, rand } from './rng';
import { compatibility, ensureRelation, getRelation, modifyRelation } from './social';
import { kin, PREGNANCY_DAYS, wed } from './family';
import { MIN_PER_DAY, formatDate, formatDuration } from './time';
import type { ActionResult, Character, GameState, Lifestyle, Organization, WorldEvent } from './types';
import { activeContract, jobOffer, signContract } from './contracts';
import { gradeName } from './career';
import { ownedBusinesses } from './finance';
import { ownerFlow, reserveFor } from './economy';
import { businessesIn, charactersAt, clamp, fullName, hereSettlement, player, qty, roadPath, settlementIdOf, de } from './util';
import { toDate } from './time';
import { LIFESTYLES, wearGear } from './gear';
import { alliesAtHand, escortFactor, garrison, retinue, RETINUE_PAY } from './warband';
import { convoyRepelled, encounterEscorts, loseEscortedConvoy, settleEscort } from './escort';
import { holdAudience } from './fief';
import { aLieu, deLieu, leLieu } from './grammaire';

const ok = (message: string, minutes: number): ActionResult => ({ ok: true, message, minutes });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

// ── Embuscade pendant un voyage ─────────────────────────────

/** Risque horaire d'embuscade du joueur sur une route. */
function playerRoadRisk(state: GameState, road: { locationId: string; hours: number } & Parameters<typeof ambushRisk>[1]): number {
  const p = player(state);
  // on n'est pas rançonné par sa propre bande, et une escorte dissuade (phase 11)
  const ownGang = gangsOnRoad(state, road).length > 0 && gangsOnRoad(state, road).every(g => g.members.includes(p.id));
  // une charrette chargée se voit de loin (phase 15)
  const loaded = p.cart && weightOf(p.inventory) > 40 ? 1.5 : 1;
  return ownGang ? 0 : ambushRisk(state, road) * (p.perks?.includes('bonne_etoile') ? 0.5 : 1) * escortFactor(state) * loaded;
}

/** Probabilité que le joueur tombe dans une embuscade entre deux lieux (celle du tirage de rollTravelAmbush). */
export function playerTravelRisk(state: GameState, from: string, to: string): number {
  const sa = settlementIdOf(state, from), sb = settlementIdOf(state, to);
  const path = sa === sb ? undefined : roadPath(state, sa, sb);
  if (!path) return 0;
  let safe = 1;
  for (const road of path.roads) safe *= Math.pow(1 - playerRoadRisk(state, road), road.hours);
  return 1 - safe;
}

/** Tire au sort une embuscade sur les routes du trajet ; crée la rencontre si elle a lieu. */
export function rollTravelAmbush(state: GameState, from: string, to: string, minutes: number): ActionResult | undefined {
  if (state.observer) return undefined;
  const sa = settlementIdOf(state, from), sb = settlementIdOf(state, to);
  if (sa === sb) return undefined;
  const path = roadPath(state, sa, sb);
  if (!path) return undefined;
  const p = player(state);
  let elapsed = 0;
  for (const road of path.roads) {
    const risk = playerRoadRisk(state, road);
    const pAmbush = 1 - Math.pow(1 - risk, road.hours);
    if (risk > 0 && rand(state) < pAmbush) {
      const gang = gangsOnRoad(state, road).find(g => freeMembers(state, g).length >= 2)!;
      const bandits = freeMembers(state, gang).slice(0, 3);
      // le joueur marche jusqu'au milieu de cette route
      const until = elapsed + Math.round(road.hours * 30);
      p.activity = { kind: 'travel', locationId: p.locationId, since: state.time, note: 'En route' };
      advanceTime(state, until);
      p.locationId = road.locationId;
      for (const b of bandits) { b.locationId = road.locationId; b.activity = { kind: 'ambush', locationId: road.locationId, since: state.time, note: 'Guette sur la route' }; }
      // les hommes d'armes du joueur sont à ses côtés
      for (const a of alliesAtHand(state)) { a.locationId = road.locationId; a.activity = { kind: 'patrol', locationId: road.locationId, since: state.time, note: `Escorte ${fullName(p)}` }; }
      const demand = Math.max(10, Math.floor(p.money * 0.6));
      state.encounter = {
        kind: 'bandits', enemies: bandits.map(b => b.id), hp: Object.fromEntries(bandits.map(b => [b.id, Math.round(b.health)])),
        demand, orgId: gang.id, destination: to, remainingMinutes: Math.max(0, minutes - until), roadId: road.locationId,
        log: [`Sur ${leLieu(state.locations[road.locationId].name)}, ${bandits.length} brigands masqués te barrent le chemin : « La bourse ou la vie ! ${demand} deniers, et tu passes. »`], round: 0,
      };
      return { ok: true, message: `Embuscade sur ${leLieu(state.locations[road.locationId].name)} !`, minutes: until };
    }
    elapsed += road.hours * 60;
  }
  return undefined;
}

function enemyFighters(state: GameState): Fighter[] {
  const e = state.encounter!;
  // des brigands masqués restent anonymes dans le récit du combat
  return e.enemies.map((id, i) => ({ ...fighterOf(state.characters[id]), hp: e.hp[id] ?? 0, ...(e.kind === 'bandits' ? { name: `le brigand ${banditNickname(i)}` } : {}) }));
}
function startHp(state: GameState): number {
  return state.encounter!.enemies.reduce((s, id) => s + Math.round(state.characters[id].health), 0);
}

/** Fin de rencontre : les bandits regagnent leurs foyers, le joueur reprend sa route. */
function endEncounter(state: GameState, continueJourney: boolean): number {
  const e = state.encounter!;
  for (const id of e.enemies) {
    const c = state.characters[id];
    if (c.alive && e.kind === 'bandits' && (c.jailedUntil ?? 0) <= state.time) { c.locationId = c.homeId; c.activity = { kind: 'idle', locationId: c.homeId, since: state.time, note: 'Rentre discrètement' }; }
  }
  state.encounter = undefined;
  const p = player(state);
  // escorte (story 002) : le sort du convoi se décide avant la fin du trajet (il pourrait arriver et disparaître)
  if (e.convoy) {
    if (e.convoySaved) convoyRepelled(state, e.convoy);
    else escortNote = loseEscortedConvoy(state, e.convoy, state.orgs[e.orgId!], e.roadId);
  }
  if (continueJourney && e.destination && p.alive) {
    p.activity = { kind: 'travel', locationId: p.locationId, since: state.time, note: 'Reprend la route' };
    p.locationId = e.destination;
    finish(state, p, e.remainingMinutes);
    recordPrices(state, settlementIdOf(state, e.destination));
    if (e.convoy && e.convoySaved) escortNote = settleEscort(state, e.convoy, true);
    return e.remainingMinutes;
  }
  return 0;
}

/** Phrase sur le sort du convoi escorté, ajoutée au récit de la rencontre qui s'achève (story 002). */
let escortNote = '';

export type EncounterChoice = 'fight' | 'strike' | 'guard' | 'feint' | 'flee' | 'pay' | 'parley' | 'surrender';

export function encounterAction(state: GameState, choice0: EncounterChoice): ActionResult {
  escortNote = '';
  const r = encounterTurn(state, choice0);
  if (escortNote) { r.message = `${r.message} ${escortNote}`; escortNote = ''; }
  return r;
}

function encounterTurn(state: GameState, choice0: EncounterChoice): ActionResult {
  if (state.gameOver) return no('La partie est terminée.');
  const e = state.encounter;
  if (!e) return no('Aucune rencontre en cours.');
  // assaut de tournoi (phase 12)
  if (e.kind === 'duel') {
    if (choice0 === 'flee' || choice0 === 'pay' || choice0 === 'parley') return no('En lice, on se bat ou l’on cède l’assaut.');
    return boutAction(state, choice0);
  }
  const p = player(state);
  e.round += 1;
  const log: string[] = [];
  const pf = fighterOf(p);
  const foes = enemyFighters(state);
  // posture choisie pour ce tour (phase 12) : toutes reviennent à se battre
  const stance: Stance | undefined = choice0 === 'fight' || choice0 === 'strike' || choice0 === 'guard' || choice0 === 'feint' ? choice0 : undefined;
  const choice: 'fight' | 'flee' | 'pay' | 'parley' | 'surrender' = stance ? 'fight' : choice0 as 'flee' | 'pay' | 'parley' | 'surrender';
  if (stance && stance !== 'fight') applyStance(state, pf, p, stance, e.enemies.map(id => state.characters[id]), log);
  const hp0 = pf.hp;
  // l'arme s'use quand on frappe, l'armure quand on encaisse (phase 10)
  const settle = () => { p.health = clamp(pf.hp, 0, 100); for (const f of foes) e.hp[f.id] = f.hp; e.log.push(...wearGear(state, p, choice === 'fight', pf.hp < hp0)); };
  const enemyVolley = () => { exchange(state, foes, [pf], log); /* l'adversaire frappe ; le joueur ne riposte pas */ };

  if (e.kind === 'bandits') {
    const gang = state.orgs[e.orgId!];
    switch (choice) {
      case 'pay': {
        const cash = Math.min(p.money, e.demand);
        transferMoney(state, P.c(p.id), P.o(gang.id), cash);
        let goods = '';
        if (cash < e.demand) goods = takeHalfGoods(state, p, gang);
        logEvent(state, { type: 'ambush', targetId: p.id, locationId: e.roadId, importance: 2, text: `Des brigands te rançonnent sur la route (${cash} d${goods ? `, ${goods}` : ''}).`, witnesses: [p.id] });
        e.convoySaved = true; // la rançon payée, ils laissent passer le convoi
        const m = endEncounter(state, true);
        return ok(`Tu paies ${cash} d${goods ? ` et abandonnes ${goods}` : ''}. Les brigands s'écartent et tu reprends ta route.`, m);
      }
      case 'surrender': {
        const cash = p.money;
        transferMoney(state, P.c(p.id), P.o(gang.id), cash);
        const goods = takeHalfGoods(state, p, gang);
        const m = endEncounter(state, true);
        return ok(`Tu te rends. Ils prennent ${cash} d${goods ? ` et ${goods}` : ''}, puis te laissent repartir.`, m);
      }
      case 'parley': {
        const friend = e.enemies.map(id => state.characters[id]).find(c => getRelation(state, c.id, p.id).affinity >= 20);
        if (friend) {
          e.convoySaved = true;
          const m = endEncounter(state, true);
          return ok(`${friend.firstName} te reconnaît sous son masque et fait signe aux autres de te laisser passer. (Tu sais désormais qu'il est des leurs.)`, m);
        }
        if (chance(state, 0.15 + p.skills.diplomatie / 150 + p.attributes.charisme * 0.02)) {
          e.demand = Math.ceil(e.demand / 2);
          return ok(`Tu parlementes habilement : ils se contenteraient de ${e.demand} d.`, 0);
        }
        enemyVolley(); settle();
        e.log.push(...log);
        return checkPlayerDown(state, `Ils n'ont pas envie de discuter. ${log.join(' ')}`);
      }
      case 'flee': {
        if (chance(state, clamp(0.35 + p.attributes.agilite * 0.04 - (e.enemies.length - 1) * 0.08, 0.1, 0.85))) {
          const m = endEncounter(state, true);
          return ok('Tu t’échappes à travers les fourrés et rejoins la route plus loin.', m);
        }
        enemyVolley(); settle();
        e.log.push(...log);
        return checkPlayerDown(state, `Ils te rattrapent ! ${log.join(' ')}`);
      }
      case 'fight': {
        // les hommes d'armes présents frappent avec le joueur et encaissent avec lui (phase 11)
        // story 010 : les habitants qui escortent le même convoi se battent aussi
        const hired = encounterEscorts(state);
        const allies = [...alliesAtHand(state).filter(a => a.locationId === p.locationId), ...hired];
        const lead = commandBonus(p); // tes hommes se battent mieux sous un chef aguerri (phase 14)
        const af = allies.map(a => { const f = fighterOf(a); f.attack += lead.attack; f.defense += lead.defense; return f; });
        exchange(state, [pf, ...af], foes, log); settle();
        allies.forEach((a, i) => e.log.push(...wearGear(state, a, true, af[i].hp < a.health)));
        for (const id of applyWounds(state, af, 0.15)) killCharacter(state, state.characters[id], hired.some(h => h.id === id) ? 'en escortant un convoi' : 'en défendant son capitaine');
        e.log.push(...log);
        const left = foes.reduce((s, f) => s + f.hp, 0);
        if (left <= startHp(state) * 0.5 || foes.every(f => f.hp === 0)) return banditsRouted(state, foes, log);
        return checkPlayerDown(state, log.join(' '));
      }
    }
  }
  // Arrestation
  const w = wantedFor(state, p.id);
  const sid = settlementIdOf(state, p.locationId);
  switch (choice) {
    case 'surrender': {
      state.encounter = undefined;
      // playtest C111 : la bourse et la besace fondaient sans un mot (« ta dette est réglée ») ; on chiffre
      const m0 = p.money, food0 = FOODS.reduce((n, it) => n + qty(p.inventory, it), 0);
      jail(state, p, sid, 3, w?.reason ?? 'trouble à l’ordre public');
      const fine = m0 - p.money;
      // trois jours de geôle passent
      advanceTime(state, 3 * MIN_PER_DAY);
      const eaten = food0 - FOODS.reduce((n, it) => n + qty(p.inventory, it), 0);
      return ok(`Tu te rends : amende de ${fine} d. Trois jours de prison passent${eaten > 0 ? ` (tu y manges ${eaten} de tes vivres)` : ''} ; on te relâche, ta dette envers la justice est réglée. Bourse ${m0} → ${p.money} d.`, 3 * MIN_PER_DAY);
    }
    case 'pay': {
      const bribe = Math.ceil((w?.bounty ?? 20) / 2);
      const honest = e.enemies.some(id => state.characters[id].traits.includes('honnete'));
      if (!honest && p.money >= bribe) {
        const taker = state.characters[e.enemies[0]];
        transferMoney(state, P.c(p.id), P.c(taker.id), bribe);
        state.wanted = state.wanted.filter(x => x.characterId !== p.id);
        state.encounter = undefined;
        logEvent(state, { type: 'arrest', actorId: taker.id, targetId: p.id, importance: 2, text: `${fullName(taker)} empoche ${bribe} d et laisse filer ${fullName(p)}.`, witnesses: e.enemies.slice() });
        return ok(`${taker.firstName} empoche tes ${bribe} d et regarde ailleurs. Ton avis de recherche disparaît… des registres de ce garde, du moins.`, 0);
      }
      if (w) w.bounty += 15;
      enemyVolley(); settle();
      return checkPlayerDown(state, honest ? `« Tu crois m'acheter ? » La prime sur ta tête augmente. ${log.join(' ')}` : `Tu n'as pas de quoi les corrompre. ${log.join(' ')}`);
    }
    case 'flee': {
      if (chance(state, clamp(0.3 + p.attributes.agilite * 0.04, 0.1, 0.8))) {
        state.encounter = undefined;
        p.locationId = state.settlements[sid].squareId;
        if (w) w.bounty += 10;
        return ok('Tu files entre les étals et sèmes les gardes. La prime sur ta tête augmente.', 0);
      }
      enemyVolley(); settle();
      return checkPlayerDown(state, `Ils t'agrippent ! ${log.join(' ')}`);
    }
    case 'parley': {
      return ok('« Explique-toi devant l’intendant. » Ils ne lâchent pas prise.', 0);
    }
    case 'fight': {
      exchange(state, [pf], foes, log); settle();
      const left = foes.reduce((s, f) => s + f.hp, 0);
      if (left <= startHp(state) * 0.5 || foes.every(f => f.hp === 0)) {
        for (const id of applyWounds(state, foes, 0.1)) killCharacter(state, state.characters[id], 'en tentant une arrestation');
        if (w) w.bounty += 40; else addWanted(state, p.id, sid, 'violences contre la garde', 60);
        for (const f of foes) modifyRelation(state, f.id, p.id, -30, -30);
        state.encounter = undefined;
        logEvent(state, { type: 'arrest', actorId: p.id, importance: 3, locationId: p.locationId, text: `${fullName(p)} se débat et met les gardes en déroute.`, witnesses: e.enemies.slice() });
        return ok(`Tu mets les gardes en déroute et prends la fuite. ${log.join(' ')} Tu es plus recherché${p.sex === 'F' ? 'e' : ''} que jamais.`, 0);
      }
      return checkPlayerDown(state, log.join(' '), true);
    }
  }
}

function takeHalfGoods(state: GameState, p: Character, gang: Organization): string {
  const taken: string[] = [];
  for (const it of ITEM_IDS) {
    const n = Math.floor(qty(p.inventory, it) / 2);
    if (n > 0 && transferItem(state, P.c(p.id), P.o(gang.id), it, n)) taken.push(`${n} ${n > 1 ? ITEMS[it].plural : ITEMS[it].name}`);
  }
  return taken.join(', ');
}

/** Le joueur à terre : arrestation (non mortelle) ou brigands (peut-être mortel, et dépouillé). */
function checkPlayerDown(state: GameState, text: string, arrest = false): ActionResult {
  const p = player(state);
  const e = state.encounter!;
  if (p.health > 0) return ok(text, 0);
  if (arrest || e.kind === 'arrest') {
    p.health = 10;
    const sid = settlementIdOf(state, p.locationId);
    state.encounter = undefined;
    jail(state, p, sid, 5, wantedFor(state, p.id)?.reason ?? 'rébellion');
    advanceTime(state, 5 * MIN_PER_DAY);
    return ok(`${text} Tu t'effondres. Tu te réveilles en prison, où tu passes cinq jours.`, 5 * MIN_PER_DAY);
  }
  if (rand(state) < 0.3) {
    killCharacter(state, p, 'sous les coups de brigands');
    if (e.convoy) escortNote = loseEscortedConvoy(state, e.convoy, state.orgs[e.orgId!], e.roadId);
    state.encounter = undefined;
    return ok(`${text} Tu t'effondres sur la route…`, 0);
  }
  p.health = 8;
  const gang = state.orgs[e.orgId!];
  const cash = p.money;
  transferMoney(state, P.c(p.id), P.o(gang.id), cash);
  const goods = takeHalfGoods(state, p, gang);
  const m = endEncounter(state, true);
  return ok(`${text} Tu perds connaissance. À ton réveil, ta bourse (${cash} d)${goods ? ` et ${goods}` : ''} a disparu. Tu reprends péniblement la route.`, m);
}

/** Les brigands s'enfuient : les blessés restent à terre, prisonniers ou morts ; primes versées. */
function banditsRouted(state: GameState, foes: Fighter[], log: string[]): ActionResult {
  const p = player(state);
  const e = state.encounter!;
  const downed = foes.filter(f => f.hp <= 0).map(f => state.characters[f.id]);
  const dead = applyWounds(state, foes, 0.3);
  let bounty = 0;
  const notes: string[] = [];
  const dest = e.destination ? settlementIdOf(state, e.destination) : settlementIdOf(state, p.homeId);
  for (const c of downed) {
    if (dead.includes(c.id)) { bounty += payBounty(state, p, c); killCharacter(state, c, `tué par ${fullName(p)}`); notes.push(`${c.firstName} est mort${c.sex === 'F' ? 'e' : ''}`); continue; }
    bounty += payBounty(state, p, c);
    const house = houseOf(state, dest);
    const reward = house ? Math.min(15, house.treasury) : 0; // récompense pour un brigand livré vivant
    if (house && reward > 0 && transferMoney(state, P.o(house.id), P.c(p.id), reward)) bounty += reward;
    jail(state, c, dest, 14, 'brigandage');
    notes.push(`tu livres ${fullName(c)} aux gardes`);
  }
  // les fuyards sont désormais connus
  for (const c of e.enemies.map(id => state.characters[id]).filter(c => c.alive && !downed.includes(c))) {
    if (chance(state, 0.4 + p.attributes.perception * 0.04)) { addWanted(state, c.id, dest, 'brigandage', 40); notes.push(`tu as reconnu ${fullName(c)}`); }
  }
  logEvent(state, { type: 'ambush', actorId: e.enemies[0], targetId: p.id, locationId: e.roadId, importance: 3,
    text: `Tu mets en fuite des brigands sur ${leLieu(state.locations[e.roadId!].name)}.`, witnesses: [p.id, ...e.enemies] });
  const gang = state.orgs[e.orgId!];
  gang.heat += 20;
  e.convoySaved = true;
  const m = endEncounter(state, true);
  return ok(`${log.join(' ')} Les brigands s'enfuient ! ${notes.join(' ; ')}${bounty ? `. Primes perçues.` : '.'}`, m);
}

// ── Requêtes auprès d'un seigneur ───────────────────────────

export type PetitionKind = 'ecuyer' | 'conseiller' | 'enlist' | 'denounce' | 'lower_tax' | 'raise_tax' | 'peace';

export function houseLedBy(state: GameState, lordId: string): Organization | undefined {
  return orgList(state, 'house').find(h => h.leaderId === lordId);
}

export function petition(state: GameState, lordId: string, kind: PetitionKind): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const lord = state.characters[lordId];
  const house = houseLedBy(state, lordId);
  if (!house || !lord?.alive) return no('Seul un seigneur peut accorder cela.');
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return no(`${lord.firstName} n'est pas là pour t'entendre.`);
  const r = getRelation(state, lord.id, p.id);
  const wanted = wantedFor(state, p.id);
  const done = (msg: string, mins = 30) => { finish(state, p, mins); return ok(msg, mins); };
  if (wanted && kind !== 'denounce') return done(`${lord.firstName} te fait chasser : on te recherche pour ${wanted.reason}.`, 10);
  switch (kind) {
    case 'ecuyer': {
      if (p.title) return no('Tu portes déjà un titre.');
      const worthy = p.skills.combat >= 25 && r.affinity >= 20;
      const fee = 200;
      if (!worthy && !(p.money >= fee && r.affinity >= 0)) return done(`${lord.firstName} refuse : il faut avoir fait ses preuves (combat 25, son estime) ou s'acquitter de ${fee} d de droits.`, 15);
      if (!worthy) transferMoney(state, P.c(p.id), P.o(house.id), fee);
      p.title = 'ecuyer';
      joinOrg(state, house, p, 'vassal');
      modifyRelation(state, lord.id, p.id, 5, 10);
      logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 3, text: `${fullName(lord)} fait ${de(fullName(p))} un écuyer ${deLieu(house.name)}.`, witnesses: [lord.id] });
      return done(`${lord.firstName} te fait écuyer ${deLieu(house.name)}${worthy ? '' : ` (${fee} d de droits)`}. Tu es désormais ${p.sex === 'F' ? 'vassale' : 'vassal'} de la maison.`);
    }
    case 'conseiller': {
      if (p.title !== 'ecuyer' || !house.members.includes(p.id)) return no('Il faut d’abord être écuyer de cette maison.');
      if (r.affinity < 35 || r.trust < 30) return done(`${lord.firstName} ne t'accorde pas encore assez de confiance (affinité ${r.affinity}/35, confiance ${r.trust}/30).`, 15);
      p.title = 'conseiller';
      house.roles[p.id] = 'conseiller';
      logEvent(state, { type: 'title', actorId: p.id, targetId: lord.id, importance: 3, text: `${fullName(p)} entre au conseil ${de(fullName(lord))}.`, witnesses: [lord.id] });
      return done(`Te voilà conseiller ${de(fullName(lord))}. ${lord.sex === 'F' ? 'Elle' : 'Il'} écoutera tes avis sur l'impôt et la guerre.`);
    }
    case 'enlist': {
      if (orgsOf(state, p.id, 'house').some(h => h.roles[p.id] === 'soldat')) return no('Tu sers déjà.');
      if (activeContract(state, p.id)) return no('Quitte d’abord ta place actuelle.');
      if (r.trust < -10) return done(`${lord.firstName} ne veut pas de toi dans sa garnison.`, 10);
      joinOrg(state, house, p, 'soldat');
      p.profession = 'soldat';
      return done(`Tu t'engages dans la garnison ${deLieu(house.name)} : 40 d par semaine si tu patrouilles au moins 12 heures. Les soldats en patrouille peuvent arrêter les recherchés.`, 15);
    }
    case 'denounce': {
      const reported: string[] = [];
      // les crimes connus et ceux du dossier (story 036), sauf ceux que le joueur a promis de taire
      for (const sec of playerSecrets(state, p)) {
        const culprit = state.characters[sec.actorId];
        if (!culprit?.alive || wantedFor(state, culprit.id) || culprit.id === lord.id) continue;
        const crime = crimeOf(sec.kind);
        addWanted(state, culprit.id, settlementIdOf(state, p.locationId), crime.reason, crime.bounty);
        reported.push(fullName(culprit));
      }
      if (!reported.length) return done('Tu ne sais rien que la justice ignore.', 10);
      modifyRelation(state, lord.id, p.id, 3, 6);
      return done(`Sur ta dénonciation, ${lord.firstName} fait afficher des avis de recherche : ${reported.join(', ')}.`, 20);
    }
    case 'lower_tax': case 'raise_tax': {
      if (p.title !== 'conseiller') return no('Seul un conseiller peut parler de l’impôt.');
      const sid = settlementIdOf(state, p.locationId);
      const st = state.settlements[sid];
      if (st.lordHouseId !== house.id) return no('Cette localité ne relève pas de ce seigneur.');
      const agree = kind === 'lower_tax' ? (st.unrest >= 45 || r.affinity >= 55) && st.taxRate > 0.02 : (house.treasury < 300 || r.affinity >= 55) && st.taxRate < 0.12;
      if (!agree) return done(`${lord.firstName} écoute, puis décide de ne rien changer.`, 20);
      const old = st.taxRate;
      st.taxRate = Math.round((st.taxRate + (kind === 'lower_tax' ? -0.01 : 0.01)) * 100) / 100;
      logEvent(state, { type: 'tax_change', actorId: lord.id, locationId: st.squareId, importance: 2, text: `Sur le conseil ${de(fullName(p))}, ${fullName(lord)} fait passer l'impôt de ${st.name} de ${Math.round(old * 100)} % à ${Math.round(st.taxRate * 100)} %.` });
      return done(`${lord.firstName} suit ton conseil : l'impôt de ${st.name} passe à ${Math.round(st.taxRate * 100)} %.`, 20);
    }
    case 'peace': {
      if (p.title !== 'conseiller') return no('Seul un conseiller peut parler de paix.');
      const war = activeWar(state, house.id);
      if (!war) return no('Aucune guerre en cours.');
      const losing = (war.attackerId === house.id ? war.victories.defender : war.victories.attacker) > 0;
      if (!(losing || r.affinity >= 60)) return done(`${lord.firstName} veut encore se battre.`, 20);
      war.status = 'ended';
      war.outcome = `paix blanche négociée par ${fullName(p)}`;
      logEvent(state, { type: 'peace', actorId: p.id, importance: 3, text: `Sur le conseil ${de(fullName(p))}, ${leLieu(house.name)} signe une paix blanche.`, witnesses: [lord.id] });
      return done(`Ton conseil l'emporte : ${leLieu(house.name)} signe la paix.`, 30);
    }
  }
}

/** Patrouiller (soldat) : présence dissuasive, arrestations possibles, heures de service comptées. */
export function patrol(state: GameState, hours: number): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const house = orgsOf(state, p.id, 'house').find(h => h.roles[p.id] === 'soldat');
  if (!house) return no('Il faut être soldat d’une maison.');
  const loc = state.locations[p.locationId];
  const own = loc.kind === 'road' ? true : state.settlements[loc.settlementId]?.lordHouseId === house.id;
  if (!own || (loc.kind !== 'square' && loc.kind !== 'road')) return no('On patrouille sur la place d’une localité de ta maison.');
  p.activity = { kind: 'patrol', locationId: p.locationId, since: state.time, note: 'Patrouille' };
  // Un recherché croisé pendant la ronde : tentative d'arrestation (prime à la clé)
  let caught = '';
  const sid = loc.kind === 'road' ? settlementIdOf(state, p.homeId) : loc.settlementId;
  const suspect = state.wanted.map(w => state.characters[w.characterId])
    .find(c => c && c.alive && !c.isPlayer && c.locationId === p.locationId && (c.jailedUntil ?? 0) <= state.time);
  if (suspect) {
    const law = [p, ...charactersAt(state, p.locationId).filter(c => c.id !== suspect.id && (c.profession === 'garde' || c.profession === 'soldat'))];
    const w = wantedFor(state, suspect.id)!;
    const bounty = w.bounty;
    const before = p.money;
    const jailedNow = arrestNpc(state, suspect, law, sid);
    if (jailedNow) {
      // la prime promise revient à celui qui a procédé à l'arrestation
      const house2 = state.orgs[w.houseId];
      const pay = Math.min(bounty, house2.treasury);
      if (pay > 0) transferMoney(state, P.o(house2.id), P.c(p.id), pay);
      caught = ` Tu arrêtes ${fullName(suspect)} : ${p.money - before} d de prime.`;
    } else caught = ` ${fullName(suspect)} t'échappe après une rixe.`;
  }
  const h = Math.max(1, Math.min(8, Math.floor(hours)));
  finish(state, p, h * 60);
  return ok(`Tu patrouilles ${formatDuration(h * 60)} (${house.service[p.id] ?? 0} h cette semaine).${caught}`, h * 60);
}

// ── Famille du joueur (phase 5) ─────────────────────────────

/** Faire la cour : l'attirance grandit selon le charme, la conversation et l'entente. */
export function court(state: GameState, npcId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const n = state.characters[npcId];
  if (!n?.alive || n.locationId !== p.locationId || n.activity.kind === 'sleep') return no('Cette personne n’est pas là.');
  if (p.age < 16 || n.age < 16) return no('Vous êtes trop jeunes.');
  if (p.spouseId) return no(p.sex === 'F' ? 'Tu es mariée.' : 'Tu es marié.');
  if (n.spouseId) return no(`${n.firstName} est déjà marié${n.sex === 'F' ? 'e' : ''}.`);
  if (kin(state, p, n)) return no('Ce serait inconvenant : vous êtes de la même famille.');
  const r = getRelation(state, n.id, p.id);
  if (r.affinity < 25) {
    modifyRelation(state, n.id, p.id, -3, -1);
    finish(state, p, 15);
    return ok(`${n.firstName} trouve tes avances déplacées : vous vous connaissez à peine. (affinité −3)`, 15);
  }
  const gain = Math.max(0, Math.round(4 + (p.attributes.charisme - 5) * 1.5 + p.skills.diplomatie / 15 + compatibility(p, n) * 6 + (r.affinity - 25) / 8 + rand(state) * 4 - 2));
  const rel = ensureRelation(state, n.id, p.id, state.time);
  rel.romance = Math.min(100, (rel.romance ?? 0) + gain);
  modifyRelation(state, n.id, p.id, 2, 1);
  p.needs.social = clamp(p.needs.social + 10, 0, 100);
  finish(state, p, 30);
  const rm = rel.romance;
  const mood = rm >= 70 ? 'rougit et ne cache plus son inclination' : rm >= 40 ? 'sourit volontiers à tes attentions' : rm >= 15 ? 'semble flatté' + (n.sex === 'F' ? 'e' : '') : 'reste sur la réserve';
  return ok(`Tu fais la cour à ${n.firstName}, qui ${mood}. (attirance ${rm}/100)`, 30);
}

export function proposeMarriage(state: GameState, npcId: string): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const n = state.characters[npcId];
  if (!n?.alive || n.locationId !== p.locationId) return no('Cette personne n’est pas là.');
  if (p.spouseId || n.spouseId || n.betrothedTo || kin(state, p, n) || p.age < 16 || n.age < 16) return no('Ce mariage est impossible.');
  if ((p.church?.rank ?? 0) >= 3) return no(`${p.sex === 'F' ? 'Une prieure' : 'Un curé'} ne se marie pas.`); // story 030
  const r = getRelation(state, n.id, p.id);
  if ((r.romance ?? 0) < 70 || r.affinity < 50 || r.trust < 30) {
    finish(state, p, 15);
    return ok(`${n.firstName} décline : « Pas encore. » (attirance ${r.romance ?? 0}/70, affinité ${r.affinity}/50, confiance ${r.trust}/30)`, 15);
  }
  const rented = state.properties.filter(pr => pr.tenantId === p.id);
  wed(state, p, n);
  finish(state, p, 120);
  // la chambre rendue au mariage passait inaperçue : on le dit (playtest C52)
  const given = rented.filter(pr => pr.tenantId !== p.id).map(pr => pr.name);
  return ok(`${n.firstName} accepte ! Les noces sont célébrées. Vous partagez désormais un foyer${p.homeId === n.homeId ? ` (${state.locations[p.homeId].name})` : ''}.${given.length ? ` Tu rends ${given.join(' et ')} pour t’y installer.` : ''}`, 120);
}

/** Cherche la meilleure place sous contrat dans la localité et la signe (pilote automatique). */
export function autoFindWork(state: GameState, p: Character): boolean {
  if (activeContract(state, p.id) || state.locations[p.locationId]?.kind === 'road') return false;
  const best = businessesIn(state, hereSettlement(state, p).id)
    .map(b => ({ b, o: jobOffer(state, b, p) }))
    .filter(x => x.o.ok)
    .sort((x, y) => y.o.wage - x.o.wage || (x.b.id < y.b.id ? -1 : 1))[0];
  if (!best) return false;
  const from = p.locationId;
  p.locationId = best.b.locationId; // on se présente sur place
  const r = signContract(state, best.b.id);
  if (!r.ok) p.locationId = from;
  return r.ok;
}

/** Une journée de travail payée à l'heure, chez le patron qui fait le plus confiance au joueur. */
export function autoDayLabour(state: GameState, p: Character, hours: number): boolean {
  if (hours < 2 || state.locations[p.locationId]?.kind === 'road') return false;
  const options = businessesIn(state, hereSettlement(state, p).id)
    .filter(b => b.kind !== 'market')
    .map(b => {
      const from = p.locationId;
      p.locationId = b.locationId;
      const ok = canWork(state, b, p).ok;
      p.locationId = from;
      const trust = b.ownerId ? getRelation(state, b.ownerId, p.id).trust : 0;
      return { b, ok, score: trust + dayWageOffer(state, b, p) * 2 };
    })
    .filter(x => x.ok)
    .sort((x, y) => y.score - x.score || (x.b.id < y.b.id ? -1 : 1));
  const best = options[0];
  if (!best) return false;
  const from = p.locationId;
  p.locationId = best.b.locationId;
  const r = work(state, best.b.id, hours);
  if (!r.ok) p.locationId = from;
  return r.ok;
}

/** Le joueur a-t-il mieux à faire que chercher une place ? (seigneur, soldat d'une maison, propriétaire) */
export function hasVocation(state: GameState, p: Character): boolean {
  if (orgList(state, 'house').some(h => h.leaderId === p.id)) return true;
  if (orgsOf(state, p.id, 'house').some(h => h.roles[p.id] === 'soldat')) return true;
  return ownedBusinesses(state, p).length > 0;
}

/**
 * Intendance du pilote automatique, chaque matin : vivre de ses affaires quand la bourse est vide,
 * et garder au trésor de sa maison de quoi solder la garnison quatre semaines.
 * Renvoie le récit de ce qui a été fait.
 */
export function autoSteward(state: GameState, p: Character): string[] {
  const done: string[] = [];
  if (!p.alive || state.locations[p.locationId]?.kind === 'road') return done;
  // 1. subsistance : on prélève sur la caisse de ses affaires, sans entamer leur réserve ;
  //    la bourse doit aussi pouvoir payer l'escorte (6 d par homme et par jour) une semaine
  const escort = retinue(state, p).length * RETINUE_PAY;
  const low = 40 + escort * 3, target = 80 + escort * 7;
  if (p.money < low) {
    for (const b of ownedBusinesses(state, p).sort((x, y) => y.treasury - x.treasury || (x.id < y.id ? -1 : 1))) {
      const n = Math.min(target - p.money, b.treasury - reserveFor(b));
      if (n > 0 && transferMoney(state, P.b(b.id), P.c(p.id), n)) { ownerFlow(state, b, n, true); done.push(`${n} d prélevés sur ${leLieu(b.name)} pour vivre`); }
      if (p.money >= low) break;
    }
  }
  // 1 bis. la solde de cette nuit avant tout : si la bourse ne la couvre pas, on prend le manque sur la caisse des
  //    affaires, réserve comprise ; sinon les hommes d'armes partaient alors que l'affaire avait de quoi les payer
  //    (story 001 : révélé par le scénario « seigneur au pilote » de phase13)
  //    (la journée coûte aussi : on garde deux nuits de solde et de quoi manger)
  const keep = escort > 0 ? escort * 2 + 20 : 0;
  for (const b of ownedBusinesses(state, p).sort((x, y) => y.treasury - x.treasury || (x.id < y.id ? -1 : 1))) {
    const n = Math.min(keep - p.money, b.treasury);
    if (n <= 0) break;
    if (transferMoney(state, P.b(b.id), P.c(p.id), n)) { ownerFlow(state, b, n, true); done.push(`${n} d pris sur ${leLieu(b.name)} pour la solde de tes hommes`); }
  }
  // 2. la maison : de quoi solder la garnison un mois — d'abord sur la bourse, puis sur les bénéfices des affaires
  const h = orgList(state, 'house').find(o => o.leaderId === p.id);
  if (h) {
    const need = garrison(state, h).length * SOLDIER_PAY * 4 + 50;
    const give = Math.min(p.money - 100 - escort * 7, need - h.treasury);
    if (give > 0 && transferMoney(state, P.c(p.id), P.o(h.id), give)) done.push(`${give} d de ta bourse versés au trésor ${deLieu(h.name)} pour la solde`);
    for (const b of ownedBusinesses(state, p).sort((x, y) => y.treasury - x.treasury || (x.id < y.id ? -1 : 1))) {
      const short = need - h.treasury;
      if (short <= 0) break;
      const n = Math.min(short, b.treasury - reserveFor(b) - 50); // l'affaire garde sa réserve, et un peu plus
      if (n > 0 && transferMoney(state, P.b(b.id), P.o(h.id), n)) { ownerFlow(state, b, n, true, true); done.push(`${n} d des bénéfices ${deLieu(b.name)} versés au trésor ${deLieu(h.name)} pour la solde`); }
    }
  }
  // 3. comme tout patron du pays, on renfloue de ses deniers une affaire tombée sous sa réserve, tant qu'elle se
  //    lance (quatre semaines) ou qu'elle a gagné de l'argent la semaine passée : sinon le pilote automatique
  //    laissait mourir la boutique d'un joueur riche, faute de quoi payer ses ouvriers (playtest C12)
  const day = toDate(state.time).day;
  for (const b of ownedBusinesses(state, p).filter(x => x.kind !== 'manor').sort((x, y) => x.id < y.id ? -1 : 1)) {
    // sans ouvrier, de quoi embaucher (l'embauche exige 1,2 fois la réserve), sinon la réserve seule
    const reserve = b.employees.length ? reserveFor(b) : Math.ceil(reserveFor(b) * 1.3);
    if (b.treasury >= reserve) continue;
    const last = b.books?.past[0];
    const young = b.founded !== undefined && day - b.founded < 28;
    const earned = !!last && last.sales + last.other - last.purchases - last.wages - last.taxes >= 0;
    if (!young && !earned) continue;
    const n = Math.min(reserve - b.treasury, p.money - target - 100);
    if (n > 0 && transferMoney(state, P.c(p.id), P.b(b.id), n)) { ownerFlow(state, b, n, false); done.push(`${n} d de ta bourse versés à la caisse ${deLieu(b.name)}`); }
  }
  return done;
}



/**
 * Le seigneur tient audience chaque semaine dans le fief où il se trouve quand la grogne monte (10 h, 2 h).
 * Renvoie le récit, ou rien.
 */
export function autoAudience(state: GameState, p: Character): string | undefined {
  const h = orgList(state, 'house').find(o => o.leaderId === p.id);
  if (!h || state.locations[p.locationId]?.kind === 'road' || p.needs.energy < 30) return undefined;
  const st = hereSettlement(state, p);
  const day = toDate(state.time).day;
  if (st.lordHouseId !== h.id || st.unrest < 30 || (st.audienceDay !== undefined && day - st.audienceDay < 7)) return undefined;
  const from = p.locationId;
  p.locationId = state.businesses[st.manorId].locationId; // il se rend à l'intendance
  const r = holdAudience(state);
  if (!r.ok) { p.locationId = from; return undefined; }
  return `audience tenue à ${st.name} (grogne ${st.unrest})`;
}

interface Snapshot { money: number; life: string; health: number; biz: Record<string, number>; house?: { id: string; treasury: number; soldiers: number }; job?: string }
function snapshot(state: GameState, p: Character): Snapshot {
  const h = orgList(state, 'house').find(o => o.leaderId === p.id);
  const k = activeContract(state, p.id);
  return {
    money: p.money, life: p.lifestyle ?? 'frugal', health: Math.round(p.health),
    biz: Object.fromEntries(ownedBusinesses(state, p).map(b => [b.id, b.treasury])),
    house: h ? { id: h.id, treasury: h.treasury, soldiers: garrison(state, h).length } : undefined,
    job: k ? `${gradeName(k.grade ?? 'compagnon', p.sex).toLowerCase()} ${aLieu(state.businesses[k.businessId].name)}` : undefined,
  };
}

const COUNT_WORDS = ['aucun', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];

/** « au matin » d'un tournoi : dans combien de jours, en toutes lettres. */
function inDays(n: number): string {
  return n <= 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${COUNT_WORDS[n] ?? n} jours`;
}

/** Les faits que le récit de la semaine montre, et la prime de contremaître qui rejoint la ligne du travail. */
export interface WeekFacts { facts: string[]; bonus: number }

/**
 * Story 021 : les faits marquants du récit de « Vivre une semaine », sans redites. Le joueur y lit les faits
 * d'importance 2 ou plus, nés depuis `seq0`, dont il est acteur ou cible ou qu'il connaît (les trois derniers, une
 * fois chacun) ; mais :
 * - la satisfaction du patron ne se dit qu'à la première bonne semaine d'une place, et après un avertissement ;
 * - la prime de contremaître n'est plus un fait : son montant rejoint la ligne du travail (`bonus`) ;
 * - les tournois annoncés ensemble tiennent en une phrase ;
 * - l'embauche du joueur à sa place actuelle se tait quand le récit nomme déjà la nouvelle place (`placeSaid` ;
 *   playtest du 17/12/2026 : « Nouvelle place : apprenti… », puis « Aymeric … entre en apprentissage… »).
 * Les faits ainsi tus ou redits sont marqués `told` (pas de notification en double). Aucun dé, aucun effet.
 */
export function weekFacts(state: GameState, p: Character, seq0: number, opts: { placeSaid?: boolean } = {}): WeekFacts {
  const seen = new Set<string>();
  const evs = state.events.filter(e => Number(e.id.slice(1)) > seq0 && e.importance >= 2 && (e.actorId === p.id || e.targetId === p.id || p.knownEvents.includes(e.id)))
    .filter(e => !seen.has(e.text) && !!seen.add(e.text)); // un fait répété ne compte qu'une fois
  const told = (e: WorldEvent) => { e.data = { ...e.data, told: 1 }; };
  const tourneys = evs.filter(e => e.type === 'festival' && e.data?.tourney !== undefined && state.tourneys?.some(t => t.id === e.data!.tourney));
  const facts: string[] = [];
  let bonus = 0;
  for (const e of evs) {
    if (e.type === 'work_praise' && e.actorId === p.id) {
      told(e);
      const after = Number(e.data?.after ?? 0);
      if (e.data?.week !== 1 && !after) continue; // le lundi ordinaire : rien de neuf
      const boss = e.targetId ? state.characters[e.targetId] : undefined;
      const b = e.businessId ? state.businesses[e.businessId] : undefined;
      const fem = !boss || boss.sex === 'F' ? 'e' : '';
      facts.push(`${boss ? fullName(boss) : 'L’intendance'} ${after ? `est de nouveau satisfait${fem}` : `se dit satisfait${fem}`} de ton travail${b ? ` ${aLieu(b.name)}` : ''}.`);
    } else if (e.type === 'dividend' && e.actorId === p.id && e.businessId) {
      told(e);
      bonus += Number(e.data?.amount ?? /(\d+) d/.exec(e.text)?.[1] ?? 0);
    } else if (opts.placeSaid && e.type === 'contract' && e.actorId === p.id && e.businessId && e.businessId === activeContract(state, p.id)?.businessId) {
      told(e);
    } else if (tourneys.length > 1 && tourneys.includes(e)) {
      told(e);
      if (e !== tourneys[tourneys.length - 1]) continue;
      const ts = tourneys.map(x => state.tourneys!.find(t => t.id === x.data!.tourney)!);
      const towns = ts.map((t, i) => `à ${state.settlements[t.settlementId].name} (${t.purse} d${i ? '' : ' au vainqueur'})`);
      const when = inDays(ts[0].day - toDate(state.time).day);
      const n = COUNT_WORDS[ts.length] ?? String(ts.length);
      facts.push(`${n[0].toUpperCase()}${n.slice(1)} tournois sont annoncés pour ${when}, au matin : ${towns.slice(0, -1).join(', ')} et ${towns[towns.length - 1]} ; inscription : ${ts[0].fee} d.`);
    } else facts.push(e.text);
  }
  return { facts: facts.slice(-3), bonus };
}

/** Une ligne du journal « Ma vie » : un fait et, pour la routine regroupée, combien de fois et depuis quand. */
export interface LifeRow { e: WorldEvent; note?: string }

/**
 * La louange ordinaire du lundi (celle du joueur, ou celle de ses ouvriers quand il est le patron) et la prime de
 * contremaître du joueur : de la routine, regroupée par ouvrier et par affaire.
 */
function routineKey(e: WorldEvent, pid: string): string | undefined {
  if (!e.businessId || !e.actorId) return undefined;
  if (e.type === 'work_praise' && (e.actorId === pid || e.targetId === pid) && e.data?.week !== 1 && !Number(e.data?.after ?? 0)) return `louange ${e.actorId} ${e.businessId}`;
  if (e.type === 'dividend' && e.actorId === pid) return `prime ${e.businessId}`;
  return undefined;
}

/**
 * Le journal « Ma vie » (limite connue de la story 021) : les faits dont le joueur est acteur ou cible, du plus récent
 * au plus ancien. Les louanges ordinaires et les primes d'une même affaire tiennent en une ligne, la plus récente, qui
 * dit combien de semaines et depuis quand (et, pour les primes, leur total). Le journal du moteur ne change pas.
 */
export function lifeJournal(state: GameState, limit = 80): LifeRow[] {
  const pid = state.playerId;
  const mine = state.events.filter(e => e.actorId === pid || e.targetId === pid).sort((a, b) => b.time - a.time);
  interface Group { e: WorldEvent; n: number; first: WorldEvent; sum: number; prime: boolean }
  const groups = new Map<string, Group>();
  const rows: (Group | { e: WorldEvent })[] = [];
  for (const e of mine) {
    const k = routineKey(e, pid);
    if (!k) { rows.push({ e }); continue; }
    const amount = e.type === 'dividend' ? Number(e.data?.amount ?? /(\d+) d/.exec(e.text)?.[1] ?? 0) : 0;
    const g = groups.get(k);
    if (g) { g.n += 1; g.first = e; g.sum += amount; continue; }
    const row: Group = { e, n: 1, first: e, sum: amount, prime: e.type === 'dividend' };
    groups.set(k, row); rows.push(row);
  }
  const since = (t: number) => formatDate(t).split(' ').slice(1).join(' ');
  return rows.slice(0, limit).map(r => !('n' in r) || r.n < 2 ? { e: r.e }
    : { e: r.e, note: `${r.n} ${r.prime ? `primes, ${r.sum} d en tout` : 'semaines'}, depuis le ${since(r.first.time)}` });
}

/**
 * Vivre au jour le jour : l'IA conduit le joueur comme un habitant (manger, dormir, travailler, patrouiller),
 * et son intendant veille à ses affaires et à sa maison. S'interrompt en cas de rencontre, de mort ou de fin.
 */
export function liveDays(state: GameState, days: number): ActionResult {
  const steps = liveDaysSteps(state, days);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/**
 * Les mêmes jours, heure par heure (story 040) : rend la main avant chaque pas avec les minutes déjà vécues, pour que
 * l'écran reste vivant pendant le calcul. `next(true)` arrête là : le bilan porte sur le temps vécu.
 */
export function* liveDaysSteps(state: GameState, days: number): Generator<number, ActionResult, boolean | undefined> {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const before = snapshot(state, p);
  const t0 = state.time, seq0 = state.eventSeq;
  const stewardship: string[] = [];
  let hoursWorked = 0, halted = false, tourney = false, soldePaid = 0, chapter = false, affair = '', due: string | undefined;
  state.autopilotUntil = state.time + days * MIN_PER_DAY;
  const end = state.autopilotUntil;
  stewardship.push(...autoSteward(state, p));
  while (state.time < end) {
    if (yield state.time - t0) { halted = true; break; }
    // C4 (18/12/2026) : la veille de l'échéance d'une affaire acceptée, on rend la main une fois ; le pilote
    // ne va pas trouver le débiteur à ta place
    if (!state.observer && (due = warnAffairDue(state))) break;
    const hour = toDate(state.time).hour;
    if (hour === 7 && p.alive && !state.encounter) stewardship.push(...autoSteward(state, p));
    if (hour === 10 && p.alive && !state.encounter && state.time + 120 <= end) {
      const a = autoAudience(state, p);
      if (a) { stewardship.push(a); if (state.encounter || state.gameOver || state.pendingSuccession) break; continue; }
    }
    // phase 6 : sans place, le pilote automatique se présente chaque matin là où l'on embauche,
    // et sinon fait une journée chez le patron qui le connaît le mieux (c'est ainsi qu'on gagne sa confiance).
    // Phase 13 : un seigneur, un soldat ou un propriétaire ne court pas les embauches.
    if (hour === 7 && !p.employerId && p.alive && !state.encounter && p.needs.energy > 30 && p.needs.hunger < 70 && !hasVocation(state, p) && !autoFindWork(state, p)) {
      if (autoDayLabour(state, p, Math.min(8, Math.floor((end - state.time) / 60)))) {
        if (state.encounter || state.gameOver || state.pendingSuccession) break;
        continue;
      }
    }
    // un tournoi s'ouvre ici ce matin : on rend la main pour que le joueur puisse s'inscrire, au lieu de
    // passer à côté pendant qu'il pétrit (playtest C40). Pas à l'instant du départ, sinon on ne repartirait jamais.
    if (hour === 8 && state.time > t0 && p.alive && !state.observer && !state.encounter && p.money >= TOURNEY_FEE) {
      const t = upcomingTourney(state, settlementIdOf(state, p.locationId));
      if (t && tourneyOpen(state, t)) { tourney = true; break; }
    }
    const dayBefore = toDate(state.time).day;
    advanceTime(state, Math.min(60, end - state.time));
    // la solde part à minuit : la compter pour le bilan, sinon la bourse fond sans explication (playtest C105)
    if (toDate(state.time).day !== dayBefore) soldePaid += retinue(state, p).length * RETINUE_PAY;
    if (p.activity.kind === 'work') hoursWorked += 1;
    if (state.encounter || state.gameOver || state.pendingSuccession) break;
    // story 009 : un chapitre de l'histoire qui s'ouvre arrête le cours des jours, comme une rencontre
    if (state.story?.open !== undefined && state.story.openedAt !== undefined && state.story.openedAt > t0) { chapter = true; break; }
    // story 015 : une affaire attend une décision (offre, ou la personne à trouver est devant toi) : on s'arrête,
    // une fois par jour au plus ; le pilote ne tranche jamais à ta place
    if (!state.observer && state.affairStopDay !== toDate(state.time).day && affairDecisionWaiting(state)) {
      state.affairStopDay = toDate(state.time).day;
      affair = pendingAffairCard(state)?.title ?? 'Une affaire';
      break;
    }
  }
  state.autopilotUntil = undefined;
  const elapsed = state.time - t0;
  const after = snapshot(state, p);
  const lines: string[] = [`Bourse ${before.money} → ${after.money} d.`];
  // la place se dit une fois : « Nouvelle place » la nomme quand elle vient de changer (story 021), ou la ligne des
  // heures quand le train de vie prend la ligne d'à côté ; l'embauche n'est alors plus un fait marquant (17/12/2026)
  const placeChanged = !!after.job && after.job !== before.job;
  const moved = placeChanged && after.life === before.life;
  const week = weekFacts(state, p, seq0, { placeSaid: placeChanged });
  if (hoursWorked) lines.push(`${hoursWorked} h de travail${after.job && !moved ? ` (${after.job})` : ''}${week.bonus ? `, et ${week.bonus} d de prime` : ''}.`);
  else if (week.bonus) lines.push(`Prime de ${gradeName('contremaitre', p.sex).toLowerCase()} : ${week.bonus} d.`);
  if (soldePaid) lines.push(`Solde de tes hommes d’armes : ${soldePaid} d.`);
  // le train de vie suit la bourse (playtest C75) : le dire, puisque c'est de l'argent dépensé
  if (after.life !== before.life) lines.push(`Train de vie : ${LIFESTYLES[after.life as Lifestyle].name.toLowerCase()}, à la mesure de ta bourse.`);
  if (placeChanged && (moved || !hoursWorked)) lines.push(`Nouvelle place : ${after.job}.`);
  for (const [id, t] of Object.entries(after.biz)) {
    const b = state.businesses[id];
    lines.push(`${b.name} : caisse ${before.biz[id] ?? 0} → ${t} d, ${b.employees.length} ouvrier${b.employees.length > 1 ? 's' : ''}.`);
  }
  if (after.house) lines.push(`${state.orgs[after.house.id].name} : trésor ${before.house?.treasury ?? 0} → ${after.house.treasury} d, ${after.house.soldiers} soldat${after.house.soldiers > 1 ? 's' : ''}.`);
  if (stewardship.length) {
    lines.push(`Ton intendant : ${stewardship.slice(-3).join(' ; ')}${stewardship.length > 3 ? ` (et ${stewardship.length - 3} autre${stewardship.length > 4 ? 's' : ''} fois)` : ''}.`);
  }
  if (after.health < before.health - 10) lines.push(`Santé ${before.health} → ${after.health}.`);
  const why = state.encounter ? ' Un imprévu interrompt le cours des jours.' : state.pendingSuccession ? ' La mort t’a surpris.'
    : chapter ? ' Un chapitre de ton histoire s’ouvre : le cours des jours s’arrête pour que tu y répondes.'
    : due ? ` ${due}`
    : halted ? ' Tu reprends la main.'
    : affair ? ` Une affaire t’attend (« ${affair} ») : le cours des jours s’arrête pour que tu décides.`
    : tourney ? ` Les lices du tournoi sont ouvertes ici jusqu’à 13 h : le cours des jours s’arrête pour que tu puisses entrer en lice (${TOURNEY_FEE} d).` : '';
  // « 7 jours passent au fil des jours » se répétait ; le verbe s'accorde à la durée (playtest C120)
  // rien n'a passé (arrêt dès le départ) : pas de « 0 min s'écoule » ni de bilan vide
  if (elapsed === 0 && due) return { ...ok(due, 0), stop: due };
  return { stop: why.trim() || undefined, ...ok(`${formatDuration(elapsed)} ${elapsed < 120 ? 's’écoule' : 's’écoulent'}. ${lines.join(' ')}${week.facts.length ? ` Faits marquants : ${week.facts.join(' ')}` : ''}${why}`, elapsed) };
}

// ── Phase 9 : enfants et testament ──────────────────────────

/** Le joueur et son conjoint essaient d'avoir un enfant (le soir, ensemble, au foyer). */
export function tryForChild(state: GameState): ActionResult {
  const g = guard(state); if (g) return g;
  const p = player(state);
  const spouse = p.spouseId ? state.characters[p.spouseId] : undefined;
  if (!spouse?.alive) return { ok: false, message: 'Il faut d’abord être marié.', minutes: 0 };
  if (spouse.sex === p.sex) return { ok: false, message: 'Votre foyer peut accueillir un enfant en recueillant un orphelin, pas en le concevant.', minutes: 0 };
  if (spouse.locationId !== p.locationId) return { ok: false, message: `${spouse.firstName} n’est pas là : retrouvez-vous au foyer.`, minutes: 0 };
  const d = toDate(state.time);
  if (d.hour >= 6 && d.hour < 19) return { ok: false, message: 'Attendez le soir, au calme du foyer.', minutes: 0 };
  const mother = p.sex === 'F' ? p : spouse;
  const father = p.sex === 'F' ? spouse : p;
  if (mother.pregnantUntil !== undefined) return { ok: false, message: `${mother.isPlayer ? 'Tu attends' : `${mother.firstName} attend`} déjà un enfant.`, minutes: 0 };
  if (mother.age > 42) return { ok: false, message: `${mother.isPlayer ? 'Tu as' : `${mother.firstName} a`} passé l’âge d’enfanter.`, minutes: 0 };
  if (mother.needs.hunger > 60) return { ok: false, message: 'Le ventre creux, on ne songe pas à fonder une famille : mangez d’abord.', minutes: 0 };
  if (state.dynasty.lastTryDay === d.day) return { ok: false, message: 'Laissez faire la nature : réessayez un autre soir.', minutes: 0 };
  state.dynasty.lastTryDay = d.day;
  modifyRelation(state, spouse.id, p.id, 3, 1);
  modifyRelation(state, p.id, spouse.id, 3, 1);
  p.needs.social = clamp(p.needs.social + 20, 0, 100);
  finish(state, p, 60);
  if (chance(state, 0.3)) {
    mother.pregnantUntil = d.day + PREGNANCY_DAYS;
    mother.pregnancyFather = father.id;
    logEvent(state, { type: 'pregnancy', actorId: mother.id, targetId: father.id, importance: 3,
      text: `${fullName(mother)} attend un enfant ${de(fullName(father))}.`, witnesses: [mother.id, father.id] });
    return { ok: true, message: `Bonne nouvelle : ${mother.isPlayer ? 'tu attends' : `${mother.firstName} attend`} un enfant ! Naissance prévue dans ${PREGNANCY_DAYS} jours (${Math.round(PREGNANCY_DAYS / 28 * 10) / 10} saisons).`, minutes: 60 };
  }
  return { ok: true, message: 'Une soirée tendre au foyer. Pas d’enfant en route pour l’instant : réessayez un autre soir.', minutes: 60 };
}

/** Qui peut être désigné héritier par testament : la famille, ou un ami proche. */
export function heirOptions(state: GameState): Character[] {
  const p = player(state);
  return Object.values(state.characters).filter(c => c.alive && !c.isPlayer && c.id !== p.id
    && (kin(state, p, c) || c.id === p.spouseId || (c.relations[p.id]?.affinity ?? 0) >= 30));
}

/** Testament : désigne l'héritier principal (biens, affaires) et le premier successeur proposé à ta mort. */
export function designateHeir(state: GameState, id: string | undefined): ActionResult {
  const g = guard(state); if (g) return g;
  if (!id) { state.dynasty.designatedHeir = undefined; return { ok: true, message: 'Tu révoques ton testament : la coutume désignera ton héritier.', minutes: 0 }; }
  const c = state.characters[id];
  if (!c || !heirOptions(state).some(x => x.id === id)) return { ok: false, message: 'On ne lègue ses biens qu’à sa famille ou à un ami proche.', minutes: 0 };
  state.dynasty.designatedHeir = id;
  logEvent(state, { type: 'estate', actorId: state.playerId, targetId: id, importance: 2, text: `${fullName(player(state))} rédige son testament en faveur ${de(fullName(c))}.`, witnesses: [id] });
  finish(state, player(state), 30);
  return { ok: true, message: `Testament rédigé : ${fullName(c)} sera ton héritier principal et le premier à pouvoir reprendre ta lignée${c.age < 14 ? ' (une fois majeur)' : ''}.`, minutes: 30 };
}


// les embuscades en voyage se branchent sur le noyau (le déplacement du joueur ne dépend pas de ce module)
registerTravel(rollTravelAmbush);

/** Surnom d'un brigand dans le journal et sur sa carte (playtest C86 : les cartes disaient toutes « Brigand masqué »). */
export function banditNickname(i: number): string {
  return ['au foulard', 'balafré', 'à la hache'][i] ?? String(i + 1);
}
