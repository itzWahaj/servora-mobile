"""Sync tenants/<slug> icon assets into android/app/src/main/res mipmaps."""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "android" / "app" / "src" / "main" / "res"

# Adaptive icon layer sizes (Android)
ADAPTIVE = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}
# Legacy launcher icon sizes
LEGACY = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}
SPLASH = {
    "drawable-mdpi": 200,
    "drawable-hdpi": 300,
    "drawable-xhdpi": 400,
    "drawable-xxhdpi": 600,
    "drawable-xxxhdpi": 800,
}


def resize(img: Image.Image, size: int) -> Image.Image:
    out = img.copy()
    out.thumbnail((size, size), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    x = (size - out.width) // 2
    y = (size - out.height) // 2
    canvas.paste(out, (x, y), out if out.mode == "RGBA" else None)
    return canvas


def main(slug: str) -> None:
    tenant = ROOT / "assets" / "tenants" / slug
    icon = Image.open(tenant / "icon.png").convert("RGBA")
    fg = Image.open(tenant / "android-icon-foreground.png").convert("RGBA")
    bg = Image.open(tenant / "android-icon-background.png").convert("RGBA")
    mono_path = tenant / "android-icon-monochrome.png"
    mono = Image.open(mono_path).convert("RGBA") if mono_path.exists() else fg
    for folder, size in ADAPTIVE.items():
        d = RES / folder
        d.mkdir(parents=True, exist_ok=True)
        resize(fg, size).save(d / "ic_launcher_foreground.webp", "WEBP", quality=90)
        resize(bg, size).convert("RGB").save(
            d / "ic_launcher_background.webp", "WEBP", quality=90
        )
        resize(mono, size).save(d / "ic_launcher_monochrome.webp", "WEBP", quality=90)

    for folder, size in LEGACY.items():
        d = RES / folder
        resize(icon, size).save(d / "ic_launcher.webp", "WEBP", quality=90)
        resize(icon, size).save(d / "ic_launcher_round.webp", "WEBP", quality=90)

    # Native Android 12+ splash icon must stay blank cream — never the
    # restaurant logo (that belongs to the JS AnimatedSplashOverlay).
    cream = (255, 252, 247)
    for folder, size in SPLASH.items():
        d = RES / folder
        if not d.exists():
            continue
        target = d / "splashscreen_logo.png"
        Image.new("RGB", (size, size), cream).save(target, "PNG", optimize=True)

    print(f"Synced Android mipmaps from tenants/{slug}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "foodies-lounge")
