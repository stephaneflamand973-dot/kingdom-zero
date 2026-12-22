import { useState } from 'react';
import { activeIncidents, carryCapacity, formatClock, formatDate, INCIDENT_EFFECTS, INCIDENT_NAMES, moodOf, localReputation, reputationLabel, SEASONS, settlementIdOf, settlementOf, toDate, weightOf, type GameState } from '../engine';
import { Coin, SunMoon } from './icons';

function Gauge({ label, value, color, invert = false }: { label: string; value: number; color: string; invert?: boolean }) {
  const v = Math.round(value);
  const danger = invert ? v >= 75 : v <= 25;
  return (
    <div className={`gauge ${danger ? 'danger' : ''}`} title={`${label} : ${v}/100`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
      <span className="gauge-label">{label}</span>
      <div className="gauge-track"><div className="gauge-fill" style={{ width: `${v}%`, background: color }} /></div>
      <span className="gauge-val">{v}</span>
    </div>
  );
}

const INCIDENT_ICON: Record<string, string> = { secheresse: '☀', recolte: '🌾', grand_froid: '❄', epidemie: '☠', incendie: '🔥', foire: '⚑' };

export function TopBar({ state, onMenu, onHelp, soundOn, onSound, onSave }: { state: GameState; onMenu: () => void; onHelp: () => void; soundOn: boolean; onSound: () => void; onSave?: () => void }) {
  const p = state.characters[state.playerId];
  const d = toDate(state.time);
  const here = settlementIdOf(state, p.locationId);
  // story 005 : la réputation de la localité où l'on se trouve (sur la route : celle de son foyer)
  const repSid = state.settlements[here] ? here : settlementIdOf(state, p.homeId);
  const rep = localReputation(state, p.id, repSid);
  const [openIncident, setOpenIncident] = useState<string | null>(null);
  const incidents = activeIncidents(state, state.settlements[here] ? here : settlementIdOf(state, p.homeId));
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">♜</span>
        <div><div className="brand-name">Kingdom Zero</div><div className="brand-sub">Pays de Valcendre · an {d.year}</div></div>
      </div>
      <div className="tb-block time">
        <SunMoon hour={d.hour} />
        <div><div className="tb-strong">{formatClock(state.time)}</div><div className="tb-sub">{formatDate(state.time)}</div></div>
        <span className={`season s${d.season}`}>{SEASONS[d.season]}</span>
      </div>
      <div className="tb-block place"><div>
        <div className="tb-sub">{settlementOf(state, p.locationId).name}
          {incidents.slice(0, 2).map(i => <button type="button" key={i.id} className={`incident-badge ${i.kind}`} aria-expanded={openIncident === i.id} title={`${INCIDENT_NAMES[i.kind]} : ${INCIDENT_EFFECTS[i.kind]}`} onClick={() => setOpenIncident(openIncident === i.id ? null : i.id)}><span aria-hidden="true">{INCIDENT_ICON[i.kind]}</span> {INCIDENT_NAMES[i.kind]}</button>)}
          {/* playtest C106 : au clic (et au toucher sur mobile), l'effet s'affiche ; le survol seul ne suffisait pas */}
          {incidents.filter(i => i.id === openIncident).map(i => <span key={i.id} className="incident-pop" role="status" onClick={() => setOpenIncident(null)}>{INCIDENT_NAMES[i.kind]} : {INCIDENT_EFFECTS[i.kind]}{i.toDay > d.day ? ` · encore ${i.toDay - d.day} j` : ''}</span>)}
        </div>
        <div className="tb-strong tb-place" title={state.locations[p.locationId].name}>{state.locations[p.locationId].name}</div>
      </div></div>
      <div className="tb-block money"><Coin size={20} /><div><div className="tb-strong">{p.money} d</div><div className="tb-sub">deniers</div></div></div>
      <div className="tb-gauges">
        <Gauge label="Santé" value={p.health} color="linear-gradient(90deg,#8e2b2b,#c94a3f)" />
        <Gauge label="Énergie" value={p.needs.energy} color="linear-gradient(90deg,#3d6d8e,#5fa3c9)" />
        <Gauge label="Faim" value={p.needs.hunger} color="linear-gradient(90deg,#b8862f,#e3a83b)" invert />
      </div>
      <div className="tb-block load" title="Charge portée / capacité (poids)"><div><div className="tb-sub">Charge</div><div className="tb-strong">{weightOf(p.inventory)}/{carryCapacity(p)}</div></div></div>
      <div className="tb-block status">
        <div className="tb-sub">État · Réputation</div>
        <div className="tb-strong">{moodOf(p)} · {reputationLabel(rep.score, rep.known, p.sex)} <span className="tb-rep-place">à {state.settlements[repSid].name}</span></div>
      </div>
      <div className="tb-tools">
        <button className="btn ghost icon-btn sound-btn" onClick={onSound} aria-pressed={soundOn} title={soundOn ? 'Couper le son (S)' : 'Rétablir le son (S)'} aria-label={soundOn ? 'Couper le son' : 'Rétablir le son'}>{soundOn ? '🔊' : '🔇'}</button>
        {onSave && <button className="btn ghost icon-btn" onClick={onSave} title="Sauvegarde rapide (K) — recharger : L" aria-label="Sauvegarde rapide">💾</button>}
        <button className="btn ghost icon-btn" onClick={onHelp} title="Aide, raccourcis et options (?)" aria-label="Aide et options">?</button>
        <button className="btn ghost menu-btn" onClick={onMenu} title="Sauvegardes (P)" aria-label="Partie">☰<span className="menu-word"> Partie</span></button>
      </div>
    </header>
  );
}
