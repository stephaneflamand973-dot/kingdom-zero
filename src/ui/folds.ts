// Sections ouvertes ou fermées par le joueur (story 040) : simple confort, gardé dans ce navigateur.
const KEY = 'kz-folds';
let cache: Record<string, boolean> | undefined;

function all(): Record<string, boolean> {
  if (cache) return cache;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    cache = v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, boolean> : {};
  } catch { cache = {}; }
  return cache;
}

/** Le choix du joueur pour cette section, ou rien s'il n'y a jamais touché. */
export function savedFold(id: string): boolean | undefined {
  const v = all()[id];
  return typeof v === 'boolean' ? v : undefined;
}

/** Retient le choix du joueur ; sans stockage, il tient jusqu'au rechargement. */
export function rememberFold(id: string, open: boolean): void {
  all()[id] = open;
  try { localStorage.setItem(KEY, JSON.stringify(all())); } catch { /* stockage indisponible */ }
}

/** Ouvre une section depuis un lien placé ailleurs (la halle mène au formulaire des charrettes). */
export function openFold(id: string): void {
  rememberFold(id, true);
  window.dispatchEvent(new CustomEvent('kz-fold-open', { detail: id }));
}

/** Relit le stockage au prochain appel (tests). */
export function forgetFolds(): void { cache = undefined; }
