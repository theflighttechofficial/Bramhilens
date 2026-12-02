import { useMemo, useState } from 'react'
import { BY_LABEL, CONSONANTS, VOWELS, brahmiToIso, tamilToBrahmi } from '../lib/brahmi'
import { Quiz } from '../components/Quiz'
import { letterOfTheDay } from '../data/facts'

const FORMS = [...VOWELS.map((v) => v[0]), '_']
const FORM_LABEL: Record<string, string> = { _: 'pulli' }

const TIMELINE = [
  { when: '3rd c. BCE – 1st c. CE', what: 'Tamil-Brahmi (Tamizhi)', note: 'Cave beds near Madurai — Mangulam, Jambai, Pugalur. Short gift records naming donors and ascetics.' },
  { when: '~4th – 14th c.', what: 'Vatteluttu', note: 'Rounded cursive descendant used on stone and copper plates, especially in the Pandya country and Kerala.' },
  { when: '~6th c. onward', what: 'Pallava–Grantha and early Tamil', note: 'The Pallava court script gives rise to the shapes of the modern Tamil alphabet.' },
  { when: 'Today', what: 'Modern Tamil script', note: 'Same language, very different letters — which is why the old stones need a reader.' },
]

const EXAMPLES = ['கணிய் நந்தி', 'வணிகன் மகன்', 'பளிய் கொடுபிதொன்', 'கல்மொழி', 'தமிழ்']

export function LearnView({ goWrite }: { goWrite: () => void }) {
  const [input, setInput] = useState('கணிய் நந்தி')
  const brahmi = useMemo(() => tamilToBrahmi(input), [input])
  const today = useMemo(() => letterOfTheDay(), [])

  return (
    <div className="learn">
      <header className="page-head"><div><h2>Learn the script</h2><p className="muted">Tamil-Brahmi is where written Tamil begins. Learn its 27 letters, then test yourself.</p></div></header>

      <div className="learn-top">
        <Quiz />
        <section className="card lotd" aria-label="Letter of the day">
          <p className="kicker">Letter of the day</p>
          <p className="lotd-glyph brahmi">{today.glyph.brahmi}</p>
          <p className="lotd-name"><span className="tamil">{today.glyph.tamil}</span> · <i>{today.glyph.iso}</i></p>
          <p className="muted small">As in <span className="tamil">{today.word.tamil}</span> ({today.word.en}): <span className="brahmi">{tamilToBrahmi(today.word.tamil)}</span></p>
        </section>
      </div>

      <section className="card converter">
        <label className="row-label" htmlFor="conv">Type in Tamil <span className="muted">— have English? <button className="link" onClick={goWrite}>use Write</button></span></label>
        <input id="conv" className="tamil conv-input" value={input} onChange={(e) => setInput(e.target.value)} lang="ta" autoComplete="off" />
        <div className="conv-examples">
          {EXAMPLES.map((e) => <button key={e} className="chip tamil" onClick={() => setInput(e)}>{e}</button>)}
        </div>
        <p className="brahmi conv-out" aria-live="polite">{brahmi || ' '}</p>
        <p className="iso">{brahmiToIso(brahmi)}</p>
        <p className="muted small">Early Tamil-Brahmi has no separate long ē / ō, so those map to e / o.</p>
      </section>

      <section>
        <h3 className="section-title">Vowels · உயிர்</h3>
        <div className="vowel-grid">
          {VOWELS.map((v) => (
            <button key={v[0]} className="cell card" onClick={() => setInput(v[1])}>
              <span className="brahmi">{String.fromCodePoint(v[3])}</span>
              <span className="tamil">{v[1]}</span>
              <small>{v[5]}</small>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="section-title">Consonants × vowel signs · உயிர்மெய்</h3>
        <div className="chart-wrap card">
          <table className="chart">
            <thead>
              <tr><th />{FORMS.map((f) => <th key={f}>{FORM_LABEL[f] ?? VOWELS.find((v) => v[0] === f)![5]}</th>)}</tr>
            </thead>
            <tbody>
              {CONSONANTS.map(([k, ta]) => (
                <tr key={k}>
                  <th className="tamil">{ta}</th>
                  {FORMS.map((f) => {
                    const g = BY_LABEL[`${k}:${f}`]
                    return (
                      <td key={f} title={`${g.tamil} · ${g.iso}`} onClick={() => setInput((s) => s + g.tamil)}>
                        <span className="brahmi">{g.brahmi}</span>
                        <small className="tamil">{g.tamil}</small>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">The last four rows (ழ ள ற ன) are letters Tamil added to Brahmi; Unicode encodes them as Old Tamil letters. Tap any cell to add it above.</p>
      </section>

      <section>
        <h3 className="section-title">From stone to screen</h3>
        <ol className="timeline">
          {TIMELINE.map((t) => (
            <li key={t.what}><span className="when">{t.when}</span><b>{t.what}</b><p className="muted">{t.note}</p></li>
          ))}
        </ol>
      </section>

      <section className="card how">
        <h3>How BrahmiLens reads a stone</h3>
        <ol>
          <li><b>Clarify.</b> Removes uneven sunlight, smooths grain while keeping edges, boosts local contrast.</li>
          <li><b>Find letters.</b> A morphological filter picks out carved strokes; marks above or beside a letter (vowel signs, the pulli dot) are joined to it.</li>
          <li><b>Read.</b> A small neural network, trained on real Brahmi letters (handwritten, and modelled on real inscriptions) and simulated carvings, scores 189 letter shapes, sets aside marks that are not letters at all, and keeps the top five.</li>
          <li><b>Explain.</b> A glossary of words common in early cave inscriptions suggests meaning. With an API key, an AI model writes a full translation.</li>
        </ol>
        <p className="muted small">All four steps run on your device. Nothing is uploaded unless you use AI translation.</p>
      </section>
    </div>
  )
}
