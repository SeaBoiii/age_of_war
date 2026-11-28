import { useEffect, useState } from 'react';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { AbilityId } from '../../game/types';
import { useGameState } from '../hooks/useGameState';
import { CommandDeck, DoctrinePanel, TargetingHint, Toasts, TopBar } from '../hud/Hud';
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
      if (/^[1-9]$/.test(key)) {
        const card = s.hud.units[Number(key) - 1];
        if (card) {
          gameBridge.dispatch({ type: 'queue_unit', unitId: card.unitId });
          event.preventDefault();
        }
        return;
      }
      if (key === 'e') {
        gameBridge.dispatch({ type: 'advance_age' });
        return;
      }
      if (key === 't') {
        gameBridge.dispatch({ type: 'upgrade_turret' });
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
  const stageClass = `${state.settings.largeText ? 'large-text' : ''} ${state.settings.reducedMotion ? 'reduced-motion' : ''}`;

  return (
    <div className={`app-root ${portrait ? 'layout-stacked' : ''} ${stageClass}`}>
      <div className="stage" style={{ ['--u' as string]: '1cqh' }}>
        <PhaserViewport />
        <div className="overlay">
          {playing && <TopBar state={state} />}
          {playing && !portrait && <CommandDeck state={state} />}
          {playing && <DoctrinePanel state={state} />}
          {playing && <Toasts state={state} />}
          {playing && <TargetingHint state={state} />}
          <CinematicBanner state={state} />
          {state.mode === 'menu' && !state.panel && <MainMenu state={state} />}
          {playing && state.paused && !state.panel && <PauseMenu state={state} />}
          {state.mode === 'ended' && !state.panel && <ResultsScreen state={state} />}
          {state.panel === 'howto' && <HowToPlay />}
          {state.panel === 'codex' && <Codex state={state} />}
          {state.panel === 'settings' && <SettingsPanel state={state} />}
          {state.panel === 'progress' && <ProgressPanel state={state} />}
          <LoadingScreen state={state} />
        </div>
      </div>
      {portrait && (
        <div className="relative w-full flex-1" style={{ ['--u' as string]: '0.82vw' }}>
          {playing && <CommandDeck state={state} />}
          {!rotateDismissed && (
            <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-xl border border-[var(--line)] bg-black/70 p-3 text-sm">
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
