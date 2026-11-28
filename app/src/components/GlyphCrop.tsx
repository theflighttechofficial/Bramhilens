import { useEffect, useRef } from 'react'
import type { Views } from '../types'

/** Draws one glyph's region from the enhanced image into a small canvas. */
export function GlyphCrop({ views, bbox, size = 72 }: { views: Views; bbox: [number, number, number, number]; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const [x, y, w, h] = bbox
    const p = Math.max(2, Math.trunc(0.12 * Math.max(w, h)))
    const x0 = Math.max(0, x - p)
    const y0 = Math.max(0, y - p)
    const x1 = Math.min(views.w, x + w + p)
    const y1 = Math.min(views.h, y + h + p)
    const cw = x1 - x0
    const ch = y1 - y0
    const img = new ImageData(cw, ch)
    for (let r = 0; r < ch; r++) {
      for (let q = 0; q < cw; q++) {
        const v = views.enhancedGray[(y0 + r) * views.w + x0 + q]
        const j = (r * cw + q) * 4
        img.data[j] = img.data[j + 1] = img.data[j + 2] = v
        img.data[j + 3] = 255
      }
    }
    const tmp = document.createElement('canvas')
    tmp.width = cw
    tmp.height = ch
    tmp.getContext('2d')!.putImageData(img, 0, 0)
    const s = Math.min(size / cw, size / ch)
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#2b2520'
    ctx.fillRect(0, 0, size, size)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(tmp, (size - cw * s) / 2, (size - ch * s) / 2, cw * s, ch * s)
  }, [views, bbox, size])
  return <canvas ref={ref} className="crop" width={size} height={size} aria-hidden />
}
