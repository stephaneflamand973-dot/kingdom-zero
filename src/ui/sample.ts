// ─────────────────────────────────────────────────────────────
// Claude dans la page (story 026) : la capacité `sample` de la page publiée sur claude.ai. Hors de claude.ai, ou
// si le joueur refuse, la fonction reste absente et « Parler librement » ne s'affiche pas.
// Chaque appel passe par le compte Claude du joueur ; le premier demande son accord.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';

/** Une réplique envoyée à Claude. */
export interface SampleMessage { role: 'user' | 'assistant'; content: string }
/** Les options utilisées par le jeu (sous-ensemble de la capacité). */
export interface SampleOptions { onText?: (u: { text: string; delta: string }) => void; signal?: AbortSignal; modelTier?: 'default' | 'complex' | 'quick'; cache?: boolean }
/** La fonction `sample` de la page. */
export type SampleFn = (input: string | SampleMessage[], options?: SampleOptions) => Promise<{ text: string; truncated: boolean }>;
/** L'échec d'un appel, tel que la capacité le rejette. */
export interface SampleError { code: string; message?: string; text?: string }

/** Codes après lesquels la fonction est cachée pour toute la visite (refus, compte sans Claude…). */
const FOR_GOOD = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

let fn: SampleFn | null = null;
let off = false;
let started = false;
const listeners = new Set<() => void>();
const notify = (): void => { for (const l of listeners) l(); };

function start(): void {
  if (started) return;
  started = true;
  const claude = (globalThis as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (!claude?.use) return;
  claude.use('sample').then(s => { fn = (s as SampleFn | null) ?? null; notify(); }, () => { /* absente : rien à montrer */ });
}

/** La fonction `sample`, ou null quand Claude n'est pas disponible dans cette page. */
export function useSample(): SampleFn | null {
  const [, tick] = useState(0);
  useEffect(() => { start(); const l = (): void => tick(t => t + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return off ? null : fn;
}

/** Après un refus définitif, cache la fonction pour le reste de la visite. Renvoie vrai si c'est le cas. */
export function retireSampleIf(e: SampleError): boolean {
  if (!FOR_GOOD.has(e.code)) return false;
  off = true;
  notify();
  return true;
}

/** Ce qu'on dit au joueur quand un échange échoue (le refus définitif cache la zone : pas de message). */
export function sampleErrorText(e: SampleError, name: string): string {
  switch (e.code) {
    case 'cancelled': return '';
    case 'rate_limited': return 'Trop de paroles d’un coup : laisse passer un moment avant de reprendre.';
    case 'session_expired': return 'Ta session claude.ai a expiré : reconnecte-toi pour continuer.';
    case 'refused': return `${name} ne veut pas parler de ça. Dis-le autrement.`;
    case 'empty_completion': return `${name} reste sans voix. Dis-le autrement.`;
    case 'prompt_too_large': return 'La conversation est trop longue : ferme la fenêtre et reprends-la.';
    default: return 'La conversation a été interrompue. Réessaie.';
  }
}
