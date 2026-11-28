// GlyphNet inference in plain TypeScript — no WebAssembly, works on any browser or WebView.
// Weights come from training/export_web.py (BatchNorm folded into the convolutions).

export interface LayerSpec {
  type: 'conv' | 'maxpool' | 'gap' | 'linear'
  in?: number
  out?: number
  k?: number
  relu?: boolean
  w?: number // float offset into the weight buffer
  b?: number
}

export interface ModelSpec {
  name: string
  input: [number, number, number]
  layers: LayerSpec[]
  labels: string[]
}

export class GlyphNet {
  private spec: ModelSpec
  private wts: Float32Array
  constructor(spec: ModelSpec, wts: Float32Array) {
    this.spec = spec
    this.wts = wts
  }

  get labels() {
    return this.spec.labels
  }

  static async load(baseUrl: string): Promise<GlyphNet> {
    const [specRes, binRes] = await Promise.all([fetch(`${baseUrl}glyphnet.json`), fetch(`${baseUrl}glyphnet.bin`)])
    if (!specRes.ok || !binRes.ok) throw new Error('Model files missing')
    const spec = (await specRes.json()) as ModelSpec
    const wts = new Float32Array(await binRes.arrayBuffer())
    return new GlyphNet(spec, wts)
  }

  /** Forward one 48×48 tile (values 0..1). Returns logits. */
  forward(tile: Float32Array): Float32Array {
    let [c, h, w] = this.spec.input
    let x: Float32Array = tile
    for (const L of this.spec.layers) {
      if (L.type === 'conv') {
        x = conv3x3(x, c, h, w, L.out!, this.wts, L.w!, L.b!, !!L.relu)
        c = L.out!
      } else if (L.type === 'maxpool') {
        x = maxpool2(x, c, h, w)
        h >>= 1
        w >>= 1
      } else if (L.type === 'gap') {
        const o = new Float32Array(c)
        const n = h * w
        for (let i = 0; i < c; i++) {
          let s = 0
          for (let j = 0; j < n; j++) s += x[i * n + j]
          o[i] = s / n
        }
        x = o
        h = w = 1
      } else if (L.type === 'linear') {
        const o = new Float32Array(L.out!)
        for (let i = 0; i < L.out!; i++) {
          let s = this.wts[L.b! + i]
          const off = L.w! + i * L.in!
          for (let j = 0; j < L.in!; j++) s += this.wts[off + j] * x[j]
          o[i] = s
        }
        x = o
      }
    }
    return x
  }
}

/** 3×3 convolution, stride 1, zero padding 1, CHW layout. Four output channels per pass. */
function conv3x3(x: Float32Array, cin: number, h: number, w: number, cout: number, W: Float32Array,
  wOff: number, bOff: number, relu: boolean): Float32Array {
  const n = h * w
  const out = new Float32Array(cout * n)
  for (let oc = 0; oc < cout; oc += 4) {
    const g = Math.min(4, cout - oc)
    const o0 = oc * n
    const o1 = o0 + n
    const o2 = o1 + n
    const o3 = o2 + n
    for (let k = 0; k < g; k++) {
      const bias = W[bOff + oc + k]
      out.fill(bias, (oc + k) * n, (oc + k + 1) * n)
    }
    for (let ic = 0; ic < cin; ic++) {
      const xi = ic * n
      for (let ky = 0; ky < 3; ky++) {
        const dy = ky - 1
        const y0 = dy < 0 ? 1 : 0
        const y1 = dy > 0 ? h - 1 : h
        for (let kx = 0; kx < 3; kx++) {
          const t = ky * 3 + kx
          const w0 = W[wOff + ((oc) * cin + ic) * 9 + t]
          const w1 = g > 1 ? W[wOff + ((oc + 1) * cin + ic) * 9 + t] : 0
          const w2 = g > 2 ? W[wOff + ((oc + 2) * cin + ic) * 9 + t] : 0
          const w3 = g > 3 ? W[wOff + ((oc + 3) * cin + ic) * 9 + t] : 0
          const dx = kx - 1
          const x0 = dx < 0 ? 1 : 0
          const x1 = dx > 0 ? w - 1 : w
          if (g === 4) {
            for (let y = y0; y < y1; y++) {
              const r = y * w
              const ir = xi + (y + dy) * w + dx
              for (let xx = x0; xx < x1; xx++) {
                const v = x[ir + xx]
                const p = r + xx
                out[o0 + p] += w0 * v
                out[o1 + p] += w1 * v
                out[o2 + p] += w2 * v
                out[o3 + p] += w3 * v
              }
            }
          } else {
            const ws = [w0, w1, w2, w3]
            for (let k = 0; k < g; k++) {
              const wk = ws[k]
              const ob = (oc + k) * n
              for (let y = y0; y < y1; y++) {
                const r = y * w
                const ir = xi + (y + dy) * w + dx
                for (let xx = x0; xx < x1; xx++) out[ob + r + xx] += wk * x[ir + xx]
              }
            }
          }
        }
      }
    }
    if (relu) for (let i = o0; i < o0 + g * n; i++) if (out[i] < 0) out[i] = 0
  }
  return out
}

function maxpool2(x: Float32Array, c: number, h: number, w: number): Float32Array {
  const oh = h >> 1
  const ow = w >> 1
  const out = new Float32Array(c * oh * ow)
  for (let ch = 0; ch < c; ch++) {
    const ib = ch * h * w
    const ob = ch * oh * ow
    for (let y = 0; y < oh; y++) {
      for (let xx = 0; xx < ow; xx++) {
        const i = ib + 2 * y * w + 2 * xx
        out[ob + y * ow + xx] = Math.max(x[i], x[i + 1], x[i + w], x[i + w + 1])
      }
    }
  }
  return out
}

export function softmax(logits: Float32Array): Float32Array {
  let m = -Infinity
  for (const v of logits) if (v > m) m = v
  const out = new Float32Array(logits.length)
  let s = 0
  for (let i = 0; i < logits.length; i++) {
    out[i] = Math.exp(logits[i] - m)
    s += out[i]
  }
  for (let i = 0; i < out.length; i++) out[i] /= s
  return out
}
