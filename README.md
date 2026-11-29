# Age of War: Echoes — Chronicles of Ascension

An original single-lane strategy game for the browser. Two strongholds face each other across one battlefield; you recruit warriors, push the front line, seize the relic at the centre, call on Echo commands and lead your civilisation through five fantasy ages until one fortress falls.

![Main menu](docs/screenshots/main-menu.webp)

No account, server or install is needed: it runs entirely in the browser and saves progress locally. Once `main` is deployed, the game is served from GitHub Pages at `https://seaboiii.github.io/age_of_war/`.

## Highlights

- **Five ages, fully re-forged.** Hearth, Arcane, Beast, Runeforge and Astral each bring their own three-unit roster, fortress, turret line (Mk I–III) and living battlefield. Each side's half of the field shows its own age, so a lopsided war looks lopsided.
- **Pre-rendered 2.5D art.** Every unit, fortress, turret, relic and environment layer is rendered from procedural Blender scenes by reproducible scripts, then packed into WebP atlases.
- **Animation tied to the simulation.** Attacks have anticipation, strike and recovery; the strike frame lands exactly when the simulation applies damage. Units flinch, fall and fade; fortresses crack through damage stages and collapse in a closing cinematic.
- **Echo commands.** Four age-themed powers (rally, shield, summon, telegraphed strike) fuelled by Echo Energy earned in battle, with cooldowns and an anti-spam lockout. The AI plays by the same rules.
- **The relic, doctrines and a late game that always resolves.** Hold the centre for income and Echo, pick a doctrine with real trade-offs, and Siege Fervor guarantees that no war lasts forever.
- **Adaptive AI** with four documented difficulty levels, validated by a headless AI-vs-AI benchmark.
- **A game-native interface**: forged-bronze HUD, illustrated unit cards, cooldown rings, a cinematic menu and results screen, with layouts for desktop, phone landscape and phone portrait.
- **Original procedural audio**: every sound effect and the per-age music is synthesised with the Web Audio API.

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
| The enemy stronghold collapses | Results: stats, spoils of war and honours |

Phone layouts: a compact HUD in landscape, and a full-screen menu with the command deck below the battlefield in portrait.

| | | |
|---|---|---|
| ![Phone landscape](docs/screenshots/phone-landscape.webp) | ![Phone portrait menu](docs/screenshots/phone-portrait-menu.webp) | ![Phone portrait battle](docs/screenshots/phone-portrait-battle.webp) |

## How to play

Destroy the enemy fortress before yours falls. Gold trickles in every second and grows with each age; defeating enemies pays a bounty. Spend it on warriors, turret upgrades or advancing to the next age.

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Recruit unit 1–3 | `1` `2` `3` | Tap a unit card |
| Advance to the next age | `E` | Ascend plaque |
| Upgrade the turret (Mk I → III) | `T` | Fortify plaque |
| Rally / Aegis / Ancestral Echo | `Q` / `W` / `R` | Echo command orbs |
| Chrono Strike | `F` to aim, then `F`, `Enter`, `Space` or click to fire | Tap the orb, then tap the battlefield |
| Cancel aiming | `Esc` or right-click | Tap the orb again |
| Pause / close dialogs | `Esc` | Pause button |
| March from the main menu | `Enter` | Play |

Shortcuts are ignored while typing or while a dialog or the pause menu is open. Hover (or focus) a unit card to see its stats and counters.

### The five ages

| Age | Units | Turret | Advance cost | Income | Fortress HP |
|---|---|---|---|---|---|
| Hearth | Militia Swordsman, Hedge Archer, Pike Guard | Ballista | — | 6/s | 2,000 |
| Arcane | Ward Acolyte, Battlemage, Hexer | Runed Ballista | 300 | 11/s | 3,000 |
| Beast | Wolf Rider, Treant, Wyvern Skirmisher | Thunder Harpoon | 720 | 21/s | 4,600 |
| Runeforge | Runic Golem, Rune Gunner, Siege Artificer | Runecannon | 1,550 | 40/s | 7,000 |
| Astral | Portal Knight, Starcaller, Void Reaper | Starfall Prism | 3,200 | 76/s | 10,400 |

Units belong to classes (light, heavy, ranged, cavalry, flying, siege, support, magic) with a counter matrix: pikes brace against cavalry, archers punish slow infantry, only some units can reach flyers, and siege engines wreck walls. Every age's Mk I turret out-damages the previous age's Mk III, and the config validator enforces it.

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
- **Siege Fervor.** From 7:00, one stack per minute up to 10. Each stack makes fortresses take +22% damage, turrets deal −6% (to a 40% floor), warriors deal +6%, and shields, barriers and regeneration weaken by 8% (to a 20% floor). Even two perfectly matched healer walls eventually break.

### Difficulty

| Difficulty | Behaviour | Resource modifier |
|---|---|---|
| Casual | Slow to react, rarely uses Echo commands, makes mistakes | −15% income |
| Normal | Reads the lane and answers your army composition | none |
| Veteran | Sharp counters, disciplined age timing, well-timed commands | +6% income |
| Nightmare | Near-optimal decisions, 0.3 s reactions | +12% income |

Resource bonuses are shown in-game. The AI uses exactly the same commands as the player (it cannot spawn for free or see anything you cannot), weighs counters, banks for ages, contests the relic and times its Echo commands. A development-only AI-vs-AI mode is available from the main menu in `npm run dev`.

## Progression and saves

- **Commander level and Echo Shards** from every battle. Rewards are sidegrades and cosmetics, never permanent power.
- **Unlocks:** banner palettes, battlefield variants (Golden Dawn, Ember Dusk, Moonlit Vigil, Tempest) and challenges (Iron Bastion, Echo Storm, Underdog, Silent Relic).
- **12 achievements**, a **unit codex** that fills as you meet units, and a recent-battle history.
- Saves live in `localStorage` (`aow_echoes_progress_v2`, settings in `aow_echoes_settings_v1`). They are versioned and sanitised: a corrupt save falls back to defaults. Saves from the original game (`age_of_war_progress_v1`) are migrated, and its retired power upgrades are refunded as shards.

## Settings and accessibility

- Master mute, music and sound-effect volume.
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
| 1920×1080, High, AI vs AI, full armies | 238–242 fps (headless ceiling) | 46 MB at 60 s |
| 844×390 @2× (phone landscape), Medium, 4× CPU slowdown, full armies | 167–199 fps, mean ≈190 | 43 MB at 45 s |

The throttled run slows only the CPU, not the GPU, so treat it as an approximation of a mid-range phone rather than a measurement on one.

The production build is about 1.48 MB of Phaser (340 kB gzip, kept as its own long-cached chunk), 450 kB of game code (137 kB gzip) and 4.7 MB of WebP art, loaded per age as the match needs it.

## Balance benchmark

`scripts/benchmarkRunner.ts` plays full matches headlessly using the real simulation and AI (roughly 15 matches per second on a desktop CPU).

```bash
npm run benchmark -- --matches 200 --seed 777          # Normal vs Normal with design-target checks
npm run benchmark -- --suite --matches 120 --seed 777  # difficulty ladder
```

Normal vs Normal, 200 matches (`docs/benchmark/normal-mirror.json`):

| Metric | Result | Target |
|---|---|---|
| Win split | 54.0% / 46.0% | 40–60% |
| Median match length | 7.45 min (p10 5.6, p90 8.9) | 6–12 min |
| First clash | 13.9 s (AI recruits instantly) | about 15–25 s |
| Timeouts or stalemates (20 min cap) | 0% | under 5% |
| Echo commands per side | about 18–19 | used regularly |

Difficulty ladder, 120 matches per pairing (`docs/benchmark/difficulty-ladder.json`; re-checked on seeds 4242 and 9001):

| Pairing | Stronger side wins | Timeouts |
|---|---|---|
| Normal vs Casual | 56–58% | 0% |
| Veteran vs Normal | 62–71% | 0% |
| Nightmare vs Veteran | 58–65% | 0% |

## Development

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest: simulation, AI, saves, bridge, config validation
npm run lint
npm run build        # type-check + production build into dist/
npm run preview
```

**Tests** (`src/**/*.test.ts`, 28 tests) cover recruitment and queue limits, damage timing, death and bounties, projectiles, age advancement, turret upgrades, Echo costs, cooldowns and lockout, Chrono Strike telegraphs, spectral summons, relic capture and contesting, victory, determinism, the anti-stalemate rules, AI decisions, save migration and sanitising, audio settings, pause and restart flow, and config validation.

**Browser QA.** `scripts/qa/cdp.mjs` drives a local Chrome or Edge in headless mode over the DevTools protocol, with no extra dependencies, and runs JSON scenarios. It steps through waits, script evaluation, key presses, clicks, viewport changes, CPU throttling and screenshots, and reports console errors.

```bash
node scripts/qa/cdp.mjs --url "http://localhost:5173/?qa" --scenario scripts/qa/scenarios/ui.json --out qa-shots --width 1920 --height 1080
```

Scenarios include `smoke`, `ages` (all five ages), `ui` (menu → setup → battle → doctrine → pause → results), `ui-mobile-landscape`, `ui-mobile-portrait`, `panels`, `perf`, `perf-mobile` and `readme` (regenerates the screenshots above).

### Art pipeline (Blender)

All sprites are rendered from procedural Blender scenes; the player never needs Blender.

```bash
blender -b --factory-startup -P scripts/assets/build_units.py -- --all
blender -b --factory-startup -P scripts/assets/build_structures.py -- --all
blender -b --factory-startup -P scripts/assets/build_environments.py -- --all
```

- `scripts/assets/lib/` provides scene setup with an orthographic camera tilted 11°, materials, primitives, forward-kinematics rigs and baked procedural animation (idle, walk, attack with anticipation, hit, death), a team-colour mask pass, and atlas packing (trim, outline, shelf-pack into WebP with Phaser JSON and per-frame anchors).
- `scripts/assets/{units,structures,environments}/` hold one module per age.
- Outputs: `public/assets/atlases/{units,structures}/`, `public/assets/ui/portraits/`, `public/assets/environments/<age>/`. Source `.blend` files are saved to `assets-source/blender/`.
- The scripts run through Blender's command line; during development a live Blender MCP connection was also used to preview models. Assets were built with a Blender 5.x build.

### Project structure

```
src/game/config/     gameConfig.json (all balance data) + validating resolver
src/game/sim/        MatchSim (headless deterministic simulation) and AiController
src/game/view/       Phaser renderers: units, fortresses, projectiles, battlefield, FX, Echo
src/game/scenes/     BattleScene: drives the sim, renderers, attract mode and cinematics
src/game/content/    codex text, progression, challenges and achievements
src/audio/           procedural Web Audio engine, SFX recipes, per-age music themes
src/state/           UI/game bridge, persistence and save migration
src/ui/              React HUD, menus, dialogs and ornaments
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

Age of War: Echoes is an original game in the lane-warfare genre. Its ages, units, art, interface, music and sound are created for this project. It does not reuse names, art, audio or levels from any existing game. The music track used by earlier versions of this repository has been removed; all audio is now synthesised at runtime.

Fonts: [Cinzel](https://fonts.google.com/specimen/Cinzel) and [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) (SIL Open Font License), bundled via Fontsource.

Built with [Phaser 3](https://phaser.io), [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com) and [Blender](https://www.blender.org).
