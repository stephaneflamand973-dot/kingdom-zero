// Mercenaires de passage (décision de Stéphane, playtest du 5 décembre) : à l'auberge, carte du lieu et onglet Pouvoir.
import { hireSellsword, moveTo, MERC_BOUNTY, RETINUE_PAY, retinue, retinueCap, sellswordInn, sellswordsAt, settlementIdOf } from '../engine';
import type { Game } from './useGame';

import { aLieu } from '../engine';
export function Sellswords({ game, card }: { game: Game; card?: boolean }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const sid = settlementIdOf(state, p.locationId);
  const inn = sellswordInn(state, sid);
  if (!inn) return null;
  const offers = sellswordsAt(state, sid);
  const here = p.locationId === inn.locationId;
  const full = retinue(state, p).length >= retinueCap(p, state);
  const over = !!state.gameOver;
  const body = (<>
    {offers.length === 0
      ? <p className="muted small">Aucun mercenaire de passage {aLieu(inn.name)} cette semaine : il en passe d’autres chaque lundi.</p>
      : <ul className="rel-list">
          {offers.map(o => (
            <li key={o.key}><div className="rel-row-head"><b>{o.firstName} {o.lastName}</b><span className="muted small">{o.age} ans · combat {o.combat} · force {o.force}</span>
              {here
                ? <button className="btn sm" disabled={over || full || p.money < MERC_BOUNTY + RETINUE_PAY} title={full ? 'Ton escorte est au complet.' : `${MERC_BOUNTY} d de prime, puis ${RETINUE_PAY} d par jour`}
                    onClick={() => act(s => hireSellsword(s, o.key))}>Engager ({MERC_BOUNTY} d)</button>
                : <button className="btn sm ghost" disabled={over} onClick={() => act(s => moveTo(s, inn.locationId))}>Y aller</button>}
            </div></li>
          ))}
        </ul>}
    <p className="muted small">Des lames à louer, de passage dans la région : plus aguerries que les gens du lieu, plus chères à engager ({MERC_BOUNTY} d de prime, puis {RETINUE_PAY} d par jour). Congédiées ou sans solde, elles reprennent la route.</p>
  </>);
  if (card) return (
    <div className="biz">
      <div className="biz-head"><div><div className="biz-name">Mercenaires de passage</div><div className="biz-meta">Logés {aLieu(inn.name)}</div></div></div>
      {body}
    </div>
  );
  return (<><p className="small">Mercenaires de passage, {aLieu(inn.name)} :</p>{body}</>);
}
