import type { Toast } from './useGame';

/** Au plus trois notifications à l'écran : le reste se lit dans le récit et le journal. */
export const MAX_TOASTS = 3;
/** Titres génériques : des nouvelles sans rapport entre elles, qu'on ne regroupe pas sous « du même genre » (playtest C6). */
const UNGROUPED = new Set(['C’est fait', 'Impossible', 'Nouvelle', 'Fait majeur']);

/**
 * Ajoute des notifications à la pile affichée (les plus récentes en tête) :
 * - une notification identique à une autre déjà affichée la remplace avec un compteur (« ×3 ») ;
 * - trois annonces ou plus du même genre dans un même lot n'en font qu'une ;
 * - la pile est tronquée à MAX_TOASTS.
 */
export function mergeToasts(current: Toast[], fresh: Toast[]): Toast[] {
  const batch: Toast[] = [];
  const byTitle = new Map<string, Toast[]>();
  for (const t of fresh) byTitle.set(t.title, [...(byTitle.get(t.title) ?? []), t]);
  for (const t of fresh) {
    const same = byTitle.get(t.title)!;
    if (same.length >= 3 && !UNGROUPED.has(t.title)) {
      if (same[0] !== t) continue;
      batch.push({ ...t, text: `${t.text} (et ${same.length - 1} autres du même genre : voir le journal)` });
    } else batch.push(t);
  }
  let out = [...current];
  for (const t of [...batch].reverse()) {
    const twin = out.find(x => x.title === t.title && x.text === t.text);
    out = out.filter(x => x !== twin);
    out.unshift(twin ? { ...t, count: (twin.count ?? 1) + 1 } : t);
  }
  return out.slice(0, MAX_TOASTS);
}
