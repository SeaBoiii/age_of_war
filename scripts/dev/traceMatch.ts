/**
 * Trace a single AI-vs-AI match exactly as the benchmark plays it:
 *   npx tsx scripts/dev/traceMatch.ts <seed> [everySec] [playerDifficulty] [aiDifficulty]
 */
import { GAME_CONFIG } from '../../src/game/config/resolveConfig';
import { MatchSim } from '../../src/game/sim/MatchSim';
import { AiController } from '../../src/game/sim/ai/AiController';
import { DIFFICULTY_IDS, type DifficultyId } from '../../src/game/types';

const seed = Number(process.argv[2] ?? 1);
const every = Number(process.argv[3] ?? 30) * 1000;
const readDifficulty = (value: string | undefined): DifficultyId =>
  value && (DIFFICULTY_IDS as string[]).includes(value) ? (value as DifficultyId) : 'normal';
const playerDifficulty = readDifficulty(process.argv[4]);
const aiDifficulty = readDifficulty(process.argv[5]);

const logs: string[] = [];
const sim = new MatchSim({
  seed,
  difficulty: aiDifficulty,
  challenge: { id: 'trace', playerIncomeMult: GAME_CONFIG.difficulties[playerDifficulty].incomeMultiplier },
});
const p = new AiController(sim, 'player', GAME_CONFIG.difficulties[playerDifficulty], {}, seed * 7 + 1, (m) => logs.push(`P ${m}`));
const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties[aiDifficulty], {}, seed * 13 + 5, (m) => logs.push(`A ${m}`));
let next = every;
while (!sim.finished && sim.timeMs < 2400000) {
  p.update(1000 / 30);
  a.update(1000 / 30);
  sim.step(1000 / 30);
  sim.drainEvents();
  if (sim.timeMs >= next) {
    next += every;
    const summary = (side: 'player' | 'ai') => {
      const s = sim.sides[side];
      const units = sim.units.filter((u) => u.side === side);
      return `${side} age${s.ageIndex + 1} gold=${Math.floor(s.gold)} q=${s.queue.length} units=${units.length} [${units.slice(0, 6).map((u) => `${u.def.id.slice(0, 6)}@${Math.round(u.x)}:${u.state}`).join(' ')}] hp=${Math.round(sim.bases[side].hp)}`;
    };
    console.log(`t=${Math.round(sim.timeMs / 1000)}s ${summary('player')}`);
    console.log(`        ${summary('ai')}`);
    console.log('   last:', logs.slice(-3).join(' || '));
  }
}
console.log('winner', sim.winner, Math.round(sim.timeMs / 1000));
