import { chooseAffair, type DecisionCard } from '../engine';
import type { Game } from './useGame';
import { useModal } from './a11y';

/**
 * Une carte de décision (story 014, fiche design/gdd/quetes-en-cartes.md) : la situation en quelques phrases,
 * puis 2 ou 3 choix, chacun avec ce qu'il coûte. « Plus tard » (ou Échap) la met de côté sans arrêter le délai :
 * elle se rouvre depuis Journal → Affaires.
 */
export function AffairCard({ game, card, onLater }: { game: Game; card: DecisionCard; onLater: () => void }) {
  const { act } = game;
  const ending = card.options.length === 1 && card.options[0].id === 'lu';
  const ref = useModal<HTMLDivElement>(ending ? () => act(s => chooseAffair(s, card.affairId, 'lu')) : onLater);
  return (
    <div className="modal-back sheet">
      <div ref={ref} className="modal story affair" role="dialog" aria-modal="true" aria-labelledby="affair-title">
        <p className="story-kicker">{card.kicker}</p>
        <h2 id="affair-title">{card.title}</h2>
        <p className="affair-text">{card.text}</p>
        <div className="story-choices">
          {card.options.map((o, i) => (
            <button key={o.id} className="btn affair-choice" disabled={!!o.disabled} data-autofocus={i === 0 ? true : undefined}
              onClick={() => act(s => chooseAffair(s, card.affairId, o.id))}>
              <span className="affair-label">{o.label}</span>
              {(o.disabled || o.detail) && <span className="affair-detail">{o.disabled ?? o.detail}</span>}
            </button>
          ))}
        </div>
        {!ending && <button className="btn ghost sm" onClick={onLater}>Plus tard</button>}
      </div>
    </div>
  );
}
