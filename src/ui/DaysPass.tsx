// Les jours passent (story 040) : un compteur pendant « Vivre une semaine » ou « une saison », et un bouton pour s'arrêter.
import { useSyncExternalStore } from 'react';
import { useModal } from './a11y';
import type { Game } from './useGame';

export function DaysPass({ game }: { game: Game }) {
  const { done, total } = useSyncExternalStore(game.progress.subscribe, game.progress.get);
  const ref = useModal<HTMLDivElement>(game.stopLiving);
  const day = Math.min(Math.floor(done / 1440) + 1, total / 1440);
  return (
    <div className="modal-back days-pass">
      <div ref={ref} className="days-box" role="dialog" aria-modal="true" aria-label="Les jours passent">
        <span className="days-glass" aria-hidden="true">⏳</span>
        <p><b>Les jours passent…</b><br /><span className="muted">jour {day} sur {total / 1440}</span></p>
        <div className="days-bar" role="progressbar" aria-label="Jours vécus" aria-valuemin={0} aria-valuemax={total / 1440} aria-valuenow={day}><i style={{ transform: `scaleX(${done / total})` }} /></div>
        <button className="btn sm ghost" onClick={game.stopLiving}>S’arrêter là</button>
      </div>
    </div>
  );
}
