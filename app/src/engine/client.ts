// Main-thread API for the on-device reader: decode → vision worker → classifier pool → Reading.
import type { Alt, Glyph, Reading, Views } from '../types'
import { BY_LABEL } from '../lib/brahmi'
import { NOISE, recomputeText } from '../lib/reading'
import { explainOffline } from './explain'
import type { Polarity, Stage, VisionResult } from './process'

export const MAX_SIDE = 1600
export const UNCERTAIN = 0.45
export const ENGINE = 'kalmozhi-web-0.2'

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void; onProgress?: (p: any) => void }

class EngineWorker {
  private w: Worker
  private seq = 0
  private pending = new Map<number, Pending>()
  ready: Promise<void>

  constructor(modelUrl: string) {
    this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.w.onmessage = (e) => {
      const { id, ok, result, error, progress } = e.data
      const p = this.pending.get(id)
      if (!p) return
      if (progress) return p.onProgress?.(progress)
      this.pending.delete(id)
      if (ok) p.resolve(result)
      else p.reject(new Error(error))
    }
    this.w.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || 'Worker crashed'))
      this.pending.clear()
    }
    this.ready = this.call({ type: 'init', modelUrl })
  }

  call<T = any>(msg: Record<string, unknown>, transfer: Transferable[] = [], onProgress?: (p: any) => void): Promise<T> {
    const id = ++this.seq
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress })
      this.w.postMessage({ ...msg, id }, transfer)
    })
  }
}

let pool: EngineWorker[] | null = null

function modelUrl() {
  return new URL('model/', document.baseURI).href
}

export function getPool(): EngineWorker[] {
  if (!pool) {
    const cores = navigator.hardwareConcurrency || 2
    const n = Math.max(1, Math.min(4, cores - 1))
    pool = Array.from({ length: n }, () => new EngineWorker(modelUrl()))
  }
  return pool
}

/** Starts the workers and loads the model; resolves when the reader can work offline. */
export async function warmUp(): Promise<void> {
  await Promise.all(getPool().map((w) => w.ready))
}

export interface Progress {
  stage: Stage | 'decode' | 'done'
  fraction: number // 0..1 overall
}

const STAGE_FRACTION: Record<string, number> = { decode: 0.03, enhance: 0.1, segment: 0.3, prepare: 0.4, classify: 0.45, explain: 0.97, done: 1 }

/** Decode a photo (EXIF-aware) and scale it so the long side is at most MAX_SIDE. */
export async function decodeToCanvas(src: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap | HTMLImageElement
  try {
    bmp = await createImageBitmap(src, { imageOrientation: 'from-image' })
  } catch {
    bmp = await new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = () => rej(new Error('This file is not an image the browser can open.'))
      img.src = URL.createObjectURL(src)
    })
  }
  const bw = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width
  const bh = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height
  if (!bw || !bh) throw new Error('The image is empty.')
  const s = Math.min(1, MAX_SIDE / Math.max(bw, bh))
  const c = document.createElement('canvas')
  c.width = Math.round(bw * s)
  c.height = Math.round(bh * s)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  if ('close' in bmp) bmp.close()
  return c
}

function grayToUrl(g: Uint8Array, w: number, h: number): Promise<string> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    img.data[j] = img.data[j + 1] = img.data[j + 2] = g[i]
    img.data[j + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvasUrl(c)
}

function canvasUrl(c: HTMLCanvasElement, type = 'image/jpeg', q = 0.88): Promise<string> {
  return new Promise((res) => c.toBlob((b) => res(URL.createObjectURL(b!)), type, q))
}

export function canvasBlob(c: HTMLCanvasElement, type = 'image/jpeg', q = 0.9): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Encoding failed'))), type, q))
}

async function vision(canvas: HTMLCanvasElement, polarity: Polarity, onStage: (s: Stage) => void): Promise<VisionResult & { ms: number }> {
  const workers = getPool()
  await workers[0].ready
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const rgba = data.buffer.slice(0)
  return workers[0].call({ type: 'vision', rgba, w: canvas.width, h: canvas.height, polarity }, [rgba], (p) => onStage(p.stage))
}

async function classify(tiles: Float32Array, onDone: (done: number, total: number) => void) {
  const workers = getPool()
  await Promise.all(workers.map((w) => w.ready))
  const n = tiles.length / 2304
  if (!n) return { top: [] as { idx: number[]; p: number[] }[], labels: [] as string[] }
  const parts = Math.min(workers.length, n)
  const per = Math.ceil(n / parts)
  const counts = new Array(parts).fill(0)
  const results = await Promise.all(
    Array.from({ length: parts }, (_, k) => {
      const chunk = tiles.slice(k * per * 2304, Math.min(n, (k + 1) * per) * 2304)
      return workers[k].call<{ top: { idx: number[]; p: number[] }[]; labels: string[] }>(
        { type: 'classify', tiles: chunk.buffer, topK: 5 }, [chunk.buffer],
        (p) => {
          counts[k] = p.done
          onDone(counts.reduce((a, b) => a + b, 0), n)
        },
      )
    }),
  )
  return { top: results.flatMap((r) => r.top), labels: results[0].labels }
}

function info(label: string) {
  const g = BY_LABEL[label]
  return g ? { label, brahmi: g.brahmi, tamil: g.tamil, iso: g.iso } : { label, brahmi: '?', tamil: '?', iso: '?' }
}

/** Full offline read of a photo. */
export async function readCanvas(canvas: HTMLCanvasElement, polarity: Polarity, onProgress?: (p: Progress) => void):
  Promise<{ reading: Reading; views: Views }> {
  const t0 = performance.now()
  const report = (stage: Progress['stage'], f?: number) => onProgress?.({ stage, fraction: f ?? STAGE_FRACTION[stage] })
  report('decode')
  const v = await vision(canvas, polarity, (s) => report(s))
  report('classify')
  const { top, labels } = await classify(v.tiles, (d, n) => report('classify', 0.45 + 0.5 * (d / n)))
  report('explain')
  let k = 0
  const lines = v.lines.map((line) => ({
    glyphs: line.map((gb): Glyph => {
      const t = top[k++]
      const best = labels[t.idx[0]]
      const alts: Alt[] = t.idx.slice(1).map((ix, j) => ({ ...info(labels[ix]), confidence: t.p[j + 1] }))
      return { ...info(best), bbox: gb.bbox, confidence: t.p[0], uncertain: t.p[0] < UNCERTAIN, hidden: t.p[0] < NOISE, alternatives: alts, wordEnd: gb.wordEnd, predicted: best }
    }),
  }))
  const base: Reading = {
    size: [v.w, v.h], darkStrokes: v.darkStrokes, polarity, lines,
    text: { brahmi: '', tamil: '', iso: '', marked: '' },
    stats: { glyphs: 0, meanConfidence: 0, uncertain: 0, hidden: 0, ms: 0 },
    explanation: explainOffline('', 1), engine: ENGINE,
  }
  const reading = recomputeText(base)
  reading.explanation = explainOffline(reading.text.tamil, reading.stats.meanConfidence)
  reading.stats.ms = Math.round(performance.now() - t0)
  const [original, enhanced, relief, binary] = await Promise.all([
    canvasUrl(canvas),
    grayToUrl(v.enhanced, v.w, v.h),
    v.relief ? grayToUrl(v.relief, v.w, v.h) : Promise.resolve(''),
    grayToUrl(v.binary, v.w, v.h),
  ])
  report('done')
  return { reading, views: { original, enhanced, relief, binary, enhancedGray: v.enhanced, w: v.w, h: v.h } }
}

/** Rebuild display views for a saved reading (keeps the saved glyphs and corrections). */
export async function viewsFor(canvas: HTMLCanvasElement, polarity: Polarity): Promise<Views> {
  const v = await vision(canvas, polarity, () => undefined)
  const [original, enhanced, relief, binary] = await Promise.all([
    canvasUrl(canvas), grayToUrl(v.enhanced, v.w, v.h), v.relief ? grayToUrl(v.relief, v.w, v.h) : Promise.resolve(''), grayToUrl(v.binary, v.w, v.h),
  ])
  return { original, enhanced, relief, binary, enhancedGray: v.enhanced, w: v.w, h: v.h }
}

export function revokeViews(v: Views | null) {
  if (!v) return
  for (const u of [v.original, v.enhanced, v.relief, v.binary]) if (u) URL.revokeObjectURL(u)
}

/** PNG crop of a glyph (with margin) from a canvas — used for correction training data. */
export async function cropGlyph(canvas: HTMLCanvasElement, bbox: [number, number, number, number]): Promise<Blob> {
  const [x, y, w, h] = bbox
  const p = Math.max(2, Math.trunc(0.12 * Math.max(w, h)))
  const x0 = Math.max(0, x - p)
  const y0 = Math.max(0, y - p)
  const x1 = Math.min(canvas.width, x + w + p)
  const y1 = Math.min(canvas.height, y + h + p)
  const c = document.createElement('canvas')
  c.width = x1 - x0
  c.height = y1 - y0
  c.getContext('2d')!.drawImage(canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height)
  return canvasBlob(c, 'image/png')
}
