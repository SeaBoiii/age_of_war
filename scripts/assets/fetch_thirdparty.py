"""
Download the third-party models listed in scripts/assets/thirdparty_manifest.json into assets-build/ (git-ignored) and
verify their checksums. Models without a direct URL (Sketchfab needs a signed-in download) are listed with instructions.

  python scripts/assets/fetch_thirdparty.py
"""
import hashlib
import json
import os
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    with open(os.path.join(HERE, 'thirdparty_manifest.json'), encoding='utf-8') as fh:
        manifest = json.load(fh)
    for rel, entry in manifest['files'].items():
        dest = os.path.join(ROOT, 'assets-build', *rel.split('/'))
        if 'url' not in entry:
            state = 'present' if os.path.exists(dest) else 'MISSING'
            print(f'[fetch_thirdparty] {rel}: {state} (manual) - {entry["how_to_get"]}')
            continue
        if not os.path.exists(dest) or sha256(dest) != entry['sha256']:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            request = urllib.request.Request(entry['url'], headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(request, timeout=120) as resp, open(dest + '.part', 'wb') as out:
                out.write(resp.read())
            os.replace(dest + '.part', dest)
        if sha256(dest) != entry['sha256']:
            raise SystemExit(f'checksum mismatch for {rel}')
        print(f'[fetch_thirdparty] {rel}: ok ({entry["title"]} by {entry["author"]}, {entry["licence"]})')


main()
