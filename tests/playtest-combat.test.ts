// Playtest du 5 décembre, douzième boucle : « …de discuter. le brigand au foulard touche… » (C33).
import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/engine';
import { exchange, type Fighter } from '../src/engine/combat';

describe('Récit du combat', () => {
  it('chaque phrase commence par une majuscule, même pour « le brigand au foulard »', () => {
    const s = createWorld(1234);
    const log: string[] = [];
    const a: Fighter[] = [{ id: 'b1', name: 'le brigand au foulard', hp: 100, attack: 8, defense: 5 }];
    const b: Fighter[] = [{ id: 'b2', name: 'le brigand balafré', hp: 100, attack: 8, defense: 5 }];
    for (let i = 0; i < 10; i++) exchange(s, a, b, log);
    expect(log.length).toBeGreaterThan(5);
    for (const l of log) expect(l[0]).toBe(l[0].toUpperCase());
  });
});

describe('Accords au féminin (C39)', () => {
  it('une femme engagée comme homme d’armes « te suit » au féminin', async () => {
    const { hireManAtArms, recruitsHere } = await import('../src/engine');
    for (const seed of [1234, 2024, 42, 5, 7, 99]) {
      const s = createWorld(seed);
      const p = s.characters[s.playerId];
      p.money = 500; // de quoi payer la prime, pour le seul besoin du test
      // on place le joueur là où se trouve une femme prête à s'engager
      const w = Object.values(s.characters).find(c => {
        if (c.sex !== 'F' || !c.alive) return false;
        p.locationId = c.locationId;
        return recruitsHere(s).some(x => x.id === c.id);
      });
      if (!w) continue;
      const r = hireManAtArms(s, w.id);
      expect(r.ok).toBe(true);
      expect(r.message).toMatch(/Elle te suit/);
      return;
    }
    throw new Error('aucune recrue féminine trouvée');
  });
});

describe('Pilote automatique et tournoi (C40)', () => {
  it('« Vivre une semaine » s’arrête au matin d’un tournoi de ta localité, et repart ensuite', async () => {
    const { liveDays, upcomingTourney, tourneyOpen, toDate } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    let t = upcomingTourney(s);
    for (let i = 0; i < 30 && !t; i++) { liveDays(s, 7); t = upcomingTourney(s); }
    expect(t).toBeDefined();
    p.money = Math.max(p.money, 50); // de quoi s'inscrire
    p.locationId = s.settlements[t!.settlementId].squareId; // le joueur attend le tournoi sur place
    let r = liveDays(s, 7);
    for (let i = 0; i < 6 && !/lices du tournoi/.test(r.message); i++) { p.locationId = s.settlements[t!.settlementId].squareId; r = liveDays(s, 7); }
    expect(r.message).toMatch(/lices du tournoi/);
    expect(toDate(s.time).hour).toBe(8);
    expect(tourneyOpen(s, t!)).toBe(true);
    // relancé à 8 h pile, le pilote ne s'arrête pas aussitôt : il repart
    const r2 = liveDays(s, 1);
    expect(r2.message).not.toMatch(/lices du tournoi/);
    expect(r2.minutes).toBeGreaterThan(60);
  });
});

describe('Mariage et logement (C52)', () => {
  it('le joueur qui loue une chambre et épouse une personne logée la rend, le dit, et garde un toit pour l’objectif', async () => {
    const { proposeMarriage, rentProperty, kin } = await import('../src/engine');
    const { goals } = await import('../src/ui/HelpModal');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.money = 500;
    const room = s.properties.find(pr => !pr.tenantId && pr.ownerId !== p.id)!;
    p.locationId = room.locationId;
    expect(rentProperty(s, room.id).ok).toBe(true);
    const n = Object.values(s.characters).find(c => c.alive && !c.isPlayer && !c.spouseId && c.age >= 18 && !kin(s, p, c)
      && s.locations[c.homeId]?.kind !== 'square')!;
    p.locationId = n.locationId;
    n.relations[p.id] = { affinity: 60, trust: 50, lastInteraction: s.time, romance: 80 };
    const res = proposeMarriage(s, n.id);
    expect(res.message).toMatch(/accepte/);
    expect(res.message).toMatch(/Tu rends/);
    expect(room.tenantId).toBeUndefined();
    expect(goals(s).find(g => g.label.startsWith('Dormir'))!.done).toBe(true);
  });
});

describe('Repères de départ (C55)', () => {
  it('« Gagner ses premiers deniers » reste coché après avoir dépensé son premier salaire', async () => {
    const { work, moveTo } = await import('../src/engine');
    const { goals } = await import('../src/ui/HelpModal');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const first = () => goals(s).find(g => g.label.startsWith('Gagner'))!.done;
    expect(first()).toBe(false);
    const farm = Object.values(s.businesses).find(b => b.kind === 'farm' && s.locations[b.locationId])!;
    moveTo(s, farm.locationId);
    expect(work(s, farm.id, 4).ok).toBe(true);
    p.money = 5; // dépensé au marché
    expect(first()).toBe(true);
  });
});

describe('Logement loin du travail (C56)', () => {
  it('louer dans une autre localité que son atelier le signale', async () => {
    const { rentProperty } = await import('../src/engine');
    const { settlementOf } = await import('../src/engine/util');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.money = 500;
    const job = Object.values(s.businesses).find(b => s.locations[b.locationId])!;
    p.employerId = job.id;
    const home = settlementOf(s, job.locationId).id;
    const far = s.properties.find(pr => !pr.tenantId && pr.ownerId !== p.id && settlementOf(s, pr.locationId).id !== home)!;
    p.locationId = far.locationId;
    const r = rentProperty(s, far.id);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/autre localité/);
    s.properties.find(pr => pr.tenantId === p.id)!.tenantId = undefined;
    const near = s.properties.find(pr => !pr.tenantId && pr.ownerId !== p.id && settlementOf(s, pr.locationId).id === home)!;
    p.locationId = near.locationId;
    expect(rentProperty(s, near.id).message).not.toMatch(/autre localité/);
  });
});

describe('Arrivée dans une autre localité (C57)', () => {
  it('le récit nomme la ville d’arrivée', async () => {
    const { moveTo } = await import('../src/engine');
    const { settlementOf } = await import('../src/engine/util');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const here = settlementOf(s, p.locationId);
    const other = s.settlementOrder.map(id => s.settlements[id]).find(t => t.id !== here.id)!;
    const r = moveTo(s, other.squareId); // graine 1234 : pas d'embuscade sur ce trajet
    expect(r.message).toMatch(new RegExp(`Tu arrives à ${other.name}`));
  });
});

describe('Rendre son logement (C58)', () => {
  it('après avoir rendu une chambre d’auberge, on n’y dort plus « au foyer » gratuitement', async () => {
    const { rentProperty, leaveProperty, sleepOptions } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.money = 500;
    const room = s.properties.find(pr => !pr.tenantId && pr.ownerId !== p.id && s.locations[pr.locationId].kind === 'tavern')!;
    p.locationId = room.locationId;
    expect(rentProperty(s, room.id).ok).toBe(true);
    const r = leaveProperty(s, room.id);
    expect(r.message).toMatch(/pas remboursée/);
    const opts = sleepOptions(s);
    expect(opts.some(o => o.mode === 'home')).toBe(false);
    expect(opts.some(o => o.mode === 'inn')).toBe(true);
  });
});

describe('Commande livrée = parole tenue (C62)', () => {
  it('honorer une commande du tableau coche « Tenir une promesse »', async () => {
    const { deliverOrder } = await import('../src/engine/contracts');
    const { goals } = await import('../src/ui/HelpModal');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const b = Object.values(s.businesses).find(x => s.locations[x.locationId] && x.ownerId)!;
    s.orders.push({ id: 'ot', businessId: b.id, item: 'wood', qty: 3, delivered: 0, unitPrice: 1, postedDay: 1, deadlineDay: 9, takerId: p.id, status: 'taken' });
    b.treasury += 10;
    p.inventory.wood = 3; p.locationId = b.locationId;
    const promise = () => goals(s).find(g => g.label === 'Tenir une promesse')!.done;
    expect(promise()).toBe(false);
    expect(deliverOrder(s, 'ot').ok).toBe(true);
    expect(promise()).toBe(true);
  });
});

describe('Pourquoi on ne peut pas engager (C66)', () => {
  it('un sans-emploi venu d’une autre localité : le refus le dit', async () => {
    const { recruitRefusal, recruitsHere } = await import('../src/engine');
    const { settlementOf } = await import('../src/engine/util');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const here = settlementOf(s, p.locationId).id;
    const c = Object.values(s.characters).find(x => x.alive && !x.isPlayer && settlementOf(s, x.homeId).id !== here && x.age >= 20 && x.age < 50)!;
    c.employerId = undefined; c.profession = 'sans_emploi'; c.locationId = p.locationId;
    expect(recruitsHere(s).some(x => x.id === c.id)).toBe(false);
    expect(recruitRefusal(s, c)).toMatch(/n’habite pas/);
  });
});

describe('Trouver un homme d’armes (C70)', () => {
  it('un sans-emploi du lieu, ailleurs dans la localité, est listé', async () => {
    const { recruitsInTown, recruitsHere } = await import('../src/engine');
    const { settlementOf } = await import('../src/engine/util');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const here = settlementOf(s, p.locationId).id;
    const c = Object.values(s.characters).find(x => x.alive && !x.isPlayer && settlementOf(s, x.homeId).id === here && x.age >= 20 && x.age < 50
      && !s.orgOrder.some(id => s.orgs[id].members.includes(x.id)) && !s.businessOrder.some(id => s.businesses[id].ownerId === x.id))!;
    c.employerId = undefined; c.masterId = undefined; c.profession = 'sans_emploi'; c.sick = 0; c.health = 100;
    c.locationId = Object.keys(s.locations).find(id => id !== p.locationId && settlementOf(s, id).id === here && s.locations[id].kind !== 'road')!;
    expect(recruitsHere(s).some(x => x.id === c.id)).toBe(false);
    expect(recruitsInTown(s).some(x => x.id === c.id)).toBe(true);
  });
});

describe('Rangs au féminin (C72)', () => {
  it('une joueuse est « Vagabonde », puis « Journalière »', async () => {
    const { socialRank } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F'; p.money = 0;
    expect(socialRank(s).name).toBe('Vagabonde');
    expect(socialRank(s).next!.name).toBe('Journalière');
    p.sex = 'M';
    expect(socialRank(s).name).toBe('Vagabond');
  });
});

describe('Accords au féminin (C73)', () => {
  it('une joueuse « engagée » et « apprentie »', async () => {
    const { signContract, jobOffer } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F';
    const b = Object.values(s.businesses).find(x => x.kind === 'bakery' && s.locations[x.locationId])!;
    p.locationId = b.locationId;
    const r = signContract(s, b.id);
    if (r.ok) expect(r.message).toMatch(/Te voilà (apprentie|engagée)/);
    else expect(r.message).not.toMatch(/apprenti |engagé /);
    void jobOffer;
  });
});

describe('Accords et élision dans le bilan de la semaine (C107)', () => {
  it('« Perrine se dit satisfaite du travail d’Aymeric »', async () => {
    const { signContract, weeklyContractReview, activeContract } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.firstName = 'Aymeric'; p.sex = 'M';
    const b = Object.values(s.businesses).find(x => x.kind === 'bakery' && x.ownerId && s.locations[x.locationId])!;
    s.characters[b.ownerId!].sex = 'F';
    p.locationId = b.locationId;
    expect(signContract(s, b.id).ok).toBe(true);
    const c = activeContract(s, p.id)!;
    c.startDay -= 7; c.hoursThisWeek = 80;
    weeklyContractReview(s);
    const ev = s.events.find(e => e.type === 'work_praise' && e.actorId === p.id)!;
    expect(ev.text).toMatch(/se dit satisfaite de ton travail au /); // le joueur est tutoyé dans « Ma vie » (playtest du 18/12)
  });
});

describe('Larcin chez son propre patron (C108)', () => {
  it('pris sur le fait : renvoyée, mise dehors, et « t’a vue » au féminin', async () => {
    const { signContract, steal, activeContract, charactersAt } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F';
    const b = Object.values(s.businesses).find(x => x.kind === 'bakery' && x.ownerId && s.locations[x.locationId])!;
    p.locationId = b.locationId;
    expect(signContract(s, b.id).ok).toBe(true);
    const owner = s.characters[b.ownerId!];
    owner.locationId = b.locationId; owner.activity = { kind: 'work', locationId: b.locationId, since: s.time };
    owner.attributes.perception = 30;
    for (const c of charactersAt(s, b.locationId, true)) if (c.profession === 'garde') c.locationId = s.settlements[Object.keys(s.settlements)[0]].squareId;
    b.stock.bread = 50;
    let r = steal(s, b.id, 'bread');
    for (let i = 0; i < 30 && r.ok && !/Pris sur le fait/.test(r.message); i++) { p.locationId = b.locationId; r = steal(s, b.id, 'bread'); }
    expect(r.message).toMatch(/t’?'?a vue|t'ont vue/);
    expect(r.message).toMatch(/Tu perds ta place/);
    expect(activeContract(s, p.id)).toBeUndefined();
    expect(p.locationId).not.toBe(b.locationId);
  });
});

describe('Humeur, réputation et accueil au féminin (C110)', () => {
  it('« Contente · Mal vue », « une étrangère au village »', async () => {
    const { moodOf, reputationLabel, greeting } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F';
    p.needs.social = 80; p.needs.hunger = 10;
    expect(moodOf(p)).toBe('Contente');
    expect(reputationLabel(-20, 5, 'F')).toBe('Mal vue');
    expect(reputationLabel(-20, 5)).toBe('Mal vu');
    const npc = Object.values(s.characters).find(c => c.id !== p.id && c.alive && !c.relations[p.id])!;
    npc.activity = { kind: 'work', locationId: npc.locationId, since: s.time };
    expect(greeting(s, npc)).toMatch(/une étrangère au village/);
  });
});

describe('Racheter une affaire : inconnue ou suspecte (C112)', () => {
  it('« une inconnue » pour une joueuse, « se méfie de toi » après un vol', async () => {
    const { purchaseOffer } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F';
    const b = Object.values(s.businesses).find(x => x.ownerId && !s.characters[x.ownerId].traits.includes('ambitieux') && !s.characters[x.ownerId].relations[p.id])!;
    expect(purchaseOffer(s, b, p).reason).toMatch(/avec une inconnue/);
    s.characters[b.ownerId!].relations[p.id] = { affinity: -15, trust: -20, lastInteraction: s.time };
    expect(purchaseOffer(s, b, p).reason).toMatch(/se méfie de toi/);
  });
});

describe('Étiquettes de réputation au féminin (C113)', () => {
  it('« Voleuse » et non « Voleur » pour une joueuse', async () => {
    const { reputationTags, logEvent } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F';
    const w = Object.values(s.characters).find(c => !c.isPlayer && c.alive)!;
    logEvent(s, { type: 'theft_caught', actorId: p.id, importance: 3, text: 'vol', witnesses: [w.id] });
    expect(reputationTags(s, p.id).map(t => t.tag)).toContain('Voleuse');
  });
  it('« Ce que Perrine pense de toi : Rivale »', async () => {
    const { relationLabel } = await import('../src/engine');
    expect(relationLabel({ affinity: -40, trust: 0, lastInteraction: 0 }, 'F')).toBe('Rivale');
    expect(relationLabel({ affinity: -40, trust: 0, lastInteraction: 0 }, 'M')).toBe('Rival');
  });
});

describe('Messages au joueur accordés (C114)', () => {
  it('« Tu es trop fatiguée », « trop épuisée »', async () => {
    const { train, forage } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    p.sex = 'F'; p.needs.energy = 5;
    expect(train(s).message).toMatch(/trop fatiguée/);
    const wood = Object.values(s.locations).find(l => l.kind === 'woodlot')!;
    p.locationId = wood.id;
    expect(forage(s, 2).message).toMatch(/trop épuisée/);
    p.sex = 'M'; p.locationId = s.settlements[Object.keys(s.settlements)[0]].squareId;
    expect(train(s).message).toMatch(/trop fatigué pour/);
  });
});

describe('Le lit le plus proche quand on ne peut dormir que dehors (C115)', () => {
  it('sur la place avec de quoi payer : l’auberge de la localité ; sans le sou : rien', async () => {
    const { nearbyBed, sleepOptions, INN_BED_PRICE } = await import('../src/engine');
    const s = createWorld(1234);
    const p = s.characters[s.playerId];
    const sid = Object.keys(s.settlements)[0];
    p.locationId = s.settlements[sid].squareId; p.homeId = p.locationId;
    for (const pr of s.properties) if (pr.tenantId === p.id) pr.tenantId = undefined;
    expect(sleepOptions(s).filter(o => o.ok).map(o => o.mode)).toEqual(['rough']);
    p.money = 100;
    const bed = nearbyBed(s)!;
    expect(bed.price).toBe(INN_BED_PRICE);
    expect(s.locations[bed.locationId].kind).toBe('tavern');
    expect(bed.minutes).toBeGreaterThan(0);
    p.money = 3;
    expect(nearbyBed(s)).toBeUndefined();
  });
});

describe('Noms de lieux sur deux lignes sur téléphone (C117)', () => {
  it('coupe au blanc le plus proche du milieu, laisse les noms courts', async () => {
    const { splitLabel } = await import('../src/ui/VillageMap');
    expect(splitLabel('Fournil de Perrine')).toEqual(['Fournil de', 'Perrine']);
    expect(splitLabel('Rue des Tisserands')).toEqual(['Rue des', 'Tisserands']);
    expect(splitLabel('Saulaie')).toEqual(['Saulaie']);
  });
});

describe('C119 : atouts de départ accordés au sexe du personnage', () => {
  it('une femme lit « Fille d’artisan », « Née sous une bonne étoile », « à elle »', async () => {
    const { PERKS, perkText } = await import('../src/engine');
    const f = PERKS.map(p => perkText(p, 'F'));
    const all = f.map(x => x.name + ' ' + x.description).join(' | ');
    expect(all).toContain('Fille d’artisan');
    expect(all).toContain('Née sous une bonne étoile');
    expect(all).toContain('s’attachent à elle');
    expect(all).toContain('une bonne journalière');
    expect(all).not.toMatch(/Fils d’|Né sous|à lui|un bon journalier/);
    const m = PERKS.map(p => perkText(p, 'M'));
    expect(m.map(x => x.name)).toEqual(PERKS.map(p => p.name));
  });
});

describe('C120 : le récit de « Vivre une semaine » ne se répète plus', () => {
  it('dit « 7 jours s’écoulent. » et non « passent au fil des jours »', async () => {
    const { liveDays } = await import('../src/engine');
    const s = createWorld(99);
    const r = liveDays(s, 7);
    expect(r.message).not.toContain('au fil des jours');
    expect(r.message).toMatch(/^\d+ (jours|h)[^.]* s’écoulen?t\./);
  });
});
