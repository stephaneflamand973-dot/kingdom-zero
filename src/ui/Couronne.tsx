// Story 038 : la couronne. Le panneau de l'onglet Pouvoir (roi, élection, pronostic, soutien, décrets, baillis) et la
// campagne auprès d'un seigneur électeur, dans son dialogue (plaider, offrir de l'argent).
import { useState } from 'react';
import {
  appointBailli, appointRefusal, bribeRefusal, buyVote, canvass, canvassRefusal, COURONNE, crownView, DAYS_PER_YEAR, DECREES,
  decreeRefusal, electorHouses, fullName, issueDecree, playerIsKing, preference, reignLabel, settlementIdOf,
  supportCandidate, supportRefusal, voteOf,
} from '../engine';
import { aLieu, bailliMot, leLieu } from '../engine';
import type { Game } from './useGame';

/** « 1 an et 3 semaines », « 5 semaines », « 4 jours ». */
function delay(days: number): string {
  const y = Math.floor(days / DAYS_PER_YEAR), w = Math.floor((days % DAYS_PER_YEAR) / 7);
  if (y === 0 && w === 0) return days <= 0 ? 'ce lundi' : `${days} jour${days > 1 ? 's' : ''}`;
  return [y ? `${y} an${y > 1 ? 's' : ''}` : '', w ? `${w} semaine${w > 1 ? 's' : ''}` : ''].filter(Boolean).join(' et ');
}

/** Le panneau de la couronne (onglet Pouvoir). */
export function Couronne({ game }: { game: Game }) {
  const { state, act } = game;
  const v = crownView(state);
  if (!v) return null;
  const p = state.characters[state.playerId];
  const king = playerIsKing(state);
  const sire = (c?: { sex: 'M' | 'F' }) => c?.sex === 'F' ? 'la reine' : 'le roi';
  return (
    <div className="couronne">
      <h4>La couronne</h4>
      <p className="small">
        {v.interregnum
          ? <>Le trône est vacant. Les électeurs votent dans <b>{delay(v.daysToElection)}</b>.</>
          : <>{king ? 'Tu règnes' : <>Règne : <b>{fullName(v.king!)}</b>, {v.house?.name}</>}. Prochaine élection dans <b>{delay(v.daysToElection)}</b>.</>}
        {v.peaceDays > 0 && <> Paix {v.king?.sex === 'F' ? 'de la reine' : 'du roi'} : encore {v.peaceDays} jours.</>}
      </p>
      <p className="muted small">Les seigneurs des {v.electors.length} maisons qui tiennent une terre élisent le roi ; nul ne vote pour sa propre maison. Chacun pèse l’estime entre maisons, son estime pour le seigneur candidat, les terres du candidat ({COURONNE.landWeight} par terre) et l’argent reçu. Soutiens une maison : si elle l’emporte, son seigneur te fait {bailliMot(p)} de ta localité ({COURONNE.bailliPay} d par semaine, la grogne apaisée). Va voir les électeurs pour plaider sa cause ou acheter leur voix.</p>
      <ul className="rel-list">
        {v.candidates.map(c => {
          const why = supportRefusal(state, c.house.id);
          const mine = v.supportId === c.house.id;
          const own = c.lord.id === p.id;
          return (
            <li key={c.house.id}>
              <div className="rel-row-head"><b>{c.house.name}</b><span className={v.leader?.id === c.house.id ? 'ok' : 'muted'}>{c.votes} voix{v.leader?.id === c.house.id ? ' · en tête' : ''}</span></div>
              <div className="small">{own ? 'Toi' : `${c.lord.sex === 'F' ? 'Dame' : 'Sire'} ${fullName(c.lord)}`} · {c.lands} terre{c.lands > 1 ? 's' : ''}</div>
              <button className={`btn sm${mine ? '' : ' ghost'}`} disabled={mine || !!why} title={why} onClick={() => act(s => supportCandidate(s, c.house.id))}>
                {mine ? (own ? 'Tu brigues la couronne' : 'Ton choix') : own ? 'Briguer la couronne' : 'Soutenir'}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="small">Si l’on votait aujourd’hui :</p>
      <ul className="rel-list">
        {v.electors.map(e => (
          <li key={e.house.id}><div className="rel-row-head"><b>{e.lord.id === p.id ? 'Toi' : fullName(e.lord)}</b>
            <span className="muted small">{e.vote ? `pour ${leLieu(e.vote.name)}` : e.lord.id === p.id ? 'aucune voix (soutiens une autre maison pour voter)' : 'aucune voix'}{e.bribed ? ` · a reçu ${e.bribed} d de toi` : ''}</span></div>
            <div className="muted small">{e.house.name} · {state.locations[e.lord.locationId]?.name ?? '?'}</div></li>
        ))}
      </ul>
      {v.baillis.length > 0 && <p className="small">Baillis : {v.baillis.map(b => `${b.bailli.id === p.id ? 'toi' : fullName(b.bailli)} à ${b.settlement.name}`).join(' · ')}</p>}
      {king && <Decrees game={game} />}
      {king && <Appoint game={game} />}
      {v.reigns.length > 1 && <p className="muted small">Règnes : {v.reigns.map(r => reignLabel(state, r)).join(' · ')}</p>}
      {!king && !v.interregnum && <p className="muted small">Quand {sire(v.king)} meurt ou perd sa maison, le trône reste vacant {COURONNE.interregnumDays / 7} semaines, puis les électeurs votent.</p>}
    </div>
  );
}

/** Les décrets du roi joueur. */
function Decrees({ game }: { game: Game }) {
  const { state, act } = game;
  const why = decreeRefusal(state);
  const reine = state.characters[state.playerId].sex === 'F';
  return (<>
    <p className="small"><b>Tes décrets</b> — {why ?? 'un par saison, au choix'}</p>
    <div className="talk-grid">
      {DECREES.map(d => <button key={d.id} className="btn ghost" disabled={!!why} title={why} onClick={() => act(s => issueDecree(s, d.id))}>{reine ? d.label.replace('du roi', 'de la reine') : d.label}<small>{d.hint}</small></button>)}
    </div>
  </>);
}

/** Le roi joueur nomme un bailli dans une localité. */
function Appoint({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const [sid, setSid] = useState(settlementIdOf(state, p.homeId) ?? state.settlementOrder[0]);
  const people = state.characterOrder.map(id => state.characters[id])
    .filter(c => c.alive && c.age >= 16 && (c.isPlayer || settlementIdOf(state, c.homeId) === sid))
    .sort((a, b) => (b.isPlayer ? 1 : 0) - (a.isPlayer ? 1 : 0) || (b.relations[p.id]?.affinity ?? 0) - (a.relations[p.id]?.affinity ?? 0))
    .slice(0, 8);
  const [cid, setCid] = useState('');
  const chosen = people.find(c => c.id === cid) ?? people[0];
  const why = chosen ? appointRefusal(state, sid, chosen.id) : 'Personne.';
  return (<>
    <p className="small"><b>Nommer un bailli</b> — {COURONNE.bailliPay} d par semaine sur ton trésor ; il t’en est reconnaissant, la grogne baisse.</p>
    <div className="talk-grid">
      <select value={sid} onChange={e => { setSid(e.target.value); setCid(''); }}>
        {state.settlementOrder.map(id => <option key={id} value={id}>{state.settlements[id].name}</option>)}
      </select>
      <select value={chosen?.id ?? ''} onChange={e => setCid(e.target.value)}>
        {people.map(c => <option key={c.id} value={c.id}>{c.isPlayer ? 'Toi' : `${fullName(c)} (${c.relations[p.id]?.affinity ?? 0})`}</option>)}
      </select>
      <button className="btn" disabled={!!why} title={why} onClick={() => chosen && act(s => appointBailli(s, sid, chosen.id))}>Nommer<small>{why ?? `${bailliMot(chosen)} de ${state.settlements[sid].name}`}</small></button>
    </div>
  </>);
}

/** Dans le dialogue d'un seigneur électeur : son vote, plaider, offrir de l'argent. */
export function CrownCampaign({ game, lordId, run }: { game: Game; lordId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const crown = state.crown;
  if (!crown) return null;
  const voter = electorHouses(state).find(h => h.leaderId === lordId);
  if (!voter || lordId === state.playerId) return null;
  const lord = state.characters[lordId];
  const vote = voteOf(state, voter);
  const cand = crown.supportId ? state.orgs[crown.supportId] : undefined;
  const cwhy = canvassRefusal(state, lordId);
  const gap = cand && vote && vote.id !== cand.id ? Math.ceil(preference(state, voter, vote) - preference(state, voter, cand)) : 0;
  return (<>
    <h3 className="dialog-sub">L’élection du roi</h3>
    <p className="muted small">{lord.firstName} est {lord.sex === 'F' ? 'électrice' : 'électeur'} : {vote ? <>sa voix irait aujourd’hui {aLieu(vote.name).replace(vote.name, '')}<b>{vote.name}</b></> : 'pas de voix'}.
      {cand && vote?.id === cand.id && ' C’est la maison que tu soutiens.'}
      {cand && gap > 0 && <> Il manque environ {gap} points d’estime, ou {gap * COURONNE.bribeDivisor} d, pour {leLieu(cand.name)}.</>}
      {!cand && ' Choisis la maison que tu soutiens dans Pouvoir → La couronne.'}</p>
    {cand && cand.id !== voter.id && (
      <div className="talk-grid">
        <button className="btn ghost" disabled={!!cwhy} title={cwhy} onClick={() => run(s => canvass(s, lordId))}>Plaider pour {leLieu(cand.name)}<small>{cwhy ?? `1 h · +${COURONNE.canvassBase + Math.floor(state.characters[state.playerId].skills.diplomatie / 10)} d’estime pour ${state.characters[cand.leaderId ?? '']?.sex === 'F' ? 'sa dame' : 'son seigneur'}`}</small></button>
        {COURONNE.bribeAmounts.map(a => { const why = bribeRefusal(state, lordId, a); return <button key={a} className="btn ghost" disabled={!!why} title={why} onClick={() => run(s => buyVote(s, lordId, a))}>Offrir {a} d<small>{why ?? (lord.sex === 'F' ? 'une honnête femme refuse et s’en offense' : 'un honnête homme refuse et s’en offense')}</small></button>; })}
      </div>
    )}
  </>);
}
