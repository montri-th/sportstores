"""Renditions of logo files and the SVG sprites that carry them (used by build-brand-logos.py and build-venue-logos.py).

A mark is delivered as a rendition, never as a new drawing: the original scaled down uniformly until its longer side is
at most MAX_SIDE pixels — never enlarged, recoloured or traced — and stored as WebP or PNG, whichever is smaller. A small
SVG original (at most SVG_AS_IS bytes, with nothing a browser would have to fetch) is carried as it is; a larger one is
drawn once at MAX_SIDE by CairoSVG. An original that is already small and already smaller than any rendition of it is
carried as it is too. One thing is left out: the wide blank margin some files keep round a small mark (see
`blank_trim`); no pixel of the mark goes with it. Every symbol puts the mark on a backing plate (see `backing`).
"""
import base64, hashlib, io, re, struct
from xml.etree import ElementTree as ET

from PIL import Image, ImageChops, ImageCms, ImageFilter, ImageOps

from contact_rule import link_contact, link_site, public_url

MAX_SIDE = 160
SVG_AS_IS = 30_000
MAX_SPRITE_BYTES = 2_400_000
LOSSY_QUALITY = 90
LOSSLESS_CEILING = 12_000        # a lossless rendition above this is a photograph in practice: it is stored at LOSSY_QUALITY
SOFT, WHITE, DARK = '#E5E9E6', '#FFFFFF', '#182327'
MIME = {'png': 'image/png', 'jpeg': 'image/jpeg', 'gif': 'image/gif', 'webp': 'image/webp', 'svg': 'image/svg+xml'}
EMBEDDABLE = {'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'}
Image.MAX_IMAGE_PIXELS = 160_000_000          # Pillow stops at twice this; the largest file of the research register has 122 million pixels


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def sniff(data):
    """The format of a file by its own first bytes ('' when it is none of the formats a mark comes in)."""
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return 'png'
    if data[:3] == b'\xff\xd8\xff':
        return 'jpeg'
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return 'gif'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'webp'
    head = data[:2000].lstrip(b'\xef\xbb\xbf \t\r\n').lower()
    if head.startswith(b'<?xml') or head.startswith(b'<svg') or head.startswith(b'<!doctype svg') or b'<svg' in head:
        return 'svg'
    return ''


def webp_is_lossy(data):
    """A WebP file holds a lossy bitstream (VP8) rather than a lossless one (VP8L)."""
    pos = 12
    while pos + 8 <= len(data):
        tag, size = data[pos:pos + 4], struct.unpack('<I', data[pos + 4:pos + 8])[0]
        if tag == b'VP8 ':
            return True
        if tag == b'VP8L':
            return False
        pos += 8 + size + (size & 1)
    return True


def svg_size(data):
    """Width and height of an SVG in its own units: the viewBox, else the width and height attributes."""
    root = ET.fromstring(data)
    vb = root.get('viewBox') or root.get('viewbox')
    if vb:
        parts = [float(v) for v in re.split(r'[\s,]+', vb.strip())[:4]]
        if len(parts) == 4 and parts[2] > 0 and parts[3] > 0:
            return parts[2], parts[3]
    num = lambda v: float((re.match(r'\s*([\d.]+)', v or '') or [0, 0])[1] or 0)
    return num(root.get('width')), num(root.get('height'))


SVG_NEEDS_FETCH = re.compile(rb'''<script|<foreignobject|@import|(?:href|src)\s*=\s*["'](?!#|data:)|url\(\s*["']?(?!#|data:)|\son[a-z]+\s*=''', re.I)


# What a drawing program writes beside the drawing: the folder and the name of the file on somebody's computer, an address
SVG_EDITOR_WORDS = re.compile(rb'''sodipodi:doc(?:base|name)|export-filename|[A-Za-z]:\\[^"'<>]{2}|/(?:Users|home)/|file://|[\w.+-]{1,64}@[\w-]{2,}\.[a-z]{2,}''', re.I)


def svg_stands_alone(data):
    """An SVG a browser can draw as an image without fetching or running anything, and that says nothing but the drawing."""
    return not SVG_NEEDS_FETCH.search(data) and not SVG_EDITOR_WORDS.search(data)


def _no_fetch(url, resource_type=None):
    if str(url).startswith('data:'):
        import cairosvg.url
        return cairosvg.url.fetch(url, resource_type)
    raise ValueError('an SVG that points outside itself is not fetched')


def rasterise_svg(data, side=MAX_SIDE):
    """An SVG drawn once so that its longer side is `side` pixels (a vector has no size of its own to enlarge)."""
    from cairosvg.surface import PNGSurface
    w, h = svg_size(data)
    if not (w > 0 and h > 0):
        raise ValueError('an SVG without a size')
    scale = side / max(w, h)
    png = PNGSurface.convert(bytestring=data, output_width=max(1, round(w * scale)), output_height=max(1, round(h * scale)), url_fetcher=_no_fetch, unsafe=False)
    return Image.open(io.BytesIO(png)).convert('RGBA')


def load_raster(data):
    """The first frame of a raster file as RGB or RGBA in sRGB, turned the way its EXIF says a browser shows it."""
    im = Image.open(io.BytesIO(data))
    im.seek(0)
    im.load()
    im = ImageOps.exif_transpose(im)
    icc = im.info.get('icc_profile')
    alpha = im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info)
    if im.mode == 'CMYK' or icc:
        try:
            if icc:
                src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
                if im.mode not in ('RGB', 'RGBA', 'CMYK'):
                    im = im.convert('RGBA' if alpha else 'RGB')
                if im.mode == 'RGBA':            # the profile applies to the colour, the alpha passes through
                    a = im.getchannel('A')
                    im = ImageCms.profileToProfile(im.convert('RGB'), src, ImageCms.createProfile('sRGB'), outputMode='RGB')
                    im.putalpha(a)
                else:
                    im = ImageCms.profileToProfile(im, src, ImageCms.createProfile('sRGB'), outputMode='RGB')
        except Exception:                        # a broken profile: the pixels are read as they are
            pass
    return im.convert('RGBA' if alpha else 'RGB')


FRAME = (296, 136)               # the box a symbol fits its mark into (see `symbol`)
TRIM_GAIN = 1.5                  # a blank margin is left out only when the mark then stands at least this many times larger


def blank_trim(im):
    """The box (left, top, right, bottom) of the visible mark when the picture is a small mark inside a wide blank margin,
    else None. Blank = transparent, or one even white or near-black all round the edge; a margin in a colour is part of
    the mark and stays. A little of the margin stays round the mark, so its own edge is whole."""
    w, h = im.size
    if min(w, h) < 8:
        return None
    ring = Image.new('L', (w, h), 255)
    ring.paste(0, (1, 1, w - 1, h - 1))
    if im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 250:
        alpha = im.getchannel('A')
        if Image.composite(alpha, Image.new('L', (w, h), 0), ring).getextrema()[1] > 16:
            return None                          # something of the mark touches the edge
        box = alpha.point(lambda a: 255 if a > 16 else 0).getbbox()
    else:
        rgb = im.convert('RGB')
        edge = [rgb.getpixel(p) for p in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2))]
        paper = tuple(sorted(c[i] for c in edge)[4] for i in range(3))
        if not (min(paper) >= 235 or max(paper) <= 40):
            return None
        bands = ImageChops.difference(rgb, Image.new('RGB', (w, h), paper)).split()
        far = ImageChops.lighter(ImageChops.lighter(bands[0], bands[1]), bands[2])
        if Image.composite(far, Image.new('L', (w, h), 0), ring).getextrema()[1] > 20:
            return None                          # the edge is not one even colour
        box = far.point(lambda d: 255 if d > 20 else 0).getbbox()
    if not box:
        return None
    pad = max(1, round(0.05 * max(box[2] - box[0], box[3] - box[1])))
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(w, box[2] + pad), min(h, box[3] + pad))
    fit = lambda a, b: min(FRAME[0] / a, FRAME[1] / b)
    return box if fit(box[2] - box[0], box[3] - box[1]) >= TRIM_GAIN * fit(w, h) else None


def scale_down(im, side=MAX_SIDE):
    """The image with its longer side at most `side` pixels: scaled down uniformly, never enlarged."""
    w, h = im.size
    if max(w, h) <= side:
        return im, False
    s = side / max(w, h)
    size = (max(1, round(w * s)), max(1, round(h * s)))
    if im.mode == 'RGBA':                        # colour is averaged by its coverage, so a transparent edge keeps its colour
        return im.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA'), True
    return im.resize(size, Image.LANCZOS), True


def _encode(im, lossy):
    out = []
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); out.append(('image/png', 'lossless', b.getvalue()))
    b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=100, method=4, exact=True); out.append(('image/webp', 'lossless', b.getvalue()))
    best = min(out, key=lambda x: len(x[2]))
    if lossy or len(best[2]) > LOSSLESS_CEILING:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=LOSSY_QUALITY, alpha_quality=100, method=4, exact=True)
        out.append(('image/webp', f'lossy-q{LOSSY_QUALITY}', b.getvalue()))
    return min(out, key=lambda x: len(x[2]))


def rendition(data):
    """What a sprite carries for one original file:
    {bytes, mime, width, height, kind, encoding, plate, originalMime, originalWidth, originalHeight, trim}.
    kind: `original` (the file itself), `scaled` (scaled down), `reencoded` (same pixels, another container),
    `rasterised` (an SVG drawn once). `plate` is what the backing plate is decided from (`plate_facts`). `trim` = the box of
    the original that is shown, in its own pixels, when a wide blank margin was left out (`blank_trim`), else None; an SVG
    carried as it is keeps every byte and is only shown through that box."""
    fmt = sniff(data)
    if not fmt:
        raise ValueError('not an image format a mark comes in')
    if fmt == 'svg':
        w, h = svg_size(data)
        if not (w > 0 and h > 0):
            raise ValueError('an SVG without a size')
        if len(data) <= SVG_AS_IS and svg_stands_alone(data):
            try:
                picture, large = rasterise_svg(data), rasterise_svg(data, 5 * MAX_SIDE)
            except Exception:
                picture = large = None
            box = blank_trim(large) if large else None
            if box:
                k = max(w, h) / max(large.size)
                box = [round(min(v * k, side), 2) for v, side in zip(box, (w, h, w, h))]
                picture = scale_down(large.crop(tuple(round(v / k) for v in box)))[0]
            width, height = (box[2] - box[0], box[3] - box[1]) if box else (w, h)
            return {'bytes': data, 'mime': MIME['svg'], 'width': round(width, 2), 'height': round(height, 2), 'kind': 'original', 'encoding': 'original', 'trim': box,
                    'plate': plate_facts(picture), 'originalMime': MIME['svg'], 'originalWidth': round(w, 2), 'originalHeight': round(h, 2)}
        picture, box = rasterise_svg(data), None
        large = rasterise_svg(data, 5 * MAX_SIDE)
        cut = blank_trim(large)
        if cut:
            k = max(w, h) / max(large.size)
            picture, box = scale_down(large.crop(cut))[0], [round(min(v * k, side), 2) for v, side in zip(cut, (w, h, w, h))]
        mime, encoding, out = _encode(picture, False)
        return {'bytes': out, 'mime': mime, 'width': picture.size[0], 'height': picture.size[1], 'kind': 'rasterised', 'encoding': encoding, 'trim': box,
                'plate': plate_facts(_opened(out)), 'originalMime': MIME['svg'], 'originalWidth': round(w, 2), 'originalHeight': round(h, 2)}
    im = load_raster(data)
    ow, oh = im.size
    box = blank_trim(im)
    if box:
        im = im.crop(box)
    small, scaled = scale_down(im)
    lossy = fmt == 'jpeg' or (fmt == 'webp' and webp_is_lossy(data))
    mime, encoding, out = _encode(small, lossy)
    if not scaled and not box and MIME[fmt] in EMBEDDABLE and len(data) <= len(out):
        return {'bytes': data, 'mime': MIME[fmt], 'width': ow, 'height': oh, 'kind': 'original', 'encoding': 'original', 'trim': None,
                'plate': plate_facts(_opened(data)), 'originalMime': MIME[fmt], 'originalWidth': ow, 'originalHeight': oh}
    return {'bytes': out, 'mime': mime, 'width': small.size[0], 'height': small.size[1], 'kind': 'scaled' if scaled else 'reencoded', 'encoding': encoding, 'trim': list(box) if box else None,
            'plate': plate_facts(_opened(out)), 'originalMime': MIME[fmt], 'originalWidth': ow, 'originalHeight': oh}


def _opened(data):
    """The picture as it is delivered: what the plate stands under."""
    return Image.open(io.BytesIO(data)).convert('RGBA')


def _luminance(p):
    c = [v / 255 for v in p[:3]]
    c = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    """WCAG contrast of two luminances."""
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


LOST_BELOW, WEAK_BELOW = 1.5, 2.5    # contrast of a pixel with its plate: below the first it does not show, below the second only faintly


def _border(picture):
    """The outer ring of a picture's pixels: what meets the plate."""
    w, h = picture.size
    return [picture.getpixel((x, y)) for x in range(w) for y in ({0, h - 1})] + [picture.getpixel((x, y)) for y in range(1, h - 1) for x in ({0, w - 1})]


def plate_facts(picture):
    """What the backing plate is decided from: the `edge` of the picture — `transparent` where the plate shows through it,
    else what most of its outer ring is (`white`, `dark`, `other`) — and, for a transparent one, the share of the mark's
    outline that would be `lost` or only `weak` on the stone plate and on the dark one (None when nothing was measured).
    The outline = its visible pixels within two of a transparent one or of the picture's edge: what stands inside another
    colour of the mark does not depend on the plate."""
    if picture is None:
        return {'edge': 'unknown', 'lost': None, 'weak': None}
    pixels, ring = list(picture.getdata()), _border(picture)
    if sum(1 for p in ring if p[3] < 32) * 2 >= len(ring) or sum(1 for p in pixels if p[3] < 32) >= 0.15 * len(pixels):
        mask = Image.new('L', (picture.size[0] + 6, picture.size[1] + 6), 0)
        mask.paste(picture.getchannel('A').point(lambda a: 255 if a >= 128 else 0), (3, 3))
        inner = mask.filter(ImageFilter.MinFilter(5)).crop((3, 3, 3 + picture.size[0], 3 + picture.size[1]))
        shown = [_luminance(p) for p, inside in zip(pixels, inner.getdata()) if p[3] >= 128 and not inside]
        if not shown:
            return {'edge': 'transparent', 'lost': None, 'weak': None}
        plates = {k: _luminance(tuple(int(v[n:n + 2], 16) for n in (1, 3, 5))) for k, v in (('stone', SOFT), ('dark', DARK))}
        share = lambda below: {k: round(sum(1 for y in shown if contrast(y, b) < below) / len(shown), 3) for k, b in plates.items()}
        return {'edge': 'transparent', 'lost': share(LOST_BELOW), 'weak': share(WEAK_BELOW)}
    most = lambda test: sum(1 for p in ring if p[3] >= 250 and test(p[:3])) >= 0.6 * len(ring)
    return {'edge': 'white' if most(lambda c: min(c) >= 235) else 'dark' if most(lambda c: max(c) <= 40) else 'other', 'lost': None, 'weak': None}


def backing(facts, dark_surface=False):
    """The plate under a mark, and why (the rule of the sibling demos, with the measured cases added):
    an opaque picture keeps the colour of its own edge (white → white, near black → dark);
    a transparent mark sits on the LDS surface-soft stone, or on the dark plate when the research register says it is drawn
    for a dark surface. Measured: when two fifths of the mark's outline or more would be lost on that plate and at most a
    fifth of it is even weak on the other, it stands on the other one."""
    edge, lost, weak = facts.get('edge'), facts.get('lost'), facts.get('weak')
    if edge == 'white':
        return WHITE, 'opaque_white_edge'
    if edge == 'dark':
        return DARK, 'opaque_dark_edge'
    if lost and not dark_surface and lost['stone'] >= 0.4 and weak['dark'] <= 0.2:
        return DARK, 'light_artwork_measured'
    if lost and dark_surface and lost['dark'] >= 0.4 and weak['stone'] <= 0.2:
        return SOFT, 'dark_artwork_measured'
    if dark_surface:
        return DARK, 'register_dark_surface'
    return SOFT, 'default'


RULE = f'r5-side{MAX_SIDE}-svg{SVG_AS_IS}-q{LOSSY_QUALITY}-ceil{LOSSLESS_CEILING}'


def cached_rendition(data, digest, cache=None):
    """`rendition(data)`, kept in a scratch folder by the original's SHA-256 and the rule's own name (a rendition is a
    function of the bytes and the rule alone)."""
    import json
    path = cache / f'{digest}.{RULE}.json' if cache else None
    if path and path.exists():
        r = json.loads(path.read_text(encoding='utf-8'))
        r['bytes'] = base64.b64decode(r.pop('b64'))
        return r
    r = rendition(data)
    if path:
        cache.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({**{k: v for k, v in r.items() if k != 'bytes'}, 'b64': base64.b64encode(r['bytes']).decode()}), encoding='utf-8')
    return r


PLATE_LETTER = {SOFT: 's', WHITE: 'w', DARK: 'd'}


def symbol(symbol_id, r, plate):
    """One <symbol>: the plate and the rendition as an image data URI (the sprite format of the sibling demos)."""
    uri = f"data:{r['mime']};base64," + base64.b64encode(r['bytes']).decode()
    # the picture at its own size, seen through a box: all of it, or the part a vector's blank margin leaves (r['trim'])
    w, h = r['width'], r['height']
    x, y, iw, ih = 0, 0, w, h
    if r.get('trim') and r['kind'] == 'original':
        (x, y), iw, ih = r['trim'][:2], r['originalWidth'], r['originalHeight']
    return (f'<symbol id="{symbol_id}" viewBox="0 0 320 160"><rect width="320" height="160" fill="{plate}"/>'
            f'<svg x="12" y="12" width="296" height="136" viewBox="{x} {y} {w} {h}" preserveAspectRatio="xMidYMid meet" overflow="hidden">'
            f'<image x="0" y="0" width="{iw}" height="{ih}" preserveAspectRatio="xMidYMid meet" href="{uri}"/></svg></symbol>')


def pack(symbols, first, more):
    """Sprite files from {symbol id: markup}: in id order, a new file whenever the next symbol would pass MAX_SPRITE_BYTES.
    `first` is the path of the first file, `more(n)` the path of file n (2, 3, …). Returns [(path, text, [ids])]."""
    head, tail = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs>', '</defs></svg>\n'
    files, ids, size = [], [], len(head) + len(tail)
    for sid in sorted(symbols):
        n = len(symbols[sid].encode('utf-8'))
        if ids and size + n > MAX_SPRITE_BYTES:
            files.append(ids)
            ids, size = [], len(head) + len(tail)
        ids.append(sid)
        size += n
    files.append(ids)
    return [(first if i == 0 else more(i + 1), head + ''.join(symbols[s] for s in group) + tail, group) for i, group in enumerate(files)]


GOOGLE_HOST = re.compile(r'(^|\.)(google\.[a-z.]{2,6}|googleusercontent\.com|googleapis\.com|gstatic\.com|ggpht\.com|goo\.gl|g\.co|g\.page|withgoogle\.com)$', re.I)


def source_page(value):
    """The page a mark was found on, as a registry may name it: (link, site, reason). One https link that is not a
    Google link; a link whose own text carries a contact detail (scripts/contact_rule.py) is withheld — the site's
    name and the reason stand in its place."""
    url = public_url(value)
    if not url:
        return '', '', ''
    host = re.match(r'^https://([^/?#:]+)', url)[1].lower()
    if '.' not in host or GOOGLE_HOST.search(host) or re.fullmatch(r'[\d.]+', host):
        return '', '', ''
    why = link_contact(url)
    return ('', link_site(url), why) if why else (url, '', '')
