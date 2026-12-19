import type { ReactNode } from 'react';
import { chooseAffair, insecables, type DecisionCard } from '../engine';
import type { Game } from './useGame';
import { useModal } from './a11y';

/** Un choix de carte : son libellé, et sur une seconde ligne ce qu'il coûte, ou pourquoi il est impossible. */
export interface SheetOption { id: string; label: string; detail?: string; disabled?: string }

/**
 * La carte de décision commune (story 014, puis 022 pour les chapitres) : par le bas sur téléphone, centrée sur
 * ordinateur ; une ligne de contexte, un titre, la situation, puis 2 ou 3 choix avec leur prix (fiche
 * design/gdd/quetes-en-cartes.md, règle 3). Échap fait comme « Plus tard », ou comme le seul choix d'un dénouement.
 */
export function DecisionSheet({ kicker, title, text, options, onChoose, onLater, extraClass, titleId }: {
  kicker: ReactNode; title: string; text: string; options: SheetOption[];
  onChoose: (id: string) => void; onLater?: () => void; extraClass?: string; titleId: string;
}) {
  const ending = !onLater && options.length === 1;
  const ref = useModal<HTMLDivElement>(onLater ?? (() => { if (ending) onChoose(options[0].id); }));
  return (
    <div className="modal-back sheet">
      <div ref={ref} className={`modal story affair${extraClass ? ` ${extraClass}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <p className="story-kicker">{kicker}</p>
        <h2 id={titleId}>{title}</h2>
        <p className="affair-text">{insecables(text)}</p>
        <div className="story-choices">
          {options.map((o, i) => (
            <button key={o.id} className="btn affair-choice" disabled={!!o.disabled} data-autofocus={i === 0 ? true : undefined}
              onClick={() => onChoose(o.id)}>
              <span className="affair-label">{insecables(o.label)}</span>
              {(o.disabled || o.detail) && <span className="affair-detail">{insecables(o.disabled ?? o.detail ?? '')}</span>}
            </button>
          ))}
        </div>
        {onLater && <button className="btn ghost sm" onClick={onLater}>Plus tard</button>}
      </div>
    </div>
  );
}

/**
 * Une carte d'affaire (story 014, fiche design/gdd/quetes-en-cartes.md) : la situation en quelques phrases,
 * puis 2 ou 3 choix, chacun avec ce qu'il coûte. « Plus tard » (ou Échap) la met de côté sans arrêter le délai :
 * elle se rouvre depuis Journal → Affaires.
 */
export function AffairCard({ game, card, onLater }: { game: Game; card: DecisionCard; onLater: () => void }) {
  const { act } = game;
  const ending = card.options.length === 1 && card.options[0].id === 'lu';
  return (
    <DecisionSheet kicker={card.kicker} title={card.title} text={card.text} options={card.options} titleId="affair-title"
      onChoose={id => act(s => chooseAffair(s, card.affairId, id))} onLater={ending ? undefined : onLater} />
  );
}
