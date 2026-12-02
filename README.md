# Age of War: Echoes — Chronicles of Ascension

An original single-lane strategy game for the browser. Two strongholds face each other across one long battlefield; you recruit warriors, push the front line, seize the relic at the centre, call on Echo commands and lead your civilisation through five fantasy ages until one fortress falls.

![Main menu](docs/screenshots/main-menu.webp)

No account, server or install is needed: it runs entirely in the browser and saves progress locally. Once `main` is deployed, the game is served from GitHub Pages at `https://seaboiii.github.io/age_of_war/`.

## Highlights

- **Five ages, fully re-forged.** Hearth, Arcane, Beast, Runeforge and Astral each bring their own four-unit roster, fortress, three turret designs and living battlefield. Each side's half of the field shows its own age, so a lopsided war looks lopsided.
- **A journey through the ages.** Ages open on a shared timetable and every age costs its full price, so when to ascend is a real decision. Fortresses are warded early on and cannot fall before 10:00, and an AI that falls an age behind gets a catch-up discount (never below half price). Veteran Drills give gold a use in the final age.
- **Ranks, formations and elites.** Warriors march up to three abreast and lock into a Shield Wall, Volley Line or Spearhead when four or more fight together (a grand formation at eight). Each age's elite warrior is unlocked once per age: stronger, pricier and with a new ability.
- **A battlefield to scroll.** The lane is about one and a half screens wide. Drag, scroll or use the keys to pan the camera, follow the front line, or jump anywhere with the lane map.
- **Turrets in support.** Every age offers a marksman, a barrage and a rapid-fire turret, each upgradable Mk I → III, and designs from earlier ages stay buildable as cheaper options. Open up to five turret slots on your fortress (new slots rise as platform towers); turrets slow an attack, but armies win wars.
- **Watch a Battle.** Pick two AI commanders and watch them fight at 1×, 2× or 4× speed, with a live War Chronicle narrating every recruit, turret, age and Echo command.
- **Pre-rendered 2.5D art.** Every unit, fortress, turret, relic and environment layer is rendered in Blender by reproducible scripts, then packed into WebP atlases. Thirteen warriors are painted characters (Codex concepts rebuilt in 3D with SAM 3) on CC0 KayKit skeletons and clips, carrying weapons cut from the paintings; the militia swordsman, treant, runic golem, gyrocopter and comet sled are textured models generated for this project; the wolf rider's Barbarian rides a CC0 Quaternius wolf and the wyvern skirmisher is a realistic CC-BY wyvern (see [credits](#originality-and-credits)); the remaining units are procedural Blender models. Every age's stronghold and its turret towers are built from CC0 KayKit castle pieces in that age's palette (violet arcane stone, mossy beast hold around a living tree, basalt forge, marble citadel on a floating island), and the battlefields are wooded with CC0 Quaternius trees and KayKit village and forge buildings.
- **Skeletal animation tied to the simulation.** Units walk, strike, flinch and fall using full-body skeletal clips (walk cycles, one- and two-handed swings, crossbow and rifle shots, spellcasts, throws, deaths). The strike frame lands exactly when the simulation applies damage. Fortresses crack through damage stages and collapse in a closing cinematic.
- **Echo commands.** Four age-themed powers (rally, shield, summon, telegraphed strike) fuelled by Echo Energy earned in battle, with cooldowns and an anti-spam lockout. The AI plays by the same rules.
- **The relic, doctrines and a late game that always resolves.** Hold the centre for income and Echo, pick a doctrine with real trade-offs, and Siege Fervor guarantees that no war lasts forever.
- **Adaptive AI** with four documented difficulty levels, validated by a headless AI-vs-AI benchmark.
- **A modern game interface**: chunky outlined display type, glossy bevelled buttons with a pressable lip, slate-and-gold panels with gilded corner ornaments, a painted logo and splash screen, painted menu and Echo command icons, age crests, painted skies and loading key art, Blender-rendered resource icons and turret portraits, illustrated unit cards and cooldown rings, with layouts for desktop, phone landscape and phone portrait.
- **Two soundtracks**: the original *Echoes* score (an energetic, per-age electronic theme synthesised with the Web Audio API) or the licensed track *Glorious Morning* by Waterflame, selectable in Settings. Every sound effect is synthesised.

## Screenshots

| | |
|---|---|
| ![Hearth Age](docs/screenshots/hearth-age.webp) | ![Arcane vs Hearth](docs/screenshots/arcane-vs-hearth.webp) |
| Hearth Age: the opening clash at the relic | Each side's half of the battlefield shows its own age |
| ![Beast Age](docs/screenshots/beast-age.webp) | ![Runeforge Age](docs/screenshots/runeforge-age.webp) |
| Beast Age: wolf riders, treants and wyverns | Runeforge Age: golems, rune gunners and runecannons |
| ![Astral Age](docs/screenshots/astral-age.webp) | ![Echo command](docs/screenshots/echo-command.webp) |
| Astral Age with Aurora Shell (Aegis) active | Starfall Fracture (Chrono Strike) landing |
| ![Fortress collapse](docs/screenshots/fortress-collapse.webp) | ![Results](docs/screenshots/results.webp) |
| The enemy stronghold collapses | Results: stats, fortifications, spoils of war and honours |
| ![Fortifications](docs/screenshots/fortifications.webp) | ![Codex turrets](docs/screenshots/codex-turrets.webp) |
| Five-slot fortifications panel (Runeforge Age) | The Codex lists all 15 turrets with Mk I–III stats |
| ![Watch a Battle](docs/screenshots/watch-mode.webp) | |
| Watch a Battle: Nightmare vs Veteran with the War Chronicle | |

Phone layouts: a compact HUD in landscape, and a full-screen menu with the command deck below the battlefield in portrait.

| | | |
|---|---|---|
| ![Phone landscape](docs/screenshots/phone-landscape.webp) | ![Phone portrait menu](docs/screenshots/phone-portrait-menu.webp) | ![Phone portrait battle](docs/screenshots/phone-portrait-battle.webp) |

## How to play

Destroy the enemy fortress before yours falls. Every battle starts with both sides in the Hearth Age, whatever your progress (only the Underdog challenge starts the enemy one age ahead). Gold trickles in every second and grows with each age; defeating enemies pays a bounty. Spend it on warriors, turrets or advancing to the next age.

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Recruit a unit (or unlock a locked elite) | `1`–`4` | Tap a unit card |
| Advance to the next age (in the final age: train Veteran Drills) | `E` | Ascend / Drills plaque |
| Pan the battlefield | `A` / `D` or `←` / `→` | Drag the battlefield, or scroll the mouse wheel |
| Jump to your stronghold / the enemy's | `Home` / `End` | Home button on the lane map / tap the lane map |
| Follow the front line | `C` | Eye button on the lane map |
| Open the turrets panel | `T` (then `1`–`5` picks a slot) | Turrets plaque |
| Rally / Aegis / Ancestral Echo | `Q` / `W` / `R` | Echo command orbs |
| Chrono Strike | `F` to aim, then `F`, `Enter`, `Space` or click to fire | Tap the orb, then tap the battlefield |
| Cancel aiming | `Esc` or right-click | Tap the orb again |
| Pause / close dialogs | `Esc` | Pause button |
| March from the main menu | `Enter` | Play |

Shortcuts are ignored while typing or while a dialog or the pause menu is open. Hover (or focus) a unit card to see its stats, counters and, for elites, the elite ability.

The battlefield is 3,000 px wide, about one and a half times the 1,920 px view, so the battle opens on your stronghold and a short scroll finds the enemy's. The camera glides with inertia after a drag, follows the front line when asked (Watch a Battle and the attract mode follow it automatically), and the lane map at the top shows both armies, the relic and your current view. Chrono Strike aims on release, so a drag never fires it by accident. Sound is panned and softened by where it happens relative to the camera.

### The five ages

| Age | Units | Turrets (marksman / barrage / rapid) | Opens at | Advance cost | Income | Fortress HP |
|---|---|---|---|---|---|---|
| Hearth | Militia Swordsman, Hedge Archer, Pike Guard, Firepot Thrower | Ballista, Stone Thrower, Volley Loft | start | — | 6/s | 2,000 |
| Arcane | Ward Acolyte, Battlemage, Hexer, Spellblade | Runed Ballista, Ember Font, Frost Spire | 1:30 | 220 | 11/s | 3,000 |
| Beast | Wolf Rider, Treant, Wyvern Skirmisher, Spirit Shaman | Thunder Harpoon, Boulder Sling, Thorn Spitter | 3:30 | 500 | 21/s | 4,600 |
| Runeforge | Runic Golem, Rune Gunner, Siege Artificer, Gyrocopter | Runecannon, Rocket Battery, Storm Coil | 5:30 | 1,000 | 40/s | 7,000 |
| Astral | Portal Knight, Starcaller, Void Reaper, Comet Lancer | Starfall Prism, Nova Mortar, Void Lance | 7:30 | 2,000 | 76/s | 10,400 |

Units belong to classes (light, heavy, ranged, cavalry, flying, siege, support, magic) with a counter matrix: pikes brace against cavalry, archers punish slow infantry, only some units can reach flyers, and siege engines wreck walls. Enemies defeated in your own third of the lane pay a 25% bigger bounty, so a side that falls behind can recover.

### Ranks, formations and elite warriors

- **Ranks.** Ground warriors march in three rows. Allies only block allies in their own row, and a blocked warrior steps into a row with room, so up to three fight at the front side by side; enemies hold the whole line. A column closes up on the march (leaders ease off while stragglers catch up).
- **Formations.** Four or more allies fighting together (each within 110 px of the next) lock into a formation chosen by who is in the group, shown by a ring under their feet and an emblem over the leader. Eight or more make it grand.

| Formation | Needs | Bonus (grand) |
|---|---|---|
| Shield Wall | 2+ heavy or support warriors | melee members take 12% (20%) less damage |
| Volley Line | 2+ ranged and 2+ melee warriors | ranged members attack 15% (25%) faster |
| Spearhead | 3+ light or cavalry warriors, no heavy | members deal 10% (18%) more damage and move 10% (18%) faster |

- **Elite warriors.** Each age has one elite: the Firepot Thrower, Hexer, Treant, Siege Artificer and Void Reaper. Its card shows a padlock until you unlock it (once per age, by clicking the card); the elite then recruits with more health and damage, a higher cost and a new ability.

| Elite | Unlock | Cost (base) | Ability |
|---|---|---|---|
| Firepot Thrower | 160 | 75 (55) | Wildfire: pots leave burning ground for 3 s |
| Hexer | 300 | 115 (85) | Withering Hex: hexed enemies also burn |
| Treant | 560 | 240 (180) | Rootbind: every third swing roots its targets for 1.5 s |
| Siege Artificer | 1,050 | 440 (340) | Twin Totems: keeps two Sentry Totems standing, 25 s each |
| Void Reaper | 1,900 | 960 (760) | Shadowstep: every 8 s blinks to the most wounded enemy in reach |

### The journey through the ages

Each war is a journey through the ages, and the pace is shared by both sides:

- **Age timetable.** Each age opens to both commanders at a fixed time (table above). The Ascend plaque counts down to the next opening, and a banner announces each new age.
- **Full price.** Advancing always costs the listed price: saving for the next age instead of fielding more warriors is your call.
- **AI catch-up.** An AI commander that is an age behind you gets 25% off its next age, deepening over the two minutes after the age opened, but never below half price.
- **Ward of Ages.** Fortresses take only 25% of siege damage at the start, rising evenly to full damage at 10:00, so an early rush hurts but cannot end the war.
- **Bastion of Ages.** Before 10:00 a fortress cannot drop below 25% of its health. A banner announces when the Bastion fades.
- **Veteran Drills.** In the final age the Ascend plaque becomes Drills: up to 10 ranks (400 gold, then ×1.5 each), each giving your warriors +6% damage and new recruits +6% health.

### Turrets and fortifications

Your fortress starts with one turret slot and a free built-in turret, which is reforged into your new age's marksman turret whenever you advance. From the Turrets panel (`T`) you can:

- **Open more slots**, up to five (120, 320, 720 and 1,500 gold). Each new slot raises an age-styled platform tower on your walls.
- **Build** any of your current age's three designs, or a cheaper, weaker design from an earlier age (under *Older designs*). *Marksman* turrets have the longest reach and hit the nearest foe (later marks pierce or chain); *barrage* turrets lob splash shells into the densest pack, which punishes tightly packed ranks, but cannot hit flyers; *rapid* turrets fire quickly, hunt flyers first and punish riders.
- **Upgrade** each turret Mk I → II → III, or **sell** it for 50% of the gold invested (turrets from an earlier age stay on the walls until you replace them).

Turret reach is capped at a little over a third of the lane and shrinks, along with turret damage, under Siege Fervor, so a wall buys time but cannot win a war on its own. Each age's Mk I turret out-DPSes the previous age's Mk III of the same role, and the config validator enforces it, so rebuilding after advancing is always an upgrade. The Codex lists every turret with its Mk I–III stats, and the Chronicle tracks turrets built, turret kills and which designs you have fielded.

### Echo commands

Echo Energy (max 100) builds from kills, units in combat, damage to the enemy fortress, advancing an age and holding the relic. After any cast, all commands lock for 3.5 seconds. Names, icons and visuals change with your age: the Hearth Age calls them War Horn, Shield Wall, Echo of the First Hearth and Sundering Bell, the Beast Age Primal Howl, Barkskin, Echo of the Ward Circle and Thunderroot, and each age has its own set of four painted icons (shown on the command orbs and in the main menu's age showcase).

| Command | Cost | Cooldown | Effect |
|---|---|---|---|
| Rally (`Q`) | 30 | 24 s | Allies near your front line move and attack faster |
| Aegis (`W`) | 40 | 30 s | Your four frontmost warriors gain a barrier |
| Ancestral Echo (`R`) | 50 | 42 s | Spectral champions from an earlier age join the front |
| Chrono Strike (`F`) | 65 | 38 s | After a 1.4 s warning, a time fracture damages and slows an area |

### The relic, doctrines and the late game

- **Relic.** A relic stands at the centre of the lane. Units present without enemies nearby capture it; while contested, control does not move. The holder earns +18% income, a steady stream of Echo, and a shielding surge for its army every 30 seconds.
- **Doctrines.** On reaching the Arcane and Runeforge ages you adopt a doctrine, each with a drawback: *Vanguard* (sturdier frontline, weaker ranged and magic), *Arcane* (cheaper, stronger Echo commands, weaker turret) or *Siege* (fortress-breaking power, frailer units).
- **Population cap.** Each side fields at most 14 warriors (summons excluded). The production queue holds 5.
- **Last Stand.** When a fortress drops below 35% health, two defenders rally to it (60 s cooldown).
- **Siege Fervor.** From 10:30, one stack every 45 seconds up to 14. Each stack makes fortresses take +22% damage, turrets deal −10% (to a 30% floor) and reach less far, warriors deal +6% (and a further +10% against targets in the enemy's half of the lane), income rises 8%, and shields, barriers and regeneration weaken by 8% (to a 20% floor). Even two perfectly matched turret walls eventually break.

### Difficulty

| Difficulty | Behaviour | Resource modifier |
|---|---|---|
| Casual | Slow to react, rarely uses Echo commands, makes mistakes | −20% income |
| Normal | Reads the lane and answers your army composition | none |
| Veteran | Sharp counters, disciplined age timing, well-timed commands | +20% income |
| Nightmare | Near-optimal decisions, 0.3 s reactions | +50% income |

Resource bonuses are shown in-game. The AI fights in the same ranks and formations as your army, unlocks its elites when it can afford them, builds older turret designs when short of gold and, when it falls an age behind, saves every coin it does not need to catch up. The AI uses exactly the same commands as the player (it cannot spawn for free or see anything you cannot), weighs counters, banks for ages, builds, upgrades and replaces turrets for the threats it sees, grows its wall in later ages, contests the relic and times its Echo commands.

**Watch a Battle** (main menu) pits any two difficulties against each other. Both sides are AI, the speed can be set to 1×, 2× or 4×, and the War Chronicle narrates the fight. Watching never grants rewards.

## Progression and saves

- **Commander level and Echo Shards** from every battle. Rewards are sidegrades and cosmetics, never permanent power, and progress never lets you start a battle in a later age.
- **Unlocks:** banner palettes, battlefield variants (Golden Dawn, Ember Dusk, Moonlit Vigil, Tempest) and challenges (Iron Bastion, Echo Storm, Underdog, Silent Relic).
- **15 achievements** (including Master Engineer, Iron Rain and Arsenal of Ages for turret play), a **Codex** of warriors (filled as you meet them) and all 15 turrets, and a **Chronicle** with commander stats, fortification stats, an armoury of the turret designs you have built and a recent-battle history.
- Saves live in `localStorage` (`aow_echoes_progress_v2`, settings in `aow_echoes_settings_v1`). They are versioned and sanitised: a corrupt save falls back to defaults. Saves from the original game (`age_of_war_progress_v1`) are migrated, and its retired power upgrades are refunded as shards.

## Settings and accessibility

- Master mute, music and sound-effect volume, and the soundtrack: *Echoes Score* (default) or *Glorious Morning*.
- Graphics presets Low, Medium and High. Gameplay is identical on every preset.
- Reduced motion (disables camera sweeps and UI animation; also follows the OS setting), camera-shake strength, larger interface text, and keyboard-shortcut hints.
- Factions are never told apart by colour alone: your units face right and carry a shield-shaped pip, enemies face left with a spiked pip.
- Focus states on every control, keyboard-reachable dialogs that return focus on close, and tap-sized controls on touch screens.

## Performance

The simulation runs at a fixed 60 Hz step with render interpolation, caps catch-up at 100 ms per frame to avoid a spiral of death, and pauses automatically when the tab is hidden. Particles, projectiles and floating text are pooled with per-emitter caps.

| Preset | Render scale | Particles | Ambient life | Post FX / shadows |
|---|---|---|---|---|
| Low | 2/3 | 40% (≤60 per emitter) | 10 motes, no birds | off |
| Medium | 5/6 | 70% (≤140) | 24 motes, 3 birds | on |
| High | 1 | 100% (≤260) | 40 motes, 5 birds | on |

Measured with the QA harness in headless Chrome with hardware ANGLE on the development PC (`scripts/qa/scenarios/perf*.json`):

| Scenario | Frame rate | JS heap |
|---|---|---|
| 1920×1080, High, AI vs AI, full armies on the long lane | 223–242 fps (headless ceiling) | 54 MB at 60 s |
| 844×390 @2× (phone landscape), Medium, 4× CPU slowdown, full armies | 142–198 fps, mean ≈170 | 65 MB at 41 s |

The throttled run slows only the CPU, not the GPU, so treat it as an approximation of a mid-range phone rather than a measurement on one.

The production build is about 1.48 MB of Phaser (340 kB gzip, kept as its own long-cached chunk), 545 kB of game code (163 kB gzip) and 14.5 MB of WebP art, loaded per age as the match needs it. The optional 2.2 MB music track is fetched only when it is selected.

## Balance benchmark

`scripts/benchmarkRunner.ts` plays full matches headlessly using the real simulation and AI (roughly 15 matches per second on a desktop CPU).

```bash
npm run benchmark -- --matches 200 --seed 777          # Normal vs Normal with design-target checks
npm run benchmark -- --suite --matches 120 --seed 777  # difficulty ladder
```

Matches are capped at 40 minutes. In these AI-vs-AI runs both sides get the AI's age catch-up. Normal vs Normal, 200 matches (`docs/benchmark/normal-mirror.json`):

| Metric | Result | Target |
|---|---|---|
| Win split | 54.5% / 45.5% | 40–60% |
| Fourth age reached | 92.5% of wars (both sides reach the Astral Age in 54.5%) | 90% or more |
| Median match length | 15.2 min (p10 13.3, p90 17.2) | 12–22 min |
| First clash | 22.0 s (AI recruits instantly) | 15–30 s |
| Timeouts or stalemates | 0% | under 5% |
| Echo commands per side | about 35 | used regularly |
| Turrets per side | 3.9 slots, 6.3 built, 5.9 upgrades, 3.7 standing at the end; 18.5% of all kills | a real part of every match |

Difficulty ladder, 120 matches per pairing (`docs/benchmark/difficulty-ladder.json`, seed 777):

| Pairing | Stronger side wins | Fourth age reached | Timeouts |
|---|---|---|---|
| Normal vs Casual | 70.0% | 66.2% | 0.8% |
| Veteran vs Normal | 61.7% | 97.5% | 0% |
| Nightmare vs Veteran | 65.0% | 99.6% | 0% |

With each side's seat swapped (120 matches each), Veteran beat Normal 62.5% and Nightmare beat Veteran 69.2%.

What changed with ranks, formations and full-price ages: fights at the front are bigger and more decisive, so the AI's income bonuses were raised (Veteran +20%, Nightmare +50%) to keep each difficulty clearly ahead of the one below. Turret damage was cut by about 38% (and reach raised 12%), so a unit under fire lives about 1.6 times longer; turrets still take a larger share of kills than on the old, longer lane (18.5% against 8%) because the shorter lane brings more of each push inside their reach and barrage shells hit packed ranks. Wars are shorter (15 minutes against 17) and reach the first clash about 6 seconds sooner. Ages now cost their full price, so not every war reaches the Astral Age; the shared timetable, the Ward and Bastion of Ages and the AI's catch-up keep most climbing deep, and in the final age Veteran Drills and Siege Fervor turn a lead into a win.

## Development

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest: simulation, AI, saves, bridge, config validation
npm run lint
npm run build        # type-check + production build into dist/
npm run preview
```

**Tests** (`src/**/*.test.ts`, 44 tests) cover recruitment and queue limits, damage timing, death and bounties, projectiles, age advancement and turret reforging, turret slots, building, selling, upgrades and flyer targeting, Echo costs, cooldowns and lockout, Chrono Strike telegraphs, spectral summons, relic capture and contesting, victory, determinism, the age timetable, full-price ages and the AI's catch-up floor, older turret designs, elite unlocks and abilities (Wildfire's burning ground), ranks (three abreast) and formations (forming at four, breaking below), the Ward and Bastion of Ages and Veteran Drills, the anti-stalemate rules (a 12-seed check that strong AI pairings finish within 30 minutes with both sides at least in the fourth age), AI decisions, save migration and sanitising, turret stats and achievements, audio settings, pause and restart flow, and config validation.

**Browser QA.** `scripts/qa/cdp.mjs` drives a local Chrome or Edge in headless mode over the DevTools protocol, with no extra dependencies, and runs JSON scenarios. It steps through waits, script evaluation, key presses, clicks, viewport changes, CPU throttling and screenshots, and reports console errors.

```bash
node scripts/qa/cdp.mjs --url "http://localhost:5173/?qa" --scenario scripts/qa/scenarios/ui.json --out qa-shots --width 1920 --height 1080
```

Scenarios include `smoke`, `ages` (all five ages), `ui` (menu → setup → battle → doctrine → pause → results), `ui-tour`, `ui-mobile-landscape`, `ui-mobile-portrait`, `panels`, `turrets-watch` (fortifications panel and Watch a Battle), `codex-chronicle`, `long-lane` (camera follow, enemy base, lane map), `journey` (age countdown, age openings, Veteran Drills), `pause-narrow` (pause menu on tall and narrow screens), `splash` (splash, menu logo, phone layouts), `hero-test` (generated swordsmen in battle), `beast-creatures` (wolf riders and wyverns), `hearth-fort` (castle, slot towers, damage), `fortress-ages` (every age's stronghold and towers), `painted-units` (the painted warriors of every age in battle), `formations` (ranks, formation rings and emblems, a locked elite, Wildfire, older turret designs), `perf`, `perf-mobile` and `readme` (regenerates the screenshots above). The dev server reloads the page when any project file changes, so don't run the benchmark or edit files while a scenario is running.

### Art pipeline (Blender)

All sprites are rendered in Blender by scripts; the player never needs Blender. The character packs and generated sources are downloaded into the git-ignored `assets-build/` folder first, pinned and checked against manifests:

```bash
python scripts/assets/fetch_kaykit.py      # KayKit Adventurers, Skeletons and Medieval Hexagon (CC0), pinned commits, SHA-256 checked
python scripts/assets/fetch_generated.py   # generated models and images listed in generated_manifest.json
python scripts/assets/fetch_thirdparty.py  # Quaternius wolf and trees (CC0); lists how to get the CC-BY Sketchfab wyvern
python scripts/assets/import_generated.py  # painted icons, crests, ornaments, skies and key art -> public/assets
bash scripts/assets/codex_echo_icons.sh    # per-age Echo icons with the Codex CLI image tool (needs a signed-in Codex)
python scripts/assets/import_echo_icons.py # chroma-key cut-out of those icons -> public/assets/ui/art/echo_<age>_<ability>.webp
bash scripts/assets/codex_portraits.sh     # painted unit card portraits (each unit's Blender portrait as the identity reference)
bash scripts/assets/codex_turrets.sh       # painted turret head concepts; meshes from them with SAM 3 -> assets-build/gen/turrets/
blender -b --factory-startup -P scripts/assets/render_pose_refs.py  # clay T-pose references of the KayKit warriors
bash scripts/assets/codex_units.sh         # full-body T-pose concepts of those warriors, repainted from the card portraits
python scripts/assets/key_unit_concepts.py # chroma background for SAM 3; body meshes from them -> assets-build/gen/units/
bash scripts/assets/codex_gameplay_icons.sh       # formation emblems, elite icons and badges, burning ground and roots
python scripts/assets/import_gameplay_icons.py    # -> public/assets/ui/art/ (icons) and public/assets/fx/ (ground effects)
python scripts/assets/import_portraits.py  # -> public/assets/ui/portraits_painted/ and src/ui/paintedPortraits.ts
blender -b --factory-startup -P scripts/assets/build_units.py -- --all
blender -b --factory-startup -P scripts/assets/build_structures.py -- --all
blender -b --factory-startup -P scripts/assets/build_environments.py -- --all
blender -b --factory-startup -P scripts/assets/build_icons.py
```

- **Warriors.** `units/kaykit_units.py` defines 13 warriors on KayKit characters (`lib/kaykit.py`). Their bodies are painted: `lib/paintedunit.py` takes the mesh SAM 3 reconstructed from each unit's Codex concept (painted over a clay render of the KayKit T-pose, in the card portrait's look), turns and scales it onto the KayKit skeleton, refits the arm and leg joints to the painted limbs while keeping KayKit's bone directions and rolls (so every KayKit clip plays unchanged), and skins it with bone-heat weights from a watertight voxel proxy. SAM 3 lifts the character without what it holds, so each hand item is built from the painting: the painted pixels the reconstructed body does not cover, at the hand, are inflated into a rounded solid textured with the painting, then turned with the fist into KayKit's grip and parented to the hand. Saturated blue cloth in the painted textures becomes the team colour. Without the downloaded meshes the units fall back to the dressed KayKit characters: an age palette swapped into the texture atlas, metal and occlusion masks for richer shading, a team-coloured cape, hood or hat (or a banner on its back), and age props attached to the hand sockets (pikes, firepots, rune rifles, scythes, crowns, antlers). Their skeletal clips (walk, one- and two-handed attacks, shots, casts, throws, hits and deaths) are resampled to the game's frame counts, walk speed is matched to the simulation, and the strike frame is found from the fastest hand motion. `units/generated_units.py` builds the militia swordsman, treant and runic golem from generated, auto-rigged models with library clips (generated meshes are decimated and turned to face forward before auto-rigging), the wolf rider from the Quaternius wolf's own clips with a seated KayKit rider whose upper body plays its own clips in step, and the wyvern from a single flight loop with its root motion cancelled and whole-body motion layered on for the dive-bite, knock-back and fall; the gyrocopter and comet lancer put generated hulls on the procedural rigs in `units/vanguard.py`. The remaining units are procedural.
- **Everything else.** `scripts/assets/lib/` also provides scene setup with an orthographic camera tilted 11°, procedural materials (wood grain, metal scratches, cloth weave, stone cells), procedural rigs and baked animation for the procedural units, a team-colour mask pass, and atlas packing (trim, outline, shelf-pack into WebP with Phaser JSON, per-frame anchors and a render scale). `scripts/assets/{structures,environments}/` hold one module per age and `lib/turret_kits.py` the barrage and rapid turrets and the slot platform towers. `lib/kaymedieval.py` places, re-themes (blue swatches become the team colour) and sooty-damages KayKit castle pieces, and stacks trimmed tower shafts to any deck height; `lib/fortkit.py` builds every age's stronghold from them (one composition, a palette and accents per age); `lib/envassets.py` places the Quaternius trees as linked copies with per-age leaf tints and depth haze.
- Outputs: `public/assets/atlases/{units,structures}/`, `public/assets/ui/portraits/`, `public/assets/ui/turrets/`, `public/assets/ui/icons/`, `public/assets/ui/art/` (painted icons, crests, ornaments, key art), `public/assets/environments/<age>/`. Source `.blend` files are saved to `assets-source/blender/`.
- The scripts run through Blender's command line; during development a live Blender MCP connection was also used to preview models. Assets were built with a Blender 5.x build.

### Project structure

```
src/game/config/     gameConfig.json (all balance data) + validating resolver
src/game/sim/        MatchSim (headless deterministic simulation) and AiController
src/game/view/       Phaser renderers: units, fortresses, projectiles, battlefield, FX, Echo; CameraRig (drag, inertia, follow)
src/game/scenes/     BattleScene: drives the sim, renderers, attract mode and cinematics
src/game/content/    codex text, progression, challenges and achievements
src/audio/           Web Audio engine, SFX recipes, per-age Echoes score, optional licensed track
src/state/           UI/game bridge, persistence and save migration
src/ui/              React HUD, lane map, fortifications and spectator decks, menus, dialogs, ornaments
src/styles/skin.css  the modern game-UI skin layered over src/index.css
scripts/             benchmark, QA harness and scenarios, Blender asset pipeline
```

## Deployment

`.github/workflows/deploy-pages.yml` runs lint, tests and a production build with `VITE_BASE_PATH=/<repo-name>/`, then publishes `dist/` to GitHub Pages on every push to `main`. In the repository settings, set **Pages → Source** to **GitHub Actions**.

To check a sub-path build locally (PowerShell):

```powershell
$env:VITE_BASE_PATH='/age_of_war/'; npm run build; npx vite preview --base /age_of_war/
```

All asset URLs go through Vite's `BASE_URL`; Phaser's loader uses it as its `baseURL`.

## Originality and credits

Age of War: Echoes is an original game in the lane-warfare genre. Its ages, units, interface, sound effects and the *Echoes* score are created for this project, and it does not reuse names, art or levels from any existing game.

Character models: the 13 KayKit-based warriors are built from the [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) and [KayKit Skeletons](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0) character packs by Kay Lousberg, released under CC0 (no attribution required; credited with thanks). Their skeletons and animation clips drive the painted bodies, and the re-textured, re-equipped KayKit models remain the fallback.

Castle pieces: every stronghold, the turret towers, the Hearth village and far castle, the Runeforge halls and their props come from the [KayKit Medieval Hexagon Pack](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) by Kay Lousberg (CC0).

Trees: "Tree" (two variants), "Twisted Tree", "Pine" and "Dead Tree" by [Quaternius](https://quaternius.com) via Poly Pizza (CC0), tinted per age.

Creatures: the wolf rider's mount is "Wolf" by [Quaternius](https://quaternius.com) ([Poly Pizza](https://poly.pizza/m/P1gU3Qkr9r), CC0). The wyvern skirmisher is ["Animated Dragon Three Motion Loops"](https://sketchfab.com/3d-models/eca98cf6cd084c1596cecf716e110c29) by LasquetiSpice, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); for the game it was resized, its root motion removed, attack, hit and death motions added, and it was re-lit and rendered to sprites. Sources and checksums are in `scripts/assets/thirdparty_manifest.json`.

AI-generated assets: the militia swordsman, treant, runic golem, gyrocopter hull and comet sled models, the logo, the splash and loading art, and the painted menu and Echo icons, age crests, corner ornaments and sky layers were generated for this project with [Higgsfield](https://higgsfield.ai) (Meshy and Tripo image-to-3D, Meshy auto-rigging and library animation clips for the models; Nano Banana 2 and GPT Image for the concept art and 2D art), then processed and rendered by the scripts above. They were not modelled in Blender. Every generated file is listed with its model and job ID in `scripts/assets/generated_manifest.json`. The 20 per-age Echo command icons and the 21 painted unit card portraits were generated with the image tool of OpenAI's Codex CLI (the icons with the shared Echo icons as a style reference, the portraits with each unit's own Blender portrait as an identity reference and the Echo icons for style); their prompts are in `scripts/assets/codex_echo_icons.sh` and `scripts/assets/codex_portraits.sh`. The Blender portraits stay in `public/assets/ui/portraits/` as the fallback. The 15 turret heads were painted as concepts with Codex in the same style and reconstructed as textured meshes with Meta's SAM 3 image-to-3D model (through Higgsfield); `lib/turretmesh.py` turns, sizes and seats them on the turret mounts and adds the Mk II and III trims and the recoil frame, and the procedural heads remain as the fallback. The 13 KayKit-skeleton warriors were painted the same way as full-body T-pose concepts (`scripts/assets/codex_units.sh`, each with its card portrait as the identity reference and a clay render of its KayKit T-pose for pose and proportions) and their bodies reconstructed with SAM 3; their hand items are built from the paintings by `lib/paintedunit.py`, and the skeletons and animation clips are KayKit's. The three formation emblems, the five elite ability icons, the elite crest and padlock, and the burning-ground and roots effects were painted with Codex in the style of the Echo icons (`scripts/assets/codex_gameplay_icons.sh`).

Music: the optional track *Glorious Morning* by Waterflame (`public/assets/music/glorious-morning-waterflame.mp3`) is used under a licence held by the project owner. It is not covered by this repository's code licence, is off by default, and is only downloaded when a player selects it in Settings.

Fonts: [Cinzel](https://fonts.google.com/specimen/Cinzel), [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) and [Lilita One](https://fonts.google.com/specimen/Lilita+One) (SIL Open Font License), bundled via Fontsource.

Built with [Phaser 3](https://phaser.io), [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com) and [Blender](https://www.blender.org).
