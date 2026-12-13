// Mercenaires de passage (option choisie par Stéphane après le playtest du 5 décembre) :
// chaque auberge loge un ou deux mercenaires à engager, même quand aucun habitant n'est libre.
import { describe, expect, it } from 'vitest';
import {
  advanceTime, checkIntegrity, checksum, defaultSleep, createWorld, dismissManAtArms, hireSellsword, itemBalance, liveDays, MERC_BOUNTY, MIN_PER_DAY,
  moneyBalance, moveTo, retinue, retinuePayWarning, sellswordInn, sellswordsAt, settlementIdOf, totalItems, totalMoney,
  pendingAffairCard, chooseAffair,
} from '../src/engine';

function days(s: ReturnType<typeof createWorld>, n: number) {
  const p = s.characters[s.playerId];
  for (let i = 0; i < n; i++) { p.needs.hunger = 0; p.needs.energy = 100; p.health = 100; advanceTime(s, MIN_PER_DAY); }
}

function atInn(seed: number) {
  const s = createWorld(seed);
  const p = s.characters[s.playerId];
  const sid = settlementIdOf(s, p.locationId);
  const inn = sellswordInn(s, sid)!;
  p.locationId = inn.locationId;
  p.money = 200;
  return { s, p, sid };
}

describe('Mercenaires de passage', () => {
  it('chaque auberge en propose un ou deux, sans toucher au tirage du monde', () => {
    const a = createWorld(77), b = createWorld(77);
    for (const sid of Object.keys(a.settlements)) {
      const n = sellswordsAt(a, sid).length;
      if (sellswordInn(a, sid)) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(2); }
    }
    advanceTime(a, 10 * MIN_PER_DAY); advanceTime(b, 10 * MIN_PER_DAY);
    expect(checksum(JSON.stringify(a))).toBe(checksum(JSON.stringify(b)));
  });

  it('engagé, il suit et se fait payer ; congédié, il reprend la route et les comptes restent justes', () => {
    const { s, p, sid } = atInn(4242);
    const m0 = totalMoney(s), i0 = totalItems(s);
    const offer = sellswordsAt(s, sid)[0];
    const r = hireSellsword(s, offer.key);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(200 - MERC_BOUNTY);
    const m = retinue(s, p)[0];
    expect(m.mercenary).toBe(true);
    expect(m.skills.combat).toBeGreaterThanOrEqual(25);
    expect(sellswordsAt(s, sid).some(o => o.key === offer.key)).toBe(false);
    days(s, 5);
    expect(m.alive).toBe(true);
    expect(checkIntegrity(s)).toEqual([]);
    expect(dismissManAtArms(s, m.id).ok).toBe(true);
    expect(m.departed).toBe(true);
    expect(m.alive).toBe(false);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
    expect(itemBalance(i0, s, totalItems(s))).toEqual({});
    days(s, 3);
    expect(checkIntegrity(s)).toEqual([]);
    expect(moneyBalance(m0, s)).toBe(0);
  });

  it('il suit le joueur aussitôt d’un lieu à l’autre de la localité, même pour quelques minutes de marche', () => {
    const { s, p, sid } = atInn(4242);
    s.time = Math.ceil(s.time / MIN_PER_DAY) * MIN_PER_DAY + 9 * 60 - 360; // 9 h du matin, en journée
    p.needs.hunger = 0; p.needs.energy = 100;
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    const m = retinue(s, p)[0];
    m.needs.hunger = 0; m.needs.energy = 100;
    const dest = Object.values(s.locations).find(l => l.settlementId === sid && l.id !== p.locationId)!;
    expect(moveTo(s, dest.id).ok).toBe(true);
    expect(m.locationId).toBe(p.locationId);
    expect(checkIntegrity(s)).toEqual([]);
  });

  it('à court d’argent, la touche D ne loue pas un lit qui coûterait la solde de la nuit (C99)', () => {
    const { s, p, sid } = atInn(4242);
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    p.lifestyleChosen = true; p.lifestyle = 'frugal';
    s.characters[Object.keys(s.characters).find(id => id !== p.id && s.characters[id].alive)!].money += p.money - 23; p.money = 23;
    expect(defaultSleep(s)).toBe('rough'); // 23 − 12 = 11 d < deux nuits de solde (12 d)
    p.money = 24;
    expect(defaultSleep(s)).toBe('inn');
    p.money = 60;
    expect(defaultSleep(s)).toBe('inn');
  });

  it('il ne joute pas dans les tournois de la région pendant qu’il t’escorte (C100)', () => {
    const { s, p, sid } = atInn(77);
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    const m = retinue(s, p)[0];
    m.skills.combat = 90; m.attributes.force = 10; // le meilleur jouteur du pays : il serait choisi le premier
    for (let d = 0; d < 20; d++) {
      p.needs.hunger = 0; p.needs.energy = 100; m.needs.hunger = 0;
      advanceTime(s, MIN_PER_DAY);
      for (const t of s.tourneys ?? []) expect(JSON.stringify(t)).not.toContain(m.id);
    }
    expect(m.health).toBeGreaterThan(80);
  });

  it('payé chaque jour, il ne t’oublie pas au bout d’une semaine (C101)', () => {
    const { s, p, sid } = atInn(4242);
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    const m = retinue(s, p)[0];
    const a0 = m.relations[p.id].affinity;
    days(s, 14);
    expect(m.relations[p.id].affinity).toBe(a0);
  });

  it('« Vivre une semaine » chiffre la solde versée dans son bilan (C105)', () => {
    const { s, sid } = atInn(4242);
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    // l'histoire du joueur est déjà vécue : aucun chapitre n'arrête la semaine (story 009)
    s.story = { heroId: s.playerId, houseId: 'h_delaval', next: 4, lastDay: 0, flags: [], choices: [] };
    // une petite affaire peut arrêter la semaine (story 016) : on y répond et on reprend, chaque bilan chiffrant sa part
    const end = s.time + 7 * MIN_PER_DAY;
    let paid = 0;
    for (let i = 0; i < 12 && s.time < end; i++) {
      const r = liveDays(s, (end - s.time) / MIN_PER_DAY);
      paid += Number(r.message.match(/Solde de tes hommes d’armes : (\d+) d\./)?.[1] ?? 0);
      const c = pendingAffairCard(s);
      if (c) chooseAffair(s, c.affairId, c.options.filter(o => !o.disabled).slice(-1)[0].id);
    }
    expect([36, 42]).toContain(paid);
  });

  it('on ne l’engage qu’à l’auberge, et pas sans la prime', () => {
    const { s, p, sid } = atInn(4242);
    const key = sellswordsAt(s, sid)[0].key;
    p.money = MERC_BOUNTY;
    expect(hireSellsword(s, key).ok).toBe(false);
    p.money = 200;
    p.locationId = s.settlements[sid].squareId;
    expect(hireSellsword(s, key).message).toMatch(/logent à/);
  });

  it('à 18 h, le joueur est prévenu si sa bourse ne couvre pas la solde de minuit (C84)', () => {
    const { s, p, sid } = atInn(4242);
    expect(hireSellsword(s, sellswordsAt(s, sid)[0].key).ok).toBe(true);
    p.money = 4;
    const n0 = s.events.length;
    retinuePayWarning(s);
    const w = s.events.slice(n0).find(e => e.type === 'contract_warning' && e.targetId === p.id);
    expect(w?.text).toMatch(/solde de minuit est de 6 d/);
    p.money = 50;
    const n1 = s.events.length;
    retinuePayWarning(s);
    expect(s.events.length).toBe(n1);
  });
});
