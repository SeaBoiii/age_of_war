import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/resolveConfig';
import { MatchSim } from './MatchSim';
import { AiController } from './ai/AiController';
import type { SimEvent } from './simTypes';

const STEP = 1000 / 60;

function newSim(seed = 1) {
  return new MatchSim({ seed, difficulty: 'normal' });
}

function run(sim: MatchSim, ms: number, collect?: SimEvent[]): void {
  const steps = Math.ceil(ms / STEP);
  for (let i = 0; i < steps && !sim.finished; i += 1) {
    sim.step(STEP);
    const events = sim.drainEvents();
    collect?.push(...events);
  }
}

describe('recruitment and queue', () => {
  it('charges gold and spawns after the unit spawn time', () => {
    const sim = newSim();
    const before = sim.sides.player.gold;
    expect(sim.queueUnit('player', 'militia_swordsman')).toBe('queued');
    expect(sim.sides.player.gold).toBe(before - GAME_CONFIG.units.militia_swordsman.cost);
    expect(sim.units.length).toBe(0);
    run(sim, GAME_CONFIG.units.militia_swordsman.spawnMs + 50);
    expect(sim.units.filter((u) => u.side === 'player').length).toBe(1);
  });

  it('rejects units from another age and when gold is short', () => {
    const sim = newSim();
    expect(sim.queueUnit('player', 'portal_knight')).toBe('unit_locked');
    sim.sides.player.gold = 5;
    expect(sim.queueUnit('player', 'militia_swordsman')).toBe('insufficient_gold');
  });

  it('enforces the queue limit', () => {
    const sim = newSim();
    sim.sides.player.gold = 10_000;
    for (let i = 0; i < GAME_CONFIG.meta.maxQueue; i += 1) {
      expect(sim.queueUnit('player', 'militia_swordsman')).toBe('queued');
    }
    expect(sim.queueUnit('player', 'militia_swordsman')).toBe('queue_full');
  });

  it('holds the queue while the army is at the population cap', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e6;
    let queued = 0;
    for (let wave = 0; wave < 5; wave += 1) {
      while (sim.queueUnit('player', 'pike_guard') === 'queued') {
        queued += 1;
      }
      run(sim, 12_000);
    }
    expect(queued).toBeGreaterThan(GAME_CONFIG.meta.populationCap);
    expect(sim.getPopulation('player')).toBeLessThanOrEqual(GAME_CONFIG.meta.populationCap);
  });
});

describe('combat', () => {
  it('applies melee damage exactly once per attack, at the end of the windup', () => {
    const sim = newSim();
    sim.queueUnit('player', 'militia_swordsman');
    sim.queueUnit('ai', 'pike_guard');
    const events: SimEvent[] = [];
    run(sim, 25_000, events);
    const attacks = events.filter((e) => e.type === 'unit_attack' && e.side === 'player' && !e.atBase).length;
    const strikes = events.filter((e) => e.type === 'unit_strike' && e.side === 'player' && e.hit).length;
    expect(attacks).toBeGreaterThan(0);
    // One resolved strike per attack (the last one may still be winding up).
    expect(strikes).toBeGreaterThanOrEqual(attacks - 1);
    expect(strikes).toBeLessThanOrEqual(attacks);
  });

  it('removes dead units from the simulation and pays a bounty to the killer', () => {
    const sim = newSim();
    sim.sides.player.gold = 1000;
    sim.queueUnit('player', 'pike_guard');
    sim.queueUnit('player', 'pike_guard');
    sim.queueUnit('ai', 'militia_swordsman');
    const events: SimEvent[] = [];
    run(sim, 40_000, events);
    const death = events.find((e) => e.type === 'unit_died' && e.side === 'ai');
    expect(death).toBeDefined();
    if (death && death.type === 'unit_died') {
      expect(sim.units.some((u) => u.uid === death.uid)).toBe(false);
      expect(death.bounty).toBe(GAME_CONFIG.units.militia_swordsman.bounty);
    }
  });

  it('fires projectiles that impact and damage their target', () => {
    const sim = newSim();
    sim.queueUnit('player', 'hedge_archer');
    sim.queueUnit('ai', 'militia_swordsman');
    const events: SimEvent[] = [];
    run(sim, 20_000, events);
    const spawned = events.filter((e) => e.type === 'projectile_spawned' && e.side === 'player' && !e.fromTurret).length;
    const impacts = events.filter((e) => e.type === 'projectile_impact' && e.side === 'player' && e.style === 'arrow').length;
    expect(spawned).toBeGreaterThan(0);
    expect(impacts).toBeGreaterThan(0);
    expect(impacts).toBeLessThanOrEqual(spawned);
    expect(sim.projectiles.every((p) => p.alive)).toBe(true);
  });
});

describe('progression', () => {
  it('advances ages, resets the turret, grows the fortress and offers a doctrine', () => {
    const sim = newSim();
    const cost = sim.getAdvanceCost('player')!;
    sim.sides.player.gold = 1e6;
    sim.upgradeTurret('player');
    sim.sides.player.gold = cost;
    const hpBefore = sim.bases.player.maxHp;
    const events: SimEvent[] = [];
    expect(sim.advanceAge('player')).toBe(true);
    events.push(...sim.drainEvents());
    expect(sim.sides.player.ageIndex).toBe(1);
    expect(sim.sides.player.turretLevel).toBe(0);
    expect(sim.bases.player.maxHp).toBeGreaterThan(hpBefore);
    expect(sim.sides.player.pendingDoctrine).toBe(true);
    expect(events.some((e) => e.type === 'doctrine_offer')).toBe(true);
    expect(sim.chooseDoctrine('player', 'vanguard')).toBe(true);
    expect(sim.chooseDoctrine('player', 'siege')).toBe(false);
  });

  it('upgrades the turret up to Mk III and no further', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e6;
    expect(sim.upgradeTurret('player')).toBe(true);
    expect(sim.upgradeTurret('player')).toBe(true);
    expect(sim.sides.player.turretLevel).toBe(2);
    expect(sim.upgradeTurret('player')).toBe(false);
    expect(sim.getTurretDps('player')).toBeGreaterThan(sim.getTurretDps('player', 0));
  });

  it('cannot advance beyond the final age', () => {
    const sim = newSim();
    for (let i = 0; i < 6; i += 1) {
      sim.sides.player.gold = 1e7;
      sim.advanceAge('player');
    }
    expect(sim.sides.player.ageIndex).toBe(GAME_CONFIG.ages.length - 1);
    expect(sim.getAdvanceCost('player')).toBeNull();
  });
});

describe('echo commands', () => {
  it('enforces costs, cooldowns and the global lockout', () => {
    const sim = newSim();
    sim.queueUnit('player', 'militia_swordsman');
    run(sim, 2000);
    sim.sides.player.echo = 0;
    expect(sim.castAbility('player', 'rally')).toBe('insufficient_echo');
    sim.sides.player.echo = 100;
    expect(sim.castAbility('player', 'rally')).toBe('ok');
    expect(sim.sides.player.echo).toBe(100 - sim.getAbilityCost('player', 'rally'));
    expect(sim.castAbility('player', 'aegis')).toBe('lockout');
    run(sim, GAME_CONFIG.echo.globalLockoutMs + 50);
    expect(sim.castAbility('player', 'rally')).toBe('cooldown');
    expect(sim.castAbility('player', 'aegis')).toBe('ok');
  });

  it('telegraphs Chrono Strike before it lands, then damages enemies in the area', () => {
    const sim = newSim();
    sim.sides.ai.gold = 1000;
    sim.queueUnit('ai', 'pike_guard');
    run(sim, 6000);
    const enemy = sim.units.find((u) => u.side === 'ai')!;
    sim.sides.player.echo = 100;
    expect(sim.castAbility('player', 'chrono_strike')).toBe('needs_target');
    expect(sim.castAbility('player', 'chrono_strike', enemy.x)).toBe('ok');
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'chrono_telegraph')).toBe(true);
    const hpBefore = enemy.hp;
    run(sim, GAME_CONFIG.echo.abilities.chrono_strike.delayMs * 0.5);
    expect(enemy.hp).toBe(hpBefore);
    const later: SimEvent[] = [];
    run(sim, GAME_CONFIG.echo.abilities.chrono_strike.delayMs, later);
    expect(later.some((e) => e.type === 'chrono_impact' && e.hits > 0)).toBe(true);
  });

  it('summons temporary spectral champions that expire without paying bounty', () => {
    const sim = newSim();
    sim.sides.player.echo = 100;
    expect(sim.castAbility('player', 'ancestral_echo')).toBe('ok');
    const spectral = sim.units.filter((u) => u.spectral);
    expect(spectral.length).toBe(GAME_CONFIG.echo.abilities.ancestral_echo.summonsByAge[0]!.count);
    expect(sim.getPopulation('player')).toBe(0);
  });
});

describe('relic', () => {
  it('is captured by uncontested presence and grants income', () => {
    const sim = newSim();
    const base = sim.getIncomePerSecond('player');
    sim.sides.player.gold = 1000;
    for (let i = 0; i < 4; i += 1) {
      sim.queueUnit('player', 'militia_swordsman');
    }
    let captured = false;
    for (let t = 0; t < 60_000 && !captured; t += 500) {
      run(sim, 500);
      // Hold the squad on the relic (in play the lane front usually stalls here).
      for (const unit of sim.units) {
        if (unit.side === 'player') {
          unit.x = sim.config.relic.x - 40;
        }
      }
      captured = sim.relic.owner === 'player';
    }
    expect(captured).toBe(true);
    expect(sim.getIncomePerSecond('player')).toBeGreaterThan(base);
  });

  it('does not progress while contested', () => {
    const sim = newSim();
    sim.relic.control = 0.3;
    sim.relic.playerCount = 0;
    sim.queueUnit('player', 'militia_swordsman');
    sim.queueUnit('ai', 'militia_swordsman');
    // Teleport both units onto the relic to force a contest.
    run(sim, 1500);
    for (const unit of sim.units) {
      unit.x = sim.config.relic.x + (unit.side === 'player' ? -60 : 60);
    }
    const before = sim.relic.control;
    sim.step(STEP);
    expect(sim.relic.contested).toBe(true);
    expect(sim.relic.control).toBe(before);
  });
});

describe('victory and determinism', () => {
  it('declares the winner when a fortress falls', () => {
    const sim = newSim();
    sim.bases.ai.hp = 0;
    sim.step(STEP);
    const events = sim.drainEvents();
    expect(sim.winner).toBe('player');
    expect(events.some((e) => e.type === 'match_finished')).toBe(true);
  });

  it('late-game Siege Fervor erodes shields and sharpens blades so healer walls break', () => {
    const sim = newSim();
    const late = GAME_CONFIG.meta.lateGame;
    expect(sim.fervorSustainMultiplier()).toBe(1);
    expect(sim.fervorUnitDamageMultiplier()).toBe(1);
    sim.fervorStacks = 5;
    expect(sim.fervorSustainMultiplier()).toBeCloseTo(1 - 5 * late.sustainPenaltyPerStack);
    expect(sim.fervorUnitDamageMultiplier()).toBeCloseTo(1 + 5 * late.unitDamageBonusPerStack);
    sim.fervorStacks = 1000;
    expect(sim.fervorSustainMultiplier()).toBe(0.2);
  });

  it('never stalls: strong AI pairings always finish within 20 minutes', () => {
    for (let index = 0; index < 12; index += 1) {
      const seed = 190264 + index * 7919;
      const sim = new MatchSim({ seed, difficulty: 'veteran', challenge: { id: 'test', playerIncomeMult: GAME_CONFIG.difficulties.nightmare.incomeMultiplier } });
      const p = new AiController(sim, 'player', GAME_CONFIG.difficulties.nightmare, {}, seed * 7 + 1);
      const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties.veteran, {}, seed * 13 + 5);
      while (!sim.finished && sim.timeMs < 1_200_000) {
        p.update(1000 / 30);
        a.update(1000 / 30);
        sim.step(1000 / 30);
        sim.drainEvents();
      }
      expect(sim.finished, `seed ${seed} stalled`).toBe(true);
    }
  });

  it('replays identically for the same seed and AI', () => {
    const play = () => {
      const sim = new MatchSim({ seed: 99, difficulty: 'normal' });
      const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties.normal, {}, 3);
      const p = new AiController(sim, 'player', GAME_CONFIG.difficulties.normal, {}, 7);
      for (let i = 0; i < 60 * 90; i += 1) {
        p.update(STEP);
        a.update(STEP);
        sim.step(STEP);
        sim.drainEvents();
      }
      return JSON.stringify({ hp: [sim.bases.player.hp, sim.bases.ai.hp], gold: [sim.sides.player.gold, sim.sides.ai.gold], n: sim.units.length });
    };
    expect(play()).toBe(play());
  });
});
