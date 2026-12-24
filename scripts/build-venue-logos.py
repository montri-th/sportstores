#!/usr/bin/env python3
"""CityMETER · Sport Stores — venue marks, taken from what CityMETER · Shopping Center publishes, by venue id only.

    python3 -I scripts/build-venue-logos.py --shoppingcenter <montri-th/shoppingcenter checkout> --read-on YYYY-MM-DD \
        [--cache <scratch folder>]

What a venue logo is here: the mark of a shopping centre or another host place, shown beside the venue's name in the
panel, in venue lists and in a listing's details. Collecting a file is not a trademark licence; marks stay the property
of their owners.

Identity. This demo's research master collects no venue mark, so a venue shows one only when the Shopping Center demo
of the family already published one for the same venue id (its data/venue-logos.json `venues`): matched by venue id
only — never by a name or a distance. A file is taken only when its bytes equal the SHA-256 that registry records.

Delivery. As the brand marks (scripts/logo_sprite.py): a rendition scaled down uniformly to at most 160 px on its longer
side — never enlarged, recoloured or traced — as WebP or PNG, whichever is smaller; a small SVG is carried as it is, and a
wide blank margin round a small mark is left out (`shownBox` = the box of the original that is shown). Renditions stand in one SVG sprite (assets/venue-logos.svg, then -2.svg … when a file would pass 2.4 MB), each on the
plate the Shopping Center registry gives that mark. data/venue-logos.json is the registry AND the manifest: per mark the
SHA-256 of the original file and of the rendition, the symbol, its sprite file, the plate and the role.

Published links. The page a mark was found on is written only as an https link that is not a Google link and carries no
contact detail (scripts/contact_rule.py); the address of the image file itself is not published.
"""
import argparse, hashlib, json, re, subprocess, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import logo_sprite as L   # noqa: E402
from contact_rule import link_contact, reads_as_contact   # noqa: E402

DATASET = json.load(open(ROOT / 'scripts/dataset.json', encoding='utf-8'))
ROLES = ('venue_specific', 'parent_complex', 'shared_chain_banner', 'shared_department_store_banner')
PLATES = {L.SOFT: 's', L.WHITE: 'w', L.DARK: 'd'}


def blob(repo, path):
    """A file of a checkout; from git when the working tree does not hold it (a sparse checkout)."""
    p = Path(repo) / path
    if p.exists():
        return p.read_bytes()
    return subprocess.run(['git', '-C', str(repo), 'show', f'HEAD:{path}'], check=True, capture_output=True).stdout


def head(repo):
    """The commit of a checkout; an export of one (git archive) says it in .git/HEAD."""
    h = Path(repo) / '.git/HEAD'
    if h.is_file():
        v = h.read_text().strip()
        if re.fullmatch(r'[0-9a-f]{40}', v):
            return v
    return subprocess.run(['git', '-C', str(repo), 'rev-parse', 'HEAD'], check=True, capture_output=True, text=True).stdout.strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shoppingcenter', required=True)
    ap.add_argument('--luxury', help='not read: this demo takes venue marks from the Shopping Center registry only')
    ap.add_argument('--read-on', required=True)
    ap.add_argument('--cache')
    a = ap.parse_args()
    data = json.load(open(ROOT / DATASET.get('dataFile', 'data/shops.json'), encoding='utf-8'))
    sc = json.load(open(Path(a.shoppingcenter) / 'data/venue-logos.json', encoding='utf-8'))
    commit = head(a.shoppingcenter)
    sc_assets = {x['key']: x for x in sc['assets']}
    links = {}
    for v in sc.get('venues', []):
        if v.get('id') and v.get('key') in sc_assets and v['id'] not in links:
            links[v['id']] = v
    cache = Path(a.cache) if a.cache else None
    assets, centers, issues, symbols = {}, [], [], {}
    withheld, roles = Counter(), Counter()
    for c in data['centers']:
        link = links.get(c.get('externalId') or '')
        if not link:
            continue
        role = link.get('role') or 'venue_specific'
        if role not in ROLES:
            sys.exit(f"{c['id']}: the Shopping Center registry gives a role this builder does not know: {role!r}")
        asset = sc_assets[link['key']]
        sha = str(asset.get('sha256') or '').lower()
        raw = blob(a.shoppingcenter, asset['file'])
        if not re.fullmatch(r'[0-9a-f]{64}', sha) or hashlib.sha256(raw).hexdigest() != sha:
            issues.append({'center': c['id'], 'reason': 'sha256_mismatch'})
            continue
        plate = asset.get('background') if asset.get('background') in PLATES else L.SOFT
        key = 'VL-' + sha[:16]
        if key not in assets:
            try:
                r = L.cached_rendition(raw, sha, cache)
            except Exception as e:      # a file no rendition can be made of is said, never replaced
                issues.append({'center': c['id'], 'reason': 'file_not_readable', 'detail': type(e).__name__})
                continue
            sid = f'vlogo-{sha[:16]}-{PLATES[plate]}'
            symbols[sid] = L.symbol(sid, r, plate)
            rec = {'key': key, 'spriteId': sid, 'file': '', 'sourceSHA256': sha, 'sourceBytes': len(raw),
                   'renditionSHA256': L.sha256(r['bytes']), 'renditionBytes': len(r['bytes']), 'rendition': r['kind'],
                   'mime': r['mime'], 'width': r['width'], 'height': r['height'], 'background': plate,
                   **({'shownBox': r['trim'], 'originalWidth': r['originalWidth'], 'originalHeight': r['originalHeight']} if r.get('trim') else {})}
            page, site, why = L.source_page(asset.get('sourcePage'))
            if page:
                rec['sourcePage'] = page
            elif why:
                rec['sourceSite'], rec['sourceWithheld'] = site, why
                withheld[why] += 1
            if re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(asset.get('checkedOn') or '')):
                rec['checkedOn'] = asset['checkedOn']
            rec['from'] = f'montri-th/shoppingcenter@{commit[:7]}'
            if asset['key'] != key:
                rec['familyKey'] = asset['key']
            assets[key] = rec
        roles[role] += 1
        centers.append({'id': c['id'], 'name': c['name'], 'key': key, 'role': role, 'from': 'shoppingcenter'})

    for old in ROOT.glob('assets/venue-logos*.svg'):
        old.unlink()
    sprites = []
    if symbols:
        packed = L.pack(symbols, 'assets/venue-logos.svg', lambda n: f'assets/venue-logos-{n}.svg')
        where = {}
        for path, body, ids in packed:
            raw = body.encode('utf-8')
            (ROOT / path).write_bytes(raw)
            digest = L.sha256(raw)
            sprites.append({'url': path, 'sha256': digest, 'revision': digest[:12], 'bytes': len(raw), 'symbols': len(ids)})
            for sid in ids:
                where[sid] = path
        for rec in assets.values():
            rec['file'] = where[rec['spriteId']]
    for rec in assets.values():
        if rec.get('sourcePage') and link_contact(rec['sourcePage']):
            sys.exit(f"{rec['key']}: the source page's address carries a contact detail")
        if rec.get('sourceSite') and reads_as_contact(rec['sourceSite']):
            sys.exit(f"{rec['key']}: the source site still reads as a contact detail")
    n_centers = len(data['centers'])
    meta = {'asOf': a.read_on, 'version': f'{a.read_on}-r1', 'count': len(assets), 'sprites': sprites,
            'delivery': f'renditions at most {L.MAX_SIDE} px on the longer side (scripts/logo_sprite.py, rule {L.RULE}); never enlarged, recoloured or traced; a wide blank margin round a small mark is left out (shownBox)',
            'registry': f'CityMETER · Shopping Center demo, data/venue-logos.json (montri-th/shoppingcenter@{commit[:7]}), matched by venue id only',
            'masterTab': 'The research master of this demo collects no venue mark.',
            'centersWithLogo': len(centers), 'centers': n_centers, 'roles': dict(sorted(roles.items())),
            'sourceLinksWithheld': dict(sorted(withheld.items())),
            'status': 'complete' if not issues else 'partial',
            'coverage': f'{len(centers)} of {n_centers} venues have a mark in the CityMETER · Shopping Center demo; the others show their names.',
            'rights': 'Venue marks remain the property of their owners; collecting a file is not a trademark licence.',
            'licenseNote': 'โลโก้สถานที่เป็นของเจ้าของเครื่องหมาย การเก็บไฟล์ไว้แสดงในเดโมไม่ใช่ใบอนุญาตใช้เครื่องหมายการค้า'}
    with open(ROOT / 'data/venue-logos.json', 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'assets': sorted(assets.values(), key=lambda x: x['key']), 'centers': centers, 'venues': [], 'issues': issues},
                  f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(json.dumps({'assets': len(assets), 'centers': len(centers), 'of': n_centers, 'roles': dict(roles), 'issues': issues,
                      'sprites': [[s['url'], s['bytes']] for s in sprites], 'sourceLinksWithheld': dict(withheld)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
