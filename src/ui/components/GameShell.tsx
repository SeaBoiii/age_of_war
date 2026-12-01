import { useEffect, useState } from 'react';
import { LaneMap } from '../hud/LaneMap';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { AbilityId } from '../../game/types';
import { useGameState } from '../hooks/useGameState';
import { CommandDeck, DoctrinePanel, TargetingHint, Toasts, TopBar } from '../hud/Hud';
import { FortificationPanel } from '../hud/Fortifications';
import { SpectatorDeck } from '../hud/Spectator';
import { Codex, HowToPlay, ProgressPanel, SettingsPanel } from '../menus/Panels';
import { CinematicBanner, LoadingScreen, MainMenu, PauseMenu, ResultsScreen } from '../menus/Screens';
import { DebugConsole } from './DebugConsole';
import { PhaserViewport } from './PhaserViewport';

const ABILITY_KEYS: Record<string, AbilityId> = { q: 'rally', w: 'aegis', r: 'ancestral_echo', f: 'chrono_strike' };

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function usePortrait(): boolean {
  const query = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.05;
  const [portrait, setPortrait] = useState(query);
  useEffect(() => {
    const onResize = () => setPortrait(query());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return portrait;
}

export function GameShell() {
  const state = useGameState();
  const portrait = usePortrait();
  const [rotateDismissed, setRotateDismissed] = useState(false);

  // Unlock Web Audio on the first gesture anywhere (browser autoplay policy).
  useEffect(() => {
    const unlock = () => AudioEngine.instance.unlock();
    window.addEventListener('pointerdown', unlock, { once: false, passive: true });
    window.addEventListener('keydown', unlock, { once: false });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    AudioEngine.instance.applySettings(state.settings);
  }, [state.settings]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) {
        return;
      }
      const s = gameBridge.getState();
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        if (s.targeting) {
          gameBridge.dispatch({ type: 'cancel_targeting' });
        } else if (s.turretPanel.open && s.mode === 'playing' && !s.paused) {
          gameBridge.dispatch({ type: 'set_turret_panel', open: false });
        } else if (s.panel) {
          gameBridge.dispatch({ type: 'set_panel', panel: null });
        } else if (s.mode === 'playing') {
          gameBridge.dispatch({ type: 'toggle_pause' });
        }
        event.preventDefault();
        return;
      }
      // Never act on gameplay shortcuts while a dialog or pause is open.
      if (s.panel || (s.mode === 'playing' && (s.paused || s.cinematic !== 'none'))) {
        return;
      }
      if (s.mode === 'menu' && key === 'enter' && s.loading.ready) {
        gameBridge.dispatch({ type: 'start_match' });
        return;
      }
      if (s.mode !== 'playing' || !s.hud) {
        return;
      }
      if (/^[1-9]$/.test(key) && s.turretPanel.open) {
        const slot = Number(key) - 1;
        if (slot < s.hud.fortifications.maxSlots) {
          gameBridge.dispatch({ type: 'set_turret_panel', open: true, slot });
          event.preventDefault();
        }
        return;
      }
      if (/^[1-9]$/.test(key)) {
        const card = s.hud.units[Number(key) - 1];
        if (card) {
          gameBridge.dispatch({ type: 'queue_unit', unitId: card.unitId });
          event.preventDefault();
        }
        return;
      }
      if (key === 'home') {
        gameBridge.dispatch({ type: 'camera', action: 'home' });
        event.preventDefault();
        return;
      }
      if (key === 'end') {
        gameBridge.dispatch({ type: 'camera', action: 'enemy' });
        event.preventDefault();
        return;
      }
      if (key === 'c') {
        gameBridge.dispatch({ type: 'camera', action: gameBridge.live.follow ? 'free' : 'follow' });
        return;
      }
      if (key === 'e') {
        // E ascends; in the final age it trains Veteran Drills instead.
        gameBridge.dispatch({ type: s.hud.nextAgeLabel ? 'advance_age' : 'buy_drill' });
        return;
      }
      if (key === 't') {
        gameBridge.dispatch({ type: 'set_turret_panel', open: !s.turretPanel.open });
        return;
      }
      const ability = ABILITY_KEYS[key];
      if (ability) {
        if (ability === 'chrono_strike') {
          // First press aims (reticle follows the pointer); a second press fires at the reticle.
          gameBridge.dispatch(s.targeting === ability ? { type: 'cast_ability', ability } : { type: 'begin_targeting', ability });
        } else {
          gameBridge.dispatch({ type: 'cast_ability', ability });
        }
        event.preventDefault();
        return;
      }
      if ((key === ' ' || key === 'enter') && s.targeting) {
        gameBridge.dispatch({ type: 'cast_ability', ability: s.targeting });
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const playing = state.mode === 'playing';
  // The HUD steps aside while the fortress-collapse cinematic plays.
  const hudVisible = playing && state.cinematic === 'none';
  const stageClass = `${state.settings.largeText ? 'large-text' : ''} ${state.settings.reducedMotion ? 'reduced-motion' : ''}`;

  // Menus, dialogs and results. In landscape they sit on the stage; on portrait phones the
  // stage is a short strip, so they move to a full-screen sheet instead.
  const screens = (
    <>
      {state.mode === 'menu' && !state.panel && <MainMenu state={state} />}
      {playing && state.paused && !state.panel && <PauseMenu state={state} />}
      {state.mode === 'ended' && !state.panel && <ResultsScreen state={state} />}
      {state.panel === 'howto' && <HowToPlay />}
      {state.panel === 'codex' && <Codex state={state} />}
      {state.panel === 'settings' && <SettingsPanel state={state} />}
      {state.panel === 'progress' && <ProgressPanel state={state} />}
      <LoadingScreen state={state} />
    </>
  );

  return (
    <div className={`app-root ${portrait ? 'layout-stacked' : ''} ${stageClass}`}>
      <div className="stage">
        <PhaserViewport />
        <div className="overlay">
          {hudVisible && <TopBar state={state} />}
          {hudVisible && <LaneMap state={state} />}
          {hudVisible && !portrait && <CommandDeck state={state} />}
          {hudVisible && !portrait && <SpectatorDeck state={state} />}
          {hudVisible && !portrait && <DoctrinePanel state={state} />}
          {hudVisible && !portrait && !state.hud?.doctrineOffer && <FortificationPanel state={state} />}
          {hudVisible && <Toasts state={state} />}
          {hudVisible && <TargetingHint state={state} />}
          <CinematicBanner state={state} />
          {!portrait && screens}
        </div>
      </div>
      {portrait && <div className={`sheet-host ${stageClass}`}>{screens}</div>}
      {portrait && (
        <div className="relative w-full flex-1 overflow-y-auto" style={{ ['--u' as string]: '1.8vw' }}>
          {hudVisible && <DoctrinePanel state={state} stacked />}
          {hudVisible && !state.hud?.doctrineOffer && <FortificationPanel state={state} stacked />}
          {hudVisible && <CommandDeck state={state} stacked />}
          {hudVisible && <SpectatorDeck state={state} stacked />}
          {!rotateDismissed && (
            <div className="frame bottom-3 mx-3 mb-3 flex items-center gap-3 p-3 text-sm" style={{ position: 'sticky' }}>
              <span className="rotate-hint inline-block text-2xl" aria-hidden="true">&#9645;</span>
              <span className="flex-1">For the best view of the battlefield, rotate your device to landscape.</span>
              <button type="button" className="btn btn-ghost" style={{ padding: '0.3em 0.8em' }} onClick={() => setRotateDismissed(true)}>OK</button>
            </div>
          )}
        </div>
      )}
      {import.meta.env.DEV && playing && <DebugConsole state={state} />}
    </div>
  );
}
