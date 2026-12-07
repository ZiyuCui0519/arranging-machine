"""Analyse each flower photo: mask, cut-out, colours, petal count and petal shape.

    python scripts/analyse_flowers.py

Basic version: the mask comes from the Oxford segmentation images (blue = background).
Upgrade later: replace get_mask() with SAM 3.
"""
import cv2
import numpy as np
from scipy.signal import find_peaks

from common import RAW, PROCESSED, MANIFEST, ANALYSIS, load_json, save_json

MAX_SIDE = 400


def get_mask(photo_bgr, seg_bgr):
    """Flower mask from an Oxford segmentation image (background is pure blue)."""
    if seg_bgr is None:
        # fallback: everything that is not dull green or very dark
        hsv = cv2.cvtColor(photo_bgr, cv2.COLOR_BGR2HSV)
        green = (hsv[..., 0] > 30) & (hsv[..., 0] < 90) & (hsv[..., 1] > 50)
        mask = (~green & (hsv[..., 2] > 40)).astype(np.uint8) * 255
    else:
        seg = cv2.resize(seg_bgr, (photo_bgr.shape[1], photo_bgr.shape[0]))
        b, g, r = seg[..., 0].astype(int), seg[..., 1].astype(int), seg[..., 2].astype(int)
        background = (b > 180) & (g < 80) & (r < 80)
        mask = (~background).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    # keep the largest blob only
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
    if n > 1:
        biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        mask = np.where(lab == biggest, 255, 0).astype(np.uint8)
    return mask


def to_hex(bgr):
    b, g, r = [int(v) for v in bgr]
    return f"#{r:02x}{g:02x}{b:02x}"


def colour_name(bgr):
    hsv = cv2.cvtColor(np.uint8([[bgr]]), cv2.COLOR_BGR2HSV)[0, 0]
    h, s, v = int(hsv[0]) * 2, int(hsv[1]), int(hsv[2])
    if v < 50:
        return "dark"
    if s < 40:
        return "white" if v > 170 else "grey"
    if h < 15 or h >= 345:
        return "pink" if s < 140 and v > 170 else "red"
    if h < 40:
        return "orange"
    if h < 70:
        return "yellow"
    if h < 165:
        return "green"
    if h < 255:
        return "blue"
    if h < 290:
        return "purple"
    return "pink"


def colours(photo_bgr, mask):
    pix = photo_bgr[mask > 0]
    hsv = cv2.cvtColor(pix.reshape(-1, 1, 3), cv2.COLOR_BGR2HSV).reshape(-1, 3)
    not_leaf = ~((hsv[:, 0] > 35) & (hsv[:, 0] < 85) & (hsv[:, 1] > 60))
    petals = pix[not_leaf] if not_leaf.sum() > 200 else pix
    k = 3 if len(petals) >= 3 else 1
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0)
    _, labels, centres = cv2.kmeans(np.float32(petals), k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    order = np.argsort(-np.bincount(labels.ravel(), minlength=k))
    centres = centres[order]
    return [c.tolist() for c in centres]


def petal_shape(mask):
    """Radial profile of the outline -> petal count, pointiness, roundness."""
    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)
    m = cv2.moments(c)
    cx, cy = m["m10"] / m["m00"], m["m01"] / m["m00"]
    pts = c[:, 0, :].astype(float)
    ang = (np.degrees(np.arctan2(pts[:, 1] - cy, pts[:, 0] - cx)) + 360) % 360
    rad = np.hypot(pts[:, 0] - cx, pts[:, 1] - cy)

    bins = 360
    profile = np.zeros(bins)
    np.maximum.at(profile, ang.astype(int) % bins, rad)
    filled = profile > 0
    idx = np.arange(bins)
    profile = np.interp(idx, idx[filled], profile[filled], period=bins)

    kernel = np.exp(-0.5 * (np.arange(-6, 7) / 2.5) ** 2)
    kernel /= kernel.sum()
    smooth = np.convolve(np.tile(profile, 3), kernel, mode="same")[bins:2 * bins]
    norm = smooth / smooth.max()

    tiled = np.tile(norm, 3)
    peaks, _ = find_peaks(tiled, prominence=0.035, distance=8)
    peaks = peaks[(peaks >= bins) & (peaks < 2 * bins)]
    count = int(np.clip(len(peaks), 3, 24))

    pointiness = float(1 - norm.min())  # 0 = circle, ~0.6 = deep star
    roundness = float(cv2.contourArea(c) / (np.pi * smooth.max() ** 2))
    return count, pointiness, roundness, (cx, cy), smooth.max()


def analyse(entry):
    photo = cv2.imread(str(RAW / entry["photo"]))
    if photo is None:
        return None
    scale = MAX_SIDE / max(photo.shape[:2])
    if scale < 1:
        photo = cv2.resize(photo, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    seg = cv2.imread(str(RAW / entry["mask"])) if entry.get("mask") else None
    mask = get_mask(photo, seg)
    if mask.sum() == 0:
        return None

    petals, pointiness, roundness, (cx, cy), rmax = petal_shape(mask)
    cols = colours(photo, mask)

    # centre colour: pixels near the centroid
    yy, xx = np.mgrid[: mask.shape[0], : mask.shape[1]]
    near = ((xx - cx) ** 2 + (yy - cy) ** 2 < (0.15 * rmax) ** 2) & (mask > 0)
    centre = np.median(photo[near], axis=0) if near.sum() > 20 else np.array(cols[-1])

    # save mask + transparent cut-out for the website
    out_dir = PROCESSED / "cutouts"
    out_dir.mkdir(parents=True, exist_ok=True)
    rgba = cv2.cvtColor(photo, cv2.COLOR_BGR2BGRA)
    rgba[..., 3] = mask
    x, y, w, h = cv2.boundingRect(mask)
    cut_path = out_dir / f"{entry['image_id']}.png"
    cv2.imwrite(str(cut_path), rgba[y:y + h, x:x + w])

    return {
        **entry,
        "cutout": cut_path.relative_to(PROCESSED.parent).as_posix(),
        "petals": petals,
        "pointiness": round(pointiness, 3),
        "roundness": round(roundness, 3),
        "colour": to_hex(cols[0]),
        "colour_2": to_hex(cols[1]) if len(cols) > 1 else to_hex(cols[0]),
        "centre_colour": to_hex(centre),
        "colour_name": colour_name(cols[0]),
        "coverage": round(float((mask > 0).mean()), 3),
    }


def main():
    manifest = load_json(MANIFEST, [])
    if not manifest:
        raise SystemExit("No manifest found. Run scripts/download_flowers.py first.")
    results = []
    for i, entry in enumerate(manifest, 1):
        r = analyse(entry)
        if r:
            results.append(r)
            print(f"[{i}/{len(manifest)}] {r['class_name']:<20} petals={r['petals']:<3} "
                  f"colour={r['colour_name']:<7} pointiness={r['pointiness']}")
    save_json(ANALYSIS, results)
    print(f"Wrote {ANALYSIS} ({len(results)} photos)")


if __name__ == "__main__":
    main()
