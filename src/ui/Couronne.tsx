// Story 038 : la couronne. Le panneau de l'onglet Pouvoir (roi, élection, pronostic, soutien, décrets, baillis) et la
// campagne auprès d'un seigneur électeur, dans son dialogue (plaider, offrir de l'argent).
import { useState } from 'react';
import {
  appointBailli, appointRefusal, bribeRefusal, buyVote, canvass, canvassRefusal, COURONNE, crownView, DAYS_PER_YEAR, DECREES,
  decreeRefusal, electorHouses, fullName, issueDecree, playerIsKing, preference, reignLabel, settlementIdOf,
  supportCandidate, supportRefusal, voteOf,
} from '../engine';
import { aLieu, bailliMot, leLieu } from '../engine';
import { activePlot, plotCard, plotView, rallyChance, rallyLord, rallyRefusal, schemeRefusal, setPlotLater, startPlot } from '../engine';
import { Aide, Section } from './Section';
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
    <Section id="pouvoir-couronne" className="couronne" title="La couronne" open={king || v.interregnum || v.daysToElection <= 28 || !!v.supportId} alert={v.interregnum || v.daysToElection <= 7}
      hint={v.interregnum ? `trône vacant, vote dans ${delay(v.daysToElection)}` : king ? 'tu règnes' : v.king ? fullName(v.king) : ''}>
      <p className="small">
        {v.interregnum
          ? <>Le trône est vacant. Les électeurs votent dans <b>{delay(v.daysToElection)}</b>.</>
          : <>{king ? 'Tu règnes' : <>Règne : <b>{fullName(v.king!)}</b>, {v.house?.name}</>}. Prochaine élection dans <b>{delay(v.daysToElection)}</b>.</>}
        {v.peaceDays > 0 && <> Paix {v.king?.sex === 'F' ? 'de la reine' : 'du roi'} : encore {v.peaceDays} jours.</>}
      </p>
      {!plotView(state) && <Plot game={game} />}
      <Aide>Les seigneurs des {v.electors.length} maisons qui tiennent une terre élisent le roi ; nul ne vote pour sa propre maison. Chacun pèse l’estime entre maisons, son estime pour le seigneur candidat, les terres du candidat ({COURONNE.landWeight} par terre) et l’argent reçu. Soutiens une maison : si elle l’emporte, son seigneur te fait {bailliMot(p)} de ta localité ({COURONNE.bailliPay} d par semaine, la grogne apaisée). Va voir les électeurs pour plaider sa cause ou acheter leur voix.</Aide>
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
      <Section id="couronne-votes" className="fold-sub" title="Si l’on votait aujourd’hui" open={v.interregnum || v.daysToElection <= 28 || !!v.supportId} hint={`${v.electors.length} électeurs`}>
      <ul className="rel-list">
        {v.electors.map(e => (
          <li key={e.house.id}><div className="rel-row-head"><b>{e.lord.id === p.id ? 'Toi' : fullName(e.lord)}</b>
            <span className="muted small">{e.vote ? `pour ${leLieu(e.vote.name)}` : e.lord.id === p.id ? 'aucune voix (soutiens une autre maison pour voter)' : 'aucune voix'}{e.bribed ? ` · a reçu ${e.bribed} d de toi` : ''}</span></div>
            <div className="muted small">{e.house.name} · {state.locations[e.lord.locationId]?.name ?? '?'}</div></li>
        ))}
      </ul>
      </Section>
      {v.baillis.length > 0 && <p className="small">Baillis : {v.baillis.map(b => `${b.bailli.id === p.id ? 'toi' : fullName(b.bailli)} à ${b.settlement.name}`).join(' · ')}</p>}
      {king && <Decrees game={game} />}
      {king && <Appoint game={game} />}
      {v.reigns.length > 1 && <p className="muted small">Règnes : {v.reigns.map(r => reignLabel(state, r)).join(' · ')}</p>}
      {!king && !v.interregnum && <p className="muted small">Quand {sire(v.king)} meurt ou perd sa maison, le trône reste vacant {COURONNE.interregnumDays / 7} semaines, puis les électeurs votent.</p>}
    </Section>
  );
}

/** Story 039 : le complot en cours, s'il regarde le joueur (en tête de Pouvoir), ou le bouton pour en ourdir un. */
export function Plot({ game }: { game: Game }) {
  const { state, act } = game;
  const v = plotView(state);
  const why = schemeRefusal(state);
  const leads = electorHouses(state).some(h => h.leaderId === state.playerId);
  if (!v) {
    if (!leads || playerIsKing(state) || !state.crown?.kingId) return null;
    return (
      <div className="plot-box">
        <p className="small"><b>Prendre la couronne</b> sans attendre l’élection : six semaines pour rassembler des alliés, puis le coup de force. Si tu échoues, ta tête est mise à prix.</p>
        <button className="btn sm" disabled={!!why} title={why} onClick={() => act(s => startPlot(s))}>Ourdir un complot</button>
        {why && <p className="muted small">{why}</p>}
      </div>
    );
  }
  const mine = !!v.plot.role;
  const chief = state.characters[v.plot.leaderId];
  const a = mine ? v.odds.plot : v.odds.crown, b = mine ? v.odds.crown : v.odds.plot;
  const chance = Math.round((mine ? v.odds.chance : 1 - v.odds.chance) * 100);
  return (
    <div className="plot-box">
      <p className="small"><b>{v.plot.role === 'chef' ? 'Ton complot' : mine ? `Le complot de ${v.members[0].name.replace(/^Maison /, 'la Maison ')}` : 'On complote contre toi'}</b>
        {v.full && <> · {v.daysLeft <= 7 ? 'le coup est pour lundi' : `le coup est dans ${v.daysLeft} jours`}</>}</p>
      {v.full ? <>
        <p className="small">Conjurés : {v.members.map(h => h.leaderId === state.playerId ? 'toi' : `${fullName(state.characters[h.leaderId!])} (${h.name})`).join(', ')}.
          {v.loyal.length > 0 && <> Pour {mine ? 'le trône' : 'toi'} : {v.loyal.map(h => h.name).join(', ')}.</>}</p>
        <div className="plot-bar" role="img" aria-label={`Tes chances : ${chance} %`}><span style={{ width: `${Math.round(a / (a + b || 1) * 100)}%` }} /></div>
        <p className="small">{mine ? 'Vous' : 'Toi'} <b>{a}</b> · {mine ? (state.characters[v.plot.kingId]?.sex === 'F' ? 'la reine' : 'le roi') : chief?.firstName} <b>{b}</b> · environ <b>{chance} %</b> de chances pour {mine ? 'vous' : 'toi'}.</p>
        {mine && <p className="muted small">Pour gagner un seigneur, va lui parler seul à seul : c’est plus sûr qu’un émissaire.</p>}
      </> : <p className="muted small">Personne ne veut dire de nom. Fais parler les gens, ou suis toi-même un seigneur dont tu te méfies.</p>}
      {v.plot.later && plotCard(state) && <button className="btn sm" onClick={() => act(s => { setPlotLater(s, false); return { ok: true, message: '', minutes: 0 }; })}>Reprendre la carte</button>}
    </div>
  );
}

/** Story 039 : dans le dialogue d'un seigneur, le gagner au complot. */
export function PlotTalk({ game, lordId, run }: { game: Game; lordId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const plot = activePlot(state);
  const h = electorHouses(state).find(x => x.leaderId === lordId);
  if (!plot?.role || !h || h.id === state.crown?.houseId || lordId === state.playerId || plot.members[0] === h.id) return null;
  const why = rallyRefusal(state, lordId);
  return (<>
    <h3 className="dialog-sub">Le complot</h3>
    <div className="talk-grid"><button className="btn" disabled={!!why} title={why} onClick={() => run(s => rallyLord(s, lordId))}>{state.characters[lordId].sex === 'F' ? 'La' : 'Le'} mettre dans le secret<small>{why ?? `1 h · ${Math.round(rallyChance(state, plot, h, true) * 100)} % de chances · un refus peut délier les langues`}</small></button></div>
  </>);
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
  return (<Section id="couronne-bailli" className="fold-sub" title="Nommer un bailli" hint={`${COURONNE.bailliPay} d par semaine`}>
    <p className="muted small">{COURONNE.bailliPay} d par semaine sur ton trésor ; il t’en est reconnaissant, la grogne baisse.</p>
    <div className="talk-grid">
      <select value={sid} onChange={e => { setSid(e.target.value); setCid(''); }}>
        {state.settlementOrder.map(id => <option key={id} value={id}>{state.settlements[id].name}</option>)}
      </select>
      <select value={chosen?.id ?? ''} onChange={e => setCid(e.target.value)}>
        {people.map(c => <option key={c.id} value={c.id}>{c.isPlayer ? 'Toi' : `${fullName(c)} (${c.relations[p.id]?.affinity ?? 0})`}</option>)}
      </select>
      <button className="btn" disabled={!!why} title={why} onClick={() => chosen && act(s => appointBailli(s, sid, chosen.id))}>Nommer<small>{why ?? `${bailliMot(chosen)} de ${state.settlements[sid].name}`}</small></button>
    </div>
  </Section>);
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
  return (<Section id="parler-election" title="L’élection du roi" open={!!cand && cand.id !== voter.id} hint={vote ? `voterait ${leLieu(vote.name)}` : 'pas de voix'}>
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
  </Section>);
}
