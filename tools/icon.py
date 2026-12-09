"""Draws the Madhouse app icon: a close-up of double 1 (the "madhouse") lit up, with a dart in it.
Styles: neon (default: the MAD / HOUSE neon sign), board (neon dartboard close-up) and classic (flat board), the last two kept in reserve.
Preview: python3 tools/icon.py <out.png> [size] [neon|board|classic]      Install into www/ and android/: python3 tools/icon.py install [neon|board|classic]"""
import glob, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SS = 4  # supersampling
INK = (244, 243, 238)
AMBER, ORANGE, BLUE, VIOLET = (255, 214, 107), (255, 112, 20), (63, 182, 255), (197, 107, 255)
FONT = 'www/fonts/barlow-condensed-latin-800-italic.woff2'


def sector(cx, cy, r0, r1, a0, a1):
    """Polygon for a ring segment; angles in degrees, 0 = right, clockwise."""
    steps = max(2, int(abs(a1 - a0) / 1.5))
    arc = lambda r, rev: [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * (steps - i if rev else i) / steps)),
                           cy + r * math.sin(math.radians(a0 + (a1 - a0) * (steps - i if rev else i) / steps))) for i in range(steps + 1)]
    return arc(r1, False) + arc(r0, True)


def gradient(size, c0, c1, p0, p1):
    """RGBA image with a linear gradient from colour c0 at point p0 to c1 at p1."""
    y, x = np.mgrid[0:size, 0:size]
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    t = np.clip(((x - p0[0]) * dx + (y - p0[1]) * dy) / (dx * dx + dy * dy), 0, 1)[..., None]
    rgb = np.array(c0) * (1 - t) + np.array(c1) * t
    return Image.fromarray(np.dstack([rgb, np.full((size, size), 255)]).astype('uint8'), 'RGBA')


def fill(im, poly, c0, c1, p0, p1):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon(poly, fill=255)
    im.paste(gradient(im.size[0], c0, c1, p0, p1), (0, 0), mask)


def halo(im, poly, colour, blur, strength):
    g = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(g).polygon(poly, fill=colour)
    g = g.filter(ImageFilter.GaussianBlur(blur))
    g.putalpha(g.getchannel('A').point(lambda v: int(v * strength)))
    im.alpha_composite(g)


def board(im, cx, cy, R, wire):
    d = ImageDraw.Draw(im)
    rings = ((.13, .50, (22, 25, 40), (14, 16, 26)), (.50, .61, (27, 58, 94), (58, 36, 98)),
             (.61, .86, (22, 25, 40), (14, 16, 26)), (.86, 1, (27, 58, 94), (58, 36, 98)))
    for i in range(20):
        a0 = -99 + i * 18
        for r0, r1, even, odd in rings:
            d.polygon(sector(cx, cy, r0 * R, r1 * R, a0, a0 + 18), fill=odd if i % 2 else even)
    gap = (7, 8, 14)
    for i in range(20):
        a = math.radians(-99 + i * 18)
        d.line([cx + .13 * R * math.cos(a), cy + .13 * R * math.sin(a), cx + R * math.cos(a), cy + R * math.sin(a)], fill=gap, width=wire)
    for r in (.50, .61, .86, 1):
        d.ellipse([cx - r * R, cy - r * R, cx + r * R, cy + r * R], outline=gap, width=wire)


def dart(im, x, y, n):
    """A dart stuck at (x, y), coming in from the lower right."""
    ux, uy = .78, .626
    P = lambda t, w=0, dx=0, dy=0: (x + (ux * t - uy * w) * n + dx, y + (uy * t + ux * w) * n + dy)
    rod = lambda t0, t1, w, dx=0, dy=0: [P(t0, -w, dx, dy), P(t1, -w, dx, dy), P(t1, w, dx, dy), P(t0, w, dx, dy)]
    flight = lambda dx=0, dy=0: [P(.33, 0, dx, dy), P(.39, .085, dx, dy), P(.54, .085, dx, dy), P(.48, 0, dx, dy), P(.54, -.085, dx, dy), P(.39, -.085, dx, dy)]
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ds = ImageDraw.Draw(sh)
    for poly in (rod(.08, .27, .022, -.02 * n, .04 * n), rod(.26, .36, .008, -.02 * n, .04 * n), flight(-.02 * n, .04 * n)): ds.polygon(poly, fill=(0, 0, 0, 170))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(n / 55)))
    d = ImageDraw.Draw(im)
    d.polygon(rod(0, .09, .0045), fill=(200, 206, 220))                                          # point
    d.polygon(rod(.255, .36, .007), fill=(150, 158, 180))                                        # shaft
    fill(im, rod(.08, .27, .021), (255, 255, 255), (132, 142, 168), P(.17, -.021), P(.17, .021))  # barrel
    d = ImageDraw.Draw(im)
    for t in (.115, .14, .165, .19, .215, .24): d.line([P(t, -.021), P(t, .021)], fill=(96, 104, 130), width=max(1, int(.006 * n)))
    fill(im, flight(), BLUE, VIOLET, P(.39, -.085), P(.54, .085))
    ImageDraw.Draw(im).line([P(.33), P(.48)], fill=(255, 255, 255), width=max(1, int(.007 * n)))


def draw_classic(size, zoom=1):
    """zoom < 1 shrinks the motif towards the centre (Android adaptive icons crop the outer third)."""
    n = size * SS
    im = gradient(n, (44, 28, 82), (9, 10, 15), (n * .7, 0), (n * .3, n * .75))
    u, o = n * zoom, n * (1 - zoom) / 2
    cx, cy, R = o + .20 * u, o + 1.30 * u, u
    board(im, cx, cy, R, max(2, int(u / 120)))
    bed, a = sector(cx, cy, .86 * R, R, -81, -63), math.radians(-72)
    halo(im, bed, ORANGE, u / 6, .75)
    halo(im, bed, AMBER, u / 28, 1)
    mid = lambda r: (cx + r * R * math.cos(a), cy + r * R * math.sin(a))
    fill(im, bed, AMBER, ORANGE, mid(1), mid(.86))
    try: font = ImageFont.truetype(FONT, int(.24 * u))
    except OSError: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', int(.18 * u))
    ImageDraw.Draw(im).text(mid(1.13), '1', font=font, fill=INK, anchor='mm')
    dart(im, *mid(.93), u * 1.2)
    return im.resize((size, size), Image.LANCZOS)


NEON_FONT = 'www/fonts/tilt-neon-latin-400-normal.woff2'
PINK, CYAN, YELLOW, TUBE = (255, 62, 200), (34, 230, 255), (255, 210, 63), (143, 107, 255)


def glow_layer(im, layer, blur, strength, colour):
    """Adds a halo in one solid colour, shaped by the blurred alpha of layer."""
    g = Image.new('RGBA', im.size, tuple(colour[:3]) + (0,))
    g.putalpha(layer.getchannel('A').filter(ImageFilter.GaussianBlur(blur)).point(lambda v: min(255, int(v * strength))))
    im.alpha_composite(g)


def tube(im, pts, colour, w, closed=False):
    """A glowing neon tube along pts: wide soft halo, tight halo, coloured tube, pale core."""
    pts = list(pts) + ([pts[0], pts[1]] if closed else [])
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).line(pts, fill=colour + (255,), width=max(2, int(w)), joint='curve')
    glow_layer(im, layer, w * 5, 2.2, colour)
    glow_layer(im, layer, w * 1.6, 2, colour)
    im.alpha_composite(layer)
    ImageDraw.Draw(im).line(pts, fill=tuple(int(c + (255 - c) * .75) for c in colour), width=max(1, int(w * .4)), joint='curve')


def draw_board(size, zoom=1):
    n = size * SS
    im = gradient(n, (58, 20, 120), (11, 2, 32), (n * .65, 0), (n * .35, n * .8))
    u, o = n * zoom, n * (1 - zoom) / 2
    cx, cy, R = o + .20 * u, o + 1.30 * u, u
    at = lambda r, deg: (cx + r * R * math.cos(math.radians(deg)), cy + r * R * math.sin(math.radians(deg)))
    arc = lambda r: [at(r, a) for a in range(-150, 1, 2)]
    for i in range(20):                                  # wires
        a = -99 + i * 18
        tube(im, [at(.13, a), at(1, a)], TUBE, .007 * u)
    for r, col in ((.50, CYAN), (.61, CYAN), (.86, PINK), (1, PINK)): tube(im, arc(r), col, .013 * u)
    bed, a = sector(cx, cy, .86 * R, R, -81, -63), -72   # the madhouse: lit like a sign
    lit = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(lit).polygon(bed, fill=(255, 150, 40, 255))
    glow_layer(im, lit, u / 6, 1.1, (255, 122, 26))
    glow_layer(im, lit, u / 25, 1.3, YELLOW)
    fill(im, bed, (255, 236, 150), (255, 122, 26), at(1, a), at(.86, a))
    tube(im, bed, YELLOW, .011 * u, closed=True)
    txt = Image.new('RGBA', im.size, (0, 0, 0, 0))       # the number, as a neon sign
    ImageDraw.Draw(txt).text(at(1.135, a), '1', font=ImageFont.truetype(NEON_FONT, int(.26 * u)), fill=YELLOW + (255,), anchor='mm')
    glow_layer(im, txt, u / 22, 1.3, (255, 122, 26)); glow_layer(im, txt, u / 70, 1.3, YELLOW)
    im.alpha_composite(txt)
    x, y = at(.93, a)                                     # dart drawn as tubes
    k, ux, uy = u * 1.2, .78, .626
    P = lambda t, w=0: (x + (ux * t - uy * w) * k, y + (uy * t + ux * w) * k)
    shadow = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).line([P(.14, .03), P(.5, .03)], fill=(5, 0, 20, 110), width=int(.05 * k))
    im.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(k / 30)))
    tube(im, [P(0), P(.1)], (230, 240, 255), .006 * k)
    tube(im, [P(.1), P(.27)], CYAN, .034 * k)
    tube(im, [P(.27), P(.36)], (230, 240, 255), .008 * k)
    flight = [P(.34), P(.39, .085), P(.54, .085), P(.48), P(.54, -.085), P(.39, -.085)]
    tint = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(tint).polygon(flight, fill=PINK + (95,))
    im.alpha_composite(tint)
    tube(im, flight, PINK, .013 * k, closed=True)
    return im.resize((size, size), Image.LANCZOS)


def sign(im, text, centre, width, colour, font_file):
    """Neon lettering fitted to a width, with halo."""
    size = 100
    f = ImageFont.truetype(font_file, size)
    f = ImageFont.truetype(font_file, int(size * width / f.getlength(text)))
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).text(centre, text, font=f, fill=tuple(int(c + (255 - c) * .35) for c in colour) + (255,), anchor='mm')
    glow_layer(im, layer, width / 9, 1.5, colour)
    glow_layer(im, layer, width / 40, 1.6, colour)
    im.alpha_composite(layer)


def draw_neon(size, zoom=1):
    """The wordmark as a neon sign: MAD big in cyan, HOUSE below in pink, inside a board ring with the madhouse bed lit."""
    n = size * SS
    im = gradient(n, (58, 20, 120), (11, 2, 32), (n * .65, 0), (n * .35, n * .85))
    u, c = n * zoom, n / 2
    ring = lambda r, a0, a1: [(c + r * u * math.cos(math.radians(a)), c + r * u * math.sin(math.radians(a))) for a in range(a0, a1 + 1, 2)]
    for r in (.47, .41): tube(im, ring(r, -60, 278), TUBE, .006 * u)          # double ring, open where the lit bed sits
    bed = sector(c, c, .41 * u, .47 * u, -81, -63)
    lit = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(lit).polygon(bed, fill=(255, 150, 40, 255))
    glow_layer(im, lit, u / 14, 1.3, (255, 122, 26))
    fill(im, bed, (255, 236, 150), (255, 122, 26), bed[0], bed[-1])
    tube(im, bed, YELLOW, .006 * u, closed=True)
    sign(im, 'MAD', (c, c - .075 * u), .66 * u, CYAN, 'www/fonts/monoton-latin-400-normal.woff2')
    sign(im, 'HOUSE', (c, c + .17 * u), .5 * u, PINK, NEON_FONT)
    return im.resize((size, size), Image.LANCZOS)


STYLE = 'neon'
draw = lambda size, zoom=1: {'neon': draw_neon, 'board': draw_board, 'classic': draw_classic}[STYLE](size, zoom)


def install():
    for size in (192, 512): draw(size).convert('RGB').save(f'www/icons/icon-{size}.png')
    res = 'android/app/src/main/res/'
    for dpi, size in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        icon = draw(size)
        icon.convert('RGB').save(f'{res}mipmap-{dpi}/ic_launcher.png')
        mask = Image.new('L', (size * SS, size * SS), 0)
        ImageDraw.Draw(mask).ellipse([0, 0, size * SS, size * SS], fill=255)
        icon.putalpha(mask.resize((size, size), Image.LANCZOS))
        icon.save(f'{res}mipmap-{dpi}/ic_launcher_round.png')
        draw(size * 108 // 48, .7 if STYLE != 'neon' else .64).convert('RGB').save(f'{res}mipmap-{dpi}/ic_launcher_foreground.png')
    mark = draw(512)
    corner = Image.new('L', (512, 512), 0)
    ImageDraw.Draw(corner).rounded_rectangle([0, 0, 511, 511], radius=112, fill=255)
    for f in glob.glob(res + 'drawable*/splash.png'):  # splash: icon centred on the app background
        w, h = Image.open(f).size
        s = min(w, h) // 3
        im = Image.new('RGB', (w, h), (11, 2, 32) if STYLE == 'neon' else (9, 10, 15))
        im.paste(mark.resize((s, s), Image.LANCZOS), ((w - s) // 2, (h - s) // 2), corner.resize((s, s), Image.LANCZOS))
        im.save(f)


if __name__ == '__main__':
    if sys.argv[-1] in ('neon', 'board', 'classic'): STYLE = sys.argv.pop()
    if sys.argv[1] == 'install': install()
    else: draw(int(sys.argv[2]) if len(sys.argv) > 2 else 1024).convert('RGB').save(sys.argv[1])
