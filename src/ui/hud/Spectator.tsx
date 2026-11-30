import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { AGE_IDS, type Side } from '../../game/types';
import { AGE_THEME } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { GameUiState, SpectatorSideHud } from '../../state/types';
import { AgeEmblem, EchoIcon, GoldIcon, HelmIcon, PauseIcon, SkullIcon } from '../icons';
import { portraitUrl } from '../assetUrl';
import { Corners } from '../ornaments';
import { TurretPortrait } from './Fortifications';
import { factionInfo } from '../faction';

const px = (n: number) => `calc(var(--u) * ${n})`;
const fs = (min: number, n: number) => `max(${min}px, calc(var(--u) * ${n}))`;

function SideCard({ state, side, data }: { state: GameUiState; side: Side; data: SpectatorSideHud }) {
  const faction = factionInfo(state, side);
  const hud = state.hud!;
  const ageIndex = side === 'player' ? hud.player.ageIndex : hud.ai.ageIndex;
  const difficulty = GAME_CONFIG.difficulties[side === 'player' ? state.spectate.left : state.spectate.right];
  const mirrored = side === 'ai';
  return (
    <div className="frame deck-module spectator-side" style={{ ['--faction' as string]: faction.css, width: px(42) }}>
      <Corners size={px(2.4)} />
      <div className={`flex items-center gap-[calc(var(--u)*1)] ${mirrored ? 'flex-row-reverse text-right' : ''}`}>
        <AgeEmblem age={AGE_IDS[ageIndex]!} size={px(4.6)} />
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold leading-tight" style={{ color: faction.css, fontSize: fs(12, 1.9) }}>{faction.name}</div>
          <div className="truncate text-[var(--ink-muted)]" style={{ fontSize: fs(9, 1.3) }}>{difficulty.name} commander - {GAME_CONFIG.ages[ageIndex]!.label}</div>
        </div>
      </div>
      <div className={`mt-[calc(var(--u)*0.8)] flex flex-wrap items-center gap-x-[calc(var(--u)*1.4)] gap-y-1 tabular-nums ${mirrored ? 'justify-end' : ''}`} style={{ fontSize: fs(10, 1.45) }}>
        <span className="flex items-center gap-1 font-bold text-[var(--gold)]"><GoldIcon size="1em" />{data.gold}<span className="font-normal text-[var(--ink-muted)]">+{data.income.toFixed(0)}/s</span></span>
        <span className="flex items-center gap-1 font-bold text-[var(--echo)]"><EchoIcon size="1em" />{Math.floor(data.echo)}</span>
        <span className="flex items-center gap-1 text-[var(--ink-soft)]"><HelmIcon size="1em" />{data.army}</span>
        <span className="flex items-center gap-1 text-[var(--ink-soft)]"><SkullIcon size="1em" />{data.kills}</span>
      </div>
      <div className={`mt-[calc(var(--u)*0.8)] flex items-end gap-[calc(var(--u)*0.5)] ${mirrored ? 'flex-row-reverse' : ''}`}>
        {data.turrets.map((turret, slot) => (
          <span key={slot} className={`spectator-slot ${slot >= data.slotsUnlocked ? 'locked' : ''}`} title={turret ? `${GAME_CONFIG.turrets[turret.typeId]!.name} Mk ${['I', 'II', 'III'][turret.level]}` : slot >= data.slotsUnlocked ? 'Locked slot' : 'Empty slot'}>
            {turret ? <TurretPortrait turretId={turret.typeId} role={turret.role} size="100%" /> : null}
            {turret && <span className="spectator-mk">{['I', 'II', 'III'][turret.level]}</span>}
          </span>
        ))}
        <span className="flex-1" />
        {data.topUnits.map((u) => (
          <span key={u.unitId} className="spectator-unit" title={GAME_CONFIG.units[u.unitId].name} style={{ backgroundImage: `url(${portraitUrl(u.unitId)})` }}>
            <span className="count">{u.count}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Watch mode command deck: both commanders, battle speed and live commentary. */
export function SpectatorDeck({ state, stacked = false }: { state: GameUiState; stacked?: boolean }) {
  const hud = state.hud;
  if (!hud?.spectator) {
    return null;
  }
  const speeds: Array<1 | 2 | 4> = [1, 2, 4];
  return (
    <div className={`deck ${stacked ? 'deck-stacked' : ''}`}>
      <SideCard state={state} side="player" data={hud.spectator.player} />
      <div className="flex justify-center">
        <div className="frame deck-module flex w-full max-w-[calc(var(--u)*70)] flex-col gap-[calc(var(--u)*0.8)]">
          <Corners size={px(2.4)} />
          <div className="compact-hide ribbon ribbon-echo deck-module-title"><span>War Chronicle</span></div>
          <div className="flex items-center justify-center gap-[calc(var(--u)*0.6)]">
            {speeds.map((speed) => (
              <button key={speed} type="button" className={`speed-chip ${state.spectate.speed === speed ? 'on' : ''}`} aria-pressed={state.spectate.speed === speed}
                onClick={() => { AudioEngine.instance.ui('click'); gameBridge.dispatch({ type: 'set_spectate', patch: { speed } }); }}>
                {speed}x
              </button>
            ))}
            <button type="button" className="speed-chip" aria-label="Pause" onClick={() => gameBridge.dispatch({ type: 'toggle_pause' })}><PauseIcon size="1em" /></button>
          </div>
          <ol className="feed" aria-live="polite" style={{ fontSize: fs(10, 1.35) }}>
            {state.feed.length === 0 && <li className="text-[var(--ink-muted)]">Both commanders are mustering their first warriors...</li>}
            {state.feed.slice(-4).map((entry) => {
              const color = entry.side ? factionInfo(state, entry.side).css : 'var(--warn)';
              return (
                <li key={entry.id} className="feed-line" style={{ ['--tone' as string]: color }}>
                  <span className="tabular-nums text-[var(--ink-muted)]">{`${Math.floor(entry.atMs / 60000)}:${String(Math.floor((entry.atMs / 1000) % 60)).padStart(2, '0')}`}</span>
                  <span className="dot" style={{ background: AGE_THEME[AGE_IDS[entry.ageIndex] ?? 'hearth'].css }} />
                  <span>{entry.text}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <SideCard state={state} side="ai" data={hud.spectator.ai} />
    </div>
  );
}

