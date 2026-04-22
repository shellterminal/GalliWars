#!/usr/bin/env python3
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent
MOVE_GEMINI_SOURCE = ROOT / "reeana-gemini-move-card-8.png"
MOVE_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-17walk-card.png"
MOVE_LOWERHAND_SOURCE = ROOT / "reeana-pixellab-lowerhand-card.png"
ATTACK_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-charge-card.png"
CHARGE_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-chargeup-card.png"
SPECIAL_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-special-card.png"
FELL_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-hurt-card.png"
DEATH_PIXELLAB_SOURCE = ROOT / "reeana-pixellab-death-card.png"

CELL_W = 192
CELL_H = 256
BASELINE_Y = 248
CELL_CENTER_X = CELL_W // 2
UPRIGHT_SCALE = 0.56


@dataclass(frozen=True)
class Pose:
    name: str
    image: Image.Image


def build_foreground_rgba(image: Image.Image) -> Image.Image:
    rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
    channel_min = rgb.min(axis=2)
    channel_max = rgb.max(axis=2)
    spread = channel_max - channel_min
    background = (channel_min >= 232) & (spread <= 28)

    rgba = np.zeros((rgb.shape[0], rgb.shape[1], 4), dtype=np.uint8)
    rgba[..., :3] = rgb
    rgba[..., 3] = np.where(background, 0, 255)
    return Image.fromarray(rgba, "RGBA")


def alpha_bbox(image: Image.Image) -> tuple[int, int, int, int]:
    alpha = np.asarray(image.getchannel("A"))
    ys, xs = np.nonzero(alpha > 0)
    if xs.size == 0:
        return (0, 0, image.width, image.height)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def crop_to_alpha(image: Image.Image, padding: int = 0) -> Image.Image:
    x0, y0, x1, y1 = alpha_bbox(image)
    x0 = max(0, x0 - padding)
    y0 = max(0, y0 - padding)
    x1 = min(image.width, x1 + padding)
    y1 = min(image.height, y1 + padding)
    return image.crop((x0, y0, x1, y1))


def strip_floor_line(image: Image.Image) -> Image.Image:
    rgba = np.asarray(image, dtype=np.uint8).copy()
    alpha = rgba[..., 3] > 0
    rgb = rgba[..., :3]
    channel_min = rgb.min(axis=2)
    channel_max = rgb.max(axis=2)
    spread = channel_max - channel_min

    start_y = max(0, image.height - max(18, image.height // 18))
    for y in range(start_y, image.height):
        mask = alpha[y] & (spread[y] <= 26) & (channel_max[y] >= 150)
        if not mask.any():
            continue
        xs = np.nonzero(mask)[0]
        run_start = xs[0]
        previous = xs[0]
        for x in xs[1:]:
            if x == previous + 1:
                previous = x
                continue
            if previous - run_start + 1 >= 7:
                rgba[y, run_start : previous + 1] = (0, 0, 0, 0)
            run_start = previous = x
        if previous - run_start + 1 >= 7:
            rgba[y, run_start : previous + 1] = (0, 0, 0, 0)

    return crop_to_alpha(Image.fromarray(rgba, "RGBA"))


def find_pose_components(image: Image.Image) -> list[tuple[tuple[int, int, int, int], Image.Image]]:
    rgba = np.asarray(image, dtype=np.uint8)
    alpha = rgba[..., 3] > 0
    height, width = alpha.shape
    seen = np.zeros_like(alpha, dtype=bool)
    components: list[tuple[tuple[int, int, int, int], Image.Image]] = []

    for y in range(height):
        for x in range(width):
            if not alpha[y, x] or seen[y, x]:
                continue

            stack = [(x, y)]
            seen[y, x] = True
            points: list[tuple[int, int]] = []
            x0 = x1 = x
            y0 = y1 = y

            while stack:
                cx, cy = stack.pop()
                points.append((cx, cy))
                if cx < x0:
                    x0 = cx
                if cx > x1:
                    x1 = cx
                if cy < y0:
                    y0 = cy
                if cy > y1:
                    y1 = cy

                for nx, ny in (
                    (cx + 1, cy),
                    (cx - 1, cy),
                    (cx, cy + 1),
                    (cx, cy - 1),
                ):
                    if (
                        0 <= nx < width
                        and 0 <= ny < height
                        and alpha[ny, nx]
                        and not seen[ny, nx]
                    ):
                        seen[ny, nx] = True
                        stack.append((nx, ny))

            area = len(points)
            if area >= 8000:
                local = np.zeros((y1 - y0 + 1, x1 - x0 + 1, 4), dtype=np.uint8)
                coords = np.asarray(points, dtype=np.int32)
                local[coords[:, 1] - y0, coords[:, 0] - x0] = rgba[coords[:, 1], coords[:, 0]]
                components.append(((x0, y0, x1 + 1, y1 + 1), Image.fromarray(local, "RGBA")))

    components.sort(key=lambda item: item[0][0])
    return components


def extract_poses(source: Image.Image) -> dict[str, Pose]:
    components = find_pose_components(source)
    # Ignore the first left-edge partial crop and keep the clean side-view set.
    usable = [component for component in components if component[0][0] > 0]
    if len(usable) < 6:
        raise RuntimeError(f"Expected at least 6 usable poses, found {len(usable)}")

    names = ["walk_a", "walk_b", "walk_c", "walk_d", "cast", "down"]
    poses: dict[str, Pose] = {}
    for name, (_, component_image) in zip(names, usable[:6]):
        sprite = crop_to_alpha(component_image, padding=4)
        if name != "down":
            sprite = strip_floor_line(sprite)
        poses[name] = Pose(name, sprite)
    return poses


def remove_small_islands(image: Image.Image, min_area: int = 48) -> Image.Image:
    rgba = np.asarray(image, dtype=np.uint8)
    alpha = rgba[..., 3] > 0
    height, width = alpha.shape
    seen = np.zeros_like(alpha, dtype=bool)
    cleaned = rgba.copy()

    for y in range(height):
        for x in range(width):
            if not alpha[y, x] or seen[y, x]:
                continue
            stack = [(x, y)]
            seen[y, x] = True
            coords: list[tuple[int, int]] = []
            while stack:
                cx, cy = stack.pop()
                coords.append((cx, cy))
                for nx, ny in (
                    (cx + 1, cy),
                    (cx - 1, cy),
                    (cx, cy + 1),
                    (cx, cy - 1),
                ):
                    if (
                        0 <= nx < width
                        and 0 <= ny < height
                        and alpha[ny, nx]
                        and not seen[ny, nx]
                    ):
                        seen[ny, nx] = True
                        stack.append((nx, ny))
            if len(coords) < min_area:
                for cx, cy in coords:
                    cleaned[cy, cx] = (0, 0, 0, 0)

    return Image.fromarray(cleaned, "RGBA")


def largest_component_mask(mask: np.ndarray) -> np.ndarray:
    height, width = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    largest_area = 0
    largest_coords: np.ndarray | None = None

    for y in range(height):
        for x in range(width):
            if not mask[y, x] or seen[y, x]:
                continue

            stack = [(x, y)]
            seen[y, x] = True
            coords: list[tuple[int, int]] = []

            while stack:
                cx, cy = stack.pop()
                coords.append((cx, cy))
                for nx, ny in (
                    (cx + 1, cy),
                    (cx - 1, cy),
                    (cx, cy + 1),
                    (cx, cy - 1),
                ):
                    if (
                        0 <= nx < width
                        and 0 <= ny < height
                        and mask[ny, nx]
                        and not seen[ny, nx]
                    ):
                        seen[ny, nx] = True
                        stack.append((nx, ny))

            if len(coords) > largest_area:
                largest_area = len(coords)
                largest_coords = np.asarray(coords, dtype=np.int32)

    largest = np.zeros_like(mask, dtype=bool)
    if largest_coords is not None:
        largest[largest_coords[:, 1], largest_coords[:, 0]] = True
    return largest


def foot_center_x(image: Image.Image) -> float:
    alpha = np.asarray(image.getchannel("A")) > 0
    if not alpha.any():
        return image.width / 2
    sample_start = max(0, image.height - max(24, image.height // 8))
    band = alpha[sample_start:, :]
    xs = np.nonzero(band.any(axis=0))[0]
    if xs.size == 0:
        xs = np.nonzero(alpha.any(axis=0))[0]
    return float(xs.mean()) if xs.size else image.width / 2


def scale_image(image: Image.Image, scale: float) -> Image.Image:
    width = max(1, int(round(image.width * scale)))
    height = max(1, int(round(image.height * scale)))
    return image.resize((width, height), resample=Image.Resampling.LANCZOS)


def pack_upright_frame(
    sprite: Image.Image,
    *,
    x_adjust: int = 0,
    y_adjust: int = 0,
    scale: float = UPRIGHT_SCALE,
) -> Image.Image:
    frame = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    scaled = scale_image(sprite, scale)
    alpha = np.asarray(scaled.getchannel("A")) > 0
    ys, xs = np.nonzero(alpha)
    if xs.size == 0:
        return frame

    sprite_foot_x = foot_center_x(scaled)
    left = int(round(CELL_CENTER_X - sprite_foot_x + x_adjust))
    top = int(round(BASELINE_Y - (ys.max() + 1) + y_adjust))
    frame.alpha_composite(scaled, (left, top))
    return remove_small_islands(frame)


def pack_ground_frame(
    sprite: Image.Image,
    *,
    x_adjust: int = 0,
    y_adjust: int = 0,
    scale: float = UPRIGHT_SCALE,
) -> Image.Image:
    frame = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    scaled = scale_image(sprite, scale)
    alpha = np.asarray(scaled.getchannel("A")) > 0
    ys, xs = np.nonzero(alpha)
    if xs.size == 0:
        return frame

    left = int(round(CELL_CENTER_X - scaled.width / 2 + x_adjust))
    top = int(round(BASELINE_Y - (ys.max() + 1) + y_adjust))
    frame.alpha_composite(scaled, (left, top))
    return remove_small_islands(frame)


def ratio_box(
    frame: Image.Image,
    *,
    left_ratio: float,
    top_ratio: float,
    right_ratio: float,
    bottom_ratio: float,
) -> tuple[int, int, int, int]:
    bbox = frame.getchannel("A").getbbox()
    if not bbox:
        return (0, 0, frame.width, frame.height)

    x0, y0, x1, y1 = bbox
    width = x1 - x0
    height = y1 - y0
    left = x0 + int(round(width * left_ratio))
    top = y0 + int(round(height * top_ratio))
    right = x0 + int(round(width * right_ratio))
    bottom = y0 + int(round(height * bottom_ratio))
    return (
        max(0, left),
        max(0, top),
        min(frame.width, max(left + 1, right)),
        min(frame.height, max(top + 1, bottom)),
    )


def shift_region(
    frame: Image.Image,
    box: tuple[int, int, int, int],
    *,
    dx: int = 0,
    dy: int = 0,
    rotate_degrees: float = 0,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    clear_source: bool = True,
) -> Image.Image:
    x0, y0, x1, y1 = box
    region = frame.crop(box)
    if not region.getchannel("A").getbbox():
        return frame

    out = frame.copy()
    if clear_source:
        out_rgba = np.asarray(out, dtype=np.uint8).copy()
        region_alpha = np.asarray(region.getchannel("A")) > 0
        sub = out_rgba[y0:y1, x0:x1]
        sub[region_alpha] = (0, 0, 0, 0)
        out = Image.fromarray(out_rgba, "RGBA")

    if scale_x != 1.0 or scale_y != 1.0:
        region = region.resize(
            (
                max(1, int(round(region.width * scale_x))),
                max(1, int(round(region.height * scale_y))),
            ),
            resample=Image.Resampling.BICUBIC,
        )
    if rotate_degrees:
        region = region.rotate(
            rotate_degrees,
            resample=Image.Resampling.BICUBIC,
            expand=True,
        )

    paste_x = x0 + dx - max(0, (region.width - (x1 - x0)) // 2)
    paste_y = y0 + dy - max(0, (region.height - (y1 - y0)) // 2)
    out.alpha_composite(region, (paste_x, paste_y))
    return remove_small_islands(out)


def shift_top(frame: Image.Image, dy: int) -> Image.Image:
    bbox = frame.getchannel("A").getbbox()
    if not bbox:
        return frame
    _, y0, _, y1 = bbox
    split_y = y0 + int((y1 - y0) * 0.46)
    top_box = (0, 0, frame.width, split_y)
    return shift_region(frame, top_box, dy=dy)


def author_walk_frame(
    frame: Image.Image,
    *,
    top_dy: int = 0,
    front_leg: dict | None = None,
    rear_leg: dict | None = None,
    hem: dict | None = None,
) -> Image.Image:
    out = frame
    if top_dy:
        out = shift_top(out, top_dy)
    if hem:
        out = shift_region(
            out,
            ratio_box(out, **hem["box"]),
            dx=hem.get("dx", 0),
            dy=hem.get("dy", 0),
            rotate_degrees=hem.get("rotate", 0),
            scale_x=hem.get("scale_x", 1.0),
            scale_y=hem.get("scale_y", 1.0),
            clear_source=hem.get("clear_source", True),
        )
    if front_leg:
        out = shift_region(
            out,
            ratio_box(out, **front_leg["box"]),
            dx=front_leg.get("dx", 0),
            dy=front_leg.get("dy", 0),
            rotate_degrees=front_leg.get("rotate", 0),
            scale_x=front_leg.get("scale_x", 1.0),
            scale_y=front_leg.get("scale_y", 1.0),
            clear_source=front_leg.get("clear_source", True),
        )
    if rear_leg:
        out = shift_region(
            out,
            ratio_box(out, **rear_leg["box"]),
            dx=rear_leg.get("dx", 0),
            dy=rear_leg.get("dy", 0),
            rotate_degrees=rear_leg.get("rotate", 0),
            scale_x=rear_leg.get("scale_x", 1.0),
            scale_y=rear_leg.get("scale_y", 1.0),
            clear_source=rear_leg.get("clear_source", True),
        )
    return remove_small_islands(out, min_area=150)


def transformed(
    sprite: Image.Image,
    *,
    rotate_degrees: float = 0,
    translate_x: int = 0,
    translate_y: int = 0,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
) -> Image.Image:
    scaled = sprite.resize(
        (
            max(1, int(round(sprite.width * scale_x))),
            max(1, int(round(sprite.height * scale_y))),
        ),
        resample=Image.Resampling.BICUBIC,
    )
    if rotate_degrees:
        scaled = scaled.rotate(
            rotate_degrees,
            resample=Image.Resampling.BICUBIC,
            expand=True,
        )

    canvas = Image.new(
        "RGBA",
        (scaled.width + 96, scaled.height + 96),
        (0, 0, 0, 0),
    )
    paste_x = (canvas.width - scaled.width) // 2 + translate_x
    paste_y = (canvas.height - scaled.height) // 2 + translate_y
    canvas.alpha_composite(scaled, (paste_x, paste_y))
    return crop_to_alpha(canvas, padding=2)


def build_strip(frames: list[Image.Image]) -> Image.Image:
    sheet = Image.new("RGBA", (CELL_W * len(frames), CELL_H), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sheet.alpha_composite(frame, (index * CELL_W, 0))
    return sheet


def save_single_frames(prefix: str, frames: list[Image.Image]) -> None:
    for existing in ROOT.glob(f"{prefix}-frame-*.png"):
        existing.unlink()
    for index, frame in enumerate(frames, start=1):
        frame.save(ROOT / f"{prefix}-frame-{index}.png")


def save_labeled_review(
    frames: list[Image.Image],
    labels: list[str],
    output_name: str,
    *,
    scale: int = 3,
) -> None:
    margin = 20
    label_h = 34
    width = margin + len(frames) * (frames[0].width * scale + margin)
    height = margin * 2 + frames[0].height * scale + label_h
    sheet = Image.new("RGBA", (width, height), (18, 18, 22, 255))
    for index, (frame, label) in enumerate(zip(frames, labels)):
        enlarged = frame.resize(
            (frame.width * scale, frame.height * scale),
            resample=Image.Resampling.NEAREST,
        )
        x = margin + index * (frame.width * scale + margin)
        y = margin
        sheet.alpha_composite(enlarged, (x, y))
        ImageDraw.Draw(sheet).text(
            (x, y + frame.height * scale + 8),
            label,
            fill=(235, 235, 240, 255),
        )
    sheet.save(ROOT / output_name)


def save_mirrored_review(
    frames: list[Image.Image],
    labels: list[str],
    output_name: str,
    *,
    scale: int = 3,
) -> None:
    mirrored = [frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in frames]
    save_labeled_review(mirrored, labels, output_name, scale=scale)


def extract_baked_background_frame(
    image: Image.Image,
    box: tuple[int, int, int, int],
    *,
    padding: int = 6,
) -> Image.Image:
    crop = image.crop(box).convert("RGBA")
    rgba = np.asarray(crop, dtype=np.uint8).copy()
    rgb = rgba[..., :3].astype(np.int16)
    spread = rgb.max(axis=2) - rgb.min(axis=2)
    low = rgb.min(axis=2)
    # Gemini baked a light checkerboard and frame numbers into this card.
    # The safest import path is to classify those bright neutral tones as
    # background, then keep only the largest remaining connected component.
    backgroundish = (spread <= 18) & (low >= 160)
    foreground = largest_component_mask(~backgroundish)

    isolated = np.zeros_like(rgba)
    isolated[foreground] = rgba[foreground]
    extracted = Image.fromarray(isolated, "RGBA")
    return crop_to_alpha(remove_small_islands(extracted, min_area=16), padding=padding)


def extract_gemini_move_frames() -> list[Image.Image]:
    source = Image.open(MOVE_GEMINI_SOURCE).convert("RGBA")
    # Use the numbered 1-8 walk sequence from the new Gemini side-walk sheet.
    boxes = [
        (20, 35, 278, 433),
        (299, 35, 518, 453),
        (559, 35, 777, 453),
        (40, 438, 263, 831),
        (299, 453, 538, 831),
        (559, 438, 777, 851),
        (298, 852, 498, 1209),
        (538, 851, 763, 1209),
    ]
    frames = []
    for box in boxes:
        sprite = extract_baked_background_frame(source, box, padding=6)
        frames.append(pack_upright_frame(sprite, scale=0.61))
    return frames


def extract_pixellab_frames(
    source_path: Path,
    *,
    x_adjust: int = -4,
    scale: float = 2.05,
    expected_count: int = 17,
) -> list[Image.Image]:
    source = Image.open(source_path).convert("RGBA")
    cell_size = 128
    frames: list[Image.Image] = []

    for row in range(source.height // cell_size):
        for col in range(source.width // cell_size):
            tile = source.crop(
                (
                    col * cell_size,
                    row * cell_size,
                    (col + 1) * cell_size,
                    (row + 1) * cell_size,
                )
            )
            if not tile.getchannel("A").getbbox():
                continue
            sprite = crop_to_alpha(tile, padding=2)
            frames.append(pack_upright_frame(sprite, x_adjust=x_adjust, scale=scale))

    if len(frames) != expected_count:
        raise RuntimeError(
            f"Expected {expected_count} Pixellab frames from {source_path.name}, found {len(frames)}"
        )
    return frames


def write_outputs() -> None:
    raised_walk_frames = extract_pixellab_frames(MOVE_PIXELLAB_SOURCE)
    lowered_walk_frames = extract_pixellab_frames(MOVE_LOWERHAND_SOURCE)
    attack_frames = extract_pixellab_frames(
        ATTACK_PIXELLAB_SOURCE,
        x_adjust=14,
        scale=1.95,
    )
    charge_frames = extract_pixellab_frames(
        CHARGE_PIXELLAB_SOURCE,
        x_adjust=4,
        scale=1.95,
    )
    special_frames = extract_pixellab_frames(
        SPECIAL_PIXELLAB_SOURCE,
        x_adjust=8,
        scale=1.95,
    )
    hurt_source_frames = extract_pixellab_frames(
        FELL_PIXELLAB_SOURCE,
        x_adjust=2,
        scale=1.88,
    )
    death_frames = extract_pixellab_frames(
        DEATH_PIXELLAB_SOURCE,
        x_adjust=2,
        scale=1.88,
    )
    hurt_frames = hurt_source_frames[:10]
    fell_frames = hurt_source_frames

    idle_frames = [
        lowered_walk_frames[7],
        lowered_walk_frames[8],
    ]
    # Regular locomotion should keep her hands down at her sides.
    move_cycle = lowered_walk_frames[7:17]
    # This source reads better as a forward-only locomotion cycle.
    # Repeat the authored pass instead of reversing it, which can look like
    # Reeana is briefly walking backward.
    move_frames = move_cycle + move_cycle
    # Entrance is a short flourish: arrive with the hand already up,
    # then lower it into the normal walk cycle.
    entrance_frames = raised_walk_frames[12:17] + lowered_walk_frames[0:8]
    outputs = {
        "reeana-idle.png": build_strip(idle_frames),
        "reeana-entrance.png": build_strip(entrance_frames),
        "reeana-move.png": build_strip(move_frames),
        "reeana-attack.png": build_strip(attack_frames),
        "reeana-charge.png": build_strip(charge_frames),
        "reeana-special.png": build_strip(special_frames),
        "reeana-hurt.png": build_strip(hurt_frames),
        "reeana-fell.png": build_strip(fell_frames),
        "reeana-death.png": build_strip(death_frames),
    }

    for filename, image in outputs.items():
        image.save(ROOT / filename)

    save_single_frames("reeana-idle", idle_frames)
    save_single_frames("reeana-entrance", entrance_frames)
    save_single_frames("reeana-move", move_frames)
    save_single_frames("reeana-attack", attack_frames)
    save_single_frames("reeana-charge", charge_frames)
    save_single_frames("reeana-special", special_frames)
    save_single_frames("reeana-hurt", hurt_frames)
    save_single_frames("reeana-fell", fell_frames)
    save_single_frames("reeana-death", death_frames)
    save_labeled_review(
        idle_frames,
        [str(index) for index in range(1, len(idle_frames) + 1)],
        "reeana-idle-review.png",
        scale=2,
    )
    save_labeled_review(
        entrance_frames,
        [str(index) for index in range(1, len(entrance_frames) + 1)],
        "reeana-entrance-review.png",
        scale=2,
    )
    save_labeled_review(
        move_frames,
        [str(index) for index in range(1, len(move_frames) + 1)],
        "reeana-move-review.png",
        scale=2,
    )
    save_labeled_review(
        attack_frames,
        [str(index) for index in range(1, len(attack_frames) + 1)],
        "reeana-attack-review.png",
        scale=2,
    )
    save_labeled_review(
        charge_frames,
        [str(index) for index in range(1, len(charge_frames) + 1)],
        "reeana-charge-review.png",
        scale=2,
    )
    save_labeled_review(
        special_frames,
        [str(index) for index in range(1, len(special_frames) + 1)],
        "reeana-special-review.png",
        scale=2,
    )
    save_labeled_review(
        hurt_frames,
        [str(index) for index in range(1, len(hurt_frames) + 1)],
        "reeana-hurt-review.png",
        scale=2,
    )
    save_labeled_review(
        fell_frames,
        [str(index) for index in range(1, len(fell_frames) + 1)],
        "reeana-fell-review.png",
        scale=2,
    )
    save_labeled_review(
        death_frames,
        [str(index) for index in range(1, len(death_frames) + 1)],
        "reeana-death-review.png",
        scale=2,
    )
    save_mirrored_review(
        idle_frames,
        [str(index) for index in range(1, len(idle_frames) + 1)],
        "reeana-idle-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        entrance_frames,
        [str(index) for index in range(1, len(entrance_frames) + 1)],
        "reeana-entrance-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        move_frames,
        [str(index) for index in range(1, len(move_frames) + 1)],
        "reeana-move-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        attack_frames,
        [str(index) for index in range(1, len(attack_frames) + 1)],
        "reeana-attack-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        charge_frames,
        [str(index) for index in range(1, len(charge_frames) + 1)],
        "reeana-charge-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        special_frames,
        [str(index) for index in range(1, len(special_frames) + 1)],
        "reeana-special-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        hurt_frames,
        [str(index) for index in range(1, len(hurt_frames) + 1)],
        "reeana-hurt-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        fell_frames,
        [str(index) for index in range(1, len(fell_frames) + 1)],
        "reeana-fell-left-preview.png",
        scale=2,
    )
    save_mirrored_review(
        death_frames,
        [str(index) for index in range(1, len(death_frames) + 1)],
        "reeana-death-left-preview.png",
        scale=2,
    )

    preview_rows = [
        ("idle", outputs["reeana-idle.png"]),
        ("entrance", outputs["reeana-entrance.png"]),
        ("move", outputs["reeana-move.png"]),
        ("attack", outputs["reeana-attack.png"]),
        ("charge", outputs["reeana-charge.png"]),
        ("special", outputs["reeana-special.png"]),
        ("hurt", outputs["reeana-hurt.png"]),
        ("fell", outputs["reeana-fell.png"]),
        ("death", outputs["reeana-death.png"]),
    ]
    preview = Image.new(
        "RGBA",
        (max(row.width for _, row in preview_rows), CELL_H * len(preview_rows)),
        (0, 0, 0, 0),
    )
    for row_index, (_, row_image) in enumerate(preview_rows):
        preview.alpha_composite(row_image, (0, row_index * CELL_H))
    preview.save(ROOT / "reeana-sheet-preview.png")


def main() -> None:
    write_outputs()


if __name__ == "__main__":
    main()
