// "Did you know?" cards and the letter of the day.
import { BY_LABEL, CONSONANTS, VOWELS, type GlyphInfo } from '../lib/brahmi'

export const FACTS: string[] = [
  'Tamil-Brahmi added four letters that northern Brahmi did not have, for the Tamil sounds ழ, ள, ற and ன.',
  'The dot that marks a bare consonant in modern Tamil (க்) — the puḷḷi — goes back to Tamil-Brahmi inscriptions.',
  'Most Tamil-Brahmi inscriptions are cut above rock beds in natural caves, made for Jain and Buddhist monks.',
  'Tamil-Brahmi has been found far from Tamil Nadu: on pots in Egypt’s Red Sea ports and on a goldsmith’s stone in Thailand.',
  'About 110 Tamil-Brahmi cave inscriptions are known from 32 sites in Tamil Nadu.',
  'Emperor Ashoka’s edicts (3rd century BCE) list the Cholas, Pandyas, Keralaputras and Satiyaputras as his southern neighbours.',
  'Tamil-Brahmi is also called Tamiḻi or Damili.',
  'Like modern Tamil, Tamil-Brahmi is written from left to right.',
  'Kings and chiefs praised in Sangam poems turn up in stone too — Atiyamāṉ Añci at Jambai and the Irumpoṟai Cheras at Pugalur.',
  'Modern Tamil letters grew out of Tamil-Brahmi by way of Vaṭṭeḻuttu and the Pallava script.',
  'Early carvers usually did not leave spaces between words, so a reader has to find the word breaks.',
  'Tamil-Brahmi has no separate letters for long e and long o; one sign served for both lengths.',
  'Much of Tamil-Brahmi research rests on Iravatham Mahadevan’s corpus “Early Tamil Epigraphy” (2003).',
]

const WORD_FOR: Record<string, { tamil: string; en: string }> = {
  k: { tamil: 'கல்', en: 'stone' }, ng: { tamil: 'அங்கம்', en: 'limb' }, c: { tamil: 'சொல்', en: 'word' },
  ny: { tamil: 'ஞாயிறு', en: 'sun' }, tt: { tamil: 'நாடு', en: 'land' }, nn: { tamil: 'கண்', en: 'eye' },
  t: { tamil: 'தமிழ்', en: 'Tamil' }, n: { tamil: 'நிலா', en: 'moon' }, p: { tamil: 'பூ', en: 'flower' },
  m: { tamil: 'மலை', en: 'hill' }, y: { tamil: 'யானை', en: 'elephant' }, r: { tamil: 'அரசன்', en: 'king' },
  l: { tamil: 'இலை', en: 'leaf' }, v: { tamil: 'வணிகன்', en: 'merchant' }, zh: { tamil: 'மழை', en: 'rain' },
  ll: { tamil: 'பள்ளி', en: 'school, shelter' }, rr: { tamil: 'ஆறு', en: 'river' }, nnn: { tamil: 'மீன்', en: 'fish' },
}
const VOWEL_WORD: Record<string, { tamil: string; en: string }> = {
  a: { tamil: 'அன்பு', en: 'love' }, aa: { tamil: 'ஆறு', en: 'river' }, i: { tamil: 'இலை', en: 'leaf' },
  ii: { tamil: 'ஈ', en: 'fly' }, u: { tamil: 'உப்பு', en: 'salt' }, uu: { tamil: 'ஊர்', en: 'village' },
  e: { tamil: 'எழுத்து', en: 'letter' }, ai: { tamil: 'ஐந்து', en: 'five' }, o: { tamil: 'ஒன்று', en: 'one' },
}

export interface DailyLetter {
  glyph: GlyphInfo
  word: { tamil: string; en: string }
}

/** The same letter for everyone on a given day (local date), cycling through vowels and consonants. */
export function letterOfTheDay(d = new Date()): DailyLetter {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000)
  const pool = [...VOWELS.map((v) => `V:${v[0]}`), ...CONSONANTS.map((c) => `${c[0]}:a`)]
  const label = pool[day % pool.length]
  const glyph = BY_LABEL[label]
  const word = label.startsWith('V:') ? VOWEL_WORD[label.slice(2)] : WORD_FOR[label.split(':')[0]]
  return { glyph, word }
}

export const factOfTheDay = (d = new Date()) => FACTS[Math.floor(d.getTime() / 86400000) % FACTS.length]
