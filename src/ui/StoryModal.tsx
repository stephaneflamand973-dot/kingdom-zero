import { chooseStory, openChapter } from '../engine';
import type { Game } from './useGame';
import { DecisionSheet } from './AffairCard';

/**
 * Un chapitre de l'histoire du joueur (story 008) sur la carte des affaires (story 022) : le récit en quelques
 * phrases et ses choix, chacun avec ce qu'il coûte. « Plus tard » (ou Échap) le met de côté : il reste à lire dans
 * Journal → Ton histoire.
 */
export function StoryModal({ game, onLater }: { game: Game; onLater: () => void }) {
  const { state, act } = game;
  const ch = openChapter(state);
  if (!ch) return null;
  return (
    <DecisionSheet kicker={`Ton histoire · chapitre ${ch.chapter + 1} sur 4`} title={ch.title} text={ch.text} options={ch.options}
      titleId="story-title" extraClass="chapter" onChoose={id => act(s => chooseStory(s, id))} onLater={onLater} />
  );
}
