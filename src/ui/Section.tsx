// Section repliable (story 040) : un titre, l'essentiel en une ligne, et le détail quand on l'ouvre.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { rememberFold, savedFold } from './folds';

/**
 * `hint` dit l'essentiel sans ouvrir ; `alert` le met en rouge quand quelque chose attend le joueur. `open` est l'état
 * de départ : ce qui compte maintenant s'ouvre de soi-même. Le choix du joueur est retenu et passe avant.
 * Le contenu d'une section fermée n'est pas construit.
 */
export function Section({ id, title, hint, alert = false, open = false, className = '', children }: {
  id: string; title: ReactNode; hint?: ReactNode; alert?: boolean; open?: boolean; className?: string; children: ReactNode;
}) {
  const [choice, setChoice] = useState(() => savedFold(id));
  // une section qui s'est ouverte d'elle-même ne se referme pas sous le doigt quand sa raison disparaît (dette soldée…)
  const opened = useRef(open);
  if (open) opened.current = true;
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail === id) setChoice(true); };
    window.addEventListener('kz-fold-open', on);
    return () => window.removeEventListener('kz-fold-open', on);
  }, [id]);
  const shown = choice ?? opened.current;
  const toggle = () => { rememberFold(id, !shown); setChoice(!shown); };
  return (
    <details className={`fold ${className}`} open={shown} id={`fold-${id}`}>
      <summary onClick={e => { e.preventDefault(); toggle(); }}>
        <span className="fold-title" role="heading" aria-level={4}>{title}</span>
        {hint !== undefined && hint !== '' && <span className={`fold-hint${alert ? ' ko' : ''}`}>{hint}</span>}
      </summary>
      {shown && <div className="fold-body">{children}</div>}
    </details>
  );
}

/** Une explication longue, rangée derrière « Comment ça marche ? ». */
export function Aide({ children }: { children: ReactNode }) {
  return <details className="aide"><summary>Comment ça marche ?</summary><p className="muted small">{children}</p></details>;
}

/**
 * Une vue cachée garde son dernier rendu et n'est pas recalculée ; elle se met à jour en revenant à l'écran.
 * Sur téléphone, trois vues étaient recalculées à chaque geste pour une seule visible.
 */
export function Asleep({ awake, children }: { awake: boolean; children: ReactNode }) {
  const last = useRef<ReactNode>(null);
  if (awake) last.current = children;
  return <>{last.current}</>;
}
