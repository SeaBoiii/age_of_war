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
  firepot_thrower: {
    title: 'Ash on the Wind',
    ability: 'Lobs blazing clay pots that burst in a splash. Siege class: deals heavy damage to fortresses.',
    lore: 'Hearth charcoal-burners turned their trade to war, sealing pitch and embers into clay and teaching the village boys to throw them far.',
    tip: 'Send them behind a shield line to crack walls early. Easy prey for cavalry and archers.',
  },
  spellblade: {
    title: 'The Singing Edge',
    ability: 'Fast rune-sword strikes; every third blow is empowered for 80% more damage.',
    lore: 'Spellblades etch a single rune into their sword and spend their lives learning to let it sing at the right moment.',
    tip: 'A nimble frontliner that shreds archers and casters. Avoid trading with heavy infantry.',
  },
  spirit_shaman: {
    title: 'Voice of the Old Wood',
    ability: 'Spirit bolts that splash and entangle: enemies hit attack and move slower and take more damage.',
    lore: 'Shamans wear the antlers of the first stag of winter and speak to the spirits that sleep inside the roots.',
    tip: 'Pair with wolf riders: entangled lines cannot escape the charge. Keep them behind the treants.',
  },
  gyrocopter: {
    title: 'Brass Hornet',
    ability: 'Flying gunship: rapid twin-gun fire from above, out of reach of most melee.',
    lore: 'Runeforge tinkers bolted a rune-engine to a rotor mast and found a volunteer brave or foolish enough to sit beneath it.',
    tip: 'Dominates ground-only armies. Archers, rapid-fire turrets and reach weapons bring it down fast.',
  },
  comet_lancer: {
    title: 'The Falling Star',
    ability: 'Star-sled cavalry: after a short pause its first strike is a charge for 2.4x damage that knocks foes back.',
    lore: 'Comet lancers ride sleds cut from fallen stars, and claim to choose their targets by the light of their own trail.',
    tip: 'Charge into casters and ranged lines. Pike-style heavies and slows blunt the charge.',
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

export interface TurretCodexEntry {
  title: string;
  lore: string;
  tip: string;
}

/** Flavour for every turret design. Mechanics come from the config so the Codex can never drift from the game. */
export const TURRET_CODEX: Record<string, TurretCodexEntry> = {
  ballista: {
    title: 'The Long Bolt',
    lore: 'Hearth carpenters strung the first ballista with braided horsehair. It still creaks a warning before every shot.',
    tip: 'Your longest reach in the Hearth Age. Build it early to punish anything that lingers near your walls.',
  },
  stone_thrower: {
    title: 'Counterweight and Courage',
    lore: 'A sack of river stones, a beam of oak and a good deal of shouting. Crude, loud and surprisingly accurate.',
    tip: 'Seeks out packed ranks. Pair it with a frontline that holds enemies in place. It cannot hit flyers.',
  },
  volley_loft: {
    title: 'Many Hands, One Sky',
    lore: 'Archers who could no longer march took to the lofts, and found the view improved their aim.',
    tip: 'Rapid volleys that hunt flyers and riders first. The answer to early cavalry rushes.',
  },
  runed_ballista: {
    title: 'Bolts that Remember',
    lore: 'Each bolt is etched with a rune of binding. Struck foes feel their legs grow heavy, as if the ground itself held them.',
    tip: 'Slows its target and later pierces the line. Buys your army time to win the fight in front of it.',
  },
  ember_font: {
    title: 'The Hungry Brazier',
    lore: 'The font is fed with oil and old spellbooks. It returns the favour by spitting living embers at the enemy.',
    tip: 'Splash damage into crowds. Devastating against swarms of light infantry. It cannot hit flyers.',
  },
  frost_spire: {
    title: 'Winter Kept in Glass',
    lore: 'Arcane wardens grew the spire from a single frozen tear. It hums when flyers pass overhead.',
    tip: 'Rapid frost motes slow everything they touch and shred flyers. Strong in any slot.',
  },
  thunder_harpoon: {
    title: 'Storm on a Rope',
    lore: 'Beast-age hunters learned to throw lightning by tying it to a harpoon and letting the storm do the rest.',
    tip: 'Chains lightning between nearby foes and knocks them back, breaking charges at the gate.',
  },
  boulder_sling: {
    title: 'The Old Wood Throws',
    lore: 'A sapling bent over a hundred winters. Release the vine and the forest throws a boulder for you.',
    tip: 'Heavy splash against massed ground armies. Use marksman or rapid turrets to cover the sky.',
  },
  thorn_spitter: {
    title: 'The Bloom that Bites',
    lore: 'Fed on bone meal and spite, the spitter blooms only in battle and spits thorns as long as daggers.',
    tip: 'A rapid, flyer-hunting turret. Wyverns and riders melt in front of it.',
  },
  runecannon: {
    title: 'Thunder in Iron',
    lore: 'Runeforge smiths poured the barrel in one night and quenched it in a river that still steams.',
    tip: 'Bursting shells with excellent reach. A dependable core for any Runeforge wall.',
  },
  rocket_battery: {
    title: 'A Rack of Bad Ideas',
    lore: 'Twelve rune-rockets, one fuse, and an engineer standing a respectful distance away.',
    tip: 'Saturates the lane with explosive barrages. It cannot hit flyers, so cover it with a coil or a cannon.',
  },
  storm_coil: {
    title: 'Captured Lightning',
    lore: 'The coil drinks storms and spits them back as chained arcs. Its keepers wear rubber boots and nervous smiles.',
    tip: 'Rapid chain lightning that jumps through crowds and swats flyers out of the sky.',
  },
  starfall_prism: {
    title: 'A Focused Star',
    lore: 'Astral artisans ground a fallen star into a lens. What it sees, it burns.',
    tip: 'A starlight beam that bursts on impact. It melts heavy armour and siege engines before they reach the gate.',
  },
  nova_mortar: {
    title: 'Small Suns, Delivered',
    lore: 'Each shell carries a sliver of a newborn star. Crews paint a tally of craters on the barrel.',
    tip: 'The heaviest barrage in the game. Clears massed ground armies, but leaves the sky to others.',
  },
  void_lance: {
    title: 'The Quiet Needle',
    lore: 'The lance fires nothing at all: it simply removes a little of the world in a straight line.',
    tip: 'Rapid void bolts that pierce the line and hunt flyers first. Pair with a mortar to cover every threat.',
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
