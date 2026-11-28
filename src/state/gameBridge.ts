import { ACHIEVEMENTS, PALETTE_UNLOCKS, VARIANT_UNLOCKS, computeRewards, isChallengeUnlocked, levelFromXp, levelUnlocksBetween } from '../game/content/progression';
import { DIFFICULTY_IDS, UNIT_IDS, type DoctrineId, type UnitId } from '../game/types';
import { loadProgress, loadSettings, saveProgress, saveSettings } from './localPersistence';
import type { AchievementId, BattleHud, GameCommand, GameUiState, MatchSummary, ProgressState, Settings, ToastMessage } from './types';

type Listener = () => void;
const MAX_DEBUG_LOG_LINES = 120;
const MAX_TOASTS = 4;

export interface MatchFacts {
  summary: Omit<MatchSummary, 'rewards'>;
  encountered: UnitId[];
  usedLastStand: boolean;
  fortressHpRatio: number;
}

function createInitialState(): GameUiState {
  const progress = loadProgress();
  return {
    mode: 'menu',
    panel: null,
    paused: false,
    settings: loadSettings(),
    progress,
    difficulty: progress.selectedDifficulty,
    challenge: null,
    hud: null,
    summary: null,
    toasts: [],
    targeting: null,
    debugAiVsAi: false,
    debugLogs: [],
    loading: { loaded: 0, total: 1, ready: false },
    cinematic: 'none',
  };
}

/**
 * The single source of truth shared by React (UI) and Phaser (game).
 * React dispatches commands; commands that affect the battle are queued and
 * drained by the BattleScene on its next update.
 */
export class GameBridge {
  private state: GameUiState;

  private readonly listeners = new Set<Listener>();

  private commandQueue: GameCommand[] = [];

  private nextToastId = 1;

  public constructor() {
    this.state = createInitialState();
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getState(): GameUiState {
    return this.state;
  }

  public dispatch(command: GameCommand): void {
    switch (command.type) {
      case 'set_panel':
        this.patch({ panel: command.panel });
        return;
      case 'update_settings': {
        const settings: Settings = { ...this.state.settings, ...command.patch };
        saveSettings(settings);
        this.patch({ settings });
        return;
      }
      case 'set_difficulty': {
        const progress = { ...this.state.progress, selectedDifficulty: command.difficulty };
        this.setProgress(progress);
        this.patch({ difficulty: command.difficulty });
        return;
      }
      case 'set_challenge':
        if (command.challenge && !isChallengeUnlocked(this.state.progress, command.challenge)) {
          return;
        }
        this.patch({ challenge: command.challenge });
        return;
      case 'set_palette': {
        if (!this.state.progress.cosmetics.unlockedPalettes.includes(command.palette)) {
          return;
        }
        this.setProgress({ ...this.state.progress, cosmetics: { ...this.state.progress.cosmetics, palette: command.palette } });
        return;
      }
      case 'set_variant': {
        if (!this.state.progress.cosmetics.unlockedVariants.includes(command.variant)) {
          return;
        }
        this.setProgress({ ...this.state.progress, cosmetics: { ...this.state.progress.cosmetics, variant: command.variant } });
        return;
      }
      case 'unlock_cosmetic':
        this.unlockCosmetic(command.kind, command.id);
        return;
      case 'set_debug_ai_vs_ai':
        if (import.meta.env.DEV) {
          this.patch({ debugAiVsAi: command.value });
        }
        return;
      case 'begin_targeting':
        if (this.state.mode === 'playing' && !this.state.paused) {
          this.patch({ targeting: command.ability });
        }
        return;
      case 'cancel_targeting':
        this.patch({ targeting: null });
        return;
      case 'toggle_pause':
        if (this.state.mode !== 'playing' || this.state.cinematic !== 'none') {
          return;
        }
        this.patch({ paused: !this.state.paused, targeting: null });
        return;
      case 'set_paused':
        if (this.state.mode !== 'playing') {
          return;
        }
        this.patch({ paused: command.value, targeting: null });
        return;
      case 'start_match':
      case 'restart_match':
        this.commandQueue.push(command);
        this.patch({ mode: 'playing', paused: false, summary: null, panel: null, toasts: [], debugLogs: [], targeting: null, cinematic: 'none', hud: null });
        return;
      case 'return_to_menu':
        this.commandQueue.push(command);
        this.patch({ mode: 'menu', paused: false, summary: null, panel: null, toasts: [], targeting: null, cinematic: 'none', hud: null });
        return;
      case 'cast_ability':
        if (this.state.mode !== 'playing' || this.state.paused) {
          return;
        }
        this.commandQueue.push(command);
        if (this.state.targeting) {
          this.patch({ targeting: null });
        }
        return;
      case 'queue_unit':
      case 'advance_age':
      case 'upgrade_turret':
      case 'choose_doctrine':
        if (this.state.mode !== 'playing' || this.state.paused) {
          return;
        }
        this.commandQueue.push(command);
        return;
      default: {
        const exhaustive: never = command;
        throw new Error(`Unhandled command ${String(exhaustive)}`);
      }
    }
  }

  public drainCommands(): GameCommand[] {
    if (this.commandQueue.length === 0) {
      return [];
    }
    const commands = this.commandQueue;
    this.commandQueue = [];
    return commands;
  }

  public setHud(hud: BattleHud | null): void {
    this.patch({ hud });
  }

  public setLoading(loaded: number, total: number, ready: boolean): void {
    this.patch({ loading: { loaded, total, ready } });
  }

  public setPausedFromGame(paused: boolean): void {
    if (this.state.mode === 'playing' && this.state.paused !== paused) {
      this.patch({ paused, targeting: null });
    }
  }

  public setCinematic(cinematic: GameUiState['cinematic']): void {
    this.patch({ cinematic, targeting: null });
  }

  public toast(text: string, tone: ToastMessage['tone'] = 'info'): void {
    const toasts = [...this.state.toasts, { id: this.nextToastId++, text, tone }].slice(-MAX_TOASTS);
    this.patch({ toasts });
  }

  public dismissToast(id: number): void {
    this.patch({ toasts: this.state.toasts.filter((t) => t.id !== id) });
  }

  public pushDebugLog(message: string): void {
    if (!import.meta.env.DEV || !message.trim()) {
      return;
    }
    const logs = [...this.state.debugLogs, message];
    if (logs.length > MAX_DEBUG_LOG_LINES) {
      logs.splice(0, logs.length - MAX_DEBUG_LOG_LINES);
    }
    this.patch({ debugLogs: logs });
  }

  /** Called by the battle scene when the fortress-collapse cinematic has finished. */
  public finishMatch(facts: MatchFacts): void {
    const { summary } = facts;
    const before = this.state.progress;
    const rewards = computeRewards(summary);
    const won = summary.winner === 'player';
    const progress: ProgressState = structuredClone(before);
    progress.xp += rewards.xp;
    progress.level = levelFromXp(progress.xp);
    progress.shards += rewards.shards;
    progress.highestAgeReached = Math.max(progress.highestAgeReached, summary.highestAge);
    progress.stats.matches += 1;
    progress.stats.wins += won ? 1 : 0;
    progress.stats.losses += won ? 0 : 1;
    progress.stats.totalKills += summary.enemiesDefeated;
    progress.stats.totalPlayTimeMs += summary.durationMs;
    progress.stats.longestMatchMs = Math.max(progress.stats.longestMatchMs, summary.durationMs);
    if (won) {
      progress.stats.fastestWinMs = progress.stats.fastestWinMs === null ? summary.durationMs : Math.min(progress.stats.fastestWinMs, summary.durationMs);
      const rank = (d: string | null) => (d ? DIFFICULTY_IDS.indexOf(d as never) : -1);
      if (rank(summary.difficulty) > rank(progress.stats.highestDifficultyWon)) {
        progress.stats.highestDifficultyWon = summary.difficulty;
      }
      if (summary.challenge && !progress.challengesCompleted.includes(summary.challenge)) {
        progress.challengesCompleted.push(summary.challenge);
      }
    }
    for (const id of facts.encountered) {
      if (!progress.codex.encountered.includes(id)) {
        progress.codex.encountered.push(id);
      }
      if (!progress.codex.discovered.includes(id)) {
        progress.codex.discovered.push(id);
      }
    }
    for (const doctrine of summary.doctrines) {
      if (!progress.doctrinesUsed.includes(doctrine as DoctrineId)) {
        progress.doctrinesUsed.push(doctrine as DoctrineId);
      }
    }
    progress.history = [
      {
        at: Date.now(),
        winner: summary.winner,
        difficulty: summary.difficulty,
        challenge: summary.challenge,
        durationMs: summary.durationMs,
        highestAge: summary.highestAge,
        kills: summary.enemiesDefeated,
      },
      ...progress.history,
    ].slice(0, 15);

    const earned: AchievementId[] = [];
    const award = (id: AchievementId, condition: boolean) => {
      if (condition && !progress.achievements[id]) {
        progress.achievements[id] = Date.now();
        earned.push(id);
      }
    };
    const echoUsed = summary.echoUsed;
    award('first_victory', won);
    award('ascendant', summary.highestAge >= 4);
    award('relic_keeper', won && summary.relicShare >= 0.5);
    award('echo_maestro', echoUsed >= 10);
    award('untouched', won && facts.fortressHpRatio >= 0.8);
    award('veteran_victor', won && (summary.difficulty === 'veteran' || summary.difficulty === 'nightmare'));
    award('nightmare_slayer', won && summary.difficulty === 'nightmare');
    award('codex_scholar', UNIT_IDS.every((id) => progress.codex.discovered.includes(id)));
    award('comeback', won && facts.usedLastStand);
    award('swift_conquest', won && summary.durationMs < 7 * 60 * 1000);
    award('doctrinaire', ['vanguard', 'arcane', 'siege'].every((d) => progress.doctrinesUsed.includes(d as DoctrineId)));
    award('challenger', won && summary.challenge !== null);

    const fullSummary: MatchSummary = {
      ...summary,
      rewards: {
        xp: rewards.xp,
        shards: rewards.shards,
        levelBefore: before.level,
        levelAfter: progress.level,
        unlocks: levelUnlocksBetween(before.level, progress.level),
        achievements: earned,
      },
    };
    this.setProgress(progress);
    this.patch({ mode: 'ended', summary: fullSummary, paused: false, targeting: null, cinematic: 'none' });
    for (const id of earned) {
      this.toast(`Achievement unlocked: ${ACHIEVEMENTS[id].name}`, 'good');
    }
  }

  private unlockCosmetic(kind: 'palette' | 'variant', id: string): void {
    const progress = structuredClone(this.state.progress);
    if (kind === 'palette') {
      const entry = PALETTE_UNLOCKS.find((p) => p.id === id);
      if (!entry || progress.cosmetics.unlockedPalettes.includes(entry.id)) {
        return;
      }
      if (progress.level < entry.level && progress.shards < entry.shards) {
        this.toast('Not enough shards for that banner.', 'warn');
        return;
      }
      if (progress.level < entry.level) {
        progress.shards -= entry.shards;
      }
      progress.cosmetics.unlockedPalettes.push(entry.id);
      progress.cosmetics.palette = entry.id;
    } else {
      const entry = VARIANT_UNLOCKS.find((v) => v.id === id);
      if (!entry || progress.cosmetics.unlockedVariants.includes(entry.id)) {
        return;
      }
      if (progress.level < entry.level && progress.shards < entry.shards) {
        this.toast('Not enough shards for that battlefield.', 'warn');
        return;
      }
      if (progress.level < entry.level) {
        progress.shards -= entry.shards;
      }
      progress.cosmetics.unlockedVariants.push(entry.id);
      progress.cosmetics.variant = entry.id;
    }
    this.setProgress(progress);
  }

  private setProgress(progress: ProgressState): void {
    saveProgress(progress);
    this.patch({ progress });
  }

  private patch(patch: Partial<GameUiState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const gameBridge = new GameBridge();

// Test hook for automated browser QA (dev builds, or any build opened with ?qa in the URL).
if (typeof window !== 'undefined' && (import.meta.env.DEV || window.location.search.includes('qa'))) {
  (window as unknown as { __aowBridge?: GameBridge }).__aowBridge = gameBridge;
}
