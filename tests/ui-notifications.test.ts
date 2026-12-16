// Playtest du 5 décembre : les notifications couvraient la carte (C1, C2) ; durées de route « 7 h 8 » (C3).
import { describe, expect, it } from 'vitest';
import { mergeToasts, MAX_TOASTS } from '../src/ui/toastQueue';
import { formatDuration } from '../src/engine';
import type { Toast } from '../src/ui/useGame';

let id = 0;
const t = (title: string, text: string): Toast => ({ id: ++id, title, text, tone: 'info' });

describe('Notifications', () => {
  it('trois achats identiques ne font qu’une notification « ×3 »', () => {
    let s: Toast[] = [];
    for (let i = 0; i < 3; i++) s = mergeToasts(s, [t('C’est fait', 'Tu achètes 1 miche de pain pour 4 d.')]);
    expect(s).toHaveLength(1);
    expect(s[0].count).toBe(3);
  });
  it('quatre annonces de tournoi d’un coup n’en font qu’une, et la pile reste à trois', () => {
    const s0 = [t('C’est fait', 'Tu travailles 2 h.')];
    const s = mergeToasts(s0, ['Valcendre', 'Hautepierre', 'Port-Morin', 'Clairmarché'].map(v => t('Fête', `Tournoi à ${v}`)));
    expect(s).toHaveLength(2);
    expect(s[0].text).toMatch(/Tournoi à Valcendre \(et 3 autres/);
    const many = mergeToasts(s, [t('Nouvelle', 'a'), t('Rumeur', 'b'), t('Fait majeur', 'c')]);
    expect(many).toHaveLength(MAX_TOASTS);
    expect(many[0].text).toBe('a');
  });
  it('des nouvelles sans rapport ne sont pas regroupées « du même genre »', () => {
    const s = mergeToasts([], [t('Nouvelle', 'Le fournil manque de grain'), t('Nouvelle', 'Perrine est satisfaite'), t('Nouvelle', 'Un vol au marché')]);
    expect(s.map(x => x.text)).toEqual(['Le fournil manque de grain', 'Perrine est satisfaite', 'Un vol au marché']);
  });
  it('les durées gardent deux chiffres pour les minutes', () => {
    expect(formatDuration(7 * 60 + 8)).toBe('7 h 08');
    expect(formatDuration(5 * 60 + 30)).toBe('5 h 30');
    expect(formatDuration(120)).toBe('2 h');
  });
});

import { createWorld, reputation, reputationLabel } from '../src/engine';
describe('Réputation', () => {
  it('se faire des connaissances bienveillantes ne fait pas baisser la réputation', () => {
    const s = createWorld(5);
    const me = s.playerId;
    const others = s.characterOrder.filter(id => id !== me && s.characters[id].alive);
    for (const id of others) delete s.characters[id].relations[me];
    s.characters[others[0]].relations[me] = { affinity: 40, trust: 40 } as never;
    const one = reputation(s, me).score;
    for (const id of others.slice(1, 21)) s.characters[id].relations[me] = { affinity: 8, trust: 6 } as never;
    const many = reputation(s, me);
    expect(many.score).toBeGreaterThanOrEqual(one);
    expect(reputationLabel(many.score, many.known)).toBe('Ordinaire');
  });
});

describe('Le récit', () => {
  // Playtest du 15/12/2026 : « Compris » sous la fin d'une affaire ajoutait une ligne vide (« 06h32 » seul).
  it('ignore un résultat sans texte et garde les trente dernières lignes', async () => {
    const { feedWith } = await import('../src/ui/useGame');
    const one = feedWith([], { id: 1, time: 0, text: 'Tu travailles 2 h.', ok: true });
    expect(feedWith(one, { id: 2, time: 5, text: '', ok: true })).toBe(one);
    let f = one;
    for (let i = 0; i < 40; i++) f = feedWith(f, { id: i + 3, time: i, text: `ligne ${i}`, ok: true });
    expect(f).toHaveLength(30);
    expect(f[0].text).toBe('ligne 39');
  });
});

describe('Les notifications après une action', () => {
  // Playtest du 15/12/2026 au soir : l'embauche s'affichait deux fois (« C'est fait » puis « Nouvelle »).
  it('ne répètent pas l’événement que le message de l’action vient de dire', async () => {
    const { withoutEcho } = await import('../src/ui/useGame');
    const ev = (id: string, text: string) => ({ id, text }) as never;
    const evs = [ev('e7', 'Aélis est engagée comme compagnonne au Fournil de Perrine.'), ev('e8', 'Perrine Fournier tombe malade.')];
    const r = { ok: true, minutes: 0, message: 'Te voilà engagée au Fournil de Perrine.', eventIds: ['e7'] };
    expect(withoutEcho(evs, r).map((e: { id: string }) => e.id)).toEqual(['e8']);
    expect(withoutEcho(evs, { ...r, eventIds: undefined, message: 'Perrine Fournier tombe malade.' }).map((e: { id: string }) => e.id)).toEqual(['e7']);
  });
});

