// ─────────────────────────────────────────────────────────────
// Fonctionnalité 10 — l'histoire personnelle (stories 007 à 009).
// Le personnage arrive « de Nulle-Part ». Son passé se dévoile en quatre
// chapitres, ouverts dans l'ordre par des étapes de vie qui existent déjà
// (premier salaire, place sous contrat, un toit, un foyer ou la maîtrise).
// Chaque chapitre met en scène des personnes réelles de la partie et propose
// deux ou trois choix aux effets comptés : relations, réputation, argent
// pris sur une caisse existante (rien n'est créé ni détruit).
// ─────────────────────────────────────────────────────────────
import { P, transferMoney } from './economy';
import { chronicle } from './events';
import { orgList } from './orgs';
import { hasAccess } from './property';
import { modifyRelation } from './social';
import type { ActionResult, Character, GameState, Organization, PlayerStory } from './types';
import { businessesIn, fullName, residents, settlementIdOf } from './util';
import { deLieu } from './grammaire';

/** Jours au moins entre deux chapitres. */
export const STORY_MIN_DAYS_BETWEEN = 2;
/** Heures de la journée où un chapitre peut s'ouvrir (on ne réveille personne). */
export const STORY_OPEN_HOURS: [number, number] = [7, 21];
/** Prix du médaillon chez le marchand (chapitre 1), payé sur la caisse du marché. */
export const STORY_MEDALLION_PRICE = 30;
/** Ce que coûte un gamin qui file l'émissaire (chapitre 2). */
export const STORY_SPY_FEE = 5;
/** Don à l'hospice (chapitre 3), versé à l'intendance de la localité de la maison. */
export const STORY_HOSPICE_GIFT = 10;
/** Part d'héritage réclamée (chapitre 4), prise sur le trésor de la maison. */
export const STORY_INHERITANCE = 80;
/** Le marché garde de quoi commercer après l'achat du médaillon ; la maison, de quoi solder ses hommes. */
const MARKET_KEEP = 60, HOUSE_KEEP = 50;

export const STORY_CHAPTERS = 4;

/** Un choix de chapitre ; `detail` : ce qu'il coûte ou rapporte, sur la seconde ligne de la carte (story 022). */
export interface StoryOption { id: string; label: string; detail?: string; disabled?: string }
export interface StoryChapter { chapter: number; title: string; text: string; options: StoryOption[] }

const day = (state: GameState) => Math.floor(state.time / 1440);
const e = (p: Character) => (p.sex === 'F' ? 'e' : '');

/** La maison du passé : la plus ancienne maison active dont le siège n'est pas la localité du joueur. */
function pickHouse(state: GameState, p: Character): Organization | undefined {
  const home = settlementIdOf(state, p.homeId);
  const houses = orgList(state, 'house').filter(h => !h.dissolved && h.leaderId && state.characters[h.leaderId]?.alive)
    .sort((a, b) => a.founded - b.founded || (a.id < b.id ? -1 : 1));
  return houses.find(h => h.seatId !== home) ?? houses[0];
}

function storyOf(state: GameState): PlayerStory | undefined {
  const s = state.story;
  return s && s.heroId === state.playerId ? s : undefined;
}

/** Le chapitre suivant a-t-il ce qu'il faut pour s'ouvrir ? */
function ready(state: GameState, p: Character, next: number): boolean {
  switch (next) {
    case 0: return p.money >= 20 || !!p.employerId || p.hoursWorkedToday > 0;
    case 1: return !!p.employerId;
    case 2: return state.properties.some(pr => hasAccess(pr, p)) || (!!p.spouseId && state.locations[p.homeId]?.kind !== 'square');
    case 3: return !!p.spouseId || Object.values(p.gradeHeld ?? {}).some(g => g === 'maitre' || g === 'contremaitre');
    default: return false;
  }
}

/**
 * Appelée chaque heure : ouvre le chapitre suivant quand son étape est atteinte. N'utilise pas le hasard
 * (le monde simulé reste identique), et rien ne s'ouvre en mode observateur ni pour l'héritier d'un autre récit.
 * Renvoie le numéro du chapitre ouvert, le cas échéant.
 */
export function storyTick(state: GameState): number | undefined {
  const p = state.characters[state.playerId];
  if (!p?.alive || state.observer || state.gameOver || state.encounter || state.pendingSuccession) return undefined;
  if (state.locations[p.locationId]?.kind === 'road' || p.activity.kind === 'sleep' || (p.jailedUntil ?? 0) > state.time) return undefined;
  const hour = Math.floor(((state.time + 360) % 1440) / 60);
  if (hour < STORY_OPEN_HOURS[0] || hour >= STORY_OPEN_HOURS[1]) return undefined;
  if (!state.story) {
    const h = pickHouse(state, p);
    if (!h) return undefined;
    state.story = { heroId: p.id, houseId: h.id, next: 0, lastDay: -STORY_MIN_DAYS_BETWEEN, choices: [], flags: [] };
  }
  const s = storyOf(state);
  if (!s || s.open !== undefined || s.next >= STORY_CHAPTERS) return undefined;
  if (s.next > 0 && day(state) - s.lastDay < STORY_MIN_DAYS_BETWEEN) return undefined;
  if (!ready(state, p, s.next)) return undefined;
  // les personnages du chapitre sont choisis à l'ouverture et gardés, pour que le texte ne change pas
  const sid = settlementIdOf(state, p.locationId);
  if (s.next === 0) {
    const elder = residents(state, sid).filter(c => c.alive && !c.isPlayer && c.age >= 16).sort((a, b) => b.age - a.age || (a.id < b.id ? -1 : 1))[0];
    if (!elder) return undefined;
    s.elderId = elder.id;
  }
  if (s.next === 1) {
    const h = state.orgs[s.houseId];
    s.envoyId = h?.members.map(id => state.characters[id]).find(c => c?.alive && c.id !== h.leaderId && !c.isPlayer)?.id;
  }
  s.open = s.next;
  s.openedAt = state.time;
  s.later = undefined;
  return s.open;
}

/** Le chapitre ouvert, raconté avec les personnes et lieux de la partie ; `undefined` s'il n'y en a pas. */
export function openChapter(state: GameState): StoryChapter | undefined {
  const s = storyOf(state);
  if (!s || s.open === undefined) return undefined;
  const p = state.characters[state.playerId];
  const h = state.orgs[s.houseId];
  const seat = state.settlements[h.seatId]?.name ?? 'une ville lointaine';
  const lord = h.leaderId ? state.characters[h.leaderId] : undefined;
  const sid = settlementIdOf(state, p.locationId);
  // story 022 : la seconde ligne des choix nomme le chef de la maison
  const lordName = lord ? fullName(lord) : `Le chef de la ${h.name}`;
  switch (s.open) {
    case 0: {
      const elder = s.elderId ? state.characters[s.elderId] : undefined;
      const who = elder ? fullName(elder) : 'Une vieille femme';
      const market = businessesIn(state, sid).find(b => b.kind === 'market');
      const canSell = !!market && market.treasury >= STORY_MEDALLION_PRICE + MARKET_KEEP;
      return {
        chapter: 0, title: 'Le médaillon',
        text: `Tu as toujours porté ce médaillon de cuivre, sans savoir d'où il vient. Ce jour-là, ${who} le voit briller à ton cou et pâlit : « Ce sceau… c'est celui de la ${h.name}, de ${seat}. Où l'as-tu trouvé ? »`,
        options: [
          { id: 'ask', label: `Lui demander ce qu'${elder?.sex === 'M' ? 'il' : 'elle'} sait`, detail: `${elder ? elder.firstName : 'Elle'} t’en saura gré ; tu sauras peut-être d’où tu viens.` },
          { id: 'hide', label: 'Le cacher et ne rien dire', detail: 'Rien ne change pour l’instant : le secret reste le tien.' },
          { id: 'sell', label: `Le vendre au marchand (${STORY_MEDALLION_PRICE} d)`, detail: `${STORY_MEDALLION_PRICE} d tout de suite ; le médaillon ne sera plus à toi.`, disabled: canSell ? undefined : 'Le marché n’a pas de quoi l’acheter.' },
        ],
      };
    }
    case 1: {
      const envoy = s.envoyId ? state.characters[s.envoyId] : undefined;
      const who = envoy ? `${fullName(envoy)}, aux couleurs de la ${h.name},` : `Un cavalier aux couleurs de la ${h.name}`;
      const sold = s.flags.includes('sold');
      return {
        chapter: 1, title: "L'homme qui pose des questions",
        text: `${who} va de porte en porte. Il cherche ${sold ? 'qui a vendu un médaillon frappé du sceau de sa maison' : 'un enfant déposé à un hospice il y a une vingtaine d’hivers, avec un médaillon au cou'}. On t'a montré du doigt.`,
        options: [
          { id: 'meet', label: 'Aller à sa rencontre', detail: 'Il saura qui tu es, et s’en souviendra.' },
          { id: 'avoid', label: 'Le laisser chercher', detail: 'Rien à payer ; il repartira sans réponse.' },
          { id: 'spy', label: `Payer un gamin pour le suivre (${STORY_SPY_FEE} d)`, detail: `${STORY_SPY_FEE} d ; tu sauras peut-être ce qu’il cherche, sans te montrer.`, disabled: p.money >= STORY_SPY_FEE ? undefined : `Il te faut ${STORY_SPY_FEE} d.` },
        ],
      };
    }
    case 2: {
      const burnedHint = s.flags.includes('met') ? 'Comme l’avait laissé entendre l’émissaire, ' : '';
      return {
        chapter: 2, title: "La lettre de l'hospice",
        text: `${burnedHint}une lettre arrive de l'hospice de ${seat}. La sœur hospitalière écrit : « Ta mère servait la ${h.name}. Ton père en portait les armes et il est tombé à la guerre avant ta naissance. Elle t'a confié à nous avec ce médaillon, et n'est jamais revenue. »`,
        options: [
          { id: 'answer', label: 'Répondre et demander à être reçu' + e(p), detail: `${lordName} apprendra ton nom, et t’en saura gré.` },
          { id: 'burn', label: 'Brûler la lettre', detail: 'Tu ne dois rien à personne ; la maison n’en saura pas plus.' },
          { id: 'gift', label: `Envoyer quelques deniers à l'hospice (${STORY_HOSPICE_GIFT} d)`, detail: `${STORY_HOSPICE_GIFT} d ; à ${seat}, on parlera de toi avec reconnaissance.`, disabled: p.money >= STORY_HOSPICE_GIFT ? undefined : `Il te faut ${STORY_HOSPICE_GIFT} d.` },
        ],
      };
    }
    case 3: {
      const who = lord ? fullName(lord) : `Le chef de la ${h.name}`;
      const invited = s.flags.includes('answered') ? 'qui a lu ta réponse' : 'qui a fini par entendre parler de toi';
      const share = Math.min(STORY_INHERITANCE, h.treasury - HOUSE_KEEP);
      return {
        chapter: 3, title: 'Le sang de Nulle-Part',
        text: `${who}, ${invited}, te fait porter un message : « Ton père était des nôtres. La ${h.name} peut te reconnaître comme de son sang, si tu le veux. » On attend ta réponse.`,
        options: [
          { id: 'claim', label: 'Être reconnu' + e(p) + ' par la maison', detail: `${lordName} devient ton allié${lord?.sex === 'F' ? 'e' : ''} ; chez toi, on te regardera autrement.` },
          { id: 'keep', label: 'Garder ton nom : de Nulle-Part', detail: 'Chez toi, on admirera que tu ne doives rien à personne.' },
          { id: 'inherit', label: `Réclamer ta part d'héritage (${Math.max(0, share)} d)`, detail: `${Math.max(0, share)} d tout de suite ; ${lordName} ne te le pardonnera pas de sitôt.`, disabled: share >= 10 ? undefined : 'Le trésor de la maison est vide.' },
        ],
      };
    }
  }
  return undefined;
}

/** Quelques habitants d'une localité changent d'avis sur le joueur (au plus dix, dans l'ordre du registre). */
function townOpinion(state: GameState, sid: string, dAff: number, dTrust: number): void {
  const p = state.characters[state.playerId];
  for (const c of residents(state, sid).filter(c => c.alive && !c.isPlayer).slice(0, 10)) modifyRelation(state, c.id, p.id, dAff, dTrust);
}

/** Le joueur fait son choix dans le chapitre ouvert : effets, chronique, et le chapitre suivant devient possible. */
export function chooseStory(state: GameState, optionId: string): ActionResult {
  const no = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });
  const ch = openChapter(state);
  const s = storyOf(state);
  if (!ch || !s) return no('Aucun chapitre de ton histoire n’attend de réponse.');
  const opt = ch.options.find(o => o.id === optionId);
  if (!opt) return no('Ce choix n’existe pas.');
  if (opt.disabled) return no(opt.disabled);
  const p = state.characters[state.playerId];
  const h = state.orgs[s.houseId];
  const seatName = state.settlements[h.seatId]?.name ?? 'sa ville';
  const lord = h.leaderId ? state.characters[h.leaderId] : undefined;
  const here = settlementIdOf(state, p.locationId);
  const home = settlementIdOf(state, p.homeId);
  let msg = '';
  switch (`${ch.chapter}:${optionId}`) {
    case '0:ask': {
      const elder = s.elderId ? state.characters[s.elderId] : undefined;
      if (elder) modifyRelation(state, elder.id, p.id, 6, 4);
      s.flags.push('lead');
      msg = `${elder ? elder.firstName : 'La vieille femme'} se souvient d'un hiver de disette, et d'un enfant laissé à l'hospice de ${seatName}. Tu sais maintenant où chercher.`;
      break;
    }
    case '0:hide': s.flags.push('hidden'); msg = 'Tu remets le médaillon sous ta chemise. Certaines questions peuvent attendre.'; break;
    case '0:sell': {
      const market = businessesIn(state, here).find(b => b.kind === 'market')!;
      transferMoney(state, P.b(market.id), P.c(p.id), STORY_MEDALLION_PRICE);
      s.flags.push('sold');
      msg = `Le marchand ${deLieu(market.name)} t'en donne ${STORY_MEDALLION_PRICE} d sans poser de question. Le médaillon est parti ; son histoire, peut-être pas.`;
      break;
    }
    case '1:meet': {
      const envoy = s.envoyId ? state.characters[s.envoyId] : undefined;
      if (envoy?.alive) modifyRelation(state, envoy.id, p.id, 5, 5);
      s.flags.push('met');
      msg = `${envoy ? envoy.firstName : 'Le cavalier'} te dévisage longuement : « Tu as ses yeux. » Il repart vers ${seatName} sans en dire davantage.`;
      break;
    }
    case '1:avoid': s.flags.push('avoided'); msg = 'Tu restes à l’écart. Au bout de deux jours, le cavalier repart, bredouille.'; break;
    case '1:spy': {
      const kid = residents(state, here).filter(c => c.alive && !c.isPlayer && c.age >= 8 && c.age < 16).sort((a, b) => a.money - b.money || (a.id < b.id ? -1 : 1))[0]
        ?? residents(state, here).filter(c => c.alive && !c.isPlayer).sort((a, b) => a.money - b.money || (a.id < b.id ? -1 : 1))[0];
      if (kid) { transferMoney(state, P.c(p.id), P.c(kid.id), STORY_SPY_FEE); modifyRelation(state, kid.id, p.id, 3, 2); }
      s.flags.push('spied');
      msg = `${kid ? kid.firstName : 'Le gamin'} revient le soir : l'homme portait une lettre scellée pour l'hospice de ${seatName}.`;
      break;
    }
    case '2:answer': {
      if (lord?.alive) modifyRelation(state, lord.id, p.id, 5, 3);
      s.flags.push('answered');
      msg = `Ta lettre part pour ${seatName}. La ${h.name} saura que tu existes.`;
      break;
    }
    case '2:burn': s.flags.push('burned'); msg = 'La lettre se tord dans les flammes. Tu t’es fait ta place seul' + e(p) + ', et cela te suffit.'; break;
    case '2:gift': {
      const manor = state.businesses[state.settlements[h.seatId]?.manorId];
      if (manor) transferMoney(state, P.c(p.id), P.b(manor.id), STORY_HOSPICE_GIFT);
      townOpinion(state, h.seatId, 3, 2);
      s.flags.push('gift');
      msg = `Tes ${STORY_HOSPICE_GIFT} d nourriront les enfants de l'hospice de ${seatName} ; là-bas, on parle de toi avec reconnaissance.`;
      break;
    }
    case '3:claim': {
      if (lord?.alive) modifyRelation(state, lord.id, p.id, 20, 10);
      townOpinion(state, home, 3, 0);
      s.flags.push('claimed');
      msg = `${lord ? lord.firstName : 'Le seigneur'} te reconnaît devant les siens : tu es de la ${h.name}. Chez toi, on te regarde autrement.`;
      break;
    }
    case '3:keep': {
      townOpinion(state, home, 2, 4);
      s.flags.push('kept');
      msg = `Tu remercies la ${h.name}, mais tu restes ${fullName(p)}. On admire, chez toi, qui ne doit rien qu'à ${p.sex === 'F' ? 'elle' : 'lui'}-même.`;
      break;
    }
    case '3:inherit': {
      const n = Math.min(STORY_INHERITANCE, h.treasury - HOUSE_KEEP);
      transferMoney(state, P.o(h.id), P.c(p.id), n);
      if (lord?.alive) modifyRelation(state, lord.id, p.id, -15, -10);
      s.flags.push('inherited');
      msg = `La ${h.name} te verse ${n} d, du bout des doigts. ${lord ? lord.firstName : 'Le seigneur'} ne te le pardonnera pas de sitôt.`;
      break;
    }
    default: return no('Ce choix n’existe pas.');
  }
  s.choices.push({ chapter: ch.chapter, title: ch.title, option: opt.id, label: opt.label, text: msg, day: day(state), generation: state.dynasty?.generation ?? 1 });
  s.open = undefined;
  s.openedAt = undefined;
  s.later = undefined;
  s.next = ch.chapter + 1;
  s.lastDay = day(state);
  chronicle(state, `${ch.title} — ${msg}`);
  return { ok: true, message: msg, minutes: 0 };
}

/** Les chapitres déjà vécus, dans l'ordre (pour la relecture). */
/**
 * Met le chapitre ouvert de côté (« Plus tard ») ou le rouvre (Journal → « Lire le chapitre »).
 * Gardé dans la partie : un rechargement ne le refait pas surgir (C2).
 */
export function setChapterLater(state: GameState, later: boolean): void {
  if (state.story?.open === undefined) return;
  state.story.later = later || undefined;
}

/** Un chapitre attend le choix du joueur et n'a pas été mis de côté : la fenêtre du récit doit s'afficher. */
export function chapterWaiting(state: GameState): boolean {
  const s = state.story;
  return !!s && s.open !== undefined && s.heroId === state.playerId && !s.later;
}

export function storyLog(state: GameState): PlayerStory['choices'] {
  return state.story?.choices ?? [];
}
