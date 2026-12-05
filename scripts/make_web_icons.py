"""Draws the dormant icons for the website: the house from src/components/DormantMark.tsx (a house with
an arched window, a crescent moon in it and a sill), in dark green on a light green square (the app's background), with a white moon and sill.
  public/icons/          home screen icons (iPhone, Android, installed app)
  assets/images/favicon  browser tab

Same shape as DormantMark.tsx, on its 100 × 100 grid: change one, change the other.
Run from the project folder:  python3 scripts/make_web_icons.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"

GREEN = "#EBEDE0"  # the square: the app's background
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


def save(img, size, path):
    img.resize((size, size), Image.LANCZOS).save(path, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    save(icon(0.58), 180, OUT / "apple-touch-icon.png")  # iPhone rounds the corners itself
    rounded_tile = icon(0.58, corner=0.24)
    save(rounded_tile, 192, OUT / "icon-192.png")
    save(rounded_tile, 512, OUT / "icon-512.png")
    save(icon(0.46), 512, OUT / "icon-maskable-512.png")  # Android, which may crop it to a circle
    save(icon(0.62, corner=0.24), 48, ROOT / "assets/images/favicon.png")
    print("Saved icons to", OUT, "and the favicon")
