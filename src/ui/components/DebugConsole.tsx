import { useState } from 'react';
import type { GameUiState } from '../../state/types';

/** Development-only AI decision log (never rendered in production builds). */
export function DebugConsole({ state }: { state: GameUiState }) {
  const [open, setOpen] = useState(false);
  const last = state.debugLogs[state.debugLogs.length - 1] ?? 'No AI decisions yet.';
  return (
    <div className="fixed bottom-2 right-2 z-50 w-[min(560px,90vw)] text-xs">
      <button type="button" className="btn btn-ghost w-full justify-between" style={{ padding: '0.3em 0.7em' }} onClick={() => setOpen((v) => !v)}>
        <span className="truncate font-mono text-[var(--ink-muted)]">{last}</span>
        <span>{open ? 'v' : '^'}</span>
      </button>
      {open && (
        <div className="panel scroll-area mt-1 max-h-[40vh] p-2 font-mono text-[11px] leading-snug text-[var(--ink-soft)]">
          {state.hud && (
            <div className="mb-1 text-[var(--bronze-hi)]">
              Ages {state.hud.player.ageIndex + 1}/{state.hud.ai.ageIndex + 1} - Turrets {state.hud.player.turretLevel + 1}/{state.hud.ai.turretLevel + 1} - Pop {state.hud.player.population}/{state.hud.ai.population}
            </div>
          )}
          {[...state.debugLogs].reverse().map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
