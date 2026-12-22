import { useState } from 'react';
import {
  businessesIn, GEAR, GEAR_IDS, gearPriceFor, buyGear, repairCost, repairGear, retinue,
  gradeName, gradeOf, foundingCost, opportunityLabel, businessDiagnosis, moveTo, recommendedCapital,
  activeContract, applyForJob, businessesForSale, deliver, jobOffer, openOrders, quitJob, takeOrder, MAX_TAKEN_ORDERS, orderDelay, roadPath, referencePrice,
  masteryNotes, sellOwnBusiness, saleOffer, weekResult, reserveFor, type Books,
  buyHome, carryCapacity, found, FOUNDABLE, FOUNDING_COST, hasAccess, ITEM_IDS, leaveHome, ownerOrder, propertiesAt, purchaseBusiness,
  purchaseOffer, rentHome, RECIPES, settlementIdOf, store, takeOut, weightOf, WEIGHT, type BusinessKind, type Property,
  askPrice, businessesAt, buy, canWork, charactersAt, fullName, getRelation, isOpen, ITEMS, ITEM_ICON, moodOf,
  professionName, priceForCharacter, relationLabel, sell, steal, toDate, tradeRefusal, work, qty, outputCap,
  type Business, type GameState, type ItemId, type ActionResult,
} from '../engine';
import { Crest } from './icons';
import { Sellswords } from './Sellswords';
import { DeparturesBoard } from './Departures';
import { ACTIVITY_COLOR } from './VillageMap';
import { Aide, Section } from './Section';
import type { Game } from './useGame';
import { aLieu, leLieu } from '../engine';

export function LocationPanel({ game, onTalk }: { game: Game; onTalk: (id: string) => void }) {
  const { state } = game;
  const p = state.characters[state.playerId];
  const loc = state.locations[p.locationId];
  // des brigands en embuscade ne se laissent pas identifier
  const people = charactersAt(state, loc.id).filter(c => c.activity.kind !== 'ambush');
  const masked = charactersAt(state, loc.id).length - people.length;
  const biz = businessesAt(state, loc.id);
  // une taverne le soir : 14 clients repoussaient les échoppes tout en bas, surtout sur téléphone (playtest C65).
  // On montre d'abord les gens que l'on connaît, puis un bouton pour les autres.
  const [allAt, setAllAt] = useState<string>();
  const PEOPLE_SHOWN = 5;
  const known = (id: string) => { const r = getRelation(state, id, p.id); return Math.abs(r.affinity) + Math.abs(r.trust) + (r.romance ?? 0); };
  const sorted = people.length > PEOPLE_SHOWN + 1 ? [...people].sort((a, b) => known(b.id) - known(a.id)) : people;
  const shown = allAt === loc.id ? sorted : sorted.slice(0, people.length > PEOPLE_SHOWN + 1 ? PEOPLE_SHOWN : people.length);
  return (
    <section className="panel location-panel">
      <div className="panel-head">
        <h2>{loc.name}</h2>
        <p className="flavor">{loc.description}</p>
      </div>
      <div className="loc-grid">
        <div>
          <h3 className="sub">Personnes présentes <span className="count">{people.length}</span></h3>
          {masked > 0 && <p className="warn">{masked} silhouette{masked > 1 ? 's' : ''} masquée{masked > 1 ? 's' : ''}.</p>}
          {people.length === 0 && !masked && <p className="muted">Il n'y a personne ici pour l'instant.</p>}
          <div className="people">
            {shown.map(c => {
              const r = getRelation(state, c.id, p.id);
              return (
                <button key={c.id} className="person" onClick={() => onTalk(c.id)} disabled={!!state.gameOver}>
                  <Crest id={c.id} initials={c.firstName[0] + c.lastName[0]} size={34} />
                  <div className="person-body">
                    <div className="person-name">{fullName(c)}</div>
                    <div className="person-meta">{professionName(c)} · {c.age} ans · {moodOf(c)}</div>
                    <div className="person-act"><i style={{ background: ACTIVITY_COLOR[c.activity.kind] }} />{c.activity.note}</div>
                  </div>
                  <span className={`rel-chip ${r.affinity >= 10 ? 'good' : r.affinity <= -10 ? 'bad' : ''}`}>{relationLabel(r, c.sex)}</span>
                </button>
              );
            })}
            {shown.length < people.length && <button className="btn sm ghost more-people" onClick={() => setAllAt(loc.id)}>Voir les {people.length - shown.length} autres</button>}
          </div>
        </div>
        <div>
          {biz.length > 0 && <h3 className="sub">Établissements</h3>}
          {propertiesAt(state, loc.id).map(pr => <PropertyCard key={pr.id} game={game} pr={pr} />)}
          {loc.kind === 'square' && <NoticeBoard game={game} />}
          {loc.kind === 'square' && <FoundingCard game={game} />}
          {biz.length === 0 && loc.kind !== 'square' && <p className="muted">Aucun commerce ici.</p>}
          {biz.map(b => <BusinessCard key={b.id} game={game} b={b} />)}
          {biz.some(b => b.kind === 'tavern') && <Sellswords game={game} card />}
          {biz.some(b => b.kind === 'tavern') && <DeparturesBoard game={game} />}
          {biz.some(b => b.kind === 'market') && (
            <p className="muted small">Commerce au loin : <button className="link" onClick={() => window.dispatchEvent(new CustomEvent('kz-open-charter'))}>affréter une charrette vers une autre localité…</button></p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Répète un échange pièce par pièce (le prix bouge comme pour des clics successifs) et résume le tout. */
function repeatTrade(s: GameState, k: number, one: () => ActionResult, text: (n: number, moneyDelta: number) => string): ActionResult {
  const before = s.characters[s.playerId].money;
  const first = one();
  if (!first.ok) return first;
  let r = first, n = 1, minutes = first.minutes;
  while (r.ok && n < k) { r = one(); if (r.ok) { n++; minutes += r.minutes; } }
  if (n < 2) return first;
  return { ...r, ok: true, minutes, message: text(n, s.characters[s.playerId].money - before) + (n < k ? ` ${r.message}` : '') };
}

function BusinessCard({ game, b }: { game: Game; b: Business }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const hour = toDate(state.time).hour;
  const open = isOpen(b, hour);
  const owner = b.ownerId ? state.characters[b.ownerId] : undefined;
  const refusal = tradeRefusal(state, b, p);
  const wc = canWork(state, b, p);
  const [stealItem, setStealItem] = useState<ItemId | ''>('');
  const items = Array.from(new Set([...b.sells, ...b.buys, ...(Object.keys(b.stock) as ItemId[])]));
  const shopItems = items.filter(i => b.sells.includes(i) || (b.buys.includes(i) && qty(p.inventory, i) > 0));
  const stealable = (Object.keys(b.stock) as ItemId[]).filter(i => qty(b.stock, i) > 0);

  return (
    <div className={`biz ${open ? '' : 'closed'}`}>
      <div className="biz-head">
        <div>
          <div className="biz-name">{b.name}</div>
          <div className="biz-meta">{owner ? `Tenu par ${fullName(owner)}` : 'Géré par l’intendance'} · {open ? <span className="ok">Ouvert</span> : <span className="ko">Fermé</span>} ({b.openFrom}h–{b.openTo}h)</div>
        </div>
        <div className="biz-till" title="Trésorerie de l'établissement">{b.treasury} d</div>
      </div>

      {shopItems.length > 0 && (
        <table className="shop">
          <thead><tr><th>Marchandise</th><th>Stock</th><th>Achat</th><th>Revente</th><th /></tr></thead>
          <tbody>
            {shopItems.map(i => {
              const canBuy = b.sells.includes(i);
              const canSell = b.buys.includes(i);
              const bp = canBuy ? priceForCharacter(state, b, p, i, 'buy') : null;
              const sp = canSell ? priceForCharacter(state, b, p, i, 'sell') : null;
              const mine = qty(p.inventory, i);
              // une commande acceptée pour cette marchandise, ici : « Livrer » au prix convenu remplace « Vendre » et « Tout »,
              // qui vendaient moins cher juste au-dessus du bouton de livraison (playtest C83)
              const ord = state.orders.find(o => o.status === 'taken' && o.takerId === p.id && o.businessId === b.id && o.item === i);
              const sellBlocked = !canSell || mine < 1 || qty(b.stock, i) + 1 > outputCap(b, i) || b.treasury < (sp ?? 0);
              return (
                <tr key={i}>
                  <td><span className="ico">{ITEM_ICON[i]}</span>{ITEMS[i].name}</td>
                  <td>{qty(b.stock, i)}</td>
                  <td>{bp !== null ? <span title={`Prix affiché : ${askPrice(state, b, i)} d`}>{bp} d</span> : '—'}</td>
                  <td>{sp !== null ? `${sp} d` : '—'}</td>
                  <td className="row-actions">
                    {canBuy && <button className="btn sm" disabled={!open || !!refusal || p.money < (bp ?? 0) || qty(b.stock, i) < 1 || !!state.gameOver} onClick={() => act(s => buy(s, b.id, i, 1))}>Acheter</button>}
                    {canBuy && bp !== null && (() => {
                      // une commande acceptée : acheter d'un coup ce qu'il manque, au lieu de huit clics (playtest C61) ;
                      // sinon, acheter par cinq pour le colportage (playtest C64)
                      const owed = state.orders.filter(o => o.takerId === p.id && o.status === 'taken' && o.item === i && o.businessId !== b.id)
                        .reduce((n, o) => n + o.qty - o.delivered, 0);
                      const forOrder = owed - mine >= 2;
                      const k = Math.min(forOrder ? owed - mine : 5, qty(b.stock, i), bp > 0 ? Math.floor(p.money / bp) : 0);
                      if (k < 2) return null;
                      return <button className="btn sm" disabled={!open || !!refusal || !!state.gameOver} title={forOrder ? `Ta commande en demande encore ${owed - mine}` : `Acheter ${k} d'un coup`}
                        onClick={() => act(s => repeatTrade(s, k, () => buy(s, b.id, i, 1), (n, d) => `Tu achètes ${n} ${ITEMS[i].plural} ${aLieu(b.name)} pour ${-d} d${forOrder ? ', pour ta commande' : ''}.`))}>{forOrder ? `Acheter ${k}` : `×${k}`}</button>;
                    })()}
                    {ord && mine > 0 && <button className="btn sm" disabled={!!state.gameOver} title={`Ta commande : ${ord.qty - ord.delivered} à livrer ici, à ${ord.unitPrice} d pièce`}
                      onClick={() => act(s => deliver(s, ord.id))}>Livrer {Math.min(mine, ord.qty - ord.delivered)} × {ord.unitPrice} d</button>}
                    {canSell && !(ord && mine > 0) && <button className="btn sm ghost" disabled={!open || !!refusal || sellBlocked || !!state.gameOver} onClick={() => act(s => sell(s, b.id, i, 1))} title={mine ? `Tu en as ${mine}` : "Tu n'en as pas"}>Vendre</button>}
                    {canSell && !sellBlocked && mine >= 2 && !ord && <button className="btn sm ghost" disabled={!open || !!refusal || !!state.gameOver} title={`Vendre tes ${mine} ${ITEMS[i].plural}, tant que l'échoppe peut payer`}
                      onClick={() => act(s => repeatTrade(s, mine, () => sell(s, b.id, i, 1), (n, d) => `Tu vends ${n} ${ITEMS[i].plural} ${aLieu(b.name)} pour ${d} d.`))}>Tout ({mine})</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {refusal && owner && <p className="warn">{fullName(owner)} refuse de traiter avec toi.</p>}

      {b.kind !== 'market' && (
        <div className="work-row">
          <div className="work-info">
            <strong>Travailler</strong>
            <span>{wc.ok ? `${wc.wage} d/h · ${wc.maxHours} h possibles aujourd’hui` : wc.reason}</span>
          </div>
          <div className="work-btns">
            {(wc.ok ? Array.from(new Set([2, 4, 8].map(h => Math.min(h, wc.maxHours)))) : [2, 4, 8]).map(h => (
              <button key={h} className="btn sm" disabled={!wc.ok || !!state.gameOver}
                onClick={() => act(s => work(s, b.id, h))}>{h} h</button>
            ))}
          </div>
        </div>
      )}

      <ContractRow game={game} b={b} />
      {b.kind === 'forge' && <Armory game={game} b={b} />}
      {b.ownerId === p.id ? <OwnerPanel game={game} b={b} /> : <PurchaseRow game={game} b={b} />}

      {stealable.length > 0 && (
        <details className="crime">
          <summary>Larcin…</summary>
          <div className="crime-row">
            <select value={stealItem} onChange={e => setStealItem(e.target.value as ItemId)}>
              <option value="">Choisir un objet</option>
              {stealable.map(i => <option key={i} value={i}>{ITEMS[i].name}</option>)}
            </select>
            <button className="btn sm danger" disabled={!stealItem || !!state.gameOver} onClick={() => stealItem && act(s => steal(s, b.id, stealItem))}>Dérober</button>
          </div>
          <p className="muted small">Chaque témoin éveillé peut te surprendre. Discrétion {p.skills.discretion}, agilité {p.attributes.agilite}.</p>
        </details>
      )}
    </div>
  );
}

function ContractRow({ game, b }: { game: Game; b: Business }) {
  const { state, act } = game;
  // démissionner se confirme : le bouton prend la place de « Entrer en apprentissage » (playtest du 05/12, C3)
  const [askQuit, setAskQuit] = useState(false);
  const p = state.characters[state.playerId];
  const k = activeContract(state, p.id);
  const mine = state.orders.filter(o => o.status === 'taken' && o.takerId === p.id && o.businessId === b.id);
  const sale = businessesForSale(state).find(x => x.b.id === b.id);
  const over = !!state.gameOver;
  if (b.kind === 'market' && !mine.length && !sale) return null;
  const offer = jobOffer(state, b, p);
  return (
    <div className="contract-row">
      {k && k.businessId === b.id ? (
        <div className="work-row">
          <div className="work-info"><strong>Ta place · {gradeName(gradeOf(k), p.sex)}</strong><span>{k.wage} d/h · {k.hoursThisWeek}/{k.hoursPerWeek} h cette semaine{k.strikes ? ` · ${k.strikes} avertissement` : ''}</span></div>
          {askQuit
            ? <div className="slot-btns"><span className="small">Quitter ta place ?</span><button className="btn sm danger" onClick={() => { setAskQuit(false); act(quitJob); }}>Oui</button><button className="btn sm ghost" autoFocus onClick={() => setAskQuit(false)}>Non</button></div>
            : <button className="btn sm ghost" disabled={over} onClick={() => setAskQuit(true)}>Démissionner</button>}
        </div>
      ) : b.kind !== 'market' && b.ownerId !== p.id && ( /* pas de « place » à demander dans sa propre affaire (playtest C45) */
        <div className="work-row">
          <div className="work-info"><strong>{offer.grade === 'apprenti' ? 'Apprentissage' : `Place de ${gradeName(offer.grade ?? 'compagnon', p.sex).toLowerCase()}`}</strong><span>{offer.ok
            ? offer.grade === 'apprenti' ? `${offer.wage} d/h seulement, mais on t’apprend le métier (${offer.hours} h par semaine au minimum)` : `${offer.wage} d/h garantis, ${offer.hours} h par semaine au minimum${offer.byReputation ? ' · on t’engage sur ta réputation' : ''}`
            : offer.reason}</span></div>
          <button className="btn sm" disabled={!offer.ok || over} onClick={() => act(s => applyForJob(s, b.id))}>{offer.grade === 'apprenti' ? 'Entrer en apprentissage' : 'Demander'}</button>
        </div>
      )}
      {mine.map(o => (
        <div key={o.id} className="work-row">
          <div className="work-info"><strong>Commande à livrer</strong><span>{o.qty - o.delivered} {ITEMS[o.item].plural} à {o.unitPrice} d · tu en as {qty(p.inventory, o.item)} · avant le jour {o.deadlineDay + 1}</span></div>
          <button className="btn sm" disabled={qty(p.inventory, o.item) < 1 || over} onClick={() => act(s => deliver(s, o.id))}>Livrer</button>
        </div>
      ))}
      {sale && <p className="muted small">À vendre : {sale.price} d {sale.seller ? `(${fullName(state.characters[sale.seller])} veut céder son affaire)` : '(sous tutelle de l’intendance)'}.</p>}
    </div>
  );
}

function NoticeBoard({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const here = settlementIdOf(state, p.locationId);
  const orders = openOrders(state, here);
  const far = openOrders(state).filter(o => settlementIdOf(state, state.businesses[o.businessId].locationId) !== here && roadPath(state, here, settlementIdOf(state, state.businesses[o.businessId].locationId)));
  const mine = state.orders.filter(o => o.status === 'taken' && o.takerId === p.id);
  const full = mine.length >= MAX_TAKEN_ORDERS;
  return (
    <div className="board">
      <h3 className="sub">Tableau des commandes</h3>
      <Aide>Les établissements en pénurie y affichent leurs besoins. Livrer à temps rapporte un bon prix et la confiance du client ; manquer sa parole se paie.</Aide>
      {orders.length === 0 && <p className="muted">Aucune commande affichée pour l'instant.</p>}
      <ul className="orders">
        {orders.map(o => (
          <li key={o.id}>
            <span className="ico">{ITEM_ICON[o.item]}</span>
            <div><b>{o.qty} {ITEMS[o.item].plural}</b> pour {leLieu(state.businesses[o.businessId].name)}<div className="muted small">{o.unitPrice} d pièce · 3 jours pour livrer</div></div>
            <button className="btn sm" disabled={!!state.gameOver || full} onClick={() => act(s => takeOrder(s, o.id))}>Accepter</button>
          </li>
        ))}
      </ul>
      {far.length > 0 && <Section id="place-ailleurs" title="Commandes d’ailleurs" hint={String(far.length)} open={orders.length === 0}>
        <Aide>Les marchands colportent les commandes de toute la région. Le délai tient compte de la route ; une charrette affrétée livre la commande à son arrivée, avant de vendre le reste.</Aide>
        <ul className="orders">
          {far.map(o => {
            const b = state.businesses[o.businessId];
            const there = settlementIdOf(state, b.locationId);
            const local = referencePrice(state, o.item, here);
            // où trouver ce prix : la halle n'est pas toujours la moins chère (playtest C82)
            const cheapest = local === undefined ? undefined : businessesIn(state, here).find(x => x.sells.includes(o.item) && qty(x.stock, o.item) > 0 && askPrice(state, x, o.item) === local);
            // combien on en trouve ici : accepter 6 lingots quand le comptoir n'en a que 2 surprenait (playtest C91)
            const avail = businessesIn(state, here).filter(x => x.sells.includes(o.item)).reduce((n, x) => n + qty(x.stock, o.item), 0);
            return (
              <li key={o.id}>
                <span className="ico">{ITEM_ICON[o.item]}</span>
                <div><b>{o.qty} {ITEMS[o.item].plural}</b> pour {leLieu(b.name)}, à {state.settlements[there].name}
                  <div className="muted small">{o.unitPrice} d pièce{local !== undefined ? ` (ici ${local} d${cheapest ? `, ${cheapest.name}` : ''})` : ' (introuvable ici)'}{local !== undefined && <span className={avail < o.qty ? 'ko' : undefined}>{avail < o.qty ? ` · seulement ${avail} en vente ici` : ` · ${avail} en vente ici`}</span>} · {orderDelay(state, o, here)} jours pour livrer · {roadPath(state, here, there)!.hours} h de route</div></div>
                <button className="btn sm" disabled={!!state.gameOver || full} onClick={() => act(s => takeOrder(s, o.id))}>Accepter</button>
              </li>
            );
          })}
        </ul>
      </Section>}
      {mine.length > 0 && <p className="small">Tes commandes en cours : {mine.map(o => `${o.qty - o.delivered} ${ITEMS[o.item].plural} → ${state.businesses[o.businessId].name} (${state.settlements[settlementIdOf(state, state.businesses[o.businessId].locationId)].name}, avant le jour ${o.deadlineDay + 1})`).join(' ; ')}</p>}
    </div>
  );
}

function PurchaseRow({ game, b }: { game: Game; b: Business }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  if (b.kind === 'manor') return null;
  const o = purchaseOffer(state, b, p);
  return (
    <div className="work-row">
      <div className="work-info"><strong>Racheter l'affaire</strong><span>{o.ok ? `${o.price} d${o.seller ? ` à ${fullName(state.characters[o.seller])}` : ' à l’intendance'}` : o.reason}</span></div>
      <button className="btn sm" disabled={!o.ok || p.money < o.price || !!state.gameOver} onClick={() => act(s => purchaseBusiness(s, b.id))}>Racheter</button>
    </div>
  );
}

export function OwnerPanel({ game, b }: { game: Game; b: Business }) {
  const { state, act } = game;
  const over = !!state.gameOver;
  const p = state.characters[state.playerId];
  const here = p.locationId === b.locationId;
  const diag = businessDiagnosis(state, b);
  const dep = (n: number) => act(s => ownerOrder(s, b.id, { kind: 'deposit', amount: n }));
  const outputs = b.kind === 'market' ? b.sells : (Object.keys(RECIPES[b.kind]?.outputs ?? {}) as ItemId[]);
  return (
    <div className="owner">
      <div className="owner-head"><strong>Ton affaire</strong><span className="muted small">Ton contremaître achète, vend et embauche selon tes consignes.</span></div>
      <p className={diag.ok ? 'notice' : 'warn'} role="status">{diag.text}{diag.advice ? ` ${diag.advice}` : ''}</p>
      {b.startup && <p className="muted small">Jeune affaire : embauche facilitée encore {Math.max(0, 56 - (toDate(state.time).day - (b.founded ?? 0)))} jours.</p>}
      {!here && <p className="muted small">La caisse se gère sur place ({state.locations[b.locationId].name}) ; gages, effectif et stock visé se règlent d’ici. <button className="link" disabled={over} onClick={() => act(s => moveTo(s, b.locationId))}>S’y rendre</button></p>}
      <div className="owner-grid">
        <span>Caisse</span><b>{b.treasury} d</b>
        <div className="slot-btns"><button className="btn sm ghost" disabled={over || !here || b.treasury < 1} onClick={() => act(s => ownerOrder(s, b.id, { kind: 'withdraw', amount: 50 }))}>Retirer 50</button><button className="btn sm ghost" disabled={over || !here || p.money < 1} onClick={() => dep(50)}>Déposer 50</button>{diag.need !== undefined && diag.need > 0 && <button className="btn sm" disabled={over || !here || p.money < diag.need} title={p.money < diag.need ? `Il te faut ${diag.need} d` : ''} onClick={() => dep(diag.need!)}>Déposer {diag.need} (le nécessaire)</button>}</div>
        <span>Salaire</span><b>{b.wage} d/h</b>
        <div className="slot-btns"><button className="btn sm ghost" disabled={over} onClick={() => act(s => ownerOrder(s, b.id, { kind: 'wage', delta: -1 }))}>−</button><button className="btn sm ghost" disabled={over} onClick={() => act(s => ownerOrder(s, b.id, { kind: 'wage', delta: 1 }))}>+</button></div>
        <span>Ouvriers</span><b>{b.employees.length}/{b.maxWorkers}</b>
        <div className="slot-btns"><button className="btn sm ghost" disabled={over} onClick={() => act(s => ownerOrder(s, b.id, { kind: 'workers', delta: -1 }))}>−</button><button className="btn sm ghost" disabled={over} onClick={() => act(s => ownerOrder(s, b.id, { kind: 'workers', delta: 1 }))}>+</button></div>
        {outputs.map(it => (
          <FragmentRow key={it} label={`Stock visé ${ITEM_ICON[it]}`} value={`${b.targets[it] ?? 0}`}
            minus={() => act(s => ownerOrder(s, b.id, { kind: 'target', item: it, factor: 0.75 }))}
            plus={() => act(s => ownerOrder(s, b.id, { kind: 'target', item: it, factor: 1.33 }))} disabled={over} />
        ))}
        <FragmentRow label="Ton prélèvement" value={`${b.ownerDraw ?? 0} d / sem.`}
          minus={() => act(s => ownerOrder(s, b.id, { kind: 'draw', delta: -10 }))}
          plus={() => act(s => ownerOrder(s, b.id, { kind: 'draw', delta: 10 }))} disabled={over} />
      </div>
      <Section id="atelier-savoir" className="fold-sub" title="Ton savoir-faire" hint="rendement, prix, usure">
        <div className="mastery small"><ul>{masteryNotes(state, b).map(t => <li key={t}>{t}</li>)}</ul></div>
        <p className="muted small">Le prélèvement t’est versé chaque lundi, où que tu sois, tant que la caisse garde sa réserve de fonctionnement ({reserveFor(b)} d).</p>
      </Section>
      <BooksView b={b} />
      <SaleRow game={game} b={b} here={here} />
    </div>
  );
}

function FragmentRow({ label, value, minus, plus, disabled }: { label: string; value: string; minus: () => void; plus: () => void; disabled: boolean }) {
  return (<>
    <span>{label}</span><b>{value}</b>
    <div className="slot-btns"><button className="btn sm ghost" disabled={disabled} onClick={minus}>−</button><button className="btn sm ghost" disabled={disabled} onClick={plus}>+</button></div>
  </>);
}

function PropertyCard({ game, pr }: { game: Game; pr: Property }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const mine = hasAccess(pr, p);
  const over = !!state.gameOver;
  const [item, setItem] = useState<ItemId>('grain');
  const owner = pr.ownerId === p.id ? 'toi' : pr.ownerId ? fullName(state.characters[pr.ownerId]) : 'l’intendance';
  const status = pr.ownerId === p.id ? 'Ta maison' : pr.tenantId === p.id ? `Ta location · ${pr.weeklyRent} d chaque lundi` : pr.tenantId ? 'Déjà louée' : 'Libre';
  return (
    <div className="biz property">
      <div className="biz-head">
        <div><div className="biz-name">{pr.name}</div><div className="biz-meta">{status} · propriétaire : {owner} · coffre {pr.storageCap} (poids)</div></div>
        <div className="biz-till">{pr.price ? `${pr.price} d` : 'location'}</div>
      </div>
      {!mine && (
        <div className="work-row">
          <div className="work-info"><span>{pr.weeklyRent} d par semaine{pr.price && !pr.ownerId ? ` · à vendre ${pr.price} d` : ''}</span></div>
          <div className="work-btns">
            <button className="btn sm" disabled={over || !!pr.tenantId || p.money < pr.weeklyRent} onClick={() => act(s => rentHome(s, pr.id))}>Louer</button>
            {pr.price > 0 && !pr.ownerId && <button className="btn sm" disabled={over || p.money < pr.price} onClick={() => act(s => buyHome(s, pr.id))}>Acheter</button>}
          </div>
        </div>
      )}
      {mine && (
        <div className="storage">
          <div className="small">Coffre : {ITEM_IDS.filter(i => qty(pr.storage, i)).map(i => `${ITEM_ICON[i]} ${qty(pr.storage, i)}`).join('  ') || 'vide'} · {weightOf(pr.storage)}/{pr.storageCap} — Besace : {weightOf(p.inventory)}/{carryCapacity(p)}</div>
          <div className="crime-row">
            <select id={`item-${pr.id}`} value={item} onChange={e => setItem(e.target.value as ItemId)}>
              {ITEM_IDS.map(i => <option key={i} value={i}>{ITEMS[i].name} (poids {WEIGHT[i]})</option>)}
            </select>
            <button className="btn sm ghost" disabled={over || qty(p.inventory, item) < 1} onClick={() => act(s => store(s, pr.id, item, qty(p.inventory, item)))}>Tout ranger ({qty(p.inventory, item)})</button>
            <button className="btn sm ghost" disabled={over || qty(pr.storage, item) < 1} onClick={() => act(s => takeOut(s, pr.id, item, Math.min(qty(pr.storage, item), Math.floor((carryCapacity(p) - weightOf(p.inventory)) / WEIGHT[item]))))}>Prendre</button>
            {pr.tenantId === p.id && <button className="btn sm ghost" disabled={over} onClick={() => act(s => leaveHome(s, pr.id))}>Rendre le logement</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function FoundingCard({ game }: { game: Game }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const [capital, setCapital] = useState(250);
  const names: Partial<Record<BusinessKind, string>> = { market: 'Comptoir de négoce', bakery: 'Boulangerie', tavern: 'Cabaret', forge: 'Atelier de forge' };
  return (
    <details className="board founding">
      <summary className="sub">Fonder un établissement</summary>
      <p className="muted small">L’intendance vend un terrain et fait bâtir ; le fonds de roulement part dans la caisse de la nouvelle affaire, qui achète et embauche dès le lendemain. Regarde la demande locale : une affaire sans clients ne vend rien. Un comptoir achète et revend de tout : idéal pour stocker ce que tu rapportes d’ailleurs.</p>
      <label className="small" htmlFor="capital">Fonds de roulement : <b>{capital} d</b></label>
      <input id="capital" type="range" min={50} max={400} step={25} value={capital} onChange={e => setCapital(Number(e.target.value))} />
      <ul className="orders">
        {FOUNDABLE.map(k => (
          <li key={k}>
            <span className="ico">🏗</span>
            <div><b>{names[k]}</b> <span className={`demand ${opportunityLabel(state, k, state.locations[p.locationId].settlementId).level}`} title={opportunityLabel(state, k, state.locations[p.locationId].settlementId).why}>demande {opportunityLabel(state, k, state.locations[p.locationId].settlementId).level}</span>
              <div className="muted small">{opportunityLabel(state, k, state.locations[p.locationId].settlementId).why}</div>
              <div className={capital < recommendedCapital(k) ? 'warn small' : 'muted small'}>Fonds conseillé : {recommendedCapital(k)} d{capital < recommendedCapital(k) ? ' — avec moins, l’affaire risque de ne pas pouvoir embaucher' : ''}</div>
              <div className="muted small">{foundingCost(p, k)} d de travaux{foundingCost(p, k)! < (FOUNDING_COST[k] ?? 0) ? ' (prix de maître)' : ''} + {capital} d = <b>{(foundingCost(p, k) ?? 0) + capital} d</b>{p.money < (foundingCost(p, k) ?? 0) + capital ? <span className="ko"> · il te manque {(foundingCost(p, k) ?? 0) + capital - p.money} d</span> : ''}</div></div>
            <button className="btn sm" disabled={!!state.gameOver || p.money < (foundingCost(p, k) ?? 0) + capital} onClick={() => act(s => found(s, k, capital))}>Fonder</button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Armory({ game, b }: { game: Game; b: Business }) {
  const { state, act } = game;
  const p = state.characters[state.playerId];
  const over = !!state.gameOver;
  const metal = qty(b.stock, 'tools');
  const men = retinue(state);
  const [forId, setForId] = useState<string>('');
  const wearer = forId ? state.characters[forId] : p;
  return (
    <details className="board armory">
      <summary className="sub">Armurerie — {metal} pièce{metal > 1 ? 's' : ''} de métal ouvré en réserve</summary>
      <p className="muted small">Chaque arme ou armure est forgée avec le métal de la forge (ses outils en stock) : si la réserve est vide, il faut attendre qu’elle produise. L’équipement compte en combat et s’use à chaque coup.{p.skills.artisanat >= 50 ? ' Artisan aguerri, tu forges toi-même (2 h) : tu ne paies que le métal et l’usage de la forge.' : ' Dès 50 en artisanat, tu pourras forger toi-même, au prix du métal.'}</p>
      {men.length > 0 && <label className="small">Pour : <select value={forId} onChange={e => setForId(e.target.value)}><option value="">toi</option>{men.map(c => <option key={c.id} value={c.id}>{fullName(c)} (homme d’armes)</option>)}</select></label>}
      <ul className="orders">
        {GEAR_IDS.map(id => {
          const g = GEAR[id];
          const price = gearPriceFor(state, b, id, p);
          const worn = wearer?.gear?.[g.slot]?.id === id;
          return (
            <li key={id}>
              <span className="ico">{g.slot === 'weapon' ? '⚔' : '🛡'}</span>
              <div><b>{g.name}</b>{worn && <span className="demand forte">porté</span>}
                <div className="muted small">{g.attack ? `attaque +${g.attack}` : ''}{g.attack && g.defense ? ' · ' : ''}{g.defense ? `défense +${g.defense}` : ''} · {g.note}</div>
                <div className="muted small">{price} d · {g.units} pièce{g.units > 1 ? 's' : ''} de métal{metal < g.units ? ' (réserve insuffisante)' : ''}</div></div>
              <button className="btn sm" disabled={over || p.money < price || metal < g.units} onClick={() => act(s => buyGear(s, b.id, id, forId || undefined))}>Forger</button>
            </li>
          );
        })}
      </ul>
      {(['weapon', 'armor'] as const).map(slot => {
        const g = p.gear?.[slot];
        if (!g || !g.wear) return null;
        const cost = repairCost(state, b, p, slot);
        return <div key={slot} className="work-row"><div className="work-info"><strong>Réparer : {GEAR[g.id].name}</strong><span>usure {g.wear}/{GEAR[g.id].durability}</span></div><button className="btn sm ghost" disabled={over || p.money < cost} onClick={() => act(s => repairGear(s, b.id, slot))}>Réparer ({cost} d)</button></div>;
      })}
    </details>
  );
}

export type { GameState };

/** Livre de comptes : la semaine en cours et les précédentes (phase 13). */
function BooksView({ b }: { b: Business }) {
  const weeks: { label: string; k: Books }[] = [];
  if (b.books) { weeks.push({ label: 'Cette semaine', k: b.books.cur }); b.books.past.forEach((k, i) => weeks.push({ label: i === 0 ? 'Semaine dernière' : `Il y a ${i + 1} sem.`, k })); }
  if (!weeks.length) return <p className="muted small">Livre de comptes : il s’ouvrira au premier denier qui entre ou sort.</p>;
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return (
    <Section id="atelier-comptes" className="fold-sub books" title="Livre de comptes" alert={weekResult(weeks[0].k) < 0} hint={`cette semaine ${sign(weekResult(weeks[0].k))} d`}>
      <table className="small">
        <thead><tr><th></th>{weeks.slice(0, 3).map(w => <th key={w.label}>{w.label}</th>)}</tr></thead>
        <tbody>
          <tr><td>Ventes</td>{weeks.slice(0, 3).map(w => <td key={w.label}>{w.k.sales + w.k.other}</td>)}</tr>
          <tr><td>Achats</td>{weeks.slice(0, 3).map(w => <td key={w.label}>−{w.k.purchases}</td>)}</tr>
          <tr><td>Gages</td>{weeks.slice(0, 3).map(w => <td key={w.label}>−{w.k.wages}</td>)}</tr>
          <tr><td>Impôts</td>{weeks.slice(0, 3).map(w => <td key={w.label}>−{w.k.taxes}</td>)}</tr>
          <tr><td><b>Résultat</b></td>{weeks.slice(0, 3).map(w => <td key={w.label} className={weekResult(w.k) >= 0 ? 'ok' : 'ko'}><b>{sign(weekResult(w.k))}</b></td>)}</tr>
          <tr><td>Tes apports / prélèvements</td>{weeks.slice(0, 3).map(w => <td key={w.label}>{sign(w.k.ownerIn)} / −{w.k.ownerOut}</td>)}</tr>
        </tbody>
      </table>
    </Section>
  );
}

function SaleRow({ game, b, here }: { game: Game; b: Business; here: boolean }) {
  const { state, act } = game;
  const [ask, setAsk] = useState(false);
  const o = saleOffer(state, b);
  return (
    <div className="save-row">
      {!o && <span className="muted small">Personne ici ne peut racheter ton affaire pour l’instant.</span>}
      {o && !ask && <button className="btn sm ghost" disabled={!!state.gameOver || !here} title={here ? '' : 'La vente se conclut sur place'} onClick={() => setAsk(true)}>Vendre ({o.price} d{o.toManor ? ', à l’intendance' : ` à ${o.buyer!.firstName}`})</button>}
      {o && ask && <><span className="small">Céder {b.name} pour {o.price} d ?</span><button className="btn sm danger" onClick={() => { setAsk(false); act(s => sellOwnBusiness(s, b.id)); }}>Oui</button><button className="btn sm ghost" onClick={() => setAsk(false)}>Non</button></>}
    </div>
  );
}
