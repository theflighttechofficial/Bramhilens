import '@fontsource/noto-sans-brahmi/400.css'
import '@fontsource/noto-serif-tamil/400.css'
import '@fontsource/noto-serif-tamil/600.css'
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/700.css'
import '@fontsource/fraunces/500-italic.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/600.css'
import './site.css'
import { registerSW } from 'virtual:pwa-register'
import { tamilToBrahmi } from '../lib/brahmi'
import { STONE_STYLES, carveBrahmi, shareCard, type StoneStyle } from '../lib/carve'
import { aksharas, toBrahmi, writeOffline, type WriteMode } from '../lib/writer'
import { INSCRIPTIONS } from '../data/inscriptions'
import { APK_URL, IPA_URL, SOURCE_URL } from '../config'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

// Download links come from one config file, so a different repository name only needs one change.
document.querySelectorAll<HTMLAnchorElement>('[data-dl]').forEach((a) => {
  const kind = a.dataset.dl
  a.href = kind === 'apk' ? APK_URL : kind === 'ipa' ? IPA_URL : SOURCE_URL
  if (kind !== 'source') a.rel = 'nofollow'
})
$('year').textContent = String(new Date().getFullYear())

// ---------- English → Tamil-Brahmi demo ----------
const input = $<HTMLInputElement>('w-in')
const note = $('w-note')
const outB = $('w-brahmi')
const outT = $('w-tamil')
const outI = $('w-iso')
const letters = $('w-letters')
const stoneCanvas = $<HTMLCanvasElement>('w-stone')
let mode: WriteMode = 'sound'
let styleIdx = 0
let carveTimer = 0
let lastCard: { tamil: string; brahmi: string } = { tamil: '', brahmi: '' }

function paint(target: HTMLCanvasElement, src: HTMLCanvasElement, maxW: number) {
  const scale = Math.min(1, maxW / src.width)
  target.width = Math.round(src.width * scale)
  target.height = Math.round(src.height * scale)
  target.getContext('2d')!.drawImage(src, 0, 0, target.width, target.height)
}

async function carveInto(target: HTMLCanvasElement, brahmi: string, style: StoneStyle, maxW: number) {
  if (!brahmi.trim()) return
  const c = await carveBrahmi(brahmi, { style, seed: 5, maxPerLine: 7 })
  paint(target, c.canvas, maxW)
  return c.canvas
}

let lastStone: HTMLCanvasElement | null = null
function render() {
  const r = writeOffline(input.value, mode)
  outB.textContent = r.brahmi || ' '
  outT.textContent = r.tamil
  outI.textContent = aksharas(r.brahmi).map((a) => a.iso).join('')
  letters.replaceChildren(...aksharas(r.brahmi).map((a) => {
    const el = document.createElement('span')
    el.className = 'letter'
    el.innerHTML = `<span class="brahmi"></span><span class="tamil"></span><small></small>`
    ;(el.children[0] as HTMLElement).textContent = a.brahmi
    ;(el.children[1] as HTMLElement).textContent = a.tamil
    ;(el.children[2] as HTMLElement).textContent = a.iso
    return el
  }))
  if (mode === 'meaning') {
    note.textContent = r.soundedOut.length
      ? `Not in the phrasebook, so spelt by sound: ${r.soundedOut.join(', ')}. Whole sentences need the app with an AI key.`
      : r.rough ? 'Word-for-word: Tamil grammar would add endings. The app can translate whole sentences with an AI key.' : 'From the built-in phrasebook.'
  } else note.textContent = 'Spelt by sound: th = த, zh = ழ, aa / ee / oo = long vowels.'
  lastCard = { tamil: r.tamil, brahmi: r.brahmi }
  window.clearTimeout(carveTimer)
  carveTimer = window.setTimeout(async () => {
    lastStone = (await carveInto(stoneCanvas, r.brahmi, STONE_STYLES[styleIdx].id, 1100)) ?? lastStone
  }, 300)
}

input.addEventListener('input', render)
document.querySelectorAll<HTMLButtonElement>('.writer .seg button').forEach((b) =>
  b.addEventListener('click', () => {
    mode = b.dataset.mode as WriteMode
    document.querySelectorAll('.writer .seg button').forEach((x) => {
      x.classList.toggle('on', x === b)
      x.setAttribute('aria-selected', String(x === b))
    })
    render()
  }),
)
document.querySelectorAll<HTMLButtonElement>('.writer .chip').forEach((c) =>
  c.addEventListener('click', () => {
    input.value = c.dataset.t ?? ''
    const m = c.dataset.m as WriteMode
    document.querySelector<HTMLButtonElement>(`.writer .seg button[data-mode="${m}"]`)?.click()
    render()
  }),
)
const styleBtn = $<HTMLButtonElement>('w-style')
styleBtn.addEventListener('click', () => {
  styleIdx = (styleIdx + 1) % STONE_STYLES.length
  styleBtn.textContent = `Stone: ${STONE_STYLES[styleIdx].label}`
  render()
})
$('w-save').addEventListener('click', async () => {
  if (!lastStone) return
  const card = await shareCard(lastStone, { english: input.value.trim(), tamil: lastCard.tamil, brahmi: lastCard.brahmi })
  card.toBlob((b) => {
    if (!b) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(b)
    a.download = `brahmilens-${input.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'carving'}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }, 'image/png')
})
render()

// Hero: carve a word that changes every few seconds
const heroWords = ['தமிழ்', 'கல்வெட்டு', 'மதிரை', 'வணக்கம்', 'அன்பு']
const heroCanvas = $<HTMLCanvasElement>('hero-stone')
const heroName = $('hero-name')
let heroI = 0
async function heroTick() {
  const w = heroWords[heroI % heroWords.length]
  heroI++
  try {
    await carveInto(heroCanvas, toBrahmi(w), (['granite', 'sandstone', 'laterite'] as StoneStyle[])[heroI % 3], 560)
    heroName.textContent = w
    heroCanvas.parentElement?.classList.remove('fade')
    void heroCanvas.offsetWidth
    heroCanvas.parentElement?.classList.add('fade')
  } catch {
    /* fonts not ready yet */
  }
}
heroTick()
window.setInterval(() => {
  if (!document.hidden) heroTick()
}, 4500)

// ---------- Famous finds ----------
const row = $('finds-row')
for (const f of [...INSCRIPTIONS].sort((a, b) => a.year - b.year)) {
  const card = document.createElement('a')
  card.className = 'find card'
  card.href = './app.html#explore'
  card.innerHTML = `<span class="find-date"></span><span class="find-b brahmi"></span><b></b><span class="find-place muted"></span><span class="find-sum"></span>`
  const [date, br, name, place, sum] = Array.from(card.children) as HTMLElement[]
  date.textContent = f.date.split('(')[0].trim() + (f.debated ? ' · debated' : '')
  br.textContent = tamilToBrahmi(f.sample.tamil)
  name.textContent = f.name
  place.textContent = `${f.place} · ${f.region}`
  sum.textContent = f.why
  row.appendChild(card)
}

// ---------- Install prompt ----------
let deferred: (Event & { prompt: () => Promise<void> }) | null = null
const btn = $<HTMLButtonElement>('install-btn')
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as typeof deferred
  btn.hidden = false
})
btn.addEventListener('click', async () => {
  await deferred?.prompt()
  deferred = null
  btn.hidden = true
})

// Visiting the website already caches the app for offline use.
if (location.protocol.startsWith('http')) registerSW({ immediate: true })
