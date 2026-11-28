// Glyph segmentation — port of backend/kalmozhi/vision/segment.py (keep in sync).
import { connectedComponents, pyRound, type U8 } from './imgproc'

export class Box {
  x: number
  y: number
  w: number
  h: number
  ink: number
  constructor(x: number, y: number, w: number, h: number, ink = 0) {
    this.x = x
    this.y = y
    this.w = w
    this.h = h
    this.ink = ink
  }
  get x2() { return this.x + this.w }
  get y2() { return this.y + this.h }
  get cx() { return this.x + this.w / 2 }
  get cy() { return this.y + this.h / 2 }
  get area() { return this.w * this.h }
  union(o: Box): Box {
    const x = Math.min(this.x, o.x)
    const y = Math.min(this.y, o.y)
    return new Box(x, y, Math.max(this.x2, o.x2) - x, Math.max(this.y2, o.y2) - y, this.ink + o.ink)
  }
  pad(p: number, W: number, H: number): Box {
    const x = Math.max(0, this.x - p)
    const y = Math.max(0, this.y - p)
    return new Box(x, y, Math.min(W, this.x2 + p) - x, Math.min(H, this.y2 + p) - y)
  }
  toList(): [number, number, number, number] { return [this.x, this.y, this.w, this.h] }
}

export function median(v: number[]): number {
  if (!v.length) return NaN
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

function hOverlap(a: Box, b: Box): number {
  const inter = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x, b.x))
  return inter / Math.max(1, Math.min(a.w, b.w))
}

function vOverlap(a: Box, b: Box): number {
  const inter = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y, b.y))
  return inter / Math.max(1, Math.min(a.h, b.h))
}

export function findBoxes(binary: U8, W: number, H: number): Box[] {
  const total = W * H
  let boxes: Box[] = []
  for (const c of connectedComponents(binary, W, H)) {
    if (c.area < total * 0.00004 || c.area > total * 0.25) continue
    if (c.w > W * 0.6 || c.h > H * 0.6) continue
    boxes.push(new Box(c.x, c.y, c.w, c.h, c.area))
  }
  if (!boxes.length) return []
  boxes.sort((a, b) => a.y - b.y || a.x - b.x)

  const heights = boxes.map((b) => b.h)
  const p50 = median(heights)
  const typical = median(heights.filter((h) => h >= p50))

  boxes = boxes.filter((b) => !(Math.max(b.w, b.h) > 1.3 * typical && b.ink / Math.max(1, b.area) < 0.13))
  let big = boxes.filter((b) => b.h >= 0.45 * typical || b.w >= 0.45 * typical)
  const bigSet = new Set(big)
  let small = boxes.filter((b) => !bigSet.has(b))
  big = big.filter((b) => Math.max(b.w, b.h) / Math.max(1, Math.min(b.w, b.h)) < 6 || Math.min(b.w, b.h) > 0.3 * typical)

  let merged = true
  while (merged) {
    merged = false
    outer: for (let i = 0; i < big.length; i++) {
      for (let j = i + 1; j < big.length; j++) {
        const a = big[i]
        const b = big[j]
        const vGap = Math.max(a.y, b.y) - Math.min(a.y2, b.y2)
        if (hOverlap(a, b) > 0.6 && vGap < 0.35 * typical && a.union(b).h < 1.6 * typical) {
          big[i] = a.union(b)
          big.splice(j, 1)
          merged = true
          break outer
        }
      }
    }
  }

  const orphans = small.filter((s) => !big.some((b) => hOverlap(s, b) > 0 || Math.abs(s.cx - b.cx) <= 0.7 * typical))
  const clusters: Box[] = []
  for (const s of [...orphans].sort((a, b) => a.y - b.y)) {
    let placed = false
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i]
      if (hOverlap(s, c) > 0.4 && c.union(s).h < 1.3 * typical) {
        clusters[i] = c.union(s)
        placed = true
        break
      }
    }
    if (!placed) clusters.push(s)
  }
  const bigInkMedian = big.length ? median(big.map((b) => b.ink)) : 0
  for (const c of clusters) if (c.h >= 0.6 * typical && c.ink > 0.3 * bigInkMedian) big.push(c)
  const orphanSet = new Set(orphans)
  small = small.filter((s) => !orphanSet.has(s))

  for (const s of small) {
    let best = -1
    let bestD = 1e9
    big.forEach((b, k) => {
      if (hOverlap(s, b) <= 0 && Math.abs(s.cx - b.cx) > 0.7 * typical) return
      const d = Math.abs(s.cx - b.cx) + Math.abs(s.cy - b.cy) * 0.7
      if (d < bestD && d < 1.2 * typical) {
        best = k
        bestD = d
      }
    })
    if (best >= 0) big[best] = big[best].union(s)
  }
  return dropIsolated(splitWide(big, binary, W))
}

function dropIsolated(boxes: Box[]): Box[] {
  if (boxes.length < 4) return boxes
  const keep = boxes.filter((b) =>
    boxes.some((o) => {
      if (o === b) return false
      const sameRow = Math.abs(o.cy - b.cy) < 0.6 * Math.max(b.h, o.h)
      const near = Math.abs(o.cx - b.cx) < 3.5 * Math.max(b.h, o.h)
      const r = o.h / Math.max(1, b.h)
      return sameRow && near && r > 0.5 && r < 2.0
    }),
  )
  return keep.length >= 2 ? keep : boxes
}

function splitWide(boxes: Box[], binary: U8, W: number): Box[] {
  if (boxes.length < 2) return boxes
  const unit = Math.max(median(boxes.map((b) => b.w)), 0.6 * median(boxes.map((b) => b.h)))
  const out: Box[] = []
  for (const b of boxes) {
    const n = pyRound(b.w / unit)
    if (b.w < 1.7 * unit || n < 2) {
      out.push(b)
      continue
    }
    const raw = new Float32Array(b.w)
    for (let y = b.y; y < b.y2; y++) for (let x = 0; x < b.w; x++) if (binary[y * W + b.x + x]) raw[x]++
    const prof = new Float32Array(b.w)
    for (let i = 0; i < b.w; i++) prof[i] = ((i > 0 ? raw[i - 1] : 0) + raw[i] + (i < b.w - 1 ? raw[i + 1] : 0)) / 3
    const cuts: number[] = []
    const step = b.w / n
    for (let k = 1; k < n; k++) {
      const c = Math.trunc(k * step)
      const lo = Math.max(1, Math.trunc(c - 0.35 * step))
      const hi = Math.min(b.w - 1, Math.trunc(c + 0.35 * step))
      if (hi > lo) {
        let arg = lo
        for (let i = lo; i < hi; i++) if (prof[i] < prof[arg]) arg = i
        cuts.push(arg)
      } else cuts.push(c)
    }
    const edges = [0, ...cuts, b.w]
    for (let e = 0; e < edges.length - 1; e++) {
      const a = edges[e]
      const z = edges[e + 1]
      if (z - a < 3) continue
      let first = -1
      let last = -1
      for (let y = b.y; y < b.y2; y++) {
        let any = false
        for (let x = b.x + a; x < b.x + z; x++) if (binary[y * W + x]) { any = true; break }
        if (any) {
          if (first < 0) first = y - b.y
          last = y - b.y
        }
      }
      if (first < 0) continue
      out.push(new Box(b.x + a, b.y + first, z - a, last - first + 1))
    }
  }
  return out
}

export function groupLines(boxes: Box[]): Box[][] {
  const lines: Box[][] = []
  for (const b of [...boxes].sort((p, q) => p.cy - q.cy)) {
    let placed = false
    for (const line of lines) {
      const refCy = mean(line.map((x) => x.cy))
      const refH = median(line.map((x) => x.h))
      let tallest = line[0]
      for (const x of line) if (x.h > tallest.h) tallest = x
      if (Math.abs(b.cy - refCy) < 0.5 * refH || vOverlap(b, tallest) > 0.5) {
        line.push(b)
        placed = true
        break
      }
    }
    if (!placed) lines.push([b])
  }
  for (const line of lines) line.sort((p, q) => p.x - q.x)
  lines.sort((p, q) => mean(p.map((b) => b.cy)) - mean(q.map((b) => b.cy)))
  return lines
}

export function wordBreaks(line: Box[]): boolean[] {
  if (line.length < 2) return line.map(() => false)
  const gaps = line.slice(0, -1).map((b, i) => Math.max(0, line[i + 1].x - b.x2))
  const medW = median(line.map((b) => b.w))
  const thr = Math.max(median(gaps) * 2.2, 0.55 * medW)
  return [...gaps.map((g) => g > thr), false]
}
