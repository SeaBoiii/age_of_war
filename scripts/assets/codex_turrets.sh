#!/usr/bin/env bash
# Paint the 15 turret head concepts with the Codex CLI image tool (signed-in ChatGPT plan). They are turned into meshes
# with SAM 3 image-to-3D (see scripts/assets/generated_manifest.json) and rendered by build_structures.py.
# Output: assets-build/codex/turrets/concept_<turret>.png
# Usage: bash scripts/assets/codex_turrets.sh [age ...]   (default: all five ages, in parallel)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets-build/codex/turrets"
mkdir -p "$OUT"
MODEL="${CODEX_MODEL:-gpt-6.1-sol}"
STYLE_REF="$ROOT/assets-build/codex/portraits/style_reference.png"

STYLE="Game asset concept of ONE object: the rotating weapon head of a fortress turret, seen from the side in a three-quarter view with the muzzle or business end pointing to the RIGHT, viewed slightly from above. It sits on a short round turntable collar at its base and has no tower, wall or stand below that collar. Chunky stylised proportions with hand-painted textures, worn edges and fine detail, in the art style of the attached reference (glossy hand-painted strategy-game art). The whole object is visible and centred with a small margin, on a completely plain flat light grey background (#B4B4B4), no shadow, no ground, no scenery, no text, no frame."

declare -A TURRETS
TURRETS[hearth]="ballista|a heavy wooden siege ballista with iron-banded bow arms, a taut bowstring, a loaded iron-tipped bolt and a winch with spoked handles
stone_thrower|a compact wooden torsion catapult (mangonel) with a rope-wound torsion bundle and a throwing arm holding a round stone in its cup
volley_loft|a wooden repeating volley launcher: a rack of six small crossbows stacked in two rows on a pivoting frame, iron fittings"
TURRETS[arcane]="runed_ballista|a silver-and-violet enchanted ballista with glowing cyan rune lines on its bow arms and a crystal-tipped bolt
ember_font|an arcane fire cannon: a bronze-and-violet flared barrel like a fountain bowl, spouting swirling orange and violet magic flame, rune bands
frost_spire|an ice crystal launcher: a long frost-blue crystal spire held in a silver gimbal frame, frost mist curling off it"
TURRETS[beast]="thunder_harpoon|a harpoon launcher of bone and wood lashed with vines, a barbed bone harpoon loaded, a crackling green thunder stone at the back
boulder_sling|a giant sling made from a bent living tree trunk as the throwing arm, a mossy boulder in a leather pouch, roots and leaves
thorn_spitter|a carnivorous pod plant turret: a fleshy red-and-green pod with a gaping thorny maw aimed right, a collar of big leaves"
TURRETS[runeforge]="runecannon|a dark iron rune-etched cannon barrel with brass bands and glowing orange runes on a short iron trunnion cradle
rocket_battery|a dwarven rocket rack: six brass-tipped rockets in a riveted iron box frame, fins at the back, orange rune glow
storm_coil|a lightning coil gun: stacked copper coils along a short barrel ending in a glowing orange energy orb, brass fittings"
TURRETS[astral]="starfall_prism|a white-and-gold celestial cannon cradling a large glowing pale-cyan star crystal prism as its barrel
nova_mortar|a white marble and gold mortar with a wide upward-angled bell mouth, cyan starlight glowing inside, gold filigree
void_lance|a long sleek lance cannon of dark violet metal and silver with a glowing magenta-violet void core along its length"

run_age() {
  local age="$1" list="" turret text
  while IFS='|' read -r turret text; do
    [ -z "$turret" ] && continue
    list+="- concept_${turret}.png: ${text}."$'\n'
  done <<< "${TURRETS[$age]}"
  local prompt="Use your image generation tool to create one image per line below, each as its own generation. ${STYLE} After each generation, copy the generated PNG into the current working directory under the exact file name given. When all are saved, print the file names and their pixel sizes.
${list}"
  # The prompt goes before -i: --image takes several files and would swallow it.
  codex exec -m "$MODEL" -c model_reasoning_effort=medium --skip-git-repo-check --sandbox workspace-write -C "$OUT" "$prompt" -i "$STYLE_REF" \
    < /dev/null > "$OUT/log_${age}.txt" 2>&1
  echo "[codex_turrets] $age done: $(ls "$OUT"/concept_*.png 2>/dev/null | wc -l) concepts so far"
}

AGES=("$@")
[ ${#AGES[@]} -eq 0 ] && AGES=(hearth arcane beast runeforge astral)
for age in "${AGES[@]}"; do
  run_age "$age" &
done
wait
ls "$OUT"/concept_*.png 2>/dev/null | wc -l
