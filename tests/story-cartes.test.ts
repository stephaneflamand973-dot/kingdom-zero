// Story 022 (production/epics/kingdom-zero/story-022-chapitres-en-cartes.md) : les chapitres sur la carte des
// affaires, chaque choix avec son prix visible (fiche design/gdd/quetes-en-cartes.md, § v1.7).
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, storyTick, insecables, openChapter, chooseStory, businessesIn, settlementIdOf,
  STORY_MEDALLION_PRICE, STORY_MIN_DAYS_BETWEEN, STORY_SPY_FEE, STORY_HOSPICE_GIFT,
} from '../src/engine';
import type { GameState, StoryChapter } from '../src/engine';

const DAY = 1440;
function nextMorning(s: GameState, days = 1): void { s.time = (Math.floor(s.time / DAY) + days) * DAY + 240; }

/** Une partie au matin, puis les quatre chapitres ouverts l'un après l'autre (premier choix de chacun). */
function fourChapters(seed = 42): StoryChapter[] {
  const s = createWorld(seed);
  nextMorning(s, 0);
  const p = player(s);
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  p.money = 200;
  const out: StoryChapter[] = [];
  for (let ch = 0; ch < 4; ch++) {
    if (ch >= 1) p.employerId = businessesIn(s, settlementIdOf(s, p.locationId)).find(b => b.kind !== 'market')!.id;
    if (ch >= 2) { const pr = s.properties.find(x => !x.tenantId && !x.ownerId) ?? s.properties[0]; pr.tenantId = p.id; }
    if (ch >= 3) p.gradeHeld = { ...(p.gradeHeld ?? {}), boulangerie: 'maitre' } as typeof p.gradeHeld;
    nextMorning(s, STORY_MIN_DAYS_BETWEEN);
    storyTick(s);
    const c = openChapter(s)!;
    out.push(c);
    chooseStory(s, c.options[0].id);
  }
  return out;
}

describe('Story 022 : les chapitres sur la carte des affaires', () => {
  it('chaque choix des quatre chapitres dit son prix sur une seconde ligne', () => {
    // Arrange + Act
    const chapters = fourChapters();
    // Assert
    expect(chapters.map(c => c.chapter)).toEqual([0, 1, 2, 3]);
    for (const c of chapters) for (const o of c.options) {
      expect(o.detail ?? o.disabled, `${c.title} / ${o.label}`).toBeTruthy();
      expect((o.detail ?? '').length, `${c.title} / ${o.label}`).toBeLessThanOrEqual(90);
    }
  });

  it('les sommes de la seconde ligne sont celles du jeu, et ce qui reste caché se dit incertain', () => {
    // Arrange + Act
    const [c0, c1, c2, c3] = fourChapters();
    const d = (c: StoryChapter, id: string) => c.options.find(o => o.id === id)!.detail ?? '';
    // Assert : prix en deniers
    expect(d(c0, 'sell')).toContain(`${STORY_MEDALLION_PRICE} d`);
    expect(d(c1, 'spy')).toContain(`${STORY_SPY_FEE} d`);
    expect(d(c2, 'gift')).toContain(`${STORY_HOSPICE_GIFT} d`);
    const inherit = c3.options.find(o => o.id === 'inherit')!;
    const sum = inherit.label.match(/\((\d+) d\)/)![1];
    expect(d(c3, 'inherit')).toContain(`${sum} d`);
    expect(d(c3, 'inherit')).toContain('pardonnera');
    // le chef de la maison s'accorde : Héloïse de Clairval devient ton alliée (graine 42)
    expect(d(c3, 'claim')).toContain('devient ton alliée');
    // l'incertain est dit comme tel
    expect(d(c0, 'ask')).toContain('peut-être');
    expect(d(c1, 'spy')).toContain('peut-être');
  });

  it('un choix impossible dit pourquoi à la place de son prix', () => {
    // Arrange : sans un denier, l'hospice ne peut rien recevoir
    const s = createWorld(7);
    nextMorning(s, 0);
    const p = player(s);
    p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
    p.money = 40;
    nextMorning(s, STORY_MIN_DAYS_BETWEEN); storyTick(s);
    chooseStory(s, 'hide');
    p.employerId = businessesIn(s, settlementIdOf(s, p.locationId)).find(b => b.kind !== 'market')!.id;
    p.money = 0;
    // Act
    nextMorning(s, STORY_MIN_DAYS_BETWEEN); storyTick(s);
    const spy = openChapter(s)!.options.find(o => o.id === 'spy')!;
    // Assert
    expect(spy.disabled).toBe(`Il te faut ${STORY_SPY_FEE} d.`);
  });

  it('la carte ne laisse pas un guillemet ou un point d’interrogation seul en début de ligne', () => {
    // Arrange
    const t = 'Il pâlit : « Où l’as-tu trouvé ? » Vraiment !';
    // Act
    const out = insecables(t);
    // Assert : chaque signe double est collé au mot par une espace insécable
    expect(out).toBe('Il pâlit\u00a0: «\u00a0Où l’as-tu trouvé\u00a0?\u00a0» Vraiment\u00a0!');
    expect(insecables('Sans signe double.')).toBe('Sans signe double.');
  });
});
