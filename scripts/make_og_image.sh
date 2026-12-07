#!/bin/sh
# Renders the link preview image, public/og.png (1200 × 630), from scripts/og/og-image.html.
# Needs Google Chrome. Run from the project folder:  sh scripts/make_og_image.sh
set -e
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --allow-file-access-from-files --window-size=1200,630 \
  --screenshot="$(pwd)/public/og.png" "file://$(pwd)/scripts/og/og-image.html" 2>/dev/null
echo "Saved public/og.png"
