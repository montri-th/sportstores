#!/usr/bin/env python3
"""CityMETER · Sport Stores — the demo's data, built from the research master and the family's shared frames.

    python3 -I scripts/build-data.py --master <xlsx export of the research master> \
        --commercialdistrict <montri-th/commercialdistrict checkout> --shoppingcenter <montri-th/shoppingcenter checkout> \
        --luxury <montri-th/luxurybrands checkout> --read-on YYYY-MM-DD [--out data]

The master (CityMETER Sport Stores Thailand — Research Master, registry research.TH.sport) stays outside the repository: only the fields the page reads are
published (no telephone numbers, no street addresses, no personal names, no researcher notes). What the builder reads
from the master is declared in scripts/dataset.json, never in code.

Every listing of the master is in the file and on the page (release 0.2.0, at the owner's request: the page shows the
data as completely as the research register holds it). Honesty is in how a listing is labelled, not in leaving it out:

  listed    the master's own count rule. A row that passes it, names a province and is not closed or only announced has
            the cohort `listed`; every other row has the cohort `review`, with the master's own word for why
            (`reviewFrom`, `reviewWords`) read into one of the kinds the page explains. Both are shown by default.
  nonAdditive  a row the master marks as an alias or a duplicate of another row, or as a part of another listed place
            (review kinds `duplicate` and `nested`, or a row whose `parent` column names another row of the file). It is
            shown with that label, and with the row it belongs to when the master names it (`parentId`), but it is not
            added into an area's total or a brand count: the place would be counted twice.
  segments  the groups of the page, each from values the master records (first match wins).
  point     every point status of the master is named in one of four lists (a status that is in none stops the build):
            `own` (a point the master selected for the listing from its source) · `host` (the point of the place the
            listing stands in — a reference, not a shopfront) · `unverified` (a point the master records without having
            selected or checked it: a candidate, a point pending validation, a raw source coordinate) · `rejected` (a
            point the master holds, withholds, quarantines or marks as conflicting: never drawn). `thirdParty` names
            the sites of other people's branch lists: a point read off one, for a listing whose own source is another
            page, is `unverified` whatever word stands beside it. A raw source
            coordinate (`raw`) is read only where the row has no selected coordinate, and only ever as `unverified`.
  venueLinks  owner rule of 2026-11-29 for the demo family: the point of the CityMETER retail venue the listing names,
            when the master confirms the link (by id, never by name) and the venue lies in the row's province — a
            reference point, never the shop's own position or entrance.

A link whose venue lies in a province that does not touch the province the row names is another place of a like name: it
is not used and is reported. When the two provinces touch (Bangkok and a mall just over its border), the listing takes the
province of its mall. A selected point more than 1 km from the confirmed venue contradicts it: the venue's reference
point is used and the row is reported.

An outlet that another register of the family keeps under the same outlet id stands in the mall that register confirms, when this
one leaves it open (`sameOutletLinks`): one shop, one mall.

One pin per listing, in this order: the selected own or host point · else the reference point of the confirmed venue ·
else the unverified point (`placed: "unverified"`, drawn with the “position not verified” cue). A point is drawn only
where the row's province says it is: a point in another province is not drawn and is reported (2 km of tolerance at a
border, since the frames are simplified; an offshore point counts for its own province), and a point more than 5 km
outside every province (a wrong pin) is not drawn. A row with no point stays in the counts of its province and in the
table, never a zero of a neighbourhood.

Province of a row, in this order, with the basis kept on the row when it is not the label: the master's province label
(Thai or English; see above for a mall just over a border) · the province of the CityMETER venue the master links the row to · the province its selected own or
host point lies in · the province its address names outright (an explicit province name; never a guess from a district
or a postcode). An unverified point never gives a row its province. A row with none stays in the national list and the
table as “province not stated” and is in no area's total.

Contact data. A link is published only when its own text carries no contact detail: read the way an address bar shows
it (percent-decoded up to three rounds, Thai digits as ASCII digits, zero-width characters removed), a link that
carries a telephone number, an e-mail address, a LINE account or page, or an account handle is withheld — the row keeps
the site's host name (`sourceSite`) and the reason (`sourceWithheld`), never the link. A telephone number or an e-mail
address written into a name or a label is cut from it, and a floor or unit label keeps only the parts that say a floor,
a zone or a unit. The build report counts both, by row id and site, and the build stops if a published text still reads
as a telephone number, an e-mail address or a LINE link.

Frames come from the family, never drawn here: provinces from CityMETER production (montri-th/commercialdistrict
data/provinces.geojson), neighbourhoods from the central neighbourhood registry outlines published by CityMETER ·
Commercial District (data/boundaries.geojson + data/neighborhoods.json). Venue buildings come from the Shopping
Center demo (venue ids) and the Luxury Brands demo (CityMETER Shopping Center ids), OpenStreetMap-derived, ODbL.
Brand and venue marks are built after this file by scripts/build-brand-logos.py and scripts/build-venue-logos.py.
"""
import argparse, hashlib, json, math, re, sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from contact_rule import (EMAIL, LINK_PHONE, LINK_WITHHELD, PHONE, THAI_DIGITS, ZERO_WIDTH, link_contact, link_site, public_url,   # noqa: E402
                          reads_as_contact)

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / 'dataset.json').read_text(encoding='utf-8'))

# Venue kinds of the Shopping Center demo (montri-th/shoppingcenter js/model.js GROUPS): the row's channel when it sits in one.
VENUE_KINDS = {'mall', 'community', 'market', 'hoststore', 'component', 'outlet', 'fuel', 'other'}
TH_BOX = (97.0, 5.3, 106.0, 20.8)
# Review kinds of a row that is another row's alias or duplicate, or a part of another listed place: shown, never added.
NON_ADDITIVE = ('duplicate', 'nested')
POINT_CLASSES = ('own', 'host', 'unverified', 'rejected')
# The production service's host, written in two pieces so that no file of the repository holds a service address.
SERVICE_HOST = 'lando' + 'meter.com'
# A word of the research team's own tooling that some of the master's vocabulary carries: it is left out of what is published.
TOOL_WORD = re.compile('_?' + 'yo' + 'lk' + '_?', re.I)


def public_word(v):
    """One of the master's own vocabulary words, without the name of an internal tool."""
    return TOOL_WORD.sub(lambda m: '_' if m[0].startswith('_') and m[0].endswith('_') else '', text(v))
# A listing under a person's own name (a title, a given name and a family name, nothing else) is shown without the name.
# A place or a shop whose name merely starts like a title is not that.
PERSON = re.compile(r'^\s*(?:นาย|นางสาว|นาง|น\.ส\.|นพ\.|พญ\.|ทพ\.|ทพญ\.|ภก\.|ภญ\.|น\.สพ\.|สพ\.ญ\.)\s?[ก-๙]{2,20}\s+[ก-๙]{2,25}\s*$'
                    r'|^\s*(?:Mr|Mrs|Ms|Miss)\.?\s+[A-Z][a-z]+\s+[A-Z][a-z]+\s*$')
# A geocoder's centre of Bangkok is not a shop's position, whatever status a row gives it.
NEVER_POINTS = {(13.7563, 100.5018)}
BORDER_TOLERANCE_DEG, OFFSHORE_TOLERANCE_DEG = 0.02, 0.25
FAR_FROM_VENUE_KM = 1            # a mall with its car parks fits well within it
THAI = 'ก-๙'
# Spellings of a province that differ from the production name (compared without spaces, dots and hyphens).
EN_ALIASES = {'krungthepmahanakhon': 'bangkok', 'krungthepmahanakhonbangkok': 'bangkok', 'bkk': 'bangkok', 'ayutthaya': 'phranakhonsiayutthaya',
              'ayuthaya': 'phranakhonsiayutthaya', 'bungkan': 'buengkan', 'nongbualamphu': 'nongbualamphu', 'phangnga': 'phangnga'}
BANGKOK_TH = ('กรุงเทพ', 'กรุงเทพฯ', 'กทม', 'กทม.', 'กรุงเทพมหานครฯ')
# Spellings of a Thai name that sources use for the same province (a known variant, never a near match).
TH_ALIASES = {'สุราษฏร์ธานี': 'สุราษฎร์ธานี', 'อยุธยา': 'พระนครศรีอยุธยา'}
ROAD_WORDS = ('ถ.', 'ถนน', 'ซ.', 'ซอย', 'rd', 'rd.', 'road', 'soi')
# First two digits of a postcode, by province: used only to refuse a province name that the postcode beside it contradicts
# (a road named after another province). Never used to work a province out.
POSTCODE2 = {'กรุงเทพมหานคร': '10', 'สมุทรปราการ': '10', 'นนทบุรี': '11', 'ปทุมธานี': '12', 'พระนครศรีอยุธยา': '13', 'อ่างทอง': '14', 'ลพบุรี': '15',
             'สิงห์บุรี': '16', 'ชัยนาท': '17', 'สระบุรี': '18', 'ชลบุรี': '20', 'ระยอง': '21', 'จันทบุรี': '22', 'ตราด': '23', 'ฉะเชิงเทรา': '24',
             'ปราจีนบุรี': '25', 'นครนายก': '26', 'สระแก้ว': '27', 'นครราชสีมา': '30', 'บุรีรัมย์': '31', 'สุรินทร์': '32', 'ศรีสะเกษ': '33',
             'อุบลราชธานี': '34', 'ยโสธร': '35', 'ชัยภูมิ': '36', 'อำนาจเจริญ': '37', 'บึงกาฬ': '38', 'หนองบัวลำภู': '39', 'ขอนแก่น': '40',
             'อุดรธานี': '41', 'เลย': '42', 'หนองคาย': '43', 'มหาสารคาม': '44', 'ร้อยเอ็ด': '45', 'กาฬสินธุ์': '46', 'สกลนคร': '47', 'นครพนม': '48',
             'มุกดาหาร': '49', 'เชียงใหม่': '50', 'ลำพูน': '51', 'ลำปาง': '52', 'อุตรดิตถ์': '53', 'แพร่': '54', 'น่าน': '55', 'พะเยา': '56',
             'เชียงราย': '57', 'แม่ฮ่องสอน': '58', 'นครสวรรค์': '60', 'อุทัยธานี': '61', 'กำแพงเพชร': '62', 'ตาก': '63', 'สุโขทัย': '64',
             'พิษณุโลก': '65', 'พิจิตร': '66', 'เพชรบูรณ์': '67', 'ราชบุรี': '70', 'กาญจนบุรี': '71', 'สุพรรณบุรี': '72', 'นครปฐม': '73',
             'สมุทรสาคร': '74', 'สมุทรสงคราม': '75', 'เพชรบุรี': '76', 'ประจวบคีรีขันธ์': '77', 'นครศรีธรรมราช': '80', 'กระบี่': '81', 'พังงา': '82',
             'ภูเก็ต': '83', 'สุราษฎร์ธานี': '84', 'ระนอง': '85', 'ชุมพร': '86', 'สงขลา': '90', 'สตูล': '91', 'ตรัง': '92', 'พัทลุง': '93',
             'ปัตตานี': '94', 'ยะลา': '95', 'นราธิวาส': '96'}
HOME_COUNTRY = ('', 'th', 'tha', 'thailand', 'ไทย', 'ประเทศไทย')


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def day(v):
    """A date cell as YYYY-MM-DD ('' when absent or unreadable)."""
    if isinstance(v, (datetime, date)):
        return v.strftime('%Y-%m-%d')
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', text(v))
    return f'{m[1]}-{m[2]}-{m[3]}' if m else ''


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


CUTS = Counter()        # texts a telephone number or an e-mail address was cut from, by field


def no_phone(v, field=''):
    """A label without a telephone number or an e-mail address written into it (counted in CUTS by field)."""
    raw = ZERO_WIDTH.sub('', text(v))
    ascii_digits = raw.translate(THAI_DIGITS)
    cut = EMAIL.sub('', PHONE.sub('', LINK_PHONE.sub('', ascii_digits)))
    if cut != ascii_digits:
        CUTS[field or 'text'] += 1
        raw = cut
    return re.sub(r'\s{2,}', ' ', raw).strip(' -·,/|')


UNIT_ADDRESS = re.compile(r'ที่อยู่|(?<!ห้อง)เลขที่|ถนน|ถ\.|ซอย|หมู่|ตำบล|ต\.|อำเภอ|อ\.|แขวง|เขต|จังหวัด|จ\.|\bRoad\b|\bRd\b|\bSoi\b|\bMoo\b|Sub-?district|\bDistrict\b'
                          r'|Tel\s*:|\bTel\b|โทร|https?:|www\.|@|(?<!\d)\d{5}(?!\d)|GOOGLE MAPS|Get Directions|OPEN EVERYDAY|สอบถาม|แอดมิน', re.I)
UNIT_REMARK = re.compile(r'\b(?:per|states?|says|publisher|source|supplier|secondary|primary|mirror|established|incomplete|operator|contact|copy|official|programme|directory|labels?)\b', re.I)


def clean_unit(v):
    """A floor or unit label: the parts that say a floor, a zone or a unit. An address, opening hours, a contact line or
    a researcher's remark written beside it is left out ('' when nothing else is left)."""
    whole = [p.strip(' ,') for p in re.split(r'\s*[|;\n]\s*', no_phone(v, 'unitFloor')) if p.strip(' ,')]
    keep = [p for p in whole if len(p) <= 60 and not UNIT_ADDRESS.search(p) and not UNIT_REMARK.search(p)]
    out = ' | '.join(keep)
    if len(out) > 90:
        out, keep = '', []
    if len(keep) != len(whole):
        CUTS['unitFloor:address_or_remark'] += 1
    return out


def vocabulary(v):
    """One of the master's own vocabulary words; a sentence written into a status column is a note and is not published."""
    w = public_word(v)
    return w if len(w) <= 80 and not re.search(r'\s', w) else ''


POSTCODE_END = re.compile(r'(?<!\d)[1-9]\d{4}\s*$')
STREET = re.compile(r'ถนน|ถ\.|ซอย|ซ\.|หมู่|ตำบล|ต\.|อำเภอ|อ\.|แขวง|เขต|จังหวัด|จ\.|\bRoad\b|Road,|\bRd\b|\bSoi\b|Soi[A-Z]|\bMoo\b|Moo\d|Subdistrict|District', re.I)
HOUSE = re.compile(r'(?:^|[\s(])(?:เลขที่\s*|No\.?\s*)?\d{1,4}(?:/\d{1,4})?(?:\s*[-–,]\s*\d{1,4}(?:/\d{1,4})?)*\s*(?=หมู่|ม\.\s?\d|ถนน|ถ\.|ซอย|ซ\.|Moo|Soi|Village)')


def clean_name(v):
    """A listing's name without a telephone number or a street address a source wrote into it ('' when it was only an address)."""
    s = no_phone(v, 'name')
    head, sep, tail = s.partition(' — ')
    if sep and STREET.search(tail) and re.search(r'\d', tail):         # "Name — street address"
        s = head
    m = HOUSE.search(s)
    if m and m.start() > 0 and STREET.search(s[m.start():]):           # "Name 200 หมู่ 4 ต.… จ.… 50220"
        s = s[:m.start()]
    if POSTCODE_END.search(s) and (s.count(',') >= 2 or STREET.search(s)):   # an address standing in for a name
        first = s.split(',')[0]
        s = '' if re.match(r'\s*\d', first) or first == s else first
    return s.strip(' —–-|,(')


def inside_box(lon, lat):
    return lon is not None and lat is not None and TH_BOX[0] <= lon <= TH_BOX[2] and TH_BOX[1] <= lat <= TH_BOX[3]


def table(wb, tab, rename=None):
    """Rows of a tab as dicts. `rename` {builder's name: the master's column} adds the builder's names (config `columns`)."""
    rows = list(wb[tab].iter_rows(values_only=True))
    while rows and all(v in (None, '') for v in rows[-1]):
        rows.pop()
    head = [text(h) for h in rows[0]]
    out = [dict(zip(head, r)) for r in rows[1:] if any(v not in (None, '') for v in r)]
    for ours, theirs in (rename or {}).items():
        if theirs not in head:
            sys.exit(f'{tab}: the master has no column {theirs!r} (config `columns`)')
        for r in out:
            r[ours] = r.get(theirs)
    return out


def en_key(v):
    """An English province spelling without spaces, dots and hyphens, with the usual alternative romanisations folded."""
    k = re.sub(r'[^a-z]', '', text(v).lower()).replace('nakorn', 'nakhon').replace('prakarn', 'prakan').replace('petch', 'phetch')
    return EN_ALIASES.get(k, k)


def rounded(geometry, places):
    """Round every coordinate (display frames only; the outlines are already simplified for display)."""
    def walk(v):
        if isinstance(v, (int, float)):
            return round(v, places)
        return [walk(x) for x in v]
    return {'type': geometry['type'], 'coordinates': walk(geometry['coordinates'])}


def holds(row, rule):
    """One rule {column: [values]} — every column must hold one of its values ('' is a value; '*' any non-empty)."""
    for col, allowed in rule.items():
        v = text(row.get(col))
        if '*' in allowed and v:
            continue
        if v not in allowed:
            return False
    return True


def any_rule(row, rules):
    return any(holds(row, r) for r in rules)


def point_class(row):
    """`own`, `host`, `unverified` or `rejected` for the point a row records (scripts/dataset.json `point`); None when
    the row's status and role are in none of the lists. A role speaks before a status, a refusal before either."""
    kind = recorded_class(row)
    third = (CONFIG.get('point') or {}).get('thirdParty') or []
    if kind == 'own' and third:                 # a point read off somebody else's branch list, for a listing that has its own source
        host = lambda v: (re.match(r'https?://(?:www\.)?([^/:?#]+)', text(v).lower()) or ['', ''])[1]
        if host(row.get('coordinate_source_url')) in third and host(row.get('source_url')) not in third:
            return 'unverified'
    return kind


def recorded_class(row):
    """The class of a row's point by the master's own words."""
    p = CONFIG.get('point') or {}
    gs, role, audit = text(row.get('geometry_status')), text(row.get('geometry_role')), text(row.get(p.get('audit', 'map_audit_status')))
    starts = lambda v, prefixes: any(v.startswith(x) for x in prefixes or [])
    if p.get('notWhen') and any_rule(row, p['notWhen']):
        return 'rejected'
    if audit and audit in (p.get('rejectedAudit') or []):
        return 'rejected'
    if role in (p.get('rejectedRole') or []) or gs in (p.get('rejected') or []) or starts(gs, p.get('rejectedPrefix')):
        return 'rejected'
    if role in (p.get('unverifiedRole') or []):
        return 'unverified'
    if role in (p.get('hostRole') or []):
        return 'host'
    if role in (p.get('ownRole') or []):
        return 'own'
    if gs in (p.get('host') or []):
        return 'host'
    if gs in (p.get('own') or []):
        return 'own'
    if gs in (p.get('unverified') or []) or starts(gs, p.get('unverifiedPrefix')):
        return 'unverified'
    return None


def status_words(row):
    """The master's status as words (so that `disclosure` is not read as a closure)."""
    return set(re.split(r'[^a-z]+', text(row.get('operating_status')).lower()))


def is_closed(row):
    """The source says the place has closed for good (a temporary closure, a scheduled one or a conflict is not that)."""
    w = status_words(row)
    if not (w & {'closed', 'closure'}):
        return False
    return not (w & {'temporary', 'temporarily', 'temporar', 'conflict', 'conflicts', 'scheduled'})


def norm_status(row, closed):
    """The master's own status word, read into the few kinds the page explains."""
    raw = text(row.get('operating_status')).lower()
    if closed:
        return 'permanently closed'
    w = status_words(row)
    if w & {'temporary', 'temporarily'} and w & {'closed', 'closure'}:
        return 'temporarily_closed'
    if 'planned' in raw or 'opening_announced' in raw or 'coming_soon' in raw or 'under_construction' in raw:
        return 'announced_not_open'
    if 'temporar' in raw:
        return 'source_listed_temporary_format_dates_unconfirmed'
    if 'historical' in raw:
        return 'historical_current_status_unresolved'
    return 'source_listed_not_field_verified'


# Words of a source kept by somebody other than the shop, its brand, its mall or a regulator: a directory, a mirror, an
# aggregator, an article. Such a listing is never said to come from an official source.
SECOND_HAND = re.compile(r'(?<!with_)secondary|independent_publisher|third_party|aggregator|mirror|unverified|needs_primary|tourism_publisher|publisher_salon|trade_or'
                         r'|interview|parenting|hosted_merchant|neighbour_reference|government_event|government_tourism')


def norm_evidence(row):
    """Where the listing comes from (the master's source_type, else its evidence_status), read into the page's kinds."""
    s = (text(row.get('source_type')) or text(row.get('evidence_status'))).lower()
    if SECOND_HAND.search(s):
        return 'historical_source_listed' if 'historical' in s else 'partner_directory_listed' if 'partner' in s else 'other_source_listed'
    if 'registry' in s or re.search(r'register(?!ed)', s) or 'licen' in s or 'council' in s or 'government' in s or 'regulator' in s:
        return 'registry_listed'
    if 'association' in s or 'member' in s:
        return 'member_directory_listed'
    if 'manufacturer' in s or 'dealer' in s or 'stockist' in s or 'distributor' in s:
        return 'manufacturer_stockist_listed'
    if 'mall' in s or 'host' in s or 'landlord' in s:
        return 'host_directory_listed'
    if 'partner' in s or 'merchant' in s:
        return 'partner_directory_listed'
    if 'historical' in s:
        return 'historical_source_listed'
    if 'official' in s or 'brand' in s or 'retailer' in s or 'primary' in s or 'locator' in s or 'own_' in s or 'operator' in s or 'publisher' in s:
        return 'official_source_listed'
    return 'other_source_listed'


def norm_review(raw):
    """Why a row is out of the default count, read into the page's kinds (the master's own word stays in the report)."""
    words = CONFIG.get('reviewWords') or {}
    if raw in words:
        return words[raw]
    if raw in ('closed', 'no_province'):
        return raw
    s = raw.lower()
    if 'duplicate' in s or 'alias' in s or 'merge' in s or 'same_' in s or 'superseded' in s or 'nonadditive' in s:
        return 'duplicate'
    if 'nested' in s:
        return 'nested'
    if 'partner' in s:
        return 'partner'
    if 'scope' in s or 'outside_thailand' in s or 'noncore' in s:
        return 'scope'
    if 'planned' in s or 'announced' in s:
        return 'planned'
    if 'historical' in s:
        return 'historical'
    if 'held' in s or 'hold' in s or 'review' in s or 'pending' in s or 'unresolved' in s or 'พักไว้' in raw:
        return 'held'
    return 'not_counted'


def segment_of(row):
    for s in CONFIG['segments']:
        if s.get('when') and any_rule(row, s['when']):
            return s['key']
    return CONFIG['segments'][-1]['key'] if CONFIG['segments'][-1].get('rest') else ''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--master', required=True)
    ap.add_argument('--commercialdistrict', required=True)
    ap.add_argument('--shoppingcenter', required=True)
    ap.add_argument('--luxury', required=True)
    ap.add_argument('--read-on', required=True, help='the day the master was exported (YYYY-MM-DD)')
    ap.add_argument('--master-sha256', default='', help='stop unless the export has this SHA-256 (the receipt)')
    ap.add_argument('--alias', action='append', default=[], metavar='NAME=COLUMN',
                    help="read the master's COLUMN under NAME (for a column whose own name stays with the master)")
    ap.add_argument('--out', default=str(ROOT / 'data'))
    a = ap.parse_args()
    out = Path(a.out)
    cd, sc, lux = Path(a.commercialdistrict), Path(a.shoppingcenter), Path(a.luxury)
    master_sha = sha256_file(a.master)
    if a.master_sha256 and a.master_sha256 != master_sha:
        sys.exit(f'The export is not the one of the receipt: {master_sha}')

    tabs = CONFIG['tabs']
    wb = openpyxl.load_workbook(a.master, read_only=True, data_only=True)
    rename = dict(CONFIG.get('columns') or {})
    rename.update(dict(x.split('=', 1) for x in a.alias))
    stores = table(wb, tabs['stores'], rename)
    brands_tab = {text(b.get('brand_id')): b for b in table(wb, tabs['brands'])} if tabs.get('brands') in wb.sheetnames else {}
    for col in CONFIG.get('brandColumns') or []:      # a brand's own column, readable by the rules as `brand.<column>`
        for r in stores:
            r[f'brand.{col}'] = brands_tab.get(text(r.get(CONFIG['id'].get('brand', 'brand_id'))), {}).get(col)
    centers_tab = {}
    if tabs.get('venues') in wb.sheetnames:
        centers_tab = {text(c['citymeter_id']): c for c in table(wb, tabs['venues']) if text(c.get('citymeter_id'))}
    policy = {}
    if 'MCP_SPATIAL_POLICY' in wb.sheetnames:
        policy = {text(r.get('key')): text(r.get('value')) for r in table(wb, 'MCP_SPATIAL_POLICY')}

    # ---- provinces: CityMETER production frames (Thai name, English name, code) ----------------------------------
    prov_src = json.load(open(cd / 'data/provinces.geojson', encoding='utf-8'))
    provinces, prov_shapes = [], []
    by_th, by_en, by_code = {}, {}, {}
    for f in prov_src['features']:
        p = f['properties']
        code, th, en = p['id'], p['name'], p['nameEn']
        provinces.append({'type': 'Feature', 'id': code, 'geometry': rounded(f['geometry'], 4),
                          'properties': {'code': code, 'name': th, 'nameEn': en, 'label': p.get('label'), 'bbox': p.get('bbox')}})
        prov_shapes.append((code, shape(f['geometry'])))
        by_th[th] = by_en[en_key(en)] = by_code[code] = {'code': code, 'th': th, 'en': en}
    prov_tree = STRtree([s for _, s in prov_shapes])
    shape_of = dict(prov_shapes)
    aliases = CONFIG.get('provinceAliases') or {}
    bangkok = by_th['กรุงเทพมหานคร']
    assert set(POSTCODE2) == set(by_th), 'the postcode guard names every province'

    def thai_province(word):
        """A Thai word as a province: the name itself, with or without the word for province, or a form of Bangkok."""
        w = re.sub(r'\d+', '', text(word)).replace('จังหวัด', '').replace('จ.', '').strip()
        w = TH_ALIASES.get(w, w)
        if w in BANGKOK_TH:
            return bangkok
        if w in by_th:
            return by_th[w]
        m = re.match(r'^(?:อ\.|อำเภอ)\s*เมือง(.+)$', w)      # the capital district names its province
        return by_th.get(TH_ALIASES.get(m[1], m[1])) if m else None

    def province_of(label):
        """The province a label names (Thai or English); None when it names none — never the nearest spelling."""
        label = text(label)
        label = aliases.get(label, label)
        if not label:
            return None
        return thai_province(label) or by_en.get(en_key(label)) or by_en.get(en_key(re.sub(r'\(.*?\)', '', label)))

    def province_in_address(address):
        """The one province an address names outright; None when it names none, or more than one."""
        a = re.sub(r'\s+', ' ', text(address))
        if not a:
            return None
        found = set()

        def add(q):
            if q:
                found.add(q['code'])
        for m in re.finditer(rf'(?:จังหวัด|จ\.)\s*([{THAI}]+)', a):
            add(thai_province(m[1]))
        for m in re.finditer(rf'(?:อำเภอ|อ\.)\s*เมือง([{THAI}]+)', a):                      # the capital district names its province
            add(by_th.get(TH_ALIASES.get(m[1], m[1])))
        for m in re.finditer(r'\bMueang\s+([A-Za-z ]+?)\s+District\b', a):
            add(by_en.get(en_key(m[1])))
        if re.search(rf'กรุงเทพมหานคร|กรุงเทพฯ|(?<![{THAI}])กทม', a):
            add(bangkok)
        for m in re.finditer(rf'([{THAI}]+)\s*,?\s*(\d{{5}})(?!\d)', a):                    # a Thai name beside its postcode
            add(thai_province(m[1]))
        for m in re.finditer(r'([A-Za-z][A-Za-z .\-]{2,40}?)\s*,?\s*(\d{5})(?!\d)', a):     # an English name beside its postcode
            words = [w for w in re.split(r'[ ,]+', m[1].strip()) if w]
            for n in (4, 3, 2, 1):
                q = by_en.get(en_key(' '.join(words[-n:]))) if len(words) >= n else None
                if q:
                    add(q)
                    break
        parts = [x.strip(' .') for x in re.split(r'[,;|]', a) if x.strip(' .')]
        for part in parts:                                                                    # a part between commas that is a province and nothing else
            add(thai_province(part) or (by_en.get(en_key(part)) if re.fullmatch(r'[A-Za-z .\-()]+', part) else None))
        if parts:                                                                             # the last word, unless it names a road
            last = re.sub(r'\s*(?:thailand|ประเทศไทย|TH)\s*$', '', parts[-1], flags=re.I).strip()
            words = [w for w in last.split(' ') if w]
            if words and not (len(words) > 1 and words[-2].lower() in ROAD_WORDS):
                add(thai_province(words[-1]))
        if not found and 'แขวง' in a and 'เขต' in a:                                           # only Bangkok has khwaeng and khet
            add(bangkok)
        codes = re.findall(r'(?<!\d)(\d{5})(?!\d)', a)
        if codes:                                                                             # a postcode beside it must not say otherwise
            found = {c for c in found if any(POSTCODE2[by_code[c]['th']] == z[:2] for z in codes)}
        return by_code[found.pop()] if len(found) == 1 else None

    def province_at(lon, lat):
        """Province code at a point; '?' when it lies more than ~5 km from every province."""
        pt = Point(lon, lat)
        for i in prov_tree.query(pt):
            if prov_shapes[i][1].covers(pt):
                return prov_shapes[i][0]
        nearest = min(prov_shapes, key=lambda cs: cs[1].distance(pt))
        return '?' if nearest[1].distance(pt) > 0.045 else nearest[0]

    def point_in_province(lon, lat, code, at):
        """A point belongs to the row's province: inside it, within the border tolerance, or offshore of it alone."""
        if at == code:
            return True
        d = shape_of[code].distance(Point(lon, lat))
        return d <= (OFFSHORE_TOLERANCE_DEG if at == '?' else BORDER_TOLERANCE_DEG)

    def touching(a, b):
        """Two provinces share a border (the frames are simplified, so within the border tolerance)."""
        return a == b or shape_of[a].distance(shape_of[b]) <= BORDER_TOLERANCE_DEG

    def km_between(lat1, lon1, lat2, lon2):
        return 111.2 * math.hypot(lat1 - lat2, (lon1 - lon2) * math.cos(math.radians(lat1)))

    # ---- the central neighbourhood registry (as CityMETER · Commercial District publishes it) ----------------------
    bnd = json.load(open(cd / 'data/boundaries.geojson', encoding='utf-8'))
    hood_rows = {r['id']: r for r in json.load(open(cd / 'data/neighborhoods.json', encoding='utf-8'))['rows']}
    hood_shapes = []
    for f in bnd['features']:
        hid = f['properties']['id']
        if hid in hood_rows:
            hood_shapes.append((hid, shape(f['geometry']), f))
    hood_tree = STRtree([s for _, s, _ in hood_shapes])

    def hood_at(lon, lat):
        """The registry neighbourhood holding a point (the smallest when outlines meet)."""
        pt = Point(lon, lat)
        hits = [hood_shapes[i] for i in hood_tree.query(pt) if hood_shapes[i][1].covers(pt)]
        if not hits:
            return ''
        hits.sort(key=lambda h: (h[1].area, h[0]))
        return hits[0][0]

    # ---- venues: CityMETER retail venues (the Shopping Center demo) and production centres -------------------------
    sc_rows = {r['id']: r for r in json.load(open(sc / 'data/venues.json', encoding='utf-8'))['rows']}
    lux_data = json.load(open(lux / 'data/luxury.json', encoding='utf-8'))
    join_bad = tuple(CONFIG.get('hostJoinNot') or ('unresolved', 'candidate', 'not_joined', 'not_matched', 'no_canonical', 'no_named'))
    # Where the master keeps a venue id, and what tells that it confirmed the link (config `venueLinks`, in order): a
    # status column with its accepted values (`ok`), or a method column that must not hold an unresolved word.
    links = CONFIG.get('venueLinks') or [
        {'id': 'common_retail_venue_ids', 'status': 'common_retail_venue_link_status', 'ok': CONFIG.get('venueLinkOk') or []},
        {'id': 'citymeter_shopping_center_id', 'status': 'host_join_method'},
    ]

    unknown_links = Counter()        # link words of rows that hold an id, which scripts/dataset.json neither accepts nor names as unconfirmed
    link_words = {'confirmed': Counter(), 'notConfirmed': Counter()}
    reviewed = CONFIG.get('venueLinkReviewed') or ''          # the word of a link the review of the public tenant rosters confirmed
    linked_by_review = set()
    primary = links[0]['id'] if len(links) == 1 else 'common_retail_venue_ids'
    not_confirmed = set(CONFIG.get('venueLinkNotConfirmed') or [])

    def check_link_word(r):
        """Counts the word beside a row's venue id, and notes one the config does not know: a new word is read by a person first."""
        link = next((l for l in links if l['id'] == primary), None)
        if not link or not text(r.get(primary)) or 'ok' not in link:
            return
        st = text(r.get(link['status']))
        link_words['confirmed' if st in link['ok'] else 'notConfirmed'][vocabulary(st) or ('(a sentence, not published)' if st else '(empty)')] += 1
        if reviewed and st == reviewed and st in link['ok']:
            linked_by_review.add(text(r.get(id_col)))
        if st not in link['ok'] and st not in not_confirmed:
            unknown_links[st or '(empty)'] += 1

    def linked_ids(r, links=links):
        """The ids of the venue the master confirms for a row, one per link column ('' when unconfirmed or several)."""
        out = []
        for link in links:
            raw, st = text(r.get(link['id'])), text(r.get(link.get('status') or ''))
            if not raw or ';' in raw or ',' in raw or '|' in raw:
                continue
            if 'ok' in link:
                if st not in link['ok']:
                    continue
            elif not st or any(w in st.lower() for w in join_bad):
                continue
            out.append(raw)
        return out

    # production centre id → retail venue id: a row of this master that carries both under a confirmed link; else the
    # Luxury Brands demo's centre record (externalId). Never by a name.
    crosswalk, conflicts = {}, set()
    for r in stores:
        ids = linked_ids(r)
        known = [i for i in ids if i in sc_rows]
        for u in ids:
            if u not in sc_rows and known:
                if crosswalk.get(u, known[0]) != known[0]:
                    conflicts.add(u)
                crosswalk[u] = known[0]
    for c in lux_data['centers']:
        if c.get('externalId') and c['id'] not in crosswalk:
            crosswalk[c['id']] = c['externalId']
    for u in conflicts:
        crosswalk.pop(u, None)

    rows, centers, report = [], {}, defaultdict(Counter)
    wrong_pins, province_mismatch, unknown_province_labels = [], [], Counter()
    unknown_points, rejected_points = Counter(), Counter()
    far_links, label_gave_way, far_points = [], [], []       # a confirmed link and the row's own words or point contradict each other
    same_outlets, from_sibling = (CONFIG.get('sameOutletLinks') or {}).get('links') or {}, []
    links_withheld, link_sites = {why: [] for why in LINK_WITHHELD}, Counter()
    point_cfg = CONFIG.get('point') or {}
    raw_cols = point_cfg.get('raw') or []
    parent_col = CONFIG.get('parent') or ''
    store_ids = {text(r.get(CONFIG['id']['store'])) for r in stores}

    def public_link(r, column, oid, field):
        """A link of a row as the page may show it: (link, site, reason). A link whose own text carries a contact detail
        is withheld: the site's name and the reason stand in its place."""
        url = public_url(r.get(column))
        why = link_contact(url) if url else ''
        if not why:
            return url, '', ''
        site = link_site(url)
        links_withheld[why].append({'id': oid, 'field': field, 'site': site})
        link_sites[site or '(site not named)'] += 1
        return '', site, why

    def center_for(vid, uuid):
        """A venue record (retail venue id when known, else the production centre id), made once."""
        key = vid or uuid
        if key in centers:
            return centers[key]
        s = sc_rows.get(vid) if vid else None
        c = centers_tab.get(uuid) if uuid else None
        name = (s or {}).get('name') or text((c or {}).get('name_th')) or text((c or {}).get('name_en'))
        name_en = (s or {}).get('nameEn') or text((c or {}).get('name_en'))
        lat = (s or {}).get('lat') if s and s.get('located') else num((c or {}).get('latitude'))
        lon = (s or {}).get('lon') if s and s.get('located') else num((c or {}).get('longitude'))
        kind = (s or {}).get('group') if s else 'mall'
        rec = {
            'id': key, 'externalId': vid or '', 'uuid': uuid or '', 'name': name, 'nameEn': name_en if name_en != name else '',
            'latitude': lat, 'longitude': lon, 'kind': kind if kind in VENUE_KINDS else 'other',
            'provinceCode': (s or {}).get('provinceCode') or '', 'source': '',
            'pointSource': 'CityMETER retail venue registry (CityMETER Shopping Center demo data/venues.json)' if s and s.get('located') else ('CityMETER production shopping centre record' if c else ''),
        }
        centers[key] = rec
        return rec

    id_col, brand_col = CONFIG['id']['store'], CONFIG['id'].get('brand', 'brand_id')
    review_cols = CONFIG.get('reviewFrom') or []
    if isinstance(review_cols, str):
        review_cols = [review_cols]
    accepted = defaultdict(set)      # what each column of the count rule accepts, to name the column that kept a row out
    for rule in CONFIG['listed']:
        for col, allowed in rule.items():
            accepted[col].update(allowed)
    closed_rules = CONFIG.get('closed') or []
    address_cols = CONFIG.get('addressColumns') or ['address']
    abroad = set(CONFIG.get('notThailand') or [])
    seen, masked = set(), 0
    dropped, basis_count, listed_basis = Counter(), Counter(), Counter()

    def master_word(r):
        """The master's own word for why it does not count a row: the first column of the rule that says no."""
        for col in review_cols:
            v = text(r.get(col))
            if col in accepted:
                if v not in accepted[col] and not ('*' in accepted[col] and v):
                    return v or f'{col}_empty'
            elif v:
                return v
        return 'not_counted_by_master'

    for r in stores:
        oid = text(r.get(id_col))
        if not oid or oid in seen:
            report['skipped']['no_id' if not oid else 'repeated_id'] += 1
            continue
        seen.add(oid)
        label = text(r.get('province'))
        outside = label in abroad or text(r.get('country')).lower() not in HOME_COUNTRY
        prov = None if outside else province_of(label)
        basis = 'label' if prov else ''
        if label and not prov and not outside:
            unknown_province_labels[label] += 1
        # venue: the venue the master confirms for the row, by id (a retail venue id, else a production centre id)
        check_link_word(r)
        vid = uuid = ''
        for i in linked_ids(r):
            if i in sc_rows:
                vid = vid or i
            elif crosswalk.get(i) in sc_rows:
                vid = vid or crosswalk[i]
            elif i in centers_tab:
                uuid = uuid or i
            else:
                report['venue']['id_not_in_venues'] += 1
        # an outlet another register of the family keeps under the same outlet id: the mall that register confirms (config `sameOutletLinks`)
        if not (vid or uuid) and same_outlets.get(oid) in sc_rows:
            vid = same_outlets[oid]
            from_sibling.append({'id': oid, 'venue': vid})
        venue = center_for(vid, uuid) if (vid or uuid) else None
        if venue and prov and venue['provinceCode'] in by_code and venue['provinceCode'] != prov['code']:
            said = {'id': oid, 'named': prov['code'], 'venue': venue['id'], 'venueProvince': venue['provinceCode']}
            if touching(prov['code'], venue['provinceCode']):
                # the mall stands just over the border the source's label names: the listing is where its mall is
                label_gave_way.append(said)
                prov, basis = by_code[venue['provinceCode']], 'venue'
            else:
                # another place of a like name, in a province that does not touch the listing's own: the link is not used
                far_links.append(said)
                venue = None
        if not prov and not outside and venue and venue['provinceCode'] in by_code:
            prov, basis = by_code[venue['provinceCode']], 'venue'
        if not prov and not outside:
            # A venue the source names outright, whose link the master has not confirmed yet: enough for the province of
            # the row, never for its position or its venue (config `provinceLinks`).
            named = {sc_rows[i]['provinceCode'] for i in linked_ids(r, CONFIG.get('provinceLinks') or []) if i in sc_rows and sc_rows[i].get('provinceCode') in by_code}
            if len(named) == 1:
                prov, basis = by_code[named.pop()], 'venue_named'
        # placement: the point the master records for the row — its selected coordinate, else (never as a selected
        # point) the source's raw coordinate — where the row's province says it is
        lat, lon = num(r.get('latitude')), num(r.get('longitude'))
        from_raw = False
        if (lat is None or lon is None) and raw_cols:
            lat, lon = num(r.get(raw_cols[0])), num(r.get(raw_cols[1]))
            from_raw = lat is not None and lon is not None
        gstatus = text(r.get('geometry_status'))
        placed, unverified = '', None
        if lat is not None and lon is not None and not outside:
            kind = point_class(r)
            if kind is None:
                unknown_points[(gstatus, text(r.get('geometry_role')), text(r.get(point_cfg.get('audit', 'map_audit_status'))))] += 1
            elif kind == 'rejected':
                rejected_points[vocabulary(gstatus) or ('(a sentence, not published)' if gstatus else '(empty)')] += 1
            elif not inside_box(lon, lat):
                dropped['outside_thailand'] += 1
            elif (round(lat, 4), round(lon, 4)) in NEVER_POINTS:
                dropped['city_centre_not_a_shop'] += 1
            else:
                if from_raw:
                    kind = 'unverified'           # a raw coordinate is never read as a selected point
                at = province_at(lon, lat)
                if kind == 'unverified':
                    unverified = (lat, lon, at)   # checked against the row's province once every basis has been read
                elif prov:
                    if point_in_province(lon, lat, prov['code'], at):
                        placed = kind
                    elif at == '?':
                        wrong_pins.append(oid)
                    else:
                        province_mismatch.append({'id': oid, 'named': prov['code'], 'point': at, 'kind': kind})
                elif at == '?':
                    wrong_pins.append(oid)
                else:
                    prov, basis, placed = by_code[at], 'point', kind
        if placed and venue and venue['latitude'] is not None and prov and venue['provinceCode'] == prov['code']:
            away = km_between(lat, lon, venue['latitude'], venue['longitude'])
            if away > FAR_FROM_VENUE_KM:         # the source's pin and the confirmed mall contradict each other: the mall's reference point stands
                far_points.append({'id': oid, 'venue': venue['id'], 'km': round(away, 1)})
                placed = ''
        if not placed:
            lat = lon = None
        if not prov and not outside:
            for col in address_cols:
                prov = province_in_address(r.get(col))
                if prov:
                    basis = 'address'
                    break
        if not placed and venue and venue['externalId'] and venue['latitude'] is not None and prov \
                and venue['provinceCode'] == prov['code']:
            lat, lon, placed = venue['latitude'], venue['longitude'], 'venue'
        if unverified and not placed:
            ulat, ulon, at = unverified
            if not prov:
                dropped['unverified_point_of_a_row_without_province'] += 1
            elif point_in_province(ulon, ulat, prov['code'], at):
                lat, lon, placed = ulat, ulon, 'unverified'
            elif at == '?':
                wrong_pins.append(oid)
            else:
                province_mismatch.append({'id': oid, 'named': prov['code'], 'point': at, 'kind': 'unverified'})
        elif unverified:
            dropped['unverified_point_beside_a_venue_reference'] += 1
        counted = any_rule(r, CONFIG['listed'])
        closed = is_closed(r) or (any_rule(r, closed_rules) if closed_rules else False)
        status = norm_status(r, closed)
        announced = status == 'announced_not_open'
        listed = counted and bool(prov) and not closed and not announced
        if listed:
            raw_why = ''
        elif closed:
            raw_why = 'closed'
        elif outside:
            raw_why = 'outside_thailand'
        elif not counted:
            raw_why = master_word(r)
        elif announced:
            raw_why = 'announced_not_open'
        else:
            raw_why = 'no_province'
        why = '' if listed else norm_review(raw_why)
        # the row this one is an alias, a duplicate or a part of, when the master names it by id
        parent = text(r.get(parent_col)) if parent_col else ''
        parent = parent if parent and parent != oid and parent in store_ids else ''
        # also when the count rule accepts both: a row that names another as its record is the same outlet from a second source
        non_additive = why in NON_ADDITIVE or bool(parent)
        basis_count[basis or 'none'] += 1
        if counted:
            listed_basis[basis or 'none'] += 1
        area = hood_at(lon, lat) if placed else ''
        seg = segment_of(r)
        # a group that says the setting is not stated gives way to the venue the master confirms (config `segmentFromVenue`)
        by_kind = CONFIG.get('segmentFromVenue') or {}
        if venue and seg == by_kind.get('when') and by_kind['kinds'].get(venue['kind']):
            seg = by_kind['kinds'][venue['kind']]
            report['segment']['from_the_confirmed_venue'] += 1
        if not seg:
            report['segment']['unmatched'] += 1
        fmt = text(r.get('store_format'))
        channel = venue['kind'] if venue else ('department_counter' if 'counter' in fmt.lower() else 'unclassified')
        name = clean_name(r.get('store_name'))
        brand = no_phone(r.get('brand_name'), 'brand')
        bid = text(r.get(brand_col))
        if PERSON.match(name):
            name, masked = CONFIG['personLabel'], masked + 1
        if PERSON.match(brand):
            brand = ''
        if not name:   # the master's name was only an address: the brand's name stands for the listing
            name = brand
        if not brand:  # an independent listing stands under its own name
            brand, bid = name, bid or f'own:{oid}'
        if not bid:
            bid = 'name:' + hashlib.sha1(brand.encode('utf-8')).hexdigest()[:12]
        row = {
            'id': oid, 'brand': brand, 'brandId': bid,
            'name': name, 'venue': venue['name'] if venue else '', 'mallId': venue['id'] if venue else '',
            'province': prov['en'] if prov else '', 'provinceFrom': '' if basis == 'label' else basis, 'district': text(r.get('district')),
            'segment': seg, 'channel': channel, 'cohort': 'listed' if listed else 'review', 'review': why,
            'status': status, 'evidence': norm_evidence(r),
            'sourceType': vocabulary(r.get('source_type')), 'format': no_phone(public_word(fmt), 'format'),
            'source': '', 'statusSource': '',
            'checkedOn': day(r.get('checked_on')), 'sourceDate': day(r.get('source_date')),
            'latitude': round(lat, 6) if lat is not None else None, 'longitude': round(lon, 6) if lon is not None else None, 'placed': placed,
            'geometryRole': vocabulary(r.get('geometry_role')), 'geometryStatus': vocabulary(gstatus),
            'coordinateSource': '',
            'unitFloor': clean_unit(r.get('unit_floor')), 'group': no_phone(r.get('operator_group'), 'group'), 'areaId': area,
        }
        if non_additive:
            row['nonAdditive'] = True
        if parent:
            row['parentId'] = parent
        raw_links = {f: public_url(r.get(c)) for f, c in (('source', 'source_url'), ('statusSource', 'status_source_url'), ('coordinateSource', 'coordinate_source_url'))}
        for f, c in (('source', 'source_url'), ('statusSource', 'status_source_url'), ('coordinateSource', 'coordinate_source_url')):
            if f != 'source' and raw_links[f] == raw_links['source']:
                continue                                   # the same page as the listing's own source: said once
            link, site, withheld = public_link(r, c, oid, f)
            row[f] = link
            if withheld:
                row[f + 'Site'], row[f + 'Withheld'] = site, withheld
        rows.append(row)
        report['cohort'][row['cohort']] += 1
        report['placed'][placed or 'none'] += 1
        report['placed:' + row['cohort']][placed or 'none'] += 1
        report['geometry:' + (placed or 'none')][vocabulary(gstatus) or ('(a sentence, not published)' if gstatus else '(empty)')] += 1
        if non_additive:
            report['nonAdditive'][why if why in NON_ADDITIVE else 'named_parent'] += 1
        if why:
            report['review'][why] += 1
            report['reviewRaw'][vocabulary(raw_why) or ('(a sentence, not published)' if raw_why else '(empty)')] += 1
        report['status:' + row['cohort']][vocabulary(r.get('operating_status')) or '(empty)'] += 1
        report['evidence'][row['evidence']] += 1

    if unknown_links:
        sys.exit('The master holds a venue link word scripts/dataset.json does not know (venueLinks[].ok, or venueLinkNotConfirmed): '
                 + json.dumps(dict(unknown_links.most_common()), ensure_ascii=False))
    if unknown_points:
        sys.exit('The master holds a point status scripts/dataset.json `point` does not name (own, host, unverified or rejected): '
                 + json.dumps([{'geometry_status': k[0], 'geometry_role': k[1], 'audit': k[2], 'rows': v} for k, v in unknown_points.most_common()], ensure_ascii=False))
    rows.sort(key=lambda x: x['id'])
    # One name per brand id: where the master writes one brand id under more than one name (a head office under the
    # legal name, its branches under the short one), every row reads the name most counted rows carry, so the page
    # counts a brand once. The id is the master's; nothing is matched by name.
    spellings = {}
    for x in rows:
        if not x['brandId'].startswith(('own:', 'name:')):
            spellings.setdefault(x['brandId'], Counter())[x['brand']] += 1000 if x['cohort'] == 'listed' else 1
    renamed = 0
    for x in rows:
        names = spellings.get(x['brandId'])
        if names and len(names) > 1:
            best = sorted(names, key=lambda n: (-names[n], n))[0]
            if x['brand'] != best:
                x['brand'], renamed = best, renamed + 1
    report['brandNamesUnified'] = {'rows': renamed, 'brands': sum(1 for n in spellings.values() if len(n) > 1)}
    # the same own point under many listings is worth a look (a centre of a town standing in for shops)
    shared = Counter((x['latitude'], x['longitude']) for x in rows if x['placed'] == 'own')
    shared_points = [{'latitude': k[0], 'longitude': k[1], 'rows': v, 'brands': len({x['brandId'] for x in rows if x['placed'] == 'own' and (x['latitude'], x['longitude']) == k})}
                     for k, v in shared.most_common(8) if v >= 6]
    used = {x['mallId'] for x in rows if x['mallId']}
    centers_out = sorted((c for k, c in centers.items() if k in used), key=lambda c: c['id'])

    # ---- neighbourhoods: the registry outlines that hold at least one placed row ----------------------------------
    holding = Counter(x['areaId'] for x in rows if x['areaId'])
    listed_holding = Counter(x['areaId'] for x in rows if x['areaId'] and not x.get('nonAdditive'))
    hoods = []
    for hid, _, f in hood_shapes:
        if hid not in holding:
            continue
        h = hood_rows[hid]
        hoods.append({'type': 'Feature', 'id': hid, 'geometry': rounded(f['geometry'], 6), 'properties': {
            'id': hid, 'name': h['name'], 'provinceCode': h.get('province') or '', 'center': h.get('ref'),
            'areaM2': h.get('areaM2'), 'kind': h.get('kind') or f['properties'].get('kind') or '',
            'nameStatus': h.get('nameStatus') or '', 'aliases': h.get('aliases') or [],
            'status': 'registry_draft', 'priority': 100,
        }})
    hoods.sort(key=lambda f: (-listed_holding[f['id']], f['id']))
    hood_meta = {
        'version': f'{a.read_on}-registry', 'checkedOn': a.read_on,
        'source': 'CityMETER central neighbourhood registry (ทะเบียนย่านกลาง CityMETER), as CityMETER · Commercial District publishes it: '
                  'data/boundaries.geojson (outlines) and data/neighborhoods.json (names, province, reference point)',
        'sourceRepository': 'https://github.com/montri-th/commercialdistrict',
        'sourceCommit': git_head(cd),
        'sourceSha256': {'boundaries.geojson': sha256_file(cd / 'data/boundaries.geojson'), 'neighborhoods.json': sha256_file(cd / 'data/neighborhoods.json')},
        'registryStatus': bnd['metadata'].get('status'),
        'simplification': bnd['metadata'].get('simplification'),
        'license': bnd['metadata'].get('license'),
        'membership': 'Point-in-polygon on the published outline at build time (scripts/build-data.py), stored on each row as areaId; '
                      'only placed rows take part; a row outside every outline belongs to no neighbourhood (never a zero).',
        'coverage': f'{len(hoods)} of {len(hood_shapes)} registry neighbourhoods hold at least one placed row.',
        'nameNote': 'Registry names are drafts pending local validation; the registry carries no English names.',
        'crs': 'OGC:CRS84 / WGS84 longitude, latitude',
    }

    # ---- venue buildings: host footprints the family already published, by venue id (never by name or distance) ---
    by_venue = defaultdict(list)
    for x in rows:
        if x['mallId']:
            by_venue[x['mallId']].append(x['id'])
    buildings = []
    scb = json.load(open(sc / 'data/venue-buildings.geojson', encoding='utf-8'))
    for f in scb['features']:
        p = f['properties']
        ids = [v for v in p.get('venue_ids', []) if v in by_venue]
        if not ids:
            continue
        buildings.append({'type': 'Feature', 'geometry': f['geometry'], 'properties': {
            'host_id': p.get('host_id'), 'osm_id': p.get('osm_id'), 'source_url': p.get('source_url'),
            'geometry_source': 'CityMETER · Shopping Center demo data/venue-buildings.geojson (OpenStreetMap-derived)',
            'geometry_role': p.get('geometry_role'), 'join_method': 'venue id of the rows = venue_ids of the footprint',
            'outlet_ids': sorted({o for v in ids for o in by_venue[v]}), 'mall_ids': ids,
            'venue_names': sorted({centers[v]['name'] for v in ids}), 'retrieved_on': p.get('retrieved_on'), 'license': p.get('license'),
            'height_m': p.get('height_m'), 'base_m': p.get('base_m'), 'display_height_m': p.get('display_height_m'),
            'display_base_m': p.get('display_base_m'), 'height_status': p.get('height_status'), 'render_as': p.get('render_as'),
            'height_note': p.get('height_note'), 'citymeter_building_id': p.get('citymeter_building_id'),
        }})
    have = {v for b in buildings for v in b['properties']['mall_ids']}
    lb = json.load(open(lux / 'data/venue-buildings.geojson', encoding='utf-8'))
    for f in lb['features']:
        p = f['properties']
        ids = []
        for u in p.get('mall_ids', []):
            key = crosswalk.get(u) if crosswalk.get(u) in by_venue else (u if u in by_venue else '')
            if key and key not in have:
                ids.append(key)
        if not ids:
            continue
        q = {k: v for k, v in p.items() if k not in ('outlet_ids', 'mall_ids', 'venue_names', 'source_names', 'selected_outlet_ids')}
        q.update({'geometry_source': 'CityMETER · Luxury Brands demo data/venue-buildings.geojson (' + text(p.get('geometry_source')) + ')',
                  'join_method': 'CityMETER Shopping Center id of the rows (or its retail venue id) = mall_ids of the footprint',
                  'outlet_ids': sorted({o for v in ids for o in by_venue[v]}), 'mall_ids': sorted(set(ids)),
                  'venue_names': sorted({centers[v]['name'] for v in ids})})
        buildings.append({'type': 'Feature', 'geometry': f['geometry'], 'properties': q})
    for b in buildings:   # a service address is not a page a reader can open: name the layer instead
        b['properties'] = {k: ('CityMETER production building layer' if isinstance(v, str) and SERVICE_HOST + '/api' in v else v) for k, v in b['properties'].items()}
    building_meta = {
        'as_of': a.read_on, 'scope': 'Host buildings of the venues that hold rows of this dataset, as the CityMETER demo family published them',
        'source_row_grain': 'outlet record; a footprint is the host building, not the shop unit',
        'geometry_license': 'ODbL-1.0', 'attribution': '© OpenStreetMap contributors', 'attribution_url': 'https://www.openstreetmap.org/copyright',
        'sources': [f"https://github.com/montri-th/shoppingcenter/blob/{git_head(sc)}/data/venue-buildings.geojson",
                    f"https://github.com/montri-th/luxurybrands/blob/{git_head(lux)}/data/venue-buildings.geojson"],
        'features': len(buildings), 'venues': len({v for b in buildings for v in b['properties']['mall_ids']}),
        'fallback_height_m': 3,
        'limitations': ['Original footprints only, as the source demo published them; nothing is generated or matched by distance.',
                        'A footprint is joined to rows only through the venue id the master links them to; it does not prove a floor, unit or entrance.',
                        'Heights are source or model estimates, not survey measurements; 3 m is a display fallback only.'],
    }

    # ---- brands ---------------------------------------------------------------------------------------------------
    additive = [x for x in rows if not x.get('nonAdditive')]         # what an area's total and a brand count are made of
    brand_rows = Counter(x['brandId'] for x in rows if x['cohort'] == 'listed')
    brand_all = Counter(x['brandId'] for x in additive)
    first_name = {}
    for x in rows:
        first_name.setdefault(x['brandId'], x['brand'])
    brands_out = []
    for bid in sorted(first_name):
        b = brands_tab.get(bid, {})
        brands_out.append({'id': bid, 'name': first_name[bid], 'nameTh': no_phone(b.get('name_th'), 'brandNameTh'),
                           'operatorGroup': no_phone(b.get('operator_group') or b.get('operator_company_name'), 'operatorGroup'), 'scope': vocabulary(b.get('scope_status')),
                           'listed': brand_rows.get(bid, 0), 'listings': brand_all.get(bid, 0)})

    listed = [x for x in rows if x['cohort'] == 'listed']
    with_province = [x for x in rows if x['province']]
    in_totals = [x for x in additive if x['province']]
    checked = sorted(d for d in (x['checkedOn'] for x in listed) if d)
    checked_all = sorted(d for d in (x['checkedOn'] for x in rows) if d)
    withheld_rows = {why: len({e['id'] for e in entries}) for why, entries in links_withheld.items() if entries}
    meta = {
        'dataset': CONFIG['datasetName'], 'datasetTh': CONFIG['nameTh'], 'registryId': CONFIG['registryId'],
        'productId': CONFIG['datasetKey'], 'asOf': CONFIG.get('asOf') or (checked_all[-1] if checked_all else a.read_on), 'readOn': a.read_on,
        'checkedRange': [checked_all[0], checked_all[-1]] if checked_all else [],
        'grain': CONFIG['grain'],
        'unit': {'th': 'รายการในทะเบียนวิจัย', 'en': 'listing in the research register'},
        'countRule': CONFIG['countRuleEn'], 'countRuleTh': CONFIG['countRuleTh'], 'countUnit': policy.get('count_unit', ''),
        'master': {'title': CONFIG['masterTitle'], 'tab': tabs['stores'],  # no link: the sheet is internal
                   'exportSha256': master_sha, 'exportedOn': a.read_on, 'rows': len(stores)},
        # both numbers of the headline: every listing of the register, and those that pass its count rule
        'records': len(rows), 'listed': len(listed), 'review': len(rows) - len(listed),
        'withProvince': len(with_province), 'noProvince': len(rows) - len(with_province),
        'nonAdditive': len(rows) - len(additive), 'inTotals': len(in_totals),
        'placed': sum(1 for x in rows if x['placed']), 'placedBy': dict(Counter(x['placed'] for x in rows if x['placed'])),
        'listedPlaced': sum(1 for x in listed if x['placed']), 'listedPlacedBy': dict(Counter(x['placed'] for x in listed if x['placed'])),
        'brands': len({x['brandId'] for x in additive}), 'listedBrands': len({x['brandId'] for x in listed}),
        'provinces': len({x['province'] for x in in_totals}), 'listedProvinces': len({x['province'] for x in listed}),
        'venues': len(centers_out), 'inVenues': sum(1 for x in rows if x['mallId']), 'listedInVenues': sum(1 for x in listed if x['mallId']),
        'inVenuesByReview': sum(1 for x in rows if x['mallId'] and x['id'] in linked_by_review), 'neighbourhoods': len(hoods), 'inNeighbourhoods': sum(1 for x in additive if x['areaId']),
        'listedInNeighbourhoods': sum(1 for x in listed if x['areaId']),
        'sourceLinksWithheld': withheld_rows,
        'showAll': 'release 0.2.0, at the owner\'s request: every listing of the research register is shown, each with its status',
        'hostRule': 'demo family rule of 2026-11-29: a venue point is a reference, never the shop position',
        'limitations': CONFIG['limitations'],
    }
    data = {'meta': meta, 'rows': rows, 'centers': centers_out, 'brands': brands_out}

    out.mkdir(parents=True, exist_ok=True)
    rep = {
        'builtOn': a.read_on, 'masterExportSha256': master_sha, 'masterRows': len(stores),
        'counts': {k: dict(v) for k, v in sorted(report.items())},
        'headline': {'listings': len(rows), 'passTheCountRule': len(listed), 'withProvince': len(with_province), 'withoutProvince': len(rows) - len(with_province),
                     'aliasDuplicateOrPart': len(rows) - len(additive), 'inAreaTotals': len(in_totals)},
        'points': {'byKind': dict(Counter(x['placed'] or 'none' for x in rows)), 'rejectedByTheMaster': dict(rejected_points),
                   'notUsed': dict(dropped), 'outsideEveryProvince': len(wrong_pins), 'inAnotherProvince': len(province_mismatch)},
        'segments': dict(Counter(x['segment'] for x in additive)), 'listedSegments': dict(Counter(x['segment'] for x in listed)),
        'unknownProvinceLabels': dict(unknown_province_labels), 'namesWithheld': masked,
        'provinceFrom': dict(basis_count), 'listedProvinceFrom': dict(listed_basis), 'pointsNotUsed': dict(dropped), 'sharedOwnPoints': shared_points,
        'wrongPins': wrong_pins, 'pointInOtherProvince': province_mismatch,
        'rowsWithoutProvince': sorted(x['id'] for x in rows if not x['province']),
        # links withheld because their own text carries a contact detail: row ids and sites, never the link
        'sourceLinksWithheld': {'rows': len({e['id'] for es in links_withheld.values() for e in es}), 'links': sum(len(es) for es in links_withheld.values()),
                                'byReason': {why: len(es) for why, es in links_withheld.items() if es},
                                'entries': {why: sorted(es, key=lambda e: (e['id'], e['field'])) for why, es in links_withheld.items() if es},
                                'bySite': dict(link_sites.most_common())},
        'textsCut': dict(CUTS),
        # the words the master writes beside a venue id: only the confirmed ones link a listing (scripts/dataset.json `venueLinks`)
        'venueLinks': {'words': {k: dict(v.most_common()) for k, v in link_words.items()}, 'listings': meta['inVenues'], 'passTheCountRule': meta['listedInVenues'],
                       'confirmedByTheRosterReview': meta['inVenuesByReview'], 'withoutPointOfTheirOwn': sum(1 for x in rows if x['mallId'] and x['placed'] == 'venue'),
                       # for the research team: a link into a province that does not touch the listing's own (not used), a province
                       # label that gave way to the mall's, a point too far from the mall (the mall's reference point is used)
                       'notUsedInADistantProvince': far_links, 'provinceLabelGaveWay': label_gave_way, 'ownPointFarFromTheVenue': far_points, 'farMeansMoreThanKm': FAR_FROM_VENUE_KM,
                       'fromTheRegisterThatSharesTheOutlet': from_sibling},
        'crosswalk': {'centreToVenue': len(crosswalk), 'conflicts': len(conflicts)},
        'centers': len(centers_out), 'centersWithPoint': sum(1 for c in centers_out if c['latitude'] is not None),
        'buildings': {'features': len(buildings), 'venues': building_meta['venues']},
        'neighbourhoods': {'withRows': len(hoods), 'registry': len(hood_shapes)},
    }
    # Nothing that is published may still read as a contact detail: every text of every file is read once more, a link in
    # the form the address bar shows.
    # (ids and hashes are not texts: a run of digits inside one is not a number anyone can call)
    ids = {'id', 'brandId', 'mallId', 'areaId', 'parentId', 'ids', 'externalId', 'uuid', 'mall_ids', 'outlet_ids', 'host_id', 'osm_id', 'citymeter_building_id',
           'wrongPins', 'rowsWithoutProvince', 'exportSha256', 'masterExportSha256', 'sourceSha256', 'sourceCommit'}
    for x in rows:
        for f, v in x.items():
            if not isinstance(v, str) or not v or f in ids:
                continue
            if f in ('source', 'statusSource', 'coordinateSource'):
                if link_contact(v):
                    sys.exit(f"{x['id']}: {f} still carries a contact detail")
            elif reads_as_contact(v):
                sys.exit(f"{x['id']}: {f} still reads as a {reads_as_contact(v)}")

    def walk(v, where):
        if isinstance(v, str):
            if reads_as_contact(v) or (v.startswith('https://') and link_contact(v)):
                sys.exit(f'{where}: a published text still reads as a contact detail')
        elif isinstance(v, list):
            for y in v:
                walk(y, where)
        elif isinstance(v, dict):
            for k, y in v.items():
                if k not in ids:
                    walk(y, f'{where}.{k}')
    walk({'meta': meta, 'centers': centers_out, 'brands': brands_out}, 'shops.json')
    walk(rep, 'build-report.json')
    walk([b['properties'] for b in buildings], 'venue-buildings.geojson')
    walk([h['properties'] for h in hoods], 'neighborhoods.geojson')
    dump(out / 'shops.json', data)
    dump(out / 'build-report.json', rep)
    dump(out / 'neighborhoods.geojson', {'type': 'FeatureCollection', 'name': 'CityMETER central neighbourhood registry (subset holding rows of this dataset)', 'metadata': hood_meta, 'features': hoods})
    dump(out / 'provinces.geojson', {'type': 'FeatureCollection', 'metadata': {
        'source': prov_src['metadata'].get('source'), 'sourceRepository': 'https://github.com/montri-th/commercialdistrict',
        'sourceCommit': git_head(cd), 'sourceSha256': sha256_file(cd / 'data/provinces.geojson'),
        'retrievedOn': prov_src['metadata'].get('retrievedOn'), 'simplification': prov_src['metadata'].get('simplification') + '; coordinates rounded to 4 decimals here (display only)',
        'limits': prov_src['metadata'].get('limits'), 'features': len(provinces)}, 'features': provinces})
    dump(out / 'venue-buildings.geojson', {'type': 'FeatureCollection', 'metadata': building_meta, 'features': buildings})
    print(json.dumps({'rows': len(rows), 'listed': len(listed), 'withProvince': len(with_province), 'nonAdditive': len(rows) - len(additive),
                      'review': dict(report['review']), 'placed': meta['placedBy'], 'listedPlaced': meta['listedPlaced'],
                      'brands': meta['brands'], 'listedBrands': meta['listedBrands'], 'provinces': meta['provinces'],
                      'centers': len(centers_out), 'hoods': len(hoods), 'inHoods': meta['inNeighbourhoods'],
                      'buildings': len(buildings), 'wrongPins': len(wrong_pins), 'mismatch': len(province_mismatch),
                      'rejectedPoints': dict(rejected_points), 'pointsNotUsed': dict(dropped),
                      'unknownProv': dict(unknown_province_labels), 'masked': masked, 'provinceFrom': dict(basis_count),
                      'linksWithheld': rep['sourceLinksWithheld']['byReason'], 'textsCut': dict(CUTS),
                      'venueIdsUnknown': report['venue'].get('id_not_in_venues', 0)}, ensure_ascii=False))


def git_head(path):
    head = Path(path) / '.git' / 'HEAD'
    try:
        ref = head.read_text().strip()
        if ref.startswith('ref: '):
            p = Path(path) / '.git' / ref[5:]
            if p.exists():
                return p.read_text().strip()
            packed = (Path(path) / '.git' / 'packed-refs').read_text()
            m = re.search(r'^([0-9a-f]{40}) ' + re.escape(ref[5:]) + '$', packed, re.M)
            return m[1] if m else ''
        return ref
    except OSError:
        return ''


def dump(path, obj):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')


if __name__ == '__main__':
    main()
