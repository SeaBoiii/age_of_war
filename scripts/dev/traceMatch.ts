/** Trace a single AI-vs-AI match: npx tsx scripts/dev/traceMatch.ts <seed> [everySec] */
import { GAME_CONFIG } from '../../src/game/config/resolveConfig';
import { MatchSim } from '../../src/game/sim/MatchSim';
import { AiController } from '../../src/game/sim/ai/AiController';

const seed = Number(process.argv[2] ?? 1);
const every = Number(process.argv[3] ?? 30) * 1000;
const sim = new MatchSim({ seed, difficulty: 'normal', challenge: { id: 'trace', playerIncomeMult: 1 } });
const p = new AiController(sim, 'player', GAME_CONFIG.difficulties.normal, {}, seed * 7 + 1, (m) => logs.push(`P ${m}`));
const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties.normal, {}, seed * 13 + 5, (m) => logs.push(`A ${m}`));
const logs: string[] = [];
let next = every;
while (!sim.finished && sim.timeMs < 1200000) {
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
