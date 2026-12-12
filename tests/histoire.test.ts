// Stories 007 à 009 (production/epics/kingdom-zero/story-007-histoire-chapitres.md et suivantes) :
// le passé de « de Nulle-Part » se dévoile en chapitres.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, storyTick, openChapter, chooseStory, storyLog, totalMoney, totalItems, serialize, deserialize,
  businessesIn, settlementIdOf, getRelation, STORY_MEDALLION_PRICE, STORY_MIN_DAYS_BETWEEN, STORY_INHERITANCE,
} from '../src/engine';
import type { GameState } from '../src/engine';

const DAY = 1440;
/** Avance l'horloge à 10 h du jour suivant (l'histoire ne s'ouvre qu'en journée), sans faire tourner le monde. */
function nextMorning(s: GameState, days = 1): void { s.time = (Math.floor(s.time / DAY) + days) * DAY + 240; }

/** Une partie où le joueur vient de gagner ses premiers deniers, un matin, sur la place de sa localité. */
function scene(seed = 42): GameState {
  const s = createWorld(seed);
  nextMorning(s, 0);
  if (s.time % DAY < 240) s.time = Math.floor(s.time / DAY) * DAY + 240;
  const p = player(s);
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  return s;
}

/** Remplit les conditions du chapitre suivant et l'ouvre. */
function reach(s: GameState, chapter: number): void {
  const p = player(s);
  if (chapter >= 0) p.money = Math.max(p.money, 40);
  if (chapter >= 1) p.employerId = businessesIn(s, settlementIdOf(s, p.locationId)).find(b => b.kind !== 'market')!.id;
  if (chapter >= 2) { const pr = s.properties.find(x => !x.tenantId && !x.ownerId) ?? s.properties[0]; pr.tenantId = p.id; }
  if (chapter >= 3) p.gradeHeld = { ...(p.gradeHeld ?? {}), boulangerie: 'maitre' } as typeof p.gradeHeld;
  nextMorning(s, STORY_MIN_DAYS_BETWEEN);
  storyTick(s);
}

describe('Story 007 : l’histoire de « de Nulle-Part »', () => {
  it('rien ne s’ouvre avant le premier salaire ; le chapitre 1 s’ouvre ensuite, avec des personnes de la partie', () => {
    const s = scene();
    const p = player(s);
    p.money = 0; p.employerId = undefined; p.hoursWorkedToday = 0;
    expect(storyTick(s)).toBeUndefined();
    p.money = 25;
    expect(storyTick(s)).toBe(0);
    const ch = openChapter(s)!;
    const h = s.orgs[s.story!.houseId];
    expect(ch.title).toBe('Le médaillon');
    expect(ch.text).toContain(h.name);
    expect(ch.text).toContain(s.characters[s.story!.elderId!].lastName);
    expect(h.seatId).not.toBe(settlementIdOf(s, p.homeId));
    // un seul chapitre ouvert à la fois
    expect(storyTick(s)).toBeUndefined();
  });

  it('les chapitres s’ouvrent dans l’ordre, chacun à son étape et pas avant le délai', () => {
    const s = scene();
    reach(s, 0);
    expect(chooseStory(s, 'ask').ok).toBe(true);
    const p = player(s);
    p.employerId = businessesIn(s, settlementIdOf(s, p.locationId)).find(b => b.kind !== 'market')!.id;
    expect(storyTick(s)).toBeUndefined(); // le même jour : trop tôt
    nextMorning(s, STORY_MIN_DAYS_BETWEEN);
    expect(storyTick(s)).toBe(1);
    chooseStory(s, 'meet');
    nextMorning(s, STORY_MIN_DAYS_BETWEEN);
    expect(storyTick(s)).toBeUndefined(); // pas encore de toit
    reach(s, 2);
    expect(openChapter(s)!.title).toBe('La lettre de l’hospice'.replace('’', "'"));
    chooseStory(s, 'answer');
    reach(s, 3);
    expect(openChapter(s)!.text).toContain('qui a lu ta réponse');
    chooseStory(s, 'keep');
    expect(storyLog(s).map(c => c.option)).toEqual(['ask', 'meet', 'answer', 'keep']);
    nextMorning(s, 10);
    expect(storyTick(s)).toBeUndefined(); // l'histoire est finie
  });

  it('vendre le médaillon est payé par la caisse du marché, sans créer d’argent, et la suite s’en souvient', () => {
    const s = scene();
    reach(s, 0);
    const p = player(s);
    const market = businessesIn(s, settlementIdOf(s, p.locationId)).find(b => b.kind === 'market')!;
    market.treasury = 500;
    const m0 = totalMoney(s), i0 = totalItems(s), before = p.money;
    expect(chooseStory(s, 'sell').ok).toBe(true);
    expect(p.money).toBe(before + STORY_MEDALLION_PRICE);
    expect(market.treasury).toBe(500 - STORY_MEDALLION_PRICE);
    expect(totalMoney(s)).toBe(m0);
    expect(totalItems(s)).toEqual(i0);
    reach(s, 1);
    expect(openChapter(s)!.text).toContain('qui a vendu un médaillon');
  });

  it('réclamer sa part d’héritage la prend sur le trésor de la maison, et le seigneur ne l’oublie pas', () => {
    const s = scene();
    reach(s, 0); chooseStory(s, 'hide');
    reach(s, 1); chooseStory(s, 'avoid');
    reach(s, 2); chooseStory(s, 'burn');
    reach(s, 3);
    const h = s.orgs[s.story!.houseId];
    h.treasury = 1000;
    const p = player(s), m0 = totalMoney(s), before = p.money;
    const lordBefore = getRelation(s, h.leaderId!, p.id).affinity;
    expect(chooseStory(s, 'inherit').ok).toBe(true);
    expect(p.money).toBe(before + STORY_INHERITANCE);
    expect(h.treasury).toBe(1000 - STORY_INHERITANCE);
    expect(totalMoney(s)).toBe(m0);
    expect(getRelation(s, h.leaderId!, p.id).affinity).toBeLessThan(lordBefore);
  });

  it('un choix impossible est refusé et le chapitre reste ouvert', () => {
    const s = scene();
    reach(s, 0); chooseStory(s, 'ask');
    reach(s, 1);
    player(s).money = 0;
    const r = chooseStory(s, 'spy');
    expect(r.ok).toBe(false);
    expect(s.story!.open).toBe(1);
  });

  it('les textes s’accordent au sexe du personnage', () => {
    const s = scene();
    player(s).sex = 'F';
    reach(s, 0); chooseStory(s, 'ask');
    reach(s, 1); chooseStory(s, 'meet');
    reach(s, 2);
    expect(openChapter(s)!.options.map(o => o.label)).toContain('Répondre et demander à être reçue');
    expect(chooseStory(s, 'burn').message).toContain('seule,');
    reach(s, 3);
    expect(openChapter(s)!.options[0].label).toBe('Être reconnue par la maison');
  });

  it('rien ne s’ouvre en mode observateur', () => {
    const s = scene();
    s.observer = true;
    player(s).money = 40;
    expect(storyTick(s)).toBeUndefined();
    expect(s.story).toBeUndefined();
  });

  it('l’histoire se sauvegarde, et une partie sans histoire se charge et la commence au chapitre 1', () => {
    const s = scene();
    reach(s, 0); chooseStory(s, 'ask');
    const back = deserialize(serialize(s));
    expect(back.error).toBeUndefined();
    expect(back.state!.story!.choices.length).toBe(1);
    const old = scene();
    delete old.story;
    const loaded = deserialize(serialize(old));
    player(loaded.state!).money = 40;
    expect(storyTick(loaded.state!)).toBe(0);
  });
});
