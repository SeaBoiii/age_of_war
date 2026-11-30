# Age of War: Echoes — Chronicles of Ascension

An original single-lane strategy game for the browser. Two strongholds face each other across one battlefield; you recruit warriors, push the front line, seize the relic at the centre, call on Echo commands and lead your civilisation through five fantasy ages until one fortress falls.

![Main menu](docs/screenshots/main-menu.webp)

No account, server or install is needed: it runs entirely in the browser and saves progress locally. Once `main` is deployed, the game is served from GitHub Pages at `https://seaboiii.github.io/age_of_war/`.

## Highlights

- **Five ages, fully re-forged.** Hearth, Arcane, Beast, Runeforge and Astral each bring their own four-unit roster, fortress, three turret designs and living battlefield. Each side's half of the field shows its own age, so a lopsided war looks lopsided.
- **Turrets at the core.** Every age offers a marksman, a barrage and a rapid-fire turret, each upgradable Mk I → III. Open up to five turret slots on your fortress (new slots rise as platform towers), sell outdated turrets and rebuild with your current age's designs.
- **Watch a Battle.** Pick two AI commanders and watch them fight at 1×, 2× or 4× speed, with a live War Chronicle narrating every recruit, turret, age and Echo command.
- **Pre-rendered 2.5D art.** Every unit, fortress, turret, relic and environment layer is rendered from procedural Blender scenes by reproducible scripts, then packed into WebP atlases.
- **Animation tied to the simulation.** Attacks have anticipation, strike and recovery; the strike frame lands exactly when the simulation applies damage. Units flinch, fall and fade; fortresses crack through damage stages and collapse in a closing cinematic.
- **Echo commands.** Four age-themed powers (rally, shield, summon, telegraphed strike) fuelled by Echo Energy earned in battle, with cooldowns and an anti-spam lockout. The AI plays by the same rules.
- **The relic, doctrines and a late game that always resolves.** Hold the centre for income and Echo, pick a doctrine with real trade-offs, and Siege Fervor guarantees that no war lasts forever.
- **Adaptive AI** with four documented difficulty levels, validated by a headless AI-vs-AI benchmark.
- **A modern game interface**: chunky outlined display type, glossy bevelled buttons with a pressable lip, slate-and-gold panels, Blender-rendered resource icons and turret portraits, illustrated unit cards and cooldown rings, with layouts for desktop, phone landscape and phone portrait.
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
| Recruit a unit | `1`–`4` | Tap a unit card |
| Advance to the next age | `E` | Ascend plaque |
| Open the turrets panel | `T` (then `1`–`5` picks a slot) | Turrets plaque |
| Rally / Aegis / Ancestral Echo | `Q` / `W` / `R` | Echo command orbs |
| Chrono Strike | `F` to aim, then `F`, `Enter`, `Space` or click to fire | Tap the orb, then tap the battlefield |
| Cancel aiming | `Esc` or right-click | Tap the orb again |
| Pause / close dialogs | `Esc` | Pause button |
| March from the main menu | `Enter` | Play |

Shortcuts are ignored while typing or while a dialog or the pause menu is open. Hover (or focus) a unit card to see its stats and counters.

### The five ages

| Age | Units | Turrets (marksman / barrage / rapid) | Advance cost | Income | Fortress HP |
|---|---|---|---|---|---|
| Hearth | Militia Swordsman, Hedge Archer, Pike Guard, Firepot Thrower | Ballista, Stone Thrower, Volley Loft | — | 6/s | 2,000 |
| Arcane | Ward Acolyte, Battlemage, Hexer, Spellblade | Runed Ballista, Ember Font, Frost Spire | 260 | 11/s | 3,000 |
| Beast | Wolf Rider, Treant, Wyvern Skirmisher, Spirit Shaman | Thunder Harpoon, Boulder Sling, Thorn Spitter | 610 | 21/s | 4,600 |
| Runeforge | Runic Golem, Rune Gunner, Siege Artificer, Gyrocopter | Runecannon, Rocket Battery, Storm Coil | 1,300 | 40/s | 7,000 |
| Astral | Portal Knight, Starcaller, Void Reaper, Comet Lancer | Starfall Prism, Nova Mortar, Void Lance | 2,700 | 76/s | 10,400 |

Units belong to classes (light, heavy, ranged, cavalry, flying, siege, support, magic) with a counter matrix: pikes brace against cavalry, archers punish slow infantry, only some units can reach flyers, and siege engines wreck walls. Following an enemy into an age it already reached costs 30% less, and enemies defeated in your own third of the lane pay a 50% bigger bounty, so a side that falls behind can recover.

### Turrets and fortifications

Your fortress starts with one turret slot and a free built-in turret, which is reforged into your new age's marksman turret whenever you advance. From the Turrets panel (`T`) you can:

- **Open more slots**, up to five (120, 320, 720 and 1,500 gold). Each new slot raises an age-styled platform tower on your walls.
- **Build** any of your current age's three designs. *Marksman* turrets have the longest reach and hit the nearest foe (later marks pierce or chain); *barrage* turrets lob splash shells into the densest pack but cannot hit flyers; *rapid* turrets fire quickly, hunt flyers first and punish riders.
- **Upgrade** each turret Mk I → II → III, or **sell** it for 50% of the gold invested (turrets from an earlier age stay on the walls until you replace them).

Turret reach is capped at a little over a third of the lane and shrinks, along with turret damage, under Siege Fervor, so a wall buys time but cannot win a war on its own. Each age's Mk I turret out-DPSes the previous age's Mk III of the same role, and the config validator enforces it, so rebuilding after advancing is always an upgrade. The Codex lists every turret with its Mk I–III stats, and the Chronicle tracks turrets built, turret kills and which designs you have fielded.

### Echo commands

Echo Energy (max 100) builds from kills, units in combat, damage to the enemy fortress, advancing an age and holding the relic. After any cast, all commands lock for 3.5 seconds. Names and visuals change with your age (the Hearth Age calls them War Horn, Shield Wall, Echo of the First Hearth and Sundering Bell).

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
- **Siege Fervor.** From 7:00, one stack per minute up to 14. Each stack makes fortresses take +22% damage, turrets deal −10% (to a 30% floor) and reach less far, warriors deal +6%, income rises 8%, and shields, barriers and regeneration weaken by 8% (to a 20% floor). Even two perfectly matched turret walls eventually break.

### Difficulty

| Difficulty | Behaviour | Resource modifier |
|---|---|---|
| Casual | Slow to react, rarely uses Echo commands, makes mistakes | −15% income |
| Normal | Reads the lane and answers your army composition | none |
| Veteran | Sharp counters, disciplined age timing, well-timed commands | +6% income |
| Nightmare | Near-optimal decisions, 0.3 s reactions | +12% income |

Resource bonuses are shown in-game. The AI uses exactly the same commands as the player (it cannot spawn for free or see anything you cannot), weighs counters, banks for ages, builds, upgrades and replaces turrets for the threats it sees, grows its wall in later ages, contests the relic and times its Echo commands.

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
| 1920×1080, High, AI vs AI, full armies | 238–242 fps (headless ceiling) | 58 MB at 60 s |
| 844×390 @2× (phone landscape), Medium, 4× CPU slowdown, full armies | 147–187 fps, mean ≈176 | 48 MB at 45 s |

The throttled run slows only the CPU, not the GPU, so treat it as an approximation of a mid-range phone rather than a measurement on one.

The production build is about 1.48 MB of Phaser (340 kB gzip, kept as its own long-cached chunk), 530 kB of game code (158 kB gzip) and 8.4 MB of WebP art, loaded per age as the match needs it. The optional 2.2 MB music track is fetched only when it is selected.

## Balance benchmark

`scripts/benchmarkRunner.ts` plays full matches headlessly using the real simulation and AI (roughly 15 matches per second on a desktop CPU).

```bash
npm run benchmark -- --matches 200 --seed 777          # Normal vs Normal with design-target checks
npm run benchmark -- --suite --matches 120 --seed 777  # difficulty ladder
```

Normal vs Normal, 200 matches (`docs/benchmark/normal-mirror.json`):

| Metric | Result | Target |
|---|---|---|
| Win split | 43.0% / 57.0% (300-match mirrors on two other seeds: 51/49 and 48/52) | 40–60% |
| Median match length | 6.7 min (p10 5.0, p90 13.8) | 6–12 min |
| First clash | 13.9 s (AI recruits instantly) | about 15–25 s |
| Timeouts or stalemates (20 min cap) | 0.5% | under 5% |
| Echo commands per side | about 20 | used regularly |
| Turrets per side | 2.1 slots, 1.4 built, 1.8 upgrades; 9% of all kills | a real part of every match |

Difficulty ladder, 120 matches per pairing (`docs/benchmark/difficulty-ladder.json`, seed 777; re-checked on seeds 4242 and 9001):

| Pairing | Stronger side wins | Timeouts |
|---|---|---|
| Normal vs Casual | 57–63% | 0–2.5% |
| Veteran vs Normal | 68–74% | 0% |
| Nightmare vs Veteran | 58–65% | 0% |

Stronger commanders also fortify more: Nightmare-vs-Veteran matches average 2.3–2.6 slots and about 2 turrets standing per side at the end. Forcing every AI to grow a big wall flattened the ladder (a weaker AI that spent less on turrets beat a stronger one), so wall growth is a gentle per-age nudge on top of the AI's own cost-benefit choices.

## Development

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest: simulation, AI, saves, bridge, config validation
npm run lint
npm run build        # type-check + production build into dist/
npm run preview
```

**Tests** (`src/**/*.test.ts`, 32 tests) cover recruitment and queue limits, damage timing, death and bounties, projectiles, age advancement and turret reforging, turret slots, building, selling, upgrades and flyer targeting, Echo costs, cooldowns and lockout, Chrono Strike telegraphs, spectral summons, relic capture and contesting, victory, determinism, the anti-stalemate rules (including a 12-seed no-stall check), AI decisions, save migration and sanitising, turret stats and achievements, audio settings, pause and restart flow, and config validation.

**Browser QA.** `scripts/qa/cdp.mjs` drives a local Chrome or Edge in headless mode over the DevTools protocol, with no extra dependencies, and runs JSON scenarios. It steps through waits, script evaluation, key presses, clicks, viewport changes, CPU throttling and screenshots, and reports console errors.

```bash
node scripts/qa/cdp.mjs --url "http://localhost:5173/?qa" --scenario scripts/qa/scenarios/ui.json --out qa-shots --width 1920 --height 1080
```

Scenarios include `smoke`, `ages` (all five ages), `ui` (menu → setup → battle → doctrine → pause → results), `ui-tour`, `ui-mobile-landscape`, `ui-mobile-portrait`, `panels`, `turrets-watch` (fortifications panel and Watch a Battle), `codex-chronicle`, `perf`, `perf-mobile` and `readme` (regenerates the screenshots above).

### Art pipeline (Blender)

All sprites are rendered from procedural Blender scenes; the player never needs Blender.

```bash
blender -b --factory-startup -P scripts/assets/build_units.py -- --all
blender -b --factory-startup -P scripts/assets/build_structures.py -- --all
blender -b --factory-startup -P scripts/assets/build_environments.py -- --all
blender -b --factory-startup -P scripts/assets/build_icons.py
```

- `scripts/assets/lib/` provides scene setup with an orthographic camera tilted 11°, materials with procedural surface detail (wood grain, metal scratches, cloth weave, stone cells, skin pores and cavity occlusion), high-segment primitives with subdivision-softened bodies and lathed limbs, forward-kinematics rigs and baked procedural animation (idle, walk, attack with anticipation, hit, death; 1.75× more frames per animation than the first art pass), a team-colour mask pass, and atlas packing (trim, outline, shelf-pack into WebP with Phaser JSON and per-frame anchors).
- `scripts/assets/{units,structures,environments}/` hold one module per age; `units/vanguard.py` adds the five newer units and `lib/turret_kits.py` the barrage and rapid turrets and the slot platform towers.
- Outputs: `public/assets/atlases/{units,structures}/`, `public/assets/ui/portraits/`, `public/assets/ui/turrets/` (turret portraits), `public/assets/ui/icons/` (resource icons), `public/assets/environments/<age>/`. Source `.blend` files are saved to `assets-source/blender/`.
- The scripts run through Blender's command line; during development a live Blender MCP connection was also used to preview models. Assets were built with a Blender 5.x build.

### Project structure

```
src/game/config/     gameConfig.json (all balance data) + validating resolver
src/game/sim/        MatchSim (headless deterministic simulation) and AiController
src/game/view/       Phaser renderers: units, fortresses, projectiles, battlefield, FX, Echo
src/game/scenes/     BattleScene: drives the sim, renderers, attract mode and cinematics
src/game/content/    codex text, progression, challenges and achievements
src/audio/           Web Audio engine, SFX recipes, per-age Echoes score, optional licensed track
src/state/           UI/game bridge, persistence and save migration
src/ui/              React HUD, fortifications and spectator decks, menus, dialogs, ornaments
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

Age of War: Echoes is an original game in the lane-warfare genre. Its ages, units, art, interface, sound effects and the *Echoes* score are created for this project. It does not reuse names, art or levels from any existing game.

Music: the optional track *Glorious Morning* by Waterflame (`public/assets/music/glorious-morning-waterflame.mp3`) is used under a licence held by the project owner. It is not covered by this repository's code licence, is off by default, and is only downloaded when a player selects it in Settings.

Fonts: [Cinzel](https://fonts.google.com/specimen/Cinzel), [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) and [Lilita One](https://fonts.google.com/specimen/Lilita+One) (SIL Open Font License), bundled via Fontsource.

Built with [Phaser 3](https://phaser.io), [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com) and [Blender](https://www.blender.org).
