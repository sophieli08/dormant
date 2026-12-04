"""Makes the app's small icon font: Ionicons with only the icons dormant uses.

The full Ionicons font is 390 KB, and the browser downloads it before the first icon can show.
This keeps only the icons named in src/ (about 20 KB):

  assets/fonts/ionicons-dormant.ttf     the font
  src/constants/ioniconsGlyphs.json     icon name -> character, for those icons only

src/components/Ionicons.tsx uses both. Because the glyph list only has the icons in use, a new
icon name that isn't in it is a TypeScript error (npx tsc --noEmit): run this again after using
a new icon.

    python3 scripts/make_icon_font.py

Needs fontTools (pip install fonttools).
"""

import json
import re
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
FULL_FONT = ROOT / "node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf"
FULL_GLYPHS = ROOT / "node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json"
OUT_FONT = ROOT / "assets/fonts/ionicons-dormant.ttf"
OUT_GLYPHS = ROOT / "src/constants/ioniconsGlyphs.json"

# Icons the code picks at runtime from data rather than naming in quotes. None today; add any here.
ALWAYS = set()


def used_names(glyphs: dict) -> set:
    """Every quoted string in src/ that is an Ionicons name (a few extra words like "close" are fine)."""
    names = set(ALWAYS)
    for path in (ROOT / "src").rglob("*.ts*"):
        if path.name == OUT_GLYPHS.name:
            continue
        for match in re.findall(r"""['"`]([a-z0-9-]+)['"`]""", path.read_text()):
            if match in glyphs:
                names.add(match)
    return names


def main():
    glyphs = json.loads(FULL_GLYPHS.read_text())
    names = sorted(used_names(glyphs))

    OUT_FONT.parent.mkdir(parents=True, exist_ok=True)
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = ["*"]
    options.notdef_outline = True
    font = subset.load_font(str(FULL_FONT), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[glyphs[n] for n in names])
    subsetter.subset(font)
    subset.save_font(font, str(OUT_FONT), options)

    OUT_GLYPHS.write_text(json.dumps({n: glyphs[n] for n in names}, indent=2) + "\n")
    print(f"{len(names)} icons, {OUT_FONT.stat().st_size // 1024} KB (full font: {FULL_FONT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
