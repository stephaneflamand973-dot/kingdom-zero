// Stories 007 à 009 (production/epics/kingdom-zero/story-007-histoire-chapitres.md et suivantes) :
// le passé de « de Nulle-Part » se dévoile en chapitres.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, liveDays, storyTick, openChapter, chooseStory, storyLog, totalMoney, totalItems, serialize, deserialize,
  businessesIn, settlementIdOf, getRelation, setChapterLater, chapterWaiting, STORY_MEDALLION_PRICE, STORY_MIN_DAYS_BETWEEN, STORY_INHERITANCE,
  pendingAffairCard, chooseAffair,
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

describe('Story 009 : l’histoire, le pilote automatique et la lignée', () => {
  it('au pilote, un chapitre qui s’ouvre arrête le cours des jours, et le bilan le dit', () => {
    const s = createWorld(42);
    const r = liveDays(s, 28);
    expect(r.ok).toBe(true);
    expect(s.story?.open).toBe(0);
    expect(r.message).toContain('Un chapitre de ton histoire s’ouvre');
    expect(r.minutes).toBeLessThan(28 * DAY);
  }, 60_000);

  it('un chapitre mis de côté n’empêche pas de vivre une semaine au pilote', () => {
    const s = scene();
    reach(s, 0);
    const t0 = s.time;
    // le pilote peut s'arrêter pour autre chose (un tournoi, une petite affaire de la story 016) : on répond, on reprend
    const stops: string[] = [];
    for (let i = 0; i < 12 && s.time - t0 < 6 * DAY; i++) {
      stops.push(liveDays(s, 7 - (s.time - t0) / DAY).message);
      const c = pendingAffairCard(s);
      if (c) chooseAffair(s, c.affairId, c.options.filter(o => !o.disabled).slice(-1)[0].id);
    }
    expect(stops.join(' ')).not.toContain('Un chapitre de ton histoire s’ouvre');
    expect(s.time - t0, stops.join(' | ')).toBeGreaterThan(6 * DAY); // un tournoi peut l'arrêter quelques heures plus tôt
    expect(s.story!.open).toBe(0);
  }, 60_000);

  it('l’héritier ne rouvre pas l’histoire de son parent, qui reste lisible', () => {
    const s = scene();
    reach(s, 0); chooseStory(s, 'ask');
    const heir = Object.values(s.characters).find(c => c.alive && !c.isPlayer && c.age >= 16)!;
    const old = player(s); old.isPlayer = false;
    heir.isPlayer = true; s.playerId = heir.id; heir.money = 100;
    s.dynasty.generation = 2;
    heir.activity = { kind: 'idle', locationId: heir.locationId, since: s.time };
    reach(s, 1);
    expect(s.story!.open).toBeUndefined();
    expect(openChapter(s)).toBeUndefined();
    expect(storyLog(s)[0].generation).toBe(1);
  });
});


describe('Playtest du 13 décembre, C2 : « Plus tard » survit au rechargement', () => {
  it('un chapitre mis de côté reste de côté après sauvegarde et rechargement, et se rouvre à la demande', () => {
    // Arrange : le chapitre 1 est ouvert, le joueur le met de côté
    const s = scene();
    reach(s, 0);
    setChapterLater(s, true);
    // Act : la partie est sauvegardée puis rechargée
    const back = deserialize(serialize(s)).state!;
    // Assert : le chapitre est toujours ouvert, et toujours de côté
    expect(back.story!.open).toBe(0);
    expect(chapterWaiting(back)).toBe(false);
    // rouvert depuis le Journal, il attend de nouveau un choix ; un choix efface la mise de côté
    setChapterLater(back, false);
    expect(chapterWaiting(back)).toBe(true);
    setChapterLater(back, true);
    expect(chooseStory(back, 'ask').ok).toBe(true);
    expect(back.story!.later).toBeUndefined();
  });

  it('le chapitre suivant s’ouvre sans être de côté, même si le précédent l’avait été', () => {
    const s = scene();
    reach(s, 0);
    setChapterLater(s, true);
    expect(chooseStory(s, 'ask').ok).toBe(true);
    reach(s, 1);
    expect(s.story!.open).toBe(1);
    expect(chapterWaiting(s)).toBe(true);
  });
});
