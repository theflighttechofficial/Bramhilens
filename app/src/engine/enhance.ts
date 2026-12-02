// Enhancement — port of backend/kalmozhi/vision/enhance.py (keep in sync).
import {
  clahe, closeEllipse, dilateRect, erodeRect, flattenBackground, gaussianBlurF32, gaussianBlurU8,
  guidedSmooth, histogram, meanStd, openEllipse, otsu, percentileU8, type U8,
} from './imgproc'

export function enhanceGray(gray: U8, w: number, h: number): U8 {
  const flat = flattenBackground(gray, w, h, 0.15)
  const den = guidedSmooth(flat, w, h)
  return clahe(den, w, h, 2.5, 8)
}

export function seSize(w: number, h: number): number {
  return Math.max(15, Math.floor(Math.min(w, h) / 20)) | 1
}

/** Black-hat (dark strokes) or top-hat (light strokes) with a square element. */
export function strokeResponse(gray: U8, w: number, h: number, dark: boolean): U8 {
  const k = seSize(w, h)
  const g = gaussianBlurU8(gray, w, h, 1.0)
  const out = new Uint8Array(g.length)
  if (dark) {
    const closed = erodeRect(dilateRect(g, w, h, k), w, h, k)
    for (let i = 0; i < g.length; i++) out[i] = Math.max(0, closed[i] - g[i])
  } else {
    const opened = dilateRect(erodeRect(g, w, h, k), w, h, k)
    for (let i = 0; i < g.length; i++) out[i] = Math.max(0, g[i] - opened[i])
  }
  return out
}

export function binarize(gray: U8, w: number, h: number, dark: boolean): U8 {
  const resp = strokeResponse(gray, w, h, dark)
  const t = otsu(resp)
  let bw: U8 = new Uint8Array(resp.length)
  for (let i = 0; i < resp.length; i++) bw[i] = resp[i] > t ? 255 : 0
  bw = openEllipse(bw, w, h, 3)
  bw = closeEllipse(bw, w, h, 5)
  return bw
}

export function globalPolarity(gray: U8, w: number, h: number): boolean {
  const score = (dark: boolean) => {
    const r = strokeResponse(gray, w, h, dark)
    const hist = histogram(r)
    const hi = percentileU8(hist, r.length, 99)
    const med = percentileU8(hist, r.length, 50)
    const [, std] = meanStd(r)
    return (hi - med) / (std + 1e-6)
  }
  // Carved grooves usually photograph darker than the surface (84% of real inscription patches), so light
  // strokes must win clearly — see LIGHT_MARGIN in backend/kalmozhi/vision/enhance.py.
  return !(score(false) - score(true) > LIGHT_MARGIN)
}

export const LIGHT_MARGIN = 0.5

/** "Virtual raking light" relief view (display only). */
export function reliefMap(gray: U8, w: number, h: number): U8 {
  const g = gaussianBlurF32(Float32Array.from(gray), w, h, 1.2)
  const acc = new Float32Array(g.length)
  const at = (x: number, y: number) => g[(y < 0 ? 1 : y >= h ? h - 2 : y) * w + (x < 0 ? 1 : x >= w ? w - 2 : x)]
  const cos = Array.from({ length: 8 }, (_, k) => Math.cos((k * Math.PI) / 4))
  const sin = Array.from({ length: 8 }, (_, k) => Math.sin((k * Math.PI) / 4))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)
      let s = 0
      for (let k = 0; k < 8; k++) s += Math.abs(gx * cos[k] + gy * sin[k])
      acc[y * w + x] = (0.5 * s) / 8 + 0.5 * Math.sqrt(gx * gx + gy * gy)
    }
  }
  // percentile normalisation on a subsample (display only)
  const step = Math.max(1, Math.floor(acc.length / 200000))
  const sample: number[] = []
  for (let i = 0; i < acc.length; i += step) sample.push(acc[i])
  sample.sort((a, b) => a - b)
  const lo = sample[Math.floor(0.01 * (sample.length - 1))]
  const hi = sample[Math.floor(0.995 * (sample.length - 1))]
  const span = Math.max(hi - lo, 1e-6)
  const out = new Uint8Array(acc.length)
  for (let i = 0; i < acc.length; i++) {
    const v = (acc[i] - lo) / span
    out[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.trunc(v * 255)
  }
  return out
}
