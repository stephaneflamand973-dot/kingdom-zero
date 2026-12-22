// Story 040 — rangement et fluidité : sections repliables, jours vécus par tranches, vues cachées en sommeil,
// liste des ateliers gardée par localité. L'essentiel : aller plus vite et ranger ne change rien à la partie.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  businessesIn, createWorld, found, liveDays, liveDaysSteps, loanTerms, pendingAffairCard, serialize, setAffairLater,
  setChapterLater, chapterWaiting, weeklyCrown, overhearPlot, pendingPlotCard, startPlot, type ActionResult, type GameState,
} from '../src/engine';
import { forgetFolds, rememberFold, savedFold } from '../src/ui/folds';
import { Asleep, Section } from '../src/ui/Section';
import { SidePanels, type SideTab } from '../src/ui/SidePanels';
import { NpcDialog } from '../src/ui/NpcDialog';
import { progressFeed, runInSlices } from '../src/ui/slices';
import type { Game } from '../src/ui/useGame';

/** Un stockage de navigateur minimal. */
function fakeStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}
beforeEach(() => { vi.stubGlobal('localStorage', fakeStorage()); forgetFolds(); });
afterEach(() => { vi.unstubAllGlobals(); });

const text = (s: GameState) => serialize(s).replace(/"savedAt":[^,}]*/g, '');
/** Écarte ce qui attend une décision, comme « Plus tard ». */
function clear(s: GameState) {
  const c = pendingAffairCard(s);
  if (c) setAffairLater(s, c.affairId, true);
  if (chapterWaiting(s)) setChapterLater(s, true);
  s.encounter = undefined;
}

describe('les jours vécus par tranches', () => {
  it.each([7, 42])('graine %i : heure par heure ou d’un trait, la même partie et le même bilan', seed => {
    const a = createWorld(seed), b = createWorld(seed);
    for (let i = 0; i < 4; i++) {
      const ra = liveDays(a, 7);
      const steps = liveDaysSteps(b, 7);
      let r = steps.next(), n = 0, last = -1;
      while (!r.done) { expect(r.value).toBeGreaterThanOrEqual(last); last = r.value; n++; r = steps.next(false); }
      expect(r.value).toEqual(ra);
      expect(n).toBeGreaterThan(0);
      expect(text(b)).toBe(text(a));
      clear(a); clear(b);
    }
  });

  it('s’arrêter rend la main tout de suite : le bilan porte sur le temps vécu, le pilote est coupé', () => {
    const s = createWorld(7);
    liveDays(s, 1); clear(s); // le premier chapitre arrête les jours dès l'aube : « Plus tard »
    const t0 = s.time;
    const steps = liveDaysSteps(s, 28);
    let r = steps.next();
    while (!r.done && r.value < 120) r = steps.next();
    expect(s.autopilotUntil).toBeGreaterThan(s.time);
    const at = s.time;
    r = steps.next(true);
    expect(r.done).toBe(true);
    expect(s.time).toBe(at);
    expect((r.value as ActionResult).minutes).toBe(at - t0);
    expect((r.value as ActionResult).stop).toBe('Tu reprends la main.');
    expect(s.autopilotUntil).toBeUndefined();
  });
});

describe('runInSlices', () => {
  function* count(n: number, log: string[]): Generator<number, string, boolean | undefined> {
    for (let i = 0; i < n; i++) { log.push(`pas ${i}`); if (yield i) return `arrêt à ${i}`; }
    return 'fin';
  }
  /** Horloge et file d'attente à la main : chaque pas coûte 10 ms. */
  function setup(n: number) {
    const log: string[] = [], queue: (() => void)[] = [];
    let t = 0;
    const run = runInSlices(count(n, log), {
      onProgress: d => log.push(`vu ${d}`), onDone: r => log.push(`rendu ${r}`), onError: e => log.push(`erreur ${(e as Error).message}`),
      now: () => (t += 10), later: fn => { queue.push(fn); },
    });
    const drain = () => { let k = 0; while (queue.length) { queue.shift()!(); k++; } return k; };
    return { log, queue, run, drain };
  }

  it('rend la main entre deux tranches et donne le résultat une seule fois', () => {
    const { log, run, drain } = setup(10);
    expect(log).toEqual([]); // rien ne bloque le clic lui-même
    const slices = drain();
    expect(slices).toBeGreaterThan(1);
    expect(log.filter(l => l.startsWith('rendu'))).toEqual(['rendu fin']);
    expect(log.filter(l => l.startsWith('vu')).length).toBe(slices - 1);
    expect(run.running()).toBe(false);
  });

  it('s’arrête à la demande', () => {
    const { log, run, queue, drain } = setup(1000);
    queue.shift()!();
    run.stop();
    drain();
    expect(log[log.length - 1]).toMatch(/^rendu arrêt à/);
    expect(log.filter(l => l.startsWith('pas')).length).toBeLessThan(10);
  });

  it('finit sans attendre quand la page se ferme, sans second résultat ensuite', () => {
    const { log, run, queue, drain } = setup(1000);
    queue.shift()!();
    run.finish();
    expect(run.running()).toBe(false);
    drain();
    expect(log.filter(l => l.startsWith('rendu')).length).toBe(1);
  });

  it('une erreur du moteur est rendue, pas perdue', () => {
    const seen: string[] = [], queue: (() => void)[] = [];
    // eslint-disable-next-line require-yield
    const boom = (function* (): Generator<number, string, boolean | undefined> { throw new Error('cassé'); })();
    const run = runInSlices(boom, { onProgress: () => seen.push('vu'), onDone: () => seen.push('rendu'), onError: e => seen.push((e as Error).message), later: fn => { queue.push(fn); } });
    queue.shift()!();
    expect(seen).toEqual(['cassé']);
    expect(run.running()).toBe(false);
  });

  it('le compteur prévient ses abonnés, et eux seuls', () => {
    const f = progressFeed(); let n = 0;
    const off = f.subscribe(() => { n++; });
    f.set({ done: 1440, total: 10080 });
    expect([n, f.get().done]).toEqual([1, 1440]);
    off(); f.set({ done: 2880, total: 10080 });
    expect(n).toBe(1);
  });
});

describe('ateliers d’une localité', () => {
  it('la liste suit une fondation, et la trier ne dérange pas le monde', () => {
    const s = createWorld(42);
    const p = s.characters.player;
    const before = businessesIn(s, 'valcendre').map(b => b.id);
    businessesIn(s, 'valcendre').reverse();
    expect(businessesIn(s, 'valcendre').map(b => b.id)).toEqual(before);
    p.locationId = s.settlements.valcendre.squareId; p.money = 2000;
    const r = found(s, 'bakery', 400);
    expect(r.ok, r.message).toBe(true);
    expect(businessesIn(s, 'valcendre').length).toBe(before.length + 1);
    expect(businessesIn(createWorld(42), 'valcendre').map(b => b.id)).toEqual(before);
  });

  it('chaque établissement est dans une localité et une seule', () => {
    const s = createWorld(11);
    const all = s.settlementOrder.flatMap(id => businessesIn(s, id).map(b => b.id));
    expect([...all].sort()).toEqual([...s.businessOrder].sort());
  });
});

describe('sections repliables', () => {
  const html = (props: { open?: boolean; alert?: boolean; hint?: string }) =>
    renderToStaticMarkup(h(Section, { id: 'essai', title: 'Titre', ...props, children: h('p', null, 'détail') }));

  it('fermée : le titre et l’essentiel, sans construire le contenu ; ouverte : le détail', () => {
    const shut = html({ hint: '3 lettres', alert: true });
    expect(shut).toContain('Titre'); expect(shut).toContain('3 lettres'); expect(shut).toContain('fold-hint ko');
    expect(shut).not.toContain('détail');
    expect(html({ open: true })).toContain('détail');
  });

  it('le choix du joueur passe avant l’état de départ et survit au rechargement', () => {
    rememberFold('essai', false);
    forgetFolds();
    expect(savedFold('essai')).toBe(false);
    expect(html({ open: true })).not.toContain('détail');
    rememberFold('essai', true);
    expect(html({})).toContain('détail');
  });

  it.each(['pas du json', '[1,2]', 'null', '{"essai":"oui"}'])('un stockage abîmé (%s) ne casse rien', raw => {
    vi.stubGlobal('localStorage', fakeStorage({ 'kz-folds': raw })); forgetFolds();
    expect(savedFold('essai')).toBeUndefined();
    rememberFold('essai', true);
    expect(savedFold('essai')).toBe(true);
  });

  it('sans stockage du tout, le choix tient quand même', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('refusé'); } }); forgetFolds();
    rememberFold('essai', true);
    expect(savedFold('essai')).toBe(true);
  });

  it('une vue endormie n’est pas construite', () => {
    expect(renderToStaticMarkup(h(Asleep, { awake: false, children: 'carte' }))).toBe('');
    expect(renderToStaticMarkup(h(Asleep, { awake: true, children: 'carte' }))).toBe('carte');
  });
});

describe('les onglets rangés', () => {
  const tab = (s: GameState, t: SideTab, narrow = false) => renderToStaticMarkup(h(SidePanels, {
    game: { state: s, act: () => ({ ok: true, message: '', minutes: 0 }) } as unknown as Game, onTalk: () => {}, tab: t, onTab: () => {}, narrow,
  }));

  it('au téléphone, le Journal n’est pas proposé deux fois', () => {
    const s = createWorld(42);
    expect(tab(s, 'perso', true).match(/role="tab"/g)).toHaveLength(8);
    expect(tab(s, 'perso', false).match(/role="tab"/g)).toHaveLength(9);
    expect(tab(s, 'journal', true)).not.toContain('role="tab"');
  });

  it('Pouvoir : rien ne disparaît, tout a son titre', () => {
    const s = createWorld(42);
    weeklyCrown(s);
    const t = tab(s, 'pouvoir');
    for (const title of ['Tes hommes d’armes', 'La couronne', 'Ton dossier', 'Avis de recherche', 'Maisons nobles', 'Guerres', 'Guildes', 'Bandes']) expect(t, title).toContain(title);
  });

  it('Pouvoir : ta tête mise à prix s’ouvre de soi-même', () => {
    const s = createWorld(42);
    const row = 'Les gardes d’une maison n’arrêtent';
    expect(tab(s, 'pouvoir')).not.toContain(row);
    s.wanted.push({ characterId: 'player', houseId: 'h_roche', bounty: 50, reason: 'vol', sinceDay: 0 } as GameState['wanted'][number]);
    const t = tab(s, 'pouvoir');
    expect(t).toContain('ta tête est mise à prix');
    expect(t).toContain(row);
  });

  it('Biens : une dette s’ouvre et compte ce qui reste à rendre', () => {
    const s = createWorld(42);
    expect(tab(s, 'affaires')).toContain('Tes dettes');
    const lender = Object.values(s.characters).find(c => !c.isPlayer && c.money > 0)!;
    const t0 = loanTerms(s, lender, s.characters.player, 20);
    s.loans.push({ id: 'l_essai', lenderId: lender.id, borrowerId: 'player', principal: 20, remaining: 24, installment: 6, nextDueDay: 1, missed: 0, status: 'active', purpose: 'essai', weeklyRate: t0.weeklyRate } as unknown as GameState['loans'][number]);
    const t = tab(s, 'affaires');
    expect(t).toContain('24 d à rendre');
    expect(t).toContain('Solder');
  });

  it('Famille : un enfant de 6 à 13 ans sans voie est signalé', () => {
    const s = createWorld(42);
    const p = s.characters.player;
    const kid = Object.values(s.characters).find(c => c.alive && !c.isPlayer && !c.spouseId)!; // un monde neuf n'a pas d'enfant
    kid.age = 8;
    kid.upbringing = undefined; p.childIds.push(kid.id); kid.parentIds = [p.id];
    expect(tab(s, 'famille')).toContain('1 sans voie');
    kid.upbringing = { path: 'apprenti', placeId: s.businessOrder[0], care: 0 } as unknown as typeof kid.upbringing;
    expect(tab(s, 'famille')).not.toContain('sans voie');
  });
});

describe('le complot, vu en jouant', () => {
  const talk = (s: GameState, id: string) => renderToStaticMarkup(h(NpcDialog, {
    game: { state: s, act: () => ({ ok: true, message: '', minutes: 0 }) } as unknown as Game, npcId: id, onClose: () => {},
  }));
  /** Graine 42 ; le joueur tient la maison de Morin et se trouve auprès d'Aliénor de Roche. */
  function court() {
    const s = createWorld(42);
    weeklyCrown(s);
    const p = s.characters.player, roche = s.characters[s.orgs.h_roche.leaderId!];
    /** Ourdir prend une heure : la dame a pu partir, on la rejoint. */
    const join = () => { p.locationId = roche.locationId; roche.activity = { kind: 'idle', locationId: roche.locationId, since: s.time, note: 'Libre' }; };
    join();
    return { s, p, roche, join };
  }

  it('rallier une dame : accordé, et avant les requêtes ordinaires', () => {
    const { s, p, roche, join } = court();
    s.orgs.h_morin.leaderId = p.id;
    expect(startPlot(s).ok).toBe(true);
    join();
    const t = talk(s, roche.id);
    expect(t).toContain('La mettre dans le secret');
    expect(t.indexOf('Le complot')).toBeLessThan(t.indexOf('Requêtes'));
    roche.sex = 'M';
    expect(talk(s, roche.id)).toContain('Le mettre dans le secret');
  });

  it('un secret surpris n’a pas de lettre à brûler', () => {
    const { s, p } = court();
    s.orgs.h_morin.leaderId = p.id;
    startPlot(s);
    const plot = s.crown!.plot!;
    // le complot devient celui de la dame de Roche, dont le joueur ne sait rien
    s.orgs.h_morin.leaderId = s.orgs.h_morin.members.find(id => id !== p.id)!;
    plot.role = undefined; plot.members = ['h_roche']; plot.leaderId = s.orgs.h_roche.leaderId!; plot.card = undefined;
    expect(overhearPlot(s, plot.leaderId)).toContain('on complote');
    const labels = pendingPlotCard(s)!.options.map(o => o.label);
    expect(labels).toContain('Garder ça pour toi');
    plot.surprised = undefined;
    expect(pendingPlotCard(s)!.options.map(o => o.label)).toContain('Brûler la lettre et se taire');
  });
});
