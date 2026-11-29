import { useState } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { CODEX, counterSummary } from '../../game/content/codex';
import { ACHIEVEMENTS, CHALLENGES, PALETTE_UNLOCKS, VARIANT_UNLOCKS, xpIntoLevel } from '../../game/content/progression';
import { AGE_IDS, UNIT_CLASS_LABELS, UNIT_IDS, type AbilityId, type UnitClass, type UnitId } from '../../game/types';
import { AGE_THEME, ECHO_FLAVOUR, FACTION_PALETTES } from '../../game/view/theme';
import type { QualityPreset } from '../../game/view/quality';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { AchievementId, GameUiState, Settings } from '../../state/types';
import { AbilityGlyph, AgeEmblem, CheckIcon, ClassGlyph, EchoIcon, GoldIcon, LockIcon, RelicIcon, ShardIcon, TrophyIcon } from '../icons';
import { portraitUrl } from '../assetUrl';
import { Modal } from './Modal';

const close = () => gameBridge.dispatch({ type: 'set_panel', panel: null });

function fmtDuration(ms: number | null): string {
  if (ms === null) {
    return '-';
  }
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

// ---------------------------------------------------------------------------
// How to play
// ---------------------------------------------------------------------------

export function HowToPlay() {
  const classes: UnitClass[] = ['light', 'heavy', 'ranged', 'cavalry', 'flying', 'siege', 'support', 'magic'];
  const abilities: AbilityId[] = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike'];
  return (
    <Modal title="How to Play" onClose={close} wide>
      <div className="grid gap-[2cqh] text-cq-sm leading-relaxed text-[var(--ink-soft)] md:grid-cols-2">
        <section className="panel p-[2cqh]">
          <h3 className="font-display mb-1 font-bold text-[var(--bronze-hi)]">The goal</h3>
          <p>Two strongholds face each other across a single lane. Recruit warriors, push the front line and destroy the enemy fortress before yours falls.</p>
          <h3 className="font-display mb-1 mt-3 font-bold text-[var(--bronze-hi)]">Gold</h3>
          <p className="flex flex-wrap items-center gap-1">
            <GoldIcon /> Your treasury earns passive income that grows with each age, plus a bounty for every enemy you defeat. Spend it on units, turret upgrades and advancing your civilisation.
          </p>
        </section>
        <section className="panel p-[2cqh]">
          <h3 className="font-display mb-1 font-bold text-[var(--bronze-hi)]">Five ages</h3>
          <div className="flex gap-2 py-1">
            {GAME_CONFIG.ages.map((age) => (
              <div key={age.id} className="flex flex-col items-center text-center" title={age.fullName}>
                <AgeEmblem age={age.id} size="3.2em" />
                <span className="text-cq-xs text-[var(--ink-muted)]">{age.label}</span>
              </div>
            ))}
          </div>
          <p>Advancing unlocks a new roster, a stronger turret and a sturdier fortress. Each age changes your half of the battlefield. Upgrade your turret up to Mk III within an age.</p>
        </section>
        <section className="panel p-[2cqh]">
          <h3 className="font-display mb-1 flex items-center gap-1 font-bold text-[var(--bronze-hi)]"><EchoIcon /> Echo commands</h3>
          <p>Echo Energy builds when you fight on the front line, defeat enemies, endure attacks on your walls, advance ages and hold the relic.</p>
          <ul className="mt-2 grid gap-1">
            {abilities.map((id) => {
              const def = GAME_CONFIG.echo.abilities[id];
              return (
                <li key={id} className="flex items-start gap-2">
                  <AbilityGlyph ability={id} size="1.6em" className="shrink-0 text-[var(--echo)]" />
                  <span><b className="text-[var(--ink)]">{def.name}</b> <span className="kbd">{def.hotkey}</span> ({def.cost} Echo): {def.description}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="panel p-[2cqh]">
          <h3 className="font-display mb-1 flex items-center gap-1 font-bold text-[var(--bronze-hi)]"><RelicIcon /> The relic</h3>
          <p>An ancient relic sits at the centre of the lane. Keep your warriors near it while no enemies are present to capture it. The holder earns extra gold and Echo, and periodically shields its army. A contested relic does not change hands.</p>
          <h3 className="font-display mb-1 mt-3 font-bold text-[var(--bronze-hi)]">Doctrines and late game</h3>
          <p>Reaching the Arcane and Runeforge ages lets you adopt a doctrine: Vanguard, Arcane or Siege. After eight minutes, Siege Fervor makes fortresses ever more vulnerable, so stalemates cannot last.</p>
        </section>
        <section className="panel p-[2cqh] md:col-span-2">
          <h3 className="font-display mb-2 font-bold text-[var(--bronze-hi)]">Counters</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {classes.map((c) => {
              const summary = counterSummary(c);
              return (
                <div key={c} className="rounded-lg border border-[var(--line)] bg-black/30 p-2 text-cq-xs">
                  <div className="font-display flex items-center gap-1 font-bold text-[var(--ink)]"><ClassGlyph unitClass={c} /> {UNIT_CLASS_LABELS[c]}</div>
                  <div className="text-[var(--good)]">Beats: {summary.strongVs.map((s) => UNIT_CLASS_LABELS[s]).join(', ') || '-'}</div>
                  <div className="text-[var(--bad)]">Fears: {summary.weakVs.map((s) => UNIT_CLASS_LABELS[s]).join(', ') || '-'}</div>
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel p-[2cqh] md:col-span-2">
          <h3 className="font-display mb-1 font-bold text-[var(--bronze-hi)]">Controls</h3>
          <div className="grid gap-1 sm:grid-cols-2">
            <p><span className="kbd">1</span>-<span className="kbd">4</span> recruit units - <span className="kbd">E</span> advance age - <span className="kbd">T</span> upgrade turret</p>
            <p><span className="kbd">Q</span> <span className="kbd">W</span> <span className="kbd">R</span> <span className="kbd">F</span> Echo commands - <span className="kbd">Esc</span> pause / cancel targeting</p>
            <p>Touch: tap cards and command buttons; tap the battlefield to aim a Chrono Strike.</p>
            <p>Mobile tip: landscape orientation gives the best view of the battlefield.</p>
          </div>
        </section>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Codex
// ---------------------------------------------------------------------------

export function Codex({ state }: { state: GameUiState }) {
  const discovered = new Set(state.progress.codex.discovered);
  const [selected, setSelected] = useState<UnitId>('militia_swordsman');
  const def = GAME_CONFIG.units[selected];
  const entry = CODEX[selected];
  const known = discovered.has(selected);
  const summary = counterSummary(def.unitClass);
  const theme = AGE_THEME[def.age];
  return (
    <Modal title="Unit Codex" onClose={close} wide>
      <div className="grid gap-[2cqh] md:grid-cols-[1.3fr_1fr]">
        <div className="grid gap-[1.4cqh]">
          {GAME_CONFIG.ages.map((age) => (
            <div key={age.id}>
              <div className="font-display mb-1 flex items-center gap-2 text-cq-sm font-bold" style={{ color: AGE_THEME[age.id].css }}>
                <AgeEmblem age={age.id} size="1.6em" /> {age.fullName}
                <span className="font-sans text-cq-xs font-normal italic text-[var(--ink-muted)]">{age.tagline}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {UNIT_IDS.filter((id) => GAME_CONFIG.units[id].age === age.id).map((id) => {
                  const isKnown = discovered.has(id);
                  return (
                    <button key={id} type="button" aria-pressed={selected === id}
                      className={`relative h-[11cqh] w-[11cqh] overflow-hidden rounded-lg border bg-black/40 ${selected === id ? 'border-[var(--bronze-hi)] ring-2 ring-[var(--bronze)]' : 'border-[var(--line)]'}`}
                      onClick={() => { AudioEngine.instance.ui('click'); setSelected(id); }}
                      aria-label={isKnown ? GAME_CONFIG.units[id].name : 'Undiscovered unit'}>
                      <div className="absolute inset-0 bg-cover" style={{ backgroundImage: `url(${portraitUrl(id)})`, backgroundSize: '125% auto', backgroundPosition: '50% 15%', filter: isKnown ? 'none' : 'brightness(0) opacity(0.55)' }} />
                      {!isKnown && <LockIcon className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--ink-muted)]" size="1.6em" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="panel flex flex-col gap-2 p-[2cqh]">
          <div className="relative h-[26cqh] overflow-hidden rounded-lg border border-[var(--line)]" style={{ background: `radial-gradient(circle at 50% 30%, ${theme.css}55, #0b0e14 70%)` }}>
            <div className="absolute inset-0 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url(${portraitUrl(selected)})`, filter: known ? 'none' : 'brightness(0) opacity(0.6)' }} />
          </div>
          <div className="font-display text-cq-lg font-bold" style={{ color: theme.css }}>{known ? def.name : 'Unknown Warrior'}</div>
          {known ? (
            <>
              <div className="text-cq-xs italic text-[var(--ink-muted)]">{entry.title}</div>
              <div className="flex flex-wrap gap-1 text-cq-xs">
                <span className="chip"><ClassGlyph unitClass={def.unitClass} /> {UNIT_CLASS_LABELS[def.unitClass]}</span>
                <span className="chip"><GoldIcon /> {def.cost || 'Deployed'}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center text-cq-xs tabular-nums">
                <div className="rounded bg-black/30 p-1">HP<br /><b>{def.maxHp}</b></div>
                <div className="rounded bg-black/30 p-1">DPS<br /><b>{Math.round((def.damage * 1000) / def.attackIntervalMs)}</b></div>
                <div className="rounded bg-black/30 p-1">Range<br /><b>{def.attackRange}</b></div>
                <div className="rounded bg-black/30 p-1">Speed<br /><b>{def.moveSpeed}</b></div>
              </div>
              <p className="text-cq-sm text-[var(--ink)]">{entry.ability}</p>
              <p className="text-cq-xs text-[var(--good)]">Strong vs: {summary.strongVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ') || '-'}</p>
              <p className="text-cq-xs text-[var(--bad)]">Weak vs: {summary.weakVs.map((c) => UNIT_CLASS_LABELS[c]).join(', ') || '-'}</p>
              <p className="text-cq-sm italic leading-relaxed text-[var(--ink-soft)]">"{entry.lore}"</p>
              <p className="text-cq-xs text-[var(--echo)]">Tactics: {entry.tip}</p>
            </>
          ) : (
            <p className="text-cq-sm text-[var(--ink-muted)]">Face or field this unit in battle to reveal its Codex entry.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[9em_1fr_3em] items-center gap-3 text-cq-sm">
      <span>{label}</span>
      <input type="range" min={0} max={100} value={Math.round(value * 100)} className="slider" style={{ ['--value' as string]: `${Math.round(value * 100)}%` }}
        onChange={(event) => onChange(Number(event.currentTarget.value) / 100)} />
      <span className="tabular-nums text-right text-[var(--ink-muted)]">{Math.round(value * 100)}%</span>
    </label>
  );
}

function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-cq-sm">
      <span>
        {label}
        {hint && <span className="block text-cq-xs text-[var(--ink-muted)]">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={value} aria-label={label} className="toggle shrink-0" onClick={() => { AudioEngine.instance.ui('click'); onChange(!value); }} />
    </div>
  );
}

export function SettingsPanel({ state, onClose = close }: { state: GameUiState; onClose?: () => void }) {
  const s = state.settings;
  const update = (patch: Partial<Settings>) => {
    AudioEngine.instance.unlock();
    gameBridge.dispatch({ type: 'update_settings', patch });
  };
  const qualities: Array<[QualityPreset, string]> = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="grid gap-[2.2cqh]">
        <section className="grid gap-3">
          <h3 className="font-display font-bold text-[var(--bronze-hi)]">Audio</h3>
          <Toggle label="Mute all sound" value={s.masterMuted} onChange={(v) => update({ masterMuted: v })} />
          <Slider label="Music" value={s.musicVolume} onChange={(v) => update({ musicVolume: v })} />
          <Slider label="Sound effects" value={s.sfxVolume} onChange={(v) => update({ sfxVolume: v })} />
          <div className="grid gap-1.5">
            <span className="text-cq-sm text-[var(--ink-soft)]">Soundtrack</span>
            <div className="segmented grid-cols-2" role="group" aria-label="Soundtrack">
              <button type="button" aria-pressed={s.soundtrack === 'echoes'} onClick={() => update({ soundtrack: 'echoes' })}>Echoes Score</button>
              <button type="button" aria-pressed={s.soundtrack === 'waterflame'} onClick={() => update({ soundtrack: 'waterflame' })}>Glorious Morning</button>
            </div>
            <p className="text-cq-xs text-[var(--ink-muted)]">
              {s.soundtrack === 'echoes'
                ? 'An original, high-energy electronic score with a theme for every age that builds with the battle.'
                : '"Glorious Morning" by Waterflame, used under licence. One track loops through every age.'}
            </p>
          </div>
        </section>
        <div className="divider" />
        <section className="grid gap-3">
          <h3 className="font-display font-bold text-[var(--bronze-hi)]">Graphics</h3>
          <div className="segmented grid-cols-3" role="group" aria-label="Graphics quality">
            {qualities.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={s.quality === id} onClick={() => update({ quality: id })}>{label}</button>
            ))}
          </div>
          <p className="text-cq-xs text-[var(--ink-muted)]">Quality changes resolution, particle density and ambient effects. Gameplay is identical on every preset.</p>
        </section>
        <div className="divider" />
        <section className="grid gap-3">
          <h3 className="font-display font-bold text-[var(--bronze-hi)]">Accessibility</h3>
          <Toggle label="Reduced motion" hint="Disables camera sweeps and UI animation; softens screen shake." value={s.reducedMotion} onChange={(v) => update({ reducedMotion: v })} />
          <Slider label="Camera shake" value={s.cameraShake} onChange={(v) => update({ cameraShake: v })} />
          <Toggle label="Larger interface text" value={s.largeText} onChange={(v) => update({ largeText: v })} />
          <Toggle label="Show keyboard shortcuts" value={s.showHotkeys} onChange={(v) => update({ showHotkeys: v })} />
          <p className="text-cq-xs text-[var(--ink-muted)]">Factions are always distinguishable without colour: your units face right and carry a shield-shaped pip; enemies face left with a spiked pip.</p>
        </section>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

export function ProgressPanel({ state }: { state: GameUiState }) {
  const p = state.progress;
  const level = xpIntoLevel(p.xp);
  return (
    <Modal title="Chronicle" onClose={close} wide>
      <div className="grid gap-[2cqh] md:grid-cols-3">
        <section className="panel p-[2cqh] md:col-span-1">
          <div className="font-display text-cq-lg font-bold text-[var(--bronze-hi)]">Commander Level {level.level}</div>
          <div className="meter mt-2 h-3"><div className="fill" style={{ width: `${(level.into / level.needed) * 100}%`, background: 'linear-gradient(90deg,#a8722a,#ffd36b)' }} /></div>
          <div className="mt-1 text-cq-xs text-[var(--ink-muted)]">{level.into} / {level.needed} XP</div>
          <div className="mt-3 flex items-center gap-2 text-cq-md"><ShardIcon /> <b>{p.shards}</b> Echo Shards</div>
          <div className="mt-3 grid gap-1 text-cq-sm">
            <div>Battles: <b>{p.stats.matches}</b> ({p.stats.wins} won / {p.stats.losses} lost)</div>
            <div>Enemies defeated: <b>{p.stats.totalKills}</b></div>
            <div>Fastest victory: <b>{fmtDuration(p.stats.fastestWinMs)}</b></div>
            <div>Longest battle: <b>{fmtDuration(p.stats.longestMatchMs || null)}</b></div>
            <div>Highest age: <b>{GAME_CONFIG.ages[p.highestAgeReached]!.fullName}</b></div>
            <div>Hardest foe beaten: <b>{p.stats.highestDifficultyWon ? GAME_CONFIG.difficulties[p.stats.highestDifficultyWon].name : '-'}</b></div>
            <div>Codex: <b>{p.codex.discovered.length} / {UNIT_IDS.length}</b> units</div>
          </div>
        </section>
        <section className="panel p-[2cqh] md:col-span-2">
          <h3 className="font-display mb-2 font-bold text-[var(--bronze-hi)]">Achievements</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(ACHIEVEMENTS) as AchievementId[]).map((id) => {
              const earned = p.achievements[id];
              return (
                <div key={id} className={`flex items-start gap-2 rounded-lg border p-2 text-cq-xs ${earned ? 'border-[var(--bronze)] bg-[rgba(200,154,75,0.12)]' : 'border-[var(--line)] bg-black/30 opacity-70'}`}>
                  {earned ? <TrophyIcon className="shrink-0 text-[var(--gold)]" size="1.6em" /> : <LockIcon className="shrink-0 text-[var(--ink-muted)]" size="1.6em" />}
                  <div>
                    <div className="font-display font-bold text-[var(--ink)]">{ACHIEVEMENTS[id].name}</div>
                    <div className="text-[var(--ink-muted)]">{ACHIEVEMENTS[id].description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel p-[2cqh] md:col-span-2">
          <h3 className="font-display mb-2 font-bold text-[var(--bronze-hi)]">Banners & battlefields</h3>
          <p className="mb-2 text-cq-xs text-[var(--ink-muted)]">Cosmetic only. Unlocked by commander level, or early with Echo Shards.</p>
          <div className="flex flex-wrap gap-2">
            {PALETTE_UNLOCKS.map((entry) => {
              const owned = p.cosmetics.unlockedPalettes.includes(entry.id);
              const free = p.level >= entry.level;
              const active = p.cosmetics.palette === entry.id;
              const palette = FACTION_PALETTES[entry.id];
              return (
                <button key={entry.id} type="button" className={`btn ${active ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => gameBridge.dispatch(owned ? { type: 'set_palette', palette: entry.id } : { type: 'unlock_cosmetic', kind: 'palette', id: entry.id })}>
                  <span className="inline-block h-4 w-4 rounded-sm border border-white/50" style={{ background: palette.css }} />
                  <span className="text-cq-xs">{palette.name}</span>
                  {!owned && <span className="flex items-center gap-0.5 text-cq-xs">{free ? 'Claim' : <><ShardIcon />{entry.shards}</>}</span>}
                  {active && <CheckIcon />}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {VARIANT_UNLOCKS.map((entry) => {
              const owned = p.cosmetics.unlockedVariants.includes(entry.id);
              const free = p.level >= entry.level;
              const active = p.cosmetics.variant === entry.id;
              return (
                <button key={entry.id} type="button" className={`btn ${active ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => gameBridge.dispatch(owned ? { type: 'set_variant', variant: entry.id } : { type: 'unlock_cosmetic', kind: 'variant', id: entry.id })}>
                  <span className="text-cq-xs">{entry.name}</span>
                  {!owned && <span className="flex items-center gap-0.5 text-cq-xs">{free ? 'Claim' : <><ShardIcon />{entry.shards}</>}</span>}
                  {active && <CheckIcon />}
                </button>
              );
            })}
          </div>
        </section>
        <section className="panel p-[2cqh]">
          <h3 className="font-display mb-2 font-bold text-[var(--bronze-hi)]">Recent battles</h3>
          {p.history.length === 0 && <p className="text-cq-xs text-[var(--ink-muted)]">No battles recorded yet.</p>}
          <ul className="grid gap-1 text-cq-xs">
            {p.history.slice(0, 8).map((h) => (
              <li key={h.at} className="flex justify-between gap-2 rounded bg-black/30 px-2 py-1">
                <span style={{ color: h.winner === 'player' ? 'var(--good)' : 'var(--bad)' }}>{h.winner === 'player' ? 'Victory' : 'Defeat'}</span>
                <span className="text-[var(--ink-muted)]">{GAME_CONFIG.difficulties[h.difficulty].name}{h.challenge ? ` - ${CHALLENGES.find((c) => c.id === h.challenge)?.name}` : ''}</span>
                <span className="tabular-nums">{fmtDuration(h.durationMs)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}

export function EchoFlavourList({ ageIndex }: { ageIndex: number }) {
  const age = AGE_IDS[ageIndex]!;
  return (
    <div className="flex gap-2 text-cq-xs">
      {(['rally', 'aegis', 'ancestral_echo', 'chrono_strike'] as AbilityId[]).map((id) => (
        <span key={id} className="chip"><AbilityGlyph ability={id} /> {ECHO_FLAVOUR[age][id]}</span>
      ))}
    </div>
  );
}
