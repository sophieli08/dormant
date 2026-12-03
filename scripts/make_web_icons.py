"""Draws the home screen icons for the website (public/icons/): the simple Penn shield from
src/components/PennShield.tsx with "dormant" underneath, on white. Also the browser tab icon
(assets/images/favicon.png): the shield alone.

Run from the project folder:  python3 scripts/make_web_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
FONT = ROOT / "node_modules/@expo-google-fonts/figtree/800ExtraBold/Figtree_800ExtraBold.ttf"

BACKGROUND = "#FFFFFF"
FOREST = "#183C30"
PENN_RED = "#990000"
PENN_BLUE = "#011F5B"

BIG = 2048  # drawn large, then shrunk, so the edges come out smooth


def quad(p0, p1, p2, steps=40):
    return [
        ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t**2 * p2[0],
         (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t**2 * p2[1])
        for t in (i / steps for i in range(steps + 1))
    ]


# the shield's outline on PennShield's 60 × 67 grid: M2 2 H58 V33 Q58 52 30 65 Q2 52 2 33 Z
OUTLINE = [(2, 2), (58, 2), (58, 33)] + quad((58, 33), (58, 52), (30, 65)) + quad((30, 65), (2, 52), (2, 33))


def shield(height):
    """The shield alone, on a clear background, `height` pixels tall."""
    s = height / 67
    w = round(60 * s)
    pts = lambda ps: [(x * s, y * s) for x, y in ps]

    inside = Image.new("RGBA", (w, height), "white")
    d = ImageDraw.Draw(inside)
    d.rectangle([0, 0, w, 20 * s], fill=PENN_RED)
    d.polygon(pts([(30, 23), (62, 55), (62, 71), (30, 39), (-2, 71), (-2, 55)]), fill=PENN_BLUE)
    for cx, cy in [(30, 31), (17, 45), (43, 45)]:
        r = 4.2 * s
        d.ellipse([cx * s - r, cy * s - r, cx * s + r, cy * s + r], fill="white")

    mask = Image.new("L", (w, height), 0)
    ImageDraw.Draw(mask).polygon(pts(OUTLINE), fill=255)
    out = Image.new("RGBA", (w, height), (0, 0, 0, 0))
    out.paste(inside, (0, 0), mask)
    # the navy outline, with round corners (the line runs past the start so the first corner joins up too)
    ImageDraw.Draw(out).line(pts(OUTLINE + OUTLINE[:2]), fill=PENN_BLUE, width=round(3 * s), joint="curve")
    return out


def icon(scale=1.0):
    """The square icon. scale < 1 leaves more room around it (Android crops "maskable" icons to a circle)."""
    img = Image.new("RGBA", (BIG, BIG), BACKGROUND)
    d = ImageDraw.Draw(img)

    sh = shield(round(BIG * 0.5 * scale))
    font = ImageFont.truetype(str(FONT), round(BIG * 0.155 * scale))
    word = "dormant"
    box = d.textbbox((0, 0), word, font=font)
    text_w, text_h = box[2] - box[0], box[3] - box[1]
    gap = BIG * 0.05 * scale

    # shield and word together, centered
    total = sh.height + gap + text_h
    top = (BIG - total) / 2
    sx = (BIG - sh.width) // 2
    img.paste(sh, (sx, round(top)), sh)
    d.text(((BIG - text_w) / 2 - box[0], top + sh.height + gap - box[1]), word, font=font, fill=FOREST)
    return img.convert("RGB")


def save(img, size, name):
    img.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    normal = icon()
    save(normal, 180, "apple-touch-icon.png")  # iPhone home screen
    save(normal, 192, "icon-192.png")
    save(normal, 512, "icon-512.png")
    save(icon(scale=0.78), 512, "icon-maskable-512.png")  # Android, which may crop it to a circle

    # browser tab: just the shield, centered on a clear square
    tab = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
    sh = shield(round(BIG * 0.94))
    tab.paste(sh, ((BIG - sh.width) // 2, (BIG - sh.height) // 2), sh)
    tab.resize((48, 48), Image.LANCZOS).save(ROOT / "assets/images/favicon.png", optimize=True)
    print("Saved icons to", OUT, "and the favicon")
