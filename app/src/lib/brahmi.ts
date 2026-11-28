// Tamil-Brahmi glyph tables and transliteration (mirrors backend/kalmozhi/script/tamil_brahmi.py).
// Kept client-side so the chart, converter and glyph corrections work offline.

type Cons = [key: string, tamil: string, cp: number, iso: string]
type Vow = [key: string, tamil: string, sign: string, cp: number, signCp: number | null, iso: string]

export const CONSONANTS: Cons[] = [
  ['k', 'க', 0x11013, 'k'], ['ng', 'ங', 0x11017, 'ṅ'], ['c', 'ச', 0x11018, 'c'],
  ['ny', 'ஞ', 0x1101c, 'ñ'], ['tt', 'ட', 0x1101d, 'ṭ'], ['nn', 'ண', 0x11021, 'ṇ'],
  ['t', 'த', 0x11022, 't'], ['n', 'ந', 0x11026, 'n'], ['p', 'ப', 0x11027, 'p'],
  ['m', 'ம', 0x1102b, 'm'], ['y', 'ய', 0x1102c, 'y'], ['r', 'ர', 0x1102d, 'r'],
  ['l', 'ல', 0x1102e, 'l'], ['v', 'வ', 0x1102f, 'v'], ['zh', 'ழ', 0x11035, 'ḻ'],
  ['ll', 'ள', 0x11034, 'ḷ'], ['rr', 'ற', 0x11036, 'ṟ'], ['nnn', 'ன', 0x11037, 'ṉ'],
]

export const VOWELS: Vow[] = [
  ['a', 'அ', '', 0x11005, null, 'a'], ['aa', 'ஆ', 'ா', 0x11006, 0x11038, 'ā'],
  ['i', 'இ', 'ி', 0x11007, 0x1103a, 'i'], ['ii', 'ஈ', 'ீ', 0x11008, 0x1103b, 'ī'],
  ['u', 'உ', 'ு', 0x11009, 0x1103c, 'u'], ['uu', 'ஊ', 'ூ', 0x1100a, 0x1103d, 'ū'],
  ['e', 'எ', 'ெ', 0x1100f, 0x11042, 'e'], ['ai', 'ஐ', 'ை', 0x11010, 0x11043, 'ai'],
  ['o', 'ஒ', 'ொ', 0x11011, 0x11044, 'o'],
]

const VIRAMA = 0x11046
const OLD_TAMIL_VIRAMA = 0x11070
const PULLI = '்'
const ch = (cp: number) => String.fromCodePoint(cp)

export interface GlyphInfo {
  label: string
  brahmi: string
  tamil: string
  iso: string
  consonant: string | null
  vowel: string | null
}

export const GLYPHS: GlyphInfo[] = (() => {
  const out: GlyphInfo[] = []
  for (const [k, ta, cp, iso] of VOWELS.map((v) => [v[0], v[1], v[3], v[5]] as const)) {
    out.push({ label: `V:${k}`, brahmi: ch(cp), tamil: ta, iso, consonant: null, vowel: k })
  }
  for (const [ck, cta, ccp, ciso] of CONSONANTS) {
    for (const [vk, , vsign, , vscp, viso] of VOWELS) {
      out.push({
        label: `${ck}:${vk}`, brahmi: ch(ccp) + (vscp ? ch(vscp) : ''), tamil: cta + vsign,
        iso: ciso + viso, consonant: ck, vowel: vk,
      })
    }
    out.push({ label: `${ck}:_`, brahmi: ch(ccp) + ch(VIRAMA), tamil: cta + PULLI, iso: ciso, consonant: ck, vowel: null })
  }
  return out
})()

export const BY_LABEL: Record<string, GlyphInfo> = Object.fromEntries(GLYPHS.map((g) => [g.label, g]))

/**
 * Grantha / Prakrit letters. Not part of the 18-letter Tamil-Brahmi set the reader recognises, but
 * early inscriptions use Brahmi ja, sa, ṣa and ha for Prakrit words, so the English→Brahmi writer
 * maps modern Tamil grantha letters onto them.
 */
export const EXTRA_CONSONANTS: Cons[] = [
  ['j', 'ஜ', 0x1101a, 'j'], ['ss', 'ஷ', 0x11031, 'ṣ'], ['s', 'ஸ', 0x11032, 's'],
  ['h', 'ஹ', 0x11033, 'h'], ['sh', 'ஶ', 0x11030, 'ś'],
]
const AU: Vow = ['au', 'ஔ', 'ௌ', 0x11012, 0x11045, 'au']
const ALL_CONS = [...CONSONANTS, ...EXTRA_CONSONANTS]
const ALL_VOW = [...VOWELS, AU]

const B2C = new Map(ALL_CONS.map(([, ta, cp, iso]) => [ch(cp), { ta, iso }]))
const B2V = new Map(ALL_VOW.map((v) => [ch(v[3]), { ta: v[1], iso: v[5] }]))
const B2S = new Map(ALL_VOW.filter((v) => v[4]).map((v) => [ch(v[4]!), { ta: v[2], iso: v[5] }]))
const T2C = new Map(ALL_CONS.map(([, ta, cp]) => [ta, ch(cp)]))
const T2V = new Map(ALL_VOW.map((v) => [v[1], ch(v[3])]))
const T2S = new Map(ALL_VOW.filter((v) => v[4]).map((v) => [v[2], ch(v[4]!)]))
/** True when the Tamil text needs letters outside the classic Tamil-Brahmi set. */
export const usesGrantha = (tamil: string) => /[ஜஷஸஹஶஃ]/.test(tamil)
const VIRAMAS = new Set([ch(VIRAMA), ch(OLD_TAMIL_VIRAMA)])

export function brahmiToTamil(text: string): string {
  const s = [...text]
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    const n = s[i + 1] ?? ''
    if (B2C.has(c)) {
      out += B2C.get(c)!.ta
      if (B2S.has(n)) { out += B2S.get(n)!.ta; i++ } else if (VIRAMAS.has(n)) { out += PULLI; i++ }
    } else if (B2V.has(c)) out += B2V.get(c)!.ta
    else if (VIRAMAS.has(c)) out += PULLI
    else out += c
  }
  return out
}

export function brahmiToIso(text: string): string {
  const s = [...text]
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    const n = s[i + 1] ?? ''
    if (B2C.has(c)) {
      const base = B2C.get(c)!.iso
      if (B2S.has(n)) { out += base + B2S.get(n)!.iso; i++ } else if (VIRAMAS.has(n)) { out += base; i++ } else out += base + 'a'
    } else if (B2V.has(c)) out += B2V.get(c)!.iso
    else out += c
  }
  return out
}

export function tamilToBrahmi(text: string): string {
  const s = [...text]
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    const n = s[i + 1] ?? ''
    if (T2C.has(c)) {
      out += T2C.get(c)!
      if (T2S.has(n)) { out += T2S.get(n)!; i++ }
      else if (n === PULLI) { out += ch(VIRAMA); i++ }
      else if (n === 'ே') { out += T2S.get('ெ')!; i++ }
      else if (n === 'ோ') { out += T2S.get('ொ')!; i++ }
    } else if (T2V.has(c)) out += T2V.get(c)!
    else if (c === 'ஏ') out += T2V.get('எ')!
    else if (c === 'ஓ') out += T2V.get('ஒ')!
    else if (c === 'ஃ') continue // the āytam has no Brahmi letter
    else out += c
  }
  return out
}

const SIGN_OR_VIRAMA = new Set([...B2S.keys(), ...VIRAMAS])

/** Split Brahmi text into akshara units (letter + vowel sign / virama); spaces kept as ' '. */
export function splitAksharas(brahmi: string): string[] {
  const units: string[] = []
  for (const c of brahmi) {
    if (SIGN_OR_VIRAMA.has(c) && units.length && units[units.length - 1] !== ' ' && units[units.length - 1] !== '\n') units[units.length - 1] += c
    else units.push(c)
  }
  return units
}
