#!/usr/bin/env python3
"""Build the Mayassist logo files from the fitted mark path and the Inter font.

The M mark is one smooth stroke (round caps) fitted to the logo Ori chose
(assets/brand/mayassist-logo-source.png); its centreline is in mark-path.json.
The wordmark is "mayassist" in Inter Medium, turned into outlines so the logo
needs no font. Inter is (c) The Inter Project Authors, SIL Open Font License 1.1;
the OFL allows outlining it in a logo.

Needs: python3, Pillow, fontTools, cairosvg (pip install fonttools pillow cairosvg),\nand Inter Medium and Regular.
Run from the repo root:  python3 tools/logo/build.py [path/to/Inter-Medium.otf]
Writes assets/brand/* and app/img/*.
"""
import json, math, os, shutil, sys
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONT = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/opentype/inter/Inter-Medium.otf"
BRAND = os.path.join(ROOT, "assets", "brand")
APPIMG = os.path.join(ROOT, "app", "img")

# Colours sampled along the source logo's stroke, left to right.
STOPS = [(0.0, "#7609fc"), (0.45, "#6427fb"), (0.72, "#256bfd"), (1.0, "#00a0fd")]
INK, INK_DARK, PAPER = "#0f111c", "#ececef", "#fbfaf7"

fit = json.load(open(os.path.join(os.path.dirname(__file__), "mark-path.json")))
W_STROKE = round(fit["w"])
P = [tuple(p) for p in fit["P"]]


def bez(p0, p1, p2, p3, n=120):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append((u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
                    u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]))
    return out


pts = []
for i in range(0, len(P) - 1, 3):
    pts += bez(*P[i:i + 4])
half = W_STROKE / 2
minx = min(x for x, _ in pts) - half; maxx = max(x for x, _ in pts) + half
miny = min(y for _, y in pts) - half; maxy = max(y for _, y in pts) + half
OX, OY = math.floor(minx), math.floor(miny)
MW, MH = math.ceil(maxx) - OX, math.ceil(maxy) - OY        # the mark's own box
MP = [(x - OX, y - OY) for x, y in P]                        # path in that box


def f(v): return ("%.1f" % v).rstrip("0").rstrip(".")


def mark_d(dx=0.0, dy=0.0, s=1.0):
    q = [(dx + x * s, dy + y * s) for x, y in MP]
    d = "M%s %s" % (f(q[0][0]), f(q[0][1]))
    for i in range(1, len(q), 3):
        d += " C%s %s %s %s %s %s" % tuple(f(v) for p in q[i:i + 3] for v in p)
    return d


def gradient(gid, x1, x2, y=0):
    stops = "".join('<stop offset="%g" stop-color="%s"/>' % (o, c) for o, c in STOPS)
    return ('<linearGradient id="%s" gradientUnits="userSpaceOnUse" x1="%s" y1="%s" x2="%s" y2="%s">%s</linearGradient>'
            % (gid, f(x1), f(y), f(x2), f(y), stops))


def mark_svg_el(gid, dx=0.0, dy=0.0, s=1.0):
    return ('<path d="%s" fill="none" stroke="url(#%s)" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"/>'
            % (mark_d(dx, dy, s), gid, f(W_STROKE * s)))


# ---- wordmark outlines ----
font = TTFont(FONT)
gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font["head"].unitsPerEm
xh = font["OS/2"].sxHeight
TRACK = 0.02 * upm


def word_path(text, x0, baseline, size):
    s = size / upm; x = 0.0; parts = []
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs, lambda v: f(v))
        tp = TransformPen(pen, (s, 0, 0, -s, x0 + x * s, baseline))
        gs[g].draw(tp)
        parts.append(pen.getCommands())
        x += gs[g].width + TRACK
    return " ".join(parts), (x - TRACK) * s


# Wordmark sized like the source: about as wide as the mark.
_, WW1 = word_path("mayassist", 0, 0, 1.0)
WSIZE = 1.02 * MW / WW1
_, WW = word_path("mayassist", 0, 0, WSIZE)

DARK_STYLE = "<style>.w{fill:%s}@media (prefers-color-scheme:dark){.w{fill:%s}}</style>" % (INK, INK_DARK)


def svg(view, body, title):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" role="img" aria-label="%s"><title>%s</title>%s</svg>\n'
            % (view, title, title, body))


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w").write(text)


os.makedirs(BRAND, exist_ok=True); os.makedirs(APPIMG, exist_ok=True)

# mark.svg: the mark alone, tight.
write(os.path.join(BRAND, "mark.svg"),
      svg("0 0 %d %d" % (MW, MH), "<defs>%s</defs>%s" % (gradient("g", 0, MW), mark_svg_el("g")), "Mayassist"))

# favicon.svg: the mark centred in a square.
side = MW + 40; dy = (side - MH) / 2
write(os.path.join(BRAND, "favicon.svg"),
      svg("-20 %s %d %d" % (f(-dy), side, side), "<defs>%s</defs>%s" % (gradient("g", 0, MW), mark_svg_el("g")), "Mayassist"))

# logo.svg: stacked, like the source (mark above, wordmark centred under it).
gap = 0.16 * MH
SW = max(MW, math.ceil(WW)); sx = (SW - MW) / 2
ww_d, _ = word_path("mayassist", (SW - WW) / 2, MH + gap + WSIZE * xh / upm, WSIZE)
desc = WSIZE * 0.24
write(os.path.join(BRAND, "logo.svg"),
      svg("%s 0 %d %d" % (f(-sx), SW, math.ceil(MH + gap + WSIZE * xh / upm + desc)),
          "%s<defs>%s</defs>%s<path class=\"w\" d=\"%s\"/>" % (DARK_STYLE, gradient("g", 0, MW), mark_svg_el("g"), ww_d),
          "Mayassist"))

# logo-horizontal.svg: for headers. Mark at the wordmark's height plus a little.
mh = 1.0 * WSIZE * xh / upm * 2.2            # mark height relative to the wordmark
ms = mh / MH; mw = MW * ms
hgap = 0.28 * mh
base = mh * 0.86
hw_d, _ = word_path("mayassist", mw + hgap, base, WSIZE)
H_W = math.ceil(mw + hgap + WW); H_H = math.ceil(max(mh, base + desc))
write(os.path.join(BRAND, "logo-horizontal.svg"),
      svg("0 0 %d %d" % (H_W, H_H),
          "%s<defs>%s</defs>%s<path class=\"w\" d=\"%s\"/>" % (DARK_STYLE, gradient("g", 0, mw), mark_svg_el("g", 0, 0, ms), hw_d),
          "Mayassist"))

# ---- PNGs, rendered from the same SVG drawing with cairosvg ----
import io
import cairosvg


def png(svg_text, size, path):
    w, h = size
    buf = cairosvg.svg2png(bytestring=svg_text.encode(), output_width=w, output_height=h)
    Image.open(io.BytesIO(buf)).save(path, optimize=True)


def icon_svg(bg, pad_frac):
    side = MW / (1 - 2 * pad_frac); pad = side * pad_frac; top = (side - MH) / 2
    rect = '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"/>' % (f(-pad), f(-top), f(side), f(side), bg) if bg else ""
    return svg("%s %s %s %s" % (f(-pad), f(-top), f(side), f(side)),
               "<defs>%s</defs>%s%s" % (gradient("g", 0, MW), rect, mark_svg_el("g")), "Mayassist")


png(icon_svg(None, 0.02), (32, 32), os.path.join(BRAND, "favicon-32.png"))
png(icon_svg(PAPER, 0.12), (180, 180), os.path.join(BRAND, "apple-touch-icon.png"))
png(icon_svg(PAPER, 0.12), (192, 192), os.path.join(BRAND, "icon-192.png"))
png(icon_svg(PAPER, 0.12), (512, 512), os.path.join(BRAND, "icon-512.png"))

# og-image.png: 1200x630 social preview. Mark, wordmark, one line, all outlines.
ms = 520 / MW
_, ogw = word_path("mayassist", 0, 0, 96)
og_word, _ = word_path("mayassist", (1200 - ogw) / 2, 70 + MH * ms + 30 + 96 * xh / upm + 12, 96)
reg = FONT.replace("Medium", "Regular")
font_r = TTFont(reg); gs_r = font_r.getGlyphSet(); cmap_r = font_r.getBestCmap(); upm_r = font_r["head"].unitsPerEm


TAG = "Maya coordinates with the people in your life, on your behalf."
tw = sum(gs_r[cmap_r[ord(c)]].width for c in TAG) * 34 / upm_r; x0 = (1200 - tw) / 2; s = 34 / upm_r; x = 0.0; tparts = []
for ch in TAG:
    g = cmap_r[ord(ch)]; pen = SVGPathPen(gs_r, lambda v: f(v))
    gs_r[g].draw(TransformPen(pen, (s, 0, 0, -s, x0 + x * s, 560))); tparts.append(pen.getCommands()); x += gs_r[g].width
og_svg = svg("0 0 1200 630",
             '<defs>%s</defs><rect width="1200" height="630" fill="%s"/><g transform="translate(%s 70)">%s</g>'
             '<path fill="%s" d="%s"/><path fill="#5f5f66" d="%s"/>'
             % (gradient("g", 0, MW * ms), PAPER, f((1200 - 520) / 2), mark_svg_el("g", 0, 0, ms), INK, og_word, " ".join(tparts)),
             "Mayassist")
png(og_svg, (1200, 630), os.path.join(BRAND, "og-image.png"))

# The panel is served from its own address, so it gets its own copies.
for name in ("mark.svg", "logo-horizontal.svg", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"):
    shutil.copyfile(os.path.join(BRAND, name), os.path.join(APPIMG, name))

print("mark box %dx%d, stroke %d, wordmark size %.1f, horizontal %dx%d" % (MW, MH, W_STROKE, WSIZE, H_W, H_H))
