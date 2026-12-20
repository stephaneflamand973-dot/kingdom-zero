// ─────────────────────────────────────────────────────────────
// La compagnie franche (story 035) : le joueur qui mène au moins deux hommes d'armes loue sa compagnie à une maison en
// guerre, pour toute la guerre. Lui et ses hommes combattent à chaque bataille sans avoir à promettre leur épée chaque
// semaine. Après chaque bataille, la maison paie la solde de bataille : une part pour le capitaine et une par homme
// encore debout, la moitié en plus si la bataille est gagnée, sur ce que son trésor a au-delà de sa réserve. Une
// bataille gagnée rapporte aussi des prisonniers que la maison vaincue rachète. Une maison qui ne paie plus rien perd
// sa compagnie. Le contrat finit avec la guerre. Fiche : design/gdd/compagnie-franche.md.
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { chronicle, logEvent } from './events';
import { finish, guard } from './kernel';
import { activeWar } from './nobility';
import { isJailed, orgsOf } from './orgs';
import { wantedFor } from './justice';
import { modifyRelation } from './social';
import { toDate } from './time';
import type { ActionResult, Character, Condotta, GameState } from './types';
import { de, fullName, player } from './util';
import { aLieu, deLieu, leLieu, LeLieu } from './grammaire';

/** Réglages de la compagnie franche. */
export const COMPAGNIE = {
  /** Hommes d'armes qu'il faut mener pour louer une compagnie. */
  minMen: 2,
  /** Solde de bataille : la part du capitaine et celle de chaque homme debout. */
  captainPay: 40, manPay: 30,
  /** Part en plus quand la bataille est gagnée. */
  winBonus: 0.5,
  /** Ce que la maison garde dans son trésor avant de payer (ses propres soldes). */
  keep: 40,
  /** Rançon d'un prisonnier, payée par la maison vaincue : un prisonnier par homme debout, au plus `maxPrisoners`. */
  ransom: 30, maxPrisoners: 4,
  /** Estime gagnée auprès du seigneur à chaque bataille. */
  esteem: 6,
} as const;

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Le contrat de la compagnie, s'il court encore (la guerre n'est pas finie). */
export function activeCondotta(state: GameState): Condotta | undefined {
  const c = state.condotta;
  if (!c) return undefined;
  const war = state.wars.find(w => w.id === c.warId);
  return war?.status === 'active' ? c : undefined;
}

/** Les hommes de la compagnie en état de combattre (sans le capitaine). */
export function companyMen(state: GameState, p: Character = player(state)): Character[] {
  return state.characterOrder.map(id => state.characters[id]).filter(c => c.alive && c.captainId === p.id && !isJailed(state, c) && c.health > 25);
}

/** Ce que la maison doit pour une bataille, selon les hommes debout et l'issue. */
export function battlePay(men: number, won: boolean): number {
  const base = COMPAGNIE.captainPay + COMPAGNIE.manPay * men;
  return won ? Math.round(base * (1 + COMPAGNIE.winBonus)) : base;
}

/** Pourquoi le joueur ne peut pas louer sa compagnie à la maison de ce seigneur (undefined s'il le peut). */
export function condottaRefusal(state: GameState, lordId: string): string | undefined {
  const g = guard(state); if (g) return g.message;
  const p = player(state);
  const lord = state.characters[lordId];
  const house = Object.values(state.orgs).find(o => o.kind === 'house' && !o.dissolved && o.leaderId === lordId);
  if (!house || !lord?.alive) return 'Seul un seigneur loue une compagnie.';
  if (house.leaderId === p.id) return 'C’est ta propre maison : tes hommes la servent déjà.';
  const war = activeWar(state, house.id);
  if (!war) return `${lord.firstName} n’est pas en guerre.`;
  const cur = activeCondotta(state);
  if (cur) return cur.houseId === house.id ? 'Ta compagnie sert déjà cette maison.' : 'Ta compagnie est déjà louée.';
  const enemy = war.attackerId === house.id ? war.defenderId : war.attackerId;
  if (orgsOf(state, p.id, 'house').some(h => h.id === enemy)) return 'Tu sers la maison d’en face.';
  if (wantedFor(state, p.id)) return 'On te recherche : le seigneur ne veut pas de ta compagnie.';
  if (lord.locationId !== p.locationId || lord.activity.kind === 'sleep') return `${lord.firstName} n’est pas là pour t’entendre.`;
  const men = companyMen(state, p).length;
  if (men < COMPAGNIE.minMen) return `Il faut mener au moins ${COMPAGNIE.minMen} hommes d’armes en état de combattre (tu en as ${men}).`;
  if (house.treasury - COMPAGNIE.keep < COMPAGNIE.captainPay) return `Le trésor ${deLieu(house.name)} est vide : il ne pourrait pas payer ta compagnie.`;
  return undefined;
}

/** Louer sa compagnie à la maison de ce seigneur pour toute la guerre en cours. */
export function hireOutCompany(state: GameState, lordId: string): ActionResult {
  const why = condottaRefusal(state, lordId); if (why) return no(why);
  const p = player(state);
  const lord = state.characters[lordId];
  const house = Object.values(state.orgs).find(o => o.kind === 'house' && !o.dissolved && o.leaderId === lordId)!;
  const war = activeWar(state, house.id)!;
  const men = companyMen(state, p).length;
  state.condotta = { houseId: house.id, warId: war.id, signedDay: toDate(state.time).day, battles: 0, earned: 0, ransoms: 0 };
  if (state.muster?.houseId === house.id) state.muster = undefined;
  const text = `${fullName(p)} loue sa compagnie de ${men} hommes ${aLieu(house.name)} pour la guerre.`;
  logEvent(state, { type: 'work', actorId: p.id, targetId: lord.id, importance: 2, text, witnesses: [lord.id, p.id] });
  finish(state, p, 30);
  return { ok: true, minutes: 30, message: `${lord.firstName} engage ta compagnie pour la guerre : vous combattez chaque lundi, et après chaque bataille il paie ${battlePay(men, false)} d (${battlePay(men, true)} d si vous gagnez), plus ${COMPAGNIE.ransom} d par prisonnier.` };
}

/** Après une bataille où la compagnie a combattu pour sa maison : solde, rançons, ou rupture faute de paiement. */
export function settleCondottaBattle(state: GameState, houseId: string, won: boolean): void {
  const c = activeCondotta(state);
  if (!c || c.houseId !== houseId) return;
  const p = player(state);
  const house = state.orgs[houseId];
  if (!p.alive || isJailed(state, p) || !house) return;
  const war = state.wars.find(w => w.id === c.warId)!;
  const enemy = state.orgs[war.attackerId === houseId ? war.defenderId : war.attackerId];
  const lord = house.leaderId ? state.characters[house.leaderId] : undefined;
  const men = companyMen(state, p).length;
  const due = battlePay(men, won);
  const pay = Math.min(due, Math.max(0, house.treasury - COMPAGNIE.keep));
  if (pay > 0) transferMoney(state, P.o(house.id), P.c(p.id), pay);
  c.battles += 1; c.earned += pay;
  let ransom = 0;
  if (won && enemy) {
    const prisoners = Math.min(COMPAGNIE.maxPrisoners, men);
    ransom = Math.min(prisoners * COMPAGNIE.ransom, Math.max(0, enemy.treasury - COMPAGNIE.keep));
    if (ransom > 0) { transferMoney(state, P.o(enemy.id), P.c(p.id), ransom); c.ransoms += ransom; }
  }
  if (lord?.alive) modifyRelation(state, lord.id, p.id, COMPAGNIE.esteem, COMPAGNIE.esteem);
  const parts = [`${pay} d de solde${pay < due ? ` sur ${due}` : ''}`];
  if (ransom > 0) parts.push(`${ransom} d de rançons ${deLieu(enemy!.name)}`);
  const text = `La compagnie ${de(fullName(p))} combat pour ${leLieu(house.name)}${won ? ' et partage la victoire' : ''} : ${parts.join(', ')}.`;
  logEvent(state, { type: 'battle', actorId: p.id, importance: 3, text, witnesses: lord ? [lord.id, p.id] : [p.id] });
  chronicle(state, text);
  if (pay === 0) {
    state.condotta = undefined;
    logEvent(state, { type: 'work', actorId: p.id, targetId: lord?.id, importance: 3, text: `${LeLieu(house.name)} ne paie plus : la compagnie ${de(fullName(p))} reprend sa liberté.`, witnesses: lord ? [lord.id, p.id] : [p.id] });
  }
}
