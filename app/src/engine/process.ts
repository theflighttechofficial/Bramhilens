// Vision half of the pipeline (port of pipeline.read_image up to classification).
import { crop, type U8 } from './imgproc'
import { binarize, enhanceGray, globalPolarity, reliefMap } from './enhance'
import { prepareGlyph, TILE } from './normalize'
import { findBoxes, groupLines, wordBreaks } from './segment'

export type Polarity = 'auto' | 'dark' | 'light'

export interface GlyphBox {
  bbox: [number, number, number, number]
  wordEnd: boolean
}

export interface VisionResult {
  w: number
  h: number
  enhanced: U8
  binary: U8
  relief?: U8
  darkStrokes: boolean
  lines: GlyphBox[][]
  tiles: Float32Array // N × 48 × 48, reading order
}

export type Stage = 'enhance' | 'segment' | 'prepare' | 'classify' | 'explain'

export function processGray(
  gray: U8, w: number, h: number, polarity: Polarity = 'auto', withRelief = true,
  onStage?: (s: Stage) => void,
): VisionResult {
  onStage?.('enhance')
  const enhanced = enhanceGray(gray, w, h)
  const darkStrokes = polarity === 'auto' ? globalPolarity(enhanced, w, h) : polarity === 'dark'
  onStage?.('segment')
  const binary = binarize(enhanced, w, h, darkStrokes)
  const lines = groupLines(findBoxes(binary, w, h))
  onStage?.('prepare')
  const flat = lines.flat()
  const tiles = new Float32Array(flat.length * TILE * TILE)
  flat.forEach((b, i) => {
    const p = b.pad(Math.max(2, Math.trunc(0.12 * Math.max(b.w, b.h))), w, h)
    const c = crop(enhanced, w, p.x, p.y, p.w, p.h)
    tiles.set(prepareGlyph(c, p.w, p.h, darkStrokes), i * TILE * TILE)
  })
  const out: GlyphBox[][] = lines.map((line) => {
    const br = wordBreaks(line)
    return line.map((b, i) => ({ bbox: b.toList(), wordEnd: br[i] }))
  })
  return { w, h, enhanced, binary, relief: withRelief ? reliefMap(enhanced, w, h) : undefined, darkStrokes, lines: out, tiles }
}
