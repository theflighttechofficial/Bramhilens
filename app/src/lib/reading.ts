import type { Reading } from '../types'
import { brahmiToIso, brahmiToTamil, type GlyphInfo } from './brahmi'

export const UNCERTAIN = 0.45
/** Below this confidence a detected mark is hidden from the text (usually a stain, pit or crack). */
export const NOISE = 0.3

export function confidenceTone(c: number): 'high' | 'mid' | 'low' {
  if (c >= 0.75) return 'high'
  if (c >= UNCERTAIN) return 'mid'
  return 'low'
}

/** Rebuild the reading's text block and stats from its glyphs (hidden marks are skipped). */
export function recomputeText(r: Reading): Reading {
  const lineText = (pick: (g: Reading['lines'][number]['glyphs'][number]) => string) =>
    r.lines
      .map((l) => {
        let out = ''
        let pendingBreak = false
        for (const g of l.glyphs) {
          if (g.hidden) {
            pendingBreak = pendingBreak || g.wordEnd
            continue
          }
          if (pendingBreak && out) out += ' '
          out += pick(g)
          pendingBreak = g.wordEnd
        }
        return out.trim()
      })
      .filter(Boolean)
      .join('\n')
  const brahmi = lineText((g) => g.brahmi)
  const marked = lineText((g) => g.tamil + (g.uncertain ? '[?]' : ''))
  const all = r.lines.flatMap((l) => l.glyphs)
  const shown = all.filter((g) => !g.hidden)
  const mean = shown.length ? shown.reduce((s, g) => s + g.confidence, 0) / shown.length : 0
  return {
    ...r,
    text: { brahmi, tamil: brahmiToTamil(brahmi), iso: brahmiToIso(brahmi), marked },
    stats: { ...r.stats, glyphs: shown.length, meanConfidence: mean, uncertain: shown.filter((g) => g.uncertain).length, hidden: all.length - shown.length },
  }
}

export function applyCorrection(r: Reading, line: number, idx: number, g: Pick<GlyphInfo, 'label' | 'brahmi' | 'tamil' | 'iso'>): Reading {
  const lines = r.lines.map((l, li) =>
    li !== line
      ? l
      : {
          glyphs: l.glyphs.map((x, gi) =>
            gi !== idx
              ? x
              : { ...x, label: g.label, brahmi: g.brahmi, tamil: g.tamil, iso: g.iso, confidence: 1, uncertain: false, hidden: false, corrected: true, predicted: x.predicted ?? x.label },
          ),
        },
  )
  return recomputeText({ ...r, lines, ai: undefined })
}

/** Toggle a word break after a glyph (fixes merged or split words). */
export function toggleWordEnd(r: Reading, line: number, idx: number): Reading {
  const lines = r.lines.map((l, li) => (li !== line ? l : { glyphs: l.glyphs.map((x, gi) => (gi !== idx ? x : { ...x, wordEnd: !x.wordEnd })) }))
  return recomputeText({ ...r, lines, ai: undefined })
}

/** Remove a glyph box (false detection such as a crack or stain). */
export function removeGlyph(r: Reading, line: number, idx: number): Reading {
  const lines = r.lines
    .map((l, li) => (li !== line ? l : { glyphs: l.glyphs.filter((_, gi) => gi !== idx) }))
    .filter((l) => l.glyphs.length > 0)
  return recomputeText({ ...r, lines, ai: undefined })
}
