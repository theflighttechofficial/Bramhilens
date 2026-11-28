// Unit tests for the English → Tamil → Tamil-Brahmi writer. Run: npm run test:unit
import assert from 'node:assert/strict'
import { englishToTamil } from '../src/lib/english'
import { lookupEnglish } from '../src/lib/dictionary'
import { aksharas, toBrahmi, writeOffline } from '../src/lib/writer'
import { brahmiToTamil, splitAksharas, tamilToBrahmi } from '../src/lib/brahmi'

let failures = 0
function check(name: string, fn: () => void) {
  try {
    fn()
    console.log(`  ok  ${name}`)
  } catch (e) {
    failures++
    console.log(`  FAIL ${name}\n       ${(e as Error).message.split('\n').join('\n       ')}`)
  }
}

const NAMES: [string, string][] = [
  ['Varun', 'வருண்'], ['Vaibhav', 'வைபவ்'], ['Priya', 'ப்ரியா'], ['Anitha', 'அனிதா'], ['Karthik', 'கார்த்திக்'],
  ['Lakshmi', 'லக்ஷ்மி'], ['Krishna', 'க்ரிஷ்ணா'], ['Ganesh', 'கனேஷ்'], ['Divya', 'திவ்யா'], ['Arjun', 'அர்ஜுன்'],
  ['Naveen', 'நவீன்'], ['Anand', 'அனந்த்'], ['Ranga', 'ரங்கா'], ['Anjali', 'அஞ்சலி'], ['Vicky', 'விக்கி'],
  ['Rahul', 'ரகுல்'], ['Mahesh', 'மகேஷ்'], ['Vijay', 'விஜய்'], ['Tamizh', 'தமிழ்'], ['Chennai', 'சென்னை'],
  ['Madurai', 'மதுரை'], ['Mike', 'மைக்'], ['Jane', 'ஜேன்'], ['Reddy', 'ரெட்டி'], ['VaLLi', 'வள்ளி'],
  ['Singh', 'சிங்'], ['Vishnu', 'விஷ்ணு'], ['Pooja', 'பூஜா'], ['Meena', 'மீனா'], ['Senthil', 'செந்தில்'],
  ['Selvi', 'செல்வி'], ['Arun', 'அருண்'], ['Kiran', 'கிரண்'], ['Parthiban', 'பார்த்திபன்'], ['Nila', 'நிலா'],
]

console.log('English names → Tamil (by sound)')
for (const [en, ta] of NAMES) check(`${en} → ${ta}`, () => assert.equal(englishToTamil(en).tamil, ta))

console.log('Phrasebook')
check('thank you', () => assert.equal(writeOffline('Thank you', 'meaning').tamil, 'நன்றி'))
check('happy birthday', () => assert.equal(writeOffline('happy birthday', 'meaning').tamil, 'இனிய பிறந்தநாள் வாழ்த்துகள்'))
check('longest phrase wins', () => assert.equal(lookupEnglish('thank you very much')[0].ta, 'மிக்க நன்றி'))
check('unknown words are spelt by sound', () => {
  const r = writeOffline('hello Varun', 'meaning')
  assert.equal(r.tamil, 'வணக்கம் வருண்')
  assert.deepEqual(r.soundedOut, ['Varun'])
})
check('plural -s uses the dictionary', () => assert.equal(writeOffline('flowers', 'meaning').tamil, 'மலர்கள்'))
check('Tamil input passes straight through', () => assert.equal(writeOffline('தமிழ்', 'meaning').tamil, 'தமிழ்'))

console.log('Tamil-Brahmi')
check('தமிழ் → 𑀢𑀫𑀺𑀵𑁆', () => assert.equal(tamilToBrahmi('தமிழ்'), '\u{11022}\u{1102B}\u{1103A}\u{11035}\u{11046}'))
check('round trip keeps the text', () => {
  for (const t of ['கல்வெட்டு', 'நெடுஞ்சழியன்', 'பெரும்பதன் கல்', 'வருண்']) assert.equal(brahmiToTamil(tamilToBrahmi(t)), t)
})
check('digits become Brahmi digits', () => assert.equal(toBrahmi('2026'), '\u{11068}\u{11066}\u{11068}\u{1106C}'))
check('grantha letters map to Brahmi', () => assert.equal(tamilToBrahmi('ஜ'), '\u{1101A}'))
check('akshara split keeps signs with their letter', () => assert.deepEqual(splitAksharas(tamilToBrahmi('தமிழ்')).length, 3))
check('letter breakdown', () => assert.deepEqual(aksharas(tamilToBrahmi('அம்மா')).map((a) => a.tamil), ['அ', 'ம்', 'மா']))

if (failures) {
  console.log(`\n${failures} failing`)
  process.exit(1)
}
console.log('\nall writer tests passed')
