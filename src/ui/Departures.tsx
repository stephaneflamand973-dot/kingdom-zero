import { announcedDepartures, formatClock, localMerchantsNews, settlementIdOf, toDate, TRIP_DEPART_HOUR, TRIP_PLAN_HOUR, WEEKDAYS } from '../engine';
import { Section } from './Section';
import type { Game } from './useGame';

/** Tableau de l'auberge (story 012) : charrettes chargées le matin, convois de grain commandés le samedi. */
export function DeparturesBoard({ game }: { game: Game }) {
  const { state } = game;
  const p = state.characters[state.playerId];
  const sid = settlementIdOf(state, p.locationId);
  const list = announcedDepartures(state, sid);
  const news = localMerchantsNews(state, sid);
  const today = toDate(state.time).day;
  const when = (t: number) => {
    const d = toDate(t);
    const day = d.day === today ? 'aujourd’hui' : d.day === today + 1 ? 'demain' : WEEKDAYS[d.weekday].toLowerCase();
    return `${day} à ${formatClock(t)}`;
  };
  return (
    <Section id="auberge-departs" className="fold-sub departures" title="Départs annoncés" open={list.length > 0} hint={list.length ? String(list.length) : 'rien d’annoncé'}>
      {list.length === 0
        ? <p className="muted small">Rien d’annoncé pour l’instant. Les marchands chargent vers {TRIP_PLAN_HOUR} h et partent vers {TRIP_DEPART_HOUR} h ; les marchés commandent leur grain le samedi, pour un départ le lundi.</p>
        : <ul className="rel-list">
            {list.map(a => (
              <li key={a.id}><div className="rel-row-head"><b>{a.who}</b><span className="muted small">pour {a.toName} · {when(a.departTime)}</span></div>
                <div className="muted small">{a.cargo}</div></li>
            ))}
          </ul>}
      {news.map(n => <p key={n} className="small">{n}</p>)}
      <p className="muted small">Ce qui est annoncé part sans faute. Au départ, tu pourras proposer ton escorte, contre une solde.</p>
    </Section>
  );
}
