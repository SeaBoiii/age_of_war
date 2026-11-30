import { GAME_CONFIG } from '../../src/game/config/resolveConfig';

// Rough cost-efficiency of turrets versus each age's units (DPS per 100 gold, effective HP per 100 gold).
for (const age of GAME_CONFIG.ages) {
  console.log(`\n== ${age.fullName}`);
  for (const id of age.unitRoster) {
    const u = GAME_CONFIG.units[id];
    if (!u.cost) continue;
    const dps = (u.damage * 1000) / u.attackIntervalMs;
    console.log(`  unit   ${id.padEnd(18)} cost ${String(u.cost).padStart(4)}  dps ${dps.toFixed(0).padStart(4)}  dps/100g ${((dps / u.cost) * 100).toFixed(1).padStart(5)}  hp/100g ${((u.maxHp / u.cost) * 100).toFixed(0).padStart(4)}`);
  }
  for (const t of age.turrets) {
    let invested = t.buildCost;
    t.levels.forEach((l, i) => {
      const dps = (l.damage * 1000) / l.attackIntervalMs;
      console.log(`  turret ${(t.id + ' Mk' + (i + 1)).padEnd(18)} inv  ${String(invested).padStart(4)}  dps ${dps.toFixed(0).padStart(4)}  dps/100g ${((dps / invested) * 100).toFixed(1).padStart(5)}  range ${l.range} splash ${l.splashRadius} pierce ${l.pierce} chain ${l.chain}`);
      invested += l.upgradeCost ?? 0;
    });
  }
}
console.log('\nslot unlocks', GAME_CONFIG.meta.turretSlots.unlockCosts, 'lane', GAME_CONFIG.meta.aiBaseX - GAME_CONFIG.meta.playerBaseX);
