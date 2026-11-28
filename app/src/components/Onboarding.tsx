import { useState } from 'react'
import { tamilToBrahmi } from '../lib/brahmi'

const KEY = 'kalmozhi.onboarded'
export const needsOnboarding = () => {
  try {
    return localStorage.getItem(KEY) !== '1'
  } catch {
    return false
  }
}

const SLIDES = [
  {
    art: tamilToBrahmi('கல்'),
    title: 'Read 2,000-year-old stones',
    text: 'Photograph a Tamil-Brahmi carving and BrahmiLens reads it letter by letter, then explains what it says.',
  },
  {
    art: tamilToBrahmi('பெயர்'),
    title: 'Write your name the ancient way',
    text: 'Type English or Tamil and see it in Tamil-Brahmi — then carve it into a stone picture to share.',
  },
  {
    art: tamilToBrahmi('ஊர்'),
    title: 'Works anywhere, stays private',
    text: 'Everything runs on your phone, even in a cave with no signal. Your photos never leave the device unless you choose AI translation.',
  },
]

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const finish = () => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* private mode */
    }
    onDone()
  }
  const s = SLIDES[i]
  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <div className="onboard-card">
        <p className="onboard-art brahmi" aria-hidden>{s.art}</p>
        <h2 id="onb-title">{s.title}</h2>
        <p className="muted">{s.text}</p>
        <div className="onboard-dots" aria-hidden>{SLIDES.map((_, n) => <span key={n} className={n === i ? 'on' : ''} />)}</div>
        <div className="onboard-actions">
          <button className="btn ghost" onClick={finish}>Skip</button>
          {i < SLIDES.length - 1
            ? <button className="btn primary" onClick={() => setI(i + 1)}>Next</button>
            : <button className="btn primary" onClick={finish}>Start exploring</button>}
        </div>
      </div>
    </div>
  )
}
