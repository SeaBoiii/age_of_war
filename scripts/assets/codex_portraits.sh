#!/usr/bin/env bash
# Paint the unit card portraits with the Codex CLI image tool (runs on the signed-in ChatGPT plan).
# Each unit's Blender portrait (assets-build/codex/portraits/ref_<unit>.png) is the identity reference, the painted
# Echo icons (style_reference.png) the style reference. Output: assets-build/codex/portraits/portrait_<unit>.png on a
# flat chroma-key background; import with  python scripts/assets/import_portraits.py
# Usage: bash scripts/assets/codex_portraits.sh [age ...]   (default: all five ages, in parallel)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets-build/codex/portraits"
MODEL="${CODEX_MODEL:-gpt-6.1-sol}"
STYLE_REF="$OUT/style_reference.png"

STYLE="Paint it in the art style of the attached style reference (glossy hand-painted mobile strategy-game art, chunky readable shapes, bold dark outline, rich saturated colours, soft rim light). Framing: a heroic head-and-shoulders bust in three-quarter view turned toward the right, the head in the upper half of the frame, the body cropped at mid-chest by the bottom edge of the image (creatures and machines: their head or front fills the frame the same way). Keep the character's identity from its identity reference: the same outfit, armour, colours, props and any blue team-coloured cloth. No text, no frame, no border, no card, no background scenery."

declare -A UNITS
UNITS[hearth]="militia_swordsman|a stocky militia swordsman in a quilted gambeson and an iron kettle helmet, a round wooden shield and a short sword
hedge_archer|a young archer in a blue hood with a crossbow
pike_guard|a knight in full plate with a visored great helm and a blue-and-white shield, holding a pike
firepot_thrower|a bearded barbarian in a bear-pelt hood holding a smoking clay firepot"
UNITS[arcane]="ward_acolyte|a hooded acolyte in a blue hood with a short sword and a red-and-white heraldic shield
battlemage|a young mage in a wide blue wizard hat and violet robes
hexer|a skeleton mage in a blue wizard hat and a purple robe with a bone staff
spellblade|a red-haired rogue swordsman in a blue cloak with twin blades"
UNITS[beast]="wolf_rider|a bearded barbarian in a bear-pelt hood riding a grey wolf (show both the rider and the wolf's head)
treant|a walking tree giant of bark and moss with a leafy crown and glowing eyes
wyvern_skirmisher|a reddish-brown two-legged wyvern with membranous wings and a horned head, mid-flight, wings raised
spirit_shaman|a young shaman with black hair in a green tunic holding a spirit staff"
UNITS[runeforge]="runic_golem|an armoured stone-and-bronze golem with glowing blue runes
rune_gunner|a bearded warrior in a bear-pelt hood shouldering a rune-etched rifle
siege_artificer|an armoured engineer knight in a helmet carrying a glowing rune bomb
sentry_totem|a mechanical sentry turret totem on a tripod with a glowing lamp eye and a brass barrel
gyrocopter|a brass steampunk gyrocopter gunship with a spinning rotor and twin guns"
UNITS[astral]="portal_knight|a knight in silver plate and a visored helm with a greatsword and a blue cape
starcaller|a young mage with a golden star crown and dark blue robes
void_reaper|a hooded skeleton reaper in a blue hood with a scythe
comet_lancer|a silver-armoured knight with a lance riding a white-and-gold comet sled"

run_age() {
  local age="$1" bg="#00FF00" bgname="pure chroma green (#00FF00)"
  if [ "$age" = "beast" ]; then bg="#FF00FF"; bgname="pure magenta (#FF00FF)"; fi
  local list="" refs=("$STYLE_REF") n=1 unit text
  while IFS='|' read -r unit text; do
    [ -z "$unit" ] && continue
    n=$((n + 1))
    refs+=("$OUT/ref_${unit}.png")
    list+="- portrait_${unit}.png: ${text}. Identity reference: attached image ${n} (ref_${unit}.png)."$'\n'
  done <<< "${UNITS[$age]}"
  local prompt="Use your image generation tool to create one portrait per line below, each as its own generation (attached image 1 is the style reference). ${STYLE} Every image must sit on a completely flat, uniform ${bgname} background with nothing else in it, and the character must not use that background colour. After each generation, copy the generated PNG into the current working directory under the exact file name given. When all are saved, print the file names and their pixel sizes.
${list}"
  # The prompt goes before -i: --image takes several files and would swallow it.
  codex exec -m "$MODEL" -c model_reasoning_effort=medium --skip-git-repo-check --sandbox workspace-write -C "$OUT" "$prompt" -i "${refs[@]}" \
    < /dev/null > "$OUT/log_${age}.txt" 2>&1
  echo "[codex_portraits] $age done: $(ls "$OUT"/portrait_*.png 2>/dev/null | wc -l) portraits so far"
}

AGES=("$@")
[ ${#AGES[@]} -eq 0 ] && AGES=(hearth arcane beast runeforge astral)
for age in "${AGES[@]}"; do
  run_age "$age" &
done
wait
ls "$OUT"/portrait_*.png 2>/dev/null | wc -l
