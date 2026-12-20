import { defaultSleep, formatDate, settlementOf, enterTourney, settlementIdOf, TOURNEY_FEE, tourneyOpen, upcomingTourney, liveDays, orgsOf, patrol, festivalAt, festivalTonight, businessesAt, feastDrink, drinkAle, eat, forage, formatClock, minutesUntilHour, qty, sleep, sleepMinutes, sleepOptions, nearbyBed, moveTo, toDate, train, wait, practicableHere, PRACTICE, SKILL_NAMES, escortOffers, escortOfferText, escortConvoy } from '../engine';
import { gatherHerbs, MEDECINE, needsCare, patientsNear, treat } from '../engine';
import { writeLetters, abbeyRefusal, churchTitle, cureName, cureRefusal, EGLISE, giveAlms, holdSchool, joinChurch, joinRefusal, leaveChurch, preach, pupilsOf, sermonPower, sermonRefusal, serveChurch, takeAbbey, takeCure } from '../engine';
import { craftOf, craftGuild, daysToElection, GUILDE, guildMembers, guildTitle, guildVotes, joinGuild, joinGuildRefusal, juryChance, leaveGuild, masterpieceRefusal, mastersOf, playerGuild, presentMasterpiece, presentRefusal, setGuildDues, workMasterpiece } from '../engine';
import { banquetCost, banquetRefusal, breadRecipients, breadRefusal, corveeCrew, corveeRefusal, councilOf, councilVotes, councilRanking, distributeBread, ECHEVINAGE, holdBanquet, isNotable, notablesOf, payCorvee, standForCouncil, standRefusal, withdrawCandidacy, manorOf } from '../engine';
import { BANQUE, bankLoans, bankOutstanding, closeBank, openBank, openBankRefusal, setBankRate, setBankReserve } from '../engine';
import type { GameState } from '../engine';
import { goals } from './HelpModal';
import type { Game } from './useGame';

import { ouLieu } from '../engine';
export function nextStop(hour: number): { hour: number; label: string } {
  return hour >= 6 && hour < 12 ? { hour: 12, label: 'à midi' } : hour >= 12 && hour < 18 ? { hour: 18, label: 'à 18h' } : { hour: 6, label: 'au matin' };
}

const Kbd = ({ k }: { k: string }) => <kbd className="kbd" aria-hidden="true">{k}</kbd>;

export function ActionPanel({ game, showGuide = true, onHelp }: { game: Game; showGuide?: boolean; onHelp?: () => void }) {
  const { state, act, feed } = game;
  const p = state.characters[state.playerId];
  const loc = state.locations[p.locationId];
  const d = toDate(state.time);
  const over = !!state.gameOver;
  const food = qty(p.inventory, 'bread') + qty(p.inventory, 'grain');
  const stop = nextStop(d.hour);
  const firstSleep = defaultSleep(state);
  const goal = showGuide ? goals(state).find(g => !g.done) : undefined;
  return (
    <section className="panel action-panel" id="actions" aria-label="Récit et actions">
      <div className="recit">
        <h3 className="sub">Récit</h3>
        <ol className="feed" aria-live="polite" aria-relevant="additions">
          {feed.length === 0 && <li className="muted">{/* une partie neuve écrit son début dans le récit : un récit vide, c'est une partie reprise (playtest C5) */}
            La partie reprend : {formatDate(state.time).toLowerCase()}, {formatClock(state.time)}, {ouLieu(loc)} ({settlementOf(state, p.locationId).name}), avec {p.money} d en poche.</li>}
          {feed.slice(0, 6).map((f, i) => (
            <li key={f.id} className={`${f.ok ? '' : 'refused'} ${i === 0 ? 'latest' : ''}`}><span className="feed-time">{formatClock(f.time)}</span>{f.text}</li>
          ))}
        </ol>
      </div>
      <div className="actions">
        <h3 className="sub">Actions</h3>
        <div className="action-grid">
          <button className="btn" disabled={over || food < 1} onClick={() => act(eat)} title="15 min · touche M" aria-keyshortcuts="M">🍞 Manger <small>{food}</small><Kbd k="M" /></button>
          <button className="btn" disabled={over || qty(p.inventory, 'ale') < 1} onClick={() => act(drinkAle)} title="20 min · touche B" aria-keyshortcuts="B">🍺 Boire<Kbd k="B" /></button>
          <button className="btn ghost" disabled={over} onClick={() => act(s => wait(s, 60))} title="touche A" aria-keyshortcuts="A">⌛ Attendre 1 h<Kbd k="A" /></button>
          <button className="btn ghost" disabled={over} onClick={() => act(s => wait(s, minutesUntilHour(s.time, stop.hour)))} title={stop.hour === 6 ? 'Rester éveillé toute la nuit, sans dormir : l’énergie baisse. Pour dormir, voir « Repos ». Touche J' : 'touche J'} aria-keyshortcuts="J">⌛ {stop.hour === 6 ? 'Veiller jusqu’au matin' : `Jusqu'${stop.label}`}<Kbd k="J" /></button>
          <button className="btn ghost" disabled={over} onClick={() => act(s => liveDays(s, 7))} title="L’IA conduit ton personnage : il travaille, mange, dort. S’arrête en cas d’imprévu. Touche V" aria-keyshortcuts="V">📅 Vivre une semaine<Kbd k="V" /></button>
          <button className="btn ghost" disabled={over} onClick={() => act(s => liveDays(s, 28))} title="Une saison entière au fil des jours">🍂 Vivre une saison</button>
          {/* les gestes du moment viennent après les six fixes : leur apparition ne déplace aucun bouton (playtest C27) */}
          {loc.kind === 'tavern' && festivalTonight(state, loc.id) && (() => {
            const f = festivalAt(state, loc.id)!;
            const ale = f.alePaid > 0 && businessesAt(state, loc.id).some(b => b.kind === 'tavern' && qty(b.stock, 'ale') > 0);
            return <button className="btn feast" disabled={over || (!ale && !!f.playerJoined)} onClick={() => act(feastDrink)}
              title={ale ? '30 min · chope offerte' : f.playerJoined ? 'Tu as déjà fait le tour des convives ce soir.' : '30 min · les chopes offertes sont bues, mais la fête continue'}>🎉 {ale ? 'Trinquer à la fête' : 'Se joindre à la fête'}</button>;
          })()}
          {(() => { const t = upcomingTourney(state, settlementIdOf(state, p.locationId)); return t && tourneyOpen(state, t) ? <button className="btn" disabled={over || p.money < TOURNEY_FEE} onClick={() => act(enterTourney)} title={`Tournoi : ${t.purse} d au vainqueur, plus les droits`}>⚔ Entrer en lice ({TOURNEY_FEE} d)</button> : null; })()}
          {orgsOf(state, p.id, 'house').some(h => h.roles[p.id] === 'soldat') && (loc.kind === 'square' || loc.kind === 'road') && <button className="btn" disabled={over} onClick={() => act(s => patrol(s, 4))} title="4 h · service de la garnison">🛡 Patrouiller (4 h)</button>}
          {loc.kind === 'woodlot' && <button className="btn" disabled={over} onClick={() => act(s => forage(s, 3))} title="3 h · Agriculture">🪵 Ramasser du bois (3 h)</button>}
          {MEDECINE.gatherKinds.includes(loc.kind) && <button className="btn" disabled={over} onClick={() => act(s => gatherHerbs(s, 2))} title={`2 h · Agriculture et Médecine · tu as ${p.remedies ?? 0} remède${(p.remedies ?? 0) > 1 ? 's' : ''}`}>🌿 Cueillir des simples (2 h)</button>}
          {needsCare(p) && (p.remedies ?? 0) > 0 && <button className="btn" disabled={over} onClick={() => act(s => treat(s, s.playerId))} title="1 h · un remède · Médecine">🩹 Te soigner</button>}
          {loc.kind === 'woodlot' && <button className="btn" disabled={over} onClick={() => act(s => forage(s, 3, 'grain'))} title="3 h · racines, baies et glands : maigre pitance, surtout l’hiver">🌰 Cueillir (3 h)</button>}
        </div>
        {/* un convoi part d'ici : l'offre en une phrase, un seul bouton (stories 002 et 003, comme « Y aller », C115) */}
        {escortOffers(state).slice(0, 2).map(o => (
          <div key={o.id} className={`escort-offer ${o.danger === 'dangereuse' ? 'risky' : ''}`}>
            <p title={`Cargaison : ${o.cargo}`}>{escortOfferText(o)}</p>
            <button className="btn" disabled={over} onClick={() => act(s => escortConvoy(s, o.id))} aria-label={`Escorter ${o.label} jusqu’à ${o.toName}`}>🛡 Escorter</button>
          </div>
        ))}
        {((p.remedies ?? 0) > 0 || p.skills.medecine > 0) && patientsNear(state).length > 0 && (
          <details className="training">
            <summary className="small">Malades et blessés ici ({patientsNear(state).length})</summary>
            <ul className="patients small">
              {patientsNear(state).slice(0, 6).map(c => (
                <li key={c.id}><b>{c.firstName} {c.lastName}</b> · {c.sick > 0 ? 'fièvre' : `blessé${c.sex === 'F' ? 'e' : ''}`}, santé {Math.floor(c.health)} · {c.locationId === p.locationId ? 'ici : ouvre sa fiche' : state.locations[c.locationId].name}
                  {c.locationId !== p.locationId && <> <button className="btn sm ghost" disabled={over} onClick={() => act(s => moveTo(s, c.locationId))}>Y aller</button></>}</li>
              ))}
            </ul>
          </details>
        )}
        <Church state={state} act={act} over={over} />
        <Guild state={state} act={act} over={over} />
        <Council state={state} act={act} over={over} />
        <Bank state={state} act={act} over={over} />
        {practicableHere(state).length > 0 && (
          <details className="training">
            <summary className="small">S’entraîner ici ({practicableHere(state).length} exercice{practicableHere(state).length > 1 ? 's' : ''}, 1 h chacun)</summary>
            <div className="action-grid">
              {practicableHere(state).map(k => (
                <button key={k} className="btn" disabled={over || p.skills[k] >= 100} onClick={() => act(s => train(s, k))} title={`1 h · ${SKILL_NAMES[k]} ${p.skills[k]}/100`}>{k === 'combat' ? '⚔ ' : '📖 '}{PRACTICE[k].label}</button>
              ))}
            </div>
          </details>
        )}
        <h3 className="sub">Repos</h3>
        <div className="action-grid">
          {sleepOptions(state).map(o => (
            <button key={o.mode} className="btn" disabled={over || !o.ok || p.needs.energy >= 95} title={o.reason}
              onClick={() => act(s => sleep(s, o.mode))}>🌙 {o.label}{o.mode === firstSleep && <Kbd k="D" />}</button>
          ))}
        </div>
        {(() => { const bed = nearbyBed(state); return bed && (
          <p className="notice">{bed.price ? `Un lit pour ${bed.price} d : ${bed.name}` : `Ton lit : ${bed.name}`}, à {bed.minutes} min d’ici.{' '}
            <button className="btn ghost" disabled={over} onClick={() => act(s => moveTo(s, bed.locationId))}>Y aller</button></p>); })()}
        <p className="muted small">{sleepMinutes(state) > 4 * 60 ? `Une nuit complète : jusqu’à 6 h (${Math.round(sleepMinutes(state) / 60)} h).` : 'Une sieste de 4 heures : la nuit complète commence à 17 h.'}</p>
        {festivalTonight(state, loc.id) && loc.kind !== 'tavern' && <p className="notice">{festivalAt(state, loc.id)!.name} ce soir à l’auberge : la bière est offerte par l’intendance.</p>}
        {p.needs.hunger >= 75 && <p className="warn" role="alert">Tu es {p.sex === 'F' ? 'affamée' : 'affamé'} : tes blessures ne guérissent plus, et ta santé déclinera si tu ne manges pas.</p>}
        {p.needs.energy <= 15 && <p className="warn" role="alert">Tu tiens à peine debout : repose-toi.</p>}
        {/* blessé et le ventre creux : la santé ne remontait pas et rien ne disait pourquoi (playtest C44) */}
        {p.health < 60 && p.needs.hunger >= 70 && p.needs.hunger < 75 && <p className="warn">Tes blessures ne guérissent pas le ventre creux : mange pour que ta santé remonte.</p>}
        {p.health < 60 && p.needs.hunger < 70 && p.needs.energy <= 20 && p.needs.energy > 15 && <p className="warn">Tes blessures ne guérissent pas sans repos : dors pour que ta santé remonte.</p>}
        {goal && <p className="guide"><b>Objectif :</b> {goal.label}. <span className="muted">{goal.hint}</span> <button className="link" onClick={onHelp}>Tous les repères</button></p>}
      </div>
    </section>
  );
}

/** L'église de la localité (story 030) : entrer à son service, puis servir, faire l'école, prêcher, l'aumône, les charges. */
function Church({ state, act, over }: { state: GameState; act: Game['act']; over: boolean }) {
  const p = state.characters[state.playerId];
  const loc = state.locations[p.locationId];
  if (loc.kind !== 'square') return null;
  const st = state.settlements[loc.settlementId];
  const ch = p.church;
  if (!ch) {
    const why = joinRefusal(state);
    return (
      <details className="training church">
        <summary className="small">⛪ L’église de {st.name}</summary>
        <p className="small muted">Sacristain, puis clerc (l’école), curé (la dîme, le sermon, les mariages, l’aumône, l’asile) et abbé. Un curé ne se marie pas.</p>
        <button className="btn" disabled={over || !!why} title={why ?? '30 min'} onClick={() => act(joinChurch)}>⛪ Entrer au service de l’église</button>
      </details>
    );
  }
  if (ch.parishId !== st.id) return null;
  const f = p.sex === 'F';
  const cure = cureRefusal(state), abbey = abbeyRefusal(state), sermon = sermonRefusal(state);
  const pupils = pupilsOf(state, st.id).length;
  const today = toDate(state.time).day;
  const next = ch.rank === 1 ? `${f ? 'clergesse' : 'clerc'} à ${EGLISE.ranks.clerc}` : ch.rank === 2 ? `${cureName(p)} à ${EGLISE.ranks.cure}` : ch.rank === 3 ? `abbaye à ${EGLISE.ranks.abbe}, après ${EGLISE.abbeDays} jours de charge` : '';
  return (
    <details className="training church" open>
      <summary className="small">⛪ L’église de {st.name} · {churchTitle(p)} · service {ch.service}{next && ` (${next})`}</summary>
      <div className="action-grid">
        <button className="btn" disabled={over} onClick={() => act(serveChurch)} title={`${EGLISE.serveHours} h · service +${EGLISE.servePerHour * EGLISE.serveHours}`}>🕯 Servir à l’église (2 h)</button>
        {ch.rank >= 2 && <button className="btn" disabled={over || ch.writingDay === today} onClick={() => act(writeLetters)} title={ch.writingDay === today ? 'Déjà fait aujourd’hui' : `2 h · une fois par jour · ${EGLISE.writingFee} d par écrit, pour les ${EGLISE.writingClients} habitants les plus aisés`}>✒ Écrire pour les gens (2 h)</button>}
        {ch.rank >= 2 && <button className="btn" disabled={over || !pupils || ch.schoolDay === today} onClick={() => act(holdSchool)} title={ch.schoolDay === today ? 'Déjà fait aujourd’hui' : pupils ? `2 h · ${pupils} enfant${pupils > 1 ? 's' : ''} · ${EGLISE.schoolFee} d par enfant dont un parent peut payer` : 'Pas d’enfant de 6 à 13 ans ici'}>📜 Faire l’école ({pupils})</button>}
        {ch.rank >= 3 && <>
          <button className="btn" disabled={over || !!sermon} title={sermon ?? `1 h · la grogne baisse de ${sermonPower(p)} pour la semaine`} onClick={() => act(s => preach(s, 'paix'))}>🙏 Prêcher la paix</button>
          <button className="btn ghost" disabled={over || !!sermon} title={sermon ?? `1 h · la grogne monte de ${sermonPower(p)} ; le seigneur s’en souviendra`} onClick={() => act(s => preach(s, 'colere'))}>🔥 Prêcher contre les puissants</button>
          <button className="btn ghost" disabled={over || p.money < EGLISE.almsAmount} title={`${EGLISE.almsAmount} d aux plus pauvres`} onClick={() => act(giveAlms)}>🪙 Faire l’aumône ({EGLISE.almsAmount} d)</button>
        </>}
        {ch.rank === 2 && <button className="btn" disabled={over || !!cure} title={cure ?? '1 h'} onClick={() => act(takeCure)}>✝ Demander {cureName(p)}</button>}
        {ch.rank === 3 && <button className="btn" disabled={over || !!abbey} title={abbey ?? '1 h'} onClick={() => act(takeAbbey)}>✝ Demander l’abbaye</button>}
      </div>
      {ch.rank >= 3 && <p className="small muted">Chaque lundi, la dîme : 1 d par 50 d de bourse (au plus {EGLISE.titheCap} d) de chaque adulte. Les recherchés peuvent te demander asile (dans leur fiche).</p>}
      {ch.rank === 2 && cure && <p className="small muted">{cure}</p>}
      {ch.rank === 3 && abbey && <p className="small muted">Abbaye : {abbey}</p>}
      <details className="small">
        <summary className="muted">Quitter l’Église…</summary>
        <button className="btn sm ghost" disabled={over} onClick={() => act(leaveChurch)}>Oui, quitter : le rang de {churchTitle(p)!.toLowerCase()} sera perdu</button>
      </details>
    </details>
  );
}

/** La guilde du métier, à l'atelier du joueur (story 031) : entrer compagnon, le chef-d'œuvre, l'élection, la cotisation. */
function Guild({ state, act, over }: { state: GameState; act: Game['act']; over: boolean }) {
  const p = state.characters[state.playerId];
  const b = craftOf(state, p);
  if (!b || p.locationId !== b.locationId) return null;
  const mine = playerGuild(state);
  const g = mine ?? craftGuild(state, b.kind);
  const name = (g?.name ?? GUILDE.names[b.kind]!).toLowerCase();
  if (!mine) {
    const why = joinGuildRefusal(state);
    return (
      <details className="training guild">
        <summary className="small">⚒ La {name}</summary>
        <p className="small muted">{p.sex === 'F' ? 'Compagnonne' : 'Compagnon'} ({GUILDE.entryFee} d, puis {g?.dues ?? GUILDE.dues} d par semaine), puis {p.sex === 'F' ? 'maîtresse' : 'maître'} par un chef-d’œuvre jugé par les maîtres. Les maîtres élisent chaque année le maître de la guilde. La guilde secourt les ateliers de ses membres en difficulté.</p>
        <button className="btn" disabled={over || !!why} title={why ?? '30 min'} onClick={() => act(joinGuild)}>⚒ Entrer dans la guilde ({GUILDE.entryFee} d)</button>
        {why && <p className="small muted">{why}</p>}
      </details>
    );
  }
  const role = mine.roles[p.id];
  const work = masterpieceRefusal(state), present = presentRefusal(state);
  const done = (p.masterpiece ?? 0) >= GUILDE.masterpieceHours;
  const odds = Math.round(juryChance(state) * 100);
  const votes = guildVotes(state, mine);
  const chef = mine.leaderId ? state.characters[mine.leaderId] : undefined;
  const members = guildMembers(state, mine);
  const ranked = mastersOf(mine).filter(id => state.characters[id]?.alive).sort((x, y) => (votes[y] ?? 0) - (votes[x] ?? 0));
  return (
    <details className="training guild" open>
      <summary className="small">⚒ La {name} · {role === 'chef' ? (p.sex === 'F' ? 'tu en es la maîtresse' : 'tu en es le maître') : guildTitle(state, p)} · caisse {mine.treasury} d</summary>
      <p className="small muted">{chef?.sex === 'F' ? 'Maîtresse' : 'Maître'} de la guilde : {!chef ? 'personne' : chef.id === p.id ? 'toi' : `${chef.firstName} ${chef.lastName}`} · {members.length} membres, dont {mastersOf(mine).length} maîtres · cotisation {mine.dues} d par semaine · élection dans {daysToElection(state)} jours.</p>
      {role === 'membre' && <>
        <div className="action-grid">
          <button className="btn" disabled={over || !!work || done} title={done ? 'Ton chef-d’œuvre est prêt' : work ?? `${GUILDE.workHours} h · ${p.masterpiece ?? 0} h sur ${GUILDE.masterpieceHours}`} onClick={() => act(workMasterpiece)}>🔨 Travailler au chef-d’œuvre ({p.masterpiece ?? 0}/{GUILDE.masterpieceHours} h)</button>
          <button className="btn" disabled={over || !!present} title={present ?? `2 h · ${GUILDE.masterpieceFee} d · ${odds} % de chances`} onClick={() => act(presentMasterpiece)}>📜 Présenter au jury ({GUILDE.masterpieceFee} d, {odds} %)</button>
        </div>
        <p className="small muted">{work && !done ? work : present ?? `Le jury te reçoit à ${odds} % : ton savoir et l’estime des maîtres comptent.`}</p>
      </>}
      {role !== 'membre' && <p className="small muted">Voix si l’on votait aujourd’hui : {ranked.filter(id => (votes[id] ?? 0) > 0).map(id => `${id === p.id ? 'toi' : state.characters[id].firstName} ${votes[id]}`).join(' · ') || 'aucune'} (chaque membre vote pour le maître qu’il estime le plus).{role === 'chef' && ` Tes gages : ${GUILDE.chefPay} d par semaine sur la caisse.`}</p>}
      {role === 'chef' && (
        <div className="action-grid">
          <button className="btn ghost" disabled={over || mine.dues <= GUILDE.duesMin} title="Les membres t’en sauront gré" onClick={() => act(s => setGuildDues(s, mine.dues - 1))}>➖ Cotisation à {Math.max(GUILDE.duesMin, mine.dues - 1)} d</button>
          <button className="btn ghost" disabled={over || mine.dues >= GUILDE.duesMax} title="La caisse secourt mieux, mais les membres grognent" onClick={() => act(s => setGuildDues(s, mine.dues + 1))}>➕ Cotisation à {Math.min(GUILDE.duesMax, mine.dues + 1)} d</button>
        </div>
      )}
      <details className="small">
        <summary className="muted">Quitter la guilde…</summary>
        <button className="btn sm ghost" disabled={over} onClick={() => act(leaveGuild)}>Oui, quitter : le titre de {guildTitle(state, p)} sera perdu</button>
      </details>
    </details>
  );
}

/** Le comptoir de prêt du joueur (story 033), sur la place de sa localité. */
function Bank({ state, act, over }: { state: GameState; act: Game['act']; over: boolean }) {
  const p = state.characters[state.playerId];
  const sid = settlementIdOf(state, p.homeId);
  const st = state.settlements[sid];
  if (p.locationId !== st.squareId) return null;
  const b = state.bank;
  const pct = (r: number) => `${Math.round(r * 100)} %`;
  if (!b) {
    const why = openBankRefusal(state);
    return (
      <details className="training bank">
        <summary className="small">🏦 Ouvrir un comptoir de prêt</summary>
        <p className="small muted">Les patrons de {st.name} et des environs qui doivent renflouer leur atelier emprunteraient chez toi, si ton taux vaut au plus celui des autres prêteurs, ou si personne d’autre ne veut d’eux. Un taux bas attire les bons payeurs ; un taux haut, ceux dont personne ne veut. Qui ne paie pas perd son argent, ses biens, puis son atelier, à ton profit : un mauvais payeur te rembourse souvent en sacs et en tonneaux, qu’il faudra revendre.</p>
        <div className="action-grid">
          <button className="btn" disabled={over || !!why} title={why ?? `30 min · ${BANQUE.licence} d de licence à l’intendance`} onClick={() => act(openBank)}>🏦 Ouvrir le comptoir ({BANQUE.licence} d)</button>
        </div>
        {why && <p className="small muted">{why}</p>}
      </details>
    );
  }
  const loans = bankLoans(state);
  const name = (id: string) => `${state.characters[id].firstName} ${state.characters[id].lastName}`;
  const day = toDate(state.time).day;
  return (
    <details className="training bank" open>
      <summary className="small">🏦 Ton comptoir · {pct(b.rate)} par semaine · {loans.length} prêt{loans.length > 1 ? 's' : ''} en cours, {bankOutstanding(state)} d dus</summary>
      <p className="small muted">Depuis le jour {b.openedDay} : {b.loans} prêt{b.loans > 1 ? 's' : ''}, {b.lent} d prêtés. Tu gardes toujours {b.reserve} d en bourse.</p>
      <div className="small muted">Taux par semaine :</div>
      <div className="seg">
        {BANQUE.rates.map(r => <button key={r} className={r === b.rate ? 'on' : undefined} aria-pressed={r === b.rate} disabled={over} onClick={() => act(s => setBankRate(s, r))}>{pct(r)}</button>)}
      </div>
      <div className="small muted">Réserve gardée en bourse :</div>
      <div className="seg">
        {BANQUE.reserves.map(r => <button key={r} className={r === b.reserve ? 'on' : undefined} aria-pressed={r === b.reserve} disabled={over} onClick={() => act(s => setBankReserve(s, r))}>{r} d</button>)}
      </div>
      {loans.length > 0 && <ul className="small muted">
        {loans.map(l => <li key={l.id}>{name(l.borrowerId)} : {l.remaining} d dus ({pct(l.weeklyRate)}), prochaine échéance {l.nextDueDay <= day ? 'aujourd’hui' : `dans ${l.nextDueDay - day} j`}{l.missed ? ` · ${l.missed} échéance${l.missed > 1 ? 's' : ''} manquée${l.missed > 1 ? 's' : ''}` : ''}</li>)}
      </ul>}
      <details className="small"><summary className="muted">Fermer le comptoir…</summary>
        <button className="btn sm ghost" disabled={over} onClick={() => act(closeBank)}>Oui, ne plus prêter (les prêts en cours courent jusqu’à leur terme)</button></details>
    </details>
  );
}

/** L'échevinage de sa localité (story 032) : briguer, recevoir les notables, et les gestes du maire. */
function Council({ state, act, over }: { state: GameState; act: Game['act']; over: boolean }) {
  const p = state.characters[state.playerId];
  const loc = state.locations[p.locationId];
  const sid = settlementIdOf(state, p.homeId);
  const st = state.settlements[sid];
  if (loc.settlementId !== sid || (loc.kind !== 'square' && loc.kind !== 'tavern')) return null;
  const k = councilOf(state, sid);
  const notable = isNotable(state, p, sid);
  const running = !!k?.candidates.includes(p.id), seated = !!k?.members.includes(p.id), mayor = k?.mayorId === p.id;
  if (loc.kind === 'tavern' && !running && !seated) return null;
  const notables = notablesOf(state, sid).filter(c => !c.isPlayer);
  const name = (id: string) => id === p.id ? 'toi' : `${state.characters[id].firstName} ${state.characters[id].lastName}`;
  const day = toDate(state.time).day;
  const votes = k ? councilVotes(state, sid) : {};
  const ranking = k ? councilRanking(state, sid) : [];
  const myRank = ranking.indexOf(p.id);
  const stand = standRefusal(state), banquet = banquetRefusal(state);
  const bread = breadRefusal(state), corvee = corveeRefusal(state);
  return (
    <details className="training council" open={running || seated}>
      <summary className="small">🏛 L’échevinage de {st.name}{mayor ? ' · tu es maire' : seated ? ` · tu es ${p.sex === 'F' ? 'échevine' : 'échevin'}` : running ? ' · candidat' + (p.sex === 'F' ? 'e' : '') : ''}</summary>
      {!k && <p className="small muted">Les {notables.length + (notable ? 1 : 0)} notables de {st.name} (patrons d’un atelier ou d’un commerce, maîtres d’une guilde) éliraient {ECHEVINAGE.seats} échevins, dont le maire, pour un an. Le maire touche {ECHEVINAGE.mayorPay} d par semaine et dispose de la caisse de l’intendance pour le pain et les chemins.</p>}
      {k && <p className="small muted">{k.mayorId ? `Maire : ${name(k.mayorId)}` : 'Pas encore de maire'}{k.members.length > 1 ? ` · échevins : ${k.members.slice(1).map(name).join(', ')}` : ''} · élection dans {k.nextElection - day} jours · intendance {manorOf(state, sid).treasury} d.</p>}
      {running && <p className="small muted">Si l’on votait aujourd’hui : {votes[p.id] ?? 0} voix sur {notables.length}, {myRank + 1}<sup>e</sup>{myRank >= 0 && myRank < ECHEVINAGE.seats ? ' : élu' + (p.sex === 'F' ? 'e' : '') : ` : il faut être dans les ${ECHEVINAGE.seats} premiers`}. Chaque notable vote pour celui qu’il estime le plus.</p>}
      <div className="action-grid">
        {loc.kind === 'square' && !running && <button className="btn" disabled={over || !!stand} title={stand ?? '30 min'} onClick={() => act(standForCouncil)}>🏛 Briguer l’échevinage</button>}
        {(running || seated) && <button className="btn" disabled={over || !!banquet} title={banquet ?? `2 h · ${notables.length} convives · chacun t’estime de ${ECHEVINAGE.banquetAffinity} de plus`} onClick={() => act(holdBanquet)}>🍷 Recevoir les notables ({banquetCost(state)} d)</button>}
        {mayor && loc.kind === 'square' && <>
          <button className="btn" disabled={over || !!bread} title={bread ?? `1 h · ${breadRecipients(state, sid).length} habitants pauvres qui ont faim · ${ECHEVINAGE.breadLoaves} miches chacun, prises au pain en trop des fournils ; payées par l’intendance tant qu’elle garde ${ECHEVINAGE.townReserve} d, sinon de ta poche`} onClick={() => act(distributeBread)}>🍞 Distribuer le pain</button>
          <button className="btn" disabled={over || !!corvee} title={corvee ?? `2 h · ${corveeCrew(state, sid).length} sans-emploi à ${ECHEVINAGE.corveePay} d · chemins ${Math.round(st.infrastructure)} · payés par l’intendance tant qu’elle garde ${ECHEVINAGE.townReserve} d, sinon de ta poche`} onClick={() => act(payCorvee)}>⛏ Payer la corvée des chemins</button>
        </>}
      </div>
      {loc.kind === 'square' && !running && stand && notable && <p className="small muted">{stand}</p>}
      {loc.kind === 'square' && !k && !notable && <p className="small muted">{stand}</p>}
      {(running || seated) && banquet && loc.kind === 'tavern' && <p className="small muted">{banquet}</p>}
      {(running || seated) && loc.kind === 'square' && <p className="small muted">Le banquet des notables se donne le soir, à l’auberge, une fois par semaine.</p>}
      {running && loc.kind === 'square' && <details className="small"><summary className="muted">Ne plus briguer…</summary>
        <button className="btn sm ghost" disabled={over} onClick={() => act(withdrawCandidacy)}>Oui, je ne me représenterai pas</button></details>}
    </details>
  );
}
