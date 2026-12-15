"""Bounded, in-memory Pillow rendering for Discord attachments."""

import asyncio
import io
import math
import random
from functools import lru_cache

from PIL import (
    Image,
    ImageChops,
    ImageDraw,
    ImageFilter,
    ImageFont,
    ImageOps,
    UnidentifiedImageError,
)

from settings import ROOT
from storage import level

GOLD = "#FFB703"
SIZE = (720, 240)
CENTER = (124, 120)
LIMIT = asyncio.Semaphore(2)


def font(size, bold=True):
    filename = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(str(ROOT / "static" / filename), size)


@lru_cache(maxsize=1)
def sky():
    img = Image.new("RGB", SIZE, "#0B090A")
    glow = Image.new("RGB", SIZE)
    draw = ImageDraw.Draw(glow)
    draw.ellipse((435, 146, 820, 376), fill="#3A0CA3")
    draw.ellipse((-25, -35, 267, 285), fill="#7a3406")
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(64)), 0.5)
    rng = random.Random(91)
    draw = ImageDraw.Draw(img)
    for _ in range(420):
        draw.point(
            (rng.randrange(720), rng.randrange(240)), rng.choice(["#897485", "#51495C", "#AD8050"])
        )
    draw.text((650, 18), "الكسوف", font=font(13, False), fill="#c8b8a4", anchor="rt")
    draw.ellipse((666, 17, 680, 31), outline=GOLD, width=2)
    return img


def portrait(raw):
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.width * source.height > 1024**2:
                raise ValueError
            avatar = ImageOps.fit(
                source.convert("RGBA"), (144, 144), method=Image.Resampling.LANCZOS
            )
            bg = Image.new("RGB", (144, 144), "#0B090A")
            bg.paste(avatar, mask=avatar.getchannel("A"))
            return bg
    except (OSError, ValueError, UnidentifiedImageError):
        return None


def label(draw, name, y):
    name = " ".join(name.split())[:64] or "Eclipse"
    face = font(36)
    while draw.textlength(name, font=face) > 426:
        name = name[:-2] + "…"
    draw.text((250, y), name, font=face, fill="#fff9ef", anchor="lm")


def render(kind, name="", avatar=b"", xp=0, rank=0, server=""):
    base = sky().copy()
    draw = ImageDraw.Draw(base)
    is_rank = kind in ("rank", "level")
    heading = {
        "welcome": "WELCOME",
        "rank": "MEMBER RANK",
        "level": "LEVEL UP",
        "panel": "ECLIPSE",
    }[kind]
    draw.text((252, 43), heading, font=font(15), fill=GOLD)
    label(draw, "Support desk" if kind == "panel" else name, 96 if is_rank else 111)
    if is_rank:
        lv = level(xp)
        current = xp - 100 * lv**2
        target = 100 * (2 * lv + 1)
        draw.text(
            (252, 134),
            f"Level {lv}    ·    Rank {('#' + str(rank)) if rank else '—'}",
            font=font(16),
            fill="#f4eadc",
        )
        draw.text(
            (674, 134),
            f"{current:,} / {target:,} XP",
            font=font(15, False),
            fill="#efcf99",
            anchor="ra",
        )
        draw.rounded_rectangle((252, 175, 674, 186), 6, fill="#3e3543")
    else:
        sub = "Choose a category to open a ticket" if kind == "panel" else server
        while draw.textlength(sub, font=font(18, False)) > 426:
            sub = sub[:-2] + "…"
        draw.text((252, 156), sub, font=font(18, False), fill="#e3d7ca")
    face = portrait(avatar) if avatar else None
    mask = Image.new("L", (432, 432))
    ImageDraw.Draw(mask).ellipse((0, 0, 431, 431), fill=255)
    mask = mask.resize((144, 144), Image.Resampling.LANCZOS)
    rng = random.Random(84)
    sparks = [(rng.random() * math.tau, rng.random(), rng.randint(1, 2)) for _ in range(49)]
    frames = []
    for i in range(32):
        t = i / 32
        pulse = (1 - math.cos(math.tau * t)) / 2
        tile = Image.new("RGB", (248, 240))
        r = 80 + 3 * pulse

        def bounds(radius):
            return (124 - radius, 120 - radius, 124 + radius, 120 + radius)

        ImageDraw.Draw(tile).ellipse(bounds(r), outline=(255, 115 + int(pulse * 70), 6), width=11)
        frame = base.copy()
        frame.paste(
            ImageChops.add(base.crop((0, 0, 248, 240)), tile.filter(ImageFilter.GaussianBlur(12))),
            (0, 0),
        )
        d = ImageDraw.Draw(frame)
        for angle, offset, size in sparks:
            phase = (offset + t) % 1
            distance = r + 36 * phase
            x, y = (
                124 + distance * math.cos(angle + t * math.tau),
                120 + distance * math.sin(angle + t * math.tau),
            )
            d.ellipse(
                (x, y, x + size, y + size),
                fill=(int(255 * (1 - phase)), int(171 * (1 - phase)), 43),
            )
        d.ellipse(bounds(r), fill="#100e12", outline=GOLD, width=3)
        d.arc(bounds(r), 360 * t, 360 * t + 64, fill="#fff5c8", width=3)
        if face:
            frame.paste(face, (52, 48), mask)
        elif kind == "panel":
            d.rounded_rectangle((86, 95, 162, 146), 9, outline=GOLD, width=4)
            for x in (86, 162):
                d.ellipse((x - 8, 112, x + 8, 128), fill="#100e12", outline=GOLD, width=3)
            for y in range(102, 140, 10):
                d.line((137, y, 137, y + 4), GOLD, 3)
        else:
            d.text(CENTER, name[:1].upper(), font=font(55), fill=GOLD, anchor="mm")
        if is_rank:
            # On level-up, show the completed bar before resetting to the new XP.
            progress = current / target
            if kind == "level":
                fill = (
                    1 - (1 - min(1, t / 0.4)) ** 3 if t < 0.5 else progress * min(1, (t - 0.5) * 4)
                )
            else:
                fill = progress * (1 - (1 - min(1, t * 1.65)) ** 3)
            width = round(422 * fill)
            if width:
                d.rounded_rectangle((252, 175, 252 + width, 186), min(width // 2, 6), fill=GOLD)
        if not frames:
            palette = frame.quantize(192)
            colors = palette.getpalette()
            palette.putpalette(colors[:576] + [255, 183, 3, 255, 245, 200] + [0] * 186)
        frames.append(frame.quantize(palette=palette, dither=Image.Dither.NONE))
    out = io.BytesIO()
    frames[0].save(
        out,
        "GIF",
        save_all=True,
        append_images=frames[1:],
        duration=60,
        loop=0,
        optimize=False,
        disposal=1,
    )
    if out.tell() >= 4_000_000:
        raise ValueError("Animation exceeded the attachment budget.")
    out.seek(0)
    return out


async def banner(*args, **kwargs):
    async with LIMIT:
        return await asyncio.to_thread(render, *args, **kwargs)
