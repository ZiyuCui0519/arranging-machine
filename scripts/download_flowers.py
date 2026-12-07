"""Download a subset of the Oxford 102 Flowers dataset (photos + segmentation masks).

Only the flower classes listed in data/meanings.csv are kept, N images per class.

    python scripts/download_flowers.py --per-class 12

The two archives are large (about 330 MB and 200 MB) and are downloaded once
into data/raw/_downloads/. Re-running the script skips files that already exist.
"""
import argparse
import sys
import tarfile
import urllib.request
from pathlib import Path

from common import RAW, MANIFEST, CLASS_NAMES, slug, save_json, read_meanings

BASE = "https://www.robots.ox.ac.uk/~vgg/data/flowers/102/"
FILES = {
    "labels": "imagelabels.mat",
    "photos": "102flowers.tgz",
    "masks": "102segmentations.tgz",
}
DOWNLOADS = RAW / "_downloads"


def fetch(filename: str) -> Path:
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    dest = DOWNLOADS / filename
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] {filename} already downloaded")
        return dest
    url = BASE + filename
    print(f"[download] {url}")
    tmp = dest.with_suffix(dest.suffix + ".part")

    def progress(blocks, block_size, total):
        if total > 0:
            done = min(blocks * block_size, total)
            sys.stdout.write(f"\r  {done / 1e6:7.1f} / {total / 1e6:.1f} MB")
            sys.stdout.flush()

    urllib.request.urlretrieve(url, tmp, progress)
    print()
    tmp.rename(dest)
    return dest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=12, help="images kept per flower class")
    args = ap.parse_args()

    from scipy.io import loadmat

    wanted_classes = {int(r["class_id"]): r["name"] for r in read_meanings()}
    labels = loadmat(fetch(FILES["labels"]))["labels"][0]  # labels[i] = class of image i+1

    # choose the first N images of each wanted class
    chosen = {}  # image number -> class id
    counts = {c: 0 for c in wanted_classes}
    for i, label in enumerate(labels, start=1):
        label = int(label)
        if label in counts and counts[label] < args.per_class:
            chosen[i] = label
            counts[label] += 1
    print(f"Keeping {len(chosen)} images from {len(wanted_classes)} classes")

    photo_names = {f"image_{n:05d}.jpg": n for n in chosen}
    mask_names = {f"segmim_{n:05d}.jpg": n for n in chosen}

    def extract(archive: Path, names: dict, subdir: str):
        out = {}
        with tarfile.open(archive, "r:gz") as tar:
            for member in tar:
                base = Path(member.name).name
                if base not in names or not member.isfile():
                    continue
                n = names[base]
                cls = chosen[n]
                folder = RAW / subdir / slug(CLASS_NAMES[cls - 1])
                folder.mkdir(parents=True, exist_ok=True)
                target = folder / base
                with tar.extractfile(member) as src:
                    target.write_bytes(src.read())
                out[n] = target.relative_to(RAW).as_posix()
        return out

    print("Extracting photos...")
    photos = extract(fetch(FILES["photos"]), photo_names, "photos")
    print("Extracting masks...")
    masks = extract(fetch(FILES["masks"]), mask_names, "masks")

    manifest = []
    for n, cls in sorted(chosen.items()):
        if n not in photos:
            continue
        manifest.append({
            "image_id": f"{n:05d}",
            "class_id": cls,
            "class_name": CLASS_NAMES[cls - 1],
            "photo": photos[n],
            "mask": masks.get(n),
        })
    save_json(MANIFEST, manifest)
    print(f"Wrote {MANIFEST} ({len(manifest)} images)")
    print("Check a few folders in data/raw/photos/ to confirm the class names match the pictures.")


if __name__ == "__main__":
    main()
