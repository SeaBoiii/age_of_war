import { GAME_CONFIG } from '../config/resolveConfig';
import type { UnitClass, UnitId } from '../types';

export interface CodexEntry {
  title: string;
  ability: string;
  lore: string;
  tip: string;
}

export const CODEX: Record<UnitId, CodexEntry> = {
  militia_swordsman: {
    title: 'Shield of the Village',
    ability: 'Cheap, quick to muster and sturdy for its price.',
    lore: 'Farmers by spring, soldiers by harvest. Their round shields are painted with the colours of the hearth they swore to keep burning.',
    tip: 'Spam early to win the first clash, and to screen archers. Weak against Pike Guards.',
  },
  hedge_archer: {
    title: 'Watcher in the Hedgerow',
    ability: 'Long-range volleys that lead moving targets.',
    lore: 'Hedge archers learned their craft poaching in royal woods. Now the crown pays them to aim at the enemy instead.',
    tip: 'Keep them behind a frontline. Excellent against flying and light units; fragile against cavalry.',
  },
  pike_guard: {
    title: 'The Unbroken Hedge',
    ability: 'Reach weapon: strikes from behind an ally and hits fliers at full strength. Devastating to cavalry.',
    lore: 'A wall of iron points twice the height of a man. Horses refuse to charge it; wise generals refuse to ask them.',
    tip: 'The anchor of any Hearth army. Slow, so lead with Swordsmen and let the pikes arrive behind them.',
  },
  ward_acolyte: {
    title: 'Keeper of the Lantern Ward',
    ability: 'Every few seconds wraps the most wounded nearby ally in a luminous barrier.',
    lore: 'Acolytes swear never to strike first. Their wards have outlasted every blade raised against them.',
    tip: 'Pair with heavy frontliners: barriers stack with Aegis and keep expensive units alive.',
  },
  battlemage: {
    title: 'Scholar of the Violent Arts',
    ability: 'Arcane bolts splash nearby enemies; every fourth bolt strikes with double force.',
    lore: 'The academies teach theory. The battlefield teaches the Battlemage which theories survive.',
    tip: 'Magic ignores armour: aim them at heavy infantry. Protect them from cavalry.',
  },
  hexer: {
    title: 'Whisperer of Weakness',
    ability: 'Hexes clusters: hexed enemies attack and move slower and take 15% more damage.',
    lore: 'A hexer never raises her voice. She does not need to. The curse travels on the breath.',
    tip: 'Hex before a big push or a Chrono Strike to multiply the damage that follows.',
  },
  wolf_rider: {
    title: 'Howl at the Gates',
    ability: 'Charging strike: after a pause the next hit deals 2.5x damage and knocks the target back.',
    lore: 'The wolves choose their riders, never the reverse. Those who are chosen never walk again.',
    tip: 'Fast flankers that shred ranged lines and siege. Pikes and heavy infantry stop them cold.',
  },
  treant: {
    title: 'The Walking Grove',
    ability: 'Regenerates when not under attack; every third swing sweeps all nearby enemies.',
    lore: 'Old trees remember every axe. When the forest marches, it marches with a very long memory.',
    tip: 'A slow, enormous shield for your army. Magic and siege chew through bark; arrows barely scratch it.',
  },
  wyvern_skirmisher: {
    title: 'Fire Upon the Wind',
    ability: 'Flies over the lane and spits splash fire. Only reach weapons hit it at full strength.',
    lore: 'Wyverns are vain, greedy and terrible at taking orders. They are also excellent at setting things on fire.',
    tip: 'Punishes clumped infantry. Archers and gunners shoot it down quickly.',
  },
  runic_golem: {
    title: 'Hammer of the Forge',
    ability: 'Immune to slows and hexes; every second blow cleaves the enemies around its target.',
    lore: 'Twelve tons of stone and iron, animated by a single rune carved into its heart by a master who died finishing it.',
    tip: 'The best frontline in the Runeforge Age. Magic is its weakness.',
  },
  rune_gunner: {
    title: 'Lightning in a Barrel',
    ability: 'Rune-charged shots pierce through two additional enemies.',
    lore: 'The first rune rifles exploded more often than they fired. The current model only does so on Tuesdays.',
    tip: 'Fire down a column of enemies. Deadly against fliers and light infantry.',
  },
  siege_artificer: {
    title: 'Architect of Ruin',
    ability: 'Lobs splash bombs that wreck fortresses, and deploys a Sentry Totem once it has marched far enough.',
    lore: 'Artificers measure twice and detonate once. Usually.',
    tip: 'The fastest way to crack a fortress. Escort them: cavalry and light infantry hunt them down.',
  },
  sentry_totem: {
    title: 'The Iron Sentinel',
    ability: 'Deployed by Siege Artificers. Rapid-fire rune sparks; expires after fifteen seconds.',
    lore: 'A totem does not blink, sleep or retreat. It simply counts down, and fires.',
    tip: 'Free firepower; it fights wherever your Artificer planted it.',
  },
  portal_knight: {
    title: 'Step Between Stars',
    ability: 'Every few seconds phase-steps past the enemy frontline onto the nearest ranged or siege unit, briefly untouchable.',
    lore: 'Portal Knights train by walking through doors that are not there. The ones who hesitate are never seen again.',
    tip: 'Dives artillery and casters. Expensive: support the dive or lose the knight.',
  },
  starcaller: {
    title: 'Voice of the Falling Sky',
    ability: 'Calls down meteors that devastate a wide area.',
    lore: 'She asks the sky politely. The sky answers with rocks.',
    tip: 'Long-range area denial. Vulnerable to divers like the Portal Knight.',
  },
  void_reaper: {
    title: 'The Last Silence',
    ability: 'Executes wounded enemies for 2.2x damage and drains life with every strike.',
    lore: 'Where a Reaper walks, the battle grows quiet. It is not mercy. It is arithmetic.',
    tip: 'Sends wounded armies home in pieces. Heavy infantry hold it longer than anyone else.',
  },
};

export interface CounterSummary {
  strongVs: UnitClass[];
  weakVs: UnitClass[];
}

/** Derive strengths/weaknesses from the data-driven counter matrix. */
export function counterSummary(unitClass: UnitClass): CounterSummary {
  const counters = GAME_CONFIG.counters;
  const classes = Object.keys(counters) as UnitClass[];
  const strongVs = classes.filter((c) => (counters[unitClass][c] ?? 1) >= 1.25);
  const weakVs = classes.filter((c) => (counters[c][unitClass] ?? 1) >= 1.3);
  return { strongVs, weakVs };
}
