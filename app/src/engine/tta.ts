// "Thorough" reading: classify an unsure letter tile again under small rotations and average the probabilities
// (test-time augmentation). Carvers and photos rarely hold letters perfectly upright, and the average of a few
// slightly turned views is steadier than any single one.
import { TILE } from './normalize'

/** Rotate a TILE×TILE tile about its centre (bilinear, zero fill). */
export function rotateTile(src: Float32Array, degrees: number): Float32Array {
  const out = new Float32Array(TILE * TILE)
  const a = (degrees * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const c = (TILE - 1) / 2
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      // inverse mapping: where in the source does this output pixel come from?
      const dx = x - c
      const dy = y - c
      const sx = cos * dx + sin * dy + c
      const sy = -sin * dx + cos * dy + c
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const fx = sx - x0
      const fy = sy - y0
      let v = 0
      if (x0 >= 0 && y0 >= 0 && x0 < TILE && y0 < TILE) v += src[y0 * TILE + x0] * (1 - fx) * (1 - fy)
      if (x0 + 1 >= 0 && y0 >= 0 && x0 + 1 < TILE && y0 < TILE) v += src[y0 * TILE + x0 + 1] * fx * (1 - fy)
      if (x0 >= 0 && y0 + 1 >= 0 && x0 < TILE && y0 + 1 < TILE) v += src[(y0 + 1) * TILE + x0] * (1 - fx) * fy
      if (x0 + 1 >= 0 && y0 + 1 >= 0 && x0 + 1 < TILE && y0 + 1 < TILE) v += src[(y0 + 1) * TILE + x0 + 1] * fx * fy
      out[y * TILE + x] = v
    }
  }
  return out
}

/** Extra views read in thorough mode, in degrees. The tile itself is always read first. */
export const THOROUGH_ANGLES = [6, -6]

/**
 * Thorough mode re-reads a tile only when the first view is unsure: its best letter is below this and it is not
 * clearly noise either. On the held-out real test sets this gives exactly the accuracy of re-reading every tile
 * (training/eval_real.py) while skipping the extra work for most clear letters.
 */
export const THOROUGH_SURE = 0.9

export function extraViews(tile: Float32Array): Float32Array[] {
  return THOROUGH_ANGLES.map((deg) => rotateTile(tile, deg))
}

/** Should thorough mode read more views of this tile? `probs` are the first view's probabilities. */
export function needsMoreViews(probs: Float32Array, noiseIdx: number): boolean {
  if (noiseIdx >= 0 && probs[noiseIdx] >= THOROUGH_SURE) return false
  for (let k = 0; k < probs.length; k++) if (k !== noiseIdx && probs[k] >= THOROUGH_SURE) return false
  return true
}
