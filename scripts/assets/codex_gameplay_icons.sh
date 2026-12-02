#!/usr/bin/env bash
# Paint the formation emblems, elite ability icons, elite badges and two ground effects with the Codex CLI image tool
# (signed-in ChatGPT plan), in the style of the shared Echo icons. Output: assets-build/codex/gameplay/<name>.png on a
# flat chroma-key background; import with  python scripts/assets/import_gameplay_icons.py
# Usage: bash scripts/assets/codex_gameplay_icons.sh [group ...]   (default: all groups, in parallel)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets-build/codex/gameplay"
mkdir -p "$OUT"
MODEL="${CODEX_MODEL:-gpt-6.1-sol}"
REF="$ROOT/assets-build/codex/style_reference.png"   # written by codex_echo_icons.sh (the four shared Echo icons)

ICON="Match the art style of the attached reference strip exactly: a single free-standing glossy hand-painted mobile strategy-game icon object, chunky readable silhouette, bold dark outline, rich saturated colours, soft inner highlights and a small magical glow, seen slightly from the front, filling about 80% of a square frame, centred. No frame, no medallion, no circle background, no text, no letters, no border, no shadow on the ground."
EFFECT="In the painted style of the attached reference strip (glossy hand-painted strategy-game art, bold dark outline, rich colours): a ground effect seen from the side and slightly above, as it would sit on a battlefield lane under a unit's feet. It is wide and low (about three times wider than tall), centred, filling the frame's width with a small margin. No characters, no ground plane, no text, no border."

declare -A SETS
SETS[formations]="icon|formation_shield_wall|Shield Wall formation: three tall overlapping rectangular tower shields in a tight row, iron rims and studs, a warm golden protective shimmer along their edges
icon|formation_volley_line|Volley Line formation: three arrows flying together in parallel arcs above a curved longbow, golden motion trails
icon|formation_spearhead|Spearhead formation: a bold wedge of three spear tips pointing forward-right, polished steel with a red war pennant, speed lines"
SETS[elites]="icon|elite_wildfire|Wildfire: a round clay firepot cracking open as it hits the ground, a ring of roaring orange flames spreading from it
icon|elite_withering_hex|Withering Hex: a cracked violet crystal orb wrapped in thorny withered vines, burning with sickly green-violet flame, embers and curling smoke rising (no stars, no geometric star shapes, no religious or occult symbols)
icon|elite_twin_totems|Twin Totems: two small rune-carved brass sentry totems side by side, each with a glowing orange lamp eye, linked by an arc of orange energy
icon|elite_shadowstep|Shadowstep: a dark violet scythe blade slicing through a swirling purple void portal, wisps of shadow trailing behind"
SETS[nature]="icon|elite_rootbind|Rootbind: thick gnarled tree roots coiling up out of the earth to bind around a broken iron chain link, green life glow and small leaves
effect|fx_roots|grasping tree roots: a low tangle of thick gnarled brown roots with a few green leaves curling up out of the earth in a wide low clump"
SETS[badges]="icon|elite_crest|Elite crest: a golden laurel wreath around a small star-topped red-and-gold shield, gleaming highlights
icon|elite_lock|Locked: a heavy ornate iron padlock with a gold keyhole plate and a short length of chain
effect|fx_burning_ground|burning ground: a low wide patch of crackling orange-and-yellow flames with glowing embers and wisps of smoke"

run_group() {
  local group="$1" bg="#00FF00" bgname="pure chroma green (#00FF00)"
  if [ "$group" = "nature" ]; then bg="#FF00FF"; bgname="pure magenta (#FF00FF)"; fi
  local list="" kind name text n=0
  while IFS='|' read -r kind name text; do
    [ -z "$name" ] && continue
    n=$((n + 1))
    if [ "$kind" = "effect" ]; then
      list+="- ${name}.png (landscape, 3:2): ${EFFECT} The effect: ${text}."$'\n'
    else
      list+="- ${name}.png (square): ${ICON} The icon: ${text}."$'\n'
    fi
  done <<< "${SETS[$group]}"
  local prompt="Use your image generation tool to create ${n} separate images, one per line below, each as its own generation. Every image must sit on a completely flat, uniform ${bgname} background with nothing else in it, and the subject itself must not use that background colour. After each generation, copy the generated PNG into the current working directory under the exact file name given. When all are saved, print the file names and their pixel sizes.
${list}"
  # The prompt goes before -i: --image takes several files and would swallow it.
  codex exec -m "$MODEL" -c model_reasoning_effort=medium --skip-git-repo-check --sandbox workspace-write -C "$OUT" "$prompt" -i "$REF" \
    < /dev/null > "$OUT/log_${group}.txt" 2>&1
  echo "[codex_gameplay_icons] $group done: $(ls "$OUT"/*.png 2>/dev/null | wc -l) images so far"
}

SELECTED=("$@")
[ ${#SELECTED[@]} -eq 0 ] && SELECTED=(formations elites nature badges)
for group in "${SELECTED[@]}"; do
  run_group "$group" &
done
wait
ls "$OUT"/*.png 2>/dev/null | wc -l
