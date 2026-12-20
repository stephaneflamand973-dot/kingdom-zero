// Story 026 (production/epics/kingdom-zero/story-026-parler-librement.md) : parler librement aux habitants.
// Le moteur prépare ce que Claude lit (fiche de l'habitant, règles) et applique l'effet fixe d'un échange.
// Fiche : design/gdd/parler-librement.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, ensureRelation, getRelation, logEvent, fullName, relationLabel,
  characterSheet, paroleInstructions, paroleInput, freeTalk, paroleRefusal, PAROLE, MIN_PER_DAY, START_OFFSET_MIN,
} from '../src/engine';
import type { Character, GameState, ParoleTurn } from '../src/engine';

/** « s’elle », « à le », « de le », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |undefined|NaN| {2}/;

interface Scene { s: GameState; p: Character; n: Character }

/** Valcendre (graine 42), jour 10 à 10 h : un habitant adulte, éveillé, à côté du joueur ; personne ne le connaît encore. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  s.time = 10 * MIN_PER_DAY - START_OFFSET_MIN + 10 * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  const n = residents(s, settlementIdOf(s, p.locationId)).find(c => !c.isPlayer && c.age >= 16 && c.alive)!;
  n.locationId = p.locationId;
  n.activity = { kind: 'idle', locationId: p.locationId, since: s.time, note: 'Flâne' };
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  p.needs.social = 50;
  for (const c of Object.values(s.characters)) delete c.relations[p.id];
  return { s, p, n };
}

describe('la fiche de l’habitant donnée à Claude', () => {
  it('dit qui il est, ce qu’il pense du joueur et ce qu’il sait', () => {
    const { s, p, n } = scene();
    const r = ensureRelation(s, n.id, p.id); r.affinity = 35; r.trust = 20; r.lastInteraction = s.time - 60;
    const seen = logEvent(s, { type: 'gift', actorId: p.id, targetId: n.id, locationId: p.locationId, importance: 2, text: `Tu offres une miche de pain à ${fullName(n)}.`, witnesses: [n.id] });
    const sheet = characterSheet(s, n.id);
    expect(sheet).toContain(fullName(n));
    expect(sheet).toContain(`${n.age} ans`);
    expect(sheet).toContain(relationLabel(getRelation(s, n.id, p.id), n.sex).toLowerCase());
    expect(sheet).toContain(seen.text);
    expect(sheet).toContain(fullName(p));
    expect(sheet).not.toMatch(BAD);
  });

  it('ne donne pas ce que l’habitant ignore', () => {
    const { s, p, n } = scene();
    const other = residents(s, settlementIdOf(s, p.locationId)).find(c => c !== n && !c.isPlayer)!;
    const secret = logEvent(s, { type: 'gift', actorId: p.id, targetId: other.id, locationId: p.locationId, importance: 2, text: 'Un secret que seul l’autre connaît.', witnesses: [other.id] });
    expect(n.knownEvents).not.toContain(secret.id);
    expect(characterSheet(s, n.id)).not.toContain(secret.text);
  });

  it('présente le joueur comme un inconnu quand ils ne se sont jamais parlé', () => {
    const { s, p, n } = scene();
    expect(characterSheet(s, n.id)).toContain(p.sex === 'F' ? 'une inconnue' : 'un inconnu');
  });

  it('se lit sans faute pour chaque habitant du village', () => {
    const { s, p } = scene();
    for (const c of residents(s, settlementIdOf(s, p.locationId)).filter(c => !c.isPlayer)) expect(paroleInstructions(s, c.id)).not.toMatch(BAD);
  });

  it('interdit à Claude de promettre ce que le jeu décide', () => {
    const { s, n } = scene();
    const rules = paroleInstructions(s, n.id);
    expect(rules).toContain('ne promet rien');
    expect(rules).toContain('Ne sors jamais du rôle');
  });
});

describe('ce que la page envoie à Claude', () => {
  it('commence par les règles, finit par la réplique du joueur, coupée à la longueur permise', () => {
    const { s, p, n } = scene();
    const input = paroleInput(s, n.id, [], 'x'.repeat(PAROLE.maxLine + 50));
    expect(input[0].role).toBe('user');
    expect(input[0].content).toBe(paroleInstructions(s, n.id));
    const last = input[input.length - 1];
    expect(last.role).toBe('user');
    expect(last.content).toBe(`${p.firstName} : ${'x'.repeat(PAROLE.maxLine)}`);
  });

  it('ne garde que les dernières répliques, en commençant par le joueur', () => {
    const { s, n } = scene();
    const history: ParoleTurn[] = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `réplique ${i}` }));
    const input = paroleInput(s, n.id, history, 'Bonjour');
    const middle = input.slice(1, -1);
    expect(middle.length).toBeLessThanOrEqual(PAROLE.maxTurns);
    expect(middle[0].role).toBe('user');
    expect(middle[middle.length - 1].content).toBe('réplique 29');
  });
});

describe('l’effet d’un échange sur le monde', () => {
  it('prend du temps, comble un peu la solitude et rapproche au premier échange seulement', () => {
    const { s, p, n } = scene();
    const t0 = s.time;
    const first = freeTalk(s, n.id);
    expect(first.ok).toBe(true);
    expect(s.time).toBe(t0 + PAROLE.minutes);
    expect(getRelation(s, n.id, p.id).affinity).toBe(PAROLE.affinity);
    expect(p.needs.social).toBeGreaterThan(50);
    const second = freeTalk(s, n.id);
    expect(second.ok).toBe(true);
    expect(getRelation(s, n.id, p.id).affinity).toBe(PAROLE.affinity);
  });

  it('rapproche de nouveau après un long silence', () => {
    const { s, p, n } = scene();
    const r = ensureRelation(s, n.id, p.id); r.affinity = 10; r.lastInteraction = s.time - PAROLE.quietHours * 60;
    freeTalk(s, n.id);
    expect(getRelation(s, n.id, p.id).affinity).toBe(10 + PAROLE.affinity);
  });

  it('est refusé sans rien changer quand l’habitant n’est pas là', () => {
    const { s, p, n } = scene();
    n.locationId = Object.keys(s.locations).find(id => id !== p.locationId)!;
    const t0 = s.time;
    expect(paroleRefusal(s, n.id)).toContain('n’est plus là');
    const res = freeTalk(s, n.id);
    expect(res.ok).toBe(false);
    expect(s.time).toBe(t0);
    expect(n.relations[p.id]).toBeUndefined();
  });

  it('est refusé quand l’habitant dort', () => {
    const { s, n } = scene();
    n.activity = { kind: 'sleep', locationId: n.locationId, since: s.time };
    expect(freeTalk(s, n.id).ok).toBe(false);
  });
});
