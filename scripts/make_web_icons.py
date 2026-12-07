"""Draws the dormant icons for the website: the house from src/components/DormantMark.tsx (a house with
an arched window, a crescent moon in it and a sill), in dark green on a white square, with a white moon and sill.
  public/icons/          home screen icons (iPhone, Android, installed app)
  public/favicon.ico     browser tab (16, 32 and 48 px), for browsers without SVG icons
  public/favicon.svg     browser tab: sharp at any size, light house in dark mode

Same shape as DormantMark.tsx, on its 100 × 100 grid: change one, change the other.
Run from the project folder:  python3 scripts/make_web_icons.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"

GREEN = "#FFFFFF"  # the square: white
WHITE = "#FFFFFF"  # the moon and the sill
FOREST = "#183C30"  # the house
SAGE = "#536F40"  # the window

BIG = 2048  # drawn large, then shrunk, so the edges come out smooth

# the house: a pentagon with rounded corners (points and each corner's radius, as in DormantMark.tsx)
HOUSE = [(50, 2), (98, 38), (98, 98), (2, 98), (2, 38)]
RADII = [7, 8, 6, 6, 8]


def quad(p0, p1, p2, steps=24):
    return [
        ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t**2 * p2[0],
         (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t**2 * p2[1])
        for t in (i / steps for i in range(steps + 1))
    ]


def rounded(points, radii):
    out = []
    n = len(points)
    for i, (x, y) in enumerate(points):
        def toward(a):
            length = math.hypot(a[0] - x, a[1] - y)
            return (x + (a[0] - x) / length * radii[i], y + (a[1] - y) / length * radii[i])
        out += quad(toward(points[i - 1]), (x, y), toward(points[(i + 1) % n]))
    return out


def house(img, left, top, size):
    """The house, `size` pixels wide, with its top left corner at (left, top)."""
    d = ImageDraw.Draw(img)
    s = size / 100
    p = lambda x, y: (left + x * s, top + y * s)
    box = lambda x0, y0, x1, y1: [*p(x0, y0), *p(x1, y1)]

    d.polygon([p(x, y) for x, y in rounded(HOUSE, RADII)], fill=FOREST)
    # the window: a half circle on a rectangle
    d.ellipse(box(30, 38, 70, 78), fill=SAGE)
    d.rectangle(box(30, 58, 70, 84), fill=SAGE)
    # the crescent: a full moon with a window-colored circle over its top right
    d.ellipse(box(40, 52, 60, 72), fill=WHITE)
    d.ellipse(box(47, 48.5, 64, 65.5), fill=SAGE)
    # the sill
    d.rounded_rectangle(box(24, 82, 76, 89), radius=3.5 * s, fill=WHITE)


def icon(house_share, corner=0.0):
    """The square icon. house_share: how much of the width the house takes.
    corner: how round the square's corners are (0: square, for phones that round it themselves)."""
    img = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([0, 0, BIG - 1, BIG - 1], radius=corner * BIG, fill=GREEN)
    size = BIG * house_share
    # a touch above the middle, since the roof is lighter than the walls
    house(img, (BIG - size) / 2, (BIG - size) / 2 - BIG * 0.01, size)
    return img


def tab_icon():
    """The browser tab: the house alone, filling the square (a tile around it shrinks it to a speck at 16 px)."""
    img = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
    house(img, BIG * 0.02, BIG * 0.01, BIG * 0.96)
    return img


# Same house as DormantMark.tsx. In dark mode the house is light and the moon and sill dark, as in the app.
FAVICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<style>
.house{fill:#183C30}.win{fill:#536F40}.moon{fill:#fff}
@media (prefers-color-scheme:dark){.house{fill:#E8EDE6}.win{fill:#9DBB80}.moon{fill:#0F1A16}}
</style>
<path class="house" d="M44.4 6.2 Q50 2 55.6 6.2 L91.6 33.2 Q98 38 98 46 L98 92 Q98 98 92 98 L8 98 Q2 98 2 92 L2 46 Q2 38 8.4 33.2 Z"/>
<path class="win" d="M30 84 V58 A20 20 0 0 1 70 58 V84 Z"/>
<circle class="moon" cx="50" cy="62" r="10"/>
<circle class="win" cx="55.5" cy="57" r="8.5"/>
<rect class="moon" x="24" y="82" width="52" height="7" rx="3.5"/>
</svg>
"""


def save(img, size, path):
    img.resize((size, size), Image.LANCZOS).save(path, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    save(icon(0.58), 180, OUT / "apple-touch-icon.png")  # iPhone rounds the corners itself
    rounded_tile = icon(0.58, corner=0.24)
    save(rounded_tile, 192, OUT / "icon-192.png")
    save(rounded_tile, 512, OUT / "icon-512.png")
    save(icon(0.46), 512, OUT / "icon-maskable-512.png")  # Android, which may crop it to a circle
    tab = tab_icon()
    tab.resize((256, 256), Image.LANCZOS).save(ROOT / "public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    (ROOT / "public/favicon.svg").write_text(FAVICON_SVG)
    print("Saved icons to", OUT, "and the favicons")
