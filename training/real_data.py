"""Download and prepare REAL Brahmi character images for training and testing the glyph classifier.

The synthetic generator (gen_dataset.py) renders one font. Real data adds what a font cannot: how
different people and carvers actually shape each letter, and how real photos look. Sources (all public
GitHub repositories, fetched at pinned commits; the images are NOT redistributed with BrahmiLens):

  handwritten  RuthvikAnupati/Handwritten-Brahmi-Script-Recognition-   ~6.5k scans, consistent IAST labels
  ashokan_hw   PranavRajnish/Capstone_Brahmi_Inscriptions             35 writers, Ashokan Brahmi letter set
  lanka_gan    Upadhya12/BrahmiOCR_Fresh (BrahmiGAN)                  GAN letters learnt from 888 real
                                                                      Sri Lankan Early Brahmi inscription crops
  lanka_photo  Upadhya12/BrahmiOCR_Fresh (Dataset/)                    real inscription photo crops (TEST ONLY)
  pen_photo    Yash-Kashyap/An-Efficient-Approach-...-Using-OCR        phone photos of written letters (TEST ONLY)
  stone_seg    sandhu-sandeep/brahmi-segmentation-data                 real Ashokan pillar patches + stroke masks

Only letters that exist in Tamil-Brahmi are mapped (the 14 consonants shared with northern Brahmi and the
vowels); the Tamil-only letters ḻa, ḷa, ṟa, ṉa and ṅa still come from the synthetic generator.
Each source's class names follow its own scheme, so every mapping below was checked by eye against the
Noto Sans Brahmi glyphs and is re-checked automatically with --verify (agreement with the current model).

Usage:
    python training/real_data.py fetch                 # clone the sources into training/data/real/raw
    python training/real_data.py build                 # -> training/data/real.npz (tiles, masks, splits)
    python training/real_data.py verify                # per-class agreement with backend/models/glyphnet.pt
Check each repository's terms before using the images or a model trained on them commercially.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import re
import subprocess
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from kalmozhi.script import LABELS  # noqa: E402
from kalmozhi.vision.normalize import prepare_glyph  # noqa: E402

RAW = ROOT / "training" / "data" / "real" / "raw"
OUT = ROOT / "training" / "data" / "real.npz"
LABEL_INDEX = {lab: i for i, lab in enumerate(LABELS)}
GAN_PER_CLASS = 420


@dataclass(frozen=True)
class Source:
    repo: str
    commit: str
    paths: tuple[str, ...]
    role: str  # "train" (split into train/val/test) or "test" (held out entirely)
    note: str


SOURCES: dict[str, Source] = {
    "handwritten": Source("RuthvikAnupati/Handwritten-Brahmi-Script-Recognition-", "29a7aac682b6a94863f7e83e5a8025eb23a7f9d2",
                          ("/DL_SIP/DL_SIP/data/",), "train", "handwritten Brahmi scans, IAST class names"),
    "ashokan_hw": Source("PranavRajnish/Capstone_Brahmi_Inscriptions", "b62673aa6bfa556161ce039e305b3078c2466b87",
                         ("/OCR/OCR_Dataset/",), "train", "Ashokan Brahmi written by 35 people (A1..A35)"),
    "lanka_gan": Source("Upadhya12/BrahmiOCR_Fresh", "810502a7162740e3dfefc8171e29f083c42b439c",
                        ("/BrahmiGAN/", "/Dataset/"), "train", "BrahmiGAN images from Sri Lankan Early Brahmi"),
    "pen_photo": Source("Yash-Kashyap/An-Efficient-Approach-For-The-Translation-Of-Brahmi-Script-Using-OCR",
                        "98af2bd3391f682fecd7b89682794dddf5148a8b", ("/dataset/",), "test", "phone photos"),
    "stone_seg": Source("sandhu-sandeep/brahmi-segmentation-data", "9b6ccd0e470afc89db394692286a5822d2395f53",
                        ("/all_images/", "/all_masks/"), "test", "Lumbini pillar patches with stroke masks"),
}
SRC_ID = {"synthetic": 0, "handwritten": 1, "ashokan_hw": 2, "lanka_gan": 3, "lanka_photo": 4, "pen_photo": 5}
SPLIT = {"train": 0, "val": 1, "test": 2}

# --------------------------------------------------------------------------------------------------
# Label mappings (source class name -> BrahmiLens label)

# Consonants shared by Tamil-Brahmi and northern Brahmi, keyed by the IAST-style prefix used in the
# handwritten set. Aspirates (kh, ch, ṭh, th, ph…) and letters Tamil-Brahmi lacks are skipped.
# 'nya' is left out: this set draws ña in a later form that Tamil-Brahmi does not use.
_IAST_CONS = {"k": "k", "c": "c", "ch": "c", "ṭ": "tt", "ṇ": "nn", "t": "t", "n": "n",
              "p": "p", "m": "m", "y": "y", "r": "r", "l": "l", "v": "v"}
_IAST_SKIP = ("chh", "ny", "ñ", "kh", "gh", "ṭh", "th", "ḍh", "dh", "ph", "bh", "jh", "sh", "ṣ", "ḍ", "d", "g", "j", "b", "s", "h")
_IAST_VOWEL_SIGN = {"a": "a", "aa": "aa", "i": "i", "ee": "ii", "ii": "ii", "u": "u", "oo": "uu", "uu": "uu",
                    "e": "e", "ai": "ai", "o": "o"}


def map_handwritten(name: str) -> str | None:
    """Ruthvik set: 'ka', 'kaa', 'ki', 'kee' (ī), 'ku', 'koo' (ū), 'ke', 'kai', 'ko', 'cha' (= ca), 'ṭa'…"""
    name = unicodedata.normalize("NFC", name)
    vowels = {"a": "V:a", "aa": "V:aa", "i": "V:i", "e": "V:e", "o": "V:o"}
    if name in vowels:
        return vowels[name]
    # The set writes ca as 'cha' and the aspirate as 'chha'.
    prefixes = sorted(set(_IAST_CONS) | set(_IAST_SKIP), key=len, reverse=True)
    for p in prefixes:
        if name.startswith(p):
            rest = name[len(p):]
            if p in _IAST_SKIP or p not in _IAST_CONS:
                return None
            if p == "c":  # bare 'c…' does not occur; 'ch' is ca
                return None
            sign = _IAST_VOWEL_SIGN.get(rest)
            return f"{_IAST_CONS[p]}:{sign}" if sign else None
    return None


# Ashokan set: only classes whose glyphs were checked by eye (the set's own naming is irregular for
# vowels, dental/retroflex t and aspirates, so those are mapped individually or left out).
_ASHOKAN = {
    "aaa": "V:a", "e": "V:i", "a": "V:e",
    "ka": "k:a", "kaa": "k:aa", "ki": "k:i", "kii": "k:ii", "ku": "k:u", "kuu": "k:uu", "ke": "k:e", "ko": "k:o",
    "ca": "c:a", "caa": "c:aa", "ci": "c:i", "cii": "c:ii", "cu": "c:u", "cuu": "c:uu", "ce": "c:e", "co": "c:o",
    "nya": "ny:a", "ta": "tt:a", "nna": "nn:a", "nnaa": "nn:aa", "nni": "nn:i", "nnii": "nn:ii", "nnu": "nn:u",
    "nnuu": "nn:uu", "nne": "nn:e", "nno": "nn:o", "tha": "t:a",
    "na": "n:a", "naa": "n:aa", "ni": "n:i", "nii": "n:ii", "nu": "n:u", "nuu": "n:uu", "ne": "n:e", "no": "n:o",
    "pa": "p:a", "paa": "p:aa", "pi": "p:i", "pii": "p:ii", "pu": "p:u", "puu": "p:uu", "pe": "p:e", "po": "p:o",
    "ma": "m:a", "maa": "m:aa", "mi": "m:i", "mii": "m:ii", "mu": "m:u", "muu": "m:uu", "me": "m:e", "mo": "m:o",
    "ya": "y:a", "yaa": "y:aa", "yi": "y:i", "yii": "y:ii", "yu": "y:u", "yuu": "y:uu", "ye": "y:e", "yo": "y:o",
    "ra": "r:a", "raa": "r:aa", "ri": "r:i", "rii": "r:ii", "ru": "r:u", "ruu": "r:uu", "re": "r:e", "ro": "r:o",
    "la": "l:a", "laa": "l:aa", "li": "l:i", "lii": "l:ii", "lu": "l:u", "luu": "l:uu", "le": "l:e", "lo": "l:o",
    "va": "v:a", "vaa": "v:aa", "vi": "v:i", "vii": "v:ii", "vu": "v:u", "vuu": "v:uu",
}


def map_ashokan(name: str) -> str | None:
    return _ASHOKAN.get(unicodedata.normalize("NFC", name))


_LANKA = {"a": "V:a", "u": "V:u", "ca": "c:a", "ka": "k:a", "la": "l:a", "ma": "m:a", "na": "n:a", "pa": "p:a",
          "ra": "r:a", "ta": "t:a", "va": "v:a", "ya": "y:a", "ṭa": "tt:a", "ṇa": "nn:a"}
# The photo crops use 'ta' for a square letter that is not dental ta, so it is left out there.
_LANKA_PHOTO = {"a": "V:a", "ca": "c:a", "ka": "k:a", "ma": "m:a", "na": "n:a"}
_PEN = {"A": "V:a", "ch": "c:a", "ka": "k:a", "la": "l:a", "ma": "m:a", "na": "n:a", "naa": "nn:a", "pa": "p:a",
        "ra": "r:a", "t": "t:a", "ta": "tt:a", "va": "v:a", "y": "y:a"}

# --------------------------------------------------------------------------------------------------
# Image clean-up


def read_gray(path: Path) -> np.ndarray | None:
    img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if img is None:
        return None
    if img.ndim == 3:
        if img.shape[2] == 4:  # transparent background -> white
            a = img[:, :, 3:4].astype(np.float32) / 255
            img = (img[:, :, :3] * a + 255 * (1 - a)).astype(np.uint8)
        img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    if img.dtype != np.uint8:
        img = cv2.normalize(img, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
    return img


def stroke_mask(gray: np.ndarray, dark_strokes: bool | None = None, frames: bool = True) -> np.ndarray:
    """Binary stroke mask (uint8 0/1) for a single-letter image, with scanner frames and fill removed."""
    g = cv2.GaussianBlur(gray, (3, 3), 0)
    if dark_strokes is None:
        dark_strokes = np.median(g) > 127
    if dark_strokes:
        g = 255 - g
    _, m = cv2.threshold(g, 0, 1, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    h, w = m.shape
    ring = np.zeros_like(m, bool)
    ring[:2, :] = ring[-2:, :] = ring[:, :2] = ring[:, -2:] = True
    contact = np.bincount(lab[ring], minlength=n)  # pixels of each component on the image border
    keep = np.zeros(n, bool)
    for i in range(1, n):
        area = stats[i, 4]
        # scanner frames and rotation fill lie ALONG the border; letter strokes only touch it briefly
        border_like = frames and contact[i] > 0.3 * max(h, w)
        tiny = area < max(4, 0.0004 * h * w)
        keep[i] = not (border_like or tiny)
    return keep[lab].astype(np.uint8)


def tight(mask: np.ndarray) -> np.ndarray | None:
    ys, xs = np.nonzero(mask)
    if len(xs) < 6:
        return None
    return mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def mask_to_canvas(mask: np.ndarray, size: int = 64) -> np.ndarray:
    """Fit a tight mask into a size×size uint8 canvas (aspect kept) for the carving generator."""
    h, w = mask.shape
    s = (size - 4) / max(h, w)
    nh, nw = max(1, round(h * s)), max(1, round(w * s))
    small = cv2.resize(mask.astype(np.float32), (nw, nh), interpolation=cv2.INTER_AREA)
    out = np.zeros((size, size), np.float32)
    y0, x0 = (size - nh) // 2, (size - nw) // 2
    out[y0:y0 + nh, x0:x0 + nw] = small
    return (out * 255).astype(np.uint8)


def glyph_from_scan(gray: np.ndarray, dark: bool | None = None, frames: bool = True) -> tuple[np.ndarray, np.ndarray] | None:
    """Return (48×48 tile like the reader makes, 64×64 stroke mask) or None if no letter found."""
    m = stroke_mask(gray, dark, frames)
    t = tight(m)
    if t is None:
        return None
    ys, xs = np.nonzero(m)
    pad = max(2, int(0.08 * max(t.shape)))
    y0, y1 = max(0, ys.min() - pad), min(gray.shape[0], ys.max() + 1 + pad)
    x0, x1 = max(0, xs.min() - pad), min(gray.shape[1], xs.max() + 1 + pad)
    crop = gray[y0:y1, x0:x1].copy()
    crop_mask = m[y0:y1, x0:x1]
    # paint everything that is not a kept stroke with the paper colour, so frames/fill vanish
    bg = int(np.median(crop[crop_mask == 0])) if (crop_mask == 0).any() else 255
    crop[cv2.dilate(crop_mask, np.ones((3, 3), np.uint8)) == 0] = bg
    tile = prepare_glyph(crop)
    return (tile * 255).astype(np.uint8), mask_to_canvas(t)


def photo_tile(gray: np.ndarray) -> np.ndarray:
    """Real photos are passed as-is to the same normaliser the app uses."""
    return (prepare_glyph(gray) * 255).astype(np.uint8)


def group_split(key: str, test_frac: float = 0.15, val_frac: float = 0.10) -> str:
    """Deterministic split by group key (same original image or same writer stays together)."""
    h = int(hashlib.sha1(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    return "test" if h < test_frac else "val" if h < test_frac + val_frac else "train"


# --------------------------------------------------------------------------------------------------


def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for name, s in SOURCES.items():
        d = RAW / name
        if d.exists():
            print(f"{name}: already present")
            continue
        print(f"{name}: cloning {s.repo}")
        subprocess.run(["git", "clone", "-q", "--filter=blob:none", "--no-checkout", "--depth", "1",
                        f"https://github.com/{s.repo}", str(d)], check=True)
        head = subprocess.run(["git", "-C", str(d), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
        if head != s.commit:
            print(f"  note: {s.repo} is now at {head[:10]} (built against {s.commit[:10]})")
        subprocess.run(["git", "-C", str(d), "sparse-checkout", "init", "--no-cone"], check=True)
        subprocess.run(["git", "-C", str(d), "sparse-checkout", "set", *s.paths], check=True)
        subprocess.run(["git", "-C", str(d), "checkout", "-q"], check=True)
    seg = RAW / "stone_seg"
    if not (seg / "images").exists():
        import py7zr  # pip install py7zr

        for part, sub in (("all_images", "images"), ("all_masks", "masks")):
            with py7zr.SevenZipFile(seg / part / f"{part}.7z") as z:
                z.extractall(seg / "_x")
            (seg / "_x" / part).rename(seg / sub)
    print("done")


def build() -> None:
    xs, ys, srcs, splits, masks, mlabels, msplits, msrcs = [], [], [], [], [], [], [], []
    report: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)

    def add(tile: np.ndarray, label: str, src: str, split: str, mask: np.ndarray | None = None) -> None:
        xs.append(tile)
        ys.append(LABEL_INDEX[label])
        srcs.append(SRC_ID[src])
        splits.append(SPLIT[split])
        report[src][split] += 1
        if mask is not None:
            masks.append(mask)
            mlabels.append(LABEL_INDEX[label])
            msplits.append(SPLIT[split])
            msrcs.append(SRC_ID[src])

    # 1) handwritten (IAST names); group by original character id so augmentations stay together
    base = RAW / "handwritten" / "DL_SIP" / "DL_SIP" / "data"
    for cls_dir in sorted(p for p in base.iterdir() if p.is_dir()):
        label = map_handwritten(cls_dir.name)
        if not label:
            continue
        for f in sorted(cls_dir.glob("*.png")):
            gray = read_gray(f)
            if gray is None:
                continue
            g = re.sub(r"_augmented_\d+$", "", f.stem)
            r = glyph_from_scan(gray)
            if r:
                add(r[0], label, "handwritten", group_split(f"hw/{g}"), r[1])

    # 2) Ashokan handwriting: originals only (A1..A35); writers A31-A35 are the test writers
    base = RAW / "ashokan_hw" / "OCR" / "OCR_Dataset" / "RecognizerDataset_150_210"
    for cls_dir in sorted(p for p in base.iterdir() if p.is_dir()):
        label = map_ashokan(cls_dir.name)
        if not label:
            continue
        for f in sorted(cls_dir.glob("A*")):
            m = re.match(r"A(\d+)_", f.name)
            if not m:
                continue
            writer = int(m.group(1))
            split = "test" if writer >= 31 else "val" if writer >= 28 else "train"
            gray = read_gray(f)
            if gray is None:
                continue
            r = glyph_from_scan(gray, dark=True)
            if r:
                add(r[0], label, "ashokan_hw", split, r[1])

    # 3) BrahmiGAN letters (white on black)
    base = RAW / "lanka_gan" / "BrahmiGAN"
    for cls_dir in sorted(p for p in base.iterdir() if p.is_dir()):
        label = _LANKA.get(unicodedata.normalize("NFC", cls_dir.name))
        if not label:
            continue
        files = sorted(cls_dir.glob("*.jp*g"))
        # cap each class so a few common GAN letters do not swamp the rest of the alphabet
        files = [files[i] for i in sorted(np.random.default_rng(len(files)).permutation(len(files))[:GAN_PER_CLASS])]
        for f in files:
            gray = read_gray(f)
            if gray is None:
                continue
            # GAN letters are tight crops that often run off the edge, so no frame removal here
            r = glyph_from_scan(cv2.copyMakeBorder(gray, 6, 6, 6, 6, cv2.BORDER_CONSTANT, value=0), dark=False, frames=False)
            if r:
                add(r[0], label, "lanka_gan", group_split(f"gan/{cls_dir.name}/{f.name}"), r[1])

    # 4) real inscription photo crops (test only) — Train/ and Test/ folders of the same project
    for sub in ("Train", "Test"):
        base = RAW / "lanka_gan" / "Dataset" / sub
        if not base.exists():
            continue
        for cls_dir in sorted(p for p in base.iterdir() if p.is_dir()):
            label = _LANKA_PHOTO.get(cls_dir.name)
            if not label:
                continue
            for f in sorted(cls_dir.glob("*")):
                gray = read_gray(f)
                if gray is not None and min(gray.shape) >= 12:
                    add(photo_tile(gray), label, "lanka_photo", "test")

    # 5) phone photos of written letters (test only)
    base = RAW / "pen_photo" / "dataset"
    for cls_dir in sorted(p for p in base.iterdir() if p.is_dir()):
        label = _PEN.get(cls_dir.name)
        if not label:
            continue
        for f in sorted(cls_dir.glob("*.jp*g")):
            gray = read_gray(f)
            if gray is None:
                continue
            gray = cv2.resize(gray, None, fx=256 / max(gray.shape), fy=256 / max(gray.shape), interpolation=cv2.INTER_AREA)
            r = glyph_from_scan(gray, dark=True)
            if r:
                add(r[0], label, "pen_photo", "test")

    x = np.stack(xs)
    np.savez_compressed(OUT, x=x, y=np.array(ys, np.int16), src=np.array(srcs, np.int8), split=np.array(splits, np.int8),
                        masks=np.stack(masks), mask_y=np.array(mlabels, np.int16), mask_split=np.array(msplits, np.int8),
                        mask_src=np.array(msrcs, np.int8))
    classes = len(set(ys))
    print(f"{len(x)} real tiles, {classes} BrahmiLens classes covered, {len(masks)} stroke masks -> {OUT}")
    for src, c in report.items():
        print(f"  {src:12s} {dict(c)}")


def verify(weights: Path) -> None:
    """Agreement between each source class and the current model, to catch mapping mistakes."""
    import torch

    sys.path.insert(0, str(ROOT / "training"))
    from train import load_glyphnet

    d = np.load(OUT)
    model = load_glyphnet(weights)
    x = torch.from_numpy(d["x"]).float().div(255).unsqueeze(1)
    with torch.no_grad():
        logits = torch.cat([model(x[i:i + 512]) for i in range(0, len(x), 512)])
    top5 = logits.topk(5, 1).indices.numpy()
    y, src = d["y"], d["src"]
    inv = {v: k for k, v in SRC_ID.items()}
    print(f"{'source':12s} {'label':8s} {'n':>5s} {'top1':>6s} {'top5':>6s}  most common prediction")
    for s in sorted(set(src)):
        for lab in sorted(set(y[src == s])):
            idx = np.where((src == s) & (y == lab))[0]
            t1 = (top5[idx, 0] == lab).mean()
            t5 = (top5[idx] == lab).any(1).mean()
            common = collections.Counter(LABELS[i] for i in top5[idx, 0]).most_common(2)
            flag = "  <-- check" if t5 < 0.3 else ""
            print(f"{inv[s]:12s} {LABELS[lab]:8s} {len(idx):5d} {t1:6.2f} {t5:6.2f}  {common}{flag}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["fetch", "build", "verify"])
    ap.add_argument("--weights", default=str(ROOT / "backend" / "models" / "glyphnet.pt"))
    a = ap.parse_args()
    {"fetch": fetch, "build": build, "verify": lambda: verify(Path(a.weights))}[a.cmd]()


if __name__ == "__main__":
    main()
