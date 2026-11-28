#!/usr/bin/env python3
"""
Builds the seamless 16-second 4:3 (1600x1200 @ 30fps) hero showreel for
my-portfolio-astro across all four visual projects:
  0.0s -  4.0s  Roda Beltindo Perkasa (studio monitor, subtle glide)
  4.0s -  8.0s  Kinetra Admin (live dashboard & price-history walkthrough)
  8.0s - 12.0s  Catalog Digitizer (live auto-detect & region annotation)
 12.0s - 16.0s  Nirwasita (twin OS window showcase, subtle glide -> seamless loop)

Outputs:
  public/videos/hero-showreel.mp4
  public/videos/hero-showreel.webm
  src/assets/images/hero-showreel-poster.png

Usage:
  python3 scripts/build-hero-showreel.py
"""

from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent

W, H = 1600, 1200
FPS = 30
SCENE_FRAMES = 120  # 4.0s per project
FADE_FRAMES = 15    # 0.5s smoothstep crossfade
TOTAL_FRAMES = SCENE_FRAMES * 4  # 480 frames = 16.0s exact loop

# Source OS window interior bounds inside existing 1600x1000 studio demo videos
SRC_WIN_X, SRC_WIN_Y = 105, 48
SRC_WIN_W, SRC_WIN_H = 1390, 904

# Target centered position inside 1600x1200 (4:3) studio canvas (native 1:1 pixels)
DST_WIN_X = (W - SRC_WIN_W) // 2  # 105
DST_WIN_Y = (H - SRC_WIN_H) // 2  # 148
CORNER_R = 11


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def ease_in_out_sine(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 0.5 - 0.5 * math.cos(math.pi * t)


def fit_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Scale and center-crop an image to fill (target_w, target_h) with zero distortion."""
    sw, sh = img.size
    target_ar = target_w / target_h
    src_ar = sw / sh
    if src_ar > target_ar:
        new_w = int(round(sh * target_ar))
        left = (sw - new_w) // 2
        img = img.crop((left, 0, left + new_w, sh))
    elif src_ar < target_ar:
        new_h = int(round(sw / target_ar))
        top = (sh - new_h) // 2
        img = img.crop((0, top, sw, top + new_h))
    return img


def render_zoom_frame(
    src: Image.Image,
    scale: float,
    pan_x: float = 0.0,
    pan_y: float = 0.0,
) -> np.ndarray:
    """
    Sub-pixel floating-point affine zoom from high-res source (matching 4:3 aspect)
    down to (W, H), avoiding integer-coordinate Ken Burns jitter.
    """
    sw, sh = src.size
    # Output pixel (x, y) maps to source pixel (a*x + c, e*y + f)
    sx = (sw / W) / scale
    sy = (sh / H) / scale
    cx = (sw - W * sx) * 0.5 + pan_x * sw
    cy = (sh - H * sy) * 0.5 + pan_y * sh
    out = src.transform(
        (W, H),
        Image.Transform.AFFINE,
        (sx, 0.0, cx, 0.0, sy, cy),
        resample=Image.Resampling.BICUBIC,
    )
    return np.asarray(out, dtype=np.uint8)


def build_studio_backdrop() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Creates the 1600x1200 warm matte-stone studio canvas matching hero-b-stone.png
    and nirwasita/showcase-os-window.png, plus an anti-aliased rounded-rect window
    alpha mask and subtle 1px border overlay.
    """
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = xx / W
    ny = yy / H

    # Base warm stone matching nirwasita/showcase-os-window.png (#d6d3cc)
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[..., 0] = 214.0
    base[..., 1] = 211.0
    base[..., 2] = 204.0

    # Soft studio top-left key light (+10)
    d1 = np.sqrt(((nx - 0.28) / 0.68) ** 2 + ((ny - 0.16) / 0.68) ** 2)
    glow1 = np.clip(1.0 - d1, 0.0, 1.0) ** 1.6
    base += glow1[..., None] * np.array([10.0, 10.0, 9.0], dtype=np.float32)

    # Subtle bottom-right studio falloff (-11)
    d2 = np.sqrt(((nx - 0.84) / 0.60) ** 2 + ((ny - 0.90) / 0.60) ** 2)
    glow2 = np.clip(1.0 - d2, 0.0, 1.0) ** 1.6
    base -= glow2[..., None] * np.array([11.0, 11.0, 11.0], dtype=np.float32)

    bg_img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")

    # Realistic 2-layer drop shadow under the OS window (matching render-digitizer-frame.mjs)
    for dy, blur, alpha in ((26, 26, 54), (8, 9, 28)):
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw = ImageDraw.Draw(sh)
        draw.rounded_rectangle(
            [
                DST_WIN_X,
                DST_WIN_Y + dy,
                DST_WIN_X + SRC_WIN_W - 1,
                DST_WIN_Y + dy + SRC_WIN_H - 1,
            ],
            radius=CORNER_R,
            fill=(0, 0, 0, alpha),
        )
        sh = sh.filter(ImageFilter.GaussianBlur(radius=blur))
        bg_img = Image.alpha_composite(bg_img, sh)

    bg_rgb = np.asarray(bg_img.convert("RGB"), dtype=np.float32)

    # 4x supersampled rounded-rectangle alpha mask for razor-sharp corners
    ss = 4
    mask_hi = Image.new("L", (SRC_WIN_W * ss, SRC_WIN_H * ss), 0)
    mdraw = ImageDraw.Draw(mask_hi)
    mdraw.rounded_rectangle(
        [0, 0, SRC_WIN_W * ss - 1, SRC_WIN_H * ss - 1],
        radius=CORNER_R * ss,
        fill=255,
    )
    mask = mask_hi.resize((SRC_WIN_W, SRC_WIN_H), resample=Image.Resampling.LANCZOS)
    mask_f = (np.asarray(mask, dtype=np.float32) / 255.0)[..., None]

    # Subtle 1px dark hairline stroke around the rounded window edge
    ring_hi = Image.new("L", (SRC_WIN_W * ss, SRC_WIN_H * ss), 0)
    rdraw = ImageDraw.Draw(ring_hi)
    rdraw.rounded_rectangle(
        [0, 0, SRC_WIN_W * ss - 1, SRC_WIN_H * ss - 1],
        radius=CORNER_R * ss,
        outline=255,
        width=ss,
    )
    ring = ring_hi.resize((SRC_WIN_W, SRC_WIN_H), resample=Image.Resampling.LANCZOS)
    ring_alpha = (np.asarray(ring, dtype=np.float32) / 255.0 * 0.10)[..., None]

    return bg_rgb, mask_f, ring_alpha


def load_video_clip(
    video_path: Path,
    start_sec: float,
    num_frames: int,
    bg_rgb: np.ndarray,
    mask_f: np.ndarray,
    ring_alpha: np.ndarray,
) -> list[np.ndarray]:
    """Extracts `num_frames` @ 30fps from a 1600x1000 demo video and composites onto 1600x1200 studio canvas."""
    cmd = [
        "ffmpeg",
        "-v", "error",
        "-ss", f"{start_sec:.3f}",
        "-i", str(video_path),
        "-vf", f"fps={FPS},crop={SRC_WIN_W}:{SRC_WIN_H}:{SRC_WIN_X}:{SRC_WIN_Y}",
        "-frames:v", str(num_frames),
        "-f", "rawvideo",
        "-pix_fmt", "rgb24",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    frame_bytes = SRC_WIN_W * SRC_WIN_H * 3
    got = len(raw) // frame_bytes
    if got < num_frames:
        raise RuntimeError(f"Expected {num_frames} frames from {video_path}, got {got}")

    bg_patch = bg_rgb[DST_WIN_Y : DST_WIN_Y + SRC_WIN_H, DST_WIN_X : DST_WIN_X + SRC_WIN_W]
    bg_u8 = np.clip(bg_rgb, 0, 255).astype(np.uint8)
    inv_mask = 1.0 - mask_f
    inv_ring = 1.0 - ring_alpha

    frames: list[np.ndarray] = []
    for i in range(num_frames):
        win = np.frombuffer(
            raw[i * frame_bytes : (i + 1) * frame_bytes], dtype=np.uint8
        ).reshape((SRC_WIN_H, SRC_WIN_W, 3)).astype(np.float32)
        blended = win * mask_f + bg_patch * inv_mask
        blended = blended * inv_ring  # 1px dark hairline border
        canvas = bg_u8.copy()
        canvas[DST_WIN_Y : DST_WIN_Y + SRC_WIN_H, DST_WIN_X : DST_WIN_X + SRC_WIN_W] = (
            np.clip(blended, 0, 255).astype(np.uint8)
        )
        frames.append(canvas)
    return frames


def load_still_clip(
    image_path: Path,
    num_frames: int,
    zoom_end: float = 1.032,
    pan_x_end: float = 0.0,
    pan_y_end: float = 0.0,
) -> list[np.ndarray]:
    """Generates a gentle, jitter-free eased glide clip from a high-res image."""
    src = fit_cover(Image.open(image_path).convert("RGB"), W, H)
    frames: list[np.ndarray] = []
    denom = max(1, num_frames - 1)
    for i in range(num_frames):
        p = ease_in_out_sine(i / denom)
        scale = 1.0 + (zoom_end - 1.0) * p
        frames.append(render_zoom_frame(src, scale, pan_x_end * p, pan_y_end * p))
    return frames


def blend(a: np.ndarray, b: np.ndarray, alpha: float) -> np.ndarray:
    a_f = a.astype(np.float32)
    b_f = b.astype(np.float32)
    out = a_f * (1.0 - alpha) + b_f * alpha
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def main() -> None:
    print("Building 1600x1200 matte-stone studio canvas...")
    bg_rgb, mask_f, ring_alpha = build_studio_backdrop()

    clip_len = SCENE_FRAMES + FADE_FRAMES  # 135 frames (4.5s) per scene

    print("Rendering Scene 1: Roda Beltindo Perkasa (hero-b-stone.png)...")
    # Scene 0 starts at exact scale=1.000 on frame 0 to match poster pixel-for-pixel.
    scene0 = load_still_clip(
        ROOT / "src/assets/images/rbp/hero-b-stone.png",
        num_frames=SCENE_FRAMES,  # 0..119 (fade out during 105..119)
        zoom_end=1.034,
        pan_x_end=-0.004,
        pan_y_end=-0.002,
    )

    poster_path = ROOT / "src/assets/images/hero-showreel-poster.png"
    Image.fromarray(scene0[0], mode="RGB").save(poster_path, format="PNG", optimize=True)
    print(f"Saved matching frame-0 poster -> {poster_path}")

    print("Rendering Scene 2: Kinetra Admin (kinetra-admin-demo.mp4 @ 0.6s..5.1s)...")
    scene1 = load_video_clip(
        ROOT / "public/videos/kinetra-admin-demo.mp4",
        start_sec=0.60,
        num_frames=clip_len,
        bg_rgb=bg_rgb,
        mask_f=mask_f,
        ring_alpha=ring_alpha,
    )

    print("Rendering Scene 3: Catalog Digitizer (catalog-digitizer-demo.mp4 @ 1.2s..5.7s)...")
    scene2 = load_video_clip(
        ROOT / "public/videos/catalog-digitizer-demo.mp4",
        start_sec=1.20,
        num_frames=clip_len,
        bg_rgb=bg_rgb,
        mask_f=mask_f,
        ring_alpha=ring_alpha,
    )

    print("Rendering Scene 4: Nirwasita (showcase-os-window.png)...")
    scene3 = load_still_clip(
        ROOT / "src/assets/images/nirwasita/showcase-os-window.png",
        num_frames=clip_len,
        zoom_end=1.034,
        pan_x_end=0.004,
        pan_y_end=-0.003,
    )

    # Assemble 480 frames (16.0s exact loop) with 0.5s smoothstep crossfades
    # and seamless wraparound back into scene0[0].
    timeline: list[np.ndarray] = []

    # Segment 0: frames 0..104 clean, 105..119 fade scene0 -> scene1[0..14]
    for i in range(SCENE_FRAMES - FADE_FRAMES):
        timeline.append(scene0[i])
    for k in range(FADE_FRAMES):
        alpha = smoothstep((k + 1) / (FADE_FRAMES + 1))
        timeline.append(blend(scene0[SCENE_FRAMES - FADE_FRAMES + k], scene1[k], alpha))

    # Segment 1: frames 120..224 clean (scene1[15..119]), 225..239 fade scene1[120..134] -> scene2[0..14]
    for i in range(FADE_FRAMES, SCENE_FRAMES):
        timeline.append(scene1[i])
    for k in range(FADE_FRAMES):
        alpha = smoothstep((k + 1) / (FADE_FRAMES + 1))
        timeline.append(blend(scene1[SCENE_FRAMES + k], scene2[k], alpha))

    # Segment 2: frames 240..344 clean (scene2[15..119]), 345..359 fade scene2[120..134] -> scene3[0..14]
    for i in range(FADE_FRAMES, SCENE_FRAMES):
        timeline.append(scene2[i])
    for k in range(FADE_FRAMES):
        alpha = smoothstep((k + 1) / (FADE_FRAMES + 1))
        timeline.append(blend(scene2[SCENE_FRAMES + k], scene3[k], alpha))

    # Segment 3: frames 360..464 clean (scene3[15..119]), 465..479 fade scene3[120..134] -> scene0[0]
    for i in range(FADE_FRAMES, SCENE_FRAMES):
        timeline.append(scene3[i])
    for k in range(FADE_FRAMES):
        alpha = smoothstep((k + 1) / (FADE_FRAMES + 1))
        timeline.append(blend(scene3[SCENE_FRAMES + k], scene0[0], alpha))

    assert len(timeline) == TOTAL_FRAMES, f"Expected {TOTAL_FRAMES}, got {len(timeline)}"

    mp4_out = ROOT / "public/videos/hero-showreel.mp4"
    webm_out = ROOT / "public/videos/hero-showreel.webm"

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        raw_path = tmp / "reel.rgb"
        with open(raw_path, "wb") as f:
            for frame in timeline:
                f.write(frame.tobytes())

        common_in = [
            "-y",
            "-v", "error",
            "-f", "rawvideo",
            "-pix_fmt", "rgb24",
            "-s", f"{W}x{H}",
            "-r", str(FPS),
            "-i", str(raw_path),
        ]

        print(f"Encoding H.264 MP4 -> {mp4_out}...")
        subprocess.run(
            [
                "ffmpeg",
                *common_in,
                "-an",
                "-c:v", "libx264",
                "-preset", "slow",
                "-crf", "23",
                "-profile:v", "high",
                "-level", "4.1",
                "-pix_fmt", "yuv420p",
                "-g", "60",
                "-movflags", "+faststart",
                str(mp4_out),
            ],
            check=True,
        )

        print(f"Encoding VP9 WebM (2-pass) -> {webm_out}...")
        passlog = str(tmp / "vp9pass")
        vp9_opts = [
            "-an",
            "-c:v", "libvpx-vp9",
            "-b:v", "0",
            "-crf", "33",
            "-row-mt", "1",
            "-tile-columns", "2",
            "-g", "60",
            "-pix_fmt", "yuv420p",
            "-passlogfile", passlog,
        ]
        subprocess.run(
            ["ffmpeg", *common_in, *vp9_opts, "-pass", "1", "-speed", "4", "-f", "null", "/dev/null"],
            check=True,
        )
        subprocess.run(
            ["ffmpeg", *common_in, *vp9_opts, "-pass", "2", "-speed", "2", str(webm_out)],
            check=True,
        )

    mp4_kb = mp4_out.stat().st_size / 1024
    webm_kb = webm_out.stat().st_size / 1024
    poster_kb = poster_path.stat().st_size / 1024
    print(f"Done! MP4={mp4_kb:.0f} KB | WebM={webm_kb:.0f} KB | Poster={poster_kb:.0f} KB")


if __name__ == "__main__":
    main()
