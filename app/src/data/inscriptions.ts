// Famous Tamil-Brahmi finds for the Explore tab. Short summaries written for general readers.
// `sample` is a short phrase from (or about) the find in modern Tamil spelling. The app carves it as a
// fresh stone so people can watch the reader work; it is a recreation, not a photo of the original.

export type FindKind = 'cave' | 'pottery' | 'touchstone'

export interface Source {
  title: string
  url: string
}

export interface Inscription {
  id: string
  name: string
  place: string
  region: string
  lat: number
  lng: number
  date: string
  /** approximate year for sorting (negative = BCE) */
  year: number
  kind: FindKind
  sample: { tamil: string; iso: string; meaning: string }
  summary: string
  why: string
  debated?: string
  sources: Source[]
}

const WIKI_TB: Source = { title: 'Tamil-Brahmi (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Tamil-Brahmi' }
const WIKI_TI: Source = { title: 'Tamil inscriptions (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Tamil_inscriptions' }

export const INSCRIPTIONS: Inscription[] = [
  {
    id: 'mangulam',
    name: 'Mangulam caves',
    place: 'Meenakshipuram, near Madurai',
    region: 'Tamil Nadu, India',
    lat: 10.05, lng: 78.27,
    date: 'c. 2nd century BCE',
    year: -200,
    kind: 'cave',
    sample: { tamil: 'நெடுஞ்சழியன்', iso: 'neṭuñcaḻiyaṉ', meaning: 'Neṭuñceḻiyaṉ, the Pandya king named in the record' },
    summary: 'Six short inscriptions are cut above rock beds made for Jain monks. The best known says that Kaṭalaṉ Vaḻuti, who served the Pandya king Neṭuñceḻiyaṉ, had a shelter carved for the monk Nanta-siri Kuvaṉ. Another names a guild of merchants as donors.',
    why: 'Among the oldest Tamil writing known, and the earliest place where the letter ழ (ḻa) appears. It also names a Pandya king who lived about 2,200 years ago.',
    sources: [{ title: 'Mangulam Inscriptions (Google Arts & Culture)', url: 'https://artsandculture.google.com/story/2QXBCZ6z1B635Q' }, WIKI_TI],
  },
  {
    id: 'arittapatti',
    name: 'Arittapatti hill',
    place: 'Melur, Madurai district',
    region: 'Tamil Nadu, India',
    lat: 10.02, lng: 78.24,
    date: 'c. 2nd century BCE',
    year: -150,
    kind: 'cave',
    sample: { tamil: 'நெல்வெளி சிழியன்', iso: 'nelveḷi ciḻiyaṉ', meaning: 'Ciḻiyaṉ of Nelveli, the donor' },
    summary: 'A drip-ledge record over a cave says the shelter was given by Ciḻiyaṉ Atiṉaṉ Veḷiyaṉ of Nelveli. The hill also has later rock-cut temples and is now a protected biodiversity site.',
    why: 'Shows how ordinary patrons, not only kings, paid for shelters for wandering monks.',
    sources: [{ title: 'Arittapatti (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Arittapatti' }],
  },
  {
    id: 'sittharmalai',
    name: 'Sittharmalai, Mettupatti',
    place: 'Mettupatti, Madurai district',
    region: 'Tamil Nadu, India',
    lat: 10.06, lng: 77.98,
    date: 'c. 2nd century BCE',
    year: -150,
    kind: 'cave',
    sample: { tamil: 'மதிரை', iso: 'matirai', meaning: 'Matirai, an old spelling of Madurai' },
    summary: 'Short labels on stone beds name the people who gave or used them. One mentions an ascetic from Matirai, the old form of the city name Madurai.',
    why: 'One of the earliest written mentions of Madurai, a city that has been continuously lived in for well over 2,000 years.',
    sources: [WIKI_TB],
  },
  {
    id: 'alagarmalai',
    name: 'Alagarmalai',
    place: 'Alagar hills, near Madurai',
    region: 'Tamil Nadu, India',
    lat: 10.08, lng: 78.21,
    date: 'c. 2nd – 1st century BCE',
    year: -100,
    kind: 'cave',
    sample: { tamil: 'உப்பு வணிகன்', iso: 'uppu vaṇikaṉ', meaning: 'salt merchant (one of the donors)' },
    summary: 'A large cave with rock beds carries labels naming its donors: a gold merchant of Madurai, a salt merchant, a sugar merchant, an iron-smith and a cloth merchant, along with a monk and a nun.',
    why: 'A rare snapshot of who had money and faith to give in early Tamil towns — traders, more than kings.',
    sources: [{ title: 'Jaina caves of Alagarmalai (Jainthology)', url: 'https://www.jainqq.org/explore/006577/204' }],
  },
  {
    id: 'jambai',
    name: 'Jambai',
    place: 'Jambai, near Tirukkoyilur',
    region: 'Tamil Nadu, India',
    lat: 12.03, lng: 79.13,
    date: 'c. 1st century BCE – 1st century CE',
    year: 0,
    kind: 'cave',
    sample: { tamil: 'அதியன் நெடுமான் அஞ்சி', iso: 'atiyaṉ neṭumāṉ añci', meaning: 'Atiyaṉ Neṭumāṉ Añci, the chief who gave the shelter' },
    summary: 'A one-line record says the shelter was given by Atiyaṉ Neṭumāṉ Añci, the Satiyaputo. Añci is the chief praised in Sangam poems as the patron of the poet Avvaiyar.',
    why: 'It solved an old puzzle: the “Satiyaputa” kingdom named in Emperor Ashoka’s edicts was the land of the Atiyamān chiefs.',
    sources: [WIKI_TI],
  },
  {
    id: 'pugalur',
    name: 'Pugalur (Arunattarmalai)',
    place: 'Velayuthampalayam, near Karur',
    region: 'Tamil Nadu, India',
    lat: 11.07, lng: 77.98,
    date: 'c. 1st – 2nd century CE (older studies say 3rd – 4th)',
    year: 150,
    kind: 'cave',
    sample: { tamil: 'இளங்கடுங்கோ', iso: 'iḷaṅkaṭuṅkō', meaning: 'Iḷaṅkaṭuṅkō, the Chera prince' },
    summary: 'Two almost identical records say a stone shelter for the Jain monk Ceṅkāyapaṉ was cut when prince Iḷaṅkaṭuṅkō became heir. They name his father Peruṅkaṭuṅkōṉ and grandfather Kō Ātaṉ Cel Irumpoṟai.',
    why: 'Three generations of Chera kings in stone — the same Irumpoṟai family sung about in the Sangam anthology Patiṟṟuppattu.',
    sources: [
      { title: 'Chera inscription from Pugalur (Wikimedia Commons)', url: 'https://commons.wikimedia.org/wiki/File:Chera_Inscription_from_Pugalur,_near_Karur.jpg' },
      { title: 'Jaina Inscriptions in Tamilnadu, Pugalur No. 1', url: 'https://jainqq.org/pagetext/Jaina_Inscriptions_in_Tamilnadu/006562/457' },
    ],
  },
  {
    id: 'keeladi',
    name: 'Keeladi',
    place: 'Keeladi (Keezhadi), Sivaganga district',
    region: 'Tamil Nadu, India',
    lat: 9.86, lng: 78.18,
    date: 'c. 6th century BCE (claimed, debated)',
    year: -580,
    kind: 'pottery',
    sample: { tamil: 'குவிரன் ஆதன்', iso: 'kuviraṉ ātaṉ', meaning: 'Kuviraṉ Ātaṉ, a personal name scratched on a pot' },
    summary: 'An ancient town on the Vaigai river with brick buildings, wells and workshops. The state archaeology department has recovered 56 potsherds with Tamil-Brahmi, mostly personal names such as Ātaṉ, Kuviraṉ and Ticaṉ.',
    why: 'Shows that ordinary people in a Sangam-age town could write their names on household pots.',
    debated: 'The state report used carbon dates of about 580 BCE to argue that the script is that old. Critics point out that those dates come from charcoal and layers, not from the inscribed sherds themselves.',
    sources: [
      { title: 'Keeladi (Tamil Nadu State Department of Archaeology)', url: 'https://tnarch.gov.in/keeladi' },
      { title: 'Keeladi excavation raises more questions than answers (The Federal)', url: 'https://thefederal.com/the-eighth-column/keeladi-excavation-raises-more-questions-than-answers' },
    ],
  },
  {
    id: 'porunthal',
    name: 'Porunthal',
    place: 'Porunthal, near Palani',
    region: 'Tamil Nadu, India',
    lat: 10.42, lng: 77.48,
    date: 'c. 5th century BCE (claimed, debated)',
    year: -490,
    kind: 'pottery',
    sample: { tamil: 'வய்ர', iso: 'vayra', meaning: 'va-y-ra, the word scratched on a ring-stand' },
    summary: 'Megalithic graves here held ring-stands for pots, one scratched with Tamil-Brahmi letters read as va-y-ra. Rice found in the same grave was carbon-dated to around 490 BCE.',
    why: 'If the date applies to the writing, Tamil-Brahmi began earlier than once thought.',
    debated: 'Some epigraphers question whether the letters are as old as the rice, so the early date for the script is still argued over.',
    sources: [{ title: 'Porunthal (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Porunthal' }],
  },
  {
    id: 'quseir',
    name: 'Quseir al-Qadim',
    place: 'Red Sea coast',
    region: 'Egypt',
    lat: 26.15, lng: 34.24,
    date: 'c. 1st century BCE',
    year: -50,
    kind: 'pottery',
    sample: { tamil: 'பானை ஒறி', iso: 'pāṉai oṟi', meaning: 'a pot hung in a rope net' },
    summary: 'A broken storage jar from this Roman-era port is scratched in Tamil-Brahmi with words read as pāṉai oṟi, a pot kept in a rope sling. Other sherds carry names such as Kaṇaṉ and Cāttaṉ.',
    why: 'Tamil sailors and merchants were writing their own language at Red Sea ports during the Roman spice trade.',
    sources: [WIKI_TI],
  },
  {
    id: 'berenike',
    name: 'Berenike',
    place: 'Red Sea coast',
    region: 'Egypt',
    lat: 23.91, lng: 35.47,
    date: 'c. 1st century CE',
    year: 60,
    kind: 'pottery',
    sample: { tamil: 'கொற்ற', iso: 'koṟṟa', meaning: 'Koṟṟa, a Tamil personal name' },
    summary: 'Excavations at this Roman port found Indian pottery and a sherd scratched with a Tamil name, Koṟṟa(ṉ), in Tamil-Brahmi.',
    why: 'Another sign of Tamil traders living and working in Egypt about 2,000 years ago.',
    sources: [WIKI_TB],
  },
  {
    id: 'khlongthom',
    name: 'Khuan Luk Pat (Khlong Thom)',
    place: 'Krabi province',
    region: 'Thailand',
    lat: 7.93, lng: 99.13,
    date: 'c. 3rd – 4th century CE',
    year: 300,
    kind: 'touchstone',
    sample: { tamil: 'பெரும்பதன் கல்', iso: 'perumpataṉ kal', meaning: 'the stone of Perumpataṉ' },
    summary: 'A goldsmith’s touchstone, used to test the purity of gold, is inscribed perumpataṉ kal — “the stone of Perumpataṉ”, presumably its owner.',
    why: 'Tamil craftsmen carried their script across the Bay of Bengal to the trading ports of Southeast Asia.',
    sources: [WIKI_TB],
  },
]
