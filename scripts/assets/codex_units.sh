#!/usr/bin/env bash
# Paint full-body T-pose concepts of the KayKit-based units with the Codex CLI image tool (signed-in ChatGPT plan).
# Each concept repaints the unit's clay T-pose reference (render_pose_refs.py) as the character on its painted card
# portrait, so SAM 3 image-to-3D (see generated_manifest.json) returns a mesh that fits the KayKit skeleton and keeps
# the card's look. Weapons are painted pointing straight up so they reconstruct cleanly; lib/paintedunit.py turns them.
# Output: assets-build/codex/units/concept_<unit>.png
# Usage: bash scripts/assets/codex_units.sh [age ...]   (default: all five ages, in parallel)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets-build/codex/units"
PORTRAITS="$ROOT/assets-build/codex/portraits"
mkdir -p "$OUT"
MODEL="${CODEX_MODEL:-gpt-6.1-sol}"

STYLE="Paint a full-body game character model sheet of ONE character: the character from its card portrait (identity reference), standing in exactly the pose and body proportions of its clay pose reference. The pose is a T-pose seen straight from the front (orthographic front view, facing the viewer, not turned): both arms stretched straight out horizontally to the sides, legs straight and slightly apart, feet flat. Keep the chunky chibi proportions of the pose reference (big head, short sturdy body). Keep the portrait's identity exactly: the same face, hair, hat, hood or helmet, outfit, armour, colours and blue team-coloured cloth, in the same glossy hand-painted strategy-game style with fine texture detail and soft even lighting. Any cape or cloak hangs straight down behind the body. The whole character is visible and centred with a small margin, on a completely plain flat light grey background (#B4B4B4): no shadow, no ground, no scenery, no text, no frame."

declare -A UNITS
UNITS[hearth]="hedge_archer|a crossbow gripped by its stock in the right fist, held vertically with the bow end pointing straight up
pike_guard|a long pike gripped in the right fist, held vertically with the spear head pointing straight up, and the blue-and-white heater shield strapped to the left forearm facing the viewer
firepot_thrower|a smoking round clay firepot held in the right fist"
UNITS[arcane]="ward_acolyte|a short sword gripped in the right fist, held vertically with the blade pointing straight up, and the red-and-white checkered heater shield strapped to the left forearm facing the viewer
battlemage|a wooden mage staff gripped in the right fist, held vertically with its crystal head pointing straight up
hexer|a bone staff gripped in the right fist, held vertically with its knobbed end pointing straight up
spellblade|a short sword in the right fist and a dagger in the left fist, both held vertically with the blades pointing straight up"
UNITS[beast]="spirit_shaman|a carved spirit staff with a turquoise charm gripped in the right fist, held vertically with its head pointing straight up"
UNITS[runeforge]="rune_gunner|a rune-etched blunderbuss rifle gripped by its handle in the right fist, held vertically with the muzzle pointing straight up
siege_artificer|a glowing blue rune bomb held in the right fist"
UNITS[astral]="portal_knight|a greatsword gripped in the right fist, held vertically with the blade pointing straight up
starcaller|a slender star-topped staff gripped in the right fist, held vertically with the star pointing straight up
void_reaper|a scythe gripped in the right fist, held vertically with the curved blade at the top"

run_age() {
  local age="$1" list="" refs=() n=0 unit text
  while IFS='|' read -r unit text; do
    [ -z "$unit" ] && continue
    refs+=("$OUT/pose_${unit}.png" "$PORTRAITS/portrait_${unit}.png")
    list+="- concept_${unit}.png: holding ${text}. Clay pose reference: attached image $((n + 1)); identity reference: attached image $((n + 2))."$'\n'
    n=$((n + 2))
  done <<< "${UNITS[$age]}"
  local prompt="Use your image generation tool to create one image per line below, each as its own generation. ${STYLE} The character's right hand is on the viewer's left. After each generation, copy the generated PNG into the current working directory under the exact file name given. When all are saved, print the file names and their pixel sizes.
${list}"
  # The prompt goes before -i: --image takes several files and would swallow it.
  codex exec -m "$MODEL" -c model_reasoning_effort=medium --skip-git-repo-check --sandbox workspace-write -C "$OUT" "$prompt" -i "${refs[@]}" \
    < /dev/null > "$OUT/log_${age}.txt" 2>&1
  echo "[codex_units] $age done: $(ls "$OUT"/concept_*.png 2>/dev/null | wc -l) concepts so far"
}

AGES=("$@")
[ ${#AGES[@]} -eq 0 ] && AGES=(hearth arcane beast runeforge astral)
for age in "${AGES[@]}"; do
  run_age "$age" &
done
wait
ls "$OUT"/concept_*.png 2>/dev/null | wc -l
