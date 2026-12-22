import { useCallback, useEffect, useRef, useState } from 'react';
import { activeIncidents, chapterWaiting, charactersAt, pendingAffairCard, setAffairLater, defaultSleep, drinkAle, eat, minutesUntilHour, moveTo, setChapterLater, settlementIdOf, sleep, toDate, wait } from '../engine';
import { ActionPanel, nextStop } from './ActionPanel';
import { sound } from './audio';
import { ErrorBoundary } from './ErrorBoundary';
import { HelpModal } from './HelpModal';
import { CharacterCreation } from './CharacterCreation';
import { LocationPanel } from './LocationPanel';
import { NpcDialog } from './NpcDialog';
import { EncounterEnd, EncounterModal } from './EncounterModal';
import { SuccessionModal } from './SuccessionModal';
import { StoryModal } from './StoryModal';
import { AffairCard } from './AffairCard';
import { SaveMenu } from './SaveMenu';
import { SIDE_TABS, SidePanels, type SideTab } from './SidePanels';
import { Toasts } from './Toasts';
import { TopBar } from './TopBar';
import { useGame } from './useGame';
import { usePrefs } from './prefs';
import { VillageMap } from './VillageMap';
import { useModal } from './a11y';
import { DaysPass } from './DaysPass';
import { openFold } from './folds';
import { Asleep } from './Section';
import { MobileNav, useNarrow, type MobileButton, type MobilePane } from './MobileNav';

const INDOOR = new Set(['tavern', 'bakery', 'forge', 'manor', 'houses', 'market']);

export function App() {
  return <ErrorBoundary><Game /></ErrorBoundary>;
}

function Game() {
  const game = useGame();
  const prefsApi = usePrefs();
  const { prefs, update } = prefsApi;
  const { state, act } = game;
  const [talkTo, setTalkTo] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  // story 008 : un chapitre mis de côté (« Plus tard ») reste fermé jusqu'à ce qu'on le rouvre depuis le Journal ;
  // la mise de côté est gardée dans la partie, donc dans la sauvegarde (C2)
  const [, setStoryShown] = useState(0);
  const setLater = (later: boolean) => { setChapterLater(state, later); setStoryShown(v => v + 1); };
  // l'onglet ouvert survit au rechargement (playtest C37) ; simple confort, sans effet si le stockage est refusé
  const [tab, setTabRaw] = useState<SideTab>(() => {
    try { const t = localStorage.getItem('kz-tab') as SideTab | null; if (t && SIDE_TABS.includes(t)) return t; } catch { /* stockage indisponible */ }
    return 'perso';
  });
  // fin de combat : un récapitulatif reste à l'écran jusqu'à « Continuer » (playtest C42)
  const hadFight = useRef(!!state.encounter);
  const [afterFight, setAfterFight] = useState<string | null>(null);
  useEffect(() => {
    const now = !!state.encounter;
    if (hadFight.current && !now && !state.gameOver && !state.pendingSuccession) setAfterFight(game.feed[0]?.text ?? 'Le combat est terminé.');
    hadFight.current = now;
  }, [game.version, state.encounter, state.gameOver, state.pendingSuccession, game.feed]);
  const setTab = useCallback((t: SideTab) => { setTabRaw(t); try { localStorage.setItem('kz-tab', t); } catch { /* ignoré */ } }, []);
  // depuis la halle, un lien ouvre directement le formulaire des charrettes (playtest C21 : il était introuvable)
  useEffect(() => {
    const open = () => {
      setTab('affaires');
      setPaneRaw('side');
      openFold('biens-charrettes');
      window.setTimeout(() => {
        const d = document.getElementById('charrettes') as HTMLDetailsElement | null;
        if (d) { d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      }, 60);
    };
    window.addEventListener('kz-open-charter', open);
    return () => window.removeEventListener('kz-open-charter', open);
  }, []);
  const p = state.characters[state.playerId];
  const d = toDate(state.time);
  // story 025 : sur téléphone, une vue à la fois, choisie dans la barre du bas ; la vue survit au rechargement
  const narrow = useNarrow();
  const [pane, setPaneRaw] = useState<MobilePane>(() => {
    try { const v = localStorage.getItem('kz-pane') as MobilePane | null; if (v && ['lieu', 'actions', 'side'].includes(v)) return v; } catch { /* stockage indisponible */ }
    return 'lieu';
  });
  const setPane = useCallback((v: MobilePane) => {
    setPaneRaw(v);
    try { localStorage.setItem('kz-pane', v); } catch { /* ignoré */ }
    window.scrollTo({ top: 0 });
  }, []);
  const lastTab = useRef<SideTab>(tab === 'journal' ? 'perso' : tab);
  if (tab !== 'journal') lastTab.current = tab;
  const pickView = (b: MobileButton) => {
    if (b === 'moi') { setTab(lastTab.current); setPane('side'); }
    else if (b === 'journal') { setTab('journal'); setPane('side'); }
    else setPane(b);
    sound.play('page');
  };
  const activeButton: MobileButton = pane === 'side' ? (tab === 'journal' ? 'journal' : 'moi') : pane;
  const here = charactersAt(state, p.locationId).filter(c => !c.isPlayer).length;
  const blocked = !!state.encounter || !!state.pendingSuccession || !!state.gameOver;
  const saved = !game.startupError && !!game.store?.getItem('kingdom-zero:save:auto');
  // une carte de décision est une fenêtre : V (vivre une semaine) ou D (dormir) n'agissent pas derrière elle (story 039, C7)
  const modalOpen = game.living || menu || help || !!talkTo || blocked || game.creating || chapterWaiting(state) || !!pendingAffairCard(state);

  // Ambiance sonore : suit l'heure, la saison, le lieu et la météo
  const locKind = state.locations[p.locationId]?.kind ?? 'square';
  const storm = activeIncidents(state, settlementIdOf(state, p.locationId)).some(i => i.kind === 'grand_froid');
  useEffect(() => {
    sound.setScene({ hour: d.hour, season: d.season, locKind, indoor: INDOOR.has(locKind) && !(locKind === 'market' && d.hour < 20), storm, muted: !prefs.sound, volume: prefs.volume });
  }, [d.hour, d.season, locKind, storm, prefs.sound, prefs.volume]);
  // Le son ne peut démarrer qu'après un geste de l'utilisateur
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  const shortcut = useCallback((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === '?' || k === 'h') { setHelp(h => !h); e.preventDefault(); return; }
    if (k === 's') { update({ sound: !prefs.sound }); return; }
    if (modalOpen) return; // les fenêtres gèrent leurs propres touches (Échap)
    const n = Number(e.key);
    if (n >= 1 && n <= SIDE_TABS.length) { setTab(SIDE_TABS[n - 1]); sound.play('page'); return; }
    switch (k) {
      case 'm': act(eat); break;
      case 'b': act(drinkAle); break;
      case 'a': act(s => wait(s, 60)); break;
      case 'j': act(s => wait(s, minutesUntilHour(s.time, nextStop(toDate(s.time).hour).hour))); break;
      case 'v': game.live(7); break;
      case 'p': setMenu(true); break;
      case 'k': game.quickSave(); break;
      case 'l': game.quickLoad(); break;
      case 'd': {
        const mode = defaultSleep(state);
        if (mode) act(s => sleep(s, mode));
        break;
      }
      default: return;
    }
    e.preventDefault();
  }, [act, modalOpen, prefs.sound, state, update, game]);
  useEffect(() => {
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [shortcut]);

  return (
    <div className="app">
      <a className="skip" href="#actions" onClick={() => setPaneRaw('actions')}>Aller aux actions</a>
      <TopBar state={state} onMenu={() => setMenu(true)} onHelp={() => setHelp(true)} soundOn={prefs.sound} onSound={() => update({ sound: !prefs.sound })} onSave={!blocked ? game.quickSave : undefined} />
      <main className="layout" data-pane={narrow ? pane : undefined}>
        <div className="col-main">
          <div className="pane" data-pane="lieu">
            <Asleep awake={!narrow || pane === 'lieu'}>
              <VillageMap state={state} onTravel={id => act(s => moveTo(s, id))} onSelect={() => { /* déjà sur place */ }} />
              <LocationPanel game={game} onTalk={setTalkTo} />
            </Asleep>
          </div>
        </div>
        <div className="col-side">
          <div className="pane" data-pane="actions"><Asleep awake={!narrow || pane === 'actions'}><ActionPanel game={game} showGuide={prefs.guide} onHelp={() => setHelp(true)} /></Asleep></div>
          <div className="pane" data-pane="side"><Asleep awake={!narrow || pane === 'side'}><SidePanels game={game} onTalk={setTalkTo} tab={tab} onTab={setTab} onStory={() => setLater(false)} onAffair={(id: string) => { setAffairLater(state, id, false); setStoryShown(v => v + 1); }} narrow={narrow} /></Asleep></div>
        </div>
      </main>
      {narrow && !game.creating && <MobileNav active={activeButton} onPick={pickView} here={here} />}
      {game.living && <DaysPass game={game} />}
      <Toasts toasts={game.toasts} onDismiss={game.dismiss} />
      {state.encounter && !state.gameOver && !state.pendingSuccession && <EncounterModal game={game} />}
      {afterFight && !state.encounter && <EncounterEnd text={afterFight} onClose={() => setAfterFight(null)} />}
      {chapterWaiting(state) && !state.encounter && !state.pendingSuccession && !state.gameOver && !menu && !game.creating && !talkTo
        && <StoryModal game={game} onLater={() => setLater(true)} />}
      {(() => {
        // story 014 : une affaire attend une décision ; jamais par-dessus un chapitre, une rencontre ou un menu
        if (chapterWaiting(state) || state.encounter || state.pendingSuccession || state.gameOver || menu || game.creating || talkTo) return null;
        const card = pendingAffairCard(state);
        return card ? <AffairCard key={card.affairId + card.title} game={game} card={card} onLater={() => { setAffairLater(state, card.affairId, true); setStoryShown(v => v + 1); }} /> : null;
      })()}
      {state.pendingSuccession && !menu && <SuccessionModal game={game} onMenu={() => setMenu(true)} />}
      {talkTo && !state.encounter && <NpcDialog game={game} npcId={talkTo} onClose={() => setTalkTo(null)} />}
      {help && <HelpModal state={state} prefsApi={prefsApi} onClose={() => setHelp(false)} />}
      {menu && <SaveMenu game={game} onClose={() => setMenu(false)} />}
      {state.gameOver && !menu && !game.creating && <GameOver text={state.gameOver} onMenu={() => setMenu(true)} />}
      {game.creating && !menu && <CharacterCreation game={game} canCancel={!!saved} onLoad={() => setMenu(true)} />}
    </div>
  );
}

function GameOver({ text, onMenu }: { text: string; onMenu: () => void }) {
  const ref = useModal<HTMLDivElement>();
  return (
    <div className="modal-back">
      <div ref={ref} className="modal gameover" role="alertdialog" aria-modal="true" aria-labelledby="go-title">
        <h2 id="go-title">Fin de vie</h2>
        <p>{text}</p>
        <p className="muted">Personne de ta famille ni de tes proches ne peut reprendre le flambeau. Le royaume continue sans toi.</p>
        <button className="btn" onClick={onMenu}>Charger une sauvegarde / nouvelle partie</button>
      </div>
    </div>
  );
}
