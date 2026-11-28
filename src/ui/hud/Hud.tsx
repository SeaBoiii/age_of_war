import { useEffect, useState } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { CODEX, counterSummary } from '../../game/content/codex';
import { AGE_IDS, UNIT_CLASS_LABELS, type AbilityId, type DoctrineId } from '../../game/types';
import { AGE_THEME, FACTION_PALETTES } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { BattleHud, GameUiState, UnitCardHud } from '../../state/types';
import {
  AbilityGlyph,
  AdvanceIcon,
  AgeEmblem,
  ClassGlyph,
  EchoIcon,
  GoldIcon,
  HelmIcon,
  HourglassIcon,
  PauseIcon,
  RelicIcon,
  SoundIcon,
  TurretIcon,
} from '../icons';
import { portraitUrl } from '../assetUrl';

const fmtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const fmtGold = (value: number) => (value >= 10000 ? `${(value / 1000).toFixed(1)}k` : String(Math.floor(value)));

function teamCss(state: GameUiState) {
  const palette = state.progress.cosmetics.palette;
  return {
    player: FACTION_PALETTES[palette].css,
    ai: palette === 'crimson' ? FACTION_PALETTES.azure.css : FACTION_PALETTES.crimson.css,
  };
}

function click(): void {
  AudioEngine.instance.unlock();
  AudioEngine.instance.ui('click');
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function FortressPlate({ side, hud, color }: { side: 'player' | 'ai'; hud: BattleHud; color: string }) {
  const data = side === 'player' ? hud.player : hud.ai;
  const age = GAME_CONFIG.ages[data.ageIndex]!;
  const ratio = Math.max(0, Math.min(1, data.baseHp / Math.max(1, data.baseMaxHp)));
  const danger = ratio < 0.3;
  const mirrored = side === 'ai';
  return (
    <div className={`hud-plate flex items-center gap-[calc(var(--u)*1)] rounded-[calc(var(--u)*1.2)] px-[calc(var(--u)*1.2)] py-[calc(var(--u)*0.7)] ${mirrored ? 'flex-row-reverse text-right' : ''}`}
      style={{ width: 'calc(var(--u) * 46)' }}>
      <AgeEmblem age={age.id} size="calc(var(--u) * 5.2)" className="shrink-0 age-emblem-glow" />
      <div className="min-w-0 flex-1">
        <div className={`flex items-baseline justify-between gap-2 ${mirrored ? 'flex-row-reverse' : ''}`}>
          <span className="font-display truncate font-bold" style={{ fontSize: 'max(11px, calc(var(--u) * 1.9))', color }}>
            {side === 'player' ? 'Your Stronghold' : 'Enemy Stronghold'}
          </span>
          <span className="truncate text-[var(--ink-muted)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.6))' }}>{age.fullName}</span>
        </div>
        <div className="meter mt-[calc(var(--u)*0.4)]" style={{ height: 'calc(var(--u) * 1.6)' }} role="meter" aria-label={`${side === 'player' ? 'Your' : 'Enemy'} fortress health`} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="fill" style={{ width: `${ratio * 100}%`, background: danger ? 'linear-gradient(90deg,#b8322a,#ff7a5a)' : `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 55%, white))`, marginLeft: mirrored ? 'auto' : undefined, right: mirrored ? 0 : undefined, left: mirrored ? 'auto' : 0 }} />
        </div>
        <div className={`mt-[calc(var(--u)*0.3)] flex items-center justify-between ${mirrored ? 'flex-row-reverse' : ''}`} style={{ fontSize: 'max(10px, calc(var(--u) * 1.45))' }}>
          <span className="tabular-nums text-[var(--ink-soft)]">{Math.ceil(data.baseHp).toLocaleString()} / {data.baseMaxHp.toLocaleString()}</span>
          <span className="flex items-center gap-1 text-[var(--ink-muted)]" title="Turret level">
            <TurretIcon size="1.1em" />
            {[0, 1, 2].map((l) => (
              <span key={l} className="inline-block rounded-full" style={{ width: 'calc(var(--u)*0.8)', height: 'calc(var(--u)*0.8)', background: l <= data.turretLevel ? 'var(--bronze-hi)' : 'rgba(255,255,255,0.15)' }} />
            ))}
            {data.doctrines.map((d, i) => (
              <span key={`${d}-${i}`} className="chip" style={{ padding: '0 0.4em', fontSize: '0.85em' }} title={GAME_CONFIG.doctrines[d].name}>
                {d[0]!.toUpperCase()}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

function RelicStatus({ hud, colors }: { hud: BattleHud; colors: { player: string; ai: string } }) {
  const control = hud.relic.control;
  const owner = hud.relic.owner;
  const ownerColor = owner ? colors[owner] : '#f2cf86';
  return (
    <div className="hud-plate flex flex-col items-center rounded-[calc(var(--u)*1.2)] px-[calc(var(--u)*1.4)] py-[calc(var(--u)*0.6)]" style={{ width: 'calc(var(--u) * 30)' }}>
      <div className="flex w-full items-center justify-between" style={{ fontSize: 'max(11px, calc(var(--u) * 1.8))' }}>
        <span className="flex items-center gap-1 tabular-nums text-[var(--ink-soft)]" aria-label="Match time">
          <HourglassIcon size="1em" /> {fmtTime(hud.timeMs)}
        </span>
        <span className="font-display flex items-center gap-1 font-bold" style={{ color: ownerColor }}>
          <RelicIcon size="1.1em" />
          {owner ? (owner === 'player' ? 'Relic: Yours' : 'Relic: Enemy') : hud.relic.contested ? 'Contested' : 'Relic: Neutral'}
        </span>
        {hud.fervorStacks > 0 ? (
          <span className="chip" style={{ color: 'var(--warn)', fontSize: '0.85em' }} title="Siege Fervor: fortresses take extra damage">
            Fervor {hud.fervorStacks}
          </span>
        ) : (
          <span className="tabular-nums text-[var(--ink-muted)]" title="Army size">
            <HelmIcon size="1em" className="inline" /> {hud.player.population}/{hud.populationCap}
          </span>
        )}
      </div>
      <div className="meter relative mt-[calc(var(--u)*0.45)] w-full" style={{ height: 'calc(var(--u) * 1.2)' }} role="meter" aria-label="Relic control" aria-valuenow={Math.round(control * 100)} aria-valuemin={-100} aria-valuemax={100}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/40" />
        {control > 0 && <div className="fill" style={{ left: '50%', width: `${control * 50}%`, background: colors.player }} />}
        {control < 0 && <div className="fill" style={{ left: `${50 + control * 50}%`, width: `${-control * 50}%`, background: colors.ai }} />}
      </div>
    </div>
  );
}

export function TopBar({ state }: { state: GameUiState }) {
  const hud = state.hud;
  if (!hud) {
    return null;
  }
  const colors = teamCss(state);
  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-[calc(var(--u)*1)] p-[calc(var(--u)*1)]" style={{ pointerEvents: 'none' }}>
      <div style={{ pointerEvents: 'auto' }}>
        <FortressPlate side="player" hud={hud} color={colors.player} />
      </div>
      <div style={{ pointerEvents: 'auto' }}>
        <RelicStatus hud={hud} colors={colors} />
      </div>
      <div className="flex items-start gap-[calc(var(--u)*0.8)]" style={{ pointerEvents: 'auto' }}>
        <FortressPlate side="ai" hud={hud} color={colors.ai} />
        <div className="flex flex-col gap-[calc(var(--u)*0.6)]">
          <button type="button" className="btn btn-ghost" style={{ padding: 'calc(var(--u) * 1)' }} aria-label="Pause (Esc)" title="Pause (Esc)"
            onClick={() => { click(); gameBridge.dispatch({ type: 'toggle_pause' }); }}>
            <PauseIcon size="calc(var(--u) * 2.4)" />
          </button>
          <button type="button" className="btn btn-ghost" style={{ padding: 'calc(var(--u) * 1)' }} aria-label={state.settings.masterMuted ? 'Unmute' : 'Mute'}
            onClick={() => { click(); gameBridge.dispatch({ type: 'update_settings', patch: { masterMuted: !state.settings.masterMuted } }); }}>
            <SoundIcon muted={state.settings.masterMuted} size="calc(var(--u) * 2.4)" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Command deck
// ---------------------------------------------------------------------------

function UnitTooltip({ card }: { card: UnitCardHud }) {
  const def = GAME_CONFIG.units[card.unitId];
  const codex = CODEX[card.unitId];
  const counters = counterSummary(def.unitClass);
  return (
    <div className="panel p-3 text-left" style={{ fontSize: 'max(12px, calc(var(--u) * 1.7))' }}>
      <div className="font-display font-bold text-[var(--bronze-hi)]">{card.name}</div>
      <div className="text-[var(--ink-muted)]">{UNIT_CLASS_LABELS[card.unitClass]} - {card.role}</div>
      <div className="mt-2 grid grid-cols-3 gap-1 tabular-nums">
        <span>HP {card.hp}</span>
        <span>DPS {card.dps}</span>
        <span>Rng {card.range}</span>
      </div>
      <p className="mt-2 leading-snug text-[var(--ink-soft)]">{codex.ability}</p>
      <div className="mt-2 leading-snug">
        {counters.strongVs.length > 0 && <div className="text-[var(--good)]">Strong vs: {counters.strongVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ')}</div>}
        {counters.weakVs.length > 0 && <div className="text-[var(--bad)]">Weak vs: {counters.weakVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ')}</div>}
      </div>
      <div className="mt-1 text-[var(--ink-muted)]">Train time {(card.spawnMs / 1000).toFixed(1)}s</div>
    </div>
  );
}

function UnitCard({ card, hud, showHotkeys }: { card: UnitCardHud; hud: BattleHud; showHotkeys: boolean }) {
  const [hover, setHover] = useState(false);
  const queueFull = hud.queue.items.length >= hud.queue.limit;
  const disabled = !card.affordable || queueFull;
  const reason = !card.affordable ? `Need ${card.cost - hud.gold} more gold` : queueFull ? 'Queue full' : '';
  return (
    <div className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {hover && (
        <div className="tooltip bottom-[calc(100%+var(--u)*1)] left-1/2 -translate-x-1/2">
          <UnitTooltip card={card} />
        </div>
      )}
      <button
        type="button"
        className="unit-card block"
        style={{ width: 'calc(var(--u) * 13.5)', height: 'calc(var(--u) * 15.5)' }}
        aria-disabled={disabled}
        aria-label={`Recruit ${card.name} for ${card.cost} gold${reason ? ` (${reason})` : ''}`}
        title={reason || undefined}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={() => {
          AudioEngine.instance.unlock();
          if (disabled) {
            AudioEngine.instance.ui('deny');
          }
          gameBridge.dispatch({ type: 'queue_unit', unitId: card.unitId });
        }}
      >
        <div className="portrait" style={{ backgroundImage: `url(${portraitUrl(card.unitId)})` }} />
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/90 via-black/55 to-transparent" />
        <div className="absolute left-[calc(var(--u)*0.6)] top-[calc(var(--u)*0.6)] flex items-center gap-1">
          <span className="chip" style={{ fontSize: 'max(10px, calc(var(--u) * 1.4))', padding: '0 0.45em' }} title={UNIT_CLASS_LABELS[card.unitClass]}>
            <ClassGlyph unitClass={card.unitClass} size="1.1em" />
          </span>
        </div>
        {showHotkeys && <span className="kbd absolute right-[calc(var(--u)*0.6)] top-[calc(var(--u)*0.6)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.4))' }}>{card.hotkey}</span>}
        {card.queuedCount > 0 && (
          <span className="absolute right-[calc(var(--u)*0.6)] top-[calc(var(--u)*3.2)] rounded-full bg-[var(--gold)] px-1.5 font-bold text-black" style={{ fontSize: 'max(10px, calc(var(--u) * 1.5))' }}>
            x{card.queuedCount}
          </span>
        )}
        <div className="absolute inset-x-[calc(var(--u)*0.6)] bottom-[calc(var(--u)*0.5)] text-left">
          <div className="font-display truncate font-bold leading-tight" style={{ fontSize: 'max(10px, calc(var(--u) * 1.6))' }}>{card.name}</div>
          <div className="flex items-center gap-1 font-bold tabular-nums" style={{ fontSize: 'max(11px, calc(var(--u) * 1.8))', color: card.affordable ? 'var(--gold)' : 'var(--bad)' }}>
            <GoldIcon size="1em" /> {card.cost}
          </div>
        </div>
      </button>
    </div>
  );
}

function QueueStrip({ hud }: { hud: BattleHud }) {
  const slots = Array.from({ length: hud.queue.limit }, (_, i) => hud.queue.items[i] ?? null);
  return (
    <div className="flex items-center gap-[calc(var(--u)*0.5)]" aria-label="Production queue">
      {slots.map((unitId, index) => (
        <div key={index} className="relative overflow-hidden rounded-[calc(var(--u)*0.6)] border border-[var(--line)] bg-black/50"
          style={{ width: 'calc(var(--u) * 4.2)', height: 'calc(var(--u) * 4.2)' }}>
          {unitId && <div className="absolute inset-0 bg-cover bg-top" style={{ backgroundImage: `url(${portraitUrl(unitId)})`, backgroundSize: '140% auto', backgroundPosition: '50% 15%' }} />}
          {index === 0 && unitId && (
            <div className="absolute inset-x-0 bottom-0 bg-[var(--gold)]/80" style={{ height: `${hud.queue.headProgress * 100}%`, mixBlendMode: 'overlay' }} />
          )}
          {index === 0 && unitId && <div className="absolute inset-0 rounded-[inherit] ring-2 ring-[var(--gold)]/70" />}
        </div>
      ))}
      <span className="ml-1 tabular-nums text-[var(--ink-muted)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.5))' }}>
        {hud.queue.blockedByCap ? <span className="text-[var(--warn)]">Army at capacity</span> : hud.queue.items.length > 0 ? `${(hud.queue.headEtaMs / 1000).toFixed(1)}s` : 'Queue idle'}
      </span>
    </div>
  );
}

function AbilityButton({ ability, hud, state }: { ability: BattleHud['abilities'][number]; hud: BattleHud; state: GameUiState }) {
  const [hover, setHover] = useState(false);
  const ageId = AGE_IDS[hud.player.ageIndex]!;
  const theme = AGE_THEME[ageId];
  const cooldownFrac = ability.cooldownMs > 0 ? ability.cooldownMs / ability.cooldownTotalMs : 0;
  const targeting = state.targeting === ability.id;
  const disabled = !ability.ready && !targeting;
  const reason = ability.cooldownMs > 0 ? `Recharging ${(ability.cooldownMs / 1000).toFixed(0)}s` : !ability.affordable ? `Needs ${ability.cost} Echo` : ability.lockoutMs > 0 ? 'Settling...' : '';
  const activate = () => {
    AudioEngine.instance.unlock();
    if (ability.id === 'chrono_strike') {
      gameBridge.dispatch(targeting ? { type: 'cancel_targeting' } : { type: 'begin_targeting', ability: ability.id as AbilityId });
      return;
    }
    gameBridge.dispatch({ type: 'cast_ability', ability: ability.id as AbilityId });
  };
  return (
    <div className="relative flex flex-col items-center" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {hover && (
        <div className="tooltip bottom-[calc(100%+var(--u)*1)] right-0">
          <div className="panel p-3 text-left" style={{ fontSize: 'max(12px, calc(var(--u) * 1.7))' }}>
            <div className="font-display font-bold" style={{ color: theme.css }}>{ability.flavour}</div>
            <div className="text-[var(--ink-muted)]">{ability.name} - {ability.cost} Echo - {Math.round(ability.cooldownTotalMs / 1000)}s cooldown</div>
            <p className="mt-1 leading-snug text-[var(--ink-soft)]">{ability.description}</p>
            {ability.id === 'chrono_strike' && <p className="mt-1 text-[var(--echo)]">Select, then click the battlefield to aim.</p>}
          </div>
        </div>
      )}
      <button
        type="button"
        className={`ability-btn ${ability.ready ? 'ready' : ''}`}
        style={{ width: 'calc(var(--u) * 8.2)', height: 'calc(var(--u) * 8.2)', ['--ability-glow' as string]: `${theme.css}aa`, outline: targeting ? `3px solid ${theme.css}` : undefined }}
        aria-disabled={disabled}
        aria-pressed={targeting}
        aria-label={`${ability.flavour} (${ability.hotkey}) - ${ability.cost} Echo${reason ? ` - ${reason}` : ''}`}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={activate}
      >
        <AbilityGlyph ability={ability.id as AbilityId} size="55%" style={{ color: theme.css }} />
        {cooldownFrac > 0 && (
          <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(rgba(5,7,10,0.78) ${cooldownFrac * 360}deg, transparent 0)` }} />
        )}
        {ability.cooldownMs > 0 && (
          <span className="absolute inset-0 flex items-center justify-center font-display font-bold tabular-nums" style={{ fontSize: 'max(12px, calc(var(--u) * 2.2))' }}>
            {Math.ceil(ability.cooldownMs / 1000)}
          </span>
        )}
        {state.settings.showHotkeys && <span className="kbd absolute -right-[calc(var(--u)*0.4)] -top-[calc(var(--u)*0.4)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.3))' }}>{ability.hotkey}</span>}
      </button>
      <span className="mt-[calc(var(--u)*0.3)] flex items-center gap-0.5 font-bold tabular-nums" style={{ fontSize: 'max(10px, calc(var(--u) * 1.4))', color: ability.affordable ? 'var(--echo)' : 'var(--ink-muted)' }}>
        <EchoIcon size="1em" /> {ability.cost}
      </span>
    </div>
  );
}

function EconomyBlock({ hud, state }: { hud: BattleHud; state: GameUiState }) {
  const nextAge = hud.player.ageIndex + 1 < GAME_CONFIG.ages.length ? GAME_CONFIG.ages[hud.player.ageIndex + 1]! : null;
  const canAdvance = hud.advanceCost !== null && hud.gold >= hud.advanceCost;
  const canTurret = hud.turretUpgradeCost !== null && hud.gold >= hud.turretUpgradeCost;
  const echoFrac = hud.echo / hud.echoMax;
  return (
    <div className="flex flex-col gap-[calc(var(--u)*0.7)]" style={{ width: 'calc(var(--u) * 34)' }}>
      <div className="flex items-center gap-[calc(var(--u)*1.2)]">
        <div className="flex items-center gap-1 font-display font-bold tabular-nums text-[var(--gold)]" style={{ fontSize: 'max(16px, calc(var(--u) * 3.2))' }} aria-label={`${hud.gold} gold`}>
          <GoldIcon size="1em" /> {fmtGold(hud.gold)}
        </div>
        <span className="tabular-nums text-[var(--ink-muted)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.6))' }}>+{hud.income.toFixed(1)}/s</span>
        <div className="flex flex-1 items-center gap-1" title={`Echo Energy ${Math.floor(hud.echo)} / ${hud.echoMax}`}>
          <EchoIcon size="calc(var(--u) * 2.6)" />
          <div className="meter flex-1" style={{ height: 'calc(var(--u) * 1.5)' }} role="meter" aria-label="Echo Energy" aria-valuenow={Math.floor(hud.echo)} aria-valuemin={0} aria-valuemax={hud.echoMax}>
            <div className="fill shimmer" style={{ width: `${echoFrac * 100}%`, backgroundImage: 'linear-gradient(90deg,#2a7fb8,#9fe8ff,#e4f6ff,#9fe8ff,#2a7fb8)' }} />
          </div>
          <span className="tabular-nums font-bold text-[var(--echo)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.6))' }}>{Math.floor(hud.echo)}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-[calc(var(--u)*0.7)]">
        <button type="button" className={`btn ${canAdvance ? 'btn-primary' : ''}`} style={{ padding: 'calc(var(--u)*0.7) calc(var(--u)*0.8)', fontSize: 'max(10px, calc(var(--u) * 1.55))' }}
          disabled={hud.advanceCost === null} aria-disabled={!canAdvance}
          title={nextAge ? `Advance to the ${nextAge.fullName} (E)` : 'Final age reached'}
          onClick={() => { click(); gameBridge.dispatch({ type: 'advance_age' }); }}>
          {nextAge ? <AgeEmblem age={nextAge.id} size="calc(var(--u) * 3)" /> : <AdvanceIcon size="calc(var(--u)*2.4)" />}
          <span className="flex flex-col items-start leading-tight">
            <span>{nextAge ? `Ascend: ${nextAge.label}` : 'Final Age'}</span>
            {hud.advanceCost !== null && <span className="flex items-center gap-0.5 tabular-nums" style={{ color: canAdvance ? '#2b1806' : 'var(--bad)' }}><GoldIcon size="1em" />{fmtGold(hud.advanceCost)}</span>}
          </span>
          {state.settings.showHotkeys && <span className="kbd ml-auto">E</span>}
        </button>
        <button type="button" className="btn" style={{ padding: 'calc(var(--u)*0.7) calc(var(--u)*0.8)', fontSize: 'max(10px, calc(var(--u) * 1.55))' }}
          disabled={hud.turretUpgradeCost === null} aria-disabled={!canTurret}
          title={hud.nextTurretLabel ? `Upgrade to ${hud.nextTurretLabel} (T)` : `${hud.turretLabel} is fully upgraded`}
          onClick={() => { click(); gameBridge.dispatch({ type: 'upgrade_turret' }); }}>
          <TurretIcon size="calc(var(--u) * 2.6)" />
          <span className="flex flex-col items-start leading-tight">
            <span>{hud.nextTurretLabel ? hud.nextTurretLabel.replace(/^.* (Mk [IV]+)$/, 'Turret $1') : 'Turret Max'}</span>
            {hud.turretUpgradeCost !== null && <span className="flex items-center gap-0.5 tabular-nums" style={{ color: canTurret ? 'var(--gold)' : 'var(--bad)' }}><GoldIcon size="1em" />{fmtGold(hud.turretUpgradeCost)}</span>}
          </span>
          {state.settings.showHotkeys && <span className="kbd ml-auto">T</span>}
        </button>
      </div>
    </div>
  );
}

export function CommandDeck({ state }: { state: GameUiState }) {
  const hud = state.hud;
  if (!hud || hud.aiVsAi) {
    return null;
  }
  return (
    <div className="command-deck hud-plate absolute inset-x-[calc(var(--u)*1)] bottom-[calc(var(--u)*1)] flex items-end justify-between gap-[calc(var(--u)*1.4)] rounded-[calc(var(--u)*1.6)] px-[calc(var(--u)*1.4)] py-[calc(var(--u)*1)]">
      <EconomyBlock hud={hud} state={state} />
      <div className="flex flex-col items-center gap-[calc(var(--u)*0.6)]">
        <QueueStrip hud={hud} />
        <div className="flex gap-[calc(var(--u)*0.8)]">
          {hud.units.map((card) => (
            <UnitCard key={card.unitId} card={card} hud={hud} showHotkeys={state.settings.showHotkeys} />
          ))}
        </div>
      </div>
      <div className="flex items-end gap-[calc(var(--u)*1)]">
        {hud.abilities.map((ability) => (
          <AbilityButton key={ability.id} ability={ability} hud={hud} state={state} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Doctrine choice
// ---------------------------------------------------------------------------

export function DoctrinePanel({ state }: { state: GameUiState }) {
  // Collapsing is remembered per offer (age), so a new offer always opens expanded.
  const [collapsedAge, setCollapsedAge] = useState<number | null>(null);
  const offer = state.hud?.doctrineOffer;
  const collapsed = offer !== null && offer !== undefined && collapsedAge === offer.ageIndex;
  const setCollapsed = (value: boolean) => setCollapsedAge(value && offer ? offer.ageIndex : null);
  if (!offer) {
    return null;
  }
  const doctrines = Object.values(GAME_CONFIG.doctrines);
  if (collapsed) {
    return (
      <button type="button" className="btn btn-primary absolute left-1/2 -translate-x-1/2" style={{ bottom: 'calc(var(--u) * 23)' }} onClick={() => setCollapsed(false)}>
        Choose Doctrine
      </button>
    );
  }
  return (
    <div className="panel-engraved fade-in absolute left-1/2 w-[min(92%,calc(var(--u)*120))] -translate-x-1/2 p-[calc(var(--u)*1.6)]" style={{ bottom: 'calc(var(--u) * 22)' }} role="dialog" aria-label="Choose a doctrine">
      <div className="mb-[calc(var(--u)*1)] flex items-center justify-between">
        <h2 className="title-metal" style={{ fontSize: 'max(16px, calc(var(--u) * 3))' }}>Choose a Doctrine</h2>
        <button type="button" className="btn btn-ghost" style={{ fontSize: 'max(11px, calc(var(--u)*1.5))', padding: '0.3em 0.8em' }} onClick={() => setCollapsed(true)}>
          Decide later
        </button>
      </div>
      <div className="grid grid-cols-3 gap-[calc(var(--u)*1.2)]">
        {doctrines.map((d) => (
          <button key={d.id} type="button" className="panel p-[calc(var(--u)*1.2)] text-left transition hover:-translate-y-0.5 hover:border-[var(--bronze-hi)]"
            onClick={() => { click(); gameBridge.dispatch({ type: 'choose_doctrine', doctrine: d.id as DoctrineId }); }}>
            <div className="font-display font-bold text-[var(--bronze-hi)]" style={{ fontSize: 'max(13px, calc(var(--u) * 2))' }}>{d.name}</div>
            <p className="mt-1 leading-snug text-[var(--good)]" style={{ fontSize: 'max(11px, calc(var(--u) * 1.6))' }}>{d.summary}</p>
            <p className="mt-1 leading-snug text-[var(--bad)]" style={{ fontSize: 'max(11px, calc(var(--u) * 1.6))' }}>{d.tradeoff}</p>
            {state.hud?.player.doctrines.includes(d.id) && <p className="mt-1 text-[var(--echo)]" style={{ fontSize: 'max(10px, calc(var(--u) * 1.4))' }}>Choosing again deepens your mastery.</p>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

export function Toasts({ state }: { state: GameUiState }) {
  useEffect(() => {
    if (state.toasts.length === 0) {
      return;
    }
    const oldest = state.toasts[0]!;
    const timer = window.setTimeout(() => gameBridge.dismissToast(oldest.id), 3600);
    return () => window.clearTimeout(timer);
  }, [state.toasts]);
  const tones: Record<string, string> = {
    info: 'var(--ink-soft)', good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)', echo: 'var(--echo)',
  };
  return (
    <div className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-[calc(var(--u)*0.5)]" style={{ top: 'calc(var(--u) * 10.5)' }} role="status" aria-live="polite">
      {state.toasts.map((toast) => (
        <div key={toast.id} className="toast hud-plate rounded-full px-[calc(var(--u)*1.6)] py-[calc(var(--u)*0.4)] font-bold" style={{ color: tones[toast.tone], fontSize: 'max(11px, calc(var(--u) * 1.8))' }}>
          {toast.text}
        </div>
      ))}
    </div>
  );
}

export function TargetingHint({ state }: { state: GameUiState }) {
  if (!state.targeting) {
    return null;
  }
  return (
    <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full border border-[var(--echo)]/60 bg-black/60 px-4 py-1 font-display font-bold text-[var(--echo)]" style={{ top: 'calc(var(--u) * 16)', fontSize: 'max(12px, calc(var(--u) * 2))' }}>
      Choose a target on the battlefield - right-click or Esc to cancel
    </div>
  );
}
