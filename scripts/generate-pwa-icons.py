#!/usr/bin/env python3
"""Generate MuseTube PWA icons (play-button mark on the app's dark background).

Run: python3 scripts/generate-pwa-icons.py
Outputs (under public/):
  icons/icon-192.png, icons/icon-512.png   (purpose: any)
  icons/maskable-512.png                   (purpose: maskable, full-bleed bg)
  apple-touch-icon.png                     (180x180)
"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "public")
BG = (15, 15, 15, 255)        # #0f0f0f — matches globals.css body background
RED = (255, 0, 51, 255)       # play-button red
WHITE = (255, 255, 255, 255)
SS = 4  # supersampling factor for smooth edges


def draw_mark(size: int, maskable: bool) -> Image.Image:
    s = size * SS
    img = Image.new("RGBA", (s, s), BG)
    d = ImageDraw.Draw(img)
    # Play button: rounded rectangle centred, sized to sit inside the
    # maskable safe zone (central 80% circle) when maskable=True.
    btn_w = s * (0.56 if maskable else 0.66)
    btn_h = btn_w * 0.72
    x0, y0 = (s - btn_w) / 2, (s - btn_h) / 2
    radius = btn_h * 0.28
    if not maskable:
        # Round the icon's own corners for the "any" variant.
        mask = Image.new("L", (s, s), 0)
        md = ImageDraw.Draw(mask)
        md.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.18, fill=255)
        img.putalpha(mask)
        d = ImageDraw.Draw(img)
    d.rounded_rectangle([x0, y0, x0 + btn_w, y0 + btn_h], radius=radius, fill=RED)
    # Play triangle
    tw, th = btn_w * 0.34, btn_h * 0.46
    cx, cy = s / 2 + tw * 0.06, s / 2
    d.polygon(
        [(cx - tw / 2, cy - th / 2), (cx - tw / 2, cy + th / 2), (cx + tw / 2, cy)],
        fill=WHITE,
    )
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    os.makedirs(os.path.join(OUT, "icons"), exist_ok=True)
    targets = [
        ("icons/icon-192.png", 192, False),
        ("icons/icon-512.png", 512, False),
        ("icons/maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, True),
    ]
    for rel, size, maskable in targets:
        path = os.path.join(OUT, rel)
        draw_mark(size, maskable).save(path)
        print("wrote", path)


if __name__ == "__main__":
    main()
