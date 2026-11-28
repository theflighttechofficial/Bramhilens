// Offline explanation: glossary hits, word-by-word gloss and a plain summary.
import { brahmiToIso, tamilToBrahmi } from '../lib/brahmi'
import { findTerms, norm, type TermHit } from './glossary'

export interface WordGloss {
  tamil: string
  iso: string
  gloss: string | null // English meaning when the word (or part of it) is known
  ta: string | null
  category: string | null
}

export interface Explanation {
  summary: string
  terms: TermHit[]
  words: WordGloss[]
  rough: string // word-by-word English rendering
}

const HINT: Record<string, string> = {
  donation: 'a gift or donation',
  place: 'a place or rock shelter',
  kinship: 'family ties of the people named',
  title: 'titles of monks, teachers or devotees',
  occupation: 'trades such as merchants or guilds',
  polity: 'rulers or ruling families',
  verb: 'who made or carved the shelter',
}

export function explainOffline(tamil: string, meanConfidence: number): Explanation {
  const terms = findTerms(tamil)
  const words: WordGloss[] = tamil
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const hits = findTerms(w)
      const covered = hits.reduce((s, h) => s + (h.end - h.start), 0)
      const full = hits.length > 0 && covered >= norm(w).length * 0.6
      const iso = brahmiToIso(tamilToBrahmi(w))
      return full
        ? { tamil: w, iso, gloss: hits.map((h) => h.meaning).join(' + '), ta: hits.map((h) => h.ta).join(' '), category: hits[0].category }
        : { tamil: w, iso, gloss: null, ta: null, category: null }
    })
  const cats = [...new Set(terms.map((t) => t.category))]
  let summary = cats.length
    ? `Likely mentions ${cats.map((c) => HINT[c]).join(', ')}.`
    : 'No common inscription words recognised. It may be a personal name or short label, or the reading may contain errors.'
  if (cats.includes('donation') && cats.includes('place')) {
    summary = 'Reads like a typical early Tamil cave record: someone gifting a rock bed or shelter to ascetics. ' + summary
  }
  if (meanConfidence < 0.5) summary += ' Recognition confidence is low — treat this as a rough draft.'
  const rough = words.map((w) => (w.gloss ? w.gloss : `[${w.iso}]`)).join(' · ')
  return { summary, terms, words, rough }
}
