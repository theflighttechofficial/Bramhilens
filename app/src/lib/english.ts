// English (Latin letters) → Tamil script, by sound. Built for names and short words typed the way
// people in Tamil Nadu usually spell them: "th" = த, "zh" = ழ, "ee" = ஈ, "oo" = ஊ, "ng" = ங்க…
// Mixed-case words also accept common Tanglish markers inside a word: L = ள, N = ண, R = ற, T/D = ட,
// and capital vowels = long vowels (e.g. "VaLLi" → வள்ளி).

type V = 'a' | 'aa' | 'i' | 'ii' | 'u' | 'uu' | 'e' | 'ee' | 'ai' | 'o' | 'oo' | 'au'

const VOWEL_LETTER: Record<V, string> = {
  a: 'அ', aa: 'ஆ', i: 'இ', ii: 'ஈ', u: 'உ', uu: 'ஊ', e: 'எ', ee: 'ஏ', ai: 'ஐ', o: 'ஒ', oo: 'ஓ', au: 'ஔ',
}
const VOWEL_SIGN: Record<V, string> = {
  a: '', aa: 'ா', i: 'ி', ii: 'ீ', u: 'ு', uu: 'ூ', e: 'ெ', ee: 'ே', ai: 'ை', o: 'ொ', oo: 'ோ', au: 'ௌ',
}
const PULLI = '்'

// Longest patterns first. Values are Tamil consonant letters (no vowel).
const VOWEL_PATTERNS: [string, V][] = [
  ['aa', 'aa'], ['ee', 'ii'], ['ii', 'ii'], ['ea', 'ii'], ['oo', 'uu'], ['uu', 'uu'],
  ['ai', 'ai'], ['au', 'au'], ['ou', 'au'], ['ow', 'au'],
  ['a', 'a'], ['e', 'e'], ['i', 'i'], ['o', 'o'], ['u', 'u'],
]
const CAP_VOWEL: Record<string, V> = { A: 'aa', E: 'ee', I: 'ii', O: 'oo', U: 'uu' }

const CONS_PATTERNS: [string, string[]][] = [
  ['ksh', ['க', 'ஷ']], ['chh', ['ச']], ['sh', ['ஷ']], ['zh', ['ழ']], ['th', ['த']], ['dh', ['த']],
  ['ch', ['ச']], ['kh', ['க']], ['gh', ['க']], ['bh', ['ப']], ['ph', ['ப']], ['jh', ['ஜ']],
  ['ck', ['க', 'க']], ['x', ['க', 'ஸ']], ['q', ['க']],
  ['k', ['க']], ['g', ['க']], ['j', ['ஜ']], ['t', ['த']], ['d', ['த']], ['p', ['ப']], ['b', ['ப']],
  ['f', ['ஃப']], ['m', ['ம']], ['y', ['ய']], ['r', ['ர']], ['l', ['ல']], ['v', ['வ']], ['w', ['வ']],
  ['s', ['ச']], ['h', ['ஹ']], ['z', ['ஸ']], ['c', ['க']],
]
const CAP_CONS: Record<string, string> = { L: 'ள', N: 'ண', R: 'ற', T: 'ட', D: 'ட', Z: 'ழ' }

type Tok = { kind: 'v'; v: V; en: string } | { kind: 'c'; ta: string[]; en: string; key: string } | { kind: 'n'; en: string }
  | { kind: 'ng'; en: string } | { kind: 'nj'; en: string }

function tokenizeWord(word: string): Tok[] {
  const mixed = /[a-z]/.test(word) && /[A-Z]/.test(word.slice(1))
  const src = mixed ? word : word.toLowerCase()
  const toks: Tok[] = []
  let i = 0
  while (i < src.length) {
    const rest = src.slice(i)
    const lower = rest.toLowerCase()
    const c0 = rest[0]
    if (mixed && i > 0 && CAP_VOWEL[c0]) {
      toks.push({ kind: 'v', v: CAP_VOWEL[c0], en: c0 })
      i += 1
      continue
    }
    if (mixed && i > 0 && CAP_CONS[c0]) {
      toks.push({ kind: 'c', ta: [CAP_CONS[c0]], en: c0, key: c0 })
      i += 1
      continue
    }
    const vp = VOWEL_PATTERNS.find(([p]) => lower.startsWith(p))
    if (vp && !(vp[0] === 'ow' && /^ow[aeiou]/.test(lower))) {
      toks.push({ kind: 'v', v: vp[1], en: rest.slice(0, vp[0].length) })
      i += vp[0].length
      continue
    }
    if (lower.startsWith('ng')) {
      toks.push({ kind: 'ng', en: rest.slice(0, 2) })
      i += 2
      continue
    }
    if (i === 0 && lower.startsWith('gn')) {
      toks.push({ kind: 'c', ta: ['ஞ'], en: rest.slice(0, 2), key: 'gn' })
      i += 2
      continue
    }
    if (lower.startsWith('nj')) {
      toks.push({ kind: 'nj', en: rest.slice(0, 2) })
      i += 2
      continue
    }
    if (lower[0] === 'n') {
      toks.push({ kind: 'n', en: rest[0] })
      i += 1
      continue
    }
    const cp = CONS_PATTERNS.find(([p]) => lower.startsWith(p))
    if (cp) {
      let ta = cp[1]
      if (cp[0] === 'c' && /^c[eiy]/.test(lower)) ta = ['ச']
      toks.push({ kind: 'c', ta, en: rest.slice(0, cp[0].length), key: cp[0] })
      i += cp[0].length
      continue
    }
    toks.push({ kind: 'c', ta: [], en: rest[0], key: '?' }) // unknown letter: skip silently
    i += 1
  }
  return toks
}

/** English silent-e: "Mike" → mai-k, "Jane" → jee-n (applied to words of 4+ letters). */
function applyMagicE(toks: Tok[]): Tok[] {
  const n = toks.length
  if (n < 3) return toks
  const last = toks[n - 1]
  const cons = toks[n - 2]
  const vow = toks[n - 3]
  if (last.kind === 'v' && last.v === 'e' && last.en === 'e' && cons.kind !== 'v' && vow.kind === 'v' && toks.map((t) => t.en).join('').length >= 4) {
    const long: Partial<Record<V, V>> = { a: 'ee', i: 'ai', o: 'oo', u: 'uu' }
    const lv = long[vow.v]
    if (lv) return [...toks.slice(0, n - 3), { ...vow, v: lv }, cons]
  }
  return toks
}

export interface TranslitPart {
  en: string
  ta: string
}

function wordToTamil(word: string): { ta: string; parts: TranslitPart[] } {
  const toks = applyMagicE(tokenizeWord(word))
  let out = ''
  const parts: TranslitPart[] = []
  let pending: string | null = null // consonant awaiting its vowel (or a pulli)
  let pendingEn = ''
  let prevVowel: V | null = null
  let prevConsKey = ''
  let lastSyllableCons = '' // consonant carrying the latest vowel (for the r…n → ண rule)
  let wordHasVowel = false

  const flushPulli = () => {
    if (pending !== null) {
      out += pending + PULLI
      parts.push({ en: pendingEn, ta: pending + PULLI })
      pending = null
      pendingEn = ''
    }
  }

  const pushCons = (letters: string[], en: string, key: string) => {
    letters.forEach((l, idx) => {
      flushPulli()
      pending = l
      pendingEn = idx === letters.length - 1 ? en : ''
    })
    prevVowel = null
    prevConsKey = key
  }

  toks.forEach((t, ti) => {
    const next = toks[ti + 1]
    const isLast = ti === toks.length - 1
    if (t.kind === 'v') {
      let v = t.v
      const n1 = toks[ti + 1]
      const n2 = toks[ti + 2]
      const plain = t.en === t.en.toLowerCase()
      if (isLast && (pending !== null || prevVowel !== null) && plain) {
        if (v === 'a' && t.en === 'a' && toks.length > 2) v = 'aa' // Priya → ப்ரியா, Mia → மியா
        if (v === 'o' && t.en === 'o') v = 'oo'
        if (v === 'e' && t.en === 'e') v = 'ee'
      }
      if (v === 'e' && t.en === 'e' && n1 && n1.kind !== 'v') {
        const closedBy2 = n2 && n2.kind !== 'v' // Chennai, Selvi, Senthil keep a short e
        if (n1.kind === 'c' && n1.key === 'r' && ti + 2 === toks.length) v = 'a' // Peter → -ட்டர் style
        else if (!closedBy2) v = 'ee' // Ganesh → கனேஷ், Rekha → ரேகா
      }
      if (v === 'a' && t.en === 'a' && n1?.kind === 'c' && n1.key === 'r' && n2?.kind === 'c' && n2.key === 'th') v = 'aa' // Karthik
      if (pending !== null) lastSyllableCons = prevConsKey
      if (pending !== null) {
        out += pending + VOWEL_SIGN[v]
        parts.push({ en: pendingEn + t.en, ta: pending + VOWEL_SIGN[v] })
        pending = null
        pendingEn = ''
      } else if (prevVowel !== null) {
        // vowel after vowel: add a glide (Diana → தியானா, Suan → சுவான்)
        const glide = ['i', 'ii', 'e', 'ee', 'ai'].includes(prevVowel) ? 'ய' : 'வ'
        out += glide + VOWEL_SIGN[v]
        parts.push({ en: t.en, ta: glide + VOWEL_SIGN[v] })
      } else {
        out += VOWEL_LETTER[v]
        parts.push({ en: t.en, ta: VOWEL_LETTER[v] })
      }
      prevVowel = v
      prevConsKey = ''
      wordHasVowel = true
      return
    }
    const nextIsVowel = next?.kind === 'v'
    if (t.kind === 'ng') {
      if (nextIsVowel) pushCons(['ங', 'க'], t.en, 'ng')
      else pushCons(['ங'], t.en, 'ng')
      return
    }
    if (t.kind === 'nj') {
      pushCons(nextIsVowel ? ['ஞ', 'ச'] : ['ஞ'], t.en, 'nj')
      return
    }
    if (t.kind === 'n') {
      const nk = next && next.kind === 'c' ? next.key : next?.kind ?? ''
      let l = 'ன'
      const shortV = prevVowel === 'a' || prevVowel === 'i' || prevVowel === 'u'
      if (ti === 0 || !wordHasVowel) l = 'ந' // Nila, Sneha
      else if (['t', 'th', 'd', 'dh'].includes(nk)) l = 'ந'
      else if (['k', 'g', 'kh', 'gh', 'q', 'c'].includes(nk)) l = 'ங'
      else if (['sh', 'ksh', 'r', 'T', 'D'].includes(prevConsKey)) l = 'ண' // Krishna, Purnima
      else if (prevConsKey === '' && shortV && ['r', 'sh', 'ksh'].includes(lastSyllableCons)) l = 'ண' // Varun, Kiran
      if (nk === 'n' && l === 'ண') l = 'ண'
      pushCons([l], t.en, 'n')
      return
    }
    // ordinary consonant(s)
    let letters = t.ta
    if (!letters.length) return
    const doubled = next && next.kind === 'c' && next.key === t.key
    if (doubled && (t.key === 't' || t.key === 'd')) letters = ['ட']
    if (doubled && t.key === 'r') letters = ['ற']
    if (prevConsKey === t.key && (t.key === 't' || t.key === 'd')) letters = ['ட']
    if (prevConsKey === t.key && t.key === 'r') letters = ['ற']
    if (t.key === 'h' && ti > 0 && prevVowel !== null && nextIsVowel) letters = ['க'] // Mahesh → மகேஷ்
    if (t.key === 'h' && isLast && ti > 0) return // final h is silent (Shah, Singh)
    if (t.key === 'th' && prevConsKey === 'r' && nextIsVowel) letters = ['த', 'த']
    if (t.key === 'y' && isLast && pending !== null) {
      // Vicky → விக்கி
      out += pending + 'ி'
      parts.push({ en: pendingEn + t.en, ta: pending + 'ி' })
      pending = null
      pendingEn = ''
      prevVowel = 'i'
      return
    }
    pushCons(letters, t.en, t.key)
  })
  flushPulli()
  return { ta: out, parts }
}

/** Transliterate English text by sound into Tamil script. Punctuation, digits and spaces are kept. */
export function englishToTamil(text: string): { tamil: string; parts: TranslitPart[] } {
  let tamil = ''
  const parts: TranslitPart[] = []
  for (const piece of text.split(/([A-Za-z]+)/)) {
    if (!piece) continue
    if (/^[A-Za-z]+$/.test(piece)) {
      const w = wordToTamil(piece)
      tamil += w.ta
      parts.push(...w.parts)
    } else {
      tamil += piece
      if (piece.trim()) parts.push({ en: piece, ta: piece })
    }
  }
  return { tamil, parts }
}
