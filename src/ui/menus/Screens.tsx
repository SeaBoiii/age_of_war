import { useState } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { CHALLENGES, VARIANT_UNLOCKS, isChallengeUnlocked, xpIntoLevel } from '../../game/content/progression';
import { DIFFICULTY_IDS, type AbilityId, type DifficultyId } from '../../game/types';
import { AGE_THEME, FACTION_PALETTES } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { GameUiState } from '../../state/types';
import { ACHIEVEMENTS } from '../../game/content/progression';
import {
  AbilityGlyph,
  AgeEmblem,
  BookIcon,
  CodexIcon,
  HomeIcon,
  LockIcon,
  PlayIcon,
  RestartIcon,
  SettingsIcon,
  ShardIcon,
  SkullIcon,
  StarIcon,
  TrophyIcon,
} from '../icons';
import { portraitUrl } from '../assetUrl';
import { SettingsPanel } from './Panels';

const tap = () => {
  AudioEngine.instance.unlock();
  AudioEngine.instance.ui('click');
};

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Main menu
// ---------------------------------------------------------------------------

export function MainMenu({ state }: { state: GameUiState }) {
  const [setup, setSetup] = useState(false);
  const level = xpIntoLevel(state.progress.xp);
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-gradient-to-b from-black/55 via-black/10 to-black/70 px-[3cqw] py-[4cqh]">
      <div className="rise-in flex flex-col items-center text-center">
        <div className="flex gap-[1.4cqh]" aria-hidden="true">
          {GAME_CONFIG.ages.map((age, index) => (
            <div key={age.id} className="age-emblem-glow" style={{ animationDelay: `${index * 0.9}s` }}>
              <AgeEmblem age={age.id} size="6.5cqh" />
            </div>
          ))}
        </div>
        <h1 className="title-metal mt-[1.6cqh] leading-none" style={{ fontSize: 'max(30px, 10cqh)' }}>Age of War</h1>
        <div className="font-display mt-[0.6cqh] tracking-[0.4em] text-[var(--bronze-hi)]" style={{ fontSize: 'max(14px, 3.6cqh)' }}>ECHOES</div>
        <div className="mt-[0.8cqh] italic text-[var(--ink-soft)] text-cq-md">Chronicles of Ascension</div>
      </div>

      {!setup ? (
        <nav className="fade-in grid w-[min(92cqw,64cqh)] gap-[1.4cqh]" aria-label="Main menu">
          <button type="button" className="btn btn-primary text-cq-lg" style={{ padding: '0.7em 1em' }} onClick={() => { tap(); setSetup(true); }}>
            <PlayIcon /> Play
          </button>
          <div className="grid grid-cols-2 gap-[1.2cqh]">
            <button type="button" className="btn text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'howto' }); }}><BookIcon /> How to Play</button>
            <button type="button" className="btn text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'codex' }); }}><CodexIcon /> Unit Codex</button>
            <button type="button" className="btn text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'progress' }); }}><TrophyIcon /> Chronicle</button>
            <button type="button" className="btn text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'settings' }); }}><SettingsIcon /> Settings</button>
          </div>
          <div className="hud-plate flex items-center gap-3 rounded-lg px-3 py-2 text-cq-xs">
            <span className="font-display font-bold text-[var(--bronze-hi)]">Level {level.level}</span>
            <div className="meter h-2 flex-1"><div className="fill" style={{ width: `${(level.into / level.needed) * 100}%`, background: 'linear-gradient(90deg,#a8722a,#ffd36b)' }} /></div>
            <span className="flex items-center gap-1"><ShardIcon /> {state.progress.shards}</span>
            <span className="text-[var(--ink-muted)]">{state.progress.stats.wins}W / {state.progress.stats.losses}L</span>
          </div>
          {import.meta.env.DEV && (
            <button type="button" className="btn btn-ghost text-cq-xs" onClick={() => gameBridge.dispatch({ type: 'set_debug_ai_vs_ai', value: !state.debugAiVsAi })}>
              Dev: AI vs AI {state.debugAiVsAi ? 'ON' : 'OFF'}
            </button>
          )}
        </nav>
      ) : (
        <BattleSetup state={state} onBack={() => setSetup(false)} />
      )}
      <p className="text-cq-xs text-[var(--ink-muted)]">An original lane-warfare game. Press <span className="kbd">Enter</span> to march.</p>
    </div>
  );
}

function BattleSetup({ state, onBack }: { state: GameUiState; onBack: () => void }) {
  const p = state.progress;
  return (
    <div className="panel-engraved fade-in grid w-[min(94cqw,120cqh)] gap-[1.6cqh] p-[2.4cqh]" role="group" aria-label="Battle setup">
      <div>
        <h2 className="font-display mb-[0.8cqh] font-bold text-[var(--bronze-hi)] text-cq-md">Choose your opponent</h2>
        <div className="segmented grid-cols-2 sm:grid-cols-4" role="radiogroup" aria-label="Difficulty">
          {DIFFICULTY_IDS.map((id: DifficultyId) => (
            <button key={id} type="button" role="radio" aria-checked={state.difficulty === id} aria-pressed={state.difficulty === id} className="text-cq-sm"
              onClick={() => { tap(); gameBridge.dispatch({ type: 'set_difficulty', difficulty: id }); }}>
              {GAME_CONFIG.difficulties[id].name}
            </button>
          ))}
        </div>
        <p className="mt-[0.6cqh] text-cq-xs text-[var(--ink-soft)]">{GAME_CONFIG.difficulties[state.difficulty].description}</p>
      </div>
      <div>
        <h2 className="font-display mb-[0.8cqh] font-bold text-[var(--bronze-hi)] text-cq-md">Challenge (optional)</h2>
        <div className="grid grid-cols-1 gap-[0.8cqh] sm:grid-cols-5">
          <button type="button" className={`btn ${state.challenge === null ? 'btn-primary' : 'btn-ghost'} text-cq-xs`} onClick={() => { tap(); gameBridge.dispatch({ type: 'set_challenge', challenge: null }); }}>
            Standard
          </button>
          {CHALLENGES.map((c) => {
            const unlocked = isChallengeUnlocked(p, c.id);
            return (
              <button key={c.id} type="button" disabled={!unlocked} title={unlocked ? c.description : `Unlocks at commander level ${c.unlockLevel}`}
                className={`btn ${state.challenge === c.id ? 'btn-primary' : 'btn-ghost'} text-cq-xs`}
                onClick={() => { tap(); gameBridge.dispatch({ type: 'set_challenge', challenge: c.id }); }}>
                {!unlocked && <LockIcon />} {c.name}
                {p.challengesCompleted.includes(c.id) && <StarIcon className="text-[var(--gold)]" />}
              </button>
            );
          })}
        </div>
        <p className="mt-[0.6cqh] text-cq-xs text-[var(--ink-soft)]">
          {state.challenge ? CHALLENGES.find((c) => c.id === state.challenge)?.description : 'The classic battle: five ages, the relic, and every Echo command.'}
        </p>
      </div>
      <div className="grid gap-[1.6cqh] sm:grid-cols-2">
        <div>
          <h2 className="font-display mb-[0.8cqh] font-bold text-[var(--bronze-hi)] text-cq-sm">Banner colours</h2>
          <div className="flex flex-wrap gap-2">
            {p.cosmetics.unlockedPalettes.map((id) => (
              <button key={id} type="button" aria-pressed={p.cosmetics.palette === id} aria-label={FACTION_PALETTES[id].name}
                className={`h-[4.4cqh] w-[4.4cqh] rounded-md border-2 ${p.cosmetics.palette === id ? 'border-[var(--gold)]' : 'border-white/20'}`}
                style={{ background: FACTION_PALETTES[id].css }} title={FACTION_PALETTES[id].name}
                onClick={() => { tap(); gameBridge.dispatch({ type: 'set_palette', palette: id }); }} />
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-display mb-[0.8cqh] font-bold text-[var(--bronze-hi)] text-cq-sm">Battlefield</h2>
          <div className="flex flex-wrap gap-2">
            {VARIANT_UNLOCKS.filter((v) => p.cosmetics.unlockedVariants.includes(v.id)).map((v) => (
              <button key={v.id} type="button" className={`btn ${p.cosmetics.variant === v.id ? 'btn-primary' : 'btn-ghost'} text-cq-xs`}
                onClick={() => { tap(); gameBridge.dispatch({ type: 'set_variant', variant: v.id }); }}>
                {v.name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost text-cq-sm" onClick={() => { tap(); onBack(); }}>Back</button>
        <button type="button" className="btn btn-primary text-cq-lg" style={{ padding: '0.6em 2em' }} disabled={!state.loading.ready}
          onClick={() => { AudioEngine.instance.unlock(); gameBridge.dispatch({ type: 'start_match' }); }}>
          <PlayIcon /> {state.loading.ready ? 'March to Battle' : 'Preparing...'}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pause
// ---------------------------------------------------------------------------

export function PauseMenu({ state }: { state: GameUiState }) {
  const [settings, setSettings] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  if (settings) {
    return <SettingsPanel state={state} onClose={() => setSettings(false)} />;
  }
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]" onClick={() => gameBridge.dispatch({ type: 'toggle_pause' })}>
      <div className="panel-engraved corner-ornaments rise-in grid w-[min(90cqw,62cqh)] gap-[1.4cqh] p-[3cqh]" role="dialog" aria-modal="true" aria-label="Paused" onClick={(e) => e.stopPropagation()}>
        <h2 className="title-metal text-center text-cq-xl">Paused</h2>
        <div className="divider" />
        <button type="button" className="btn btn-primary text-cq-md" autoFocus onClick={() => { tap(); gameBridge.dispatch({ type: 'toggle_pause' }); }}>
          <PlayIcon /> Resume
        </button>
        <button type="button" className="btn text-cq-md" onClick={() => { tap(); setSettings(true); }}><SettingsIcon /> Settings</button>
        <button type="button" className="btn text-cq-md" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'howto' }); }}><BookIcon /> How to Play</button>
        <button type="button" className="btn text-cq-md" onClick={() => { tap(); gameBridge.dispatch({ type: 'restart_match' }); }}><RestartIcon /> Restart Battle</button>
        {!confirmQuit ? (
          <button type="button" className="btn btn-danger text-cq-md" onClick={() => { tap(); setConfirmQuit(true); }}><HomeIcon /> Quit to Menu</button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-danger text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'return_to_menu' }); }}>Abandon battle</button>
            <button type="button" className="btn btn-ghost text-cq-sm" onClick={() => setConfirmQuit(false)}>Keep fighting</button>
          </div>
        )}
        <p className="text-center text-cq-xs text-[var(--ink-muted)]">Press <span className="kbd">Esc</span> to resume.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cinematic banner + results
// ---------------------------------------------------------------------------

export function CinematicBanner({ state }: { state: GameUiState }) {
  if (state.cinematic === 'none') {
    return null;
  }
  const won = state.cinematic === 'victory';
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
      <div className="banner-sweep title-metal text-center" style={{ fontSize: 'max(40px, 13cqh)', filter: won ? undefined : 'grayscale(0.4) brightness(0.9) drop-shadow(0 4px 0 #2a0a06)' }}>
        {won ? 'Victory' : 'Defeat'}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-black/35 px-[1.2cqh] py-[1cqh]">
      <div className="text-cq-xs uppercase tracking-wider text-[var(--ink-muted)]">{label}</div>
      <div className="font-display text-cq-lg font-bold tabular-nums text-[var(--ink)]">{value}</div>
    </div>
  );
}

export function ResultsScreen({ state }: { state: GameUiState }) {
  const summary = state.summary;
  if (!summary) {
    return null;
  }
  const won = summary.winner === 'player';
  const age = GAME_CONFIG.ages[summary.highestAge]!;
  const echoUsed = summary.echoUsed;
  const abilityIds: AbilityId[] = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike'];
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-[2cqh] backdrop-blur-[2px]">
      <div className="panel-engraved corner-ornaments rise-in flex max-h-full w-[min(96cqw,150cqh)] flex-col" role="dialog" aria-modal="true" aria-label={won ? 'Victory' : 'Defeat'}>
        <div className="flex items-center justify-between gap-4 px-[3cqh] pt-[2.4cqh]">
          <div className="flex items-center gap-3">
            {won ? <TrophyIcon size="7cqh" className="text-[var(--gold)]" /> : <SkullIcon size="7cqh" className="text-[var(--bad)]" />}
            <div>
              <h2 className="title-metal leading-none" style={{ fontSize: 'max(28px, 7cqh)' }}>{won ? 'Victory' : 'Defeat'}</h2>
              <div className="text-cq-sm text-[var(--ink-soft)]">
                {GAME_CONFIG.difficulties[summary.difficulty].name} opponent{summary.challenge ? ` - ${CHALLENGES.find((c) => c.id === summary.challenge)?.name}` : ''} - {fmtDuration(summary.durationMs)}
              </div>
            </div>
          </div>
          <AgeEmblem age={age.id} size="7cqh" className="age-emblem-glow" />
        </div>
        <div className="divider mx-[3cqh] mt-[1.6cqh]" />
        <div className="scroll-area grid min-h-0 gap-[1.6cqh] px-[3cqh] py-[2cqh] md:grid-cols-[1.4fr_1fr]">
          <div className="grid content-start gap-[1.2cqh]">
            <div className="grid grid-cols-2 gap-[1cqh] sm:grid-cols-4">
              <Stat label="Duration" value={fmtDuration(summary.durationMs)} />
              <Stat label="Units deployed" value={summary.unitsDeployed} />
              <Stat label="Enemies defeated" value={summary.enemiesDefeated} />
              <Stat label="Units lost" value={summary.unitsLost} />
              <Stat label="Damage dealt" value={summary.damageDealt.toLocaleString()} />
              <Stat label="Fortress damage" value={summary.fortressDamage.toLocaleString()} />
              <Stat label="Highest age" value={age.label} />
              <Stat label="Relic held" value={`${Math.round(summary.relicShare * 100)}%`} />
            </div>
            <div className="grid grid-cols-2 gap-[1cqh]">
              {[{ label: 'Favourite unit', id: summary.favouriteUnit }, { label: 'Most effective', id: summary.mostEffectiveUnit }].map(({ label, id }) => (
                <div key={label} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-black/35 p-[1cqh]">
                  <div className="h-[9cqh] w-[9cqh] shrink-0 rounded-md bg-black/40 bg-cover" style={id ? { backgroundImage: `url(${portraitUrl(id)})`, backgroundSize: '130% auto', backgroundPosition: '50% 15%' } : undefined} />
                  <div>
                    <div className="text-cq-xs uppercase tracking-wider text-[var(--ink-muted)]">{label}</div>
                    <div className="font-display text-cq-md font-bold" style={{ color: id ? AGE_THEME[GAME_CONFIG.units[id].age].css : undefined }}>{id ? GAME_CONFIG.units[id].name : '-'}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-black/35 p-[1cqh]">
              <div className="text-cq-xs uppercase tracking-wider text-[var(--ink-muted)]">Echo commands used: {echoUsed}</div>
              <div className="mt-1 flex flex-wrap gap-2 text-cq-sm">
                {abilityIds.map((id) => (
                  <span key={id} className="chip"><AbilityGlyph ability={id} className="text-[var(--echo)]" /> {GAME_CONFIG.echo.abilities[id].name} x{summary.abilitiesUsed[id]}</span>
                ))}
              </div>
              {summary.doctrines.length > 0 && (
                <div className="mt-1 text-cq-xs text-[var(--ink-soft)]">Doctrines: {summary.doctrines.map((d) => GAME_CONFIG.doctrines[d].name).join(', ')}</div>
              )}
            </div>
          </div>
          <div className="panel grid content-start gap-[1cqh] p-[2cqh]">
            <div className="font-display text-cq-md font-bold text-[var(--bronze-hi)]">Rewards</div>
            <div className="flex items-center justify-between text-cq-md"><span>Experience</span><b className="tabular-nums text-[var(--gold)]">+{summary.rewards.xp} XP</b></div>
            <div className="flex items-center justify-between text-cq-md"><span className="flex items-center gap-1"><ShardIcon /> Echo Shards</span><b className="tabular-nums text-[#d2bdff]">+{summary.rewards.shards}</b></div>
            {summary.rewards.levelAfter > summary.rewards.levelBefore && (
              <div className="rounded-md border border-[var(--gold)] bg-[rgba(255,211,107,0.12)] p-2 text-center font-display font-bold text-[var(--gold)] text-cq-md">
                Commander Level {summary.rewards.levelAfter}!
              </div>
            )}
            {summary.rewards.unlocks.map((u) => <div key={u} className="text-cq-xs text-[var(--good)]">{u}</div>)}
            {summary.rewards.achievements.map((a) => (
              <div key={a} className="flex items-center gap-2 text-cq-sm"><TrophyIcon className="text-[var(--gold)]" /> {ACHIEVEMENTS[a].name}</div>
            ))}
          </div>
        </div>
        <div className="divider mx-[3cqh]" />
        <div className="flex flex-wrap items-center justify-end gap-3 px-[3cqh] py-[1.8cqh]">
          <button type="button" className="btn btn-ghost text-cq-sm" onClick={() => { tap(); gameBridge.dispatch({ type: 'return_to_menu' }); }}><HomeIcon /> Main Menu</button>
          <button type="button" className="btn btn-primary text-cq-md" autoFocus onClick={() => { AudioEngine.instance.unlock(); gameBridge.dispatch({ type: 'restart_match' }); }}>
            <RestartIcon /> {won ? 'Battle Again' : 'Retry'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoadingScreen({ state }: { state: GameUiState }) {
  if (state.loading.ready) {
    return null;
  }
  const pct = Math.round((state.loading.loaded / Math.max(1, state.loading.total)) * 100);
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-[2cqh] bg-[#0b0e14]">
      <div className="flex gap-[1.2cqh]">
        {GAME_CONFIG.ages.map((age, i) => (
          <div key={age.id} className="age-emblem-glow" style={{ animationDelay: `${i * 0.3}s` }}><AgeEmblem age={age.id} size="6cqh" /></div>
        ))}
      </div>
      <div className="title-metal text-cq-xl">Age of War: Echoes</div>
      <div className="meter h-3 w-[40cqw]"><div className="fill" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#a8722a,#ffd36b)' }} /></div>
      <div className="text-cq-sm text-[var(--ink-muted)]">Raising the banners... {pct}%</div>
    </div>
  );
}
