// Offline glossary of words that recur in early Tamil (Tamil-Brahmi) inscriptions.
// Mirrors backend/kalmozhi/text/glossary.py. Glosses are orientation aids, not scholarly readings.

export interface Entry {
  forms: string[]
  iso: string
  en: string // short English gloss
  ta: string // modern Tamil gloss
  category: 'place' | 'donation' | 'kinship' | 'title' | 'occupation' | 'polity' | 'verb'
}

export const GLOSSARY: Entry[] = [
  { forms: ['பளி', 'பள்ளி', 'பாளி'], iso: 'paḷi', en: 'rock-cut bed / shelter for ascetics', ta: 'துறவியர் கற்படுக்கை', category: 'place' },
  { forms: ['அதிட்டானம்', 'அதிட்டனம்'], iso: 'atiṭṭāṉam', en: 'seat, abode', ta: 'இருப்பிடம்', category: 'place' },
  { forms: ['கொடுபிதோன்', 'கொடுபித்தோன்', 'கொடுபிதவன்'], iso: 'koṭupitōṉ', en: 'the donor (who caused it to be given)', ta: 'கொடையளித்தவன்', category: 'donation' },
  { forms: ['கொடுபித', 'கொடுப்பித'], iso: 'koṭupita', en: 'caused to be given', ta: 'கொடுக்கச் செய்த', category: 'donation' },
  { forms: ['ஈத்த', 'ஈதா', 'ஈத'], iso: 'ītta', en: 'gave, donated', ta: 'கொடுத்த', category: 'donation' },
  { forms: ['ஈத்தாவன்', 'ஈதாவன்'], iso: 'īttāvaṉ', en: 'he who gave', ta: 'கொடுத்தவன்', category: 'donation' },
  { forms: ['செய்த', 'செய்தா', 'செயித'], iso: 'ceyta', en: 'made, carved', ta: 'செய்த', category: 'verb' },
  { forms: ['செய்தான்', 'செய்தோன்'], iso: 'ceytāṉ', en: 'he made', ta: 'செய்தவன்', category: 'verb' },
  { forms: ['அறுபித', 'அறுப்பித'], iso: 'aṟupita', en: 'caused (the bed) to be cut', ta: 'வெட்டுவித்த', category: 'verb' },
  { forms: ['மகன்', 'மகன'], iso: 'makaṉ', en: 'son', ta: 'மகன்', category: 'kinship' },
  { forms: ['மகள்'], iso: 'makaḷ', en: 'daughter', ta: 'மகள்', category: 'kinship' },
  { forms: ['தந்தை', 'தந்தய்'], iso: 'tantai', en: 'father', ta: 'தந்தை', category: 'kinship' },
  { forms: ['ஊர்', 'ஊர'], iso: 'ūr', en: 'village, settlement', ta: 'ஊர்', category: 'place' },
  { forms: ['வணிகன்', 'வணிகன'], iso: 'vaṇikaṉ', en: 'merchant', ta: 'வணிகர்', category: 'occupation' },
  { forms: ['நிகம', 'நிகமத்தோர்'], iso: 'nikama', en: 'merchant guild', ta: 'வணிகக் குழு', category: 'occupation' },
  { forms: ['கணிய்', 'கணி'], iso: 'kaṇiy', en: 'learned ascetic / teacher (title)', ta: 'கற்றறிந்த துறவி', category: 'title' },
  { forms: ['அந்தை'], iso: 'antai', en: 'honorific for a respected person', ta: 'மதிப்புப் பெயர்', category: 'title' },
  { forms: ['இளங்கோ', 'இளங்கொ'], iso: 'iḷaṅkō', en: 'prince', ta: 'இளவரசன்', category: 'polity' },
  { forms: ['கோ', 'கொ'], iso: 'kō', en: 'king', ta: 'அரசன்', category: 'polity' },
  { forms: ['சேரல்', 'சேரலாதன்', 'சேர'], iso: 'cēral', en: 'Chera ruler', ta: 'சேர மன்னன்', category: 'polity' },
  { forms: ['பாண்டியன்', 'பாணடியன்'], iso: 'pāṇṭiyaṉ', en: 'Pandya ruler', ta: 'பாண்டிய மன்னன்', category: 'polity' },
  { forms: ['உபாசன்', 'உபசன்'], iso: 'upācaṉ', en: 'lay devotee', ta: 'இல்லறப் பக்தர்', category: 'title' },
  { forms: ['அமணன்'], iso: 'amaṇaṉ', en: 'Jaina monk', ta: 'சமணத் துறவி', category: 'title' },
  { forms: ['முழ', 'முழாகை'], iso: 'muḻa', en: 'cave', ta: 'குகை', category: 'place' },
]

export function norm(s: string): string {
  return s
    .normalize('NFC')
    .replace(/ே/g, 'ெ')
    .replace(/ோ/g, 'ொ')
    .replace(/ஏ/g, 'எ')
    .replace(/ஓ/g, 'ஒ')
    .replace(/்/g, '')
}

const INDEX = GLOSSARY.flatMap((e) => e.forms.map((f) => [norm(f), e] as const))
  .filter(([f]) => [...f].length >= 2)
  .sort((a, b) => b[0].length - a[0].length)

export interface TermHit {
  form: string
  iso: string
  meaning: string
  ta: string
  category: Entry['category']
  start: number
  end: number
}

export function findTerms(tamil: string): TermHit[] {
  const n = norm(tamil)
  const taken = new Array(n.length).fill(false)
  const hits: TermHit[] = []
  for (const [form, e] of INDEX) {
    let from = 0
    for (;;) {
      const i = n.indexOf(form, from)
      if (i < 0) break
      from = i + 1
      if (taken.slice(i, i + form.length).some(Boolean)) continue
      for (let k = i; k < i + form.length; k++) taken[k] = true
      hits.push({ form, iso: e.iso, meaning: e.en, ta: e.ta, category: e.category, start: i, end: i + form.length })
    }
  }
  return hits.sort((a, b) => a.start - b.start)
}
