// Glyph tile preparation — port of backend/kalmozhi/vision/normalize.py (keep in sync).
import { flattenBackground, histogram, otsu, percentileU8, resize, type U8 } from './imgproc'

export const TILE = 48
const INNER = 40

/** normalize.stroke_polarity_dark */
export function strokePolarityDark(gray: U8, w: number, h: number): boolean {
  const t = otsu(gray)
  const b = Math.max(1, Math.floor(Math.min(h, w) / 8))
  let bright = 0
  let count = 0
  const add = (v: number) => {
    count++
    if (v > t) bright++
  }
  for (let y = 0; y < b; y++) for (let x = 0; x < w; x++) add(gray[y * w + x])
  for (let y = h - b; y < h; y++) for (let x = 0; x < w; x++) add(gray[y * w + x])
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) add(gray[y * w + x])
  for (let y = 0; y < h; y++) for (let x = w - b; x < w; x++) add(gray[y * w + x])
  const bb = bright / count
  if (Math.abs(bb - 0.5) > 0.15) return bb > 0.5
  let fg = 0
  for (let i = 0; i < gray.length; i++) if (gray[i] > t) fg++
  return fg / gray.length > 0.5
}

/** normalize.prepare_glyph → Float32Array(48*48), strokes bright, aspect kept. */
export function prepareGlyph(crop: U8, w: number, h: number, darkStrokes?: boolean): Float32Array {
  const tile = new Float32Array(TILE * TILE)
  if (w * h === 0 || Math.min(w, h) < 2) return tile
  let gray = flattenBackground(crop, w, h)
  const dark = darkStrokes ?? strokePolarityDark(gray, w, h)
  if (dark) {
    const inv = new Uint8Array(gray.length)
    for (let i = 0; i < gray.length; i++) inv[i] = 255 - gray[i]
    gray = inv
  }
  const hist = histogram(gray)
  const lo = percentileU8(hist, gray.length, 5)
  const hi = percentileU8(hist, gray.length, 99.5)
  const span = Math.max(hi - lo, 1e-3)
  const g = new Float32Array(gray.length)
  for (let i = 0; i < g.length; i++) {
    const v = (gray[i] - lo) / span
    g[i] = v < 0 ? 0 : v > 1 ? 1 : v
  }
  const scale = INNER / Math.max(h, w)
  const nh = Math.max(1, Math.floor(h * scale + 0.5))
  const nw = Math.max(1, Math.floor(w * scale + 0.5))
  const r = resize(g, w, h, nw, nh)
  const y0 = (TILE - nh) >> 1
  const x0 = (TILE - nw) >> 1
  for (let y = 0; y < nh; y++) tile.set(r.subarray(y * nw, (y + 1) * nw), (y0 + y) * TILE + x0)
  return tile
}
