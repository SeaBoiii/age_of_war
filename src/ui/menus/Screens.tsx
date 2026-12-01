import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { ACHIEVEMENTS, CHALLENGES, VARIANT_UNLOCKS, isChallengeUnlocked, xpIntoLevel } from '../../game/content/progression';
import { DIFFICULTY_IDS, UNIT_IDS, type AbilityId, type DifficultyId } from '../../game/types';
import { AGE_THEME, ECHO_FLAVOUR, FACTION_PALETTES } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { GameUiState } from '../../state/types';
import {
  AbilityGlyph,
  AgeEmblem,
  ArtIcon,
  BookIcon,
  CheckIcon,
  CodexIcon,
  EyeIcon,
  FlameIcon,
  HelmIcon,
  HomeIcon,
  HourglassIcon,
  LockIcon,
  PlayIcon,
  RelicIcon,
  RestartIcon,
  SettingsIcon,
  ShardIcon,
  SkullIcon,
  StarIcon,
  TrophyIcon,
} from '../icons';
import { assetUrl, portraitUrl } from '../assetUrl';
import { TurretPortrait } from '../hud/Fortifications';
import { Corners, OrnateDivider, Ribbon, RingGauge } from '../ornaments';
import { SettingsPanel } from './Panels';
import { factionInfo } from '../faction';

const tap = () => {
  AudioEngine.instance.unlock();
  AudioEngine.instance.ui('click');
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const ECHO_IDS: AbilityId[] = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike'];

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Fluid type helper: never below `min` px, otherwise scales with the stage height. */
const cq = (min: number, n: number) => `max(${min}px, ${n}cqh)`;

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" width="0.9em" height="0.9em" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

function MenuPlaque({ icon, label, hint, primary, active, onClick }: { icon: ReactNode; label: string; hint: string; primary?: boolean; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`menu-plaque ${primary ? 'menu-primary' : ''} ${active ? 'active' : ''}`} aria-expanded={active} onClick={onClick}>
      <span className="plaque-icon">{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="line-clamp-2 leading-[1.05]">{label}</span>
        <span className="hint truncate">{hint}</span>
      </span>
      <span className="arrow"><Chevron /></span>
    </button>
  );
}

/** The five age crests joined by a road; ages the commander has reached in battle are lit. */
function CrestTrack({ highest, size = '4.6cqh' }: { highest: number; size?: string }) {
  return (
    <div className="crest-track" aria-label={`Ages charted: ${highest + 1} of ${GAME_CONFIG.ages.length}`}>
      {GAME_CONFIG.ages.map((age, index) => (
        <span key={age.id} className={`crest ${index <= highest ? 'lit' : ''}`} style={{ ['--age' as string]: AGE_THEME[age.id].css, animationDelay: `${index * 0.8}s` }} title={index <= highest ? age.fullName : `${age.fullName} (not yet reached)`}>
          <AgeEmblem age={age.id} size={size} />
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main menu
// ---------------------------------------------------------------------------

function AgeShowcase({ highest }: { highest: number }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) {
      return;
    }
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % GAME_CONFIG.ages.length), 6500);
    return () => window.clearInterval(timer);
  }, [held, index]);
  const age = GAME_CONFIG.ages[index]!;
  const theme = AGE_THEME[age.id];
  const reached = index <= highest;
  return (
    <div className="frame showcase-card" style={{ ['--age' as string]: theme.css }} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <Corners size="3.6cqh" />
      <div key={age.id} className="age-showcase">
        <div className="flex items-center gap-[2.2cqh]">
          <span className="showcase-emblem"><AgeEmblem age={age.id} size="11cqh" /></span>
          <div className="min-w-0">
            <div className="engraved-label" style={{ color: theme.css, fontSize: cq(10, 1.45) }}>
              Age {ROMAN[index]} of V{reached ? '' : ' - uncharted'}
            </div>
            <div className="font-display font-bold leading-tight text-[var(--ink)]" style={{ fontSize: cq(16, 3.7) }}>{age.fullName}</div>
            <div className="italic text-[var(--ink-soft)]" style={{ fontSize: cq(11, 2) }}>{age.tagline}</div>
          </div>
        </div>
        <div className="mt-[2cqh] flex gap-[1.3cqh]">
          {age.unitRoster.slice(0, 4).map((id) => (
            <div key={id} className="showcase-unit">
              <div className="portrait" style={{ backgroundImage: `url(${portraitUrl(id)})` }} />
              <div className="name" style={{ fontSize: cq(9, 1.35) }}>{GAME_CONFIG.units[id].name}</div>
            </div>
          ))}
        </div>
        <div className="showcase-echo mt-[1.6cqh]" aria-label={`${age.fullName} Echo commands`}>
          <span className="engraved-label" style={{ fontSize: cq(9, 1.3) }}>Echo</span>
          {ECHO_IDS.map((id) => (
            <span key={id} className="echo-chip" title={ECHO_FLAVOUR[age.id][id]}>
              <AbilityGlyph ability={id} age={age.id} size="4.4cqh" />
            </span>
          ))}
        </div>
      </div>
      <div className="mt-[2cqh] flex items-center justify-center gap-[1.2cqh]" role="tablist" aria-label="Browse the five ages">
        {GAME_CONFIG.ages.map((a, i) => (
          <button key={a.id} type="button" role="tab" aria-selected={i === index} aria-label={a.fullName}
            className={`showcase-dot ${i === index ? 'active' : ''} ${held ? 'held' : ''}`} style={{ ['--age' as string]: AGE_THEME[a.id].css }}
            onClick={() => { tap(); setIndex(i); }}>
            <AgeEmblem age={a.id} size="100%" />
            {i === index && <span key={`${index}-${held}`} className="timer" />}
          </button>
        ))}
      </div>
    </div>
  );
}

function CommanderBanner({ state }: { state: GameUiState }) {
  const level = xpIntoLevel(state.progress.xp);
  return (
    <div className="frame flex items-center gap-[1.8cqh] px-[2cqh] py-[1.3cqh]">
      <Corners size="2.4cqh" />
      <div className="relative grid shrink-0 place-items-center" style={{ width: cq(34, 6.6), height: cq(34, 6.6) }}>
        <div className="absolute inset-0"><RingGauge value={level.into / Math.max(1, level.needed)} color="var(--gold)" width={3.6} glow /></div>
        <span className="font-display font-black text-[var(--gold)]" style={{ fontSize: cq(13, 2.6) }}>{level.level}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="engraved-label" style={{ fontSize: cq(10, 1.45) }}>Commander</div>
        <div className="truncate text-[var(--ink-soft)]" style={{ fontSize: cq(11, 1.75) }}>{level.into} / {level.needed} XP to level {level.level + 1}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end" style={{ fontSize: cq(11, 1.75) }}>
        <span className="flex items-center gap-1 font-bold text-[#d2bdff]" title="Echo Shards"><ShardIcon /> {state.progress.shards}</span>
        <span className="tabular-nums text-[var(--ink-muted)]">{state.progress.stats.wins}W - {state.progress.stats.losses}L</span>
      </div>
    </div>
  );
}

export function MainMenu({ state }: { state: GameUiState }) {
  const [setup, setSetup] = useState<null | 'battle' | 'watch'>(null);
  const level = xpIntoLevel(state.progress.xp);
  const toggle = (which: 'battle' | 'watch') => () => {
    tap();
    setSetup((v) => (v === which ? null : which));
  };
  const setupPanel = setup === 'watch' ? <WatchSetup state={state} onBack={() => setSetup(null)} /> : <BattleSetup state={state} onBack={() => setSetup(null)} />;
  const honours = Object.keys(state.progress.achievements).length;
  const open = (panel: 'howto' | 'codex' | 'progress' | 'settings') => () => {
    tap();
    gameBridge.dispatch({ type: 'set_panel', panel });
  };
  const nav = (
    <nav className="menu-nav grid gap-[1cqh]" aria-label="Main menu" style={{ fontSize: cq(12, 2.05) }}>
      <MenuPlaque primary active={setup === 'battle'} icon={<ArtIcon name="play" size="1.5em" fallback={<PlayIcon />} />} label="Play" hint={setup === 'battle' ? 'Choose your opponent' : 'Muster an army and march'} onClick={toggle('battle')} />
      <MenuPlaque active={setup === 'watch'} icon={<ArtIcon name="watch" size="1.5em" fallback={<EyeIcon />} />} label="Watch a Battle" hint="Two AI commanders fight it out" onClick={toggle('watch')} />
      <MenuPlaque icon={<ArtIcon name="howto" size="1.5em" fallback={<BookIcon />} />} label="How to Play" hint="Lanes, ages, Echo and the relic" onClick={open('howto')} />
      <MenuPlaque icon={<ArtIcon name="codex" size="1.5em" fallback={<CodexIcon />} />} label="Codex" hint={`${state.progress.codex.discovered.length} of ${UNIT_IDS.length} warriors, ${Object.keys(GAME_CONFIG.turrets).length} turrets`} onClick={open('codex')} />
      <MenuPlaque icon={<ArtIcon name="chronicle" size="1.5em" fallback={<TrophyIcon />} />} label="Chronicle" hint={`Level ${level.level} - ${honours} of ${Object.keys(ACHIEVEMENTS).length} honours`} onClick={open('progress')} />
      <MenuPlaque icon={<ArtIcon name="settings" size="1.5em" fallback={<SettingsIcon />} />} label="Settings" hint="Audio, graphics and accessibility" onClick={open('settings')} />
    </nav>
  );
  return (
    <div className="menu-root absolute inset-0 z-30">
      <div className="menu-vignette" aria-hidden="true" />
      <div className="relative grid h-full grid-cols-1 grid-rows-1 @xl:grid-cols-[minmax(0,40cqw)_1fr]">
        <aside className="flex min-h-0 flex-col justify-between gap-[1.8cqh] px-[max(16px,3.6cqw)] py-[4cqh]">
          <header className="rise-in">
            <h1 className="brand-logo">
              <img src={assetUrl('assets/ui/art/logo.webp')} alt="Age of War: Echoes" draggable={false} />
            </h1>
            <div className="brand-sub mt-[0.8cqh] flex flex-wrap items-center gap-x-[1.4cqh] gap-y-1">
              <CrestTrack highest={state.progress.highestAgeReached} size="3.4cqh" />
              <span className="italic text-[var(--ink-soft)]" style={{ fontSize: cq(12, 2.1) }}>Chronicles of Ascension</span>
            </div>
          </header>
          <div className={`fade-in flex min-h-0 flex-1 flex-col ${setup ? "justify-start @xl:justify-center" : "justify-center"}`}>
            {setup ? (
              <>
                <div className="hidden @xl:block">{nav}</div>
                <div className="flex min-h-0 flex-1 flex-col @xl:hidden">{setupPanel}</div>
              </>
            ) : nav}
          </div>
          <div className={`grid gap-[1cqh] ${setup ? 'hidden @xl:grid' : ''}`}>
            <CommanderBanner state={state} />
            <div className="compact-hide text-[var(--ink-muted)]" style={{ fontSize: cq(10, 1.5) }}>
              An original lane-warfare game. <span className="kbd">Enter</span> to march.
            </div>
          </div>
        </aside>
        <section className="relative hidden min-h-0 @xl:block">
          {setup ? (
            <div className="absolute inset-y-[4.5cqh] right-[3cqw] left-[1cqw] flex items-center justify-end">
              {setupPanel}
            </div>
          ) : (
            <div className="absolute bottom-[4.5cqh] right-[3cqw]"><AgeShowcase highest={state.progress.highestAgeReached} /></div>
          )}
        </section>
      </div>
    </div>
  );
}

function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-[0.9cqh] flex items-baseline justify-between gap-2">
      <h3 className="engraved-label" style={{ fontSize: cq(10, 1.6) }}>{children}</h3>
      {aside}
    </div>
  );
}

function CommanderPicker({ label, color, value, onPick }: { label: string; color: string; value: DifficultyId; onPick: (d: DifficultyId) => void }) {
  return (
    <section>
      <SectionLabel>
        <span style={{ color }}>{label}</span>
      </SectionLabel>
      <div className="grid grid-cols-2 gap-[1cqh] @xl:grid-cols-4" role="radiogroup" aria-label={`${label} difficulty`}>
        {DIFFICULTY_IDS.map((id: DifficultyId, index) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} className={`choice-card ${value === id ? 'selected' : ''}`}
            onClick={() => { tap(); onPick(id); }}>
            <span className="flex gap-[0.15em]" aria-hidden="true">
              {DIFFICULTY_IDS.map((_, k) => <SkullIcon key={k} size="1.05em" className={k <= index ? 'text-[var(--bad)]' : 'opacity-20'} />)}
            </span>
            <span className="font-display font-bold" style={{ fontSize: '1.1em' }}>{GAME_CONFIG.difficulties[id].name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Watch mode setup: pick both AI commanders and the battle speed. */
function WatchSetup({ state, onBack }: { state: GameUiState; onBack: () => void }) {
  const left = factionInfo(state, 'player');
  const right = factionInfo(state, 'ai');
  const speeds: Array<1 | 2 | 4> = [1, 2, 4];
  return (
    <div className="frame fade-in flex max-h-full w-full max-w-[min(100%,104cqh)] flex-col gap-[1.9cqh] p-[2.6cqh]" role="group" aria-label="Watch a battle" style={{ fontSize: cq(11, 1.8) }}>
      <Corners size="3.4cqh" />
      <div className="flex items-center justify-between gap-3">
        <h2 className="title-metal leading-none" style={{ fontSize: cq(20, 4.2) }}>Watch a Battle</h2>
        <span className="hidden text-[var(--ink-muted)] @xl:inline">No rewards are earned while watching.</span>
      </div>
      <OrnateDivider />
      <div className="scroll-area -mx-1 grid min-h-0 gap-[1.9cqh] px-1">
        <p className="leading-snug text-[var(--ink-soft)]">
          Two AI commanders play by exactly the same rules you do: they recruit, build and upgrade turrets, advance ages, contest the relic and time their Echo commands. A live chronicle narrates every decision.
        </p>
        <CommanderPicker label={`${left.name} commander (left)`} color={left.css} value={state.spectate.left} onPick={(d) => gameBridge.dispatch({ type: 'set_spectate', patch: { left: d } })} />
        <CommanderPicker label={`${right.name} commander (right)`} color={right.css} value={state.spectate.right} onPick={(d) => gameBridge.dispatch({ type: 'set_spectate', patch: { right: d } })} />
        <section>
          <SectionLabel>Battle speed</SectionLabel>
          <div className="flex flex-wrap gap-[0.8cqh]">
            {speeds.map((speed) => (
              <button key={speed} type="button" aria-pressed={state.spectate.speed === speed} className={`choice-chip ${state.spectate.speed === speed ? 'selected' : ''}`}
                onClick={() => { tap(); gameBridge.dispatch({ type: 'set_spectate', patch: { speed } }); }}>
                {speed}x
              </button>
            ))}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => { tap(); onBack(); }}>Back</button>
        <button type="button" className="btn btn-primary btn-march" disabled={!state.loading.ready}
          onClick={() => { AudioEngine.instance.unlock(); gameBridge.dispatch({ type: 'start_spectate' }); }}>
          <EyeIcon /> {state.loading.ready ? 'Watch the Battle' : 'Preparing...'}
        </button>
      </div>
    </div>
  );
}

function BattleSetup({ state, onBack }: { state: GameUiState; onBack: () => void }) {
  const p = state.progress;
  const challenge = state.challenge ? CHALLENGES.find((c) => c.id === state.challenge) : null;
  return (
    <div className="frame fade-in flex max-h-full w-full max-w-[min(100%,104cqh)] flex-col gap-[1.9cqh] p-[2.6cqh]" role="group" aria-label="Battle setup" style={{ fontSize: cq(11, 1.8) }}>
      <Corners size="3.4cqh" />
      <div className="flex items-center justify-between gap-3">
        <h2 className="title-metal leading-none" style={{ fontSize: cq(20, 4.2) }}>Muster for Battle</h2>
        <span className="hidden text-[var(--ink-muted)] @xl:inline">Every battle begins in the Hearth Age.</span>
      </div>
      <OrnateDivider />
      <div className="scroll-area -mx-1 grid min-h-0 gap-[1.9cqh] px-1">
        <section>
          <SectionLabel>Opponent</SectionLabel>
          <div className="grid grid-cols-2 gap-[1cqh] @xl:grid-cols-4" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTY_IDS.map((id: DifficultyId, index) => (
              <button key={id} type="button" role="radio" aria-checked={state.difficulty === id} className={`choice-card ${state.difficulty === id ? 'selected' : ''}`}
                onClick={() => { tap(); gameBridge.dispatch({ type: 'set_difficulty', difficulty: id }); }}>
                <span className="flex gap-[0.15em]" aria-hidden="true">
                  {DIFFICULTY_IDS.map((_, k) => <SkullIcon key={k} size="1.05em" className={k <= index ? 'text-[var(--bad)]' : 'opacity-20'} />)}
                </span>
                <span className="font-display font-bold" style={{ fontSize: '1.1em' }}>{GAME_CONFIG.difficulties[id].name}</span>
                {p.stats.highestDifficultyWon && DIFFICULTY_IDS.indexOf(p.stats.highestDifficultyWon) >= index && (
                  <span className="absolute right-[0.5em] top-[0.45em] text-[var(--gold)]" title="Defeated"><StarIcon size="0.95em" /></span>
                )}
              </button>
            ))}
          </div>
          <p className="mt-[0.8cqh] leading-snug text-[var(--ink-soft)]">{GAME_CONFIG.difficulties[state.difficulty].description}</p>
        </section>
        <section>
          <SectionLabel aside={<span className="text-[var(--ink-muted)]">Optional</span>}>Challenge</SectionLabel>
          <div className="flex flex-wrap gap-[0.8cqh]">
            <button type="button" className={`choice-chip ${state.challenge === null ? 'selected' : ''}`} aria-pressed={state.challenge === null} onClick={() => { tap(); gameBridge.dispatch({ type: 'set_challenge', challenge: null }); }}>
              Standard battle
            </button>
            {CHALLENGES.map((c) => {
              const unlocked = isChallengeUnlocked(p, c.id);
              return (
                <button key={c.id} type="button" disabled={!unlocked} aria-pressed={state.challenge === c.id} title={unlocked ? c.description : `Unlocks at commander level ${c.unlockLevel}`}
                  className={`choice-chip ${state.challenge === c.id ? 'selected' : ''}`}
                  onClick={() => { tap(); gameBridge.dispatch({ type: 'set_challenge', challenge: c.id }); }}>
                  {!unlocked && <LockIcon size="0.95em" />} {c.name}
                  {!unlocked && <span className="text-[var(--ink-muted)]">Lv {c.unlockLevel}</span>}
                  {p.challengesCompleted.includes(c.id) && <CheckIcon size="0.95em" className="text-[var(--good)]" />}
                </button>
              );
            })}
          </div>
          <p className="mt-[0.8cqh] leading-snug text-[var(--ink-soft)]">{challenge ? challenge.description : 'The classic battle: five ages, the relic and every Echo command.'}</p>
        </section>
        <div className="grid gap-[1.9cqh] @xl:grid-cols-2">
          <section>
            <SectionLabel>Banner</SectionLabel>
            <div className="flex flex-wrap gap-[1cqh]">
              {p.cosmetics.unlockedPalettes.map((id) => (
                <button key={id} type="button" aria-pressed={p.cosmetics.palette === id} aria-label={FACTION_PALETTES[id].name} title={FACTION_PALETTES[id].name}
                  className={`banner-swatch ${p.cosmetics.palette === id ? 'selected' : ''}`} style={{ ['--swatch' as string]: FACTION_PALETTES[id].css }}
                  onClick={() => { tap(); gameBridge.dispatch({ type: 'set_palette', palette: id }); }} />
              ))}
            </div>
          </section>
          <section>
            <SectionLabel>Battlefield</SectionLabel>
            <div className="flex flex-wrap gap-[0.8cqh]">
              {VARIANT_UNLOCKS.filter((v) => p.cosmetics.unlockedVariants.includes(v.id)).map((v) => (
                <button key={v.id} type="button" aria-pressed={p.cosmetics.variant === v.id} className={`choice-chip ${p.cosmetics.variant === v.id ? 'selected' : ''}`}
                  onClick={() => { tap(); gameBridge.dispatch({ type: 'set_variant', variant: v.id }); }}>
                  {v.name}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => { tap(); onBack(); }}>Back</button>
        <button type="button" className="btn btn-primary btn-march" disabled={!state.loading.ready}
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
  const hud = state.hud;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-[2cqh] backdrop-blur-[3px]" onClick={() => gameBridge.dispatch({ type: 'toggle_pause' })}>
      <div className="frame rise-in grid w-[min(92cqw,64cqh,460px)] min-w-[min(300px,92cqw)] gap-[1.2cqh] p-[3cqh]" role="dialog" aria-modal="true" aria-label="Paused" onClick={(e) => e.stopPropagation()} style={{ fontSize: cq(12, 2.05) }}>
        <Corners size="3.4cqh" />
        <div className="text-center">
          <h2 className="title-metal leading-none" style={{ fontSize: cq(24, 5.2) }}>Paused</h2>
          {hud && (
            <div className="mt-[0.8cqh] flex items-center justify-center gap-[1cqh] text-[var(--ink-muted)]" style={{ fontSize: cq(10, 1.6) }}>
              <HourglassIcon /> {fmtDuration(hud.timeMs)}
              <span aria-hidden="true">-</span>
              <AgeEmblem age={GAME_CONFIG.ages[hud.player.ageIndex]!.id} size="1.3em" />
              <span>vs</span>
              <AgeEmblem age={GAME_CONFIG.ages[hud.ai.ageIndex]!.id} size="1.3em" />
            </div>
          )}
        </div>
        <OrnateDivider />
        <MenuPlaque primary icon={<ArtIcon name="play" size="1.5em" fallback={<PlayIcon />} />} label="Resume" hint="Return to the battlefield" onClick={() => { tap(); gameBridge.dispatch({ type: 'toggle_pause' }); }} />
        <MenuPlaque icon={<ArtIcon name="settings" size="1.5em" fallback={<SettingsIcon />} />} label="Settings" hint="Audio, graphics and accessibility" onClick={() => { tap(); setSettings(true); }} />
        <MenuPlaque icon={<ArtIcon name="howto" size="1.5em" fallback={<BookIcon />} />} label="How to Play" hint="Refresh the rules of war" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_panel', panel: 'howto' }); }} />
        <MenuPlaque icon={<ArtIcon name="restart" size="1.5em" fallback={<RestartIcon />} />} label="Restart Battle" hint="Same opponent, fresh start" onClick={() => { tap(); gameBridge.dispatch({ type: 'restart_match' }); }} />
        {!confirmQuit ? (
          <MenuPlaque icon={<ArtIcon name="home" size="1.5em" fallback={<HomeIcon />} />} label="Quit to Menu" hint="This battle will be abandoned" onClick={() => { tap(); setConfirmQuit(true); }} />
        ) : (
          <div className="frame-inset grid gap-[1cqh] p-[1.4cqh] text-center">
            <span className="text-[var(--ink-soft)]">Abandon this battle? It will not be recorded and earns no rewards.</span>
            <div className="grid grid-cols-2 gap-[1cqh]">
              <button type="button" className="btn btn-danger" onClick={() => { tap(); gameBridge.dispatch({ type: 'return_to_menu' }); }}>Abandon</button>
              <button type="button" className="btn btn-ghost" autoFocus onClick={() => setConfirmQuit(false)}>Keep fighting</button>
            </div>
          </div>
        )}
        <p className="text-center text-[var(--ink-muted)]" style={{ fontSize: cq(10, 1.5) }}>Press <span className="kbd">Esc</span> to resume.</p>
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
  const watching = state.spectate.enabled;
  const winner = factionInfo(state, won ? 'player' : 'ai');
  const loser = factionInfo(state, won ? 'ai' : 'player');
  const title = watching ? `${winner.name} Victory` : won ? 'Victory' : 'Defeat';
  const subtitle = watching ? `The ${loser.name} stronghold has fallen` : won ? 'The enemy stronghold has fallen' : 'Your stronghold has fallen';
  const triumphant = won || watching;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-[2cqh]">
      <div className="banner-glow" style={{ ['--glow' as string]: triumphant ? 'rgba(255, 200, 100, 0.55)' : 'rgba(200, 40, 30, 0.5)' }} />
      <div className="banner-sweep title-metal text-center" style={{ fontSize: watching ? 'max(34px, 11cqh)' : 'max(40px, 14cqh)', filter: triumphant ? undefined : 'grayscale(0.4) brightness(0.9) drop-shadow(0 4px 0 #2a0a06)' }}>
        {title}
      </div>
      <div className="fade-in" style={{ animationDelay: '0.6s' }}>
        <Ribbon tone={triumphant ? 'bronze' : 'crimson'} style={{ fontSize: cq(13, 2.4) }}>
          {subtitle}
        </Ribbon>
      </div>
    </div>
  );
}

/** Animated number that eases up to `target` (instant when motion is reduced). */
function useCountUp(target: number, delayMs: number, reduced: boolean, durationMs = 1100): number {
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    let frame = 0;
    const start = performance.now() + delayMs;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / durationMs));
      setValue(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delayMs, reduced, durationMs]);
  return reduced ? target : value;
}

function StatTile({ icon, label, value, format, delay, reduced, style }: { icon: ReactNode; label: string; value: number; format?: (n: number) => string; delay: number; reduced: boolean; style?: CSSProperties }) {
  const shown = useCountUp(value, delay, reduced);
  return (
    <div className="stat-tile" style={style}>
      <span className="stat-icon">{icon}</span>
      <div className="min-w-0">
        <div className="uppercase leading-tight tracking-wider text-[var(--ink-muted)]" style={{ fontSize: cq(9, 1.35) }}>{label}</div>
        <div className="count-up font-display font-bold text-[var(--ink)]" style={{ fontSize: cq(14, 2.8) }}>{format ? format(shown) : Math.round(shown).toLocaleString()}</div>
      </div>
    </div>
  );
}

/** Results of a watched AI-vs-AI battle: a side-by-side comparison, no rewards. */
function WatchResults({ state }: { state: GameUiState }) {
  const summary = state.summary!;
  const spec = summary.spectator!;
  const winnerSide = summary.winner;
  const left = factionInfo(state, 'player');
  const right = factionInfo(state, 'ai');
  const winner = winnerSide === 'player' ? left : right;
  const rows: Array<[string, number | string, number | string]> = [
    ['Commander', GAME_CONFIG.difficulties[spec.left].name, GAME_CONFIG.difficulties[spec.right].name],
    ['Final age', GAME_CONFIG.ages[spec.ages[0]]!.label, GAME_CONFIG.ages[spec.ages[1]]!.label],
    ['Enemies defeated', spec.kills[0], spec.kills[1]],
    ['Turret kills', spec.turretKills[0], spec.turretKills[1]],
    ['Fortress damage', spec.fortressDamage[0].toLocaleString(), spec.fortressDamage[1].toLocaleString()],
    ['Echo commands', spec.echoUsed[0], spec.echoUsed[1]],
  ];
  return (
    <div className="results-backdrop won absolute inset-0 z-40 flex items-center justify-center p-[2cqh]">
      <div className="frame rise-in flex max-h-full w-[min(96cqw,120cqh)] flex-col" role="dialog" aria-modal="true" aria-label={`${winner.name} victory`} style={{ fontSize: cq(11, 1.8) }}>
        <Corners size="4cqh" />
        <header className="px-[3.2cqh] pb-[1.4cqh] pt-[2.6cqh] text-center">
          <h2 className="title-metal leading-none" style={{ fontSize: 'max(28px, min(7cqh, 10cqw))' }}>{winner.name} Victory</h2>
          <div className="mt-[0.8cqh] text-[var(--ink-soft)]">A watched battle - {fmtDuration(summary.durationMs)}. No rewards are earned while watching.</div>
        </header>
        <OrnateDivider className="mx-[3cqh]" />
        <div className="scroll-area min-h-0 px-[3.2cqh] py-[2cqh]">
          <table className="watch-table w-full tabular-nums">
            <thead>
              <tr>
                <th />
                <th style={{ color: left.css }}>{left.name}{winnerSide === 'player' && <TrophyIcon className="ml-1 inline text-[var(--gold)]" />}</th>
                <th style={{ color: right.css }}>{right.name}{winnerSide === 'ai' && <TrophyIcon className="ml-1 inline text-[var(--gold)]" />}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, a, b]) => (
                <tr key={label}>
                  <td className="text-[var(--ink-muted)]">{label}</td>
                  <td className="font-display font-bold">{a}</td>
                  <td className="font-display font-bold">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <OrnateDivider className="mx-[3cqh]" />
        <div className="flex flex-wrap items-center justify-end gap-3 px-[3.2cqh] py-[1.8cqh]">
          <button type="button" className="btn btn-ghost" onClick={() => { tap(); gameBridge.dispatch({ type: 'return_to_menu' }); }}><HomeIcon /> Main Menu</button>
          <button type="button" className="btn btn-primary btn-march" autoFocus onClick={() => { AudioEngine.instance.unlock(); gameBridge.dispatch({ type: 'start_spectate' }); }}>
            <EyeIcon /> Watch Again
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResultsScreen({ state }: { state: GameUiState }) {
  if (state.summary?.spectator) {
    return <WatchResults state={state} />;
  }
  return <PlayResults state={state} />;
}

function PlayResults({ state }: { state: GameUiState }) {
  const summary = state.summary;
  const reduced = state.settings.reducedMotion;
  const shardsShown = useCountUp(summary?.rewards.shards ?? 0, 900, reduced);
  const xpShown = useCountUp(summary?.rewards.xp ?? 0, 700, reduced);
  if (!summary) {
    return null;
  }
  const won = summary.winner === 'player';
  const age = GAME_CONFIG.ages[summary.highestAge]!;
  const abilityIds: AbilityId[] = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike'];
  const after = xpIntoLevel(state.progress.xp);
  const leveled = summary.rewards.levelAfter > summary.rewards.levelBefore;
  const toRatio = after.into / Math.max(1, after.needed);
  const fromRatio = leveled ? 0 : Math.max(0, (after.into - summary.rewards.xp) / Math.max(1, after.needed));
  const stats: { icon: ReactNode; label: string; value: number; format?: (n: number) => string }[] = [
    { icon: <HourglassIcon />, label: 'Duration', value: summary.durationMs, format: fmtDuration },
    { icon: <HelmIcon />, label: 'Units deployed', value: summary.unitsDeployed },
    { icon: <SkullIcon />, label: 'Enemies defeated', value: summary.enemiesDefeated },
    { icon: <HelmIcon className="opacity-60" />, label: 'Units lost', value: summary.unitsLost },
    { icon: <FlameIcon />, label: 'Damage dealt', value: summary.damageDealt },
    { icon: <AgeEmblem age="hearth" size="1em" />, label: 'Fortress damage', value: summary.fortressDamage },
    { icon: <AgeEmblem age={age.id} size="1em" />, label: 'Highest age', value: summary.highestAge + 1, format: (n) => ROMAN[Math.max(0, Math.round(n) - 1)] ?? 'I' },
    { icon: <RelicIcon />, label: 'Relic held', value: summary.relicShare * 100, format: (n) => `${Math.round(n)}%` },
  ];
  return (
    <div className={`results-backdrop absolute inset-0 z-40 flex items-center justify-center p-[2cqh] ${won ? 'won' : 'lost'}`}>
      <div className="frame rise-in flex max-h-full w-[min(96cqw,152cqh)] flex-col" role="dialog" aria-modal="true" aria-label={won ? 'Victory' : 'Defeat'} style={{ fontSize: cq(11, 1.8) }}>
        <Corners size="4cqh" />
        <header className="flex items-center gap-[2.4cqh] px-[3.2cqh] pb-[1.6cqh] pt-[2.6cqh]">
          <div className="relative grid shrink-0 place-items-center" style={{ width: 'max(56px, min(12cqh, 18cqw))', height: 'max(56px, min(12cqh, 18cqw))' }}>
            {won && <div className="crest-rays" aria-hidden="true" />}
            <AgeEmblem age={age.id} size="100%" className={won ? 'age-emblem-glow' : 'grayscale-[0.5]'} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="title-metal leading-none" style={{ fontSize: 'max(30px, min(8cqh, 11cqw))', filter: won ? undefined : 'saturate(0.4) brightness(0.85)' }}>{won ? 'Victory' : 'Defeat'}</h2>
            <div className="mt-[0.8cqh] flex flex-wrap items-center gap-x-[1.2cqh] gap-y-1 text-[var(--ink-soft)]">
              <Ribbon tone={won ? 'bronze' : 'crimson'} style={{ fontSize: cq(10, 1.6) }}>{GAME_CONFIG.difficulties[summary.difficulty].name}</Ribbon>
              {summary.challenge && <span className="chip">{CHALLENGES.find((c) => c.id === summary.challenge)?.name}</span>}
              <span>{won ? 'The enemy stronghold lies in ruins.' : 'Regroup, adapt, and return stronger.'}</span>
            </div>
          </div>
        </header>
        <OrnateDivider className="mx-[3cqh]" />
        <div className="scroll-area grid min-h-0 gap-[2cqh] px-[3.2cqh] py-[2cqh] @xl:grid-cols-[1.5fr_1fr]">
          <div className="grid content-start gap-[1.3cqh]">
            <div className="grid grid-cols-2 gap-[1cqh] @3xl:grid-cols-4">
              {stats.map((s, i) => (
                <StatTile key={s.label} {...s} delay={250 + i * 90} reduced={reduced} style={{ animationDelay: `${200 + i * 70}ms` }} />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-[1cqh] @lg:grid-cols-2">
              {[{ label: 'Favourite unit', id: summary.favouriteUnit }, { label: 'Most effective', id: summary.mostEffectiveUnit }].map(({ label, id }) => (
                <div key={label} className="mvp-card" style={{ ['--age' as string]: id ? AGE_THEME[GAME_CONFIG.units[id].age].css : '#c89a4b' }}>
                  <div className="portrait" style={id ? { backgroundImage: `url(${portraitUrl(id)})` } : undefined} />
                  <div className="min-w-0">
                    <div className="engraved-label" style={{ fontSize: cq(9, 1.35) }}>{label}</div>
                    <div className="font-display truncate font-bold" style={{ fontSize: cq(12, 2.2), color: 'var(--age)' }}>{id ? GAME_CONFIG.units[id].name : 'None'}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="frame-inset p-[1.3cqh]">
              <div className="engraved-label" style={{ fontSize: cq(9, 1.35) }}>Echo commands - {summary.echoUsed} cast</div>
              <div className="mt-[0.8cqh] flex flex-wrap gap-[0.8cqh]">
                {abilityIds.map((id) => (
                  <span key={id} className="chip"><AbilityGlyph ability={id} className="text-[var(--echo)]" /> {GAME_CONFIG.echo.abilities[id].name} <b className="text-[var(--ink)]">x{summary.abilitiesUsed[id]}</b></span>
                ))}
              </div>
              {summary.doctrines.length > 0 && (
                <div className="mt-[0.8cqh] text-[var(--ink-soft)]">Doctrines: {summary.doctrines.map((d) => GAME_CONFIG.doctrines[d].name).join(', ')}</div>
              )}
            </div>
            <div className="frame-inset p-[1.3cqh]">
              <div className="engraved-label" style={{ fontSize: cq(9, 1.35) }}>
                Fortifications - {summary.turrets.kills} turret kills, {summary.turrets.damage.toLocaleString()} damage
              </div>
              <div className="mt-[0.8cqh] flex flex-wrap items-center gap-[0.8cqh]">
                {summary.turrets.final.map((t, i) => {
                  const def = t ? GAME_CONFIG.turrets[t.typeId] : undefined;
                  return (
                    <span key={i} className={`result-turret ${def ? '' : 'empty'}`} title={def ? `${def.name} Mk ${['I', 'II', 'III'][t!.level]}` : 'Empty or locked slot'}
                      style={def ? { ['--age' as string]: AGE_THEME[def.age].css } : undefined}>
                      {def ? <TurretPortrait turretId={def.id} role={def.role} size="100%" /> : null}
                      {def && <span className="result-turret-mk">{['I', 'II', 'III'][t!.level]}</span>}
                    </span>
                  );
                })}
                <span className="text-[var(--ink-soft)]">
                  {summary.turrets.built} built - up to {summary.turrets.maxFielded} on the walls
                </span>
              </div>
            </div>
          </div>
          <div className="frame-inset grid content-start gap-[1.3cqh] p-[2cqh]">
            <div className="flex items-center justify-between">
              <Ribbon tone="bronze" style={{ fontSize: cq(10, 1.55) }}>Spoils of War</Ribbon>
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <span className="font-display font-bold">Commander Level {after.level}</span>
                <b className="count-up text-[var(--gold)]">+{Math.round(xpShown)} XP</b>
              </div>
              <div className="meter mt-[0.6cqh] h-[max(8px,1.4cqh)]">
                <div className="fill xp-fill" style={{ ['--from' as string]: `${fromRatio * 100}%`, ['--to' as string]: `${toRatio * 100}%`, width: `${toRatio * 100}%`, background: 'linear-gradient(90deg,#a8722a,#ffd36b)' }} />
              </div>
              <div className="mt-[0.4cqh] text-right text-[var(--ink-muted)]" style={{ fontSize: cq(9, 1.35) }}>{after.into} / {after.needed}</div>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1"><ShardIcon /> Echo Shards</span>
              <b className="count-up text-[#d2bdff]">+{Math.round(shardsShown)}</b>
            </div>
            {leveled && (
              <div className="level-up-banner">
                <StarIcon /> Commander Level {summary.rewards.levelAfter}!
              </div>
            )}
            {summary.rewards.unlocks.map((u) => <div key={u} className="flex items-center gap-1 text-[var(--good)]"><CheckIcon /> {u}</div>)}
            {summary.rewards.achievements.length > 0 && (
              <div className="grid gap-[0.8cqh]">
                {summary.rewards.achievements.map((a, i) => (
                  <div key={a} className="honour" style={{ animationDelay: `${900 + i * 160}ms` }}>
                    <span className="medal"><TrophyIcon /></span>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[var(--gold)]">{ACHIEVEMENTS[a].name}</div>
                      <div className="truncate text-[var(--ink-muted)]" style={{ fontSize: cq(9, 1.4) }}>{ACHIEVEMENTS[a].description}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <OrnateDivider className="mx-[3cqh]" />
        <div className="flex flex-wrap items-center justify-end gap-3 px-[3.2cqh] py-[1.8cqh]">
          <button type="button" className="btn btn-ghost" onClick={() => { tap(); gameBridge.dispatch({ type: 'return_to_menu' }); }}><HomeIcon /> Main Menu</button>
          <button type="button" className="btn btn-primary btn-march" autoFocus onClick={() => { AudioEngine.instance.unlock(); gameBridge.dispatch({ type: 'restart_match' }); }}>
            <RestartIcon /> {won ? 'Battle Again' : 'Retry'}
          </button>
        </div>
      </div>
    </div>
  );
}

const LOADING_TIPS = [
  'Pike Guards brace against cavalry; archers outrange swordsmen.',
  'Hold the relic at the centre of the lane for bonus income and Echo.',
  'Echo Energy rises as you fight. Spend it on decisive moments.',
  'Each age re-forges your fortress, turret and army.',
];

/** Minimum time the splash stays up (so the logo is seen even from a warm cache) and its fade-out. */
const SPLASH_MIN_MS = 1800;
const SPLASH_FADE_MS = 750;
/** The splash plays once per page load; a layout switch (rotating a phone) remounts the screens but must not replay it. */
let splashFinished = false;

export function LoadingScreen({ state }: { state: GameUiState }) {
  const [shownAt] = useState(() => performance.now());
  const [phase, setPhase] = useState<'loading' | 'leaving' | 'gone'>(() => (splashFinished ? 'gone' : 'loading'));
  const ready = state.loading.ready;
  useEffect(() => {
    if (!ready || phase !== 'loading') {
      return;
    }
    const wait = Math.max(0, SPLASH_MIN_MS - (performance.now() - shownAt));
    const leave = window.setTimeout(() => setPhase('leaving'), wait);
    return () => window.clearTimeout(leave);
  }, [ready, phase, shownAt]);
  useEffect(() => {
    if (phase !== 'leaving') {
      return;
    }
    const gone = window.setTimeout(() => {
      splashFinished = true;
      setPhase('gone');
    }, SPLASH_FADE_MS);
    return () => window.clearTimeout(gone);
  }, [phase]);
  if (phase === 'gone') {
    return null;
  }
  const ratio = ready ? 1 : state.loading.loaded / Math.max(1, state.loading.total);
  const pct = Math.round(ratio * 100);
  const logo = assetUrl('assets/ui/art/logo.webp');
  return (
    <div className={`splash-root absolute inset-0 z-50 ${phase === 'leaving' ? 'leaving' : ''}`} role="status" aria-label={ready ? 'Ready' : `Loading ${pct}%`}
      style={{ ['--splash-fade' as string]: `${SPLASH_FADE_MS}ms` }}>
      <div className="splash-art" style={{ backgroundImage: `url(${assetUrl('assets/ui/art/splash.webp')})` }} aria-hidden="true" />
      <div className="splash-shade" aria-hidden="true" />
      <div className="relative flex h-full flex-col items-center justify-between px-6 pb-[6cqh] pt-[5cqh] text-center">
        <div className="splash-logo">
          <img src={logo} alt="Age of War: Echoes" draggable={false} />
          <span className="splash-sheen" aria-hidden="true" style={{ maskImage: `url(${logo})`, WebkitMaskImage: `url(${logo})` }} />
        </div>
        <div className="flex w-full flex-col items-center gap-[1.6cqh]">
          <p className="max-w-[60ch] italic text-[var(--ink-soft)]" style={{ fontSize: cq(11, 1.8), textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
            {ready ? 'The banners are raised.' : LOADING_TIPS[Math.floor(ratio * LOADING_TIPS.length) % LOADING_TIPS.length]}
          </p>
          <div className="w-[min(80vw,46cqw)]">
            <div className="meter h-[max(8px,1.3cqh)]"><div className="fill" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#a8722a,#ffd36b)' }} /></div>
            <div className="mt-[1cqh] flex justify-between text-[var(--ink-muted)]" style={{ fontSize: cq(11, 1.7) }}>
              <span>{ready ? 'Ready' : 'Raising the banners...'}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
