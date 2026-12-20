// Story 033 (production/epics/kingdom-zero/story-033-banque.md) : le comptoir de prêt du joueur.
// Taux affiché, réserve, patrons qui y empruntent quand il est le moins cher ou le seul, saisies. Fiche : design/gdd/banque.md.
import { describe, expect, it } from 'vitest';
import {
  createWorld, player, settlementIdOf, ensureRelation, totalMoney, checkIntegrity, toDate, START_OFFSET_MIN,
  BANQUE, openBankRefusal, openBank, setBankRate, setBankReserve, closeBank, bankServes, bankTerms, bankOffer, bankLoans, bankOutstanding,
  npcBorrowing, processLoans, createLoan, loanTerms, activeLoans, logEvent, manorOf, residents, businessesIn, roadPath,
} from '../src/engine';
import type { Business, Character, GameState, Settlement } from '../src/engine';

/** Saute dans le temps sans simuler les heures sautées. */
function jump(s: GameState, minutes: number): void {
  s.time += minutes;
  s.processedHours = Math.floor((s.time + START_OFFSET_MIN) / 60);
}

interface Scene { s: GameState; p: Character; st: Settlement }

/** Graine 42 : le joueur, 600 d en bourse, sur la place de sa localité, à 9 h. */
function scene(): Scene {
  const s = createWorld(42);
  const p = player(s);
  const st = s.settlements[settlementIdOf(s, p.homeId)];
  p.locationId = st.squareId;
  p.money = 600;
  jump(s, ((9 - toDate(s.time).hour + 24) % 24) * 60);
  return { s, p, st };
}
/** Un patron de la localité dont l'atelier est à sec : il devra emprunter. */
function needy(s: GameState, st: Settlement): { owner: Character; b: Business } {
  const b = businessesIn(s, st.id).find(x => x.kind !== 'manor' && x.ownerId && !s.characters[x.ownerId].isPlayer
    && !s.characters[x.ownerId].traits.includes('prudent'))!;
  const owner = s.characters[b.ownerId!];
  b.treasury = 0;
  owner.money = 10;
  s.loans = s.loans.filter(l => l.borrowerId !== owner.id);
  return { owner, b };
}

describe('ouvrir un comptoir', () => {
  it('s’ouvre sur la place de sa localité, avec 200 d en bourse, contre une licence versée à l’intendance', () => {
    const { s, p, st } = scene();
    const m0 = totalMoney(s);
    const manor = manorOf(s, st.id);
    const t0 = manor.treasury;
    const r = openBank(s);
    expect(r.ok, r.message).toBe(true);
    expect(s.bank).toMatchObject({ settlementId: st.id, rate: BANQUE.defaultRate, reserve: BANQUE.defaultReserve, loans: 0, lent: 0 });
    expect(manor.treasury).toBe(t0 + BANQUE.licence);
    expect(p.money).toBe(600 - BANQUE.licence);
    expect(totalMoney(s)).toBe(m0);
    expect(openBankRefusal(s)).toMatch(/déjà ouvert/);
    expect(s.events.some(e => e.text.includes('ouvre un comptoir de prêt'))).toBe(true);
  });

  it('est refusé loin de la place ou sans 200 d', () => {
    const { s, p, st } = scene();
    p.locationId = Object.keys(s.locations).find(id => id !== st.squareId && settlementIdOf(s, id) === st.id)!;
    expect(openBankRefusal(s)).toMatch(/sur la place/);
    expect(openBank(s).ok).toBe(false);
    p.locationId = st.squareId;
    p.money = BANQUE.openMin - 1;
    expect(openBankRefusal(s)).toMatch(/200 d/);
    p.money = BANQUE.openMin;
    expect(openBankRefusal(s)).toBeUndefined();
    expect(s.bank).toBeUndefined();
  });

  it('ne prend que les taux et réserves prévus ; fermé, il ne prête plus', () => {
    const { s } = scene();
    expect(setBankRate(s, 0.05).ok).toBe(false); // pas encore de comptoir
    openBank(s);
    expect(setBankRate(s, 0.07).ok).toBe(false);
    expect(setBankRate(s, 0.08).ok).toBe(true);
    expect(s.bank!.rate).toBe(0.08);
    expect(setBankReserve(s, 75).ok).toBe(false);
    expect(setBankReserve(s, 400).ok).toBe(true);
    expect(s.bank!.reserve).toBe(400);
    expect(closeBank(s).ok).toBe(true);
    expect(s.bank).toBeUndefined();
  });
});

describe('qui le comptoir sert', () => {
  it('les habitants de sa localité et des localités à une route, pas au-delà', () => {
    const { s, st } = scene();
    openBank(s);
    expect(bankServes(s, residents(s, st.id).find(c => !c.isPlayer)!)).toBe(true);
    // depuis un comptoir à Saint-Aubin (Valcendre est le carrefour : tout y est à une route)
    s.bank!.settlementId = 'staubin';
    const dist = (sid: string) => roadPath(s, 'staubin', sid)!.roads.length;
    const near = s.settlementOrder.find(sid => sid !== 'staubin' && dist(sid) === 1)!;
    const far = s.settlementOrder.find(sid => dist(sid) === 2)!;
    expect(bankServes(s, residents(s, 'staubin')[0])).toBe(true);
    expect(bankServes(s, residents(s, near)[0])).toBe(true);
    expect(bankServes(s, residents(s, far)[0])).toBe(false);
    expect(bankTerms(s, residents(s, far)[0], 40).reason).toMatch(/loin/);
  });

  it('prête au taux affiché, sur les durées habituelles, et refuse le mauvais payeur connu, le débiteur, la dette trop lourde, la réserve entamée', () => {
    const { s, p, st } = scene();
    openBank(s);
    setBankRate(s, 0.04);
    const { owner } = needy(s, st);
    const t = bankTerms(s, owner, 100);
    expect(t).toMatchObject({ ok: true, weeklyRate: 0.04, weeks: 4, totalDue: 116, installment: 29 });
    expect(bankTerms(s, owner, 40).weeks).toBe(2);
    expect(bankTerms(s, owner, 150).weeks).toBe(6);
    // la réserve : 600 - 30 de licence = 570 ; avec 400 de réserve, pas plus de 170
    setBankReserve(s, 400);
    expect(bankTerms(s, owner, 170).ok).toBe(true);
    expect(bankTerms(s, owner, 171).reason).toMatch(/réserve/);
    setBankReserve(s, 0);
    expect(bankTerms(s, owner, 177).ok).toBe(true); // 177 × 1,24 = 219,5 : sous le plafond de 220
    expect(bankTerms(s, owner, 178).reason).toMatch(/trop lourde/);
    const l = createLoan(s, p, owner, bankTerms(s, owner, 40), 'test')!;
    expect(bankTerms(s, owner, 40).reason).toMatch(/doit déjà/);
    l.status = 'repaid';
    logEvent(s, { type: 'default', actorId: owner.id, targetId: p.id, importance: 3, text: 'défaut', witnesses: [p.id] });
    expect(bankTerms(s, owner, 40).reason).toMatch(/pas remboursé/);
  });

  it('le patron choisit le comptoir s’il n’est pas plus cher, ou si personne d’autre ne lui prête', () => {
    const { s, st } = scene();
    openBank(s);
    const { owner } = needy(s, st);
    setBankRate(s, 0.05);
    const cheaper = { ok: true, amount: 100, weeklyRate: 0.03, weeks: 4, totalDue: 112, installment: 28 };
    expect(bankOffer(s, owner, 100, cheaper)).toBeUndefined();
    expect(bankOffer(s, owner, 100, { ...cheaper, weeklyRate: 0.05 })?.weeklyRate).toBe(0.05);
    expect(bankOffer(s, owner, 100, { ...cheaper, ok: false })?.ok).toBe(true);
    expect(bankOffer(s, owner, 100)?.ok).toBe(true);
    setBankRate(s, 0.1);
    expect(bankOffer(s, owner, 100)?.weeklyRate).toBe(0.1);
  });
});

describe('les patrons empruntent au comptoir', () => {
  it('l’atelier à sec emprunte au comptoir quand il est le moins cher ; l’argent va à l’atelier', () => {
    const { s, p, st } = scene();
    openBank(s);
    setBankRate(s, 0.02);
    setBankReserve(s, 0);
    const { owner, b } = needy(s, st);
    const m0 = totalMoney(s);
    npcBorrowing(s);
    const mine = activeLoans(s, { borrowerId: owner.id });
    expect(mine).toHaveLength(1);
    expect(mine[0].lenderId).toBe(p.id);
    expect(mine[0].weeklyRate).toBe(0.02);
    expect(b.treasury).toBeGreaterThan(0);
    expect(s.bank!.loans).toBeGreaterThanOrEqual(1);
    expect(s.bank!.lent).toBe(bankLoans(s).reduce((a, l) => a + l.principal, 0));
    expect(bankOutstanding(s)).toBe(bankLoans(s).reduce((a, l) => a + l.remaining, 0));
    expect(totalMoney(s)).toBe(m0);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('trop cher, le comptoir perd le client au profit d’un prêteur qui le connaît', () => {
    const { s, p, st } = scene();
    openBank(s);
    setBankRate(s, 0.1);
    setBankReserve(s, 0);
    const { owner } = needy(s, st);
    const friend = Object.values(s.characters).find(c => c.alive && !c.isPlayer && c.id !== owner.id && c.age >= 18
      && !c.traits.includes('prudent') && !c.traits.includes('avare'))!;
    friend.money = 5000;
    ensureRelation(s, friend.id, owner.id);
    friend.relations[owner.id].affinity = 30; friend.relations[owner.id].trust = 20;
    expect(loanTerms(s, friend, owner, 100).ok).toBe(true);
    npcBorrowing(s);
    const mine = activeLoans(s, { borrowerId: owner.id });
    expect(mine).toHaveLength(1);
    expect(mine[0].lenderId).toBe(friend.id);
    expect(activeLoans(s, { lenderId: p.id }).some(l => l.borrowerId === owner.id)).toBe(false);
  });

  it('sans comptoir, personne n’emprunte au joueur', () => {
    const { s, p, st } = scene();
    needy(s, st);
    npcBorrowing(s);
    expect(activeLoans(s, { lenderId: p.id })).toHaveLength(0);
  });

  it('le débiteur qui ne paie pas perd son atelier au profit du joueur', () => {
    const { s, p, st } = scene();
    openBank(s);
    setBankReserve(s, 0);
    const { owner, b } = needy(s, st);
    const loan = createLoan(s, p, owner, bankTerms(s, owner, 150), 'test')!;
    owner.money = 0; owner.inventory = {}; b.treasury = 0; b.stock = {};
    const m0 = totalMoney(s);
    for (let k = 0; k < 3 && loan.status === 'active'; k++) {
      jump(s, (loan.nextDueDay - toDate(s.time).day) * 24 * 60);
      owner.money = 0; b.treasury = 0;
      processLoans(s);
    }
    expect(loan.status).toBe('defaulted');
    expect(b.ownerId).toBe(p.id);
    expect(s.events.some(e => e.type === 'seizure' && e.text.includes('Tu saisis'))).toBe(true);
    expect(totalMoney(s)).toBe(m0);
  });
});
