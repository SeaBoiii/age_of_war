/** List benchmark seeds whose matches run past a time limit: npx tsx scripts/dev/findLong.ts <baseSeed> <matches> <player> <ai> [limitSec] */
import { GAME_CONFIG } from '../../src/game/config/resolveConfig';
import { MatchSim } from '../../src/game/sim/MatchSim';
import { AiController } from '../../src/game/sim/ai/AiController';
import type { DifficultyId } from '../../src/game/types';

const base = Number(process.argv[2] ?? 777);
const matches = Number(process.argv[3] ?? 120);
const pd = (process.argv[4] ?? 'normal') as DifficultyId;
const ad = (process.argv[5] ?? 'casual') as DifficultyId;
const limit = Number(process.argv[6] ?? 1200) * 1000;
for (let i = 0; i < matches; i += 1) {
  const seed = (base + i * 9973) >>> 0;
  const sim = new MatchSim({ seed, difficulty: ad, challenge: { id: 'bench', playerIncomeMult: GAME_CONFIG.difficulties[pd].incomeMultiplier } });
  const p = new AiController(sim, 'player', GAME_CONFIG.difficulties[pd], {}, seed * 7 + 1);
  const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties[ad], {}, seed * 13 + 5);
  while (!sim.finished && sim.timeMs < limit) {
    p.update(1000 / 30);
    a.update(1000 / 30);
    sim.step(1000 / 30);
    sim.drainEvents();
  }
  if (!sim.finished) {
    const d = (side: 'player' | 'ai') => {
      const s = sim.sides[side];
      const units = sim.units.filter((u) => u.side === side);
      const turrets = sim.bases[side].turrets.filter(Boolean).map((t) => `${t!.typeId}:${t!.level}`).join(',');
      const classes: Record<string, number> = {};
      units.forEach((u) => { classes[u.def.id] = (classes[u.def.id] ?? 0) + 1; });
      return `${side} age${s.ageIndex + 1} gold=${Math.floor(s.gold)} hp=${Math.round(sim.bases[side].hp)}/${sim.bases[side].maxHp} units=${JSON.stringify(classes)} turrets=[${turrets}]`;
    };
    const front = sim.units.length ? Math.round(sim.units.reduce((m, u) => m + u.x, 0) / sim.units.length) : 0;
    console.log(`seed ${seed}: ${d('player')}\n          ${d('ai')} meanX=${front}`);
  }
}
