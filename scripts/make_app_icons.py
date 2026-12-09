"""Draws the iOS app's icon and splash screen, from the same house as the website's icons
(scripts/make_web_icons.py, which follows src/components/DormantMark.tsx).
  assets/images/icon.png          the App Store / home screen icon: 1024 x 1024, no transparency
                                  (Apple rejects one with an alpha channel; iOS rounds the corners itself)
  assets/images/splash.png        the launch screen's house, light mode (colors of the website's loading
                                  screen, public/index.html #boot)
  assets/images/splash-dark.png   dark mode: a light house, as on the website's dark loading screen
The splash backgrounds are set in app.json (expo-splash-screen), the same as #boot's.
Run from the project folder:  python3 scripts/make_app_icons.py
"""
from pathlib import Path

from PIL import Image

import make_web_icons as web

OUT = Path(__file__).resolve().parent.parent / "assets" / "images"


def splash(ink, win, moon):
    web.FOREST, web.SAGE, web.WHITE = ink, win, moon
    return web.tab_icon().resize((600, 600), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    # same as the home screen icon on the website (apple-touch-icon.png), at App Store size
    web.icon(0.58).resize((1024, 1024), Image.LANCZOS).convert("RGB").save(OUT / "icon.png", optimize=True)
    splash("#183C30", "#536F40", "#FFFFFF").save(OUT / "splash.png", optimize=True)
    splash("#E8EDE6", "#9DBB80", "#0F1A16").save(OUT / "splash-dark.png", optimize=True)
    print("Saved the app icon and splash images to", OUT)
