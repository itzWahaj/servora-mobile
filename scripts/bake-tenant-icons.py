"""Bake launcher icons from tenants/<slug>/logo.jpg|png into icon assets.

Launcher tiles use the graphic mark (cropped tight, scaled large).
Full wordmark is kept for splash / favicon where there is more room.
"""
from __future__ import annotations

import colorsys
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
BG = (255, 252, 247, 255)  # #FFFCF7


def content_bbox(logo: Image.Image) -> tuple[int, int, int, int]:
    rgb = logo.convert("RGB")
    gray = ImageOps.grayscale(rgb)
    # Near-white / cream becomes empty.
    mask = gray.point(lambda p: 255 if p < 248 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return (0, 0, logo.width, logo.height)
    return bbox


def crop_content(logo: Image.Image) -> Image.Image:
    return logo.crop(content_bbox(logo))


def _row_color_counts(rgb: Image.Image) -> list[int]:
    w, h = rgb.size
    counts: list[int] = []
    px = rgb.load()
    for y in range(h):
        n = 0
        for x in range(w):
            r, g, b = px[x, y]
            _h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            # Strong color (emblem tiles), not brown wordmark text.
            if s > 0.25 and v > 0.25 and not (s < 0.55 and 0.02 < _h < 0.12):
                n += 1
        counts.append(n)
    return counts


def crop_launcher_mark(logo: Image.Image) -> Image.Image:
    """
    Prefer the top graphic (diamond / emblem) over the full wordmark.
    Wordmark text is unreadable at home-screen icon size.
    """
    rgb = logo.convert("RGB")
    counts = _row_color_counts(rgb)
    # First contiguous band of colorful rows = emblem.
    start = next((i for i, n in enumerate(counts) if n >= 8), None)
    if start is None:
        return crop_content(logo)

    end = start
    gap = 0
    for i in range(start, len(counts)):
        if counts[i] >= 6:
            end = i
            gap = 0
        else:
            gap += 1
            if gap >= 4 and (i - start) > 12:
                break

    # Horizontal bounds from colorful pixels in that band.
    px = rgb.load()
    xs: list[int] = []
    for y in range(start, end + 1):
        for x in range(rgb.width):
            r, g, b = px[x, y]
            _h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s > 0.25 and v > 0.25 and not (s < 0.55 and 0.02 < _h < 0.12):
                xs.append(x)
    if not xs:
        return crop_content(logo)

    left, right = min(xs), max(xs)
    top, bottom = start, end
    # Pad to a square so the diamond isn’t letterboxed.
    width = right - left + 1
    height = bottom - top + 1
    side = max(width, height)
    cx = (left + right) // 2
    cy = (top + bottom) // 2
    half = side // 2
    left = max(0, cx - half)
    top = max(0, cy - half)
    right = min(rgb.width, left + side)
    bottom = min(rgb.height, top + side)
    left = max(0, right - side)
    top = max(0, bottom - side)
    mark = logo.crop((left, top, right, bottom))
    return crop_content(mark) if mark.width > 8 else crop_content(logo)


def fit_on_canvas(
    source: Image.Image,
    size: int,
    scale: float = 0.88,
    *,
    transparent: bool = False,
) -> Image.Image:
    canvas = Image.new(
        "RGBA",
        (size, size),
        (0, 0, 0, 0) if transparent else BG,
    )
    img = source.convert("RGBA")
    max_side = max(1, int(size * scale))
    ratio = min(max_side / img.width, max_side / img.height)
    new_size = (
        max(1, int(img.width * ratio)),
        max(1, int(img.height * ratio)),
    )
    img = img.resize(new_size, Image.Resampling.LANCZOS)
    x = (size - img.width) // 2
    y = (size - img.height) // 2
    canvas.paste(img, (x, y), img)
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
    mark = crop_launcher_mark(logo)
    full = crop_content(logo)

    # Home-screen / adaptive: big mark, little padding.
    fit_on_canvas(mark, 1024, 0.94).convert("RGB").save(
        out_dir / "icon.png", "PNG", optimize=True
    )
    # Android adaptive safe zone is ~66%; keep mark inside it but large.
    fit_on_canvas(mark, 1024, 0.78, transparent=True).save(
        out_dir / "android-icon-foreground.png", "PNG", optimize=True
    )
    Image.new("RGB", (1024, 1024), BG[:3]).save(
        out_dir / "android-icon-background.png", "PNG", optimize=True
    )

    mono_src = fit_on_canvas(mark, 1024, 0.78, transparent=True)
    alpha = mono_src.split()[-1]
    mono = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    fill = Image.new("RGBA", (1024, 1024), (45, 30, 20, 255))
    mono.paste(fill, (0, 0), alpha)
    mono.save(out_dir / "android-icon-monochrome.png", "PNG", optimize=True)

    # Splash / favicon can keep the full brand lockup.
    fit_on_canvas(full, 512, 0.9).convert("RGB").save(
        out_dir / "favicon.png", "PNG", optimize=True
    )
    fit_on_canvas(full, 512, 0.82, transparent=True).save(
        out_dir / "splash-icon.png", "PNG", optimize=True
    )
    print(f"Baked icons for {slug} from {src.name} (mark {mark.size}, full {full.size})")


if __name__ == "__main__":
    bake(sys.argv[1] if len(sys.argv) > 1 else "foodies-lounge")
