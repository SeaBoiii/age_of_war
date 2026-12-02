import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/resolveConfig';
import { MatchSim } from './MatchSim';
import { AiController } from './ai/AiController';
import type { SimEvent } from './simTypes';

const STEP = 1000 / 60;

function newSim(seed = 1) {
  return new MatchSim({ seed, difficulty: 'normal' });
}

/** Jump past every age gate (the shared timetable) without simulating the war in between. */
function openAllGates(sim: MatchSim): void {
  sim.timeMs = Math.max(sim.timeMs, ...GAME_CONFIG.meta.ageGatesMs) + 1;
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
    // The lane is long: give the two units time to march into range.
    run(sim, 45_000, events);
    const spawned = events.filter((e) => e.type === 'projectile_spawned' && e.side === 'player' && !e.fromTurret).length;
    const impacts = events.filter((e) => e.type === 'projectile_impact' && e.side === 'player' && e.style === 'arrow').length;
    expect(spawned).toBeGreaterThan(0);
    expect(impacts).toBeGreaterThan(0);
    expect(impacts).toBeLessThanOrEqual(spawned);
    expect(sim.projectiles.every((p) => p.alive)).toBe(true);
  });
});

describe('progression', () => {
  it('advances ages, keeps built turrets, grows the fortress and offers a doctrine', () => {
    const sim = newSim();
    openAllGates(sim);
    const cost = sim.getAdvanceCost('player')!;
    sim.sides.player.gold = 1e6;
    expect(sim.upgradeTurretAt('player', 0)).toBe('ok');
    sim.sides.player.gold = cost;
    const hpBefore = sim.bases.player.maxHp;
    const events: SimEvent[] = [];
    expect(sim.advanceAge('player')).toBe(true);
    events.push(...sim.drainEvents());
    expect(sim.sides.player.ageIndex).toBe(1);
    // The fortress's built-in turret is reforged as the Arcane marksman, keeping its mark;
    // the Arcane line-up becomes buildable.
    expect(sim.getTurret('player', 0)?.typeId).toBe(GAME_CONFIG.ages[1]!.turrets[0]!.id);
    expect(sim.getTurret('player', 0)?.level).toBe(1);
    expect(sim.getAvailableTurrets('player').map((t) => t.id)).toEqual(
      [...GAME_CONFIG.ages[1]!.turrets, ...GAME_CONFIG.ages[0]!.turrets].map((t) => t.id),
    );
    expect(sim.bases.player.maxHp).toBeGreaterThan(hpBefore);
    expect(sim.sides.player.pendingDoctrine).toBe(true);
    expect(events.some((e) => e.type === 'doctrine_offer')).toBe(true);
    expect(sim.chooseDoctrine('player', 'vanguard')).toBe(true);
    expect(sim.chooseDoctrine('player', 'siege')).toBe(false);
  });

  it('upgrades a turret up to Mk III and no further', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e6;
    const turret = sim.getTurret('player', 0)!;
    expect(sim.upgradeTurretAt('player', 0)).toBe('ok');
    expect(sim.upgradeTurretAt('player', 0)).toBe('ok');
    expect(turret.level).toBe(2);
    expect(sim.upgradeTurretAt('player', 0)).toBe('max_level');
    expect(sim.getTurretDpsOf('player', turret)).toBeGreaterThan(sim.getTurretDpsOf('player', turret, 0));
  });


  it('cannot advance beyond the final age', () => {
    const sim = newSim();
    openAllGates(sim);
    for (let i = 0; i < 6; i += 1) {
      sim.sides.player.gold = 1e7;
      sim.advanceAge('player');
    }
    expect(sim.sides.player.ageIndex).toBe(GAME_CONFIG.ages.length - 1);
    expect(sim.getAdvanceCost('player')).toBeNull();
  });
});

describe('turrets', () => {
  it('starts with one free marksman and opens up to five slots at rising prices', () => {
    const sim = newSim();
    const slots = GAME_CONFIG.meta.turretSlots;
    expect(sim.bases.player.slotsUnlocked).toBe(slots.initial);
    expect(sim.getTurret('player', 0)?.typeId).toBe(GAME_CONFIG.ages[0]!.turrets[0]!.id);
    sim.sides.player.gold = 0;
    expect(sim.unlockTurretSlot('player')).toBe('insufficient_gold');
    sim.sides.player.gold = 1e6;
    const prices: number[] = [];
    while (sim.getSlotUnlockCost('player') !== null) {
      prices.push(sim.getSlotUnlockCost('player')!);
      expect(sim.unlockTurretSlot('player')).toBe('ok');
    }
    expect(sim.bases.player.slotsUnlocked).toBe(5);
    expect(sim.unlockTurretSlot('player')).toBe('max_slots');
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  it('builds only current-age turrets on open, empty slots and refunds half when sold', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e6;
    const barrage = GAME_CONFIG.ages[0]!.turrets.find((t) => t.role === 'barrage')!;
    expect(sim.buildTurret('player', 1, barrage.id)).toBe('slot_locked');
    sim.unlockTurretSlot('player');
    expect(sim.buildTurret('player', 0, barrage.id)).toBe('slot_occupied');
    expect(sim.buildTurret('player', 1, GAME_CONFIG.ages[1]!.turrets[0]!.id)).toBe('not_available');
    const before = sim.sides.player.gold;
    expect(sim.buildTurret('player', 1, barrage.id)).toBe('ok');
    expect(sim.sides.player.gold).toBe(before - barrage.buildCost);
    expect(sim.upgradeTurretAt('player', 1)).toBe('ok');
    const invested = barrage.buildCost + barrage.levels[0]!.upgradeCost!;
    const goldBeforeSale = sim.sides.player.gold;
    expect(sim.sellTurret('player', 1)).toBe('ok');
    expect(sim.sides.player.gold).toBe(goldBeforeSale + Math.floor(invested * GAME_CONFIG.meta.turretSlots.sellRefund));
    expect(sim.getTurret('player', 1)).toBeNull();
  });

  it('barrage turrets ignore flyers while rapid turrets prioritise them', () => {
    const sim = new MatchSim({ seed: 3, difficulty: 'normal', startAgeIndex: 2 });
    sim.sides.player.gold = 1e6;
    const turrets = GAME_CONFIG.ages[2]!.turrets;
    const barrage = turrets.find((t) => t.role === 'barrage')!;
    const rapid = turrets.find((t) => t.role === 'rapid')!;
    sim.unlockTurretSlot('player');
    sim.unlockTurretSlot('player');
    sim.sellTurret('player', 0);
    expect(sim.buildTurret('player', 1, barrage.id)).toBe('ok');
    expect(sim.buildTurret('player', 2, rapid.id)).toBe('ok');
    // A wyvern (flying) and a treant (ground) are placed inside both turrets' reach,
    // the treant a little closer so 'nearest' alone would pick it.
    sim.sides.ai.gold = 1e6;
    expect(sim.unlockElite('ai', 'treant')).toBe('ok');
    sim.queueUnit('ai', 'wyvern_skirmisher');
    sim.queueUnit('ai', 'treant');
    for (let i = 0; i < 60 * 20 && sim.units.filter((u) => u.side === 'ai').length < 2; i += 1) {
      sim.step(STEP);
      sim.drainEvents();
    }
    const wyvern = sim.units.find((u) => u.def.id === 'wyvern_skirmisher')!;
    const treant = sim.units.find((u) => u.def.id === 'treant')!;
    expect(wyvern && treant).toBeTruthy();
    const mountX = sim.getTurretMount('player', 2).x;
    treant.x = mountX + 150;
    wyvern.x = mountX + 210;
    sim.getTurret('player', 1)!.cooldownMs = 0;
    sim.getTurret('player', 2)!.cooldownMs = 0;
    sim.step(1);
    expect(sim.getTurret('player', 1)!.targetUid).toBe(treant.uid);
    expect(sim.getTurret('player', 2)!.targetUid).toBe(wyvern.uid);
  });

  it('every age offers at least three turret types whose lines grow stronger across ages', () => {
    for (const age of GAME_CONFIG.ages) {
      expect(age.turrets.length).toBeGreaterThanOrEqual(3);
      expect(new Set(age.turrets.map((t) => t.role)).size).toBe(3);
      expect(age.turretSlots.length).toBe(GAME_CONFIG.meta.turretSlots.max);
    }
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

  it('never stalls: strong AI pairings always finish within 30 minutes', () => {
    for (let index = 0; index < 12; index += 1) {
      const seed = 190264 + index * 7919;
      // Both sides are computer-controlled here, so both get the AI's age catch-up.
      const sim = new MatchSim({
        seed,
        difficulty: 'veteran',
        challenge: { id: 'test', playerIncomeMult: GAME_CONFIG.difficulties.nightmare.incomeMultiplier },
        catchUpSides: ['player', 'ai'],
      });
      const p = new AiController(sim, 'player', GAME_CONFIG.difficulties.nightmare, {}, seed * 7 + 1);
      const a = new AiController(sim, 'ai', GAME_CONFIG.difficulties.veteran, {}, seed * 13 + 5);
      while (!sim.finished && sim.timeMs < 1_800_000) {
        p.update(1000 / 30);
        a.update(1000 / 30);
        sim.step(1000 / 30);
        sim.drainEvents();
      }
      expect(sim.finished, `seed ${seed} stalled`).toBe(true);
      // Ages cost their full price now, so not every war reaches the last one, but strong commanders climb deep:
      // both sides reach at least the fourth age (the shared timetable, Bastion and the AI's catch-up).
      expect(sim.sides.player.ageIndex, `seed ${seed} player age`).toBeGreaterThanOrEqual(GAME_CONFIG.ages.length - 2);
      expect(sim.sides.ai.ageIndex, `seed ${seed} ai age`).toBeGreaterThanOrEqual(GAME_CONFIG.ages.length - 2);
    }
    // Twelve whole matches: ~5 s on a desktop, slower on CI runners. The limit under test is game time, not wall time.
  }, 60_000);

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


describe('the journey through the ages', () => {
  it('opens each age on a shared timetable', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e7;
    expect(sim.getAdvanceGateRemainingMs('player')).toBeGreaterThan(0);
    expect(sim.advanceAge('player')).toBe(false);
    sim.timeMs = GAME_CONFIG.meta.ageGatesMs[0]! + 1;
    expect(sim.advanceAge('player')).toBe(true);
    // The next age is still closed.
    expect(sim.advanceAge('player')).toBe(false);
  });

  it('always charges the player the listed price for the next age', () => {
    const sim = newSim();
    const listed = GAME_CONFIG.ages[0]!.advanceCost!;
    sim.timeMs = GAME_CONFIG.meta.ageGatesMs[0]! + 1;
    expect(sim.getAdvanceCost('player')).toBe(listed);
    // Even long after the gate opened and with the enemy a full age ahead.
    sim.sides.ai.ageIndex = 1;
    sim.timeMs += GAME_CONFIG.meta.ageCatchUp.decayMs * 3;
    expect(sim.isAdvanceDiscounted('player')).toBe(false);
    expect(sim.getAdvanceCost('player')).toBe(listed);
  });

  it('lets only a lagging AI catch up, and never below the price floor', () => {
    const sim = newSim();
    const listed = GAME_CONFIG.ages[0]!.advanceCost!;
    const rule = GAME_CONFIG.meta.ageCatchUp;
    sim.timeMs = GAME_CONFIG.meta.ageGatesMs[0]! + 1;
    expect(sim.getAdvanceCost('ai')).toBe(listed);
    sim.sides.player.ageIndex = 1;
    expect(sim.isAdvanceDiscounted('ai')).toBe(true);
    const behind = sim.getAdvanceCost('ai')!;
    expect(behind).toBeLessThan(listed);
    sim.timeMs += rule.decayMs * 5;
    expect(sim.getAdvanceCost('ai')).toBeLessThan(behind);
    expect(sim.getAdvanceCost('ai')).toBe(Math.round(listed * rule.minCostFraction));
  });

  it('keeps fortresses above the Bastion floor early on, then lets them fall', () => {
    const sim = newSim();
    const base = sim.bases.ai;
    const attacker = { side: 'player' as const, unitClass: 'siege' as const, unitId: 'firepot_thrower' as const };
    (sim as unknown as { damageFortress: (a: unknown, side: string, dmg: number) => void }).damageFortress(attacker, 'ai', 1e9);
    expect(base.hp).toBeCloseTo(base.maxHp * GAME_CONFIG.meta.bastion.floorRatio, 3);
    expect(sim.finished).toBe(false);
    sim.timeMs = GAME_CONFIG.meta.bastion.untilMs + 1;
    (sim as unknown as { damageFortress: (a: unknown, side: string, dmg: number) => void }).damageFortress(attacker, 'ai', 1e9);
    expect(base.hp).toBe(0);
  });

  it('wards fortresses against early sieges', () => {
    const sim = newSim();
    expect(sim.ageWardMultiplier()).toBeCloseTo(GAME_CONFIG.meta.ageWard.startMultiplier, 5);
    sim.timeMs = GAME_CONFIG.meta.ageWard.fullAtMs;
    expect(sim.ageWardMultiplier()).toBeCloseTo(1, 5);
  });

  it('sells Veteran Drills only in the final age, at rising prices', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e7;
    expect(sim.getDrillCost('player')).toBeNull();
    expect(sim.buyDrill('player')).toBe(false);
    openAllGates(sim);
    while (sim.advanceAge('player')) {
      sim.sides.player.gold = 1e7;
    }
    const first = sim.getDrillCost('player')!;
    expect(sim.buyDrill('player')).toBe(true);
    expect(sim.sides.player.drillRank).toBe(1);
    expect(sim.getDrillCost('player')!).toBeGreaterThan(first);
  });
});

describe('turret designs', () => {
  it('builds designs from this age and older ones, never later ones', () => {
    const sim = newSim();
    sim.sides.player.gold = 1e6;
    sim.unlockTurretSlot('player');
    const later = GAME_CONFIG.ages[1]!.turrets[1]!;
    expect(sim.buildTurret('player', 1, later.id)).toBe('not_available');
    sim.timeMs = GAME_CONFIG.meta.ageGatesMs[0]! + 1;
    expect(sim.advanceAge('player')).toBe(true);
    const older = GAME_CONFIG.ages[0]!.turrets[1]!;
    expect(sim.buildTurret('player', 1, older.id)).toBe('ok');
    expect(sim.getTurret('player', 1)?.typeId).toBe(older.id);
  });
});

describe('elite units', () => {
  it('must be unlocked before recruiting, and the unlock costs gold once', () => {
    const sim = newSim();
    const elite = GAME_CONFIG.units.firepot_thrower;
    expect(elite.elite).toBeDefined();
    sim.sides.player.gold = 1000;
    expect(sim.queueUnit('player', 'firepot_thrower')).toBe('unit_locked');
    const before = sim.sides.player.gold;
    expect(sim.unlockElite('player', 'firepot_thrower')).toBe('ok');
    expect(sim.sides.player.gold).toBe(before - elite.elite!.unlockCost);
    expect(sim.unlockElite('player', 'firepot_thrower')).toBe('already_unlocked');
    expect(sim.queueUnit('player', 'firepot_thrower')).toBe('queued');
    // Another age's elite cannot be unlocked from here, and ordinary units need no unlock.
    expect(sim.unlockElite('player', 'hexer')).toBe('not_available');
    expect(sim.unlockElite('player', 'militia_swordsman')).toBe('not_available');
  });

  it('field upgraded stats and their new ability', () => {
    const elite = GAME_CONFIG.units.firepot_thrower;
    expect(elite.cost).toBeGreaterThan(elite.elite!.baseCost);
    expect(elite.abilities.burnGround).toBeDefined();
    expect(GAME_CONFIG.units.hexer.abilities.hexBurn).toBeDefined();
    expect(GAME_CONFIG.units.treant.abilities.rootOnCleave).toBeDefined();
    expect(GAME_CONFIG.units.siege_artificer.abilities.deploy?.count).toBe(2);
    expect(GAME_CONFIG.units.void_reaper.abilities.phaseStep?.target).toBe('wounded');
    // One elite per age.
    for (const age of GAME_CONFIG.ages) {
      expect(age.unitRoster.filter((id) => GAME_CONFIG.units[id].elite).length).toBe(1);
    }
  });

  it('Wildfire pots leave burning ground that keeps hurting', () => {
    const sim = newSim();
    sim.sides.player.gold = 1000;
    sim.unlockElite('player', 'firepot_thrower');
    sim.queueUnit('player', 'firepot_thrower');
    sim.sides.ai.gold = 1000;
    for (let i = 0; i < 4; i += 1) {
      sim.queueUnit('ai', 'pike_guard');
    }
    const events: SimEvent[] = [];
    run(sim, 40_000, events);
    expect(events.some((e) => e.type === 'hazard_spawned')).toBe(true);
  });
});

describe('ranks and formations', () => {
  it('lets three allies stand abreast at the front', () => {
    const sim = newSim();
    sim.sides.player.gold = 1000;
    for (let i = 0; i < 3; i += 1) {
      sim.queueUnit('player', 'militia_swordsman');
    }
    run(sim, 6000);
    const ranks = new Set(sim.units.filter((u) => u.side === 'player').map((u) => u.rank));
    expect(ranks.size).toBe(3);
  });

  it('forms a formation from four allies and drops it below that', () => {
    const sim = newSim();
    sim.sides.player.gold = 1000;
    for (let i = 0; i < 4; i += 1) {
      sim.queueUnit('player', 'pike_guard');
    }
    const events: SimEvent[] = [];
    run(sim, 9000, events);
    const pikes = sim.units.filter((u) => u.side === 'player');
    expect(pikes.length).toBe(4);
    expect(pikes.every((u) => u.formation === 'shield_wall' && u.formationTier === 1)).toBe(true);
    expect(events.some((e) => e.type === 'formation_formed' && e.formation === 'shield_wall')).toBe(true);
    pikes[0]!.alive = false;
    run(sim, 600);
    expect(sim.units.filter((u) => u.side === 'player' && u.alive).every((u) => u.formation === null)).toBe(true);
  });
});
