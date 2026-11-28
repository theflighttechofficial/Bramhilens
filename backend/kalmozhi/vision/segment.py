"""Glyph segmentation for stone inscriptions.

Steps:
    1. Connected components on the binary stroke map.
    2. Drop noise (tiny or huge components, extreme aspect ratios).
    3. Merge small marks (vowel signs, pulli dots, broken strokes) into the nearest
       larger component when they overlap horizontally.
    4. Group boxes into lines by vertical overlap, sort left to right.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np


@dataclass
class Box:
    x: int
    y: int
    w: int
    h: int
    ink: int = 0  # foreground pixel count

    @property
    def x2(self) -> int:
        return self.x + self.w

    @property
    def y2(self) -> int:
        return self.y + self.h

    @property
    def cx(self) -> float:
        return self.x + self.w / 2

    @property
    def cy(self) -> float:
        return self.y + self.h / 2

    @property
    def area(self) -> int:
        return self.w * self.h

    def union(self, o: "Box") -> "Box":
        x, y = min(self.x, o.x), min(self.y, o.y)
        return Box(x, y, max(self.x2, o.x2) - x, max(self.y2, o.y2) - y, self.ink + o.ink)

    def pad(self, p: int, W: int, H: int) -> "Box":
        x, y = max(0, self.x - p), max(0, self.y - p)
        return Box(x, y, min(W, self.x2 + p) - x, min(H, self.y2 + p) - y)

    def to_list(self) -> list[int]:
        return [int(self.x), int(self.y), int(self.w), int(self.h)]


def _h_overlap(a: Box, b: Box) -> float:
    inter = max(0, min(a.x2, b.x2) - max(a.x, b.x))
    return inter / max(1, min(a.w, b.w))


def _v_overlap(a: Box, b: Box) -> float:
    inter = max(0, min(a.y2, b.y2) - max(a.y, b.y))
    return inter / max(1, min(a.h, b.h))


def find_boxes(binary: np.ndarray) -> list[Box]:
    H, W = binary.shape
    n, _lab, stats, _c = cv2.connectedComponentsWithStats(binary, connectivity=8)
    total = H * W
    boxes: list[Box] = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if area < total * 0.00004 or area > total * 0.25:
            continue
        if w > W * 0.6 or h > H * 0.6:
            continue
        boxes.append(Box(int(x), int(y), int(w), int(h), int(area)))
    if not boxes:
        return []
    boxes.sort(key=lambda b: (b.y, b.x))  # deterministic order (browser engine does the same)

    heights = np.array([b.h for b in boxes])
    typical = float(np.median(heights[heights >= np.percentile(heights, 50)]))

    # Cracks and scratches: large extent but very little ink.
    boxes = [b for b in boxes
             if not (max(b.w, b.h) > 1.3 * typical and b.ink / max(1, b.area) < 0.13)]
    big = [b for b in boxes if b.h >= 0.45 * typical or b.w >= 0.45 * typical]
    small = [b for b in boxes if b not in big]
    # Drop extreme slivers (cracks) among big boxes
    big = [b for b in big if max(b.w, b.h) / max(1, min(b.w, b.h)) < 6 or min(b.w, b.h) > 0.3 * typical]

    # Merge big boxes that overlap strongly (one glyph broken into parts)
    merged = True
    while merged:
        merged = False
        for i in range(len(big)):
            for j in range(i + 1, len(big)):
                a, b = big[i], big[j]
                v_gap = max(a.y, b.y) - min(a.y2, b.y2)
                if _h_overlap(a, b) > 0.6 and v_gap < 0.35 * typical and a.union(b).h < 1.6 * typical:
                    big[i] = a.union(b)
                    big.pop(j)
                    merged = True
                    break
            if merged:
                break

    # Small marks with no glyph nearby may form a glyph together (e.g. stacked bars).
    orphans = [s for s in small
               if not any(_h_overlap(s, b) > 0 or abs(s.cx - b.cx) <= 0.7 * typical for b in big)]
    clusters: list[Box] = []
    for s in sorted(orphans, key=lambda b: b.y):
        for i, c in enumerate(clusters):
            if _h_overlap(s, c) > 0.4 and c.union(s).h < 1.3 * typical:
                clusters[i] = c.union(s)
                break
        else:
            clusters.append(s)
    for c in clusters:
        if c.h >= 0.6 * typical and c.ink > 0.3 * float(np.median([b.ink for b in big] or [0])):
            big.append(c)
    small = [s for s in small if s not in orphans]

    # Attach small marks (vowel signs, dots) to the nearest big box
    for s in small:
        best, best_d = None, 1e9
        for k, b in enumerate(big):
            if _h_overlap(s, b) <= 0.0 and abs(s.cx - b.cx) > 0.7 * typical:
                continue
            d = abs(s.cx - b.cx) + abs(s.cy - b.cy) * 0.7
            if d < best_d and d < 1.2 * typical:
                best, best_d = k, d
        if best is not None:
            big[best] = big[best].union(s)
    return _drop_isolated(_split_wide(big, binary))


def _drop_isolated(boxes: list[Box]) -> list[Box]:
    """Remove boxes with no similar-sized neighbour on the same row (stains, pits)."""
    if len(boxes) < 4:
        return boxes
    keep = []
    for b in boxes:
        for o in boxes:
            if o is b:
                continue
            same_row = abs(o.cy - b.cy) < 0.6 * max(b.h, o.h)
            near = abs(o.cx - b.cx) < 3.5 * max(b.h, o.h)
            similar = 0.5 < o.h / max(1, b.h) < 2.0
            if same_row and near and similar:
                keep.append(b)
                break
    return keep if len(keep) >= 2 else boxes


def _split_wide(boxes: list[Box], binary: np.ndarray) -> list[Box]:
    """Split boxes that are much wider than a typical glyph (touching glyphs).

    Cuts at the lowest ink columns near the expected glyph boundaries.
    """
    if len(boxes) < 2:
        return boxes
    typical_w = float(np.median([b.w for b in boxes]))
    typical_h = float(np.median([b.h for b in boxes]))
    unit = max(typical_w, 0.6 * typical_h)
    out: list[Box] = []
    for b in boxes:
        n = int(round(b.w / unit))
        if b.w < 1.7 * unit or n < 2:
            out.append(b)
            continue
        prof = (binary[b.y:b.y2, b.x:b.x2] > 0).sum(axis=0).astype(np.float32)
        prof = np.convolve(prof, np.ones(3) / 3, mode="same")
        cuts, step = [], b.w / n
        for k in range(1, n):
            c = int(k * step)
            lo, hi = max(1, int(c - 0.35 * step)), min(b.w - 1, int(c + 0.35 * step))
            cuts.append(lo + int(np.argmin(prof[lo:hi])) if hi > lo else c)
        edges = [0] + cuts + [b.w]
        for a, z in zip(edges[:-1], edges[1:]):
            if z - a < 3:
                continue
            col = binary[b.y:b.y2, b.x + a:b.x + z] > 0
            rows = np.nonzero(col.any(axis=1))[0]
            if len(rows) == 0:
                continue
            out.append(Box(b.x + a, b.y + int(rows[0]), z - a, int(rows[-1] - rows[0] + 1)))
    return out


def group_lines(boxes: list[Box]) -> list[list[Box]]:
    """Cluster boxes into text lines (top to bottom), each sorted left to right."""
    lines: list[list[Box]] = []
    for b in sorted(boxes, key=lambda b: b.cy):
        for line in lines:
            ref_cy = float(np.mean([x.cy for x in line]))
            ref_h = float(np.median([x.h for x in line]))
            if abs(b.cy - ref_cy) < 0.5 * ref_h or _v_overlap(b, max(line, key=lambda x: x.h)) > 0.5:
                line.append(b)
                break
        else:
            lines.append([b])
    for line in lines:
        line.sort(key=lambda b: b.x)
    lines.sort(key=lambda l: float(np.mean([b.cy for b in l])))
    return lines


def word_breaks(line: list[Box]) -> list[bool]:
    """True after a box when the gap to the next box is much wider than usual."""
    if len(line) < 2:
        return [False] * len(line)
    gaps = np.array([max(0, line[i + 1].x - line[i].x2) for i in range(len(line) - 1)], np.float32)
    med_w = float(np.median([b.w for b in line]))
    thr = max(np.median(gaps) * 2.2, 0.55 * med_w)
    return [bool(g > thr) for g in gaps] + [False]
