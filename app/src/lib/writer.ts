// English → Tamil → Tamil-Brahmi, fully offline. Used by the Write tab and the website demo.
import { brahmiToIso, brahmiToTamil, splitAksharas, tamilToBrahmi, usesGrantha } from './brahmi'
import { lookupEnglish } from './dictionary'
import { englishToTamil } from './english'

export type WriteMode = 'sound' | 'meaning'

export interface WritePart {
  en: string
  ta: string
  kind: 'phrase' | 'word' | 'sound' | 'tamil'
}

export interface WriteResult {
  tamil: string
  brahmi: string
  parts: WritePart[]
  /** true when some words were translated one by one (grammar not adjusted) */
  rough: boolean
  /** words that had no dictionary entry and were spelled by sound instead */
  soundedOut: string[]
  grantha: boolean
}

const TAMIL_RE = /[஀-௿]/
const BRAHMI_DIGIT0 = 0x11066

/** Tamil text → Brahmi text; ASCII digits become Brahmi digits and stray Latin letters are dropped. */
export function toBrahmi(tamil: string): string {
  return tamilToBrahmi(tamil)
    .replace(/[0-9]/g, (d) => String.fromCodePoint(BRAHMI_DIGIT0 + Number(d)))
    .replace(/[A-Za-z]/g, '')
}

export function writeOffline(input: string, mode: WriteMode): WriteResult {
  const text = input.replace(/\s+\n/g, '\n').trim()
  if (!text) return { tamil: '', brahmi: '', parts: [], rough: false, soundedOut: [], grantha: false }

  // Already Tamil? Convert straight to Brahmi.
  if (TAMIL_RE.test(text) && !/[A-Za-z]/.test(text)) {
    return { tamil: text, brahmi: toBrahmi(text), parts: [{ en: text, ta: text, kind: 'tamil' }], rough: false, soundedOut: [], grantha: usesGrantha(text) }
  }

  const parts: WritePart[] = []
  const soundedOut: string[] = []
  let rough = false
  const lines = text.split('\n')
  const tamilLines: string[] = []
  for (const line of lines) {
    if (mode === 'sound') {
      const { tamil } = englishToTamil(line)
      tamilLines.push(tamil)
      for (const w of line.split(/\s+/).filter(Boolean)) parts.push({ en: w, ta: englishToTamil(w).tamil, kind: 'sound' })
      continue
    }
    const hits = lookupEnglish(line)
    const words: string[] = []
    let wordHits = 0
    for (const h of hits) {
      if (h.kind === 'sound') {
        const ta = englishToTamil(h.en).tamil
        soundedOut.push(h.en)
        words.push(ta)
        parts.push({ en: h.en, ta, kind: 'sound' })
      } else {
        if (h.kind === 'word') wordHits++
        if (h.ta) words.push(h.ta)
        parts.push({ en: h.en, ta: h.ta, kind: h.kind })
      }
    }
    if (wordHits > 1 || (wordHits >= 1 && hits.length > 1)) rough = true
    tamilLines.push(words.join(' '))
  }
  const tamil = tamilLines.join('\n')
  return { tamil, brahmi: toBrahmi(tamil), parts, rough, soundedOut, grantha: usesGrantha(tamil) }
}

export interface Akshara {
  brahmi: string
  tamil: string
  iso: string
}

/** Per-letter breakdown of Brahmi text (spaces and line breaks skipped). */
export function aksharas(brahmi: string): Akshara[] {
  return splitAksharas(brahmi)
    .filter((u) => u.trim())
    .map((u) => ({ brahmi: u, tamil: brahmiToTamil(u), iso: brahmiToIso(u) }))
}

export const WRITE_EXAMPLES: { label: string; text: string; mode: WriteMode }[] = [
  { label: 'Your name', text: 'Varun', mode: 'sound' },
  { label: 'Vanakkam', text: 'Hello', mode: 'meaning' },
  { label: 'Thank you', text: 'Thank you', mode: 'meaning' },
  { label: 'Mother', text: 'Amma', mode: 'meaning' },
  { label: 'Long live Tamil', text: 'Long live Tamil', mode: 'meaning' },
  { label: 'Happy birthday', text: 'Happy birthday', mode: 'meaning' },
  { label: 'Chennai', text: 'Chennai', mode: 'meaning' },
  { label: 'Sangam poem', text: 'Every town is my town', mode: 'meaning' },
]
