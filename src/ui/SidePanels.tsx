import { useRef, useState } from 'react';
import {
  SKILL_EFFECTS, WORKS, WORK_IDS, TAX_MIN, TAX_MAX, setFiefTax, buildWork, holdAudience, computeUnrest, upcomingTourney, tourneyOpen, enterTourney, tourneyName, TOURNEY_FEE,
  garrison, garrisonCap, soldierRecruits, raiseSoldier, dismissSoldier, SOLDIER_PAY,
  houseOfPlayer, HOUSE_FOUNDING, foundHouse, houseTreasury, warTargets, declareWar, challengeGangLeader, activeWar,
  gangOf, retinue, retinueCap, recruitsHere, recruitsInTown, hireManAtArms, dismissManAtArms, gangRaid, leaveGang, RETINUE_BOUNTY, RETINUE_PAY,
  designateHeir, heirOptions, tryForChild, PERKS, perkText, fighterOf, GEAR, LIFESTYLES, lifestyleOf, lifestyleCost, AUTO_LIFE, setLifestyle, type Lifestyle,
  affairJournal, activeAffairs, AFFAIRS, acceptedQuests, openOffers, quests, QUEST_NAMES, socialRank, askRaise, careerStatus, GRADES, gradeName, raiseChance,
  activeIncidents, moveTo, INCIDENT_EFFECTS, INCIDENT_NAMES, toDate, residents, businessesIn, settlementIdOf, aliveCharacters, ATTR_NAMES, formatClock, formatDate, fullName, getEvent, getRelation, ITEMS, ITEM_ICON, ITEM_IDS,
  activeContract, activeLoans, ambitionLabel, quitJob, repayLoan, reputationTags, orgList, landsOf, soldiersOf,
  moodOf, professionName, qty, referencePrice, relationLabel, reputation, reputationByPlace, reputationLabel, SKILL_NAMES, xpForNextLevel,
  charterCaravan, charterQuote, bestLoad, escortCandidates, playerCaravans, roadPath, CARAVAN_CAPACITY, inventoryText,
  ownQuote, purchaseCost, saleValue, routeRisk, createTradeRoute, stopTradeRoute, tradeRoutes, rentCart, returnCart, CART_DAY_FEE, carryCapacity, weightOf, WEEKDAYS,
  eat, drinkAle, healerTitle, churchTitle, guildTitle, councilTitle,
  type AttrId, type Character, type GameState, type ItemId, type SkillId, type WorldEvent,
  businessDiagnosis,
} from '../engine';
import { ACTIVITY_COLOR } from './VillageMap';
import { lifeJournal, openChapter, storyLog } from '../engine';
import { OwnerPanel } from './LocationPanel';
import { Sellswords } from './Sellswords';
import { Couronne, Plot } from './Couronne';
import type { Game } from './useGame';
import { deLieu, leLieu, ouLieu, rangMot } from '../engine';
import { warLoanRemaining, warLoans } from '../engine';
import { plotView } from '../engine';
import { activeCondotta, battlePay, COMPAGNIE, companyMen } from '../engine';
import { KIND_LABEL, knowersOf, OMBRE, playerSecrets } from '../engine';
import {
  betroth, betrothRefusal, breakBetrothal, childTimeRefusal, dowryFor, EDUCATION, FLAWS, matchCandidates, myChildren, pathLabel,
  pathGoal, placeChild, placementOptions, spendTime, TRAIT_NAMES, TRAIT_NAMES_F, type UpbringingPath,
} from '../engine';

import { Aide, Section } from './Section';

type Tab = 'perso' | 'famille' | 'inv' | 'affaires' | 'rel' | 'journal' | 'monde' | 'pouvoir' | 'requetes';
const TABS: { id: Tab; label: string }[] = [
  { id: 'perso', label: 'Personnage' }, { id: 'famille', label: 'Famille' }, { id: 'inv', label: 'Besace' }, { id: 'affaires', label: 'Biens' }, { id: 'rel', label: 'Relations' },
  { id: 'journal', label: 'Journal' }, { id: 'monde', label: 'Monde' }, { id: 'pouvoir', label: 'Pouvoir' }, { id: 'requetes', label: 'Requêtes' },
];

export type { Tab as SideTab };
export const SIDE_TABS = TABS.map(t => t.id);

export function SidePanels({ game, onTalk, tab, onTab, onStory, onAffair, narrow = false }: { game: Game; onTalk: (id: string) => void; tab: Tab; onTab: (t: Tab) => void; onStory?: () => void; onAffair?: (id: string) => void; narrow?: boolean }) {
  const { state } = game;
  const body = useRef<HTMLDivElement>(null);
  // les onglets restent en haut de l'écran sur téléphone : en changer ramène au début du nouveau, pas à la même hauteur
  const setTab = (t: Tab) => {
    onTab(t);
    if (body.current) body.current.scrollTop = 0;
    const top = body.current?.parentElement?.getBoundingClientRect().top ?? 0;
    if (narrow && top < 0) window.scrollBy({ top });
  };
  // sur téléphone, le Journal a déjà son bouton en bas : sans lui, les onglets tiennent sur deux lignes
  const tabs = narrow ? TABS.filter(t => t.id !== 'journal') : TABS;
  return (
    <section className="panel side">
      {!(narrow && tab === 'journal') && <nav className="tabs" role="tablist">
        {tabs.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </nav>}
      <div className="tab-body" ref={body}>
        {tab === 'perso' && <Perso state={state} game={game} />}
        {tab === 'famille' && <Famille game={game} onTalk={onTalk} />}
        {tab === 'inv' && <Inv game={game} />}
        {tab === 'affaires' && <Affaires game={game} />}
        {tab === 'rel' && <Rel state={state} onTalk={onTalk} />}
        {tab === 'journal' && <Journal state={state} onStory={onStory} onAffair={onAffair} />}
        {tab === 'monde' && <Monde state={state} />}
        {tab === 'pouvoir' && <Pouvoir state={state} game={game} />}
        {tab === 'requetes' && <Requetes state={state} onTalk={onTalk} act={game.act} />}
      </div>
    </section>
  );
}

const GOALS: Record<string, string> = {
  survivre: 'Survivre : trouver de quoi manger et un toit', trouver_emploi: 'Trouver un emploi', epargner: 'Mettre de l’argent de côté',
  prosperer: 'Faire prospérer son affaire', servir: 'Servir l’intendance',
};

function Perso({ state, game }: { state: GameState; game: Game }) {
  const p = state.characters[state.playerId];
  const fighter = fighterOf(p);
  const life = lifestyleOf(p);
  const rep = reputation(state, p.id);
  const tags = reputationTags(state, p.id);
  return (
    <div className="perso">
      <div className="perso-head">
        <div><h3>{fullName(p)}</h3><div className="muted">{p.age} ans · {professionName(p)}{healerTitle(p) ? ` · ${healerTitle(p)}` : ''}{churchTitle(p) ? ` · ${churchTitle(p)}` : ''}{guildTitle(state, p) ? ` · ${guildTitle(state, p)}` : ''}{councilTitle(state, p) ? ` · ${councilTitle(state, p)}` : ''} · {moodOf(p)}</div>
          {(p.perks ?? []).length > 0 && <div className="traits">{p.perks!.map(id => { const d = PERKS.find(x => x.id === id); const t = d && perkText(d, p.sex); return <span key={id} className="trait" title={t?.description}>{t?.name}</span>; })}</div>}</div>
        <div className="rep"><div className="tb-sub">Réputation</div><strong>{reputationLabel(rep.score, rep.known, p.sex)}</strong><div className="muted small">{rep.known > 1 ? `${rep.known} personnes te connaissent` : rep.known === 1 ? '1 personne te connaît' : 'Personne ne te connaît encore'}</div></div>
      </div>
      {/* story 005 : une ligne par localité où l'on te connaît, les autres en une seule ligne */}
      {(() => {
        const places = reputationByPlace(state, p.id);
        const known = places.filter(x => x.known > 0);
        const others = places.length - known.length;
        const unknown = reputationLabel(0, 0, p.sex);
        return (
          <ul className="rep-places" aria-label="Réputation par localité">
            {known.map(x => <li key={x.settlementId}><b>{x.label}</b> à {x.name} <span className="muted small">· {x.known} {x.known > 1 ? 'personnes' : 'personne'}</span></li>)}
            {others > 0 && <li className="muted">{unknown} {known.length ? 'ailleurs' : 'partout pour l’instant'}</li>}
          </ul>
        );
      })()}
      <p className="goal">🎯 {GOALS[p.goal.kind]}{p.title ? ` · ${p.title === 'ecuyer' ? 'Écuyer' : 'Conseiller'}` : ''}</p>
      <div className="equip">
        <div className="equip-line"><span>⚔ {p.gear?.weapon ? `${GEAR[p.gear.weapon.id].name} (usure ${p.gear.weapon.wear}/${GEAR[p.gear.weapon.id].durability})` : 'Mains nues'}</span><span>🛡 {p.gear?.armor ? `${GEAR[p.gear.armor.id].name} (usure ${p.gear.armor.wear}/${GEAR[p.gear.armor.id].durability})` : 'Sans armure'}</span></div>
        <div className="muted small">En combat : attaque {fighter.attack.toFixed(1)} · défense {fighter.defense.toFixed(1)}. Armes et armures se font forger dans une forge.</div>
      </div>
      <div className="lifestyle">
        <label htmlFor="lifestyle"><b>Train de vie</b></label>
        <select id="lifestyle" value={p.lifestyleChosen ? life : 'auto'} onChange={e => game.act(s => setLifestyle(s, e.target.value as Lifestyle | 'auto'))} disabled={!!state.gameOver}>
          <option value="auto">À la mesure de ta bourse — {LIFESTYLES[life].name.toLowerCase()}, {lifestyleCost(p)} d par jour</option>
          {(Object.keys(LIFESTYLES) as Lifestyle[]).map(k => <option key={k} value={k}>{LIFESTYLES[k].name} — {LIFESTYLES[k].cost} d par jour</option>)}
        </select>
        {!p.lifestyleChosen && <Aide>Comme tout habitant, tu dépenses selon tes moyens : modeste dès {AUTO_LIFE.modeste} d d’épargne, aisé dès {AUTO_LIFE.aise} d, fastueux dès {AUTO_LIFE.fastueux} d (au-delà, la table ouverte coûte 2 % par jour de ce qui dépasse). Choisis un train de vie pour le fixer toi-même.</Aide>}
        <div className="muted small">{LIFESTYLES[life].note}{life !== 'frugal' ? ` Chaque jour : vie sociale +${LIFESTYLES[life].social}, santé +${LIFESTYLES[life].health}${life === 'aise' || life === 'fastueux' ? ' ; chaque lundi, des habitants t’estiment davantage' : ''}. L’argent va aux commerçants du lieu.` : ''}</div>
        {/* ce qui part chaque nuit, d'un coup d'œil : la solde s'ajoute au train de vie sans autre trace (playtest C92) */}
        {retinue(state).length > 0 && <div className="small">Chaque nuit à minuit : {lifestyleCost(p)} d de train de vie + {retinue(state).length * RETINUE_PAY} d de solde ({retinue(state).length === 1 ? retinue(state)[0].firstName : `${retinue(state).length} hommes d’armes`}) = <b>{lifestyleCost(p) + retinue(state).length * RETINUE_PAY} d</b>.</div>}
      </div>
      {tags.length > 0 && (
        <div className="tags" title="Ce que les habitants savent de toi, et combien le savent">
          {tags.map(t => <span key={t.tag} className={`tag ${t.good ? 'good' : 'bad'}`}>{t.tag} · {t.known}</span>)}
        </div>
      )}
      <h4>Attributs</h4>
      <div className="attrs">
        {(Object.keys(ATTR_NAMES) as AttrId[]).map(a => <div key={a} className="attr"><span>{ATTR_NAMES[a]}</span><b>{p.attributes[a]}</b></div>)}
      </div>
      <h4>Compétences</h4>
      <div className="skills">
        {(Object.keys(SKILL_NAMES) as SkillId[]).map(k => {
          const xp = p.skillXp[k] ?? 0, need = xpForNextLevel(p.skills[k]);
          return (
            <div key={k} className="skill" title={SKILL_EFFECTS[k]}>
              <span>{SKILL_NAMES[k]}</span>
              <div className="skill-track"><div className="skill-fill" style={{ width: `${p.skills[k]}%` }} /><div className="skill-xp" style={{ width: `${Math.min(100, (xp / need) * 100)}%` }} /></div>
              <b>{p.skills[k]}</b>
            </div>
          );
        })}
      </div>
      <details className="skill-help"><summary className="small">À quoi servent tes compétences</summary>
        <ul className="small">{(Object.keys(SKILL_NAMES) as SkillId[]).map(k => <li key={k}><b>{SKILL_NAMES[k]}</b> — {SKILL_EFFECTS[k]}</li>)}</ul>
      <p className="muted small">Les compétences progressent par la pratique : travail, commerce, conversation, entraînement. Aucun plafond : chaque compétence peut atteindre 100 pour qui s’exerce assez (chaque lieu permet de s’exercer à son métier). Le pas grandit un peu avec le niveau.</p>
      </details>
      <div className="facts">
        <span>Travail aujourd'hui : <b>{p.hoursWorkedToday} h</b></span>
        {p.unpaidWages > 0 && <span className="ko">Salaires impayés : {p.unpaidWages} d</span>}
        {p.sick > 0 && <span className="ko">Malade ({p.sick} h)</span>}
      </div>
    </div>
  );
}

function Inv({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const over = !!state.gameOver;
  const items = ITEM_IDS.filter(i => qty(p.inventory, i) > 0);
  const value = items.reduce((s, i) => s + qty(p.inventory, i) * (referencePrice(state, i) ?? ITEMS[i].base), 0);
  return (
    <div>
      <div className="inv-money">Bourse : <b>{p.money} d</b> · Valeur estimée des biens : <b>{value} d</b></div>
      {items.length === 0 && !(p.remedies ?? 0) && <p className="muted">Ta besace est vide.</p>}
      {(p.remedies ?? 0) > 0 && <p className="small">🌿 <b>{p.remedies} remède{p.remedies! > 1 ? 's' : ''}</b> <span className="muted">· un remède et une heure pour soigner un malade ou un blessé</span></p>}
      <ul className="inv">
        {items.map(i => <li key={i}><span className="ico big">{ITEM_ICON[i]}</span><div><b>{qty(p.inventory, i)} × {qty(p.inventory, i) > 1 ? ITEMS[i].plural : ITEMS[i].name}</b><div className="muted small">{ITEMS[i].food ? `Nourriture (−${ITEMS[i].food} faim)` : 'Marchandise'} · ~{referencePrice(state, i) ?? ITEMS[i].base} d pièce</div></div>
          {(i === 'bread' || i === 'grain') && <button className="btn sm ghost" disabled={over || p.needs.hunger < 5} title={p.needs.hunger < 5 ? "Tu n'as pas faim." : '15 min'} onClick={() => act(s => eat(s, i))}>Manger</button>}
          {i === 'ale' && <button className="btn sm ghost" disabled={over} title="20 min" onClick={() => act(drinkAle)}>Boire</button>}</li>)}
      </ul>
    </div>
  );
}

// démissionner se confirme aussi depuis l'onglet Biens, comme sur la carte de l'atelier (playtest C3, puis C97)
function QuitButton({ game }: { game: Game }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="btn sm ghost" disabled={!!game.state.gameOver} onClick={() => setAsk(true)}>Démissionner</button>;
  return (
    <span className="slot-btns"><span className="small">Quitter ta place ?</span>
      <button className="btn sm danger" onClick={() => { setAsk(false); game.act(quitJob); }}>Oui</button>
      <button className="btn sm ghost" autoFocus onClick={() => setAsk(false)}>Non</button></span>
  );
}

function Affaires({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const over = !!state.gameOver;
  const k = activeContract(state, p.id);
  const owes = activeLoans(state, { borrowerId: p.id });
  const owed = activeLoans(state, { lenderId: p.id });
  const warOwed = warLoans(state).filter(x => x.loan.status === 'active');
  const orders = state.orders.filter(o => o.takerId === p.id && o.status === 'taken');
  const day = toDate(state.time).day;
  const homes = state.properties.filter(pr => pr.tenantId === p.id || pr.ownerId === p.id);
  const owned = Object.values(state.businesses).filter(b => b.ownerId === p.id);
  const past = [...state.loans.filter(l => (l.borrowerId === p.id || l.lenderId === p.id) && l.status !== 'active')].slice(-4);
  return (
    <div className="affaires">
      <Section id="biens-emploi" title="Emploi" open hint={k ? `${state.businesses[k.businessId].name} · ${k.wage} d/h` : 'aucune place'} alert={!!k && k.noticeDay !== undefined && day - k.noticeDay <= 10}>
      {k ? (<>
        <div className="card-line">
          <div><b>{state.businesses[k.businessId].name}</b> · {k.wage} d/h<div className="muted small">{k.hoursThisWeek} h sur {k.hoursPerWeek} h exigées cette semaine · {k.goodWeeks} semaine{k.goodWeeks > 1 ? 's' : ''} satisfaisante{k.goodWeeks > 1 ? 's' : ''}{k.strikes ? ` · ${k.strikes} avertissement` : ''}</div>{k.noticeDay !== undefined && day - k.noticeDay <= 10 && <div className="ko small">Préavis : les réserves débordent, renvoi possible {day - k.noticeDay >= 3 ? 'dès maintenant' : `dans ${k.noticeDay + 3 - day} j`}.</div>}</div>
          <QuitButton game={game} />
        </div>
        <Carriere game={game} />
      </>) : <p className="muted small">Aucune place. Entre en apprentissage dans un atelier (aucune expérience exigée), ou travaille à la journée puis demande une place à un patron qui te connaît.</p>}
      </Section>
      <Section id="biens-logement" title="Logement" hint={homes.length ? homes.map(h => h.name).join(', ') : 'aucun'}>
      {homes.length === 0 && <p className="muted small">Aucun. Une chambre se loue à l’auberge ; une maison (chaumières, ruelles) se loue ou s’achète sur place : chaque logement libre s’affiche dans son lieu, avec « Louer » et « Acheter ».</p>}
      {homes.map(pr => (
        <div key={pr.id} className="card-line"><div><b>{pr.name}</b> · {state.settlements[pr.settlementId].name}<div className="muted small">{pr.ownerId === p.id ? 'Propriété' : `Loyer ${pr.weeklyRent} d, prochain dans ${Math.max(0, (pr.rentDueDay ?? day) - day)} j`} · coffre {Object.values(pr.storage).reduce((a, b) => a + (b ?? 0), 0)} objets</div></div></div>
      ))}
      </Section>
      <Section id="biens-entreprises" title="Tes entreprises" open={owned.length > 0} hint={owned.length ? `${owned.length} · ${owned.reduce((n, b) => n + b.treasury, 0)} d en caisse` : 'aucune'}>
      {owned.length === 0 && <p className="muted small">Aucune. Rachète une affaire en difficulté ou fonde un établissement depuis une place.</p>}
      {owned.map(b => (
        <Section key={b.id} id={`atelier-${b.id}`} className="owned-biz" open={owned.length === 1} title={b.name} alert={!businessDiagnosis(state, b).ok}
          hint={businessDiagnosis(state, b).ok ? `${b.treasury} d · ${b.employees.length} ouvrier${b.employees.length > 1 ? 's' : ''}` : `${b.treasury} d · à surveiller`}>
          <div className="card-line"><div><b>{b.name}</b> · {state.settlements[settlementIdOf(state, b.locationId)].name}<div className="muted small">Caisse {b.treasury} d · {b.employees.length} ouvrier{b.employees.length > 1 ? 's' : ''} à {b.wage} d/h · stock {(Object.keys(b.stock) as ItemId[]).map(i => `${ITEM_ICON[i]} ${b.stock[i]}`).join(' ') || 'vide'}</div></div></div>
          <OwnerPanel game={game} b={b} />
        </Section>
      ))}
      </Section>
      <Charrettes game={game} />
      <Section id="biens-dettes" title="Tes dettes" open={owes.length > 0} alert={owes.some(l => l.missed > 0 || l.nextDueDay - day <= 2)} hint={owes.length ? `${owes.reduce((n, l) => n + l.remaining, 0)} d à rendre` : 'aucune'}>
      {owes.length === 0 && <p className="muted small">Tu ne dois rien à personne.</p>}
      {owes.map(l => (
        <div key={l.id} className="card-line">
          <div><b>{l.remaining} d</b> à {fullName(state.characters[l.lenderId])}<div className="muted small">Échéance de {l.installment} d dans {Math.max(0, l.nextDueDay - day)} j · {l.missed ? `${l.missed} échéance manquée · ` : ''}{l.purpose}</div></div>
          <div className="slot-btns">
            <button className="btn sm" disabled={over || p.money < 1} onClick={() => act(s => repayLoan(s, l.id, l.installment))}>Verser {Math.min(l.installment, l.remaining)} d</button>
            <button className="btn sm ghost" disabled={over || p.money < l.remaining} onClick={() => act(s => repayLoan(s, l.id))}>Solder</button>
          </div>
        </div>
      ))}
      {owes.length > 0 && <p className="muted small">Les échéances sont prélevées d’office chaque semaine. Deux échéances manquées valent défaut : saisie de ta bourse et de tes biens, et la nouvelle se répand.</p>}
      </Section>
      <Section id="biens-creances" title="On te doit" open={owed.length + warOwed.length > 0} hint={owed.length + warOwed.length ? `${owed.reduce((n, l) => n + l.remaining, 0) + warOwed.reduce((n, x) => n + warLoanRemaining(x.loan), 0)} d` : 'rien'}>
      {owed.length === 0 && !warOwed.length && <p className="muted small">Personne ne te doit d’argent.</p>}
      {warOwed.map(({ war, loan }) => (
        <div key={war.id} className="card-line"><div><b>{warLoanRemaining(loan)} d</b> par {leLieu(state.orgs[loan.houseId]?.name ?? 'une maison disparue')}<div className="muted small">prêt de guerre de {loan.amount} d · {war.status === 'active' ? (day < loan.dueDay ? `rendu à la paix, au plus tard dans ${loan.dueDay - day} j` : 'échéance passée : la maison paie chaque lundi ce qu’elle peut') : 'la paix est faite : la maison paie chaque lundi ce qu’elle peut'}{loan.reward === 'défaite' ? ' · guerre perdue, pas de titre' : loan.reward ? ` · récompense : ${loan.reward}` : ''}</div></div></div>
      ))}
      {owed.map(l => (
        <div key={l.id} className="card-line"><div><b>{l.remaining} d</b> par {fullName(state.characters[l.borrowerId])}<div className="muted small">{l.installment} d par semaine · prochaine échéance dans {Math.max(0, l.nextDueDay - day)} j{l.missed ? ` · ${l.missed} manquée` : ''}</div></div></div>
      ))}
      </Section>
      <Section id="biens-commandes" title="Commandes en cours" open={orders.length > 0} hint={orders.length ? String(orders.length) : 'aucune'}>
      {orders.length === 0 && <p className="muted small">Aucune. Le tableau des commandes est sur la Place du Puits.</p>}
      {orders.map(o => (
        <div key={o.id} className="card-line"><div><b>{o.qty - o.delivered} {ITEMS[o.item].plural}</b> pour {leLieu(state.businesses[o.businessId].name)}<div className="muted small">{o.unitPrice} d pièce · à livrer sur place d’ici {Math.max(0, o.deadlineDay - day)} j · tu en as {qty(p.inventory, o.item)}</div></div></div>
      ))}
      </Section>
      {past.length > 0 && <Section id="biens-historique" title="Historique" hint={`${past.length} prêt${past.length > 1 ? 's' : ''} réglé${past.length > 1 ? 's' : ''}`}>{past.map(l => <p key={l.id} className="muted small">{l.borrowerId === p.id ? `Emprunt de ${l.principal} d à ${state.characters[l.lenderId].firstName}` : `Prêt de ${l.principal} d à ${state.characters[l.borrowerId].firstName}`} — {l.status === 'repaid' ? 'remboursé' : 'défaut'}</p>)}</Section>}
    </div>
  );
}

/** Phase 15 : affréter une charrette vers une autre localité, avec ou sans escorte. */
function Charrettes({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const sid0 = settlementIdOf(state, p.locationId);
  const from = state.settlements[sid0] && state.locations[p.locationId]?.kind !== 'road' ? sid0 : '';
  const dests = from ? state.settlementOrder.filter(id => id !== from && roadPath(state, from, id)) : [];
  const [to, setTo] = useState('');
  const [order, setOrder] = useState<Partial<Record<ItemId, number>>>({});
  const [escort, setEscort] = useState<string[]>([]);
  const [own, setOwn] = useState<Partial<Record<ItemId, number>>>({});
  const [weekly, setWeekly] = useState(false);
  const mine = playerCaravans(state);
  const routes = tradeRoutes(state);
  const dest = dests.includes(to) ? to : '';
  const q = dest ? charterQuote(state, dest) : undefined;
  const guards = escortCandidates(state);
  const lines = q?.lines ?? [];
  const owned = dest && from ? ownQuote(state, from, dest) : [];
  const n = (it: ItemId) => Math.max(0, Math.floor(order[it] ?? 0));
  const o = (it: ItemId) => Math.max(0, Math.floor(own[it] ?? 0));
  const weight = lines.reduce((t, l) => t + n(l.item) * l.weight, 0) + owned.reduce((t, l) => t + o(l.item) * l.weight, 0);
  const goods = from ? lines.reduce((t, l) => t + (n(l.item) ? purchaseCost(state, from, l.item, n(l.item)) : 0), 0) : 0;
  // recette espérée : achats et biens du joueur d'un même bien se vendent ensemble
  const hoped = dest ? ITEM_IDS.reduce((t, it) => { const k = n(it) + o(it); return t + (k ? saleValue(state, dest, it, k).revenue : 0); }, 0) : 0;
  const loaded = goods > 0 || owned.some(l => o(l.item) > 0);
  const fees = q ? q.fees.cart + q.fees.carter : 0;
  const set = (it: ItemId, v: number) => setOrder(o => ({ ...o, [it]: Math.max(0, Math.floor(v || 0)) }));
  const room = (l: { item: ItemId; weight: number; avail: number; demand: number }) =>
    Math.max(0, Math.min(l.avail, l.demand, Math.floor((CARAVAN_CAPACITY - weight + n(l.item) * l.weight) / l.weight)));
  return (
    <Section id="biens-charrettes" title="Charrettes" open={mine.length + routes.length > 0 || !!p.cart}
      hint={[mine.length ? `${mine.length} en route` : '', routes.length ? `${routes.length} tournée${routes.length > 1 ? 's' : ''}` : '', p.cart ? 'tu en mènes une' : ''].filter(Boolean).join(' · ') || 'aucune en route'}>
      {mine.map(cv => (
        <div key={cv.id} className="card-line"><div>
          <b>{cv.returning ? `Retour vers ${state.settlements[cv.to].name}` : `Vers ${state.settlements[cv.to].name}`}</b> · arrivée {formatClock(cv.arriveTime)}{Math.floor(cv.arriveTime / 1440) > Math.floor(state.time / 1440) ? ' (demain ou plus tard)' : ''}
          <div className="muted small">Menée par {fullName(state.characters[cv.merchantId])}{cv.escortIds?.length ? `, escortée par ${cv.escortIds.map(id => state.characters[id]?.firstName).join(', ')}` : ', sans escorte'} · {inventoryText(cv.cargo, ITEMS) || 'à vide'}</div>
        </div></div>
      ))}
      {routes.map(r => (
        <div key={r.id} className="card-line">
          <div><b>Tournée {state.settlements[r.from].name} → {state.settlements[r.to].name}</b> · chaque {WEEKDAYS[r.weekday].toLowerCase()}
            <div className="muted small">{inventoryText({ ...r.order, ...Object.fromEntries(Object.entries(r.own ?? {}).map(([k, v]) => [k, (r.order[k as ItemId] ?? 0) + (v ?? 0)])) }, ITEMS) || '—'} · {r.runs} voyage{r.runs > 1 ? 's' : ''} · bilan <span className={r.profit >= 0 ? 'ok' : 'ko'}>{r.profit >= 0 ? '+' : ''}{r.profit} d</span></div></div>
          <button className="btn sm ghost" onClick={() => act(s => stopTradeRoute(s, r.id))}>Arrêter</button>
        </div>
      ))}
      <div className="card-line">
        <div>{p.cart ? <><b>Tu mènes une charrette</b> · {CART_DAY_FEE} d par jour</> : <>Mener toi-même une charrette · {CART_DAY_FEE} d par jour</>}
          <div className="muted small">Charge {weightOf(p.inventory)}/{carryCapacity(p)} lb. {p.cart ? 'Tu achètes et vends toi-même ; une charrette chargée attire les brigands.' : 'Ta charge augmente de 90 livres : achète ici, vends ailleurs toi-même.'}</div></div>
        {p.cart
          ? <button className="btn sm ghost" disabled={!!state.gameOver} onClick={() => act(returnCart)}>Rendre</button>
          : <button className="btn sm" disabled={!!state.gameOver || !from || p.money < CART_DAY_FEE} onClick={() => act(rentCart)}>Louer</button>}
      </div>
      {!from && <p className="muted small">Rends-toi dans une localité pour affréter une charrette.</p>}
      {from && (
        <details className="founding" id="charrettes">
          <summary className="muted small">Affréter une charrette depuis {state.settlements[from].name}… <span className="muted">(achète ici, le charretier vend là-bas pour toi)</span></summary>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0', flexWrap: 'wrap' }}>
            <span className="small">Destination</span>
            <select value={dest} onChange={e => { setTo(e.target.value); setOrder({}); }}>
              <option value="">— choisir —</option>
              {dests.map(id => <option key={id} value={id}>{state.settlements[id].name} ({roadPath(state, from, id)!.hours} h)</option>)}
            </select>
          </div>
          {q && (<>
            {(() => {
              const r0 = routeRisk(state, from, dest, 0), r1 = routeRisk(state, from, dest, escort.length);
              const pc = (x: number) => `${Math.round(x * 100)} %`;
              return <p className={`small ${r0 >= 0.1 ? 'ko' : 'muted'}`}>Brigands : {r0 < 0.005 ? 'route sûre aujourd’hui' : <>risque d’embuscade à l’aller {pc(r0)} sans escorte{escort.length ? `, ${pc(r1)} avec ${escort.length} homme${escort.length > 1 ? 's' : ''}` : ''}</>}. S’ils gagnent, ils emportent la moitié de la cargaison.</p>;
            })()}
            {lines.length === 0 && <p className="muted small">Rien de ce qui se vend ici ne trouve preneur là-bas.</p>}
            {lines.length > 0 && (() => {
              const best = bestLoad(state, dest, own);
              const worth = best.gain > fees;
              return (
                <div className="card-line">
                  <div className="small">{best.weight ? <>Meilleur chargement : {inventoryText(best.order, ITEMS)} · gain ≈ <b className={worth ? 'ok' : 'ko'}>{best.gain - fees >= 0 ? '+' : ''}{best.gain - fees} d</b>, une fois payés les {fees} d de charrette et de charretier</> : 'Aucun achat d’ici ne rapporterait là-bas aujourd’hui.'}
                    {best.weight > 0 && !worth && <div className="muted small">Le voyage ne couvrirait pas les {fees} d de charrette et de charretier.</div>}</div>
                  <button className="btn sm ghost" disabled={!best.weight} onClick={() => setOrder(best.order)}>Remplir au mieux</button>
                </div>
              );
            })()}
            {lines.length > 0 && (
              <div className="table-scroll"><table className="shop prices">
                <thead><tr><th>Bien</th><th>Achat</th><th>Là-bas</th><th title="Quantité la plus rentable et gain attendu, avant les frais de charrette et de charretier ; clique pour la charger">Conseil<div className="muted">avant frais</div></th><th>Charger</th></tr></thead>
                <tbody>{lines.map(l => (
                  <tr key={l.item}>
                    <td>{ITEM_ICON[l.item]} {ITEMS[l.item].plural}<div className="muted small">{l.avail} dispo · {l.demand} preneur{l.demand > 1 ? 's' : ''} · {l.weight} lb</div></td>
                    <td className="num">{l.buy} d</td>
                    <td className="num" title={l.contract ? `Commande prise : ${l.contract} à ${l.contractPrice} d` : 'Prix moyen que paieraient aujourd’hui les acheteurs de là-bas ; il aura pu changer à l’arrivée'}>{l.contract ? '📜 ' : '≈ '}{l.sale} d{l.contract ? <div className="muted small">commande : {l.contract}</div> : null}</td>
                    <td className={`num ${l.gain > 0 ? 'ok' : 'ko'}`}>{l.advised ? <button className="btn sm ghost advice" title="Charger la quantité la plus rentable (dans la limite du poids)" onClick={() => set(l.item, Math.min(l.advised, room(l)))}>{l.advised} → +{l.gain} d</button> : 'à perte'}</td>
                    <td><input type="number" min={0} max={l.avail} value={n(l.item) || ''} placeholder="0" style={{ width: 52 }} onChange={e => set(l.item, Number(e.target.value))} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            {owned.length > 0 && (
              <div className="table-scroll"><table className="shop prices">
                <thead><tr><th>Tes biens (besace, coffre)</th><th>Là-bas</th><th>Débouché</th><th>Charger</th></tr></thead>
                <tbody>{owned.map(l => (
                  <tr key={l.item}>
                    <td>{ITEM_ICON[l.item]} {ITEMS[l.item].plural}<div className="muted small">tu en as {l.have} · {l.weight} lb</div></td>
                    <td className="num">{l.contract ? '📜 ' : l.known ? '' : '≈ '}{l.sale} d{l.contract ? <div className="muted small">commande : {l.contract}</div> : null}</td>
                    <td>{l.demand}</td>
                    <td><div className="row-actions">
                      <input type="number" min={0} max={l.have} value={o(l.item) || ''} placeholder="0" style={{ width: 52 }} onChange={e => setOwn(x => ({ ...x, [l.item]: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))} />
                      <button className="btn sm ghost" onClick={() => setOwn(x => ({ ...x, [l.item]: Math.max(0, Math.min(l.have, l.demand, Math.floor((CARAVAN_CAPACITY - weight + o(l.item) * l.weight) / l.weight))) }))}>max</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            <p className="muted small">« Preneurs » (sous chaque bien) : ce que les acheteurs de là-bas prendraient aujourd’hui, d’après leur stock et leur caisse. « Conseil » : la quantité la plus rentable de ce bien s’il voyageait seul, et son gain avant les frais fixes (charrette, charretier), avec une petite marge pour les aléas de la route ; un clic la charge. « Remplir au mieux » partage le poids entre les biens, tes biens déjà chargés compris. D’ici l’arrivée, d’autres caravanes ou la consommation auront pu changer la donne ; les invendus reviennent dans ton coffre.</p>
            {guards.length > 0 && (
              <div className="small" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '4px 0' }}>
                <span>Escorte :</span>
                {guards.map(g => (
                  <label key={g.id}><input type="checkbox" checked={escort.includes(g.id)} onChange={e => setEscort(x => e.target.checked ? [...x, g.id] : x.filter(id => id !== g.id))} /> {g.firstName}</label>
                ))}
              </div>
            )}
            {guards.length === 0 && retinue(state, p).length === 0 && <p className="muted small">Sans hommes d’armes, la charrette part sans escorte : les brigands en profitent plus volontiers.</p>}
            <div className="card-line">
              <div className="small">Poids <b className={weight > CARAVAN_CAPACITY ? 'ko' : ''}>{weight}/{CARAVAN_CAPACITY} lb</b> · marchandise {goods} d · charrette {q.fees.cart} d · charretier {q.fees.carter} d<div className="muted small">Total {goods + fees} d · ventes espérées ≈ {hoped} d{goods > 0 && !owned.some(l => o(l.item) > 0) ? <> (<span className={hoped - goods - fees >= 0 ? 'ok' : 'ko'}>{hoped - goods - fees >= 0 ? '+' : ''}{hoped - goods - fees} d</span>)</> : null} · {q.hours} h de route</div></div>
              <button className="btn sm" disabled={!!state.gameOver || !loaded || weight > CARAVAN_CAPACITY || p.money < goods + fees}
                onClick={() => { act(s => weekly ? createTradeRoute(s, dest, order, own) : charterCaravan(s, dest, order, escort.filter(id => guards.some(g => g.id === id)), own)); setOrder({}); setOwn({}); setEscort([]); setWeekly(false); }}>{weekly ? 'Établir la tournée' : 'Affréter'}</button>
            </div>
            <label className="small"><input type="checkbox" checked={weekly} onChange={e => setWeekly(e.target.checked)} /> Répéter chaque {WEEKDAYS[toDate(state.time).weekday].toLowerCase()} à 7 h (tournée confiée à l’intendant, sans escorte ; tes biens seront pris dans ton coffre d’ici)</label>
          </>)}
        </details>
      )}
    </Section>
  );
}

function Rel({ state, onTalk }: { state: GameState; onTalk: (id: string) => void }) {
  const p = state.characters[state.playerId];
  const known = aliveCharacters(state).filter(c => !c.isPlayer && c.relations[p.id])
    .map(c => ({ c, r: getRelation(state, c.id, p.id) })).sort((a, b) => b.r.affinity - a.r.affinity);
  // les ennemis étaient tout en bas d'une longue liste : trois groupes, les indifférents repliés (story 040)
  const groups = [
    { id: 'amis', title: 'Ils t’apprécient', list: known.filter(x => x.r.affinity >= 10) },
    { id: 'ennemis', title: 'Ils t’en veulent', list: known.filter(x => x.r.affinity <= -10).reverse() },
    { id: 'autres', title: 'Ils te connaissent à peine', list: known.filter(x => Math.abs(x.r.affinity) < 10) },
  ].filter(g => g.list.length > 0);
  return (
    <div>
      {known.length === 0 && <p className="muted">Personne ne te connaît encore. Parle aux habitants, travaille pour eux, rends-leur service.</p>}
      {groups.map(g => (
        <Section key={g.id} id={`rel-${g.id}`} title={g.title} hint={String(g.list.length)} open={g.id !== 'autres' || g.list.length <= 6}>
          <ul className="rel-list">
            {g.list.map(({ c, r }) => (
              <li key={c.id}>
                <div className="rel-row-head">
                  <button className="link" onClick={() => c.locationId === p.locationId && onTalk(c.id)} disabled={c.locationId !== p.locationId} title={c.locationId === p.locationId ? 'Parler' : `Se trouve ${ouLieu(state.locations[c.locationId])}`}>{fullName(c)}</button>
                  <span className={`rel-chip ${r.affinity >= 10 ? 'good' : r.affinity <= -10 ? 'bad' : ''}`}>{relationLabel(r, c.sex)}</span>
                </div>
                <div className="mini-bars"><span>Aff. <b className={r.affinity < 0 ? 'ko' : 'ok'}>{r.affinity}</b></span><span>Conf. <b className={r.trust < 0 ? 'ko' : 'ok'}>{r.trust}</b></span><span className="muted">{professionName(c)}</span></div>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

type JMode = 'vie' | 'affaires' | 'histoire' | 'nouvelles' | 'chronique';
function Journal({ state, onStory, onAffair }: { state: GameState; onStory?: () => void; onAffair?: (id: string) => void }) {
  const [mode, setMode] = useState<JMode>('vie');
  const [selected, setSelected] = useState<string | null>(null);
  const p = state.characters[state.playerId];
  let list: WorldEvent[];
  // « Ma vie » regroupe la routine (louanges ordinaires, primes) en une ligne par affaire, avec son compte
  const life = mode === 'vie' ? lifeJournal(state) : [];
  const notes = new Map(life.map(r => [r.e.id, r.note]));
  if (mode === 'vie') list = life.map(r => r.e);
  else if (mode === 'nouvelles') list = p.knownEvents.map(id => getEvent(state, id)).filter((e): e is WorldEvent => !!e && e.actorId !== p.id && e.targetId !== p.id);
  else list = state.events.filter(e => e.importance >= 2);
  list = list.slice().sort((a, b) => b.time - a.time).slice(0, 80);
  const sel = selected ? getEvent(state, selected) : undefined;
  return (
    <div>
      <div className="seg">
        {([['vie', 'Ma vie'], ['affaires', 'Affaires'], ['histoire', 'Ton histoire'], ['nouvelles', 'Nouvelles apprises'], ['chronique', 'Chronique (omnisciente)']] as [JMode, string][]).map(([m, l]) =>
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>)}
      </div>
      {mode === 'histoire' && <StoryLog state={state} onStory={onStory} />}
      {mode === 'affaires' && <AffairLog state={state} onAffair={onAffair} />}
      {mode === 'chronique' && <p className="muted small">Vue du chroniqueur : tous les faits réels, y compris ceux que ton personnage ignore. Utile pour comprendre et déboguer la simulation.</p>}
      {mode !== 'histoire' && mode !== 'affaires' && list.length === 0 && <p className="muted">Rien à consigner pour l’instant.</p>}
      {mode !== 'histoire' && mode !== 'affaires' && <ol className="journal">
        {list.map(e => (
          <li key={e.id} className={`imp${e.importance}`} onClick={() => setSelected(selected === e.id ? null : e.id)}>
            <span className="j-time">{formatDate(e.time).split(' ').slice(1, 3).join(' ')} · {formatClock(e.time)}</span>
            <span>{e.text}{notes.get(e.id) && <span className="muted"> · {notes.get(e.id)}</span>}</span>
            {selected === e.id && sel && <EventDetail state={state} e={sel} omniscient={mode === 'chronique'} />}
          </li>
        ))}
      </ol>}
    </div>
  );
}

/**
 * Les affaires en cours, en tête des Requêtes (playtest du 13 décembre, C1) : où en est chacune, et un bouton qui
 * mène à la personne à trouver (dans la localité), sans ouvrir de conversation : la carte s'ouvre à l'arrivée.
 */
function AffairsHere({ state, act, where }: { state: GameState; act: Game['act']; where: (id: string) => string }) {
  const rows = affairJournal(state).filter(r => !r.done);
  if (!rows.length) return null;
  const p = state.characters[state.playerId];
  return (
    <>
      <h4>Affaires ({activeAffairs(state).length}/{AFFAIRS.maxActive})</h4>
      <ul className="quest-list">
        {rows.map(r => {
          const c = r.goId ? state.characters[r.goId] : undefined;
          const near = !!c?.alive && c.locationId !== p.locationId && settlementIdOf(state, c.locationId) === settlementIdOf(state, p.locationId);
          return (
            <li key={r.id} className="quest accepted">
              <div className="quest-head"><span className="quest-kind">{r.title}</span></div>
              <div className="small">{r.status}</div>
              {r.hint && <div className="muted small">{r.hint}</div>}
              {c && near && <button className="btn sm" onClick={() => act(s => moveTo(s, c.locationId))}>Aller {where(c.id)}</button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Story 014 : les affaires en cours (où en est chacune, que faire, et où) et les dernières dénouées. */
function AffairLog({ state, onAffair }: { state: GameState; onAffair?: (id: string) => void }) {
  const rows = affairJournal(state);
  if (!rows.length) return <p className="muted">Aucune affaire pour l’instant. Les gens du pays viendront te trouver quand la vie leur en donnera l’occasion : un prêt à consentir, une querelle à trancher, des noces, une dette à recouvrer…</p>;
  return (
    <ol className="affair-log">
      {rows.map(r => (
        <li key={r.id} className={r.done ? 'done' : ''}>
          <b>{r.title}</b>
          <span>{r.status}</span>
          {r.hint && <span className="muted small">{r.hint}</span>}
          {r.later && onAffair && <button className="btn sm" onClick={() => onAffair(r.id)}>Reprendre la carte</button>}
        </li>
      ))}
    </ol>
  );
}

/** Story 008 : les chapitres déjà vécus de l'histoire du joueur, et celui qui attend une réponse. */
function StoryLog({ state, onStory }: { state: GameState; onStory?: () => void }) {
  const log = storyLog(state);
  const open = openChapter(state);
  const gen = state.dynasty?.generation ?? 1;
  if (!log.length && !open) return <p className="muted">Ton passé reste à découvrir : il se dévoilera aux grandes étapes de ta vie (premier salaire, une place, un toit, un foyer).</p>;
  return (
    <div>
      {open && (
        <div className="story-pending">
          <span><b>{open.title}</b> attend ta réponse.</span>
          {onStory && <button className="btn sm" onClick={onStory}>Lire le chapitre</button>}
        </div>
      )}
      <ol className="story-log">
        {log.map(c => (
          <li key={c.chapter}>
            <b>{c.chapter + 1}. {c.title}</b>{c.generation !== gen && <span className="muted small"> · génération {c.generation}</span>}
            <span className="story-choice">Ton choix : {c.label}.</span>
            <span className="muted">{c.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function EventDetail({ state, e, omniscient }: { state: GameState; e: WorldEvent; omniscient: boolean }) {
  const knowers = state.characterOrder.filter(id => state.characters[id].knownEvents.includes(e.id)).map(id => state.characters[id]);
  const culprit = omniscient && typeof e.data?.culprit === 'string' ? state.characters[e.data.culprit] : undefined;
  return (
    <div className="ev-detail" onClick={ev => ev.stopPropagation()}>
      <div>Type : <b>{e.type}</b> · id {e.id}{e.businessId ? ` · ${state.businesses[e.businessId]?.name}` : ''}</div>
      {e.causeIds?.length ? <div>Causé par : {e.causeIds.map(id => getEvent(state, id)?.text ?? id).join(' ; ')}</div> : null}
      <div>Témoins : {e.witnesses.length ? e.witnesses.map(id => state.characters[id]?.firstName ?? id).join(', ') : 'aucun'}</div>
      {e.importance >= 2 && <div>Connu de : {knowers.length ? knowers.map(c => c.isPlayer ? 'toi' : c.firstName).join(', ') : 'personne'}</div>}
      {culprit && <div className="ko">Coupable réel (fait caché) : {fullName(culprit)}</div>}
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="muted small">—</span>;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 80},${18 - ((v - min) / Math.max(1, max - min)) * 16}`).join(' ');
  return <svg width="80" height="20" className="spark"><polyline points={pts} fill="none" stroke="#c9a24a" strokeWidth="1.5" /></svg>;
}

function Monde({ state }: { state: GameState }) {
  const p = state.characters[state.playerId];
  // la sous-vue survit au rechargement, comme l'onglet (playtest C116) ; sans effet si le stockage est refusé
  type WorldView = 'habitants' | 'economie' | 'prix';
  const [view, setViewRaw] = useState<WorldView>(() => {
    try { const v = localStorage.getItem('kz-monde'); if (v === 'habitants' || v === 'economie' || v === 'prix') return v; } catch { /* stockage indisponible */ }
    return 'habitants';
  });
  const setView = (v: WorldView) => { setViewRaw(v); try { localStorage.setItem('kz-monde', v); } catch { /* ignoré */ } };
  const [sid, setSid] = useState<string>(state.settlements[settlementIdOf(state, p.locationId)] ? settlementIdOf(state, p.locationId) : state.settlementOrder[0]);
  const st = state.settlements[sid];
  const pop = residents(state, sid);
  const manor = state.businesses[st.manorId];
  const hist = st.history.slice(-12);
  const day = toDate(state.time).day;
  // vingt-deux habitants tenaient deux écrans de téléphone : les huit premiers, puis un bouton ; les morts repliés
  const [everyone, setEveryone] = useState('');
  const CENSUS_SHOWN = 8;
  const folk = everyone === sid || pop.length <= CENSUS_SHOWN + 2 ? pop : pop.slice(0, CENSUS_SHOWN);
  const dead = state.characterOrder.filter(id => !state.characters[id].alive && settlementIdOf(state, state.characters[id].homeId) === sid);
  return (
    <div>
      <div className="seg">
        {state.settlementOrder.map(id => <button key={id} className={sid === id ? 'on' : ''} onClick={() => setSid(id)}>{state.settlements[id].name.split('-sur-')[0]}</button>)}
      </div>
      <p className="muted small">{st.specialty}</p>
      {activeIncidents(state, sid).map(i => (
        <p key={i.id} className={`incident-chip ${i.kind}`}><b>{INCIDENT_NAMES[i.kind]}</b> — {INCIDENT_EFFECTS[i.kind]}{i.toDay > day ? ` · encore ${i.toDay - day} j` : ''}</p>
      ))}
      <div className="village-stats">
        <div><span>Prospérité</span><b>{st.prosperity}</b><Spark values={hist.map(h => h.prosperity)} /></div>
        <div><span>Habitants</span><b>{pop.length}</b></div>
        <div><span>Employés</span><b>{pop.filter(c => c.employerId).length}</b></div>
        <div><span>Chemins</span><b>{Math.round(st.infrastructure)}/100</b></div>
        <div><span>Trésor</span><b>{manor.treasury} d</b></div>
      </div>
      <div className="seg">
        <button className={view === 'habitants' ? 'on' : ''} onClick={() => setView('habitants')}>Habitants</button>
        <button className={view === 'economie' ? 'on' : ''} onClick={() => setView('economie')}>Établissements</button>
        <button className={view === 'prix' ? 'on' : ''} onClick={() => setView('prix')}>Prix de la région</button>
      </div>
      {view === 'habitants' && (<>
        <ul className="census">
          {folk.map(c => (
            <li key={c.id}>
              <i style={{ background: ACTIVITY_COLOR[c.activity.kind] }} />
              <div><b>{fullName(c)}</b>{c.spouseId ? ' ⚭' : ''} <span className="muted small">{c.age < 14 ? 'Enfant' : professionName(c)}, {c.age} ans · {moodOf(c)}</span>
                <div className="small">{c.activity.kind === 'ambush' ? 'Absent' : c.activity.note} — <span className="muted">{c.activity.kind === 'ambush' ? '?' : state.locations[c.locationId].name}</span></div>
                <div className="small muted">Ambition : {ambitionLabel(state, c)}</div></div>
            </li>
          ))}
        </ul>
        {folk.length < pop.length && <button className="btn sm ghost more-people" onClick={() => setEveryone(sid)}>Voir les {pop.length - folk.length} autres</button>}
        {dead.length > 0 && <Section id="monde-morts" title="Au cimetière" hint={String(dead.length)}>
          <ul className="census">{dead.map(id => (
            <li key={id} className="dead"><i /><div><b>{fullName(state.characters[id])}</b> <span className="muted small">† {state.characters[id].activity.note}</span></div></li>
          ))}</ul>
        </Section>}
      </>)}
      {view === 'economie' && (
        <ul className="biz-list">
          {businessesIn(state, sid).map(b => (
            <li key={b.id}>
              <div className="rel-row-head"><b>{b.name}</b><span>{b.treasury} d</span></div>
              <div className="muted small">{b.ownerId ? (b.ownerId === p.id ? 'À toi' : fullName(state.characters[b.ownerId])) : 'Intendance'} · {b.employees.length}/{b.maxWorkers} employés · {b.wage} d/h{b.founded !== undefined ? ` · fondé le jour ${b.founded + 1}` : ''}</div>
              <div className="small">{(Object.keys(b.stock) as ItemId[]).map(i => `${ITEM_ICON[i]} ${b.stock[i]}`).join('  ') || 'Aucun stock'}</div>
            </li>
          ))}
        </ul>
      )}
      {view === 'prix' && (
        <div>
          <p className="muted small">Ce que tu sais des prix : relevés lors de ton dernier passage dans chaque localité. Les prix changent pendant ton absence.</p>
          <div className="table-scroll">
            <table className="prices region-prices">
              <thead><tr><th>Bien</th>{state.settlementOrder.map(id => <th key={id}>{state.settlements[id].name.split('-sur-')[0]}<div className="muted small">{state.priceBook[id] ? (state.priceBook[id].day === day ? "aujourd'hui" : `il y a ${day - state.priceBook[id].day} j`) : 'jamais visité'}</div></th>)}</tr></thead>
              <tbody>
                {ITEM_IDS.map((i: ItemId) => {
                  const vals = state.settlementOrder.map(id => state.priceBook[id]?.prices[i]);
                  const known = vals.filter((v): v is number => v !== undefined);
                  const lo = Math.min(...known), hi = Math.max(...known);
                  return <tr key={i}><td title={ITEMS[i].name}>{ITEM_ICON[i]}<span className="price-item"> {ITEMS[i].name}</span></td>{vals.map((v, k) => <td key={k} className={known.length > 1 && v === lo ? 'ok' : known.length > 1 && v === hi ? 'ko' : ''}>{v ?? '—'}{v !== undefined ? ' d' : ''}</td>)}</tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/** Garnison de la maison du joueur : lever et renvoyer des soldats. */
function Garrison({ state, game }: { state: GameState; game: Game }) {
  const { act } = game;
  const house = houseOfPlayer(state)!;
  const p = state.characters[state.playerId];
  const over = !!state.gameOver;
  const soldiers = garrison(state, house);
  const guards = soldiersOf(state, house).filter(c => !c.isPlayer && c.profession !== 'soldat');
  const cap = garrisonCap(state, house);
  const cands = soldierRecruits(state).sort((a, b) => b.skills.combat - a.skills.combat);
  const here = state.settlements[settlementIdOf(state, p.locationId)];
  const affordable = house.treasury >= RETINUE_BOUNTY + SOLDIER_PAY;
  return (
    <Section id="pouvoir-garnison" className="fold-sub" title="Garnison" hint={`${soldiers.length} sur ${cap}${soldiers.length ? ` · ${soldiers.length * SOLDIER_PAY} d chaque lundi` : ''}`}>
      <Aide>Lève tes soldats parmi les adultes valides de la localité où tu te trouves (sans emploi, ou prêts à quitter leur place) : {RETINUE_BOUNTY} d de prime, puis {SOLDIER_PAY} d par semaine, payés par le trésor de la maison. Ils gardent tes terres, patrouillent contre les brigands et combattent dans tes guerres. Chaque terre tenue permet deux soldats de plus (12 au plus). Sans solde, ils désertent. Un travailleur qui ne t’est pas hostile peut quitter sa place pour te servir.</Aide>
      {guards.length > 0 && <p className="muted small">Gardes de l’intendance à ton service (payés par l’intendance) : {guards.map(c => fullName(c)).join(', ')}.</p>}
      <ul className="rel-list">
        {soldiers.map(c => (
          <li key={c.id}><div className="rel-row-head"><b>{fullName(c)}</b><span className="muted small">{c.mercenary ? 'mercenaire · ' : ''}santé {Math.round(c.health)} · combat {c.skills.combat}{c.gear?.weapon ? ` · ${GEAR[c.gear.weapon.id].name}` : ''}{c.gear?.armor ? ` · ${GEAR[c.gear.armor.id].name}` : ''}</span>
            <button className="btn sm ghost" disabled={over} onClick={() => act(s => dismissSoldier(s, c.id))}>Renvoyer</button></div></li>
        ))}
      </ul>
      {soldiers.length < cap && (cands.length === 0
        ? <p className="small">Personne n’est disponible à {here.name} : les adultes valides y servent déjà, sont trop jeunes, malades, ou te sont hostiles. Essaie une autre localité, gagne l’estime des gens (audience, conversations, cadeaux), ou reviens après un lundi.</p>
        : <>
          <p className="small">Disponibles à {here.name}{affordable ? '' : ` — le trésor (${house.treasury} d) ne suffit pas : verse-lui de l’argent`} :</p>
          <ul className="rel-list">
            {cands.slice(0, 6).map(c => (
              <li key={c.id}><div className="rel-row-head"><b>{fullName(c)}</b><span className="muted small">{c.age} ans · combat {c.skills.combat} · force {c.attributes.force}{c.employerId ? ` · quittera ${leLieu(state.businesses[c.employerId]?.name)}` : ''}</span>
                <button className="btn sm" disabled={over || !affordable} onClick={() => act(s => raiseSoldier(s, c.id))}>Lever ({RETINUE_BOUNTY} d)</button></div></li>
            ))}
          </ul>
        </>)}
    </Section>
  );
}

/** Gouverner une terre de sa maison (phase 12). */
function Fief({ state, game, sid }: { state: GameState; game: Game; sid: string }) {
  const { act } = game;
  const st = state.settlements[sid];
  const p = state.characters[state.playerId];
  const here = settlementIdOf(state, p.locationId) === sid;
  const atManor = state.businesses[st.manorId]?.locationId === p.locationId;
  const house = houseOfPlayer(state)!;
  const day = toDate(state.time).day;
  const over = !!state.gameOver;
  const pct = Math.round(st.taxRate * 100);
  const audienceIn = st.audienceDay !== undefined ? 7 - (day - st.audienceDay) : 0;
  return (
    <Section id={`fief-${sid}`} className="fold-sub" title={`Fief : ${st.name}`} open={landsOf(state, house).length === 1} alert={st.unrest >= 50} hint={`impôt ${pct} % · grogne ${st.unrest}`}>
      <p className="muted small">Grogne {st.unrest} (estimée {computeUnrest(state, st)}) · prospérité {st.prosperity}</p>
      <div className="save-row">
        <span className="small">Impôt {pct} %</span>
        <button className="btn sm ghost" disabled={over || st.taxRate <= TAX_MIN} onClick={() => act(s => setFiefTax(s, sid, st.taxRate - 0.01))} aria-label={`Baisser l'impôt de ${st.name}`}>−1 %</button>
        <button className="btn sm ghost" disabled={over || st.taxRate >= TAX_MAX} onClick={() => act(s => setFiefTax(s, sid, st.taxRate + 0.01))} aria-label={`Relever l'impôt de ${st.name}`}>+1 %</button>
        <button className="btn sm" disabled={over || !atManor || audienceIn > 0} title={atManor ? 'Arbitrer la pire querelle, faire l’aumône aux plus pauvres (sur le trésor) ; la grogne s’apaise deux semaines' : `Rends-toi à l’intendance de ${st.name}`} onClick={() => act(holdAudience)}>
          Tenir audience (2 h){audienceIn > 0 ? ` · dans ${audienceIn} j` : ''}</button>
      </div>
      <Aide>L’impôt prélève chaque lundi une part de la caisse des ateliers ; l’intendance reverse 40 % à ta maison, et un tribut sur ses réserves. Chaque point d’impôt ajoute environ 2,5 points de grogne.</Aide>
      <ul className="rel-list">
        {WORK_IDS.map(id => {
          const w = WORKS[id];
          const built = st.works?.find(x => x.id === id);
          return (
            <li key={id}><div className="rel-row-head"><b>{w.name}</b>
              {built ? <span className="small">{built.ready <= day ? 'achevé' : `chantier : prêt dans ${built.ready - day} j`}</span>
                : <button className="btn sm" disabled={over || !here || house.treasury < w.cost} title={here ? w.effect : `Rends-toi à ${st.name} pour lancer le chantier`} onClick={() => act(s => buildWork(s, id))}>Bâtir ({w.cost} d)</button>}
            </div><div className="muted small">{w.effect} · {w.days} jours de chantier</div></li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Tournois de saison annoncés (phase 12). */
function Tourneys({ state, game }: { state: GameState; game: Game }) {
  const p = state.characters[state.playerId];
  const day = toDate(state.time).day;
  const list = (state.tourneys ?? []).filter(t => t.status !== 'done').sort((a, b) => a.day - b.day);
  const last = (state.tourneys ?? []).filter(t => t.status === 'done' && t.championId).sort((a, b) => b.day - a.day)[0];
  if (!list.length && !last) return null;
  const here = upcomingTourney(state, settlementIdOf(state, p.locationId));
  return (<Section id="pouvoir-tournois" title="Tournois" open={!!here && tourneyOpen(state, here)} alert={!!here && tourneyOpen(state, here)}
    hint={list[0] ? (list[0].day === day ? 'aujourd’hui' : `le prochain dans ${list[0].day - day} j`) : 'aucun d’annoncé'}>
    <ul className="rel-list">
      {list.map(t => (
        <li key={t.id}><div className="rel-row-head"><b>{tourneyName(state, t)}</b><span className="small">{t.day === day ? 'aujourd’hui, 8 h – 13 h' : `dans ${t.day - day} j`}</span></div>
          <div className="muted small">Prix : {t.purse} d plus les droits ({t.fee} d par concurrent) · duels courtois : le premier qui encaisse 25 points perd l’assaut. Un champion sans titre est armé écuyer.</div></li>
      ))}
    </ul>
    {here && tourneyOpen(state, here) && <button className="btn" disabled={!!state.gameOver || p.money < TOURNEY_FEE} onClick={() => game.act(enterTourney)}>Entrer en lice ({TOURNEY_FEE} d)</button>}
    {last && <p className="muted small">Dernier champion : {last.championId === p.id ? 'toi' : fullName(state.characters[last.championId!])} ({tourneyName(state, last)}).</p>}
  </Section>);
}

// congédier se confirme : un clic de trop faisait perdre la prime (playtest, C90)
function DismissButton({ game, c }: { game: Game; c: Character }) {
  const [ask, setAsk] = useState(false);
  const over = !!game.state.gameOver;
  if (!ask) return <button className="btn sm ghost" disabled={over} onClick={() => setAsk(true)}>Congédier</button>;
  return (
    <span className="ask-line"><span className="small">{c.mercenary ? 'Il reprendra la route, prime perdue. Congédier ?' : 'Congédier ?'}</span>
      <button className="btn sm danger" onClick={() => { setAsk(false); game.act(s => dismissManAtArms(s, c.id)); }}>Oui</button>
      <button className="btn sm ghost" autoFocus onClick={() => setAsk(false)}>Non</button></span>
  );
}

/** Story 035 : la compagnie franche, son contrat en cours ou la façon d'en signer un. */
function Compagnie({ state, men }: { state: GameState; men: number }) {
  const c = activeCondotta(state);
  if (c) {
    const house = state.orgs[c.houseId];
    return <p className="small">⚔ Ta compagnie sert {leLieu(house?.name ?? 'une maison')} pour la guerre : {c.battles} bataille{c.battles > 1 ? 's' : ''}, {c.earned} d de solde, {c.ransoms} d de rançons. Prochaine solde : {battlePay(companyMen(state).length, false)} d, {battlePay(companyMen(state).length, true)} d si vous gagnez.</p>;
  }
  if (!activeWar(state)) return null;
  return <p className="muted small">⚔ Une guerre est en cours. Avec au moins {COMPAGNIE.minMen} hommes d’armes{men < COMPAGNIE.minMen ? ` (tu en as ${men})` : ''}, loue ta compagnie à l’un des seigneurs (ouvre son dialogue) : {COMPAGNIE.captainPay} d pour toi et {COMPAGNIE.manPay} d par homme après chaque bataille, la moitié en plus si vous gagnez, et {COMPAGNIE.ransom} d de rançon par prisonnier. Une guerre se joue souvent en deux ou trois batailles : des hommes engagés pour elle seule coûtent presque ce qu’ils rapportent.</p>;
}

/** Story 036 : les secrets dont le joueur peut se servir (chantage, vente au seigneur, dénonciation). */
function Dossier({ state }: { state: GameState }) {
  const secrets = playerSecrets(state);
  return (<Section id="pouvoir-dossier" title="Ton dossier" hint={secrets.length ? `${secrets.length} secret${secrets.length > 1 ? 's' : ''}` : 'aucun secret'} open={secrets.length > 0}>
    {secrets.length === 0 && <p className="muted small">Aucun secret. Ouvre le dialogue d’un habitant et file-le trois heures : tu découvriras peut-être sa bande, ses larcins ou pire. Un secret se monnaie (faire chanter son auteur), se vend au seigneur (la moitié de sa valeur) ou se dénonce gratuitement.</p>}
    {secrets.length > 0 && <ul className="rel-list">
      {secrets.map(s => {
        const a = state.characters[s.actorId];
        const known = knowersOf(state, s.id);
        return <li key={s.id}><div className="rel-row-head"><b>{fullName(a)}</b><span className="muted small">{KIND_LABEL[s.kind]} · {OMBRE.values[s.kind]} d{s.kind === 'theft_caught' || known >= OMBRE.maxKnowers ? ' · trop connu pour un chantage' : ''}</span></div></li>;
      })}
    </ul>}
  </Section>);
}

function Pouvoir({ state, game }: { state: GameState; game: Game }) {
  const p = state.characters[state.playerId];
  const { act } = game;
  const myGang = gangOf(state);
  const men = retinue(state);
  const recruits = recruitsHere(state);
  const over = !!state.gameOver;
  const houses = orgList(state, 'house');
  const known = p.knownEvents.map(id => getEvent(state, id)).filter((e): e is WorldEvent => !!e);
  const gangIds = new Set(known.filter(e => (e.type === 'ambush' || e.type === 'racket' || e.type === 'vandalism' || e.type === 'recruit') && e.data?.gang).map(e => String(e.data!.gang)));
  // un brigand rencontré sur la route révèle aussi l'existence de sa bande
  for (const o of orgList(state, 'gang')) if (known.some(e => e.type === 'ambush' && e.targetId === p.id)) gangIds.add(o.id);
  const myOrgs = orgList(state).filter(o => o.members.includes(p.id));
  return (
    <div className="pouvoir">
      {myOrgs.length > 0 && <p className="goal">Ton rang : {myOrgs.map(o => `${rangMot(o.roles[p.id], p.sex)} ${deLieu(o.name)}`).join(', ')}</p>}
      {plotView(state) && <Plot game={game} />}
      {(() => {
        const mine = houseOfPlayer(state);
        if (!mine) return p.title ? (<Section id="pouvoir-maison" title="Ta maison" open hint="à fonder">
          <p className="muted small">Ton titre te permet de lever bannière : {HOUSE_FOUNDING} d pour doter son trésor. Tes hommes d’armes en deviennent les soldats (soldés chaque semaine par la maison), ton conjoint et ton héritier en sont membres. Sans terre, il faudra conquérir un fief.</p>
          <button className="btn sm" disabled={over || p.money < HOUSE_FOUNDING} onClick={() => act(foundHouse)}>Fonder ta maison ({HOUSE_FOUNDING} d)</button>
        </Section>) : null;
        const lands = landsOf(state, mine);
        const targets = warTargets(state);
        const war = activeWar(state, mine.id);
        return (<Section id="pouvoir-maison" title={mine.name} open alert={!!war} hint={war ? 'en guerre' : `trésor ${mine.treasury} d`}>
          <p className="muted small">Trésor {mine.treasury} d · {soldiersOf(state, mine).length} soldat{soldiersOf(state, mine).length > 1 ? 's' : ''} · terres : {lands.length ? lands.map(l => l.name).join(', ') : 'aucune (pas de tribut)'}{war ? ` · en guerre pour ${state.settlements[war.targetSettlementId].name} (${war.victories.attacker}–${war.victories.defender})` : ''}</p>
          <div className="save-row">
            <button className="btn sm ghost" disabled={over || p.money < 1} onClick={() => act(s => houseTreasury(s, 50))}>Verser 50 d</button>
            <button className="btn sm ghost" disabled={over || mine.treasury < 1} onClick={() => act(s => houseTreasury(s, -50))}>Prendre 50 d</button>
          </div>
          <Garrison state={state} game={game} />
          {lands.map(st => <Fief key={st.id} state={state} game={game} sid={st.id} />)}
          {!war && targets.length > 0 && <div className="save-row">{targets.map(id => (
            <button key={id} className="btn sm danger" disabled={over || !!activeWar(state)} title={`Contre ${leLieu(state.orgs[state.settlements[id].lordHouseId]?.name)}`} onClick={() => act(s => declareWar(s, id))}>Revendiquer {state.settlements[id].name}</button>
          ))}</div>}
          <Aide>Une bataille chaque lundi ; deux victoires prennent la place. Toi, tes soldats et tes hommes d’armes y combattez. Conquise, une terre paie tribut à ta maison — et son ancienne maison voudra la reprendre.</Aide>
        </Section>);
      })()}
      <Section id="pouvoir-hommes" title="Tes hommes d’armes" open={men.length > 0} hint={`${men.length} sur ${retinueCap(p, state)}${men.length ? ` · ${men.length * RETINUE_PAY} d par jour` : ''}`}>
      {men.length === 0 && <p className="muted small">{houseOfPlayer(state) ? 'Ton escorte personnelle, payée de ta bourse (les soldats de ta maison se lèvent plus bas, dans « Garnison »). ' : ''}Aucun. Engage un adulte sans emploi qui habite la localité, présent au même endroit que toi (ouvre son dialogue), ou un mercenaire de passage à l’auberge : {RETINUE_BOUNTY} d de prime pour un habitant, puis {RETINUE_PAY} d par jour. Tes hommes te suivent, se battent à tes côtés et dissuadent les brigands. Un écuyer en mène quatre, un conseiller six.</p>}
      {men.length > 0 && <p className="muted small">Solde : {men.length * RETINUE_PAY} d par jour. Sans solde, ils s’en vont. En embuscade, ceux qui sont près de toi combattent avec toi.</p>}
      <Compagnie state={state} men={men.length} />
      <ul className="rel-list">
        {men.map(c => (
          <li key={c.id}><div className="rel-row-head"><b>{fullName(c)}</b><span className="muted small">santé {Math.round(c.health)} · combat {c.skills.combat} · {state.locations[c.locationId]?.name}</span>
            <DismissButton game={game} c={c} /></div></li>
        ))}
      </ul>
      {recruits.length > 0 && men.length < retinueCap(p, state) && (<>
        <p className="small">Prêts à s’engager, ici :</p>
        <ul className="rel-list">
          {recruits.slice(0, 5).map(c => (
            <li key={c.id}><div className="rel-row-head"><b>{fullName(c)}</b><span className="muted small">{c.age} ans · combat {c.skills.combat}</span>
              <button className="btn sm" disabled={over || p.money < RETINUE_BOUNTY + RETINUE_PAY} onClick={() => act(s => hireManAtArms(s, c.id))}>Engager ({RETINUE_BOUNTY} d)</button></div></li>
          ))}
        </ul>
      </>)}
      {recruits.length === 0 && men.length < retinueCap(p, state) && (() => {
        const elsewhere = recruitsInTown(state).filter(c => state.locations[c.locationId]?.kind !== 'road').slice(0, 4);
        if (elsewhere.length === 0) return <p className="muted small">Personne, parmi les gens d’ici, n’est libre de s’engager pour l’instant : les sans-emploi ont tous un maître, une maison ou une affaire. Reste l’auberge, où logent des mercenaires de passage.</p>;
        return (<>
          <p className="small">Prêts à s’engager, ailleurs dans la localité :</p>
          <ul className="rel-list">
            {elsewhere.map(c => (
              <li key={c.id}><div className="rel-row-head"><b>{fullName(c)}</b><span className="muted small">{c.age} ans · {state.locations[c.locationId]?.name}</span>
                <button className="btn sm ghost" disabled={over} onClick={() => act(s => moveTo(s, c.locationId))}>Y aller</button></div></li>
            ))}
          </ul>
        </>);
      })()}
      {men.length < retinueCap(p, state) && <Sellswords game={game} />}
      </Section>
      <Couronne game={game} />
      <Tourneys state={state} game={game} />
      {myGang && (<>
        <Section id="pouvoir-bande" open title={`Ta bande : ${myGang.name}`} hint={myGang.leaderId === p.id ? 'tu la mènes' : `${myGang.members.length} membres`} alert={myGang.heat >= 70}>
        <p className="muted small">{myGang.members.length} membres · trésor {myGang.treasury} d · recherchée {myGang.heat >= 70 ? 'activement' : myGang.heat >= 30 ? 'un peu' : 'à peine'}. Ta part du butin tombe chaque lundi. Repaire : {state.settlements[myGang.seatId]?.name}.</p>
        <div className="save-row">
          <button className="btn sm danger" disabled={over} onClick={() => act(gangRaid)} title="6 h · si une caravane passe sur une route voisine du repaire, la bande l’attaque">Guetter la route (6 h)</button>
          {myGang.leaderId !== p.id && <button className="btn sm" disabled={over} onClick={() => act(challengeGangLeader)} title="Duel contre le chef, là où il se trouve : vainqueur, tu prends la tête (double part, racket sur ton ordre)">Défier le chef{myGang.leaderId ? ` (${state.characters[myGang.leaderId]?.firstName})` : ''}</button>}
          <button className="btn sm ghost" disabled={over} onClick={() => act(leaveGang)}>Quitter la bande</button>
        </div>
        </Section>
      </>)}
      <Dossier state={state} />
      <Section id="pouvoir-avis" title="Avis de recherche" open={state.wanted.some(w => w.characterId === p.id)} alert={state.wanted.some(w => w.characterId === p.id)}
        hint={state.wanted.some(w => w.characterId === p.id) ? 'ta tête est mise à prix' : state.wanted.length ? String(state.wanted.length) : 'personne'}>
      {/* on croisait un recherché à l'auberge sans savoir comment toucher la prime (playtest C47) */}
      <p className="muted small">Les gardes d’une maison n’arrêtent un recherché que sur ses terres. La prime revient à qui le met hors d’état de nuire quand il attaque sur la route.</p>
      {state.wanted.length === 0 && <p className="muted small">Personne n’est recherché.</p>}
      <ul className="rel-list">
        {state.wanted.map(w => (
          <li key={w.characterId}><div className="rel-row-head"><b className={w.characterId === p.id ? 'ko' : ''}>{w.characterId === p.id ? 'Toi' : fullName(state.characters[w.characterId])}</b><span>{w.bounty} d</span></div>
            <div className="muted small">{w.reason} · {state.orgs[w.houseId].name}</div></li>
        ))}
      </ul>
      </Section>
      <Section id="pouvoir-maisons" title="Maisons nobles" hint={String(houses.length)}>
      {houses.map(h => {
        const lord = h.leaderId ? state.characters[h.leaderId] : undefined;
        const heir = h.members.map(id => state.characters[id]).find(c => c?.alive && h.roles[c.id] === 'heritier');
        const lands = landsOf(state, h);
        return (
          <div key={h.id} className="house">
            <div className="rel-row-head"><b>{h.name}</b><span>{h.treasury} d</span></div>
            <div className="small">{lord ? `${lord.sex === 'F' ? 'Dame' : 'Sire'} ${fullName(lord)}` : 'Sans seigneur'}{heir ? ` · héritier : ${fullName(heir)}` : ''} · {soldiersOf(state, h).length} hommes d'armes</div>
            <ul className="lands">
              {lands.map(st => (
                <li key={st.id}>{st.name} — impôt {Math.round(st.taxRate * 100)} % · grogne <b className={st.unrest >= 60 ? 'ko' : ''}>{st.unrest}</b>{(st.revoltUntilDay ?? -1) >= toDate(state.time).day ? ' · en révolte' : ''}</li>
              ))}
            </ul>
            <div className="muted small">{Object.entries(h.relations).map(([id, v]) => `${state.orgs[id]?.name} : ${v > 20 ? 'amitié' : v > -20 ? 'neutralité' : v > -60 ? 'hostilité' : 'haine'} (${v})`).join(' · ')}</div>
          </div>
        );
      })}
      </Section>
      <Section id="pouvoir-guerres" title="Guerres" open={!!activeWar(state)} alert={!!activeWar(state)} hint={activeWar(state) ? 'on se bat' : 'la région est en paix'}>
      {state.wars.length === 0 && <p className="muted small">La région est en paix.</p>}
      {state.wars.map(w => (
        <p key={w.id} className="small">{w.status === 'active' ? '⚔' : '🕊'} {state.orgs[w.attackerId].name} contre {state.orgs[w.defenderId].name} pour {state.settlements[w.targetSettlementId].name} — {w.status === 'active' ? `${w.victories.attacker}–${w.victories.defender} après ${w.battles} bataille${w.battles > 1 ? 's' : ''}` : w.outcome}</p>
      ))}
      </Section>
      <Section id="pouvoir-guildes" title="Guildes" hint={String(orgList(state, 'guild').length)}>
      {orgList(state, 'guild').map(g => (
        <p key={g.id} className="small"><b>{g.name}</b> · {g.members.map(id => state.characters[id]?.firstName).filter(Boolean).join(', ')} · caisse {g.treasury} d · cotisation {g.dues} d/sem.</p>
      ))}
      </Section>
      <Section id="pouvoir-bandes" title="Bandes" hint={gangIds.size ? String(gangIds.size) : 'aucune connue'}>
      {gangIds.size === 0 && <p className="muted small">Tu n’as entendu parler d’aucune bande organisée.</p>}
      {[...gangIds].map(id => state.orgs[id]).filter(Boolean).map(g => {
        const suspects = [...new Set(known.filter(e => e.data?.gang === g.id || e.type === 'recruit').map(e => e.actorId).filter((x): x is string => !!x && g.members.includes(x)))];
        return <p key={g.id} className="small"><b>{g.dissolved ? `${g.name} (dispersée)` : 'Une bande sévit sur les routes'}</b>{suspects.length ? ` · membres connus : ${suspects.map(x => fullName(state.characters[x])).join(', ')}` : ' · membres inconnus'}</p>;
      })}
      </Section>
    </div>
  );
}

/** Story 037 : élever ses enfants (voie, temps passé ensemble, fiançailles). */
function Enfants({ game }: { game: Game }) {
  const kids = myChildren(game.state).filter(c => !c.spouseId && (c.age < 14 || c.age <= 30));
  if (!kids.length) return null;
  const free = kids.filter(needsPath).length;
  return (<Section id="famille-enfants" title="Élever tes enfants" open={kids.some(c => c.age < 14)} alert={free > 0} hint={free > 0 ? `${free} sans voie` : String(kids.length)}>
    <Aide>De 6 à 13 ans, choisis leur voie : chaque voie coûte une pension le lundi et leur apprend un métier. Passe du temps avec eux : à 14 ans, cela corrige un défaut ou en donne un. Dès 8 ans, tu peux les promettre à un parti contre une dot ; les noces ont lieu à 16 ans.</Aide>
    <ul className="rel-list enfants">{kids.map(c => <ChildCard key={c.id} game={game} c={c} alone={kids.length <= 2} />)}</ul>
  </Section>);
}

/** Un enfant en âge d'apprendre (6 à 13 ans) encore au foyer : une voie l'attend. */
function needsPath(c: Character): boolean {
  return c.age >= 6 && c.age < 14 && (c.upbringing?.path ?? 'foyer') === 'foyer';
}

function ChildCard({ game, c, alone }: { game: Game; c: Character; alone: boolean }) {
  const { state, act } = game;
  const over = !!state.gameOver;
  const opts = placementOptions(state, c.id);
  const u = c.upbringing;
  const key = (path: UpbringingPath, placeId?: string) => `${path}|${placeId ?? ''}`;
  const current = key(u?.path ?? 'foyer', u?.placeId);
  const [choice, setChoice] = useState(current);
  const chosen = opts.find(o => key(o.path, o.placeId) === choice);
  const matches = matchCandidates(state, c.id);
  const [match, setMatch] = useState('');
  const partner = match ? state.characters[match] : undefined;
  const [breaking, setBreaking] = useState(false);
  const promised = c.betrothedTo ? state.characters[c.betrothedTo] : undefined;
  const names = c.sex === 'F' ? TRAIT_NAMES_F : TRAIT_NAMES;
  const careWhy = c.age < 14 ? childTimeRefusal(state, c.id) : undefined;
  const f = c.sex === 'F';
  return (
    <li className="child-card"><Section id={`enfant-${c.id}`} className="fold-sub" title={fullName(c)} open={alone} alert={needsPath(c)}
      hint={`${c.age} ans · ${c.age < 14 ? pathLabel(state, c) : 'majeur' + (f ? 'e' : '')}`}>
      <div className="traits">{c.traits.map(t => <span key={t} className={FLAWS.includes(t) ? 'trait flaw' : 'trait'}>{names[t]}</span>)}</div>
      {u?.outcome && <p className="muted small">{u.outcome}</p>}
      {c.age < 14 && <>
        <div className="child-row">
          <select aria-label={`Voie de ${c.firstName}`} value={choice} onChange={e => setChoice(e.target.value)} disabled={over}>
            {opts.map(o => <option key={key(o.path, o.placeId)} value={key(o.path, o.placeId)} disabled={!!o.refusal}>{o.label}{o.pension ? ` · ${o.pension} d/sem.` : ''}</option>)}
          </select>
          <button className="btn sm" disabled={over || choice === current || !chosen || !!chosen.refusal} onClick={() => chosen && act(s => placeChild(s, c.id, chosen.path, chosen.placeId))}>Placer</button>
        </div>
        {chosen && choice !== current && <p className="muted small">{chosen.refusal ?? (chosen.teaches ? `Apprend : ${chosen.teaches.toLowerCase()}. ${pathGoal(chosen.path, c.sex)}` : 'Ne coûte rien, mais n’apprend rien de plus.')}</p>}
        <div className="card-line">
          <div className="muted small">Moments passés ensemble : {u?.care ?? 0}/{EDUCATION.careGood}{(u?.care ?? 0) < EDUCATION.careLow ? ` (moins de ${EDUCATION.careLow} : risque de défaut)` : ''}</div>
          <button className="btn sm ghost" disabled={!!careWhy} title={careWhy ?? `${EDUCATION.careMinutes} min`} onClick={() => act(s => spendTime(s, c.id))}>Passer une heure</button>
        </div>
      </>}
      {promised ? (
        <div className="card-line">
          <div className="muted small">Promis{f ? 'e' : ''} à <b>{fullName(promised)}</b> ({promised.age} ans) : noces à {EDUCATION.weddingAge} ans.</div>
          {breaking
            ? <span><button className="btn sm danger" onClick={() => { setBreaking(false); act(s => breakBetrothal(s, c.id)); }}>Rompre</button> <button className="btn sm ghost" onClick={() => setBreaking(false)}>Non</button></span>
            : <button className="btn sm ghost" disabled={over} onClick={() => setBreaking(true)}>Rompre…</button>}
        </div>
      ) : c.age >= EDUCATION.betrothMinAge && matches.length > 0 && (<>
        <div className="child-row">
          <select aria-label={`Parti pour ${c.firstName}`} value={match} onChange={e => setMatch(e.target.value)} disabled={over}>
            <option value="">— un parti —</option>
            {matches.map(o => <option key={o.id} value={o.id}>{fullName(o)} ({o.age} ans) · dot {dowryFor(state, o)} d</option>)}
          </select>
          <button className="btn sm" disabled={over || !partner || !!betrothRefusal(state, c.id, partner.id)} onClick={() => partner && act(s => betroth(s, c.id, partner.id))}>Fiancer</button>
        </div>
        {partner && <p className="muted small">{betrothRefusal(state, c.id, partner.id) ?? `Dot de ${dowryFor(state, partner)} d, versée à la famille ${partner.lastName}.`}</p>}
      </>)}
    </Section></li>
  );
}

function Famille({ game, onTalk }: { game: Game; onTalk: (id: string) => void }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const spouseC = p.spouseId ? state.characters[p.spouseId] : undefined;
  const expecting = p.pregnantUntil !== undefined ? p : spouseC?.pregnantUntil !== undefined ? spouseC : undefined;
  const today = toDate(state.time).day;
  const options = heirOptions(state);
  const willed = state.dynasty.designatedHeir ? state.characters[state.dynasty.designatedHeir] : undefined;
  const person = (id: string, role: string) => {
    const c = state.characters[id];
    if (!c) return null;
    const here = c.alive && c.locationId === p.locationId;
    return (
      <li key={id + role} className={c.alive ? '' : 'dead'}>
        <div className="rel-row-head">
          <button className="link" disabled={!here} onClick={() => here && onTalk(id)}>{fullName(c)}</button>
          <span className="muted small">{role}</span>
        </div>
        <div className="mini-bars">
          {c.alive ? <>
            <span>{c.age} ans</span>
            <span>{c.age < 14 ? (c.upbringing && c.upbringing.path !== 'foyer' ? pathLabel(state, c) : 'Enfant') : professionName(c)}</span>
            <span className={c.needs.hunger > 60 ? 'ko' : ''}>faim {Math.round(c.needs.hunger)}</span>
            <span className="muted">{state.locations[c.locationId].name}</span>
          </> : <span>† {c.activity.note}</span>}
        </div>
      </li>
    );
  };
  const suitors = Object.entries(state.characters)
    .filter(([id, c]) => id !== p.id && c.alive && (c.relations[p.id]?.romance ?? 0) > 0)
    .sort((a, b) => (b[1].relations[p.id]!.romance ?? 0) - (a[1].relations[p.id]!.romance ?? 0)).slice(0, 5);
  const siblingIds = [...new Set(p.parentIds.flatMap(pid => state.characters[pid]?.childIds ?? []))].filter(id => id !== p.id);
  return (
    <div className="famille">
      <p className="goal">Lignée {state.dynasty.name} · génération {state.dynasty.generation}{expecting ? ` · un enfant est attendu dans ${Math.max(0, expecting.pregnantUntil! - today)} jours` : ''}</p>
      {spouseC?.alive && spouseC.sex !== p.sex && (
        <div className="card-line">
          <div><b>Agrandir la famille</b><div className="muted small">{expecting ? `${expecting.isPlayer ? 'Tu attends' : `${expecting.firstName} attend`} un enfant.` : 'Le soir, au foyer, avec ton conjoint présent, le ventre plein. Une chance sur trois chaque soir.'}</div></div>
          <button className="btn sm" disabled={!!state.gameOver || !!expecting} onClick={() => act(tryForChild)}>Avoir un enfant</button>
        </div>
      )}
      <Section id="famille-foyer" title="Foyer" open hint={[p.spouseId ? 'marié' + (p.sex === 'F' ? 'e' : '') : 'célibataire', p.childIds.length ? `${p.childIds.length} enfant${p.childIds.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}>
      <ul className="rel-list">
        {p.spouseId ? person(p.spouseId, p.sex === 'F' || state.characters[p.spouseId].sex === 'M' ? 'Conjoint' : 'Conjointe') : <li className="muted small">Tu n’es pas marié. Fais ta cour à quelqu’un qui t’apprécie (onglet de dialogue).</li>}
        {p.childIds.map(id => person(id, state.characters[id]?.sex === 'F' ? 'Fille' : 'Fils'))}
      </ul>
      {p.childIds.some(id => state.characters[id]?.alive && state.characters[id].age < 14) && <p className="muted small">Tes enfants mangent ce que ton foyer leur donne : garde du pain, ou de quoi en acheter.</p>}
      </Section>
      <Enfants game={game} />
      {(p.parentIds.length > 0 || siblingIds.length > 0) && <Section id="famille-parents" title="Parents" hint={String(p.parentIds.length + siblingIds.length)}>
      <ul className="rel-list">
        {p.parentIds.map(id => person(id, state.characters[id]?.sex === 'F' ? 'Mère' : 'Père'))}
        {siblingIds.map(id => person(id, state.characters[id]?.sex === 'F' ? 'Sœur' : 'Frère'))}
      </ul>
      </Section>}
      {!p.spouseId && suitors.length > 0 && (<>
        <Section id="famille-attirances" title="Attirances" open hint={String(suitors.length)}>
        <ul className="rel-list">
          {suitors.map(([id, c]) => <li key={id}><div className="rel-row-head"><b>{fullName(c)}</b><span>{c.relations[p.id]!.romance}/100</span></div></li>)}
        </ul>
        </Section>
      </>)}
      <Section id="famille-testament" title="Testament" hint={willed?.alive ? fullName(willed) : 'selon la coutume'}>
      <p className="muted small">{willed?.alive ? <>Ton héritier désigné : <b>{fullName(willed)}</b>. Il reçoit tes biens et tes affaires, et sera le premier à pouvoir reprendre ta lignée{willed.age < 14 ? ' une fois majeur' : ''}.</> : 'Aucun testament : la coutume désigne l’héritier (enfants adultes, conjoint, enfants mineurs, puis parents).'}</p>
      {options.length > 0 && (
        <div className="testament">
          <select aria-label="Héritier désigné" value={willed?.alive ? willed.id : ''} onChange={e => act(s => designateHeir(s, e.target.value || undefined))} disabled={!!state.gameOver}>
            <option value="">— selon la coutume —</option>
            {options.map(c => <option key={c.id} value={c.id}>{fullName(c)} ({c.age} ans{c.id === p.spouseId ? ', conjoint' : p.childIds.includes(c.id) ? ', enfant' : ''})</option>)}
          </select>
        </div>
      )}
      </Section>
      <Section id="famille-lignee" title="Lignée" hint={`génération ${state.dynasty.generation}`}>
      <ol className="journal">
        {state.dynasty.heads.map(h => {
          const c = state.characters[h.id];
          return <li key={h.id}><span className="j-time">{formatDate(h.from).split(' ').slice(1).join(' ')}{h.to !== undefined ? ` → ${formatDate(h.to).split(' ').slice(1).join(' ')}` : ' → aujourd’hui'}</span><span>{fullName(c)}{c.alive ? '' : ` († ${c.age} ans)`}</span></li>;
        })}
      </ol>
      </Section>
      <Section id="famille-chronique" title="Chronique de la lignée" hint={(state.chronicle ?? []).length ? `${state.chronicle!.length} fait${state.chronicle!.length > 1 ? 's' : ''}` : 'vide'}>
      {(state.chronicle ?? []).length === 0
        ? <p className="muted small">Rien encore n’est digne d’être consigné. Les grands moments de ta vie (rangs, promesses tenues ou trahies, noces, naissances, titres) s’inscriront ici.</p>
        : <ol className="journal chronicle">
          {(state.chronicle ?? []).slice().reverse().slice(0, 40).map((e, i) => (
            <li key={i}><span className="j-time">{formatDate(e.time).split(' ').slice(1).join(' ')} · gén. {e.generation}</span><span>{e.text}</span></li>
          ))}
        </ol>}
      </Section>
    </div>
  );
}

function Requetes({ state, onTalk, act }: { state: GameState; onTalk: (id: string) => void; act: Game['act'] }) {
  const p = state.characters[state.playerId];
  const rank = socialRank(state);
  const day = toDate(state.time).day;
  const where = (id: string) => { // la localité aussi quand ce n'est pas la tienne : « Hostellerie du Lion d'Or » seule ne dit pas où aller (playtest C31)
    const c = state.characters[id];
    if (!c) return '?';
    const sid = settlementIdOf(state, c.locationId);
    const town = sid !== settlementIdOf(state, p.locationId) ? state.settlements[sid]?.name : undefined;
    return `${state.locations[c.locationId]?.name ?? '?'}${town ? `, à ${town}` : ''}`;
  };
  /** Comme `where`, dans une phrase : « à la Halle du Marché », « sur le Grand Chemin », « à l’Hostellerie du Lion d’Or, à Port-Morin » (C2). */
  const whereAt = (id: string) => {
    const c = state.characters[id];
    if (!c) return 'quelque part';
    const sid = settlementIdOf(state, c.locationId);
    const town = sid !== settlementIdOf(state, p.locationId) ? state.settlements[sid]?.name : undefined;
    return `${ouLieu(state.locations[c.locationId])}${town ? `, à ${town}` : ''}`;
  };
  const who = (id: string) => {
    const c = state.characters[id];
    const here = c?.alive && c.locationId === p.locationId;
    // dans la même localité, le nom mène à la personne et ouvre la conversation : on ne la poursuit plus
    // d'un lieu à l'autre pendant qu'elle se déplace (playtest C35)
    const near = !here && c?.alive && !state.gameOver && settlementIdOf(state, c.locationId) === settlementIdOf(state, p.locationId);
    const go = () => {
      act(s => moveTo(s, c!.locationId));
      if (!state.encounter && state.characters[id]?.locationId === state.characters[state.playerId].locationId) onTalk(id);
    };
    return <button className="link" disabled={!here && !near} onClick={() => here ? onTalk(id) : near && go()} title={here ? 'Lui parler' : near ? `Aller ${whereAt(id)} et lui parler` : `Se trouve ${whereAt(id)}`}>{c ? fullName(c) : '?'}</button>;
  };
  const left = (d: number) => d - day <= 0 ? 'dernier jour' : d - day === 1 ? '1 j restant' : `${d - day} j restants`;
  const accepted = acceptedQuests(state);
  const offers = openOffers(state);
  const done = quests(state).filter(q => q.status === 'reussie' || q.status === 'echouee').slice(-6).reverse();
  return (
    <div className="requetes">
      <div className="rank-box">
        <div className="tb-sub">Ton rang dans la société · {rank.level + 1} sur 7</div>{/* « Artisan » seul, sans dire ce que c'était (playtest C103) */}
        <div className="rank-name">{rank.name}</div>
        <div className="rank-steps" aria-label={`Rang ${rank.level + 1} sur 7`}>{Array.from({ length: 7 }, (_, i) => <i key={i} className={i <= rank.level ? 'on' : ''} />)}</div>
        {rank.next && <p className="small">Pour devenir <b>{rank.next.name.toLowerCase()}</b> : {rank.next.needs.join(' ; ')}.</p>}
        <p className="muted small">Promesses tenues : {state.questsKept ?? 0} · non tenues : {(state.chronicle ?? []).filter(c => c.text.includes('manque à sa parole')).length}</p>
      </div>
      <AffairsHere state={state} act={act} where={whereAt} />
      <h4>Engagements ({accepted.length}/3)</h4>
      {accepted.length === 0 ? <p className="muted small">Aucune promesse en cours. Les habitants qui ont besoin de toi sont listés ci-dessous : va leur parler.</p> : (
        <ul className="quest-list">
          {accepted.map(q => (
            <li key={q.id} className="quest accepted">
              <div className="quest-head"><span className={`quest-kind ${q.kind}`}>{QUEST_NAMES[q.kind]}</span><span className="muted small">{left(q.deadlineDay)}</span></div>
              <div className="small">{q.text}</div>
              <div className="muted small">Pour {who(q.giverId)} ({where(q.giverId)}){q.targetId && <> · auprès de {who(q.targetId)} ({where(q.targetId)})</>}</div>
            </li>
          ))}
        </ul>
      )}
      <h4>Ils ont besoin de toi</h4>
      {offers.length === 0 ? <p className="muted small">Personne ne t’a rien demandé pour l’instant. Les requêtes naissent des besoins réels des habitants : pénuries, brouilles, rancunes, enfants affamés.</p> : (
        <ul className="quest-list">
          {offers.map(q => (
            <li key={q.id} className="quest">
              <div className="quest-head"><span className={`quest-kind ${q.kind}`}>{QUEST_NAMES[q.kind]}</span><span className="muted small">offre valable {left(q.deadlineDay)}</span></div>
              <div className="small">{q.text}</div>
              <div className="muted small">Parler à {who(q.giverId)} — {where(q.giverId)}</div>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && <><h4>Récemment</h4><ul className="quest-list">{done.map(q => <li key={q.id} className={`quest ${q.status}`}><span className={`quest-kind ${q.kind}`}>{QUEST_NAMES[q.kind]}</span> <span className="small">{q.status === 'reussie' ? 'Parole tenue' : 'Parole non tenue'} — {state.characters[q.giverId] ? fullName(state.characters[q.giverId]) : ''}</span></li>)}</ul></>}
    </div>
  );
}

function Carriere({ game }: { game: Game }) {
  const { state, act } = game;
  const c = careerStatus(state);
  if (!c) return null;
  const idx = GRADES.indexOf(c.grade);
  const sex = state.characters[state.playerId].sex;
  // Perrine est « ta patronne », pas « ton patron » (playtest du 15/12/2026, profil méthodique)
  const ownerId = state.businesses[c.contract.businessId]?.ownerId;
  const fem = !!ownerId && state.characters[ownerId]?.sex === 'F';
  const tonPatron = fem ? 'ta patronne' : 'ton patron';
  const pct = Math.min(100, Math.round(c.xp / c.xpNeeded * 100));
  const chance = Math.round(raiseChance(state, c.contract) * 100);
  return (
    <div className="career">
      <ol className="grades" aria-label={`Grade : ${gradeName(c.grade, sex)}`}>
        {GRADES.map((g, i) => <li key={g} className={i < idx ? 'past' : i === idx ? 'now' : ''}>{gradeName(g, sex)}</li>)}
      </ol>
      <div className="skill" title={`${Math.round(c.xp)} / ${Math.round(c.xpNeeded)} avant le prochain point`}>
        <span>{SKILL_NAMES[c.skill]}</span>
        <div className="gauge-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div className="gauge-fill" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#b8862f,#e3a83b)' }} /></div>
        <b>{c.level}</b>
      </div>
      <p className="muted small">{c.rate > 1 ? `Tu apprends ${c.rate.toLocaleString('fr-FR')} fois plus vite ici${c.grade === 'apprenti' ? ' (apprentissage)' : ` (${tonPatron} en sait plus que toi)`}.` : `Tu n’apprends plus rien de ${tonPatron} : seule la pratique te fait progresser.`}</p>
      {c.next ? (
        <div className="next-grade">
          <b>Pour passer {gradeName(c.next.grade, sex).toLowerCase()}</b> <span className="muted small">({c.next.wage} d/h)</span>
          <ul>{c.next.needs.map(n => <li key={n.label} className={n.ok ? 'ok' : ''}>{n.ok ? '✔' : '○'} {n.label}</li>)}</ul>
          <p className="muted small">La promotion est décidée à la revue du lundi, après une semaine où tu as fait tes heures.</p>
        </div>
      ) : <p className="small">Tu es au sommet de l’atelier : prime sur les bénéfices chaque lundi, et l’affaire te revient si {fem ? 'la patronne' : 'le patron'} meurt sans héritier.</p>}
      {c.grade !== 'apprenti' && (
        <button className="btn sm" disabled={!!state.gameOver || c.raiseInDays > 0} onClick={() => act(askRaise)}
          title={`Dépend de la confiance de ${tonPatron}, de ton ancienneté, de ta diplomatie et de la santé de la caisse`}>
          Demander une augmentation <small>{c.raiseInDays > 0 ? `dans ${c.raiseInDays} j` : `≈ ${chance} % · en personne`}</small>
        </button>
      )}
    </div>
  );
}
