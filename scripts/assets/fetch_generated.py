"""
Re-download the AI-generated sources listed in scripts/assets/generated_manifest.json into assets-build/gen/
(git-ignored). Needed only to rebuild the generated units (treant, runic golem, gyrocopter, comet lancer, the painted
KayKit-skeleton units), the turret heads or the painted UI art; the game itself ships the processed WebP outputs.

  python scripts/assets/fetch_generated.py
"""
import json
import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets-build', 'gen')


def main():
    with open(os.path.join(HERE, 'generated_manifest.json'), encoding='utf-8') as fh:
        manifest = json.load(fh)
    os.makedirs(OUT, exist_ok=True)
    fetched = 0
    for name, entry in manifest['files'].items():
        dest = os.path.join(OUT, name)
        if os.path.exists(dest):
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        # Generation outputs live on the results CDN; uploaded inputs (the keyed unit concepts) carry their own url.
        url = entry.get('url') or manifest['cdn'] + entry['file']
        with urllib.request.urlopen(url, timeout=120) as resp, open(dest + '.part', 'wb') as out:
            out.write(resp.read())
        os.replace(dest + '.part', dest)
        fetched += 1
    print(f'[fetch_generated] {fetched} downloaded, {len(manifest["files"])} listed, in {os.path.relpath(OUT, ROOT)}')


main()
