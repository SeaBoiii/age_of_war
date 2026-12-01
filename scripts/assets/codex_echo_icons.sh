#!/usr/bin/env bash
# Generate the per-age Echo command icons with the Codex CLI's image tool (runs on the signed-in ChatGPT plan).
# Output: assets-build/codex/echo_<age>_<ability>.png on a flat chroma-key background; import with
#   python scripts/assets/import_echo_icons.py
# Usage: bash scripts/assets/codex_echo_icons.sh [age ...]   (default: all five ages, run in parallel)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets-build/codex"
mkdir -p "$OUT"
MODEL="${CODEX_MODEL:-gpt-6.1-sol}"
REF="$OUT/style_reference.png"
python - "$ROOT" "$REF" <<'PY'
import sys
from PIL import Image
root, ref = sys.argv[1], sys.argv[2]
names = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike']
ims = [Image.open(f'{root}/public/assets/ui/art/{n}.webp').convert('RGBA') for n in names]
strip = Image.new('RGB', (256 * 4, 256), (0, 255, 0))
for k, im in enumerate(ims):
    strip.paste(im, (256 * k, 0), im)
strip.save(ref)
PY

STYLE="Match the art style of the attached reference strip exactly: a single free-standing glossy hand-painted mobile strategy-game icon object, chunky readable silhouette, bold dark outline, rich saturated colours, soft inner highlights and a small magical glow, seen slightly from the front, filling about 80% of a square frame, centred. No frame, no medallion, no circle background, no text, no letters, no border, no shadow on the ground."

declare -A SUBJECTS
SUBJECTS[hearth]="rally|War Horn: a curved bronze-and-ivory war horn with leather straps, golden sound waves bursting from its bell
aegis|Shield Wall: three overlapping round wooden shields with iron rims and red-and-cream painted faces, a warm amber protective shimmer
ancestral_echo|Echo of the First Hearth: a ghostly amber spirit of a bearded militia warrior with a sword rising out of a crackling hearth fire
chrono_strike|Sundering Bell: a great cracked bronze bell ringing, golden shockwave rings and stone shards flying from the crack"
SUBJECTS[arcane]="rally|Mana Surge: a swirling violet-and-cyan mana orb with arcane runes spiralling upward from it
aegis|Ward Lattice: a translucent hexagonal lattice shield of glowing cyan rune lines over a silver kite shield
ancestral_echo|Echo of the Pike Line: three spectral violet pikemen in a row with crossed glowing pikes
chrono_strike|Starlit Rift: a jagged tear in reality full of stars, ringed by a cracked violet rune circle"
SUBJECTS[beast]="rally|Primal Howl: a fierce grey wolf head howling with green spirit wind swirling from its jaws
aegis|Barkskin: a heavy round shield of living oak bark with sprouting leaves and moss, green life glow
ancestral_echo|Echo of the Ward Circle: a ring of mossy standing stones with spectral green spirit figures rising between them
chrono_strike|Thunderroot: gnarled glowing roots erupting from the earth, struck by a crackling green-white lightning bolt"
SUBJECTS[runeforge]="rally|Overdrive: a red-hot iron gear with a brass pressure gauge, steam and orange sparks bursting out
aegis|Rune Plating: a riveted dark steel armour plate with a glowing orange rune etched in its centre
ancestral_echo|Echo of the Wild Hunt: a spectral wolf leaping beside a ghostly antlered hunter in orange spirit fire
chrono_strike|Forgefall: a giant molten forge hammer falling like a meteor onto an anvil, molten sparks splashing"
SUBJECTS[astral]="rally|Celestial Chorus: a golden lyre strung with starlight, glowing music notes and small stars rising from it
aegis|Aurora Shell: a white-and-gold shield wrapped in shimmering cyan and violet aurora ribbons
ancestral_echo|Echo of the Iron Giants: a spectral rune-carved stone golem made of pale blue starlight
chrono_strike|Starfall Fracture: a blazing falling star cracking a floating marble tile, white and cyan light shards"

run_age() {
  local age="$1" bg="#00FF00" bgname="pure chroma green (#00FF00)"
  if [ "$age" = "beast" ]; then bg="#FF00FF"; bgname="pure magenta (#FF00FF)"; fi
  local list="" ability text
  while IFS='|' read -r ability text; do
    [ -z "$ability" ] && continue
    list+="- echo_${age}_${ability}.png -> ${text}"$'\n'
  done <<< "${SUBJECTS[$age]}"
  local prompt="Use your image generation tool to create FOUR separate images, one per line below, each as its own generation. ${STYLE} Every image must sit on a completely flat, uniform ${bgname} background with nothing else in it, and the icon itself must not use that background colour. After each generation, copy the generated PNG into the current working directory under the exact file name given. When all four are saved, print the four file names and their pixel sizes.
${list}"
  # The prompt goes before -i: --image takes several files and would swallow it.
  codex exec -m "$MODEL" -c model_reasoning_effort=medium --skip-git-repo-check --sandbox workspace-write -C "$OUT" "$prompt" -i "$REF" \
    < /dev/null > "$OUT/log_${age}.txt" 2>&1
  echo "[codex_echo_icons] $age done: $(ls "$OUT"/echo_"${age}"_*.png 2>/dev/null | wc -l) of 4 files"
}

AGES=("$@")
[ ${#AGES[@]} -eq 0 ] && AGES=(hearth arcane beast runeforge astral)
for age in "${AGES[@]}"; do
  run_age "$age" &
done
wait
ls -la "$OUT"/echo_*.png 2>/dev/null
