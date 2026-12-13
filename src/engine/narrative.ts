// Narration : phrases générées exclusivement à partir de l'état simulé.
import { getEvent } from './events';
import { aLieu } from './grammaire';
import { getRelation, relationLabel } from './social';
import type { Character, GameState, WorldEvent } from './types';
import { fullName } from './util';

/** Raison concrète pour laquelle `who` se méfie du joueur (ou d'un autre). */
export function grievance(state: GameState, who: Character, aboutId: string): string | null {
  const evs = who.knownEvents.map(id => getEvent(state, id)).filter((e): e is WorldEvent => !!e && e.actorId === aboutId);
  evs.sort((a, b) => b.time - a.time);
  for (const e of evs) {
    if (e.type === 'theft_caught') {
      const name = e.businessId ? state.businesses[e.businessId]?.name : undefined;
      const where = name ? aLieu(name) : 'au village';
      return e.witnesses.includes(who.id) ? `Il t'a vu voler ${where}` : `On lui a raconté que tu as volé ${where}`;
    }
    if (e.type === 'insult' && e.targetId === who.id) return 'Depuis que tu l’as insulté, il ne te fait plus confiance';
    if (e.type === 'insult') return 'Il a entendu parler de tes insultes';
  }
  return null;
}

export function pronoun(c: Character): { il: string; le: string; e: string } {
  return c.sex === 'F' ? { il: 'elle', le: 'la', e: 'e' } : { il: 'il', le: 'le', e: '' };
}

export function fem(c: Character, text: string): string {
  if (c.sex !== 'F') return text;
  return text.replace(/\bIl\b/g, 'Elle').replace(/\bil\b/g, 'elle').replace(/\bl'as insulté\b/g, "l'as insultée").replace(/\bl’as insulté\b/g, 'l’as insultée');
}

export function refusalText(state: GameState, owner: Character, verb = 'commercer avec toi'): string {
  const why = grievance(state, owner, state.playerId);
  const r = getRelation(state, owner.id, state.playerId);
  const base = `${fullName(owner)} refuse de ${verb}.`;
  if (why) return fem(owner, `${base} ${why}.`);
  if (r.trust <= -35) return fem(owner, `${base} Il ne te fait pas confiance (confiance ${r.trust}).`);
  return fem(owner, `${base} Il ne te supporte pas (${relationLabel(r, owner.sex).toLowerCase()}).`);
}

export function greeting(state: GameState, npc: Character): string {
  const r = getRelation(state, npc.id, state.playerId);
  const name = npc.firstName;
  if (npc.activity.kind === 'sleep') return `${name} dort profondément.`;
  if (r.lastInteraction < 0 && r.affinity === 0) return `${name} te dévisage : ${state.characters[state.playerId].sex === 'F' ? 'une étrangère' : 'un étranger'} au village.`;
  if (r.affinity >= 40) return `${name} t'accueille avec un large sourire.`;
  if (r.affinity >= 12) return `${name} te salue amicalement.`;
  if (r.affinity > -12) return `${name} t'adresse un signe de tête.`;
  if (r.affinity > -40) return `${name} te regarde avec méfiance.`;
  return `${name} te toise avec hostilité.`;
}

export function moodOf(c: Character): string {
  // playtest C110 : accordé au féminin (« Héloïse · Contente », « Affamée »)
  const e = c.sex === 'F' ? 'e' : '';
  if (!c.alive) return `Décédé${e}`;
  if (c.sick > 0) return 'Malade';
  if (c.needs.hunger >= 85) return `Affamé${e}`;
  if (c.needs.energy <= 15) return `Épuisé${e}`;
  if (c.unpaidWages > 0) return e ? 'Amère' : 'Amer';
  if (c.needs.hunger >= 60) return 'A faim';
  if (c.needs.social <= 20) return `Seul${e}`;
  if (c.needs.social >= 70 && c.needs.hunger < 40) return `Content${e}`;
  return `Serein${e}`;
}
