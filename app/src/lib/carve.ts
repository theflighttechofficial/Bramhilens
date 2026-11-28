// "Carve it": renders Brahmi text as a photo-like stone carving on a canvas, entirely offline.
// The look follows the synthetic generator the recogniser was trained on (backend/kalmozhi/synth.py):
// each akshara is drawn on its own with Noto Sans Brahmi, the strokes become grooves in a noisy height
// field, and the surface is lit from one side. Because of that, the reader can read the result back.
import { fastBlur, type F32 } from '../engine/imgproc'
import { splitAksharas } from './brahmi'

export type StoneStyle = 'granite' | 'sandstone' | 'laterite' | 'chalk' | 'potsherd'

export const STONE_STYLES: { id: StoneStyle; label: string; hint: string }[] = [
  { id: 'granite', label: 'Granite cave', hint: 'Grey rock like the Mangulam cave beds' },
  { id: 'sandstone', label: 'Sandstone', hint: 'Warm, sunlit rock face' },
  { id: 'laterite', label: 'Laterite', hint: 'Iron-red rock' },
  { id: 'chalk', label: 'Chalk-filled', hint: 'How epigraphers make faint letters readable' },
  { id: 'potsherd', label: 'Potsherd', hint: 'Scratched on a pot, like the Keeladi sherds' },
]

type RGB = [number, number, number]
const PALETTE: Record<StoneStyle, { dark: RGB; light: RGB; chalk: boolean; groove: number; rough: number; speckle: number }> = {
  granite: { dark: [24, 23, 24], light: [190, 184, 176], chalk: false, groove: 0.32, rough: 0.45, speckle: 0.05 },
  sandstone: { dark: [70, 46, 28], light: [236, 202, 152], chalk: false, groove: 0.28, rough: 0.35, speckle: 0.015 },
  laterite: { dark: [52, 20, 14], light: [206, 122, 84], chalk: false, groove: 0.3, rough: 0.5, speckle: 0.03 },
  chalk: { dark: [28, 28, 30], light: [128, 122, 116], chalk: true, groove: 0.8, rough: 0.45, speckle: 0.03 },
  potsherd: { dark: [78, 32, 18], light: [218, 140, 96], chalk: false, groove: 0.34, rough: 0.22, speckle: 0.01 },
}

export interface CarveOptions {
  style: StoneStyle
  seed?: number
  /** drop word spaces, as the ancient carvers did */
  ancient?: boolean
  glyphPx?: number
  maxPerLine?: number
}

export interface Carving {
  canvas: HTMLCanvasElement
  /** the same carving without any backdrop around the stone, for the reader */
  readable: HTMLCanvasElement
  /** the lettered area, for reading the carving back without the stone's edges */
  textRect: [number, number, number, number]
  polarity: 'dark' | 'light'
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fractal value noise in [0, 1]. */
function fbm(w: number, h: number, rnd: () => number, scales: number[], weights: number[]): F32 {
  const out = new Float32Array(w * h)
  scales.forEach((cell, o) => {
    const gw = Math.ceil(w / cell) + 2
    const gh = Math.ceil(h / cell) + 2
    const grid = new Float32Array(gw * gh)
    for (let i = 0; i < grid.length; i++) grid[i] = rnd()
    const wt = weights[o]
    for (let y = 0; y < h; y++) {
      const gy = y / cell
      const y0 = Math.floor(gy)
      let ty = gy - y0
      ty = ty * ty * (3 - 2 * ty)
      for (let x = 0; x < w; x++) {
        const gx = x / cell
        const x0 = Math.floor(gx)
        let tx = gx - x0
        tx = tx * tx * (3 - 2 * tx)
        const i = y0 * gw + x0
        const a = grid[i] + (grid[i + 1] - grid[i]) * tx
        const b = grid[i + gw] + (grid[i + gw + 1] - grid[i + gw]) * tx
        out[y * w + x] += (a + (b - a) * ty) * wt
      }
    }
  })
  return out
}

function gauss(rnd: () => number) {
  return Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())
}

export async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('64px "Noto Sans Brahmi"', '\u{11013}'),
      document.fonts.load('600 32px "Noto Serif Tamil"', 'த'),
      document.fonts.load('500 32px "Fraunces"', 'B'),
    ])
  } catch {
    /* fall back to whatever is available */
  }
}

/** Split Brahmi text into carved lines of at most maxPerLine aksharas, breaking at spaces when possible. */
export function wrapUnits(brahmi: string, maxPerLine: number, ancient: boolean): string[][] {
  const lines: string[][] = []
  for (const raw of brahmi.split('\n')) {
    const words = raw.split(/\s+/).filter(Boolean).map((w) => splitAksharas(w))
    let cur: string[] = []
    for (const units of words) {
      let u = units
      while (u.length > maxPerLine) {
        if (cur.length) {
          lines.push(cur)
          cur = []
        }
        lines.push(u.slice(0, maxPerLine))
        u = u.slice(maxPerLine)
      }
      const need = cur.length ? cur.length + (ancient ? 0 : 1) + u.length : u.length
      if (cur.length && need > maxPerLine) {
        lines.push(cur)
        cur = []
      }
      if (cur.length && !ancient) cur.push(' ')
      cur.push(...u)
    }
    if (cur.length) lines.push(cur)
  }
  return lines
}

export async function carveBrahmi(brahmi: string, opts: CarveOptions): Promise<Carving> {
  await ensureFonts()
  const pal = PALETTE[opts.style]
  const rnd = mulberry32(opts.seed ?? 7)
  const units = wrapUnits(brahmi, opts.maxPerLine ?? 8, !!opts.ancient)
  let px = opts.glyphPx ?? 96
  const meas = document.createElement('canvas').getContext('2d')!

  // layout (shrink the letters if a line would be too wide)
  type Placed = { u: string; x: number; y: number; rot: number }
  let placed: Placed[] = []
  let W = 0
  let H = 0
  let margin = 0
  for (let attempt = 0; attempt < 4; attempt++) {
    meas.font = `${px}px "Noto Sans Brahmi"`
    margin = Math.round(px * 0.9)
    const lineH = Math.round(px * 1.6)
    placed = []
    let maxW = 0
    units.forEach((line, li) => {
      let x = 0
      const yc = margin + li * lineH + lineH / 2
      for (const u of line) {
        if (u === ' ') {
          x += px * (0.5 + 0.3 * rnd())
          continue
        }
        const w = meas.measureText(u).width
        placed.push({ u, x: margin + x, y: yc + (rnd() - 0.5) * px * 0.14, rot: (rnd() - 0.5) * 0.08 })
        x += w + px * (0.18 + 0.14 * rnd())
      }
      maxW = Math.max(maxW, x - px * 0.18)
    })
    W = Math.max(Math.round(maxW + 2 * margin), Math.round(px * 5))
    H = Math.round(units.length * lineH + 2 * margin)
    if (W <= 1500 || px < 48) break
    px = Math.floor(px * (1500 / W) * 0.98)
  }
  if (!placed.length) throw new Error('Nothing to carve yet.')

  // glyph mask
  const mc = document.createElement('canvas')
  mc.width = W
  mc.height = H
  const m = mc.getContext('2d')!
  m.fillStyle = '#000'
  m.fillRect(0, 0, W, H)
  m.fillStyle = '#fff'
  m.font = `${px}px "Noto Sans Brahmi"`
  m.textBaseline = 'middle'
  for (const p of placed) {
    m.save()
    m.translate(p.x, p.y)
    m.rotate(p.rot)
    m.fillText(p.u, 0, 0)
    m.restore()
  }
  const md = m.getImageData(0, 0, W, H).data
  const n = W * H
  let mask: F32 = new Float32Array(n)
  for (let i = 0; i < n; i++) mask[i] = md[i * 4] / 255

  const tex = fbm(W, H, rnd, [W / 2.5, W / 7, W / 20, 18, 6], [0.38, 0.26, 0.17, 0.12, 0.07])
  const wear = fbm(W, H, rnd, [px * 0.35, px * 0.12], [0.6, 0.4])
  // worn strokes: thin out the groove where the weathering noise is high
  for (let i = 0; i < n; i++) if (wear[i] > 0.78) mask[i] *= 0.55
  mask = fastBlur(mask, W, H, Math.max(0.6, px / 120))
  const depth = fastBlur(mask, W, H, Math.max(1.2, px / 30))

  const heightF = new Float32Array(n)
  for (let i = 0; i < n; i++) heightF[i] = pal.rough * 0.35 * tex[i] - depth[i] * 0.95
  const az = (-135 + (rnd() - 0.5) * 40) * (Math.PI / 180)
  const el = 0.6 + rnd() * 0.25
  const lx = Math.cos(az) * Math.cos(el)
  const ly = Math.sin(az) * Math.cos(el)
  const lz = Math.sin(el)
  const k = Math.max(6, px / 6)

  const lum = new Float32Array(n)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const gx = (heightF[x < W - 1 ? i + 1 : i] - heightF[x > 0 ? i - 1 : i]) * 0.5 * k
      const gy = (heightF[y < H - 1 ? i + W : i] - heightF[y > 0 ? i - W : i]) * 0.5 * k
      const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1)
      const lam = (-gx * lx - gy * ly + lz) * inv
      let albedo = 0.52 + 0.4 * tex[i]
      if (rnd() < pal.speckle) albedo += (rnd() - 0.5) * 0.5
      let v = albedo * (0.25 + 0.95 * Math.max(0, lam))
      if (pal.chalk) v = v + (0.97 - v) * Math.min(1, depth[i] * pal.groove * 1.6)
      else v -= depth[i] * pal.groove
      lum[i] = v
    }
  }

  // stains and a crack or two
  const extra = document.createElement('canvas')
  extra.width = W
  extra.height = H
  const e = extra.getContext('2d')!
  e.fillStyle = '#000'
  e.fillRect(0, 0, W, H)
  const stains = opts.style === 'potsherd' ? 1 : 2
  for (let s = 0; s < stains; s++) {
    const r = H * (0.2 + rnd() * 0.35)
    const g = e.createRadialGradient(rnd() * W, rnd() * H, 0, rnd() * W, rnd() * H, r)
    g.addColorStop(0, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    e.fillStyle = g
    e.fillRect(0, 0, W, H)
  }
  if (opts.style === 'granite' || opts.style === 'laterite') {
    e.strokeStyle = 'rgba(255,255,255,0.55)'
    e.lineWidth = 1
    e.beginPath()
    let x = rnd() * W
    let y = rnd() < 0.5 ? 0 : H
    e.moveTo(x, y)
    for (let s = 0; s < 6; s++) {
      x += (rnd() - 0.4) * W * 0.18
      y += (y < H / 2 ? 1 : -1) * H * (0.1 + rnd() * 0.15)
      e.lineTo(x, y)
    }
    e.stroke()
  }
  const ed = e.getImageData(0, 0, W, H).data

  // shard outline for the potsherd style
  let shard: Uint8ClampedArray | null = null
  if (opts.style === 'potsherd') {
    const sc = document.createElement('canvas')
    sc.width = W
    sc.height = H
    const s = sc.getContext('2d')!
    s.fillStyle = '#fff'
    s.beginPath()
    const pts = 11
    for (let p = 0; p < pts; p++) {
      const a = (p / pts) * Math.PI * 2
      const jr = 0.9 + rnd() * 0.12
      const xx = W / 2 + Math.cos(a) * (W / 2) * jr * 0.99
      const yy = H / 2 + Math.sin(a) * (H / 2) * jr * 0.99
      if (p === 0) s.moveTo(xx, yy)
      else s.lineTo(xx, yy)
    }
    s.closePath()
    s.fill()
    shard = s.getImageData(0, 0, W, H).data
  }

  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const o = out.getContext('2d')!
  const img = o.createImageData(W, H)
  const d = img.data
  const plainImg = shard ? o.createImageData(W, H) : null
  const [dr, dg, db] = pal.dark
  const [lr, lg, lb] = pal.light
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      let v = lum[i] - (ed[i * 4] / 255) * 0.14 + gauss(rnd) * 0.018
      const vx = x / W - 0.5
      const vy = y / H - 0.5
      v *= 1 - 0.55 * (vx * vx + vy * vy)
      v = Math.min(1, Math.max(0, v))
      const tint = (tex[i] - 0.5) * 0.12
      d[i * 4] = dr + (lr - dr) * v * (1 + tint)
      d[i * 4 + 1] = dg + (lg - dg) * v
      d[i * 4 + 2] = db + (lb - db) * v * (1 - tint)
      d[i * 4 + 3] = 255
      if (shard && plainImg) {
        const pd = plainImg.data
        pd[i * 4] = d[i * 4]
        pd[i * 4 + 1] = d[i * 4 + 1]
        pd[i * 4 + 2] = d[i * 4 + 2]
        pd[i * 4 + 3] = 255
        const inside = shard[i * 4] / 255
        if (inside < 1) {
          // dark museum backdrop outside the sherd, with a thin broken edge
          const bg = 26
          d[i * 4] = bg + (d[i * 4] - bg) * inside
          d[i * 4 + 1] = bg + (d[i * 4 + 1] - bg) * inside
          d[i * 4 + 2] = bg + 2 + (d[i * 4 + 2] - bg) * inside
        }
      }
    }
  }
  o.putImageData(img, 0, 0)
  let readable = out
  if (plainImg) {
    readable = document.createElement('canvas')
    readable.width = W
    readable.height = H
    readable.getContext('2d')!.putImageData(plainImg, 0, 0)
  }
  const pad = Math.round(px * 0.35)
  const textRect: [number, number, number, number] = [margin - pad, margin - pad, W - 2 * margin + 2 * pad, H - 2 * margin + 2 * pad]
  return { canvas: out, readable, textRect, polarity: pal.chalk ? 'light' : 'dark' }
}

/** Copy a region of a canvas into a new canvas (used to read a carving back without its border). */
export function cropCanvas(src: HTMLCanvasElement, [x, y, w, h]: [number, number, number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const cx = Math.max(0, Math.round(x))
  const cy = Math.max(0, Math.round(y))
  c.width = Math.min(src.width - cx, Math.round(w))
  c.height = Math.min(src.height - cy, Math.round(h))
  c.getContext('2d')!.drawImage(src, cx, cy, c.width, c.height, 0, 0, c.width, c.height)
  return c
}

/** Rounded-rectangle path (ctx.roundRect is missing on older iOS WebViews). */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line)
        line = word
      } else line = t
    }
    if (line) out.push(line)
  }
  return out
}

/** A share-ready card: the carving plus the Brahmi, Tamil and English text and a small credit line. */
export async function shareCard(stone: HTMLCanvasElement, info: { english: string; tamil: string; brahmi: string }): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const W = 1080
  const pad = 64
  const stoneW = W - 2 * pad
  const stoneH = Math.round((stone.height / stone.width) * stoneW)
  const c = document.createElement('canvas')
  const meas = c.getContext('2d')!
  meas.font = '600 40px "Noto Serif Tamil"'
  const taLines = wrapText(meas, info.tamil, W - 2 * pad)
  meas.font = '500 34px "Fraunces"'
  const enLines = info.english ? wrapText(meas, `“${info.english}”`, W - 2 * pad) : []
  const H = pad + stoneH + 56 + taLines.length * 58 + (enLines.length ? 18 + enLines.length * 48 : 0) + 120
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#221d19')
  bg.addColorStop(1, '#14110f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 14
  roundRectPath(ctx, pad, pad, stoneW, stoneH, 22)
  ctx.fillStyle = '#000'
  ctx.fill()
  ctx.restore()
  ctx.save()
  roundRectPath(ctx, pad, pad, stoneW, stoneH, 22)
  ctx.clip()
  ctx.drawImage(stone, pad, pad, stoneW, stoneH)
  ctx.restore()
  let y = pad + stoneH + 70
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f3e9dc'
  ctx.font = '600 40px "Noto Serif Tamil"'
  for (const l of taLines) {
    ctx.fillText(l, W / 2, y)
    y += 58
  }
  if (enLines.length) {
    y += 10
    ctx.fillStyle = '#cdbfae'
    ctx.font = '500 34px "Fraunces"'
    for (const l of enLines) {
      ctx.fillText(l, W / 2, y)
      y += 48
    }
  }
  ctx.fillStyle = '#d99a4e'
  ctx.font = '500 26px "Fraunces"'
  ctx.fillText('BrahmiLens', W / 2, H - 70)
  ctx.fillStyle = '#9c8f80'
  ctx.font = '22px "IBM Plex Sans", sans-serif'
  ctx.fillText('Written in Tamil-Brahmi, the script of the earliest Tamil inscriptions', W / 2, H - 36)
  return c
}
