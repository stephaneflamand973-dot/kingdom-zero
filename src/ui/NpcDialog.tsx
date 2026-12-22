import { useEffect, useRef, useState } from 'react';
import {
  gangContact, joinGang, soldierRecruits, raiseSoldier, houseOfPlayer, recruitsHere, recruitRefusal, hireManAtArms, dismissManAtArms, retinue, retinueCap, RETINUE_BOUNTY, RETINUE_PAY, muster, activeWar,
  acceptQuest, completeQuest, declineQuest, offerFrom, questActionsWith,
  court, kin, proposeMarriage, houseLedBy, petition, orgsOf, wantedFor, type PetitionKind,
  activeLoans, ambitionLabel, askLoan, businessInTrouble, canTalk, employerOf, fullName, getRelation, greeting, lendMoney, loanTerms,
  moodOf, ownedBusinesses, professionName, qty, relationLabel, talk, TRAIT_NAMES, TRAIT_NAMES_F, type TalkKind,
} from '../engine';
import { freeTalk, paroleInput, paroleRefusal, PAROLE, type ParoleTurn } from '../engine';
import { leLieu, takeOver, takeoverOffer } from '../engine';
import { becomePhysician, careChance, careFee, careRefusal, healerTitle, MEDECINE, needsCare, physicianRefusal, treat } from '../engine';
import { asylumRefusal, EGLISE, grantAsylum } from '../engine';
import { lendForWar, PRET_GUERRE, warLoanRefusal, warLoanRemaining } from '../engine';
import { activeCondotta, battlePay, companyMen, condottaRefusal, hireOutCompany } from '../engine';
import { blackmail, blackmailable, blackmailPrice, blackmailRefusal, KIND_LABEL, playerSecrets, saleRefusal, secretSaleOffer, sellSecrets, tail, tailChance, tailRefusal } from '../engine';
import { Crest } from './icons';
import { CrownCampaign, PlotTalk } from './Couronne';
import { retireSampleIf, sampleErrorText, useSample, type SampleError } from './sample';
import { useModal } from './a11y';
import { Section } from './Section';
import type { Game } from './useGame';

import { aLieu, deLieu } from '../engine';
const TALKS: { kind: TalkKind; label: string; hint: string }[] = [
  { kind: 'chat', label: 'Bavarder', hint: '20 min · Charisme, Diplomatie' },
  { kind: 'news', label: 'Demander les nouvelles', hint: '15 min · rumeurs connues' },
  { kind: 'compliment', label: 'Complimenter', hint: '5 min' },
  { kind: 'gift_bread', label: 'Offrir du pain', hint: '1 miche' },
  { kind: 'gift_coins', label: 'Donner 10 d', hint: '10 deniers' },
  { kind: 'ask_help', label: 'Demander de l’aide', hint: 'mendier un repas' },
  { kind: 'insult', label: 'Insulter', hint: 'conséquences durables' },
];

function Bar({ v, label }: { v: number; label: string }) {
  const pct = (v + 100) / 2;
  return (
    <div className="relbar" title={`${label} ${v}`}>
      <span>{label}</span>
      <div className="relbar-track"><div className="relbar-mid" /><div className={`relbar-fill ${v >= 0 ? 'pos' : 'neg'}`} style={v >= 0 ? { left: '50%', width: `${pct - 50}%` } : { left: `${pct}%`, width: `${50 - pct}%` }} /></div>
      <b>{v > 0 ? `+${v}` : v}</b>
    </div>
  );
}

export function NpcDialog({ game, npcId, onClose }: { game: Game; npcId: string; onClose: () => void }) {
  const { state, act } = game;
  const [last, setLast] = useState<string | null>(null);
  const n = state.characters[npcId];
  const p = state.characters[state.playerId];
  const r = getRelation(state, npcId, p.id);
  const err = canTalk(state, npcId);
  // un sans-emploi qu'on ne peut pas engager : dire pourquoi (playtest C66)
  const noRecruit = n && n.alive && n.profession === 'sans_emploi' && !n.employerId ? recruitRefusal(state, n) : undefined;
  const job = employerOf(state, n);
  const owned = ownedBusinesses(state, n);
  const iOwe = activeLoans(state, { borrowerId: p.id, lenderId: n.id }).reduce((s, l) => s + l.remaining, 0);
  const theyOwe = activeLoans(state, { borrowerId: n.id, lenderId: p.id }).reduce((s, l) => s + l.remaining, 0);
  const needsMoney = n.money < 30 || owned.some(b => businessInTrouble(b));
  const handOver = takeoverOffer(state, npcId);
  const run = (fn: Parameters<typeof act>[0]) => { const res = act(fn); setLast(res.message); };
  const ref = useModal<HTMLDivElement>(onClose);
  // ce qui presse passe avant le reste : un malade, un proscrit, un complot (story 040)
  const urgent = (<>
      {needsCare(n) && (() => {
        const why = careRefusal(state, npcId);
        const fee = careFee(p, n);
        const odds = `${Math.round(careChance(p) * 100)} % de réussite`;
        return (<>
          <h3 className="dialog-sub">Soins</h3>
          <p className="muted small">{n.sick > 0 ? `${n.firstName} a la fièvre` : `${n.firstName} est ${n.sex === 'F' ? 'blessée' : 'blessé'}`} (santé {Math.floor(n.health)}).{why ? ` ${why}` : ''}</p>
          <div className="talk-grid">
            <button className="btn" disabled={!!why} onClick={() => run(s => treat(s, npcId))}>Soigner<small>1 h · un remède · {odds}</small></button>
            {fee > 0 && <button className="btn ghost" disabled={!!why} onClick={() => run(s => treat(s, npcId, true))}>Soigner contre {fee} d<small>payé si le soin réussit · moins de gratitude</small></button>}
          </div>
        </>);
      })()}
      {(p.church?.rank ?? 0) >= 3 && wantedFor(state, npcId) && (() => {
        const why = asylumRefusal(state, npcId);
        return (<>
          <h3 className="dialog-sub">Asile</h3>
          <p className="muted small">{n.firstName} est recherché{n.sex === 'F' ? 'e' : ''} pour {wantedFor(state, npcId)!.reason}.{why ? ` ${why}` : ''}</p>
          <div className="talk-grid">
            <button className="btn" disabled={!!why} onClick={() => run(s => grantAsylum(s, npcId))}>Donner asile<small>{EGLISE.asylumDays} jours à l’abri des gardes · le seigneur s’en souviendra</small></button>
          </div>
        </>);
      })()}
    {!err && <PlotTalk game={game} lordId={npcId} run={run} />}
  </>);
  return (
    <div className="modal-back" onClick={onClose}>
      <div ref={ref} className="modal dialog" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Parler avec ${fullName(n)}`}>
        <button className="close" onClick={onClose} aria-label="Fermer">×</button>
        <div className="dialog-head">
          <Crest id={n.id} initials={n.firstName[0] + n.lastName[0]} size={58} />
          <div>
            <h2>{fullName(n)}</h2>
            <div className="muted">{professionName(n)}{owned.length ? ` · propriétaire ${owned.map(b => deLieu(b.name)).join(', ')}` : job ? ` · ${job.name}` : ''} · {n.age} ans</div>
            <div className="traits">{n.traits.map(t => <span key={t} className="trait">{(n.sex === 'F' ? TRAIT_NAMES_F : TRAIT_NAMES)[t]}</span>)}<span className="trait mood">{moodOf(n)}</span></div>
          </div>
        </div>
        {/* le résultat prend la place du salut, dans un bandeau collé en haut de la fenêtre : on le voit où qu'on
            soit dans la liste (C38) sans que la fenêtre défile ni que les boutons bougent sous le doigt (playtest C49) */}
        <p className={`greeting${last ? ' said' : ''}`} role="status">{last ?? `«\u00a0${greeting(state, n)}\u00a0»`}</p>
        <div className="rel-box">
          <div className="rel-title">Ce que {n.firstName} pense de toi : <strong>{relationLabel(r, n.sex)}</strong></div>
          <Bar v={r.affinity} label="Affinité" />
          <Bar v={r.trust} label="Confiance" />
          {(iOwe > 0 || theyOwe > 0) && <div className="debt-line">{iOwe > 0 && <span>Tu lui dois <b>{iOwe} d</b></span>}{theyOwe > 0 && <span>{n.firstName} te doit <b>{theyOwe} d</b></span>}</div>}
        </div>
        <p className="muted small">Activité : {n.activity.note} · Ambition : {ambitionLabel(state, n)}</p>
        {err ? <><p className="warn">{err}</p>{urgent}</> : (
          <>
            <div className="talk-grid">
              {TALKS.map(t => {
                const disabled = !!state.gameOver || (t.kind === 'gift_bread' && qty(p.inventory, 'bread') < 1) || (t.kind === 'gift_coins' && p.money < 10);
                return (
                  <button key={t.kind} className={`btn ${t.kind === 'insult' ? 'danger' : ''}`} disabled={disabled}
                    onClick={() => run(s => talk(s, npcId, t.kind))}>
                    {t.label}<small>{t.hint}</small>
                  </button>
                );
              })}
            </div>
            {urgent}
            <FreeTalk game={game} npcId={npcId} run={run} />
            <QuestBox game={game} npcId={npcId} run={run} />
            {handOver && (<>
              <h3 className="dialog-sub">Son affaire</h3>
              <div className="talk-grid">
                <button className="btn" disabled={!!state.gameOver || p.locationId !== n.locationId} onClick={() => run(s => takeOver(s, npcId))}>
                  Reprendre {leLieu(handOver.b.name)}
                  <small>{handOver.price ? `${handOver.price} d` : 'sans rien payer'} · {p.locationId === n.locationId ? `${n.firstName} reste à l’atelier` : `va voir ${n.firstName} sur place`}</small>
                </button>
              </div>
            </>)}
            {(gangContact(state, npcId) || recruitsHere(state).some(c => c.id === npcId) || n.captainId === p.id || soldierRecruits(state).some(c => c.id === npcId) || noRecruit) && (<>
              <h3 className="dialog-sub">Entre nous</h3>
              <div className="talk-grid">
                {gangContact(state, npcId) && <button className="btn danger" disabled={!!state.gameOver} onClick={() => run(s => joinGang(s, npcId))}>Demander à rejoindre {gangContact(state, npcId)!.name}<small>{n.firstName} te fait confiance · vie de hors-la-loi</small></button>}
                {soldierRecruits(state).some(c => c.id === npcId) && <button className="btn" disabled={!!state.gameOver} onClick={() => run(s => raiseSoldier(s, npcId))}>Lever comme soldat {deLieu(houseOfPlayer(state)!.name)}<small>{RETINUE_BOUNTY} d de prime et 40 d par semaine, sur le trésor</small></button>}
                {recruitsHere(state).some(c => c.id === npcId) && <button className="btn ghost" disabled={!!state.gameOver || retinue(state).length >= retinueCap(p, state)} onClick={() => run(s => hireManAtArms(s, npcId))}>Engager comme homme d’armes<small>{RETINUE_BOUNTY} d de prime, {RETINUE_PAY} d par jour</small></button>}
                {noRecruit && <button className="btn ghost" disabled>Engager comme homme d’armes<small>{noRecruit}</small></button>}
                {n.captainId === p.id && <button className="btn ghost" onClick={() => run(s => dismissManAtArms(s, npcId))}>Congédier<small>il retourne à la vie civile</small></button>}
              </div>
            </>)}
            {n.age >= 16 && <Shadow game={game} npcId={n.id} run={run} />}
            {houseLedBy(state, n.id) && <LordRequests game={game} lordId={n.id} run={run} />}
            {n.age >= 16 && p.age >= 16 && !kin(state, p, n) && (
              <Section id="parler-coeur" title="Cœur" open={!p.spouseId && (r.romance ?? 0) > 0} hint={n.spouseId ? (n.spouseId === p.id ? 'ton conjoint' : `marié${n.sex === 'F' ? 'e' : ''} à ${state.characters[n.spouseId].firstName}`) : p.spouseId ? 'libre' : `attirance ${Math.round(r.romance ?? 0)}`}>
                {n.spouseId !== p.id && <Bar v={Math.round(r.romance ?? 0)} label="Attirance" />}
                <div className="talk-grid">
                  <button className="btn ghost" disabled={!!state.gameOver || !!p.spouseId || !!n.spouseId} onClick={() => run(s => court(s, npcId))}>Faire la cour<small>30 min · Charisme</small></button>
                  {(p.church?.rank ?? 0) < 3 && <button className="btn ghost" disabled={!!state.gameOver || !!p.spouseId || !!n.spouseId} onClick={() => run(s => proposeMarriage(s, npcId))}>Demander en mariage<small>attirance 70, affinité 50</small></button>}
                </div>
              </Section>
            )}
            <Section id="parler-argent" title="Argent" hint={iOwe > 0 ? `tu lui dois ${iOwe} d` : theyOwe > 0 ? `te doit ${theyOwe} d` : needsMoney ? 'a besoin d’un prêt' : 'emprunter, prêter'}>
            <div className="talk-grid">
              {[20, 50, 100].map(amount => {
                const t = loanTerms(state, n, p, amount);
                return (
                  <button key={amount} className="btn ghost" disabled={!!state.gameOver} onClick={() => run(s => askLoan(s, npcId, amount))}
                    title={t.ok ? '' : t.reason}>
                    Emprunter {amount} d
                    <small>{t.ok ? `${t.totalDue} d en ${t.weeks} sem. (${Math.round(t.weeklyRate * 100)} %)` : 'refus probable'}</small>
                  </button>
                );
              })}
              <button className="btn ghost" disabled={!!state.gameOver || p.money < 20 || !needsMoney} onClick={() => run(s => lendMoney(s, npcId, 20))}
                title={needsMoney ? '' : `${n.firstName} n'a pas besoin d'argent`}>
                Prêter 20 d<small>{needsMoney ? '24 d rendus en 4 sem.' : 'pas dans le besoin'}</small>
              </button>
            </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

/** Story 036 : filer l'habitant, le faire chanter si l'on sait quelque chose sur lui. */
function Shadow({ game, npcId, run }: { game: Game; npcId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const n = state.characters[npcId];
  const mine = playerSecrets(state).filter(s => s.actorId === npcId);
  const tailWhy = tailRefusal(state, npcId);
  const canBlackmail = blackmailable(state, npcId).length > 0;
  const bmWhy = blackmailRefusal(state, npcId);
  return (<Section id="parler-ombre" title="L’ombre" open={mine.length > 0} hint={mine.length ? 'tu sais quelque chose' : `filer ${n.firstName}`}>
    {mine.length > 0 && <p className="muted small">Tu sais sur {n.firstName} : {mine.map(s => KIND_LABEL[s.kind]).join(', ')}.</p>}
    <div className="talk-grid">
      <button className="btn ghost" disabled={!!tailWhy} title={tailWhy} onClick={() => run(s => tail(s, npcId))}>Filer {n.firstName}<small>{tailWhy ?? `3 h · ${Math.round(tailChance(state, npcId) * 100)} % de passer inaperçu`}</small></button>
      {canBlackmail && <button className="btn danger" disabled={!!bmWhy} title={bmWhy} onClick={() => run(s => blackmail(s, npcId))}>Faire chanter<small>{bmWhy ?? `${blackmailPrice(state, npcId)} d pour ton silence · ${n.firstName} t’en voudra`}</small></button>}
    </div>
  </Section>);
}

/** Story 034 : prêter au trésor d'une maison en guerre ; le prêt en cours, s'il y en a un. */
function WarLoan({ game, lordId, run }: { game: Game; lordId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const house = houseLedBy(state, lordId)!;
  const war = activeWar(state, house.id);
  const mine = state.wars.filter(w => w.loan?.lenderId === state.playerId && w.loan.houseId === house.id && w.loan.status === 'active');
  if (!war && !mine.length) return null;
  const enemy = war ? state.orgs[war.attackerId === house.id ? war.defenderId : war.attackerId] : undefined;
  const offered = war && !war.loan;
  return (<Section id="parler-guerre" title="Financer la guerre" open hint={mine.length ? 'prêt en cours' : ''}>
    {mine.map(w => <p key={w.id} className="muted small">Ta créance : {warLoanRemaining(w.loan!)} d sur {w.loan!.due} · {w.status === 'active' ? 'remboursable à la paix' : 'la paix est faite, la maison rembourse chaque lundi'}{w.loan!.reward === 'défaite' ? ' · guerre perdue, pas de titre' : ''}</p>)}
    {offered && (<>
      <p className="muted small">L’argent va au trésor contre {enemy ? leLieu(enemy.name) : 'l’ennemi'} : soldes, recrues. Rendu avec un quart de plus à la paix ou dans {PRET_GUERRE.weeks} semaines. Si la maison gagne : écuyer dès {PRET_GUERRE.squireMin} d, conseiller dès {PRET_GUERRE.councilMin} d si tu es déjà son écuyer, et les droits du titre ({PRET_GUERRE.squireFee} ou {PRET_GUERRE.councilFee} d) sont pris sur ce qu’elle te doit. Si elle perd, ou si elle ne peut pas payer, tu y laisses ton argent.</p>
      <div className="talk-grid">
        {PRET_GUERRE.amounts.map(a => { const why = warLoanRefusal(state, lordId, a); return <button key={a} className="btn ghost" disabled={!!why} title={why} onClick={() => run(s => lendForWar(s, lordId, a))}>Prêter {a} d<small>{why ?? `rendu ${Math.round(a * (1 + PRET_GUERRE.interest))} d`}</small></button>; })}
      </div>
    </>)}
  </Section>);
}

function LordRequests({ game, lordId, run }: { game: Game; lordId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const p = state.characters[state.playerId];
  const house = houseLedBy(state, lordId)!;
  const soldier = orgsOf(state, p.id, 'house').some(h => h.roles[p.id] === 'soldat');
  const reqs: { k: PetitionKind; label: string; hint: string; show: boolean }[] = [
    { k: 'ecuyer', label: 'Demander à être fait écuyer', hint: 'combat 25 et son estime, ou 200 d', show: !p.title },
    { k: 'conseiller', label: 'Demander une charge de conseiller', hint: 'écuyer, affinité 35, confiance 30', show: p.title === 'ecuyer' },
    { k: 'enlist', label: 'S’engager dans la garnison', hint: '40 d/sem. pour 12 h de patrouille', show: !soldier },
    { k: 'denounce', label: 'Dénoncer les crimes connus', hint: 'avis de recherche', show: true },
    { k: 'lower_tax', label: 'Conseiller de baisser l’impôt', hint: 'ici', show: p.title === 'conseiller' },
    { k: 'raise_tax', label: 'Conseiller de relever l’impôt', hint: 'ici', show: p.title === 'conseiller' },
    { k: 'peace', label: 'Conseiller la paix', hint: 'en temps de guerre', show: p.title === 'conseiller' },
  ];
  return (
    <>
      <Section id="parler-requetes" title={`Requêtes ${aLieu(house.name)}`} open alert={!!wantedFor(state, p.id)} hint={wantedFor(state, p.id) ? 'tu es recherché' : ''}>
      <div className="talk-grid">
        {reqs.filter(r => r.show).map(r => (
          <button key={r.k} className="btn ghost" disabled={!!state.gameOver} onClick={() => run(s => petition(s, lordId, r.k))}>{r.label}<small>{r.hint}</small></button>
        ))}
        {healerTitle(p) && p.physicianOf !== house.id && (() => {
          const why = physicianRefusal(state, lordId);
          return <button className="btn ghost" disabled={!!why} title={why} onClick={() => run(s => becomePhysician(s, lordId))}>Proposer tes services de médecin<small>{why ?? `${MEDECINE.retainer} d chaque lundi, sur le trésor de la maison`}</small></button>;
        })()}
        {activeWar(state, house.id) && activeCondotta(state)?.houseId !== house.id && <button className="btn" disabled={!!state.gameOver || state.muster?.houseId === house.id} onClick={() => run(s => muster(s, house.id))}>Promettre ton épée pour la bataille<small>{state.muster?.houseId === house.id ? 'promesse donnée' : `toi et tes ${retinue(state).length} homme(s) d’armes, lundi`}</small></button>}
        {activeWar(state, house.id) && (() => {
          const hired = activeCondotta(state)?.houseId === house.id;
          const why = hired ? undefined : condottaRefusal(state, lordId);
          return <button className="btn" disabled={hired || !!why} title={why} onClick={() => run(s => hireOutCompany(s, lordId))}>Louer ta compagnie pour la guerre<small>{hired ? 'ta compagnie sert cette maison' : why ?? `${battlePay(companyMen(state).length, false)} d par bataille, ${battlePay(companyMen(state).length, true)} d si vous gagnez, plus les rançons`}</small></button>;
        })()}
      </div>
      {playerSecrets(state).length > 0 && (() => {
        const why = saleRefusal(state, lordId);
        const offer = secretSaleOffer(state, lordId);
        return <div className="talk-grid"><button className="btn ghost" disabled={!!why} title={why} onClick={() => run(s => sellSecrets(s, lordId))}>Vendre tes secrets<small>{why ?? `${offer.secrets.length} coupable${offer.secrets.length > 1 ? 's' : ''} · ${offer.value} d · avis de recherche`}</small></button></div>;
      })()}
      </Section>
      <WarLoan game={game} lordId={lordId} run={run} />
      <CrownCampaign game={game} lordId={lordId} run={run} />
    </>
  );
}

function QuestBox({ game, npcId, run }: { game: Game; npcId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const { state } = game;
  const offer = offerFrom(state, npcId);
  const actions = questActionsWith(state, npcId);
  if (!offer && !actions.length) return null;
  return (
    <div className="quest-box">
      {offer && (<>
        <h3 className="dialog-sub">Une requête</h3>
        <p className="small">{offer.text}</p>
        <div className="talk-grid">
          <button className="btn" disabled={!!state.gameOver} onClick={() => run(s => acceptQuest(s, offer.id))}>Accepter<small>tu donnes ta parole</small></button>
          <button className="btn ghost" onClick={() => run(s => declineQuest(s, offer.id))}>Décliner<small>sans conséquence</small></button>
        </div>
      </>)}
      {actions.length > 0 && (<>
        <h3 className="dialog-sub">Tes engagements</h3>
        <div className="talk-grid">
          {actions.map(a => (
            <button key={a.quest.id} className={`btn ${a.quest.kind === 'humiliation' ? 'danger' : ''}`} disabled={!a.ready || !!state.gameOver} title={a.why ?? ''}
              onClick={() => run(s => completeQuest(s, a.quest.id))}>{a.label}<small>{a.why ?? 'tenir parole'}</small></button>
          ))}
        </div>
      </>)}
    </div>
  );
}

/**
 * Parler librement (story 026) : le joueur écrit, Claude répond à la place de l'habitant à partir de la fiche que
 * le moteur prépare. Chaque réplique réussie applique l'effet fixe de `freeTalk` ; la réponse ne change rien d'autre.
 * Absent hors de claude.ai, ou quand le joueur a refusé l'accès à Claude.
 */
function FreeTalk({ game, npcId, run }: { game: Game; npcId: string; run: (fn: Parameters<Game['act']>[0]) => void }) {
  const sample = useSample();
  const { state } = game;
  const n = state.characters[npcId];
  const p = state.characters[state.playerId];
  const [turns, setTurns] = useState<ParoleTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }); }, [turns, live]);
  if (!sample || state.gameOver) return null;
  const busy = live !== null;
  const send = async (): Promise<void> => {
    const line = draft.trim().slice(0, PAROLE.maxLine);
    if (!line || busy) return;
    const why = paroleRefusal(state, npcId);
    if (why) { setNote(why); return; }
    const history = turns.map(t => (t.role === 'user' ? { role: t.role, content: `${p.firstName} : ${t.content}` } : t));
    const input = paroleInput(state, npcId, history, line);
    setTurns(ts => [...ts, { role: 'user', content: line }]);
    setDraft(''); setNote(''); setLive('');
    const c = new AbortController();
    ctl.current = c;
    try {
      const { text } = await sample(input, { signal: c.signal, cache: false, modelTier: 'default', onText: u => setLive(u.text) });
      setTurns(ts => [...ts, { role: 'assistant', content: text.trim() }]);
      run(s => freeTalk(s, npcId));
    } catch (err) {
      const e = err as SampleError;
      if (retireSampleIf(e)) return;
      if (e.text && e.code !== 'refused') setTurns(ts => [...ts, { role: 'assistant', content: `${e.text!.trim()} …` }]);
      setNote(sampleErrorText(e, n.firstName));
    } finally {
      if (ctl.current === c) { ctl.current = null; setLive(null); }
    }
  };
  return (
    <div className="free-talk">
      <h3 className="dialog-sub">Parler librement</h3>
      {turns.length === 0 && !busy && <p className="muted small">Écris ce que tu veux dire à {n.firstName} : Claude lui prête sa voix, d’après ce que {n.sex === 'F' ? 'elle' : 'il'} sait et pense de toi. Ses paroles ne changent rien au jeu ; chaque réplique prend {PAROLE.minutes} minutes. Claude utilise ton compte et te demande ton accord la première fois.</p>}
      {(turns.length > 0 || busy) && (
        <div className="talk-log" aria-live="polite">
          {turns.map((t, i) => (
            <p key={i} className={`talk-line ${t.role === 'user' ? 'me' : 'them'}`}><b>{t.role === 'user' ? 'Toi' : n.firstName}</b>{t.content}</p>
          ))}
          {busy && <p className="talk-line them pending"><b>{n.firstName}</b>{live || `${n.firstName} réfléchit…`}</p>}
          <div ref={end} />
        </div>
      )}
      {note && <p className="warn small" role="status">{note}</p>}
      <form className="talk-form" onSubmit={e => { e.preventDefault(); void send(); }}>
        <input type="text" value={draft} maxLength={PAROLE.maxLine} onChange={e => setDraft(e.target.value)} placeholder={`Dire quelque chose à ${n.firstName}…`} aria-label={`Ce que tu dis à ${n.firstName}`} disabled={busy} />
        {busy
          ? <button type="button" className="btn ghost" onClick={() => ctl.current?.abort()}>Arrêter</button>
          : <button type="submit" className="btn" disabled={!draft.trim()}>Dire</button>}
      </form>
    </div>
  );
}
