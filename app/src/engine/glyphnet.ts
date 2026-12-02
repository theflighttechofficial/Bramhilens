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
  private packed: (PackedConv | null)[]
  constructor(spec: ModelSpec, wts: Float32Array) {
    this.spec = spec
    this.wts = wts
    // Repack every convolution once so the inner loop reads its weights in order (see packConv).
    let c = spec.input[0]
    this.packed = spec.layers.map((L) => {
      if (L.type !== 'conv') return null
      const p = packConv(wts, L.w!, L.b!, c, L.out!)
      c = L.out!
      return p
    })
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
    const layers = this.spec.layers
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li]
      if (L.type === 'conv') {
        x = conv3x3(x, c, h, w, L.out!, this.packed[li]!, !!L.relu)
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

/** Convolution weights regrouped as [group of 4 output channels][input channel][tap 0..8][4]. */
interface PackedConv {
  w: Float32Array
  b: Float32Array
  groups: number
}

function packConv(W: Float32Array, wOff: number, bOff: number, cin: number, cout: number): PackedConv {
  const groups = Math.ceil(cout / 4)
  const w = new Float32Array(groups * cin * 36)
  const b = new Float32Array(groups * 4)
  for (let oc = 0; oc < cout; oc++) {
    const g = oc >> 2
    const o = oc & 3
    b[g * 4 + o] = W[bOff + oc]
    for (let ic = 0; ic < cin; ic++) {
      for (let t = 0; t < 9; t++) w[((g * cin + ic) * 9 + t) * 4 + o] = W[wOff + (oc * cin + ic) * 9 + t]
    }
  }
  return { w, b, groups }
}

/**
 * 3×3 convolution, stride 1, zero padding 1, CHW layout.
 *
 * Register-blocked: each step computes 4 output channels for 4 neighbouring pixels (16 sums kept in local
 * variables) from one zero-padded copy of the input, so the inner loop does no stores and reuses every input
 * value and weight it loads several times. About 2.4× faster than one channel plane at a time.
 */
function conv3x3(x: Float32Array, cin: number, h: number, w: number, cout: number, P: PackedConv,
  relu: boolean): Float32Array {
  const WP = w + 2
  const plane = (h + 2) * WP
  const xp = new Float32Array(cin * plane + 8)
  for (let ic = 0; ic < cin; ic++) {
    for (let y = 0; y < h; y++) xp.set(x.subarray((ic * h + y) * w, (ic * h + y + 1) * w), ic * plane + (y + 1) * WP + 1)
  }
  const n = h * w
  const out = new Float32Array(cout * n)
  for (let g = 0; g < P.groups; g++) {
    for (let y = 0; y < h; y++) {
      let xx = 0
      for (; xx + 4 <= w; xx += 4) block4(xp, P, g, cin, WP, plane, y, xx, out, n, w, cout, relu)
      for (; xx < w; xx++) block1(xp, P, g, cin, WP, plane, y, xx, out, n, w, cout, relu)
    }
  }
  return out
}

function block4(xp: Float32Array, P: PackedConv, g: number, cin: number, WP: number, plane: number, y: number,
  xx: number, out: Float32Array, n: number, w: number, cout: number, relu: boolean) {
  const pw = P.w
  const oc0 = g * 4
  const b0 = P.b[oc0]
  const b1 = P.b[oc0 + 1]
  const b2 = P.b[oc0 + 2]
  const b3 = P.b[oc0 + 3]
  let a0 = b0, a1 = b1, a2 = b2, a3 = b3 // pixel xx
  let c0 = b0, c1 = b1, c2 = b2, c3 = b3 // pixel xx + 1
  let d0 = b0, d1 = b1, d2 = b2, d3 = b3 // pixel xx + 2
  let e0 = b0, e1 = b1, e2 = b2, e3 = b3 // pixel xx + 3
  let wi = g * cin * 36
  let r = y * WP + xx
  for (let ic = 0; ic < cin; ic++) {
    for (let ky = 0; ky < 3; ky++) {
      const v0 = xp[r], v1 = xp[r + 1], v2 = xp[r + 2], v3 = xp[r + 3], v4 = xp[r + 4], v5 = xp[r + 5]
      let q0 = pw[wi], q1 = pw[wi + 1], q2 = pw[wi + 2], q3 = pw[wi + 3]
      a0 += q0 * v0; a1 += q1 * v0; a2 += q2 * v0; a3 += q3 * v0
      c0 += q0 * v1; c1 += q1 * v1; c2 += q2 * v1; c3 += q3 * v1
      d0 += q0 * v2; d1 += q1 * v2; d2 += q2 * v2; d3 += q3 * v2
      e0 += q0 * v3; e1 += q1 * v3; e2 += q2 * v3; e3 += q3 * v3
      q0 = pw[wi + 4]; q1 = pw[wi + 5]; q2 = pw[wi + 6]; q3 = pw[wi + 7]
      a0 += q0 * v1; a1 += q1 * v1; a2 += q2 * v1; a3 += q3 * v1
      c0 += q0 * v2; c1 += q1 * v2; c2 += q2 * v2; c3 += q3 * v2
      d0 += q0 * v3; d1 += q1 * v3; d2 += q2 * v3; d3 += q3 * v3
      e0 += q0 * v4; e1 += q1 * v4; e2 += q2 * v4; e3 += q3 * v4
      q0 = pw[wi + 8]; q1 = pw[wi + 9]; q2 = pw[wi + 10]; q3 = pw[wi + 11]
      a0 += q0 * v2; a1 += q1 * v2; a2 += q2 * v2; a3 += q3 * v2
      c0 += q0 * v3; c1 += q1 * v3; c2 += q2 * v3; c3 += q3 * v3
      d0 += q0 * v4; d1 += q1 * v4; d2 += q2 * v4; d3 += q3 * v4
      e0 += q0 * v5; e1 += q1 * v5; e2 += q2 * v5; e3 += q3 * v5
      wi += 12
      r += WP
    }
    r += plane - 3 * WP
  }
  if (relu) {
    if (a0 < 0) a0 = 0; if (a1 < 0) a1 = 0; if (a2 < 0) a2 = 0; if (a3 < 0) a3 = 0
    if (c0 < 0) c0 = 0; if (c1 < 0) c1 = 0; if (c2 < 0) c2 = 0; if (c3 < 0) c3 = 0
    if (d0 < 0) d0 = 0; if (d1 < 0) d1 = 0; if (d2 < 0) d2 = 0; if (d3 < 0) d3 = 0
    if (e0 < 0) e0 = 0; if (e1 < 0) e1 = 0; if (e2 < 0) e2 = 0; if (e3 < 0) e3 = 0
  }
  const o = oc0 * n + y * w + xx
  out[o] = a0; out[o + 1] = c0; out[o + 2] = d0; out[o + 3] = e0
  if (oc0 + 1 < cout) { const o1 = o + n; out[o1] = a1; out[o1 + 1] = c1; out[o1 + 2] = d1; out[o1 + 3] = e1 }
  if (oc0 + 2 < cout) { const o2 = o + 2 * n; out[o2] = a2; out[o2 + 1] = c2; out[o2 + 2] = d2; out[o2 + 3] = e2 }
  if (oc0 + 3 < cout) { const o3 = o + 3 * n; out[o3] = a3; out[o3 + 1] = c3; out[o3 + 2] = d3; out[o3 + 3] = e3 }
}

/** One pixel × 4 output channels: used for the last columns when the width is not a multiple of 4. */
function block1(xp: Float32Array, P: PackedConv, g: number, cin: number, WP: number, plane: number, y: number,
  xx: number, out: Float32Array, n: number, w: number, cout: number, relu: boolean) {
  const pw = P.w
  const oc0 = g * 4
  const acc = [P.b[oc0], P.b[oc0 + 1], P.b[oc0 + 2], P.b[oc0 + 3]]
  let wi = g * cin * 36
  let r = y * WP + xx
  for (let ic = 0; ic < cin; ic++) {
    for (let ky = 0; ky < 3; ky++) {
      for (let kx = 0; kx < 3; kx++) {
        const v = xp[r + kx]
        for (let k = 0; k < 4; k++) acc[k] += pw[wi + k] * v
        wi += 4
      }
      r += WP
    }
    r += plane - 3 * WP
  }
  for (let k = 0; k < 4 && oc0 + k < cout; k++) out[(oc0 + k) * n + y * w + xx] = relu && acc[k] < 0 ? 0 : acc[k]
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
