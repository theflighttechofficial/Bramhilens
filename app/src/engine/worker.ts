// Reader worker: vision pipeline and GlyphNet classification off the main thread.
import { GlyphNet, softmax } from './glyphnet'
import { rgbaToGray } from './imgproc'
import { TILE } from './normalize'
import { processGray, type Polarity } from './process'
import { extraViews, needsMoreViews } from './tta'

const ctx = self as unknown as {
  postMessage: (msg: unknown, transfer?: Transferable[]) => void
  onmessage: ((e: MessageEvent) => void) | null
}

let net: Promise<GlyphNet> | null = null

type Msg =
  | { type: 'init'; id: number; modelUrl: string }
  | { type: 'vision'; id: number; rgba: ArrayBuffer; w: number; h: number; polarity: Polarity }
  | { type: 'classify'; id: number; tiles: ArrayBuffer; topK: number; thorough?: boolean }

ctx.onmessage = async (e: MessageEvent) => {
  const m = e.data as Msg
  try {
    if (m.type === 'init') {
      net ??= GlyphNet.load(m.modelUrl)
      await net
      ctx.postMessage({ id: m.id, ok: true })
    } else if (m.type === 'vision') {
      const t0 = performance.now()
      const gray = rgbaToGray(new Uint8Array(m.rgba), m.w, m.h)
      const r = processGray(gray, m.w, m.h, m.polarity, true, (stage) => ctx.postMessage({ id: m.id, progress: { stage } }))
      const transfer = [r.enhanced.buffer, r.binary.buffer, r.tiles.buffer, ...(r.relief ? [r.relief.buffer] : [])]
      ctx.postMessage({ id: m.id, ok: true, result: { ...r, ms: performance.now() - t0 } }, transfer as Transferable[])
    } else if (m.type === 'classify') {
      if (!net) throw new Error('Model not initialised')
      const model = await net
      const tiles = new Float32Array(m.tiles)
      const n = tiles.length / (TILE * TILE)
      const top: { idx: number[]; p: number[]; noise: number }[] = []
      const noiseIdx = model.labels.indexOf('noise')
      for (let i = 0; i < n; i++) {
        const tile = tiles.subarray(i * TILE * TILE, (i + 1) * TILE * TILE)
        const probs = softmax(model.forward(tile))
        if (m.thorough && needsMoreViews(probs, noiseIdx)) {
          const views = extraViews(tile)
          for (const v of views) {
            const pv = softmax(model.forward(v))
            for (let k = 0; k < probs.length; k++) probs[k] += pv[k]
          }
          for (let k = 0; k < probs.length; k++) probs[k] /= views.length + 1
        }
        // rank letters only; the "noise" output (not a letter) is reported separately
        const order = Array.from(probs.keys()).filter((k) => k !== noiseIdx).sort((a, b) => probs[b] - probs[a]).slice(0, m.topK)
        top.push({ idx: order, p: order.map((k) => probs[k]), noise: noiseIdx >= 0 ? probs[noiseIdx] : 0 })
        ctx.postMessage({ id: m.id, progress: { done: i + 1, total: n } })
      }
      ctx.postMessage({ id: m.id, ok: true, result: { top, labels: model.labels } })
    }
  } catch (err) {
    ctx.postMessage({ id: m.id, ok: false, error: (err as Error).message })
  }
}
