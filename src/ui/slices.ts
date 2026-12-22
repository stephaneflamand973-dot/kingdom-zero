// Un long calcul découpé en tranches (story 040) : l'écran reste vivant pendant que les jours passent.

/** Où en sont les jours qui passent : minutes vécues sur minutes demandées. */
export interface Progress { done: number; total: number }

/** Le compteur des jours, suivi par sa seule fenêtre : le reste de l'écran n'est pas redessiné à chaque tranche. */
export interface ProgressFeed { get: () => Progress; set: (p: Progress) => void; subscribe: (fn: () => void) => () => void }
export function progressFeed(): ProgressFeed {
  let cur: Progress = { done: 0, total: 1 };
  const listeners = new Set<() => void>();
  return {
    get: () => cur,
    set: p => { cur = p; listeners.forEach(fn => fn()); },
    subscribe: fn => { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}

export interface SliceRunner<R> {
  /** Arrête au prochain pas ; le résultat porte sur ce qui est fait. */
  stop: () => void;
  /** Termine tout de suite, sans rendre la main (la page se ferme). */
  finish: () => void;
  /** Vrai tant que le résultat n'est pas rendu. */
  running: () => boolean;
  /** Le résultat, une fois rendu. */
  result: () => R | undefined;
}

/** Durée d'une tranche : assez courte pour que l'animation et le bouton répondent, assez longue pour ne pas traîner. */
export const SLICE_MS = 40;

/**
 * Déroule `steps` par tranches de `SLICE_MS`, en rendant la main au navigateur entre deux.
 * `onDone` est appelé une seule fois, avec le résultat ; `onError` si le moteur lève une erreur.
 */
export function runInSlices<R>(steps: Generator<number, R, boolean | undefined>, opts: {
  onProgress: (done: number) => void; onDone: (r: R) => void; onError: (e: unknown) => void;
  now?: () => number; later?: (fn: () => void) => void;
}): SliceRunner<R> {
  const now = opts.now ?? (() => performance.now());
  const later = opts.later ?? (fn => { window.setTimeout(fn, 0); });
  let asked = false, over = false, value: R | undefined;
  const slice = (budget: number) => {
    if (over) return;
    const t = now();
    let done = 0;
    try {
      do {
        const r = steps.next(asked);
        if (r.done) { over = true; value = r.value; break; }
        done = r.value;
      } while (now() - t < budget);
    } catch (e) { over = true; opts.onError(e); return; }
    if (over) opts.onDone(value as R);
    else { opts.onProgress(done); later(() => slice(SLICE_MS)); }
  };
  later(() => slice(SLICE_MS));
  return {
    stop: () => { asked = true; },
    finish: () => { asked = true; slice(Infinity); },
    running: () => !over,
    result: () => value,
  };
}
