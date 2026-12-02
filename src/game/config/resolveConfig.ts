import rawGameConfig from './gameConfig.json';
import fortressSlots from './fortressSlots.json';
import type {
  RawAbilityConfig,
  RawAgeConfig,
  RawGameConfig,
  RawProjectileConfig,
  RawTurretConfig,
  RawUnitAbilities,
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
  type EliteDefinition,
  type FormationsDefinition,
  type ProjectileDefinition,
  type ResolvedGameConfig,
  type TurretDefinition,
  type TurretSlotPosition,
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

function resolveAbilities(raw: RawUnitConfig, source: RawUnitAbilities = raw.abilities ?? {}): UnitAbilities {
  const abilities: UnitAbilities = {};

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
      count: Math.max(1, Math.round(source.deploy.count ?? 1)),
      redeployMs: Math.round(Math.max(0, source.deploy.redeploySec ?? 0) * 1000),
    };
  }
  if (source.phaseStep) {
    abilities.phaseStep = {
      everyMs: Math.round(source.phaseStep.everySec * 1000),
      searchRangePx: source.phaseStep.searchRangePx,
      invulnerableMs: Math.round(source.phaseStep.invulnerableSec * 1000),
      target: source.phaseStep.target ?? 'backline',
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
  if (source.burnGround) {
    abilities.burnGround = {
      durationMs: Math.round(positive(source.burnGround.durationSec, `${raw.id}.burnGround.durationSec`) * 1000),
      dpsRatio: positive(source.burnGround.dpsRatio, `${raw.id}.burnGround.dpsRatio`),
      radius: positive(source.burnGround.radius, `${raw.id}.burnGround.radius`),
    };
  }
  if (source.hexBurn) {
    abilities.hexBurn = { dpsRatio: positive(source.hexBurn.dpsRatio, `${raw.id}.hexBurn.dpsRatio`) };
  }
  if (source.rootOnCleave) {
    abilities.rootOnCleave = { durationMs: Math.round(positive(source.rootOnCleave.durationSec, `${raw.id}.rootOnCleave.durationSec`) * 1000) };
  }
  return abilities;
}

function resolveUnit(raw: RawUnitConfig, age: RawAgeConfig, bountyRatio: number, damageScale: number, speedScale = 1): UnitDefinition {
  assert(isUnitId(raw.id), `unknown unit id "${raw.id}" in age ${age.id}`);
  assert(UNIT_CLASSES.includes(raw.class), `${raw.id} has unknown class ${raw.class}`);
  const tags = raw.tags ?? [];
  const isRanged = raw.projectile !== undefined;
  const windupMs = Math.round(positive(raw.windupSec, `${raw.id}.windupSec`) * 1000);
  const attackIntervalMs = rateToIntervalMs(positive(raw.attackRate, `${raw.id}.attackRate`));
  assert(windupMs < attackIntervalMs, `${raw.id} windup must be shorter than its attack interval`);
  // Elite units field their upgraded stats and abilities: they can only be recruited once unlocked.
  const elite = raw.elite;
  let eliteDef: EliteDefinition | undefined;
  if (elite) {
    assert(raw.hidden !== true, `${raw.id}: hidden units cannot be elite`);
    assert(positive(elite.cost, `${raw.id}.elite.cost`) > raw.cost, `${raw.id}.elite.cost must exceed the base cost`);
    positive(elite.unlockCost, `${raw.id}.elite.unlockCost`);
    assert(elite.hpMult >= 1 && elite.damageMult >= 1, `${raw.id}.elite multipliers must not weaken the unit`);
    eliteDef = { unlockCost: Math.round(elite.unlockCost), baseCost: raw.cost, abilityName: elite.abilityName, abilityText: elite.abilityText, icon: elite.icon };
  }
  const cost = elite ? elite.cost : raw.cost;
  const hpMult = elite?.hpMult ?? 1;
  const damageMult = elite?.damageMult ?? 1;

  return {
    id: raw.id,
    name: raw.displayName,
    role: raw.role,
    unitClass: raw.class,
    age: age.id as AgeId,
    ageIndex: age.index,
    cost: Math.round(positive(cost, `${raw.id}.cost`, raw.hidden === true)),
    spawnMs: Math.round(positive(raw.spawnSec, `${raw.id}.spawnSec`, raw.hidden === true) * 1000),
    maxHp: Math.round(positive(raw.hp, `${raw.id}.hp`) * hpMult),
    damage: positive(raw.damage, `${raw.id}.damage`) * damageScale * damageMult,
    attackIntervalMs,
    windupMs,
    attackRange: positive(raw.rangePx, `${raw.id}.rangePx`),
    moveSpeed: positive(raw.speed, `${raw.id}.speed`, true) * speedScale,
    bodyWidth: positive(raw.bodyWidth, `${raw.id}.bodyWidth`),
    heightPx: positive(raw.heightPx, `${raw.id}.heightPx`),
    bounty: Math.round(cost * bountyRatio),
    tags,
    isRanged,
    isFlying: raw.class === 'flying' || tags.includes('flying'),
    isStationary: raw.speed <= 0 || tags.includes('stationary'),
    hidden: raw.hidden === true,
    projectile: raw.projectile ? resolveProjectile(raw.projectile, raw.id) : undefined,
    abilities: resolveAbilities(raw, { ...(raw.abilities ?? {}), ...(elite?.abilities ?? {}) }),
    elite: eliteDef,
  };
}

function resolveTurret(raw: RawTurretConfig, ageId: string, ageIndex: number, line: number, scale = { damage: 1, range: 1, upgradeCost: 1 }): TurretDefinition {
  const where = `${ageId}.turrets.${raw.id}`;
  assert(raw.levels.length === 3, `${where} must define exactly 3 levels (Mk I-III)`);
  assert(raw.levels[0]!.cost === null, `${where} Mk I must have cost null`);
  assert(['marksman', 'barrage', 'rapid'].includes(raw.role), `${where} has unknown role ${raw.role}`);
  assert(!(raw.role === 'barrage' && raw.canHitFlying), `${where}: barrage turrets lob shells and cannot hit flyers`);

  const levels = raw.levels.map((level, index) => {
    const next = raw.levels[index + 1];
    if (index > 0) {
      positive(level.cost, `${ageId}.turret.levels[${index}].cost`);
    }
    return {
      label: level.label,
      fullLabel: `${raw.displayName} ${level.label}`,
      upgradeCost: next ? Math.max(1, Math.round(((next.cost as number) * scale.upgradeCost) / 5) * 5) : null,
      damage: positive(level.damage, `${ageId}.turret.levels[${index}].damage`) * scale.damage,
      attackIntervalMs: rateToIntervalMs(level.attackRate),
      range: Math.round(positive(level.rangePx, `${ageId}.turret.levels[${index}].rangePx`) * scale.range),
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

  const bonusVs: Partial<Record<UnitClass, number>> = {};
  for (const [unitClass, mult] of Object.entries(raw.bonusVs ?? {})) {
    assert(UNIT_CLASSES.includes(unitClass as UnitClass), `${where}.bonusVs has unknown class ${unitClass}`);
    bonusVs[unitClass as UnitClass] = positive(mult, `${where}.bonusVs.${unitClass}`);
  }
  return {
    id: raw.id,
    name: raw.displayName,
    role: raw.role,
    description: raw.description,
    age: ageId as AgeId,
    ageIndex,
    line,
    buildCost: Math.round(positive(raw.buildCost, `${where}.buildCost`)),
    aim: raw.aim,
    targeting: raw.targeting,
    canHitFlying: raw.canHitFlying,
    bonusVs,
    projectile: resolveProjectile(raw.projectile, where),
    levels,
  };
}

function resolveSlots(ageId: string, max: number): TurretSlotPosition[] {
  const table = fortressSlots as unknown as Record<string, TurretSlotPosition[] | string>;
  const slots = table[ageId];
  assert(Array.isArray(slots) && slots.length >= max, `fortressSlots.json must define ${max} turret slots for ${ageId}`);
  return (slots as TurretSlotPosition[]).slice(0, max).map((slot, index) => ({
    x: Number(slot.x),
    h: positive(slot.h, `fortressSlots.${ageId}[${index}].h`),
  }));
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

function resolveFormations(raw: RawGameConfig['meta']['formations']): FormationsDefinition {
  const pair = (value: [number, number] | undefined, label: string): [number, number] => {
    assert(Array.isArray(value) && value.length === 2, `meta.formations.${label} must be a [formation, grand] pair`);
    return [positive(value[0], `meta.formations.${label}[0]`), positive(value[1], `meta.formations.${label}[1]`)];
  };
  if (!raw) {
    // No formations configured: one rank, and groups never large enough to form.
    return {
      ranks: 1, rankSpacingPx: 0, rankSwitchCooldownMs: 1000, linkPx: 0, minUnits: 1e9, grandUnits: 1e9, tickMs: 1000,
      shieldWall: { minGuards: 1e9, damageTaken: [1, 1] },
      volleyLine: { minRanged: 1e9, minMelee: 1e9, attackSpeed: [1, 1] },
      spearhead: { minRaiders: 1e9, damage: [1, 1], moveSpeed: [1, 1] },
    };
  }
  assert(raw.minUnits >= 2 && raw.grandUnits > raw.minUnits, 'meta.formations: grandUnits must exceed minUnits (>= 2)');
  return {
    ranks: Math.max(1, Math.min(5, Math.round(raw.ranks))),
    rankSpacingPx: Math.max(0, raw.rankSpacingPx),
    rankSwitchCooldownMs: Math.round(Math.max(0.1, raw.rankSwitchCooldownSec) * 1000),
    linkPx: positive(raw.linkPx, 'meta.formations.linkPx'),
    minUnits: Math.round(raw.minUnits),
    grandUnits: Math.round(raw.grandUnits),
    tickMs: Math.round(Math.max(0.05, raw.tickSec) * 1000),
    shieldWall: { minGuards: Math.round(raw.shieldWall.minGuards), damageTaken: pair(raw.shieldWall.damageTaken, 'shieldWall.damageTaken') },
    volleyLine: {
      minRanged: Math.round(raw.volleyLine.minRanged),
      minMelee: Math.round(raw.volleyLine.minMelee),
      attackSpeed: pair(raw.volleyLine.attackSpeed, 'volleyLine.attackSpeed'),
    },
    spearhead: {
      minRaiders: Math.round(raw.spearhead.minRaiders),
      damage: pair(raw.spearhead.damage, 'spearhead.damage'),
      moveSpeed: pair(raw.spearhead.moveSpeed, 'spearhead.moveSpeed'),
    },
  };
}

export function resolveGameConfig(raw: RawGameConfig): ResolvedGameConfig {
  const meta = raw.meta;
  assert(meta.version.startsWith('3.'), `expected config version 3.x, got ${meta.version}`);
  const bountyRatio = Math.min(1.5, Math.max(0, meta.killBountyRatio));

  const rawAges = [...raw.ages].sort((a, b) => a.index - b.index);
  assert(rawAges.length === AGE_IDS.length, `expected ${AGE_IDS.length} ages`);

  const units = new Map<UnitId, UnitDefinition>();
  for (const age of rawAges) {
    assert(AGE_IDS[age.index] === age.id, `age at index ${age.index} must be ${AGE_IDS[age.index]}`);
    for (const rawUnit of age.units) {
      assert(!units.has(rawUnit.id as UnitId), `duplicate unit id ${rawUnit.id}`);
      units.set(rawUnit.id as UnitId, resolveUnit(rawUnit, age, bountyRatio, Math.max(0.1, meta.unitDamageScale ?? 1), Math.max(0.25, meta.unitSpeedScale ?? 1)));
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
      turrets: (() => {
        assert(Array.isArray(age.turrets) && age.turrets.length >= 3, `${age.id} must offer at least three turret types`);
        const scale = {
          damage: Math.max(0.1, raw.meta.turretDamageScale ?? 1),
          range: Math.max(0.5, raw.meta.turretRangeScale ?? 1),
          upgradeCost: Math.max(0.1, raw.meta.turretUpgradeCostScale ?? 1),
        };
        return age.turrets.map((turret, line) => resolveTurret(turret, age.id, index, line, scale));
      })(),
      turretSlots: resolveSlots(age.id, raw.meta.turretSlots.max),
      accentColor: AGE_ACCENT_COLORS[age.id as AgeId],
    };
  });

  // Every turret line must keep its value across ages: a new age's Mk I out-damages the
  // previous age's Mk III of the same line, so rebuilding after advancing is always an upgrade.
  for (let index = 1; index < ages.length; index += 1) {
    const prev = ages[index - 1]!.turrets;
    const curr = ages[index]!.turrets;
    for (let line = 0; line < Math.min(prev.length, curr.length); line += 1) {
      assert(prev[line]!.role === curr[line]!.role, `${ages[index]!.id} turret line ${line} must keep the ${prev[line]!.role} role`);
      assert(
        turretDps(curr[line]!.levels[0]!) > turretDps(prev[line]!.levels[2]!),
        `${curr[line]!.id} Mk I must out-damage ${prev[line]!.id} Mk III`,
      );
      assert(curr[line]!.buildCost > prev[line]!.buildCost, `${curr[line]!.id} must cost more than ${prev[line]!.id}`);
    }
  }
  const turretSlotsMeta = raw.meta.turretSlots;
  assert(turretSlotsMeta.initial >= 1 && turretSlotsMeta.max <= 5 && turretSlotsMeta.initial <= turretSlotsMeta.max, 'meta.turretSlots must allow 1..5 slots');
  assert(turretSlotsMeta.unlockCosts.length >= turretSlotsMeta.max - turretSlotsMeta.initial, 'meta.turretSlots.unlockCosts must price every extra slot');
  for (let k = 1; k < turretSlotsMeta.unlockCosts.length; k += 1) {
    assert(turretSlotsMeta.unlockCosts[k]! > turretSlotsMeta.unlockCosts[k - 1]!, 'turret slot prices must increase');
  }
  const turrets: Record<string, TurretDefinition> = {};
  for (const age of ages) {
    for (const turret of age.turrets) {
      assert(!turrets[turret.id], `duplicate turret id ${turret.id}`);
      turrets[turret.id] = turret;
    }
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
      fortifyDrive: d.fortifyDrive ?? 1,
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
      ageGatesMs: (meta.ageGatesSec ?? []).map((sec) => Math.max(0, sec * 1000)),
      ageCatchUp: {
        sides: (meta.ageCatchUp?.sides ?? []).filter((side) => side === 'player' || side === 'ai'),
        behindDiscount: Math.min(0.9, Math.max(0, meta.ageCatchUp?.behindDiscount ?? 0)),
        decayMs: Math.max(1, (meta.ageCatchUp?.decaySec ?? 1e6) * 1000),
        minCostFraction: Math.min(1, Math.max(0.05, meta.ageCatchUp?.minCostFraction ?? 1)),
      },
      formations: resolveFormations(meta.formations),
      bastion: { untilMs: Math.max(0, (meta.bastion?.untilSec ?? 0) * 1000), floorRatio: Math.min(0.9, Math.max(0, meta.bastion?.floorRatio ?? 0)) },
      drills: {
        maxRanks: Math.max(0, Math.floor(meta.drills?.maxRanks ?? 0)),
        baseCost: Math.max(1, meta.drills?.baseCost ?? 1000),
        costGrowth: Math.max(1, meta.drills?.costGrowth ?? 1.5),
        damagePerRank: Math.max(0, meta.drills?.damagePerRank ?? 0),
        hpPerRank: Math.max(0, meta.drills?.hpPerRank ?? 0),
      },
      ageWard: {
        startMultiplier: Math.min(1, Math.max(0.05, meta.ageWard?.startMultiplier ?? 1)),
        fullAtMs: Math.max(1, (meta.ageWard?.fullAtSec ?? 1) * 1000),
      },
      lateGame: {
        startMs: meta.lateGame.startSec * 1000,
        stackEveryMs: meta.lateGame.stackEverySec * 1000,
        fortressDamageBonusPerStack: meta.lateGame.fortressDamageBonusPerStack,
        turretDamagePenaltyPerStack: meta.lateGame.turretDamagePenaltyPerStack ?? 0,
        unitDamageBonusPerStack: meta.lateGame.unitDamageBonusPerStack ?? 0,
        sustainPenaltyPerStack: meta.lateGame.sustainPenaltyPerStack ?? 0,
        incomeBonusPerStack: meta.lateGame.incomeBonusPerStack ?? 0,
        momentumPerStack: meta.lateGame.momentumPerStack ?? 0,
        maxStacks: meta.lateGame.maxStacks,
      },
      catchUp: {
        homeBountyBonus: Math.max(0, meta.catchUp?.homeBountyBonus ?? 0),
        homeZoneRatio: Math.max(0, Math.min(0.5, meta.catchUp?.homeZoneRatio ?? 0)),
      },
      lastStand: {
        hpThreshold: meta.lastStand.hpThreshold,
        cooldownMs: meta.lastStand.cooldownSec * 1000,
        defenders: meta.lastStand.defenders,
        lifetimeMs: meta.lastStand.lifetimeSec * 1000,
      },
      fortressDamageByClass,
      turretDamageVsClass,
      turretSlots: {
        initial: turretSlotsMeta.initial,
        max: turretSlotsMeta.max,
        unlockCosts: turretSlotsMeta.unlockCosts.map((c) => Math.round(c)),
        sellRefund: Math.max(0, Math.min(1, turretSlotsMeta.sellRefund)),
      },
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
    turrets,
  };
}

export const GAME_CONFIG: ResolvedGameConfig = resolveGameConfig(rawGameConfig as RawGameConfig);
