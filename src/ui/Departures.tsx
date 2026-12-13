import { announcedDepartures, formatClock, settlementIdOf, TRIP_DEPART_HOUR, TRIP_PLAN_HOUR } from '../engine';
import type { Game } from './useGame';

/** Tableau de l'auberge (story 012) : les charrettes chargées le matin, qui partiront dans la journée. */
export function DeparturesBoard({ game }: { game: Game }) {
  const { state } = game;
  const p = state.characters[state.playerId];
  const sid = settlementIdOf(state, p.locationId);
  const list = announcedDepartures(state, sid);
  return (
    <div className="biz departures">
      <div className="biz-head"><div><div className="biz-name">Départs annoncés</div><div className="biz-meta">Ce qu’on dit au comptoir</div></div></div>
      {list.length === 0
        ? <p className="muted small">Aucune charrette en chargement. Les marchands se décident vers {TRIP_PLAN_HOUR} h, chargent la matinée et partent vers {TRIP_DEPART_HOUR} h.</p>
        : <ul className="rel-list">
            {list.map(a => (
              <li key={a.caravanId}><div className="rel-row-head"><b>{a.merchant}</b><span className="muted small">pour {a.toName} · départ à {formatClock(a.departTime)}</span></div>
                <div className="muted small">{a.cargo}</div></li>
            ))}
          </ul>}
      <p className="muted small">Une charrette chargée part sans faute. Au départ, tu pourras proposer ton escorte au marchand, contre une solde.</p>
    </div>
  );
}
