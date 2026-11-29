import rawGameConfig from './gameConfig.json';
import type {
  RawAbilityConfig,
  RawAgeConfig,
  RawGameConfig,
  RawProjectileConfig,
  RawTurretConfig,
  RawUnitConfig,
} from './schema';
import {
  ABILITY_IDS,
  AGE_IDS,
  DIFFICULTY_IDS,
  UNIT_IDS,
  type AbilityDefinition,
  type AbilityId,
  type AgeDefinition,
  type AgeId,
  type DifficultyDefinition,
  type DifficultyId,
  type DoctrineDefinition,
  type DoctrineId,
  type ProjectileDefinition,
  type ResolvedGameConfig,
  type TurretDefinition,
  type UnitAbilities,
  type UnitClass,
  type UnitDefinition,
  type UnitId,
} from '../types';

const UNIT_CLASSES: UnitClass[] = ['light', 'heavy', 'ranged', 'cavalry', 'flying', 'siege', 'support', 'magic'];

const AGE_ACCENT_COLORS: Record<AgeId, string> = {
  hearth: '#e8a547',
  arcane: '#9b7cff',
  beast: '#59c27a',
  runeforge: '#ff8a3c',
  astral: '#8fe3ff',
};

export class ConfigValidationError extends Error {}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new ConfigValidationError(`[gameConfig] ${message}`);
  }
}

function positive(value: unknown, label: string, allowZero = false): number {
  assert(typeof value === 'number' && Number.isFinite(value), `${label} must be a number`);
  assert(allowZero ? value >= 0 : value > 0, `${label} must be ${allowZero ? '>= 0' : '> 0'} (got ${value})`);
  return value;
}

function isUnitId(value: string): value is UnitId {
  return (UNIT_IDS as readonly string[]).includes(value);
}

function rateToIntervalMs(rate: number): number {
  return Math.max(120, Math.round(1000 / Math.max(0.05, rate)));
}

function resolveProjectile(raw: RawProjectileConfig, label: string): ProjectileDefinition {
  return {
    style: raw.style,
    path: raw.path,
    speed: positive(raw.speed, `${label}.projectile.speed`),
    hitRadius: raw.hitRadius ?? 16,
    pierce: Math.max(0, Math.round(raw.pierce ?? 0)),
    pierceDamageRatio: raw.pierceDamageRatio ?? 0.6,
    splashRadius: Math.max(0, raw.splashRadius ?? 0),
    splashFalloff: Math.min(1, Math.max(0, raw.splashFalloff ?? 0.6)),
  };
}

function resolveAbilities(raw: RawUnitConfig): UnitAbilities {
  const abilities: UnitAbilities = {};
  const source = raw.abilities ?? {};

  if (source.barrierPulse) {
    abilities.barrierPulse = {
      amount: positive(source.barrierPulse.amount, `${raw.id}.barrierPulse.amount`),
      radius: positive(source.barrierPulse.radius, `${raw.id}.barrierPulse.radius`),
      everyMs: Math.round(positive(source.barrierPulse.everySec, `${raw.id}.barrierPulse.everySec`) * 1000),
      maxShield: positive(source.barrierPulse.maxShield, `${raw.id}.barrierPulse.maxShield`),
    };
  }
  if (source.procEveryN) {
    abilities.procEveryN = { n: Math.max(2, Math.round(source.procEveryN.n)), damageMultiplier: source.procEveryN.damageMultiplier };
  }
  if (source.hex) {
    abilities.hex = {
      durationMs: Math.round(source.hex.durationSec * 1000),
      attackSpeedMultiplier: source.hex.attackSpeedMultiplier,
      moveSpeedMultiplier: source.hex.moveSpeedMultiplier,
      damageTakenMultiplier: source.hex.damageTakenMultiplier,
      radius: source.hex.radius,
    };
  }
  if (source.charge) {
    abilities.charge = {
      idleMs: Math.round(source.charge.idleSec * 1000),
      damageMultiplier: source.charge.damageMultiplier,
      knockbackPx: source.charge.knockbackPx,
    };
  }
  if (source.regen) {
    abilities.regen = { percentPerSec: source.regen.percentPerSec, afterMs: Math.round(source.regen.afterSec * 1000) };
  }
  if (source.cleave) {
    abilities.cleave = {
      everyNth: Math.max(1, Math.round(source.cleave.everyNth)),
      radius: source.cleave.radius,
      damageRatio: source.cleave.damageRatio,
    };
  }
  if (source.deploy) {
    assert(isUnitId(source.deploy.unit), `${raw.id}.deploy.unit references unknown unit ${source.deploy.unit}`);
    abilities.deploy = {
      unit: source.deploy.unit,
      afterDistancePx: source.deploy.afterDistancePx,
      lifetimeMs: Math.round(source.deploy.lifetimeSec * 1000),
    };
  }
  if (source.phaseStep) {
    abilities.phaseStep = {
      everyMs: Math.round(source.phaseStep.everySec * 1000),
      searchRangePx: source.phaseStep.searchRangePx,
      invulnerableMs: Math.round(source.phaseStep.invulnerableSec * 1000),
    };
  }
  if (source.execute) {
    abilities.execute = { threshold: source.execute.thresholdPct / 100, damageMultiplier: source.execute.damageMultiplier };
  }
  if (source.lifesteal) {
    abilities.lifesteal = { ratio: source.lifesteal.ratio };
  }
  if (source.debuffImmune) {
    abilities.debuffImmune = true;
  }
  return abilities;
}

function resolveUnit(raw: RawUnitConfig, age: RawAgeConfig, bountyRatio: number, damageScale: number): UnitDefinition {
  assert(isUnitId(raw.id), `unknown unit id "${raw.id}" in age ${age.id}`);
  assert(UNIT_CLASSES.includes(raw.class), `${raw.id} has unknown class ${raw.class}`);
  const tags = raw.tags ?? [];
  const isRanged = raw.projectile !== undefined;
  const windupMs = Math.round(positive(raw.windupSec, `${raw.id}.windupSec`) * 1000);
  const attackIntervalMs = rateToIntervalMs(positive(raw.attackRate, `${raw.id}.attackRate`));
  assert(windupMs < attackIntervalMs, `${raw.id} windup must be shorter than its attack interval`);

  return {
    id: raw.id,
    name: raw.displayName,
    role: raw.role,
    unitClass: raw.class,
    age: age.id as AgeId,
    ageIndex: age.index,
    cost: Math.round(positive(raw.cost, `${raw.id}.cost`, raw.hidden === true)),
    spawnMs: Math.round(positive(raw.spawnSec, `${raw.id}.spawnSec`, raw.hidden === true) * 1000),
    maxHp: Math.round(positive(raw.hp, `${raw.id}.hp`)),
    damage: positive(raw.damage, `${raw.id}.damage`) * damageScale,
    attackIntervalMs,
    windupMs,
    attackRange: positive(raw.rangePx, `${raw.id}.rangePx`),
    moveSpeed: positive(raw.speed, `${raw.id}.speed`, true),
    bodyWidth: positive(raw.bodyWidth, `${raw.id}.bodyWidth`),
    heightPx: positive(raw.heightPx, `${raw.id}.heightPx`),
    bounty: Math.round(raw.cost * bountyRatio),
    tags,
    isRanged,
    isFlying: raw.class === 'flying' || tags.includes('flying'),
    isStationary: raw.speed <= 0 || tags.includes('stationary'),
    hidden: raw.hidden === true,
    projectile: raw.projectile ? resolveProjectile(raw.projectile, raw.id) : undefined,
    abilities: resolveAbilities(raw),
  };
}

function resolveTurret(raw: RawTurretConfig, ageId: string): TurretDefinition {
  assert(raw.levels.length === 3, `${ageId} turret must define exactly 3 levels (Mk I-III)`);
  assert(raw.levels[0]!.cost === null, `${ageId} turret Mk I must have cost null`);

  const levels = raw.levels.map((level, index) => {
    const next = raw.levels[index + 1];
    if (index > 0) {
      positive(level.cost, `${ageId}.turret.levels[${index}].cost`);
    }
    return {
      label: level.label,
      fullLabel: `${raw.displayName} ${level.label}`,
      upgradeCost: next ? (next.cost as number) : null,
      damage: positive(level.damage, `${ageId}.turret.levels[${index}].damage`),
      attackIntervalMs: rateToIntervalMs(level.attackRate),
      range: positive(level.rangePx, `${ageId}.turret.levels[${index}].rangePx`),
      pierce: level.pierce ?? 0,
      splashRadius: level.splashRadius ?? 0,
      chain: level.chain ?? 0,
      knockbackPx: level.knockbackPx ?? 0,
      slow: level.slow
        ? { durationMs: Math.round(level.slow.durationSec * 1000), moveSpeedMultiplier: level.slow.moveSpeedMultiplier }
        : undefined,
    };
  });

  for (let index = 1; index < levels.length; index += 1) {
    const prev = levels[index - 1]!;
    const curr = levels[index]!;
    assert(curr.damage >= prev.damage, `${ageId} turret level ${index + 1} must not deal less damage than level ${index}`);
    if (index >= 2) {
      assert(
        (curr.upgradeCost ?? Infinity) >= 0 && (raw.levels[index]!.cost ?? 0) > (raw.levels[index - 1]!.cost ?? 0),
        `${ageId} turret upgrade costs must increase per level`,
      );
    }
  }

  return { id: raw.id, name: raw.displayName, projectile: resolveProjectile(raw.projectile, `${ageId}.turret`), levels };
}

function turretDps(level: { damage: number; attackIntervalMs: number }): number {
  return level.damage * (1000 / level.attackIntervalMs);
}

function resolveAbility(raw: RawAbilityConfig, unitIds: Set<UnitId>, ageCount: number): AbilityDefinition {
  assert(ABILITY_IDS.includes(raw.id), `unknown ability ${raw.id}`);
  const summons = (raw.summonsByAge ?? []).map((entry, index) => {
    assert(isUnitId(entry.unit) && unitIds.has(entry.unit), `${raw.id}.summonsByAge[${index}] unknown unit ${entry.unit}`);
    return {
      unit: entry.unit as UnitId,
      count: entry.count,
      statScale: entry.statScale,
      lifetimeMs: Math.round(entry.lifetimeSec * 1000),
    };
  });
  if (raw.id === 'ancestral_echo') {
    assert(summons.length === ageCount, 'ancestral_echo must define one summon entry per age');
  }
  if (raw.barrierByAge) {
    assert(raw.barrierByAge.length === ageCount, `${raw.id}.barrierByAge must have one entry per age`);
  }
  if (raw.damageByAge) {
    assert(raw.damageByAge.length === ageCount, `${raw.id}.damageByAge must have one entry per age`);
  }

  return {
    id: raw.id,
    name: raw.displayName,
    hotkey: raw.hotkey,
    cost: positive(raw.cost, `${raw.id}.cost`),
    cooldownMs: Math.round(positive(raw.cooldownSec, `${raw.id}.cooldownSec`) * 1000),
    description: raw.description,
    durationMs: Math.round((raw.durationSec ?? 0) * 1000),
    radiusPx: raw.radiusPx ?? 0,
    moveSpeedBonus: raw.moveSpeedBonus ?? 0,
    attackSpeedBonus: raw.attackSpeedBonus ?? 0,
    targets: raw.targets ?? 0,
    barrierByAge: raw.barrierByAge ?? [],
    damageByAge: raw.damageByAge ?? [],
    delayMs: Math.round((raw.delaySec ?? 0) * 1000),
    slow: raw.slow ? { durationMs: Math.round(raw.slow.durationSec * 1000), multiplier: raw.slow.multiplier } : undefined,
    summonsByAge: summons,
    requiresTarget: raw.id === 'chrono_strike',
  };
}

export function resolveGameConfig(raw: RawGameConfig): ResolvedGameConfig {
  const meta = raw.meta;
  assert(meta.version.startsWith('2.'), `expected config version 2.x, got ${meta.version}`);
  const bountyRatio = Math.min(1.5, Math.max(0, meta.killBountyRatio));

  const rawAges = [...raw.ages].sort((a, b) => a.index - b.index);
  assert(rawAges.length === AGE_IDS.length, `expected ${AGE_IDS.length} ages`);

  const units = new Map<UnitId, UnitDefinition>();
  for (const age of rawAges) {
    assert(AGE_IDS[age.index] === age.id, `age at index ${age.index} must be ${AGE_IDS[age.index]}`);
    for (const rawUnit of age.units) {
      assert(!units.has(rawUnit.id as UnitId), `duplicate unit id ${rawUnit.id}`);
      units.set(rawUnit.id as UnitId, resolveUnit(rawUnit, age, bountyRatio, Math.max(0.1, meta.unitDamageScale ?? 1)));
    }
  }
  for (const id of UNIT_IDS) {
    assert(units.has(id), `missing unit definition ${id}`);
  }

  const ages: AgeDefinition[] = rawAges.map((age, index) => {
    const next = rawAges[index + 1];
    const roster = age.units.filter((unit) => !unit.hidden).map((unit) => unit.id as UnitId);
    assert(roster.length >= 3, `${age.id} must have at least three purchasable units`);
    const fortressMaxHp = meta.baseFortressHp + rawAges.slice(0, index + 1).reduce((sum, a) => sum + a.fortressHpBonus, 0);
    return {
      id: age.id as AgeId,
      index,
      label: age.displayName.replace(/\s+Age$/i, ''),
      fullName: age.displayName,
      tagline: age.tagline,
      advanceCost: next ? positive(next.advanceCost, `${next.id}.advanceCost`) : null,
      passiveIncome: positive(age.passiveIncome, `${age.id}.passiveIncome`),
      fortressMaxHp,
      unitRoster: roster,
      turret: resolveTurret(age.turret, age.id),
      accentColor: AGE_ACCENT_COLORS[age.id as AgeId],
    };
  });

  for (let index = 1; index < ages.length; index += 1) {
    const prevMax = ages[index - 1]!.turret.levels[2]!;
    const currBase = ages[index]!.turret.levels[0]!;
    assert(
      turretDps(currBase) > turretDps(prevMax),
      `${ages[index]!.id} Mk I turret must out-damage ${ages[index - 1]!.id} Mk III`,
    );
  }

  const counters = {} as Record<UnitClass, Record<UnitClass, number>>;
  for (const attacker of UNIT_CLASSES) {
    counters[attacker] = {} as Record<UnitClass, number>;
    for (const defender of UNIT_CLASSES) {
      counters[attacker][defender] = raw.counters[attacker]?.[defender] ?? 1;
    }
  }

  const unitIdSet = new Set(units.keys());
  const abilities = {} as Record<AbilityId, AbilityDefinition>;
  for (const rawAbility of raw.echo.abilities) {
    abilities[rawAbility.id] = resolveAbility(rawAbility, unitIdSet, ages.length);
  }
  for (const id of ABILITY_IDS) {
    assert(abilities[id], `missing echo ability ${id}`);
  }

  const doctrines = {} as Record<DoctrineId, DoctrineDefinition>;
  for (const d of raw.doctrines) {
    doctrines[d.id] = {
      id: d.id,
      name: d.displayName,
      summary: d.summary,
      tradeoff: d.tradeoff,
      frontlineHpMult: d.frontlineHpMult ?? 1,
      backlineDamageMult: d.backlineDamageMult ?? 1,
      echoCostMult: d.echoCostMult ?? 1,
      echoPotencyMult: d.echoPotencyMult ?? 1,
      echoGainMult: d.echoGainMult ?? 1,
      turretDamageMult: d.turretDamageMult ?? 1,
      fortressDamageMult: d.fortressDamageMult ?? 1,
      siegeDamageMult: d.siegeDamageMult ?? 1,
      turretRangeBonus: d.turretRangeBonus ?? 0,
      allHpMult: d.allHpMult ?? 1,
    };
  }
  assert(Object.keys(doctrines).length === 3, 'expected three doctrines');

  const difficulties = {} as Record<DifficultyId, DifficultyDefinition>;
  for (const d of raw.difficulties) {
    difficulties[d.id] = {
      id: d.id,
      name: d.displayName,
      description: d.description,
      decisionIntervalMs: positive(d.decisionIntervalMs, `${d.id}.decisionIntervalMs`),
      mistakeChance: d.mistakeChance,
      counterAwareness: d.counterAwareness,
      abilityUseChance: d.abilityUseChance,
      abilityReactionMs: d.abilityReactionMs,
      incomeMultiplier: d.incomeMultiplier,
      bankingDiscipline: d.bankingDiscipline,
      relicAwareness: d.relicAwareness,
    };
  }
  for (const id of DIFFICULTY_IDS) {
    assert(difficulties[id], `missing difficulty ${id}`);
  }

  const fortressDamageByClass = {} as Record<UnitClass, number>;
  const turretDamageVsClass = {} as Record<UnitClass, number>;
  for (const unitClass of UNIT_CLASSES) {
    fortressDamageByClass[unitClass] = meta.fortressDamageByClass[unitClass] ?? 1;
    turretDamageVsClass[unitClass] = meta.turretDamageVsClass[unitClass] ?? 1;
  }

  return {
    meta: {
      version: meta.version,
      baseFortressHp: positive(meta.baseFortressHp, 'meta.baseFortressHp'),
      startGold: positive(meta.startGold, 'meta.startGold', true),
      killBountyRatio: bountyRatio,
      maxQueue: Math.max(1, Math.round(meta.maxQueue)),
      populationCap: Math.max(4, Math.round(meta.populationCap)),
      worldWidth: meta.worldWidth,
      laneY: meta.laneY,
      playerBaseX: meta.playerBaseX,
      aiBaseX: meta.aiBaseX,
      baseTouchRangePx: meta.baseTouchRangePx,
      spawnOffsetPx: meta.spawnOffsetPx,
      minUnitSpacingPx: meta.minUnitSpacingPx,
      flyingHeightPx: meta.flyingHeightPx,
      doctrineAges: meta.doctrineAges,
      lateGame: {
        startMs: meta.lateGame.startSec * 1000,
        stackEveryMs: meta.lateGame.stackEverySec * 1000,
        fortressDamageBonusPerStack: meta.lateGame.fortressDamageBonusPerStack,
        turretDamagePenaltyPerStack: meta.lateGame.turretDamagePenaltyPerStack ?? 0,
        unitDamageBonusPerStack: meta.lateGame.unitDamageBonusPerStack ?? 0,
        sustainPenaltyPerStack: meta.lateGame.sustainPenaltyPerStack ?? 0,
        maxStacks: meta.lateGame.maxStacks,
      },
      lastStand: {
        hpThreshold: meta.lastStand.hpThreshold,
        cooldownMs: meta.lastStand.cooldownSec * 1000,
        defenders: meta.lastStand.defenders,
        lifetimeMs: meta.lastStand.lifetimeSec * 1000,
      },
      fortressDamageByClass,
      turretDamageVsClass,
    },
    counters,
    echo: {
      max: raw.echo.max,
      start: raw.echo.start,
      perKill: raw.echo.perKill,
      perKillSameOrHigherAge: raw.echo.perKillSameOrHigherAge,
      perEngagedUnitPerSec: raw.echo.perEngagedUnitPerSec,
      maxEngagedPerSec: raw.echo.maxEngagedPerSec,
      perFortressDamagePct: raw.echo.perFortressDamagePct,
      onAdvance: raw.echo.onAdvance,
      globalLockoutMs: raw.echo.globalLockoutSec * 1000,
      abilities,
    },
    relic: {
      x: raw.relic.x,
      radiusPx: raw.relic.radiusPx,
      captureRatePerSec: raw.relic.captureRatePerSec,
      extraUnitRateBonus: raw.relic.extraUnitRateBonus,
      maxRatePerSec: raw.relic.maxRatePerSec,
      incomeBonusRatio: raw.relic.incomeBonusRatio,
      echoPerSec: raw.relic.echoPerSec,
      surgeEveryMs: raw.relic.surgeEverySec * 1000,
      surgeShieldRatio: raw.relic.surgeShieldRatio,
    },
    doctrines,
    difficulties,
    ages,
    units: Object.fromEntries(units) as Record<UnitId, UnitDefinition>,
  };
}

export const GAME_CONFIG: ResolvedGameConfig = resolveGameConfig(rawGameConfig as RawGameConfig);
