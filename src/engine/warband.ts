// ─────────────────────────────────────────────────────────────
// Phase 11 — Hors-la-loi et hommes d'armes.
// Le joueur peut entrer dans la bande (part du butin, embuscades de
// caravanes, risque d'être reconnu et recherché) et lever ses propres
// hommes d'armes (payés chaque jour, ils le suivent, combattent à ses
// côtés et peuvent être menés à la bataille pour une maison en guerre).
// ─────────────────────────────────────────────────────────────
import { finish, guard, killCharacter } from './kernel';
import { commandExtra } from './mastery';
import { applyWounds, autoBattle, fighterOf, type Fighter } from './combat';
import { FIRST_NAMES_F, FIRST_NAMES_M, ITEM_IDS, ITEMS, LAST_NAMES, SOLDIER_PAY } from './data';
import { fireEmployee, P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { convoyGuards, freeMembers, lawOnRoad } from './gangs';
import { addWanted } from './justice';
import { houseOf, houseOfPlayer, isJailed, joinOrg, leaveOrg, orgsOf, soldiersOf } from './orgs';
import { roadPath, de } from './util';
import { chance } from './rng';
import { getRelation, modifyRelation } from './social';
import { DAYS_PER_YEAR, toDate } from './time';
import type { ActionResult, Character, GameState, Organization } from './types';
import { addItem, businessesIn, clamp, fullName, newId, qty, residents, settlementIdOf } from './util';
import { aLieu, deLieu, leLieu } from './grammaire';
import { activeCondotta, settleCondottaBattle } from './compagnie';
import { kingsPeace } from './couronne';

const ok = (message: string, minutes: number): ActionResult => ({ ok: true, message, minutes });
const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

// ── La bande ─────────────────────────────────────────────────

export function gangOf(state: GameState, c: Character = state.characters[state.playerId]): Organization | undefined {
  return orgsOf(state, c.id, 'gang')[0];
}

/** Ce PNJ peut-il faire entrer le joueur dans sa bande ? (membre libre, et il lui fait assez confiance) */
export function gangContact(state: GameState, npcId: string): Organization | undefined {
  const n = state.characters[npcId];
  const p = state.characters[state.playerId];
  if (!n?.alive || gangOf(state, p)) return undefined;
  const g = gangOf(state, n);
  if (!g || isJailed(state, n)) return undefined;
  const r = getRelation(state, n.id, p.id);
  return r.affinity >= 20 && r.trust >= 5 ? g : undefined;
}

export function joinGang(state: GameState, npcId: string): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const n = state.characters[npcId];
  const g = gangContact(state, npcId);
  if (!g) return no('Personne ici ne peut — ou ne veut — t’introduire.');
  if (n.locationId !== p.locationId) return no('Il faut en parler de vive voix.');
  if (p.title) return no('Un homme titré ne se mêle pas aux brigands : ta charge te l’interdit.');
  if (orgsOf(state, p.id, 'house').some(h => h.roles[p.id] === 'soldat')) return no('Tu portes la livrée d’une garnison : quitte-la d’abord.');
  joinOrg(state, g, p, 'membre');
  for (const id of g.members) if (id !== p.id) modifyRelation(state, id, p.id, 8, 6);
  // secret : seuls les membres le savent
  logEvent(state, { type: 'recruit', actorId: n.id, targetId: p.id, importance: 2, text: `${fullName(n)} te fait entrer dans ${leLieu(g.name)}.`, witnesses: g.members.slice() });
  chronicle(state, `${fullName(p)} rejoint en secret ${leLieu(g.name)}.`);
  finish(state, p, 30);
  return ok(`${n.firstName} te serre l’avant-bras : te voilà de la bande (${g.name}). Tu toucheras ta part du butin chaque lundi, la bande ne t’attaquera plus, et tu peux guetter les caravanes avec elle (depuis ${state.settlements[g.seatId]?.name ?? 'son repaire'}). Si l’on te reconnaît, tu seras ${p.sex === 'F' ? 'recherchée' : 'recherché'}.`, 30);
}

export function leaveGang(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const g = gangOf(state, p);
  if (!g) return no('Tu n’appartiens à aucune bande.');
  for (const id of g.members) if (id !== p.id) modifyRelation(state, id, p.id, -12, -20);
  leaveOrg(state, g, p);
  chronicle(state, `${fullName(p)} quitte ${leLieu(g.name)}.`);
  return ok(`Tu quittes ${leLieu(g.name)}. Tes anciens compagnons ne te le pardonnent pas vraiment.`, 0);
}

/** Part hebdomadaire du joueur sur le trésor de la bande (appelée après le partage entre PNJ). */
/** Guetter la route avec la bande : s'il passe une caravane, on l'attaque. */
export function gangRaid(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const g = gangOf(state, p);
  if (!g) return no('Tu n’appartiens à aucune bande.');
  if (settlementIdOf(state, p.locationId) !== g.seatId) return no(`La bande opère depuis ${state.settlements[g.seatId]?.name ?? 'son repaire'} : rejoins-la là-bas.`);
  if (p.needs.energy < 25) return no(`Tu es trop épuisé${p.sex === 'F' ? 'e' : ''} pour une nuit à l’affût.`);
  const mates = freeMembers(state, g).slice(0, 2);
  if (!mates.length) return no('Aucun compagnon n’est libre pour t’accompagner.');
  const HOURS = 6;
  // une caravane en route sur un chemin qui touche le repaire, pas encore attaquée
  const cv = state.caravans.find(c => {
    if (c.status !== 'en_route' || c.ambushed || c.ownerId === p.id) return false; // pas sa propre charrette
    const m = state.characters[c.merchantId];
    const road = state.roads.find(r => r.locationId === m?.locationId);
    return !!road && (road.a === g.seatId || road.b === g.seatId);
  });
  if (!cv) {
    finish(state, p, HOURS * 60);
    return ok(`Six heures à l’affût avec ${mates.map(m => m.firstName).join(' et ')} : personne ne passe. La route est vide cette fois.`, HOURS * 60);
  }
  const m = state.characters[cv.merchantId];
  const road = state.roads.find(r => r.locationId === m.locationId)!;
  cv.ambushed = true;
  const defenders = [m, ...convoyGuards(state, cv), ...lawOnRoad(state, road)];
  const A: Fighter[] = [p, ...mates].map(fighterOf), D = defenders.map(fighterOf);
  const r = autoBattle(state, A, D, 6);
  // les blessures du joueur sont réelles, mais on ne meurt pas d'un coup de main manqué
  const pf = A[0];
  const dead = applyWounds(state, [...A.slice(1), ...D], 0.15);
  p.health = clamp(Math.max(pf.hp, 8), 0, 100);
  let text: string, mine = 0;
  if (r.winner === 'a') {
    const loot: string[] = [];
    for (const it of ITEM_IDS) {
      const n = Math.floor(qty(cv.cargo, it) / 2);
      if (n > 0) { addItem(cv.cargo, it, -n); addItem(g.stash, it, n); loot.push(n > 1 ? `${n} ${ITEMS[it].plural}` : ITEMS[it].one); }
    }
    const cash = Math.floor(m.money / 2);
    if (cash > 0) transferMoney(state, P.c(m.id), P.o(g.id), cash);
    mine = Math.floor(cash * 0.3);
    if (mine > 0) transferMoney(state, P.o(g.id), P.c(p.id), mine);
    g.heat += 20;
    text = `Des brigands attaquent la caravane ${de(fullName(m))} sur ${leLieu(state.locations[road.locationId].name)} et emportent ${[...loot, cash ? `${cash} d` : ''].filter(Boolean).join(', ') || 'presque rien'}.`;
  } else {
    g.heat += 10;
    text = `La caravane ${de(fullName(m))} repousse des brigands sur ${leLieu(state.locations[road.locationId].name)}.`;
  }
  // le marchand reconnaît-il le joueur sous son masque ?
  const known = m.alive && chance(state, (m.relations[p.id] !== undefined ? 0.3 : 0.12) + m.attributes.perception * 0.03);
  logEvent(state, { type: 'ambush', actorId: known ? p.id : undefined, targetId: m.id, locationId: road.locationId, importance: 3,
    text: known ? `${text} ${fullName(m)} t’a reconnu${p.sex === 'F' ? 'e' : ''}.` : text, witnesses: defenders.map(d => d.id).concat(mates.map(b => b.id), p.id), data: { gang: g.id } });
  for (const id of dead) killCharacter(state, state.characters[id], 'dans une embuscade');
  if (known) {
    addWanted(state, p.id, cv.to, 'brigandage', 80);
    modifyRelation(state, m.id, p.id, -40, -50);
    chronicle(state, `${fullName(p)} est ${p.sex === 'F' ? 'reconnue' : 'reconnu'} lors d'une embuscade : ${p.sex === 'F' ? 'la voilà recherchée' : 'le voilà recherché'}.`);
  }
  const house = houseOf(state, cv.to);
  if (house) { if (!house.patrolRoads.includes(road.locationId)) house.patrolRoads.push(road.locationId); house.heat += 15; }
  finish(state, p, HOURS * 60);
  return ok(`${r.winner === 'a' ? `Le coup réussit${mine ? ` : ${mine} d pour toi tout de suite, le reste au trésor de la bande` : ', mais le marchand n’avait presque rien'}.` : 'La caravane se défend et vous repousse.'} ${text}${known ? ` ${m.firstName} t’a ${p.sex === 'F' ? 'reconnue' : 'reconnu'} : tu es ${p.sex === 'F' ? 'recherchée' : 'recherché'} pour brigandage.` : ''} Santé : ${Math.round(p.health)}.`, HOURS * 60);
}

// ── Hommes d'armes ───────────────────────────────────────────

export const RETINUE_PAY = 6;       // deniers par jour et par homme
export const RETINUE_BOUNTY = 15;   // prime d'engagement

export function retinue(state: GameState, c: Character = state.characters[state.playerId]): Character[] {
  return state.characterOrder.map(id => state.characters[id]).filter(x => x.alive && x.captainId === c.id);
}
export function retinueCap(c: Character, state?: GameState): number {
  // un seigneur à la tête d'une maison mène une escorte plus nombreuse, titre ou non
  // le commandement permet de mener un homme de plus par tranche de 25 (phase 14)
  if (state && Object.values(state.orgs).some(o => o.kind === 'house' && !o.dissolved && o.leaderId === c.id)) return 8 + commandExtra(c);
  return (c.title === 'conseiller' ? 6 : c.title === 'ecuyer' ? 4 : 2) + commandExtra(c);
}

/** Qui peut être engagé ici : un adulte valide sans emploi, présent, qui ne déteste pas le joueur. */
/** Ceux qui pourraient s'engager, partout dans la localité du joueur (playtest C70 : on les cherchait à l'aveugle). */
export function recruitsInTown(state: GameState): Character[] {
  return recruitable(state);
}

export function recruitsHere(state: GameState): Character[] {
  const p = state.characters[state.playerId];
  return recruitable(state).filter(c => c.locationId === p.locationId);
}

/** Adultes valides sans emploi de la localité où se trouve le joueur, qui ne le détestent pas. */
function recruitable(state: GameState, employedFriends = false): Character[] {
  const p = state.characters[state.playerId];
  // à l'appel du seigneur, un travailleur qui ne lui est pas hostile peut quitter sa place pour la garnison (la solde est sûre)
  return residents(state, settlementIdOf(state, p.locationId)).filter(c => !c.isPlayer && (!c.employerId || (employedFriends && getRelation(state, c.id, p.id).affinity >= 0 && getRelation(state, c.id, p.id).trust >= 0)) && !c.masterId && !c.captainId
    && c.age >= 16 && c.age < 55 && c.sick === 0 && c.health > 60 && c.profession !== 'seigneur' && !isJailed(state, c)
    && !state.orgOrder.some(id => state.orgs[id].members.includes(c.id))
    && !state.businessOrder.some(id => state.businesses[id].ownerId === c.id)
    && getRelation(state, c.id, p.id).affinity >= -5);
}

/** Pourquoi un sans-emploi présent ne peut pas s'engager (playtest C66) : la règle n'était dite nulle part. */
export function recruitRefusal(state: GameState, c: Character): string | undefined {
  const p = state.characters[state.playerId];
  if (c.isPlayer || c.locationId !== p.locationId || recruitsHere(state).some(x => x.id === c.id)) return undefined;
  const here = settlementIdOf(state, p.locationId);
  if (settlementIdOf(state, c.homeId) !== here) return `${c.firstName} n’habite pas ${state.settlements[here]?.name ?? 'ici'} : on n’engage que des gens du lieu.`;
  if (c.employerId) return `${c.firstName} a déjà un emploi.`;
  if (c.masterId && state.characters[c.masterId]) return `${c.firstName} est domestique chez ${fullName(state.characters[c.masterId])}.`;
  if (c.captainId || c.masterId) return `${c.firstName} sert déjà quelqu’un.`;
  if (c.age < 16 || c.age >= 55) return `${c.firstName} n’a pas l’âge de porter les armes.`;
  if (c.sick > 0 || c.health <= 60) return `${c.firstName} n’est pas en état de se battre.`;
  if (state.orgOrder.some(id => state.orgs[id].members.includes(c.id))) return `${c.firstName} appartient déjà à une maison, une guilde ou une bande.`;
  if (state.businessOrder.some(id => state.businesses[id].ownerId === c.id)) return `${c.firstName} tient une affaire.`;
  if (getRelation(state, c.id, p.id).affinity < -5) return `${c.firstName} ne veut pas te servir.`;
  return `${c.firstName} ne peut pas s’engager à ton service.`;
}

export function hireManAtArms(state: GameState, npcId: string): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const c = state.characters[npcId];
  if (!c || !recruitsHere(state).some(x => x.id === npcId)) return no('Cette personne ne peut pas s’engager à ton service.');
  if (retinue(state, p).length >= retinueCap(p, state)) return no(`Tu ne peux pas commander plus de ${retinueCap(p, state)} hommes${p.title || houseOfPlayer(state) ? '' : ' sans titre (un écuyer en mène quatre, un conseiller six)'}.`);
  if (p.money < RETINUE_BOUNTY + RETINUE_PAY) return no(`Il te faut ${RETINUE_BOUNTY} d de prime d’engagement et de quoi payer la première journée (${RETINUE_PAY} d).`);
  transferMoney(state, P.c(p.id), P.c(c.id), RETINUE_BOUNTY);
  c.captainId = p.id;
  c.profession = 'soldat';
  c.goal = { kind: 'servir' };
  modifyRelation(state, c.id, p.id, 8, 8);
  logEvent(state, { type: 'hire', actorId: p.id, targetId: c.id, importance: 2, locationId: p.locationId,
    text: `Tu engages ${fullName(c)} comme homme d'armes (${RETINUE_BOUNTY} d de prime, ${RETINUE_PAY} d par jour).`, witnesses: [c.id] });
  finish(state, p, 20);
  return ok(`${c.firstName} entre à ton service : ${RETINUE_BOUNTY} d de prime, puis ${RETINUE_PAY} d par jour. ${c.sex === 'F' ? 'Elle' : 'Il'} te suit et se battra à tes côtés.`, 20);
}

// ── Mercenaires de passage (décision de Stéphane, après le playtest du 5 décembre) ──
// Avec peu de chômeurs, personne n'était libre de s'engager : chaque auberge héberge désormais un ou deux
// mercenaires de passage. Ils sont tirés d'un hachage (localité, semaine), pas du générateur du monde :
// tant que le joueur n'en engage pas, la simulation est identique. Engagés, ils deviennent de vrais
// personnages ; congédiés, ils reprennent la route avec leur bourse (sortie externe comptabilisée).

export const MERC_BOUNTY = 30;

export interface SellswordOffer {
  key: string; firstName: string; lastName: string; sex: 'M' | 'F'; age: number;
  combat: number; force: number; endurance: number; agilite: number;
}

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** L'auberge de la localité, où logent les mercenaires de passage. */
export function sellswordInn(state: GameState, settlementId: string) {
  return businessesIn(state, settlementId).find(b => b.kind === 'tavern');
}

/** Les mercenaires de passage logés cette semaine à l'auberge de la localité (et pas encore engagés). */
export function sellswordsAt(state: GameState, settlementId: string): SellswordOffer[] {
  if (!sellswordInn(state, settlementId)) return [];
  const week = Math.floor(toDate(state.time).day / 7);
  const n = 1 + (hash32(`${settlementId}:${week}`) % 2);
  const out: SellswordOffer[] = [];
  for (let i = 0; i < n; i++) {
    const key = `${settlementId}:${week}:${i}`;
    if (state.sellswordsHired?.includes(key)) continue;
    const h = (k: string) => hash32(`${key}:${k}`);
    const sex: 'M' | 'F' = h('sexe') % 4 === 0 ? 'F' : 'M';
    const first = sex === 'M' ? FIRST_NAMES_M : FIRST_NAMES_F;
    out.push({
      key, sex, firstName: first[h('prénom') % first.length], lastName: LAST_NAMES[h('nom') % LAST_NAMES.length],
      age: 22 + h('âge') % 19, combat: 25 + h('combat') % 21,
      force: 5 + h('force') % 4, endurance: 5 + h('endurance') % 4, agilite: 4 + h('agilité') % 4,
    });
  }
  return out;
}

export function hireSellsword(state: GameState, key: string): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const sid = settlementIdOf(state, p.locationId);
  const inn = sellswordInn(state, sid);
  const o = sellswordsAt(state, sid).find(x => x.key === key);
  if (!inn || !o) return no('Ce mercenaire n’est plus là.');
  if (p.locationId !== inn.locationId) return no(`Les mercenaires de passage logent ${aLieu(inn.name)} : on les engage là-bas.`);
  if (retinue(state, p).length >= retinueCap(p, state)) return no(`Tu ne peux pas commander plus de ${retinueCap(p, state)} hommes${p.title || houseOfPlayer(state) ? '' : ' sans titre (un écuyer en mène quatre, un conseiller six)'}.`);
  if (p.money < MERC_BOUNTY + RETINUE_PAY) return no(`Il te faut ${MERC_BOUNTY} d de prime d’engagement et de quoi payer la première journée (${RETINUE_PAY} d).`);
  const id = newId(state, 'c');
  const c: Character = {
    id, firstName: o.firstName, lastName: o.lastName, age: o.age, sex: o.sex, isPlayer: false, alive: true,
    profession: 'soldat', homeId: inn.locationId, locationId: p.locationId, money: 0, inventory: {}, health: 95, sick: 0,
    needs: { hunger: 20, energy: 80, social: 50 },
    attributes: { force: o.force, endurance: o.endurance, agilite: o.agilite, intelligence: 4, charisme: 4, perception: 5, volonte: 5 },
    skills: { agriculture: 5, artisanat: 5, commerce: 5, combat: o.combat, diplomatie: 0, discretion: 5, gestion: 0, commandement: 5, medecine: 0 },
    skillXp: {}, traits: ['loyal'], goal: { kind: 'servir' }, relations: {}, knownEvents: [],
    activity: { kind: 'idle', locationId: p.locationId, since: state.time, note: 'Vient d’être engagé' },
    unpaidWages: 0, hoursWorkedToday: 0, lastMealTime: state.time, forageProgress: 0,
    ambition: { kind: 'vie_paisible', since: state.time },
    birthDay: toDate(state.time).day - o.age * DAYS_PER_YEAR, parentIds: [], childIds: [],
    captainId: p.id, mercenary: true,
  };
  state.characters[id] = c;
  state.characterOrder.push(id);
  const week = key.split(':').slice(-2, -1)[0];
  state.sellswordsHired = [...(state.sellswordsHired ?? []).filter(k => k.split(':').slice(-2, -1)[0] === week), key]; // les semaines passées ne servent plus
  transferMoney(state, P.c(p.id), P.c(c.id), MERC_BOUNTY);
  modifyRelation(state, c.id, p.id, 10, 10);
  const she = o.sex === 'F';
  logEvent(state, { type: 'hire', actorId: p.id, targetId: c.id, importance: 2, locationId: p.locationId,
    text: `Tu engages ${fullName(c)}, mercenaire de passage, comme homme d'armes (${MERC_BOUNTY} d de prime, ${RETINUE_PAY} d par jour).`, witnesses: [c.id] });
  finish(state, p, 20);
  return ok(`Marché conclu avec ${fullName(c)} : ${MERC_BOUNTY} d de prime, puis ${RETINUE_PAY} d par jour. ${she ? 'Elle' : 'Il'} te suit et se battra à tes côtés ; ${she ? 'congédiée' : 'congédié'}, ${she ? 'elle' : 'il'} reprendra la route.`, 20);
}

/** Un mercenaire congédié quitte la région avec ce qu'il porte (sortie externe, comme l'arrivée d'un migrant). */
function depart(state: GameState, c: Character): void {
  state.ledger.externalMoneyOut += c.money;
  c.money = 0;
  for (const it of ITEM_IDS) {
    const n = qty(c.inventory, it);
    if (n > 0) addItem(state.ledger.removedItems, it, n);
  }
  c.inventory = {};
  c.alive = false;
  c.departed = true;
  c.activity = { kind: 'idle', locationId: c.locationId, since: state.time, note: 'A repris la route' };
}

/** « ton service » pour le joueur, « le service d'Aymeric » sinon (élision devant une voyelle, playtest C85). */
function serviceOf(cap: Character | undefined): string {
  if (!cap) return 'le service de son capitaine';
  if (cap.isPlayer) return 'ton service';
  return `le service ${de(fullName(cap))}`;
}

function release(state: GameState, c: Character, why: string): void {
  const cap = c.captainId ? state.characters[c.captainId] : undefined;
  c.captainId = undefined;
  if (c.mercenary && c.alive && !c.spouseId && !c.childIds.length) {
    logEvent(state, { type: 'quit', actorId: c.id, targetId: cap?.id, importance: 2, text: `${fullName(c)} quitte ${serviceOf(cap)} (${why}) et reprend la route.`, witnesses: cap ? [cap.id, c.id] : [c.id] });
    depart(state, c);
    return;
  }
  if (c.alive && c.profession === 'soldat' && !state.orgOrder.some(id => state.orgs[id].roles[c.id] === 'soldat')) c.profession = 'sans_emploi';
  if (c.alive) {
    c.goal = { kind: 'trouver_emploi' };
    c.activity = { kind: 'idle', locationId: c.locationId, since: state.time, note: 'Rendu à la vie civile' };
    logEvent(state, { type: 'quit', actorId: c.id, targetId: cap?.id, importance: 2, text: `${fullName(c)} quitte ${serviceOf(cap)} : ${why}.`, witnesses: cap ? [cap.id, c.id] : [c.id] });
  }
}

export function dismissManAtArms(state: GameState, npcId: string): ActionResult {
  const p = state.characters[state.playerId];
  const c = state.characters[npcId];
  if (!c || c.captainId !== p.id) return no('Cet homme n’est pas à ton service.');
  release(state, c, 'congédié');
  return ok(`Tu congédies ${c.firstName}.`, 0);
}

/** Chaque jour : la solde, ou le départ faute de solde ; un capitaine mort ou remplacé libère ses hommes. */
export function dailyRetinue(state: GameState): void {
  for (const c of state.characterOrder.map(id => state.characters[id])) {
    if (!c.captainId) continue;
    if (!c.alive) { c.captainId = undefined; continue; }
    const cap = state.characters[c.captainId];
    if (!cap?.alive || !cap.isPlayer) { release(state, c, 'son capitaine n’est plus'); continue; }
    if (state.observer) continue;
    if (!transferMoney(state, P.c(cap.id), P.c(c.id), RETINUE_PAY)) { release(state, c, 'la solde n’est pas payée'); continue; }
    // la solde reçue de la main du capitaine entretient le lien : un homme à ses côtés chaque jour
    // ne devait pas l'oublier comme un inconnu au bout d'une semaine (playtest C101)
    const r = c.relations[cap.id];
    if (r) r.lastInteraction = state.time;
  }
}

/** À 18 h, prévenir le joueur dont la bourse ne couvre pas la solde de minuit (playtest C84) : ses hommes partaient sans un mot. */
export function retinuePayWarning(state: GameState): void {
  if (state.observer) return;
  const p = state.characters[state.playerId];
  const men = retinue(state, p);
  if (!p?.alive || !men.length) return;
  const due = men.length * RETINUE_PAY;
  if (p.money >= due) return;
  const paid = Math.floor(p.money / RETINUE_PAY);
  logEvent(state, { type: 'contract_warning', targetId: p.id, importance: 3, locationId: p.locationId,
    text: `La solde de minuit est de ${due} d et ta bourse n’en tient que ${p.money} d : ${paid === 0 ? (men.length > 1 ? 'tes hommes partiront' : `${men[0].firstName} partira`) : `${men.length - paid} de tes hommes partiront`} si tu ne trouves pas l’argent ce soir.`,
    witnesses: [p.id] });
}

/** Un homme d'armes suit son capitaine tant qu'il n'a ni faim ni sommeil. Renvoie vrai s'il est occupé à escorter. */
export function followsCaptain(state: GameState, c: Character, hour: number): boolean {
  const cap = c.captainId ? state.characters[c.captainId] : undefined;
  if (!cap?.alive) return false;
  if (c.activity.kind === 'travel' && (c.activity.until ?? 0) > state.time) return false; // escorte une charrette (phase 15)
  if (c.needs.hunger >= 55 || c.needs.energy < 25 || hour >= 22 || hour < 6) return false;
  if (cap.activity.kind === 'sleep' || isJailed(state, cap)) return false;
  c.locationId = cap.locationId;
  c.activity = { kind: 'patrol', locationId: cap.locationId, since: state.time, note: `Escorte ${fullName(cap)}` };
  return true;
}

/** Les hommes présents aux côtés du joueur (ils le rejoignent sur la route quand il est attaqué). */
export function alliesAtHand(state: GameState): Character[] {
  const p = state.characters[state.playerId];
  return retinue(state, p).filter(c => !isJailed(state, c) && c.health > 25 && (c.locationId === p.locationId || c.activity.kind === 'patrol'));
}

/** L'escorte dissuade les brigands. */
export function escortFactor(state: GameState): number {
  return Math.max(0.3, 1 - 0.2 * alliesAtHand(state).length);
}

// ── Mener ses hommes à la bataille ───────────────────────────

/** Le joueur promet son épée (et ses hommes) à une maison en guerre pour la prochaine bataille. */
export function muster(state: GameState, houseId: string): ActionResult {
  const p = state.characters[state.playerId];
  const house = state.orgs[houseId];
  const war = state.wars.find(w => w.status === 'active' && (w.attackerId === houseId || w.defenderId === houseId));
  if (!house || !war) return no('Cette maison n’est pas en guerre.');
  if (activeCondotta(state)) return no('Ta compagnie est louée pour cette guerre : elle se bat pour la maison qui la paie.');
  state.muster = { houseId, day: toDate(state.time).day };
  const n = retinue(state, p).length;
  return ok(`Tu promets ton épée ${aLieu(house.name)}${n ? ` avec ${n} homme${n > 1 ? 's' : ''} d’armes` : ''} pour la prochaine bataille (lundi).`, 0);
}

/** Combattants que le joueur apporte à un camp (lui-même et ses hommes), si sa promesse tient encore. */
export function musteredFor(state: GameState, houseId: string): Character[] {
  const m = state.muster;
  const p = state.characters[state.playerId];
  // une compagnie louée pour la guerre combat à chaque bataille sans nouvelle promesse (story 035)
  const contract = activeCondotta(state);
  if (contract && contract.houseId !== houseId) return []; // une compagnie louée ne se bat que pour sa maison
  const hired = !!contract;
  if ((!hired && (!m || m.houseId !== houseId)) || !p?.alive || state.observer || isJailed(state, p) || state.orgs[houseId]?.leaderId === p.id) return [];
  if (!hired && toDate(state.time).day - m!.day > 8) return [];
  return [p, ...retinue(state, p).filter(c => !isJailed(state, c) && c.health > 25)];
}

/** Après la bataille : la maison récompense le joueur, la promesse est tenue. */
export function afterBattle(state: GameState, houseId: string, won: boolean): void {
  // la compagnie louée est payée selon son contrat (story 035), pas à la promesse
  if (activeCondotta(state)?.houseId === houseId) {
    if (state.muster?.houseId === houseId) state.muster = undefined;
    settleCondottaBattle(state, houseId, won);
    return;
  }
  const m = state.muster;
  if (!m || m.houseId !== houseId) return;
  state.muster = undefined;
  if (state.orgs[houseId]?.leaderId === state.playerId) return; // on ne se paie pas soi-même
  const p = state.characters[state.playerId];
  const house = state.orgs[houseId];
  if (!p?.alive || !house) return;
  const lord = house.leaderId ? state.characters[house.leaderId] : undefined;
  const pay = Math.min(won ? 60 : 20, house.treasury);
  if (pay > 0) transferMoney(state, P.o(house.id), P.c(p.id), pay);
  if (lord?.alive) modifyRelation(state, lord.id, p.id, won ? 12 : 6, won ? 12 : 6);
  const text = `${fullName(p)} combat pour ${leLieu(house.name)}${won ? ' et partage la victoire' : ''}${pay ? ` (${pay} d de récompense)` : ''}.`;
  logEvent(state, { type: 'battle', actorId: p.id, importance: 3, text, witnesses: lord ? [lord.id, p.id] : [p.id] });
  chronicle(state, text);
}

// ── Phase 11 bis : chef de bande, maison du joueur, guerres déclarées ──

/** Défier le chef de la bande en duel (un contre un). Vainqueur : on prend la tête de la bande. */
export function challengeGangLeader(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const g = gangOf(state, p);
  if (!g) return no('Tu n’appartiens à aucune bande.');
  if (g.leaderId === p.id) return no('Tu mènes déjà la bande.');
  const chief = g.leaderId ? state.characters[g.leaderId] : undefined;
  if (chief && (!chief.alive || isJailed(state, chief))) {
    g.leaderId = p.id; g.roles[p.id] = 'chef';
    chronicle(state, `${fullName(p)} prend la tête ${deLieu(g.name)}, son chef étant hors d'état.`);
    return ok(`${chief.firstName} n’est plus là pour mener la bande : tu en prends la tête.`, 0);
  }
  if (!chief) { g.leaderId = p.id; g.roles[p.id] = 'chef'; return ok(`La bande n’avait plus de chef : tu en prends la tête.`, 0); }
  if (chief.locationId !== p.locationId) return no(`Il faut défier ${chief.firstName} en face, là où ${chief.sex === 'F' ? 'elle' : 'il'} se trouve (${state.locations[chief.locationId]?.name}).`);
  if (p.needs.energy < 30 || p.health < 50) return no('Tu n’es pas en état de te battre.');
  const A = [fighterOf(p)], B = [fighterOf(chief)];
  const r = autoBattle(state, A, B, 10);
  p.health = clamp(Math.max(A[0].hp, 10), 0, 100);
  chief.health = clamp(Math.max(B[0].hp, 10), 0, 100);
  finish(state, p, 30);
  const won = r.winner === 'a' || (r.winner === 'none' && A[0].hp > B[0].hp);
  if (won) {
    g.leaderId = p.id; g.roles[p.id] = 'chef'; g.roles[chief.id] = 'membre';
    for (const id of g.members) if (id !== p.id && id !== chief.id) modifyRelation(state, id, p.id, 6, 4);
    modifyRelation(state, chief.id, p.id, -35, -20);
    const text = `${fullName(p)} défie ${fullName(chief)} et prend la tête ${deLieu(g.name)}.`;
    logEvent(state, { type: 'succession', actorId: p.id, targetId: chief.id, importance: 3, text, witnesses: g.members.slice() });
    chronicle(state, text);
    return ok(`Tu terrasses ${chief.firstName} : la bande est à toi. Tu touches désormais une double part, et la bande rançonne les commerces sur ton ordre.`, 30);
  }
  modifyRelation(state, chief.id, p.id, -15, -15);
  for (const id of g.members) if (id !== p.id && id !== chief.id) modifyRelation(state, id, p.id, -4, -4);
  return ok(`${chief.firstName} a le dessus. Tu restes dans la bande, humilié${p.sex === 'F' ? 'e' : ''}. Santé : ${Math.round(p.health)}.`, 30);
}

export const HOUSE_FOUNDING = 400;

/** Fonder sa maison : il faut un titre (écuyer ou conseiller) et 400 d pour son trésor. */
export function foundHouse(state: GameState): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  if (houseOfPlayer(state)) return no('Ta maison existe déjà.');
  if (!p.title) return no('Seul un homme titré (écuyer ou conseiller) peut lever bannière et fonder une maison.');
  if (gangOf(state, p)) return no('Un chef de maison ne peut appartenir à une bande : quitte-la d’abord.');
  if (p.money < HOUSE_FOUNDING) return no(`Il te faut ${HOUSE_FOUNDING} d pour doter le trésor de ta maison.`);
  const sid = settlementIdOf(state, p.locationId);
  // on quitte la garnison ou la maison que l'on servait
  for (const o of orgsOf(state, p.id, 'house')) leaveOrg(state, o, p);
  state.idSeq += 1;
  const id = `h_p${state.idSeq}`;
  const house: Organization = {
    id, name: `Maison ${p.lastName.startsWith('de ') ? p.lastName : `de ${p.lastName}`}`, kind: 'house', leaderId: p.id, members: [p.id], roles: { [p.id]: 'seigneur' },
    treasury: 0, stash: {}, seatId: sid, founded: toDate(state.time).day, relations: {}, heat: 0, dues: 0, patrolRoads: [], service: {},
  };
  for (const o of Object.values(state.orgs)) if (o.kind === 'house' && !o.dissolved) { house.relations[o.id] = -10; o.relations[id] = -10; }
  state.orgs[id] = house;
  state.orgOrder.push(id);
  transferMoney(state, P.c(p.id), P.o(id), HOUSE_FOUNDING);
  // les hommes d'armes du joueur deviennent les soldats de sa maison
  // (désormais soldés chaque semaine par le trésor de la maison, et non plus chaque jour par le joueur)
  for (const c of retinue(state, p)) { joinOrg(state, house, c, 'soldat'); c.captainId = undefined; }
  // le conjoint et les enfants adultes en sont membres ; l'héritier désigné en est l'héritier
  const heirId = state.dynasty.designatedHeir ?? p.childIds.find(k => state.characters[k]?.alive);
  if (p.spouseId && state.characters[p.spouseId]?.alive) joinOrg(state, house, state.characters[p.spouseId], 'vassal');
  if (heirId && state.characters[heirId]?.alive) joinOrg(state, house, state.characters[heirId], 'heritier');
  const text = `${fullName(p)} lève bannière et fonde la ${house.name}, à ${state.settlements[sid].name}.`;
  logEvent(state, { type: 'title', actorId: p.id, importance: 3, locationId: state.settlements[sid].squareId, text, witnesses: residents(state, sid).map(c => c.id) });
  chronicle(state, text);
  finish(state, p, 120);
  return ok(`${text} Ses ${house.members.length - 1} premiers membres te suivent. Sans terre, ta maison ne perçoit pas de tribut : il faudra conquérir un fief.`, 120);
}

/** Le joueur, seigneur de sa maison, déclare la guerre pour prendre une localité voisine de son siège. */
export function declareWar(state: GameState, targetSettlementId: string): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const house = houseOfPlayer(state);
  if (!house) return no('Il faut d’abord fonder ta maison.');
  if (state.wars.some(w => w.status === 'active')) return no('Une guerre est déjà en cours dans la région.');
  if (kingsPeace(state)) return no('La paix du roi court encore : nulle guerre ne se déclare.');
  const st = state.settlements[targetSettlementId];
  const def = st ? state.orgs[st.lordHouseId] : undefined;
  if (!st || !def || def.id === house.id || def.dissolved) return no('Cette localité n’a pas de seigneur à défier.');
  const near = st.id === house.seatId || state.settlementOrder.some(o => (o === house.seatId || state.settlements[o].lordHouseId === house.id) && roadPath(state, o, st.id)?.roads.length === 1);
  if (!near) return no('Trop loin de tes terres pour mener campagne.');
  const lastEnd = Math.max(-999, ...state.wars.filter(w => [w.attackerId, w.defenderId].includes(house.id) && [w.attackerId, w.defenderId].includes(def.id)).map(w => w.endDay ?? -999));
  if (toDate(state.time).day - lastEnd < 112) return no('Une trêve d’un an court encore avec cette maison.');
  state.idSeq += 1;
  state.wars.push({ id: `w${state.idSeq}`, attackerId: house.id, defenderId: def.id, targetSettlementId: st.id, startDay: toDate(state.time).day, victories: { attacker: 0, defender: 0 }, battles: 0, status: 'active' });
  house.relations[def.id] = -80; def.relations[house.id] = -80;
  const lord = def.leaderId ? state.characters[def.leaderId] : undefined;
  const text = `${fullName(p)} déclare la guerre ${aLieu(def.name)} et revendique ${st.name}.`;
  logEvent(state, { type: 'war', actorId: p.id, targetId: lord?.id, locationId: st.squareId, importance: 3, text, witnesses: state.characterOrder.filter(id => state.characters[id].alive) });
  chronicle(state, text);
  return ok(`${text} Une bataille chaque lundi devant ${st.name} ; deux victoires emportent la place. Toi et tes soldats combattrez.`, 0);
}

/** Combattants qu'une maison menée par le joueur apporte en personne : lui et ses hommes d'armes qui ne sont pas déjà soldats. */
export function ownHost(state: GameState, house: Organization): Character[] {
  const p = state.characters[state.playerId];
  if (!p?.alive || house.leaderId !== p.id || isJailed(state, p) || state.observer) return [];
  return [p, ...retinue(state, p).filter(c => !house.members.includes(c.id) && !isJailed(state, c) && c.health > 25)];
}

/** Verser ou reprendre de l'argent au trésor de sa maison (soldes des soldats, guerres). */
export function houseTreasury(state: GameState, amount: number): ActionResult {
  const p = state.characters[state.playerId];
  const h = houseOfPlayer(state);
  if (!h) return no('Tu n’as pas de maison.');
  if (amount > 0) {
    const n = Math.min(amount, p.money);
    if (n <= 0) return no('Ta bourse est vide.');
    transferMoney(state, P.c(p.id), P.o(h.id), n);
    return ok(`Tu verses ${n} d au trésor ${deLieu(h.name)} (${h.treasury} d).`, 0);
  }
  const n = Math.min(-amount, h.treasury);
  if (n <= 0) return no('Le trésor de ta maison est vide.');
  transferMoney(state, P.o(h.id), P.c(p.id), n);
  return ok(`Tu prends ${n} d au trésor ${deLieu(h.name)}.`, 0);
}

/** Localités que la maison du joueur peut revendiquer (son siège, ou voisines de ses terres). */
export function warTargets(state: GameState): string[] {
  const h = houseOfPlayer(state);
  if (!h) return [];
  return state.settlementOrder.filter(id => {
    const st = state.settlements[id];
    if (st.lordHouseId === h.id) return false;
    return id === h.seatId || state.settlementOrder.some(o => (o === h.seatId || state.settlements[o].lordHouseId === h.id) && roadPath(state, o, id)?.roads.length === 1);
  });
}

// ── Lever les soldats de sa maison (phase 12 bis) ───────────

/** Effectif maximal de la garnison d'une maison menée par le joueur : 4, plus 2 par terre tenue (12 au plus). */
export function garrisonCap(state: GameState, house: Organization): number {
  const lands = state.settlementOrder.filter(id => state.settlements[id].lordHouseId === house.id).length;
  const lord = house.leaderId ? state.characters[house.leaderId] : undefined;
  return Math.min(12, 4 + 2 * lands) + (lord ? commandExtra(lord) : 0);
}

/** Soldats de métier de la maison (soldés par son trésor ; les gardes, eux, sont payés par l'intendance). */
export function garrison(state: GameState, house: Organization): Character[] {
  return soldiersOf(state, house).filter(c => !c.isPlayer && c.profession === 'soldat');
}

/** Candidats à la garnison : les adultes valides sans emploi de la localité où se trouve le seigneur (le crieur fait savoir). */
export function soldierRecruits(state: GameState): Character[] {
  return houseOfPlayer(state) ? recruitable(state, true) : [];
}

/** Lever un soldat : la prime vient du trésor de la maison, qui le solde ensuite chaque lundi. */
export function raiseSoldier(state: GameState, npcId: string): ActionResult {
  const g0 = guard(state); if (g0) return g0;
  const p = state.characters[state.playerId];
  const house = houseOfPlayer(state);
  if (!house) return no('Il faut être à la tête d’une maison pour lever des soldats.');
  const c = state.characters[npcId];
  if (!c || !soldierRecruits(state).some(x => x.id === npcId)) return no('Cette personne ne peut pas s’engager dans ta garnison.');
  const n = garrison(state, house).length;
  if (n >= garrisonCap(state, house)) return no(`Ta garnison est au complet (${n}/${garrisonCap(state, house)}) : chaque terre tenue permet deux soldats de plus.`);
  if (house.treasury < RETINUE_BOUNTY + SOLDIER_PAY) return no(`Le trésor ${deLieu(house.name)} n’a que ${house.treasury} d : il faut ${RETINUE_BOUNTY} d de prime et de quoi payer la première solde (${SOLDIER_PAY} d). Verse de l’argent au trésor.`);
  // il quitte sa place pour la garnison
  const job = c.employerId ? state.businesses[c.employerId] : undefined;
  if (job) fireEmployee(state, job, c, `s'engage dans la garnison ${deLieu(house.name)}`, true);
  transferMoney(state, P.o(house.id), P.c(c.id), RETINUE_BOUNTY);
  joinOrg(state, house, c, 'soldat');
  c.profession = 'soldat';
  c.goal = { kind: 'servir' };
  modifyRelation(state, c.id, p.id, 8, 8);
  logEvent(state, { type: 'title', actorId: c.id, targetId: p.id, importance: 2, locationId: p.locationId,
    text: `${fullName(c)} s'engage comme soldat ${deLieu(house.name)} (${RETINUE_BOUNTY} d de prime, ${SOLDIER_PAY} d la semaine).`, witnesses: [c.id] });
  finish(state, p, 20);
  return ok(`${c.firstName} entre dans ta garnison : ${RETINUE_BOUNTY} d de prime payés par le trésor, puis ${SOLDIER_PAY} d chaque lundi. Les soldats gardent tes terres, patrouillent les routes et combattent dans tes guerres.`, 20);
}

/** Renvoyer un soldat de sa maison. */
export function dismissSoldier(state: GameState, npcId: string): ActionResult {
  const house = houseOfPlayer(state);
  const c = state.characters[npcId];
  if (!house || !c || house.roles[npcId] !== 'soldat') return no('Ce soldat ne sert pas ta maison.');
  leaveOrg(state, house, c);
  if (c.profession === 'soldat') c.profession = 'sans_emploi';
  c.goal = { kind: 'trouver_emploi' };
  logEvent(state, { type: 'quit', actorId: c.id, targetId: state.playerId, importance: 1, text: `${fullName(c)} quitte la garnison ${deLieu(house.name)}.`, witnesses: [c.id] });
  return ok(`Tu renvoies ${c.firstName} de ta garnison.`, 0);
}
