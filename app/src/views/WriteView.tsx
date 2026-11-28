import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReadRequest } from '../types'
import { aiReady, translateToTamil } from '../lib/ai'
import { brahmiToIso } from '../lib/brahmi'
import { STONE_STYLES, carveBrahmi, cropCanvas, shareCard, type Carving, type StoneStyle } from '../lib/carve'
import { shareImage } from '../lib/native'
import { useAISettings } from '../lib/prefs'
import { WRITE_EXAMPLES, aksharas, toBrahmi, writeOffline, type WriteMode } from '../lib/writer'
import { IconChisel, IconCopy, IconDownload, IconShare, IconShuffle, IconSparkle, IconCamera } from '../components/icons'
import { canvasBlob } from '../engine/client'
import { download } from '../lib/zip'

const KEY = 'kalmozhi.write'

function loadDraft(): { text: string; mode: WriteMode; style: StoneStyle } {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? '')
    return { text: String(j.text ?? 'Varun'), mode: j.mode === 'sound' ? 'sound' : 'meaning', style: j.style ?? 'granite' }
  } catch {
    return { text: 'Varun', mode: 'sound', style: 'granite' }
  }
}

interface Props {
  online: boolean
  goSettings: () => void
  onReadBack: (r: ReadRequest) => void
}

export function WriteView({ online, goSettings, onReadBack }: Props) {
  const draft = useMemo(loadDraft, [])
  const [text, setText] = useState(draft.text)
  const [mode, setMode] = useState<WriteMode>(draft.mode)
  const [style, setStyle] = useState<StoneStyle>(draft.style)
  const [ancient, setAncient] = useState(false)
  const [seed, setSeed] = useState(11)
  const [tamilEdit, setTamilEdit] = useState<string | null>(null)
  const [aiOut, setAiOut] = useState<{ tamil: string; note: string; model: string; forText: string } | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')
  const [carving, setCarving] = useState<Carving | null>(null)
  const [stoneUrl, setStoneUrl] = useState('')
  const [carvingBusy, setCarvingBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [ai] = useAISettings()
  const abort = useRef<AbortController | null>(null)

  const offline = useMemo(() => writeOffline(text, mode), [text, mode])
  const aiFresh = aiOut && aiOut.forText === text ? aiOut : null
  const tamil = tamilEdit ?? aiFresh?.tamil ?? offline.tamil
  const brahmi = useMemo(() => toBrahmi(tamil), [tamil])
  const iso = useMemo(() => brahmiToIso(brahmi), [brahmi])
  const letters = useMemo(() => aksharas(brahmi), [brahmi])
  const canAI = aiReady(ai) && online

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ text, mode, style }))
  }, [text, mode, style])

  // Carve the stone a moment after the text stops changing.
  useEffect(() => {
    if (!brahmi.trim()) {
      setCarving(null)
      return
    }
    let cancelled = false
    const t = window.setTimeout(async () => {
      setCarvingBusy(true)
      try {
        const c = await carveBrahmi(brahmi, { style, seed, ancient })
        if (cancelled) return
        setCarving(c)
        const b = await canvasBlob(c.canvas, 'image/jpeg', 0.9)
        if (!cancelled) setStoneUrl((old) => {
          if (old) URL.revokeObjectURL(old)
          return URL.createObjectURL(b)
        })
      } catch {
        /* nothing to carve */
      } finally {
        if (!cancelled) setCarvingBusy(false)
      }
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [brahmi, style, seed, ancient])

  function flash(m: string) {
    setToast(m)
    window.setTimeout(() => setToast(''), 2200)
  }

  function changeText(v: string) {
    setText(v)
    setTamilEdit(null)
    setAiError('')
  }

  async function aiTranslate() {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setAiBusy(true)
    setAiError('')
    try {
      const r = await translateToTamil(ai, text, ctl.signal)
      setAiOut({ tamil: r.tamil, note: r.note, model: r.model, forText: text })
      setTamilEdit(null)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setAiError((e as Error).message)
    } finally {
      setAiBusy(false)
    }
  }

  async function copy(v: string, what: string) {
    try {
      await navigator.clipboard.writeText(v)
      flash(`${what} copied`)
    } catch {
      flash('Copy is not allowed here')
    }
  }

  async function shareStone() {
    if (!carving) return
    const card = await shareCard(carving.canvas, { english: /[A-Za-z]/.test(text) ? text.trim() : '', tamil, brahmi })
    const blob = await canvasBlob(card, 'image/png')
    const name = `brahmilens-${(text.trim() || 'carving').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}.png`
    const r = await shareImage(blob, name, `“${text.trim()}” in Tamil-Brahmi: ${brahmi}`)
    if (r === 'downloaded') flash('Image saved')
  }

  async function saveStone() {
    if (!carving) return
    const blob = await canvasBlob(carving.canvas, 'image/png')
    download(blob, 'brahmilens-stone.png')
  }

  function readBack() {
    if (!carving) return
    onReadBack({ canvas: cropCanvas(carving.readable, carving.textRect), polarity: carving.polarity, expected: tamil, label: text.trim() || tamil })
  }

  return (
    <div className="write">
      <header className="page-head">
        <div>
          <h2>Write in Tamil-Brahmi</h2>
          <p className="muted">Type English or Tamil and see it in the letters of the oldest Tamil inscriptions. Works offline.</p>
        </div>
      </header>

      <div className="write-grid">
        <section className="card write-in">
          <div className="seg" role="tablist" aria-label="How to convert">
            <button role="tab" aria-selected={mode === 'meaning'} className={mode === 'meaning' ? 'on' : ''} onClick={() => { setMode('meaning'); setTamilEdit(null) }}>Translate words</button>
            <button role="tab" aria-selected={mode === 'sound'} className={mode === 'sound' ? 'on' : ''} onClick={() => { setMode('sound'); setTamilEdit(null) }}>Spell a name</button>
          </div>
          <label className="row-label" htmlFor="write-text">{mode === 'sound' ? 'Your name, a place, any word — spelt the way it sounds' : 'English words or a short phrase'}</label>
          <textarea id="write-text" className="write-text" rows={2} value={text} onChange={(e) => changeText(e.target.value)}
            placeholder={mode === 'sound' ? 'e.g. Varun, Priya, Madurai' : 'e.g. thank you, happy birthday'} autoComplete="off" spellCheck={false} />
          <div className="conv-examples">
            {WRITE_EXAMPLES.map((ex) => (
              <button key={ex.label} className="chip" onClick={() => { changeText(ex.text); setMode(ex.mode) }}>{ex.label}</button>
            ))}
          </div>
          {mode === 'sound' && (
            <p className="muted small">Tip: <b>th</b> = த, <b>zh</b> = ழ, <b>aa / ee / oo</b> = long vowels. In mixed case, capital <b>L N R T</b> give ள ண ற ட (e.g. <i>VaLLi</i>).</p>
          )}
          {mode === 'meaning' && (
            <div className="ai-row">
              {canAI ? (
                <button className="btn ghost sm" onClick={aiTranslate} disabled={aiBusy || !text.trim()}>
                  <IconSparkle size={16} /> {aiBusy ? 'Translating…' : 'Translate the whole sentence with AI'}
                </button>
              ) : (
                <p className="muted small">Offline, words come from a built-in phrasebook. {online ? <>For whole sentences, <button className="link" onClick={goSettings}>add an AI key</button>.</> : 'Go online with an AI key for whole sentences.'}</p>
              )}
              {aiError && <p className="error small">{aiError}</p>}
            </div>
          )}
        </section>

        <section className="card write-out" aria-live="polite">
          <p className="brahmi write-brahmi">{brahmi || ' '}</p>
          <p className="iso center">{iso}</p>
          <div className="write-copy">
            <button className="btn ghost sm" onClick={() => copy(brahmi, 'Brahmi text')} disabled={!brahmi}><IconCopy size={16} /> Copy Brahmi</button>
            <button className="btn ghost sm" onClick={() => copy(tamil, 'Tamil')} disabled={!tamil}><IconCopy size={16} /> Copy Tamil</button>
          </div>
          <label className="row-label" htmlFor="write-tamil">Tamil spelling <span className="muted">— edit to fix it</span></label>
          <input id="write-tamil" className="tamil conv-input" lang="ta" value={tamil} onChange={(e) => setTamilEdit(e.target.value)} />
          <div className="write-notes">
            {aiFresh && !tamilEdit && <p className="note ok"><IconSparkle size={14} /> Translated by {aiFresh.model}{aiFresh.note ? ` — ${aiFresh.note}` : ''}</p>}
            {!aiFresh && mode === 'meaning' && offline.rough && <p className="note">Word-for-word: Tamil grammar would add endings and move the verb to the end.</p>}
            {!aiFresh && mode === 'meaning' && offline.soundedOut.length > 0 && <p className="note">Spelt by sound (not in the phrasebook): {offline.soundedOut.join(', ')}</p>}
            {offline.grantha && !tamilEdit && <p className="note">Uses Grantha letters (ஜ ஷ ஸ ஹ) — early carvers borrowed northern Brahmi letters for these sounds.</p>}
          </div>
          {letters.length > 0 && (
            <div className="letters-row" aria-label="Letter by letter">
              {letters.map((l, i) => (
                <span key={i} className="letter-chip"><span className="brahmi">{l.brahmi}</span><span className="tamil">{l.tamil}</span><small>{l.iso}</small></span>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card carve-card">
        <div className="carve-head">
          <div>
            <h3><IconChisel size={20} /> Carve it in stone</h3>
            <p className="muted small">A photo-like carving, made on this device. Share it, or let the reader try to read it back.</p>
          </div>
          <label className="check"><input type="checkbox" checked={ancient} onChange={(e) => setAncient(e.target.checked)} /> No spaces, like the ancient carvers</label>
        </div>
        <div className="style-row" role="radiogroup" aria-label="Stone">
          {STONE_STYLES.map((s) => (
            <button key={s.id} role="radio" aria-checked={style === s.id} className={`style-chip st-${s.id} ${style === s.id ? 'on' : ''}`} onClick={() => setStyle(s.id)} title={s.hint}>
              <span className="swatch" />{s.label}
            </button>
          ))}
        </div>
        <div className={`stone-frame ${carvingBusy ? 'busy' : ''}`}>
          {stoneUrl && brahmi ? <img src={stoneUrl} alt={`Carving of ${tamil}`} className="stone-img" /> : <div className="stone-empty muted">Type something above to carve it.</div>}
        </div>
        <div className="carve-actions">
          <button className="btn primary" onClick={shareStone} disabled={!carving}><IconShare size={18} /> Share card</button>
          <button className="btn ghost" onClick={saveStone} disabled={!carving}><IconDownload size={18} /> Save stone</button>
          <button className="btn ghost" onClick={() => setSeed((s) => s + 1)} disabled={!carving}><IconShuffle size={18} /> New stone</button>
          <button className="btn ghost" onClick={readBack} disabled={!carving}><IconCamera size={18} /> Read it back</button>
        </div>
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
