// Image-processing primitives for the on-device reader.
// Each function mirrors the Python/OpenCV implementation in backend/kalmozhi/vision/*.
// Images are single-channel, row-major typed arrays with explicit width/height.

export type U8 = Uint8Array
export type F32 = Float32Array

/** OpenCV BGR2GRAY fixed-point formula applied to RGBA bytes. */
export function rgbaToGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): U8 {
  const out = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = (rgba[j] * 4899 + rgba[j + 1] * 9617 + rgba[j + 2] * 1868 + 8192) >> 14
  }
  return out
}

/** Reflect-101 index (…2 1 | 0 1 2 … n-1 | n-2 …), valid for any offset. */
export function reflect101(i: number, n: number): number {
  if (n === 1) return 0
  const period = 2 * n - 2
  i = ((i % period) + period) % period
  return i < n ? i : period - i
}

/** Normalized box filter (cv2.blur) with reflect-101 border, separable, O(1) per pixel. */
export function boxBlur(src: F32, w: number, h: number, k: number): F32 {
  if (k <= 1) return src.slice()
  const r = k >> 1
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const line = new Float64Array(Math.max(w, h) + 2 * r + 1)
  // horizontal
  for (let y = 0; y < h; y++) {
    const row = y * w
    line[0] = 0
    for (let i = 0; i < w + 2 * r; i++) line[i + 1] = line[i] + src[row + reflect101(i - r, w)]
    for (let x = 0; x < w; x++) tmp[row + x] = (line[x + k] - line[x]) / k
  }
  // vertical
  for (let x = 0; x < w; x++) {
    line[0] = 0
    for (let i = 0; i < h + 2 * r; i++) line[i + 1] = line[i] + tmp[reflect101(i - r, h) * w + x]
    for (let y = 0; y < h; y++) out[y * w + x] = (line[y + k] - line[y]) / k
  }
  return out
}

export function boxSizes(sigma: number, n = 3): number[] {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1)
  let wl = Math.floor(wIdeal)
  if (wl % 2 === 0) wl -= 1
  const wu = wl + 2
  const mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4)
  const m = pyRound(mIdeal)
  return Array.from({ length: n }, (_, i) => (i < m ? wl : wu))
}

/** Python's round(): half to even. */
export function pyRound(x: number): number {
  const f = Math.floor(x)
  const d = x - f
  if (d > 0.5) return f + 1
  if (d < 0.5) return f
  return f % 2 === 0 ? f : f + 1
}

/** Gaussian approximation by three box blurs (matches normalize.fast_blur). */
export function fastBlur(src: F32, w: number, h: number, sigma: number): F32 {
  let out = src
  for (const k of boxSizes(sigma)) if (k > 1) out = boxBlur(out, w, h, k)
  return out === src ? src.slice() : out
}

/** cv2.getGaussianKernel(ksize, sigma). */
export function gaussianKernel(ksize: number, sigma: number): Float64Array {
  const k = new Float64Array(ksize)
  const c = (ksize - 1) / 2
  let sum = 0
  for (let i = 0; i < ksize; i++) {
    k[i] = Math.exp(-((i - c) ** 2) / (2 * sigma * sigma))
    sum += k[i]
  }
  for (let i = 0; i < ksize; i++) k[i] /= sum
  return k
}

/** Separable convolution with reflect-101 border (float in, float out). */
export function sepConv(src: F32, w: number, h: number, kern: Float64Array): F32 {
  const r = (kern.length - 1) >> 1
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += kern[i + r] * src[row + reflect101(x + i, w)]
      tmp[row + x] = s
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += kern[i + r] * tmp[reflect101(y + i, h) * w + x]
      out[y * w + x] = s
    }
  }
  return out
}

/** cv2.GaussianBlur(u8, (0,0), sigma) — ksize = round(sigma*6+1)|1 for 8-bit images. */
export function gaussianBlurU8(src: U8, w: number, h: number, sigma: number): U8 {
  const ksize = Math.round(sigma * 6 + 1) | 1
  const f = sepConv(Float32Array.from(src), w, h, gaussianKernel(ksize, sigma))
  return toU8(f)
}

/** cv2.GaussianBlur(float, (0,0), sigma) — ksize = round(sigma*8+1)|1 for float images. */
export function gaussianBlurF32(src: F32, w: number, h: number, sigma: number): F32 {
  const ksize = Math.round(sigma * 8 + 1) | 1
  return sepConv(src, w, h, gaussianKernel(ksize, sigma))
}

export function toU8(f: F32): U8 {
  const out = new Uint8Array(f.length)
  for (let i = 0; i < f.length; i++) {
    const v = Math.floor(f[i] + 0.5)
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v
  }
  return out
}

/** normalize.flatten_background */
export function flattenBackground(gray: U8, w: number, h: number, sigmaFrac = 0.25, sigmaPx?: number): U8 {
  const g = new Float32Array(gray.length)
  for (let i = 0; i < g.length; i++) g[i] = gray[i] + 1
  const sigma = sigmaPx ?? Math.max(2, sigmaFrac * Math.max(w, h))
  const bg = fastBlur(g, w, h, sigma)
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < g.length; i++) {
    const v = g[i] / bg[i]
    g[i] = v
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const span = Math.max(hi - lo, 1e-6)
  const out = new Uint8Array(g.length)
  for (let i = 0; i < g.length; i++) out[i] = Math.floor(((g[i] - lo) / span) * 255 + 0.5)
  return out
}

/** normalize.guided_smooth — self-guided filter from box means. */
export function guidedSmooth(img: U8, w: number, h: number, r = 6, epsFrac = 0.15): U8 {
  const k = 2 * r + 1
  const I = Float32Array.from(img)
  const I2 = new Float32Array(I.length)
  for (let i = 0; i < I.length; i++) I2[i] = I[i] * I[i]
  const meanI = boxBlur(I, w, h, k)
  const corrI = boxBlur(I2, w, h, k)
  const eps = (epsFrac * 255) ** 2
  const a = new Float32Array(I.length)
  const b = new Float32Array(I.length)
  for (let i = 0; i < I.length; i++) {
    const v = corrI[i] - meanI[i] * meanI[i]
    a[i] = v / (v + eps)
    b[i] = meanI[i] - a[i] * meanI[i]
  }
  const ma = boxBlur(a, w, h, k)
  const mb = boxBlur(b, w, h, k)
  const out = new Uint8Array(I.length)
  for (let i = 0; i < I.length; i++) {
    const q = Math.floor(ma[i] * I[i] + mb[i] + 0.5)
    out[i] = q < 0 ? 0 : q > 255 ? 255 : q
  }
  return out
}

/** cv2.createCLAHE(clipLimit, (grid, grid)).apply(u8) — same tiling, clipping and interpolation. */
export function clahe(src: U8, w: number, h: number, clipLimit = 2.5, grid = 8): U8 {
  const tilesX = grid
  const tilesY = grid
  let ew = w
  let eh = h
  let ext = src
  if (w % tilesX !== 0 || h % tilesY !== 0) {
    // OpenCV pads by (tiles - size % tiles) on both axes, even when one axis already divides evenly.
    ew = w + tilesX - (w % tilesX)
    eh = h + tilesY - (h % tilesY)
    ext = new Uint8Array(ew * eh)
    for (let y = 0; y < eh; y++) {
      const sy = reflect101(y, h)
      for (let x = 0; x < ew; x++) ext[y * ew + x] = src[sy * w + reflect101(x, w)]
    }
  }
  const tw = ew / tilesX
  const th = eh / tilesY
  const area = tw * th
  const clip = Math.max(Math.trunc((clipLimit * area) / 256), 1)
  const lutScale = 255 / area
  const luts = new Uint8Array(tilesX * tilesY * 256)
  const hist = new Int32Array(256)
  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      hist.fill(0)
      for (let y = ty * th; y < (ty + 1) * th; y++) {
        const row = y * ew
        for (let x = tx * tw; x < (tx + 1) * tw; x++) hist[ext[row + x]]++
      }
      let clipped = 0
      for (let i = 0; i < 256; i++) {
        if (hist[i] > clip) {
          clipped += hist[i] - clip
          hist[i] = clip
        }
      }
      const batch = Math.trunc(clipped / 256)
      let residual = clipped - batch * 256
      for (let i = 0; i < 256; i++) hist[i] += batch
      if (residual !== 0) {
        const step = Math.max(Math.trunc(256 / residual), 1)
        for (let i = 0; i < 256 && residual > 0; i += step, residual--) hist[i]++
      }
      let sum = 0
      const base = (ty * tilesX + tx) * 256
      for (let i = 0; i < 256; i++) {
        sum += hist[i]
        const v = Math.round(sum * lutScale)
        luts[base + i] = v > 255 ? 255 : v
      }
    }
  }
  const out = new Uint8Array(w * h)
  const invTw = 1 / tw
  const invTh = 1 / th
  for (let y = 0; y < h; y++) {
    const tyf = y * invTh - 0.5
    let ty1 = Math.floor(tyf)
    let ty2 = ty1 + 1
    const ya = tyf - ty1
    ty1 = Math.max(ty1, 0)
    ty2 = Math.min(ty2, tilesY - 1)
    for (let x = 0; x < w; x++) {
      const txf = x * invTw - 0.5
      let tx1 = Math.floor(txf)
      let tx2 = tx1 + 1
      const xa = txf - tx1
      tx1 = Math.max(tx1, 0)
      tx2 = Math.min(tx2, tilesX - 1)
      const v = src[y * w + x]
      const l11 = luts[(ty1 * tilesX + tx1) * 256 + v]
      const l12 = luts[(ty1 * tilesX + tx2) * 256 + v]
      const l21 = luts[(ty2 * tilesX + tx1) * 256 + v]
      const l22 = luts[(ty2 * tilesX + tx2) * 256 + v]
      const res = (l11 * (1 - xa) + l12 * xa) * (1 - ya) + (l21 * (1 - xa) + l22 * xa) * ya
      const r = Math.round(res)
      out[y * w + x] = r > 255 ? 255 : r < 0 ? 0 : r
    }
  }
  return out
}

// ---- Morphology -------------------------------------------------------------------

/** 1-D running min/max (van Herk / Gil-Werman) along rows or columns; border pixels ignored. */
function runningExt(src: U8, w: number, h: number, k: number, horizontal: boolean, isMax: boolean): U8 {
  const out = new Uint8Array(w * h)
  const n = horizontal ? w : h
  const lines = horizontal ? h : w
  const r = k >> 1
  const pad = isMax ? 0 : 255
  const len = n + 2 * r
  const blocks = Math.ceil(len / k) * k
  const buf = new Uint8Array(blocks)
  const g = new Uint8Array(blocks)
  const hh = new Uint8Array(blocks)
  const pick = isMax ? (a: number, b: number) => (a > b ? a : b) : (a: number, b: number) => (a < b ? a : b)
  for (let l = 0; l < lines; l++) {
    buf.fill(pad)
    for (let i = 0; i < n; i++) buf[i + r] = horizontal ? src[l * w + i] : src[i * w + l]
    for (let s = 0; s < blocks; s += k) {
      g[s] = buf[s]
      for (let i = 1; i < k; i++) g[s + i] = pick(g[s + i - 1], buf[s + i])
      hh[s + k - 1] = buf[s + k - 1]
      for (let i = k - 2; i >= 0; i--) hh[s + i] = pick(hh[s + i + 1], buf[s + i])
    }
    for (let i = 0; i < n; i++) {
      // window [i, i+k-1] in padded coordinates
      const v = pick(hh[i], g[i + k - 1])
      if (horizontal) out[l * w + i] = v
      else out[i * w + l] = v
    }
  }
  return out
}

export function erodeRect(src: U8, w: number, h: number, k: number): U8 {
  return runningExt(runningExt(src, w, h, k, true, false), w, h, k, false, false)
}

export function dilateRect(src: U8, w: number, h: number, k: number): U8 {
  return runningExt(runningExt(src, w, h, k, true, true), w, h, k, false, true)
}

/** cv2.getStructuringElement(MORPH_ELLIPSE, (k, k)) as a list of [dy, dx] offsets. */
export function ellipseOffsets(k: number): [number, number][] {
  const r = k >> 1
  const c = r
  const offs: [number, number][] = []
  const invR2 = r ? 1 / (r * r) : 0
  for (let i = 0; i < k; i++) {
    const dy = i - r
    let j1 = 0
    let j2 = 0
    if (Math.abs(dy) <= r) {
      const dx = Math.round(c * Math.sqrt((r * r - dy * dy) * invR2))
      j1 = Math.max(c - dx, 0)
      j2 = Math.min(c + dx + 1, k)
    }
    for (let j = j1; j < j2; j++) offs.push([dy, j - c])
  }
  return offs
}

function morphMask(src: U8, w: number, h: number, offs: [number, number][], isMax: boolean): U8 {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = isMax ? 0 : 255
      for (const [dy, dx] of offs) {
        const yy = y + dy
        const xx = x + dx
        if (yy < 0 || yy >= h || xx < 0 || xx >= w) continue
        const s = src[yy * w + xx]
        if (isMax ? s > v : s < v) v = s
      }
      out[y * w + x] = v
    }
  }
  return out
}

export function openEllipse(src: U8, w: number, h: number, k: number): U8 {
  const o = ellipseOffsets(k)
  return morphMask(morphMask(src, w, h, o, false), w, h, o, true)
}

export function closeEllipse(src: U8, w: number, h: number, k: number): U8 {
  const o = ellipseOffsets(k)
  return morphMask(morphMask(src, w, h, o, true), w, h, o, false)
}

/** Histogram of a u8 image. */
export function histogram(src: U8): Int32Array {
  const hist = new Int32Array(256)
  for (let i = 0; i < src.length; i++) hist[src[i]]++
  return hist
}

/** OpenCV THRESH_OTSU threshold value. */
export function otsu(src: U8): number {
  const hist = histogram(src)
  const N = src.length
  const scale = 1 / N
  let mu = 0
  for (let i = 0; i < 256; i++) mu += i * hist[i]
  mu *= scale
  let mu1 = 0
  let q1 = 0
  let maxSigma = 0
  let maxVal = 0
  const FLT_EPS = 1.1920929e-7
  for (let i = 0; i < 256; i++) {
    const p = hist[i] * scale
    mu1 *= q1
    q1 += p
    const q2 = 1 - q1
    if (Math.min(q1, q2) < FLT_EPS || Math.max(q1, q2) > 1 - FLT_EPS) continue
    mu1 = (mu1 + i * p) / q1
    const mu2 = (mu - q1 * mu1) / q2
    const sigma = q1 * q2 * (mu1 - mu2) * (mu1 - mu2)
    if (sigma > maxSigma) {
      maxSigma = sigma
      maxVal = i
    }
  }
  return maxVal
}

/** np.percentile(u8_values, q) with linear interpolation, computed from the histogram. */
export function percentileU8(hist: Int32Array, n: number, q: number): number {
  const idx = (q / 100) * (n - 1)
  const lo = Math.floor(idx)
  const frac = idx - lo
  const a = nthValue(hist, lo)
  const b = frac > 0 ? nthValue(hist, Math.min(lo + 1, n - 1)) : a
  return a + (b - a) * frac
}

function nthValue(hist: Int32Array, k: number): number {
  let c = 0
  for (let v = 0; v < 256; v++) {
    c += hist[v]
    if (c > k) return v
  }
  return 255
}

/** Mean and population standard deviation. */
export function meanStd(src: U8): [number, number] {
  let s = 0
  let s2 = 0
  for (let i = 0; i < src.length; i++) {
    s += src[i]
    s2 += src[i] * src[i]
  }
  const m = s / src.length
  return [m, Math.sqrt(Math.max(0, s2 / src.length - m * m))]
}

// ---- Resizing ------------------------------------------------------------------------

/** cv2.resize with INTER_AREA for shrinking, INTER_LINEAR for enlarging (float, single channel). */
export function resize(src: F32, w: number, h: number, nw: number, nh: number): F32 {
  if (nw <= w && nh <= h) return resizeArea(src, w, h, nw, nh)
  return resizeLinear(src, w, h, nw, nh)
}

function areaTab(n: number, nn: number): { idx: Int32Array; wt: Float32Array; start: Int32Array; count: Int32Array } {
  const scale = n / nn
  const idx: number[] = []
  const wt: number[] = []
  const start = new Int32Array(nn)
  const count = new Int32Array(nn)
  for (let d = 0; d < nn; d++) {
    const fsx1 = d * scale
    const fsx2 = fsx1 + scale
    let sx2 = Math.floor(fsx2)
    sx2 = Math.min(sx2, n - 1)
    const sx1 = Math.min(Math.ceil(fsx1), sx2)
    const cellW = Math.min(scale, n - fsx1)
    start[d] = idx.length
    if (sx1 - fsx1 > 1e-3) {
      idx.push(sx1 - 1)
      wt.push((sx1 - fsx1) / cellW)
    }
    for (let s = sx1; s < sx2; s++) {
      idx.push(s)
      wt.push(1 / cellW)
    }
    if (fsx2 - sx2 > 1e-3) {
      idx.push(sx2)
      wt.push(Math.min(Math.min(fsx2 - sx2, 1), cellW) / cellW)
    }
    count[d] = idx.length - start[d]
  }
  return { idx: Int32Array.from(idx), wt: Float32Array.from(wt), start, count }
}

function resizeArea(src: F32, w: number, h: number, nw: number, nh: number): F32 {
  const tx = areaTab(w, nw)
  const ty = areaTab(h, nh)
  const tmp = new Float32Array(nw * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < nw; x++) {
      let s = 0
      for (let k = tx.start[x]; k < tx.start[x] + tx.count[x]; k++) s += src[y * w + Math.min(tx.idx[k], w - 1)] * tx.wt[k]
      tmp[y * nw + x] = s
    }
  }
  const out = new Float32Array(nw * nh)
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let s = 0
      for (let k = ty.start[y]; k < ty.start[y] + ty.count[y]; k++) s += tmp[Math.min(ty.idx[k], h - 1) * nw + x] * ty.wt[k]
      out[y * nw + x] = s
    }
  }
  return out
}

function resizeLinear(src: F32, w: number, h: number, nw: number, nh: number): F32 {
  const out = new Float32Array(nw * nh)
  const sx = w / nw
  const sy = h / nh
  for (let y = 0; y < nh; y++) {
    let fy = (y + 0.5) * sy - 0.5
    let y0 = Math.floor(fy)
    fy -= y0
    if (y0 < 0) {
      y0 = 0
      fy = 0
    }
    if (y0 >= h - 1) {
      y0 = h - 1
      fy = 0
    }
    const y1 = Math.min(y0 + 1, h - 1)
    for (let x = 0; x < nw; x++) {
      let fx = (x + 0.5) * sx - 0.5
      let x0 = Math.floor(fx)
      fx -= x0
      if (x0 < 0) {
        x0 = 0
        fx = 0
      }
      if (x0 >= w - 1) {
        x0 = w - 1
        fx = 0
      }
      const x1 = Math.min(x0 + 1, w - 1)
      const a = src[y0 * w + x0] * (1 - fx) + src[y0 * w + x1] * fx
      const b = src[y1 * w + x0] * (1 - fx) + src[y1 * w + x1] * fx
      out[y * nw + x] = a * (1 - fy) + b * fy
    }
  }
  return out
}

/** Crop a sub-rectangle from a u8 image. */
export function crop(src: U8, w: number, x: number, y: number, cw: number, ch: number): U8 {
  const out = new Uint8Array(cw * ch)
  for (let r = 0; r < ch; r++) out.set(src.subarray((y + r) * w + x, (y + r) * w + x + cw), r * cw)
  return out
}

// ---- Connected components ----------------------------------------------------------------

export interface Component {
  x: number
  y: number
  w: number
  h: number
  area: number
}

/** 8-connected components of non-zero pixels (two-pass union-find). */
export function connectedComponents(bin: U8, w: number, h: number): Component[] {
  const labels = new Int32Array(w * h)
  const parent: number[] = [0]
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]]
      a = parent[a]
    }
    return a
  }
  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb)
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!bin[i]) continue
      let l = 0
      const nb = [
        x > 0 ? labels[i - 1] : 0,
        y > 0 && x > 0 ? labels[i - w - 1] : 0,
        y > 0 ? labels[i - w] : 0,
        y > 0 && x < w - 1 ? labels[i - w + 1] : 0,
      ]
      for (const n of nb) if (n && (!l || n < l)) l = n
      if (!l) {
        l = parent.length
        parent.push(l)
      } else for (const n of nb) if (n && n !== l) union(l, n)
      labels[i] = l
    }
  }
  const map = new Map<number, Component>()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = labels[y * w + x]
      if (!l) continue
      const r = find(l)
      let c = map.get(r)
      if (!c) {
        c = { x, y, w: x, h: y, area: 0 } // w/h hold x2/y2 temporarily
        map.set(r, c)
      }
      c.area++
      if (x < c.x) c.x = x
      if (x > c.w) c.w = x
      if (y > c.h) c.h = y
    }
  }
  const out: Component[] = []
  for (const c of map.values()) out.push({ x: c.x, y: c.y, w: c.w - c.x + 1, h: c.h - c.y + 1, area: c.area })
  return out
}
