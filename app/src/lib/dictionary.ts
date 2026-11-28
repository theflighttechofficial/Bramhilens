// A small offline English → Tamil phrasebook and word list for the Write tab.
// Phrases are whole translations; single words are used word-for-word, so sentences built from them
// are only rough (Tamil grammar adds case endings and puts the verb last). Online, the AI does sentences.

export const PHRASES: Record<string, string> = {
  'thank you very much': 'மிக்க நன்றி',
  'thank you': 'நன்றி',
  'thanks a lot': 'மிக்க நன்றி',
  'good morning': 'காலை வணக்கம்',
  'good afternoon': 'மதிய வணக்கம்',
  'good evening': 'மாலை வணக்கம்',
  'good night': 'இனிய இரவு',
  'how are you': 'எப்படி இருக்கிறீர்கள்',
  'i am fine': 'நான் நலமாக இருக்கிறேன்',
  'what is your name': 'உங்கள் பெயர் என்ன',
  'my name is': 'என் பெயர்',
  'nice to meet you': 'உங்களைச் சந்தித்ததில் மகிழ்ச்சி',
  'i love you': 'நான் உன்னைக் காதலிக்கிறேன்',
  'i love tamil': 'நான் தமிழை நேசிக்கிறேன்',
  'i love my mother': 'நான் என் அம்மாவை நேசிக்கிறேன்',
  'i love my family': 'நான் என் குடும்பத்தை நேசிக்கிறேன்',
  'my love': 'என் அன்பே',
  'my dear': 'என் அன்பே',
  'happy birthday': 'இனிய பிறந்தநாள் வாழ்த்துகள்',
  'happy new year': 'இனிய புத்தாண்டு வாழ்த்துகள்',
  'happy pongal': 'இனிய பொங்கல் வாழ்த்துகள்',
  'happy diwali': 'இனிய தீபாவளி வாழ்த்துகள்',
  'happy deepavali': 'இனிய தீபாவளி வாழ்த்துகள்',
  'happy anniversary': 'இனிய மண நாள் வாழ்த்துகள்',
  'best wishes': 'நல்வாழ்த்துகள்',
  'good luck': 'நல்வாழ்த்துகள்',
  'long live tamil': 'தமிழ் வாழ்க',
  'see you again': 'மீண்டும் சந்திப்போம்',
  'see you': 'மீண்டும் சந்திப்போம்',
  'take care': 'கவனமாக இருங்கள்',
  'excuse me': 'மன்னிக்கவும்',
  'i am sorry': 'என்னை மன்னியுங்கள்',
  'where are you': 'நீ எங்கே இருக்கிறாய்',
  'come here': 'இங்கே வா',
  "let's go": 'போகலாம்',
  'lets go': 'போகலாம்',
  'be happy': 'மகிழ்ச்சியாக இரு',
  'stay strong': 'உறுதியாக இரு',
  'never give up': 'ஒருபோதும் கைவிடாதே',
  'dream big': 'பெரிதாகக் கனவு காண்',
  'mother tongue': 'தாய்மொழி',
  'stone inscription': 'கல்வெட்டு',
  'tamil nadu': 'தமிழ்நாடு',
  'sri lanka': 'இலங்கை',
  'tamil brahmi': 'தமிழ் பிராமி',
  'ancient tamil': 'பழந்தமிழ்',
  'written by': 'எழுதியவர்',
  'best friend': 'உயிர் நண்பன்',
  'elder brother': 'அண்ணன்',
  'younger brother': 'தம்பி',
  'elder sister': 'அக்கா',
  'younger sister': 'தங்கை',
  'every town is my town': 'யாதும் ஊரே யாவரும் கேளிர்',
  'everyone is my kin': 'யாதும் ஊரே யாவரும் கேளிர்',
  'i am': 'நான்',
  'this is': 'இது',
}

export const WORDS: Record<string, string> = {
  // greetings and small words
  hello: 'வணக்கம்', hi: 'வணக்கம்', namaste: 'வணக்கம்', vanakkam: 'வணக்கம்', welcome: 'நல்வரவு',
  thanks: 'நன்றி', congratulations: 'வாழ்த்துகள்', congrats: 'வாழ்த்துகள்', wishes: 'வாழ்த்துகள்',
  yes: 'ஆம்', no: 'இல்லை', please: 'தயவுசெய்து', sorry: 'மன்னிக்கவும்', bye: 'போய் வருகிறேன்', goodbye: 'போய் வருகிறேன்',
  and: 'மற்றும்', with: 'உடன்', forever: 'என்றென்றும்', always: 'எப்போதும்', very: 'மிகவும்', not: 'இல்லை',
  here: 'இங்கே', there: 'அங்கே', now: 'இப்போது', all: 'எல்லாம்', everyone: 'எல்லோரும்',
  // people
  i: 'நான்', me: 'என்னை', my: 'என்', mine: 'என்னுடையது', you: 'நீங்கள்', your: 'உங்கள்', we: 'நாம்', our: 'நம்',
  us: 'நம்மை', he: 'அவன்', him: 'அவனை', his: 'அவனுடைய', she: 'அவள்', her: 'அவளுடைய', they: 'அவர்கள்', their: 'அவர்களுடைய',
  it: 'அது', this: 'இது', that: 'அது', who: 'யார்', what: 'என்ன', where: 'எங்கே', when: 'எப்போது', why: 'ஏன்', how: 'எப்படி',
  mother: 'அம்மா', mom: 'அம்மா', mum: 'அம்மா', amma: 'அம்மா', father: 'அப்பா', dad: 'அப்பா', appa: 'அப்பா',
  brother: 'சகோதரன்', sister: 'சகோதரி', anna: 'அண்ணன்', akka: 'அக்கா', thambi: 'தம்பி', thangai: 'தங்கை',
  grandmother: 'பாட்டி', grandma: 'பாட்டி', grandfather: 'தாத்தா', grandpa: 'தாத்தா', son: 'மகன்', daughter: 'மகள்',
  child: 'குழந்தை', baby: 'குழந்தை', children: 'குழந்தைகள்', husband: 'கணவன்', wife: 'மனைவி', family: 'குடும்பம்',
  friend: 'நண்பன்', friends: 'நண்பர்கள்', friendship: 'நட்பு', teacher: 'ஆசிரியர்', student: 'மாணவன்', people: 'மக்கள்',
  man: 'ஆண்', woman: 'பெண்', boy: 'சிறுவன்', girl: 'சிறுமி', king: 'அரசன்', queen: 'அரசி', poet: 'புலவன்', farmer: 'உழவன்',
  monk: 'துறவி', merchant: 'வணிகன்', warrior: 'வீரன்', hero: 'வீரன்', god: 'கடவுள்', guest: 'விருந்தினர்', name: 'பெயர்',
  // feelings and ideas
  love: 'அன்பு', loves: 'அன்பு', romance: 'காதல்', life: 'வாழ்க்கை', peace: 'அமைதி', truth: 'உண்மை', victory: 'வெற்றி',
  success: 'வெற்றி', strength: 'வலிமை', courage: 'துணிவு', brave: 'துணிவான', knowledge: 'அறிவு', wisdom: 'ஞானம்',
  education: 'கல்வி', learning: 'கல்வி', happiness: 'மகிழ்ச்சி', joy: 'மகிழ்ச்சி', happy: 'மகிழ்ச்சி', sad: 'வருத்தம்',
  hope: 'நம்பிக்கை', faith: 'நம்பிக்கை', trust: 'நம்பிக்கை', dream: 'கனவு', dreams: 'கனவுகள்', kindness: 'கருணை',
  respect: 'மரியாதை', honour: 'பெருமை', honor: 'பெருמை', pride: 'பெருமை', freedom: 'விடுதலை', justice: 'நீதி',
  beauty: 'அழகு', beautiful: 'அழகான', good: 'நல்ல', bad: 'கெட்ட', new: 'புதிய', old: 'பழைய', ancient: 'பண்டைய',
  big: 'பெரிய', great: 'பெரிய', small: 'சிறிய', sweet: 'இனிய', true: 'உண்மையான', strong: 'வலிமையான', first: 'முதல்',
  // language and history
  tamil: 'தமிழ்', language: 'மொழி', letter: 'எழுத்து', letters: 'எழுத்துகள்', script: 'எழுத்து', word: 'சொல்', words: 'சொற்கள்',
  book: 'நூல்', poem: 'கவிதை', poetry: 'கவிதை', song: 'பாடல்', music: 'இசை', dance: 'நடனம்', art: 'கலை', story: 'கதை',
  stone: 'கல்', rock: 'பாறை', cave: 'குகை', inscription: 'கல்வெட்டு', history: 'வரலாறு', gift: 'கொடை', donation: 'கொடை',
  temple: 'கோயில்', palace: 'அரண்மனை', fort: 'கோட்டை', bed: 'படுக்கை', pot: 'பானை', coin: 'காசு', gold: 'பொன்', silver: 'வெள்ளி',
  // places
  home: 'வீடு', house: 'வீடு', village: 'ஊர்', town: 'ஊர்', city: 'நகரம்', country: 'நாடு', world: 'உலகம்', land: 'நிலம்',
  school: 'பள்ளி', college: 'கல்லூரி', india: 'இந்தியா', chennai: 'சென்னை', madras: 'சென்னை', madurai: 'மதுரை',
  thanjavur: 'தஞ்சாவூர்', tanjore: 'தஞ்சாவூர்', kanchipuram: 'காஞ்சிபுரம்', coimbatore: 'கோயம்புத்தூர்', kovai: 'கோவை',
  trichy: 'திருச்சி', tiruchirappalli: 'திருச்சிராப்பள்ளி', tirunelveli: 'திருநெல்வேலி', salem: 'சேலம்', vellore: 'வேலூர்',
  kanyakumari: 'கன்னியாகுமரி', rameswaram: 'இராமேசுவரம்', puducherry: 'புதுச்சேரி', pondicherry: 'புதுச்சேரி',
  karur: 'கரூர்', keeladi: 'கீழடி', kerala: 'கேரளம்', mahabalipuram: 'மாமல்லபுரம்', mamallapuram: 'மாமல்லபுரம்',
  tamilnadu: 'தமிழ்நாடு', chola: 'சோழர்', cholas: 'சோழர்', chera: 'சேரர்', cheras: 'சேரர்', pandya: 'பாண்டியர்', pandyas: 'பாண்டியர்',
  thirukkural: 'திருக்குறள்', valluvar: 'வள்ளுவர்', thiruvalluvar: 'திருவள்ளுவர்', sangam: 'சங்கம்', pongal: 'பொங்கல்',
  // nature
  sky: 'வானம்', sun: 'ஞாயிறு', moon: 'நிலா', star: 'விண்மீன்', stars: 'விண்மீன்கள்', rain: 'மழை', water: 'நீர்',
  fire: 'நெருப்பு', wind: 'காற்று', air: 'காற்று', earth: 'நிலம்', sea: 'கடல்', ocean: 'கடல்', river: 'ஆறு', mountain: 'மலை',
  hill: 'குன்று', forest: 'காடு', tree: 'மரம்', trees: 'மரங்கள்', flower: 'மலர்', flowers: 'மலர்கள்', lotus: 'தாமரை', leaf: 'இலை',
  fruit: 'பழம்', mango: 'மாம்பழம்', banana: 'வாழைப்பழம்', jackfruit: 'பலாப்பழம்', coconut: 'தேங்காய்', rice: 'அரிசி',
  food: 'உணவு', milk: 'பால்', honey: 'தேன்', tea: 'தேநீர்', salt: 'உப்பு', pepper: 'மிளகு', light: 'ஒளி', dark: 'இருள்',
  elephant: 'யானை', tiger: 'புலி', lion: 'சிங்கம்', peacock: 'மயில்', bird: 'பறவை', birds: 'பறவைகள்', fish: 'மீன்',
  cow: 'பசு', dog: 'நாய்', cat: 'பூனை', horse: 'குதிரை', snake: 'பாம்பு', parrot: 'கிளி', crow: 'காகம்', deer: 'மான்',
  // body
  eye: 'கண்', eyes: 'கண்கள்', hand: 'கை', heart: 'இதயம்', head: 'தலை', face: 'முகம்', mouth: 'வாய்', leg: 'கால்', smile: 'புன்னகை',
  // time
  day: 'நாள்', night: 'இரவு', morning: 'காலை', evening: 'மாலை', today: 'இன்று', tomorrow: 'நாளை', yesterday: 'நேற்று',
  time: 'நேரம்', year: 'ஆண்டு', month: 'திங்கள்', week: 'வாரம்', birthday: 'பிறந்தநாள்',
  // numbers and colours
  one: 'ஒன்று', two: 'இரண்டு', three: 'மூன்று', four: 'நான்கு', five: 'ஐந்து', six: 'ஆறு', seven: 'ஏழு', eight: 'எட்டு',
  nine: 'ஒன்பது', ten: 'பத்து', hundred: 'நூறு', thousand: 'ஆயிரம்',
  red: 'சிவப்பு', blue: 'நீலம்', green: 'பச்சை', yellow: 'மஞ்சள்', white: 'வெள்ளை', black: 'கருப்பு',
  // verbs (plain command form)
  eat: 'உண்', drink: 'குடி', go: 'போ', come: 'வா', see: 'பார்', look: 'பார்', read: 'படி', write: 'எழுது', speak: 'பேசு',
  sing: 'பாடு', play: 'விளையாடு', sleep: 'உறங்கு', walk: 'நட', run: 'ஓடு', give: 'கொடு', take: 'எடு', learn: 'கற்றுக்கொள்',
  know: 'அறி', live: 'வாழ்', win: 'வெல்', grow: 'வளர்', rise: 'எழு', fly: 'பற', think: 'எண்ணு', laugh: 'சிரி', work: 'உழை',
  // filler that Tamil leaves out
  a: '', an: '', the: '', is: '', am: '', are: '', was: '', were: '', be: '', of: '', to: '', in: '', on: '', at: '', for: '',
}

export interface DictHit {
  en: string
  ta: string
  kind: 'phrase' | 'word' | 'sound'
}

const PHRASE_KEYS = Object.keys(PHRASES).sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length)

/** Split English text into dictionary hits (longest phrase first). Unknown words come back with kind 'sound'. */
export function lookupEnglish(text: string): DictHit[] {
  const tokens = text.match(/[A-Za-z']+|[^A-Za-z'\s]+|\s+/g) ?? []
  const words: { raw: string; low: string; idx: number }[] = []
  tokens.forEach((t, idx) => {
    if (/^[A-Za-z']+$/.test(t)) words.push({ raw: t, low: t.toLowerCase().replace(/'s$/, ''), idx })
  })
  const hits: DictHit[] = []
  let w = 0
  while (w < words.length) {
    let matched = false
    for (const key of PHRASE_KEYS) {
      const parts = key.split(' ')
      if (w + parts.length > words.length) continue
      if (parts.every((p, k) => words[w + k].low === p || words[w + k].raw.toLowerCase() === p)) {
        hits.push({ en: words.slice(w, w + parts.length).map((x) => x.raw).join(' '), ta: PHRASES[key], kind: 'phrase' })
        w += parts.length
        matched = true
        break
      }
    }
    if (matched) continue
    const { raw, low } = words[w]
    if (low in WORDS) hits.push({ en: raw, ta: WORDS[low], kind: 'word' })
    else if (low.endsWith('s') && low.slice(0, -1) in WORDS && WORDS[low.slice(0, -1)]) hits.push({ en: raw, ta: WORDS[low.slice(0, -1)] + 'கள்', kind: 'word' })
    else hits.push({ en: raw, ta: '', kind: 'sound' })
    w++
  }
  return hits
}
