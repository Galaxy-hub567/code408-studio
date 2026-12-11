#!/usr/bin/env python3
"""Generate crisp multi-resolution Code408 Studio icon (assets/code408.ico & .png)."""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)


def draw_icon(size: int = 512) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    margin = int(size * 0.06)
    radius = int(size * 0.22)
    # Google Studio Cobalt Blue rounded square with subtle bottom depth
    draw.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=radius,
        fill=(26, 115, 232, 255),
    )
    # Subtle top-left highlight sheen
    draw.rounded_rectangle(
        [margin + 6, margin + 6, size - margin - 6, size - margin - 6],
        radius=max(4, radius - 6),
        outline=(255, 255, 255, 42),
        width=max(2, size // 128),
    )

    # Crisp geometric "408" label centered
    text = "408"
    font = None
    for candidate in (
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\consolab.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ):
        if Path(candidate).is_file():
            font = ImageFont.truetype(candidate, int(size * 0.39))
            break
    if font is None:
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = (size - tw) / 2 - bbox[0]
    ty = (size - th) / 2 - bbox[1] - size * 0.02
    draw.text((tx, ty), text, font=font, fill=(255, 255, 255, 255))

    # Minimal subtle bottom accent line ("Studio")
    bar_w = int(size * 0.34)
    bar_h = max(4, int(size * 0.032))
    bx = (size - bar_w) // 2
    by = int(size * 0.76)
    draw.rounded_rectangle([bx, by, bx + bar_w, by + bar_h], radius=bar_h // 2, fill=(255, 255, 255, 190))
    return img


def main() -> None:
    master = draw_icon(512)
    png_path = ASSETS_DIR / "code408.png"
    ico_path = ASSETS_DIR / "code408.ico"
    master.save(png_path, format="PNG")
    master.save(
        ico_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated {png_path} and {ico_path}")


if __name__ == "__main__":
    main()
