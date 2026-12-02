import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { CODEX, counterSummary } from '../../game/content/codex';
import { AGE_IDS, UNIT_CLASS_LABELS, type AbilityId, type DoctrineId } from '../../game/types';
import { AGE_THEME, FACTION_PALETTES } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { BattleHud, GameUiState, ToastMessage, UnitCardHud } from '../../state/types';
import {
  AbilityGlyph,
  AgeEmblem,
  ArtIcon,
  ClassGlyph,
  EchoIcon,
  FlameIcon,
  GoldIcon,
  HelmIcon,
  PauseIcon,
  RelicIcon,
  SoundIcon,
  TurretIcon,
} from '../icons';
import { portraitUrl } from '../assetUrl';
import { Corners, RingGauge, TrailBar } from '../ornaments';
import { factionInfo } from '../faction';

const fmtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const fmtGold = (value: number) => (value >= 10000 ? `${(value / 1000).toFixed(1)}k` : String(Math.floor(value)));

const px = (n: number) => `calc(var(--u) * ${n})`;
const fs = (min: number, n: number) => `max(${min}px, calc(var(--u) * ${n}))`;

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

/** Re-triggers a CSS animation class on the element whenever `value` drops (or rises when `onIncrease`). */
function usePulseClass<T extends HTMLElement>(value: number, className: string, onIncrease = false) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  useEffect(() => {
    const el = ref.current;
    const changed = onIncrease ? value > previous.current + 0.5 : value < previous.current - 0.5;
    previous.current = value;
    if (!el || !changed) {
      return;
    }
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }, [value, className, onIncrease]);
  return ref;
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function MkPips({ level, count, slots }: { level: number; count: number; slots: number }) {
  return (
    <span className="flex items-center gap-[calc(var(--u)*0.35)]" title={`${count} of ${slots} turret slots manned${level >= 0 ? `, best Mk ${['I', 'II', 'III'][level]}` : ''}`}>
      <TurretIcon size={fs(10, 1.6)} className="text-[var(--ink-muted)]" />
      <span className="tabular-nums text-[var(--ink-soft)]">{count}/{slots}</span>
      {[0, 1, 2].map((l) => (
        <span key={l} className="inline-block rotate-45" style={{ width: px(0.75), height: px(0.75), background: l <= level ? 'var(--gold)' : 'rgba(255,255,255,0.14)', boxShadow: l <= level ? '0 0 6px rgba(255,211,107,0.7)' : 'none' }} />
      ))}
    </span>
  );
}

function DoctrineBadge({ doctrine }: { doctrine: DoctrineId }) {
  const def = GAME_CONFIG.doctrines[doctrine];
  const icon = doctrine === 'vanguard' ? <AbilityGlyph ability="aegis" size="1em" /> : doctrine === 'arcane' ? <EchoIcon size="1em" /> : <ClassGlyph unitClass="siege" size="1em" />;
  return (
    <span className="grid place-items-center rounded-full border border-[var(--bronze)] bg-black/50 text-[var(--bronze-hi)]" style={{ width: px(2), height: px(2), fontSize: fs(10, 1.3) }} title={`${def.name}: ${def.summary}`}>
      {icon}
    </span>
  );
}

function FortressPlaque({ side, hud, color, label }: { side: 'player' | 'ai'; hud: BattleHud; color: string; label?: string }) {
  const data = side === 'player' ? hud.player : hud.ai;
  const age = GAME_CONFIG.ages[data.ageIndex]!;
  const ratio = Math.max(0, Math.min(1, data.baseHp / Math.max(1, data.baseMaxHp)));
  const mirrored = side === 'ai';
  const ref = usePulseClass<HTMLDivElement>(data.baseHp, 'hit');
  return (
    <div ref={ref} className={`frame fortress-plaque ${mirrored ? 'mirrored' : ''}`} style={{ width: px(47), ['--faction' as string]: color }}>
      <Corners size={px(2.6)} />
      <span className="faction-stripe" />
      <AgeEmblem age={age.id} size={px(5.8)} className="age-emblem-glow" style={{ order: mirrored ? 2 : 0 }} />
      <div className="min-w-0" style={{ order: 1 }}>
        <div className={`mini-hide flex items-baseline justify-between gap-2 ${mirrored ? 'flex-row-reverse' : ''}`}>
          <span className="engraved-label truncate" style={{ fontSize: fs(10, 1.55), color }}>{label ?? (side === 'player' ? 'Your Stronghold' : 'Enemy Stronghold')}</span>
          <span className="compact-hide truncate italic text-[var(--ink-muted)]" style={{ fontSize: fs(10, 1.5) }}>{age.fullName}</span>
        </div>
        <div className="mt-[calc(var(--u)*0.45)]">
          <TrailBar ratio={ratio} color={color} danger={ratio < 0.3} align={mirrored ? 'right' : 'left'} label={`${side === 'player' ? 'Your' : 'Enemy'} fortress health`} />
        </div>
        <div className={`mini-hide mt-[calc(var(--u)*0.4)] flex items-center justify-between gap-2 ${mirrored ? 'flex-row-reverse' : ''}`} style={{ fontSize: fs(10, 1.4) }}>
          <span className="tabular-nums text-[var(--ink-soft)]">{Math.ceil(data.baseHp).toLocaleString()} <span className="text-[var(--ink-muted)]">/ {data.baseMaxHp.toLocaleString()}</span></span>
          <span className={`flex items-center gap-[calc(var(--u)*0.5)] ${mirrored ? 'flex-row-reverse' : ''}`}>
            <MkPips level={data.bestTurretLevel} count={data.turretCount} slots={data.slotsUnlocked} />
            {data.doctrines.map((d, i) => <DoctrineBadge key={`${d}-${i}`} doctrine={d} />)}
          </span>
        </div>
      </div>
    </div>
  );
}

function RelicMedallion({ hud, colors }: { hud: BattleHud; colors: { player: string; ai: string } }) {
  const { control, owner, contested } = hud.relic;
  const ownerColor = owner ? colors[owner] : '#f2cf86';
  const status = owner ? (owner === 'player' ? 'Relic held' : 'Relic lost') : contested ? 'Contested' : control === 0 ? 'Relic neutral' : 'Capturing';
  return (
    <div className="flex flex-col items-center" style={{ width: px(26) }}>
      <div className={`medallion ${contested ? 'contested' : ''}`} style={{ width: px(9.2), height: px(9.2), ['--relic-glow' as string]: ownerColor }} role="meter" aria-label={`Relic control: ${status}`} aria-valuenow={Math.round(control * 100)} aria-valuemin={-100} aria-valuemax={100}>
        <div className="absolute inset-[calc(var(--u)*0.2)]">
          <RingGauge value={Math.max(0, control)} color={colors.player} width={3.6} glow />
        </div>
        <div className="absolute inset-[calc(var(--u)*0.2)]" style={{ transform: 'scaleX(-1)' }}>
          <RingGauge value={Math.max(0, -control)} color={colors.ai} width={3.6} track="transparent" glow />
        </div>
        <RelicIcon className="gem" size={px(4)} style={{ color: ownerColor }} />
      </div>
      <div className="ribbon ribbon-bronze -mt-[calc(var(--u)*1)] tabular-nums" style={{ fontSize: fs(11, 1.9) }}>
        <span>{fmtTime(hud.timeMs)}</span>
      </div>
      <div className="mini-hide mt-[calc(var(--u)*0.5)] flex items-center gap-[calc(var(--u)*0.7)] whitespace-nowrap rounded-full border border-[rgba(214,170,96,0.35)] bg-[rgba(12,10,8,0.78)] px-[calc(var(--u)*1)] py-[calc(var(--u)*0.25)] shadow-[0_2px_8px_rgba(0,0,0,0.45)]" style={{ fontSize: fs(10, 1.35) }}>
        <span className="engraved-label" style={{ color: ownerColor, letterSpacing: '0.1em' }}>{status}</span>
        <span className="flex items-center gap-1 tabular-nums text-[var(--ink-soft)]" title="Army size (population cap)">
          <HelmIcon size="1em" /> {hud.player.population}/{hud.populationCap}
        </span>
        {hud.fervorStacks > 0 && (
          <span className="flex items-center gap-0.5 font-bold text-[var(--warn)]" title="Siege Fervor: fortresses take extra damage, turrets weaken">
            <FlameIcon size="1.1em" /> {hud.fervorStacks}
          </span>
        )}
      </div>
    </div>
  );
}

function IronButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="command-orb iron-btn" style={{ width: px(5), height: px(5), ['--orb' as string]: '#8a7a60' }} aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

export function TopBar({ state }: { state: GameUiState }) {
  const hud = state.hud;
  if (!hud) {
    return null;
  }
  const colors = teamCss(state);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-[calc(var(--u)*1)] p-[calc(var(--u)*1.1)]">
      <div className="pointer-events-auto"><FortressPlaque side="player" hud={hud} color={colors.player} label={hud.spectator ? `${factionInfo(state, 'player').name} Stronghold` : undefined} /></div>
      <div className="pointer-events-auto"><RelicMedallion hud={hud} colors={colors} /></div>
      <div className="pointer-events-auto flex items-start gap-[calc(var(--u)*0.8)]">
        <FortressPlaque side="ai" hud={hud} color={colors.ai} label={hud.spectator ? `${factionInfo(state, 'ai').name} Stronghold` : undefined} />
        <div className="flex flex-col gap-[calc(var(--u)*0.7)]">
          <IronButton label="Pause (Esc)" onClick={() => { click(); gameBridge.dispatch({ type: 'toggle_pause' }); }}>
            <PauseIcon size={px(2.2)} className="text-[var(--ink)]" />
          </IronButton>
          <IronButton label={state.settings.masterMuted ? 'Unmute' : 'Mute'} onClick={() => { click(); gameBridge.dispatch({ type: 'update_settings', patch: { masterMuted: !state.settings.masterMuted } }); }}>
            <SoundIcon muted={state.settings.masterMuted} size={px(2.2)} className="text-[var(--ink)]" />
          </IronButton>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Command deck
// ---------------------------------------------------------------------------

function Tooltip({ children, align = 'center' }: { children: React.ReactNode; align?: 'center' | 'right' | 'left' }) {
  const pos: CSSProperties = align === 'center' ? { left: '50%', translate: '-50% 0' } : align === 'right' ? { right: 0 } : { left: 0 };
  return (
    <div className="tooltip fade-in" style={{ bottom: `calc(100% + ${px(1.4)})`, ...pos }}>
      <div className="frame p-3 text-left" style={{ fontSize: fs(12, 1.65) }}>
        <Corners size={px(2)} />
        {children}
      </div>
    </div>
  );
}

function UnitTooltip({ card }: { card: UnitCardHud }) {
  const def = GAME_CONFIG.units[card.unitId];
  const codex = CODEX[card.unitId];
  const counters = counterSummary(def.unitClass);
  return (
    <>
      <div className="font-display font-bold text-[var(--bronze-hi)]" style={{ fontSize: '1.15em' }}>{card.name}</div>
      <div className="text-[var(--ink-muted)]">{UNIT_CLASS_LABELS[card.unitClass]} - {card.role}</div>
      <div className="mt-2 grid grid-cols-4 gap-1 text-center tabular-nums">
        {[['HP', card.hp], ['DPS', card.dps], ['Range', card.range], ['Train', `${(card.spawnMs / 1000).toFixed(1)}s`]].map(([k, v]) => (
          <div key={k as string} className="frame-inset px-1 py-0.5"><div className="text-[0.75em] text-[var(--ink-muted)]">{k}</div><b>{v}</b></div>
        ))}
      </div>
      <p className="mt-2 leading-snug text-[var(--ink-soft)]">{codex.ability}</p>
      {card.elite && (
        <div className="mt-2 flex items-start gap-2 rounded-md border border-[var(--gold)]/40 bg-black/30 p-1.5">
          <ArtIcon name={card.elite.icon} size="2.2em" scale={1.1} />
          <div className="leading-snug">
            <div className="font-display font-bold text-[var(--gold)]">Elite: {card.elite.abilityName}</div>
            <div className="text-[var(--ink-soft)]">{card.elite.abilityText}</div>
            {card.elite.locked && (
              <div className={card.elite.affordable ? 'text-[var(--good)]' : 'text-[var(--ink-muted)]'}>
                Unlock for {card.elite.unlockCost} gold (this age only), then recruit for {card.cost}.
              </div>
            )}
          </div>
        </div>
      )}
      <div className="mt-1 leading-snug">
        {counters.strongVs.length > 0 && <div className="text-[var(--good)]">Strong vs {counters.strongVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ')}</div>}
        {counters.weakVs.length > 0 && <div className="text-[var(--bad)]">Weak vs {counters.weakVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ')}</div>}
      </div>
    </>
  );
}

function UnitCard({ card, hud, showHotkeys }: { card: UnitCardHud; hud: BattleHud; showHotkeys: boolean }) {
  const [hover, setHover] = useState(false);
  const pressRef = useRef<HTMLButtonElement>(null);
  const queueFull = hud.queue.items.length >= hud.queue.limit;
  const locked = card.elite?.locked === true;
  const price = locked ? card.elite!.unlockCost : card.cost;
  const affordable = locked ? card.elite!.affordable : card.affordable;
  const disabled = locked ? !affordable : !card.affordable || queueFull;
  const charge = Math.max(0, Math.min(1, hud.gold / Math.max(1, price)));
  const age = AGE_THEME[GAME_CONFIG.units[card.unitId].age];
  const reason = !affordable ? `Need ${price - hud.gold} more gold` : queueFull && !locked ? 'Queue full' : '';
  return (
    <div className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {hover && <Tooltip><UnitTooltip card={card} /></Tooltip>}
      <button
        ref={pressRef}
        type="button"
        className={`unit-card-v2 ${locked ? 'locked' : ''} ${card.elite ? 'elite' : ''}`}
        style={{ width: px(12.8), height: px(15.2), ['--portrait' as string]: `url(${portraitUrl(card.unitId)})`, ['--age-tint' as string]: `${age.css}55`, ['--age-glow' as string]: `${age.css}66` }}
        aria-disabled={disabled}
        aria-label={`${locked ? 'Unlock' : 'Recruit'} ${card.name} for ${price} gold${reason ? ` (${reason})` : ''}`}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={() => {
          AudioEngine.instance.unlock();
          if (disabled) {
            AudioEngine.instance.ui('deny');
          } else if (pressRef.current) {
            pressRef.current.classList.remove('pressed');
            void pressRef.current.offsetWidth;
            pressRef.current.classList.add('pressed');
          }
          gameBridge.dispatch(locked ? { type: 'unlock_elite', unitId: card.unitId } : { type: 'queue_unit', unitId: card.unitId });
        }}
      >
        <div className="art" />
        {locked && (
          <span className="elite-lock" aria-hidden="true">
            <ArtIcon name="elite_lock" size={px(4.4)} scale={1} />
          </span>
        )}
        {card.elite && !locked && (
          <span className="elite-badge" title={`Elite: ${card.elite.abilityName}`}>
            <ArtIcon name={card.elite.icon} size={px(2.6)} scale={1} />
          </span>
        )}
        {!affordable && <div className="charge" style={{ height: `calc((100% - var(--u) * 0.9) * ${1 - charge})`, top: 'calc(var(--u) * 0.45)', bottom: 'auto', borderRadius: 'calc(var(--u) * 0.7) calc(var(--u) * 0.7) 0 0' }} />}
        <div className="flash" />
        <span className="absolute left-[calc(var(--u)*0.8)] top-[calc(var(--u)*0.8)] grid place-items-center rounded-full border border-[var(--bronze)] bg-black/70 text-[var(--bronze-hi)]" style={{ width: px(2.5), height: px(2.5) }} title={UNIT_CLASS_LABELS[card.unitClass]}>
          <ClassGlyph unitClass={card.unitClass} size={px(1.5)} />
        </span>
        {showHotkeys && <span className="keycap absolute right-[calc(var(--u)*0.8)] top-[calc(var(--u)*0.8)]" style={{ fontSize: fs(10, 1.35) }}>{card.hotkey}</span>}
        {card.queuedCount > 0 && <span key={card.queuedCount} className="queue-badge" style={{ fontSize: fs(10, 1.4) }}>x{card.queuedCount}</span>}
        <div className="nameplate">
          <div className="compact-hide font-display line-clamp-2 font-bold leading-[1.05] text-[var(--ink)]" style={{ fontSize: fs(10, 1.42) }}>{card.name}</div>
          <span className={`cost-gem mt-[calc(var(--u)*0.3)] tabular-nums ${affordable ? '' : 'poor'}`} style={{ fontSize: fs(10, 1.55) }}>
            {locked && <span className="compact-hide mr-0.5 font-display uppercase" style={{ fontSize: '0.78em' }}>Unlock</span>}
            <GoldIcon size="1em" /> {price}
          </span>
        </div>
      </button>
    </div>
  );
}

function QueueStrip({ hud }: { hud: BattleHud }) {
  const slots = Array.from({ length: hud.queue.limit }, (_, i) => hud.queue.items[i] ?? null);
  return (
    <div className="compact-hide flex items-center gap-[calc(var(--u)*0.5)]" aria-label="Production queue">
      {slots.map((unitId, index) => (
        <div key={index} className="frame-inset relative overflow-hidden" style={{ width: px(4.2), height: px(4.2), borderRadius: '50%' }}>
          {unitId && <div className="absolute inset-0" style={{ backgroundImage: `url(${portraitUrl(unitId)})`, backgroundSize: '150% auto', backgroundPosition: '50% 12%' }} />}
          {index === 0 && unitId && (
            <div className="absolute inset-[-2px]"><RingGauge value={hud.queue.headProgress} color="var(--gold)" width={4} glow /></div>
          )}
        </div>
      ))}
      <span className="ml-1 tabular-nums" style={{ fontSize: fs(10, 1.4) }}>
        {hud.queue.blockedByCap ? <span className="text-[var(--warn)]">Army at capacity</span> : hud.queue.items.length > 0 ? <span className="text-[var(--ink-soft)]">{(hud.queue.headEtaMs / 1000).toFixed(1)}s</span> : <span className="text-[var(--ink-muted)]">Ready to muster</span>}
      </span>
    </div>
  );
}

function CommandOrb({ ability, hud, state }: { ability: BattleHud['abilities'][number]; hud: BattleHud; state: GameUiState }) {
  const [hover, setHover] = useState(false);
  const theme = AGE_THEME[AGE_IDS[hud.player.ageIndex]!];
  const cooldownFrac = ability.cooldownMs > 0 ? 1 - ability.cooldownMs / ability.cooldownTotalMs : 1;
  const echoFrac = Math.min(1, hud.echo / Math.max(1, ability.cost));
  const targeting = state.targeting === ability.id;
  const disabled = !ability.ready && !targeting;
  const reason = ability.cooldownMs > 0 ? `Recharging ${Math.ceil(ability.cooldownMs / 1000)}s` : !ability.affordable ? `Needs ${ability.cost} Echo` : ability.lockoutMs > 0 ? 'Settling' : '';
  const activate = () => {
    AudioEngine.instance.unlock();
    if (ability.id === 'chrono_strike') {
      gameBridge.dispatch(targeting ? { type: 'cancel_targeting' } : { type: 'begin_targeting', ability: ability.id as AbilityId });
      return;
    }
    gameBridge.dispatch({ type: 'cast_ability', ability: ability.id as AbilityId });
  };
  return (
    <div className="orb-col relative flex flex-col items-center" style={{ width: px(9.4) }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {hover && (
        <Tooltip align="right">
          <div className="font-display font-bold" style={{ color: theme.css, fontSize: '1.1em' }}>{ability.flavour}</div>
          <div className="text-[var(--ink-muted)]">{ability.name} - {ability.cost} Echo - {Math.round(ability.cooldownTotalMs / 1000)}s cooldown</div>
          <p className="mt-1 leading-snug text-[var(--ink-soft)]">{ability.description}</p>
          {ability.id === 'chrono_strike' && <p className="mt-1 text-[var(--echo)]">Select it, then click the battlefield to aim (or press F twice).</p>}
          {reason && <p className="mt-1 text-[var(--warn)]">{reason}</p>}
        </Tooltip>
      )}
      <button
        type="button"
        className={`command-orb ${ability.ready ? 'ready' : ''} ${targeting ? 'targeting' : ''}`}
        style={{ width: px(7.6), height: px(7.6), ['--orb' as string]: theme.css }}
        aria-disabled={disabled}
        aria-label={`${ability.flavour} (${ability.hotkey}), ${ability.cost} Echo${reason ? `, ${reason}` : ''}`}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={activate}
      >
        <div className="orb-ring">
          <RingGauge value={ability.cooldownMs > 0 ? cooldownFrac : echoFrac} color={ability.cooldownMs > 0 ? '#c8b89a' : ability.affordable ? theme.css : '#5f7f99'} width={3.2} glow={ability.ready} />
        </div>
        <AbilityGlyph ability={ability.id as AbilityId} age={AGE_IDS[hud.player.ageIndex]} size="64%" className="glyph" style={{ color: ability.ready ? '#fff6e0' : theme.css }} />
        {ability.cooldownMs > 0 && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 font-display font-bold tabular-nums" style={{ fontSize: fs(12, 2.2) }}>
            {Math.ceil(ability.cooldownMs / 1000)}
          </span>
        )}
        {state.settings.showHotkeys && <span className="keycap absolute -right-[calc(var(--u)*0.3)] -top-[calc(var(--u)*0.3)]" style={{ fontSize: fs(10, 1.3) }}>{ability.hotkey}</span>}
      </button>
      <span className="compact-hide mt-[calc(var(--u)*0.45)] line-clamp-2 w-full text-center font-display font-bold leading-[1.05]" style={{ fontSize: fs(9, 1.2), minHeight: '2.1em', color: ability.ready ? theme.css : 'var(--ink-soft)' }}>{ability.flavour}</span>
      <span className="flex items-center gap-0.5 font-bold tabular-nums" style={{ fontSize: fs(10, 1.35), color: ability.affordable ? 'var(--echo)' : 'var(--ink-muted)' }}>
        <EchoIcon size="1em" /> {ability.cost}
      </span>
    </div>
  );
}

function TreasuryModule({ hud, state }: { hud: BattleHud; state: GameUiState }) {
  const nextAge = hud.player.ageIndex + 1 < GAME_CONFIG.ages.length ? GAME_CONFIG.ages[hud.player.ageIndex + 1]! : null;
  const gated = hud.advanceGateMs > 0;
  const canDrill = hud.drills.cost !== null && hud.gold >= hud.drills.cost;
  const canAdvance = hud.advanceCost !== null && hud.gold >= hud.advanceCost && !gated;
  const f = hud.fortifications;
  const emptySlots = f.slots.filter((slot) => slot.state === 'empty').length;
  const cheapestBuild = Math.min(...f.options.map((o) => o.buildCost));
  const cheapestUpgrade = Math.min(...f.slots.map((slot) => slot.turret?.upgradeCost ?? Infinity));
  const nextSpend = emptySlots > 0 ? cheapestBuild : Math.min(cheapestUpgrade, f.unlockCost ?? Infinity);
  const canTurret = Number.isFinite(nextSpend) && hud.gold >= nextSpend;
  const panelOpen = state.turretPanel.open;
  const goldRef = usePulseClass<HTMLSpanElement>(hud.gold, 'bump', true);
  const costs = hud.abilities.map((a) => a.cost);
  return (
    <div className="frame deck-module" style={{ width: px(36) }}>
      <Corners size={px(2.4)} />
      <div className="compact-hide ribbon ribbon-bronze deck-module-title"><span>Treasury</span></div>
      <div className="flex items-end justify-between gap-2">
        <div className="flex items-center gap-[calc(var(--u)*0.6)]" aria-label={`${hud.gold} gold`}>
          <GoldIcon size={px(3.6)} />
          <span ref={goldRef} className="gold-figure tabular-nums" style={{ fontSize: fs(18, 3.8) }}>{fmtGold(hud.gold)}</span>
        </div>
        <span className="pb-[calc(var(--u)*0.3)] tabular-nums text-[var(--ink-soft)]" style={{ fontSize: fs(10, 1.5) }}>+{hud.income.toFixed(1)}<span className="text-[var(--ink-muted)]"> /s</span></span>
      </div>
      <div className="mt-[calc(var(--u)*0.6)] flex items-center gap-[calc(var(--u)*0.6)]" title={`Echo Energy ${Math.floor(hud.echo)} / ${hud.echoMax}`}>
        <EchoIcon size={px(2.4)} />
        <div className="echo-crystal flex-1" style={{ height: px(1.6) }} role="meter" aria-label="Echo Energy" aria-valuenow={Math.floor(hud.echo)} aria-valuemin={0} aria-valuemax={hud.echoMax}>
          <div className="liquid" style={{ width: `${(hud.echo / hud.echoMax) * 100}%` }} />
          {costs.map((c, i) => <span key={i} className="notch" style={{ left: `${(c / hud.echoMax) * 100}%` }} />)}
        </div>
        <span className="tabular-nums font-bold text-[var(--echo)]" style={{ fontSize: fs(10, 1.55) }}>{Math.floor(hud.echo)}</span>
      </div>
      <div className="mt-[calc(var(--u)*0.8)] grid grid-cols-2 gap-[calc(var(--u)*0.7)]">
        {nextAge ? (
          <button type="button" className={`plaque ${canAdvance ? 'ready' : ''}`} disabled={hud.advanceCost === null} aria-disabled={!canAdvance}
            title={nextAge ? `Advance to the ${nextAge.fullName} (E)` : 'Final age reached'}
            onClick={() => { click(); gameBridge.dispatch({ type: 'advance_age' }); }}>
            {state.settings.showHotkeys && <span className="keycap absolute right-[calc(var(--u)*-0.5)] top-[calc(var(--u)*-0.6)]" style={{ fontSize: fs(9, 1.2) }}>E</span>}
            <span className="icon-well" style={{ width: px(4.6), height: px(4.6) }}>
              <RingGauge value={hud.advanceCost ? hud.gold / hud.advanceCost : 1} color={canAdvance ? 'var(--gold)' : 'var(--bronze)'} width={3} glow={canAdvance} />
              {nextAge ? <AgeEmblem age={nextAge.id} size={px(3)} /> : <AgeEmblem age="astral" size={px(3)} />}
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="compact-hide engraved-label truncate" style={{ fontSize: fs(9, 1.2) }}>{nextAge ? 'Ascend' : 'Pinnacle'}</span>
              <span className="font-display truncate font-bold" style={{ fontSize: fs(10, 1.5) }}>{nextAge ? nextAge.label : 'Final Age'}</span>
              {hud.advanceCost !== null && gated && (
                <span className="tabular-nums font-bold text-[var(--ink-soft)]" style={{ fontSize: fs(10, 1.4) }}>Opens {Math.floor(hud.advanceGateMs / 60000)}:{String(Math.ceil((hud.advanceGateMs % 60000) / 1000) % 60).padStart(2, '0')}</span>
              )}
              {hud.advanceCost !== null && !gated && <span className="flex items-center gap-0.5 tabular-nums font-bold" style={{ fontSize: fs(10, 1.4), color: canAdvance ? 'var(--gold)' : 'var(--bad)' }}><GoldIcon size="1em" />{fmtGold(hud.advanceCost)}</span>}
            </span>
          </button>
        ) : (
          <button type="button" className={`plaque ${canDrill ? 'ready' : ''}`} aria-disabled={!canDrill}
            title={hud.drills.cost === null ? 'Veteran Drills: fully trained' : `Veteran Drills rank ${hud.drills.rank + 1}: +6% damage and health for your warriors (E)`}
            onClick={() => { click(); gameBridge.dispatch({ type: 'buy_drill' }); }}>
            {state.settings.showHotkeys && <span className="keycap absolute right-[calc(var(--u)*-0.5)] top-[calc(var(--u)*-0.6)]" style={{ fontSize: fs(9, 1.2) }}>E</span>}
            <span className="icon-well" style={{ width: px(4.6), height: px(4.6) }}>
              <RingGauge value={hud.drills.cost ? hud.gold / hud.drills.cost : 1} color={canDrill ? 'var(--gold)' : 'var(--bronze)'} width={3} glow={canDrill} />
              <ArtIcon name="play" size={px(2.6)} />
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="compact-hide engraved-label truncate" style={{ fontSize: fs(9, 1.2) }}>Drills {hud.drills.rank}/{hud.drills.maxRanks}</span>
              <span className="font-display truncate font-bold" style={{ fontSize: fs(10, 1.5) }}>+{hud.drills.bonusPct}%</span>
              {hud.drills.cost !== null && <span className="flex items-center gap-0.5 tabular-nums font-bold" style={{ fontSize: fs(10, 1.4), color: canDrill ? 'var(--gold)' : 'var(--bad)' }}><GoldIcon size="1em" />{fmtGold(hud.drills.cost)}</span>}
            </span>
          </button>
        )}
        <button type="button" className={`plaque ${canTurret ? 'ready' : ''} ${panelOpen ? 'active' : ''}`} aria-expanded={panelOpen}
          title="Fortifications: build, upgrade and sell turrets (T)"
          onClick={() => { click(); gameBridge.dispatch({ type: 'set_turret_panel', open: !panelOpen }); }}>
          {state.settings.showHotkeys && <span className="keycap absolute right-[calc(var(--u)*-0.5)] top-[calc(var(--u)*-0.6)]" style={{ fontSize: fs(9, 1.2) }}>T</span>}
          <span className="icon-well" style={{ width: px(4.6), height: px(4.6) }}>
            <RingGauge value={Number.isFinite(nextSpend) ? hud.gold / nextSpend : 1} color={canTurret ? 'var(--gold)' : 'var(--bronze)'} width={3} glow={canTurret} />
            <TurretIcon size={px(2.6)} className="text-[var(--bronze-hi)]" />
            {emptySlots > 0 && <span className="plaque-badge" aria-label={`${emptySlots} empty slot${emptySlots > 1 ? 's' : ''}`}>{emptySlots}</span>}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="compact-hide engraved-label truncate" style={{ fontSize: fs(9, 1.2) }}>Turrets</span>
            <span className="font-display truncate font-bold tabular-nums" style={{ fontSize: fs(10, 1.5) }}>{hud.player.turretCount}/{f.maxSlots}</span>
            <span className="truncate tabular-nums text-[var(--ink-muted)]" style={{ fontSize: fs(9, 1.25) }}>{f.power} dps</span>
          </span>
        </button>
      </div>
    </div>
  );
}

export function CommandDeck({ state, stacked = false }: { state: GameUiState; stacked?: boolean }) {
  const hud = state.hud;
  if (!hud || hud.aiVsAi) {
    return null;
  }
  return (
    <div className={`deck ${stacked ? 'deck-stacked' : ''}`}>
      <TreasuryModule hud={hud} state={state} />
      <div className="flex justify-center">
        <div className="frame deck-module flex flex-col items-center gap-[calc(var(--u)*0.6)]">
          <Corners size={px(2.4)} />
          <div className="compact-hide ribbon ribbon-bronze deck-module-title"><span>Muster</span></div>
          <QueueStrip hud={hud} />
          <div className="flex gap-[calc(var(--u)*0.8)]">
            {hud.units.map((card) => <UnitCard key={card.unitId} card={card} hud={hud} showHotkeys={state.settings.showHotkeys} />)}
          </div>
        </div>
      </div>
      <div className="frame deck-module flex items-start justify-center gap-[calc(var(--u)*0.4)]">
        <Corners size={px(2.4)} />
        <div className="compact-hide ribbon ribbon-echo deck-module-title"><span>Echo Commands</span></div>
        {hud.abilities.map((ability) => <CommandOrb key={ability.id} ability={ability} hud={hud} state={state} />)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Doctrine choice
// ---------------------------------------------------------------------------

const DOCTRINE_STYLE: Record<DoctrineId, { color: string; icon: React.ReactNode }> = {
  vanguard: { color: '#e8a547', icon: <AbilityGlyph ability="aegis" size="100%" /> },
  arcane: { color: '#9fe8ff', icon: <EchoIcon size="100%" /> },
  siege: { color: '#ff8a3c', icon: <ClassGlyph unitClass="siege" size="100%" /> },
};

export function DoctrinePanel({ state, stacked = false }: { state: GameUiState; stacked?: boolean }) {
  // Collapsing is remembered per offer (age), so a new offer always opens expanded.
  const [collapsedAge, setCollapsedAge] = useState<number | null>(null);
  const offer = state.hud?.doctrineOffer;
  const collapsed = offer !== null && offer !== undefined && collapsedAge === offer.ageIndex;
  if (!offer) {
    return null;
  }
  const doctrines = Object.values(GAME_CONFIG.doctrines);
  if (collapsed) {
    return (
      <button type="button" className={`menu-plaque menu-primary w-auto ${stacked ? 'relative mx-auto mt-[calc(var(--u)*3)] flex' : 'doctrine-host absolute left-1/2 -translate-x-1/2'}`} style={{ bottom: stacked ? undefined : px(24), fontSize: fs(12, 1.8) }} onClick={() => setCollapsedAge(null)}>
        Choose your Doctrine
      </button>
    );
  }
  return (
    <div className={stacked ? 'relative px-[calc(var(--u)*2.4)] pt-[calc(var(--u)*3.6)]' : 'doctrine-host absolute left-1/2 w-[min(94%,calc(var(--u)*112))] -translate-x-1/2'} style={{ bottom: stacked ? undefined : px(25) }}>
    <div className="frame rise-in p-[calc(var(--u)*1.8)]" role="dialog" aria-label="Choose a doctrine">
      <Corners size={px(3)} />
      <div className="mb-[calc(var(--u)*1.4)] flex items-center justify-between gap-3">
        <div>
          <h2 className="title-metal" style={{ fontSize: fs(16, 3) }}>Choose a Doctrine</h2>
          <p className="text-[var(--ink-muted)]" style={{ fontSize: fs(10, 1.45) }}>A lasting creed for your new age. The battle does not pause.</p>
        </div>
        <button type="button" className="btn btn-ghost" style={{ fontSize: fs(11, 1.5), padding: '0.35em 0.9em' }} onClick={() => setCollapsedAge(offer.ageIndex)}>Decide later</button>
      </div>
      <div className="grid grid-cols-3 gap-[calc(var(--u)*1.2)]">
        {doctrines.map((d) => {
          const style = DOCTRINE_STYLE[d.id];
          const owned = state.hud?.player.doctrines.includes(d.id);
          return (
            <button key={d.id} type="button" className="frame doctrine-card" style={{ ['--doctrine' as string]: `${style.color}66` }}
              onClick={() => { click(); gameBridge.dispatch({ type: 'choose_doctrine', doctrine: d.id as DoctrineId }); }}>
              <span className="grid place-items-center rounded-full border-2 bg-black/50" style={{ width: px(6), height: px(6), padding: px(1.2), borderColor: style.color, color: style.color, boxShadow: `0 0 calc(var(--u) * 1.4) ${style.color}66` }}>
                {style.icon}
              </span>
              <span className="font-display font-bold" style={{ fontSize: fs(13, 2), color: style.color }}>{d.name}</span>
              <span className="leading-snug text-[var(--good)]" style={{ fontSize: fs(11, 1.5) }}>{d.summary}</span>
              <span className="leading-snug text-[var(--bad)]" style={{ fontSize: fs(11, 1.5) }}>{d.tradeoff}</span>
              {owned && <span className="text-[var(--echo)]" style={{ fontSize: fs(10, 1.35) }}>Choosing again deepens your mastery.</span>}
            </button>
          );
        })}
      </div>
    </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts and targeting hint
// ---------------------------------------------------------------------------

const TONES: Record<ToastMessage['tone'], string> = {
  info: '#c8b89a', good: '#7fe0a4', warn: '#ffc35a', bad: '#ff7a6b', echo: '#9fe8ff',
};

export function Toasts({ state }: { state: GameUiState }) {
  useEffect(() => {
    if (state.toasts.length === 0) {
      return;
    }
    const oldest = state.toasts[0]!;
    const timer = window.setTimeout(() => gameBridge.dismissToast(oldest.id), 3600);
    return () => window.clearTimeout(timer);
  }, [state.toasts]);
  return (
    <div className="toast-stack pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-[calc(var(--u)*0.6)]" style={{ top: px(23.4) }} role="status" aria-live="polite">
      {/* Only the newest few are shown so a burst of news never buries the battlefield; older ones still time out. */}
      {state.toasts.slice(-3).map((toast) => (
        <div key={toast.id} className="toast-ribbon" style={{ ['--tone' as string]: TONES[toast.tone], fontSize: fs(11, 1.75) }}>
          <span className="tone-dot" />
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
    <div className="pointer-events-none absolute left-1/2 -translate-x-1/2" style={{ top: px(26) }}>
      <div className="ribbon ribbon-echo" style={{ fontSize: fs(12, 1.9) }}>
        <span>Choose a target on the battlefield - right-click or Esc to cancel</span>
      </div>
    </div>
  );
}
