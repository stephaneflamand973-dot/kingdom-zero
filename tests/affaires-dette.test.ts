// Story 013 (production/epics/kingdom-zero/story-013-affaires-moteur-dette.md) : le moteur des affaires, et
// « La dette ». Fiche : design/gdd/quetes-en-cartes.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, residents, settlementIdOf, toDate, recordIOU, ensureRelation, getRelation, serialize, deserialize,
  checkIntegrity, totalMoney, dailyAffairs, affairJournal, pendingAffairCard, affairCard, chooseAffair, setAffairLater, AFFAIRS,
  SEIZE_BUSINESS_MIN, advanceTime, businessesIn, qty,
} from '../src/engine';
import type { Affair, Character, GameState, Loan } from '../src/engine';

const DAY = 1440;

interface Scene { s: GameState; p: Character; lender: Character; borrower: Character; loan: Loan }

/**
 * Un matin à Valcendre : un habitant doit `owed` d à un autre et vient de manquer sa première échéance.
 * Le créancier connaît le joueur et l'apprécie ; le joueur est sur la place, libre.
 */
function scene(owed = 20, opts: { borrowerMoney?: number } = {}): Scene {
  const s = createWorld(42);
  const p = player(s);
  const sid = settlementIdOf(s, p.locationId);
  const adults = residents(s, sid).filter(c => c.alive && !c.isPlayer && c.age >= 20 && !c.traits.includes('colerique'));
  const [lender, borrower] = adults;
  // aucune autre dette en cours : la scène est la seule source d'affaire
  for (const l of s.loans) l.status = 'repaid';
  const loan = recordIOU(s, lender, borrower, owed, 'pour un prêt')!;
  loan.missed = 1;
  const day = toDate(s.time).day;
  loan.nextDueDay = day + 6;
  borrower.money = opts.borrowerMoney ?? 40;
  lender.money = Math.max(lender.money, 60);
  const r = ensureRelation(s, lender.id, p.id); r.affinity = 20; r.trust = 15;
  p.activity = { kind: 'idle', locationId: p.locationId, since: s.time };
  lender.locationId = p.locationId;
  return { s, p, lender, borrower, loan };
}

/** Les affaires « La dette » seulement : les petites affaires (story 016) ont leurs propres tests. */
const affairs = (s: GameState): Affair[] => (s.affairs ?? []).filter(a => a.kind === 'dette');
/** Le débiteur vient sur le même lieu que le joueur (dans le jeu, le joueur va le trouver). */
/** Laisse passer le temps jusqu'au lendemain de `day`, le joueur nourri et reposé (il attend sur place). */
function passUntilAfter(s: GameState, day: number): void {
  const p = player(s);
  while (toDate(s.time).day <= day) { p.needs.hunger = 0; p.needs.energy = 100; p.health = 100; advanceTime(s, 60); }
}
function meet(sc: Scene): void { sc.borrower.locationId = sc.p.locationId; sc.borrower.activity = { kind: 'idle', locationId: sc.p.locationId, since: sc.s.time }; }

describe('Story 013 : La dette naît d\'une échéance manquée', () => {
  it('propose l\'affaire au joueur quand un créancier qui l\'apprécie voit une première échéance manquée', () => {
    const { s, lender, borrower, loan } = scene();
    dailyAffairs(s);
    const a = affairs(s);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'dette', step: 'offre', giverId: lender.id, targetId: borrower.id, loanId: loan.id });
    // la carte s'affiche : le joueur est dans la localité du créancier
    const card = pendingAffairCard(s)!;
    expect(card.text).toContain(borrower.firstName);
    expect(card.options.map(o => o.id)).toEqual(['mandat', 'rachat', 'refuser']);
  });

  it('ne propose rien sur une dette du joueur, ni si le créancier lui est hostile', () => {
    const sc = scene();
    sc.loan.borrowerId = sc.p.id;
    dailyAffairs(sc.s);
    expect(affairs(sc.s)).toHaveLength(0);
    const sc2 = scene();
    const r = getRelation(sc2.s, sc2.lender.id, sc2.p.id); r.affinity = -30;
    dailyAffairs(sc2.s);
    expect(affairs(sc2.s)).toHaveLength(0);
  });

  it('un créancier qui ne connaît pas le joueur ne vient pas le trouver, sauf si son nom court dans la ville', () => {
    // Arrange : le créancier n'a jamais entendu parler du joueur, et personne en ville ne le connaît
    const sc = scene();
    delete sc.lender.relations[sc.p.id];
    for (const c of residents(sc.s, settlementIdOf(sc.s, sc.p.locationId))) delete c.relations[sc.p.id];
    // Act
    dailyAffairs(sc.s);
    // Assert
    expect(affairs(sc.s)).toHaveLength(0);
  });

  it('une seule affaire nouvelle par jour, et un donneur refusé ne revient pas avant le délai', () => {
    const sc = scene();
    const other = recordIOU(sc.s, sc.lender, residents(sc.s, settlementIdOf(sc.s, sc.p.locationId)).filter(c => !c.isPlayer && c.id !== sc.lender.id && c.id !== sc.borrower.id && c.age >= 20)[0], 15, 'pour un prêt')!;
    other.missed = 1; other.nextDueDay = sc.loan.nextDueDay;
    dailyAffairs(sc.s);
    expect(affairs(sc.s)).toHaveLength(1);
    dailyAffairs(sc.s); // le même jour
    expect(affairs(sc.s)).toHaveLength(1);
    expect(chooseAffair(sc.s, affairs(sc.s)[0].id, 'refuser').ok).toBe(true);
    advanceTime(sc.s, DAY);
    dailyAffairs(sc.s);
    // l'autre dette est du même créancier : refusé il y a un jour, il ne revient pas
    expect(affairs(sc.s).filter(a => a.step === 'offre')).toHaveLength(0);
    expect(AFFAIRS.refusalCooldownDays).toBeGreaterThanOrEqual(7);
  });
});

describe('Story 013 : recouvrer la dette', () => {
  it('mandat puis « exiger » : le débiteur paie le créancier, qui verse sa part au joueur ; rien n\'est créé', () => {
    const sc = scene(20);
    const { s, p, lender, borrower, loan } = sc;
    const money0 = totalMoney(s);
    dailyAffairs(s);
    const a = affairs(s)[0];
    const pMoney = p.money, lMoney = lender.money, bMoney = borrower.money;
    expect(chooseAffair(s, a.id, 'mandat').ok).toBe(true);
    expect(a.step).toBe('recouvrer');
    // tant que le joueur n'est pas face au débiteur, pas de carte
    borrower.locationId = Object.keys(s.locations).find(id => id !== p.locationId && s.locations[id].kind !== 'road')!;
    expect(pendingAffairCard(s)).toBeUndefined();
    meet(sc);
    const card = pendingAffairCard(s)!;
    expect(card.options.map(o => o.id)).toEqual(['exiger', 'nature', 'delai']);
    expect(chooseAffair(s, a.id, 'exiger').ok).toBe(true);
    const share = Math.round(20 * AFFAIRS.debtShare);
    expect(loan.status).toBe('repaid');
    expect(borrower.money).toBe(bMoney - 20);
    expect(lender.money).toBe(lMoney + 20 - share);
    expect(p.money).toBe(pMoney + share);
    expect(a.step).toBe('fin');
    expect(a.outcome!.ok).toBe(true);
    expect(totalMoney(s)).toBe(money0);
    expect(checkIntegrity(s)).toEqual([]);
    // la carte de dénouement se lit, puis l'affaire est close
    expect(pendingAffairCard(s)!.options.map(o => o.id)).toEqual(['lu']);
    expect(chooseAffair(s, a.id, 'lu').ok).toBe(true);
    expect(a.step).toBe('close');
    expect(pendingAffairCard(s)).toBeUndefined();
  });

  it('rachat : le joueur paie la moitié au créancier et devient le prêteur ; « exiger » lui verse tout', () => {
    const sc = scene(20);
    const { s, p, lender, loan } = sc;
    dailyAffairs(s);
    const a = affairs(s)[0];
    const pMoney = p.money + 30;
    p.money = pMoney;
    const lMoney = lender.money;
    expect(chooseAffair(s, a.id, 'rachat').ok).toBe(true);
    const price = Math.ceil(20 * AFFAIRS.buyoutRate);
    expect(loan.lenderId).toBe(p.id);
    expect(lender.money).toBe(lMoney + price);
    meet(sc);
    expect(chooseAffair(s, a.id, 'exiger').ok).toBe(true);
    expect(p.money).toBe(pMoney - price + 20);
    expect(lender.money).toBe(lMoney + price);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('pas de rachat d\'une dette assez grosse pour coûter son affaire au débiteur', () => {
    const { s, p } = scene(SEIZE_BUSINESS_MIN);
    p.money = 500;
    dailyAffairs(s);
    const opt = pendingAffairCard(s)!.options.find(o => o.id === 'rachat')!;
    expect(opt.disabled).toBeTruthy();
    expect(chooseAffair(s, affairs(s)[0].id, 'rachat').ok).toBe(false);
  });

  it('en nature : un débiteur sans le sou cède ses marchandises au créancier, au prix de référence', () => {
    const sc = scene(20, { borrowerMoney: 0 });
    const { s, lender, borrower, loan } = sc;
    for (const b of businessesIn(s, settlementIdOf(s, borrower.homeId))) if (b.ownerId === borrower.id) b.ownerId = null;
    borrower.inventory = { bread: 12 };
    dailyAffairs(s);
    const a = affairs(s)[0];
    chooseAffair(s, a.id, 'mandat');
    meet(sc);
    const shop = businessesIn(s, settlementIdOf(s, lender.homeId)).find(b => b.ownerId === lender.id && b.kind !== 'manor');
    const before = shop ? qty(shop.stock, 'bread') : qty(lender.inventory, 'bread');
    expect(chooseAffair(s, a.id, 'nature').ok).toBe(true);
    const after = shop ? qty(shop.stock, 'bread') : qty(lender.inventory, 'bread');
    expect(after).toBeGreaterThan(before);
    expect(qty(borrower.inventory, 'bread')).toBeLessThan(12);
    expect(loan.remaining).toBeLessThan(20);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('délai : l\'échéance recule, le débiteur en sait gré au joueur ; l\'affaire se dénoue au nouveau terme', () => {
    const sc = scene(20);
    const { s, p, borrower, loan } = sc;
    dailyAffairs(s);
    const a = affairs(s)[0];
    chooseAffair(s, a.id, 'mandat');
    meet(sc);
    const due0 = loan.nextDueDay;
    const aff0 = getRelation(s, borrower.id, p.id).affinity;
    expect(chooseAffair(s, a.id, 'delai').ok).toBe(true);
    expect(loan.nextDueDay).toBe(due0 + AFFAIRS.delayDays);
    expect(loan.missed).toBe(0);
    expect(getRelation(s, borrower.id, p.id).affinity).toBeGreaterThan(aff0);
    expect(a.step).toBe('attente');
    // le débiteur a de quoi payer : au nouveau terme, il paie et l'affaire se dénoue
    passUntilAfter(s, loan.nextDueDay);
    expect(a.step).toBe('fin');
    expect(a.outcome!.text).toContain(borrower.firstName);
  });

  it('sans rien faire avant l\'échéance, le moteur suit son cours et le créancier s\'en souvient', () => {
    const sc = scene(20, { borrowerMoney: 0 });
    const { s, p, lender, loan } = sc;
    for (const b of businessesIn(s, settlementIdOf(s, sc.borrower.homeId))) if (b.ownerId === sc.borrower.id) b.ownerId = null;
    sc.borrower.inventory = {};
    dailyAffairs(s);
    const a = affairs(s)[0];
    chooseAffair(s, a.id, 'mandat');
    const trust0 = getRelation(s, lender.id, p.id).trust;
    passUntilAfter(s, loan.nextDueDay);
    // le moteur a tranché sans le joueur (défaut, ou versement d'une partie gagnée dans la semaine)
    expect(loan.missed === 2 || loan.status !== 'active' || loan.nextDueDay > toDate(s.time).day).toBe(true);
    expect(a.step).toBe('fin');
    expect(a.outcome!.text).toContain('pas allé');
    expect(a.outcome!.ok).toBe(false);
    expect(getRelation(s, lender.id, p.id).trust).toBeLessThan(trust0);
  });

  it('une offre restée sans réponse expire à l\'échéance, sans carte de dénouement', () => {
    const { s, loan } = scene(20);
    dailyAffairs(s);
    const a = affairs(s)[0];
    passUntilAfter(s, loan.nextDueDay);
    expect(a.step).toBe('close');
    expect(pendingAffairCard(s)?.affairId).not.toBe(a.id);
  });
});

describe('Playtest du 13 décembre, C1 : après avoir accepté, le joueur sait où aller', () => {
  it('le message d\'acceptation dit où se trouve le débiteur, et « Ma vie » garde la promesse', () => {
    // Arrange
    const { s, p, borrower } = scene();
    dailyAffairs(s);
    // Act
    const r = chooseAffair(s, affairs(s)[0].id, 'mandat');
    // Assert
    expect(r.message).toContain(s.locations[borrower.locationId].name);
    expect(s.events.some(e => e.actorId === p.id && e.type === 'contract' && e.text.includes(borrower.lastName))).toBe(true);
  });
});

describe('Playtest du 13 décembre, C4 : un délai de deux semaines ne se dit pas « mardi »', () => {
  it('le Journal donne le terme en jours quand il est à plus d\'une semaine', () => {
    // Arrange
    const sc = scene();
    dailyAffairs(sc.s);
    const a = affairs(sc.s)[0];
    chooseAffair(sc.s, a.id, 'mandat');
    meet(sc);
    // Act
    chooseAffair(sc.s, a.id, 'delai');
    // Assert
    const row = affairJournal(sc.s).find(r => r.id === a.id)!;
    expect(row.status).toMatch(/dans \d+ jours/);
  });
});

describe('Story 013 : limites, mise de côté et sauvegarde', () => {
  it('« Plus tard » cache la carte, survit au rechargement, et la carte revient à la demande', () => {
    const { s } = scene();
    dailyAffairs(s);
    const a = affairs(s)[0];
    setAffairLater(s, a.id, true);
    expect(pendingAffairCard(s)).toBeUndefined();
    const back = deserialize(serialize(s)).state!;
    expect(pendingAffairCard(back)).toBeUndefined();
    setAffairLater(back, a.id, false);
    expect(pendingAffairCard(back)?.affairId).toBe(a.id);
    expect(affairCard(back, back.affairs![0])?.title).toBeTruthy();
  });

  it('au plus trois affaires en cours : la quatrième offre ne s\'accepte pas', () => {
    const { s } = scene();
    dailyAffairs(s);
    const a = affairs(s)[0];
    for (let i = 0; i < AFFAIRS.maxActive; i++) {
      s.affairs!.push({ ...a, id: `x${i}`, step: 'recouvrer', loanId: `none${i}`, choices: [] });
    }
    expect(chooseAffair(s, a.id, 'mandat').ok).toBe(false);
  });
});
