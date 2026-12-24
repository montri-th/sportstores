#!/usr/bin/env python3
"""CityMETER · Sport Stores — brand marks, as the research master collected them, scaled down for delivery.

    python3 -I scripts/build-brand-logos.py --master <xlsx export of the research master> \
        --library <folder of logo files named <sha256>.<ext>> --read-on YYYY-MM-DD \
        [--master-sha256 <SHA-256 of the receipt>] [--cache <scratch folder>]

What a logo is here: a mark the research sheet collected for a brand, shown to identify that brand on pins, lists and
details. Collecting a file is not a trademark licence; marks stay the property of their owners.

Identity. A file is used for a brand only when its SHA-256 equals the hash the master records for that brand id — never
by a name, a file name or a likeness. The builder reads the master export itself (tab and columns of
scripts/dataset.json `logos`) and takes bytes only from the library folder, where each file is named by its SHA-256;
the bytes are hashed again here. The page finds a mark by the brand's name as data/shops.json writes it for that brand
id; a name that two brand ids share gets no mark.

Which marks show (scripts/dataset.json `logos.status` and `logos.roles` list every value of the master; a value that is
not listed stops the build):
  own          the brand's own mark                                              → role `brand` (or `brand_lockup`)
  other_source the brand's mark, collected from a retailer or another source     → role `brand_other_source`
  fallback     a mark the master collected for the brand from another party      → role `shared_banner` or `parent`
  shared       a group's banner the master records for the brand                 → role `shared_banner`
  historical   a past mark the master keeps for the brand                        → role `historical`
  unsettled    the master has not settled whose mark it is                       → not shown
  none         the master holds no file                                          → nothing to show
A mark that is not the brand's own says so: its role is in the registry and its accessible name says whose mark it is.

A file whose picture shows a telephone number is not used (scripts/dataset.json `logos.pictureShowsContact`, by SHA-256):
the brand shows its name and the manifest gives the reason.

Delivery. Not the original bytes but a rendition (scripts/logo_sprite.py): the mark scaled down uniformly to at most
160 px on its longer side — never enlarged, recoloured or traced — as WebP or PNG, whichever is smaller; a small SVG is
carried as it is. A wide blank margin round a small mark is left out (`blank_trim`): the manifest names the box shown. Renditions stand in SVG sprite files (assets/brand-logos.svg, then
assets/brand-logos-2.svg … when one file would pass about 2.4 MB), one <symbol> per file and backing plate.
assets/brand-logos-manifest.json records, per mark, the SHA-256 of the original and of the rendition;
data/brand-logos.json is the registry the page reads (js/brand-logos.js).
"""
import argparse, json, re, sys
from collections import Counter
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent))
import logo_sprite as L   # noqa: E402
from contact_rule import link_contact, reads_as_contact   # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / 'dataset.json').read_text(encoding='utf-8'))
CLASSES = {'own', 'other_source', 'fallback', 'shared', 'historical', 'unsettled', 'none'}
ROLES = {'brand', 'brand_lockup', 'shared_banner', 'parent', 'none'}
OWN_ROLES = ('brand', 'brand_lockup')
# What a mark's accessible name says, by role: (Thai, English). {name} is the brand as the page writes it; {owner} the
# party whose mark it is, when the master names it.
ALT = {
    'brand': ('โลโก้ {name}', '{name} logo'),
    'brand_lockup': ('โลโก้ {name} ฉบับที่มีชื่อสถานที่', '{name} logo, in a lockup that names one location'),
    'brand_other_source': ('โลโก้ {name} จากร้านค้าหรือแหล่งอื่น', '{name} logo, as a retailer or another source publishes it'),
    'shared_banner': ('เครื่องหมายร่วมของเครือ ใช้แทนโลโก้ของ {name}', 'A mark shared across the chain or group, standing in for the logo of {name}'),
    'parent': ('เครื่องหมายของสถานที่แม่ ใช้แทนโลโก้ของ {name}', 'The mark of the parent place, standing in for the logo of {name}'),
    'historical': ('เครื่องหมายเดิมที่ทะเบียนวิจัยเก็บไว้ให้ {name} ไม่ใช่เครื่องหมายปัจจุบัน', 'A past mark the research register keeps for {name}, not a current one'),
    'named_owner': ('โลโก้ {owner} ใช้แทนโลโก้ของ {name}', '{owner} logo, standing in for the logo of {name}'),
}
PERSON = re.compile(r'^\s*(?:นาย|นางสาว|นาง|น\.ส\.|นพ\.|พญ\.|ทพ\.|ทพญ\.|ภก\.|ภญ\.|Mr|Mrs|Ms|Miss)\b')


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def table(wb, tab):
    rows = wb[tab].iter_rows(values_only=True)
    head = [text(h) for h in next(rows)]
    return head, [dict(zip(head, r)) for r in rows if any(v not in (None, '') for v in r)]


def day(v):
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', text(v))
    return f'{m[1]}-{m[2]}-{m[3]}' if m else ''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--master', required=True)
    ap.add_argument('--library', required=True, help='folder of logo files named <sha256>.<ext>')
    ap.add_argument('--read-on', required=True)
    ap.add_argument('--master-sha256', default='')
    ap.add_argument('--cache', default='', help='scratch folder for renditions (outside the repository)')
    a = ap.parse_args()
    cfg = CONFIG.get('logos') or {}
    master_sha = L.sha256(Path(a.master).read_bytes())
    if a.master_sha256 and a.master_sha256 != master_sha:
        sys.exit(f'The export is not the one of the receipt: {master_sha}')
    data = json.loads((ROOT / 'data/shops.json').read_text(encoding='utf-8'))
    if data['meta']['master']['exportSha256'] != master_sha:
        sys.exit('data/shops.json was built from another export: run scripts/build-data.py first')
    shown = {b['id']: b['name'] for b in data['brands']}
    by_name = Counter(L_norm(n) for n in shown.values())

    wb = openpyxl.load_workbook(a.master, read_only=True, data_only=True)
    col = {'status': 'logo_status', 'notes': 'logo_notes', 'sha256': 'logo_sha256', 'source': 'logo_source_url', 'checked': 'logo_checked_on', **(cfg.get('columns') or {})}
    head, brand_rows = table(wb, CONFIG['tabs']['brands'])
    id_col = CONFIG['id'].get('brand', 'brand_id')
    extra, extra_head = {}, []
    if cfg.get('tab'):                       # a separate logo tab that holds the hash and the notes, joined by an id column
        extra_head, rows = table(wb, cfg['tab']['name'])
        # the key is one column or several (a tab with one row per brand and file is read by brand id AND file id)
        tab_key = cfg['tab']['key'] if isinstance(cfg['tab']['key'], list) else [cfg['tab']['key']]
        tab_brand_key = cfg['tab']['brandKey'] if isinstance(cfg['tab']['brandKey'], list) else [cfg['tab']['brandKey']]
        if len(tab_key) != len(tab_brand_key):
            sys.exit('scripts/dataset.json logos.tab: key and brandKey must name as many columns')
        for r in rows:
            k = tuple(text(r.get(c)) for c in tab_key)
            if all(k):
                if k in extra:
                    sys.exit(f"{cfg['tab']['name']}: {'+'.join(tab_key)} {' '.join(k)} is written twice")
                extra[k] = r
    for needed in ('status',):
        if col[needed] not in head:
            sys.exit(f"{CONFIG['tabs']['brands']}: the master has no column {col[needed]!r}")
    statuses, roles = cfg.get('status') or {}, cfg.get('roles') or {}
    bad = sorted({c for c in statuses.values() if c not in CLASSES} | {r for r in roles.values() if r not in ROLES})
    if bad:
        sys.exit(f'scripts/dataset.json logos: not a class or a role: {bad}')
    role_re = re.compile(cfg['rolePattern']) if cfg.get('rolePattern') else None
    dark_re = re.compile(cfg['darkPattern']) if cfg.get('darkPattern') else None
    owner_re = re.compile(cfg['ownerPattern']) if cfg.get('ownerPattern') else None
    library = {}
    for p in Path(a.library).iterdir():
        if p.is_file() and re.fullmatch(r'[0-9a-f]{64}', p.stem):
            library.setdefault(p.stem, p)
    cache = Path(a.cache) if a.cache else None

    unknown_status, unknown_role = Counter(), Counter()
    marks, skipped, seen_ids = [], [], set()
    master_status = Counter()
    for b in brand_rows:
        bid = text(b.get(id_col))
        if not bid or bid in seen_ids:
            continue
        seen_ids.add(bid)
        x = extra.get(tuple(text(b.get(c)) for c in tab_brand_key), {}) if cfg.get('tab') else {}
        get = lambda k: text(b.get(col[k])) or text(x.get((cfg.get('tab') or {}).get('columns', {}).get(k, col[k])))
        status = text(b.get(col['status']))
        cls = statuses.get(status)
        if cls is None:
            unknown_status[status] += 1
            continue
        if bid not in shown:
            skipped.append({'id': bid, 'reason': 'brand_without_listing'})
            continue
        master_status[status] += 1
        if cls == 'none':
            skipped.append({'id': bid, 'reason': 'no_file_in_register', 'status': status})
            continue
        if cls == 'unsettled':
            skipped.append({'id': bid, 'reason': 'identity_not_settled', 'status': status})
            continue
        notes = get('notes')
        token = ''
        if cfg.get('roleColumn'):
            token = text(b.get(cfg['roleColumn'])) or text(x.get(cfg['roleColumn']))
        elif role_re:
            m = role_re.search(notes)
            token = (m.group(1) if m else '').strip()
        if cfg.get('roleColumn') or role_re:
            if token not in roles:
                unknown_role[token] += 1
                continue
            said = roles[token]
        else:
            said = 'brand'                    # this master records no role beside the status
        if cls == 'own':
            role = said
        elif cls == 'other_source':
            role = 'brand_other_source' if said in OWN_ROLES else said
        elif cls == 'fallback':
            role = said
            if said in OWN_ROLES:
                sys.exit(f'{bid}: the status {status!r} is a fallback, yet its role reads {token!r}')
        elif cls == 'shared':
            role = 'shared_banner'
        else:
            role = 'historical'
        if role == 'none':
            skipped.append({'id': bid, 'reason': 'register_gives_no_role', 'status': status})
            continue
        sha = get('sha256').lower()
        if not re.fullmatch(r'[0-9a-f]{64}', sha):
            skipped.append({'id': bid, 'reason': 'no_hash_in_register', 'status': status})
            continue
        if by_name[L_norm(shown[bid])] > 1:
            skipped.append({'id': bid, 'reason': 'name_shared_by_brand_ids', 'status': status})
            continue
        if sha not in library:
            skipped.append({'id': bid, 'reason': 'file_not_in_library', 'status': status, 'sha256': sha})
            continue
        if sha in (cfg.get('pictureShowsContact') or []):   # the picture itself shows a telephone number: the brand shows its name
            skipped.append({'id': bid, 'reason': 'picture_shows_contact', 'status': status, 'sha256': sha})
            continue
        raw = library[sha].read_bytes()
        if L.sha256(raw) != sha:
            sys.exit(f'{library[sha].name}: the bytes are not the file the name says')
        try:
            r = L.cached_rendition(raw, sha, cache)
        except Exception as e:      # a file no rendition can be made of is said, never replaced
            skipped.append({'id': bid, 'reason': 'file_not_readable', 'status': status, 'sha256': sha, 'detail': type(e).__name__})
            continue
        dark = bool(dark_re and dark_re.search(notes))
        dc = cfg.get('darkColumn')
        if dc and (text(b.get(dc['column'])) or text(x.get(dc['column']))) in dc['values']:
            dark = True
        plate, why = L.backing(r['plate'], dark)
        owner = ''
        if owner_re and role in ('shared_banner', 'parent'):
            m = owner_re.search(notes)
            owner = re.sub(r'\s+', ' ', m.group(1)).strip() if m else ''
            if not owner or len(owner) > 80 or PERSON.match(owner) or re.search(r'\d{6,}|@|https?:', owner):
                owner = ''
        name = shown[bid]
        th, en = ALT['named_owner' if owner else role]
        marks.append({'id': bid, 'name': name, 'role': role, 'status': status, 'owner': owner, 'sha': sha, 'raw': len(raw), 'r': r, 'plate': plate, 'plateWhy': why,
                      'altTh': th.format(name=name, owner=owner), 'altEn': en.format(name=name, owner=owner),
                      'source': L.source_page(get('source')), 'checked': day(get('checked'))})
    if unknown_status or unknown_role:
        sys.exit('The master holds a logo value scripts/dataset.json does not list (logos.status / logos.roles): '
                 + json.dumps({'status': dict(unknown_status), 'role': dict(unknown_role)}, ensure_ascii=False))

    # ---- sprites: one symbol per file and plate, shared by the brands the master gives that file to ---------------
    symbols = {}
    for m in marks:
        m['symbol'] = f"logo-{m['sha'][:16]}-{L.PLATE_LETTER[m['plate']]}"
        symbols.setdefault(m['symbol'], L.symbol(m['symbol'], m['r'], m['plate']))
    assets = ROOT / 'assets'
    assets.mkdir(exist_ok=True)
    for old in assets.glob('brand-logos*.svg'):
        old.unlink()
    files, where = [], {}
    if symbols:
        for path, body, ids in L.pack(symbols, 'assets/brand-logos.svg', lambda n: f'assets/brand-logos-{n}.svg'):
            (ROOT / path).write_text(body, encoding='utf-8')
            digest = L.sha256(body.encode('utf-8'))
            files.append({'url': path, 'sha256': digest, 'revision': digest[:12], 'bytes': len(body.encode('utf-8')), 'symbols': len(ids)})
            for sid in ids:
                where[sid] = path

    marks.sort(key=lambda m: m['id'])
    brands = []
    for m in marks:
        r = m['r']
        rec = {'id': m['id'], 'name': m['name'], 'role': m['role'], 'registerStatus': m['status'], 'spriteId': m['symbol'], 'file': where[m['symbol']],
               'sourceSHA256': m['sha'], 'renditionSHA256': L.sha256(r['bytes']), 'mime': r['mime'], 'width': r['width'], 'height': r['height'],
               'background': m['plate'], 'altTh': m['altTh'], 'altEn': m['altEn']}
        if m['owner']:
            rec['markOf'] = m['owner']
        link, site, why = m['source']
        if link:
            rec['sourceURL'] = link
        elif why:                              # the page's address carries a contact detail: the site is named, the link is not
            rec['sourceSite'], rec['sourceWithheld'] = site, why
        if m['checked']:
            rec['checkedOn'] = m['checked']
        brands.append(rec)
    reasons = Counter(s['reason'] for s in skipped if s['reason'] != 'brand_without_listing')
    own = sum(1 for m in marks if m['role'] in OWN_ROLES)
    withheld = Counter(m['source'][2] for m in marks if m['source'][2])
    coverage = {'brandsOnPage': len(shown), 'brandsInRegisterTab': sum(1 for b in seen_ids if b in shown), 'marksShown': len(marks), 'ownMark': own,
                'otherPartyMark': len(marks) - own, 'byRole': dict(sorted(Counter(m['role'] for m in marks).items())),
                'notShown': dict(sorted(reasons.items())), 'brandsWithoutRegisterRow': len([b for b in shown if b not in seen_ids]),
                'registerBrandsWithoutListing': sum(1 for s in skipped if s['reason'] == 'brand_without_listing'),
                'sourceLinksWithheld': dict(sorted(withheld.items()))}
    plates = Counter(m['plate'] for m in marks)
    trimmed = len({m['sha'] for m in marks if m['r'].get('trim')})
    rule = (f'Each mark is a rendition of the file the research register records for the brand (SHA-256 checked): scaled down uniformly to at most '
            f'{L.MAX_SIDE} px on its longer side, never enlarged, recoloured or traced, and shown without the wide blank margin some files keep round a small mark '
            f'({trimmed} files; the box shown is in the manifest, no pixel of a mark is cut); WebP or PNG, whichever is smaller; an SVG of at most '
            f'{L.SVG_AS_IS:,} bytes is carried as it is. Backing plates: {plates[L.SOFT]} on LDS surface-soft stone {L.SOFT}, {plates[L.WHITE]} on white {L.WHITE}, '
            f'{plates[L.DARK]} on dark {L.DARK}.')
    rights = 'Brand marks remain the property of their owners. Collecting a file and showing it to identify a brand in this demo is not a trademark licence and implies no endorsement.'
    meta = {'asOf': a.read_on, 'version': f'{a.read_on}-r1', 'count': len(brands), 'sprites': files, 'symbolViewBox': '0 0 320 160',
            'identityRole': 'Identify the brands of the listings on pins, lists and details',
            'registry': f"{CONFIG['masterTitle']}, tab {CONFIG['tabs']['brands']}" + (f" and {cfg['tab']['name']}" if cfg.get('tab') else ''),
            'rule': rule, 'rights': rights, 'coverage': coverage}
    for rec in brands:
        for k in ('name', 'altTh', 'altEn', 'markOf', 'sourceSite'):
            if rec.get(k) and reads_as_contact(rec[k]):
                sys.exit(f"{rec['id']}: {k} still reads as a contact detail")
        if rec.get('sourceURL') and link_contact(rec['sourceURL']):
            sys.exit(f"{rec['id']}: the source page's address carries a contact detail")
    with open(ROOT / 'data/brand-logos.json', 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'brands': brands}, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    by_file = {}
    for m in marks:
        r = m['r']
        e = by_file.setdefault(m['sha'], {'originalSHA256': m['sha'], 'originalBytes': m['raw'], 'originalMime': r['originalMime'], 'originalWidth': r['originalWidth'],
                                           'originalHeight': r['originalHeight'], 'renditionSHA256': L.sha256(r['bytes']), 'renditionBytes': len(r['bytes']),
                                           'renditionMime': r['mime'], 'renditionWidth': r['width'], 'renditionHeight': r['height'], 'rendition': r['kind'],
                                           'encoding': r['encoding'], **({'shownBox': r['trim']} if r.get('trim') else {}), 'symbols': [], 'brands': []})
        if m['symbol'] not in [s['id'] for s in e['symbols']]:
            e['symbols'].append({'id': m['symbol'], 'file': where[m['symbol']], 'background': m['plate'], 'backgroundBasis': m['plateWhy']})
        e['brands'].append({'id': m['id'], 'role': m['role']})
    manifest = {'version': meta['version'], 'createdOn': a.read_on, 'count': len(brands), 'files': len(by_file),
                'publicationBasis': {'kind': 'brand_identity_display_at_the_owners_request',
                                     'scope': 'Identify brands on pins, lists and details of this demo.', 'rightsStatement': rights},
                'rule': rule, 'renditionRule': L.RULE, 'masterExportSha256': master_sha,
                'outputs': [{'path': f['url'], 'sha256': f['sha256'], 'bytes': f['bytes'], 'symbols': f['symbols']} for f in files],
                'coverage': coverage, 'inputs': [by_file[k] for k in sorted(by_file)],
                'notShown': [s for s in skipped if s['reason'] != 'brand_without_listing']}
    with open(assets / 'brand-logos-manifest.json', 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(json.dumps({'marks': len(brands), 'files': len(by_file), 'symbols': len(symbols), 'coverage': coverage,
                      'sprites': [(f['url'], f['bytes']) for f in files], 'registerStatus': dict(master_status)}, ensure_ascii=False))


def L_norm(value):
    """A brand name as js/brand-logos.js compares it (normalizeBrandLabel)."""
    import unicodedata
    s = unicodedata.normalize('NFKC', value).strip().lower().replace('\u2018', "'").replace('\u2019', "'").replace('\u2010', '-').replace('\u2011', '-')
    return re.sub(r'\s+', ' ', s)


if __name__ == '__main__':
    main()
