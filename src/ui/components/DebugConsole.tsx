import { useState } from 'react';
import type { GameUiState } from '../../state/types';

const HIDDEN = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('qa');

/**
 * Development-only AI decision log (never rendered in production builds). It sits as a small
 * chip on the left edge so it never covers the command deck, and is hidden in QA captures.
 */
export function DebugConsole({ state }: { state: GameUiState }) {
  const [open, setOpen] = useState(false);
  if (HIDDEN) {
    return null;
  }
  const last = state.debugLogs[state.debugLogs.length - 1] ?? 'No AI decisions yet.';
  return (
    <div className="fixed left-2 top-1/2 z-50 w-[min(420px,60vw)] -translate-y-1/2 text-xs opacity-80 hover:opacity-100">
      <button type="button" className="btn btn-ghost max-w-full justify-between gap-2" style={{ padding: '0.25em 0.6em' }} onClick={() => setOpen((v) => !v)} title="AI decision log (dev only)">
        <span className="font-mono text-[var(--bronze-hi)]">AI</span>
        {open && <span className="truncate font-mono text-[var(--ink-muted)]">{last}</span>}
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
