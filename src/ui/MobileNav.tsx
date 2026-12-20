import { useEffect, useState } from 'react';

/**
 * Sur téléphone et tablette (une seule colonne), la page faisait 4 à 4,5 écrans de haut : les actions tombaient deux
 * écrans sous la carte, les onglets presque trois (mesure du 19/12/2026, story 025). Une barre fixe en bas de l'écran
 * montre une vue à la fois : le lieu (la carte et qui est là), le récit et les actions, ton personnage, le journal.
 * La carte seule laissait la moitié de l'écran vide : elle reste avec le lieu (playtest du 20/12/2026).
 */
export type MobilePane = 'lieu' | 'actions' | 'side';
export type MobileButton = 'lieu' | 'actions' | 'moi' | 'journal';

/** Largeur sous laquelle la page passe en une colonne (`styles.css`, « Adaptatif ») et la barre apparaît. */
export const NARROW_QUERY = '(max-width: 1180px)';

/** Vrai quand la page tient en une seule colonne ; suit les changements de taille et d'orientation. */
export function useNarrow(): boolean {
  const get = () => { try { return window.matchMedia(NARROW_QUERY).matches; } catch { return false; } };
  const [narrow, setNarrow] = useState(get);
  useEffect(() => {
    let mq: MediaQueryList;
    try { mq = window.matchMedia(NARROW_QUERY); } catch { return; }
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

const BUTTONS: { id: MobileButton; label: string; glyph: string }[] = [
  { id: 'lieu', label: 'Lieu', glyph: '🗺' },
  { id: 'actions', label: 'Actions', glyph: '⏳' },
  { id: 'moi', label: 'Moi', glyph: '👤' },
  { id: 'journal', label: 'Journal', glyph: '📜' },
];

/** La barre elle-même : quatre boutons, celui de la vue ouverte marqué ; `badge` compte les personnes présentes. */
export function MobileNav({ active, onPick, here }: { active: MobileButton; onPick: (b: MobileButton) => void; here: number }) {
  return (
    <nav className="mobile-nav" aria-label="Vues">
      {BUTTONS.map(b => (
        <button key={b.id} type="button" className={`mobile-nav-btn${active === b.id ? ' on' : ''}`} aria-current={active === b.id ? 'page' : undefined} onClick={() => onPick(b.id)}>
          <span className="mobile-nav-glyph" aria-hidden="true">{b.glyph}</span>
          <span className="mobile-nav-label">{b.label}</span>
          {b.id === 'lieu' && here > 0 && <span className="mobile-nav-badge" aria-label={`${here} personne${here > 1 ? 's' : ''} ici`}>{here}</span>}
        </button>
      ))}
    </nav>
  );
}
