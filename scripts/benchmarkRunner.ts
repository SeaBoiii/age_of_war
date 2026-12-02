/**
 * Headless AI-vs-AI benchmark.
 *
 * Runs complete matches of the real `MatchSim` (the same simulation the game
 * renders) with an `AiController` on each side, then reports outcome balance,
 * pacing and economy metrics against the design targets.
 *
 *   npm run benchmark                         # default mirror benchmark
 *   npm run benchmark:quick                   # fast smoke run
 *   npm run benchmark -- --suite              # difficulty ladder validation
 *   npm run benchmark -- --matches 200 --player-difficulty veteran --ai-difficulty normal --json --out out.json
 */
import process from 'node:process';
import { writeFileSync } from 'node:fs';
import { GAME_CONFIG } from '../src/game/config/resolveConfig';
import { MatchSim } from '../src/game/sim/MatchSim';
import { AiController, type AiPersonality } from '../src/game/sim/ai/AiController';
import { DIFFICULTY_IDS, type DifficultyId, type Side } from '../src/game/types';

type Winner = Side | 'draw';

interface Options {
  matches: number;
  seed: number;
  durationSec: number;
  stepMs: number;
  startAge: number;
  playerDifficulty: DifficultyId;
  aiDifficulty: DifficultyId;
  suite: boolean;
  json: boolean;
  outPath: string | null;
  verbose: boolean;
}

interface MatchResult {
  winner: Winner;
  timedOut: boolean;
  durationSec: number;
  firstCombatSec: number | null;
  playerAge: number;
  aiAge: number;
  ageTimesSec: { player: number[]; ai: number[] };
  playerHpRatio: number;
  aiHpRatio: number;
  kills: { player: number; ai: number };
  deployed: { player: number; ai: number };
  abilities: { player: number; ai: number };
  relicShare: { player: number; ai: number };
  goldEarned: { player: number; ai: number };
  peakUnits: number;
  leadChanges: number;
  lastStands: number;
  turrets: { built: number; upgrades: number; slots: number; sold: number; killShare: number; final: number };
}

const PERSONALITY: Partial<AiPersonality> = {};

function parseArgs(argv: string[]): Options {
  const options: Options = {
    matches: 60,
    seed: 12345,
    durationSec: 2400,
    stepMs: 1000 / 30,
    startAge: 1,
    playerDifficulty: 'normal',
    aiDifficulty: 'normal',
    suite: false,
    json: false,
    outPath: null,
    verbose: false,
  };
  const readDifficulty = (value: string | undefined, fallback: DifficultyId): DifficultyId =>
    value && (DIFFICULTY_IDS as string[]).includes(value) ? (value as DifficultyId) : fallback;

  for (let index = 0; index < argv.length; index += 1) {
    const [key, inline] = argv[index]!.split('=');
    const next = () => {
      if (inline !== undefined) {
        return inline;
      }
      index += 1;
      return argv[index];
    };
    switch (key) {
      case '--matches':
        options.matches = Math.max(1, Number(next()) || options.matches);
        break;
      case '--seed':
        options.seed = Number(next()) || options.seed;
        break;
      case '--duration-sec':
        options.durationSec = Math.max(60, Number(next()) || options.durationSec);
        break;
      case '--step-ms':
        options.stepMs = Math.max(8, Number(next()) || options.stepMs);
        break;
      case '--start-age':
        options.startAge = Math.max(1, Math.min(GAME_CONFIG.ages.length, Number(next()) || 1));
        break;
      case '--difficulty': {
        const value = readDifficulty(next(), 'normal');
        options.playerDifficulty = value;
        options.aiDifficulty = value;
        break;
      }
      case '--player-difficulty':
        options.playerDifficulty = readDifficulty(next(), options.playerDifficulty);
        break;
      case '--ai-difficulty':
        options.aiDifficulty = readDifficulty(next(), options.aiDifficulty);
        break;
      case '--suite':
        options.suite = true;
        break;
      case '--json':
        options.json = true;
        break;
      case '--out':
        options.outPath = next() ?? null;
        break;
      case '--verbose':
        options.verbose = true;
        break;
      case '--help':
      case '-h':
        console.log('Options: --matches N --seed N --duration-sec N --step-ms N --start-age 1-5 --difficulty D --player-difficulty D --ai-difficulty D --suite --json --out PATH --verbose');
        process.exit(0);
        break;
      default:
        if (key?.startsWith('--')) {
          throw new Error(`Unknown option ${key}`);
        }
    }
  }
  return options;
}

function runMatch(options: Options, seed: number, playerDifficulty: DifficultyId, aiDifficulty: DifficultyId): MatchResult {
  // The 'difficulty' option sets the AI side's income modifier; the player side
  // keeps neutral income unless its own difficulty documents a bonus/handicap.
  const sim = new MatchSim({
    seed,
    difficulty: aiDifficulty,
    startAgeIndex: options.startAge - 1,
    challenge: {
      id: 'benchmark',
      playerIncomeMult: GAME_CONFIG.difficulties[playerDifficulty].incomeMultiplier,
    },
    // Both sides are computer-controlled, so both get the AI's age catch-up.
    catchUpSides: ['player', 'ai'],
  });
  const controllers = {
    player: new AiController(sim, 'player', GAME_CONFIG.difficulties[playerDifficulty], PERSONALITY, seed * 7 + 1),
    ai: new AiController(sim, 'ai', GAME_CONFIG.difficulties[aiDifficulty], PERSONALITY, seed * 13 + 5),
  };

  const maxMs = options.durationSec * 1000;
  let peakUnits = 0;
  let leadChanges = 0;
  let lastLeader = 0;
  let sampleMs = 0;

  while (!sim.finished && sim.timeMs < maxMs) {
    controllers.player.update(options.stepMs);
    controllers.ai.update(options.stepMs);
    sim.step(options.stepMs);
    sim.drainEvents();
    peakUnits = Math.max(peakUnits, sim.units.length);
    sampleMs += options.stepMs;
    if (sampleMs >= 2000) {
      sampleMs = 0;
      const lane = sim.getLaneAdvantage('player');
      const leader = lane > 150 ? 1 : lane < -150 ? -1 : 0;
      if (leader !== 0 && leader !== lastLeader) {
        if (lastLeader !== 0) {
          leadChanges += 1;
        }
        lastLeader = leader;
      }
    }
  }

  const playerHpRatio = sim.bases.player.hp / sim.bases.player.maxHp;
  const aiHpRatio = sim.bases.ai.hp / sim.bases.ai.maxHp;
  let winner: Winner = sim.winner ?? 'draw';
  const timedOut = sim.winner === null;
  if (timedOut && Math.abs(playerHpRatio - aiHpRatio) > 0.05) {
    winner = playerHpRatio > aiHpRatio ? 'player' : 'ai';
  }
  const total = Math.max(1, sim.timeMs);
  const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);

  return {
    winner,
    timedOut,
    durationSec: sim.timeMs / 1000,
    firstCombatSec: sim.firstCombatAtMs !== null ? sim.firstCombatAtMs / 1000 : null,
    playerAge: sim.sides.player.ageIndex,
    aiAge: sim.sides.ai.ageIndex,
    ageTimesSec: {
      player: sim.sides.player.stats.ageReachedAtMs.map((ms) => ms / 1000),
      ai: sim.sides.ai.stats.ageReachedAtMs.map((ms) => ms / 1000),
    },
    playerHpRatio,
    aiHpRatio,
    kills: { player: sim.sides.player.stats.kills, ai: sim.sides.ai.stats.kills },
    deployed: { player: sim.sides.player.stats.unitsDeployed, ai: sim.sides.ai.stats.unitsDeployed },
    abilities: { player: sum(sim.sides.player.stats.abilitiesUsed), ai: sum(sim.sides.ai.stats.abilitiesUsed) },
    relicShare: { player: sim.sides.player.stats.relicHeldMs / total, ai: sim.sides.ai.stats.relicHeldMs / total },
    goldEarned: { player: sim.sides.player.stats.goldEarned, ai: sim.sides.ai.stats.goldEarned },
    peakUnits,
    leadChanges,
    lastStands: sim.sides.player.stats.lastStands + sim.sides.ai.stats.lastStands,
    turrets: (() => {
      const sides = [sim.sides.player.stats, sim.sides.ai.stats];
      const kills = sides.reduce((a, st) => a + st.kills, 0);
      return {
        built: sides.reduce((a, st) => a + st.turretsBuilt, 0) / 2,
        upgrades: sides.reduce((a, st) => a + st.turretUpgrades, 0) / 2,
        slots: sides.reduce((a, st) => a + st.slotsUnlocked, 0) / 2,
        sold: sides.reduce((a, st) => a + st.turretsSold, 0) / 2,
        killShare: kills > 0 ? sides.reduce((a, st) => a + st.turretKills, 0) / kills : 0,
        final: (sim.getTurretCount('player') + sim.getTurretCount('ai')) / 2,
      };
    })(),
  };
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))]!;
}

function aggregate(results: MatchResult[]) {
  const n = Math.max(1, results.length);
  const durations = results.map((r) => r.durationSec);
  const firstCombat = results.map((r) => r.firstCombatSec).filter((v): v is number => v !== null);
  const ageTimes = (side: 'player' | 'ai', age: number) =>
    results.map((r) => r.ageTimesSec[side][age]).filter((v): v is number => typeof v === 'number' && v > 0);
  return {
    matches: results.length,
    playerWinRate: results.filter((r) => r.winner === 'player').length / n,
    aiWinRate: results.filter((r) => r.winner === 'ai').length / n,
    drawRate: results.filter((r) => r.winner === 'draw').length / n,
    timeoutRate: results.filter((r) => r.timedOut).length / n,
    durationSec: { mean: mean(durations), p10: percentile(durations, 0.1), p50: percentile(durations, 0.5), p90: percentile(durations, 0.9) },
    firstCombatSec: { mean: mean(firstCombat), p90: percentile(firstCombat, 0.9) },
    finalAge: { player: mean(results.map((r) => r.playerAge + 1)), ai: mean(results.map((r) => r.aiAge + 1)) },
    astral: {
      player: results.filter((r) => r.playerAge >= 4).length / n,
      ai: results.filter((r) => r.aiAge >= 4).length / n,
      both: results.filter((r) => r.playerAge >= 4 && r.aiAge >= 4).length / n,
    },
    meanAgeReachedSec: [1, 2, 3, 4].map((age) => ({
      age: age + 1,
      player: mean(ageTimes('player', age)),
      ai: mean(ageTimes('ai', age)),
      reachedRate: (ageTimes('player', age).length + ageTimes('ai', age).length) / (2 * n),
    })),
    kills: { player: mean(results.map((r) => r.kills.player)), ai: mean(results.map((r) => r.kills.ai)) },
    deployed: { player: mean(results.map((r) => r.deployed.player)), ai: mean(results.map((r) => r.deployed.ai)) },
    abilitiesPerMatch: { player: mean(results.map((r) => r.abilities.player)), ai: mean(results.map((r) => r.abilities.ai)) },
    relicShare: { player: mean(results.map((r) => r.relicShare.player)), ai: mean(results.map((r) => r.relicShare.ai)) },
    peakUnits: { mean: mean(results.map((r) => r.peakUnits)), max: Math.max(...results.map((r) => r.peakUnits)) },
    leadChanges: mean(results.map((r) => r.leadChanges)),
    lastStandsPerMatch: mean(results.map((r) => r.lastStands)),
    turrets: {
      built: mean(results.map((r) => r.turrets.built)),
      upgrades: mean(results.map((r) => r.turrets.upgrades)),
      slots: mean(results.map((r) => r.turrets.slots)),
      sold: mean(results.map((r) => r.turrets.sold)),
      killShare: mean(results.map((r) => r.turrets.killShare)),
      final: mean(results.map((r) => r.turrets.final)),
    },
  };
}

type Aggregate = ReturnType<typeof aggregate>;

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function printAggregate(label: string, agg: Aggregate): void {
  console.log(`\n=== ${label} (${agg.matches} matches) ===`);
  console.log(`Outcomes   player ${pct(agg.playerWinRate)} | ai ${pct(agg.aiWinRate)} | draw ${pct(agg.drawRate)} | timeouts ${pct(agg.timeoutRate)}`);
  console.log(
    `Duration   mean ${(agg.durationSec.mean / 60).toFixed(2)} min | p10 ${(agg.durationSec.p10 / 60).toFixed(2)} | median ${(agg.durationSec.p50 / 60).toFixed(2)} | p90 ${(agg.durationSec.p90 / 60).toFixed(2)}`,
  );
  console.log(`First clash mean ${agg.firstCombatSec.mean.toFixed(1)}s | p90 ${agg.firstCombatSec.p90.toFixed(1)}s`);
  console.log(`Final age  player ${agg.finalAge.player.toFixed(2)} | ai ${agg.finalAge.ai.toFixed(2)}`);
  console.log(`Astral     player ${pct(agg.astral.player)} | ai ${pct(agg.astral.ai)} | both ${pct(agg.astral.both)} reach the final age`);
  for (const entry of agg.meanAgeReachedSec) {
    console.log(
      `  Age ${entry.age} reached ${pct(entry.reachedRate)} of the time, at ~${(entry.player / 60).toFixed(2)} / ${(entry.ai / 60).toFixed(2)} min`,
    );
  }
  console.log(`Kills      player ${agg.kills.player.toFixed(1)} | ai ${agg.kills.ai.toFixed(1)}   Deployed ${agg.deployed.player.toFixed(1)} / ${agg.deployed.ai.toFixed(1)}`);
  console.log(`Echo cmds  player ${agg.abilitiesPerMatch.player.toFixed(1)} | ai ${agg.abilitiesPerMatch.ai.toFixed(1)} per match`);
  console.log(`Relic held player ${pct(agg.relicShare.player)} | ai ${pct(agg.relicShare.ai)} of match time`);
  console.log(`Momentum   ${agg.leadChanges.toFixed(2)} lane lead changes/match, ${agg.lastStandsPerMatch.toFixed(2)} last stands/match`);
  console.log(
    `Turrets    per side: ${agg.turrets.slots.toFixed(1)} slots, ${agg.turrets.built.toFixed(1)} built, ${agg.turrets.upgrades.toFixed(1)} upgrades, ${agg.turrets.sold.toFixed(1)} replaced; ${agg.turrets.final.toFixed(1)} standing at the end; ${pct(agg.turrets.killShare)} of kills`,
  );
  console.log(`Units      peak mean ${agg.peakUnits.mean.toFixed(1)}, max ${agg.peakUnits.max}`);
}

function printTargets(agg: Aggregate): void {
  const checks: Array<[string, boolean, string]> = [
    ['First clash 15-30s on the lane (AI spawns instantly)', agg.firstCombatSec.mean >= 15 && agg.firstCombatSec.mean <= 30, `${agg.firstCombatSec.mean.toFixed(1)}s`],
    ['Median match 12-22 minutes (a journey through all five ages)', agg.durationSec.p50 >= 720 && agg.durationSec.p50 <= 1320, `${(agg.durationSec.p50 / 60).toFixed(2)} min`],
    // Ages cost their full price, so not every war reaches the last one; most should still climb deep.
    ['Age 4 reached in 90%+ of wars', (agg.meanAgeReachedSec.find((entry) => entry.age === 4)?.reachedRate ?? 0) >= 0.9, pct(agg.meanAgeReachedSec.find((entry) => entry.age === 4)?.reachedRate ?? 0)],
    ['Few stalemates (<5% timeouts)', agg.timeoutRate < 0.05, pct(agg.timeoutRate)],
    ['Mirror balance within 40-60%', agg.playerWinRate >= 0.4 && agg.playerWinRate <= 0.6, pct(agg.playerWinRate)],
    ['Echo commands used', agg.abilitiesPerMatch.player >= 3 && agg.abilitiesPerMatch.ai >= 3, `${agg.abilitiesPerMatch.ai.toFixed(1)}/match`],
  ];
  console.log('\nDesign targets');
  for (const [label, ok, value] of checks) {
    console.log(`  [${ok ? 'PASS' : 'WARN'}] ${label}: ${value}`);
  }
}

function runSeries(options: Options, playerDifficulty: DifficultyId, aiDifficulty: DifficultyId): MatchResult[] {
  const results: MatchResult[] = [];
  for (let index = 0; index < options.matches; index += 1) {
    const seed = (options.seed + index * 9973) >>> 0;
    const result = runMatch(options, seed, playerDifficulty, aiDifficulty);
    results.push(result);
    if (options.verbose) {
      console.log(
        `[${index + 1}/${options.matches}] ${result.winner}${result.timedOut ? ' (timeout)' : ''} ${(result.durationSec / 60).toFixed(2)}min ages ${result.playerAge + 1}/${result.aiAge + 1} hp ${result.playerHpRatio.toFixed(2)}/${result.aiHpRatio.toFixed(2)}`,
      );
    }
  }
  return results;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const report: Record<string, Aggregate> = {};

  if (options.suite) {
    const ladder: Array<[DifficultyId, DifficultyId]> = [
      ['normal', 'normal'],
      ['normal', 'casual'],
      ['veteran', 'normal'],
      ['nightmare', 'veteran'],
    ];
    for (const [player, ai] of ladder) {
      const agg = aggregate(runSeries(options, player, ai));
      report[`${player}_vs_${ai}`] = agg;
      if (!options.json) {
        printAggregate(`${player} (left) vs ${ai} (right)`, agg);
      }
    }
    if (!options.json) {
      console.log('\nDifficulty ladder: the stronger difficulty should win the majority of each pairing.');
    }
  } else {
    const agg = aggregate(runSeries(options, options.playerDifficulty, options.aiDifficulty));
    report[`${options.playerDifficulty}_vs_${options.aiDifficulty}`] = agg;
    if (!options.json) {
      printAggregate(`${options.playerDifficulty} (left) vs ${options.aiDifficulty} (right)`, agg);
      if (options.playerDifficulty === options.aiDifficulty) {
        printTargets(agg);
      }
    }
  }

  const output = { config: GAME_CONFIG.meta.version, options, report, elapsedSec: (Date.now() - started) / 1000 };
  if (options.outPath) {
    writeFileSync(options.outPath, JSON.stringify(output, null, 2), 'utf8');
  }
  if (options.json) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log(`\nCompleted in ${output.elapsedSec.toFixed(1)}s`);
  }
}

main();
