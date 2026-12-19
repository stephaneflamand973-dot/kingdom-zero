// Cycle du 15/12/2026 (suite du constat C1 du playtest du 14/12) : une joueuse n'est plus « compagnon » ni
// « contremaître ». Le grade s'accorde partout où il nomme une personne : promotion, embauche, prime, onglet Biens.
// Les règles (grades, salaires, primes) ne changent pas : seuls les mots changent.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, applyForJob, businessesIn, careerReview, careerStatus, createWorld, gradeName, journeymanSkill, minutesUntilHour,
  perkText, PERKS, player, reserveFor, type Business, type GameState,
} from '../src/engine';

/** Une partie neuve, joueuse ou joueur, embauché(e) au fournil de Valcendre. */
function hired(sex: 'F' | 'M', skill?: number) {
  const s: GameState = createWorld(811, { firstName: sex === 'F' ? 'Aélis' : 'Aubin', lastName: 'Garnier', sex, age: 22, perks: [] });
  const p = player(s);
  const b = businessesIn(s, 'valcendre').find(x => x.kind === 'bakery') as Business;
  if (skill !== undefined) p.skills.artisanat = skill;
  // une compagnonne n'est engagée que si la patronne la connaît (quelques journées faites pour elle)
  s.characters[b.ownerId!].relations[p.id] = { affinity: 30, trust: 30, lastInteraction: 0 };
  p.locationId = b.locationId;
  advanceTime(s, minutesUntilHour(s.time, b.openFrom + 1));
  p.locationId = b.locationId;
  const r = applyForJob(s, b.id);
  const k = s.contracts.find(c => c.status === 'active' && c.workerId === p.id)!;
  return { s, p, b, r, k };
}

/** Fait gravir les quatre grades, une revue du lundi à la fois. */
function climb(sex: 'F' | 'M') {
  const h = hired(sex);
  const { s, p, b, k } = h;
  p.skills.artisanat = journeymanSkill(b) + 1; k.goodWeeks = 1;
  careerReview(s, k, b, p);
  p.skills.artisanat = 50; k.goodWeeks = 4;
  careerReview(s, k, b, p);
  p.skills.artisanat = 70; p.skills.gestion = 12; k.goodWeeks = 12;
  careerReview(s, k, b, p);
  return { ...h, promotions: s.events.filter(e => e.type === 'promotion' && e.actorId === p.id).map(e => e.text) };
}

describe('Les grades au féminin', () => {
  it('nomme les quatre grades selon la personne', () => {
    expect(['apprenti', 'compagnon', 'maitre', 'contremaitre'].map(g => gradeName(g as never, 'F')))
      .toEqual(['Apprentie', 'Compagnonne', 'Maîtresse', 'Contremaîtresse']);
    expect(['apprenti', 'compagnon', 'maitre', 'contremaitre'].map(g => gradeName(g as never, 'M')))
      .toEqual(['Apprenti', 'Compagnon', 'Maître', 'Contremaître']);
  });

  it('une joueuse est élevée au grade de compagnonne, de maîtresse puis de contremaîtresse', () => {
    const { promotions } = climb('F');
    expect(promotions).toHaveLength(3);
    expect(promotions[0]).toMatch(/au grade de compagnonne au /);
    expect(promotions[1]).toMatch(/au grade de maîtresse au /);
    expect(promotions[2]).toMatch(/au grade de contremaîtresse au /);
  });

  it('un joueur garde les grades au masculin', () => {
    const { promotions } = climb('M');
    expect(promotions[0]).toMatch(/au grade de compagnon au /);
    expect(promotions[1]).toMatch(/au grade de maître au /);
    expect(promotions[2]).toMatch(/au grade de contremaître au /);
  });

  it('la prime d’une contremaîtresse se dit « Prime de contremaîtresse », sans changer son montant', () => {
    for (const sex of ['F', 'M'] as const) {
      const { s, p, b, k } = climb(sex);
      b.treasury = reserveFor(b) * 1.5 + 200;
      const purse = p.money;
      careerReview(s, k, b, p);
      const prime = s.events.filter(e => e.type === 'dividend' && e.actorId === p.id).at(-1)!;
      expect(prime.text).toMatch(sex === 'F' ? /^Prime de contremaîtresse : 10 d / : /^Prime de contremaître : 10 d /);
      expect(p.money - purse).toBe(10);
    }
  });

  it('une joueuse est engagée comme compagnonne', () => {
    const { s, p, b, r } = hired('F', 40);
    expect(r.ok).toBe(true);
    const hire = s.events.filter(e => e.type === 'contract' && e.actorId === p.id && e.businessId === b.id).at(-1)!;
    expect(hire.text).toMatch(/^Tu es engagée comme compagnonne au /); // tutoyée dans « Ma vie » (playtest du 18/12)
  });

  it('une apprentie apprend qu’elle passera compagnonne', () => {
    const { r } = hired('F', 0);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/tu passeras compagnonne\./);
    expect(hired('M', 0).r.message).toMatch(/tu passeras compagnon\./);
  });

  // Playtest du 15/12/2026 au soir (profil pressé, ordinateur) : Perrine est une patronne, et l'atout se lit au féminin.
  it('à l’embauche chez une patronne, les heures ne dépendent plus « du bon vouloir de la patronne »', () => {
    const { s, b, r } = hired('F', 40);
    expect(s.characters[b.ownerId!].sex).toBe('F');
    expect(r.message).toMatch(/du bon vouloir de la patronne\.$/);
  });

  it('pour passer contremaîtresse, la gestion s’apprend « en secondant la patronne »', () => {
    const { s, p, k } = climb('F');
    k.grade = 'maitre';
    p.skills.gestion = 0;
    expect(careerStatus(s)!.next!.needs.map(n => n.label).join(' ')).toMatch(/en secondant la patronne,/);
  });

  it('« Fille d’artisan » entre directement comme compagnonne', () => {
    const fils = PERKS.find(x => x.id === 'fils_d_artisan')!;
    expect(perkText(fils, 'F').description).toMatch(/comme compagnonne dans/);
    expect(perkText(fils, 'M').description).toMatch(/comme compagnon dans/);
  });

  // Playtest du 19/12/2026 (profil casseur, téléphone) : l'objectif « Devenir maître de son métier » s'accorde aussi.
  it('l’objectif de carrière parle de maîtresse à une joueuse, de maître à un joueur', async () => {
    const { goals } = await import('../src/ui/HelpModal');
    const goal = (sex: 'F' | 'M') => goals(hired(sex).s).find(g => /de son métier$/.test(g.label))!;
    expect(goal('F').label).toBe('Devenir maîtresse de son métier');
    expect(goal('F').hint).toMatch(/^Apprentie, compagnonne, maîtresse, contremaîtresse : /);
    expect(goal('M').label).toBe('Devenir maître de son métier');
    expect(goal('M').hint).toMatch(/^Apprenti, compagnon, maître, contremaître : /);
  });
});
