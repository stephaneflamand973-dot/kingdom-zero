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
  it('les durées gardent deux chiffres pour les minutes', () => {
    expect(formatDuration(7 * 60 + 8)).toBe('7 h 08');
    expect(formatDuration(5 * 60 + 30)).toBe('5 h 30');
    expect(formatDuration(120)).toBe('2 h');
  });
});
