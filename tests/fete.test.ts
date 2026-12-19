// Story 020 (production/epics/kingdom-zero/story-020-fete-saison.md) : la fête raconte la saison. La fête de saison
// change de visage à chaque saison et d'une année sur l'autre ; elle dit le fait marquant de la saison écoulée dans la
// localité, et un voisin à qui tu as rendu service lève sa chope. Ses effets ne changent pas.
// Fiche : design/gdd/quetes-en-cartes.md, § v1.5.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, getRelation, modifyRelation, logEvent, bornMoment, momentCard, chooseAffair,
  startFestivals, kin, checkIntegrity, killCharacter, createChild, businessesIn, de, fullName, MOMENTS, MIN_PER_DAY, START_OFFSET_MIN,
  itemBalance, totalItems,
} from '../src/engine';
import type { Affair, Character, GameState, IncidentKind, MomentKind } from '../src/engine';

const KINDS: MomentKind[] = ['pret', 'aumone', 'creance', 'querelle', 'noces', 'deuil', 'requete', 'des', 'rixe', 'cession', 'salaire', 'renvoi', 'malade', 'fete', 'merci', 'rancune', 'froid', 'incendie', 'champs', 'racket', 'represailles', 'invitation', 'lecon', 'commande', 'apprenti'];
const dayStart = (day: number): number => day * MIN_PER_DAY - START_OFFSET_MIN;
/** « s’elle », « à le », « de le », « de Aude », « que Aude », « undefined », « NaN », deux espaces : jamais. */
const BAD = /(^|[^a-zà-ÿ])[Ss]’elle|\bà le |\bà les |\bde le |\bde les |\bde [AEIOUYÉÈÊÂÎÔÛ]|\bque [AEIOUYÉÈÊÂÎÔÛ]|undefined|NaN| {2}/;
/** Les huit fêtes de deux ans de jeu : de l'été 1247 au printemps 1249. */
const FEASTS = [28, 56, 84, 112, 140, 168, 196, 224];

interface Feast { s: GameState; p: Character; sid: string; day: number; a: Affair; host: Character }
type Prep = (s: GameState, p: Character, sid: string, day: number) => void;

/**
 * Le premier jour d'une saison, à 17 h, à Valcendre (graine 42) : `prep` pose les faits de la saison écoulée, la fête
 * s'ouvre comme dans la simulation (`startFestivals`), puis la carte naît. L'horloge saute sans simuler l'entre-deux.
 */
function feast(day: number, prep?: Prep): Feast {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  for (const l of s.loans) l.status = 'repaid';
  s.quests = [];
  s.time = dayStart(day) + 17 * 60;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
  p.money = 500;
  p.health = 100;
  p.needs.energy = 100; p.needs.hunger = 0;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  prep?.(s, p, sid, day);
  startFestivals(s);
  s.momentMemo = { ...s.momentMemo, kinds: Object.fromEntries(KINDS.filter(k => k !== 'fete').map(k => [k, day])), npcs: {} };
  const a = bornMoment(s, day, 0.99)!;
  expect(a.kind).toBe('fete');
  return { s, p, sid, day, a, host: s.characters[a.giverId] };
}

/** Un fait noté `daysAgo` jours avant la fête, à midi (l'horloge revient ensuite). */
function past(s: GameState, day: number, daysAgo: number, act: () => void): void {
  const now = s.time;
  s.time = dayStart(day - daysAgo) + 12 * 60;
  act();
  s.time = now;
}

/** Des habitants adultes de la localité, ni le joueur ni sa famille, ni le tavernier. */
function locals(s: GameState, p: Character, sid: string): Character[] {
  const tavern = businessesIn(s, sid).find(b => b.kind === 'tavern')!;
  return residents(s, sid).filter(c => c.alive && !c.isPlayer && c.age >= 18 && !kin(s, p, c) && c.id !== tavern.ownerId);
}

/** Ce que `n` pense du joueur, posé tel quel (la relation existe ensuite). */
function befriend(s: GameState, n: Character, p: Character, affinity: number): void {
  modifyRelation(s, n.id, p.id, 0, 0);
  n.relations[p.id].affinity = affinity;
}

const text = (f: Feast): string => momentCard(f.s, f.a)!.text;
const all = (f: Feast): string => {
  const c = momentCard(f.s, f.a)!;
  return [c.title, c.text, ...c.options.flatMap(o => [o.label, o.detail ?? '', o.disabled ?? ''])].filter(Boolean).join(' | ');
};

describe('Story 020 : la fête change de visage', () => {
  it('huit fêtes de suite, huit textes différents, chacune sous le nom de sa saison', () => {
    const seen = FEASTS.map(day => feast(day));
    const texts = seen.map(text);
    expect(new Set(texts).size).toBe(FEASTS.length);
    expect(seen.map(f => momentCard(f.s, f.a)!.title)).toEqual([
      'Fête de l’Été', 'Fête de l’Automne', 'Fête de l’Hiver', 'Fête du Printemps',
      'Fête de l’Été', 'Fête de l’Automne', 'Fête de l’Hiver', 'Fête du Printemps',
    ]);
    // la même saison, un an plus tard, ne se raconte pas avec les mêmes mots
    for (let i = 0; i < 4; i++) expect(texts[i]).not.toBe(texts[i + 4]);
    for (const f of seen) expect(text(f)).toContain(f.host.firstName);
  });

  it('rentrer tôt ne se dit pas deux fois pareil en deux ans', () => {
    const outcomes = FEASTS.map(day => {
      const f = feast(day);
      expect(chooseAffair(f.s, f.a.id, 'rentrer').ok).toBe(true);
      return f.a.outcome!.text;
    });
    expect(new Set(outcomes).size).toBe(FEASTS.length);
  });
});

describe('Story 020 : la fête dit le fait marquant de la saison', () => {
  it('les noces de la saison : on boit à la santé des mariés ; pas celles d\'il y a deux saisons, ni d\'ailleurs', () => {
    const pick = (s: GameState, p: Character, sid: string) => {
      const l = locals(s, p, sid);
      return [l.find(c => c.sex === 'M')!, l.find(c => c.sex === 'F')!];
    };
    const f = feast(56, (s, p, sid, day) => {
      const [a, b] = pick(s, p, sid);
      past(s, day, 10, () => logEvent(s, { type: 'wedding', actorId: a.id, targetId: b.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
    });
    const [a, b] = pick(f.s, f.p, f.sid);
    expect(text(f)).toContain(`${a.firstName} et ${b.firstName}`);
    expect(text(f)).toMatch(/mariés en été/);
    // deux femmes : « mariées »
    const g = feast(56, (s, p, sid, day) => {
      const [x, y] = locals(s, p, sid).filter(c => c.sex === 'F');
      past(s, day, 3, () => logEvent(s, { type: 'wedding', actorId: x.id, targetId: y.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
    });
    expect(text(g)).toMatch(/mariées en été/);
    // trop ancien, ou dans une autre localité : rien
    const old = feast(56, (s, p, sid, day) => {
      const [x, y] = pick(s, p, sid);
      past(s, day, 30, () => logEvent(s, { type: 'wedding', actorId: x.id, targetId: y.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
      const away = Object.values(s.settlements).find(st => st.id !== sid)!;
      past(s, day, 5, () => logEvent(s, { type: 'wedding', actorId: x.id, targetId: y.id, importance: 3, locationId: away.squareId, text: 'noces', witnesses: [] }));
    });
    expect(text(old)).not.toMatch(/mariés/);
  });

  it('un deuil de la saison : on lève une chope à sa mémoire, accordé au défunt', () => {
    let dead: Character | undefined;
    const f = feast(84, (s, p, sid, day) => {
      dead = locals(s, p, sid).find(c => c.sex === 'F')!;
      past(s, day, 5, () => killCharacter(s, dead!, 'de vieillesse'));
    });
    expect(text(f)).toContain(`à la mémoire ${de(fullName(dead!))}, morte en automne`);
  });

  it('une naissance de la saison : la mère montre l\'enfant', () => {
    let child: Character | undefined, mother: Character | undefined;
    const f = feast(112, (s, p, sid, day) => {
      mother = locals(s, p, sid).find(c => c.sex === 'F' && c.age < 40)!;
      past(s, day, 12, () => {
        child = createChild(s, mother!);
        logEvent(s, { type: 'birth', actorId: child.id, targetId: mother!.id, importance: 2, text: 'naissance', witnesses: [] });
      });
    });
    expect(text(f)).toContain(mother!.firstName);
    expect(text(f)).toContain(child!.firstName);
    expect(text(f)).toMatch(new RegExp(`n[ée]e? en hiver`));
  });

  it('un aléa de la saison : l\'incendie d\'un atelier, une fièvre qui court encore', () => {
    const fire = feast(140, (s, _p, sid, day) => {
      const b = businessesIn(s, sid).find(x => x.kind !== 'manor' && x.kind !== 'tavern')!;
      (s.incidents ??= []).push({ id: 'i1', kind: 'incendie' as IncidentKind, settlementId: sid, fromDay: day - 9, toDay: day - 9, businessId: b.id });
    });
    const burnt = fire.s.businesses[fire.s.incidents![0].businessId!];
    expect(text(fire)).toMatch(/incendie/);
    expect(text(fire)).toContain(burnt.name.replace(/^(Le |La |Les |L’|L')/, ''));
    const fever = feast(140, (s, _p, sid, day) => {
      (s.incidents ??= []).push({ id: 'i2', kind: 'epidemie' as IncidentKind, settlementId: sid, fromDay: day - 6, toDay: day + 4 });
    });
    expect(text(fever)).toMatch(/fièvre court encore/);
  });

  it('un seul fait de la saison, dans cet ordre : un deuil, des noces, une naissance, un aléa', () => {
    let dead: Character | undefined;
    const f = feast(168, (s, p, sid, day) => {
      const l = locals(s, p, sid);
      dead = l[0];
      const [a, b] = [l.find(c => c.sex === 'M' && c !== dead)!, l.find(c => c.sex === 'F' && c !== dead)!];
      past(s, day, 8, () => logEvent(s, { type: 'wedding', actorId: a.id, targetId: b.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
      (s.incidents ??= []).push({ id: 'i3', kind: 'secheresse' as IncidentKind, settlementId: sid, fromDay: day - 20, toDay: day - 2 });
      past(s, day, 4, () => killCharacter(s, dead!, 'de maladie'));
    });
    expect(text(f)).toContain('à la mémoire');
    expect(text(f)).not.toMatch(/mariés|mariées|sécheresse/);
  });

  it('ta famille : ta mère pleurée, tes noces, ton enfant ; mais ni un enfant mort, ni qui est tombé sous tes coups', () => {
    let mother: Character | undefined, spouse: Character | undefined, child: Character | undefined;
    const mourning = feast(84, (s, p, sid, day) => {
      mother = locals(s, p, sid).find(c => c.sex === 'F')!;
      p.parentIds = [mother.id];
      past(s, day, 5, () => killCharacter(s, mother!, 'de maladie'));
    });
    expect(text(mourning)).toContain(`à la mémoire de ta mère, ${fullName(mother!)}, morte en automne`);
    const wedding = feast(84, (s, p, sid, day) => {
      spouse = locals(s, p, sid).find(c => c.sex !== p.sex)!;
      past(s, day, 9, () => logEvent(s, { type: 'wedding', actorId: p.id, targetId: spouse!.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
    });
    expect(text(wedding)).toContain(`On boit encore à tes noces avec ${spouse!.firstName}, célébrées en automne`);
    const birth = feast(84, (s, p, sid, day) => {
      const m = p.sex === 'F' ? p : locals(s, p, sid).find(c => c.sex === 'F')!;
      past(s, day, 2, () => {
        child = createChild(s, m, p.sex === 'F' ? undefined : p);
        logEvent(s, { type: 'birth', actorId: child.id, targetId: m.id, importance: 2, text: 'naissance', witnesses: [] });
      });
    });
    expect(text(birth)).toContain(`Tout le monde veut voir ${child!.sex === 'F' ? 'ta fille' : 'ton fils'}, ${child!.firstName}, né${child!.sex === 'F' ? 'e' : ''} en automne`);
    const none = feast(84, (s, p, sid, day) => {
      const l = locals(s, p, sid);
      const m = l.find(c => c.sex === 'F')!, outlaw = l.find(c => c !== m)!;
      past(s, day, 6, () => killCharacter(s, createChild(s, m), 'de maladie'));
      past(s, day, 3, () => killCharacter(s, outlaw, `tué par ${fullName(p)}`));
    });
    expect(text(none)).not.toMatch(/à la mémoire/);
    for (const f of [mourning, wedding, birth, none]) expect(all(f)).not.toMatch(BAD);
  });

  it('un voisin à qui tu as rendu service cette saison lève sa chope vers toi', () => {
    const serve = (daysAgo: number, affinity: number, family = false, host = false) => {
      let n: Character | undefined;
      const f = feast(196, (s, p, sid, day) => {
        n = host ? s.characters[businessesIn(s, sid).find(b => b.kind === 'tavern')!.ownerId!] : locals(s, p, sid)[1];
        if (family) p.parentIds = [n.id];
        past(s, day, daysAgo, () => logEvent(s, { type: 'help', actorId: p.id, targetId: n!.id, importance: 2, text: 'aide', witnesses: [n!.id] }));
        befriend(s, n, p, affinity);
      });
      return { f, n: n! };
    };
    const { f, n } = serve(7, 20);
    expect(text(f)).toContain(`${n.firstName} lève déjà sa chope vers toi`);
    expect(text(f)).toContain(`À ${f.p.firstName}, qui ne laisse pas tomber ses voisins`);
    // pas pour un service d'il y a deux saisons, ni s'il t'en veut aujourd'hui, ni pour ton père
    expect(text(serve(40, 20).f)).not.toMatch(/lève déjà sa chope/);
    expect(text(serve(7, -30).f)).not.toMatch(/lève déjà sa chope/);
    expect(text(serve(7, 20, true).f)).not.toMatch(/lève déjà sa chope/);
    // l'hôte de la fête, que la carte vient de nommer, trinque sans qu'on le renomme
    const h = serve(7, 20, false, true);
    expect(h.n.id).toBe(h.f.host.id);
    expect(text(h.f)).toMatch(new RegExp(`\\. ${h.n.sex === 'F' ? 'Elle' : 'Il'} lève déjà sa chope vers toi`));
    expect(text(h.f).split(h.n.firstName).length - 1).toBe(1);
  });
});

describe('Story 020 : les effets de la fête ne changent pas', () => {
  // la taverne continue de servir pendant les deux heures de fête : sa caisse et son tonneau bougent encore ensuite
  it('payer une tournée : le prix annoncé sort de ta bourse, la bière du tonneau, et la salle t\'en sait gré', () => {
    const f = feast(28);
    const tavern = f.s.businesses[f.a.businessId!];
    const guests = [f.host, ...locals(f.s, f.p, f.sid).slice(0, 3)];
    for (const c of guests) c.locationId = tavern.locationId;
    const option = momentCard(f.s, f.a)!.options.find(o => o.id === 'tournee')!;
    const cost = Number(/\((\d+) d\)/.exec(option.label)![1]), n = Number(/^(\d+) chope/.exec(option.detail!)![1]);
    const before = { money: f.p.money, ale: tavern.stock.ale ?? 0, aff: guests.map(c => getRelation(f.s, c.id, f.p.id).affinity) };
    expect(chooseAffair(f.s, f.a.id, 'tournee').ok).toBe(true);
    expect(f.p.money).toBe(before.money - cost);
    expect(tavern.stock.ale ?? 0).toBeLessThanOrEqual(before.ale - n);
    guests.forEach((c, i) => expect(getRelation(f.s, c.id, f.p.id).affinity).toBeGreaterThanOrEqual(before.aff[i] + 3));
    expect(f.a.outcome!.text).toContain(`(${cost} d). Toute la salle boit à ta santé`);
    expect(checkIntegrity(f.s)).toEqual([]);
  });

  // playtest de code du 13 décembre (story 020) : la tournée tirait ses chopes du tonneau sans les compter comme bues
  it('la bière de la tournée est bue, comme au comptoir : le bilan matière du monde reste juste', () => {
    for (const option of ['tournee', 'danser']) {
      const f = feast(28);
      const i0 = totalItems(f.s); // le bilan matière se compte depuis la création du monde
      expect(chooseAffair(f.s, f.a.id, option).ok).toBe(true);
      expect(itemBalance(i0, f.s, totalItems(f.s))).toEqual({});
    }
  });

  it('danser : deux heures de fête, sans dépenser un denier, au lieu de la saison et de l\'année', () => {
    const places = FEASTS.map(day => {
      const f = feast(day);
      const money = f.p.money;
      const r = chooseAffair(f.s, f.a.id, 'danser');
      expect(r.ok).toBe(true);
      expect(r.minutes).toBe(MOMENTS.minutes.feast);
      expect(f.p.money).toBe(money);
      return f.a.outcome!.text;
    });
    ['autour du feu', 'entre les tonneaux', 'près de l’âtre', 'en ronde sur la place', // été, automne, hiver 1247, printemps 1248
      'sous les lanternes', 'sur l’aire de battage', 'autour du grand feu', 'entre les tables'] // l'année suivante
      .forEach((place, i) => expect(places[i]).toContain(`Tu danses et tu chantes ${place} jusqu’à la nuit`));
  });
});

describe('Story 020 : la langue et le hasard', () => {
  it('chaque fête se lit sans faute, pour un homme ou une femme, avec des prénoms en voyelle', () => {
    for (const sex of ['M', 'F'] as const) for (const day of FEASTS) {
      const f = feast(day, (s, p, sid, d) => {
        p.sex = sex;
        const l = locals(s, p, sid);
        const [a, b] = [l.find(c => c.sex === 'M')!, l.find(c => c.sex === 'F')!];
        a.firstName = 'Enguerran'; b.firstName = 'Aude';
        // une saison sur deux, des noces ; l'autre, un deuil (Aude) ; toujours un service rendu à Enguerran
        if (day % 56 === 0) past(s, d, 6, () => logEvent(s, { type: 'wedding', actorId: b.id, targetId: a.id, importance: 3, locationId: s.settlements[sid].squareId, text: 'noces', witnesses: [] }));
        else past(s, d, 6, () => killCharacter(s, b, 'de vieillesse'));
        past(s, d, 3, () => logEvent(s, { type: 'gift', actorId: p.id, targetId: a.id, importance: 2, text: 'don', witnesses: [a.id] }));
        befriend(s, a, p, 20);
      });
      const t = all(f);
      expect(t).not.toMatch(BAD);
      expect(t).toContain('Enguerran lève déjà sa chope vers toi');
      expect(t).toMatch(day % 56 === 0 ? /à la santé d’Aude et Enguerran/ : /à la mémoire d’Aude/);
      for (const id of ['tournee', 'danser', 'rentrer']) {
        const g = feast(day, (_s, p) => { p.sex = sex; });
        expect(chooseAffair(g.s, g.a.id, id).ok).toBe(true);
        expect(g.a.outcome!.text).not.toMatch(BAD);
      }
    }
  });

  it('la naissance et le récit de la fête ne touchent pas au hasard du monde', () => {
    const f = feast(84);
    const rng = f.s.rng;
    momentCard(f.s, f.a);
    bornMoment(f.s, f.day, 0.99);
    expect(f.s.rng).toBe(rng);
  });
});
