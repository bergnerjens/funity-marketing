"""Composite the Wand test: post-it wall plate + Wilhelm point + Finn idle.

Reads drafts/folge-02/sprites/* and writes drafts/videos/folge-02_wand_sprite.mp4.
"""
import json
import math
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SPRITE = ROOT / "drafts/folge-02/sprites"
OUT = ROOT / "drafts/videos/folge-02_wand_3d.mp4"
FRAMES = ROOT / "drafts/folge-02/frames"
W, H = 1080, 1920
FPS = 12
SECONDS = 8


def load_meta(stem):
    meta_path = SPRITE / f"{stem}.json"
    atlas_path = SPRITE / f"{stem}.atlas.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    atlas = json.loads(atlas_path.read_text()) if atlas_path.exists() else {}
    return meta, atlas


def frame_boxes(meta, atlas, sheet):
    frames = atlas.get("frames") or atlas.get("frame")
    if isinstance(frames, dict):
        boxes = []
        for key in sorted(frames, key=lambda k: int("".join(ch for ch in k if ch.isdigit()) or 0)):
            f = frames[key]
            fr = f.get("frame", f)
            boxes.append((fr["x"], fr["y"], fr["w"] if "w" in fr else fr["width"], fr["h"] if "h" in fr else fr["height"]))
        if boxes:
            return boxes
    if isinstance(frames, list) and frames:
        boxes = []
        for f in frames:
            fr = f.get("frame", f)
            boxes.append((fr["x"], fr["y"], fr.get("w", fr.get("width")), fr.get("h", fr.get("height"))))
        return boxes
    fw = meta.get("frameWidth") or atlas.get("frameWidth") or atlas.get("cellW")
    fh = meta.get("frameHeight") or atlas.get("frameHeight") or atlas.get("cellH")
    count = meta.get("frameCount") or atlas.get("frameCount") or 25
    cols = meta.get("columns") or atlas.get("columns")
    if not fw or not fh:
        # square-ish grid guess
        cols = cols or math.ceil(math.sqrt(count))
        fw = sheet.width // cols
        rows = math.ceil(count / cols)
        fh = sheet.height // rows
    cols = cols or max(1, sheet.width // fw)
    boxes = []
    for i in range(count):
        x = (i % cols) * fw
        y = (i // cols) * fh
        boxes.append((x, y, fw, fh))
    return boxes


def trim(im):
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    alpha = im.getchannel("A")
    bbox = alpha.getbbox()
    if not bbox:
        return im
    return im.crop(bbox)


def load_frames(stem):
    sheet = Image.open(SPRITE / f"{stem}.png").convert("RGBA")
    meta, atlas = load_meta(stem)
    boxes = frame_boxes(meta, atlas, sheet)
    frames = []
    for x, y, w, h in boxes:
        frames.append(trim(sheet.crop((x, y, x + w, y + h))))
    if not frames:
        raise SystemExit(f"no frames in {stem}")
    return frames


def notes_onto(img, origin_x, origin_y, cols, rows, step_x, step_y, size=78):
    draw_base = img
    colors = [
        (245, 208, 66, 235),
        (255, 236, 140, 235),
        (186, 214, 158, 235),
        (244, 176, 148, 235),
        (168, 198, 214, 235),
    ]
    rng = 7

    def rnd():
        nonlocal rng
        rng = (rng * 1103515245 + 12345) & 0x7FFFFFFF
        return rng

    for row in range(rows):
        for col in range(cols):
            x = origin_x + col * step_x + (rnd() % 8) - 4
            y = origin_y + row * step_y + (rnd() % 8) - 4
            note = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            nd = ImageDraw.Draw(note)
            nd.rounded_rectangle((2, 2, size - 4, size - 4), radius=3, fill=colors[(row + col) % len(colors)])
            for k in range(3):
                y0 = 16 + k * 14
                nd.line((12, y0, 12 + 28 + (rnd() % 20), y0 + (rnd() % 4) - 1), fill=(90, 70, 40, 160), width=2)
            note = note.rotate((rnd() % 7) - 3, expand=True, resample=Image.BICUBIC)
            draw_base.alpha_composite(note, (x, y))


def office_plate():
    src = Image.open(ROOT / "videos/keyframes/3d/hauptteil_suche_otter_preview.png").convert("RGB")
    img = src.resize((W, H), Image.Resampling.LANCZOS).convert("RGBA")
    # Post-its sit on the wood panels, left of the lamp.
    notes_onto(img, 28, 250, 3, 5, 86, 100, size=76)
    return img


def wood_plate():
    img = Image.new("RGB", (W, H), (92, 58, 36))
    px = img.load()
    for y in range(H):
        for x in range(0, W, 3):
            stripe = 8 if ((x // 18) % 2 == 0) else -6
            shade = int(18 * math.sin(y / 90))
            r = max(0, min(255, 118 + stripe + shade))
            g = max(0, min(255, 74 + stripe // 2 + shade // 2))
            b = max(0, min(255, 42 + shade // 3))
            for dx in range(3):
                if x + dx < W:
                    px[x + dx, y] = (r, g, b)
    draw = ImageDraw.Draw(img, "RGBA")
    # warm lamp pool
    draw.ellipse((180, -80, 900, 520), fill=(255, 214, 140, 55))
    # AC vent
    draw.rounded_rectangle((760, 70, 1000, 150), radius=8, fill=(70, 74, 78, 255))
    for i in range(6):
        yy = 82 + i * 10
        draw.line((775, yy, 985, yy), fill=(40, 42, 46, 255), width=2)
    # post-its
    colors = [
        (245, 208, 66),
        (255, 236, 140),
        (186, 214, 158),
        (244, 176, 148),
        (168, 198, 214),
        (232, 196, 92),
    ]
    rng = 0
    def rnd():
        nonlocal rng
        rng = (rng * 1103515245 + 12345) & 0x7FFFFFFF
        return rng
    for row in range(7):
        for col in range(4):
            x = 560 + col * 118 + (rnd() % 10) - 5
            y = 200 + row * 130 + (rnd() % 12) - 4
            tilt = (rnd() % 7) - 3
            note = Image.new("RGBA", (108, 108), (0, 0, 0, 0))
            nd = ImageDraw.Draw(note)
            c = colors[(row + col) % len(colors)]
            nd.rounded_rectangle((4, 4, 100, 100), radius=4, fill=c + (255,))
            # scribble, not letters
            for k in range(4):
                y0 = 28 + k * 14
                nd.line((16, y0, 16 + 40 + (rnd() % 30), y0 + (rnd() % 5) - 2), fill=(90, 70, 40, 180), width=2)
            note = note.rotate(tilt, expand=True, resample=Image.BICUBIC)
            img.paste(note, (x, y), note)
    return img.convert("RGBA")


def paste_feet(base, sprite, height, foot_x, foot_y, flip=False):
    if flip:
        sprite = sprite.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    ratio = height / sprite.height
    size = (max(1, int(sprite.width * ratio)), height)
    sprite = sprite.resize(size, Image.Resampling.LANCZOS)
    x = int(foot_x - sprite.width / 2)
    y = int(foot_y - sprite.height)
    base.alpha_composite(sprite, (x, y))


def main():
    wilhelm = load_frames("wilhelm-3d")
    finn = load_frames("finn-3d")
    plate = office_plate()
    FRAMES.mkdir(parents=True, exist_ok=True)
    n = FPS * SECONDS
    for i in range(n):
        frame = plate.copy()
        f = finn[i % len(finn)]
        w = wilhelm[i % len(wilhelm)]
        # Flip so they face the wood wall on the left. Large enough to cover the figures already in the plate.
        paste_feet(frame, w, 1460, 560, 1900, flip=True)
        paste_feet(frame, f, 900, 920, 1880, flip=True)
        frame.convert("RGB").save(FRAMES / f"frame_{i:03d}.png")
        if i in (0, 12, n // 2):
            frame.convert("RGB").save(SPRITE / f"preview_{i:03d}.png")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y",
            "-framerate", str(FPS),
            "-i", str(FRAMES / "frame_%03d.png"),
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(OUT),
        ],
        check=True,
    )
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
