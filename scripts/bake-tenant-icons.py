"""Bake launcher icons from tenants/<slug>/logo.jpg|png into icon assets."""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
BG = (255, 252, 247, 255)  # #FFFCF7


def fit_on_canvas(
    logo: Image.Image,
    size: int,
    scale: float = 0.72,
    *,
    transparent: bool = False,
) -> Image.Image:
    canvas = Image.new(
        "RGBA",
        (size, size),
        (0, 0, 0, 0) if transparent else BG,
    )
    rgb = logo.convert("RGB")
    gray = ImageOps.grayscale(rgb)
    mask = gray.point(lambda p: 255 if p < 245 else 0)
    bbox = mask.getbbox()
    cropped = logo.crop(bbox) if bbox else logo
    max_side = int(size * scale)
    cropped = cropped.copy()
    # Scale up or down so the mark fills the target (thumbnail only shrinks).
    ratio = min(max_side / cropped.width, max_side / cropped.height)
    new_size = (
        max(1, int(cropped.width * ratio)),
        max(1, int(cropped.height * ratio)),
    )
    cropped = cropped.resize(new_size, Image.Resampling.LANCZOS)
    x = (size - cropped.width) // 2
    y = (size - cropped.height) // 2
    canvas.paste(cropped, (x, y), cropped)
    return canvas


def bake(slug: str) -> None:
    out_dir = ROOT / "assets" / "tenants" / slug
    src = None
    for name in ("logo.png", "logo.jpg", "logo.jpeg", "logo.webp"):
        candidate = out_dir / name
        if candidate.exists():
            src = candidate
            break
    if src is None:
        raise SystemExit(f"No logo found in {out_dir}")

    logo = Image.open(src).convert("RGBA")

    fit_on_canvas(logo, 1024, 0.78).convert("RGB").save(
        out_dir / "icon.png", "PNG", optimize=True
    )
    fit_on_canvas(logo, 1024, 0.62, transparent=True).save(
        out_dir / "android-icon-foreground.png", "PNG", optimize=True
    )
    Image.new("RGB", (1024, 1024), BG[:3]).save(
        out_dir / "android-icon-background.png", "PNG", optimize=True
    )

    mono_src = fit_on_canvas(logo, 1024, 0.62, transparent=True)
    alpha = mono_src.split()[-1]
    mono = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    fill = Image.new("RGBA", (1024, 1024), (45, 30, 20, 255))
    mono.paste(fill, (0, 0), alpha)
    mono.save(out_dir / "android-icon-monochrome.png", "PNG", optimize=True)

    fit_on_canvas(logo, 512, 0.85).convert("RGB").save(
        out_dir / "favicon.png", "PNG", optimize=True
    )
    fit_on_canvas(logo, 512, 0.7, transparent=True).save(
        out_dir / "splash-icon.png", "PNG", optimize=True
    )
    print(f"Baked icons for {slug} from {src.name}")


if __name__ == "__main__":
    bake(sys.argv[1] if len(sys.argv) > 1 else "foodies-lounge")
