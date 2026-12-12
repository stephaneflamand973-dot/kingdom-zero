import { chooseStory, openChapter } from '../engine';
import type { Game } from './useGame';
import { useModal } from './a11y';

/**
 * Un chapitre de l'histoire du joueur (story 008) : le récit en quelques phrases et ses choix en boutons.
 * « Plus tard » (ou Échap) le met de côté : il reste à lire dans Journal → Ton histoire.
 */
export function StoryModal({ game, onLater }: { game: Game; onLater: () => void }) {
  const { state, act } = game;
  const ref = useModal<HTMLDivElement>(onLater);
  const ch = openChapter(state);
  if (!ch) return null;
  return (
    <div className="modal-back">
      <div ref={ref} className="modal story" role="dialog" aria-modal="true" aria-labelledby="story-title">
        <p className="story-kicker">Ton histoire · chapitre {ch.chapter + 1} sur 4</p>
        <h2 id="story-title">{ch.title}</h2>
        <p className="story-text">{ch.text}</p>
        <div className="story-choices">
          {ch.options.map((o, i) => (
            <button key={o.id} className="btn" disabled={!!o.disabled} title={o.disabled} data-autofocus={i === 0 ? true : undefined}
              onClick={() => act(s => chooseStory(s, o.id))}>
              {o.label}{o.disabled && <span className="small muted"> — {o.disabled}</span>}
            </button>
          ))}
        </div>
        <button className="btn ghost sm" onClick={onLater}>Plus tard</button>
      </div>
    </div>
  );
}
