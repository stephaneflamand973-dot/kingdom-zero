// ─────────────────────────────────────────────────────────────
// Les échos des petites affaires (story 017, fiche design/gdd/quetes-en-cartes.md, § v1.2).
// « Des semaines plus tard, ils s'en souviennent. » Un choix laisse une trace chez la personne qu'il touche : un
// bienfait (+1) ou un tort (−1). Deux à huit semaines plus tard, elle peut revenir : reconnaissante, avec ce qu'elle a
// (les produits de son atelier, ce qu'elle porte, quelques pièces) ; ou rancunière, en racontant partout du mal du
// joueur. Tout passe par le moteur : objets et pièces changent de mains, les relations bougent, et les ragots sont de
// vrais événements « slander », entendus par les proches de qui les colporte (comme `trySlander`, society.ts).
// Les échos naissent au rythme des petites affaires (moments.ts) : même tirage, même plafond, même carte.
// ─────────────────────────────────────────────────────────────
import { ITEM_IDS, ITEMS, RECIPES } from './data';
import { P, transferItem, transferMoney } from './economy';
import { logEvent } from './events';
import { kin } from './family';
import { ownedBusinesses } from './finance';
import { chance } from './rng';
import { gainXp } from './skills';
import { getRelation, modifyRelation } from './social';
import { toDate } from './time';
import type { DecisionCard } from './affaires';
import type { ActionResult, Affair, AffairKind, Character, GameState, ItemId, MomentTrace, WorldEvent } from './types';
import { charactersAt, clamp, de, fullName, hasTrait, player, qty, residents } from './util';

/** Réglages des échos (story 017) : valeurs mesurées par simulation, voir la fiche § v1.2. */
export const ECHOS = {
  /** Une trace peut revenir entre ces deux âges, en jours : « des semaines plus tard ». */
  minDays: 14,
  maxDays: 56,
  /** Au plus ce nombre de traces gardées ; les plus anciennes s'effacent d'abord. */
  maxTraces: 40,
  /** Valeur visée d'un présent, en deniers (× 1,5 chez un généreux, × 0,5 chez un avare). */
  giftValue: 15,
  /** Dès cette bourse, on rend des pièces sans se priver ; sous `poorPurse`, on donne ses dernières (au plus `poorCoins`). */
  richPurse: 60,
  poorPurse: 20,
  poorCoins: 3,
  /** Qui offre des vivres garde de quoi manger (miches, grain). */
  keepFood: 2,
  /** Réparation offerte à un rancunier, en deniers ; des gages perdus se réparent par leur montant, jusqu'à `amendsMax`. */
  amends: 10,
  amendsMax: 25,
  /** Proches qui écoutent ses ragots, au plus. */
  listeners: 8,
  /** Relations (affinité, confiance) : un présent accepté ou refusé ; une rancune apaisée ; une explication qui tourne mal. */
  thanks: { accept: [3, 2], decline: [8, 6] },
  reconcile: [15, 8],
  quarrel: [-5, -3],
  /** Un ragot (comme `trySlander`) : ce qu'il coûte auprès de qui le croit ; un ami du joueur (affinité ≥ `friend`) en veut au colporteur. */
  slander: { believe: [-4, -8], disbelieve: [-3, -6], friend: 30 },
  /** Temps passé (minutes). */
  minutes: { gift: 10, talk: 30 },
  /** Ce qu'un choix laisse chez la personne en jeu : +1 un bienfait, −1 un tort, « ok » un bienfait s'il a réussi. */
  marks: {
    pret: { preter: 1, donner: 1, refuser: -1 },
    aumone: { pain: 1, pieces: 1 },
    dette: { delai: 1, exiger: -1, nature: -1 },
    noces: { present: 1 },
    deuil: { aider: 1, condoleances: 1 },
    salaire: { payer: 1, donner: 1, avancer: 1, plaider: 'ok', promettre: -1, renvoyer: -1 },
    renvoi: { embaucher: 1, recommander: 'ok', donner: 1 },
    malade: { veiller: 1, pain: 1 },
    froid: { bois: 1, pieces: 1 },
    incendie: { deblayer: 1, donner: 1 },
    champs: { travailler: 1 },
    racket: { plainte: 1, rendre: 1 },
  } as Partial<Record<AffairKind, Record<string, 1 | -1 | 'ok'>>>,
} as const;

/** Ce qu'une personne reconnaissante peut offrir : des produits de son atelier, ce qu'elle porte, ou des pièces. */
export interface EchoGift { item?: ItemId; qty: number; from: 'stock' | 'bag' | 'purse'; businessId?: string; poor?: boolean }

const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
const today = (state: GameState): number => toDate(state.time).day;
const il = (c: Character) => (c.sex === 'F' ? 'elle' : 'il');
const Il = (c: Character) => (c.sex === 'F' ? 'Elle' : 'Il');
const le = (c: Character) => (c.sex === 'F' ? 'la' : 'le');
const Le = (c: Character) => (c.sex === 'F' ? 'La' : 'Le');
const lui = (c: Character) => (c.sex === 'F' ? 'elle' : 'lui');
const e = (c: Character) => (c.sex === 'F' ? 'e' : '');
const aff = (c: Character, p: Character): number => c.relations[p.id]?.affinity ?? 0;
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
/** « que Martin », mais « qu’Aude », « qu’il », « qu’elle » (même règle que `de`). */
export const que = (w: string) => (/^[aeiouyhàâéèêëîïôûAEIOUYHÀÂÉÈÊÎÔÛ]/.test(w) ? `qu’${w}` : `que ${w}`);
/** Les nombres de zéro à dix, en toutes lettres (« trois miches », « deux fagots »). */
export const NUMBERS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

// ── Traces ───────────────────────────────────────────────────

/** Note qu'un choix a touché cette personne : elle s'en souviendra des semaines durant. */
export function remember(state: GameState, a: Affair, who: Character | undefined, sign: 1 | -1, choice: string, otherId?: string): void {
  if (!who || who.isPlayer || !who.alive) return;
  const traces = (state.momentMemo ??= { kinds: {}, npcs: {} }).traces ??= [];
  traces.push({ npcId: who.id, playerId: a.playerId, kind: a.kind, choice, sign, day: today(state), settlementId: a.settlementId, otherId, amount: a.amount });
  if (traces.length > ECHOS.maxTraces) traces.splice(0, traces.length - ECHOS.maxTraces);
}

/**
 * Après un choix réussi sur une carte : la trace qu'il laisse, selon `ECHOS.marks`. Une querelle tranchée en laisse
 * deux (un bienfait au gagnant, un tort au perdant) ; une réconciliation, un bienfait à chacun. Dans La dette, c'est le
 * débiteur qui s'en souvient.
 */
export function markChoice(state: GameState, a: Affair, optionId: string): void {
  const g = state.characters[a.giverId], t = state.characters[a.targetId];
  if (!g || !t) return;
  if (a.kind === 'querelle') {
    if (optionId === 'pour' || optionId === 'contre') {
      const [win, lose] = optionId === 'pour' ? [g, t] : [t, g];
      remember(state, a, win, 1, 'raison', lose.id);
      remember(state, a, lose, -1, 'tort', win.id);
    } else if (optionId === 'paix' && a.outcome?.ok) {
      remember(state, a, g, 1, 'paix', t.id);
      remember(state, a, t, 1, 'paix', g.id);
    }
    return;
  }
  const mark = ECHOS.marks[a.kind]?.[optionId];
  if (mark === undefined || (mark === 'ok' && !a.outcome?.ok)) return;
  const who = a.kind === 'dette' ? t : g;
  const other = a.kind === 'deuil' || a.kind === 'racket' || (a.kind === 'salaire' && t.id !== g.id && !t.isPlayer) ? t.id : undefined;
  remember(state, a, who, mark === 'ok' ? 1 : mark, optionId, other);
}

/** Efface les traces trop vieilles pour revenir. */
export function pruneTraces(state: GameState, day: number): void {
  const memo = state.momentMemo;
  if (memo?.traces?.length) memo.traces = memo.traces.filter(t => day - t.day <= ECHOS.maxDays);
}

/** Un écho est né : les traces de même sens laissées chez cette personne ont servi. */
export function consumeTraces(state: GameState, tr: MomentTrace): void {
  const memo = state.momentMemo;
  if (memo?.traces) memo.traces = memo.traces.filter(t => t.npcId !== tr.npcId || t.sign !== tr.sign);
}

// ── Naissance ────────────────────────────────────────────────

/**
 * Les échos possibles ce jour-là, parmi les habitants présents (`locals`) : une personne aidée il y a deux à huit
 * semaines, qui t'apprécie encore (un loyal même fâché) et a quelque chose à offrir ; ou une personne blessée qui t'en
 * veut encore (un rancunier, tant qu'il n'est pas devenu ton ami). Le souvenir le plus récent d'abord.
 */
export function echoSeeds(state: GameState, p: Character, day: number, locals: Character[]): { kind: 'merci' | 'rancune'; giver: Character; target: Character; echo: MomentTrace }[] {
  const traces = state.momentMemo?.traces;
  if (!traces?.length) return [];
  const here = new Set(locals.map(c => c.id));
  const seen = new Set<string>();
  const out: { kind: 'merci' | 'rancune'; giver: Character; target: Character; echo: MomentTrace }[] = [];
  for (let i = traces.length - 1; i >= 0; i--) {
    const tr = traces[i], age = day - tr.day;
    if (tr.playerId !== p.id || age < ECHOS.minDays || age > ECHOS.maxDays || !here.has(tr.npcId)) continue;
    const key = `${tr.npcId}${tr.sign}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const n = state.characters[tr.npcId];
    if (kin(state, p, n)) continue;
    if (tr.sign > 0) {
      if ((aff(n, p) < 0 && !hasTrait(n, 'loyal')) || !echoGift(state, n)) continue;
      out.push({ kind: 'merci', giver: n, target: n, echo: tr });
    } else {
      if (aff(n, p) >= (hasTrait(n, 'rancunier') ? 20 : 0)) continue;
      out.push({ kind: 'rancune', giver: n, target: n, echo: tr });
    }
  }
  return out;
}

/**
 * Ce que cette personne peut offrir, de quoi valoir environ `giftValue` deniers : d'abord ce que produit son atelier,
 * puis ce qu'elle porte (en gardant de quoi manger), puis des pièces ; sans rien, ses dernières pièces. Rien du tout :
 * pas de présent, pas d'écho.
 */
export function echoGift(state: GameState, n: Character): EchoGift | undefined {
  const value = ECHOS.giftValue * (hasTrait(n, 'genereux') ? 1.5 : hasTrait(n, 'avare') ? 0.5 : 1);
  const units = (item: ItemId) => Math.max(1, Math.round(value / ITEMS[item].base));
  for (const b of ownedBusinesses(state, n)) {
    const recipe = b.kind !== 'manor' ? RECIPES[b.kind] : undefined;
    for (const item of Object.keys(recipe?.outputs ?? {}) as ItemId[]) {
      if (ITEMS[item].base > value * 2) continue;
      const q = Math.min(units(item), qty(b.stock, item));
      if (q >= 1) return { item, qty: q, from: 'stock', businessId: b.id };
    }
  }
  for (const item of ITEM_IDS) {
    if (ITEMS[item].base > value * 2) continue;
    const q = Math.min(units(item), qty(n.inventory, item) - (ITEMS[item].food ? ECHOS.keepFood : 0));
    if (q >= 1) return { item, qty: q, from: 'bag' };
  }
  if (n.money >= ECHOS.richPurse) return { qty: Math.min(round5(value), Math.floor(n.money / 4)), from: 'purse' };
  if (n.money >= ECHOS.poorPurse) return { qty: 5, from: 'purse' };
  if (n.money >= 1) return { qty: Math.min(n.money, ECHOS.poorCoins), from: 'purse', poor: true };
  return undefined;
}

// ── Textes ───────────────────────────────────────────────────

/** « trois miches de pain », « un outil », « 15 d », « un denier ». */
function giftText(g: EchoGift): string {
  if (!g.item) return g.qty === 1 ? 'un denier' : `${g.qty} d`;
  return g.qty === 1 ? ITEMS[g.item].one : `${NUMBERS[g.qty] ?? g.qty} ${ITEMS[g.item].plural}`;
}

/** Le souvenir, du point de vue du joueur : « tu l’as veillée quand elle avait la fièvre ». */
export function echoMemory(state: GameState, tr: MomentTrace): string {
  const p = state.characters[tr.playerId] ?? player(state), n = state.characters[tr.npcId];
  const o = tr.otherId ? state.characters[tr.otherId] : undefined;
  const other = o?.firstName ?? 'un autre';
  const x = tr.amount ?? 0;
  switch (`${tr.kind}:${tr.choice}`) {
    case 'pret:preter': return `tu lui as prêté ${x} d quand ${il(n)} ne pouvait plus payer ses ouvriers`;
    case 'pret:donner': return `tu l’as aidé${e(n)} à payer ses ouvriers, sans rien demander en retour`;
    case 'pret:refuser': return 'tu as refusé de lui prêter de quoi payer ses ouvriers';
    case 'aumone:pain': return `tu lui as donné une miche quand ${il(n)} avait faim`;
    case 'aumone:pieces': return `tu lui as fait l’aumône quand ${il(n)} n’avait plus rien`;
    case 'dette:delai': return 'tu lui as laissé deux semaines de plus pour payer sa dette';
    case 'dette:exiger': return `tu es venu${e(p)} lui réclamer sa dette devant tout le monde`;
    case 'dette:nature': return 'tu lui as fait payer sa dette en marchandises';
    case 'querelle:raison': return `tu lui as donné raison contre ${other}`;
    case 'querelle:tort': return `tu as donné raison à ${other} contre ${lui(n)}`;
    case 'querelle:paix': return `tu l’as réconcilié${e(n)} avec ${other}`;
    case 'noces:present': return `tu as offert ${x} d à ses noces`;
    case 'deuil:aider': return `tu as aidé son foyer à la mort ${de(other)}`;
    case 'deuil:condoleances': return `tu es venu${e(p)} ${le(n)} voir à la mort ${de(other)}`;
    case 'des:tricheur': return `tu l’as plumé${e(n)} aux dés, et ${il(n)} t’a traité${e(p)} de ${p.sex === 'F' ? 'tricheuse' : 'tricheur'}`;
    case 'rixe:rosse': return `tu l’as rossé${e(n)} devant tout le monde`;
    case 'salaire:payer': return 'tu lui as payé ses gages de ta bourse';
    case 'salaire:donner': return 'tu lui as donné de quoi manger quand ses gages ne venaient pas';
    case 'salaire:avancer': return 'tu lui as avancé ses gages';
    case 'salaire:plaider': return o ? `tu as obtenu ${de(o.firstName)} ${que(il(o))} lui paie ses gages` : 'tu as obtenu qu’on lui paie ses gages';
    case 'salaire:promettre': return 'tu lui as fait attendre ses gages';
    case 'salaire:renvoyer': return `tu l’as renvoyé${e(n)} sans ses gages`;
    case 'renvoi:embaucher': return `tu l’as embauché${e(n)} quand ${il(n)} avait perdu sa place`;
    case 'renvoi:recommander': return `ta parole lui a valu une place quand ${il(n)} avait perdu la sienne`;
    case 'renvoi:donner': return `tu l’as aidé${e(n)} quand ${il(n)} avait perdu sa place`;
    case 'malade:veiller': return `tu l’as veillé${e(n)} quand ${il(n)} avait la fièvre`;
    case 'malade:pain': return `tu lui as porté du pain quand ${il(n)} était malade`;
    case 'froid:bois': return `tu lui as porté du bois quand ${il(n)} grelottait sans feu`;
    case 'froid:pieces': return `tu l’as aidé${e(n)} à se chauffer quand ${il(n)} grelottait sans feu`;
    case 'incendie:deblayer': return `tu l’as aidé${e(n)} à déblayer les ruines après l’incendie`;
    case 'incendie:donner': return `tu l’as aidé${e(n)} à rebâtir après l’incendie`;
    case 'champs:travailler': return `tu es venu${e(p)} lui prêter tes bras aux champs`;
    case 'racket:plainte': return `tu as porté plainte contre ${other}, qui ${le(n)} rançonnait`;
    case 'racket:rendre': return `tu lui as rendu les ${x} d ${que(other)} lui avait extorqués`;
  }
  return tr.sign > 0 ? 'tu lui as rendu service' : 'tu lui as fait du tort';
}

/** Ce que le rancunier raconte du joueur : « que tu es une usurière », « vendu à Martin ». */
function insult(state: GameState, tr: MomentTrace): string {
  const p = state.characters[tr.playerId] ?? player(state), F = p.sex === 'F';
  const o = tr.otherId ? state.characters[tr.otherId] : undefined;
  switch (`${tr.kind}:${tr.choice}`) {
    case 'querelle:tort': return `vendu${e(p)} à ${o?.firstName ?? 'ses ennemis'}`;
    case 'dette:exiger': case 'dette:nature': return F ? 'une usurière' : 'un usurier';
    case 'des:tricheur': return F ? 'une tricheuse' : 'un tricheur';
    case 'rixe:rosse': return 'une brute';
    case 'salaire:promettre': case 'salaire:renvoyer': return `${F ? 'une patronne' : 'un patron'} sans parole`;
  }
  return 'sans cœur';
}

/** « Il y a trois semaines », compté depuis le jour où la carte se présente. */
function ago(state: GameState, a: Affair, tr: MomentTrace): string {
  const now = toDate(a.showFrom ?? state.time).day;
  return `Il y a ${NUMBERS[clamp(Math.round((now - tr.day) / 7), 2, 8)]} semaines`;
}

/** La réparation qu'on offre à un rancunier : ses gages perdus s'il en a perdu, sinon une somme ronde. */
function amendsFor(tr: MomentTrace): number {
  return tr.kind === 'salaire' && tr.amount ? clamp(round5(tr.amount), 5, ECHOS.amendsMax) : ECHOS.amends;
}

/** Chance qu'une explication apaise un rancunier : diplomatie et charisme, moins s'il a la rancune dans le sang. */
export function amendsChance(p: Character, n: Character): number {
  return clamp(0.25 + p.skills.diplomatie / 150 + (p.attributes.charisme - 5) * 0.05 - (hasTrait(n, 'rancunier') ? 0.15 : 0), 0.1, 0.85);
}

// ── Cartes ───────────────────────────────────────────────────

/** La carte d'un écho : le souvenir, puis le présent ou les ragots. */
export function echoCard(state: GameState, a: Affair): Pick<DecisionCard, 'title' | 'text' | 'options'> | undefined {
  const tr = a.echo, n = state.characters[a.giverId], p = player(state);
  if (!tr || !n?.alive) return undefined;
  const memory = `${ago(state, a, tr)}, ${echoMemory(state, tr)}.`;
  const v = a.variant ?? 0;
  if (a.kind === 'merci') {
    const gift = echoGift(state, n);
    if (!gift) return undefined;
    const what = giftText(gift);
    const text = gift.item
      ? (v % 2 === 0
        ? `${memory} Aujourd’hui, ${fullName(n)} vient te trouver avec ${what} : « C’est pour toi. Je n’ai pas oublié. »`
        : `${memory} ${fullName(n)} ne l’a pas oublié : ${il(n)} t’attend au coin de la rue avec ${what}. « Ça ne vaut pas ce que tu as fait, mais prends-${gift.qty > 1 ? 'les' : 'le'}. »`)
      : gift.poor
        ? `${memory} ${fullName(n)} vient te trouver. ${Il(n)} n’a presque rien, mais ${il(n)} tient à te donner ${what} : « C’est peu, mais c’est de bon cœur. »`
        : `${memory} ${fullName(n)} vient te trouver et te tend ${what} : « ${gift.qty >= 10 ? 'Les choses vont mieux pour moi.' : 'Ce n’est pas grand-chose.'} Prends-les, sans discuter. »`;
    return {
      title: `${n.firstName} n’a pas oublié`,
      text,
      options: [
        { id: 'accepter', label: gift.item ? `Accepter ${what}` : gift.qty === 1 ? 'Accepter son denier' : `Accepter ses ${gift.qty} d`,
          detail: gift.poor ? 'Ce sont presque ses dernières pièces.' : `${Il(n)} sera heureu${n.sex === 'F' ? 'se' : 'x'} que tu acceptes.` },
        { id: 'garder', label: `${Le(n)} remercier sans rien prendre`, detail: `Ton refus ${le(n)} touchera davantage.` },
      ],
    };
  }
  const x = amendsFor(tr), what = insult(state, tr);
  const text = v % 2 === 0
    ? `${memory} ${fullName(n)} ne te l’a pas pardonné : on te rapporte ${que(il(n))} raconte partout que tu es ${what}.`
    : `${memory} Depuis, ${fullName(n)} a la rancune tenace : ${il(n)} dit à qui veut l’entendre que tu es ${what}.`;
  return {
    title: `${n.firstName} ne t’a pas pardonné`,
    text,
    options: [
      { id: 'parler', label: `Aller ${le(n)} trouver`, detail: `Pour t’expliquer (${Math.round(amendsChance(p, n) * 100)} % de chances). Raté, la dispute éclatera devant témoins.` },
      { id: 'reparer', label: `Lui offrir ${x} d de réparation`, detail: `${Il(n)} se taira, et l’affaire sera close.`, disabled: p.money < x ? `Il te faut ${x} d.` : undefined },
      { id: 'laisser', label: 'Laisser dire', detail: `Ses proches ${le(n)} croiront, et te battront froid.` },
    ],
  };
}

// ── Choix ────────────────────────────────────────────────────

/**
 * Les ragots courent : le rancunier les raconte à ses proches (au plus `listeners`, les plus proches d'abord). Qui ne
 * connaît guère le joueur le croit ; un ami du joueur en veut au colporteur. Renvoie l'événement, entendu par eux.
 */
export function slanderTown(state: GameState, a: Affair): WorldEvent | undefined {
  const p = player(state), n = state.characters[a.giverId];
  if (!n?.alive || !a.echo) return undefined;
  const listeners = residents(state, a.settlementId)
    .filter(c => c.alive && !c.isPlayer && c.id !== n.id && (c.relations[n.id]?.affinity ?? -1) >= 0)
    .sort((x, y) => y.relations[n.id].affinity - x.relations[n.id].affinity || (x.id < y.id ? -1 : 1))
    .slice(0, ECHOS.listeners);
  const ev = logEvent(state, {
    type: 'slander', actorId: n.id, targetId: p.id, locationId: n.locationId, importance: 2,
    text: `${fullName(n)} raconte à qui veut l’entendre ${que(fullName(p))} est ${insult(state, a.echo)}.`,
    witnesses: [n.id, ...listeners.map(c => c.id)],
  });
  for (const c of listeners) {
    if (getRelation(state, c.id, p.id).affinity >= ECHOS.slander.friend) modifyRelation(state, c.id, n.id, ...ECHOS.slander.disbelieve);
    else modifyRelation(state, c.id, p.id, ...ECHOS.slander.believe);
  }
  return ev;
}

/**
 * Un écho se tranche. `done` referme la carte (comme pour toute petite affaire) : le choix agit d'abord par le moteur.
 */
export function chooseEcho(state: GameState, a: Affair, optionId: string, done: (message: string, minutes: number, good?: boolean) => ActionResult): ActionResult {
  const p = player(state), n = state.characters[a.giverId], tr = a.echo!;
  const here = charactersAt(state, p.locationId).map(c => c.id);
  if (a.kind === 'merci') {
    const gift = echoGift(state, n);
    if (!gift) return no(`${n.firstName} n’a plus rien à t’offrir.`);
    const what = giftText(gift);
    if (optionId === 'accepter') {
      const from = gift.from === 'stock' ? P.b(gift.businessId!) : P.c(n.id);
      const moved = gift.item ? transferItem(state, from, P.c(p.id), gift.item, gift.qty) : transferMoney(state, P.c(n.id), P.c(p.id), gift.qty);
      if (!moved) return no(`${n.firstName} n’a plus rien à t’offrir.`);
      modifyRelation(state, n.id, p.id, ...ECHOS.thanks.accept);
      logEvent(state, { type: 'gift', actorId: n.id, targetId: p.id, locationId: p.locationId, importance: 1, witnesses: here,
        text: `${fullName(n)} offre ${what} à ${fullName(p)}, en souvenir d’un service rendu.` });
      return done(`Tu acceptes ${what}. ${n.firstName} repart ${gift.poor ? `${n.sex === 'F' ? 'fière' : 'fier'} d’avoir pu te rendre la pareille` : 'le cœur léger'}.`, ECHOS.minutes.gift);
    }
    modifyRelation(state, n.id, p.id, ...ECHOS.thanks.decline);
    return done(`Tu refuses avec un sourire. ${n.firstName} insiste, puis s’en va, ému${e(n)}.`, ECHOS.minutes.gift);
  }
  const what = insult(state, tr);
  if (optionId === 'reparer') {
    const x = amendsFor(tr);
    if (!transferMoney(state, P.c(p.id), P.c(n.id), x)) return no(`Il te faut ${x} d.`);
    modifyRelation(state, n.id, p.id, ...ECHOS.reconcile);
    return done(`Tu donnes ${x} d à ${n.firstName}. ${Il(n)} les empoche, et ne dit plus rien contre toi.`, ECHOS.minutes.talk);
  }
  if (optionId === 'parler') {
    gainXp(state, p, 'diplomatie', 1);
    if (chance(state, amendsChance(p, n))) {
      modifyRelation(state, n.id, p.id, ...ECHOS.reconcile);
      gainXp(state, p, 'diplomatie', 1);
      return done(`Tu vas trouver ${n.firstName}, et vous parlez longtemps. ${Il(n)} finit par te tendre la main : « N’en parlons plus. »`, ECHOS.minutes.talk);
    }
    modifyRelation(state, n.id, p.id, ...ECHOS.quarrel);
    logEvent(state, { type: 'argument', actorId: n.id, targetId: p.id, locationId: p.locationId, importance: 2, witnesses: here,
      text: `${fullName(n)} et ${fullName(p)} s’accrochent en pleine rue, pour une vieille histoire.` });
    slanderTown(state, a);
    return done(`${n.firstName} ne veut rien entendre. Le ton monte devant tout le monde, et ${il(n)} répète de plus belle que tu es ${what}.`, ECHOS.minutes.talk, false);
  }
  slanderTown(state, a);
  return done(`Tu laisses dire. ${n.firstName} répète à qui veut l’entendre que tu es ${what}, et certains ${le(n)} croient.`, 0, false);
}

/**
 * Un écho sans réponse à son échéance : la reconnaissance se perd, mais la rancune, elle, se dit quand même.
 * Renvoie le texte du dénouement d'une rancune, ou rien.
 */
export function expireEcho(state: GameState, a: Affair): string | undefined {
  if (a.kind !== 'rancune' || !a.echo || !state.characters[a.giverId]?.alive) return undefined;
  const n = state.characters[a.giverId];
  slanderTown(state, a);
  return `${n.firstName} a répété à qui voulait l’entendre que tu es ${insult(state, a.echo)}, et certains l’ont cru${e(n)}.`;
}

