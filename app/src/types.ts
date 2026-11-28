import type { Explanation } from './engine/explain'
import type { Polarity } from './engine/process'
import type { AIResult } from './lib/ai'

export type { Explanation, Polarity, AIResult }

export interface Alt {
  label: string
  brahmi: string
  tamil: string
  iso: string
  confidence: number
}

export interface Glyph {
  label: string
  brahmi: string
  tamil: string
  iso: string
  bbox: [number, number, number, number] // x, y, w, h in reading (resized photo) pixels
  confidence: number
  uncertain: boolean
  alternatives: Alt[]
  wordEnd: boolean
  corrected?: boolean
  predicted?: string // original model label, kept after a correction
  hidden?: boolean // too faint/uncertain to count as a letter (likely stain or crack) unless the user keeps it
}

export interface Reading {
  size: [number, number]
  darkStrokes: boolean
  polarity: Polarity
  lines: { glyphs: Glyph[] }[]
  text: { brahmi: string; tamil: string; iso: string; marked: string }
  stats: { glyphs: number; meanConfidence: number; uncertain: number; hidden: number; ms: number }
  explanation: Explanation
  ai?: AIResult
  engine: string
}

/** Display images for a reading (object URLs) plus the enhanced pixels for glyph crops. */
export interface Views {
  original: string
  enhanced: string
  relief: string
  binary: string
  enhancedGray: Uint8Array
  w: number
  h: number
}

export interface SavedScan {
  id: string
  title: string
  place: string
  notes: string
  lat: number | null
  lon: number | null
  createdAt: number
  updatedAt: number
  image: Blob // resized JPEG used for the reading
  thumb: Blob
  reading: Reading
}

export interface CorrectionRecord {
  id: string
  scanId: string | null
  createdAt: number
  label: string
  predicted: string
  crop: Blob // PNG of the glyph from the photo
}

/** An image made inside the app (Write or Explore) that the Read tab should read, plus the text it shows. */
export interface ReadRequest {
  canvas: HTMLCanvasElement
  polarity: Polarity
  /** the Tamil text that was carved, to compare with what the reader finds */
  expected: string
  label: string
}
